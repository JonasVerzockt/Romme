import { alert as alertNow, type AlertKind } from './alerts';
import { arrangeHand, moveCard, rememberOrder, type HandOrder, type HandSort } from './handOrder';
import { deleteMusic, downloadMusic, fetchManifest, music, storedManifest, type MusicTrack } from './music';
import { play, type RoundDef, type ScoreGame } from '@romme/core';
import { isLanguageChoice, resolveLanguage, translate, type Language, type LanguageChoice, type MessageKey, type Params } from '@romme/i18n';
import { ApiError, LiveConnection, RommeClient, type LiveServerMessage } from '@romme/client';
import { compareCompat, MIN_SERVER_VERSION, type Compat } from './compat';
import { fetchReleases, findUpdate, isCheckDue, type AvailableUpdate } from '@romme/updates';
import type { Settings, Store, StoredAccount } from '@romme/storage';
import { DeviceSync, SyncError, trackedStore, type SyncKind, type SyncStatus } from './sync';

export type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'game'; id: string }
  | { name: 'round'; id: string; roundIndex: number }
  | { name: 'result'; id: string }
  | { name: 'rules' }
  | { name: 'about' }
  | { name: 'notices' }
  | { name: 'settings' }
  | { name: 'auth'; mode?: 'login' | 'register' | 'recover' }
  | { name: 'account' }
  | { name: 'credentials'; accountId: string; recoveryCode: string; isNew: boolean }
  | { name: 'playSetup' }
  | { name: 'stats' }
  | { name: 'rankings' }
  | { name: 'friends' }
  | { name: 'join'; code?: string }
  | { name: 'online'; code?: string }
  /** A table link of this server opened without an account here (3.6.0). */
  | { name: 'tableLink'; code: string; link: string }
  | { name: 'onlineTable'; id: string }
  | { name: 'play'; id: string };

/** An online table as the server shows it to this player (see server/src/live/tables.ts). */
export interface OnlineTable {
  id: string;
  code: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  seats: { userId: string; name: string; connected: boolean; left: boolean; ready?: boolean; leaver?: boolean; bot?: play.BotLevel }[];
  public?: boolean;
  autoStart?: number | null;
  mode?: 'live' | 'slow';
  turnHours?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  matched?: boolean;
  timerSeconds: number;
  options: Partial<import('@romme/core').RuleOptions>;
  deadline: string | null;
  /** 4.0.3: after someone went out the table stays visible until then (older servers: absent). */
  reviewUntil?: string | null;
  game: null | {
    roundIndex: number;
    totalRounds: number;
    contract: string | null;
    dealer: string | null;
    current: string | null;
    phase: 'draw' | 'play' | 'over' | 'finished';
    hand: number[];
    handSizes: Record<string, number>;
    cameOut: Record<string, boolean>;
    melds: play.Meld[];
    discardTop: number | null;
    drawPileSize: number;
    /** Number of the next meld the server creates (meld ids are `m<n>`). */
    nextMeldNo?: number;
    /** The card this player just drew (only during their own turn). */
    lastDrawn?: number | null;
    /** 4.3.0: the last moves (older servers: absent). */
    feed?: play.FeedEntry[];
    results: { winnerId: string | null; points: Record<string, number> }[];
    standings: play.PlayStanding[];
    lastRound: { winnerId: string | null; instantHand: boolean; points: Record<string, number> } | null;
  };
}

/** How this installation gets new versions (null: the web version, which updates itself). */
export interface PlatformUpdates {
  /** Release file that fits this installation, e.g. /\.apk$/. */
  assetPattern: RegExp;
  /** Installs the update inside the app and restarts (AppImage). Throws on failure. */
  install?: (update: AvailableUpdate) => Promise<void>;
  /** Terminal command that installs the downloaded file (.deb/.rpm). */
  installCommand?: (fileName: string) => string;
  /** Offer Obtainium (Android). */
  obtainium?: boolean;
}

