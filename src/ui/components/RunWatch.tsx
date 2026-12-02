import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, Run } from '../../engine/index.ts';
import { trailSvg } from '../../scene/index.ts';
import { useServices } from '../hooks.ts';
import { FIGHT_LEAD_MS, lastLine, momentCues, momentLine, watching, type Moment } from '../watch-view.ts';
import { BattleStage } from './BattleStage.tsx';

/**
 * A crew out on a run, watched as it happens (§7.17, 3.20.0): on their way across the place, and when something
 * happens to them while the screen is open, it plays out. `opened`: when the screen was opened; nothing from before
 * it plays again.
 */
export function RunWatch({ state, run, now, opened }: { state: GameState; run: Run; now: number; opened: number }) {
  const w = watching(state, run, now, opened);
  const { sound } = useServices();

  // A moment's sound as it comes: the stamp's thump, a fall, a find.
  const heard = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!w.moment || heard.current === w.moment.index) return;
    heard.current = w.moment.index;
    for (const cue of momentCues(w.moment.beat)) sound.play(cue);
  }, [w.moment, sound]);

  // Their steps on the ground while they walk.
  const walking = w.trail.doing === 'walk' && !w.fight && w.trail.crew.length > 0;
  useEffect(() => {
    if (!walking) return;
    const step = (): void => sound.play({ id: 'gravel_walk', gain: 0.22 });
    step();
    const t = window.setInterval(step, 5600);
    return () => window.clearInterval(t);
  }, [walking, sound]);

  const key = JSON.stringify(w.trail);
  // Drawn again only when what it shows changes, so what moves keeps moving; timed by the clock it's drawn at.
  const svg = useMemo(() => trailSvg(w.trail, Date.now()), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The line under the scene: what's happening now, or, quieter, the last thing that did.
  const last = w.moment ? undefined : lastLine(run, now, opened);
  return (
    <figure className={`watch${w.shake ? ' is-shaken' : ''}`} aria-label={w.moment ? w.moment.beat.title : 'The crew on their way'}>
      {w.fight ? (
        <FightMoment key={w.fight.index} state={state} run={run} now={now} moment={w.fight} />
      ) : (
        <>
          <div className="trail-svg" dangerouslySetInnerHTML={{ __html: svg }} />
          <figcaption className="watch-caption" aria-live="polite">
            {w.moment ? (
              <p key={`${w.moment.index}:${momentLine(w.moment, now)}`} className="watch-line">
                {momentLine(w.moment, now)}
              </p>
            ) : (
              last && <p className="watch-line is-past">{last}</p>
            )}
          </figcaption>
        </>
      )}
    </figure>
  );
}

/** A fight as it comes, blow by blow on the battle stage, with what's said of each blow under it. */
function FightMoment({ state, run, now, moment }: { state: GameState; run: Run; now: number; moment: Moment }) {
  const film = moment.beat.fight!;
  // They square up for a beat, then it starts.
  const [started, setStarted] = useState(() => now >= moment.at + FIGHT_LEAD_MS);
  useEffect(() => {
    if (started) return;
    const t = window.setTimeout(() => setStarted(true), Math.max(0, moment.at + FIGHT_LEAD_MS - Date.now()));
    return () => window.clearTimeout(t);
  }, [started, moment.at]);
  // The last line told stays up once the fight is over.
  const [told, setTold] = useState<number | undefined>(undefined);
  const onLine = useCallback((n: number | undefined) => {
    if (n !== undefined) setTold(n);
  }, []);
  const line = told !== undefined && told > 0 ? moment.beat.lines[film.from + told - 1]?.text : undefined;
  return (
    <>
      <BattleStage state={state} place={run.plan.locationId} seed={run.id} view={started ? film.end : film.start} {...(started ? { before: film.start } : {})} onLine={onLine} />
      <div className="watch-caption" aria-live="polite">
        <p key={told ?? 'title'} className={`watch-line${line ? '' : ' is-title'}`}>
          {line ?? moment.beat.title}
        </p>
      </div>
    </>
  );
}
