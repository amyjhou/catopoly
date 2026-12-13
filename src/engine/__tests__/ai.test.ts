import { describe, expect, it } from 'vitest';
import { aiAction, eloForSkill, eloRange, newMemo, presetProfile, skillForElo } from '../ai';
import { boardOf } from '../board';
import { applyAction, createGame, groupSpaces } from '../game';
import type { AiProfile, GameState, SeatConfig } from '../types';
import { AI, type Difficulty } from '../../config';

/** You (a person) first, then one AI. */
function duel(ai: { difficulty?: Difficulty; profile?: AiProfile } = {}): GameState {
  const seats: SeatConfig[] = [
    { id: 'me', name: 'Me', token: 'cat_face', kind: 'human', difficulty: 'normal' },
    { id: 'bot', name: 'Bot', token: 'fox', kind: 'ai', difficulty: ai.difficulty ?? 'normal', ...(ai.profile ? { ai: ai.profile } : {}) },
  ];
  return createGame(seats, { startingCash: 1500, quickDeal: 0, roundLimit: 0, firstTurn: 'list' }, 5);
}

const nothingFor = { giveCash: 0, giveProps: [], giveCards: 0, getProps: [], getCards: 0 };

describe('AI', () => {
  it('never accepts a trade that gives it nothing, at any strength', () => {
    const profiles: AiProfile[] = [
      ...AI.difficulties.map((d) => presetProfile(d)),
      { elo: eloRange()[0], caution: 0, building: 100, trading: 100, bidding: 100 },
    ];
    for (const profile of profiles) {
      for (const ask of [1, 50, 500]) {
        let s = duel({ profile });
        const r = applyAction(s, 'me', { type: 'proposeTrade', trade: { to: 'bot', ...nothingFor, getCash: ask } });
        expect(r.error).toBeFalsy();
        s = r.state;
        for (let k = 0; k < 20; k++) {
          const memo = newMemo();
          expect(aiAction(s, 'bot', memo, Math.random)).toEqual({ type: 'respondTrade', accept: false });
        }
      }
    }
  });

  it('still takes a plain gift', () => {
    let s = duel({ difficulty: 'hard' });
    s = applyAction(s, 'me', { type: 'proposeTrade', trade: { to: 'bot', ...nothingFor, getCash: 0, giveCash: 100 } }).state;
    expect(aiAction(s, 'bot', newMemo())).toEqual({ type: 'respondTrade', accept: true });
  });

  it('only lets you offer a trade on your own turn, and an unanswered offer lapses when the turn ends', () => {
    let s = duel();
    expect(s.players[s.turn].id).toBe('me');
    s.turn = 1;
    expect(applyAction(s, 'me', { type: 'proposeTrade', trade: { to: 'bot', ...nothingFor, getCash: 0, giveCash: 10 } }).error).toBeTruthy();
    s = duel();
    s = applyAction(s, 'me', { type: 'proposeTrade', trade: { to: 'bot', ...nothingFor, getCash: 10 } }).state;
    expect(s.trade).toBeTruthy();
    s.phase = 'end';
    const r = applyAction(s, 'me', { type: 'endTurn' });
    expect(r.error).toBeFalsy();
    expect(r.state.players[r.state.turn].id).toBe('bot');
    expect(r.state.trade).toBeNull();
  });

  it('keeps cash back instead of building when a big visit fee is waiting', () => {
    const setUp = (cash: number) => {
      const s = duel({ difficulty: 'hard' });
      const [mine, theirs] = boardOf(s).groups.slice(-2);
      for (const i of groupSpaces(s, mine)) s.props[i] = { owner: 'bot', houses: 0, mortgaged: false };
      for (const i of groupSpaces(s, theirs)) s.props[i] = { owner: 'me', houses: 4, mortgaged: false };
      s.turn = 1;
      s.phase = 'roll';
      s.players[1].cash = cash;
      return s;
    };
    expect(aiAction(setUp(600), 'bot', newMemo(), () => 0.99)?.type).not.toBe('build');
    expect(aiAction(setUp(6000), 'bot', newMemo(), () => 0.99)?.type).toBe('build');
  });

  it('adds only a few beds in one turn', () => {
    const s = duel({ difficulty: 'easy' });
    const g = boardOf(s).groups[0];
    for (const i of groupSpaces(s, g)) s.props[i] = { owner: 'bot', houses: 0, mortgaged: false };
    s.turn = 1;
    s.phase = 'roll';
    s.players[1].cash = 20000;
    const memo = newMemo();
    let st = s;
    let built = 0;
    for (let k = 0; k < 20; k++) {
      const a = aiAction(st, 'bot', memo, () => 0.99);
      if (a?.type !== 'build') break;
      st = applyAction(st, 'bot', a).state;
      built++;
    }
    expect(built).toBeGreaterThan(0);
    expect(built).toBeLessThanOrEqual(AI.buildsPerTurn[1]);
  });

  it('maps Elo and skill both ways, with Normal at 1200', () => {
    expect(presetProfile('normal').elo).toBe(1200);
    expect(presetProfile('easy').elo).toBeLessThan(presetProfile('normal').elo);
    expect(presetProfile('hard').elo).toBeGreaterThan(presetProfile('normal').elo);
    for (const t of [0, 0.1, 0.33, 0.7, 1]) expect(skillForElo(eloForSkill(t))).toBeCloseTo(t, 5);
  });
});