/** A push subscription for the server (Web Push or UnifiedPush). */
export interface PushRegistration {
  kind: 'webpush' | 'unifiedpush';
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * Notifications (3.4): Web Push in the browser, UnifiedPush in the Android app.
 * `subscribe` throws Error('denied' | 'no_distributor' | 'unsupported').
 */
export interface PlatformPush {
  kind: 'webpush' | 'unifiedpush';
  subscribe(vapidPublicKey: string): Promise<PushRegistration>;
  unsubscribe(): Promise<string | null>;
  /** The table of a tapped notification, once. */
  takeOpenTable?(): Promise<string | null>;
}

/** Native or browser functions the UI needs; provided by the host app. */
export interface Platform {
  /** Where the app runs. */
  kind: 'android' | 'web' | 'linux';
  updates: PlatformUpdates | null;
  /** Opens a link outside the app (browser, other apps such as Obtainium). */
  openExternal(url: string): Promise<void>;
  /** Copies text; returns false if not possible. */
  copyText(text: string): Promise<boolean>;
  /** Opens the share sheet; null if the platform cannot share. */
  shareText: ((title: string, text: string) => Promise<boolean>) | null;
  /** Saves (browser: downloads) or shares a JSON file; returns false on failure/cancel. */
  saveJsonFile(fileName: string, json: string): Promise<boolean>;
  /** Notifications; missing where not possible (Linux app). */
  push?: PlatformPush;
  /** Why there is no `push` in this browser: iPhone/iPad outside the home screen, or a browser without Web Push. */
  pushMissing?: 'ios-home-screen' | 'browser';
  /** Native alert tone and vibration (Android app); otherwise the browser APIs are used. */
  alert?(kind: AlertKind, opts: { vibrate: boolean; sound: boolean }): void;
}

export interface AppConfig {
  store: Store;
  /** false if data cannot be kept (no IndexedDB). */
  persistent: boolean;
  /** Rulebook as ready-made HTML per language. */
  rulesHtml: Record<Language, string>;
  version: string;
  sourceUrl: string;
  language: Language;
  /** What the user picked; 'auto' follows the device's language (4.1.0). */
  languageChoice?: LanguageChoice;
  /** Server address used when the user has not chosen one (may be empty). */
  defaultServerUrl: string;
  platform: Platform;
}

/** 'four' = colour-blind mode: Okabe–Ito colours for the whole app (styles.css, :root[data-cvd]). */
function applyColorMode(colors: 'classic' | 'four') {
  if (typeof document === 'undefined') return;
  if (colors === 'four') document.documentElement.dataset.cvd = 'on';
  else delete document.documentElement.dataset.cvd;
}

/** The device's preferred languages (browser, Android WebView, desktop WebView). */
export function systemLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Central UI state. Screens get it via props; no global singletons. */
export class AppState {
  lang = $state<Language>('en');
  /** 'auto' (device language, else English) or a language the user picked. */
  langChoice = $state<LanguageChoice>('auto');
  stack = $state.raw<Screen[]>([{ name: 'home' }]);
  games = $state.raw<ScoreGame[]>([]);
  /** Games played by the rulebook (phase 2). */
  plays = $state.raw<play.PlayGame[]>([]);
  cardColors = $state<'classic' | 'four'>('classic');
  cardFaces = $state<'own' | 'classic'>('own');
  handSort = $state<HandSort>('suit');
  handOrders = $state<HandOrder[]>([]);
  error = $state<string | null>(null);
  /** Positive confirmation shown at the top (e.g. "account deleted"). */
  notice = $state<string | null>(null);
  /** 4.0.0: number of local games (played without an account) offered to the account after sign-in. */
  claimOffer = $state(0);
  /** Newer app version found by the update check (Android). */
  update = $state.raw<AvailableUpdate | null>(null);
  updateDismissed = $state(false);
  /** How this app and the chosen server fit together (null: not checked or unreachable). */
  compat = $state.raw<Compat | null>(null);
  readonly minServerVersion = MIN_SERVER_VERSION;
  /** An in-app update (AppImage) is being downloaded and installed. */
  updateInstalling = $state(false);
  betaUpdates = $state(false);
  /** Set by the web host when a new version was loaded in the background. */
  webUpdateReady = $state(false);
  serverUrl = $state('');
  /** The user chose a server (settings) – otherwise the start screen offers the public list (3.6.0). */
  serverChosen = $state(false);
  account = $state.raw<StoredAccount | null>(null);

  /** The device's store; changes are told to the device sync (3.7.0). */
  readonly store: Store;
  readonly sync: DeviceSync;
  syncStatus = $state.raw<SyncStatus>({ on: false, busy: false, error: null, lastSync: null });

  constructor(readonly config: AppConfig) {
    this.lang = config.language;
    this.langChoice = config.languageChoice ?? 'auto';
    // The device language changed while the app runs: follow it when set to automatic.
    if (typeof window !== 'undefined') {
      window.addEventListener('languagechange', () => {
        if (this.langChoice === 'auto') this.showLanguage(resolveLanguage('auto', systemLanguages()));
      });
    }
    this.serverUrl = config.defaultServerUrl;
    this.sync = new DeviceSync({
      store: config.store,
      client: () => (this.account ? this.client(this.account.serverUrl) : null),
      account: () => (this.account ? { serverUrl: this.account.serverUrl, accountId: this.account.accountId } : null),
      applied: (kinds) => this.reloadSynced(kinds),
      status: (st) => (this.syncStatus = st),
    });
    this.store = trackedStore(config.store, (name) => this.sync.changed(name));
  }

  /** Turns the device sync on with the passphrase; returns an error key or null. */
  async enableSync(passphrase: string, restart = false): Promise<string | null> {
    try {
      if (restart) await this.sync.restart(passphrase);
      else await this.sync.enable(passphrase);
      return null;
    } catch (err) {
      if (err instanceof SyncError) return err.message;
      return this.errorText(err);
    }
  }

  /** Items from another device arrived: show them. */
  private async reloadSynced(kinds: Set<SyncKind>): Promise<void> {
    if (kinds.has('games')) this.games = await this.store.listGames();
    if (kinds.has('plays')) this.plays = await this.store.listPlays();
    if (kinds.has('settings')) {
      const s = await this.store.getSettings();
      this.applySettings(s);
      // The choice travels, not the detected language: 'auto' stays automatic on each device.
      const choice: LanguageChoice = isLanguageChoice(s.language) ? s.language : 'auto';
      if (choice !== this.langChoice) {
        this.langChoice = choice;
        this.showLanguage(resolveLanguage(choice, systemLanguages()));
      }
    }
  }

