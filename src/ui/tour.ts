/**
 * The tour: a walk through the game for a new guild. Each step shows a screen,
 * may point at one thing on it (an element with a matching `data-tour`
 * attribute), and explains it in a few sentences, with live numbers where
 * they help. Steps are grouped into parts so the player can skip what they
 * already know. Plain TypeScript so it can be tested in Node.
 */
import {
  CORNERS,
  DAY_MS,
  cornersLeft,
  DILEMMA_DAYS,
  FIRST_WEEK,
  LOCATIONS,
  STRESS_MAX,
  VULTURES_ARRIVE_DAY,
  MAX_CATCHUP_DAYS,
  MAX_CREW,
  LEAD_WAIT,
  RATION_KEEP_DAYS,
  RAID_WAIT,
  RADIO_WAIT,
  dailyUpkeep,
  gardenYield,
  knownLocations,
  storyStep,
  type BuildingId,
  type GameState,
  isOpen,
} from '../engine/index.ts';
import { buildingRow, homeCounts, oneDecimal } from './depot-view.ts';
import type { Route } from './route.ts';
import { joinNames } from './runs-view.ts';

export interface TourPart {
  id: string;
  title: string;
}

export interface TourStep {
  id: string;
  part: string;
  title: string;
  /** The screen this step shows. */
  route: (state: GameState) => Route;
  /** The `data-tour` value of the thing to point at, if any. */
  target?: string;
  text: (state: GameState) => string;
  /**
   * Only once this holds (3.14.0): what the story hasn't opened yet, or the guild hasn't met, isn't in the tour.
   * A new guild's tour is its first day; Settings shows it again with everything open by then.
   */
  when?: (state: GameState) => boolean;
}

export const TOUR_PARTS: readonly TourPart[] = [
  // Reordered in 2.8.2 (Aviel: the corners were under "people"): what's on the
  // Depot first, then supplies, people, runs and building, then what comes up
  // at home, and last what a new guild won't meet for a while.
  { id: 'depot', title: 'The Depot' },
  { id: 'supplies', title: 'Supplies and food' },
  { id: 'people', title: 'Your people' },
  { id: 'runs', title: 'Runs' },
  { id: 'building', title: 'Building' },
  { id: 'trouble', title: 'Raids and decisions' },
  { id: 'later', title: 'Later on' },
];
const depot = (): Route => ({ screen: 'depot', tab: 'today' });
const depotBuildings = (): Route => ({ screen: 'depot', tab: 'buildings' });

const SMALL = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/** "Four survivors", "One survivor", "14 survivors": a count to start a sentence with. */
function countOf(n: number, one: string, many: string): string {
  return `${SMALL[n] ?? n} ${n === 1 ? one : many}`;
}

/** "five real days", "a real day": a span of real days, rounded. */
export function proseDays(days: number): string {
  const n = Math.max(1, Math.round(days));
  return n === 1 ? 'a real day' : `${SMALL[n]?.toLowerCase() ?? n} real days`;
}

/** "10 minutes", "an hour", "2½ hours", in prose. */
export function proseDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const halves = Math.round(minutes / 30) / 2;
  if (halves === 1) return 'an hour';
  const whole = Math.floor(halves);
  return `${whole}${halves > whole ? '½' : ''} hours`;
}

/** Someone to show on the sheet: the first survivor, or the roster if nobody's left. */
function firstSurvivorRoute(state: GameState, tab: 'stats' | 'bonds' | 'story'): Route {
  const s = state.survivors[0];
  return s ? { screen: 'survivor', id: s.id, tab } : { screen: 'roster' };
}

/** The safest known place, for a first run. */
function easiestPlace(state: GameState) {
  return [...knownLocations(state)].filter((l) => !l.market).sort((a, b) => a.danger - b.danger || a.durationMin - b.durationMin)[0];
}

