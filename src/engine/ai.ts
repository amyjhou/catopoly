import { AI, RULES, type Difficulty } from '../config';
import {
  activePlayers,
  boardOf,
  buildCost,
  canBuild,
  canUnmortgage,
  currentPlayer,
  getPlayer,
  groupHasBuildings,
  groupSpaces,
  nextCashStep,
  own,
  ownsGroup,
  peerSpaces,
  priceOf,
  propsOf,
  rentFor,
  spaceAt,
  unmortgageCost,
} from './game';
import type { Action, AiProfile, GameState, Player, Trade } from './types';

/** Per-AI scratch memory the host keeps between moves (not part of game state). */
export interface AiMemo {
  proposedAt: Record<string, number>; // key `${pid}:${space}` -> round
  turnKey: string;
  tradedThisTurn: boolean;
  /** Beds added this turn. */
  builds: number;
  /** Round of its last own trade offer. */
  lastOffer: number;
}

export const newMemo = (): AiMemo => ({ proposedAt: {}, turnKey: '', tradedThisTurn: false, builds: 0, lastOffer: -99 });

type Rand = () => number;

// ---------------------------------------------------------------------------
// Skill, Elo and style
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = ([a, b]: readonly number[], t: number) => a + (b - a) * t;

/** Elo for a skill level, from the measured table. */
export function eloForSkill(t: number): number {
  const tab = AI.eloTable;
  t = clamp(t, tab[0][0], tab[tab.length - 1][0]);
  for (let k = 1; k < tab.length; k++) {
    const [t0, e0] = tab[k - 1];
    const [t1, e1] = tab[k];
    if (t <= t1) return e0 + ((e1 - e0) * (t - t0)) / (t1 - t0 || 1);
  }
  return tab[tab.length - 1][1];
}

/** Skill level for an Elo, from the measured table (clamped to its range). */
export function skillForElo(elo: number): number {
  const tab = AI.eloTable;
  elo = clamp(elo, tab[0][1], tab[tab.length - 1][1]);
  for (let k = 1; k < tab.length; k++) {
    const [t0, e0] = tab[k - 1];
    const [t1, e1] = tab[k];
    if (elo <= e1) return t0 + ((t1 - t0) * (elo - e0)) / (e1 - e0 || 1);
  }
  return 1;
}

export const eloRange = (): [number, number] => {
  const tab = AI.eloTable;
  const step = AI.eloStep;
  return [Math.floor(tab[0][1] / step) * step, Math.floor(tab[tab.length - 1][1] / step) * step];
};

const roundElo = (e: number) => Math.round(e / AI.eloStep) * AI.eloStep;

/** The settings an Easy, Normal or Hard cat starts with. */
export function presetProfile(d: Difficulty): AiProfile {
  return { elo: roundElo(eloForSkill(AI.presetSkill[d])), caution: 50, building: 50, trading: 50, bidding: 50 };
}

/** The preset closest to an Elo (for labels and think time). */
export function difficultyForElo(elo: number): Difficulty {
  let best: Difficulty = 'normal';
  let gap = Infinity;
  for (const d of AI.difficulties) {
    const g = Math.abs(presetProfile(d).elo - elo);
    if (g < gap) [best, gap] = [d, g];
  }
  return best;
}

/** True when a profile is exactly a preset (so the UI can show Easy/Normal/Hard as picked). */
export function matchingPreset(a: AiProfile): Difficulty | null {
  for (const d of AI.difficulties) {
    const p = presetProfile(d);
    if (p.elo === a.elo && p.caution === a.caution && p.building === a.building && p.trading === a.trading && p.bidding === a.bidding) return d;
  }
  return null;
}

/** Everything the AI's choices depend on, worked out from its rating and style. */
export interface AiParams {
  skill: number;
  mistakes: number;
  valueNoise: number;
  skipBuy: number;
  setBonus: number;
  tradeMargin: number;
  tradeEvery: number; // 0 = never offers
  tradeOffer: number;
  sweeten: boolean;
  reserve: number;
  dangerShare: number;
  bidCeiling: number;
  buildTarget: number;
  buildsPerTurn: number;
  /** Chance it pays its way out of the bath early when it can spare it. */
  payTub: number;
  tubCamp: boolean;
}

