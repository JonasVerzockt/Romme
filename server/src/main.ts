// SPDX-License-Identifier: AGPL-3.0-only
import type { Server as HttpsServer } from 'node:https';
import { buildApp } from './app';
import { ConfigError, loadConfig } from './config';
import { createDb, migrateToLatest, waitForDb } from './db';
import { deleteExpiredSessions } from './sessions';
import { readTls, watchTls } from './tls';
import { VERSION } from './version';

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    console.error(err instanceof ConfigError ? err.message : err);
    process.exit(2);
  }

  const db = createDb(config.databaseUrl);
  const tls = config.tls ? readTls(config.tls) : null;
  const app = buildApp({ config, db, tls });
  const log = app.log;

  log.info({ version: VERSION }, 'Starting romme-server');
  if (!tls) log.warn('TLS is disabled (ROMME_ALLOW_HTTP=true) – use only for local testing');

  await waitForDb(db);
  const applied = await migrateToLatest(db);
  if (applied.length) log.info({ applied }, 'Database migrations applied');

  await app.listen({ host: config.host, port: config.port });

  let stopWatching = () => {};
  if (config.tls && tls) {
    stopWatching = watchTls(
      config.tls,
      tls,
      (next) => {
        (app.server as HttpsServer).setSecureContext(next);
        log.info('TLS certificate reloaded');
      },
      (err) => log.warn({ err }, 'TLS certificate not (yet) usable, keeping the current one'),
    );
  }

  // Remove expired sessions once per hour.
  const cleanup = setInterval(() => {
    deleteExpiredSessions(db)
      .then((n) => n && log.info({ removed: n }, 'Expired sessions removed'))
      .catch((err) => log.warn({ err }, 'Session cleanup failed'));
  }, 60 * 60 * 1000);
  cleanup.unref();

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'Shutting down');
    clearInterval(cleanup);
    stopWatching();
    await app.close();
    await db.destroy();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
