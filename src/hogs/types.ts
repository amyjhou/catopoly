import type { FamilyId, HogCardId } from '../config';

/** Who: 0 goes first, 1 goes second. */
export type Side = 0 | 1;
/** A card, or a card this device isn't allowed to know. */
export type CardRef = HogCardId | 'hidden';

/** A card in one of a player's spots. */
export interface Unit {
  uid: number;
  card: CardRef;
  up: boolean;
  /** Came into play this turn, so it can't attack yet. */
  fresh: boolean;
  attacked: boolean;
  /** Can't act while above 0. Goes down by 1 at the end of its controller's turn. */
  stunned: number;
  /** Turn number when it entered play. */
  since: number;
  /** The other player has seen this face-down card. */
  seen: boolean;
  /** Whose discard pile it goes to. */
  owner: Side;
}

export interface Boss {
  card: HogCardId;
  unlocked: boolean;
  played: boolean;
}

export interface PlayerState {
  families: [FamilyId, FamilyId];
  hand: CardRef[];
  /** Top card is last. */
  deck: CardRef[];
  /** Most recent card is last. Always public. */
  discard: HogCardId[];
  field: Unit[];
  bosses: Boss[];
  energy: number;
  /** Cards that can still be placed face-down this turn. */
  places: number;
  /** 1-energy cats that are free this turn. */
  freeCats: number;
  noPull: boolean;
  /** Everybody On Top!: cats can attack and still pull. */
  allOut: boolean;
}

/** A card used to answer a pull, or to cancel the answer before it. */
export interface Answer {
  side: Side;
  uid: number;
  card: HogCardId;
  target: number;
}

/**
 * main: the active player acts. answer: the other player may answer a pull.
 * reply: a player may cancel the last answer. discard: over the hand limit.
 */
export type Phase = 'main' | 'answer' | 'reply' | 'discard' | 'over';

export type HogEvent =
  | { k: 'turn'; side: Side; round: number }
  | { k: 'draw'; side: Side; n: number; behind?: boolean }
  | { k: 'play'; side: Side; card: HogCardId; uid?: number }
  | { k: 'place'; side: Side; uid: number }
  | { k: 'flip'; side: Side; card: HogCardId; uid: number }
  | { k: 'attack'; side: Side; from: number[]; to: number; cards: HogCardId[]; target: HogCardId; a: number; b: number }
  | { k: 'poke'; side: Side; from: number; to: number }
  | { k: 'out'; side: Side; card: HogCardId; uid: number }
  | { k: 'toss'; side: Side; card: HogCardId }
  | { k: 'pull'; side: Side; from: number[] }
  | { k: 'pulled'; side: Side; n: number }
  | { k: 'skip'; side: Side }
  | { k: 'trap'; side: Side; card: HogCardId; uid: number; wasted?: boolean }
  | { k: 'cancelled'; side: Side; card: HogCardId; uid: number }
  | { k: 'move'; side: Side; n: number; blanket: number; card?: HogCardId }
  | { k: 'stun'; side: Side; uid: number; card: HogCardId }
  | { k: 'bounce'; side: Side; uid: number }
  | { k: 'steal'; side: Side; uid: number; card: HogCardId }
  | { k: 'back'; side: Side; card: HogCardId; to: 'hand' | 'field' }
  | { k: 'peek'; side: Side }
  | { k: 'goal'; side: Side; card: HogCardId }
  | { k: 'over'; winner: Side | 'tie' };

export interface HogState {
  players: [PlayerState, PlayerState];
  turn: Side;
  round: number;
  turnNo: number;
  /** Above 0 leans toward player 0, below 0 toward player 1. */
  blanket: number;
  phase: Phase;
  /** Whose decision it is. */
  waiting: Side;
  /** Cats in the current pull. */
  pulling: number[];
  pullMod: number;
  pullStopped: boolean;
  pullTurned: boolean;
  chain: Answer[];
  winner: Side | 'tie' | null;
  nextUid: number;
  /** Goes up by one with every happening. */
  seq: number;
  events: { id: number; e: HogEvent }[];
}

export type HogAction =
  | { t: 'play'; hand: number; target?: number; own?: number }
  | { t: 'boss'; index: number; target?: number }
  | { t: 'sid' }
  | { t: 'place'; hand: number }
  | { t: 'flip'; uid: number; target?: number }
  | { t: 'attack'; from: number[]; to: number }
  | { t: 'pull'; from: number[] }
  | { t: 'answer'; uid: number; target?: number }
  | { t: 'pass' }
  | { t: 'toss'; hand: number };
