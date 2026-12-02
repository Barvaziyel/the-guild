import { useEffect, useMemo, useState } from 'react';
import { buyCaravan, havenNew, havenWaits, sawHavenRoad, seenHaven, setOutForHaven, workOutClue, type GameState } from '../../engine/index.ts';
import { aheadSketchSvg } from '../../scene/index.ts';
import { journalAhead } from '../broadcast-view.ts';
import { FollowSignal } from '../components/FollowSignal.tsx';
import { HavenFindNote } from '../components/HavenFind.tsx';
import { Sheet } from '../components/Sheet.tsx';
import { HEARD_SHOWN, havenView, roadEastView, roadPoints, roadView, smoothPath, type HavenLeadView, type RoadEastView, type RoadView } from '../haven-view.ts';
import { navigate, useAction, useServices } from '../hooks.ts';
import { HAVEN_TABS, type HavenTab } from '../route.ts';

const TAB_LABELS: Record<HavenTab, string> = { leads: 'Leads', found: 'Found', heard: 'Heard' };

/**
 * Haven (§9.11), a tab of its own once the broadcast is heard: the guild's
 * notebook on it (Aviel, 2026-11-16: organized, and looking like handwriting).
 * The road from the Depot fills in as clues are found; under it, the leads
 * with what they know, the clues found as scraps of paper, and what was heard.
 */
