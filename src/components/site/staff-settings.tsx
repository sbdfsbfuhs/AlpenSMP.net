import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { StaffProfileAvatar } from "@/components/site/staff-profile-avatar";
import {
  acceptStaffDeviceRequest,
  loadStaffDeviceApprovalRequests,
  loadStaffDevices,
  removeStaffDevice,
  type StaffDeviceApprovalRequest,
  type StaffTrustedDevice,
} from "@/lib/alpen/staff-device-auth";
import {
  loginStaff,
  isStaffProfileAvatar,
  savePassword,
  saveStaffProfile,
  STAFF_PROFILE_COLORS,
  type StaffProfile,
  type StaffProfileColor,
  type StaffSession,
  writeSession,
} from "@/lib/alpen/staff";
import {
  ensureIdToken,
  requestOwnEmailVerification,
} from "@/lib/alpen/fb-auth";
import { securityJson } from "@/lib/alpen/security";
import { SITE } from "@/lib/alpen/site";

async function compressProfileAvatar(file: File) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Das Bild konnte nicht geöffnet werden. Bitte wähle eine gültige Bilddatei.");
  }
  try {
    if (bitmap.width > 8192 || bitmap.height > 8192) {
      throw new Error("Das Bild ist zu gross aufgelöst. Bitte wähle ein kleineres Bild.");
    }
    const edge = 128;
    const crop = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = edge;
    canvas.height = edge;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Das Bild konnte nicht vorbereitet werden.");
    context.fillStyle = "#18212b";
    context.fillRect(0, 0, edge, edge);
    context.drawImage(
      bitmap,
      (bitmap.width - crop) / 2,
      (bitmap.height - crop) / 2,
      crop,
      crop,
      0,
      0,
      edge,
      edge,
    );
    const avatar = canvas.toDataURL("image/jpeg", 0.78);
    if (!isStaffProfileAvatar(avatar))
      throw new Error("Das Profilbild konnte nicht klein genug gespeichert werden.");
    return avatar;
  } finally {
    bitmap.close();
  }
}

