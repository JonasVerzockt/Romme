#!/bin/sh
# Run on the Proxmox host after the certificate was created or renewed:
# copies certificate and key into the Rommé container with the right owner.
# The server reloads them automatically within 60 seconds.
#
#   pve-push-cert.sh <CTID> <certificate file> <key file>
#
# Inside the container the server runs as UID 1000, so the files are written
# for user/group 1000; the key is readable only by that user.
set -eu

CTID="${1:?usage: pve-push-cert.sh <CTID> <certificate file> <key file>}"
CERT="${2:?certificate file missing}"
KEY="${3:?key file missing}"
TARGET="${ROMME_CERT_TARGET:-/opt/romme/certs}"
NAME="${ROMME_CERT_BASENAME:-romme.jonasverzocktserver.de}"

pct push "$CTID" "$KEY" "$TARGET/$NAME.key" --user 1000 --group 1000 --perms 0600
pct push "$CTID" "$CERT" "$TARGET/$NAME.crt" --user 1000 --group 1000 --perms 0644
echo "Certificate pushed to CT $CTID: $TARGET/$NAME.crt / .key"
