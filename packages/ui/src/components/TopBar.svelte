<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { AppState } from '../state.svelte';

  let {
    app,
    title,
    back = true,
    actions,
  }: { app: AppState; title: string; back?: boolean; actions?: Snippet } = $props();
</script>

<header class="topbar">
  {#if back}
    <button class="icon" aria-label={app.t('common.back')} onclick={() => app.back()}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  {/if}
  <h1>{title}</h1>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</header>
