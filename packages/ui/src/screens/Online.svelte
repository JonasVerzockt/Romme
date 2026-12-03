<script lang="ts">
  import { ONLINE_MAX_PLAYERS, ONLINE_TIMER_DEFAULT } from '@romme/api';
  import { rankingListOf, SLOW_TURN_DEFAULT, SLOW_TURN_HOURS } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import { onDestroy, onMount } from 'svelte';
  import OwnerBadge from '../components/OwnerBadge.svelte';
  import LeaverMark from '../components/LeaverMark.svelte';
  import { music } from '../music';
  import SearchPanel from '../components/SearchPanel.svelte';
  import Ping from '../components/Ping.svelte';
  import { MIN_LIVE_SERVER_VERSION } from '../compat';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /** Online play: create a private table or join one with its code. */
  let { app, code: initial = '' }: { app: AppState; code?: string } = $props();
  /** Crossplay (3.6): hide tables of partner servers. */
  let onlyHome = $state(false);
  const lobby = $derived((app.liveLobby ?? []).filter((t) => !onlyHome || !t.server));

  // svelte-ignore state_referenced_locally
  let code = $state(initial);
  let timer = $state(ONLINE_TIMER_DEFAULT);
  let opt = $state({ robberRummy: false, instantHandBonus: false, round8DoublePoints: false, practiceMode: false });
  let isPublic = $state(false);
  let minValue = $state<number | null>(null);
  let maxValue = $state<number | null>(null);
  let mode = $state<'live' | 'slow'>('live');
  let turnHours = $state<number>(SLOW_TURN_DEFAULT);
  let autoStart = $state<number | null>(null);

  // Waiting music (3.5.5): in the lobby and while searching.
  onMount(() => music.setScene('lobby'));
  onDestroy(() => music.setScene('other'));
  onMount(() => {
    // Knows the server version (online play needs server 3.3.0).
    void app.checkServer();
    app.startLive();
    // The public lobby comes live while this screen is open.
    app.liveSend({ t: 'lobby', on: true });
    // Friends to invite into a search group (3.5).
    app.liveSend({ t: 'friends', on: true });
    // Opened from a table link: join right away.
    if (initial && app.account) app.liveSend({ t: 'join', code: initial }, true);
  });

  onDestroy(() => {
    app.live?.send({ t: 'lobby', on: false });
    app.live?.send({ t: 'friends', on: false });
    app.liveClosed = null;
  });

  const optionNames = (o: Record<string, boolean | number>) =>
    [
      o.robberRummy ? app.t('ranking.list.robber') : null,
      o.instantHandBonus ? app.t('setup.optInstantHand') : null,
      o.round8DoublePoints ? app.t('playSetup.opt911a') : null,
      o.practiceMode ? app.t('live.practice') : null,
    ].filter(Boolean);

  const myTables = $derived(Object.values(app.liveTables).filter((t) => t.status !== 'finished'));
  const err = $derived(app.liveError ? app.t(`live.error.${app.liveError.code}` as MessageKey) : null);
</script>

<TopBar {app} title={app.t('live.title')} />

