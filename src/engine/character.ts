/**
 * What kind of Depot it is (§9.14, 3.22.0). What the Depot chooses (decisions, raiders at the gate, captives,
 * strangers and strays, calls for help, the Vultures) leans it two ways: welcoming or wary of strangers, merciful or
 * ruthless. The leanings fade back toward the middle day by day, so what it has done lately counts most (Aviel,
 * 2026-12-02: "recent weighs more"), and each end is a real trade-off (Aviel: "real trade-offs"): who and what comes
 * to the gate, how soon raiders come and what they ask, whether captives stay, how the Vultures feel, and how the
 * Depot's own people take it, by their traits. Its dice are its own (`character:`).
 */
import { getTrait } from './content/index.ts';
import {
  CHARACTER_EFFECTS,
  CHARACTER_FADE,
  CHARACTER_FULL,
  CHARACTER_LEANS,
  CHARACTER_LEAVE_CHANCE,
  CHARACTER_LEAVE_STRESS,
  CHARACTER_MAX,
  CHARACTER_MOOD,
} from './constants.ts';
import { atDepot } from './depot/buildings.ts';
import { addGuildLog } from './chronicle.ts';
import { leaveGuild } from './leaving.ts';
import { Rng } from './rng.ts';
import { changeStress } from './stats.ts';
import type { DepotCharacter, GameState, Lean, Leaning, Survivor } from './types.ts';
import { changeStanding, vulturesActive } from './vultures.ts';

export function character(state: GameState): DepotCharacter {
  return state.character ?? { open: 0, mercy: 0 };
}

/** How far a leaning has gone, from -1 to 1: nothing until the Depot is known for it, full at CHARACTER_FULL. */
export function strength(value: number): number {
  const v = Math.abs(value);
  if (v <= CHARACTER_LEANS) return 0;
  return Math.sign(value) * Math.min(1, (v - CHARACTER_LEANS) / (CHARACTER_FULL - CHARACTER_LEANS));
}

/** What the Depot is known for now: none, one or two of the four ends. */
export function leanings(state: GameState): Leaning[] {
  const c = character(state);
  const out: Leaning[] = [];
  if (c.open > CHARACTER_LEANS) out.push('welcoming');
  if (c.open < -CHARACTER_LEANS) out.push('wary');
  if (c.mercy > CHARACTER_LEANS) out.push('merciful');
  if (c.mercy < -CHARACTER_LEANS) out.push('ruthless');
  return out;
}

/** Whether it's known for one end, at full. */
export function farGone(state: GameState): Leaning[] {
  const c = character(state);
  const out: Leaning[] = [];
  if (Math.abs(strength(c.open)) >= 1) out.push(c.open > 0 ? 'welcoming' : 'wary');
  if (Math.abs(strength(c.mercy)) >= 1) out.push(c.mercy > 0 ? 'merciful' : 'ruthless');
  return out;
}

/** What word on the road says of each end, when the Depot comes to be known for it. */
const KNOWN_FOR: Record<Leaning, string> = {
  welcoming: 'Word on the road is that the Depot’s gate is open to anyone.',
  wary: 'Word on the road is that the Depot doesn’t open its gate to strangers.',
  merciful: 'Word on the road is that the Depot spares those it could have killed.',
  ruthless: 'Word on the road is that nobody crosses the Depot twice.',
};

/** What word on the road says once it isn't known for it any more. */
const NO_LONGER: Record<Leaning, string> = {
  welcoming: 'The road has stopped saying the Depot takes anyone in.',
  wary: 'The road has stopped saying the Depot keeps its gate shut.',
  merciful: 'The road has stopped calling the Depot soft.',
  ruthless: 'The road has stopped saying the Depot is hard.',
};

/** Note in the news when what it's known for changes. */
function noteChange(state: GameState, before: Leaning[], day: number): void {
  const after = leanings(state);
  for (const l of after) if (!before.includes(l)) addGuildLog(state, day, KNOWN_FOR[l], ['character', l]);
  for (const l of before) if (!after.includes(l)) addGuildLog(state, day, NO_LONGER[l], ['character', l]);
}

/** A choice leans the Depot one way or another. */
export function leanTowards(state: GameState, lean: Lean | undefined, day: number): void {
  if (!lean || (!lean.open && !lean.mercy)) return;
  const before = leanings(state);
  const c = character(state);
  const clamp = (v: number): number => Math.max(-CHARACTER_MAX, Math.min(CHARACTER_MAX, Math.round(v * 10) / 10));
  state.character = { open: clamp(c.open + (lean.open ?? 0)), mercy: clamp(c.mercy + (lean.mercy ?? 0)) };
  noteChange(state, before, day);
}

