import { useState } from "react";
import { SiteMascot } from "@/components/site/assistant";
import { PageHero, Shell } from "@/components/site/shell";

type PreviewArea =
  "roster" | "absence" | "tasks" | "moderation" | "help" | "ban" | "news" | "settings";

const QUICK_AREAS: { id: PreviewArea; label: string; count?: number }[] = [
  { id: "roster", label: "Team" },
  { id: "absence", label: "Abwesenheit", count: 2 },
  { id: "tasks", label: "Aufgaben", count: 4 },
];

const MORE_GROUPS: { label: string; areas: { id: PreviewArea; label: string }[] }[] = [
  {
    label: "Moderation & Support",
    areas: [
      { id: "moderation", label: "Moderation" },
      { id: "help", label: "Support-Anfragen" },
      { id: "ban", label: "Ban-Leitfaden" },
    ],
  },
  {
    label: "Inhalte & Kommunikation",
    areas: [{ id: "news", label: "News" }],
  },
  {
    label: "Verwaltung",
    areas: [{ id: "settings", label: "Mein Konto" }],
  },
];

const PREVIEW_CONTENT: Record<
  Exclude<PreviewArea, "roster">,
  {
    title: string;
    description: string;
    metric: string;
    value: string;
    rows: { title: string; detail: string; status: string }[];
  }
> = {
  absence: {
    title: "Abwesenheiten",
    description: "Beispielansicht für Teamtermine und geplante Abwesenheiten.",
    metric: "Heute abwesend",
    value: "2",
    rows: [
      { title: "Lena", detail: "Bis 2. Januar · Urlaub", status: "Geplant" },
      { title: "Finn", detail: "Heute · Privater Termin", status: "Heute" },
      { title: "Nächster Eintrag", detail: "Montag, 4. Januar", status: "Vorschau" },
    ],
  },
  tasks: {
    title: "Aufgaben",
    description: "Offene Arbeit mit Zuständigkeit und nächstem Schritt.",
    metric: "Offene Aufgaben",
    value: "4",
    rows: [
      { title: "Regeltext prüfen", detail: "Zuständig: Mira · Fällig heute", status: "Offen" },
      { title: "Spieler melden", detail: "Zuständig: Nils · Fällig morgen", status: "In Arbeit" },
      { title: "Event-Kanäle sortieren", detail: "Zuständig: Lea · Ohne Termin", status: "Offen" },
    ],
  },
  moderation: {
    title: "Moderation",
    description: "Beispielhafte Übersicht offener Moderationsfälle.",
    metric: "Offene Fälle",
    value: "3",
    rows: [
      { title: "Spielername 01", detail: "Chatmeldung · vor 12 Minuten", status: "Prüfen" },
      { title: "Spielername 02", detail: "Hinweis · vor 36 Minuten", status: "Offen" },
      { title: "Spielername 03", detail: "Rückfrage · gestern", status: "Wartet" },
    ],
  },
  help: {
    title: "Support-Anfragen",
    description: "Eingehende Fragen nach Status und letzter Aktivität.",
    metric: "Neue Anfragen",
    value: "2",
    rows: [
      { title: "Spielername 04", detail: "Bauprojekt · vor 8 Minuten", status: "Neu" },
      { title: "Spielername 05", detail: "Account · vor 24 Minuten", status: "Offen" },
      { title: "Spielername 06", detail: "Frage · gestern", status: "Wartet" },
    ],
  },
  ban: {
    title: "Ban-Leitfaden",
    description: "Beispielansicht für nachvollziehbare Moderationsgründe.",
    metric: "Leitfaden-Einträge",
    value: "18",
    rows: [
      { title: "Chat-Spam", detail: "Stufen, Dauer und Begründung", status: "Aktuell" },
      { title: "Griefing", detail: "Belege und Eskalation", status: "Aktuell" },
      { title: "Umgehung", detail: "Verknüpfte Sanktionen prüfen", status: "Hinweis" },
    ],
  },
  news: {
    title: "News",
    description: "Entwürfe und veröffentlichte Hinweise an einem Ort.",
    metric: "Entwürfe",
    value: "1",
    rows: [
      { title: "Wochenend-Event", detail: "Entwurf · geplant für Freitag", status: "Entwurf" },
      { title: "Wartungsfenster", detail: "Veröffentlicht · Beispiel", status: "Online" },
      { title: "Neue Regeln", detail: "Zuletzt bearbeitet gestern", status: "Archiv" },
    ],
  },
  settings: {
    title: "Mein Konto",
    description: "Profil und persönliche Einstellungen für das Staff-Center.",
    metric: "Kontostatus",
    value: "Aktiv",
    rows: [
      { title: "Profil", detail: "Anzeigename und Skin", status: "Beispiel" },
      { title: "Sicherheit", detail: "Gemerkte Geräte und Anmeldung", status: "Beispiel" },
      { title: "Ansicht", detail: "Schnellzugriff anpassen", status: "Beispiel" },
    ],
  },
};

const TEAM_ROWS = [
  { initials: "ML", name: "Mira Lenz", role: "Owner", state: "Online" },
  { initials: "NK", name: "Noah Kern", role: "Admin", state: "Online" },
  { initials: "LF", name: "Lena Fink", role: "Helper", state: "Abwesend" },
];

