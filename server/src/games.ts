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

type GameSummary = play.GameSummary;

export async function loadSummaries(db: Kysely<Database>, userId: string): Promise<GameSummary[]> {
  const rows = await db.selectFrom('games').select(['summary']).where('user_id', '=', userId).orderBy('finished_at').execute();
  return rows.map((r) => (typeof r.summary === 'string' ? JSON.parse(r.summary) : r.summary) as GameSummary);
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
    if (Number.isNaN(finished.getTime())) return reply.code(400).send({ error: 'validation_failed' });

    const before = play.computeBadges(await loadSummaries(db, userId), userId);
    const inserted = await db
      .insertInto('games')
      .values({
        user_id: userId,
        client_game_id: summary.gameId,
        finished_at: finished,
        rule_set: summary.ruleSet,
        summary: JSON.stringify(summary),
      })
      .onConflict((oc) => oc.columns(['user_id', 'client_game_id']).doNothing())
      .returning('id')
      .executeTakeFirst();
    const after = inserted ? play.computeBadges(await loadSummaries(db, userId), userId) : before;
    const body: UploadGameResponse = {
      stored: Boolean(inserted),
      newBadges: play.newBadges(before, after).map((b) => ({ id: b.id, reached: b.reached, tiers: b.tiers })),
    };
    return reply.code(inserted ? 201 : 200).send(body);
  });

  app.get(`${API_PREFIX}/me/stats`, authed, async (req) => {
    const q = req.query as { period?: string; ruleSet?: string };
    const period = StatsPeriod.catch('all').parse(q.period);
    const ruleSet = typeof q.ruleSet === 'string' && q.ruleSet.length <= 300 ? q.ruleSet : 'all';
    const userId = req.userId!;
    const summaries = await loadSummaries(db, userId);
    const stats = play.computeStats(summaries, userId, { period, ruleSet });
    // Names of other accounts in the statistics (head-to-head).
    const ids = stats.opponents.map((o) => o.accountId);
    const names = ids.length
      ? Object.fromEntries(
          (await db.selectFrom('users').select(['id', 'display_name']).where('id', 'in', ids).execute()).map((u) => [u.id, u.display_name]),
        )
      : {};
    return {
      stats,
      badges: play.computeBadges(summaries, userId),
      ruleSets: [...new Set(summaries.map((s) => s.ruleSet))].sort(),
      names,
    };
  });
}