  /** API client for the current server (with the token if signed in there). */
  client(serverUrl = this.serverUrl): RommeClient {
    const token = this.account && this.account.serverUrl === serverUrl ? this.account.token : null;
    return new RommeClient({ baseUrl: serverUrl, token, appVersion: this.config.version });
  }

  /** Maps an error to a user-facing text. */
  errorText = (err: unknown): string => {
    const code = err instanceof ApiError ? err.code : 'unknown';
    // The server refused this app: show the update banner too.
    if (code === 'app_outdated') void this.checkServer();
    const key = `error.${code}` as MessageKey;
    const text = this.t(key);
    return text === key ? this.t('error.unknown', { code }) : text;
  };

  private async updateSettings(patch: Partial<Settings>): Promise<void> {
    const s = await this.store.getSettings();
    const next: Settings = { ...s, ...patch };
    for (const k of Object.keys(patch) as (keyof Settings)[]) if (patch[k] === undefined) delete next[k];
    await this.store.saveSettings(next);
  }

  async setServerUrl(url: string): Promise<void> {
    this.serverUrl = url;
    this.serverChosen = true;
    this.compat = null;
    await this.updateSettings({ serverUrl: url });
    void this.checkServer(url);
  }

  async setAccount(account: StoredAccount | null): Promise<void> {
    // Signing out or switching accounts (3.4.2): this device must not keep getting the old
    // account's notifications. Removed on the server while the old sign-in still works (when it
    // no longer does, the server dropped the subscription with the session anyway).
    if (this.pushEndpoint && this.account && (!account || account.accountId !== this.account.accountId)) {
      await this.disablePush().catch(() => {});
    }
    if (this.ntfyEndpoint && this.account && (!account || account.accountId !== this.account.accountId)) {
      await this.disableNtfy().catch(() => {});
    }
    const signedIn = !this.account && !!account;
    // Device sync belongs to the account: off when signing out or switching (3.7.0).
    if (this.sync.on && (!account || account.accountId !== this.account?.accountId || account.serverUrl !== this.account?.serverUrl)) {
      await this.sync.disable();
    }
    if (!account || account.token !== this.account?.token) this.stopLive();
    this.account = account;
    await this.updateSettings({ account: account ?? undefined });
    if (signedIn) {
      this.claimOffer = this.claimableGames().length;
      void this.uploadFinishedGames();
    }
  }

  /** Games played on this device without an account (seat marked `me`, 3.8.0), not practice. */
  claimableGames(): play.PlayGame[] {
    return this.plays.filter(play.isClaimable);
  }

  /**
   * 4.0.0: the person takes their local games into the account (asked after registering or
   * signing in). Their seat gets the account, so finished games go into the account's
   * statistics (never into the ranking: games against computer opponents cannot be checked).
   */
  async claimLocalGames(take: boolean): Promise<void> {
    const acc = this.account;
    this.claimOffer = 0;
    if (!take || !acc) return;
    let n = 0;
    for (const g of this.claimableGames()) {
      await this.savePlay({ ...play.claimGame(g, acc.accountId, acc.serverUrl, acc.displayName), updatedAt: new Date().toISOString() });
      n++;
    }
    this.notice = n === 1 ? this.t('claim.doneOne') : this.t('claim.done', { n });
    await this.uploadFinishedGames();
  }

  get screen(): Screen {
    return this.stack[this.stack.length - 1]!;
  }

  t = (key: MessageKey, params?: Params): string => translate(this.lang, key, params);

  roundName = (round: RoundDef | undefined): string => {
    if (!round) return '';
    return round.contract ? this.t(`contract.${round.contract}`) : (round.customName ?? '');
  };

  newId = newId;

  go(screen: Screen): void {
    this.stack = [...this.stack, screen];
  }

  replace(screen: Screen): void {
    this.stack = [...this.stack.slice(0, -1), screen];
  }

  home(): void {
    this.stack = [{ name: 'home' }];
  }

  /** Returns false when there is nothing to go back to (app may close). */
  back(): boolean {
    if (this.stack.length <= 1) return false;
    this.stack = this.stack.slice(0, -1);
    return true;
  }

  game(id: string): ScoreGame | undefined {
    return this.games.find((g) => g.id === id);
  }

  async load(): Promise<void> {
    this.games = await this.store.listGames();
    this.plays = await this.store.listPlays();
    const s = await this.store.getSettings();
    this.applySettings(s);
    this.pushEndpoint = s.pushEndpoint ?? null;
    this.ntfyEndpoint = s.ntfyEndpoint ?? null;
    this.handOrders = s.handOrders ?? [];
    if (s.serverUrl) this.serverUrl = s.serverUrl;
    this.serverChosen = !!s.serverUrl;
    if (s.account && new Date(s.account.expiresAt).getTime() > Date.now()) this.account = s.account;
    void this.refreshAccount().then(() => this.uploadFinishedGames());
    void this.checkServer();
    await this.sync.load();
    if (this.sync.on) this.sync.startBackground();
  }

