/**
 * Planning a run: how long it takes, what it costs, and whether it's allowed.
 */
import { buyProblems } from '../happenings.ts';
import { floodProblem } from '../seasons.ts';
import { hauntedThere } from '../wants.ts';
import { eliteProblem } from './elites.ts';
import { openRaid, raidAtGate } from '../depot/raids.ts';
import { havenRoadOpen } from '../haven.ts';
import { searchReason } from '../corners.ts';
import { laidUp } from '../depot/buildings.ts';
import { DAY_MS, DEPTH_DURATION, FIRST_TRIP_MIN, HAVEN_ROAD_MINUTES, HUNGER_STRESS, OUTPOST_SHORTCUT, RAID_FULL_FENCE, SNEAKY_DURATION_MULT, STRESS_HIGH } from '../constants.ts';
import { depthOpen, DEPTH_NAMES, locationState, planDepth } from '../locations.ts';
import { outpostNear } from '../outposts.ts';
import { findLocation, getEnemy, getGear, getLocation, getTrait } from '../content/index.ts';
import { crewConflicts } from '../relationships.ts';
import { maxHp } from '../stats.ts';
import { fullName } from '../text.ts';
import { maxTraitHook, mulTraitHook } from '../traits.ts';
import type { GameState, ResourceId, RunPlan, Survivor } from '../types.ts';
import { RESOURCE_IDS } from '../types.ts';
import { crewLimit, findVehicle, gasNeeded, planVehicles, vehicleDef, vehicleName, vehicleProblem } from '../vehicles.ts';
import { lineShare } from '../projects.ts';
import { campAt, onTurf, vultureBand } from '../vultures.ts';
import { marketQuote, tradeCapacity } from '../market.ts';
import { amountOf } from '../text.ts';

function crewOf(state: GameState, plan: RunPlan): Survivor[] {
  const out: Survivor[] = [];
  for (const id of plan.crew) {
    const s = state.survivors.find((x) => x.id === id);
    if (s) out.push(s);
  }
  return out;
}

/**
 * How long the run would take on foot, in ms. The slowest crew member sets
 * the pace; sneaking takes longer. This is also how far the place is: the
 * number of beats, and the walk home after a wreck, come from it.
 */
export function footDuration(state: GameState, plan: RunPlan): number {
  let slowest = 1;
  for (const s of crewOf(state, plan)) slowest = Math.max(slowest, mulTraitHook(s, 'durationMult'));
  const mult = slowest * (plan.approach === 'sneaky' ? SNEAKY_DURATION_MULT : 1);
  return Math.round(placeMinutes(plan) * mult) * 60_000;
}

/** Walking minutes there and back, deeper levels taking longer (§7.10). */
export function placeMinutes(plan: RunPlan): number {
  // A new guild's first trip is short wherever it goes (3.14.0).
  if (plan.first) return FIRST_TRIP_MIN;
  return getLocation(plan.locationId).durationMin * (1 + DEPTH_DURATION * (planDepth(plan) - 1));
}

/** The share of the trip left when it starts from an outpost nearby (§7.9), or rides the Line (§9.6). */
export function shortcut(state: GameState, plan: RunPlan): number {
  return Math.min(outpostNear(state, plan.locationId) ? OUTPOST_SHORTCUT : 1, lineShare(state, plan.locationId));
}

/** Run length in ms: on foot or at the pace of the slowest vehicle, and shorter from an outpost nearby. */
export function runDuration(state: GameState, plan: RunPlan): number {
  // The road east takes as long as it takes, whatever carries them (§9.12).
  if (plan.job === 'haven') return HAVEN_ROAD_MINUTES.home * 60_000;
  const vehicles = planVehicles(state, plan);
  const base = vehicles.length === 0 ? footDuration(state, plan) : Math.round(placeMinutes(plan) * Math.max(...vehicles.map((v) => vehicleDef(v).speed))) * 60_000;
  return Math.round((base * shortcut(state, plan)) / 60_000) * 60_000;
}

