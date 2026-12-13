import type { BoardId, DeckId, Difficulty } from '../config';

export type PlayerKind = 'human' | 'ai';

/** How an AI cat plays: an Elo rating for how well, and four 0-100 style dials for how. */
export interface AiProfile {
  elo: number;
  /** Cash it keeps on hand before buying or building. 50 = normal. */
  caution: number;
  /** How many beds it aims for and how fast it builds. 50 = normal. */
  building: number;
  /** How often it offers trades and how much it pays to finish a set. 0 = never trades. */
  trading: number;
  /** How high it bids in auctions. 50 = normal. */
  bidding: number;
}

export interface Player {
  id: string;
  name: string;
  token: string;
  color: string;
  kind: PlayerKind;
  difficulty: Difficulty;
  /** AI settings. Missing (older games) = the difficulty's preset. */
  ai?: AiProfile;
  cash: number;
  pos: number;
  inTub: boolean;
  tubTries: number;
  skipCards: number;
  bankrupt: boolean;
}

export interface Ownership {
  owner: string | null;
  houses: number; // 0-4 beds, 5 = castle
  mortgaged: boolean;
}

export type Phase = 'roll' | 'buy' | 'auction' | 'debt' | 'end' | 'gameover';

export type Creditor = { kind: 'player'; id: string } | { kind: 'pot' };

export interface Debt {
  player: string;
  amount: number;
  to: Creditor;
  /** Steps to move once paid (forced tub exit). */
  tubMove?: number;
}

export interface Auction {
  space: number;
  bids: Record<string, number | null>;
}

export interface Trade {
  id: number;
  from: string;
  to: string;
  giveProps: number[];
  getProps: number[];
  giveCash: number;
  getCash: number;
  giveCards: number;
  getCards: number;
}

export type GameEvent =
  | { kind: 'roll'; player: string; dice: [number, number] }
  | { kind: 'move'; player: string; from: number; to: number; direct: boolean }
  | { kind: 'card'; player: string; deck: DeckId; card: number }
  | { kind: 'cash'; player: string; delta: number }
  | { kind: 'buy'; player: string; space: number }
  | { kind: 'build'; player: string; space: number }
  | { kind: 'tub'; player: string }
  | { kind: 'pot'; player: string; amount: number }
  | { kind: 'trade'; from: string; to: string }
  | { kind: 'bankrupt'; player: string }
  | { kind: 'gameover'; winner: string };

export interface LogEntry {
  id: number;
  text: string;
  event?: GameEvent;
}

export interface GameSettings {
  startingCash: number;
  quickDeal: number;
  roundLimit: number;
  /** House rule: what happens when someone passes on a cat. Missing = 'auction'. */
  declineMode?: 'auction' | 'skip';
  /** Which board to play on. Missing = 'classic'. */
  board?: BoardId;
  /** Treat Scramble: sell beds and mortgage cats automatically when someone is short of cash. Missing = off (by hand). */
  autoSell?: boolean;
  /** Fair Fur: prices and visit fees evened out using how often each space gets landed on. */
  balanced?: boolean;
  /** Soft Paws: visit fees depend more on how much of a set the owner holds, and beds add less. */
  softPaws?: boolean;
  /** Kibble Dividends: collect a little for each cat you own when you pass Zoomies!. */
  dividends?: boolean;
  /** Who takes the first turn: a random player, or the first seat in the list. Missing = 'random'. */
  firstTurn?: 'random' | 'list';
}

export interface GameState {
  v: 1;
  seed: number;
  players: Player[];
  props: Record<number, Ownership>;
  turn: number;
  round: number;
  phase: Phase;
  dice: [number, number];
  rollId: number;
  doublesCount: number;
  /** Player gets another roll after resolving this one. */
  extraRoll: boolean;
  pot: number;
  decks: { lucky: number[]; oops: number[] };
  auction: Auction | null;
  trade: Trade | null;
  tradeSeq: number;
  debt: Debt | null;
  log: LogEntry[];
  logSeq: number;
  settings: GameSettings;
  winner: string | null;
  lastCard: { deck: DeckId; card: number; player: string; id: number } | null;
}

export type Action =
  | { type: 'roll' }
  | { type: 'buy' }
  | { type: 'decline' }
  | { type: 'bid'; amount: number }
  | { type: 'endTurn' }
  | { type: 'payTub' }
  | { type: 'useCard' }
  | { type: 'build'; space: number }
  | { type: 'sell'; space: number }
  | { type: 'mortgage'; space: number }
  | { type: 'unmortgage'; space: number }
  | { type: 'proposeTrade'; trade: Omit<Trade, 'id' | 'from'> }
  | { type: 'respondTrade'; accept: boolean }
  | { type: 'cancelTrade' }
  | { type: 'payDebt' }
  | { type: 'bankrupt' };

export interface SeatConfig {
  id: string;
  name: string;
  token: string;
  kind: PlayerKind;
  difficulty: Difficulty;
  ai?: AiProfile;
}
