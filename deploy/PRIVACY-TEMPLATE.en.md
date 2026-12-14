# Privacy policy – template for operators of a Rommé server

> **Template, not legal advice.** Replace everything in `[square brackets]`, check the
> text for your situation and have it reviewed if in doubt.
> Publish the final policy at an HTTPS address and set it as `ROMME_PRIVACY_URL` in
> `deploy/.env` – the app shows the link at registration and on the account page.
> Whether you also need an imprint (legal notice) is for you to check.

## 1. Controller

[Name]
[Address]
[Email address for data protection requests]

## 2. Data processed

This server provides accounts for the Rommé app. **Only** the following is stored:

| Data | Purpose | Retention |
|---|---|---|
| Account ID (randomly generated, e.g. `bako-tiru-57`) | sign-in | until the account is deleted |
| Display name (3–16 characters, freely chosen) | shown to other players | until the account is deleted |
| Password – only as an Argon2id hash | sign-in | until deleted or changed |
| Recovery code – only as an Argon2id hash | password reset | until deleted or renewed |
| Sessions (hash of the sign-in token, created/used/expiry times) | staying signed in | up to 90 days after last use, or until sign-out |
| Summaries of finished games (from app 2.3.0): date and duration, rule set, places and points, per round turns, draw source, joker use, combinations laid and cards left; other players with an account by their account ID, guests without names | personal statistics and badges | until the account is deleted |
| Rating for the rankings (from app 3.1.0): per list and season skill, uncertainty, number of games and time of the last game; season places 1–3; the setting "do not show me in rankings"; per online game the day and line-up (account IDs) for the limit of 5 rated games per day | rankings and season badges; in the rankings other signed-in accounts see display name, value and number of games | until the account is deleted |
| Blocked players (from app 3.2.0): account ID of the blocked player and time | never at the same public table | until unblocked or either account is deleted |
| Following (from app 3.3.0): account IDs one follows and when; the setting "show my online status to nobody" | friends list: mutual followers see online/offline and each other's table | until unfollowed, blocked, or either account is deleted |
| Time zone of the device (from app 3.3.0) | night rest 22:00–08:00 in leisurely games | until the account is deleted (updated at every sign-in) |
| Notifications (from app 3.3.0): push address of the browser or the UnifiedPush app, its public keys, chosen kinds; notifications held back until 08:00 | notifications about online games; content only kind, table and the display name of the host or inviter, encrypted (RFC 8291) | until switched off, until the device signs out (also "sign out everywhere", a password change, the sign-in expiring), until the push service declares the address invalid, or until the account is deleted |
| Notifications via the ntfy app (from app 4.5.2, only when switched on): random topic on our ntfy server, language, address of the web app | notifications about online games via the ntfy app; content: text with kind, table and the display name of the host or inviter. **Not end-to-end encrypted**: our ntfy server sees the text and keeps it for up to 24 hours for collection. For iPhones only the message ID with a checksum of the topic goes to ntfy.sh to wake the app | until switched off, until the device signs out, or until the account is deleted |
| Online tables with the game state (from app 3.3.0) | games survive server restarts | until the game ends (finished tables are removed after 10 minutes) |
| Crossplay (from app 3.5.0, only when switched on): partner servers (address, time); the server's key pair; blocked players of other servers (full id `id@server`); results of games on partner servers as above (players of other servers by `id@server`) | Playing at tables of other, trusted servers with your own account | partner servers until removed; results until the account is deleted |
| Crossplay stage 2 (from app 3.6.0): following between you and players of other servers (full id `id@server`, display name, time, direction) | Friends across servers, online status and invitations | until unfollowing, blocking or deleting the account |
| Device sync (from app 3.7.0, only when switched on): **end-to-end encrypted** items (score-keeper games, local games, settings) – for the server only an encrypted id, time of change, a deleted flag and unreadable content; plus salt and iteration count of the sync passphrase and an encrypted check value. The passphrase and the key never leave the devices | the same data on every device of the account | until the sync is started anew or the account is deleted |
| Ping (response time to the server) in online games | shown to the other players at the table | not stored, only in memory during the connection |
| "Left a game" timestamps (from a later version) | fairness flag (more than 6 times in 3 months) | [set a period] |

**Not** stored: email addresses, real names, score-keeper games in readable form (they
stay on the device; with device sync only encrypted). **IP addresses** are kept only briefly in memory to limit abuse through too
many sign-in attempts (rate limiting) and are not written to logs.

[If applicable: hosting provider / data centre and backups, e.g. "Backups are made
[frequency] and deleted after [period]."]

## 3. Legal basis

[Please check; common choices are:] Art. 6(1)(b) GDPR (providing the account you asked
for) and Art. 6(1)(f) GDPR (protection against abuse through rate limits).

## 4. Recipients

Data is not passed on to third parties. [If a hosting provider is used: name it as a
processor.] Other players only see your display name.

**Crossplay** (only if the operator switched it on): if you sit down at a table of another
Rommé server, **that server** gets a short-lived signed pass from your home server with your
account ID, your display name and your home server's address; it also sees your IP address
and your ping while connected. After the game it sends the result (as in section 2), signed,
to the home servers of all players. This server issues passes only for partner servers its
operator trusts: [list of partner servers, or "the Rommé project's public list"].
From app 3.6.0 also: the lobbies of partner servers show this server's public tables (host's
display name, account IDs of the seated players, settings). If you follow a player of a
partner server (`id@server`), their server learns your account ID and display name; if you
follow each other, both servers exchange your online status and an open table every 15
seconds (not if you chose "hide online status") and pass on invitations. If you search with
"Also search on partner servers", the partner servers see your account ID, display name and
search settings while you search.
The operator of the other server is responsible for the processing on that server.

## 5. Your rights

You have the right of access, rectification, erasure, restriction of processing, data
portability and objection (Art. 15–21 GDPR), and the right to lodge a complaint with a
data protection supervisory authority (Art. 77 GDPR).

Directly in the app (Account → Privacy):

- **"Export my data"** – all data stored for your account as a JSON file.
- **"Delete account"** – deletes your account with all its data immediately.
- You can change your **display name** at any time.

For anything else: [email address].

## 6. Obligation to provide data

An account is optional. The app's score keeper and rulebook work without one.

Last updated: [date]
