<script lang="ts">
  import BadgeProfile from '../components/BadgeProfile.svelte';
  import LeaverMark from '../components/LeaverMark.svelte';
  import { MAX_FOLLOWS } from '@romme/api';
  import type { MessageKey } from '@romme/i18n';
  import { onDestroy, onMount } from 'svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /**
   * Friends (3.4): whom one follows, who follows back. Only mutual followers
   * see each other online and can sit down at each other's tables.
   */
  let { app }: { app: AppState } = $props();

  let addId = $state('');
  let message = $state<{ ok: boolean; text: string } | null>(null);
  let busy = $state(false);
  /** The friend whose badges are shown in a small profile. */
  let profile = $state<{ accountId: string; name: string } | null>(null);

  onMount(() => {
    void app.loadFollows().catch((e) => (message = { ok: false, text: app.errorText(e) }));
    app.liveSend({ t: 'friends', on: true });
  });
  onDestroy(() => app.live?.send({ t: 'friends', on: false }));

  async function run(action: () => Promise<void>) {
    busy = true;
    message = null;
    try {
      await action();
    } catch (e) {
      message = { ok: false, text: app.errorText(e) };
    } finally {
      busy = false;
    }
  }
  const add = () =>
    run(async () => {
      const id = addId.trim().toLowerCase();
      if (!id) return;
      await app.setFollow(id, true);
      addId = '';
      message = { ok: true, text: app.t('follow.added') };
    });

  const followers = $derived(app.following?.followers.filter((f) => !f.mutual) ?? []);
  const oneSided = $derived(app.following?.following.filter((f) => !f.mutual) ?? []);
</script>

<TopBar {app} title={app.t('follow.title')} />

<main class="content">
  {#if !app.account}
    <p class="banner warn">{app.t('live.needAccount')}</p>
  {:else}
    {#if message}<p class="banner {message.ok ? 'ok' : 'error'}" role="status">{message.text}</p>{/if}
    <p class="hint">{app.t('follow.intro')}</p>

    <section>
      <h2>{app.t('follow.friends')}</h2>
      {#if app.liveFriends === null}
        <p class="muted">…</p>
      {:else if app.liveFriends.length === 0}
        <p class="muted">{app.t('follow.noFriends')}</p>
      {:else}
        <ul class="seats">
          {#each app.liveFriends as f (f.accountId)}
            <li>
              <span><strong>{#if f.accountId.includes('@')}{f.displayName}{:else}<button class="link" onclick={() => (profile = { accountId: f.accountId, name: f.displayName })}>{f.displayName}</button>{/if}</strong>{#if f.leaver}<LeaverMark {app} />{/if} <span class="muted">({f.accountId})</span></span>
              <span class="friend-status {f.status}">{app.t(`follow.status.${f.status}` as MessageKey)}</span>
              <span class="seat-actions">
                {#if f.tableId}
                  <button class="link" onclick={() => (f.server ? app.sitRemote(f.server, f.tableId!) : app.liveSend({ t: 'sit', tableId: f.tableId! }, true))}>
                    {app.t('live.sit')}
                  </button>
                {/if}
                <button class="link" disabled={busy} onclick={() => run(() => app.setFollow(f.accountId, false))}>{app.t('follow.unfollow')}</button>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    {#if followers.length}
      <section>
        <h2>{app.t('follow.followsYou')}</h2>
        <ul class="seats">
          {#each followers as f (f.accountId)}
            <li>
              <span>{f.displayName} <span class="muted">({f.accountId})</span></span>
              <span class="seat-actions">
                <button class="link" disabled={busy} onclick={() => run(() => app.setFollow(f.accountId, true))}>{app.t('follow.followBack')}</button>
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if oneSided.length}
      <section>
        <h2>{app.t('follow.waiting')}</h2>
        <ul class="seats">
          {#each oneSided as f (f.accountId)}
            <li>
              <span>{f.displayName} <span class="muted">({f.accountId})</span></span>
              <span class="seat-actions">
                <button class="link" disabled={busy} onclick={() => run(() => app.setFollow(f.accountId, false))}>{app.t('follow.unfollow')}</button>
              </span>
            </li>
          {/each}
        </ul>
        <p class="hint">{app.t('follow.waitingHint')}</p>
      </section>
    {/if}

    <section>
      <h2>{app.t('follow.add')}</h2>
      <form
        class="form"
        onsubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label class="field">
          <span>{app.t('follow.accountId')}</span>
          <input type="text" autocomplete="off" autocapitalize="none" placeholder="bako-tiru-57" maxlength="300" bind:value={addId} />
        </label>
        <button class="secondary" disabled={busy || !addId.trim()}>{app.t('follow.follow')}</button>
      </form>
      <p class="hint">{app.t('follow.limit', { n: MAX_FOLLOWS })}</p>
      <p class="hint">{app.t('follow.otherServer')}</p>
    </section>
  {/if}
</main>

{#if profile}
  <BadgeProfile {app} accountId={profile.accountId} name={profile.name} onclose={() => (profile = null)} />
{/if}
