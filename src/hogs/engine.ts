import { HOGS, HOG_CARDS, type FamilyId, type HogCardDef, type HogCardId } from '../config';
import type { CardRef, HogAction, HogEvent, HogState, PlayerState, Side, Unit } from './types';

const HIDDEN: HogCardDef = { name: '', short: '', family: 'zoomies', type: 'action', copies: 0, energy: 0, strength: 0, pull: 0, text: '' };
export const CARD_IDS = Object.keys(HOG_CARDS) as HogCardId[];
export const card = (id: CardRef): HogCardDef => (id === 'hidden' ? HIDDEN : HOG_CARDS[id]);
const CATS = new Set<CardRef>(CARD_IDS.filter((id) => ['cat', 'boss'].includes(card(id).type)));
export const isCat = (id: CardRef) => CATS.has(id);
export const foe = (side: Side): Side => (side === 0 ? 1 : 0);

/** Why an action isn't allowed right now. Words for these are in TEXT.hogs.why. */
export type Why = 'notNow' | 'energy' | 'full' | 'placed' | 'target' | 'fresh' | 'tired' | 'stunned' | 'cantPull' | 'noPull' | 'guard' | 'locked' | 'soon' | 'oneAtATime' | 'trapPlay' | 'noCats';

// ---------------------------------------------------------------------------
// Setting up
// ---------------------------------------------------------------------------

/** Shuffles in place. */
export function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function deckOf(families: readonly FamilyId[]): HogCardId[] {
  return families.flatMap((f) => CARD_IDS.filter((id) => card(id).family === f && card(id).type !== 'boss').flatMap((id) => Array<HogCardId>(card(id).copies).fill(id)));
}
export const bossOf = (family: FamilyId) => CARD_IDS.find((id) => card(id).family === family && card(id).type === 'boss')!;

export function emptyPlayer(families: [FamilyId, FamilyId], deck: HogCardId[]): PlayerState {
  return {
    families,
    hand: [],
    deck,
    discard: [],
    field: [],
    bosses: families.map((f) => ({ card: bossOf(f), unlocked: false, played: false })),
    energy: 0,
    places: 0,
    freeCats: 0,
    noPull: false,
    allOut: false,
  };
}

/** decks: ready-ordered decks (top card last), for the tutorial. Shuffled ones are made when left out. */
export function newMatch(families: [[FamilyId, FamilyId], [FamilyId, FamilyId]], rng: () => number, decks?: [HogCardId[], HogCardId[]]): HogState {
  const make = (i: Side) => emptyPlayer(families[i], decks ? [...decks[i]] : shuffle(deckOf(families[i]), rng));
  const s: HogState = {
    players: [make(0), make(1)],
    turn: 0,
    round: 1,
    turnNo: 1,
    blanket: 0,
    phase: 'main',
    waiting: 0,
    pulling: [],
    pullMod: 0,
    pullStopped: false,
    pullTurned: false,
    chain: [],
    winner: null,
    nextUid: 1,
    seq: 0,
    events: [],
  };
  draw(s, 0, HOGS.openingHand[0]);
  draw(s, 1, HOGS.openingHand[1]);
  startTurn(s);
  return s;
}

export function clone(s: HogState): HogState {
  const p = (x: PlayerState): PlayerState => ({
    ...x,
    hand: x.hand.slice(),
    deck: x.deck.slice(),
    discard: x.discard.slice(),
    field: x.field.map((u) => ({ ...u })),
    bosses: x.bosses.map((b) => ({ ...b })),
  });
  return { ...s, players: [p(s.players[0]), p(s.players[1])], pulling: s.pulling.slice(), chain: s.chain.slice(), events: s.events.slice() };
}

// ---------------------------------------------------------------------------
// Reading the table
// ---------------------------------------------------------------------------

export const catsOf = (p: PlayerState) => p.field.filter((u) => u.up);
export const findUnit = (p: PlayerState, uid: number | undefined) => p.field.find((u) => u.uid === uid);
const discardedCats = (p: PlayerState) => p.discard.reduce((n, id) => n + (isCat(id) ? 1 : 0), 0);
/** Steps the blanket has come toward this player (negative when behind). */
export const leadOf = (s: HogState, side: Side) => (side === 0 ? s.blanket : -s.blanket);

