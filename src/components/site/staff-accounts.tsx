import { useEffect, useState } from "react";
import { useLive } from "@/components/site/staff-live";
import { ensureIdToken } from "@/lib/alpen/fb-auth";
import {
  createStaffAccount,
  entries,
  fbGet,
  fbUpdate,
  formatWhen,
  removeStaffAccount,
  resetStaffPassword,
  setStaffEmail,
  setStaffPaused,
  setStaffRole,
  syncMinecraftStaffActivity,
  syncPublicTeamRoster,
  syncStaffDirectory,
  type ModItem,
  type StaffSession,
} from "@/lib/alpen/staff";
import {
  requestStaffEmailTemplateTest,
  type StaffEmailTestKind,
} from "@/lib/alpen/staff-email";
import {
  formatStaffAccountCreationError,
  internalStaffEmail,
  isInternalStaffEmail,
  normalizeRecoveryEmail,
} from "@/lib/alpen/staff-account-flow";

const BUILDER_DIRECTORY_QUERY = { orderBy: "role", equalTo: "builder" } as const;

function useBuilderPresence(names: string[]) {
  const key = names.join("\u0000");
  const [presence, setPresence] = useState<Record<string, { lastSeen?: number }>>({});

  useEffect(() => {
    let stop = false;
    const usernames = key ? key.split("\u0000") : [];
    if (!usernames.length) {
      setPresence({});
      return () => {
        stop = true;
      };
    }

    void Promise.all(
      usernames.map(async (name) => [name, await fbGet<{ lastSeen?: number }>(`presence/${name}`)] as const),
    )
      .then((rows) => {
        if (!stop) setPresence(Object.fromEntries(rows.map(([name, value]) => [name, value ?? {}])));
      })
      .catch((error: unknown) => {
        if (stop) return;
        const code = "LIVE-BUILDER-PRESENCE-001";
        console.error(`[Staff Center] ${code}: Builder-Präsenz konnte nicht geladen werden.`, error);
        window.dispatchEvent(new CustomEvent("staff-live:error", {
          detail: {
            code,
            message: error instanceof Error ? error.message : "Unbekannter Fehler",
          },
        }));
      });

    return () => {
      stop = true;
    };
  }, [key]);

  return presence;
}

