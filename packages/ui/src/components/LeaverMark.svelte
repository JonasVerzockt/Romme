<script lang="ts">
  import type { AppState } from '../state.svelte';

  /**
   * Leave mark (rulebook 8.1, 3.7.1): this player left more than 6 online games in the last
   * 3 months. Tapping shows the explanation (also for touch screens without hover).
   */
  let { app }: { app: AppState } = $props();
  let open = $state(false);
  const text = $derived(app.t('leaver.mark'));
</script>

<button type="button" class="leaver-mark" title={text} aria-label={text} aria-expanded={open} onclick={(e) => ((open = !open), e.stopPropagation())}
  >⚠</button
>{#if open}<span class="leaver-text" role="status">{text}</span>{/if}