/** A cat's strength right now. */
export function strengthOf(s: HogState, side: Side, u: Unit): number {
  const p = s.players[side];
  let n = card(u.card).strength;
  if (u.card === 'mimi') n += catsOf(p).filter((v) => v !== u).length;
  if (u.card === 'dot') n += Math.min(HOGS.dotMax, discardedCats(p));
  if (u.card !== 'marigold') for (const v of p.field) if (v.up && v.card === 'marigold') n += HOGS.marigoldBonus;
  return n;
}
/** Strength when this cat is the one being attacked. */
export const defenseOf = (s: HogState, side: Side, u: Unit) => strengthOf(s, side, u) + (u.card === 'laundry' ? HOGS.louDefense : 0);

function strongest(s: HogState, side: Side, units: Unit[]): Unit | undefined {
  let best: Unit | undefined;
  let top = -1;
  for (const u of units) {
    const n = strengthOf(s, side, u);
    if (n > top) {
      top = n;
      best = u;
    }
  }
  return best;
}

/** What it costs to play a card from the hand right now. */
export const costOf = (p: PlayerState, id: CardRef) => (card(id).type === 'cat' && card(id).energy === 1 && p.freeCats > 0 ? 0 : card(id).energy);

export function whyNotAttack(s: HogState, side: Side, u: Unit): Why | null {
  const p = s.players[side];
  if (s.phase !== 'main' || s.turn !== side || !u.up) return 'notNow';
  if (u.stunned) return 'stunned';
  if (u.attacked) return 'tired';
  if (u.fresh && !p.allOut) return 'fresh';
  return null;
}

export function whyNotPull(s: HogState, side: Side, u: Unit): Why | null {
  const p = s.players[side];
  if (s.phase !== 'main' || s.turn !== side || !u.up) return 'notNow';
  if (card(u.card).pull === 0) return 'cantPull';
  if (u.stunned) return 'stunned';
  if (p.noPull) return 'noPull';
  if (u.attacked && u.card !== 'turbo' && !p.allOut) return 'tired';
  return null;
}

export const pullers = (s: HogState) => s.players[s.turn].field.filter((u) => !whyNotPull(s, s.turn, u));

/** Steps the other player's cats take off a pull by this side. */
export function pullBlock(s: HogState, side: Side): number {
  let n = 0;
  for (const u of s.players[foe(side)].field) if (u.up) n += u.card === 'duchess' ? HOGS.duchessBlock : u.card === 'door' ? HOGS.doorBlock : 0;
  return n;
}

/** Steps a pull with these cats would move, if the other player doesn't answer. */
export function pullSize(s: HogState, side: Side, uids: number[]): number {
  const n = s.players[side].field.reduce((sum, u) => sum + (uids.includes(u.uid) ? card(u.card).pull : 0), 0);
  return Math.max(0, n - pullBlock(s, side));
}

/** Which kind of target a card needs when played, if any. */
export function targetsFor(s: HogState, side: Side, id: CardRef): { own?: number[]; foe?: number[] } | null {
  const mine = catsOf(s.players[side]).filter((u) => u.card !== 'mossy').map((u) => u.uid);
  const them = s.players[foe(side)];
  const theirs = catsOf(them).filter((u) => u.card !== 'mossy').map((u) => u.uid);
  if (id === 'laser') return { foe: theirs };
  if (id === 'milk') return { own: mine };
  if (id === 'lullaby') return { own: mine, foe: theirs };
  if (id === 'tipper') {
    const down = them.field.filter((u) => !u.up).map((u) => u.uid);
    return down.length > 1 ? { foe: down } : null;
  }
  if (id === 'domino') {
    const weaker = dominoTargets(s, side);
    return weaker.length > 1 ? { foe: weaker } : null;
  }
  return null;
}

function dominoTargets(s: HogState, side: Side): number[] {
  const p = s.players[side];
  if (p.field.length + 1 >= HOGS.spots) return [];
  const power = card('domino').strength + catsOf(p).filter((u) => u.card === 'marigold').length * HOGS.marigoldBonus;
  return catsOf(s.players[foe(side)])
    .filter((u) => strengthOf(s, foe(side), u) < power)
    .map((u) => u.uid);
}

/** Face-down cards that could answer right now. */
export function answers(s: HogState, side: Side): Unit[] {
  if (s.waiting !== side) return [];
  return s.players[side].field.filter((u) => {
    if (u.up) return false;
    if (s.phase === 'answer') return isCat(u.card) || card(u.card).type === 'pullTrap';
    return s.phase === 'reply' && card(u.card).type === 'cancelTrap';
  });
}

