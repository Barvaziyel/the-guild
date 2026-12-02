/**
 * What comes and goes in the Reach, on a run (§9.16, 3.24.0): the crashed convoy a crew strips, the herd a hunt
 * brings down, the traders' camp where the price in the packs becomes something special, and a nest of hollows
 * a hunt burns out at the deepest point. The run goes for what its plan says (`RunPlan.happening`), as it was when
 * the crew set out, so every replay agrees.
 */
import { getGear } from '../content/index.ts';
import {
  CONVOY_FIGHT,
  CONVOY_GEAR,
  CONVOY_HAUL,
  CONVOY_HAUL_PER_DANGER,
  HERD_DC,
  HERD_PREDATORS,
  HERD_RATIONS,
  HERD_SCATTERED,
  NEST_FIGHT,
} from '../constants.ts';
import { createItem } from '../gear.ts';
import { happeningsAt } from '../happenings.ts';
import { RESOURCE_IDS, type CampOffer, type GameState, type Happening, type ResourceId, type RunPlan } from '../types.ts';
import { amountOf } from '../text.ts';
import { addLoot, findGear, lootMult, lootText, resolveFight, richFind } from './beats.ts';
import { buildEncounter, describeGroup, encounterBudget, escortFor } from './combat.ts';
import { bestBy, capitalize, check, say, simBonus, standing, startBeat, type Sim } from './context.ts';

export interface SimHappening {
  h: Happening;
  offer?: CampOffer;
  reached?: boolean;
}

/** What the plan goes for, as it is in the state the run starts from. */
export function happeningOnRun(state: GameState, plan: RunPlan): SimHappening | undefined {
  if (!plan.happening) return undefined;
  const h = state.reach?.happenings.find((x) => x.id === plan.happening);
  if (!h) return undefined;
  const offer = h.kind === 'camp' && plan.buy !== undefined ? h.offers?.[plan.buy] : undefined;
  if (h.kind === 'camp' && !offer) return undefined;
  return { h: structuredClone(h), ...(offer ? { offer: structuredClone(offer) } : {}) };
}

/** A nest at the place when they set out. */
export function nestOnRun(state: GameState, plan: RunPlan, day: number): Happening | undefined {
  return happeningsAt(state, plan.locationId, day).find((h) => h.kind === 'nest');
}

/** The stretch where they get to it. */
export function happeningBeat(sim: Sim): void {
  const on = sim.happening!;
  on.reached = true;
  if (on.h.kind === 'convoy') convoyBeat(sim);
  else if (on.h.kind === 'herd') herdBeat(sim);
  else if (on.h.kind === 'camp') campBeat(sim, on.offer!);
}

function convoyBeat(sim: Sim): void {
  startBeat(sim, 'scavenge', 'The burned convoy');
  say(sim, sim.members.length === 1 ? 'The trucks are where the smoke said: three of them nose-down in the ditch, burned black, their loads strewn across the road.' : 'The trucks are where the smoke said: three of them nose-down in the ditch, burned black, their loads strewn across the road. The crew spreads out.');
  if (sim.rng.chance(CONVOY_FIGHT)) {
    const enemies = buildEncounter(sim, 'raider');
    say(sim, `${capitalize(describeGroup(enemies))} got here first, and ${enemies.length === 1 ? 'isn’t' : 'aren’t'} sharing.`, { tone: 'bad' });
    const fought = resolveFight(sim, enemies, { ambushed: false, drop: false });
    if (fought.end !== 'won' || standing(sim).length === 0) return;
  }
  const finder = bestBy(standing(sim), (m) => simBonus(sim, m, 'wits', ['scavenge']))!;
  const units = (CONVOY_HAUL + CONVOY_HAUL_PER_DANGER * (sim.loc.danger - 1)) * lootMult(finder);
  const taken: Partial<Record<ResourceId, number>> = {};
  // A convoy carried a bit of everything: gas in the tanks, scrap in the bodywork, crates of the rest.
  for (const res of ['gas', 'scrap', 'ammo', 'meds'] as const) {
    const n = richFind(sim, units / 4);
    addLoot(sim, res, n);
    taken[res] = (taken[res] ?? 0) + n;
  }
  say(sim, `${finder.s.firstName} works the wrecks over, crate by crate: ${lootText(taken)}.`, { tone: 'good' });
  if (sim.rng.chance(CONVOY_GEAR)) findGear(sim, finder);
}