export function Haven({ state, tab }: { state: GameState; tab: HavenTab }) {
  const { act, error } = useAction();
  // The road east's own, so its errors show on its card.
  const going = useAction();
  // What the player had seen on opening it: anything after shows as new while they're here.
  const [seen] = useState(() => state.haven?.seen ?? { found: 0, heard: 0 });
  const view = useMemo(() => havenView(state, seen), [state, seen]);
  const road = useMemo(() => roadView(state), [state]);
  const east = useMemo(() => roadEastView(state), [state]);
  // The find open in the sheet: tapped on the Found page, or a building's clue just worked out.
  const [readingId, setReadingId] = useState<string | undefined>(undefined);
  const reading = readingId ? view?.found.find((f) => f.id === readingId) : undefined;
  const [older, setOlder] = useState(false);
  const fresh = havenNew(state);
  useEffect(() => {
    if (fresh > 0) act((s) => seenHaven(s));
  }, [fresh, act]);
  // The first look since the broadcast (3.17.0): the road inks itself in and the goal is stamped on it, once.
  const [first] = useState(() => state.haven?.firstLook === true);
  const { sound } = useServices();
  useEffect(() => {
    if (!first) return;
    act((s) => sawHavenRoad(s));
    sound.play({ id: 'pen_scratch', gain: 0.8, delay: 0.15 });
    sound.play({ id: 'stamp', delay: 1.75 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);
  if (!view || !road) return <p className="empty">Nobody here has heard of Haven yet.</p>;
  const waits = havenWaits(state);
  const newFound = view.found.filter((f) => f.isNew).length;
  const newHeard = view.heard.filter((h) => h.isNew).length;
  const counts: Record<HavenTab, number> = { leads: view.leads.length, found: view.found.length, heard: view.heard.length };
  const heard = older ? view.heard : view.heard.slice(0, HEARD_SHOWN);

  return (
    <section aria-labelledby="haven-title" className="haven">
      <div className="screen-head">
        <h2 id="haven-title" className="screen-title">
          Haven
        </h2>
        <p className="screen-sub">{view.since}</p>
      </div>

      <Road road={road} first={first} />
      {view.radioOff ? (
        <p className="haven-radio">{view.radioOff}</p>
      ) : (
        <p className="haven-radio">
          <span>On the radio, every hour:</span> “{view.broadcast}”
        </p>
      )}
      {east && (
        <RoadEast
          east={east}
          error={going.error}
          onCaravan={() => going.act((s) => buyCaravan(s, Date.now()))}
          onGo={() => {
            let id: string | undefined;
            going.act((s) => {
              id = setOutForHaven(s, Date.now()).id;
            });
            if (id) navigate({ screen: 'run', id });
          }}
        />
      )}

      {waits ? (
        <HavenWaits state={state} />
      ) : (
        <>
          <div className="sheet-tabs" role="tablist" aria-label="Haven">
            {HAVEN_TABS.map((t) => {
              const isNew = (t === 'found' && newFound > 0) || (t === 'heard' && newHeard > 0);
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  id={`haven-tab-${t}`}
                  aria-selected={t === tab}
                  aria-controls="haven-panel"
                  className="sheet-tab"
                  onClick={() => navigate(t === 'leads' ? { screen: 'haven' } : { screen: 'haven', tab: t }, { replace: true, keepScroll: true })}
                >
                  {TAB_LABELS[t]} <span className="haven-count">{counts[t]}</span>
                  {isNew && <span className="haven-dot" aria-label=", something new" />}
                </button>
              );
            })}
          </div>

          <div id="haven-panel" role="tabpanel" aria-labelledby={`haven-tab-${tab}`}>
            {tab === 'leads' && (
              <>
                <section className="haven-page" aria-labelledby="haven-known">
                  <h3 id="haven-known" className="haven-hand-title">
                    What we know
                  </h3>
                  {view.known.length === 0 ? (
                    <p className="haven-hand">Only the broadcast so far. The leads are where to start.</p>
                  ) : (
                    <ul className="haven-known">
                      {view.known.map((k) => (
                        <li key={k}>{k}</li>
                      ))}
                    </ul>
                  )}
                  {view.road && <p className="haven-road-open">{view.road}</p>}
                </section>
                {view.leads.length === 0 ? (
                  <p className="empty">Every lead has been followed.</p>
                ) : (
                  <ul className="haven-cards" aria-label="Leads">
                    {view.leads.map((l) => (
                      <Lead
                        key={l.id}
                        lead={l}
                        onWorkOut={() => {
                          // Show what it was right away, the way a run's report does (2.9.1).
                          act((s) => void workOutClue(s, l.id, Date.now()));
                          setReadingId(l.id);
                        }}
                      />
                    ))}
                  </ul>
                )}
                {view.hidden && <p className="haven-hidden">{view.hidden}</p>}
                {error && <p className="field-error">{error}</p>}
              </>
            )}

            {tab === 'found' &&
              (view.found.length === 0 ? (
                <p className="empty">Nothing found yet. Follow a lead: any run there might turn it up.</p>
              ) : (
                <ul className="haven-scraps">
                  {view.found.map((f) => (
                    <li key={f.id}>
                      <button type="button" className="haven-scrap" onClick={() => setReadingId(f.id)}>
                        {f.isNew && <span className="haven-scrap-new">new</span>}
                        <span className="haven-scrap-title">{f.title}</span>
                        <span className="haven-scrap-line">{f.line}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === 'heard' &&
              (view.heard.length === 0 ? (
                <p className="empty">Nothing heard yet. Word comes from all over: crews on the road, people at the gate, traders, the radio.</p>
              ) : (
                <section className="haven-page" aria-label="Heard">
                  <ul className="haven-heard-list">
                    {heard.map((h, k) => (
                      <li key={k} className="haven-heard">
                        <p className="haven-hand">{h.text}</p>
                        <p className="haven-heard-line">
                          {h.isNew && <span className="haven-new">New</span>}
                          {h.line}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {view.heard.length > HEARD_SHOWN && (
                    <button type="button" className="btn-paper" onClick={() => setOlder(!older)}>
                      {older ? 'Fewer' : `Older (${view.heard.length - HEARD_SHOWN})`}
                    </button>
                  )}
                </section>
              ))}
          </div>
        </>
      )}

      <Sheet open={!!reading} title={reading?.title ?? ''} onClose={() => setReadingId(undefined)}>
        {reading && <HavenFindNote find={reading} />}
      </Sheet>
    </section>
  );
}

/**
 * The road east (§9.12): getting everyone ready to go, the guild on the road,
 * or how it ended. A sheet of paper pinned over the notebook, in rust: the one
 * thing on the tab that's an action rather than a note.
 */
function RoadEast({ east, error, onCaravan, onGo }: { east: RoadEastView; error: string | null; onCaravan: () => void; onGo: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <section className={`haven-east is-${east.stage}`} aria-labelledby="haven-east-title" data-tour="haven-east">
      <h3 id="haven-east-title" className="haven-east-title">
        {east.title}
      </h3>
      {east.lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {east.seats && <p className="haven-east-seats">{east.seats}</p>}
      {east.caravan && (
        <div className="haven-east-caravan">
          <button type="button" className="btn-paper" disabled={!!east.caravan.problem} onClick={onCaravan}>
            {east.caravan.label} <span className="haven-east-cost">{east.caravan.cost}</span>
          </button>
          {east.caravan.problem && <p className="haven-east-problem">{east.caravan.problem}</p>}
        </div>
      )}
      {east.warnings.length > 0 && (
        <ul className="haven-east-warn" aria-label="Before they go">
          {east.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {east.problems.length > 0 && (
        <ul className="haven-east-problems" aria-label="What stops them now">
          {east.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {east.go &&
        (asking ? (
          <div className="haven-east-confirm" role="group" aria-label={east.go.label}>
            <p>{east.go.confirm}</p>
            <div className="haven-east-buttons">
              <button
                type="button"
                className="btn-paper is-primary"
                onClick={() => {
                  setAsking(false);
                  onGo();
                }}
              >
                Set out
              </button>
              <button type="button" className="btn-paper" onClick={() => setAsking(false)}>
                Not yet
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn-paper is-primary" onClick={() => setAsking(true)}>
            {east.go.label}
          </button>
        ))}
      {east.runId && (
        <button type="button" className="btn-paper" onClick={() => navigate({ screen: 'run', id: east.runId! })}>
          See the road
        </button>
      )}
      {error && <p className="field-error">{error}</p>}
    </section>
  );
}

/** The road from the Depot to Haven, drawn by hand: inked as far as the clues go, pencilled after. */
function Road({ road, first }: { road: RoadView; first: boolean }) {
  const pts = roadPoints(road.total);
  const done = pts.slice(0, road.found + 1);
  const ahead = pts.slice(road.found);
  const end = pts[pts.length - 1]!;
  const start = pts[0]!;
  return (
    <figure className={first ? 'haven-map is-first' : 'haven-map'}>
      <svg viewBox="0 0 340 120" role="img" aria-label={`The road from the Depot to ${road.end.replace('?', '')}: ${road.line}`}>
        {/* The first look (3.17.0): the whole road drawn in, start to end, through a mask that's inked along it. */}
        {first && (
          <mask id="haven-ink" maskUnits="userSpaceOnUse" x="0" y="0" width="340" height="120">
            <path className="haven-ink" d={smoothPath(pts)} pathLength={100} />
          </mask>
        )}
        <g mask={first ? 'url(#haven-ink)' : undefined}>
          <path className="haven-map-ahead" d={smoothPath(ahead)} />
          {road.found > 0 && <path className="haven-map-done" d={smoothPath(done)} />}
        </g>
        {road.stops.map((s, i) => {
          const p = pts[i + 1]!;
          // On the first look each stop comes up as the ink reaches it.
          const style = first ? { animationDelay: `${0.25 + ((i + 1) / (pts.length - 1)) * 1.1}s` } : undefined;
          return s === 'found' ? (
            <circle key={i} className="haven-stop is-found" cx={p.x} cy={p.y} r={4.5} style={style} />
          ) : s === 'open' ? (
            <circle key={i} className="haven-stop is-open" cx={p.x} cy={p.y} r={5} style={style} />
          ) : (
            <circle key={i} className="haven-stop is-unknown" cx={p.x} cy={p.y} r={2.2} style={style} />
          );
        })}
        <rect className="haven-map-depot" x={start.x - 7} y={start.y - 7} width={14} height={14} />
        <text className="haven-map-label" x={start.x - 10} y={start.y + 24}>
          the Depot
        </text>
        <circle className={`haven-map-end${road.roadOpen ? ' is-open' : ''}`} cx={end.x} cy={end.y} r={9} />
        <text className="haven-map-label is-end" x={end.x + 12} y={end.y - 14} textAnchor="end">
          {road.end}
        </text>
      </svg>
      {first && (
        <p className="haven-goal" aria-live="polite">
          <span>Find Haven.</span>
        </p>
      )}
      <figcaption className="haven-map-foot">
        <span className="haven-map-key" aria-hidden="true">
          <span>
            <i className="is-found" />
            found
          </span>
          <span>
            <i className="is-open" />a lead
          </span>
        </span>
        <span className="haven-map-line">{road.line}</span>
      </figcaption>
    </figure>
  );
}

function Lead({ lead, onWorkOut }: { lead: HavenLeadView; onWorkOut: () => void }) {
  return (
    <li className={`haven-card${lead.action ? ' is-ready' : ''}`}>
      <p className="haven-card-where">{lead.where}</p>
      <h4 className="haven-card-title">{lead.title}</h4>
      {lead.from && <p className="haven-card-from">{lead.from}</p>}
      <p className="haven-card-lead">{lead.lead}</p>
      {lead.note && <p className="haven-card-note">{lead.note}</p>}
      {lead.action ? (
        <button type="button" className="btn-paper is-primary" onClick={onWorkOut}>
          {lead.action}
        </button>
      ) : lead.go ? (
        <button type="button" className="btn-paper" onClick={() => navigate(lead.go!.to)}>
          {lead.go.label}
        </button>
      ) : null}
    </li>
  );
}

/**
 * Haven waits for the unlock (§16, 3.26.0): what lies ahead, sketched on a scrap of the page, and *Follow the signal*.
 * Nothing more of Haven comes until then; the Depot and its runs go on.
 */
function HavenWaits({ state }: { state: GameState }) {
  return (
    <section className="haven-waits" aria-labelledby="haven-waits-title">
      <h3 id="haven-waits-title" className="haven-hand-title">
        Nobody has gone after it yet.
      </h3>
      <ul className="road-page-ahead haven-waits-ahead" aria-label="What lies ahead">
        {journalAhead().map((a, k) => (
          <li key={a.id} className="road-page-ahead-item" style={{ animationDelay: `${0.2 + k * 0.12}s` }}>
            <span dangerouslySetInnerHTML={{ __html: aheadSketchSvg(a.id) }} />
            <span className="road-page-ahead-label">{a.label}</span>
          </li>
        ))}
      </ul>
      <div className="haven-waits-foot">
        <FollowSignal state={state} onOpen={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
      </div>
    </section>
  );
}