<main class="content">
  {#if !app.account}
    <p class="banner warn">{app.t('live.needAccount')}</p>
    <button class="primary" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
  {:else}
    <p class="hint">
      {app.t(`live.status.${app.liveStatus}` as MessageKey)}
      {#if app.liveStatus === 'online' && app.livePing !== null}· <Ping {app} ms={app.livePing} />{/if}
    </p>
    {#if err}<p class="banner error" role="alert">{err}</p>{/if}
    {#if app.compat?.liveServerTooOld}
      <p class="banner warn" role="alert">
        {app.t('live.serverTooOld', { version: app.compat.serverVersion, needed: MIN_LIVE_SERVER_VERSION })}
      </p>
    {/if}
    {#each app.liveInvites as inv (`${inv.tableId}@${inv.server ?? ''}`)}
      <div class="banner ok row wrap" role="status">
        <span>{inv.from ? app.t('follow.invited', { name: inv.from }) : app.t('follow.invitedPush')}{#if inv.server} <span class="server-tag">{inv.server.replace(/:\d+$/, '')}</span>{/if}</span>
        <button
          class="primary"
          onclick={() => {
            app.liveInvites = app.liveInvites.filter((i) => i !== inv);
            if (inv.server) app.sitRemote(inv.server, inv.tableId);
            else app.liveSend({ t: 'sit', tableId: inv.tableId }, true);
          }}>{app.t('live.sit')}</button
        >
        <button class="link" onclick={() => (app.liveInvites = app.liveInvites.filter((i) => i !== inv))}>
          {app.t('follow.decline')}
        </button>
      </div>
    {/each}
    {#if app.liveClosed}<p class="banner warn" role="status">{app.t(`live.closed.${app.liveClosed}` as MessageKey)}</p>{/if}

    {#if myTables.length}
      <section>
        <h2>{app.t('live.myTables')}</h2>
        <ul class="cards">
          {#each myTables as t (t.id)}
            <li class="card">
              <button class="card-main" onclick={() => app.go({ name: 'onlineTable', id: t.id })}>
                <strong>{t.seats.map((s) => s.name).join(', ')}</strong>
                <span class="muted">{app.t(`live.tableStatus.${t.status}` as MessageKey)} · {t.code}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <SearchPanel {app} />

    <section>
      <h2>{app.t('live.lobby')}</h2>
      {#if app.liveLobby === null}
        <p class="muted">…</p>
      {:else}
        {#if app.liveLobby.some((t) => t.server)}
          <label class="switch">
            <input type="checkbox" bind:checked={onlyHome} />
            <span>{app.t('live.onlyHome')}</span>
          </label>
        {/if}
        {#if lobby.length === 0}
          <p class="muted">{app.t('live.lobbyEmpty')}</p>
        {:else}
        <ul class="cards lobby">
          {#each lobby as t (t.server ? `${t.id}@${t.server}` : t.id)}
            <li class="card">
              <div class="card-main">
                <strong>
                  {t.hostName}{#if t.hostRole === 'owner'} <OwnerBadge {app} />{/if}{#if t.hostLeaver}<LeaverMark {app} />{/if}
                  · {app.t('live.seatsTaken', { n: t.players, max: t.maxPlayers })}
                  {#if t.server}<span class="server-tag" title={app.t('live.otherServerHint')}>{t.server.replace(/:\d+$/, '')}</span>{/if}
                </strong>
                <span class="muted">
                  {app.t(`ranking.list.${t.list}` as MessageKey)} ·
                  {#if t.mode === 'slow'}<strong>{app.t('live.slowMark', { h: t.turnHours ?? 24 })}</strong>{:else}⏱ {t.timerSeconds} s{/if}
                  {#if t.autoStart}· {app.t('live.autoStartAt', { n: t.autoStart })}{/if}
                  {#if t.avgValue !== null}· {app.t('live.avgValue', { value: t.avgValue })}{/if}
                  {#if t.minValue !== null || t.maxValue !== null}· {app.t('search.valueRange', { from: t.minValue ?? '–', to: t.maxValue ?? '–' })}{/if}
                  {#each optionNames(t.options) as o (o)}<br />{o}{/each}
                </span>
              </div>
              <button class="primary" onclick={() => (t.server ? app.sitRemote(t.server, t.id) : app.liveSend({ t: 'sit', tableId: t.id }, true))}>
                {app.t('live.sit')}
              </button>
            </li>
          {/each}
        </ul>
        {/if}
      {/if}
    </section>

    <section>
      <h2>{app.t('live.join')}</h2>
      <form
        class="form"
        onsubmit={(e) => {
          e.preventDefault();
          app.liveSend({ t: 'join', code: code.trim() }, true);
        }}
      >
        <label class="field">
          <span>{app.t('join.code')}</span>
          <input type="text" autocapitalize="characters" autocomplete="off" maxlength="20" placeholder="K7P-4QX" bind:value={code} />
        </label>
        <button class="primary" disabled={!code.trim()}>{app.t('live.joinButton')}</button>
      </form>
    </section>

    <section>
      <h2>{app.t('live.create')}</h2>
      <div class="segmented" role="radiogroup" aria-label={app.t('live.mode')}>
        <button role="radio" aria-checked={mode === 'live'} class:active={mode === 'live'} onclick={() => (mode = 'live')}>
          {app.t('live.modeLive')}
        </button>
        <button role="radio" aria-checked={mode === 'slow'} class:active={mode === 'slow'} onclick={() => (mode = 'slow')}>
          {app.t('live.modeSlow')}
        </button>
      </div>
      {#if mode === 'live'}
        <label class="inline">
          {app.t('playSetup.optTimerSeconds')}
          <input type="number" inputmode="numeric" min="15" max="300" step="5" bind:value={timer} />
        </label>
      {:else}
        <label class="inline">
          {app.t('live.turnHours')}
          <select bind:value={turnHours}>
            {#each SLOW_TURN_HOURS as h (h)}<option value={h}>{app.t('live.hours', { h })}</option>{/each}
          </select>
        </label>
        <p class="hint">{app.t('live.slowHint')}</p>
      {/if}
      <label class="switch"><input type="checkbox" bind:checked={opt.robberRummy} /><span>{app.t('playSetup.opt91')}</span></label>
      <label class="switch"><input type="checkbox" bind:checked={opt.instantHandBonus} /><span>{app.t('setup.optInstantHand')}</span></label>
      <label class="switch"><input type="checkbox" bind:checked={opt.round8DoublePoints} /><span>{app.t('playSetup.opt911a')}</span></label>
      <label class="switch"><input type="checkbox" bind:checked={isPublic} /><span>{app.t('live.public')}</span></label>
      {#if !isPublic}
        <label class="switch"><input type="checkbox" bind:checked={opt.practiceMode} /><span>{app.t('live.practice')}</span></label>
        <p class="hint">{app.t('live.practiceHint')}</p>
      {/if}
      {#if isPublic}
        <div class="row wrap">
          <label class="inline">
            {app.t('search.valueFrom')}
            <input type="number" inputmode="numeric" step="100" placeholder="–" bind:value={minValue} />
          </label>
          <label class="inline">
            {app.t('search.valueTo')}
            <input type="number" inputmode="numeric" step="100" placeholder="–" bind:value={maxValue} />
          </label>
        </div>
        <p class="hint">{app.t('search.valueHint')}</p>
      {/if}
      <label class="inline">
        {app.t('live.autoStart')}
        <select bind:value={autoStart}>
          <option value={null}>{app.t('live.autoStartOff')}</option>
          {#each Array.from({ length: ONLINE_MAX_PLAYERS - 1 }, (_, i) => i + 2) as n (n)}
            <option value={n}>{app.t('live.autoStartAt', { n })}</option>
          {/each}
        </select>
      </label>
      <p class="hint">{app.t('live.createHint')}</p>
      <p class="hint">{app.t('live.rated', { list: app.t(`ranking.list.${rankingListOf(opt)}` as MessageKey) })}</p>
      <button
        class="primary big"
        onclick={() =>
          app.liveSend(
            {
              t: 'create',
              timerSeconds: Math.min(300, Math.max(15, Math.floor(timer))),
              options: { ...opt, practiceMode: opt.practiceMode && !isPublic },
              public: isPublic,
              autoStart,
              ...(isPublic ? { minValue: Number.isFinite(minValue) ? minValue : null, maxValue: Number.isFinite(maxValue) ? maxValue : null } : {}),
              mode,
              ...(mode === 'slow' ? { turnHours } : {}),
            },
            true,
          )}
      >
        {app.t('live.createButton')}
      </button>
    </section>
  {/if}
</main>
