import { describe, expect, it } from 'vitest';
import { aiAction, aiPlayersWithWork, newMemo } from '../ai';
import { applyAction, boardOf, createGame, kibbleFor, liquidValue, nextCashStep, rentFor, softPawsFee } from '../game';
import type { GameSettings, GameState, SeatConfig } from '../types';
import { BALANCED, CLASSIC_SPACES, KIBBLE, SOFT_PAWS, VARIANTS, type Difficulty } from '../../config';

const seats = (diffs: Difficulty[]): SeatConfig[] =>
  diffs.map((d, i) => ({ id: `p${i}`, name: `P${i}`, token: 'cat_face', kind: 'ai', difficulty: d }));

const base: GameSettings = { startingCash: 1500, quickDeal: 0, roundLimit: 0 };

const P = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;

function newGame(extra: Partial<GameSettings> = {}, seed = 1) {
  const s = createGame(seats(['normal', 'normal', 'normal']), { ...base, ...extra }, seed);
  s.turn = s.players.findIndex((p) => p.id === 'p0');
  return s;
}

const indexOf = (s: GameState, name: string) => boardOf(s).spaces.findIndex((d) => d.name.replace(/­/g, '') === name);

/** Rolls for the current player with a seed that lands exactly on `target` without doubles. */
function rollTo(s: GameState, target: number): GameState {
  const p = s.players[s.turn];
  const n = boardOf(s).size;
  let need = (((target - p.pos) % n) + n) % n;
  if (need < 3 || need > 11) {
    p.pos = (target - 7 + n) % n;
    need = 7;
  }
  for (let seed = 1; seed < 5000; seed++) {
    const r = applyAction({ ...structuredClone(s), seed }, p.id, { type: 'roll' });
    if (r.error) throw new Error(r.error);
    if (r.state.dice[0] !== r.state.dice[1] && r.state.dice[0] + r.state.dice[1] === need) return r.state;
  }
  throw new Error(`no roll reaches ${target}`);
}

function playOut(settings: Partial<GameSettings>, seed: number, roundLimit = 60, maxSteps = 30000) {
  let s = createGame(seats(['easy', 'normal', 'hard']), { ...base, roundLimit, ...settings }, seed);
  const memos: Record<string, ReturnType<typeof newMemo>> = {};
  let r = seed;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let steps = 0;
  while (s.phase !== 'gameover' && steps < maxSteps) {
    let acted = false;
    for (const pid of aiPlayersWithWork(s)) {
      const a = aiAction(s, pid, (memos[pid] ??= newMemo()), rand);
      if (!a) continue;
      const res = applyAction(s, pid, a);
      if (res.error) throw new Error(`AI ${pid} illegal ${JSON.stringify(a)}: ${res.error} phase=${s.phase}`);
      s = res.state;
      acted = true;
      break;
    }
    expect(acted).toBe(true);
    for (const p of s.players) if (!p.bankrupt && s.phase !== 'debt') expect(p.cash).toBeGreaterThanOrEqual(0);
    steps++;
  }
  return s;
}

