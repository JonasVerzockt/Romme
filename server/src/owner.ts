// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The server's owner (operator): one account, marked only with
 * `romme-admin set-owner`. Its display name is reserved – nobody else can
 * use it or a look-alike of it – and no name may imitate the owner badge.
 */
import { looksLikeOwnerBadge, nameKey } from '@romme/api';
import type { Kysely } from 'kysely';
import type { Database } from './db';

export interface Owner {
  id: string;
  displayName: string;
}

export async function findOwner(db: Kysely<Database>): Promise<Owner | null> {
  const row = await db
    .selectFrom('users')
    .select(['id', 'display_name'])
    .where('role', '=', 'owner')
    .executeTakeFirst();
  return row ? { id: row.id, displayName: row.display_name } : null;
}

/** Whether `userId` (null when registering) may not use `displayName`. */
export async function isNameReserved(
  db: Kysely<Database>,
  displayName: string,
  userId: string | null,
): Promise<boolean> {
  if (looksLikeOwnerBadge(displayName)) return true;
  const owner = await findOwner(db);
  if (!owner || owner.id === userId) return false;
  return nameKey(owner.displayName) === nameKey(displayName);
}

/** Other accounts whose name collides with `displayName` (shown to the operator). */
export async function nameConflicts(db: Kysely<Database>, displayName: string, exceptId: string) {
  const key = nameKey(displayName);
  const rows = await db.selectFrom('users').select(['id', 'display_name']).where('id', '!=', exceptId).execute();
  return rows.filter((r) => nameKey(r.display_name) === key);
}
