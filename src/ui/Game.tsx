import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { GROUPS, RULES, TEXT, UI, money, type DeckId } from '../config';
import { boardOf, currentPlayer, getPlayer, netWorth, priceOf, propsOf, spaceAt } from '../engine/game';
import { profileOf } from '../engine/ai';
import type { GameState, Player } from '../engine/types';
import { play } from '../audio/audio';
import { session, type Snapshot } from '../net/session';
import { Board } from './Board';
import { Button, Die, Icon, Sheet, reducedMotion, useSession } from './common';
import { Deed } from './Deed';
import { SoundPanel } from './Home';
import { AuctionSheet, IncomingTrade, TradeBuilder } from './Trade';
import { useAnimator, type Animation } from './useAnimator';
import { Bursts, CalloutText, useJuice } from './juice';
import { Cutscene, useCutscene } from './cutscene';

/** The local human who needs to act right now, if any. */
export function actingLocal(snap: Snapshot): string | null {
  const g = snap.game;
  if (!g || g.phase === 'gameover') return null;
  const mine = snap.me.filter((id) => getPlayer(g, id)?.kind === 'human' && !getPlayer(g, id)?.bankrupt);
  if (g.trade && mine.includes(g.trade.to)) return g.trade.to;
  if (g.phase === 'auction' && g.auction) {
    const bidder = g.players.find((p) => mine.includes(p.id) && g.auction!.bids[p.id] === null);
    if (bidder) return bidder.id;
  }
  if (g.phase === 'debt' && g.debt && mine.includes(g.debt.player)) return g.debt.player;
  const cur = currentPlayer(g);
  return mine.includes(cur.id) ? cur.id : null;
}

/** Whose cats/trade view we show on this device. */
function viewerOf(snap: Snapshot): string | null {
  const g = snap.game!;
  const acting = actingLocal(snap);
  if (acting) return acting;
  const mine = snap.me.filter((id) => getPlayer(g, id) && !getPlayer(g, id)!.bankrupt);
  const cur = currentPlayer(g);
  return mine.includes(cur.id) ? cur.id : (mine[0] ?? null);
}

export function Game() {
  const snap = useSession();
  const g = snap.game!;
  const viewer = viewerOf(snap);
  const [tile, setTile] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | 'cats' | 'trade' | 'log' | 'menu' | 'sound'>(null);
  const anim = useAnimator(g);
  useGameSounds(g, snap.me, anim.revealed);
  const { card, dismiss: dismissCard } = useCardReveal(g, anim.revealed);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { bursts, callout, flights } = useJuice(g, anim.revealed, wrapRef, snap.me);
  const { scene, skip: skipScene } = useCutscene(g, anim.revealed);
  // Money, bath bubbles and the Catnip Patch as of where the animation has got to.
  const shown: GameState = { ...g, players: anim.view.players, pot: anim.view.pot };
  // Once the token has landed, outline the space it landed on in the player's color.
  const mover = g.players[g.turn];
  const landed = anim.settled && g.phase !== 'roll' && g.phase !== 'gameover' && !mover.bankrupt ? mover.pos : null;

  return (
    <div className="game">
      <TopBar g={g} snap={snap} onMenu={() => setSheet('menu')} onSound={() => setSheet('sound')} />
      <div className="board-wrap" ref={wrapRef}>
        <Board game={shown} positions={anim.positions} onTile={setTile} highlight={tile} landed={landed} center={<Center snap={snap} anim={anim} onShowTile={setTile} />} />
        <Bursts bursts={bursts} flights={flights} />
        <Motes />
        <CalloutText callout={callout} />
        {card && <CardReveal g={g} deck={card.deck} index={card.card} player={getPlayer(g, card.player)!} onClose={dismissCard} />}
      </div>
      <aside className="side">
        <Players g={shown} snap={snap} />
        <div className="side-actions">
          <Button kind="secondary" disabled={!viewer} onClick={() => setSheet('cats')}>
            <Icon name="cat" size={22} /> {TEXT.game.myCats}
          </Button>
          <Button kind="secondary" disabled={!viewer || !!g.trade || g.phase === 'auction' || g.phase === 'gameover' || currentPlayer(g).id !== viewer} onClick={() => setSheet('trade')}>
            <Icon name="handshake" size={22} /> {TEXT.game.trade}
          </Button>
          {snap.role !== 'local' && <Emotes />}
        </div>
        {!viewer ? <p className="why">{TEXT.game.watching}</p> : g.phase === 'auction' ? <p className="why">{TEXT.game.tradeAfterAuction}</p> : g.trade ? <p className="why">{TEXT.game.tradeOneAtATime}</p> : g.phase !== 'gameover' && currentPlayer(g).id !== viewer ? <p className="why">{TEXT.trade.onYourTurn}</p> : null}
        <Log g={g} revealed={anim.revealed} />
      </aside>

      {sheet === 'cats' && viewer && <MyCats g={g} viewer={viewer} onClose={() => setSheet(null)} onTile={(i) => setTile(i)} />}
      {sheet === 'trade' && viewer && <TradeBuilder g={g} viewer={viewer} onClose={() => setSheet(null)} />}
      {sheet === 'sound' && <SoundPanel onClose={() => setSheet(null)} />}
      {sheet === 'menu' && (
        <Sheet title={TEXT.game.menu} onClose={() => setSheet(null)}>
          <div className="stack">
            <Button kind="secondary" onClick={() => setSheet('sound')}>
              {TEXT.home.settings}
            </Button>
            <Button kind="danger" onClick={() => confirm(TEXT.game.leaveConfirm) && session.leave()}>
              {TEXT.game.leave}
            </Button>
            <p className="muted small">{TEXT.game.version(typeof __BUILD__ === 'string' ? __BUILD__ : 'dev')}</p>
          </div>
        </Sheet>
      )}
      {/* After the other sheets, so a cat opened from My cats shows on top of it. */}
      {tile !== null && (
        <Sheet onClose={() => setTile(null)}>
          <Deed game={g} space={tile} viewer={viewer} />
        </Sheet>
      )}
      {anim.settled && <Prompts snap={snap} />}
      {g.phase === 'gameover' && <GameOver g={g} />}
      <Cutscene scene={scene} onSkip={skipScene} />
    </div>
  );
}

