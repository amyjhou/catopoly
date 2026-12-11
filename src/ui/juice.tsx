import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { TEXT, UI } from '../config';
import { boardOf } from '../engine/game';
import type { GameState } from '../engine/types';
import { centerOf } from './Board';
import { Icon, reducedMotion } from './common';
import { play } from '../audio/audio';

/** A little spray of pictures (or soft dust, with no icon) that flies out from one spot on the board. */
type Burst = { id: number; x: number; y: number; icon?: string; count: number; spread: number; dust?: boolean };
/** A trail of coins arcing from one spot on the board to another. */
type Flight = { id: number; from: { x: number; y: number }; to: { x: number; y: number }; count: number };
type BurstSpec = Omit<Burst, 'id'>;

/** Big words in the middle of the board. tone picks the color. */
export type Callout = { id: number; text: string; tone: 'good' | 'bad' | 'gold' | 'water' };

let nextBurst = 0;
const BURST_MS = 1100;
const FLIGHT_MS = 620;
const COIN_GAP_MS = 45;
const CALLOUT_MS = 1300;

/**
 * Game feel: as each happening is shown on screen, spray pictures from
 * where it happened and give the board a nudge for big moments. Nothing
 * here changes the game; it only reacts to what the animation reveals.
 */
export function useJuice(g: GameState, revealed: number, wrap: RefObject<HTMLDivElement | null>, me: string[]) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [callout, setCallout] = useState<Callout | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const calloutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seen = useRef(revealed);
  useEffect(() => {
    const fresh = g.log.filter((l) => l.id > seen.current && l.id <= revealed);
    seen.current = Math.max(seen.current, revealed);
    if (!fresh.length || reducedMotion()) return;
    const n = boardOf(g).side;
    const at = (space: number) => centerOf(space, n);
    const posOf = (pid: string) => g.players.find((p) => p.id === pid)?.pos ?? 0;
    const add: BurstSpec[] = [];
    const later: BurstSpec[] = [];
    const fly: Omit<Flight, 'id'>[] = [];
    let shake = 0;
    // The biggest moment in this batch gets the words; later ones win ties.
    let say: Omit<Callout, 'id'> | null = null;
    let sayRank = 0;
    const offer = (rank: number, c: Omit<Callout, 'id'>) => {
      if (rank >= sayRank) {
        say = c;
        sayRank = rank;
      }
    };
    const mine = (pid: string) => me.includes(pid);
    let doubles = false;
    // Neighbours come from the whole log: a payment's two halves can be shown one at a time.
    const byId = new Map(g.log.map((l, i) => [l.id, i]));
    const near = (id: number, step: number) => {
      const i = byId.get(id);
      return i === undefined ? undefined : g.log[i + step]?.event;
    };
    for (let i = 0; i < fresh.length; i++) {
      const e = fresh[i].event;
      if (!e) continue;
      const next = near(fresh[i].id, 1);
      const prevEvent = near(fresh[i].id, -1);
      // Money changing hands: coins fly from the payer's cat to the payee's.
      if (e.kind === 'cash' && e.delta < 0 && next?.kind === 'cash' && next.delta === -e.delta && next.player !== e.player) {
        const from = at(posOf(e.player));
        const to = at(posOf(next.player));
        fly.push({ from, to, count: Math.max(4, Math.min(14, Math.round(next.delta / 60))) });
        later.push({ ...to, icon: 'coin', count: 7, spread: 6 });
      } else if (e.kind === 'cash' && e.delta >= 100 && !(prevEvent?.kind === 'cash' && prevEvent.delta === -e.delta)) {
        // Money from the bank: a little fountain of coins at the cat.
        add.push({ ...at(posOf(e.player)), icon: 'coin', count: Math.min(10, 4 + Math.round(e.delta / 100)), spread: 7 });
      }
      // A puff of dust where a walking cat lands.
      if (e.kind === 'move' && !e.direct) add.push({ ...at(e.to), count: 8, spread: 5, dust: true });
      if (e.kind === 'roll' && e.dice[0] === e.dice[1] && mine(e.player)) doubles = true;
      else if (e.kind === 'buy') {
        add.push({ ...at(e.space), icon: 'red_heart', count: 10, spread: 9 });
        if (mine(e.player)) offer(2, { text: TEXT.callout.adopted, tone: 'good' });
      }
      else if (e.kind === 'build') {
        const castle = g.props[e.space]?.houses === 5;
        add.push({ ...at(e.space), icon: castle ? 'sparkles' : 'house', count: castle ? 16 : 9, spread: castle ? 14 : 8 });
        if (castle) {
          shake = Math.max(shake, 0.5);
        }
      } else if (e.kind === 'pot' && e.amount > 0) {
        add.push({ ...at(posOf(e.player)), icon: 'herb', count: 14, spread: 14 });
        add.push({ x: 50, y: 50, icon: 'coin', count: 12, spread: 18 });
        shake = Math.max(shake, 0.7);
      } else if (e.kind === 'tub') {
        add.push({ ...at(posOf(e.player)), icon: 'droplet', count: 10, spread: 9 });
        shake = Math.max(shake, 0.4);
        if (mine(e.player)) offer(2, { text: TEXT.callout.splash, tone: 'water' });
      } else if (e.kind === 'cash' && e.delta <= -200) {
        shake = Math.max(shake, Math.min(1, 0.3 - e.delta / 1500));
        if (mine(e.player) && e.delta <= -300 && e.delta > -UI.bigHitAt) offer(4, { text: TEXT.callout.ouch(-e.delta), tone: 'bad' });
      }
      else if (e.kind === 'trade') add.push({ x: 50, y: 50, icon: 'handshake', count: 8, spread: 12 });
      else if (e.kind === 'gameover') {
        add.push({ x: 50, y: 50, icon: 'party_popper', count: 22, spread: 30 });
        add.push({ x: 50, y: 50, icon: 'sparkles', count: 16, spread: 24 });
      }
    }
    const spray = (list: BurstSpec[]) => {
      if (!list.length) return;
      const made = list.map((b) => ({ ...b, id: ++nextBurst }));
      setBursts((bs) => [...bs, ...made]);
      setTimeout(() => setBursts((bs) => bs.filter((b) => !made.includes(b))), BURST_MS);
    };
    spray(add);
    if (fly.length) {
      const made = fly.map((f) => ({ ...f, id: ++nextBurst }));
      setFlights((fs) => [...fs, ...made]);
      setTimeout(() => setFlights((fs) => fs.filter((f) => !made.includes(f))), FLIGHT_MS + 14 * COIN_GAP_MS + 100);
      // Coins clink in, rising in pitch, and burst where they land.
      const coins = made.reduce((n, f) => Math.max(n, f.count), 0);
      for (let k = 0; k < coins; k++) setTimeout(() => play('clink', k), FLIGHT_MS + k * COIN_GAP_MS);
      setTimeout(() => spray(later), FLIGHT_MS);
    }
    if (shake > 0) shakeBoard(wrap.current, shake);
    const show = (words: Omit<Callout, 'id'>) => {
      setCallout({ ...words, id: ++nextBurst });
      if (calloutTimer.current) clearTimeout(calloutTimer.current);
      calloutTimer.current = setTimeout(() => setCallout(null), CALLOUT_MS);
    };
    const words = say as Omit<Callout, 'id'> | null;
    if (words) show(words);
    // Doubles are only known once the dice stop, so shout it as they land.
    else if (doubles) setTimeout(() => show({ text: TEXT.callout.doubles, tone: 'gold' }), UI.diceRollMs + 200);
  }, [revealed, g, wrap, me]);
  return { bursts, callout, flights };
}

