<script lang="ts">
  import {
    activePlayers,
    currentRoundIndex,
    dealerIndex,
    isFinished,
    markPlayerLeft,
    starterIndex,
    undoPlayerLeft,
    type Player,
  } from '@romme/core';
  import Confirm from '../components/Confirm.svelte';
  import ScoreTable from '../components/ScoreTable.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app, id }: { app: AppState; id: string } = $props();

  const game = $derived(app.game(id));
  const r = $derived(game ? currentRoundIndex(game) : 0);
  const finished = $derived(game ? isFinished(game) : true);
  let showLeave = $state(false);
  let leaving = $state<Player | null>(null);

  async function confirmLeave() {
    if (!game || !leaving) return;
    const next = markPlayerLeft(game, leaving.id, new Date().toISOString());
    leaving = null;
    showLeave = false;
    await app.save(next);
  }
</script>

{#if game}
  <TopBar {app} title={finished ? app.t('home.finished') : app.t('game.round', { current: r + 1, total: game.rounds.length })} />

  <main class="content">
    {#if !finished}
      <section class="round-info">
        <p class="contract">{app.roundName(game.rounds[r])}</p>
        <p>{app.t('game.dealer', { name: game.players[dealerIndex(game, r)]!.name })}</p>
        <p>{app.t('game.starter', { name: game.players[starterIndex(game, r)]!.name })}</p>
      </section>
      <button class="primary big" onclick={() => app.go({ name: 'round', id, roundIndex: r })}>
        {app.t('game.enterRound')}
      </button>
    {:else}
      <button class="primary big" onclick={() => app.replace({ name: 'result', id })}>
        {app.t('game.showResult')}
      </button>
    {/if}

    {#if game.results.length > 0}
      <ScoreTable {app} {game} onedit={(i) => app.go({ name: 'round', id, roundIndex: i })} />
      <p class="hint">{app.t('game.editHint')}</p>
    {/if}

    {#if !finished}
      <section>
        <button class="secondary" aria-expanded={showLeave} onclick={() => (showLeave = !showLeave)}>
          {app.t('game.playerLeft')}
        </button>
        {#if showLeave}
          <ul class="chips">
            {#each activePlayers(game, r) as p (p.id)}
              <li><button class="chip" onclick={() => (leaving = p)}>{p.name}</button></li>
            {/each}
          </ul>
        {/if}
        {#each game.players.filter((p) => p.leftInRound === r) as p (p.id)}
          <p class="muted">
            {p.name} – {app.t('game.left')}
            <button class="link" onclick={() => app.save(undoPlayerLeft(game, p.id, new Date().toISOString()))}>
              {app.t('game.undoLeft')}
            </button>
          </p>
        {/each}
      </section>
    {/if}
  </main>

  {#if leaving}
    <Confirm
      {app}
      danger
      message={app.t('game.playerLeftConfirm', { name: leaving.name })}
      oncancel={() => (leaving = null)}
      onconfirm={confirmLeave}
    />
  {/if}
{/if}