describe('Treat Scramble (auto-sell)', () => {
  /** P1 owns Calico, Ginger and Tortoiseshell with beds; P0 lands on Tonkinese owned by P1 with little cash. */
  function shortOnTreats(autoSell: boolean, cash: number) {
    const s = newGame({ autoSell });
    const props = (names: string[], owner: string, houses = 0) =>
      names.forEach((n) => Object.assign(s.props[indexOf(s, n)], { owner, houses }));
    props(['Calico', 'Ginger', 'Tortoiseshell'], 'p0', 2);
    props(['Alley Tabby'], 'p0');
    props(['Siamese', 'Burmese', 'Tonkinese'], 'p1', 2);
    P(s, 'p0').cash = cash;
    return rollTo(s, indexOf(s, 'Tonkinese'));
  }

  it('sells and mortgages by itself, cheapest and least useful first, then pays', () => {
    const before = shortOnTreats(true, 0);
    const fee = rentFor(before, indexOf(before, 'Tonkinese'), 7);
    const s = before;
    expect(s.phase).not.toBe('debt');
    expect(P(s, 'p0').bankrupt).toBe(false);
    expect(P(s, 'p0').cash).toBeGreaterThanOrEqual(0);
    // the lone cat went first
    expect(s.props[indexOf(s, 'Alley Tabby')].mortgaged).toBe(true);
    expect(P(s, 'p1').cash).toBe(1500 + fee);
    expect(s.log.some((l) => l.text.includes('scrambled'))).toBe(true);
  });

  it('keeps the original debt screen when switched off', () => {
    const s = shortOnTreats(false, 0);
    expect(s.phase).toBe('debt');
    expect(s.debt?.player).toBe('p0');
  });

  it('puts the cat out of the game when even selling everything falls short', () => {
    const s = newGame({ autoSell: true });
    for (const n of ['Siamese', 'Burmese', 'Tonkinese']) Object.assign(s.props[indexOf(s, n)], { owner: 'p1', houses: 5 });
    Object.assign(s.props[indexOf(s, 'Alley Tabby')], { owner: 'p0' });
    P(s, 'p0').cash = 0;
    const after = rollTo(s, indexOf(s, 'Tonkinese'));
    expect(P(after, 'p0').bankrupt).toBe(true);
    expect(liquidValue(after, 'p0')).toBe(0);
  });

  it('chooses steps in a sensible order', () => {
    const s = newGame();
    Object.assign(s.props[indexOf(s, 'Norwegian Forest')], { owner: 'p0' });
    Object.assign(s.props[indexOf(s, 'Alley Tabby')], { owner: 'p0' });
    for (const n of ['Calico', 'Ginger', 'Tortoiseshell']) Object.assign(s.props[indexOf(s, n)], { owner: 'p0', houses: 1 });
    const names = () => boardOf(s).spaces;
    const order: string[] = [];
    for (let step = nextCashStep(s, 'p0'); step; step = nextCashStep(s, 'p0')) {
      order.push(`${step.type} ${names()[step.space].name}`);
      if (step.type === 'sell') s.props[step.space].houses--;
      else s.props[step.space].mortgaged = true;
    }
    expect(order.slice(0, 2)).toEqual(['mortgage Alley Tabby', 'mortgage Norwegian Forest']);
    expect(order.slice(2, 5).every((o) => o.startsWith('sell'))).toBe(true);
    expect(order.slice(5).every((o) => o.startsWith('mortgage'))).toBe(true);
    expect(order).toHaveLength(8);
  });
});

describe('Big Cat Mansion', () => {
  it('has a bigger board with the tub, flaps and new spaces in place', () => {
    const s = newGame({ board: 'giant' });
    const b = boardOf(s);
    expect(b.size).toBe(56);
    expect(b.side).toBe(14);
    expect(b.spaces[b.tubIndex].kind).toBe('tub');
    expect(b.tunnelSpaces).toHaveLength(2);
    expect(b.passStartBonus).toBe(VARIANTS.giant.passStartBonus);
    for (const kind of ['party', 'treats', 'dinner', 'yarn']) expect(b.spaces.some((d) => d.kind === kind)).toBe(true);
    // the classic game is untouched
    expect(boardOf(newGame()).spaces).toEqual(CLASSIC_SPACES);
  });

  it('Cat Flap carries you to the other flap', () => {
    let s = newGame({ board: 'giant' });
    const [a, b] = boardOf(s).tunnelSpaces;
    s = rollTo(s, a);
    expect(P(s, 'p0').pos).toBe(b);
  });

  it('Purrthday Party collects from every other cat', () => {
    const s = rollTo(newGame({ board: 'giant' }), indexOf(newGame({ board: 'giant' }), 'Purrthday Party'));
    expect(P(s, 'p0').cash).toBe(1500 + 50);
    expect(P(s, 'p1').cash).toBe(1475);
    expect(P(s, 'p2').cash).toBe(1475);
  });

  it('Dinner Time charges per cat owned and feeds the Catnip Patch', () => {
    const s0 = newGame({ board: 'giant' });
    Object.assign(s0.props[indexOf(s0, 'Munchkin')], { owner: 'p0' });
    Object.assign(s0.props[indexOf(s0, 'Singapura')], { owner: 'p0' });
    const s = rollTo(s0, indexOf(s0, 'Dinner Time'));
    expect(P(s, 'p0').cash).toBe(1480);
    expect(s.pot).toBe(20);
  });

  it('Treat Jar pays by the die and Yarn Ball rolls you onward', () => {
    const g = newGame({ board: 'giant' });
    const jar = rollTo(g, indexOf(g, 'Treat Jar'));
    expect((P(jar, 'p0').cash - 1500) % 20).toBe(0);
    expect(P(jar, 'p0').cash).toBeGreaterThan(1500);
    const yarn = rollTo(newGame({ board: 'giant' }, 2), indexOf(g, 'Yarn Ball'));
    expect(P(yarn, 'p0').pos).toBeGreaterThan(indexOf(g, 'Yarn Ball'));
  });

  it('AI games finish without illegal moves, with every option combination', () => {
    const combos: Partial<GameSettings>[] = [
      { board: 'giant' },
      { board: 'giant', autoSell: true },
      { board: 'giant', autoSell: true, balanced: true, softPaws: true, dividends: true },
      { autoSell: true, balanced: true },
      { softPaws: true, dividends: true },
    ];
    let finished = 0;
    for (let seed = 1; seed <= 8; seed++) for (const c of combos) if (playOut(c, seed * 13).phase === 'gameover') finished++;
    expect(finished).toBe(8 * combos.length);
  }, 120000);
});