export function StaffDesignPreview() {
  const [activeArea, setActiveArea] = useState<PreviewArea>("roster");
  const activeLabel =
    QUICK_AREAS.find((area) => area.id === activeArea)?.label ??
    MORE_GROUPS.flatMap((group) => group.areas).find((area) => area.id === activeArea)?.label ??
    "Team";
  const content = activeArea === "roster" ? null : PREVIEW_CONTENT[activeArea];

  function chooseArea(area: PreviewArea, closeMenu?: HTMLDetailsElement | null) {
    setActiveArea(area);
    closeMenu?.removeAttribute("open");
  }

  return (
    <Shell>
      <div className="staff-center">
        <PageHero wide kicker="Gestaltungsvorschau · Beispieldaten" title="Staff-Center" />
        <SiteMascot home="team" bias="sit" align="end" line="" />
        <div className="staff-center-content shell-staff py-10">
          <div className="staff-preview-banner" role="status">
            <span className="staff-preview-mark" aria-hidden="true" />
            <span>Nur Beispieldaten · keine Verbindung zu Staff-Konten oder Live-Aktionen</span>
            <a className="btn-ghost" href="/team?login=1">
              Zur Anmeldung
            </a>
          </div>

          <section className="staff-profile card card-still mt-4 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface-2 text-sm font-semibold text-fg"
                aria-hidden="true"
              >
                ML
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-fg">Demo-Konto</p>
                <p className="text-xs text-muted">Owner · Vorschau</p>
              </div>
            </div>
            <span className="text-xs text-faint">Alle Angaben sind fiktiv</span>
          </section>

          <div className="staff-layout mt-5 min-w-0">
            <nav className="staff-nav" aria-label="Beispielbereiche">
              <p className="px-2 pb-1 text-xs text-faint">Schnellzugriff</p>
              <div className="staff-primary-nav">
                {QUICK_AREAS.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    aria-current={activeArea === area.id ? "page" : undefined}
                    className={`staff-nav-button${activeArea === area.id ? " is-active" : ""}`}
                    onClick={() => chooseArea(area.id)}
                  >
                    <span>{area.label}</span>
                    {area.count ? <span className="staff-nav-badge">{area.count}</span> : null}
                  </button>
                ))}
              </div>
              <details className="staff-more">
                <summary>Weitere Bereiche</summary>
                <div className="staff-more-panel">
                  {MORE_GROUPS.map((group) => (
                    <section key={group.label} className="staff-more-group">
                      <h2>{group.label}</h2>
                      <div className="staff-more-items">
                        {group.areas.map((area) => (
                          <button
                            key={area.id}
                            type="button"
                            aria-current={activeArea === area.id ? "page" : undefined}
                            className={`staff-more-button${activeArea === area.id ? " is-active" : ""}`}
                            onClick={(event) =>
                              chooseArea(area.id, event.currentTarget.closest("details"))
                            }
                          >
                            {area.label}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </details>
              <p className="staff-preview-nav-note">Nur Ansicht · keine Aktionen</p>
            </nav>

            <main className="staff-content min-w-0">
              <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="kicker">{activeLabel}</p>
                  <h2 className="mt-1 text-2xl font-semibold text-fg">
                    {content?.title ?? "Teamübersicht"}
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {content?.description ?? "Team, Abwesenheiten und offene Arbeit im Überblick."}
                  </p>
                </div>
                <span className="staff-preview-readonly">Gestaltungsvorschau</span>
              </header>

              {activeArea === "roster" ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <PreviewMetric label="Teammitglieder" value="12" detail="Beispiel" />
                    <PreviewMetric label="Heute abwesend" value="2" detail="Beispiel" />
                    <PreviewMetric label="Offene Aufgaben" value="4" detail="Beispiel" />
                  </div>
                  <div className="staff-preview-columns mt-4">
                    <section className="card card-still p-5">
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        <h3 className="text-base font-semibold text-fg">Team</h3>
                        <span className="text-xs text-faint">3 von 12 Beispielen</span>
                      </div>
                      <ul className="staff-preview-records">
                        {TEAM_ROWS.map((person) => (
                          <li key={person.initials} className="staff-preview-record">
                            <span className="staff-preview-avatar" aria-hidden="true">
                              {person.initials}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-fg">
                                {person.name}
                              </span>
                              <span className="block text-xs text-muted">{person.role}</span>
                            </span>
                            <span
                              className={
                                person.state === "Online"
                                  ? "staff-preview-state is-online"
                                  : "staff-preview-state"
                              }
                            >
                              {person.state}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section className="card card-still p-5">
                      <h3 className="text-base font-semibold text-fg">Serverstatus</h3>
                      <p className="mt-1 text-xs text-faint">Fiktiver Beispielstatus</p>
                      <div className="mt-5 flex items-center gap-2">
                        <span className="staff-preview-mark" aria-hidden="true" />
                        <span className="text-sm font-medium text-fg">Online</span>
                      </div>
                      <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
                        Die echte Serververbindung wird in dieser Vorschau nicht abgefragt.
                      </p>
                    </section>
                  </div>
                </>
              ) : (
                <section className="card card-still p-5">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="text-base font-semibold text-fg">{content?.metric}</h3>
                    <span className="staff-preview-value">{content?.value}</span>
                  </div>
                  <ul className="staff-preview-records">
                    {content?.rows.map((row) => (
                      <li key={row.title} className="staff-preview-record">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-fg">
                            {row.title}
                          </span>
                          <span className="block text-xs text-muted">{row.detail}</span>
                        </span>
                        <span className="staff-preview-state">{row.status}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </main>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function PreviewMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <section className="card card-still p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="staff-preview-value mt-2">{value}</p>
      <p className="mt-1 text-xs text-faint">{detail}</p>
    </section>
  );
}
