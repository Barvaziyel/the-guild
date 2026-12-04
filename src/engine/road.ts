/**
 * Time on the road (§7.2, 3.35.0; Aviel, 2026-12-04): each person can set out on runs for an hour of real time a game
 * day (`ROAD_TIME_PER_DAY`), and a run may go over; once it's used, they're Exhausted until the next day. Going out
 * again the same day costs more of the road's stress, and so do longer runs and more danger (`roadStress`). And places empty out (`PICKED_OVER`): a
 * level's finds shrink as it's explored, so a short place run again and again is soon picked clean.
 */
import { DEPTH_DURATION, EXPLORE_REF_MIN, PICKED_OVER, ROAD_DANGER_STRESS, ROAD_STRESS, ROAD_STRESS_MINUTES, ROAD_TIME_PER_DAY, RUN_AGAIN_STRESS } from './constants.ts';
import { getLocation } from './content/index.ts';
import { exploredAt } from './locations.ts';
import type { GameState, Survivor } from './types.ts';

/** Their time on the road on a game day: how long, and how many runs. */
export function roadOn(s: Survivor, day: number): { ms: number; runs: number } {
  return s.road && s.road.day === day ? { ms: s.road.ms, runs: s.road.runs } : { ms: 0, runs: 0 };
}

/** Real ms of road time left to them on a game day. */
export function roadLeft(s: Survivor, day: number): number {
  return Math.max(0, ROAD_TIME_PER_DAY - roadOn(s, day).ms);
}

/** A run they set out on, of this long, on this day. */
export function noteRoad(s: Survivor, day: number, ms: number): void {
  const was = roadOn(s, day);
  s.road = { day, ms: was.ms + Math.max(0, ms), runs: was.runs + 1 };
}

/** How much of a level's finds are left (1 untouched, down to 1 − PICKED_OVER once it's fully explored). */
export function pickedOver(state: GameState, locationId: string, depth: number): number {
  return 1 - (PICKED_OVER * exploredAt(state, locationId, depth)) / 100;
}

/** The share of a run's exploring a place's level gets for how long it takes: a 10-minute run maps a sixth of an hour's. */
export function exploreScale(locationId: string, depth: number): number {
  const minutes = getLocation(locationId).durationMin * (1 + DEPTH_DURATION * (depth - 1));
  return Math.min(1, minutes / EXPLORE_REF_MIN);
}

/** The road's own stress for a run of this long (real ms) at this danger, with this many runs already that day. */
export function roadStress(ms: number, danger: number, runsBefore: number): number {
  const base = ROAD_STRESS + Math.floor(ms / 60_000 / ROAD_STRESS_MINUTES);
  return Math.round(base * (1 + ROAD_DANGER_STRESS * Math.max(0, danger - 1)) * (1 + RUN_AGAIN_STRESS * runsBefore));
}
