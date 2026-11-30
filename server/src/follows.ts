// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Following (phase 3.4): only players who follow each other see each other's
 * online status and tables. The other player sees "follows you" and can follow
 * back. Blocking ends following in both directions.
 */
import { API_PREFIX, MAX_FOLLOWS, type FollowsResponse } from '@romme/api';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';

/** Mutual friends of each of these accounts. */
export async function mutualFriends(db: Kysely<Database>, userIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!userIds.length) return out;
  const rows = await db
    .selectFrom('follows as a')
    .innerJoin('follows as b', (j) => j.onRef('a.follower_id', '=', 'b.followed_id').onRef('a.followed_id', '=', 'b.follower_id'))
    .select(['a.follower_id', 'a.followed_id'])
    .where('a.follower_id', 'in', userIds)
    .execute();
  for (const r of rows) out.set(r.follower_id, [...(out.get(r.follower_id) ?? []), r.followed_id]);
  return out;
}

export async function followsOf(db: Kysely<Database>, userId: string): Promise<FollowsResponse> {
  const following = await db
    .selectFrom('follows')
    .innerJoin('users', 'users.id', 'follows.followed_id')
    .select(['follows.followed_id as id', 'users.display_name'])
    .where('follows.follower_id', '=', userId)
    .orderBy('users.display_name')
    .execute();
  const followers = await db
    .selectFrom('follows')
    .innerJoin('users', 'users.id', 'follows.follower_id')
    .select(['follows.follower_id as id', 'users.display_name'])
    .where('follows.followed_id', '=', userId)
    .orderBy('users.display_name')
    .execute();
  const back = new Set(followers.map((f) => f.id));
  const mine = new Set(following.map((f) => f.id));
  return {
    following: following.map((f) => ({ accountId: f.id, displayName: f.display_name, mutual: back.has(f.id) })),
    followers: followers.map((f) => ({ accountId: f.id, displayName: f.display_name, mutual: mine.has(f.id) })),
  };
}

export async function followRoutes(
  app: FastifyInstance,
  db: Kysely<Database>,
  authed: RouteShorthandOptions,
  /** Tells the online socket that friendships changed (live status). */
  changed: () => void = () => {},
) {
  app.get(`${API_PREFIX}/me/follows`, authed, async (req) => followsOf(db, req.userId!));

  app.put(`${API_PREFIX}/me/follows/:accountId`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    const me = req.userId!;
    if (accountId === me) return reply.code(400).send({ error: 'validation_failed' });
    const exists = await db.selectFrom('users').select('id').where('id', '=', accountId).executeTakeFirst();
    if (!exists) return reply.code(404).send({ error: 'not_found' });
    const blocked = await db
      .selectFrom('blocks')
      .select('blocker_id')
      .where((eb) =>
        eb.or([
          eb.and([eb('blocker_id', '=', me), eb('blocked_id', '=', accountId)]),
          eb.and([eb('blocker_id', '=', accountId), eb('blocked_id', '=', me)]),
        ]),
      )
      .executeTakeFirst();
    if (blocked) return reply.code(409).send({ error: 'blocked' });
    const count = await db
      .selectFrom('follows')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('follower_id', '=', me)
      .executeTakeFirstOrThrow();
    if (Number(count.n) >= MAX_FOLLOWS) return reply.code(409).send({ error: 'follow_limit' });
    await db
      .insertInto('follows')
      .values({ follower_id: me, followed_id: accountId })
      .onConflict((oc) => oc.columns(['follower_id', 'followed_id']).doNothing())
      .execute();
    changed();
    return reply.code(204).send();
  });

  app.delete(`${API_PREFIX}/me/follows/:accountId`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    await db.deleteFrom('follows').where('follower_id', '=', req.userId!).where('followed_id', '=', accountId).execute();
    changed();
    return reply.code(204).send();
  });

  app.put(`${API_PREFIX}/me/presence`, authed, async (req, reply) => {
    const hide = (req.body as { hideOnline?: unknown } | null)?.hideOnline;
    if (typeof hide !== 'boolean') return reply.code(400).send({ error: 'validation_failed' });
    await db.updateTable('users').set({ hide_online: hide }).where('id', '=', req.userId!).execute();
    changed();
    return reply.code(204).send();
  });
}
