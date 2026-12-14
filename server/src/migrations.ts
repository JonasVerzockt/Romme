// SPDX-License-Identifier: AGPL-3.0-only
import { sql, type Kysely } from 'kysely';
import type { Migration } from 'kysely/migration';

/**
 * Versioned database migrations, applied in name order on start-up.
 * Never change a migration that has been released – add a new one.
 */
export const migrations: Record<string, Migration> = {
  '0001_initial': {
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('users')
        .addColumn('id', 'text', (c) => c.primaryKey())
        .addColumn('display_name', 'text', (c) => c.notNull())
        .addColumn('password_hash', 'text', (c) => c.notNull())
        .addColumn('recovery_hash', 'text', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addCheckConstraint('users_display_name_length', sql`char_length(display_name) between 3 and 12`)
        .execute();

      await db.schema
        .createTable('sessions')
        .addColumn('token_hash', 'text', (c) => c.primaryKey())
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('expires_at', 'timestamptz', (c) => c.notNull())
        .addColumn('last_used_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema.createIndex('sessions_user_id').on('sessions').column('user_id').execute();

      // Filled from phase 2 (rule 8.1: leaving a game in the app).
      await db.schema
        .createTable('leave_events')
        .addColumn('id', 'bigserial', (c) => c.primaryKey())
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('game_id', 'text', (c) => c.notNull())
        .addColumn('left_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema
        .createIndex('leave_events_user_time')
        .on('leave_events')
        .columns(['user_id', 'left_at'])
        .execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('leave_events').execute();
      await db.schema.dropTable('sessions').execute();
      await db.schema.dropTable('users').execute();
    },
  },
  '0002_owner_role': {
    async up(db: Kysely<unknown>) {
      // Display names: 3–16 characters (was 3–12).
      await sql`alter table users drop constraint users_display_name_length`.execute(db);
      await sql`alter table users add constraint users_display_name_length
        check (char_length(display_name) between 3 and 16)`.execute(db);
      await db.schema
        .alterTable('users')
        .addColumn('role', 'text', (c) => c.notNull().defaultTo('user').check(sql`role in ('user', 'owner')`))
        .execute();
      // At most one owner per server, enforced by the database.
      await sql`create unique index users_single_owner on users (role) where role = 'owner'`.execute(db);
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropIndex('users_single_owner').execute();
      await db.schema.alterTable('users').dropColumn('role').execute();
      await sql`alter table users drop constraint users_display_name_length`.execute(db);
      await sql`alter table users add constraint users_display_name_length
        check (char_length(display_name) between 3 and 12)`.execute(db);
    },
  },
  '0003_game_summaries': {
    async up(db: Kysely<unknown>) {
      // One summary per finished game and account (statistics, phase 2.6).
      await db.schema
        .createTable('games')
        .addColumn('id', 'bigserial', (c) => c.primaryKey())
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('client_game_id', 'text', (c) => c.notNull())
        .addColumn('finished_at', 'timestamptz', (c) => c.notNull())
        .addColumn('rule_set', 'text', (c) => c.notNull())
        .addColumn('summary', 'jsonb', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addUniqueConstraint('games_user_game', ['user_id', 'client_game_id'])
        .execute();
      await db.schema.createIndex('games_user_time').on('games').columns(['user_id', 'finished_at']).execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('games').execute();
    },
  },
  '0004_join_codes': {
    async up(db: Kysely<unknown>) {
      // A player with an account joins a game on someone else's device (phase 2.7).
      await db.schema
        .createTable('join_codes')
        .addColumn('code', 'text', (c) => c.primaryKey())
        .addColumn('host_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addColumn('expires_at', 'timestamptz', (c) => c.notNull())
        .addColumn('joined_id', 'text', (c) => c.references('users.id').onDelete('cascade'))
        .addColumn('joined_at', 'timestamptz')
        .execute();
      await db.schema.createIndex('join_codes_host').on('join_codes').columns(['host_id', 'joined_id']).execute();
      // Who uploaded a game (it may count for players who joined, too).
      await db.schema.alterTable('games').addColumn('uploaded_by', 'text').execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.alterTable('games').dropColumn('uploaded_by').execute();
      await db.schema.dropTable('join_codes').execute();
    },
  },
  '0005_ranking': {
    async up(db: Kysely<unknown>) {
      // Rankings (phase 3.2): OpenSkill rating per account, list and season ("all" = all-time).
      await db.schema
        .alterTable('users')
        .addColumn('ranking_opt_out', 'boolean', (c) => c.notNull().defaultTo(false))
        .execute();
      await db.schema
        .createTable('ratings')
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('list', 'text', (c) => c.notNull())
        .addColumn('season', 'text', (c) => c.notNull())
        .addColumn('mu', 'double precision', (c) => c.notNull())
        .addColumn('sigma', 'double precision', (c) => c.notNull())
        .addColumn('games', 'integer', (c) => c.notNull())
        .addColumn('last_game_at', 'timestamptz', (c) => c.notNull())
        .addPrimaryKeyConstraint('ratings_pk', ['user_id', 'list', 'season'])
        .execute();
      await db.schema.createIndex('ratings_list_season').on('ratings').columns(['list', 'season']).execute();
      // One row per rated game, for the limit per day and line-up.
      await db.schema
        .createTable('rated_games')
        .addColumn('game_id', 'text', (c) => c.primaryKey())
        .addColumn('list', 'text', (c) => c.notNull())
        .addColumn('day', 'text', (c) => c.notNull())
        .addColumn('lineup', 'text', (c) => c.notNull())
        .addColumn('rated', 'boolean', (c) => c.notNull())
        .addColumn('finished_at', 'timestamptz', (c) => c.notNull())
        .execute();
      await db.schema.createIndex('rated_games_lineup_day').on('rated_games').columns(['lineup', 'day']).execute();
      // Final season places (season badges), written when a season is closed.
      await db.schema
        .createTable('season_places')
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('list', 'text', (c) => c.notNull())
        .addColumn('season', 'text', (c) => c.notNull())
        .addColumn('place', 'integer', (c) => c.notNull())
        .addPrimaryKeyConstraint('season_places_pk', ['user_id', 'list', 'season'])
        .execute();
      await db.schema
        .createTable('closed_seasons')
        .addColumn('list', 'text', (c) => c.notNull())
        .addColumn('season', 'text', (c) => c.notNull())
        .addColumn('closed_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addPrimaryKeyConstraint('closed_seasons_pk', ['list', 'season'])
        .execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('closed_seasons').execute();
      await db.schema.dropTable('season_places').execute();
      await db.schema.dropTable('rated_games').execute();
      await db.schema.dropTable('ratings').execute();
      await db.schema.alterTable('users').dropColumn('ranking_opt_out').execute();
    },
  },
  '0006_blocks': {
    async up(db: Kysely<unknown>) {
      // Blocking (phase 3.3): never at the same public table.
      await db.schema
        .createTable('blocks')
        .addColumn('blocker_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('blocked_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addPrimaryKeyConstraint('blocks_pk', ['blocker_id', 'blocked_id'])
        .execute();
      await db.schema.createIndex('blocks_blocked').on('blocks').column('blocked_id').execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('blocks').execute();
    },
  },
  '0007_slow_and_push': {
    async up(db: Kysely<unknown>) {
      // All online tables are stored (3.4): a server restart no longer ends a game.
      await db.schema
        .createTable('online_tables')
        .addColumn('id', 'text', (c) => c.primaryKey())
        .addColumn('state', 'jsonb', (c) => c.notNull())
        .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      // Night rest of leisurely games in the player's time zone.
      await db.schema.alterTable('users').addColumn('time_zone', 'text').execute();
      // Which notifications the player wants (all on by default).
      await db.schema
        .alterTable('users')
        .addColumn('notify', 'jsonb', (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
        .execute();
      // Push subscriptions: Web Push (browser) or UnifiedPush (Android).
      await db.schema
        .createTable('push_subscriptions')
        .addColumn('endpoint', 'text', (c) => c.primaryKey())
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('kind', 'text', (c) => c.notNull())
        .addColumn('keys', 'jsonb')
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await db.schema.createIndex('push_subscriptions_user').on('push_subscriptions').column('user_id').execute();
      // Notifications held back during the night rest.
      await db.schema
        .createTable('push_queue')
        .addColumn('id', 'bigserial', (c) => c.primaryKey())
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('payload', 'jsonb', (c) => c.notNull())
        .addColumn('due_at', 'timestamptz', (c) => c.notNull())
        .execute();
      await db.schema.createIndex('push_queue_due').on('push_queue').column('due_at').execute();
      // Following (3.4): mutual followers see each other's online status.
      await db.schema
        .createTable('follows')
        .addColumn('follower_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('followed_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addPrimaryKeyConstraint('follows_pk', ['follower_id', 'followed_id'])
        .execute();
      await db.schema.createIndex('follows_followed').on('follows').column('followed_id').execute();
      await db.schema
        .alterTable('users')
        .addColumn('hide_online', 'boolean', (c) => c.notNull().defaultTo(false))
        .execute();
      // The server's VAPID key pair for Web Push (created once).
      await db.schema
        .createTable('server_keys')
        .addColumn('name', 'text', (c) => c.primaryKey())
        .addColumn('value', 'jsonb', (c) => c.notNull())
        .execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('server_keys').execute();
      await db.schema.alterTable('users').dropColumn('hide_online').execute();
      await db.schema.dropTable('follows').execute();
      await db.schema.dropTable('push_queue').execute();
      await db.schema.dropTable('push_subscriptions').execute();
      await db.schema.alterTable('users').dropColumn('notify').execute();
      await db.schema.alterTable('users').dropColumn('time_zone').execute();
      await db.schema.dropTable('online_tables').execute();
    },
  },
  '0008_push_session': {
    async up(db: Kysely<unknown>) {
      // Push subscriptions belong to the sign-in they came from (3.4.2): when that session
      // ends (sign-out, "sign out everywhere", password change, expiry), they go with it.
      await db.schema
        .alterTable('push_subscriptions')
        .addColumn('session_hash', 'text', (c) => c.references('sessions.token_hash').onDelete('cascade'))
        .execute();
      // Subscriptions from before cannot be tied to a session: switch them off (turn on again in the app).
      await db.deleteFrom('push_subscriptions' as never).execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.alterTable('push_subscriptions').dropColumn('session_hash').execute();
    },
  },
  '0009_crossplay': {
    async up(db: Kysely<unknown>) {
      // Crossplay (3.6): partner servers the operator trusts (romme-admin trust-add).
      await db.schema
        .createTable('trusted_servers')
        .addColumn('server', 'text', (c) => c.primaryKey())
        .addColumn('added_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      // Blocking players of other servers ("account-id@server").
      await db.schema
        .createTable('remote_blocks')
        .addColumn('blocker_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('blocked', 'text', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addPrimaryKeyConstraint('remote_blocks_pk', ['blocker_id', 'blocked'])
        .execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('remote_blocks').execute();
      await db.schema.dropTable('trusted_servers').execute();
    },
  },
  '0010_remote_follows': {
    // Following players of partner servers (crossplay stage 2, 3.6.0). One row per direction:
    // outgoing = this server's user follows the remote account; otherwise the remote account
    // follows this user (told by its home server, signed). Mutual = both rows.
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('remote_follows')
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('remote_id', 'text', (c) => c.notNull())
        .addColumn('outgoing', 'boolean', (c) => c.notNull())
        .addColumn('display_name', 'text', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .addPrimaryKeyConstraint('remote_follows_pk', ['user_id', 'remote_id', 'outgoing'])
        .execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('remote_follows').execute();
    },
  },
  '0011_device_sync': {
    // Device sync (3.7.0): end-to-end encrypted items of an account. The server only keeps opaque
    // data: the item id is a keyed hash, the content AES-GCM ciphertext made on the devices.
    async up(db: Kysely<unknown>) {
      await db.schema
        .createTable('sync_keys')
        .addColumn('user_id', 'text', (c) => c.primaryKey().references('users.id').onDelete('cascade'))
        // Random salt of the passphrase; also tells devices whether the sync was started anew.
        .addColumn('salt', 'text', (c) => c.notNull())
        .addColumn('iterations', 'integer', (c) => c.notNull())
        // A known text encrypted with the key: devices check the passphrase with it.
        .addColumn('check_value', 'text', (c) => c.notNull())
        .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
        .execute();
      await sql`create sequence sync_seq`.execute(db);
      await db.schema
        .createTable('sync_items')
        .addColumn('user_id', 'text', (c) => c.notNull().references('users.id').onDelete('cascade'))
        .addColumn('id', 'text', (c) => c.notNull())
        // Order of changes on this server (devices ask for everything after the last one they saw).
        .addColumn('seq', 'bigint', (c) => c.notNull())
        // Time of the change on the device (ms); the newest change wins.
        .addColumn('modified', 'bigint', (c) => c.notNull())
        .addColumn('deleted', 'boolean', (c) => c.notNull())
        .addColumn('data', 'text', (c) => c.notNull())
        .addPrimaryKeyConstraint('sync_items_pk', ['user_id', 'id'])
        .execute();
      await db.schema.createIndex('sync_items_user_seq').on('sync_items').columns(['user_id', 'seq']).execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.dropTable('sync_items').execute();
      await sql`drop sequence sync_seq`.execute(db);
      await db.schema.dropTable('sync_keys').execute();
    },
  },
  '0012_leave_online': {
    // Leave mark (3.7.1): only online games count; earlier online games are those stored by the
    // server itself (uploaded_by is null).
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('leave_events').addColumn('online', 'boolean', (c) => c.notNull().defaultTo(false)).execute();
      await sql`update leave_events l set online = true where exists (
        select 1 from games g where g.user_id = l.user_id and g.client_game_id = l.game_id and g.uploaded_by is null)`.execute(db);
    },
    async down(db: Kysely<unknown>) {
      await db.schema.alterTable('leave_events').dropColumn('online').execute();
    },
  },
  '0013_badges_public': {
    // Public badges (nightly): others see them only when the account switches it on.
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('users').addColumn('badges_public', 'boolean', (c) => c.notNull().defaultTo(false)).execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.alterTable('users').dropColumn('badges_public').execute();
    },
  },
  '0014_push_ntfy': {
    // Notifications via the ntfy app (4.5.2): the server writes those texts itself, so it needs
    // the language and the address of the web app (opened by a tap).
    async up(db: Kysely<unknown>) {
      await db.schema.alterTable('push_subscriptions').addColumn('lang', 'text').addColumn('open_url', 'text').execute();
    },
    async down(db: Kysely<unknown>) {
      await db.schema.alterTable('push_subscriptions').dropColumn('lang').dropColumn('open_url').execute();
    },
  },
};
