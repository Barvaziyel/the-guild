/**
 * Where to look (3.5.0). A player said he felt he was missing something
 * without knowing what: where to look, what he'd read and what was new.
 * The bell went; instead a red dot sits on whatever is new or waiting, on the
 * tab bar, the tabs inside a screen, and the row itself, so the dots lead the
 * way down. What can't wait (a fight or a raid waiting for orders, a crew on
 * the radio) is also a strip under the header on every screen.
 *
 * What the player has looked at is kept on the phone (`Prefs.seen`), against
 * this guild. The first time, everything there is counts as seen, so an old
 * guild doesn't light up all over.
 */
import { atDepot, canChangeGear, storyStep, gardenYield, guildUpkeep, getLocation, happeningsOn, havenNew, itemDef, knownLocations, leanings, locationState, type GameState, type Happening, type Slot, type Survivor } from '../engine/index.ts';
import { warbandCard } from './warband-view.ts';
import { HAPPENING_LOOK } from './happenings-view.ts';
import { seasonNow } from './season-view.ts';
import { strayRows } from './animals-view.ts';
import { resultCard } from './corners-view.ts';
import { foodWarning } from './depot-view.ts';
import { dilemmaCard } from './dilemma-view.ts';
import { fightCards } from './fight-view.ts';
import { havenReady } from './haven-view.ts';
import { radioCards } from './radio-view.ts';
import { raidCard } from './raid-view.ts';
import { callCard } from './rescue-view.ts';
import type { DepotTab, Route, SheetTab, TabScreen } from './route.ts';
import { storyCard } from './story-view.ts';

/** What the player has looked at, for one guild. */
export interface Seen {
  /** Which guild this is about: a new game starts over. */
  guild: string;
  /** How many lines of Depot news (before 3.7.1; kept so older marks still read). */
  news: number;
  /**
   * The newest line the News tab showed when it was last opened (3.7.1). A count didn't work: run
   * lines, which the News tab leaves to the Runs tab, lit the dot with nothing new to read, and once
   * the log was full (it keeps the last 300) new lines didn't.
   */
  newsKey?: string;
  /** How many lines of each person's Chronicle. */
  chronicle: Record<string, number>;
  /** Places opened on the Reach. */
  places: string[];
  /** Pieces of gear seen: in the stash, or on someone (3.7.5: a piece taken off someone isn't new). */
  stash: string[];
  /** Places drawn on the map when it was last looked at, and how explored (3.7.0): what's new draws in. Missing on marks from before. */
  mapped?: Record<string, number>;
  /** Building levels when the yard was last looked at (3.7.0): a new one goes up before your eyes. */
  built?: Record<string, number>;
  /** The supplies when the header last showed them (3.7.0): opening the game, they count to what's there now. */
  stores?: Record<string, number>;
  /** Wants seen on the Now tab (3.19.0): a new one is a dot there and on whoever wants it. Missing on marks from before. */
  wants?: string[];
  /** What the Depot was known for when the yard was last looked at (3.22.0): something new it's known for is a dot there, and stamped on the card. */
  leanings?: string[];
  /** The season when the yard was last looked at (3.23.0): a new one is a dot there, and stamped on its card. */
  season?: string;
  /** What's come and gone in the Reach that the player has seen at its place (3.24.0): something new is a dot on the place. */
  happenings?: string[];
  /** How short food was when the Now tab last showed it (3.28.2): only worse is a dot again. */
  food?: FoodStrait;
  /** The first week's step when the Now tab last showed it (3.34.0): a new step is a dot, so it's found. */
  story?: string;
}

/** A stress at which someone is close to breaking: a dot on them. */
export const NEAR_BREAKING = 80;

function guildKey(state: GameState): string {
  return `${state.seed}`;
}

/** Everything there is now, as seen. */
export function baselineSeen(state: GameState): Seen {
  return {
    guild: guildKey(state),
    news: state.log.length,
    newsKey: latestNews(state),
    chronicle: Object.fromEntries(state.survivors.map((s) => [s.id, s.chronicle.length])),
    places: knownLocations(state).map((l) => l.id),
    stash: gearInSight(state),
    mapped: mappedNow(state),
    built: { ...state.buildings },
    stores: { ...state.resources },
    wants: (state.wants ?? []).map((w) => w.id),
    leanings: leanings(state),
    season: seasonNow(state),
    happenings: happeningsOn(state, state.depot.lastDay).map((h) => h.id),
    ...(storyStep(state) ? { story: storyStep(state)!.id } : {}),
  };
}

