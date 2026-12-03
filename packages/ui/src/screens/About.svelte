<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();
</script>

<TopBar {app} title={app.t('about.title')} />
<main class="content">
  <p>{app.t('about.text', { version: app.config.version })}</p>
  <p class="hint">{app.t('about.privacy')}</p>
  <p>
    {app.t('about.source')}:
    <button class="link" onclick={() => app.config.platform.openExternal(app.config.sourceUrl)}>{app.config.sourceUrl}</button>
  </p>
  <p>
    <button class="link" onclick={() => app.go({ name: 'notices' })}>{app.t('about.notices')}</button>
  </p>
</main>
