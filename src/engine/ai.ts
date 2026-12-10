import { AI, BOARD, RULES, type Difficulty } from '../config';
import {
  GROUP_SPACES,
  activePlayers,
  buildCost,
  canBuild,
  canMortgage,
  canSell,
  canUnmortgage,
  currentPlayer,
  getPlayer,
  groupHasBuildings,
  own,
  ownsGroup,
  peerSpaces,
  priceOf,
  propsOf,
  rentFor,
  unmortgageCost,
} from './game';
import type { Action, GameState, Player, Trade } from './types';

/** Per-AI scratch memory the host keeps between moves (not part of game state). */
export interface AiMemo {
  proposedAt: Record<string, number>; // key `${pid}:${space}` -> round
  turnKey: string;
  tradedThisTurn: boolean;
}

export const newMemo = (): AiMemo => ({ proposedAt: {}, turnKey: '', tradedThisTurn: false });

type Rand = () => number;

/** How much a property is worth to `pid` if they held it. */
export function propValue(s: GameState, space: number, pid: string, diff: Difficulty): number {
  const price = priceOf(space);
  const peers = peerSpaces(space);
  const mineAfter = peers.filter((i) => i === space || own(s, i).owner === pid).length;
  const bonus = AI.setBonus[diff];
  const d = BOARD[space];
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
function giftCost(s: GameState, space: number, toPid: string, diff: Difficulty): number {
  const peers = peerSpaces(space);
  const theirsAfter = peers.filter((i) => i === space || own(s, i).owner === toPid).length;
  if (BOARD[space].kind === 'cat' && theirsAfter === peers.length) return priceOf(space) * AI.setBonus[diff] * 1.6;
  return 0;
}

function reserveFor(s: GameState, p: Player, diff: Difficulty): number {
  // Keep more cash around when opponents have built.
  const danger = Object.entries(s.props).reduce((m, [i, o]) => (o.owner && o.owner !== p.id ? Math.max(m, rentFor(s, +i, 7)) : m), 0);
  return Math.max(AI.reserve[diff], diff === 'easy' ? 0 : Math.min(danger, 700) * 0.5);
}

/** Decide the next action for AI player `pid`, or null if it has nothing to do right now. */
export function aiAction(s: GameState, pid: string, memo: AiMemo, rand: Rand = Math.random): Action | null {
  const p = getPlayer(s, pid);
  if (!p || p.bankrupt || p.kind !== 'ai' || s.phase === 'gameover') return null;
  const diff = p.difficulty;
  const sloppy = () => diff === 'easy' && rand() < AI.easyRandomness;

  // 1. Answer a trade offered to us.
  if (s.trade && s.trade.to === pid) return { type: 'respondTrade', accept: judgeTrade(s, s.trade, pid, diff, rand) };

  // 2. Auctions.
  if (s.phase === 'auction' && s.auction && s.auction.bids[pid] === null) {
    return { type: 'bid', amount: chooseBid(s, p, s.auction.space, diff, rand) };
  }

  // 3. Debts.
  if (s.phase === 'debt' && s.debt?.player === pid) return raiseCash(s, p, s.debt.amount);

  if (currentPlayer(s).id !== pid) return null;

  const key = `${s.round}:${s.turn}`;
  if (memo.turnKey !== key) {
    memo.turnKey = key;
    memo.tradedThisTurn = false;
  }

  if (s.phase === 'buy') {
    const space = p.pos;
    const price = priceOf(space);
    if (p.cash < price) return { type: 'decline' };
    if (sloppy()) return rand() < 0.5 ? { type: 'buy' } : { type: 'decline' };
    if (diff === 'easy' && rand() < AI.easySkipBuy) return { type: 'decline' };
    const value = propValue(s, space, pid, diff);
    const reserve = reserveFor(s, p, diff);
    const keyBuy = value > price * 1.3;
    if (p.cash - price >= reserve || (keyBuy && p.cash - price >= reserve * 0.4)) return { type: 'buy' };
    return { type: 'decline' };
  }

  if (s.phase === 'roll' || s.phase === 'end') {
    const manage = manageProperties(s, p, diff, rand);
    if (manage) return manage;

    if (!memo.tradedThisTurn && !s.trade && AI.tradeEvery[diff] > 0 && s.phase === 'roll') {
      const t = findTrade(s, p, diff, memo);
      memo.tradedThisTurn = true;
      if (t) return { type: 'proposeTrade', trade: t };
    }
    // Wait for an answer to our own trade before moving on.
    if (s.trade && s.trade.from === pid) return null;

    if (s.phase === 'roll') {
      if (p.inTub) {
        if (sloppy()) return rand() < 0.5 && p.cash >= RULES.tubFee ? { type: 'payTub' } : { type: 'roll' };
        const camp = diff === 'hard' && s.round >= AI.tubCampAfterRound && opponentsBuilt(s, pid);
        if (!camp) {
          if (p.skipCards > 0) return { type: 'useCard' };
          if (diff !== 'easy' && p.cash - RULES.tubFee >= reserveFor(s, p, diff) && s.round < AI.tubCampAfterRound) return { type: 'payTub' };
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

function chooseBid(s: GameState, p: Player, space: number, diff: Difficulty, rand: Rand): number {
  const price = priceOf(space);
  const reserve = reserveFor(s, p, diff);
  const budget = p.cash - reserve * 0.5;
  if (budget <= 0) return 0;
  let bid: number;
  if (diff === 'easy') bid = price * (0.3 + rand() * 0.5);
  else {
    const value = propValue(s, space, p.id, diff);
    const [base, spread] = AI.bidShade[diff];
    bid = Math.min(value, price * AI.bidCeiling[diff]) * (base + rand() * spread);
  }
  return Math.max(0, Math.min(Math.floor(budget), Math.round(bid)));
}

/** Build, unmortgage, etc. when there is spare cash. Returns one action at a time. */
function manageProperties(s: GameState, p: Player, diff: Difficulty, rand: Rand): Action | null {
  const reserve = reserveFor(s, p, diff);
  if (diff === 'easy' && rand() < 0.5) return null;

  // Unmortgage set pieces first.
  for (const i of propsOf(s, p.id)) {
    const o = own(s, i);
    if (o.mortgaged && canUnmortgage(s, p.id, i) && p.cash - unmortgageCost(i) >= reserve * 2) return { type: 'unmortgage', space: i };
  }
  // Build evenly on completed sets, best groups first.
  const target = AI.buildTarget[diff];
  const groups = (Object.keys(GROUP_SPACES) as (keyof typeof GROUP_SPACES)[]).filter((g) => ownsGroup(s, p.id, g));
  groups.sort((a, b) => buildCost(GROUP_SPACES[a][0]) - buildCost(GROUP_SPACES[b][0]));
  // if (diff === 'hard') groups.reverse();
  // Build up to 3 beds everywhere first (the best value), then go higher.
  for (const cap of [Math.min(3, target), target]) {
    for (const g of groups) {
      const spaces = GROUP_SPACES[g].filter((i) => canBuild(s, p.id, i) && own(s, i).houses < cap);
      spaces.sort((a, b) => own(s, a).houses - own(s, b).houses);
      const i = spaces[0];
      if (i !== undefined && p.cash - buildCost(i) >= reserve) return { type: 'build', space: i };
    }
  }
  return null;
}

/** Sell or mortgage one thing, pay, or give up. */
function raiseCash(s: GameState, p: Player, amount: number): Action {
  if (p.cash >= amount) return { type: 'payDebt' };
  const mine = propsOf(s, p.id);
  // 1. Mortgage lone properties (not part of a set) first.
  const inSet = (i: number) => {
    const d = BOARD[i];
    return d.kind === 'cat' && ownsGroup(s, p.id, d.group);
  };
  const lone = mine.filter((i) => canMortgage(s, p.id, i) && !inSet(i));
  lone.sort((a, b) => priceOf(a) - priceOf(b));
  if (lone.length) return { type: 'mortgage', space: lone[0] };
  // 2. Sell beds.
  const sellable = mine.filter((i) => canSell(s, p.id, i));
  if (sellable.length) return { type: 'sell', space: sellable[0] };
  // 3. Mortgage anything left.
  const any = mine.filter((i) => canMortgage(s, p.id, i));
  if (any.length) return { type: 'mortgage', space: any[0] };
  return { type: 'bankrupt' };
}

function judgeTrade(s: GameState, t: Trade, pid: string, diff: Difficulty, rand: Rand): boolean {
  const other = t.from;
  let gain = t.giveCash - t.getCash;
  for (const i of t.giveProps) gain += propValue(s, i, pid, diff);
  for (const i of t.getProps) gain -= propValue(s, i, other, diff) * 0.5 + priceOf(i) * 0.5 + giftCost(s, i, other, diff);
  gain += (t.giveCards - t.getCards) * RULES.tubFee;
  const me = getPlayer(s, pid)!;
  if (me.cash + t.giveCash - t.getCash < 0) return false;
  if (diff === 'easy') return gain > -80 + rand() * 60;
  if (diff === 'normal') return gain > 10;
  return gain > 60;
}

/** Look for a trade that completes one of our sets. */
function findTrade(s: GameState, p: Player, diff: Difficulty, memo: AiMemo): Omit<Trade, 'id' | 'from'> | null {
  if (s.round % AI.tradeEvery[diff] !== 0 && diff !== 'hard') return null;
  const reserve = reserveFor(s, p, diff);
  for (const spaces of Object.values(GROUP_SPACES)) {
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
    if (last !== undefined && s.round - last < AI.tradeEvery[diff] * 2) continue;
    memo.proposedAt[memoKey] = s.round;

    // Sweeten with a property that is useless to us and doesn't finish one of their sets.
    const sweetener = propsOf(s, p.id).find(
      (i) => i !== want && !spaces.includes(i) && !groupHasBuildings(s, i) && giftCost(s, i, holder, diff) === 0 && propValue(s, i, p.id, diff) <= priceOf(i) * 1.05,
    );
    const price = priceOf(want);
    let cash = Math.round(price * AI.tradeOffer[diff]);
    const giveProps: number[] = [];
    if (sweetener !== undefined && diff === 'hard') {
      giveProps.push(sweetener);
      cash = Math.max(0, cash - priceOf(sweetener));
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
