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
/** How long a stop or a start takes on screen. */
const RAMP_MS = 900;

/**
 * How much less ground went by over `ms` of a stop or a start than at walking pace. The speed eases out: a stop's is
 * (1 - k)² of walking, a start's 1 - (1 - k)², for k from 0 to 1 over the ramp; after it, a stop stays stopped.
 */
function rampLag(kind: 'slowing' | 'starting', ms: number): number {
  const k = Math.min(1, ms / RAMP_MS);
  const slowed = (RAMP_MS * (1 - (1 - k) ** 3)) / 3;
  if (kind === 'slowing') return ms - slowed;
  return Math.min(ms, RAMP_MS) - (k * RAMP_MS - slowed);
}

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
  // How far behind the clock the ground has fallen, for every stop while watched, so a drawing made again picks up
  // where the last left it, not where it would be had they never stopped.
  const drift = useRef<{ lag: number; since?: number; ramp?: { kind: 'slowing' | 'starting'; at: number } }>({ lag: 0 });
  // Drawn again only when what it shows changes, so what moves keeps moving; timed by the clock it's drawn at.
  const svg = useMemo(() => {
    const now = Date.now();
    const d = drift.current;
    if (d.ramp) d.lag += rampLag(d.ramp.kind, now - d.ramp.at);
    d.ramp = w.trail.pace ? { kind: w.trail.pace, at: now } : undefined;
    const still = w.trail.doing !== 'walk';
    if (still && d.since === undefined) d.since = now;
    if (!still && d.since !== undefined) {
      d.lag += now - d.since;
      d.since = undefined;
    }
    return trailSvg(w.trail, now, (d.since ?? now) - d.lag);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming to a stop, or setting off again (3.28.2): everything that moves (the ground, the place, their legs)
  // slows to a halt, or picks up from one, instead of freezing or jumping.
  const box = useRef<HTMLDivElement>(null);
  const pace = w.trail.pace;
  useEffect(() => {
    const el = box.current;
    if (!el || !pace || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const moving = el.getAnimations({ subtree: true }).filter((a) => !(a.effect instanceof KeyframeEffect && (a.effect.target as Element | null)?.closest('.tr-stamp, .tr-wonder')));
    const from = pace === 'slowing' ? 1 : 0;
    const to = pace === 'slowing' ? 0.0001 : 1;
    const start = performance.now();
    let frame = 0;
    const tick = (t: number): void => {
      const k = Math.min(1, (t - start) / RAMP_MS);
      const eased = 1 - (1 - k) * (1 - k);
      for (const a of moving) a.playbackRate = from + (to - from) * eased;
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    for (const a of moving) a.playbackRate = from || 0.0001;
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [svg, pace]);

  // The line under the scene: what's happening now, or, quieter, the last thing that did.
  const last = w.moment ? undefined : lastLine(run, now, opened);
  return (
    <figure className={`watch${w.shake ? ' is-shaken' : ''}`} aria-label={w.moment ? w.moment.beat.title : 'The crew on their way'}>
      {w.fight ? (
        <FightMoment key={w.fight.index} state={state} run={run} now={now} moment={w.fight} />
      ) : (
        <>
          <div ref={box} className="trail-svg" dangerouslySetInnerHTML={{ __html: svg }} />
          <figcaption className="watch-caption" aria-live="polite">
            {w.moment ? (
              <p key={`${w.moment.index}:${momentLine(w.moment, now)}`} className="watch-line">
                {momentLine(w.moment, now)}
              </p>
            ) : w.aside ? (
              <p key={w.aside} className="watch-line is-aside">
                {w.aside}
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