export function paramsFor(profile: AiProfile): AiParams {
  const t = skillForElo(profile.elo);
  // Style dials: 0-100 with 50 normal, as a multiplier around 1.
  const dial = (v: number, span: number) => 1 + ((clamp(v, 0, 100) - 50) / 50) * span;
  const tradeEvery = profile.trading <= 0 || t < AI.minTradeSkill ? 0 : Math.max(1, Math.round(lerp(AI.tradeEvery, t) / dial(profile.trading, 0.6)));
  return {
    skill: t,
    mistakes: lerp(AI.mistakes, t),
    valueNoise: lerp(AI.valueNoise, t),
    skipBuy: lerp(AI.skipBuy, t),
    setBonus: lerp(AI.setBonus, t),
    tradeMargin: lerp(AI.tradeMargin, t),
    tradeEvery,
    tradeOffer: lerp(AI.tradeOffer, t) * dial(profile.trading, 0.2),
    sweeten: t >= AI.sweetenSkill,
    reserve: lerp(AI.reserve, t) * dial(profile.caution, 0.9),
    dangerShare: lerp(AI.dangerShare, t) * dial(profile.caution, 0.6),
    bidCeiling: lerp(AI.bidCeiling, t) * dial(profile.bidding, 0.3),
    buildTarget: clamp(Math.round(lerp(AI.buildTarget, t) * dial(profile.building, 0.4)), 1, RULES.maxBeds + 1),
    buildsPerTurn: clamp(Math.round(lerp(AI.buildsPerTurn, t) * dial(profile.building, 0.6)), 1, 12),
    payTub: clamp(t / AI.tubSkill, 0, 1),
    tubCamp: t >= AI.tubCampSkill,
  };
}

/** The profile a player plays with (older saved games only have a difficulty). */
export const profileOf = (p: Pick<Player, 'difficulty' | 'ai'>): AiProfile => p.ai ?? presetProfile(p.difficulty);

const paramCache = new Map<string, AiParams>();
function paramsOf(p: Player): AiParams {
  const prof = profileOf(p);
  const key = `${prof.elo}|${prof.caution}|${prof.building}|${prof.trading}|${prof.bidding}`;
  let v = paramCache.get(key);
  if (!v) paramCache.set(key, (v = paramsFor(prof)));
  return v;
}

// ---------------------------------------------------------------------------
// Valuing things
// ---------------------------------------------------------------------------

/** How much a property is worth to `pid` if they held it. */
export function propValue(s: GameState, space: number, pid: string, P: Pick<AiParams, 'setBonus'>): number {
  const price = priceOf(s, space);
  const peers = peerSpaces(s, space);
  const mineAfter = peers.filter((i) => i === space || own(s, i).owner === pid).length;
  const bonus = P.setBonus;
  const d = spaceAt(s, space);
  if (d.kind === 'cat') {
    if (mineAfter === peers.length) return price * (1 + bonus);
    // Blocking: someone else holds all the others.
    const others = peers.filter((i) => i !== space).map((i) => own(s, i).owner);
    if (others.length && others.every((o) => o && o !== pid && o === others[0])) return price * (1 + bonus * 0.6);
    return price * (1 + (0.3 * (mineAfter - 1)) / peers.length);
  }
  // Nap spots and toys get better the more you hold.
  return price * (1 + 0.25 * (mineAfter - 1));
}

/** Penalty for handing `space` to `toPid` (does it finish their set?). */
function giftCost(s: GameState, space: number, toPid: string, P: AiParams): number {
  const peers = peerSpaces(s, space);
  const theirsAfter = peers.filter((i) => i === space || own(s, i).owner === toPid).length;
  if (spaceAt(s, space).kind === 'cat' && theirsAfter === peers.length) return priceOf(s, space) * P.setBonus * 1.6;
  return 0;
}

/** Cash to keep on hand: a fixed cushion plus a share of the worst visit fee it could land on. */
function reserveFor(s: GameState, p: Player, P: AiParams): number {
  let danger = 0;
  for (const [i, o] of Object.entries(s.props)) {
    if (!o.owner || o.owner === p.id || o.mortgaged) continue;
    danger = Math.max(danger, rentFor(s, +i, 7));
  }
  return P.reserve + Math.min(danger, AI.dangerCap) * P.dangerShare;
}

// ---------------------------------------------------------------------------
// Choosing a move
// ---------------------------------------------------------------------------

