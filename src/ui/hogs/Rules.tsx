import { useState } from 'react';
import { FAMILIES, FAMILY_IDS, HOG_CARDS, TEXT, type FamilyId } from '../../config';
import { CARD_IDS } from '../../hogs/engine';
import { Sheet } from '../common';
import { FullCard } from './HogCard';

const T = TEXT.hogs;

export function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title={T.home.rules} onClose={onClose} wide>
      <div className="prose">
        {T.rules.map((r) => (
          <section key={r.h}>
            <h3>{r.h}</h3>
            <p>{r.p}</p>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

/** Every card, one family at a time. */
export function CardGallery({ start = 'zoomies' }: { start?: FamilyId }) {
  const [family, setFamily] = useState<FamilyId>(start);
  return (
    <>
      <div className="chips" role="tablist">
        {FAMILY_IDS.map((f) => (
          <button key={f} role="tab" aria-selected={f === family} className={`chip ${f === family ? 'on' : ''}`} onClick={() => setFamily(f)}>
            <i className="fam-dot" style={{ background: FAMILIES[f].color }} />
            {FAMILIES[f].name}
          </button>
        ))}
      </div>
      <p className="muted">{FAMILIES[family].hint}</p>
      <div className="hog-grid">
        {CARD_IDS.filter((id) => HOG_CARDS[id].family === family).map((id) => (
          <figure key={id}>
            <FullCard id={id} />
            <figcaption className="muted small">{T.card.copies(HOG_CARDS[id].copies)}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
