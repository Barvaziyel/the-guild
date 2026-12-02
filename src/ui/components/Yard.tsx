import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { dayAt, setKeeper, type BuildingId, type GameState } from '../../engine/index.ts';
import { animalRows } from '../animals-view.ts';
import { newlyBuilt, seeBuilt } from '../attention-view.ts';
import { navigate, useAction, useMarkSeen, useSeen } from '../hooks.ts';
import { yardSvg } from '../../scene/index.ts';

import { parseRoute } from '../route.ts';
import { BUBBLE_SECONDS, awayLines, yardBubbles, yardModel } from '../yard-view.ts';

/** When each trip through the gate was first drawn, so it plays from when it's first seen (3.2.0), and only once. */
const firstDrawn = new Map<string, number>();

interface Picked {
  key: string;
  label: string;
  go: string;
}

/**
 * The Depot drawn as it is right now. A tap picks something and says what it
 * is; the button under the drawing opens it.
 */
export function Yard({ state, now }: { state: GameState; now: number }) {
  const hour = new Date(now).getHours();
  // A building put up or improved since the last look goes up before your eyes, once (3.7.0).
  const seen = useSeen(state);
  const [fresh, setFresh] = useState(() => newlyBuilt(state, seen) as BuildingId[]);
  useMarkSeen(state, seeBuilt, [state.buildings]);
  useEffect(() => {
    if (fresh.length === 0) return;
    const t = window.setTimeout(() => setFresh([]), 2500);
    return () => window.clearTimeout(t);
  }, [fresh]);
  const model = useMemo(() => {
    const m = { ...yardModel(state, hour, dayAt(state, now), now), ...(fresh.length > 0 ? { fresh } : {}) };
    // A crew that set out a minute ago, seen for the first time, sets out now.
    const trips = m.trips?.map((t) => {
      const k = `${t.way}:${t.id}:${t.at}`;
      if (!firstDrawn.has(k)) firstDrawn.set(k, Math.max(t.at, Date.now()));
      return { ...t, at: firstDrawn.get(k)! };
    });
    return trips ? { ...m, trips } : m;
  }, [state, hour, now, fresh]);
  const key = JSON.stringify(model);
  // The drawing only changes when what it shows does, so its animations keep running; what moves is timed by the clock it's drawn at.
  const svg = useMemo(() => yardSvg(model, Date.now()), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const [visit] = useState(() => String(Date.now()));
  const [picked, setPicked] = useState<Picked | null>(null);

  // A trader or someone at the gate who turns up while the yard is open comes up the road (3.2.0).
  const shown = useRef<Set<string> | null>(null);
  useEffect(() => {
    const root = box.current;
    const arrivals = arrivalKeys(model);
    if (root && shown.current) {
      for (const k of arrivals) {
        if (shown.current.has(k)) continue;
        const el = [...root.querySelectorAll<SVGElement>('[data-key]')].find((e) => e.dataset.key === k);
        el?.classList.add(k === 'trader' ? 'yard-enter-r' : 'yard-enter-l');
      }
    }
    shown.current = new Set(arrivals);
  }, [svg]); // eslint-disable-line react-hooks/exhaustive-deps

  // What's picked is drawn again on top of everything, glowing, so it stands out even at night.
  useEffect(() => {
    const root = box.current;
    const drawing = root?.querySelector('svg');
    if (!root || !drawing) return;
    root.querySelectorAll('#yard-picked').forEach((el) => el.removeAttribute('id'));
    root.querySelectorAll('.yard-picked-copy').forEach((el) => el.remove());
    if (!picked) return;
    const el = [...root.querySelectorAll<SVGElement>('[data-key]')].find((e) => e.dataset.key === picked.key);
    if (!el) {
      setPicked(null);
      return;
    }
    el.id = 'yard-picked';
    const copy = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    copy.setAttribute('href', '#yard-picked');
    copy.setAttribute('class', 'yard-picked-copy');
    copy.setAttribute('pointer-events', 'none');
    drawing.appendChild(copy);
  }, [picked, svg]);

  const pick = (target: EventTarget | null): void => {
    const el = target instanceof Element ? target.closest<SVGElement>('[data-key]') : null;
    if (!el) {
      setPicked(null);
      return;
    }
    const { key: k = '', label = '', go = '' } = el.dataset;
    setPicked((p) => (p?.key === k ? null : { key: k, label, go }));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    pick(e.target);
  };

  const away = awayLines(state, now);
  // A bubble or two over someone, once a visit (3.19.0).
  const bubbles = useMemo(() => yardBubbles(state, model, visit), [visit, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section aria-label="The yard">
      <div className="yard-stage">
        <div ref={box} className="yard-scene" data-tour="yard" onClick={(e: MouseEvent) => pick(e.target)} onKeyDown={onKey} dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="yard-bubbles" aria-live="polite">
          {bubbles.map((b) => (
            <p
              key={`${b.id}:${b.text}`}
              className="yard-bubble"
              style={{ ['--x' as string]: b.x, left: `${b.x}%`, top: `${b.y}%`, animationDelay: `${b.at}s`, animationDuration: `${BUBBLE_SECONDS}s` }}
            >
              {b.text}
            </p>
          ))}
        </div>
      </div>
      <div className="yard-caption" role="status">
        {picked ? (
          <>
            <p>{picked.label}</p>
            {picked.key.startsWith('a:') ? (
              <button type="button" className="btn btn-small" onClick={() => document.getElementById('animals')?.scrollIntoView({ behavior: 'smooth' })}>
                See the animals
              </button>
            ) : (
              <button type="button" className="btn btn-small" onClick={() => navigate(parseRoute(picked.go))}>
                {picked.key.startsWith('s:') ? 'Open their sheet' : picked.key === 'trader' ? 'See the offer' : 'Open'}
              </button>
            )}
          </>
        ) : null}
      </div>
      {away.length > 0 && (
        <div className="panel">
          <h3 className="panel-title">Out in the Reach</h3>
          {away.map((line) => (
            <p key={line} className="panel-help">
              {line}
            </p>
          ))}
        </div>
      )}
      <Animals state={state} />
    </section>
  );
}

/** What can arrive at the gate while the yard is watched: the trader, and people asking to join. */
function arrivalKeys(model: ReturnType<typeof yardModel>): string[] {
  return [...(model.trader ? ['trader'] : []), ...model.people.filter((p) => p.place.kind === 'gate').map((p) => `s:${p.id}`)];
}

/** The guild's animals (§9.7): what each does, and who looks after it. */
function Animals({ state }: { state: GameState }) {
  const { act, error } = useAction();
  const rows = animalRows(state);
  if (rows.length === 0) return null;
  return (
    <div className="panel" id="animals">
      <h3 className="panel-title">Animals</h3>
      <ul className="animal-list">
        {rows.map((r) => (
          <li key={r.id} className="animal">
            <p className="animal-title">{r.title}</p>
            <p className="panel-help">{r.description}</p>
            <p>{r.effect}</p>
            <label className="field select-field">
              Looked after by
              <select value={r.keeperId ?? ''} onChange={(e) => act((s) => setKeeper(s, r.id, e.target.value, dayAt(s, Date.now())))}>
                {!r.keeperId && <option value="">Nobody</option>}
                {r.keepers.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
