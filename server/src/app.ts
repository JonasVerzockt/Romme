// SPDX-License-Identifier: AGPL-3.0-only
import { API_PREFIX, API_VERSION, type HealthResponse, type InfoResponse } from '@romme/api';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { ServerConfig } from './config';
import { isDbHealthy, type Database } from './db';
import type { TlsCredentials } from './tls';
import { VERSION } from './version';

export interface AppOptions {
  config: Pick<ServerConfig, 'registration' | 'logLevel'>;
  db: Kysely<Database>;
  /** TLS credentials; null serves plain HTTP (local testing only). */
  tls: TlsCredentials | null;
}

/** Builds the HTTP(S) server with all routes. Does not start listening. */
export function buildApp({ config, db, tls }: AppOptions): FastifyInstance {
  const app = Fastify({
    ...(tls ? { https: { cert: tls.cert, key: tls.key } } : {}),
    logger: {
      level: config.logLevel,
      // Never write credentials to the log.
      redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password'],
    },
    bodyLimit: 64 * 1024,
  }) as unknown as FastifyInstance;

  app.get('/health', async (_req, reply) => {
    const ok = await isDbHealthy(db);
    const body: HealthResponse = { status: ok ? 'ok' : 'degraded', database: ok ? 'ok' : 'unavailable' };
    return reply.code(ok ? 200 : 503).send(body);
  });

  app.get(`${API_PREFIX}/info`, async () => {
    const body: InfoResponse = {
      name: 'romme-server',
      version: VERSION,
      apiVersion: API_VERSION,
      registration: config.registration,
    };
    return body;
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));

  return app;
}
