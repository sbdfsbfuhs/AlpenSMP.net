import { useCallback, useRef, useState } from "react";
import { asRole, can, roleLabel, type Role } from "@/lib/alpen/roles";
import { diffStaffTabs } from "@/lib/alpen/staff-onboarding";
import { StaffGuidedTour, type StaffTourStep } from "@/components/site/staff-guided-tour";

type StaffGuideTab = {
  id: string;
  label: string;
  group: string;
};

const roleSummaries: Record<Role, string> = {
  owner: "Du hast den vollständigen Zugang. Teamkonten und Rollen verwaltest du unter Accounts.",
  admin: "Du bearbeitest Teamfälle und Website-Inhalte. Rollenvergabe und einige Einstellungen bleiben dem Owner vorbehalten.",
  helper: "Deine Schwerpunkte sind Moderation, Support-Anfragen und Community-Beiträge.",
  supporter: "Du bearbeitest Support-Anfragen und kannst Moderationsfälle einsehen.",
  buildmanager: "Du betreust Builder-Zugänge und den Builder-Team-Bereich.",
  builder: "Dein Bereich umfasst Builder-Chat, Abwesenheit und Kontoeinstellungen.",
  streamer: "Dein Zugang umfasst Stream-Angaben und Kontoeinstellungen.",
};

function describeTab(id: string, role: Role) {
  switch (id) {
    case "roster":
      return "Teamübersicht und Mitgliederliste.";
    case "absence":
      return "Abwesenheiten eintragen oder prüfen.";
    case "tasks":
      return "Offene Teamaufgaben ansehen und bearbeiten.";
    case "moderation":
      return can(role, "moderation")
        ? "Spielerfälle prüfen und bearbeiten."
        : "Moderationsfälle und vorhandene Notizen einsehen.";
    case "help":
      return can(role, "helpAct")
        ? "Spieler-Supportanfragen bearbeiten."
        : "Support-Anfragen prüfen; verfügbare Aktionen hängen von deiner Rolle ab.";
    case "community":
      return "Eingereichte Community-Beiträge prüfen.";
    case "ban":
      return "Vorgehen und Hinweise zu Bannfällen nachschlagen.";
    case "archive":
      return "Abgeschlossene Fälle und archivierte Einträge nachschlagen.";
    case "commands":
      return "Serverbefehle nachschlagen und — falls freigegeben — verwalten.";
    case "rules":
      return "Serverregeln ansehen; Bearbeitungsrechte hängen von deiner Rolle ab.";
    case "guide":
      return "Inhalte des Spieler-Guides ansehen oder bearbeiten.";
    case "news":
      return "Ankündigungen für die Website verwalten.";
    case "status":
      return "Serverstatus und aktuelle Hinweise pflegen.";
    case "stream":
      return "Stream-Profile und Live-Status pflegen.";
    case "season":
      return "Season- und Event-Inhalte verwalten.";
    case "channels":
      return "Die angezeigten Team- und Community-Kanäle verwalten.";
    case "settings":
      return "Dein Profil, deine Kontodaten und Sicherheitseinstellungen.";
    case "website":
      return "Freigegebene Website-Inhalte bearbeiten.";
    case "users":
      return role === "buildmanager"
        ? "Builder-Konten verwalten."
        : "Teamkonten und Rollen verwalten.";
    default:
      return "Diesen Bereich öffnen.";
  }
}

