import type { GameState } from '../../engine/index.ts';
import { navigate } from '../hooks.ts';
import { wantRows } from '../wants-view.ts';
import { Portrait } from './Portrait.tsx';

/** What people want (3.19.0), at the top of the yard: each with a portrait, until when, and where to see to it. */
export function WantsCard({ state, now }: { state: GameState; now: number }) {
  const rows = wantRows(state, now);
  if (rows.length === 0) return null;
  return (
    <div className="panel wants-card" role="status">
      <h3 className="panel-title">Wanted</h3>
      <ul className="wants-list">
        {rows.map((r) => {
          const s = state.survivors.find((x) => x.id === r.who);
          return (
            <li key={r.id} className="wants-row">
              {s && (
                <button type="button" className="wants-face" aria-label={`${r.name}'s sheet`} onClick={() => navigate({ screen: 'survivor', id: r.who, tab: 'stats' })}>
                  <Portrait survivor={s} size={44} />
                </button>
              )}
              <div className="wants-text">
                <p>
                  <strong>{r.name}</strong> {r.text}
                </p>
                <p className="wants-until">{r.until}</p>
              </div>
              {r.go && (
                <button type="button" className="btn btn-small" onClick={() => navigate(r.go!.to)}>
                  {r.go.label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
