<script lang="ts">
  import { currentRoundIndex, isFinished, type ScoreGame } from '@romme/core';
  import { LANGUAGES, resolveLanguage, type Language, type LanguageChoice } from '@romme/i18n';
  import CompatBanner from '../components/CompatBanner.svelte';
  import Confirm from '../components/Confirm.svelte';
  import OwnerBadge from '../components/OwnerBadge.svelte';
  import PublicServerList from '../components/PublicServerList.svelte';
  import UpdateActions from '../components/UpdateActions.svelte';
  import { systemLanguages, type AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();
  let toDelete = $state<ScoreGame | null>(null);

  const langs = Object.entries(LANGUAGES) as [Language, (typeof LANGUAGES)[Language]][];

  function open(g: ScoreGame) {
    app.go(isFinished(g) ? { name: 'result', id: g.id } : { name: 'game', id: g.id });
  }

  function date(iso: string) {
    return new Date(iso).toLocaleString(app.lang, { dateStyle: 'medium', timeStyle: 'short' });
  }
</script>

<header class="hero">
  <h1>{app.t('app.title')}</h1>
  <p>{app.t('app.subtitle')}</p>
  <div class="support-accent" role="img" aria-label={app.t('support.accent')}><span class="rainbow"></span><span class="ukraine"></span></div>
</header>

<main class="content">
  <CompatBanner {app} />
  {#if app.update && !app.updateDismissed}
    {@const u = app.update}
    <section class="banner ok update-banner" role="status">
      <p>{app.t('update.available', { version: u.release.version })}</p>
      <UpdateActions {app} update={u} onLater={() => (app.updateDismissed = true)} />
    </section>
  {/if}

  <button class="primary big" onclick={() => app.go({ name: 'playSetup' })}>
    {app.t('home.play')}
  </button>
  <button class="primary big" onclick={() => app.go({ name: 'online' })}>
    {app.t('home.playOnline')}
  </button>
  <button class="secondary big" onclick={() => app.go({ name: 'setup' })}>
    {app.t('home.scoreKeeper')}
  </button>

  {#if app.plays.length}
    <section>
      <h2>{app.t('home.runningPlays')}</h2>
      <ul class="cards">
        {#each app.plays as g (g.id)}
          <li class="card">
            <button class="card-main" onclick={() => app.go({ name: 'play', id: g.id })}>
              <strong>{g.players.map((p) => p.name).join(', ')}</strong>
              <span class="muted">
                {date(g.updatedAt)} ·
                {#if g.options.practiceMode}{app.t('home.practice')} ·{/if}
                {g.finished
                  ? app.t('home.finished')
                  : app.t('home.round', { current: (g.round?.index ?? 0) + 1, total: g.rounds.length })}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section>
    <h2>{app.t('home.savedGames')}</h2>
    {#if app.games.length === 0}
      <p class="muted">{app.t('home.noGames')}</p>
    {:else}
      <ul class="cards">
        {#each app.games as g (g.id)}
          <li class="card">
            <button class="card-main" onclick={() => open(g)}>
              <strong>{g.players.map((p) => p.name).join(', ')}</strong>
              <span class="muted">
                {date(g.updatedAt)} ·
                {isFinished(g)
                  ? app.t('home.finished')
                  : app.t('home.round', {
                      current: currentRoundIndex(g) + 1,
                      total: g.rounds.length,
                    })}
              </span>
            </button>
            <button class="icon" aria-label={app.t('common.delete')} onclick={() => (toDelete = g)}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  {#if !app.account && !app.serverChosen && app.config.platform.kind !== 'web'}
    <PublicServerList {app} />
  {/if}

  <section>
    <h2>{app.t('home.account')}</h2>
    {#if app.account}
      <button class="card account-card" onclick={() => app.go({ name: 'account' })}>
        <span>
          {app.t('home.signedInAs', { name: app.account.displayName, id: app.account.accountId })}
          {#if app.account.role === 'owner'}<OwnerBadge {app} />{/if}
        </span>
      </button>
      <div class="row wrap">
        <button class="secondary" onclick={() => app.go({ name: 'stats' })}>{app.t('stats.title')}</button>
        <button class="secondary" onclick={() => app.go({ name: 'rankings' })}>{app.t('ranking.title')}</button>
        <button class="secondary" onclick={() => app.go({ name: 'friends' })}>{app.t('follow.title')}</button>
        <button class="secondary" onclick={() => app.go({ name: 'join' })}>{app.t('home.join')}</button>
      </div>
    {:else}
      <button class="secondary" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
      {#if app.plays.some((g) => g.players.some((p) => p.me))}
        <button class="secondary" onclick={() => app.go({ name: 'stats' })}>{app.t('stats.title')}</button>
      {/if}
    {/if}
  </section>

  <section class="row wrap">
    <button class="secondary" onclick={() => app.go({ name: 'rules' })}>{app.t('home.rules')}</button>
    <button class="secondary" onclick={() => app.go({ name: 'settings' })}>{app.t('home.settings')}</button>
    <button class="secondary" onclick={() => app.go({ name: 'about' })}>{app.t('home.about')}</button>
  </section>

  <section>
    <h2>{app.t('home.language')}</h2>
    <select
      class="lang-select"
      aria-label={app.t('home.language')}
      value={app.langChoice}
      onchange={(e) => app.setLanguage((e.currentTarget as HTMLSelectElement).value as LanguageChoice)}
    >
      <option value="auto">{app.t('home.languageAuto', { name: LANGUAGES[resolveLanguage('auto', systemLanguages())].name })}</option>
      {#each langs as [code, info] (code)}
        <option value={code}>{info.draft ? app.t('home.languageDraft', { name: info.name }) : info.name}</option>
      {/each}
    </select>
    {#if LANGUAGES[app.lang].draft}
      <p class="muted">{app.t('home.draftNote')}</p>
    {/if}
  </section>

  <p class="muted support-line">
    <button class="link" onclick={() => app.go({ name: 'about' })}
      ><span class="mini-flag ukraine" aria-hidden="true"></span> {app.t('support.ukraine')} ·
      <span class="mini-flag rainbow" aria-hidden="true"></span> {app.t('support.everyone')}</button
    >
  </p>
</main>

{#if toDelete}
  <Confirm
    {app}
    danger
    message={app.t('home.deleteConfirm')}
    confirmLabel={app.t('common.delete')}
    oncancel={() => (toDelete = null)}
    onconfirm={async () => {
      const id = toDelete!.id;
      toDelete = null;
      await app.remove(id);
    }}
  />
{/if}
