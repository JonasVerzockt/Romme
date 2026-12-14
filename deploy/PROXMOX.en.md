# Rommé server on Proxmox (LXC with Debian 13)

> Deutsche Version: [PROXMOX.de.md](PROXMOX.de.md)

This guide sets up the Rommé server in a Proxmox LXC container: Docker, PostgreSQL,
HTTPS with your own certificate, backups and updates.

**Example values** (adjust):

| Value | Example |
|---|---|
| Domain | `romme.jonasverzocktserver.de` |
| Port | `7843` |
| Container ID (CTID) | `120` |
| Directory in the container | `/opt/romme` |

All commands in the container run as `root`.

## 1. Create the container (Proxmox UI)

1. **Create CT** from a **Debian 13** template, **unprivileged** (default).
2. Suggestion: 2 cores, 2 GB RAM, 16 GB disk, static IP address.
3. Afterwards: **Container → Options → Features** → enable **keyctl** and **Nesting**,
   then restart the container. Docker does not run in an LXC without them
   ([Proxmox wiki](https://pve.proxmox.com/wiki/Linux_Container)).

## 2. Install Docker (in the container)

Following the official guide ([Docker Docs](https://docs.docker.com/engine/install/debian/)):

```bash
apt update
apt install -y ca-certificates curl
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
docker run --rm hello-world
```

## 3. Get the files and configure (in the container)

```bash
mkdir -p /opt/romme/certs
cd /opt/romme
BASE=https://raw.githubusercontent.com/JonasVerzockt/Romme/beta/deploy
curl -fsSLO $BASE/docker-compose.yml
curl -fsSL  $BASE/.env.example -o .env
curl -fsSLO $BASE/backup.sh && chmod 700 backup.sh
curl -fsSLO $BASE/update.sh && chmod 700 update.sh
nano .env
```

Set at least:

```ini
POSTGRES_PASSWORD=<long password, letters and digits only>
ROMME_PORT=7843
ROMME_CERT_DIR=./certs
ROMME_CERT_NAME=romme.jonasverzocktserver.de.crt
ROMME_KEY_NAME=romme.jonasverzocktserver.de.key
ROMME_VERSION=latest
ROMME_PRIVACY_URL=https://…/privacy      # see PRIVACY-TEMPLATE.en.md
```

`ROMME_VERSION=latest` pulls the newest release – while there is none on `main` yet,
the newest beta. Alternatively `beta` or a fixed version such as `1.2.1`.

## 4. Push the certificate from the Proxmox host

On the **Proxmox host**, put [`pve-push-cert.sh`](pve-push-cert.sh) somewhere (e.g.
`/usr/local/bin/`) and run it after every renewal – ideally as a hook of your ACME tool:

```bash
pve-push-cert.sh 120 /path/to/fullchain.pem /path/to/privkey.pem
```

The script uses `pct push` with `--user 1000 --group 1000` and `--perms 0600` for the
key ([pct docs](https://pve.proxmox.com/pve-docs/pct.1.html)): the server runs as UID 1000
inside the Docker container and must be able to read the files. It reloads renewed
certificates by itself within 60 seconds – no restart needed.

## 5. Start and check (in the container)

```bash
cd /opt/romme
docker compose pull
docker compose up -d
docker compose ps                    # both services "healthy"
docker compose logs -f server        # Ctrl+C to quit
curl https://romme.jonasverzocktserver.de:7843/health
```

Expected: `{"status":"ok","database":"ok"}`. Typing `http://` instead of `https://` redirects to `https://` automatically (same port). Then in the app:
**Settings → Test connection**.

## 6. Network

- **DNS:** `romme.jonasverzocktserver.de` points to your public IP.
- **Router/firewall:** forward port **7843/TCP** to the container's IP.
- **Notifications (from 3.3.0):** the server sends them via HTTPS (outgoing) to the browsers' push services or the players' UnifiedPush servers (e.g. ntfy.sh). Outgoing HTTPS must be allowed – nothing extra is needed incoming.

### Notifications and your own ntfy server (optional, from 3.3.0)

- **Contact for the push services:** set `ROMME_PUSH_CONTACT=mailto:your@address` (or an
  `https://` link) in `.env`. Browser push services require a contact
  ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)). Empty: your `ROMME_PRIVACY_URL`,
  else the project page.
- **Android app:** notifications come via **UnifiedPush**, without Google. Players need a
  distributor app such as **ntfy**; without their own setting it uses the public server
  ntfy.sh – nothing to do for you.
- **Your own ntfy server** (then notifications run through your server too): ntfy
  ([docs](https://docs.ntfy.sh/), Apache-2.0) is an optional service in
  `docker-compose.yml` and uses the same certificate on a second port.
  1. In `.env`: `NTFY_BASE_URL=https://romme.example.de:7844` (optionally `NTFY_PORT=7844`).
  2. Start: `docker compose --profile ntfy up -d`
  3. Router/firewall: open port **7844/TCP** like 7843 (IPv4 forwarding, IPv6).
  4. Check: `curl https://romme.example.de:7844/v1/health` (health check address from the ntfy docs).
  5. On the phone, enter your server in the ntfy app – according to the
     [ntfy docs](https://docs.ntfy.sh/subscribe/phone/) you can choose your own server for
     UnifiedPush.
  6. **Web version and iPhone (from 4.5.2):** in `.env` also set
     `ROMME_NTFY_URL=https://romme.example.de:7844` (the same address as `NTFY_BASE_URL`) and
     `NTFY_UPSTREAM_BASE_URL=https://ntfy.sh`, then `docker compose --profile ntfy up -d`.
     Players can switch on "Notifications via the ntfy app" in the web version and subscribe to
     the shown topic in the ntfy app. Without `NTFY_UPSTREAM_BASE_URL`, messages reach iPhones
     only late, according to the [ntfy docs](https://docs.ntfy.sh/config/#ios-instant-notifications)
     sometimes after hours. Your ntfy server then sends ntfy.sh only the message ID and a checksum
     of the topic, not the text. The texts themselves are not end-to-end encrypted: your ntfy
     server sees them.
  Updates: `docker compose --profile ntfy pull && docker compose --profile ntfy up -d`.
  ntfy picks up a renewed certificate by itself: the service checks the certificate file every
  5 seconds and briefly restarts ntfy inside the container when it changed (ntfy itself reads
  the certificate only at start).

### IPv6

1. **Proxmox:** container → **Network → net0 → Edit** → IPv6 "Static", address with prefix
   (e.g. `2a01:db8::248/64`) and IPv6 gateway, restart the container
   (`ip6=`/`gw6=` in the [pct docs](https://pve.proxmox.com/pve-docs/pct.1.html)).
   Proxmox manages the container's network – do not edit `/etc/network/interfaces` by hand.
   **Important:** then set IPv4 to **static** as well (not "DHCP"). With IPv4 via DHCP and
   static IPv6, ifupdown2 (Debian 13) merges both entries, treats the interface as DHCP and
   does not set the IPv6 address – the log then shows `dhclient -6 … failed`
   ([ifupdown2 source, address.py/dhcp.py](https://sources.debian.org/src/ifupdown2/3.0.0-1.3/ifupdown2/addons/)).
2. Check: `ip -6 addr show eth0`, `ping -6 -c 3 one.one.one.one`.
3. **Docker:** nothing to do. Without a host IP in the port mapping, Docker also accepts
   connections on `[::]:7843` and forwards them to the (IPv4) container
   ([Docker docs](https://docs.docker.com/engine/network/port-publishing/)).
   Check: `ss -ltnp | grep 7843` also shows `[::]:7843`.
4. **DNS:** an AAAA record for the domain pointing to the IPv6 address.
5. **Firewall:** IPv6 has no port forwarding – allow incoming TCP 7843 to the IPv6 address in
   the router/provider firewall and, if used, the Proxmox firewall.
6. Test from outside: `curl -6 https://romme.jonasverzocktserver.de:7843/health`

Nothing to set in the apps or the browser: once the AAAA record exists they use IPv6 by
themselves when it works, otherwise IPv4 ("Happy Eyeballs",
[RFC 8305](https://www.rfc-editor.org/rfc/rfc8305)).

## 7. Updates (deliberate, not automatic)

```bash
/opt/romme/update.sh
```

The script (`deploy/update.sh`) does everything in order and stops at the first error:

1. Back up the database (`backup.sh`).
2. Fetch the `docker-compose.yml` that fits `ROMME_VERSION` – `beta` → branch `beta`,
   `latest` → branch `main`, an exact version such as `3.4.0` → tag `v3.4.0`; the old one stays
   as `docker-compose.yml.alt`.
3. Check the configuration; if it does not fit your `.env`, the old file is put back.
4. Pull new images and start – with ntfy if `NTFY_BASE_URL` is set.
5. Wait up to 60 seconds until the server (and ntfy) answer; migrations run automatically on start.
6. Show status and logs, ending with "Done" or "WARNING".

Without the script, by hand: `./backup.sh`, then `docker compose --profile ntfy pull` and
`docker compose --profile ntfy up -d` (without ntfy each without `--profile ntfy`).

New versions and changes: the project's GitHub releases.

## 8. Backups

- The **whole container** is backed up by your Proxmox backup (vzdump/PBS).
- In addition a **daily database dump** – consistent even if the container backup
  runs in the middle of a write:

```bash
crontab -e
# add: daily at 03:17, keep dumps for 14 days
17 3 * * * /opt/romme/backup.sh >> /var/log/romme-backup.log 2>&1
```

Dumps are stored in `/var/backups/romme/` (readable by root only). They contain account
data – keep them safe.

### Restore

```bash
cd /opt/romme
docker compose stop server
docker compose exec -T db pg_restore -U romme -d romme --clean --if-exists < /var/backups/romme/romme-YYYY-MM-DD-HHMM.dump
docker compose start server
curl https://romme.jonasverzocktserver.de:7843/health
```

## 9. Administration

```bash
cd /opt/romme
docker compose exec server romme-admin help
docker compose exec server romme-admin reset-password bako-tiru-57
```

### Mark your account as the operator

Register in the app first and note your account ID. Then in the container:

```bash
docker compose exec server romme-admin set-owner bako-tiru-57
```

- Your account then shows the badge **"✓ Operator"** in the app. The server info
  (Settings → Test connection) names you as the operator.
- Your display name is then reserved for you: nobody can use it or a look-alike spelling
  (e.g. `J0nas`, `JONAS`). Names like "Betreiber"/"Operator" or with ✓ are blocked for everyone.
- The mark can **only** be set with this command, not in the app or through the API.
  Setting it needs root access to the container.
- There is at most one operator. Change: `set-owner <id> --replace`, show: `show-owner`,
  remove: `remove-owner`.
- If other accounts already used the name before, the command lists them; they keep it
  until they change it. The badge still tells you apart.

### Crossplay: playing with other Rommé servers (optional, from 3.5.0)

Players of your server can sit down at tables of **other** Rommé servers with their own
account – and the other way round. This only works between servers that trust each other.
Without `ROMME_PUBLIC_URL` crossplay is off.

1. Put your server's public address in `/opt/romme/.env` (exactly as the apps reach it)
   and restart:

   ```bash
   ROMME_PUBLIC_URL=https://romme.example.de:7843
   ```

   ```bash
   docker compose up -d
   docker compose exec server romme-admin show-identity
   ```

   `show-identity` shows the id (`romme.example.de:7843`) and the **fingerprint** of the
   server key. The key is created at the first start and stored in the database (so it is
   part of the backup).
2. Add partner servers – **both** operators do this for each other:

   ```bash
   docker compose exec server romme-admin trust-add romme.partner.de:7843
   docker compose exec server romme-admin trust-list
   docker compose exec server romme-admin trust-remove romme.partner.de:7843
   ```

   `trust-add` fetches the partner's key and shows its fingerprint. **Compare it over
   another channel** (phone, messenger) with what the other operator sees in `show-identity`.
3. Optionally trust every server of the public list [`servers.json`](../servers.json):
   `ROMME_TRUST_PUBLIC_LIST=true`. The server checks the fingerprint of each entry. Servers
   get into the list by pull request on GitHub (name, address, fingerprint, optionally
   language and region).

How it works: your server gives its players a short-lived (5 minutes), signed pass only for
partner servers. The other server checks it with your public key (`/.well-known/romme`).
After the game it sends the result, signed (RFC 9421), to the players' home servers – it
counts for statistics and badges, but **not** for the rankings. Opening tables, searching
and friends stay on your own server. Add the crossplay section of the template to your
privacy policy.

## 10. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Docker does not start in the LXC | enable **keyctl** and **Nesting**, restart the container |
| `server` does not start, log: *ENOENT* | certificate missing in `certs/` or `ROMME_CERT_NAME`/`ROMME_KEY_NAME` wrong |
| log: *EACCES* for the certificate | file permissions: push again with `pve-push-cert.sh` (UID 1000) |
| log: *key values mismatch* | certificate and key do not belong together |
| `/health` reports `degraded` | database not reachable: `docker compose logs db` |
| app: *Server not reachable* | check port forwarding, DNS, the port in the address (`:7843`) |
| `docker compose pull` denied | image not published yet, or repository private (then `docker login ghcr.io` is needed) |
