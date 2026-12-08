<script lang="ts">
  import { SEARCH_LIVE_TURNS } from '@romme/api';
  import { play, SLOW_TURN_DEFAULT, SLOW_TURN_HOURS } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import type { AppState } from '../state.svelte';

  /**
   * Automatic search by rating (3.5): alone or as a group of up to 3 mutual
   * friends. Found matches must be accepted by everyone.
   */
  let { app }: { app: AppState } = $props();

  let list = $state<'standard' | 'robber'>('standard');
  let mode = $state<'live' | 'slow'>('live');
  let counts = $state<number[]>([2, 3, 4]);
  let liveTurn = $state(60);
  let slowTurn = $state<number>(SLOW_TURN_DEFAULT);
  let anyTime = $state(false);
  /** Crossplay (3.6.0): also search on partner servers (off by default). */
  let partners = $state(false);
  /** 3.9.0: fill up with computer opponents when nobody comes (off by default). */
  let botsOn = $state(false);
  let botLevel = $state<play.BotLevel>('medium');
  let now = $state(Date.now());

  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(t);
  });

  const s = $derived(app.liveSearch);
  const party = $derived(app.liveParty);
  const me = $derived(app.account?.accountId);
  const founder = $derived(!party || party.founderId === me);
  const groupSize = $derived(party?.members.length ?? 1);
  const secondsTo = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000));
  const minutesSince = (iso: string) => Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  const inviteable = $derived(
    (app.liveFriends ?? []).filter(
      (f) => f.status !== 'offline' && !party?.members.some((m) => m.userId === f.accountId) && !party?.invited.includes(f.accountId),
    ),
  );

  function toggleCount(n: number) {
    counts = counts.includes(n) ? counts.filter((c) => c !== n) : [...counts, n].sort();
  }
  function start() {
    app.liveSend({
      t: 'search',
      list,
      mode,
      counts: counts.filter((n) => n >= groupSize),
      turn: mode === 'live' ? liveTurn : slowTurn,
      anyTime,
      ...(partners ? { partners: true } : {}),
      ...(botsOn ? { bots: botLevel } : {}),
    });
  }
  const turnLabel = (turn: number, m: 'live' | 'slow') => (m === 'live' ? `${turn} s` : app.t('live.hours', { h: turn }));
</script>

