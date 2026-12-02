/**
 * What comes and goes in the Reach (§9.16, 3.24.0; Aviel, 2026-12-02: a crashed convoy, a nest that spreads, a
 * herd to hunt, and a traders' camp, "a second market for a few days with special items"). Every day or two
 * something turns up at a place the Depot knows, stays a while, and goes:
 *
 * - a crashed convoy: the first crew there strips it (any job but trading);
 * - a herd passing: a hunt there brings back rations by the sackful;
 * - a traders' camp: a few special things for sale, prime and hard to find, bought by a crew that carries the price there;
 * - a nest of hollows: the place is more dangerous, with hollows in half its fights, and it spreads to a place next
 *   to it every so often (to three at most) till a hunt burns it out.
 *
 * Its dice are its own (`reach:`), so nothing else changes. On a run, `expedition/happenings.ts` plays it.
 */
import { getEnemy, getLocation, LOCATIONS } from './content/index.ts';
import {
  CAMP_OFFERS,
  HAPPENING_DAYS,
  HAPPENING_GAP,
  HAPPENING_WEIGHTS,
  NEST_DANGER,
  NEST_MAX,
  NEST_SPREAD,
} from './constants.ts';
import { addGuildLog } from './chronicle.ts';
import type { EncounterDef, LocationDef } from './content/locations.ts';
import { locationState } from './locations.ts';
import { Rng } from './rng.ts';
import { isOpen } from './unlocks.ts';
import { neighbours } from './vultures.ts';
import { RESOURCE_IDS, type CampOffer, type GameState, type Happening, type HappeningKind, type HappeningNews, type Quality, type ReachState, type ResourceId, type RunPlan } from './types.ts';

export const HAPPENING_KINDS: readonly HappeningKind[] = ['convoy', 'herd', 'camp', 'nest'];

function reach(state: GameState): ReachState {
  return (state.reach ??= { happenings: [], next: state.depot.lastDay + HAPPENING_GAP[0], count: 0 });
}

/** A place's name in the middle of a sentence: "at the Drowned Mall". */
function mid(placeId: string): string {
  return getLocation(placeId).name.replace(/^The /, 'the ');
}

/** What's in the Reach on `day`: everything that has turned up and isn't gone yet. */
export function happeningsOn(state: GameState, day: number): Happening[] {
  return (state.reach?.happenings ?? []).filter((h) => h.from <= day && (h.until === undefined || h.until > day));
}

/** What's at a place on `day`. */
export function happeningsAt(state: GameState, placeId: string, day: number): Happening[] {
  return happeningsOn(state, day).filter((h) => h.at === placeId);
}

export function nestAt(state: GameState, placeId: string, day: number): Happening | undefined {
  return happeningsAt(state, placeId, day).find((h) => h.kind === 'nest');
}

/** A place as a crew finds it with a nest there: more dangerous, and hollows in as many fights as everything else. */
export function withNest(loc: LocationDef): LocationDef {
  const rest = loc.encounters.reduce((n, e) => n + e.weight, 0);
  const hollows: EncounterDef = { enemies: ['hollow', 'hollow', 'hollow_hulk'], weight: rest };
  return { ...loc, danger: loc.danger + NEST_DANGER, encounters: [...loc.encounters, hollows] };
}

/** Whether a place has animals to hunt: a herd only passes where there are. */
function hasAnimals(loc: LocationDef): boolean {
  return loc.encounters.some((e) => e.enemies.some((id) => getEnemy(id).type === 'feral'));
}

/** Where something can turn up: a place the Depot knows, not the market, not Haven's, with nothing there already. */
function freePlaces(state: GameState, day: number): LocationDef[] {
  const taken = new Set(happeningsOn(state, day).map((h) => h.at));
  return LOCATIONS.filter((l) => !l.market && locationState(state, l.id).discovered && !taken.has(l.id));
}

// ---------------------------------------------------------------- the traders' camp

