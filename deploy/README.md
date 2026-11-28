# Self-hosting (preview, phase 1b.1)

> The server currently offers only `/health` and `/api/v1/info`. Accounts follow in 1b.2.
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

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `POSTGRES_PASSWORD` | – (required) | database password, letters and digits |
| `ROMME_PORT` | `7843` | public HTTPS port on the host |
| `ROMME_CERT_DIR` | `./certs` | directory with certificate and key |
| `ROMME_CERT_NAME` / `ROMME_KEY_NAME` | `fullchain.pem` / `privkey.pem` | file names |
| `ROMME_REGISTRATION` | `open` | `open`, `invite` or `closed` |
| `ROMME_LOG_LEVEL` | `info` | log level |

Server-only variables (set by Compose): `DATABASE_URL`, `ROMME_TLS_CERT_FILE`,
`ROMME_TLS_KEY_FILE`, `ROMME_LISTEN_PORT` (port inside the container, 7843),
`ROMME_TLS_POLL_MS` (certificate check interval), `ROMME_ALLOW_HTTP=true`
(plain HTTP, **local testing only**).

## License

The server is licensed under the GNU AGPL-3.0 (`server/LICENSE`). If you run a
modified version publicly, you must offer its source code to its users.