  /** The settings that may also come from another device (3.7.0). */
  private applySettings(s: Settings) {
    this.cardColors = s.cardColors ?? 'classic';
    applyColorMode(this.cardColors);
    this.cardFaces = s.cardFaces ?? 'own';
    this.quickOff = s.quickOff ?? false;
    this.alertVibrate = s.alertVibrate ?? true;
    this.alertSound = s.alertSound ?? true;
    const music = this.musicWaiting !== (s.musicWaiting ?? false) || this.musicBackground !== (s.musicBackground ?? false);
    this.musicWaiting = s.musicWaiting ?? false;
    this.musicBackground = s.musicBackground ?? false;
    if (music || !this.musicStarted) {
      this.musicStarted = true;
      void this.applyMusic();
    }
    this.landscapeHintOff = s.landscapeHintOff ?? false;
    this.handSort = s.handSort ?? 'suit';
    this.betaUpdates = s.betaUpdates ?? false;
  }
  private musicStarted = false;

  /** Asks the chosen server which app versions it works with (quietly; offline is fine). */
  async checkServer(serverUrl = this.serverUrl): Promise<Compat | null> {
    if (!serverUrl) return null;
    try {
      const info = await this.client(serverUrl).info();
      const compat = compareCompat(this.config.version, serverUrl, info);
      if (serverUrl === this.serverUrl) this.compat = compat;
      return compat;
    } catch {
      return null;
    }
  }

  /** Updates name and role (owner badge) of the signed-in account from its server, quietly. */
  async refreshAccount(): Promise<void> {
    const acc = this.account;
    if (!acc) return;
    try {
      const me = await this.client(acc.serverUrl).me();
      if (this.account !== acc) return; // signed out or switched meanwhile
      if (me.displayName !== acc.displayName || me.role !== acc.role) {
        await this.setAccount({ ...acc, displayName: me.displayName, role: me.role });
      }
    } catch {
      // offline or session expired: keep what we have
    }
  }

  /** Whether this platform installs updates via the update check (not the web version). */
  get updatesByCheck(): boolean {
    return this.config.platform.updates !== null;
  }

  /**
   * Looks for a newer version on GitHub. Without `force` at most once a day.
   * Returns 'update', 'current' or 'failed'.
   */
  async checkForUpdates(force = false): Promise<'update' | 'current' | 'failed' | 'skipped'> {
    const updates = this.config.platform.updates;
    if (!updates) return 'skipped';
    const s = await this.store.getSettings();
    if (!force && !isCheckDue(s.lastUpdateCheck)) return 'skipped';
    try {
      const releases = await fetchReleases();
      await this.updateSettings({ lastUpdateCheck: new Date().toISOString() });
      this.update = findUpdate(releases, this.config.version, this.betaUpdates ? 'beta' : 'stable', updates.assetPattern);
      this.updateDismissed = false;
      return this.update ? 'update' : 'current';
    } catch {
      return 'failed';
    }
  }

  /** Installs the found update inside the app (AppImage); the app restarts afterwards. */
  async installUpdate(): Promise<void> {
    const install = this.config.platform.updates?.install;
    if (!install || !this.update || this.updateInstalling) return;
    this.updateInstalling = true;
    this.error = null;
    try {
      await install(this.update);
    } catch {
      this.error = this.t('update.installFailed');
    } finally {
      this.updateInstalling = false;
    }
  }

  async setBetaUpdates(on: boolean): Promise<void> {
    this.betaUpdates = on;
    await this.updateSettings({ betaUpdates: on });
  }

  async save(game: ScoreGame): Promise<void> {
    try {
      await this.store.saveGame(game);
      const others = this.games.filter((g) => g.id !== game.id);
      this.games = [game, ...others];
    } catch (e) {
      this.error = String(e);
      throw e;
    }
  }

  // ---- Online play (phase 3.1) ----
  live: LiveConnection | null = null;
  liveStatus = $state<'connecting' | 'online' | 'offline'>('offline');
  /** Own ping to the server in ms (online play). */
  livePing = $state<number | null>(null);
  /** Everyone's ping per table. */
  livePings = $state<Record<string, Record<string, number | null>>>({});
  /** Views of the online tables, by id (each with only this player's cards). */
  liveTables = $state.raw<Record<string, OnlineTable>>({});
  /** Latest quick message per table and player (speech bubbles). */
  liveBubbles = $state.raw<Record<string, { key: string; at: number }>>({});
  /** Public lobby (3.3): open tables, null until the server answered. */
  liveLobby = $state.raw<import('@romme/api').LobbyTable[] | null>(null);
  /** Why a table disappeared (shown once on the online screen). */
  liveClosed = $state<'expired' | 'kicked' | null>(null);
  /** Mutual friends' status (3.4), null until the server answered. */
  liveFriends = $state.raw<import('@romme/api').FriendStatus[] | null>(null);
  /** Invitations to tables (3.4). */
  /** Invitations to tables; `server` for tables on a partner server (3.6.0). */
  liveInvites = $state.raw<{ tableId: string; from: string; server?: string }[]>([]);
  /** Automatic search (3.5). */
  liveSearch = $state.raw<import('@romme/api').SearchState>({ status: 'idle' });
  liveParty = $state.raw<import('@romme/api').PartyState | null>(null);
  livePartyInvites = $state.raw<{ partyId: string; from: string }[]>([]);
  /** Push endpoint registered on the server (notifications on). */
  pushEndpoint = $state<string | null>(null);
  /** Topic on the server's ntfy server (4.5.2): ntfy URL + "/" + topic, when ntfy notifications are on. */
  ntfyEndpoint = $state<string | null>(null);
  /** No landscape hint during games (3.4.0). */
  landscapeHintOff = $state(false);

