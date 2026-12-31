import { useEffect, useMemo, useState, type FormEvent } from "react";
import { countdown, useFbValue, type LiveStream, type NewsCategory, type NewsItem, type ServerStatus } from "@/lib/alpen/broadcast";
import { fbGet, fbPush, fbRemove, fbSet, fbUpdate, formatWhen, type StaffSession } from "@/lib/alpen/staff";
import { currentLogin, ensureIdToken } from "@/lib/alpen/fb-auth";
import { autoSeason, SEASONS } from "@/lib/alpen/seasons";
import { groupLiveNotices } from "@/lib/alpen/live-notices";
import { liveStreamDestinations, normalizeStreamLink, normalizeStreamPlatforms, STREAM_PLATFORMS } from "@/lib/alpen/live-platforms";
import { MascotView } from "@/components/site/mascot-art";
import { SITE } from "@/lib/alpen/site";

const CATS: NewsCategory[] = ["Update", "Regel", "Command", "Event", "Wartung", "Neu"];

export function NewsEditor({ user, note }: { user: StaffSession; note: (text: string) => void }) {
  const raw = useFbValue<Record<string, NewsItem>>("changelog");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<NewsCategory>("Update");
  const [url, setUrl] = useState("");
  const [published, setPublished] = useState(true);
  const rows = Object.entries(raw ?? {}).sort((a, b) => (b[1].date || 0) - (a[1].date || 0));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return note("Titel fehlt");
    await fbPush("changelog", {
      title: title.trim(),
      description: description.trim(),
      category,
      url: url.trim(),
      published,
      date: Date.now(),
      by: user.username,
    });
    setTitle("");
    setDescription("");
    setUrl("");
    note(published ? "News veröffentlicht" : "Entwurf gespeichert");
  }

  return (
    <div className="space-y-4">
      <form className="card card-still p-5" onSubmit={(event) => void save(event)}>
        <h2 className="text-lg font-semibold">News schreiben</h2>
        <input className="field mt-3" placeholder="Titel" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="field mt-2 min-h-28" placeholder="Text. **fett** und Zeilenumbrüche gehen." value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value as NewsCategory)}>
            {CATS.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <input className="field" placeholder="Link, optional" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
          Öffentlich sichtbar
        </label>
        <button className="btn-brand mt-4" type="submit">Speichern</button>
      </form>
      <ul className="space-y-2">
        {rows.map(([id, item]) => (
          <li key={id} className="card card-still flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-semibold">{item.title}</p>
              <p className="text-muted">{item.category} · {item.published ? "sichtbar" : "Entwurf"} · {formatWhen(item.date)}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={() => void fbUpdate(`changelog/${id}`, { published: !item.published }).then(() => note(item.published ? "Versteckt" : "Sichtbar"))}>
                {item.published ? "Verstecken" : "Zeigen"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => void fbRemove(`changelog/${id}`).then(() => note("Gelöscht"))}>
                Löschen
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const QUICK: { type: string; label: string; title: string; message: string }[] = [
  { type: "online", label: "Online ✓", title: "Online", message: "Alles läuft stabil." },
  { type: "restarting", label: "Neustart 🔄", title: "Neustart", message: "Server startet neu – bitte kurz warten." },
  { type: "maintenance", label: "Wartung 🛠️", title: "Wartung", message: "Wartungsarbeiten – wir sind bald zurück." },
  { type: "down", label: "Down ⛔", title: "Nicht erreichbar", message: "Server aktuell nicht erreichbar." },
];

export function StatusDesk({ user, note }: { user: StaffSession; note: (text: string) => void }) {
  const status = useFbValue<ServerStatus>("site_status/active");
  const log = useFbValue<Record<string, ServerStatus>>("site_status/log");
  const [type, setType] = useState("event");
  const [message, setMessage] = useState("");
  const [until, setUntil] = useState("");
  const recent = useMemo(
    () => Object.values(log ?? {}).sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0)).slice(0, 10),
    [log],
  );

  async function publish(nextType: string, title: string, text: string, expires: number | null) {
    const current = (await fbGet<ServerStatus>("site_status/active")) || {};
    const body: ServerStatus = {
      ...current,
      type: nextType,
      status_type: nextType,
      title,
      message: text.slice(0, 120),
      is_active: nextType === "online" ? Boolean(current.lockdown) : true,
      lockdown: Boolean(current.lockdown),
      expires_at: expires,
      created_by: user.username,
      updated_by: user.username,
      updated_at: Date.now(),
    };
    await fbSet("site_status/active", body);
    await fbPush("site_status/log", body);
    note(nextType === "online" ? "Status: online" : "Status gesetzt");
  }

  return (
    <div className="space-y-4">
      <div className="card card-still p-5">
        <h2 className="text-lg font-semibold">Vorschau</h2>
        <p className="mt-2 text-sm text-muted">
          {status?.is_active && status.type && status.type !== "online"
            ? `${status.type}: ${status.message || status.title}`
            : "Kein Banner. Der Server gilt als online."}
          {status?.expires_at ? ` · ${countdown(status.expires_at) || "abgelaufen"}` : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map((item) => (
            <button key={item.type} type="button" className="btn-ghost" onClick={() => void publish(item.type, item.title, item.message, null)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <form
        className="card card-still p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if ((type === "event" || type === "custom") && !message.trim()) return note("Text fehlt");
          const expires = until ? new Date(until).getTime() : null;
          const preset = QUICK.find((item) => item.type === type);
          void publish(type, preset?.title || (type === "event" ? "Event" : "Hinweis"), message || preset?.message || "", expires);
        }}
      >
        <h2 className="text-lg font-semibold">Eigener Status</h2>
        <select className="field mt-3" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="event">Event</option>
          <option value="custom">Hinweis</option>
          <option value="restarting">Neustart</option>
          <option value="maintenance">Wartung</option>
          <option value="down">Down</option>
          <option value="online">Online</option>
        </select>
        <textarea className="field mt-2 min-h-20" maxLength={120} placeholder="Nachricht, max. 120 Zeichen" value={message} onChange={(e) => setMessage(e.target.value.slice(0, 120))} />
        <p className="mt-1 text-xs text-faint">{message.length}/120</p>
        <label className="mt-2 block text-sm">
          Gilt bis, optional
          <input className="field mt-1" type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <button className="btn-brand mt-4" type="submit">Status setzen</button>
      </form>
      <ul className="space-y-2">
        {recent.map((item, index) => (
          <li key={`${item.updated_at}-${index}`} className="text-sm text-muted">
            {formatWhen(item.updated_at)} · {item.updated_by || item.created_by || "Team"} · {item.type} · {item.message || item.title}
          </li>
        ))}
      </ul>
    </div>
  );
}

type StreamLiveStat = {
  uid: string;
  username: string;
  liveCount: number;
  isLive: boolean;
  lastStartedAt: number | null;
  lastEndedAt: number | null;
  scheduledStartAt: number | null;
  scheduledEndAt: number | null;
};

type StreamLiveAction =
  | { action: "start"; endsAt?: number }
  | { action: "stop" | "cancel" }
  | { action: "schedule"; startsAt: number; endsAt?: number };

function isStreamLiveStat(row: unknown): row is StreamLiveStat {
  if (!row || typeof row !== "object" || Array.isArray(row)) return false;
  const value = row as Record<string, unknown>;
  return (
    typeof value.uid === "string" &&
    typeof value.username === "string" &&
    typeof value.liveCount === "number" &&
    Number.isSafeInteger(value.liveCount) &&
    value.liveCount >= 0 &&
    typeof value.isLive === "boolean" &&
    (value.lastStartedAt === null ||
      (typeof value.lastStartedAt === "number" && Number.isSafeInteger(value.lastStartedAt))) &&
    (value.lastEndedAt === null ||
      (typeof value.lastEndedAt === "number" && Number.isSafeInteger(value.lastEndedAt))) &&
    (value.scheduledStartAt === null ||
      (typeof value.scheduledStartAt === "number" && Number.isSafeInteger(value.scheduledStartAt))) &&
    (value.scheduledEndAt === null ||
      (typeof value.scheduledEndAt === "number" && Number.isSafeInteger(value.scheduledEndAt)))
  );
}

async function requestStreamLive(
  method: "GET" | "POST",
  body?: StreamLiveAction,
): Promise<{ streams: StreamLiveStat[]; liveCount?: number; isLive?: boolean; scheduledStartAt?: number | null }> {
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte melde dich erneut im Staff-Center an.");
  const endpoint = new URL(
    method === "GET" ? "/api/minecraft/live-stream/stats" : "/api/minecraft/live-stream",
    SITE.panelControlApi,
  );
  const response = await fetch(endpoint, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      Accept: "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Die Minecraft-Live-API lieferte eine ungültige Antwort (${response.status}).`);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Die Minecraft-Live-API lieferte ungültige Daten.");
  }
  const data = payload as Record<string, unknown>;
  if (!response.ok || data.ok !== true) {
    throw new Error(typeof data.error === "string" ? data.error : `Live-Aktion fehlgeschlagen (${response.status}).`);
  }
  if (method === "GET") {
    if (!Array.isArray(data.streams)) throw new Error("Die Live-Statistik enthält ungültige Einträge.");
    const streams = data.streams.filter(isStreamLiveStat);
    if (streams.length !== data.streams.length) throw new Error("Die Live-Statistik enthält ungültige Einträge.");
    return { streams };
  }
  if (typeof data.liveCount !== "number" || !Number.isSafeInteger(data.liveCount) || data.liveCount < 0) {
    throw new Error("Die Minecraft-Live-API lieferte keinen gültigen Live-Zähler.");
  }
  if (typeof data.isLive !== "boolean") throw new Error("Die Minecraft-Live-API lieferte keinen gültigen Live-Status.");
  if (
    data.scheduledStartAt !== null &&
    data.scheduledStartAt !== undefined &&
    (typeof data.scheduledStartAt !== "number" || !Number.isSafeInteger(data.scheduledStartAt))
  ) {
    throw new Error("Die Minecraft-Live-API lieferte keine gültige geplante Startzeit.");
  }
  return {
    streams: [],
    liveCount: data.liveCount,
    isLive: data.isLive,
    scheduledStartAt: data.scheduledStartAt as number | null | undefined,
  };
}

export function StreamDesk({ user, note }: { user: StaffSession; note: (text: string) => void }) {
  const live = useFbValue<LiveStream>("live_streams/active");
  const [platforms, setPlatforms] = useState<string[]>(["twitch"]);
  const [title, setTitle] = useState("");
  const [platformLinks, setPlatformLinks] = useState<Record<string, string>>({});
  const [name, setName] = useState(user.username);
  const [previewDirty, setPreviewDirty] = useState(false);
  const [when, setWhen] = useState("now");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [liveCount, setLiveCount] = useState<number | null>(null);
  const [statsError, setStatsError] = useState("");
  const [clock, setClock] = useState(Date.now());
  const scheduled = Boolean(live?.is_live && live.started_at && live.started_at > clock);
  const onAir = Boolean(
    live?.is_live &&
    !scheduled &&
    (!live.ends_at || live.ends_at > clock),
  );
  const mine = !live?.uid || live.uid === user.uid || Boolean(live?.ends_at && live.ends_at <= clock);
  const occupiedByOther = Boolean(live?.is_live && !mine);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void fbGet<LiveStream>(`live_streams/profiles/${user.uid}`).then((row) => {
      if (!row) return;
      setPlatforms(normalizeStreamPlatforms(row.platforms, row.platform));
      setPlatformLinks({
        ...(row.platform && row.url ? { [row.platform]: row.url } : {}),
        ...(row.platformLinks || {}),
      });
      if (row.streamer_name) setName(row.streamer_name);
    }).catch(() => {});
  }, [user.uid]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void requestStreamLive("GET")
        .then(({ streams }) => {
          if (!active) return;
          setLiveCount(streams.find((row) => row.uid === user.uid)?.liveCount ?? 0);
          setStatsError("");
        })
        .catch((error: unknown) => {
          if (active) setStatsError(error instanceof Error ? error.message : "Live-Zähler konnte nicht geladen werden.");
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user.uid]);

  async function goLive(event: FormEvent) {
    event.preventDefault();
    const selectedPlatforms = STREAM_PLATFORMS.filter(({ id }) => platforms.includes(id));
    if (!selectedPlatforms.length) {
      const text = "Bitte mindestens eine Plattform auswählen.";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    const normalizedLinks: Record<string, string> = {};
    for (const item of selectedPlatforms) {
      const link = normalizeStreamLink(item.id, platformLinks[item.id] || "");
      if (!link) {
        const host = item.placeholder.replace(/^https?:\/\//, "").split("/")[0];
        const text = item.id === "other"
          ? "Bitte einen vollständigen, gültigen Link zu deiner Streaming-Plattform eintragen."
          : `Der ${item.label}-Link muss zu ${host} gehören.`;
        setMsg({ ok: false, text });
        note(text);
        return;
      }
      normalizedLinks[item.id] = link;
    }
    if (title.length > 80) {
      const text = "Titel max. 80 Zeichen";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    const uid = user.uid || currentLogin()?.uid || "";
    if (!uid) {
      const text = "Die Anmeldung hat keine ID. Bitte neu einloggen und noch einmal live gehen.";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    if (live?.is_live && live.uid !== uid) {
      const text = "Ein anderer Stream ist gerade aktiv. Bitte warte, bis er beendet ist.";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    const started = when === "now" || !start ? Date.now() : new Date(start).getTime();
    const ends = end ? new Date(end).getTime() : 0;
    if (when === "later" && (!Number.isSafeInteger(started) || started <= Date.now())) {
      const text = "Bitte wähle für den geplanten Stream eine zukünftige Startzeit.";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    if (end && (!Number.isSafeInteger(ends) || ends <= started)) {
      const text = "Die Endzeit muss nach der Startzeit liegen.";
      setMsg({ ok: false, text });
      note(text);
      return;
    }
    const primaryPlatform = selectedPlatforms[0]!;
    const body: LiveStream = {
      streamer_name: name.trim() || user.username,
      platform: primaryPlatform.id,
      platforms: selectedPlatforms.map(({ id }) => id),
      title: title.trim().slice(0, 80),
      url: normalizedLinks[primaryPlatform.id],
      platformLinks: normalizedLinks,
      started_at: started,
      is_live: true,
      created_by: user.username,
      uid,
    };
    if (ends > started) body.ends_at = ends;
    setBusy(true);
    setMsg(null);
    try {
      await fbSet("live_streams/active", body);
      let actionResult: { streams: StreamLiveStat[]; liveCount?: number };
      try {
        const action: StreamLiveAction = when === "later"
          ? {
            action: "schedule",
            startsAt: started,
            ...(ends > started ? { endsAt: ends } : {}),
          }
          : {
            action: "start",
            ...(ends > started ? { endsAt: ends } : {}),
          };
        actionResult = await requestStreamLive("POST", action);
      } catch (actionError) {
        try {
          await fbSet("live_streams/active", { ...body, is_live: false });
        } catch (rollbackError) {
          const actionMessage = actionError instanceof Error ? actionError.message : "Minecraft-Live-Schaltung fehlgeschlagen.";
          const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : "Website-Status konnte nicht zurückgesetzt werden.";
          throw new Error(`${actionMessage} Zusätzlich konnte der Website-Status nicht zurückgesetzt werden: ${rollbackMessage}`);
        }
        throw actionError;
      }
      setLiveCount(actionResult.liveCount ?? 0);
      setStatsError("");
      await fbSet(`live_streams/profiles/${uid}`, {
        streamer_name: body.streamer_name,
        platform: body.platform,
        platforms: body.platforms,
        url: body.url,
        platformLinks: body.platformLinks,
      }).catch(() => undefined);
      const self = await fbGet<{ notifyLive?: boolean }>(`staffUsers/${user.username}`).catch(() => null);
      if (when === "now" && self?.notifyLive !== false) {
        await fbSet(`live_streams/notices/${uid}`, {
          by: user.username,
          name: body.streamer_name,
          title: body.title,
          platform: body.platform,
          platforms: body.platforms,
          url: body.url,
          platformLinks: body.platformLinks,
          ts: Date.now(),
        }).catch(() => undefined);
      }
      setPreviewDirty(false);
      const text = when === "later"
        ? `Dein Stream ist für ${new Date(started).toLocaleString("de-CH")} geplant.`
        : "Du bist live. Der Hinweis steht jetzt auf der Startseite.";
      setMsg({ ok: true, text });
      note(text);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Speichern fehlgeschlagen";
      setMsg({ ok: false, text });
      note(text);
    } finally {
      setBusy(false);
    }
  }

  async function stopLive() {
    if (!live?.is_live) return;
    const cancelSchedule = Boolean(live.started_at && live.started_at > Date.now());
    setBusy(true);
    setMsg(null);
    try {
      await fbSet("live_streams/active", { ...live, is_live: false, uid: live.uid });
      try {
        await requestStreamLive("POST", { action: cancelSchedule ? "cancel" : "stop" });
      } catch (actionError) {
        try {
          await fbSet("live_streams/active", live);
        } catch (rollbackError) {
          const actionMessage = actionError instanceof Error ? actionError.message : "Minecraft-Live-Schaltung fehlgeschlagen.";
          const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : "Website-Status konnte nicht wiederhergestellt werden.";
          throw new Error(`${actionMessage} Zusätzlich konnte der Website-Status nicht wiederhergestellt werden: ${rollbackMessage}`);
        }
        throw actionError;
      }
      const text = cancelSchedule ? "Der geplante Stream wurde abgebrochen." : "Stream ist aus. Der Hinweis auf der Seite ist weg.";
      setMsg({ ok: true, text });
      note(text);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Speichern fehlgeschlagen";
      setMsg({ ok: false, text });
      note(text);
    } finally {
      setBusy(false);
    }
  }

  const selectedPlatforms = STREAM_PLATFORMS.filter(({ id }) => platforms.includes(id));
  const previewUsesLive = (onAir || scheduled) && !previewDirty;
  const previewPlatforms = previewUsesLive
    ? liveStreamDestinations(live).map(({ label }) => label)
    : selectedPlatforms.map(({ label }) => label);
  const platformLabel = previewPlatforms.join(" + ") || "Noch keine Plattform";
  const previewName = previewUsesLive
    ? live?.streamer_name?.trim() || name.trim() || user.username
    : name.trim() || user.username;
  const previewTitle = previewUsesLive
    ? live?.title?.trim() || "Streamtitel noch leer"
    : title.trim() || "Hier erscheint dein Streamtitel.";

  function togglePlatform(id: string) {
    setPreviewDirty(true);
    setPlatforms((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  return (
    <div className="stream-desk">
      <section className="stream-overview" aria-label="Streamstatus und Vorschau">
        <div className="stream-board">
          <section className="stream-panel" aria-labelledby="stream-status-title">
            <header className="stream-control-head">
              <div>
                <h3 id="stream-status-title" className="stream-control-label">Live-Status</h3>
                <p className="stream-control-subtitle">Website-Ankündigung und Minecraft-Status</p>
              </div>
              <span className={`stream-status-badge${onAir ? " is-on" : " is-off"}`} aria-live="polite">
                <i className="live-dot" aria-hidden="true" />
                {busy ? "Speichert" : onAir ? "Live" : scheduled ? "Geplant" : "Offline"}
              </span>
            </header>
            <p className="stream-control-hint">
              {live?.is_live && !mine
                ? `${live.streamer_name || "Ein Teammitglied"} ${scheduled ? "hat einen Stream geplant" : "ist live"}.`
                : busy
                  ? "Deine Änderung wird gespeichert."
                  : scheduled
                    ? `Dein Stream startet am ${new Date(live?.started_at || 0).toLocaleString("de-CH")}.`
                    : onAir
                      ? "Deine Stream-Karte ist auf der Website sichtbar."
                      : "Prüfe erst die Vorschau. Mit dem Startknopf veröffentlichst du sie."}
            </p>
            <button
              type="button"
              className={`stream-hook${onAir || scheduled ? " is-stop" : ""}`}
              disabled={busy || occupiedByOther}
              onClick={() => {
                if (onAir || scheduled) void stopLive();
                else {
                  const form = document.getElementById("stream-form");
                  if (form instanceof HTMLFormElement) form.requestSubmit();
                }
              }}
            >
              {busy
                ? "Wird gespeichert …"
                : onAir
                  ? "Stream beenden"
                  : scheduled
                    ? "Geplanten Stream absagen"
                    : "Jetzt live gehen"}
            </button>
            <p className="stream-live-count">
              {statsError
                ? <span role="status">{statsError}</span>
                : `Live-Starts seit Erfassung: ${liveCount === null ? "…" : liveCount}`}
            </p>
          </section>
          <figure className="stream-frame">
            <figcaption>
              <span>Vorschau der Website-Karte</span>
              <span className={`stream-preview-state${onAir ? " is-on" : ""}`}>
                {onAir ? "Live" : scheduled ? "Geplant" : "Entwurf"}
              </span>
            </figcaption>
            <div className={`stream-mini${onAir ? " is-on" : ""}`}>
              <div className="stream-mini-top">
                <span>AlpenSMP <b>·</b> Community</span>
                <span className="stream-mini-live">{onAir ? "Live" : scheduled ? "Start geplant" : "Vorschau"}</span>
              </div>
              <div className="stream-mini-content">
                <i className={`live-dot${onAir ? "" : " stream-dot-off"}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="stream-mini-kicker">{platformLabel}</p>
                  <p className="stream-mini-title">
                    {onAir ? `${previewName} streamt` : scheduled ? `${previewName} startet bald` : previewName}
                  </p>
                  <p className="stream-mini-description">{previewTitle}</p>
                </div>
              </div>
              <div className="stream-mini-footer">
                <span>{onAir ? "Öffentlich sichtbar" : scheduled ? "Wird zum Start sichtbar" : "Entwurf · nur für dich"}</span>
              </div>
            </div>
          </figure>
        </div>
      </section>

      <form id="stream-form" className="card card-still stream-form" onSubmit={(event) => void goLive(event)}>
        <header className="stream-form-head">
          <div>
            <p className="stream-kicker">Stream-Einstellungen</p>
            <h2 className="stream-form-title">{onAir ? "Angaben aktualisieren" : "Stream vorbereiten"}</h2>
            <p className="stream-form-copy">Name, Plattform und Titel erscheinen auf der Website-Karte. Den Titel auf Twitch oder YouTube änderst du direkt beim Anbieter.</p>
          </div>
        </header>

        <div className="stream-fields">
          <label className="stream-field">
            <span>Anzeigename</span>
            <input className="field" aria-describedby="stream-name-help" value={name} onChange={(e) => { setPreviewDirty(true); setName(e.target.value); }} placeholder={user.username} />
            <small id="stream-name-help" className="stream-field-help">Dieser Name steht auf deiner öffentlichen Live-Karte. Leer lassen nutzt deinen Staff-Namen.</small>
          </label>
          <fieldset className="stream-platform-picker stream-field-wide">
            <legend>Plattformen <span>Mehrfachauswahl möglich</span></legend>
            <p id="stream-platform-help" className="stream-platform-copy">Wähle jede Plattform aus, auf der du diesen Stream sendest. Für jede Auswahl erscheint darunter ein eigener Link; Besucher öffnen damit deinen Kanal.</p>
            <div className="stream-platform-options">
              {STREAM_PLATFORMS.map((item) => {
                const checked = platforms.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="stream-platform-choice"
                    data-selected={checked ? "true" : "false"}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePlatform(item.id)}
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="stream-platform-links stream-field-wide">
            {selectedPlatforms.map((item) => (
              <label key={item.id} className="stream-field">
                <span>{item.label}-Link</span>
                <input
                  className="field"
                  aria-describedby={`stream-link-help-${item.id}`}
                  placeholder={item.placeholder}
                  value={platformLinks[item.id] || ""}
                  onChange={(event) => setPlatformLinks((current) => ({
                    ...current,
                    [item.id]: event.target.value,
                  }))}
                />
                <small id={`stream-link-help-${item.id}`} className="stream-field-help">
                  {item.id === "other"
                    ? "Vollständiger Link zu deiner Streaming-Plattform; Besucher öffnen ihn über die Live-Karte."
                    : `Direkter Kanal-Link auf ${item.placeholder.replace(/^https?:\/\//, "").split("/")[0]}. Ein Link einer anderen Plattform wird abgelehnt.`}
                </small>
              </label>
            ))}
          </div>
          <label className="stream-field">
            <span className="stream-field-row">
              <span>Streamtitel</span>
              <span className="stream-char-count">{title.length}/80</span>
            </span>
            <input className="field" aria-describedby="stream-title-help" maxLength={80} value={title} onChange={(e) => { setPreviewDirty(true); setTitle(e.target.value.slice(0, 80)); }} placeholder="Woran arbeitest du heute?" />
            <small id="stream-title-help" className="stream-field-help">Dieser Text steht auf der Website-Karte. Den Titel auf deiner Streaming-Plattform änderst du dort selbst.</small>
          </label>
        </div>

        <fieldset className="stream-schedule">
          <legend>Wann startest du?</legend>
          <p id="stream-schedule-help" className="stream-schedule-help">„Jetzt live“ veröffentlicht sofort. „Später planen“ schaltet die Ankündigung zur ausgewählten Zeit frei.</p>
          <div className="stream-schedule-options">
            <button type="button" className={when === "now" ? "stream-schedule-choice is-active" : "stream-schedule-choice"} aria-describedby="stream-schedule-help" aria-pressed={when === "now"} onClick={() => setWhen("now")}>
              <span className="stream-schedule-icon" aria-hidden="true" />
              <span><strong>Jetzt live</strong><small>Direkt ankündigen</small></span>
            </button>
            <button type="button" className={when === "later" ? "stream-schedule-choice is-active" : "stream-schedule-choice"} aria-describedby="stream-schedule-help" aria-pressed={when === "later"} onClick={() => setWhen("later")}>
              <span className="stream-schedule-icon" aria-hidden="true" />
              <span><strong>Später planen</strong><small>Startzeit festlegen</small></span>
            </button>
          </div>
          {when === "later" ? (
            <label className="stream-field stream-field-wide stream-date-field">
              <span>Geplanter Start</span>
              <input className="field" aria-describedby="stream-date-help" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
          ) : null}
          <label className="stream-field stream-field-wide stream-date-field">
            <span>Ende <i>optional</i></span>
            <input className="field" aria-describedby="stream-date-help" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <p id="stream-date-help" className="stream-schedule-help">Zeiten richten sich nach deiner lokalen Zeitzone. Ohne Endzeit bleibt der Live-Status aktiv, bis du ihn oben beendest.</p>
        </fieldset>

        {msg ? (
          <p className={`stream-feedback${msg.ok ? " is-ok" : " is-error"}`} role="status">
            <span aria-hidden="true">{msg.ok ? "✓" : "!"}</span>
            {msg.text}
          </p>
        ) : null}

        <footer className="stream-form-footer">
          <p>{onAir ? "Das Formular aktualisiert die Website-Karte. Plattform-Titel bearbeitest du beim jeweiligen Anbieter." : when === "later" ? "Der Termin wird gespeichert und zur Startzeit auf der Website angekündigt." : "Der Start veröffentlicht deine Karte und aktiviert den Minecraft-Live-Status."}</p>
          <button className="btn-brand stream-submit" type="submit" disabled={busy || occupiedByOther}>
            {busy ? "Wird gespeichert …" : onAir ? "Stream-Details aktualisieren" : when === "later" ? "Stream planen" : "Jetzt live gehen"}
          </button>
        </footer>
      </form>
    </div>
  );
}

export function LiveNotices({ note }: { note: (text: string) => void }) {
  const rows = useFbValue<Record<string, { by?: string; name?: string; title?: string; ts?: number }>>("live_streams/notices");
  const list = groupLiveNotices(rows).slice(0, 5);
  const [streamStats, setStreamStats] = useState<StreamLiveStat[]>([]);
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void requestStreamLive("GET")
        .then(({ streams }) => {
          if (!active) return;
          setStreamStats(streams);
          setStatsError("");
        })
        .catch((error: unknown) => {
          if (active) setStatsError(error instanceof Error ? error.message : "Live-Statistik konnte nicht geladen werden.");
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function removeNotice(ids: string[]) {
    try {
      await Promise.all(ids.map((id) => fbRemove(`live_streams/notices/${id}`)));
      note(ids.length > 1 ? "Doppelte Live-Hinweise entfernt" : "Hinweis weg");
    } catch (err) {
      note(err instanceof Error ? err.message : "Hinweis konnte nicht entfernt werden");
    }
  }

  return (
    <div className="mt-4 space-y-2">
      {statsError ? <p className="rounded-md border border-red-500/60 px-3 py-2 text-sm text-red-200" role="alert">{statsError}</p> : null}
      {streamStats.length ? (
        <section className="rounded-md border border-line p-3" aria-label="Live-Starts der Streamer">
          <h2 className="mb-2 text-sm font-semibold">Streamer-Live-Starts seit Erfassung</h2>
          <ul className="space-y-1">
            {streamStats.map((stream) => (
              <li key={stream.uid} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {stream.username}
                  {stream.isLive ? " · LIVE" : stream.scheduledStartAt ? " · GEPLANT" : ""}
                </span>
                <span className="text-muted">
                  {stream.liveCount}×{stream.lastStartedAt ? ` · zuletzt ${formatWhen(stream.lastStartedAt)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {list.map(({ key, ids, item }) => (
        <p key={key} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">{item.name || item.by} ist live{item.title ? `: ${item.title}` : ""} · {formatWhen(item.ts)}</span>
          <button type="button" className="text-faint" aria-label="Live-Hinweis entfernen" onClick={() => void removeNotice(ids)}>
            ×
          </button>
        </p>
      ))}
    </div>
  );
}

export function SeasonDesk({ note }: { note: (text: string) => void }) {
  const saved = useFbValue<{ active?: string }>("season");
  const [pick, setPick] = useState("auto");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (saved?.active) setPick(saved.active);
  }, [saved?.active]);
  const preview = pick === "auto" ? autoSeason() : pick;
  const chosen = SEASONS.find((item) => item.key === preview);

  async function activate() {
    setBusy(true);
    try {
      await fbSet("season", { active: pick });
      window.dispatchEvent(new CustomEvent("alpen-season-pick", { detail: pick }));
      note(pick === "auto" ? "Saison folgt jetzt dem Datum" : "Season ist aktiv");
    } catch (err) {
      note(err instanceof Error ? err.message : "Speichern fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-still p-5">
      <h2 className="text-lg font-semibold">Season & Events</h2>
      <p className="mt-1 max-w-xl text-sm text-muted">Eine Karte wählen und aktivieren. Besucher sehen die neue Saison beim nächsten Laden, spätestens nach drei Minuten.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          className={`rounded-xl border px-3 py-3 text-left ${pick === "auto" ? "border-brand bg-brand/10" : "border-line bg-bg"}`}
          aria-pressed={pick === "auto"}
          onClick={() => setPick("auto")}
        >
          <span className="text-xl" aria-hidden="true">📅</span>
          <span className="mt-1 block font-semibold">Automatisch nach Datum</span>
          <span className="mt-1 block text-xs text-muted">Gerade: {chosen?.label || "Normal"}</span>
        </button>
        {SEASONS.filter((item) => item.key !== "default").map((item) => (
          <button
            key={item.key}
            type="button"
            className={`rounded-xl border px-3 py-3 text-left ${item.key === pick ? "border-brand bg-brand/10" : "border-line bg-bg"}`}
            aria-pressed={item.key === pick}
            onClick={() => setPick(item.key)}
          >
            <span className="mt-1 block font-semibold">{item.label}</span>
            <span className="mt-1 block text-xs text-muted">{item.months}</span>
          </button>
        ))}
        <button
          type="button"
          className={`rounded-xl border px-3 py-3 text-left ${pick === "default" ? "border-brand bg-brand/10" : "border-line bg-bg"}`}
          aria-pressed={pick === "default"}
          onClick={() => setPick("default")}
        >
          <span className="mt-1 block font-semibold">Normal</span>
          <span className="mt-1 block text-xs text-muted">Alpenrot, ohne Effekt</span>
        </button>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="w-24">
          <MascotView act="stand" gaze={{ x: 0, y: 0 }} season={preview} preview />
        </div>
        <p className="text-sm text-muted">Vorschau: {chosen?.label}. Outfit: {chosen?.mascotOutfit}. {chosen?.decorations}.</p>
      </div>
      <button type="button" className="btn-brand mt-3" disabled={busy} onClick={() => void activate()}>
        {busy ? "Speichere…" : "Aktivieren"}
      </button>
    </section>
  );
}
