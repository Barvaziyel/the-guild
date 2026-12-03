import {
  acceptOffer,
  dayAt,
  declineOffer,
  keepProblem,
  keepStray,
  sendOffStray,
  offerProblem,
  type DepotSummary,
  type GameState,
  isOpen,
} from '../../engine/index.ts';
import { DilemmaCard } from '../components/DilemmaCard.tsx';
import { WantsCard } from '../components/WantsCard.tsx';
import { CharacterCard } from '../components/CharacterCard.tsx';
import { SeasonCard } from '../components/SeasonCard.tsx';
import { RadioCalls } from '../components/RadioCard.tsx';
import { FightCalls } from '../components/FightCard.tsx';
import { RaidCard } from '../components/RaidCard.tsx';
import { WarbandCard } from '../components/WarbandCard.tsx';
import { Projects } from '../components/Projects.tsx';
import { Portrait } from '../components/Portrait.tsx';
import { navigate, useAction, useMarkSeen, usePrefs, useSeen } from '../hooks.ts';
import { dots, foodStrait, latestNews, seeFood, seeNews, seeWants, todayReasons } from '../attention-view.ts';
import { tourStep } from '../tour.ts';
import { DEPOT_TABS, type DepotTab } from '../route.ts';
import { Yard } from '../components/Yard.tsx';
import { Corners } from '../components/Corners.tsx';
import { StoryCard } from '../components/StoryCard.tsx';
import { activeRuns, backIn, joinNames, runCrewNames } from '../runs-view.ts';
import { outpostRows } from '../outposts-view.ts';
import { projectNote } from '../projects-view.ts';
import { vulturesShort } from '../vultures-view.ts';
import { bedsLine, buildingRows, depotNews, foodWarning, homeCounts, offerView, summaryChips, summaryTitle, summaryWarnings, type BuildingRow } from '../depot-view.ts';
import { EMPTY_DEPOT } from '../haven-view.ts';
import { callCard } from '../rescue-view.ts';
import { strayRows } from '../animals-view.ts';
import { ItemIcon } from '../components/Art.tsx';
import { Chips } from '../components/Glyph.tsx';

interface Props {
  state: GameState;
  now: number;
  tab: DepotTab;
  away: DepotSummary | null;
  onDismissAway: () => void;
}

const TAB_LABELS: Record<DepotTab, string> = { yard: 'Yard', today: 'Today', buildings: 'Buildings', projects: 'Projects', news: 'News' };

export function Depot({ state, now, tab, away, onDismissAway }: Props) {
  const counts = homeCounts(state);
  const seen = useSeen(state);
  const touring = tourStep(usePrefs().tour) !== undefined;
  const marks = dots(state, now, seen, { touring }).depot;
  // Opening the News tab reads the news.
  useMarkSeen(state, (st, s) => (tab === 'news' ? seeNews(st, s) : s), [tab, latestNews(state)]);
  useMarkSeen(state, (st, s) => (tab === 'today' ? seeWants(st, s) : s), [tab, (state.wants ?? []).map((w) => w.id).join()]);
  useMarkSeen(state, (st, s) => (tab === 'today' ? seeFood(st, s) : s), [tab, foodStrait(state)]);

  return (
    <section aria-labelledby="depot-title">
      <div className="screen-head">
        <h2 id="depot-title" className="screen-title">
          The Depot
        </h2>
        {state.haven?.road ? (
          <p className="screen-sub">{EMPTY_DEPOT}</p>
        ) : (
          <p className="screen-sub">
            {counts.home} at home{counts.out > 0 ? `, ${counts.out} out` : ''}
            {counts.outposts > 0 ? `, ${counts.outposts} at ${state.outposts.length === 1 ? 'the outpost' : 'outposts'}` : ''}. {bedsLine(state)}
            {state.depot.hungry ? ' The rations have run out.' : ''}
          </p>
        )}
        {state.vultures.arrived && (
          <button type="button" className="head-link vulture-standing" onClick={() => navigate({ screen: 'vultures' })}>
            {vulturesShort(state)} <span aria-hidden="true">&rsaquo;</span>
          </button>
        )}
      </div>

      <div className="sheet-tabs depot-tabs" role="tablist" aria-label="Depot">
        {DEPOT_TABS.filter((t) => t !== 'projects' || isOpen(state, 'projects')).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`depot-tab-${t}`}
            aria-selected={t === tab}
            aria-controls="depot-panel"
            className="sheet-tab"
            onClick={() => navigate(t === 'yard' ? { screen: 'depot' } : { screen: 'depot', tab: t }, { replace: true, keepScroll: true })}
          >
            {TAB_LABELS[t]}
            {marks[t] && t !== tab && <span className="dot" aria-label=", something new" />}
          </button>
        ))}
      </div>

      <div id="depot-panel" role="tabpanel" aria-labelledby={`depot-tab-${tab}`}>
        {tab === 'today' && <Today state={state} now={now} away={away} onDismissAway={onDismissAway} />}
        {tab === 'yard' && (
          <>
            {away && away.days > 0 && <AwayNote state={state} summary={away} onDismiss={onDismissAway} />}
            <StoryCard state={state} />
            <Yard state={state} now={now} />
            <SeasonCard state={state} now={now} />
            <CharacterCard state={state} />
            <Corners state={state} now={now} />
          </>
        )}
        {tab === 'buildings' && <Buildings state={state} />}
        {tab === 'projects' && <Projects state={state} />}
        {tab === 'news' && <News state={state} limit={60} />}
      </div>
    </section>
  );
}

