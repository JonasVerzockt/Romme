// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Statistics (phase 2.6): the app uploads a summary of every finished game;
 * the server computes the personal statistics and badges from them.
 */
import { API_PREFIX, GameSummarySchema, StatsPeriod, type UploadGameResponse } from '@romme/api';
import { play } from '@romme/core';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db';
import { joinedGameOf } from './joins';
import { seasonBadgeCounts } from './ranking';

type GameSummary = play.GameSummary;

export async function loadSummaries(db: Kysely<Database>, userId: string): Promise<GameSummary[]> {
  const rows = await db.selectFrom('games').select(['summary']).where('user_id', '=', userId).orderBy('finished_at').execute();
  return rows.map((r) => (typeof r.summary === 'string' ? JSON.parse(r.summary) : r.summary) as GameSummary);
}

/** Stores a finished game for each of `accounts` (once each) and records leaving (8.1). */
export async function storeGame(
  db: Kysely<Database>,
  summary: GameSummary,
  accounts: readonly string[],
  uploadedBy: string | null,
): Promise<void> {
  const finished = new Date(summary.finishedAt);
  for (const userId of accounts) {
    await db
      .insertInto('games')
      .values({
        user_id: userId,
        client_game_id: summary.gameId,
        finished_at: finished,
        rule_set: summary.ruleSet,
        summary: JSON.stringify(summary),
        uploaded_by: uploadedBy,
      })
      .onConflict((oc) => oc.columns(['user_id', 'client_game_id']).doNothing())
      .execute();
  }
  for (const p of summary.players) {
    if (p.left && p.accountId && accounts.includes(p.accountId)) {
      // Online: the server saw the player leave (counts for the leave mark).
      await db.insertInto('leave_events').values({ user_id: p.accountId, game_id: summary.gameId, left_at: finished, online: true }).execute();
    }
  }
}

export async function gameRoutes(app: FastifyInstance, db: Kysely<Database>, authed: RouteShorthandOptions) {
  app.post(`${API_PREFIX}/games`, authed, async (req, reply) => {
    const parsed = GameSummarySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'validation_failed', issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    }
    const summary = parsed.data as GameSummary;
    const userId = req.userId!;
    if (!summary.players.some((p) => p.accountId === userId)) return reply.code(403).send({ error: 'not_your_game' });
    const finished = new Date(summary.finishedAt);
    const started = new Date(summary.startedAt);
    if (Number.isNaN(finished.getTime()) || Number.isNaN(started.getTime())) {
      return reply.code(400).send({ error: 'validation_failed' });
    }
    // Other accounts only count if they really joined this host's game (code redeemed); else they are guests.
    const joined: string[] = [];
    for (const p of summary.players) {
      if (!p.accountId || p.accountId === userId) continue;
      if (await joinedGameOf(db, userId, p.accountId, started, finished)) joined.push(p.accountId);
      else p.accountId = null;
    }

    const before = play.computeBadges(await loadSummaries(db, userId), userId);
    const inserted = await db
      .insertInto('games')
      .values({
        user_id: userId,
        client_game_id: summary.gameId,
        finished_at: finished,
        rule_set: summary.ruleSet,
        summary: JSON.stringify(summary),
        uploaded_by: userId,
      })
      .onConflict((oc) => oc.columns(['user_id', 'client_game_id']).doNothing())
      .returning('id')
      .executeTakeFirst();
    if (inserted) {
      // The game also counts for the players who joined (plan 2.7: automatically).
      for (const other of joined) {
        await db
          .insertInto('games')
          .values({
            user_id: other,
            client_game_id: summary.gameId,
            finished_at: finished,
            rule_set: summary.ruleSet,
            summary: JSON.stringify(summary),
            uploaded_by: userId,
          })
          .onConflict((oc) => oc.columns(['user_id', 'client_game_id']).doNothing())
          .execute();
      }
      // Leaving a game counts for the account of whoever left (rulebook 8.1).
      for (const p of summary.players) {
        if (p.left && p.accountId) {
          await db.insertInto('leave_events').values({ user_id: p.accountId, game_id: summary.gameId, left_at: finished }).execute();
        }
      }
    }
    const after = inserted ? play.computeBadges(await loadSummaries(db, userId), userId) : before;
    const body: UploadGameResponse = {
      stored: Boolean(inserted),
      newBadges: play.newBadges(before, after).map((b) => ({ id: b.id, reached: b.reached, tiers: b.tiers })),
    };
    return reply.code(inserted ? 201 : 200).send(body);
  });

  // The account's counted games (newest first), e.g. to remove one that is not theirs.
  app.get(`${API_PREFIX}/me/games`, authed, async (req) => {
    const rows = await db
      .selectFrom('games')
      .leftJoin('users', 'users.id', 'games.uploaded_by')
      .select(['games.client_game_id', 'games.finished_at', 'games.uploaded_by', 'users.display_name'])
      .where('games.user_id', '=', req.userId!)
      .orderBy('games.finished_at', 'desc')
      .limit(200)
      .execute();
    return rows.map((r) => ({
      gameId: r.client_game_id,
      finishedAt: new Date(r.finished_at).toISOString(),
      uploadedBy: r.uploaded_by === req.userId ? null : r.display_name ?? null,
    }));
  });

  // "Not my game": removes a game from one's own statistics.
  app.delete(`${API_PREFIX}/me/games/:gameId`, authed, async (req, reply) => {
    const { gameId } = req.params as { gameId: string };
    const res = await db.deleteFrom('games').where('user_id', '=', req.userId!).where('client_game_id', '=', gameId).executeTakeFirst();
    return Number(res.numDeletedRows) > 0 ? reply.code(204).send() : reply.code(404).send({ error: 'not_found' });
  });

  app.get(`${API_PREFIX}/me/stats`, authed, async (req) => {
    const q = req.query as { period?: string; ruleSet?: string; opponents?: string };
    const period = StatsPeriod.catch('all').parse(q.period);
    const ruleSet = typeof q.ruleSet === 'string' && q.ruleSet.length <= 300 ? q.ruleSet : 'all';
    const userId = req.userId!;
    const summaries = await loadSummaries(db, userId);
    const opponents = play.OPPONENT_FILTERS.find((o) => o === q.opponents) ?? 'all';
    const stats = play.computeStats(summaries, userId, { period, ruleSet, opponents });
    // Names of other accounts in the statistics (head-to-head).
    const ids = stats.opponents.map((o) => o.accountId);
    const names = ids.length
      ? Object.fromEntries(
          (await db.selectFrom('users').select(['id', 'display_name']).where('id', 'in', ids).execute()).map((u) => [u.id, u.display_name]),
        )
      : {};
    return {
      stats,
      badges: play.computeBadges(summaries, userId, await seasonBadgeCounts(db, userId)),
      ruleSets: [...new Set(summaries.map((s) => s.ruleSet))].sort(),
      names,
    };
  });
}
