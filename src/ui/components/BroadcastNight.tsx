import { useEffect, useMemo, useState } from 'react';
import { seenBroadcastNight, type GameState } from '../../engine/index.ts';
import { aheadSketchSvg, journalPageSvg } from '../../scene/index.ts';
import { broadcastShots, journalAhead } from '../broadcast-view.ts';
import { navigate, useAction, usePrefs, useServices } from '../hooks.ts';
import { ScenePlayer } from './ScenePlayer.tsx';

/** Listen was tapped on the week's card: the scene starts at once, its sound woken by that touch. */
export const listening = { tapped: false };

/**
 * The night of the broadcast (3.17.0, step 5), full screen once the Radio Tower's step is collected: the scene, then
 * the page for the road east. If the game was closed part way, it starts again with a tap (phones only start sound
 * from a touch). Both buttons go on in 3.17.0; the lock behind the first comes in step 11 (§15).
 */
export function BroadcastNight({ state }: { state: GameState }) {
  const { act } = useAction();
  const { sound } = useServices();
  // Drawn once: who was home that night, as they were.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shots = useMemo(() => broadcastShots(state), [state.haven?.day]);
  const prefs = usePrefs();
  const [phase, setPhase] = useState<'wait' | 'scene' | 'page'>(listening.tapped || sound.awake || !prefs.sound ? 'scene' : 'wait');
  // Haven's tune stays on from the scene under the page; leaving gives the screen its own music back.
  useEffect(() => () => sound.sceneMusic(undefined), [sound]);
  useEffect(() => {
    if (phase !== 'page') return;
    sound.sceneMusic('haven');
    sound.scene([
      { id: 'page_tear', delay: 1.0 },
      { id: 'pen_scratch', gain: 0.6, delay: 0.2 },
    ]);
  }, [phase, sound]);
  const done = (go: 'haven' | 'depot'): void => {
    if (act((s) => seenBroadcastNight(s))) navigate(go === 'haven' ? { screen: 'haven' } : { screen: 'depot' });
  };

  if (phase === 'scene') return <ScenePlayer shots={shots} label="The night of the broadcast" onDone={() => setPhase('page')} />;
  if (phase === 'wait')
    return (
      <div className="opening" role="dialog" aria-modal="true" aria-label="The night of the broadcast">
        <div className="opening-begin">
          <span className="opening-ember is-dial" aria-hidden="true" />
          <h1 className="opening-game">On the air</h1>
          <button
            type="button"
            className="btn btn-primary opening-begin-btn"
            onClick={() => {
              sound.unlock();
              setPhase('scene');
            }}
          >
            Listen
          </button>
        </div>
        <div className="opening-controls">
          <span />
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setPhase('page')}>
            Skip
          </button>
        </div>
      </div>
    );
  const day = state.haven?.day ?? 0;
  return (
    <div className="opening road-page" role="dialog" aria-modal="true" aria-labelledby="road-page-title">
      <div className="road-page-sheet">
        <h2 id="road-page-title" className="road-page-title">
          The road east
        </h2>
        <div className="road-page-leaf" dangerouslySetInnerHTML={{ __html: journalPageSvg(day) }} />
        <ul className="road-page-ahead" aria-label="What lies ahead">
          {journalAhead().map((a, k) => (
            <li key={a.id} className="road-page-ahead-item" style={{ animationDelay: `${2.2 + k * 0.22}s` }}>
              <span dangerouslySetInnerHTML={{ __html: aheadSketchSvg(a.id) }} />
              <span className="road-page-ahead-label">{a.label}</span>
            </li>
          ))}
        </ul>
        <div className="road-page-foot">
          <button type="button" className="btn btn-primary road-page-go" onClick={() => done('haven')}>
            Follow the signal <span className="road-page-price">$1</span>
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => done('depot')}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
