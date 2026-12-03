<script lang="ts">
  import {
    DEFAULT_FALSE_CHALLENGE_PENALTY,
    DEFAULT_TURN_TIMER_SECONDS,
    MAX_PLAYERS,
    MIN_PLAYERS,
    play,
    playerCountInfo,
    standardRounds,
    type RoundDef,
  } from '@romme/core';
  import { onDestroy } from 'svelte';
  import QrCode from '../components/QrCode.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  /** Seats in clockwise order; the account holder (or, without an account, "me") is one of them. */
  type Seat =
    | { kind: 'account' }
    | { kind: 'me'; name: string }
    | { kind: 'guest'; name: string }
    | { kind: 'joined'; accountId: string; name: string }
    | { kind: 'bot'; name: string; level: play.BotLevel };

  // ---- A player with an account joins from their own phone (2.7) ----
  let join = $state<{ code: string; expiresAt: number } | null>(null);
  let joinError = $state<string | null>(null);
  let now = $state(Date.now());
  let poll: ReturnType<typeof setInterval> | null = null;
  const joinLink = $derived(join && app.account ? `${app.account.serverUrl}/?join=${join.code}` : '');
  const joinLeft = $derived(join ? Math.max(0, Math.ceil((join.expiresAt - now) / 1000)) : 0);

  function stopJoin() {
    if (poll) clearInterval(poll);
    poll = null;
    join = null;
  }
  onDestroy(stopJoin);

  async function startJoin() {
    joinError = null;
    if (!app.account) return;
    try {
      const client = app.client(app.account.serverUrl);
      const res = await client.createJoin();
      join = { code: res.code, expiresAt: Date.parse(res.expiresAt) };
      poll = setInterval(async () => {
        now = Date.now();
        if (!join) return;
        try {
          const st = await client.joinStatus(join.code);
          if (st.status === 'joined') {
            if (st.accountId === app.account?.accountId || seats.some((s) => s.kind === 'joined' && s.accountId === st.accountId)) {
              joinError = app.t('playSetup.alreadySeated', { name: st.displayName });
            } else if (seats.length < MAX_PLAYERS) {
              seats.push({ kind: 'joined', accountId: st.accountId, name: st.displayName });
            }
            stopJoin();
          } else if (st.status === 'expired') {
            stopJoin();
            joinError = app.t('playSetup.joinExpired');
          }
        } catch {
          // keep trying while the code is valid
        }
      }, 2000);
    } catch (e) {
      joinError = app.errorText(e);
    }
  }
  const formatCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;
  /** The next free bot name (3.8.0). */
  const nextBotName = () => play.BOT_NAMES.find((n) => !seats.some((s) => s.kind === 'bot' && s.name === n)) ?? play.BOT_NAMES[0];
  // Without an account one plays against the computer (3.8.0).
  // svelte-ignore state_referenced_locally
  let seats = $state<Seat[]>(
    app.account ? [{ kind: 'account' }, { kind: 'guest', name: '' }] : [{ kind: 'me', name: '' }, { kind: 'bot', name: 'Lotte', level: 'medium' }],
  );
  const botLabel = (seat: { name: string; level: play.BotLevel }) => play.botName(seat.name, app.t(`bot.${seat.level}`));
  function addBot() {
    seats.push({ kind: 'bot', name: nextBotName(), level: 'medium' });
  }
  let firstDealer = $state(0);
  let autoCheck = $state(false);
  // Optional rules (rulebook 9).
  let opt = $state({
    robberRummy: false,
    practiceMode: false,
    instantHandBonus: false,
    swappedJokerMustBeMelded: false,
    exactContractLength: false,
    limitedRunLength: false,
    discardMustBeUsed: false,
    noJokerDiscard: false,
    round8DoublePoints: false,
    round8NoDiscardDraw: false,
    round8FirstLapComeOut: false,
    allowFirstLapComeOut: false,
  });
  let penaltyOn = $state(false);
  let penaltyPoints = $state(DEFAULT_FALSE_CHALLENGE_PENALTY);
  let timerOn = $state(false);
  let timerSeconds = $state(DEFAULT_TURN_TIMER_SECONDS);

  /** Round list (9.13): name, hand round, or the combinations to come out with. */
  type EditRound = { name: string; isHand: boolean; req: { kind: 'run' | 'set'; length: number }[] };
  let customOn = $state(false);
  let rounds = $state<EditRound[]>([]);
  function resetRounds() {
    rounds = standardRounds().map((r) => ({
      name: app.roundName(r),
      isHand: r.isHand,
      req: (play.requirementsOf(r) ?? []).map((x) => ({ ...x })),
    }));
  }
  function moveRound(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= rounds.length) return;
    [rounds[i], rounds[j]] = [rounds[j]!, rounds[i]!];
  }
  function toRoundDefs(): RoundDef[] | null {
    if (!customOn) return standardRounds();
    const defs = rounds.map((r) => ({
      contract: null,
      customName: r.name.trim(),
      isHand: r.isHand,
      requirements: r.isHand ? undefined : r.req.map((x) => ({ kind: x.kind, length: Math.floor(x.length) })),
    }));
    if (defs.length === 0 || defs.some((d) => !d.customName || !play.isPlayableRound(d))) return null;
    return defs;
  }
  let error = $state<string | null>(null);

  const info = $derived(playerCountInfo(seats.length));
  const guestNo = (i: number) => seats.slice(0, i + 1).filter((s) => s.kind === 'guest').length;

  function move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= seats.length) return;
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    if (firstDealer === i) firstDealer = j;
    else if (firstDealer === j) firstDealer = i;
  }

  function remove(i: number) {
    if (seats.length <= MIN_PLAYERS || seats[i]!.kind === 'account' || seats[i]!.kind === 'me') return;
    seats.splice(i, 1);
    if (firstDealer >= seats.length) firstDealer = seats.length - 1;
    else if (firstDealer > i) firstDealer--;
  }

  async function start() {
    error = null;
    const account = app.account;
    if (!account && !seats.some((s) => s.kind === 'bot')) return (error = app.t('playSetup.needBot'));
    if (!account && seats.some((s) => s.kind === 'account' || s.kind === 'joined')) return (error = app.t('playSetup.needBot'));
    const names = seats.map((s) =>
      s.kind === 'account' ? account!.displayName : s.kind === 'bot' ? botLabel(s) : s.name.trim(),
    );
    stopJoin();
    if (names.some((n) => n === '')) return (error = app.t('setup.errorNames'));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return (error = app.t('setup.errorDuplicate'));
    const roundDefs = toRoundDefs();
    if (!roundDefs) return (error = app.t('playSetup.errorRounds'));
    const now = new Date().toISOString();
    const game = play.newPlayGame(
      {
        id: app.newId(),
        now,
        players: seats.map((s, i): play.PlayPlayer => {
          const base = { id: app.newId(), name: names[i]! };
          if (s.kind === 'account') return { ...base, accountId: account!.accountId };
          if (s.kind === 'joined') return { ...base, accountId: s.accountId };
          if (s.kind === 'bot') return { ...base, bot: s.level };
          if (s.kind === 'me') return { ...base, me: true };
          return base;
        }),
        firstDealer,
        rounds: roundDefs,
        options: {
          ...opt,
          // Practice mode explains wrong moves at once (9.14 c).
          autoValidation: autoCheck || opt.practiceMode,
          falseChallengePenalty: penaltyOn ? Math.max(0, Math.floor(penaltyPoints)) : 0,
          turnTimerSeconds: timerOn ? Math.min(600, Math.max(10, Math.floor(timerSeconds))) : 0,
          customRounds: customOn,
        },
      },
      play.secureRandom,
    );
    // The account's server receives the statistics of this game (without an account they stay here).
    await app.savePlay(account ? { ...game, serverUrl: account.serverUrl } : game);
    app.replace({ name: 'play', id: game.id });
  }
