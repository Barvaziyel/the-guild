/**
 * What people want (§4.8, 3.19.0, step 7): now and then someone at home wants something, at most one each and a few
 * at once across the Depot, with a deadline:
 *
 * - to go to a place: back where someone they loved died, or (the Curious more than anyone) somewhere little seen;
 * - a trinket of a kind, to wear;
 * - a nemesis dead, one that put them down or killed someone close;
 * - a day off: a Depot day at home with no post;
 * - a post at a building that suits them;
 * - not to be sent out with someone they're at odds with.
 *
 * Done in time: stress shed and a little closer to everyone at home; back where a friend died, it lays the ghost
 * (Haunted goes). Let lapse: stress, a few sour days (Resentful), and someone already sour or at the end of their rope
 * may walk out. Aviel (2026-12-01): there's no saying no out loud, it's done or it lapses. A want is said in the yard
 * (`lines.ts`), and shows on their sheet and the top of the Depot's yard.
 *
 * Also here: refusals that grumble (Aviel: "they grumble but go"). Sent out with someone they're feuding with, or back
 * where a friend died while Haunted, they go, unhappily.
 *
 * Its dice are its own (`want:`), so nothing else in the day rolls differently.
 */
import {
  GRUMBLE_FEUD_STRESS,
  GRUMBLE_HAUNT_STRESS,
  WANT_CHANCE,
  WANT_DAYS,
  WANT_DONE_CLOSER,
  WANT_DONE_RELIEF,
  WANT_LAPSE_STRESS,
  WANT_LEAVE_CHANCE,
  WANT_MAX,
} from './constants.ts';
import { addChronicle, addGuildLog } from './chronicle.ts';
import { GEAR, LOCATIONS, getLocation } from './content/index.ts';
import { atDepot, buildingLevel } from './depot/buildings.ts';
import { newId } from './ids.ts';
import { leaveGuild } from './leaving.ts';
import { missing, wantValues } from './lines.ts';
import { locationState } from './locations.ts';
import { adjustRelationship, relationshipLabel } from './relationships.ts';
import { Rng } from './rng.ts';
import { changeStress } from './stats.ts';
import { addTrait, hasTrait, removeTrait } from './traits.ts';
import type { BuildingId, GameState, RunPlan, StatId, Survivor, Want, WantKind } from './types.ts';

/** Someone's open want, if any. */
export function wantOf(state: GameState, id: string): Want | undefined {
  return state.wants?.find((w) => w.who === id);
}

/** The place a death in the Memorial happened at, from how it's told ("Killed by a hound at Maple Street"). */
function placeOfDeath(dead: Survivor): string | undefined {
  const cause = dead.causeOfDeath ?? '';
  return LOCATIONS.find((l) => cause.endsWith(` at ${l.name}`))?.id;
}

/** Which building suits someone's best stat. */
const SUITS: Record<StatId, BuildingId[]> = {
  grit: ['garden', 'bunks'],
  brawn: ['scrapyard', 'training_yard'],
  aim: ['watchtower'],
  wits: ['workshop', 'infirmary', 'radio_tower'],
  nerve: ['firepit', 'watchtower'],
};

interface Candidate {
  kind: WantKind;
  target: string;
  weight: number;
  why?: 'lost' | 'see';
  dead?: string;
}

/** What `s` could want now, and how likely each is. */
function candidates(state: GameState, s: Survivor, rng: Rng): Candidate[] {
  const out: Candidate[] = [];
  const gone = missing(state, s);
  const lostAt = gone ? placeOfDeath(gone) : undefined;
  if (gone && lostAt && locationState(state, lostAt).discovered) out.push({ kind: 'place', target: lostAt, why: 'lost', dead: gone.id, weight: 3 });
  const unseen = LOCATIONS.filter((l) => !l.market && l.id !== 'corwin_dam' && locationState(state, l.id).discovered && locationState(state, l.id).explored < 30);
  if (unseen.length > 0) out.push({ kind: 'place', target: rng.pick(unseen).id, why: 'see', weight: hasTrait(s, 'curious') ? 2 : 0.4 });
  if (!s.equipment.trinket) out.push({ kind: 'trinket', target: rng.pick(GEAR.filter((g) => g.slot === 'trinket')).id, weight: 1 });
  const close = new Set([s.id, ...(gone ? [gone.id] : [])]);
  const foe = state.nemeses.find((n) => n.status === 'atLarge' && (n.downed.some((id) => close.has(id)) || n.killed.some((id) => close.has(id))));
  if (foe) out.push({ kind: 'nemesis', target: foe.id, weight: 4 });
  out.push({ kind: 'rest', target: s.id, weight: s.stress >= 50 ? 2.5 : 0.5 });
  const best = (Object.keys(s.stats) as StatId[]).reduce((a, b) => (s.stats[b] > s.stats[a] ? b : a));
  const fits = SUITS[best].filter((b) => buildingLevel(state, b) > 0 && !(s.post && 'building' in s.post && s.post.building === b));
  if (fits.length > 0) out.push({ kind: 'post', target: rng.pick(fits), weight: 1 });
  for (const o of state.survivors) {
    if (o === s || o.status === 'dead' || o.status === 'left') continue;
    const label = relationshipLabel(state, s.id, o.id);
    if (label === 'feud' || label === 'rival') out.push({ kind: 'apart', target: o.id, weight: label === 'feud' ? 3 : 0.8 });
  }
  return out;
}

