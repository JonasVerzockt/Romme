// SPDX-License-Identifier: AGPL-3.0-only
import type { Kysely } from 'kysely';
import type { Session } from '@romme/api';
import type { Database } from './db';
import { generateSessionToken, hashToken } from './secrets';

const DAY = 24 * 60 * 60 * 1000;
/** Sessions expire after this many days without use. */
export const SESSION_DAYS = 90;
/** last_used_at / expires_at are refreshed at most this often. */
const REFRESH_MS = 60 * 60 * 1000;

export async function createSession(db: Kysely<Database>, userId: string): Promise<Session> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db
    .insertInto('sessions')
    .values({ token_hash: hashToken(token), user_id: userId, expires_at: expiresAt })
    .execute();
  return { token, expiresAt: expiresAt.toISOString() };
}

/** Returns the user ID for a valid token (and slides the expiry), or null. */
export async function resolveSession(db: Kysely<Database>, token: string): Promise<string | null> {
  const tokenHash = hashToken(token);
  const row = await db
    .selectFrom('sessions')
    .select(['user_id', 'expires_at', 'last_used_at'])
    .where('token_hash', '=', tokenHash)
    .executeTakeFirst();
  if (!row) return null;
  const now = Date.now();
  if (new Date(row.expires_at).getTime() <= now) {
    await db.deleteFrom('sessions').where('token_hash', '=', tokenHash).execute();
    return null;
  }
  if (now - new Date(row.last_used_at).getTime() > REFRESH_MS) {
    await db
      .updateTable('sessions')
      .set({ last_used_at: new Date(now), expires_at: new Date(now + SESSION_DAYS * DAY) })
      .where('token_hash', '=', tokenHash)
      .execute();
  }
  return row.user_id;
}

export async function deleteSession(db: Kysely<Database>, token: string): Promise<void> {
  await db.deleteFrom('sessions').where('token_hash', '=', hashToken(token)).execute();
}

export async function deleteAllSessions(db: Kysely<Database>, userId: string): Promise<void> {
  await db.deleteFrom('sessions').where('user_id', '=', userId).execute();
}

export async function deleteExpiredSessions(db: Kysely<Database>): Promise<number> {
  const res = await db.deleteFrom('sessions').where('expires_at', '<=', new Date()).executeTakeFirst();
  return Number(res.numDeletedRows);
}
