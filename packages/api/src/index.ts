/**
 * Shared API contract between the app and the server.
 * Both sides validate with the same schemas.
 */
import { z } from 'zod';

/** Version of the HTTP API; part of every path (`/api/v1/...`). */
export const API_VERSION = 1;
export const API_PREFIX = `/api/v${API_VERSION}`;

/** Default HTTPS port of the server (not 443, 8443 or 4443). */
export const DEFAULT_PORT = 7843;

export const RegistrationMode = z.enum(['open', 'invite', 'closed']);
export type RegistrationMode = z.infer<typeof RegistrationMode>;

export const HealthResponse = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['ok', 'unavailable']),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

/** Header with which the apps (from 1.6.0) send their version on every API request. */
export const APP_VERSION_HEADER = 'x-romme-app-version';

/** Compares "1.2.10" and "1.3.0" numerically: < 0, 0 or > 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** "1.6.0"-style version (also accepted with a "v" prefix in tags elsewhere). */
export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** Levels of computer opponents; `expert` (online only) is played by servers that report it in /info. */
export const BotLevelSchema = z.enum(['easy', 'medium', 'hard', 'expert']);
export type BotLevelSchema = z.infer<typeof BotLevelSchema>;

export const InfoResponse = z.object({
  name: z.literal('romme-server'),
  version: z.string(),
  apiVersion: z.literal(API_VERSION),
  registration: RegistrationMode,
  /** Link to the operator's privacy policy, if configured. */
  privacyUrl: z.string().url().nullable().optional(),
  /** The operator's account, if one is marked as owner (`romme-admin set-owner`). */
  owner: z.object({ displayName: z.string() }).nullable().optional(),
  /** Older apps cannot use accounts and online functions on this server (since server 1.6.0). */
  minAppVersion: z.string().optional(),
  /** Older apps work but should be updated (since server 1.6.0). */
  recommendedAppVersion: z.string().optional(),
  /** Levels of computer opponents at online tables (missing: easy, medium, hard). */
  botLevels: z.array(z.string()).optional(),
  /** ntfy server of this operator for notifications via the ntfy app (4.5.2), if configured. */
  ntfyUrl: z.string().url().nullable().optional(),
});
export type InfoResponse = z.infer<typeof InfoResponse>;

