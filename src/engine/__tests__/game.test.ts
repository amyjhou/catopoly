import { describe, expect, it } from 'vitest';
import { aiAction, aiPlayersWithWork, newMemo } from '../ai';
import { applyAction, createGame, liquidValue, netWorth } from '../game';
import type { GameState, SeatConfig } from '../types';
import type { Difficulty } from '../../config';

const seats = (diffs: Difficulty[]): SeatConfig[] =>
  diffs.map((d, i) => ({ id: `p${i}`, name: `P${i}`, token: 'cat_face', kind: 'ai', difficulty: d }));

function mulberry(seed: number) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function totalMoney(s: GameState) {
  return s.players.reduce((a, p) => a + p.cash, 0) + s.pot;
}

function playOut(diffs: Difficulty[], seed: number, roundLimit = 0, maxSteps = 20000) {
  let s = createGame(seats(diffs), { startingCash: 1500, quickDeal: 0, roundLimit }, seed);
  const memos: Record<string, ReturnType<typeof newMemo>> = {};
  const rand = mulberry(seed);
  let steps = 0;
  while (s.phase !== 'gameover' && steps < maxSteps) {
    const who = aiPlayersWithWork(s);
    expect(who.length).toBeGreaterThan(0);
    let acted = false;
    for (const pid of who) {
      const a = aiAction(s, pid, (memos[pid] ??= newMemo()), rand);
      if (!a) continue;
      const r = applyAction(s, pid, a);
      if (r.error) throw new Error(`AI ${pid} illegal ${JSON.stringify(a)}: ${r.error} phase=${s.phase}`);
      s = r.state;
      acted = true;
      break;
    }
    expect(acted).toBe(true);
    for (const p of s.players) if (!p.bankrupt && s.phase !== 'debt') expect(p.cash).toBeGreaterThanOrEqual(0);
    steps++;
  }
  return { s, steps };
}

describe('engine', () => {
  it('creates a game', () => {
    const s = createGame(seats(['easy', 'hard']), { startingCash: 1500, quickDeal: 2, roundLimit: 0 }, 1);
    expect(s.players).toHaveLength(2);
    expect(Object.values(s.props).filter((o) => o.owner).length).toBe(4);
  });

  it('rejects actions out of turn', () => {
    const s = createGame(seats(['easy', 'hard']), { startingCash: 1500, quickDeal: 0, roundLimit: 0 }, 1);
    const other = s.players[(s.turn + 1) % 2].id;
    expect(applyAction(s, other, { type: 'roll' }).error).toBeTruthy();
    expect(applyAction(s, s.players[s.turn].id, { type: 'roll' }).error).toBeUndefined();
  });

  it('runs many AI-vs-AI games to completion without illegal moves', () => {
    const combos: Difficulty[][] = [
      ['easy', 'easy'],
      ['normal', 'hard'],
      ['hard', 'hard'],
      ['easy', 'normal', 'hard'],
      ['hard', 'normal', 'easy', 'hard'],
    ];
    const wins: Record<string, number> = {};
    let finished = 0;
    for (let seed = 1; seed <= 15; seed++) {
      for (const c of combos) {
        const { s } = playOut(c, seed * 7 + c.length, 60);
        if (s.phase === 'gameover') finished++;
        const w = s.players.find((p) => p.id === s.winner);
        if (w) wins[w.difficulty] = (wins[w.difficulty] ?? 0) + 1;
      }
    }
    console.log('wins by difficulty', wins, 'finished', finished);
    expect(finished).toBe(15 * combos.length);
  }, 60000);

  it('hard beats easy most of the time', () => {
    let hard = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const { s } = playOut(seed % 2 ? ['hard', 'easy'] : ['easy', 'hard'], seed, 150);
      const w = s.players.find((p) => p.id === s.winner);
      if (w?.difficulty === 'hard') hard++;
    }
    expect(hard).toBeGreaterThan(75);
  }, 120000);

  it('skip house rule leaves the cat unowned without an auction', () => {
    let s = createGame(seats(['normal', 'normal']), { startingCash: 1500, quickDeal: 0, roundLimit: 0, declineMode: 'skip' }, 3);
    for (let i = 0; i < 200 && s.phase !== 'buy'; i++) {
      const pid = s.players[s.turn].id;
      s = applyAction(s, pid, s.phase === 'roll' ? { type: 'roll' } : s.phase === 'end' ? { type: 'endTurn' } : { type: 'payDebt' }).state;
    }
    expect(s.phase).toBe('buy');
    const space = s.players[s.turn].pos;
    const r = applyAction(s, s.players[s.turn].id, { type: 'decline' });
    expect(r.error).toBeUndefined();
    expect(r.state.auction).toBeNull();
    expect(['roll', 'end']).toContain(r.state.phase);
    expect(r.state.props[space].owner).toBeNull();
  });

  it('keeps money sane', () => {
    const s = createGame(seats(['normal', 'normal']), { startingCash: 1500, quickDeal: 0, roundLimit: 0 }, 5);
    expect(totalMoney(s)).toBe(3000);
    expect(netWorth(s, 'p0')).toBe(1500);
    expect(liquidValue(s, 'p0')).toBe(1500);
  });
});
