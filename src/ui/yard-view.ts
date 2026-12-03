/**
 * The yard: who is where at the Depot, for the drawing in `src/scene`, and
 * the line shown when something in it is tapped. Plain TypeScript, tested in Node.
 */
import { yardSeason } from './season-view.ts';
import {
  ADULT_AGE,
  dueBack,
  waitsForWord,
  CHILD_HELP_AGE,
  getAnimal,
  keeperOf,
  BUILDING_IDS,
  PROJECT_IDS,
  projectState,
  workingOnProject,
  buildingLevel,
  buildingName,
  canWork,
  costText,
  fullName,
  getLocation,
  nextLevel,
  partnerOf,
  postText,
  resting,
  vehicleDef,
  vehicleName,
  workerSlots,
  workingAt,
  type BuildingId,
  type ProjectId,
  type GameState,
  type Run,
  type Survivor,
  Rng,
  yardLine,
} from '../engine/index.ts';
import { HAIR_STYLES, portraitLook } from '../portrait/index.ts';
import { CHILD_SPOTS, GATE_SPOTS, IDLE_SPOTS, PARKING_X, REST_SPOTS } from '../scene/layout.ts';
import { dayPhase, type FigureLook, type YardModel, type YardPerson, type YardSay, type YardTrip } from '../scene/model.ts';
import { routeHash } from './route.ts';
import { ageText } from './family-view.ts';
import { joinNames } from './runs-view.ts';
import { clockTime } from './time.ts';
import { survivorStatus } from './view.ts';
import { omenOf } from './omen-view.ts';
import { characterAtGate } from './character-view.ts';

const LONG_HAIR = new Set(['long', 'ponytail', 'braids', 'locks', 'wild']);
const HATS = new Set(['beanie', 'bandana', 'goggles', 'cowboy', 'straw', 'hardhat', 'headlamp', 'gasmask', 'moto', 'skullhelm', 'firehelm']);

/** A small figure's colors and shape, from the survivor's portrait so the two agree. */
export function figureLook(s: Survivor): FigureLook {
  const look = portraitLook(s);
  const style = HAIR_STYLES[look.hairIndex];
  const hurt = s.traits.some((t) => (t.id === 'wounded' || t.id === 'badly_wounded') && !t.hidden);
  return {
    skin: look.skin.base,
    skinShade: look.skin.shade,
    hair: look.hairColor.base,
    hairDark: look.hairColor.dark,
    longHair: style !== undefined && LONG_HAIR.has(style),
    bald: style === 'bald',
    cloth: look.clothColor,
    accent: look.accentColor,
    ...(s.equipment.armor ? { armor: s.equipment.armor.defId } : {}),
    ...(HATS.has(look.accessory) ? { hat: look.accessory as FigureLook['hat'] } : {}),
    hurt,
  };
}

/** How tall a child stands next to the grown-ups: about half at birth, nearly all at 15. */
export function childSize(age: number): number {
  return +(0.5 + (0.5 * Math.min(age, ADULT_AGE)) / ADULT_AGE).toFixed(3);
}

const sheet = (s: Survivor): string => routeHash({ screen: 'survivor', id: s.id, tab: 'stats' });
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** Everyone at home, in order, with partners side by side. */
function idleOrder(state: GameState, idle: Survivor[]): Survivor[] {
  const out: Survivor[] = [];
  for (const s of idle) {
    if (out.includes(s)) continue;
    out.push(s);
    const partner = partnerOf(state, s.id);
    if (partner && idle.includes(partner) && !out.includes(partner)) out.push(partner);
  }
  return out;
}

/** How long after a crew sets out or comes home the yard still shows them going through the gate (3.2.0). */
export const TRIP_WINDOW_MS = 3 * 60_000;

/**
 * Crews setting out or just home (3.2.0), within the last few minutes: on
 * foot each one walks; with vehicles, the vehicles drive and the crew rides.
 * Coming home, only those back at the Depot (not sent on to an outpost).
 */
/** A run this long or longer takes a big pack (3.7.0). */
export const BIG_PACK_MS = 45 * 60_000;

