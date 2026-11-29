<script lang="ts">
  import type { AppState } from '../state.svelte';

  /** Round-trip time to the server; slow pings are marked (colour plus a symbol, not colour alone). */
  let { app, ms }: { app: AppState; ms: number | null | undefined } = $props();
  const level = $derived(ms == null ? 'none' : ms < 150 ? 'good' : ms < 400 ? 'slow' : 'bad');
</script>

<span class="ping {level}" title={app.t('live.pingHint')}>
  {#if ms == null}–{:else}{level === 'bad' ? '⚠ ' : ''}{app.t('live.ping', { ms })}{/if}
</span>
