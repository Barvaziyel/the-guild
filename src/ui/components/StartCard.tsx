import { useEffect, useState } from 'react';
import { useCloudStatus, usePrefs, useServices } from '../hooks.ts';
import { startRows, type StartRowId } from '../start-view.ts';
import { Glyph } from './Glyph.tsx';

/**
 * Before a new Depot's tour (3.28.1): notices, and a copy online, each one tap. Shown once on the phone; whatever
 * isn't turned on here can be from Settings.
 */
export function StartCard() {
  const { prefs, notifier, cloud, sound } = useServices();
  const { notify } = usePrefs();
  useCloudStatus();
  // The rows as it opened, so one turned on stays, marked done.
  const [rows] = useState(() => startRows({ notices: notifier.permission() !== 'unsupported', noticesOn: notify && notifier.permission() === 'granted', cloud: cloud !== null, cloudOn: cloud?.link() !== null && cloud?.link() !== undefined }));
  const [done, setDone] = useState<Partial<Record<StartRowId, true>>>({});
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const code = cloud?.link()?.code;

  const turnOn = async (id: StartRowId): Promise<void> => {
    setBusy(true);
    setNote(null);
    if (id === 'notices') {
      const allowed = await notifier.request();
      prefs.set({ notify: allowed });
      if (allowed) setDone((d) => ({ ...d, notices: true }));
      else setNote('Notices are off. Settings can turn them on later.');
    } else if (cloud) {
      const s = await cloud.turnOn();
      setDone((d) => ({ ...d, cloud: true }));
      if (s.kind === 'waiting' && s.offline) setNote('Offline for now: it goes up when it can.');
    }
    setBusy(false);
    sound.play({ id: 'stamp', gain: 0.6 });
  };
  const finish = (): void => prefs.set({ startAsked: true });
  // Nothing to ask on this phone (a browser without notices, cloud saves already on): straight to the tour.
  useEffect(() => {
    if (rows.length === 0) prefs.set({ startAsked: true });
  }, [rows, prefs]);
  if (rows.length === 0) return null;

  return (
    <div className="opened start" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div className="opened-card start-card">
        <h2 id="start-title" className="opened-title">
          Before you start
        </h2>
        <ul className="start-rows">
          {rows.map((r, k) => (
            <li key={r.id} className={`start-row${done[r.id] ? ' is-done' : ''}`} style={{ animationDelay: `${0.35 + k * 0.15}s` }}>
              <Glyph name={r.glyph} className="start-glyph" />
              <span className="start-text">
                <span className="start-title">{r.title}</span>
                <span className="start-line">{r.line}</span>
              </span>
              {done[r.id] ? (
                <span className="start-on" aria-label={`${r.title} on`}>
                  On
                </span>
              ) : (
                <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => void turnOn(r.id)}>
                  {r.act}
                </button>
              )}
              {r.id === 'cloud' && done.cloud && code && (
                <span className="start-code">
                  <span className="cloud-code-text">{code}</span>
                  <span className="start-line">Write it down: it brings this Depot to another phone.</span>
                </span>
              )}
            </li>
          ))}
        </ul>
        {note && <p className="start-note">{note}</p>}
        <div className="opened-actions">
          <button type="button" className="btn btn-primary" onClick={finish}>
            {Object.keys(done).length > 0 ? 'Start' : 'Not now'}
          </button>
        </div>
      </div>
    </div>
  );
}
