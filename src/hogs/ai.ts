import { HOGS, HOG_CARDS, type Difficulty } from '../config';
import { answers, card, catsOf, check, clone, defenseOf, findUnit, foe, isCat, leadOf, play, pullBlock, pullers, quietly, shuffle, strengthOf, targetsFor, whyNotAttack } from './engine';
import type { CardRef, HogAction, HogState, PlayerState, Side, Unit } from './types';

/** How much the computer values things, in blanket steps. Tuned with simulated matches. */
const WORTH = {
  cat: 1.1,
  strength: 0.38,
  pull: 1.1,
  card: 0.88,
  placed: 1,
  placedCat: 0.64,
  trap: 2.1,
  bluff: 0.25,
  unknownPlaced: 2.2,
  boss: 2.2,
  discardedCat: 0.15,
  stunned: 0.9,
  nextPull: 0.85,
  danger: 5,
};
const SPECIAL: Partial<Record<CardRef, number>> = { door: 0.4, bram: 0.4, duchess: 1, laundry: 0.5, marigold: 0.6 };
type Settings = (typeof HOGS.ai)[Difficulty];

function handWorth(hand: CardRef[]): number {
  let n = 0;
  for (const id of hand) {
    const c = card(id);
    n += c.type === 'cat' ? 0.62 + 0.07 * c.strength + (c.pull - 1) * 0.2 : c.type === 'action' ? 0.85 : 0.9;
  }
  return n;
}

function catWorth(s: HogState, side: Side, u: Unit): number {
  return WORTH.cat + WORTH.strength * strengthOf(s, side, u) + Math.max(0, card(u.card).pull - 1) * WORTH.pull + (SPECIAL[u.card] ?? 0) - (u.stunned ? WORTH.stunned : 0);
}

function placedWorth(id: CardRef): number {
  const c = card(id);
  if (isCat(id)) return WORTH.cat + WORTH.strength * c.strength + WORTH.placedCat;
  return c.type === 'action' ? WORTH.bluff : WORTH.trap;
}

/** Steps this side could still pull this turn, or would pull next turn. */
function possiblePull(s: HogState, side: Side): number {
  const cats = s.phase === 'main' && s.turn === side ? pullers(s) : s.players[side].field.filter((u) => u.up && !u.stunned);
  return Math.max(0, cats.reduce((n, u) => n + card(u.card).pull, 0) - pullBlock(s, side));
}

function bossWorth(s: HogState, side: Side, me: Side): number {
  const p = s.players[side];
  let n = 0;
  for (const b of p.bosses) {
    if (b.played) continue;
    if (b.unlocked) n += WORTH.boss;
    else if (b.card === 'loaf') n += WORTH.discardedCat * p.discard.filter(isCat).length;
    else if (b.card === 'marigold') n += 0.15 * catsOf(p).length;
    else if (b.card === 'domino' && side === me) n += 0.3 * Math.min(3, p.field.filter((u) => !u.up).length);
    else if (b.card === 'duchess') n += 0.12 * Math.min(HOGS.goals.strength, catsOf(p).reduce((t, u) => t + strengthOf(s, side, u), 0));
  }
  return n;
}

/** How good the table looks to one player. */
export function judge(s: HogState, me: Side): number {
  if (s.winner !== null) return s.winner === 'tie' ? -5 : s.winner === me ? 1000 : -1000;
  const turnsLeft = Math.max(0, (HOGS.rounds - s.round) * 2) + (s.turn === 0 ? 2 : 1);
  // Cats and cards are worth less when there's little time left to use them.
  const tableTime = Math.min(1, turnsLeft / 6);
  const handTime = Math.min(1, turnsLeft / 5);
  const lead = leadOf(s, me);
  let v = lead * (1 + (turnsLeft < 6 ? (6 - turnsLeft) * 0.35 : 0));
  if (Math.abs(lead) >= 7) v += Math.sign(lead) * (Math.abs(lead) - 6) * 0.6;
  for (const side of [0, 1] as const) {
    const p = s.players[side];
    let n = 0;
    for (const u of p.field) n += tableTime * (u.up ? catWorth(s, side, u) : side === me ? placedWorth(u.card) : WORTH.unknownPlaced);
    n += handTime * ((side === me ? handWorth(p.hand) : p.hand.length * WORTH.card) + bossWorth(s, side, me));
    v += side === me ? n : -n;
  }
  if (s.phase === 'main') {
    const n = possiblePull(s, s.turn);
    if (s.turn === me) v += n * WORTH.nextPull + (lead + n >= HOGS.blanketToWin ? WORTH.danger : 0);
    else v -= n * WORTH.nextPull + (-lead + n >= HOGS.blanketToWin ? WORTH.danger * 3 : 0);
  }
  return v;
}

