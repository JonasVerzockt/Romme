# Rummy app – Plan and architecture

> Language: English · Deutsche Version: [plan.md](plan.md)
> Status: draft v0.5 · Rules: [rules.en.md](rules.en.md)

## Goals

- **Phase 1 – Score keeper:** count the points of a rummy game according to the rulebook.
- **Phase 2 – Local play:** play the game by the rules on one device (cards, turns, validation).
- **Phase 3 – Multiplayer:** online via a self-hosted server (the project owner's Docker container).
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

## Phase 1 – Score keeper features

- New game: add 2–8 players (2–6 recommended, warning from 7 on), choose the first dealer.
- Shows the current round with its contract and the current dealer/starting player.
- Per round: mark who went out (automatically 0), **type the sum** for everyone else; **optionally** tap the remaining cards (2–10, J, Q, K, A, joker) – the app adds them up.
- Options relevant to scoring: instant-hand bonus (9.2), penalty points for false challenges (9.10, entered manually), editable round list (9.13).
- "Player left" button: no penalty, no storage, the player is not listed in the final ranking (rule 8.1).
- Running total, ranking with shared places on ties, winner after the last round.
- Correct past rounds; game state is saved locally automatically.
- Languages: German, English, Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch, Russian.
  First translations are AI-made – **they must be reviewed by native speakers**.

## Accounts and statistics (server)

- An **account** is always required to use the app (score keeper, single player, multiplayer).
- The **first sign-in** needs a connection to the server; afterwards the app works offline.
- **Guest players:** one account per device plus any number of guests. Guest statistics stay **local only** on the device.
- Statistics of both modes are stored on the server in the Docker container (games, placements, points, games left, false challenges).
- **Offline play:** cached locally and synced the next time the server is reachable.
- **Leaving games** (only when playing in the app) is counted per account: **more than 6 times in the last 3 months** → visible flag, no other consequence.
- Practice-mode games (9.14) are not counted in statistics.
- Note: accounts and statistics are personal data; for users in the EU the GDPR applies
  (source: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679). Plan a privacy policy and a delete function.

## Architecture

| Component | Proposal | License |
|---|---|---|
| Language | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App form | Progressive Web App (installable, offline) | – |
| Local data | IndexedDB (browser standard) | – |
| Translations | one JSON file per language | – |
| Store apps iOS/Android | Capacitor | MIT |
| Desktop apps Windows, macOS, Linux | Tauri | MIT / Apache-2.0 |
| Server | Node.js + WebSocket, as a Docker container | MIT / Apache-2.0 |
| Database | PostgreSQL | PostgreSQL License (open source) |

### Module layout

```
core/      rules as data + pure logic (no UI)
           - card model, card values, suit order
           - round list, options (rule configuration)
           - scoring incl. special cases (phase 1)
           - combination validation, turn flow, timer (phase 2)
app/       Svelte UI, i18n, local persistence, sync
server/    accounts, statistics, sync (from phase 1/2), game server (phase 3);
           uses the same core module
```

Principle: **rules are data**, not hard-wired into the UI. The core module is used unchanged locally and on the server; in multiplayer the server is authoritative (prevents cheating).

## Open questions

None at the moment.

## Technical sources

- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · iOS requirements: https://capacitorjs.com/docs/ios
- Tauri: https://tauri.app · prerequisites: https://v2.tauri.app/start/prerequisites/ · distribution: https://v2.tauri.app/distribute/
- Flatpak: https://flatpak.org · F-Droid: https://f-droid.org
- Node.js: https://nodejs.org · Docker: https://www.docker.com · PostgreSQL: https://www.postgresql.org/about/licence/
