import { SITE } from "@/lib/alpen/site";
import { asRole } from "@/lib/alpen/roles";
import { staffInactivityThreshold } from "@/lib/alpen/staff-inactivity";
import {
  changeOwnPassword,
  clearFirebaseLogin,
  createFirebaseUser,
  deleteFirebaseUser,
  ensureIdToken,
  FirebaseMfaChallengeRequired,
  currentLogin,
  refreshVerifiedStaffLogin,
  sendPasswordResetEmail,
  signInStaffDeviceToken,
  signInEmail,
  type FirebaseLogin,
} from "@/lib/alpen/fb-auth";
import {
  checkStaffDeviceApproval,
  requestStaffDeviceLogin,
  verifyStaffDeviceLogin,
} from "@/lib/alpen/staff-device-auth";
import { setupStaffEmail } from "@/lib/alpen/staff-email";
import { isMoved, loadPath, relayDetail, SecurityDenied, SecurityDown } from "@/lib/alpen/security";
import {
  isMinecraftPlayersResponse,
  minecraftNameVerificationErrorMessage,
  minecraftBanKey,
  minecraftBans,
  minecraftPlayersSnapshot,
  hasMinecraftBanReason,
  type MinecraftBan,
  type MinecraftPlayersSnapshot,
} from "@/lib/alpen/minecraft";
import { isPermanentBan, shouldArchivePermanentBan } from "./moderation.ts";
import {
  buildPublicTeamRoster,
  isValidPublicTeamId,
  publicTeamMemberFromAccount,
} from "./public-team.ts";
import {
  canCompleteFirstStaffPasswordSetup,
  internalStaffEmail,
  isInternalStaffEmail,
  normalizeStaffEmail,
  normalizeRecoveryEmail,
  requiresPersonalStaffEmail,
  staffAccountLookup,
  temporaryStaffPassword,
} from "./staff-account-flow.ts";
import { captureStaffLoginSideEffect } from "./staff-login-audit.ts";
import {
  hasCurrentStaffActivityConsent,
  isValidMinecraftUsername,
  staffMinecraftNameFromConsent,
  StaffActivityConsentRequired,
  STAFF_ACTIVITY_CONSENT_VERSION,
  STAFF_WORLD_TIME_CONSENT_VERSION,
} from "./staff-consent.ts";

export { hasMinecraftBanReason, minecraftBanKey, minecraftBans, minecraftPlayersSnapshot };
export { isPermanentBan, shouldArchivePermanentBan };
export {
  hasCurrentStaffActivityConsent,
  isValidMinecraftUsername,
  StaffActivityConsentRequired,
  STAFF_ACTIVITY_CONSENT_VERSION,
};
export type { MinecraftBan, MinecraftPlayersSnapshot };

const ROOT = SITE.fb;

export type StaffSession = {
  username: string;
  role: "owner" | "admin" | "helper" | string;
  mustChangePw: boolean;
  email: string;
  emailVerified?: boolean;
  uid: string;
  staffDeviceId?: string;
  mfaEnabled?: boolean;
  displayName?: string;
  profileColor?: StaffProfileColor;
  avatarData?: string;
  minecraftName?: string;
  loginWarning?: string;
};

export class StaffPersonalEmailRequired extends Error {
  constructor(
    readonly currentEmail: string,
    readonly uid: string,
    readonly mfaEnabled: boolean,
    readonly needsPersonalAddress: boolean,
  ) {
    super(
      needsPersonalAddress
        ? "Hinterlege zuerst eine persönliche E-Mail-Adresse."
        : "Bestätige zuerst deine persönliche E-Mail-Adresse.",
    );
    this.name = "StaffPersonalEmailRequired";
  }
}

export class StaffDeviceVerificationRequired extends Error {
  constructor(
    readonly challengeId: string,
    readonly maskedEmail: string,
    readonly emailSent: boolean,
  ) {
    super("Bestätige die Anmeldung auf diesem Gerät.");
    this.name = "StaffDeviceVerificationRequired";
  }
}

export class StaffDeviceApprovalPending extends Error {
  constructor() {
    super("Auf dem gemerkten Gerät wurde noch keine Freigabe erteilt.");
    this.name = "StaffDeviceApprovalPending";
  }
}

type StaffDeviceProof =
  | { kind: "code"; challengeId: string; code: string; trustMode: "30d" | "manual" }
  | { kind: "approval"; challengeId: string; trustMode: "30d" | "manual" };

function staffBrowserDevice() {
  if (typeof window === "undefined") throw new Error("Die Geräteprüfung ist nur im Browser verfügbar.");
  const key = "alpen-staff-device-id";
  let deviceId: string | null = null;
  try {
    deviceId = window.localStorage.getItem(key);
    if (!deviceId) {
      const bytes = window.crypto.getRandomValues(new Uint8Array(24));
      deviceId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      window.localStorage.setItem(key, deviceId);
    }
  } catch {
    throw new Error("Dieser Browser kann das Gerät nicht sicher merken. Bitte aktiviere den lokalen Speicher.");
  }
  const userAgent = window.navigator.userAgent;
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Browser";
  const platform = window.navigator.platform || "Gerät";
  return { deviceId, deviceLabel: `${browser} · ${platform}` };
}

export const STAFF_PROFILE_COLORS = [
  { value: "#e1062c", label: "Rot" },
  { value: "#f97316", label: "Orange" },
  { value: "#eab308", label: "Gelb" },
  { value: "#22c55e", label: "Grün" },
  { value: "#06b6d4", label: "Türkis" },
  { value: "#3b82f6", label: "Blau" },
  { value: "#0ea5e9", label: "Himmelblau" },
  { value: "#14b8a6", label: "Mint" },
  { value: "#6366f1", label: "Indigo" },
  { value: "#a3e635", label: "Limette" },
  { value: "#8b5cf6", label: "Violett" },
  { value: "#ec4899", label: "Pink" },
] as const;

export type StaffProfileColor = (typeof STAFF_PROFILE_COLORS)[number]["value"];
export type StaffProfile = {
  displayName?: string;
  profileColor?: StaffProfileColor;
  avatarData?: string;
  minecraftName?: string;
};

export function isStaffProfileColor(value: unknown): value is StaffProfileColor {
  return STAFF_PROFILE_COLORS.some((color) => color.value === value);
}

export function isStaffProfileAvatar(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 40_000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function validDisplayName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 32;
}

