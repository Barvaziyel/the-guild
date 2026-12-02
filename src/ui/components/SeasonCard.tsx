import { useState } from 'react';
import type { GameState } from '../../engine/index.ts';
import { newSeason, seeSeason } from '../attention-view.ts';
import { useMarkSeen, useSeen, useSeenOnScreen } from '../hooks.ts';
import { SEASON_GLYPHS, seasonCard } from '../season-view.ts';
import { Chips, Glyph } from './Glyph.tsx';

/**
 * The season (§9.15, 3.23.0), under the yard: its name, when the next one comes, and what it does, the good and the
 * bad, as tags. A season that has turned since the last look is stamped down when the card comes into sight.
 */
export function SeasonCard({ state, now }: { state: GameState; now: number }) {
  const v = seasonCard(state, now);
  const seen = useSeen(state);
  const [fresh] = useState(() => newSeason(state, seen));
  useMarkSeen(state, seeSeason, [v.season]);
  const [box, shown] = useSeenOnScreen<HTMLElement>();
  return (
    <section ref={box} className={`panel season-card is-${v.season}${fresh ? ' is-new' : ''}${shown ? ' is-shown' : ''}`} data-tour="season" aria-label={`${v.name}. ${v.next}`}>
      <div className="season-falling" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `-${(i * 1.7) % 6}s`, animationDuration: `${5 + (i % 4)}s` }} />
        ))}
      </div>
      <div className="season-head">
        <Glyph name={SEASON_GLYPHS[v.season]} className="season-glyph" />
        <h3 className="season-name">{v.name}</h3>
      </div>
      <p className="season-next">{v.next}</p>
      <Chips chips={v.chips} />
    </section>
  );
}
