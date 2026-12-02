import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../engine/index.ts';
import { usePrefs, useServices } from '../hooks.ts';
import type { Route } from '../route.ts';
import { routeHash } from '../route.ts';
import { tipNow, tipsSeenAtStart, tourStep } from '../tour.ts';

/** How long a screen is up before its tip drops in, and how often it looks again for what a tip is about. */
const SETTLE_MS = 900;
const LOOK_MS = 800;

/**
 * A first-time tip (3.25.1): the first time something is on screen, a card like the tour's drops in above the tab
 * bar and outlines it. One at a time, and one a screen: after "Got it", the next waits for another screen.
 */
export function TipCard({ state, route }: { state: GameState; route: Route }) {
  const { prefs, sound } = useServices();
  const { tips, tipsSeen } = usePrefs();
  const hash = routeHash(route);
  const [shown, setShown] = useState<string | null>(null);
  // The screen a tip was last put away on: no other tip there.
  const done = useRef<string | null>(null);

  // A device that played before tips has had the whole tour: those it isn't told again.
  useEffect(() => {
    if (tipsSeen === undefined) prefs.set({ tipsSeen: tipsSeenAtStart(state) });
  }, [tipsSeen, prefs, state]);

  // Look for a tip once the screen has settled, and again now and then (a card can come in later).
  useEffect(() => {
    if (!tips || tipsSeen === undefined || done.current === hash) return;
    const look = (): void => {
      const tip = tipNow(state, route, tipsSeen, (t) => document.querySelector(`[data-tour="${t}"]`) !== null);
      setShown((now) => (now && tourStep(now)?.on?.(route, state) ? now : (tip?.id ?? null)));
    };
    let every = 0;
    const first = window.setTimeout(() => {
      look();
      every = window.setInterval(look, LOOK_MS);
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [hash, tips, tipsSeen, state, route]);

  // Leaving the screen puts the tip away until it's back, and a new screen may have one.
  useEffect(() => {
    setShown(null);
    done.current = null;
  }, [hash]);

  const step = shown ? tourStep(shown) : undefined;

  // Heard as it lands, and what it's about outlined.
  useEffect(() => {
    if (!step) return;
    sound.play({ id: 'paper' });
    const target = step.target;
    if (!target) return;
    const el = document.querySelector(`[data-tour="${target}"]`);
    if (!el) return;
    el.classList.add('tour-target');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    return () => el.classList.remove('tour-target');
  }, [step, sound]);

  if (!tips || !step) return null;
  const close = (more: boolean): void => {
    done.current = hash;
    setShown(null);
    prefs.set({ tipsSeen: [...(tipsSeen ?? []), step.id], ...(more ? {} : { tips: false }) });
  };
  return (
    <aside className="tour-card tip-card" aria-label="Tip" key={step.id}>
      <p className="tour-where">
        <span className="tip-stamp">First time</span>
      </p>
      <div aria-live="polite">
        <h2 className="tour-title">{step.title}</h2>
        <p className="tour-text">{step.text(state)}</p>
      </div>
      <div className="tour-actions">
        <button type="button" className="btn btn-primary" onClick={() => close(true)}>
          Got it
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => close(false)}>
          No more tips
        </button>
      </div>
    </aside>
  );
}
