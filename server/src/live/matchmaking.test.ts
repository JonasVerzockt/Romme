// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { MATCH, Matchmaker, type Match, type SearchRequest } from './matchmaking';

const T0 = 1_000_000;
const live = (over: Partial<SearchRequest> = {}): SearchRequest => ({ list: 'standard', mode: 'live', counts: [2], turn: 60, anyTime: false, ...over });

function setup(blocks: [string, string][] = []) {
  const proposed: Match[] = [];
  const ready: Match[] = [];
  const mm = new Matchmaker({
    changed: () => {},
    proposed: (m) => proposed.push(m),
    ready: (m) => ready.push(m),
    blocked: (a, b) => blocks.some(([x, y]) => x === a && y === b),
  });
  return { mm, proposed, ready };
}

describe('matchmaking (3.5)', () => {
  it('matches close ratings at once; far ratings only as the range widens', () => {
    const { mm, proposed } = setup();
    mm.search(['anna'], live(), 1000, T0);
    mm.search(['ben'], live(), 1250, T0);
    mm.tick(T0);
    expect(proposed).toHaveLength(1);
    expect(proposed[0]!.players.sort()).toEqual(['anna', 'ben']);

    const b = setup();
    b.mm.search(['cem'], live(), 1000, T0);
    b.mm.search(['dora'], live(), 1450, T0);
    b.mm.tick(T0 + 29_000);
    expect(b.proposed).toHaveLength(0);
    b.mm.tick(T0 + 60_000); // ±500
    expect(b.proposed).toHaveLength(1);

    const c = setup();
    c.mm.search(['eva'], live(), 0, T0);
    c.mm.search(['finn'], live(), 3000, T0);
    c.mm.tick(T0 + 179_000);
    expect(c.proposed).toHaveLength(0);
    c.mm.tick(T0 + MATCH.liveUnlimitedMs); // no limit after 3 minutes
    expect(c.proposed).toHaveLength(1);
  });

  it('only the same list, mode, number and time; "any time" plays the most frequent choice', () => {
    const { mm, proposed } = setup();
    mm.search(['a'], live({ list: 'robber' }), 0, T0);
    mm.search(['b'], live(), 0, T0);
    mm.search(['c'], live({ turn: 90 }), 0, T0);
    mm.search(['d'], live({ mode: 'slow', turn: 24 }), 0, T0);
    mm.tick(T0);
    expect(proposed).toHaveLength(0);
    const x = setup();
    x.mm.search(['a'], live({ turn: 90, anyTime: true, counts: [3] }), 0, T0);
    x.mm.search(['b'], live({ turn: 60, anyTime: true, counts: [3] }), 0, T0);
    x.mm.search(['c'], live({ turn: 60, anyTime: true, counts: [3] }), 0, T0);
    x.mm.tick(T0);
    expect(x.proposed[0]).toMatchObject({ turn: 60 });
    expect(x.proposed[0]!.players).toHaveLength(3);
  });

  it('prefers larger tables; groups stay together and count their average', () => {
    const { mm, proposed } = setup();
    mm.search(['g1', 'g2'], live({ counts: [2, 3, 4] }), 1000, T0);
    mm.search(['h'], live({ counts: [3, 4] }), 1100, T0 + 1);
    mm.search(['i'], live({ counts: [4] }), 900, T0 + 2);
    mm.tick(T0 + 3);
    expect(proposed[0]!.players).toEqual(['g1', 'g2', 'h', 'i']);
    expect(() => mm.search(['a', 'b', 'c', 'd'], live({ counts: [4] }), 0, T0)).toThrow('invalid_search');
  });

  it('blocked players never meet', () => {
    const { mm, proposed } = setup([['anna', 'ben']]);
    mm.search(['anna'], live(), 0, T0);
    mm.search(['ben'], live(), 0, T0);
    mm.tick(T0);
    expect(proposed).toHaveLength(0);
    mm.search(['cem'], live(), 0, T0);
    mm.tick(T0);
    expect(proposed[0]!.players).toEqual(['anna', 'cem']);
  });

  it('everyone accepts → ready; a decline drops that group, the others search on; 3 declines lock 5 minutes', () => {
    const { mm, proposed, ready } = setup();
    mm.search(['anna'], live(), 0, T0);
    mm.search(['ben'], live(), 0, T0);
    mm.tick(T0);
    const m = proposed[0]!;
    mm.accept(m.id, 'anna');
    expect(ready).toHaveLength(0);
    mm.decline(m.id, 'ben', T0 + 1000);
    expect(mm.ticketOf('ben')).toBeUndefined();
    expect(mm.ticketOf('anna')?.matchId).toBeNull();
    // Ben comes back and declines twice more → locked.
    for (let i = 0; i < 2; i++) {
      mm.search(['ben'], live(), 0, T0 + 2000 + i);
      mm.tick(T0 + 2000 + i);
      mm.decline(proposed.at(-1)!.id, 'ben', T0 + 2000 + i);
    }
    expect(() => mm.search(['ben'], live(), 0, T0 + 3000)).toThrow('search_locked');
    expect(mm.lockedUntil('ben', T0 + 3000)).toBe(T0 + 2001 + MATCH.lockMs);
    // Anna finds someone else and both accept.
    mm.search(['cem'], live(), 0, T0 + 4000);
    mm.tick(T0 + 4000);
    const m2 = proposed.at(-1)!;
    mm.accept(m2.id, 'anna');
    mm.accept(m2.id, 'cem');
    expect(ready.map((r) => r.players)).toEqual([['anna', 'cem']]);
    expect(mm.ticketOf('anna')).toBeUndefined();
  });

  it('no answer within 20 s counts as declining; a live player losing the connection leaves the search', () => {
    const { mm, proposed } = setup();
    mm.search(['anna'], live(), 0, T0);
    mm.search(['ben'], live(), 0, T0);
    mm.tick(T0);
    mm.accept(proposed[0]!.id, 'anna');
    mm.tick(T0 + MATCH.liveAcceptMs);
    expect(mm.ticketOf('ben')).toBeUndefined();
    expect(mm.ticketOf('anna')?.matchId).toBeNull();
    mm.disconnected('anna', T0 + 30_000);
    expect(mm.ticketOf('anna')).toBeUndefined();
    // Leisurely searches stay when disconnected and end after 24 h.
    mm.search(['cem'], live({ mode: 'slow', turn: 24 }), 0, T0);
    mm.disconnected('cem', T0 + 1);
    expect(mm.ticketOf('cem')).toBeDefined();
    mm.tick(T0 + MATCH.slowMaxMs);
    expect(mm.ticketOf('cem')).toBeUndefined();
  });
});

