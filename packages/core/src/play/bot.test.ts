import { describe, expect, it } from 'vitest';
import { defaultOptions, type RuleOptions } from '../options';
import { botChallenger, botDraw, botName, botTurn, setBotThinking, setExpertNet } from './bot';
import { computeBadges, computeStats } from './stats';
import { claimGame, isClaimable, LOCAL_ME, localSummaries, summarizeGame } from './summary';
import { checkTurn, draw, finishRound, newPlayGame, playStandings, playTurn, previewActions, type BotLevel, type PlayGame } from './game';
import { isJoker } from './cards';
import { seededRandom } from './random';

/** Plays a whole game with bots only; every turn must be legal. */
function playOut(levels: BotLevel[], options: Partial<RuleOptions>, seed: number) {
  const rng = seededRandom(seed);
  let game: PlayGame = newPlayGame(
    {
      id: `g${seed}`,
      now: '2026-12-03T10:00:00.000Z',
      players: levels.map((bot, i) => ({ id: `p${i}`, name: `Bot ${i}`, bot })),
      firstDealer: seed % levels.length,
      options,
    },
    rng,
  );
  let steps = 0;
  const wentOut: Record<string, number> = {};
  while (!game.finished) {
    if (++steps > 20000) throw new Error('game does not end');
    const round = game.round!;
    const p = game.players[round.current]!;
    if (round.phase === 'over') {
      if (round.winner) wentOut[round.winner] = (wentOut[round.winner] ?? 0) + 1;
      game = finishRound(game, rng);
    } else if (round.phase === 'draw') {
      game = draw(game, p.id, botDraw(game, p.id, rng), rng);
    } else {
      const turn = botTurn(game, p.id, rng);
      const v = checkTurn(game, p.id, turn);
      if (v.length) throw new Error(`illegal bot turn: ${v.map((x) => x.code).join(',')}`);
      game = playTurn(game, p.id, turn);
    }
  }
  return { game, wentOut, standings: playStandings(game) };
}

// Thinking ahead (hard level) with a fixed number of imagined tables: the same results on every
// machine, and quick enough for whole games.
setBotThinking({ maxMs: Number.POSITIVE_INFINITY, minSamples: 1, maxSamples: 1, discardChoices: 2 });

describe('computer opponents (3.8.0)', () => {
  it('plays whole games with legal turns only, with every rule option', () => {
    const variants: Partial<RuleOptions>[] = [
      {},
      { autoValidation: true },
      { robberRummy: true, autoValidation: true },
      { noJokerDiscard: true, discardMustBeUsed: true, swappedJokerMustBeMelded: true },
      { exactContractLength: true, limitedRunLength: true, instantHandBonus: true },
      { round8NoDiscardDraw: true, round8FirstLapComeOut: true, round8DoublePoints: true, allowFirstLapComeOut: true },
      { ...Object.fromEntries(Object.keys(defaultOptions()).filter((k) => typeof defaultOptions()[k as keyof RuleOptions] === 'boolean' && k !== 'practiceMode').map((k) => [k, true])) },
    ];
    const mixes: BotLevel[][] = [
      ['easy', 'medium'],
      ['hard', 'hard', 'medium'],
      ['easy', 'medium', 'hard', 'hard', 'easy', 'medium'],
      ['hard', 'easy', 'medium', 'hard', 'easy', 'medium', 'hard', 'easy'],
    ];
    let seed = 1;
    let rounds = 0;
    let withWinner = 0;
    for (const options of variants) {
      for (const levels of mixes) {
        const { game } = playOut(levels, options, seed++);
        expect(game.finished).toBe(true);
        rounds += game.results.length;
        withWinner += game.results.filter((r) => r.winnerId !== null).length;
      }
    }
    // Bots really play: most rounds end with someone going out.
    expect(withWinner / rounds).toBeGreaterThan(0.8);
  }, 300_000);

  it('the levels differ in strength', () => {
    // Without thinking ahead (quick, the same on every machine); its gain is measured separately.
    setBotThinking({ maxSamples: 0 });
    const total: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 0, expert: 0 };
    for (let seed = 100; seed < 130; seed++) {
      // Rotate seats both ways so no level profits from whom it sits behind.
      const levels: BotLevel[] = seed % 2 ? ['easy', 'medium', 'hard'] : ['hard', 'medium', 'easy'];
      const order = levels.map((_, i) => levels[(i + (seed >> 1)) % 3]!);
      const { game, standings } = playOut(order, {}, seed);
      for (const s of standings) total[game.players.find((p) => p.id === s.playerId)!.bot!] += s.total;
    }
    expect(total.hard).toBeLessThan(total.easy);
    expect(total.medium).toBeLessThan(total.easy);
    setBotThinking({ maxSamples: 1 });
  }, 120_000);

  it('marks bots in the summary; local statistics and the opponent filter', () => {
    const { game } = playOut(['medium', 'hard'], {}, 7);
    const withMe: PlayGame = { ...game, players: [{ ...game.players[0]!, bot: undefined, me: true }, game.players[1]!] };
    const s = summarizeGame(withMe)!;
    expect(s.players.map((p) => [p.guest, p.bot])).toEqual([
      [1, undefined],
      [null, 'hard'],
    ]);
    const local = localSummaries([withMe, game]);
    expect(local).toHaveLength(1);
    expect(local[0]!.players[0]!.accountId).toBe(LOCAL_ME);
    const f = (opponents: 'all' | 'humans' | 'bots') => computeStats(local, LOCAL_ME, { period: 'all', ruleSet: 'all', opponents }).games;
    expect([f('all'), f('bots'), f('humans')]).toEqual([1, 1, 0]);
    expect(botName('Lotte', 'mittel')).toBe('🤖 Lotte (mittel)');
  }, 60_000);
});

