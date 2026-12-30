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
      return "Hier findest du Teammitglieder, Abwesenheiten und Aktivität. Klicke ein Profilbild an, um es groß zu sehen.";
    case "absence":
      return "Melde hier eine Abwesenheit, wähle Start und Ende, ergänze bei Bedarf einen kurzen Hinweis und speichere. Im Kalender kannst du einen Tag anklicken, um die Details zu sehen.";
    case "tasks":
      return "Nimm eine passende Aufgabe an, halte den Status aktuell und trage beim Abschließen das Ergebnis ein. Mit Berechtigung kannst du oben eine Aufgabe mit Titel, Details, Zuweisung und optionaler Frist erstellen.";
    case "moderation":
      return can(role, "moderation")
        ? "Suche den Spielernamen, wähle den richtigen Treffer und trage den konkreten Grund ein. Bei einem befristeten Bann kommt die Dauer dazu; prüfe den Eintrag vor dem Speichern."
        : "Suche nach Spielernamen, Grund oder Teammitglied, um Moderationsfälle und interne Notizen einzusehen.";
    case "help":
      return can(role, "helpAct")
        ? "Öffne ein Ticket und lies zuerst den bisherigen Verlauf. Schreibe die Antwort in „Antwort an den Spieler“; interne Hinweise gehören in „Neue interne Notiz“."
        : "Öffne ein Ticket, um Verlauf und Status zu prüfen. Antworten und Statusänderungen sind je nach Rolle freigegeben.";
    case "community":
      return "Öffne eine Einreichung, prüfe Text, Bild und Freigaben und bearbeite danach ihren Prüfstatus.";
    case "ban":
      return "Nutze die Suche, um einen Bann-Grund oder ein Vorgehen nachzuschlagen. Prüfe die Hinweise, bevor du einen Fall bearbeitest.";
    case "archive":
      return "Suche abgeschlossene Fälle nach Spieler, Grund oder Teammitglied und öffne einen Eintrag für den dokumentierten Verlauf.";
    case "commands":
      return "Suche nach Befehl, Kategorie oder Beschreibung. Wenn du Befehle bearbeiten darfst, trägst du Name, optionale Kategorie und eine kurze Beschreibung ein.";
    case "rules":
      return "Lies die aktuellen Serverregeln. Wenn Bearbeitungsfelder sichtbar sind, ändere nur den betroffenen Abschnitt und speichere deine Änderung.";
    case "guide":
      return "Nutze den Spieler-Guide zum Nachschlagen. Bei Bearbeitungsrechten kannst du freigegebene Inhalte anpassen und speichern.";
    case "news":
      return "Wähle eine Ankündigung zum Prüfen oder Bearbeiten. Trage neue Texte in die beschrifteten Felder ein und veröffentliche erst, wenn Inhalt und Vorschau stimmen.";
    case "status":
      return "Prüfe die aktuelle Meldung und aktualisiere Status und Hinweis, wenn sich der Serverzustand ändert.";
    case "stream":
      return "Trage deine Streaming-Plattform und den passenden Kanal ein. Prüfe anschließend, ob Profil und Live-Status richtig angezeigt werden.";
    case "season":
      return "Öffne eine Season oder ein Event, prüfe Zeitraum und Hinweise und speichere Änderungen in den beschrifteten Feldern.";
    case "channels":
      return "Prüfe Kanalname und Ziel-Link. Bearbeite nur freigegebene Kanäle und speichere die Änderung anschließend.";
    case "settings":
      return "Ändere Anzeigename, Akzentfarbe oder Profilbild im Profilbereich. Passwort und E-Mail änderst du weiter unten; lies dort die Bestätigungsschritte sorgfältig.";
    case "website":
      return "Öffne den passenden Website-Abschnitt, bearbeite die beschrifteten Inhalte und prüfe die Vorschau, bevor du speicherst.";
    case "users":
      return role === "buildmanager"
        ? "Suche ein Builder-Konto oder lade ein neues Mitglied mit E-Mail und Teamnamen ein."
        : "Suche ein Teamkonto. Beim Einladen brauchst du E-Mail und Teamnamen; als Owner wählst du zusätzlich die passende Rolle.";
    default:
      return "Diesen Bereich öffnen.";
  }
}

