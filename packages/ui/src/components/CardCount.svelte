<script lang="ts">
  import type { AppState } from '../state.svelte';

  /** Cards left in a player's hand as a badge: orange at 2, red and pulsing at 1 (with ⚠, not only colour). */
  let { app, n }: { app: AppState; n: number } = $props();
</script>

<span class="card-count" class:low={n === 2} class:last={n === 1} aria-label={app.t('play.cards', { n })}
  >{#if n <= 2 && n > 0}⚠ {/if}{n}{#if n === 1}<span class="last-label"> {app.t('play.lastCard')}</span>{/if}</span
>
