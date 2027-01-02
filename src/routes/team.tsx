import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  Archive as ArchiveIcon,
  BookOpen,
  CalendarDays,
  Eye,
  EyeOff,
  FileText,
  Globe,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Newspaper,
  Radio,
  Server,
  Settings as SettingsIcon,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
  Users,
  type LucideIcon,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PageHero, Shell } from "@/components/site/shell";
import { SiteMascot } from "@/components/site/assistant";
import { StaffDesignPreview } from "@/components/site/staff-design-preview";
import { StaffChat } from "@/components/site/staff-chat";
import { StaffWorldTimeConsentGate } from "@/components/site/staff-world-time-consent";
import { StaffOnboarding } from "@/components/site/staff-onboarding";
import { StaffDeviceApprovalPrompt } from "@/components/site/staff-device-approval-prompt";
import { StaffProfileAvatar } from "@/components/site/staff-profile-avatar";
import { PlayerSearch } from "@/components/site/staff-search";
import { useLive } from "@/components/site/staff-live";
import { can, roleLabel, ROLES, asRole, type Role } from "@/lib/alpen/roles";
import { suggestMinecraftPlayers } from "@/lib/alpen/minecraft";
import {
  MAX_STAFF_QUICK_TABS,
  moveStaffLayoutTab,
  normalizeStaffLayout,
  reorderStaffLayoutTab,
  staffLayoutForView,
  type StaffLayout,
} from "@/lib/alpen/staff-layout";
import { staffTabsForRole } from "@/lib/alpen/staff-onboarding";
import {
  countStaffNotifications,
  isStaffNotificationArea,
  mergeStaffSeen,
  normalizeStaffSeen,
  sumStaffNotifications,
  type StaffSeenState,
} from "@/lib/alpen/staff-notifications";
import {
  clearFirebaseAccessToken,
  currentLogin,
  ensureIdToken,
  expireFirebaseLogin,
  firebaseTokenExpiresAt,
  FirebaseMfaChallengeRequired,
  hasCurrentFirebaseLogin,
  requestOwnEmailVerification,
  sendPasswordResetEmail,
  STAFF_AUTH_EXPIRED_EVENT,
} from "@/lib/alpen/fb-auth";
import {
  remainingPasswordResetCooldownSeconds,
  STAFF_PASSWORD_RESET_COOLDOWN_KEY,
  STAFF_PASSWORD_RESET_COOLDOWN_MS,
} from "@/lib/alpen/staff-email-cooldown";
import { securityJson } from "@/lib/alpen/security";
import {
  needsStaffEmailReauthentication,
  requiresPersonalStaffEmail,
} from "@/lib/alpen/staff-account-flow";

const AbsenceBoard = lazy(() => import("@/components/site/staff-extra").then((m) => ({ default: m.AbsenceBoard })));
const BanGuideEditor = lazy(() => import("@/components/site/staff-extra").then((m) => ({ default: m.BanGuideEditor })));
const GuideEditor = lazy(() => import("@/components/site/staff-extra").then((m) => ({ default: m.GuideEditor })));
const PlayerCommandEditor = lazy(() => import("@/components/site/staff-player-commands").then((m) => ({ default: m.PlayerCommandEditor })));
const RulesEditor = lazy(() => import("@/components/site/staff-extra").then((m) => ({ default: m.RulesEditor })));
const TasksBoard = lazy(() => import("@/components/site/staff-extra").then((m) => ({ default: m.TasksBoard })));
const LiveNotices = lazy(() => import("@/components/site/staff-broadcast").then((m) => ({ default: m.LiveNotices })));
const NewsEditor = lazy(() => import("@/components/site/staff-broadcast").then((m) => ({ default: m.NewsEditor })));
const SeasonDesk = lazy(() => import("@/components/site/staff-broadcast").then((m) => ({ default: m.SeasonDesk })));
const StatusDesk = lazy(() => import("@/components/site/staff-broadcast").then((m) => ({ default: m.StatusDesk })));
const StreamDesk = lazy(() => import("@/components/site/staff-broadcast").then((m) => ({ default: m.StreamDesk })));
const Accounts = lazy(() => import("@/components/site/staff-accounts").then((m) => ({ default: m.Accounts })));
const EmailTemplateTestCard = lazy(() => import("@/components/site/staff-accounts").then((m) => ({ default: m.EmailTemplateTestCard })));
const Archive = lazy(() => import("@/components/site/staff-archive").then((m) => ({ default: m.Archive })));
const ChannelsDesk = lazy(() => import("@/components/site/staff-channels").then((m) => ({ default: m.ChannelsDesk })));
const Commands = lazy(() => import("@/components/site/staff-commands").then((m) => ({ default: m.Commands })));
const Community = lazy(() => import("@/components/site/staff-community").then((m) => ({ default: m.Community })));
const HelpDesk = lazy(() => import("@/components/site/staff-help").then((m) => ({ default: m.HelpDesk })));
const Moderation = lazy(() => import("@/components/site/staff-moderation").then((m) => ({ default: m.Moderation })));
const Roster = lazy(() => import("@/components/site/staff-roster").then((m) => ({ default: m.Roster })));
const Settings = lazy(() => import("@/components/site/staff-settings").then((m) => ({ default: m.Settings })));
const Website = lazy(() => import("@/components/site/staff-website").then((m) => ({ default: m.Website })));
import { latestStaffBackup, rememberStaffBackup, downloadStaffBackup, type StaffBackup } from "@/lib/alpen/backup";
import {
  fbGet,
  fbPush,
  fbRemove,
  fbSet,
  fbUpdate,
  formatWhen,
  hasCurrentStaffActivityConsent,
  isStaffProfileAvatar,
  isStaffProfileColor,
  isValidMinecraftUsername,
  shouldArchivePermanentBan,
  loginStaff,
  completeFirstStaffPasswordSetup,
  StaffPersonalEmailRequired,
  StaffDeviceApprovalPending,
  StaffDeviceVerificationRequired,
  StaffActivityConsentRequired,
  executeMinecraftUnban,
  fetchMinecraftPlayersSnapshot,
  minecraftBanKey,
  readSession,
  savePassword,
  verifyMinecraftNamePlayed,
  writeSession,
  type MinecraftBan,
  type MinecraftPlayersSnapshot,
  type ModItem,
  type StaffProfile,
  type StaffSession,
} from "@/lib/alpen/staff";
import { staffMinecraftNameFromConsent } from "@/lib/alpen/staff-consent";
import {
  shouldShowStaffDesignPreview,
  shouldShowStaffLiveDataPreview,
} from "@/lib/alpen/staff-preview";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Staff-Center · AlpenSMP" },
      { name: "description", content: "Interner Bereich für Moderation, Commands, Hilfe und Freigaben." },
    ],
  }),
  component: StaffRoute,
});

function LoadingStatus({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} role="status" aria-live="polite" aria-atomic="true">
      <svg
        className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </span>
  );
}

type Tab =
  | "roster"
  | "moderation"
  | "help"
  | "community"
  | "tasks"
  | "absence"
  | "chat"
  | "commands"
  | "rules"
  | "ban"
  | "guide"
  | "settings"
  | "website"
  | "archive"
  | "users"
  | "news"
  | "status"
  | "stream"
  | "season"
  | "channels"
  | "console";
type TabGroup = "Team" | "Moderation & Support" | "Inhalte & Kommunikation" | "Verwaltung";
type TabArea =
  | "roster"
  | "moderation"
  | "help"
  | "community"
  | "tasks"
  | "absence"
  | "chat"
  | "commandsRead"
  | "rulesRead"
  | "banGuide"
  | "guide"
  | "settings"
  | "website"
  | "archive"
  | "roles"
  | "news"
  | "status"
  | "stream"
  | "season"
  | "channels"
  | "console";

const STAFF_TAB_ICONS: Record<Tab, LucideIcon> = {
  roster: Users,
  moderation: ShieldAlert,
  help: MessageSquare,
  community: Users,
  tasks: ListChecks,
  absence: CalendarDays,
  chat: MessageSquare,
  commands: Terminal,
  rules: FileText,
  ban: FileText,
  guide: BookOpen,
  settings: SettingsIcon,
  website: Globe,
  archive: ArchiveIcon,
  users: Users,
  news: Newspaper,
  status: Activity,
  stream: Radio,
  season: CalendarDays,
  channels: MessageSquare,
  console: Server,
};

const TABS: { id: Tab; label: string; group: TabGroup; area: TabArea }[] = [
  { id: "roster", label: "Team", group: "Team", area: "roster" },
  { id: "absence", label: "Abwesenheit", group: "Team", area: "absence" },
  { id: "tasks", label: "Aufgaben", group: "Team", area: "tasks" },
  { id: "moderation", label: "Moderation", group: "Moderation & Support", area: "moderation" },
  { id: "help", label: "Support-Anfragen", group: "Moderation & Support", area: "help" },
  { id: "community", label: "Community", group: "Moderation & Support", area: "community" },
  { id: "ban", label: "Ban-Leitfaden", group: "Moderation & Support", area: "banGuide" },
  { id: "archive", label: "Archiv", group: "Moderation & Support", area: "archive" },
  { id: "commands", label: "Commands", group: "Inhalte & Kommunikation", area: "commandsRead" },
  { id: "rules", label: "Regeln", group: "Inhalte & Kommunikation", area: "rulesRead" },
  { id: "guide", label: "Guide", group: "Inhalte & Kommunikation", area: "guide" },
  { id: "news", label: "News", group: "Inhalte & Kommunikation", area: "news" },
  { id: "status", label: "Status", group: "Inhalte & Kommunikation", area: "status" },
  { id: "stream", label: "Mein Stream", group: "Inhalte & Kommunikation", area: "stream" },
  { id: "season", label: "Season & Events", group: "Inhalte & Kommunikation", area: "season" },
  { id: "channels", label: "Kanäle", group: "Inhalte & Kommunikation", area: "channels" },
  { id: "settings", label: "Mein Konto", group: "Verwaltung", area: "settings" },
  { id: "website", label: "Website", group: "Verwaltung", area: "website" },
  { id: "users", label: "Accounts", group: "Verwaltung", area: "roles" },
];
const TAB_GROUP_ORDER: TabGroup[] = [
  "Team",
  "Moderation & Support",
  "Inhalte & Kommunikation",
  "Verwaltung",
];

const STAFF_GUIDE_ROLE_KEY = "alpen-staff-guide-role";

