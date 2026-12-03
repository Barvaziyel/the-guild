/**
 * The first week (§9.10, 2.8.0): a new guild's short chain of things to do,
 * one at a time. Each step's goal is read from the game as it is; once it's
 * met, the player collects the reward and the next step begins. The steps are
 * data in content/story.ts.
 */
import { addGuildLog } from './chronicle.ts';
import { FIRST_WEEK, STORY_SEEDS, type StoryGift, type StoryGoal, type StorySeed, type StoryStep } from './content/story.ts';
import { atDepot } from './depot/buildings.ts';
import { lostText, nameTheLost, passThePromise, promiseKeeper } from './lost.ts';
import { Rng } from './rng.ts';
import { fillRoles } from './text.ts';
import { addWanderer } from './depot/recruits.ts';
import { startHaven } from './haven.ts';
import { dayAt, withRng } from './game.ts';
import { getGear, getVehicleDef } from './content/index.ts';
import { fullName } from './text.ts';
import { createVehicle } from './vehicles.ts';
import { openSystem } from './unlocks.ts';
import type { GameState, Resources, StoryBase, StoryEnding } from './types.ts';
import { RESOURCE_IDS } from './types.ts';

/** The first week from the start: its first step, counting from how things stand. */
export function newStory(state: GameState): GameState['story'] {
  return { step: 0, base: storyBase(state) };
}

/** What a step counts from: runs home, in all and at each place. */
export function storyBase(state: GameState): StoryBase {
  const at: Record<string, number> = {};
  let runs = 0;
  for (const [id, l] of Object.entries(state.locations)) {
    if (l.runs > 0) at[id] = l.runs;
    runs += l.runs;
  }
  return { runs, at };
}

/** The step under way, or undefined once the week is done (or this guild never had one). */
export function storyStep(state: GameState): StoryStep | undefined {
  const story = state.story;
  return story ? FIRST_WEEK[story.step] : undefined;
}

/** How far along the step is: met or not, and a count where there is one ("2 of 3"). */
export function storyProgress(state: GameState): { met: boolean; have?: number; need?: number } {
  const step = storyStep(state);
  if (!step) return { met: false };
  return goalProgress(state, step.goal);
}

function goalProgress(state: GameState, goal: StoryGoal): { met: boolean; have?: number; need?: number } {
  switch (goal.kind) {
    case 'kitted': {
      // Nothing in the stash would fill an empty slot on anyone in the guild (at an outpost, they're out of reach).
      const people = state.survivors.filter((s) => s.outpost === undefined);
      const fits = state.stash.some((i) => {
        const slot = getGear(i.defId).slot;
        return slot !== 'trinket' && slot !== 'head' && people.some((s) => !s.equipment[slot]);
      });
      return { met: !fits };
    }
    case 'building': {
      const have = state.buildings[goal.building] ?? 0;
      return { met: have >= goal.level };
    }
    case 'runs': {
      const base = state.story!.base;
      const now = goal.at ? (state.locations[goal.at]?.runs ?? 0) : Object.values(state.locations).reduce((n, l) => n + l.runs, 0);
      const was = goal.at ? (base.at[goal.at] ?? 0) : base.runs;
      const have = Math.min(goal.count, now - was);
      return { met: have >= goal.count, have, need: goal.count };
    }
    case 'corners': {
      const have = Math.min(goal.count, state.corners.searched.length);
      return { met: have >= goal.count, have, need: goal.count };
    }
  }
}

/** Why the reward can't be collected yet, or undefined if it can. */
export function storyProblem(state: GameState): string | undefined {
  const step = storyStep(state);
  if (!step) return 'The Depot has found its feet.';
  if (!storyProgress(state).met) return `Not yet: ${step.goalText.charAt(0).toLowerCase()}${step.goalText.slice(1)}.`;
  return undefined;
}

