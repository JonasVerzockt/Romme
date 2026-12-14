# Self-hosting (phase 1b.5)

> **Step-by-step guide for Proxmox (LXC, Debian 13):** [PROXMOX.de.md](PROXMOX.de.md) · [PROXMOX.en.md](PROXMOX.en.md)
>
> Prebuilt images: `ghcr.io/jonasverzockt/romme-server` with tags `latest`
> (newest release, or newest beta while there is no release), `beta` and exact versions.

The server also serves the **web version of the app** (PWA) at `/`, e.g.
`https://romme.example.de:7843/` – installable in the browser and usable offline.
In the native app: Settings → server address, e.g. `romme.example.de:7843`.

## Requirements

- Docker with Compose plugin
- A domain, plus certificate and key (e.g. from your own ACME tool via DNS-01)
- Proxmox LXC: enable the container options `nesting=1` and `keyctl=1` to run Docker
  ([Proxmox wiki](https://pve.proxmox.com/wiki/Linux_Container))

## Start

```bash
cd deploy
cp .env.example .env          # set POSTGRES_PASSWORD etc.
mkdir certs                   # put fullchain.pem and privkey.pem here
docker compose pull && docker compose up -d
curl https://your-domain:7843/health

# or build the image yourself:
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

The server reloads renewed certificate files automatically (checked every 60 s),
no restart needed. Database migrations run automatically on start-up.

## Administration

```bash
docker compose exec server romme-admin help
docker compose exec server romme-admin reset-password bako-tiru-57
```

`reset-password` prints a temporary password and signs the account out everywhere.
Give it to the user privately; they should change it afterwards. Users can also reset
their password themselves with their recovery code.

Crossplay partner servers (from 3.5.0, needs `ROMME_PUBLIC_URL`):

```bash
docker compose exec server romme-admin show-identity       # own id and key fingerprint
docker compose exec server romme-admin trust-add romme.partner.de:7843
docker compose exec server romme-admin trust-list
docker compose exec server romme-admin trust-remove romme.partner.de:7843
```

Compare the fingerprint `trust-add` shows with the partner operator's `show-identity` over
another channel. Details: PROXMOX guide, section "Crossplay".

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_PASSWORD` | – (required) | database password, letters and digits |
| `ROMME_PORT` | `7843` | public HTTPS port on the host |
| `ROMME_CERT_DIR` | `./certs` | directory with certificate and key |
| `ROMME_CERT_NAME` / `ROMME_KEY_NAME` | `fullchain.pem` / `privkey.pem` | file names |
| `ROMME_REGISTRATION` | `open` | `open`, `invite` or `closed` |
| `ROMME_VERSION` | `latest` | image tag: `latest`, `beta` or e.g. `1.2.1` |
| `ROMME_IMAGE` | `ghcr.io/jonasverzockt/romme-server` | image without tag |
| `ROMME_LOG_LEVEL` | `info` | log level |
| `ROMME_TRUST_PROXY` | `false` | `true` only behind your own reverse proxy (for correct client IPs in rate limits) |
| `ROMME_PRIVACY_URL` | – | HTTPS link to your privacy policy, shown in the app |
| `ROMME_HSTS` | `true` | send Strict-Transport-Security |
| `ROMME_PUSH_CONTACT` | – | contact for push services (`mailto:…` or `https://…`), from 3.3.0 |
| `ROMME_PUBLIC_URL` | – | crossplay (from 3.5.0): this server's public `https://host:port`; empty = crossplay off |
| `ROMME_TRUST_PUBLIC_LIST` | `false` | crossplay: also trust every server of [`servers.json`](../servers.json) (fingerprint checked) |
| `ROMME_WEB_DIR` | `/app/public` (in the image) | directory of the web app served at `/`; unset = API only |
| `ROMME_NTFY_URL` | – | notifications via the ntfy app for the web version (from 4.5.2), e.g. iPhones without Home Screen install: `https://` address of your ntfy server; empty = not offered. For instant notifications on iPhones set `NTFY_UPSTREAM_BASE_URL=https://ntfy.sh` for the ntfy service ([ntfy docs](https://docs.ntfy.sh/config/#ios-instant-notifications)) |
| `ROMME_NTFY_TOKEN` | – | access token, only if your ntfy server requires one for publishing |
| `ROMME_EXPERT_WEIGHTS` | – (network shipped with the server) | computer opponents of the level "expert" at online tables: `off` = level not offered, or the path of an own network trained with [training/](../training/README.md) (mount the file into the container) |

Server-only variables (set by Compose): `DATABASE_URL`, `ROMME_TLS_CERT_FILE`,
`ROMME_TLS_KEY_FILE`, `ROMME_LISTEN_PORT` (port inside the container, 7843),
`ROMME_TLS_POLL_MS` (certificate check interval), `ROMME_ALLOW_HTTP=true`
(plain HTTP, **local testing only**).

## Privacy

- Templates for a privacy policy: [PRIVACY-TEMPLATE.de.md](PRIVACY-TEMPLATE.de.md),
  [PRIVACY-TEMPLATE.en.md](PRIVACY-TEMPLATE.en.md) – not legal advice.
- The server stores no email addresses and writes no IP addresses to its logs.
- Users can export their data and delete their account in the app.
- Database backups contain account data too: keep them safe and delete old ones
  ([backup.sh](backup.sh) keeps 14 days by default).

## Updates

[update.sh](update.sh) backs up, fetches the `docker-compose.yml` that fits `ROMME_VERSION`
(`beta` → branch beta, `latest` → main, `3.4.0` → tag v3.4.0), checks it, pulls, starts
(with ntfy if `NTFY_BASE_URL` is set) and waits until everything answers. Run it from the
directory with `.env`, or set `ROMME_DIR` (default `/opt/romme`).

## License

The server is licensed under the GNU AGPL-3.0 (`server/LICENSE`). If you run a
modified version publicly, you must offer its source code to its users.
