// SPDX-License-Identifier: AGPL-3.0-only
import { Kysely, PostgresDialect, sql, type ColumnType, type Generated } from 'kysely';
import { Migrator, type Migration, type MigrationProvider } from 'kysely/migration';
import pg from 'pg';
import { migrations } from './migrations';

type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;

export interface UsersTable {
  /** Random, memorable account ID, e.g. "bako-tiru-57". Never changes. */
  id: string;
  display_name: string;
  password_hash: string;
  recovery_hash: string;
  /** 'owner' only via romme-admin set-owner, never through the API. */
  role: ColumnType<'user' | 'owner', 'user' | 'owner' | undefined, 'user' | 'owner'>;
  /** Not listed in the rankings (phase 3.2). */
  ranking_opt_out: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface SessionsTable {
  /** SHA-256 of the session token; the token itself is never stored. */
  token_hash: string;
  user_id: string;
  created_at: Timestamp;
  expires_at: Timestamp;
  last_used_at: Timestamp;
}

export interface LeaveEventsTable {
  id: Generated<number>;
  user_id: string;
  game_id: string;
  left_at: Timestamp;
}

export interface GamesTable {
  id: Generated<number>;
  user_id: string;
  client_game_id: string;
  finished_at: Timestamp;
  rule_set: string;
  /** A GameSummary (see @romme/core). */
  summary: ColumnType<unknown, string, string>;
  created_at: Generated<Date>;
  /** Account whose device uploaded the game; null before 2.4.0. */
  uploaded_by: string | null;
}

export interface JoinCodesTable {
  code: string;
  host_id: string;
  created_at: Generated<Date>;
  expires_at: Timestamp;
  joined_id: string | null;
  joined_at: Timestamp | null;
}

export interface RatingsTable {
  user_id: string;
  /** 'standard' | 'robber' | 'house' */
  list: string;
  /** 'all' or e.g. '2026-Q4' */
  season: string;
  mu: number;
  sigma: number;
  games: number;
  last_game_at: Timestamp;
}

export interface RatedGamesTable {
  game_id: string;
  list: string;
  /** Calendar day in Europe/Berlin. */
  day: string;
  /** Sorted account ids of the line-up. */
  lineup: string;
  /** false: over the limit per day and line-up. */
  rated: boolean;
  finished_at: Timestamp;
}

export interface SeasonPlacesTable {
  user_id: string;
  list: string;
  season: string;
  place: number;
}

export interface ClosedSeasonsTable {
  list: string;
  season: string;
  closed_at: Generated<Date>;
}

export interface BlocksTable {
  blocker_id: string;
  blocked_id: string;
  created_at: Generated<Date>;
}

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  leave_events: LeaveEventsTable;
  games: GamesTable;
  join_codes: JoinCodesTable;
  ratings: RatingsTable;
  rated_games: RatedGamesTable;
  season_places: SeasonPlacesTable;
  closed_seasons: ClosedSeasonsTable;
  blocks: BlocksTable;
}

export function createDb(databaseUrl: string): Kysely<Database> {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 3000,
  });
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}

const provider: MigrationProvider = {
  async getMigrations(): Promise<Record<string, Migration>> {
    return migrations;
  },
};

/** Applies all pending migrations. Throws on failure. */
export async function migrateToLatest(db: Kysely<Database>): Promise<string[]> {
  // The migrator works on Kysely<any>; the schema is defined by the migrations.
  const migrator = new Migrator({ db: db as Kysely<unknown>, provider });
  const { error, results } = await migrator.migrateToLatest();
  if (error) throw error instanceof Error ? error : new Error(String(error));
  return (results ?? []).filter((r) => r.status === 'Success').map((r) => r.migrationName);
}

/** Waits until the database accepts connections (e.g. while its container starts). */
export async function waitForDb(db: Kysely<Database>, attempts = 30, delayMs = 1000): Promise<void> {
  for (let i = 1; ; i++) {
    if (await isDbHealthy(db)) return;
    if (i >= attempts) throw new Error('Database not reachable');
    await new Promise((r) => setTimeout(r, delayMs));
  }
}

export async function isDbHealthy(db: Kysely<Database>): Promise<boolean> {
  try {
    await sql`select 1`.execute(db);
    return true;
  } catch {
    return false;
  }
}