/** Decide the next action for AI player `pid`, or null if it has nothing to do right now. */
export function aiAction(s: GameState, pid: string, memo: AiMemo, rand: Rand = Math.random): Action | null {
  const p = getPlayer(s, pid);
  if (!p || p.bankrupt || p.kind !== 'ai' || s.phase === 'gameover') return null;
  const P = paramsOf(p);
  const careless = () => rand() < P.mistakes;

  // 1. Answer a trade offered to us.
  if (s.trade && s.trade.to === pid) return { type: 'respondTrade', accept: judgeTrade(s, s.trade, pid, P, rand) };

  // 2. Auctions.
  if (s.phase === 'auction' && s.auction && s.auction.bids[pid] === null) {
    return { type: 'bid', amount: chooseBid(s, p, s.auction.space, P, rand, careless()) };
  }

  // 3. Debts.
  if (s.phase === 'debt' && s.debt?.player === pid) return raiseCash(s, p, s.debt.amount);

  if (currentPlayer(s).id !== pid) return null;

  const key = `${s.round}:${s.turn}`;
  if (memo.turnKey !== key) {
    memo.turnKey = key;
    memo.tradedThisTurn = false;
    memo.builds = 0;
  }

  if (s.phase === 'buy') {
    const space = p.pos;
    const price = priceOf(s, space);
    if (p.cash < price) return { type: 'decline' };
    if (careless()) return rand() < 0.5 && p.cash - price >= 0 ? { type: 'buy' } : { type: 'decline' };
    if (rand() < P.skipBuy) return { type: 'decline' };
    const value = propValue(s, space, pid, P);
    const reserve = reserveFor(s, p, P);
    const keyBuy = value > price * 1.3;
    if (p.cash - price >= reserve || (keyBuy && p.cash - price >= reserve * 0.4)) return { type: 'buy' };
    return { type: 'decline' };
  }

  if (s.phase === 'roll' || s.phase === 'end') {
    const manage = manageProperties(s, p, P, memo, rand);
    if (manage) return manage;

    if (!memo.tradedThisTurn && !s.trade && P.tradeEvery > 0 && s.phase === 'roll') {
      memo.tradedThisTurn = true;
      if (s.round - memo.lastOffer >= P.tradeEvery) {
        const t = findTrade(s, p, P, memo);
        if (t) {
          memo.lastOffer = s.round;
          return { type: 'proposeTrade', trade: t };
        }
      }
    }
    // Wait for an answer to our own trade before moving on.
    if (s.trade && s.trade.from === pid) return null;

    if (s.phase === 'roll') {
      if (p.inTub) {
        if (careless()) return rand() < 0.5 && p.cash >= RULES.tubFee ? { type: 'payTub' } : { type: 'roll' };
        const camp = P.tubCamp && s.round >= AI.tubCampAfterRound && opponentsBuilt(s, pid);
        if (!camp) {
          if (p.skipCards > 0) return { type: 'useCard' };
          if (rand() < P.payTub && p.cash - RULES.tubFee >= reserveFor(s, p, P) && s.round < AI.tubCampAfterRound) return { type: 'payTub' };
        }
      }
      return { type: 'roll' };
    }
    return { type: 'endTurn' };
  }
  return null;
}

function opponentsBuilt(s: GameState, pid: string): boolean {
  return Object.values(s.props).some((o) => o.owner && o.owner !== pid && o.houses > 0);
}

function chooseBid(s: GameState, p: Player, space: number, P: AiParams, rand: Rand, careless: boolean): number {
  const price = priceOf(s, space);
  const reserve = reserveFor(s, p, P);
  const budget = p.cash - reserve * 0.5;
  if (budget <= 0) return 0;
  let bid: number;
  if (careless) bid = price * (0.3 + rand() * 0.5);
  else {
    const value = propValue(s, space, p.id, P) * (1 + P.valueNoise * (rand() * 2 - 1));
    const [base, spread] = AI.bidShade;
    bid = Math.min(value, price * P.bidCeiling) * (base + rand() * spread);
  }
  return Math.max(0, Math.min(Math.floor(budget), Math.round(bid)));
}

/** Build, unmortgage, etc. when there is spare cash. Returns one action at a time. */
function manageProperties(s: GameState, p: Player, P: AiParams, memo: AiMemo, rand: Rand): Action | null {
  // A careless cat sometimes just forgets.
  if (rand() < P.mistakes) return null;
  const reserve = reserveFor(s, p, P);

  // Unmortgage set pieces first.
  for (const i of propsOf(s, p.id)) {
    const o = own(s, i);
    if (o.mortgaged && canUnmortgage(s, p.id, i) && p.cash - unmortgageCost(s, i) >= reserve * 2) return { type: 'unmortgage', space: i };
  }
  // Build a few beds a turn at most, evenly, on completed sets, best value first, and never below the reserve.
  if (memo.builds >= P.buildsPerTurn) return null;
  const target = P.buildTarget;
  const groups = boardOf(s).groups.filter((g) => ownsGroup(s, p.id, g));
  groups.sort((a, b) => buildCost(s, groupSpaces(s, a)[0]) - buildCost(s, groupSpaces(s, b)[0]));
  // Build up to 3 beds everywhere first (the best value), then go higher.
  for (const cap of [Math.min(3, target), target]) {
    for (const g of groups) {
      const spaces = groupSpaces(s, g).filter((i) => canBuild(s, p.id, i) && own(s, i).houses < cap);
      spaces.sort((a, b) => own(s, a).houses - own(s, b).houses);
      const i = spaces[0];
      if (i !== undefined && p.cash - buildCost(s, i) >= reserve) {
        memo.builds++;
        return { type: 'build', space: i };
      }
    }
  }
  return null;
}

