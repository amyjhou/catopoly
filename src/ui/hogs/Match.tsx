import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { HOGS, HOG_CARDS, TEXT, UI, type HogCardId } from '../../config';
import { play as sound } from '../../audio/audio';
import { answers, card, catsOf, check, costOf, defenseOf, findUnit, foe, goalProgress, isCat, leadOf, pullSize, pullers, strengthOf, targetsFor, whyNotAttack, type Why } from '../../hogs/engine';
import { hogs, type HogSeat } from '../../hogs/session';
import { TUTORIAL } from '../../hogs/tutorial';
import type { CardRef, HogAction, HogState, Side, Unit } from '../../hogs/types';
import { Button, Icon, Sheet } from '../common';
import { SoundPanel } from '../Home';
import { Bolt, CardBack, FullCard, MiniCard } from './HogCard';
import { RulesSheet } from './Rules';
import { Coach, LessonDone } from './Coach';
import { story } from './story';
import { usePlayback, type Playback } from './usePlayback';

const T = TEXT.hogs;
const M = T.match;

/** What the player is in the middle of doing. */
type Mode =
  | { k: 'idle' }
  | { k: 'hand'; index: number }
  | { k: 'boss'; side: Side; index: number }
  | { k: 'unit'; side: Side; uid: number }
  | { k: 'attack'; from: number[]; to?: number }
  | { k: 'pull'; from: number[] }
  /** Picking which cards an effect is for. */
  | { k: 'aim'; card: HogCardId; own?: number[]; foe?: number[]; pickedOwn?: number; build: (own?: number, target?: number) => HogAction };
const IDLE: Mode = { k: 'idle' };

const useHogs = () => useSyncExternalStore(hogs.subscribe, hogs.get);

