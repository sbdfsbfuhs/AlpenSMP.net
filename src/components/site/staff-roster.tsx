import { useEffect, useId, useState } from "react";
import { StaffProfileAvatar } from "@/components/site/staff-profile-avatar";
import { useLive } from "@/components/site/staff-live";
import { Neu } from "@/components/site/staff-shared";
import { ensureIdToken } from "@/lib/alpen/fb-auth";
import { asRole, roleLabel, ROLES } from "@/lib/alpen/roles";
import { requestStaffInactivityReminder } from "@/lib/alpen/staff-email";
import {
  dateInZurich,
  formatMinecraftActivitySlot,
  formatStaffLastSeenAge,
  isStaffInactiveOnWebsiteAndMinecraft,
  latestMinecraftActivityAt,
  latestMinecraftActivitySlot,
  staffAbsenceDaysRemaining,
  staffActivityBaselineAfterAbsences,
  staffInactivityHours,
  type StaffAbsencePeriod,
} from "@/lib/alpen/staff-inactivity";
import { securityJson } from "@/lib/alpen/security";
import { SITE } from "@/lib/alpen/site";
import {
  entries,
  fbUpdate,
  formatWhen,
  fbGet,
  isStaffProfileAvatar,
  isStaffProfileColor,
  isValidMinecraftUsername,
  lateDays,
  type ModItem,
  type StaffProfile,
} from "@/lib/alpen/staff";

function WeekStats() {
  const bans = useLive<ModItem>("bans");
  const warns = useLive<ModItem>("warns");
  const help = useLive<ModItem>("helpRequests");
  const start = weekStart();
  const names = new Map<string, { bans: number; warns: number; help: number }>();
  const bump = (name: string | undefined, key: "bans" | "warns" | "help") => {
    if (!name) return;
    const row = names.get(name) ?? { bans: 0, warns: 0, help: 0 };
    row[key] += 1;
    names.set(name, row);
  };
  for (const item of Object.values(bans)) if ((item.ts || 0) >= start) bump(item.by, "bans");
  for (const item of Object.values(warns)) if ((item.ts || 0) >= start) bump(item.by, "warns");
  for (const item of Object.values(help)) if (item.status === "erledigt" && (item.updatedAt || 0) >= start) bump(item.doneBy, "help");
  const rows = [...names.entries()].sort((a, b) => b[1].bans + b[1].warns + b[1].help - (a[1].bans + a[1].warns + a[1].help));
  return (
    <section className="card card-still p-4 text-sm">
      <h3 className="font-semibold">Diese Woche, nur für dich</h3>
      {rows.length ? (
        <ul className="mt-2 space-y-1">
          {rows.map(([name, row]) => (
            <li key={name}>{name}: {row.bans} Bans · {row.warns} Warnungen · {row.help} Hilfe erledigt</li>
          ))}
        </ul>
      ) : <p className="mt-2 text-muted">Diese Woche noch nichts</p>}
    </section>
  );
}

function weekStart() {
  const date = new Date();
  const day = (date.getDay() + 6) % 7;
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - day);
  return date.getTime();
}

function dateOffset(date: string, days: number) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function activityWeekStart() {
  const today = dateInZurich();
  const day = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  return dateOffset(today, -((day + 6) % 7));
}

function websiteWeekStart() {
  const today = new Date().toISOString().slice(0, 10);
  const day = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  return dateOffset(today, -((day + 6) % 7));
}

