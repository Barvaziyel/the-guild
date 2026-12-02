/**
 * Something at a place for a while (§9.16, 3.24.0): what it is, when it goes, what it means as tags, and at a
 * traders' camp the goods, each with its picture and price; in the planner, tap one to buy it.
 */
import { itemIconSvg } from '../../scene/icons.ts';
import type { HappeningCardView } from '../happenings-view.ts';
import { Chips, Glyph } from './Glyph.tsx';

export function HappeningCard({ card, onBuy }: { card: HappeningCardView; onBuy?: (index: number) => void }) {
  return (
    <div className={`happening-card is-${card.kind}${card.going ? ' is-going' : ''}`} data-tour="happening">
      <p className="happening-head">
        <Glyph name={card.glyph} className="happening-glyph" />
        <span className="happening-name">{card.name}</span>
      </p>
      {card.when && <p className="happening-when">{card.when}</p>}
      <Chips chips={card.chips} />
      {card.offers && card.offers.length > 0 && (
        <ul className="camp-offers">
          {card.offers.map((o) => {
            const off = o.sold || (o.short && !o.picked);
            const body = (
              <>
                <span className="camp-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: itemIconSvg(o.item, o.quality) }} />
                <span className="camp-body">
                  <span className="camp-name">
                    Prime {o.name.toLowerCase()}
                    {o.sold && <span className="camp-sold"> · a crew has gone for it</span>}
                  </span>
                  <Chips chips={o.price} />
                </span>
              </>
            );
            return (
              <li key={o.index}>
                {onBuy ? (
                  <button type="button" className={`camp-offer${o.picked ? ' is-picked' : ''}`} aria-pressed={o.picked} disabled={off} onClick={() => onBuy(o.index)}>
                    {body}
                  </button>
                ) : (
                  <div className={`camp-offer${off ? ' is-off' : ''}`}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {card.offers && card.offers.length === 0 && <p className="happening-when">Sold out.</p>}
    </div>
  );
}