describe('computer opponents challenge (4.0.0)', () => {
  /** A person (p0) plays a wrong turn: three cards that are no combination. */
  function wrongTurn(level: BotLevel, autoValidation = false, wrong = true) {
    const rng = seededRandom(3);
    let game = newPlayGame(
      {
        id: 'c',
        now: '2026-12-03T10:00:00.000Z',
        players: [
          { id: 'p0', name: 'Jonas', me: true },
          { id: 'p1', name: 'Bot', bot: level },
        ],
        firstDealer: 1,
        options: { autoValidation },
      },
      rng,
    );
    if (game.round!.phase === 'draw') game = draw(game, 'p0', 'pile', rng);
    const hand = game.round!.hands.p0!;
    const turn = wrong ? { actions: [{ type: 'meld' as const, meld: { kind: 'set' as const, cards: hand.slice(0, 3) } }], discard: hand[3]! } : { actions: [], discard: hand[0]! };
    return playTurn(game, 'p0', turn);
  }

  it('a hard bot always challenges a wrong turn, never a right one', () => {
    const g = wrongTurn('hard');
    expect(g.round!.lastTurn!.violations.length).toBeGreaterThan(0);
    for (let s = 0; s < 20; s++) expect(botChallenger(g, seededRandom(s))).toBe('p1');
    expect(botChallenger(wrongTurn('hard', false, false), seededRandom(1))).toBeNull();
  });

  it('easy bots notice less often', () => {
    const g = wrongTurn('easy');
    let n = 0;
    for (let s = 0; s < 200; s++) if (botChallenger(g, seededRandom(s))) n++;
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(90);
  });

  it('bots do not challenge each other or after a challenge', () => {
    const g = wrongTurn('hard');
    const asBot: PlayGame = { ...g, players: g.players.map((p) => ({ ...p, bot: 'medium' as const })) };
    expect(botChallenger(asBot, seededRandom(1))).toBeNull();
    const done: PlayGame = { ...g, round: { ...g.round!, lastTurn: { ...g.round!.lastTurn!, challenged: true } } };
    expect(botChallenger(done, seededRandom(1))).toBeNull();
  });
});

describe('taking local games into an account (4.0.0)', () => {
  it('the own seat gets the account; the game then counts for the account', () => {
    const { game } = playOut(['medium', 'easy'], {}, 11);
    const local: PlayGame = { ...game, players: [{ ...game.players[0]!, bot: undefined, name: 'Ich', me: true }, game.players[1]!] };
    expect(isClaimable(local)).toBe(true);
    expect(isClaimable(game)).toBe(false); // bots only
    expect(isClaimable({ ...local, options: { ...local.options, practiceMode: true } })).toBe(false);
    const claimed = claimGame(local, 'acc-1', 'https://s.test', 'Jonas');
    expect(claimed.players[0]).toMatchObject({ id: local.players[0]!.id, accountId: 'acc-1', name: 'Jonas' });
    expect(claimed.players[0]!.me).toBeUndefined();
    expect(claimed.players[1]).toEqual(local.players[1]);
    expect(claimed.serverUrl).toBe('https://s.test');
    expect(isClaimable(claimed)).toBe(false);
    const s = summarizeGame(claimed)!;
    expect(s.players[0]!.accountId).toBe('acc-1');
    expect(computeStats([s], 'acc-1', { period: 'all', ruleSet: 'all', opponents: 'bots' }).games).toBe(1);
  }, 60_000);

  it('counts games against each bot level and badges for finishing ahead of all its bots', () => {
    const { game } = playOut(['medium', 'easy', 'easy'], {}, 12);
    const s = summarizeGame(claimGame({ ...game, players: [{ ...game.players[0]!, bot: undefined, name: 'Ich', me: true }, ...game.players.slice(1)] }, 'acc-1', 'https://s.test', 'Jonas'))!;
    // Two copies with fixed places: once ahead of both easy bots, once between them.
    const placed = (id: string, places: number[]) => ({ ...s, gameId: id, players: s.players.map((p, i) => ({ ...p, place: places[i]! })) });
    const games = [placed('a', [1, 2, 3]), placed('b', [2, 1, 3]), { ...placed('c', [1, 2, 3]), players: placed('c', [1, 2, 3]).players.map((p, i) => (i ? { ...p, bot: 'expert' as const } : p)) }];
    const st = computeStats(games, 'acc-1', { period: 'all', ruleSet: 'all' });
    expect(st.botLevels).toEqual([
      { level: 'easy', games: 2, ahead: 1, avgPlace: 1.5 },
      { level: 'expert', games: 1, ahead: 1, avgPlace: 1 },
    ]);
    const badges = computeBadges(games, 'acc-1');
    expect(badges.find((b) => b.id === 'beatEasy')).toMatchObject({ value: 1, reached: 1 });
    expect(badges.find((b) => b.id === 'beatExpert')).toMatchObject({ value: 1, reached: 1 });
    expect(badges.find((b) => b.id === 'beatHard')).toMatchObject({ value: 0, reached: 0 });
  }, 60_000);
});

