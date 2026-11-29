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
| "Left a game" timestamps (from a later version) | fairness flag (more than 6 times in 3 months) | [set a period] |

**Not** stored: email addresses, real names, score-keeper games (they stay on the
device). **IP addresses** are kept only briefly in memory to limit abuse through too
many sign-in attempts (rate limiting) and are not written to logs.

[If applicable: hosting provider / data centre and backups, e.g. "Backups are made
[frequency] and deleted after [period]."]

## 3. Legal basis

[Please check; common choices are:] Art. 6(1)(b) GDPR (providing the account you asked
for) and Art. 6(1)(f) GDPR (protection against abuse through rate limits).

## 4. Recipients

Data is not passed on to third parties. [If a hosting provider is used: name it as a
processor.] Other players only see your display name.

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
