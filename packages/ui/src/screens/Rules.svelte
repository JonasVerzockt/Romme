<script lang="ts">
  import { LANGUAGES } from '@romme/i18n';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();
</script>

<TopBar {app} title={app.t('rules.title')} />
<main class="content prose">
  {#if LANGUAGES[app.lang].draft}
    <p class="muted">{app.t('rules.draftNote')}</p>
  {/if}
  <!-- Trusted content: the project's own rulebook, bundled at build time. -->
  {@html app.config.rulesHtml[app.lang] ?? app.config.rulesHtml.en}
</main>
