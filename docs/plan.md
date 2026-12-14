# Rommé-App – Plan und Architektur

> Sprache: Deutsch · English version: [plan.en.md](plan.en.md)
> Status: Entwurf v0.28 · App: 4.3.1 (stabil, auf `main`) · Regeln: [regeln.md](regeln.md) (v0.6)

## Ziele

- Punkte echter Rommé-Partien zählen, das Spiel nach dem Regelwerk lokal und online spielen.
- Plattformen: **iOS, Android, Windows, macOS, Linux**; **offline** nutzbar.

## Plattformen

| Plattform | Auslieferung | Werkzeug |
|---|---|---|
| alle | PWA im Browser (installierbar) | – |
| iOS | App (App Store / TestFlight) | Capacitor |
| Android | signierte APK über GitHub Releases (Stores vorerst nicht) | Capacitor |
| Windows | Windows Installer (.msi / .exe), optional Microsoft Store | Tauri |
| macOS | App Bundle (.app) / DMG | Tauri |
| Linux | AppImage, Debian (.deb), RPM; optional Flatpak, Snap, AUR | Tauri |

- Alle Varianten nutzen **dieselbe Web-Oberfläche** und dasselbe core-Modul.
- Hinweis: iOS-Builds benötigen Xcode, das nur unter macOS verfügbar ist (Capacitor: Xcode 26.0+; laut Tauri- und Capacitor-Doku, abgerufen 28.11.2026). Für macOS-Desktop-Builds reichen laut Tauri die Xcode Command Line Tools; Store-Veröffentlichung benötigt ein Apple-Entwicklerkonto bzw. ein Google-Play-Konto. Builds können über CI (z. B. GitHub Actions) automatisiert werden.
- Ausschließlich **Open-Source**-Komponenten.

## Phasen

| Phase | Inhalt | Konto |
|---|---|---|
| **1a – Zähler (Testversion), App 1.0** | Zähler und Regelwerk, nur lokal. **Zuerst als Android-App** (Capacitor, Android 12+), zusätzlich im Browser nutzbar. Die Daten der Testversion **bleiben erhalten**. | nein |
| **1b – Server und Konten** | Docker-Server: Konten, Gastspieler, Statistik, Synchronisierung. **Self-Hosting-Paket** (siehe unten). Ab hier gilt die Kontopflicht. | ab hier |
| **2 – Lokal spielen** | Das Spiel nach dem Regelwerk auf einem Gerät, nur gegen **echte Personen** (Konto + Gastspieler). Karten, Züge, Melden/automatische Prüfung, Timer, Optionen. | ja |
| **3 – Multiplayer** | Online über den Docker-Server; der Server prüft die Züge. | ja |
| **4 – Store- und Desktop-Apps** | Android ggf. in Stores (vorerst nicht geplant), iOS (Capacitor), Windows, macOS, Linux (Tauri). | – |
| **5 – Computergegner** | Computergegner: lokal ab **3.8.0** (auch ohne Konto), an Online-Tischen und in der Suche ab **3.9.0**; stärkeres „schwer“, Einspruch, Übernahme lokaler Partien und Auffüllen im Crossplay ab **4.0.0**; „schwer“ nochmals stärker ab **4.2.0**; „Experte“ online, Statistik und Abzeichen je Stufe ab **4.5.0**. | nein (lokal) |

## Phase 1a – Funktionsumfang Zähler

- Neues Spiel: 2–8 Spieler anlegen (empfohlen 2–6, Warnhinweis ab 7), ersten Geber wählen.
- Anzeige der aktuellen Runde mit Rundenaufgabe und aktuellem Geber/Startspieler.
- Pro Runde: Ausmacher markieren (bekommt automatisch 0), für alle anderen die **Summe eintippen**; **optional** Restkarten antippen (2–10, B, D, K, A, Joker) – die App rechnet.
- Optionen, die den Zähler betreffen: Sofort-Hand-Bonus (9.2), Strafpunkte für Fehlmeldungen (9.10, manuell eintragbar), bearbeitbare Rundenliste (9.13).
- Knopf „Spieler hat verlassen“: keine Strafe, keine Speicherung, Spieler erscheint nicht in der Endwertung (Regel 8.1).
- Laufende Gesamtsumme, Rangliste mit geteilten Plätzen bei Gleichstand, Sieger nach der letzten Runde.
- Runden nachträglich korrigieren; Spielstand wird automatisch lokal gespeichert.
- **Regelwerk in der App** lesbar (Inhalt von regeln.md, in allen App-Sprachen).
- Sprachen: **Deutsch und Englisch**; als Entwurf (Texte und Regelwerk) ab **4.1.0** auch **Französisch, Spanisch, Italienisch und Ukrainisch**, ab **4.1.1** **Portugiesisch, Polnisch, Niederländisch, Türkisch, Russisch und Esperanto** – zusammen 12 Sprachen.
- **Sprachwahl (ab 4.1.0):** Standard ist „Automatisch“: die erste unterstützte Sprache des Geräts bzw. Browsers, sonst Englisch; ändert sich die Gerätesprache, folgt die App. Wer selbst eine Sprache wählt, behält sie. Die Geräte-Synchronisierung überträgt die Wahl („Automatisch“ bleibt automatisch). Entwürfe sind in der Auswahl markiert; beim Regelwerk gilt im Zweifel die deutsche Fassung. Bildkarten tragen nur auf Deutsch B/D/K, sonst J/Q/K.
- **Haltung (ab 4.1.0):** Startbildschirm, Kopf der Startseite (halb Regenbogen-, halb Ukraine-Flagge), eine Zeile auf der Startseite und ein Abschnitt unter „Über“ zeigen Unterstützung für die Ukraine und für LGBTQ+-Menschen weltweit, mit Links zu UNITED24 (offizielle Spendenplattform der Ukraine, u24.gov.ua) und ILGA World (weltweiter Verband, ilga.org).
  Weitere Übersetzungen werden durch KI erstellt und **müssen von Muttersprachlern geprüft werden**.

### Android (App 1.0)

- Mindestversion **Android 12 (API 31)**, Ziel-API 36. App-ID `io.github.jonasverzockt.romme`, Name „Rommé“.
- Capacitor 8; Zurück-Taste des Geräts navigiert in der App zurück.
- Randlose Darstellung (Edge-to-Edge) gemäß Capacitor-SystemBars-Doku.
- Eigenes Vektor-App-Symbol (zwei Karten), keine Fremdgrafiken.
- Signierte Release-APKs über GitHub Releases (siehe „Vertrieb und Releases“).

## Vertrieb und Releases

- **Verteilung:** über **GitHub Releases**, den **Microsoft Store** (Web-App-Paket, eingereicht im Dezember 2026) und **F-Droid** (Aufnahme beantragt im Dezember 2026, Bauanleitung in `docs/fdroid/`). Kein Google Play und kein Apple App Store, weil beide Gebühren kosten. Ab **4.5.2** steht der Android-`versionCode` als Zahl in der `package.json`, damit F-Droid neue Versionen erkennt.
- APKs werden im Release-Workflow mit dem **eigenen Signaturschlüssel** des Projekts signiert (GitHub-Secrets `ANDROID_*`). Updates lassen sich dadurch ohne Datenverlust drüber installieren.
- **Kanäle:** Ein Tag `vX.Y.Z` auf einem Commit, der nur auf `beta` liegt → **Pre-release „(Beta)“**. Liegt der Commit bereits auf `main` → **normales Release**.
- Die Version steht nur in `package.json` (App, APK und Tag übernehmen sie).
- **Hinweis für später:** Google plant die Android-Entwickler-Verifizierung ab 2027 weltweit; dann muss der Paketname ggf. auch ohne Store bei Google registriert werden (siehe Quellen).

## Plattformen ohne Kosten (ab App 1.3.0)

| Plattform | Weg |
|---|---|
| Android | APK über GitHub Releases; die App meldet neue Versionen (stabil, Beta per Schalter); optional Obtainium |
| Windows, macOS, iPhone, iPad | **Web-Version (PWA)**, ausgeliefert vom Romme-Server unter `/`; installierbar, offline nutzbar, aktualisiert sich mit dem Server |
| Linux | **eigene App mit Tauri** (ab 1.4.0): AppImage aktualisiert sich nach Bestätigung selbst; `.deb`/`.rpm` zeigen neue Versionen mit Download und Installationsbefehl |

- Kein Apple Developer Program, keine Code-Signatur-Zertifikate (Entscheidung: kein Geld ausgeben).
- **Update-Kanäle:** stabil = neuestes Release ohne „Pre-release“; solange es keines gibt, die neueste Beta. Beta = neuestes Release überhaupt. Quelle: GitHub-API (`/releases`), die Browser-Aufrufe erlaubt (CORS).
- Automatische Prüfung höchstens einmal täglich; „Jetzt suchen“ in den Einstellungen.

