<script lang="ts">
  import type { PlacementItem } from '../placement';
  import type { AppState } from '../state.svelte';
  import PlayingCard from './PlayingCard.svelte';

  /**
   * Asks where a joker or an ace goes: every possible arrangement of the chosen
   * cards is shown with what the jokers stand for; tap one to lay it.
   */
  let {
    app,
    items,
    onpick,
    oncancel,
  }: {
    app: AppState;
    items: PlacementItem[];
    onpick: (index: number) => void;
    oncancel: () => void;
  } = $props();
</script>

<div class="overlay" role="presentation" onclick={oncancel}>
  <div
    class="dialog wide placement"
    role="dialog"
    aria-modal="true"
    aria-label={app.t('play.placeTitle')}
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && oncancel()}
  >
    <h2>{app.t('play.placeTitle')}</h2>
    <p class="muted">{app.t('play.placeHint')}</p>
    <div class="placement-list">
      {#each items as item, i (i)}
        <button class="secondary placement-item" onclick={() => onpick(i)}>
          <span class="placement-cards">
            {#each item.cards as c, k (c)}
              <span class="pc small"><PlayingCard card={c} standsFor={item.faces[k] ?? null} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></span>
            {/each}
          </span>
          <span class="placement-caption">{item.caption}</span>
        </button>
      {/each}
    </div>
    <div class="row end">
      <button class="secondary" onclick={oncancel}>{app.t('play.cancel')}</button>
    </div>
  </div>
</div>
