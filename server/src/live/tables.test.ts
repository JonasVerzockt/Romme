// SPDX-License-Identifier: AGPL-3.0-only
import { play } from '@romme/core';
import { describe, expect, it } from 'vitest';
import { LiveFailure, ROUND_PAUSE_MS, ROUND_REVIEW_MS, TableManager, type Table } from './tables';

function setup() {
  const changed: string[] = [];
  const finished: Table[] = [];
  const quick: [string, string][] = [];
  const m = new TableManager(
    {
      changed: (t) => changed.push(t.id),
      finished: (t) => finished.push(t),
      quick: (_t, from, key) => quick.push([from, key]),
    },
    play.seededRandom(7),
  );
  return { m, changed, finished, quick };
}

const T0 = 1_000_000;

function started(players = ['anna', 'ben', 'cem']) {
  const s = setup();
  const t = s.m.create(players[0]!, 'Anna', T0, {}, 60);
  for (const p of players.slice(1)) s.m.join(t.code, p, p.toUpperCase());
  for (const p of players) s.m.connection(t.id, p, true, T0);
  for (const p of players.slice(1)) s.m.ready(t.id, p, true, T0);
  s.m.start(t.id, players[0]!, T0);
  return { ...s, t };
}

const current = (t: Table) => t.game!.players[t.game!.round!.current]!.id;

