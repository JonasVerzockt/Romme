<script lang="ts">
  import type { RankingResponse } from '@romme/api';
  import { RANKING_LISTS, type RankingList } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import { onMount } from 'svelte';
  import BadgeProfile from '../components/BadgeProfile.svelte';
  import FollowButton from '../components/FollowButton.svelte';
  import OwnerBadge from '../components/OwnerBadge.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /** Rankings (phase 3.2): per list, all-time or per season; top 100 and one's own place. */
  let { app }: { app: AppState } = $props();

  let list = $state<RankingList>('standard');
  let season = $state('all');
  let data = $state<RankingResponse | null>(null);
  let error = $state<string | null>(null);
  let loading = $state(false);

  async function load() {
    if (!app.account) return;
    loading = true;
    error = null;
    try {
      data = await app.client(app.account.serverUrl).rankings(list, season);
    } catch (e) {
      error = app.errorText(e);
    } finally {
      loading = false;
    }
  }
  onMount(() => {
    void load();
    void app.loadFollows().catch(() => {});
  });

  /** "2026-Q4" → "Q4 2026" (current season marked). */
  const seasonLabel = (s: string) => {
    const [y, q] = s.split('-');
    const label = `${q} ${y}`;
    return s === data?.currentSeason ? app.t('ranking.currentSeason', { season: label }) : label;
  };
  const me = $derived(app.account?.accountId);
  /** The account whose badges are shown in a small profile. */
  let profile = $state<{ accountId: string; name: string } | null>(null);
</script>

<TopBar {app} title={app.t('ranking.title')} />

<main class="content stats">
  {#if !app.account}
    <p class="banner warn">{app.t('playSetup.needAccount')}</p>
  {:else}
    <div class="segmented" role="radiogroup" aria-label={app.t('ranking.list')}>
      {#each RANKING_LISTS as l (l)}
        <button role="radio" aria-checked={list === l} class:active={list === l} onclick={() => ((list = l), load())}>
          {app.t(`ranking.list.${l}` as MessageKey)}
        </button>
      {/each}
    </div>
    <label class="inline">
      {app.t('ranking.period')}
      <select bind:value={season} onchange={load}>
        <option value="all">{app.t('ranking.allTime')}</option>
        {#each data?.seasons ?? [] as s (s)}
          <option value={s}>{seasonLabel(s)}</option>
        {/each}
      </select>
    </label>

    {#if error}<p class="banner error">{error}</p>{/if}
    {#if loading && !data}<p class="muted">…</p>{/if}

    {#if data}
      {#if data.me}
        <section class="ask">
          <p>
            <strong>{app.t('ranking.myValue', { value: data.me.value })}</strong>
            · {app.t('ranking.games', { n: data.me.games })}
            {#if data.me.place !== null}· {app.t('ranking.myPlace', { place: data.me.place })}{/if}
          </p>
          {#if data.me.optedOut}
            <p class="hint">{app.t('ranking.optedOut')}</p>
          {:else if data.me.provisional}
            <p class="hint">{app.t('ranking.provisional', { n: data.rankedAfter - data.me.games })}</p>
          {:else if data.me.inactive}
            <p class="hint">{app.t('ranking.inactive')}</p>
          {/if}
        </section>
      {:else}
        <p class="hint">{app.t('ranking.notRated')}</p>
      {/if}

      {#if data.entries.length === 0}
        <p class="muted">{app.t('ranking.empty', { n: data.rankedAfter })}</p>
      {:else}
        <div class="table-scroll">
          <table class="scores ranking">
            <thead>
              <tr>
                <th>{app.t('play.place')}</th>
                <th>{app.t('ranking.name')}</th>
                <th class="num">{app.t('ranking.value')}</th>
                <th class="num">{app.t('ranking.gamesShort')}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.entries as e (e.accountId)}
                <tr class:me={e.accountId === me}>
                  <td>{e.place}.</td>
                  <td>
                    <button class="link" onclick={() => (profile = { accountId: e.accountId, name: e.displayName })}>{e.displayName}</button>
                    {#if e.badges}<span title={app.t('badges.count', { n: e.badges })}> 🏅{e.badges}</span>{/if}
                    {#if e.role === 'owner'}<OwnerBadge {app} />{/if}
                    {#if e.seasonWins}<span title={app.t('ranking.seasonWins', { n: e.seasonWins })}> 🏆{e.seasonWins > 1 ? e.seasonWins : ''}</span>{/if}
                    {#if e.podiums - e.seasonWins > 0}<span title={app.t('ranking.podiums', { n: e.podiums })}> 🥉</span>{/if}
                    <br /><FollowButton {app} accountId={e.accountId} name={e.displayName} />
                  </td>
                  <td class="num">{e.value}</td>
                  <td class="num">{e.games}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      <p class="hint">{app.t('ranking.explain')}</p>
    {/if}
  {/if}
</main>

{#if profile}
  <BadgeProfile {app} accountId={profile.accountId} name={profile.name} onclose={() => (profile = null)} />
{/if}
