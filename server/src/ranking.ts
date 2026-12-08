// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Rankings (phase 3.2): OpenSkill (Weng-Lin, Plackett-Luce) per list and
 * season. Only finished online games are rated – the server checked every
 * move. Only the placing counts; whoever left is last.
 */
import { API_PREFIX, RankingListSchema, RankingSeason, UpdateRankingRequest, type RankingResponse } from '@romme/api';
import {
  ALL_TIME,
  INACTIVE_MONTHS,
  RANKED_AFTER,
  rankingDay,
  rankingListOf,
  ratingValue,
  SAME_LINEUP_PER_DAY,
  seasonOf,
  type RankingList,
  type RuleOptions,
} from '@romme/core';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import { sql, type Kysely, type Transaction } from 'kysely';
import { rate, rating } from 'openskill';
import type { Database } from './db';
import { publicBadgeCounts } from './badges';

export interface RatedPlayer {
  userId: string;
  /** 1 = winner; ties share a place. */
  place: number;
}

export interface OnlineResult {
  gameId: string;
  finishedAt: Date;
  options: Partial<RuleOptions>;
  players: RatedPlayer[];
}

export type RateOutcome = 'rated' | 'over_limit' | 'already' | 'too_few';

/** Rates a finished online game in its list, all-time and in its season. */
export async function rateOnlineGame(db: Kysely<Database>, result: OnlineResult): Promise<RateOutcome> {
  const players = result.players;
  if (new Set(players.map((p) => p.userId)).size < 2) return 'too_few';
  const list = rankingListOf(result.options);
  const day = rankingDay(result.finishedAt);
  const lineup = players.map((p) => p.userId).sort().join(',');

  return db.transaction().execute(async (trx) => {
    // One rating update at a time (two games of the same player may end together).
    await sql`select pg_advisory_xact_lock(hashtext('romme-ranking'))`.execute(trx);
    const done = await trx.selectFrom('rated_games').select('game_id').where('game_id', '=', result.gameId).executeTakeFirst();
    if (done) return 'already';
    const today = await trx
      .selectFrom('rated_games')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('lineup', '=', lineup)
      .where('day', '=', day)
      .where('rated', '=', true)
      .executeTakeFirstOrThrow();
    const rated = Number(today.n) < SAME_LINEUP_PER_DAY;
    await trx
      .insertInto('rated_games')
      .values({ game_id: result.gameId, list, day, lineup, rated, finished_at: result.finishedAt })
      .execute();
    if (!rated) return 'over_limit';
    for (const season of [ALL_TIME, seasonOf(result.finishedAt)]) {
      await rateIn(trx, list, season, players, result.finishedAt);
    }
    return 'rated';
  });
}

async function rateIn(trx: Transaction<Database>, list: RankingList, season: string, players: RatedPlayer[], at: Date) {
  const ids = players.map((p) => p.userId);
  const rows = await trx
    .selectFrom('ratings')
    .selectAll()
    .where('list', '=', list)
    .where('season', '=', season)
    .where('user_id', 'in', ids)
    .execute();
  const before = players.map((p) => {
    const r = rows.find((x) => x.user_id === p.userId);
    return r ? rating({ mu: r.mu, sigma: r.sigma }) : rating();
  });
  const after = rate(
    before.map((r) => [r]),
    { rank: players.map((p) => p.place) },
  );
  for (const [i, p] of players.entries()) {
    const r = after[i]![0]!;
    const games = (rows.find((x) => x.user_id === p.userId)?.games ?? 0) + 1;
    await trx
      .insertInto('ratings')
      .values({ user_id: p.userId, list, season, mu: r.mu, sigma: r.sigma, games, last_game_at: at })
      .onConflict((oc) =>
        oc.columns(['user_id', 'list', 'season']).doUpdateSet({ mu: r.mu, sigma: r.sigma, games, last_game_at: at }),
      )
      .execute();
  }
}

interface Row {
  user_id: string;
  display_name: string;
  role: 'user' | 'owner';
  mu: number;
  sigma: number;
  games: number;
  last_game_at: Date | string;
}

