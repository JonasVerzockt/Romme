# Rummy app – Plan and architecture

> Language: English · Deutsche Version: [plan.md](plan.md)
> Status: draft v0.8 · App: 1.0.0 · Rules: [rules.en.md](rules.en.md)

## Goals

- Keep score of real rummy games, and play the game by the rulebook locally and online.
- Platforms: **iOS, Android, Windows, macOS, Linux**; usable **offline**.

## Platforms

| Platform | Delivery | Tool |
|---|---|---|
| all | PWA in the browser (installable) | – |
| iOS | app (App Store / TestFlight) | Capacitor |
| Android | app (Play Store, F-Droid, APK) | Capacitor |
| Windows | Windows Installer (.msi / .exe), optional Microsoft Store | Tauri |
| macOS | App Bundle (.app) / DMG | Tauri |
| Linux | AppImage, Debian (.deb), RPM; optional Flatpak, Snap, AUR | Tauri |

- All variants use **the same web UI** and the same core module.
- Note: iOS builds require Xcode, which is only available on macOS (Capacitor: Xcode 26.0+; per the Tauri and Capacitor docs, retrieved 2026-11-28). For macOS desktop builds Tauri says the Xcode Command Line Tools are enough; store publishing requires an Apple developer account or a Google Play account. Builds can be automated via CI (e.g. GitHub Actions).
- **Open-source** components only.

## Phases

| Phase | Content | Account |
|---|---|---|
| **1a – Score keeper (test version), app 1.0** | Score keeper and rulebook, local only. **Android app first** (Capacitor, Android 12+), also usable in the browser. For testing; test-version data is **not carried over** once accounts become mandatory. | no |
| **1b – Server and accounts** | Docker server: accounts, guest players, statistics, sync. **Self-hosting package** (see below). From here on the account rule applies. | from here |
| **2 – Local play** | The game by the rulebook on one device, only against **real people** (account + guest players). Cards, turns, challenge/automatic validation, timer, options. | yes |
| **3 – Multiplayer** | Online via the Docker server; the server validates moves. | yes |
| **4 – Store and desktop apps** | Android on Play Store / F-Droid, iOS (Capacitor), Windows, macOS, Linux (Tauri). | – |
| **5 – Computer opponents** | AI opponents, at the very end of all phases. | yes |

## Phase 1a – Score keeper features

- New game: add 2–8 players (2–6 recommended, warning from 7 on), choose the first dealer.
- Shows the current round with its contract and the current dealer/starting player.
- Per round: mark who went out (automatically 0), **type the sum** for everyone else; **optionally** tap the remaining cards (2–10, J, Q, K, A, joker) – the app adds them up.
- Options relevant to scoring: instant-hand bonus (9.2), penalty points for false challenges (9.10, entered manually), editable round list (9.13).
- "Player left" button: no penalty, no storage, the player is not listed in the final ranking (rule 8.1).
- Running total, ranking with shared places on ties, winner after the last round.
- Correct past rounds; game state is saved locally automatically.
- **Rulebook in the app** (content of rules.en.md, in all app languages).
- Languages: **German and English** first. Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch and Russian follow only **once all phases are complete**.
  Further translations are AI-made and **must be reviewed by native speakers**.

### Android (app 1.0)

- Minimum **Android 12 (API 31)**, target API 36. App ID `io.github.jonasverzockt.romme`, name "Rommé".
- Capacitor 8; the device back button navigates back inside the app.
- Edge-to-edge display as described in the Capacitor SystemBars docs.
- Own vector app icon (two cards), no third-party artwork.
- First delivered as a debug APK for direct installation; signed release builds follow with phase 4.

## Accounts and statistics (server)

- **Without an account** (from phase 1b): only the **score keeper** and the **rulebook** can be used; everything stays local.
- **With an account:** playing (local and multiplayer) and statistics on the server.
- **Score-keeper games always stay local** – also for signed-in users; they are not included in the server statistics.
- The **first sign-in** needs a connection to the server; afterwards the app works offline.
- **Guest players:** one account per device plus any number of guests. Guest statistics stay **local only** on the device.
- Statistics of both modes are stored on the server in the Docker container (games, placements, points, games left, false challenges).
- **Offline play:** cached locally and synced the next time the server is reachable.
- **Leaving games** (only when playing in the app) is counted per account: **more than 6 times in the last 3 months** → visible flag, no other consequence.
- Practice-mode games (9.14) are not counted in statistics.
- Note: accounts and statistics are personal data; for users in the EU the GDPR applies
  (source: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679). Plan a privacy policy and a delete function.