### Versionen von App und Server (ab 1.6.0)

- Der Server meldet in `/api/v1/info` `minAppVersion` (darunter: Konto und Online-Funktionen gesperrt) und `recommendedAppVersion` (darunter: nur Hinweis). Beide stehen **nur im Code** (`server/src/compat.ts`) und werden je Release bewusst gesetzt; `minAppVersion` steigt nur bei API-Änderungen, mit denen ältere Apps nicht umgehen können.
- Die Apps senden ihre Version bei jeder Anfrage im Header `X-Romme-App-Version`. Der Server lehnt zu alte Apps mit HTTP 426 und `app_outdated` ab (außer `/info`). Apps vor 1.6.0 senden keinen Header und zählen als 1.5.0.
- Umgekehrt kennt die App eine Mindest-Serverversion (derzeit 1.2.0) und meldet „Server veraltet – bitte den Betreiber informieren“.
- Anzeige: Banner auf der Startseite, Ergebnis von „Verbindung testen“ (Server-Version, erforderliche App-Version, eigene Version). Der Punktezähler bleibt immer nutzbar.
- Die Update-Suche bricht nach 15 Sekunden ab, der AppImage-Download nach 5 Minuten.

### Linux-App (ab 1.4.0)

- `apps/desktop/` ist eine Tauri-Hülle um dieselbe Web-App wie Android und die PWA. Gebaut wird auf `ubuntu-22.04`, damit das AppImage auch auf älteren Distributionen läuft.
- Die App erkennt ihr Paketformat über die Information, die der Tauri-Bundler ins Programm schreibt (`bundle_type`).
- **AppImage-Updates:** Jedes Release enthält `romme-update.json` (Tauri-Updater-Format) und die Signatur des AppImages. Die App wählt das Release nach Kanal (wie bei Android) und übergibt dessen `romme-update.json` dem Tauri-Updater. Der prüft die Signatur mit dem in der App hinterlegten öffentlichen Schlüssel, ersetzt die AppImage-Datei und startet neu. Angenommen werden nur Adressen unter `github.com/JonasVerzockt/Romme/releases/download/`.
- Signierschlüssel: GitHub-Secrets `TAURI_SIGNING_PRIVATE_KEY` und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Geht der private Schlüssel verloren, können installierte AppImages keine Updates mehr annehmen (dann neue Version manuell herunterladen).
- **`.deb`/`.rpm`:** die App zeigt neue Versionen mit Download-Knopf und Befehl (`sudo apt install ./…deb` bzw. `sudo dnf install ./…rpm`).
- Lizenzen der Rust-Bibliotheken werden beim Build an `THIRD-PARTY-NOTICES.txt` angehängt (`scripts/rust-notices.mjs`) und sind in der App unter „Über“ lesbar.

## Phase 1b – Detailplan (Server und Konten)

### Ziel

Ein selbst hostbarer Server mit Konten. Die App kann sich anmelden; Zähler und Regelwerk bleiben ohne Konto nutzbar. Phase 1b schafft die Grundlage für Phase 2 (lokales Spiel mit Statistik) und Phase 3 (Multiplayer).

### Umfang

| Bereich | Inhalt |
|---|---|
| Server | REST-API (JSON), Konten, Anmeldung, Sitzungen, Kontolöschung, Datenexport, Gesundheitsprüfung (`/health`) |
| Datenbank | PostgreSQL mit versionierten Migrationen; Tabellen für Statistik und „Spiel verlassen“ werden schon angelegt, gefüllt ab Phase 2 |
| App | Bildschirme „Anmelden“, „Registrieren“, „Konto“ (abmelden, löschen, Daten exportieren), „Einstellungen“ mit **Server-Adresse** |
| Gastspieler | bleiben rein lokal (keine Server-Daten) |
| Self-Hosting | `Dockerfile`, `docker-compose.yml` (Server + PostgreSQL), `.env.example`, Anleitung, Image in der GitHub Container Registry |
| Betrieb | Logs ohne Passwörter/Tokens, Backup-Anleitung (`pg_dump`), Registrierung per Einstellung offen / nur mit Einladung / geschlossen |

### Technik (Vorschlag, alles Open Source)

| Baustein | Vorschlag | Lizenz |
|---|---|---|
| HTTP-Server | Fastify | MIT |
| Rate-Limit | @fastify/rate-limit | MIT |
| Datenbankzugriff | Kysely (typsicherer SQL-Builder) + pg | MIT |
| Eingabeprüfung | Zod (gemeinsame Schemas für App und Server) | MIT |
| Passwort-Hashing | Argon2id aus Node.js selbst (`crypto.argon2`, seit Node 24.7) – kein Zusatzpaket | MIT |
| Logging | pino | MIT |
| Teilen/Kopieren (App) | @capacitor/share, @capacitor/clipboard | MIT |
| Später Multiplayer | @fastify/websocket | MIT |

### Sicherheit und Datenschutz

- Passwörter mit **Argon2id**, mindestens 19 MiB Speicher, 2 Iterationen, Parallelität 1 (OWASP-Empfehlung).
- Sitzungen als zufällige Tokens; in der Datenbank nur als Hash gespeichert, ablaufend, einzeln widerrufbar (z. B. „überall abmelden“).
- Nur **HTTPS** (Android blockiert unverschlüsseltes HTTP standardmäßig); TLS direkt im Server oder über einen optionalen Proxy.
- Rate-Limits für Anmeldung und Registrierung.
- **DSGVO:** Datensparsamkeit (nur Konto-ID, Anzeigename, Passwort- und Wiederherstellungscode-Hash, keine E-Mail), Konto löschen (Art. 17), Datenexport als JSON (Art. 20), Datenschutzerklärung als Vorlage für Betreiber. Rechtliche Pflichten (z. B. Impressum) muss jeder Betreiber selbst prüfen – keine Rechtsberatung.

### API (Entwurf)

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/health` | Lebenszeichen für Docker/Monitoring |
| GET | `/api/v1/info` | Server-Version, Registrierungsmodus |
| POST | `/api/v1/auth/register` | Konto anlegen → Konto-ID + Wiederherstellungscode |
| POST | `/api/v1/auth/login` | Anmelden → Token |
| POST | `/api/v1/auth/logout` | Sitzung beenden |
| POST | `/api/v1/auth/logout-all` | alle Sitzungen beenden |
| POST | `/api/v1/auth/recover` | neues Passwort mit Wiederherstellungscode → neuer Code |
| GET/PATCH | `/api/v1/me` | eigenes Konto lesen / Anzeigenamen ändern (Konto-ID ist fest) |
| POST | `/api/v1/me/password` | Passwort ändern (andere Geräte werden abgemeldet) |
| GET | `/api/v1/me/export` | Datenexport (JSON, ohne Geheimnisse) |
| DELETE | `/api/v1/me` | Konto löschen (Passwort zur Bestätigung) |

### Neue Module

```
packages/api/      gemeinsame Schemas (Zod) und Typen für App und Server
packages/client/   API-Client der App (Token-Speicher, Server-Adresse)
server/            Fastify-Server, Migrationen, Dockerfile (AGPL-3.0)
deploy/            docker-compose.yml, .env.example, Proxy-Beispiel
```

### Schritte

1. **1b.1** ✅ – Server-Grundgerüst, `/health`, `/api/v1/info`, Datenbank + Migrationen, TLS aus Dateien (Neuladen ohne Neustart), Docker-Image + Compose, CI-Tests mit PostgreSQL.
2. **1b.2** ✅ – Registrierung (Konto-ID, Wiederherstellungscode), Anmeldung, Sitzungen, Rate-Limits, `romme-admin`, TLS aus Dateien, Tests.
3. **1b.3** ✅ – App: Einstellungen mit Server-Adresse, Anmelden/Registrieren/Konto, „Kopieren / Teilen“ für ID und Code.
4. **1b.4** ✅ – Kontolöschung, Datenexport, Passwort-Wiederherstellung, Datenschutz-Vorlage.
5. **1b.5** ✅ – Image in der GitHub Container Registry, Self-Hosting-Anleitung (inkl. Proxmox-LXC), Backup-Anleitung.

Die App-Version steigt mit 1b auf **1.1.0**.

### Entscheidungen zu Phase 1b

| Thema | Entscheidung |
|---|---|
| E-Mail | **Kein E-Mail-Versand.** Keine E-Mail-Adresse im Konto. |
| Konto-ID | **Zufällig erzeugt, merkbar, nicht änderbar**, z. B. `bako-tiru-57` (zwei Silbengruppen + zwei Ziffern; ohne Wortliste). Dient zur Anmeldung. |
| Anzeigename | **3–16 Zeichen** (bis 1.4: 3–12), frei wählbar, darf doppelt vorkommen, jederzeit änderbar. |
| Anmeldung | Konto-ID + Passwort. |
| Passwort | **15–128 Zeichen**, keine Zusammensetzungsregeln (NIST SP 800-63B-4: mindestens 15 Zeichen, wenn das Passwort der einzige Faktor ist). |
| Sitzungen | 90 Tage gültig ab letzter Nutzung; „überall abmelden“ möglich; Passwortänderung meldet andere Geräte ab. |
| Rate-Limits | pro IP: Registrierung 5/Stunde, Anmeldung 10/Minute, Wiederherstellung 5/Stunde, Konto-Aufrufe 60/Minute. |
| Passwort vergessen | **Wiederherstellungscode** (einmalig bei der Registrierung angezeigt, nur als Hash gespeichert; nach Benutzung wird ein neuer erzeugt) + **Konsolenbefehl** für den Betreiber (`romme-admin reset-password <id>`). |
| Sichern/Teilen | Nach der Registrierung: Knopf **„Kopieren / Teilen“** für Konto-ID + Wiederherstellungscode (Capacitor Share und Clipboard, beide MIT). |
| Registrierung | **Offen für alle**, mit Rate-Limits pro IP-Adresse. |
| Daten der Testversion | **Bleiben erhalten** (Zähler-Partien sind ohnehin lokal). |
| Projekt-Server | **Proxmox-LXC mit Debian 13**, Container-Optionen `nesting=1` und `keyctl=1`, darin Docker. |
| HTTPS | Ohne Reverse-Proxy: Der Server liest **Zertifikat und Schlüssel aus Dateien** (Pfade per `.env`) und lädt sie bei Erneuerung neu. Wie das Zertifikat beschafft wird, entscheidet der Betreiber (beim Projekt-Server: eigenes ACME-Werkzeug per DNS-API). |
| Projekt-Server | Standard-Adresse in der App: **`https://romme.jonasverzocktserver.de:7843`** (in den Einstellungen änderbar, beim Bauen per `VITE_ROMME_SERVER_URL` überschreibbar). |
| Datenschutz | Keine IP-Adressen im Log; Link zur Datenschutzerklärung per `ROMME_PRIVACY_URL`; Vorlage in `deploy/PRIVACY-TEMPLATE.*.md`. |
| CORS | Der Server erlaubt Aufrufe von jeder Herkunft (`*`), weil die Anmeldung per Bearer-Token im Header läuft und keine Cookies verwendet werden. |
| Port | **Nicht 443, 8443 oder 4443.** Standard `7843`, per `.env` änderbar. Die App-Adresse lautet dann z. B. `https://romme.example.de:7843`. |