/** How far along a boss card's goal is. */
export function goalProgress(s: HogState, side: Side, id: HogCardId): { have: number; need: number } | null {
  const p = s.players[side];
  switch (id) {
    case 'duchess':
      return { have: catsOf(p).reduce((n, u) => n + strengthOf(s, side, u), 0), need: HOGS.goals.strength };
    case 'marigold':
      return { have: catsOf(p).length, need: HOGS.goals.cats };
    case 'domino':
      return { have: p.field.filter((u) => !u.up).length, need: HOGS.goals.faceDown };
    case 'loaf':
      return { have: discardedCats(p), need: HOGS.goals.discarded };
    default:
      return null;
  }
}

/** Checks an action. Returns null when it's allowed. */
export function check(s: HogState, side: Side, a: HogAction): Why | null {
  const p = s.players[side];
  const q = s.players[foe(side)];
  if (s.phase === 'over' || s.waiting !== side) return 'notNow';
  if (s.phase === 'discard') return a.t === 'toss' && p.hand[a.hand] ? null : 'notNow';
  if (s.phase === 'answer' || s.phase === 'reply') {
    if (a.t === 'pass') return null;
    if (a.t !== 'answer') return 'notNow';
    const u = answers(s, side).find((x) => x.uid === a.uid);
    if (!u) return 'notNow';
    if (s.phase === 'answer' && isCat(u.card)) return a.target !== undefined && s.pulling.includes(a.target) && findUnit(q, a.target) ? null : 'target';
    return null;
  }
  const room = p.field.length < HOGS.spots;
  switch (a.t) {
    case 'place':
      if (!p.hand[a.hand]) return 'notNow';
      if (p.places < 1) return 'placed';
      return room ? null : 'full';
    case 'play': {
      const id = p.hand[a.hand];
      if (!id) return 'notNow';
      const type = card(id).type;
      if (type !== 'cat' && type !== 'action') return 'trapPlay';
      if (type === 'cat' && !room) return 'full';
      if (p.energy < costOf(p, id)) return 'energy';
      const need = targetsFor(s, side, id);
      if (need?.own && !need.own.length) return 'noCats';
      if (need?.foe && !need.foe.length) return 'noCats';
      if (need?.own && !need.own.includes(a.own ?? -1)) return 'target';
      if (need?.foe && !need.foe.includes(a.target ?? -1)) return 'target';
      return null;
    }
    case 'sid':
      if (!p.discard.includes('sid')) return 'notNow';
      if (!room) return 'full';
      return p.energy < HOGS.sidCost ? 'energy' : null;
    case 'boss': {
      const b = p.bosses[a.index];
      if (!b || b.played) return 'notNow';
      if (!b.unlocked) return 'locked';
      if (!room) return 'full';
      if (p.energy < HOGS.bossCost) return 'energy';
      const need = targetsFor(s, side, b.card);
      return need?.foe && !need.foe.includes(a.target ?? -1) ? 'target' : null;
    }
    case 'flip': {
      const u = findUnit(p, a.uid);
      if (!u || u.up || !isCat(u.card)) return 'notNow';
      if (u.since >= s.turnNo) return 'soon';
      const need = targetsFor(s, side, u.card);
      return need?.foe && !need.foe.includes(a.target ?? -1) ? 'target' : null;
    }
    case 'attack': {
      const from = p.field.filter((u) => a.from.includes(u.uid));
      const to = findUnit(q, a.to);
      if (!to || !from.length || from.length !== a.from.length) return 'target';
      for (const u of from) {
        const why = whyNotAttack(s, side, u);
        if (why) return why;
      }
      if (!to.up) return from.length > 1 ? 'oneAtATime' : null;
      return to.card !== 'bram' && catsOf(q).some((u) => u.card === 'bram') ? 'guard' : null;
    }
    case 'pull': {
      const ready = pullers(s).map((u) => u.uid);
      return new Set(a.from).size === a.from.length && a.from.every((x) => ready.includes(x)) ? null : 'notNow';
    }
    default:
      return 'notNow';
  }
}

// ---------------------------------------------------------------------------
// Changing the table
// ---------------------------------------------------------------------------