  async setLandscapeHintOff(off: boolean): Promise<void> {
    this.landscapeHintOff = off;
    await this.updateSettings({ landscapeHintOff: off });
  }

  /** Notifications on (3.4): Web Push or UnifiedPush, then tell the server. */
  async enablePush(): Promise<void> {
    const push = this.config.platform.push;
    if (!push || !this.account) throw new Error('unsupported');
    const client = this.client(this.account.serverUrl);
    const { publicKey } = await client.pushKey();
    const reg = await push.subscribe(publicKey);
    await client.savePush(reg);
    this.pushEndpoint = reg.endpoint;
    await this.updateSettings({ pushEndpoint: reg.endpoint });
  }

  async disablePush(): Promise<void> {
    const push = this.config.platform.push;
    const endpoint = (await push?.unsubscribe().catch(() => null)) ?? this.pushEndpoint;
    if (endpoint && this.account) await this.client(this.account.serverUrl).deletePush(endpoint).catch(() => {});
    this.pushEndpoint = null;
    await this.updateSettings({ pushEndpoint: null });
  }

  /** The web version may offer the ntfy app (4.5.2) when the server has an ntfy server. */
  get ntfyOffered(): boolean {
    return this.config.platform.kind === 'web' && !!this.account && !!this.compat?.ntfyUrl && this.compat.serverUrl === this.account.serverUrl;
  }

  /**
   * Notifications via the ntfy app (4.5.2): a new random topic on the server's ntfy server.
   * Only who knows the topic can read it, so it is long (144 random bits) and never reused.
   */
  async enableNtfy(): Promise<void> {
    const ntfyUrl = this.compat?.ntfyUrl;
    if (!this.account || !ntfyUrl) throw new Error('unsupported');
    const random = crypto.getRandomValues(new Uint8Array(18));
    const topic = 'romme-' + btoa(String.fromCharCode(...random)).replace(/\+/g, '-').replace(/\//g, '_');
    const endpoint = `${ntfyUrl}/${topic}`;
    const here = typeof location !== 'undefined' && location.protocol === 'https:' ? location.origin + location.pathname : undefined;
    await this.client(this.account.serverUrl).savePush({
      kind: 'ntfy',
      endpoint,
      lang: this.lang === 'de' ? 'de' : 'en',
      ...(here ? { openUrl: here } : {}),
    });
    this.ntfyEndpoint = endpoint;
    await this.updateSettings({ ntfyEndpoint: endpoint });
  }

  async disableNtfy(): Promise<void> {
    const endpoint = this.ntfyEndpoint;
    if (endpoint && this.account) await this.client(this.account.serverUrl).deletePush(endpoint).catch(() => {});
    this.ntfyEndpoint = null;
    await this.updateSettings({ ntfyEndpoint: null });
  }

  /** Accounts this user follows (3.4), loaded on demand. */
  following = $state.raw<import('@romme/api').FollowsResponse | null>(null);

  async loadFollows(): Promise<void> {
    if (!this.account) return;
    this.following = await this.client(this.account.serverUrl).follows();
  }

  isFollowing(accountId: string): boolean {
    return !!this.following?.following.some((f) => f.accountId === accountId);
  }

  async setFollow(accountId: string, follow: boolean): Promise<void> {
    if (!this.account) return;
    const client = this.client(this.account.serverUrl);
    await (follow ? client.follow(accountId) : client.unfollow(accountId));
    await this.loadFollows();
  }

  /** Opens a table from a tapped notification (or a link …/?open=ID). */
  openTableFromNotification(tableId: string | null | undefined) {
    if (!tableId || !this.account) return;
    if (tableId === 'online') {
      // "Game found" (3.5): accept it in online play.
      this.startLive();
      this.go({ name: 'online' });
      return;
    }
    if (tableId.startsWith('invite:')) {
      // Invitation (3.6.1): show it in online play, where it can be accepted or declined.
      const key = tableId.slice('invite:'.length);
      const at = key.lastIndexOf('@');
      const id = at < 0 ? key : key.slice(0, at);
      const server = at < 0 ? undefined : key.slice(at + 1);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || server === '') return;
      if (!this.liveInvites.some((i) => i.tableId === id && i.server === server)) {
        this.liveInvites = [...this.liveInvites, { tableId: id, from: '', ...(server ? { server } : {}) }];
      }
      this.startLive();
      this.go({ name: 'online' });
      return;
    }
    this.startLive();
    this.live?.send({ t: 'open', tableId });
    this.go({ name: 'onlineTable', id: tableId });
  }
  liveError = $state<{ code: string; detail?: unknown } | null>(null);
  /** Players muted in this session; with the setting all quick messages are hidden. */
  mutedPlayers = $state.raw<string[]>([]);
  quickOff = $state(false);
  alertVibrate = $state(true);
  alertSound = $state(true);
  musicWaiting = $state(false);
  musicBackground = $state(false);
  /** Download of the background music: progress 0…1, or an error key. */
  musicDownload = $state<{ progress: number; error: string | null } | null>(null);
  musicTracks = $state<MusicTrack[]>([]);
  /** Table to open as soon as it is created or joined. */
  private openNext = false;