## Phase 2 – Detailplan (lokal spielen)

### Ziel

Rommé nach dem Regelwerk auf **einem Gerät** spielen, gegen echte Personen. Mindestens **ein Konto** ist Pflicht (das des Geräts), dazu Gäste; ab Schritt 2.7 auch weitere Konten per QR-Code. Version **2.0.0** ist die erste spielbare Fassung.

### Schritte

| Schritt | Inhalt | Version |
|---|---|---|
| **2.1** ✅ | Spiel-Logik in `packages/core` (ohne Oberfläche, mit Tests): 110 Karten mit ID, Mischen mit sicherem Zufall, Geben, Zugablauf, Prüfung von Folgen/Sätzen/Jokern, Rundenaufgaben, Rauskommen, Anlegen, Joker tauschen, Sofort-Hand, Neumischen, Runde ohne Gewinner, Wertung | – |
| **2.2** ✅ | Spielen an einem Gerät: Partie anlegen (Konto + Gäste, Geber wählen), Weitergabe-Bildschirm mit Sichtschutz, Hand (überlappend, wischbar, sortierbar), Ziehen/Abwerfen, Kombinationen bauen, Rundenende, automatisches Speichern | 2.0.0 |
| **2.3** ✅ | Melden: Knopf auf dem Weitergabe-Bildschirm bis zum Ziehen des Nächsten, Rücknahme falscher Züge, Fehlmeldungen im Protokoll; Option 9.9 | 2.0.0 |
| **2.4** ✅ | Optionen 9.2, 9.4–9.8, 9.10, 9.11 (a–c), 9.12, 9.13; Zug-Timer 9.3 (Standard 60 s) mit Ablauf 4.1; Verlassen 8.1. Server: `http://` auf dem HTTPS-Port wird per **308** auf `https://` (gleicher Host, Port, Pfad) umgeleitet; dazu **HSTS** (nur dieser Hostname, ohne Subdomains, per `.env` abschaltbar) | 2.1.0 |
| **2.5** ✅ | Räuber-Rommé 9.1 (Knopf „Umbauen“, Tischkarten auf eine Werkbank, Abwerfen erst mit leerer Werkbank), Übungsmodus 9.14 (offene Karten, Hinweise a–e) – Details im Regelwerk v0.5 | 2.2.0 |
| **2.6** ✅ | Statistik: Server-Tabellen, Hochladen/Synchronisieren, Statistik-Bildschirm, Abzeichen | 2.3.0 |
| **2.7** ✅ | Mitspieler mit Konto per QR-Code vom eigenen Handy (oder Code zum Abtippen); nur Konten auf **demselben Server**; Code 5 Minuten und einmal gültig, nur vor dem Start; die Partie zählt automatisch auch in der Statistik des Mitspielers (Knopf „Nicht meine Partie“); Verlassen zählt für sein Konto; gelöschte Konten erscheinen als „gelöschtes Konto“ | 2.4.0 |

Zwischenstände erscheinen als Beta auf `beta`; der Projektinhaber gibt Versionen als stabil auf `main` frei. **2.0.0** ist stabil; **2.1.0 bis 2.3.0 sind Betas**, die **nächste stabile Version ist das Ende von Phase 2 (2.4.0)**.

### Entscheidungen zu Phase 2

| Thema | Entscheidung |
|---|---|
| Weitergabe | Nach jedem Zug: „Gib das Gerät an …“, die Hand erscheint erst nach Tippen |
| Melden | Knopf auf dem Weitergabe-Bildschirm, bis der nächste Spieler zieht |
| Konto | Mindestens ein Konto ist Pflicht; Gäste beliebig |
| Regelklärungen | im Regelwerk v0.4 (Neumischen ohne oberste Karte, Runde ohne Gewinner nach dem 6. leeren Nachziehstapel, Joker am Rand, Joker-Grenzen beim Anlegen, Joker tauschen auch in eigenen Kombinationen, Partie endet bei einem verbliebenen Spieler, Sonderregeln Runde 8) |
| Geber | wird lokal ausgewählt, im Multiplayer zufällig |
| Kartenbild | **eigenes Design** als Standard: große Eckzeichen, schlichte Bildkarten, ein Joker-Motiv, Rückseite im App-Grün; klassisch **schwarz/rot**, zuschaltbar ein **Vier-Farben-Modus** für Farbenblinde |
| Klassische Karten | zusätzlich umschaltbar (ab 2.1.0): gemeinfreie *Vector-Playing-Cards* (Byron Knoll; Public Domain bzw. WTFPL), Quelle: https://github.com/notpeter/Vector-Playing-Cards – beim Bau einmalig als kleine PNGs gerendert (`scripts/classic-cards.cjs`, zusammen ~0,8 MB statt 8 MB), erst bei Bedarf geladen |
| Darstellung der Hand | überlappend in einer wischbaren Reihe; Entwurf wird vor dem Ausbau abgestimmt |

## Phase 3 – Entscheidungen (online spielen)

