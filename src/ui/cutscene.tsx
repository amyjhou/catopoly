import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { play } from '../audio/audio';
import { TEXT, UI } from '../config';
import { boardOf } from '../engine/board';
import type { GameEvent, GameState } from '../engine/types';
import { Icon, reducedMotion } from './common';

/**
 * Cinematic moments: for the biggest plays the whole screen cuts to a short
 * scene with an impact frame, speed lines and the cat flying in. The game
 * waits for it (see useAnimator), and a tap skips it.
 */

type Scene = { id: number; title: string; sub: string; icon: string; token: string; color: string; tone: 'gold' | 'good' | 'bad' };

/** Which happenings are big enough for a scene. Shared with useAnimator so the game waits for it. */
export function sceneFor(g: GameState, e: GameEvent | undefined): Omit<Scene, 'id' | 'token' | 'color'> | null {
  if (!e) return null;
  const name = (pid: string) => g.players.find((p) => p.id === pid)?.name ?? '';
  const C = TEXT.cutscene;
  if (e.kind === 'build' && g.props[e.space]?.houses === 5) return { title: C.castle, sub: C.castleSub(name(e.player), boardOf(g).spaces[e.space].name.replace(/­/g, '')), icon: 'castle', tone: 'gold' };
  if (e.kind === 'pot' && e.amount > 0) return { title: C.jackpot, sub: C.jackpotSub(name(e.player), e.amount), icon: 'money_bag', tone: 'good' };
  if (e.kind === 'bankrupt') return { title: C.knockout, sub: C.knockoutSub(name(e.player)), icon: 'crying_cat', tone: 'bad' };
  if (e.kind === 'cash' && e.delta <= -UI.bigHitAt) return { title: C.bigHit, sub: C.bigHitSub(name(e.player), -e.delta), icon: 'weary_cat', tone: 'bad' };
  return null;
}

/** The player a scene is about. */
function playerOf(e: GameEvent) {
  return 'player' in e ? e.player : undefined;
}

let nextScene = 0;

export function useCutscene(g: GameState, revealed: number) {
  const [scene, setScene] = useState<Scene | null>(null);
  const seen = useRef(revealed);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const fresh = g.log.filter((l) => l.id > seen.current && l.id <= revealed);
    seen.current = Math.max(seen.current, revealed);
    // A big jump means we're catching up, not watching it happen.
    if (!fresh.length || fresh.length > 12 || reducedMotion()) return;
    for (const l of [...fresh].reverse()) {
      const s = sceneFor(g, l.event);
      const pid = l.event && playerOf(l.event);
      const p = g.players.find((q) => q.id === pid);
      if (!s || !p) continue;
      setScene({ ...s, id: ++nextScene, token: p.token, color: p.color });
      play('whoosh');
      setTimeout(() => play('impact'), UI.sceneImpactMs);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setScene(null), UI.sceneMs);
      break;
    }
  }, [revealed, g]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return { scene, skip: () => setScene(null) };
}

export function Cutscene({ scene, onSkip }: { scene: Scene | null; onSkip: () => void }) {
  if (!scene) return null;
  const style = { '--pc': scene.color, '--scene-ms': `${UI.sceneMs}ms` } as CSSProperties;
  return (
    <div key={scene.id} className={`cutscene cs-${scene.tone}`} style={style} onClick={onSkip} aria-live="polite">
      <div className="cs-dim" />
      <div className="cs-lines" />
      <div className="cs-impact" />
      <div className="cs-stage">
        <div className="cs-band">
          <div className="cs-hero">
            <Icon name={scene.token} size="100%" />
          </div>
          <div className="cs-words">
            <div className="cs-title">{scene.title}</div>
            <div className="cs-sub">
              <Icon name={scene.icon} size="1.3em" /> {scene.sub}
            </div>
          </div>
        </div>
      </div>
      <div className="cs-sparks">
        {Array.from({ length: 22 }, (_, k) => {
          const angle = (k / 22) * Math.PI * 2 + (scene.id % 5) * 0.3;
          const reach = 32 + ((k * 29) % 20);
          const s = {
            '--sx': `${(Math.cos(angle) * reach).toFixed(1)}vmax`,
            '--sy': `${(Math.sin(angle) * reach).toFixed(1)}vmax`,
            '--sr': `${(angle * 180) / Math.PI}deg`,
            animationDelay: `${UI.sceneImpactMs + (k % 3) * 40}ms`,
          } as CSSProperties;
          return k % 2 ? <span key={k} className="cs-shard" style={s} /> : (
            <span key={k} className="cs-spark" style={s}>
              <Icon name={k % 4 ? 'sparkles' : scene.icon} size="100%" />
            </span>
          );
        })}
      </div>
      <div className="cs-flash" />
    </div>
  );
}
