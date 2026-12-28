import { describe, expect, it } from 'vitest';
import { AI, FAMILY_IDS, HOGS, type HogCardId } from '../../config';
import { hogAi, imagine, options, randomFamilies } from '../ai';
import { CARD_IDS, card, check, clone, deckOf, findUnit, newMatch, play, pullSize, shuffle, strengthOf, viewFor } from '../engine';
import { TUTORIAL, scriptedMove, tutorialMatch } from '../tutorial';
import type { HogAction, HogState, Side } from '../types';

/** The same random numbers every run. */
function seeded(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An empty table on player 0's turn, with the cards you name in play. */
function table(mine: HogCardId[], theirs: HogCardId[], down: HogCardId[] = []): HogState {
  const s = newMatch([['zoomies', 'loafs'], ['kittens', 'mischief']], seeded(1));
  s.turnNo = 5;
  s.round = 3;
  const put = (side: Side, id: HogCardId, up: boolean) =>
    s.players[side].field.push({ uid: s.nextUid++, card: id, up, fresh: false, attacked: false, stunned: 0, since: 1, seen: false, owner: side });
  mine.forEach((id) => put(0, id, true));
  theirs.forEach((id) => put(1, id, true));
  down.forEach((id) => put(1, id, false));
  s.players[0].hand = [];
  s.players[0].energy = 3;
  return s;
}
const uid = (s: HogState, side: Side, id: HogCardId) => s.players[side].field.find((u) => u.card === id)!.uid;
const has = (s: HogState, side: Side, id: HogCardId) => s.players[side].field.some((u) => u.card === id);
function act(s: HogState, a: HogAction) {
  expect(check(s, s.waiting, a)).toBeNull();
  play(s, a);
}

describe('cards', () => {
  it('has 40 cards, and every pair of families makes a 24-card deck with 2 bosses', () => {
    expect(CARD_IDS).toHaveLength(40);
    for (const a of FAMILY_IDS) for (const b of FAMILY_IDS) if (a !== b) expect(deckOf([a, b])).toHaveLength(24);
    for (const f of FAMILY_IDS) expect(CARD_IDS.filter((id) => card(id).family === f && card(id).type === 'boss')).toHaveLength(1);
  });
});

describe('rules', () => {
  it('discards the weaker cat, and both on a tie', () => {
    const s = table(['comet', 'skid'], ['miso', 'nellie']);
    act(s, { t: 'attack', from: [uid(s, 0, 'comet')], to: uid(s, 1, 'miso') });
    expect(has(s, 1, 'miso')).toBe(false);
    expect(has(s, 0, 'comet')).toBe(true);
    act(s, { t: 'attack', from: [uid(s, 0, 'skid')], to: uid(s, 1, 'nellie') });
    expect(has(s, 1, 'nellie') || has(s, 0, 'skid')).toBe(false);
  });

  it('lets a cat attack or pull, but not both', () => {
    const s = table(['comet', 'turbo'], ['miso', 'nellie']);
    const comet = uid(s, 0, 'comet');
    act(s, { t: 'attack', from: [comet], to: uid(s, 1, 'miso') });
    expect(check(s, 0, { t: 'pull', from: [comet] })).toBe('notNow');
    const turbo = uid(s, 0, 'turbo');
    findUnit(s.players[0], turbo)!.attacked = true;
    expect(check(s, 0, { t: 'pull', from: [turbo] })).toBeNull();
  });

  it('makes opponents attack Bram first', () => {
    const s = table(['mossy'], ['bram', 'miso']);
    const mossy = uid(s, 0, 'mossy');
    expect(check(s, 0, { t: 'attack', from: [mossy], to: uid(s, 1, 'miso') })).toBe('guard');
    expect(check(s, 0, { t: 'attack', from: [mossy], to: uid(s, 1, 'bram') })).toBeNull();
  });

  it('gives Lou +1 only when defending', () => {
    const s = table(['comet'], ['laundry']);
    const lou = findUnit(s.players[1], uid(s, 1, 'laundry'))!;
    expect(strengthOf(s, 1, lou)).toBe(3);
    act(s, { t: 'attack', from: [uid(s, 0, 'comet')], to: lou.uid });
    expect(has(s, 0, 'comet')).toBe(false);
    expect(has(s, 1, 'laundry')).toBe(true);
  });

  it('takes steps off pulls for Duchess and Doorway Sitter', () => {
    const s = table(['comet', 'skid', 'turbo'], ['duchess', 'door']);
    const all = s.players[0].field.map((u) => u.uid);
    expect(pullSize(s, 0, all)).toBe(1);
    act(s, { t: 'pull', from: all });
    expect(s.blanket).toBe(1);
  });

  it('wastes a trap that gets attacked, but the attacker sits out', () => {
    const s = table(['comet'], [], ['toe']);
    const comet = uid(s, 0, 'comet');
    act(s, { t: 'attack', from: [comet], to: uid(s, 1, 'toe') });
    expect(s.players[1].discard).toContain('toe');
    expect(has(s, 0, 'comet')).toBe(true);
    act(s, { t: 'pull', from: [] });
    act(s, { t: 'pull', from: [] });
    expect(findUnit(s.players[0], comet)!.stunned).toBe(1);
    expect(check(s, 0, { t: 'pull', from: [comet] })).toBe('notNow');
  });

  it('lets a trap answer a pull, and a cancel trap undo it', () => {
    const s = table(['comet', 'biscuit'], [], ['sock']);
    s.players[0].field.push({ uid: 99, card: 'toofast', up: false, fresh: false, attacked: false, stunned: 0, since: 1, seen: false, owner: 0 });
    act(s, { t: 'pull', from: [uid(s, 0, 'comet'), uid(s, 0, 'biscuit')] });
    expect([s.phase, s.waiting]).toEqual(['answer', 1]);
    act(s, { t: 'answer', uid: uid(s, 1, 'sock') });
    expect([s.phase, s.waiting]).toEqual(['reply', 0]);
    act(s, { t: 'answer', uid: 99 });
    // 2 + 3, and 1 more from Too Fast to Catch.
    expect(s.blanket).toBe(6);
    expect(s.turn).toBe(1);
  });

  it('unlocks a boss when its goal is reached and ends at 10 steps', () => {
    const s = table(['biscuit', 'comet'], []);
    s.blanket = 5;
    act(s, { t: 'pull', from: s.players[0].field.map((u) => u.uid) });
    expect(s.players[0].bosses[0].unlocked).toBe(true);
    expect(s.winner).toBe(0);
    expect(s.phase).toBe('over');
  });

  it('plays an extra round when the blanket ends in the middle', () => {
    const s = newMatch([['zoomies', 'loafs'], ['zoomies', 'loafs']], seeded(3));
    while (s.winner === null) play(s, s.phase === 'discard' ? { t: 'toss', hand: 0 } : { t: 'pull', from: [] });
    expect(s.winner).toBe('tie');
    expect(s.turnNo).toBe((HOGS.rounds + HOGS.tieRounds) * 2);
  });
});

describe('hidden cards', () => {
  it('never sends a player cards they may not see', () => {
    const rng = seeded(11);
    for (let g = 0; g < 40; g++) {
      const s = newMatch([randomFamilies(rng), randomFamilies(rng)], rng);
      while (s.winner === null) {
        for (const side of [0, 1] as const) {
          const v = viewFor(s, side);
          const them = v.players[side === 0 ? 1 : 0];
          expect([...them.hand, ...them.deck, ...v.players[side].deck].every((x) => x === 'hidden')).toBe(true);
          expect(them.field.every((u) => u.up || u.seen || u.card === 'hidden')).toBe(true);
          expect(v.players[side].hand).toEqual(s.players[side].hand);
          // Anything allowed on the real table is allowed on the view too.
          if (s.waiting === side) for (const a of options(s).slice(0, 5)) expect(check(v, side, a)).toBeNull();
        }
        const list = options(s);
        play(s, list[Math.floor(rng() * list.length)]);
      }
    }
  });

  it('keeps the computer from peeking: its guess shuffles everything it cannot see', () => {
    const s = table([], ['miso'], ['toe']);
    s.players[1].hand = ['nigel', 'box'];
    const before = clone(s);
    const all = (x: HogState) => [...x.players[1].hand, ...x.players[1].deck, ...x.players[1].field.map((u) => u.card)].sort();
    const seen = new Set<string>();
    const rng = seeded(5);
    for (let i = 0; i < 30; i++) {
      const d = imagine(s, 0, rng);
      expect(all(d)).toEqual(all(s));
      seen.add(d.players[1].field[1].card);
    }
    expect(seen.size).toBeGreaterThan(3);
    expect(s).toEqual(before);
  });
});

describe('computer players', () => {
  it('finish matches with only allowed moves at every level', () => {
    const rng = seeded(21);
    for (const level of AI.difficulties)
      for (let g = 0; g < 2; g++) {
        const s = newMatch([randomFamilies(rng), randomFamilies(rng)], rng);
        while (s.winner === null) act(s, hogAi(s, level, rng));
        expect(s.turnNo).toBeLessThanOrEqual(20);
      }
  });
  it('shuffles without losing cards', () => {
    expect(shuffle([1, 2, 3, 4], seeded(2)).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('tutorial', () => {
  it('can be played from start to finish and ends with a win', () => {
    const s = tutorialMatch();
    let moves = 0;
    let turn = 0;
    for (const step of TUTORIAL) {
      while (s.winner === null && s.waiting === 1) {
        if (turn !== s.turnNo) [turn, moves] = [s.turnNo, 0];
        act(s, scriptedMove(s, moves++));
      }
      if (!step.want) continue;
      const a = options(s).find((x) => step.want!(s, x));
      expect(a, step.id).toBeDefined();
      act(s, a!);
    }
    expect(s.winner).toBe(0);
  });
});
