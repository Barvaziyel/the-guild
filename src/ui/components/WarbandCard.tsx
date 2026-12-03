/**
 * A warband on the road (§9.17, 3.25.0), on the top of the Depot's yard: where it's camped, what it's after, its road
 * there marching along, when it gets there, and the three ways to meet it.
 */
import { pullOut, type GameState } from '../../engine/index.ts';
import { navigate, useAction } from '../hooks.ts';
import { warbandCard } from '../warband-view.ts';
import { Chips, Glyph } from './Glyph.tsx';

export function WarbandCard({ state, now }: { state: GameState; now: number }) {
  const { act, error } = useAction();
  const card = warbandCard(state, now);
  if (!card) return null;
  return (
    <section className="panel fight-call warband-card" aria-labelledby="warband-title" data-tour="warband">
      <p className="dilemma-kicker">On the road</p>
      <h2 id="warband-title" className="dilemma-title warband-title">
        <Glyph name="war" className="warband-glyph" />A warband
      </h2>
      <p className="fight-sub">
        Camped at {card.at}, heading for {card.target}.
      </p>
      <ol className="warband-road" aria-label="Its road">
        {card.road.map((step, i) => (
          <li key={step.name} className={`${step.here ? 'is-here' : ''}${step.passed ? ' is-passed' : ''}${i === card.road.length - 1 ? ' is-target' : ''}`}>
            <span className="warband-dot" aria-hidden="true" />
            <span className="warband-step">{step.name}</span>
          </li>
        ))}
      </ol>
      <p>{card.arrives}</p>
      <Chips chips={card.chips} />
      {card.pulledOut && <p className="fight-sub">Everyone has come home from the outpost.</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => navigate({ screen: 'plan', locationId: card.atId })}>
          Meet it at {card.at}
        </button>
        {card.pullOut && (
          <button type="button" className="btn" onClick={() => act((s) => pullOut(s, s.depot.lastDay))}>
            Pull out
          </button>
        )}
      </div>
      {error && <p className="field-error">{error}</p>}
    </section>
  );
}
