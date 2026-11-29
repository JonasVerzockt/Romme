<script lang="ts">
  import { MAX_PLAYERS, MIN_PLAYERS, play, playerCountInfo } from '@romme/core';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app }: { app: AppState } = $props();

  /** Seats in clockwise order; the account holder is one of them. */
  type Seat = { kind: 'account' } | { kind: 'guest'; name: string };
  let seats = $state<Seat[]>([{ kind: 'account' }, { kind: 'guest', name: '' }]);
  let firstDealer = $state(0);
  let autoCheck = $state(false);
  let error = $state<string | null>(null);

  const info = $derived(playerCountInfo(seats.length));
  const guestNo = (i: number) => seats.slice(0, i + 1).filter((s) => s.kind === 'guest').length;

  function move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= seats.length) return;
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
    if (firstDealer === i) firstDealer = j;
    else if (firstDealer === j) firstDealer = i;
  }

  function remove(i: number) {
    if (seats.length <= MIN_PLAYERS || seats[i]!.kind === 'account') return;
    seats.splice(i, 1);
    if (firstDealer >= seats.length) firstDealer = seats.length - 1;
    else if (firstDealer > i) firstDealer--;
  }

  async function start() {
    error = null;
    const account = app.account;
    if (!account) return;
    const names = seats.map((s) => (s.kind === 'account' ? account.displayName : s.name.trim()));
    if (names.some((n) => n === '')) return (error = app.t('setup.errorNames'));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return (error = app.t('setup.errorDuplicate'));
    const now = new Date().toISOString();
    const game = play.newPlayGame(
      {
        id: app.newId(),
        now,
        players: seats.map((s, i) =>
          s.kind === 'account'
            ? { id: app.newId(), name: names[i]!, accountId: account.accountId }
            : { id: app.newId(), name: names[i]! },
        ),
        firstDealer,
        options: { autoValidation: autoCheck },
      },
      play.secureRandom,
    );
    await app.savePlay(game);
    app.replace({ name: 'play', id: game.id });
  }
</script>

<TopBar {app} title={app.t('playSetup.title')} />

<main class="content">
  {#if !app.account}
    <p class="banner warn">{app.t('playSetup.needAccount')}</p>
    <button class="primary" onclick={() => app.go({ name: 'auth' })}>{app.t('home.signIn')}</button>
  {:else}
    <section>
      <h2>{app.t('setup.players')}</h2>
      <ol class="players">
        {#each seats as seat, i (i)}
          <li>
            {#if seat.kind === 'account'}
              <span class="seat-account">{app.t('playSetup.you', { name: app.account.displayName })}</span>
            {:else}
              <input
                type="text"
                autocomplete="off"
                maxlength="16"
                aria-label={app.t('playSetup.guestName', { n: guestNo(i) })}
                placeholder={app.t('playSetup.guestName', { n: guestNo(i) })}
                bind:value={seat.name}
              />
            {/if}
            <label class="dealer" title={app.t('setup.firstDealer')}>
              <input type="radio" name="dealer" value={i} bind:group={firstDealer} />
              <span class="sr-only">{app.t('setup.firstDealer')}</span>
            </label>
            <button class="icon small" aria-label={app.t('setup.moveUp')} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
            <button class="icon small" aria-label={app.t('setup.moveDown')} disabled={i === seats.length - 1} onclick={() => move(i, 1)}>↓</button>
            <button
              class="icon small"
              aria-label={app.t('setup.removePlayer')}
              disabled={seats.length <= MIN_PLAYERS || seat.kind === 'account'}
              onclick={() => remove(i)}>✕</button
            >
          </li>
        {/each}
      </ol>
      <p class="hint">◉ = {app.t('setup.firstDealer')}</p>
      <button class="secondary" disabled={seats.length >= MAX_PLAYERS} onclick={() => seats.push({ kind: 'guest', name: '' })}>
        + {app.t('playSetup.addGuest')}
      </button>
      {#if !info.recommended}
        <p class="banner warn">{app.t('setup.warnNotRecommended', { n: seats.length, left: info.drawPileLeft })}</p>
      {/if}
    </section>

    <section>
      <h2>{app.t('setup.options')}</h2>
      <label class="switch">
        <input type="checkbox" bind:checked={autoCheck} />
        <span>{app.t('playSetup.autoCheck')}</span>
      </label>
    </section>

    {#if error}<p class="banner error" role="alert">{error}</p>{/if}
    <button class="primary big" onclick={start}>{app.t('playSetup.start')}</button>
  {/if}
</main>
