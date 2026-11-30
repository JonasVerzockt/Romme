# Romme

An open-source app for **Rommé** (German contract rummy, played in 8 rounds with fixed contracts):
a score keeper first, later the full game – locally on one device and online multiplayer.

> **Status:** app **3.5.0** (beta) – crossplay between trusted servers (play at tables of partner servers with your own account); automatic matchmaking by rating (alone or with friends, accept check, value limits for public tables); online play live or leisurely over hours/days (notifications via Web Push and UnifiedPush, night rest), friends (follow each other, online status, invitations), private and public tables (lobby, ready check, auto start, kick, block; code/QR invite, server checks every move, turn timer, quick messages, everyone's ping) and rankings (OpenSkill, all-time and per quarter); phase 2 complete: play by the rules on one device (all optional rules incl. robber rummy and practice mode, turn timer), other players join with their own account via QR code, personal statistics and badges, score keeper, optional account on a self-hostable server (with verified operator badge), web version (PWA), Linux app. Plan: v0.19.
> Server image: `ghcr.io/jonasverzockt/romme-server` · Proxmox guide: [deploy/PROXMOX.de.md](deploy/PROXMOX.de.md)

## Get the app

| Platform | How |
|---|---|
| **Android** (12+) | APK from [GitHub Releases](https://github.com/JonasVerzockt/Romme/releases) – the app shows when a new version is available |
| **Windows, macOS, iPhone, iPad** (and Linux without installing) | open the web version in the browser: [romme.jonasverzocktserver.de:7843](https://romme.jonasverzocktserver.de:7843) – install it via “Add to Home Screen” / “Install app”; works offline and updates itself |
| **Linux** (x86_64) | from [GitHub Releases](https://github.com/JonasVerzockt/Romme/releases): **AppImage** (updates itself after you confirm), `.deb` (Debian, Ubuntu, Mint) or `.rpm` (Fedora, openSUSE) – these show when a new version is available |

### Linux app

- **AppImage:** download `Romme_<version>_amd64.AppImage`, make it executable (`chmod +x Romme_*.AppImage`) and start it. Updates: the app asks, downloads the new version, checks its signature and restarts.
- **Debian/Ubuntu:** `sudo apt install ./Romme_<version>_amd64.deb`
- **Fedora/openSUSE:** `sudo dnf install ./Romme-<version>-1.x86_64.rpm` (openSUSE: `sudo zypper install ./…rpm`)
- Checksums: `SHA256SUMS.txt` in the release (`sha256sum -c SHA256SUMS.txt --ignore-missing`).
- On some systems an AppImage needs FUSE 2 (`libfuse2`); see the [AppImage docs](https://docs.appimage.org/user-guide/troubleshooting/fuse.html).

### Automatic Android updates with Obtainium

[Obtainium](https://github.com/ImranR98/Obtainium) (open source) installs updates directly from GitHub releases.
With Obtainium installed, open this link on the phone (or use *Settings → Update automatically with Obtainium* in the app):
`obtainium://add/https://github.com/JonasVerzockt/Romme`.
Only if you want beta versions: allow pre-releases for the app in Obtainium.

## Planned features

- **Score keeper** – type the sum per player or tap the remaining cards; running totals, ranking, shared places on ties.
- **Rulebook in the app** – including optional house rules (robber rummy, instant-hand bonus, turn timer, …).
- **Local play** – play by the rules on one device against real people (account + guest players).
- **Online multiplayer** – via a self-hostable server.
- **Offline first** – works without a connection, syncs later.
- **Languages** – German and English; Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch and Russian once all phases are done.
- **Platforms** – iOS, Android, Windows, macOS, Linux, and any modern browser (PWA).
- **Self-hosting** – Docker Compose package (server + PostgreSQL).

## Roadmap

| Phase | Content |
|---|---|
| 1a | Score keeper + rulebook (app 1.0, Android first, local only, no account) |
| 1b | Server and accounts, Docker self-hosting package (detailed plan in docs) |
| 2 | Local play by the rules (real people only) |
| 3 | Online multiplayer |
| 4 | Store and desktop apps (Capacitor, Tauri) |
| 5 | Computer opponents |

Details: [docs/plan.en.md](docs/plan.en.md) · Deutsch: [docs/plan.md](docs/plan.md)

## Rules

- English: [docs/rules.en.md](docs/rules.en.md)
- Deutsch: [docs/regeln.md](docs/regeln.md)

## Tech stack

TypeScript · Svelte 5 · Vite · IndexedDB · Capacitor 8 (Android) — later Tauri, Node.js, PostgreSQL, Docker. All open source.

## Project structure

```
packages/core      rules and scoring (pure TypeScript, tested)
packages/i18n      texts (de, en)
packages/storage   storage interface + IndexedDB
packages/ui        Svelte screens and components
packages/api       shared API schemas (Zod) for app and server
packages/client    the app's API client
apps/web           assembles the modules (browser / app content)
apps/android       Capacitor Android project
server/            Fastify server + PostgreSQL (AGPL-3.0)
deploy/            Docker Compose, .env.example, self-hosting notes
docs/              rulebook and plan (de, en)
```

## Development

Requirements: **Node.js ≥ 24.7 (built-in Argon2) with npm ≥ 11** (npm 10 fails to install vitest with an internal error), and for Android **JDK 21** and the **Android SDK** (platform 36).

```bash
npm install
npm test            # unit tests
npm run check       # type check (svelte-check)
npm run dev         # run in the browser
npm run build       # production build of the web app
npm run server:build  # bundle the server into server/dist
```

Server tests that need PostgreSQL run when `ROMME_TEST_DATABASE_URL` is set
(e.g. `postgres://postgres:test@localhost:5432/romme_test`); otherwise they are skipped.
Self-hosting: see [deploy/README.md](deploy/README.md).

### Android (Android 12 / API 31 or newer)

```bash
export ANDROID_HOME=/path/to/android-sdk
npm run android:apk
# APK: apps/android/android/app/build/outputs/apk/debug/app-debug.apk
```

The debug APK is signed with the Android debug key and can be installed directly
(allow "install unknown apps" on the phone).

The version is defined once in the root `package.json` and used for the app, the APK
(`versionName`, `versionCode = major·10000 + minor·100 + patch`) and the release tag.

## CI and releases (GitHub Actions)

- **CI** (`.github/workflows/ci.yml`): on every push to `main`/`beta` and on pull requests –
  unit tests (server tests against PostgreSQL), type check, web and server build, a server
  Docker image with smoke test, and a debug APK (downloadable as a workflow artifact for 14 days).
- **Release** (`.github/workflows/release.yml`): pushing a tag `vX.Y.Z` that matches `package.json`
  builds the APK and attaches it with `SHA256SUMS.txt` to a GitHub release.
  If the tagged commit is already on `main`, it becomes a normal release; otherwise
  (e.g. tagged on `beta`) it is published as a **pre-release** "(Beta)".

```bash
git tag v1.0.0
git push origin v1.0.0
```

### Signing key (recommended before the first real release)

Without signing secrets the release contains a **debug APK** and is marked as pre-release.
Debug keys differ between machines, so such APKs cannot update each other – the app must be
uninstalled first, which **deletes its local data**. A fixed release key avoids this:

```bash
keytool -genkeypair -v -keystore romme-release.jks -alias romme \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 romme-release.jks > romme-release.jks.b64
```

Add these repository secrets (*Settings → Secrets and variables → Actions*):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | content of `romme-release.jks.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `romme` |
| `ANDROID_KEY_PASSWORD` | key password |

Keep the keystore and passwords safe outside the repository – **if the key is lost, the app
can no longer be updated** (only reinstalled). Never commit it.

## Contributing

The project is in the planning phase. Feedback on the rules and the plan is welcome via issues.
Translations will need review by native speakers once the app exists.

## License

- Everything except the `server/` directory: **MIT** – see [LICENSE](LICENSE).
- `server/`: **GNU AGPL-3.0** – see [server/LICENSE](server/LICENSE).

Third-party components keep their own licenses.