export const ErrorResponse = z.object({
  error: z.string(),
  message: z.string().optional(),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;

// ---------------------------------------------------------------------------
// Accounts and sign-in (phase 1b.2)
// ---------------------------------------------------------------------------

/**
 * Minimum password length. NIST SP 800-63B-4 requires at least 15 characters
 * for passwords used as the only authentication factor.
 */
export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MIN = 3;
export const DISPLAY_NAME_MAX = 16;

/** Account IDs look like "bako-tiru-57": two syllable groups and two digits. */
export const ACCOUNT_ID_PATTERN = /^[a-z]{4}-[a-z]{4}-\d{2}$/;
/** Recovery codes look like "ABCD-EFGH-JKLM-NPQR" (no 0/O/1/I). */
export const RECOVERY_CODE_PATTERN = /^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$/;

/** Number of user-visible characters (code points), as PostgreSQL counts them. */
export function charCount(s: string): number {
  return [...s].length;
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

export const DisplayName = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' '))
  .refine((s) => !CONTROL_CHARS.test(s), 'invalid_characters')
  .refine((s) => charCount(s) >= DISPLAY_NAME_MIN && charCount(s) <= DISPLAY_NAME_MAX, 'invalid_length');

/**
 * Comparison form of a display name, used to keep the owner's name for the
 * owner: Unicode-normalised (NFKC), lower case, common look-alike characters
 * folded (Cyrillic/Greek letters, 0→o, 1→l, …), only letters and digits kept.
 * "J0nas", "jonas!" and "ЈОNAS" all become "jonas".
 */
export function nameKey(name: string): string {
  const folded = name.normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase();
  let out = '';
  for (const ch of folded) {
    const mapped = LOOKALIKES[ch] ?? ch;
    if (/^[\p{L}\p{N}]$/u.test(mapped)) out += mapped;
  }
  return out;
}

const LOOKALIKES: Record<string, string> = {
  // digits that read as letters
  '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b',
  i: 'l', // "I"/"l"/"1" look the same in many fonts
  // Cyrillic
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'l', ј: 'j', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w',
  // Greek
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'l', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
};

/** Text that would look like the owner badge; not allowed in display names. */
export function looksLikeOwnerBadge(name: string): boolean {
  if (/[\u2713\u2714\u2611\u2705\u{1F5F8}]/u.test(name)) return true; // check marks
  const key = nameKey(name);
  return ['betrelber', 'operator', 'owner'].some((w) => key.includes(w)); // "betreiber" after i→l folding
}

export const Password = z
  .string()
  .refine((s) => charCount(s) >= PASSWORD_MIN_LENGTH, 'too_short')
  .refine((s) => charCount(s) <= PASSWORD_MAX_LENGTH, 'too_long');

/** Accepts upper case and surrounding spaces, e.g. "Bako-Tiru-57 ". */
export const AccountId = z
  .string()
  .transform((s) => s.trim().toLowerCase())
  .refine((s) => ACCOUNT_ID_PATTERN.test(s), 'invalid_account_id');

/** Accepts lower case, spaces and missing dashes, e.g. "abcd efgh jklm npqr". */
export const RecoveryCode = z
  .string()
  .transform((s) => s.toUpperCase().replace(/[^0-9A-Z]/g, ''))
  .refine((s) => s.length === 16, 'invalid_recovery_code')
  .transform((s) => s.match(/.{4}/g)!.join('-'))
  .refine((s) => RECOVERY_CODE_PATTERN.test(s), 'invalid_recovery_code');

export const Session = z.object({
  token: z.string(),
  expiresAt: z.string(),
});
export type Session = z.infer<typeof Session>;

export const RegisterRequest = z.object({ displayName: DisplayName, password: Password });
export type RegisterRequest = z.input<typeof RegisterRequest>;
export const RegisterResponse = z.object({
  accountId: z.string(),
  displayName: z.string(),
  /** Shown once; the server keeps only a hash. */
  recoveryCode: z.string(),
  session: Session,
});
export type RegisterResponse = z.infer<typeof RegisterResponse>;

export const LoginRequest = z.object({ accountId: AccountId, password: z.string().max(PASSWORD_MAX_LENGTH * 4) });
export type LoginRequest = z.input<typeof LoginRequest>;
export const LoginResponse = z.object({ session: Session });
export type LoginResponse = z.infer<typeof LoginResponse>;

export const RecoverRequest = z.object({
  accountId: AccountId,
  recoveryCode: RecoveryCode,
  newPassword: Password,
});
export type RecoverRequest = z.input<typeof RecoverRequest>;
export const RecoverResponse = z.object({
  /** The old code is used up; this new one replaces it. */
  recoveryCode: z.string(),
  session: Session,
});
export type RecoverResponse = z.infer<typeof RecoverResponse>;

export const AccountRole = z.enum(['user', 'owner']);
export type AccountRole = z.infer<typeof AccountRole>;

/** Leave mark (rulebook 8.1, 3.7.1): more than this many left online games … */
export const LEAVE_MARK_LIMIT = 6;
/** … in this many months. */
export const LEAVE_MARK_MONTHS = 3;

export const MeResponse = z.object({
  accountId: z.string(),
  displayName: z.string(),
  createdAt: z.string(),
  /** 'owner' = the server's operator (verified badge). Older servers do not send it. */
  role: AccountRole.default('user'),
  /** Not shown in the rankings (phase 3.2); the rating still runs. */
  rankingOptOut: z.boolean().default(false),
  /** Online status shown to nobody (3.4). */
  hideOnline: z.boolean().default(false),
  /** Left online games in the last LEAVE_MARK_MONTHS months, and whether others see the mark (3.7.1). */
  leftGames: z.number().int().min(0).default(0),
  leaverMark: z.boolean().default(false),
  /** Others see the badges (nightly). */
  badgesPublic: z.boolean().default(false),
});
export type MeResponse = z.infer<typeof MeResponse>;

// ---------------------------------------------------------------------------
// Rankings (phase 3.2)
// ---------------------------------------------------------------------------

export const RankingListSchema = z.enum(['standard', 'robber', 'house']);
/** "all" or a season like "2026-Q4". */
export const RankingSeason = z.string().regex(/^(all|\d{4}-Q[1-4])$/);

export const RankingEntry = z.object({
  place: z.number().int(),
  accountId: z.string(),
  displayName: z.string(),
  role: AccountRole,
  value: z.number().int(),
  games: z.number().int(),
  /** Season badges (all lists). */
  seasonWins: z.number().int(),
  podiums: z.number().int(),
  /** Reached badge levels, only for accounts that show their badges (nightly). */
  badges: z.number().int().optional(),
});

/** Badges of an account that shows them publicly (nightly). */
export const PublicBadgesResponse = z.object({
  accountId: z.string(),
  displayName: z.string(),
  badges: z.array(z.object({ id: z.string(), tiers: z.array(z.number()), value: z.number(), reached: z.number() })),
});
export type PublicBadgesResponse = z.infer<typeof PublicBadgesResponse>;
export type RankingEntry = z.infer<typeof RankingEntry>;

export const RankingResponse = z.object({
  list: RankingListSchema,
  season: z.string(),
  currentSeason: z.string(),
  /** Seasons with rated games in this list, newest first. */
  seasons: z.array(z.string()),
  /** Rated games before a player is listed. */
  rankedAfter: z.number().int(),
  /** The top 100. */
  entries: z.array(RankingEntry),
  /** Own standing; null without a rated game in this list and season. */
  me: z
    .object({
      value: z.number().int(),
      games: z.number().int(),
      place: z.number().int().nullable(),
      provisional: z.boolean(),
      optedOut: z.boolean(),
      inactive: z.boolean(),
    })
    .nullable(),
});
export type RankingResponse = z.infer<typeof RankingResponse>;

export const UpdateRankingRequest = z.object({ optOut: z.boolean() });
export type UpdateRankingRequest = z.input<typeof UpdateRankingRequest>;

export const UpdateMeRequest = z.object({ displayName: DisplayName });
export type UpdateMeRequest = z.input<typeof UpdateMeRequest>;

export const ChangePasswordRequest = z.object({
  currentPassword: z.string().max(PASSWORD_MAX_LENGTH * 4),
  newPassword: Password,
});
export type ChangePasswordRequest = z.input<typeof ChangePasswordRequest>;

/** Error codes returned as `{ "error": "<code>" }`. */
export type ErrorCode =
  | 'not_found'
  | 'validation_failed'
  | 'registration_closed'
  | 'registration_invite_only'
  | 'invalid_credentials'
  | 'name_reserved'
  | 'app_outdated'
  | 'not_your_game'
  | 'join_invalid'
  | 'join_own_game'
  | 'blocked'
  | 'follow_limit'
  | 'not_trusted'
  | 'crossplay_off'
  | 'server_unreachable'
  | 'sync_exists'
  | 'sync_reset'
  | 'sync_full'
  | 'unauthorized'
  | 'rate_limited'
  | 'internal_error';

// ---------------------------------------------------------------------------
// Data protection (phase 1b.4): export and account deletion
// ---------------------------------------------------------------------------

/** Deleting the account requires the password once more. */
export const DeleteAccountRequest = z.object({ password: z.string().max(PASSWORD_MAX_LENGTH * 4) });
export type DeleteAccountRequest = z.input<typeof DeleteAccountRequest>;

/** Everything the server stores about an account (GDPR Art. 15/20), without secrets. */
export const ExportResponse = z.object({
  format: z.literal('romme-account-export'),
  formatVersion: z.literal(1),
  exportedAt: z.string(),
  server: z.object({ name: z.literal('romme-server'), version: z.string() }),
  account: z.object({
    accountId: z.string(),
    displayName: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    role: AccountRole.optional(),
    /** Badges shown to others (nightly). */
    badgesPublic: z.boolean().optional(),
  }),
  sessions: z.array(
    z.object({ createdAt: z.string(), lastUsedAt: z.string(), expiresAt: z.string(), current: z.boolean() }),
  ),
  leaveEvents: z.array(z.object({ gameId: z.string(), leftAt: z.string(), online: z.boolean().optional() })),
  /** Summaries of finished games (statistics, from 2.3.0). */
  games: z.array(z.unknown()).optional(),
  /** Ratings per list and season, season places and the opt-out (from 3.1.0). */
  ranking: z
    .object({
      optOut: z.boolean(),
      ratings: z.array(
        z.object({ list: z.string(), season: z.string(), mu: z.number(), sigma: z.number(), value: z.number(), games: z.number(), lastGameAt: z.string() }),
      ),
      seasonPlaces: z.array(z.object({ list: z.string(), season: z.string(), place: z.number() })),
      ratedGames: z.array(z.object({ gameId: z.string(), list: z.string(), day: z.string(), rated: z.boolean() })),
    })
    .optional(),
  /** Blocked accounts (from 3.2.0). */
  blocks: z.array(z.object({ accountId: z.string(), displayName: z.string(), since: z.string() })).optional(),
  /** Following (from 3.3.0). */
  follows: z.unknown().optional(),
  /** Notification settings and push subscriptions (from 3.3.0). */
  notifications: z.unknown().optional(),
  /** Device sync (from 3.7.0): only encrypted data – readable with the sync passphrase only. */
  sync: z.unknown().optional(),
  notStored: z.array(z.string()),
});
export type ExportResponse = z.infer<typeof ExportResponse>;

// ---------------------------------------------------------------------------
// Statistics (phase 2.6): game summaries and personal statistics
// ---------------------------------------------------------------------------

const Iso = z.string().max(40);
const MeldStat = z.object({ kind: z.enum(['run', 'set']), length: z.number().int().min(1).max(110) });
const RoundPlayer = z.object({
  points: z.number().int().min(0).max(100_000),
  cardsLeft: z.array(z.number().int().min(0).max(109)).max(110),
  turns: z.number().int().min(0).max(10_000),
  drawPile: z.number().int().min(0).max(10_000),
  drawDiscard: z.number().int().min(0).max(10_000),
  jokersLaid: z.number().int().min(0).max(110),
  jokersSwapped: z.number().int().min(0).max(110),
  jokersDiscarded: z.number().int().min(0).max(110),
  melds: z.array(MeldStat).max(110),
});

/** What the app uploads for a finished game (see @romme/core summarizeGame). */
export const GameSummarySchema = z.object({
  formatVersion: z.literal(1),
  gameId: z.string().min(1).max(64),
  startedAt: Iso,
  finishedAt: Iso,
  ruleSet: z.string().min(1).max(300),
  players: z
    .array(
      z.object({
        accountId: z.string().max(20).nullable(),
        guest: z.number().int().min(1).max(8).nullable(),
        place: z.number().int().min(1).max(8),
        total: z.number().int().min(0).max(1_000_000),
        left: z.boolean(),
        /** A computer opponent (3.8.0). */
        bot: BotLevelSchema.optional(),
      }),
    )
    .min(2)
    .max(8),
  rounds: z
    .array(
      z.object({
        contract: z.string().max(20),
        isHand: z.boolean(),
        winner: z.number().int().min(0).max(7).nullable(),
        instantHand: z.boolean(),
        startedAt: Iso.optional(),
        endedAt: Iso.optional(),
        players: z.array(RoundPlayer.nullable()).max(8),
      }),
    )
    .max(40),
  falseChallenges: z.array(z.number().int().min(0).max(10_000)).max(8),
});
export type GameSummaryInput = z.infer<typeof GameSummarySchema>;

/** Answer to an upload: badges reached by this game. */
export const UploadGameResponse = z.object({
  stored: z.boolean(),
  newBadges: z.array(z.object({ id: z.string(), reached: z.number(), tiers: z.array(z.number()) })),
});
export type UploadGameResponse = z.infer<typeof UploadGameResponse>;

export const StatsPeriod = z.enum(['all', 'year', '3months']);

// ---------------------------------------------------------------------------
// Online play (phase 3.1): WebSocket protocol at /api/v1/live
// ---------------------------------------------------------------------------

export const LIVE_PATH = `${API_PREFIX}/live`;
/** Online tables: 2–6 players (plan, phase 3). */
export const ONLINE_MAX_PLAYERS = 6;
export const ONLINE_TIMER_DEFAULT = 60;
/** A player who is away this long, or misses this many turns in a row, has left (rulebook 8.1). */
export const ONLINE_AWAY_MINUTES = 5;
export const ONLINE_MISSED_TURNS = 3;

/** Quick messages (only the key is sent; each app shows it in its language). */
/** Public lobby (3.3). */
export const LOBBY_LIMITS = {
  /** Own public tables at once. */
  ownPublic: 1,
  /** Seats at live tables at once (waiting or playing). */
  seats: 3,
  /** Seats at leisurely tables at once (3.4). */
  slowSeats: 10,
  /** A waiting room without a start is closed after this many minutes. */
  waitingMinutes: 30,
  /** The host has no connection this long: the next player becomes host. */
  hostAwayMinutes: 2,
} as const;

/** A table in the public lobby. */
export interface LobbyTable {
  id: string;
  hostName: string;
  hostRole: 'user' | 'owner';
  players: number;
  maxPlayers: number;
  /** Ranking list the game counts for. */
  list: 'standard' | 'robber' | 'house';
  timerSeconds: number;
  options: Record<string, boolean | number>;
  autoStart: number | null;
  mode: 'live' | 'slow';
  /** Hours per turn for leisurely tables. */
  turnHours: number | null;
  minValue: number | null;
  maxValue: number | null;
  /** Average shown ranking value of the seated players in that list (all-time), null without ratings. */
  avgValue: number | null;
  createdAt: string;
  /** Crossplay (3.6): the partner server the table lives on ("host:port"); absent for own tables. */
  server?: string;
  /** The host often leaves games (3.7.1). */
  hostLeaver?: boolean;
}

// ---------------------------------------------------------------------------
// Notifications (phase 3.4)
// ---------------------------------------------------------------------------

/** Kinds of notifications; each can be switched off. */
export const NOTIFY_KINDS = ['turn', 'started', 'finished', 'warn', 'invite', 'match'] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number];
export type NotifySettings = Record<NotifyKind, boolean>;

