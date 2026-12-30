import { useCallback, useRef, useState } from "react";
import { asRole, can, roleLabel, type Role } from "@/lib/alpen/roles";
import { MAX_STAFF_QUICK_TABS } from "@/lib/alpen/staff-layout";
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
  moreTabs,
  moreGroups,
  onClose,
}: {
  role: string;
  previousRole: string | null;
  firstVisit: boolean;
  tabs: readonly StaffGuideTab[];
  previousTabs: readonly StaffGuideTab[];
  previewing: boolean;
  moreTabs: readonly StaffGuideTab[];
  moreGroups: readonly string[];
  onClose: () => void;
}) {
  const currentRole = asRole(role);
  const roleChange = previousRole
    ? diffStaffTabs(previousTabs, tabs)
    : null;
  const [tourOpen, setTourOpen] = useState(false);
  const tourTriggerRef = useRef<HTMLButtonElement>(null);
  const closeTour = useCallback(() => {
    setTourOpen(false);
    window.requestAnimationFrame(() => tourTriggerRef.current?.focus());
  }, []);
  const moreAreaSteps = moreTabs.length
    ? [
        {
          target: "staff-tour-more-panel",
          title: "Weitere Bereiche",
          description: `Die Liste öffnet sich für diesen Schritt. Hier findest du ${moreTabs.length} nicht angeheftete Bereiche, nach Themen sortiert.`,
        },
        ...moreGroups.map((group, index) => {
          const groupTabs = moreTabs.filter((tab) => tab.group === group);
          const descriptions = groupTabs
            .map((tab) => `${tab.label}: ${describeTab(tab.id, currentRole)}`)
            .join(" ");
          return {
            target: `staff-tour-more-group-${index}`,
            title: group,
            description: `${descriptions} Nach dem Rundgang kannst du einen Namen anklicken, um den Bereich zu öffnen.`,
          };
        }),
      ]
    : [];
  const tourSteps: StaffTourStep[] = [
    {
      target: "staff-tour-welcome",
      title: "Dein Zugang",
      description: `Du bist als ${roleLabel(currentRole)} angemeldet. Die Einführung zeigt dir die Bereiche, die für deine Rolle freigegeben sind.`,
    },
    {
      target: "staff-tour-quick-access",
      title: "Schnellzugriff",
      description: `Bis zu ${MAX_STAFF_QUICK_TABS} angeheftete Bereiche stehen oben. Ein Klick öffnet den Bereich direkt.`,
    },
    ...moreAreaSteps,
    ...(currentRole === "owner" ? [{
      target: "staff-tour-owner-tools-content",
      title: "Owner-Werkzeuge",
      description: "Hier findest du Rollen-Vorschau, Datensicherung und den E-Mail-Vorlagentest. Im Alltag bleibt der Bereich zugeklappt.",
    }] : []),
    {
      target: "staff-tour-customize",
      title: "Ansicht anpassen",
      description: `Hier sortierst du deine bis zu ${MAX_STAFF_QUICK_TABS} Schnellzugriffe. Das verändert keine Berechtigungen.`,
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

      <p className="mt-3 text-sm leading-5 text-muted">
        Angeheftete Bereiche stehen oben in der Navigation. Weitere findest du unter{" "}
        <strong className="text-fg">Weitere Bereiche</strong>.
      </p>
      {tourOpen ? <StaffGuidedTour steps={tourSteps} onClose={closeTour} /> : null}
    </section>
  );
}