/** Replaces everything this player can't know with a random guess. */
export function imagine(s: HogState, me: Side, rng: () => number): HogState {
  const d = clone(s);
  const q = d.players[foe(me)];
  const secret = q.field.filter((u) => !u.up && !u.seen);
  const pool = shuffle([...q.hand, ...q.deck, ...secret.map((u) => u.card)], rng);
  for (const u of secret) {
    // People rarely place an action card face-down.
    let k = pool.length - 1;
    for (let i = 0; i < 4 && card(pool[k]).type === 'action' && rng() < 0.8; i++) k = Math.floor(rng() * pool.length);
    u.card = pool.splice(k, 1)[0];
  }
  q.hand = pool.splice(0, q.hand.length);
  q.deck = pool;
  shuffle(d.players[me].deck, rng);
  return d;
}

function subsets<T>(list: T[]): T[][] {
  return Array.from({ length: 1 << list.length }, (_, m) => list.filter((_x, i) => (m >> i) & 1));
}

/** Every sensible action for whoever is deciding. Leaves out attacks that are sure to lose. */
export function options(s: HogState): HogAction[] {
  const side = s.waiting;
  const p = s.players[side];
  const q = s.players[foe(side)];
  if (s.phase === 'over') return [];
  const firstOf = (id: CardRef, i: number) => p.hand.indexOf(id) === i;
  if (s.phase === 'discard') return p.hand.flatMap((id, hand) => (firstOf(id, hand) ? [{ t: 'toss' as const, hand }] : []));
  if (s.phase !== 'main') {
    const list: HogAction[] = [{ t: 'pass' }];
    for (const u of answers(s, side)) {
      if (isCat(u.card)) for (const target of s.pulling) list.push({ t: 'answer', uid: u.uid, target });
      else list.push({ t: 'answer', uid: u.uid });
    }
    return list;
  }
  const list: HogAction[] = [];
  const add = (a: HogAction) => {
    if (!check(s, side, a)) list.push(a);
  };
  p.hand.forEach((id, hand) => {
    if (!firstOf(id, hand)) return;
    add({ t: 'place', hand });
    const need = targetsFor(s, side, id);
    for (const own of need?.own ?? [undefined]) for (const target of need?.foe ?? [undefined]) add({ t: 'play', hand, own, target });
  });
  add({ t: 'sid' });
  p.bosses.forEach((b, index) => {
    for (const target of targetsFor(s, side, b.card)?.foe ?? [undefined]) add({ t: 'boss', index, target });
  });
  for (const u of p.field) if (!u.up) for (const target of targetsFor(s, side, u.card)?.foe ?? [undefined]) add({ t: 'flip', uid: u.uid, target });

  const ready = p.field.filter((u) => !whyNotAttack(s, side, u));
  for (const t of q.field) {
    if (!t.up) {
      for (const u of ready) add({ t: 'attack', from: [u.uid], to: t.uid });
      continue;
    }
    const need = defenseOf(s, foe(side), t);
    for (const group of subsets(ready)) {
      if (!group.length) continue;
      const each = group.map((u) => strengthOf(s, side, u));
      const sum = each.reduce((a, b) => a + b, 0);
      // Skip sure losses, groups with a cat too many, and big trades.
      if (sum < need || (group.length > 1 && sum - Math.min(...each) > need) || (group.length > 2 && sum === need)) continue;
      add({ t: 'attack', from: group.map((u) => u.uid), to: t.uid });
    }
  }
  for (const group of subsets(pullers(s))) list.push({ t: 'pull', from: group.map((u) => u.uid) });
  return list;
}

