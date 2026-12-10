<script lang="ts">
  import type { PublicBadgesResponse } from '@romme/api';
  import { ApiError } from '@romme/client';
  import type { MessageKey } from '@romme/i18n';
  import { onMount } from 'svelte';
  import type { AppState } from '../state.svelte';

  /** A small profile with the public badges of an account (opened from the rankings and friends). */
  let { app, accountId, name, onclose }: { app: AppState; accountId: string; name: string; onclose: () => void } = $props();

  let data = $state<PublicBadgesResponse | null>(null);
  /** 'private': not shown publicly (or unknown); 'error': anything else. */
  let view = $state<'loading' | 'ok' | 'private' | 'error'>('loading');
  let error = $state('');

  onMount(async () => {
    if (!app.account) return;
    try {
      data = await app.client(app.account.serverUrl).userBadges(accountId);
      view = 'ok';
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) view = 'private';
      else {
        error = app.errorText(e);
        view = 'error';
      }
    }
  });
</script>

<div class="overlay" role="presentation" onclick={onclose}>
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-label={name}
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && onclose()}
  >
    <h2>{data?.displayName ?? name}</h2>
    {#if view === 'loading'}
      <p class="muted">…</p>
    {:else if view === 'private'}
      <p class="muted">{app.t('badges.private')}</p>
    {:else if view === 'error'}
      <p class="banner warn">{error}</p>
    {:else if data && data.badges.length === 0}
      <p class="muted">{app.t('badges.none')}</p>
    {:else if data}
      <ul class="badges">
        {#each data.badges as b (b.id)}
          <li class="earned">
            <strong>🏅 {app.badgeLabel(b.id, b.reached, b.tiers)}</strong>
            <span class="hint">{app.t(`badgeDesc.${b.id}` as MessageKey)}</span>
          </li>
        {/each}
      </ul>
    {/if}
    <div class="row end">
      <button class="primary" onclick={onclose}>{app.t('common.close')}</button>
    </div>
  </div>
</div>

<style>
  .badges {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .badges li {
    display: flex;
    flex-direction: column;
  }
</style>
