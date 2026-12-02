# Rommé server image. Build from the repository root:
#   docker build -f server/Dockerfile -t romme-server .
# License: AGPL-3.0-only (server), see server/LICENSE.

FROM node:24-trixie-slim AS build
WORKDIR /src
COPY . .
RUN npm ci --no-audit --no-fund \
 && npm run build -w @romme/server \
 && npm run build -w @romme/web \
 && node scripts/third-party-notices.mjs @romme/server server/dist/THIRD-PARTY-NOTICES.txt

FROM node:24-trixie-slim
ARG ROMME_VERSION=dev
LABEL org.opencontainers.image.title="romme-server" \
      org.opencontainers.image.description="Rommé server: accounts, statistics, later multiplayer" \
      org.opencontainers.image.source="https://github.com/JonasVerzockt/Romme" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.version="${ROMME_VERSION}"
ENV NODE_ENV=production \
    ROMME_LISTEN_PORT=7843 \
    ROMME_WEB_DIR=/app/public
WORKDIR /app
# The bundle contains all dependencies; no node_modules needed at runtime.
COPY --from=build /src/server/dist ./dist
# The web app (PWA), served at / by the server.
COPY --from=build /src/apps/web/dist ./public
COPY server/LICENSE ./LICENSE
# Background music for download (3.5.5, CC BY 4.0, see music/ATTRIBUTION.md).
COPY server/music ./music
ENV ROMME_MUSIC_DIR=/app/music
# Operator command: docker compose exec server romme-admin help
RUN printf '#!/bin/sh\nexec node /app/dist/admin.js "$@"\n' > /usr/local/bin/romme-admin \
 && chmod 755 /usr/local/bin/romme-admin
USER node
EXPOSE 7843
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "dist/healthcheck.js"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
