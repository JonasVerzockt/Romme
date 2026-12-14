# Rommé-Server auf Proxmox (LXC mit Debian 13)

> English version: [PROXMOX.en.md](PROXMOX.en.md)

Diese Anleitung richtet den Rommé-Server in einem Proxmox-LXC-Container ein: Docker,
PostgreSQL, HTTPS mit eigenem Zertifikat, Backups und Updates.

**Beispielwerte** (anpassen):

| Wert | Beispiel |
|---|---|
| Domain | `romme.jonasverzocktserver.de` |
| Port | `7843` |
| Container-ID (CTID) | `120` |
| Verzeichnis im Container | `/opt/romme` |

Alle Befehle im Container laufen als `root`.

## 1. Container anlegen (Proxmox-Oberfläche)

1. **Create CT** mit einem **Debian 13**-Template, **unprivileged** (Standard).
2. Vorschlag: 2 Kerne, 2 GB RAM, 16 GB Speicher, feste IP-Adresse.
3. Nach dem Anlegen: **Container → Options → Features** → **keyctl** und **Nesting**
   aktivieren, dann den Container neu starten. Ohne diese Optionen läuft Docker im
   LXC nicht ([Proxmox-Wiki](https://pve.proxmox.com/wiki/Linux_Container)).

## 2. Docker installieren (im Container)

Nach der offiziellen Anleitung ([Docker Docs](https://docs.docker.com/engine/install/debian/)):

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

## 3. Dateien holen und einrichten (im Container)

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

In `.env` mindestens setzen:

```ini
POSTGRES_PASSWORD=<langes Passwort, nur Buchstaben und Ziffern>
ROMME_PORT=7843
ROMME_CERT_DIR=./certs
ROMME_CERT_NAME=romme.jonasverzocktserver.de.crt
ROMME_KEY_NAME=romme.jonasverzocktserver.de.key
ROMME_VERSION=latest
ROMME_PRIVACY_URL=https://…/datenschutz      # siehe PRIVACY-TEMPLATE.de.md
```

`ROMME_VERSION=latest` holt das neueste Release – solange es noch keines auf `main`
gibt, die neueste Beta. Alternativ `beta` oder eine feste Version wie `1.2.1`.

## 4. Zertifikat vom Proxmox-Host in den Container schieben

Auf dem **Proxmox-Host** das Skript [`pve-push-cert.sh`](pve-push-cert.sh) ablegen
(z. B. unter `/usr/local/bin/`) und nach jeder Erneuerung aufrufen – am besten als
Hook deines ACME-Werkzeugs:

```bash
pve-push-cert.sh 120 /pfad/zu/fullchain.pem /pfad/zu/privkey.pem
```

Das Skript nutzt `pct push` mit `--user 1000 --group 1000` und `--perms 0600` für den
Schlüssel ([pct-Doku](https://pve.proxmox.com/pve-docs/pct.1.html)): Der Server läuft im
Docker-Container als UID 1000 und muss die Dateien lesen können. Er lädt erneuerte
Zertifikate innerhalb von 60 Sekunden selbst neu – kein Neustart nötig.

## 5. Starten und prüfen (im Container)

```bash
cd /opt/romme
docker compose pull
docker compose up -d
docker compose ps                    # beide Dienste "healthy"
docker compose logs -f server        # Strg+C zum Beenden
curl https://romme.jonasverzocktserver.de:7843/health
```

Erwartet: `{"status":"ok","database":"ok"}`. Wer `http://` statt `https://` eintippt, wird automatisch auf `https://` umgeleitet (gleicher Port). Danach in der App:
**Einstellungen → Verbindung testen**.

## 6. Netzwerk

- **DNS:** `romme.jonasverzocktserver.de` zeigt auf deine öffentliche IP.
- **Router/Firewall:** Port **7843/TCP** an die IP des Containers weiterleiten.
- **Benachrichtigungen (ab 3.3.0):** Der Server schickt sie per HTTPS (ausgehend) an die Push-Dienste der Browser bzw. an die UnifiedPush-Server der Spieler (z. B. ntfy.sh). Ausgehendes HTTPS muss also erlaubt sein – eingehend ist nichts zusätzlich nötig.

### IPv6

1. **Proxmox:** Container → **Network → net0 → Edit** → IPv6 „Static“, Adresse mit Präfix
   (z. B. `2a01:db8::248/64`) und IPv6-Gateway eintragen, Container neu starten
   (`ip6=`/`gw6=` in der [pct-Doku](https://pve.proxmox.com/pve-docs/pct.1.html)).
   Die Netzwerkeinstellungen des Containers verwaltet Proxmox – nicht von Hand in
   `/etc/network/interfaces` eintragen.
   **Wichtig:** IPv4 dann ebenfalls **statisch** setzen (nicht „DHCP“). Mit IPv4 per
   DHCP und IPv6 statisch fasst ifupdown2 (Debian 13) beide Einträge zusammen,
   behandelt die Schnittstelle als DHCP und setzt die IPv6-Adresse nicht –
   im Log steht dann `dhclient -6 … failed`
   ([Quellcode ifupdown2, address.py/dhcp.py](https://sources.debian.org/src/ifupdown2/3.0.0-1.3/ifupdown2/addons/)).
2. Prüfen: `ip -6 addr show eth0`, `ping -6 -c 3 one.one.one.one`.
3. **Docker:** nichts zu tun. Ohne Host-IP im Port-Eintrag nimmt Docker auch
   Verbindungen auf `[::]:7843` an und leitet sie an den (IPv4-)Container weiter
   ([Docker-Doku](https://docs.docker.com/engine/network/port-publishing/)).
   Prüfen: `ss -ltnp | grep 7843` zeigt auch `[::]:7843`.
4. **DNS:** AAAA-Eintrag für die Domain auf die IPv6-Adresse.
5. **Firewall:** Bei IPv6 gibt es keine Portweiterleitung – eingehendes TCP 7843 zur
   IPv6-Adresse in Router/Provider- und ggf. Proxmox-Firewall freigeben.
6. Test von außen: `curl -6 https://romme.jonasverzocktserver.de:7843/health`

In den Apps und im Browser ist nichts einzustellen: Sobald es den AAAA-Eintrag gibt,
nehmen sie von selbst IPv6, wenn es funktioniert, sonst IPv4 („Happy Eyeballs“,
[RFC 8305](https://www.rfc-editor.org/rfc/rfc8305)).

### Benachrichtigungen und eigener ntfy-Server (optional, ab 3.3.0)

- **Kontakt für die Push-Dienste:** In `.env` `ROMME_PUSH_CONTACT=mailto:deine@adresse`
  (oder ein `https://`-Link) setzen. Browser-Push-Dienste verlangen eine Kontaktangabe
  ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)). Leer: deine `ROMME_PRIVACY_URL`,
  sonst die Projektseite.
- **Android-App:** Benachrichtigungen kommen über **UnifiedPush**, ohne Google. Die
  Spieler brauchen dafür eine Verteiler-App wie **ntfy**; ohne eigene Einstellung nutzt
  sie den öffentlichen Server ntfy.sh – dafür musst du nichts tun.
- **Eigener ntfy-Server** (dann laufen auch die Benachrichtigungen über deinen Server):
  ntfy ([Doku](https://docs.ntfy.sh/), Apache-2.0) steht als optionaler Dienst in der
  `docker-compose.yml` und nutzt dasselbe Zertifikat auf einem zweiten Port.
  1. In `.env`: `NTFY_BASE_URL=https://romme.jonasverzocktserver.de:7844`
     (optional `NTFY_PORT=7844`).
  2. Starten: `docker compose --profile ntfy up -d`
  3. Router/Firewall: Port **7844/TCP** wie 7843 freigeben (IPv4-Weiterleitung, IPv6).
  4. Prüfen: `curl https://romme.jonasverzocktserver.de:7844/v1/health` (Health-Check-Adresse aus der ntfy-Doku).
  5. Auf dem Handy in der ntfy-App deinen Server als eigenen Server eintragen – laut
     [ntfy-Doku](https://docs.ntfy.sh/subscribe/phone/) kann man für UnifiedPush den eigenen
     Server wählen.
  6. **Web-Version und iPhone (ab 4.5.2):** In `.env` zusätzlich
     `ROMME_NTFY_URL=https://romme.jonasverzocktserver.de:7844` (dieselbe Adresse wie
     `NTFY_BASE_URL`) und `NTFY_UPSTREAM_BASE_URL=https://ntfy.sh` setzen, dann
     `docker compose --profile ntfy up -d`. Spieler können in der Web-Version unter
     Benachrichtigungen „Über die ntfy-App“ einschalten und das angezeigte Thema in der
     ntfy-App abonnieren. Ohne `NTFY_UPSTREAM_BASE_URL` kommen Nachrichten auf dem iPhone laut
     [ntfy-Doku](https://docs.ntfy.sh/config/#ios-instant-notifications) nur verzögert an, teils
     erst nach Stunden. Dein ntfy-Server schickt ntfy.sh dabei nur die Nachrichten-ID und eine
     Prüfsumme des Themas, nicht den Text. Die Texte selbst sind nicht Ende-zu-Ende
     verschlüsselt: Dein ntfy-Server sieht sie.
  Updates: `docker compose --profile ntfy pull && docker compose --profile ntfy up -d`.
  Ein erneuertes Zertifikat übernimmt ntfy von selbst: Der Dienst prüft die Zertifikatsdatei
  alle 5 Sekunden und startet ntfy bei einer Änderung im Container kurz neu (ntfy selbst liest
  das Zertifikat nur beim Start).

## 7. Updates (bewusst, nicht automatisch)

```bash
/opt/romme/update.sh
```

Das Skript (`deploy/update.sh`) erledigt alles der Reihe nach und bricht beim ersten Fehler ab:

1. Datenbank sichern (`backup.sh`).
2. Die zu `ROMME_VERSION` passende `docker-compose.yml` holen – `beta` → Branch `beta`,
   `latest` → Branch `main`, feste Version wie `3.4.0` → Tag `v3.4.0`; die alte bleibt als
   `docker-compose.yml.alt`.
3. Konfiguration prüfen; passt sie nicht zu deiner `.env`, wird die alte Datei zurückgelegt.
4. Neue Images holen und starten – mit ntfy, wenn `NTFY_BASE_URL` gesetzt ist.
5. Bis zu 60 Sekunden warten, bis Server (und ntfy) antworten; Migrationen laufen beim Start automatisch.
6. Status und Logs zeigen, am Ende „Done“ oder „WARNING“.

Ohne Skript, von Hand: `./backup.sh`, dann `docker compose --profile ntfy pull` und
`docker compose --profile ntfy up -d` (ohne ntfy jeweils ohne `--profile ntfy`).

Neue Versionen und Änderungen: GitHub-Releases des Projekts.

## 8. Backups

- Der **ganze Container** wird über dein Proxmox-Backup (vzdump/PBS) gesichert.
- Zusätzlich **täglicher Datenbank-Dump** – sicher auch dann konsistent, wenn das
  Container-Backup mitten in einem Schreibvorgang läuft:

```bash
crontab -e
# Zeile einfügen: täglich 03:17 Uhr, Dumps 14 Tage aufbewahren
17 3 * * * /opt/romme/backup.sh >> /var/log/romme-backup.log 2>&1
```

Die Dumps liegen in `/var/backups/romme/` (nur für root lesbar). Sie enthalten
Kontodaten – sicher aufbewahren.

### Wiederherstellen

```bash
cd /opt/romme
docker compose stop server
docker compose exec -T db pg_restore -U romme -d romme --clean --if-exists < /var/backups/romme/romme-JJJJ-MM-TT-HHMM.dump
docker compose start server
curl https://romme.jonasverzocktserver.de:7843/health
```

## 9. Verwaltung

```bash
cd /opt/romme
docker compose exec server romme-admin help
docker compose exec server romme-admin reset-password bako-tiru-57
```

### Dein Konto als Betreiber kennzeichnen

Registriere dich zuerst in der App und notiere deine Konto-ID. Dann im Container:

```bash
docker compose exec server romme-admin set-owner bako-tiru-57
```

- Dein Konto zeigt danach in der App das Abzeichen **„✓ Betreiber“**. Die Server-Info
  (Einstellungen → Verbindung testen) nennt dich als Betreiber.
- Dein Anzeigename ist dann für dich reserviert: Niemand kann ihn oder eine ähnlich
  aussehende Schreibweise (z. B. `J0nas`, `JONAS`) verwenden. Namen wie „Betreiber“ oder
  mit ✓ sind für alle gesperrt.
- Die Kennzeichnung geht **nur** über diesen Befehl, nicht über die App oder die API.
  Wer sie setzen will, braucht Root-Zugriff auf den Container.
- Es gibt höchstens einen Betreiber. Wechseln: `set-owner <id> --replace`, anzeigen:
  `show-owner`, entfernen: `remove-owner`.
- Haben andere Konten den Namen schon vorher benutzt, listet der Befehl sie auf; sie
  behalten ihn, bis sie ihn ändern. Das Abzeichen unterscheidet dich trotzdem.

### Crossplay: mit anderen Rommé-Servern spielen (optional, ab 3.5.0)

Spieler deines Servers können sich mit ihrem eigenen Konto an Tische **anderer**
Rommé-Server setzen – und umgekehrt. Das geht nur zwischen Servern, die sich gegenseitig
vertrauen. Ohne `ROMME_PUBLIC_URL` ist Crossplay aus.

1. In `/opt/romme/.env` die öffentliche Adresse deines Servers eintragen (genau so, wie
   die Apps ihn erreichen) und neu starten:

   ```bash
   ROMME_PUBLIC_URL=https://romme.example.de:7843
   ```

   ```bash
   docker compose up -d
   docker compose exec server romme-admin show-identity
   ```

   `show-identity` zeigt die Kennung (`romme.example.de:7843`) und den **Fingerabdruck**
   des Server-Schlüssels. Der Schlüssel wird beim ersten Start erzeugt und in der Datenbank
   gespeichert (also im Backup enthalten).
2. Partnerserver eintragen – **beide** Betreiber machen das für den jeweils anderen:

   ```bash
   docker compose exec server romme-admin trust-add romme.partner.de:7843
   docker compose exec server romme-admin trust-list
   docker compose exec server romme-admin trust-remove romme.partner.de:7843
   ```

   `trust-add` ruft den Schlüssel des Partners ab und zeigt dessen Fingerabdruck.
   **Vergleiche ihn auf einem anderen Weg** (Telefon, Messenger) mit dem, was der andere
   Betreiber bei `show-identity` sieht.
3. Optional allen Servern der öffentlichen Liste
   [`servers.json`](../servers.json) vertrauen: `ROMME_TRUST_PUBLIC_LIST=true`. Der Server
   prüft dabei den Fingerabdruck jedes Eintrags. In die Liste kommt man per Pull-Request
   auf GitHub (Name, Adresse, Fingerabdruck, optional Sprache und Region).

So funktioniert es: Dein Server stellt seinen Spielern einen kurzlebigen (5 Minuten),
signierten Ausweis nur für Partnerserver aus. Der andere Server prüft ihn mit deinem
öffentlichen Schlüssel (`/.well-known/romme`). Nach der Partie schickt er das Ergebnis
signiert (RFC 9421) an die Heimserver der Spieler – es zählt für Statistik und Abzeichen,
aber **nicht** für die Ranglisten. Tische eröffnen, suchen und Freunde bleiben auf dem
eigenen Server. Ergänze die Datenschutzerklärung um den Crossplay-Abschnitt der Vorlage.

## 10. Fehlersuche

| Symptom | Ursache / Lösung |
|---|---|
| Docker startet nicht im LXC | **keyctl** und **Nesting** aktivieren, Container neu starten |
| `server` startet nicht, Log: *ENOENT* | Zertifikat fehlt in `certs/` oder `ROMME_CERT_NAME`/`ROMME_KEY_NAME` stimmen nicht |
| Log: *EACCES* beim Zertifikat | Dateirechte: mit `pve-push-cert.sh` erneut schieben (UID 1000) |
| Log: *key values mismatch* | Zertifikat und Schlüssel passen nicht zusammen |
| `/health` meldet `degraded` | Datenbank nicht erreichbar: `docker compose logs db` |
| App: *Server nicht erreichbar* | Portweiterleitung, DNS, Port in der Adresse (`:7843`) prüfen |
| `docker compose pull` verweigert | Image noch nicht veröffentlicht oder Repo privat (dann `docker login ghcr.io` nötig) |
