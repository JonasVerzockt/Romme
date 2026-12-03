import { describe, expect, it } from 'vitest';
import { defaultOptions, type RuleOptions } from '../options';
import { botDraw, botName, botTurn } from './bot';
import { computeStats } from './stats';
import { LOCAL_ME, localSummaries, summarizeGame } from './summary';
import { checkTurn, draw, finishRound, newPlayGame, playStandings, playTurn, type BotLevel, type PlayGame } from './game';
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
  }, 120_000);

  it('the levels differ in strength', () => {
    const total: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 100; seed < 130; seed++) {
      // Rotate seats both ways so no level profits from whom it sits behind.
      const levels: BotLevel[] = seed % 2 ? ['easy', 'medium', 'hard'] : ['hard', 'medium', 'easy'];
      const order = levels.map((_, i) => levels[(i + (seed >> 1)) % 3]!);
      const { game, standings } = playOut(order, {}, seed);
      for (const s of standings) total[game.players.find((p) => p.id === s.playerId)!.bot!] += s.total;
    }
    expect(total.hard).toBeLessThan(total.easy);
    expect(total.medium).toBeLessThan(total.easy);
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
