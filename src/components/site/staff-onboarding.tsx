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
  name,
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
  name: string;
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
      target: "staff-tour-guidance",
      title: "So funktioniert die Navigation",
      description: "Häufig genutzte Bereiche liegen direkt in der Leiste. Alles Weitere erreichst du über „Weitere Bereiche“.",
    },
    {
      target: "staff-tour-groups",
      title: "Deine Bereiche",
      description: `Die ${tabs.length} freigegebenen Bereiche sind nach Themen sortiert. Öffne eine Gruppe, um ihre Links und Kurzbeschreibungen zu sehen.`,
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
      className="card card-still panel-in mb-5 p-5 sm:p-6"
      aria-labelledby="staff-onboarding-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div id="staff-tour-welcome" className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Dein Staff-Zugang</p>
          <h2 id="staff-onboarding-title" className="mt-1 text-xl font-bold text-fg sm:text-2xl">
            {previousRole
              ? "Dein Zugang hat sich geändert"
              : firstVisit
                ? `Willkommen im Staff-Center, ${name}`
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
        <p className="mt-4 rounded-lg border border-amber-400/40 bg-amber-950/25 px-3 py-2 text-sm text-amber-100">
          Die Rollen-Vorschau ist aktiv. Diese Einführung beschreibt deinen echten Zugang als {roleLabel(currentRole)}.
        </p>
      ) : null}

      {roleChange ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="Änderungen deiner Bereiche">
          {roleChange.added.length ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
              <h3 className="font-semibold text-emerald-100">Neu verfügbar</h3>
              <p className="mt-1 text-sm text-emerald-100/80">{roleChange.added.map((tab) => tab.label).join(", ")}</p>
            </div>
          ) : null}
          {roleChange.removed.length ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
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

      <div id="staff-tour-guidance" className="mt-4 rounded-xl border border-line/70 bg-black/10 p-4">
        <h3 className="font-semibold text-fg">So findest du dich zurecht</h3>
        <p className="mt-1 text-sm leading-6 text-muted">
          Deine Schnellzugriffe stehen in der Leiste. Die übrigen Bereiche liegen unter „Weitere Bereiche“.
          Über „Ansicht anpassen“ kannst du Bereiche anheften und sortieren; das ändert keine Berechtigungen.
          Zähler an einem Bereich weisen auf neue Hinweise hin.
        </p>
      </div>

      <div className="mt-5">
        <h3 id="staff-tour-groups" className="font-semibold text-fg">Deine Bereiche ({tabs.length})</h3>
        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          {groups.map((group, index) => {
            const groupTabs = tabs.filter((tab) => tab.group === group);
            return (
              <details key={group} className="rounded-xl border border-line/70 bg-black/10 p-4" open={index === 0}>
                <summary id={`staff-tour-group-${index}`} className="cursor-pointer font-semibold text-fg">
                  {group} <span className="text-sm font-normal text-muted">· {groupTabs.length}</span>
                </summary>
                <ul className="mt-2 divide-y divide-line/50">
                  {groupTabs.map((tab) => (
                    <li key={tab.id} className="py-3 first:pt-1 last:pb-1">
                      <button
                        type="button"
                        className="text-left font-semibold text-fg underline decoration-brand/60 underline-offset-4 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        onClick={() => onNavigate(tab.id)}
                      >
                        {tab.label}
                      </button>
                      <p className="mt-1 text-sm leading-5 text-muted">{describeTab(tab.id, currentRole)}</p>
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
