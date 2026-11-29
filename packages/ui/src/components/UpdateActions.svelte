<script lang="ts">
  import type { AvailableUpdate } from '@romme/updates';
  import type { AppState } from '../state.svelte';

  /** Buttons for a found update: install in the app (AppImage), or download (+ install command for .deb/.rpm). */
  let { app, update, onLater }: { app: AppState; update: AvailableUpdate; onLater?: () => void } = $props();

  let copied = $state<string | null>(null);
  const updates = $derived(app.config.platform.updates);
  const command = $derived(
    update.asset && updates?.installCommand ? updates.installCommand(update.asset.name) : null,
  );

  async function copyCommand() {
    if (!command) return;
    copied = (await app.config.platform.copyText(command)) ? app.t('creds.copied') : app.t('creds.copyFailed');
  }
</script>

<div class="row wrap">
  {#if updates?.install}
    <button class="primary" disabled={app.updateInstalling} onclick={() => app.installUpdate()}>
      {app.updateInstalling ? app.t('update.installing') : app.t('update.installNow')}
    </button>
  {:else}
    <button class="primary" onclick={() => app.config.platform.openExternal(update.asset?.url ?? update.release.pageUrl)}>
      {app.t('update.download')}
    </button>
  {/if}
  <button class="secondary" onclick={() => app.config.platform.openExternal(update.release.pageUrl)}>
    {app.t('update.whatsNew')}
  </button>
  {#if onLater}
    <button class="link" onclick={onLater}>{app.t('update.later')}</button>
  {/if}
</div>
{#if command}
  <p class="hint">{app.t('update.installHint')}</p>
  <div class="row wrap install-command">
    <code>{command}</code>
    <button class="secondary" onclick={copyCommand}>{app.t('creds.copy')}</button>
  </div>
  {#if copied}<p class="hint" role="status">{copied}</p>{/if}
{/if}
