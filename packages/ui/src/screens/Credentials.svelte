<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let {
    app,
    accountId,
    recoveryCode,
    isNew,
  }: { app: AppState; accountId: string; recoveryCode: string; isNew: boolean } = $props();

  let confirmed = $state(false);
  let feedback = $state<string | null>(null);

  const text = $derived(
    app.t('creds.shareText', { server: app.serverUrl, id: accountId, code: recoveryCode }),
  );

  async function copy() {
    feedback = (await app.config.platform.copyText(text)) ? app.t('creds.copied') : app.t('creds.copyFailed');
  }

  async function share() {
    const share = app.config.platform.shareText;
    if (share) await share(app.t('creds.shareTitle'), text);
  }
</script>

<TopBar {app} title={app.t(isNew ? 'creds.titleNew' : 'creds.titleRecovered')} back={false} />

<main class="content">
  <p class="banner warn">{app.t('creds.warning')}</p>

  <dl class="creds">
    <dt>{app.t('auth.accountId')}</dt>
    <dd><code>{accountId}</code></dd>
    <dt>{app.t('auth.recoveryCode')}</dt>
    <dd><code>{recoveryCode}</code></dd>
  </dl>

  <div class="row wrap">
    <button class="secondary" onclick={copy}>{app.t('creds.copy')}</button>
    {#if app.config.platform.shareText}
      <button class="secondary" onclick={share}>{app.t('creds.share')}</button>
    {/if}
  </div>
  {#if feedback}<p class="hint" role="status">{feedback}</p>{/if}

  <label class="switch">
    <input type="checkbox" bind:checked={confirmed} />
    <span>{app.t('creds.confirm')}</span>
  </label>

  <button class="primary big" disabled={!confirmed} onclick={() => app.replace({ name: 'account' })}>
    {app.t('creds.continue')}
  </button>
</main>
