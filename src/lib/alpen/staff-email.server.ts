import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { getRequest } from "@tanstack/react-start/server";
import { GoogleAuth } from "google-auth-library";
import { SITE } from "@/lib/alpen/site";
import {
  dateInZurich,
  isStaffInactive,
  staffActivityBaselineAfterAbsences,
  staffInactivityThreshold,
} from "@/lib/alpen/staff-inactivity";
import { STAFF_PASSWORD_RESET_COOLDOWN_MS } from "./staff-email-cooldown.ts";
import {
  canManageStaffEmailSetup,
  isNewStaffAccountAwaitingPasswordSetup,
  normalizeRecoveryEmail,
  normalizeStaffEmail,
} from "./staff-account-flow.ts";
import {
  readStaffSetupRecordWithCredentialFallback,
  staffSetupDatabaseRequest,
  type StaffSetupDatabaseCredential,
  type StaffSetupDatabaseQuery,
} from "./staff-email-database.ts";
import {
  renderStaffEmail,
  type StaffEmailKind,
  type StaffInactivityEmailContext,
} from "./staff-email-template.ts";

type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

type IdentityErrorPayload = {
  error?: {
    message?: string;
  };
};

type IdentityLookup = {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
};

type RateBucket = {
  count: number;
  resetAt: number;
};

const PROJECT_ID = new URL(SITE.fb).hostname.split("-default-rtdb")[0];
const rateBuckets = new Map<string, RateBucket>();
let googleAuth: GoogleAuth | null = null;

class FirebaseActionError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "FirebaseActionError";
  }
}

class FirebaseSetupDatabaseError extends Error {
  constructor(readonly status: number) {
    super(`Der Einrichtungsstatus des Staff-Kontos konnte nicht sicher geprüft werden (Firebase HTTP ${status}).`);
    this.name = "FirebaseSetupDatabaseError";
  }
}

function getServiceAccount(): ServiceAccount {
  const raw = process.env.FIREBASE_EMAIL_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Der E-Mail-Dienst ist noch nicht vollständig eingerichtet.");

  let credentials: Partial<ServiceAccount>;
  try {
    credentials = JSON.parse(raw) as Partial<ServiceAccount>;
  } catch {
    throw new Error("Die Firebase-E-Mail-Konfiguration ist ungültig.");
  }

  if (
    credentials.project_id !== PROJECT_ID ||
    typeof credentials.client_email !== "string" ||
    typeof credentials.private_key !== "string"
  ) {
    throw new Error("Die Firebase-E-Mail-Konfiguration passt nicht zum Projekt.");
  }
  return credentials as ServiceAccount;
}

function getGoogleAuth() {
  if (!googleAuth) {
    googleAuth = new GoogleAuth({
      credentials: getServiceAccount(),
      scopes: [
        "https://www.googleapis.com/auth/cloud-platform",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/firebase.database",
      ],
    });
  }
  return googleAuth;
}

export async function getAccessToken() {
  const client = await getGoogleAuth().getClient();
  const result = await client.getAccessToken();
  if (!result.token) throw new Error("Firebase konnte keinen sicheren E-Mail-Zugriff erteilen.");
  return result.token;
}

export function getClientIp() {
  const request = getRequest();
  const candidate =
    request?.headers.get("x-real-ip")?.trim() ||
    request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (candidate && isIP(candidate)) return candidate;
  if (process.env.NODE_ENV !== "production") return "127.0.0.1";
  throw new Error("Die Anfrage konnte nicht sicher zugeordnet werden. Bitte versuche es erneut.");
}

function hashKey(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 40);
}

function consumeRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  for (const [bucketKey, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(bucketKey);
  }
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function allowEmailRequest(email: string, ip: string, uid?: string) {
  const recipientKey = `recipient:${hashKey(email)}`;
  const ipKey = `ip:${hashKey(ip)}`;
  const dailyKey = `daily:${new Date().toISOString().slice(0, 10)}`;
  const userKey = uid ? `uid:${hashKey(uid)}` : "";
  const hour = 60 * 60 * 1000;

  if (!consumeRateLimit(dailyKey, 80, 24 * hour)) return false;
  if (!consumeRateLimit(ipKey, 8, 15 * 60 * 1000)) return false;
  if (!consumeRateLimit(recipientKey, 3, hour)) return false;
  return !userKey || consumeRateLimit(userKey, 3, hour);
}

function allowPasswordResetRequest(email: string, ip: string) {
  if (!allowEmailRequest(email, ip)) return false;
  return consumeRateLimit(`password-reset:${hashKey(email)}`, 1, STAFF_PASSWORD_RESET_COOLDOWN_MS);
}

function allowEmailTemplateTest(email: string, uid: string, ip: string) {
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const dailyKey = `daily:${new Date().toISOString().slice(0, 10)}`;
  return consumeRateLimit(dailyKey, 80, day)
    && consumeRateLimit(`ip:${hashKey(ip)}`, 8, 15 * 60 * 1000)
    && consumeRateLimit(`email-test:${hashKey(uid)}`, 8, hour)
    && consumeRateLimit(`email-test-recipient:${hashKey(email)}`, 8, hour);
}

function publicFirebaseActionError(error: FirebaseActionError) {
  if (error.code === "EMAIL_EXISTS") {
    return new Error("Diese E-Mail-Adresse ist bereits einem anderen Firebase-Konto zugeordnet.");
  }
  if (error.code === "TOO_MANY_ATTEMPTS_TRY_LATER") {
    return new Error("Zu viele Versuche. Bitte warte kurz und versuche es erneut.");
  }
  if (error.code === "INVALID_ID_TOKEN" || error.code === "USER_NOT_FOUND") {
    return new Error("Bitte melde dich erneut an und versuche es noch einmal.");
  }
  console.error("[Staff-E-Mail] Firebase-Aktionslink fehlgeschlagen.", error.code);
  return new Error(
    "Der Bestätigungslink konnte nicht erstellt werden. Bitte versuche es später erneut.",
  );
}

async function requestFirebaseActionLink(body: Record<string, string | boolean>): Promise<string> {
  const accessToken = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(SITE.fbKey)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...body,
          returnOobLink: true,
          targetProjectId: PROJECT_ID,
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    throw new Error(
      "Firebase konnte den Aktionslink gerade nicht erstellen. Bitte versuche es später erneut.",
    );
  }
  const payload = (await response.json()) as IdentityErrorPayload & { oobLink?: string };
  if (!response.ok) {
    const code = payload.error?.message?.split(/\s|:/, 1)[0] || "FIREBASE_ERROR";
    throw new FirebaseActionError(code);
  }
  if (typeof payload.oobLink !== "string") {
    throw new Error("Firebase hat keinen Bestätigungslink zurückgegeben.");
  }

  const link = new URL(payload.oobLink);
  if (
    link.protocol !== "https:" ||
    link.hostname !== `${PROJECT_ID}.firebaseapp.com` ||
    !link.searchParams.has("oobCode")
  ) {
    throw new Error("Firebase hat einen ungültigen Bestätigungslink zurückgegeben.");
  }
  return link.toString();
}

export async function sendWithResend(
  kind: StaffEmailKind,
  email: string,
  actionUrl: string,
  inactivity?: StaffInactivityEmailContext,
  testMode = false,
) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Der E-Mail-Versand ist noch nicht vollständig eingerichtet.");
  const from = process.env.ALPEN_EMAIL_FROM || "AlpenSMP <no-reply@alpensmp.net>";
  const template = renderStaffEmail({ kind, actionUrl, email, inactivity, testMode });
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: template.subject,
        html: template.html,
        text: template.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error(
      "Der E-Mail-Dienst ist gerade nicht erreichbar. Bitte versuche es später erneut.",
    );
  }
  if (!response.ok) {
    console.error("[Staff-E-Mail] Resend-Versand fehlgeschlagen.", response.status);
    throw new Error(
      "Die E-Mail konnte gerade nicht gesendet werden. Bitte versuche es später erneut.",
    );
  }
}

export async function sendStaffPasswordReset(emailValue: string) {
  const email = normalizeStaffEmail(emailValue);
  const ip = getClientIp();
  if (!allowPasswordResetRequest(email, ip)) return;

  await sendPasswordResetLink(email, ip, true);
}

