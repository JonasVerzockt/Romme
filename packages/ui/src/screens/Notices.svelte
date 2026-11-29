<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  /** Shipped with the app (generated at build time). */
  const text = fetch('./THIRD-PARTY-NOTICES.txt').then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  });
</script>

<TopBar {app} title={app.t('about.notices')} />
<main class="content">
  {#await text}
    <p class="muted">…</p>
  {:then t}
    <pre class="notices">{t}</pre>
  {:catch}
    <p class="banner error">{app.t('about.noticesMissing')}</p>
  {/await}
</main>
