<script lang="ts">
  import { currentRoundIndex, isFinished, type ScoreGame } from '@romme/core';
  import { LANGUAGES, type Language } from '@romme/i18n';
  import Confirm from '../components/Confirm.svelte';
  import type { AppState } from '../state.svelte';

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
</header>

<main class="content">
  {#if app.update && !app.updateDismissed}
    {@const u = app.update}
    <section class="banner ok update-banner" role="status">
      <p>{app.t('update.available', { version: u.release.version })}</p>
      <div class="row wrap">
        <button class="primary" onclick={() => app.config.platform.openExternal(u.asset?.url ?? u.release.pageUrl)}>
          {app.t('update.download')}
        </button>
        <button class="secondary" onclick={() => app.config.platform.openExternal(u.release.pageUrl)}>
          {app.t('update.whatsNew')}
        </button>
        <button class="link" onclick={() => (app.updateDismissed = true)}>{app.t('update.later')}</button>
      </div>
    </section>
  {/if}

  <button class="primary big" onclick={() => app.go({ name: 'setup' })}>
    {app.t('home.newGame')}
  </button>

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

  <section>
    <h2>{app.t('home.account')}</h2>
    {#if app.account}
      <button class="card account-card" onclick={() => app.go({ name: 'account' })}>
        {app.t('home.signedInAs', { name: app.account.displayName, id: app.account.accountId })}
      </button>
    {:else}
      <button class="secondary" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
    {/if}
  </section>

  <section class="row wrap">
    <button class="secondary" onclick={() => app.go({ name: 'rules' })}>{app.t('home.rules')}</button>
    <button class="secondary" onclick={() => app.go({ name: 'settings' })}>{app.t('home.settings')}</button>
    <button class="secondary" onclick={() => app.go({ name: 'about' })}>{app.t('home.about')}</button>
  </section>

  <section>
    <h2>{app.t('home.language')}</h2>
    <div class="segmented" role="radiogroup" aria-label={app.t('home.language')}>
      {#each langs as [code, info] (code)}
        <button
          role="radio"
          aria-checked={app.lang === code}
          class:active={app.lang === code}
          onclick={() => app.setLanguage(code)}>{info.name}</button
        >
      {/each}
    </div>
  </section>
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