</script>

<TopBar {app} title={app.t('playSetup.title')} />

<main class="content">
  {#if !app.account}
    <p class="banner warn">{app.t('playSetup.noAccountBots')}</p>
    <button class="link" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
  {/if}
    <section>
      <h2>{app.t('setup.players')}</h2>
      <ol class="players">
        {#each seats as seat, i (i)}
          <li>
            {#if seat.kind === 'account'}
              <span class="seat-account">{app.t('playSetup.you', { name: app.account?.displayName ?? '' })}</span>
            {:else if seat.kind === 'me'}
              <input
                type="text"
                autocomplete="off"
                maxlength="16"
                aria-label={app.t('playSetup.meName')}
                placeholder={app.t('playSetup.meName')}
                bind:value={seat.name}
              />
            {:else if seat.kind === 'bot'}
              <span class="seat-account">{botLabel(seat)}</span>
              <select bind:value={seat.level} aria-label={app.t('playSetup.botLevel', { name: seat.name })}>
                {#each play.BOT_LEVELS as l (l)}
                  <option value={l}>{app.t(`bot.${l}`)}</option>
                {/each}
              </select>
            {:else if seat.kind === 'joined'}
              <span class="seat-account">{app.t('playSetup.joinedSeat', { name: seat.name })}</span>
            {:else}
              <input
                type="text"
                autocomplete="off"
                maxlength="16"
                aria-label={app.t('playSetup.guestName', { n: guestNo(i) })}
                placeholder={app.t('playSetup.guestName', { n: guestNo(i) })}
                bind:value={seat.name}
              />
            {/if}
            <label class="dealer" title={app.t('setup.firstDealer')}>
              <input type="radio" name="dealer" value={i} bind:group={firstDealer} />
              <span class="sr-only">{app.t('setup.firstDealer')}</span>
            </label>
            <button class="icon small" aria-label={app.t('setup.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
            <button class="icon small" aria-label={app.t('setup.moveDown')} disabled={i === seats.length - 1} onclick={() => move(i, 1)}>↓</button>
            <button
              class="icon small"
              aria-label={app.t('setup.removePlayer')}
              disabled={seats.length <= MIN_PLAYERS || seat.kind === 'account' || seat.kind === 'me'}
              onclick={() => remove(i)}>✕</button
            >
          </li>
        {/each}
      </ol>
      <p class="hint">◉ = {app.t('setup.firstDealer')}</p>
      <div class="row wrap">
        <button class="secondary" disabled={seats.length >= MAX_PLAYERS} onclick={() => seats.push({ kind: 'guest', name: '' })}>
          + {app.t('playSetup.addGuest')}
        </button>
        <button class="secondary" disabled={seats.length >= MAX_PLAYERS} onclick={addBot}>
          + {app.t('playSetup.addBot')}
        </button>
        {#if app.account}
          <button class="secondary" disabled={seats.length >= MAX_PLAYERS || !!join} onclick={startJoin}>
            + {app.t('playSetup.addAccount')}
          </button>
        {/if}
      </div>
      {#if seats.some((s) => s.kind === 'bot')}
        <p class="hint">{app.t('playSetup.botHint')}</p>
      {/if}
      {#if join}
        <div class="ask join-host">
          <p>{app.t('playSetup.joinScan')}</p>
          <QrCode text={joinLink} label={app.t('playSetup.joinQr')} />
          <p class="join-code">{formatCode(join.code)}</p>
          <p class="hint">{app.t('playSetup.joinHint', { s: joinLeft })}</p>
          <button class="link" onclick={stopJoin}>{app.t('play.cancel')}</button>
        </div>
      {/if}
      {#if joinError}<p class="banner warn">{joinError}</p>{/if}
      {#if !info.recommended}
        <p class="banner warn">{app.t('setup.warnNotRecommended', { n: seats.length, left: info.drawPileLeft })}</p>
      {/if}
    </section>

    <section>
      <h2>{app.t('setup.options')}</h2>
      <label class="switch">
        <input type="checkbox" bind:checked={autoCheck} />
        <span>{app.t('playSetup.autoCheck')}</span>
      </label>
      <label class="switch">
        <input type="checkbox" bind:checked={timerOn} />
        <span>{app.t('playSetup.optTimer')}</span>
      </label>
      {#if timerOn}
        <label class="inline">
          {app.t('playSetup.optTimerSeconds')}
          <input type="number" inputmode="numeric" min="10" max="600" step="5" bind:value={timerSeconds} />
        </label>
      {/if}
      <label class="switch">
        <input type="checkbox" bind:checked={opt.instantHandBonus} />
        <span>{app.t('setup.optInstantHand')}</span>
      </label>
      <label class="switch">
        <input type="checkbox" bind:checked={penaltyOn} />
        <span>{app.t('setup.optPenalty')}</span>
      </label>
      {#if penaltyOn}
        <label class="inline">
          {app.t('setup.optPenaltyPoints')}
          <input type="number" inputmode="numeric" min="0" step="1" bind:value={penaltyPoints} />
        </label>
      {/if}
      {#each [['robberRummy', 'playSetup.opt91'], ['practiceMode', 'playSetup.opt914'], ['swappedJokerMustBeMelded', 'playSetup.opt94'], ['exactContractLength', 'playSetup.opt95'], ['limitedRunLength', 'playSetup.opt96'], ['discardMustBeUsed', 'playSetup.opt97'], ['noJokerDiscard', 'playSetup.opt98'], ['allowFirstLapComeOut', 'playSetup.opt912'], ['round8DoublePoints', 'playSetup.opt911a'], ['round8NoDiscardDraw', 'playSetup.opt911b'], ['round8FirstLapComeOut', 'playSetup.opt911c']] as const as [key, label] (key)}
        <label class="switch">
          <input type="checkbox" bind:checked={opt[key]} />
          <span>{app.t(label)}</span>
        </label>
      {/each}

      <label class="switch">
        <input type="checkbox" bind:checked={customOn} onchange={() => customOn && rounds.length === 0 && resetRounds()} />
        <span>{app.t('setup.optCustomRounds')}</span>
      </label>
      {#if customOn}
        <ol class="rounds play-rounds">
          {#each rounds as round, i (i)}
            <li>
              <div class="row">
                <input type="text" maxlength="40" aria-label={app.t('setup.roundName', { n: i + 1 })} bind:value={round.name} />
                <button class="icon small" aria-label={app.t('setup.moveUp')} disabled={i === 0} onclick={() => moveRound(i, -1)}>↑</button>
                <button class="icon small" aria-label={app.t('setup.moveDown')} disabled={i === rounds.length - 1} onclick={() => moveRound(i, 1)}>↓</button>
                <button class="icon small" aria-label={app.t('common.delete')} onclick={() => rounds.splice(i, 1)}>✕</button>
              </div>
              <label class="inline small">
                <input type="checkbox" bind:checked={round.isHand} />
                {app.t('setup.handRound')}
              </label>
              {#if !round.isHand}
                {#each round.req as r, k (k)}
                  <div class="row req">
                    <select bind:value={r.kind} aria-label={app.t('playSetup.reqKind')}>
                      <option value="run">{app.t('playSetup.reqRun')}</option>
                      <option value="set">{app.t('playSetup.reqSet')}</option>
                    </select>
                    <input type="number" inputmode="numeric" min="3" max={r.kind === 'set' ? 4 : 20} bind:value={r.length} aria-label={app.t('playSetup.reqLength')} />
                    <span class="hint">{app.t('playSetup.reqCards')}</span>
                    <button class="icon small" aria-label={app.t('common.delete')} disabled={round.req.length <= 1} onclick={() => round.req.splice(k, 1)}>✕</button>
                  </div>
                {/each}
                {#if round.req.length < 4}
                  <button class="link" onclick={() => round.req.push({ kind: 'run', length: 3 })}>+ {app.t('playSetup.reqAdd')}</button>
                {/if}
              {/if}
            </li>
          {/each}
        </ol>
        <div class="row wrap">
          <button class="secondary" onclick={() => rounds.push({ name: '', isHand: false, req: [{ kind: 'run', length: 3 }] })}>+ {app.t('setup.addRound')}</button>
          <button class="secondary" onclick={resetRounds}>{app.t('setup.resetRounds')}</button>
        </div>
      {/if}
    </section>

    {#if error}<p class="banner error" role="alert">{error}</p>{/if}
    <button class="primary big" onclick={start}>{app.t('playSetup.start')}</button>
</main>
