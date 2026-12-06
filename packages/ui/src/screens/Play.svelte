<script lang="ts">
  import { meldSlots, slotColor, slotLabel } from '../meldSlots';
  import LandscapeHint from '../components/LandscapeHint.svelte';
  import { play } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import Confirm from '../components/Confirm.svelte';
  import { turnErrorText } from '../turnText';
  import CardCount from '../components/CardCount.svelte';
  import PlacementPicker from '../components/PlacementPicker.svelte';
  import PlayingCard from '../components/PlayingCard.svelte';
  import TableZoom from '../components/TableZoom.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { layoffItems, meldItems, type PlacementItem } from '../placement';
  import type { AppState } from '../state.svelte';
  import { tick, untrack } from 'svelte';
  import HandSortBar from '../components/HandSortBar.svelte';
  import { dragSort } from '../dragSort';
  import { decideBot, type BotDecision } from '../botThink';
  import { feedLine, goingOutTurn, laidCards, turnParts } from '../feedText';
  /** Time kept free of thinking within a bot step (saving, drawing the screen). */
  const BOT_THINK_SPARE_MS = 500;

  let { app, id }: { app: AppState; id: string } = $props();

  const game = $derived(app.playGame(id));
  const round = $derived(game?.round ?? null);
  const current = $derived(game && round ? game.players[round.current]! : null);

  /** The player who has tapped "show my cards"; null shows the hand-over screen. */
  let revealedFor = $state<string | null>(null);
  /** Actions built in this turn, played together with the discard. */
  let staged = $state<play.TurnAction[]>([]);
  let selected = $state<play.CardId[]>([]);
  let mode = $state<'normal' | 'layoff' | 'take'>('normal');
  let message = $state<{ ok: boolean; text: string } | null>(null);
  let askChallenger = $state(false);
  /** Asks where a joker or an ace goes: the possible arrangements and what to do with the chosen one. */
  let placement = $state<{ items: PlacementItem[]; pick: (i: number) => void } | null>(null);
  /** Zoom mode at the table: which area is shown enlarged (null: off). */
  let zoom = $state<string | null>(null);
  let confirmDelete = $state(false);
  let askLeave = $state(false);
  let leaveWho = $state<string | null>(null);

  async function leave() {
    if (!game || !leaveWho) return;
    const who = name(leaveWho);
    await save(play.leaveGame(game, leaveWho));
    leaveWho = null;
    askLeave = false;
    resetTurnUi();
    revealedFor = null;
    message = { ok: false, text: app.t('play.left', { name: who }) };
  }

  const name = (pid: string | null | undefined) => game?.players.find((p) => p.id === pid)?.name ?? '';
  const turnText = (code: string) => turnErrorText(app, code);
  const violationText = (v: play.Violation[]) =>
    v.map((x) => app.t(`violation.${x.code}` as MessageKey)).join('; ');

  // ---- Computer opponents (3.8.0) ----
  /** A bot is playing: the app makes its moves, people only watch. */
  const botTurnNow = $derived(!!current?.bot && !!round && round.phase !== 'over');
  const humans = $derived(game ? play.activePlayers(game).filter((p) => !p.bot) : []);
  /** The only person on this device (with bots): no hand-over needed, the hand stays visible. */
  const soloHuman = $derived(humans.length === 1 ? humans[0]! : null);
  /** Whose hand is shown: the current player, or while a bot plays the only person at the device. */
  const viewer = $derived(botTurnNow ? soloHuman : current);

  const preview = $derived.by(() => {
    if (!game || !round || !current || round.phase !== 'play' || botTurnNow) return null;
    try {
      return play.previewActions(game, current.id, staged);
    } catch {
      return null;
    }
  });
  /** Own hand order is kept per game, round and player (3.6.0). */
  const keyOf = (playerId: string) => `play:${id}:${round?.index ?? 0}:${playerId}`;
  const handKey = $derived(viewer ? keyOf(viewer.id) : '');
  const hand = $derived.by(() => {
    if (!round || !viewer) return [];
    const cards = (viewer.id === current?.id ? preview?.hand : undefined) ?? round.hands[viewer.id] ?? [];
    return app.arrangeHand(cards, handKey);
  });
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

  const melds = $derived(preview?.melds ?? round?.melds ?? []);
  /** Robber rummy: cards taken from the table this turn, still to be laid again. */
  const bench = $derived(preview?.bench ?? []);
  const practice = $derived(!!game?.options.practiceMode);
  const rules = $derived({ limitedRunLength: !!game?.options.limitedRunLength });

  // ---- Practice mode hints (9.14) ----
  const combos = $derived(practice && preview ? play.cardsInCombinations(preview.hand, rules) : new Set<number>());
  const jokerCombos = $derived(practice && preview ? play.cardsInJokerCombinations(preview.hand, rules) : new Set<number>());
  const targets = $derived(practice && selected.length ? new Set(play.layoffTargets(melds, selected, rules)) : new Set<string>());
  const tip = $derived(practice && preview ? play.discardTip(preview.hand, round?.drawnFromDiscard ?? null, rules, melds) : null);
  /** Cards of the hand that fit the table now (lay off or joker swap); only after coming out. */
  const fitsTable = $derived.by(() => {
    if (!practice || !preview || !round || !current || !(round.cameOut[current.id] || staged.some((a) => a.type === 'meld'))) return new Set<number>();
    return new Set(preview.hand.filter((c) => play.layoffTargets(melds, [c], rules).length > 0));
  });
  const contractHint = $derived.by(() => {
    if (!practice || !game || !round || !current || !preview || round.cameOut[current.id]) return null;
    const def = game.rounds[round.index]!;
    const req = play.requirementsOf(def);
    if (req === null) {
      if (play.firstLapBlocksComeOut(game, round, current.id)) {
        return play.canLayAllButOne(preview.hand, rules) ? app.t('hint.canComeOutLater') : app.t('hint.firstLap');
      }
      return play.canLayAllButOne(preview.hand, rules) ? app.t('hint.canComeOut') : app.t('hint.handRoundNotYet');
    }
    const st = play.contractStatus(preview.hand, req, rules, game.options.exactContractLength);
    // Rulebook 5: no coming out in the first lap (unless 9.12).
    if (play.firstLapBlocksComeOut(game, round, current.id)) {
      return st.canComeOut ? app.t('hint.canComeOutLater') : app.t('hint.firstLap');
    }
    if (st.canComeOut) return app.t('hint.canComeOut');
    return app.t('hint.missing', {
      parts: req
        .map((r, i) => app.t(r.kind === 'run' ? 'hint.partRun' : 'hint.partSet', { need: r.length, have: st.best[i] ?? 0 }))
        .join(', '),
    });
  });
  /** Several people play on this device: name whose hand is shown instead of "your hand". */
  const sharedDevice = $derived(humans.length > 1);
  const owners = $derived(game ? game.players.filter((p) => melds.some((m) => m.owner === p.id)) : []);
  // Practice mode: open cards, no hiding between turns.
  const showHand = $derived(
    !!current &&
      (botTurnNow || revealedFor === current.id || !!game?.options.practiceMode || soloHuman?.id === current.id) &&
      round?.phase !== 'over',
  );

  // Turn timer (9.3): runs while the hand is shown; on expiry the app plays the turn (4.1).
  let deadline = $state<number | null>(null);
  let now = $state(Date.now());
  const timerSecs = $derived(game?.options.turnTimerSeconds ?? 0);
  /** Changes only when a new turn starts (not on the draw), so the timer is not reset mid-turn. */
  const turnKey = $derived(
    showHand && !botTurnNow && current && round ? `${round.index}:${current.id}:${round.turns[current.id]}:${round.log.length}` : null,
  );
  $effect(() => {
    const secs = timerSecs;
    if (!secs || turnKey === null) {
      deadline = null;
      return;
    }
    deadline = Date.now() + secs * 1000;
    const timer = setInterval(() => {
      now = Date.now();
      if (deadline !== null && now >= deadline) {
        clearInterval(timer);
        void timeout();
      }
    }, 250);
    return () => clearInterval(timer);
  });
  const secondsLeft = $derived(deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000)));

  // 4.0.3: after someone went out the table stays visible for 15 s (checking, challenging),
  // then the round's result is shown. Counted from the end of the round (also after a restart).
  const REVIEW_MS = 15_000;
  // 4.3.0: how the round was won (summary and the cards laid in that turn).
  const outTurn = $derived(round?.phase === 'over' ? goingOutTurn(round.feed) : null);
  const freshCards = $derived(laidCards(outTurn));
  const outText = $derived(
    outTurn
      ? round?.instantHand
        ? app.t('play.outInstant', { name: name(outTurn.player), what: turnParts(outTurn, app.t, app.lang) })
        : feedLine(outTurn, (pid) => name(pid), app.t, app.lang)
      : null,
  );
  const overKey = $derived(round?.phase === 'over' ? `${round.index}:${round.log.length}` : null);
  let reviewEnd = $state<{ key: string; at: number } | null>(null);
  let reviewNow = $state(Date.now());
  $effect(() => {
    const key = overKey;
    if (key === null || reviewEnd?.key === key) return;
    const ended = round?.endedAt ? Date.parse(round.endedAt) : Date.now();
    reviewEnd = { key, at: ended + REVIEW_MS };
    reviewNow = Date.now();
  });
  const reviewLeft = $derived(
    reviewEnd && reviewEnd.key === overKey && reviewNow < reviewEnd.at ? Math.ceil((reviewEnd.at - reviewNow) / 1000) : null,
  );
  $effect(() => {
    if (reviewLeft === null) return;
    const t = setInterval(() => (reviewNow = Date.now()), 250);
    return () => clearInterval(t);
  });
  let alertedTimer = false;
  $effect(() => {
    const low = secondsLeft !== null && secondsLeft <= 10 && secondsLeft > 0;
    if (low && !alertedTimer) app.notifyAlert('timer');
    alertedTimer = low;
  });

  async function timeout() {
    if (!game || !current) return;
    const who = current.name;
    try {
      await save(play.autoTurn(game, current.id, play.secureRandom));
      resetTurnUi();
      revealedFor = null;
      message = { ok: false, text: app.t('play.timeUp', { name: who }) };
    } catch (e) {
      message = { ok: false, text: turnText(e instanceof play.TurnError ? e.code : String(e)) };
    }
  }


  // The bot moves after BOT_STEP_MS: first the draw, then laying down and discarding.
  // 4.2.0: it thinks during that pause (in a web worker), so waiting and thinking overlap.
  const botKey = $derived(
    botTurnNow && round && current && !askChallenger && !askLeave && !leaveWho
      ? `${round.index}:${current.id}:${round.phase}:${round.log.length}:${round.turns[current.id]}`
      : null,
  );
  let botBusy = false;
  $effect(() => {
    const key = botKey;
    if (key === null) return;
    const started = Date.now();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const decision = untrack(() => {
      const g = app.playGame(id);
      const p = g?.round ? g.players[g.round.current] : undefined;
      // A wrong turn before: the bots decide about a challenge first (botStep handles it).
      const thinkNow = !!g?.round && !!p?.bot && g.round.phase !== 'over' && !(challengeKey !== null && challengeKey !== challengeDecided);
      return thinkNow ? decideBot(g!, p!.id, play.BOT_STEP_MS - BOT_THINK_SPARE_MS).catch(() => null) : Promise.resolve(null);
    });
    void decision.then((d) => {
      if (cancelled) return;
      timer = setTimeout(() => void botStep(key, d), Math.max(0, play.BOT_STEP_MS - (Date.now() - started)));
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });
  async function botStep(key: string, decision: BotDecision | null) {
    const g = app.playGame(id);
    if (botBusy || !g?.round || g.finished) return;
    const p = g.players[g.round.current]!;
    if (!p.bot || g.round.phase === 'over') return;
    // A wrong turn before: the bots decide about a challenge before the next one draws.
    if (challengeKey !== null && challengeKey !== challengeDecided && (await botChallenge(challengeKey))) return;
    // The game changed while the bot was thinking: decide anew for the current state.
    const d = decision && key === botKey ? decision : null;
    botBusy = true;
    try {
      if (g.round.phase === 'draw') {
        const source = d && 'draw' in d ? d.draw : play.botDraw(g, p.id, play.secureRandom);
        await save(play.draw(g, p.id, source, play.secureRandom));
      } else {
        const turn = d && 'turn' in d ? d.turn : play.botTurn(g, p.id, play.secureRandom);
        await save(play.playTurn(g, p.id, turn, new Date().toISOString()));
      }
      message = null;
    } catch {
      // Should not happen (every bot turn is checked); play on like the turn timer does.
      try {
        await save(play.autoTurn(g, p.id, play.secureRandom));
      } catch {
        // nothing more to do
      }
    } finally {
      botBusy = false;
    }
  }
  const botStatus = $derived.by(() => {
    if (!botTurnNow || !current || !round) return '';
    if (round.phase === 'play' && round.drawnFromDiscard !== null) return app.t('bot.tookDiscard', { name: current.name });
    if (round.phase === 'play' && round.lastDrawn != null) return app.t('bot.drew', { name: current.name });
    return app.t('bot.turn', { name: current.name });
  });

  async function save(next: play.PlayGame) {
    await app.savePlay({ ...next, updatedAt: new Date().toISOString() });
    // A finished game goes to the statistics on the server (or waits for a connection).
    if (next.finished) void app.uploadFinishedGames();
  }

  function resetTurnUi() {
    staged = [];
    selected = [];
    mode = 'normal';
    placement = null;
  }

  /** The card just drawn stays raised until it is tapped once. */
  let drawnSeen = $state<play.CardId | null>(null);
  const drawnCard = $derived(round?.phase === 'play' && round.lastDrawn != null && round.lastDrawn !== drawnSeen ? round.lastDrawn : null);
  function toggle(card: play.CardId) {
    if (card === drawnCard) drawnSeen = card;
    message = null;
    selected = selected.includes(card) ? selected.filter((c) => c !== card) : [...selected, card];
  }

  async function doDraw(source: 'pile' | 'discard') {
    if (!game || !round || !current || round.phase !== 'draw') return;
    try {
      await save(play.draw(game, current.id, source, play.secureRandom));
      message = null;
    } catch (e) {
      message = { ok: false, text: turnText(e instanceof play.TurnError ? e.code : String(e)) };
    }
  }

  function stage(action: play.TurnAction) {
    if (!game || !current) return;
    try {
      play.previewActions(game, current.id, [...staged, action]);
      staged = [...staged, action];
      selected = [];
      mode = 'normal';
      message = null;
    } catch (e) {
      message = { ok: false, text: turnText(e instanceof play.TurnError ? e.code : String(e)) };
    }
  }

  /**
   * One button for runs and sets: the cards decide which it is. Where a joker or an ace
   * could go to more than one place (end of the run, ace low or high, suit of a joker in
   * a set) the player is asked; the arrangement is shown with what each card stands for.
   */
  function lay() {
    if (selected.length === 0) return (message = { ok: false, text: app.t('play.selectCards') });
    const cards = [...selected];
    const options = play.meldOptions(cards, rules);
    const build = (o: play.MeldOption): play.TurnAction => ({
      type: 'meld',
      meld: { kind: o.kind, cards: o.cards, ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) },
    });
    if (options.length === 0) {
      // Not a valid combination: with automatic checking say so at once, otherwise lay it
      // anyway – someone may challenge it (rulebook 4.1).
      if (game?.options.autoValidation) return (message = { ok: false, text: app.t('play.noMeld') });
      return stage(
        play.guessKind(cards) === 'set'
          ? { type: 'meld', meld: { kind: 'set', cards } }
          : { type: 'meld', meld: { kind: 'run', cards: play.arrangeRun(cards) } },
      );
    }
    if (options.length === 1) return stage(build(options[0]!));
    placement = { items: meldItems(app, options), pick: (i) => ((placement = null), stage(build(options[i]!))) };
  }

  function startLayoff() {
    if (selected.length === 0) return (message = { ok: false, text: app.t('play.selectCards') });
    mode = 'layoff';
    message = { ok: true, text: app.t('play.layOffPick') };
  }

  /** Lay off on a meld – or swap a joker if exactly its card is selected. */
  function pickMeld(meld: play.Meld) {
    if (mode !== 'layoff' || !game) return;
    if (selected.length === 1 && !play.isJoker(selected[0]!)) {
      const card = play.cardOf(selected[0]!);
      const i = meld.cards.findIndex(
        (c, k) => play.isJoker(c) && meld.faces[k]?.rank === card.rank && meld.faces[k]?.suit === card.suit,
      );
      if (i >= 0) return stage({ type: 'swap', swap: { meldId: meld.id, joker: meld.cards[i]!, card: selected[0]! } });
    }
    const options = play.layoffOptions(meld, selected, rules);
    const build = (o: play.LayoffOption): play.TurnAction => ({
      type: 'layoff',
      layoff: { meldId: meld.id, cards: o.cards, ...(o.atStart ? { atStart: true } : {}), ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) },
    });
    if (options.length === 1) return stage(build(options[0]!));
    if (options.length > 1) {
      placement = { items: layoffItems(app, meld, options), pick: (i) => ((placement = null), stage(build(options[i]!))) };
      return;
    }
    // Does not fit: with automatic checking say so, otherwise lay it anyway (challenge).
    if (game.options.autoValidation) return (message = { ok: false, text: app.t('play.noLayoff') });
    if (meld.kind === 'run') {
      const cards = play.arrangeRun(selected);
      const atEnd = play.layOff(meld, { meldId: meld.id, cards }, rules).check.ok;
      const startCards = play.arrangeRun(selected, true);
      const atStart = !atEnd && play.layOff(meld, { meldId: meld.id, cards: startCards, atStart: true }, rules).check.ok;
      return stage({ type: 'layoff', layoff: { meldId: meld.id, cards: atStart ? startCards : cards, atStart } });
    }
    stage({ type: 'layoff', layoff: { meldId: meld.id, cards: [...selected] } });
  }

  function startTake() {
    mode = mode === 'take' ? 'normal' : 'take';
    selected = [];
    message = mode === 'take' ? { ok: true, text: app.t('play.takePick') } : null;
  }

  /** Robber rummy: a card from the table goes onto the workbench. */
  function takeCard(meld: play.Meld, card: play.CardId) {
    if (mode !== 'take') return;
    stage({ type: 'take', take: { meldId: meld.id, cards: [card] } });
    mode = 'take';
    message = { ok: true, text: app.t('play.takePick') };
  }

  async function discard() {
    if (!game || !current) return;
    if (bench.length) return (message = { ok: false, text: app.t('play.benchNotEmpty') });
    if (selected.length !== 1) return (message = { ok: false, text: app.t('play.selectOne') });
    const turn: play.TurnInput = { actions: staged, discard: selected[0]! };
    try {
      if (game.options.autoValidation) {
        const v = play.checkTurn(game, current.id, turn);
        if (v.length) return (message = { ok: false, text: app.t('play.wrongTurn', { reasons: violationText(v) }) });
      }
      await save(play.playTurn(game, current.id, turn, new Date().toISOString()));
      resetTurnUi();
      revealedFor = null;
      message = null;
    } catch (e) {
      if (e instanceof play.RuleViolationError) {
        message = { ok: false, text: app.t('play.wrongTurn', { reasons: violationText(e.violations) }) };
      } else {
        message = { ok: false, text: turnText(e instanceof play.TurnError ? e.code : String(e)) };
      }
    }
  }

  const canChallenge = $derived(!!round?.lastTurn && !round.lastTurn.challenged && !game?.options.autoValidation);

  // 4.0.0: computer opponents challenge wrong turns of people (only without automatic checking).
  const challengeKey = $derived(
    round?.lastTurn && canChallenge && round.lastTurn.violations.length > 0 && game?.players.some((p) => p.bot)
      ? `${round.index}:${round.log.length}:${round.lastTurn.player}`
      : null,
  );
  let challengeDecided = '';
  $effect(() => {
    const key = challengeKey;
    if (key === null || key === challengeDecided) return;
    const timer = setTimeout(() => void botChallenge(key), play.BOT_STEP_MS / 2);
    return () => clearTimeout(timer);
  });
  /** Decides once per turn whether a bot challenges it; true if one did. */
  async function botChallenge(key: string): Promise<boolean> {
    if (challengeDecided === key) return false;
    challengeDecided = key;
    const g = app.playGame(id);
    if (!g) return false;
    const who = play.botChallenger(g, play.secureRandom);
    if (!who) return false;
    await doChallenge(who);
    return true;
  }

  async function doChallenge(challenger: string) {
    if (!game || !round?.lastTurn) return;
    askChallenger = false;
    const player = round.lastTurn.player;
    const { game: next, result } = play.challenge(game, challenger);
    await save(next);
    revealedFor = null;
    resetTurnUi();
    const byBot = game.players.find((p) => p.id === challenger)?.bot ? `${app.t('bot.challenges', { name: name(challenger) })} ` : '';
    message = result.wrong
      ? { ok: false, text: `${byBot}${app.t('play.challengeWrong', { name: name(player) })} (${violationText(result.violations)})` }
      : { ok: true, text: `${byBot}${app.t('play.challengeRight', { name: name(player) })}` };
  }

  async function nextRound() {
    if (!game) return;
    await save(play.finishRound(game, play.secureRandom));
    revealedFor = null;
    message = null;
    resetTurnUi();
  }

  async function deleteGame() {
    await app.removePlay(id);
    app.home();
  }

  const roundLabel = $derived(
    game && round
      ? app.t('play.round', { n: round.index + 1, total: game.rounds.length, contract: app.roundName(game.rounds[round.index]) })
      : '',
  );
  const standings = $derived(game ? play.playStandings(game) : []);
