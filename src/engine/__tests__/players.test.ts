import { describe, expect, it } from 'vitest';
import { aiAction, aiPlayersWithWork, newMemo } from '../ai';
import { applyAction, createGame } from '../game';
import type { GameSettings, GameState, SeatConfig } from '../types';
import { PLAYER_COLORS, RULES, TOKENS, type Difficulty } from '../../config';

const seats = (n: number, diff: Difficulty = 'normal'): SeatConfig[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, token: TOKENS[i].id, kind: 'ai', difficulty: diff }));

function playOut(seatList: SeatConfig[], settings: GameSettings, seed: number, maxSteps = 40000) {
  let s: GameState = createGame(seatList, settings, seed);
  const memos: Record<string, ReturnType<typeof newMemo>> = {};
  let steps = 0;
  while (s.phase !== 'gameover' && steps < maxSteps) {
    const who = aiPlayersWithWork(s);
    let acted = false;
    for (const pid of who) {
      const a = aiAction(s, pid, (memos[pid] ??= newMemo()));
      if (!a) continue;
      const r = applyAction(s, pid, a);
      if (r.error) throw new Error(`AI ${pid} illegal ${JSON.stringify(a)}: ${r.error} phase=${s.phase}`);
      s = r.state;
      acted = true;
      break;
    }
    expect(acted).toBe(true);
    steps++;
  }
  return s;
}

describe('more players', () => {
  it('allows up to eight, each with its own color and enough cats to pick from', () => {
    expect(RULES.maxPlayers).toBe(8);
    expect(new Set(PLAYER_COLORS).size).toBeGreaterThanOrEqual(RULES.maxPlayers);
    expect(new Set(TOKENS.map((t) => t.id)).size).toBe(TOKENS.length);
    expect(TOKENS.length).toBeGreaterThanOrEqual(RULES.maxPlayers * 2);
    const s = createGame(seats(8), { startingCash: 1500, quickDeal: 0, roundLimit: 0 }, 3);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(8);
  });

  it('starts with the first seat when asked, and at random otherwise', () => {
    for (let seed = 1; seed < 20; seed++) {
      expect(createGame(seats(6), { startingCash: 1500, quickDeal: 0, roundLimit: 0, firstTurn: 'list' }, seed).turn).toBe(0);
    }
    const firsts = new Set(Array.from({ length: 40 }, (_, seed) => createGame(seats(6), { startingCash: 1500, quickDeal: 0, roundLimit: 0 }, seed + 1).turn));
    expect(firsts.size).toBeGreaterThan(1);
  });

  it('a quick deal with eight players stops when the cats run out', () => {
    const s = createGame(seats(8), { startingCash: 1500, quickDeal: 4, roundLimit: 0 }, 5);
    const owned = Object.values(s.props).filter((o) => o.owner).length;
    expect(owned).toBe(Object.keys(s.props).length);
  });

  for (const board of ['classic', 'giant'] as const) {
    it(`eight AI cats can play a whole game on the ${board} board`, () => {
      for (const seed of [11, 12]) {
        const s = playOut(seats(8), { startingCash: 1500, quickDeal: 0, roundLimit: 30, board, autoSell: true }, seed);
        expect(s.phase).toBe('gameover');
        expect(s.winner).toBeTruthy();
      }
    });
  }
});