/** What to build first, with what it costs now: up to three suggestions. */
export function firstBuildSuggestions(state: GameState): string[] {
  const ideas: { id: BuildingId; level: number; why: string }[] = [
    { id: 'bunks', level: 2, why: 'to make room for a recruit' },
    { id: 'infirmary', level: 1, why: 'to heal faster' },
    { id: 'watchtower', level: 1, why: 'against raids' },
    { id: 'workshop', level: 1, why: 'to make gear and ammo' },
  ];
  // The first week's note asks for some buildings itself (§9.10): those aren't suggested twice.
  const asked = new Set(FIRST_WEEK.slice(state.story?.step ?? FIRST_WEEK.length).flatMap((step) => (step.goal.kind === 'building' ? [step.goal.building] : [])));
  const out: string[] = [];
  for (const idea of ideas) {
    if (asked.has(idea.id)) continue;
    const row = buildingRow(state, idea.id);
    if (row.level + 1 !== idea.level || !row.next) continue;
    const name = idea.level > 1 ? `${row.name} level ${idea.level}` : `${/^[AEIOU]/.test(row.name) ? 'an' : 'a'} ${row.name}`;
    out.push(`${name} (${row.next.cost}) ${idea.why}`);
    if (out.length === 3) break;
  }
  return out;
}

