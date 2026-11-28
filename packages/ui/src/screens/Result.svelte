<script lang="ts">
  import { ranking } from '@romme/core';
  import ScoreTable from '../components/ScoreTable.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app, id }: { app: AppState; id: string } = $props();
  const game = $derived(app.game(id));
  const rows = $derived(game ? ranking(game) : []);
  const winners = $derived(rows.filter((r) => r.place === 1));
</script>

{#if game}
  <TopBar {app} title={app.t('result.title')} />
  <main class="content">
    {#if winners.length > 0}
      <section class="podium">
        <p class="muted">{app.t(winners.length > 1 ? 'result.winners' : 'result.winner')}</p>
        <p class="winner-name">{winners.map((w) => w.player.name).join(' · ')}</p>
      </section>
    {/if}

    <ol class="ranking">
      {#each rows as row (row.player.id)}
        <li class:first={row.place === 1}>
          <span class="place">{app.t('result.place', { place: row.place })}</span>
          <span class="name">{row.player.name}</span>
          <span class="total">{row.total} {app.t('common.points')}</span>
        </li>
      {/each}
    </ol>

    <section>
      <h2>{app.t('result.table')}</h2>
      <ScoreTable {app} {game} onedit={(i) => app.go({ name: 'round', id, roundIndex: i })} />
      <p class="hint">{app.t('game.editHint')}</p>
    </section>

    <button class="primary big" onclick={() => app.home()}>{app.t('result.home')}</button>
  </main>
{/if}
