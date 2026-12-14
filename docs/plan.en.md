# Rummy app – Plan and architecture

> Language: English · Deutsche Version: [plan.md](plan.md)
> Status: draft v0.28 · App: 4.3.1 (stable, on `main`) · Rules: [rules.en.md](rules.en.md)

## Goals

- Keep score of real rummy games, and play the game by the rulebook locally and online.
- Platforms: **iOS, Android, Windows, macOS, Linux**; usable **offline**.

## Platforms

| Platform | Delivery | Tool |
|---|---|---|
| all | PWA in the browser (installable) | – |
| iOS | app (App Store / TestFlight) | Capacitor |
| Android | signed APK via GitHub Releases (no stores for now) | Capacitor |
| Windows | Windows Installer (.msi / .exe), optional Microsoft Store | Tauri |
| macOS | App Bundle (.app) / DMG | Tauri |
| Linux | AppImage, Debian (.deb), RPM; optional Flatpak, Snap, AUR | Tauri |

- All variants use **the same web UI** and the same core module.
- Note: iOS builds require Xcode, which is only available on macOS (Capacitor: Xcode 26.0+; per the Tauri and Capacitor docs, retrieved 2026-11-28). For macOS desktop builds Tauri says the Xcode Command Line Tools are enough; store publishing requires an Apple developer account or a Google Play account. Builds can be automated via CI (e.g. GitHub Actions).
- **Open-source** components only.

## Phases

| Phase | Content | Account |
|---|---|---|
| **1a – Score keeper (test version), app 1.0** | Score keeper and rulebook, local only. **Android app first** (Capacitor, Android 12+), also usable in the browser. Test-version data **is kept**. | no |
| **1b – Server and accounts** | Docker server: accounts, guest players, statistics, sync. **Self-hosting package** (see below). From here on the account rule applies. | from here |
| **2 – Local play** | The game by the rulebook on one device, only against **real people** (account + guest players). Cards, turns, challenge/automatic validation, timer, options. | yes |
| **3 – Multiplayer** | Online via the Docker server; the server validates moves. | yes |
| **4 – Store and desktop apps** | Android possibly in stores (not planned for now), iOS (Capacitor), Windows, macOS, Linux (Tauri). | – |
| **5 – Computer opponents** | Computer opponents: local from **3.8.0** (also without an account), at online tables and in the search from **3.9.0**; stronger "hard", challenges, moving local games into an account and filling up in crossplay from **4.0.0**; "hard" stronger again from **4.2.0**; "expert" online, statistics and badges per level from **4.5.0**. | no (local) |

## Phase 1a – Score keeper features

- New game: add 2–8 players (2–6 recommended, warning from 7 on), choose the first dealer.
- Shows the current round with its contract and the current dealer/starting player.
- Per round: mark who went out (automatically 0), **type the sum** for everyone else; **optionally** tap the remaining cards (2–10, J, Q, K, A, joker) – the app adds them up.
- Options relevant to scoring: instant-hand bonus (9.2), penalty points for false challenges (9.10, entered manually), editable round list (9.13).
- "Player left" button: no penalty, no storage, the player is not listed in the final ranking (rule 8.1).
- Running total, ranking with shared places on ties, winner after the last round.
- Correct past rounds; game state is saved locally automatically.
- **Rulebook in the app** (content of rules.en.md, in all app languages).
- Languages: **German and English**; as drafts (texts and rulebook) from **4.1.0** also **French, Spanish, Italian and Ukrainian**, from **4.1.1** **Portuguese, Polish, Dutch, Turkish, Russian and Esperanto** – 12 languages in all.
- **Language choice (from 4.1.0):** the default is “Automatic”: the first supported language of the device or browser, else English; if the device language changes, the app follows. A language picked by hand stays. Device sync carries the choice (“Automatic” stays automatic). Drafts are marked in the list; for the rulebook the German version applies if in doubt. Picture cards show B/D/K only in German, J/Q/K otherwise.
- **Where we stand (from 4.1.0):** the start screen, the top of the home screen (half rainbow flag, half Ukrainian flag), a line on the home screen and a section under “About” show support for Ukraine and for LGBTQ+ people worldwide, with links to UNITED24 (official fundraising platform of Ukraine, u24.gov.ua) and ILGA World (worldwide association, ilga.org).
  Further translations are AI-made and **must be reviewed by native speakers**.

### Android (app 1.0)

- Minimum **Android 12 (API 31)**, target API 36. App ID `io.github.jonasverzockt.romme`, name "Rommé".
- Capacitor 8; the device back button navigates back inside the app.
- Edge-to-edge display as described in the Capacitor SystemBars docs.
- Own vector app icon (two cards), no third-party artwork.
- Signed release APKs via GitHub Releases (see "Distribution and releases").

## Distribution and releases

- **Distribution:** via **GitHub Releases**, the **Microsoft Store** (web app package, submitted in December 2026) and **F-Droid** (inclusion requested in December 2026, build recipe in `docs/fdroid/`). No Google Play and no Apple App Store, as both charge fees. From **4.5.2** the Android `versionCode` is stored as a number in `package.json` so that F-Droid can detect new versions.
- APKs are signed in the release workflow with the project's **own signing key** (GitHub secrets `ANDROID_*`), so updates install over each other without data loss.
- **Channels:** a tag `vX.Y.Z` on a commit that is only on `beta` → **pre-release "(Beta)"**. If the commit is already on `main` → **normal release**.
- The version lives only in `package.json` (app, APK and tag use it).
- **Note for later:** Google plans Android developer verification worldwide from 2027; the package name may then have to be registered with Google even without a store (see sources).

## Platforms without costs (from app 1.3.0)

