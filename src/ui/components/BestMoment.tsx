import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, RunReport } from '../../engine/index.ts';
import { beatIconSvg, trailSvg } from '../../scene/index.ts';
import { useServices } from '../hooks.ts';
import { READ_MS, STAMP_AFTER_MS, clipLength, momentPlace, momentView } from '../moment-view.ts';
import { findAnySurvivor } from '../view.ts';
import { BattleStage } from './BattleStage.tsx';
import { Portrait } from './Portrait.tsx';

/**
 * The run's biggest moment, the first thing a report shows (§7.17, 3.21.0): the blows up to it on the battle stage (or
 * the crew there with the beat's stamp), then its word stamped down over it, with whose it was and what it wrote in
 * their Chronicle. Skippable at any point; `onDone` goes on to the report.
 */
export function BestMoment({ state, report, onDone }: { state: GameState; report: RunReport; onDone: () => void }) {
  // Worked out once as it opens: the game going on underneath doesn't change what happened.
  const [opened] = useState(() => Date.now());
  const view = useMemo(() => momentView(state, report), [report.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const { sound } = useServices();
  const [stamped, setStamped] = useState(false);
  const [readable, setReadable] = useState(false);
  const length = report.best ? clipLength(report.best) : 0;

  useEffect(() => {
    const a = window.setTimeout(() => setStamped(true), length + STAMP_AFTER_MS);
    const b = window.setTimeout(() => setReadable(true), length + STAMP_AFTER_MS + READ_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [length]);

  const heard = useRef(false);
  useEffect(() => {
    if (!stamped || !view || heard.current) return;
    heard.current = true;
    for (const cue of view.cues) sound.play(cue);
  }, [stamped, view, sound]);

  const trail = useMemo(() => (view?.trail ? trailSvg(view.trail, opened) : ''), [view, opened]);
  if (!view) return null;
  const who = view.who ? findAnySurvivor(state, view.who.id) : undefined;

  return (
    <section className="moment" aria-label={`${momentPlace(report)}: ${view.word}`}>
      <p className="moment-place">{momentPlace(report)}</p>
      <div className="moment-stage">
        {view.clip ? (
          <BattleStage state={state} place={report.plan.locationId} seed={report.id} view={view.clip.after} before={view.clip.before} />
        ) : (
          <div className="trail-svg" dangerouslySetInnerHTML={{ __html: trail }} />
        )}
        {stamped && (
          <div className={`moment-stamp is-${report.best!.kind}`} aria-hidden="true">
            <span className="moment-stamp-icon" dangerouslySetInnerHTML={{ __html: beatIconSvg(view.beat.kind as Parameters<typeof beatIconSvg>[0]) }} />
            <span className="moment-stamp-word">{view.word}</span>
          </div>
        )}
      </div>
      <div className={`moment-line${stamped ? ' is-shown' : ''}`} aria-live="polite">
        {stamped && (
          <>
            {who && <Portrait survivor={who} size={56} />}
            <div>
              {view.who && <p className="moment-who">{view.who.name}</p>}
              <p className="moment-text">{view.text}</p>
            </div>
          </>
        )}
      </div>
      <div className="moment-actions">
        <button type="button" className={readable ? 'btn btn-primary' : 'btn'} onClick={onDone}>
          {readable ? 'See the report' : 'Skip'}
        </button>
      </div>
    </section>
  );
}
