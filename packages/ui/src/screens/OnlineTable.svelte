<script lang="ts">
  import LeaverMark from '../components/LeaverMark.svelte';
  import { meldSlots, slotColor, slotLabel } from '../meldSlots';
  import { QUICK_EMOJIS, QUICK_MESSAGES } from '@romme/api';
  import { defaultOptions, play, standardRounds } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import Confirm from '../components/Confirm.svelte';
  import FollowButton from '../components/FollowButton.svelte';
  import LandscapeHint from '../components/LandscapeHint.svelte';
  import Ping from '../components/Ping.svelte';
  import { turnErrorText } from '../turnText';
  import { music } from '../music';
  import CardCount from '../components/CardCount.svelte';
  import PlacementPicker from '../components/PlacementPicker.svelte';
  import PlayingCard from '../components/PlayingCard.svelte';
  import QrCode from '../components/QrCode.svelte';
  import TableZoom from '../components/TableZoom.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { layoffItems, meldItems, type PlacementItem } from '../placement';
  import type { AppState, OnlineTable } from '../state.svelte';
  import { tick } from 'svelte';
  import HandSortBar from '../components/HandSortBar.svelte';
  import { dragSort } from '../dragSort';
  import MoveFeed from '../components/MoveFeed.svelte';
  import { currentDraw, feedLine, goingOutTurn, laidCards, turnParts } from '../feedText';

  let { app, id }: { app: AppState; id: string } = $props();

  const table = $derived<OnlineTable | undefined>(app.liveTables[id]);
  /** Own id at this table (players of another server's table are "id@home" there, 3.6). */
  const me = $derived(app.meAt(id));
  const remote = $derived(id.includes('@'));
  /** Players of several servers: the game counts in the statistics only, not in the rankings (3.6). */
  const crossServer = $derived(remote || (table?.seats ?? []).some((x) => app.fullIdAt(id, x.userId).includes('@')));
  const g = $derived(table?.game ?? null);
  const name = (uid: string | null | undefined) => {
    const seat = table?.seats.find((s) => s.userId === uid);
    return seat ? app.playerLabel(id, seat.userId, seat.name) : '';
  };
  const mySeat = $derived(table?.seats.find((s) => s.userId === me));
  const othersReady = $derived(!!table && table.seats.every((s) => s.userId === me || s.ready));
  async function block(userId: string) {
    if (!app.account) return;
    try {
      await app.client(app.account.serverUrl).block(userId);
      message = { ok: true, text: app.t('live.blocked') };
    } catch (e) {
      message = { ok: false, text: app.errorText(e) };
    }
  }
  const myTurn = $derived(!!g && g.current === me && table?.status === 'playing');

  let staged = $state<play.TurnAction[]>([]);
  let selected = $state<number[]>([]);
  let mode = $state<'normal' | 'layoff' | 'take'>('normal');
  let message = $state<{ ok: boolean; text: string } | null>(null);
  /** Asks where a joker or an ace goes: the possible arrangements and what to do with the chosen one. */
  let placement = $state<{ items: PlacementItem[]; pick: (i: number) => void } | null>(null);
  /** Zoom mode at the table: which area is shown enlarged (null: off). */
  let zoom = $state<string | null>(null);
  const rules = $derived({ limitedRunLength: !!table?.options.limitedRunLength });
  let quickOpen = $state(false);
  /** Level for the next computer opponent the host adds (3.9.0). */
  let botLevelNew = $state<play.BotLevel>('medium');
  let confirmLeave = $state(false);
  let askKick = $state<{ userId: string; name: string } | null>(null);
  let askBlock = $state<{ userId: string; name: string } | null>(null);
  let now = $state(Date.now());

  $effect(() => {
    app.startLive();
    app.tableSend(id, { t: 'open', tableId: id });
    // Friends to invite and the follow buttons (3.4).
    app.live?.send({ t: 'friends', on: true });
    void app.loadFollows().catch(() => {});
    const tick = setInterval(() => (now = Date.now()), 500);
    return () => {
      clearInterval(tick);
      app.live?.send({ t: 'friends', on: false });
    };
  });

  // A new turn or round on the server: start building afresh.
  let lastKey = '';
  $effect(() => {
    const key = g ? `${g.roundIndex}:${g.current}:${g.phase}:${g.hand.length}` : '';
    if (key !== lastKey) {
      lastKey = key;
      staged = [];
      selected = [];
      mode = 'normal';
      placement = null;
    }
  });

  // Server refused a move: show why.
  $effect(() => {
    const e = app.liveError;
    if (!e) return;
    if (e.code === 'rule_violation' && Array.isArray(e.detail)) {
      const reasons = (e.detail as play.Violation[]).map((v) => app.t(`violation.${v.code}` as MessageKey)).join('; ');
      message = { ok: false, text: app.t('play.wrongTurn', { reasons }) };
    } else if (e.code === 'invalid_move' && typeof e.detail === 'string') {
      // Say why, and start the turn afresh from the server's table (4.0.4).
      message = { ok: false, text: `${turnErrorText(app, e.detail)} ${app.t('live.error.reloaded')}` };
      staged = [];
      selected = [];
      mode = 'normal';
      placement = null;
      app.tableSend(id, { t: 'open', tableId: id });
    } else {
      message = { ok: false, text: app.t(`live.error.${e.code}` as MessageKey) };
    }
    app.liveError = null;
  });

  /** Older servers do not send nextMeldNo: continue after the highest `m<n>` on the table. */
  function nextMeldNoFrom(melds: play.Meld[]): number {
    let n = 0;
    for (const m of melds) {
      const k = /^m(\d+)$/.exec(m.id);
      if (k) n = Math.max(n, Number(k[1]));
    }
    return n + 1;
  }

  /** A minimal local game around my own hand, to preview what I lay before sending it. */
  const previewGame = $derived.by((): play.PlayGame | null => {
    if (!table || !g || g.phase !== 'play' || g.current !== me) return null;
    const players = table.seats.map((s) => ({ id: s.userId, name: s.name, accountId: s.userId }));
    return {
      version: 1,
      id: table.id,
      createdAt: '',
      updatedAt: '',
      players,
      rounds: standardRounds(),
      options: { ...defaultOptions(), ...table.options, autoValidation: true },
      firstDealer: 0,
      results: [],
      finished: false,
      round: {
        index: g.roundIndex,
        dealer: 0,
        drawPile: [],
        discardPile: [],
        hands: { [me]: [...g.hand] },
        melds: g.melds,
        // Must match the server: melds laid this turn are referenced by these ids
        // (e.g. robber rummy rearranging them before discarding).
        nextMeldNo: g.nextMeldNo ?? nextMeldNoFrom(g.melds),
        current: players.findIndex((p) => p.id === me),
        phase: 'play',
        turns: { [me]: 1 },
        cameOut: { ...g.cameOut },
        drawnFromDiscard: null,
        pileEmptied: 0,
        endAfterTurn: false,
        lastTurn: null,
        winner: null,
        instantHand: false,
        penalties: {},
        log: [],
      },
    };
  });
  const preview = $derived.by(() => {
    if (!previewGame) return null;
    try {
      return play.previewActions(previewGame, me, staged);
    } catch {
      return null;
    }
  });
  /** Own hand order is kept per table, round and player (3.6.0). */
  const handKey = $derived(`table:${id}:${g?.roundIndex ?? 0}:${me}`);
  const hand = $derived(app.arrangeHand(preview?.hand ?? g?.hand ?? [], handKey));
  // ---- Own hand order (3.6.0) ----
  let focusedCard = $state<number | null>(null);
  async function moveHand(from: number, to: number) {
    const card = hand[from];
    // Moving the button in the page loses its focus: give it back (keyboard use).
    const hadFocus = !!handEl && handEl.contains(document.activeElement);
    await app.moveHandCard(handKey, hand, from, to);
    await tick();
    if (card !== undefined && hadFocus) handEl?.querySelector<HTMLElement>(`[data-card="${card}"]`)?.focus();
  }
  function arrowMove(dir: -1 | 1) {
    if (focusedCard === null) return;
    const from = hand.indexOf(focusedCard);
    const to = from + dir;
    if (from >= 0 && to >= 0 && to < hand.length) void app.moveHandCard(handKey, hand, from, to);
  }
  let handEl = $state<HTMLElement | null>(null);

  const melds = $derived(preview?.melds ?? g?.melds ?? []);
  const bench = $derived(preview?.bench ?? []);
  // `now` ticks every 500 ms, so clamp to the timer length (never shows 61 s of 60).
  const secondsLeft = $derived(
    table?.deadline && table.mode !== 'slow'
      ? Math.min(table.timerSeconds, Math.max(0, Math.ceil((Date.parse(table.deadline) - now) / 1000)))
      : null,
  );
  /** 4.0.3: someone went out – the table stays visible for checking (seconds left, else null). */
  const reviewLeft = $derived(
    g?.phase === 'over' && table?.reviewUntil ? (Date.parse(table.reviewUntil) - now > 0 ? Math.ceil((Date.parse(table.reviewUntil) - now) / 1000) : null) : null,
  );
  /** Leisurely tables (3.4): time left in hours and minutes (the night rest is already counted in). */
  const slowLeft = $derived.by(() => {
    if (!table?.deadline || table.mode !== 'slow') return null;
    const min = Math.max(0, Math.ceil((Date.parse(table.deadline) - now) / 60_000));
    return min >= 60 ? app.t('live.leftHours', { h: Math.floor(min / 60), m: min % 60 }) : app.t('live.leftMinutes', { m: min });
  });
  /** Mutual friends not at this table yet (invite, 3.4). */
  const invitable = $derived((app.liveFriends ?? []).filter((f) => f.status !== 'offline' && !table?.seats.some((s) => s.userId === f.accountId)));
  let invitedNow = $state<string[]>([]);
  const owners = $derived(table ? table.seats.filter((s) => melds.some((m) => m.owner === s.userId)) : []);

  // Practice hints (private tables, set by the host): only about the player's own hand.
  const practice = $derived(!!table?.options.practiceMode);
  const combos = $derived(practice ? play.cardsInCombinations(hand, rules) : new Set<number>());
  const jokerCombos = $derived(practice ? play.cardsInJokerCombinations(hand, rules) : new Set<number>());
  const fitsTable = $derived.by(() => {
    if (!practice || !g || !(g.cameOut[me] || staged.some((a) => a.type === 'meld'))) return new Set<number>();
    return new Set(hand.filter((c) => play.layoffTargets(melds, [c], rules).length > 0));
  });
  // Waiting music (3.5.5): in the waiting room, until the game starts.
  $effect(() => {
    music.setScene(table?.status === 'waiting' ? 'lobby' : 'other');
    return () => music.setScene('other');
  });
  // Alerts: once when the turn comes to me, once when 10 seconds are left.
  let alertedTurn = false;
  let alertedTimer = false;
  $effect(() => {
    if (myTurn && !alertedTurn) app.notifyAlert('turn');
    alertedTurn = myTurn;
  });
  $effect(() => {
    const low = myTurn && secondsLeft !== null && secondsLeft <= 10 && secondsLeft > 0;
    if (low && !alertedTimer) app.notifyAlert('timer');
    alertedTimer = low;
  });
  /** The card just drawn stays raised until it is tapped once. */
  let drawnSeen = $state<number | null>(null);
  // 4.3.0: who drew from where, and how someone went out.
  const drawNow = $derived(g && g.phase === 'play' && !myTurn ? currentDraw(g.feed, g.current) : null);
  const outTurn = $derived(g?.phase === 'over' ? goingOutTurn(g.feed) : null);
  const freshCards = $derived(laidCards(outTurn));
  const outText = $derived(
    outTurn
      ? g?.lastRound?.instantHand
        ? app.t('play.outInstant', { name: name(outTurn.player), what: turnParts(outTurn, app.t, app.lang) })
        : feedLine(outTurn, (u) => name(u), app.t, app.lang)
      : null,
  );
  const drawnCard = $derived(myTurn && g?.phase === 'play' && g.lastDrawn != null && g.lastDrawn !== drawnSeen ? g.lastDrawn : null);
  function toggle(card: number) {
    if (card === drawnCard) drawnSeen = card;
    message = null;
    selected = selected.includes(card) ? selected.filter((c) => c !== card) : [...selected, card];
  }
  function stage(action: play.TurnAction) {
    if (!previewGame) return;
    try {
      play.previewActions(previewGame, me, [...staged, action]);
      staged = [...staged, action];
      selected = [];
      mode = action.type === 'take' ? 'take' : 'normal';
      message = null;
    } catch (e) {
      message = { ok: false, text: turnErrorText(app, e instanceof play.TurnError ? e.code : String(e)) };
    }
  }
  /**
   * One button for runs and sets: the cards decide which it is. Where a joker or an ace
   * could go to more than one place (end of the run, ace low or high, suit of a joker in
   * a set) the player is asked; the arrangement is shown with what each card stands for.
   */
  function lay() {
    if (!selected.length) return (message = { ok: false, text: app.t('play.selectCards') });
    const options = play.meldOptions(selected, rules);
    if (options.length === 0) return (message = { ok: false, text: app.t('play.noMeld') });
    const build = (o: play.MeldOption): play.TurnAction => ({
      type: 'meld',
      meld: { kind: o.kind, cards: o.cards, ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) },
    });
    if (options.length === 1) return stage(build(options[0]!));
    placement = { items: meldItems(app, options), pick: (i) => ((placement = null), stage(build(options[i]!))) };
  }
  function pickMeld(meld: play.Meld) {
    if (mode !== 'layoff' || !table) return;
    if (selected.length === 1 && !play.isJoker(selected[0]!)) {
      const card = play.cardOf(selected[0]!);
      const i = meld.cards.findIndex((c, k) => play.isJoker(c) && meld.faces[k]?.rank === card.rank && meld.faces[k]?.suit === card.suit);
      if (i >= 0) return stage({ type: 'swap', swap: { meldId: meld.id, joker: meld.cards[i]!, card: selected[0]! } });
    }
    if (!selected.length) return (message = { ok: false, text: app.t('play.selectCards') });
    const options = play.layoffOptions(meld, selected, rules);
    if (options.length === 0) return (message = { ok: false, text: app.t('play.noLayoff') });
    const build = (o: play.LayoffOption): play.TurnAction => ({
      type: 'layoff',
      layoff: { meldId: meld.id, cards: o.cards, ...(o.atStart ? { atStart: true } : {}), ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) },
    });
    if (options.length === 1) return stage(build(options[0]!));
    placement = { items: layoffItems(app, meld, options), pick: (i) => ((placement = null), stage(build(options[i]!))) };
  }
  function discard() {
    if (bench.length) return (message = { ok: false, text: app.t('play.benchNotEmpty') });
    if (selected.length !== 1) return (message = { ok: false, text: app.t('play.selectOne') });
    app.tableSend(id, { t: 'turn', tableId: id, turn: { actions: staged, discard: selected[0]! } as never });
  }
  function quick(key: string) {
    quickOpen = false;
    app.tableSend(id, { t: 'quick', tableId: id, key });
  }
  const bubble = (uid: string) => {
    const b = app.liveBubbles[`${id}:${uid}`];
    if (!b || now - b.at > 4000) return null;
    return (QUICK_EMOJIS as readonly string[]).includes(b.key) ? b.key : app.t(`quick.${b.key}` as MessageKey);
  };
  // 4.3.0: messages also show at the bottom of the screen while the player bar is scrolled away.
  let othersEl = $state<HTMLElement | null>(null);
  let othersVisible = $state(true);
  $effect(() => {
    const el = othersEl;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => (othersVisible = !!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  });
  const floating = $derived(
    !othersVisible && table ? table.seats.filter((s) => s.userId !== me && !s.left && bubble(s.userId)).map((s) => ({ id: s.userId, text: `${name(s.userId)}: ${bubble(s.userId)}` })) : [],
  );
  const link = $derived(table && app.account ? `${app.account.serverUrl}/?table=${table.code}` : '');
  const pingOf = (uid: string) => app.livePings[id]?.[uid] ?? (uid === me ? app.livePing : null);
  const format = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;
</script>

<TopBar
  {app}
  title={!table
    ? app.t('live.title')
    : table.status === 'waiting'
      ? app.t('live.waitingRoom')
      : g && g.phase !== 'finished'
        ? app.t('play.round', { n: g.roundIndex + 1, total: g.totalRounds, contract: g.contract ? app.t(`contract.${g.contract}` as MessageKey) : '' })
        : app.t('play.gameOver')}
/>

<main class="content play">
  {#if message}<p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>{/if}
  {#if app.liveStatus !== 'online'}<p class="banner warn">{app.t(`live.status.${app.liveStatus}` as MessageKey)}</p>{/if}

  {#if !table}
    <p class="muted">…</p>
  {:else if table.status === 'waiting'}
    <section class="ask join-host">
      <p>{app.t('live.invite')}</p>
      <QrCode text={link} label={app.t('playSetup.joinQr')} />
      <p class="join-code">{format(table.code)}</p>
    </section>
    <section>
      <h2>{app.t('live.players', { n: table.seats.length })}</h2>
      <ul class="seats">
        {#each table.seats as s (s.userId)}
          <li>
            <span>{s.connected ? '●' : '○'} {app.playerLabel(id, s.userId, s.name)}{#if s.leaver}<LeaverMark {app} />{/if}{s.userId === table.hostId ? ` · ${app.t('live.host')}` : ''}</span>
            <span class="ready-mark">{s.ready ? `✓ ${app.t('live.isReady')}` : app.t('live.notReady')}</span>
            {#if s.connected && !s.bot}<Ping {app} ms={pingOf(s.userId)} />{/if}
            {#if s.bot}
              {#if table.hostId === me}
                <span class="seat-actions">
                  <select
                    aria-label={app.t('playSetup.botLevel', { name: s.name })}
                    value={s.bot}
                    onchange={(e) => app.tableSend(id, { t: 'botLevel', tableId: id, botId: s.userId, level: (e.currentTarget as HTMLSelectElement).value })}
                  >
                    {#each app.onlineBotLevels as l (l)}<option value={l}>{app.t(`bot.${l}`)}</option>{/each}
                  </select>
                  <button class="link" onclick={() => app.tableSend(id, { t: 'kick', tableId: id, userId: s.userId })}>{app.t('live.botRemove')}</button>
                </span>
              {/if}
            {:else if s.userId !== me}
              <span class="seat-actions">
                {#if table.hostId === me}
                  <button class="link" onclick={() => (askKick = s)}>{app.t('live.kick')}</button>
                {/if}
                {#if !remote && !s.userId.includes('@')}<FollowButton {app} accountId={s.userId} name={s.name} />{/if}
                <button class="link" onclick={() => (askBlock = s)}>{app.t('live.block')}</button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
      <button class={mySeat?.ready ? 'secondary big' : 'primary big'} onclick={() => app.tableSend(id, { t: 'ready', tableId: id, ready: !mySeat?.ready })}>
        {mySeat?.ready ? app.t('live.unready') : app.t('live.ready')}
      </button>
      {#if table.hostId === me}
        <button
          class="primary big"
          disabled={table.seats.length < 2 || !othersReady}
          onclick={() => app.tableSend(id, { t: 'start', tableId: id })}
        >
          {app.t('live.start')}
        </button>
        {#if table.seats.length < 6}
          <div class="row wrap">
            <select bind:value={botLevelNew} aria-label={app.t('live.botLevelNew')}>
              {#each app.onlineBotLevels as l (l)}<option value={l}>{app.t(`bot.${l}`)}</option>{/each}
            </select>
            <button class="secondary" onclick={() => app.tableSend(id, { t: 'addBot', tableId: id, level: botLevelNew })}>+ {app.t('playSetup.addBot')}</button>
          </div>
          <p class="hint">{app.t('live.botHint')}</p>
        {/if}
        {#if table.seats.length < 2}
          <p class="hint">{app.t('live.needTwo')}</p>
        {:else if !othersReady}
          <p class="hint">{app.t('live.waitReady')}</p>
        {/if}
        <label class="switch">
          <input
            type="checkbox"
            checked={!!table.public}
            onchange={(e) => app.tableSend(id, { t: 'settings', tableId: id, public: (e.currentTarget as HTMLInputElement).checked })}
          />
          <span>{app.t('live.public')}</span>
        </label>
        {#if table.public}
          <div class="row wrap">
            <label class="inline">
              {app.t('search.valueFrom')}
              <input
                type="number"
                inputmode="numeric"
                step="100"
                placeholder="–"
                value={table.minValue ?? ''}
                onchange={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  app.tableSend(id, { t: 'settings', tableId: id, minValue: v === '' ? null : Math.round(Number(v)) });
                }}
              />
            </label>
            <label class="inline">
              {app.t('search.valueTo')}
              <input
                type="number"
                inputmode="numeric"
                step="100"
                placeholder="–"
                value={table.maxValue ?? ''}
                onchange={(e) => {
                  const v = (e.currentTarget as HTMLInputElement).value;
                  app.tableSend(id, { t: 'settings', tableId: id, maxValue: v === '' ? null : Math.round(Number(v)) });
                }}
              />
            </label>
          </div>
        {/if}
        <label class="inline">
          {app.t('live.autoStart')}
          <select
            value={table.autoStart ? String(table.autoStart) : ''}
            onchange={(e) => {
              const v = (e.currentTarget as HTMLSelectElement).value;
              app.tableSend(id, { t: 'settings', tableId: id, autoStart: v ? Number(v) : null });
            }}
          >
            <option value="">{app.t('live.autoStartOff')}</option>
            {#each [2, 3, 4, 5, 6] as n (n)}<option value={String(n)}>{app.t('live.autoStartAt', { n })}</option>{/each}
          </select>
        </label>
      {:else}
        <p class="hint">
          {table.autoStart ? app.t('live.waitAuto', { n: table.autoStart }) : app.t('live.waitHost', { name: name(table.hostId) })}
        </p>
      {/if}
      {#if table.public}<p class="hint">{app.t('live.isPublic')}</p>{/if}
      {#if table.mode === 'slow'}<p class="hint">{app.t('live.slowMark', { h: table.turnHours ?? 24 })} · {app.t('live.slowHint')}</p>{/if}
      {#if crossServer}<p class="hint">{app.t('live.unrated')}</p>{/if}
      {#if invitable.length && !remote}
        <h2>{app.t('follow.inviteTitle')}</h2>
        <ul class="seats">
          {#each invitable as f (f.accountId)}
            <li>
              <span>{f.displayName}</span>
              <span class="friend-status {f.status}">{app.t(`follow.status.${f.status}` as MessageKey)}</span>
              <span class="seat-actions">
                <button
                  class="link"
                  disabled={invitedNow.includes(f.accountId)}
                  onclick={() => {
                    app.tableSend(id, { t: 'invite', tableId: id, userId: f.accountId });
                    invitedNow = [...invitedNow, f.accountId];
                  }}>{invitedNow.includes(f.accountId) ? app.t('follow.inviteSent') : app.t('follow.invite')}</button
                >
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
    <button class="link delete-play" onclick={() => (confirmLeave = true)}>{app.t('live.leaveTable')}</button>
  {:else if g}
    {#if table.status === 'playing'}<LandscapeHint {app} cards={hand.length} />{/if}
    <div class="others" bind:this={othersEl}>
      {#each table.seats as s (s.userId)}
        <span class:current={g.current === s.userId} class:left={s.left}>
          <b>{app.playerLabel(id, s.userId, s.name)}</b>{#if s.leaver}<LeaverMark {app} />{/if}
          {#if s.left}{app.t('play.hasLeft')}{:else}<CardCount {app} n={g.handSizes[s.userId] ?? 0} />{g.cameOut[s.userId] ? ` · ${app.t('play.out')}` : ''}{#if !s.bot}{' · '}{#if s.connected}<Ping {app} ms={pingOf(s.userId)} />{:else}⚡{/if}{/if}{/if}
          {#if !s.left && bubble(s.userId)}<span class="bubble" role="status">{bubble(s.userId)}</span>{/if}
        </span>
      {/each}
      {#if secondsLeft !== null && g.phase !== 'over'}
        <span class="timer" class:urgent={secondsLeft <= 10} role="timer">⏱ {secondsLeft} s</span>
      {/if}
      {#if slowLeft && g.phase !== 'over'}
        <span class="timer" role="timer">⏳ {slowLeft}</span>
      {/if}
    </div>

    {#if table.status === 'finished' || g.phase === 'finished'}
      <table class="scores">
        <thead><tr><th>{app.t('play.place')}</th><th></th><th class="num">{app.t('play.total')}</th></tr></thead>
        <tbody>
          {#each g.standings as s (s.playerId)}
            <tr class:win={s.place === 1}><td>{s.place}.</td><td>{name(s.playerId)}</td><td class="num">{s.total}</td></tr>
          {/each}
        </tbody>
      </table>
      <button class="primary big" onclick={() => app.home()}>{app.t('play.home')}</button>
    {:else if g.phase === 'over' && g.lastRound && reviewLeft === null}
      <section class="round-over">
        <h2>{app.t('play.roundOver', { n: g.roundIndex + 1 })}</h2>
        <p>{outText ?? (g.lastRound.winnerId ? app.t('play.roundWinner', { name: name(g.lastRound.winnerId) }) : app.t('play.roundNoWinner'))}</p>
        <table class="scores">
          <tbody>
            {#each Object.entries(g.lastRound.points) as [uid, pts] (uid)}
              <tr class:win={uid === g.lastRound.winnerId}><td>{name(uid)}</td><td class="num">{pts}</td></tr>
            {/each}
          </tbody>
        </table>
        <p class="hint">{app.t('live.nextRoundSoon')}</p>
      </section>
    {:else}
      {#if reviewLeft !== null && g.lastRound}
        <p class="banner ok review" role="status">
          {g.lastRound.winnerId ? app.t('play.reviewOut', { name: name(g.lastRound.winnerId), s: reviewLeft }) : app.t('play.reviewNoWinner', { s: reviewLeft })}
        </p>
        {#if outText}<p class="out-summary" role="status">{outText}{#if freshCards.size}<br /><span class="hint"><span class="swatch fresh" aria-hidden="true"></span>{app.t('play.outHighlight')}</span>{/if}</p>{/if}
      {/if}
      <section class="table">
        <div class="piles">
          <button class="pile" disabled={!myTurn || g.phase !== 'draw'} onclick={() => app.tableSend(id, { t: 'draw', tableId: id, source: 'pile' })} aria-label={app.t('play.drawPile')}>
            <div class="pc"><PlayingCard card={null} faceDown /></div>
            <span class="pilecount">{g.drawPileSize}</span>
          </button>
          <button class="pile" disabled={!myTurn || g.phase !== 'draw' || g.discardTop === null} onclick={() => app.tableSend(id, { t: 'draw', tableId: id, source: 'discard' })} aria-label={app.t('play.discardPile')}>
            {#if g.discardTop !== null}
              <div class="pc"><PlayingCard card={g.discardTop} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
            {:else}
              <div class="pc empty"></div>
            {/if}
            <span class="pilecount">{app.t('play.discardPile')}</span>
          </button>
          <button class="secondary zoom-open" onclick={() => (zoom = 'all')}>🔍 {app.t('zoom.open')}</button>
        </div>
        <div class="table-melds">
        {#each owners as owner (owner.userId)}
          <div class="who">{name(owner.userId)}<button class="link zoom-player" aria-label={app.t('zoom.player', { name: name(owner.userId) })} onclick={() => (zoom = owner.userId)}>🔍</button></div>
          <div class="melds">
            {#each melds.filter((m) => m.owner === owner.userId) as meld (meld.id)}
              {#if mode === 'take'}
                <div class="meld takeable">
                  {#each meld.cards as c, i (c)}
                    <button class="pc small" onclick={() => stage({ type: 'take', take: { meldId: meld.id, cards: [c] } })}>
                      <PlayingCard card={c} standsFor={meld.faces[i] ?? null} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
                    </button>
                  {/each}
                </div>
              {:else}
                <button class="meld" class:pickable={mode === 'layoff'} disabled={mode !== 'layoff'} onclick={() => pickMeld(meld)}>
                  {#each meldSlots(meld) as slot ('free' in slot ? `free-${slot.free}` : slot.card)}
                    {#if 'free' in slot}
                      <div class="pc small free-slot" aria-label={app.t('play.freeSlot', { card: slotLabel(slot, app.lang) })}>
                        <span style:color={slotColor(slot.free, app.cardColors)}>{slotLabel(slot, app.lang)}</span>
                      </div>
                    {:else}
                      <div class="pc small" class:fresh={freshCards.has(slot.card)}><PlayingCard card={slot.card} standsFor={meld.faces[slot.index] ?? null} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
                    {/if}
                  {/each}
                </button>
              {/if}
            {/each}
          </div>
        {/each}
        </div>
      </section>

      {#if bench.length}
        <div class="handbar"><span>{app.t('play.bench', { n: bench.length })}</span></div>
        <div class="hand bench" style:--n={bench.length}>
          {#each bench as c (c)}
            <button class="pc" class:sel={selected.includes(c)} onclick={() => toggle(c)}>
              <PlayingCard card={c} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
            </button>
          {/each}
        </div>
      {/if}

      <div class="handbar">
        <span>{app.t('play.yourHand', { n: hand.length })}</span>
        <HandSortBar {app} canMove={focusedCard !== null && hand.includes(focusedCard)} onArrow={arrowMove} />
      </div>
      <div class="hand" style:--n={hand.length} bind:this={handEl} use:dragSort={{ onMove: moveHand }}>
        {#each hand as c (c)}
          <button class="pc" data-card={c} onfocus={() => (focusedCard = c)} class:sel={selected.includes(c)} class:drawn={c === drawnCard && !selected.includes(c)} class:combo={combos.has(c)} class:combo-joker={jokerCombos.has(c)} class:fits={fitsTable.has(c)} aria-pressed={selected.includes(c)} aria-disabled={!myTurn || g.phase !== 'play'} onclick={() => myTurn && g.phase === 'play' && toggle(c)}>
            <PlayingCard card={c} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
          </button>
        {/each}
      </div>
      {#if practice && (combos.size || jokerCombos.size || fitsTable.size)}
        <ul class="legend" aria-label={app.t('hint.legend')}>
          {#if combos.size}<li><span class="swatch combo" aria-hidden="true"></span>{app.t('hint.combos')}</li>{/if}
          {#if jokerCombos.size}<li><span class="swatch combo-joker" aria-hidden="true"></span>{app.t('hint.combosJoker')}</li>{/if}
          {#if fitsTable.size}<li><span class="swatch fits" aria-hidden="true"></span>{app.t('hint.fitsTable')}</li>{/if}
        </ul>
      {/if}

      {#if myTurn && g.phase !== 'over'}
        <p class="your-turn" role="status">{app.t('live.yourTurn')}</p>
      {/if}
      {#if drawNow}
        <p class="draw-status" role="status">{feedLine(drawNow, (u) => name(u), app.t, app.lang)}</p>
      {/if}
      {#if !myTurn && g.phase !== 'over'}
        <p class="hint">{app.t('live.waitTurn', { name: name(g.current) })}</p>
      {:else if g.phase === 'draw'}
        <p class="hint">{app.t('play.drawHint')}</p>
      {/if}

      {#if myTurn && g.phase === 'play'}
        <div class="actions row wrap">
          <button class="secondary" onclick={lay}>{app.t('play.lay')}</button>
          <button class="secondary" class:active={mode === 'layoff'} onclick={() => (mode = mode === 'layoff' ? 'normal' : 'layoff')}>{app.t('play.layOff')}</button>
          {#if table.options.robberRummy}
            <button class="secondary" class:active={mode === 'take'} onclick={() => (mode = mode === 'take' ? 'normal' : 'take')}>{app.t('play.take')}</button>
          {/if}
          <button class="primary" onclick={discard}>{app.t('play.discard')}</button>
          {#if staged.length}<button class="link" onclick={() => ((staged = []), (selected = []))}>{app.t('play.undo')}</button>{/if}
        </div>
      {/if}
    {/if}

    {#if floating.length}
      <div class="floating-bubbles" role="status">
        {#each floating as f (f.id)}<span class="bubble-float">{f.text}</span>{/each}
      </div>
    {/if}
    {#if table.status === 'playing' && g.phase !== 'finished'}
      <MoveFeed {app} feed={g.feed ?? []} name={(u) => name(u)} />
    {/if}
    {#if table.status === 'playing'}
      <div class="row wrap">
        <button class="secondary" onclick={() => (quickOpen = !quickOpen)} aria-expanded={quickOpen}>💬 {app.t('live.quick')}</button>
        <button class="link delete-play" onclick={() => (confirmLeave = true)}>{app.t('live.leaveGame')}</button>
      </div>
      {#if quickOpen}
        <div class="ask quick-menu">
          <div class="row wrap">
            {#each QUICK_EMOJIS as e (e)}<button class="secondary emoji" onclick={() => quick(e)}>{e}</button>{/each}
          </div>
          <div class="row wrap">
            {#each QUICK_MESSAGES as k (k)}<button class="secondary" onclick={() => quick(k)}>{app.t(`quick.${k}` as MessageKey)}</button>{/each}
          </div>
          <div class="row wrap">
            {#each table.seats.filter((s) => s.userId !== me) as s (s.userId)}
              <label class="inline small">
                <input
                  type="checkbox"
                  checked={app.mutedPlayers.includes(s.userId)}
                  onchange={(e) =>
                    (app.mutedPlayers = (e.currentTarget as HTMLInputElement).checked
                      ? [...app.mutedPlayers, s.userId]
                      : app.mutedPlayers.filter((x) => x !== s.userId))}
                />
                {app.t('live.mute', { name: s.name })}
              </label>
              <button class="link small" onclick={() => (askBlock = s)}>{app.t('live.blockName', { name: s.name })}</button>
            {/each}
          </div>
        </div>
      {/if}
    {/if}
  {/if}
</main>

{#if placement}
  <PlacementPicker {app} items={placement.items} onpick={(i) => placement?.pick(i)} oncancel={() => (placement = null)} />
{/if}

{#if zoom !== null && table}
  <TableZoom
    fresh={freshCards}
    {app}
    owners={table.seats.map((x) => ({ id: x.userId, name: app.playerLabel(id, x.userId, x.name) }))}
    {melds}
    discardTop={g?.discardTop ?? null}
    bind:area={zoom}
    onclose={() => (zoom = null)}
  />
{/if}

{#if askKick}
  <Confirm
    {app}
    message={app.t('live.kickConfirm', { name: askKick.name })}
    confirmLabel={app.t('live.kick')}
    danger
    onconfirm={() => {
      app.tableSend(id, { t: 'kick', tableId: id, userId: askKick!.userId });
      askKick = null;
    }}
    oncancel={() => (askKick = null)}
  />
{/if}

{#if askBlock}
  <Confirm
    {app}
    message={app.t('live.blockConfirm', { name: askBlock.name })}
    confirmLabel={app.t('live.block')}
    danger
    onconfirm={() => {
      // Blocked by the id the home server knows ("id@server" for players of other servers).
      void block(app.fullIdAt(id, askBlock!.userId));
      askBlock = null;
    }}
    oncancel={() => (askBlock = null)}
  />
{/if}

{#if confirmLeave}
  <Confirm
    {app}
    message={table?.status === 'playing' ? app.t('live.leaveGameConfirm') : app.t('live.leaveTableConfirm')}
    confirmLabel={table?.status === 'playing' ? app.t('live.leaveGame') : app.t('live.leaveTable')}
    danger
    onconfirm={() => {
      confirmLeave = false;
      app.tableSend(id, { t: 'leave', tableId: id });
      app.home();
    }}
    oncancel={() => (confirmLeave = false)}
  />
{/if}
