// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Joining a game with one's own account (phase 2.7): the playing device asks
 * for a short code (shown as QR code), the other player's app redeems it.
 * Codes are valid for 5 minutes and once; host and player must be on this server.
 */
import { randomInt } from 'node:crypto';
import { API_PREFIX } from '@romme/api';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';

export const JOIN_CODE_MINUTES = 5;
/** No 0/O/1/I; 6 characters = 32^6 ≈ 1 billion. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateJoinCode(): string {
  return Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** Accepts "k7p-4qx", "K7P4QX", with spaces. */
export function normalizeJoinCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return c.length === 6 && [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}

/** Whether `playerId` joined a game of `hostId` within the time of the game. */
export async function joinedGameOf(
  db: Kysely<Database>,
  hostId: string,
  playerId: string,
  startedAt: Date,
  finishedAt: Date,
): Promise<boolean> {
  const from = new Date(startedAt.getTime() - 60 * 60 * 1000); // joined up to an hour before the start
  const row = await db
    .selectFrom('join_codes')
    .select(['code'])
    .where('host_id', '=', hostId)
    .where('joined_id', '=', playerId)
    .where('joined_at', '>=', from)
    .where('joined_at', '<=', finishedAt)
    .executeTakeFirst();
  return Boolean(row);
}

export async function joinRoutes(
  app: FastifyInstance,
  db: Kysely<Database>,
  authed: RouteShorthandOptions,
  strict: RouteShorthandOptions,
) {
  // Playing device: new code.
  app.post(`${API_PREFIX}/joins`, authed, async (req, reply) => {
    const expiresAt = new Date(Date.now() + JOIN_CODE_MINUTES * 60 * 1000);
    // Old, unused codes of this host are not needed any more.
    await db.deleteFrom('join_codes').where('expires_at', '<', new Date(Date.now() - 24 * 3600 * 1000)).where('joined_id', 'is', null).execute();
    for (let attempt = 0; ; attempt++) {
      const code = generateJoinCode();
      try {
        await db.insertInto('join_codes').values({ code, host_id: req.userId!, expires_at: expiresAt }).execute();
        return reply.code(201).send({ code, expiresAt: expiresAt.toISOString() });
      } catch (err) {
        if ((err as { code?: string }).code !== '23505' || attempt >= 5) throw err;
      }
    }
  });

  // Playing device: has someone joined?
  app.get(`${API_PREFIX}/joins/:code`, authed, async (req, reply) => {
    const code = normalizeJoinCode((req.params as { code: string }).code);
    if (!code) return reply.code(404).send({ error: 'not_found' });
    const row = await db
      .selectFrom('join_codes')
      .leftJoin('users', 'users.id', 'join_codes.joined_id')
      .select(['join_codes.host_id', 'join_codes.expires_at', 'join_codes.joined_id', 'users.display_name'])
      .where('join_codes.code', '=', code)
      .executeTakeFirst();
    if (!row || row.host_id !== req.userId) return reply.code(404).send({ error: 'not_found' });
    if (row.joined_id) return { status: 'joined', accountId: row.joined_id, displayName: row.display_name };
    return { status: new Date(row.expires_at).getTime() < Date.now() ? 'expired' : 'waiting' };
  });

  // The other player's app: join with the code.
  app.post(`${API_PREFIX}/joins/:code/accept`, strict, async (req, reply) => {
    const code = normalizeJoinCode((req.params as { code: string }).code);
    if (!code) return reply.code(404).send({ error: 'join_invalid' });
    const userId = req.userId!;
    const result = await db.transaction().execute(async (trx) => {
      const row = await trx
        .selectFrom('join_codes')
        .select(['host_id', 'expires_at', 'joined_id'])
        .where('code', '=', code)
        .forUpdate()
        .executeTakeFirst();
      if (!row || row.joined_id || new Date(row.expires_at).getTime() < Date.now()) return 'join_invalid';
      if (row.host_id === userId) return 'join_own_game';
      await trx.updateTable('join_codes').set({ joined_id: userId, joined_at: new Date() }).where('code', '=', code).execute();
      const host = await trx.selectFrom('users').select(['display_name']).where('id', '=', row.host_id).executeTakeFirstOrThrow();
      return { hostName: host.display_name };
    });
    if (typeof result === 'string') return reply.code(result === 'join_own_game' ? 409 : 404).send({ error: result });
    return result;
  });
}