export type ModItem = {
  name?: string;
  reason?: string;
  duration?: string;
  endsAt?: number | null;
  minecraftBanKey?: string;
  minecraftUuid?: string;
  minecraftCreated?: string;
  minecraftSource?: string;
  minecraftExpires?: string;
  pendingMinecraftSync?: boolean;
  reasonSource?: "minecraft" | "staff";
  reasonAddedAt?: number;
  reasonAddedBy?: string;
  by?: string;
  unbannedBy?: string;
  unbannedAt?: number;
  ts?: number;
  text?: string;
  archived?: boolean;
  archiveReason?: string;
  archivedBy?: string;
  archivedAt?: number;
  msg?: string;
  replies?: Record<string, { by?: string; text?: string; ts?: number }>;
  ticketCode?: string;
  topic?: string;
  category?: string;
  status?: string;
  updatedAt?: number;
  proof?: string;
  pending?: boolean;
  confirmedBy?: string;
  confirmedAt?: number;
  doneBy?: string;
};

export type CommandItem = {
  name?: string;
  desc?: string;
  category?: string;
  by?: string;
  ts?: number;
  roles?: Partial<Record<"admin" | "helper" | "supporter", boolean>>;
};

export type CommunityItem = {
  name?: string;
  text?: string;
  caption?: string;
  rating?: number;
  status?: string;
  ts?: number;
  updatedAt?: number;
  imageUrl?: string;
  submissionAcknowledged?: boolean;
  publicationConsent?: boolean;
  publicationConsentAt?: number | null;
  imageRightsConfirmed?: boolean;
};

type MapOf<T> = Record<string, T>;
export type FirebaseQuery = { orderBy: string; equalTo: string };

async function request(path: string, method: string, body?: unknown, query?: FirebaseQuery) {
  if (method === "GET" && isMoved(path)) return loadPath(path);
  if (method !== "GET" && isMoved(path)) {
    const moved = await relayDetail(path, method, body);
    if (moved.ok) return moved.data;
    if (moved.status === 401 || moved.status === 403)
      throw new SecurityDenied("keine Berechtigung");
    if (moved.status === 0 || moved.status >= 500)
      throw new SecurityDown(moved.error || "nicht erreichbar");
    throw new Error(moved.error || "Speichern abgelehnt");
  }
  return firebaseRaw(path, method, body, query);
}

async function firebaseRaw(path: string, method: string, body?: unknown, query?: FirebaseQuery) {
  const token = await ensureIdToken();
  const url = new URL(`${ROOT}/${path}.json`);
  if (token) url.searchParams.set("auth", token);
  if (query) {
    url.searchParams.set("orderBy", JSON.stringify(query.orderBy));
    url.searchParams.set("equalTo", JSON.stringify(query.equalTo));
  }
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    if (!token)
      throw new Error("Bitte neu anmelden. Die Sitzung ist abgelaufen.");
    if (res.status === 401 || res.status === 403) {
      const requiresStaffAccessChecks = ["staffDirectory", "presence"].some(
        (root) => path === root || path.startsWith(`${root}/`),
      );
      if (requiresStaffAccessChecks) {
        throw new Error(
          `Firebase blockt ${method} ${path}. Diese Daten erfordern ein aktives Staff-Konto, eine verifizierte persönliche E-Mail, die aktuelle Aktivitäts-Einwilligung und ein gültiges freigegebenes Gerät. Bitte melde dich auf einem freigegebenen Gerät neu an; falls der Fehler bleibt, Staff-Zuordnung und veröffentlichte Firebase-Regeln prüfen lassen.`,
        );
      }
      throw new Error(
        `Firebase blockt ${method} ${path}. Bitte prüfe die Regeln und die Rollenberechtigung dieses Staff-Kontos.`,
      );
    }
    throw new Error("Speichern fehlgeschlagen");
  }
  if (res.status === 204) return null;
  return res.json();
}

export function fbGet<T>(path: string, query?: FirebaseQuery): Promise<T | null> {
  return request(path, "GET", undefined, query) as Promise<T | null>;
}

export async function fbUpdate(path: string, body: unknown) {
  if (!isMoved(path) || !body || typeof body !== "object" || Array.isArray(body)) {
    return request(path, "PATCH", body);
  }
  const patch = body as Record<string, unknown>;
  try {
    return await request(path, "PATCH", body);
  } catch (patchError) {
    const current = await fbGet<Record<string, unknown>>(path).catch(() => null);
    const keys =
      current && typeof current === "object" && !Array.isArray(current) ? Object.keys(current) : [];
    const nested = keys.filter(
      (key) => current && typeof current[key] === "object" && current[key],
    ).length;
    const oneRecord =
      current &&
      !Array.isArray(current) &&
      nested < 4 &&
      ("name" in current ||
        "text" in current ||
        "msg" in current ||
        "reason" in current ||
        "status" in current ||
        "archived" in current ||
        "cmd" in current);
    if (!oneRecord || !current) throw patchError;
    return request(path, "PUT", { ...current, ...patch });
  }
}

export function fbSet(path: string, body: unknown) {
  return request(path, "PUT", body);
}

export function fbPush(path: string, body: unknown) {
  return request(path, "POST", body) as Promise<{ name?: string } | null>;
}

export function fbRemove(path: string) {
  return request(path, "DELETE");
}

export async function fetchMinecraftPlayersSnapshot(): Promise<MinecraftPlayersSnapshot> {
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte neu anmelden. Die Sitzung ist abgelaufen.");
  let res: Response;
  try {
    res = await fetch(`${SITE.securityApi}/api/minecraft/players`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new Error("Bannliste nicht erreichbar.");
  }
  if (res.status === 401 || res.status === 403)
    throw new Error("Keine Berechtigung für die Minecraft-Bannliste.");
  if (!res.ok) throw new Error("Bannliste nicht erreichbar.");
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error("Minecraft-Abgleich lieferte ungültige Daten.");
  }
  if (!isMinecraftPlayersResponse(data)) {
    throw new Error("Minecraft-Abgleich lieferte ungültige Daten.");
  }
  return minecraftPlayersSnapshot(data);
}

export async function fetchMinecraftBans() {
  return (await fetchMinecraftPlayersSnapshot()).bans;
}

