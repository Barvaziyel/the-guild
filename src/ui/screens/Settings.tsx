import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { SAVE_VERSION, dayAt, serialize, setDifficulty, type GameState } from '../../engine/index.ts';
import { Segmented } from '../components/Choices.tsx';
import { CloudSettings } from '../components/Cloud.tsx';
import { ConfirmButton } from '../components/Confirm.tsx';
import { startTour } from '../components/TourCard.tsx';
import { navigate, usePrefs, useServices } from '../hooks.ts';
import { SETTINGS_TABS, type SettingsTab } from '../route.ts';
import { bugReport, bugReportFileName } from '../bug-report.ts';
import { fastForward, type FastForwardResult } from '../dev.ts';
import { difficultyChoices } from '../difficulty-view.ts';
import { textSizeChoices } from '../look.ts';
import { saveFileLabel, saveTextFile } from '../files.ts';
import { isNative } from '../native.ts';
import { exportFileName, parseImport } from '../persist.ts';
import { dailyCopies, readCopy, type DailyCopy } from '../save-disk.ts';
import { GAME_NAME, chapterLine } from '../../scene/index.ts';

interface Props {
  state: GameState;
  now: number;
  day: number;
}

const TAB_LABELS: Record<SettingsTab, string> = { game: 'Game', save: 'Save', about: 'About' };

/** Settings, in three tabs (3.34.0): how the game plays and looks, the save, and about (with the developer's shortcuts). */
export function Settings({ state, now, day, tab }: Props & { tab: SettingsTab }) {
  return (
    <section aria-labelledby="settings-title">
      <div className="screen-head">
        <h2 id="settings-title" className="screen-title">
          Settings
        </h2>
      </div>
      <div className="sheet-tabs" role="tablist" aria-label="Settings">
        {SETTINGS_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`settings-tab-${t}`}
            aria-selected={t === tab}
            aria-controls="settings-panel"
            className="sheet-tab"
            onClick={() => navigate(t === 'game' ? { screen: 'settings' } : { screen: 'settings', tab: t }, { replace: true, keepScroll: true })}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>
      <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
        {tab === 'game' && (
          <>
            <GameSettings state={state} />
            <ScreenSettings />
            <SoundSettings />
            <TourSettings state={state} />
          </>
        )}
        {tab === 'save' && (
          <>
            <SaveSettings state={state} now={now} day={day} />
            <CloudSettings state={state} />
            <BugReport state={state} now={now} day={day} />
          </>
        )}
        {tab === 'about' && (
          <>
            <About />
            <DeveloperSettings />
          </>
        )}
      </div>
    </section>
  );
}

interface ToggleProps {
  label: string;
  help: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  /** What the tour calls this setting when it points at it. */
  tour?: string;
}