function mappedNow(state: GameState): Record<string, number> {
  return Object.fromEntries(knownLocations(state).map((l) => [l.id, locationState(state, l.id).explored]));
}

// ---------------------------------------------------------------- what moved since the last look (3.7.0)

/**
 * What's new on the map since it was last looked at: places first drawn now (their roads draw in and
 * they pop up), and how explored the others were (their rings fill up from it). Marks from before
 * 3.7.0 have no record, so nothing moves the first time.
 */
export function mapNews(state: GameState, seen: Seen): { fresh: string[]; from: Record<string, number> } {
  const was = seen.mapped;
  if (!was) return { fresh: [], from: {} };
  const now = mappedNow(state);
  const fresh = Object.keys(now).filter((id) => was[id] === undefined);
  const from: Record<string, number> = {};
  for (const [id, pct] of Object.entries(now)) if (was[id] !== undefined && was[id]! < pct) from[id] = was[id]!;
  return { fresh, from };
}

export function seeMap(state: GameState, seen: Seen): Seen {
  const now = mappedNow(state);
  const same = seen.mapped && Object.keys(now).length === Object.keys(seen.mapped).length && Object.entries(now).every(([id, pct]) => seen.mapped![id] === pct);
  return same ? seen : { ...seen, mapped: now };
}

/** Supplies as they were last shown, where they've changed since; nothing the first time. */
export function storesNews(state: GameState, seen: Seen): Record<string, number> {
  const was = seen.stores;
  if (!was) return {};
  return Object.fromEntries(Object.entries(state.resources).filter(([id, n]) => was[id] !== undefined && was[id] !== n).map(([id]) => [id, was[id]!]));
}

export function seeStores(state: GameState, seen: Seen): Seen {
  const was = seen.stores;
  const same = was && Object.entries(state.resources).every(([id, n]) => was[id] === n);
  return same ? seen : { ...seen, stores: { ...state.resources } };
}

/** What the Depot has come to be known for since the yard was last looked at (§9.14). Nothing on marks from before. */
export function newLeanings(state: GameState, seen: Seen): string[] {
  const was = seen.leanings;
  return was ? leanings(state).filter((l) => !was.includes(l)) : [];
}

export function seeLeanings(state: GameState, seen: Seen): Seen {
  const now = leanings(state);
  const was = seen.leanings;
  return was && now.length === was.length && now.every((l) => was.includes(l)) ? seen : { ...seen, leanings: now };
}

/** What has turned up in the Reach since its place was last looked at (§9.16). Nothing on marks from before. */
export function newHappenings(state: GameState, seen: Seen): Happening[] {
  const was = seen.happenings;
  return was ? happeningsOn(state, state.depot.lastDay).filter((h) => !was.includes(h.id)) : [];
}

export function seeHappeningsAt(state: GameState, seen: Seen, placeId: string): Seen {
  const fresh = newHappenings(state, seen).filter((h) => h.at === placeId);
  return fresh.length === 0 ? seen : { ...seen, happenings: [...(seen.happenings ?? []), ...fresh.map((h) => h.id)] };
}

/** Whether the season has turned since the yard was last looked at (§9.15). Not on marks from before. */
export function newSeason(state: GameState, seen: Seen): boolean {
  return seen.season !== undefined && seen.season !== seasonNow(state);
}

export function seeSeason(state: GameState, seen: Seen): Seen {
  const now = seasonNow(state);
  return seen.season === now ? seen : { ...seen, season: now };
}

/** Buildings put up or improved since the yard was last looked at. */
export function newlyBuilt(state: GameState, seen: Seen): string[] {
  const was = seen.built;
  if (!was) return [];
  return Object.entries(state.buildings)
    .filter(([id, level]) => level > 0 && level > (was[id] ?? 0))
    .map(([id]) => id);
}

export function seeBuilt(state: GameState, seen: Seen): Seen {
  const was = seen.built;
  const same = was && Object.entries(state.buildings).every(([id, level]) => (was[id] ?? 0) === level);
  return same ? seen : { ...seen, built: { ...state.buildings } };
}

/** The newest line of news the News tab shows (not the run lines), as a mark; empty with none. */
export function latestNews(state: GameState): string {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i]!;
    if (!e.tags?.includes('run')) return `${e.day}|${e.text}`;
  }
  return '';
}

