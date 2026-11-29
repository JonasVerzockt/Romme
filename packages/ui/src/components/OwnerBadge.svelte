<script lang="ts">
  import type { AppState } from '../state.svelte';

  /** Verified operator of the server; the role comes only from the server. */
  let { app }: { app: AppState } = $props();
</script>

<span class="owner-badge" title={app.t('owner.badgeHint')}>✓ {app.t('owner.badge')}</span>
