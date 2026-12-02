# Romme – Technik & Build / Technical details & build

**🇩🇪 [Deutsch](#deutsch) · 🇬🇧 [English](#english)** · Zurück / back: [README.md](README.md)

---

## Deutsch

### Technik
TypeScript · Svelte 5 · Vite · IndexedDB · Capacitor 8 (Android) · Tauri (Linux-Desktop) · Node.js + Fastify + PostgreSQL (Server) · Docker. Alles Open Source.

### Projektaufbau
```
packages/core      Regeln, Spielablauf, Wertung, Übungs-Tipps (reines TypeScript, getestet)
packages/i18n      Texte (de, en)
packages/storage   Speicher-Schnittstelle + IndexedDB
packages/ui        Svelte-Bildschirme und -Komponenten
packages/api       gemeinsame API-Schemas (Zod) für App und Server
packages/client    API-Client der App
packages/updates   Update-Prüfung
apps/web           setzt die Module zusammen (Browser / App-Inhalt, PWA)
apps/android       Capacitor-Android-Projekt
apps/desktop       Tauri-Linux-App
server/            Fastify-Server + PostgreSQL (AGPL-3.0)
deploy/            Docker Compose, .env.example, Hinweise zum Selbst-Hosten
docs/              Regelwerk und Plan (de, en)
```

### Voraussetzungen
- **Node.js ≥ 24.7** (mit eingebautem Argon2) und **npm ≥ 11**. Mit npm 10 scheitert die Installation von vitest mit einem internen Fehler.
- Android: **JDK 21** und **Android SDK** (Plattform 36)
- Linux-Desktop: Rust-Toolchain und die Tauri-Abhängigkeiten deines Systems

### Bauen und testen
```bash
npm install           # Node.js ≥ 24.7 nötig: ältere Versionen haben kein eingebautes Argon2, dann schlägt der Passwort-Test des Servers fehl
npm test              # Unit-Tests
npm run check         # Typprüfung (svelte-check)
npm run dev           # im Browser starten
npm run build         # Web-App bauen (apps/web/dist)
npm run server:build  # Server bündeln (server/dist)
npm run linux:build   # Linux-App (AppImage, .deb, .rpm) über Tauri
```
Server-Tests, die PostgreSQL brauchen, laufen nur, wenn `ROMME_TEST_DATABASE_URL` gesetzt ist (z. B. `postgres://postgres:test@localhost:5432/romme_test`). Sonst werden sie übersprungen.

### Android-APK
```bash
export ANDROID_HOME=/pfad/zum/android-sdk
npm run android:apk
# APK: apps/android/android/app/build/outputs/apk/debug/app-debug.apk
```
Die Debug-APK ist mit dem Debug-Schlüssel signiert und lässt sich direkt installieren. Dazu muss auf dem Handy „Unbekannte Apps installieren“ erlaubt sein.

### Version
Die Version steht einmal in der `package.json` im Hauptordner. Sie gilt für die App, die APK (`versionName`, `versionCode = Major·10000 + Minor·100 + Patch`) und den Release-Tag.

### Server selbst hosten
Siehe [deploy/README.md](deploy/README.md) und [deploy/PROXMOX.de.md](deploy/PROXMOX.de.md). Image: `ghcr.io/jonasverzockt/romme-server`.
**Wichtig:** Wenn sich Spielablauf oder Server-Nachrichten ändern, müssen Server und App beide aktualisiert werden.

### CI und Releases (GitHub Actions)
- **CI** (`.github/workflows/ci.yml`) läuft bei jedem Push auf `main`/`beta` und bei Pull Requests: Tests (Server gegen PostgreSQL), Typprüfung, Web- und Server-Build, Docker-Image mit Rauchtest und eine Debug-APK (14 Tage als Artefakt).
- **Release** (`.github/workflows/release.yml`): Ein Tag `vX.Y.Z`, der zur `package.json` passt, baut die APK und hängt sie mit `SHA256SUMS.txt` an ein GitHub-Release. Liegt der Commit auf `main`, wird es ein normales Release, sonst (z. B. auf `beta`) ein **Pre-Release „(Beta)“**.
```bash
git tag v1.0.0
git push origin v1.0.0
```

### Signierschlüssel (vor dem ersten echten Release)
Ohne Signier-Secrets enthält das Release eine **Debug-APK** und wird als Pre-Release markiert. Debug-Schlüssel unterscheiden sich zwischen Rechnern. Solche APKs können sich deshalb nicht gegenseitig aktualisieren: Die App muss vorher deinstalliert werden, und dabei **gehen die lokalen Daten verloren**.
```bash
keytool -genkeypair -v -keystore romme-release.jks -alias romme \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 romme-release.jks > romme-release.jks.b64
```
Repository-Secrets (*Settings → Secrets and variables → Actions*):

| Secret | Wert |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Inhalt von `romme-release.jks.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore-Passwort |
| `ANDROID_KEY_ALIAS` | `romme` |
| `ANDROID_KEY_PASSWORD` | Schlüssel-Passwort |

Keystore und Passwörter sicher außerhalb des Repos aufbewahren und **nie committen**. Ist der Schlüssel weg, lässt sich die App nicht mehr aktualisieren, nur noch neu installieren.

---

## English

### Tech stack
TypeScript · Svelte 5 · Vite · IndexedDB · Capacitor 8 (Android) · Tauri (Linux desktop) · Node.js + Fastify + PostgreSQL (server) · Docker. All open source.

### Project structure
```
packages/core      rules, game flow, scoring, practice hints (pure TypeScript, tested)
packages/i18n      texts (de, en)
packages/storage   storage interface + IndexedDB
packages/ui        Svelte screens and components
packages/api       shared API schemas (Zod) for app and server
packages/client    the app's API client
packages/updates   update checks
apps/web           assembles the modules (browser / app content, PWA)
apps/android       Capacitor Android project
apps/desktop       Tauri Linux app
server/            Fastify server + PostgreSQL (AGPL-3.0)
deploy/            Docker Compose, .env.example, self-hosting notes
docs/              rulebook and plan (de, en)
```

### Requirements
- **Node.js ≥ 24.7** (built-in Argon2) with **npm ≥ 11**. npm 10 fails to install vitest with an internal error.
- Android: **JDK 21** and the **Android SDK** (platform 36)
- Linux desktop: Rust toolchain and the Tauri system dependencies

### Build and test
```bash
npm install           # needs Node.js ≥ 24.7: older versions lack built-in Argon2 and the server password test fails
npm test              # unit tests
npm run check         # type check (svelte-check)
npm run dev           # run in the browser
npm run build         # production build of the web app (apps/web/dist)
npm run server:build  # bundle the server (server/dist)
npm run linux:build   # Linux app (AppImage, .deb, .rpm) via Tauri
```
Server tests that need PostgreSQL run only when `ROMME_TEST_DATABASE_URL` is set (e.g. `postgres://postgres:test@localhost:5432/romme_test`); otherwise they are skipped.

### Android APK
```bash
export ANDROID_HOME=/path/to/android-sdk
npm run android:apk
# APK: apps/android/android/app/build/outputs/apk/debug/app-debug.apk
```
The debug APK is signed with the debug key and can be installed directly once the phone allows "install unknown apps".

### Version
The version is defined once in the root `package.json`. It is used for the app, the APK (`versionName`, `versionCode = major·10000 + minor·100 + patch`) and the release tag.

### Self-hosting the server
See [deploy/README.md](deploy/README.md) and [deploy/PROXMOX.en.md](deploy/PROXMOX.en.md). Image: `ghcr.io/jonasverzockt/romme-server`.
**Important:** when the game flow or the server messages change, update both the server and the app.

### CI and releases (GitHub Actions)
- **CI** (`.github/workflows/ci.yml`) runs on every push to `main`/`beta` and on pull requests: tests (server against PostgreSQL), type check, web and server build, Docker image with smoke test, and a debug APK (kept as an artifact for 14 days).
- **Release** (`.github/workflows/release.yml`): a tag `vX.Y.Z` matching `package.json` builds the APK and attaches it with `SHA256SUMS.txt` to a GitHub release. If the commit is on `main` it becomes a normal release; otherwise (e.g. on `beta`) a **pre-release "(Beta)"**.
```bash
git tag v1.0.0
git push origin v1.0.0
```

### Signing key (before the first real release)
Without signing secrets the release contains a **debug APK** and is marked as a pre-release. Debug keys differ between machines, so such APKs cannot update each other: the app must be uninstalled first, which **deletes its local data**.
```bash
keytool -genkeypair -v -keystore romme-release.jks -alias romme \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 romme-release.jks > romme-release.jks.b64
```
Repository secrets (*Settings → Secrets and variables → Actions*):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | content of `romme-release.jks.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `romme` |
| `ANDROID_KEY_PASSWORD` | key password |

Keep the keystore and passwords safe outside the repository and **never commit them**. If the key is lost, the app can no longer be updated, only reinstalled.
