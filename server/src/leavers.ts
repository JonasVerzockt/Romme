// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Marking players who often leave games (rulebook 8.1, 3.7.1): more than LEAVE_MARK_LIMIT left
 * online games in the last LEAVE_MARK_MONTHS months. Only online games count – the server sees
 * leaving there itself (left, 5 minutes away, 3 missed turns); the "player left" button of local
 * games could be used against someone. No other consequences.
 */
import { LEAVE_MARK_LIMIT, LEAVE_MARK_MONTHS } from '@romme/api';
import { sql, type Kysely } from 'kysely';
import type { Database } from './db';

/** Left online games per account in the counted period. */
export async function onlineLeaves(db: Kysely<Database>, userIds: readonly string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds.filter((u) => !u.includes('@')))];
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const rows = await db
    .selectFrom('leave_events')
    .select(['user_id', (eb) => eb.fn.countAll<string>().as('n')])
    .where('user_id', 'in', ids)
    .where('online', '=', true)
    .where('left_at', '>', sql<Date>`now() - make_interval(months => ${LEAVE_MARK_MONTHS})`)
    .groupBy('user_id')
    .execute();
  for (const r of rows) out.set(r.user_id, Number(r.n));
  return out;
}

/** The marked accounts among these. */
export async function markedLeavers(db: Kysely<Database>, userIds: readonly string[]): Promise<Set<string>> {
  const counts = await onlineLeaves(db, userIds);
  return new Set([...counts].filter(([, n]) => n > LEAVE_MARK_LIMIT).map(([u]) => u));
}
