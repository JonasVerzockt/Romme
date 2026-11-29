<script lang="ts">
  import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, PASSWORD_MIN_LENGTH } from '@romme/api';
  import { onMount } from 'svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  type Mode = 'login' | 'register' | 'recover';
  let { app, mode: initialMode = 'login' }: { app: AppState; mode?: Mode } = $props();

  // svelte-ignore state_referenced_locally
  let mode = $state<Mode>(initialMode);
  let accountId = $state('');
  let password = $state('');
  let password2 = $state('');
  let displayName = $state('');
  let recoveryCode = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  let privacyUrl = $state<string | null>(null);

  onMount(() => {
    if (!app.serverUrl) return;
    app
      .client()
      .info()
      .then((info) => (privacyUrl = info.privacyUrl ?? null))
      .catch(() => {});
  });

  const modes: Mode[] = ['login', 'register', 'recover'];
  const label = (m: Mode) => app.t(m === 'login' ? 'auth.login' : m === 'register' ? 'auth.register' : 'auth.recover');

  function switchMode(m: Mode) {
    mode = m;
    error = null;
    password = '';
    password2 = '';
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    if (!app.serverUrl) return (error = app.t('auth.noServer'));
    if (mode !== 'login' && password !== password2) return (error = app.t('auth.mismatch'));
    busy = true;
    const client = app.client();
    try {
      if (mode === 'login') {
        const r = await client.login({ accountId, password });
        client.token = r.session.token;
        const me = await client.me();
        await app.setAccount({
          serverUrl: app.serverUrl,
          accountId: me.accountId,
          displayName: me.displayName,
          role: me.role,
          token: r.session.token,
          expiresAt: r.session.expiresAt,
        });
        app.replace({ name: 'account' });
      } else if (mode === 'register') {
        const r = await client.register({ displayName, password });
        await app.setAccount({
          serverUrl: app.serverUrl,
          accountId: r.accountId,
          displayName: r.displayName,
          token: r.session.token,
          expiresAt: r.session.expiresAt,
        });
        app.replace({ name: 'credentials', accountId: r.accountId, recoveryCode: r.recoveryCode, isNew: true });
      } else {
        const r = await client.recover({ accountId, recoveryCode, newPassword: password });
        client.token = r.session.token;
        const me = await client.me();
        await app.setAccount({
          serverUrl: app.serverUrl,
          accountId: me.accountId,
          displayName: me.displayName,
          role: me.role,
          token: r.session.token,
          expiresAt: r.session.expiresAt,
        });
        app.replace({ name: 'credentials', accountId: me.accountId, recoveryCode: r.recoveryCode, isNew: false });
      }
    } catch (err) {
      error = app.errorText(err);
    } finally {
      busy = false;
    }
  }
</script>

<TopBar {app} title={app.t('auth.title')} />

<main class="content">
  <div class="segmented" role="tablist" aria-label={app.t('auth.title')}>
    {#each modes as m (m)}
      <button role="tab" aria-selected={mode === m} class:active={mode === m} onclick={() => switchMode(m)}>
        {label(m)}
      </button>
    {/each}
  </div>

  {#if !app.serverUrl}
    <p class="banner warn">
      {app.t('auth.noServer')}
      <button class="link" onclick={() => app.go({ name: 'settings' })}>{app.t('home.settings')}</button>
    </p>
  {:else}
    <p class="hint">{app.t('auth.server', { server: app.serverUrl })}</p>
  {/if}

  <form class="form" onsubmit={submit}>
    {#if mode === 'register'}
      <label class="field">
        <span>{app.t('auth.displayName')}</span>
        <input type="text" autocomplete="nickname" minlength={DISPLAY_NAME_MIN} maxlength={DISPLAY_NAME_MAX} required bind:value={displayName} />
      </label>
      <p class="hint">{app.t('auth.displayNameHint')}</p>
    {:else}
      <label class="field">
        <span>{app.t('auth.accountId')}</span>
        <input
          type="text"
          autocomplete="username"
          autocapitalize="off"
          spellcheck="false"
          placeholder={app.t('auth.accountIdHint')}
          required
          bind:value={accountId}
        />
      </label>
    {/if}

    {#if mode === 'recover'}
      <label class="field">
        <span>{app.t('auth.recoveryCode')}</span>
        <input type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" required bind:value={recoveryCode} />
      </label>
    {/if}

    <label class="field">
      <span>{app.t(mode === 'recover' ? 'auth.newPassword' : 'auth.password')}</span>
      <input
        type="password"
        autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
        minlength={mode === 'login' ? undefined : PASSWORD_MIN_LENGTH}
        required
        bind:value={password}
      />
    </label>
    {#if mode !== 'login'}
      <label class="field">
        <span>{app.t('auth.passwordRepeat')}</span>
        <input type="password" autocomplete="new-password" required bind:value={password2} />
      </label>
      <p class="hint">{app.t('auth.passwordHint', { min: PASSWORD_MIN_LENGTH })}</p>
    {/if}
    {#if mode === 'register' && privacyUrl}
      <p class="hint">
        {app.t('auth.privacyNote')}
        <a href={privacyUrl} target="_blank" rel="noopener noreferrer">{app.t('account.privacyPolicy')}</a>
      </p>
    {/if}

    {#if error}<p class="banner error" role="alert">{error}</p>{/if}

    <button class="primary big" type="submit" disabled={busy || !app.serverUrl}>
      {app.t(mode === 'login' ? 'auth.submitLogin' : mode === 'register' ? 'auth.submitRegister' : 'auth.submitRecover')}
    </button>
  </form>

  <p class="hint">{app.t('auth.optional')}</p>
</main>
