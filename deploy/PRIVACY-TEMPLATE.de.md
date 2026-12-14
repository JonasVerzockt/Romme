# Datenschutzerklärung – Vorlage für Betreiber eines Rommé-Servers

> **Vorlage, keine Rechtsberatung.** Ersetze alle Angaben in `[eckigen Klammern]`,
> prüfe den Text auf deine Situation und lass ihn im Zweifel rechtlich prüfen.
> Veröffentliche die fertige Erklärung unter einer HTTPS-Adresse und trage diese als
> `ROMME_PRIVACY_URL` in `deploy/.env` ein – die App zeigt den Link bei der
> Registrierung und auf der Kontoseite an.
> Ob du zusätzlich ein Impressum brauchst, musst du selbst prüfen.

## 1. Verantwortlicher

[Name]
[Anschrift]
[E-Mail-Adresse für Datenschutzanfragen]

## 2. Welche Daten verarbeitet werden

Dieser Server stellt Konten für die Rommé-App bereit. Gespeichert werden **nur**:

| Daten | Zweck | Speicherdauer |
|---|---|---|
| Konto-ID (zufällig erzeugt, z. B. `bako-tiru-57`) | Anmeldung | bis zur Löschung des Kontos |
| Anzeigename (3–16 Zeichen, frei gewählt) | Anzeige gegenüber anderen Spielern | bis zur Löschung des Kontos |
| Passwort – nur als Argon2id-Hash | Anmeldung | bis zur Löschung oder Änderung |
| Wiederherstellungscode – nur als Argon2id-Hash | Passwort zurücksetzen | bis zur Löschung oder Erneuerung |
| Sitzungen (Hash des Anmelde-Tokens, Erstellungs-, Nutzungs- und Ablaufzeitpunkt) | angemeldet bleiben | bis 90 Tage nach der letzten Nutzung oder bis zur Abmeldung |
| Zusammenfassungen fertig gespielter Partien (ab App 2.3.0): Datum und Dauer, Regelsatz, Plätze und Punkte, je Runde Züge, Ziehquelle, Joker-Nutzung, gelegte Kombinationen und Restkarten; Mitspieler mit Konto über ihre Konto-ID, Gäste ohne Namen | persönliche Statistik und Abzeichen | bis zur Löschung des Kontos |
| Wertung für die Ranglisten (ab App 3.1.0): je Liste und Saison Stärke, Unsicherheit, Zahl der Partien und Zeitpunkt der letzten Partie; Saison-Plätze 1–3; Einstellung „nicht in Ranglisten anzeigen“; je Online-Partie Tag und Besetzung (Konto-IDs) für die Grenze von 5 gewerteten Partien pro Tag | Ranglisten und Saison-Abzeichen; in den Ranglisten sehen andere angemeldete Konten Anzeigename, Wert und Zahl der Partien | bis zur Löschung des Kontos |
| Blockierte Spieler (ab App 3.2.0): Konto-ID des Blockierten und Zeitpunkt | nie am selben öffentlichen Tisch | bis zum Aufheben oder zur Löschung eines der beiden Konten |
| Folgen (ab App 3.3.0): Konto-IDs, denen man folgt, und Zeitpunkt; Einstellung „Online-Status niemandem zeigen“ | Freundesliste: wer sich gegenseitig folgt, sieht online/offline und den Tisch des anderen | bis zum Entfolgen, Blockieren oder zur Löschung eines der beiden Konten |
| Zeitzone des Geräts (ab App 3.3.0) | Nachtruhe 22–8 Uhr bei gemütlichen Partien | bis zur Löschung des Kontos (wird bei jeder Anmeldung aktualisiert) |
| Benachrichtigungen (ab App 3.3.0): Push-Adresse des Browsers bzw. der UnifiedPush-App, deren öffentliche Schlüssel, gewählte Benachrichtigungsarten; zurückgehaltene Benachrichtigungen bis 8 Uhr | Benachrichtigungen zu Online-Partien; Inhalt nur Art, Tisch und Anzeigename des Gastgebers bzw. Einladenden, verschlüsselt (RFC 8291) | bis zum Ausschalten, zur Abmeldung des Geräts (auch „überall abmelden“, Passwortänderung, Ablauf der Anmeldung), bis der Push-Dienst die Adresse für ungültig erklärt, oder zur Löschung des Kontos |
| Benachrichtigungen über die ntfy-App (ab App 4.5.2, nur wenn eingeschaltet): zufälliges Thema auf unserem ntfy-Server, Sprache, Adresse der Web-App | Benachrichtigungen zu Online-Partien über die ntfy-App; Inhalt: Text mit Art, Tisch und Anzeigename des Gastgebers bzw. Einladenden. **Nicht Ende-zu-Ende verschlüsselt**: Unser ntfy-Server sieht den Text und speichert ihn bis zu 24 Stunden zum Abholen. Für iPhones geht nur die Nachrichten-ID mit einer Prüfsumme des Themas an ntfy.sh, um die App zu wecken | bis zum Ausschalten, zur Abmeldung des Geräts oder zur Löschung des Kontos |
| Online-Tische mit Spielstand (ab App 3.3.0) | Partien überstehen Server-Neustarts | bis zum Ende der Partie (beendete Tische werden nach 10 Minuten entfernt) |
| Crossplay (ab App 3.5.0, nur wenn eingeschaltet): Partnerserver (Adresse, Zeitpunkt); Schlüsselpaar des Servers; blockierte Spieler anderer Server (volle Kennung `id@server`); Ergebnisse von Partien auf Partnerservern wie oben (Mitspieler anderer Server über `id@server`) | Spielen an Tischen anderer, vertrauter Server mit dem eigenen Konto | Partnerserver bis zum Entfernen; Ergebnisse bis zur Löschung des Kontos |
| Crossplay Stufe 2 (ab App 3.6.0): Folgen zwischen dir und Spielern anderer Server (volle Kennung `id@server`, Anzeigename, Zeitpunkt, Richtung) | Freunde über Server hinweg, Online-Status und Einladungen | bis zum Entfolgen, Blockieren oder zur Löschung des Kontos |
| Geräte-Sync (ab App 3.7.0, nur wenn eingeschaltet): **Ende-zu-Ende-verschlüsselte** Einträge (Zähler-Spiele, lokale Partien, Einstellungen) – für den Server nur eine verschlüsselte Kennung, Änderungszeitpunkt, Lösch-Markierung und unlesbarer Inhalt; dazu Salt und Iterationszahl der Sync-Passphrase und ein verschlüsselter Prüfwert. Die Passphrase und der Schlüssel verlassen die Geräte nie | gleiche Daten auf allen Geräten des Kontos | bis zum Neubeginn des Syncs oder zur Löschung des Kontos |
| Ping (Antwortzeit zum Server) in Online-Partien | Anzeige für die Mitspieler am Tisch | nicht gespeichert, nur im Arbeitsspeicher während der Verbindung |
| Zeitstempel „Spiel verlassen“ (ab einer späteren Version) | Fairness-Markierung (mehr als 6 Mal in 3 Monaten) | [Dauer festlegen] |