export async function executeMinecraftBan(input: {
  name: string;
  duration: string;
  reason: string;
}) {
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte melde dich erneut im Staff-Center an.");

  let response: Response;
  try {
    response = await fetch(`${SITE.panelControlApi}/api/minecraft/ban`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch {
    throw new Error(
      "Das Control Center ist momentan nicht erreichbar. Es wurde kein Bann ausgeführt.",
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "Das Control Center lieferte eine ungültige Antwort. Bitte prüfe den Bann im Spiel.",
    );
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(
      "Das Control Center lieferte eine ungültige Antwort. Bitte prüfe den Bann im Spiel.",
    );
  }
  const row = data as Record<string, unknown>;
  if (!response.ok || row.ok !== true) {
    throw new Error(
      typeof row.error === "string" ? row.error : "Der Minecraft-Bann ist fehlgeschlagen.",
    );
  }
  if (typeof row.command !== "string" || (row.action !== "ban" && row.action !== "tempban")) {
    throw new Error(
      "Das Control Center bestätigte den Bann nicht eindeutig. Bitte prüfe den Bann im Spiel.",
    );
  }
  return { action: row.action, command: row.command };
}

export async function executeMinecraftUnban(input: { name: string }) {
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte melde dich erneut im Staff-Center an.");

  let response: Response;
  try {
    response = await fetch(`${SITE.panelControlApi}/api/minecraft/unban`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
    });
  } catch {
    throw new Error(
      "Das Control Center ist momentan nicht erreichbar. Bitte prüfe den Bannstatus in Minecraft, bevor du es erneut versuchst.",
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "Das Control Center lieferte eine ungültige Antwort. Bitte prüfe den Bann im Spiel.",
    );
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(
      "Das Control Center lieferte eine ungültige Antwort. Bitte prüfe den Bann im Spiel.",
    );
  }
  const row = data as Record<string, unknown>;
  if (!response.ok || row.ok !== true) {
    throw new Error(
      typeof row.error === "string" ? row.error : "Der Minecraft-Entbann ist fehlgeschlagen.",
    );
  }
  if (typeof row.command !== "string" || row.action !== "pardon") {
    throw new Error(
      "Das Control Center bestätigte den Entbann nicht eindeutig. Bitte prüfe den Bann im Spiel.",
    );
  }
  return { action: row.action, command: row.command };
}

export function entries<T>(value: MapOf<T> | null | undefined): [string, T][] {
  return Object.entries(value ?? {}).reverse();
}

export function parseDuration(str: string): number | null {
  if (!str || /permanent|perm|∞/i.test(str)) return null;
  const s = str.toLowerCase().trim();
  let ms = 0;
  const d = s.match(/(\d+)\s*(tage?|days?|d)/);
  if (d) ms += parseInt(d[1], 10) * 864e5;
  const h = s.match(/(\d+)\s*(stunden?|hours?|h)/);
  if (h) ms += parseInt(h[1], 10) * 36e5;
  const m = s.match(/(\d+)\s*(minuten?|mins?|m)/);
  if (m) ms += parseInt(m[1], 10) * 6e4;
  const sec = s.match(/(\d+)\s*(sekunden?|secs?|s)/);
  if (sec) ms += parseInt(sec[1], 10) * 1e3;
  if (!ms) {
    const n = parseInt(s, 10);
    if (!Number.isNaN(n)) ms = n * 6e4;
  }
  return ms > 0 ? Date.now() + ms : null;
}

export function permLeft(ts?: number) {
  if (!ts) return "Archiviert in 24h";
  const left = ts + 86_400_000 - Date.now();
  if (left <= 0) return "wird archiviert";
  const h = Math.floor(left / 36e5);
  const m = Math.floor((left % 36e5) / 6e4);
  return `Archiviert in ${h}h ${m}min`;
}

export function formatRemaining(endsAt?: number | null) {
  if (!endsAt) return "Permanent";
  const diff = endsAt - Date.now();
  if (diff <= 0) return "abgelaufen";
  const d = Math.floor(diff / 864e5);
  const h = Math.floor((diff % 864e5) / 36e5);
  const m = Math.floor((diff % 36e5) / 6e4);
  if (d > 0) return `${d}T ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatWhen(ts?: number) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" });
}

const SESSION = "alpen-staff-session";

export function readSession(): StaffSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(user: StaffSession | null) {
  if (!user) {
    sessionStorage.removeItem(SESSION);
    clearFirebaseLogin();
  } else {
    const saved = { ...user };
    delete saved.loginWarning;
    sessionStorage.setItem(SESSION, JSON.stringify(saved));
  }
}

const NAME = /^[a-z0-9._-]{2,24}$/;

export function staffName(value: string) {
  const name = value.trim().toLowerCase().replace(/\s+/g, "");
  if (!NAME.test(name)) throw new Error("Name: 2–24 Zeichen, nur Buchstaben, Zahlen, . _ -");
  return name;
}

export function freshStamp(ts?: number, updatedAt?: number) {
  const day = 86_400_000;
  const now = Date.now();
  return (
    (typeof ts === "number" && now - ts < day) ||
    (typeof updatedAt === "number" && now - updatedAt < day)
  );
}

export function lateDays(value: unknown, version?: unknown) {
  return staffInactivityThreshold(value, version);
}

export function staffLoginId(value: string) {
  const raw = value.trim().toLowerCase();
  if (!raw) throw new Error("Name und Passwort");
  if (raw.includes("@")) return raw;
  return internalStaffEmail(raw);
}

export async function savePassword(username: string, password: string) {
  if (!password) throw new Error("Passwort fehlt");
  const name = staffName(username);
  await changeOwnPassword(password);
  await fbUpdate(`staffUsers/${name}`, { mustChangePw: false, passwordSetupPending: false });
}

export async function completeFirstStaffPasswordSetup(
  emailValue: string,
  setupCode: string,
  password: string,
) {
  const email = normalizeRecoveryEmail(emailValue);
  if (password.length < 8) throw new Error("Das eigene Passwort muss mindestens 8 Zeichen haben.");

  try {
    const savedLogin = currentLogin();
    let signed: FirebaseLogin;
    if (setupCode) {
      signed = await signInEmail(email, setupCode);
    } else if (savedLogin) {
      signed = await refreshVerifiedStaffLogin(email, savedLogin.uid);
    } else {
      throw new Error("Die sichere Sitzung fehlt. Bitte gib deinen Einrichtungscode ein.");
    }
    if (!signed.emailVerified || normalizeStaffEmail(signed.email) !== email) {
      throw new Error("Bitte bestätige zuerst diese persönliche E-Mail-Adresse.");
    }

    const link = await fbGet<{
      username?: string;
      role?: string;
      disabled?: boolean;
    }>(`staffByUid/${signed.uid}`);
    if (!link?.username) {
      throw new Error("Dieses Firebase-Konto ist keinem aktiven Staff-Konto zugeordnet.");
    }

    const username = staffName(link.username);
    const account = await fbGet<{
      uid?: string;
      role?: string;
      mustChangePw?: boolean;
      disabled?: boolean;
    }>(`staffUsers/${username}`);
    if (
      !account ||
      !account.role ||
      account.role !== link.role ||
      !canCompleteFirstStaffPasswordSetup({
        email: signed.email,
        emailVerified: signed.emailVerified === true,
        uid: signed.uid,
        accountUid: account.uid,
        mustChangePw: account.mustChangePw,
        disabled: account.disabled,
        linkedDisabled: link.disabled,
      })
    ) {
      throw new Error(
        "Dieses Konto benötigt keine Ersteinrichtung mehr oder ist nicht aktiv. Melde dich mit deinem aktuellen Passwort an.",
      );
    }

    await changeOwnPassword(password);
    try {
      await fbUpdate(`staffUsers/${username}`, { mustChangePw: false });
    } catch (error) {
      const detail = error instanceof Error ? ` (${error.message})` : "";
      throw new Error(
        `Das Passwort wurde geändert, aber der Einrichtungsstatus konnte nicht gespeichert werden. Melde dich mit dem neuen Passwort an; falls du erneut zur Passwortseite kommst, speichere es dort noch einmal.${detail}`,
      );
    }
    return email;
  } finally {
    clearFirebaseLogin();
  }
}

export async function syncStaffDirectory(actor: Pick<StaffSession, "role">) {
  if (actor.role !== "owner") throw new Error("Nur der Owner darf das Teamverzeichnis synchronisieren.");
  const [users, directory] = await Promise.all([
    fbGet<Record<string, {
      uid?: string;
      role?: string;
      disabled?: boolean;
      lateDays?: number;
      lateDaysVersion?: number;
    }>>("staffUsers"),
    fbGet<Record<string, StaffProfile>>("staffDirectory"),
  ]);
  const rows = entries(users);
  const activeNames = new Set(
    rows.filter(([, item]) => Boolean(item.uid)).map(([username]) => staffName(username)),
  );
  const protectedDirectoryNames = new Set(["mo", "einfachnico"]);
  const orphanedNames = entries(directory)
    .map(([username]) => staffName(username))
    .filter((username) => !activeNames.has(username) && !protectedDirectoryNames.has(username));
  await Promise.all([
    ...rows.map(([username, item]) =>
      writeStaffDirectory(
        username,
        {
          role: asRole(item.role),
          disabled: item.disabled === true,
          lateDays: lateDays(item.lateDays, item.lateDaysVersion),
        },
        directory?.[staffName(username)] ?? null,
      ),
    ),
    ...orphanedNames.flatMap((username) => [
      fbRemove(`staffDirectory/${username}`),
      fbRemove(`staffChatProfiles/${username}`),
    ]),
  ]);
  const publicTeamSynced = await syncPublicTeamRoster(actor);
  return { synced: rows.length, removed: orphanedNames.length, publicTeamSynced };
}

export async function syncPublicTeamRoster(actor: Pick<StaffSession, "role">) {
  if (actor.role !== "owner") throw new Error("Nur der Owner darf die öffentliche Teamliste synchronisieren.");
  const [accounts, directory] = await Promise.all([
    fbGet<Record<string, {
      uid?: string;
      disabled?: boolean;
      publicTeamId?: string;
      activityConsent?: unknown;
    }>>("staffUsers"),
    fbGet<Record<string, { role?: string; disabled?: boolean }>>("staffDirectory"),
  ]);
  const activeNames = entries(accounts)
    .filter(([, account]) => Boolean(account.uid) && account.disabled !== true)
    .map(([username]) => staffName(username));
  const profiles: Record<string, StaffProfile | null> = {};
  await Promise.all(
    activeNames.map(async (name) => {
      profiles[name] = await fbGet<StaffProfile>(`staffChatProfiles/${encodeURIComponent(name)}`);
    }),
  );
  await Promise.all(
    activeNames.map(async (name) => {
      const account = accounts?.[name];
      if (
        !account ||
        !publicTeamMemberFromAccount(directory?.[name], account, profiles[name]) ||
        isValidPublicTeamId(account.publicTeamId)
      ) {
        return;
      }
      account.publicTeamId = window.crypto.randomUUID();
      await fbUpdate(`staffUsers/${encodeURIComponent(name)}`, {
        publicTeamId: account.publicTeamId,
      });
    }),
  );
  const roster = buildPublicTeamRoster(accounts, directory, profiles);
  await fbSet("publicTeamRoster", { "~synced": true, ...roster });
  return Object.keys(roster).length;
}

async function syncPublicTeamMember(name: string) {
  const [directory, profile, rosterState, account] = await Promise.all([
    fbGet<{ role?: string; disabled?: boolean }>(`staffDirectory/${encodeURIComponent(name)}`),
    fbGet<StaffProfile>(`staffChatProfiles/${encodeURIComponent(name)}`),
    fbGet<Record<string, unknown>>("publicTeamRoster"),
    fbGet<{
      uid?: string;
      publicTeamId?: string;
      activityConsent?: unknown;
    }>(`staffUsers/${encodeURIComponent(name)}`),
  ]);
  const member = publicTeamMemberFromAccount(directory, account, profile);
  if (rosterState?.["~synced"] !== true) {
    if (member) throw new Error("Der Owner muss die Teamliste einmal im Staff-Center initialisieren.");
    return;
  }
  if (!account?.uid) throw new Error("Das Staff-Konto ist nicht mehr verknüpft.");
  if (!isValidPublicTeamId(account.publicTeamId) && member) {
    account.publicTeamId = window.crypto.randomUUID();
    await fbUpdate(`staffUsers/${encodeURIComponent(name)}`, {
      publicTeamId: account.publicTeamId,
    });
  }
  if (!isValidPublicTeamId(account.publicTeamId)) return;
  const rosterPath = `publicTeamRoster/${encodeURIComponent(account.publicTeamId)}`;
  if (member) {
    await fbSet(rosterPath, member);
  } else {
    await fbRemove(rosterPath);
  }
}

export async function saveStaffProfile(
  username: string,
  displayName: string,
  profileColor: StaffProfileColor,
  avatarData?: string | null,
  minecraftName?: string,
  currentMinecraftName?: string,
) {
  const name = staffName(username);
  const cleanName = displayName.trim();
  if (cleanName && !validDisplayName(cleanName))
    throw new Error("Der Anzeigename muss leer sein oder 2 bis 32 Zeichen haben.");
  if (!isStaffProfileColor(profileColor)) throw new Error("Bitte eine gültige Profilfarbe wählen.");
  if (avatarData !== undefined && avatarData !== null && !isStaffProfileAvatar(avatarData))
    throw new Error("Das Profilbild ist ungültig oder zu gross. Bitte lade es erneut hoch.");
  if (minecraftName !== undefined && !isValidMinecraftUsername(minecraftName))
    throw new Error("Bitte gib einen gültigen Minecraft-Namen mit 3 bis 16 Zeichen ein.");
  let linkedMinecraftName = minecraftName;
  let minecraftNameChanged = false;
  if (minecraftName !== undefined && minecraftName !== currentMinecraftName) {
    const verification = await verifyMinecraftNamePlayed(minecraftName);
    if (!verification.verified) {
      throw new Error(
        verification.suggestions.length
          ? `Dieser Name wurde nicht gefunden. Vorschläge: ${verification.suggestions.join(", ")}`
          : "Dieser Name wurde in den nachweisbaren Serverdaten nicht gefunden.",
      );
    }
    if (!verification.indexed) {
      throw new Error(
        `Servernachweis für ${verification.canonicalName} gefunden. Bitte den Owner die Aktivitätsstatistik aktualisieren lassen.`,
      );
    }
    linkedMinecraftName = verification.canonicalName;
    minecraftNameChanged = linkedMinecraftName !== currentMinecraftName;
  }
  const updates: Record<string, unknown> = {
    displayName: cleanName || null,
    profileColor,
    ...(linkedMinecraftName !== undefined
      ? { minecraftName: linkedMinecraftName }
      : {}),
    ...(avatarData !== undefined ? { avatarData } : {}),
  };
  if (minecraftNameChanged && linkedMinecraftName !== undefined) {
    await fbUpdate(`staffUsers/${name}/activityConsent`, { minecraftName: linkedMinecraftName });
  }
  try {
    await Promise.all([
      fbUpdate(`staffDirectory/${name}`, {
        displayName: cleanName || null,
        profileColor,
      }),
      fbUpdate(`staffChatProfiles/${name}`, updates),
    ]);
  } catch (error) {
    if (minecraftNameChanged && linkedMinecraftName !== undefined) {
      const detail = error instanceof Error ? ` (${error.message})` : "";
      throw new Error(
        `Minecraft-Name ${linkedMinecraftName} wurde im Konto geändert, das Profil konnte aber nicht vollständig gespeichert werden.${detail}`,
      );
    }
    throw error;
  }
  try {
    const directory = await fbGet<{ role?: string }>(`staffDirectory/${encodeURIComponent(name)}`);
    if (directory?.role === "owner") {
      await syncPublicTeamRoster({ role: "owner" });
    } else {
      await syncPublicTeamMember(name);
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    throw new Error(`Profil wurde gespeichert, aber die öffentliche Teamliste konnte nicht aktualisiert werden: ${detail}`);
  }
  return {
    displayName: cleanName || undefined,
    profileColor,
    ...(linkedMinecraftName === undefined ? {} : { minecraftName: linkedMinecraftName }),
    ...(avatarData === undefined ? {} : { avatarData: avatarData || undefined }),
  } satisfies StaffProfile;
}

export async function createStaffAccount(input: {
  username: string;
  role: string;
  createdBy: string;
  actorRole: string;
  inviteEmail: string;
}) {
  const name = staffName(input.username);
  const email = internalStaffEmail(name);
  const role = asRole(input.role);
  const inviteEmail = normalizeRecoveryEmail(input.inviteEmail);
  if (input.actorRole !== "owner" && !(input.actorRole === "buildmanager" && role === "builder")) {
    throw new Error("Buildmanager dürfen nur Builder-Accounts anlegen.");
  }
  const setupCode = temporaryStaffPassword();
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte neu anmelden. Die Sitzung ist abgelaufen.");
  const keep = window.sessionStorage.getItem("alpen-fb-token");
  const lookup = staffAccountLookup(input.actorRole, name);
  let created: Awaited<ReturnType<typeof createFirebaseUser>> | null = null;
  let accountLinked = false;
  let mappingCreated = false;
  let accountCreated = false;
  let directoryWriteAttempted = false;
  let builderDirectoryProfile: StaffProfile | null | undefined;
  try {
    let existing: { uid?: string } | null | undefined;
    if (lookup.kind === "builder-query") {
      const [builderUsers, builderDirectory] = await Promise.all([
        fbGet<Record<string, { uid?: string }>>("staffUsers", lookup.query),
        fbGet<Record<string, StaffProfile>>("staffDirectory", lookup.query),
      ]);
      existing = builderUsers?.[lookup.username];
      builderDirectoryProfile = builderDirectory?.[lookup.username] ?? null;
    } else {
      existing = await fbGet<{ uid?: string }>(lookup.path);
    }
    if (existing) throw new Error("Existiert schon");
    created = await createFirebaseUser(email, setupCode);
    if (keep) window.sessionStorage.setItem("alpen-fb-token", keep);
    await fbSet(`staffByUid/${created.uid}`, {
      username: name,
      email,
      role,
      disabled: false,
    });
    mappingCreated = true;
    await fbSet(`staffUsers/${name}`, {
      role,
      email,
      uid: created.uid,
      mustChangePw: true,
      disabled: false,
      createdAt: Date.now(),
      createdBy: input.createdBy,
      lateDays: 2,
      lateDaysVersion: 2,
      lateHours: 48,
      lateHoursVersion: 2,
    });
    accountCreated = true;
    await writeStaffDirectory(name, {
      role,
      disabled: false,
      lateDays: 2,
    }, builderDirectoryProfile);
    directoryWriteAttempted = true;
    await fbRemove(`staffGate/${name}`);
    await setupStaffEmail({
      idToken: token,
      username: name,
      email: inviteEmail,
      rollbackOnSendFailure: true,
    });
    accountLinked = true;
  } catch (err) {
    if (keep) window.sessionStorage.setItem("alpen-fb-token", keep);
    const message = err instanceof Error ? err.message : "Anlegen fehlgeschlagen";
    if (message === "Existiert schon") throw new Error(message);
    const cleanupErrors: string[] = [];
    if (created) {
      if (directoryWriteAttempted) {
        try {
          await writeStaffDirectory(
            name,
            { role, disabled: true, lateDays: 2 },
            builderDirectoryProfile,
          );
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : "Teamverzeichnis");
        }
      }
      if (mappingCreated && accountCreated) {
        try {
          await fbUpdate(`staffByUid/${created.uid}`, { disabled: true, removed: true });
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : "UID-Verknüpfung",
          );
        }
      }
      if (accountCreated) {
        try {
          await fbRemove(`staffUsers/${name}`);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : "Teamkonto");
        }
      }
      try {
        await deleteFirebaseUser(created.idToken);
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error ? cleanupError.message : "Firebase-Account",
        );
      }
    }
    if (cleanupErrors.length) {
      throw new Error(
        `${message}. Bereinigung fehlgeschlagen (${cleanupErrors.join(", ")}); bitte vor einem erneuten Versuch den unvollständigen Account prüfen.`,
      );
    }
    throw new Error(message);
  }
  if (!accountLinked || !created)
    throw new Error("Account konnte nicht vollständig verknüpft werden.");
  let auditWarning: string | undefined;
  try {
    await logStaff(input.createdBy, "Account angelegt", `${name} · ${role}`, name);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    auditWarning = `Account ist angelegt, aber der Audit-Eintrag konnte nicht gespeichert werden: ${detail}`;
  }
  let websiteSyncWarning: string | undefined;
  if (input.actorRole === "owner") {
    try {
      await syncPublicTeamRoster({ role: input.actorRole });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unbekannter Fehler";
      websiteSyncWarning = `Account ist angelegt, aber die Teamliste der Website konnte nicht aktualisiert werden: ${detail}`;
    }
  }
  return {
    ...(auditWarning ? { auditWarning } : {}),
    ...(websiteSyncWarning ? { websiteSyncWarning } : {}),
  };
}

async function describeLogin(token: string) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      user_id?: string;
      sub?: string;
      email?: string;
    };
    const uid = payload.user_id || payload.sub || "";
    const link = uid
      ? await fbGet<{ role?: string; username?: string }>(`staffByUid/${uid}`).catch(() => null)
      : null;
    const owner = await fbGet<{ uid?: string; role?: string }>("staffUsers/owner").catch(
      () => null,
    );
    const same = owner?.uid && uid && owner.uid === uid ? "UID ist Owner" : "UID ist nicht Owner";
    return `(${payload.email || "ohne E-Mail"}, Rang ${link?.role || "leer"}, Name ${link?.username || "leer"}, ${same}.)`;
  } catch {
    return "(Login konnte nicht gelesen werden.)";
  }
}

export async function logStaff(_by: string, action: string, detail = "", target?: string) {
  await fbPush("staffLog", {
    action,
    detail: detail.slice(0, 180),
    ...(target ? { target: staffName(target) } : {}),
  });
}

async function writeStaffDirectory(
  username: string,
  fields: { role: string; disabled: boolean; lateDays: number },
  savedProfile?: StaffProfile | null,
) {
  const name = staffName(username);
  const profile =
    savedProfile === undefined
      ? await fbGet<StaffProfile>(`staffDirectory/${name}`)
      : savedProfile;
  await fbSet(`staffDirectory/${name}`, {
    ...fields,
    ...(validDisplayName(profile?.displayName) ? { displayName: profile.displayName.trim() } : {}),
    ...(isStaffProfileColor(profile?.profileColor) ? { profileColor: profile.profileColor } : {}),
  });
}

export async function setStaffRole(username: string, role: string, actor: string, actorRole: string) {
  if (actorRole !== "owner") throw new Error("Nur der Owner darf Rollen ändern.");
  const name = staffName(username);
  const safeRole = asRole(role);
  const row = await fbGet<{
    uid?: string;
    disabled?: boolean;
    lateDays?: number;
    lateDaysVersion?: number;
  }>(
    `staffUsers/${name}`,
  );
  if (!row?.uid) throw new Error("Account fehlt oder ist nicht verknüpft.");
  await fbUpdate(`staffUsers/${name}`, { role: safeRole });
  await fbUpdate(`staffByUid/${row.uid}`, { role: safeRole });
  await writeStaffDirectory(name, {
    role: safeRole,
    disabled: row.disabled === true,
    lateDays: lateDays(row.lateDays, row.lateDaysVersion),
  });
  let websiteSyncWarning: string | undefined;
  try {
    await syncPublicTeamRoster({ role: actorRole });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    websiteSyncWarning = `Rolle wurde gespeichert, aber die Teamliste der Website konnte nicht aktualisiert werden: ${detail}`;
  }
  let auditWarning: string | undefined;
  try {
    await logStaff(actor, "Rolle geändert", `${name} · ${safeRole}`, name);
  } catch (error) {
    const rawDetail = error instanceof Error ? error.message : "unbekannter Fehler";
    let detail = rawDetail;
    try {
      const response = JSON.parse(rawDetail) as { error?: unknown };
      if (typeof response.error === "string") detail = response.error;
    } catch {
      detail = rawDetail;
    }
    auditWarning = `Rolle wurde gespeichert, aber der Audit-Eintrag konnte nicht gespeichert werden: ${detail}`;
  }
  return {
    auditWarning,
    ...(websiteSyncWarning ? { websiteSyncWarning } : {}),
  };
}

export async function setStaffPaused(username: string, paused: boolean, actor: string, actorRole: string) {
  const name = staffName(username);
  const row = await fbGet<{
    uid?: string;
    role?: string;
    lateDays?: number;
    lateDaysVersion?: number;
  }>(
    `staffUsers/${name}`,
  );
  if (!row?.uid) throw new Error("Account fehlt oder ist nicht verknüpft.");
  if (actorRole !== "owner" && !(actorRole === "buildmanager" && row.role === "builder")) {
    throw new Error("Buildmanager dürfen nur Builder-Accounts verwalten.");
  }
  if (paused) {
    await fbUpdate(`staffByUid/${row.uid}`, { disabled: true });
    await fbUpdate(`staffUsers/${name}`, { disabled: true });
  } else {
    await fbUpdate(`staffUsers/${name}`, { disabled: false });
    await fbUpdate(`staffByUid/${row.uid}`, { disabled: false });
  }
  await writeStaffDirectory(name, {
    role: asRole(row.role),
    disabled: paused,
    lateDays: lateDays(row.lateDays, row.lateDaysVersion),
  });
  await logStaff(actor, paused ? "Account pausiert" : "Account freigegeben", name, name);
  let websiteSyncWarning: string | undefined;
  if (actorRole === "owner") {
    try {
      await syncPublicTeamRoster({ role: actorRole });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unbekannter Fehler";
      websiteSyncWarning = `Accountstatus ist gespeichert, aber die Teamliste der Website konnte nicht aktualisiert werden: ${detail}`;
    }
  }
  return { ...(websiteSyncWarning ? { websiteSyncWarning } : {}) };
}

export async function syncMinecraftStaffActivity() {
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte melde dich erneut an.");
  const response = await fetch(`${SITE.panelControlApi}/api/minecraft/staff-activity`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Minecraft-Staff-Zuordnungen konnten nicht synchronisiert werden (${response.status}).`);
  }
  const result = await response.json() as { ok?: boolean; trackingReady?: boolean };
  if (result.ok !== true) throw new Error("Minecraft-Staff-Zuordnungen konnten nicht bestätigt werden.");
}