const HttpsUrl = z.string().url().max(1000).refine((u) => u.startsWith('https://'), 'https only');

/** Topics of the ntfy app (4.5.2): long random names, as only who knows the name can read them. */
export const NTFY_TOPIC_PATTERN = /^[A-Za-z0-9_-]{24,64}$/;

/**
 * Web Push (browser), UnifiedPush (Android) or – since 4.5.2 – a topic on the operator's
 * ntfy server (`endpoint` = ntfy URL + "/" + topic), shown by the ntfy app (e.g. on iPhone).
 * ntfy messages are written by the server, so they carry the language and the app's address.
 */
export const PushSubscriptionRequest = z.discriminatedUnion('kind', [
  z.object({
    kind: z.enum(['webpush', 'unifiedpush']),
    endpoint: HttpsUrl,
    keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  }),
  z.object({
    kind: z.literal('ntfy'),
    endpoint: HttpsUrl,
    lang: z.enum(['de', 'en']),
    /** Address of the web app; tapping the notification opens it. */
    openUrl: HttpsUrl.optional(),
  }),
]);
export type PushSubscriptionRequest = z.input<typeof PushSubscriptionRequest>;

export { PUSH_TEXTS, pushText } from './push-texts';

// ---------------------------------------------------------------------------
// Following (phase 3.4)
// ---------------------------------------------------------------------------

