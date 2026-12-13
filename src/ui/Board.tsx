import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { GROUPS, TEXT, money } from '../config';
import { boardOf, own } from '../engine/game';
import type { GameState } from '../engine/types';
import { Icon, reducedMotion } from './common';

const CORNER = 1.6;

/** Smallest size a label shrinks to (px). */
const MIN_LABEL_PX = 2.5;
/** Below this size (px), a name with more than one word goes on two lines instead. */
const READABLE_PX = 4.5;

const px = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

/** The room inside a space's body that is actually visible, after the color bar and bed badge. */
function roomOf(body: HTMLElement) {
  const tile = body.parentElement ?? body;
  const b = body.getBoundingClientRect();
  const t = tile.getBoundingClientRect();
  const cs = getComputedStyle(body);
  return {
    w: Math.min(b.right, t.right) - Math.max(b.left, t.left) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
    h: Math.min(b.bottom, t.bottom) - Math.max(b.top, t.top) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
    gap: parseFloat(cs.rowGap) || 0,
  };
}

/** Shrinks a label from `base` until its text is no wider than `room`. Returns the size used. */
function shrinkToWidth(el: HTMLElement, room: number, base: number): number {
  let size = base;
  el.style.fontSize = `${size}px`;
  if (el.scrollWidth <= room + 0.5) return size;
  size = Math.max(MIN_LABEL_PX, Math.floor(((base * room) / el.scrollWidth) * 0.97 * 10) / 10);
  el.style.fontSize = `${size}px`;
  while (el.scrollWidth > room + 0.5 && size > MIN_LABEL_PX) {
    size = Math.max(MIN_LABEL_PX, size - 0.25);
    el.style.fontSize = `${size}px`;
  }
  return size;
}

/**
 * Fits one space's picture, name and price inside the room it really has.
 * Names stay on one line; a long name with several words that would get
 * too small goes on two lines, broken between words. Then everything
 * shrinks together if it is too tall.
 */
function fitSpace(body: HTMLElement) {
  const labels = [...body.querySelectorAll<HTMLElement>('.tile-name, .tile-price')];
  const icon = body.querySelector<HTMLElement>('.tile-icon');
  for (const el of labels) {
    el.style.fontSize = el.style.maxWidth = '';
    el.classList.remove('wrap');
  }
  if (icon) icon.style.width = icon.style.height = '';
  const { w, h, gap } = roomOf(body);
  if (w <= 0 || h <= 0) return;

  for (const el of labels) {
    el.style.maxWidth = `${w}px`;
    const base = px(el);
    const one = shrinkToWidth(el, w, base);
    if (el.classList.contains('tile-name') && one < READABLE_PX && el.textContent?.trim().includes(' ')) {
      el.classList.add('wrap');
      const two = shrinkToWidth(el, w, base);
      if (two <= one) {
        el.classList.remove('wrap');
        shrinkToWidth(el, w, base);
      }
    }
  }

  const kids = [...body.children] as HTMLElement[];
  const need = () => kids.reduce((sum, k) => sum + k.getBoundingClientRect().height, 0) + gap * Math.max(0, kids.length - 1);
  for (let tries = 0; tries < 30; tries++) {
    const tall = need();
    if (tall <= h - 0.5) break;
    const k = Math.min(0.97, h / tall);
    let shrank = false;
    for (const el of labels) {
      const size = Math.max(MIN_LABEL_PX, px(el) * k);
      if (size < px(el)) shrank = true;
      el.style.fontSize = `${size}px`;
    }
    if (icon) {
      const side = icon.getBoundingClientRect().height * k;
      if (side > 4) {
        icon.style.width = icon.style.height = `${side}px`;
        shrank = true;
      }
    }
    if (!shrank) break;
  }
}

/**
 * Keeps every space's labels fitted: when the board or any space changes
 * size (turning the phone, a bed badge appearing), when a label's text
 * changes (the Catnip Patch amount), and once the web fonts have loaded.
 */
