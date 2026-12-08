<script lang="ts">
  import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, LEAVE_MARK_LIMIT, LEAVE_MARK_MONTHS, PASSWORD_MIN_LENGTH } from '@romme/api';
  import { ApiError } from '@romme/client';
  import { onMount } from 'svelte';
  import Confirm from '../components/Confirm.svelte';
  import OwnerBadge from '../components/OwnerBadge.svelte';
  import LeaverMark from '../components/LeaverMark.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  // svelte-ignore state_referenced_locally
  let displayName = $state(app.account?.displayName ?? '');
  let currentPassword = $state('');
  let newPassword = $state('');
  let newPassword2 = $state('');
  let busy = $state(false);
  let message = $state<{ ok: boolean; text: string } | null>(null);
  let confirmAll = $state(false);
  let nameEdited = $state(false);
  let privacyUrl = $state<string | null>(null);
  let deleting = $state(false);
  let deletePassword = $state('');
  let deleteError = $state<string | null>(null);
  /** null until loaded (older servers do not know it). */
  let rankingOptOut = $state<boolean | null>(null);
  let hideOnline = $state<boolean | null>(null);
  /** Badges visible to others (nightly); null on older servers. */
  let badgesPublic = $state<boolean | null>(null);
  /** Left online games in the counted period and the mark (3.7.1). */
  let leaves = $state<{ n: number; marked: boolean } | null>(null);
  /** Blocked accounts (3.3); null on older servers. */
  let blocks = $state<{ accountId: string; displayName: string }[] | null>(null);

  /** Runs an account call; signs out locally if the session is no longer valid. */
  async function run(action: () => Promise<void>) {
    message = null;
    busy = true;
    try {
      await action();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'unauthorized') {
        await app.setAccount(null);
        app.replace({ name: 'auth', mode: 'login' });
        app.error = app.t('account.sessionExpired');
        return;
      }
      message = { ok: false, text: app.errorText(e) };
    } finally {
      busy = false;
    }
  }

  // Refresh the name from the server when the screen opens.
  onMount(() => {
    if (!app.account) return;
    app
      .client(app.account.serverUrl)
      .info()
      .then((info) => (privacyUrl = info.privacyUrl ?? null))
      .catch(() => {});
    void run(async () => {
      const me = await app.client(app.account!.serverUrl).me();
      // Do not overwrite what the user is typing right now.
      if (!nameEdited) displayName = me.displayName;
      rankingOptOut = me.rankingOptOut;
      hideOnline = me.hideOnline;
      badgesPublic = me.badgesPublic ?? null;
      leaves = { n: me.leftGames, marked: me.leaverMark };
      blocks = await app
        .client(app.account!.serverUrl)
        .blocks()
        .catch(() => null);
      if (me.displayName !== app.account!.displayName || me.role !== app.account!.role) {
        await app.setAccount({ ...app.account!, displayName: me.displayName, role: me.role });
      }
    });
  });

  const saveName = () =>
    run(async () => {
      const me = await app.client(app.account!.serverUrl).updateMe({ displayName });
      displayName = me.displayName;
      nameEdited = false;
      await app.setAccount({ ...app.account!, displayName: me.displayName, role: me.role });
      message = { ok: true, text: app.t('account.nameSaved') };
    });

  const changePassword = (e: SubmitEvent) => {
    e.preventDefault();
    if (newPassword !== newPassword2) {
      message = { ok: false, text: app.t('auth.mismatch') };
      return;
    }
    return run(async () => {
      await app.client(app.account!.serverUrl).changePassword({ currentPassword, newPassword });
      currentPassword = newPassword = newPassword2 = '';
      message = { ok: true, text: app.t('account.passwordChanged') };
    });
  };

  const exportData = () =>
    run(async () => {
      const data = await app.client(app.account!.serverUrl).exportData();
      const day = data.exportedAt.slice(0, 10);
      const ok = await app.config.platform.saveJsonFile(
        `romme-${data.account.accountId}-${day}.json`,
        JSON.stringify(data, null, 2),
      );
      message = ok
        ? { ok: true, text: app.t('account.exported') }
        : { ok: false, text: app.t('account.exportFailed') };
    });

  async function deleteAccount(e: SubmitEvent) {
    e.preventDefault();
    deleteError = null;
    busy = true;
    try {
      await app.client(app.account!.serverUrl).deleteAccount({ password: deletePassword });
      deleting = false;
      await app.setAccount(null);
      app.home();
      app.notice = app.t('account.deleted');
    } catch (err) {
      deleteError = app.errorText(err);
    } finally {
      busy = false;
    }
  }

  const logout = (all: boolean) =>
    run(async () => {
      const client = app.client(app.account!.serverUrl);
      try {
        // Notifications off first, while still signed in (3.4.2).
        if (app.pushEndpoint) await app.disablePush().catch(() => {});
        await (all ? client.logoutAll() : client.logout());
      } finally {
        // Sign out locally even if the server is not reachable.
        await app.setAccount(null);
        app.home();
      }
    });
