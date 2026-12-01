/**
 * Someone one of the Depot lost (3.17.0, step 5; Aviel, 2026-11-28): learned of in the first week from a stranger
 * walking east, named on Haven's broadcast among those who reached it, and gone after by the one who lost them,
 * who is the one who goes east (§9.11). If they die or leave first, the one closest to them keeps the promise
 * (Aviel: "they promised the dead original person that if they die they will find their loved one for them").
 * Its own dice (`lost:` and the game's seed), so nothing else changes.
 */
import { addChronicle, addGuildLog } from './chronicle.ts';
import { BROADCAST_NAMES, HAVEN_LOST } from './content/haven.ts';
import { atDepot } from './depot/buildings.ts';
import { partnerOf, relationshipScore } from './relationships.ts';
import { Rng } from './rng.ts';
import { fillRoles } from './text.ts';
import type { GameState, LostOne, Survivor } from './types.ts';

/** A backstory that already says they're looking for someone (the Caravan Kid's sister). */
const SEARCHING = /still looking for (?:his|her) sister/;

/**
 * Settle who the Depot lost, if it isn't settled yet: whoever's story says they're looking for someone, else one of
 * the founders (their story gains it: gone the day the camp burned), else anyone at home. Their name is one the
 * broadcast reads. Undefined when there's nobody to have lost anyone.
 */
export function nameTheLost(state: GameState, day: number): LostOne | undefined {
  if (state.lost) return state.lost;
  const home = state.survivors.filter(atDepot);
  const pool = home.length > 0 ? home : state.survivors;
  if (pool.length === 0) return undefined;
  const rng = new Rng(`lost:${state.seed}`);
  const first = Math.min(...state.survivors.map((s) => s.joinedDay));
  const searching = pool.find((s) => SEARCHING.test(s.backstory));
  const founders = pool.filter((s) => s.joinedDay === first);
  const who = searching ?? (founders.length > 0 ? rng.pick(founders) : rng.pick(pool));
  const relation: LostOne['relation'] = searching ? 'sister' : who.age >= 40 ? rng.pick(['daughter', 'son'] as const) : rng.pick(['sister', 'brother'] as const);
  const sex = relation === 'sister' || relation === 'daughter' ? 'she' : 'he';
  const taken = new Set([...state.survivors, ...state.memorial, ...state.departed, ...(state.children ?? [])].map((s) => s.firstName));
  const names = BROADCAST_NAMES[sex].filter((n) => !taken.has(n));
  const name = rng.pick(names.length > 0 ? names : BROADCAST_NAMES[sex]);
  const lost: LostOne = { name, sex, relation, of: who.id, ofName: who.firstName, ofLast: who.lastName, day };
  state.lost = lost;
  // A founder who hadn't told anyone: from now on it's part of their story.
  if (!searching) who.backstory = `${who.backstory}${lostText(who.joinedDay === first ? HAVEN_LOST.story : HAVEN_LOST.storyLater, lost, { a: who })}`;
  return lost;
}

/** A line about the lost one: {lost} their name, {relation}, {lost.her} her or him, and anyone's roles. */
export function lostText(text: string, lost: LostOne, roles: Record<string, Survivor> = {}): string {
  return fillRoles(text, roles)
    .replaceAll('{lost.her}', lost.sex === 'she' ? 'her' : 'him')
    .replaceAll('{relation}', lost.relation)
    .replaceAll('{lost}', lost.name);
}

/** Who keeps the promise now: the one who lost them, or whoever took it up after them. Undefined if they're gone. */
export function promiseKeeper(state: GameState): Survivor | undefined {
  const lost = state.lost;
  if (!lost) return undefined;
  const id = lost.heir?.id ?? lost.of;
  return state.survivors.find((s) => s.id === id);
}

/**
 * The one keeping the promise died or left: the one closest to them takes it up (their partner, else whoever liked
 * them best, else anyone at home), and says so. Returns them, or undefined if there's nobody, or nothing to do.
 */
export function passThePromise(state: GameState, day: number): Survivor | undefined {
  const lost = state.lost;
  if (!lost || promiseKeeper(state)) return undefined;
  const goneId = lost.heir?.id ?? lost.of;
  const gone = [...state.memorial, ...state.departed].find((s) => s.id === goneId);
  const goneName = gone?.firstName ?? (lost.heir ? 'them' : lost.ofName);
  const others = state.survivors;
  if (others.length === 0) return undefined;
  const partner = partnerOf(state, goneId);
  const friends = others.map((s) => ({ s, score: relationshipScore(state, goneId, s.id) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const home = others.filter(atDepot);
  const heir = partner ?? friends[0]?.s ?? new Rng(`lost:${state.seed}:heir:${day}`).pick(home.length > 0 ? home : others);
  lost.heir = { id: heir.id, day, from: goneId };
  addChronicle(heir, day, lostText(HAVEN_LOST.promised, lost).replaceAll('{dead}', goneName), ['haven', goneId]);
  addGuildLog(state, day, lostText(HAVEN_LOST.promisedNews, lost, { a: heir }).replaceAll('{dead}', goneName), ['haven', heir.id]);
  return heir;
}

/**
 * The four names the broadcast reads the night it's first heard: the one the Depot lost third, the others ones nobody
 * at the Depot has, men's and women's in turn (3.17.0).
 */
export function broadcastNames(state: GameState): string[] {
  const lost = state.lost;
  const taken = new Set([...state.survivors.map((s) => s.firstName), ...(lost ? [lost.name] : [])]);
  const rng = new Rng(`lost:${state.seed}:names`);
  const free = (sex: 'he' | 'she'): string[] => BROADCAST_NAMES[sex].filter((n) => !taken.has(n));
  const women = rng.shuffle([...free('she')]);
  const men = rng.shuffle([...free('he')]);
  const others = [men[0], women[0], men[1] ?? women[1]].filter((n): n is string => n !== undefined);
  if (!lost) return [...others, women[1] ?? men[2]!].filter(Boolean);
  return [others[0]!, others[1]!, lost.name, others[2]!];
}
