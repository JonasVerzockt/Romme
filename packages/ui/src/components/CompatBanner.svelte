<script lang="ts">
  import type { AppState } from '../state.svelte';

  /** Shown when app and server versions do not fit (see AppState.compat). */
  let { app }: { app: AppState } = $props();
  let dismissed = $state(false);
  let checking = $state(false);

  const c = $derived(app.compat);

  async function update() {
    const updates = app.config.platform.updates;
    if (!updates) {
      location.reload(); // web version: the server delivers the matching app
      return;
    }
    checking = true;
    await app.checkForUpdates(true);
    checking = false;
    if (!app.update) app.config.platform.openExternal(app.config.sourceUrl + '/releases');
  }
</script>

{#if c && c.appTooOld}
  <section class="banner error" role="alert">
    <p>{app.t('compat.appTooOld', { min: c.minAppVersion ?? '', version: app.config.version })}</p>
    {#if !app.update}
      <button class="primary" disabled={checking} onclick={update}>{app.t('compat.updateApp')}</button>
    {/if}
  </section>
{:else if c && c.serverTooOld}
  <section class="banner warn" role="status">
    <p>{app.t('compat.serverTooOld', { version: c.serverVersion, min: app.minServerVersion })}</p>
  </section>
{:else if c && c.updateRecommended && !dismissed && !app.update}
  <section class="banner warn" role="status">
    <p>{app.t('compat.updateRecommended', { recommended: c.recommendedAppVersion ?? '' })}</p>
    <div class="row wrap">
      <button class="secondary" disabled={checking} onclick={update}>{app.t('compat.updateApp')}</button>
      <button class="link" onclick={() => (dismissed = true)}>{app.t('update.later')}</button>
    </div>
  </section>
{:else if c && c.serverOlder && !dismissed}
  <section class="banner warn" role="status">
    <p>{app.t('compat.serverOlder', { server: c.serverVersion, version: app.config.version })}</p>
    <button class="link" onclick={() => (dismissed = true)}>{app.t('update.later')}</button>
  </section>
{/if}