export const TOUR_STEPS: readonly TourStep[] = [
  // ---------------------------------------------------------------- the Depot
  {
    id: 'welcome',
    part: 'depot',
    title: 'Welcome to the Depot',
    route: () => ({ screen: 'depot' }),
    text: () =>
      'Your people live in an old rail depot, forty years after the Burn. This tour shows what everything is for; skip any part you know.',
  },
  {
    id: 'yard',
    part: 'depot',
    title: 'The yard',
    route: () => ({ screen: 'depot' }),
    target: 'yard',
    text: () =>
      'The Depot as it is right now: who’s at work, by the fire, resting or at the gate. Tap anyone or anything to see what it is.',
  },
  {
    id: 'corners',
    part: 'depot',
    title: 'The Depot’s corners',
    route: () => ({ screen: 'depot' }),
    target: 'corners',
    // Says how far the guild has got, for a tour shown again from Settings (2.8.3).
    text: (state) => {
      const minutes = CORNERS.map((c) => c.minutes);
      const left = cornersLeft(state).length;
      if (left === 0) return 'The old depot had corners nobody had been through, and the Depot has searched them all, so their list under the yard is gone.';
      const opening = left === CORNERS.length ? 'Nobody has been through the old depot yet.' : `${countOf(left, 'corner', 'corners')} of the old depot ${left === 1 ? 'is' : 'are'} still to search.`;
      return `${opening} Under the yard, send someone who’s home to search one: ${Math.min(...minutes)} to ${Math.max(...minutes)} minutes, one at a time, and each holds something.`;
    },
  },
  {
    id: 'dots',
    part: 'depot',
    title: 'Red dots',
    route: depot,
    target: 'tabbar',
    text: () => 'A red dot means something new or waiting: follow the dots to it. A fight or raid that needs your orders shows as a strip up top.',
  },
  {
    id: 'notices',
    part: 'depot',
    title: 'Notices',
    route: () => ({ screen: 'settings' }),
    target: 'notices',
    text: () => 'The game keeps going while it’s closed. Turn this on for a notice when a crew is home or waiting for you, raiders come, or something needs deciding.',
  },
  {
    id: 'days',
    part: 'depot',
    title: 'Days pass',
    route: depot,
    target: 'day',
    text: () => {
      const hours = Math.round(DAY_MS / 3_600_000);
      return `A day passes every ${hours === 1 ? 'hour' : `${hours} real hours`}, open or closed: the Garden grows, people eat, heal and rest. The dial by the day fills as it goes. Away longer than ${MAX_CATCHUP_DAYS} days? Only the last ${MAX_CATCHUP_DAYS} are played.`;
    },
  },

  // ---------------------------------------------------------------- supplies and food
  {
    id: 'supplies',
    part: 'supplies',
    title: 'Six supplies',
    route: depot,
    target: 'resources',
    text: () =>
      'Each supply has its picture, here and wherever it’s spent: scrap builds, rations feed, meds patch people up, ammo feeds guns, tech goes into better things, gas runs vehicles. Tap any small picture in the game to see what it means.',
  },
  {
    id: 'more-supplies',
    part: 'supplies',
    title: 'Getting more',
    route: depot,
    target: 'resources',
    text: () =>
      'Almost everything comes home with crews from runs. The Garden grows rations, the Scrapyard strips scrap, the Workshop makes ammo. Too much of one thing? Trade it at the Drive-In.',
  },
  {
    id: 'garden',
    part: 'supplies',
    title: 'The Garden',
    route: () => ({ screen: 'building', id: 'garden' }),
    target: 'workers',
    text: (state) =>
      `Everyone eats a ration a day, and a few eat two. Right now the Depot eats ${dailyUpkeep(state)} a day, and the Garden grows about ${oneDecimal(gardenYield(state))}. Every gardener, and every level, grows more.`,
  },
  {
    id: 'hungry',
    part: 'supplies',
    title: 'Running out',
    route: () => ({ screen: 'building', id: 'garden' }),
    text: () =>
      `Rations keep ${RATION_KEEP_DAYS} days, then start to go off. Run out and nobody starves, but hungry people can't rest, heal slowly and grow tense.`,
  },
  {
    id: 'seasons',
    part: 'supplies',
    title: 'The seasons',
    route: () => ({ screen: 'depot' }),
    target: 'season',
    text: () =>
      'The year turns every eleven days or so. Winter halves the Garden and brings the cold, so put food by in autumn: from the first frost, nothing goes off. Spring floods the low roads, and summer brings raiders.',
  },

  // ---------------------------------------------------------------- your people
  {
    id: 'roster',
    part: 'people',
    title: 'Your survivors',
    route: () => ({ screen: 'roster' }),
    text: (state) =>
      `${countOf(state.survivors.length, 'survivor', 'survivors')}, each with health and stress. Runs cost stress and home takes it away, so rest people between runs. At ${STRESS_MAX}, someone breaks, and comes out of it changed.`,
  },
  {
    id: 'stats',
    part: 'people',
    title: 'Getting better',
    route: (state) => firstSurvivorRoute(state, 'stats'),
    target: 'stats',
    text: () =>
      'Nobody spends points: people get better at what they do, on runs and at their posts. The i beside Stats says what each one is for.',
  },
  {
    id: 'bonds',
    part: 'people',
    title: 'Who gets along',
    route: (state) => firstSurvivorRoute(state, 'bonds'),
    target: 'bonds',
    text: () =>
      'Hearts are friends, a bolt rivals, a flag a feud, a ring partners. The pictures under each say what it does on a run together and at home, and the planner shows who gets on with the crew you’ve picked.',
  },
  {
    id: 'story',
    part: 'people',
    title: 'Their story',
    route: (state) => firstSurvivorRoute(state, 'story'),
    text: () =>
      'Scars, new traits, friends and feuds, birthdays: what happens to people is written in their Chronicle. Now and then someone wants something, a place or a post or a day off: see to it in time, or they’ll be sore about it.',
  },
  {
    id: 'gear',
    part: 'people',
    title: 'Gear',
    route: () => ({ screen: 'gear' }),
    target: 'gear',
    text: () => 'Everyone’s four slots: weapon, armor, tool, trinket. A red slot is empty while the stash has something for it. Hand gear out at the Depot, before they go.',
  },
  {
    id: 'gate',
    part: 'people',
    title: 'New people',
    route: () => ({ screen: 'recruits' }),
    text: (state) => {
      const { beds, cap } = homeCounts(state);
      const room = beds >= cap ? `all ${cap} beds are taken, so build the Bunks up first` : `${cap - beds} ${cap - beds === 1 ? 'bed is' : 'beds are'} free`;
      return `New people turn up at the gate, or are found and rescued on runs. Taking someone in is free, but needs a free bed (partners share one): ${room}.`;
    },
  },

  // ---------------------------------------------------------------- runs
  {
    id: 'reach',
    part: 'runs',
    title: 'The Reach',
    route: () => ({ screen: 'reach' }),
    target: 'map',
    text: (state) =>
      `You know ${countOf(knownLocations(state).length, 'place', 'places').toLowerCase()}. Each has a danger from 1 to 5 and a ring that fills as you explore it. Question marks are roads nobody has followed yet.`,
  },
  {
    id: 'why-runs',
    part: 'runs',
    title: 'Why go out',
    route: () => ({ screen: 'reach' }),
    target: 'map',
    text: () =>
      'Runs bring home nearly everything. The pictures by each place are what it mostly gives up; dangerous places pay better and hurt more.',
  },
  {
    id: 'market',
    when: (state) => isOpen(state, 'market'),
    part: 'runs',
    title: 'The market',
    route: () => ({ screen: 'reach', id: 'drive_in' }),
    target: 'market',
    text: () =>
      'The Drive-In is a market. Send a crew with goods, rations say, and they bring back something else. The more of one thing the Depot trades, the worse the price, until it settles back.',
  },
  {
    id: 'plan',
    part: 'runs',
    title: 'Planning a run',
    route: (state) => {
      const place = easiestPlace(state);
      return place ? { screen: 'plan', locationId: place.id } : { screen: 'reach' };
    },
    target: 'crew',
    text: (state) => {
      const place = easiestPlace(state);
      const first = place ? ` A good first run: three people scavenging ${place.name.replace(/^The /, 'the ')}.` : '';
      // 3.13.0: places that need the right people.
      return `Pick a crew of 1 to ${MAX_CREW}, then their orders; the pictures under each order say what it does, and the bottom says how risky the run is. Every place has a best part, a locked safe or a sealed door, that takes the right people: its pictures light up when someone in the crew can do it.${first}`;
    },
  },
  {
    id: 'out',
    part: 'runs',
    title: 'Out in real time',
    route: () => ({ screen: 'runs' }),
    text: () => {
      const minutes = LOCATIONS.map((l) => l.durationMin);
      const hours = Math.round(DAY_MS / 3_600_000);
      return `Runs take real time, ${proseDuration(Math.min(...minutes))} to ${proseDuration(Math.max(...minutes))}, even with the game closed. Each person goes out once a game day (${hours} real hours). Open a run to watch them on their way: whatever happens while you watch plays out. The report says what happened, what they took and what they brought back.`;
    },
  },
  {
    id: 'lead',
    when: (state) => isOpen(state, 'lead'),
    part: 'runs',
    title: 'Leading the fights',
    route: (state) => {
      const place = easiestPlace(state);
      return place ? { screen: 'plan', locationId: place.id, step: 'orders' } : { screen: 'reach' };
    },
    target: 'lead',
    text: () =>
      `A crew calls home when a fight matters: a named foe, or one they'd lose someone in. They wait up to ${Math.round(LEAD_WAIT / 60_000)} minutes for your orders. You see what each enemy means to do and what it would cost each of yours. Give each a move: a shove, or a shot to pin one down, spoils what it's winding up. Win with nobody down and it pays.`,
  },

  {
    id: 'radio',
    part: 'runs',
    title: 'On the radio',
    route: () => ({ screen: 'runs' }),
    text: () =>
      `Now and then a crew comes to a fork: a sealed door, raiders on the road. They call in with their options and wait ${Math.round(RADIO_WAIT / 60_000)} minutes for your answer. Where going further in would be a risk, they call from the deepest point too: press on for more, or come home with what they have.`,
  },

  // ---------------------------------------------------------------- building
  {
    id: 'buildings',
    part: 'building',
    title: 'Buildings',
    route: depotBuildings,
    target: 'buildings',
    text: () =>
      'The Bunks hold beds, the Garden grows food, the Firepit eases stress. Tap a building to see what its next level does and costs.',
  },
  {
    id: 'posts',
    part: 'building',
    title: 'Posts',
    route: depotBuildings,
    target: 'buildings',
    text: () =>
      "People at home work a post and practice its stat every day. Change posts from a building or from someone's sheet.",
  },
  {
    id: 'build-first',
    part: 'building',
    title: 'What to build first',
    route: depotBuildings,
    target: 'to-build',
    text: (state) => {
      const ideas = firstBuildSuggestions(state);
      if (ideas.length === 0) return 'Every building can go higher. Tap one to see its next level and what it costs.';
      const besides = storyStep(state) ? 'Besides what the note above the yard asks for, good' : 'Good';
      return `${besides} first goals: ${joinNames(ideas)}. You'll need runs to pay for them.`;
    },
  },

  // ---------------------------------------------------------------- raids and decisions
  {
    id: 'raids',
    when: (state) => isOpen(state, 'raids'),
    part: 'trouble',
    title: 'Raids',
    route: depot,
    text: () =>
      `Every few real days trouble comes, and shows first: smoke on the horizon before raiders, a cough before a fever goes round. A Watchtower may see raiders coming, in time to shore up the fence, hide stores or, with a Radio Tower, call a crew home. At the gate they wait ${Math.round(RAID_WAIT / 3_600_000)} hours for you: pay, talk, or fight.`,
  },
  {
    id: 'warband',
    when: (state) => isOpen(state, 'raids'),
    part: 'trouble',
    title: 'A warband',
    route: () => ({ screen: 'reach' }),
    target: 'map',
    text: () =>
      'Sometimes the trouble is a warband, walking in from far out for a day or two, on the map for all to see. Send a hunt to where it’s camped to strike first and break it, hold the gate when it comes, or pull everyone out of the outpost it’s after.',
  },
  {
    id: 'decisions',
    when: (state) => isOpen(state, 'decisions'),
    part: 'trouble',
    title: 'Decisions',
    route: depot,
    text: () =>
      `About once a real day something needs deciding, on the Today tab. What follows isn't written on the buttons. Leave it ${Math.round((DILEMMA_DAYS * DAY_MS) / 3_600_000)} hours and they settle it themselves, usually badly.`,
  },
  {
    id: 'character',
    when: (state) => isOpen(state, 'decisions'),
    part: 'trouble',
    title: 'What kind of Depot',
    route: () => ({ screen: 'depot' }),
    target: 'character',
    text: () =>
      'What you choose, at the gate, with raiders, with captives and in decisions, makes the Depot welcoming or wary, merciful or ruthless, and the road hears of it. Each way has its good and its bad, under the yard. What you did lately counts most.',
  },

  // ---------------------------------------------------------------- later on
  {
    id: 'vehicles',
    when: (state) => isOpen(state, 'vehicles'),
    part: 'later',
    title: 'Vehicles',
    route: () => ({ screen: 'vehicles' }),
    target: 'vehicles',
    text: () =>
      `On foot a crew is at most ${MAX_CREW}. Each vehicle's pictures say what it does: seats, how much faster, how much more it carries, gas a leg, and the noise that draws trouble. They're rare: found, bought, or built in the Workshop.`,
  },
  {
    id: 'further',
    when: (state) => isOpen(state, 'outposts'),
    part: 'later',
    title: 'Further out',
    route: (state) => {
      const place = easiestPlace(state);
      return place ? { screen: 'reach', id: place.id, tab: 'outpost' } : { screen: 'reach' };
    },
    target: 'place-tabs',
    text: () =>
      "Explore a place's outskirts fully and two things open: the way deeper in, deadlier but richer, and an outpost, which sends supplies home and shortens runs nearby.",
  },
  {
    id: 'elites',
    when: (state) => Object.keys(state.elites ?? {}).length > 0,
    part: 'later',
    title: 'One of a kind',
    route: (state) => {
      const place = easiestPlace(state);
      return place ? { screen: 'reach', id: place.id } : { screen: 'reach' };
    },
    target: 'map',
    text: () =>
      'Every place where there is fighting has something that owns it. Once a place is half explored, a crew may see it. Then it shows on the place with its prize, and the planner can send a crew after it.',
  },
  {
    id: 'comes-and-goes',
    when: (state) => isOpen(state, 'market'),
    part: 'later',
    title: 'Here for a while',
    route: () => ({ screen: 'reach' }),
    target: 'map',
    text: () =>
      'Every day or two something turns up out there and stays a while: a burned convoy for the first crew to strip, a herd for a hunt, a traders’ camp with prime goods, or a nest of hollows that spreads till a hunt burns it out. Its mark shows by the place.',
  },
  {
    id: 'projects',
    when: (state) => isOpen(state, 'projects'),
    part: 'later',
    title: 'Projects',
    route: () => ({ screen: 'depot', tab: 'projects' }),
    target: 'projects',
    text: () =>
      'Big works that change the Depot for good: rails to the far places, a wall, a clinic. Pay for a stage, put a crew on it, and they work it off; three stages each.',
  },
  {
    id: 'vultures',
    when: (state) => state.vultures.arrived === true,
    part: 'later',
    title: 'The Vultures',
    route: () => ({ screen: 'reach' }),
    target: 'vultures',
    text: () =>
      `Another band of scavengers, the Vultures. Around game day ${VULTURES_ARRIVE_DAY}, about ${proseDays((VULTURES_ARRIVE_DAY * DAY_MS) / 86_400_000)} in, they set up camp nearby. Deal with them, trade with them or fight them.`,
  },
  {
    id: 'haven',
    part: 'later',
    title: 'Haven',
    // Before the broadcast there's no tab to show yet (§9.11).
    route: (state) => (state.haven ? { screen: 'haven' } : { screen: 'depot' }),
    text: (state) =>
      state.haven
        ? 'The long goal: find Haven. The road at the top fills in as clues turn up; under it are the leads to follow. Once the Depot knows the way, the road east opens here.'
        : 'The long goal comes over the radio once the Depot has found its feet. From then on a Haven tab keeps what the Depot learns about it.',
  },
  {
    id: 'done',
    part: 'later',
    title: "That's the tour",
    route: () => ({ screen: 'depot' }),
    // The first week's note waits until the tour is over (2.8.1), so this step hands over to it.
    text: (state) =>
      storyStep(state)
        ? 'When you close this, a note above the yard says what to do first, one thing at a time. Settings can show this tour again.'
        : "Send your first crew out when you're ready. Settings can show this tour again.",
  },
];