/** Set to true while the computer plays matches in its head, to skip writing the story down. */
let quiet = false;
export function quietly<T>(run: () => T): T {
  const was = quiet;
  quiet = true;
  try {
    return run();
  } finally {
    quiet = was;
  }
}

function tell(s: HogState, e: HogEvent) {
  s.seq++;
  if (quiet) return;
  s.events.push({ id: s.seq, e });
  if (s.events.length > HOGS.eventLimit) s.events.splice(0, s.events.length - HOGS.eventLimit);
}

function draw(s: HogState, side: Side, n: number, behind = false) {
  const p = s.players[side];
  const got = Math.min(n, p.deck.length);
  for (let i = 0; i < got; i++) p.hand.push(p.deck.pop()!);
  if (got) tell(s, { k: 'draw', side, n: got, ...(behind ? { behind } : {}) });
}

function move(s: HogState, side: Side, n: number, why?: HogCardId) {
  if (n <= 0 || s.winner !== null) return;
  const max = HOGS.blanketToWin;
  s.blanket = Math.max(-max, Math.min(max, s.blanket + (side === 0 ? n : -n)));
  tell(s, { k: 'move', side, n, blanket: s.blanket, ...(why ? { card: why } : {}) });
  if (Math.abs(s.blanket) >= max) finish(s, s.blanket > 0 ? 0 : 1);
}

function finish(s: HogState, winner: Side | 'tie') {
  s.winner = winner;
  s.phase = 'over';
  tell(s, { k: 'over', winner });
}

function enter(s: HogState, side: Side, id: CardRef, up: boolean, owner = side): Unit {
  const u: Unit = { uid: s.nextUid++, card: id, up, fresh: true, attacked: false, stunned: 0, since: s.turnNo, seen: false, owner };
  s.players[side].field.push(u);
  return u;
}

function leave(p: PlayerState, u: Unit) {
  p.field.splice(p.field.indexOf(u), 1);
}

type Moment = 'start' | 'pulled' | 'any';
function checkGoals(s: HogState, side: Side, moment: Moment = 'any', steps = 0) {
  for (const b of s.players[side].bosses) {
    if (b.unlocked) continue;
    const g = goalProgress(s, side, b.card);
    const ok = b.card === 'biscuit' ? moment === 'pulled' && steps >= HOGS.goals.pull : g !== null && g.have >= g.need && (b.card === 'loaf' || moment === 'start');
    if (!ok) continue;
    b.unlocked = true;
    tell(s, { k: 'goal', side, card: b.card });
  }
}

/** Sends a card in play to the discard pile. Bosses leave the match. */
function out(s: HogState, side: Side, u: Unit) {
  const p = s.players[side];
  if (!p.field.includes(u) || u.card === 'hidden') return;
  leave(p, u);
  tell(s, { k: 'out', side, card: u.card, uid: u.uid });
  if (card(u.card).type !== 'boss') s.players[u.owner].discard.push(u.card);
  if (u.card === 'nora' && u.up) draw(s, u.owner, 1);
  checkGoals(s, u.owner);
}

/** Brings back the strongest discarded cats, while there's room. */
function bringBack(s: HogState, side: Side, count: number) {
  const p = s.players[side];
  for (let k = 0; k < count && p.field.length < HOGS.spots; k++) {
    let best = -1;
    p.discard.forEach((id, i) => {
      if (isCat(id) && (best < 0 || card(id).strength >= card(p.discard[best]).strength)) best = i;
    });
    if (best < 0) return;
    const [id] = p.discard.splice(best, 1);
    enter(s, side, id, true);
    tell(s, { k: 'back', side, card: id, to: 'field' });
  }
}

function stun(s: HogState, side: Side, u: Unit, turns: number) {
  u.stunned = Math.max(u.stunned, turns);
  tell(s, { k: 'stun', side, uid: u.uid, card: u.card as HogCardId });
}

