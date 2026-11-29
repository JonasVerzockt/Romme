<script lang="ts">
  import { ONLINE_TIMER_DEFAULT } from '@romme/api';
  import { rankingListOf } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import { onMount } from 'svelte';
  import Ping from '../components/Ping.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /** Online play: create a private table or join one with its code. */
  let { app, code: initial = '' }: { app: AppState; code?: string } = $props();

  // svelte-ignore state_referenced_locally
  let code = $state(initial);
  let timer = $state(ONLINE_TIMER_DEFAULT);
  let opt = $state({ robberRummy: false, instantHandBonus: false, round8DoublePoints: false });

  onMount(() => {
    app.startLive();
    // Opened from a table link: join right away.
    if (initial && app.account) app.liveSend({ t: 'join', code: initial }, true);
  });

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
      {#if app.liveStatus === 'online'}· <Ping {app} ms={app.livePing} />{/if}
    </p>
    {#if err}<p class="banner error" role="alert">{err}</p>{/if}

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
      <label class="inline">
        {app.t('playSetup.optTimerSeconds')}
        <input type="number" inputmode="numeric" min="15" max="300" step="5" bind:value={timer} />
      </label>
      <label class="switch"><input type="checkbox" bind:checked={opt.robberRummy} /><span>{app.t('playSetup.opt91')}</span></label>
      <label class="switch"><input type="checkbox" bind:checked={opt.instantHandBonus} /><span>{app.t('setup.optInstantHand')}</span></label>
      <label class="switch"><input type="checkbox" bind:checked={opt.round8DoublePoints} /><span>{app.t('playSetup.opt911a')}</span></label>
      <p class="hint">{app.t('live.createHint')}</p>
      <p class="hint">{app.t('live.rated', { list: app.t(`ranking.list.${rankingListOf(opt)}` as MessageKey) })}</p>
      <button
        class="primary big"
        onclick={() =>
          app.liveSend({ t: 'create', timerSeconds: Math.min(300, Math.max(15, Math.floor(timer))), options: { ...opt } }, true)}
      >
        {app.t('live.createButton')}
      </button>
    </section>
  {/if}
</main>
