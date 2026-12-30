import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";
import { SITE } from "@/lib/alpen/site";
import { staffDeviceExpiryIsActive } from "./staff-device-auth-policy.ts";
import {
  allowEmailRequest,
  getAccessToken,
  getClientIp,
  sendWithResend,
} from "./staff-email.server.ts";

type FirebaseAccount = {
  uid: string;
  email: string;
  role: string;
};

type DeviceRecord = {
  deviceId: string;
  label: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt?: number | null;
  revokedAt?: number | null;
};

type LoginChallenge = {
  uid: string;
  deviceId: string;
  deviceLabel: string;
  codeHash: string;
  createdAt: number;
  expiresAt: number;
  attempts: number;
  state: "pending" | "verified" | "approved" | "completed";
  approvedAt?: number;
  approvedBy?: string;
  completedAt?: number;
  trustMode?: "30d" | "manual";
};

type FirebaseServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
  private_key_id?: string;
};

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const DEVICE_CLAIM = "staffDeviceId";
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{20,80}$/;
const TOKEN_AUDIENCE =
  "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";
const challengeRate = new Map<string, { count: number; resetAt: number }>();
const firebaseKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

function serviceAccount(): FirebaseServiceAccount {
  const raw = process.env.FIREBASE_EMAIL_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Die sichere Anmeldung ist noch nicht eingerichtet.");
  let parsed: Partial<FirebaseServiceAccount>;
  try {
    parsed = JSON.parse(raw) as Partial<FirebaseServiceAccount>;
  } catch {
    throw new Error("Die sichere Anmeldung ist noch nicht richtig eingerichtet.");
  }
  const projectId = new URL(SITE.fb).hostname.split("-default-rtdb")[0];
  if (
    parsed.project_id !== projectId ||
    typeof parsed.client_email !== "string" ||
    typeof parsed.private_key !== "string"
  ) {
    throw new Error("Die Firebase-Anmeldung passt nicht zum konfigurierten Projekt.");
  }
  return parsed as FirebaseServiceAccount;
}

function challengeSecret() {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  const key = serviceAccount().private_key;
  if (key.length < 64) throw new Error("Die sichere Anmeldung ist noch nicht eingerichtet.");
  return key;
}

function hashCode(challengeId: string, code: string) {
  return createHash("sha256")
    .update(`${challengeSecret()}:${challengeId}:${code}`)
    .digest("hex");
}

function matchesCodeHash(expected: string, challengeId: string, code: string) {
  if (!/^[a-f0-9]{64}$/.test(expected)) return false;
  const expectedBytes = Buffer.from(expected, "hex");
  const actualBytes = Buffer.from(hashCode(challengeId, code), "hex");
  return timingSafeEqual(expectedBytes, actualBytes);
}

function safeDeviceId(value: string) {
  if (!DEVICE_ID_PATTERN.test(value)) throw new Error("Die Gerätekennung ist ungültig.");
  return value;
}

