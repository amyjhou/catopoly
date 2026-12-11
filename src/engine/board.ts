import { BALANCED, GROUPS, VARIANTS, type BoardId, type DeckDef, type DeckId, type GroupId, type SpaceDef } from '../config';
import type { GameSettings } from './types';

/**
 * Everything the rules need to know about the board a game is played on:
 * the spaces (with balanced prices and fees applied if that option is on),
 * the card decks, and handy lookups such as which spaces make up each set.
 */
export interface BoardInfo {
  id: BoardId;
  balanced: boolean;
  spaces: readonly SpaceDef[];
  size: number;
  /** Spaces per side, counting one corner. */
  side: number;
  tubIndex: number;
  decks: Record<DeckId, DeckDef>;
  passStartBonus: number;
  napRent: readonly number[];
  toyMultiplier: readonly number[];
  /** Color sets used on this board, cheapest first. */
  groups: GroupId[];
  groupSpaces: Partial<Record<GroupId, number[]>>;
  ownable: number[];
  napSpaces: number[];
  toySpaces: number[];
  tunnelSpaces: number[];
}

const cache = new Map<string, BoardInfo>();

export function boardFor(settings: Pick<GameSettings, 'board' | 'balanced'>): BoardInfo {
  const id: BoardId = settings.board ?? 'classic';
  const balanced = !!settings.balanced;
  const key = `${id}:${balanced}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const v = VARIANTS[id];
  const tweaks = balanced ? BALANCED[id] : undefined;
  const spaces: SpaceDef[] = v.spaces.map((d) => {
    if (!tweaks) return d;
    const t = tweaks.spaces[d.name.replace(/­/g, '')];
    if (!t) return d;
    if (d.kind === 'cat') return { ...d, price: t.price ?? d.price, rent: t.rent ?? d.rent };
    if (d.kind === 'nap' || d.kind === 'toy') return { ...d, price: t.price ?? d.price };
    return d;
  });
  const indexesOf = (test: (d: SpaceDef) => boolean) => spaces.map((d, i) => (test(d) ? i : -1)).filter((i) => i >= 0);

  const groupSpaces: Partial<Record<GroupId, number[]>> = {};
  for (const g of Object.keys(GROUPS) as GroupId[]) {
    const list = indexesOf((d) => d.kind === 'cat' && d.group === g);
    if (list.length) groupSpaces[g] = list;
  }
  const groups = (Object.keys(groupSpaces) as GroupId[]).sort((a, b) => GROUPS[a].buildCost - GROUPS[b].buildCost || groupSpaces[a]![0] - groupSpaces[b]![0]);
  if (spaces.length % 4 !== 0) throw new Error(`Board ${id} needs a multiple of 4 spaces`);

  const info: BoardInfo = {
    id,
    balanced,
    spaces,
    size: spaces.length,
    side: spaces.length / 4,
    tubIndex: spaces.findIndex((d) => d.kind === 'tub'),
    decks: v.decks,
    passStartBonus: v.passStartBonus,
    napRent: tweaks?.napRent ?? v.napRent,
    toyMultiplier: tweaks?.toyMultiplier ?? v.toyMultiplier,
    groups,
    groupSpaces,
    ownable: indexesOf((d) => d.kind === 'cat' || d.kind === 'nap' || d.kind === 'toy'),
    napSpaces: indexesOf((d) => d.kind === 'nap'),
    toySpaces: indexesOf((d) => d.kind === 'toy'),
    tunnelSpaces: indexesOf((d) => d.kind === 'tunnel'),
  };
  cache.set(key, info);
  return info;
}

/** The board a game is played on. */
export const boardOf = (s: { settings: GameSettings }): BoardInfo => boardFor(s.settings);
