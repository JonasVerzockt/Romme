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
  /** IANA time zone of the last device (night rest, 3.4). */
  time_zone: ColumnType<string | null, string | null | undefined, string | null>;
  /** Show the online status to nobody (3.4). */
  hide_online: ColumnType<boolean, boolean | undefined, boolean>;
  /** Others may see the badges (nightly; off by default). */
  badges_public: ColumnType<boolean, boolean | undefined, boolean>;
  /** Notification choices, e.g. {"turn":false}; missing = on. */
  notify: ColumnType<Record<string, boolean>, string | undefined, string>;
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
  /** Left an online game (counts for the leave mark, 3.7.1). */
  online: ColumnType<boolean, boolean | undefined, boolean>;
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

export interface OnlineTablesTable {
  id: string;
  state: ColumnType<unknown, string, string>;
  updated_at: ColumnType<Date, Date | undefined, Date>;
}

export interface PushSubscriptionsTable {
  endpoint: string;
  user_id: string;
  /** 'webpush' | 'unifiedpush' | 'ntfy' (4.5.2) */
  kind: string;
  keys: ColumnType<{ p256dh: string; auth: string } | null, string | null, string | null>;
  /** ntfy only: language of the texts ('de' | 'en'). */
  lang: string | null;
  /** ntfy only: address of the web app, opened by a tap. */
  open_url: string | null;
  created_at: Generated<Date>;
  /** The sign-in it came from; deleted with it (ON DELETE CASCADE, 3.4.2). */
  session_hash: string | null;
}

export interface PushQueueTable {
  id: Generated<number>;
  user_id: string;
  payload: ColumnType<unknown, string, string>;
  due_at: Timestamp;
}

export interface ServerKeysTable {
  name: string;
  value: ColumnType<unknown, string, string>;
}

export interface FollowsTable {
  follower_id: string;
  followed_id: string;
  created_at: Generated<Date>;
}

export interface TrustedServersTable {
  /** host[:port] of the partner server */
  server: string;
  added_at: Generated<Date>;
}

export interface RemoteBlocksTable {
  blocker_id: string;
  /** "account-id@server" */
  blocked: string;
  created_at: Generated<Date>;
}

export interface SyncKeysTable {
  user_id: string;
  salt: string;
  iterations: number;
  check_value: string;
  created_at: Generated<Date>;
}

export interface SyncItemsTable {
  user_id: string;
  /** Keyed hash of the item's name (the server never sees which game it is). */
  id: string;
  /** bigint: pg returns it as text. */
  seq: ColumnType<string, string | number, string | number>;
  modified: ColumnType<string, string | number, string | number>;
  deleted: boolean;
  data: string;
}

export interface RemoteFollowsTable {
  user_id: string;
  /** "account-id@server" */
  remote_id: string;
  /** true: user_id follows remote_id; false: remote_id follows user_id. */
  outgoing: boolean;
  display_name: string;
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
  online_tables: OnlineTablesTable;
  push_subscriptions: PushSubscriptionsTable;
  push_queue: PushQueueTable;
  server_keys: ServerKeysTable;
  follows: FollowsTable;
  trusted_servers: TrustedServersTable;
  remote_blocks: RemoteBlocksTable;
  remote_follows: RemoteFollowsTable;
  sync_keys: SyncKeysTable;
  sync_items: SyncItemsTable;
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
