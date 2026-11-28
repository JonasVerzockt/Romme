<script lang="ts">
  import {
    createGame,
    customRound,
    DEFAULT_FALSE_CHALLENGE_PENALTY,
    MAX_PLAYERS,
    MIN_PLAYERS,
    playerCountInfo,
    standardRounds,
  } from '@romme/core';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  let names = $state<string[]>(['', '', '', '']);
  let firstDealer = $state(0);
  let instantHand = $state(false);
  let penaltyOn = $state(false);
  let penaltyPoints = $state(DEFAULT_FALSE_CHALLENGE_PENALTY);
  let customOn = $state(false);
  let rounds = $state<{ name: string; isHand: boolean }[]>([]);
  let error = $state<string | null>(null);

  const info = $derived(playerCountInfo(names.length));

  function resetRounds() {
    rounds = standardRounds().map((r) => ({ name: app.roundName(r), isHand: r.isHand }));
  }

  function addPlayer() {
    if (names.length < MAX_PLAYERS) names.push('');
  }

  function removePlayer(i: number) {
    if (names.length <= MIN_PLAYERS) return;
    names.splice(i, 1);
    if (firstDealer >= names.length) firstDealer = names.length - 1;
    else if (firstDealer > i) firstDealer--;
  }

  function move<T>(list: T[], i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
  }

  function movePlayer(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= names.length) return;
    move(names, i, d);
    if (firstDealer === i) firstDealer = j;
    else if (firstDealer === j) firstDealer = i;
  }

  async function start() {
    error = null;
    const trimmed = names.map((n) => n.trim());
    if (trimmed.some((n) => n === '')) return (error = app.t('setup.errorNames'));
    if (new Set(trimmed.map((n) => n.toLowerCase())).size !== trimmed.length) {
      return (error = app.t('setup.errorDuplicate'));
    }
    if (customOn && (rounds.length === 0 || rounds.some((r) => !r.name.trim()))) {
      return (error = app.t('setup.errorRounds'));
    }
    const now = new Date().toISOString();
    const game = createGame({
      id: app.newId(),
      now,
      players: trimmed.map((name) => ({ id: app.newId(), name })),
      firstDealer,
      rounds: customOn ? rounds.map((r) => customRound(r.name, r.isHand)) : standardRounds(),
      options: {
        instantHandBonus: instantHand,
        falseChallengePenalty: penaltyOn ? Math.max(0, Math.floor(penaltyPoints)) : 0,
        customRounds: customOn,
      },
    });
    await app.save(game);
    app.replace({ name: 'game', id: game.id });
  }
</script>

<TopBar {app} title={app.t('setup.title')} />

<main class="content">
  <section>
    <h2>{app.t('setup.players')}</h2>
    <ol class="players">
      {#each names as _, i (i)}
        <li>
          <input
            type="text"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="24"
            aria-label={app.t('setup.playerName', { n: i + 1 })}
            placeholder={app.t('setup.playerName', { n: i + 1 })}
            bind:value={names[i]}
          />
          <label class="dealer" title={app.t('setup.firstDealer')}>
            <input type="radio" name="dealer" value={i} bind:group={firstDealer} />
            <span class="sr-only">{app.t('setup.firstDealer')}</span>
          </label>
          <button class="icon small" aria-label={app.t('setup.moveUp')} disabled={i === 0} onclick={() => movePlayer(i, -1)}>↑</button>
          <button class="icon small" aria-label={app.t('setup.moveDown')} disabled={i === names.length - 1} onclick={() => movePlayer(i, 1)}>↓</button>
          <button class="icon small" aria-label={app.t('setup.removePlayer')} disabled={names.length <= MIN_PLAYERS} onclick={() => removePlayer(i)}>✕</button>
        </li>
      {/each}
    </ol>
    <p class="hint">◉ = {app.t('setup.firstDealer')}</p>
    <button class="secondary" disabled={names.length >= MAX_PLAYERS} onclick={addPlayer}>
      + {app.t('setup.addPlayer')}
    </button>
    {#if !info.recommended}
      <p class="banner warn">
        {app.t('setup.warnNotRecommended', { n: names.length, left: info.drawPileLeft })}
      </p>
    {/if}
  </section>

  <section>
    <h2>{app.t('setup.options')}</h2>
    <label class="switch">
      <input type="checkbox" bind:checked={instantHand} />
      <span>{app.t('setup.optInstantHand')}</span>
    </label>
    <p class="hint">{app.t('setup.optInstantHandHelp')}</p>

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

    <label class="switch">
      <input
        type="checkbox"
        bind:checked={customOn}
        onchange={() => customOn && rounds.length === 0 && resetRounds()}
      />
      <span>{app.t('setup.optCustomRounds')}</span>
    </label>
    {#if customOn}
      <ol class="rounds">
        {#each rounds as round, i (i)}
          <li>
            <input type="text" maxlength="40" aria-label={app.t('setup.roundName', { n: i + 1 })} bind:value={round.name} />
            <label class="inline small">
              <input type="checkbox" bind:checked={round.isHand} />
              {app.t('setup.handRound')}
            </label>
            <button class="icon small" aria-label={app.t('setup.moveUp')} disabled={i === 0} onclick={() => move(rounds, i, -1)}>↑</button>
            <button class="icon small" aria-label={app.t('setup.moveDown')} disabled={i === rounds.length - 1} onclick={() => move(rounds, i, 1)}>↓</button>
            <button class="icon small" aria-label={app.t('common.delete')} onclick={() => rounds.splice(i, 1)}>✕</button>
          </li>
        {/each}
      </ol>
      <div class="row wrap">
        <button class="secondary" onclick={() => rounds.push({ name: '', isHand: false })}>+ {app.t('setup.addRound')}</button>
        <button class="secondary" onclick={resetRounds}>{app.t('setup.resetRounds')}</button>
      </div>
    {/if}
  </section>

  {#if error}<p class="banner error" role="alert">{error}</p>{/if}
  <button class="primary big" onclick={start}>{app.t('setup.start')}</button>
</main>
