import { useMemo, useState } from 'react';
import { seenIntro, setDifficulty, type GameState } from '../../engine/index.ts';
import { useAction, useServices } from '../hooks.ts';
import { openingShots } from '../opening-view.ts';
import { difficultyChoices } from '../difficulty-view.ts';
import { Segmented } from './Choices.tsx';
import { BringHere } from './Cloud.tsx';
import { ScenePlayer } from './ScenePlayer.tsx';
import { GAME_NAME, chapterLine, logoMarkSvg } from '../../scene/index.ts';

const MARK = logoMarkSvg();

/**
 * A new guild's opening scene (§9.10, 3.14.0), full screen before anything else: each shot fades in and
 * moves, its line comes up under it, a tap goes on, Skip ends it. Then the guild's name is stamped and
 * the Depot opens. It waits for a first tap (Begin): phones only let sound start from a touch, and the
 * scene has its own, shot by shot, under the night music.
 */
export function Opening({ state }: { state: GameState }) {
  const { act } = useAction();
  const { sound, cloud } = useServices();
  // A player moving to a new phone brings their Depot here from the title (3.27.0).
  const [bring, setBring] = useState(false);
  // Drawn once: the founders and the yard as they were when it began.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shots = useMemo(() => openingShots(state), [state.seed]);
  const [begun, setBegun] = useState(false);
  const finish = (): void => void act((s) => seenIntro(s));

  if (begun) return <ScenePlayer shots={shots} label="How it began" onDone={finish} />;
  return (
    <div className="opening" role="dialog" aria-modal="true" aria-label="How it began">
      {/* The title: the mark stamped down, the name, the chapter; then an ember and Begin. */}
      <div className="opening-begin">
        <div className="opening-logo" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MARK }} />
        <h1 className="opening-game">{GAME_NAME}</h1>
        <p className="opening-chapter">{chapterLine()}</p>
        <div className="opening-difficulty">
          <Segmented
            legend="How hard"
            name="new-difficulty"
            choices={difficultyChoices()}
            value={state.settings.difficulty}
            onChange={(d) => void act((s) => setDifficulty(s, d))}
          />
        </div>
        <span className="opening-ember" aria-hidden="true" />
        <button
          type="button"
          className="btn btn-primary opening-begin-btn"
          onClick={() => {
            sound.unlock();
            setBegun(true);
          }}
        >
          Begin
        </button>
      </div>
      {bring && (
        <div className="opening-bring" role="group" aria-label="Bring a Depot here">
          <BringHere />
        </div>
      )}
      <div className="opening-controls">
        {cloud ? (
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setBring(!bring)}>
            {bring ? 'Back' : 'I have a code'}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn btn-quiet btn-small" onClick={finish}>
          Skip
        </button>
      </div>
    </div>
  );
}
