import { useState } from 'react';
import { leanings, type GameState } from '../../engine/index.ts';
import { newLeanings, seeLeanings } from '../attention-view.ts';
import { characterChips, characterLine } from '../character-view.ts';
import { useMarkSeen, useSeen, useSeenOnScreen } from '../hooks.ts';
import { Chips } from './Glyph.tsx';

/**
 * What kind of Depot it is (§9.14, 3.22.0), under the yard: what the road says of it, and what each thing it's known
 * for does, the good and the bad. Nothing until it's known for something.
 */
export function CharacterCard({ state }: { state: GameState }) {
  const line = characterLine(state);
  const ends = characterChips(state);
  // Something it's newly known for is stamped down, once (3.22.0).
  const seen = useSeen(state);
  const [fresh] = useState(() => newLeanings(state, seen));
  useMarkSeen(state, seeLeanings, [leanings(state).join()]);
  // It's under the yard, often below the fold: the stamp waits until the card is scrolled to.
  const [box, shown] = useSeenOnScreen<HTMLElement>();
  return (
    <section ref={box} className={`panel character-card${shown ? ' is-shown' : ''}`} data-tour="character" aria-label="What the road says">
      {line ? (
        <>
          <p className="character-line">{line}</p>
          {ends.map((e) => (
            <div key={e.leaning} className={`character-end is-${e.leaning}${fresh.includes(e.leaning) ? ' is-new' : ''}`}>
              <h4 className="character-name">{e.name}</h4>
              <Chips chips={e.chips} />
            </div>
          ))}
        </>
      ) : (
        <p className="character-line is-quiet">The road hasn’t made up its mind about the Depot yet.</p>
      )}
    </section>
  );
}