type ActivityBuckets = { daily: Record<string, number>; weekly: Record<string, number> };
type ActivityHour = { active: number; afk: number; publicMessages: number; privateCommands: number };
type MinecraftActivity = ActivityBuckets & {
  active?: ActivityBuckets;
  afk?: ActivityBuckets;
  publicMessages?: ActivityBuckets;
  privateCommands?: ActivityBuckets;
  legacy?: ActivityBuckets;
  hourly?: Record<string, Record<string, ActivityHour>>;
};
type ActivityReport = {
  ok: true;
  trackingReady?: boolean;
  worldTimeTrackingReady?: boolean;
  minecraftNames?: Record<string, string>;
  worldTimeConsent?: Record<string, boolean>;
  worldTime?: Record<string, Record<string, number>>;
  members: Record<string, { website?: ActivityBuckets; minecraft?: MinecraftActivity }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isNumericRecord(value: unknown) {
  return isRecord(value) && Object.values(value).every((item) =>
    typeof item === "number" && Number.isFinite(item) && item >= 0);
}

function isActivityBuckets(value: unknown): value is ActivityBuckets {
  return isRecord(value) && isNumericRecord(value.daily) && isNumericRecord(value.weekly);
}

function isMinecraftActivity(value: unknown): value is MinecraftActivity {
  if (!isActivityBuckets(value)) return false;
  const game = value as Record<string, unknown>;
  if (["active", "afk", "publicMessages", "privateCommands", "legacy"].some((key) =>
    game[key] !== undefined && !isActivityBuckets(game[key]))) return false;
  if (game.hourly === undefined) return true;
  if (!isRecord(game.hourly)) return false;
  return Object.values(game.hourly).every((hours) =>
    isRecord(hours) && Object.entries(hours).every(([hour, bucket]) =>
      /^(?:0|[1-9]|1\d|2[0-3])$/.test(hour) &&
      isRecord(bucket) &&
      ["active", "afk", "publicMessages", "privateCommands"].every((key) =>
        typeof bucket[key] === "number" && Number.isFinite(bucket[key]) && bucket[key] >= 0)));
}

function isActivityReport(value: unknown): value is ActivityReport {
  if (!isRecord(value) || value.ok !== true || !isRecord(value.members)) return false;
  if ("trackingReady" in value && typeof value.trackingReady !== "boolean") return false;
  if ("worldTimeTrackingReady" in value && typeof value.worldTimeTrackingReady !== "boolean") return false;
  if ("minecraftNames" in value && (
    !isRecord(value.minecraftNames) ||
    !Object.values(value.minecraftNames).every((name) => typeof name === "string")
  )) return false;
  if ("worldTimeConsent" in value && (
    !isRecord(value.worldTimeConsent) ||
    !Object.values(value.worldTimeConsent).every((consent) => typeof consent === "boolean")
  )) return false;
  if ("worldTime" in value && (
    !isRecord(value.worldTime) ||
    !Object.values(value.worldTime).every((worlds) => isNumericRecord(worlds))
  )) return false;
  return Object.values(value.members).every((member) => {
    if (!isRecord(member)) return false;
    if (member.website !== undefined && !isActivityBuckets(member.website)) return false;
    if (member.minecraft === undefined) return true;
    return isMinecraftActivity(member.minecraft);
  });
}

async function loadMinecraftActivity(token: string): Promise<ActivityReport> {
  const response = await fetch(`${SITE.panelControlApi}/api/minecraft/staff-activity`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Minecraft-Tracking nicht verfügbar (${response.status}).`);
  }
  const result: unknown = await response.json();
  if (!isActivityReport(result) || result.trackingReady !== true) {
    throw new Error("Minecraft-Tracking liefert derzeit keine verlässlichen Aktivitätsdaten.");
  }
  return result;
}

function currentWeekActivity(buckets: ActivityBuckets | undefined, start: string) {
  if (!buckets) return 0;
  return Object.entries(buckets.daily).reduce((total, [day, amount]) =>
    day >= start && Number.isFinite(amount) ? total + amount : total, 0);
}

function totalActivity(buckets: ActivityBuckets | undefined) {
  if (!buckets) return 0;
  return [...Object.values(buckets.daily), ...Object.values(buckets.weekly)]
    .reduce((total, amount) => total + amount, 0);
}

function dateLabel(date: string) {
  return new Intl.DateTimeFormat("de-CH", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(`${date}T12:00:00.000Z`));
}

function busiestHour(activity: MinecraftActivity | undefined) {
  if (!activity?.hourly) return null;
  const totals = Array.from({ length: 24 }, () => 0);
  for (const hours of Object.values(activity.hourly)) {
    for (const [hour, bucket] of Object.entries(hours)) totals[Number(hour)] += bucket.active;
  }
  const peak = Math.max(...totals);
  return peak > 0 ? totals.indexOf(peak) : null;
}

function durationLabel(seconds: number) {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours ? `${hours} h ${remainingMinutes} min` : `${minutes} min`;
}

function ActivityRankingChart({
  title,
  rows,
  formatValue = durationLabel,
}: {
  title: string;
  rows: Array<{ username: string; label: string; value: number }>;
  formatValue?: (value: number) => string;
}) {
  const maximum = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="rounded-xl border border-white/10 p-3">
      <h4 className="text-sm font-semibold">{title}</h4>
      {rows.length ? (
        <ol className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.username}>
              <div className="mb-1 flex justify-between gap-3 text-xs">
                <span className="truncate">{row.label}</span>
                <span className="shrink-0 text-muted">{formatValue(row.value)}</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label={`${row.label}: ${formatValue(row.value)}`}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={row.value}
              >
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${(row.value / maximum) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2 text-xs text-muted">Noch keine erfassten Werte.</p>}
    </section>
  );
}

function ActivityWeeklyTrend({
  rows,
}: {
  rows: Array<{ date: string; website: number; minecraft: number }>;
}) {
  const maximum = Math.max(1, ...rows.flatMap((row) => [row.website, row.minecraft]));
  return (
    <section className="rounded-xl border border-white/10 p-3 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Teamaktivität · letzte 7 Tage</h4>
        <div className="flex gap-3 text-xs text-muted">
          <span><span className="mr-1 inline-block size-2 rounded-full bg-sky-400" />Website</span>
          <span><span className="mr-1 inline-block size-2 rounded-full bg-brand" />Minecraft aktiv</span>
        </div>
      </div>
      <ol className="mt-3 space-y-2">
        {rows.map((row) => (
          <li key={row.date} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-2 text-xs">
            <span className="text-muted">{dateLabel(row.date)}</span>
            <div className="space-y-1">
              <div
                className="h-1.5 rounded-full bg-sky-400"
                role="progressbar"
                aria-label={`${dateLabel(row.date)} Website: ${durationLabel(row.website)}`}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={row.website}
                style={{ width: `${(row.website / maximum) * 100}%` }}
              />
              <div
                className="h-1.5 rounded-full bg-brand"
                role="progressbar"
                aria-label={`${dateLabel(row.date)} Minecraft aktiv: ${durationLabel(row.minecraft)}`}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={row.minecraft}
                style={{ width: `${(row.minecraft / maximum) * 100}%` }}
              />
            </div>
            <span className="text-right text-muted">
              {durationLabel(row.website)} / {durationLabel(row.minecraft)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StaffActivityStats({
  people,
  title = "Aktivität diese Woche",
  presence,
  onSendInactivityReminder,
  reminderSending,
  remindersSent,
}: {
  people: Array<{ username: string; label: string; role?: string }>;
  title?: string;
  presence?: Record<string, { lastSeen?: number }>;
  onSendInactivityReminder?: (username: string) => void;
  reminderSending?: string | null;
  remindersSent?: Record<string, boolean>;
}) {
  const [website, setWebsite] = useState<ActivityReport | null>(null);
  const [minecraft, setMinecraft] = useState<ActivityReport | null>(null);
  const [errors, setErrors] = useState<{ website?: string; minecraft?: string }>({});
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [sortMode, setSortMode] = useState<"least" | "most" | "name">("least");
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const loginLogs = useLive<{ by?: string; action?: string; ts?: number }>(
    "staffLog",
    Boolean(presence) && expanded,
  );

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setErrors({});
      setWebsite(null);
      setMinecraft(null);
      const results = await Promise.allSettled([
        securityJson<unknown>("/api/staff-activity/weekly"),
        (async () => {
          const token = await ensureIdToken();
          if (!token) throw new Error("Bitte melde dich erneut an.");
          const response = await fetch(`${SITE.panelControlApi}/api/minecraft/staff-activity`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(8000),
          });
          if (!response.ok) throw new Error(`Anfrage fehlgeschlagen (${response.status}).`);
          return response.json() as Promise<unknown>;
        })(),
      ]);
      if (!active) return;
      const nextErrors: { website?: string; minecraft?: string } = {};
      if (results[0].status === "fulfilled" && isActivityReport(results[0].value)) {
        setWebsite(results[0].value);
      } else {
        setWebsite(null);
        nextErrors.website = results[0].status === "rejected"
          ? results[0].reason instanceof Error ? results[0].reason.message : "Nicht verfügbar."
          : "Antwort des Sicherheitsdienstes ist ungültig.";
      }
      if (results[1].status === "fulfilled" && isActivityReport(results[1].value)) {
        setMinecraft(results[1].value);
      } else {
        setMinecraft(null);
        nextErrors.minecraft = results[1].status === "rejected"
          ? results[1].reason instanceof Error ? results[1].reason.message : "Nicht verfügbar."
          : "Antwort des Minecraft-Panels ist ungültig.";
      }
      setErrors(nextErrors);
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [expanded, refreshKey]);

  useEffect(() => {
    if (!expanded) return;
    const timer = window.setInterval(() => setRefreshKey((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [expanded]);

  const today = dateInZurich();
  const start = activityWeekStart();
  const siteStart = websiteWeekStart();
  const days = Math.floor(
    (Date.parse(`${today}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86_400_000,
  ) + 1;
  const detailDates = Array.from({ length: 7 }, (_, index) => dateOffset(today, index - 6));
  const sortedPeople = [...people].sort((a, b) => {
    const left = ROLES.indexOf(asRole(a.role));
    const right = ROLES.indexOf(asRole(b.role));
    return left - right || a.username.localeCompare(b.username, "de");
  });
  const activityRows = sortedPeople.map(({ username, label, role }) => {
    const siteMember = website?.members[username];
    const gameMember = minecraft?.members[username];
    const game = gameMember?.minecraft;
    const siteSeconds = currentWeekActivity(siteMember?.website, siteStart);
    const siteReady = Boolean(siteMember);
    const gameReady = Boolean(gameMember && minecraft?.trackingReady);
    const metricsReady = Boolean(gameReady && game?.active && game.afk);
    const activeSeconds = currentWeekActivity(game?.active, start);
    const afkSeconds = currentWeekActivity(game?.afk, start);
    return {
      username,
      label,
      role,
      game,
      siteMember,
      siteReady,
      gameReady,
      metricsReady,
      siteSeconds,
      activeSeconds,
      afkSeconds,
      complete: siteReady && metricsReady,
      worldTimes: Object.entries(minecraft?.worldTime?.[username] || {})
        .filter(([, seconds]) => seconds > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de")),
    };
  });
  const summaryNow = Date.now();
  const onlineRows = presence
    ? sortedPeople.filter(({ username }) => {
        const lastSeen = presence[username]?.lastSeen || 0;
        return summaryNow - lastSeen < 45_000;
      })
    : [];
  const neverOnlineRows = presence && Object.keys(presence).length
    ? sortedPeople.filter(({ username }) => {
        const lastSeen = presence[username]?.lastSeen;
        return typeof lastSeen !== "number" || !Number.isFinite(lastSeen) || lastSeen <= 0;
      })
    : [];
  const topMinecraft = [...activityRows]
    .filter((row) => row.metricsReady && row.activeSeconds > 0)
    .sort((a, b) => b.activeSeconds - a.activeSeconds || a.label.localeCompare(b.label, "de"))
    .slice(0, 5)
    .map(({ username, label, activeSeconds }) => ({ username, label, value: activeSeconds }));
  const topWebsite = [...activityRows]
    .filter((row) => row.siteReady && row.siteSeconds > 0)
    .sort((a, b) => b.siteSeconds - a.siteSeconds || a.label.localeCompare(b.label, "de"))
    .slice(0, 5)
    .map(({ username, label, siteSeconds }) => ({ username, label, value: siteSeconds }));
  const loginCounts = new Map<string, number>();
  const weekStart = activityWeekStart();
  for (const log of Object.values(loginLogs)) {
    if (
      log.action === "Login"
      && typeof log.by === "string"
      && typeof log.ts === "number"
      && Number.isFinite(log.ts)
      && dateInZurich(log.ts) >= weekStart
    ) {
      loginCounts.set(log.by, (loginCounts.get(log.by) || 0) + 1);
    }
  }
  const topLogins = sortedPeople
    .map(({ username, label }) => ({ username, label, value: loginCounts.get(username) || 0 }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "de"))
    .slice(0, 5);
  const totalLogins = sortedPeople.reduce(
    (total, person) => total + (loginCounts.get(person.username) || 0),
    0,
  );
  const mostLogins = topLogins[0];
  const zeroMinecraftRows = activityRows.filter(
    (row) => row.metricsReady && row.activeSeconds === 0,
  );
  const hourTotals = Array.from({ length: 24 }, () => 0);
  for (const row of activityRows) {
    if (!row.metricsReady) continue;
    for (const hours of Object.values(row.game?.hourly || {})) {
      for (const [hour, bucket] of Object.entries(hours)) {
        hourTotals[Number(hour)] += bucket.active;
      }
    }
  }
  const busiestTeamHour = Math.max(...hourTotals) > 0 ? hourTotals.indexOf(Math.max(...hourTotals)) : null;
  const weeklyTrend = detailDates.map((date) => ({
    date,
    website: activityRows.reduce(
      (total, row) => total + (row.siteMember?.website?.daily[date] || 0),
      0,
    ),
    minecraft: activityRows.reduce(
      (total, row) => total + (row.metricsReady ? row.game?.active?.daily[date] || 0 : 0),
      0,
    ),
  }));
  const orderedActivityRows = [...activityRows].sort((a, b) => {
    if (sortMode === "name") return a.label.localeCompare(b.label, "de");
    if (a.complete !== b.complete) return a.complete ? 1 : -1;
    const activityDifference = a.activeSeconds - b.activeSeconds;
    return (sortMode === "least" ? activityDifference : -activityDifference)
      || a.label.localeCompare(b.label, "de");
  });
  return (
    <section className="card card-still space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {expanded ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setRefreshKey((value) => value + 1)}
              disabled={loading}
            >
              {loading ? "Lade…" : "Aktualisieren"}
            </button>
          ) : null}
          <button
            type="button"
            className="btn-ghost"
            aria-expanded={expanded}
            aria-controls={contentId}
            aria-label={
              expanded ? "Aktivitätsübersicht einklappen" : "Aktivitätsübersicht aufklappen"
            }
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Einklappen" : "Aktivität anzeigen"}
          </button>
        </div>
      </div>
      <div id={contentId} hidden={!expanded}>
        {loading ? <p className="text-sm text-muted">Aktivitätsdaten werden geladen…</p> : null}
        {errors.website ? (
          <p className="text-sm text-red-300" role="alert">
            Website: {errors.website}
          </p>
        ) : null}
        {errors.minecraft ? (
          <p className="text-sm text-red-300" role="alert">
            Minecraft: {errors.minecraft}
          </p>
        ) : null}
        {!loading && minecraft?.trackingReady === false && !errors.minecraft ? (
          <p className="text-sm text-amber-200">
            Die Minecraft-Brücke oder AlpenAFK-Statusverbindung ist noch nicht bereit. Neue
            aktive/AFK-Werte erscheinen, sobald die aktualisierte Bridge läuft.
          </p>
        ) : null}
        {!loading ? (
          <>
            <section aria-label="Team-Kurzüberblick">
              <h4 className="mb-2 text-sm font-semibold">Team auf einen Blick</h4>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {presence ? (
                  <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                    <p className="text-xs text-muted">Jetzt online</p>
                    <p className="mt-1 text-lg font-semibold">
                      {Object.keys(presence).length ? onlineRows.length : "—"}
                    </p>
                    <p className="text-xs text-muted">
                      {Object.keys(presence).length
                        ? onlineRows.map((row) => row.label).join(", ") || "Niemand aktuell online"
                        : "Präsenzdaten werden geladen"}
                    </p>
                  </article>
                ) : null}
                {presence ? (
                  <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                    <p className="text-xs text-muted">Erfasste Anmeldungen diese Woche</p>
                    <p className="mt-1 text-lg font-semibold">{totalLogins}</p>
                    <p className="text-xs text-muted">
                        {mostLogins
                          ? `Am häufigsten: ${mostLogins.label} (${mostLogins.value})`
                          : "Aus dem Staff-Protokoll"}
                    </p>
                  </article>
                ) : null}
                <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                  <p className="text-xs text-muted">Am aktivsten · Minecraft diese Woche</p>
                  <p className="mt-1 text-lg font-semibold">
                    {topMinecraft[0] ? durationLabel(topMinecraft[0].value) : "—"}
                  </p>
                  <p className="text-xs text-muted">
                    {topMinecraft[0]?.label || (
                      minecraft?.trackingReady ? "Noch keine aktive Zeit erfasst" : "Minecraft-Messdaten fehlen"
                    )}
                  </p>
                </article>
                <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                  <p className="text-xs text-muted">Am längsten auf der Website diese Woche</p>
                  <p className="mt-1 text-lg font-semibold">
                    {topWebsite[0] ? durationLabel(topWebsite[0].value) : "—"}
                  </p>
                  <p className="text-xs text-muted">
                    {topWebsite[0]?.label || (
                      website ? "Noch keine aktive Zeit erfasst" : "Website-Messdaten fehlen"
                    )}
                  </p>
                </article>
                <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                  <p className="text-xs text-muted">Aktivste Minecraft-Stunde · letzte 30 Tage</p>
                  <p className="mt-1 text-lg font-semibold">
                    {busiestTeamHour === null
                      ? "—"
                      : `${String(busiestTeamHour).padStart(2, "0")}:00–${String((busiestTeamHour + 1) % 24).padStart(2, "0")}:00`}
                  </p>
                  <p className="text-xs text-muted">Teamweit, nur erfasste aktive Spielzeit</p>
                </article>
                <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                  <p className="text-xs text-muted">Keine aktive Minecraft-Zeit diese Woche</p>
                  <p className="mt-1 text-lg font-semibold">{zeroMinecraftRows.length}</p>
                  <p className="text-xs text-muted">
                    {zeroMinecraftRows.map((row) => row.label).join(", ") || "Alle mit Messdaten waren aktiv"}
                  </p>
                </article>
                {presence && Object.keys(presence).length ? (
                  <article className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                    <p className="text-xs text-muted">Noch nie im Staff-Center erfasst</p>
                    <p className="mt-1 text-lg font-semibold">{neverOnlineRows.length}</p>
                    <p className="text-xs text-muted">
                      {neverOnlineRows.map((row) => row.label).join(", ") || "Für alle gibt es einen Login-Zeitpunkt"}
                    </p>
                  </article>
                ) : null}
              </div>
            </section>
            <div className="grid gap-3 lg:grid-cols-2">
              {presence ? (
                <ActivityRankingChart
                  title="Erfasste Anmeldungen · Top 5 diese Woche"
                  rows={topLogins}
                  formatValue={(count) => `${count} ×`}
                />
              ) : null}
              <ActivityRankingChart title="Minecraft aktiv · Top 5 diese Woche" rows={topMinecraft} />
              <ActivityRankingChart title="Website aktiv · Top 5 diese Woche" rows={topWebsite} />
              <ActivityWeeklyTrend rows={weeklyTrend} />
              <p className="text-xs text-muted lg:col-span-2">
                Die Anmeldezahl stammt aus gespeicherten erfolgreichen Login-Ereignissen im Staff-Protokoll.
                Website-Werte zeigen aktive Zeit; einzelne Seitenaufrufe werden nicht gezählt.
              </p>
            </div>
          </>
        ) : null}
        {!loading && people.length > 0 ? (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="text-xs text-muted">
              Aktivitätswerte zeigen Nutzung, nicht erledigte Arbeit. Vergleiche sie bei Bedarf mit
              den Aufgaben.
            </p>
            <label className="text-xs text-muted">
              Sortieren nach
              <select
                className="field mt-1 min-w-48 py-1.5 text-sm"
                value={sortMode}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "least" || value === "most" || value === "name") setSortMode(value);
                }}
              >
                <option value="least">Minecraft aktiv · wenigste zuerst</option>
                <option value="most">Minecraft aktiv · meiste zuerst</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
          </div>
        ) : null}
        {!loading && people.length === 0 ? (
          <p className="text-sm text-muted">Keine aktiven Staff-Konten.</p>
        ) : null}
        {!loading && people.length > 0 ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {orderedActivityRows.map((row) => {
              const { username, label, role, game } = row;
              const peakHour = busiestHour(game);
              const detailsReady = row.metricsReady;
              const messagesReady = Boolean(
                row.gameReady && game?.publicMessages && game.privateCommands,
              );
              const worldConsent = minecraft?.worldTimeConsent?.[username] === true;
              return (
                <article
                  key={`${username}-activity`}
                  className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                >
                  <header className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold">{label}</h4>
                      <p className="text-xs text-muted">
                        {role ? roleLabel(role) : "Teammitglied"}
                        {minecraft?.minecraftNames?.[username]
                          ? ` · Minecraft: ${minecraft.minecraftNames[username]}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-semibold">
                        {row.metricsReady ? durationLabel(row.activeSeconds) : "—"}
                      </p>
                      <p className="text-xs text-muted">Minecraft aktiv · diese Woche</p>
                    </div>
                  </header>
                  <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Website aktiv</dt>
                      <dd className="mt-1 font-medium">
                        {row.siteReady ? durationLabel(row.siteSeconds) : "Nicht erfasst"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Minecraft aktiv</dt>
                      <dd className="mt-1 font-medium">
                        {row.metricsReady ? durationLabel(row.activeSeconds) : "Daten fehlen"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Minecraft AFK</dt>
                      <dd className="mt-1 font-medium">
                        {row.metricsReady ? durationLabel(row.afkSeconds) : "Daten fehlen"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Ø Minecraft aktiv / Tag</dt>
                      <dd className="mt-1 font-medium">
                        {row.metricsReady
                          ? `${Math.round(row.activeSeconds / days / 60)} min`
                          : "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Öffentliche Nachrichten</dt>
                      <dd className="mt-1 font-medium">
                        {messagesReady
                          ? currentWeekActivity(game?.publicMessages, start).toLocaleString("de-CH")
                          : "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/5 p-3">
                      <dt className="text-xs text-muted">Private Befehle*</dt>
                      <dd className="mt-1 font-medium">
                        {messagesReady
                          ? currentWeekActivity(game?.privateCommands, start).toLocaleString(
                              "de-CH",
                            )
                          : "—"}
                      </dd>
                    </div>
                    {presence ? (
                      <div className="rounded-lg bg-white/5 p-3">
                        <dt className="text-xs text-muted">Erfasste Anmeldungen diese Woche</dt>
                        <dd className="mt-1 font-medium">
                            {(loginCounts.get(username) || 0).toLocaleString("de-CH")}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`rounded-full border px-2 py-1 ${row.complete ? "border-emerald-500/40 text-emerald-200" : "border-amber-500/40 text-amber-200"}`}
                    >
                      {row.complete ? "Messdaten vollständig" : "Messdaten unvollständig"}
                    </span>
                    {worldConsent ? (
                      minecraft?.worldTimeTrackingReady === false ? (
                        <span className="text-amber-200">Weltzeit-Bridge wartet</span>
                      ) : row.worldTimes.length ? (
                        row.worldTimes.map(([world, seconds]) => (
                          <span
                            key={world}
                            className="rounded-full border border-white/15 px-2 py-1"
                          >
                            {world} · {durationLabel(seconds)}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted">Noch keine Weltzeit</span>
                      )
                    ) : (
                      <span className="text-muted">Keine separate Weltzeit-Freigabe</span>
                    )}
                  </div>
                  {totalActivity(game?.legacy) > 0 ? (
                    <p className="mt-2 text-xs text-amber-200">
                      Historische Minecraft-Zeit inkl. AFK:{" "}
                      {durationLabel(totalActivity(game?.legacy))}
                    </p>
                  ) : null}
                  {onSendInactivityReminder && role === "builder" ? (
                    <div className="mt-3">
                      <button
                        className="btn-ghost"
                        type="button"
                        disabled={Boolean(reminderSending) || remindersSent?.[username] === true}
                        onClick={() => onSendInactivityReminder(username)}
                      >
                        {reminderSending === username
                          ? "Erinnerung wird geprüft…"
                          : remindersSent?.[username]
                            ? "Erinnerung gesendet"
                            : "Inaktivität prüfen & erinnern"}
                      </button>
                      {remindersSent?.[username] ? (
                        <p className="mt-1 text-xs text-muted" role="status">
                          An die hinterlegte persönliche E-Mail-Adresse gesendet.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <details className="mt-3 rounded-lg border border-white/10 px-3 py-2">
                    <summary className="cursor-pointer text-sm font-medium">
                      Tagesverlauf · letzte 7 Tage
                    </summary>
                    <p className="mt-2 text-xs text-muted">
                      Aktivste Stunde der letzten 30 Tage:{" "}
                      {peakHour === null
                        ? "noch keine aktiven Werte"
                        : `${String(peakHour).padStart(2, "0")}:00–${String((peakHour + 1) % 24).padStart(2, "0")}:00 Uhr`}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {detailDates.map((date) => (
                        <div key={date} className="rounded-lg bg-white/5 p-3">
                          <h5 className="text-xs font-semibold">{dateLabel(date)}</h5>
                          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                            <dt className="text-muted">Website aktiv</dt>
                            <dd>
                              {row.siteReady
                                ? durationLabel(row.siteMember?.website?.daily[date] || 0)
                                : "—"}
                            </dd>
                            <dt className="text-muted">Minecraft aktiv</dt>
                            <dd>
                              {detailsReady ? durationLabel(game?.active?.daily[date] || 0) : "—"}
                            </dd>
                            <dt className="text-muted">AFK</dt>
                            <dd>
                              {detailsReady ? durationLabel(game?.afk?.daily[date] || 0) : "—"}
                            </dd>
                            <dt className="text-muted">Öffentliche Nachrichten</dt>
                            <dd>
                              {messagesReady
                                ? (game?.publicMessages?.daily[date] || 0).toLocaleString("de-CH")
                                : "—"}
                            </dd>
                            <dt className="text-muted">Private Befehle*</dt>
                            <dd>
                              {messagesReady
                                ? (game?.privateCommands?.daily[date] || 0).toLocaleString("de-CH")
                                : "—"}
                            </dd>
                            {game?.legacy?.daily[date] ? (
                              <>
                                <dt className="text-muted">Historisch inkl. AFK</dt>
                                <dd>{durationLabel(game.legacy.daily[date])}</dd>
                              </>
                            ) : null}
                          </dl>
                        </div>
                      ))}
                    </div>
                  </details>
                </article>
              );
            })}
            <p className="text-xs text-muted xl:col-span-2">
              * Private Befehle sind Nutzungsversuche; Inhalte und Empfänger werden nicht gezählt.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function Roster({
  owner,
  viewRole,
  username,
  note,
}: {
  owner: boolean;
  viewRole: string;
  username: string;
  note: (text: string) => void;
}) {
  const buildmanagerView = viewRole === "buildmanager";
  const users = useLive<{
    role?: string;
    disabled?: boolean;
    lateDays?: number;
    displayName?: string;
    profileColor?: string;
  }>(
    "staffDirectory",
    true,
    buildmanagerView ? { orderBy: "role", equalTo: "builder" } : undefined,
  );
  const accountSettings = useLive<{
    lateHours?: number;
    lateHoursVersion?: number;
    lateDaysVersion?: number;
    activityConsent?: { minecraftName?: unknown };
  }>("staffUsers", owner);
  const ownDirectory = useLive<unknown>(
    `staffDirectory/${encodeURIComponent(username)}`,
    buildmanagerView,
  );
  const presence = useLive<{ lastSeen?: number; writingAt?: number }>("presence", !buildmanagerView);
  const tasks = useLive<{ title?: string; assignee?: string; by?: string; acceptedBy?: string; status?: string; done?: boolean; ts?: number; updatedAt?: number }>("tasks", !buildmanagerView);
  const absences = useLive<{ by?: string; from?: string; until?: string }>("absences", !buildmanagerView);
  const [gameReport, setGameReport] = useState<ActivityReport | null>(null);
  const [gameActivityError, setGameActivityError] = useState<string | null>(null);
  const [reminderSending, setReminderSending] = useState<string | null>(null);
  const [remindersSent, setRemindersSent] = useState<Record<string, boolean>>({});
  const [memberProfiles, setMemberProfiles] = useState<Record<string, StaffProfile>>({});

  useEffect(() => {
    if (!owner) {
      setGameReport(null);
      setGameActivityError(null);
      return;
    }

    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const token = await ensureIdToken();
        if (!token) throw new Error("Bitte melde dich erneut an, um Minecraft-Aktivität zu prüfen.");
        const report = await loadMinecraftActivity(token);
        if (!active) return;
        setGameReport(report);
        setGameActivityError(null);
      } catch (error) {
        if (!active) return;
        setGameReport(null);
        setGameActivityError(error instanceof Error
          ? error.message
          : "Minecraft-Aktivität konnte nicht geprüft werden.");
      } finally {
        refreshing = false;
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [owner]);
  const now = Date.now();
  const today = dateInZurich(now);
  const absencePeriodsByName = new Map<string, StaffAbsencePeriod[]>();
  const activeAbsenceUntil = new Map<string, string>();
  for (const [, absence] of entries(absences)) {
    if (!absence.by || !absence.from || !absence.until) continue;
    const periods = absencePeriodsByName.get(absence.by) ?? [];
    periods.push(absence);
    absencePeriodsByName.set(absence.by, periods);
    if (absence.from <= today && today <= absence.until) {
      const currentUntil = activeAbsenceUntil.get(absence.by);
      if (!currentUntil || absence.until > currentUntil) {
        activeAbsenceUntil.set(absence.by, absence.until);
      }
    }
  }
  const away = new Set(activeAbsenceUntil.keys());
  const rank = new Map(ROLES.map((role, index) => [role, index]));
  const people = entries(users).filter(([, item]) => !item.disabled).sort((a, b) => {
    const left = rank.get(asRole(a[1].role)) ?? ROLES.length;
    const right = rank.get(asRole(b[1].role)) ?? ROLES.length;
    if (left !== right) return left - right;
    return a[0].localeCompare(b[0], "de");
  });
  const profileLookupKey = people.map(([name]) => name).join("\u001f");
  useEffect(() => {
    let active = true;
    const retryTimers = new Set<number>();
    const names = profileLookupKey.split("\u001f").filter(Boolean);
    const retryDelays = [1000, 4000];

    async function loadProfile(name: string, attempt = 0) {
      try {
        const profile = await fbGet<StaffProfile>(
          `staffChatProfiles/${encodeURIComponent(name)}`,
        );
        if (!active) return;
        const nextProfile = profile
          ? {
              displayName: typeof profile.displayName === "string" ? profile.displayName : undefined,
              profileColor: isStaffProfileColor(profile.profileColor) ? profile.profileColor : undefined,
              avatarData: isStaffProfileAvatar(profile.avatarData) ? profile.avatarData : undefined,
              minecraftName: isValidMinecraftUsername(profile.minecraftName)
                ? profile.minecraftName
                : undefined,
            }
          : null;
        setMemberProfiles((current) => {
          const next = { ...current };
          if (nextProfile) next[name] = nextProfile;
          else delete next[name];
          return next;
        });
      } catch (error) {
        if (!active) return;
        const retryDelay = retryDelays[attempt];
        if (retryDelay !== undefined) {
          const timer = window.setTimeout(() => {
            retryTimers.delete(timer);
            void loadProfile(name, attempt + 1);
          }, retryDelay);
          retryTimers.add(timer);
          return;
        }
        console.error(
          `[Staff Roster] PROFILE-ROSTER-001: Profil für ${name} konnte nicht geladen werden.`,
          error,
        );
      }
    }

    names.forEach((name) => void loadProfile(name));
    return () => {
      active = false;
      retryTimers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [profileLookupKey]);
  const hasBuildmanager = people.some(([, item]) => asRole(item.role) === "buildmanager");
  const buildmanagerRank = rank.get("buildmanager") ?? ROLES.length;
  const nextRoleIndex = people.findIndex(
    ([, item]) => (rank.get(asRole(item.role)) ?? ROLES.length) > buildmanagerRank,
  );
  const buildmanagerInsertIndex = nextRoleIndex < 0 ? people.length : nextRoleIndex;
  const emptyBuildmanagerSection = (
    <section className="py-2" aria-label="Buildmanager">
      <h3 className="text-sm font-semibold text-muted">Buildmanager</h3>
      <p className="card card-still mt-2 p-4 text-sm text-muted">Noch keine Buildmanager im Team.</p>
    </section>
  );
  const inactivityByName = new Map<string, {
    websiteLimitDays: number;
    websiteProgress: number;
    gameTracked: boolean;
    gameTimestamp: number | null;
    gameSlot: ReturnType<typeof latestMinecraftActivitySlot>;
    gameLimitHours: number;
    gameProgress: number;
    overdue: boolean;
  }>();
  for (const [name, item] of people) {
    const websiteActivity = staffActivityBaselineAfterAbsences(
      presence[name]?.lastSeen,
      absencePeriodsByName.get(name) ?? [],
      now,
    );
    const websiteLimitDays = lateDays(item.lateDays, accountSettings[name]?.lateDaysVersion);
    const websiteAgeDays = websiteActivity.timestamp !== null
      ? Math.max(0, (now - websiteActivity.timestamp) / 86_400_000)
      : websiteLimitDays;
    const gameLimitHours = staffInactivityHours(
      accountSettings[name]?.lateHours,
      accountSettings[name]?.lateHoursVersion,
    );
    const gameTracked = Boolean(
      gameReport?.trackingReady === true && gameReport.minecraftNames?.[name],
    );
    const gameActivity = gameReport?.members[name]?.minecraft;
    const gameTimestamp = gameTracked
      ? latestMinecraftActivityAt(gameActivity, now)
      : null;
    const gameSlot = gameTracked
      ? latestMinecraftActivitySlot(gameActivity, now)
      : null;
    const gameAgeHours = gameTimestamp !== null
      ? Math.max(0, (now - gameTimestamp) / 3_600_000)
      : gameLimitHours;
    inactivityByName.set(name, {
      websiteLimitDays,
      websiteProgress: websiteAgeDays / websiteLimitDays,
      gameTracked,
      gameTimestamp,
      gameSlot,
      gameLimitHours,
      gameProgress: gameAgeHours / gameLimitHours,
      overdue: gameTracked
        && !away.has(name)
        && !item.disabled
        && isStaffInactiveOnWebsiteAndMinecraft(
          websiteActivity.timestamp,
          websiteLimitDays,
          gameTimestamp,
          gameLimitHours,
          now,
        ),
    });
  }
  const late = people.filter(([name, item]) => {
    if (item.disabled || away.has(name)) return false;
    return inactivityByName.get(name)?.overdue === true;
  });

  async function sendInactivityReminder(targetUsername: string) {
    if (reminderSending) return;
    setReminderSending(targetUsername);
    try {
      const idToken = await ensureIdToken();
      if (!idToken) throw new Error("Bitte melde dich erneut an.");
      await requestStaffInactivityReminder({ idToken, username: targetUsername });
      setRemindersSent((current) => ({ ...current, [targetUsername]: true }));
      note(
        targetUsername.toLowerCase() === username.toLowerCase()
          ? "Aktivitätsstatus per E-Mail an dich gesendet"
          : `Inaktivitätserinnerung an ${targetUsername} versendet`,
      );
    } catch (error) {
      note(error instanceof Error ? error.message : "Die Erinnerung konnte nicht gesendet werden.");
    } finally {
      setReminderSending(null);
    }
  }

  if (buildmanagerView) {
    const selfRole = typeof ownDirectory.role === "string" ? ownDirectory.role : "";
    const selfDisabled = ownDirectory.disabled === true;
    const activityPeople = [
      ...people
        .filter(([, item]) => !item.disabled && asRole(item.role) === "builder")
        .map(([member, item]) => ({
          username: member,
          label: item.displayName || member,
          role: item.role,
        })),
      ...(!selfDisabled && selfRole === "buildmanager"
        ? [{
            username,
            label: typeof ownDirectory.displayName === "string" ? ownDirectory.displayName : username,
            role: selfRole,
          }]
        : []),
    ];
    return (
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Builder-Team</h2>
        <p className="text-sm text-muted">Aktivität deiner Builder und deines eigenen Kontos. Sortiert nach Rolle.</p>
        <StaffActivityStats
          people={activityPeople}
          title="Aktivität deiner Builder"
          onSendInactivityReminder={sendInactivityReminder}
          reminderSending={reminderSending}
          remindersSent={remindersSent}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Team</h2>
      <p className="text-sm text-muted">
        Eine Karte wird nur rot, wenn sowohl im Staff-Center als auch in Minecraft länger keine Aktivität erfasst wurde.
        Standard: 2 Tage ohne Website-Aktivität und 48 Stunden ohne aktive Spielzeit. Abwesenheitszeit zählt nicht.
        {owner ? " Beide Schwellen stellst du pro Account ein." : ""}
      </p>
      {owner && !gameReport ? (
        <p className="rounded-md border border-line px-3 py-2 text-sm text-muted" role="status">
          {gameActivityError
            ? `Minecraft-Aktivität konnte nicht geprüft werden; es wird keine rote Inaktivitätsmarkierung vergeben. ${gameActivityError}`
            : "Minecraft-Aktivität wird geprüft; bis dahin wird keine rote Inaktivitätsmarkierung vergeben."}
        </p>
      ) : null}
      {late.length ? (
        <p className="rounded-md border border-red-500 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          Weder auf der Website noch in Minecraft aktiv und nicht abwesend: {late.map(([name]) => name).join(", ")}
        </p>
      ) : null}
      {owner ? (
        <>
          <WeekStats />
          <StaffActivityStats
            people={people
              .filter(([, item]) => !item.disabled)
              .map(([username, item]) => ({
                username,
                label: item.displayName || username,
                role: item.role,
              }))}
            presence={presence}
          />
        </>
      ) : null}
      {people.map(([name, item], index) => {
        const role = asRole(item.role);
        const previous = index > 0 ? asRole(people[index - 1][1].role) : "";
        const seen = presence[name]?.lastSeen || 0;
        const writing = presence[name]?.writingAt || 0;
        const online = now - seen < 45_000;
        const typing = now - writing < 8_000;
        const absent = away.has(name);
        const absenceUntil = activeAbsenceUntil.get(name);
        const absenceDaysRemaining = staffAbsenceDaysRemaining(absenceUntil, today);
        const absenceUntilLabel = absenceUntil && absenceDaysRemaining !== null
          ? new Intl.DateTimeFormat("de-CH", {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(new Date(`${absenceUntil}T12:00:00.000Z`))
          : null;
        const inactivity = inactivityByName.get(name)!;
        const chatProfile = memberProfiles[name];
        const activityMinecraftName = gameReport?.minecraftNames?.[name];
        const accountMinecraftName = accountSettings?.[name]?.activityConsent?.minecraftName;
        const minecraftName = isValidMinecraftUsername(chatProfile?.minecraftName)
          ? chatProfile.minecraftName
          : isValidMinecraftUsername(activityMinecraftName)
            ? activityMinecraftName
            : isValidMinecraftUsername(accountMinecraftName)
              ? accountMinecraftName
              : undefined;
        const profileColor = isStaffProfileColor(chatProfile?.profileColor)
          ? chatProfile.profileColor
          : isStaffProfileColor(item.profileColor)
            ? item.profileColor
            : "#e1062c";
        const limit = inactivity.websiteLimitDays;
        const ratio = Math.min(inactivity.websiteProgress, inactivity.gameProgress);
        const tone = item.disabled
          ? "border-red-500 bg-red-950/40"
          : absent
            ? "border-sky-700"
            : !inactivity.gameTracked
              ? "border-zinc-700"
              : ratio < 0.34
                ? "border-emerald-500"
                : ratio < 0.67
                  ? "border-lime-600"
                  : ratio < 1
                    ? "border-amber-500 bg-amber-950/30"
                    : "border-red-600 bg-red-950/50";
        const open = entries(tasks).filter(([, task]) => {
          if (task.status === "archived" || task.done) return false;
          return task.acceptedBy === name || task.assignee === name;
        });
        const overdue = inactivity.overdue;
        const selfReminder = name.toLowerCase() === username.toLowerCase();
        return (
          <div key={name} className="min-w-0">
            {!hasBuildmanager && index === buildmanagerInsertIndex ? emptyBuildmanagerSection : null}
            {role !== previous ? <h3 className="pt-2 text-sm font-semibold text-muted">{roleLabel(role)}</h3> : null}
            <article className={`card card-still mt-2 border-2 p-4 text-sm ${tone}`}>
              <p className={`font-semibold${overdue ? " text-red-200" : ""}`}>
                <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-400" : "bg-zinc-500"}`} />
                <span className="mr-2 inline-flex align-middle">
                  <StaffProfileAvatar
                    username={item.displayName || name}
                    minecraftName={minecraftName}
                    avatarData={chatProfile?.avatarData}
                    color={profileColor}
                    className="size-10 text-xs"
                  />
                </span>
                {item.displayName || name}
                {item.displayName ? ` · @${name}` : ""}
                {" · "}
                {roleLabel(role)}
                {item.disabled ? " · pausiert" : ""}
                {absent
                  ? ` · abwesend${
                      absenceUntilLabel
                        ? ` · ${
                            absenceDaysRemaining === 0
                              ? "bis heute"
                              : absenceDaysRemaining === 1
                                ? "noch 1 Tag"
                                : `noch ${absenceDaysRemaining} Tage`
                          } · bis ${absenceUntilLabel}`
                        : ""
                    }`
                  : online
                    ? " · online"
                    : " · offline"}
                {typing ? " · schreibt" : ""}
              </p>
              <dl className={`mt-3 grid gap-x-4 gap-y-3 border-t border-line pt-3${owner ? " grid-cols-1 min-[26rem]:grid-cols-2" : ""}`}>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-faint">Zuletzt auf der Website</dt>
                  <dd className="mt-1 break-words text-sm text-muted">
                    {seen
                      ? `${formatWhen(seen)} · ${formatStaffLastSeenAge(seen, now)}`
                      : "Noch nie online"}
                  </dd>
                </div>
                {owner ? (
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-faint">Zuletzt in Minecraft</dt>
                    <dd className="mt-1 break-words text-sm text-muted">
                      {!gameReport
                        ? gameActivityError
                          ? "Tracking nicht verfügbar"
                          : "Aktivität wird geprüft…"
                        : !inactivity.gameTracked
                          ? "Tracking nicht zugeordnet"
                          : inactivity.gameSlot
                            ? formatMinecraftActivitySlot(inactivity.gameSlot, now)
                            : "Noch keine Minecraft-Zeit im Tracking erfasst"}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {owner ? (
                <div className="mt-3 grid grid-cols-2 items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs text-muted max-[30rem]:grid-cols-1">
                  <label className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="min-w-0">Website rot nach</span>
                    <input
                      className="field w-16 shrink-0 py-1"
                      type="number"
                      min={1}
                      max={30}
                      defaultValue={limit}
                      key={`${name}-days-${limit}`}
                      onBlur={(event) => {
                        const next = lateDays(event.target.value, 2);
                        event.target.value = String(next);
                        if (next === limit) return;
                        void fbUpdate(`staffUsers/${name}`, { lateDays: next, lateDaysVersion: 2 })
                          .then(() => fbUpdate(`staffDirectory/${name}`, { lateDays: next }))
                          .then(() => note("Website-Inaktivitätsschwelle gespeichert"))
                          .catch((error) =>
                            note(error instanceof Error ? error.message : "Speichern fehlgeschlagen"),
                          );
                      }}
                    />
                    <span className="shrink-0">Tagen</span>
                  </label>
                  <label className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="min-w-0">Ingame rot nach</span>
                    <input
                      className="field w-20 shrink-0 py-1"
                      type="number"
                      min={1}
                      max={720}
                      defaultValue={inactivity.gameLimitHours}
                      key={`${name}-hours-${inactivity.gameLimitHours}`}
                      onBlur={(event) => {
                        const next = staffInactivityHours(event.target.value, 2);
                        event.target.value = String(next);
                        if (next === inactivity.gameLimitHours) return;
                        void fbUpdate(`staffUsers/${name}`, { lateHours: next, lateHoursVersion: 2 })
                          .then(() => note("Minecraft-Inaktivitätsschwelle gespeichert"))
                          .catch((error) =>
                            note(error instanceof Error ? error.message : "Speichern fehlgeschlagen"),
                          );
                      }}
                    />
                    <span className="shrink-0">h</span>
                  </label>
                </div>
              ) : (
                <p className="mt-3 border-t border-line pt-3 text-xs text-faint">
                  Inaktivitätsstatus berücksichtigt Website- und Minecraft-Aktivität sowie eingetragene Abwesenheiten.
                </p>
              )}
              {open.length ? (
                <ul className="mt-2 space-y-1 text-muted">
                  {open.map(([key, task]) => (
                    <li key={key}>{task.title}<Neu ts={task.ts} updatedAt={task.updatedAt} /></li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-muted">Keine offene Aufgabe</p>}
              {owner && (selfReminder || overdue) ? (
                <div className="mt-3">
                  <button
                    className="btn-ghost"
                    type="button"
                    disabled={Boolean(reminderSending) || (!selfReminder && remindersSent[name] === true)}
                    onClick={() => void sendInactivityReminder(name)}
                  >
                    {reminderSending === name
                      ? "Erinnerung wird gesendet…"
                      : selfReminder
                        ? "Aktivitätsstatus an mich senden"
                        : remindersSent[name]
                          ? "Erinnerung gesendet"
                          : "Inaktivitätserinnerung per E-Mail"}
                  </button>
                  {remindersSent[name] ? (
                    <p className="mt-1 text-xs text-muted" role="status">
                      {selfReminder
                        ? "Aktivitätsstatus per E-Mail gesendet."
                        : "An die hinterlegte persönliche E-Mail-Adresse gesendet."}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </article>
          </div>
        );
      })}
      {!hasBuildmanager && buildmanagerInsertIndex === people.length ? emptyBuildmanagerSection : null}
    </div>
  );
}

