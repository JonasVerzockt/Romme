<script lang="ts">
  import type { MessageKey } from '@romme/i18n';
  import type { AppState } from '../state.svelte';
  import { SYNC_PASSPHRASE_MIN } from '../sync';

  /**
   * Device sync (3.7.0): switch on with the sync passphrase (first device: choose it; further
   * devices: enter the same one). Runs in the background afterwards.
   */
  let { app }: { app: AppState } = $props();

  let passphrase = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  let confirmRestart = $state(false);

  const status = $derived(app.syncStatus);
  const known = ['sync_passphrase', 'sync_reset', 'sync_full', 'sync_signed_out', 'network'];
  const text = (code: string) => (known.includes(code) ? app.t(`sync.error.${code}` as MessageKey) : code);

  async function enable(restart: boolean) {
    if (passphrase.length < SYNC_PASSPHRASE_MIN) {
      error = app.t('sync.tooShort', { n: SYNC_PASSPHRASE_MIN });
      return;
    }
    busy = true;
    error = null;
    const code = await app.enableSync(passphrase, restart);
    busy = false;
    confirmRestart = false;
    if (code) error = text(code);
    else passphrase = '';
  }

  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(app.lang) : '–');
</script>

<section>
  <h2>{app.t('sync.title')}</h2>
  {#if !app.account}
    <p class="hint">{app.t('sync.needAccount')}</p>
  {:else if status.on}
    <p>
      {status.busy ? app.t('sync.running') : app.t('sync.last', { time: when(status.lastSync) })}
    </p>
    {#if status.error}
      <p class="error" role="alert">{text(status.error)}</p>
    {/if}
    <div class="row wrap">
      <button disabled={status.busy} onclick={() => app.sync.syncNow()}>{app.t('sync.now')}</button>
      <button class="link" onclick={() => app.sync.disable()}>{app.t('sync.off')}</button>
    </div>
    <p class="hint">{app.t('sync.onHint')}</p>
  {:else}
    <p class="hint">{app.t('sync.intro')}</p>
    {#if status.error === 'sync_reset'}
      <p class="error" role="alert">{text('sync_reset')}</p>
    {/if}
    <label class="field">
      <span>{app.t('sync.passphrase')}</span>
      <input type="password" autocomplete="new-password" bind:value={passphrase} disabled={busy} minlength={SYNC_PASSPHRASE_MIN} maxlength="200" />
    </label>
    <p class="hint">{app.t('sync.passphraseHint')}</p>
    <div class="row wrap">
      <button class="primary" disabled={busy} onclick={() => enable(false)}>{busy ? app.t('sync.working') : app.t('sync.on')}</button>
    </div>
    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
    {#if error === text('sync_passphrase')}
      {#if confirmRestart}
        <p class="hint">{app.t('sync.restartConfirm')}</p>
        <div class="row wrap">
          <button class="danger" disabled={busy} onclick={() => enable(true)}>{app.t('sync.restart')}</button>
          <button class="link" onclick={() => (confirmRestart = false)}>{app.t('common.cancel')}</button>
        </div>
      {:else}
        <button class="link" onclick={() => (confirmRestart = true)}>{app.t('sync.forgot')}</button>
      {/if}
    {/if}
  {/if}
</section>