export const MAX_FOLLOWS = 200;

export interface FollowEntry {
  accountId: string;
  displayName: string;
  /** Both follow each other. */
  mutual: boolean;
}
export interface FollowsResponse {
  following: FollowEntry[];
  followers: FollowEntry[];
}

/** Live: seconds per turn to choose in the search; leisurely: SLOW_TURN_HOURS. */
export const SEARCH_LIVE_TURNS = [30, 60, 90, 120] as const;

/** One's own search state (3.5). */
export interface SearchState {
  status: 'idle' | 'searching' | 'found' | 'locked';
  /** While searching: what and since when; the current value range (null = any). */
  request?: {
    list: 'standard' | 'robber';
    mode: 'live' | 'slow';
    counts: number[];
    turn: number;
    anyTime: boolean;
    partners?: boolean;
    /** 3.9.0: computer opponents fill up. */
    bots?: BotLevelSchema;
  };
  since?: string;
  range?: number | null;
  /** Found: accept until the deadline. */
  match?: {
    id: string;
    deadline: string;
    turn: number;
    players: { userId: string; name: string; accepted: boolean }[];
    /** Computer opponents that fill the table (3.9.0). */
    bots?: number;
  };
  lockedUntil?: string;
}

/** A group for the search (3.5). */
export interface PartyState {
  id: string;
  founderId: string;
  members: { userId: string; name: string }[];
  invited: string[];
}

