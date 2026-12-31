# Staff-E-Mail-Versand einrichten

Der Staff-Login verschickt Bestätigungs-, Passwort-Reset- und manuell ausgelöste Inaktivitätserinnerungen über Resend. Firebase Identity Platform erzeugt die einmaligen Aktionslinks für Bestätigung und Passwort; private Schlüssel und der Resend-API-Key bleiben ausschließlich auf dem Server.

## 1. Absenderdomain in Resend verifizieren

1. Erstelle ein Konto unter [resend.com/signup](https://resend.com/signup).
2. Füge im Resend-Dashboard `alpensmp.net` als Domain hinzu.
3. Übernimm die von Resend angezeigten DNS-Einträge unverändert beim Anbieter, der die DNS-Zone für `alpensmp.net` verwaltet.
4. Warte, bis Resend die Domain als verifiziert anzeigt.
5. Erstelle einen Resend-API-Key mit Berechtigung zum E-Mail-Versand. Kopiere ihn nur in das Secret-Feld von Vercel – nicht in den Quellcode oder diesen Chat.

## 2. Firebase-Service-Account vorbereiten

1. Öffne in der Google Cloud Console das Projekt `alpensmp-ad844`.
2. Erstelle einen Service-Account nur für den Staff-E-Mail-Versand.
3. Gib ihm die benötigten Berechtigungen `firebaseauth.users.sendEmail` und `firebaseauth.users.update` sowie den nötigen Lese-/Schreibzugriff auf die Staff-Einträge in Realtime Database. Am sichersten ist eine benutzerdefinierte Rolle mit nur diesen Rechten. `users.update` wird benötigt, um beim Owner-Einrichtungslink die hinterlegte Adresse zu setzen, ein unbekanntes Übergangspasswort zu vergeben und den Link-Empfang abzusichern. Die offizielle [Identity-Platform-Berechtigungstabelle](https://cloud.google.com/identity-platform/docs/access-control) führt die Auth-Berechtigungen auf.
4. Erstelle einen JSON-Schlüssel für diesen Service-Account und speichere ihn sicher. Der vollständige JSON-Inhalt wird später als Vercel-Secret eingetragen.

Die Inaktivitäts-Erinnerung liest Abwesenheiten mit dem angemeldeten ID-Token. Verifizierte, aktive Owner mit aktueller Aktivitäts-Einwilligung dürfen sie lesen; Buildmanager dürfen nur gefilterte Abwesenheiten eines aktiven Builders lesen. Schreibzugriffe bleiben gesperrt. Änderungen an `firebase/database.rules.json` müssen separat in Firebase veröffentlicht werden. Ein Website-Deploy allein aktualisiert die Regeln nicht.

Wenn Production `INSUFFICIENT_PERMISSION` beim Firebase-Konto-Update meldet, fehlt dem tatsächlich in `FIREBASE_EMAIL_SERVICE_ACCOUNT_JSON` hinterlegten Service-Account die Berechtigung `firebaseauth.users.update`. Diese Berechtigung muss in seiner IAM-Rolle enthalten sein; `firebaseauth.users.sendEmail` allein genügt nicht. Die [Identity-Platform-Berechtigungstabelle](https://cloud.google.com/identity-platform/docs/access-control) ordnet `SetAccountInfo` (Identity Toolkit `accounts:update`) genau dieser Berechtigung zu.

Erstelle keinen Schlüssel für einen bereits überprivilegierten persönlichen Account. Falls die Organisation das Erstellen von Service-Account-Schlüsseln blockiert, nicht versuchen, die Richtlinie zu umgehen; dann muss eine geeignete serverseitige Workload-Identity-Lösung eingerichtet werden.

## Firebase-Login nach dem Löschen wiederverwenden

Das Entfernen eines Teamkontos aus dem Panel löscht nicht den Firebase-Authentication-Account. Es wird kein zusätzlicher Service-Account benötigt. Wenn Firebase beim erneuten Anlegen meldet, dass die interne E-Mail schon registriert ist:

1. Öffne [Firebase Authentication → Users](https://console.firebase.google.com/project/alpensmp-ad844/authentication/users).
2. Suche nach der internen Adresse `teamname@staff.alpensmp.net` (Teamname kleingeschrieben, Leerzeichen entfernt).
3. Prüfe sorgfältig, dass es das alte, bereits aus dem Staff-Center entfernte Teamkonto ist, und lösche nur diesen Auth-Eintrag.
4. Lege den Team-Account danach im Staff-Center erneut an.

Bei vollständig eingerichteten Konten kann Firebase statt der internen Adresse die persönliche E-Mail gespeichert haben. Lösche in diesem Fall keinen Eintrag, wenn du ihn nicht eindeutig dem entfernten Teamkonto zuordnen kannst.

## 3. Vercel konfigurieren und deployen

Im Vercel-Projekt unter **Settings → Environment Variables** für Production eintragen:

- `RESEND_API_KEY` – der API-Key aus Resend.
- `FIREBASE_EMAIL_SERVICE_ACCOUNT_JSON` – der vollständige JSON-Inhalt des oben erstellten Service-Accounts.
- `ALPEN_EMAIL_FROM` – `AlpenSMP <no-reply@alpensmp.net>` (oder eine andere Adresse auf der verifizierten Domain).

Die Werte als serverseitige Variablen eintragen, nicht mit `VITE_`-Präfix. Danach die Änderungen speichern und die Production-Deployment neu starten bzw. neu deployen. Erst danach kann eine echte Zustellung getestet werden.

Der Service-Account-Schlüssel und Resend-API-Key sind Secrets: niemals in Git, öffentliche Umgebungsvariablen oder Browser-Code eintragen und nicht hier in den Chat senden.

## Passwort-Reset

Nach einer Anfrage zeigt der Button einen Countdown von 60 Sekunden und blockiert weitere Klicks. Der Server begrenzt zusätzliche Anfragen ebenfalls. Nach erfolgreichem Passwort-Reset führt Firebase zurück zur Team-Anmeldung unter `/team`.

Einladungen zur erstmaligen Einrichtung verwenden eine separate Willkommensmail („Willkommen im Team“) mit einem Link zum Festlegen des Passworts. Eine reguläre Passwort-Reset-Anfrage behält weiterhin den Betreff und Inhalt „Passwort zurücksetzen“. Alle Staff-Mails enthalten eine passende AlpenSMP-Gestaltung sowie Kontakt-, Impressums- und Datenschutzhinweise in HTML- und Textversion.

## Inaktivitätserinnerungen

Ein Owner kann auf der eigenen Teamkarte jederzeit den eigenen Aktivitätsstatus per E-Mail anfordern. Für andere Teammitglieder bleibt die manuelle Erinnerung auf überfällige, nicht abwesende Konten beschränkt. Der Standard dafür sind zwei Tage ohne Website-Aktivität; Owner können die Schwelle pro Konto ändern. Der Server prüft vor dem Versand die Owner-Berechtigung, die Verknüpfung des Kontos und die aktuelle Aktivität. Pausierte Konten erhalten keine Erinnerung. Die Mail geht an die persönliche E-Mail-Adresse des Staff-Kontos und wird serverseitig gegen zu häufige Anfragen begrenzt.

Die Nachricht nennt die erfasste Inaktivitätsdauer und weist darauf hin, dass Staff-Center-Aktivität nicht beweist, ob Aufgaben erledigt wurden. Es wird keine automatische Erinnerung versendet.

## Neue Teamkonten einrichten

Im Staff-Center kann der Owner Teamkonten mit Teamname, Rolle und verpflichtender persönlicher E-Mail-Adresse anlegen. Der Passwort-Link zur Einrichtung wird direkt an diese Adresse gesendet. Buildmanager können Builder-Konten sehen, verwalten und hinzufügen; Builder selbst können keine Konten erstellen. Streamer-Konten anlegen und das Teamverzeichnis synchronisieren kann nur der Owner. Es gibt keine öffentliche Registrierung und der Teamname allein ist kein Zugang.

Alle aktiven Teamrollen können unter „Mein Konto“ ihre eigene Konto-E-Mail ändern. Dazu wird das aktuelle Konto-Passwort (und bei aktivierter Zwei-Faktor-Anmeldung der Authenticator-Code) benötigt. Die bisherige Adresse bleibt bis zur Bestätigung des Links an die neue Adresse gültig; danach erfolgt die nächste Anmeldung mit der neuen Adresse.

Im Owner-Bereich „Teamkonten“ kannst du unter „E-Mail-Vorlage testen“ jede der vier Team-Mailvorlagen an deine eigene angemeldete Konto-E-Mail schicken: Passwort-Reset, E-Mail-Bestätigung, Einladung/Einrichtung und Inaktivitätserinnerung. Testmails tragen `[TEST]` im Betreff und einen Hinweis im Inhalt; sie enthalten keine gültigen Firebase-Aktionslinks. Der Versand ist auf acht Testmails pro Stunde begrenzt.

Der Owner kann im Konto unter „E-Mail und Zugang“ die persönliche E-Mail-Adresse eintragen und den Passwort-Link senden. Die Person setzt über den Link selbst ein Passwort; danach führt Firebase zurück zur Team-Anmeldung unter `/team`. Dort meldet sie sich mit ihrer persönlichen E-Mail und dem neuen Passwort an, stimmt der erforderlichen Aktivitätserfassung zu und lässt den Minecraft-Namen gegen die Serverhistorie prüfen. Erst dann wird das Staff-Center freigeschaltet.

Bereits vor dieser Änderung angelegte Konten können ihren damals ausgegebenen Startcode weiterhin verwenden. Er wird weder gespeichert noch per E-Mail verschickt; gib ihn nur direkt an die vorgesehene Person weiter. Die Person meldet sich unter `/team` mit Teamname und Startcode an, hinterlegt ihre persönliche E-Mail-Adresse und bestätigt den zugesandten Link. Wenn sie denselben Browser-Tab weiterverwendet, bleibt die sichere Einrichtungssitzung erhalten; andernfalls braucht sie den Startcode erneut. Nach dem eigenen Passwort ist der Startcode ungültig. Neue Konten erhalten keinen Startcode mehr.

Wird der Einrichtungscode verloren, kann ein berechtigter Owner oder Buildmanager im Konto unter „E-Mail und Zugang“ die persönliche E-Mail-Adresse hinterlegen und einen Passwort-Link senden.

Bei der E-Mail-Bestätigung muss ein noch nicht bestätigtes Konto seinen eigenen Einrichtungsstatus lesen können. Die Realtime-Database-Regeln erlauben dafür ausschließlich angemeldeten aktiven Konten den Lesezugriff auf die eigene `staffByUid/{uid}`- und `staffUsers/{username}`-Zuordnung; andere Staff-Datensätze bleiben gesperrt. Nach Änderungen an `firebase/database.rules.json` müssen die Regeln auch im Firebase-Projekt veröffentlicht werden.