  startLive(): LiveConnection | null {
    const acc = this.account;
    if (!acc) return null;
    if (this.live) return this.live;
    this.live = new LiveConnection({
      serverUrl: acc.serverUrl,
      token: acc.token,
      appVersion: this.config.version,
      onStatus: (s) => {
        this.liveStatus = s;
        if (s !== 'online') this.livePing = null;
      },
      onMessage: (m) => this.onLive(m),
    });
    return this.live;
  }

  // ---- crossplay (3.6): tables on other servers ----
  /** Connections to other servers, by server id ("host:port"). */
  remotes: Record<string, LiveConnection> = {};
  /** Own id on each other server ("account-id@home"). */
  remoteSelf = $state.raw<Record<string, string>>({});

  /** Key of a table in liveTables: plain id at home, "id@server" on another server. */
  private static remoteKey(id: string, server: string) {
    return `${id}@${server}`;
  }
  private static split(key: string): [string, string | null] {
    const at = key.lastIndexOf('@');
    return at > 0 ? [key.slice(0, at), key.slice(at + 1)] : [key, null];
  }

  /** Opens (or reuses) the connection to another server, signed in with passes of the home server. */
  startRemote(server: string): LiveConnection | null {
    const acc = this.account;
    if (!acc) return null;
    if (this.remotes[server]) return this.remotes[server]!;
    const home = this.client(acc.serverUrl);
    const conn = new LiveConnection({
      serverUrl: `https://${server}`,
      getPass: async () => {
        try {
          return (await home.crossplayPass(server)).pass;
        } catch (e) {
          // Not trusted / crossplay off: say so and stop trying (no silent reconnect loop).
          this.liveError = { code: (e as { code?: string }).code ?? 'unauthorized' };
          setTimeout(() => {
            this.remotes[server]?.close();
            delete this.remotes[server];
          });
          throw e;
        }
      },
      appVersion: this.config.version,
      onMessage: (m) => {
        if (m.t === 'hello') this.remoteSelf = { ...this.remoteSelf, [server]: m.userId };
        // Tables of this server get the key "id@server" in the app.
        const key = (id: string) => AppState.remoteKey(id, server);
        if (m.t === 'table') {
          this.onLive({ ...m, table: { ...m.table, id: key(m.table.id), server } as never });
        } else if (m.t === 'quick' || m.t === 'pings' || m.t === 'closed') {
          this.onLive({ ...m, tableId: key(m.tableId) } as never);
        } else if (m.t === 'error') {
          this.onLive(m);
        }
      },
    });
    this.remotes[server] = conn;
    return conn;
  }

  /** Sends a table message to the server the table lives on (3.6). */
  tableSend(key: string, m: Record<string, unknown> & { t: string }) {
    const [id, server] = AppState.split(key);
    const conn = server ? this.startRemote(server) : this.startLive();
    if (!conn) return;
    const msg = { ...m, ...('tableId' in m ? { tableId: id } : {}) } as Parameters<LiveConnection['send']>[0];
    if (!conn.send(msg)) setTimeout(() => conn.send(msg), 800);
  }

  /** Own player id at a table (another server knows us as "account-id@home"). */
  meAt(key: string): string {
    const [, server] = AppState.split(key);
    if (!server) return this.account?.accountId ?? '';
    return this.remoteSelf[server] ?? `${this.account?.accountId ?? ''}@${this.homeServerId}`;
  }

  /** This server's crossplay id (host:port of the server address). */
  get homeServerId(): string {
    try {
      return new URL(this.account?.serverUrl ?? this.serverUrl).host;
    } catch {
      return '';
    }
  }

  /**
   * A player's id as the home server knows it (for blocking): at a table of another
   * server its own players are plain ids, and we are "id@home".
   */
  fullIdAt(key: string, uid: string): string {
    const [, server] = AppState.split(key);
    if (!server) return uid;
    const [sub, at] = AppState.split(uid);
    if (at === this.homeServerId) return sub;
    return at ? uid : `${uid}@${server}`;
  }

  /** Levels of computer opponents at online tables: the expert only where the server offers it. */
  get onlineBotLevels(): play.BotLevel[] {
    const offered = this.compat?.botLevels;
    return offered ? play.ONLINE_BOT_LEVELS.filter((l) => offered.includes(l)) : [...play.BOT_LEVELS];
  }

  /** "Anna · other.example.de" for players of other servers. */
  playerLabel(key: string, uid: string, name: string): string {
    // Computer opponents (3.9.0): "🤖 Lotte (mittel)" in the app's language.
    const bot = this.liveTables[key]?.seats.find((s) => s.userId === uid)?.bot;
    if (bot) return play.botName(name, this.t(`bot.${bot}`));
    const full = this.fullIdAt(key, uid);
    const [, server] = AppState.split(full);
    return server ? `${name} · ${server.replace(/:\d+$/, '')}` : name;
  }

