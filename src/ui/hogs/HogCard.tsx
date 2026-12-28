import type { CSSProperties } from 'react';
import { FAMILIES, HOG_CARDS, TEXT, type HogCardId } from '../../config';
import { Icon } from '../common';

const T = TEXT.hogs;
export const cardArt = (id: string) => `${import.meta.env.BASE_URL}cards/${id}.svg`;

export function Bolt() {
  return (
    <svg viewBox="0 0 24 24" className="hc-glyph" aria-hidden="true">
      <path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-6z" fill="currentColor" />
    </svg>
  );
}
function Fist() {
  return <Icon name="paw_prints" className="hc-glyph hc-paw" />;
}
export function PullGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="hc-glyph" aria-hidden="true">
      <path d="M12 3v15M5.5 12.5 12 19l6.5-6.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const vars = (id: HogCardId): CSSProperties => ({ ['--fam' as string]: FAMILIES[HOG_CARDS[id].family].color });

/** The whole card, storybook style. Its size follows the --w of its surroundings. */
export function FullCard({ id, strength }: { id: HogCardId; strength?: number }) {
  const c = HOG_CARDS[id];
  const cat = c.type === 'cat' || c.type === 'boss';
  return (
    <div className={`hc hc-full ${c.type === 'boss' ? 'hc-boss' : ''}`} style={vars(id)}>
      <div className="hc-in">
        <img src={cardArt(id)} alt="" draggable={false} className="hc-art" />
        <div className="hc-page">
          <div className="hc-name">{c.name}</div>
          <div className="hc-type">
            <i />
            {FAMILIES[c.family].name} · {T.types[c.type]}
          </div>
          <div className="hc-text">
            <span>{c.text}</span>
            {c.type === 'boss' && (
              <span className="hc-goal">
                <b>{T.card.goal}:</b> {'goal' in c ? c.goal : ''}
              </span>
            )}
          </div>
          {cat && (
            <div className="hc-stats">
              <span className="hc-stat hc-str">
                <Fist /> {strength ?? c.strength}
              </span>
              <span className="hc-stat hc-pull">
                <PullGlyph /> {c.pull}
              </span>
            </div>
          )}
        </div>
      </div>
      {c.energy > 0 && <Cost n={c.energy} />}
    </div>
  );
}

export function Cost({ n }: { n: number }) {
  return <div className="hc-cost">{n}</div>;
}

/** The small card used in hands and on the table. */
export function MiniCard({ id, strength, cost, showCost = true }: { id: HogCardId; strength?: number; cost?: number; showCost?: boolean }) {
  const c = HOG_CARDS[id];
  const cat = c.type === 'cat' || c.type === 'boss';
  const now = strength ?? c.strength;
  return (
    <div className={`hc hc-mini ${c.type === 'boss' ? 'hc-boss' : ''}`} style={vars(id)}>
      <div className="hc-in">
        <img src={cardArt(id)} alt="" draggable={false} className="hc-art" />
        <div className="hc-label">{c.short}</div>
        {cat ? (
          <div className="hc-stats">
            <span className={`hc-stat hc-str ${now > c.strength ? 'up' : ''}`}>
              <Fist />
              {now}
            </span>
            <span className="hc-stat hc-pull">
              <PullGlyph />
              {c.pull}
            </span>
          </div>
        ) : (
          <div className="hc-kind">{T.types[c.type]}</div>
        )}
      </div>
      {showCost && c.energy > 0 && <Cost n={cost ?? c.energy} />}
    </div>
  );
}

export function CardBack() {
  return (
    <div className="hc hc-back">
      <div className="hc-back-dot">
        <Icon name="paw_prints" />
      </div>
    </div>
  );
}
