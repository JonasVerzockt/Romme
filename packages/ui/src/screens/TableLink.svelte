<script lang="ts">
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  /**
   * A table link of this server, opened in the browser without an account here (3.6.0):
   * players of a partner server open it in their own app instead ("Partie beitreten"),
   * which connects with a pass of their home server. Or they sign in here.
   */
  let { app, code, link }: { app: AppState; code: string; link: string } = $props();
  let copied = $state<boolean | null>(null);
  const host = $derived.by(() => {
    try {
      return new URL(link).host;
    } catch {
      return '';
    }
  });

  async function copy() {
    copied = await app.config.platform.copyText(link);
  }
</script>

<TopBar {app} title={app.t('tableLink.title')} />
<main class="content">
  <section class="ask">
    <p>{app.t('tableLink.intro', { server: host })}</p>
    <p class="join-code">{code}</p>
    <p class="hint">{app.t('tableLink.otherServer')}</p>
    <div class="row wrap">
      <button class="primary" onclick={copy}>{app.t('tableLink.copy')}</button>
      {#if copied === true}<span class="muted" role="status">{app.t('tableLink.copied')}</span>{/if}
      {#if copied === false}<span class="muted" role="status">{link}</span>{/if}
    </div>
  </section>
  <section>
    <h2>{app.t('tableLink.here')}</h2>
    <p class="hint">{app.t('tableLink.hereHint')}</p>
    <button class="secondary" onclick={() => app.go({ name: 'auth', mode: 'login' })}>{app.t('tableLink.signIn')}</button>
  </section>
</main>
