import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  Clock3,
  FileText,
  Home,
  ListChecks,
  MessageSquare,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  Send,
  Server,
  Settings,
  ShieldAlert,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Shell } from "@/components/site/shell";

type DemoArea =
  | "overview"
  | "team"
  | "absence"
  | "tasks"
  | "moderation"
  | "support"
  | "ban"
  | "news"
  | "server"
  | "settings";

type StaffMember = {
  id: string;
  name: string;
  initials: string;
  role: string;
  state: "Online" | "Abwesend" | "Offline";
  lastSeen: string;
  responsibility: string;
};

type DemoTask = {
  id: string;
  title: string;
  owner: string;
  due: string;
  done: boolean;
};

type DemoAbsence = {
  id: string;
  person: string;
  from: string;
  until: string;
  reason: string;
  day: number;
  archived?: boolean;
};

type DemoCase = {
  id: string;
  player: string;
  category: string;
  reason: string;
  time: string;
  state: "Offen" | "Erledigt";
};

type DemoTicket = {
  id: string;
  name: string;
  topic: string;
  time: string;
  state: "Offen" | "In Bearbeitung" | "Geschlossen";
  message: string;
  replies: string[];
};

type DemoNews = {
  id: string;
  title: string;
  date: string;
  state: "Entwurf" | "Geplant" | "Veröffentlicht";
  text: string;
};

type DemoSettings = {
  compact: boolean;
  notifications: boolean;
  reminders: boolean;
};

const NAV_GROUPS: {
  label: string;
  items: { id: DemoArea; label: string; icon: LucideIcon }[];
}[] = [
  {
    label: "Arbeitsplatz",
    items: [
      { id: "overview", label: "Übersicht", icon: Home },
      { id: "team", label: "Team", icon: Users },
      { id: "absence", label: "Abwesenheiten", icon: CalendarDays },
      { id: "tasks", label: "Aufgaben", icon: ListChecks },
    ],
  },
  {
    label: "Moderation",
    items: [
      { id: "moderation", label: "Meldungen", icon: ShieldAlert },
      { id: "support", label: "Support", icon: MessageSquare },
      { id: "ban", label: "Ban-Leitfaden", icon: FileText },
    ],
  },
  {
    label: "Server & Inhalte",
    items: [
      { id: "news", label: "News", icon: Newspaper },
      { id: "server", label: "Serverstatus", icon: Server },
      { id: "settings", label: "Mein Konto", icon: Settings },
    ],
  },
];

const AREA_INFO: Record<DemoArea, { title: string; description: string }> = {
  overview: {
    title: "Teamübersicht",
    description: "Was heute im Team-Center ansteht",
  },
  team: {
    title: "Team",
    description: "Mitglieder, Zuständigkeiten und aktuelle Verfügbarkeit",
  },
  absence: {
    title: "Abwesenheiten",
    description: "Wer heute da ist und was im Kalender ansteht",
  },
  tasks: {
    title: "Aufgaben",
    description: "Offene Arbeit mit Zuständigkeit und Termin",
  },
  moderation: {
    title: "Meldungen",
    description: "Neue Fälle prüfen und den Bearbeitungsstand festhalten",
  },
  support: {
    title: "Support",
    description: "Spielerfragen lesen und im Beispiel beantworten",
  },
  ban: {
    title: "Ban-Leitfaden",
    description: "Einheitliche Gründe und Maßnahmen für das Team",
  },
  news: {
    title: "News",
    description: "Ankündigungen ansehen und einen Beispielentwurf erstellen",
  },
  server: {
    title: "Serverstatus",
    description: "Beispielwerte und eine sichere Neustart-Simulation",
  },
  settings: {
    title: "Mein Konto",
    description: "Persönliche Ansicht und Benachrichtigungen",
  },
};

const INITIAL_MEMBERS: StaffMember[] = [
  {
    id: "mira",
    name: "Mira Lenz",
    initials: "ML",
    role: "Owner",
    state: "Online",
    lastSeen: "Gerade aktiv",
    responsibility: "Teamleitung",
  },
  {
    id: "noah",
    name: "Noah Kern",
    initials: "NK",
    role: "Admin",
    state: "Online",
    lastSeen: "vor 8 Min.",
    responsibility: "Server & Technik",
  },
  {
    id: "lena",
    name: "Lena Fink",
    initials: "LF",
    role: "Helper",
    state: "Abwesend",
    lastSeen: "vor 24 Min.",
    responsibility: "Spielerhilfe",
  },
  {
    id: "finn",
    name: "Finn Berger",
    initials: "FB",
    role: "Support",
    state: "Online",
    lastSeen: "vor 3 Min.",
    responsibility: "Support-Anfragen",
  },
  {
    id: "jule",
    name: "Jule Stein",
    initials: "JS",
    role: "Builder",
    state: "Offline",
    lastSeen: "gestern",
    responsibility: "Bau-Team",
  },
  {
    id: "emil",
    name: "Emil Vogt",
    initials: "EV",
    role: "Helper",
    state: "Online",
    lastSeen: "vor 16 Min.",
    responsibility: "Moderation",
  },
];

const INITIAL_TASKS: DemoTask[] = [
  {
    id: "task-1",
    title: "Regeltext für den Chat prüfen",
    owner: "Mira Lenz",
    due: "Heute",
    done: false,
  },
  {
    id: "task-2",
    title: "Spielermeldung nachverfolgen",
    owner: "Emil Vogt",
    due: "Heute",
    done: false,
  },
  {
    id: "task-3",
    title: "Event-Kanäle vorbereiten",
    owner: "Noah Kern",
    due: "Morgen",
    done: false,
  },
  {
    id: "task-4",
    title: "Abwesenheitsliste aktualisieren",
    owner: "Lena Fink",
    due: "Freitag",
    done: true,
  },
];

const INITIAL_ABSENCES: DemoAbsence[] = [
  {
    id: "absence-1",
    person: "Lena Fink",
    from: "Heute",
    until: "Samstag",
    reason: "Urlaub",
    day: 3,
  },
  {
    id: "absence-2",
    person: "Finn Berger",
    from: "Heute",
    until: "Heute",
    reason: "Privater Termin",
    day: 3,
  },
  {
    id: "absence-3",
    person: "Jule Stein",
    from: "Montag",
    until: "Mittwoch",
    reason: "Familie",
    day: 0,
    archived: true,
  },
];

const INITIAL_CASES: DemoCase[] = [
  {
    id: "case-1",
    player: "Bergfuchs",
    category: "Chat",
    reason: "Wiederholter Chat-Spam im Handelskanal",
    time: "vor 12 Min.",
    state: "Offen",
  },
  {
    id: "case-2",
    player: "LavaLuchs",
    category: "Spielverhalten",
    reason: "Meldung zu einem möglichen Regelverstoß",
    time: "vor 38 Min.",
    state: "Offen",
  },
  {
    id: "case-3",
    player: "Wolkenpfad",
    category: "Rückfrage",
    reason: "Bitte um Prüfung einer älteren Verwarnung",
    time: "gestern",
    state: "Erledigt",
  },
];