</script>

<TopBar {app} title={app.t('account.title')} />

{#if app.account}
  <main class="content">
    <dl class="creds">
      <dt>{app.t('account.accountId')}</dt>
      <dd><code>{app.account.accountId}</code></dd>
      <dt>{app.t('account.server')}</dt>
      <dd>{app.account.serverUrl}</dd>
    </dl>

    {#if app.account.role === 'owner'}
      <p class="banner ok"><OwnerBadge {app} /> {app.t('owner.youAre')}</p>
    {/if}

    <section>
      <label class="field">
        <span>{app.t('account.displayName')}</span>
        <input type="text" minlength={DISPLAY_NAME_MIN} maxlength={DISPLAY_NAME_MAX} bind:value={displayName} oninput={() => (nameEdited = true)} />
      </label>
      <button class="secondary" disabled={busy || displayName.trim() === app.account.displayName} onclick={saveName}>
        {app.t('account.saveName')}
      </button>
    </section>

    <form class="form" onsubmit={changePassword}>
      <h2>{app.t('account.changePassword')}</h2>
      <label class="field">
        <span>{app.t('account.currentPassword')}</span>
        <input type="password" autocomplete="current-password" required bind:value={currentPassword} />
      </label>
      <label class="field">
        <span>{app.t('account.newPassword')}</span>
        <input type="password" autocomplete="new-password" minlength={PASSWORD_MIN_LENGTH} required bind:value={newPassword} />
      </label>
      <label class="field">
        <span>{app.t('auth.passwordRepeat')}</span>
        <input type="password" autocomplete="new-password" required bind:value={newPassword2} />
      </label>
      <p class="hint">{app.t('auth.passwordHint', { min: PASSWORD_MIN_LENGTH })}</p>
      <button class="secondary" type="submit" disabled={busy}>{app.t('account.changePassword')}</button>
    </form>

    {#if leaves}
      <section>
        <h2>{app.t('leaver.title')}</h2>
        <p>
          {app.t('leaver.own', { n: leaves.n, limit: LEAVE_MARK_LIMIT, months: LEAVE_MARK_MONTHS })}
          {#if leaves.marked}<LeaverMark {app} />{/if}
        </p>
        <p class="hint">{leaves.marked ? app.t('leaver.ownMarked') : app.t('leaver.hint', { limit: LEAVE_MARK_LIMIT, months: LEAVE_MARK_MONTHS })}</p>
      </section>
    {/if}

    {#if hideOnline !== null}
      <section>
        <h2>{app.t('follow.title')}</h2>
        <label class="switch">
          <input
            type="checkbox"
            checked={hideOnline}
            disabled={busy}
            onchange={(e) => {
              const hide = (e.currentTarget as HTMLInputElement).checked;
              void run(async () => {
                await app.client(app.account!.serverUrl).setHideOnline(hide);
                hideOnline = hide;
              });
            }}
          />
          <span>{app.t('follow.hideOnline')}</span>
        </label>
        <p class="hint">{app.t('follow.hideOnlineHint')}</p>
      </section>
    {/if}

    {#if badgesPublic !== null}
      <section>
        <h2>{app.t('badges.title')}</h2>
        <label class="switch">
          <input
            type="checkbox"
            checked={badgesPublic}
            disabled={busy}
            onchange={(e) => {
              const pub = (e.currentTarget as HTMLInputElement).checked;
              void run(async () => {
                await app.client(app.account!.serverUrl).setBadgesPublic(pub);
                badgesPublic = pub;
              });
            }}
          />
          <span>{app.t('badges.public')}</span>
        </label>
        <p class="hint">{app.t('badges.publicHint')}</p>
      </section>
    {/if}

    {#if rankingOptOut !== null}
      <section>
        <h2>{app.t('ranking.title')}</h2>
        <label class="switch">
          <input
            type="checkbox"
            checked={!rankingOptOut}
            disabled={busy}
            onchange={(e) => {
              const show = (e.currentTarget as HTMLInputElement).checked;
              void run(async () => {
                await app.client(app.account!.serverUrl).setRankingOptOut(!show);
                rankingOptOut = !show;
              });
            }}
          />
          <span>{app.t('ranking.showMe')}</span>
        </label>
        <p class="hint">{app.t('ranking.showMeHint')}</p>
      </section>
    {/if}

    {#if blocks !== null}
      <section>
        <h2>{app.t('account.blocked')}</h2>
        {#if blocks.length === 0}
          <p class="muted">{app.t('account.blockedNone')}</p>
        {:else}
          <ul class="seats">
            {#each blocks as b (b.accountId)}
              <li>
                <span>{b.displayName} <span class="muted">({b.accountId})</span></span>
                <span class="seat-actions">
                  <button
                    class="link"
                    disabled={busy}
                    onclick={() =>
                      run(async () => {
                        await app.client(app.account!.serverUrl).unblock(b.accountId);
                        blocks = blocks!.filter((x) => x.accountId !== b.accountId);
                      })}>{app.t('account.unblock')}</button
                  >
                </span>
              </li>
            {/each}
          </ul>
        {/if}
        <p class="hint">{app.t('account.blockedHint')}</p>
      </section>
    {/if}

    <section>
      <h2>{app.t('account.privacy')}</h2>
      <button class="secondary" disabled={busy} onclick={exportData}>{app.t('account.export')}</button>
      {#if privacyUrl}
        <button class="link" onclick={() => app.config.platform.openExternal(privacyUrl!)}>{app.t('account.privacyPolicy')}</button>
      {/if}
      <button class="danger" disabled={busy} onclick={() => ((deleting = true), (deletePassword = ''), (deleteError = null))}>
        {app.t('account.delete')}
      </button>
    </section>

    {#if message}
      <p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>
    {/if}

    <section class="row wrap">
      <button class="secondary" disabled={busy} onclick={() => logout(false)}>{app.t('account.logout')}</button>
      <button class="danger" disabled={busy} onclick={() => (confirmAll = true)}>{app.t('account.logoutAll')}</button>
    </section>
  </main>

  {#if deleting}
    <div class="overlay" role="presentation" onclick={() => (deleting = false)}>
      <div
        class="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={app.t('account.deleteTitle')}
        tabindex="-1"
        onclick={(e) => e.stopPropagation()}
        onkeydown={(e) => e.key === 'Escape' && (deleting = false)}
      >
      <form class="form" onsubmit={deleteAccount}>
        <h2>{app.t('account.deleteTitle')}</h2>
        <p>{app.t('account.deleteText')}</p>
        <label class="field">
          <span>{app.t('account.deletePassword')}</span>
          <input type="password" autocomplete="current-password" required bind:value={deletePassword} />
        </label>
        {#if deleteError}<p class="banner error" role="alert">{deleteError}</p>{/if}
        <div class="row end">
          <button type="button" class="secondary" onclick={() => (deleting = false)}>{app.t('common.cancel')}</button>
          <button type="submit" class="danger" disabled={busy || !deletePassword}>{app.t('account.delete')}</button>
        </div>
      </form>
      </div>
    </div>
  {/if}

  {#if confirmAll}
    <Confirm
      {app}
      danger
      message={app.t('account.logoutAllConfirm')}
      confirmLabel={app.t('account.logoutAll')}
      oncancel={() => (confirmAll = false)}
      onconfirm={() => {
        confirmAll = false;
        void logout(true);
      }}
    />
  {/if}
{/if}
