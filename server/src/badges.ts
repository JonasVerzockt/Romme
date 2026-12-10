// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Public badges (nightly): every account decides whether others see its badges (off by default).
 * Others see them in the rankings (number of badges) and in a small profile from the rankings and
 * the friends list. Badges are computed from the stored games, so they are cached for a while.
 */
import { API_PREFIX, type PublicBadgesResponse } from '@romme/api';
import { play } from '@romme/core';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';
import { loadSummaries } from './games';
import { seasonBadgeCounts } from './ranking';

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; badges: play.Badge[] }>();

/** The badges an account has reached (computed at most every 10 minutes). */
export async function reachedBadges(db: Kysely<Database>, userId: string, now = Date.now()): Promise<play.Badge[]> {
  const hit = cache.get(userId);
  if (hit && now - hit.at < CACHE_MS) return hit.badges;
  const all = play.computeBadges(await loadSummaries(db, userId), userId, await seasonBadgeCounts(db, userId));
  const badges = all.filter((b) => b.reached > 0);
  cache.set(userId, { at: now, badges });
  if (cache.size > 5000) cache.delete(cache.keys().next().value!);
  return badges;
}

/** Number of badges of those `ids` that show their badges publicly. */
export async function publicBadgeCounts(db: Kysely<Database>, ids: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const open = await db.selectFrom('users').select('id').where('id', 'in', ids).where('badges_public', '=', true).execute();
  for (const { id } of open) out.set(id, (await reachedBadges(db, id)).reduce((n, b) => n + b.reached, 0));
  return out;
}

export async function badgeRoutes(app: FastifyInstance, db: Kysely<Database>, authed: RouteShorthandOptions) {
  app.put(`${API_PREFIX}/me/badges`, authed, async (req, reply) => {
    const pub = (req.body as { public?: unknown } | null)?.public;
    if (typeof pub !== 'boolean') return reply.code(400).send({ error: 'validation_failed' });
    await db.updateTable('users').set({ badges_public: pub }).where('id', '=', req.userId!).execute();
    return reply.code(204).send();
  });

  app.get(`${API_PREFIX}/users/:accountId/badges`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    const u = await db
      .selectFrom('users')
      .select(['id', 'display_name', 'badges_public'])
      .where('id', '=', accountId)
      .executeTakeFirst();
    // Private and unknown look the same to others.
    if (!u || (!u.badges_public && u.id !== req.userId)) return reply.code(404).send({ error: 'not_found' });
    const body: PublicBadgesResponse = {
      accountId: u.id,
      displayName: u.display_name,
      badges: (await reachedBadges(db, u.id)).map((b) => ({ id: b.id, tiers: b.tiers, value: b.value, reached: b.reached })),
    };
    return body;
  });
}
