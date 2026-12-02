/**
 * The storyteller (§9.13, 3.18.0; step 6 of *Built as if for the store*): one director decides when trouble hits the
 * Depot, instead of raids and fevers each rolling their own dice every day. Aviel (2026-12-01) picked it all:
 * a crisis every 3–5 real days on Standard, Standard a bit harder than the game was, Gentle / Standard / Hard
 * changeable in Settings, and the director pacing raids (raiders and the Vultures) and sickness, which now goes round.
 *
 * - **When:** the next crisis is drawn when the last one comes (`CRISIS_GAP` by difficulty, a little sooner at war with
 *   the Vultures). Game days pass in real time whether or not anyone looks, so it's a real-day rhythm: someone who
 *   opens the game four times a day isn't buried.
 * - **What:** picked when its signs begin, `CRISIS_WARN_DAYS` before: raiders (once raids are open), the Vultures (at
 *   war; less often wary), a fever going round, or (3.25.0, §9.17) a warband, which sets out then and walks a day or
 *   two before it gets there (`warband.ts`).
 * - **Signs before it** (the yard and the news show them; no meter): smoke on the horizon before raiders, with a
 *   lookout's line from the Watchtower; a Vulture's slow ride past the gate; a cough going round before a fever.
 * - **How big:** a raid comes bigger by difficulty (`CRISIS_SIZE`) and the more the Depot has stored (`DepotRaid.size`).
 * - **After:** a quiet stretch. Nothing comes for the gap, and the outposts are left alone for `CRISIS_QUIET_DAYS`.
 *
 * Its dice are its own (`story:` and the seed, a stream per crisis), so nothing else that day rolls differently.
 */
import { seasonMods } from './seasons.ts';
import {
  CRISIS_FIRST,
  CRISIS_GAP,
  CRISIS_QUIET_DAYS,
  CRISIS_SIZE,
  CRISIS_WAR_GAP,
  CRISIS_WARN_DAYS,
  CRISIS_WEALTH_CAP,
  CRISIS_WEALTH_FREE,
  CRISIS_WEALTH_PER,
  CRISIS_WEIGHTS,
  FEVER_DAYS,
  FEVER_INFIRMARY,
  FEVER_SPREAD,
  FEVER_SPREAD_MIN,
  VULTURES_WARY_RAIDS,
  WARBAND_SIZE,
} from './constants.ts';
import { characterMods } from './character.ts';
import { atDepot, workingAt, workingLevel } from './depot/buildings.ts';
import { openRaid, scheduleRaid } from './depot/raids.ts';
import { playWarbandDay, startWarband } from './warband.ts';
import { addGuildLog } from './chronicle.ts';
import { Rng } from './rng.ts';
import { addTrait, hasTrait } from './traits.ts';
import type { CrisisKind, GameDifficulty, GameState, StorytellerState } from './types.ts';
import { isOpen } from './unlocks.ts';
import { vultureBand, vulturesActive } from './vultures.ts';

/** The condition a fever going round gives: off runs until it breaks or the Infirmary treats it. */
export const FEVER_TRAIT = 'down_with_fever';

export function difficulty(state: GameState): GameDifficulty {
  return state.settings.difficulty ?? 'standard';
}

/** Change how hard the game is (Settings): from the next crisis on; one already on its way comes as it is. */
export function setDifficulty(state: GameState, d: GameDifficulty): void {
  state.settings.difficulty = d;
}

/** The storyteller's own state, started on the first day it's asked for. */
export function storyteller(state: GameState, day: number): StorytellerState {
  if (!state.storyteller) {
    const rng = new Rng(`story:${state.seed}:first`);
    state.storyteller = { next: day + rng.int(CRISIS_FIRST[0], CRISIS_FIRST[1]), count: 0 };
  }
  return state.storyteller;
}

/** Game days to the next crisis after one on `day`. */
function gapAfter(state: GameState, rng: Rng, day: number): number {
  const [lo, hi] = CRISIS_GAP[difficulty(state)];
  // A wary Depot is left alone longer, a welcoming one sooner (§9.14); summer's long days bring trouble sooner (§9.15).
  const gap = Math.round(rng.int(lo, hi) * characterMods(state).raidGap * seasonMods(state, day).troubleGap);
  return vulturesActive(state) && vultureBand(state) === 'war' ? Math.round(gap * CRISIS_WAR_GAP) : gap;
}