  /** Take a seat at a public table of a partner server from the lobby (3.6). */
  sitRemote(server: string, tableId: string) {
    const conn = this.startRemote(server);
    if (!conn) return;
    this.liveError = null;
    this.openNext = true;
    const msg = { t: 'sit', tableId } as const;
    if (!conn.send(msg)) setTimeout(() => conn.send(msg), 1500);
  }

  /** Join a table on another server with its code (link …/?table=CODE of that server). */
  joinRemote(server: string, code: string) {
    const conn = this.startRemote(server);
    if (!conn) return;
    this.liveError = null;
    this.openNext = true;
    if (!conn.send({ t: 'join', code })) setTimeout(() => conn.send({ t: 'join', code }), 1500);
  }

  stopLive() {
    for (const c of Object.values(this.remotes)) c.close();
    this.remotes = {};
    this.live?.close();
    this.live = null;
    this.liveTables = {};
    this.liveStatus = 'offline';
    this.livePing = null;
    this.livePings = {};
  }

  /** Create a table or join one by code; the table screen opens when the server answers. */
  liveSend(m: Parameters<LiveConnection['send']>[0], openTable = false) {
    const live = this.startLive();
    if (!live) return;
    this.liveError = null;
    this.openNext = openTable;
    if (!live.send(m)) {
      // Not connected yet: try again shortly.
      setTimeout(() => this.live?.send(m), 800);
    }
  }

  private onLive(m: LiveServerMessage) {
    if (m.t === 'table') {
      const table = m.table as unknown as OnlineTable;
      this.liveTables = { ...this.liveTables, [table.id]: table };
      this.live?.openTables.add(table.id);
      if (this.openNext) {
        this.openNext = false;
        this.go({ name: 'onlineTable', id: table.id });
      }
    } else if (m.t === 'lobby') {
      this.liveLobby = m.tables;
    } else if (m.t === 'closed') {
      const { [m.tableId]: _gone, ...rest } = this.liveTables;
      void _gone;
      this.liveTables = rest;
      this.liveClosed = m.reason;
      if (this.screen.name === 'onlineTable' && this.screen.id === m.tableId) this.replace({ name: 'online' });
    } else if (m.t === 'search') {
      this.liveSearch = m.state;
    } else if (m.t === 'matched') {
      if (m.server) {
        // The table is on a partner server (search across servers, 3.6.0): connect there.
        const key = AppState.remoteKey(m.tableId, m.server);
        this.startRemote(m.server)?.openTables.add(m.tableId);
        this.tableSend(key, { t: 'open', tableId: key });
        this.go({ name: 'onlineTable', id: key });
        return;
      }
      this.live?.openTables.add(m.tableId);
      this.go({ name: 'onlineTable', id: m.tableId });
    } else if (m.t === 'party') {
      this.liveParty = m.party;
    } else if (m.t === 'partyInvited') {
      this.livePartyInvites = [...this.livePartyInvites.filter((i) => i.partyId !== m.partyId), { partyId: m.partyId, from: m.from }];
    } else if (m.t === 'friends') {
      this.liveFriends = m.list;
    } else if (m.t === 'invited') {
      this.liveInvites = [
        ...this.liveInvites.filter((i) => i.tableId !== m.tableId || i.server !== m.server),
        { tableId: m.tableId, from: m.from, ...(m.server ? { server: m.server } : {}) },
      ];
    } else if (m.t === 'latency') {
      this.livePing = m.ms;
    } else if (m.t === 'pings') {
      this.livePings = { ...this.livePings, [m.tableId]: m.pings };
    } else if (m.t === 'quick') {
      if (this.quickOff || this.mutedPlayers.includes(m.from)) return;
      this.liveBubbles = { ...this.liveBubbles, [`${m.tableId}:${m.from}`]: { key: m.key, at: Date.now() } };
    } else if (m.t === 'error') {
      this.openNext = false;
      this.liveError = { code: m.code, detail: m.detail };
      if (m.code === 'app_outdated') void this.checkServer();
    }
  }

  private uploading = false;

  /** Label of a badge (with its tier, e.g. "Stammspieler 50"). */
  badgeLabel(id: string, reached: number, tiers: number[]): string {
    const name = this.t(`badge.${id}` as MessageKey);
    return tiers.length > 1 && reached > 0 ? `${name} ${tiers[reached - 1]}` : name;
  }

  /**
   * Statistics: uploads every finished game of the signed-in account that is
   * not on the server yet (practice games never). Without a connection the
   * games simply wait for the next try (app start, sign-in, end of a game).
   */
  async uploadFinishedGames(): Promise<void> {
    const acc = this.account;
    if (!acc || this.uploading) return;
    this.uploading = true;
    const earned: string[] = [];
    try {
      for (const g of [...this.plays]) {
        if (!g.finished || g.uploadedAt || g.options.practiceMode) continue;
        if (!g.players.some((p) => p.accountId === acc.accountId)) continue;
        if ((g.serverUrl ?? acc.serverUrl) !== acc.serverUrl) continue;
        const summary = play.summarizeGame(g);
        if (!summary) continue;
        try {
          const res = await this.client(acc.serverUrl).uploadGame(summary);
          await this.savePlay({ ...g, uploadedAt: new Date().toISOString() });
          for (const b of res.newBadges) earned.push(this.badgeLabel(b.id, b.reached, b.tiers));
        } catch (e) {
          // Offline or server trouble: try again later. A game the server refuses for good is marked too.
          if (e instanceof ApiError && (e.code === 'validation_failed' || e.code === 'not_your_game')) {
            await this.savePlay({ ...g, uploadedAt: `refused:${new Date().toISOString()}` });
            continue;
          }
          break;
        }
      }
    } finally {
      this.uploading = false;
    }
    if (earned.length) this.notice = this.t('stats.newBadges', { badges: earned.join(', ') });
  }

