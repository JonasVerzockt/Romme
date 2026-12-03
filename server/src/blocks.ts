// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Blocking (phase 3.3): whoever blocks someone never sits at the same public
 * table with them. Stored per account, part of the data export, deleted with
 * the account (ON DELETE CASCADE on both sides).
 */
import { API_PREFIX } from '@romme/api';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';
import { splitAccount, type Federation } from './federation';

/** At most this many blocked accounts per account. */
export const MAX_BLOCKS = 500;

/** Block pairs among these accounts, as "blocker|blocked". */
export async function blockedAmong(db: Kysely<Database>, userIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds)];
  if (ids.length < 2) return new Set();
  const rows = await db
    .selectFrom('blocks')
    .select(['blocker_id', 'blocked_id'])
    .where('blocker_id', 'in', ids)
    .where('blocked_id', 'in', ids)
    .execute();
  // Players of other servers ("id@server", crossplay 3.6).
  const local = ids.filter((i) => !i.includes('@'));
  const remote = ids.filter((i) => i.includes('@'));
  const remoteRows =
    local.length && remote.length
      ? await db.selectFrom('remote_blocks').select(['blocker_id', 'blocked']).where('blocker_id', 'in', local).where('blocked', 'in', remote).execute()
      : [];
  return new Set([...rows.map((r) => `${r.blocker_id}|${r.blocked_id}`), ...remoteRows.map((r) => `${r.blocker_id}|${r.blocked}`)]);
}

export async function blocksOf(db: Kysely<Database>, userId: string) {
  const rows = await db
    .selectFrom('blocks')
    .innerJoin('users', 'users.id', 'blocks.blocked_id')
    .select(['blocks.blocked_id', 'users.display_name', 'blocks.created_at'])
    .where('blocks.blocker_id', '=', userId)
    .orderBy('blocks.created_at')
    .execute();
  const remote = await db
    .selectFrom('remote_blocks')
    .select(['blocked', 'created_at'])
    .where('blocker_id', '=', userId)
    .orderBy('created_at')
    .execute();
  return [
    ...rows.map((r) => ({ accountId: r.blocked_id, displayName: r.display_name, since: new Date(r.created_at).toISOString() })),
    // Players of other servers: the full id is all this server knows of them.
    ...remote.map((r) => ({ accountId: r.blocked, displayName: r.blocked, since: new Date(r.created_at).toISOString() })),
  ];
}

export async function blockRoutes(
  app: FastifyInstance,
  db: Kysely<Database>,
  authed: RouteShorthandOptions,
  federation: () => Promise<Federation | null> = async () => null,
  /** Friendships changed (live status). */
  changed: () => void = () => {},
) {
  app.get(`${API_PREFIX}/me/blocks`, authed, async (req) => blocksOf(db, req.userId!));

  app.put(`${API_PREFIX}/me/blocks/:accountId`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    if (accountId === req.userId) return reply.code(400).send({ error: 'validation_failed' });
    if (accountId.includes('@')) {
      // A player of another server (crossplay, 3.6).
      if (!/^[a-z0-9-]{3,40}@[a-z0-9.-]{1,253}(:[0-9]{1,5})?$/.test(accountId)) return reply.code(400).send({ error: 'validation_failed' });
      await db
        .insertInto('remote_blocks')
        .values({ blocker_id: req.userId!, blocked: accountId })
        .onConflict((oc) => oc.columns(['blocker_id', 'blocked']).doNothing())
        .execute();
      // Blocking ends following in both directions (3.6.0); their home server is told.
      const ended = await db.deleteFrom('remote_follows').where('user_id', '=', req.userId!).where('remote_id', '=', accountId).executeTakeFirst();
      if (Number(ended.numDeletedRows) > 0) {
        const [sub, server] = splitAccount(accountId);
        const fed = await federation();
        if (fed && server) await fed.call(server, '/federation/v1/follow', { follower: req.userId!, followed: sub, on: false }).catch(() => null);
        changed();
      }
      return reply.code(204).send();
    }
    const exists = await db.selectFrom('users').select('id').where('id', '=', accountId).executeTakeFirst();
    if (!exists) return reply.code(404).send({ error: 'not_found' });
    const count = await db
      .selectFrom('blocks')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('blocker_id', '=', req.userId!)
      .executeTakeFirstOrThrow();
    if (Number(count.n) >= MAX_BLOCKS) return reply.code(400).send({ error: 'validation_failed' });
    await db
      .insertInto('blocks')
      .values({ blocker_id: req.userId!, blocked_id: accountId })
      .onConflict((oc) => oc.columns(['blocker_id', 'blocked_id']).doNothing())
      .execute();
    // Blocking ends following in both directions (3.4).
    await db
      .deleteFrom('follows')
      .where((eb) =>
        eb.or([
          eb.and([eb('follower_id', '=', req.userId!), eb('followed_id', '=', accountId)]),
          eb.and([eb('follower_id', '=', accountId), eb('followed_id', '=', req.userId!)]),
        ]),
      )
      .execute();
    return reply.code(204).send();
  });

  app.delete(`${API_PREFIX}/me/blocks/:accountId`, authed, async (req, reply) => {
    const { accountId } = req.params as { accountId: string };
    await db.deleteFrom('blocks').where('blocker_id', '=', req.userId!).where('blocked_id', '=', accountId).execute();
    await db.deleteFrom('remote_blocks').where('blocker_id', '=', req.userId!).where('blocked', '=', accountId).execute();
    return reply.code(204).send();
  });
}
