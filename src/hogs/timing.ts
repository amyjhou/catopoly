import { HOGS } from '../config';
import type { HogEvent, HogState, Side } from './types';

/** How long one happening stays on screen, for someone playing as `me`. */
export function showMs(e: HogEvent, me: Side | null): number {
  const t = HOGS.showMs;
  switch (e.k) {
    case 'play':
      return e.side === me ? t.ownPlay : t.play;
    case 'turn':
    case 'place':
    case 'flip':
    case 'attack':
    case 'pull':
    case 'move':
    case 'goal':
    case 'over':
      return t[e.k];
    case 'trap':
    case 'cancelled':
      return t.trap;
    case 'out':
      return t.discard;
    case 'draw':
    case 'pulled':
    case 'poke':
    case 'toss':
      return e.k === 'pulled' && e.n === 0 ? t.move : 0;
    default:
      return t.small;
  }
}

export const eventsSince = (s: HogState, seq: number) => s.events.filter((x) => x.id > seq).map((x) => x.e);
export const totalMs = (list: HogEvent[], me: Side | null) => list.reduce((n, e) => n + showMs(e, me), 0);