/** What a camp may have, by the slot it fills: a weapon, something to wear or carry, something to keep. Prime, all of it. */
const CAMP_STOCK: readonly { items: readonly string[]; price: () => [ResourceId, [number, number]][] }[] = [
  { items: ['scattergun', 'hunting_rifle', 'crossbow', 'shock_baton'], price: () => [['scrap', [40, 60]], ['tech', [6, 12]]] },
  { items: ['riot_gear', 'hazmat_suit', 'geiger_counter', 'medkit', 'binoculars', 'multitool', 'lockpicks'], price: () => [['scrap', [30, 50]], ['meds', [3, 6]]] },
  { items: ['lucky_coin', 'music_box', 'rabbits_foot', 'dog_tags'], price: () => [['rations', [15, 25]], ['ammo', [8, 14]]] },
];

function campOffers(rng: Rng): CampOffer[] {
  return CAMP_STOCK.slice(0, CAMP_OFFERS).map((slot) => {
    const price: Partial<Record<ResourceId, number>> = {};
    for (const [res, [lo, hi]] of slot.price()) price[res] = Math.round(rng.int(lo, hi) / 5) * 5 || 5;
    return { item: rng.pick(slot.items), quality: 'prime' as Quality, price };
  });
}

/** Whether the Depot has what an offer costs. */
export function canAffordOffer(state: GameState, offer: CampOffer): boolean {
  return RESOURCE_IDS.every((r) => (offer.price[r] ?? 0) <= state.resources[r]);
}

// ---------------------------------------------------------------- the news

const TURNS_UP: Record<HappeningKind, (place: string) => string> = {
  convoy: (p) => `Smoke on the road by ${p}: a convoy has gone off it and burned. Whatever it carried is lying there for whoever gets to it first.`,
  herd: (p) => `A herd of deer is moving through ${p}, more than anyone has seen in years. It won’t stay long.`,
  camp: (p) => `Traders have pitched a camp at ${p}, with things on their tables nobody sees at the Drive-In.`,
  nest: (p) => `Hollows have made a nest at ${p}. Something has to be done before it spreads.`,
};

const GOES: Record<Exclude<HappeningKind, 'nest'>, (place: string) => string> = {
  convoy: (p) => `Someone else got to the convoy by ${p}. It’s picked clean now.`,
  herd: (p) => `The herd has moved on from ${p}.`,
  camp: (p) => `The traders at ${p} have packed up and gone.`,
};

// ---------------------------------------------------------------- a day in the Reach

/** Every Depot day: what goes, what spreads, and now and then something new. */
export function playReachDay(state: GameState, day: number): void {
  if (!isOpen(state, 'market')) return;
  const r = reach(state);
  // What's gone: whatever a crew is out for stays till they're back for it.
  r.happenings = r.happenings.filter((h) => {
    if (h.until === undefined || h.until > day || h.taken || h.offers?.some((o) => o.sold)) return true;
    if (h.kind !== 'nest') addGuildLog(state, day, GOES[h.kind](mid(h.at)), ['reach', h.kind, h.at]);
    return false;
  });
  const rng = new Rng(`reach:${state.seed}:${day}`);
  // A nest spreads.
  for (const nest of r.happenings.filter((h) => h.kind === 'nest' && h.spreads !== undefined && h.spreads <= day)) {
    nest.spreads = day + rng.int(NEST_SPREAD[0], NEST_SPREAD[1]);
    if (r.happenings.filter((h) => h.kind === 'nest').length >= NEST_MAX) continue;
    const free = new Set(freePlaces(state, day).map((l) => l.id));
    const next = neighbours(nest.at).filter((id) => free.has(id));
    if (next.length === 0) continue;
    const at = rng.pick(next);
    r.happenings.push({ id: `h${++r.count}`, kind: 'nest', at, from: day, spreads: day + rng.int(NEST_SPREAD[0], NEST_SPREAD[1]) });
    addGuildLog(state, day, `The hollows from ${mid(nest.at)} have spread to ${mid(at)}.`, ['reach', 'nest', at]);
  }
  if (day < r.next) return;
  r.next = day + rng.int(HAPPENING_GAP[0], HAPPENING_GAP[1]);
  const places = freePlaces(state, day);
  const nests = r.happenings.filter((h) => h.kind === 'nest').length;
  const camp = r.happenings.some((h) => h.kind === 'camp');
  const options: { kind: HappeningKind; places: LocationDef[] }[] = [
    { kind: 'convoy', places },
    { kind: 'herd', places: places.filter(hasAnimals) },
    { kind: 'camp', places: camp ? [] : places },
    { kind: 'nest', places: nests >= NEST_MAX ? [] : places },
  ];
  const open = options.filter((o) => o.places.length > 0);
  if (open.length === 0) return;
  const pick = rng.weightedBy(open, (o) => HAPPENING_WEIGHTS[o.kind]);
  const at = rng.pick(pick.places).id;
  const h: Happening = { id: `h${++r.count}`, kind: pick.kind, at, from: day };
  if (pick.kind === 'nest') h.spreads = day + rng.int(NEST_SPREAD[0], NEST_SPREAD[1]);
  else {
    const [lo, hi] = HAPPENING_DAYS[pick.kind];
    h.until = day + rng.int(lo, hi);
  }
  if (pick.kind === 'camp') h.offers = campOffers(rng);
  r.happenings.push(h);
  addGuildLog(state, day, TURNS_UP[pick.kind](mid(at)), ['reach', pick.kind, at]);
}

