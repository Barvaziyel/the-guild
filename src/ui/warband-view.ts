/**
 * The warband on screen (§9.17, 3.25.0): a card on the top of the Depot's yard (where it is, what it's after, when it gets
 * there, and the three ways to meet it), its mark and road on the map, a card where it's camped (on the place and in
 * the planner), and a dot when one sets out.
 */
import { dayStart, getLocation, pullOutProblem, warbandAt, warbandFor, warbandMoves, warbandOnRoad, warbandTarget, type GameState, type RunPlan, type Warband } from '../engine/index.ts';
import { byText, whenText } from './dilemma-view.ts';
import type { Chip } from './glyphs.ts';
import type { HappeningCardView } from './happenings-view.ts';

function today(state: GameState): number {
  return state.depot.lastDay;
}

function name(placeId: string): string {
  return getLocation(placeId).name;
}

export interface WarbandCardView {
  id: string;
  /** Where it's camped. */
  at: string;
  atId: string;
  /** "the Depot", "the outpost at the Old Metro". */
  target: string;
  /** "Gets there tomorrow, at 3:40 PM." */
  arrives: string;
  /** Its road, from where it set out, with where it is now; what it's after last. */
  road: { name: string; here: boolean; passed: boolean }[];
  chips: Chip[];
  /** Pull out of the outpost it's after: there's someone to bring home. */
  pullOut?: true;
  pulledOut?: true;
}

export function warbandCard(state: GameState, now: number): WarbandCardView | undefined {
  const w = warbandOnRoad(state);
  if (!w || today(state) >= w.arrive) return undefined;
  const atId = warbandAt(w, today(state));
  const here = w.path.indexOf(atId);
  const target = warbandTarget(w);
  const chips: Chip[] = [
    { glyph: 'swords', text: 'Meet it on the road', tone: 'good', label: `A hunt sent to ${name(atId)} finds the camp and strikes first. Broken there, it never comes.` },
    { glyph: 'shield', text: 'Or hold the gate', label: 'Let it come: it’s a raid when it gets there, half as big again, and it won’t talk.' },
  ];
  if (w.target !== 'depot') chips.push({ glyph: 'home', text: 'Or pull out', label: 'Bring everyone home from the outpost: it takes what’s there and breaks it, but nobody gets hurt.' });
  return {
    id: w.id,
    at: name(atId),
    atId,
    target,
    arrives: `Gets to ${target} ${whenText(dayStart(state, w.arrive), now)}.`,
    road: [
      ...w.path.map((id, i) => ({ name: name(id), here: i === here, passed: i < here })),
      { name: w.target === 'depot' ? 'The Depot' : `The outpost at ${name(w.target)}`, here: false, passed: false },
    ],
    chips,
    ...(w.target !== 'depot' && !w.pulledOut && pullOutProblem(state) === undefined ? { pullOut: true as const } : {}),
    ...(w.pulledOut ? { pulledOut: true as const } : {}),
  };
}

/** The warband where it's camped, for the place's panel and the planner: the same card as what comes and goes. */
export function warbandPlaceCard(state: GameState, placeId: string, now: number, plan?: RunPlan): HappeningCardView | undefined {
  const w = warbandOnRoad(state);
  if (!w || today(state) >= w.arrive || warbandAt(w, today(state)) !== placeId) return undefined;
  const going = plan ? warbandFor(state, plan, today(state)) !== undefined : false;
  const chips: Chip[] = [
    { glyph: 'swords', text: 'A hunt strikes first', tone: 'good', label: 'A hunting crew finds the camp at once and gets the first blows in.' },
    { glyph: 'war', text: 'A big band', tone: 'bad', label: 'Bigger than anything else here, with brutes and an enforcer leading them.' },
    { glyph: 'shield', text: 'Broken, it never comes', tone: 'good', label: `Beat it here, and it never gets to ${warbandTarget(w)}.` },
  ];
  if (plan && plan.job !== 'hunt') chips.push({ glyph: 'swords', text: 'Only a hunt', label: 'Only a crew sent to hunt goes after the warband.' });
  if (going) chips.unshift({ glyph: 'arrow', text: 'This crew goes for it', tone: 'good', label: 'This crew, sent like this, goes after the warband.' });
  const moves = warbandMoves(w, today(state));
  return {
    id: w.id,
    kind: 'warband',
    name: 'The warband',
    glyph: 'war',
    when: moves >= w.arrive ? `It gets to ${warbandTarget(w)} ${whenText(dayStart(state, w.arrive), now)}.` : `Camped here till ${byText(dayStart(state, moves), now)}.`,
    chips,
    ...(going ? { going: true } : {}),
  };
}

/** Its mark on the map: where it is, and the road still ahead of it to what it's after. */
export function warbandOnMap(state: GameState): { at: string; ahead: string[]; target: 'depot' | string } | undefined {
  const w: Warband | undefined = warbandOnRoad(state);
  if (!w || today(state) >= w.arrive) return undefined;
  const at = warbandAt(w, today(state));
  return { at, ahead: w.path.slice(w.path.indexOf(at) + 1), target: w.target };
}

/** The planner opened where the warband is camped starts as a hunt, to go after it. */
export function withWarband(state: GameState, plan: RunPlan): RunPlan {
  const w = warbandOnRoad(state);
  return w && today(state) < w.arrive && warbandAt(w, today(state)) === plan.locationId ? { ...plan, job: 'hunt' } : plan;
}
