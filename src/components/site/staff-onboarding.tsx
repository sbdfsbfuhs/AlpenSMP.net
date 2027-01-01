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
  supporter: "Du bearbeitest Support-Anfragen, dokumentierst Verwarnungen und schreibst interne Team-Notizen. Banns bleiben gesperrt.",
  buildmanager: "Du betreust Builder-Zugänge und den Builder-Team-Bereich.",
  builder: "Dein Bereich umfasst Builder-Chat, Abwesenheit und Kontoeinstellungen.",
  streamer: "Dein Zugang umfasst Stream-Angaben und Kontoeinstellungen.",
};

function describeTab(id: string, role: Role) {
  const owner = role === "owner";
  switch (id) {
    case "roster":
      return {
        description: owner
          ? "Öffne ein Profil, um Rolle, Abwesenheiten und freigegebene Aktivitätsangaben zu prüfen. Als Owner findest du hier zusätzlich die Teamverwaltung."
          : "Öffne ein Profilbild, um Teamdetails, Abwesenheiten und freigegebene Aktivitätsangaben zu sehen.",
        purpose: "Du erkennst, wer gerade verfügbar ist und an wen du eine Aufgabe oder Übergabe richten kannst.",
      };
    case "absence":
      return {
        description: can(role, "absenceAll")
          ? "Wähle die Person, Von- und Bis-Datum und ergänze optional einen kurzen Hinweis. Du kannst Abwesenheiten für dich oder das Team eintragen."
          : "Trage deine eigenen Von- und Bis-Daten ein. Ein kurzer Hinweis wie „Ferien“ oder „Schule“ ist optional.",
        purpose: "Das Team kann Vertretungen und Aufgaben planen, ohne private Details zu brauchen.",
      };
    case "tasks":
      return {
        description: "Öffne eine Aufgabe, um sie anzunehmen und den Status aktuell zu halten. Beim Erstellen helfen Titel, konkrete Details, zuständige Person und eine optionale Frist; beim Abschließen hältst du Ergebnis und offene Rückfragen fest.",
        purpose: "So bleiben Zuständigkeit, Fortschritt und Übergabe für das Team nachvollziehbar.",
      };
    case "moderation":
      if (can(role, "moderation")) {
        return {
          description: "Suche den exakten Minecraft-Namen und wähle den passenden Treffer. Beschreibe im Grund das konkrete Verhalten und vorhandene Hinweise. Wähle 1h, 1d, 7d, 30d oder Permanent; der Bann-Leitfaden zeigt die Beispiele des Teams.",
          purpose: "Ein konkreter Eintrag hilft dem Team, Entscheidungen einheitlich zu treffen und später nachzuvollziehen.",
        };
      }
      if (can(role, "warnings") || can(role, "notes")) {
        return {
          description: "Erstelle eine Verwarnung mit Spielername, konkretem Regelverstoß und Dauer (Schnellwahl: 1, 7 oder 30 Tage). Eine interne Notiz ist nur für die Team-Übergabe gedacht und wird nicht an den Spieler gesendet. Banns kannst du mit deiner Rolle nicht ausführen.",
          purpose: "Verwarnungen halten Regelverstöße im Staff-Center nachvollziehbar fest; interne Notizen geben dem Team Kontext, ohne einen Moderationsentscheid zu ersetzen.",
        };
      }
      return {
        description: "Suche nach Spielernamen oder Grund und lies den dokumentierten Fall. Deine Rolle erlaubt hier das Nachschlagen, nicht das Anlegen von Banns oder Verwarnungen.",
        purpose: "Du kannst frühere Entscheidungen prüfen, bevor du eine Anfrage weitergibst.",
      };
    case "help":
      return can(role, "helpAct")
        ? {
            description: "Öffne eine Anfrage und lies den Verlauf. Schreibe die Antwort an den Spieler in das Antwortfeld; interne Absprachen gehören in die interne Notiz. Aktualisiere danach den Bearbeitungsstatus.",
            purpose: "Spieler erhalten eine klare Antwort, während interne Informationen nur für das Team sichtbar bleiben.",
          }
        : {
            description: "Öffne eine Anfrage, um Betreff, Nachrichtenverlauf und Status zu prüfen. Antworten und Änderungen sind nur mit der passenden Berechtigung verfügbar.",
            purpose: "Du erkennst, worauf das Team bereits geantwortet hat und was noch offen ist.",
          };
    case "community":
      return {
        description: "Öffne eine Einreichung und prüfe Text, Bild, Veröffentlichungsfreigabe und bestätigte Bildrechte, bevor du den Prüfstatus änderst.",
        purpose: "Nur geprüfte und freigegebene Beiträge werden auf der Community-Seite veröffentlicht.",
      };
    case "ban":
      return can(role, "banGuideEdit")
        ? {
            description: "Suche nach dem Vergehen oder pflege einen Leitfaden-Eintrag mit Vergehen, Dauer und passendem Befehl.",
            purpose: "Einheitliche Vorgaben helfen dem Team, vergleichbare Fälle gleich zu behandeln.",
          }
        : {
            description: "Suche nach einem Vergehen und lies die vorgesehene Dauer und den passenden Befehl nach.",
            purpose: "Du kannst die geltende Vorgehensweise prüfen, bevor du einen Fall weitergibst.",
          };
    case "archive":
      return {
        description: "Suche nach Spieler, Ticketnummer, Grund oder Inhalt. Öffne einen Treffer, um den gespeicherten Verlauf zu lesen.",
        purpose: "Abgeschlossene Fälle bleiben als Referenz verfügbar, ohne die offenen Listen zu füllen.",
      };
    case "commands":
      return can(role, "commandsEdit")
        ? {
            description: "Suche nach Befehl, Kategorie oder Beschreibung. Beim Bearbeiten beginnt der Name mit `/`; ergänze eine optionale Kategorie und erkläre kurz, was der Befehl tut.",
            purpose: "Spieler- und Team-Befehle bleiben auffindbar und werden mit verständlicher Beschreibung genutzt.",
          }
        : {
            description: "Suche nach Befehl, Kategorie oder Beschreibung. Öffne einen Treffer, um Syntax und Einsatz nachzuschlagen.",
            purpose: "Du findest die richtige Eingabe, ohne Befehle aus dem Gedächtnis erraten zu müssen.",
          };
    case "rules":
      return can(role, "rulesEdit")
        ? {
            description: "Bearbeite den Titel oder Text des betroffenen Regelabschnitts und prüfe die Formulierung vor dem Speichern.",
            purpose: "Änderungen an Regeln werden an einer Stelle gepflegt und können anschließend von Spielern nachgelesen werden.",
          }
        : {
            description: "Lies hier die aktuellen Serverregeln. Du kannst sie in deiner Rolle nachschlagen, aber nicht bearbeiten.",
            purpose: "So kannst du Fragen zur geltenden Regel beantworten und auf denselben Text verweisen.",
          };
    case "guide":
      return {
        description: "Beim Erstellen eines Themas trägst du Titel, Kategorie, Kurzbeschreibung und je einen Schritt pro Zeile ein. Eine Bild-URL ist optional.",
        purpose: "Der Guide macht wiederkehrende Abläufe für Spieler verständlich, ohne dass du sie jedes Mal neu erklären musst.",
      };
    case "news":
      return {
        description: "Trage einen kurzen Titel und den Nachrichtentext ein; Zeilenumbrüche und **fetter Text** sind möglich. Einen Link kannst du ergänzen. Prüfe die Vorschau vor dem Veröffentlichen.",
        purpose: "Ankündigungen informieren Spieler über Änderungen, Termine und wichtige Neuigkeiten.",
      };
    case "status":
      return {
        description: "Wähle den passenden Zustand wie Online, Wartung oder Down, schreibe eine Meldung mit höchstens 120 Zeichen und setze bei Bedarf ein Ablaufdatum.",
        purpose: "Besucher sehen schnell, ob der Server erreichbar ist und wann ein Hinweis nicht mehr gelten soll.",
      };
    case "stream":
      return {
        description: role === "streamer"
          ? "Pflege deinen Anzeigenamen, wähle deine Live-Plattformen und hinterlege für jede den Kanal-Link. Ergänze Streamtitel und Startzeit."
          : "Prüfe Anzeigename, ausgewählte Plattformen, Kanal-Links und Streamtitel. Wähle „Jetzt live“ oder trage einen geplanten Start ein.",
        purpose: "Spieler können den richtigen Kanal öffnen und sehen, woran gerade gearbeitet wird.",
      };
    case "season":
      return {
        description: "Wähle eine Saisonkarte oder „Automatisch nach Datum“. Sieh dir die Vorschau an und aktiviere erst dann die gewünschte Darstellung.",
        purpose: "Die Website zeigt die passende Saison- oder Eventgestaltung, ohne dass du Inhalte manuell umstellen musst.",
      };
    case "channels":
      return {
        description: "Wähle die Plattform, trage den Namen ein, der auf der Seite erscheinen soll, und füge den vollständigen Kanal-Link ein.",
        purpose: "Spieler finden die richtigen Community-Kanäle direkt auf der Website.",
      };
    case "settings":
      return role === "streamer"
        ? {
            description: "Nutze diesen Bereich für Passwort, persönliche Konto-E-Mail und Gerätefreigaben. Deine Stream-Angaben pflegst du unter „Mein Stream“.",
            purpose: "Du hältst den Zugang sicher und erreichst dein Konto auch dann, wenn du ein neues Gerät verwendest.",
          }
        : {
            description: "Im Profil trägst du Anzeigename und bestätigten Minecraft-Namen ein und wählst Farbe oder Bild. Weiter unten findest du Passwort, persönliche E-Mail und Gerätefreigaben.",
            purpose: "Team und Chat zeigen deine aktuellen Angaben; die Kontobereiche helfen dir, Zugang und Geräte sicher zu halten.",
          };
    case "website":
      return {
        description: "Wähle den passenden Abschnitt. Beim Besucherhinweis trägst du Titel und kurze Nachricht ein; ein Button mit Ziel-Link ist optional. Wartungstext und Serverangaben bearbeitest du in ihren eigenen Feldern.",
        purpose: "Spieler sehen verlässliche Hinweise, Serverdaten und Wartungsinformationen auf der Website.",
      };
    case "users":
      return role === "buildmanager"
        ? {
            description: "Suche nach Builder-Konten oder lade eines mit persönlicher E-Mail-Adresse und Teamnamen ein. Deine Einladungen erhalten fest die Rolle Builder.",
            purpose: "Neue Builder bekommen einen eigenen, passenden Zugang, ohne dass du andere Rollen vergeben kannst.",
          }
        : {
            description: "Suche nach Teamname, E-Mail oder Rolle. Für eine Einladung brauchst du die persönliche E-Mail-Adresse und den Teamnamen; wähle danach die passende Rolle.",
            purpose: "Du steuerst, wer Zugriff erhält und welche Bereiche für das Teammitglied freigeschaltet sind.",
          };
    default:
      return {
        description: "Öffne den Bereich und nutze die beschrifteten Felder für die jeweilige Aufgabe.",
        purpose: "Die verfügbaren Funktionen richten sich nach deiner Rolle.",
      };
  }
}