/** "When played" effects, which also happen when a face-down cat turns face-up. */
function arrive(s: HogState, side: Side, u: Unit, target: number | undefined, foesTurn: boolean) {
  const p = s.players[side];
  const other = foe(side);
  const q = s.players[other];
  switch (u.card) {
    case 'skid':
      move(s, side, 1, 'skid');
      break;
    case 'keyboard': {
      const big = strongest(s, other, catsOf(q));
      if (big) stun(s, other, big, 1);
      break;
    }
    case 'pip':
      if (!foesTurn) p.freeCats++;
      break;
    case 'nellie':
      if (catsOf(p).length >= 3) draw(s, side, 1);
      break;
    case 'miso': {
      const down = q.field.filter((v) => !v.up);
      for (const v of down) v.seen = true;
      if (down.length) tell(s, { k: 'peek', side });
      break;
    }
    case 'tipper': {
      const down = q.field.filter((v) => !v.up);
      const t = down.find((v) => v.uid === target) ?? down[0];
      if (t) {
        leave(q, t);
        s.players[t.owner].hand.push(t.card);
        tell(s, { k: 'bounce', side: other, uid: t.uid });
      }
      break;
    }
    case 'nigel':
      if (foesTurn) move(s, side, HOGS.nigelPull, 'nigel');
      break;
    case 'earl': {
      const i = p.discard.findLastIndex((id) => isCat(id));
      if (i >= 0) {
        const [id] = p.discard.splice(i, 1);
        p.hand.push(id);
        tell(s, { k: 'back', side, card: id, to: 'hand' });
      }
      break;
    }
    case 'domino': {
      const t = findUnit(q, target);
      if (t?.up && p.field.length < HOGS.spots && strengthOf(s, other, t) < strengthOf(s, side, u)) {
        leave(q, t);
        Object.assign(t, { fresh: true, stunned: 0, attacked: false });
        p.field.push(t);
        tell(s, { k: 'steal', side, uid: t.uid, card: t.card as HogCardId });
      }
      break;
    }
    case 'loaf':
      bringBack(s, side, HOGS.loafWakes);
      break;
  }
  checkGoals(s, side);
}

function fight(s: HogState, side: Side, from: Unit[], to: Unit) {
  const other = foe(side);
  const a = from.reduce((n, u) => n + strengthOf(s, side, u), 0);
  const b = defenseOf(s, other, to);
  tell(s, { k: 'attack', side, from: from.map((u) => u.uid), to: to.uid, cards: from.map((u) => u.card as HogCardId), target: to.card as HogCardId, a, b });
  const climber = from.some((u) => u.card === 'curtain');
  if (a >= b) out(s, other, to);
  if (a <= b) for (const u of from) out(s, side, u);
  if (a > b && climber) move(s, side, 1, 'curtain');
}

function startTurn(s: HogState) {
  const side = s.turn;
  const p = s.players[side];
  const first = s.turnNo === 1;
  tell(s, { k: 'turn', side, round: s.round });
  checkGoals(s, side, 'start');
  for (const u of p.field) {
    u.fresh = false;
    u.attacked = false;
  }
  const behind = leadOf(s, side) <= -HOGS.behindBy;
  draw(s, side, (first ? HOGS.firstTurnDraw : HOGS.drawPerTurn) + (behind ? HOGS.behindDraw : 0), behind);
  Object.assign(p, { energy: first ? HOGS.firstTurnEnergy : HOGS.energyPerTurn, places: 1, freeCats: 0, noPull: false, allOut: false });
  s.phase = 'main';
  s.waiting = side;
}

function endTurn(s: HogState) {
  if (s.winner !== null) return;
  const p = s.players[s.turn];
  for (const u of p.field) if (u.stunned) u.stunned--;
  Object.assign(s, { pulling: [], pullMod: 0, pullStopped: false, pullTurned: false, chain: [] });
  if (p.hand.length > HOGS.handLimit) {
    s.phase = 'discard';
    s.waiting = s.turn;
    return;
  }
  nextTurn(s);
}

function nextTurn(s: HogState) {
  if (s.turn === 1) {
    s.round++;
    if (s.round > HOGS.rounds && (s.blanket !== 0 || s.round > HOGS.rounds + HOGS.tieRounds)) {
      finish(s, s.blanket > 0 ? 0 : s.blanket < 0 ? 1 : 'tie');
      return;
    }
  }
  s.turn = foe(s.turn);
  s.turnNo++;
  startTurn(s);
}