/** Shared places on equal values: 1, 1, 3, … */
function withPlaces<T extends { value: number }>(sorted: T[]): (T & { place: number })[] {
  let place = 0;
  return sorted.map((e, i) => {
    if (i === 0 || sorted[i - 1]!.value !== e.value) place = i + 1;
    return { ...e, place };
  });
}

/** Everyone shown in a list (not opted out, not provisional, all-time: active), best first. */
async function listed(db: Kysely<Database>, list: string, season: string, now: Date) {
  let q = db
    .selectFrom('ratings')
    .innerJoin('users', 'users.id', 'ratings.user_id')
    .select(['ratings.user_id', 'users.display_name', 'users.role', 'ratings.mu', 'ratings.sigma', 'ratings.games', 'ratings.last_game_at'])
    .where('ratings.list', '=', list)
    .where('ratings.season', '=', season)
    .where('users.ranking_opt_out', '=', false)
    .where('ratings.games', '>=', season === ALL_TIME ? RANKED_AFTER.all : RANKED_AFTER.season);
  if (season === ALL_TIME) q = q.where('ratings.last_game_at', '>=', inactiveSince(now));
  const rows: Row[] = await q.execute();
  const entries = rows
    .map((r) => ({ row: r, value: ratingValue(r.mu, r.sigma) }))
    .sort((a, b) => b.value - a.value || b.row.games - a.row.games);
  return withPlaces(entries);
}

function inactiveSince(now: Date): Date {
  const d = new Date(now);
  d.setMonth(d.getMonth() - INACTIVE_MONTHS);
  return d;
}

/**
 * Closes every finished season that is not closed yet: the places 1–3 become
 * season badges. Runs at start-up and every hour.
 */
export async function closeSeasons(db: Kysely<Database>, now: Date): Promise<number> {
  const current = seasonOf(now);
  const open = await db
    .selectFrom('ratings')
    .select(['list', 'season'])
    .distinct()
    .where('season', '!=', ALL_TIME)
    .where('season', '<', current)
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom('closed_seasons')
            .select('closed_seasons.season')
            .whereRef('closed_seasons.list', '=', 'ratings.list')
            .whereRef('closed_seasons.season', '=', 'ratings.season'),
        ),
      ),
    )
    .execute();
  for (const { list, season } of open) {
    const top = (await listed(db, list, season, now)).filter((e) => e.place <= 3);
    await db.transaction().execute(async (trx) => {
      const claimed = await trx
        .insertInto('closed_seasons')
        .values({ list, season })
        .onConflict((oc) => oc.columns(['list', 'season']).doNothing())
        .returning('season')
        .executeTakeFirst();
      if (!claimed) return;
      for (const e of top) {
        await trx.insertInto('season_places').values({ user_id: e.row.user_id, list, season, place: e.place }).execute();
      }
    });
  }
  return open.length;
}

/** Season badges of an account: first places and places 1–3 (all lists). */
export async function seasonBadgeCounts(db: Kysely<Database>, userId: string): Promise<{ winner: number; podium: number }> {
  const rows = await db.selectFrom('season_places').select('place').where('user_id', '=', userId).execute();
  return { winner: rows.filter((r) => r.place === 1).length, podium: rows.length };
}