function TopBar({ g, snap, onMenu, onSound }: { g: GameState; snap: Snapshot; onMenu: () => void; onSound: () => void }) {
  return (
    <header className="topbar">
      <button className="icon-btn" aria-label={TEXT.aria.menu} onClick={onMenu}>
        ☰
      </button>
      <div className="topbar-mid">
        <span className="round">{TEXT.game.round(g.round, g.settings.roundLimit)}</span>
        {snap.roomCode && <span className="muted small">{TEXT.misc.hostCode(snap.roomCode)}</span>}
        {snap.net === 'hostAway' && <span className="tag warn">{TEXT.room.hostLeft}</span>}
      </div>
      <button className="icon-btn" aria-label={TEXT.aria.soundToggle} onClick={onSound}>
        <Icon name="musical_note" size={22} />
      </button>
    </header>
  );
}

function Center({ snap, anim, onShowTile }: { snap: Snapshot; anim: Animation; onShowTile: (i: number) => void }) {
  const g = snap.game!;
  const cur = currentPlayer(g);
  const acting = actingLocal(snap);
  const myTurn = acting === cur.id;
  const localHumans = snap.me.filter((id) => getPlayer(g, id)?.kind === 'human').length;
  const rolling = anim.rolling;
  const recent = g.log.filter((l) => l.text && l.id <= anim.revealed).slice(-UI.recentLines);
  const act = (a: Parameters<typeof session.act>[1]) => acting && session.act(acting, a);

  let controls: React.ReactNode = null;
  if (g.phase === 'gameover') controls = null;
  else if (!anim.settled) controls = <p className="center-msg muted">{cur.kind === 'ai' ? TEXT.game.aiThinking(cur.name) : '\u00a0'}</p>;
  else if (g.phase === 'debt' && g.debt && acting === g.debt.player) {
    const p = getPlayer(g, g.debt.player)!;
    controls = (
      <>
        <p className="center-msg warn">{TEXT.game.debt(g.debt.amount)}</p>
        <div className="row center">
          <Button disabled={p.cash < g.debt.amount} onClick={() => act({ type: 'payDebt' })}>
            {TEXT.game.payDebt}
          </Button>
          <Button kind="danger" onClick={() => confirm(TEXT.game.bankruptConfirm) && act({ type: 'bankrupt' })}>
            {TEXT.game.bankrupt}
          </Button>
        </div>
        {p.cash < g.debt.amount && <p className="why">{TEXT.game.needMore(g.debt.amount - p.cash)}</p>}
      </>
    );
  } else if (myTurn && g.phase === 'roll') {
    controls = (
      <div className="row center">
        {cur.inTub ? (
          <>
            <Button onClick={() => act({ type: 'roll' })}>{TEXT.game.rollDoubles}</Button>
            <Button kind="secondary" disabled={cur.cash < RULES.tubFee} onClick={() => act({ type: 'payTub' })}>
              {TEXT.game.payTub(RULES.tubFee)}
            </Button>
            {cur.skipCards > 0 && (
              <Button kind="secondary" onClick={() => act({ type: 'useCard' })}>
                {TEXT.game.useCard}
              </Button>
            )}
            {cur.cash < RULES.tubFee && <p className="why full">{TEXT.game.needMore(RULES.tubFee - cur.cash)}</p>}
          </>
        ) : (
          <Button className="big" onClick={() => act({ type: 'roll' })}>
            {g.extraRoll ? TEXT.game.rollAgain : TEXT.game.roll}
          </Button>
        )}
      </div>
    );
  } else if (myTurn && g.phase === 'buy') {
    const price = priceOf(g, cur.pos);
    controls = (
      <div className="buy-box">
        <BuyInfo g={g} space={cur.pos} onClick={() => onShowTile(cur.pos)} />
        <div className="row center">
          <Button disabled={cur.cash < price} onClick={() => act({ type: 'buy' })}>
            {TEXT.game.buy(price)}
          </Button>
          <Button kind="secondary" onClick={() => act({ type: 'decline' })}>
            {g.settings.declineMode === 'skip' ? TEXT.game.skip : TEXT.game.auction}
          </Button>
        </div>
        {cur.cash < price && <p className="why">{TEXT.game.needMore(price - cur.cash)}</p>}
      </div>
    );
  } else if (myTurn && g.phase === 'end') {
    controls = (
      <div className="row center">
        <Button className="big" onClick={() => act({ type: 'endTurn' })}>
          {TEXT.game.endTurn}
        </Button>
      </div>
    );
  } else {
    const waitingOn = g.phase === 'debt' && g.debt ? getPlayer(g, g.debt.player)! : cur;
    controls = <p className="center-msg muted">{waitingOn.kind === 'ai' ? TEXT.game.aiThinking(waitingOn.name) : TEXT.game.waiting(waitingOn.name)}</p>;
  }

  return (
    <div className="center">
      <div className="center-top">
        <div key={`${cur.id}-${g.round}`} className={`turn-pill ${myTurn ? 'mine' : ''}`} style={{ ['--pc' as string]: cur.color }}>
          <Icon name={cur.token} size={24} />
          <span>{myTurn ? (localHumans > 1 ? TEXT.game.namedTurn(cur.name) : TEXT.game.yourTurn) : TEXT.game.theirTurn(cur.name)}</span>
        </div>
        {cur.inTub && <div className="muted small">{TEXT.game.inTub(cur.tubTries, RULES.maxTubTurns)}</div>}
      </div>
      <div className={`dice ${g.phase === 'buy' && myTurn ? 'small' : ''}`} aria-label={TEXT.aria.dice(g.dice[0], g.dice[1])}>
        <Die value={g.dice[0]} rolling={rolling} />
        <Die value={g.dice[1]} rolling={rolling} />
      </div>
      <div className={`pot ${g.phase === 'buy' && myTurn ? 'hide-short' : ''}`} title={TEXT.game.potHint}>
        <Icon name="herb" size={20} />
        <span>
          {/* As of where the animation has got to, so it fills up once the token lands. */}
          {TEXT.game.pot}: <Cash value={anim.view.pot} />
        </span>
      </div>
      <div className="center-controls">{controls}</div>
      <ol className="recent" aria-live="polite">
        {recent.map((l, k) => (
          <li key={l.id} className={k === recent.length - 1 ? 'newest' : ''}>
            {l.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

function BuyInfo({ g, space, onClick }: { g: GameState; space: number; onClick: () => void }) {
  const board = boardOf(g);
  const d = spaceAt(g, space);
  const color = d.kind === 'cat' ? GROUPS[d.group].color : 'var(--cream-2)';
  const rent = d.kind === 'cat' ? d.rent[0] : d.kind === 'nap' ? board.napRent[0] : null;
  return (
    <button className="buy-info" onClick={onClick} style={{ ['--gc' as string]: color }}>
      <span className="buy-info-name">
        {'icon' in d && <Icon name={d.icon} size={20} />} {d.name}
      </span>
      <span className="muted small">
        {rent !== null ? `${TEXT.deed.rent} ${money(rent)}` : TEXT.deed.toyRent(1, board.toyMultiplier[0])} · {TEXT.game.cash} {money(getPlayer(g, g.players[g.turn].id)!.cash)}
      </span>
    </button>
  );
}

function Players({ g, snap }: { g: GameState; snap: Snapshot }) {
  const cur = currentPlayer(g);
  return (
    <ul className={`players ${g.players.length > 4 ? 'many' : ''}`}>
      {g.players.map((p) => {
        const emote = snap.emotes.filter((e) => e.pid === p.id).at(-1);
        const offline = snap.role !== 'local' && p.kind === 'human' && snap.online[p.id] === false;
        return (
          <li key={p.id} className={`player ${p.id === cur.id ? 'current' : ''} ${p.bankrupt ? 'out' : ''}`} style={{ ['--pc' as string]: p.color }}>
            <Icon name={p.token} size={g.players.length > 4 ? 28 : 34} />
            <div className="player-main">
              <div className="player-name">
                {p.name}
                {snap.me.includes(p.id) && snap.role !== 'local' && <span className="muted"> {TEXT.misc.yourSeat}</span>}
              </div>
              <div className="player-sub">
                {p.kind === 'ai' && <span className="tag">{aiBadgeFor(p)}</span>}
                {offline && <span className="tag warn">{TEXT.game.offline}</span>}
                {p.inTub && <Icon name="bathtub" size={16} />}
                {p.skipCards > 0 && <span className="tag">{TEXT.game.tubCards(p.skipCards)}</span>}
              </div>
            </div>
            <div className="player-cash">
              <Cash value={p.cash} ticks={snap.me.includes(p.id)} />
              <span className="muted small">{propsOf(g, p.id).length} <Icon name="cat" size={12} /></span>
            </div>
            {emote && (
              <span key={emote.id} className="emote-bubble">
                {emote.emoji}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** A player's cash that counts to each new amount, with a +$ or -$ that floats up. */
/** ticks: count up with little rising clicks (for your own cash). */
function Cash({ value, ticks = false }: { value: number; ticks?: boolean }) {
  const [shown, setShown] = useState(value);
  const [floats, setFloats] = useState<{ id: number; delta: number }[]>([]);
  const prev = useRef(value);
  const shownRef = useRef(value);
  const nextId = useRef(0);
  const numRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const from = prev.current;
    if (value === from) return;
    prev.current = value;
    const id = ++nextId.current;
    const delta = value - from;
    setFloats((f) => [...f.slice(-2), { id, delta }]);
    if (!reducedMotion()) {
      // A quick pop: bigger for bigger amounts.
      const big = Math.min(0.35, 0.12 + Math.abs(delta) / 4000);
      numRef.current?.animate?.(
        [{ transform: 'scale(1)' }, { transform: `scale(${1 + big}) rotate(${delta > 0 ? -3 : 3}deg)`, color: delta > 0 ? '#3d8a5a' : '#d0574b' }, { transform: 'scale(1)' }],
        { duration: 420, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' },
      );
    }
    if (reducedMotion()) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const startVal = shownRef.current;
    let raf = 0;
    let clicks = 0;
    const totalClicks = ticks && Math.abs(delta) >= 20 ? Math.min(9, 3 + Math.round(Math.abs(delta) / 150)) : 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / UI.cashCountMs);
      while (clicks < totalClicks && k >= clicks / totalClicks) play('tick', delta > 0 ? clicks++ : totalClicks - 1 - clicks++);
      const v = Math.round(startVal + (value - startVal) * (1 - (1 - k) ** 3));
      shownRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ticks]);
  return (
    <>
      <strong ref={numRef} className="cash-num">{money(shown)}</strong>
      {floats.map((f) => (
        <span key={f.id} className={`cash-float ${f.delta > 0 ? 'up' : 'down'}`} aria-hidden="true" onAnimationEnd={() => setFloats((fs) => fs.filter((x) => x.id !== f.id))}>
          {f.delta > 0 ? '+' : '−'}
          {money(Math.abs(f.delta))}
        </span>
      ))}
    </>
  );
}

function Emotes() {
  return (
    <div className="emotes" aria-label={TEXT.game.emote}>
      {UI.emotes.map((e) => (
        <button
          key={e}
          className="emote-btn"
          onClick={() => {
            play(e === UI.emotes[0] ? 'meow' : 'pop');
            session.emote(e);
          }}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

function Log({ g, revealed }: { g: GameState; revealed: number }) {
  const lines = g.log.filter((l) => l.text && l.id <= revealed).slice(-30).reverse();
  return (
    <details className="log" open>
      <summary>{TEXT.game.log}</summary>
      <ol>
        {lines.map((l) => (
          <li key={l.id}>{l.text}</li>
        ))}
      </ol>
    </details>
  );
}

function MyCats({ g, viewer, onClose, onTile }: { g: GameState; viewer: string; onClose: () => void; onTile: (i: number) => void }) {
  const mine = propsOf(g, viewer);
  const p = getPlayer(g, viewer)!;
  return (
    <Sheet title={`${TEXT.game.myCats} · ${money(p.cash)}`} onClose={onClose} wide>
      {mine.length === 0 && <p className="muted">{TEXT.game.noCats}</p>}
      <ul className="cat-list">
        {mine.map((i) => {
          const d = spaceAt(g, i);
          const o = g.props[i];
          return (
            <li key={i}>
              <button className="cat-row" onClick={() => onTile(i)}>
                <span className="swatch" style={{ background: d.kind === 'cat' ? GROUPS[d.group].color : 'var(--cream-2)' }} />
                <span className="cat-name">{d.name}</span>
                <span className="muted small">
                  {TEXT.deed.level(o.houses)} {o.mortgaged && TEXT.game.mortgaged}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="muted small">
        {TEXT.game.netWorth}: {money(netWorth(g, viewer))}
      </p>
    </Sheet>
  );
}

/** Modal prompts: auctions and incoming trades for players on this device. */
function Prompts({ snap }: { snap: Snapshot }) {
  const g = snap.game!;
  const acting = actingLocal(snap);
  if (!acting) {
    // Outgoing trade waiting on someone else.
    const mineOut = g.trade && snap.me.includes(g.trade.from);
    if (mineOut) {
      const to = getPlayer(g, g.trade!.to)!;
      return (
        <div className="banner">
          <span>{TEXT.trade.pending(to.name)}</span>
          <Button kind="ghost" onClick={() => session.act(g.trade!.from, { type: 'cancelTrade' })}>
            {TEXT.trade.withdraw}
          </Button>
        </div>
      );
    }
    if (g.phase === 'auction' && g.auction && snap.me.some((id) => g.auction!.bids[id] !== undefined && g.auction!.bids[id] !== null)) {
      return <div className="banner">{TEXT.auction.waiting}</div>;
    }
    return null;
  }
  const localHumans = snap.me.filter((id) => getPlayer(g, id)?.kind === 'human').length;
  if (g.trade && g.trade.to === acting) return <IncomingTrade g={g} viewer={acting} passDevice={localHumans > 1} />;
  if (g.phase === 'auction' && g.auction && g.auction.bids[acting] === null) {
    return <AuctionSheet key={acting} g={g} viewer={acting} passDevice={localHumans > 1} />;
  }
  return null;
}

function GameOver({ g }: { g: GameState }) {
  const winner = g.winner ? getPlayer(g, g.winner) : undefined;
  const ranked = useMemo(() => [...g.players].sort((a, b) => netWorth(g, b.id) - netWorth(g, a.id)), [g]);
  return (
    <Sheet>
      <Confetti />
      <div className="gameover">
        <Icon name="trophy" size={80} className="trophy-shine" />
        {winner && (
          <>
            <Icon name={winner.token} size={64} className="winner-bounce" />
            <h2>{TEXT.game.winner(winner.name)}</h2>
            <p className="muted">{TEXT.game.winnerSub}</p>
          </>
        )}
        <ol className="ranking">
          {ranked.map((p) => (
            <li key={p.id}>
              <Icon name={p.token} size={22} /> {p.name} — {money(netWorth(g, p.id))}
            </li>
          ))}
        </ol>
        <Button onClick={() => session.goHome()}>{TEXT.game.playAgain}</Button>
      </div>
    </Sheet>
  );
}

function useCardReveal(g: GameState, revealed: number) {
  const [shown, setShown] = useState<{ deck: DeckId; card: number; player: string } | null>(null);
  const seen = useRef(revealed);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const fresh = g.log.filter((l) => l.id > seen.current && l.id <= revealed);
    seen.current = Math.max(seen.current, revealed);
    const c = fresh.reverse().find((l) => l.event?.kind === 'card')?.event;
    if (!c || c.kind !== 'card') return;
    setShown({ deck: c.deck, card: c.card, player: c.player });
    // The hide timer lives outside the effect so later game updates can't cancel it.
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShown(null), UI.cardShowMs);
  }, [revealed, g.log]);
  useEffect(() => () => void (hideTimer.current && clearTimeout(hideTimer.current)), []);
  return { card: shown, dismiss: () => setShown(null) };
}

function CardReveal({ g, deck, index, player, onClose }: { g: GameState; deck: DeckId; index: number; player: Player; onClose: () => void }) {
  const d = boardOf(g).decks[deck];
  return (
    <div className={`card-reveal deck-${deck}`} role="status" onClick={onClose}>
      <div className="card-face">
        <Icon name={d.icon} size={44} />
        <div className="card-deck">{d.name}</div>
        <p>{d.cards[index].text}</p>
        <div className="card-who">
          <Icon name={player.token} size={20} /> {player.name}
        </div>
      </div>
    </div>
  );
}

/** Plays sounds as things happen on screen. */
function useGameSounds(g: GameState, me: string[], revealed: number) {
  const last = useRef(revealed);
  const lastTurn = useRef(g.turn);
  useEffect(() => {
    const fresh = g.log.filter((l) => l.id > last.current && l.id <= revealed);
    last.current = Math.max(last.current, revealed);
    const sounds = new Set<Parameters<typeof play>[0]>();
    for (const l of fresh) {
      const e = l.event;
      if (!e) continue;
      if (e.kind === 'roll') {
        sounds.add('dice');
        if (e.dice[0] === e.dice[1] && me.includes(e.player)) setTimeout(() => play('doubles'), UI.diceRollMs + 220);
      }
      if (e.kind === 'buy') sounds.add('buy');
      if (e.kind === 'card') sounds.add('card');
      if (e.kind === 'tub') sounds.add('splash');
      if (e.kind === 'build') sounds.add(g.props[e.space]?.houses === 5 ? 'castle' : 'build');
      if (e.kind === 'pot') sounds.add(e.amount > 0 ? 'jackpot' : 'coin');
      if (e.kind === 'trade') sounds.add('coin');
      if (e.kind === 'gameover') {
        sounds.add('win');
        setTimeout(() => play('meow'), 1100);
      }
      if (e.kind === 'cash' && me.includes(e.player)) sounds.add(e.delta > 0 ? 'coin' : e.delta <= -300 ? 'ouch' : 'pay');
    }
    if (g.turn !== lastTurn.current && revealed >= g.logSeq) {
      lastTurn.current = g.turn;
      if (me.includes(g.players[g.turn].id) && g.players[g.turn].kind === 'human') sounds.add('turn');
    }
    let delay = 0;
    for (const s of sounds) {
      setTimeout(() => play(s), delay);
      delay += 120;
    }
  }, [revealed, g.logSeq, g.turn, g.log, g.players, g.props, me]);
}

const CONFETTI_COLORS = ['#f28c38', '#f5b942', '#4fa46b', '#4a9fd8', '#e0607e', '#9b7fd1'];

/** Paper confetti raining down over the winner. Skipped under reduced motion. */
function Confetti() {
  const [on] = useState(() => !reducedMotion());
  if (!on) return null;
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 48 }, (_, k) => {
        const style = {
          left: `${(k * 61) % 100}%`,
          background: CONFETTI_COLORS[k % CONFETTI_COLORS.length],
          animationDelay: `${((k * 137) % 1600) / 1000}s`,
          animationDuration: `${2.6 + ((k * 29) % 14) / 10}s`,
          '--drift': `${((k * 43) % 120) - 60}px`,
          '--spin': `${((k * 71) % 3) + 2}turn`,
          width: k % 3 ? 8 : 6,
          height: k % 3 ? 14 : 6,
          borderRadius: k % 3 ? 2 : 6,
        } as CSSProperties;
        return <span key={k} style={style} />;
      })}
    </div>
  );
}

/** Soft specks of light drifting up over the board, always there, never in the way. */
function Motes() {
  return (
    <div className="motes" aria-hidden="true">
      {Array.from({ length: 14 }, (_, k) => {
        const style = {
          left: `${(k * 53 + 7) % 100}%`,
          animationDelay: `${-((k * 1.7) % 12)}s`,
          animationDuration: `${9 + ((k * 7) % 6)}s`,
          '--sway': `${((k * 31) % 9) - 4}cqw`,
          width: `${0.6 + (k % 3) * 0.35}cqw`,
        } as CSSProperties;
        return <span key={k} style={style} />;
      })}
    </div>
  );
}

const aiBadgeFor = (p: Player): string => TEXT.misc.aiBadge(profileOf(p).elo);
