<script lang="ts">
  import type { AppState } from '../state.svelte';

  /**
   * Sorting of the hand (3.6.0): by suit, by rank, or the own order (dragging a card switches to
   * it). The arrows move the last focused card, for keyboard and screen readers.
   */
  let {
    app,
    canMove,
    onArrow,
  }: {
    app: AppState;
    /** A card of the hand was focused last. */
    canMove: boolean;
    onArrow: (dir: -1 | 1) => void;
  } = $props();
</script>

<span class="sortbar">
  {app.t('play.sort')}:
  <button class="link" aria-pressed={app.handSort === 'suit'} onclick={() => app.setHandSort('suit')}>{app.t('play.sortSuit')}</button>
  ·
  <button class="link" aria-pressed={app.handSort === 'rank'} onclick={() => app.setHandSort('rank')}>{app.t('play.sortRank')}</button>
  ·
  <button class="link" aria-pressed={app.handSort === 'custom'} onclick={() => app.setHandSort('custom')} title={app.t('play.sortCustomHint')}>
    {app.t('play.sortCustom')}
  </button>
  {#if canMove}
    <button class="link arrow" aria-label={app.t('play.moveLeft')} onclick={() => onArrow(-1)}>◀</button>
    <button class="link arrow" aria-label={app.t('play.moveRight')} onclick={() => onArrow(1)}>▶</button>
  {/if}
</span>