function shakeBoard(el: HTMLElement | null, strength: number) {
  if (!el?.animate) return;
  const s = strength;
  el.animate(
    [
      { transform: 'none' },
      { transform: `translate(${-5 * s}px, ${2 * s}px) rotate(${-0.7 * s}deg)` },
      { transform: `translate(${5 * s}px, ${-2 * s}px) rotate(${0.6 * s}deg)` },
      { transform: `translate(${-3 * s}px, ${1 * s}px) rotate(${-0.3 * s}deg)` },
      { transform: `translate(${2 * s}px, 0) rotate(${0.15 * s}deg)` },
      { transform: 'none' },
    ],
    { duration: 420, easing: 'ease-out' },
  );
}

export function Bursts({ bursts, flights = [] }: { bursts: Burst[]; flights?: Flight[] }) {
  return (
    <div className="bursts" aria-hidden="true">
      {flights.map((f) =>
        Array.from({ length: f.count }, (_, k) => {
          const jitter = ((k * 37) % 7) - 3;
          const style = {
            left: `${f.from.x}%`,
            top: `${f.from.y}%`,
            '--fx': `${(f.to.x - f.from.x + jitter * 0.3).toFixed(2)}cqw`,
            '--fy': `${(f.to.y - f.from.y + jitter * 0.3).toFixed(2)}cqw`,
            '--arc': `${-(10 + ((k * 13) % 8))}cqw`,
            animationDelay: `${k * COIN_GAP_MS}ms`,
            animationDuration: `${FLIGHT_MS}ms`,
          } as CSSProperties;
          return (
            <span key={`${f.id}-${k}`} className="coin-fly" style={style}>
              <Icon name="coin" />
            </span>
          );
        }),
      )}
      {bursts.map((b) => (
        <div key={b.id} className="burst" style={{ left: `${b.x}%`, top: `${b.y}%` }}>
          {Array.from({ length: b.count }, (_, k) => {
            const angle = (k / b.count) * Math.PI * 2 + (b.id % 7) * 0.45;
            const reach = b.spread * (0.6 + ((k * 37) % 10) / 25);
            const style = {
              '--dx': `${(Math.cos(angle) * reach).toFixed(2)}cqw`,
              '--dy': `${(Math.sin(angle) * reach - b.spread * 0.35).toFixed(2)}cqw`,
              '--rot': `${((k * 53) % 140) - 70}deg`,
              animationDelay: `${(k % 4) * 25}ms`,
            } as CSSProperties;
            return (
              <span key={k} className={b.dust ? 'bit dust' : 'bit'} style={style}>
                {b.icon && <Icon name={b.icon} />}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function CalloutText({ callout }: { callout: Callout | null }) {
  if (!callout) return null;
  return (
    <div className="callout-wrap" aria-hidden="true">
      <div key={callout.id} className={`callout callout-${callout.tone}`}>
        {callout.text}
      </div>
    </div>
  );
}