describe('online tables (3.1)', () => {
  it('creates a private table with a code, seats up to 6, only the host starts', () => {
    const { m } = setup();
    const t = m.create('anna', 'Anna', T0, { robberRummy: true, autoValidation: false, practiceMode: true });
    expect(t.code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    expect(t.options).toMatchObject({ robberRummy: true, autoValidation: true, practiceMode: true, turnTimerSeconds: 60 });
    // Practice hints only at private tables.
    expect(m.create('zoe', 'Zoe', T0, { practiceMode: true }, undefined, { public: true }).options.practiceMode).toBe(false);
    expect(() => m.start(t.id, 'anna', T0)).toThrow('too_few_players');
    m.join(t.code.toLowerCase(), 'ben', 'Ben');
    expect(() => m.start(t.id, 'ben', T0)).toThrow('not_host');
    for (const p of ['c', 'd', 'e', 'f']) m.join(t.code, p, p);
    expect(() => m.join(t.code, 'g', 'g')).toThrow('table_full');
    expect(() => m.join('ZZZZZZ', 'g', 'g')).toThrow('not_found');
    expect(() => m.start(t.id, 'anna', T0)).toThrow('not_ready');
    for (const p of ['ben', 'c', 'd', 'e', 'f']) m.ready(t.id, p, true, T0);
    m.start(t.id, 'anna', T0);
    expect(t.status).toBe('playing');
    expect(() => m.join(t.code, 'g', 'g')).toThrow('already_started');
  });

  it('shows every player only their own cards', () => {
    const { m, t } = started();
    const anna = m.view(t, 'anna');
    const ben = m.view(t, 'ben');
    expect(anna.game!.hand).toEqual(t.game!.round!.hands.anna);
    expect(ben.game!.hand).toEqual(t.game!.round!.hands.ben);
    expect(JSON.stringify(anna)).not.toContain(JSON.stringify(t.game!.round!.hands.ben));
    expect(anna.game!.handSizes).toEqual({ anna: anna.game!.hand.length, ben: 12, cem: 12, ...{ [current(t)]: 13 } });
    expect(JSON.stringify(anna)).not.toContain('drawPile"');
  });

  it('shows everyone who drew from where; a card from the draw pile stays secret (4.3.0)', () => {
    const { m, t } = started();
    const p = current(t);
    const hand = t.game!.round!.hands[p]!;
    m.turn(t.id, p, { actions: [], discard: hand[0]! }, T0);
    const next = current(t);
    m.draw(t.id, next, 'discard', T0 + 1000);
    const other = ['anna', 'ben', 'cem'].find((u) => u !== next)!;
    const feed = m.view(t, other).game!.feed!;
    expect(feed.at(-2)).toMatchObject({ t: 'turn', player: p, discard: hand[0], melds: [], wentOut: false });
    expect(feed.at(-1)).toEqual({ t: 'draw', player: next, from: 'discard', card: hand[0] });
    const card = t.game!.round!.hands[next]!.at(-1)!;
    m.turn(t.id, next, { actions: [], discard: t.game!.round!.hands[next]!.find((c) => c !== card)! }, T0 + 2000);
    const third = current(t);
    m.draw(t.id, third, 'pile', T0 + 3000);
    const drawn = t.game!.round!.hands[third]!.at(-1)!;
    const seen = m.view(t, next).game!;
    expect(seen.feed!.at(-1)).toEqual({ t: 'draw', player: third, from: 'pile' });
    expect(JSON.stringify(seen.feed)).not.toContain(`"card":${drawn}`);
  });

  it('checks every move on the server (wrong moves are refused)', () => {
    const { m, t } = started();
    const p = current(t);
    const hand = t.game!.round!.hands[p]!;
    // Coming out in the first lap is not allowed.
    const err = (() => {
      try {
        m.turn(t.id, p, { actions: [{ type: 'meld', meld: { kind: 'run', cards: hand.slice(0, 3) } }], discard: hand[5]! }, T0);
      } catch (e) {
        return e as LiveFailure;
      }
    })();
    expect(err).toBeInstanceOf(LiveFailure);
    expect(['rule_violation', 'invalid_move']).toContain(err!.code);
    const other = t.seats.map((s) => s.userId).find((id) => id !== p)!;
    expect(() => m.turn(t.id, other, { actions: [], discard: 0 }, T0)).toThrow('not_your_turn');
    m.turn(t.id, p, { actions: [], discard: hand[0]! }, T0 + 1000);
    const next = current(t);
    expect(next).not.toBe(p);
    m.draw(t.id, next, 'pile', T0 + 2000);
    expect(() => m.draw(t.id, next, 'pile', T0 + 2000)).toThrow('wrong_phase');
  });

  it('the timer plays a turn; 3 missed turns in a row mean the player has left', () => {
    const { m, t } = started();
    const p = current(t);
    let now = T0;
    // p misses its first turn.
    now += 61_000;
    m.tick(now);
    expect(current(t)).not.toBe(p);
    expect(t.seats.find((s) => s.userId === p)!.missed).toBe(1);
    // Everyone else plays; p keeps missing.
    for (let i = 0; i < 10 && t.game!.players.find((x) => x.id === p)!.leftInRound === undefined; i++) {
      const c = current(t);
      if (c === p) {
        now += 61_000;
        m.tick(now);
      } else {
        m.draw(t.id, c, 'pile', now);
        const h = t.game!.round!.hands[c]!;
        m.turn(t.id, c, { actions: [], discard: h.at(-1)! }, now);
      }
    }
    expect(t.game!.players.find((x) => x.id === p)!.leftInRound).toBe(0);
    expect(t.seats.find((s) => s.userId === p)!.missed).toBe(3);
  });

  it('away for 5 minutes means the player has left; the game ends when one is left', () => {
    const { m, t, finished } = started(['anna', 'ben']);
    m.connection(t.id, 'ben', false, T0 + 1000);
    m.tick(T0 + 4 * 60_000);
    expect(t.status).toBe('playing');
    m.tick(T0 + 1000 + 5 * 60_000);
    expect(t.status).toBe('finished');
    expect(finished).toHaveLength(1);
    expect(play.playStandings(t.game!).find((s) => s.playerId === 'ben')!.total).toBeGreaterThanOrEqual(500);
  });

  it('after a round the next one is dealt by itself (no challenges online)', () => {
    const { m, t } = started(['anna', 'ben']);
    // Make the current player go out: put a ready hand in place.
    const p = current(t);
    const run = [29, 30, 31];
    const r = t.game!.round!;
    const others = Object.keys(r.hands).filter((id) => id !== p);
    for (const id of others) r.hands[id] = r.hands[id]!.filter((c) => !run.includes(c) && c !== 0);
    r.hands[p] = [...run, 0];
    r.turns = Object.fromEntries(Object.keys(r.hands).map((id) => [id, 1]));
    r.phase = 'play';
    m.turn(t.id, p, { actions: [{ type: 'meld', meld: { kind: 'run', cards: run } }], discard: 0 }, T0);
    expect(t.game!.round!.phase).toBe('over');
    expect(m.view(t, 'anna').game!.lastRound!.winnerId).toBe(p);
    // 4.0.3: the table stays visible for checking first, then the result.
    expect(m.view(t, 'anna').reviewUntil).toBe(new Date(T0 + ROUND_REVIEW_MS).toISOString());
    expect(m.view(t, 'anna').game!.melds).toHaveLength(1);
    m.tick(T0 + ROUND_PAUSE_MS - 1);
    expect(t.game!.round!.index).toBe(0);
    m.tick(T0 + ROUND_PAUSE_MS);
    expect(t.game!.round!.index).toBe(1);
    expect(m.view(t, 'anna').reviewUntil).toBeNull();
  });

  it('a meld laid this turn can be changed in the same turn: preview ids match the server (4.0.4)', () => {
    const { m, t } = started(['anna', 'ben']);
    const p = current(t);
    const run = [29, 30, 31];
    const r = t.game!.round!;
    for (const id of Object.keys(r.hands)) if (id !== p) r.hands[id] = r.hands[id]!.filter((c) => ![...run, 32, 0, 5].includes(c));
    r.hands[p] = [...run, 32, 5, 0];
    r.turns = Object.fromEntries(Object.keys(r.hands).map((id) => [id, 1]));
    r.phase = 'play';
    // The client builds its preview from what the server sends, as OnlineTable does.
    const view = m.view(t, p).game!;
    const preview: play.PlayGame = { ...t.game!, round: { ...r, melds: view.melds, nextMeldNo: view.nextMeldNo! } };
    const meld: play.TurnAction = { type: 'meld', meld: { kind: 'run', cards: run } };
    const laid = play.previewActions(preview, p, [meld]).melds.at(-1)!;
    const actions: play.TurnAction[] = [meld, { type: 'layoff', layoff: { meldId: laid.id, cards: [32] } }];
    expect(play.previewActions(preview, p, actions).violations).toEqual([]);
    m.turn(t.id, p, { actions, discard: 5 }, T0);
    expect(t.game!.round!.melds.find((x) => x.id === laid.id)!.cards).toHaveLength(4);
  });

  it('quick messages: only known keys, at most 1 every 3 s and 10 per minute', () => {
    const { m, t, quick } = started(['anna', 'ben']);
    m.quick(t.id, 'anna', 'goodLuck', T0);
    expect(() => m.quick(t.id, 'anna', 'hello', T0 + 1000)).toThrow('rate_limited');
    m.quick(t.id, 'anna', '👍', T0 + 3000);
    expect(() => m.quick(t.id, 'anna', '<script>', T0 + 9000)).toThrow('unknown_message');
    for (let i = 2; i < 10; i++) m.quick(t.id, 'anna', 'hello', T0 + 3000 * (i + 1));
    expect(() => m.quick(t.id, 'anna', 'hello', T0 + 3000 * 11)).toThrow('rate_limited');
    expect(() => m.quick(t.id, 'zoe', 'hello', T0 + 50_000)).toThrow('not_seated');
    expect(quick[0]).toEqual(['anna', 'goodLuck']);
  });

  it('public lobby (3.3): listed while waiting, ready, auto start, kick, limits', () => {
    const lobby: number[] = [];
    const closed: [string[], string][] = [];
    const m = new TableManager(
      {
        changed: () => {},
        finished: () => {},
        quick: () => {},
        closed: (_t, ids, reason) => closed.push([ids, reason]),
        lobbyChanged: () => lobby.push(1),
      },
      play.seededRandom(3),
    );
    const t = m.create('anna', 'Anna', T0, {}, 60, { public: true, autoStart: 3 });
    expect(m.publicTables()).toEqual([t]);
    expect(lobby.length).toBe(1);
    // One own public table at a time.
    expect(() => m.create('anna', 'Anna', T0, {}, 60, { public: true })).toThrow('limit_public');
    m.sit(t.id, 'ben', 'Ben', T0);
    m.sit(t.id, 'cem', 'Cem', T0);
    expect(t.status).toBe('waiting');
    // Kick before the start: cannot come back.
    m.kick(t.id, 'anna', 'cem', T0);
    expect(closed).toEqual([[['cem'], 'kicked']]);
    expect(() => m.sit(t.id, 'cem', 'Cem', T0)).toThrow('kicked');
    expect(() => m.kick(t.id, 'ben', 'anna', T0)).toThrow('not_host');
    m.sit(t.id, 'dora', 'Dora', T0);
    // Auto start at 3 once everyone is ready.
    m.ready(t.id, 'anna', true, T0);
    m.ready(t.id, 'ben', true, T0);
    expect(t.status).toBe('waiting');
    m.ready(t.id, 'dora', true, T0);
    expect(t.status).toBe('playing');
    expect(m.publicTables()).toEqual([]);
    // Seats at 3 tables at most.
    m.create('ben', 'Ben', T0);
    m.create('ben', 'Ben', T0);
    expect(() => m.create('ben', 'Ben', T0)).toThrow('limit_tables');
    // Private tables are not in the lobby and cannot be taken from there.
    const p = m.create('eva', 'Eva', T0);
    expect(() => m.sit(p.id, 'fritz', 'Fritz', T0)).toThrow('not_found');
    m.settings(p.id, 'eva', { public: true }, T0);
    m.sit(p.id, 'fritz', 'Fritz', T0);
  });

  it('waiting rooms expire after 30 minutes; an away host hands over after 2 minutes', () => {
    const closed: [string[], string][] = [];
    const m = new TableManager({ changed: () => {}, finished: () => {}, quick: () => {}, closed: (_t, ids, r) => closed.push([ids, r]) });
    const t = m.create('anna', 'Anna', T0, {}, 60, { public: true });
    m.sit(t.id, 'ben', 'Ben', T0);
    m.connection(t.id, 'anna', true, T0);
    m.connection(t.id, 'ben', true, T0);
    m.connection(t.id, 'anna', false, T0 + 1000);
    m.tick(T0 + 1000 + 119_000);
    expect(t.hostId).toBe('anna');
    m.tick(T0 + 1000 + 120_000);
    expect(t.hostId).toBe('ben');
    m.tick(T0 + 30 * 60_000);
    expect(m.get(t.id)).toBeUndefined();
    expect(closed).toEqual([[['anna', 'ben'], 'expired']]);
  });

  it('leisurely tables (3.4): hours per turn, night rest, 1-hour warning, no away rule', () => {
    const warned: string[] = [];
    const turns: string[] = [];
    const m = new TableManager({
      changed: () => {},
      finished: () => {},
      quick: () => {},
      warn: (_t, u) => warned.push(u),
      turnStarted: (_t, u) => turns.push(u),
      timeZoneOf: () => 'Europe/Berlin',
    });
    // Monday 30 Nov 2026, 20:30 in Berlin (19:30 UTC); 8 hours per turn.
    const start = Date.parse('2026-11-30T19:30:00Z');
    const t = m.create('anna', 'Anna', start, {}, 60, { mode: 'slow', turnHours: 8 });
    m.join(t.code, 'ben', 'Ben');
    m.ready(t.id, 'ben', true, start);
    m.start(t.id, 'anna', start);
    const p = current(t);
    expect(turns).toEqual([p]);
    // 1.5 h tonight (20:30–22:00), night rest, 6.5 h from 08:00 → 14:30 Berlin = 13:30 UTC.
    expect(t.deadline).toBe(Date.parse('2026-12-01T13:30:00Z'));
    // Nobody connected for hours: still seated (no 5-minute rule).
    m.tick(start + 3 * 3_600_000);
    expect(t.game!.players.every((x) => x.leftInRound === undefined)).toBe(true);
    m.tick(Date.parse('2026-12-01T12:30:00Z'));
    expect(warned).toEqual([p]);
    m.tick(Date.parse('2026-12-01T13:30:00Z'));
    expect(current(t)).not.toBe(p);
    expect(turns).toHaveLength(2);
    // Limits per mode: 10 slow tables besides 3 live ones.
    for (let i = 0; i < 9; i++) m.create('anna', 'Anna', start, {}, 60, { mode: 'slow' });
    expect(() => m.create('anna', 'Anna', start, {}, 60, { mode: 'slow' })).toThrow('limit_tables');
    m.create('anna', 'Anna', start);
  });

  it('tables survive a restart (snapshot and restore); invited friends may sit at a private table', () => {
    const a = new TableManager({ changed: () => {}, finished: () => {}, quick: () => {} }, play.seededRandom(5));
    const t = a.create('anna', 'Anna', T0, { robberRummy: true }, 45);
    a.invite(t.id, 'anna', 'cem');
    expect(() => a.sit(t.id, 'dora', 'Dora', T0)).toThrow('not_found');
    a.sit(t.id, 'cem', 'Cem', T0);
    a.ready(t.id, 'cem', true, T0);
    a.start(t.id, 'anna', T0);
    const snap = JSON.parse(JSON.stringify(a.snapshot(t)));
    const b = new TableManager({ changed: () => {}, finished: () => {}, quick: () => {} }, play.seededRandom(5));
    const r = b.restore(snap, T0 + 1000);
    expect(b.join(t.code, 'cem', 'Cem')).toBe(r);
    expect(r.game!.round!.hands).toEqual(t.game!.round!.hands);
    expect(r.options.robberRummy).toBe(true);
    expect(r.seats.every((s) => s.connections === 0 && s.awaySince === T0 + 1000)).toBe(true);
    // Play on after the restart.
    const p = current(r);
    b.turn(r.id, p, { actions: [], discard: r.game!.round!.hands[p]![0]! }, T0 + 2000);
    expect(current(r)).not.toBe(p);
    expect(b.create('x', 'X', T0).id).not.toBe(r.id);
  });
});

describe('leave mark in the table view (3.7.1)', () => {
  it('shows the mark only for marked players', () => {
    const m = new TableManager({ changed: () => {}, finished: () => {}, quick: () => {}, leaver: (u) => u === 'ben' }, play.seededRandom(3));
    const t = m.create('anna', 'Anna', T0, {}, 60);
    m.join(t.code, 'ben', 'Ben');
    const seats = m.view(t, 'anna').seats;
    expect(seats.find((s) => s.userId === 'ben')?.leaver).toBe(true);
    expect('leaver' in seats.find((s) => s.userId === 'anna')!).toBe(false);
  });
});

describe('computer opponents at online tables (3.9.0)', () => {
  it('the host adds bots; the server plays their turns until the game ends', () => {
    const { m, finished } = setup();
    const t = m.create('anna', 'Anna', T0, {}, 60);
    m.connection(t.id, 'anna', true, T0);
    expect(() => m.addBot(t.id, 'ben', 'easy', T0)).toThrow('not_host');
    m.addBot(t.id, 'anna', 'easy', T0);
    m.addBot(t.id, 'anna', 'easy', T0);
    expect(t.seats.map((s) => [s.name, s.bot ?? null])).toEqual([
      ['Anna', null],
      ['Lotte', 'easy'],
      ['Anton', 'easy'],
    ]);
    m.botLevel(t.id, 'anna', t.seats[2]!.userId, 'hard', T0);
    expect(m.view(t, 'anna').seats[2]).toMatchObject({ bot: 'hard', ready: true, connected: true });
    // Removing a bot does not lock it out like a kicked person.
    m.kick(t.id, 'anna', t.seats[1]!.userId, T0);
    expect(t.kicked.size).toBe(0);
    m.addBot(t.id, 'anna', 'medium', T0);
    m.start(t.id, 'anna', T0);
    expect(t.game!.players.map((p) => p.bot ?? null)).toEqual([null, 'hard', 'medium']);

    // Anna plays like a bot too (draw pile, discard), the server plays the bots.
    let now = T0;
    for (let i = 0; i < 40_000 && t.status === 'playing'; i++) {
      now += 1000;
      const r = t.game!.round;
      if (r && r.phase !== 'over' && current(t) === 'anna') {
        if (r.phase === 'draw') m.draw(t.id, 'anna', 'pile', now);
        m.turn(t.id, 'anna', play.botTurn(t.game!, 'anna', play.seededRandom(i)), now);
      }
      m.tick(now);
    }
    expect(t.status).toBe('finished');
    expect(finished).toHaveLength(1);
    expect(t.game!.results).toHaveLength(8);
    // The summary marks the bots; they have no account.
    const summary = play.summarizeGame(t.game!)!;
    expect(summary.players.map((p) => [p.accountId, p.bot ?? null])).toEqual([
      ['anna', null],
      [null, 'hard'],
      [null, 'medium'],
    ]);
  }, 60_000);

  it('a bot moves after about two seconds; the game ends when the last person leaves', () => {
    const { m, finished } = setup();
    const t = m.create('anna', 'Anna', T0, {}, 60);
    m.addBot(t.id, 'anna', 'medium', T0);
    m.start(t.id, 'anna', T0);
    // Whoever starts: bring it to the bot's turn.
    if (current(t) === 'anna') m.turn(t.id, 'anna', { actions: [], discard: t.game!.round!.hands.anna![0]! }, T0);
    const before = t.game!.round!.log.length;
    m.tick(T0 + 1000);
    expect(t.game!.round!.log.length).toBe(before); // the bot waits first
    m.tick(T0 + 1000 + play.BOT_STEP_MS);
    m.tick(T0 + 2000 + 2 * play.BOT_STEP_MS);
    m.tick(T0 + 3000 + 3 * play.BOT_STEP_MS);
    expect(t.game!.round!.log.length).toBeGreaterThan(before);
    m.leave(t.id, 'anna', T0 + 20_000);
    expect(t.status).toBe('finished');
    expect(finished).toHaveLength(1);
  });

  it('a waiting table with only bots left closes', () => {
    const { m } = setup();
    const t = m.create('anna', 'Anna', T0, {}, 60);
    m.addBot(t.id, 'anna', 'easy', T0);
    m.leave(t.id, 'anna', T0);
    expect(m.get(t.id)).toBeUndefined();
  });

  it('keeps bots across a restart', () => {
    const { m } = setup();
    const t = m.create('anna', 'Anna', T0, {}, 60);
    m.addBot(t.id, 'anna', 'hard', T0);
    const back = setup().m.restore(JSON.parse(JSON.stringify(m.snapshot(t))), T0);
    expect(back.seats[1]).toMatchObject({ bot: 'hard', connections: 1, awaySince: null });
  });
});
