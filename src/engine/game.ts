import { GROUPS, KIBBLE, PLAYER_COLORS, RULES, SOFT_PAWS, START_INDEX, TEXT, type CardDef, type DeckId, type GroupId, type SpaceDef } from '../config';
import { boardOf } from './board';
import type { Action, Creditor, GameEvent, GameSettings, GameState, Ownership, Player, SeatConfig, Trade } from './types';

export { boardFor, boardOf, type BoardInfo } from './board';

// ---------------------------------------------------------------------------
// Random numbers (stored in state so the host is the single source of truth)
// ---------------------------------------------------------------------------

export function nextRandom(s: GameState): number {
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(s: GameState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const rollDie = (s: GameState) => 1 + Math.floor(nextRandom(s) * 6);

// ---------------------------------------------------------------------------
// Board helpers
// ---------------------------------------------------------------------------

export const isOwnable = (d: SpaceDef): d is Extract<SpaceDef, { price: number }> =>
  d.kind === 'cat' || d.kind === 'nap' || d.kind === 'toy';

export const spaceAt = (s: GameState, space: number): SpaceDef => boardOf(s).spaces[space];

/** The cats in one color set on this game's board. */
export const groupSpaces = (s: GameState, group: GroupId): number[] => boardOf(s).groupSpaces[group] ?? [];

export function priceOf(s: GameState, space: number): number {
  const d = spaceAt(s, space);
  return isOwnable(d) ? d.price : 0;
}

export function buildCost(s: GameState, space: number): number {
  const d = spaceAt(s, space);
  return d.kind === 'cat' ? GROUPS[d.group].buildCost : 0;
}

export const mortgageValue = (s: GameState, space: number) => Math.round(priceOf(s, space) * RULES.mortgageRate);
export const unmortgageCost = (s: GameState, space: number) => Math.round(mortgageValue(s, space) * (1 + RULES.unmortgageInterest));
export const sellRefund = (s: GameState, space: number) => Math.round(buildCost(s, space) * RULES.buildingSellRate);

export function peerSpaces(s: GameState, space: number): number[] {
  const d = spaceAt(s, space);
  const b = boardOf(s);
  if (d.kind === 'cat') return groupSpaces(s, d.group);
  if (d.kind === 'nap') return b.napSpaces;
  if (d.kind === 'toy') return b.toySpaces;
  return [space];
}

export const own = (s: GameState, space: number): Ownership => s.props[space] ?? { owner: null, houses: 0, mortgaged: false };

export function ownsGroup(s: GameState, playerId: string, group: GroupId): boolean {
  const list = groupSpaces(s, group);
  return list.length > 0 && list.every((i) => own(s, i).owner === playerId);
}

export function countOwned(s: GameState, playerId: string, spaces: number[]): number {
  return spaces.filter((i) => own(s, i).owner === playerId).length;
}

export function rentFor(s: GameState, space: number, diceTotal: number): number {
  const d = spaceAt(s, space);
  const b = boardOf(s);
  const o = own(s, space);
  if (!o.owner || o.mortgaged) return 0;
  if (d.kind === 'cat') {
    if (s.settings.softPaws) return softPawsRent(s, space);
    if (o.houses > 0) return d.rent[o.houses];
    return ownsGroup(s, o.owner, d.group) ? d.rent[0] * 2 : d.rent[0];
  }
  if (d.kind === 'nap') return b.napRent[countOwned(s, o.owner, b.napSpaces) - 1] ?? 0;
  if (d.kind === 'toy') return (b.toyMultiplier[countOwned(s, o.owner, b.toySpaces) - 1] ?? 0) * diceTotal;
  return 0;
}

/**
 * Soft Paws visit fee for a cat: the unbuilt fee grows with the share of the
 * color set the owner holds, and each bed or castle adds only part of its
 * usual boost. Whole sets still earn the most.
 */
export function softPawsRent(s: GameState, space: number): number {
  const d = spaceAt(s, space);
  const o = own(s, space);
  if (d.kind !== 'cat' || !o.owner) return 0;
  const set = groupSpaces(s, d.group);
  return softPawsFee(d.rent, o.houses, countOwned(s, o.owner, set) / set.length);
}

/** Soft Paws fee from a cat's normal fee table, its beds (5 = castle) and the share of its set the owner holds. */
export function softPawsFee(rent: readonly number[], houses: number, share: number): number {
  const whole = rent[0] * (SOFT_PAWS.lone + SOFT_PAWS.share);
  if (houses > 0) return Math.round(whole + (rent[houses] - whole) * SOFT_PAWS.bedScale);
  return Math.round(rent[0] * (SOFT_PAWS.lone + SOFT_PAWS.share * share));
}

/** Kibble Dividends a player collects when they pass Zoomies! (0 when the option is off). */
export function kibbleFor(s: GameState, playerId: string): number {
  if (!s.settings.dividends) return 0;
  let total = 0;
  for (const i of propsOf(s, playerId)) {
    const o = own(s, i);
    if (o.mortgaged) continue;
    total += KIBBLE.perCat + o.houses * KIBBLE.perBed;
  }
  return total;
}

export function propsOf(s: GameState, playerId: string): number[] {
  return boardOf(s).ownable.filter((i) => own(s, i).owner === playerId);
}

export function netWorth(s: GameState, playerId: string): number {
  const p = getPlayer(s, playerId);
  if (!p || p.bankrupt) return 0;
  let total = p.cash;
  for (const i of propsOf(s, playerId)) {
    const o = own(s, i);
    total += o.mortgaged ? priceOf(s, i) - mortgageValue(s, i) : priceOf(s, i);
    total += o.houses * buildCost(s, i);
  }
  return total;
}

/** Cash a player could raise by selling every bed and mortgaging everything. */
export function liquidValue(s: GameState, playerId: string): number {
  const p = getPlayer(s, playerId);
  if (!p) return 0;
  let total = p.cash;
  for (const i of propsOf(s, playerId)) {
    const o = own(s, i);
    total += o.houses * sellRefund(s, i);
    if (!o.mortgaged) total += mortgageValue(s, i);
  }
  return total;
}

export const getPlayer = (s: GameState, id: string): Player | undefined => s.players.find((p) => p.id === id);
export const currentPlayer = (s: GameState): Player => s.players[s.turn];
export const activePlayers = (s: GameState) => s.players.filter((p) => !p.bankrupt);

// ---------- build / sell / mortgage rules ----------

export function canBuild(s: GameState, playerId: string, space: number): boolean {
  const d = spaceAt(s, space);
  if (d.kind !== 'cat') return false;
  const o = own(s, space);
  if (o.owner !== playerId || o.houses >= RULES.maxBeds + 1) return false;
  if (!ownsGroup(s, playerId, d.group)) return false;
  const group = groupSpaces(s, d.group);
  if (group.some((i) => own(s, i).mortgaged)) return false;
  const min = Math.min(...group.map((i) => own(s, i).houses));
  if (o.houses > min) return false;
  const p = getPlayer(s, playerId)!;
  return p.cash >= buildCost(s, space);
}

export function canSell(s: GameState, playerId: string, space: number): boolean {
  const d = spaceAt(s, space);
  if (d.kind !== 'cat') return false;
  const o = own(s, space);
  if (o.owner !== playerId || o.houses === 0) return false;
  const max = Math.max(...groupSpaces(s, d.group).map((i) => own(s, i).houses));
  return o.houses === max;
}

export function canMortgage(s: GameState, playerId: string, space: number): boolean {
  const o = own(s, space);
  if (o.owner !== playerId || o.mortgaged) return false;
  return peerSpaces(s, space).every((i) => spaceAt(s, i).kind !== 'cat' || own(s, i).houses === 0);
}

export function canUnmortgage(s: GameState, playerId: string, space: number): boolean {
  const o = own(s, space);
  const p = getPlayer(s, playerId);
  return o.owner === playerId && o.mortgaged && !!p && p.cash >= unmortgageCost(s, space);
}

export function groupHasBuildings(s: GameState, space: number): boolean {
  const d = spaceAt(s, space);
  if (d.kind !== 'cat') return false;
  return groupSpaces(s, d.group).some((i) => own(s, i).houses > 0);
}

// ---------- raising cash ----------

export type CashStep = { type: 'sell' | 'mortgage'; space: number };

/**
 * The next sell or mortgage that raises cash while hurting the player least,
 * or null when there is nothing left to sell. Used by Treat Scramble
 * (automatic selling) and by AI players who raise cash by hand.
 *
 * Order: first mortgage cats, nap spots and toys that aren't part of a whole
 * color set (cheapest first), then sell beds evenly from the cheapest sets,
 * then mortgage what is left (cheapest first).
 */
export function nextCashStep(s: GameState, playerId: string): CashStep | null {
  const mine = propsOf(s, playerId);
  const inWholeSet = (i: number) => {
    const d = spaceAt(s, i);
    return d.kind === 'cat' && ownsGroup(s, playerId, d.group);
  };
  const cheapest = (a: number, b: number) => priceOf(s, a) - priceOf(s, b) || a - b;
  const lone = mine.filter((i) => canMortgage(s, playerId, i) && !inWholeSet(i)).sort(cheapest);
  if (lone.length) return { type: 'mortgage', space: lone[0] };
  const sellable = mine.filter((i) => canSell(s, playerId, i)).sort((a, b) => buildCost(s, a) - buildCost(s, b) || own(s, b).houses - own(s, a).houses || a - b);
  if (sellable.length) return { type: 'sell', space: sellable[0] };
  const rest = mine.filter((i) => canMortgage(s, playerId, i)).sort(cheapest);
  if (rest.length) return { type: 'mortgage', space: rest[0] };
  return null;
}

function applyCashStep(s: GameState, p: Player, step: CashStep) {
  if (step.type === 'sell') {
    s.props[step.space].houses--;
    p.cash += sellRefund(s, step.space);
  } else {
    s.props[step.space].mortgaged = true;
    p.cash += mortgageValue(s, step.space);
  }
}

/** Treat Scramble: sell and mortgage until `amount` is on hand. Assumes liquidValue covers it. */
function scrambleForCash(s: GameState, p: Player, amount: number) {
  const short = amount - p.cash;
  const sold: Record<number, number> = {};
  const mortgaged: number[] = [];
  while (p.cash < amount) {
    const step = nextCashStep(s, p.id);
    if (!step) break;
    applyCashStep(s, p, step);
    if (step.type === 'sell') sold[step.space] = (sold[step.space] ?? 0) + 1;
    else mortgaged.push(step.space);
  }
  const name = (i: number) => spaceAt(s, i).name;
  const parts = [
    ...Object.entries(sold).map(([i, n]) => TEXT.log.scrambleSold(n, name(+i))),
    ...mortgaged.map((i) => TEXT.log.scrambleMortgaged(name(i))),
  ];
  log(s, TEXT.log.scramble(p.name, short, parts));
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export function createGame(seats: SeatConfig[], settings: GameSettings, seed = (Math.random() * 2 ** 31) | 0): GameState {
  const s: GameState = {
    v: 1,
    seed,
    players: seats.map((seat, i) => ({
      id: seat.id,
      name: seat.name,
      token: seat.token,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      kind: seat.kind,
      difficulty: seat.difficulty,
      ...(seat.kind === 'ai' && seat.ai ? { ai: { ...seat.ai } } : {}),
      cash: settings.startingCash,
      pos: START_INDEX,
      inTub: false,
      tubTries: 0,
      skipCards: 0,
      bankrupt: false,
    })),
    props: {},
    turn: 0,
    round: 1,
    phase: 'roll',
    dice: [1, 1],
    rollId: 0,
    doublesCount: 0,
    extraRoll: false,
    pot: RULES.potStart,
    decks: { lucky: [], oops: [] },
    auction: null,
    trade: null,
    tradeSeq: 0,
    debt: null,
    log: [],
    logSeq: 0,
    settings,
    winner: null,
    lastCard: null,
  };
  const board = boardOf(s);
  for (const i of board.ownable) s.props[i] = { owner: null, houses: 0, mortgaged: false };
  s.decks.lucky = shuffle(s, board.decks.lucky.cards.map((_, i) => i));
  s.decks.oops = shuffle(s, board.decks.oops.cards.map((_, i) => i));
  // Always draw, so a seed plays out the same either way.
  const randomFirst = Math.floor(nextRandom(s) * s.players.length);
  s.turn = settings.firstTurn === 'list' ? 0 : randomFirst;
  log(s, TEXT.log.start);

  if (settings.quickDeal > 0) {
    const pool = shuffle(s, [...board.ownable]);
    for (let r = 0; r < settings.quickDeal; r++) {
      for (const p of s.players) {
        const space = pool.pop();
        if (space === undefined) break;
        s.props[space].owner = p.id;
        p.cash -= priceOf(s, space);
        log(s, TEXT.log.dealt(p.name, board.spaces[space].name));
      }
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// Action handling
// ---------------------------------------------------------------------------

export type ApplyResult = { state: GameState; error?: string };

export function applyAction(prev: GameState, actorId: string, action: Action): ApplyResult {
  const s: GameState = structuredClone(prev);
  const actor = getPlayer(s, actorId);
  const fail = (error: string = TEXT.errors.invalid): ApplyResult => ({ state: prev, error });
  if (!actor || actor.bankrupt || s.phase === 'gameover') return fail();
  const cur = currentPlayer(s);
  const isTurn = cur.id === actorId;

  switch (action.type) {
    case 'roll': {
      if (!isTurn) return fail(TEXT.errors.notYourTurn);
      if (s.phase !== 'roll') return fail();
      doRoll(s, actor);
      break;
    }
    case 'buy': {
      if (!isTurn || s.phase !== 'buy') return fail();
      const space = actor.pos;
      const price = priceOf(s, space);
      if (actor.cash < price) return fail(TEXT.errors.cantAfford);
      actor.cash -= price;
      s.props[space].owner = actor.id;
      log(s, TEXT.log.bought(actor.name, spaceAt(s, space).name, price), { kind: 'buy', player: actor.id, space });
      finishMove(s);
      break;
    }
    case 'decline': {
      if (!isTurn || s.phase !== 'buy') return fail();
      if (s.settings.declineMode === 'skip') {
        log(s, TEXT.log.skipped(actor.name, spaceAt(s, actor.pos).name));
        finishMove(s);
        break;
      }
      log(s, TEXT.log.declined(actor.name, spaceAt(s, actor.pos).name));
      s.phase = 'auction';
      s.auction = { space: actor.pos, bids: Object.fromEntries(activePlayers(s).map((p) => [p.id, null])) };
      break;
    }
    case 'bid': {
      if (s.phase !== 'auction' || !s.auction) return fail();
      if (!(actorId in s.auction.bids) || s.auction.bids[actorId] !== null) return fail();
      const amount = Math.max(0, Math.floor(action.amount));
      if (amount > actor.cash) return fail(TEXT.errors.cantAfford);
      s.auction.bids[actorId] = amount;
      if (Object.values(s.auction.bids).every((b) => b !== null)) resolveAuction(s);
      break;
    }
    case 'endTurn': {
      if (!isTurn || s.phase !== 'end') return fail();
      advanceTurn(s);
      break;
    }
    case 'payTub': {
      if (!isTurn || s.phase !== 'roll' || !actor.inTub) return fail();
      if (actor.cash < RULES.tubFee) return fail(TEXT.errors.cantAfford);
      actor.cash -= RULES.tubFee;
      s.pot += RULES.tubFee;
      actor.inTub = false;
      actor.tubTries = 0;
      log(s, TEXT.log.tubPaid(actor.name, RULES.tubFee), { kind: 'cash', player: actor.id, delta: -RULES.tubFee });
      break;
    }
    case 'useCard': {
      if (!isTurn || s.phase !== 'roll' || !actor.inTub || actor.skipCards < 1) return fail();
      actor.skipCards--;
      actor.inTub = false;
      actor.tubTries = 0;
      log(s, TEXT.log.tubCard(actor.name));
      break;
    }
    case 'build': {
      if (s.phase === 'auction' || !canBuild(s, actorId, action.space)) return fail();
      const o = s.props[action.space];
      actor.cash -= buildCost(s, action.space);
      o.houses++;
      const name = spaceAt(s, action.space).name;
      log(s, o.houses === 5 ? TEXT.log.builtCastle(actor.name, name) : TEXT.log.built(actor.name, name), { kind: 'build', player: actor.id, space: action.space });
      break;
    }
    case 'sell': {
      if (s.phase === 'auction' || !canSell(s, actorId, action.space)) return fail();
      applyCashStep(s, actor, { type: 'sell', space: action.space });
      log(s, TEXT.log.sold(actor.name, spaceAt(s, action.space).name));
      break;
    }
    case 'mortgage': {
      if (s.phase === 'auction' || !canMortgage(s, actorId, action.space)) return fail();
      applyCashStep(s, actor, { type: 'mortgage', space: action.space });
      log(s, TEXT.log.mortgaged(actor.name, spaceAt(s, action.space).name));
      break;
    }
    case 'unmortgage': {
      if (s.phase === 'auction' || !canUnmortgage(s, actorId, action.space)) return fail();
      s.props[action.space].mortgaged = false;
      actor.cash -= unmortgageCost(s, action.space);
      log(s, TEXT.log.unmortgaged(actor.name, spaceAt(s, action.space).name));
      break;
    }
    case 'proposeTrade': {
      if (s.trade || s.phase === 'auction') return fail();
      // Offers are made on your own turn only.
      if (!isTurn) return fail(TEXT.trade.onYourTurn);
      const t: Trade = { ...action.trade, id: ++s.tradeSeq, from: actorId };
      const err = validateTrade(s, t);
      if (err) return fail(err);
      s.trade = t;
      break;
    }
    case 'respondTrade': {
      const t = s.trade;
      if (!t || t.to !== actorId) return fail();
      const from = getPlayer(s, t.from)!;
      if (action.accept) {
        const err = validateTrade(s, t);
        if (err) {
          s.trade = null;
          return { state: s, error: err };
        }
        executeTrade(s, t);
        log(s, TEXT.log.trade(from.name, actor.name), { kind: 'trade', from: t.from, to: t.to });
      } else {
        log(s, TEXT.log.tradeDeclined(from.name, actor.name));
      }
      s.trade = null;
      break;
    }
    case 'cancelTrade': {
      if (!s.trade || s.trade.from !== actorId) return fail();
      s.trade = null;
      break;
    }
    case 'payDebt': {
      const d = s.debt;
      if (s.phase !== 'debt' || !d || d.player !== actorId) return fail();
      if (actor.cash < d.amount) return fail(TEXT.errors.cantAfford);
      transfer(s, actor, d.amount, d.to);
      s.debt = null;
      log(s, TEXT.log.paidDebt(actor.name));
      if (d.tubMove) moveBy(s, actor, d.tubMove);
      else finishMove(s);
      break;
    }
    case 'bankrupt': {
      const d = s.debt;
      if (s.phase !== 'debt' || !d || d.player !== actorId) return fail();
      goBankrupt(s, actor, d.to);
      break;
    }
    default:
      return fail();
  }
  return { state: s };
}

export function validateTrade(s: GameState, t: Trade): string | undefined {
  const from = getPlayer(s, t.from);
  const to = getPlayer(s, t.to);
  if (!from || !to || from.bankrupt || to.bankrupt || from.id === to.id) return TEXT.errors.invalid;
  const nums = [t.giveCash, t.getCash, t.giveCards, t.getCards];
  if (nums.some((n) => !Number.isInteger(n) || n < 0)) return TEXT.errors.invalid;
  if (!t.giveProps.length && !t.getProps.length && !t.giveCash && !t.getCash && !t.giveCards && !t.getCards) return TEXT.trade.empty;
  if (t.giveProps.some((i) => own(s, i).owner !== from.id)) return TEXT.errors.invalid;
  if (t.getProps.some((i) => own(s, i).owner !== to.id)) return TEXT.errors.invalid;
  if ([...t.giveProps, ...t.getProps].some((i) => groupHasBuildings(s, i))) return TEXT.trade.noBuildings;
  if (from.cash < t.giveCash || to.cash < t.getCash) return TEXT.errors.cantAfford;
  if (from.skipCards < t.giveCards || to.skipCards < t.getCards) return TEXT.errors.invalid;
  return undefined;
}

function executeTrade(s: GameState, t: Trade) {
  const from = getPlayer(s, t.from)!;
  const to = getPlayer(s, t.to)!;
  for (const i of t.giveProps) s.props[i].owner = to.id;
  for (const i of t.getProps) s.props[i].owner = from.id;
  from.cash += t.getCash - t.giveCash;
  to.cash += t.giveCash - t.getCash;
  from.skipCards += t.getCards - t.giveCards;
  to.skipCards += t.giveCards - t.getCards;
}

// ---------------------------------------------------------------------------
// Turn flow
// ---------------------------------------------------------------------------

function rollDice(s: GameState): [number, number] {
  const a = 1 + Math.floor(nextRandom(s) * 6);
  const b = 1 + Math.floor(nextRandom(s) * 6);
  s.dice = [a, b];
  s.rollId++;
  return s.dice;
}

function doRoll(s: GameState, p: Player) {
  const [a, b] = rollDice(s);
  const doubles = a === b;
  log(s, TEXT.log.rolled(p.name, a, b), { kind: 'roll', player: p.id, dice: [a, b] });

  if (p.inTub) {
    if (doubles) {
      p.inTub = false;
      p.tubTries = 0;
      s.extraRoll = false;
      log(s, TEXT.log.tubEscapeDoubles(p.name));
      moveBy(s, p, a + b);
      return;
    }
    p.tubTries++;
    if (p.tubTries >= RULES.maxTubTurns) {
      p.inTub = false;
      p.tubTries = 0;
      s.extraRoll = false;
      log(s, TEXT.log.tubPaid(p.name, RULES.tubFee));
      if (charge(s, p, RULES.tubFee, { kind: 'pot' }, a + b)) moveBy(s, p, a + b);
      return;
    }
    log(s, TEXT.log.tubStay(p.name));
    s.phase = 'end';
    return;
  }

  if (doubles) {
    s.doublesCount++;
    if (s.doublesCount >= RULES.maxDoublesBeforeTub) {
      log(s, TEXT.log.tripleDoubles(p.name));
      sendToTub(s, p);
      s.phase = 'end';
      return;
    }
  }
  s.extraRoll = doubles;
  moveBy(s, p, a + b);
}

function moveBy(s: GameState, p: Player, steps: number) {
  const from = p.pos;
  const n = boardOf(s).size;
  const to = (((from + steps) % n) + n) % n;
  p.pos = to;
  pushEvent(s, { kind: 'move', player: p.id, from, to, direct: steps < 0 });
  // Logged after the move so the screen shows it once the cat has walked past.
  if (steps > 0 && to < from) passStart(s, p);
  resolveLanding(s, p);
}

function moveTo(s: GameState, p: Player, to: number, collect = true) {
  const from = p.pos;
  p.pos = to;
  pushEvent(s, { kind: 'move', player: p.id, from, to, direct: false });
  if (collect && to <= from) passStart(s, p);
  resolveLanding(s, p);
}

function passStart(s: GameState, p: Player) {
  const bonus = boardOf(s).passStartBonus;
  p.cash += bonus;
  log(s, TEXT.log.passStart(p.name, bonus), { kind: 'cash', player: p.id, delta: bonus });
  const kibble = kibbleFor(s, p.id);
  if (kibble > 0) {
    p.cash += kibble;
    log(s, TEXT.log.kibble(p.name, kibble), { kind: 'cash', player: p.id, delta: kibble });
  }
}

/** Each other cat still in the game gives `amount` (or whatever cash they have). */
function collectFromEach(s: GameState, p: Player, amount: number) {
  let total = 0;
  for (const q of activePlayers(s)) {
    if (q.id === p.id) continue;
    const gift = Math.min(amount, Math.max(0, q.cash));
    if (gift <= 0) continue;
    q.cash -= gift;
    pushEvent(s, { kind: 'cash', player: q.id, delta: -gift });
    total += gift;
  }
  p.cash += total;
  log(s, TEXT.log.collectEach(p.name, total), { kind: 'cash', player: p.id, delta: total });
}

function sendToTub(s: GameState, p: Player) {
  const from = p.pos;
  const tub = boardOf(s).tubIndex;
  p.pos = tub;
  p.inTub = true;
  p.tubTries = 0;
  s.extraRoll = false;
  s.doublesCount = 0;
  pushEvent(s, { kind: 'move', player: p.id, from, to: tub, direct: true });
  log(s, TEXT.log.toTub(p.name), { kind: 'tub', player: p.id });
}

function resolveLanding(s: GameState, p: Player) {
  const space = p.pos;
  const d = spaceAt(s, space);
  switch (d.kind) {
    case 'cat':
    case 'nap':
    case 'toy': {
      const o = own(s, space);
      if (!o.owner) {
        s.phase = 'buy';
        return;
      }
      if (o.owner !== p.id && !o.mortgaged) {
        const owner = getPlayer(s, o.owner)!;
        const rent = rentFor(s, space, s.dice[0] + s.dice[1]);
        if (rent > 0) {
          log(s, TEXT.log.paidRent(p.name, owner.name, rent, d.name));
          if (!charge(s, p, rent, { kind: 'player', id: owner.id })) return;
        }
      }
      break;
    }
    case 'tax':
      log(s, TEXT.log.paidTax(p.name, d.amount, d.name));
      if (!charge(s, p, d.amount, { kind: 'pot' })) return;
      break;
    case 'lucky':
    case 'oops':
      drawCard(s, p, d.kind);
      return; // drawCard finishes the move itself
    case 'gotoTub':
      sendToTub(s, p);
      s.phase = 'end';
      return;
    case 'tunnel': {
      const exits = boardOf(s).tunnelSpaces.filter((i) => i !== space);
      if (exits.length) {
        const to = exits[0];
        p.pos = to;
        pushEvent(s, { kind: 'move', player: p.id, from: space, to, direct: true });
        log(s, TEXT.log.tunnel(p.name, d.name));
      }
      break;
    }
    case 'party':
      log(s, TEXT.log.party(p.name, d.name));
      collectFromEach(s, p, d.amount);
      break;
    case 'treats': {
      const pips = rollDie(s);
      const amount = pips * d.perPip;
      p.cash += amount;
      log(s, TEXT.log.treats(p.name, pips, amount), { kind: 'cash', player: p.id, delta: amount });
      break;
    }
    case 'dinner': {
      const cats = propsOf(s, p.id).length;
      const amount = cats * d.perCat;
      if (amount <= 0) {
        log(s, TEXT.log.dinnerFree(p.name));
        break;
      }
      log(s, TEXT.log.dinner(p.name, cats, amount));
      if (!charge(s, p, amount, { kind: 'pot' })) return;
      break;
    }
    case 'yarn': {
      const steps = rollDie(s);
      log(s, TEXT.log.yarn(p.name, steps));
      moveBy(s, p, steps);
      return; // moveBy resolves the new space
    }
    case 'pot':
      if (s.pot > 0) {
        const amount = s.pot;
        p.cash += amount;
        s.pot = 0;
        log(s, TEXT.log.potWon(p.name, amount), { kind: 'pot', player: p.id, amount });
      } else {
        log(s, TEXT.log.potEmpty(p.name));
      }
      break;
    default:
      break;
  }
  finishMove(s);
}

function drawCard(s: GameState, p: Player, deck: DeckId) {
  const decks = boardOf(s).decks;
  const idx = s.decks[deck].shift()!;
  s.decks[deck].push(idx);
  const card: CardDef = decks[deck].cards[idx];
  s.lastCard = { deck, card: idx, player: p.id, id: s.logSeq + 1 };
  log(s, TEXT.log.card(p.name, decks[deck].name, card.text), { kind: 'card', player: p.id, deck, card: idx });
  const e = card.effect;
  switch (e.kind) {
    case 'move':
      moveTo(s, p, e.to, true);
      return;
    case 'moveBy':
      moveBy(s, p, e.by);
      return;
    case 'nearestNap':
    case 'nearestToy':
    case 'nearestTunnel': {
      const b = boardOf(s);
      const list = e.kind === 'nearestNap' ? b.napSpaces : e.kind === 'nearestToy' ? b.toySpaces : b.tunnelSpaces;
      if (!list.length) break;
      const next = list.find((i) => i > p.pos) ?? list[0];
      moveTo(s, p, next, true);
      return;
    }
    case 'collectEach':
      collectFromEach(s, p, e.amount);
      break;
    case 'gain':
      p.cash += e.amount;
      log(s, TEXT.log.cardGain(p.name, e.amount), { kind: 'cash', player: p.id, delta: e.amount });
      break;
    case 'pay':
      log(s, TEXT.log.cardPay(p.name, e.amount));
      if (!charge(s, p, e.amount, { kind: 'pot' })) return;
      break;
    case 'repairs': {
      let total = 0;
      for (const i of propsOf(s, p.id)) {
        const h = own(s, i).houses;
        total += h === 5 ? e.perCastle : h * e.perBed;
      }
      if (total > 0) {
        log(s, TEXT.log.cardPay(p.name, total));
        if (!charge(s, p, total, { kind: 'pot' })) return;
      }
      break;
    }
    case 'tub':
      sendToTub(s, p);
      s.phase = 'end';
      return;
    case 'outCard':
      p.skipCards++;
      log(s, TEXT.log.outCard(p.name));
      break;
  }
  finishMove(s);
}

/**
 * Pays if possible and returns true. If the player is short:
 * - with Treat Scramble on, sells beds and mortgages cats by itself and pays,
 *   or, if even that can't cover it, the player is out of the game;
 * - otherwise the game enters the debt phase so the player can raise cash by hand.
 * Returns false whenever the move can't simply carry on.
 */
function charge(s: GameState, p: Player, amount: number, to: Creditor, tubMove?: number): boolean {
  if (p.cash >= amount) {
    transfer(s, p, amount, to);
    return true;
  }
  if (s.settings.autoSell) {
    if (liquidValue(s, p.id) >= amount) {
      scrambleForCash(s, p, amount);
      transfer(s, p, amount, to);
      return true;
    }
    log(s, TEXT.log.scrambleFailed(p.name, amount));
    goBankrupt(s, p, to);
    return false;
  }
  s.phase = 'debt';
  s.debt = { player: p.id, amount, to, ...(tubMove ? { tubMove } : {}) };
  log(s, TEXT.log.debt(p.name, amount));
  return false;
}

function transfer(s: GameState, p: Player, amount: number, to: Creditor) {
  p.cash -= amount;
  pushEvent(s, { kind: 'cash', player: p.id, delta: -amount });
  if (to.kind === 'pot') s.pot += amount;
  else {
    const c = getPlayer(s, to.id)!;
    c.cash += amount;
    pushEvent(s, { kind: 'cash', player: c.id, delta: amount });
  }
}

function finishMove(s: GameState) {
  const p = currentPlayer(s);
  s.phase = s.extraRoll && !p.inTub ? 'roll' : 'end';
}

function resolveAuction(s: GameState) {
  const a = s.auction!;
  const order = s.players.map((_, k) => s.players[(s.turn + k) % s.players.length]).filter((p) => p.id in a.bids);
  let best: Player | null = null;
  let bestBid = 0;
  for (const p of order) {
    const b = a.bids[p.id] ?? 0;
    if (b > bestBid) {
      best = p;
      bestBid = b;
    }
  }
  const name = spaceAt(s, a.space).name;
  if (best) {
    best.cash -= bestBid;
    s.props[a.space].owner = best.id;
    log(s, TEXT.log.auctionWon(best.name, name, bestBid), { kind: 'buy', player: best.id, space: a.space });
  } else {
    log(s, TEXT.log.auctionNone(name));
  }
  s.auction = null;
  finishMove(s);
}

function advanceTurn(s: GameState) {
  // An offer still waiting when its turn ends lapses.
  s.trade = null;
  s.doublesCount = 0;
  s.extraRoll = false;
  const n = s.players.length;
  let next = s.turn;
  for (let k = 1; k <= n; k++) {
    const cand = (s.turn + k) % n;
    if (!s.players[cand].bankrupt) {
      next = cand;
      break;
    }
  }
  if (next <= s.turn) {
    s.round++;
    if (s.settings.roundLimit && s.round > s.settings.roundLimit) {
      log(s, TEXT.log.roundLimit);
      const winner = [...activePlayers(s)].sort((a, b) => netWorth(s, b.id) - netWorth(s, a.id))[0];
      endGame(s, winner);
      return;
    }
  }
  s.turn = next;
  s.phase = 'roll';
}

function goBankrupt(s: GameState, p: Player, to: Creditor) {
  // Sell every bed back to the bank first.
  for (const i of propsOf(s, p.id)) {
    const o = s.props[i];
    p.cash += o.houses * sellRefund(s, i);
    o.houses = 0;
  }
  const creditor = to.kind === 'player' ? getPlayer(s, to.id) : undefined;
  if (creditor) {
    creditor.cash += p.cash;
    creditor.skipCards += p.skipCards;
    for (const i of propsOf(s, p.id)) s.props[i].owner = creditor.id;
  } else {
    s.pot += p.cash;
    for (const i of propsOf(s, p.id)) s.props[i] = { owner: null, houses: 0, mortgaged: false };
  }
  p.cash = 0;
  p.skipCards = 0;
  p.bankrupt = true;
  p.inTub = false;
  s.debt = null;
  if (s.trade && (s.trade.from === p.id || s.trade.to === p.id)) s.trade = null;
  log(s, TEXT.log.bankrupt(p.name), { kind: 'bankrupt', player: p.id });

  const left = activePlayers(s);
  if (left.length <= 1) {
    endGame(s, left[0]);
    return;
  }
  if (currentPlayer(s).id === p.id) {
    s.phase = 'end';
    advanceTurn(s);
  }
}

function endGame(s: GameState, winner: Player | undefined) {
  s.phase = 'gameover';
  s.winner = winner?.id ?? null;
  s.auction = null;
  s.trade = null;
  if (winner) log(s, TEXT.log.gameOver(winner.name), { kind: 'gameover', winner: winner.id });
}

// ---------------------------------------------------------------------------
// Log
// ---------------------------------------------------------------------------

function log(s: GameState, text: string, event?: GameEvent) {
  s.log.push({ id: ++s.logSeq, text, event });
  if (s.log.length > RULES.logLimit) s.log.splice(0, s.log.length - RULES.logLimit);
}

function pushEvent(s: GameState, event: GameEvent) {
  s.log.push({ id: ++s.logSeq, text: '', event });
  if (s.log.length > RULES.logLimit) s.log.splice(0, s.log.length - RULES.logLimit);
}
