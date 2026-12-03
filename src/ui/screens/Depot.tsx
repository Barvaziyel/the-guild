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
  storyStep,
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
import { dots, foodStrait, latestNews, newLeanings, seeFood, seeNews, seeStory, seeWants } from '../attention-view.ts';
import { nowRows, nowSheetTitle, type NowKey } from '../now-view.ts';
import { characterName } from '../character-view.ts';
import { cornersTab } from '../corners-view.ts';
import type { GlyphName } from '../glyphs.ts';
import { Sheet } from '../components/Sheet.tsx';
import { useEffect, useState } from 'react';
import { tourStep } from '../tour.ts';
import { DEPOT_TABS, type DepotTab } from '../route.ts';
import { Animals, Yard } from '../components/Yard.tsx';
import { Corners } from '../components/Corners.tsx';
import { StoryCard } from '../components/StoryCard.tsx';
import { vulturesShort } from '../vultures-view.ts';
import { bedsLine, buildingRows, depotNews, foodWarning, homeCounts, offerView, summaryChips, summaryTitle, summaryWarnings, type BuildingRow } from '../depot-view.ts';
import { EMPTY_DEPOT } from '../haven-view.ts';
import { callCard } from '../rescue-view.ts';
import { animalsTab, strayRows } from '../animals-view.ts';
import { ItemIcon } from '../components/Art.tsx';
import { Chips, Glyph } from '../components/Glyph.tsx';

interface Props {
  state: GameState;
  now: number;
  tab: DepotTab;
  away: DepotSummary | null;
  onDismissAway: () => void;
}

const TAB_LABELS: Record<DepotTab, string> = { yard: 'Yard', now: 'Now', buildings: 'Build', projects: 'Projects', animals: 'Animals', corners: 'Corners', news: 'News' };
const TAB_GLYPHS: Record<DepotTab, GlyphName> = { yard: 'home', now: 'bell', buildings: 'hammer', projects: 'plan', animals: 'paw', corners: 'search', news: 'news' };

/**
 * The Depot (3.34.0; Aviel, 2026-12-03: "the yard should only be the yard ... everything needs its own tab ... each tab
 * minimal"): small tabs, each a picture and a word; the Yard is the drawing and the season; what kind of Depot it is
 * a tag in the head; and the days that passed come up in a sheet on opening.
 */
export function Depot({ state, now, tab, away, onDismissAway }: Props) {
  const counts = homeCounts(state);
  const seen = useSeen(state);
  const touring = tourStep(usePrefs().tour) !== undefined;
  const marks = dots(state, now, seen, { touring }).depot;
  const [character, setCharacter] = useState(false);
  // Opening the News tab reads the news; the Now tab shows the wants, the food and the week's step.
  useMarkSeen(state, (st, s) => (tab === 'news' ? seeNews(st, s) : s), [tab, latestNews(state)]);
  useMarkSeen(state, (st, s) => (tab === 'now' ? seeWants(st, s) : s), [tab, (state.wants ?? []).map((w) => w.id).join()]);
  useMarkSeen(state, (st, s) => (tab === 'now' ? seeFood(st, s) : s), [tab, foodStrait(state)]);
  useMarkSeen(state, (st, s) => (tab === 'now' && !touring ? seeStory(st, s) : s), [tab, touring, storyStep(state)?.id]);
  const shown = (t: DepotTab): boolean => {
    if (t === tab) return true;
    if (t === 'projects') return isOpen(state, 'projects');
    if (t === 'animals') return animalsTab(state, now);
    if (t === 'corners') return cornersTab(state);
    return true;
  };
  const known = characterName(state);
  const leaning = newLeanings(state, seen).length > 0;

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
        <div className="head-links">
          {known && (
            <button type="button" className="head-link character-tag" data-tour="character" onClick={() => setCharacter(true)}>
              {known} <span aria-hidden="true">&rsaquo;</span>
              {leaning && <span className="dot" aria-label=", something new" />}
            </button>
          )}
          {state.vultures.arrived && (
            <button type="button" className="head-link vulture-standing" onClick={() => navigate({ screen: 'vultures' })}>
              {vulturesShort(state)} <span aria-hidden="true">&rsaquo;</span>
            </button>
          )}
        </div>
      </div>

      <div className="sheet-tabs depot-tabs" role="tablist" aria-label="Depot">
        {DEPOT_TABS.filter(shown).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`depot-tab-${t}`}
            aria-selected={t === tab}
            aria-controls="depot-panel"
            className="sheet-tab depot-tab"
            onClick={() => navigate(t === 'yard' ? { screen: 'depot' } : { screen: 'depot', tab: t }, { replace: true, keepScroll: true })}
          >
            <Glyph name={TAB_GLYPHS[t]} className="depot-tab-glyph" />
            <span className="depot-tab-label">{TAB_LABELS[t]}</span>
            {marks[t] && t !== tab && <span className="dot" aria-label=", something new" />}
          </button>
        ))}
      </div>

      <div id="depot-panel" role="tabpanel" aria-labelledby={`depot-tab-${tab}`}>
        {tab === 'yard' && (
          <>
            <Yard state={state} now={now} />
            <SeasonCard state={state} now={now} />
          </>
        )}
        {tab === 'now' && <Now state={state} now={now} touring={touring} />}
        {tab === 'buildings' && <Buildings state={state} />}
        {tab === 'projects' && <Projects state={state} />}
        {tab === 'animals' && (
          <>
            {strayRows(state, now).length > 0 && (
              <div className="panel">
                <h3 className="panel-title">At the gate</h3>
                <Strays state={state} now={now} />
              </div>
            )}
            <Animals state={state} />
          </>
        )}
        {tab === 'corners' && <Corners state={state} now={now} />}
        {tab === 'news' && <News state={state} limit={60} />}
      </div>

      <Sheet open={character} title="What the road says" onClose={() => setCharacter(false)}>
        {character && <CharacterCard state={state} />}
      </Sheet>
      {away && away.days > 0 && !touring && (
        <Sheet open title={summaryTitle(away)} onClose={onDismissAway}>
          <AwayNote state={state} summary={away} onDismiss={onDismissAway} />
        </Sheet>
      )}
    </section>
  );
}