/** Works out the answer to a pull once nobody cancels any more. */
function resolveChain(s: HogState) {
  // Each cancel undoes the card right before it, so every second card from the end holds.
  const holds = (i: number) => (s.chain.length - i) % 2 === 1;
  s.chain.forEach((c, i) => {
    if (c.card === 'toofast' && holds(i) && c.side === s.turn) s.pullMod++;
  });
  const first = s.chain[0];
  const side = first.side;
  const p = s.players[side];
  const q = s.players[s.turn];
  const u = findUnit(p, first.uid);
  if (!holds(0)) {
    tell(s, { k: 'cancelled', side, card: first.card, uid: first.uid });
    if (u) {
      leave(p, u);
      s.players[u.owner].discard.push(first.card);
    }
  } else if (u) {
    u.up = true;
    u.seen = false;
    arrive(s, side, u, undefined, true);
    const target = findUnit(q, first.target);
    if (target && s.winner === null && p.field.includes(u)) fight(s, side, [u], target);
  } else if (first.card === 'sock') {
    s.pullTurned = true;
  } else if (first.card === 'boneless') {
    s.pullStopped = true;
    for (const v of q.field) if (s.pulling.includes(v.uid) && v.card !== 'mossy') stun(s, s.turn, v, 2);
  } else if (first.card === 'anchors') {
    move(s, side, catsOf(p).length, 'anchors');
  } else if (first.card === 'toe') {
    const big = strongest(s, s.turn, q.field.filter((v) => s.pulling.includes(v.uid) && v.card !== 'mossy'));
    if (big) out(s, s.turn, big);
  } else if (first.card === 'talk') {
    s.pullMod--;
    bringBack(s, side, 1);
  }
  checkGoals(s, side);
  resolvePull(s);
}

function resolvePull(s: HogState) {
  if (s.winner !== null) return;
  const side = s.turn;
  let n = s.players[side].field.reduce((sum, u) => sum + (s.pulling.includes(u.uid) && !u.stunned ? card(u.card).pull : 0), 0);
  if (n > 0) n += s.pullMod;
  n = s.pullStopped ? 0 : Math.max(0, n - pullBlock(s, side));
  tell(s, { k: 'pulled', side: s.pullTurned ? foe(side) : side, n });
  move(s, s.pullTurned ? foe(side) : side, n);
  if (!s.pullTurned) checkGoals(s, side, 'pulled', n);
  endTurn(s);
}

/** Plays an action into s. Only call it with actions that check() allows. */
export function play(s: HogState, a: HogAction) {
  const side = s.waiting;
  const other = foe(side);
  const p = s.players[side];
  const q = s.players[other];
  switch (a.t) {
    case 'toss': {
      const [id] = p.hand.splice(a.hand, 1) as HogCardId[];
      p.discard.push(id);
      tell(s, { k: 'toss', side, card: id });
      checkGoals(s, side);
      if (p.hand.length <= HOGS.handLimit) nextTurn(s);
      return;
    }
    case 'place': {
      const [id] = p.hand.splice(a.hand, 1);
      p.places--;
      const u = enter(s, side, id, false);
      tell(s, { k: 'place', side, uid: u.uid });
      return;
    }
    case 'sid': {
      p.energy -= HOGS.sidCost;
      p.discard.splice(p.discard.indexOf('sid'), 1);
      const u = enter(s, side, 'sid', true);
      tell(s, { k: 'play', side, card: 'sid', uid: u.uid });
      checkGoals(s, side);
      return;
    }
    case 'boss': {
      const b = p.bosses[a.index];
      const target = a.target ?? (b.card === 'domino' ? dominoTargets(s, side)[0] : undefined);
      p.energy -= HOGS.bossCost;
      b.played = true;
      const u = enter(s, side, b.card, true);
      tell(s, { k: 'play', side, card: b.card, uid: u.uid });
      arrive(s, side, u, target, false);
      return;
    }
    case 'play': {
      const id = p.hand[a.hand] as HogCardId;
      const cost = costOf(p, id);
      if (cost < card(id).energy) p.freeCats--;
      p.energy -= cost;
      p.hand.splice(a.hand, 1);
      if (isCat(id)) {
        const u = enter(s, side, id, true);
        tell(s, { k: 'play', side, card: id, uid: u.uid });
        arrive(s, side, u, a.target, false);
        return;
      }
      p.discard.push(id);
      tell(s, { k: 'play', side, card: id });
      playAction(s, side, id, a);
      return;
    }
    case 'flip': {
      const u = findUnit(p, a.uid)!;
      u.up = true;
      u.fresh = false;
      u.seen = false;
      tell(s, { k: 'flip', side, card: u.card as HogCardId, uid: u.uid });
      arrive(s, side, u, a.target, false);
      return;
    }
    case 'attack': {
      const from = p.field.filter((u) => a.from.includes(u.uid));
      const to = findUnit(q, a.to)!;
      for (const u of from) u.attacked = true;
      if (to.up) fight(s, side, from, to);
      else attackFaceDown(s, side, from[0], to);
      return;
    }
    case 'pull':
      Object.assign(s, { pulling: a.from.slice(), pullMod: 0, pullStopped: false, pullTurned: false, chain: [] });
      if (!a.from.length) {
        tell(s, { k: 'skip', side });
        endTurn(s);
        return;
      }
      tell(s, { k: 'pull', side, from: a.from.slice() });
      // Any face-down card gives the other player a pause, so the pause itself gives nothing away.
      if (q.field.some((u) => !u.up)) {
        s.phase = 'answer';
        s.waiting = other;
      } else resolvePull(s);
      return;
    case 'pass':
      if (s.phase === 'answer') resolvePull(s);
      else resolveChain(s);
      return;
    case 'answer': {
      const u = findUnit(p, a.uid)!;
      const id = u.card as HogCardId;
      s.chain.push({ side, uid: u.uid, card: id, target: a.target ?? 0 });
      u.seen = true;
      if (isCat(id)) tell(s, { k: 'flip', side, card: id, uid: u.uid });
      else {
        leave(p, u);
        s.players[u.owner].discard.push(id);
        tell(s, { k: 'trap', side, card: id, uid: u.uid });
      }
      if (q.field.some((v) => !v.up && !s.chain.some((c) => c.uid === v.uid))) {
        s.phase = 'reply';
        s.waiting = other;
      } else resolveChain(s);
    }
  }
}

