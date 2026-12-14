// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Accounts and sign-in: register, login, logout, recovery, own account.
 */
import {
  API_PREFIX,
  LEAVE_MARK_LIMIT,
  ChangePasswordRequest,
  DeleteAccountRequest,
  LoginRequest,
  RecoverRequest,
  RegisterRequest,
  UpdateMeRequest,
  type ExportResponse,
  type LoginResponse,
  type MeResponse,
  type RecoverResponse,
  type RegisterResponse,
  type RegistrationMode,
} from '@romme/api';
import type { FastifyInstance, FastifyReply, FastifyRequest, RouteShorthandOptions } from 'fastify';
import { sql, type Kysely } from 'kysely';
import type { z } from 'zod';
import type { Database } from './db';
import { VERSION } from './version';
import {
  generateAccountId,
  generateRecoveryCode,
  getDummyHash,
  hashSecret,
  hashToken,
  needsRehash,
  verifySecret,
} from './secrets';
import { badgeRoutes } from './badges';
import { gameRoutes, loadSummaries } from './games';
import { blockRoutes, blocksOf } from './blocks';
import { followRoutes, followsOf } from './follows';
import { syncExport, syncRoutes } from './sync';
import { onlineLeaves } from './leavers';
import { pushExport, pushRoutes } from './push';
import { crossplayRoutes } from './crossplay';
import { rankingExport, rankingRoutes } from './ranking';
import { joinRoutes } from './joins';
import { isNameReserved } from './owner';
import { createSession, deleteAllSessions, deleteSession, resolveSession } from './sessions';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `authenticate` for signed-in requests. */
    userId?: string;
    sessionToken?: string;
  }
}

/** Thrown for invalid request bodies; turned into 400 by the error handler. */
export class ValidationError extends Error {
  constructor(readonly issues: string[]) {
    super('validation_failed');
  }
}