| Thema | Entscheidung |
|---|---|
| Spielweise | primär **live** mit Zug-Timer; als Option später **gemütlich über Stunden/Tage** (braucht Benachrichtigungen) |
| Technik | WebSockets (`@fastify/websocket`, MIT); der **Server ist die einzige Wahrheit**: mischt, verteilt, prüft jeden Zug; jeder sieht nur seine Karten |
| Mitspieler finden | zuerst **private Tische** (Link/Code), dann **öffentliche Lobby**, zuletzt **automatische Suche** nach Wertung |
| Melden | entfällt online – der Server prüft jeden Zug (9.9 immer an) |
| Verbindungsabbruch | bis **5 Minuten** Rückkehr möglich, solange spielt der Timer automatisch (4.1); nach **5 Minuten oder 3 verpassten Zügen** gilt der Spieler als „hat verlassen“ (8.1) |
| Lokal + online gemischt | nein – online hat jeder sein eigenes Gerät |
| Kommunikation | **feste Kurznachrichten/Emojis**, kein freier Chat. Übertragen wird nur eine Kennung, jeder liest sie in seiner Sprache; Sprechblase am Spieler (~4 s). 18 Kurznachrichten: Hallo!, Viel Glück!, Gut gespielt!, Glückwunsch!, Danke!, Sorry!, Moment bitte …, Bin gleich zurück, Oh nein!, Knapp!, Noch eine Partie?, Tschüss!, Der Joker gehört mir!, Das war meine Karte!, Gleich bin ich draußen …, Starker Zug!, Glück gehabt!, Heute ist nicht mein Tag. 12 Emojis des Geräts: 👍 👏 😄 😅 😮 🤔 😢 😎 🎉 🃏 ⏳ 🙈. Jederzeit sendbar, höchstens 1 je 3 s und 10 je Minute; einzelne Spieler oder alle stummschaltbar, Einstellung „Kurznachrichten aus“; nicht gespeichert (nur live weitergeleitet); nur online; ab **4.3.0** erscheinen sie zusätzlich unten am Bildschirm, solange die Spielerleiste weggescrollt ist |
| Spielverlauf (4.3.0) | Online steht wie lokal, wer vom Stapel gezogen oder welche Karte von der Ablage genommen hat; ein aufklappbarer **Spielverlauf** zeigt die letzten 12 Züge (gezogen, Kombinationen gelegt, angelegt, Joker getauscht, abgeworfen). Karten vom Stapel bleiben geheim. **Ausmachen**, online und lokal: Zusammenfassung („Anna hat ausgemacht: 2 Kombinationen gelegt, 1 Karte angelegt, 7♥ abgeworfen“, bei Handrommé eigener Text), und die im letzten Zug gelegten Karten leuchten während der Prüfzeit (auch in der Lupe) |
| Zuschauer | keine |
| Tischgröße online | **2–6 Spieler** |
| Ranking | OpenSkill wie geplant; nur fertig gespielte Online-Partien mit mindestens 2 Konten |
| Crossplay | Weg A (Server-Föderation) mit öffentlicher Serverliste, siehe „Offene Fragen“ |

### Schritte Phase 3

| Schritt | Inhalt | Version |
|---|---|---|
| **3.1** | Online-Grundlage: WebSocket-Verbindung, **private Tische** (anlegen, Code/Link, Warteraum, Start durch den Gastgeber), Server spielt mit der Spiel-Logik und prüft jeden Zug, jeder sieht nur seine Karten, Zug-Timer auf dem Server, Verbindungsabbruch (5 Minuten / 3 verpasste Züge), Kurznachrichten; Online-Partien zählen in der Statistik | 3.0.0 |
| **3.2** | Ranking mit OpenSkill: ewig und je Quartal, Standardregeln und je Regelsatz, Ranglisten-Bildschirm, Abmelden, Saison-Abzeichen; dazu **Ping** zum Server für jeden am Tisch (alle 5 s vom Server gemessen) | 3.1.0 |
| **3.3** | Öffentliche Lobby mit offenen Tischen | 3.2.0 |
| **3.4** | Gemütlich über Stunden/Tage, Benachrichtigungen | 3.3.0 |
| **3.5** | Automatische Suche nach Wertung | 3.4.0 |
| **3.6** | Crossplay (Föderation) und öffentliche Serverliste | 3.5.0 |

#### Entscheidungen zu 3.3 (öffentliche Lobby)

| Thema | Entscheidung |
|---|---|
| Öffentlich | Schalter beim Eröffnen (Standard: privat); der Gastgeber kann einen Tisch im Warteraum auch nachträglich öffentlich machen |
| Anzeige je Tisch | Gastgeber (mit Betreiber-Abzeichen), Plätze (z. B. 2/6), Rangliste, Timer, Optionen, Durchschnittswert der Spieler in dieser Liste; sortiert: fast volle Tische zuerst, dann die ältesten |
| Start | Gastgeber startet, sobald **alle „bereit“** sind; optional **automatisch**, wenn die gewählte Spielerzahl erreicht ist und alle bereit sind; ist der Gastgeber **2 Minuten** ohne Verbindung, wird der nächste Spieler Gastgeber |
| Wertgrenzen | vorerst keine (später mit der automatischen Suche) |
| Verfall | Warteraum ohne Start nach **30 Minuten** weg; Gastgeber allein und offline: nach **5 Minuten** |
| Grenzen | höchstens **1 eigener öffentlicher Tisch**, Plätze an höchstens **3 Tischen** zugleich |
| Rauswerfen | nur vor dem Start; wer rausgeworfen wurde, kann diesem Tisch nicht wieder beitreten |
| Blockieren | wer jemanden blockiert, sitzt nie mit ihm am selben öffentlichen Tisch; Liste gespeichert, im Datenexport, mit dem Konto gelöscht |
| Aktualisierung | live über die bestehende Verbindung |
| Sprache | kein Filter, alle sehen alle Tische |

#### Entscheidungen zu 3.4 (gemütlich über Stunden/Tage, Benachrichtigungen)

| Thema | Entscheidung |
|---|---|
| Zugzeit | beim Eröffnen wählbar: 1 h, 8 h, 24 h (Standard) oder 72 h; Live oder gemütlich wird beim Eröffnen festgelegt und bleibt so |
| Zeit abgelaufen | der Server zieht und wirft automatisch ab (wie live); nach 3 verpassten Zügen gilt man als „hat verlassen“; die 5-Minuten-Regel für Verbindungsabbrüche gilt nicht |
| Speichern | **alle** Tische (live und gemütlich) in der Datenbank – auch ein Server-Update beendet dann keine Partie mehr |
| Benachrichtigungen | **Web Push** (RFC 8030, VAPID RFC 8292; npm `web-push`, MPL-2.0) für Browser/Web-App und **UnifiedPush** (z. B. mit ntfy) für die Android-App; kein Firebase; Linux-App nur Hinweis, solange sie läuft |
| Anlässe | „Du bist am Zug“, „Partie hat begonnen“, „Partie ist zu Ende“, „Nur noch 1 Stunde für deinen Zug“ – einzeln abschaltbar |
| Inhalt | so wenig wie möglich (z. B. „Rommé: Du bist am Zug (Tisch von Anna)“), keine Karten, keine Punkte |
| Nachtruhe | 22–8 Uhr in der Zeitzone des Spielers am Zug: Benachrichtigungen werden zurückgehalten **und** die Zugzeit hält an |
| Grenzen | höchstens 3 Live-Tische und zusätzlich 10 gemütliche Tische |
| Wertung | in denselben Ranglisten wie live |
| Lobby | gemütliche Tische stehen mit in den offenen Tischen, markiert mit ihrer Zugzeit |
| Kurznachrichten | bleiben ungespeichert (nur live weitergeleitet) |
| Version | 3.3.0 |
| Folgen (Zusatz) | folgen am Tisch (Warteraum und Spiel), in der Rangliste und per Konto-ID in der Freundesliste; der andere sieht „Folgt dir“ und kann zurückfolgen; **erst bei gegenseitigem Folgen** sieht man: online/offline, „sitzt im Warteraum“/„spielt gerade“ und kann sich an den Tisch setzen (wenn öffentlich oder eingeladen); Einladung an den eigenen Tisch (Benachrichtigung/Push); Einstellung „Online-Status niemandem zeigen“; Blockieren beendet das Folgen in beide Richtungen; höchstens 200 gefolgte Konten; im Datenexport, mit dem Konto gelöscht |

#### Entscheidungen zu 3.5 (automatische Suche nach Wertung)

| Thema | Entscheidung |
|---|---|
| Auswahl | Rangliste (nur **Standard** oder **Räuber-Rommé** – Hausregeln nicht in der Suche), live oder gemütlich, Spielerzahl als Mehrfachauswahl 2–6 (Standard 2–4) |
| Zugzeit | wählbar (live z. B. 30/60/90/120 s, gemütlich 1/8/24/72 h); nur Gegner mit derselben Zeit – mit Schalter **„Zugzeit egal“** auch andere, gespielt wird dann die häufigste Wahl (bei Gleichstand die längere) |
| Wertbereich | zuerst ±300, alle 30 s um 100 weiter, nach 3 Minuten ohne Grenze; gemütlich weitet sich der Bereich stündlich; vorläufige Spieler zählen mit ihrem aktuellen Wert |
| Gefunden | alle bekommen „Partie gefunden – annehmen?“ mit **20 s** Zeit; los geht es erst, wenn alle angenommen haben |
| Ablehnen | wer ablehnt oder nicht reagiert, fliegt aus der Suche, die anderen suchen weiter; nach 3 Ablehnungen in 10 Minuten 5 Minuten Suchsperre |
| Verbindung weg | live: sofort raus; gemütlich: Suche bleibt bis zu 24 h, bei Fund Benachrichtigung und 30 Minuten zum Annehmen |
| Gruppe | mit bis zu 3 gegenseitigen Freunden zusammen suchen; der Gründer wählt Liste, Zeit und Spielerzahl (die anderen sehen sie vor dem Annehmen); gezählt wird der Durchschnittswert der Gruppe; lehnt einer ab, fliegt die ganze Gruppe raus (Sperrregel für den Ablehnenden) |
| Wertgrenzen | öffentliche Tische: der Gastgeber kann „Wert von … bis …“ einstellen; wer außerhalb liegt, sieht den Tisch nicht |
| Sonstiges | Blockierte kommen nie zusammen; Freunde werden nicht bevorzugt; nur auf dem eigenen Server (gemeinsame Suche erst mit Crossplay) |
| Version | 3.4.0 |
| Speichern | Suchen und Gruppen liegen nur im Arbeitsspeicher (ein Server-Neustart beendet sie, nicht aber laufende Partien); gefundene Partien sind normale, gespeicherte Tische |