function Toggle({ label, help, checked, onChange, tour }: ToggleProps) {
  return (
    <label className="toggle" data-tour={tour}>
      <span className="toggle-text">
        <span className="toggle-label">{label}</span>
        <span className="toggle-help">{help}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function GameSettings({ state }: { state: GameState }) {
  const { store, prefs, notifier } = useServices();
  const { wobble, notify } = usePrefs();
  const [noticeNote, setNoticeNote] = useState<string | null>(null);
  return (
    <div className="panel">
      <h3 className="panel-title">Game</h3>
      <Segmented
        legend="How hard"
        name="difficulty"
        choices={difficultyChoices()}
        value={state.settings.difficulty}
        onChange={(d) => store.update((s) => setDifficulty(s, d))}
      />
      <Toggle
        label="Tell me when crews come back"
        tour="notices"
        help={
          isNative()
            ? 'A notice when a crew is due home, even with the game closed.'
            : 'A notice when a crew is due home, even with the game in the background. In a browser it only works while the game is open; the Android app does it with the game closed.'
        }
        checked={notify}
        onChange={(on) => {
          setNoticeNote(null);
          if (!on) {
            prefs.set({ notify: false });
            return;
          }
          void notifier.request().then((allowed) => {
            prefs.set({ notify: allowed });
            if (!allowed) setNoticeNote("This browser won't show notices. The game still tells you who is back when you open it.");
          });
        }}
      />
      {noticeNote && <p className="field-error">{noticeNote}</p>}
      <Toggle
        label="Hand-drawn lines"
        help="The wobble on portrait lines. Turn it off if lists scroll slowly on this phone."
        checked={wobble}
        onChange={(on) => prefs.set({ wobble: on })}
      />
    </div>
  );
}

/** How the game looks on this phone (3.28.0): the text size, and lighter graphics. */
function ScreenSettings() {
  const { prefs } = useServices();
  const { textSize, lighter } = usePrefs();
  return (
    <div className="panel">
      <h3 className="panel-title">Screen</h3>
      <Segmented legend="Text" name="text-size" choices={textSizeChoices()} value={textSize} onChange={(t) => prefs.set({ textSize: t })} />
      <Toggle label="Lighter graphics" help="The yard and the map stand still. Easier on an old phone and its battery." checked={lighter} onChange={(on) => prefs.set({ lighter: on })} />
    </div>
  );
}

function Slider({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span className="slider-label">{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function SoundSettings() {
  const { prefs } = useServices();
  const { sound, musicVolume, effectsVolume, ambienceVolume, buzz } = usePrefs();
  return (
    <div className="panel">
      <h3 className="panel-title">Sound</h3>
      <Toggle label="Sound" help="Music, the yard around the Depot, and the sounds of the game." checked={sound} onChange={(on) => prefs.set({ sound: on })} />
      <Slider label="Music" value={musicVolume} disabled={!sound} onChange={(v) => prefs.set({ musicVolume: v })} />
      <Slider label="Sounds" value={effectsVolume} disabled={!sound} onChange={(v) => prefs.set({ effectsVolume: v })} />
      <Slider label="The yard" value={ambienceVolume} disabled={!sound} onChange={(v) => prefs.set({ ambienceVolume: v })} />
      <Toggle label="Buzz in fights" help="A short buzz when someone of yours is hit hard or goes down." checked={buzz} onChange={(on) => prefs.set({ buzz: on })} />
    </div>
  );
}

function TourSettings({ state }: { state: GameState }) {
  const { prefs } = useServices();
  const { tips, tipsSeen } = usePrefs();
  const seen = tipsSeen?.length ?? 0;
  return (
    <div className="panel">
      <h3 className="panel-title">Tour</h3>
      <Toggle label="Tips" help="A card the first time you meet something." checked={tips} onChange={(on) => prefs.set({ tips: on })} />
      <div className="tour-actions">
        <button type="button" className="btn" onClick={() => startTour(prefs, state)}>
          Show the tour
        </button>
        <button type="button" className="btn" disabled={seen === 0} onClick={() => prefs.set({ tipsSeen: [], tips: true })}>
          Show the tips again
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- save

function SaveSettings({ state, now, day }: Props) {
  const { store } = useServices();
  const [showExport, setShowExport] = useState(false);
  const backup = store.backup();

  return (
    <div className="panel">
      <h3 className="panel-title">Save</h3>
      <p className="panel-help">Saved on this phone after every change.</p>

      {showExport ? (
        <CopyBox text={serialize(state)} fileName={exportFileName(day)} />
      ) : (
        <button type="button" className="btn" onClick={() => setShowExport(true)}>
          Export save
        </button>
      )}

      <ImportSave current={state} now={now} />

      {backup && <RestoreBackup raw={backup} />}

      <DailyCopies current={state} now={now} />

      <div className="setting-block">
        <h4 className="setting-title">Start over</h4>
        <ConfirmButton
          label="Start a new game"
          warning={`${state.guildName} on day ${day} is kept as the backup copy, which you can load again from here.`}
          confirmLabel="Start a new game"
          onConfirm={() => store.newGuild()}
          danger
        />
      </div>
    </div>
  );
}

/** Save text with ways to get it off the phone. Also used on the unreadable-save screen. */
export function CopyBox({ text, fileName }: { text: string; fileName: string }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('yes');
    } catch {
      area.current?.select();
      setCopied(document.execCommand?.('copy') ? 'yes' : 'failed');
    }
  };

  const [fileError, setFileError] = useState<string | null>(null);
  const saveFile = async (): Promise<void> => {
    setFileError(null);
    try {
      await saveTextFile(fileName, text);
    } catch (err) {
      setFileError(`Couldn't make the file: ${err instanceof Error ? err.message : String(err)}. Copy the text instead.`);
    }
  };

  return (
    <div className="copybox">
      <textarea ref={area} readOnly value={text} rows={4} aria-label="Save text" onFocus={(e) => e.currentTarget.select()} />
      <div className="btn-row">
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          Copy
        </button>
        <button type="button" className="btn" onClick={() => void saveFile()}>
          {saveFileLabel()}
        </button>
      </div>
      {copied === 'yes' && (
        <p className="ok-note" role="status">
          Copied.
        </p>
      )}
      {copied === 'failed' && (
        <p className="field-error" role="status">
          This phone wouldn&rsquo;t copy it. The text is selected; copy it by hand.
        </p>
      )}
      {fileError && (
        <p className="field-error" role="status">
          {fileError}
        </p>
      )}
    </div>
  );
}

/** The day's copies of the save kept on the phone (3.9.1, `save-disk.ts`): load one like an import. */
function DailyCopies({ current, now }: { current: GameState; now: number }) {
  const { store, disk } = useServices();
  const [copies, setCopies] = useState<DailyCopy[]>([]);
  const [pending, setPending] = useState<{ copy: DailyCopy; state: GameState } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (disk) void dailyCopies(disk).then(setCopies);
  }, [disk]);
  if (!disk || copies.length === 0) return null;

  const pick = async (copy: DailyCopy): Promise<void> => {
    setError(null);
    setDone(null);
    const result = parseImport((await readCopy(disk, copy)) ?? '');
    if (result.ok) setPending({ copy, state: result.state });
    else setError(`That copy can't be read: ${result.message}`);
  };

  const load = (): void => {
    if (!pending) return;
    store.replace(pending.state);
    setDone(`Loaded ${pending.state.guildName} as it was on ${pending.copy.label}.`);
    setPending(null);
  };

  return (
    <div className="setting-block">
      <h4 className="setting-title">Copies on this phone</h4>
      {pending ? (
        <div className="confirm">
          <p className="confirm-warning">
            This loads {pending.state.guildName} as it was on {pending.copy.label}: {pending.state.survivors.length} survivors, day{' '}
            {dayAt(pending.state, now)}. It replaces {current.guildName}, which is kept as the backup copy.
          </p>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={load}>
              Load copy
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="btn-row">
          {copies.map((copy) => (
            <button key={copy.name} type="button" className="btn" onClick={() => void pick(copy)}>
              {copy.label}
            </button>
          ))}
        </div>
      )}
      {error && <p className="field-error">{error}</p>}
      {done && (
        <p className="ok-note" role="status">
          {done}
        </p>
      )}
    </div>
  );
}

function ImportSave({ current, now }: { current: GameState; now: number }) {
  const { store } = useServices();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<GameState | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const readFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setText(await file.text());
    setError(null);
    setPending(null);
  };

  const check = (): void => {
    const result = parseImport(text);
    if (result.ok) {
      setPending(result.state);
      setError(null);
    } else {
      setPending(null);
      setError(result.message);
    }
  };

  const load = (): void => {
    if (!pending) return;
    store.replace(pending);
    setDone(`Loaded ${pending.guildName}.`);
    setPending(null);
    setText('');
    setOpen(false);
  };

  if (!open) {
    return (
      <div className="setting-block">
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          Import save
        </button>
        {done && (
          <p className="ok-note" role="status">
            {done}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="setting-block">
      <h4 className="setting-title">Import save</h4>
      <label className="field">
        Paste the save text
        <textarea
          value={text}
          rows={4}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setPending(null);
            setError(null);
          }}
        />
      </label>
      <label className="field">
        Or choose a file
        <input type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => void readFile(e)} />
      </label>
      {error && <p className="field-error">{error}</p>}
      {pending ? (
        <div className="confirm">
          <p className="confirm-warning">
            This loads {pending.guildName}: {pending.survivors.length} survivors, day {dayAt(pending, now)}. It replaces {current.guildName}, which
            is kept as the backup copy.
          </p>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={load}>
              Load save
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={check} disabled={!text.trim()}>
            Check save
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              setOpen(false);
              setText('');
              setError(null);
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function RestoreBackup({ raw }: { raw: string }) {
  const { store } = useServices();
  const parsed = parseImport(raw);
  if (!parsed.ok) return null;
  const b = parsed.state;
  return (
    <div className="setting-block">
      <h4 className="setting-title">Backup copy</h4>
      <p className="panel-help">
        {b.guildName}, {b.survivors.length} survivors. This is the save that the last import or new guild replaced.
      </p>
      <ConfirmButton
        label="Load the backup"
        warning="The backup becomes your game, and the current one becomes the backup."
        confirmLabel="Load the backup"
        onConfirm={() => store.replace(b)}
      />
    </div>
  );
}

// ---------------------------------------------------------------- bug report

/**
 * A bug report (3.34.0): what went wrong in the player's words, and the game as it is now, as one file to send.
 */
function BugReport({ state, now, day }: Props) {
  const prefs = usePrefs();
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'sent' | 'error' | null>(null);

  const send = async (): Promise<void> => {
    setStatus(null);
    const report = bugReport({
      state,
      prefs,
      now,
      note,
      version: __APP_VERSION__,
      device: { userAgent: navigator.userAgent, width: window.innerWidth, height: window.innerHeight, native: isNative() },
    });
    try {
      if (await saveTextFile(bugReportFileName(day), JSON.stringify(report, null, 1), 'The Depot bug report')) setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="panel bug-report">
      <h3 className="panel-title">Bug report</h3>
      <label className="field">
        What happened?
        <textarea rows={3} value={note} onChange={(e) => setNote(e.currentTarget.value)} placeholder="I have 0 scrap and don't know why." />
      </label>
      <button type="button" className="btn" onClick={() => void send()}>
        {isNative() ? 'Share the report' : 'Download the report'}
      </button>
      {status === 'sent' && (
        <p className="ok-note" role="status">
          The report has your note and the whole game.
        </p>
      )}
      {status === 'error' && (
        <p className="field-error" role="status">
          Couldn&rsquo;t make the file.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- developer

function DeveloperSettings() {
  const { store, prefs } = useServices();
  const { devTools } = usePrefs();
  const [result, setResult] = useState<FastForwardResult | null>(null);

  const run = (): void => {
    let r: FastForwardResult | null = null;
    store.update((s) => {
      r = fastForward(s, Date.now(), { runs: 10 });
    });
    setResult(r);
  };

  return (
    <div className="panel">
      <h3 className="panel-title">Developer</h3>
      <Toggle
        label="Developer shortcuts"
        help="Adds a button to a crew's run that skips ahead to their return, so you don't have to wait."
        checked={devTools}
        onChange={(on) => prefs.set({ devTools: on })}
      />
      <p className="panel-help">
        Play ten runs at once with random crews at places up to danger 3, to give a new game some history. Supplies are topped up as needed and
        everyone rests three days between runs.
      </p>
      <ConfirmButton
        label="Play ten runs"
        warning="This moves the Depot forward about a month. People may be hurt, change, or die. It can't be undone, so export the save first if you want to keep this moment."
        confirmLabel="Play ten runs"
        onConfirm={run}
      />
      {result && (
        <p className="ok-note" role="status">
          Played {result.runs} runs over {result.days} days.{' '}
          {result.deaths === 0 ? 'Everyone came home.' : `${result.deaths} ${result.deaths === 1 ? 'death' : 'deaths'}. See the Memorial Wall.`}
        </p>
      )}
    </div>
  );
}

function About() {
  return (
    <div className="panel about">
      <h3 className="panel-title">About</h3>
      <p>
        {GAME_NAME} {__APP_VERSION__}, {chapterLine()}. Save format {SAVE_VERSION}.
      </p>
      <p>Type: Big Shoulders Stencil and Atkinson Hyperlegible Next, both under the SIL Open Font License.</p>
      <p>Music: played on the FluidR3 GM instruments by Frank Wen, under Creative Commons Attribution 3.0. Sounds: some recorded for the game, some free sounds from Pixabay, the rest made from scratch.</p>
    </div>
  );
}