async function sendPasswordResetLink(
  email: string,
  ip: string,
  hideMissingUser: boolean,
  kind: "password-reset" | "staff-invitation" = "password-reset",
) {
  try {
    const actionUrl = await requestFirebaseActionLink({
      requestType: "PASSWORD_RESET",
      email,
      continueUrl: SITE.staff,
      userIp: ip,
    });
    await sendWithResend(kind, email, actionUrl);
  } catch (error) {
    if (hideMissingUser && error instanceof FirebaseActionError && error.code === "EMAIL_NOT_FOUND") return;
    if (error instanceof FirebaseActionError) throw publicFirebaseActionError(error);
    throw error;
  }
}

export async function setStaffEmailAndSendSetupLink(input: {
  idToken: string;
  username: string;
  email: string;
  rollbackOnSendFailure?: boolean;
}) {
  const username = input.username.trim().toLowerCase().replace(/\s+/g, "");
  if (!/^[a-z0-9._-]{2,24}$/.test(username)) {
    throw new Error("Der Teamname ist ungültig.");
  }
  const email = normalizeRecoveryEmail(input.email);
  const actor = await lookupFirebaseUser(input.idToken);
  if (!actor.emailVerified) throw new Error("Bitte melde dich erneut an.");

  const actorLinkPath = `staffByUid/${encodeURIComponent(actor.uid)}`;
  let databaseCredential: StaffSetupDatabaseCredential = {
    kind: "firebase-id-token",
    token: input.idToken,
  };
  let actorLink: unknown;
  try {
    actorLink = await readStaffSetupRecord(actorLinkPath, databaseCredential, true);
  } catch (error) {
    if (
      !(error instanceof FirebaseSetupDatabaseError) ||
      (error.status !== 401 && error.status !== 403)
    ) {
      throw error;
    }
    databaseCredential = { kind: "oauth-access-token", token: await getAccessToken() };
    actorLink = await readStaffSetupRecord(actorLinkPath, databaseCredential);
  }
  if (!isRecord(actorLink) || typeof actorLink.username !== "string") {
    throw new Error("Nur ein aktives Owner- oder Buildmanager-Konto darf diese Einrichtung ausführen.");
  }
  const actorUsername = actorLink.username.toLowerCase();
  const actorAccount = await readStaffSetupRecord(
    `staffUsers/${encodeURIComponent(actorUsername)}`,
    databaseCredential,
  );
  if (
    !/^[a-z0-9._-]{2,24}$/i.test(actorUsername) ||
    !isRecord(actorAccount) ||
    actorAccount.uid !== actor.uid ||
    actorAccount.role !== actorLink.role ||
    actorAccount.disabled === true ||
    actorLink.disabled === true ||
    (
      actorAccount.ownerUntil != null &&
      (!Number.isFinite(Number(actorAccount.ownerUntil)) || Number(actorAccount.ownerUntil) <= Date.now())
    )
  ) {
    throw new Error("Nur ein aktives Owner- oder Buildmanager-Konto darf diese Einrichtung ausführen.");
  }

  const targetAccount = await readStaffSetupRecord(
    `staffUsers/${encodeURIComponent(username)}`,
    databaseCredential,
  );
  if (!isRecord(targetAccount) || typeof targetAccount.uid !== "string" || typeof targetAccount.role !== "string") {
    throw new Error("Das Staff-Konto ist unvollständig und kann nicht eingerichtet werden.");
  }
  const targetLink = await readStaffSetupRecord(
    `staffByUid/${encodeURIComponent(targetAccount.uid)}`,
    databaseCredential,
  );
  if (
    !isRecord(targetLink) ||
    targetLink.username !== username ||
    targetLink.role !== targetAccount.role ||
    targetLink.disabled === true ||
    targetAccount.disabled === true
  ) {
    throw new Error("Das Staff-Konto ist pausiert oder nicht sicher verknüpft.");
  }
  if (
    !canManageStaffEmailSetup({
      actorRole: typeof actorLink.role === "string" ? actorLink.role : undefined,
      actorAccountRole: typeof actorAccount.role === "string" ? actorAccount.role : undefined,
      targetRole: targetAccount.role,
    })
  ) {
    throw new Error("Du darfst dieses Staff-Konto nicht einrichten.");
  }
  if (actorUsername === username) {
    throw new Error("Du kannst deine eigene E-Mail nicht über diese Einrichtung ändern.");
  }

  const ip = getClientIp();
  if (!allowPasswordResetRequest(email, ip)) {
    throw new Error("Zu viele Passwort-Link-Anfragen. Bitte warte eine Minute und versuche es erneut.");
  }

  const accountPath = `staffUsers/${encodeURIComponent(username)}`;
  const linkPath = `staffByUid/${encodeURIComponent(targetAccount.uid)}`;
  const previousAccount = {
    email: targetAccount.email ?? null,
    mustChangePw: targetAccount.mustChangePw ?? null,
    passwordSetupPending: targetAccount.passwordSetupPending ?? null,
  };
  const previousLinkEmail = targetLink.email ?? null;
  const accessToken = databaseCredential.kind === "oauth-access-token"
    ? databaseCredential.token
    : await getAccessToken();

  await patchStaffSetupRecord(
    accountPath,
    { email, mustChangePw: false, passwordSetupPending: true },
    databaseCredential,
  );
  try {
    await patchStaffSetupRecord(linkPath, { email }, databaseCredential);
  } catch (error) {
    const rollbackError = await patchStaffSetupRecord(accountPath, previousAccount, databaseCredential)
      .then(() => "")
      .catch((rollback) => rollback instanceof Error ? rollback.message : "unbekannter Fehler");
    if (rollbackError) {
      throw new Error(`E-Mail konnte nicht gespeichert werden; die Wiederherstellung schlug ebenfalls fehl (${rollbackError}).`);
    }
    throw error;
  }

  try {
    await updateFirebaseAccountForPasswordSetup(targetAccount.uid, email, accessToken);
  } catch (error) {
    const rollbackErrors: string[] = [];
    try {
      await patchStaffSetupRecord(accountPath, previousAccount, databaseCredential);
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError instanceof Error ? rollbackError.message : "Teamkonto");
    }
    try {
      await patchStaffSetupRecord(linkPath, { email: previousLinkEmail }, databaseCredential);
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError instanceof Error ? rollbackError.message : "UID-Verknüpfung");
    }
    if (rollbackErrors.length) {
      throw new Error(
        `Firebase konnte die Konto-Einrichtung nicht vorbereiten (${error instanceof Error ? error.message : "unbekannter Fehler"}). Die Datenbank-Wiederherstellung schlug ebenfalls fehl (${rollbackErrors.join(", ")}).`,
      );
    }
    throw error;
  }

  try {
    await sendPasswordResetLink(email, ip, false, "staff-invitation");
  } catch (error) {
    if (input.rollbackOnSendFailure) {
      throw new Error(
        `Der Passwort-Link konnte nicht gesendet werden: ${error instanceof Error ? error.message : "unbekannter Fehler"}.`,
      );
    }
    throw new Error(
      `E-Mail-Adresse ist gespeichert. Der Passwort-Link konnte nicht gesendet werden: ${error instanceof Error ? error.message : "unbekannter Fehler"}. Du kannst ihn nach einer Minute erneut senden.`,
    );
  }
}