/** What could come now, and how likely each is. */
function kinds(state: GameState, day: number): { kind: CrisisKind; weight: number }[] {
  const out: { kind: CrisisKind; weight: number }[] = [];
  // Raiders like summer, fevers winter (§9.15).
  const season = seasonMods(state, day);
  if (isOpen(state, 'raids')) out.push({ kind: 'raiders', weight: CRISIS_WEIGHTS.raiders * season.raiders });
  if (vulturesActive(state)) {
    const band = vultureBand(state);
    const w = band === 'war' ? 1 : band === 'wary' ? VULTURES_WARY_RAIDS : 0;
    if (w > 0) out.push({ kind: 'vultures', weight: CRISIS_WEIGHTS.vultures * w });
  }
  if (state.survivors.filter(atDepot).length >= 2) out.push({ kind: 'fever', weight: CRISIS_WEIGHTS.fever * season.fever });
  // A warband walks in from far out (§9.17): raiders too, so summer's long days bring them more.
  if (isOpen(state, 'raids')) out.push({ kind: 'warband', weight: CRISIS_WEIGHTS.warband * season.raiders });
  return out;
}

/** Quiet: the outposts are left alone just after a crisis, and while one's signs are showing. */
export function troubleQuiet(state: GameState, day: number): boolean {
  const st = state.storyteller;
  if (!st) return false;
  if (st.last !== undefined && day - st.last < CRISIS_QUIET_DAYS) return true;
  return st.kind !== undefined;
}

/** How big a band comes now, by how hard the game is and how much the Depot has stored. */
export function raidSize(state: GameState): number {
  const r = state.resources;
  const wealth = r.scrap + r.rations + r.ammo + 3 * (r.meds + r.tech);
  const rich = Math.min(CRISIS_WEALTH_CAP, Math.max(0, wealth - CRISIS_WEALTH_FREE) * CRISIS_WEALTH_PER);
  return +(CRISIS_SIZE[difficulty(state)] * (1 + rich) * characterMods(state).raidSize).toFixed(3);
}

/** What the signs say, by kind: the news has them; the yard shows smoke for raiders and the Vultures. */
const SIGNS: Record<CrisisKind, (state: GameState, rng: Rng) => string> = {
  raiders(state, rng) {
    const lookout = workingLevel(state, 'watchtower') > 0 ? rng.pick(workingAt(state, 'watchtower')) : undefined;
    if (lookout) return `${lookout.firstName} saw riders on the ridge from the Watchtower, twice, and smoke from a camp past them.`;
    return rng.pick(['Smoke on the horizon, from a camp that wasn’t there before.', 'Smoke out past the fence at dusk: somebody’s camped out there, watching.']);
  },
  vultures(_state, rng) {
    return rng.pick([
      'A Vulture rode slowly past the gate today, looking the fence over, and didn’t wave.',
      'Black feathers tied to the fence in the night. The Vultures want the Depot to know they’ve been looking.',
    ]);
  },
  // A warband's signs are the warband itself, on the road (`startWarband` says so).
  warband() {
    return '';
  },
  fever(state, rng) {
    const home = state.survivors.filter(atDepot);
    const who = home.length > 0 ? rng.pick(home) : undefined;
    return who ? `A cough going round. ${who.firstName} has had it two days now, and says it’s nothing.` : 'A cough going round the Depot.';
  },
};

/**
 * The storyteller's day (from `advanceTime`, after the Depot's): signs once the next crisis is near, then the crisis
 * on its day (a day later if a raid is still at the gate or the whole Depot is on the road east), then the fever
 * going round if there is one. A day skipped while away still brings it, on the first day played after.
 */
