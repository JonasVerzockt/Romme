<script lang="ts">
  import { meldSlots, slotColor, slotLabel } from '../meldSlots';
  import { type play } from '@romme/core';
  import type { AppState } from '../state.svelte';
  import PlayingCard from './PlayingCard.svelte';

  /**
   * Zoom mode for the table: shows one area (everything, one player's combinations or
   * the discard pile) in big cards. Scroll to look around; the table itself stays untouched.
   */
  let {
    app,
    owners,
    melds,
    discardTop,
    area = $bindable('all'),
    fresh = new Set<play.CardId>(),
    onclose,
  }: {
    app: AppState;
    owners: { id: string; name: string }[];
    melds: play.Meld[];
    discardTop: play.CardId | null;
    /** 'all', 'discard' or the id of a player. */
    area?: string;
    /** 4.3.0: cards laid in the turn that went out (highlighted). */
    fresh?: Set<play.CardId>;
    onclose: () => void;
  } = $props();

  /** Card width per zoom step in px. */
  const STEPS = [72, 96, 128, 168, 220];
  let step = $state(1);

  const shown = $derived(area === 'all' ? owners : owners.filter((o) => o.id === area));
  const empty = $derived(area === 'discard' ? discardTop === null : !shown.some((o) => melds.some((m) => m.owner === o.id)));
</script>

<div class="zoom" role="dialog" aria-modal="true" aria-label={app.t('zoom.title')} style:--zw="{STEPS[step]}px" tabindex="-1" onkeydown={(e) => e.key === 'Escape' && onclose()}>
  <div class="zoom-bar">
    <div class="zoom-areas" role="group" aria-label={app.t('zoom.area')}>
      <button class="secondary" aria-pressed={area === 'all'} onclick={() => (area = 'all')}>{app.t('zoom.all')}</button>
      {#each owners as o (o.id)}
        <button class="secondary" aria-pressed={area === o.id} onclick={() => (area = o.id)}>{o.name}</button>
      {/each}
      <button class="secondary" aria-pressed={area === 'discard'} onclick={() => (area = 'discard')}>{app.t('zoom.discard')}</button>
    </div>
    <div class="zoom-tools">
      <button class="secondary" aria-label={app.t('zoom.out')} disabled={step === 0} onclick={() => (step -= 1)}>−</button>
      <button class="secondary" aria-label={app.t('zoom.in')} disabled={step === STEPS.length - 1} onclick={() => (step += 1)}>+</button>
      <button class="primary" onclick={onclose}>{app.t('zoom.close')}</button>
    </div>
  </div>
  <div class="zoom-body">
    {#if empty}
      <p class="zoom-empty">{app.t('zoom.empty')}</p>
    {:else if area === 'discard'}
      <div class="pc"><PlayingCard card={discardTop} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
    {:else}
      {#each shown as owner (owner.id)}
        {@const own = melds.filter((m) => m.owner === owner.id)}
        {#if own.length}
          <div class="who">{owner.name}</div>
          <div class="melds">
            {#each own as meld (meld.id)}
              <div class="meld">
                {#each meldSlots(meld) as slot ('free' in slot ? `free-${slot.free}` : slot.card)}
                  {#if 'free' in slot}
                    <div class="pc free-slot" aria-label={app.t('play.freeSlot', { card: slotLabel(slot, app.lang) })}>
                      <span style:color={slotColor(slot.free, app.cardColors)}>{slotLabel(slot, app.lang)}</span>
                    </div>
                  {:else}
                    <div class="pc" class:fresh={fresh.has(slot.card)}><PlayingCard card={slot.card} standsFor={meld.faces[slot.index] ?? null} colors={app.cardColors} faces={app.cardFaces} lang={app.lang} /></div>
                  {/if}
                {/each}
              </div>
            {/each}
          </div>
        {/if}
      {/each}
    {/if}
  </div>
</div>
