<script lang="ts">
  import { normalizeServerUrl } from '@romme/client';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  // svelte-ignore state_referenced_locally
  let input = $state(app.serverUrl);
  let busy = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);

  const signedInElsewhere = $derived.by(() => {
    if (!app.account) return false;
    try {
      return normalizeServerUrl(input) !== app.account.serverUrl;
    } catch {
      return false;
    }
  });

  async function test() {
    message = null;
    busy = true;
    try {
      const url = normalizeServerUrl(input);
      const info = await app.client(url).info();
      input = url;
      message = { ok: true, text: app.t('settings.testOk', { version: info.version, registration: info.registration }) };
    } catch (e) {
      message = { ok: false, text: app.errorText(e) };
    } finally {
      busy = false;
    }
  }

  async function save() {
    message = null;
    try {
      const url = input.trim() ? normalizeServerUrl(input) : '';
      if (app.account && url !== app.account.serverUrl) await app.setAccount(null);
      await app.setServerUrl(url);
      input = url;
      message = { ok: true, text: app.t('settings.saved') };
    } catch (e) {
      message = { ok: false, text: app.errorText(e) };
    }
  }
</script>

<TopBar {app} title={app.t('settings.title')} />

<main class="content">
  <section>
    <label class="field">
      <span>{app.t('settings.server')}</span>
      <input
        type="url"
        inputmode="url"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder="romme.example.de:7843"
        bind:value={input}
      />
    </label>
    <p class="hint">{app.t('settings.serverHint')}</p>
    {#if signedInElsewhere}
      <p class="banner warn">{app.t('settings.changeWhileSignedIn')}</p>
    {/if}
    <div class="row wrap">
      <button class="secondary" disabled={busy || !input.trim()} onclick={test}>{app.t('settings.test')}</button>
      <button class="primary" disabled={busy} onclick={save}>{app.t('settings.save')}</button>
    </div>
    {#if message}
      <p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>
    {/if}
  </section>
</main>