</script>

<TopBar {app} title={game?.finished ? app.t('play.gameOver') : roundLabel} />

{#if !game}
  <main class="content"><p class="muted">…</p></main>
{:else if game.finished}
  <main class="content">
    <table class="scores">
      <thead>
        <tr><th>{app.t('play.place')}</th><th></th><th class="num">{app.t('play.total')}</th></tr>
      </thead>
      <tbody>
        {#each standings as s (s.playerId)}
          <tr class:win={s.place === 1}>
            <td>{s.place}.</td>
            <td>
              {name(s.playerId)}
              {#if game.players.find((p) => p.id === s.playerId)?.leftInRound !== undefined}
                <span class="muted">· {app.t('play.hasLeft')}</span>
              {/if}
            </td>
            <td class="num">{s.total}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <button class="primary big" onclick={() => app.home()}>{app.t('play.home')}</button>
    <button class="secondary" onclick={() => (confirmDelete = true)}>{app.t('play.delete')}</button>
  </main>
{:else if round && current}
  <main class="content play">
    {#if message}
      <p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>
    {/if}
    {#if botStatus}
      <p class="banner ok bot-status" role="status">{botStatus}</p>
    {/if}

    <LandscapeHint {app} cards={hand.length} />
    <div class="others">
      {#each game.players as p, i (p.id)}
        <span class:current={i === round.current} class:left={p.leftInRound !== undefined}>
          <b>{p.name}</b>
          {#if p.leftInRound !== undefined}
            {app.t('play.hasLeft')}
          {:else}
            <CardCount {app} n={(p.id === current.id && preview ? preview.hand.length : round.hands[p.id]?.length) ?? 0} />{round
              .cameOut[p.id]
              ? ` · ${app.t('play.out')}`
              : ''}
          {/if}
        </span>
      {/each}
      {#if secondsLeft !== null}
        <span class="timer" class:urgent={secondsLeft <= 10} role="timer">⏱ {secondsLeft} s</span>
      {/if}
    </div>

    {#if round.phase === 'over' && reviewLeft === null}
      <section class="round-over">
        <h2>{app.t('play.roundOver', { n: round.index + 1 })}</h2>
        <p>
          {#if outText}
            {outText}
          {:else if round.winner}
            {round.instantHand ? app.t('play.roundInstant', { name: name(round.winner) }) : app.t('play.roundWinner', { name: name(round.winner) })}
          {:else}
            {app.t('play.roundNoWinner')}
          {/if}
        </p>
        <table class="scores">
          <tbody>
            {#each Object.entries(play.scoreRound(game, round).points) as [pid, pts] (pid)}
              <tr class:win={pid === round.winner}><td>{name(pid)}</td><td class="num">{pts}</td></tr>
            {/each}
          </tbody>
        </table>
        {#if canChallenge}
          <p class="hint">{app.t('play.challengeWindow')}</p>
          <button class="secondary" onclick={() => (askChallenger = true)}>{app.t('play.challenge')}</button>
        {/if}
        <button class="primary big" onclick={nextRound}>
          {round.index + 1 >= game.rounds.length ? app.t('play.showResult') : app.t('play.nextRound')}
        </button>
      </section>
    {:else if !showHand && reviewLeft === null}
      <section class="handover">
        <h2>{app.t('play.handover', { name: current.name })}</h2>
        <p class="hint">{app.t('play.handoverHint', { name: current.name })}</p>
        {#if round.lastTurn && canChallenge}
          <p>{app.t('play.lastTurn', { name: name(round.lastTurn.player) })}</p>
          <button class="secondary" onclick={() => (askChallenger = true)}>{app.t('play.challenge')}</button>
        {/if}
        <button class="primary big" onclick={() => (revealedFor = current.id)}>{app.t('play.showCards')}</button>
      </section>
    {:else}
      {#if reviewLeft !== null}
        <div class="banner ok review row wrap" role="status">
          <span>{round.winner ? app.t('play.reviewOut', { name: name(round.winner), s: reviewLeft }) : app.t('play.reviewNoWinner', { s: reviewLeft })}</span>
          {#if canChallenge}<button class="secondary" onclick={() => (askChallenger = true)}>{app.t('play.challenge')}</button>{/if}
        </div>
        {#if outText}<p class="out-summary" role="status">{outText}{#if freshCards.size}<br /><span class="hint"><span class="swatch fresh" aria-hidden="true"></span>{app.t('play.outHighlight')}</span>{/if}</p>{/if}
      {/if}
      <section class="table" aria-label={app.t('play.drawPile')}>
        <div class="piles">
          <button class="pile" disabled={round.phase !== 'draw' || botTurnNow} onclick={() => doDraw('pile')} aria-label={app.t('play.drawPile')}>
            <div class="pc"><PlayingCard card={null} faceDown /></div>
            <span class="pilecount">{round.drawPile.length}</span>
          </button>
          <button
            class="pile"
            disabled={round.phase !== 'draw' || botTurnNow || round.discardPile.length === 0}
            onclick={() => doDraw('discard')}
            aria-label={app.t('play.discardPile')}
          >
            {#if round.discardPile.length}
              <div class="pc"><PlayingCard card={round.discardPile.at(-1)!} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
            {:else}
              <div class="pc empty"></div>
            {/if}
            <span class="pilecount">{app.t('play.discardPile')}</span>
          </button>
          <button class="secondary zoom-open" onclick={() => (zoom = 'all')}>🔍 {app.t('zoom.open')}</button>
        </div>
        <div class="table-melds">
        {#each owners as owner (owner.id)}
          <div class="who">{owner.name}<button class="link zoom-player" aria-label={app.t('zoom.player', { name: owner.name })} onclick={() => (zoom = owner.id)}>🔍</button></div>
          <div class="melds">
            {#each melds.filter((m) => m.owner === owner.id) as meld (meld.id)}
              {#if mode === 'take'}
                <div class="meld takeable">
                  {#each meld.cards as c, i (c)}
                    <button class="pc small" onclick={() => takeCard(meld, c)} aria-label={app.t('play.takeCard')}>
                      <PlayingCard card={c} standsFor={meld.faces[i] ?? null} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
                    </button>
                  {/each}
                </div>
              {:else}
                <button
                  class="meld"
                  class:pickable={mode === 'layoff'}
                  class:hint={targets.has(meld.id)}
                  disabled={mode !== 'layoff'}
                  onclick={() => pickMeld(meld)}
                >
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
            <button class="pc" class:sel={selected.includes(c)} aria-pressed={selected.includes(c)} onclick={() => toggle(c)}>
              <PlayingCard card={c} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
            </button>
          {/each}
        </div>
      {/if}

      {#if practice}
        {#each play.activePlayers(game).filter((p) => p.id !== viewer?.id) as p (p.id)}
          <div class="handbar"><span>{app.t('play.openHand', { name: p.name })}</span></div>
          <div class="hand open-hand">
            {#each app.arrangeHand(round.hands[p.id] ?? [], keyOf(p.id)) as c (c)}
              <div class="pc small"><PlayingCard card={c} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
            {/each}
          </div>
        {/each}
      {/if}

      {#if viewer}
      <div class="handbar">
        <span>{sharedDevice ? app.t('play.handOf', { name: viewer.name, n: hand.length }) : app.t('play.yourHand', { n: hand.length })}</span>
        <HandSortBar {app} canMove={focusedCard !== null && hand.includes(focusedCard)} onArrow={arrowMove} />
      </div>
      <div class="hand" style:--n={hand.length} bind:this={handEl} use:dragSort={{ onMove: moveHand }}>
        {#each hand as c (c)}
          <button
            class="pc"
            data-card={c}
            onfocus={() => (focusedCard = c)}
            class:sel={selected.includes(c)}
            class:combo={combos.has(c)}
            class:combo-joker={jokerCombos.has(c)}
            class:drawn={c === drawnCard && !selected.includes(c)}
            class:tip={tip === c}
            class:fits={fitsTable.has(c)}
            aria-pressed={selected.includes(c)}
            aria-disabled={round.phase !== 'play' || botTurnNow}
            onclick={() => round.phase === 'play' && !botTurnNow && toggle(c)}
          >
            <PlayingCard card={c} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} />
          </button>
        {/each}
      </div>
      {/if}

      {#if practice && round.phase === 'play' && !botTurnNow}
        <div class="practice-hints">
          {#if contractHint}<p>💡 {contractHint}</p>{/if}
          <ul class="legend" aria-label={app.t('hint.legend')}>
            {#if combos.size}<li><span class="swatch combo" aria-hidden="true"></span>{app.t('hint.combos')}</li>{/if}
            {#if jokerCombos.size}<li><span class="swatch combo-joker" aria-hidden="true"></span>{app.t('hint.combosJoker')}</li>{/if}
            {#if tip !== null}<li><span class="swatch tip" aria-hidden="true"></span>{app.t('hint.discard')}</li>{/if}
            {#if fitsTable.size}<li><span class="swatch fits" aria-hidden="true"></span>{app.t('hint.fitsTable')}</li>{/if}
            {#if selected.length}<li><span class="swatch sel" aria-hidden="true"></span>{app.t('hint.selected')}</li>{/if}
            {#if selected.length && targets.size}<li><span class="swatch target" aria-hidden="true"></span>{app.t('hint.targets')}</li>{/if}
            {#if mode === 'layoff' || mode === 'take'}<li><span class="swatch pick" aria-hidden="true"></span>{app.t(mode === 'take' ? 'hint.takeable' : 'hint.pickable')}</li>{/if}
          </ul>
        </div>
      {/if}

      {#if botTurnNow}
        <!-- the bot plays -->
      {:else if round.phase === 'draw'}
        <p class="hint">{app.t('play.drawHint')}</p>
      {:else if round.turns[current.id] === 0 && round.discardPile.length === 0}
        <p class="hint">{app.t('play.firstTurnHint')}</p>
      {/if}

      {#if round.phase === 'play' && !botTurnNow}
        <div class="actions row wrap">
          <button class="secondary" onclick={lay}>{app.t('play.lay')}</button>
          <button class="secondary" class:active={mode === 'layoff'} onclick={startLayoff}>{app.t('play.layOff')}</button>
          {#if game.options.robberRummy}
            <button class="secondary" class:active={mode === 'take'} onclick={startTake}>{app.t('play.take')}</button>
          {/if}
          <button class="primary" onclick={discard}>{app.t('play.discard')}</button>
          {#if staged.length}
            <button class="link" onclick={resetTurnUi}>{app.t('play.undo')}</button>
          {/if}
        </div>
      {/if}
    {/if}

    {#if askChallenger && round.lastTurn}
      <div class="ask">
        <p>{app.t('play.challengeWho')}</p>
        <div class="row wrap">
          {#each game.players.filter((p) => p.id !== round.lastTurn!.player) as p (p.id)}
            <button class="secondary" onclick={() => doChallenge(p.id)}>{p.name}</button>
          {/each}
          <button class="link" onclick={() => (askChallenger = false)}>{app.t('play.cancel')}</button>
        </div>
      </div>
    {/if}

    {#if askLeave}
      <div class="ask">
        <p>{app.t('play.leaveWho')}</p>
        <p class="hint">{app.t('play.leaveHint')}</p>
        <div class="row wrap">
          {#each play.activePlayers(game) as p (p.id)}
            <button class="secondary" onclick={() => (leaveWho = p.id)}>{p.name}</button>
          {/each}
          <button class="link" onclick={() => (askLeave = false)}>{app.t('play.cancel')}</button>
        </div>
      </div>
    {/if}

    <div class="row wrap">
      <button class="link delete-play" onclick={() => (askLeave = true)}>{app.t('play.leave')}</button>
      <button class="link delete-play" onclick={() => (confirmDelete = true)}>{app.t('play.delete')}</button>
    </div>
  </main>
{/if}

{#if placement}
  <PlacementPicker {app} items={placement.items} onpick={(i) => placement?.pick(i)} oncancel={() => (placement = null)} />
{/if}

{#if zoom !== null && round}
  <TableZoom
    fresh={freshCards}
    {app}
    owners={game?.players.map((p) => ({ id: p.id, name: p.name })) ?? []}
    {melds}
    discardTop={round.discardPile.at(-1) ?? null}
    bind:area={zoom}
    onclose={() => (zoom = null)}
  />
{/if}

{#if leaveWho}
  <Confirm
    {app}
    message={app.t('play.leaveConfirm', { name: name(leaveWho) })}
    confirmLabel={app.t('play.leave')}
    danger
    onconfirm={leave}
    oncancel={() => (leaveWho = null)}
  />
{/if}

{#if confirmDelete}
  <Confirm
    {app}
    message={app.t('play.deleteConfirm')}
    confirmLabel={app.t('common.delete')}
    danger
    onconfirm={deleteGame}
    oncancel={() => (confirmDelete = false)}
  />
{/if}
