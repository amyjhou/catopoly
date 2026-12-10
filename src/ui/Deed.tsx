import { BOARD, DECKS, GROUPS, RULES, TEXT, money } from '../config';
import {
  buildCost,
  canBuild,
  canMortgage,
  canSell,
  canUnmortgage,
  getPlayer,
  isOwnable,
  mortgageValue,
  own,
  sellRefund,
  unmortgageCost,
} from '../engine/game';
import type { GameState } from '../engine/types';
import { session } from '../net/session';
import { Button, Icon } from './common';

/** The deed card for one space, with build / mortgage buttons for its owner. */
export function Deed({ game, space, viewer, compact }: { game: GameState; space: number; viewer: string | null; compact?: boolean }) {
  const d = BOARD[space];
  const o = own(game, space);
  const owner = o.owner ? getPlayer(game, o.owner) : undefined;
  const header = d.kind === 'cat' ? GROUPS[d.group].color : 'var(--cream-2)';

  return (
    <div className={`deed ${compact ? 'compact' : ''}`}>
      <div className="deed-head" style={{ background: header }}>
        {'icon' in d && <Icon name={d.icon} size={36} />}
        <div>
          {d.kind === 'cat' && <div className="deed-group">{GROUPS[d.group].name}</div>}
          <div className="deed-name">{d.name}</div>
        </div>
      </div>
      <div className="deed-body">
        {isOwnable(d) && (
          <>
            <div className="deed-owner">
              {owner ? (
                <>
                  <Icon name={owner.token} size={20} /> {TEXT.game.owner(owner.name)} {o.mortgaged && <span className="tag">{TEXT.game.mortgaged}</span>}
                </>
              ) : (
                TEXT.game.unowned
              )}
            </div>
            <div className="deed-row">
              <span>{TEXT.deed.price}</span>
              <strong>{money(d.price)}</strong>
            </div>
          </>
        )}
        {d.kind === 'cat' && !compact && (
          <table className="rent-table">
            <tbody>
              <tr className={o.houses === 0 ? 'on' : ''}>
                <td>{TEXT.deed.rent}</td>
                <td>{money(d.rent[0])}</td>
              </tr>
              <tr>
                <td>{TEXT.deed.rentFullSet}</td>
                <td>{money(d.rent[0] * 2)}</td>
              </tr>
              {[1, 2, 3, 4].map((n) => (
                <tr key={n} className={o.houses === n ? 'on' : ''}>
                  <td>{TEXT.deed.beds(n)}</td>
                  <td>{money(d.rent[n])}</td>
                </tr>
              ))}
              <tr className={o.houses === 5 ? 'on' : ''}>
                <td>{TEXT.deed.castle}</td>
                <td>{money(d.rent[5])}</td>
              </tr>
            </tbody>
          </table>
        )}
        {d.kind === 'cat' && compact && (
          <div className="deed-row">
            <span>{TEXT.deed.rent}</span>
            <strong>{money(d.rent[0])}</strong>
          </div>
        )}
        {d.kind === 'nap' && !compact && (
          <ul className="plain">
            {RULES.napRent.map((r, k) => (
              <li key={k}>{TEXT.deed.napRent(k + 1, r)}</li>
            ))}
          </ul>
        )}
        {d.kind === 'toy' && !compact && (
          <ul className="plain">
            <li>{TEXT.deed.toyRent1}</li>
            <li>{TEXT.deed.toyRent2}</li>
          </ul>
        )}
        {d.kind === 'cat' && !compact && <div className="muted small">{TEXT.deed.bedCost(GROUPS[d.group].buildCost)}</div>}
        {isOwnable(d) && !compact && <div className="muted small">{TEXT.deed.mortgageValue(mortgageValue(space))}</div>}
        {d.kind === 'tax' && <p>{TEXT.deed.tax(d.amount)}</p>}
        {d.kind === 'start' && <p>{TEXT.deed.start(RULES.passStartBonus)}</p>}
        {d.kind === 'tub' && <p>{TEXT.deed.tub}</p>}
        {d.kind === 'gotoTub' && <p>{TEXT.deed.gotoTub}</p>}
        {d.kind === 'pot' && (
          <p>
            {TEXT.deed.pot} <strong>{money(game.pot)}</strong>
          </p>
        )}
        {(d.kind === 'lucky' || d.kind === 'oops') && <p>{TEXT.deed.card(DECKS[d.kind].name)}</p>}
        {'fact' in d && !compact && (
          <div className="fact">
            <Icon name="light_bulb" size={18} /> <span>{d.fact}</span>
          </div>
        )}
        {viewer && owner?.id === viewer && !compact && <OwnerActions game={game} space={space} viewer={viewer} />}
      </div>
    </div>
  );
}

function OwnerActions({ game, space, viewer }: { game: GameState; space: number; viewer: string }) {
  const d = BOARD[space];
  const o = own(game, space);
  const act = (a: Parameters<typeof session.act>[1]) => session.act(viewer, a);
  return (
    <div className="owner-actions">
      {d.kind === 'cat' && (
        <>
          <Button kind="secondary" disabled={!canBuild(game, viewer, space)} onClick={() => act({ type: 'build', space })}>
            {TEXT.deed.build(buildCost(space))}
          </Button>
          <Button kind="secondary" disabled={!canSell(game, viewer, space)} onClick={() => act({ type: 'sell', space })}>
            {TEXT.deed.sell(sellRefund(space))}
          </Button>
        </>
      )}
      {o.mortgaged ? (
        <Button kind="secondary" disabled={!canUnmortgage(game, viewer, space)} onClick={() => act({ type: 'unmortgage', space })}>
          {TEXT.deed.unmortgage(unmortgageCost(space))}
        </Button>
      ) : (
        <Button kind="ghost" disabled={!canMortgage(game, viewer, space)} onClick={() => act({ type: 'mortgage', space })}>
          {TEXT.deed.mortgage(mortgageValue(space))}
        </Button>
      )}
      {d.kind === 'cat' && !canBuild(game, viewer, space) && o.houses < 5 && <p className="muted small">{TEXT.deed.whyCantBuild}</p>}
    </div>
  );
}