#### Entscheidungen zu 3.6 (Crossplay und öffentliche Serverliste)

| Thema | Entscheidung |
|---|---|
| Grundlage | jeder Server hat ein Schlüsselpaar (Ed25519, RFC 8032), veröffentlicht mit Protokollversion unter `/.well-known/romme` (RFC 8615); Konten heißen `konto-id@server`; Server-zu-Server-Anfragen signiert (RFC 9421) |
| An fremden Tisch | **direkte Verbindung mit Passierschein:** der Heimatserver stellt einen kurzlebigen, signierten Ausweis aus; die App verbindet sich damit direkt zum fremden Server, der die Signatur prüft |
| Umfang | private Tische per Code/Link (Link enthält den Server) · öffentliche Tische vertrauter Server in der Lobby · **automatische Suche** über vertraute Server (jeder Server tauscht seine Suchliste signiert mit den Partnern aus; den Tisch legt der Server des am längsten Wartenden an) · **Freunde** über `konto-id@server` (Online-Status, Einladungen über signierte Anfragen zwischen vertrauten Servern) |
| Wertung | serverübergreifende Partien zählen in der **Statistik**, **nicht** in der Rangliste |
| Vertrauen | Partner trägt der Betreiber selbst ein (Standard: keine); zusätzlich Schalter „Allen Servern der öffentlichen Liste vertrauen“ |
| Serverliste | `servers.json` im Repo: Name, Adresse, Schlüssel-Fingerabdruck, Sprache/Region, Kontakt, optional Datenschutz-Link; Einträge per Pull Request, Prüfung durch den Projektinhaber; die App zeigt die Liste bei Server-Adresse und Registrierung und prüft den Schlüssel; ohne GitHub geht die Eingabe von Hand weiter |
| Fremde Namen | Anzeigename mit Server-Kürzel (z. B. „Anna · romme.example.de“); Betreiber-Abzeichen nur für den eigenen Server |
| Blockieren | über die volle Kennung `konto-id@server`, auch für fremde Spieler |
| Versionen | Server reden nur bei passender Protokollversion miteinander; sonst „Dieser Server ist nicht kompatibel“ |
| Datenschutz | der fremde Server erfährt Konto-ID, Anzeigename, Heimatserver, Ping; Partie gespeichert, solange der Tisch besteht |
| Version | 3.5.0 |

Umsetzung in Stufen: **3.5.0** – Grundlage (Schlüssel, `/.well-known/romme`, Passierschein, signierte Ergebnisse an die Heimatserver), private Tische per Code/Link, Blockieren über `konto-id@server`, Partnerverwaltung mit `romme-admin trust-add/-remove/-list/show-identity`, öffentliche Liste in den Einstellungen (über den eigenen Server abgerufen). **Später:** öffentliche Tische der Partner in der Lobby, automatische Suche über Server hinweg, Freunde über `konto-id@server`.

#### Entscheidungen zu 3.6, Stufe 2 (Version 3.6.0)

| Thema | Entscheidung |
|---|---|
| Umfang | Lobby, Freunde und automatische Suche über Server hinweg zusammen in **3.6.0** |
| Lobby | der eigene Server holt die öffentlichen Tische der Partner (signiert, etwa alle 15 s, zwischengespeichert) und zeigt sie gemischt mit den eigenen; fremde Tische mit Server-Kürzel, Filter „nur mein Server“ |
| Wertgrenzen | gelten für Gäste anderer Server nicht; der Tisch zeigt für sie „ohne Wertung“ |
| Freunde | folgen über `konto-id@server`; Online-Status, Tisch und Einladungen über signierte Anfragen zwischen den beiden Servern, nur bei gegenseitigem Folgen; Grenzen und „Online-Status verbergen“ gelten gemeinsam für eigene und fremde Konten |
| Suche | Schalter „auch auf Partnerservern suchen“ (Standard: aus); Suchlisten signiert zwischen Partnern ausgetauscht, den Tisch legt der Server des am längsten Wartenden an |
| Fremde Links im Browser | der fremde Server zeigt einen Hinweis: Link in der eigenen App bzw. auf dem eigenen Server unter „Partie beitreten“ öffnen, mit Kopier-Knopf |
| Serverliste beim Start | ohne eingestellten Server zeigt der Startbildschirm die öffentliche Liste, direkt von GitHub geladen (Hinweis im Datenschutz-Text der App) |
| Partner sichtbar | Server-Info zeigt die Partnerserver (Name und Adresse) |
| Protokoll | neue Server-zu-Server-Anfragen als Protokoll 2; mit Partnern auf Protokoll 1 weiter Stufe 1, ohne die neuen Funktionen |

Umgesetzt in **3.6.0**: signierte Endpunkte `POST /federation/v1/lobby`, `follow`, `presence`, `invite`, `search-sync`, `search-claim`, `search-answer`, `search-result`; `/.well-known/romme` meldet zusätzlich `protocolMax: 2`. In **3.6.1**: Einladungen von Freunden auf Partner-Servern kommen auch als Push (Antippen zeigt die Einladung zum Annehmen oder Ablehnen). Außerdem in 3.6.0: **Karten selbst sortieren** (ziehen, Modus „Eigene“, neue Karten rechts, Reihenfolge nur auf dem Gerät).

#### Geräte-Sync (umgesetzt in 3.7.0)

| Thema | Entscheidung |
|---|---|
| Umfang | alles Lokale: Punktezähler-Spiele, lokale Partien nach Regeln, Einstellungen, lokale Statistik |
| Weg | über das eigene Konto, **Ende-zu-Ende-verschlüsselt** (der Server kann die Daten nicht lesen, der Schlüssel liegt nur auf den Geräten) |
| Konflikte | je Eintrag gewinnt der neueste Stand |
| Schlüssel | eigene **Sync-Passphrase** (nicht das Login-Passwort): erstes Gerät wählt sie, jedes weitere gibt dieselbe ein; PBKDF2-HMAC-SHA256 mit 600.000 Iterationen (OWASP), AES-256-GCM, Kennungen per HMAC-SHA256 – alles mit der Web Crypto API, ohne neues Paket |
| Ablauf | immer im Hintergrund, in beide Richtungen: nach jeder Änderung (2 s), beim Start, beim Zurückkehren in die App und jede Minute; zusätzlich Knopf „Jetzt synchronisieren“ |
| Löschen | wird mit übertragen (Lösch-Markierung, das Neueste gewinnt) |
| Passphrase vergessen | „Sync neu beginnen“: Daten auf dem Server werden gelöscht und vom Gerät neu hochgeladen; andere Geräte behalten ihre Daten und brauchen die neue Passphrase |
| Nicht synchronisiert | Server-Adresse, Anmeldung, Push, Update-Prüfung, Hintergrundmusik (Download je Gerät), eigene Kartenreihenfolge |

Umgesetzt in **3.7.0**: `GET/PUT/DELETE /api/v1/me/sync` (Passphrasen-Parameter), `GET/PUT /api/v1/me/sync/items` (verschlüsselte Einträge, je Konto höchstens 10.000); im Datenexport enthalten, mit dem Konto gelöscht.

Hinweis zu 3.1: Laufende Tische lagen bis 3.2.0 nur im Arbeitsspeicher des Servers. Seit 3.3.0 (Schritt 3.4) werden alle Tische in der Datenbank gespeichert; ein Neustart oder Update beendet keine Partie mehr.

## Phase 5 – Computergegner

Umgesetzt **lokal in 3.8.0**, an Online-Tischen und in der Suche in **3.9.0**, erweitert in **4.0.0**.

- **Namen:** feste Namen aus einer Liste (Lotte, Anton, Greta, Emil, Frieda, Karl, Mila, Oskar) mit 🤖 und sichtbarer Stufe, z. B. „🤖 Lotte (mittel)“.
- **Tempo:** fest, etwa **2 Sekunden** je Schritt (erst ziehen, dann auslegen und abwerfen).
- **Stärke** je Computergegner wählbar:
  - **leicht:** legt aus, sobald es geht, wirft eher zufällig ab, nimmt selten von der Ablage.
  - **mittel:** plant Kombinationen, tauscht Joker, wirft die unnützeste Karte ab.
  - **schwer:** zusätzlich merkt er sich, was die anderen von der Ablage nehmen und abwerfen, und gibt ihnen ungern passende Karten; baut beim Räuber-Rommé (9.1) den Tisch um; wartet mit Sofort-Hand-Bonus (9.2) auf ein Handrommé, solange niemand kurz vor dem Ausmachen ist.
