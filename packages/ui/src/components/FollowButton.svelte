<script lang="ts">
  import type { AppState } from '../state.svelte';

  /** Follow / unfollow (3.4). Only mutual followers see each other online. */
  let { app, accountId, name }: { app: AppState; accountId: string; name: string } = $props();
  let busy = $state(false);
  const on = $derived(app.isFollowing(accountId));

  async function toggle() {
    busy = true;
    try {
      await app.setFollow(accountId, !on);
    } catch (e) {
      app.notice = app.errorText(e);
    } finally {
      busy = false;
    }
  }
</script>

{#if app.account && accountId !== app.account.accountId}
  <button class="link" disabled={busy || app.following === null} aria-pressed={on} onclick={toggle}>
    {on ? app.t('follow.unfollowName', { name }) : app.t('follow.followName', { name })}
  </button>
{/if}