export function StaffOnboarding({
  role,
  previousRole,
  firstVisit,
  tabs,
  previousTabs,
  previewing,
  hasMoreAreas,
  onClose,
  onNavigate,
}: {
  role: string;
  previousRole: string | null;
  firstVisit: boolean;
  tabs: readonly StaffGuideTab[];
  previousTabs: readonly StaffGuideTab[];
  previewing: boolean;
  hasMoreAreas: boolean;
  onClose: () => void;
  onNavigate: (id: string) => void;
}) {
  const currentRole = asRole(role);
  const roleChange = previousRole
    ? diffStaffTabs(previousTabs, tabs)
    : null;
  const groups = Array.from(new Set(tabs.map((tab) => tab.group)));
  const [tourOpen, setTourOpen] = useState(false);
  const tourTriggerRef = useRef<HTMLButtonElement>(null);
  const closeTour = useCallback(() => {
    setTourOpen(false);
    window.requestAnimationFrame(() => tourTriggerRef.current?.focus());
  }, []);
  const tourSteps: StaffTourStep[] = [
    {
      target: "staff-tour-welcome",
      title: "Dein Zugang",
      description: `Du bist als ${roleLabel(currentRole)} angemeldet. Die Einführung zeigt dir die Bereiche, die für deine Rolle freigegeben sind.`,
    },
    {
      target: "staff-tour-groups",
      title: "Deine Bereiche",
      description: `Die ${tabs.length} freigegebenen Bereiche sind nach Themen sortiert und mit Kurzbeschreibungen versehen.`,
    },
    ...groups.map((group, index) => ({
      target: `staff-tour-group-${index}`,
      title: group,
      description: `Hier findest du die freigegebenen Bereiche aus „${group}“. Ein Klick auf einen Bereich öffnet ihn im Staff-Center.`,
    })),
    {
      target: "staff-tour-quick-access",
      title: "Schnellzugriff",
      description: "Angeheftete Bereiche erreichst du direkt. Ein Zähler zeigt neue Hinweise an.",
    },
    ...(hasMoreAreas ? [{
      target: "staff-tour-more",
      title: "Weitere Bereiche",
      description: "Nicht angeheftete Bereiche bleiben hier nach Themen geordnet erreichbar.",
    }] : []),
    {
      target: "staff-tour-customize",
      title: "Ansicht anpassen",
      description: "Hier kannst du Bereiche anheften und sortieren. Das verändert keine Berechtigungen.",
    },
  ];

  return (
    <section
      id="staff-onboarding"
      className="card card-still panel-in mb-4 p-4 sm:p-5"
      aria-labelledby="staff-onboarding-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div id="staff-tour-welcome" className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Dein Staff-Zugang</p>
          <h2 id="staff-onboarding-title" className="mt-1 text-xl font-bold text-fg sm:text-2xl">
            {previousRole
              ? "Dein Zugang hat sich geändert"
              : firstVisit
                ? "Willkommen im Staff-Center"
                : "Deine Bereiche im Staff-Center"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {previousRole ? (
              <>Deine Rolle hat sich von <strong className="text-fg">{roleLabel(asRole(previousRole))}</strong> zu{" "}
                <strong className="text-fg">{roleLabel(currentRole)}</strong> geändert. {roleSummaries[currentRole]}</>
            ) : (
              <><strong className="text-fg">{roleLabel(currentRole)}:</strong> {roleSummaries[currentRole]}</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!previewing ? (
            <button
              ref={tourTriggerRef}
              type="button"
              className="btn-brand"
              aria-haspopup="dialog"
              onClick={() => setTourOpen(true)}
            >
              Rundgang starten
            </button>
          ) : null}
          <button type="button" className="btn-ghost" onClick={onClose}>
            Verstanden
          </button>
        </div>
      </div>

      {previewing ? (
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-950/25 px-3 py-2 text-sm text-amber-100">
          Die Rollen-Vorschau ist aktiv. Diese Einführung beschreibt deinen echten Zugang als {roleLabel(currentRole)}.
        </p>
      ) : null}

      {roleChange ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Änderungen deiner Bereiche">
          {roleChange.added.length ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
              <h3 className="font-semibold text-emerald-100">Neu verfügbar</h3>
              <p className="mt-1 text-sm text-emerald-100/80">{roleChange.added.map((tab) => tab.label).join(", ")}</p>
            </div>
          ) : null}
          {roleChange.removed.length ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
              <h3 className="font-semibold text-amber-100">Nicht mehr verfügbar</h3>
              <p className="mt-1 text-sm text-amber-100/80">{roleChange.removed.map((tab) => tab.label).join(", ")}</p>
            </div>
          ) : null}
          {!roleChange.added.length && !roleChange.removed.length ? (
            <p className="text-sm leading-6 text-muted sm:col-span-2">
              Die sichtbaren Bereiche bleiben gleich. Welche Aktionen du darin ausführen kannst, richtet sich weiterhin nach deiner Rolle.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4">
        <h3 id="staff-tour-groups" className="font-semibold text-fg">Deine Bereiche ({tabs.length})</h3>
        <div className="mt-2 grid items-start gap-2 lg:grid-cols-2">
          {groups.map((group, index) => {
            const groupTabs = tabs.filter((tab) => tab.group === group);
            return (
              <details key={group} className="rounded-xl border border-line/70 bg-black/10 p-3" open>
                <summary id={`staff-tour-group-${index}`} className="cursor-pointer font-semibold text-fg">
                  {group} <span className="text-sm font-normal text-muted">· {groupTabs.length}</span>
                </summary>
                <ul className="mt-2 grid grid-cols-2 gap-1.5">
                  {groupTabs.map((tab) => (
                    <li key={tab.id}>
                      <button
                        type="button"
                        aria-label={`${tab.label}: ${describeTab(tab.id, currentRole)}`}
                        className="w-full rounded-md border border-transparent px-2 py-1.5 text-left text-sm font-semibold text-fg hover:border-line hover:bg-white/5 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        onClick={() => onNavigate(tab.id)}
                      >
                        {tab.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </div>
      {tourOpen ? <StaffGuidedTour steps={tourSteps} onClose={closeTour} /> : null}
    </section>
  );
}