function herdBeat(sim: Sim): void {
  startBeat(sim, 'combat', 'The herd');
  say(sim, 'The herd is grazing the verges, dozens of them, heads coming up at every sound.');
  const shot = bestBy(standing(sim), (m) => simBonus(sim, m, 'aim', ['hunt']))!;
  const result = check(sim, shot, 'aim', HERD_DC + sim.loc.danger - 1, ['hunt']);
  const [lo, hi] = result.success ? HERD_RATIONS : HERD_SCATTERED;
  const n = richFind(sim, sim.rng.int(lo, hi) * lootMult(shot));
  addLoot(sim, 'rations', n);
  say(
    sim,
    result.success
      ? `${shot.s.firstName} picks them off one by one before the herd knows where the shots are coming from. Butchered, it comes to ${amountOf('rations', n)}.`
      : `${shot.s.firstName}’s first shot goes wide and the herd scatters into the trees. What’s left on the ground comes to ${amountOf('rations', n)}.`,
    { check: result.info, ...(result.success ? { tone: 'good' as const } : {}) },
  );
  // Something else follows a herd.
  if (standing(sim).length > 0 && sim.rng.chance(HERD_PREDATORS)) {
    const enemies = buildEncounter(sim, 'feral');
    say(sim, `${capitalize(describeGroup(enemies))} ${enemies.length === 1 ? 'was' : 'were'} following the herd too.`, { tone: 'bad' });
    resolveFight(sim, enemies, { ambushed: false, drop: false });
  }
}

function campBeat(sim: Sim, offer: CampOffer): void {
  startBeat(sim, 'trade', 'The traders’ camp');
  say(sim, 'The camp is a ring of carts under tarps, a fire in the middle, and a man with a shotgun across his knees watching the road.');
  const price = RESOURCE_IDS.filter((r) => (offer.price[r] ?? 0) > 0);
  // Whatever got through the road: a fight or a dropped load may have cost some of the price.
  if (price.some((r) => Math.floor(sim.loot[r]) < offer.price[r]!)) {
    say(sim, 'There isn’t enough left in the packs to pay what they ask, and they don’t haggle.', { tone: 'bad' });
    sim.happening!.reached = false;
    return;
  }
  for (const r of price) sim.loot[r] -= offer.price[r]!;
  const item = createItem(sim.state, offer.item, offer.quality);
  sim.items.push(item);
  const buyer = bestBy(standing(sim), (m) => simBonus(sim, m, 'nerve', ['haggle']))!;
  say(sim, `${buyer.s.firstName} counts out the price and takes the ${getGear(offer.item).name.toLowerCase()}, prime, hardly used.`, { tone: 'good' });
}

/** A hunt at a nested place, at the deepest point (§9.16): into the nest, and burn it out. */
export function nestBeat(sim: Sim, nest: Happening): void {
  startBeat(sim, 'combat', 'The nest');
  say(sim, sim.members.length === 1 ? 'The nest is in the dark at the back, a heap of rags and bones that breathes. The hollows in it wake.' : 'The nest is in the dark at the back, a heap of rags and bones that breathes. The crew lights the torches; the hollows in it wake.');
  const enemies = escortFor(sim, encounterBudget(sim) * NEST_FIGHT, 'hollow');
  const fought = resolveFight(sim, enemies.length > 0 ? enemies : buildEncounter(sim, 'hollow'), { ambushed: false, drop: false });
  if (fought.end === 'won' && standing(sim).length > 0) {
    say(sim, 'The torches go into the heap. It burns for a long time, and nothing comes out of it.', { tone: 'good' });
    (sim.happeningNews ??= []).push({ id: nest.id, reached: true, burnt: true });
  }
}
