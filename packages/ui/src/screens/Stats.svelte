<script lang="ts">
  import { play } from '@romme/core';
  import type { MessageKey } from '@romme/i18n';
  import { onMount } from 'svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  type Stats = play.PlayerStats;
  let period = $state<'all' | 'year' | '3months'>('all');
  let ruleSet = $state('all');
  let opponents = $state<play.Opponents>('all');
  let data = $state<{ stats: Stats; badges: play.Badge[]; ruleSets: string[]; names: Record<string, string> } | null>(null);
  let error = $state<string | null>(null);
  let loading = $state(false);
  let games = $state<{ gameId: string; finishedAt: string; uploadedBy: string | null }[]>([]);
  const pending = $derived(
    app.plays.filter((g) => g.finished && !g.uploadedAt && !g.options.practiceMode && g.players.some((p) => p.accountId === app.account?.accountId)).length,
  );

  /** Without an account (3.8.0): statistics from the games played on this device. */
  function loadLocal() {
    const sums = play.localSummaries(app.plays);
    data = {
      stats: play.computeStats(sums, play.LOCAL_ME, { period, ruleSet, opponents }),
      badges: play.computeBadges(sums, play.LOCAL_ME),
      ruleSets: [...new Set(sums.map((x) => x.ruleSet))].sort(),
      names: {},
    };
    games = [];
  }

  async function load() {
    if (!app.account) return loadLocal();
    loading = true;
    error = null;
    try {
      await app.uploadFinishedGames();
      const client = app.client(app.account.serverUrl);
      const res = await client.stats(period, ruleSet, opponents);
      data = res as unknown as typeof data;
      games = await client.myGames();
    } catch (e) {
      error = app.errorText(e);
    } finally {
      loading = false;
    }
  }
  onMount(load);

  const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)} %`);
  const num = (x: number | null, d = 1) => (x === null ? '–' : x.toLocaleString(app.lang, { maximumFractionDigits: d }));
  const date = (iso: string) => new Date(iso).toLocaleDateString(app.lang, { dateStyle: 'medium' });
  const contract = (c: string | null) =>
    c === null ? '–' : c === 'custom' ? app.t('stats.customRound') : app.t(`contract.${c}` as MessageKey);
  async function notMine(gameId: string) {
    if (!app.account) return;
    try {
      await app.client(app.account.serverUrl).removeMyGame(gameId);
      await load();
    } catch (e) {
      error = app.errorText(e);
    }
  }
  const ruleSetLabel = (k: string) => (k === 'all' ? app.t('stats.allRules') : k === 'standard' ? app.t('stats.standardRules') : k);
</script>

<TopBar {app} title={app.t('stats.title')} />

<main class="content stats">
  {#if !app.account}
    <p class="hint">{app.t('stats.localOnly')}</p>
  {/if}
    <div class="row wrap filters">
      <label class="inline">
        {app.t('stats.period')}
        <select bind:value={period} onchange={load}>
          <option value="all">{app.t('stats.periodAll')}</option>
          <option value="year">{app.t('stats.periodYear')}</option>
          <option value="3months">{app.t('stats.period3m')}</option>
        </select>
      </label>
      <label class="inline">
        {app.t('stats.rules')}
        <select bind:value={ruleSet} onchange={load}>
          <option value="all">{ruleSetLabel('all')}</option>
          {#each data?.ruleSets ?? [] as k (k)}
            <option value={k}>{ruleSetLabel(k)}</option>
          {/each}
        </select>
      </label>
      <label class="inline">
        {app.t('stats.vs')}
        <select bind:value={opponents} onchange={load}>
          <option value="all">{app.t('stats.oppAll')}</option>
          <option value="humans">{app.t('stats.oppHumans')}</option>
          <option value="bots">{app.t('stats.oppBots')}</option>
        </select>
      </label>
    </div>
    {#if pending > 0 && app.account}
      <p class="hint">{app.t('stats.pending', { n: pending })}</p>
    {/if}
    {#if error}<p class="banner error">{error}</p>{/if}
    {#if loading && !data}<p class="muted">…</p>{/if}

    {#if data}
      {@const s = data.stats}
      {#if s.games === 0}
        <p class="muted">{app.t('stats.none')}</p>
      {:else}
        <section>
          <h2>{app.t('stats.overview')}</h2>
          <dl class="figures">
            <dt>{app.t('stats.games')}</dt><dd>{s.games}</dd>
            <dt>{app.t('stats.wins')}</dt><dd>{s.wins} ({pct(s.winRate)})</dd>
            <dt>{app.t('stats.avgPlace')}</dt><dd>{num(s.avgPlace)}</dd>
            <dt>{app.t('stats.avgPoints')}</dt><dd>{num(s.avgPoints, 0)}</dd>
            <dt>{app.t('stats.best')}</dt><dd>{s.best ? `${s.best.total} (${date(s.best.finishedAt)})` : '–'}</dd>
            <dt>{app.t('stats.worst')}</dt><dd>{s.worst ? `${s.worst.total} (${date(s.worst.finishedAt)})` : '–'}</dd>
            <dt>{app.t('stats.streak')}</dt><dd>{app.t('stats.streakValue', { current: s.currentStreak, longest: s.longestStreak })}</dd>
          </dl>
        </section>

        <section>
          <h2>{app.t('stats.rounds')}</h2>
          <div class="table-scroll">
          <table class="scores">
            <thead>
              <tr><th></th><th class="num">{app.t('stats.played')}</th><th class="num">{app.t('stats.wentOut')}</th><th class="num">{app.t('stats.avgRoundPoints')}</th></tr>
            </thead>
            <tbody>
              {#each s.perRound as r (r.contract)}
                <tr><td>{contract(r.contract)}</td><td class="num">{r.played}</td><td class="num">{r.wentOut}</td><td class="num">{num(r.avgPoints, 0)}</td></tr>
              {/each}
            </tbody>
          </table>
          </div>
          <p>{app.t('stats.strongest', { round: contract(s.strongestRound) })} · {app.t('stats.weakest', { round: contract(s.weakestRound) })}</p>
        </section>

        <section>
          <h2>{app.t('stats.events')}</h2>
          <dl class="figures">
            <dt>{app.t('stats.instantHands')}</dt><dd>{s.instantHands}</dd>
            <dt>{app.t('stats.zeroRounds')}</dt><dd>{s.zeroRounds}</dd>
            <dt>{app.t('stats.falseChallenges')}</dt><dd>{s.falseChallenges}</dd>
            <dt>{app.t('stats.gamesLeft')}</dt><dd>{s.gamesLeft}</dd>
          </dl>
        </section>

        <section>
          <h2>{app.t('stats.more')}</h2>
          <dl class="figures">
            <dt>{app.t('stats.duration')}</dt><dd>{s.avgGameMinutes === null ? '–' : app.t('stats.minutes', { n: num(s.avgGameMinutes, 0) })}</dd>
            <dt>{app.t('stats.turnsToGoOut')}</dt><dd>{num(s.avgTurnsToGoOut)}</dd>
            <dt>{app.t('stats.discardShare')}</dt><dd>{pct(s.discardDrawShare)}</dd>
            <dt>{app.t('stats.jokers')}</dt><dd>{app.t('stats.jokersValue', { laid: s.jokersLaid, swapped: s.jokersSwapped, discarded: s.jokersDiscarded })}</dd>
            <dt>{app.t('stats.melds')}</dt><dd>{app.t('stats.meldsValue', { runs: s.runsLaid, sets: s.setsLaid, longest: s.longestRun })}</dd>
            <dt>{app.t('stats.leftovers')}</dt><dd>{s.commonLeftovers.map((l) => `${l.card} (${l.count})`).join(', ') || '–'}</dd>
          </dl>
        </section>

        <section>
          <h2>{app.t('stats.opponents')}</h2>
          {#if s.opponents.length === 0}
            <p class="hint">{app.t('stats.opponentsLater')}</p>
          {:else}
            <table class="scores">
              <thead><tr><th></th><th class="num">{app.t('stats.games')}</th><th class="num">{app.t('stats.ahead')}</th><th class="num">{app.t('stats.behind')}</th></tr></thead>
              <tbody>
                {#each s.opponents as o (o.accountId)}
                  <tr><td>{data.names[o.accountId] ?? app.t('stats.deletedAccount')}</td><td class="num">{o.games}</td><td class="num">{o.ahead}</td><td class="num">{o.behind}</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </section>

        {#if s.botLevels?.length}
          <section>
            <h2>{app.t('stats.botLevels')}</h2>
            <table class="scores">
              <thead><tr><th>{app.t('stats.botLevel')}</th><th class="num">{app.t('stats.games')}</th><th class="num">{app.t('stats.aheadOfBots')}</th><th class="num">{app.t('stats.avgPlace')}</th></tr></thead>
              <tbody>
                {#each s.botLevels as b (b.level)}
                  <tr><td>{app.t(`bot.${b.level}`)}</td><td class="num">{b.games}</td><td class="num">{b.ahead}</td><td class="num">{num(b.avgPlace)}</td></tr>
                {/each}
              </tbody>
            </table>
            <p class="hint">{app.t('stats.aheadOfBotsHint')}</p>
          </section>
        {/if}

        <section>
          <h2>{app.t('stats.history')}</h2>
          <ul class="months">
            {#each s.gamesPerMonth as m (m.month)}
              <li>
                <span>{m.month}</span>
                <span class="bar" style={`width:${Math.max(4, (m.games / Math.max(...s.gamesPerMonth.map((x) => x.games))) * 100)}%`}></span>
                <span class="num">{m.games}</span>
              </li>
            {/each}
          </ul>
          <p class="hint">{app.t('stats.ratingLater')}</p>
        </section>
      {/if}

      {#if games.some((g) => g.uploadedBy !== null)}
        <section>
          <h2>{app.t('stats.gamesList')}</h2>
          <ul class="cards">
            {#each games.filter((g) => g.uploadedBy !== null) as g (g.gameId)}
              <li class="card">
                <span class="card-main">
                  <strong>{date(g.finishedAt)}</strong>
                  <span class="muted">{app.t('stats.uploadedBy', { name: g.uploadedBy ?? app.t('stats.deletedAccount') })}</span>
                </span>
                <button class="link" onclick={() => notMine(g.gameId)}>{app.t('stats.notMine')}</button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section>
        <h2>{app.t('stats.badges')}</h2>
        <ul class="badges">
          {#each data.badges as b (b.id)}
            <li class:earned={b.reached > 0} class:later={b.later}>
              <strong>{b.reached > 0 ? '🏅' : '○'} {app.badgeLabel(b.id, b.reached, b.tiers)}</strong>
              <span class="hint">{app.t(`badgeDesc.${b.id}` as MessageKey)}</span>
              {#if b.later}
                <span class="hint">{app.t('stats.phase3')}</span>
              {:else if b.reached < b.tiers.length}
                <span class="hint">{app.t('stats.progress', { value: b.value, next: b.tiers[b.reached] ?? 0 })}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
</main>
