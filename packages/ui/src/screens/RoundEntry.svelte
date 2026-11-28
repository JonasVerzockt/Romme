<script lang="ts">
  import {
    activePlayers,
    addResult,
    updateResult,
    validateResult,
    type CardCounts,
    type Player,
    type RoundResult,
  } from '@romme/core';
  import CardPicker from '../components/CardPicker.svelte';
  import TopBar from '../components/TopBar.svelte';
  import type { AppState } from '../state.svelte';

  let { app, id, roundIndex }: { app: AppState; id: string; roundIndex: number } = $props();

  type Row = { points: string; cards?: CardCounts; penalty: number };

  /** Snapshot of the game: this screen edits one round and then closes. */
  function snapshot() {
    const game = app.game(id)!;
    const existing = game.results[roundIndex];
    const players = activePlayers(game, roundIndex);
    const round = game.rounds[roundIndex];
    const rows: Record<string, Row> = {};
    for (const p of players) {
      const e = existing?.entries[p.id];
      rows[p.id] = {
        points: e && existing!.winnerId !== p.id ? String(e.points) : '',
        ...(e?.cards ? { cards: e.cards } : {}),
        penalty: e?.penalty ?? 0,
      };
    }
    return {
      game,
      existing,
      players,
      round,
      rows,
      roundIndex,
      editing: existing !== undefined,
      penaltyEnabled: game.options.falseChallengePenalty > 0,
      bonusPossible: game.options.instantHandBonus && !round?.isHand,
      title: app.t(existing ? 'round.editTitle' : 'round.title', {
        current: roundIndex + 1,
        contract: app.roundName(round),
      }),
    };
  }

  const {
    game,
    existing,
    players,
    rows: init,
    roundIndex: index,
    editing,
    penaltyEnabled,
    bonusPossible,
    title,
  } = snapshot();

  let winnerId = $state<string | null>(existing?.winnerId ?? null);
  let rows = $state(init);
  let instantHand = $state(existing?.instantHand ?? false);
  let picking = $state<Player | null>(null);
  let error = $state<string | null>(null);
  let needWinner = $state(false);

  function toggleWinner(pid: string) {
    winnerId = winnerId === pid ? null : pid;
    needWinner = false;
    if (error === app.t('round.chooseWinner')) error = null;
  }

  function setPoints(pid: string, value: string) {
    const row = rows[pid]!;
    row.points = value.replace(/[^\d]/g, '');
    delete row.cards; // typed by hand: tapped cards no longer apply
  }

  function togglePenalty(pid: string) {
    const row = rows[pid]!;
    row.penalty = row.penalty > 0 ? 0 : game.options.falseChallengePenalty;
  }

  async function save() {
    error = null;
    if (!winnerId) {
      needWinner = true;
      return (error = app.t('round.chooseWinner'));
    }
    const result: RoundResult = { winnerId, instantHand: bonusPossible && instantHand, entries: {} };
    for (const p of players) {
      const row = rows[p.id]!;
      const isWinner = p.id === winnerId;
      const points = isWinner ? 0 : row.points === '' ? NaN : Number(row.points);
      result.entries[p.id] = {
        points,
        ...(row.cards && !isWinner ? { cards: $state.snapshot(row.cards) } : {}),
        ...(row.penalty > 0 ? { penalty: row.penalty } : {}),
      };
    }
    const errs = validateResult(game, index, result);
    if (errs.includes('invalidPoints')) return (error = app.t('round.invalidPoints'));
    if (errs.includes('cardsMismatch')) return (error = app.t('round.cardsMismatch'));
    if (errs.length) return (error = errs.join(', '));
    const now = new Date().toISOString();
    const next = editing ? updateResult(game, index, result, now) : addResult(game, result, now);
    await app.save(next);
    app.back();
  }

</script>

<TopBar {app} {title} />

<main class="content">
  <p class="hint">{app.t('round.howto')}</p>
  <ul class="entries">
    {#each players as p (p.id)}
      {@const isWinner = winnerId === p.id}
      <li class="entry" class:won={isWinner}>
        <div class="entry-head">
          <strong>{p.name}</strong>
          <button
            class="out-toggle"
            class:selected={isWinner}
            class:attention={needWinner}
            aria-pressed={isWinner}
            onclick={() => toggleWinner(p.id)}
          >
            {app.t(isWinner ? 'round.wentOutSelected' : 'round.wentOut')}
          </button>
        </div>
        {#if isWinner}
          <p class="muted">{app.t('round.zero')}</p>
        {:else}
          <div class="row">
            <input
              class="points"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              aria-label="{p.name}: {app.t('round.points')}"
              placeholder={app.t('round.points')}
              value={rows[p.id]!.points}
              oninput={(e) => setPoints(p.id, e.currentTarget.value)}
            />
            <button class="secondary" onclick={() => (picking = p)}>{app.t('round.cards')}</button>
          </div>
        {/if}
        {#if penaltyEnabled}
          <label class="inline small">
            <input type="checkbox" checked={rows[p.id]!.penalty > 0} onchange={() => togglePenalty(p.id)} />
            {app.t('round.penalty')} (+{game.options.falseChallengePenalty})
          </label>
        {/if}
      </li>
    {/each}
  </ul>

  {#if bonusPossible}
    <label class="switch">
      <input type="checkbox" bind:checked={instantHand} />
      <span>{app.t('round.instantHand')}</span>
    </label>
  {/if}

  {#if error}<p class="banner error" role="alert">{error}</p>{/if}
  <div class="row end">
    <button class="secondary" onclick={() => app.back()}>{app.t('common.cancel')}</button>
    <button class="primary" onclick={save}>{app.t('common.save')}</button>
  </div>
</main>

{#if picking}
  {@const p = picking}
  <CardPicker
    {app}
    name={p.name}
    initial={rows[p.id]!.cards}
    oncancel={() => (picking = null)}
    onapply={(cards, sum) => {
      rows[p.id]!.points = String(sum);
      rows[p.id]!.cards = cards;
      picking = null;
    }}
  />
{/if}