/** What the news says when someone starts wanting it. */
function wantNews(state: GameState, s: Survivor, w: Want): string {
  const v = wantValues(state, w);
  switch (w.kind) {
    case 'place': {
      const dead = state.memorial.find((d) => d.id === w.dead);
      return w.why === 'lost' && dead ? `${s.firstName} wants to go back to ${v.place}, where ${dead.firstName} died.` : `${s.firstName} wants to see ${v.place} for ${pronoun(s)}self.`;
    }
    case 'trinket':
      return `${s.firstName} wants ${v.athing} to keep.`;
    case 'nemesis':
      return `${s.firstName} wants ${v.nemesis} dead.`;
    case 'rest':
      return `${s.firstName} wants a day off, at home with nothing to do.`;
    case 'post':
      return `${s.firstName} wants to work the ${v.building}.`;
    case 'apart':
      return `${s.firstName} doesn’t want to be sent out with ${v.b}.`;
  }
}

const pronoun = (s: Survivor): string => (s.pronouns === 'she' ? 'her' : 'him');

/**
 * A Depot day for wants (from `advanceTime`): those done at home are seen to (a day off, a post, a trinket worn, a
 * nemesis dead), those past their day lapse, and now and then someone starts wanting something.
 */
export function playWantsDay(state: GameState, day: number): void {
  const rng = new Rng(`want:${state.seed}:${day}`);
  for (const w of [...(state.wants ?? [])]) {
    const s = state.survivors.find((x) => x.id === w.who);
    if (!s) {
      drop(state, w);
      continue;
    }
    if (doneAtHome(state, s, w, day)) wantDone(state, w, day, rng);
    else if (day > w.until) {
      // Not sent out with them the whole time: that one's done by waiting.
      if (w.kind === 'apart') wantDone(state, w, day, rng);
      else wantLapsed(state, w, day, rng);
    }
  }
  const open = state.wants ?? [];
  if (open.length >= WANT_MAX || !rng.chance(WANT_CHANCE)) return;
  const who = state.survivors.filter((s) => atDepot(s) && !wantOf(state, s.id) && !hasTrait(s, 'nearly_due'));
  if (who.length === 0) return;
  const s = rng.pick(who);
  const options = candidates(state, s, rng);
  if (options.length === 0) return;
  const c = rng.weightedBy(options, (o) => o.weight);
  const want: Want = {
    id: newId(state, 'want'),
    who: s.id,
    kind: c.kind,
    target: c.target,
    ...(c.why ? { why: c.why } : {}),
    ...(c.dead ? { dead: c.dead } : {}),
    day,
    until: day + rng.int(WANT_DAYS[0], WANT_DAYS[1]),
  };
  state.wants = [...open, want];
  addGuildLog(state, day, wantNews(state, s, want), ['want', s.id]);
}

/** Seen to at the Depot today: a day off is a whole Depot day at home with no post, after they asked. */
function doneAtHome(state: GameState, s: Survivor, w: Want, day: number): boolean {
  switch (w.kind) {
    case 'rest':
      return day > w.day && atDepot(s) && !s.post;
    case 'post':
      return !!s.post && 'building' in s.post && s.post.building === w.target;
    case 'trinket':
      return s.equipment.trinket?.defId === w.target;
    case 'nemesis':
      return state.nemeses.find((n) => n.id === w.target)?.status === 'dead';
    default:
      return false;
  }
}

function drop(state: GameState, w: Want): void {
  state.wants = (state.wants ?? []).filter((x) => x !== w);
  if (state.wants.length === 0) delete state.wants;
}

/** What it meant to them, in the Chronicle. */
const DONE_CHRONICLE: Record<WantKind, string> = {
  place: 'Got to go to {place}.',
  trinket: 'Got the {thing} wanted for so long.',
  nemesis: 'Saw {nemesis} dead, at last.',
  rest: 'Had a day off, and needed it.',
  post: 'Got to work the {building}.',
  apart: 'Was kept off {b}’s crew, as asked.',
};

