/**
 * The Depot's Now tab (3.34.0; Aviel, 2026-12-03: "each tab minimal, so that you barely have to scroll, if at all"):
 * what's waiting, one row each, most pressing first. A tap opens the whole card in a sheet (or, for people at the gate,
 * the board). Nothing waiting is one line.
 */
import { atDepot, type GameState } from '../engine/index.ts';
import { newFoodStrait, newWants, storyWaiting, type Seen } from './attention-view.ts';
import { foodWarning } from './depot-view.ts';
import { dilemmaCard } from './dilemma-view.ts';
import { fightCards } from './fight-view.ts';
import type { GlyphName } from './glyphs.ts';
import { radioCards } from './radio-view.ts';
import { raidCard } from './raid-view.ts';
import { callCard } from './rescue-view.ts';
import type { Route } from './route.ts';
import { storyCard, storyEnding } from './story-view.ts';
import { wantRows } from './wants-view.ts';
import { warbandCard } from './warband-view.ts';

/** Which card a row opens. Fights and radio calls are one per crew. */
export type NowKey = 'raid' | 'warband' | `fight:${string}` | `radio:${string}` | 'dilemma' | 'rescue' | 'story' | 'wants' | 'food' | 'offers' | 'gate' | 'empty';

export interface NowRow {
  key: NowKey;
  glyph: GlyphName;
  title: string;
  /** A few words under it: until when, how many. */
  sub?: string;
  /** Can't wait: a fight, a raid, a call. */
  urgent?: true;
  /** New or waiting: a red dot on the row. */
  dot?: true;
  /** Opens a screen instead of a sheet. */
  go?: Route;
  /** What a tip outlines (`data-tour`). */
  tour?: string;
}

/** The sheet's title for a row's card. */
export const NOW_SHEET_TITLES: Record<string, string> = {
  raid: 'Raiders',
  warband: 'A warband',
  fight: 'A fight',
  radio: 'On the radio',
  dilemma: 'Something to decide',
  rescue: 'A call for help',
  story: 'Getting started',
  wants: 'What they want',
  food: 'Food',
  offers: 'A trader',
  empty: 'Nobody home',
};

export function nowSheetTitle(key: NowKey): string {
  return NOW_SHEET_TITLES[key.split(':')[0]!] ?? '';
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Decide by 9:40 PM." → "by 9:40 PM": the deadline in a few words. */
function shortWhen(text: string | undefined): string | undefined {
  if (!text) return undefined;
  return text.replace(/^(Decide|Go) /, '').replace(/\.$/, '');
}

export function nowRows(state: GameState, now: number, seen: Seen, opts: { touring?: boolean } = {}): NowRow[] {
  const rows: NowRow[] = [];
  const raid = raidCard(state, now);
  if (raid) rows.push({ key: 'raid', glyph: 'shield', title: raid.title, ...(raid.wait ? { sub: raid.wait } : {}), urgent: true, dot: true, tour: 'raid' });
  for (const f of fightCards(state, now))
    rows.push({ key: `fight:${f.runId}`, glyph: 'swords', title: `A fight at ${f.place}`, sub: `Against ${f.against}`, urgent: true, dot: true });
  for (const r of radioCards(state, now)) rows.push({ key: `radio:${r.runId}`, glyph: 'radio', title: r.title, sub: `${r.callerName}, at ${r.place}`, urgent: true, dot: true, tour: 'radio' });
  const warband = warbandCard(state, now);
  if (warband) rows.push({ key: 'warband', glyph: 'war', title: `A warband at ${warband.at}`, sub: `After ${warband.target}`, dot: true, tour: 'warband' });
  const dilemma = dilemmaCard(state, now);
  if (dilemma) rows.push({ key: 'dilemma', glyph: 'scales', title: dilemma.title, ...(shortWhen(dilemma.deadline) ? { sub: shortWhen(dilemma.deadline)! } : {}), dot: true, tour: 'dilemma' });
  const call = callCard(state, now);
  if (call) rows.push({ key: 'rescue', glyph: 'hurt', title: `${call.person.firstName} needs help`, sub: shortWhen(call.when) ?? call.when, ...(call.runId ? {} : { dot: true as const }) });
  if (state.survivors.length > 0 && state.survivors.filter(atDepot).length === 0 && !state.haven?.road) rows.push({ key: 'empty', glyph: 'home', title: 'Nobody home to hold the gate', dot: true });
  const food = foodWarning(state);
  if (food) rows.push({ key: 'food', glyph: 'rations', title: state.depot.hungry ? 'The rations have run out' : 'Food is running short', ...(newFoodStrait(state, seen) ? { dot: true as const } : {}), tour: 'food' });
  const wants = wantRows(state, now);
  if (wants.length > 0) {
    const one = wants.length === 1 ? wants[0]! : undefined;
    const sub = one ? one.until : wants.map((w) => w.name).join(', ');
    rows.push({ key: 'wants', glyph: 'heart', title: one ? `${one.name} ${one.text.replace(/\.$/, '')}` : `${wants.length} want something`, sub, ...(newWants(state, seen).length > 0 ? { dot: true as const } : {}) });
  }
  if (state.depot.offers.length > 0) rows.push({ key: 'offers', glyph: 'stall', title: 'A trader at the gate', sub: count(state.depot.offers.length, 'offer', 'offers'), dot: true });
  const atGate = state.depot.recruits.length;
  if (atGate > 0) rows.push({ key: 'gate', glyph: 'seat', title: atGate === 1 ? 'Someone wants to join' : `${atGate} want to join`, go: { screen: 'recruits' }, dot: true });
  if (!opts.touring) {
    const ending = storyEnding(state);
    const step = storyCard(state);
    if (ending) rows.push({ key: 'story', glyph: 'compass', title: ending.title, sub: 'Done' });
    else if (step) rows.push({ key: 'story', glyph: 'compass', title: step.title, sub: step.met ? 'Done: collect it' : step.kicker, ...(storyWaiting(state, false, seen) ? { dot: true as const } : {}) });
  }
  return rows;
}
