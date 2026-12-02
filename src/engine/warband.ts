/**
 * The warband (§9.17, 3.25.0; Aviel, 2026-12-02: "a storyteller trouble"): now and then the storyteller sends a
 * warband instead of a raid out of nowhere. It sets out from far out in the Reach and walks the roads toward the
 * Depot or one of its outposts over a real day or two, place by place, on the map for all to see. Three ways to
 * meet it:
 *
 * - **on the road**: a hunt to where it's camped strikes first (`expedition/warband.ts`); broken, it never comes;
 * - **at the gate**: let it come, and get ready; it's a raid when it gets there, half as big again, and it won't talk;
 * - **pull out**: the people at an outpost it's after come home, and it takes what's there and breaks it, with nobody hurt.
 *
 * Its dice are the storyteller's (`story:`).
 */
import { getLocation, LOCATIONS } from './content/index.ts';
import { WARBAND_OUTPOST, WARBAND_WALK } from './constants.ts';
import { addGuildLog } from './chronicle.ts';
import { locationState } from './locations.ts';
import { bringHome, findOutpost, outpostStaff } from './outposts.ts';
import type { Rng } from './rng.ts';
import type { GameState, RunPlan, Warband, WarbandNews } from './types.ts';
import { neighbours } from './vultures.ts';

/** A place's name in the middle of a sentence. */
function mid(placeId: string): string {
  return getLocation(placeId).name.replace(/^The /, 'the ');
}

/** What it's after, in a sentence: "the Depot", "the outpost at the Old Metro". */
export function warbandTarget(w: Warband): string {
  return w.target === 'depot' ? 'the Depot' : `the outpost at ${mid(w.target)}`;
}

/** The warband on the road, if there is one (and not broken). */
export function warbandOnRoad(state: GameState): Warband | undefined {
  const w = state.storyteller?.warband;
  return w && !w.broken ? w : undefined;
}

/** Where it is on `day`: a place on its path, each held for an even share of the walk. */
export function warbandAt(w: Warband, day: number): string {
  const share = (day - w.start) / Math.max(1, w.arrive - w.start);
  return w.path[Math.max(0, Math.min(w.path.length - 1, Math.floor(share * w.path.length)))]!;
}

/** The game day it moves on from where it is on `day` (its arrival, from the last place). */
export function warbandMoves(w: Warband, day: number): number {
  const i = w.path.indexOf(warbandAt(w, day));
  return Math.min(w.arrive, w.start + Math.ceil(((i + 1) * (w.arrive - w.start)) / w.path.length));
}

/** The places next to the Depot: those a new Depot knows. */
const DEPOT_ROADS = LOCATIONS.filter((l) => l.startKnown).map((l) => l.id);

/** The Reach's roads as the Depot knows them, with the Depot on them. */
function roads(state: GameState, id: string): string[] {
  const known = (x: string): boolean => locationState(state, x).discovered && !getLocation(x).market;
  if (id === 'depot') return DEPOT_ROADS.filter(known);
  const out = neighbours(id).filter(known);
  return DEPOT_ROADS.includes(id) ? [...out, 'depot'] : out;
}

/** A path to what it's after: from the farthest known place it can walk from, to the last place before it. */
function pathTo(state: GameState, target: string, rng: Rng): string[] | undefined {
  const from = new Map<string, string>([[target, '']]);
  const depth = new Map<string, number>([[target, 0]]);
  const queue = [target];
  while (queue.length > 0) {
    const at = queue.shift()!;
    for (const next of roads(state, at)) {
      // Only a warband after the Depot walks up to its gate.
      if (from.has(next) || next === 'depot') continue;
      from.set(next, at);
      depth.set(next, depth.get(at)! + 1);
      queue.push(next);
    }
  }
  const far = [...depth.entries()].filter(([id, d]) => id !== 'depot' && d >= 2);
  if (far.length === 0) return undefined;
  const most = Math.max(...far.map(([, d]) => d));
  const start = rng.pick(far.filter(([, d]) => d >= Math.min(most, 3)).map(([id]) => id));
  const path: string[] = [];
  for (let at = start; at !== target; at = from.get(at)!) if (at !== 'depot') path.push(at);
  return path;
}

/** The storyteller sends one: what it's after, its road, when it gets there. Undefined when it has nowhere to walk from. */
export function startWarband(state: GameState, day: number, rng: Rng): Warband | undefined {
  const outposts = state.outposts.map((o) => o.locationId);
  const target = outposts.length > 0 && rng.chance(WARBAND_OUTPOST) ? rng.pick(outposts) : 'depot';
  const path = pathTo(state, target, rng);
  if (!path || path.length === 0) return undefined;
  const st = state.storyteller!;
  const w: Warband = { id: `w${st.count + 1}`, target, path, start: day, arrive: day + rng.int(WARBAND_WALK[0], WARBAND_WALK[1]), at: path[0]! };
  st.warband = w;
  addGuildLog(state, day, `A warband is on the road, camped at ${mid(path[0]!)} and heading for ${warbandTarget(w)}. Smoke from their fires, and a lot of it.`, ['omen', 'warband', path[0]!]);
  return w;
}

/** A day of its walk: the news says when it reaches the next place. */
export function playWarbandDay(state: GameState, day: number): void {
  const w = warbandOnRoad(state);
  if (!w || day >= w.arrive) return;
  const now = warbandAt(w, day);
  if (now === w.at) return;
  w.at = now;
  addGuildLog(state, day, `The warband has moved on to ${mid(now)}, closer to ${warbandTarget(w)}.`, ['omen', 'warband', now]);
}

/** A hunt planned to where the warband is camped goes after it. */
export function warbandFor(state: GameState, plan: RunPlan, day: number): Warband | undefined {
  const w = warbandOnRoad(state);
  return w && plan.job === 'hunt' && day < w.arrive && warbandAt(w, day) === plan.locationId ? w : undefined;
}

/** Why the outpost it's after can't be emptied: no warband for it, or nobody there. */
export function pullOutProblem(state: GameState): string | undefined {
  const w = warbandOnRoad(state);
  if (!w || w.target === 'depot') return 'The warband isn’t after an outpost.';
  if (w.pulledOut) return 'Everyone has already come home from there.';
  if (!findOutpost(state, w.target)) return 'The outpost is gone.';
  if (outpostStaff(state, w.target).length === 0) return 'Nobody is there.';
  return undefined;
}

/** Pull out of the outpost it's after: everyone there comes home; it'll take what's there and break it. */
export function pullOut(state: GameState, day: number): void {
  const problem = pullOutProblem(state);
  if (problem) throw new Error(problem);
  const w = warbandOnRoad(state)!;
  for (const s of outpostStaff(state, w.target)) bringHome(state, s.id, day);
  w.pulledOut = true;
  addGuildLog(state, day, `Everyone came home from the outpost at ${mid(w.target)} ahead of the warband.`, ['warband', 'outpost', w.target]);
}

/** A crew back from meeting it on the road: broken, it's done; otherwise it walks on. */
export function applyWarbandNews(state: GameState, news: WarbandNews | undefined, runId: string, day: number): void {
  const w = state.storyteller?.warband;
  if (!news || !w || w.id !== news.id || w.broken || !news.broken) return;
  w.broken = runId;
  addGuildLog(state, day, `The warband is broken at ${mid(warbandAt(w, day))}. Whatever’s left of it is scattering into the Reach, and it won’t be coming to ${warbandTarget(w)}.`, ['warband', 'broken']);
}