function useWide() {
  const q = '(min-width: 900px) and (min-height: 560px)';
  return useSyncExternalStore(
    (cb) => {
      const m = matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => matchMedia(q).matches,
  );
}

export function Match() {
  const snap = useHogs();
  return snap.view ? <Table key={snap.matchNo} view={snap.view} /> : null;
}

function Table({ view }: { view: HogState }) {
  const snap = useHogs();
  const me = snap.side;
  const them = foe(me);
  const [first, second] = snap.seats;
  const mySeat = me === snap.hostSide ? first : (second ?? first);
  const theirSeat = me === snap.hostSide ? (second ?? first) : first;
  const root = useRef<HTMLDivElement>(null);
  const show = usePlayback(view, me, theirSeat.name, root);
  const s = show.shown;
  const p = s.players[me];
  const q = s.players[them];
  const wide = useWide();
  const [mode, setMode] = useState<Mode>(IDLE);
  const [note, setNote] = useState<{ text: string; id: number } | null>(null);
  const [panel, setPanel] = useState<null | 'menu' | 'sound' | 'rules' | 'story' | { discard: Side }>(null);

  const myMove = !show.busy && s.phase !== 'over' && s.waiting === me;
  const myTurn = myMove && s.phase === 'main';
  const lesson = snap.lesson !== null && myMove ? TUTORIAL[snap.lesson] : undefined;

  // Start each new decision with nothing picked.
  useEffect(() => setMode(IDLE), [s.seq, s.phase]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(id);
  }, [note]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setMode(IDLE);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  // Nothing face-down can help here, so let the pull through after a short pause.
  const canAnswer = answers(s, me).length > 0;
  const mustPass = myMove && (s.phase === 'answer' || s.phase === 'reply') && !canAnswer;
  useEffect(() => {
    if (!mustPass) return;
    const id = setTimeout(() => hogs.act({ t: 'pass' }), HOGS.autoPassMs);
    return () => clearTimeout(id);
  }, [mustPass, s.seq]);
  // The tutorial's ring goes around the first of its targets that's on screen.
  useLayoutEffect(() => {
    root.current?.querySelectorAll('[data-glow]').forEach((x) => x.removeAttribute('data-glow'));
    for (const f of lesson?.focus ?? []) {
      const el = root.current?.querySelector(`[data-tut="${f}"]`);
      if (el) {
        el.setAttribute('data-glow', '');
        break;
      }
    }
  });

  const complain = (why: Why) => {
    sound('error');
    setNote({ text: T.why[why], id: Date.now() });
  };
  const act = (a: HogAction) => {
    const why = check(s, me, a);
    if (why) return complain(why);
    hogs.act(a);
    setMode(IDLE);
  };
  /** Acts now, or asks which cards it's for first. */
  const actOn = (id: CardRef, build: (own?: number, target?: number) => HogAction) => {
    const need = targetsFor(s, me, id);
    if (id === 'hidden' || !need) return act(build());
    if ((need.own && !need.own.length) || (need.foe && !need.foe.length)) return complain('noCats');
    setMode({ k: 'aim', card: id, ...need, build });
  };

  const tapUnit = (side: Side, u: Unit) => {
    sound('tap');
    if (mode.k === 'aim') {
      if (side === me && mode.own && mode.pickedOwn === undefined) {
        if (!mode.own.includes(u.uid)) return complain('target');
        if (!mode.foe) return act(mode.build(u.uid));
        return setMode({ ...mode, pickedOwn: u.uid });
      }
      if (side === them && mode.foe && (!mode.own || mode.pickedOwn !== undefined)) return mode.foe.includes(u.uid) ? act(mode.build(mode.pickedOwn, u.uid)) : complain('target');
      return complain('target');
    }
    if (mode.k === 'pull' && side === me) {
      if (!pullers(s).includes(u)) return u.up ? complain('cantPull') : undefined;
      return setMode({ k: 'pull', from: mode.from.includes(u.uid) ? mode.from.filter((x) => x !== u.uid) : [...mode.from, u.uid] });
    }
    if (mode.k === 'attack') {
      if (side === them) {
        const why = check(s, me, { t: 'attack', from: mode.from, to: u.uid });
        return why ? complain(why) : setMode({ ...mode, to: u.uid });
      }
      if (mode.from.includes(u.uid)) {
        const from = mode.from.filter((x) => x !== u.uid);
        return setMode(from.length ? { k: 'attack', from } : IDLE);
      }
      const why = u.up ? whyNotAttack(s, me, u) : 'notNow';
      return why ? complain(why) : setMode({ k: 'attack', from: [...mode.from, u.uid] });
    }
    if (side === me && myTurn && q.field.length > 0 && !whyNotAttack(s, me, u)) return setMode({ k: 'attack', from: [u.uid] });
    setMode({ k: 'unit', side, uid: u.uid });
  };

  const unitProps = (side: Side, u: Unit) => {
    let mark: 'on' | 'can' | 'no' | undefined;
    let badge: ReactNode;
    let tut: string | undefined = side === me && u.card !== 'hidden' ? `field-${u.card}` : undefined;
    if (mode.k === 'attack') {
      if (side === me) mark = mode.from.includes(u.uid) ? 'on' : u.up && !whyNotAttack(s, me, u) ? 'can' : undefined;
      else if (check(s, me, { t: 'attack', from: mode.from, to: u.uid })) mark = 'no';
      else {
        mark = mode.to === u.uid ? 'on' : 'can';
        tut = u.up ? 'target-up' : 'target-down';
        const a = attackPower(s, me, mode.from);
        const b = defenseOf(s, them, u);
        badge = <span className={`hm-odds ${!u.up ? '' : a > b ? 'good' : a < b ? 'bad' : 'even'}`}>{!u.up ? M.unknown : a > b ? M.win : a < b ? M.lose : M.tie}</span>;
      }
    } else if (mode.k === 'pull' && side === me) mark = mode.from.includes(u.uid) ? 'on' : pullers(s).includes(u) ? 'can' : 'no';
    else if (mode.k === 'aim') {
      const pool = side === me ? (mode.pickedOwn === undefined ? mode.own : [mode.pickedOwn]) : !mode.own || mode.pickedOwn !== undefined ? mode.foe : undefined;
      mark = pool?.includes(u.uid) ? (mode.pickedOwn === u.uid ? 'on' : 'can') : 'no';
    } else if (mode.k === 'unit' && mode.uid === u.uid) mark = 'on';
    else if (mode.k === 'idle' && side === me && myTurn && u.up && q.field.length > 0 && !whyNotAttack(s, me, u)) mark = 'can';
    return { mark, badge, tut };
  };

  const field = (side: Side) => {
    const units = s.players[side].field;
    return (
      <div className={`hm-field ${side === me ? 'mine' : 'theirs'}`}>
        {units.map((u) => (
          <UnitView key={u.uid} s={s} side={side} u={u} show={show} onTap={() => tapUnit(side, u)} {...unitProps(side, u)} />
        ))}
        {Array.from({ length: HOGS.spots - units.length }, (_, i) => (
          <div key={`e${i}`} className="hm-spot" aria-label={T.aria.empty}>
            <Icon name="paw_prints" />
          </div>
        ))}
      </div>
    );
  };

  const inspector = <Inspector s={s} me={me} mode={mode} myTurn={myTurn} tossing={myMove && s.phase === 'discard'} act={act} actOn={actOn} close={() => setMode(IDLE)} wide={wide} attack={(uid) => setMode({ k: 'attack', from: [uid] })} />;
  const inspecting = mode.k === 'hand' || mode.k === 'unit' || mode.k === 'boss';
  const steps = mode.k === 'pull' ? pullSize(s, me, mode.from) : 0;
  const ready = myTurn ? pullers(s).map((u) => u.uid) : [];

  let caption: string;
  if (show.caption && show.busy) caption = show.caption;
  else if (s.phase === 'over') caption = '';
  else if (snap.net === 'hostAway' || !theirSeat.online) caption = M.away(theirSeat.name);
  else if (!myMove) caption = theirSeat.difficulty ? M.thinking(theirSeat.name) : M.theirTurn(theirSeat.name);
  else if (s.phase === 'discard') caption = M.toss(p.hand.length - HOGS.handLimit);
  else if (mode.k === 'attack') caption = attackCaption(s, me, mode);
  else if (mode.k === 'pull') caption = M.choosePullers;
  else if (mode.k === 'aim') caption = mode.own && mode.pickedOwn === undefined ? M.chooseOwn : mode.card === 'tipper' ? M.chooseDown : M.chooseTheirs;
  else if (s.phase !== 'main') caption = canAnswer ? (s.phase === 'answer' ? M.hintAnswer : M.hintReply) : '';
  else caption = M.hint;

  return (
    <div className={`hm ${wide ? 'wide' : ''}`} ref={root} onClick={(e) => e.target instanceof Element && !e.target.closest('button, .hm-insp, .hm-ask, .sheet-backdrop, .hm-over, .coach') && mode.k !== 'idle' && setMode(IDLE)}>
      <header className="hm-top">
        <button className="icon-btn" aria-label={M.menu} onClick={() => setPanel('menu')}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M2 4h16M2 10h16M2 16h16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
        <div className="hm-round">
          <strong>{s.turn === me ? M.yourTurn : M.theirTurn(theirSeat.name)}</strong>
          <span>{M.round(s.round, HOGS.rounds)}</span>
        </div>
        <button className="icon-btn" aria-label={T.home.sound} onClick={() => setPanel('sound')}>
          <Icon name="musical_note" size={22} />
        </button>
      </header>

      <PlayerBar className="hm-foe" s={s} side={them} seat={theirSeat} me={me} active={s.waiting === them && s.phase !== 'over'} onBoss={(index) => setMode({ k: 'boss', side: them, index })} onDiscard={() => setPanel({ discard: them })} emote={snap.emotes.filter((e) => !e.mine).at(-1)} />

      <main className="hm-table">
        {field(them)}
        <Meter lead={me === 0 ? show.blanket : -show.blanket} mine={mySeat} theirs={theirSeat} />
        <p className={`hm-caption ${note ? 'warn' : ''}`} aria-live="polite">
          {note?.text ?? caption}
        </p>
        {field(me)}
        {!wide && inspecting && inspector}
      </main>

      <PlayerBar className="hm-me" s={s} side={me} seat={mySeat} me={me} active={s.waiting === me && s.phase !== 'over'} onBoss={(index) => setMode({ k: 'boss', side: me, index })} onDiscard={() => setPanel({ discard: me })} emote={snap.emotes.filter((e) => e.mine).at(-1)} />

      <div className="hm-hand" aria-label={M.hand}>
        {p.hand.map((id, i) => {
          if (id === 'hidden') return null;
          const playable = myTurn && (isCat(id) || card(id).type === 'action') && p.energy >= costOf(p, id);
          return (
            <button
              key={`${id}-${p.hand.slice(0, i).filter((x) => x === id).length}`}
              data-tut={`hand-${id}`}
              className={`hm-handcard ${mode.k === 'hand' && mode.index === i ? 'on' : ''} ${playable ? 'ready' : ''}`}
              aria-label={HOG_CARDS[id].name}
              onClick={() => {
                sound('tap');
                setMode(mode.k === 'hand' && mode.index === i ? IDLE : { k: 'hand', index: i });
              }}
            >
              <MiniCard id={id} cost={costOf(p, id)} />
            </button>
          );
        })}
      </div>

      <footer className="hm-controls">
        <Energy n={s.turn === me ? p.energy : 0} />
        <div className="hm-buttons">
          {mode.k === 'attack' ? (
            <>
              <Button kind="ghost" onClick={() => setMode(IDLE)}>
                {M.cancel}
              </Button>
              {mode.to === undefined ? (
                <Button kind="secondary" onClick={() => setMode({ k: 'unit', side: me, uid: mode.from[0] })}>
                  {M.details}
                </Button>
              ) : (
                <span data-tut="do-attack">
                  <Button onClick={() => act({ t: 'attack', from: mode.from, to: mode.to! })}>{M.attack}</Button>
                </span>
              )}
            </>
          ) : mode.k === 'pull' ? (
            <>
              <Button kind="ghost" onClick={() => setMode(IDLE)}>
                {M.cancel}
              </Button>
              <span data-tut="do-pull">
                <Button disabled={!mode.from.length} onClick={() => act({ t: 'pull', from: mode.from })}>
                  {M.confirmPull(steps)}
                </Button>
              </span>
            </>
          ) : mode.k === 'aim' ? (
            <Button kind="ghost" onClick={() => setMode(IDLE)}>
              {M.cancel}
            </Button>
          ) : (
            <>
              <Button kind={ready.length ? 'ghost' : 'primary'} disabled={!myTurn} onClick={() => act({ t: 'pull', from: [] })}>
                {ready.length ? M.endNoPull : M.endTurn}
              </Button>
              {(ready.length > 0 || !myTurn) && (
                <span data-tut="pull">
                  <Button disabled={!myTurn} onClick={() => setMode({ k: 'pull', from: ready })}>
                    {myTurn ? M.pull(pullSize(s, me, ready)) : M.pullPlain}
                  </Button>
                </span>
              )}
            </>
          )}
        </div>
      </footer>

      {wide && (
        <aside className="hm-side">
          {inspecting ? inspector : <Story s={s} me={me} opponent={theirSeat.name} />}
          {snap.role !== 'local' && <Emotes />}
        </aside>
      )}

      {myMove && canAnswer && <Ask s={s} me={me} opponent={theirSeat.name} act={act} />}
      {show.spotlight && (
        <button className={`hm-spotlight ${show.spotlight.tone}`} onClick={show.hurry} aria-label={M.skipShow}>
          <span className="hm-spot-label">{show.spotlight.label}</span>
          <FullCard id={show.spotlight.card} />
        </button>
      )}
      {show.banner && <div className={`hm-banner ${s.turn === me ? 'mine' : ''}`}>{show.banner}</div>}
      {lesson && snap.lesson !== null && <Coach step={lesson} index={snap.lesson} />}

      {s.phase === 'over' && !show.busy && (snap.lesson !== null ? <LessonDone /> : <Result s={s} me={me} opponent={theirSeat} canRestart={snap.role !== 'guest'} />)}

      {panel === 'menu' && (
        <Sheet title={M.menu} onClose={() => setPanel(null)}>
          <div className="stack">
            {!wide && (
              <Button kind="secondary" onClick={() => setPanel('story')}>
                {M.story}
              </Button>
            )}
            <Button kind="secondary" onClick={() => setPanel('rules')}>
              {T.home.rules}
            </Button>
            {snap.role !== 'local' && !wide && <Emotes onSent={() => setPanel(null)} />}
            {snap.lesson !== null ? (
              <Button kind="danger" onClick={() => hogs.endTutorial()}>
                {T.tutorial.skip}
              </Button>
            ) : (
              <>
                <Button kind="danger" onClick={() => hogs.open()}>
                  {M.leave}
                </Button>
                <p className="muted small center">{M.leaveHint}</p>
              </>
            )}
          </div>
        </Sheet>
      )}
      {panel === 'sound' && <SoundPanel onClose={() => setPanel(null)} />}
      {panel === 'rules' && <RulesSheet onClose={() => setPanel(null)} />}
      {panel === 'story' && (
        <Sheet title={M.story} onClose={() => setPanel(null)}>
          <Story s={s} me={me} opponent={theirSeat.name} />
        </Sheet>
      )}
      {panel && typeof panel === 'object' && (
        <Sheet title={M.discardOf(panel.discard === me ? M.yours : theirSeat.name)} onClose={() => setPanel(null)} wide>
          {s.players[panel.discard].discard.length === 0 && <p className="muted">{M.emptyDiscard}</p>}
          <div className="hog-grid">
            {[...s.players[panel.discard].discard].reverse().map((id, i) => (
              <FullCard key={i} id={id} />
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

const attackPower = (s: HogState, side: Side, from: number[]) => s.players[side].field.reduce((n, u) => n + (from.includes(u.uid) ? strengthOf(s, side, u) : 0), 0);

function attackCaption(s: HogState, me: Side, mode: Extract<Mode, { k: 'attack' }>): string {
  const cats = s.players[me].field.filter((u) => mode.from.includes(u.uid));
  const n = attackPower(s, me, mode.from);
  const target = findUnit(s.players[foe(me)], mode.to);
  if (!target) return M.pickAttackTarget(cats.map((u) => card(u.card).short).join(' + '), n);
  return target.up ? M.forecast(n, defenseOf(s, foe(me), target)) : M.forecastDown;
}

// ---------------------------------------------------------------------------
// Pieces of the table
// ---------------------------------------------------------------------------

function UnitView({ s, side, u, show, onTap, mark, badge, tut }: { s: HogState; side: Side; u: Unit; show: Playback; onTap: () => void; mark?: string; badge?: ReactNode; tut?: string }) {
  const face = show.revealed[u.uid] ?? u.card;
  const up = u.up || show.revealed[u.uid] !== undefined;
  // Your own face-down cards show a peek of what they are.
  const peek = !up && face !== 'hidden';
  const strength = u.up ? strengthOf(s, side, u) : undefined;
  return (
    <button
      data-uid={u.uid}
      data-tut={tut}
      className={`hm-unit ${mark ?? ''} ${show.leaving.includes(u.uid) ? 'leaving' : ''} ${show.pulling.includes(u.uid) ? 'tugging' : ''} ${u.stunned ? 'stunned' : ''} ${side === s.turn && u.up && u.attacked ? 'tired' : ''}`}
      aria-label={up && face !== 'hidden' ? T.aria.unit(HOG_CARDS[face].name, strength ?? HOG_CARDS[face].strength, HOG_CARDS[face].pull) : T.aria.down}
      onClick={onTap}
    >
      {up && face !== 'hidden' ? <MiniCard key="up" id={face} strength={strength} showCost={false} /> : <CardBack key="down" />}
      {peek && <span className="hm-peek">{HOG_CARDS[face].short}</span>}
      {u.stunned > 0 && <span className="hm-tag">{T.card.stunned}</span>}
      {badge}
    </button>
  );
}

function PlayerBar({ className, s, side, seat, me, active, onBoss, onDiscard, emote }: { className: string; s: HogState; side: Side; seat: HogSeat; me: Side; active: boolean; onBoss: (i: number) => void; onDiscard: () => void; emote?: { id: number; emoji: string } }) {
  const p = s.players[side];
  return (
    <section className={`hm-bar ${className} ${active ? 'active' : ''}`}>
      <Icon name={seat.token} className="hm-face" />
      {emote && (
        <span key={emote.id} className="emote-bubble">
          {emote.emoji}
        </span>
      )}
      <div className="hm-who">
        <strong>{seat.name}</strong>
        <span className="hm-counts">
          <span>
            {M.hand} <b>{p.hand.length}</b>
          </span>
          <span>
            {M.deck} <b>{p.deck.length}</b>
          </span>
          <button onClick={onDiscard}>
            {M.discard} <b>{p.discard.length}</b>
          </button>
        </span>
      </div>
      <div className="hm-bosses">
        {p.bosses.map((b, i) => {
          const g = goalProgress(s, side, b.card);
          return (
            <button key={b.card} data-tut={side === me ? `boss-${b.card}` : undefined} className={`hm-boss ${b.unlocked && !b.played ? 'open' : ''} ${b.played ? 'gone' : ''}`} aria-label={HOG_CARDS[b.card].name} onClick={() => onBoss(i)}>
              <img src={`${import.meta.env.BASE_URL}cards/${b.card}.svg`} alt="" draggable={false} />
              <span>{b.played ? T.card.gone : b.unlocked ? T.card.unlocked : g ? `${Math.min(g.have, g.need)}/${g.need}` : `0/${HOGS.goals.pull}`}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The blanket, sliding between the two players. */
function Meter({ lead, mine, theirs }: { lead: number; mine: HogSeat; theirs: HogSeat }) {
  const n = HOGS.blanketToWin;
  return (
    <div className="hm-meter" data-tut="meter" role="img" aria-label={T.aria.meter(lead)}>
      <Icon name={theirs.token} className="hm-end" />
      <div className="hm-track">
        {Array.from({ length: n * 2 + 1 }, (_, i) => (
          <i key={i} className={i === n ? 'mid' : i === 0 || i === n * 2 ? 'goal' : ''} />
        ))}
        <div className={`hm-blanket ${lead > 0 ? 'mine' : lead < 0 ? 'theirs' : ''}`} style={{ left: `${((lead + n) / (n * 2)) * 100}%` }}>
          <span>{Math.abs(lead)}</span>
        </div>
      </div>
      <Icon name={mine.token} className="hm-end" />
      <span className="hm-lead">{lead === 0 ? M.even : lead > 0 ? M.ahead(lead) : M.behind(-lead)}</span>
    </div>
  );
}

function Energy({ n }: { n: number }) {
  return (
    <div className="hm-energy" data-tut="energy" role="img" aria-label={T.aria.energy(n)}>
      <span>{M.energy}</span>
      <div>
        {Array.from({ length: Math.max(HOGS.energyPerTurn, n) }, (_, i) => (
          <i key={i} className={i < n ? 'on' : ''}>
            <Bolt />
          </i>
        ))}
      </div>
    </div>
  );
}

function Story({ s, me, opponent }: { s: HogState; me: Side; opponent: string }) {
  const lines = s.events.flatMap(({ id, e }) => {
    const text = story(e, me, opponent);
    return text ? [{ id, text, turn: e.k === 'turn' }] : [];
  });
  return (
    <div className="hm-story">
      <h3>{M.story}</h3>
      <ol>
        {lines.reverse().map((l) => (
          <li key={l.id} className={l.turn ? 'turn' : ''}>
            {l.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Emotes({ onSent }: { onSent?: () => void }) {
  return (
    <div className="emotes">
      {UI.emotes.map((e) => (
        <button
          key={e}
          className="emote-btn"
          aria-label={T.aria.emote(e)}
          onClick={() => {
            sound(e === UI.emotes[0] ? 'meow' : 'pop');
            hogs.emote(e);
            onSent?.();
          }}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

/** The card you tapped, in full, with what you can do with it. */
function Inspector({ s, me, mode, myTurn, tossing, act, actOn, attack, close, wide }: { s: HogState; me: Side; mode: Mode; myTurn: boolean; tossing: boolean; act: (a: HogAction) => void; actOn: (id: CardRef, build: (own?: number, target?: number) => HogAction) => void; attack: (uid: number) => void; close: () => void; wide: boolean }) {
  const p = s.players[me];
  let id = 'hidden' as CardRef;
  let strength: number | undefined;
  const notes: string[] = [];
  const buttons: ReactNode[] = [];
  /** A button that says why when it can't be used. */
  const button = (key: string, label: string, probe: HogAction, run: () => void, kind: 'primary' | 'secondary' = 'primary') => {
    const why = check(s, me, probe);
    const blocked = why !== null && why !== 'target';
    if (blocked && why !== 'notNow') notes.push(T.why[why]);
    buttons.push(
      <span key={key} data-tut={blocked ? undefined : `do-${key}`}>
        <Button kind={kind} disabled={blocked} onClick={run}>
          {label}
        </Button>
      </span>,
    );
  };

  if (mode.k === 'hand') {
    const hand = mode.index;
    id = p.hand[hand] ?? 'hidden';
    if (tossing) button('toss', M.tossOne, { t: 'toss', hand }, () => act({ t: 'toss', hand }));
    else if (myTurn) {
      const playable = isCat(id) || card(id).type === 'action';
      if (playable) button('play', M.play(costOf(p, id)), { t: 'play', hand }, () => actOn(id, (own, target) => ({ t: 'play', hand, own, target })));
      button('place', M.place, { t: 'place', hand }, () => act({ t: 'place', hand }), playable ? 'secondary' : 'primary');
    }
  } else if (mode.k === 'boss') {
    const b = s.players[mode.side].bosses[mode.index];
    id = b.card;
    if (mode.side === me && myTurn && !b.played) button('play', M.play(HOGS.bossCost), { t: 'boss', index: mode.index }, () => actOn(b.card, (_own, target) => ({ t: 'boss', index: mode.index, target })));
  } else if (mode.k === 'unit') {
    const u = findUnit(s.players[mode.side], mode.uid);
    if (!u) return null;
    id = u.card;
    if (u.up) {
      strength = strengthOf(s, mode.side, u);
      if (u.stunned) notes.push(T.why.stunned);
      else if (mode.side === me && myTurn && u.fresh && !p.allOut) notes.push(T.card.fresh);
      if (mode.side === me && myTurn && !whyNotAttack(s, me, u) && s.players[foe(me)].field.length) buttons.push(<Button key="attack" onClick={() => attack(u.uid)}>{M.attack}</Button>);
    } else {
      if (u.seen) notes.push(mode.side === me ? T.card.seen : T.card.seenTheirs);
      if (mode.side === me && myTurn && isCat(u.card)) button('flip', M.flip, { t: 'flip', uid: u.uid }, () => actOn(u.card, (_own, target) => ({ t: 'flip', uid: u.uid, target })));
    }
  } else return null;

  const type = id === 'hidden' ? null : HOG_CARDS[id].type;
  if (type && T.typeHints[type] && !(mode.k === 'boss' && s.players[mode.side].bosses[mode.index].unlocked)) notes.push(T.typeHints[type]);
  return (
    <div className="hm-insp">
      <button className="icon-btn hm-insp-x" aria-label={TEXT.aria.close} onClick={close}>
        ✕
      </button>
      {id === 'hidden' ? (
        <div className="hm-insp-hidden">
          <CardBack />
          <div>
            <h3>{T.card.faceDown}</h3>
            <p>{T.card.faceDownTheirs}</p>
          </div>
        </div>
      ) : wide ? (
        <FullCard id={id} strength={strength} />
      ) : (
        <Details id={id} strength={strength} />
      )}
      {notes.length > 0 && <p className="hm-insp-note">{[...new Set(notes)].join(' ')}</p>}
      {buttons.length > 0 && <div className="row">{buttons}</div>}
    </div>
  );
}

/** Card details laid out sideways, for narrow screens. */
function Details({ id, strength }: { id: HogCardId; strength?: number }) {
  const c = HOG_CARDS[id];
  const cat = isCat(id);
  return (
    <div className="hm-details">
      <MiniCard id={id} strength={strength} />
      <div>
        <h3>{c.name}</h3>
        <p className="hm-details-type">
          {T.types[c.type]}
          {cat && ` · ${T.card.strength} ${strength ?? c.strength} · ${T.card.pull} ${c.pull}`}
        </p>
        <p>{c.text}</p>
        {'goal' in c && (
          <p>
            <b>{T.card.goal}:</b> {c.goal}
          </p>
        )}
      </div>
    </div>
  );
}

/** Your chance to answer a pull, or to cancel the card that answered yours. */
function Ask({ s, me, opponent, act }: { s: HogState; me: Side; opponent: string; act: (a: HogAction) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const list = answers(s, me);
  const chosen = list.find((u) => u.uid === picked) ?? (list.length === 1 ? list[0] : undefined);
  const last = s.chain[s.chain.length - 1];
  const pulling = s.players[s.turn].field.filter((u) => s.pulling.includes(u.uid));
  const fights = chosen && s.phase === 'answer' && isCat(chosen.card);
  return (
    <div className="hm-ask" role="dialog" aria-label={M.answerHint}>
      <h3>{s.phase === 'answer' ? M.answerTitle(opponent, pullSize(s, s.turn, s.pulling)) : M.replyTitle(card(last.card).name)}</h3>
      <div className="hm-ask-cards">
        {list.map((u) => (
          <button key={u.uid} data-tut={`answer-${u.card}`} className={`hm-unit ${chosen === u ? 'on' : ''}`} aria-label={card(u.card).name} onClick={() => setPicked(u.uid)}>
            {u.card !== 'hidden' && <MiniCard id={u.card} showCost={false} />}
          </button>
        ))}
        {chosen && (
          <p>
            <b>{card(chosen.card).name}</b>
            <br />
            {card(chosen.card).text}
          </p>
        )}
      </div>
      {fights ? (
        <>
          <p className="small">{M.fightWho}</p>
          <div className="hm-ask-cards">
            {pulling.map((t) => {
              // Marigold's bonus counts for a cat that jumps out.
              const a = strengthOf(s, me, { ...chosen, up: true });
              const b = defenseOf(s, s.turn, t);
              return (
                <button key={t.uid} className="hm-unit can" aria-label={card(t.card).name} onClick={() => act({ t: 'answer', uid: chosen.uid, target: t.uid })}>
                  {t.card !== 'hidden' && <MiniCard id={t.card} strength={strengthOf(s, s.turn, t)} showCost={false} />}
                  <span className={`hm-odds ${a > b ? 'good' : a < b ? 'bad' : 'even'}`}>{a > b ? M.win : a < b ? M.lose : M.tie}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      <div className="hm-row">
        <Button kind="secondary" onClick={() => act({ t: 'pass' })}>
          {M.pass}
        </Button>
        {!fights && (
          <Button disabled={!chosen} onClick={() => chosen && act({ t: 'answer', uid: chosen.uid })}>
            {M.use}
          </Button>
        )}
      </div>
    </div>
  );
}

function Result({ s, me, opponent, canRestart }: { s: HogState; me: Side; opponent: HogSeat; canRestart: boolean }) {
  const won = s.winner === me;
  const lead = Math.abs(leadOf(s, me));
  useEffect(() => sound(won || s.winner === 'tie' ? 'win' : 'ouch'), []);
  const winner = s.winner === 'tie' ? null : catsOf(s.players[s.winner as Side])[0]?.card;
  return (
    <div className="hm-over">
      <div className="card hm-result">
        {won && (
          <div className="hm-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <Icon key={i} name={['sparkles', 'red_heart', 'yarn', 'party_popper'][i % 4]} />
            ))}
          </div>
        )}
        {winner && winner !== 'hidden' ? <FullCard id={winner} /> : <Icon name="sparkling_heart" size={96} />}
        <h2>{s.winner === 'tie' ? M.tied : won ? M.won : M.lost(opponent.name)}</h2>
        <p>{s.winner === 'tie' ? M.byTie : lead >= HOGS.blanketToWin ? M.byBlanket : M.byRounds(lead)}</p>
        <div className="hm-row">
          <Button kind="ghost" onClick={() => hogs.open()}>
            {M.home}
          </Button>
          {canRestart ? <Button onClick={() => hogs.backToLobby()}>{M.again}</Button> : <span className="muted small">{M.waitAgain(opponent.name)}</span>}
        </div>
      </div>
    </div>
  );
}
