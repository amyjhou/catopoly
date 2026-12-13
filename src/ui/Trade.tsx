import { useState } from 'react';
import { GROUPS, TEXT, UI, money } from '../config';
import { activePlayers, getPlayer, groupHasBuildings, priceOf, propsOf, spaceAt, validateTrade } from '../engine/game';
import type { GameState, Trade } from '../engine/types';
import { session } from '../net/session';
import { Button, Icon, Sheet } from './common';
import { Deed } from './Deed';

function PropChips({ g, ids, selected, toggle }: { g: GameState; ids: number[]; selected: number[]; toggle?: (i: number) => void }) {
  return (
    <div className="prop-chips">
      {ids.map((i) => {
        const d = spaceAt(g, i);
        const locked = groupHasBuildings(g, i);
        return (
          <button key={i} disabled={!toggle || locked} className={`prop-chip ${selected.includes(i) ? 'on' : ''}`} onClick={() => toggle?.(i)} title={locked ? TEXT.trade.noBuildings : undefined}>
            <span className="swatch" style={{ background: d.kind === 'cat' ? GROUPS[d.group].color : 'var(--cream-2)' }} />
            {d.name}
            {g.props[i].mortgaged && <span className="muted"> ({TEXT.game.mortgaged})</span>}
          </button>
        );
      })}
    </div>
  );
}