// ---------------------------------------------------------------- runs

/** What a crew planned this way would go for at the place, if anything: the convoy (any job but trading), the herd (a hunt), a camp's offer (`buy`). */
export function happeningFor(state: GameState, plan: RunPlan, day: number): Happening | undefined {
  const here = happeningsAt(state, plan.locationId, day);
  if (plan.buy !== undefined) return here.find((h) => h.kind === 'camp' && h.offers?.[plan.buy!] && !h.offers[plan.buy!]!.sold);
  if (plan.job === 'trade' || plan.job === 'haven') return undefined;
  const convoy = here.find((h) => h.kind === 'convoy' && !h.taken);
  if (convoy) return convoy;
  return plan.job === 'hunt' ? here.find((h) => h.kind === 'herd' && !h.taken) : undefined;
}

/** Why a crew can't buy what's asked: nothing there, sold, or more than the Depot has. */
export function buyProblems(state: GameState, plan: RunPlan, day: number): string[] {
  if (plan.buy === undefined) return [];
  const camp = happeningsAt(state, plan.locationId, day).find((h) => h.kind === 'camp');
  const offer = camp?.offers?.[plan.buy];
  if (!offer) return ['There’s no camp there to buy from.'];
  if (offer.sold) return ['Another crew has gone to buy that.'];
  if (plan.job === 'trade') return ['A crew trading at the market can’t buy at a camp too.'];
  return canAffordOffer(state, offer) ? [] : ['The Depot can’t pay what the traders ask.'];
}

/** Starting a run: what it goes for is kept for it, and a camp's price goes in the packs. */
export function claimHappening(state: GameState, plan: RunPlan, runId: string): void {
  if (!plan.happening) return;
  const h = state.reach?.happenings.find((x) => x.id === plan.happening);
  if (!h) return;
  if (h.kind === 'camp' && plan.buy !== undefined) {
    const offer = h.offers![plan.buy]!;
    offer.sold = runId;
    for (const r of RESOURCE_IDS) state.resources[r] -= offer.price[r] ?? 0;
  } else h.taken = runId;
}

/**
 * A crew back (§9.16): what it went for is gone if it got there, free again if it didn't (and still there to be
 * had); a nest it burnt out is gone. The price of something it never got to buy comes back in the packs, as
 * anything carried does.
 */
export function applyHappeningNews(state: GameState, news: readonly HappeningNews[] | undefined, runId: string, day: number): void {
  const r = state.reach;
  if (!r) return;
  for (const n of news ?? []) {
    const h = r.happenings.find((x) => x.id === n.id);
    if (!h) continue;
    if (n.burnt) {
      r.happenings = r.happenings.filter((x) => x !== h);
      addGuildLog(state, day, `The nest at ${mid(h.at)} has been burnt out.`, ['reach', 'nest', 'burnt', h.at]);
      continue;
    }
    if (h.kind === 'camp') {
      const offer = h.offers?.find((o) => o.sold === runId);
      if (offer && n.reached) h.offers = h.offers!.filter((o) => o !== offer);
      else if (offer) delete offer.sold;
      continue;
    }
    if (h.taken !== runId) continue;
    if (n.reached) r.happenings = r.happenings.filter((x) => x !== h);
    else delete h.taken;
  }
  // Anything this run held that it never reported on (a crew all lost) comes free again.
  for (const h of r.happenings) {
    if (h.taken === runId) delete h.taken;
    for (const o of h.offers ?? []) if (o.sold === runId) delete o.sold;
  }
}
