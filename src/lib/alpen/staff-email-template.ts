export type StaffEmailKind =
  | "password-reset"
  | "email-verification"
  | "staff-invitation"
  | "staff-inactivity"
  | "staff-login-code";

export type StaffInactivityEmailContext = {
  memberName: string;
  inactiveDays: number | null;
  thresholdDays: number;
  lastSeenLabel: string;
  absenceResetDate: string | null;
  selfRequested: boolean;
};

type StaffEmailTemplateInput = {
  kind: StaffEmailKind;
  actionUrl: string;
  email: string;
  inactivity?: StaffInactivityEmailContext;
  testMode?: boolean;
};

const SITE_URL = "https://alpensmp.net";
const CONTACT_EMAIL = "alpensmp.net@gmail.com";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function staffPasswordResetUrl(email: string) {
  const url = new URL(`${SITE_URL}/team`);
  url.hash = `passwort-vergessen?email=${encodeURIComponent(email)}`;
  return url.toString();
}

export function renderStaffEmail({
  kind,
  actionUrl,
  email,
  inactivity,
  testMode = false,
}: StaffEmailTemplateInput) {
  const isPasswordReset = kind === "password-reset";
  const isStaffInvitation = kind === "staff-invitation";
  const isStaffInactivity = kind === "staff-inactivity";
  const isStaffLoginCode = kind === "staff-login-code";
  const reminder = isStaffInactivity ? inactivity : undefined;
  if (
    isStaffInactivity
    && (
      !reminder
      || !reminder.memberName.trim()
      || typeof reminder.selfRequested !== "boolean"
      || (reminder.absenceResetDate !== null && typeof reminder.absenceResetDate !== "string")
      || !Number.isInteger(reminder.thresholdDays)
      || reminder.thresholdDays < 1
      || reminder.thresholdDays > 30
      || (
        reminder.inactiveDays !== null
        && (
          !Number.isInteger(reminder.inactiveDays)
          || reminder.inactiveDays < 0
          || (reminder.absenceResetDate === null && !reminder.lastSeenLabel)
        )
      )
    )
  ) {
    throw new Error("Die Inaktivitätserinnerung enthält ungültige Aktivitätsdaten.");
  }
  const passwordResetUrl = isStaffInvitation ? staffPasswordResetUrl(email) : "";
  const title = isPasswordReset
    ? "Passwort zurücksetzen"
    : isStaffInvitation
      ? "Richte deinen Staff-Zugang ein"
      : isStaffInactivity
        ? "Kurze Erinnerung ans Staff-Center"
        : isStaffLoginCode
          ? "Bestätige deine Staff-Anmeldung"
        : "E-Mail-Adresse bestätigen";
  const subject = isPasswordReset
    ? "Passwort für dein AlpenSMP-Teamkonto zurücksetzen"
    : isStaffInvitation
      ? "Willkommen im AlpenSMP-Team – richte deinen Zugang ein"
      : isStaffInactivity
        ? "Kurze Erinnerung: Aktivität im Staff-Center"
        : isStaffLoginCode
          ? "Anmeldecode für dein AlpenSMP-Staff-Center"
        : "Bestätige deine persönliche AlpenSMP-E-Mail";
  const finalSubject = testMode ? `[TEST] ${subject}` : subject;
  const buttonLabel = isPasswordReset
    ? "Neues Passwort festlegen"
    : isStaffInvitation
      ? "Passwort festlegen"
      : isStaffInactivity
        ? "Staff-Center öffnen"
        : isStaffLoginCode
          ? "Anmeldecode"
        : "E-Mail bestätigen";
  const greeting = reminder ? `Hallo ${reminder.memberName},` : "Hallo,";
  const escapedActionUrl = escapeHtml(actionUrl);
  const escapedPasswordResetUrl = passwordResetUrl ? escapeHtml(passwordResetUrl) : "";
  const inactivityIntro = reminder
    ? reminder.absenceResetDate
      ? `Seit deiner Rückkehr am ${reminder.absenceResetDate} sind ${reminder.inactiveDays ?? 0} Tage vergangen, ohne dass ein neuer Besuch im Staff-Center erfasst wurde. Die Erinnerungsschwelle liegt bei ${reminder.thresholdDays} Tagen.`
      : reminder.inactiveDays === null
        ? `Für dein Teamkonto wurde bisher kein Besuch im Staff-Center erfasst. Die Erinnerungsschwelle liegt bei ${reminder.thresholdDays} Tagen.`
        : `Im Staff-Center wurde seit ${reminder.inactiveDays} ${reminder.inactiveDays === 1 ? "Tag" : "Tagen"} keine Aktivität erfasst. Der letzte Besuch war am ${reminder.lastSeenLabel}. Die Erinnerungsschwelle liegt bei ${reminder.thresholdDays} Tagen.`
    : "";
  const intro = isPasswordReset
    ? "Für dein AlpenSMP-Teamkonto wurde ein Passwort-Reset angefragt. Über den sicheren Link kannst du ein neues Passwort festlegen."
    : isStaffInvitation
      ? "Dein Teamkonto ist angelegt. Lege über den sicheren Link dein persönliches Passwort fest. Danach kannst du dich im Staff-Center anmelden."
      : isStaffInactivity
        ? inactivityIntro
        : isStaffLoginCode
          ? "Für die Anmeldung im AlpenSMP-Staff-Center wurde ein einmaliger Sicherheitscode angefordert."
        : "Bestätige deine persönliche E-Mail-Adresse, damit du dein AlpenSMP-Teamkonto sicher nutzen kannst. Bei der ersten Einrichtung kannst du danach dein eigenes Passwort festlegen und meldest dich anschließend neu an.";
  const expiry = isPasswordReset
    ? "Der Link ist nur kurze Zeit gültig. Wenn du den Reset nicht angefordert hast, ignoriere diese Nachricht. Dein aktuelles Passwort bleibt unverändert."
    : isStaffInvitation
      ? "Der Einrichtungslink ist nur kurze Zeit gültig. Ist er abgelaufen, fordere auf der Anmeldeseite einen neuen an. Deine E-Mail-Adresse ist dort bereits eingetragen. Wenn du diese Einladung nicht erwartest, ignoriere sie und kontaktiere den AlpenSMP-Owner."
      : isStaffInactivity
        ? "Die Anzeige erfasst nur Besuche im Staff-Center und sagt nichts über erledigte Aufgaben aus. Wenn du gerade nicht mitarbeiten kannst, ist das kein Problem: Trage deine Abwesenheit im Staff-Center im Bereich Abwesenheit ein. Die eingetragene Zeit wird bei der Inaktivitätsanzeige nicht mitgezählt."
        : isStaffLoginCode
          ? "Der Code ist 10 Minuten gültig und kann nur einmal verwendet werden. Teile ihn mit niemandem. Wenn du die Anmeldung nicht gestartet hast, ignoriere diese Nachricht und ändere vorsichtshalber dein Passwort."
        : "Der Link ist nur kurze Zeit gültig. Wenn du die Bestätigung nicht angefordert hast, ignoriere diese Nachricht.";
  const noteTitle = isStaffInactivity
    ? "Zur Einordnung"
    : isStaffLoginCode
      ? "Anmeldecode"
    : isStaffInvitation
      ? "Falls der Link abläuft"
      : "Sicherheitshinweis";
  const renewalInstructions = isStaffInvitation
    ? `Einrichtungslink abgelaufen? Fordere hier einen neuen an: ${passwordResetUrl}\nDeine E-Mail-Adresse ist bereits eingetragen.`
    : "";

  return {
    subject: finalSubject,
    text: [
      ...(testMode
        ? ["TESTMAIL: Diese Vorschau löst keine Kontoänderung aus.", ""]
        : []),
      greeting,
      "",
      intro,
      "",
      `${buttonLabel}: ${actionUrl}`,
      "",
      expiry,
      ...(renewalInstructions ? ["", renewalInstructions] : []),
      "",
      `Viele Grüße`,
      `Dein AlpenSMP-Team`,
      "",
      `AlpenSMP wird privat und nicht-kommerziell betrieben.`,
      `Kontakt: ${CONTACT_EMAIL}`,
      `Impressum: ${SITE_URL}/impressum`,
      `Datenschutz: ${SITE_URL}/datenschutz`,
      SITE_URL,
    ].join("\n"),
    html: `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${title}</title>
  </head>
  <body style="margin:0;background:#f3f4f6;color:#171719;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(intro)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f5;padding:32px 12px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e4e4e7;border-radius:16px;overflow:hidden">
            <tr>
              <td style="padding:24px 28px 28px;background:#090909;border-top:4px solid #e1062c;color:#fff6f6">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="48" valign="middle">
                      <img src="${SITE_URL}/logo.png" width="40" height="40" alt="AlpenSMP" style="display:block;width:40px;height:40px;object-fit:contain">
                    </td>
                    <td valign="middle" style="padding-left:12px">
                      <div style="font-size:17px;line-height:1.2;font-weight:600">Alpen<span style="color:#ff5367">SMP</span></div>
                      <div style="margin-top:4px;font-size:12px;line-height:1.4;color:#c4c4c7">Staff-Center</div>
                    </td>
                  </tr>
                </table>
                <div style="margin-top:24px;font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-.3px">${title}</div>
              </td>
            </tr>
            ${testMode
              ? `<tr><td style="padding:12px 24px;background:#fff4d6;color:#604800;font-size:12px;line-height:1.5;font-weight:600;text-align:center">TESTVORSCHAU · Diese Nachricht ändert keine Kontodaten</td></tr>`
              : ""}
            <tr>
              <td style="padding:28px 28px 32px">
                <p style="margin:0 0 12px;color:#252529;font-size:16px;line-height:1.6">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 24px;color:#4b4b50;font-size:15px;line-height:1.7">${escapeHtml(intro)}</p>
                ${isStaffLoginCode
                  ? `<div style="margin:0 0 24px;padding:18px;border-radius:12px;background:#fff5f6;border:1px solid #f4d9dd;color:#7a1222;text-align:center;font-size:30px;line-height:1.2;font-weight:700;letter-spacing:8px;font-variant-numeric:tabular-nums">${escapeHtml(actionUrl)}</div>`
                  : `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px"><tr><td align="center" style="border-radius:10px;background:#e1062c"><a href="${escapedActionUrl}" style="display:inline-block;padding:14px 20px;color:#ffffff;text-decoration:none;font-size:15px;line-height:1.2;font-weight:600">${buttonLabel}</a></td></tr></table>`}
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background:#fff5f6;border:1px solid #f4d9dd;border-radius:12px">
                  <tr>
                    <td style="padding:14px 16px;color:#4b3034;font-size:13px;line-height:1.65">
                      <strong style="display:block;margin:0 0 4px;font-weight:600">${noteTitle}</strong>
                      ${escapeHtml(expiry)}
                    </td>
                  </tr>
                </table>
                ${isStaffInvitation
                  ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px"><tr><td align="center" style="border:1px solid #d6d6dc;border-radius:10px;background:#ffffff"><a href="${escapedPasswordResetUrl}" style="display:inline-block;padding:12px 18px;color:#7a1222;text-decoration:none;font-size:14px;line-height:1.2;font-weight:600">Neuen Einrichtungslink anfordern</a></td></tr></table><p style="margin:0 0 20px;color:#66666d;font-size:13px;line-height:1.6">Deine E-Mail-Adresse ist dort bereits eingetragen.</p>`
                  : ""}
                ${isStaffLoginCode
                  ? ""
                  : `<p style="margin:0 0 8px;color:#66666d;font-size:13px;line-height:1.6">Falls die Schaltfläche nicht funktioniert, kopiere diesen Link in deinen Browser:</p><p style="margin:0;overflow-wrap:anywhere;font-size:13px;line-height:1.6"><a href="${escapedActionUrl}" style="color:#9b0c1e;text-decoration:underline">${escapedActionUrl}</a></p>`}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px 22px;border-top:1px solid #ececf0;background:#fafafa;color:#5f5f66;font-size:12px;line-height:1.7">
                <p style="margin:0 0 10px">Viele Grüße<br><strong style="color:#252529;font-weight:600">Dein AlpenSMP-Team</strong></p>
                <p style="margin:0 0 10px">AlpenSMP wird privat und nicht-kommerziell betrieben.</p>
                <p style="margin:0">
                  <a href="${SITE_URL}/impressum" style="color:#8f1025;text-decoration:underline">Impressum</a>
                  <span style="padding:0 6px;color:#b4b4ba">·</span>
                  <a href="${SITE_URL}/datenschutz" style="color:#8f1025;text-decoration:underline">Datenschutz</a>
                  <span style="padding:0 6px;color:#b4b4ba">·</span>
                  <a href="mailto:${CONTACT_EMAIL}" style="color:#8f1025;text-decoration:underline">Kontakt</a>
                </p>
                <p style="margin:10px 0 0;color:#71717a;font-size:12px">
                  <a href="${SITE_URL}" style="color:#66666d;text-decoration:none">alpensmp.net</a>
                  <span style="padding:0 5px">·</span>
                  Automatische Nachricht zu deinem Teamkonto
                </p>
              </td>
            </tr>
          </table>
          <p style="max-width:600px;margin:12px 0 0;color:#71717a;font-size:12px;line-height:1.6">Wenn du diese Nachricht nicht erwartet hast, öffne keine Links und kontaktiere uns über das Impressum.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
  };
}
