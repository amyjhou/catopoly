import { useEffect, useRef, useState, type RefObject } from 'react';
import { TEXT, type HogCardId } from '../../config';
import { play as sound } from '../../audio/audio';
import { showMs } from '../../hogs/timing';
import type { HogEvent, HogState, Side } from '../../hogs/types';
import { reducedMotion } from '../common';
import { story } from './story';

export interface Spotlight {
  card: HogCardId;
  label: string;
  tone: 'good' | 'bad' | 'plain';
}
export interface Playback {
  /** The table on screen, which trails the real one while things play out. */
  shown: HogState;
  busy: boolean;
  /** Where the blanket is right now. */
  blanket: number;
  caption: string | null;
  spotlight: Spotlight | null;
  banner: string | null;
  /** Cats turned face-up a moment before the table catches up. */
  revealed: Record<number, HogCardId | undefined>;
  /** Cards on their way off the table. */
  leaving: number[];
  pulling: number[];
  hurry: () => void;
}
type Fx = Omit<Playback, 'shown' | 'busy' | 'hurry'>;

/** These have to be watched on the old table before the new one appears. */
const BEFORE = new Set<HogEvent['k']>(['attack', 'poke', 'pull', 'pulled', 'trap', 'cancelled', 'out', 'skip']);

/** Plays new happenings one at a time, then shows the table as it is now. */
export function usePlayback(view: HogState, me: Side, opponent: string, root: RefObject<HTMLElement | null>): Playback {
  const calm = (s: HogState): Fx => ({ blanket: s.blanket, caption: null, spotlight: null, banner: null, revealed: {}, leaving: [], pulling: [] });
  const [shown, setShown] = useState(view);
  const [fx, setFx] = useState<Fx>(() => ({ ...calm(view), blanket: view.blanket }));
  const [busy, setBusy] = useState(false);
  const latest = useRef(view);
  latest.current = view;
  const at = useRef(view.seq);
  const running = useRef(false);
  const wake = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const names = useRef(opponent);
  names.current = opponent;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      wake.current?.();
    };
  }, []);

  useEffect(() => {
    if (running.current || view.seq === at.current) return;
    running.current = true;
    setBusy(true);
    void (async () => {
      while (alive.current && latest.current.seq !== at.current) {
        const next = latest.current;
        const fresh = next.events.filter((x) => x.id > at.current);
        // Too much was missed (a phone that slept, say): just show the table as it is.
        const missed = next.seq < at.current || fresh.length !== next.seq - at.current;
        at.current = next.seq;
        if (!missed) await run(next, fresh.map((x) => x.e));
        if (!alive.current) return;
        setShown(next);
        setFx(calm(next));
      }
      running.current = false;
      if (alive.current) setBusy(false);
    })();
  }, [view]);

  const wait = (ms: number) =>
    new Promise<void>((done) => {
      const id = setTimeout(finish, reducedMotion() ? Math.min(ms, 700) : ms);
      function finish() {
        clearTimeout(id);
        wake.current = null;
        done();
      }
      wake.current = finish;
    });
  const patch = (p: Partial<Fx>) => setFx((f) => ({ ...f, ...p }));

  async function run(next: HogState, events: HogEvent[]) {
    let caughtUp = false;
    const catchUp = () => {
      if (caughtUp) return;
      caughtUp = true;
      setShown(next);
      setFx((f) => ({ ...f, revealed: {}, leaving: [], pulling: [] }));
    };
    const early = !events.some((e) => BEFORE.has(e.k));
    // Your own cards land straight away; theirs are shown to you first.
    const first = events[0];
    if (early && !(first.k === 'play' && first.side !== me)) catchUp();
    for (const e of events) {
      if (!alive.current) return;
      const mine = 'side' in e && e.side === me;
      const line = story(e, me, names.current);
      if (line) patch({ caption: line });
      switch (e.k) {
        case 'play':
          sound(mine ? 'pop' : 'card');
          if (!mine) patch({ spotlight: { card: e.card, label: TEXT.hogs.labels.play(names.current), tone: 'plain' } });
          break;
        case 'place':
          sound('card');
          break;
        case 'flip':
          sound('whoosh');
          setFx((f) => ({ ...f, revealed: { ...f.revealed, [e.uid]: e.card }, spotlight: { card: e.card, label: TEXT.hogs.labels.flip, tone: 'plain' } }));
          break;
        case 'trap':
          sound(e.wasted ? 'land' : 'impact');
          setFx((f) => ({ ...f, leaving: [...f.leaving, e.uid], spotlight: { card: e.card, label: e.wasted ? TEXT.hogs.labels.wasted : TEXT.hogs.labels.trap, tone: e.wasted ? 'plain' : mine ? 'good' : 'bad' } }));
          break;
        case 'cancelled':
          sound('error');
          setFx((f) => ({ ...f, leaving: [...f.leaving, e.uid], spotlight: { card: e.card, label: TEXT.hogs.labels.cancelled, tone: mine ? 'bad' : 'good' } }));
          break;
        case 'attack':
          lunge(root.current, e.from, e.to);
          setTimeout(() => sound('impact'), 330);
          break;
        case 'out':
          sound(mine ? 'pay' : 'pop');
          setFx((f) => ({ ...f, leaving: [...f.leaving, e.uid] }));
          break;
        case 'pull':
          sound('whoosh');
          patch({ pulling: e.from });
          break;
        case 'move':
          sound('step', Math.min(9, Math.abs(e.blanket) + 1));
          patch({ blanket: e.blanket });
          break;
        case 'goal':
          sound('castle');
          patch({ spotlight: { card: e.card, label: TEXT.hogs.labels.goal, tone: mine ? 'good' : 'bad' } });
          break;
        case 'turn':
          catchUp();
          if (next.phase !== 'over') {
            if (mine) sound('turn');
            patch({ banner: mine ? TEXT.hogs.match.yourTurn : TEXT.hogs.match.theirTurn(names.current) });
          }
          break;
      }
      const ms = showMs(e, me);
      if (ms) await wait(ms);
      patch({ spotlight: null, banner: null });
      if (early && e.k === 'play') catchUp();
    }
  }

  return { shown, busy: busy || view.seq !== shown.seq, ...fx, hurry: () => wake.current?.() };
}

const unitEl = (root: HTMLElement | null, uid: number) => root?.querySelector<HTMLElement>(`[data-uid="${uid}"]`);

/** Attacking cats leap at their target, which shakes. */
function lunge(root: HTMLElement | null, from: number[], to: number) {
  const target = unitEl(root, to);
  if (!target?.animate || reducedMotion()) return;
  const b = target.getBoundingClientRect();
  for (const uid of from) {
    const el = unitEl(root, uid);
    if (!el) continue;
    const a = el.getBoundingClientRect();
    const dx = (b.left - a.left) * 0.8;
    const dy = (b.top - a.top) * 0.72;
    el.animate(
      [
        { transform: 'none', zIndex: 5 },
        { transform: `translate(${-dx * 0.08}px, ${-dy * 0.12}px) scale(1.06)`, offset: 0.28, zIndex: 5 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.12) rotate(${dx > 0 ? 6 : -6}deg)`, offset: 0.52, zIndex: 5 },
        { transform: 'none', zIndex: 5 },
      ],
      { duration: 680, easing: 'ease-in-out' },
    );
  }
  target.animate([{ transform: 'none' }, { transform: 'translateX(-7px) rotate(-3deg)' }, { transform: 'translateX(7px) rotate(3deg)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 300, delay: 330 });
}
