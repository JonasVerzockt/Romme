// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Accounts and sign-in: register, login, logout, recovery, own account.
 */
import {
  API_PREFIX,
  ChangePasswordRequest,
  LoginRequest,
  RecoverRequest,
  RegisterRequest,
  UpdateMeRequest,
  type LoginResponse,
  type MeResponse,
  type RecoverResponse,
  type RegisterResponse,
  type RegistrationMode,
} from '@romme/api';
import type { FastifyInstance, FastifyReply, FastifyRequest, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { z } from 'zod';
import type { Database } from './db';
import {
  generateAccountId,
  generateRecoveryCode,
  getDummyHash,
  hashSecret,
  hashToken,
  needsRehash,
  verifySecret,
} from './secrets';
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
}

/** Rate limits per IP address (see @fastify/rate-limit). */
const LIMITS = {
  register: { max: 5, timeWindow: '1 hour' },
  login: { max: 10, timeWindow: '1 minute' },
  recover: { max: 5, timeWindow: '1 hour' },
  account: { max: 60, timeWindow: '1 minute' },
} as const;

export async function accountRoutes(
  app: FastifyInstance,
  { db, registration, disableRateLimit = false }: AccountRoutesOptions,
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
      .select(['id', 'display_name', 'created_at'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    return { accountId: u.id, displayName: u.display_name, createdAt: new Date(u.created_at).toISOString() };
  };

  app.get(`${API_PREFIX}/me`, authed, async (req) => me(req.userId!));

  app.patch(`${API_PREFIX}/me`, authed, async (req) => {
    const { displayName } = parse(UpdateMeRequest, req.body);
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
}