function tourStepsForTab(
  tab: StaffGuideTab,
  role: Role,
  onNavigate: (tabId: string) => void,
): StaffTourStep[] {
  const guidance = describeTab(tab.id, role);
  const areaStep: StaffTourStep = {
    target: `staff-tour-area-${tab.id}`,
    title: tab.label,
    ...guidance,
    onEnter: () => onNavigate(tab.id),
  };
  if (tab.id !== "absence") return [areaStep];

  return [
    {
      ...areaStep,
      target: "staff-tour-area-absence",
      title: "Abwesenheit eintragen",
      description: role === "owner"
        ? "Hier meldest du einen Zeitraum, in dem du selbst nicht verfügbar bist."
        : can(role, "absenceAll")
          ? "Hier meldest du einen Zeitraum für dich oder ein Teammitglied."
        : "Hier meldest du einen Zeitraum, in dem du selbst nicht verfügbar bist.",
      purpose: "Das Team kann Vertretungen planen und sieht, wann mit deiner Rückkehr zu rechnen ist.",
    },
    ...(role === "owner" ? [{
      target: "staff-tour-absence-person",
      title: "Teammitglied auswählen",
      description: "Wähle aus, für wen die Abwesenheit gilt.",
      purpose: "So landet der Zeitraum im Kalender der richtigen Person.",
    }] : []),
    {
      target: "staff-tour-absence-from",
      title: "Erster Abwesenheitstag",
      description: "Wähle bei „Von“ den ersten Tag, an dem die Person fehlt.",
      purpose: "Der Kalender zählt den Starttag als Teil der Abwesenheit.",
    },
    {
      target: "staff-tour-absence-until",
      title: "Letzter Abwesenheitstag",
      description: "Wähle bei „Bis“ den letzten Tag. Er muss am selben oder nach dem ersten Tag liegen.",
      purpose: "Alle Tage bis einschließlich dieses Datums werden für die Planung markiert.",
    },
    {
      target: "staff-tour-absence-reason",
      title: "Kurzer Hinweis",
      description: "Das Feld ist optional. Ein kurzer Grund wie „Ferien“ oder „Schule“ hilft dem Team bei der Planung.",
      purpose: "Ein knapper Hinweis erklärt die Abwesenheit, ohne private Einzelheiten zu verlangen.",
    },
    {
      target: "staff-tour-absence-save",
      title: "Abwesenheit speichern",
      description: "Speichere den Eintrag erst, wenn Zeitraum und Person stimmen. Danach erscheint er im Kalender und in der Liste.",
      purpose: "Erst nach dem Speichern kann das Team den Zeitraum bei Aufgaben und Vertretungen berücksichtigen.",
    },
    {
      target: "staff-tour-absence-calendar",
      title: "Kalender lesen",
      description: "Pfeile wechseln den Monat. Die Tagesfelder zeigen, wie viele Personen abwesend sind; wähle einen Tag, um Namen und Hinweise darunter zu sehen.",
      purpose: "Du findest Überschneidungen und freie Tage, bevor du einen Termin oder eine Aufgabe planst.",
    },
    {
      target: "staff-tour-absence-list",
      title: "Einträge prüfen",
      description: "Hier stehen aktuelle und geplante Abwesenheiten zuerst. Vergangene bleiben zum Nachschauen erhalten; eigene Einträge oder als Owner auch Team-Einträge lassen sich entfernen.",
      purpose: "Die Liste ist der schnelle Überblick; der Kalender zeigt dieselben Zeiträume im Zusammenhang.",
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
      purpose: "Häufig genutzte Aufgaben sind so mit weniger Klicks erreichbar.",
    },
    ...(hasMoreTabs ? [{
      target: "staff-tour-more",
      title: "Weitere Bereiche",
      description: "Hier öffnest du Bereiche, die nicht oben angeheftet sind. Im Rundgang gehen wir danach jeden freigegebenen Bereich einzeln durch.",
      purpose: "Du findest hier alle weiteren Bereiche, die für deine Rolle freigeschaltet sind.",
    }] : []),
    ...tabs.flatMap((tab) => tourStepsForTab(tab, currentRole, onNavigate)),
    ...(can(currentRole, "chat") || can(currentRole, "builderChat") ? [{
      target: ["staff-chat-sidebar", "staff-tour-chat-launcher"],
      title: can(currentRole, "builderChat") && can(currentRole, "chat")
        ? "Team- und Builder-Chat"
        : can(currentRole, "builderChat")
          ? "Builder-Chat"
          : "Teamchat",
      description: currentRole === "owner"
        ? "Nutze den Smiley für Emojis. Im Nachrichtenmenü blendest du Nachrichten auf diesem Gerät aus oder löschst sie nach Bestätigung für alle."
        : can(currentRole, "builderChat") && can(currentRole, "chat")
          ? "Nutze die Raumauswahl für Team- oder Builder-Absprachen. Mit dem Smiley fügst du Emojis ein; Nachrichten kannst du auf diesem Gerät ausblenden."
          : can(currentRole, "builderChat")
            ? "Schreibe Bauabsprachen im Builder-Raum. Mit dem Smiley fügst du Emojis ein; Nachrichten kannst du auf diesem Gerät ausblenden."
            : "Schreibe kurze Teamabsprachen. Mit dem Smiley fügst du Emojis ein; Nachrichten kannst du auf diesem Gerät ausblenden.",
      purpose: "Getrennte Räume halten allgemeine Teamabsprachen und Builder-Planung übersichtlich.",
    }] : []),
    ...(currentRole === "owner" ? [{
      target: "staff-tour-owner-tools-content",
      title: "Owner-Werkzeuge",
      description: "Hier findest du Rollen-Vorschau, Datensicherung und den E-Mail-Vorlagentest. Im Alltag bleibt der Bereich zugeklappt.",
      purpose: "Nutze diese Werkzeuge für Prüfung und Verwaltung; Änderungen in der Rollen-Vorschau können echte Live-Daten betreffen.",
    }] : []),
    {
      target: "staff-tour-customize",
      title: "Ansicht anpassen",
      description: `Hier sortierst du deine bis zu ${MAX_STAFF_QUICK_TABS} Schnellzugriffe. Das verändert keine Berechtigungen.`,
      purpose: "Lege die Bereiche nach oben, die du im Alltag am häufigsten öffnest.",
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