| Platform | How |
|---|---|
| Android | APK via GitHub Releases; the app reports new versions (stable, beta via switch); optional Obtainium |
| Windows, macOS, iPhone, iPad | **web version (PWA)** served by the Rommé server at `/`; installable, works offline, updates with the server |
| Linux | **own app with Tauri** (from 1.4.0): the AppImage updates itself after confirmation; `.deb`/`.rpm` show new versions with a download and the install command |

- No Apple Developer Program, no code-signing certificates (decision: no costs).
- **Update channels:** stable = newest release that is not a pre-release; while there is none, the newest beta. Beta = newest release of any kind. Source: GitHub API (`/releases`), which allows browser calls (CORS).
- Automatic check at most once a day; "Check now" in the settings.

### App and server versions (from 1.6.0)

- The server reports `minAppVersion` (below it: account and online functions refused) and `recommendedAppVersion` (below it: only a hint) in `/api/v1/info`. Both are set **only in code** (`server/src/compat.ts`) with each release; `minAppVersion` only rises with API changes older apps cannot handle.
- The apps send their version with every request in the header `X-Romme-App-Version`. The server refuses too old apps with HTTP 426 and `app_outdated` (except `/info`). Apps before 1.6.0 send no header and count as 1.5.0.
- In turn the app knows a minimum server version (currently 1.2.0) and reports "server outdated – please tell its operator".
- Shown as a banner on the home screen and in the result of "Test connection" (server version, required app version, own version). The score keeper always stays usable.
- The update check gives up after 15 seconds, the AppImage download after 5 minutes.

### Linux app (from 1.4.0)

- `apps/desktop/` is a Tauri shell around the same web app as Android and the PWA. It is built on `ubuntu-22.04` so the AppImage also runs on older distributions.
- The app recognises its package format from the information the Tauri bundler writes into the program (`bundle_type`).
- **AppImage updates:** every release contains `romme-update.json` (Tauri updater format) and the AppImage signature. The app picks the release by channel (as on Android) and passes its `romme-update.json` to the Tauri updater, which checks the signature with the public key built into the app, replaces the AppImage file and restarts. Only addresses under `github.com/JonasVerzockt/Romme/releases/download/` are accepted.
- Signing key: GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. If the private key is lost, installed AppImages can no longer accept updates (the new version must then be downloaded manually).
- **`.deb`/`.rpm`:** the app shows new versions with a download button and the command (`sudo apt install ./…deb` or `sudo dnf install ./…rpm`).
- The licenses of the Rust libraries are appended to `THIRD-PARTY-NOTICES.txt` during the build (`scripts/rust-notices.mjs`) and can be read in the app under "About".

## Phase 1b – detailed plan (server and accounts)

### Goal

A self-hostable server with accounts. The app can sign in; the score keeper and rulebook stay usable without an account. Phase 1b lays the groundwork for phase 2 (local play with statistics) and phase 3 (multiplayer).

### Scope

| Area | Content |
|---|---|
| Server | REST API (JSON), accounts, sign-in, sessions, account deletion, data export, health check (`/health`) |
| Database | PostgreSQL with versioned migrations; tables for statistics and "left game" are created already, filled from phase 2 |
| App | screens "Sign in", "Register", "Account" (sign out, delete, export data), "Settings" with **server address** |
| Guest players | stay local only (no server data) |
| Self-hosting | `Dockerfile`, `docker-compose.yml` (server + PostgreSQL), `.env.example`, guide, image in the GitHub Container Registry |
| Operations | logs without passwords/tokens, backup guide (`pg_dump`), registration setting open / invite only / closed |

### Technology (proposal, all open source)

| Component | Proposal | License |
|---|---|---|
| HTTP server | Fastify | MIT |
| Rate limiting | @fastify/rate-limit | MIT |
| Database access | Kysely (type-safe SQL builder) + pg | MIT |
| Input validation | Zod (shared schemas for app and server) | MIT |
| Password hashing | Argon2id built into Node.js (`crypto.argon2`, since Node 24.7) – no extra package | MIT |
| Logging | pino | MIT |
| Share/copy (app) | @capacitor/share, @capacitor/clipboard | MIT |
| Later multiplayer | @fastify/websocket | MIT |

### Security and privacy

- Passwords with **Argon2id**, at least 19 MiB memory, 2 iterations, parallelism 1 (OWASP recommendation).
- Sessions as random tokens; stored only as a hash, expiring, individually revocable (e.g. "sign out everywhere").
- **HTTPS only** (Android blocks cleartext HTTP by default); TLS directly in the server or via an optional proxy.
- Rate limits for sign-in and registration.
- **GDPR:** data minimisation (only account ID, display name, password and recovery-code hashes, no email), account deletion (Art. 17), data export as JSON (Art. 20), privacy policy template for operators. Legal duties (e.g. an imprint) must be checked by each operator – not legal advice.

### API (draft)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | liveness for Docker/monitoring |
| GET | `/api/v1/info` | server version, registration mode |
| POST | `/api/v1/auth/register` | create account → account ID + recovery code |
| POST | `/api/v1/auth/login` | sign in → token |
| POST | `/api/v1/auth/logout` | end session |
| POST | `/api/v1/auth/logout-all` | end all sessions |
| POST | `/api/v1/auth/recover` | new password with recovery code → new code |
| GET/PATCH | `/api/v1/me` | read own account / change display name (account ID is fixed) |
| POST | `/api/v1/me/password` | change password (other devices are signed out) |
| GET | `/api/v1/me/export` | data export (JSON, without secrets) |
| DELETE | `/api/v1/me` | delete account (password to confirm) |

### New modules

```
packages/api/      shared schemas (Zod) and types for app and server
packages/client/   the app's API client (token storage, server address)
server/            Fastify server, migrations, Dockerfile (AGPL-3.0)
deploy/            docker-compose.yml, .env.example, proxy example
```