**Nicht** gespeichert werden: E-Mail-Adressen, Klarnamen, Partien des Punktezählers
in lesbarer Form (sie bleiben auf dem Gerät; mit Geräte-Sync nur verschlüsselt). **IP-Adressen** werden nur kurzzeitig im Arbeitsspeicher
gehalten, um Missbrauch durch zu viele Anmeldeversuche zu begrenzen (Rate-Limit),
und nicht in Protokolle geschrieben.

[Falls zutreffend: Angaben zum Hoster/Rechenzentrum und zu Sicherungskopien (Backups),
z. B. „Backups werden [Häufigkeit] erstellt und nach [Dauer] gelöscht.“]

## 3. Rechtsgrundlage

[Bitte prüfen; üblich ist z. B.:] Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung des von dir
gewünschten Kontos) sowie Art. 6 Abs. 1 lit. f DSGVO (Schutz vor Missbrauch durch
Rate-Limits).

## 4. Empfänger

Die Daten werden nicht an Dritte weitergegeben. [Falls ein Hoster eingesetzt wird: Name
des Hosters als Auftragsverarbeiter.] Andere Spieler sehen nur deinen Anzeigenamen.

**Crossplay** (nur wenn der Betreiber es eingeschaltet hat): Setzt du dich an einen Tisch
eines anderen Rommé-Servers, erhält **dieser Server** von deinem Heimserver einen kurzlebigen,
signierten Ausweis mit deiner Konto-ID, deinem Anzeigenamen und der Adresse deines
Heimservers; außerdem sieht er deine IP-Adresse und deinen Ping während der Verbindung.
Nach der Partie schickt er das Ergebnis (wie in Abschnitt 2) signiert an die Heimserver
aller Mitspieler. Ausweise gibt dieser Server nur für Partnerserver aus, denen der
Betreiber vertraut: [Liste der Partnerserver oder „die öffentliche Liste des Rommé-Projekts“].
Ab App 3.6.0 zusätzlich: Öffentliche Tische dieses Servers (Anzeigename des Gastgebers,
Konto-IDs der Sitzenden, Einstellungen) sieht auch die Lobby der Partnerserver. Folgst du
einem Spieler eines Partnerservers (`id@server`), erfährt dessen Server deine Konto-ID und
deinen Anzeigenamen; folgt ihr euch gegenseitig, tauschen beide Server alle 15 Sekunden euren
Online-Status und einen offenen Tisch aus (nicht, wenn du „Online-Status verbergen“ gewählt
hast) und leiten Einladungen weiter. Suchst du mit dem Schalter „Auch auf Partner-Servern
suchen“, sehen die Partnerserver während der Suche deine Konto-ID, deinen Anzeigenamen und
deine Sucheinstellungen.
Für die Datenverarbeitung auf dem anderen Server ist dessen Betreiber verantwortlich.

## 5. Deine Rechte

Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung,
Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO) sowie das Recht auf Beschwerde
bei einer Datenschutz-Aufsichtsbehörde (Art. 77 DSGVO).

Direkt in der App (Konto → Datenschutz):

- **„Meine Daten exportieren“** – alle zu deinem Konto gespeicherten Daten als JSON-Datei.
- **„Konto löschen“** – löscht dein Konto mit allen zugehörigen Daten sofort.
- Den **Anzeigenamen** kannst du jederzeit ändern.

Für alle anderen Anliegen: [E-Mail-Adresse].

## 6. Pflicht zur Bereitstellung

Ein Konto ist freiwillig. Punktezähler und Regelwerk der App funktionieren ohne Konto.

Stand: [Datum]
