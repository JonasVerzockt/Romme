<script lang="ts">
  import { NOTIFY_KINDS } from '@romme/api';
  import type { MessageKey } from '@romme/i18n';
  import { onMount } from 'svelte';
  import type { AppState } from '../state.svelte';

  /** Notifications for online games (3.4): switch on, and choose which ones. */
  let { app }: { app: AppState } = $props();

  let kinds = $state<Record<string, boolean> | null>(null);
  let busy = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);
  const push = $derived(app.config.platform.push);

  onMount(() => {
    if (!app.account) return;
    void app
      .client(app.account.serverUrl)
      .notifySettings()
      .then((s) => (kinds = s))
      .catch(() => (kinds = null));
  });

  async function toggle(on: boolean) {
    busy = true;
    message = null;
    try {
      if (on) await app.enablePush();
      else await app.disablePush();
      message = on ? { ok: true, text: app.t('notify.enabled') } : null;
    } catch (e) {
      const code = (e as Error).message;
      message = {
        ok: false,
        text: ['denied', 'no_distributor', 'unsupported'].includes(code) ? app.t(`notify.error.${code}` as MessageKey) : app.errorText(e),
      };
    } finally {
      busy = false;
    }
  }

  async function setKind(kind: string, on: boolean) {
    if (!app.account || !kinds) return;
    kinds = { ...kinds, [kind]: on };
    await app.client(app.account.serverUrl).setNotifySettings(kinds).catch((e) => (message = { ok: false, text: app.errorText(e) }));
  }
</script>

<h3>{app.t('notify.title')}</h3>
{#if !app.account}
  <p class="hint">{app.t('live.needAccount')}</p>
{:else if !push}
  {@const missing = app.config.platform.pushMissing}
  <p class="hint">{app.t(missing === 'ios-home-screen' ? 'notify.iosHomeScreen' : missing === 'browser' ? 'notify.otherBrowser' : 'notify.notHere')}</p>
{:else}
  <label class="switch">
    <input type="checkbox" checked={!!app.pushEndpoint} disabled={busy} onchange={(e) => toggle((e.currentTarget as HTMLInputElement).checked)} />
    <span>{app.t('notify.on')}</span>
  </label>
  <p class="hint">{push.kind === 'unifiedpush' ? app.t('notify.hintUnifiedPush') : app.t('notify.hintWebPush')}</p>
  {#if message}<p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>{/if}
  {#if kinds}
    {#each NOTIFY_KINDS as k (k)}
      <label class="switch">
        <input type="checkbox" checked={kinds[k] !== false} onchange={(e) => setKind(k, (e.currentTarget as HTMLInputElement).checked)} />
        <span>{app.t(`notify.kind.${k}` as MessageKey)}</span>
      </label>
    {/each}
    <p class="hint">{app.t('notify.nightHint')}</p>
  {/if}
{/if}