export async function verifyMinecraftNamePlayed(name: string) {
  if (!isValidMinecraftUsername(name)) throw new Error("Bitte gib einen gültigen Minecraft-Namen ein.");
  const token = await ensureIdToken();
  if (!token) throw new Error("Bitte melde dich erneut an.");
  const endpoint = new URL("/api/minecraft/staff-player-name", SITE.panelControlApi);
  endpoint.searchParams.set("name", name);
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(minecraftNameVerificationErrorMessage(null, response.status));
    }
    throw new Error("Das Panel hat eine ungültige Prüfantwort geliefert.");
  }
  if (!response.ok) {
    throw new Error(minecraftNameVerificationErrorMessage(payload, response.status));
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Das Panel hat eine ungültige Prüfantwort geliefert.");
  }
  const result = payload as Record<string, unknown>;
  if (result.ok !== true || typeof result.verified !== "boolean" || typeof result.indexed !== "boolean") {
    throw new Error("Das Panel hat eine ungültige Prüfantwort geliefert.");
  }
  if (!result.verified) {
    const suggestions = Array.isArray(result.suggestions)
      ? result.suggestions.filter(isValidMinecraftUsername).slice(0, 5)
      : [];
    return { verified: false as const, suggestions };
  }
  if (!isValidMinecraftUsername(result.canonicalName)) {
    throw new Error("Das Panel hat keinen gültigen verifizierten Minecraft-Namen geliefert.");
  }
  return { verified: true as const, canonicalName: result.canonicalName, indexed: result.indexed };
}

