<script lang="ts">
  import NotifySettings from '../components/NotifySettings.svelte';
  import { normalizeServerUrl } from '@romme/client';
  import TopBar from '../components/TopBar.svelte';
  import { compareCompat } from '../compat';
  import UpdateActions from '../components/UpdateActions.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  // svelte-ignore state_referenced_locally
  let input = $state(app.serverUrl);
  let busy = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);
  let updateMessage = $state<{ ok: boolean; text: string } | null>(null);
  let checking = $state(false);

  const OBTAINIUM_LINK = 'obtainium://add/https://github.com/JonasVerzockt/Romme';

  async function checkNow() {
    updateMessage = null;
    checking = true;
    const r = await app.checkForUpdates(true);
    checking = false;
    if (r === 'current') updateMessage = { ok: true, text: app.t('settings.upToDate') };
    else if (r === 'failed') updateMessage = { ok: false, text: app.t('settings.checkFailed') };
    else if (r === 'update' && app.update) {
      updateMessage = { ok: true, text: app.t('update.available', { version: app.update.release.version }) };
    }
  }

  async function toggleBeta(e: Event) {
    await app.setBetaUpdates((e.currentTarget as HTMLInputElement).checked);
    if (app.updatesByCheck) await checkNow();
  }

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
      const ok = app.t('settings.testOk', { version: info.version, registration: info.registration });
      const owner = info.owner ? ` ${app.t('settings.testOwner', { name: info.owner.displayName })}` : '';
      const c = compareCompat(app.config.version, url, info);
      const needs = c.minAppVersion
        ? ` ${app.t('settings.testNeeds', { min: c.minAppVersion, version: app.config.version })}`
        : '';
      if (c.appTooOld) message = { ok: false, text: app.t('compat.appTooOld', { min: c.minAppVersion ?? '', version: app.config.version }) };
      else if (c.serverTooOld) message = { ok: false, text: app.t('compat.serverTooOld', { version: c.serverVersion, min: app.minServerVersion }) };
      else message = { ok: true, text: ok + needs + owner };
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

  <section>
    <h2>{app.t('settings.cards')}</h2>
    <label class="switch">
      <input
        type="checkbox"
        checked={app.cardColors === 'four'}
        onchange={(e) => app.setCardColors((e.currentTarget as HTMLInputElement).checked ? 'four' : 'classic')}
      />
      <span>{app.t('settings.fourColors')}</span>
    </label>
    <label class="switch">
      <input
        type="checkbox"
        checked={app.cardFaces === 'classic'}
        onchange={(e) => app.setCardFaces((e.currentTarget as HTMLInputElement).checked ? 'classic' : 'own')}
      />
      <span>{app.t('settings.classicCards')}</span>
    </label>
    <p class="hint">{app.t('settings.classicCardsHint')}</p>
  </section>

  <section>
    <h2>{app.t('live.title')}</h2>
    <label class="switch">
      <input type="checkbox" checked={app.quickOff} onchange={(e) => app.setQuickOff((e.currentTarget as HTMLInputElement).checked)} />
      <span>{app.t('settings.quickOff')}</span>
    </label>
    <p class="hint">{app.t('settings.quickOffHint')}</p>
    <NotifySettings {app} />
  </section>

  <section>
    <h2>{app.t('settings.updates')}</h2>
    <p>{app.t('settings.currentVersion', { version: app.config.version })}</p>
    {#if app.updatesByCheck}
      <label class="switch">
        <input type="checkbox" checked={app.betaUpdates} onchange={toggleBeta} />
        <span>{app.t('settings.betaUpdates')}</span>
      </label>
      <p class="hint">{app.t('settings.betaHint')}</p>
      <button class="secondary" disabled={checking} onclick={checkNow}>{app.t('settings.checkNow')}</button>
      {#if updateMessage}
        <p class="banner {updateMessage.ok ? 'ok' : 'error'}" role="status">{updateMessage.text}</p>
      {/if}
      {#if app.update}
        <UpdateActions {app} update={app.update} />
      {/if}
      {#if app.config.platform.updates?.obtainium}
        <button class="secondary" onclick={() => app.config.platform.openExternal(OBTAINIUM_LINK)}>
          {app.t('settings.obtainium')}
        </button>
        <p class="hint">{app.t('settings.obtainiumHint')}</p>
      {:else if app.config.platform.updates?.install}
        <p class="hint">{app.t('settings.appImageHint')}</p>
      {:else if app.config.platform.updates?.installCommand}
        <p class="hint">{app.t('settings.packageHint')}</p>
      {/if}
    {:else}
      <p class="hint">{app.t('settings.webAutoUpdate')}</p>
    {/if}
  </section>
</main>
