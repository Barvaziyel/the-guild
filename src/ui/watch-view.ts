/**
 * Watching a crew out on a run (§7.17, 3.20.0; Aviel, 2026-12-02: "something you can watch in realtime while
 * they're on a run"). The run screen shows them on their way, side-on across the place, with the little things
 * people do on the way, and when something happens to them while you watch, it plays out: a fight blow by blow on
 * the battle stage, anything else as a stamp dropping in, the ground shaking under a hazard. Only live: what
 * happened before the screen was opened is in the log, not played again.
 */
import { Rng, dueBack, heldAt, ledFightNow, radioWaiting, seating, visibleBeats, type Beat, type GameState, type Run } from '../engine/index.ts';
import type { TrailDoing, TrailModel } from '../scene/index.ts';
import { FRAME_MS } from './battle-view.ts';
import type { Cue } from './sound-view.ts';
import { figureLook } from './yard-view.ts';

/** A moment other than a fight holds them while its lines are told, one after another, this long each (at most four). */
export const LINE_MS = 3200;
const MOMENT_LINES = 4;
const STAMP_TAIL_MS = 800;
/** A fight starts a beat after it comes, and stays on its end a while, ms. */
export const FIGHT_LEAD_MS = 1200;
export const FIGHT_HOLD_MS = 3500;
/** Opening the screen just as something happens still catches it. */
const GRACE_MS = 1500;

/** How long watching a beat takes. */
export function momentLength(beat: Beat): number {
  if (beat.fight) return FIGHT_LEAD_MS + beat.fight.end.acts.length * FRAME_MS + FIGHT_HOLD_MS;
  return Math.max(1, Math.min(MOMENT_LINES, beat.lines.length)) * LINE_MS + STAMP_TAIL_MS;
}

/** The line of a moment being told at `now`: one after another, the last staying up. */
export function momentLine(m: Moment, now: number): string {
  const lines = m.beat.lines.slice(0, MOMENT_LINES);
  const k = Math.min(lines.length - 1, Math.max(0, Math.floor((now - m.at) / LINE_MS)));
  return lines[k]?.text ?? m.beat.title;
}

/** Something happening right now, while watched: which beat, and since when (epoch ms). */
export interface Moment {
  index: number;
  beat: Beat;
  at: number;
  until: number;
}

/**
 * The moment playing now, if one came while the screen was open (`opened`). Leaving for home isn't one; a fight
 * waiting for the player's word plays on the fight screen, not here.
 */
export function momentNow(run: Run, now: number, opened: number): Moment | undefined {
  const seen = visibleBeats(run, now);
  for (let i = seen.length - 1; i >= 0; i--) {
    const beat = seen[i]!;
    const at = run.departAt + beat.at;
    if (at < opened - GRACE_MS) return undefined;
    // A fight the player was called to is played on the fight screen, not again here.
    const index = run.beats.indexOf(beat);
    if (beat.kind === 'depart' || run.lead?.fights.some((f) => f.fromBeat === index)) continue;
    const until = at + momentLength(beat);
    if (now < until) return { index, beat, at, until };
  }
  return undefined;
}

/** A little thing on the way (Aviel: "walking, plus little things"), for a few seconds now and then. */
interface Little {
  doing: Exclude<TrailDoing, 'walk' | 'still'>;
  from: number;
  to: number;
  who: number;
}

/** Every so often, something: a window this long, and the chance of one in it. */
export const LITTLE_WINDOW_MS = 24_000;
const LITTLE_CHANCE = 0.55;
const LITTLE: { doing: Little['doing']; ms: number; weight: number }[] = [
  { doing: 'look', ms: 4000, weight: 3 },
  { doing: 'point', ms: 3500, weight: 2 },
  { doing: 'rest', ms: 8000, weight: 2 },
];

/** The little thing of the window `now` falls in, under way or not: seeded by the run and the window. */
function littleOfWindow(run: Run, now: number, crew: number): Little | undefined {
  if (crew === 0) return undefined;
  const since = now - run.departAt;
  const w = Math.floor(since / LITTLE_WINDOW_MS);
  const rng = new Rng(`little:${run.id}:${w}`);
  if (!rng.chance(LITTLE_CHANCE)) return undefined;
  const kind = rng.weightedBy(LITTLE, (l) => l.weight);
  const start = run.departAt + w * LITTLE_WINDOW_MS + 2000 + rng.int(0, LITTLE_WINDOW_MS - kind.ms - 4000);
  const who = kind.doing === 'point' ? 0 : rng.int(0, crew - 1);
  // Nobody stops to look back alone: one of two or more.
  if (kind.doing === 'look' && crew < 2) return undefined;
  return { doing: kind.doing, from: start, to: start + kind.ms, who };
}