function parse<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body ?? {});
  if (!r.success) {
    throw new ValidationError(r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`));
  }
  return r.data;
}

const UNIQUE_VIOLATION = '23505';

export interface AccountRoutesOptions {
  db: Kysely<Database>;
  registration: RegistrationMode;
  /** Tests only. */
  disableRateLimit?: boolean;
  /** Crossplay (3.6); resolves to null when it is off (no ROMME_PUBLIC_URL). */
  federation?: () => Promise<import('./federation').Federation | null>;
  /** The operator's ntfy server (4.5.2), null = no ntfy notifications. */
  ntfyUrl?: string | null;
}

/** Rate limits per IP address (see @fastify/rate-limit). */
const LIMITS = {
  register: { max: 5, timeWindow: '1 hour' },
  login: { max: 10, timeWindow: '1 minute' },
  recover: { max: 5, timeWindow: '1 hour' },
  account: { max: 60, timeWindow: '1 minute' },
  /** Redeeming join codes: no guessing (32^6 codes, 5 minutes each). */
  join: { max: 10, timeWindow: '10 minutes' },
} as const;

export async function accountRoutes(
  app: FastifyInstance,
  { db, registration, disableRateLimit = false, federation = async () => null, ntfyUrl = null }: AccountRoutesOptions,
) {
  const limit = (l: { max: number; timeWindow: string }): RouteShorthandOptions => ({
    config: { rateLimit: disableRateLimit ? false : { ...l } },
  });

  const authenticate = async (req: FastifyRequest, reply: FastifyReply) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const userId = token ? await resolveSession(db, token) : null;
    if (!userId) return reply.code(401).send({ error: 'unauthorized' });
    req.userId = userId;
    req.sessionToken = token;
  };

  // ---- register ----
  app.post(`${API_PREFIX}/auth/register`, limit(LIMITS.register), async (req, reply) => {
    if (registration === 'closed') return reply.code(403).send({ error: 'registration_closed' });
    if (registration === 'invite') return reply.code(403).send({ error: 'registration_invite_only' });
    const { displayName, password } = parse(RegisterRequest, req.body);
    if (await isNameReserved(db, displayName, null)) return reply.code(409).send({ error: 'name_reserved' });

    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([hashSecret(password), hashSecret(recoveryCode)]);

    let accountId = '';
    for (let attempt = 0; ; attempt++) {
      accountId = generateAccountId();
      try {
        await db
          .insertInto('users')
          .values({ id: accountId, display_name: displayName, password_hash: passwordHash, recovery_hash: recoveryHash })
          .execute();
        break;
      } catch (err) {
        if ((err as { code?: string }).code !== UNIQUE_VIOLATION || attempt >= 9) throw err;
      }
    }
    const session = await createSession(db, accountId);
    const body: RegisterResponse = { accountId, displayName, recoveryCode, session };
    return reply.code(201).send(body);
  });

  // ---- login ----
  app.post(`${API_PREFIX}/auth/login`, limit(LIMITS.login), async (req, reply) => {
    const { accountId, password } = parse(LoginRequest, req.body);
    const user = await db
      .selectFrom('users')
      .select(['id', 'password_hash'])
      .where('id', '=', accountId)
      .executeTakeFirst();
    // Always run one Argon2 check so the timing does not reveal whether the ID exists.
    const ok = await verifySecret(user?.password_hash ?? (await getDummyHash()), password);
    if (!user || !ok) return reply.code(401).send({ error: 'invalid_credentials' });
    if (needsRehash(user.password_hash)) {
      await db
        .updateTable('users')
        .set({ password_hash: await hashSecret(password), updated_at: new Date() })
        .where('id', '=', user.id)
        .execute();
    }
    const body: LoginResponse = { session: await createSession(db, user.id) };
    return body;
  });

  // ---- password recovery with the recovery code ----
  app.post(`${API_PREFIX}/auth/recover`, limit(LIMITS.recover), async (req, reply) => {
    const { accountId, recoveryCode, newPassword } = parse(RecoverRequest, req.body);
    const user = await db
      .selectFrom('users')
      .select(['id', 'recovery_hash'])
      .where('id', '=', accountId)
      .executeTakeFirst();
    const ok = await verifySecret(user?.recovery_hash ?? (await getDummyHash()), recoveryCode);
    if (!user || !ok) return reply.code(401).send({ error: 'invalid_credentials' });

    const nextCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([hashSecret(newPassword), hashSecret(nextCode)]);
    await db.transaction().execute(async (trx) => {
      await trx
        .updateTable('users')
        .set({ password_hash: passwordHash, recovery_hash: recoveryHash, updated_at: new Date() })
        .where('id', '=', user.id)
        .execute();
      await deleteAllSessions(trx, user.id);
    });
    const body: RecoverResponse = { recoveryCode: nextCode, session: await createSession(db, user.id) };
    return body;
  });

  // ---- logout ----
  const authed: RouteShorthandOptions = { preHandler: authenticate, ...limit(LIMITS.account) };

  app.post(`${API_PREFIX}/auth/logout`, authed, async (req, reply) => {
    await deleteSession(db, req.sessionToken!);
    return reply.code(204).send();
  });

  app.post(`${API_PREFIX}/auth/logout-all`, authed, async (req, reply) => {
    await deleteAllSessions(db, req.userId!);
    return reply.code(204).send();
  });

  // ---- own account ----
  const me = async (userId: string): Promise<MeResponse> => {
    const u = await db
      .selectFrom('users')
      .select(['id', 'display_name', 'created_at', 'role', 'ranking_opt_out', 'hide_online', 'badges_public'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    const leftGames = (await onlineLeaves(db, [userId])).get(userId) ?? 0;
    return {
      accountId: u.id,
      displayName: u.display_name,
      createdAt: new Date(u.created_at).toISOString(),
      role: u.role,
      rankingOptOut: u.ranking_opt_out,
      hideOnline: u.hide_online,
      leftGames,
      leaverMark: leftGames > LEAVE_MARK_LIMIT,
      badgesPublic: u.badges_public,
    };
  };

  app.get(`${API_PREFIX}/me`, authed, async (req) => me(req.userId!));

  app.patch(`${API_PREFIX}/me`, authed, async (req, reply) => {
    const { displayName } = parse(UpdateMeRequest, req.body);
    if (await isNameReserved(db, displayName, req.userId!)) return reply.code(409).send({ error: 'name_reserved' });
    await db
      .updateTable('users')
      .set({ display_name: displayName, updated_at: new Date() })
      .where('id', '=', req.userId!)
      .execute();
    return me(req.userId!);
  });

  app.post(`${API_PREFIX}/me/password`, authed, async (req, reply) => {
    const { currentPassword, newPassword } = parse(ChangePasswordRequest, req.body);
    const user = await db
      .selectFrom('users')
      .select(['password_hash'])
      .where('id', '=', req.userId!)
      .executeTakeFirstOrThrow();
    if (!(await verifySecret(user.password_hash, currentPassword))) {
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    const passwordHash = await hashSecret(newPassword);
    await db.transaction().execute(async (trx) => {
      await trx
        .updateTable('users')
        .set({ password_hash: passwordHash, updated_at: new Date() })
        .where('id', '=', req.userId!)
        .execute();
      // Sign out all other devices; keep the current session.
      await trx
        .deleteFrom('sessions')
        .where('user_id', '=', req.userId!)
        .where('token_hash', '!=', hashToken(req.sessionToken!))
        .execute();
    });
    return reply.code(204).send();
  });

  // ---- data export (GDPR Art. 15/20) ----
  app.get(`${API_PREFIX}/me/export`, authed, async (req) => {
    const userId = req.userId!;
    const user = await db
      .selectFrom('users')
      .select(['id', 'display_name', 'created_at', 'updated_at', 'role', 'badges_public'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    const sessions = await db
      .selectFrom('sessions')
      .select(['token_hash', 'created_at', 'last_used_at', 'expires_at'])
      .where('user_id', '=', userId)
      .orderBy('created_at')
      .execute();
    const leaves = await db
      .selectFrom('leave_events')
      .select(['game_id', 'left_at', 'online'])
      .where('user_id', '=', userId)
      .orderBy('left_at')
      .execute();
    const iso = (d: Date | string) => new Date(d).toISOString();
    const current = hashToken(req.sessionToken!);
    const body: ExportResponse = {
      format: 'romme-account-export',
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      server: { name: 'romme-server', version: VERSION },
      account: {
        accountId: user.id,
        displayName: user.display_name,
        createdAt: iso(user.created_at),
        updatedAt: iso(user.updated_at),
        role: user.role,
        badgesPublic: user.badges_public,
      },
      sessions: sessions.map((s) => ({
        createdAt: iso(s.created_at),
        lastUsedAt: iso(s.last_used_at),
        expiresAt: iso(s.expires_at),
        current: s.token_hash === current,
      })),
      leaveEvents: leaves.map((l) => ({ gameId: l.game_id, leftAt: iso(l.left_at), online: l.online })),
      games: await loadSummaries(db, userId),
      ranking: await rankingExport(db, userId),
      blocks: await blocksOf(db, userId),
      follows: await followsOf(db, userId),
      notifications: await pushExport(db, userId),
      sync: await syncExport(db, userId),
      notStored: [
        'email address',
        'IP addresses (only kept briefly in memory for rate limits)',
        'score-keeper games in readable form (they stay on your devices; with device sync only encrypted)',
      ],
    };
    return body;
  });

  // ---- delete account (GDPR Art. 17) ----
  app.delete(`${API_PREFIX}/me`, authed, async (req, reply) => {
    const { password } = parse(DeleteAccountRequest, req.body);
    const user = await db
      .selectFrom('users')
      .select(['password_hash'])
      .where('id', '=', req.userId!)
      .executeTakeFirstOrThrow();
    if (!(await verifySecret(user.password_hash, password))) {
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    // Sessions, leave events, game summaries, ratings, season places, blocks, follows and push data are removed by ON DELETE CASCADE.
    await db.transaction().execute(async (trx) => {
      // Line-ups of rated games hold account IDs as text (no cascade).
      await trx.deleteFrom('rated_games').where(sql<boolean>`${req.userId!} = any(string_to_array(lineup, ','))`).execute();
      await trx.deleteFrom('users').where('id', '=', req.userId!).execute();
    });
    req.log.info('Account deleted');
    return reply.code(204).send();
  });

  // ---- statistics (phase 2.6) and joining games (2.7) ----
  await gameRoutes(app, db, authed);
  await badgeRoutes(app, db, authed);
  // ---- rankings (phase 3.2) ----
  await rankingRoutes(app, db, authed);
  // ---- blocking (phase 3.3) ----
  await blockRoutes(app, db, authed, federation, () => {
    if (app.hasDecorator('liveFriendsChanged')) app.liveFriendsChanged();
  });
  // ---- following and notifications (phase 3.4) ----
  await followRoutes(
    app,
    db,
    authed,
    () => {
      if (app.hasDecorator('liveFriendsChanged')) app.liveFriendsChanged();
    },
    federation,
  );
  await pushRoutes(app, db, authed, ntfyUrl);
  // ---- device sync (3.7.0) ----
  await syncRoutes(app, db, authed);
  // ---- crossplay (phase 3.6) ----
  await crossplayRoutes(app, db, authed, federation);
  await joinRoutes(app, db, authed, { preHandler: authenticate, ...limit(LIMITS.join) });
}