- **Ohne Konto und offline** spielbar (dann mindestens ein Computergegner); die Statistik bleibt dann auf dem Gerät. Mit Konto wird die Partie wie jede andere hochgeladen.
- **Mischen:** beliebig viele Menschen und Computergegner an einem Gerät, 2–8 Spieler (empfohlen bis 6). Mit nur einem Menschen entfällt die Geräteübergabe.
- **Alle Regeloptionen** werden unterstützt. Jeder Zug eines Computergegners wird vor dem Spielen gegen die Regeln geprüft; er macht keine falschen Züge.
- **Statistik:** Partien gegen Computer zählen in der persönlichen Statistik, sind in der Zusammenfassung markiert und filterbar („alle Partien“, „nur gegen Menschen“, „gegen Computer“).
- **Fairness:** Ein Computergegner sieht nur, was ein Mensch an seinem Platz sähe: eigene Hand, Tisch, Ablage und was die anderen genommen oder abgeworfen haben – nie den Stapel oder fremde Hände.
- **Online (3.9.0):** Gastgeber füllen freie Plätze im Warteraum mit Computergegnern (Stufe wählbar, jederzeit wieder entfernbar); der Server spielt ihre Züge und prüft jeden. In der Suche gibt es den Schalter „Mit Computergegnern auffüllen“: Kommt nach 1 Minute (gemütlich: 2 Stunden) kein voller Tisch zustande, füllen Computergegner bis zur größten gewählten Spielerzahl auf; andere Suchende mit demselben Schalter kommen mit an den Tisch. Verlässt der letzte Mensch die Partie, endet sie.
- **4.0.0 – stärkeres „schwer“:** zählt Karten (wie viele Karten, die ein Paar ergänzen, noch ungesehen sind) und denkt voraus: Es verteilt die ungesehenen Karten viele Male zufällig auf die anderen Hände und den Stapel (Karten, die jemand sichtbar von der Ablage nahm, bleiben bei ihm), spielt für jeden der besten Abwürfe und für „Stapel oder Ablage“ die nächsten Runden mit „mittel“ durch und wählt, was im Schnitt am besten endet („Determinisierung“, Monte-Carlo; vgl. Cowling, Powley, Whitehouse 2012, *Information Set Monte Carlo Tree Search*, IEEE TCIAIG 4(2)). Bedenkzeit je Entscheidung höchstens 250 ms in der App, 80 ms auf dem Server (er spielt die Bots aller Tische).
- **4.2.0 – „schwer“ noch stärker:** wägt auch ab, Kombinationen in der Hand zu behalten (die anderen können nicht anlegen, später geht es auf einmal aus), spielt je gedachter Verteilung 5 statt 3 Runden durch und schätzt unfertige Hände genauer (Karten in Kombinationen zählen weniger). In der App denkt es in einem Web Worker während der 2-Sekunden-Pause zwischen zwei Schritten (bis 1,5 s, die App bleibt flüssig). Gemessen (80 gespiegelte Partien zu viert gegen das „schwer“ aus 4.1.1 und zwei „mittel“): etwa 16 % weniger Punkte. Verworfen, weil es nicht half: Gegnerhände nach ihren Abwürfen verteilen, Kartenzählen beim Ziehen.
- **4.3.1 – keine Endlosrunden:** Ein Computergegner nimmt keine Karte von der Ablage, die er in dieser Runde schon selbst abgeworfen hat. Vorher konnten sich zwei „mittel“ Karten endlos hin- und herreichen, ohne dass jemand vom Stapel zog (in reinen Bot-Testpartien hing jede zweite in Runde 6–8); mit Menschen am Tisch endete die Runde zwar, konnte sich aber ziehen.
- **4.5.0 – „Experte“ (nur online):** eine vierte Stufe, die wie „schwer“ vorausdenkt, die durchgespielten Verläufe aber nach einer Runde von einem kleinen neuronalen Netz bewerten lässt (208 Zahlen pro Tisch: Spielstand, Hände-Größen, eigene und gesehene Karten; zwei Schichten mit je 32 Neuronen). Das Netz lernt aus Selbstspiel von „schwer“ (PyTorch, nur CPU) und wird in TypeScript ohne Zusatzbibliothek ausgewertet. Gemessen auf dem Server (80 ms, 200 gespiegelte Partien zu viert gegen „schwer“): etwa 17 % weniger Punkte, in 77 von 100 Verteilungen besser. Weil es bei der App-Bedenkzeit (1,5 s) noch keinen Vorteil zeigt, gibt es die Stufe vorerst nur an Online-Tischen und in der Suche. Die Gewichte liegen mit dem Trainingsrezept im Server (`server/src/live/expert-net.json`); `training/reproduce.sh` trainiert sie nach, `ROMME_EXPERT_WEIGHTS` setzt eigene Gewichte oder schaltet die Stufe ab (`off`). Server, die sie nicht anbieten, spielen sie als „schwer“.
- **4.5.0 – Statistik und Abzeichen je Stufe:** Die Statistik zeigt je Computer-Stufe Partien, wie oft man vor allen Computergegnern dieser Stufe lag und den Durchschnittsplatz (lokale Partien zählen mit). Neue Abzeichen je Stufe: 1-, 10- und 50-mal vor allen Computergegnern der Stufe. Im Konto lässt sich einschalten, die eigenen Abzeichen öffentlich zu zeigen (aus als Standard); dann steht ihre Zahl in der Rangliste („🏅 n“), und ein Tipp auf den Namen in Rangliste oder Freundesliste zeigt sie.
- **4.5.2 – Benachrichtigungen über die ntfy-App (Web-Version):** Für Geräte ohne Browser-Benachrichtigungen, etwa iPhones ohne die Web-App auf dem Home-Bildschirm, lässt sich in der Web-Version „Benachrichtigungen über die ntfy-App“ einschalten. Die App erzeugt ein zufälliges Thema auf dem ntfy-Server des Betreibers (`ROMME_NTFY_URL`) und zeigt es zum Abonnieren in der ntfy-App an. Der Server schickt dieselben Texte wie bei Web Push (Deutsch oder Englisch, gemeinsame Vorlage in `packages/api/src/push-texts.ts`). Ein Tipp öffnet den Tisch in der Web-App. Die Nachrichten sind nicht Ende-zu-Ende verschlüsselt; der Hinweis steht in der App. Für sofortige Zustellung auf iPhones braucht der ntfy-Server `upstream-base-url: https://ntfy.sh` (dann geht nur eine Nachrichten-ID an ntfy.sh).
- **4.0.0 – Einspruch:** Ohne automatische Prüfung legen Computergegner Einspruch gegen falsche Züge von Menschen ein (leicht mit 30 %, mittel mit 70 %, schwer immer), nie gegen richtige Züge. Online gibt es keinen Einspruch (der Server prüft jeden Zug).
- **4.0.0 – Übernahme:** Nach Registrierung oder Anmeldung fragt die App, ob die ohne Konto gespielten Partien ins Konto übernommen werden; sie zählen dann in der Statistik (nicht in der Rangliste).
- **4.0.0 – Crossplay:** Suchen von Partner-Servern mit eingeschaltetem Auffüllen kommen mit an den Tisch; ihn öffnet der Server der am längsten Wartenden mit Auffüllen, er spielt auch die Computergegner. Partner-Server vor 4.0.0 kennen das Auffüllen nicht; ihre Suchen kommen dann nicht an solche Tische.
- **Rangliste:** Es zählt nur die Platzierung der Menschen untereinander (Computergegner werden herausgerechnet); die bisherigen Regeln (mindestens 2 Konten, höchstens 5 gewertete Partien pro Tag und Besetzung) bleiben.

## Konten und Statistik (Server)

### Betreiber-Konto (ab 1.5.0)

- Ein Konto pro Server kann als **Betreiber** gekennzeichnet werden; die App zeigt dann „✓ Betreiber“ (Kontoseite, Startseite, Server-Info).
- Setzen nur mit `romme-admin set-owner <konto-id>` im Container – nie über App oder API. Die Datenbank erzwingt höchstens einen Betreiber.
- Der Anzeigename des Betreibers ist reserviert: Vergleich nach Unicode-Normalisierung (NFKC), ohne Groß/Klein, Akzente, Satzzeichen, mit Ersetzung ähnlich aussehender Zeichen (kyrillisch/griechisch, `0`→`o`, `1`→`l`, …). Namen mit ✓ oder „Betreiber“/„Operator“/„Owner“ sind für alle gesperrt.
- Gilt je Server: Auf einem fremden, selbst gehosteten Server ist dessen Betreiber gekennzeichnet. Ein serverübergreifendes Entwickler-Abzeichen (signiert) wäre eine spätere Erweiterung.