const INITIAL_TICKETS: DemoTicket[] = [
  {
    id: "ticket-1",
    name: "Bergfuchs",
    topic: "Grundstück gemeinsam nutzen",
    time: "vor 8 Min.",
    state: "Offen",
    message: "Wie kann ich mein Grundstück mit einem Freund teilen?",
    replies: ["Du kannst ihn über den Grundstücks-Befehl als Mitglied hinzufügen."],
  },
  {
    id: "ticket-2",
    name: "LavaLuchs",
    topic: "Verbindung zur Java-Version",
    time: "vor 26 Min.",
    state: "In Bearbeitung",
    message: "Ich komme seit dem Update nicht mehr auf den Server.",
    replies: [],
  },
  {
    id: "ticket-3",
    name: "Waldhüter",
    topic: "Frage zum Wochenend-Event",
    time: "gestern",
    state: "Geschlossen",
    message: "Wann startet das nächste Bau-Event?",
    replies: ["Das Event startet am Samstag um 18 Uhr."],
  },
];

const INITIAL_NEWS: DemoNews[] = [
  {
    id: "news-1",
    title: "Wochenend-Event: Winterbau",
    date: "Freitag · 18:00 Uhr",
    state: "Geplant",
    text: "Am Wochenende startet unser gemeinsames Winterbau-Event. Weitere Informationen folgen im Event-Kanal.",
  },
  {
    id: "news-2",
    title: "Wartungsfenster",
    date: "Veröffentlicht · gestern",
    state: "Veröffentlicht",
    text: "Für die nächste Wartung ist ein kurzes Zeitfenster eingeplant. Der genaue Zeitpunkt wird hier angekündigt.",
  },
  {
    id: "news-3",
    title: "Neue Teamregeln",
    date: "Zuletzt bearbeitet · Montag",
    state: "Entwurf",
    text: "Entwurf für die aktualisierten Hinweise an das Team.",
  },
];

const RECENT_ACTIVITY = [
  { initials: "EV", name: "Emil Vogt", text: "hat eine Chatmeldung geprüft", time: "vor 12 Min." },
  {
    initials: "NK",
    name: "Noah Kern",
    text: "hat die Event-Kanäle aktualisiert",
    time: "vor 38 Min.",
  },
  {
    initials: "LF",
    name: "Lena Fink",
    text: "hat eine Abwesenheit eingetragen",
    time: "vor 1 Std.",
  },
];

const WEEK_DAYS = [
  { label: "Mo", date: "28" },
  { label: "Di", date: "29" },
  { label: "Mi", date: "30" },
  { label: "Do", date: "31" },
  { label: "Fr", date: "01" },
  { label: "Sa", date: "02" },
  { label: "So", date: "03" },
];

const BAN_GUIDE = [
  {
    title: "Chat-Spam",
    category: "Chat",
    summary: "Wiederholte Nachrichten, Flooding oder unerwünschte Werbung",
    steps:
      "Erst verwarnen und zum Stoppen auffordern. Bei Wiederholung die Dauer erhöhen. Werbung mit externen Einladungslinks direkt sichern und an Admins melden.",
    duration: "Verwarnung → 1 Stunde → 1 Tag",
  },
  {
    title: "Beleidigungen",
    category: "Chat",
    summary: "Gezielte Beleidigungen oder diskriminierende Aussagen",
    steps:
      "Kontext und Chatverlauf prüfen. Schwere oder diskriminierende Aussagen direkt dokumentieren und an Admins eskalieren.",
    duration: "1 Tag → 7 Tage → Admin-Prüfung",
  },
  {
    title: "Griefing",
    category: "Spielverhalten",
    summary: "Fremde Bauwerke oder geschützte Bereiche beschädigen",
    steps:
      "Beweise und betroffene Koordinaten sichern. Schaden und Absicht bewerten. Rückbau organisieren und den Fall nachvollziehbar dokumentieren.",
    duration: "7 Tage → 30 Tage → dauerhaft",
  },
  {
    title: "Umgehung einer Sanktion",
    category: "Schwerer Verstoß",
    summary: "Mit einem weiteren Konto eine aktive Sanktion umgehen",
    steps:
      "Konten nicht allein anhand ähnlicher Namen verknüpfen. Nachweise sichern und vor der Sanktion an einen Admin übergeben.",
    duration: "Admin-Prüfung vor jeder Maßnahme",
  },
];

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? "")
    .join("");
}

function DemoCard({
  title,
  detail,
  action,
  children,
  className = "",
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`staff-demo-card ${className}`}>
      <header className="staff-demo-card-head">
        <div>
          <h3>{title}</h3>
          {detail ? <p>{detail}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function DemoPill({ children, kind = "neutral" }: { children: ReactNode; kind?: string }) {
  return <span className={`staff-demo-pill is-${kind}`}>{children}</span>;
}

function DemoMetric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <article className="staff-demo-metric">
      <div className="staff-demo-metric-top">
        <span>{label}</span>
        <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
      </div>
      <p className="staff-demo-metric-value">{value}</p>
      <p className="staff-demo-metric-detail">{detail}</p>
    </article>
  );
}

