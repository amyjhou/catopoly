import { useEffect, useRef, useState } from 'react';
import { UI } from '../config';
import type { GameEvent, GameState, Player } from '../engine/types';
import { boardOf } from '../engine/board';
import { play } from '../audio/audio';
import { reducedMotion } from './common';
import { sceneFor } from './cutscene';

type Step =
  | { kind: 'hold'; ms: number }
  | { kind: 'move'; player: string; to: number; ms: number; sound: boolean; n?: number }
  | { kind: 'reveal'; seq: number; event?: GameEvent }
  | { kind: 'land' }
  | { kind: 'show'; view: View };

/** The parts of the game that should only change once the animation reaches them. */
export interface View {
  players: Player[];
  pot: number;
}

const viewOf = (g: GameState): View => ({ players: g.players, pot: g.pot });

export interface Animation {
  /** Where each token is drawn right now. */
  positions: Record<string, number>;
  /** Log entries up to this id have "happened" on screen. */
  revealed: number;
  /** True while dice are tumbling (the latest roll has not landed yet). */
  rolling: boolean;
  /** Nothing left to animate. */
  settled: boolean;
  /** Players' money and status, and the Catnip Patch, as they should look right now. */
  view: View;
}

/** How long the screen needs to play out the log entries after `sinceSeq`. Used to pace AI moves. */
export function animationMs(g: GameState, sinceSeq: number): number {
  let ms = 0;
  const n = boardOf(g).size;
  for (const l of g.log) {
    if (l.id <= sinceSeq) continue;
    const e = l.event;
    if (!e) {
      ms += l.text ? UI.eventPauseMs : 0;
      continue;
    }
    if (e.kind === 'roll') ms += UI.diceRollMs + UI.afterDiceMs;
    else if (e.kind === 'move') ms += (e.direct ? UI.tokenJumpMs : ((e.to - e.from + n) % n) * UI.tokenHopMs) + UI.afterLandMs;
    else if (e.kind === 'card') ms += UI.cardPauseMs;
    else if (l.text) ms += UI.eventPauseMs;
  }
  return ms;
}

/**
 * Turns new log entries into a timed sequence: dice tumble, short pause,
 * token walks space by space, then each thing that happened is revealed in order.
 */
export function useAnimator(g: GameState): Animation {
  const [positions, setPositions] = useState<Record<string, number>>(() => Object.fromEntries(g.players.map((p) => [p.id, p.pos])));
  const [revealed, setRevealed] = useState(g.logSeq);
  const [rolling, setRolling] = useState(false);
  const [settled, setSettled] = useState(true);
  const [view, setView] = useState<View>(() => viewOf(g));
  const queue = useRef<Step[]>([]);
  const seen = useRef(g.logSeq);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(g);
  latest.current = g;

  useEffect(() => {
    const fresh = g.log.filter((l) => l.id > seen.current);
    seen.current = g.logSeq;
    if (!fresh.length) return;
    // If we fell far behind (e.g. rejoining a game), skip straight to now.
    if (fresh.length > 40 || fresh[0].id > (g.log[0]?.id ?? 0) + g.log.length) {
      queue.current = [];
      setPositions(Object.fromEntries(g.players.map((p) => [p.id, p.pos])));
      setRevealed(g.logSeq);
      setView(viewOf(g));
      return;
    }
    // Money, bath bubbles and the pot keep their old values while the token
    // walks, and change once everything in this batch has been shown.
    if (!fresh.some((l) => l.event?.kind === 'move' || l.event?.kind === 'roll') && !queue.current.length) setView(viewOf(g));
    for (const l of fresh) {
      const e = l.event;
      if (e?.kind === 'roll') {
        queue.current.push({ kind: 'reveal', seq: l.id, event: e }, { kind: 'hold', ms: UI.diceRollMs }, { kind: 'land' }, { kind: 'hold', ms: UI.afterDiceMs });
      } else if (e?.kind === 'move') {
        if (e.direct) queue.current.push({ kind: 'move', player: e.player, to: e.to, ms: UI.tokenJumpMs, sound: false });
        else {
          const size = boardOf(g).size;
          const n = (e.to - e.from + size) % size;
          for (let k = 1; k <= n; k++) queue.current.push({ kind: 'move', player: e.player, to: (e.from + k) % size, ms: UI.tokenHopMs, sound: true, n: k });
        }
        queue.current.push({ kind: 'hold', ms: UI.afterLandMs }, { kind: 'reveal', seq: l.id, event: e });
      } else if (e?.kind === 'card') {
        queue.current.push({ kind: 'reveal', seq: l.id, event: e }, { kind: 'hold', ms: UI.cardPauseMs });
      } else {
        queue.current.push({ kind: 'reveal', seq: l.id, event: e });
        // The biggest plays get a full-screen scene; wait for it.
        if (sceneFor(g, e) && !reducedMotion()) queue.current.push({ kind: 'hold', ms: UI.sceneMs });
        if (l.text) queue.current.push({ kind: 'hold', ms: UI.eventPauseMs });
      }
    }
    queue.current.push({ kind: 'show', view: viewOf(g) });
    if (!timer.current) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.logSeq]);

  function run() {
    const step = queue.current.shift();
    if (!step) {
      timer.current = null;
      setRolling(false);
      setSettled(true);
      // Make sure nothing drifted.
      const g = latest.current;
      setPositions(Object.fromEntries(g.players.map((p) => [p.id, p.pos])));
      setRevealed(g.logSeq);
      setView(viewOf(g));
      return;
    }
    setSettled(false);
    let wait = 0;
    if (step.kind === 'hold') wait = step.ms;
    else if (step.kind === 'land') setRolling(false);
    else if (step.kind === 'show') setView(step.view);
    else if (step.kind === 'move') {
      setPositions((p) => ({ ...p, [step.player]: step.to }));
      if (step.sound) play('step', step.n);
      wait = step.ms;
    } else {
      setRevealed((r) => Math.max(r, step.seq));
      if (step.event?.kind === 'roll') setRolling(true);
    }
    timer.current = setTimeout(run, wait);
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { positions, revealed, rolling, settled, view };
}