/** Rations each crew member needs: one per game day away (some eat more). */
function rationNeeds(state: GameState, plan: RunPlan): { s: Survivor; need: number }[] {
  const days = Math.max(1, Math.ceil(runDuration(state, plan) / DAY_MS));
  return crewOf(state, plan).map((s) => ({ s, need: Math.max(1, maxTraitHook(s, 'rationUse')) * days }));
}

/** Rations the crew needs: one per member per game day away (some eat more). */
export function rationsNeeded(state: GameState, plan: RunPlan): number {
  return rationNeeds(state, plan).reduce((n, r) => n + r.need, 0);
}

/** Rations the crew actually takes: what it needs, or all the Depot has if that's less. */
export function rationsPacked(state: GameState, plan: RunPlan): number {
  return Math.min(rationsNeeded(state, plan), Math.max(0, state.resources.rations));
}

/**
 * Who goes out hungry when the Depot is short: rations go to the crew in
 * order, a full share each, and whoever's share runs out goes without.
 * A crew can always leave, so an empty larder never stops the guild from
 * hunting or scavenging its way out.
 */
export function hungryCrew(state: GameState, plan: RunPlan): Survivor[] {
  let left = Math.max(0, state.resources.rations);
  const hungry: Survivor[] = [];
  for (const { s, need } of rationNeeds(state, plan)) {
    if (left >= need) left -= need;
    else hungry.push(s);
  }
  return hungry;
}

/** Can this survivor be sent out right now? Returns the reason if not. */
export function unavailableReason(s: Survivor): string | undefined {
  if (s.status === 'away') return 'is already out on a run';
  if (s.status !== 'ready') return 'is not available';
  if (s.outpost !== undefined) return `lives at the outpost at ${getLocation(s.outpost).name}`;
  const blocking = s.traits.find((t) => getTrait(t.id).blocksRuns);
  if (blocking) return `is ${getTrait(blocking.id).name.toLowerCase()} and needs rest`;
  return undefined;
}

/**
 * The road east (§9.12, 3.0.0): everyone goes, hurt or not, in vehicles that
 * run or places in a caravan, with the children; nobody may be out, and no
 * raiders on the way. Not the usual checks: those are for crews.
 */
export function havenPlanProblems(state: GameState, plan: RunPlan): string[] {
  const problems: string[] = [];
  const haven = state.haven;
  if (plan.locationId !== 'corwin_dam') problems.push('The road east goes to Corwin Dam.');
  if (!haven || !havenRoadOpen(state)) problems.push('The Depot doesn’t know the way yet.');
  else if (haven.end) problems.push('That’s over now.');
  else if (haven.road) problems.push('The Depot is on the road already.');
  if (state.runs.length > 0) problems.push('A crew is still out. Everyone goes together.');
  const raid = openRaid(state);
  if (raid && (raid.seen !== undefined || raid.defenders !== undefined)) problems.push('Raiders are coming. Deal with them first.');
  const everyone = state.survivors.map((s) => s.id);
  if (everyone.length === 0) problems.push('There is nobody to go.');
  if (plan.crew.length !== everyone.length || !everyone.every((id) => plan.crew.includes(id))) problems.push('Everyone goes.');
  for (const s of state.survivors) {
    if (s.status === 'away') problems.push(`${fullName(s)} is still out.`);
    if (s.outpost !== undefined) problems.push(`${fullName(s)} has to come in from the outpost first.`);
    const searching = searchReason(state, s.id);
    if (searching) problems.push(`${fullName(s)} ${searching}.`);
  }
  for (const id of plan.vehicles ?? []) {
    const v = findVehicle(state, id);
    const why = v ? vehicleProblem(v) : 'is gone';
    if (!v || why) problems.push(`The ${v ? vehicleName(v) : id} ${why}.`);
  }
  const seats = planVehicles(state, plan).reduce((n, v) => n + vehicleDef(v).seats, 0) + (haven?.caravan ?? 0);
  const riders = everyone.length + state.children.length;
  if (seats < riders) problems.push(`Not everyone has a seat: ${riders} to carry, ${seats} seats.`);
  const gas = gasNeeded(state, plan);
  if (gas > state.resources.gas) problems.push(`The vehicles need ${gas} gas; the Depot has ${state.resources.gas}.`);
  if (plan.meds > state.resources.meds || plan.ammo > state.resources.ammo) problems.push('Not enough at the Depot.');
  return problems;
}