### Steps

1. **1b.1** ✅ – server skeleton, `/health`, `/api/v1/info`, database + migrations, TLS from files (reload without restart), Docker image + Compose, CI tests with PostgreSQL.
2. **1b.2** ✅ – registration (account ID, recovery code), sign-in, sessions, rate limits, `romme-admin`, TLS from files, tests.
3. **1b.3** ✅ – app: settings with server address, sign in/register/account, "Copy / Share" for ID and code.
4. **1b.4** ✅ – account deletion, data export, password recovery, privacy template.
5. **1b.5** ✅ – image in the GitHub Container Registry, self-hosting guide (incl. Proxmox LXC), backup guide.

The app version goes to **1.1.0** with 1b.

### Decisions for phase 1b

| Topic | Decision |
|---|---|
| Email | **No email sending.** No email address in the account. |
| Account ID | **Randomly generated, memorable, not changeable**, e.g. `bako-tiru-57` (two syllable groups + two digits; no word list). Used to sign in. |
| Display name | **3–16 characters** (up to 1.4: 3–12), free choice, may repeat, changeable at any time. |
| Sign-in | account ID + password. |
| Password | **15–128 characters**, no composition rules (NIST SP 800-63B-4: at least 15 characters when the password is the only factor). |
| Sessions | valid for 90 days from last use; "sign out everywhere" available; changing the password signs out other devices. |
| Rate limits | per IP: registration 5/hour, sign-in 10/minute, recovery 5/hour, account calls 60/minute. |
| Forgot password | **Recovery code** (shown once at registration, stored only as a hash; a new one is issued after use) + **console command** for the operator (`romme-admin reset-password <id>`). |
| Save/share | After registration: a **"Copy / Share"** button for account ID + recovery code (Capacitor Share and Clipboard, both MIT). |
| Registration | **Open to everyone**, with rate limits per IP address. |
| Test-version data | **Kept** (score-keeper games are local anyway). |
| Project server | **Proxmox LXC with Debian 13**, container options `nesting=1` and `keyctl=1`, Docker inside. |
| HTTPS | No reverse proxy: the server reads **certificate and key from files** (paths via `.env`) and reloads them on renewal. How the certificate is obtained is up to the operator (project server: own ACME tooling via DNS API). |
| Project server | default address in the app: **`https://romme.jonasverzocktserver.de:7843`** (changeable in the settings, overridable at build time via `VITE_ROMME_SERVER_URL`). |
| Privacy | No IP addresses in the log; privacy policy link via `ROMME_PRIVACY_URL`; template in `deploy/PRIVACY-TEMPLATE.*.md`. |
| CORS | The server allows calls from any origin (`*`) because sign-in uses a bearer token in a header and no cookies. |
| Port | **Not 443, 8443 or 4443.** Default `7843`, configurable via `.env`. The app address is then e.g. `https://romme.example.de:7843`. |

## Phase 2 – detailed plan (local play)

### Goal

