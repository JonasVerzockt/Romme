<script lang="ts">
  import { isActiveIn, playerRoundScore, totals, type ScoreGame } from '@romme/core';
  import type { AppState } from '../state.svelte';

  let {
    app,
    game,
    onedit,
  }: { app: AppState; game: ScoreGame; onedit?: (roundIndex: number) => void } = $props();

  const sums = $derived(totals(game));
</script>

<div class="table-wrap">
  <table class="scores">
    <thead>
      <tr>
        <th scope="col">#</th>
        {#each game.players as p (p.id)}
          <th scope="col" class:left={p.leftInRound !== undefined}>{p.name}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each game.results as res, r (r)}
        <tr
          class:clickable={!!onedit}
          onclick={() => onedit?.(r)}
          title={app.roundName(game.rounds[r])}
        >
          <th scope="row">{r + 1}</th>
          {#each game.players as p (p.id)}
            {#if !isActiveIn(p, r)}
              <td class="muted">–</td>
            {:else}
              <td class:winner={res.winnerId === p.id}>
                {playerRoundScore(game, r, p.id)}
                {#if res.winnerId === p.id}<span class="sr-only">({app.t('round.wentOut')})</span>{/if}
              </td>
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr>
        <th scope="row">{app.t('game.total')}</th>
        {#each game.players as p (p.id)}
          <td class:left={p.leftInRound !== undefined}>{sums[p.id]}</td>
        {/each}
      </tr>
    </tfoot>
  </table>
</div>
{#if game.results.length > 0}
  <p class="hint"><span class="legend-swatch" aria-hidden="true"></span> {app.t('game.outMark')}</p>
{/if}
