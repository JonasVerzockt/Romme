# Rommé-App – Plan und Architektur

> Sprache: Deutsch · English version: [plan.en.md](plan.en.md)
> Status: Entwurf v0.8 · App: 1.0.0 · Regeln: [regeln.md](regeln.md)

## Ziele

- Punkte echter Rommé-Partien zählen, das Spiel nach dem Regelwerk lokal und online spielen.
- Plattformen: **iOS, Android, Windows, macOS, Linux**; **offline** nutzbar.

## Plattformen

| Plattform | Auslieferung | Werkzeug |
|---|---|---|
| alle | PWA im Browser (installierbar) | – |
| iOS | App (App Store / TestFlight) | Capacitor |
| Android | App (Play Store, F-Droid, APK) | Capacitor |
| Windows | Windows Installer (.msi / .exe), optional Microsoft Store | Tauri |
| macOS | App Bundle (.app) / DMG | Tauri |
| Linux | AppImage, Debian (.deb), RPM; optional Flatpak, Snap, AUR | Tauri |

- Alle Varianten nutzen **dieselbe Web-Oberfläche** und dasselbe core-Modul.
- Hinweis: iOS-Builds benötigen Xcode, das nur unter macOS verfügbar ist (Capacitor: Xcode 26.0+; laut Tauri- und Capacitor-Doku, abgerufen 28.11.2026). Für macOS-Desktop-Builds reichen laut Tauri die Xcode Command Line Tools; Store-Veröffentlichung benötigt ein Apple-Entwicklerkonto bzw. ein Google-Play-Konto. Builds können über CI (z. B. GitHub Actions) automatisiert werden.
- Ausschließlich **Open-Source**-Komponenten.

## Phasen

| Phase | Inhalt | Konto |
|---|---|---|
| **1a – Zähler (Testversion), App 1.0** | Zähler und Regelwerk, nur lokal. **Zuerst als Android-App** (Capacitor, Android 12+), zusätzlich im Browser nutzbar. Dient zum Testen; Daten der Testversion werden **nicht übernommen**, sobald die Kontopflicht kommt. | nein |
| **1b – Server und Konten** | Docker-Server: Konten, Gastspieler, Statistik, Synchronisierung. **Self-Hosting-Paket** (siehe unten). Ab hier gilt die Kontopflicht. | ab hier |
| **2 – Lokal spielen** | Das Spiel nach dem Regelwerk auf einem Gerät, nur gegen **echte Personen** (Konto + Gastspieler). Karten, Züge, Melden/automatische Prüfung, Timer, Optionen. | ja |
| **3 – Multiplayer** | Online über den Docker-Server; der Server prüft die Züge. | ja |
| **4 – Store- und Desktop-Apps** | Android im Play Store / F-Droid, iOS (Capacitor), Windows, macOS, Linux (Tauri). | – |
| **5 – Computergegner** | KI-Gegner, ganz am Ende aller Phasen. | ja |

## Phase 1a – Funktionsumfang Zähler

- Neues Spiel: 2–8 Spieler anlegen (empfohlen 2–6, Warnhinweis ab 7), ersten Geber wählen.
- Anzeige der aktuellen Runde mit Rundenaufgabe und aktuellem Geber/Startspieler.
- Pro Runde: Ausmacher markieren (bekommt automatisch 0), für alle anderen die **Summe eintippen**; **optional** Restkarten antippen (2–10, B, D, K, A, Joker) – die App rechnet.
- Optionen, die den Zähler betreffen: Sofort-Hand-Bonus (9.2), Strafpunkte für Fehlmeldungen (9.10, manuell eintragbar), bearbeitbare Rundenliste (9.13).
- Knopf „Spieler hat verlassen“: keine Strafe, keine Speicherung, Spieler erscheint nicht in der Endwertung (Regel 8.1).
- Laufende Gesamtsumme, Rangliste mit geteilten Plätzen bei Gleichstand, Sieger nach der letzten Runde.
- Runden nachträglich korrigieren; Spielstand wird automatisch lokal gespeichert.
- **Regelwerk in der App** lesbar (Inhalt von regeln.md, in allen App-Sprachen).
- Sprachen: zunächst **Deutsch und Englisch**. Esperanto, Spanisch, Französisch, Italienisch, Portugiesisch, Polnisch, Türkisch, Niederländisch und Russisch folgen erst, **wenn alle Phasen abgeschlossen sind**.
  Weitere Übersetzungen werden durch KI erstellt und **müssen von Muttersprachlern geprüft werden**.

### Android (App 1.0)

- Mindestversion **Android 12 (API 31)**, Ziel-API 36. App-ID `io.github.jonasverzockt.romme`, Name „Rommé“.
- Capacitor 8; Zurück-Taste des Geräts navigiert in der App zurück.
- Randlose Darstellung (Edge-to-Edge) gemäß Capacitor-SystemBars-Doku.
- Eigenes Vektor-App-Symbol (zwei Karten), keine Fremdgrafiken.
- Erste Auslieferung als Debug-APK zum direkten Installieren; signierte Release-Builds folgen mit Phase 4.

## Konten und Statistik (Server)

- **Ohne Konto** (ab Phase 1b): nur **Zähler** und **Regelwerk** nutzbar, alles bleibt lokal.
- **Mit Konto:** Spielen (lokal und Multiplayer) und Statistik auf dem Server.
- **Zähler-Partien bleiben immer lokal** – auch bei angemeldeten Nutzern; sie gehen nicht in die Server-Statistik ein.
- Die **erste Anmeldung** braucht eine Verbindung zum Server; danach ist die App offline nutzbar.
- **Gastspieler:** Ein Konto pro Gerät, dazu beliebig viele Gäste. Gast-Statistiken bleiben **nur lokal** auf dem Gerät.
- Statistiken beider Modi werden auf dem Server im Docker-Container gespeichert (Spiele, Platzierungen, Punkte, Verlassen von Spielen, Fehlmeldungen).
- **Offline-Spiel:** wird lokal zwischengespeichert und beim nächsten Kontakt mit dem Server synchronisiert.
- **Verlassen von Spielen** (nur beim Spielen in der App) wird pro Konto gezählt: **mehr als 6 Mal in den letzten 3 Monaten** → sichtbare Markierung, sonst keine Folgen.
- Spiele im Übungsmodus (9.14) zählen nicht in die Statistik.
- Hinweis: Konten und Statistiken sind personenbezogene Daten; bei Nutzern in der EU gilt die DSGVO
  (Quelle: https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:32016R0679). Datenschutzerklärung und Löschfunktion einplanen.

## Self-Hosting (Docker, ab Phase 1b)

Jeder soll die App mit eigenem Server betreiben können.

| Dienst | Aufgabe |
|---|---|
| `romme-server` | Node.js: Konten, Statistik, Synchronisierung, später Multiplayer; liefert auch die PWA aus |
| `romme-db` | PostgreSQL |
| `proxy` (optional) | HTTPS, z. B. Caddy oder Traefik |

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
server/      Konten, Statistik, Sync (Phase 1b), Spielserver (Phase 3)
```

Grundsatz: **Regeln sind Daten**, nicht fest im UI verdrahtet. Das core-Modul wird lokal und auf dem Server unverändert genutzt; im Multiplayer ist der Server maßgeblich (verhindert Schummeln).

## Offene Fragen

Derzeit keine.

## Quellen zur Technik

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