function playAction(s: HogState, side: Side, id: HogCardId, a: Extract<HogAction, { t: 'play' }>) {
  const p = s.players[side];
  const other = foe(side);
  const q = s.players[other];
  switch (id) {
    case 'laser':
      stun(s, other, findUnit(q, a.target)!, 1);
      break;
    case 'sunny':
      draw(s, side, HOGS.sunnyDraw);
      p.noPull = true;
      break;
    case 'puddle':
      move(s, side, catsOf(p).length, 'puddle');
      break;
    case 'pile':
      p.allOut = true;
      break;
    case 'box':
      p.places += HOGS.boxPlaces;
      break;
    case 'milk':
      out(s, side, findUnit(p, a.own)!);
      draw(s, side, HOGS.milkDraw);
      break;
    case 'lullaby': {
      const theirs = findUnit(q, a.target)!;
      out(s, side, findUnit(p, a.own)!);
      out(s, other, theirs);
      break;
    }
  }
}

function attackFaceDown(s: HogState, side: Side, from: Unit, to: Unit) {
  const other = foe(side);
  const q = s.players[other];
  tell(s, { k: 'poke', side, from: from.uid, to: to.uid });
  for (const w of catsOf(q)) if (w.card === 'winnie') move(s, other, HOGS.winniePull, 'winnie');
  if (s.winner !== null) return;
  to.up = true;
  const id = to.card as HogCardId;
  if (isCat(id)) {
    tell(s, { k: 'flip', side: other, card: id, uid: to.uid });
    arrive(s, other, to, undefined, true);
    if (s.winner === null && q.field.includes(to) && s.players[side].field.includes(from)) fight(s, side, [from], to);
    return;
  }
  const works = id === 'belly' && from.card !== 'mossy';
  leave(q, to);
  s.players[to.owner].discard.push(id);
  tell(s, { k: 'trap', side: other, card: id, uid: to.uid, ...(works ? {} : { wasted: true }) });
  stun(s, side, from, 2);
  if (works) {
    out(s, side, from);
    move(s, other, HOGS.bellyPull, 'belly');
  }
}

// ---------------------------------------------------------------------------
// Hiding what a player shouldn't know
// ---------------------------------------------------------------------------

/**
 * The table as one player may see it: the other hand, both decks and unseen
 * face-down cards are blanked out. This is the only thing sent to a guest.
 */
export function viewFor(s: HogState, side: Side): HogState {
  const v = clone(s);
  const mine = v.players[side];
  const theirs = v.players[foe(side)];
  mine.deck = mine.deck.map(() => 'hidden');
  theirs.deck = theirs.deck.map(() => 'hidden');
  theirs.hand = theirs.hand.map(() => 'hidden');
  for (const u of theirs.field) if (!u.up && !u.seen) u.card = 'hidden';
  return v;
}