export function Accounts({ note, actor }: { note: (text: string) => void; actor: StaffSession }) {
  const users = useLive<{ role?: string; email?: string; mustChangePw?: boolean; passwordSetupPending?: boolean; uid?: string; disabled?: boolean; lastLogin?: number }>(
    "staffUsers",
    true,
    actor.role === "buildmanager" ? BUILDER_DIRECTORY_QUERY : undefined,
  );
  const builderPresence = useBuilderPresence(actor.role === "buildmanager" ? Object.keys(users) : []);
  const allPresence = useLive<{ lastSeen?: number }>("presence", actor.role !== "buildmanager");
  const presence = actor.role === "buildmanager" ? builderPresence : allPresence;
  const logs = useLive<{ by?: string; target?: string; action?: string; detail?: string; ts?: number }>("staffLog");
  const bans = useLive<ModItem>("bans", actor.role !== "buildmanager");
  const warns = useLive<ModItem>("warns", actor.role !== "buildmanager");
  const notes = useLive<ModItem>("notes", actor.role !== "buildmanager");
  const [username, setUsername] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [role, setRole] = useState("helper");
  const [notifyStreamerLive, setNotifyStreamerLive] = useState(true);
  const [formError, setFormError] = useState("");
  const [duplicateAuthName, setDuplicateAuthName] = useState(false);
  const [duplicateStaffName, setDuplicateStaffName] = useState(false);
  const [syncingDirectory, setSyncingDirectory] = useState(false);
  const [syncingPublicRoster, setSyncingPublicRoster] = useState(false);
  const [search, setSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState<"all" | "active" | "paused">("all");
  const accountRows = entries(users).sort(([first], [second]) => first.localeCompare(second, "de"));
  const activeCount = accountRows.filter(([, item]) => !item.disabled).length;
  const pausedCount = accountRows.length - activeCount;
  const query = search.trim().toLocaleLowerCase("de");
  const filteredAccounts = accountRows.filter(([name, item]) => {
    const matchesQuery = !query ||
      `${name} ${item.email || ""} ${item.role || ""}`.toLocaleLowerCase("de").includes(query);
    const matchesFilter = accountFilter === "all" ||
      (accountFilter === "paused" ? item.disabled === true : item.disabled !== true);
    return matchesQuery && matchesFilter;
  });

  return (
    <div className="space-y-4">
      {actor.role === "owner" ? (
        <EmailTemplateTestCard note={note} />
      ) : null}

      <section className="card card-still space-y-4 p-4 sm:p-5" aria-labelledby="accounts-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="accounts-heading" className="text-lg font-semibold">
              {actor.role === "buildmanager" ? "Builder-Konten" : "Teamkonten"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {actor.role === "buildmanager"
                ? "Hier siehst und verwaltest du ausschließlich Builder-Konten."
                : "Finde ein Konto über Name, E-Mail oder Rolle und öffne nur die benötigten Details."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-line px-2.5 py-1">{accountRows.length} Konten</span>
            <span className="rounded-full border border-line px-2.5 py-1">{activeCount} freigegeben</span>
            <span className="rounded-full border border-line px-2.5 py-1">{pausedCount} pausiert</span>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <label className="block text-sm font-medium">
            Konten durchsuchen
            <input
              className="field mt-1"
              type="search"
              placeholder="Teamname, E-Mail oder Rolle"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Konten filtern">
            {([
              ["all", `Alle (${accountRows.length})`],
              ["active", `Freigegeben (${activeCount})`],
              ["paused", `Pausiert (${pausedCount})`],
            ] as const).map(([filter, label]) => (
              <button
                key={filter}
                type="button"
                className={accountFilter === filter ? "btn-brand px-3" : "btn-ghost px-3"}
                aria-pressed={accountFilter === filter}
                onClick={() => setAccountFilter(filter)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {actor.role === "owner" || actor.role === "buildmanager" ? (
        <section className="space-y-2" aria-label="Weitere Account-Verwaltung">
          <details className="card card-still overflow-hidden">
            <summary className="cursor-pointer p-4">
              <span className="block font-semibold">
                {actor.role === "buildmanager" ? "Builder-Konto anlegen" : "Team-Account anlegen"}
              </span>
              <span className="mt-1 block text-sm text-muted">
                {actor.role === "buildmanager"
                  ? "Du kannst Builder hinzufügen. Builder selbst können keine Teamkonten anlegen."
                  : "Teamname und Rolle festlegen; der Passwort-Link wird an die persönliche E-Mail-Adresse gesendet."}
              </span>
            </summary>
            <form
              className="space-y-4 border-t border-line p-4 sm:p-5"
              onSubmit={(event) => {
                event.preventDefault();
                setFormError("");
                setDuplicateAuthName(false);
                setDuplicateStaffName(false);
                let normalizedInviteEmail = "";
                try {
                  normalizedInviteEmail = normalizeRecoveryEmail(inviteEmail);
                } catch (err) {
                  setFormError(err instanceof Error ? err.message : "Bitte eine gültige persönliche E-Mail-Adresse eingeben.");
                  return;
                }
                const accountRole = actor.role === "buildmanager" ? "builder" : role;
                void createStaffAccount({
                  username,
                  role: accountRole,
                  createdBy: actor.username,
                  actorRole: actor.role,
                  inviteEmail: normalizedInviteEmail,
                })
                  .then(async ({ auditWarning, websiteSyncWarning }) => {
                    const accountName = username.trim();
                    setUsername("");
                    setInviteEmail("");
                    setFormError("");
                    let notifyWarning = "";
                    if (accountRole === "streamer") {
                      const accountKey = accountName.toLowerCase().replace(/\s+/g, "");
                      try {
                        await fbUpdate(`staffUsers/${accountKey}`, { notifyLive: notifyStreamerLive });
                      } catch (error) {
                        const detail = error instanceof Error ? error.message : "unbekannter Fehler";
                        notifyWarning = `Der Account wurde angelegt, aber der Live-Hinweis konnte nicht gespeichert werden: ${detail}`;
                      }
                    }
                    note([
                      `Account angelegt. Passwort-Link an ${normalizedInviteEmail} gesendet.`,
                      auditWarning,
                      websiteSyncWarning,
                      notifyWarning,
                    ].filter(Boolean).join(" "));
                  })
                  .catch((err) => {
                    const message = err instanceof Error ? err.message : "Anlegen fehlgeschlagen";
                    const staffNameExists = message === "Existiert schon";
                    setFormError(staffNameExists
                      ? "Der Teamname ist noch in der Staff-Datenbank vorhanden. Die E-Mail wurde dabei noch gar nicht versendet."
                      : formatStaffAccountCreationError(message, "team"));
                    setDuplicateStaffName(staffNameExists);
                    setDuplicateAuthName(/bereits registriert/i.test(message));
                  });
              }}
            >
              <p className="text-sm text-muted">
                Für jedes neue Teamkonto ist eine persönliche E-Mail-Adresse erforderlich. Der Einrichtungslink wird direkt an diese Adresse gesendet.
              </p>
              <label className="block text-sm font-medium">
                E-Mail-Adresse des Teammitglieds
                <input
                  className="field mt-1"
                  type="email"
                  placeholder="name@example.com"
                  value={inviteEmail}
                  onChange={(event) => {
                    setInviteEmail(event.target.value);
                    setFormError("");
                  }}
                  autoComplete="email"
                  required
                />
                <span className="mt-1 block text-xs text-muted">Der Passwort-Link wird direkt nach dem Anlegen an diese Adresse gesendet.</span>
              </label>
              <label className="block text-sm font-medium">
                Teamname
                <input className="field mt-1" placeholder="z. B. Alex_123" value={username} onChange={(event) => {
                  setUsername(event.target.value);
                  setFormError("");
                  setDuplicateAuthName(false);
                  setDuplicateStaffName(false);
                }} required autoComplete="off" />
                <span className="mt-1 block text-xs text-muted">2–24 Zeichen: Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich.</span>
              </label>
              {actor.role === "owner" ? (
                <label className="block text-sm font-medium">
                  Rolle
                  <select className="field mt-1" value={role} onChange={(event) => setRole(event.target.value)}>
                    <option value="helper">Helper</option>
                    <option value="supporter">Supporter</option>
                    <option value="builder">Builder</option>
                    <option value="buildmanager">Buildmanager</option>
                    <option value="streamer">Streamer</option>
                    <option value="admin">Admin</option>
                    <option value="owner">Owner</option>
                  </select>
                </label>
              ) : (
                <p className="rounded-md border border-line p-3 text-sm text-muted">Rolle: Builder. Buildmanager können ausschließlich Builder-Konten anlegen.</p>
              )}
              {actor.role === "owner" && role === "streamer" ? (
                <label className="flex items-start gap-2 text-sm">
                  <input className="mt-1" type="checkbox" checked={notifyStreamerLive} onChange={(event) => setNotifyStreamerLive(event.target.checked)} />
                  <span>Hinweis im Staff-Center erhalten, wenn der Stream live geht</span>
                </label>
              ) : null}
              {formError ? <p className="text-sm text-ember" role="alert">{formError}</p> : null}
              {duplicateStaffName ? (
                <div className="space-y-2 rounded-md border border-line p-3">
                  <p className="text-sm text-muted">
                    Das Löschen in Firebase Authentication entfernt den separaten Datenbankeintrag nicht. Suche den Namen in der Staff-Accountliste und entferne den alten Account dort. Falls er dort nicht mehr erscheint, prüfe in Firebase Realtime Database nur den passenden Eintrag unter <code>staffUsers/{username.trim().toLowerCase().replace(/\s+/g, "")}</code>.
                  </p>
                </div>
              ) : null}
              {duplicateAuthName && actor.role === "owner" ? (
                <div className="space-y-2 rounded-md border border-line p-3">
                  <p className="text-sm text-muted">
                    Das Login <strong>{internalStaffEmail(username)}</strong> ist in Firebase Authentication bereits registriert. Prüfe, ob es zu einem bestehenden Teamkonto gehört, bevor du es entfernst.
                  </p>
                  <a
                    className="btn-ghost inline-block"
                    href="https://console.firebase.google.com/project/alpensmp-ad844/authentication/users"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Firebase Authentication öffnen
                  </a>
                </div>
              ) : null}
              <button className="btn-brand w-full sm:w-auto" type="submit">
                {actor.role === "buildmanager"
                  ? "Builder hinzufügen"
                  : role === "streamer"
                    ? "Streamer-Account anlegen"
                    : "Team-Account anlegen"}
              </button>
            </form>
          </details>
          {actor.role === "owner" ? (
            <details className="card card-still overflow-hidden">
              <summary className="cursor-pointer p-4">
                <span className="block font-semibold">Teamverzeichnis synchronisieren</span>
                <span className="mt-1 block text-sm text-muted">Selten benötigte interne Synchronisierung.</span>
              </summary>
              <div className="space-y-3 border-t border-line p-4 sm:p-5">
                <p className="text-sm text-muted">
                  Gleicht aktive Staff-Konten samt Rolle und Pausenstatus ab und entfernt verwaiste Teamverzeichnis-Einträge. Firebase-Authentication-Konten und deren Logins bleiben unangetastet.
                </p>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={syncingDirectory}
                  onClick={() => {
                    setSyncingDirectory(true);
                    void syncStaffDirectory(actor)
                      .then(({ synced, removed, publicTeamSynced }) => note(
                        `Teamverzeichnis und Homepage-Team aktualisiert (${synced} Konten; ${removed} verwaiste Einträge entfernt; ${publicTeamSynced} öffentliche Profile).`,
                      ))
                      .catch((error) =>
                        note(error instanceof Error ? error.message : "Teamverzeichnis konnte nicht synchronisiert werden."),
                      )
                      .finally(() => setSyncingDirectory(false));
                  }}
                >
                  {syncingDirectory ? "Synchronisiere …" : "Teamverzeichnis jetzt synchronisieren"}
                </button>
              </div>
            </details>
          ) : null}
          {actor.role === "owner" ? (
            <details className="card card-still overflow-hidden">
              <summary className="cursor-pointer p-4">
                <span className="block font-semibold">Homepage-Team aktualisieren</span>
                <span className="mt-1 block text-sm text-muted">Nur die öffentliche Teamliste wird geändert.</span>
              </summary>
              <div className="space-y-3 border-t border-line p-4 sm:p-5">
                <p className="text-sm text-muted">
                  Veröffentlicht Minecraft-Namen und Rollen aktiver Teamkonten mit gültigem Minecraft-Namen. Interne Team- und Chatprofile werden nicht entfernt.
                </p>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={syncingPublicRoster}
                  onClick={() => {
                    setSyncingPublicRoster(true);
                    void syncPublicTeamRoster(actor)
                      .then((count) => note(`Homepage-Team aktualisiert (${count} öffentliche Profile).`))
                      .catch((error) =>
                        note(error instanceof Error ? error.message : "Homepage-Team konnte nicht aktualisiert werden."),
                      )
                      .finally(() => setSyncingPublicRoster(false));
                  }}
                >
                  {syncingPublicRoster ? "Homepage-Team wird aktualisiert …" : "Homepage-Team jetzt aktualisieren"}
                </button>
              </div>
            </details>
          ) : null}
        </section>
      ) : null}

      {filteredAccounts.length ? (
        <ul className="space-y-3">
          {filteredAccounts.map(([name, item]) => (
            <AccountCard
              key={name}
              name={name}
              item={item}
              actor={actor}
              note={note}
              lastSeen={presence[name]?.lastSeen}
              events={[
                ...entries(logs)
                  .filter(([, row]) => row.by === name || row.target === name)
                  .map(([, row]) => ({ ts: row.ts || 0, text: `${row.action || "Aktion"}${row.detail ? ` · ${row.detail}` : ""}` })),
                ...entries(bans)
                  .filter(([, row]) => row.by === name)
                  .map(([, row]) => ({ ts: row.ts || 0, text: `Ban · ${row.name || ""} · ${row.reason || ""}` })),
                ...entries(warns)
                  .filter(([, row]) => row.by === name)
                  .map(([, row]) => ({ ts: row.ts || 0, text: `Warnung · ${row.name || ""} · ${row.reason || ""}` })),
                ...entries(notes)
                  .filter(([, row]) => row.by === name)
                  .map(([, row]) => ({ ts: row.ts || 0, text: `Notiz · ${row.text || ""}` })),
              ].sort((first, second) => second.ts - first.ts).slice(0, 40)}
            />
          ))}
        </ul>
      ) : (
        <p className="card card-still p-5 text-sm text-muted">
          {accountRows.length
            ? "Keine Konten passen zu Suche und Filter."
            : actor.role === "buildmanager"
              ? "Noch keine Builder-Konten vorhanden. Öffne „Builder-Konto anlegen“, um das erste Konto zu erstellen."
              : "Noch keine Teamkonten vorhanden."}
        </p>
      )}
    </div>
  );
}

export function EmailTemplateTestCard({ note }: { note: (text: string) => void }) {
  const [emailTestKind, setEmailTestKind] = useState<StaffEmailTestKind>("password-reset");
  const [sendingEmailTest, setSendingEmailTest] = useState(false);

  async function sendEmailTemplateTest() {
    if (sendingEmailTest) return;
    setSendingEmailTest(true);
    try {
      const idToken = await ensureIdToken();
      if (!idToken) throw new Error("Bitte melde dich erneut an.");
      const result = await requestStaffEmailTemplateTest({ idToken, kind: emailTestKind });
      note(`Testmail an ${result.sentTo} gesendet. Die Aktionslinks sind in der Vorschau nicht aktiv.`);
    } catch (error) {
      note(error instanceof Error ? error.message : "Die Testmail konnte nicht gesendet werden.");
    } finally {
      setSendingEmailTest(false);
    }
  }

  return (
    <section className="card card-still space-y-3 p-4 sm:p-5" aria-labelledby="email-template-test-heading">
      <div>
        <h2 id="email-template-test-heading" className="text-lg font-semibold">E-Mail-Vorlage testen</h2>
        <p className="mt-1 text-sm text-muted">
          Du erhältst die Empfängeransicht an deine persönliche Konto-E-Mail. Beispielnamen und Testhinweis bleiben sichtbar; die Vorschau ändert keine Kontodaten.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block text-sm font-medium">
          E-Mail-Typ
          <select
            className="field mt-1"
            value={emailTestKind}
            onChange={(event) => setEmailTestKind(event.target.value as StaffEmailTestKind)}
          >
            <option value="password-reset">Passwort zurücksetzen</option>
            <option value="email-verification">E-Mail-Adresse bestätigen</option>
            <option value="staff-invitation">Team-Einladung / Einrichtung</option>
            <option value="staff-inactivity">Inaktivitätserinnerung</option>
          </select>
        </label>
        <button
          type="button"
          className="btn-ghost self-end"
          disabled={sendingEmailTest}
          onClick={() => void sendEmailTemplateTest()}
        >
          {sendingEmailTest ? "Testmail wird gesendet…" : "Testmail an mich senden"}
        </button>
      </div>
    </section>
  );
}

function AccountCard({
  name,
  item,
  actor,
  note,
  lastSeen,
  events,
}: {
  name: string;
  item: { role?: string; email?: string; mustChangePw?: boolean; passwordSetupPending?: boolean; uid?: string; disabled?: boolean; lastLogin?: number };
  actor: StaffSession;
  note: (text: string) => void;
  lastSeen?: number;
  events: { ts: number; text: string }[];
}) {
  const mine = name === actor.username;
  const [open, setOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [role, setRole] = useState(item.role || "helper");
  const [email, setEmail] = useState(item.email && !isInternalStaffEmail(item.email) ? item.email : "");
  const personalEmail = item.email && !isInternalStaffEmail(item.email) ? item.email : "";
  useEffect(() => {
    setEmail(item.email && !isInternalStaffEmail(item.email) ? item.email : "");
  }, [item.email]);
  const canManage = !mine && (
    actor.role === "owner" ||
    (actor.role === "buildmanager" && item.role === "builder")
  );

  async function changePausedState() {
    let result: Awaited<ReturnType<typeof setStaffPaused>>;
    try {
      result = await setStaffPaused(name, !item.disabled, actor.username, actor.role);
    } catch (error) {
      note(error instanceof Error ? error.message : "Pausenstatus konnte nicht gespeichert werden.");
      return;
    }
    try {
      await syncMinecraftStaffActivity();
      note([
        item.disabled ? "Account frei; Minecraft-Zuordnung synchronisiert." : "Account pausiert; Minecraft-Zuordnung entfernt.",
        result.websiteSyncWarning,
      ].filter(Boolean).join(" "));
    } catch (error) {
      note([
        `Accountstatus gespeichert, aber Minecraft-Zuordnung nicht synchronisiert: ${error instanceof Error ? error.message : "unbekannter Fehler"}`,
        result.websiteSyncWarning,
      ].filter(Boolean).join(" "));
    }
  }

  async function deleteAccount() {
    if (!window.confirm("Teamkonto aus dem Panel entfernen? Das Firebase-Login muss bei Wiederverwendung manuell gelöscht werden. Gespeicherte Bans bleiben.")) return;
    let result: Awaited<ReturnType<typeof removeStaffAccount>>;
    try {
      result = await removeStaffAccount(name, actor.username, actor.role);
    } catch (error) {
      note(error instanceof Error ? error.message : "Löschen fehlgeschlagen.");
      return;
    }
    try {
      await syncMinecraftStaffActivity();
      const warnings = [result.authWarning, result.auditWarning, result.websiteSyncWarning].filter(Boolean).join(" ");
      note(
        `${warnings} Minecraft-Zuordnung synchronisiert.`,
      );
    } catch (error) {
      const syncWarning = `Minecraft-Zuordnung nicht synchronisiert: ${error instanceof Error ? error.message : "unbekannter Fehler"}`;
      note(`${[result.authWarning, result.auditWarning, result.websiteSyncWarning].filter(Boolean).join(" ")} ${syncWarning}`);
    }
  }

  return (
    <li className={`card card-still p-4 text-sm${item.disabled ? " border border-red-500 bg-red-950/40" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`font-semibold${item.disabled ? " text-red-300" : ""}`}>{name}</h3>
            <span className="rounded-full border border-line px-2 py-0.5 text-xs capitalize">{item.role || "helper"}</span>
            {item.disabled ? <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs text-red-300">Pausiert</span> : null}
            {item.mustChangePw ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">Passwortwechsel offen</span> : null}
            {item.passwordSetupPending ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">Ersteinrichtung wartet auf Login</span> : null}
            {!personalEmail ? <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">Persönliche E-Mail fehlt</span> : null}
          </div>
          <p className="mt-1 break-all text-muted">{personalEmail || "Persönliche E-Mail noch nicht eingerichtet"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-ghost"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Aktivität ausblenden" : "Aktivität anzeigen"}
          </button>
          {canManage ? (
            <button
              type="button"
              className="btn-ghost"
              aria-expanded={manageOpen}
              onClick={() => setManageOpen((value) => !value)}
            >
              {manageOpen ? "Verwaltung schließen" : "Verwalten"}
            </button>
          ) : null}
        </div>
      </div>
      {manageOpen && canManage ? (
        <section className="mt-4 space-y-4 border-t border-line pt-4" aria-label={`${name} verwalten`}>
          <h4 className="font-semibold">Account bearbeiten</h4>
          <div className="grid gap-3 lg:grid-cols-2">
            {actor.role === "owner" ? (
              <div className="space-y-3 rounded-lg border border-line p-3">
              <h5 className="font-medium">Rolle</h5>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <select className="field" aria-label={`Rolle für ${name}`} value={role} onChange={(event) => setRole(event.target.value)}>
                  <option value="helper">Helper</option>
                  <option value="supporter">Supporter</option>
                  <option value="builder">Builder</option>
                  <option value="buildmanager">Buildmanager</option>
                  <option value="streamer">Streamer</option>
                  <option value="admin">Admin</option>
                  <option value="owner">Owner</option>
                </select>
                <button type="button" className="btn-ghost" onClick={() => {
                  if (role === "owner" && !window.confirm("Diese Person wird Owner und darf alles.")) return;
                  void setStaffRole(name, role, actor.username, actor.role).then(async ({ auditWarning, websiteSyncWarning }) => {
                    try {
                      await syncMinecraftStaffActivity();
                      note([auditWarning, websiteSyncWarning, "Rolle gespeichert; Minecraft-Zuordnung synchronisiert."].filter(Boolean).join(" "));
                    } catch (error) {
                      note([
                        auditWarning,
                        websiteSyncWarning,
                        `Rolle gespeichert, aber Minecraft-Zuordnung nicht synchronisiert: ${error instanceof Error ? error.message : "unbekannter Fehler"}`,
                      ].filter(Boolean).join(" "));
                    }
                  }).catch((err) => note(err instanceof Error ? err.message : "Fehlgeschlagen"));
                }}>
                  Rolle speichern
                </button>
              </div>
            </div>
            ) : null}
            <div className="space-y-3 rounded-lg border border-line p-3">
              <h5 className="font-medium">E-Mail und Zugang</h5>
              <p className="text-sm text-muted">
                Beim Senden wird das bisherige Passwort ungültig. Nur wer Zugriff auf diese E-Mail hat, kann ein neues Passwort setzen.
              </p>
              <label className="block text-sm font-medium">
                Persönliche E-Mail-Adresse
                <input className="field mt-1" type="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
              </label>
              <button
                type="button"
                className="btn-ghost w-full"
                onClick={() =>
                  void setStaffEmail(name, email, actor.username, actor.role)
                    .then(({ auditWarning }) => {
                      note([
                        email.trim().toLowerCase() === item.email?.trim().toLowerCase()
                          ? "Passwort-Link gesendet"
                          : "E-Mail gespeichert. Passwort-Link wurde gesendet.",
                        auditWarning,
                      ].filter(Boolean).join(" "));
                    })
                    .catch((err) => note(err instanceof Error ? err.message : "E-Mail konnte nicht gespeichert werden"))
                }
              >
                E-Mail speichern und Passwort-Link senden
              </button>
              {personalEmail ? (
                <button type="button" className="btn-ghost w-full" onClick={() => void resetStaffPassword(name, actor.username, actor.role).then(() => note("Falls die Adresse zum Account gehört, wurde ein Passwort-Link gesendet.")).catch((err) => note(err instanceof Error ? err.message : "Passwort-Link konnte nicht gesendet werden"))}>
                  Passwort-Link erneut senden
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="mr-1 text-sm font-medium">Kontozugriff</span>
            <button type="button" className="btn-ghost" onClick={() => void changePausedState()}>
              {item.disabled ? "Konto freigeben" : "Konto pausieren"}
            </button>
            <button type="button" className="btn-ghost text-red-300" onClick={() => void deleteAccount()}>
              Account löschen
            </button>
          </div>
        </section>
      ) : null}
      {open ? (
        <section className="mt-4 space-y-3 border-t border-line pt-4" aria-label={`Aktivität von ${name}`}>
          <h4 className="font-semibold">Aktivität</h4>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-md border border-line p-3">
              <dt className="text-xs text-muted">Letzter Login</dt>
              <dd className="mt-1 font-medium">{formatWhen(item.lastLogin) || "Noch nie"}</dd>
            </div>
            <div className="rounded-md border border-line p-3">
              <dt className="text-xs text-muted">Zuletzt gesehen</dt>
              <dd className="mt-1 font-medium">{formatWhen(lastSeen) || "Noch nicht"}</dd>
            </div>
          </dl>
          <ul className="space-y-2">
            {events.length ? events.map((event, index) => (
              <li key={`${event.ts}-${index}`} className="rounded-md border border-line p-3 text-muted">
                <span className="text-fg">{formatWhen(event.ts)}</span> · {event.text}
              </li>
            )) : <li className="text-muted">Noch keine weiteren Aktivitäten</li>}
          </ul>
        </section>
      ) : null}
    </li>
  );
}