- **Ohne Konto** (ab Phase 1b): nur **Zähler** und **Regelwerk** nutzbar, alles bleibt lokal.
- **Mit Konto:** Spielen (lokal und Multiplayer) und Statistik auf dem Server.
- **Zähler-Partien bleiben immer lokal** – auch bei angemeldeten Nutzern; sie gehen nicht in die Server-Statistik ein.
- Die **erste Anmeldung** braucht eine Verbindung zum Server; danach ist die App offline nutzbar.
- **Gastspieler:** Ein Konto pro Gerät, dazu beliebig viele Gäste. Gast-Statistiken bleiben **nur lokal** auf dem Gerät.
- Statistiken beider Modi werden auf dem Server im Docker-Container gespeichert (Spiele, Platzierungen, Punkte, Verlassen von Spielen, Fehlmeldungen).
- **Offline-Spiel:** wird lokal zwischengespeichert und beim nächsten Kontakt mit dem Server synchronisiert.
- **Verlassen von Spielen** (nur beim Spielen in der App) wird pro Konto gezählt: **mehr als 6 verlassene Online-Partien in den letzten 3 Monaten** → sichtbare Markierung, sonst keine Folgen. Umgesetzt in **3.7.1**: nur Online-Partien zählen (lokal ließe sich „Spieler hat verlassen“ gegen andere nutzen); ⚠ neben dem Namen am Tisch, im Warteraum, beim Gastgeber in der Lobby und in der Freundesliste, Antippen zeigt die Erklärung (ohne Zahl); die eigene Zahl steht auf der Kontoseite.
- Spiele im Übungsmodus (9.14) zählen nicht in die Statistik.
- Hinweis: Konten und Statistiken sind personenbezogene Daten; bei Nutzern in der EU gilt die DSGVO
  (Quelle: https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32016R0679). Datenschutzerklärung und Löschfunktion einplanen.

## Statistik und Ranking (Konzept für Phase 2 und 3)

### Grundsatz: Wem kann man trauen?

- **Phase 2 (lokal, ein Gerät):** Das Ergebnis meldet das Gerät; der Server kann es nicht prüfen. Daraus entsteht nur **persönliche Statistik**, kein Ranking.
- **Phase 3 (online):** Der Server prüft jeden Zug. Nur diese Partien gehen ins **Ranking**.

### Persönliche Statistik

- Wird auf dem **Server gespeichert** und auf allen Geräten des Kontos angezeigt (Synchronisierung); offline gespielte Partien werden mit einer eindeutigen ID nachgeladen, doppelte Uploads erkennt der Server.
- In Phase 2 **nur für einen selbst sichtbar**.
- Gast-Statistiken bleiben nur auf dem Gerät; Zähler-Partien zählen nie.
- **Mehrere Konten an einem Gerät** (Phase 2): Mitspieler treten einer Partie mit ihrem Konto bei, indem sie mit der App auf **ihrem eigenen Handy einen QR-Code** vom spielenden Gerät scannen. Der Code ist kurzlebig und nur einmal gültig, der Server verknüpft das Konto mit der Partie; ein Passwort wird nie am fremden Gerät eingegeben. Ohne eigenes Handy (oder ohne Verbindung beim Start) spielen sie als Gäste.
- Gespeichert je Partie (Zusammenfassung, **kein** kompletter Zugverlauf): Modus (lokal/online), Regelsatz (Optionen), Beginn/Ende und Dauer von Partie und Runden; je Spieler Platz (geteilt bei Gleichstand), Gesamt- und Rundenpunkte, **Restkarten am Rundenende**; Ereignisse wie Ausmachen (Runde), Handrommé, Fehlmeldungen, Verlassen; je Runde und Spieler **Anzahl Züge**, **Ziehquelle** (Stapel/Ablage), **Joker-Nutzung** (gelegt, getauscht, abgeworfen) und **gelegte Kombinationen** (Art, Länge). Gäste erscheinen nur als „Gast 1, Gast 2 …“ ohne Namen.
- Hochgeladen wird nur, was **fertig gespielt** ist (keine Übungspartien); ohne Verbindung in eine Warteschlange, später automatisch. Bereits fertige Partien vom Gerät werden einmalig nachgereicht. Neue Abzeichen werden am Partie-Ende angezeigt.
- **Kennzahlen** (alle filterbar nach Zeitraum – immer, Jahr, 3 Monate – und Regelsatz):
  - Überblick: Partien, Siege, Siegquote; durchschnittlicher Platz; durchschnittliche Punkte je Partie; beste und schlechteste Partie; aktuelle und längste Siegserie.
  - Je Runde (3 laufend, 3 gleiche, 3/3, 4 laufend, 4 gleiche, 4/4, 7 in Folge, Hand): wie oft ausgemacht; durchschnittliche Minuspunkte; stärkste und schwächste Runde.
  - Ereignisse: Handrommé (gesamt und je Runde); ausgemacht mit 0 Punkten Rest; Fehlmeldungen; verlassene Spiele.
  - Mitspieler (ab Phase 3, nur Konten): direkter Vergleich mit einzelnen Mitspielern; häufigste Mitspieler.
  - Verlauf: Wertung über die Zeit (ab Phase 3); Partien pro Monat.

### Ranking (ab Phase 3)

- Verfahren: **OpenSkill** (Weng-Lin-Wertung, Modell Plackett-Luce), npm-Paket `openskill`, MIT-Lizenz – für beliebig viele Spieler und Gleichstand. Angezeigt wird ein vorsichtiger Wert (Stärke minus Unsicherheit); bis etwa 10 gewertete Partien gilt ein Spieler als vorläufig.
- **Standardregeln:** Hauptrangliste. **Andere Regelsätze:** je Regelsatz eine eigene Rangliste.
- **Ewige Rangliste und Saison-Rangliste** parallel. Eine Saison dauert **ein Quartal** und beginnt für alle **bei null**; die ewige Wertung läuft weiter.
- Je Server eine Rangliste; dort steht nur der Anzeigename. **Sichtbarkeit:** Jeder erscheint automatisch und kann sich in den Kontoeinstellungen jederzeit abmelden (dann ohne Platz in den Ranglisten, die eigene Wertung läuft weiter).
- Wertung, Ranglisten und Statistik sind Teil des Datenexports und werden mit dem Konto gelöscht.

#### Entscheidungen zu 3.2 (Ranking)

| Thema | Entscheidung |
|---|---|
| Ranglisten | **Standard** (ohne Optionen) · **Räuber-Rommé** (mit 9.1, egal welche weiteren Optionen) · **Hausregeln** (ohne 9.1, mit Hand-Rommé-Bonus und/oder doppelten Punkten in Runde 8). Der Timer zählt nicht als Regel. Jede Liste ewig und je Saison |
| Gewertet wird | nur die **Platzierung** am Ende der Partie (Gleichstand = gleicher Platz), nicht der Punkteabstand |
| Verlassen | wer verlässt (selbst, 5 Minuten weg, 3 verpasste Züge), wird als **Letzter** gewertet; die Partie wird **immer** gewertet, auch wenn nur ein Spieler übrig bleibt |
| Anzeige | (μ − 3σ) × 100, gerundet; Start bei 0. Paket `openskill` 5.0.1 (MIT; Abhängigkeiten ramda, sort-unwind: MIT; @stdlib: Apache-2.0) |
| Vorläufig | in der ewigen Liste ab **10** gewerteten Partien, in der Saison ab **3**; vorher sieht man den eigenen Wert mit „vorläufig“ |
| Saison | Kalenderquartale (1.1., 1.4., 1.7., 1.10.), Wechsel um Mitternacht **Europe/Berlin** (MEZ/MESZ) |
| Saison-Abzeichen | am Quartalsende je Liste: Platz 1 und Platz 1–3, nur nicht vorläufige Spieler, nicht bei Abmeldung; bei Gleichstand bekommen es alle Betroffenen |
| Bildschirm | Platz, Anzeigename (mit Betreiber-Abzeichen), Wert, Partien, Abzeichen; die besten 100 und die eigene Position; Umschalten ewig/Saison, Liste, vergangene Saisons |
| Inaktiv | nach 6 Monaten ohne gewertete Partie aus der ewigen Liste ausgeblendet; Wert bleibt, mit der nächsten Partie wieder sichtbar |
| Absprachen | höchstens **5 gewertete Partien pro Tag** mit derselben Besetzung; weitere zählen nur in der Statistik |
| Gelöschte Konten | verschwinden aus allen Listen; die Werte der anderen werden nicht neu berechnet |
| Sichtbar für | nur angemeldete Konten auf diesem Server |

### Abzeichen und Erfolge