/** Problems that stop the run from starting. Empty means the plan is valid. */
export function validatePlan(state: GameState, plan: RunPlan): string[] {
  if (plan.job === 'haven') return havenPlanProblems(state, plan);
  const problems: string[] = [];
  const loc = findLocation(plan.locationId);
  if (!loc) return [`Unknown location: ${plan.locationId}`];
  if (!locationState(state, loc.id).discovered) problems.push(`${loc.name} has not been discovered yet.`);
  // Spring floods (§9.15): nobody gets there till the water goes down.
  const flood = floodProblem(state, loc.id, state.depot.lastDay);
  if (flood) problems.push(flood);
  // Something at a traders' camp (§9.16): still for sale, and the Depot can pay.
  problems.push(...buyProblems(state, plan, state.depot.lastDay));
  const depth = planDepth(plan);
  if (plan.depth !== undefined && (plan.depth < 1 || plan.depth > 3 || !Number.isInteger(plan.depth))) problems.push('That level does not exist.');
  else if (!depthOpen(state, loc.id, depth)) problems.push(`${DEPTH_NAMES[depth - 1]} opens once ${DEPTH_NAMES[depth - 2]!.toLowerCase()} ${depth === 2 ? 'are' : 'is'} fully explored.`);

  // Nobody sets out with raiders at the gate (§9.8).
  if (raidAtGate(state) && !raidAtGate(state)!.outpost) problems.push('Raiders are at the gate. Nobody goes out until it\u2019s over.');

  // Leading the fights means orders over the radio (§7.13).

  if (plan.job === 'assault') {
    // Only where the Vultures have a camp, and the camp is in the outskirts (§7.11).
    if (!campAt(state, plan.locationId)) problems.push('The Vultures have no camp here.');
    else if (depth > 1) problems.push('Their camp is in the outskirts.');
  }

  // The Drive-In is a market: trade runs go there, and only there (§7.14).
  if (loc.market && plan.job !== 'trade') problems.push(`${loc.name} is a market: crews go there to trade.`);
  // Going after the place's elite (3.12.0).
  const elite = eliteProblem(state, plan);
  if (elite) problems.push(elite);
  if (plan.job === 'trade' && !loc.market) problems.push(`There's no market at ${loc.name}.`);
  if (plan.job === 'trade' && depth > 1) problems.push('The market is all in one place.');

  if (plan.job === 'rescue') {
    // Only while someone is calling for help from here, and nobody has gone yet (§10.1).
    const call = state.rescue?.call;
    if (!call || call.locationId !== plan.locationId) problems.push('Nobody is calling for help from here.');
    else if (call.runId) problems.push('A crew is already on the way.');
    else if (depth > 1) problems.push('The call came from the outskirts.');
  }

  if (plan.crew.length < 1) problems.push('Pick at least one survivor.');
  const vehicleIds = plan.vehicles ?? [];
  const limit = crewLimit(state, plan);
  if (plan.crew.length > limit) {
    problems.push(vehicleIds.length === 0 ? `On foot, a crew can have at most ${limit} survivors.` : `The vehicles seat ${limit}.`);
  }
  if (new Set(plan.crew).size !== plan.crew.length) problems.push('A survivor is listed twice.');
  for (const id of plan.crew) {
    const s = state.survivors.find((x) => x.id === id);
    if (!s) {
      problems.push(`Unknown survivor: ${id}`);
      continue;
    }
    const reason = unavailableReason(s) ?? searchReason(state, s.id);
    if (reason) problems.push(`${fullName(s)} ${reason}.`);
  }
  if (problems.length > 0) return problems;

  if (plan.meds < 0 || plan.ammo < 0 || !Number.isInteger(plan.meds) || !Number.isInteger(plan.ammo)) {
    problems.push('Supplies must be whole numbers.');
  }
  if (plan.meds > state.resources.meds) problems.push('Not enough meds at the Depot.');
  if (plan.ammo > state.resources.ammo) problems.push('Not enough ammo at the Depot.');
  if (plan.job === 'trade') problems.push(...tradeProblems(state, plan));

  if (vehicleIds.length > 0) {
    if (new Set(vehicleIds).size !== vehicleIds.length) problems.push('A vehicle is listed twice.');
    for (const id of vehicleIds) {
      const v = findVehicle(state, id);
      if (!v) {
        problems.push(`Unknown vehicle: ${id}`);
        continue;
      }
      const why = vehicleProblem(v);
      if (why) problems.push(`The ${vehicleName(v)} ${why}.`);
    }
    if (plan.crew.length < vehicleIds.length) problems.push('Every vehicle needs someone to drive it.');
    if (plan.approach === 'sneaky') problems.push("Nobody sneaks anywhere in a vehicle. Pick another approach, or walk.");
    const gas = gasNeeded(state, plan);
    if (gas > state.resources.gas) problems.push(`The vehicles need ${gas} gas there and back; the Depot has ${state.resources.gas}.`);
  }
  return problems;
}

