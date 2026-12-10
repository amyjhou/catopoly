import type { ReactNode } from 'react';
import { BOARD, GROUPS, TEXT, money } from '../config';
import { own } from '../engine/game';
import type { GameState } from '../engine/types';
import { Icon } from './common';

const CORNER = 1.6;
const TOTAL = CORNER * 2 + 9;

/** Grid row/col and side for each board index (0 = bottom-right corner). */
export function placeOf(i: number): { row: number; col: number; side: 'bottom' | 'left' | 'top' | 'right' | 'corner' } {
  if (i === 0) return { row: 10, col: 10, side: 'corner' };
  if (i < 10) return { row: 10, col: 10 - i, side: 'bottom' };
  if (i === 10) return { row: 10, col: 0, side: 'corner' };
  if (i < 20) return { row: 20 - i, col: 0, side: 'left' };
  if (i === 20) return { row: 0, col: 0, side: 'corner' };
  if (i < 30) return { row: 0, col: i - 20, side: 'top' };
  if (i === 30) return { row: 0, col: 10, side: 'corner' };
  return { row: i - 30, col: 10, side: 'right' };
}

const offset = (k: number) => (k === 0 ? 0 : CORNER + (k - 1));
const span = (k: number) => (k === 0 || k === 10 ? CORNER : 1);
/** Center of a space as a percentage of the board. */
function centerOf(i: number) {
  const { row, col } = placeOf(i);
  return { x: ((offset(col) + span(col) / 2) / TOTAL) * 100, y: ((offset(row) + span(row) / 2) / TOTAL) * 100 };
}

export function Board({ game, positions, onTile, center, highlight }: { game: GameState; positions: Record<string, number>; onTile: (i: number) => void; center: ReactNode; highlight?: number | null }) {
  const active = game.players.filter((p) => !p.bankrupt);
  const current = game.players[game.turn];

  return (
    <div className="board" role="grid" aria-label={TEXT.aria.board}>
      {BOARD.map((d, i) => {
        const { row, col, side } = placeOf(i);
        const o = own(game, i);
        const owner = o.owner ? game.players.find((p) => p.id === o.owner) : undefined;
        const group = d.kind === 'cat' ? GROUPS[d.group] : null;
        return (
          <button
            key={i}
            className={`tile tile-${side} kind-${d.kind} ${o.mortgaged ? 'mortgaged' : ''} ${highlight === i ? 'highlight' : ''}`}
            style={{ gridRow: row + 1, gridColumn: col + 1, ['--owner' as string]: owner?.color ?? 'transparent' }}
            onClick={() => onTile(i)}
            aria-label={d.name}
          >
            {group && (
              <span className="band" style={{ background: group.color }}>
                {o.houses > 0 && o.houses < 5 && <span className="beds">{Array.from({ length: o.houses }, (_, k) => <Icon key={k} name="house" />)}</span>}
                {o.houses === 5 && (
                  <span className="beds">
                    <Icon name="castle" />
                  </span>
                )}
              </span>
            )}
            <span className="tile-body">
              {'icon' in d && <Icon name={d.icon} className="tile-icon" />}
              <span className="tile-name">{d.name}</span>
              {'price' in d && !owner && <span className="tile-price">{money(d.price)}</span>}
              {d.kind === 'tax' && <span className="tile-price">{money(d.amount)}</span>}
              {d.kind === 'pot' && game.pot > 0 && <span className="tile-price pot-amt">{money(game.pot)}</span>}
            </span>
            {owner && <span className="owner-dot" />}
          </button>
        );
      })}
      <div className="board-center">{center}</div>
      <div className="token-layer" aria-hidden="true">
        {active.map((p) => {
          const pos = positions[p.id] ?? p.pos;
          const { x, y } = centerOf(pos);
          const same = active.filter((q) => (positions[q.id] ?? q.pos) === pos);
          const k = same.findIndex((q) => q.id === p.id);
          const n = same.length;
          const dx = n > 1 ? (k - (n - 1) / 2) * 1.8 : 0;
          const dy = n > 1 ? (k % 2 ? 1.2 : -1.2) : 0;
          return (
            <div key={p.id} className={`token ${p.id === current.id ? 'current' : ''} ${p.inTub ? 'soaking' : ''}`} style={{ left: `${x + dx}%`, top: `${y + dy}%`, ['--pc' as string]: p.color }}>
              <Icon name={p.token} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