export function Settings({
  user,
  note,
  onProfileChange,
  onLogout,
}: {
  user: StaffSession;
  note: (text: string) => void;
  onProfileChange: (profile: StaffProfile) => void;
  onLogout: () => void;
}) {
  const [oldPw, setOld] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [oldMfaCode, setOldMfaCode] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailMfaCode, setEmailMfaCode] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [withdrawingConsent, setWithdrawingConsent] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState("");
  const [withdrawingWorldTime, setWithdrawingWorldTime] = useState(false);
  const [worldTimeWithdrawalError, setWorldTimeWithdrawalError] = useState("");
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [profileColor, setProfileColor] = useState<StaffProfileColor>(
    user.profileColor || STAFF_PROFILE_COLORS[0].value,
  );
  const [avatarData, setAvatarData] = useState(user.avatarData || "");
  const [avatarChange, setAvatarChange] = useState<string | null | undefined>();
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [trustedDevices, setTrustedDevices] = useState<StaffTrustedDevice[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<StaffDeviceApprovalRequest[]>([]);
  const [deviceBusy, setDeviceBusy] = useState("");
  const [deviceError, setDeviceError] = useState("");

  useEffect(() => {
    setDisplayName(user.displayName || "");
    setProfileColor(user.profileColor || STAFF_PROFILE_COLORS[0].value);
    setAvatarData(user.avatarData || "");
    setAvatarChange(undefined);
    setProfileError("");
    setAccountEmail("");
  }, [user.displayName, user.profileColor, user.avatarData, user.email]);

  useEffect(() => {
    let active = true;
    const refreshDevices = async () => {
      try {
        const idToken = await ensureIdToken();
        if (!idToken) throw new Error("Bitte melde dich erneut an.");
        const [devices, requests] = await Promise.all([
          loadStaffDevices(idToken),
          loadStaffDeviceApprovalRequests(idToken),
        ]);
        if (!active) return;
        setTrustedDevices(devices);
        setApprovalRequests(requests);
        setDeviceError("");
      } catch (error) {
        if (!active) return;
        setDeviceError(error instanceof Error ? error.message : "Gerätesicherheit konnte nicht geladen werden.");
      }
    };
    void refreshDevices();
    const timer = window.setInterval(() => void refreshDevices(), 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user.uid, user.staffDeviceId]);

  async function revokeDevice(deviceId: string) {
    if (!window.confirm("Dieses Gerät sofort widerrufen? Es verliert beim nächsten Datenzugriff den Staff-Zugang.")) return;
    setDeviceBusy(deviceId);
    setDeviceError("");
    try {
      const idToken = await ensureIdToken();
      if (!idToken) throw new Error("Bitte melde dich erneut an.");
      const result = await removeStaffDevice(idToken, deviceId);
      setTrustedDevices((current) => current.map((device) =>
        device.deviceId === result.revokedDeviceId
          ? { ...device, revokedAt: Date.now() }
          : device,
      ));
      if (result.currentDeviceRevoked) {
        writeSession(null);
        onLogout();
      }
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Gerät konnte nicht widerrufen werden.");
    } finally {
      setDeviceBusy("");
    }
  }

  async function approveDevice(challengeId: string) {
    setDeviceBusy(challengeId);
    setDeviceError("");
    try {
      const idToken = await ensureIdToken();
      if (!idToken) throw new Error("Bitte melde dich erneut an.");
      await acceptStaffDeviceRequest(idToken, challengeId);
      setApprovalRequests((current) => current.filter((request) => request.challengeId !== challengeId));
      note("Geräteanfrage bestätigt");
    } catch (error) {
      setDeviceError(error instanceof Error ? error.message : "Geräteanfrage konnte nicht bestätigt werden.");
    } finally {
      setDeviceBusy("");
    }
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileBusy(true);
    try {
      const profile = await saveStaffProfile(
        user.username,
        displayName,
        profileColor,
        avatarChange,
        user.minecraftName,
      );
      onProfileChange(profile);
      setAvatarChange(undefined);
      note("Profil gespeichert");
    } catch (err) {
      note(err instanceof Error ? err.message : "Profil konnte nicht gespeichert werden");
    } finally {
      setProfileBusy(false);
    }
  }

  async function chooseProfileAvatar(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setProfileError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProfileError("Bitte wähle ein PNG-, JPEG- oder WebP-Bild.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("Das Bild darf höchstens 5 MB gross sein.");
      return;
    }
    setAvatarBusy(true);
    try {
      const nextAvatar = await compressProfileAvatar(file);
      setAvatarData(nextAvatar);
      setAvatarChange(nextAvatar);
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : "Das Profilbild konnte nicht vorbereitet werden.",
      );
    } finally {
      setAvatarBusy(false);
    }
  }

  async function savePasswordChange(event: FormEvent) {
    event.preventDefault();
    if (!a) return note("Passwort fehlt");
    if (a !== b) return note("Stimmt nicht überein");
    let sessionWarning = "";
    try {
      const session = await loginStaff(user.email, oldPw, undefined, oldMfaCode);
      await savePassword(user.username, a);
      writeSession({ ...user, ...session, mustChangePw: false });
      sessionWarning = session.loginWarning || "";
      setOldMfaCode("");
    } catch (err) {
      return note(err instanceof Error ? err.message : "Altes Passwort falsch");
    }
    note(
      sessionWarning
        ? `Passwort geändert. ${sessionWarning}`
        : "Passwort geändert",
    );
  }

  async function verifyAccountEmail(event: FormEvent) {
    event.preventDefault();
    setEmailBusy(true);
    setEmailMessage("");
    setEmailError("");
    try {
      const result = await requestOwnEmailVerification(
        user.email,
        accountEmail,
        emailPassword,
        user.uid,
        emailMfaCode,
      );
      setEmailPassword("");
      setEmailMfaCode("");
      setAccountEmail("");
      setEmailMessage(
        result.alreadyVerified
          ? "Diese E-Mail-Adresse ist bereits verifiziert und kann für Anmeldung und Wiederherstellung verwendet werden."
          : `Bestätigungslink an ${result.email} gesendet. Bis zur Bestätigung bleibt ${user.email} deine Login-Adresse. Danach kannst du dich mit der neuen Adresse anmelden.`,
      );
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : "E-Mail konnte nicht verifiziert werden.");
    } finally {
      setEmailBusy(false);
    }
  }

  async function withdrawActivityConsent() {
    if (!window.confirm(
      "Aktivitäts-Einwilligung widerrufen? Website- und Minecraft-Historie werden gelöscht. Du wirst abgemeldet und brauchst für einen späteren Zugang eine neue Einwilligung.",
    )) return;
    setWithdrawingConsent(true);
    setWithdrawalError("");
    try {
      await securityJson<void>("/api/staff-activity/withdraw", { method: "POST" });
      writeSession(null);
      window.location.reload();
    } catch (error) {
      setWithdrawalError(error instanceof Error ? error.message : "Widerruf konnte nicht bestätigt werden.");
    } finally {
      setWithdrawingConsent(false);
    }
  }

  async function withdrawWorldTimeConsent() {
    if (!window.confirm(
      "Die Weltzeit-Freigabe widerrufen und gespeicherte Weltzeiten löschen? Du wirst abgemeldet. Für einen erneuten Zugang musst du die Freigabe wieder erteilen.",
    )) return;
    setWithdrawingWorldTime(true);
    setWorldTimeWithdrawalError("");
    try {
      const token = await ensureIdToken();
      if (!token) throw new Error("Bitte melde dich erneut an.");
      const response = await fetch(`${SITE.panelControlApi}/api/minecraft/staff-world-time/withdraw`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      const result = await response.json().catch(() => null) as { error?: unknown } | null;
      if (!response.ok) {
        throw new Error(
          typeof result?.error === "string" ? result.error : `Widerruf fehlgeschlagen (${response.status}).`,
        );
      }
      onLogout();
    } catch (error) {
      setWorldTimeWithdrawalError(error instanceof Error ? error.message : "Weltzeit-Freigabe konnte nicht widerrufen werden.");
    } finally {
      setWithdrawingWorldTime(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {user.role !== "streamer" ? (
        <form className="card card-still p-5" onSubmit={saveProfile}>
          <h2 className="text-lg font-semibold">Dein Profil</h2>
          <p className="mt-1 text-sm text-muted">
            Login-Name und Berechtigungen bleiben unverändert. Der Anzeigename und die Farbe sind im Team sichtbar;
            ohne eigenes Profilbild wird der Kopf zum verknüpften Minecraft-Namen angezeigt.
          </p>
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-bg/60 p-3">
            <StaffProfileAvatar
              username={user.username}
              minecraftName={user.minecraftName}
              avatarData={avatarData || undefined}
              color={profileColor}
              className="size-14"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold" style={{ color: profileColor }}>
                {displayName.trim() || user.username}
              </p>
              <p className="truncate text-xs text-muted">
                Minecraft: {user.minecraftName || "nicht verknüpft"} · Vorschau im Chat
              </p>
            </div>
          </div>
          <label className="mt-4 block text-sm">
            Anzeigename
            <input
              className="field mt-1"
              value={displayName}
              maxLength={32}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder={user.username}
            />
          </label>
          <label className="mt-3 block text-sm">
            Akzentfarbe
            <select
              className="field mt-1"
              value={profileColor}
              onChange={(event) => {
                const next = STAFF_PROFILE_COLORS.find((color) => color.value === event.target.value);
                if (next) setProfileColor(next.value);
              }}
            >
              {STAFF_PROFILE_COLORS.map((color) => (
                <option key={color.value} value={color.value}>
                  {color.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-sm">
            Profilbild
            <input
              className="field mt-1"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => void chooseProfileAvatar(event)}
              disabled={avatarBusy || profileBusy}
            />
          </label>
          <p className="mt-1 text-xs text-muted">
            PNG, JPEG oder WebP bis 5 MB. Das Bild wird quadratisch zugeschnitten und als kleines JPEG gespeichert.
          </p>
          {avatarData ? (
            <button
              className="btn-ghost mt-2"
              type="button"
              disabled={avatarBusy || profileBusy}
              onClick={() => {
                setAvatarData("");
                setAvatarChange(null);
                setProfileError("");
              }}
            >
              Eigenes Bild entfernen · Minecraft-Kopf verwenden
            </button>
          ) : null}
          {profileError ? <p className="mt-3 text-sm text-ember" role="alert">{profileError}</p> : null}
          <button className="btn-brand mt-4" type="submit" disabled={avatarBusy || profileBusy}>
            {profileBusy ? "Profil wird gespeichert…" : "Profil speichern"}
          </button>
        </form>
      ) : null}
      <form className="card card-still max-w-md p-5" onSubmit={savePasswordChange}>
        <h2 className="text-lg font-semibold">Passwort ändern</h2>
        <input className="field mt-3" type="password" placeholder="Altes Passwort" value={oldPw} onChange={(e) => setOld(e.target.value)} />
        {user.mfaEnabled ? (
          <input className="field mt-2" inputMode="numeric" autoComplete="one-time-code" placeholder="Authenticator-Code" value={oldMfaCode} onChange={(e) => setOldMfaCode(e.target.value)} />
        ) : null}
        <input className="field mt-2" type="password" placeholder="Neu" value={a} onChange={(e) => setA(e.target.value)} />
        <input className="field mt-2" type="password" placeholder="Wiederholen" value={b} onChange={(e) => setB(e.target.value)} />
        <button className="btn-brand mt-4" type="submit">Passwort speichern</button>
      </form>
      <section className="card card-still max-w-md p-5">
        <h2 className="text-lg font-semibold">Persönliche Konto-E-Mail</h2>
        <p className="mt-1 text-sm text-muted">
          Ändere die Adresse für Anmeldung und Wiederherstellung. Zur Sicherheit bestätigst du die Änderung mit deinem aktuellen Passwort; die neue Adresse gilt erst nach dem Bestätigungslink.
        </p>
        <form className="mt-4 space-y-3" onSubmit={verifyAccountEmail}>
          <div className="rounded-lg border border-line p-3">
            <p className="text-xs font-medium text-muted">Bisherige E-Mail-Adresse (aktueller Login)</p>
            <p className="mt-1 break-all text-sm text-fg">{user.email}</p>
          </div>
          <label className="block text-sm">
            Neue E-Mail-Adresse
            <input
              className="field mt-1"
              type="email"
              value={accountEmail}
              onChange={(event) => setAccountEmail(event.target.value)}
              autoComplete="email"
              placeholder="neue-adresse@example.com"
              required
            />
          </label>
          <label className="block text-sm">
            Aktuelles Konto-Passwort
            <input
              className="field mt-1"
              type="password"
              value={emailPassword}
              onChange={(event) => setEmailPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {user.mfaEnabled ? (
            <label className="block text-sm">
              Aktueller Authenticator-Code
              <input
                className="field mt-1"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                value={emailMfaCode}
                onChange={(event) => setEmailMfaCode(event.target.value)}
                required
              />
            </label>
          ) : null}
          <button className="btn-brand" type="submit" disabled={emailBusy}>
            {emailBusy ? "Bestätigungslink wird gesendet…" : "Bestätigungslink senden"}
          </button>
        </form>
        {emailMessage ? <p className="mt-3 text-sm text-emerald-200" role="status">{emailMessage}</p> : null}
        {emailError ? <p className="mt-3 text-sm text-red-300" role="alert">{emailError}</p> : null}
      </section>
      <section className="card card-still max-w-md p-5">
        <h2 className="text-lg font-semibold">Gemerkte Geräte</h2>
        <p className="mt-1 text-sm text-muted">
          Geräte mit aktivem Eintrag können sich ohne neuen E-Mail-Code anmelden. Beim Widerruf wird
          der Firebase-Zugriff sofort gesperrt; Konten und andere Daten bleiben unverändert.
        </p>
        {trustedDevices.length ? (
          <ul className="mt-4 space-y-3">
            {trustedDevices.map((device) => {
              const expired = device.expiresAt !== null && device.expiresAt <= Date.now();
              const revoked = Boolean(device.revokedAt) || expired;
              return (
                <li key={device.deviceId} className="rounded-lg border border-line p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{device.label}</p>
                      <p className="mt-1 text-xs text-muted">
                        Zuletzt genutzt: {device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString("de-DE") : "unbekannt"}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {device.revokedAt
                          ? `Widerrufen: ${new Date(device.revokedAt).toLocaleString("de-DE")}`
                          : expired
                            ? "Vertrauensdauer abgelaufen"
                            : device.expiresAt
                              ? `Vertrauensdauer bis ${new Date(device.expiresAt).toLocaleString("de-DE")}`
                              : "Manuell merken; läuft nicht automatisch ab"}
                        {device.deviceId === user.staffDeviceId ? " · Dieses Gerät" : ""}
                      </p>
                    </div>
                    {!revoked ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={Boolean(deviceBusy)}
                        onClick={() => void revokeDevice(device.deviceId)}
                      >
                        {deviceBusy === device.deviceId ? "Wird widerrufen…" : "Entfernen"}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">Geräteliste wird geladen oder es sind noch keine Geräte gemerkt.</p>
        )}
        {deviceError ? <p className="mt-3 text-sm text-red-300" role="alert">{deviceError}</p> : null}
      </section>
      <section className="card card-still max-w-md p-5">
        <h2 className="text-lg font-semibold">Anfragen für neue Geräte</h2>
        <p className="mt-1 text-sm text-muted">
          Bestätige eine Anfrage nur, wenn du die Anmeldung selbst gestartet hast.
        </p>
        {approvalRequests.length ? (
          <ul className="mt-4 space-y-3">
            {approvalRequests.map((request) => (
              <li key={request.challengeId} className="rounded-lg border border-line p-3">
                <p className="font-medium">{request.deviceLabel}</p>
                <p className="mt-1 text-xs text-muted">
                  Angefragt: {new Date(request.createdAt).toLocaleString("de-DE")} · läuft ab {new Date(request.expiresAt).toLocaleTimeString("de-DE")}
                </p>
                <button
                  type="button"
                  className="btn-brand mt-3"
                  disabled={Boolean(deviceBusy)}
                  onClick={() => void approveDevice(request.challengeId)}
                >
                  {deviceBusy === request.challengeId ? "Wird bestätigt…" : "Dieses Gerät bestätigen"}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">Keine offenen Geräteanfragen.</p>
        )}
      </section>
      <section className="card card-still max-w-md p-5">
        <h2 className="text-lg font-semibold">Weltzeit je Minecraft-Welt</h2>
        <p className="mt-1 text-sm text-muted">
          Diese Freigabe ist getrennt von deinen übrigen Aktivitätswerten. Beim Widerruf werden nur die
          gespeicherten Weltzeiten entfernt. Du wirst abgemeldet und musst die Freigabe für einen erneuten
          Staff-Center-Zugang wieder erteilen.
        </p>
        <button
          type="button"
          className="btn-ghost mt-4"
          onClick={() => void withdrawWorldTimeConsent()}
          disabled={withdrawingWorldTime}
        >
          {withdrawingWorldTime ? "Widerruf wird verarbeitet…" : "Weltzeit-Freigabe widerrufen"}
        </button>
        {worldTimeWithdrawalError ? <p className="mt-3 text-sm text-red-300" role="alert">{worldTimeWithdrawalError}</p> : null}
      </section>
      <section className="card card-still max-w-md p-5">
        <h2 className="text-lg font-semibold">Aktivitäts-Einwilligung</h2>
        <p className="mt-1 text-sm text-muted">
          Du kannst die Einwilligung jederzeit widerrufen. Dabei werden die gespeicherten Website-
          und Minecraft-Wochenwerte gelöscht; der Zugang zum Staff-Center endet.
        </p>
        <button
          type="button"
          className="btn-ghost mt-4"
          onClick={() => void withdrawActivityConsent()}
          disabled={withdrawingConsent}
        >
          {withdrawingConsent ? "Widerruf wird verarbeitet…" : "Einwilligung widerrufen"}
        </button>
        {withdrawalError ? <p className="mt-3 text-sm text-red-300" role="alert">{withdrawalError}</p> : null}
      </section>
    </div>
  );
}