## Self-hosting (Docker, from phase 1b)

Anyone should be able to run the app with their own server.

| Service | Purpose |
|---|---|
| `romme-server` | Node.js: accounts, statistics, sync, later multiplayer; also serves the PWA |
| `romme-db` | PostgreSQL |
| `proxy` (optional) | HTTPS, e.g. Caddy or Traefik |

- In the repo: `Dockerfile`, `docker-compose.yml`, `.env.example` (no real passwords in the repo), self-hosting guide.
- Prebuilt images via the GitHub Container Registry, built with GitHub Actions.
- **Server address configurable in the app:** default is the project's server; an own instance can be entered. Accounts are valid only on the server where they were created.
- Operators of their own instance are responsible for data protection (GDPR) themselves.

## Licenses

| Part | License | File |
|---|---|---|
| App, core module, documentation (everything except `server/`) | MIT | `LICENSE` |
| Server (`server/`) | AGPL-3.0 | `server/LICENSE` |

- MIT keeps the app suitable for the stores (App Store, Play Store).
- AGPL-3.0 ensures that modified, publicly operated servers must publish their source code.
- The building blocks used (Svelte, Vite, Capacitor, Tauri, TypeScript, Node.js, PostgreSQL) are MIT, Apache-2.0 or PostgreSQL License and therefore compatible with both licenses; their license notices are shipped with the build (`THIRD-PARTY-NOTICES`). The Tauri logo (CC-BY-NC-ND) is not used.
- Note: not legal advice.

## Architecture

| Component | Proposal | License |
|---|---|---|
| Language | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App form | Progressive Web App (installable, offline) | – |
| Local data | IndexedDB (browser standard) | – |
| Translations | one TypeScript file per language (type-checked) | – |
| Apps iOS/Android | Capacitor 8 | MIT |
| Desktop apps Windows, macOS, Linux | Tauri | MIT / Apache-2.0 |
| Server | Node.js + WebSocket, as a Docker container (Docker Compose) | Node.js: MIT · own code: AGPL-3.0 |
| Database | PostgreSQL | PostgreSQL License (open source) |

### Module layout (implemented from app 1.0)

```
packages/
  core/      rules as data + pure logic (no UI), with tests
             - card model, card values, suit order
             - round list, options (rule configuration)
             - scoring incl. special cases (phase 1a)
             - combination validation, turn flow, timer (phase 2)
  i18n/      texts per language (de, en); new language = new file
  storage/   storage interface; IndexedDB (local), later server sync
  ui/        Svelte UI, one module per screen
apps/
  web/       assembles the modules (PWA / content of the native apps)
  android/   Capacitor shell for Android
server/      accounts, statistics, sync (phase 1b), game server (phase 3)
```

Principle: **rules are data**, not hard-wired into the UI. The core module is used unchanged locally and on the server; in multiplayer the server is authoritative (prevents cheating).

## Open questions

None at the moment.

## Technical sources

- Android API levels: https://developer.android.com/tools/releases/platforms
- Capacitor support policy (minimum versions): https://capacitorjs.com/docs/main/reference/support-policy
- Capacitor SystemBars (edge-to-edge): https://capacitorjs.com/docs/apis/system-bars
- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · iOS requirements: https://capacitorjs.com/docs/ios
- Tauri: https://tauri.app · prerequisites: https://v2.tauri.app/start/prerequisites/ · distribution: https://v2.tauri.app/distribute/
- Flatpak: https://flatpak.org · F-Droid: https://f-droid.org
- Node.js: https://nodejs.org · Docker: https://www.docker.com · Docker Compose: https://docs.docker.com/compose/
- GitHub Container Registry: https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry
- Licenses: https://choosealicense.com/licenses/mit/ · https://choosealicense.com/licenses/agpl-3.0/ · https://www.gnu.org/licenses/agpl-3.0.txt · Apache/GPL compatibility: https://www.apache.org/licenses/GPL-compatibility.html · PostgreSQL: https://www.postgresql.org/about/licence/