function tourStepsForTab(
  tab: StaffGuideTab,
  role: Role,
  onNavigate: (tabId: string) => void,
): StaffTourStep[] {
  const areaStep: StaffTourStep = {
    target: `staff-tour-area-${tab.id}`,
    title: tab.label,
    description: describeTab(tab.id, role),
    onEnter: () => onNavigate(tab.id),
  };
  if (tab.id !== "absence") return [areaStep];

  return [
    {
      ...areaStep,
      target: "staff-tour-area-absence",
      title: "Abwesenheit eintragen",
      description: "Hier meldest du einen Zeitraum, in dem du selbst nicht verfügbar bist. Als Owner kannst du den Eintrag auch für ein anderes Teammitglied erstellen.",
    },
    ...(role === "owner" ? [{
      target: "staff-tour-absence-person",
      title: "Teammitglied auswählen",
      description: "Wähle aus, für wen die Abwesenheit gilt. Für andere Rollen wird dieser Schritt übersprungen.",
    }] : []),
    {
      target: "staff-tour-absence-from",
      title: "Erster Abwesenheitstag",
      description: "Wähle bei „Von“ den ersten Tag, an dem die Person fehlt.",
    },
    {
      target: "staff-tour-absence-until",
      title: "Letzter Abwesenheitstag",
      description: "Wähle bei „Bis“ den letzten Tag. Er muss am selben oder nach dem ersten Tag liegen.",
    },
    {
      target: "staff-tour-absence-reason",
      title: "Kurzer Hinweis",
      description: "Das Feld ist optional. Ein kurzer Grund wie „Ferien“ oder „Schule“ hilft dem Team bei der Planung.",
    },
    {
      target: "staff-tour-absence-save",
      title: "Abwesenheit speichern",
      description: "Speichere den Eintrag erst, wenn Zeitraum und Person stimmen. Danach erscheint er im Kalender und in der Liste.",
    },
    {
      target: "staff-tour-absence-calendar",
      title: "Kalender lesen",
      description: "Pfeile wechseln den Monat. Die Tagesfelder zeigen, wie viele Personen abwesend sind; wähle einen Tag, um Namen und Hinweise darunter zu sehen.",
    },
    {
      target: "staff-tour-absence-list",
      title: "Einträge prüfen",
      description: "Hier stehen aktuelle und geplante Abwesenheiten zuerst. Vergangene bleiben zum Nachschauen erhalten; eigene Einträge oder als Owner auch Team-Einträge lassen sich entfernen.",
    },
  ];
}

export function StaffOnboarding({
  role,
  previousRole,
  firstVisit,
  tabs,
  previousTabs,
  previewing,
  currentTab,
  hasMoreTabs,
  onNavigate,
  onClose,
}: {
  role: string;
  previousRole: string | null;
  firstVisit: boolean;
  tabs: readonly StaffGuideTab[];
  previousTabs: readonly StaffGuideTab[];
  previewing: boolean;
  currentTab: string;
  hasMoreTabs: boolean;
  onNavigate: (tabId: string) => void;
  onClose: () => void;
}) {
  const currentRole = asRole(role);
  const roleChange = previousRole
    ? diffStaffTabs(previousTabs, tabs)
    : null;
  const [tourOpen, setTourOpen] = useState(false);
  const tourTriggerRef = useRef<HTMLButtonElement>(null);
  const returnTabRef = useRef(currentTab);
  const closeTour = useCallback(() => {
    setTourOpen(false);
    onNavigate(returnTabRef.current);
    window.requestAnimationFrame(() => tourTriggerRef.current?.focus());
  }, [onNavigate]);
  const finishTour = useCallback(() => {
    setTourOpen(false);
    onNavigate(returnTabRef.current);
    onClose();
    window.requestAnimationFrame(() => document.getElementById("staff-guide-reopen")?.focus());
  }, [onClose, onNavigate]);
  const tourSteps: StaffTourStep[] = [
    {
      target: "staff-tour-quick-access",
      title: "Schnellzugriff",
      description: `Bis zu ${MAX_STAFF_QUICK_TABS} angeheftete Bereiche stehen oben. Ein Klick öffnet den Bereich direkt.`,
    },
    ...(hasMoreTabs ? [{
      target: "staff-tour-more",
      title: "Weitere Bereiche",
      description: "Hier öffnest du Bereiche, die nicht oben angeheftet sind. Im Rundgang gehen wir danach jeden freigegebenen Bereich einzeln durch.",
    }] : []),
    ...tabs.flatMap((tab) => tourStepsForTab(tab, currentRole, onNavigate)),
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
  function startTour() {
    returnTabRef.current = currentTab;
    setTourOpen(true);
  }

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
          <button
            ref={tourTriggerRef}
            type="button"
            className="btn-brand"
            aria-haspopup="dialog"
            onClick={startTour}
          >
            {previewing ? "Rundgang für diese Rolle" : "Rundgang starten"}
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Verstanden
          </button>
        </div>
      </div>

      {previewing ? (
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-950/25 px-3 py-2 text-sm text-amber-100">
          Die Rollen-Vorschau zeigt Navigation und Rundgang für {roleLabel(currentRole)}. Aktionen außerhalb des Rundgangs können weiterhin echte Live-Daten ändern.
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
      {currentRole === "owner" && !previewing ? (
        <p className="mt-2 text-sm leading-5 text-muted">
          Als Owner kannst du unter <strong className="text-fg">Owner-Werkzeuge</strong> eine Rollen-Vorschau wählen und danach den Rundgang für diese Rolle separat starten.
        </p>
      ) : null}
      {tourOpen ? <StaffGuidedTour steps={tourSteps} onClose={closeTour} onComplete={finishTour} /> : null}
    </section>
  );
}
