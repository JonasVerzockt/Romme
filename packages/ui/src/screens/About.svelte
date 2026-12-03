<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  /** Official fundraising platform of the Ukrainian government. */
  const UNITED24 = 'https://u24.gov.ua/';
  /** Worldwide federation for the rights of lesbian, gay, bisexual, trans and intersex people. */
  const ILGA = 'https://ilga.org/';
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

  <section>
    <h2>{app.t('support.title')}</h2>
    <div class="support-accent" aria-hidden="true"><span class="rainbow"></span><span class="ukraine"></span></div>
    <p>{app.t('support.ukraineText')}</p>
    <p>
      <button class="link" onclick={() => app.config.platform.openExternal(UNITED24)}>UNITED24 – u24.gov.ua</button>
    </p>
    <p>{app.t('support.everyoneText')}</p>
    <p>
      <button class="link" onclick={() => app.config.platform.openExternal(ILGA)}>ILGA World – ilga.org</button>
    </p>
  </section>
</main>