/** What the Depot's character does to the game, as multipliers and additions, from what it's known for now. */
export interface CharacterMods {
  /** Strangers who turn up at the gate, traders, calls for help over the radio: how often, as a share. */
  wanderers: number;
  traders: number;
  rescues: number;
  /** The storyteller's quiet between troubles, and how big a raid is, as shares. */
  raidGap: number;
  raidSize: number;
  /** What raiders at the gate ask, as a share, and what it takes to stare them down, added to the DC. */
  toll: number;
  stareDc: number;
  /** A captive's chance to join, as a share; what it takes to make one talk (added) and what they give up (a share). */
  join: number;
  questionDc: number;
  cache: number;
  /** How the Vultures' standing drifts each Depot day. */
  vultures: number;
}

export function characterMods(state: GameState): CharacterMods {
  const c = character(state);
  const w = strength(c.open);
  const m = strength(c.mercy);
  const E = CHARACTER_EFFECTS;
  const open = <K extends 'wanderers' | 'traders' | 'rescues' | 'raidGap'>(k: K): number => 1 + (w >= 0 ? E.welcoming[k] * w : -E.wary[k] * w);
  return {
    wanderers: open('wanderers') * (m < 0 ? 1 - E.ruthless.wanderers * m : 1),
    traders: open('traders'),
    rescues: open('rescues'),
    raidGap: open('raidGap'),
    raidSize: w < 0 ? 1 - E.wary.raidSize * w : 1,
    toll: 1 + (m >= 0 ? E.merciful.toll * m : -E.ruthless.toll * m),
    stareDc: Math.round(m >= 0 ? E.merciful.stare * m : -E.ruthless.stare * m),
    join: Math.max(0, 1 + (m >= 0 ? E.merciful.join * m : -E.ruthless.join * m)),
    questionDc: m < 0 ? Math.round(-E.ruthless.question * m) : 0,
    cache: m < 0 ? 1 - E.ruthless.cache * m : 1,
    vultures: m >= 0 ? E.merciful.vultures * m : -E.ruthless.vultures * m,
  };
}

/** How someone takes what kind of Depot it is, from -1 (can't stand it) to 1, by their visible traits. */
export function likesIt(state: GameState, s: Survivor): number {
  const c = character(state);
  const w = strength(c.open);
  const m = strength(c.mercy);
  let score = 0;
  for (const t of s.traits) {
    if (t.hidden) continue;
    const h = getTrait(t.id).hooks?.character;
    if (h) score += (h.open ?? 0) * w + (h.mercy ?? 0) * m;
  }
  return Math.max(-1, Math.min(1, score));
}

/** Why someone walks out over it: the end they couldn't stand. */
const LEAVES_OVER: Record<Leaning, string> = {
  welcoming: 'Couldn’t sleep with the gate open to anyone who walked up.',
  wary: 'Couldn’t stand a Depot that shut its gate on people.',
  merciful: 'Had no patience left for a Depot that let its enemies walk away.',
  ruthless: 'Couldn’t stomach what the Depot had become.',
};

/**
 * A Depot day of it: both leanings ease back toward the middle; people's stress eases or builds by how they take it;
 * one who can't stand it any more may walk out; the Vultures' standing drifts with how merciful the Depot is.
 */
export function playCharacterDay(state: GameState, day: number): void {
  const c = state.character;
  if (!c) return;
  const before = leanings(state);
  state.character = { open: Math.round(c.open * CHARACTER_FADE * 100) / 100, mercy: Math.round(c.mercy * CHARACTER_FADE * 100) / 100 };
  noteChange(state, before, day);
  const rng = new Rng(`character:${state.seed}:${day}`);
  const far = farGone(state);
  for (const s of state.survivors.filter(atDepot)) {
    const like = likesIt(state, s);
    if (like === 0) continue;
    changeStress(s, -like * CHARACTER_MOOD, { rng, day, source: 'what the Depot has become' });
    if (like <= -1 && s.stress >= CHARACTER_LEAVE_STRESS && far.length > 0 && rng.chance(CHARACTER_LEAVE_CHANCE)) {
      leaveGuild(state, s, day, LEAVES_OVER[far.find((l) => againstIt(s, l)) ?? far[0]!], rng);
    }
  }
  const drift = characterMods(state).vultures;
  if (drift !== 0 && vulturesActive(state) && rng.chance(Math.abs(drift))) changeStanding(state, Math.sign(drift), day);
}

/** Whether someone's traits pull against an end. */
function againstIt(s: Survivor, l: Leaning): boolean {
  const sign = l === 'welcoming' || l === 'merciful' ? 1 : -1;
  const key = l === 'welcoming' || l === 'wary' ? 'open' : 'mercy';
  return s.traits.some((t) => !t.hidden && (getTrait(t.id).hooks?.character?.[key] ?? 0) * sign < 0);
}