describe('jokers (4.0.2)', () => {
  it('the hard level never throws a joker away while another card can go', () => {
    setBotThinking({ maxSamples: 8, minSamples: 8 });
    let jokerDiscards = 0;
    for (let seed = 200; seed < 206; seed++) {
      const rng = seededRandom(seed);
      let game: PlayGame = newPlayGame(
        { id: `j${seed}`, now: '2026-12-03T10:00:00.000Z', players: [{ id: 'h', name: 'H', bot: 'hard' }, { id: 'm', name: 'M', bot: 'medium' }], firstDealer: 0, options: {} },
        rng,
      );
      for (let steps = 0; !game.finished && steps < 4000; steps++) {
        const r = game.round!;
        const p = game.players[r.current]!;
        if (r.phase === 'over') game = finishRound(game, rng);
        else if (r.phase === 'draw') game = draw(game, p.id, botDraw(game, p.id, rng), rng);
        else {
          const turn = botTurn(game, p.id, rng);
          if (p.bot === 'hard' && isJoker(turn.discard)) {
            const left = previewActions(game, p.id, turn.actions).hand.filter((c) => c !== turn.discard);
            if (left.some((c) => !isJoker(c))) jokerDiscards++;
          }
          game = playTurn(game, p.id, turn);
        }
      }
    }
    setBotThinking({ maxSamples: 1, minSamples: 1 });
    expect(jokerDiscards).toBe(0);
  }, 300_000);
});

describe('move history (4.3.0)', () => {
  it('records draws and turns; a card from the draw pile stays secret; going out is the last turn', () => {
    const rng = seededRandom(32);
    let g: PlayGame = newPlayGame(
      { id: 'f', now: '2026-12-06T10:00:00.000Z', players: [{ id: 'a', name: 'A', bot: 'medium' }, { id: 'b', name: 'B', bot: 'medium' }], firstDealer: 0, options: {} },
      rng,
    );
    let wentOut = false;
    for (let steps = 0; steps < 4000 && !wentOut; steps++) {
      const r = g.round!;
      const p = g.players[r.current]!;
      if (r.phase === 'draw') {
        const source = botDraw(g, p.id, rng);
        g = draw(g, p.id, source, rng);
        const e = g.round!.feed!.at(-1)!;
        expect(e).toMatchObject({ t: 'draw', player: p.id, from: source });
        expect('card' in e).toBe(source === 'discard');
      } else {
        const turn = botTurn(g, p.id, rng);
        g = playTurn(g, p.id, turn);
        const e = g.round!.feed!.at(-1)!;
        expect(e).toMatchObject({ t: 'turn', player: p.id, discard: turn.discard });
        if (e.t === 'turn') {
          expect(e.melds.length).toBe(turn.actions.filter((a) => a.type === 'meld').length);
          wentOut = e.wentOut;
        }
      }
      expect(g.round!.feed!.length).toBeLessThanOrEqual(40);
    }
    expect(wentOut).toBe(true);
    expect(g.round!.phase).toBe('over');
  }, 120_000);
});

describe('no endless rounds (4.3.1)', () => {
  it('two medium bots finish their games (they used to pass cards back and forth)', () => {
    // Seed 31 hung for ever before 4.3.1.
    for (const seed of [31, 3, 5]) expect(playOut(['medium', 'medium'], {}, seed).game.finished).toBe(true);
  }, 120_000);
});

describe('expert level (online)', () => {
  it('plays like hard and asks the network on imagined tables; without a network it plays like hard', () => {
    let calls = 0;
    setExpertNet(() => (calls++, 0));
    try {
      const { game } = playOut(['expert', 'hard', 'medium'], {}, 7);
      expect(game.finished).toBe(true);
      expect(calls).toBeGreaterThan(0);
      // Hard bots never ask it.
      calls = 0;
      playOut(['hard', 'medium'], {}, 7);
      expect(calls).toBe(0);
    } finally {
      setExpertNet(null);
    }
    const { game } = playOut(['expert', 'medium'], {}, 8);
    expect(game.finished).toBe(true);
  });
});