function CashStepper({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.max(0, Math.min(max, Math.round(n)));
  return (
    <div className="stepper">
      <button onClick={() => onChange(clamp(value - 50))}>−50</button>
      <button onClick={() => onChange(clamp(value - 10))}>−10</button>
      <input type="number" inputMode="numeric" min={0} max={max} value={value} onChange={(e) => onChange(clamp(+e.target.value || 0))} />
      <button onClick={() => onChange(clamp(value + 10))}>+10</button>
      <button onClick={() => onChange(clamp(value + 50))}>+50</button>
    </div>
  );
}

export function TradeBuilder({ g, viewer, onClose }: { g: GameState; viewer: string; onClose: () => void }) {
  const others = activePlayers(g).filter((p) => p.id !== viewer);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [giveProps, setGive] = useState<number[]>([]);
  const [getProps, setGet] = useState<number[]>([]);
  const [giveCash, setGiveCash] = useState(0);
  const [getCash, setGetCash] = useState(0);
  const [giveCards, setGiveCards] = useState(0);
  const [getCards, setGetCards] = useState(0);
  const me = getPlayer(g, viewer)!;
  const them = getPlayer(g, to);
  const toggle = (list: number[], set: (l: number[]) => void) => (i: number) => set(list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);

  if (!them) {
    return (
      <Sheet title={TEXT.trade.title} onClose={onClose}>
        <p>{TEXT.misc.noTrades}</p>
      </Sheet>
    );
  }
  const trade: Trade = { id: 0, from: viewer, to, giveProps, getProps, giveCash, getCash, giveCards, getCards };
  const err = validateTrade(g, trade);

  return (
    <Sheet title={TEXT.trade.title} onClose={onClose} wide>
      {others.length > 1 && (
        <div className="option">
          <div className="option-label">{TEXT.trade.with}</div>
          <div className="chips">
            {others.map((p) => (
              <button
                key={p.id}
                className={`chip ${p.id === to ? 'on' : ''}`}
                onClick={() => {
                  setTo(p.id);
                  setGet([]);
                  setGetCash(0);
                  setGetCards(0);
                }}
              >
                <Icon name={p.token} size={18} /> {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="trade-cols">
        <div className="trade-col">
          <h3>{TEXT.trade.youGive}</h3>
          <PropChips g={g} ids={propsOf(g, viewer)} selected={giveProps} toggle={toggle(giveProps, setGive)} />
          <div className="option-label">{TEXT.trade.cash}</div>
          <CashStepper value={giveCash} max={me.cash} onChange={setGiveCash} />
          {me.skipCards > 0 && (
            <label className="check">
              <input type="checkbox" checked={giveCards > 0} onChange={(e) => setGiveCards(e.target.checked ? 1 : 0)} /> {TEXT.trade.skipCard}
            </label>
          )}
        </div>
        <div className="trade-col">
          <h3>
            {TEXT.trade.youGet} <Icon name={them.token} size={20} />
          </h3>
          <PropChips g={g} ids={propsOf(g, to)} selected={getProps} toggle={toggle(getProps, setGet)} />
          <div className="option-label">{TEXT.trade.cash}</div>
          <CashStepper value={getCash} max={them.cash} onChange={setGetCash} />
          {them.skipCards > 0 && (
            <label className="check">
              <input type="checkbox" checked={getCards > 0} onChange={(e) => setGetCards(e.target.checked ? 1 : 0)} /> {TEXT.trade.skipCard}
            </label>
          )}
        </div>
      </div>
      {err && <p className="muted small">{err}</p>}
      <div className="row">
        <Button
          disabled={!!err}
          onClick={() => {
            session.act(viewer, { type: 'proposeTrade', trade: { to, giveProps, getProps, giveCash, getCash, giveCards, getCards } });
            onClose();
          }}
        >
          {TEXT.trade.send}
        </Button>
        <Button kind="ghost" onClick={onClose}>
          {TEXT.trade.cancel}
        </Button>
      </div>
    </Sheet>
  );
}

export function IncomingTrade({ g, viewer, passDevice = false }: { g: GameState; viewer: string; passDevice?: boolean }) {
  const t = g.trade!;
  const from = getPlayer(g, t.from)!;
  const to = getPlayer(g, viewer)!;
  return (
    <Sheet title={TEXT.trade.incoming(from.name)} wide>
      {passDevice && <p className="banner-inline">{TEXT.trade.passTo(to.name, from.name)}</p>}
      <div className="trade-cols">
        <div className="trade-col">
          <h3>{TEXT.trade.youGet}</h3>
          <PropChips g={g} ids={t.giveProps} selected={t.giveProps} />
          {t.giveCash > 0 && <p>{money(t.giveCash)}</p>}
          {t.giveCards > 0 && <p>{TEXT.trade.skipCard}</p>}
        </div>
        <div className="trade-col">
          <h3>{TEXT.trade.youGive}</h3>
          <PropChips g={g} ids={t.getProps} selected={t.getProps} />
          {t.getCash > 0 && <p>{money(t.getCash)}</p>}
          {t.getCards > 0 && <p>{TEXT.trade.skipCard}</p>}
        </div>
      </div>
      <div className="row">
        <Button onClick={() => session.act(viewer, { type: 'respondTrade', accept: true })}>{TEXT.trade.accept}</Button>
        <Button kind="secondary" onClick={() => session.act(viewer, { type: 'respondTrade', accept: false })}>
          {TEXT.trade.decline}
        </Button>
      </div>
    </Sheet>
  );
}

export function AuctionSheet({ g, viewer, passDevice }: { g: GameState; viewer: string; passDevice: boolean }) {
  const a = g.auction!;
  const me = getPlayer(g, viewer)!;
  const [bid, setBid] = useState(Math.min(me.cash, Math.round(priceOf(g, a.space) / 2 / 10) * 10));
  const clamp = (n: number) => Math.max(0, Math.min(me.cash, Math.round(n)));
  return (
    <Sheet title={TEXT.auction.title(spaceAt(g, a.space).name)} wide>
      {passDevice && <p className="banner-inline">{TEXT.auction.whoseBid(me.name)}</p>}
      <Deed game={g} space={a.space} viewer={null} compact />
      <p className="muted small">{TEXT.auction.hint}</p>
      <div className="option-label">
        {TEXT.auction.yourBid} · {TEXT.game.cash} {money(me.cash)}
      </div>
      <div className="bid-row">
        <input type="number" inputMode="numeric" className="text-input" value={bid} min={0} max={me.cash} onChange={(e) => setBid(clamp(+e.target.value || 0))} />
        <div className="chips">
          {UI.bidSteps.map((s) => (
            <button key={s} className="chip" onClick={() => setBid(clamp(bid + s))}>
              +{s}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <Button disabled={bid <= 0} onClick={() => session.act(viewer, { type: 'bid', amount: bid })}>
          {TEXT.auction.bid(bid)}
        </Button>
        <Button kind="secondary" onClick={() => session.act(viewer, { type: 'bid', amount: 0 })}>
          {TEXT.auction.pass}
        </Button>
      </div>
    </Sheet>
  );
}
