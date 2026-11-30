// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Crossplay endpoints (phase 3.6):
 * - GET  /.well-known/romme            the server's key and protocol (RFC 8615)
 * - GET  /api/v1/crossplay/pass        a short-lived pass for a trusted server (signed in)
 * - GET  /api/v1/servers               the public list (fetched by the server, not the app)
 * - POST /federation/v1/game-result    a finished cross-server game for this server's players
 *                                      (signed by the hosting server, RFC 9421)
 */
import { API_PREFIX } from '@romme/api';
import { play } from '@romme/core';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';
import { Federation, FederationError, FEDERATION_PROTOCOL, isServerId, issuePass, serverIdOf, splitAccount } from './federation';
import { storeGame } from './games';
import { VERSION } from './version';

export async function crossplayRoutes(
  app: FastifyInstance,
  db: Kysely<Database>,
  authed: RouteShorthandOptions,
  federation: () => Promise<Federation | null>,
) {
  app.get('/.well-known/romme', async (_req, reply) => {
    const fed = await federation();
    if (!fed) return reply.code(404).send({ error: 'not_found' });
    reply.header('cache-control', 'public, max-age=3600');
    return {
      software: 'romme-server',
      version: VERSION,
      protocol: FEDERATION_PROTOCOL,
      server: fed.identity.server,
      publicKey: fed.identity.publicKey,
      fingerprint: fed.identity.fingerprint,
    };
  });

  app.get(`${API_PREFIX}/crossplay/pass`, authed, async (req, reply) => {
    const fed = await federation();
    if (!fed) return reply.code(404).send({ error: 'crossplay_off' });
    const server = String((req.query as { server?: unknown }).server ?? '').toLowerCase();
    if (!isServerId(server)) return reply.code(400).send({ error: 'validation_failed' });
    // Passes only for servers this one trusts: protects players from unknown servers.
    if (!(await fed.isTrusted(server))) return reply.code(403).send({ error: 'not_trusted' });
    const user = await db.selectFrom('users').select('display_name').where('id', '=', req.userId!).executeTakeFirstOrThrow();
    return { pass: issuePass(fed.identity, server, req.userId!, user.display_name), url: `https://${server}`, server };
  });

  app.get(`${API_PREFIX}/servers`, async () => {
    const fed = await federation();
    if (!fed) return { self: null, servers: [] };
    const partners = await fed.partners();
    const listed = await fed.publicList();
    return {
      self: fed.identity.server,
      servers: listed.map((e) => ({ ...e, server: serverIdOf(e.url), partner: partners.includes(serverIdOf(e.url)) })),
    };
  });

  // Signed requests need the exact body: keep it as text in this scope.
  await app.register(async (fedScope) => {
    fedScope.addContentTypeParser('application/json', { parseAs: 'string', bodyLimit: 256 * 1024 }, (_req, body, done) => {
      done(null, body);
    });
    fedScope.post('/federation/v1/game-result', async (req, reply) => {
      const fed = await federation();
      if (!fed) return reply.code(404).send({ error: 'not_found' });
      const raw = String(req.body ?? '');
      const url = `https://${fed.identity.server}${req.url}`;
      let host: string;
      try {
        host = await fed.verifyRequest('POST', url, req.headers, raw);
      } catch (e) {
        return reply.code(401).send({ error: e instanceof FederationError ? e.code : 'signature_invalid' });
      }
      let summary: play.GameSummary;
      try {
        summary = (JSON.parse(raw) as { summary: play.GameSummary }).summary;
        if (!summary || !Array.isArray(summary.players) || typeof summary.gameId !== 'string') throw new Error();
      } catch {
        return reply.code(400).send({ error: 'validation_failed' });
      }
      // In the summary, this server's players are "id@<this server>"; the host's own players are plain ids.
      const me = fed.identity.server;
      const mapId = (id: string | null) => {
        if (!id) return id;
        const [sub, server] = splitAccount(id);
        if (server === me) return sub;
        return server ? id : `${id}@${host}`;
      };
      const local: string[] = [];
      for (const p of summary.players) {
        p.accountId = mapId(p.accountId);
        if (p.accountId && !p.accountId.includes('@')) local.push(p.accountId);
      }
      const known = local.length ? (await db.selectFrom('users').select('id').where('id', 'in', local).execute()).map((u) => u.id) : [];
      // Unique per hosting server (the same game id could exist elsewhere).
      summary.gameId = `${host}/${summary.gameId}`;
      if (known.length) await storeGame(db, summary, known, null);
      return reply.code(204).send();
    });
  });
}