export async function rankingRoutes(app: FastifyInstance, db: Kysely<Database>, authed: RouteShorthandOptions) {
  const hourly = setInterval(() => {
    closeSeasons(db, new Date()).catch((err) => app.log.warn({ err }, 'Closing seasons failed'));
  }, 60 * 60 * 1000);
  hourly.unref();
  app.addHook('onClose', async () => clearInterval(hourly));
  app.addHook('onReady', async () => {
    await closeSeasons(db, new Date()).catch((err) => app.log.warn({ err }, 'Closing seasons failed'));
  });

  app.get(`${API_PREFIX}/rankings`, authed, async (req) => {
    const q = req.query as { list?: string; season?: string };
    const list = RankingListSchema.catch('standard').parse(q.list);
    const now = new Date();
    const currentSeason = seasonOf(now);
    const season = RankingSeason.catch(ALL_TIME).parse(q.season);
    const all = await listed(db, list, season, now);
    const top = all.slice(0, 100);
    const badgeCounts = await publicBadgeCounts(db, top.map((e) => e.row.user_id));
    const ids = top.map((e) => e.row.user_id);
    const places = ids.length
      ? await db.selectFrom('season_places').select(['user_id', 'place']).where('user_id', 'in', ids).execute()
      : [];
    const seasons = (
      await db.selectFrom('ratings').select('season').distinct().where('list', '=', list).where('season', '!=', ALL_TIME).execute()
    ).map((r) => r.season);
    const own = await db
      .selectFrom('ratings')
      .innerJoin('users', 'users.id', 'ratings.user_id')
      .select(['ratings.mu', 'ratings.sigma', 'ratings.games', 'ratings.last_game_at', 'users.ranking_opt_out'])
      .where('ratings.user_id', '=', req.userId!)
      .where('ratings.list', '=', list)
      .where('ratings.season', '=', season)
      .executeTakeFirst();
    const mine = all.find((e) => e.row.user_id === req.userId);
    const body: RankingResponse = {
      list,
      season,
      currentSeason,
      seasons: [...new Set([currentSeason, ...seasons])].sort().reverse(),
      rankedAfter: season === ALL_TIME ? RANKED_AFTER.all : RANKED_AFTER.season,
      entries: top.map((e) => ({
        ...(badgeCounts.has(e.row.user_id) ? { badges: badgeCounts.get(e.row.user_id)! } : {}),
        place: e.place,
        accountId: e.row.user_id,
        displayName: e.row.display_name,
        role: e.row.role,
        value: e.value,
        games: e.row.games,
        seasonWins: places.filter((p) => p.user_id === e.row.user_id && p.place === 1).length,
        podiums: places.filter((p) => p.user_id === e.row.user_id).length,
      })),
      me: own
        ? {
            value: ratingValue(own.mu, own.sigma),
            games: own.games,
            place: mine?.place ?? null,
            provisional: own.games < (season === ALL_TIME ? RANKED_AFTER.all : RANKED_AFTER.season),
            optedOut: own.ranking_opt_out,
            inactive: season === ALL_TIME && new Date(own.last_game_at) < inactiveSince(now),
          }
        : null,
    };
    return body;
  });

  app.put(`${API_PREFIX}/me/ranking`, authed, async (req, reply) => {
    const parsed = UpdateRankingRequest.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'validation_failed' });
    await db.updateTable('users').set({ ranking_opt_out: parsed.data.optOut }).where('id', '=', req.userId!).execute();
    return reply.code(204).send();
  });
}

/** For the data export. */
export async function rankingExport(db: Kysely<Database>, userId: string) {
  const user = await db.selectFrom('users').select('ranking_opt_out').where('id', '=', userId).executeTakeFirstOrThrow();
  const ratings = await db.selectFrom('ratings').selectAll().where('user_id', '=', userId).orderBy('list').orderBy('season').execute();
  const places = await db.selectFrom('season_places').selectAll().where('user_id', '=', userId).orderBy('season').execute();
  return {
    optOut: user.ranking_opt_out,
    ratings: ratings.map((r) => ({
      list: r.list,
      season: r.season,
      mu: r.mu,
      sigma: r.sigma,
      value: ratingValue(r.mu, r.sigma),
      games: r.games,
      lastGameAt: new Date(r.last_game_at).toISOString(),
    })),
    seasonPlaces: places.map((p) => ({ list: p.list, season: p.season, place: p.place })),
    ratedGames: (
      await db
        .selectFrom('rated_games')
        .select(['game_id', 'list', 'day', 'rated'])
        .where(sql<boolean>`${userId} = any(string_to_array(lineup, ','))`)
        .orderBy('finished_at')
        .execute()
    ).map((g) => ({ gameId: g.game_id, list: g.list, day: g.day, rated: g.rated })),
  };
}