async function lookupFirebaseUser(idToken: string) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(SITE.fbKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const payload = (await response.json()) as IdentityLookup & IdentityErrorPayload;
  if (!response.ok) {
    const code = payload.error?.message?.split(/\s|:/, 1)[0] || "INVALID_ID_TOKEN";
    if (code === "INVALID_ID_TOKEN" || code === "USER_NOT_FOUND") {
      throw new Error("Bitte melde dich erneut an und versuche es noch einmal.");
    }
    throw new Error("Das Teamkonto konnte nicht sicher geprüft werden.");
  }
  const user = payload.users?.[0];
  if (!user?.localId || !user.email) {
    throw new Error("Das Teamkonto konnte nicht sicher geprüft werden.");
  }
  return {
    uid: user.localId,
    email: normalizeStaffEmail(user.email),
    emailVerified: user.emailVerified === true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function readStaffSetupRecord(
  path: string,
  credential: StaffSetupDatabaseCredential,
  suppressPermissionLog = false,
  query?: StaffSetupDatabaseQuery,
) {
  let response: Response;
  const request = staffSetupDatabaseRequest(SITE.fb, path, credential, query);
  try {
    response = await fetch(request.url, {
      headers: request.headers,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Der Einrichtungsstatus des Staff-Kontos konnte nicht sicher geprüft werden.");
  }
  if (!response.ok) {
    if (!suppressPermissionLog) {
      console.error("[Staff-E-Mail] Firebase-Einrichtungsstatus konnte nicht gelesen werden.", response.status);
    }
    throw new FirebaseSetupDatabaseError(response.status);
  }
  try {
    return await response.json() as unknown;
  } catch {
    throw new Error("Firebase lieferte einen ungültigen Einrichtungsstatus.");
  }
}

async function patchStaffSetupRecord(
  path: string,
  value: Record<string, unknown>,
  credential: StaffSetupDatabaseCredential,
) {
  let response: Response;
  const request = staffSetupDatabaseRequest(SITE.fb, path, credential);
  try {
    response = await fetch(request.url, {
      method: "PATCH",
      headers: {
        ...request.headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Firebase konnte die Staff-Einrichtung nicht speichern.");
  }
  if (!response.ok) {
    console.error("[Staff-E-Mail] Firebase-Einrichtung konnte nicht gespeichert werden.", response.status);
    throw new Error("Firebase konnte die Staff-Einrichtung nicht speichern.");
  }
}

async function updateFirebaseAccountForPasswordSetup(
  uid: string,
  email: string,
  accessToken: string,
) {
  let response: Response;
  try {
    response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/accounts:update`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          localId: uid,
          email,
          emailVerified: true,
          password: randomBytes(32).toString("base64url"),
          validSince: String(Math.floor(Date.now() / 1000)),
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    throw new Error("Firebase konnte die sichere Passwort-Einrichtung nicht vorbereiten.");
  }
  if (!response.ok) {
    let code = "FIREBASE_ERROR";
    try {
      const payload = await response.json() as IdentityErrorPayload;
      code = payload.error?.message?.split(/\s|:/, 1)[0] || code;
    } catch {
      // Keep the generic Firebase error code when the response is not JSON.
    }
    if (code === "EMAIL_EXISTS") {
      throw new Error("Diese E-Mail-Adresse ist bereits einem anderen Firebase-Konto zugeordnet.");
    }
    if (code === "INSUFFICIENT_PERMISSION" || response.status === 403 || response.status === 401) {
      console.error("[Staff-E-Mail] Firebase-Konto-Aktualisierung wurde abgelehnt.", response.status);
      throw new Error(
        "Die sichere Konto-Einrichtung ist serverseitig nicht berechtigt. Bitte dem Firebase-E-Mail-Servicekonto die Identity-Platform-Berechtigung firebaseauth.users.update geben.",
      );
    }
    console.error("[Staff-E-Mail] Firebase-Konto konnte nicht aktualisiert werden.", response.status, code);
    throw new Error("Firebase konnte die sichere Passwort-Einrichtung nicht vorbereiten.");
  }
}

async function isAwaitingFirstPasswordSetup(uid: string, idToken: string) {
  const firebaseCredential: StaffSetupDatabaseCredential = {
    kind: "firebase-id-token",
    token: idToken,
  };
  let ownerAccount: unknown;
  try {
    ownerAccount = await readStaffSetupRecord("staffUsers/owner", firebaseCredential, true);
  } catch (error) {
    if (
      !(error instanceof FirebaseSetupDatabaseError) ||
      (error.status !== 401 && error.status !== 403)
    ) {
      throw error;
    }
  }
  if (
    isRecord(ownerAccount) &&
    ownerAccount.uid === uid &&
    ownerAccount.role === "owner" &&
    ownerAccount.disabled !== true
  ) {
    return isNewStaffAccountAwaitingPasswordSetup({
      uid,
      accountUid: ownerAccount.uid,
      role: ownerAccount.role,
      accountRole: ownerAccount.role,
      mustChangePw: ownerAccount.mustChangePw === true,
      disabled: ownerAccount.disabled === true,
      linkedDisabled: false,
    });
  }

  let serviceCredential: StaffSetupDatabaseCredential | undefined;
  const getServiceCredential = async () => {
    if (!serviceCredential) {
      serviceCredential = { kind: "oauth-access-token", token: await getAccessToken() };
    }
    return serviceCredential;
  };
  let credential: StaffSetupDatabaseCredential = firebaseCredential;
  const readSetupRecord = async (path: string) => {
    const result = await readStaffSetupRecordWithCredentialFallback(
      (candidate) =>
        readStaffSetupRecord(
          path,
          candidate,
          candidate.kind === "firebase-id-token",
        ),
      credential,
      async () => credential.kind === "firebase-id-token" ? getServiceCredential() : firebaseCredential,
    );
    credential = result.credential;
    return result.record;
  };
  const link = await readSetupRecord(`staffByUid/${encodeURIComponent(uid)}`);
  if (!isRecord(link) || typeof link.username !== "string" || !/^[a-z0-9._-]{2,24}$/i.test(link.username)) {
    throw new Error("Das Staff-Konto ist keiner aktiven Teamzuordnung zugeordnet.");
  }
  const username = encodeURIComponent(link.username);
  const account = await readSetupRecord(`staffUsers/${username}`);
  if (!isRecord(account) || typeof link.role !== "string" || typeof account.role !== "string") {
    throw new Error("Der Einrichtungsstatus des Staff-Kontos ist ungültig.");
  }
  return isNewStaffAccountAwaitingPasswordSetup({
    uid,
    accountUid: typeof account.uid === "string" ? account.uid : undefined,
    role: link.role,
    accountRole: account.role,
    mustChangePw: account.mustChangePw === true,
    disabled: account.disabled === true,
    linkedDisabled: link.disabled === true,
  });
}

export async function sendStaffEmailVerification(input: {
  idToken: string;
  expectedUid: string;
  newEmail: string;
}) {
  const targetEmail = normalizeRecoveryEmail(input.newEmail);
  const user = await lookupFirebaseUser(input.idToken);
  if (user.uid !== input.expectedUid) {
    throw new Error("Der angemeldete Account hat sich geändert. Bitte melde dich erneut an.");
  }
  if (user.email === targetEmail && user.emailVerified) {
    return { email: targetEmail, alreadyVerified: true, firstPasswordSetupRequired: false };
  }

  const firstPasswordSetupRequired = await isAwaitingFirstPasswordSetup(user.uid, input.idToken);
  const ip = getClientIp();
  if (!allowEmailRequest(targetEmail, ip, user.uid)) {
    throw new Error("Zu viele E-Mail-Anfragen. Bitte warte eine Weile und versuche es erneut.");
  }

  const requestType = user.email === targetEmail ? "VERIFY_EMAIL" : "VERIFY_AND_CHANGE_EMAIL";
  const continueUrl = new URL(SITE.staff);
  if (firstPasswordSetupRequired) continueUrl.searchParams.set("staffSetup", "verified");
  let actionUrl: string;
  try {
    actionUrl = await requestFirebaseActionLink({
      requestType,
      email: user.email,
      idToken: input.idToken,
      ...(requestType === "VERIFY_AND_CHANGE_EMAIL" ? { newEmail: targetEmail } : {}),
      continueUrl: continueUrl.toString(),
    });
  } catch (error) {
    if (error instanceof FirebaseActionError) throw publicFirebaseActionError(error);
    throw error;
  }
  await sendWithResend("email-verification", targetEmail, actionUrl);
  return { email: targetEmail, alreadyVerified: false, firstPasswordSetupRequired };
}

export async function sendStaffInactivityReminder(input: {
  idToken: string;
  username: string;
}) {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{2,24}$/.test(username)) {
    throw new Error("Der Teamname ist ungültig.");
  }

  const actor = await lookupFirebaseUser(input.idToken);
  if (!actor.emailVerified) throw new Error("Bitte melde dich erneut an.");

  const firebaseCredential: StaffSetupDatabaseCredential = {
    kind: "firebase-id-token",
    token: input.idToken,
  };
  let serviceCredential: StaffSetupDatabaseCredential | undefined;
  const getServiceCredential = async () => {
    if (!serviceCredential) {
      serviceCredential = { kind: "oauth-access-token", token: await getAccessToken() };
    }
    return serviceCredential;
  };
  let credential: StaffSetupDatabaseCredential = firebaseCredential;
  const readRecord = async (path: string, query?: StaffSetupDatabaseQuery) => {
    const result = await readStaffSetupRecordWithCredentialFallback(
      (candidate) =>
        readStaffSetupRecord(
          path,
          candidate,
          candidate.kind === "firebase-id-token",
          query,
        ),
      credential,
      async () => credential.kind === "firebase-id-token" ? getServiceCredential() : firebaseCredential,
    );
    credential = result.credential;
    return result.record;
  };
  const actorLink = await readRecord(`staffByUid/${encodeURIComponent(actor.uid)}`);
  if (!isRecord(actorLink) || typeof actorLink.username !== "string") {
    throw new Error("Nur ein aktiver Owner oder Buildmanager darf Inaktivitätserinnerungen senden.");
  }
  const actorUsername = actorLink.username.toLowerCase();
  const actorAccount = await readRecord(`staffUsers/${encodeURIComponent(actorUsername)}`);
  const actorRole = isRecord(actorAccount) ? actorAccount.role : undefined;
  if (
    !/^[a-z0-9._-]{2,24}$/.test(actorUsername)
    || !isRecord(actorAccount)
    || actorAccount.uid !== actor.uid
    || (actorRole !== "owner" && actorRole !== "buildmanager")
    || actorLink.role !== actorRole
    || actorAccount.disabled === true
    || actorLink.disabled === true
    || (
      actorRole === "owner" &&
      actorAccount.ownerUntil != null
      && (!Number.isFinite(Number(actorAccount.ownerUntil)) || Number(actorAccount.ownerUntil) <= Date.now())
    )
  ) {
    throw new Error("Nur ein aktiver Owner oder Buildmanager darf Inaktivitätserinnerungen senden.");
  }
  const selfRequested = actorUsername === username;

  const targetAccount = await readRecord(`staffUsers/${encodeURIComponent(username)}`);
  if (
    !isRecord(targetAccount)
    || typeof targetAccount.uid !== "string"
    || targetAccount.disabled === true
    || typeof targetAccount.role !== "string"
    || typeof targetAccount.email !== "string"
  ) {
    throw new Error("Das Teamkonto ist pausiert oder besitzt keine gültige persönliche E-Mail-Adresse.");
  }
  if (!canManageStaffEmailSetup({
    actorRole,
    actorAccountRole: actorRole,
    targetRole: targetAccount.role,
  })) {
    throw new Error("Buildmanager dürfen Inaktivitätserinnerungen nur an Builder senden.");
  }
  const targetLink = await readRecord(`staffByUid/${encodeURIComponent(targetAccount.uid)}`);
  if (
    !isRecord(targetLink)
    || targetLink.username !== username
    || targetLink.role !== targetAccount.role
    || targetLink.disabled === true
    || targetLink.email !== targetAccount.email
  ) {
    throw new Error("Das Teamkonto ist pausiert oder nicht sicher verknüpft.");
  }

  const directory = await readRecord(`staffDirectory/${encodeURIComponent(username)}`);
  if (
    !isRecord(directory)
    || directory.disabled === true
    || directory.role !== targetAccount.role
  ) {
    throw new Error("Der Aktivitätsstatus des Teamkontos konnte nicht sicher geprüft werden.");
  }
  const presence = await readRecord(`presence/${encodeURIComponent(username)}`);
  const lastSeen = isRecord(presence) ? presence.lastSeen : undefined;
  const thresholdDays = staffInactivityThreshold(
    directory.lateDays,
    targetAccount.lateDaysVersion,
  );
  const now = Date.now();
  const absenceQuery = actorRole === "buildmanager"
    ? { orderByChild: "by", equalTo: username }
    : undefined;
  const absences = await readRecord("absences", absenceQuery);
  const absencePeriods = isRecord(absences)
    ? Object.values(absences)
        .filter((absence) => isRecord(absence) && absence.by === username)
        .map((absence) => ({
          from: isRecord(absence) ? absence.from : undefined,
          until: isRecord(absence) ? absence.until : undefined,
        }))
    : [];
  const activity = staffActivityBaselineAfterAbsences(lastSeen, absencePeriods, now);
  if (!selfRequested && !isStaffInactive(activity.timestamp, thresholdDays, now)) {
    throw new Error("Das Teammitglied ist inzwischen wieder aktiv; es wurde keine E-Mail gesendet.");
  }

  const today = dateInZurich(now);
  const isAbsent = isRecord(absences)
    && Object.values(absences).some((absence) => (
      isRecord(absence)
      && absence.by === username
      && typeof absence.from === "string"
      && typeof absence.until === "string"
      && absence.from <= today
      && today <= absence.until
    ));
  if (!selfRequested && isAbsent) {
    throw new Error("Das Teammitglied ist aktuell als abwesend eingetragen; es wurde keine E-Mail gesendet.");
  }

  const email = normalizeRecoveryEmail(targetAccount.email);
  const ip = getClientIp();
  if (!allowEmailRequest(email, ip, actor.uid)) {
    throw new Error("Zu viele E-Mail-Anfragen. Bitte warte eine Weile und versuche es erneut.");
  }

  const validLastSeen = typeof lastSeen === "number" && Number.isFinite(lastSeen) && lastSeen > 0;
  const absenceResetDate = activity.resumedAt === null
    ? null
    : new Intl.DateTimeFormat("de-DE", {
        dateStyle: "medium",
        timeZone: "Europe/Zurich",
      }).format(activity.resumedAt);
  const inactivity: StaffInactivityEmailContext = {
    memberName: typeof directory.displayName === "string" && directory.displayName.trim()
      ? directory.displayName.trim()
      : username,
    inactiveDays: activity.timestamp !== null
      ? Math.max(0, Math.floor((now - activity.timestamp) / 86_400_000))
      : null,
    thresholdDays,
    selfRequested,
    absenceResetDate,
    lastSeenLabel: validLastSeen
      ? new Intl.DateTimeFormat("de-DE", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Europe/Berlin",
        }).format(lastSeen)
      : "",
  };
  await sendWithResend("staff-inactivity", email, SITE.staff, inactivity);
}

export async function sendStaffEmailTemplateTest(input: {
  idToken: string;
  kind: StaffEmailKind;
}) {
  const actor = await lookupFirebaseUser(input.idToken);
  if (!actor.emailVerified) throw new Error("Bitte melde dich erneut an.");

  let credential: StaffSetupDatabaseCredential = {
    kind: "firebase-id-token",
    token: input.idToken,
  };
  let serviceCredential: StaffSetupDatabaseCredential | undefined;
  const readRecord = async (path: string) => {
    const result = await readStaffSetupRecordWithCredentialFallback(
      (candidate) =>
        readStaffSetupRecord(
          path,
          candidate,
          candidate.kind === "firebase-id-token",
        ),
      credential,
      async () => {
        if (!serviceCredential) {
          serviceCredential = { kind: "oauth-access-token", token: await getAccessToken() };
        }
        return credential.kind === "firebase-id-token"
          ? serviceCredential
          : { kind: "firebase-id-token", token: input.idToken };
      },
    );
    credential = result.credential;
    return result.record;
  };

  const actorLink = await readRecord(`staffByUid/${encodeURIComponent(actor.uid)}`);
  const username = isRecord(actorLink) && typeof actorLink.username === "string"
    ? actorLink.username.toLowerCase()
    : "";
  const account = username
    ? await readRecord(`staffUsers/${encodeURIComponent(username)}`)
    : null;
  if (
    !/^[a-z0-9._-]{2,24}$/.test(username)
    || !isRecord(actorLink)
    || actorLink.role !== "owner"
    || actorLink.disabled === true
    || !isRecord(account)
    || account.uid !== actor.uid
    || account.role !== "owner"
    || account.disabled === true
    || (
      account.ownerUntil != null
      && (!Number.isFinite(Number(account.ownerUntil)) || Number(account.ownerUntil) <= Date.now())
    )
  ) {
    throw new Error("Nur ein aktiver Owner darf E-Mail-Testnachrichten senden.");
  }

  const email = normalizeRecoveryEmail(actor.email);
  const ip = getClientIp();
  if (!allowEmailTemplateTest(email, actor.uid, ip)) {
    throw new Error("Zu viele Test-E-Mails. Bitte warte eine Weile und versuche es erneut.");
  }

  const now = Date.now();
  const inactivity: StaffInactivityEmailContext = {
    memberName: "Beispiel-Teammitglied",
    inactiveDays: 5,
    thresholdDays: 3,
    selfRequested: false,
    absenceResetDate: null,
    lastSeenLabel: new Intl.DateTimeFormat("de-DE", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Zurich",
    }).format(now - 5 * 86_400_000),
  };
  await sendWithResend(
    input.kind,
    email,
    SITE.staff,
    input.kind === "staff-inactivity" ? inactivity : undefined,
    true,
  );
  return { ok: true, sentTo: email };
}