/** Plays out any answers with each side's best guess, until someone has a turn again. */
function settle(s: HogState, depth = 0) {
  while (s.winner === null && s.phase !== 'main') {
    const me = s.waiting;
    const list = options(s);
    let best = list[0];
    let top = -Infinity;
    if (list.length > 1)
      for (const a of list) {
        const c = clone(s);
        play(c, a);
        if (depth < 1) settle(c, depth + 1);
        else while (c.winner === null && (c.phase === 'answer' || c.phase === 'reply')) play(c, { t: 'pass' });
        const v = judge(c, me);
        if (v > top) {
          top = v;
          best = a;
        }
      }
    play(s, best);
  }
}

/** True when the result depends on cards this player can't see. */
function dependsOnLuck(s: HogState, a: HogAction): boolean {
  const q = s.players[foe(s.waiting)];
  if (a.t === 'pull') return a.from.length > 0 && q.field.some((u) => !u.up);
  if (a.t === 'attack') return !findUnit(q, a.to)?.up;
  return a.t === 'play' || a.t === 'flip' || a.t === 'boss';
}

function score(s: HogState, list: HogAction[], ai: Settings, rng: () => number): number[] {
  const me = s.waiting;
  const guesses = Array.from({ length: ai.samples }, () => imagine(s, me, rng));
  return list.map((a) => {
    const tries = dependsOnLuck(s, a) ? guesses.length : 1;
    let v = 0;
    for (let i = 0; i < tries; i++) {
      const c = clone(guesses[i]);
      play(c, a);
      settle(c);
      v += judge(c, me) / tries;
    }
    if (a.t === 'place') {
      const c = card(s.players[me].hand[a.hand]);
      if (c.type === 'action') v += rng() < ai.bluff ? 1.2 : -0.4;
      if (c.type === 'cat') v += c.energy >= 2 ? 0.1 : -0.25;
    }
    return v + (rng() - 0.5) * ai.noise;
  });
}

const FAST: Settings = { samples: 1, noise: 0.6, bluff: 0.1, lookahead: 0 };
const LOOK_TURNS = 2;
const LOOK_BEST = 4;

function pick(s: HogState, ai: Settings, rng: () => number): HogAction {
  let list = options(s);
  if (list.length === 1) return list[0];
  // Compare "pull with everyone" and "don't pull" first, and the ways to split a pull only if pulling wins.
  const pulls = list.filter((a) => a.t === 'pull');
  if (pulls.length > 2) list = [...list.filter((a) => a.t !== 'pull'), pulls[0], pulls[pulls.length - 1]];
  const points = score(s, list, ai, rng);
  const order = list.map((_, i) => i).sort((a, b) => points[b] - points[a]);
  let best = list[order[0]];
  if (ai.lookahead) best = list[lookAhead(s, list, points, order.slice(0, LOOK_BEST), ai, rng)];
  if (best.t !== 'pull' || pulls.length <= 2) return best;
  const p2 = score(s, pulls, ai, rng);
  return pulls[p2.indexOf(Math.max(...p2))];
}

/** Plays the best few choices a couple of turns ahead against random hidden cards. */
function lookAhead(s: HogState, list: HogAction[], points: number[], top: number[], ai: Settings, rng: () => number): number {
  if (top.length === 1) return top[0];
  const me = s.waiting;
  const total = top.map((i) => points[i] * 0.05 * ai.lookahead);
  const started = Date.now();
  // Slow phones get fewer looks ahead instead of a frozen screen.
  for (let m = 0; m < ai.lookahead && Date.now() - started < HOGS.aiMaxMs; m++) {
    const guess = imagine(s, me, rng);
    top.forEach((i, k) => {
      const c = clone(guess);
      play(c, list[i]);
      const until = s.turnNo + LOOK_TURNS;
      for (let n = 0; c.winner === null && c.turnNo < until && n < 80; n++) play(c, pick(c, FAST, rng));
      total[k] += Math.max(-25, Math.min(25, judge(c, me)));
    });
  }
  return top[total.indexOf(Math.max(...total))];
}

/** What the computer does next. It only uses what its player is allowed to see. */
export function hogAi(s: HogState, difficulty: Difficulty, rng: () => number = Math.random): HogAction {
  return quietly(() => pick(s, HOGS.ai[difficulty], rng));
}

/** Two different random families. */
export function randomFamilies(rng: () => number = Math.random): PlayerState['families'] {
  const all = [...new Set(Object.values(HOG_CARDS).map((c) => c.family))];
  const [a, b] = shuffle(all, rng);
  return [a, b];
}