/**
 * What the Depot can spare of a supply for a trade (§7.14): what's in the stores, less what this run
 * takes with it anyway (rations for the road, meds and ammo, gas for the vehicles).
 */
export function spareToTrade(state: GameState, plan: RunPlan, r: ResourceId): number {
  const taken = r === 'rations' ? rationsNeeded(state, plan) : r === 'meds' ? plan.meds : r === 'ammo' ? plan.ammo : r === 'gas' ? gasNeeded(state, plan) : 0;
  return Math.max(0, state.resources[r] - taken);
}

/** What's wrong with a trade run's goods, if anything (§7.14). */
export function tradeProblems(state: GameState, plan: RunPlan): string[] {
  const t = plan.trade;
  if (!t) return ['Pick what to take to the market, and what to bring back.'];
  if (!RESOURCE_IDS.includes(t.give) || !RESOURCE_IDS.includes(t.get)) return ['That isn\u2019t something the market deals in.'];
  if (t.give === t.get) return ['Bring back something other than what they take.'];
  if (!Number.isInteger(t.amount) || t.amount < 1) return ['Take at least one thing to trade.'];
  const problems: string[] = [];
  const spare = spareToTrade(state, plan, t.give);
  if (t.amount > spare) problems.push(`The Depot can spare ${amountOf(t.give, spare)} for the market.`);
  const loads = tradeCapacity(state, plan);
  if (t.amount > loads) problems.push(`Packed with goods, this crew can carry ${loads}.`);
  else if (marketQuote(state.market, t) < 1) problems.push(`That isn\u2019t enough for even one ${t.get === 'rations' ? 'ration' : amountOf(t.get, 1).replace(/^1 /, '')}.`);
  else if (t.want !== undefined && (!Number.isInteger(t.want) || t.want < 1)) problems.push('Buy at least one.');
  else if (t.want !== undefined && marketQuote(state.market, t) < t.want) problems.push(`${amountOf(t.give, t.amount)} won\u2019t buy ${amountOf(t.get, t.want)}.`);
  return problems;
}

