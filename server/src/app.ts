// SPDX-License-Identifier: AGPL-3.0-only
import { API_PREFIX, API_VERSION, type HealthResponse, type InfoResponse } from '@romme/api';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { accountRoutes, ValidationError } from './accounts';
import type { ServerConfig } from './config';
import { isDbHealthy, type Database } from './db';
import type { TlsCredentials } from './tls';
import { VERSION } from './version';

export interface AppOptions {
  config: Pick<ServerConfig, 'registration' | 'logLevel'> &
    Partial<Pick<ServerConfig, 'trustProxy' | 'privacyUrl'>>;
  db: Kysely<Database>;
  /** TLS credentials; null serves plain HTTP (local testing only). */
  tls: TlsCredentials | null;
  /** Switch off rate limits (tests only). */
  disableRateLimit?: boolean;
}

/** Builds the HTTP(S) server with all routes. Does not start listening. */
export function buildApp({ config, db, tls, disableRateLimit = false }: AppOptions): FastifyInstance {
  const app = Fastify({
    ...(tls ? { https: { cert: tls.cert, key: tls.key } } : {}),
    trustProxy: config.trustProxy ?? false,
    logger: {
      level: config.logLevel,
      // Data minimisation: no IP addresses or ports in the log.
      serializers: {
        req: (req: { method?: string; url?: string }) => ({ method: req.method, url: req.url }),
      },
      // Never write credentials to the log.
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.password',
        'req.body.newPassword',
        'req.body.currentPassword',
        'req.body.recoveryCode',
      ],
    },
    bodyLimit: 64 * 1024,
  }) as unknown as FastifyInstance;

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ValidationError) {
      return reply.code(400).send({ error: 'validation_failed', issues: err.issues });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) return reply.code(429).send({ error: 'rate_limited' });
    if (status >= 400 && status < 500) return reply.code(status).send({ error: 'bad_request' });
    req.log.error({ err }, 'Unhandled error');
    return reply.code(500).send({ error: 'internal_error' });
  });

  // The app (Android WebView at https://localhost, or a browser) calls the API
  // from another origin. Sign-in uses a bearer token in the Authorization
  // header, never cookies, so allowing any origin does not enable CSRF.
  app.register(cors, {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type', 'accept'],
    maxAge: 86400,
  });
  app.register(rateLimit, { global: false });

  app.register(async (scoped) => {
    scoped.get('/health', async (_req, reply) => {
      const ok = await isDbHealthy(db);
      const body: HealthResponse = { status: ok ? 'ok' : 'degraded', database: ok ? 'ok' : 'unavailable' };
      return reply.code(ok ? 200 : 503).send(body);
    });

    scoped.get(`${API_PREFIX}/info`, async () => {
      const body: InfoResponse = {
        name: 'romme-server',
        version: VERSION,
        apiVersion: API_VERSION,
        registration: config.registration,
        privacyUrl: config.privacyUrl ?? null,
      };
      return body;
    });

    await accountRoutes(scoped, {
      db,
      registration: config.registration,
      disableRateLimit,
    });
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));

  return app;
}