const LAPSED_CHRONICLE: Record<WantKind, string> = {
  place: 'Asked to go to {place}, and nobody listened.',
  trinket: 'Wanted {athing}, and none turned up.',
  nemesis: 'Wanted {nemesis} dead. It still walks.',
  rest: 'Asked for a day off. Didn’t get one.',
  post: 'Asked to work the {building}, and was ignored.',
  apart: 'Was sent out with {b}, after asking not to be.',
};

const fill = (text: string, v: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m);

export function wantDone(state: GameState, w: Want, day: number, rng: Rng): void {
  const s = state.survivors.find((x) => x.id === w.who);
  drop(state, w);
  if (!s) return;
  const v = wantValues(state, w);
  changeStress(s, -WANT_DONE_RELIEF, { rng, day, source: 'getting what they wanted' });
  for (const o of state.survivors.filter(atDepot)) if (o !== s) adjustRelationship(state, s.id, o.id, WANT_DONE_CLOSER, { day, everyday: true, silent: true });
  addChronicle(s, day, fill(DONE_CHRONICLE[w.kind], v), ['want']);
  // Back where a friend died, and the ghost laid.
  if (w.kind === 'place' && w.why === 'lost' && hasTrait(s, 'haunted')) removeTrait(s, 'haunted', day, `went back to ${v.place}`);
  addGuildLog(state, day, `${s.firstName} got what ${s.pronouns === 'she' ? 'she' : 'he'} wanted: ${fill(DONE_CHRONICLE[w.kind], v).replace(/^\w/, (c) => c.toLowerCase()).replace(/\.$/, '')}.`, ['want', s.id]);
}

export function wantLapsed(state: GameState, w: Want, day: number, rng: Rng): void {
  const s = state.survivors.find((x) => x.id === w.who);
  drop(state, w);
  if (!s) return;
  const v = wantValues(state, w);
  const sour = hasTrait(s, 'resentful') || s.stress >= 80;
  changeStress(s, WANT_LAPSE_STRESS, { rng, day, source: 'being ignored' });
  addChronicle(s, day, fill(LAPSED_CHRONICLE[w.kind], v), ['want']);
  addTrait(s, 'resentful', { day, rng, source: 'being ignored' });
  if (sour && rng.chance(WANT_LEAVE_CHANCE)) {
    leaveGuild(state, s, day, 'Fed up with being ignored.', rng);
    return;
  }
  addGuildLog(state, day, `${s.firstName} is sore about it: ${fill(LAPSED_CHRONICLE[w.kind], v).replace(/^\w/, (c) => c.toLowerCase())}`, ['want', s.id]);
}

/** A crew home: anyone who wanted to go there has been. */
export function wantsAfterRun(state: GameState, crew: string[], locationId: string, day: number): void {
  const rng = new Rng(`want:${state.seed}:run:${day}:${locationId}`);
  for (const w of [...(state.wants ?? [])]) {
    if (w.kind === 'place' && w.target === locationId && crew.includes(w.who)) wantDone(state, w, day, rng);
  }
}

/**
 * Setting out (Aviel: "they grumble but go"): two feuding in one crew, and someone Haunted sent back where a friend
 * died, go, unhappily (stress, and a line in their Chronicle), and anyone who asked not to be sent out with someone
 * and is has their want lapse. Done before the run is played, so it plays with them as they are.
 */
export function grumbleAtDeparture(state: GameState, plan: RunPlan, day: number): void {
  const crew = plan.crew.map((id) => state.survivors.find((s) => s.id === id)).filter((s): s is Survivor => !!s);
  const rng = new Rng(`want:${state.seed}:grumble:${day}:${plan.crew.join(',')}`);
  const name = getLocation(plan.locationId).name.replace(/^The /, 'the ');
  for (const s of crew) {
    const feuding = crew.filter((o) => o !== s && relationshipLabel(state, s.id, o.id) === 'feud');
    if (feuding.length > 0) {
      changeStress(s, GRUMBLE_FEUD_STRESS, { rng, day, source: 'a crew with a feud in it' });
      addChronicle(s, day, `Sent out with ${feuding.map((o) => o.firstName).join(' and ')} anyway, still feuding.`, ['grumble']);
    }
    if (hauntedThere(state, s, plan.locationId)) {
      changeStress(s, GRUMBLE_HAUNT_STRESS, { rng, day, source: `going back to ${name}` });
      addChronicle(s, day, `Sent back to ${name}, where it happened. Went, and didn’t say a word.`, ['grumble']);
    }
    const w = wantOf(state, s.id);
    if (w?.kind === 'apart' && plan.crew.includes(w.target)) wantLapsed(state, w, day, rng);
  }
}

/** Haunted, and the place is where someone they loved died. */
export function hauntedThere(state: GameState, s: Survivor, locationId: string): boolean {
  if (!hasTrait(s, 'haunted')) return false;
  return state.memorial.some((d) => placeOfDeath(d) === locationId && missing(state, s)?.id === d.id);
}