function cleanDeviceLabel(value: string) {
  const label = Array.from(value, (character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f ? " " : character;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return label || "Unbekanntes Gerät";
}

async function adminDatabaseRequest<T>(
  path: string,
  method: "GET" | "PUT",
  value?: unknown,
  etag?: string,
): Promise<{ value: T | null; etag: string | null; status: number }> {
  const url = new URL(`${path}.json`, `${SITE.fb}/`);
  const accessToken = await getAccessToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
  if (method === "GET") headers["X-Firebase-ETag"] = "true";
  if (etag) headers["If-Match"] = etag;
  if (value !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method,
    headers,
    ...(value === undefined ? {} : { body: JSON.stringify(value) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 412) {
    return { value: null, etag: null, status: 412 };
  }
  if (!response.ok) {
    console.error("[Staff-Geräte] Firebase-Sicherheitsdatenbank fehlgeschlagen.", {
      method,
      status: response.status,
    });
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Firebase hat den sicheren Serverzugriff abgelehnt (HTTP ${response.status}).`,
      );
    }
    throw new Error(`Die Gerätesicherheitsprüfung ist fehlgeschlagen (Firebase HTTP ${response.status}).`);
  }
  const body = method === "GET" ? await response.json() as T | null : null;
  return {
    value: body,
    etag: response.headers.get("ETag"),
    status: response.status,
  };
}

async function readAdminRecord<T>(path: string) {
  const result = await adminDatabaseRequest<T>(path, "GET");
  return result.value;
}

async function mutateAdminRecord<T>(
  path: string,
  update: (current: T | null) => T,
) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const current = await adminDatabaseRequest<T>(path, "GET");
    if (!current.etag) throw new Error("Firebase konnte den Gerätestatus nicht sicher sperren.");
    const next = update(current.value);
    const saved = await adminDatabaseRequest<T>(path, "PUT", next, current.etag);
    if (saved.status !== 412) return next;
  }
  throw new Error("Der Gerätestatus wurde gleichzeitig geändert. Bitte versuche es erneut.");
}

async function verifyFirebaseToken(idToken: string) {
  const projectId = new URL(SITE.fb).hostname.split("-default-rtdb")[0];
  let payload;
  try {
    ({ payload } = await jwtVerify(idToken, firebaseKeys, {
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      algorithms: ["RS256"],
    }));
  } catch {
    throw new Error("Bitte melde dich erneut an und versuche es noch einmal.");
  }
  if (
    typeof payload.sub !== "string" ||
    typeof payload.email !== "string" ||
    payload.email_verified !== true
  ) {
    throw new Error("Bitte bestätige zuerst deine persönliche E-Mail-Adresse.");
  }
  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    deviceId: typeof payload[DEVICE_CLAIM] === "string" ? payload[DEVICE_CLAIM] : null,
  };
}

async function requireActiveDevice(idToken: string) {
  const identity = await verifyFirebaseToken(idToken);
  if (!identity.deviceId || !DEVICE_ID_PATTERN.test(identity.deviceId)) {
    throw new Error("Bitte melde dich auf einem bereits verifizierten Gerät an.");
  }
  const device = await readAdminRecord<DeviceRecord>(
    `staffSecurityDevices/${encodeURIComponent(identity.uid)}/${encodeURIComponent(identity.deviceId)}`,
  );
  if (
    !device ||
    device.deviceId !== identity.deviceId ||
    device.revokedAt ||
    !staffDeviceExpiryIsActive(device.expiresAt, Date.now())
  ) {
    throw new Error("Dieses Gerät ist nicht mehr als vertrauenswürdig angemeldet. Bitte melde dich erneut an.");
  }
  return { ...identity, device };
}

async function loadStaffAccount(uid: string): Promise<FirebaseAccount> {
  const mapping = await readAdminRecord<{
    username?: string;
    role?: string;
    disabled?: boolean;
  }>(`staffByUid/${encodeURIComponent(uid)}`);
  let username = mapping?.username;
  let role = mapping?.role;
  if (!username) {
    const owner = await readAdminRecord<{
      uid?: string;
      role?: string;
      disabled?: boolean;
    }>("staffUsers/owner");
    if (owner?.uid === uid && owner.role === "owner" && owner.disabled !== true) {
      username = "owner";
      role = "owner";
    }
  }
  if (!username || !role || mapping?.disabled === true) {
    throw new Error("Dieser Account ist keinem aktiven Staff-Rang zugeordnet.");
  }
  const safeUsername = username.trim().toLowerCase().replace(/\s+/g, "");
  if (!/^[a-z0-9._-]{2,24}$/.test(safeUsername)) {
    throw new Error("Der Staff-Zugang ist nicht richtig eingerichtet.");
  }
  const account = await readAdminRecord<{
    uid?: string;
    role?: string;
    disabled?: boolean;
    ownerUntil?: number | null;
    email?: string;
  }>(`staffUsers/${safeUsername}`);
  if (
    !account ||
    account.disabled === true ||
    account.uid !== uid ||
    account.role !== role ||
    (account.ownerUntil && account.ownerUntil <= Date.now())
  ) {
    throw new Error("Dieser Staff-Zugang ist nicht aktiv.");
  }
  return { uid, email: typeof account.email === "string" ? account.email : "", role };
}

async function createFirebaseCustomToken(uid: string, deviceId: string) {
  const credentials = serviceAccount();
  const privateKey = await importPKCS8(
    credentials.private_key.replace(/\\n/g, "\n"),
    "RS256",
  );
  return new SignJWT({
    uid,
    claims: { [DEVICE_CLAIM]: deviceId },
  })
    .setProtectedHeader({
      alg: "RS256",
      typ: "JWT",
      ...(credentials.private_key_id ? { kid: credentials.private_key_id } : {}),
    })
    .setIssuer(credentials.client_email)
    .setSubject(credentials.client_email)
    .setAudience(TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);
}

async function saveTrustedDevice(
  uid: string,
  deviceId: string,
  label: string,
  trustMode: "30d" | "manual",
) {
  const now = Date.now();
  const expiresAt = trustMode === "30d" ? now + 30 * 24 * 60 * 60 * 1000 : null;
  const path = `staffSecurityDevices/${encodeURIComponent(uid)}/${encodeURIComponent(deviceId)}`;
  await mutateAdminRecord<DeviceRecord>(path, (current) => ({
    deviceId,
    label,
    createdAt:
      current?.revokedAt ||
      (current?.expiresAt !== null && current?.expiresAt !== undefined && current.expiresAt <= now)
        ? now
        : current?.createdAt || now,
    lastSeenAt: now,
    expiresAt,
    revokedAt: null,
  }));
}

async function issueChallengeSession(
  uid: string,
  challengeId: string,
  trustMode: "30d" | "manual",
) {
  const challengePath =
    `staffSecurityChallenges/${encodeURIComponent(uid)}/${encodeURIComponent(challengeId)}`;
  const current = await readAdminRecord<LoginChallenge>(challengePath);
  if (!current || current.uid !== uid || current.expiresAt <= Date.now()) {
    throw new Error("Diese Anmeldebestätigung ist abgelaufen. Bitte starte die Anmeldung erneut.");
  }
  if (current.state !== "verified" && current.state !== "approved") {
    throw new Error("Die Anmeldung wurde auf dem gemerkten Gerät noch nicht bestätigt.");
  }
  const completed = await mutateAdminRecord<LoginChallenge>(challengePath, (challenge) => {
    if (
      !challenge ||
      challenge.uid !== uid ||
      challenge.deviceId !== current.deviceId ||
      challenge.expiresAt <= Date.now() ||
      (challenge.state !== "verified" &&
        challenge.state !== "approved")
    ) {
      throw new Error("Die Anmeldebestätigung ist nicht mehr gültig.");
    }
    return {
      ...challenge,
      state: "completed",
      trustMode,
      completedAt: Date.now(),
    };
  });
  await saveTrustedDevice(uid, completed.deviceId, completed.deviceLabel, trustMode);
  return {
    customToken: await createFirebaseCustomToken(uid, completed.deviceId),
    deviceId: completed.deviceId,
  };
}

function rateLimitChallenge(key: string) {
  const now = Date.now();
  for (const [storedKey, bucket] of challengeRate) {
    if (bucket.resetAt <= now) challengeRate.delete(storedKey);
  }
  const current = challengeRate.get(key);
  if (!current || current.resetAt <= now) {
    challengeRate.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (current.count >= 30) return false;
  current.count += 1;
  return true;
}

export async function beginStaffDeviceLogin(input: {
  idToken: string;
  deviceId: string;
  deviceLabel: string;
}) {
  const identity = await verifyFirebaseToken(input.idToken);
  const deviceId = safeDeviceId(input.deviceId);
  const account = await loadStaffAccount(identity.uid);
  if (account.email && account.email.toLowerCase() !== identity.email) {
    throw new Error("Die Anmelde-E-Mail stimmt nicht mit dem Staff-Konto überein.");
  }
  const devicePath =
    `staffSecurityDevices/${encodeURIComponent(identity.uid)}/${encodeURIComponent(deviceId)}`;
  const current = await readAdminRecord<DeviceRecord>(devicePath);
  if (
    current &&
    current.deviceId === deviceId &&
    !current.revokedAt &&
    staffDeviceExpiryIsActive(current.expiresAt, Date.now())
  ) {
    const label = cleanDeviceLabel(input.deviceLabel || current.label);
    await mutateAdminRecord<DeviceRecord>(devicePath, (latest) => {
      if (
        !latest ||
        latest.deviceId !== deviceId ||
        latest.revokedAt ||
        !staffDeviceExpiryIsActive(latest.expiresAt, Date.now())
      ) {
        throw new Error("Dieses Gerät ist nicht mehr vertrauenswürdig. Bitte verifiziere es erneut.");
      }
      return { ...latest, label, lastSeenAt: Date.now() };
    });
    return { trusted: true as const, customToken: await createFirebaseCustomToken(identity.uid, deviceId) };
  }

  if (!account.email || !allowEmailRequest(account.email, getClientIp(), identity.uid)) {
    throw new Error("Zu viele Anmeldecodes wurden angefordert. Bitte warte eine Weile und versuche es erneut.");
  }
  const challengeId = randomBytes(24).toString("base64url");
  const code = String(randomInt(100_000, 1_000_000));
  const now = Date.now();
  const challenge: LoginChallenge = {
    uid: identity.uid,
    deviceId,
    deviceLabel: cleanDeviceLabel(input.deviceLabel),
    codeHash: hashCode(challengeId, code),
    createdAt: now,
    expiresAt: now + CODE_TTL_MS,
    attempts: 0,
    state: "pending",
  };
  await adminDatabaseRequest(
    `staffSecurityChallenges/${encodeURIComponent(identity.uid)}/${encodeURIComponent(challengeId)}`,
    "PUT",
    challenge,
  );
  let emailSent = true;
  try {
    await sendWithResend("staff-login-code", account.email, code);
  } catch (error) {
    emailSent = false;
    console.error("[Staff-Geräte] Anmeldecode konnte nicht per E-Mail zugestellt werden.", error);
  }
  return {
    trusted: false as const,
    challengeId,
    maskedEmail: maskEmail(account.email),
    expiresAt: challenge.expiresAt,
    emailSent,
  };
}

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "deine bestätigte E-Mail";
  return `${name.slice(0, 1)}${"*".repeat(Math.max(2, Math.min(8, name.length - 1)))}@${domain}`;
}

export async function verifyStaffDeviceCode(input: {
  idToken: string;
  challengeId: string;
  code: string;
  trustMode: "30d" | "manual";
}) {
  const identity = await verifyFirebaseToken(input.idToken);
  const challengeId = input.challengeId.trim();
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(challengeId) || !/^\d{6}$/.test(input.code.trim())) {
    throw new Error("Der Anmeldecode ist ungültig.");
  }
  const path =
    `staffSecurityChallenges/${encodeURIComponent(identity.uid)}/${encodeURIComponent(challengeId)}`;
  const challenge = await mutateAdminRecord<LoginChallenge>(path, (current) => {
    if (
      !current ||
      current.uid !== identity.uid ||
      current.expiresAt <= Date.now() ||
      current.attempts >= MAX_CODE_ATTEMPTS
    ) {
      throw new Error("Der Anmeldecode ist abgelaufen oder gesperrt. Bitte starte die Anmeldung erneut.");
    }
    const matches = matchesCodeHash(current.codeHash, challengeId, input.code.trim());
    if (current.state === "verified") {
      if (!matches) throw new Error("Der Anmeldecode ist ungültig.");
      return current;
    }
    if (current.state !== "pending") {
      throw new Error("Der Anmeldecode ist abgelaufen oder gesperrt. Bitte starte die Anmeldung erneut.");
    }
    if (!matches) return { ...current, attempts: current.attempts + 1 };
    return { ...current, state: "verified", attempts: current.attempts + 1 };
  });
  if (challenge.state !== "verified" && challenge.state !== "completed") {
    throw new Error("Der Anmeldecode stimmt nicht. Bitte prüfe ihn und versuche es erneut.");
  }
  return issueChallengeSession(
    identity.uid,
    challengeId,
    challenge.state === "completed" ? challenge.trustMode || input.trustMode : input.trustMode,
  );
}

export async function listStaffDevices(idToken: string) {
  const identity = await requireActiveDevice(idToken);
  const data = await readAdminRecord<Record<string, DeviceRecord>>(
    `staffSecurityDevices/${encodeURIComponent(identity.uid)}`,
  );
  return Object.values(data || {})
    .filter((device) => device && typeof device.deviceId === "string")
    .map((device) => ({
      deviceId: device.deviceId,
      label: cleanDeviceLabel(device.label || ""),
      createdAt: Number(device.createdAt) || 0,
      lastSeenAt: Number(device.lastSeenAt) || 0,
      expiresAt: typeof device.expiresAt === "number" ? device.expiresAt : null,
      revokedAt: typeof device.revokedAt === "number" ? device.revokedAt : null,
    }))
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

export async function revokeStaffDevice(idToken: string, deviceIdValue: string) {
  const identity = await requireActiveDevice(idToken);
  const deviceId = safeDeviceId(deviceIdValue);
  const path =
    `staffSecurityDevices/${encodeURIComponent(identity.uid)}/${encodeURIComponent(deviceId)}`;
  await mutateAdminRecord<DeviceRecord>(path, (current) => {
    if (!current || current.deviceId !== deviceId) {
      throw new Error("Dieses Gerät ist nicht in deinem Konto gespeichert.");
    }
    return { ...current, revokedAt: current.revokedAt || Date.now() };
  });
  return { revokedDeviceId: deviceId, currentDeviceRevoked: identity.deviceId === deviceId };
}

export async function listStaffDeviceApprovalRequests(idToken: string) {
  const identity = await requireActiveDevice(idToken);
  const data = await readAdminRecord<Record<string, LoginChallenge>>(
    `staffSecurityChallenges/${encodeURIComponent(identity.uid)}`,
  );
  const now = Date.now();
  return Object.entries(data || {})
    .filter(([, challenge]) =>
      challenge?.state === "pending" &&
      challenge.expiresAt > now &&
      challenge.deviceId !== identity.deviceId,
    )
    .slice(0, 20)
    .map(([challengeId, challenge]) => ({
      challengeId,
      deviceLabel: cleanDeviceLabel(challenge.deviceLabel),
      createdAt: challenge.createdAt,
      expiresAt: challenge.expiresAt,
    }));
}

export async function approveStaffDeviceRequest(idToken: string, challengeIdValue: string) {
  const identity = await requireActiveDevice(idToken);
  const challengeId = challengeIdValue.trim();
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(challengeId)) {
    throw new Error("Die Geräteanfrage ist ungültig.");
  }
  const path =
    `staffSecurityChallenges/${encodeURIComponent(identity.uid)}/${encodeURIComponent(challengeId)}`;
  await mutateAdminRecord<LoginChallenge>(path, (challenge) => {
    if (
      !challenge ||
      challenge.uid !== identity.uid ||
      challenge.expiresAt <= Date.now() ||
      challenge.state !== "pending" ||
      challenge.deviceId === identity.deviceId
    ) {
      throw new Error("Diese Geräteanfrage ist abgelaufen oder wurde bereits bearbeitet.");
    }
    return {
      ...challenge,
      state: "approved",
      approvedAt: Date.now(),
      approvedBy: identity.device.deviceId,
    };
  });
  return { ok: true };
}

export async function pollStaffDeviceApproval(input: {
  idToken: string;
  challengeId: string;
  deviceId: string;
  trustMode: "30d" | "manual";
}) {
  const identity = await verifyFirebaseToken(input.idToken);
  const challengeId = input.challengeId.trim();
  const deviceId = safeDeviceId(input.deviceId);
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(challengeId)) {
    throw new Error("Die Geräteanfrage ist ungültig.");
  }
  if (!rateLimitChallenge(`${identity.uid}:${challengeId}`)) {
    throw new Error("Zu viele Statusabfragen. Bitte warte kurz.");
  }
  const path =
    `staffSecurityChallenges/${encodeURIComponent(identity.uid)}/${encodeURIComponent(challengeId)}`;
  const challenge = await readAdminRecord<LoginChallenge>(path);
  if (
    !challenge ||
    challenge.uid !== identity.uid ||
    challenge.deviceId !== deviceId ||
    challenge.expiresAt <= Date.now()
  ) {
    throw new Error("Diese Geräteanfrage ist abgelaufen. Bitte starte die Anmeldung erneut.");
  }
  if (challenge.state === "pending") return { approved: false as const };
  const session = await issueChallengeSession(
    identity.uid,
    challengeId,
    challenge.state === "completed" ? challenge.trustMode || input.trustMode : input.trustMode,
  );
  return { approved: true as const, ...session };
}