export function yardTrips(state: GameState, now: number, parked: readonly { id: string }[]): YardTrip[] {
  const trips: YardTrip[] = [];
  const recent = (t: number): boolean => t <= now && now - t < TRIP_WINDOW_MS;
  const add = (way: 'out' | 'in', at: number, crew: string[], vehicles: string[], away: number): void => {
    if (vehicles.length > 0) {
      // The crew rides (3.7.2): filling each vehicle's seats in turn, those coming home only if they're back here.
      const riders = crew
        .map((cid) => state.survivors.find((x) => x.id === cid))
        .filter((s): s is NonNullable<typeof s> => s !== undefined && (way === 'out' || (s.status === 'ready' && s.outpost === undefined)))
        .map((s) => figureLook(s));
      let taken = 0;
      vehicles.forEach((id, order) => {
        const v = state.vehicles.find((x) => x.id === id);
        const slot = parked.findIndex((x) => x.id === id);
        if (!v) return;
        const seats = vehicleDef(v).seats;
        const aboard = riders.slice(taken, taken + seats);
        taken += seats;
        if (way === 'out' || slot >= 0) trips.push({ id, vehicle: { defId: v.defId, id, slot: Math.max(0, slot), ...(aboard.length > 0 ? { riders: aboard } : {}) }, way, at, order });
      });
      return;
    }
    crew.forEach((id, order) => {
      const s = state.survivors.find((x) => x.id === id);
      if (!s || (way === 'in' && (s.status !== 'ready' || s.outpost !== undefined))) return;
      // A short run takes a small pack; a long one a big pack with a bedroll (3.7.0).
      trips.push({ id, look: figureLook(s), way, pack: away >= BIG_PACK_MS ? 'big' : 'day', at, order });
    });
  };
  for (const r of state.runs) if (recent(r.departAt)) add('out', r.departAt, r.plan.crew, r.plan.vehicles ?? [], r.returnAt - r.departAt);
  for (const r of state.reports) if (recent(r.returnAt)) add('in', r.returnAt, r.plan.crew, r.plan.vehicles ?? [], r.returnAt - r.departAt);
  return trips;
}

/** The Depot as the drawing shows it, at the hour on the player's clock; with `now`, crews going through the gate. */
export function yardModel(state: GameState, hour: number, day?: number, now?: number): YardModel {
  const people: YardPerson[] = [];
  const home = state.survivors.filter((s) => s.status === 'ready' && s.outpost === undefined);

  // On their cots.
  const infirmary = buildingLevel(state, 'infirmary') > 0;
  const cots = infirmary ? REST_SPOTS.infirmary : REST_SPOTS.bunks;
  home.filter(resting).slice(0, cots.length).forEach((s, slot) => {
    people.push({ id: s.id, look: figureLook(s), place: { kind: 'resting', slot, infirmary }, go: sheet(s), label: `${fullName(s)}. ${survivorStatus(s, day).label}.` });
  });

  // At their posts.
  const working = new Set<string>();
  for (const id of BUILDING_IDS) {
    if (buildingLevel(state, id) === 0) continue;
    workingAt(state, id).slice(0, 3).forEach((s, slot) => {
      working.add(s.id);
      people.push({ id: s.id, look: figureLook(s), place: { kind: 'post', building: id, slot }, go: sheet(s), label: `${fullName(s)} ${lower(postText(state, s))}.` });
    });
  }

  // On a project's crew, while a stage is under way.
  for (const id of PROJECT_IDS) {
    workingOnProject(state, id).slice(0, 3).forEach((s, slot) => {
      working.add(s.id);
      people.push({ id: s.id, look: figureLook(s), place: { kind: 'project', project: id, slot }, go: sheet(s), label: `${fullName(s)} ${lower(postText(state, s))}.` });
    });
  }

  // Everyone else, by the fire and about the yard.
  const idle = idleOrder(state, home.filter((s) => canWork(s) && !working.has(s.id)));
  idle.slice(0, IDLE_SPOTS.length).forEach((s, slot) => {
    const partner = partnerOf(state, s.id);
    const withPartner = partner && idle.includes(partner) ? ` with ${partner.firstName}` : '';
    const where = IDLE_SPOTS[slot]!.pose === 'sit' ? `by the fire${withPartner}` : `about the yard${withPartner}`;
    people.push({ id: s.id, look: figureLook(s), place: { kind: 'idle', slot }, go: sheet(s), label: `${fullName(s)}, taking it easy ${where}.` });
  });

  // The children, in front of the fire, unless they're on the road east with everyone (§9.12).
  const away = new Set(state.haven?.road?.children ?? []);
  state.children
    .filter((c) => !away.has(c.id))
    .sort((a, b) => (a.bornDay ?? 0) - (b.bornDay ?? 0))
    .slice(0, CHILD_SPOTS.length)
    .forEach((c, slot) => {
      const baby = c.age < 2;
      const doing = baby ? '' : c.age >= CHILD_HELP_AGE ? ', helping out about the yard' : ', playing in the yard';
      people.push({
        id: c.id,
        look: { ...figureLook(c), size: childSize(c.age) },
        place: { kind: 'child', slot, baby },
        go: sheet(c),
        label: `${fullName(c)}, ${ageText(c, day ?? state.depot.lastDay)}${doing}.`,
      });
    });

  // At the gate.
  state.depot.recruits.slice(0, GATE_SPOTS.length).forEach((c, slot) => {
    const s = c.survivor;
    people.push({ id: s.id, look: figureLook(s), place: { kind: 'gate', slot }, go: routeHash({ screen: 'recruits' }), label: `${fullName(s)}, at the gate asking to join.` });
  });

  const vehicles = state.vehicles
    .filter((v) => !v.runId)
    .slice(0, PARKING_X.length)
    .map((v) => ({ id: v.id, defId: v.defId, broken: v.condition <= 0, label: v.condition <= 0 ? `The ${vehicleName(v)}, broken down.` : `The ${vehicleName(v)}, ${v.condition}%.` }));

  const buildings = {} as Record<BuildingId, number>;
  for (const id of BUILDING_IDS) buildings[id] = buildingLevel(state, id);

  const projects = {} as Record<ProjectId, { done: number; working: boolean }>;
  for (const id of PROJECT_IDS) {
    const ps = projectState(state, id);
    projects[id] = { done: ps.done, working: ps.work !== undefined };
  }

  const animals = state.animals.map((a) => {
    const keeper = keeperOf(state, a);
    return { id: a.id, kind: a.kind, ...(keeper ? { keeperId: keeper.id } : {}), label: `${a.name}, the ${getAnimal(a.kind).name}.${keeper ? ` Looked after by ${keeper.firstName}.` : ''}` };
  });
  const trips = now !== undefined ? yardTrips(state, now, vehicles) : [];
  // The storyteller's signs (§9.13): smoke before raiders, the Vultures' feathers before them.
  const omen = omenOf(state);
  // What kind of Depot it is, at its gate (§9.14).
  const atGate = characterAtGate(state);
  return {
    buildings,
    projects,
    people,
    trader: state.depot.offers.length > 0,
    vehicles,
    animals,
    phase: dayPhase(hour),
    ...(trips.length > 0 ? { trips } : {}),
    ...(omen ? { omen } : {}),
    ...(atGate ? { character: atGate } : {}),
    // The season (§9.15): snow, leaves, spring's green and rain, summer's haze.
    season: yardSeason(state),
  };
}

