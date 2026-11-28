<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();
</script>

<TopBar {app} title={app.t('rules.title')} />
<main class="content prose">
  <!-- Trusted content: the project's own rulebook, bundled at build time. -->
  {@html app.config.rulesHtml[app.lang]}
</main>