describe('search across servers (3.6.0)', () => {
  const foreign = (id: string, over: Partial<SearchRequest> = {}, createdAt = T0 - 60_000) => ({
    ...live(over),
    remoteId: id,
    members: [`${id}@b.test`],
    partners: true,
    value: 0,
    createdAt,
  });

  it('foreign tickets never lead; the server of the longest-waiting player opens the table', () => {
    const { mm, proposed } = setup();
    mm.selfServer = 'a.test';
    mm.setForeign('b.test', [foreign('xa'), foreign('xb')]);
    mm.tick(T0);
    expect(proposed).toHaveLength(0); // two foreign tickets alone: nothing here
    mm.search(['lena'], live({ partners: true }), 2500, T0);
    mm.tick(T0);
    expect(proposed).toHaveLength(0); // xa waits longer: b.test opens the table
    // Only younger foreign tickets: this server leads, ratings aside.
    const n = setup();
    n.mm.selfServer = 'a.test';
    n.mm.search(['lena'], live({ partners: true }), 2500, T0 - 120_000);
    n.mm.setForeign('b.test', [foreign('xa'), foreign('xb')]);
    n.mm.tick(T0);
    expect(n.proposed).toHaveLength(1);
    expect(n.proposed[0]!.players).toEqual(['lena', 'xa@b.test']);
    // Equally old: the smaller server id leads.
    const t = setup();
    t.mm.selfServer = 'c.test';
    t.mm.search(['lena'], live({ partners: true }), 0, T0 - 60_000);
    t.mm.setForeign('b.test', [foreign('xa', {}, T0 - 59_000)]);
    t.mm.tick(T0);
    expect(t.proposed).toHaveLength(0);
  });

  it('without the switch no foreign ticket is taken; foreign tickets are replaced on each sync', () => {
    const { mm, proposed } = setup();
    mm.setForeign('b.test', [foreign('xa')]);
    mm.search(['max'], live(), 0, T0);
    mm.tick(T0);
    expect(proposed).toHaveLength(0);
    mm.setForeign('b.test', []);
    expect(mm.all().map((t) => t.members[0])).toEqual(['max']);
  });

  it('holds a local ticket for another server and lets it go again', () => {
    const changed: string[][] = [];
    const mm = new Matchmaker({ changed: (u) => changed.push(u), proposed: () => {}, ready: () => {}, blocked: () => false });
    const t = mm.search(['nora'], live({ partners: true }), 0, T0);
    expect(mm.shareable()).toHaveLength(1);
    const x = mm.holdExternal(t.id, 'b.test', 'm7', T0 + 20_000)!;
    expect(mm.shareable()).toHaveLength(0);
    expect(mm.holdExternal(t.id, 'b.test', 'm8', T0 + 20_000)).toBeNull(); // already held
    mm.releaseExternal(x.id, false);
    expect(mm.ticketOf('nora')?.matchId).toBeNull();
    const y = mm.holdExternal(t.id, 'b.test', 'm9', T0 + 20_000)!;
    mm.tick(T0 + 20_000 + 60_000); // the other server never answered
    expect(mm.external(y.id)).toBeUndefined();
    expect(mm.ticketOf('nora')?.matchId).toBeNull();
  });
});