export const FIRST_STEP = TOUR_STEPS[0]!.id;

export function tourStep(id: string | null | undefined): TourStep | undefined {
  return id ? TOUR_STEPS.find((s) => s.id === id) : undefined;
}

/** The steps for this guild: what's open in it so far (3.14.0). */
export function tourSteps(state: GameState): TourStep[] {
  return TOUR_STEPS.filter((s) => !s.when || s.when(state));
}

/** The parts that have any steps for this guild. */
function tourParts(state: GameState): TourPart[] {
  const steps = tourSteps(state);
  return TOUR_PARTS.filter((p) => steps.some((s) => s.part === p.id));
}

/** The step after this one, or null when the tour is over. */
export function nextStepId(state: GameState, id: string): string | null {
  const steps = tourSteps(state);
  const i = steps.findIndex((s) => s.id === id);
  return i < 0 ? null : (steps[i + 1]?.id ?? null);
}

/** The first step of the next part, or null when this is the last part. */
export function nextPartStepId(state: GameState, id: string): string | null {
  const step = tourStep(id);
  if (!step) return null;
  const parts = tourParts(state);
  const part = parts.findIndex((p) => p.id === step.part);
  const next = parts[part + 1];
  return next ? (tourSteps(state).find((s) => s.part === next.id)?.id ?? null) : null;
}

export interface TourCard {
  title: string;
  text: string;
  /** "Supplies: 2 of 3" */
  where: string;
  /** "Part 1 of 7" */
  partOf: string;
  /** No more steps after this one. */
  last: boolean;
  /** The last step of its part, so skipping the part is the same as Next. */
  lastInPart: boolean;
}

export function tourCard(state: GameState, id: string): TourCard | null {
  const step = tourStep(id);
  if (!step) return null;
  const parts = tourParts(state);
  const partIndex = Math.max(0, parts.findIndex((p) => p.id === step.part));
  const inPart = tourSteps(state).filter((s) => s.part === step.part);
  const n = Math.max(1, inPart.indexOf(step) + 1);
  const part = parts[partIndex] ?? TOUR_PARTS.find((p) => p.id === step.part)!;
  return {
    title: step.title,
    text: step.text(state),
    where: inPart.length > 1 ? `${part.title}: ${n} of ${inPart.length}` : part.title,
    partOf: `Part ${partIndex + 1} of ${parts.length}`,
    last: nextStepId(state, id) === null,
    lastInPart: n === inPart.length,
  };
}
