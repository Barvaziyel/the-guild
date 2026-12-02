/**
 * The seasons (§9.15, 3.23.0). A year is four seasons of SEASON_DAYS game days, about 11 real days each, and a new
 * Depot starts a little way into spring. Each season changes the Reach:
 *
 * - spring: the low roads flood now and then, and nobody gets to those places till the water goes down;
 * - summer: raiders like the long days (the storyteller's quiet is shorter, and raiders likelier);
 * - autumn: the Garden gives half as much again, and traders are out before the snow; from the first frost, what's
 *   put by keeps;
 * - winter: the Garden grows about half (Aviel, 2026-12-02: "a squeeze"), the cold takes off a day's rest unless the
 *   Firepit is big enough, a run is colder out there, and fevers go round more. No fuel to burn (Aviel: "No fuel").
 *
 * The news says when a season comes. Floods roll their own dice (`season:`), so nothing else changes.
 */
import { getLocation, LOCATIONS } from './content/index.ts';
import {
  AUTUMN_TRADERS,
  FLOOD_CHANCE,
  FLOOD_DAYS,
  FROST_DAY,
  GARDEN_SEASON,
  SEASON_DAYS,
  SEASON_START,
  SUMMER_RAID_GAP,
  SUMMER_RAIDERS,
  WINTER_COLD,
  WINTER_FEVER,
  WINTER_ROAD_COLD,
  SEASON_YEAR,
} from './constants.ts';
import { addGuildLog } from './chronicle.ts';
import { buildingLevel } from './depot/buildings.ts';
import { locationState } from './locations.ts';
import { Rng } from './rng.ts';
import type { GameState, Season, SeasonsState } from './types.ts';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

function seasons(state: GameState): SeasonsState {
  return (state.seasons ??= { offset: SEASON_START });
}

/** The offset that puts game day `day` at SEASON_START days into spring: a new Depot, or an older one the seasons come to. */
export function seasonOffsetFor(day: number): number {
  return (((SEASON_START - (day - 1)) % SEASON_YEAR) + SEASON_YEAR) % SEASON_YEAR;
}

/** How far into the year game day `day` is, from the first day of spring (0 to SEASON_YEAR - 1). */
export function yearDay(state: GameState, day: number): number {
  const offset = state.seasons?.offset ?? SEASON_START;
  return (((day - 1 + offset) % SEASON_YEAR) + SEASON_YEAR) % SEASON_YEAR;
}

export function seasonOn(state: GameState, day: number): Season {
  return SEASONS[Math.floor(yearDay(state, day) / SEASON_DAYS)]!;
}

/** How many game days into its season `day` is (0 on the first). */
export function seasonDayOn(state: GameState, day: number): number {
  return yearDay(state, day) % SEASON_DAYS;
}

/** The game day the season after `day`'s begins. */
export function nextSeasonDay(state: GameState, day: number): number {
  return day + SEASON_DAYS - seasonDayOn(state, day);
}

/** The season after this one. */
export function seasonAfter(season: Season): Season {
  return SEASONS[(SEASONS.indexOf(season) + 1) % SEASONS.length]!;
}

/** From the first frost in autumn till spring, food doesn't spoil. */
export function frostOn(state: GameState, day: number): boolean {
  const s = seasonOn(state, day);
  return s === 'winter' || (s === 'autumn' && seasonDayOn(state, day) >= FROST_DAY);
}

/** What the Garden grows on `day`, against the rest of the year. */
export function gardenSeason(state: GameState, day: number): number {
  return GARDEN_SEASON[seasonOn(state, day)];
}

/** How much of a day's rest at the Depot the cold takes on `day`: winter's, less a point for each Firepit level. */
export function coldOn(state: GameState, day: number): number {
  if (seasonOn(state, day) !== 'winter') return 0;
  return Math.max(0, WINTER_COLD - buildingLevel(state, 'firepit'));
}

/** The extra stress of each stretch of a run on `day`: the cold out there in winter. */
export function roadColdOn(state: GameState, day: number): number {
  return seasonOn(state, day) === 'winter' ? WINTER_ROAD_COLD : 0;
}

export interface SeasonMods {
  /** The storyteller's quiet between troubles. */
  troubleGap: number;
  /** How likely raiders are to be the trouble that comes. */
  raiders: number;
  /** How likely a fever is. */
  fever: number;
  /** How often traders come by. */
  traders: number;
}

export function seasonMods(state: GameState, day: number): SeasonMods {
  const s = seasonOn(state, day);
  return {
    troubleGap: s === 'summer' ? SUMMER_RAID_GAP : 1,
    raiders: s === 'summer' ? SUMMER_RAIDERS : 1,
    fever: s === 'winter' ? WINTER_FEVER : 1,
    traders: s === 'autumn' ? AUTUMN_TRADERS : 1,
  };
}

/** The first game day the road to a place is clear again, if it's under water on `day`. */
export function floodedUntil(state: GameState, placeId: string, day: number): number | undefined {
  const until = state.seasons?.floods?.[placeId];
  return until !== undefined && until > day ? until : undefined;
}

/** Places whose road is under water on `day`. */
export function floodedPlaces(state: GameState, day: number): string[] {
  return Object.keys(state.seasons?.floods ?? {}).filter((id) => floodedUntil(state, id, day) !== undefined);
}

/** A place's name in the middle of a sentence: "the road to the Drowned Mall". */
export function placeMidSentence(placeId: string): string {
  return getLocation(placeId).name.replace(/^The /, 'the ');
}

/** Why a crew can't go there today, if the road's under water. */
export function floodProblem(state: GameState, placeId: string, day: number): string | undefined {
  return floodedUntil(state, placeId, day) !== undefined ? `The road to ${placeMidSentence(placeId)} is under water.` : undefined;
}

/** What the news says when each season comes. */
const COMES: Record<Season, string> = {
  spring: 'The snow has gone to slush and every creek in the Reach is up. Spring, and the low roads will flood.',
  summer: 'Summer. The Reach bakes, the roads are dry, and the long days bring everyone out, raiders too.',
  autumn: 'Cold mornings again. Autumn: the Garden gives all it has, and the traders are out before the snow.',
  winter: 'Snow on the rails. Winter has come to the Reach, and what the Depot has put by will have to last.',
};

/** The first day of each season, the news, the floods coming and going. */
export function playSeasonDay(state: GameState, day: number): void {
  const st = seasons(state);
  const now = seasonOn(state, day);
  if (st.last !== now) {
    if (st.last !== undefined) addGuildLog(state, day, COMES[now], ['season', now]);
    st.last = now;
  }
  // Water going down.
  for (const [id, until] of Object.entries(st.floods ?? {})) {
    if (until > day) continue;
    delete st.floods![id];
    addGuildLog(state, day, `The water has gone down on the road to ${placeMidSentence(id)}.`, ['season', 'flood', id]);
  }
  if (st.floods && Object.keys(st.floods).length === 0) delete st.floods;
  if (now !== 'spring') return;
  const rng = new Rng(`season:${state.seed}:${day}`);
  for (const loc of LOCATIONS) {
    if (!loc.floods || !locationState(state, loc.id).discovered || st.floods?.[loc.id] !== undefined) continue;
    if (!rng.chance(FLOOD_CHANCE)) continue;
    (st.floods ??= {})[loc.id] = day + rng.int(FLOOD_DAYS[0], FLOOD_DAYS[1]);
    addGuildLog(state, day, `The river is over the road to ${placeMidSentence(loc.id)}. Nobody’s getting there till it goes down.`, ['season', 'flood', loc.id]);
  }
}