/** The little thing under way at `now`, if any: seeded by the run and the window, the same every time it's looked at. */
export function littleThing(run: Run, now: number, crew: number): Little | undefined {
  const l = littleOfWindow(run, now, crew);
  return l && now >= l.from && now < l.to ? l : undefined;
}

/**
 * How long they take to come to a stop, and to get going again (3.28.2; Aviel: "they stop all of a sudden ... very
 * abrupt"). A little thing starts with them slowing to a halt and ends with them setting off; the screen eases what
 * moves down and up over it. It's a little longer than the screen's clock ticks, so a tick always falls in it.
 */
export const SETTLE_MS = 1300;

/** Who's doing a little thing, and what, in a line under the scene, so it's clear what's going on. */
const LITTLE_LINES: Record<Little['doing'], { crew: string[]; solo: string[] }> = {
  look: {
    crew: ['{name} stops and looks back the way they came.', '{name} hears something behind them and turns.', '{name} looks back. Nothing there, this time.'],
    solo: ['{name} stops and looks back the way {they} came.'],
  },
  point: {
    crew: ['{name} points the way on.', '{name} has spotted a better way through.', '{name} stops and points: that way.'],
    solo: ['{name} stops, looks around, and picks a way on.'],
  },
  rest: {
    crew: ['They stop for a drink and a breather.', 'A rest in the shade, packs off for a minute.', 'They crouch down and catch their breath.'],
    solo: ['{name} crouches down for a drink and a breather.', '{name} stops to catch {their} breath.'],
  },
};

/** The line for a little thing, the same whenever it's looked at. */
export function littleLine(l: Little, names: readonly { first: string; female: boolean }[]): string {
  const pool = LITTLE_LINES[l.doing][names.length === 1 ? 'solo' : 'crew'];
  const line = pool[Math.floor(l.from / 1000) % pool.length]!;
  const who = names[l.who] ?? names[0];
  return line
    .replace('{name}', who?.first ?? 'One of them')
    .replace('{they}', who?.female ? 'she' : 'he')
    .replace('{their}', who?.female ? 'her' : 'his');
}

/** Who is still walking at `now`: the crew, less anyone who died in a beat already watched or gone by. */
function stillWith(run: Run, now: number, playing: Moment | undefined): string[] {
  const gone = new Set(
    visibleBeats(run, now)
      .filter((b) => b !== playing?.beat)
      .flatMap((b) => b.dead ?? []),
  );
  return run.plan.crew.filter((id) => !gone.has(id));
}

export interface Watching {
  /** What's on the screen: the crew on their way, or a fight being played. */
  trail: TrailModel;
  /** A fight playing now: its beat, to play its film on the battle stage. */
  fight?: Moment;
  /** Something other than a fight happening now: it shakes them, for a hazard. */
  moment?: Moment;
  shake: boolean;
  /** A little thing under way, said in a line under the scene (3.28.2). */
  aside?: string;
}

