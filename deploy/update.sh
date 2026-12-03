#!/bin/sh
# Updates a Rommé server: backup, matching docker-compose.yml, check, pull, start, health check.
# Run as root on the container host (e.g. the Proxmox LXC):  /opt/romme/update.sh
#
# The compose file comes from the place that fits ROMME_VERSION in .env:
#   beta          -> branch beta
#   latest / ""   -> branch main (stable releases)
#   3.4.0 (exact) -> tag v3.4.0
# ntfy (optional) is included when NTFY_BASE_URL is set in .env.
#
# Settings (optional environment variables):
#   ROMME_DIR   directory with docker-compose.yml and .env   (default /opt/romme)
set -eu

ROMME_DIR="${ROMME_DIR:-/opt/romme}"
REPO_RAW="https://raw.githubusercontent.com/JonasVerzockt/Romme"
cd "$ROMME_DIR"

# A value from .env (last assignment wins, quotes removed); empty if missing.
env_value() {
  sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" .env 2>/dev/null | tail -n 1 | tr -d '"'"'" | tr -d '\r'
}

VERSION="$(env_value ROMME_VERSION)"
case "$VERSION" in
  beta) REF=beta ;;
  "" | latest) REF=main ;;
  *[!0-9.]* )
    echo "ROMME_VERSION=$VERSION is neither beta, latest nor a version such as 3.4.0" >&2
    exit 1
    ;;
  *) REF="v$VERSION" ;;
esac

PORT="$(env_value ROMME_PORT)"; PORT="${PORT:-7843}"
NTFY_URL="$(env_value NTFY_BASE_URL)"
NTFY_PORT="$(env_value NTFY_PORT)"; NTFY_PORT="${NTFY_PORT:-7844}"
if [ -n "$NTFY_URL" ]; then
  set -- --profile ntfy
else
  set --
fi

echo "== 1. Back up the database"
./backup.sh

echo "== 2. docker-compose.yml from $REF (the old one stays as docker-compose.yml.alt)"
cp docker-compose.yml docker-compose.yml.alt
if ! curl -fsSL -o docker-compose.yml.neu "$REPO_RAW/$REF/deploy/docker-compose.yml"; then
  echo "Download failed – nothing changed" >&2
  rm -f docker-compose.yml.neu
  exit 1
fi
mv docker-compose.yml.neu docker-compose.yml

echo "== 3. Check the configuration"
if ! docker compose "$@" config -q; then
  echo "The new configuration does not work with your .env – the old compose file is back" >&2
  mv docker-compose.yml.alt docker-compose.yml
  exit 1
fi

echo "== 4. Pull new images and start${NTFY_URL:+ (with ntfy)}"
docker compose "$@" pull
docker compose "$@" up -d

echo "== 5. Wait until everything answers (at most 60 s)"
ok=no
i=0
while [ "$i" -lt 30 ]; do
  if curl -fsk "https://127.0.0.1:$PORT/health" >/dev/null 2>&1; then
    if [ -z "$NTFY_URL" ] || curl -fsk "https://127.0.0.1:$NTFY_PORT/v1/health" >/dev/null 2>&1; then
      ok=yes
      break
    fi
  fi
  i=$((i + 1))
  sleep 2
done

echo "== 6. Status"
docker compose "$@" ps
docker compose "$@" logs --tail 30 server
if [ -n "$NTFY_URL" ]; then docker compose "$@" logs --tail 5 ntfy; fi

if [ "$ok" = yes ]; then
  echo "== Done: everything answers (server${NTFY_URL:+ and ntfy})."
else
  echo "== WARNING: no answer after 60 s – check the logs above." >&2
  exit 1
fi
