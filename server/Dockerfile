# Rommé server image. Build from the repository root:
#   docker build -f server/Dockerfile -t romme-server .
# License: AGPL-3.0-only (server), see server/LICENSE.

FROM node:24-trixie-slim AS build
WORKDIR /src
COPY . .
RUN npm ci --no-audit --no-fund \
 && npm run build -w @romme/server \
 && node scripts/third-party-notices.mjs @romme/server server/dist/THIRD-PARTY-NOTICES.txt

FROM node:24-trixie-slim
ENV NODE_ENV=production \
    ROMME_LISTEN_PORT=7843
WORKDIR /app
# The bundle contains all dependencies; no node_modules needed at runtime.
COPY --from=build /src/server/dist ./dist
COPY server/LICENSE ./LICENSE
# Operator command: docker compose exec server romme-admin help
RUN printf '#!/bin/sh\nexec node /app/dist/admin.js "$@"\n' > /usr/local/bin/romme-admin \
 && chmod 755 /usr/local/bin/romme-admin
USER node
EXPOSE 7843
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "dist/healthcheck.js"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