export async function resetStaffPassword(username: string, actor: string, actorRole: string) {
  const name = staffName(username);
  const row = await fbGet<{ uid?: string; email?: string; role?: string }>(`staffUsers/${name}`);
  if (!row?.uid) throw new Error("Account fehlt");
  if (actorRole !== "owner" && !(actorRole === "buildmanager" && row.role === "builder")) {
    throw new Error("Buildmanager dürfen nur Builder-Accounts verwalten.");
  }
  const email = row.email?.trim();
  if (!email || isInternalStaffEmail(email))
    throw new Error(
      "Für diesen Account muss zuerst die persönliche E-Mail-Adresse hinterlegt werden.",
    );
  await fbRemove(`staffGate/${name}`);
  await sendPasswordResetEmail(email);
  await logStaff(actor, "Passwort zurückgesetzt", name, name);
}

export async function setStaffEmail(username: string, value: string, actor: string, actorRole: string) {
  const name = staffName(username);
  const email = normalizeStaffEmail(value);
  const row = await fbGet<{
    uid?: string;
    email?: string;
    role?: string;
    disabled?: boolean;
    mustChangePw?: boolean;
  }>(`staffUsers/${name}`);
  if (!row) throw new Error("Account fehlt");
  if (actorRole !== "owner" && !(actorRole === "buildmanager" && row.role === "builder")) {
    throw new Error("Buildmanager dürfen nur Builder-Accounts verwalten.");
  }
  if (!row.uid) throw new Error("Account fehlt oder ist nicht mit Firebase verknüpft.");
  const idToken = await ensureIdToken();
  if (!idToken) throw new Error("Bitte neu anmelden. Die Sitzung ist abgelaufen.");
  await fbRemove(`staffGate/${name}`);
  await setupStaffEmail({ idToken, username: name, email });
  let auditWarning: string | undefined;
  try {
    await logStaff(actor, "Passwort-Einrichtungslink gesendet", "Persönliche E-Mail eingerichtet", name);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    auditWarning = `E-Mail ist gespeichert und der Passwort-Link wurde gesendet. Das Sicherheitsprotokoll konnte nicht aktualisiert werden (${detail}).`;
  }
  return { auditWarning };
}

