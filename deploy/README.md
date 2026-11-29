# Self-hosting (preview, phase 1b.3)

> The server offers accounts (register, sign in, recovery); the app (1.1.0) can use them.
> In the app: Settings → server address, e.g. `romme.example.de:7843`.
> A full guide (incl. Proxmox LXC and backups) follows in 1b.5.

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
docker compose up -d --build
curl https://your-domain:7843/health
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

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_PASSWORD` | – (required) | database password, letters and digits |
| `ROMME_PORT` | `7843` | public HTTPS port on the host |
| `ROMME_CERT_DIR` | `./certs` | directory with certificate and key |
| `ROMME_CERT_NAME` / `ROMME_KEY_NAME` | `fullchain.pem` / `privkey.pem` | file names |
| `ROMME_REGISTRATION` | `open` | `open`, `invite` or `closed` |
| `ROMME_LOG_LEVEL` | `info` | log level |
| `ROMME_TRUST_PROXY` | `false` | `true` only behind your own reverse proxy (for correct client IPs in rate limits) |

Server-only variables (set by Compose): `DATABASE_URL`, `ROMME_TLS_CERT_FILE`,
`ROMME_TLS_KEY_FILE`, `ROMME_LISTEN_PORT` (port inside the container, 7843),
`ROMME_TLS_POLL_MS` (certificate check interval), `ROMME_ALLOW_HTTP=true`
(plain HTTP, **local testing only**).

## License

The server is licensed under the GNU AGPL-3.0 (`server/LICENSE`). If you run a
modified version publicly, you must offer its source code to its users.
