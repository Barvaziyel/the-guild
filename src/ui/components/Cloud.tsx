import { useState } from 'react';
import { dayAt, type GameState } from '../../engine/index.ts';
import { cloudPreview, normalizeCode, statusLine, type Got } from '../cloud.ts';
import { navigate, useCloudStatus, useServices } from '../hooks.ts';
import { parseImport } from '../persist.ts';
import { clockTime } from '../time.ts';
import { tipsSeenAtStart } from '../tour.ts';
import { ConfirmButton } from './Confirm.tsx';

/** A save from the server, read and ready to load. */
interface Found {
  state: GameState;
  etag: string;
  savedAt: number;
  code: string;
}

/** Loading a Depot from the server: it replaces this one (kept as the backup), and this phone carries on with it. */
function useLoad(): (found: Found) => void {
  const { store, cloud, prefs } = useServices();
  return (found) => {
    store.replace(found.state);
    cloud?.adopt(found.code, found.etag, found.savedAt);
    // Not a new player: no tour, and the tips it would have had by now.
    prefs.set({ tour: null, tipsSeen: tipsSeenAtStart(found.state) });
    navigate({ screen: 'depot' });
  };
}

function read(got: Got, code: string): Found | string {
  if (!got.ok) return got.missing ? 'No save under that code.' : 'Couldn’t reach the server. Try again in a moment.';
  const parsed = parseImport(got.body);
  if (!parsed.ok) return `That save can’t be read: ${parsed.message}`;
  return { state: parsed.state, etag: got.etag, savedAt: got.savedAt, code };
}

/** Typing in a code from another phone, then loading what's under it (Settings, and the title of a new game). */
export function BringHere({ current }: { current?: GameState }) {
  const { cloud } = useServices();
  const load = useLoad();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  if (!cloud) return null;
  const now = Date.now();

  const find = async (): Promise<void> => {
    const code = normalizeCode(text);
    if (!code) return setError('A code is 16 letters and numbers.');
    setBusy(true);
    setError(null);
    const r = read(await cloud.fetch(code), code);
    setBusy(false);
    if (typeof r === 'string') setError(r);
    else setFound(r);
  };

  if (found)
    return (
      <div className="confirm cloud-found">
        <p className="confirm-warning">
          {cloudPreview({ guildName: found.state.guildName, survivors: found.state.survivors, day: dayAt(found.state, now) }, found.savedAt, now, clockTime)}
          {current && ` It replaces ${current.guildName} on this phone, which is kept as the backup copy.`}
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={() => load(found)}>
            Load it here
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setFound(null)}>
            Cancel
          </button>
        </div>
      </div>
    );
  return (
    <div className="cloud-bring">
      <label className="field">
        Recovery code
        <input
          className="cloud-input"
          value={text}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
        />
      </label>
      <button type="button" className="btn btn-primary" disabled={busy || text.trim() === ''} onClick={() => void find()}>
        Find it
      </button>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/** Cloud saves in Settings (§16, 3.27.0): on or off, the code, how it stands, the day's copies, another phone's version. */
export function CloudSettings({ state }: { state: GameState }) {
  const { cloud } = useServices();
  const status = useCloudStatus();
  const load = useLoad();
  const [bring, setBring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copies, setCopies] = useState<{ day: string; savedAt: number }[] | null>(null);
  const [copied, setCopied] = useState(false);
  if (!cloud) return null;
  const link = cloud.link();
  const now = Date.now();

  const run = async (fn: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const fetchFound = async (got: Promise<Got>): Promise<void> => {
    const r = read(await got, link!.code);
    if (typeof r === 'string') setNote(r);
    else load(r);
  };

  return (
    <div className="panel cloud">
      <h3 className="panel-title">Cloud save</h3>
      <p className={`cloud-status is-${status.kind}`} role="status">
        <span className="cloud-dot" aria-hidden="true" />
        {statusLine(status, now, clockTime)}
      </p>

      {!link ? (
        <div className="btn-row">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => cloud.turnOn())}>
            Keep a copy online
          </button>
          <button type="button" className="btn" onClick={() => setBring(!bring)}>
            Bring a Depot here
          </button>
        </div>
      ) : (
        <>
          <div className="cloud-code">
            <span className="cloud-code-label">Recovery code</span>
            <span className="cloud-code-text">{link.code}</span>
            <button
              type="button"
              className="btn btn-small"
              onClick={() =>
                void navigator.clipboard
                  .writeText(link.code)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false))
              }
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="cloud-keep">Write it down. It’s the only way back to this Depot on another phone.</p>

          {status.kind === 'behind' && (
            <div className="confirm cloud-behind">
              <div className="btn-row">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => fetchFound(cloud.fetch(link.code)))}>
                  Load that one
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => void run(() => cloud.keepMine())}>
                  Keep this one
                </button>
              </div>
            </div>
          )}

          <div className="btn-row">
            {status.kind !== 'behind' && (
              <button type="button" className="btn" disabled={busy} onClick={() => void run(() => cloud.sync(true))}>
                Save now
              </button>
            )}
            <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => setCopies((await cloud.copies()) ?? []))}>
              Online copies
            </button>
            <button type="button" className="btn" onClick={() => setBring(!bring)}>
              Bring a Depot here
            </button>
          </div>

          {copies && (
            <div className="btn-row cloud-copies">
              {copies.length === 0 && <p className="field-error">None yet.</p>}
              {copies.map((c) => (
                <ConfirmButton
                  key={c.day}
                  label={new Date(c.savedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
                  warning={`This loads ${state.guildName} as it was at ${clockTime(c.savedAt)} that day, and the next save online goes over the newer one.`}
                  confirmLabel="Load it"
                  onConfirm={() => void run(() => fetchFound(cloud.copy(c.day)))}
                />
              ))}
            </div>
          )}

          <div className="setting-block">
            <div className="btn-row">
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void run(() => cloud.turnOff(false))}>
                Stop saving online
              </button>
              <ConfirmButton
                label="Delete the online copy"
                warning="The save and its copies are deleted from the server. The Depot on this phone stays."
                confirmLabel="Delete it"
                danger
                disabled={busy}
                onConfirm={() =>
                  void run(async () => {
                    if (!(await cloud.turnOff(true))) setNote('Couldn’t reach the server. Nothing was deleted.');
                  })
                }
              />
            </div>
          </div>
        </>
      )}

      {bring && <BringHere current={state} />}
      {note && <p className="field-error">{note}</p>}
    </div>
  );
}
