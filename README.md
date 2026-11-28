# Romme

An open-source app for **Rommé** (German contract rummy, played in 8 rounds with fixed contracts):
a score keeper first, later the full game – locally on one device and online multiplayer.

> **Status:** planning (v0.7). No app code yet.

## Planned features

- **Score keeper** – type the sum per player or tap the remaining cards; running totals, ranking, shared places on ties.
- **Rulebook in the app** – including optional house rules (robber rummy, instant-hand bonus, turn timer, …).
- **Local play** – play by the rules on one device against real people (account + guest players).
- **Online multiplayer** – via a self-hostable server.
- **Offline first** – works without a connection, syncs later.
- **11 languages** – German, English, Esperanto, Spanish, French, Italian, Portuguese, Polish, Turkish, Dutch, Russian.
- **Platforms** – iOS, Android, Windows, macOS, Linux, and any modern browser (PWA).
- **Self-hosting** – Docker Compose package (server + PostgreSQL).

## Roadmap

| Phase | Content |
|---|---|
| 1a | Score keeper + rulebook as a PWA (test version, local only, no account) |
| 1b | Server and accounts, statistics, sync, Docker self-hosting package |
| 2 | Local play by the rules (real people only) |
| 3 | Online multiplayer |
| 4 | Store and desktop apps (Capacitor, Tauri) |
| 5 | Computer opponents |

Details: [docs/plan.en.md](docs/plan.en.md) · Deutsch: [docs/plan.md](docs/plan.md)

## Rules

- English: [docs/rules.en.md](docs/rules.en.md)
- Deutsch: [docs/regeln.md](docs/regeln.md)

## Tech stack (planned)

TypeScript · Svelte · Vite · IndexedDB · Capacitor · Tauri · Node.js · PostgreSQL · Docker — all open source.

## Contributing

The project is in the planning phase. Feedback on the rules and the plan is welcome via issues.
Translations will need review by native speakers once the app exists.

## License

- Everything except the `server/` directory: **MIT** – see [LICENSE](LICENSE).
- `server/`: **GNU AGPL-3.0** – see [server/LICENSE](server/LICENSE).

Third-party components keep their own licenses.
