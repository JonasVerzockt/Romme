#!/bin/sh
# Daily database backup of a Rommé server. Run as root inside the container
# host (e.g. the Proxmox LXC), for example from cron:
#   17 3 * * * /opt/romme/backup.sh >> /var/log/romme-backup.log 2>&1
#
# Settings (optional environment variables):
#   ROMME_DIR               directory with docker-compose.yml   (default /opt/romme)
#   ROMME_BACKUP_DIR        where dumps are written             (default /var/backups/romme)
#   ROMME_BACKUP_KEEP_DAYS  delete dumps older than this        (default 14)
set -eu

ROMME_DIR="${ROMME_DIR:-/opt/romme}"
BACKUP_DIR="${ROMME_BACKUP_DIR:-/var/backups/romme}"
KEEP_DAYS="${ROMME_BACKUP_KEEP_DAYS:-14}"

umask 077
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/romme-$(date +%Y-%m-%d-%H%M).dump"

cd "$ROMME_DIR"
# Custom format (-Fc): compressed, restore with pg_restore.
docker compose exec -T db pg_dump -U romme -d romme -Fc > "$FILE.part"
mv "$FILE.part" "$FILE"

# Remove dumps older than KEEP_DAYS days (only files written by this script).
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'romme-*.dump' -mtime +"$KEEP_DAYS" -exec rm -f {} +

echo "$(date -Is) backup written: $FILE ($(du -h "$FILE" | cut -f1))"