/** Collect a met step's reward, and start the next. Throws if it isn't met. */
export function claimStory(state: GameState, now: number): StoryEnding {
  const problem = storyProblem(state);
  if (problem) throw new Error(problem);
  const story = state.story!;
  const step = FIRST_WEEK[story.step]!;
  const day = dayAt(state, now);
  const before: Resources = { ...state.resources };
  const gifts: string[] = [];
  withRng(state, (rng) => {
    for (const g of step.gives) give(state, g, day, gifts, rng);
  });
  const supplies: Partial<Resources> = {};
  for (const r of RESOURCE_IDS) if (state.resources[r] !== before[r]) supplies[r] = state.resources[r] - before[r];
  // What it opens in a new guild (3.14.0).
  const opened = (step.opens ?? []).filter((id) => openSystem(state, id, day));
  const ending: StoryEnding = {
    stepId: step.id,
    title: step.title,
    text: step.done,
    ...(Object.keys(supplies).length > 0 ? { supplies } : {}),
    ...(gifts.length > 0 ? { gifts } : {}),
    ...(opened.length > 0 ? { opened } : {}),
  };
  addGuildLog(state, day, `${step.title}: ${step.done}`, ['story', step.id]);
  story.step += 1;
  // A step already done in an older order is passed over (3.14.0).
  while (story.step < FIRST_WEEK.length && story.skip?.includes(FIRST_WEEK[story.step]!.id)) story.step += 1;
  story.base = storyBase(state);
  story.last = ending;
  if (story.step >= FIRST_WEEK.length) {
    // However long it took (3.7.3; Aviel finished on day 14 to "The first week is behind them.").
    addGuildLog(state, day, 'The Depot has found its feet.', ['story']);
    // The week ends with the broadcast: from here on, Haven (§9.11).
    startHaven(state, day);
  }
  return ending;
}

/**
 * The first week's part of a Depot day (3.17.0, step 5): what's heard of Haven before the broadcast, one hint a
 * step done, a day at most; and whoever keeps the promise to the one the Depot lost, kept by someone if they die.
 */
export function playStoryDay(state: GameState, day: number): void {
  passThePromise(state, day);
  const story = state.story;
  if (!story || state.haven) return;
  const heard = story.seeds ?? [];
  if (heard.some((h) => h.day === day)) return;
  const done = new Set([...FIRST_WEEK.slice(0, story.step).map((s) => s.id), ...(story.skip ?? [])]);
  for (const seed of STORY_SEEDS) {
    if (!done.has(seed.after) || heard.some((h) => h.id === seed.id)) continue;
    const text = seedText(state, seed, day);
    if (text === undefined) continue;
    story.seeds = [...heard, { id: seed.id, day, text }];
    addGuildLog(state, day, text, ['story', 'haven', seed.id]);
    return;
  }
}

/** A hint as heard: {a} someone at home, {b} the one who lost someone (settled by the stranger). Undefined if nobody's home. */
function seedText(state: GameState, seed: StorySeed, day: number): string | undefined {
  const lost = seed.id === 'stranger' ? nameTheLost(state, day) : state.lost;
  const b = promiseKeeper(state);
  if (seed.text.includes('{b.') && !b) return undefined;
  if (seed.text.includes('{lost') && !lost) return undefined;
  const home = state.survivors.filter((s) => atDepot(s) && s.id !== b?.id);
  const a = home.length > 0 ? new Rng(`lost:${state.seed}:${seed.id}`).pick(home) : undefined;
  if (seed.text.includes('{a.') && !a) return undefined;
  const roles = { ...(a ? { a } : {}), ...(b ? { b } : {}) };
  return lost ? lostText(seed.text, lost, roles) : fillRoles(seed.text, roles);
}

/** The player has read how the last step went. */
export function seenStory(state: GameState): void {
  if (state.story?.last) state.story.last.seen = true;
}

function give(state: GameState, gift: StoryGift, day: number, gifts: string[], rng: Rng): void {
  switch (gift.kind) {
    case 'supplies':
      for (const r of RESOURCE_IDS) if (gift.change[r]) state.resources[r] = Math.max(0, state.resources[r] + gift.change[r]!);
      return;
    case 'vehicle':
      state.vehicles.push(createVehicle(state, gift.defId, gift.condition));
      gifts.push(`a ${getVehicleDef(gift.defId).name}`);
      return;
    case 'wanderer': {
      const c = addWanderer(state, day, rng);
      gifts.push(`${fullName(c.survivor)}, at the gate`);
      return;
    }
  }
}

