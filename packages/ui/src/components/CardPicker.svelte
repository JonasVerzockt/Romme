<script lang="ts">
  import { cardValue, COUNTABLE, sumCards, type CardCounts, type Countable } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import type { AppState } from '../state.svelte';

  let {
    app,
    name,
    initial,
    onapply,
    oncancel,
  }: {
    app: AppState;
    name: string;
    initial?: CardCounts;
    onapply: (cards: CardCounts, sum: number) => void;
    oncancel: () => void;
  } = $props();

  const start = (): CardCounts => ({ ...(initial ?? {}) });
  let counts = $state<CardCounts>(start());
  const sum = $derived(sumCards(counts));

  function label(c: Countable): string {
    return /^\d+$/.test(c) ? c : app.t(`card.${c}` as MessageKey);
  }

  function change(c: Countable, d: number) {
    const n = Math.max(0, (counts[c] ?? 0) + d);
    counts = { ...counts, [c]: n };
  }

  function apply() {
    const clean: CardCounts = {};
    for (const c of COUNTABLE) if ((counts[c] ?? 0) > 0) clean[c] = counts[c];
    onapply(clean, sum);
  }
</script>

<div class="overlay" role="presentation" onclick={oncancel}>
  <div class="dialog wide" role="dialog" aria-modal="true" tabindex="-1" aria-label={app.t('cards.title', { name })} onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.key === 'Escape' && oncancel()}>
    <h2>{app.t('cards.title', { name })}</h2>
    <div class="card-grid">
      {#each COUNTABLE as c (c)}
        <div class="card-cell" class:joker={c === 'JOKER'}>
          <button class="face" onclick={() => change(c, 1)} aria-label="+ {label(c)}">
            <span class="rank">{label(c)}</span>
            <span class="value">{cardValue(c)}</span>
          </button>
          <div class="counter">
            <button class="icon tiny" aria-label="− {label(c)}" disabled={!counts[c]} onclick={() => change(c, -1)}>−</button>
            <span aria-live="polite">{counts[c] ?? 0}</span>
          </div>
        </div>
      {/each}
    </div>
    <p class="sum">{app.t('cards.sum', { sum })}</p>
    <div class="row end wrap">
      <button class="secondary" onclick={() => (counts = {})}>{app.t('cards.clear')}</button>
      <button class="secondary" onclick={oncancel}>{app.t('common.cancel')}</button>
      <button class="primary" onclick={apply}>{app.t('cards.apply')}</button>
    </div>
  </div>
</div>
