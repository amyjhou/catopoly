import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { GROUPS, SHORT_NAMES, TEXT, money } from '../config';
import { boardOf, own } from '../engine/game';
import type { GameState } from '../engine/types';
import { Icon } from './common';

const CORNER = 1.6;

/** Board width (px) below which spaces get short one-line names. The giant board's spaces are narrower. */
const PHONE_WIDTH = { classic: 440, giant: 600 } as const;
const MIN_NAME_PX = 4.5;

/**
 * On phone-sized boards, shrinks any name that still doesn't fit its space
 * so it stays on one line. Reruns when the board changes size.
 */
function useFitNames(phone: boolean, ref: RefObject<HTMLDivElement | null>, key: string) {
  useLayoutEffect(() => {
    const board = ref.current;
    if (!board) return;
    const fit = () => {
      for (const el of board.querySelectorAll<HTMLElement>('.tile-name')) {
        el.style.fontSize = '';
        if (!phone) continue;
        // The name is capped at its space's width, so scrollWidth is the text and clientWidth the room.
        const room = el.clientWidth;
        const need = el.scrollWidth;
        if (need > room && room > 0) {
          const size = parseFloat(getComputedStyle(el).fontSize);
          el.style.fontSize = `${Math.max(MIN_NAME_PX, Math.floor(((size * room) / need) * 10) / 10)}px`;
        }
      }
    };
    fit();
    // Widths change once the web fonts arrive.
    void document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(board);
    return () => ro.disconnect();
  }, [phone, ref, key]);
}

/**
 * Grid row/col and side for each board index (0 = bottom-right corner).
 * `n` is the number of spaces per side counting one corner (10 classic, 14 giant).
 */
export function placeOf(i: number, n = 10): { row: number; col: number; side: 'bottom' | 'left' | 'top' | 'right' | 'corner' } {
  if (i === 0) return { row: n, col: n, side: 'corner' };
  if (i < n) return { row: n, col: n - i, side: 'bottom' };
  if (i === n) return { row: n, col: 0, side: 'corner' };
  if (i < 2 * n) return { row: 2 * n - i, col: 0, side: 'left' };
  if (i === 2 * n) return { row: 0, col: 0, side: 'corner' };
  if (i < 3 * n) return { row: 0, col: i - 2 * n, side: 'top' };
  if (i === 3 * n) return { row: 0, col: n, side: 'corner' };
  return { row: i - 3 * n, col: n, side: 'right' };
}

/** Center of a space as a percentage of the board. */
function centerOf(i: number, n: number) {
  const total = CORNER * 2 + (n - 1);
  const offset = (k: number) => (k === 0 ? 0 : CORNER + (k - 1));
  const span = (k: number) => (k === 0 || k === n ? CORNER : 1);
  const { row, col } = placeOf(i, n);
  return { x: ((offset(col) + span(col) / 2) / total) * 100, y: ((offset(row) + span(row) / 2) / total) * 100 };
}

export function Board({ game, positions, onTile, center, highlight, landed }: { game: GameState; positions: Record<string, number>; onTile: (i: number) => void; center: ReactNode; highlight?: number | null; landed?: number | null }) {
  const active = game.players.filter((p) => !p.bankrupt);
  const current = game.players[game.turn];
  const board = boardOf(game);
  const n = board.side;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const phone = width > 0 && width < PHONE_WIDTH[board.id];
  useFitNames(phone, ref, board.id);
  const tracks = `${CORNER}fr repeat(${n - 1}, 1fr) ${CORNER}fr`;

  return (
    <div ref={ref} className={`board board-${board.id} ${phone ? 'board-phone' : ''}`} role="grid" aria-label={TEXT.aria.board} style={{ gridTemplateColumns: tracks, gridTemplateRows: tracks, ['--cell' as string]: `calc(100cqw / ${CORNER * 2 + n - 1})` }}>
      {board.spaces.map((d, i) => {
        const { row, col, side } = placeOf(i, n);
        const o = own(game, i);
        const owner = o.owner ? game.players.find((p) => p.id === o.owner) : undefined;
        const group = d.kind === 'cat' ? GROUPS[d.group] : null;
        return (
          <button
            key={i}
            className={`tile tile-${side} kind-${d.kind} ${o.mortgaged ? 'mortgaged' : ''} ${highlight === i ? 'highlight' : ''} ${landed === i ? 'landed' : ''}`}
            style={{ gridRow: row + 1, gridColumn: col + 1, ['--owner' as string]: owner?.color ?? 'transparent', ['--lc' as string]: current.color }}
            onClick={() => onTile(i)}
            aria-label={d.name}
          >
            {group && (
              <span className="band" style={{ background: group.color }}>
                {o.houses > 0 && o.houses < 5 && (
                  <span className="beds">
                    {Array.from({ length: o.houses }, (_, k) => (
                      <Icon key={k} name="house" />
                    ))}
                    {o.houses > 1 && <span className="bed-count">{o.houses}</span>}
                  </span>
                )}
                {o.houses === 5 && (
                  <span className="beds">
                    <Icon name="castle" />
                  </span>
                )}
              </span>
            )}
            <span className="tile-body">
              {'icon' in d && <Icon name={d.icon} className="tile-icon" />}
              <span className="tile-name">{phone ? (SHORT_NAMES[d.name.replace(/\u00ad/g, '')] ?? d.name) : d.name}</span>
              {'price' in d && !owner && <span className="tile-price">{money(d.price)}</span>}
              {d.kind === 'tax' && <span className="tile-price">{money(d.amount)}</span>}
              {d.kind === 'pot' && game.pot > 0 && <span className="tile-price pot-amt">{money(game.pot)}</span>}
            </span>
            {owner && <span className="owner-dot" />}
          </button>
        );
      })}
      <div className="board-center" style={{ gridRow: `2 / ${n + 1}`, gridColumn: `2 / ${n + 1}` }}>
        {center}
      </div>
      <div className="token-layer" aria-hidden="true">
        {active.map((p) => {
          const pos = positions[p.id] ?? p.pos;
          const { x, y } = centerOf(pos, n);
          const same = active.filter((q) => (positions[q.id] ?? q.pos) === pos);
          const k = same.findIndex((q) => q.id === p.id);
          const stack = same.length;
          const dx = stack > 1 ? (k - (stack - 1) / 2) * 1.8 * (10 / n) : 0;
          const dy = stack > 1 ? (k % 2 ? 1.2 : -1.2) * (10 / n) : 0;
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
