<script lang="ts">
  import type { AppState } from './state.svelte';
  import Home from './screens/Home.svelte';
  import Setup from './screens/Setup.svelte';
  import Game from './screens/Game.svelte';
  import RoundEntry from './screens/RoundEntry.svelte';
  import Result from './screens/Result.svelte';
  import Rules from './screens/Rules.svelte';
  import About from './screens/About.svelte';
  import Notices from './screens/Notices.svelte';
  import Settings from './screens/Settings.svelte';
  import Auth from './screens/Auth.svelte';
  import Account from './screens/Account.svelte';
  import Credentials from './screens/Credentials.svelte';
  import PlaySetup from './screens/PlaySetup.svelte';
  import Play from './screens/Play.svelte';
  import Stats from './screens/Stats.svelte';
  import Join from './screens/Join.svelte';
  import Online from './screens/Online.svelte';
  import Rankings from './screens/Rankings.svelte';
  import Friends from './screens/Friends.svelte';
  import OnlineTable from './screens/OnlineTable.svelte';
  import TableLink from './screens/TableLink.svelte';

  let { app }: { app: AppState } = $props();
  const screen = $derived(app.screen);
</script>

<div class="app">
  {#if !app.config.persistent}
    <p class="banner warn">{app.t('common.noStorage')}</p>
  {/if}
  {#if app.webUpdateReady}
    <p class="banner ok" role="status">
      {app.t('web.updated')}
      <button class="link" onclick={() => location.reload()}>{app.t('web.reload')}</button>
    </p>
  {/if}
  {#if app.claimOffer > 0 && app.account}
    <div class="banner ok row wrap" role="status">
      <span>{app.claimOffer === 1 ? app.t('claim.askOne') : app.t('claim.ask', { n: app.claimOffer })}</span>
      <button class="primary" onclick={() => void app.claimLocalGames(true)}>{app.t('claim.yes')}</button>
      <button class="link" onclick={() => void app.claimLocalGames(false)}>{app.t('claim.no')}</button>
    </div>
  {/if}
  {#if app.notice}
    <p class="banner ok" role="status">
      {app.notice}
      <button class="link" onclick={() => (app.notice = null)}>{app.t('common.close')}</button>
    </p>
  {/if}
  {#if app.error}
    <p class="banner error" role="alert">
      {app.error}
      <button class="link" onclick={() => (app.error = null)}>{app.t('common.close')}</button>
    </p>
  {/if}

  {#key screen}
    {#if screen.name === 'home'}
      <Home {app} />
    {:else if screen.name === 'setup'}
      <Setup {app} />
    {:else if screen.name === 'game'}
      <Game {app} id={screen.id} />
    {:else if screen.name === 'round'}
      <RoundEntry {app} id={screen.id} roundIndex={screen.roundIndex} />
    {:else if screen.name === 'result'}
      <Result {app} id={screen.id} />
    {:else if screen.name === 'rules'}
      <Rules {app} />
    {:else if screen.name === 'about'}
      <About {app} />
    {:else if screen.name === 'notices'}
      <Notices {app} />
    {:else if screen.name === 'settings'}
      <Settings {app} />
    {:else if screen.name === 'auth'}
      <Auth {app} mode={screen.mode} />
    {:else if screen.name === 'account'}
      <Account {app} />
    {:else if screen.name === 'credentials'}
      <Credentials {app} accountId={screen.accountId} recoveryCode={screen.recoveryCode} isNew={screen.isNew} />
    {:else if screen.name === 'playSetup'}
      <PlaySetup {app} />
    {:else if screen.name === 'play'}
      <Play {app} id={screen.id} />
    {:else if screen.name === 'stats'}
      <Stats {app} />
    {:else if screen.name === 'join'}
      <Join {app} code={screen.code} />
    {:else if screen.name === 'friends'}
      <Friends {app} />
    {:else if screen.name === 'rankings'}
      <Rankings {app} />
    {:else if screen.name === 'online'}
      <Online {app} code={screen.code} />
    {:else if screen.name === 'onlineTable'}
      <OnlineTable {app} id={screen.id} />
    {:else if screen.name === 'tableLink'}
      <TableLink {app} code={screen.code} link={screen.link} />
    {/if}
  {/key}
</div>