export function playStorytellerDay(state: GameState, day: number): void {
  const st = storyteller(state, day);
  playFever(state, day);
  if (state.haven?.road) return;
  const rng = new Rng(`story:${state.seed}:${st.count}`);
  if (st.kind === undefined && day >= st.next - CRISIS_WARN_DAYS) {
    const options = kinds(state, day);
    if (options.length === 0) {
      // Nothing can come yet (a new game before raids open, nobody home): try again in a day.
      st.next = day + 1 + CRISIS_WARN_DAYS;
      return;
    }
    st.kind = rng.weightedBy(options, (o) => o.weight).kind;
    st.warned = day;
    // A warband sets out now, and walks till it gets there (§9.17); with nowhere far enough to set out from, raiders come instead.
    if (st.kind === 'warband') {
      const w = startWarband(state, day, rng);
      if (w) st.next = w.arrive;
      else st.kind = 'raiders';
    }
    if (st.kind !== 'warband') addGuildLog(state, day, SIGNS[st.kind](state, rng), ['omen', st.kind]);
  }
  playWarbandDay(state, day);
  if (st.kind === undefined || day < st.next) return;
  if ((st.kind !== 'fever' && openRaid(state)) || (st.kind === 'fever' && st.fever)) {
    st.next = day + 1;
    return;
  }
  const came = bring(state, day, st.kind, rng);
  if (!came) {
    // Nobody to catch it, or nowhere for raiders to come: a day or two late, else it passes over.
    if (day - st.next < 2) {
      st.next = day + 1;
      return;
    }
    delete st.kind;
    delete st.warned;
    st.next = day + gapAfter(state, new Rng(`story:${state.seed}:gap:${st.count}:passed`), day);
    return;
  }
  st.last = day;
  st.count += 1;
  delete st.kind;
  delete st.warned;
  st.next = day + gapAfter(state, new Rng(`story:${state.seed}:gap:${st.count}`), day);
}

/** The crisis itself. */
function bring(state: GameState, day: number, kind: CrisisKind, rng: Rng): boolean {
  if (kind === 'fever') return startFever(state, day, rng);
  if (kind === 'warband') return bringWarband(state, day, rng);
  const raid = scheduleRaid(state, day, rng, kind === 'vultures' ? 'vultures' : 'raiders');
  if (!raid) return false;
  raid.size = raidSize(state);
  return true;
}

/** The warband gets there (§9.17): broken on the road, it never does; otherwise it's a raid, half as big again. */
function bringWarband(state: GameState, day: number, rng: Rng): boolean {
  const w = state.storyteller!.warband;
  delete state.storyteller!.warband;
  if (!w || w.broken) return true;
  // The outpost it was after is gone: it comes on to the Depot.
  const outpost = w.target !== 'depot' && state.outposts.some((o) => o.locationId === w.target) ? w.target : undefined;
  const raid = scheduleRaid(state, day, rng, 'warband', outpost);
  if (!raid) return false;
  raid.size = +(raidSize(state) * WARBAND_SIZE).toFixed(3);
  return true;
}

// ---------------------------------------------------------------- a fever going round

function startFever(state: GameState, day: number, rng: Rng): boolean {
  const home = state.survivors.filter((s) => atDepot(s) && !hasTrait(s, FEVER_TRAIT));
  if (home.length === 0) return false;
  const first = rng.pick(home);
  addTrait(first, FEVER_TRAIT, { day, rng, source: 'the fever going round the Depot' });
  state.storyteller!.fever = { until: day + rng.int(FEVER_DAYS[0], FEVER_DAYS[1]) };
  addGuildLog(state, day, `${first.firstName} is down with a fever, and it’s going round.`, ['sickness', 'fever', first.id]);
  return true;
}

/** How likely someone at home catches it today. */
export function feverSpread(state: GameState): number {
  return Math.max(FEVER_SPREAD_MIN, FEVER_SPREAD[difficulty(state)] - FEVER_INFIRMARY * workingLevel(state, 'infirmary'));
}

/** Each day it lasts, anyone at home who hasn't got it may catch it; then it burns out. */
function playFever(state: GameState, day: number): void {
  const st = state.storyteller;
  if (!st?.fever) return;
  const sick = state.survivors.filter((s) => hasTrait(s, FEVER_TRAIT));
  if (day > st.fever.until || sick.length === 0) {
    delete st.fever;
    addGuildLog(state, day, 'The fever has burned itself out.', ['sickness', 'fever']);
    return;
  }
  const rng = new Rng(`story:${state.seed}:fever:${day}`);
  const chance = feverSpread(state);
  for (const s of state.survivors) {
    if (!atDepot(s) || hasTrait(s, FEVER_TRAIT) || !rng.chance(chance)) continue;
    addTrait(s, FEVER_TRAIT, { day, rng, source: 'the fever going round the Depot' });
    addGuildLog(state, day, `${s.firstName} has caught the fever.`, ['sickness', 'fever', s.id]);
  }
}
