<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();
</script>

<TopBar {app} title={app.t('about.title')} />
<main class="content">
  <p>{app.t('about.text', { version: app.config.version })}</p>
  <p>
    {app.t('about.source')}:
    <a href={app.config.sourceUrl} target="_blank" rel="noopener noreferrer">{app.config.sourceUrl}</a>
  </p>
  <p>
    <a href="./THIRD-PARTY-NOTICES.txt" target="_blank">{app.t('about.notices')}</a>
  </p>
</main>
