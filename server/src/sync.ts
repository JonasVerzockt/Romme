// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Device sync (3.7.0): the devices of an account exchange their local data (score-keeper games,
 * rulebook games, settings) through this server, end-to-end encrypted. The key comes from a sync
 * passphrase and never leaves the devices; the server stores opaque items only:
 * an id (keyed hash), the time of the change on the device, a deleted flag and the ciphertext.
 * For each item the newest change wins.
 */
import {
  API_PREFIX,
  MAX_SYNC_ITEMS,
  SyncKeyInfo,
  SyncPushRequest,
  type SyncItem,
  type SyncPullResponse,
  type SyncPushResponse,
} from '@romme/api';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import { sql, type Kysely } from 'kysely';
import type { Database } from './db';

/** Answer of one download at most (items, and about this many characters). */
const PULL_ITEMS = 200;
const PULL_CHARS = 4_000_000;
/** Uploads may be large (up to 100 items of up to 1 MB). */
const BODY_LIMIT = 16 * 1024 * 1024;

type Row = { id: string; seq: string; modified: string; deleted: boolean; data: string };
const toItem = (r: Row): SyncItem & { seq: number } => ({
  id: r.id,
  seq: Number(r.seq),
  modified: Number(r.modified),
  deleted: r.deleted,
  data: r.data,
});

/** For the data export (GDPR Art. 15/20): everything stored, as it is (encrypted). */
export async function syncExport(db: Kysely<Database>, userId: string) {
  const key = await db.selectFrom('sync_keys').selectAll().where('user_id', '=', userId).executeTakeFirst();
  if (!key) return null;
  const items = await db.selectFrom('sync_items').select(['id', 'seq', 'modified', 'deleted', 'data']).where('user_id', '=', userId).orderBy('seq').execute();
  return {
    startedAt: new Date(key.created_at).toISOString(),
    salt: key.salt,
    iterations: key.iterations,
    note: 'Encrypted on your devices (AES-GCM, key from your sync passphrase with PBKDF2-SHA256); the server cannot read it.',
    items: items.map(toItem),
  };
}

export async function syncRoutes(app: FastifyInstance, db: Kysely<Database>, authed: RouteShorthandOptions) {
  const keyOf = (userId: string) => db.selectFrom('sync_keys').select(['salt', 'iterations', 'check_value']).where('user_id', '=', userId).executeTakeFirst();

  app.get(`${API_PREFIX}/me/sync`, authed, async (req, reply) => {
    const key = await keyOf(req.userId!);
    if (!key) return reply.code(404).send({ error: 'not_found' });
    return { salt: key.salt, iterations: key.iterations, check: key.check_value };
  });

  // The first device starts the sync with its passphrase parameters.
  app.put(`${API_PREFIX}/me/sync`, authed, async (req, reply) => {
    const parsed = SyncKeyInfo.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'validation_failed' });
    const { salt, iterations, check } = parsed.data;
    const done = await db
      .insertInto('sync_keys')
      .values({ user_id: req.userId!, salt, iterations, check_value: check })
      .onConflict((oc) => oc.column('user_id').doNothing())
      .executeTakeFirst();
    if (!done.numInsertedOrUpdatedRows) return reply.code(409).send({ error: 'sync_exists' });
    return reply.code(204).send();
  });

  // Passphrase forgotten (or sync no longer wanted): everything on the server goes.
  app.delete(`${API_PREFIX}/me/sync`, authed, async (req, reply) => {
    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('sync_items').where('user_id', '=', req.userId!).execute();
      await trx.deleteFrom('sync_keys').where('user_id', '=', req.userId!).execute();
    });
    return reply.code(204).send();
  });

  /** Refuses devices whose passphrase belongs to an earlier start of the sync. */
  const sameStart = async (userId: string, salt: string) => {
    const key = await keyOf(userId);
    if (!key) return 'not_found' as const;
    return key.salt === salt ? null : ('sync_reset' as const);
  };

  app.get(`${API_PREFIX}/me/sync/items`, authed, async (req, reply) => {
    const q = req.query as { since?: string; salt?: string };
    const since = Number(q.since ?? 0);
    if (!Number.isSafeInteger(since) || since < 0 || typeof q.salt !== 'string') return reply.code(400).send({ error: 'validation_failed' });
    const refused = await sameStart(req.userId!, q.salt);
    if (refused) return reply.code(refused === 'not_found' ? 404 : 409).send({ error: refused });
    const rows = await db
      .selectFrom('sync_items')
      .select(['id', 'seq', 'modified', 'deleted', 'data'])
      .where('user_id', '=', req.userId!)
      .where('seq', '>', String(since))
      .orderBy('seq')
      .limit(PULL_ITEMS + 1)
      .execute();
    const items: (SyncItem & { seq: number })[] = [];
    let chars = 0;
    for (const r of rows.slice(0, PULL_ITEMS)) {
      if (items.length && chars + r.data.length > PULL_CHARS) break;
      chars += r.data.length;
      items.push(toItem(r));
    }
    const body: SyncPullResponse = {
      items,
      next: items.at(-1)?.seq ?? since,
      more: items.length < rows.length,
    };
    return body;
  });

  app.put(`${API_PREFIX}/me/sync/items`, { ...authed, bodyLimit: BODY_LIMIT }, async (req, reply) => {
    const parsed = SyncPushRequest.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'validation_failed' });
    const userId = req.userId!;
    const refused = await sameStart(userId, parsed.data.salt);
    if (refused) return reply.code(refused === 'not_found' ? 404 : 409).send({ error: refused });
    const body: SyncPushResponse = { accepted: [], newer: [] };
    const result = await db.transaction().execute(async (trx) => {
      // One upload at a time per account (keeps the count limit exact).
      await sql`select pg_advisory_xact_lock(hashtext(${`sync:${userId}`}))`.execute(trx);
      let count = Number(
        (await trx.selectFrom('sync_items').select((eb) => eb.fn.countAll().as('n')).where('user_id', '=', userId).executeTakeFirstOrThrow()).n,
      );
      for (const item of parsed.data.items) {
        const current = await trx
          .selectFrom('sync_items')
          .select(['id', 'seq', 'modified', 'deleted', 'data'])
          .where('user_id', '=', userId)
          .where('id', '=', item.id)
          .executeTakeFirst();
        if (current && Number(current.modified) >= item.modified) {
          // The server already holds this change or a newer one.
          if (Number(current.modified) > item.modified || current.data !== item.data) body.newer.push(toItem(current));
          else body.accepted.push(item.id);
          continue;
        }
        if (!current && count >= MAX_SYNC_ITEMS) return 'full' as const;
        const seq = sql<string>`nextval('sync_seq')`;
        if (current) {
          await trx
            .updateTable('sync_items')
            .set({ seq, modified: item.modified, deleted: item.deleted, data: item.data })
            .where('user_id', '=', userId)
            .where('id', '=', item.id)
            .execute();
        } else {
          await trx.insertInto('sync_items').values({ user_id: userId, id: item.id, seq, modified: item.modified, deleted: item.deleted, data: item.data }).execute();
          count++;
        }
        body.accepted.push(item.id);
      }
      return 'ok' as const;
    });
    if (result === 'full') return reply.code(413).send({ error: 'sync_full' });
    return body;
  });
}