export async function removeStaffAccount(username: string, actor: string, actorRole: string) {
  const name = staffName(username);
  const row = await fbGet<{
    uid?: string;
    role?: string;
    lateDays?: number;
    lateDaysVersion?: number;
  }>(
    `staffUsers/${name}`,
  );
  if (!row?.uid) throw new Error("Account fehlt oder ist nicht mit Firebase verknüpft.");
  if (actorRole !== "owner" && !(actorRole === "buildmanager" && row?.role === "builder")) {
    throw new Error("Buildmanager dürfen nur Builder-Accounts verwalten.");
  }
  await writeStaffDirectory(name, {
    role: asRole(row.role),
    disabled: true,
    lateDays: lateDays(row.lateDays, row.lateDaysVersion),
  });
  await fbRemove(`staffGate/${name}`);
  await fbUpdate(`staffByUid/${row.uid}`, { disabled: true, removed: true });
  await fbRemove(`staffUsers/${name}`);
  if (actorRole === "owner") {
    await Promise.all([
      fbRemove(`staffDirectory/${name}`),
      fbRemove(`staffChatProfiles/${name}`),
    ]);
  }
  let websiteSyncWarning: string | undefined;
  if (actorRole === "owner") {
    try {
      await syncPublicTeamRoster({ role: actorRole });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unbekannter Fehler";
      websiteSyncWarning = `Account wurde entfernt, aber die Teamliste der Website konnte nicht aktualisiert werden: ${detail}`;
    }
  }
  const authWarning = `Das Firebase-Login ${internalStaffEmail(name)} bleibt bestehen. Wenn du denselben Namen erneut anlegst, muss der Owner dieses Login vorher manuell in Firebase Authentication löschen.`;
  let auditWarning: string | undefined;
  try {
    await logStaff(actor, "Account gelöscht", name, name);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    auditWarning = `Das Sicherheitsprotokoll konnte nicht aktualisiert werden (${detail}).`;
  }
  return {
    authWarning,
    ...(auditWarning ? { auditWarning } : {}),
    ...(websiteSyncWarning ? { websiteSyncWarning } : {}),
  };
}

