import { claimStory, seenStory, type GameState } from '../../engine/index.ts';
import { useEffect, useState } from 'react';
import { listening } from './BroadcastNight.tsx';
import { navigate, scrollBehavior, useAction, usePrefs, useServices } from '../hooks.ts';
import { tourStep } from '../tour.ts';
import { storyCard, storyEnding, type StoryCard as StoryCardView, type StoryHint } from '../story-view.ts';

/**
 * The first week (§9.10, 2.8.0), at the top of the Yard, above the drawing so
 * a new player sees it on opening, once the tour is over (2.8.1: the two
 * cards together were too much at the start): the step under way,
 * what it asks and what it gives, and how the last one went.
 */
function go(where: NonNullable<StoryCardView['go']>): void {
  if ('to' in where) navigate(where.to);
  else document.getElementById(where.scrollTo)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}

export function StoryCard({ state }: { state: GameState }) {
  const { act, error } = useAction();
  const { sound } = useServices();
  const touring = tourStep(usePrefs().tour) !== undefined;
  const ending = storyEnding(state);
  const card = storyCard(state);
  if (touring || (!ending && !card)) return null;

  if (ending) {
    return (
      <section className="story is-done" aria-labelledby="story-title" role="status">
        <p className="story-kicker">{ending.last ? 'Settled in' : 'Done'}</p>
        <h3 id="story-title" className="story-title">
          {ending.title}
        </h3>
        <p>{ending.text}</p>
        {ending.supplies && <p className="story-gives">{ending.supplies}</p>}
        {ending.gifts && <p className="story-gives">{ending.gifts}</p>}
        {ending.haven && <p>{ending.haven}</p>}
        {ending.haven ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (act((s) => seenStory(s))) navigate({ screen: 'haven' });
            }}
          >
            Open Haven
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => act((s) => seenStory(s))}>
            {ending.last ? 'Done' : 'Next'}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className={`story${card!.met ? ' is-met' : ''}`} aria-labelledby="story-title">
      <p className="story-kicker">{card!.kicker}</p>
      <h3 id="story-title" className="story-title">
        {card!.title}
      </h3>
      <p>{card!.text}</p>
      <p className="story-goal">{card!.goal}</p>
      <div className="story-foot">
        {card!.met ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              // The broadcast's scene has sound: start it from this touch.
              if (card!.listen) {
                sound.unlock();
                listening.tapped = true;
              }
              act((s) => void claimStory(s, Date.now()));
            }}
          >
            {card!.listen ? 'Listen' : 'Collect'}
          </button>
        ) : card!.go ? (
          <button type="button" className="btn" onClick={() => go(card!.go!)}>
            {card!.go.label}
          </button>
        ) : null}
        <p className="story-reward">{card!.reward}</p>
      </div>
      {error && <p className="field-error">{error}</p>}
      {/* The long story, beside the step and not part of it: under its own line, after what the step asks. */}
      {card!.hint && (
        <div className="story-aside">
          <p className="story-aside-kicker">{card!.hint.kicker}</p>
          <Hint hint={card!.hint} />
        </div>
      )}
    </section>
  );
}

/** Hints typed out already while the game's been open: shown whole after that. */
const typed = new Set<string>();

/**
 * The week's latest hint of Haven (3.17.0), typed out the first time it's shown, a couple of letters at a time,
 * with its sound: the radio's static and a word, the dial, or a pen. The rest of it is there unseen, so nothing jumps.
 */
function Hint({ hint }: { hint: StoryHint }) {
  const { sound } = useServices();
  const [shown, setShown] = useState(() => (typed.has(hint.id) ? hint.text.length : 0));
  useEffect(() => {
    if (typed.has(hint.id)) return;
    const all = hint.text.length;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    sound.play({ id: hint.sound, ...(hint.sound === 'pen_scratch' ? { gain: 0.6 } : {}) });
    if (still) {
      typed.add(hint.id);
      setShown(all);
      return;
    }
    const t = window.setInterval(() => setShown((n) => Math.min(all, n + 2)), 28);
    const end = window.setTimeout(() => typed.add(hint.id), (all / 2) * 28);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(end);
      typed.add(hint.id);
      setShown(all);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint.id]);
  return (
    <p className={hint.radio ? 'story-hint is-radio' : 'story-hint'} onClick={() => setShown(hint.text.length)}>
      <span>{hint.text.slice(0, shown)}</span>
      <span className="story-hint-rest" aria-hidden="true">
        {hint.text.slice(shown)}
      </span>
    </p>
  );
}
