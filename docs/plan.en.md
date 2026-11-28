# Rummy app – Plan and architecture

> Language: English · Deutsche Version: [plan.md](plan.md)
> Status: draft v0.2 · Rules: [rules.en.md](rules.en.md)

## Goals

- **Phase 1 – Score keeper:** count the points of a rummy game according to the rulebook.
- **Phase 2 – Local play:** play the game by the rules on one device (cards, turns, validation).
- **Phase 3 – Multiplayer:** online via a self-hosted server (the project owner's Docker container).
- Platforms: **iOS, Android, Windows**; usable **offline**.
- **Open-source** components only.

## Phase 1 – Score keeper features

- New game: add 2–8 players (2–6 recommended, warning from 7 on), choose the first dealer.
- Shows the current round with its contract and the current dealer/starting player.
- Per round: mark who went out (automatically 0), **type the sum** for everyone else; **optionally** tap the remaining cards (2–10, J, Q, K, A, joker) – the app adds them up.
- Options relevant to scoring: instant-hand bonus (9.2), penalty points for false challenges (9.10, entered manually), editable round list (9.13), player leaves the game (rule 8.1).
- Running total, ranking with shared places on ties, winner after the last round.
- Correct past rounds; game state is saved locally automatically.
- Languages: German, English, Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch, Russian.
  First translations are AI-made – **they must be reviewed by native speakers**.

## Accounts and statistics (server)

- An **account** is required for **single player and multiplayer**.
- Statistics of both modes are stored on the server in the Docker container (games, placements, points, games left, false challenges).
- **Offline play:** cached locally and synced the next time the server is reachable.
- **Leaving games** is counted per account; if it happens repeatedly, the account is flagged (threshold still open, see below).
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
| Windows app | Tauri | MIT / Apache-2.0 |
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

1. **Player leaves – reference value:** "500 points more than the worst remaining player" – does this mean the **total score at the end of the game** (not per round)?
2. **Player leaves – score keeper:** the score keeper (phase 1) cannot detect leaving. Should it have a "player left" button?
3. **Repeated leaving:** after how many cases (e.g. 3 of 20 games) is an account flagged, and what follows (notice only, ban, worse matchmaking)?
4. **Account for the score keeper:** does the plain score keeper (phase 1) already need an account, or only from phase 2?
5. **Several people on one device:** does every player need an account, or one account plus guest players?
6. **Timer and random discard:** may the random discard also be a joker?

## Technical sources

- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · Tauri: https://tauri.app
- Node.js: https://nodejs.org · Docker: https://www.docker.com · PostgreSQL: https://www.postgresql.org/about/licence/