  playGame(id: string): play.PlayGame | undefined {
    return this.plays.find((g) => g.id === id);
  }

  async savePlay(game: play.PlayGame): Promise<void> {
    try {
      await this.store.savePlay(game);
      this.plays = [game, ...this.plays.filter((g) => g.id !== game.id)];
    } catch (e) {
      this.error = String(e);
      throw e;
    }
  }

  async removePlay(id: string): Promise<void> {
    await this.store.deletePlay(id);
    this.plays = this.plays.filter((g) => g.id !== id);
  }

  async setCardColors(colors: 'classic' | 'four'): Promise<void> {
    this.cardColors = colors;
    applyColorMode(colors);
    await this.updateSettings({ cardColors: colors });
  }

  async setCardFaces(faces: 'own' | 'classic'): Promise<void> {
    this.cardFaces = faces;
    await this.updateSettings({ cardFaces: faces });
  }

  async setQuickOff(off: boolean): Promise<void> {
    this.quickOff = off;
    await this.updateSettings({ quickOff: off });
  }

  async setAlertVibrate(on: boolean): Promise<void> {
    this.alertVibrate = on;
    await this.updateSettings({ alertVibrate: on });
  }

  async setAlertSound(on: boolean): Promise<void> {
    this.alertSound = on;
    await this.updateSettings({ alertSound: on });
  }

  /** "Your turn" or timer warning, as the settings allow. */
  notifyAlert(kind: AlertKind): void {
    if (this.alertSound) music.duck();
    const opts = { vibrate: this.alertVibrate, sound: this.alertSound };
    const native = this.config.platform.alert;
    if (native) native(kind, opts);
    else alertNow(kind, opts);
  }

  private async applyMusic(): Promise<void> {
    const m = this.musicBackground ? await storedManifest().catch(() => null) : null;
    this.musicTracks = m?.tracks ?? [];
    music.configure({ waiting: this.musicWaiting, background: this.musicBackground && !!m, tracks: this.musicTracks });
  }

  async setMusicWaiting(on: boolean): Promise<void> {
    this.musicWaiting = on;
    await this.updateSettings({ musicWaiting: on });
    await this.applyMusic();
  }

  /** On: download all tracks from the own server first. Off: delete them from the device. */
  async setMusicBackground(on: boolean): Promise<void> {
    if (!on) {
      this.musicBackground = false;
      this.musicDownload = null;
      await this.updateSettings({ musicBackground: false });
      await deleteMusic().catch(() => undefined);
      await this.applyMusic();
      return;
    }
    this.musicDownload = { progress: 0, error: null };
    const manifest = await fetchManifest(this.serverUrl);
    if (!manifest) {
      this.musicDownload = { progress: 0, error: 'settings.musicUnavailable' };
      return;
    }
    try {
      await downloadMusic(this.serverUrl, manifest, (p) => (this.musicDownload = { progress: p, error: null }));
    } catch {
      this.musicDownload = { progress: 0, error: 'settings.musicFailed' };
      return;
    }
    this.musicDownload = null;
    this.musicBackground = true;
    await this.updateSettings({ musicBackground: true });
    await this.applyMusic();
  }

  /** Size of the background music on the own server, for the hint before downloading. */
  async musicSize(): Promise<number | null> {
    const m = await fetchManifest(this.serverUrl);
    return m ? m.tracks.reduce((s, t) => s + t.bytes, 0) : null;
  }

  async setHandSort(sort: HandSort): Promise<void> {
    this.handSort = sort;
    await this.updateSettings({ handSort: sort });
  }

  /** The hand as shown; `key` names the game, round and player of the own order. */
  arrangeHand(cards: readonly number[], key: string): number[] {
    return arrangeHand(cards, this.handSort, this.handOrders.find((o) => o.key === key)?.order);
  }

  /** The player dragged a card: switch to the own order and keep it on this device. */
  async moveHandCard(key: string, shown: readonly number[], from: number, to: number): Promise<void> {
    this.handOrders = rememberOrder(this.handOrders, key, moveCard(shown, from, to));
    this.handSort = 'custom';
    await this.updateSettings({ handSort: 'custom', handOrders: $state.snapshot(this.handOrders) });
  }

  async remove(id: string): Promise<void> {
    await this.store.deleteGame(id);
    this.games = this.games.filter((g) => g.id !== id);
  }

  async setLanguage(choice: LanguageChoice): Promise<void> {
    this.langChoice = choice;
    this.showLanguage(resolveLanguage(choice, systemLanguages()));
    await this.updateSettings({ language: choice });
  }

  private showLanguage(lang: Language): void {
    this.lang = lang;
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  }
}
