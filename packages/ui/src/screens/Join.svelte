<script lang="ts">
  import { ApiError } from '@romme/client';
  import QrScanner from '../components/QrScanner.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /** "Join a game": the other player's phone redeems the code shown on the playing device. */
  let { app, code: initial = '' }: { app: AppState; code?: string } = $props();

  // svelte-ignore state_referenced_locally
  let code = $state(initial);
  let scanning = $state(false);
  let busy = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);

  /** Reads our join link (…/?join=CODE), an online table link (…/?table=CODE) or a bare code. */
  function parse(text: string): { code: string; server: string | null; table: boolean } {
    try {
      const url = new URL(text);
      const c = url.searchParams.get('join');
      if (c) return { code: c, server: url.origin, table: false };
      const t = url.searchParams.get('table');
      if (t) return { code: t, server: url.origin, table: true };
    } catch {
      // not a link
    }
    return { code: text, server: null, table: false };
  }

  async function join(raw: string) {
    message = null;
    const { code: c, server, table } = parse(raw.trim());
    if (!app.account) return;
    if (server && new URL(app.account.serverUrl).origin !== server) {
      return (message = { ok: false, text: app.t('join.otherServer') });
    }
    // An online table (3.x): take the seat there.
    if (table) return app.replace({ name: 'online', code: c });
    busy = true;
    try {
      const res = await app.client(app.account.serverUrl).acceptJoin(c);
      message = { ok: true, text: app.t('join.done', { name: res.hostName }) };
      code = '';
    } catch (e) {
      // Not a code for a game on one device: maybe the code of an online table.
      if (e instanceof ApiError && e.code === 'join_invalid') return app.replace({ name: 'online', code: c });
      message = { ok: false, text: app.errorText(e) };
    } finally {
      busy = false;
    }
  }

  // Opened from a scanned link: join right away.
  // svelte-ignore state_referenced_locally
  if (initial && app.account) void join(initial);
</script>

<TopBar {app} title={app.t('join.title')} />

<main class="content">
  {#if !app.account}
    <p class="banner warn">{app.t('join.needAccount')}</p>
    <button class="primary" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
  {:else}
    <p>{app.t('join.intro')}</p>
    {#if message}
      <p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>
    {/if}
    {#if scanning}
      <QrScanner
        onresult={(text) => {
          scanning = false;
          void join(text);
        }}
        onerror={(reason) => {
          scanning = false;
          message = { ok: false, text: app.t(reason === 'denied' ? 'join.cameraDenied' : 'join.cameraUnavailable') };
        }}
      />
      <button class="secondary" onclick={() => (scanning = false)}>{app.t('play.cancel')}</button>
    {:else}
      <button class="primary big" onclick={() => (scanning = true)}>{app.t('join.scan')}</button>
      <form
        class="form"
        onsubmit={(e) => {
          e.preventDefault();
          void join(code);
        }}
      >
        <label class="field">
          <span>{app.t('join.code')}</span>
          <input type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="40" placeholder="K7P-4QX" bind:value={code} />
        </label>
        <button class="secondary" disabled={busy || !code.trim()}>{app.t('join.submit')}</button>
      </form>
    {/if}
  {/if}
</main>