| Abzeichen | Bedingung |
|---|---|
| Erste Partie | 1 Partie gespielt |
| Erster Sieg | 1 Partie gewonnen |
| Stammspieler | 10 / 50 / 100 / 500 Partien |
| Sieger | 10 / 50 / 100 Siege |
| Handrommé | 1 / 10 / 50 Mal |
| Siegesserie | 3 / 5 / 10 Siege am Stück |
| Komplett | jede der 8 Runden mindestens einmal ausgemacht |
| Saubere Partie | ganze Partie mit insgesamt 0 Minuspunkten gewonnen |
| Fair Play | 50 Partien in Folge ohne Verlassen |
| Saisonsieger | Platz 1 einer Saison (ab Phase 3) |
| Saison-Podium | Platz 1–3 einer Saison (ab Phase 3) |

- In Phase 2 nur für einen selbst sichtbar; ab Phase 3 auch für andere (z. B. beim Namen in der Rangliste).
- Abzeichen aus Partien mit Hausregeln zählen ebenfalls; Saison-Abzeichen gibt es je Rangliste.

Quellen: OpenSkill für JavaScript: https://github.com/philihp/openskill.js · Weng-Lin-Verfahren (Paper): https://www.csie.ntu.edu.tw/~cjlin/papers/online_ranking/online_journal.pdf

## Self-Hosting (Docker, ab Phase 1b)

Jeder soll die App mit eigenem Server betreiben können.

| Dienst | Aufgabe |
|---|---|
| `romme-server` | Node.js: Konten, Statistik, Synchronisierung, später Multiplayer; liefert auch die PWA aus |
| `romme-db` | PostgreSQL |
| `proxy` (optional) | Reverse-Proxy, z. B. Caddy oder Traefik – nicht nötig, der Server kann TLS selbst (Zertifikat aus Dateien) |

- Im Repo: `Dockerfile`, `docker-compose.yml`, `.env.example` (keine echten Passwörter im Repo), Self-Hosting-Anleitung.
- Fertige Images über die GitHub Container Registry, gebaut per GitHub Actions.
- **Server-Adresse in der App einstellbar:** Standard ist der Server des Projekts, eine eigene Instanz kann eingetragen werden. Konten gelten jeweils nur auf dem Server, auf dem sie angelegt wurden.
- Betreiber einer eigenen Instanz sind selbst für Datenschutz (DSGVO) verantwortlich.

## Lizenzen

| Teil | Lizenz | Datei |
|---|---|---|
| App, core-Modul, Dokumentation (alles außer `server/`) | MIT | `LICENSE` |
| Server (`server/`) | AGPL-3.0 | `server/LICENSE` |

- MIT hält die App store-tauglich (App Store, Play Store).
- AGPL-3.0 sorgt dafür, dass veränderte, öffentlich betriebene Server ihren Quellcode offenlegen müssen.
- Verwendete Bausteine (Svelte, Vite, Capacitor, Tauri, TypeScript, Node.js, PostgreSQL) sind MIT, Apache-2.0 oder PostgreSQL License und damit mit beiden Lizenzen verträglich; ihre Lizenzhinweise werden im Build mitgeliefert (`THIRD-PARTY-NOTICES`). Das Tauri-Logo (CC-BY-NC-ND) wird nicht verwendet.
- Hinweis: keine Rechtsberatung.

## Architektur

| Baustein | Vorschlag | Lizenz |
|---|---|---|
| Sprache | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App-Form | Progressive Web App (installierbar, offline) | – |
| Lokale Daten | IndexedDB (Browser-Standard) | – |
| Übersetzungen | TypeScript-Datei je Sprache (typgeprüft) | – |
| Apps iOS/Android | Capacitor 8 | MIT |
| Desktop-Apps Windows, macOS, Linux | Tauri | MIT / Apache-2.0 |
| Server | Node.js + WebSocket, als Docker-Container (Docker Compose) | Node.js: MIT · eigener Code: AGPL-3.0 |
| Datenbank | PostgreSQL | PostgreSQL License (Open Source) |

### Modulaufbau (umgesetzt ab App 1.0)

```
packages/
  core/      Regeln als Daten + reine Logik (ohne UI), mit Tests
             - Kartenmodell, Kartenwerte, Farbreihenfolge
             - Rundenliste, Optionen (Regel-Konfiguration)
             - Wertung inkl. Sonderfälle (Phase 1a)
             - Kombinations-Prüfung, Zugablauf, Timer (Phase 2)
  i18n/      Texte je Sprache (de, en); neue Sprache = neue Datei
  storage/   Speicher-Schnittstelle; IndexedDB (lokal), später Server-Sync
  ui/        Svelte-Oberfläche, je Bildschirm ein Modul
apps/
  web/       setzt die Module zusammen (PWA / Inhalt der nativen Apps)
  android/   Capacitor-Hülle für Android
  desktop/   Tauri-Hülle für Linux (AppImage, .deb, .rpm)
server/      Konten, Statistik, Sync (Phase 1b), Spielserver (Phase 3)
```

Grundsatz: **Regeln sind Daten**, nicht fest im UI verdrahtet. Das core-Modul wird lokal und auf dem Server unverändert genutzt; im Multiplayer ist der Server maßgeblich (verhindert Schummeln).

## Offene Fragen

Idee für Phase 3 (entschieden, siehe „Entscheidungen zu 3.6“) – **serverübergreifendes Spielen (Crossplay):** Jeder Server bekommt eine eigene ID und ein Schlüsselpaar (Ed25519, RFC 8032), veröffentlicht unter `/.well-known/romme` (RFC 8615); Konten heißen dann `konto-id@server`. Server reden direkt miteinander, Anfragen signiert nach RFC 9421 (HTTP Message Signatures); jeder Betreiber führt eine Liste vertrauter Partner-Server (Opt-in). Kein zentraler Server. **Öffentliche Serverliste ohne Kosten:** eine Datei `servers.json` im GitHub-Repo (Name, Adresse, Schlüssel-Fingerabdruck, Sprache/Region, Kontakt), Einträge per Pull Request und Prüfung durch den Projektinhaber; die App zeigt sie in den Einstellungen zur Auswahl und prüft den Schlüssel über `/.well-known/romme`; Betreiber können allen gelisteten Servern vertrauen (Opt-in). Ist GitHub nicht erreichbar, funktioniert alles andere weiter.

Derzeit keine (Entscheidungen zu Phase 1b sowie zu Statistik und Ranking siehe oben).

## Quellen zur Technik

- NIST SP 800-63B-4 (Passwortlänge): https://pages.nist.gov/800-63-4/sp800-63b.html
- Node.js `crypto.argon2`: https://nodejs.org/api/crypto.html
- OWASP Password Storage Cheat Sheet (Argon2id): https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- Fastify: https://fastify.dev · Kysely: https://kysely.dev · Zod: https://zod.dev · node-argon2: https://github.com/ranisalt/node-argon2 · pino: https://getpino.io · Capacitor Share/Clipboard: https://capacitorjs.com/docs/apis/share · https://capacitorjs.com/docs/apis/clipboard
- DSGVO Art. 17 (Löschung), Art. 20 (Datenübertragbarkeit): https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32016R0679
- Android-Entwickler-Verifizierung: https://developer.android.com/developer-verification
- Tauri-Updater (Signatur, Manifest-Format): https://v2.tauri.app/plugin/updater/ · Linux-Pakete mit Tauri: https://v2.tauri.app/distribute/appimage/ · https://v2.tauri.app/distribute/debian/ · https://v2.tauri.app/distribute/rpm/
- Proxmox: Docker im LXC (`nesting`, `keyctl`): https://pve.proxmox.com/wiki/Linux_Container · Empfehlung VM für maximale Isolation: https://pve.proxmox.com/pve-docs/chapter-pct.html
- Let's Encrypt Challenge-Typen (HTTP-01 nur Port 80, TLS-ALPN-01 nur 443, DNS-01): https://letsencrypt.org/docs/challenge-types/
- Node.js TLS `setSecureContext` (Zertifikat ohne Neustart tauschen): https://nodejs.org/api/tls.html
- Android API-Level: https://developer.android.com/tools/releases/platforms
- Capacitor Support Policy (Mindestversionen): https://capacitorjs.com/docs/main/reference/support-policy
- Capacitor SystemBars (Edge-to-Edge): https://capacitorjs.com/docs/apis/system-bars
- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/de/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/de/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · iOS-Voraussetzungen: https://capacitorjs.com/docs/ios
- Tauri: https://tauri.app · Voraussetzungen: https://v2.tauri.app/start/prerequisites/ · Auslieferung: https://v2.tauri.app/distribute/
- Flatpak: https://flatpak.org · F-Droid: https://f-droid.org
- Node.js: https://nodejs.org · Docker: https://www.docker.com · Docker Compose: https://docs.docker.com/compose/
- GitHub Container Registry: https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry
- Lizenzen: https://choosealicense.com/licenses/mit/ · https://choosealicense.com/licenses/agpl-3.0/ · https://www.gnu.org/licenses/agpl-3.0.txt · Apache/GPL-Verträglichkeit: https://www.apache.org/licenses/GPL-compatibility.html · PostgreSQL: https://www.postgresql.org/about/licence/
