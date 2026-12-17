export type StaffEmailKind =
  | "password-reset"
  | "email-verification"
  | "staff-invitation"
  | "staff-inactivity";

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
      ? "Willkommen im Team"
      : isStaffInactivity
        ? reminder?.selfRequested
          ? "Dein Aktivitätsstatus im Staff-Center"
          : "Kurze Erinnerung ans Staff-Center"
        : "E-Mail-Adresse bestätigen";
  const subject = isPasswordReset
    ? "Setze dein AlpenSMP-Passwort sicher zurück"
    : isStaffInvitation
      ? "Willkommen im AlpenSMP-Team – richte deinen Zugang ein"
      : isStaffInactivity
        ? reminder?.selfRequested
          ? "Dein Aktivitätsstatus im AlpenSMP-Team"
          : "Kurze Erinnerung: Aktivität im Staff-Center"
        : "Bestätige deine persönliche AlpenSMP-E-Mail";
  const finalSubject = testMode ? `[TEST] ${subject}` : subject;
  const buttonLabel = isPasswordReset
    ? "Neues Passwort festlegen"
    : isStaffInvitation
      ? "Passwort festlegen"
      : isStaffInactivity
        ? "Staff-Center öffnen"
        : "E-Mail bestätigen";
  const greeting = reminder ? `Hallo ${reminder.memberName},` : "Hallo,";
  const escapedActionUrl = escapeHtml(actionUrl);
  const escapedPasswordResetUrl = passwordResetUrl ? escapeHtml(passwordResetUrl) : "";
  const inactivityIntro = reminder
    ? reminder.selfRequested
      ? reminder.absenceResetDate
        ? reminder.lastSeenLabel
          ? `Deine letzte erfasste Aktivität im Staff-Center war am ${reminder.lastSeenLabel}. Für die Inaktivitätszählung zählt deine Rückkehr am ${reminder.absenceResetDate}; seitdem sind ${reminder.inactiveDays ?? 0} Tage vergangen.`
          : `Seit deiner Rückkehr am ${reminder.absenceResetDate} wurde keine Aktivität im Staff-Center erfasst. Die eingestellte Erinnerungsschwelle beträgt ${reminder.thresholdDays} Tage.`
        : reminder.inactiveDays === null
        ? `Bisher wurde keine Aktivität deines Kontos im Staff-Center erfasst. Die eingestellte Erinnerungsschwelle beträgt ${reminder.thresholdDays} Tage.`
        : `Deine letzte erfasste Aktivität im Staff-Center war am ${reminder.lastSeenLabel}. Die eingestellte Erinnerungsschwelle beträgt ${reminder.thresholdDays} Tage.`
      : reminder.absenceResetDate
        ? `Seit der Rückkehr am ${reminder.absenceResetDate} wurde seit ${reminder.inactiveDays ?? 0} ${
            reminder.inactiveDays === 1 ? "Tag" : "Tagen"
          } keine Aktivität im Staff-Center erfasst. Die eingestellte Erinnerungsschwelle beträgt ${
            reminder.thresholdDays
          } Tage.${
            reminder.lastSeenLabel
              ? ` Der letzte erfasste Besuch war am ${reminder.lastSeenLabel}.`
              : " Seit der Rückkehr wurde noch kein Besuch erfasst."
          }`
        : reminder.inactiveDays === null
        ? `Bisher wurde keine Aktivität deines Kontos im Staff-Center erfasst. Die eingestellte Erinnerungsschwelle von ${reminder.thresholdDays} Tagen ist erreicht.`
        : `Im Staff-Center wurde seit ${reminder.inactiveDays} ${reminder.inactiveDays === 1 ? "Tag" : "Tagen"} keine Aktivität deines Kontos erfasst. Die eingestellte Erinnerungsschwelle beträgt ${reminder.thresholdDays} Tage. Der letzte erfasste Besuch war am ${reminder.lastSeenLabel}.`
    : "";
  const intro = isPasswordReset
    ? "Für dein AlpenSMP-Teamkonto wurde eine Passwortänderung angefordert. Wenn du das warst, kannst du über den sicheren Link ein neues Passwort festlegen."
    : isStaffInvitation
      ? "Dein AlpenSMP-Teamkonto ist bereit. Schön, dass du unser Team verstärkst! Über den sicheren Link richtest du dein persönliches Passwort ein und aktivierst deinen Zugang zum Staff-Center."
      : isStaffInactivity
        ? inactivityIntro
        : "Bitte bestätige deine persönliche E-Mail-Adresse, damit du dein AlpenSMP-Teamkonto sicher nutzen kannst. Bei der Ersteinrichtung kannst du danach dein eigenes Passwort festlegen.";
  const expiry = isPasswordReset
    ? "Der Link ist nur kurze Zeit gültig. Wenn du diese Änderung nicht angefordert hast, ignoriere die E-Mail – dein aktuelles Passwort bleibt unverändert."
    : isStaffInvitation
      ? "Der Einrichtungslink ist aus Sicherheitsgründen nur kurze Zeit gültig. Ist er abgelaufen, nutze den zweiten Button, um einen neuen Passwort-Link anzufordern. Deine E-Mail-Adresse ist dort bereits eingetragen. Nach dem Festlegen deines Passworts meldest du dich unter alpensmp.net/team an. Falls du diese Einladung nicht erwartet hast, ignoriere die E-Mail und wende dich an den AlpenSMP-Owner."
      : isStaffInactivity
        ? reminder?.selfRequested
          ? "Du hast diesen Aktivitätsstatus selbst angefordert. Die Anzeige erfasst nur die Nutzung des Staff-Centers und sagt nicht aus, ob Aufgaben erledigt wurden."
          : "Diese Erinnerung wurde manuell versendet. Die Aktivitätsanzeige erfasst nur die Nutzung des Staff-Centers und sagt nicht aus, ob Aufgaben erledigt wurden. Wenn du gerade abwesend bist oder nicht mehr im Team mitarbeiten kannst, gib bitte dem Owner Bescheid."
        : "Der Link ist nur kurze Zeit gültig. Nach der Bestätigung wirst du zum Staff-Center zurückgeleitet. Bei der Ersteinrichtung legst du dort dein eigenes Passwort fest und meldest dich anschließend neu an.";
  const renewalInstructions = isStaffInvitation
    ? `Link abgelaufen? Neuen Passwort-Link anfordern: ${passwordResetUrl}\nDeine E-Mail-Adresse ist dort bereits eingetragen.`
    : "";

  return {
    subject: finalSubject,
    text: [
      ...(testMode
        ? ["TESTMAIL: Vorschau ohne gültige Passwort- oder Bestätigungslinks.", ""]
        : []),
      greeting,
      ``,
      intro,
      ``,
      `${buttonLabel}: ${actionUrl}`,
      ``,
      expiry,
      ...(renewalInstructions ? ["", renewalInstructions] : []),
      ``,
      `Viele Grüße`,
      `Dein AlpenSMP-Team`,
      ``,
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
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:40px 12px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e5e7eb;border-radius:22px;overflow:hidden">
            <tr>
              <td style="padding:28px 34px 30px;background:#090909;border-top:4px solid #e1062c;color:#fff6f6">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="48" valign="middle">
                      <img src="${SITE_URL}/logo.png" width="40" height="40" alt="AlpenSMP" style="display:block;width:40px;height:40px;object-fit:contain">
                    </td>
                    <td valign="middle" style="padding-left:12px">
                      <div style="font-size:17px;line-height:1.2;font-weight:700;letter-spacing:.2px">Alpen<span style="color:#ff5367">SMP</span></div>
                      <div style="margin-top:4px;font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#c4a4aa">Team-Center</div>
                    </td>
                  </tr>
                </table>
                <div style="margin-top:28px;font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-.4px">${title}</div>
              </td>
            </tr>
            ${testMode
              ? `<tr><td style="padding:12px 24px;background:#fff2cc;color:#684d00;font-size:13px;font-weight:700;text-align:center">TESTMAIL · Vorschau – Aktionslinks führen nicht zur Passwortänderung oder Bestätigung</td></tr>`
              : ""}
            <tr>
              <td style="padding:34px 34px 38px">
                <p style="margin:0 0 12px;font-size:16px;line-height:1.6">${escapeHtml(greeting)}</p>
                <p style="margin:0 0 26px;color:#4b4b50;font-size:15px;line-height:1.75">${escapeHtml(intro)}</p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 26px">
                  <tr>
                    <td align="center" style="border-radius:12px;background:#e1062c">
                      <a href="${escapedActionUrl}" style="display:inline-block;padding:15px 24px;color:#ffffff;text-decoration:none;font-size:15px;line-height:1.2;font-weight:700">${buttonLabel}</a>
                    </td>
                  </tr>
                </table>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 27px;background:#fff5f6;border:1px solid #f4d9dd;border-radius:12px">
                  <tr>
                    <td style="padding:14px 16px;color:#4b3034;font-size:13px;line-height:1.65">${expiry}</td>
                  </tr>
                </table>
                ${isStaffInvitation
                  ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 10px"><tr><td align="center" style="border:1px solid #d6d6dc;border-radius:12px;background:#ffffff"><a href="${escapedPasswordResetUrl}" style="display:inline-block;padding:13px 20px;color:#7a1222;text-decoration:none;font-size:14px;line-height:1.2;font-weight:700">Neuen Passwort-Link anfordern</a></td></tr></table><p style="margin:0 0 24px;color:#77777e;font-size:12px;line-height:1.6">Deine E-Mail-Adresse ist auf der Seite bereits eingetragen.</p>`
                  : ""}
                <p style="margin:0 0 8px;color:#77777e;font-size:12px;line-height:1.6">Falls der Button nicht funktioniert, öffne diesen Link:</p>
                <p style="margin:0;overflow-wrap:anywhere;font-size:12px;line-height:1.6"><a href="${escapedActionUrl}" style="color:#9b0c1e;text-decoration:underline">${escapedActionUrl}</a></p>
              </td>
            </tr>
            <tr>
              <td style="padding:23px 34px 25px;border-top:1px solid #ececf0;background:#fafafa;color:#66666d;font-size:12px;line-height:1.7">
                <p style="margin:0 0 12px">Viele Grüße<br><strong style="color:#252529">Dein AlpenSMP-Team</strong></p>
                <p style="margin:0 0 12px">AlpenSMP wird privat und nicht-kommerziell betrieben.</p>
                <p style="margin:0">
                  <a href="${SITE_URL}/impressum" style="color:#9b0c1e;text-decoration:underline">Impressum</a>
                  <span style="padding:0 7px;color:#b4b4ba">·</span>
                  <a href="${SITE_URL}/datenschutz" style="color:#9b0c1e;text-decoration:underline">Datenschutz</a>
                  <span style="padding:0 7px;color:#b4b4ba">·</span>
                  <a href="mailto:${CONTACT_EMAIL}" style="color:#9b0c1e;text-decoration:underline">Kontakt</a>
                </p>
                <p style="margin:12px 0 0;color:#88888e;font-size:11px">
                  <a href="${SITE_URL}" style="color:#66666d;text-decoration:none">alpensmp.net</a>
                  <span style="padding:0 5px">·</span>
                  Automatische Nachricht zu deinem Teamkonto
                </p>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0;color:#88888e;font-size:11px;line-height:1.6">Wenn du diese Nachricht nicht erwartet hast, nutze den Link nicht und kontaktiere uns über die Angaben im Impressum.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`,
  };
}