/** A mutual friend's status (live over the socket). */
export interface FriendStatus {
  accountId: string;
  displayName: string;
  status: 'offline' | 'online' | 'waiting' | 'playing';
  /** A table the viewer may sit down at (public or invited, not full). */
  tableId: string | null;
  /** Crossplay (3.6): the friend's home server, where that table lives; absent for own friends. */
  server?: string;
  /** Often leaves games (3.7.1). */
  leaver?: boolean;
}

/** How often the server measures each connection's round-trip time (ping). */
export const LIVE_PING_INTERVAL_MS = 5000;

export const QUICK_MESSAGES = [
  'hello', 'goodLuck', 'goodGame', 'congrats', 'thanks', 'sorry', 'wait', 'back', 'ohNo', 'close', 'again', 'bye',
  'jokerMine', 'thatWasMine', 'almostOut', 'niceMove', 'lucky', 'notMyDay',
] as const;
export const QUICK_EMOJIS = ['👍', '👏', '😄', '😅', '😮', '🤔', '😢', '😎', '🎉', '🃏', '⏳', '🙈'] as const;

const TableId = z.string().min(1).max(40);
const CardIdSchema = z.number().int().min(0).max(109);
const TurnSchema = z.object({
  actions: z
    .array(
      z.discriminatedUnion('type', [
        z.object({
          type: z.literal('meld'),
          meld: z.object({
            kind: z.enum(['run', 'set']),
            cards: z.array(CardIdSchema).min(1).max(20),
            jokerSuits: z.record(z.string(), z.enum(['clubs', 'spades', 'hearts', 'diamonds'])).optional(),
          }),
        }),
        z.object({
          type: z.literal('layoff'),
          layoff: z.object({
            meldId: z.string().max(20),
            cards: z.array(CardIdSchema).min(1).max(20),
            atStart: z.boolean().optional(),
            jokerSuits: z.record(z.string(), z.enum(['clubs', 'spades', 'hearts', 'diamonds'])).optional(),
          }),
        }),
        z.object({ type: z.literal('swap'), swap: z.object({ meldId: z.string().max(20), joker: CardIdSchema, card: CardIdSchema }) }),
        z.object({ type: z.literal('take'), take: z.object({ meldId: z.string().max(20), cards: z.array(CardIdSchema).min(1).max(20) }) }),
      ]),
    )
    .max(40),
  discard: CardIdSchema,
});

