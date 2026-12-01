import { useEffect, useRef, useState } from 'react';
import type { OpeningShot } from '../opening-view.ts';
import { useServices } from '../hooks.ts';

/**
 * A full-screen scene (the opening, 3.14.0; the night of the broadcast, 3.17.0): each shot fades in and moves, its
 * line comes up under it, and any lines after it on the shot's own clock; its sounds, ambience and music start with
 * it. A tap goes on, Skip ends it, `onDone` once it's over either way. The scene's music is left playing for whatever
 * comes next (the broadcast's page has Haven's tune under it); whoever shows the scene gives the screen's back.
 */
export function ScenePlayer({ shots, label, onDone }: { shots: OpeningShot[]; label: string; onDone: () => void }) {
  const { sound } = useServices();
  const done = useRef(onDone);
  done.current = onDone;
  const [step, setStep] = useState(0);
  // Which of the shot's lines is up, for the shot it was set in.
  const [line, setLine] = useState({ step: 0, k: 0 });
  const over = step >= shots.length;
  const shot = shots[Math.min(step, shots.length - 1)]!;

  useEffect(() => {
    if (over) {
      sound.scene([], undefined, true);
      done.current();
      return;
    }
    const s = shots[step]!;
    if (s.sound.ambience) sound.sceneAmbience(s.sound.ambience);
    sound.scene(s.sound.cues, s.sound.duck, false, s.sound.stings);
    const timers = [window.setTimeout(() => setStep((n) => n + 1), s.ms)];
    (s.then ?? []).forEach((l, k) => timers.push(window.setTimeout(() => setLine({ step, k: k + 1 }), l.at * 1000)));
    for (const m of s.sound.music ?? []) timers.push(window.setTimeout(() => sound.sceneMusic(m.id), m.at * 1000));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [step, over, shots, sound]);
  // Leaving the scene any way cuts what's still to come.
  useEffect(
    () => () => {
      sound.scene([], undefined, true);
      sound.sceneAmbience(undefined);
    },
    [sound],
  );

  const next = (): void => setStep((n) => n + 1);
  const k = line.step === step ? line.k : 0;
  const later = k > 0 ? shot.then?.[k - 1] : undefined;
  const caption = later ?? { text: shot.caption, quote: shot.quote, radio: shot.radio };
  return (
    <div className="opening" role="dialog" aria-modal="true" aria-label={label}>
      <div
        className="opening-stage"
        role="button"
        tabIndex={0}
        aria-label="Next"
        onClick={next}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            next();
          }
        }}
      >
        {shot.title ? (
          <div className="opening-title" key={step}>
            <p className="opening-name">{shot.title.name}</p>
            <p className="opening-day">{shot.title.day}</p>
          </div>
        ) : (
          <div
            key={step}
            className={`opening-shot-wrap${shot.push ? ' is-push' : ''}${shot.pan ? ' is-pan' : ''}${shot.catches ? ' is-catch' : ''}`}
            style={
              shot.push || shot.pan
                ? {
                    ...(shot.push ? { transformOrigin: `${shot.push.x}% ${shot.push.y}%` } : {}),
                    ['--push-s' as string]: `${shot.ms / 1000 - (shot.push?.wait ?? 0)}s`,
                    ...(shot.push?.wait ? { ['--push-delay' as string]: `${shot.push.wait}s` } : {}),
                    ...(shot.push?.to ? { ['--push-to' as string]: String(shot.push.to) } : {}),
                  }
                : undefined
            }
            dangerouslySetInnerHTML={{ __html: shot.svg ?? '' }}
          />
        )}
      </div>
      <p className={`opening-caption${caption.quote ? ' is-quote' : ''}${caption.radio ? ' is-radio' : ''}`} key={`c${step}:${k}`} aria-live="polite">
        {caption.text}
      </p>
      <div className="opening-controls">
        <span className="scene-pips" aria-hidden="true">
          {shots.map((_, n) => (
            <span key={n} className={n <= step ? 'is-on' : undefined} />
          ))}
        </span>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setStep(shots.length)}>
          Skip
        </button>
      </div>
    </div>
  );
}