function useFitLabels(ref: RefObject<HTMLDivElement | null>, key: string) {
  useLayoutEffect(() => {
    const board = ref.current;
    if (!board) return;
    const bodies = () => [...board.querySelectorAll<HTMLElement>('.tile-body')];
    const fitAll = () => bodies().forEach(fitSpace);
    fitAll();
    void document.fonts?.ready.then(fitAll);
    document.fonts?.addEventListener?.('loadingdone', fitAll);
    const ro = new ResizeObserver((entries) => {
      if (entries.some((e) => e.target === board)) return fitAll();
      for (const e of entries) fitSpace(e.target as HTMLElement);
    });
    ro.observe(board);
    bodies().forEach((b) => ro.observe(b));
    const mo = new MutationObserver((records) => {
      const changed = new Set<HTMLElement>();
      for (const r of records) {
        const node = r.target instanceof Element ? r.target : r.target.parentElement;
        const body = node?.closest<HTMLElement>('.tile-body');
        if (body) changed.add(body);
      }
      changed.forEach(fitSpace);
    });
    mo.observe(board, { childList: true, characterData: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', fitAll);
    };
  }, [ref, key]);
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
export function centerOf(i: number, n: number) {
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
  useFitLabels(ref, board.id);
  // Each step a token takes gets a little hop with a squash on landing.
  const tokenEls = useRef<Record<string, HTMLDivElement | null>>({});
  const lastPos = useRef<Record<string, number>>({});
  useLayoutEffect(() => {
    for (const p of active) {
      const pos = positions[p.id] ?? p.pos;
      const before = lastPos.current[p.id];
      lastPos.current[p.id] = pos;
      if (before === undefined || before === pos || reducedMotion()) continue;
      tokenEls.current[p.id]?.animate?.(
        [
          { transform: 'translate(-50%, -55%)' },
          { transform: 'translate(-50%, -100%) scale(0.94, 1.08)', offset: 0.45 },
          { transform: 'translate(-50%, -52%) scale(1.12, 0.86)', offset: 0.8 },
          { transform: 'translate(-50%, -55%)' },
        ],
        { duration: 210, easing: 'ease-out' },
      );
    }
  });
  const tracks = `${CORNER}fr repeat(${n - 1}, 1fr) ${CORNER}fr`;

  return (
    <div ref={ref} className={`board board-${board.id}`} role="grid" aria-label={TEXT.aria.board} style={{ gridTemplateColumns: tracks, gridTemplateRows: tracks, ['--cell' as string]: `calc(100cqw / ${CORNER * 2 + n - 1})` }}>
      {board.spaces.map((d, i) => {
        const { row, col, side } = placeOf(i, n);
        const o = own(game, i);
        const owner = o.owner ? game.players.find((p) => p.id === o.owner) : undefined;
        const group = d.kind === 'cat' ? GROUPS[d.group] : null;
        return (
          <button
            key={i}
            className={`tile tile-${side} kind-${d.kind} ${o.mortgaged ? 'mortgaged' : ''} ${highlight === i ? 'highlight' : ''} ${landed === i ? 'landed' : ''} ${owner ? 'owned' : ''}`}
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
              <span className="tile-name">{d.name.replace(/\u00ad/g, '')}</span>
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
          // Up to four share a space in a zigzag line; more sit smaller, in two rows.
          const crowd = stack > 4;
          const cols = crowd ? Math.ceil(stack / 2) : stack;
          const col = crowd ? k % cols : k;
          const dx = stack > 1 ? (col - (cols - 1) / 2) * (crowd ? 1.35 : 1.8) * (10 / n) : 0;
          const dy = crowd ? (k < cols ? -1.3 : 1.3) * (10 / n) : stack > 1 ? (k % 2 ? 1.2 : -1.2) * (10 / n) : 0;
          return (
            <div key={p.id} ref={(el) => void (tokenEls.current[p.id] = el)} className={`token ${p.id === current.id ? 'current' : ''} ${p.inTub ? 'soaking' : ''} ${crowd ? 'crowd' : ''}`} style={{ left: `${x + dx}%`, top: `${y + dy}%`, ['--pc' as string]: p.color }}>
              <Icon name={p.token} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