/** Messages from the app to the server. */
export const LiveClientMessage = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('auth'),
    /** Own account on this server … */
    token: z.string().min(1).max(200).optional(),
    /** … or a pass of the player's home server (crossplay, 3.6). */
    pass: z.string().min(1).max(2000).optional(),
    appVersion: z.string().max(20).optional(),
    /** IANA time zone of the device (night rest for leisurely games, 3.4). */
    timeZone: z.string().max(64).optional(),
  }),
  z.object({
    t: z.literal('create'),
    options: z.record(z.string(), z.union([z.boolean(), z.number()])).optional(),
    timerSeconds: z.number().int().min(15).max(300).optional(),
    /** Shown in the public lobby (3.3). */
    public: z.boolean().optional(),
    /** Start by itself at this many players once everyone is ready (3.3). */
    autoStart: z.number().int().min(2).max(6).nullable().optional(),
    /** 'slow': hours or days per turn (3.4). */
    mode: z.enum(['live', 'slow']).optional(),
    turnHours: z.number().int().min(1).max(72).optional(),
    /** Public tables (3.5): only players in this value range. */
    minValue: z.number().int().min(-100000).max(100000).nullable().optional(),
    maxValue: z.number().int().min(-100000).max(100000).nullable().optional(),
  }),
  /** Automatic search (3.5): alone or as the founder of a group. */
  z.object({
    t: z.literal('search'),
    list: z.enum(['standard', 'robber']),
    mode: z.enum(['live', 'slow']),
    counts: z.array(z.number().int().min(2).max(6)).min(1).max(5),
    turn: z.number().int().min(1).max(300),
    anyTime: z.boolean(),
    /** Crossplay (3.6): also search on partner servers (off by default; such games are not rated). */
    partners: z.boolean().optional(),
    /** 3.9.0: fill up with computer opponents of this level if nobody comes. */
    bots: BotLevelSchema.optional(),
  }),
  z.object({ t: z.literal('cancelSearch') }),
  z.object({ t: z.literal('accept'), matchId: z.string().max(40) }),
  z.object({ t: z.literal('decline'), matchId: z.string().max(40) }),
  /** Groups for the search (3.5): up to 3 mutual friends. */
  z.object({ t: z.literal('partyCreate') }),
  z.object({ t: z.literal('partyInvite'), userId: z.string().min(1).max(300) }),
  z.object({ t: z.literal('partyJoin'), partyId: z.string().max(40) }),
  z.object({ t: z.literal('partyLeave') }),
  z.object({ t: z.literal('join'), code: z.string().min(1).max(20) }),
  /** Public lobby (3.3): receive the list of open tables live (on) or stop (off). */
  z.object({ t: z.literal('lobby'), on: z.boolean() }),
  /** Take a seat at a public table from the lobby. */
  z.object({ t: z.literal('sit'), tableId: TableId }),
  z.object({ t: z.literal('ready'), tableId: TableId, ready: z.boolean() }),
  /** Friends (3.4): receive the mutual friends' status live (on) or stop (off). */
  z.object({ t: z.literal('friends'), on: z.boolean() }),
  /** Invite a mutual friend to one's table (before the start). */
  z.object({ t: z.literal('invite'), tableId: TableId, userId: z.string().min(1).max(300) }),
  /** Host only, before the start. */
  z.object({ t: z.literal('kick'), tableId: TableId, userId: z.string().min(1).max(300) }),
  /** Host only, before the start (3.9.0): a computer opponent takes a free seat, or gets another level. */
  z.object({ t: z.literal('addBot'), tableId: TableId, level: BotLevelSchema }),
  z.object({ t: z.literal('botLevel'), tableId: TableId, botId: z.string().min(1).max(40), level: BotLevelSchema }),
  z.object({
    t: z.literal('settings'),
    tableId: TableId,
    public: z.boolean().optional(),
    autoStart: z.number().int().min(2).max(6).nullable().optional(),
    minValue: z.number().int().min(-100000).max(100000).nullable().optional(),
    maxValue: z.number().int().min(-100000).max(100000).nullable().optional(),
  }),
  z.object({ t: z.literal('open'), tableId: TableId }),
  z.object({ t: z.literal('start'), tableId: TableId }),
  z.object({ t: z.literal('leave'), tableId: TableId }),
  z.object({ t: z.literal('draw'), tableId: TableId, source: z.enum(['pile', 'discard']) }),
  z.object({ t: z.literal('turn'), tableId: TableId, turn: TurnSchema }),
  z.object({ t: z.literal('quick'), tableId: TableId, key: z.string().max(20) }),
  z.object({ t: z.literal('ping') }),
  /** Answer to the server's ping (round-trip time, shown to everyone at the table). */
  z.object({ t: z.literal('pong'), id: z.number().int().min(0) }),
]);
export type LiveClientMessage = z.infer<typeof LiveClientMessage>;

