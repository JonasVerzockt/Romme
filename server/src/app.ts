// SPDX-License-Identifier: AGPL-3.0-only
import { API_PREFIX, API_VERSION, APP_VERSION_HEADER, LIVE_PATH, type HealthResponse, type InfoResponse } from '@romme/api';
import { existsSync } from 'node:fs';
import type { Server as HttpsServer } from 'node:https';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { isAppTooOld, MIN_APP_VERSION, MIN_LIVE_APP_VERSION, RECOMMENDED_APP_VERSION, requestAppVersion } from './compat';
import { findOwner } from './owner';
import { Federation, loadIdentity } from './federation';
import { redirectPlainHttp } from './redirect';
import { setupExpert } from './live/expert';
import { liveRoutes } from './live/socket';
import { accountRoutes, ValidationError } from './accounts';
import type { ServerConfig } from './config';
import { isDbHealthy, type Database } from './db';
import type { TlsCredentials } from './tls';
import { VERSION } from './version';

export interface AppOptions {
  config: Pick<ServerConfig, 'registration' | 'logLevel'> &
    Partial<Pick<ServerConfig, 'trustProxy' | 'privacyUrl' | 'webDir' | 'musicDir' | 'hsts' | 'pushContact' | 'publicUrl' | 'trustPublicList' | 'expertWeights' | 'ntfyUrl' | 'ntfyToken'>>;
  db: Kysely<Database>;
  /** TLS credentials; null serves plain HTTP (local testing only). */
  tls: TlsCredentials | null;
  /** Switch off rate limits (tests only). */
  disableRateLimit?: boolean;
  /** Override MIN_APP_VERSION (tests only; in production it is set in compat.ts). */
  minAppVersion?: string;
  /** Tests only: a shorter ping interval for the online socket. */
  livePingIntervalMs?: number;
  /** Tests only: a notifier that collects instead of sending. */
  liveNotifier?: import('./push').Notifier;
  /** Tests only: how this server reaches other servers. */
  federationFetch?: (url: string, init?: RequestInit) => Promise<Response>;
}

/** 180 days, in seconds. */
export const HSTS_MAX_AGE = 180 * 24 * 60 * 60;

/** Builds the HTTP(S) server with all routes. Does not start listening. */
export function buildApp({
  config,
  db,
  tls,
  disableRateLimit = false,
  minAppVersion = MIN_APP_VERSION,
  livePingIntervalMs,
  liveNotifier,
  federationFetch,
}: AppOptions): FastifyInstance {
  // Crossplay (3.6): on when the server knows its public address.
  let fedPromise: Promise<Federation | null> | null = null;
  const federation = () =>
    (fedPromise ??= config.publicUrl
      ? loadIdentity(db, config.publicUrl).then(
          (id) => new Federation(db, id, { trustPublicList: !!config.trustPublicList, ...(federationFetch ? { fetch: federationFetch } : {}) }),
        )
      : Promise.resolve(null));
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

  // Expert bots (online only): the network shipped with the server, an own one, or off.
  const expert = setupExpert(config.expertWeights ?? null);
  app.log.info({ expert: expert.source }, 'Expert level');

  if (tls) {
    // http:// on the HTTPS port → 308 to https:// (same host, port and path).
    redirectPlainHttp(app.server as HttpsServer);
    // Browsers then use HTTPS for this host name by themselves (RFC 6797), 180 days, no subdomains.
    if (config.hsts ?? true) {
      app.addHook('onSend', async (_req, reply) => {
        reply.header('strict-transport-security', `max-age=${HSTS_MAX_AGE}`);
      });
    }
  }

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
    // PUT since 3.1.0 (rankings, blocks, follows, notifications) – the apps (other origin) need it here.
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type', 'accept', APP_VERSION_HEADER],
    maxAge: 86400,
  });
  app.register(rateLimit, { global: false });
  app.register(websocket, { options: { maxPayload: 64 * 1024 } });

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
        // Info must keep working while the database is down.
        owner: await findOwner(db)
          .then((o) => (o ? { displayName: o.displayName } : null))
          .catch(() => null),
        minAppVersion,
        recommendedAppVersion: RECOMMENDED_APP_VERSION,
        botLevels: expert.levels,
        ntfyUrl: config.ntfyUrl ?? null,
      };
      return body;
    });

    // Too old apps may still read /info (to tell the user), nothing else.
    scoped.addHook('onRequest', async (req, reply) => {
      const path = req.url.split('?')[0] ?? '';
      // The online socket checks the app version in its first message (browsers cannot set headers there).
      if (!path.startsWith(`${API_PREFIX}/`) || path === `${API_PREFIX}/info` || path === LIVE_PATH) return;
      if (isAppTooOld(requestAppVersion(req.headers), minAppVersion)) {
        return reply.code(426).send({ error: 'app_outdated', minAppVersion });
      }
    });

    await accountRoutes(scoped, {
      db,
      registration: config.registration,
      disableRateLimit,
      federation,
      ntfyUrl: config.ntfyUrl ?? null,
    });
    await liveRoutes(scoped, {
      db,
      minAppVersion,
      ...(livePingIntervalMs ? { pingIntervalMs: livePingIntervalMs } : {}),
      ...(liveNotifier ? { notifier: liveNotifier } : {}),
      minLiveAppVersion: MIN_LIVE_APP_VERSION,
      pushContact: config.pushContact ?? config.privacyUrl ?? undefined,
      ntfyToken: config.ntfyToken ?? null,
      federation,
      botLevels: expert.levels,
    });
  });

  // Background music for download (3.5.5), if present (Docker image: /app/music).
  if (config.musicDir && existsSync(`${config.musicDir}/manifest.json`)) {
    const musicDir = config.musicDir;
    app.register(async (scope) => {
      await scope.register(fastifyStatic, {
        root: musicDir,
        prefix: '/music/',
        decorateReply: false,
        index: false,
        setHeaders(res, path) {
          res.header('Cache-Control', path.endsWith('.json') ? 'no-cache' : 'public, max-age=604800');
        },
      });
    });
  }

  // The web app (PWA) at /, if the build is present (Docker image: /app/public).
  if (config.webDir && existsSync(`${config.webDir}/index.html`)) {
    const webDir = config.webDir;
    app.register(async (web) => {
      web.addHook('onSend', async (_req, reply, payload) => {
        reply.header('X-Content-Type-Options', 'nosniff');
        reply.header('Referrer-Policy', 'no-referrer');
        reply.header(
          'Content-Security-Policy',
          [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            // Music: built-in track and downloaded tracks played from the device cache (blob:).
            "media-src 'self' blob:",
            // The app may talk to another Rommé server chosen in the settings.
            // wss: for tables on other servers (crossplay, 3.6).
            "connect-src 'self' https: wss: http://localhost:* http://127.0.0.1:*",
            "manifest-src 'self'",
            "worker-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "frame-ancestors 'none'",
          ].join('; '),
        );
        return payload;
      });
      await web.register(fastifyStatic, {
        root: webDir,
        prefix: '/',
        index: ['index.html'],
        setHeaders(res, path) {
          if (/(^|\/)(index\.html|sw\.js|manifest\.webmanifest)$/.test(path)) {
            res.header('Cache-Control', 'no-cache');
          } else if (path.includes('/assets/')) {
            res.header('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.header('Cache-Control', 'public, max-age=3600');
          }
        },
      });
    });
  }

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not_found' }));

  return app;
}