export function StaffDesignPreview() {
  const [activeArea, setActiveArea] = useState<DemoArea>("overview");
  const [members, setMembers] = useState(INITIAL_MEMBERS);
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [absences, setAbsences] = useState(INITIAL_ABSENCES);
  const [cases, setCases] = useState(INITIAL_CASES);
  const [tickets, setTickets] = useState(INITIAL_TICKETS);
  const [news, setNews] = useState(INITIAL_NEWS);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef<number | null>(null);

  const [memberQuery, setMemberQuery] = useState("");
  const [memberRole, setMemberRole] = useState("Alle Rollen");
  const [memberFormOpen, setMemberFormOpen] = useState(false);
  const [memberName, setMemberName] = useState("");
  const [memberRoleDraft, setMemberRoleDraft] = useState("Helper");
  const [selectedMemberId, setSelectedMemberId] = useState("mira");

  const [selectedDay, setSelectedDay] = useState(3);
  const [absenceFormOpen, setAbsenceFormOpen] = useState(false);
  const [absencePerson, setAbsencePerson] = useState("Lena Fink");
  const [absenceFrom, setAbsenceFrom] = useState("");
  const [absenceUntil, setAbsenceUntil] = useState("");
  const [absenceReason, setAbsenceReason] = useState("");

  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskOwner, setTaskOwner] = useState("Mira Lenz");
  const [taskFilter, setTaskFilter] = useState<"Alle" | "Offen" | "Erledigt">("Alle");

  const [selectedCaseId, setSelectedCaseId] = useState("case-1");
  const [selectedTicketId, setSelectedTicketId] = useState("ticket-1");
  const [ticketReply, setTicketReply] = useState("");
  const [banQuery, setBanQuery] = useState("");
  const [banCategory, setBanCategory] = useState("Alle");
  const [newsFormOpen, setNewsFormOpen] = useState(false);
  const [newsTitle, setNewsTitle] = useState("");
  const [newsText, setNewsText] = useState("");
  const [selectedNewsId, setSelectedNewsId] = useState("news-1");
  const [simulatedRestart, setSimulatedRestart] = useState(false);
  const [settings, setSettings] = useState<DemoSettings>({
    compact: false,
    notifications: true,
    reminders: true,
  });

  useEffect(
    () => () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  function showNotice(message: string) {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3200);
  }

  function resetDemo() {
    setActiveArea("overview");
    setMembers(INITIAL_MEMBERS);
    setTasks(INITIAL_TASKS);
    setAbsences(INITIAL_ABSENCES);
    setCases(INITIAL_CASES);
    setTickets(INITIAL_TICKETS);
    setNews(INITIAL_NEWS);
    setSelectedMemberId("mira");
    setSelectedCaseId("case-1");
    setSelectedTicketId("ticket-1");
    setSelectedNewsId("news-1");
    setSimulatedRestart(false);
    setSettings({ compact: false, notifications: true, reminders: true });
    setMemberQuery("");
    setMemberRole("Alle Rollen");
    setMemberFormOpen(false);
    setAbsenceFormOpen(false);
    setTaskFormOpen(false);
    setNewsFormOpen(false);
    showNotice("Die Beispielansicht wurde zurückgesetzt");
  }

  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = memberName.trim();
    if (!name) return;
    const person: StaffMember = {
      id: `member-${Date.now()}`,
      name,
      initials: initialsFor(name),
      role: memberRoleDraft,
      state: "Offline",
      lastSeen: "Noch nicht aktiv",
      responsibility: "Noch nicht zugewiesen",
    };
    setMembers((current) => [...current, person]);
    setSelectedMemberId(person.id);
    setMemberName("");
    setMemberFormOpen(false);
    showNotice(`${name} wurde nur zur Demo hinzugefügt`);
  }

  function addAbsence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!absenceFrom || !absenceUntil || absenceFrom > absenceUntil) {
      showNotice("Bitte einen gültigen Zeitraum auswählen");
      return;
    }
    const fromDate = new Date(`${absenceFrom}T12:00:00`);
    const untilDate = new Date(`${absenceUntil}T12:00:00`);
    const formatDate = (date: Date) =>
      new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" }).format(date);
    setAbsences((current) => [
      ...current,
      {
        id: `absence-${Date.now()}`,
        person: absencePerson,
        from: formatDate(fromDate),
        until: formatDate(untilDate),
        reason: absenceReason.trim() || "Abwesend",
        day: selectedDay,
      },
    ]);
    setAbsenceReason("");
    setAbsenceFrom("");
    setAbsenceUntil("");
    setAbsenceFormOpen(false);
    showNotice("Beispiel-Abwesenheit im Kalender eingetragen");
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title) return;
    setTasks((current) => [
      { id: `task-${Date.now()}`, title, owner: taskOwner, due: "Ohne Termin", done: false },
      ...current,
    ]);
    setTaskTitle("");
    setTaskFormOpen(false);
    showNotice("Beispiel-Aufgabe wurde hinzugefügt");
  }

  function toggleTask(id: string) {
    setTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
    );
  }

  function resolveCase(id: string) {
    setCases((current) =>
      current.map((item) => (item.id === id ? { ...item, state: "Erledigt" } : item)),
    );
    showNotice("Meldung in der Demo als erledigt markiert");
  }

  function sendTicketReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = ticketReply.trim();
    if (!message) return;
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === selectedTicketId
          ? { ...ticket, replies: [...ticket.replies, message], state: "In Bearbeitung" }
          : ticket,
      ),
    );
    setTicketReply("");
    showNotice("Antwort wurde nur in der Demo ergänzt");
  }

  function addNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newsTitle.trim();
    if (!title) return;
    const item: DemoNews = {
      id: `news-${Date.now()}`,
      title,
      date: "Gerade erstellt",
      state: "Entwurf",
      text: newsText.trim() || "Noch kein Nachrichtentext",
    };
    setNews((current) => [item, ...current]);
    setSelectedNewsId(item.id);
    setNewsTitle("");
    setNewsText("");
    setNewsFormOpen(false);
    showNotice("Beispiel-Entwurf erstellt");
  }

  async function copyBanReason(reason: string) {
    try {
      await navigator.clipboard.writeText(reason);
      showNotice("Beispiel-Begründung kopiert");
    } catch {
      showNotice("Kopieren ist in diesem Browser nicht verfügbar");
    }
  }

  const activeInfo = AREA_INFO[activeArea];
  const openTaskCount = tasks.filter((task) => !task.done).length;
  const openCaseCount = cases.filter((item) => item.state === "Offen").length;
  const openTicketCount = tickets.filter((ticket) => ticket.state !== "Geschlossen").length;
  const onlineCount = members.filter((person) => person.state === "Online").length;
  const selectedMember = members.find((person) => person.id === selectedMemberId) ?? members[0];

  return (
    <Shell>
      <div className={`staff-center staff-demo${settings.compact ? " is-compact" : ""}`}>
        <div className="staff-demo-shell shell-staff">
          <header className="staff-demo-topbar">
            <div>
              <p className="staff-demo-overline">AlpenSMP · Team-Center</p>
              <h1>{activeInfo.title}</h1>
            </div>
            <div className="staff-demo-top-actions">
              <span className="staff-demo-account">
                <span className="staff-demo-avatar">ML</span>
                <span>
                  <strong>Mira Lenz</strong>
                  <small>Owner · Demo</small>
                </span>
              </span>
              <button
                className="staff-demo-icon-button"
                type="button"
                onClick={resetDemo}
                aria-label="Demo zurücksetzen"
                title="Demo zurücksetzen"
              >
                <RotateCcw size={17} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="staff-demo-notice" role="note">
            <span className="staff-demo-notice-dot" aria-hidden="true" />
            <p>
              <strong>Beispielmodus</strong> · Alle Daten sind fiktiv. Änderungen wirken nur in
              dieser Vorschau.
            </p>
            <a href="/team?login=1">Echte Anmeldung</a>
          </div>

          {notice ? (
            <div className="staff-demo-toast" role="status" aria-live="polite">
              <Check size={15} aria-hidden="true" />
              {notice}
              <button type="button" onClick={() => setNotice("")} aria-label="Hinweis schließen">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="staff-demo-layout">
            <nav className="staff-demo-nav" aria-label="Team-Center Bereiche">
              {NAV_GROUPS.map((group) => (
                <section className="staff-demo-nav-group" key={group.label}>
                  <h2>{group.label}</h2>
                  <div className="staff-demo-nav-items">
                    {group.items.map(({ id, label, icon: Icon }) => {
                      const selected = id === activeArea;
                      const count =
                        id === "tasks"
                          ? openTaskCount
                          : id === "moderation"
                            ? openCaseCount
                            : id === "support"
                              ? openTicketCount
                              : 0;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`staff-demo-nav-item${selected ? " is-active" : ""}`}
                          aria-current={selected ? "page" : undefined}
                          onClick={() => setActiveArea(id)}
                        >
                          <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                          <span>{label}</span>
                          {count > 0 && settings.notifications ? (
                            <span className="staff-demo-nav-count">{count}</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
              <div className="staff-demo-nav-bottom">
                <span className="staff-demo-online-dot" aria-hidden="true" />
                <span>Server online</span>
                <span className="staff-demo-nav-meta">Demo</span>
              </div>
            </nav>

            <section className="staff-demo-content" aria-label={activeInfo.title}>
              <header className="staff-demo-page-heading">
                <div>
                  <p>{activeArea === "overview" ? "Heute" : "Staff-Center"}</p>
                  {activeArea !== "overview" ? (
                    <span>{activeInfo.description}</span>
                  ) : (
                    <span>{activeInfo.description}</span>
                  )}
                </div>
                <DemoPill kind="preview">Vorschau</DemoPill>
              </header>

              {activeArea === "overview" ? (
                <Overview
                  members={members}
                  tasks={tasks}
                  openTasks={openTaskCount}
                  openCases={openCaseCount}
                  openTickets={openTicketCount}
                  onlineCount={onlineCount}
                  onNavigate={setActiveArea}
                  onToggleTask={toggleTask}
                />
              ) : null}
              {activeArea === "team" ? (
                <TeamArea
                  members={members}
                  query={memberQuery}
                  role={memberRole}
                  formOpen={memberFormOpen}
                  name={memberName}
                  roleDraft={memberRoleDraft}
                  selectedMember={selectedMember}
                  onQuery={setMemberQuery}
                  onRole={setMemberRole}
                  onToggleForm={() => setMemberFormOpen((open) => !open)}
                  onName={setMemberName}
                  onRoleDraft={setMemberRoleDraft}
                  onAdd={addMember}
                  onSelect={setSelectedMemberId}
                />
              ) : null}
              {activeArea === "absence" ? (
                <AbsenceArea
                  absences={absences}
                  members={members}
                  selectedDay={selectedDay}
                  formOpen={absenceFormOpen}
                  person={absencePerson}
                  from={absenceFrom}
                  until={absenceUntil}
                  reason={absenceReason}
                  onDay={setSelectedDay}
                  onToggleForm={() => setAbsenceFormOpen((open) => !open)}
                  onPerson={setAbsencePerson}
                  onFrom={setAbsenceFrom}
                  onUntil={setAbsenceUntil}
                  onReason={setAbsenceReason}
                  onAdd={addAbsence}
                />
              ) : null}
              {activeArea === "tasks" ? (
                <TasksArea
                  tasks={tasks}
                  filter={taskFilter}
                  showReminders={settings.reminders}
                  formOpen={taskFormOpen}
                  title={taskTitle}
                  owner={taskOwner}
                  members={members}
                  onFilter={setTaskFilter}
                  onToggleForm={() => setTaskFormOpen((open) => !open)}
                  onTitle={setTaskTitle}
                  onOwner={setTaskOwner}
                  onAdd={addTask}
                  onToggle={toggleTask}
                />
              ) : null}
              {activeArea === "moderation" ? (
                <ModerationArea
                  cases={cases}
                  selectedId={selectedCaseId}
                  onSelect={setSelectedCaseId}
                  onResolve={resolveCase}
                />
              ) : null}
              {activeArea === "support" ? (
                <SupportArea
                  tickets={tickets}
                  selectedId={selectedTicketId}
                  reply={ticketReply}
                  onSelect={setSelectedTicketId}
                  onReply={setTicketReply}
                  onSend={sendTicketReply}
                  onClose={(id) => {
                    setTickets((current) =>
                      current.map((ticket) =>
                        ticket.id === id ? { ...ticket, state: "Geschlossen" } : ticket,
                      ),
                    );
                    showNotice("Support-Anfrage in der Demo geschlossen");
                  }}
                />
              ) : null}
              {activeArea === "ban" ? (
                <BanArea
                  query={banQuery}
                  category={banCategory}
                  onQuery={setBanQuery}
                  onCategory={setBanCategory}
                  onCopy={(reason) => void copyBanReason(reason)}
                />
              ) : null}
              {activeArea === "news" ? (
                <NewsArea
                  news={news}
                  selectedId={selectedNewsId}
                  formOpen={newsFormOpen}
                  title={newsTitle}
                  text={newsText}
                  onSelect={setSelectedNewsId}
                  onToggleForm={() => setNewsFormOpen((open) => !open)}
                  onTitle={setNewsTitle}
                  onText={setNewsText}
                  onAdd={addNews}
                />
              ) : null}
              {activeArea === "server" ? (
                <ServerArea
                  restarting={simulatedRestart}
                  onRestart={() => {
                    setSimulatedRestart(true);
                    showNotice("Simulation: Der Serverneustart wurde nur dargestellt");
                    window.setTimeout(() => setSimulatedRestart(false), 3000);
                  }}
                />
              ) : null}
              {activeArea === "settings" ? (
                <SettingsArea
                  settings={settings}
                  onChange={(key, value) =>
                    setSettings((current) => ({ ...current, [key]: value }))
                  }
                  onSave={() => showNotice("Einstellungen nur für diese Vorschau übernommen")}
                />
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Overview({
  members,
  tasks,
  openTasks,
  openCases,
  openTickets,
  onlineCount,
  onNavigate,
  onToggleTask,
}: {
  members: StaffMember[];
  tasks: DemoTask[];
  openTasks: number;
  openCases: number;
  openTickets: number;
  onlineCount: number;
  onNavigate: (area: DemoArea) => void;
  onToggleTask: (id: string) => void;
}) {
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-metrics">
        <DemoMetric
          icon={Users}
          label="Teammitglieder"
          value={members.length + 6}
          detail={`${members.length} Beispielprofile · ${onlineCount} online`}
        />
        <DemoMetric
          icon={ListChecks}
          label="Offene Aufgaben"
          value={openTasks}
          detail="2 davon heute fällig"
        />
        <DemoMetric
          icon={ShieldAlert}
          label="Meldungen"
          value={openCases}
          detail="1 neue Meldung"
        />
        <DemoMetric
          icon={MessageSquare}
          label="Support"
          value={openTickets}
          detail="Letzte Anfrage vor 8 Min."
        />
      </div>

      <div className="staff-demo-overview-grid">
        <DemoCard
          title="Aufgaben für heute"
          detail="Was als Nächstes ansteht"
          action={
            <button
              className="staff-demo-text-button"
              type="button"
              onClick={() => onNavigate("tasks")}
            >
              Alle Aufgaben
            </button>
          }
        >
          <ul className="staff-demo-list">
            {tasks.slice(0, 3).map((task) => (
              <li className="staff-demo-task-row" key={task.id}>
                <button
                  className={`staff-demo-check${task.done ? " is-checked" : ""}`}
                  type="button"
                  aria-label={task.done ? "Aufgabe wieder öffnen" : "Aufgabe erledigen"}
                  aria-pressed={task.done}
                  onClick={() => onToggleTask(task.id)}
                >
                  {task.done ? <Check size={14} aria-hidden="true" /> : null}
                </button>
                <span className={task.done ? "is-complete" : ""}>
                  <strong>{task.title}</strong>
                  <small>
                    {task.owner} · {task.due}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </DemoCard>

        <DemoCard
          title="Team heute"
          detail={`${onlineCount} Teammitglieder gerade online`}
          action={
            <button
              className="staff-demo-text-button"
              type="button"
              onClick={() => onNavigate("team")}
            >
              Team öffnen
            </button>
          }
        >
          <ul className="staff-demo-list">
            {members.slice(0, 4).map((person) => (
              <li className="staff-demo-person-row" key={person.id}>
                <span className="staff-demo-avatar">{person.initials}</span>
                <span className="staff-demo-row-main">
                  <strong>{person.name}</strong>
                  <small>{person.role}</small>
                </span>
                <DemoPill
                  kind={
                    person.state === "Online"
                      ? "online"
                      : person.state === "Abwesend"
                        ? "away"
                        : "offline"
                  }
                >
                  {person.state}
                </DemoPill>
              </li>
            ))}
          </ul>
        </DemoCard>

        <DemoCard
          title="Letzte Aktivität"
          detail="Beispielhafte Team-Aktivität"
          action={<Activity size={17} aria-hidden="true" />}
        >
          <ul className="staff-demo-list">
            {RECENT_ACTIVITY.map((item) => (
              <li className="staff-demo-activity-row" key={item.initials}>
                <span className="staff-demo-avatar is-small">{item.initials}</span>
                <span className="staff-demo-row-main">
                  <strong>
                    {item.name} {item.text}
                  </strong>
                  <small>{item.time}</small>
                </span>
              </li>
            ))}
          </ul>
        </DemoCard>

        <DemoCard
          title="Serverstatus"
          detail="Fiktive Live-Ansicht"
          action={
            <button
              className="staff-demo-text-button"
              type="button"
              onClick={() => onNavigate("server")}
            >
              Details
            </button>
          }
        >
          <div className="staff-demo-server-summary">
            <span className="staff-demo-server-state">
              <span className="staff-demo-online-dot" />
              Online
            </span>
            <span>Java 1.21.11</span>
            <span>42 / 100 Spieler</span>
            <span>
              TPS <strong>19,8</strong>
            </span>
          </div>
          <div className="staff-demo-bars" aria-label="Beispielhafte Serverauslastung">
            {[34, 48, 43, 61, 54, 73, 62, 46, 57, 69, 51, 63].map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </DemoCard>
      </div>
    </div>
  );
}

function TeamArea({
  members,
  query,
  role,
  formOpen,
  name,
  roleDraft,
  selectedMember,
  onQuery,
  onRole,
  onToggleForm,
  onName,
  onRoleDraft,
  onAdd,
  onSelect,
}: {
  members: StaffMember[];
  query: string;
  role: string;
  formOpen: boolean;
  name: string;
  roleDraft: string;
  selectedMember?: StaffMember;
  onQuery: (value: string) => void;
  onRole: (value: string) => void;
  onToggleForm: () => void;
  onName: (value: string) => void;
  onRoleDraft: (value: string) => void;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
  onSelect: (id: string) => void;
}) {
  const filtered = members.filter((person) => {
    const matchesQuery = `${person.name} ${person.role} ${person.responsibility}`
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase());
    return matchesQuery && (role === "Alle Rollen" || person.role === role);
  });
  const roles = ["Alle Rollen", ...new Set(members.map((person) => person.role))];

  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-toolbar">
        <label className="staff-demo-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Team durchsuchen"
          />
        </label>
        <select
          className="staff-demo-select"
          value={role}
          onChange={(event) => onRole(event.target.value)}
          aria-label="Rolle filtern"
        >
          {roles.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button className="staff-demo-button is-primary" type="button" onClick={onToggleForm}>
          <Plus size={16} aria-hidden="true" /> Mitglied hinzufügen
        </button>
      </div>

      {formOpen ? (
        <form className="staff-demo-form" onSubmit={onAdd}>
          <label>
            Name
            <input
              className="staff-demo-input"
              value={name}
              onChange={(event) => onName(event.target.value)}
              placeholder="Zum Beispiel Alex Berg"
              required
            />
          </label>
          <label>
            Rolle
            <select
              className="staff-demo-select"
              value={roleDraft}
              onChange={(event) => onRoleDraft(event.target.value)}
            >
              <option>Helper</option>
              <option>Support</option>
              <option>Builder</option>
              <option>Admin</option>
            </select>
          </label>
          <button className="staff-demo-button is-primary" type="submit">
            Nur in Demo hinzufügen
          </button>
        </form>
      ) : null}

      <div className="staff-demo-team-layout">
        <DemoCard title="Teamübersicht" detail={`${filtered.length} angezeigte Mitglieder`}>
          <ul className="staff-demo-list">
            {filtered.map((person) => (
              <li key={person.id}>
                <button
                  className={`staff-demo-person-row staff-demo-person-button${selectedMember?.id === person.id ? " is-selected" : ""}`}
                  type="button"
                  onClick={() => onSelect(person.id)}
                >
                  <span className="staff-demo-avatar">{person.initials}</span>
                  <span className="staff-demo-row-main">
                    <strong>{person.name}</strong>
                    <small>
                      {person.role} · {person.responsibility}
                    </small>
                  </span>
                  <span className="staff-demo-person-meta">
                    <DemoPill
                      kind={
                        person.state === "Online"
                          ? "online"
                          : person.state === "Abwesend"
                            ? "away"
                            : "offline"
                      }
                    >
                      {person.state}
                    </DemoPill>
                    <small>{person.lastSeen}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {filtered.length === 0 ? (
            <p className="staff-demo-empty">Keine passenden Teammitglieder gefunden</p>
          ) : null}
        </DemoCard>
        <DemoCard title={selectedMember?.name ?? "Teamprofil"} detail="Beispielprofil">
          {selectedMember ? (
            <div className="staff-demo-member-detail">
              <span className="staff-demo-avatar is-large">{selectedMember.initials}</span>
              <p>{selectedMember.role}</p>
              <dl>
                <div>
                  <dt>Status</dt>
                  <dd>{selectedMember.state}</dd>
                </div>
                <div>
                  <dt>Zuständig für</dt>
                  <dd>{selectedMember.responsibility}</dd>
                </div>
                <div>
                  <dt>Zuletzt aktiv</dt>
                  <dd>{selectedMember.lastSeen}</dd>
                </div>
              </dl>
            </div>
          ) : null}
        </DemoCard>
      </div>
    </div>
  );
}

function AbsenceArea({
  absences,
  members,
  selectedDay,
  formOpen,
  person,
  from,
  until,
  reason,
  onDay,
  onToggleForm,
  onPerson,
  onFrom,
  onUntil,
  onReason,
  onAdd,
}: {
  absences: DemoAbsence[];
  members: StaffMember[];
  selectedDay: number;
  formOpen: boolean;
  person: string;
  from: string;
  until: string;
  reason: string;
  onDay: (day: number) => void;
  onToggleForm: () => void;
  onPerson: (value: string) => void;
  onFrom: (value: string) => void;
  onUntil: (value: string) => void;
  onReason: (value: string) => void;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const dayAbsences = absences.filter((item) => item.day === selectedDay);
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-toolbar">
        <span className="staff-demo-toolbar-label">Woche vom 28. Dezember</span>
        <button className="staff-demo-button is-primary" type="button" onClick={onToggleForm}>
          <Plus size={16} aria-hidden="true" /> Abwesenheit eintragen
        </button>
      </div>
      <div className="staff-demo-week">
        {WEEK_DAYS.map((day, index) => {
          const count = absences.filter((item) => item.day === index && !item.archived).length;
          return (
            <button
              className={`staff-demo-day${selectedDay === index ? " is-selected" : ""}`}
              type="button"
              key={day.label}
              aria-pressed={selectedDay === index}
              onClick={() => onDay(index)}
            >
              <span>{day.label}</span>
              <strong>{day.date}</strong>
              {count > 0 ? (
                <small>
                  {count} {count === 1 ? "Eintrag" : "Einträge"}
                </small>
              ) : (
                <small>—</small>
              )}
            </button>
          );
        })}
      </div>
      {formOpen ? (
        <form className="staff-demo-form" onSubmit={onAdd}>
          <label>
            Teammitglied
            <select
              className="staff-demo-select"
              value={person}
              onChange={(event) => onPerson(event.target.value)}
            >
              {members.map((member) => (
                <option key={member.id}>{member.name}</option>
              ))}
            </select>
          </label>
          <label>
            Von
            <input
              className="staff-demo-input"
              type="date"
              value={from}
              onChange={(event) => onFrom(event.target.value)}
              required
            />
          </label>
          <label>
            Bis
            <input
              className="staff-demo-input"
              type="date"
              value={until}
              onChange={(event) => onUntil(event.target.value)}
              required
            />
          </label>
          <label className="staff-demo-form-wide">
            Hinweis
            <input
              className="staff-demo-input"
              value={reason}
              onChange={(event) => onReason(event.target.value)}
              placeholder="Optionaler Hinweis"
            />
          </label>
          <button className="staff-demo-button is-primary" type="submit">
            In Demo speichern
          </button>
        </form>
      ) : null}
      <DemoCard
        title={`Einträge am ${WEEK_DAYS[selectedDay]?.label}, ${WEEK_DAYS[selectedDay]?.date}.`}
        detail="Beispielhafte Abwesenheitsliste"
      >
        {dayAbsences.length ? (
          <ul className="staff-demo-list">
            {dayAbsences.map((item) => (
              <li className="staff-demo-person-row" key={item.id}>
                <span className="staff-demo-avatar">{initialsFor(item.person)}</span>
                <span className="staff-demo-row-main">
                  <strong>{item.person}</strong>
                  <small>
                    {item.from} bis {item.until} · {item.reason}
                  </small>
                </span>
                <DemoPill kind={item.archived ? "neutral" : "away"}>
                  {item.archived ? "Archiv" : "Abwesend"}
                </DemoPill>
              </li>
            ))}
          </ul>
        ) : (
          <p className="staff-demo-empty">
            Für diesen Tag gibt es keine Beispiel-Einträge. Wähle einen anderen Tag oder füge eine
            Demo-Abwesenheit hinzu.
          </p>
        )}
      </DemoCard>
      <p className="staff-demo-footnote">
        Einträge und Änderungen bleiben ausschließlich in dieser Vorschau
      </p>
    </div>
  );
}

function TasksArea({
  tasks,
  filter,
  showReminders,
  formOpen,
  title,
  owner,
  members,
  onFilter,
  onToggleForm,
  onTitle,
  onOwner,
  onAdd,
  onToggle,
}: {
  tasks: DemoTask[];
  filter: "Alle" | "Offen" | "Erledigt";
  showReminders: boolean;
  formOpen: boolean;
  title: string;
  owner: string;
  members: StaffMember[];
  onFilter: (filter: "Alle" | "Offen" | "Erledigt") => void;
  onToggleForm: () => void;
  onTitle: (value: string) => void;
  onOwner: (value: string) => void;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
  onToggle: (id: string) => void;
}) {
  const shown = tasks.filter(
    (task) => filter === "Alle" || (filter === "Offen" ? !task.done : task.done),
  );
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-toolbar">
        <div className="staff-demo-filter-row" role="group" aria-label="Aufgaben filtern">
          {(["Alle", "Offen", "Erledigt"] as const).map((item) => (
            <button
              className={`staff-demo-filter${filter === item ? " is-active" : ""}`}
              type="button"
              key={item}
              aria-pressed={filter === item}
              onClick={() => onFilter(item)}
            >
              {item}{" "}
              <span>
                {item === "Alle"
                  ? tasks.length
                  : item === "Offen"
                    ? tasks.filter((task) => !task.done).length
                    : tasks.filter((task) => task.done).length}
              </span>
            </button>
          ))}
        </div>
        <button className="staff-demo-button is-primary" type="button" onClick={onToggleForm}>
          <Plus size={16} aria-hidden="true" /> Aufgabe erstellen
        </button>
      </div>
      {formOpen ? (
        <form className="staff-demo-form" onSubmit={onAdd}>
          <label className="staff-demo-form-wide">
            Aufgabe
            <input
              className="staff-demo-input"
              value={title}
              onChange={(event) => onTitle(event.target.value)}
              placeholder="Was soll erledigt werden?"
              required
            />
          </label>
          <label>
            Zuständig
            <select
              className="staff-demo-select"
              value={owner}
              onChange={(event) => onOwner(event.target.value)}
            >
              {members.map((member) => (
                <option key={member.id}>{member.name}</option>
              ))}
            </select>
          </label>
          <button className="staff-demo-button is-primary" type="submit">
            Demo-Aufgabe anlegen
          </button>
        </form>
      ) : null}
      <DemoCard
        title="Aufgabenliste"
        detail={`${shown.length} ${shown.length === 1 ? "Aufgabe" : "Aufgaben"}`}
      >
        <ul className="staff-demo-list">
          {shown.map((task) => (
            <li className="staff-demo-task-row" key={task.id}>
              <button
                className={`staff-demo-check${task.done ? " is-checked" : ""}`}
                type="button"
                aria-label={task.done ? "Wieder öffnen" : "Als erledigt markieren"}
                aria-pressed={task.done}
                onClick={() => onToggle(task.id)}
              >
                {task.done ? <Check size={14} aria-hidden="true" /> : null}
              </button>
              <span className={task.done ? "is-complete" : ""}>
                <strong>{task.title}</strong>
                <small>
                  {task.owner} · {task.due}
                </small>
              </span>
              <DemoPill
                kind={
                  task.done
                    ? "neutral"
                    : showReminders && task.due === "Heute"
                      ? "warning"
                      : "neutral"
                }
              >
                {task.done
                  ? "Erledigt"
                  : showReminders && task.due === "Heute"
                    ? "Heute fällig"
                    : task.due}
              </DemoPill>
            </li>
          ))}
        </ul>
      </DemoCard>
    </div>
  );
}

function ModerationArea({
  cases,
  selectedId,
  onSelect,
  onResolve,
}: {
  cases: DemoCase[];
  selectedId: string;
  onSelect: (id: string) => void;
  onResolve: (id: string) => void;
}) {
  const selected = cases.find((item) => item.id === selectedId) ?? cases[0];
  return (
    <div className="staff-demo-case-layout">
      <DemoCard
        title="Meldungen"
        detail={`${cases.filter((item) => item.state === "Offen").length} offen`}
      >
        <ul className="staff-demo-list">
          {cases.map((item) => (
            <li key={item.id}>
              <button
                className={`staff-demo-case-row${selected?.id === item.id ? " is-selected" : ""}`}
                type="button"
                onClick={() => onSelect(item.id)}
              >
                <span className="staff-demo-row-main">
                  <strong>{item.player}</strong>
                  <small>
                    {item.category} · {item.time}
                  </small>
                </span>
                <DemoPill kind={item.state === "Offen" ? "warning" : "neutral"}>
                  {item.state}
                </DemoPill>
              </button>
            </li>
          ))}
        </ul>
      </DemoCard>
      {selected ? (
        <DemoCard title="Fall ansehen" detail={`Meldung · ${selected.id.toUpperCase()}`}>
          <div className="staff-demo-detail-body">
            <DemoPill kind="warning">{selected.state}</DemoPill>
            <p className="staff-demo-detail-title">{selected.player}</p>
            <p>{selected.reason}</p>
            <dl>
              <div>
                <dt>Bereich</dt>
                <dd>{selected.category}</dd>
              </div>
              <div>
                <dt>Eingegangen</dt>
                <dd>{selected.time}</dd>
              </div>
              <div>
                <dt>Bearbeiter</dt>
                <dd>Mira Lenz · Demo</dd>
              </div>
            </dl>
            {selected.state === "Offen" ? (
              <button
                className="staff-demo-button is-primary"
                type="button"
                onClick={() => onResolve(selected.id)}
              >
                In Demo abschließen
              </button>
            ) : (
              <p className="staff-demo-footnote">Dieser Beispiel-Fall ist erledigt</p>
            )}
          </div>
        </DemoCard>
      ) : null}
    </div>
  );
}

function SupportArea({
  tickets,
  selectedId,
  reply,
  onSelect,
  onReply,
  onSend,
  onClose,
}: {
  tickets: DemoTicket[];
  selectedId: string;
  reply: string;
  onSelect: (id: string) => void;
  onReply: (value: string) => void;
  onSend: (event: FormEvent<HTMLFormElement>) => void;
  onClose: (id: string) => void;
}) {
  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? tickets[0];
  return (
    <div className="staff-demo-case-layout">
      <DemoCard
        title="Anfragen"
        detail={`${tickets.filter((ticket) => ticket.state !== "Geschlossen").length} offen`}
      >
        <ul className="staff-demo-list">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <button
                className={`staff-demo-ticket-row${selected?.id === ticket.id ? " is-selected" : ""}`}
                type="button"
                onClick={() => onSelect(ticket.id)}
              >
                <strong>{ticket.topic}</strong>
                <small>
                  {ticket.name} · {ticket.time}
                </small>
                <DemoPill
                  kind={
                    ticket.state === "Offen"
                      ? "warning"
                      : ticket.state === "In Bearbeitung"
                        ? "online"
                        : "neutral"
                  }
                >
                  {ticket.state}
                </DemoPill>
              </button>
            </li>
          ))}
        </ul>
      </DemoCard>
      {selected ? (
        <DemoCard title={selected.topic} detail={`${selected.name} · ${selected.time}`}>
          <div className="staff-demo-conversation">
            <div className="staff-demo-message">
              <strong>{selected.name}</strong>
              <p>{selected.message}</p>
            </div>
            {selected.replies.map((message, index) => (
              <div className="staff-demo-message is-staff" key={`${selected.id}-reply-${index}`}>
                <strong>Mira · Team</strong>
                <p>{message}</p>
              </div>
            ))}
            {selected.state !== "Geschlossen" ? (
              <>
                <form className="staff-demo-reply" onSubmit={onSend}>
                  <label className="sr-only" htmlFor="staff-demo-reply">
                    Antwort schreiben
                  </label>
                  <input
                    id="staff-demo-reply"
                    className="staff-demo-input"
                    value={reply}
                    onChange={(event) => onReply(event.target.value)}
                    placeholder="Antwort für die Demo schreiben"
                  />
                  <button
                    className="staff-demo-button is-primary"
                    type="submit"
                    aria-label="Antwort senden"
                  >
                    <Send size={16} aria-hidden="true" />
                  </button>
                </form>
                <button
                  className="staff-demo-text-button"
                  type="button"
                  onClick={() => onClose(selected.id)}
                >
                  Anfrage in Demo schließen
                </button>
              </>
            ) : (
              <p className="staff-demo-footnote">Diese Beispiel-Anfrage ist geschlossen</p>
            )}
          </div>
        </DemoCard>
      ) : null}
    </div>
  );
}

function BanArea({
  query,
  category,
  onQuery,
  onCategory,
  onCopy,
}: {
  query: string;
  category: string;
  onQuery: (value: string) => void;
  onCategory: (value: string) => void;
  onCopy: (reason: string) => void;
}) {
  const categories = ["Alle", ...new Set(BAN_GUIDE.map((item) => item.category))];
  const entries = BAN_GUIDE.filter((item) => {
    const matchesCategory = category === "Alle" || item.category === category;
    const matchesSearch = `${item.title} ${item.summary} ${item.steps}`
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase());
    return matchesCategory && matchesSearch;
  });
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-toolbar">
        <label className="staff-demo-search">
          <Search size={17} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Regel suchen"
          />
        </label>
        <select
          className="staff-demo-select"
          aria-label="Kategorie filtern"
          value={category}
          onChange={(event) => onCategory(event.target.value)}
        >
          {categories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </div>
      <div className="staff-demo-guide-list">
        {entries.map((item) => (
          <details className="staff-demo-guide-entry" key={item.title}>
            <summary>
              <span>
                <strong>{item.title}</strong>
                <small>{item.summary}</small>
              </span>
              <DemoPill>{item.category}</DemoPill>
            </summary>
            <div className="staff-demo-guide-body">
              <p>{item.steps}</p>
              <p>
                <strong>Beispiel-Stufen</strong>
                <br />
                {item.duration}
              </p>
              <button
                className="staff-demo-text-button"
                type="button"
                onClick={() => onCopy(`${item.title}: ${item.summary}`)}
              >
                Begründung kopieren
              </button>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

function NewsArea({
  news,
  selectedId,
  formOpen,
  title,
  text,
  onSelect,
  onToggleForm,
  onTitle,
  onText,
  onAdd,
}: {
  news: DemoNews[];
  selectedId: string;
  formOpen: boolean;
  title: string;
  text: string;
  onSelect: (id: string) => void;
  onToggleForm: () => void;
  onTitle: (value: string) => void;
  onText: (value: string) => void;
  onAdd: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const selected = news.find((item) => item.id === selectedId) ?? news[0];
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-toolbar">
        <span className="staff-demo-toolbar-label">{news.length} Beispielmeldungen</span>
        <button className="staff-demo-button is-primary" type="button" onClick={onToggleForm}>
          <Plus size={16} aria-hidden="true" /> Entwurf erstellen
        </button>
      </div>
      {formOpen ? (
        <form className="staff-demo-form" onSubmit={onAdd}>
          <label className="staff-demo-form-wide">
            Überschrift
            <input
              className="staff-demo-input"
              value={title}
              onChange={(event) => onTitle(event.target.value)}
              placeholder="Titel der Ankündigung"
              required
            />
          </label>
          <label className="staff-demo-form-wide">
            Nachricht
            <textarea
              className="staff-demo-input"
              value={text}
              onChange={(event) => onText(event.target.value)}
              placeholder="Was soll das Team wissen?"
              rows={4}
            />
          </label>
          <button className="staff-demo-button is-primary" type="submit">
            Demo-Entwurf speichern
          </button>
        </form>
      ) : null}
      <div className="staff-demo-case-layout">
        <DemoCard title="Ankündigungen" detail="Vorschau-Inhalte">
          <ul className="staff-demo-list">
            {news.map((item) => (
              <li key={item.id}>
                <button
                  className={`staff-demo-news-row${selected?.id === item.id ? " is-selected" : ""}`}
                  type="button"
                  onClick={() => onSelect(item.id)}
                >
                  <strong>{item.title}</strong>
                  <small>{item.date}</small>
                  <DemoPill
                    kind={
                      item.state === "Veröffentlicht"
                        ? "online"
                        : item.state === "Geplant"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {item.state}
                  </DemoPill>
                </button>
              </li>
            ))}
          </ul>
        </DemoCard>
        {selected ? (
          <DemoCard title="Inhalt" detail={selected.state}>
            <article className="staff-demo-news-preview">
              <h4>{selected.title}</h4>
              <p>{selected.text}</p>
              <span>AlpenSMP · Team-Center</span>
            </article>
          </DemoCard>
        ) : null}
      </div>
    </div>
  );
}

function ServerArea({ restarting, onRestart }: { restarting: boolean; onRestart: () => void }) {
  return (
    <div className="staff-demo-stack">
      <div className="staff-demo-metrics">
        <DemoMetric icon={Server} label="Status" value="Online" detail="Fiktiver Beispielstatus" />
        <DemoMetric icon={Users} label="Spieler" value="42 / 100" detail="Beispielbelegung" />
        <DemoMetric icon={Activity} label="TPS" value="19,8" detail="Letzter Beispielsample" />
        <DemoMetric icon={Clock3} label="Uptime" value="12 Tage" detail="Nur Demo-Wert" />
      </div>
      <DemoCard title="Leistung im Zeitverlauf" detail="Beispielwerte · keine echte Serverabfrage">
        <div className="staff-demo-chart">
          {[
            18, 20, 17, 23, 27, 21, 34, 31, 42, 38, 48, 45, 55, 51, 62, 58, 69, 63, 75, 70, 82, 77,
            89, 84,
          ].map((height, index) => (
            <span key={index} style={{ height: `${height}%` }} />
          ))}
        </div>
        <div className="staff-demo-chart-labels">
          <span>12:00</span>
          <span>16:00</span>
          <span>20:00</span>
          <span>Jetzt</span>
        </div>
      </DemoCard>
      <DemoCard title="Serveraktionen" detail="Sicher simuliert, ohne Verbindung zum echten Server">
        <div className="staff-demo-action-row">
          <div>
            <strong>Neustart</strong>
            <small>Zeigt nur, wie die Aktion im Panel aussieht</small>
          </div>
          <button className="staff-demo-button" type="button" onClick={onRestart}>
            {restarting ? "Simulation läuft …" : "Neustart simulieren"}
          </button>
        </div>
      </DemoCard>
    </div>
  );
}

function SettingsArea({
  settings,
  onChange,
  onSave,
}: {
  settings: DemoSettings;
  onChange: (key: keyof DemoSettings, value: boolean) => void;
  onSave: () => void;
}) {
  return (
    <div className="staff-demo-stack">
      <DemoCard title="Darstellung" detail="Die Auswahl verändert nur diese Beispielansicht">
        <div className="staff-demo-settings-list">
          <SettingSwitch
            label="Kompakte Listen"
            detail="Mehr Zeilen gleichzeitig anzeigen"
            checked={settings.compact}
            onChange={(value) => onChange("compact", value)}
          />
          <SettingSwitch
            label="Benachrichtigungen"
            detail="Hinweise zu neuen Meldungen anzeigen"
            checked={settings.notifications}
            onChange={(value) => onChange("notifications", value)}
          />
          <SettingSwitch
            label="Aufgabenerinnerungen"
            detail="Demo-Erinnerung vor dem Fälligkeitstag"
            checked={settings.reminders}
            onChange={(value) => onChange("reminders", value)}
          />
        </div>
        <button
          className="staff-demo-button is-primary staff-demo-settings-save"
          type="button"
          onClick={onSave}
        >
          Einstellungen übernehmen
        </button>
      </DemoCard>
      <DemoCard title="Vorschau-Konto" detail="Fiktiver Beispielzugang">
        <div className="staff-demo-account-settings">
          <span className="staff-demo-avatar is-large">ML</span>
          <div>
            <strong>Mira Lenz</strong>
            <p>Owner · Beispielrolle</p>
            <small>Keine Verknüpfung zu einem echten Staff-Konto</small>
          </div>
        </div>
      </DemoCard>
    </div>
  );
}

function SettingSwitch({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="staff-demo-setting">
      <span>
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