describe('filling up with computer opponents (3.9.0)', () => {
  it('after a minute alone the search proposes a table with bots; searches with bots join', () => {
    const { mm, proposed } = setup();
    mm.search(['anna'], live({ counts: [2, 4], bots: 'hard' }), 1000, T0);
    mm.search(['ben'], live({ counts: [4], bots: 'easy' }), 1000, T0 + 1000);
    mm.search(['cem'], live({ counts: [4] }), 5000, T0); // no bots wanted, far away
    mm.tick(T0 + 30_000);
    expect(proposed).toHaveLength(0);
    mm.tick(T0 + MATCH.liveBotFillMs);
    expect(proposed).toHaveLength(1);
    expect(proposed[0]!.players.sort()).toEqual(['anna', 'ben']);
    expect(proposed[0]!.bots).toEqual({ count: 2, level: 'hard' });
  });

  it('without the switch nobody gets bots', () => {
    const { mm, proposed } = setup();
    mm.search(['anna'], live({ counts: [3] }), 1000, T0);
    mm.tick(T0 + 10 * MATCH.liveBotFillMs);
    expect(proposed).toHaveLength(0);
  });
});

describe('filling up with computer opponents across servers (4.0.0)', () => {
  const foreign = (id: string, over: Partial<SearchRequest> = {}, createdAt = T0) => ({
    ...live(over),
    remoteId: id,
    members: [`${id}@b.test`],
    partners: true,
    value: 0,
    createdAt,
  });

  it('searches of partner servers that allow bots join the table opened here', () => {
    const { mm, proposed } = setup();
    mm.selfServer = 'a.test';
    mm.search(['lena'], live({ counts: [4], partners: true, bots: 'hard' }), 2500, T0);
    mm.setForeign('b.test', [foreign('xa', { counts: [4], bots: 'easy' }, T0 + 5000)]);
    mm.tick(T0 + MATCH.liveBotFillMs);
    expect(proposed).toHaveLength(1);
    expect(proposed[0]!.players).toEqual(['lena', 'xa@b.test']);
    expect(proposed[0]!.bots).toEqual({ count: 2, level: 'hard' });
  });

  it('an older partner search without bots does not hold ours back; one with bots leads', () => {
    const a = setup();
    a.mm.selfServer = 'a.test';
    a.mm.search(['lena'], live({ counts: [3], partners: true, bots: 'medium' }), 2500, T0);
    a.mm.setForeign('b.test', [foreign('xa', { counts: [4] }, T0 - 30_000)]);
    a.mm.tick(T0 + MATCH.liveBotFillMs);
    expect(a.proposed).toHaveLength(1);
    expect(a.proposed[0]!.players).toEqual(['lena']);
    expect(a.proposed[0]!.bots).toEqual({ count: 2, level: 'medium' });
    const b = setup();
    b.mm.selfServer = 'a.test';
    b.mm.search(['lena'], live({ counts: [3, 4], partners: true, bots: 'medium' }), 2500, T0);
    b.mm.setForeign('b.test', [foreign('xa', { counts: [4], bots: 'hard' }, T0 - 30_000)]);
    b.mm.tick(T0 + MATCH.liveBotFillMs);
    expect(b.proposed).toHaveLength(0); // b.test fills and takes our search along
  });
});