<section>
  <h2>{app.t('search.title')}</h2>

  {#each app.livePartyInvites as inv (inv.partyId)}
    <div class="banner ok row wrap" role="status">
      <span>{app.t('search.partyInvited', { name: inv.from })}</span>
      <button
        class="primary"
        onclick={() => {
          app.livePartyInvites = app.livePartyInvites.filter((i) => i.partyId !== inv.partyId);
          app.liveSend({ t: 'partyJoin', partyId: inv.partyId });
        }}>{app.t('search.partyJoin')}</button
      >
      <button class="link" onclick={() => (app.livePartyInvites = app.livePartyInvites.filter((i) => i.partyId !== inv.partyId))}>
        {app.t('follow.decline')}
      </button>
    </div>
  {/each}

  {#if s.status === 'found' && s.match}
    <div class="ask found" role="alert">
      <p><strong>{app.t('search.found')}</strong> · {turnLabel(s.match.turn, mode)}</p>
      <ul class="seats">
        {#each s.match.players as p (p.userId)}
          <li><span>{p.name}</span><span class="ready-mark">{p.accepted ? `✓ ${app.t('search.accepted')}` : '…'}</span></li>
        {/each}
        {#if s.match.bots}<li><span>{app.t('search.withBots', { n: s.match.bots })}</span></li>{/if}
      </ul>
      <p class="hint">{app.t('search.acceptWithin', { s: secondsTo(s.match.deadline) })}</p>
      {#if !s.match.players.find((p) => p.userId === me)?.accepted}
        <div class="row wrap">
          <button class="primary big" onclick={() => app.liveSend({ t: 'accept', matchId: s.match!.id })}>{app.t('search.accept')}</button>
          <button class="secondary" onclick={() => app.liveSend({ t: 'decline', matchId: s.match!.id })}>{app.t('search.decline')}</button>
        </div>
      {:else}
        <p class="hint">{app.t('search.waitOthers')}</p>
      {/if}
    </div>
  {:else if s.status === 'searching' && s.request}
    <div class="ask">
      <p>
        <strong>{app.t('search.searching')}</strong>
        · {app.t(`ranking.list.${s.request.list}` as MessageKey)} · {turnLabel(s.request.turn, s.request.mode)}
        {#if s.request.anyTime}({app.t('search.anyTime')}){/if}
        {#if s.request.partners}· {app.t('search.withPartners')}{/if}
        {#if s.request.bots}· {app.t('search.botsFill', { level: app.t(`bot.${s.request.bots}`) })}{/if}
      </p>
      <p class="hint">
        {app.t('search.since', { m: minutesSince(s.since!) })} ·
        {s.range === null ? app.t('search.rangeAny') : app.t('search.range', { r: s.range ?? 0 })}
      </p>
      {#if founder}
        <button class="secondary" onclick={() => app.liveSend({ t: 'cancelSearch' })}>{app.t('search.cancel')}</button>
      {/if}
    </div>
  {:else if s.status === 'locked'}
    <p class="banner warn">{app.t('search.locked', { m: Math.ceil(secondsTo(s.lockedUntil!) / 60) })}</p>
  {:else if founder}
    <div class="segmented" role="radiogroup" aria-label={app.t('ranking.list')}>
      {#each ['standard', 'robber'] as const as l (l)}
        <button role="radio" aria-checked={list === l} class:active={list === l} onclick={() => (list = l)}>
          {app.t(`ranking.list.${l}` as MessageKey)}
        </button>
      {/each}
    </div>
    <div class="segmented" role="radiogroup" aria-label={app.t('live.mode')}>
      <button role="radio" aria-checked={mode === 'live'} class:active={mode === 'live'} onclick={() => (mode = 'live')}>{app.t('live.modeLive')}</button>
      <button role="radio" aria-checked={mode === 'slow'} class:active={mode === 'slow'} onclick={() => (mode = 'slow')}>{app.t('live.modeSlow')}</button>
    </div>
    <fieldset class="counts">
      <legend>{app.t('search.players')}</legend>
      {#each [2, 3, 4, 5, 6] as n (n)}
        <label class="inline">
          <input type="checkbox" checked={counts.includes(n)} disabled={n < groupSize} onchange={() => toggleCount(n)} />
          {n}
        </label>
      {/each}
    </fieldset>
    <label class="inline">
      {app.t('live.turnHours')}
      {#if mode === 'live'}
        <select bind:value={liveTurn}>{#each SEARCH_LIVE_TURNS as t (t)}<option value={t}>{t} s</option>{/each}</select>
      {:else}
        <select bind:value={slowTurn}>{#each SLOW_TURN_HOURS as h (h)}<option value={h}>{app.t('live.hours', { h })}</option>{/each}</select>
      {/if}
    </label>
    <label class="switch"><input type="checkbox" bind:checked={anyTime} /><span>{app.t('search.anyTimeSwitch')}</span></label>
    <label class="switch"><input type="checkbox" bind:checked={partners} /><span>{app.t('search.partnersSwitch')}</span></label>
    {#if partners}<p class="hint">{app.t('search.partnersHint')}</p>{/if}
    <label class="switch"><input type="checkbox" bind:checked={botsOn} /><span>{app.t('search.botsSwitch')}</span></label>
    {#if botsOn}
      <label class="inline">
        {app.t('search.botsLevel')}
        <select bind:value={botLevel}>{#each app.onlineBotLevels as l (l)}<option value={l}>{app.t(`bot.${l}`)}</option>{/each}</select>
      </label>
      <p class="hint">{app.t(mode === 'live' ? 'search.botsHintLive' : 'search.botsHintSlow')}</p>
    {/if}
    <p class="hint">{app.t('search.hint')}</p>
    <button class="primary big" disabled={!counts.some((n) => n >= groupSize)} onclick={start}>{app.t('search.start')}</button>
  {:else}
    <p class="hint">{app.t('search.founderSearches', { name: party?.members[0]?.name ?? '' })}</p>
  {/if}

  <h3>{app.t('search.group')}</h3>
  {#if party}
    <ul class="seats">
      {#each party.members as m (m.userId)}
        <li><span>{m.name}{m.userId === party.founderId ? ` · ${app.t('search.founder')}` : ''}</span></li>
      {/each}
      {#each party.invited as id (id)}
        <li class="muted"><span>{app.liveFriends?.find((f) => f.accountId === id)?.displayName ?? id} · {app.t('follow.inviteSent')}</span></li>
      {/each}
    </ul>
    {#if founder && party.members.length + party.invited.length < 3}
      {#each inviteable as f (f.accountId)}
        <button class="link" onclick={() => app.liveSend({ t: 'partyInvite', userId: f.accountId })}>
          {app.t('search.inviteFriend', { name: f.displayName })}
        </button>
      {/each}
    {/if}
    <button class="link delete-play" onclick={() => app.liveSend({ t: 'partyLeave' })}>
      {founder ? app.t('search.partyEnd') : app.t('search.partyLeave')}
    </button>
  {:else}
    <p class="hint">{app.t('search.groupHint')}</p>
    <button class="secondary" onclick={() => app.liveSend({ t: 'partyCreate' })}>{app.t('search.partyCreate')}</button>
  {/if}
</section>
