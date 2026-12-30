import assert from "node:assert/strict";
import test from "node:test";
import { renderStaffEmail } from "./staff-email-template.ts";

test("staff email templates include a matching subject, call to action, and text fallback", () => {
  const verification = renderStaffEmail({
    kind: "email-verification",
    actionUrl: "https://alpensmp-ad844.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=abc",
    email: "member@example.com",
  });
  const reset = renderStaffEmail({
    kind: "password-reset",
    actionUrl:
      "https://alpensmp-ad844.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc",
    email: "member@example.com",
  });
  const invitation = renderStaffEmail({
    kind: "staff-invitation",
    actionUrl:
      "https://alpensmp-ad844.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=invite",
    email: "member@example.com",
  });
  const inactivityReminder = renderStaffEmail({
    kind: "staff-inactivity",
    actionUrl: "https://alpensmp.net/team",
    email: "member@example.com",
    inactivity: {
      memberName: "Alex",
      inactiveDays: 5,
      thresholdDays: 3,
      lastSeenLabel: "18. Okt. 2026, 12:30",
      absenceResetDate: null,
      selfRequested: false,
    },
  });
  const selfActivityStatus = renderStaffEmail({
    kind: "staff-inactivity",
    actionUrl: "https://alpensmp.net/team",
    email: "owner@example.com",
    inactivity: {
      memberName: "Owner",
      inactiveDays: 5,
      thresholdDays: 3,
      lastSeenLabel: "18. Okt. 2026, 12:30",
      absenceResetDate: null,
      selfRequested: true,
    },
  });
  const staffLoginCode = renderStaffEmail({
    kind: "staff-login-code",
    actionUrl: "123456",
    email: "member@example.com",
  });

  assert.match(staffLoginCode.subject, /Anmeldecode/);
  assert.match(staffLoginCode.html, /123456/);
  assert.match(staffLoginCode.text, /123456/);
  assert.match(staffLoginCode.text, /10 Minuten gültig/);
  assert.doesNotMatch(staffLoginCode.html, /href="123456"/);
  assert.match(verification.subject, /E-Mail/);
  assert.match(verification.html, /E-Mail bestätigen/);
  assert.match(verification.text, /eigenes Passwort festlegen/);
  assert.match(verification.text, /meldest dich anschließend neu an/);
  assert.match(verification.text, /https:\/\/alpensmp-ad844\.firebaseapp\.com/);
  assert.match(reset.subject, /Passwort/);
  assert.match(reset.html, /Neues Passwort festlegen/);
  assert.match(reset.text, /Neues Passwort festlegen/);
  assert.match(invitation.subject, /Willkommen im AlpenSMP-Team/);
  assert.match(invitation.html, /Richte deinen Staff-Zugang ein/);
  assert.match(invitation.html, /Passwort festlegen/);
  assert.match(
    invitation.html,
    /href="https:\/\/alpensmp\.net\/team#passwort-vergessen\?email=member%40example\.com"/,
  );
  assert.match(invitation.html, /Neuen Einrichtungslink anfordern/);
  assert.match(invitation.text, /Dein Teamkonto ist angelegt/);
  assert.match(invitation.text, /alpensmp\.net\/team/);
  assert.match(invitation.text, /Deine E-Mail-Adresse ist dort bereits eingetragen/);
  assert.doesNotMatch(invitation.html, /href="https:\/\/alpensmp\.net\/team\?email=/);
  assert.doesNotMatch(reset.html, /Neuen Passwort-Link anfordern/);
  assert.match(inactivityReminder.subject, /Aktivität im Staff-Center/);
  assert.match(inactivityReminder.text, /Hallo Alex,/);
  assert.match(inactivityReminder.text, /seit 5 Tagen keine Aktivität erfasst/);
  assert.match(inactivityReminder.text, /Erinnerungsschwelle liegt bei 3 Tagen/);
  assert.match(inactivityReminder.text, /18\. Okt\. 2026/);
  assert.match(inactivityReminder.text, /sagt nichts über erledigte Aufgaben aus/);
  assert.match(inactivityReminder.text, /ist das kein Problem/);
  assert.match(inactivityReminder.text, /Trage deine Abwesenheit im Staff-Center im Bereich Abwesenheit ein/);
  assert.match(inactivityReminder.text, /bei der Inaktivitätsanzeige nicht mitgezählt/);
  assert.match(inactivityReminder.html, /href="https:\/\/alpensmp\.net\/team"/);
  assert.equal(selfActivityStatus.subject, inactivityReminder.subject);
  assert.equal(
    selfActivityStatus.text.replace("Hallo Owner,", "Hallo Alex,"),
    inactivityReminder.text,
  );
  assert.equal(
    selfActivityStatus.html.replace("Hallo Owner,", "Hallo Alex,"),
    inactivityReminder.html,
  );
  assert.doesNotMatch(selfActivityStatus.text, /selbst angefordert/);
  const returnedActivityReminder = renderStaffEmail({
    kind: "staff-inactivity",
    actionUrl: "https://alpensmp.net/team",
    email: "member@example.com",
    inactivity: {
      memberName: "Alex",
      inactiveDays: 4,
      thresholdDays: 3,
      lastSeenLabel: "10. Dez. 2026, 12:30",
      absenceResetDate: "16. Dez. 2026",
      selfRequested: false,
    },
  });
  assert.match(returnedActivityReminder.text, /Seit deiner Rückkehr am 16\. Dez\. 2026 sind 4 Tage vergangen/);
  assert.match(returnedActivityReminder.text, /ohne dass ein neuer Besuch im Staff-Center erfasst wurde/);
  for (const email of [verification, reset, invitation, inactivityReminder]) {
    assert.match(email.html, /href="https:\/\/alpensmp\.net\/impressum"/);
    assert.match(email.html, /href="https:\/\/alpensmp\.net\/datenschutz"/);
    assert.match(email.html, /mailto:alpensmp\.net@gmail\.com/);
    assert.match(email.text, /Impressum: https:\/\/alpensmp\.net\/impressum/);
    assert.match(email.text, /Datenschutz: https:\/\/alpensmp\.net\/datenschutz/);
    assert.match(email.text, /Kontakt: alpensmp\.net@gmail\.com/);
    assert.match(email.text, /privat und nicht-kommerziell betrieben/);
  }
});

test("staff inactivity reminder requires valid data and escapes member-provided content", () => {
  assert.throws(
    () => renderStaffEmail({
      kind: "staff-inactivity",
      actionUrl: "https://alpensmp.net/team",
      email: "member@example.com",
    }),
    /ungültige Aktivitätsdaten/,
  );

  const email = renderStaffEmail({
    kind: "staff-inactivity",
    actionUrl: "https://alpensmp.net/team",
    email: "member@example.com",
    inactivity: {
      memberName: "<img src=x>",
      inactiveDays: 4,
      thresholdDays: 3,
      lastSeenLabel: "<script>alert(1)</script>",
      absenceResetDate: null,
      selfRequested: false,
    },
  });

  assert.match(email.html, /Hallo &lt;img src=x&gt;,/);
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(email.html, /<script>|<img src=x>/);

  const oneDayReminder = renderStaffEmail({
    kind: "staff-inactivity",
    actionUrl: "https://alpensmp.net/team",
    email: "member@example.com",
    inactivity: {
      memberName: "Alex",
      inactiveDays: 1,
      thresholdDays: 1,
      lastSeenLabel: "gestern",
      absenceResetDate: null,
      selfRequested: false,
    },
  });
  assert.match(oneDayReminder.text, /seit 1 Tag keine Aktivität/);
});

test("staff email templates escape action links before adding them to HTML", () => {
  const email = renderStaffEmail({
    kind: "password-reset",
    actionUrl: 'https://example.test/?a="><script>alert(1)</script>&b=2',
    email: "member@example.com",
  });

  assert.match(email.html, /&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;&amp;b=2/);
  assert.doesNotMatch(email.html, /<script>/);
});

test("staff email test mode is clearly marked and does not change the normal template", () => {
  const normal = renderStaffEmail({
    kind: "password-reset",
    actionUrl: "https://alpensmp.net/team",
    email: "owner@example.com",
  });
  const preview = renderStaffEmail({
    kind: "password-reset",
    actionUrl: "https://alpensmp.net/team",
    email: "owner@example.com",
    testMode: true,
  });

  assert.equal(preview.subject, `[TEST] ${normal.subject}`);
  assert.match(preview.text, /TESTMAIL: Diese Vorschau löst keine Kontoänderung aus/);
  assert.match(preview.html, /TESTVORSCHAU · Diese Nachricht ändert keine Kontodaten/);
  assert.doesNotMatch(normal.text, /TESTMAIL/);
  assert.doesNotMatch(normal.html, /TESTMAIL/);
});