/**
 * What's been seen of this guild: what's kept, or (a new guild, or the first time) everything there is.
 * Marks from before 3.7.1 count the news as read up to now.
 */
export function seenFor(state: GameState, seen: Seen | undefined): Seen {
  if (!seen || seen.guild !== guildKey(state)) return baselineSeen(state);
  return seen.newsKey === undefined ? { ...seen, newsKey: latestNews(state) } : seen;
}

/**
 * How short food is (3.28.2): running short, down to the last few days, gone. A dot comes when it gets worse
 * than the yard last showed, not for as long as it lasts (Aviel, 2026-12-03: "it doesn't go away once you
 * read it").
 */
export type FoodStrait = 'short' | 'last' | 'gone';

/** Days of food left at which running short becomes the last of it. */
export const FOOD_LAST_DAYS = 3;

export function foodStrait(state: GameState): FoodStrait | undefined {
  if (!foodWarning(state)) return undefined;
  if (state.resources.rations <= 0) return 'gone';
  // foodWarning says there is one, so the Garden grows less than the Depot eats.
  const days = Math.floor(state.resources.rations / (guildUpkeep(state) - gardenYield(state)));
  return days <= FOOD_LAST_DAYS ? 'last' : 'short';
}

const STRAITS: readonly FoodStrait[] = ['short', 'last', 'gone'];

/** Food worse than the yard last showed it. */
export function newFoodStrait(state: GameState, seen: Seen): boolean {
  const now = foodStrait(state);
  return now !== undefined && STRAITS.indexOf(now) > (seen.food ? STRAITS.indexOf(seen.food) : -1);
}

/** Wants not yet seen at the top of the yard (3.19.0); none on marks from before, until the tab is opened. */
export function newWants(state: GameState, seen: Seen): string[] {
  const was = seen.wants;
  if (!was) return [];
  return (state.wants ?? []).filter((w) => !was.includes(w.id)).map((w) => w.who);
}

// ---------------------------------------------------------------- marking things seen

export function seeWants(state: GameState, seen: Seen): Seen {
  const now = (state.wants ?? []).map((w) => w.id);
  return seen.wants && now.length === seen.wants.length && now.every((id) => seen.wants!.includes(id)) ? seen : { ...seen, wants: now };
}

/**
 * One person's wants, seen on their sheet (3.34.2; Aviel's bug report: "Why Jules Keels has a red dot"): her want
 * was a dot on her Roster row, and only the Depot's Now tab took it away. Her sheet says what she wants, so opening it
 * reads it too.
 */
export function seeWantsOf(state: GameState, seen: Seen, id: string): Seen {
  if (!seen.wants) return seen;
  const fresh = (state.wants ?? []).filter((w) => w.who === id && !seen.wants!.includes(w.id)).map((w) => w.id);
  return fresh.length === 0 ? seen : { ...seen, wants: [...seen.wants, ...fresh] };
}

/** The first week's step the Now tab showed (3.34.0). */
export function seeStory(state: GameState, seen: Seen): Seen {
  const step = storyStep(state)?.id;
  return step === undefined || seen.story === step ? seen : { ...seen, story: step };
}

/** A first-week step not yet seen on the Now tab: the note isn't over the yard any more, so a new one is a dot (3.34.0). */
export function newStory(state: GameState, seen: Seen): boolean {
  const step = storyStep(state)?.id;
  return step !== undefined && storyCard(state) !== undefined && seen.story !== step;
}

/** The Now tab showed how short food is; once there's enough again, the next shortage is new. */
export function seeFood(state: GameState, seen: Seen): Seen {
  const now = foodStrait(state);
  return seen.food === now ? seen : { ...seen, food: now };
}

export function seeNews(state: GameState, seen: Seen): Seen {
  const key = latestNews(state);
  return seen.newsKey === key ? seen : { ...seen, news: state.log.length, newsKey: key };
}

export function seeChronicle(state: GameState, seen: Seen, id: string): Seen {
  const n = state.survivors.find((s) => s.id === id)?.chronicle.length;
  return n === undefined || seen.chronicle[id] === n ? seen : { ...seen, chronicle: { ...seen.chronicle, [id]: n } };
}

export function seePlace(seen: Seen, id: string): Seen {
  return seen.places.includes(id) ? seen : { ...seen, places: [...seen.places, id] };
}

