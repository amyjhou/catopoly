import type { FamilyId, HogCardId, TutorialStepId } from '../config';
import { newMatch } from './engine';
import type { HogAction, HogState, PlayerState, Side } from './types';

/** The learner always goes first; the computer follows a script. */
export const LEARNER: Side = 0;
const FAMILIES: [[FamilyId, FamilyId], [FamilyId, FamilyId]] = [
  ['zoomies', 'loafs'],
  ['kittens', 'mischief'],
];
/** Cards in the order they're drawn. */
const MY_DRAWS: HogCardId[] = ['comet', 'boneless', 'laundry', 'skid', 'mossy', 'turbo', 'laser', 'curtain', 'door', 'turbo', 'keyboard', 'sunny', 'comet', 'mossy', 'laundry'];
const THEIR_DRAWS: HogCardId[] = ['nellie', 'pip', 'mimi', 'toe', 'bram', 'miso', 'tipper', 'winnie', 'nigel', 'box', 'puddle', 'mimi', 'nigel', 'bram', 'pip', 'winnie', 'anchors'];

export function tutorialMatch(): HogState {
  return newMatch(FAMILIES, Math.random, [[...MY_DRAWS].reverse(), [...THEIR_DRAWS].reverse()]);
}

const uidOf = (p: PlayerState, id: HogCardId) => p.field.find((u) => u.card === id)?.uid ?? -1;
const inHand = (p: PlayerState, id: HogCardId) => p.hand.indexOf(id);
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

type Script = (p: PlayerState) => HogAction;
const playCard = (id: HogCardId): Script => (p) => ({ t: 'play', hand: inHand(p, id) });
const pullWith = (...ids: HogCardId[]): Script => (p) => ({ t: 'pull', from: ids.map((id) => uidOf(p, id)) });

/** What the computer does on each of its turns. */
const THEIR_TURNS: Record<number, Script[]> = {
  2: [playCard('nellie'), pullWith('nellie')],
  4: [playCard('pip'), playCard('mimi'), pullWith('pip', 'mimi')],
  6: [(p) => ({ t: 'place', hand: inHand(p, 'toe') }), pullWith('pip', 'mimi')],
};
export function scriptedMove(s: HogState, movesThisTurn: number): HogAction {
  if (s.phase === 'discard') return { t: 'toss', hand: s.players[1].hand.length - 1 };
  return THEIR_TURNS[s.turnNo]?.[movesThisTurn]?.(s.players[1]) ?? (s.phase === 'main' ? { t: 'pull', from: [] } : { t: 'pass' });
}

export interface TutorialStep {
  id: TutorialStepId;
  /** Parts of the screen to point at. The first one that's on screen gets the ring. */
  focus: string[];
  /** The only action this step accepts. Steps without one have a Next button. */
  want?: (s: HogState, a: HogAction) => boolean;
}

const wantPlay = (id: HogCardId) => (s: HogState, a: HogAction) => a.t === 'play' && s.players[0].hand[a.hand] === id;
const wantPull = (...ids: HogCardId[]) => (s: HogState, a: HogAction) => a.t === 'pull' && same(a.from, ids.map((id) => uidOf(s.players[0], id)));

export const TUTORIAL: TutorialStep[] = [
  { id: 'hello', focus: [] },
  { id: 'blanket', focus: ['meter'] },
  { id: 'energy', focus: ['energy'] },
  { id: 'playCat', focus: ['do-play', 'hand-comet'], want: wantPlay('comet') },
  { id: 'placeTrap', focus: ['do-place', 'hand-boneless'], want: (s, a) => a.t === 'place' && s.players[0].hand[a.hand] === 'boneless' },
  { id: 'pull', focus: ['do-pull', 'pull'], want: wantPull('comet') },
  { id: 'answer', focus: ['answer-boneless'], want: (_s, a) => a.t === 'answer' },
  { id: 'attack', focus: ['do-attack', 'target-up', 'field-comet'], want: (s, a) => a.t === 'attack' && s.players[1].field.some((u) => u.uid === a.to && u.card === 'nellie') },
  { id: 'playLou', focus: ['do-play', 'hand-laundry'], want: wantPlay('laundry') },
  { id: 'playSkidder', focus: ['do-play', 'hand-skid'], want: wantPlay('skid') },
  { id: 'pullAgain', focus: ['do-pull', 'pull'], want: wantPull('laundry', 'skid') },
  { id: 'boss', focus: ['boss-biscuit'] },
  { id: 'bigPull', focus: ['do-pull', 'pull'], want: wantPull('comet', 'laundry', 'skid') },
  { id: 'faceDown', focus: ['do-attack', 'target-down', 'field-laundry'], want: (s, a) => a.t === 'attack' && a.from.length === 1 && a.from[0] === uidOf(s.players[0], 'laundry') && s.players[1].field.some((u) => u.uid === a.to && !u.up) },
  { id: 'playBoss', focus: ['do-play', 'boss-biscuit'], want: (_s, a) => a.t === 'boss' },
  { id: 'finish', focus: ['do-pull', 'pull'], want: wantPull('comet', 'skid', 'biscuit') },
];
