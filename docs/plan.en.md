# Rummy app – Plan and architecture

> Language: English · Deutsche Version: [plan.md](plan.md)
> Status: draft v0.1 · Rules: [rules.en.md](rules.en.md)

## Goals

- **Phase 1 – Score keeper:** count the points of a rummy game according to the rulebook.
- **Phase 2 – Local play:** play the game by the rules on one device (cards, turns, validation).
- **Phase 3 – Multiplayer:** online via a self-hosted server (the project owner's container).
- Platforms: **iOS, Android, Windows**; usable **offline**.
- **Open-source** components only.

## Phase 1 – Score keeper features

- New game: add 2–8 players, choose the first dealer.
- Shows the current round (1–8) with its contract and the current dealer/starting player.
- Per round: mark who went out (automatically 0), **type the sum** for everyone else; **optionally** tap the remaining cards (2–10, J, Q, K, A, joker) – the app adds them up.
- Options relevant to scoring: instant-hand bonus (9.2), penalty points for false challenges (9.10, entered manually).
- Running total, ranking with shared places on ties, winner after round 8.
- Correct past rounds; game state is saved locally automatically.
- Languages: German, English, Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch, Russian.
  First translations are machine/AI-made – **they must be reviewed by native speakers**.

## Architecture

| Component | Proposal | License |
|---|---|---|
| Language | TypeScript | Apache-2.0 |
| UI | Svelte | MIT |
| Build | Vite | MIT |
| App form | Progressive Web App (installable, offline) | – |
| Local data | IndexedDB (browser standard) | – |
| Translations | one JSON file per language | – |
| Later: store apps iOS/Android | Capacitor | MIT |
| Later: Windows app | Tauri | MIT / Apache-2.0 |
| Later: server | Node.js + WebSocket, as a Docker container | MIT / Apache-2.0 |

### Module layout

```
core/      rules as data + pure logic (no UI)
           - card model, card values, suit order
           - round list, options (rule configuration)
           - scoring (phase 1)
           - combination validation, turn flow (phase 2)
app/       Svelte UI, i18n, persistence
server/    (phase 3) game server; uses the same core module
```

Principle: **rules are data**, not hard-wired into the UI. The core module is used unchanged locally in phase 2 and on the server in phase 3; there the server is authoritative (prevents cheating).

## Open questions

1. **Round 7, 7 in a row:** is there a joker limit besides "not adjacent"?
2. **Runs around the corner with no length limit:** may a run exceed 13 cards and thus repeat (e.g. … K-A-2 … K-A)? With 2 decks this is possible.
3. **Discard pile:** may the card just taken from the discard pile be discarded again in the same turn?
4. **First lap:** does the starting player's initial discard (13 cards) count as their first turn?
5. **Swapping jokers:** may a player come out and swap a joker in the same turn?
6. **Coming out and going out in the same turn** in rounds 1–7 (= instant hand): allowed – also in the second lap?
7. **Laying off a joker:** may a joker be laid off on other players' melds (respecting the no-adjacent rule and the set limit)?
8. **8 players:** 8 × 12 + 1 = 97 cards are dealt, leaving only 13 cards in the draw pile. Is that intended, or should 3 decks be used with many players?
9. **A player leaves the game** (mainly multiplayer): how is it scored?
10. **Timer runs out:** what happens – automatic draw and discard of the drawn card?

## Ideas for further optional rules (suggestions, not decided)

- Make "no coming out in the first lap" switchable.
- Freely editable round list (custom variants).
- Game ends at a point limit instead of after 8 rounds.
- Jokers left in hand count double at the end of a round.
- Call "Rummy" on the last card, otherwise a penalty card.
- Buying the discard outside one's own turn for a penalty card.
- Teams (pairs with 4, 6 or 8 players).
- Practice mode with open cards / hints for beginners.
- 3 decks above a certain number of players.

## Technical sources

- Progressive Web Apps: https://web.dev/explore/progressive-web-apps · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps
- IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- Svelte: https://svelte.dev · Vite: https://vite.dev · TypeScript: https://www.typescriptlang.org
- Capacitor: https://capacitorjs.com · Tauri: https://tauri.app
- Node.js: https://nodejs.org · Docker: https://www.docker.com