function readStaffGuideRole(username: string) {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${STAFF_GUIDE_ROLE_KEY}:${encodeURIComponent(username)}`);
  } catch (error) {
    console.error("[Staff Center] GUIDE-STAFF-001: Einführungsstatus konnte nicht gelesen werden.", error);
    return null;
  }
}

function saveStaffGuideRole(username: string, role: string) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      `${STAFF_GUIDE_ROLE_KEY}:${encodeURIComponent(username)}`,
      role,
    );
    return true;
  } catch (error) {
    console.error("[Staff Center] GUIDE-STAFF-002: Einführungsstatus konnte nicht gespeichert werden.", error);
    return false;
  }
}

const DEFAULT_LAYOUT = normalizeStaffLayout(
  null,
  TABS.map((item) => item.id),
  ["moderation", "roster", "absence"],
);

function clearStaffSetupReturnMarker() {
  const url = new URL(window.location.href);
  try {
    window.sessionStorage.removeItem("alpen-staff-setup-email");
  } catch (storageError) {
    console.warn("[Staff Center] Ersteinrichtungs-E-Mail konnte nicht entfernt werden.", storageError);
  }
  if (url.searchParams.get("staffSetup") !== "verified") return;
  url.searchParams.delete("staffSetup");
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}

function StaffRoute() {
  const [view, setView] = useState<"checking" | "login" | "preview" | "live-preview">("checking");

  useEffect(() => {
    const { hostname, search } = window.location;
    if (shouldShowStaffLiveDataPreview(hostname, search)) {
      setView("live-preview");
      return;
    }
    setView(shouldShowStaffDesignPreview(hostname, search, import.meta.env.DEV) ? "preview" : "login");
  }, []);

  if (view === "preview") return <StaffDesignPreview />;
  if (view === "live-preview") return <StaffPage readOnlyPreview />;
  if (view === "checking") {
    return (
      <Shell>
        <div className="staff-center">
          <PageHero wide kicker="Teamzugang" title="Staff-Center" />
          <div className="staff-center-content shell-staff py-10">
            <LoadingStatus className="mx-auto justify-center text-sm text-muted">
              Teamansicht wird vorbereitet …
            </LoadingStatus>
          </div>
        </div>
      </Shell>
    );
  }
  return <StaffPage />;
}

function StaffPage({ readOnlyPreview = false }: { readOnlyPreview?: boolean }) {
  const [user, setUser] = useState<StaffSession | null>(null);
  const [ready, setReady] = useState(false);
  const [firstPasswordSetupRequested, setFirstPasswordSetupRequested] = useState(false);
  const [setupLoginEmail, setSetupLoginEmail] = useState("");
  const [toast, setToast] = useState("");
  const [liveErrors, setLiveErrors] = useState<Array<{ code: string; message: string }>>([]);
  const [bootstrapError, setBootstrapError] = useState("");
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("staffSetup") !== "verified") return;
    setFirstPasswordSetupRequested(true);
  }, []);

  useEffect(() => {
    const onExpired = () => {
      writeSession(null);
      setUser(null);
      setBootstrapError("");
      setReady(true);
    };
    window.addEventListener(STAFF_AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(STAFF_AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  useEffect(() => {
    if (!user) return;
    let disposed = false;
    let timer: number | undefined;

    const schedule = (delay: number) => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshSession(), delay);
    };
    const refreshSession = async () => {
      try {
        const token = await ensureIdToken();
        if (disposed) return;
        if (!token) {
          expireFirebaseLogin();
          return;
        }
        const expiresAt = firebaseTokenExpiresAt();
        schedule(expiresAt === null ? 0 : Math.max(1000, expiresAt - Date.now() - 60_000));
      } catch (error) {
        if (disposed) return;
        const expiresAt = firebaseTokenExpiresAt();
        if (expiresAt !== null && Date.now() >= expiresAt) {
          expireFirebaseLogin();
          return;
        }
        console.error("[Staff Center] AUTH-STAFF-002: Sitzung konnte nicht erneuert werden.", error);
        schedule(15_000);
      }
    };

    const expiresAt = firebaseTokenExpiresAt();
    schedule(expiresAt === null ? 0 : Math.max(1000, expiresAt - Date.now() - 60_000));
    return () => {
      disposed = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [user?.uid]);

  useEffect(() => {
    const saved = readSession();
    if (!saved) {
      setReady(true);
      return;
    }
    if (requiresPersonalStaffEmail(saved.email, saved.emailVerified === true)) {
      writeSession(null);
      setReady(true);
      return;
    }
    void fbGet<{
      role?: string;
      mustChangePw?: boolean;
      disabled?: boolean;
      activityConsent?: unknown;
      uid?: string;
    }>(`staffUsers/${saved.username}`)
      .then((row) => {
        if (
          !row ||
          row.disabled ||
          !saved.email ||
          (row.uid && row.uid !== saved.uid) ||
          !hasCurrentStaffActivityConsent(row.activityConsent)
        ) {
          writeSession(null);
          setUser(null);
        } else {
          const next = { ...saved, role: row.role || saved.role, mustChangePw: Boolean(row.mustChangePw) };
          writeSession(next);
          setUser(next);
        }
        setReady(true);
      })
      .catch((error: unknown) => {
          if (!currentLogin()) {
            writeSession(null);
            setUser(null);
            setBootstrapError("");
            setReady(true);
            return;
          }
        console.error("[Staff Center] AUTH-STAFF-001: Staff-Zugang konnte nicht verifiziert werden.", error);
        setBootstrapError(`Fehlercode AUTH-STAFF-001: Der Teamzugang konnte nicht verifiziert werden. Bitte Verbindung prüfen und erneut laden.`);
        setUser(null);
        setReady(true);
      });
  }, []);

  useEffect(() => {
    const onLiveError = (event: Event) => {
      const { code, message } = (event as CustomEvent<{ code: string; message: string }>).detail;
      setLiveErrors((current) => current.some((item) => item.code === code) ? current : [...current, { code, message }]);
    };
    const onLiveResolved = (event: Event) => {
      const { code } = (event as CustomEvent<{ code: string }>).detail;
      setLiveErrors((current) => current.filter((item) => item.code !== code));
    };
    window.addEventListener("staff-live:error", onLiveError);
    window.addEventListener("staff-live:resolved", onLiveResolved);
    return () => {
      window.removeEventListener("staff-live:error", onLiveError);
      window.removeEventListener("staff-live:resolved", onLiveResolved);
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const note = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast("");
      toastTimer.current = null;
    }, 6000);
  }, []);

  const updateProfile = useCallback((profile: StaffProfile) => {
    const saved = readSession();
    if (!saved) return;
    const next = { ...saved, ...profile };
    writeSession(next);
    setUser(next);
  }, []);

  const updateRole = useCallback((role: Role) => {
    const saved = readSession();
    if (!saved || saved.role === role) return;
    const next = { ...saved, role };
    writeSession(next);
    setUser(next);
  }, []);

  function logout() {
    const name = user?.username;
    writeSession(null);
    setUser(null);
    if (name && !readOnlyPreview) {
      void fbRemove(`presence/${name}`).catch((error: unknown) => {
        console.error("[Staff Center] PRESENCE-STAFF-001: Präsenz konnte beim Abmelden nicht entfernt werden.", error);
      });
    }
  }

  if (readOnlyPreview && ready && user && !user.mustChangePw) {
    return <StaffDesignPreview user={user} onLogout={logout} />;
  }

  return (
    <Shell>
      <div className="staff-center">
        <PageHero wide kicker="Teamzugang" title="Staff-Center" />
        <SiteMascot home="team" bias="sit" align="end" line="Öffentliche Fragen beantworte ich auf den anderen Seiten." />
        <div className="staff-center-content shell-staff py-10">
          {liveErrors.length ? (
            <div className="mb-5 space-y-2" role="alert" aria-live="assertive">
              {liveErrors.map(({ code, message }) => (
                <p key={code} className="rounded-xl border border-red-500/60 bg-red-950/60 px-4 py-3 text-sm text-red-100">
                  Live-Daten konnten nicht geladen werden. Fehlercode <strong>{code}</strong>: {message}
                </p>
              ))}
            </div>
          ) : null}
          {bootstrapError ? (
            <p role="alert" className="mb-5 rounded-xl border border-red-500/60 bg-red-950/60 px-4 py-3 text-sm text-red-100">
              {bootstrapError}
            </p>
          ) : null}
          {!ready ? <LoadingStatus className="mx-auto justify-center text-sm text-muted">Zugang wird geladen …</LoadingStatus> : null}
          {ready && !user ? (
            firstPasswordSetupRequested ? (
              <FirstPasswordSetup
                onComplete={(email) => {
                  clearStaffSetupReturnMarker();
                  setSetupLoginEmail(email);
                  setFirstPasswordSetupRequested(false);
                }}
                onLogin={(email) => {
                  clearStaffSetupReturnMarker();
                  setSetupLoginEmail(email);
                  setFirstPasswordSetupRequested(false);
                }}
              />
            ) : (
              <Login
                key={setupLoginEmail || "team-login"}
                initialName={setupLoginEmail}
                note={note}
                readOnlyPreview={readOnlyPreview}
                onIn={(next) => {
                  setBootstrapError("");
                  setUser(next);
                }}
              />
            )
          ) : null}
          {user?.mustChangePw ? (
            <ForcePassword user={user} onDone={setUser} note={note} />
          ) : user ? (
            <StaffWorldTimeConsentGate username={user.username} onDecline={logout}>
              <Desk user={user} onLogout={logout} note={note} onProfileChange={updateProfile} onRoleChange={updateRole} />
            </StaffWorldTimeConsentGate>
          ) : null}
          {toast ? <p role="status" className="panel-in fixed bottom-6 left-1/2 z-[80] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-md bg-brand px-4 py-2 text-sm text-fg shadow-lg">{toast}</p> : null}
        </div>
      </div>
    </Shell>
  );
}

function FirstPasswordSetup({
  onComplete,
  onLogin,
}: {
  onComplete: (email: string) => void;
  onLogin: (email: string) => void;
}) {
  const [email, setEmail] = useState(() => {
    try {
      return window.sessionStorage.getItem("alpen-staff-setup-email") || "";
    } catch (storageError) {
      console.warn("[Staff Center] Ersteinrichtungs-E-Mail konnte nicht gelesen werden.", storageError);
      return "";
    }
  });
  const [setupCode, setSetupCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== passwordConfirmation) {
      setError("Die Passwörter stimmen nicht überein.");
      return;
    }
    setBusy(true);
    try {
      const verifiedEmail = await completeFirstStaffPasswordSetup(email, setupCode, password);
      onComplete(verifiedEmail);
    } catch (setupError) {
      setError(setupError instanceof Error ? setupError.message : "Das Passwort konnte nicht eingerichtet werden.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <form className="card card-still panel-in p-6" onSubmit={submit} aria-busy={busy}>
        <p className="kicker">E-Mail bestätigt</p>
        <h2 className="display mt-2 text-2xl">Eigenes Passwort festlegen</h2>
        <p className="mt-3 text-sm text-muted">
          Deine E-Mail wurde bestätigt. Lege jetzt dein persönliches Passwort fest. Wenn du den
          Link im selben Browser-Tab geöffnet hast, brauchst du den Einrichtungscode nicht erneut.
        </p>
        <label className="mt-5 block text-sm">
          Bestätigte persönliche E-Mail-Adresse
          <input
            className="field mt-1"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="mt-3 block text-sm">
          Einrichtungscode (nur falls nötig)
          <input
            className="field mt-1"
            type="password"
            value={setupCode}
            onChange={(event) => setSetupCode(event.target.value)}
            autoComplete="current-password"
          />
          <span className="mt-1 block text-xs text-muted">
            Nur eingeben, wenn du den Bestätigungslink in einem anderen Tab/Browser geöffnet hast
            oder deine Sitzung abgelaufen ist.
          </span>
        </label>
        <label className="mt-3 block text-sm">
          Neues Passwort (mindestens 8 Zeichen)
          <input
            className="field mt-1"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className="mt-3 block text-sm">
          Neues Passwort wiederholen
          <input
            className="field mt-1"
            type="password"
            value={passwordConfirmation}
            onChange={(event) => setPasswordConfirmation(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        {error ? <p className="mt-3 text-sm text-ember" role="alert">{error}</p> : null}
        <button className="btn-brand mt-5 w-full" type="submit" disabled={busy}>
          {busy ? <LoadingStatus className="justify-center">Passwort wird eingerichtet …</LoadingStatus> : "Passwort festlegen"}
        </button>
        <button
          className="btn-ghost mt-3 w-full"
          type="button"
          onClick={() => onLogin(email.trim().toLowerCase())}
          disabled={busy}
        >
          Konto bereits eingerichtet? Zur Anmeldung
        </button>
      </form>
    </div>
  );
}

function Login({
  initialName,
  onIn,
  note,
  readOnlyPreview,
}: {
  initialName?: string;
  onIn: (user: StaffSession) => void;
  note: (text: string) => void;
  readOnlyPreview?: boolean;
}) {
  const [name, setName] = useState(initialName || "");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryCooldownUntil, setRecoveryCooldownUntil] = useState(0);
  const [recoveryClock, setRecoveryClock] = useState(0);
  const [consentRequired, setConsentRequired] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [minecraftName, setMinecraftName] = useState("");
  const [verifiedMinecraftName, setVerifiedMinecraftName] = useState("");
  const [minecraftNameSuggestions, setMinecraftNameSuggestions] = useState<string[]>([]);
  const [minecraftNameSuggestionsOpen, setMinecraftNameSuggestionsOpen] = useState(false);
  const [activeMinecraftNameSuggestion, setActiveMinecraftNameSuggestion] = useState(-1);
  const [loadingMinecraftNameSuggestions, setLoadingMinecraftNameSuggestions] = useState(false);
  const [minecraftNameSuggestionError, setMinecraftNameSuggestionError] = useState("");
  const minecraftNameSuggestionRequest = useRef(0);
  const [minecraftNameCheckMessage, setMinecraftNameCheckMessage] = useState("");
  const [checkingMinecraftName, setCheckingMinecraftName] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [deviceChallenge, setDeviceChallenge] = useState<{
    challengeId: string;
    maskedEmail: string;
    emailSent: boolean;
  } | null>(null);
  const [deviceCode, setDeviceCode] = useState("");
  const [deviceTrustMode, setDeviceTrustMode] = useState<"30d" | "manual">("30d");
  const [deviceApprovalHelp, setDeviceApprovalHelp] = useState(false);
  const [emailSetup, setEmailSetup] = useState<StaffPersonalEmailRequired | null>(null);
  const [emailSetupAddress, setEmailSetupAddress] = useState("");
  const [emailSetupPassword, setEmailSetupPassword] = useState("");
  const [emailSetupMfaCode, setEmailSetupMfaCode] = useState("");
  const [emailSetupBusy, setEmailSetupBusy] = useState(false);
  const [emailSetupFirstPasswordRequired, setEmailSetupFirstPasswordRequired] = useState(false);
  const [emailSetupRequirePassword, setEmailSetupRequirePassword] = useState(false);
  const [emailSetupSentTo, setEmailSetupSentTo] = useState("");
  const [emailSetupAlreadyVerified, setEmailSetupAlreadyVerified] = useState(false);
  const [emailSetupMessage, setEmailSetupMessage] = useState("");
  const [emailSetupError, setEmailSetupError] = useState("");

  useEffect(() => {
    try {
      const savedUntil = Number(window.localStorage.getItem(STAFF_PASSWORD_RESET_COOLDOWN_KEY));
      if (remainingPasswordResetCooldownSeconds(savedUntil, Date.now()) > 0) {
        setRecoveryCooldownUntil(savedUntil);
        setRecoveryClock(Date.now());
      }
    } catch (storageError) {
      console.warn("[Staff Center] Passwort-Reset-Countdown konnte nicht gespeichert werden.", storageError);
    }
  }, []);

  useEffect(() => {
    const [anchor, query = ""] = window.location.hash.slice(1).split("?", 2);
    if (anchor !== "passwort-vergessen") return;
    const prefilledEmail = new URLSearchParams(query).get("email");
    if (prefilledEmail) setRecoveryEmail(prefilledEmail.trim());
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}#${anchor}`,
    );
    window.requestAnimationFrame(() =>
      document.getElementById(anchor)?.scrollIntoView({ block: "start" }),
    );
  }, []);

  useEffect(() => {
    if (!recoveryCooldownUntil) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setRecoveryClock(now);
      if (remainingPasswordResetCooldownSeconds(recoveryCooldownUntil, now) === 0) {
        setRecoveryCooldownUntil(0);
        try {
          window.localStorage.removeItem(STAFF_PASSWORD_RESET_COOLDOWN_KEY);
        } catch (storageError) {
          console.warn("[Staff Center] Abgelaufener Passwort-Reset-Countdown konnte nicht entfernt werden.", storageError);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recoveryCooldownUntil]);

  useEffect(() => {
    const candidate = minecraftName.trim();
    const requestId = ++minecraftNameSuggestionRequest.current;
    setLoadingMinecraftNameSuggestions(false);
    if (!consentRequired || !isValidMinecraftUsername(candidate)) {
      setMinecraftNameSuggestions([]);
      setMinecraftNameSuggestionsOpen(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      if (!active || requestId !== minecraftNameSuggestionRequest.current) return;
      setLoadingMinecraftNameSuggestions(true);
      void verifyMinecraftNamePlayed(candidate)
        .then((result) => {
          if (!active || requestId !== minecraftNameSuggestionRequest.current) return;
          const suggestions = result.verified
            ? result.canonicalName === candidate ? [] : [result.canonicalName]
            : suggestMinecraftPlayers(candidate, result.suggestions, 5);
          setMinecraftNameSuggestions(suggestions);
          setMinecraftNameSuggestionsOpen(suggestions.length > 0);
          setActiveMinecraftNameSuggestion(-1);
          setMinecraftNameSuggestionError("");
        })
        .catch((cause: unknown) => {
          if (!active || requestId !== minecraftNameSuggestionRequest.current) return;
          console.warn("[Staff Center] MINECRAFT-NAME-SUGGESTION-001: Namensvorschläge konnten nicht geladen werden.", cause);
          setMinecraftNameSuggestions([]);
          setMinecraftNameSuggestionsOpen(false);
          setMinecraftNameSuggestionError(
            "Namensvorschläge konnten nicht geladen werden. Du kannst den Namen weiterhin direkt prüfen.",
          );
        })
        .finally(() => {
          if (active && requestId === minecraftNameSuggestionRequest.current) {
            setLoadingMinecraftNameSuggestions(false);
          }
        });
    }, 450);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [consentRequired, minecraftName]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const deviceProof = deviceChallenge
      ? deviceCode.trim()
        ? {
            kind: "code" as const,
            challengeId: deviceChallenge.challengeId,
            code: deviceCode.trim(),
            trustMode: deviceTrustMode,
          }
        : deviceApprovalHelp
          ? {
              kind: "approval" as const,
              challengeId: deviceChallenge.challengeId,
              trustMode: deviceTrustMode,
            }
          : undefined
      : undefined;
    if (deviceChallenge && !deviceProof) {
      setError("Gib den sechsstelligen E-Mail-Code ein oder wähle die Freigabe auf einem gemerkten Gerät.");
      return;
    }
    if (consentRequired && !consentAccepted) {
      setError("Ohne Zustimmung ist kein Zugang zum Staff-Center möglich.");
      return;
    }
    if (consentRequired && !isValidMinecraftUsername(minecraftName.trim())) {
      setError("Bitte gib einen gültigen Minecraft-Namen ein (3–16 Zeichen, Buchstaben, Zahlen oder _).");
      return;
    }
    if (consentRequired && verifiedMinecraftName !== minecraftName.trim()) {
      setError("Bitte prüfe zuerst, ob dieser Minecraft-Name in den Serverdaten nachgewiesen ist.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const session = await loginStaff(
        name,
        password,
        consentRequired
          ? { accepted: true, worldTimeAccepted: true, minecraftName: minecraftName.trim() }
          : undefined,
        mfaCode,
        deviceProof,
      );
      setDeviceChallenge(null);
      setDeviceCode("");
      setDeviceApprovalHelp(false);
      writeSession(session);
      if (!readOnlyPreview) {
        void fbSet(`presence/${session.username}`, {
          username: session.username,
          role: session.role,
          online: true,
          lastSeen: Date.now(),
        }).catch(() => undefined);
      }
      onIn(session);
      if (session.loginWarning) note(session.loginWarning);
    } catch (err) {
      if (err instanceof StaffActivityConsentRequired) {
        setDeviceChallenge(null);
        setDeviceApprovalHelp(false);
        setConsentRequired(true);
        setError("");
      } else if (err instanceof StaffPersonalEmailRequired) {
        setEmailSetup(err);
        setEmailSetupAddress(err.needsPersonalAddress ? "" : err.currentEmail);
        setEmailSetupPassword("");
        setEmailSetupMfaCode("");
        setEmailSetupRequirePassword(false);
        setEmailSetupSentTo("");
        setEmailSetupMessage("");
        setEmailSetupError("");
        setPassword("");
        setMfaCode("");
        setError("");
      } else if (err instanceof FirebaseMfaChallengeRequired) {
        setMfaRequired(true);
        setError("");
      } else if (err instanceof StaffDeviceVerificationRequired) {
        setDeviceChallenge({
          challengeId: err.challengeId,
          maskedEmail: err.maskedEmail,
          emailSent: err.emailSent,
        });
        setDeviceCode("");
        setDeviceApprovalHelp(false);
        setError("");
      } else if (err instanceof StaffDeviceApprovalPending) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Zugang ungültig");
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendPersonalEmailVerification(event: FormEvent) {
    event.preventDefault();
    if (!emailSetup) return;
    setEmailSetupBusy(true);
    setEmailSetupError("");
    let preserveSetupSession = false;
    try {
      const result = await requestOwnEmailVerification(
        emailSetup.currentEmail,
        emailSetupAddress,
        emailSetupPassword,
        emailSetup.uid,
        emailSetupMfaCode,
        true,
      );
      preserveSetupSession = result.firstPasswordSetupRequired;
      if (result.firstPasswordSetupRequired) {
        try {
          window.sessionStorage.setItem("alpen-staff-setup-email", result.email);
        } catch (storageError) {
          console.warn("[Staff Center] Ersteinrichtungs-E-Mail konnte nicht gespeichert werden.", storageError);
        }
      }
      setEmailSetupSentTo(result.email);
      setEmailSetupAlreadyVerified(result.alreadyVerified);
      setEmailSetupFirstPasswordRequired(result.firstPasswordSetupRequired);
      setEmailSetupMessage(
        result.alreadyVerified
          ? "Diese Adresse ist bereits bestätigt. Du kannst dich jetzt damit anmelden."
          : result.firstPasswordSetupRequired
            ? `Bestätigungslink an ${result.email} gesendet. Öffne den Link und lege danach dein persönliches Passwort fest.`
            : `Bestätigungslink an ${result.email} gesendet. Öffne den Link und melde dich danach mit deinem bestehenden Passwort an.`,
      );
      setEmailSetupPassword("");
      setEmailSetupMfaCode("");
    } catch (verificationError) {
      const message =
        verificationError instanceof Error
          ? verificationError.message
          : "Der Bestätigungslink konnte nicht gesendet werden.";
      setEmailSetupRequirePassword(needsStaffEmailReauthentication(message));
      setEmailSetupError(message);
    } finally {
      if (!preserveSetupSession) clearFirebaseAccessToken();
      setEmailSetupBusy(false);
    }
  }

  function returnToEmailLogin() {
    setName(emailSetupSentTo || emailSetupAddress);
    setPassword("");
    setEmailSetup(null);
    setEmailSetupSentTo("");
    setEmailSetupAlreadyVerified(false);
    setEmailSetupMessage("");
    setEmailSetupError("");
    setMfaRequired(false);
    setMfaCode("");
  }

  async function checkMinecraftName(value = minecraftName) {
    const candidate = value.trim();
    minecraftNameSuggestionRequest.current += 1;
    setLoadingMinecraftNameSuggestions(false);
    setMinecraftNameSuggestionsOpen(false);
    setMinecraftNameSuggestionError("");
    setMinecraftNameCheckMessage("");
    setVerifiedMinecraftName("");
    setMinecraftNameSuggestions([]);
    if (!isValidMinecraftUsername(candidate)) {
      setMinecraftNameCheckMessage("Bitte gib einen gültigen Minecraft-Namen ein.");
      return;
    }
    setCheckingMinecraftName(true);
    try {
      const verified = await verifyMinecraftNamePlayed(candidate);
      if (!verified.verified) {
        setMinecraftNameSuggestions(suggestMinecraftPlayers(candidate, verified.suggestions, 5));
        setMinecraftNameSuggestionsOpen(verified.suggestions.length > 0);
        setMinecraftNameCheckMessage(
          verified.suggestions.length
            ? "Dieser Name wurde nicht gefunden. Meintest du vielleicht:"
            : "Dieser Name wurde in den nachweisbaren Serverdaten nicht gefunden.",
        );
        return;
      }
      setMinecraftName(verified.canonicalName);
      if (!verified.indexed) {
        setMinecraftNameCheckMessage(
          `Servernachweis für ${verified.canonicalName} gefunden. Bitte den Owner die Aktivitätsstatistik aktualisieren lassen.`,
        );
        return;
      }
      setVerifiedMinecraftName(verified.canonicalName);
      setMinecraftNameCheckMessage(`Servernachweis bereit: ${verified.canonicalName}`);
    } catch (verificationError) {
      setMinecraftNameCheckMessage(
        verificationError instanceof Error
          ? verificationError.message
          : "Der Minecraft-Name konnte nicht geprüft werden.",
      );
    } finally {
      setCheckingMinecraftName(false);
    }
  }

  function chooseMinecraftNameSuggestion(suggestion: string) {
    setMinecraftName(suggestion);
    setVerifiedMinecraftName("");
    setMinecraftNameSuggestions([]);
    setMinecraftNameSuggestionsOpen(false);
    setActiveMinecraftNameSuggestion(-1);
    setMinecraftNameSuggestionError("");
    setMinecraftNameCheckMessage("");
  }

  async function recover(event: FormEvent) {
    event.preventDefault();
    setRecoveryBusy(true);
    setRecoveryMessage("");
    setRecoveryError("");
    try {
      await sendPasswordResetEmail(recoveryEmail);
      setRecoveryMessage("Falls ein Konto zu dieser Adresse gehört, wurde ein Passwort-Link gesendet.");
      const expiresAt = Date.now() + STAFF_PASSWORD_RESET_COOLDOWN_MS;
      setRecoveryCooldownUntil(expiresAt);
      setRecoveryClock(Date.now());
      try {
        window.localStorage.setItem(STAFF_PASSWORD_RESET_COOLDOWN_KEY, String(expiresAt));
      } catch (storageError) {
        console.warn("[Staff Center] Passwort-Reset-Countdown konnte nicht gespeichert werden.", storageError);
      }
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : "Der Passwort-Link konnte nicht angefordert werden.");
    } finally {
      setRecoveryBusy(false);
    }
  }

  const recoveryCooldownSeconds = remainingPasswordResetCooldownSeconds(
    recoveryCooldownUntil,
    recoveryClock || Date.now(),
  );

  if (emailSetup) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <form className="card card-still panel-in p-6" onSubmit={sendPersonalEmailVerification}>
          <p className="kicker">Zugang schützen</p>
          <h2 className="display mt-2 text-2xl">Persönliche E-Mail bestätigen</h2>
          <p className="mt-3 text-sm text-muted">
            {emailSetup.needsPersonalAddress
              ? "Dein Konto verwendet noch eine interne Team-Adresse. Hinterlege eine persönliche Adresse. Das Staff-Center bleibt bis zur Bestätigung gesperrt."
              : "Deine persönliche Adresse ist noch nicht bestätigt. Bestätige sie oder trage eine andere persönliche Adresse ein. Das Staff-Center bleibt bis dahin gesperrt."}
          </p>
          {emailSetupSentTo ? (
            <div className="mt-5 space-y-3 rounded-xl border border-brand/40 bg-brand/5 p-4">
              <p className="font-semibold" role="status">{emailSetupMessage}</p>
              {emailSetupAlreadyVerified ? null : (
                <ol className="list-inside list-decimal space-y-1 text-sm text-muted">
                  <li>Öffne den Link in deinem Posteingang.</li>
                  <li>
                    {emailSetupFirstPasswordRequired
                      ? "Lege auf der zurückkehrenden Seite dein eigenes Passwort fest."
                      : "Melde dich danach mit deinem bestehenden Passwort an."}
                  </li>
                  {emailSetupFirstPasswordRequired ? (
                    <li>Melde dich anschließend mit deiner bestätigten E-Mail und dem neuen Passwort an.</li>
                  ) : null}
                </ol>
              )}
              {emailSetupError ? <p className="text-sm text-ember" role="alert">{emailSetupError}</p> : null}
              <button className="btn-brand w-full" type="button" onClick={returnToEmailLogin}>
                Zur Anmeldung
              </button>
              {!emailSetupAlreadyVerified ? (
                <button
                  className="btn-ghost w-full"
                  type="button"
                  onClick={() => {
                    setEmailSetupSentTo("");
                    setEmailSetupAlreadyVerified(false);
                  }}
                >
                  Keinen Link erhalten? Erneut senden
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <label className="mt-5 block text-sm">
                Persönliche E-Mail-Adresse
                <input
                  className="field mt-1"
                  type="email"
                  value={emailSetupAddress}
                  onChange={(event) => setEmailSetupAddress(event.target.value)}
                  autoComplete="email"
                  required
                  autoFocus
                />
              </label>
              {hasCurrentFirebaseLogin(emailSetup.uid) && !emailSetupRequirePassword ? (
                <p className="mt-3 rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm text-muted">
                  Deine Anmeldung ist bestätigt. Du musst dein Passwort nicht erneut eingeben.
                </p>
              ) : (
                <label className="mt-3 block text-sm">
                  Aktuelles Konto-Passwort
                  <input
                    className="field mt-1"
                    type="password"
                    value={emailSetupPassword}
                    onChange={(event) => setEmailSetupPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </label>
              )}
              {emailSetup.mfaEnabled && (!hasCurrentFirebaseLogin(emailSetup.uid) || emailSetupRequirePassword) ? (
                <label className="mt-3 block text-sm">
                  Authenticator-Code
                  <input
                    className="field mt-1"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    value={emailSetupMfaCode}
                    onChange={(event) => setEmailSetupMfaCode(event.target.value)}
                    required
                  />
                </label>
              ) : null}
              {emailSetupError ? <p className="mt-3 text-sm text-ember" role="alert">{emailSetupError}</p> : null}
              <button className="btn-brand mt-5 w-full" type="submit" disabled={emailSetupBusy}>
                {emailSetupBusy ? <LoadingStatus className="justify-center">Bestätigungslink wird gesendet …</LoadingStatus> : "Bestätigungslink senden"}
              </button>
            </>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="staff-login mx-auto max-w-md space-y-4">
      <form className="card card-still panel-in p-6" onSubmit={submit} aria-busy={busy}>
        <h2 className="text-xl font-semibold">Anmelden</h2>
        <p className="mt-2 text-sm text-muted">Melde dich mit den Zugangsdaten deines Staff-Kontos an.</p>
        <label className="mt-5 block text-sm">
          E-Mail-Adresse oder Staff-Name
          <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" required />
        </label>
        <label className="mt-3 block text-sm">
          Passwort
          <span className="staff-password-field">
            <input
              id="staff-login-password"
              className="field"
              type={passwordVisible ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="staff-password-toggle"
              aria-label={passwordVisible ? "Passwort verbergen" : "Passwort anzeigen"}
              aria-pressed={passwordVisible}
              aria-controls="staff-login-password"
              onClick={() => setPasswordVisible((visible) => !visible)}
            >
              {passwordVisible
                ? <EyeOff aria-hidden="true" className="size-5" />
                : <Eye aria-hidden="true" className="size-5" />}
            </button>
          </span>
        </label>
        {mfaRequired ? (
          <label className="mt-3 block text-sm">
            Authenticator-Code
            <input className="field mt-1" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} required />
            <span className="mt-1 block text-xs text-muted">Gib den aktuellen sechsstelligen Code aus deiner Authenticator-App ein.</span>
          </label>
        ) : null}
        {deviceChallenge ? (
          <div className="mt-5 space-y-3 rounded-xl border border-brand/40 bg-brand/5 p-4">
            <h3 className="font-semibold">Neues Gerät bestätigen</h3>
            <p className="text-sm text-muted">
              Dieses Gerät ist noch nicht gemerkt. {deviceChallenge.emailSent
                ? `Ein einmaliger Code wurde an ${deviceChallenge.maskedEmail} gesendet.`
                : "Der Code konnte gerade nicht per E-Mail zugestellt werden."}
            </p>
            {!deviceApprovalHelp ? (
              <label className="block text-sm">
                Sechsstelliger E-Mail-Code
                <input
                  className="field mt-1"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={deviceCode}
                  onChange={(event) => setDeviceCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                />
              </label>
            ) : (
              <p className="rounded-lg border border-line p-3 text-sm text-muted" role="status">
                Öffne das Staff-Center auf einem gemerkten Gerät. Unter „Mein Konto“ kann dort
                die Anfrage für dieses neue Gerät bestätigt werden. Kehre danach hierher zurück
                und prüfe die Freigabe.
              </p>
            )}
            <label className="block text-sm">
              Dieses Gerät merken
              <select
                className="field mt-1"
                value={deviceTrustMode}
                onChange={(event) => setDeviceTrustMode(event.target.value === "manual" ? "manual" : "30d")}
              >
                <option value="30d">30 Tage; danach erneut bestätigen</option>
                <option value="manual">Bis ich es in „Mein Konto“ entferne</option>
              </select>
            </label>
            <button
              className="btn-ghost w-full"
              type="button"
              onClick={() => {
                setDeviceApprovalHelp((current) => !current);
                setError("");
              }}
            >
              {deviceApprovalHelp
                ? "Stattdessen E-Mail-Code eingeben"
                : "Keinen Code erhalten oder E-Mail nicht verfügbar?"}
            </button>
          </div>
        ) : null}
        {consentRequired ? (
          <div className="mt-5 space-y-3 rounded-xl border border-brand/40 bg-brand/5 p-4">
            <h3 className="font-semibold">Einwilligung erforderlich</h3>
            <p className="text-sm text-muted">
              Für den Staff-Center-Zugang sind zwei getrennt gespeicherte Freigaben nötig:
              Aktivitätsdaten für die Teamverwaltung und Minecraft-Spielzeit je Welt. Die Details
              kannst du aufklappen.
            </p>
            <label className="block text-sm">
              Minecraft-Name
              <div className="relative mt-1">
                <input
                  id="staff-minecraft-name"
                  className="field"
                  value={minecraftName}
                  onChange={(event) => {
                    setMinecraftName(event.target.value);
                    setVerifiedMinecraftName("");
                    setMinecraftNameSuggestions([]);
                    setMinecraftNameSuggestionsOpen(isValidMinecraftUsername(event.target.value.trim()));
                    setActiveMinecraftNameSuggestion(-1);
                    setMinecraftNameSuggestionError("");
                    setMinecraftNameCheckMessage("");
                  }}
                  onFocus={() => setMinecraftNameSuggestionsOpen(minecraftNameSuggestions.length > 0)}
                  onBlur={() => window.setTimeout(() => setMinecraftNameSuggestionsOpen(false), 100)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setMinecraftNameSuggestionsOpen(false);
                    } else if (event.key === "ArrowDown" && minecraftNameSuggestionsOpen && minecraftNameSuggestions.length) {
                      event.preventDefault();
                      setActiveMinecraftNameSuggestion((current) => (current + 1) % minecraftNameSuggestions.length);
                    } else if (event.key === "ArrowUp" && minecraftNameSuggestionsOpen && minecraftNameSuggestions.length) {
                      event.preventDefault();
                      setActiveMinecraftNameSuggestion((current) =>
                        current <= 0 ? minecraftNameSuggestions.length - 1 : current - 1,
                      );
                    } else if (
                      event.key === "Enter"
                      && minecraftNameSuggestionsOpen
                      && activeMinecraftNameSuggestion >= 0
                    ) {
                      event.preventDefault();
                      const suggestion = minecraftNameSuggestions[activeMinecraftNameSuggestion];
                      if (suggestion) chooseMinecraftNameSuggestion(suggestion);
                    }
                  }}
                  autoComplete="off"
                  maxLength={16}
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={minecraftNameSuggestionsOpen && minecraftNameSuggestions.length > 0}
                  aria-controls="staff-minecraft-name-suggestions"
                  aria-activedescendant={
                    activeMinecraftNameSuggestion >= 0
                      ? `staff-minecraft-name-option-${activeMinecraftNameSuggestion}`
                      : undefined
                  }
                  disabled={checkingMinecraftName}
                  required
                />
                {minecraftNameSuggestionsOpen && minecraftNameSuggestions.length ? (
                  <ul
                    id="staff-minecraft-name-suggestions"
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-line bg-surface p-1 shadow-xl"
                  >
                    {minecraftNameSuggestions.map((suggestion, index) => (
                      <li key={suggestion}>
                        <button
                          id={`staff-minecraft-name-option-${index}`}
                          type="button"
                          role="option"
                          aria-selected={activeMinecraftNameSuggestion === index}
                          className={`w-full rounded px-3 py-2 text-left text-sm ${activeMinecraftNameSuggestion === index ? "bg-brand/15 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"}`}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => chooseMinecraftNameSuggestion(suggestion)}
                        >
                          {suggestion}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </label>
            {loadingMinecraftNameSuggestions ? (
              <p className="mt-2 text-xs text-muted"><LoadingStatus>Suche passende Servernamen …</LoadingStatus></p>
            ) : null}
            {minecraftNameSuggestionError ? (
              <p className="mt-2 text-xs text-amber-200" role="status">{minecraftNameSuggestionError}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <button
                className="btn-ghost"
                type="button"
                onClick={() => void checkMinecraftName()}
                disabled={checkingMinecraftName || !isValidMinecraftUsername(minecraftName.trim())}
              >
                {checkingMinecraftName
                  ? <LoadingStatus>Serverdaten werden geprüft …</LoadingStatus>
                  : "Minecraft-Name prüfen"}
              </button>
              {minecraftNameCheckMessage ? (
                <span
                  className={`text-xs ${verifiedMinecraftName ? "text-emerald-300" : "text-amber-200"}`}
                  role="status"
                >
                  {minecraftNameCheckMessage}
                </span>
              ) : null}
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                checked={consentAccepted}
                onChange={(event) => setConsentAccepted(event.target.checked)}
              />
              <span>
                Ich willige in die Erfassung meiner Staff-Center-Aktivität und meiner Minecraft-
                Spielzeit je Welt für die interne Teamverwaltung ein.
              </span>
            </label>
            <details className="rounded-lg border border-line bg-surface/40">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-sky-300 underline underline-offset-4">
                Details zu Aktivitätsdaten und Weltzeiten
              </summary>
              <div className="space-y-3 px-3 pb-3 text-xs leading-relaxed text-muted">
                <section className="space-y-1">
                  <h4 className="font-semibold text-fg">Aktivitätsdaten</h4>
                  <p>
                    Erfasst werden dein letzter Staff-Center-Aktivitätszeitpunkt, dein Minecraft-Name,
                    aktive und AFK-Spielzeit, öffentliche Nachrichten sowie die Nutzung privater
                    Nachrichten-Befehle. Website-Zeit zählt nur bei sichtbarem Tab und kürzlicher
                    Bedienung. Nachrichteninhalte, Empfänger, einzelne Spielaktionen und Daten anderer
                    Spieler werden nicht gespeichert. Tages- und Stundenwerte bleiben 30 Tage,
                    Wochenwerte bis zu einem Jahr erhalten. Frühere Verbindungswerte ohne getrennte
                    AFK-Zeit werden separat ausgewiesen.
                  </p>
                </section>
                <section className="space-y-1">
                  <h4 className="font-semibold text-fg">Minecraft-Weltzeiten</h4>
                  <p>
                    Dein Minecraft-Name wird etwa alle 10 Sekunden mit deiner aktuellen Welt
                    abgeglichen. Daraus entstehen wöchentliche Spielzeiten je Welt, einschliesslich
                    AFK-Zeit. Die Erfassung ist nicht rückwirkend; Werte werden höchstens 365 Tage
                    gespeichert. Owner sehen Teamwerte, Buildmanager nur ihre eigenen Werte und die
                    ihrer Builder.
                  </p>
                </section>
                <p>
                  Beide Freigaben werden getrennt gespeichert und können in „Mein Konto“ einzeln
                  widerrufen werden. Beim Widerruf endet dein Staff-Center-Zugang; die jeweils
                  betroffenen gespeicherten Werte werden gelöscht.
                </p>
                <a className="text-sky-300 underline underline-offset-4" href="/datenschutz" target="_blank" rel="noopener noreferrer">
                  Datenschutzerklärung öffnen
                </a>
              </div>
            </details>
          </div>
        ) : null}
        {error ? <p className="mt-3 text-sm text-ember">{error}</p> : null}
        <button className="btn-brand mt-5 w-full" type="submit" disabled={busy}>
          {busy ? <LoadingStatus className="justify-center">Anmeldung wird geprüft …</LoadingStatus> : deviceChallenge ? deviceApprovalHelp ? "Freigabe prüfen" : "Code bestätigen" : "Anmelden"}
        </button>
      </form>
      <form id="passwort-vergessen" className="card card-still p-6 scroll-mt-24" onSubmit={recover} aria-busy={recoveryBusy}>
        <h2 className="text-lg font-semibold">Passwort vergessen?</h2>
        <p className="mt-2 text-sm text-muted">Link abgelaufen? Gib hier dieselbe persönliche E-Mail-Adresse ein und fordere einen neuen Passwort-Link an.</p>
        <label className="mt-4 block text-sm">
          E-Mail-Adresse
          <input className="field mt-1" type="email" value={recoveryEmail} onChange={(e) => setRecoveryEmail(e.target.value)} autoComplete="email" required />
        </label>
        {recoveryMessage ? <p className="mt-3 text-sm text-muted" role="status">{recoveryMessage}</p> : null}
        {recoveryError ? <p className="mt-3 text-sm text-ember" role="alert">{recoveryError}</p> : null}
        <button
          className="btn-ghost mt-4 w-full"
          type="submit"
          disabled={recoveryBusy || recoveryCooldownSeconds > 0}
        >
          {recoveryBusy
            ? <LoadingStatus className="justify-center">Passwort-Link wird angefordert …</LoadingStatus>
            : recoveryCooldownSeconds > 0
              ? `Erneut anfordern in ${recoveryCooldownSeconds}s`
              : "Passwort-Link anfordern"}
        </button>
      </form>
    </div>
  );
}

function ForcePassword({ user, onDone, note }: { user: StaffSession; onDone: (user: StaffSession) => void; note: (text: string) => void }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!a) return setError("Passwort fehlt");
    if (a !== b) return setError("Stimmt nicht überein");
    if (a.length < 8) return setError("Das eigene Passwort muss mindestens 8 Zeichen haben.");
    try {
      await savePassword(user.username, a);
    } catch (err) {
      return setError(err instanceof Error ? err.message : "Speichern fehlgeschlagen");
    }
    const next = { ...user, mustChangePw: false };
    writeSession(next);
    onDone(next);
    note("Passwort gespeichert");
  }

  return (
    <form className="card card-still mx-auto max-w-md p-6" onSubmit={save}>
      <h2 className="text-xl font-semibold">Anmeldung hat geklappt</h2>
      <p className="mt-2 text-sm text-muted">Der Einrichtungscode gilt nur bis zu diesem Schritt. Setze jetzt dein eigenes Passwort mit mindestens 8 Zeichen. Erst danach öffnet sich das Staff-Center.</p>
      <input className="field mt-4" type="password" value={a} onChange={(e) => setA(e.target.value)} placeholder="Eigenes Passwort (mindestens 8 Zeichen)" autoComplete="new-password" minLength={8} required />
      <input className="field mt-3" type="password" value={b} onChange={(e) => setB(e.target.value)} placeholder="Eigenes Passwort wiederholen" autoComplete="new-password" minLength={8} required />
      {error ? <p className="mt-3 text-sm text-ember">{error}</p> : null}
      <button className="btn-brand mt-4" type="submit">Speichern</button>
    </form>
  );
}

function Desk({
  user,
  onLogout,
  note,
  onProfileChange,
  onRoleChange,
}: {
  user: StaffSession;
  onLogout: () => void;
  note: (text: string) => void;
  onProfileChange: (profile: StaffProfile) => void;
  onRoleChange: (role: Role) => void;
}) {
  const real = user.role;
  const [view, setView] = useState<Role>(asRole(user.role));
  const shown = (real === "owner" ? view : user.role) as string;
  const previewing = shown !== real;
  const displayedUser = previewing ? { ...user, role: shown } : user;
  const liveStaffRecord = useLive<unknown>(`staffUsers/${user.username}`, true, undefined, 30_000);
  useEffect(() => {
    if (typeof liveStaffRecord.role !== "string") return;
    const latestRole = asRole(liveStaffRecord.role);
    if (latestRole !== user.role) onRoleChange(latestRole);
  }, [liveStaffRecord.role, user.role, onRoleChange]);
  const [guideState, setGuideState] = useState(() => {
    const completedRole = readStaffGuideRole(user.username);
    return {
      completedRole,
      open: completedRole !== user.role,
      previousRole: completedRole && completedRole !== user.role ? completedRole : null,
    };
  });
  const previousRoleRef = useRef(user.role);
  useEffect(() => {
    if (previousRoleRef.current !== user.role) {
      const previousRole = previousRoleRef.current;
      previousRoleRef.current = user.role;
      setGuideState((current) => ({ ...current, open: true, previousRole }));
      return;
    }
    if (guideState.completedRole !== user.role) {
      setGuideState((current) => ({
        ...current,
        open: true,
        previousRole: current.completedRole,
      }));
    }
  }, [guideState.completedRole, user.role]);
  const guideTabs = staffTabsForRole(real, TABS);
  const previousGuideTabs = guideState.previousRole
    ? staffTabsForRole(guideState.previousRole, TABS)
    : [];
  function closeGuide() {
    const saved = saveStaffGuideRole(user.username, user.role);
    setGuideState({
      completedRole: user.role,
      open: false,
      previousRole: null,
    });
    if (!saved) note("Die Einführung wurde geschlossen, konnte aber nicht dauerhaft gespeichert werden. Sie kann beim nächsten Besuch erneut erscheinen.");
  }
  function openGuide() {
    setGuideState((current) => current.open
      ? current
      : { ...current, open: true, previousRole: null });
  }
  useEffect(() => {
    if (user.role === "streamer") return;
    let active = true;
    void Promise.all([
      fbGet<StaffProfile>(`staffDirectory/${user.username}`),
      fbGet<StaffProfile>(`staffChatProfiles/${user.username}`),
      fbGet<{ activityConsent?: unknown }>(`staffUsers/${user.username}`),
    ])
      .then(async ([profile, chatProfile, staffAccount]) => {
        if (!active) return;
        const minecraftName =
          staffMinecraftNameFromConsent(staffAccount?.activityConsent) ?? user.minecraftName;
        const profileColor = isStaffProfileColor(profile?.profileColor)
          ? profile.profileColor
          : "#e1062c";
        if (!chatProfile || chatProfile.minecraftName !== minecraftName) {
          try {
            await fbUpdate(`staffChatProfiles/${user.username}`, {
              displayName: typeof profile?.displayName === "string" ? profile.displayName : null,
              profileColor,
              minecraftName: minecraftName ?? null,
            });
          } catch (error) {
            console.error(
              `[Staff Center] PROFILE-SKIN-001: Minecraft-Name für ${user.username} konnte nicht mit dem Chat-Profil synchronisiert werden.`,
              error,
            );
            note("Der Minecraft-Skin konnte nicht im Chat-Profil gespeichert werden. Firebase-Regeln prüfen.");
          }
        }
        if (!active) return;
        onProfileChange({
          displayName: typeof profile?.displayName === "string" ? profile.displayName : undefined,
          profileColor,
          avatarData: isStaffProfileAvatar(chatProfile?.avatarData) ? chatProfile.avatarData : undefined,
          minecraftName,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("[Staff Center] PROFILE-STAFF-001: Profil konnte nicht geladen werden.", error);
        note("Das Team-Profil konnte gerade nicht geladen werden. Die Anmeldung bleibt aktiv.");
      });
    return () => {
      active = false;
    };
  }, [user.username, user.role, user.minecraftName, onProfileChange, note]);
  const [staffLayout, setStaffLayout] = useState<StaffLayout>(DEFAULT_LAYOUT);
  const [layoutLoading, setLayoutLoading] = useState(true);
  const [layoutSaving, setLayoutSaving] = useState(false);
  const [layoutError, setLayoutError] = useState("");
  const layoutWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const layoutWriteRevision = useRef(0);
  const tabs = staffTabsForRole(shown, TABS);
  const showMoreLayoutSection =
    tabs.length > MAX_STAFF_QUICK_TABS ||
    staffLayout.moreTabs.some((id) => tabs.some((item) => item.id === id));
  const compactLayout = !showMoreLayoutSection;
  const viewLayout = staffLayoutForView(
    staffLayout,
    previewing,
    tabs.map((item) => item.id),
    DEFAULT_LAYOUT.quickTabs,
  );
  const orderedTabs = [...viewLayout.quickTabs, ...viewLayout.moreTabs]
    .map((id) => tabs.find((item) => item.id === id))
    .filter((item): item is (typeof tabs)[number] => Boolean(item));
  const quickTabs = viewLayout.quickTabs
    .map((id) => tabs.find((item) => item.id === id))
    .filter((item): item is (typeof tabs)[number] => Boolean(item));
  const otherTabs = viewLayout.moreTabs
    .map((id) => tabs.find((item) => item.id === id))
    .filter((item): item is (typeof tabs)[number] => Boolean(item));
  const canReadMinecraft = can(shown, "moderationRead") && can(real, "moderationRead");
  const canSyncMinecraft = can(shown, "moderation") && can(real, "moderation");
  const canReadHelp = can(shown, "help") && can(real, "help");
  const canReadAbsences = can(shown, "absence") && can(real, "absence");
  const [minecraftPlayers, setMinecraftPlayers] = useState<string[]>([]);
  const [minecraftBans, setMinecraftBans] = useState<MinecraftBan[]>([]);
  const banRows = useLive<ModItem>("bans", canReadMinecraft);
  const warnRows = useLive<ModItem>("warns", canReadMinecraft);
  const taskRows = useLive<ModItem>("tasks", can(shown, "tasks") && can(real, "tasks"));
  const autoArchiveFailures = useRef(new Map<string, number>());
  useEffect(() => {
    if (!can(real, "moderation")) return;
    const now = Date.now();
    const archiveAutomatically = (path: string, key: string, body: Partial<ModItem>) => {
      const record = `${path}/${key}`;
      if ((autoArchiveFailures.current.get(record) || 0) > now - 60_000) return;
      autoArchiveFailures.current.set(record, now);
      void fbUpdate(record, body).catch((err) => {
        autoArchiveFailures.current.set(record, Date.now());
        note(err instanceof Error ? `Automatische Archivierung fehlgeschlagen: ${err.message}` : "Automatische Archivierung fehlgeschlagen.");
      });
    };
    for (const [key, item] of Object.entries(banRows)) {
      if (!shouldArchivePermanentBan(item, now)) continue;
      archiveAutomatically("bans", key, {
        archived: true,
        archivedBy: "system",
        archivedAt: now,
        archiveReason: "Permanent, automatisch nach 24 Stunden",
        updatedAt: now,
      });
    }
    for (const [key, item] of Object.entries(warnRows)) {
      if (item.archived || !item.endsAt || item.endsAt > now) continue;
      archiveAutomatically("warns", key, {
        archived: true,
        archivedBy: "system",
        archivedAt: now,
        archiveReason: "Warnung abgelaufen",
        updatedAt: now,
      });
    }
  }, [banRows, warnRows, real, note]);
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "moderation";
    const saved = window.sessionStorage.getItem("alpen-team-tab");
    return (saved as Tab) || "moderation";
  });
  const [optimisticSeen, setOptimisticSeen] = useState<StaffSeenState>(() =>
    readSeen(user.username),
  );
  const seenPath = `staffUsers/${encodeURIComponent(user.username)}/teamCenterSeen`;
  const syncedSeen = useLive<number>(seenPath, true, undefined, 5000);
  const seen = mergeStaffSeen(normalizeStaffSeen(syncedSeen), optimisticSeen);
  const [chatOpen, setChatOpen] = useState(false);
  const safeTab = tabs.some((item) => item.id === tab) ? tab : orderedTabs[0]?.id;
  const activeTab = tabs.find((item) => item.id === safeTab);
  const staffMoreRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      const menu = staffMoreRef.current;
      if (!menu?.open || !(event.target instanceof Node) || menu.contains(event.target)) return;
      menu.open = false;
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !staffMoreRef.current?.open) return;
      staffMoreRef.current.open = false;
      staffMoreRef.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);
  const navigateStaffArea = useCallback((tabId: string) => {
    const nextTab = TABS.find((item) => item.id === tabId);
    if (!nextTab || !staffTabsForRole(shown, TABS).some((item) => item.id === tabId)) return;
    if (staffMoreRef.current?.open) staffMoreRef.current.open = false;
    setTab(nextTab.id);
  }, [shown]);
  useEffect(() => {
    let active = true;
    setLayoutLoading(true);
    setLayoutError("");
    layoutWriteQueue.current = Promise.resolve();
    void fbGet<unknown>(`staffUsers/${user.username}/teamCenterLayout`)
      .then((saved) => {
        if (active) {
          setStaffLayout(normalizeStaffLayout(saved, TABS.map((item) => item.id), DEFAULT_LAYOUT.quickTabs));
        }
      })
      .catch((error: unknown) => {
        console.error("[Staff Center] LAYOUT-001: Persönliche Navigation konnte nicht geladen werden.", error);
        if (active) setLayoutError("Fehlercode LAYOUT-001: Deine gespeicherte Navigation konnte nicht geladen werden. Die Standardansicht wird verwendet.");
      })
      .finally(() => {
        if (active) setLayoutLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.username]);

  function saveStaffLayout(next: StaffLayout) {
    setStaffLayout(next);
    setLayoutError("");
    setLayoutSaving(true);
    const revision = ++layoutWriteRevision.current;
    const path = `staffUsers/${user.username}/teamCenterLayout`;
    layoutWriteQueue.current = layoutWriteQueue.current
      .catch(() => undefined)
      .then(() => fbSet(path, next))
      .then(() => {
        if (layoutWriteRevision.current === revision) setLayoutSaving(false);
      })
      .catch((error: unknown) => {
        console.error("[Staff Center] LAYOUT-002: Persönliche Navigation konnte nicht gespeichert werden.", error);
        if (layoutWriteRevision.current === revision) {
          setLayoutSaving(false);
          setLayoutError("Fehlercode LAYOUT-002: Deine Anpassung konnte nicht gespeichert werden. Prüfe Verbindung und Berechtigung.");
        }
      });
  }
  useEffect(() => {
    if (safeTab) window.sessionStorage.setItem("alpen-team-tab", safeTab);
  }, [safeTab]);
  useEffect(() => {
    const y = Number(window.sessionStorage.getItem("alpen-team-scroll") || 0);
    if (!y) return;
    const id = window.requestAnimationFrame(() => window.scrollTo(0, y));
    return () => window.cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    const onScroll = () => window.sessionStorage.setItem("alpen-team-scroll", String(window.scrollY));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const otherGroups = TAB_GROUP_ORDER.filter((group) =>
    otherTabs.some((item) => item.group === group),
  );
  const helpRows = useLive<ModItem>("helpRequests", canReadHelp);
  const absenceRows = useLive<ModItem>("absences", canReadAbsences);
  const canReadCommunity = can(shown, "community") && can(real, "community");
  const communityReviews = useLive<ModItem>("community_reviews", canReadCommunity);
  const communityImages = useLive<ModItem>("community_images", canReadCommunity);
  const notificationCounts = countStaffNotifications({
    seen,
    username: user.username,
    role: shown,
    now: Date.now(),
    bans: banRows,
    warnings: warnRows,
    absences: absenceRows,
    helpRequests: helpRows,
    communityReviews,
    communityImages,
    tasks: taskRows,
  });
  const badges: Partial<Record<Tab, number>> = Object.fromEntries(
    Object.entries(notificationCounts).map(([area, count]) => [
      area,
      safeTab === area ? 0 : count,
    ]),
  ) as Partial<Record<Tab, number>>;
  const otherUnreadCount = sumStaffNotifications(
    otherTabs.map((item) => item.id),
    badges,
  );
  useEffect(() => {
    if (previewing || !safeTab || !isStaffNotificationArea(safeTab)) return;
    const timestamp = Date.now();
    setOptimisticSeen((current) => ({ ...current, [safeTab]: timestamp }));
    try {
      window.localStorage.setItem(
        seenKey(user.username),
        JSON.stringify({ ...readSeen(user.username), [safeTab]: timestamp }),
      );
    } catch (error) {
      console.warn("[Staff Center] Gesehene Bereiche konnten nicht lokal zwischengespeichert werden.", error);
    }
    void fbSet(`${seenPath}/${safeTab}`, timestamp).catch((error: unknown) => {
      console.error("[Staff Center] SEEN-003: Gesehener Bereich konnte nicht gespeichert werden.", error);
      note("Der Gesehen-Status konnte nicht mit deinem Teamkonto synchronisiert werden.");
    });
  }, [previewing, safeTab, seenPath, user.username, note]);

  useEffect(() => {
    const beat = (writing = false) => {
      void fbUpdate(`presence/${user.username}`, {
        username: user.username,
        role: user.role,
        online: true,
        lastSeen: Date.now(),
        ...(writing ? { writingAt: Date.now() } : {}),
      }).catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(() => beat(), 20000);
    let wait = 0;
    const onType = () => {
      window.clearTimeout(wait);
      wait = window.setTimeout(() => beat(true), 400);
    };
    document.addEventListener("input", onType);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(wait);
      document.removeEventListener("input", onType);
    };
  }, [user.username, user.role]);

  useEffect(() => {
    let lastInteractionAt = 0;
    let requestPending = false;
    let failureReported = false;
    const markActive = () => {
      lastInteractionAt = Date.now();
    };
    const heartbeat = async () => {
      if (
        requestPending ||
        document.visibilityState !== "visible" ||
        !lastInteractionAt ||
        Date.now() - lastInteractionAt > 60_000
      ) return;
      requestPending = true;
      try {
        await securityJson<void>("/api/staff-activity/heartbeat", { method: "POST" });
        failureReported = false;
      } catch (error) {
        if (!failureReported) {
          console.error("[Staff Center] Aktivitätsmessung konnte nicht gespeichert werden.", error);
          note("Aktivitätsmessung ist vorübergehend nicht verfügbar.");
          failureReported = true;
        }
      } finally {
        requestPending = false;
      }
    };
    const events = ["pointerdown", "keydown", "input", "touchstart"] as const;
    for (const event of events) document.addEventListener(event, markActive, { passive: true });
    const timer = window.setInterval(() => void heartbeat(), 30_000);
    return () => {
      window.clearInterval(timer);
      for (const event of events) document.removeEventListener(event, markActive);
    };
  }, [note, user.username]);

  const showChat = can(shown, "chat") && can(real, "chat");
  const dockChat = showChat;
  const seeTeamChat = showChat && shown !== "builder" && shown !== "buildmanager";
  const seeBuilderChat = showChat && (shown === "builder" || shown === "buildmanager" || shown === "owner" || shown === "admin" || shown === "helper" || shown === "supporter");

  function layoutItems(list: keyof StaffLayout) {
    const ids = staffLayout[list].filter((id) => tabs.some((item) => item.id === id));
    const destination = list === "quickTabs" ? "moreTabs" : "quickTabs";
    const quickAccessFull = destination === "quickTabs"
      && staffLayout.quickTabs.length >= MAX_STAFF_QUICK_TABS;
    return ids.map((id, index) => {
      const item = tabs.find((candidate) => candidate.id === id);
      if (!item) return null;
      return (
        <li key={id} className="staff-layout-item">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-fg">{item.label}</p>
            <p className="text-xs text-faint">{item.group}</p>
          </div>
          <div className="staff-layout-actions">
            <button type="button" className="staff-layout-action" disabled={layoutLoading || index === 0} aria-label={`${item.label} nach oben`} onClick={() => saveStaffLayout(reorderStaffLayoutTab(staffLayout, list, id, -1))}>↑</button>
            <button type="button" className="staff-layout-action" disabled={layoutLoading || index === ids.length - 1} aria-label={`${item.label} nach unten`} onClick={() => saveStaffLayout(reorderStaffLayoutTab(staffLayout, list, id, 1))}>↓</button>
            <button
              type="button"
              className="staff-layout-move"
              disabled={layoutLoading || quickAccessFull}
              aria-describedby={quickAccessFull ? "staff-layout-quick-hint" : undefined}
              onClick={() => saveStaffLayout(moveStaffLayoutTab(staffLayout, id, destination))}
            >
              {destination === "quickTabs" ? "Anheften" : "Aus Schnellzugriff"}
            </button>
          </div>
        </li>
      );
    });
  }

  return (
    <div>
      <StaffDeviceApprovalPrompt key={user.uid} uid={user.uid} />
      <section className="staff-profile card card-still flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <StaffProfileAvatar
            username={user.username}
            minecraftName={user.minecraftName}
            avatarData={user.avatarData}
            color={user.profileColor || "#e1062c"}
            className="size-12 text-lg"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-fg">{user.displayName?.trim() || user.username}</p>
            <p className="text-xs text-muted">{roleLabel(shown)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <button
            id="staff-guide-reopen"
            type="button"
            aria-controls={guideState.open ? "staff-onboarding" : undefined}
            aria-expanded={guideState.open}
            aria-label="Einführung und Rundgang öffnen"
            title="Einführung und Rundgang"
            className="min-h-10 px-2 text-xs font-semibold text-muted underline underline-offset-4 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            onClick={openGuide}
          >
            Hilfe
          </button>
          {can(shown, "help") ? (
            <button type="button" className="btn-ghost" onClick={() => void askHelp(user, note)}>
              Teamhilfe anfordern
            </button>
          ) : null}
          <button type="button" className="btn-ghost" onClick={onLogout}>
            Abmelden
          </button>
        </div>
      </section>
      {real === "owner" ? (
        <details className="staff-utility-search mt-4">
          <summary>Owner-Werkzeuge</summary>
          <div id="staff-tour-owner-tools-content" className="space-y-3 p-3">
            <div className="flex flex-col gap-3 rounded-md border border-line/70 bg-surface/60 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-fg">Rollen-Vorschau</p>
                <p className="text-xs text-muted">Nur für dich – deine echte Rolle bleibt unverändert. {previewing ? `Interaktive Vorschau als ${roleLabel(shown)}; Aktionen ändern echte Live-Daten.` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={shown === role}
                    className={
                      shown === role
                        ? "btn-brand min-h-9 px-3 py-1 text-xs"
                        : "btn-ghost min-h-9 px-3 py-1 text-xs"
                    }
                    onClick={() => setView(role)}
                  >
                    {roleLabel(role)}
                  </button>
                ))}
              </div>
            </div>
            {shown === "owner" ? (
              <Suspense fallback={null}>
                <EmailTemplateTestCard note={note} />
              </Suspense>
            ) : null}
            {shown === "owner" ? <div inert={previewing}><StaffBackup /></div> : null}
          </div>
        </details>
      ) : null}
      {previewing ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-950/30 px-4 py-3" role="status">
          <div>
            <p className="font-semibold text-amber-100">Interaktive Vorschau: {roleLabel(shown)}</p>
            <p className="text-sm text-amber-100/80">Die sichtbaren Aktionen richten sich nach dieser Rolle, speichern aber echte Änderungen. Deine Anmeldung bleibt Owner.</p>
          </div>
          <button type="button" className="btn-ghost" onClick={() => setView(asRole(real))}>
            Vorschau beenden
          </button>
        </div>
      ) : null}
        {shown === "owner" || shown === "admin" ? (
          <Suspense fallback={null}>
            <LiveNotices note={note} />
          </Suspense>
        ) : null}
      {guideState.open ? (
        <StaffOnboarding
          role={shown}
          previousRole={!previewing && guideState.previousRole ? asRole(guideState.previousRole) : null}
          firstVisit={!previewing && guideState.completedRole === null && guideState.previousRole === null}
          tabs={previewing ? tabs : guideTabs}
          previousTabs={previewing ? [] : previousGuideTabs}
          previewing={previewing}
          currentTab={safeTab || ""}
          hasMoreTabs={otherTabs.length > 0}
          onNavigate={navigateStaffArea}
          onClose={closeGuide}
        />
      ) : null}
      <div className={`staff-layout mt-5 min-w-0${dockChat ? " has-chat" : ""}`}>
        <nav className="staff-nav" aria-label="Team-Bereiche">
          <div id="staff-tour-quick-access" className="staff-primary-nav">
            {quickTabs.map((item) => {
              const count = badges[item.id] || 0;
              const selected = item.id === safeTab;
              const Icon = STAFF_TAB_ICONS[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  className={`staff-nav-button${selected ? " is-active" : ""}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{item.label}</span>
                  {count > 0 ? <span className="staff-nav-badge">{count}</span> : null}
                </button>
              );
            })}
          </div>
          {otherTabs.length ? (
            <details ref={staffMoreRef} className="staff-more">
              <summary id="staff-tour-more" aria-label={otherUnreadCount > 0 ? `${otherUnreadCount} neue Hinweise in weiteren Bereichen` : undefined}>
                <span className="flex items-center gap-2">
                  <MoreHorizontal aria-hidden="true" className="size-4 shrink-0" />
                  <span>Weitere Bereiche</span>
                </span>
                {otherUnreadCount > 0 ? (
                  <span className="staff-nav-badge" aria-hidden="true">{otherUnreadCount}</span>
                ) : null}
              </summary>
              <div id="staff-tour-more-panel" className="staff-more-panel">
                {otherGroups.map((group, index) => (
                  <section id={`staff-tour-more-group-${index}`} key={group} className="staff-more-group">
                    <h2>{group}</h2>
                    <div className="staff-more-items">
                      {otherTabs.filter((item) => item.group === group).map((item) => {
                        const Icon = STAFF_TAB_ICONS[item.id];
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-current={item.id === safeTab ? "page" : undefined}
                            className={`staff-more-button${item.id === safeTab ? " is-active" : ""}`}
                            onClick={(event) => {
                              setTab(item.id);
                              event.currentTarget.closest("details")?.removeAttribute("open");
                            }}
                          >
                            <Icon aria-hidden="true" className="size-4 shrink-0" />
                            <span>{item.label}</span>
                            {(badges[item.id] || 0) > 0 ? <span className="staff-nav-badge">{badges[item.id]}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </details>
          ) : null}
          <details className="staff-customize" inert={layoutLoading || previewing}>
            <summary id="staff-tour-customize">
              <span className="flex items-center gap-2">
                <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
                <span>Ansicht anpassen</span>
              </span>
            </summary>
            <div className="staff-customize-panel">
              <header className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Deine Navigation</h2>
                  <p className="mt-1 text-xs text-muted">
                    {compactLayout
                      ? `Nur für ${user.username}.`
                      : `Nur für ${user.username}. Änderungen werden mit deinem Teamkonto synchronisiert.`}
                  </p>
                </div>
                <p className="text-xs text-faint" role="status" aria-live="polite">
                  {previewing ? "In der Rollen-Vorschau nicht änderbar" : layoutLoading ? "Lade Ansicht…" : layoutSaving ? "Speichere…" : "Gespeichert"}
                </p>
              </header>
              <div className="staff-layout-columns">
                <section>
                  <h3>Schnellzugriff</h3>
                  <p id="staff-layout-quick-hint" className="staff-layout-hint">
                    {compactLayout
                      ? "Alle verfügbaren Bereiche sind direkt sichtbar."
                      : `Maximal ${MAX_STAFF_QUICK_TABS} direkt sichtbare Bereiche; weitere findest du unter „Weitere Bereiche“.`}
                  </p>
                  <ol className="staff-layout-list">{layoutItems("quickTabs")}</ol>
                  {!staffLayout.quickTabs.length ? <p className="staff-layout-empty">Noch keine Bereiche angeheftet.</p> : null}
                </section>
                {showMoreLayoutSection ? (
                  <section>
                    <h3>Weitere Bereiche</h3>
                    <p className="staff-layout-hint">Bleiben immer über „Weitere Bereiche“ erreichbar</p>
                    <ol className="staff-layout-list">{layoutItems("moreTabs")}</ol>
                    {!staffLayout.moreTabs.some((id) => tabs.some((item) => item.id === id)) ? <p className="staff-layout-empty">Alle verfügbaren Bereiche sind im Schnellzugriff.</p> : null}
                  </section>
                ) : null}
              </div>
            </div>
          </details>
          {can(shown, "console") ? (
            previewing ? (
              <span className="staff-console-link" aria-disabled="true">
                <Server aria-hidden="true" className="size-4 shrink-0" />
                <span>Control Center · Vorschau</span>
              </span>
            ) : (
              <a className="staff-console-link" href="https://panel.alpensmp.net/" target="_blank" rel="noopener noreferrer">
                <Server aria-hidden="true" className="size-4 shrink-0" />
                <span>Control Center</span>
              </a>
            )
          ) : null}
        </nav>
        {layoutError ? <p className="mt-2 rounded-lg border border-red-500/60 bg-red-950/50 px-3 py-2 text-sm text-red-100" role="alert">{layoutError}</p> : null}
        <section className="staff-content min-w-0">
          {activeTab ? (
            <header className="mb-4 px-1">
              <div>
                <p className="kicker">{activeTab.group}</p>
                <h2 className="display mt-1 text-2xl text-fg">{activeTab.label}</h2>
              </div>
            </header>
          ) : null}
          {canReadMinecraft ? (
          <MinecraftBanList
            canSync={canSyncMinecraft}
            actor={user.username}
            visible={safeTab === "moderation"}
            onPlayersChange={setMinecraftPlayers}
            onBansChange={setMinecraftBans}
          />
          ) : null}
          <div id={safeTab ? `staff-tour-area-${safeTab}` : undefined} className="panel-in min-w-0 px-1" key={safeTab}>
          <Suspense fallback={<p className="text-sm text-muted">Lade Bereich…</p>}>
            {safeTab === "moderation" ? (
              <>
                <Moderation
                  user={displayedUser}
                  note={note}
                  ban={can(shown, "moderation") && can(real, "moderation")}
                  writeWarnings={
                    (can(shown, "moderation") || can(shown, "warnings")) &&
                    (can(real, "moderation") || can(real, "warnings"))
                  }
                  writeNotes={can(shown, "notes") && can(real, "notes")}
                  players={minecraftPlayers}
                  minecraftBans={minecraftBans}
                  onOpenBanGuide={
                    can(shown, "banGuide") && can(real, "banGuide")
                      ? () => navigateStaffArea("ban")
                      : undefined
                  }
                />
                {shown !== "streamer" ? (
                  <details className="staff-utility-search mt-4">
                    <summary>Spieler-Akte durchsuchen</summary>
                    <PlayerSearch />
                  </details>
                ) : null}
              </>
            ) : null}
            {safeTab === "help" ? (
              <HelpDesk
              user={displayedUser}
                note={note}
                act={can(shown, "helpAct") && can(real, "helpAct")}
                moderate={can(shown, "moderation") && can(real, "moderation")}
              />
            ) : null}
            {safeTab === "commands" ? (
              <div className="space-y-6">
                {can(shown, "commandsRead") ? <PlayerCommandEditor real={real} view={shown} username={user.username} note={note} /> : null}
                {can(shown, "staffCommands") ? <Commands user={displayedUser} view={shown} note={note} /> : null}
              </div>
            ) : null}
            {safeTab === "community" ? <Community user={displayedUser} note={note} /> : null}
            {safeTab === "rules" ? (
              <div className="space-y-4">
                <RulesEditor real={shown} view={shown} note={note} />
                {can(shown, "rulesEdit") && shown === "owner" ? (
                  <RulesEditor real={shown} view={shown} note={note} staff />
                ) : null}
              </div>
            ) : null}
            {safeTab === "ban" ? <BanGuideEditor real={shown} view={shown} note={note} /> : null}
            {safeTab === "tasks" ? (
              <TasksBoard real={shown} view={shown} note={note} username={user.username} />
            ) : null}
            {safeTab === "absence" ? (
              <AbsenceBoard real={shown} view={shown} note={note} username={user.username} />
            ) : null}
            {safeTab === "guide" ? <GuideEditor real={shown} view={shown} note={note} /> : null}
            {safeTab === "roster" ? (
              <Roster owner={shown === "owner"} viewRole={shown} username={user.username} note={note} />
            ) : null}
            {safeTab === "settings" ? (
              <Settings user={displayedUser} note={note} onProfileChange={onProfileChange} onLogout={onLogout} />
            ) : null}
            {safeTab === "news" ? <NewsEditor user={displayedUser} note={note} /> : null}
            {safeTab === "status" ? <StatusDesk user={displayedUser} note={note} /> : null}
            {safeTab === "stream" ? <StreamDesk user={displayedUser} note={note} /> : null}
            {safeTab === "season" ? <SeasonDesk note={note} /> : null}
            {safeTab === "channels" ? <ChannelsDesk note={note} /> : null}
            {safeTab === "website" ? <Website user={displayedUser} note={note} /> : null}
            {safeTab === "archive" ? <Archive user={displayedUser} note={note} /> : null}
            {safeTab === "users" ? <Accounts note={note} actor={displayedUser} /> : null}
          </Suspense>
          </div>
        </section>
        {dockChat ? (
          <div id="staff-chat-sidebar" className="staff-chat-dock sticky top-20 hidden h-[calc(100vh-6rem)] min-w-0 xl:block">
            <StaffChat user={displayedUser} team={seeTeamChat} builder={seeBuilderChat} dock />
          </div>
        ) : null}
      </div>
      {showChat ? (
        <>
          <button
            id="staff-tour-chat-launcher"
            type="button"
            className="btn-brand fixed bottom-24 right-3 z-40 xl:hidden"
            aria-expanded={chatOpen}
            onClick={() => setChatOpen(true)}
          >
            Chat öffnen
          </button>
          {chatOpen ? (
            <div id="staff-chat-overlay" className="fixed inset-0 z-50 bg-black/70 p-3 backdrop-blur-sm xl:hidden">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Team-Chat"
                className="mx-auto flex h-full max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col"
              >
                <button type="button" className="btn-ghost mb-2 self-end" onClick={() => setChatOpen(false)}>
                  Chat schließen
                </button>
                <div className="min-h-0 flex-1">
                  <StaffChat user={displayedUser} team={seeTeamChat} builder={seeBuilderChat} dock />
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function hasBanReason(value: string | null | undefined) {
  const reason = value?.trim() || "";
  return Boolean(reason && reason !== "–" && reason !== "-");
}

function minecraftBanDuration(ban: MinecraftBan) {
  const until = ban.until.trim();
  if (!until || /^(?:forever|never|permanent)$/i.test(until)) return { duration: "Permanent", endsAt: null };
  const endsAt = Date.parse(until);
  return Number.isFinite(endsAt)
    ? { duration: `bis ${formatWhen(endsAt)}`, endsAt }
    : { duration: `Ablauf: ${until}`, endsAt: null };
}

async function syncMinecraftBans(bans: MinecraftBan[]) {
  const rows = await fbGet<Record<string, ModItem>>("bans") || {};
  const records = new Map(
    Object.entries(rows)
      .filter(([, item]) => item.minecraftBanKey)
      .map(([id, item]) => [item.minecraftBanKey as string, [id, item] as const]),
  );
  const activeKeys = new Set(bans.map(minecraftBanKey));
  let imported = 0;
  let updated = 0;
  let archived = 0;

  for (const ban of bans) {
    const key = minecraftBanKey(ban);
    const pendingRecord = Object.entries(rows).find(([, item]) =>
      item.pendingMinecraftSync && item.name?.toLocaleLowerCase() === ban.name.toLocaleLowerCase(),
    );
    const existing = records.get(key) || (pendingRecord ? [pendingRecord[0], pendingRecord[1]] as const : undefined);
    const reason = hasBanReason(ban.reason) ? ban.reason.trim() : "";
    const { duration, endsAt } = minecraftBanDuration(ban);

    if (existing) {
      const [id, item] = existing;
      const patch: Partial<ModItem> = {};
      if (item.pendingMinecraftSync) {
        patch.minecraftBanKey = key;
        patch.pendingMinecraftSync = false;
        if (ban.source) patch.minecraftSource = ban.source;
        if (ban.uuid) patch.minecraftUuid = ban.uuid;
        if (ban.created) patch.minecraftCreated = ban.created;
        if (ban.until) patch.minecraftExpires = ban.until;
      }
      if (item.duration !== duration) patch.duration = duration;
      if (item.endsAt !== endsAt) patch.endsAt = endsAt;
      if (ban.uuid && item.minecraftUuid !== ban.uuid) patch.minecraftUuid = ban.uuid;
      if (ban.created && item.minecraftCreated !== ban.created) patch.minecraftCreated = ban.created;
      if (ban.source && item.minecraftSource !== ban.source) patch.minecraftSource = ban.source;
      if (ban.until && item.minecraftExpires !== ban.until) patch.minecraftExpires = ban.until;
      if (reason && (!hasBanReason(item.reason) || item.reasonSource === "minecraft") && item.reason !== reason) {
        patch.reason = reason;
        patch.reasonSource = "minecraft";
        patch.reasonAddedAt = item.reasonAddedAt || (ban.created && Number.isFinite(Date.parse(ban.created)) ? Date.parse(ban.created) : Date.now());
      } else if (reason && !item.reasonAddedAt) {
        patch.reasonAddedAt = ban.created && Number.isFinite(Date.parse(ban.created)) ? Date.parse(ban.created) : Date.now();
      }
      const reasonAddedAt = item.reasonAddedAt || (ban.created && Number.isFinite(Date.parse(ban.created)) ? Date.parse(ban.created) : Date.now());
      if (!item.archived && hasBanReason(reason) && Date.now() - reasonAddedAt >= 5 * 86_400_000) {
        patch.archived = true;
        patch.archiveReason = "Automatisch archiviert: Bann-Grund seit mindestens 5 Tagen eingetragen";
        patch.archivedBy = "System";
        patch.archivedAt = Date.now();
      }
      if (Object.keys(patch).length) {
        await fbUpdate(`bans/${id}`, patch);
        updated += 1;
      }
      records.set(key, [id, { ...item, ...patch }]);
      continue;
    }

    const body: ModItem = {
      name: ban.name,
      reason: reason || "–",
      duration,
      endsAt,
      minecraftBanKey: key,
      ...(ban.uuid ? { minecraftUuid: ban.uuid } : {}),
      ...(ban.created ? { minecraftCreated: ban.created } : {}),
      ...(ban.source ? { minecraftSource: ban.source } : {}),
      ...(ban.until ? { minecraftExpires: ban.until } : {}),
      ...(reason ? { reasonSource: "minecraft" } : {}),
      ...(reason ? { reasonAddedAt: ban.created && Number.isFinite(Date.parse(ban.created)) ? Date.parse(ban.created) : Date.now() } : {}),
      by: ban.source || "Minecraft",
      ts: ban.created && Number.isFinite(Date.parse(ban.created)) ? Date.parse(ban.created) : Date.now(),
    };
    const safeKey = [...key].map((character) => character.codePointAt(0)?.toString(16) || "0").join("_");
    const id = `minecraft_${safeKey}`;
    if (reason && body.reasonAddedAt && Date.now() - body.reasonAddedAt >= 5 * 86_400_000) {
      body.archived = true;
      body.archivedBy = "System";
      body.archivedAt = Date.now();
      body.archiveReason = "Automatisch archiviert: Bann-Grund seit mindestens 5 Tagen eingetragen";
    }
    await fbSet(`bans/${id}`, body);
    records.set(key, [id, body]);
    imported += 1;
  }

  for (const [id, item] of Object.entries(rows)) {
    if (!item.minecraftBanKey || item.archived || activeKeys.has(item.minecraftBanKey)) continue;
    await fbUpdate(`bans/${id}`, {
      archived: true,
      archivedBy: "Minecraft",
      archivedAt: Date.now(),
      archiveReason: "Nicht mehr in der Minecraft-Bannliste",
    });
    archived += 1;
  }

  return { imported, updated, archived };
}

function MinecraftBanList({
  canSync,
  actor,
  visible,
  onPlayersChange,
  onBansChange,
}: {
  canSync: boolean;
  actor: string;
  visible: boolean;
  onPlayersChange: (players: string[]) => void;
  onBansChange: (bans: MinecraftBan[]) => void;
}) {
  const [snapshot, setSnapshot] = useState<MinecraftPlayersSnapshot | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [unbanError, setUnbanError] = useState("");
  const [unbanMessage, setUnbanMessage] = useState("");
  const [unbanningName, setUnbanningName] = useState<string | null>(null);
  const [syncError, setSyncError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshRef = useRef<() => void>(() => undefined);
  const inFlight = useRef(false);
  const refreshAgain = useRef(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (inFlight.current) {
        refreshAgain.current = true;
        return;
      }
      inFlight.current = true;
      setLoading(true);
      try {
        const next = await fetchMinecraftPlayersSnapshot();
        if (!active) return;
        setSnapshot(next);
        onPlayersChange(next.players);
        onBansChange(next.bans);
        setError("");
        setUpdatedAt(Date.now());
        if (canSync) {
          try {
            const result = await syncMinecraftBans(next.bans);
            if (!active) return;
            setSyncError("");
            setSyncMessage(`Website-Bannliste synchronisiert: ${result.imported} neu, ${result.updated} aktualisiert, ${result.archived} aufgehoben.`);
          } catch (syncFailure) {
            if (!active) return;
            setSyncError(syncFailure instanceof Error ? syncFailure.message : "Minecraft-Banns konnten nicht in die Website-Bannliste übernommen werden.");
          }
        }
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : "Minecraft-Bannliste nicht erreichbar.");
      } finally {
        inFlight.current = false;
        if (active) setLoading(false);
        if (active && refreshAgain.current) {
          refreshAgain.current = false;
          void refresh();
        }
      }
    };
    refreshRef.current = () => void refresh();
    const initial = window.setTimeout(() => void refresh(), 0);
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      window.clearTimeout(initial);
      window.clearInterval(interval);
      refreshRef.current = () => undefined;
    };
  }, [canSync, onPlayersChange, onBansChange]);

  if (!visible) return null;

  const missingReasonCount = snapshot?.bans.filter((ban) => !hasBanReason(ban.reason)).length || 0;
  const filteredBans = snapshot?.bans.filter((ban) => {
    const needle = query.trim().toLocaleLowerCase();
    return !needle || `${ban.name} ${ban.reason} ${ban.source}`.toLocaleLowerCase().includes(needle);
  }) || [];

  async function unbanPlayer(ban: MinecraftBan) {
    if (!canSync || unbanningName) return;
    if (!window.confirm(`Soll ${ban.name} wirklich in Minecraft entbannt werden?`)) return;
    setUnbanningName(ban.name);
    setUnbanError("");
    setUnbanMessage("");
    try {
      await executeMinecraftUnban({ name: ban.name });
      try {
        const rows = await fbGet<Record<string, ModItem>>("bans") || {};
        const existing = Object.entries(rows).find(([, item]) => item.minecraftBanKey === minecraftBanKey(ban));
        if (existing) {
          const unbannedAt = Date.now();
          await fbUpdate(`bans/${existing[0]}`, {
            archived: true,
            archivedBy: actor,
            archivedAt: unbannedAt,
            archiveReason: "In Minecraft entbannt",
            unbannedBy: actor,
            unbannedAt,
            updatedAt: unbannedAt,
          });
        }
      } catch (error) {
        throw new Error(`Minecraft-Entbann ausgeführt, aber der Website-Eintrag konnte nicht aktualisiert werden: ${error instanceof Error ? error.message : "Speichern fehlgeschlagen"}`);
      }
      setUnbanMessage(`${ban.name} wurde in Minecraft entbannt und von ${actor} protokolliert.`);
    } catch (failure) {
      setUnbanError(failure instanceof Error ? failure.message : "Minecraft-Entbannen fehlgeschlagen.");
    } finally {
      refreshRef.current();
      setUnbanningName(null);
    }
  }

  return (
    <section className="card card-still mb-4 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Minecraft-Banns <span className="font-normal text-muted">· {snapshot ? `${snapshot.bans.length} aktiv${missingReasonCount ? ` · ${missingReasonCount} ohne Grund` : ""}` : loading ? "wird geladen" : "nicht verfügbar"}</span></h3>
          <p className="mt-1 text-xs text-muted">Live-Synchronisierung alle 30 Sekunden. „In Minecraft entbannen“ entfernt den Bann nach deiner Bestätigung direkt auf dem Server.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost px-3" aria-expanded={expanded} aria-controls="live-minecraft-ban-list" onClick={() => setExpanded((value) => !value)}>
            {expanded ? "Liste ausblenden" : "Liste anzeigen"}
          </button>
          <button type="button" className="btn-ghost px-3" disabled={loading} onClick={() => refreshRef.current()}>
            {loading ? "Aktualisiere…" : "Aktualisieren"}
          </button>
        </div>
      </div>
      {error ? <p className="mt-3 text-ember" role="alert">{error}{snapshot ? " Die angezeigten Karten stammen vom letzten erfolgreichen Abruf." : ""}</p> : null}
      {unbanError ? <p className="mt-3 text-ember" role="alert">{unbanError}</p> : null}
      {unbanMessage ? <p className="mt-3 text-muted" role="status">{unbanMessage}</p> : null}
      {syncError ? <p className="mt-3 text-ember" role="alert">Website-Synchronisierung fehlgeschlagen: {syncError}</p> : null}
      {canSync && syncMessage && !syncError ? <p className="mt-2 text-xs text-muted" role="status">{syncMessage}</p> : null}
      {updatedAt ? <p className="mt-1 text-xs text-faint">Stand: {formatWhen(updatedAt)}</p> : null}
      {expanded ? (
        <div id="live-minecraft-ban-list" className="mt-3">
          {snapshot?.bans.length ? <input className="field" placeholder="Minecraft-Banns durchsuchen" value={query} onChange={(event) => setQuery(event.target.value)} /> : null}
          {!snapshot && loading && !error ? <p className="mt-3 text-muted">Minecraft-Bannliste wird geladen…</p> : null}
          {snapshot && !snapshot.bans.length ? <p className="mt-3 text-muted">Keine aktiven Minecraft-Banns.</p> : null}
          {snapshot?.bans.length && !filteredBans.length ? <p className="mt-3 text-muted">Keine Banns passen zur Suche.</p> : null}
          {filteredBans.length ? (
            <ul className="mt-3 max-h-80 space-y-2 overflow-auto">
              {filteredBans.map((ban) => {
            const reason = hasBanReason(ban.reason) ? ban.reason.trim() : "";
            const createdAt = ban.created && Number.isFinite(Date.parse(ban.created))
              ? formatWhen(Date.parse(ban.created))
              : ban.created;
            return (
              <li key={minecraftBanKey(ban)} className="rounded-md border border-line bg-bg/50 px-3 py-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{ban.name}</p>
                  <span className="rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-xs font-medium text-ice">{minecraftBanDuration(ban).duration}</span>
                </div>
                <p className={`mt-1 ${reason ? "text-fg" : "text-amber-300"}`}>{reason || "Kein Bann-Grund hinterlegt."}</p>
                <p className="mt-1 text-xs text-muted">
                  {createdAt ? `Gebannt: ${createdAt}` : "Zeitpunkt nicht verfügbar"}
                  {ban.source ? ` · Von: ${ban.source}` : ""}
                </p>
                {canSync ? (
                  <button
                    type="button"
                    className="btn-ghost mt-2 px-3 py-1 text-xs"
                    disabled={unbanningName !== null}
                    onClick={() => void unbanPlayer(ban)}
                  >
                    {unbanningName === ban.name ? "Entbanne…" : "In Minecraft entbannen"}
                  </button>
                ) : null}
              </li>
            );
          })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function seenKey(username: string) {
  return `alpen-seen:${username}`;
}

function readSeen(username: string): StaffSeenState {
  if (typeof window === "undefined") return {};
  try {
    return normalizeStaffSeen(JSON.parse(window.localStorage.getItem(seenKey(username)) || "{}"));
  } catch {
    return {};
  }
}

function StaffBackup() {
  const [snap, setSnap] = useState<StaffBackup | null>(null);
  const [state, setState] = useState("Sicherung wird erstellt…");
  useEffect(() => {
    let stop = false;
    void rememberStaffBackup()
      .then((next) => {
        if (stop) return;
        setSnap(next);
        const time = new Date(next.at).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
        setState(next.failedPaths?.length
          ? `Teilweise gesichert ${time} · ${next.failedPaths.length} Bereiche nicht lesbar`
          : `Gesichert ${time}`);
      })
      .catch((error: unknown) => {
        console.error("[Staff Center] BACKUP-002: Sicherung konnte nicht erstellt werden.", error);
        if (!stop) setState("Sicherung fehlgeschlagen");
      });
    return () => {
      stop = true;
    };
  }, []);
  return (
    <section className="card card-still mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <h2 className="font-semibold">Sicherung</h2>
        <p className="mt-1 text-sm text-muted">Website-Daten werden hier im Browser gespeichert. Für eine Datei auf deinem Gerät lade die JSON-Kopie herunter. Minecraft-Dateien sind nicht enthalten.</p>
      </div>
      <div className="flex items-center gap-2">
        <p className="text-xs text-faint" role="status" aria-live="polite">{state}</p>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            const run = snap ? Promise.resolve(snap) : latestStaffBackup();
            void run.then((row) => {
              if (row) downloadStaffBackup(row);
              else setState("Keine Sicherung gefunden");
            }).catch((error: unknown) => {
              console.error("[Staff Center] BACKUP-003: Datei konnte nicht gespeichert werden.", error);
              setState("Download fehlgeschlagen");
            });
          }}
        >
          JSON herunterladen
        </button>
      </div>
    </section>
  );
}

async function askHelp(user: StaffSession, note: (text: string) => void) {
  const msg = window.prompt("Was brauchst du?");
  if (!msg) return;
  await fbPush("helpRequests", { by: user.username, msg, ts: Date.now(), replies: {}, status: "open" });
  note("Hilfe gesendet");
}
