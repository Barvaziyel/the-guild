import { useState } from 'react';
import { answerRadio, type GameState } from '../../engine/index.ts';
import { navigate, useAction, useKeepInView } from '../hooks.ts';
import { answeredLine, radioCard, radioCards, type RadioCardView } from '../radio-view.ts';
import { Meter } from './Bars.tsx';
import { Chips } from './Glyph.tsx';
import { Portrait } from './Portrait.tsx';

/**
 * Crews on the radio (§7.12): every one waiting now, or just the one on this
 * run. Once answered a call stops waiting, so what was said is kept here, not
 * in the card.
 */
export function RadioCalls({ state, now, runId }: { state: GameState; now: number; runId?: string }) {
  const [said, setSaid] = useState<{ runId: string; text: string }[]>([]);
  const run = runId === undefined ? undefined : state.runs.find((r) => r.id === runId);
  const live = runId === undefined ? radioCards(state, now) : run ? [radioCard(state, run, now)].filter((c): c is RadioCardView => c !== undefined) : [];
  const showRun = runId === undefined;
  // Answered, the call turns into a line of what was said: keep it in view.
  const ref = useKeepInView<HTMLDivElement>(said.length);
  if (said.length === 0 && live.length === 0) return null;
  return (
    <div ref={ref} className="radio-calls">
      {said.map((s) => (
        <section key={s.runId} className="panel radio-call is-done" role="status">
          <p className="radio-said">{s.text}</p>
          <div className="radio-done-actions">
            {showRun && state.runs.some((r) => r.id === s.runId) && (
              <button type="button" className="btn" onClick={() => navigate({ screen: 'run', id: s.runId })}>
                Follow the run
              </button>
            )}
            <button type="button" className="btn btn-quiet" onClick={() => setSaid((list) => list.filter((x) => x !== s))}>
              Done
            </button>
          </div>
        </section>
      ))}
      {live.map((card) => (
        <RadioCard key={card.runId} card={card} showRun={showRun} onAnswered={(label) => setSaid((list) => [...list, { runId: card.runId, text: answeredLine(card.callerName, label) }])} />
      ))}
    </div>
  );
}

/** One crew on the radio: what they found, what they ask, and the orders. Answered, the run goes on from now. */
function RadioCard({ card, showRun, onAnswered }: { card: RadioCardView; showRun: boolean; onAnswered: (label: string) => void }) {
  const { act, error } = useAction();
  const answer = (id: string, label: string): void => {
    if (act((s) => answerRadio(s, card.runId, id, Date.now()))) onAnswered(label);
  };

  return (
    <section data-tour="radio" className="panel radio-call" aria-labelledby={`radio-${card.runId}`}>
      <p className="dilemma-kicker">On the radio from {card.place}</p>
      <h3 id={`radio-${card.runId}`} className="dilemma-title">
        {card.title}
      </h3>
      <div className="radio-caller">
        {card.caller && <Portrait survivor={card.caller} size={56} decorative />}
        <p className="radio-intro">{card.intro}</p>
      </div>
      {card.deeper && (
        <div className="press-on">
          <Chips chips={card.deeper.chips} />
          {card.deeper.haul.length > 0 && <Chips chips={card.deeper.haul} className="press-on-haul" />}
          <ul className="press-on-crew">
            {card.deeper.crew.map((m) => (
              <li key={m.id}>
                <Meter label={m.name} value={m.down ? 0 : m.hp} max={m.maxHp} reading={m.down ? 'down' : `${m.hp}/${m.maxHp}`} kind="hp" />
              </li>
            ))}
          </ul>
        </div>
      )}
      <blockquote className="radio-ask">
        <p>&ldquo;{card.ask}&rdquo;</p>
        <footer>{card.callerName}</footer>
      </blockquote>
      <div className="dilemma-choices">
        {card.orders.map((o) => (
          <button key={o.id} type="button" className="btn dilemma-choice" onClick={() => answer(o.id, o.label)}>
            {o.label}
          </button>
        ))}
      </div>
      <Chips chips={card.waitChips} className="radio-wait" />
      {showRun && (
        <button type="button" className="link" onClick={() => navigate({ screen: 'run', id: card.runId })}>
          See the run so far
        </button>
      )}
      {error && <p className="field-error">{error}</p>}
    </section>
  );
}