/** Sell or mortgage one thing (same order as Treat Scramble), pay, or give up. */
function raiseCash(s: GameState, p: Player, amount: number): Action {
  if (p.cash >= amount) return { type: 'payDebt' };
  const step = nextCashStep(s, p.id);
  return step ?? { type: 'bankrupt' };
}

/** Would this trade leave us better off? Never says yes to giving something for nothing. */
export function judgeTrade(s: GameState, t: Trade, pid: string, P: AiParams, rand: Rand = Math.random): boolean {
  const other = t.from;
  const me = getPlayer(s, pid)!;
  if (me.cash + t.giveCash - t.getCash < 0) return false;
  const receives = t.giveCash > 0 || t.giveProps.length > 0 || t.giveCards > 0;
  const gives = t.getCash > 0 || t.getProps.length > 0 || t.getCards > 0;
  if (!receives) return false;
  if (!gives) return true;
  // A less skilled cat misjudges what cats are worth, but always counts treats right.
  const fuzz = () => 1 + P.valueNoise * (rand() * 2 - 1);
  let gain = t.giveCash - t.getCash;
  for (const i of t.giveProps) gain += propValue(s, i, pid, P) * fuzz();
  for (const i of t.getProps) gain -= (propValue(s, i, other, P) * 0.5 + priceOf(s, i) * 0.5) * fuzz() + giftCost(s, i, other, P);
  gain += (t.giveCards - t.getCards) * RULES.tubFee;
  return gain > P.tradeMargin;
}

/** Look for a trade that completes one of our sets. */
function findTrade(s: GameState, p: Player, P: AiParams, memo: AiMemo): Omit<Trade, 'id' | 'from'> | null {
  const reserve = reserveFor(s, p, P);
  for (const g of boardOf(s).groups) {
    const spaces = groupSpaces(s, g);
    const mine = spaces.filter((i) => own(s, i).owner === p.id);
    const missing = spaces.filter((i) => own(s, i).owner !== p.id);
    if (missing.length !== 1 || mine.length === 0) continue;
    const want = missing[0];
    const holder = own(s, want).owner;
    if (!holder || groupHasBuildings(s, want)) continue;
    const them = getPlayer(s, holder);
    if (!them || them.bankrupt) continue;
    const memoKey = `${holder}:${want}`;
    const last = memo.proposedAt[memoKey];
    if (last !== undefined && s.round - last < P.tradeEvery * 2) continue;
    memo.proposedAt[memoKey] = s.round;

    // Sweeten with a property that is useless to us and doesn't finish one of their sets.
    const sweetener = propsOf(s, p.id).find(
      (i) => i !== want && !spaces.includes(i) && !groupHasBuildings(s, i) && giftCost(s, i, holder, P) === 0 && propValue(s, i, p.id, P) <= priceOf(s, i) * 1.05,
    );
    const price = priceOf(s, want);
    let cash = Math.round(price * P.tradeOffer);
    const giveProps: number[] = [];
    if (sweetener !== undefined && P.sweeten) {
      giveProps.push(sweetener);
      cash = Math.max(0, cash - priceOf(s, sweetener));
    }
    cash = Math.floor(Math.min(cash, Math.max(0, p.cash - reserve)));
    if (cash < price * 0.8 && !giveProps.length) continue;
    return { to: holder, giveProps, getProps: [want], giveCash: cash, getCash: 0, giveCards: 0, getCards: 0 };
  }
  return null;
}

/** All AI players who have something to do right now, in a stable order. */
export function aiPlayersWithWork(s: GameState): string[] {
  const out: string[] = [];
  for (const p of activePlayers(s)) {
    if (p.kind !== 'ai') continue;
    if (s.trade?.to === p.id) out.push(p.id);
    else if (s.phase === 'auction' && s.auction?.bids[p.id] === null) out.push(p.id);
    else if (s.phase === 'debt' && s.debt?.player === p.id) out.push(p.id);
    else if (currentPlayer(s).id === p.id && !(s.trade && s.trade.from === p.id)) out.push(p.id);
  }
  return out;
}