/** Rows whose card shows what came of an answer: the sheet stays open on it after the row has gone. */
const LINGERS = (key: NowKey): boolean => key === 'dilemma' || key.startsWith('radio:') || key === 'story';

/**
 * What's waiting (3.34.0, Today's until then: "kind of useless", Aviel), a row each; a tap opens its whole card in a
 * sheet. Nothing waiting is one line.
 */
function Now({ state, now, touring }: { state: GameState; now: number; touring: boolean }) {
  const seen = useSeen(state);
  const rows = nowRows(state, now, seen, { touring });
  const [open, setOpen] = useState<NowKey | null>(null);
  const [title, setTitle] = useState('');
  const gone = open !== null && !rows.some((r) => r.key === open);
  // A card that's dealt with and has nothing more to say closes its sheet.
  useEffect(() => {
    if (gone && open && !LINGERS(open)) setOpen(null);
  }, [gone, open]);

  return (
    <div className="panel now-panel">
      {rows.length === 0 ? (
        <p className="now-quiet">Nothing waiting.</p>
      ) : (
        <ul className="now-rows">
          {rows.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                className={`now-row${r.urgent ? ' is-urgent' : ''}`}
                {...(r.tour ? { 'data-tour': r.tour } : {})}
                onClick={() => {
                  if (r.go) return navigate(r.go);
                  // A fight says where in its title, since its card's kicker is hidden in the sheet.
                  setTitle(r.key.startsWith('fight:') ? r.title : nowSheetTitle(r.key));
                  setOpen(r.key);
                }}
              >
                <Glyph name={r.glyph} className="now-glyph" />
                <span className="now-text">
                  <span className="now-title">{r.title}</span>
                  {r.sub && <span className="now-sub">{r.sub}</span>}
                </span>
                {r.dot && <span className="dot" aria-label=", waiting" />}
                <span className="now-chevron" aria-hidden="true">
                  &rsaquo;
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={open !== null} title={title} onClose={() => setOpen(null)}>
        {open && <NowCard state={state} now={now} which={open} />}
      </Sheet>
    </div>
  );
}

/** The whole card behind a row of the Now tab. */
function NowCard({ state, now, which }: { state: GameState; now: number; which: NowKey }) {
  if (which.startsWith('fight:')) return <FightCalls state={state} now={now} runId={which.slice(6)} />;
  if (which.startsWith('radio:')) return <RadioCalls state={state} now={now} runId={which.slice(6)} />;
  switch (which) {
    case 'raid':
      return <RaidCard state={state} now={now} />;
    case 'warband':
      return <WarbandCard state={state} now={now} />;
    case 'dilemma':
      return <DilemmaCard state={state} now={now} />;
    case 'rescue':
      return <CallForHelp state={state} now={now} />;
    case 'story':
      return <StoryCard state={state} />;
    case 'wants':
      return <WantsCard state={state} now={now} />;
    case 'food':
      return <FoodCard state={state} />;
    case 'offers':
      return <Offers state={state} />;
    default:
      return <p className="panel-help">Everyone is out or at an outpost: nobody is home if raiders come.</p>;
  }
}

function FoodCard({ state }: { state: GameState }) {
  const food = foodWarning(state);
  return (
    <div className="panel food-warning" role="status">
      {food ? <p>{food}</p> : <p>There’s enough again.</p>}
      <button type="button" className="btn" onClick={() => navigate({ screen: 'building', id: 'garden' })}>
        The Garden
      </button>
    </div>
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
    <div className="away-note" role="status">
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
