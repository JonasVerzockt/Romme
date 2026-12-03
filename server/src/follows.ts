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
import { federationPost } from './crossplay';
import { splitAccount, type Federation } from './federation';

/** "account-id@server" of a player on another server (crossplay stage 2, 3.6.0). */
export const REMOTE_ACCOUNT = /^[a-z0-9-]{3,40}@[a-z0-9.-]{1,253}(:[0-9]{1,5})?$/;
/** Followers from other servers per account, at most (protects against floods by a partner). */
const MAX_REMOTE_FOLLOWERS = 1000;

/** Mutual friends on other servers: remote id and the name their server told. */
export async function remoteMutuals(db: Kysely<Database>, userIds: string[]): Promise<Map<string, { remoteId: string; displayName: string }[]>> {
  const out = new Map<string, { remoteId: string; displayName: string }[]>();
  if (!userIds.length) return out;
  const rows = await db
    .selectFrom('remote_follows as a')
    .innerJoin('remote_follows as b', (j) => j.onRef('a.user_id', '=', 'b.user_id').onRef('a.remote_id', '=', 'b.remote_id'))
    .select(['a.user_id', 'a.remote_id', 'a.display_name'])
    .where('a.outgoing', '=', true)
    .where('b.outgoing', '=', false)
    .where('a.user_id', 'in', userIds)
    .execute();
  for (const r of rows) out.set(r.user_id, [...(out.get(r.user_id) ?? []), { remoteId: r.remote_id, displayName: r.display_name }]);
  return out;
}

/** Whether a local account and a remote one follow each other. */
export async function isRemoteMutual(db: Kysely<Database>, userId: string, remoteId: string): Promise<boolean> {
  const rows = await db.selectFrom('remote_follows').select('outgoing').where('user_id', '=', userId).where('remote_id', '=', remoteId).execute();
  return rows.some((r) => r.outgoing) && rows.some((r) => !r.outgoing);
}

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
  // Players of other servers (3.6.0): one row per direction.
  const remote = await db.selectFrom('remote_follows').select(['remote_id as id', 'display_name', 'outgoing']).where('user_id', '=', userId).execute();
  for (const r of remote) (r.outgoing ? following : followers).push({ id: r.id, display_name: r.display_name });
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
  federation: () => Promise<Federation | null> = async () => null,
) {
  /** Total of followed accounts, here and on other servers (one shared limit). */
  const followCount = async (me: string) => {
    const [a, b] = await Promise.all([
      db.selectFrom('follows').select((eb) => eb.fn.countAll<string>().as('n')).where('follower_id', '=', me).executeTakeFirstOrThrow(),
      db
        .selectFrom('remote_follows')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('user_id', '=', me)
        .where('outgoing', '=', true)
        .executeTakeFirstOrThrow(),
    ]);
    return Number(a.n) + Number(b.n);
  };

  /** Following a player of a partner server: their home server records it and answers with the name. */
  async function followRemote(me: string, remoteId: string, on: boolean): Promise<{ code: number; error?: string }> {
    const [sub, server] = splitAccount(remoteId);
    const fed = await federation();
    if (!fed || !server || !sub) return { code: 404, error: 'crossplay_off' };
    if (!on) {
      await db.deleteFrom('remote_follows').where('user_id', '=', me).where('remote_id', '=', remoteId).where('outgoing', '=', true).execute();
      await fed.call(server, '/federation/v1/follow', { follower: me, followed: sub, on: false }).catch(() => null);
      return { code: 204 };
    }
    if (!(await fed.crossPartners()).includes(server)) return { code: 403, error: 'not_trusted' };
    const blocked = await db.selectFrom('remote_blocks').select('blocked').where('blocker_id', '=', me).where('blocked', '=', remoteId).executeTakeFirst();
    if (blocked) return { code: 409, error: 'blocked' };
    if ((await followCount(me)) >= MAX_FOLLOWS) return { code: 409, error: 'follow_limit' };
    const user = await db.selectFrom('users').select('display_name').where('id', '=', me).executeTakeFirstOrThrow();
    let answer: { displayName?: string; error?: string } | null;
    try {
      answer = await fed.call<{ displayName?: string; error?: string }>(server, '/federation/v1/follow', {
        follower: me,
        name: user.display_name,
        followed: sub,
        on: true,
      });
    } catch {
      return { code: 502, error: 'server_unreachable' };
    }
    if (!answer?.displayName) return { code: answer?.error === 'blocked' ? 409 : 404, error: answer?.error === 'blocked' ? 'blocked' : 'not_found' };
    await db
      .insertInto('remote_follows')
      .values({ user_id: me, remote_id: remoteId, outgoing: true, display_name: answer.displayName.slice(0, 40) })
      .onConflict((oc) => oc.columns(['user_id', 'remote_id', 'outgoing']).doUpdateSet({ display_name: answer.displayName!.slice(0, 40) }))
      .execute();
    return { code: 204 };
  }

  // A player of a partner server follows (or stops following) one of ours – told by their home server.
  await federationPost(app, federation, '/federation/v1/follow', async (host, body) => {
    const follower = typeof body.follower === 'string' ? body.follower : '';
    const followed = typeof body.followed === 'string' ? body.followed : '';
    if (!/^[a-z0-9-]{3,40}$/.test(follower) || !followed) return { error: 'not_found' };
    const remoteId = `${follower}@${host}`;
    if (body.on === false) {
      await db.deleteFrom('remote_follows').where('user_id', '=', followed).where('remote_id', '=', remoteId).where('outgoing', '=', false).execute();
      changed();
      return null;
    }
    const user = await db.selectFrom('users').select(['id', 'display_name']).where('id', '=', followed).executeTakeFirst();
    if (!user) return { error: 'not_found' };
    const blocked = await db.selectFrom('remote_blocks').select('blocked').where('blocker_id', '=', followed).where('blocked', '=', remoteId).executeTakeFirst();
    if (blocked) return { error: 'blocked' };
    const count = await db
      .selectFrom('remote_follows')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('user_id', '=', followed)
      .where('outgoing', '=', false)
      .executeTakeFirstOrThrow();
    if (Number(count.n) >= MAX_REMOTE_FOLLOWERS) return { error: 'follow_limit' };
    const name = (typeof body.name === 'string' ? body.name : follower).slice(0, 40);
    await db
      .insertInto('remote_follows')
      .values({ user_id: followed, remote_id: remoteId, outgoing: false, display_name: name })
      .onConflict((oc) => oc.columns(['user_id', 'remote_id', 'outgoing']).doUpdateSet({ display_name: name }))
      .execute();
    changed();
    return { displayName: user.display_name };
  });

  app.get(`${API_PREFIX}/me/follows`, authed, async (req) => followsOf(db, req.userId!));

  app.put(`${API_PREFIX}/me/follows/:accountId`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    const me = req.userId!;
    if (accountId === me) return reply.code(400).send({ error: 'validation_failed' });
    if (accountId.includes('@')) {
      // A player of a partner server (crossplay stage 2, 3.6.0).
      if (!REMOTE_ACCOUNT.test(accountId)) return reply.code(400).send({ error: 'validation_failed' });
      const r = await followRemote(me, accountId, true);
      if (r.error) return reply.code(r.code).send({ error: r.error });
      changed();
      return reply.code(204).send();
    }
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
    if ((await followCount(me)) >= MAX_FOLLOWS) return reply.code(409).send({ error: 'follow_limit' });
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
    if (accountId.includes('@')) await followRemote(req.userId!, accountId, false);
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