Play rummy by the rulebook on **one device** against real people. At least **one account** is required (the device's), plus guests; from step 2.7 further accounts via QR code. Version **2.0.0** is the first playable version.

### Steps

| Step | Content | Version |
|---|---|---|
| **2.1** ✅ | Game logic in `packages/core` (no UI, with tests): 110 cards with IDs, shuffling with secure randomness, dealing, turn flow, checking runs/sets/jokers, round contracts, coming out, laying off, swapping jokers, instant hand, reshuffling, round without a winner, scoring | – |
| **2.2** ✅ | Playing on one device: set up a game (account + guests, choose dealer), hand-over screen that hides the hand, hand (overlapping, swipeable, sortable), draw/discard, building combinations, end of round, autosave | 2.0.0 |
| **2.3** ✅ | Challenges: button on the hand-over screen until the next player draws, taking back wrong moves, false challenges in the log; option 9.9 | 2.0.0 |
| **2.4** ✅ | Options 9.2, 9.4–9.8, 9.10, 9.11 (a–c), 9.12, 9.13; turn timer 9.3 (default 60 s) with expiry 4.1; leaving 8.1. Server: `http://` on the HTTPS port is redirected with **308** to `https://` (same host, port, path); plus **HSTS** (this host name only, no subdomains, can be switched off in `.env`) | 2.1.0 |
| **2.5** ✅ | Robber rummy 9.1 (button "Rearrange", table cards onto a workbench, discard only with an empty workbench), practice mode 9.14 (open cards, hints a–e) – details in rulebook v0.5 | 2.2.0 |
| **2.6** ✅ | Statistics: server tables, upload/sync, statistics screen, badges | 2.3.0 |
| **2.7** ✅ | Other players with an account via QR code from their own phone (or a code to type); only accounts on the **same server**; the code is valid for 5 minutes and once, only before the start; the game automatically counts in the other player's statistics too (button "Not my game"); leaving counts for their account; deleted accounts appear as "deleted account" | 2.4.0 |

Intermediate versions are published as betas on `beta`; the project owner releases versions as stable on `main`. **2.0.0** is stable; **2.1.0 to 2.3.0 are betas**, the **next stable version is the end of phase 2 (2.4.0)**.

### Decisions for phase 2

| Topic | Decision |
|---|---|
| Hand-over | After every turn: "Pass the device to …"; the hand only appears after a tap |
| Challenges | Button on the hand-over screen until the next player draws |
| Account | At least one account is required; any number of guests |
| Rule clarifications | in rulebook v0.4 (reshuffle without the top card, round without a winner after the 6th empty draw pile, joker at the end of a run, joker limits when laying off, swapping jokers also in one's own combinations, game ends when one player is left, special rules for round 8) |
| Dealer | chosen locally, random in multiplayer |
| Card design | **own design** by default: large corner indices, simple face cards, one joker motif, back in the app green; classic **black/red**, optional **four-colour mode** for colour-blind players |
| Classic cards | can also be switched on (from 2.1.0): the public-domain *Vector-Playing-Cards* (Byron Knoll; public domain or WTFPL), source: https://github.com/notpeter/Vector-Playing-Cards – rendered once to small PNGs (`scripts/classic-cards.cjs`, about 0.8 MB instead of 8 MB), loaded only when used |
| Hand layout | overlapping in one swipeable row; a draft is agreed before building it out |

## Phase 3 – decisions (online play)

| Topic | Decision |
|---|---|
| Play style | mainly **live** with turn timer; later as an option **leisurely over hours/days** (needs notifications) |
| Technology | WebSockets (`@fastify/websocket`, MIT); the **server is the single source of truth**: shuffles, deals, checks every move; everyone only sees their own cards |
| Finding players | first **private tables** (link/code), then a **public lobby**, finally **automatic matching** by rating |
| Challenges | not needed online – the server checks every move (9.9 always on) |
| Lost connection | return possible for up to **5 minutes**, meanwhile the timer plays automatically (4.1); after **5 minutes or 3 missed turns** the player counts as "left" (8.1) |
| Local + online mixed | no – online everyone has their own device |
| Communication | **fixed quick messages/emojis**, no free chat. Only an identifier is sent, everyone reads it in their language; speech bubble at the player (~4 s). 18 quick messages: Hello!, Good luck!, Well played!, Congratulations!, Thanks!, Sorry!, One moment …, Be right back, Oh no!, That was close!, Another game?, Bye!, That joker is mine!, That was my card!, Almost out …, Nice move!, Lucky!, Not my day. 12 device emojis: 👍 👏 😄 😅 😮 🤔 😢 😎 🎉 🃏 ⏳ 🙈. Can be sent any time, at most 1 per 3 s and 10 per minute; single players or everyone can be muted, setting "quick messages off"; not stored (only passed on live); online only; from **4.3.0** they also show at the bottom of the screen while the player bar is scrolled away |
| Move history (4.3.0) | Online, as in local games, it shows who drew from the pile or which card someone took from the discard pile; a foldable **move history** shows the last 12 moves (drew, combinations laid, laid off, jokers swapped, discarded). Cards from the draw pile stay secret. **Going out**, online and local: a summary ("Anna went out: 2 combinations laid, 1 card laid off, 7♥ discarded", with its own text for a hand rummy), and the cards laid in that last turn glow while the table is checked (also in the zoom) |
| Spectators | none |
| Table size online | **2–6 players** |
| Ranking | OpenSkill as planned; only finished online games with at least 2 accounts |
| Crossplay | option A (server federation) with a public server list, see "Open questions" |

### Steps of phase 3

| Step | Content | Version |
|---|---|---|
| **3.1** | Online foundation: WebSocket connection, **private tables** (create, code/link, waiting room, start by the host), the server plays with the game logic and checks every move, everyone only sees their own cards, turn timer on the server, lost connection (5 minutes / 3 missed turns), quick messages; online games count in the statistics | 3.0.0 |
| **3.2** | Ranking with OpenSkill: all-time and per quarter, standard rules and per rule set, ranking screen, opt-out, season badges; plus the **ping** to the server for everyone at the table (measured by the server every 5 s) | 3.1.0 |
| **3.3** | Public lobby with open tables | 3.2.0 |
| **3.4** | Leisurely play over hours/days, notifications | 3.3.0 |
| **3.5** | Automatic matching by rating | 3.4.0 |
| **3.6** | Crossplay (federation) and public server list | 3.5.0 |

#### Decisions on 3.3 (public lobby)

| Topic | Decision |
|---|---|
| Public | switch when opening (default: private); the host can also make a table public later in the waiting room |
| Shown per table | host (with operator badge), seats (e.g. 2/6), ranking list, timer, options, average value of the players in that list; sorted: nearly full tables first, then the oldest |
| Start | the host starts once **everyone is "ready"**; optionally **automatically** when the chosen number of players is reached and all are ready; if the host has no connection for **2 minutes**, the next player becomes host |
| Rating limits | none for now (later with automatic matchmaking) |
| Expiry | waiting room without a start gone after **30 minutes**; host alone and offline: after **5 minutes** |
| Limits | at most **1 own public table**, seats at at most **3 tables** at once |
| Kick | only before the start; whoever was kicked cannot join that table again |
| Block | whoever blocks someone never sits at the same public table with them; list stored, in the data export, deleted with the account |
| Updates | live over the existing connection |
| Language | no filter, everyone sees all tables |

#### Decisions on 3.4 (leisurely over hours/days, notifications)

| Topic | Decision |
|---|---|
| Time per turn | chosen when opening: 1 h, 8 h, 24 h (default) or 72 h; live or leisurely is fixed when opening |
| Time up | the server draws and discards automatically (as live); after 3 missed turns the player has left; the 5-minute rule for dropouts does not apply |
| Storage | **all** tables (live and leisurely) in the database – a server update then ends no game either |
| Notifications | **Web Push** (RFC 8030, VAPID RFC 8292; npm `web-push`, MPL-2.0) for browser/web app and **UnifiedPush** (e.g. with ntfy) for the Android app; no Firebase; Linux app only a notice while it runs |
| Occasions | "your turn", "game started", "game over", "1 hour left for your turn" – each can be switched off |
| Content | as little as possible (e.g. "Rommé: your turn (Anna's table)"), no cards, no points |
| Night rest | 22:00–08:00 in the time zone of the player to move: notifications are held back **and** the turn time pauses |
| Limits | at most 3 live tables plus 10 leisurely tables |
| Rating | same rankings as live |
| Lobby | leisurely tables are listed among the open tables, marked with their time per turn |
| Quick messages | stay unstored (only forwarded live) |
| Version | 3.3.0 |
| Following (addition) | follow at the table (waiting room and game), in the rankings and by account ID in the friends list; the other player sees "follows you" and can follow back; **only when following each other** you see: online/offline, "in a waiting room"/"playing" and can sit down at the table (if public or invited); invitation to one's own table (notification/push); setting "show my online status to nobody"; blocking ends following in both directions; at most 200 followed accounts; in the data export, deleted with the account |

#### Decisions on 3.5 (automatic matchmaking by rating)

| Topic | Decision |
|---|---|
| Choice | ranking list (only **standard** or **robber rummy** – house rules not in matchmaking), live or leisurely, number of players as multiple choice 2–6 (default 2–4) |
| Time per turn | selectable (live e.g. 30/60/90/120 s, leisurely 1/8/24/72 h); only opponents with the same time – with the switch **"any time per turn"** others too, then the most frequent choice is played (on a tie the longer one) |
| Rating range | first ±300, widening by 100 every 30 s, no limit after 3 minutes; leisurely searches widen hourly; provisional players count with their current value |
| Found | everyone gets "game found – accept?" with **20 s**; the game starts once all have accepted |
| Declining | whoever declines or does not answer leaves the search, the others keep searching; after 3 declines in 10 minutes a 5-minute search lock |
| Connection lost | live: out at once; leisurely: the search stays up to 24 h, when found a notification and 30 minutes to accept |
| Group | search together with up to 3 mutual friends; the founder chooses list, time and number of players (the others see them before accepting); the group's average value counts; if one declines, the whole group leaves (lock rule for the one who declined) |
| Rating limits | public tables: the host can set "value from … to …"; whoever is outside does not see the table |
| Other | blocked players never meet; friends are not preferred; only on one's own server (shared matchmaking with crossplay) |
| Version | 3.4.0 |
| Storage | searches and groups live only in memory (a server restart ends them, not running games); found games are ordinary, stored tables |

#### Decisions on 3.6 (crossplay and public server list)

| Topic | Decision |
|---|---|
| Basis | every server has a key pair (Ed25519, RFC 8032), published with its protocol version at `/.well-known/romme` (RFC 8615); accounts are `account-id@server`; server-to-server requests signed (RFC 9421) |
| At a foreign table | **direct connection with a pass:** the home server issues a short-lived signed pass; the app connects directly to the foreign server, which checks the signature |
| Scope | private tables by code/link (the link includes the server) · public tables of trusted servers in the lobby · **automatic search** across trusted servers (each server exchanges its search list, signed, with its partners; the server of the longest-waiting player opens the table) · **friends** via `account-id@server` (online status, invitations via signed requests between trusted servers) |
| Rating | cross-server games count in the **statistics**, **not** in the rankings |
| Trust | the operator adds partners (default: none); plus a switch "trust all servers of the public list" |
| Server list | `servers.json` in the repo: name, address, key fingerprint, language/region, contact, optional privacy link; entries via pull request, reviewed by the project owner; the app shows the list at server address and registration and checks the key; without GitHub manual entry keeps working |
| Foreign names | display name with a server tag (e.g. "Anna · romme.example.de"); operator badge only for one's own server |
| Blocking | by the full ID `account-id@server`, foreign players too |
| Versions | servers only talk with a matching protocol version; otherwise "this server is not compatible" |
| Privacy | the foreign server learns account ID, display name, home server, ping; the game is stored while the table exists |
| Version | 3.5.0 |

Built in stages: **3.5.0** – the foundation (keys, `/.well-known/romme`, pass, signed results to the home servers), private tables by code/link, blocking by `account-id@server`, partner management with `romme-admin trust-add/-remove/-list/show-identity`, the public list in the settings (fetched through your own server). **Later:** public tables of partners in the lobby, automatic search across servers, friends by `account-id@server`.

#### Decisions on 3.6, stage 2 (version 3.6.0)

| Topic | Decision |
|---|---|
| Scope | lobby, friends and automatic search across servers together in **3.6.0** |
| Lobby | your own server fetches the partners' public tables (signed, about every 15 s, cached) and shows them mixed with its own; tables of other servers marked with the server, filter "only my server" |
| Value limits | do not apply to guests from other servers; for them the table shows "unrated" |
| Friends | follow by `account-id@server`; online status, table and invitations via signed requests between the two servers, only when following each other; limits and "hide online status" apply to own and remote accounts together |
| Search | switch "also search on partner servers" (default: off); search lists exchanged signed between partners, the server of the longest-waiting player creates the table |
| Links of other servers in the browser | the other server shows a hint: open the link in your own app or on your own server under "Join a game", with a copy button |
| Server list at start | with no server set, the start screen shows the public list, loaded directly from GitHub (noted in the app's privacy text) |
| Partners visible | server info shows the partner servers (name and address) |
| Protocol | new server-to-server requests as protocol 2; partners on protocol 1 keep stage 1 without the new features |

Implemented in **3.6.0**: signed endpoints `POST /federation/v1/lobby`, `follow`, `presence`, `invite`, `search-sync`, `search-claim`, `search-answer`, `search-result`; `/.well-known/romme` also reports `protocolMax: 2`. Also in 3.6.0: **sorting cards by hand** (drag, "own" mode, new cards on the right, order kept on the device only). In **3.6.1**: invitations from friends on partner servers also arrive as a push (tapping shows the invitation to accept or decline).

#### Device sync (implemented in 3.7.0)

| Topic | Decision |
|---|---|
| Scope | everything local: score-keeper games, local rulebook games, settings, local statistics |
| Way | through the own account, **end-to-end encrypted** (the server cannot read the data; the key stays on the devices) |
| Conflicts | per entry, the newest version wins |
| Key | own **sync passphrase** (not the login password): the first device chooses it, every further one enters the same; PBKDF2-HMAC-SHA256 with 600,000 iterations (OWASP), AES-256-GCM, ids via HMAC-SHA256 – all with the Web Crypto API, no new package |
| Running | always in the background, both ways: after every change (2 s), at start-up, when coming back to the app and every minute; plus a "Sync now" button |
| Deleting | is synced too (deleted flag, newest wins) |
| Passphrase forgotten | "Start the sync anew": data on the server is deleted and uploaded again from the device; other devices keep their data and need the new passphrase |
| Not synced | server address, sign-in, push, update check, background music (download per device), own card order |

Implemented in **3.7.0**: `GET/PUT/DELETE /api/v1/me/sync` (passphrase parameters), `GET/PUT /api/v1/me/sync/items` (encrypted items, at most 10,000 per account); part of the data export, deleted with the account.

Note on 3.1: until 3.2.0 running tables lived only in the server's memory. Since 3.3.0 (step 3.4) all tables are stored in the database; a restart or update no longer ends a game.

## Phase 5 – Computer opponents

Implemented **locally in 3.8.0**, at online tables and in the search in **3.9.0**, extended in **4.0.0**.

- **Names:** fixed names from a list (Lotte, Anton, Greta, Emil, Frieda, Karl, Mila, Oskar) with 🤖 and the level shown, e.g. "🤖 Lotte (medium)".
- **Pace:** fixed, about **2 seconds** per step (draw first, then lay down and discard).
- **Strength** chosen per computer opponent:
  - **easy:** lays down as soon as it can, discards rather at random, seldom takes from the discard pile.
  - **medium:** plans combinations, swaps jokers, discards the least useful card.
  - **hard:** also remembers what the others take from the discard pile and discard and avoids handing them fitting cards; rearranges the table in robber rummy (9.1); with the hand-rummy bonus (9.2) waits for a hand rummy while nobody is about to go out.
- **Without an account and offline** (then at least one computer opponent); the statistics then stay on the device. With an account the game is uploaded like any other.
- **Mixing:** any number of people and computer opponents on one device, 2–8 players (up to 6 recommended). With only one person the device does not need to be handed over.
- **All rule options** are supported. Every move of a computer opponent is checked against the rules before it is played; it makes no wrong moves.
- **Statistics:** games against the computer count in the personal statistics, are marked in the summary and can be filtered ("all games", "only against people", "against the computer").
- **Fairness:** a computer opponent only sees what a person in its seat would see: its own hand, the table, the discard pile and what the others took or discarded – never the draw pile or other hands.
- **Online (3.9.0):** hosts fill free seats in the waiting room with computer opponents (level chosen, can be removed again); the server plays their moves and checks each one. The search has the switch "Fill up with computer opponents": without a full table after 1 minute (leisurely: 2 hours), computer opponents fill up to the largest chosen number of players; others searching with the same switch join the table. When the last person leaves the game, it ends.
- **4.0.0 – stronger "hard":** counts cards (how many cards that would complete a pair are still unseen) and thinks ahead: it deals the unseen cards at random to the other hands and the draw pile many times (cards someone visibly took from the discard pile stay with them), plays the next laps with "medium" for each of the best discards and for "draw pile or discard pile", and picks what ends best on average ("determinization", Monte Carlo; cf. Cowling, Powley, Whitehouse 2012, *Information Set Monte Carlo Tree Search*, IEEE TCIAIG 4(2)). At most 250 ms per decision in the app, 80 ms on the server (it plays the bots of all tables).
- **4.2.0 – "hard" even stronger:** also weighs keeping combinations in the hand (the others cannot lay off, later it goes out at once), plays 5 instead of 3 laps per imagined deal and rates unfinished hands better (cards in combinations count less). In the app it thinks in a web worker during the 2-second pause between two steps (up to 1.5 s, the app stays smooth). Measured (80 mirrored games of four against the 4.1.1 "hard" and two "medium"): about 16 % fewer points. Dropped because they did not help: dealing the others' hands by their discards, counting cards when drawing.
- **4.3.1 – no endless rounds:** a computer opponent does not take a card from the discard pile that it already threw away itself in this round. Before, two "medium" bots could pass cards back and forth for ever without anyone drawing from the pile (in bot-only test games every second one hung in rounds 6–8); with people at the table the round did end, but could drag on.
- **4.5.0 – "expert" (online only):** a fourth level that thinks ahead like "hard" but lets a small neural network rate the played-out lines after one round (208 numbers per table: score, hand sizes, own and seen cards; two layers of 32 neurons). The network learns from self-play of "hard" (PyTorch, CPU only) and is evaluated in TypeScript without extra libraries. Measured on the server (80 ms, 200 mirrored four-player games against "hard"): about 17 % fewer points, better in 77 of 100 deals. As it shows no gain yet at the app's thinking time (1.5 s), the level is for now only offered at online tables and in the search. The weights ship with their training recipe in the server (`server/src/live/expert-net.json`); `training/reproduce.sh` retrains them, `ROMME_EXPERT_WEIGHTS` sets own weights or turns the level off (`off`). Servers that do not offer it play it as "hard".
- **4.5.0 – statistics and badges per level:** the statistics show per computer level the games, how often one finished ahead of all computer opponents of that level and the average place (local games count too). New badges per level: ahead of all computer opponents of the level 1, 10 and 50 times. In the account one can choose to show one's badges publicly (off by default); then their number appears in the rankings ("🏅 n"), and tapping the name in the rankings or friends list shows them.
- **4.5.2 – notifications via the ntfy app (web version):** for devices without browser notifications, such as iPhones without the web app on the Home Screen, the web version offers "Notifications via the ntfy app". The app creates a random topic on the operator's ntfy server (`ROMME_NTFY_URL`) and shows it for subscribing in the ntfy app. The server sends the same texts as for Web Push (German or English, shared template in `packages/api/src/push-texts.ts`). A tap opens the table in the web app. Messages are not end-to-end encrypted; the app says so. For instant delivery on iPhones the ntfy server needs `upstream-base-url: https://ntfy.sh` (then only a message ID goes to ntfy.sh).
- **4.0.0 – challenges:** without automatic checking, computer opponents challenge wrong turns of people (easy 30 %, medium 70 %, hard always), never correct ones. Online there are no challenges (the server checks every move).
- **4.0.0 – moving games:** after registering or signing in, the app asks whether the games played without an account should go into the account; they then count in the statistics (not in the ranking).
- **4.0.0 – crossplay:** searches on partner servers with filling switched on join the table; the server of the longest-waiting player with filling opens it and also plays the bots. Partner servers before 4.0.0 do not know about filling; their searches then do not join such tables.
- **Ranking:** only the placement of the people among each other counts (computer opponents are left out); the existing rules (at least 2 accounts, at most 5 rated games per day and line-up) stay.

## Accounts and statistics (server)

### Operator account (from 1.5.0)

- One account per server can be marked as the **operator**; the app then shows "✓ Operator" (account page, home screen, server info).
- It can only be set with `romme-admin set-owner <account-id>` in the container – never in the app or through the API. The database allows at most one operator.
- The operator's display name is reserved: compared after Unicode normalisation (NFKC), ignoring case, accents and punctuation, with look-alike characters replaced (Cyrillic/Greek, `0`→`o`, `1`→`l`, …). Names with ✓ or "Betreiber"/"Operator"/"Owner" are blocked for everyone.
- It applies per server: on someone else's self-hosted server, that server's operator is marked. A cross-server developer badge (signed) would be a later extension.

- **Without an account** (from phase 1b): only the **score keeper** and the **rulebook** can be used; everything stays local.
- **With an account:** playing (local and multiplayer) and statistics on the server.
- **Score-keeper games always stay local** – also for signed-in users; they are not included in the server statistics.
- The **first sign-in** needs a connection to the server; afterwards the app works offline.
- **Guest players:** one account per device plus any number of guests. Guest statistics stay **local only** on the device.
- Statistics of both modes are stored on the server in the Docker container (games, placements, points, games left, false challenges).
- **Offline play:** cached locally and synced the next time the server is reachable.
- **Leaving games** (only when playing in the app) is counted per account: **more than 6 left online games in the last 3 months** → visible flag, no other consequence. Implemented in **3.7.1**: only online games count (locally, "player left" could be used against others); ⚠ next to the name at the table, in the waiting room, at the host in the lobby and in the friends list, tapping shows the explanation (without a number); one's own count is on the account page.
- Practice-mode games (9.14) are not counted in statistics.
- Note: accounts and statistics are personal data; for users in the EU the GDPR applies
  (source: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679). Plan a privacy policy and a delete function.

## Statistics and ranking (concept for phases 2 and 3)

### Principle: which results can be trusted?

- **Phase 2 (local, one device):** the device reports the result; the server cannot check it. It only feeds **personal statistics**, no ranking.
- **Phase 3 (online):** the server checks every move. Only these games count for the **ranking**.

### Personal statistics

- **Stored on the server** and shown on all devices of the account (sync); games played offline are uploaded later with a unique ID, and the server recognises duplicate uploads.
- In phase 2 **visible only to yourself**.
- Guest statistics stay on the device; score-keeper games never count.
- **Several accounts on one device** (phase 2): other players join a game with their account by scanning a **QR code** from the playing device with the app on **their own phone**. The code is short-lived and valid once; the server links the account to the game; no password is ever typed on someone else's device. Without their own phone (or without a connection at the start) they play as guests.
- Stored per game (a summary, **no** full move history): mode (local/online), rule set (options), start/end and duration of game and rounds; per player place (shared on ties), total and round points, **cards left at the end of each round**; events such as going out (round), instant hand, false melds, leaving; per round and player the **number of turns**, **where they drew from** (draw/discard pile), **joker use** (laid, swapped, discarded) and **combinations laid** (kind, length). Guests only appear as "guest 1, guest 2 …" without names.
- Only **finished** games are uploaded (no practice games); without a connection they wait in a queue and are sent later. Games already finished on the device are uploaded once. New badges are shown at the end of a game.
- **Figures** (all filterable by period – all time, year, 3 months – and rule set):
  - Overview: games, wins, win rate; average place; average points per game; best and worst game; current and longest winning streak.
  - Per round (3 in a run, 3 of a kind, 3/3, 4 in a run, 4 of a kind, 4/4, 7 in a row, Hand): how often you went out; average penalty points; strongest and weakest round.
  - Events: instant hand (total and per round); went out with 0 points left; false melds; games left.
  - Opponents (from phase 3, accounts only): head-to-head against individual players; most frequent opponents.
  - History: rating over time (from phase 3); games per month.

### Ranking (from phase 3)

- Method: **OpenSkill** (Weng-Lin rating, Plackett-Luce model), npm package `openskill`, MIT license – for any number of players and ties. Shown is a cautious value (skill minus uncertainty); up to about 10 rated games a player counts as provisional.
- **Standard rules:** main ranking. **Other rule sets:** one ranking per rule set.
- **All-time and season ranking** side by side. A season lasts **one quarter** and starts for everyone **from zero**; the all-time rating continues.
- One ranking per server; it only shows the display name. **Visibility:** everyone appears automatically and can opt out at any time in the account settings (then without a place in the rankings; their own rating continues).
- Rating, rankings and statistics are part of the data export and are deleted with the account.

#### Decisions on 3.2 (ranking)

| Topic | Decision |
|---|---|
| Rankings | **Standard** (no options) · **Robber rummy** (with 9.1, whatever other options) · **House rules** (without 9.1, with hand rummy bonus and/or double points in round 8). The timer is not a rule. Each list all-time and per season |
| What is rated | only the **placing** at the end of the game (ties share a place), not the point margin |
| Leaving | whoever leaves (themselves, away 5 minutes, 3 missed turns) is rated **last**; the game is **always** rated, even if only one player remains |
| Display | (μ − 3σ) × 100, rounded; starts at 0. Package `openskill` 5.0.1 (MIT; dependencies ramda, sort-unwind: MIT; @stdlib: Apache-2.0) |
| Provisional | in the all-time list from **10** rated games, in the season from **3**; before that you see your own value marked "provisional" |
| Season | calendar quarters (1 Jan, 1 Apr, 1 Jul, 1 Oct), change at midnight **Europe/Berlin** (CET/CEST) |
| Season badges | at the end of the quarter per list: 1st place and places 1–3, only non-provisional players, not when opted out; on ties everyone tied gets it |
| Screen | place, display name (with operator badge), value, games, badges; the top 100 and your own position; switch all-time/season, list, past seasons |
| Inactive | hidden from the all-time list after 6 months without a rated game; the value stays, visible again with the next game |
| Collusion | at most **5 rated games per day** with the same line-up; further games only count in the statistics |
| Deleted accounts | disappear from all lists; other players' values are not recalculated |
| Visible to | only signed-in accounts on this server |

### Badges and achievements

| Badge | Condition |
|---|---|
| First game | 1 game played |
| First win | 1 game won |
| Regular | 10 / 50 / 100 / 500 games |
| Winner | 10 / 50 / 100 wins |
| Instant hand | 1 / 10 / 50 times |
| Winning streak | 3 / 5 / 10 wins in a row |
| Complete | went out at least once in each of the 8 rounds |
| Clean game | won a whole game with 0 penalty points in total |
| Fair play | 50 games in a row without leaving |
| Season winner | place 1 in a season (from phase 3) |
| Season podium | place 1–3 in a season (from phase 3) |

- In phase 2 visible only to yourself; from phase 3 also to others (e.g. next to the name in the ranking).
- Badges from games with house rules count too; season badges exist per ranking.

Sources: OpenSkill for JavaScript: https://github.com/philihp/openskill.js · Weng-Lin method (paper): https://www.csie.ntu.edu.tw/~cjlin/papers/online_ranking/online_journal.pdf

## Self-hosting (Docker, from phase 1b)

Anyone should be able to run the app with their own server.

| Service | Purpose |
|---|---|
| `romme-server` | Node.js: accounts, statistics, sync, later multiplayer; also serves the PWA |
| `romme-db` | PostgreSQL |
| `proxy` (optional) | reverse proxy, e.g. Caddy or Traefik – not required, the server can do TLS itself (certificate from files) |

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
  desktop/   Tauri shell for Linux (AppImage, .deb, .rpm)
server/      accounts, statistics, sync (phase 1b), game server (phase 3)
```

Principle: **rules are data**, not hard-wired into the UI. The core module is used unchanged locally and on the server; in multiplayer the server is authoritative (prevents cheating).

## Open questions

Idea for phase 3 – **playing across servers (crossplay):** every server gets its own ID and key pair (Ed25519, RFC 8032), published at `/.well-known/romme` (RFC 8615); accounts are then called `account-id@server`. Servers talk to each other directly, requests signed with RFC 9421 (HTTP Message Signatures); each operator keeps a list of trusted partner servers (opt-in). No central server. **Public server list at no cost:** a file `servers.json` in the GitHub repository (name, address, key fingerprint, language/region, contact), entries by pull request reviewed by the project owner; the app shows it in the settings to choose from and checks the key via `/.well-known/romme`; operators may trust all listed servers (opt-in). If GitHub is unreachable, everything else keeps working.

None at the moment (decisions for phase 1b and on statistics and ranking see above).

## Technical sources

- NIST SP 800-63B-4 (password length): https://pages.nist.gov/800-63-4/sp800-63b.html
- Node.js `crypto.argon2`: https://nodejs.org/api/crypto.html
- OWASP Password Storage Cheat Sheet (Argon2id): https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- Fastify: https://fastify.dev · Kysely: https://kysely.dev · Zod: https://zod.dev · node-argon2: https://github.com/ranisalt/node-argon2 · pino: https://getpino.io · Capacitor Share/Clipboard: https://capacitorjs.com/docs/apis/share · https://capacitorjs.com/docs/apis/clipboard
- GDPR Art. 17 (erasure), Art. 20 (data portability): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679
- Android developer verification: https://developer.android.com/developer-verification
- Tauri updater (signature, manifest format): https://v2.tauri.app/plugin/updater/ · Linux packages with Tauri: https://v2.tauri.app/distribute/appimage/ · https://v2.tauri.app/distribute/debian/ · https://v2.tauri.app/distribute/rpm/
- Proxmox: Docker in LXC (`nesting`, `keyctl`): https://pve.proxmox.com/wiki/Linux_Container · VM recommended for maximum isolation: https://pve.proxmox.com/pve-docs/chapter-pct.html
- Let's Encrypt challenge types (HTTP-01 only port 80, TLS-ALPN-01 only 443, DNS-01): https://letsencrypt.org/docs/challenge-types/
- Node.js TLS `setSecureContext` (swap certificate without restart): https://nodejs.org/api/tls.html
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
