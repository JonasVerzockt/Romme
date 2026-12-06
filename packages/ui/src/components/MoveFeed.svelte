<script lang="ts">
  import type { play } from '@romme/core';
  import type { AppState } from '../state.svelte';
  import { feedLine } from '../feedText';

  /** 4.3.0: the last moves at an online table, newest first, folded away by default. */
  let { app, feed, name }: { app: AppState; feed: readonly play.FeedEntry[]; name: (id: string) => string } = $props();
  const SHOWN = 12;
  const lines = $derived([...feed].reverse().slice(0, SHOWN).map((e) => feedLine(e, name, app.t, app.lang)));
</script>

<details class="move-feed">
  <summary>{app.t('feed.title')}</summary>
  {#if lines.length}
    <ul>
      {#each lines as l, i (i)}<li>{l}</li>{/each}
    </ul>
  {:else}
    <p class="hint">{app.t('feed.empty')}</p>
  {/if}
</details>

<style>
  .move-feed {
    margin: 0.5rem 0;
  }
  .move-feed summary {
    cursor: pointer;
    font-weight: 600;
  }
  .move-feed ul {
    list-style: disc;
    margin: 0.4rem 0 0;
    padding-left: 1.2rem;
    font-size: 0.92rem;
  }
  .move-feed li {
    padding: 0.2rem 0;
  }
  .move-feed li + li {
    border-top: 1px solid var(--border);
  }
  /* The newest move first, a little stronger. */
  .move-feed li:first-child {
    font-weight: 600;
  }
</style>