/**
 * Gear the player has had in front of them: the stash, and what everyone has on. A piece that
 * comes off someone into the stash isn't new (3.7.5; Aviel: handing out a new piece put the
 * old one in the stash with a dot).
 */
function gearInSight(state: GameState): string[] {
  return [...state.stash.map((i) => i.uid), ...state.survivors.flatMap((s) => Object.values(s.equipment).flatMap((i) => (i ? [i.uid] : [])))];
}

export function seeStash(state: GameState, seen: Seen): Seen {
  const now = gearInSight(state);
  return now.every((uid) => seen.stash.includes(uid)) ? seen : { ...seen, stash: now };
}

/** Pieces the player just moved by hand (put on someone, or taken off): seen. */
export function seeGear(seen: Seen, uids: readonly (string | undefined)[]): Seen {
  const add = uids.filter((uid): uid is string => uid !== undefined && !seen.stash.includes(uid));
  return add.length === 0 ? seen : { ...seen, stash: [...seen.stash, ...add] };
}

// ---------------------------------------------------------------- what needs looking at

/**
 * The slots someone home is going without, out of weapon and armor, when the stash has something for
 * them (a player didn't notice his people had nothing on).
 */
export function missingGear(state: GameState, s: Survivor): Slot[] {
  if (!atDepot(s) || !canChangeGear(s)) return [];
  return (['weapon', 'armor'] as const).filter((slot) => !s.equipment[slot] && state.stash.some((i) => itemDef(i).slot === slot));
}

/** New Chronicle lines for someone since their sheet's Chronicle was last opened. */
export function newChronicle(state: GameState, seen: Seen, id: string): number {
  const s = state.survivors.find((x) => x.id === id);
  if (!s) return 0;
  return Math.max(0, s.chronicle.length - (seen.chronicle[id] ?? s.chronicle.length));
}

/**
 * What on someone's Stats and gear tab wants dealing with (3.28.2): the slots going without while the stash has
 * something for them, and stress close to breaking. Each is dotted where it is, so a dot on their row leads to it.
 */
export function sheetReasons(state: GameState, s: Survivor): { gear: Slot[]; breaking: boolean } {
  return { gear: missingGear(state, s), breaking: s.stress >= NEAR_BREAKING };
}

/** The tabs of someone's sheet with something on them: gear to take or close to breaking, and new Chronicle lines. */
export function sheetDots(state: GameState, seen: Seen, id: string): Partial<Record<SheetTab, true>> {
  const s = state.survivors.find((x) => x.id === id);
  if (!s) return {};
  const out: Partial<Record<SheetTab, true>> = {};
  const why = sheetReasons(state, s);
  if (why.gear.length > 0 || why.breaking) out.stats = true;
  if (newChronicle(state, seen, id) > 0) out.story = true;
  return out;
}

/** What's waiting on the Depot's Now tab (Today's, till 3.34.0): anything to decide or deal with at the Depot. Strays have the Animals tab. */
export function todayReasons(state: GameState, now: number): string[] {
  const out: string[] = [];
  if (dilemmaCard(state, now)) out.push('decision');
  if (state.depot.recruits.length > 0) out.push('recruits');
  if (state.depot.offers.length > 0) out.push('trader');
  const call = callCard(state, now);
  if (call && !call.runId) out.push('call');
  if (foodWarning(state)) out.push('food');
  // A warband on the road (§9.17): something to deal with till it's broken or gets there.
  if (warbandCard(state, now)) out.push('warband');
  // On the road east no raid comes (§9.12): the Depot stands empty, and that's nothing to worry about.
  if (state.survivors.length > 0 && state.survivors.filter(atDepot).length === 0 && !state.haven?.road) out.push('empty');
  return out;
}

/** A first-week step done, its reward waiting, or a new step not yet seen (not while the tour hides them): on the Now tab. */
export function storyWaiting(state: GameState, touring: boolean, seen?: Seen): boolean {
  return !touring && (storyCard(state)?.met === true || (seen !== undefined && newStory(state, seen)));
}

/** Crews and raiders waiting for an answer (they're in the strip up top too): on the Now tab since 3.34.0. */
function callsWaiting(state: GameState, now: number): boolean {
  return raidCard(state, now) !== undefined || fightCards(state, now).length > 0 || radioCards(state, now).length > 0;
}

export interface Dots {
  tabs: Partial<Record<TabScreen, true>>;
  depot: Partial<Record<DepotTab, true>>;
  survivors: Record<string, true>;
  places: Record<string, true>;
}

