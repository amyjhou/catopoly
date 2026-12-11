import { GROUPS, KIBBLE, TEXT, money } from '../config';
import {
  boardOf,
  buildCost,
  canBuild,
  canMortgage,
  canSell,
  canUnmortgage,
  getPlayer,
  ownsGroup,
  isOwnable,
  mortgageValue,
  own,
  groupSpaces,
  sellRefund,
  softPawsFee,
  spaceAt,
  unmortgageCost,
} from '../engine/game';
import type { GameState } from '../engine/types';
import { session } from '../net/session';
import { Button, Icon } from './common';

/** The deed card for one space, with build / mortgage buttons for its owner. */
export function Deed({ game, space, viewer, compact }: { game: GameState; space: number; viewer: string | null; compact?: boolean }) {
  const board = boardOf(game);
  const d = spaceAt(game, space);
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
            {/* Near the top, so the buttons show without scrolling on small phones. */}
            {viewer && owner?.id === viewer && !compact && <OwnerActions game={game} space={space} viewer={viewer} />}
          </>
        )}
        {d.kind === 'cat' && !compact && game.settings.softPaws && (
          <>
            <p className="muted small">{TEXT.deed.softPaws}</p>
            <SoftPawsTable rent={d.rent} houses={o.houses} owned={o.owner ? groupSpaces(game, d.group).filter((i) => own(game, i).owner === o.owner).length : 0} total={groupSpaces(game, d.group).length} />
          </>
        )}
        {d.kind === 'cat' && !compact && !game.settings.softPaws && (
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
            {board.napRent.map((r, k) => (
              <li key={k}>{TEXT.deed.napRent(k + 1, r)}</li>
            ))}
          </ul>
        )}
        {d.kind === 'toy' && !compact && (
          <ul className="plain">
            {board.toyMultiplier.map((m, k) => (
              <li key={k}>{TEXT.deed.toyRent(k + 1, m)}</li>
            ))}
          </ul>
        )}
        {d.kind === 'cat' && !compact && <div className="muted small">{TEXT.deed.bedCost(GROUPS[d.group].buildCost)}</div>}
        {isOwnable(d) && !compact && <div className="muted small">{TEXT.deed.mortgageValue(mortgageValue(game, space))}</div>}
        {isOwnable(d) && !compact && game.settings.dividends && <div className="muted small">{TEXT.deed.kibble(KIBBLE.perCat, KIBBLE.perBed)}</div>}
        {d.kind === 'tax' && <p>{TEXT.deed.tax(d.amount)}</p>}
        {d.kind === 'start' && <p>{TEXT.deed.start(board.passStartBonus)}</p>}
        {d.kind === 'tunnel' && <p>{TEXT.deed.tunnel}</p>}
        {d.kind === 'party' && <p>{TEXT.deed.party(d.amount)}</p>}
        {d.kind === 'treats' && <p>{TEXT.deed.treats(d.perPip)}</p>}
        {d.kind === 'dinner' && <p>{TEXT.deed.dinner(d.perCat)}</p>}
        {d.kind === 'yarn' && <p>{TEXT.deed.yarn}</p>}
        {d.kind === 'tub' && <p>{TEXT.deed.tub}</p>}
        {d.kind === 'gotoTub' && <p>{TEXT.deed.gotoTub}</p>}
        {d.kind === 'pot' && (
          <p>
            {TEXT.deed.pot} <strong>{money(game.pot)}</strong>
          </p>
        )}
        {(d.kind === 'lucky' || d.kind === 'oops') && <p>{TEXT.deed.card(board.decks[d.kind].name)}</p>}
        {'fact' in d && !compact && (
          <div className="fact">
            <Icon name="light_bulb" size={18} /> <span>{d.fact}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function SoftPawsTable({ rent, houses, owned, total }: { rent: readonly number[]; houses: number; owned: number; total: number }) {
  return (
    <table className="rent-table">
      <tbody>
        {Array.from({ length: total }, (_, k) => k + 1).map((n) => (
          <tr key={`own${n}`} className={houses === 0 && owned === n ? 'on' : ''}>
            <td>{TEXT.deed.softPawsRow(n, total)}</td>
            <td>{money(softPawsFee(rent, 0, n / total))}</td>
          </tr>
        ))}
        {[1, 2, 3, 4].map((n) => (
          <tr key={n} className={houses === n ? 'on' : ''}>
            <td>{TEXT.deed.beds(n)}</td>
            <td>{money(softPawsFee(rent, n, 1))}</td>
          </tr>
        ))}
        <tr className={houses === 5 ? 'on' : ''}>
          <td>{TEXT.deed.castle}</td>
          <td>{money(softPawsFee(rent, 5, 1))}</td>
        </tr>
      </tbody>
    </table>
  );
}

function OwnerActions({ game, space, viewer }: { game: GameState; space: number; viewer: string }) {
  const d = spaceAt(game, space);
  const o = own(game, space);
  const act = (a: Parameters<typeof session.act>[1]) => session.act(viewer, a);
  return (
    <div className="owner-actions">
      {d.kind === 'cat' && (
        <>
          <Button kind="secondary" disabled={!canBuild(game, viewer, space)} onClick={() => act({ type: 'build', space })}>
            {TEXT.deed.build(buildCost(game, space))}
          </Button>
          <Button kind="secondary" disabled={!canSell(game, viewer, space)} onClick={() => act({ type: 'sell', space })}>
            {TEXT.deed.sell(sellRefund(game, space))}
          </Button>
        </>
      )}
      {o.mortgaged ? (
        <Button kind="secondary" disabled={!canUnmortgage(game, viewer, space)} onClick={() => act({ type: 'unmortgage', space })}>
          {TEXT.deed.unmortgage(unmortgageCost(game, space))}
        </Button>
      ) : (
        <Button kind="ghost" disabled={!canMortgage(game, viewer, space)} onClick={() => act({ type: 'mortgage', space })}>
          {TEXT.deed.mortgage(mortgageValue(game, space))}
        </Button>
      )}
      {whyNot(game, viewer, space).map((why) => (
        <p key={why} className="why">
          {why}
        </p>
      ))}
    </div>
  );
}

const plainName = (game: GameState, i: number) => spaceAt(game, i).name.replace(/\u00ad/g, '');

/** Why each greyed-out button on a cat's card can't be pressed right now. */
function whyNot(game: GameState, viewer: string, space: number): string[] {
  const d = spaceAt(game, space);
  const o = own(game, space);
  const cash = getPlayer(game, viewer)?.cash ?? 0;
  const out: string[] = [];
  if (d.kind === 'cat') {
    const group = groupSpaces(game, d.group);
    const beds = group.map((i) => own(game, i).houses);
    if (o.houses < 5 && !canBuild(game, viewer, space)) {
      const min = Math.min(...beds);
      if (!ownsGroup(game, viewer, d.group)) out.push(TEXT.deed.whyFullSet);
      else if (group.some((i) => own(game, i).mortgaged)) out.push(TEXT.deed.whyMortgaged);
      else if (o.houses > min) out.push(TEXT.deed.whyEven(plainName(game, group[beds.indexOf(min)])));
      else if (cash < buildCost(game, space)) out.push(TEXT.deed.whyBedCash(buildCost(game, space) - cash));
    }
    if (o.houses > 0 && !canSell(game, viewer, space)) out.push(TEXT.deed.whySellEven(plainName(game, group[beds.indexOf(Math.max(...beds))])));
  }
  if (o.mortgaged && !canUnmortgage(game, viewer, space)) out.push(TEXT.deed.whyUnmortgageCash(unmortgageCost(game, space) - cash));
  if (!o.mortgaged && !canMortgage(game, viewer, space)) out.push(TEXT.deed.whyMortgageBeds);
  return out;
}