/** What a tap on a building says: "Garden, level 2. 2 of 3 working." or what it would cost. */
export function buildingCaption(state: GameState, id: BuildingId): string {
  const level = buildingLevel(state, id);
  const name = buildingName(state, id);
  if (level === 0) {
    const next = nextLevel(state, id);
    return `${name}: not built yet${next ? `. ${costText(next.cost)}` : ''}.`;
  }
  const slots = workerSlots(state, id);
  const crew = slots > 0 ? ` ${workingAt(state, id).length} of ${slots} working.` : '';
  return `${name}, level ${level}.${crew}`;
}

/**
 * Who's out, so an empty yard makes sense: "Rhea and Cal are out at Maple
 * Street, back at 9:40 PM." and "Ava lives at the outpost at the Rail Yard."
 */
export function awayLines(state: GameState, now = 0): string[] {
  const runs = state.runs.map((run: Run) => {
    // Everyone is on the road east (§9.12): no list of names, no time.
    if (waitsForWord(run)) return `The whole Depot is on the road east${state.haven?.road?.children.length ? ', children too' : ''}.`;
    const names = run.plan.crew.map((id) => state.survivors.find((s) => s.id === id)?.firstName).filter((n): n is string => n !== undefined);
    return `${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} out at ${getLocation(run.plan.locationId).name}, back at ${clockTime(dueBack(run, now))}.`;
  });
  const outposts = state.outposts.flatMap((o) => {
    const names = state.survivors.filter((s) => s.outpost === o.locationId).map((s) => s.firstName);
    return names.length === 0 ? [] : [`${joinNames(names)} ${names.length === 1 ? 'lives' : 'live'} at the outpost at ${getLocation(o.locationId).name}.`];
  });
  return [...runs, ...outposts];
}

/** How long a bubble stays up, in seconds. */
export const BUBBLE_SECONDS = 5;
/** When each bubble of a visit comes, in seconds after the yard opens. */
export const BUBBLE_AT: readonly number[] = [1.2, 7.5];

/**
 * A bubble or two a visit to the yard (§4.7, 3.19.0; Aviel, 2026-12-01): one person says something soon after it
 * opens, and now and then, with three or more about, a second a little later. Whoever is in the yard, at home or
 * off on an errand (the bubble goes with them), but not strangers at the gate, the children, anyone at the radio,
 * or anyone coming in through the gate. Seeded by the visit, so it says the same however often the drawing changes.
 */
export function yardBubbles(state: GameState, model: YardModel, seed: string, opened: number): YardSay[] {
  const rng = new Rng(`yard-say:${seed}`);
  const moving = new Set((model.trips ?? []).map((t) => t.id));
  const people = model.people.filter((p) => p.place.kind !== 'gate' && p.place.kind !== 'child' && p.place.kind !== 'radio' && !moving.has(p.id));
  const who = rng.shuffle([...people]).slice(0, people.length >= 3 && rng.chance(0.5) ? 2 : 1);
  const out: YardSay[] = [];
  for (const p of who) {
    const s = state.survivors.find((x) => x.id === p.id);
    const text = s ? yardLine(state, s, rng) : undefined;
    if (!s || !text) continue;
    out.push({ id: s.id, text, from: opened + BUBBLE_AT[out.length]! * 1000, for: BUBBLE_SECONDS });
  }
  return out;
}