/** Every red dot there is now. */
export function dots(state: GameState, now: number, seen: Seen, opts: { touring?: boolean } = {}): Dots {
  const out: Dots = { tabs: {}, depot: {}, survivors: {}, places: {} };
  if (newSeason(state, seen)) out.depot.yard = true;
  // Food short is a dot when it gets worse, not for as long as it lasts; the rest stay till they're dealt with.
  if (todayReasons(state, now).some((r) => r !== 'food') || newFoodStrait(state, seen)) out.depot.now = true;
  if (storyWaiting(state, opts.touring === true, seen) || callsWaiting(state, now)) out.depot.now = true;
  const wanting = newWants(state, seen);
  if (wanting.length > 0) out.depot.now = true;
  if (strayRows(state, now).length > 0) out.depot.animals = true;
  if (resultCard(state) !== undefined) out.depot.corners = true;
  if (seen.newsKey !== undefined && latestNews(state) !== seen.newsKey) out.depot.news = true;
  // What kind of Depot it's become is a tag in the Depot's head (3.34.0), with its dot.
  const leaning = newLeanings(state, seen).length > 0;
  if (leaning || Object.keys(out.depot).length > 0) out.tabs.depot = true;

  for (const s of state.survivors) {
    const d = sheetDots(state, seen, s.id);
    if (d.stats || d.story || wanting.includes(s.id)) out.survivors[s.id] = true;
  }
  if (Object.keys(out.survivors).length > 0) out.tabs.roster = true;

  if (state.survivors.some((s) => missingGear(state, s).length > 0) || state.stash.some((i) => !seen.stash.includes(i.uid))) out.tabs.gear = true;

  for (const l of knownLocations(state)) if (!seen.places.includes(l.id)) out.places[l.id] = true;
  const call = callCard(state, now);
  if (call && !call.runId) out.places[call.locationId] = true;
  for (const o of state.outposts) if (o.damaged) out.places[o.locationId] = true;
  for (const h of newHappenings(state, seen)) out.places[h.at] = true;
  if (Object.keys(out.places).length > 0) out.tabs.reach = true;

  if (state.reports.some((r) => !r.read) || urgentItems(state, now).some((u) => u.icon !== 'raid')) out.tabs.runs = true;
  if (state.haven && (havenNew(state) > 0 || havenReady(state).length > 0)) out.tabs.haven = true;
  return out;
}

// ---------------------------------------------------------------- the strip

export interface UrgentItem {
  id: string;
  icon: 'fight' | 'raid' | 'radio';
  text: string;
  to: Route;
}

/** What can't wait: shown as a strip under the header on every screen. */
export function urgentItems(state: GameState, now: number): UrgentItem[] {
  const out: UrgentItem[] = [];
  const raid = raidCard(state, now);
  if (raid) out.push({ id: 'raid', icon: 'raid', text: raid.kind === 'seen' ? raid.title : raid.inCommand ? `${raid.title}: you’re in command` : `${raid.title}: waiting for your orders`, to: { screen: 'raid' } });
  for (const f of fightCards(state, now)) out.push({ id: `fight-${f.runId}`, icon: 'fight', text: `${f.callerName}, ${f.place}: ${f.inCommand ? 'you’re in command' : f.urgency === 'grave' ? 'they need you now' : f.urgency === 'trouble' ? 'in trouble' : 'a fight waits for your orders'}`, to: { screen: 'fight', id: f.runId } });
  for (const c of radioCards(state, now)) out.push({ id: `radio-${c.runId}`, icon: 'radio', text: `${c.callerName} on the radio from ${c.place}`, to: { screen: 'run', id: c.runId } });
  return out;
}

/** Where a place with a dot sends the player: a call for help or a broken outpost opens its tab. */
export function placeDotReason(state: GameState, now: number, id: string): string | undefined {
  const call = callCard(state, now);
  if (call && !call.runId && call.locationId === id) return 'A call for help';
  if (state.outposts.some((o) => o.locationId === id && o.damaged)) return 'The outpost needs mending';
  const fresh = (state.reach?.happenings ?? []).find((h) => h.at === id && h.from === state.depot.lastDay);
  if (fresh) return `New: ${HAPPENING_LOOK[fresh.kind].name.replace(/^A /, 'a ')}`;
  return knownLocations(state).some((l) => l.id === id) ? `New: ${getLocation(id).name}` : undefined;
}