// ---------------------------------------------------------------------------
// Device sync (3.7.0): end-to-end encrypted, the server only stores opaque data
// ---------------------------------------------------------------------------

/** PBKDF2 iterations the app uses (OWASP: 600,000 for PBKDF2-HMAC-SHA256). */
export const SYNC_ITERATIONS = 600_000;
/** Items per account at most (games, rulebook games, settings, deleted marks). */
export const MAX_SYNC_ITEMS = 10_000;
/** Size of one encrypted item at most (base64 text). */
export const MAX_SYNC_DATA = 1_000_000;
/** Items per upload at most. */
export const MAX_SYNC_BATCH = 100;

const B64 = z.string().regex(/^[A-Za-z0-9+/=_-]*$/);
const SyncSalt = B64.min(16).max(64);

/** The passphrase parameters (no secret): salt, iterations and an encrypted check value. */
export const SyncKeyInfo = z.object({
  salt: SyncSalt,
  iterations: z.number().int().min(1).max(10_000_000),
  check: B64.min(16).max(512),
});
export type SyncKeyInfo = z.infer<typeof SyncKeyInfo>;

export const SyncItem = z.object({
  /** Keyed hash of the item name (base64url). */
  id: B64.min(16).max(64),
  /** Time of the change on the device (ms since 1970); the newest change wins. */
  modified: z.number().int().min(0).max(8_640_000_000_000_000),
  deleted: z.boolean(),
  /** AES-GCM ciphertext (base64). */
  data: B64.max(MAX_SYNC_DATA),
});
export type SyncItem = z.infer<typeof SyncItem>;

export const SyncPushRequest = z.object({
  /** The salt the device knows: if the sync was started anew meanwhile, the server refuses. */
  salt: SyncSalt,
  items: z.array(SyncItem).max(MAX_SYNC_BATCH),
});
export type SyncPushRequest = z.input<typeof SyncPushRequest>;

export const SyncPushResponse = z.object({
  accepted: z.array(z.string()),
  /** Items where the server holds a newer change (the device takes these). */
  newer: z.array(SyncItem.extend({ seq: z.number() })),
});
export type SyncPushResponse = z.infer<typeof SyncPushResponse>;

export const SyncPullResponse = z.object({
  items: z.array(SyncItem.extend({ seq: z.number() })),
  /** Highest seq in this answer (or the one asked for). */
  next: z.number(),
  more: z.boolean(),
});
export type SyncPullResponse = z.infer<typeof SyncPullResponse>;
