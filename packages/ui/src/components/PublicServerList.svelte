<script lang="ts">
  import { onMount } from 'svelte';
  import { fetchPublicServers, verifyServer, type PublicServer } from '../publicServers';
  import type { AppState } from '../state.svelte';

  /** Start screen without a chosen server (3.6.0): the public list, loaded from GitHub. */
  let { app }: { app: AppState } = $props();
  let list = $state<PublicServer[] | null>(null);
  let verified = $state<Record<string, boolean>>({});

  onMount(() => {
    void fetchPublicServers().then((l) => {
      list = l;
      for (const s of l) void verifyServer(s).then((ok) => (verified = { ...verified, [s.url]: ok }));
    });
  });
</script>

{#if list && list.length}
  <section class="server-list">
    <h2>{app.t('home.publicServers')}</h2>
    <p class="hint">{app.t('home.publicServersHint')}</p>
    <ul class="plain">
      {#each list as s (s.url)}
        <li class="row wrap">
          <span>
            <strong>{s.name}</strong> · {new URL(s.url).host}{s.region ? ` · ${s.region}` : ''}{s.language ? ` · ${s.language}` : ''}
            {#if verified[s.url] === true}<span class="badge">{app.t('home.keyOk')}</span>{/if}
            {#if verified[s.url] === false}<span class="badge warn">{app.t('home.keyBad')}</span>{/if}
          </span>
          <button class="secondary" disabled={verified[s.url] !== true} onclick={() => app.setServerUrl(s.url)}>{app.t('settings.useServer')}</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
