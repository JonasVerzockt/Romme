<script lang="ts">
  import type { AppState } from '../state.svelte';

  /**
   * Suggests landscape during a game (3.4.0) – only when it really helps:
   * the device is upright, the cards would have to overlap a lot here, and
   * turned sideways they would have clearly more room. Uses the same card size
   * as the CSS (styles.css, .content.play --card-w). Never forces a rotation.
   */
  let { app, cards }: { app: AppState; cards: number } = $props();

  let size = $state({ w: 0, h: 0 });
  let closed = $state(false);

  $effect(() => {
    if (typeof window === 'undefined') return;
    const read = () => (size = { w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  });

  /** --card-w: clamp(40px, min(15vw, 15dvh), 96px) */
  const cardWidth = (w: number, h: number) => Math.min(96, Math.max(40, Math.min(0.15 * w, 0.15 * h)));
  /** Visible part of each card when the hand fills the width (1 = side by side). */
  const visible = (w: number, h: number) => {
    const c = cardWidth(w, h);
    const room = w - 32; // page padding
    return cards < 2 ? 1 : Math.min(1, (room - c) / ((cards - 1) * c));
  };
  const show = $derived.by(() => {
    const { w, h } = size;
    if (!w || w >= h || cards < 2) return false; // landscape already, or nothing to show
    const here = visible(w, h);
    const turned = visible(h, w);
    // Crowded upright (less than half of each card visible) and clearly better sideways.
    return here < 0.5 && turned > here * 1.4;
  });
</script>

{#if show && !closed && !app.landscapeHintOff}
  <div class="banner landscape-hint" role="note">
    <span>📱↻ {app.t('play.landscapeHint')}</span>
    <button class="link" onclick={() => void app.setLandscapeHintOff(true)}>{app.t('play.landscapeNever')}</button>
    <button class="link" aria-label={app.t('play.landscapeClose')} onclick={() => (closed = true)}>✕</button>
  </div>
{/if}
