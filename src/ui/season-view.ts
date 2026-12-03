/**
 * The seasons on screen (§9.15, 3.23.0): the season's picture in the header, a card under the yard (its name, when
 * the next one comes, and what it does as tags), the yard's weather, and spring's floods on the Reach and the planner.
 */
import {
  coldOn,
  dayStart,
  floodedPlaces,
  floodedUntil,
  frostOn,
  getLocation,
  nextSeasonDay,
  placeMidSentence,
  seasonAfter,
  seasonOn,
  type GameState,
  type Season,
} from '../engine/index.ts';
import { byText, whenText } from './dilemma-view.ts';
import type { Chip, GlyphName } from './glyphs.ts';

export const SEASON_NAMES: Record<Season, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };

export const SEASON_GLYPHS: Record<Season, GlyphName> = { spring: 'sprout', summer: 'sun', autumn: 'leaf', winter: 'snow' };

function today(state: GameState): number {
  return state.depot.lastDay;
}

export function seasonNow(state: GameState): Season {
  return seasonOn(state, today(state));
}

export interface SeasonCardView {
  season: Season;
  name: string;
  /** "Summer comes in 9 days, at 14:00." */
  next: string;
  chips: Chip[];
}

/** What the season does, as tags: the good and the bad, no numbers behind the scenes. */
function seasonChips(state: GameState, season: Season): Chip[] {
  const day = today(state);
  const out: Chip[] = [];
  if (season === 'spring') {
    out.push({ glyph: 'water', text: 'The low roads flood', tone: 'bad', label: 'Now and then the road to a low place floods, and nobody gets there till it goes down.' });
    for (const id of floodedPlaces(state, day)) {
      out.push({ glyph: 'water', text: `${getLocation(id).name} cut off`, tone: 'bad', label: `The road to ${placeMidSentence(id)} is under water.` });
    }
  }
  if (season === 'summer') out.push({ glyph: 'war', text: 'Raiders sooner', tone: 'bad', label: 'The long days bring trouble sooner, and raiders most of all.' });
  if (season === 'autumn') {
    out.push({ glyph: 'rations', text: 'The Garden gives more', tone: 'good', label: 'The Garden grows half as much again.' });
    out.push({ glyph: 'scales', text: 'More traders', tone: 'good', label: 'Traders are out before the snow.' });
  }
  if (season === 'winter') {
    out.push({ glyph: 'rations', text: 'The Garden grows half', tone: 'bad', label: 'The Garden grows about half what it does the rest of the year.' });
    const cold = coldOn(state, day);
    out.push(
      cold > 0
        ? { glyph: 'cold', text: 'Cold', tone: 'bad', label: 'The cold takes some of every day’s rest. A bigger Firepit keeps it off.' }
        : { glyph: 'cold', text: 'The Firepit keeps the cold off', tone: 'good', label: 'The Firepit is big enough that nobody at home feels the cold.' },
    );
    out.push({ glyph: 'cold', text: 'Colder runs', tone: 'bad', label: 'Out on a run, there’s no fire: every stretch of the road is harder.' });
    out.push({ glyph: 'meds', text: 'Fevers go round', tone: 'bad', label: 'A fever is likelier to be the trouble that comes.' });
  }
  if (frostOn(state, day)) out.push({ glyph: 'snow', text: 'Food keeps', tone: 'good', label: 'Till spring, nothing put by goes off.' });
  return out;
}

export function seasonCard(state: GameState, now: number): SeasonCardView {
  const season = seasonNow(state);
  const after = seasonAfter(season);
  const at = dayStart(state, nextSeasonDay(state, today(state)));
  return { season, name: SEASON_NAMES[season], next: `${SEASON_NAMES[after]} comes ${whenText(at, now)}.`, chips: seasonChips(state, season) };
}

/** What the yard shows of the season: snow, leaves, spring's green and its rain while a road's flooded, summer's haze. */
export function yardSeason(state: GameState): { season: Season; rain?: true } {
  const season = seasonNow(state);
  return season === 'spring' && floodedPlaces(state, today(state)).length > 0 ? { season, rain: true } : { season };
}

/** The planner's line for a place whose road is under water, till when: "The road is under water till tomorrow, 3:40 PM." */
export function floodLine(state: GameState, placeId: string, now: number): string | undefined {
  const until = floodedUntil(state, placeId, today(state));
  return until !== undefined ? `The road is under water till ${byText(dayStart(state, until), now)}.` : undefined;
}

/** The Reach's tag for a place whose road is under water. */
export function floodTag(state: GameState, placeId: string): string | undefined {
  return floodedUntil(state, placeId, today(state)) !== undefined ? 'Flooded' : undefined;
}