export async function loginStaff(
  nameOrEmail: string,
  password: string,
  consent?: { accepted: boolean; worldTimeAccepted: boolean; minecraftName: string },
  totpCode = "",
  deviceProof?: StaffDeviceProof,
): Promise<StaffSession> {
  const named = nameOrEmail.trim().toLowerCase();
  if (!password) throw new Error("Name und Passwort");
  const emails: string[] = [];
  const addEmail = (value?: string) => {
    const email = value?.trim().toLowerCase();
    if (email && !emails.includes(email)) emails.push(email);
  };
  if (named.includes("@")) addEmail(named);
  else {
    addEmail(staffLoginId(named));
  }
  let signed: FirebaseLogin | null = null;
  let lastError: Error | null = null;
  for (const email of emails) {
    try {
      signed = await signInEmail(email, password, totpCode);
      break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Zugang ungültig");
    }
  }
  if (!signed) {
    if (lastError instanceof FirebaseMfaChallengeRequired) throw lastError;
    if (lastError && !/ungültig/i.test(lastError.message)) throw lastError;
    throw new Error("Name oder Passwort stimmt nicht.");
  }
  if (requiresPersonalStaffEmail(signed.email, signed.emailVerified === true)) {
    throw new StaffPersonalEmailRequired(
      signed.email,
      signed.uid,
      signed.mfaEnabled,
      isInternalStaffEmail(signed.email),
    );
  }
  const idToken = await ensureIdToken();
  if (!idToken) throw new Error("Bitte melde dich erneut an und versuche es noch einmal.");
  const browserDevice = staffBrowserDevice();
  let customToken: string;
  if (deviceProof?.kind === "code") {
    const result = await verifyStaffDeviceLogin({
      idToken,
      challengeId: deviceProof.challengeId,
      code: deviceProof.code,
      trustMode: deviceProof.trustMode,
    });
    customToken = result.customToken;
  } else if (deviceProof?.kind === "approval") {
    const result = await checkStaffDeviceApproval({
      idToken,
      challengeId: deviceProof.challengeId,
      deviceId: browserDevice.deviceId,
      trustMode: deviceProof.trustMode,
    });
    if (!result.approved) throw new StaffDeviceApprovalPending();
    customToken = result.customToken;
  } else {
    const result = await requestStaffDeviceLogin({
      idToken,
      ...browserDevice,
    });
    if (!result.trusted) {
      throw new StaffDeviceVerificationRequired(
        result.challengeId,
        result.maskedEmail,
        result.emailSent,
      );
    }
    customToken = result.customToken;
  }
  signed = await signInStaffDeviceToken(customToken);
  let link = await fbGet<{ username?: string; role?: string; disabled?: boolean }>(
    `staffByUid/${signed.uid}`,
  );
  if (!link?.username) {
    try {
      const owner = await fbGet<{ uid?: string; role?: string; disabled?: boolean }>(
        "staffUsers/owner",
      );
      if (owner?.uid !== signed.uid || owner.role !== "owner" || owner.disabled === true) {
        throw new Error("Owner ist nicht vorab zugeordnet.");
      }
      await fbSet(`staffByUid/${signed.uid}`, {
        username: "owner",
        email: signed.email,
        role: "owner",
        disabled: false,
      });
    } catch {
      clearFirebaseLogin();
      throw new Error("Dieser Account ist keinem Rang zugeordnet. Der Owner muss ihn anlegen.");
    }
    link = { username: "owner", role: "owner" };
  }
  const username = staffName(link.username || "owner");
  const row = await fbGet<{
    uid?: string;
    role?: string;
    mustChangePw?: boolean;
    disabled?: boolean;
    ownerUntil?: number | null;
    activityConsent?: unknown;
  }>(`staffUsers/${username}`);
  if (!row || row.disabled || link?.disabled || (row.uid && row.uid !== signed.uid)) {
    clearFirebaseLogin();
    throw new Error(
      row?.disabled || link?.disabled
        ? "Account ist pausiert"
        : "Der Account ist nicht vollständig angelegt. Im Staff-Center neu anlegen oder das Passwort zurücksetzen.",
    );
  }
  if (row.ownerUntil && row.ownerUntil <= Date.now() && row.role === "owner") {
    clearFirebaseLogin();
    throw new Error("Owner-Zeit abgelaufen");
  }
  const consentIsCurrent = hasCurrentStaffActivityConsent(row.activityConsent);
  if (!consentIsCurrent) {
    if (
      !consent?.accepted ||
      !consent.worldTimeAccepted ||
      !isValidMinecraftUsername(consent.minecraftName)
    ) {
      throw new StaffActivityConsentRequired();
    }
    const acceptedAt = Date.now();
    try {
      await fbSet(`staffUsers/${username}/activityConsent`, {
        version: STAFF_ACTIVITY_CONSENT_VERSION,
        acceptedAt,
        minecraftName: consent.minecraftName,
      });
      await fbSet(`staffUsers/${username}/worldActivityConsent`, {
        version: STAFF_WORLD_TIME_CONSENT_VERSION,
        acceptedAt,
      });
    } catch (error) {
      const detail = error instanceof Error ? ` (${error.message})` : "";
      throw new Error(
        `Die erforderlichen Freigaben konnten nicht sicher gespeichert werden. Bitte prüfe die Serverprüfung und die aktuellen Firebase-Regeln; der Owner kann den Nachweisindex über die Aktivitätsstatistik aktualisieren.${detail}`,
      );
    }
  }
  try {
    await fbSet(`staffByUid/${signed.uid}/email`, signed.email);
  } catch (error) {
    clearFirebaseLogin();
    const detail = error instanceof Error ? error.message : "unbekannter Fehler";
    throw new Error(
      `Die bestätigte E-Mail-Adresse konnte nicht mit dem Staff-Konto abgeglichen werden. Bitte prüfe die aktuellen Firebase-Regeln und melde dich erneut an. (${detail})`,
    );
  }
  const loginWarnings = [
    await captureStaffLoginSideEffect(
      () =>
        fbUpdate(`staffUsers/${username}`, {
          lastLogin: Date.now(),
          email: signed.email,
          uid: signed.uid,
          mfaEnabled: signed.mfaEnabled,
          passwordSetupPending: false,
        }),
      "Der Login-Zeitpunkt konnte nicht gespeichert werden.",
    ),
    await captureStaffLoginSideEffect(
      () => logStaff(username, "Login"),
      "Das Staff-Audit-Protokoll ist derzeit nicht erreichbar.",
      11_500,
    ),
  ].filter((warning): warning is string => Boolean(warning));
  const minecraftName = staffMinecraftNameFromConsent(row.activityConsent);
  return {
    username,
    role: row.role || link.role || "helper",
    mustChangePw: Boolean(row.mustChangePw),
    email: signed.email,
    emailVerified: signed.emailVerified,
    uid: signed.uid,
    staffDeviceId: signed.staffDeviceId,
    mfaEnabled: signed.mfaEnabled,
    ...(minecraftName ? { minecraftName } : {}),
    ...(loginWarnings.length ? { loginWarning: `Anmeldung erfolgreich. ${loginWarnings.join(" ")}` } : {}),
  };
}

export async function loadCommands(): Promise<[string, CommandItem][]> {
  const data = await fbGet<MapOf<CommandItem>>("commands");
  return entries(data).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
}