/** What needs a look: the note from while you were away, food, traders, crews out, the gate, the gear. */
function Today({ state, now, away, onDismissAway }: Omit<Props, 'tab'>) {
  const counts = homeCounts(state);
  const out = activeRuns(state);
  const outposts = outpostRows(state);
  const atGate = state.depot.recruits.length;
  const food = foodWarning(state);
  const project = projectNote(state);

  return (
    <>
      <RaidCard state={state} now={now} />
      <WarbandCard state={state} now={now} />
      <FightCalls state={state} now={now} />
      <RadioCalls state={state} now={now} />
      <DilemmaCard state={state} now={now} />
      <CallForHelp state={state} now={now} />
      <WantsCard state={state} now={now} />
      {away && away.days > 0 && <AwayNote state={state} summary={away} onDismiss={onDismissAway} />}

      {food && (
        <div className="panel food-warning" role="status">
          <h3 className="panel-title">Food</h3>
          <p>{food}</p>
        </div>
      )}

      {state.depot.offers.length > 0 && <Offers state={state} />}

      {project && (
        <div className="panel">
          <h3 className="panel-title">Project</h3>
          <button type="button" className="link-row" onClick={() => navigate({ screen: 'depot', tab: 'projects' }, { replace: true })}>
            {project}
          </button>
        </div>
      )}

      {(out.length > 0 || outposts.length > 0) && (
        <div className="panel">
          <h3 className="panel-title">Out in the Reach</h3>
          <ul className="out-list">
            {out.map((run) => (
              <li key={run.id}>
                <button type="button" className="link-row" onClick={() => navigate({ screen: 'run', id: run.id })}>
                  {joinNames(runCrewNames(run))}: {backIn(run, now)}.
                </button>
              </li>
            ))}
            {outposts.map((o) => (
              <li key={o.id}>
                <button type="button" className={`link-row${o.damaged ? ' is-warning' : ''}`} onClick={() => navigate({ screen: 'reach', id: o.id, tab: 'outpost' })}>
                  {o.text}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(atGate > 0 || strayRows(state, now).length > 0) && (
        <div className="panel">
          <h3 className="panel-title">At the gate</h3>
          {atGate > 0 && (
            <button type="button" className="btn gate-button" onClick={() => navigate({ screen: 'recruits' })}>
              {atGate === 1 ? 'Someone wants to join' : `${atGate} want to join`}
              {counts.beds >= counts.cap && <span className="gate-full"> · no bed free</span>}
            </button>
          )}
          <Strays state={state} now={now} />
        </div>
      )}
      {todayReasons(state, now).length === 0 && out.length === 0 && outposts.length === 0 && !project && (!away || away.days === 0) && <p className="empty quiet-day">All quiet.</p>}
    </>
  );
}

/** Someone calling for help over the radio (§10.1): who, where, and until when. */
function CallForHelp({ state, now }: { state: GameState; now: number }) {
  const card = callCard(state, now);
  if (!card) return null;
  return (
    <div className="panel call-card" role="status">
      <h3 className="panel-title">A call for help</h3>
      <div className="call-body">
        <Portrait survivor={card.person} size={64} decorative />
        <p>{card.text}</p>
      </div>
      <p className="panel-help">{card.when}</p>
      {card.runId ? (
        <button type="button" className="btn btn-small" onClick={() => navigate({ screen: 'run', id: card.runId! })}>
          Follow the run
        </button>
      ) : (
        <button type="button" className="btn" onClick={() => navigate({ screen: 'plan', locationId: card.locationId })}>
          Plan a rescue
        </button>
      )}
    </div>
  );
}

/** Animals at the gate (§9.7): keep them or send them off. */
function Strays({ state, now }: { state: GameState; now: number }) {
  const { act, error } = useAction();
  const rows = strayRows(state, now);
  if (rows.length === 0) return null;
  return (
    <ul className="stray-list">
      {rows.map((r) => {
        const problem = keepProblem(state, r.id);
        return (
          <li key={r.id} className="stray">
            <p className="stray-title">{r.title}</p>
            <p>{r.text}</p>
            <p className="panel-help">
              {r.effect} {r.leaves}
            </p>
            <div className="btn-row">
              <button type="button" className="btn btn-small" disabled={problem !== undefined} onClick={() => act((s) => void keepStray(s, r.id, dayAt(s, Date.now())))}>
                Keep it
              </button>
              <button type="button" className="btn btn-small btn-quiet" onClick={() => act((s) => sendOffStray(s, r.id, dayAt(s, Date.now())))}>
                Send it off
              </button>
            </div>
            {problem && <p className="panel-help">{problem}</p>}
          </li>
        );
      })}
      {error && <p className="error">{error}</p>}
    </ul>
  );
}

function Buildings({ state }: { state: GameState }) {
  const rows = buildingRows(state);
  const built = rows.filter((r) => r.built);
  const unbuilt = rows.filter((r) => !r.built);
  return (
    <>
      <div className="panel" data-tour="buildings">
        <h3 className="panel-title">Built</h3>
        <ul className="buildings">
          {built.map((r) => (
            <BuildingCard key={r.id} row={r} />
          ))}
        </ul>
      </div>
      {unbuilt.length > 0 && (
        <div className="panel" data-tour="to-build">
          <h3 className="panel-title">Still to build</h3>
          <ul className="buildings">
            {unbuilt.map((r) => (
              <BuildingCard key={r.id} row={r} />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function BuildingCard({ row: r }: { row: BuildingRow }) {
  return (
    <li>
      <button type="button" className={`building-card${r.built ? '' : ' is-unbuilt'}`} onClick={() => navigate({ screen: 'building', id: r.id })}>
        <span className="building-head">
          <span className="building-name">{r.name}</span>
          <span className="building-level">{r.built ? `Level ${r.level}` : r.next && <Chips chips={r.next.costChips} />}</span>
        </span>
        {r.built && r.statusChips.length > 0 ? (
          <span className="building-status" aria-label={r.status}>
            <Chips chips={[...r.statusChips, ...(r.upkeepChip ? [r.upkeepChip] : [])]} />
          </span>
        ) : (
          <span className="building-status">{r.built ? r.status : r.next?.effect}</span>
        )}
        {r.slots > 0 && (
          <span className="building-workers" aria-label={`${r.workers.length} of ${r.slots} ${r.slots === 1 ? 'post' : 'posts'} filled`}>
            {r.workers.map((s) => (
              <Portrait key={s.id} survivor={s} size={32} decorative />
            ))}
            {Array.from({ length: Math.max(0, r.slots - r.workers.length) }, (_, i) => (
              <span key={i} className="empty-post" aria-hidden="true" />
            ))}
          </span>
        )}
      </button>
    </li>
  );
}

function AwayNote({ state, summary, onDismiss }: { state: GameState; summary: DepotSummary; onDismiss: () => void }) {
  const news = summary.news.filter((n) => !n.tags?.includes('run'));
  return (
    <div className="panel away-note" role="status">
      <h3 className="panel-title">{summaryTitle(summary)}</h3>
      <Chips chips={summaryChips(summary)} className="away-chips" />
      {summaryWarnings(summary, state).map((line) => (
        <p key={line} className="away-warning">
          {line}
        </p>
      ))}
      {news.length > 0 && (
        <ul className="away-news">
          {news.slice(-6).map((n, i) => (
            <li key={i}>
              <span className="news-day">Day {n.day}</span> {n.text}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-small" onClick={onDismiss}>
        Got it
      </button>
    </div>
  );
}

function Offers({ state }: { state: GameState }) {
  const { act, error } = useAction();
  const day = dayAt(state, Date.now());
  return (
    <div className="panel offers">
      <h3 className="panel-title">A trader at the gate</h3>
      {state.depot.offers.map((o) => {
        const problem = offerProblem(state, o.id);
        const v = offerView(state, o, day);
        return (
          <div key={o.id} className="offer">
            <p className="offer-who">
              {v.who}. {v.leaves}
            </p>
            <div className="offer-deal">
              <div className="offer-side">
                <span className="offer-label">You give</span>
                {v.give.map((g) => (
                  <span key={g.text} className="offer-what">
                    {g.text}
                    <span className="offer-note">{g.have}</span>
                  </span>
                ))}
              </div>
              <span className="offer-arrow" aria-hidden="true">
                &rarr;
              </span>
              <div className="offer-side">
                <span className="offer-label">You get</span>
                {o.item && <ItemIcon defId={o.item.defId} quality={o.item.quality} />}
                {v.get.map((g) => (
                  <span key={g.text} className="offer-what">
                    {g.text}
                    {g.detail && <span className="offer-note">{g.detail}</span>}
                  </span>
                ))}
              </div>
            </div>
            {v.compare && <p className="panel-help offer-compare">{v.compare}</p>}
            {problem && <p className="field-error">{problem}</p>}
            <div className="btn-row">
              <button type="button" className="btn btn-primary btn-small" disabled={problem !== undefined} onClick={() => act((s) => acceptOffer(s, o.id, dayAt(s, Date.now())))}>
                Trade
              </button>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => act((s) => declineOffer(s, o.id))}>
                Send them on
              </button>
            </div>
          </div>
        );
      })}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/** The latest Depot news; `more` adds a way to the News tab. */
function News({ state, limit }: { state: GameState; limit: number }) {
  const news = depotNews(state, limit);
  if (news.length === 0) return <p className="empty">Nothing has happened at the Depot yet.</p>;
  return (
    <div className="panel">
      <h3 className="panel-title">Depot news</h3>
      <ul className="news">
        {news.map((n, i) => (
          <li key={i}>
            <span className="news-day">Day {n.day}</span> {n.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