describe('Fairer play', () => {
  it('Fair Fur changes visit fees only when switched on, never prices', () => {
    const plain = newGame();
    const fair = newGame({ balanced: true });
    const i = indexOf(plain, 'Maine Coon');
    Object.assign(plain.props[i], { owner: 'p1' });
    Object.assign(fair.props[i], { owner: 'p1' });
    expect(rentFor(plain, i, 7)).toBe(35);
    expect(rentFor(fair, i, 7)).toBe(BALANCED.classic.spaces['Maine Coon'].rent![0]);
    for (let k = 0; k < 40; k++) {
      const a = boardOf(plain).spaces[k];
      const b = boardOf(fair).spaces[k];
      if ('price' in a && 'price' in b) expect(b.price).toBe(a.price);
    }
  });

  it('Soft Paws grows the fee with how much of the set the owner holds', () => {
    const rent = [10, 50, 150, 450, 625, 750];
    expect(softPawsFee(rent, 0, 1 / 3)).toBe(Math.round(10 * (SOFT_PAWS.lone + SOFT_PAWS.share / 3)));
    expect(softPawsFee(rent, 0, 1)).toBeLessThan(softPawsFee(rent, 1, 1));
    expect(softPawsFee(rent, 5, 1)).toBeLessThan(750);
    const s = newGame({ softPaws: true });
    const sia = indexOf(s, 'Siamese');
    Object.assign(s.props[sia], { owner: 'p1' });
    const one = rentFor(s, sia, 7);
    Object.assign(s.props[indexOf(s, 'Burmese')], { owner: 'p1' });
    expect(rentFor(s, sia, 7)).toBeGreaterThan(one);
  });

  it('Kibble Dividends pay on passing Zoomies! only when switched on', () => {
    for (const dividends of [false, true]) {
      const s = newGame({ dividends });
      Object.assign(s.props[indexOf(s, 'Alley Tabby')], { owner: 'p0' });
      Object.assign(s.props[indexOf(s, 'Tuxedo')], { owner: 'p0', houses: 2 });
      expect(kibbleFor(s, 'p0')).toBe(dividends ? 2 * KIBBLE.perCat + 2 * KIBBLE.perBed : 0);
      P(s, 'p0').pos = 35;
      const after = rollTo(s, 4);
      const bonus = 200 + (dividends ? 2 * KIBBLE.perCat + 2 * KIBBLE.perBed : 0);
      expect(P(after, 'p0').cash).toBe(1500 + bonus - 200); // lands on Vet Visit for 200
    }
  });
});