/** Things worth knowing before sending this crew, none of which stop the run. */
export function planWarnings(state: GameState, plan: RunPlan): string[] {
  const warnings: string[] = [];
  const crew = crewOf(state, plan);
  const name = (id: string): string => crew.find((s) => s.id === id)?.firstName ?? id;
  for (const c of crewConflicts(state, plan.crew)) {
    warnings.push(c.label === 'feud' ? `${name(c.a)} and ${name(c.b)} are feuding.` : `${name(c.a)} and ${name(c.b)} are rivals.`);
  }
  for (const s of crew) {
    // They go, but not gladly (§4.8, 3.19.0).
    if (hauntedThere(state, s, plan.locationId)) warnings.push(`${s.firstName} doesn’t want to go back there.`);
    const apart = state.wants?.find((w) => w.who === s.id && w.kind === 'apart' && plan.crew.includes(w.target));
    if (apart) warnings.push(`${s.firstName} asked not to go out with ${name(apart.target)}.`);
    if (s.hp < maxHp(s) / 2) warnings.push(`${s.firstName} is hurt (${s.hp}/${maxHp(s)} HP).`);
    if (s.stress >= STRESS_HIGH) warnings.push(`${s.firstName} is close to breaking (stress ${s.stress}).`);
    if (!s.equipment.weapon) warnings.push(`${s.firstName} has no weapon.`);
  }
  const needAmmo = crew.some((s) => {
    const w = s.equipment.weapon;
    return w !== undefined && getGear(w.defId).usesAmmo === true;
  });
  if (needAmmo && plan.ammo === 0) warnings.push('Someone carries a gun, but the crew is taking no ammo.');
  for (const n of state.nemeses ?? []) {
    if (n.status !== 'atLarge' || n.locationId !== plan.locationId) continue;
    const kind = getEnemy(n.enemyId).name;
    const settle = crew.filter((s) => n.downed.includes(s.id)).map((s) => s.firstName);
    const scores = settle.length === 0 ? '' : ` ${settle.length === 1 ? `${settle[0]} has` : `${settle.slice(0, -1).join(', ')} and ${settle[settle.length - 1]} have`} a score to settle.`;
    warnings.push(`${n.name[0]!.toUpperCase()}${n.name.slice(1)}, ${/^[AEIOU]/.test(kind) ? 'an' : 'a'} ${kind} the Depot knows by name, haunts this place.${scores}`);
  }
  // The Vultures (§7.11): their turf, and what hitting a camp does.
  if (plan.job === 'assault' && campAt(state, plan.locationId)) {
    if (vultureBand(state) !== 'war') warnings.push('Hitting their camp means war with the Vultures.');
  } else if (onTurf(state, plan.locationId)) {
    const band = vultureBand(state);
    warnings.push(
      band === 'war'
        ? 'The Vultures work here, and they\'re at war with the Depot: if the crew meets them, they\'ll fight.'
        : band === 'wary'
          ? 'The Vultures work here: if the crew meets them, they\'ll want a toll, or a fight.'
          : 'The Vultures work here, so finds are thinner.',
    );
  }
  for (const v of planVehicles(state, plan)) {
    if (v.condition > 0 && v.condition < 30) warnings.push(`The ${vehicleName(v)} is in poor shape (${v.condition}%), so it's more likely to be wrecked.`);
  }
  const left = state.survivors.filter((s) => s.status === 'ready' && s.outpost === undefined && !plan.crew.includes(s.id) && !laidUp(s)).length;
  if (left < RAID_FULL_FENCE) {
    warnings.push(
      left === 0
        ? 'Nobody would be left at home: if raiders come, the Depot is easy pickings.'
        : `Only ${left} would be left at home to hold the fence. Raiders like a thin fence.`,
    );
  }
  const hungry = hungryCrew(state, plan);
  if (hungry.length > 0) {
    const names = hungry.map((s) => s.firstName);
    const who = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
    const one = hungry.length === 1;
    const lead = state.resources.rations <= 0 ? 'No rations at the Depot' : 'Not enough rations for everyone';
    warnings.push(`${lead}: ${who} ${one ? 'goes' : 'go'} out hungry (+${HUNGER_STRESS} stress${one ? '' : ' each'}).`);
  }
  return warnings;
}