/** What the run screen shows of a crew out there at `now`, opened at `opened`. */
export function watching(state: GameState, run: Run, now: number, opened: number): Watching {
  const moment = momentNow(run, now, opened);
  const ids = stillWith(run, now, moment);
  // Who rides in what; everyone else walks, the one in front first.
  const seats = run.plan.vehicles?.length ? seating(state, run.plan) : [];
  const riding = new Set(seats.flatMap((s) => s.riders));
  const look = (id: string) => {
    const s = state.survivors.find((x) => x.id === id) ?? run.result.crew.find((x) => x.id === id);
    return s ? figureLook(s) : undefined;
  };
  const crew = ids
    .filter((id) => !riding.has(id))
    .flatMap((id) => {
      const s = state.survivors.find((x) => x.id === id) ?? run.result.crew.find((x) => x.id === id);
      const l = look(id);
      return s && l ? [{ key: id, look: l, ...(s.equipment.weapon ? { weapon: s.equipment.weapon.defId } : {}) }] : [];
    });
  const rides = seats.flatMap((seat) => {
    const v = state.vehicles.find((x) => x.id === seat.vehicleId);
    return v ? [{ defId: v.defId, id: v.id, riders: seat.riders.filter((id) => ids.includes(id)).flatMap((id) => look(id) ?? []) }] : [];
  });
  // On the road east they walk the highway, not Haven's gate.
  const place = run.plan.job === 'haven' ? 'road' : run.plan.locationId;
  // Stopped: on the radio, at a fight waiting for the player, or back at the gate by now.
  const stopped = radioWaiting(run, now) !== undefined || ledFightNow(run, now) !== undefined || heldAt(run, now) !== undefined || now >= dueBack(run, now);
  // A little thing: slowing to a halt first, then doing it, then setting off again (3.28.2).
  const l = moment || stopped ? undefined : littleOfWindow(run, now, crew.length);
  const phase = !l || now < l.from || now >= l.to + SETTLE_MS ? undefined : now < l.from + SETTLE_MS ? 'slowing' : now < l.to ? 'doing' : 'starting';
  const little = phase === 'doing' ? l : undefined;
  // Setting off again after something happened to them.
  const after = !moment && !stopped && !phase ? justAfter(run, now, opened) : false;
  const pace: TrailModel['pace'] = phase === 'slowing' ? 'slowing' : phase === 'starting' || after ? 'starting' : undefined;
  const doing: TrailDoing = moment || stopped ? 'still' : (little?.doing ?? 'walk');
  const names = crew.map((c) => {
    const s = state.survivors.find((x) => x.id === c.key) ?? run.result.crew.find((x) => x.id === c.key);
    return { first: s?.firstName ?? 'One of them', female: s?.pronouns === 'she' };
  });
  const trail: TrailModel = {
    place,
    crew,
    ...(rides.length > 0 ? { rides } : {}),
    doing,
    ...(pace ? { pace } : {}),
    ...(little?.doing === 'look' ? { who: little.who } : {}),
    ...(moment && !moment.beat.fight ? { stamp: { kind: moment.beat.kind, title: moment.beat.title, at: moment.at, ms: moment.until - moment.at } } : {}),
  };
  return {
    trail,
    ...(moment?.beat.fight ? { fight: moment } : moment ? { moment } : {}),
    shake: moment !== undefined && !moment.beat.fight && moment.beat.kind === 'hazard',
    ...(l && (phase === 'slowing' || phase === 'doing') && crew.length > 0 ? { aside: littleLine(l, names) } : {}),
  };
}

/** Whether something that happened to them (not a fight) ended just now: they set off again from it. */
function justAfter(run: Run, now: number, opened: number): boolean {
  const m = momentNow(run, now - SETTLE_MS, opened);
  return m !== undefined && !m.beat.fight && m.until <= now;
}

/** The last thing that happened, quietly under the scene while they walk on: its first line. */
export function lastLine(run: Run, now: number, opened: number): string | undefined {
  const playing = momentNow(run, now, opened);
  const seen = visibleBeats(run, now).filter((b) => b !== playing?.beat && b.kind !== 'depart');
  const beat = seen.at(-1);
  return beat ? (beat.lines.at(-1)?.text ?? beat.title) : undefined;
}

/** The sound of a moment as it comes: the stamp's thump, and what it is (a find, a fall). A fight's are its own. */
export function momentCues(beat: Beat): Cue[] {
  if (beat.fight) return [];
  const cues: Cue[] = [{ id: 'stamp', gain: 0.8 }];
  if (beat.kind === 'hazard') cues.push({ id: 'fall', gain: 0.7, delay: 0.15 });
  if (beat.kind === 'scavenge' || beat.kind === 'discovery') cues.push({ id: 'loot', gain: 0.6, delay: 0.35 });
  if (beat.kind === 'rescue') cues.push({ id: 'recruit', gain: 0.5, delay: 0.35 });
  return cues;
}

/** A mark on the trail under the scene: where on the way each thing happened, and what (only once it has). */
export interface TrailMark {
  at: number;
  kind?: Beat['kind'];
  title?: string;
}

/**
 * The marks along the way, as shares of the run: what's happened as its stamp, what's ahead as a dot (no times).
 * What's playing now (`playing`) is still a dot until it has played.
 */
export function trailMarks(run: Run, now: number, playing?: Beat): TrailMark[] {
  const span = Math.max(1, dueBack(run, now) - run.departAt);
  const seen = new Set(visibleBeats(run, now).filter((b) => b !== playing));
  // A fight the crew called home about goes on in a beat of its own once orders come ("Under orders"): one fight,
  // one mark (3.28.2; Aviel: "It shows two swords in the timeline but there was one fight").
  const ordered = new Set((run.lead?.fights ?? []).map((f) => f.fromBeat));
  return run.beats
    .filter((b, i) => b.kind !== 'depart' && b.kind !== 'return' && !ordered.has(i))
    .map((b) => ({ at: Math.min(1, b.at / span), ...(seen.has(b) ? { kind: b.kind, title: b.title } : {}) }));
}
