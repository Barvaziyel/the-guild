/**
 * Simulates a whole run at the moment of departure. The result is fixed from
 * then on; the UI only reveals it as time passes. See docs/DESIGN.md section 7.
 */
import { exploreScale, pickedOver, roadOn, roadStress } from '../road.ts';
import { warbandBeat } from './warband.ts';
import { roadColdOn } from '../seasons.ts';
import { addChronicle } from '../chronicle.ts';
import {
  CARRY_COST_DOWNED,
  CHERISH_RUNS,
  DC,
  EXPLORE_GAIN,
  HUNGER_STRESS,
  PRESS_ON_BEAT_TIME,
  PRESS_ON_SECOND_BEAT,
  PRESS_ON_WAIT,
  MAX_BEATS,
  MENTOR_NEWCOMER_RUNS,
  MENTOR_RUNS,
  MEDS_HEAL,
  MEDS_HEAL_SKILLED,
  MINUTES_PER_BEAT,
  MIN_BEATS,
  DEPTHS,
  RADS_PER_BEAT,
  RAD_SICKNESS_THRESHOLD,
  REL_COMBAT_TOGETHER,
  REL_ARGUMENT,
  REL_RUN_BASE,
  REL_RUN_PER_AFFINITY,
  STRESS_PER_DANGER_BEAT,
  STRESS_RIVAL_PER_BEAT,
  OUTPOST_REST_HP,
  OUTPOST_REST_STRESS,
  HARD_RUN_DANGER,
  VEHICLE_KNOCKS,
  WEAR_FULL_MIN,
  WEAR_NEAR_SHARE,
  VEHICLE_NOISE_CAP,
  WALK_HOME_SHARE,
  WALK_HOME_STRESS,
  WRECK_HURT,
  WRECK_PER_DANGER,
  WRECK_WORN,
  VULTURES_MEET_CAMP_WEIGHT,
  VULTURES_MEET_WEIGHT,
  VULTURES_TURF_FINDS,
  TRADE_LOAD,
} from '../constants.ts';
import { PRESS_ASIDES, PRESS_ON, PRESS_ON_GO, PRESS_ON_HOME, PRESS_ON_PICKS, getEnemy, getLocation, getTrait, getVehicleDef, partAt, type PressOnDef, type PressOnTeaser } from '../content/index.ts';
import { DEPART_LINES, RETURN_LINES } from '../content/flavor.ts';
import { applyEvolutions } from '../evolution.ts';
import { gearHooks, itemDef, itemName, sumGearHook } from '../gear.ts';
import { addFlag, adjustRelationship, getRelationship, labelFor, pairKey, relationshipLabel, traitAffinity } from '../relationships.ts';
import { Rng } from '../rng.ts';
import { carryCapacity, maxHp } from '../stats.ts';
import { amountOf, fillRoles, fullName, pronounForms } from '../text.ts';
import { addTrait, hasTrait, maxTraitHook, revealTrait, sumTraitHook } from '../traits.ts';
import type {
  Beat,
  BeatKind,
  GameState,
  Relationship,
  ResourceId,
  Resources,
  RunHighlight,
  RunJob,
  RunOutcome,
  RunPlan,
  RunResult,
  Survivor,
  VehicleNews,
  VultureNews,
} from '../types.ts';
import { RESOURCE_IDS } from '../types.ts';
import { combatBeat, discoveryBeat, findGear, hazardBeat, scavengeBeat, simRichness, socialBeat, travelBeat } from './beats.ts';
import { eliteEncounter, eliteLair, eliteNewsHome, eliteNewsMatters, eliteOnRun, eliteSigns } from './elites.ts';
import { encounterBudget, escortFor } from './combat.ts';
import {
  absorbRads,
  alive,
  bestBy,
  check,
  flavor,
  fmt,
  hurt,
  isHurt,
  newTally,
  running,
  say,
  simBonus,
  simDay,
  standing,
  noteMarks,
  startBeat,
  startingRerolls,
  stress,
  type Member,
  type FightPlan,
  type Sim,
  type SimFork,
  type SimStop,
  type SimVultures,
  revealHook,
} from './context.ts';
import { playOutcome, tryEvent } from './events.ts';
import { footDuration, hungryCrew, rationsPacked, runDuration } from './plan.ts';
import { atDepth, locationState, planDepth } from '../locations.ts';
import { PART_JOBS, comesToPart, coverNeed, crewPerks, partDanger } from '../needs.ts';
import { happeningBeat, happeningOnRun, nestBeat, nestOnRun } from './happenings.ts';
import { withNest } from '../happenings.ts';
import { dayAt } from '../game.ts';
import { partBeat, simCarries } from './needs.ts';
import { wanderOnRun } from './wanderers.ts';
import { firstFight } from './first-trip.ts';
import { outpostNear } from '../outposts.ts';
import { seating } from '../vehicles.ts';
import { earnNickname, nameWeapon, nemesisNewsList, takenNames } from './stories.ts';
import { dreamerWords, findLine, getClue, havenForRun, playRunHaven, pointsLine, runHaven } from '../haven.ts';
import { HAVEN_JOURNEY } from '../content/haven.ts';
import { playHavenRoad, type RoadPlayed } from './haven-road.ts';
import { resolveWounds } from './wounds.ts';
import { rescueBeat, rescueNews } from './rescue.ts';
import { vulturesBeat } from './vultures.ts';
import { tradeBeat } from './trade.ts';
import { reachFork, tryFork } from './radio.ts';
import type { FightView } from './command.ts';
import type { RoundOrders } from '../types.ts';
import { campAt, campLeader, neighbours, onTurf, vultureBand, vulturesActive } from '../vultures.ts';

type MidKind = Exclude<BeatKind, 'depart' | 'return'>;

/** How often each kind of beat comes up, by job. */
const JOB_WEIGHTS: Record<RunJob, Record<MidKind, number>> = {
  scavenge: { scavenge: 40, combat: 18, hazard: 14, travel: 10, social: 10, discovery: 6, rescue: 0, vultures: 0, trade: 0 },
  scout: { discovery: 26, travel: 18, hazard: 18, combat: 14, social: 12, scavenge: 10, rescue: 0, vultures: 0, trade: 0 },
  hunt: { combat: 42, travel: 14, hazard: 10, scavenge: 10, social: 10, discovery: 8, rescue: 0, vultures: 0, trade: 0 },
  // Getting there is most of it, and the rescue comes once (§10.1).
  rescue: { rescue: 40, travel: 16, hazard: 14, combat: 14, social: 8, scavenge: 6, discovery: 2, vultures: 0, trade: 0 },
  // Straight for the Vultures' camp (§7.11): the attack comes once, and early.
  assault: { vultures: 60, travel: 16, hazard: 10, combat: 6, social: 6, scavenge: 0, discovery: 2, rescue: 0, trade: 0 },
  // The road east is a script, not random beats (§9.12); never drawn from.
  haven: { travel: 1, combat: 0, hazard: 0, scavenge: 0, social: 0, discovery: 0, rescue: 0, vultures: 0, trade: 0 },
  // To the market and back (§7.14): the road, with the trade itself put in the middle, never drawn.
  trade: { travel: 30, social: 14, combat: 12, hazard: 8, scavenge: 0, discovery: 0, rescue: 0, vultures: 0, trade: 0 },
};

/** The beat every run of this job gets at least once. */
const MAIN_BEAT: Record<RunJob, MidKind> = { scavenge: 'scavenge', scout: 'discovery', hunt: 'combat', rescue: 'rescue', assault: 'vultures', haven: 'travel', trade: 'travel' };

const MID_KINDS = ['scavenge', 'combat', 'hazard', 'travel', 'social', 'discovery', 'rescue', 'vultures'] as const;

function pickBeatKind(sim: Sim, previous: MidKind | undefined, isLast: boolean): MidKind {
  const main = MAIN_BEAT[sim.plan.job];
  if (isLast && !sim.beatCounts[main] && (main !== 'rescue' || sim.rescue) && (main !== 'vultures' || sim.vultures?.camp)) return main;

  const crew = standing(sim);
  const weights = { ...JOB_WEIGHTS[sim.plan.job] };
  weights.combat *= 0.8 + 0.15 * sim.loc.danger;
  // Engines carry: trouble finds a crew in vehicles more often.
  weights.combat *= 1 + Math.min(VEHICLE_NOISE_CAP, running(sim).reduce((n, r) => n + r.def.noise, 0));
  weights.hazard *= 0.8 + 0.1 * sim.loc.danger;
  let temper = 0;
  for (const m of crew) {
    weights.discovery += 100 * sumTraitHook(m.s, 'discoveryBonus');
    weights.hazard += 100 * sumTraitHook(m.s, 'hazardBonus');
    temper += maxTraitHook(m.s, 'argueChance');
  }
  // Crews with bad blood or short tempers find more to argue about.
  weights.social += 10 * temper + 3 * conflictPairs(sim);
  if (crew.length < 2 || previous === 'social') weights.social = 0;
  if (!sim.rescue || sim.beatCounts.rescue) weights.rescue = 0;
  // The Vultures: met at most once a run, in their turf; an attack on a camp comes once (§7.11).
  const v = sim.vultures;
  if (!v || v.met || (sim.plan.job === 'assault' && !v.camp)) weights.vultures = 0;
  else if (sim.plan.job !== 'assault') weights.vultures = (v.camp ? VULTURES_MEET_CAMP_WEIGHT : VULTURES_MEET_WEIGHT) * (v.strength / 50);
  return sim.rng.weightedBy(MID_KINDS, (k) => weights[k]);
}

function conflictPairs(sim: Sim): number {
  const crew = standing(sim);
  let n = 0;
  for (let i = 0; i < crew.length; i++) {
    for (let j = i + 1; j < crew.length; j++) {
      const label = relationshipLabel(sim.state, crew[i]!.s.id, crew[j]!.s.id);
      if (label === 'rival' || label === 'feud') n++;
    }
  }
  return n;
}

const BEAT_FNS: Record<MidKind, (sim: Sim) => void> = {
  scavenge: scavengeBeat,
  combat: combatBeat,
  hazard: hazardBeat,
  travel: travelBeat,
  social: socialBeat,
  discovery: discoveryBeat,
  rescue: rescueBeat,
  vultures: vulturesBeat,
  trade: tradeBeat,
};

// ---------------------------------------------------------------- between beats

/** Word over the radio: raiders on the way to the Depot. The crew turns for home at `offset`. */
function calledHome(sim: Sim, offset: number): void {
  sim.offset = offset;
  sim.turnBack = true;
  startBeat(sim, 'travel', 'Called home');
  const solo = sim.members.length === 1 ? sim.members[0]!.s.firstName : undefined;
  say(sim, solo ? `Word over the radio: raiders on the way to the Depot. ${solo} turns for home.` : 'Word over the radio: raiders on the way to the Depot. The crew turns for home.', { tone: 'bad' });
}

/** Use meds on anyone below half health. The crew's best medic does the work. */
function useMeds(sim: Sim): void {
  for (const m of standing(sim)) {
    if (sim.meds <= 0) return;
    if (!isHurt(m)) continue;
    const medic = bestBy(standing(sim), (o) => simBonus(sim, o, 'wits', ['medicine']))!;
    const result = check(sim, medic, 'wits', DC.easy, ['medicine']);
    const heal = Math.min(result.success ? MEDS_HEAL_SKILLED : MEDS_HEAL, maxHp(m.s) - m.s.hp);
    m.s.hp += heal;
    sim.meds -= 1;
    const who =
      medic === m
        ? `${m.s.firstName} patches up ${pronounForms(m.s.pronouns).their} own wounds`
        : `${medic.s.firstName} patches up ${m.s.firstName}`;
    say(sim, `${who} (+${heal} HP).`, { check: result.info, tone: 'good' });
  }
}

/**
 * Fights and hazards knock vehicles about, and now and then one is wrecked.
 * Its riders are hurt, and if the rest can't seat everyone, the crew walks home.
 */
function rattleVehicles(sim: Sim): void {
  for (const ride of running(sim)) {
    ride.v.condition = Math.max(0, ride.v.condition - sim.rng.int(VEHICLE_KNOCKS[0], VEHICLE_KNOCKS[1]));
    const worn = 1 - ride.v.condition / 100;
    if (!sim.rng.chance(WRECK_PER_DANGER * sim.loc.danger + WRECK_WORN * worn * worn)) continue;
    ride.wrecked = true;
    say(sim, `The ${ride.def.name} is wrecked: it won't go another yard.`, { tone: 'bad' });
    for (const m of sim.members) {
      if (m.dead || m.down || !ride.riders.includes(m.s.id)) continue;
      hurt(sim, m, sim.rng.int(WRECK_HURT[0], WRECK_HURT[1]), `a crash at ${sim.loc.name}`);
    }
  }
  const seats = running(sim).reduce((n, r) => n + r.def.seats, 0);
  if (sim.rides.length > 0 && sim.walkingFrom === undefined && seats < alive(sim).length) {
    sim.walkingFrom = sim.offset;
    sim.turnBack = true;
    say(
      sim,
      sim.members.length === 1
        ? `Nothing for it: ${sim.members[0]!.s.firstName} starts the long walk home.`
        : running(sim).length === 0
          ? 'Nothing for it: the crew starts the long walk home.'
          : 'Not everyone fits in what still runs. The crew turns for home, some of them on foot.',
      { tone: 'bad' },
    );
  }
}

/**
 * Press on or come home (3.11.0, §7.12). The crew has come to the deepest point
 * of the run with something further in: a stash, something big, a voice. The
 * steadiest of them calls home with what they carry and how they are. Pressing on
 * plays a beat or two a level further in (harder, and richer), the first of the
 * kind the find promised; coming home is the run as it was. Unanswered, the
 * caller decides: by a trait of theirs, else by the crew's orders. Returns the
 * level they went into, if they did.
 */
function pressOnCall(sim: Sim, slot: number, duration: number, recallAt: number | undefined): number | undefined {
  const level = planDepth(sim.plan) + 1;
  const caller = bestBy(standing(sim).filter((m) => !m.ally), (m) => simBonus(sim, m, 'nerve', []));
  if (!caller) return undefined;
  const job = sim.plan.job === 'scout' || sim.plan.job === 'hunt' ? sim.plan.job : 'scavenge';
  const teaser = sim.rng.weightedBy(Object.keys(PRESS_ON) as PressOnTeaser[], (t) => PRESS_ON[t].weight[job]);
  const def = PRESS_ON[teaser];
  startBeat(sim, 'discovery', def.title);
  const intro = flavor(sim, def.intro, { a: caller });
  say(sim, intro);
  const voice = PRESS_ASIDES.find((v) => caller.s.traits.some((t) => t.id === v.trait && !t.hidden));
  const aside = voice && sim.rng.chance(0.6) ? ` ${sim.rng.pick(voice.lines)}` : '';
  const ask = `${flavor(sim, def.ask, { a: caller })}${aside}`;
  say(sim, `${caller.s.firstName}: “${ask}”`);
  const pick = PRESS_ON_PICKS.find((p) => (!p.trait || hasTrait(caller.s, p.trait)) && (!p.retreat || p.retreat === sim.plan.retreat))!;
  const wait = Math.min(PRESS_ON_WAIT[1], Math.max(PRESS_ON_WAIT[0], Math.round(duration / 2 / 300_000) * 300_000));
  // The best part of the level they'd go into (§7.16), if they'd come to it, and who in the crew as it stands covers what
  // (hidden traits don't show). One they'd stumble on isn't on the card: they don't know of it yet.
  const part = sim.partsOn?.includes(level) ? partAt(sim.plan.locationId, level) : undefined;
  const people = standing(sim)
    .filter((m) => !m.ally)
    .map((m) => m.s);
  const { order, picked } = reachFork(sim, {
    forkId: 'press_on',
    title: def.title,
    kind: 'discovery',
    by: caller,
    intro,
    ask,
    orders: [
      { id: 'press', label: 'Press on' },
      { id: 'home', label: 'Come home' },
    ],
    pick: pick.order,
    wait,
    deeper: {
      teaser,
      level,
      risk: sim.plan.pressOn ?? 'Moderate',
      haul: Object.fromEntries(RESOURCE_IDS.filter((r) => sim.loot[r] > 0).map((r) => [r, sim.loot[r]])),
      items: sim.items.length,
      crew: sim.members.filter((m) => !m.ally && !m.dead).map((m) => ({ id: m.s.id, hp: m.s.hp, maxHp: maxHp(m.s), down: m.down })),
      ...(part && PART_JOBS.includes(sim.plan.job) && (sim.partsKnown ?? []).includes(level)
        ? {
            part: {
              known: (sim.partsKnown ?? []).includes(level),
              needs: part.needs.map((n) => ({ kind: n.kind, covered: coverNeed(people, n.kind, partDanger(sim.plan.locationId, level), { vehicle: simCarries(sim) }) !== undefined })),
            },
          }
        : {}),
    },
  });
  // A hidden trait that made the call shows itself.
  if (picked && pick.trait && caller.s.traits.some((t) => t.id === pick.trait && t.hidden)) {
    revealTrait(caller.s, pick.trait, simDay(sim));
    say(sim, `So that is how it is: ${caller.s.firstName} is ${getTrait(pick.trait).name}.`);
  }
  if (order !== 'press') {
    say(sim, flavor(sim, PRESS_ON_HOME, { a: caller }));
    return undefined;
  }
  say(sim, flavor(sim, PRESS_ON_GO, { a: caller }, { where: level >= 3 ? 'into the heart of it' : 'deeper in' }));
  sim.loc = sim.nest ? withNest(atDepth(getLocation(sim.plan.locationId), level)) : atDepth(getLocation(sim.plan.locationId), level);
  sim.deeper = level;
  // A scavenging crew always has a second stretch further in, when the level has a best part: going for it.
  const goesFor = part && PART_JOBS.includes(sim.plan.job) ? part : undefined;
  const beats = 1 + (sim.rng.chance(PRESS_ON_SECOND_BEAT) || goesFor ? 1 : 0);
  let previous: MidKind | undefined;
  for (let k = 0; k < beats; k++) {
    if (sim.turnBack || sim.routed || standing(sim).length === 0) break;
    // Each beat further in takes a little longer than one on the way.
    const time = Math.round(slot * PRESS_ON_BEAT_TIME);
    sim.delay += time;
    sim.offset += time;
    // Called home for a raid (§9.8): what would have come next never does.
    if (recallAt !== undefined && sim.offset >= recallAt) {
      calledHome(sim, Math.max(recallAt, sim.beats.at(-1)?.at ?? 0));
      break;
    }
    if (k === 1 && goesFor) {
      partBeat(sim, goesFor, level);
      endBeat(sim, 'scavenge');
      previous = 'scavenge';
      continue;
    }
    const kind: MidKind = k === 0 ? def.beat : pickBeatKind(sim, previous, false);
    // Whoever was further in, met face to face; any other first beat is one of its kind.
    if (!(k === 0 && meetFurtherIn(sim, def)) && !tryEvent(sim, kind)) BEAT_FNS[kind](sim);
    // What the find promised (a stash, or what the big one was guarding) is there for a crew still on its feet.
    if (k === 0 && def.prize && !sim.turnBack && !sim.routed) {
      const finder = bestBy(standing(sim), (m) => simBonus(sim, m, 'wits', []));
      if (finder) findGear(sim, finder);
    }
    endBeat(sim, kind);
    previous = kind;
  }
  return level;
}

/**
 * The first beat past a call that promised someone (3.11.0): who it was, played
 * like an event's outcome. A trap only where there are people to set one.
 */
function meetFurtherIn(sim: Sim, def: PressOnDef): boolean {
  const meets = (def.meets ?? []).filter((m) => !m.enemy || sim.loc.encounters.some((e) => e.enemies.some((id) => getEnemy(id).type === m.enemy)));
  if (meets.length === 0) return false;
  const meet = sim.rng.weightedBy(meets, (m) => m.weight);
  const stat = meet.check && 'stat' in meet.check ? meet.check.stat : 'nerve';
  const a = bestBy(standing(sim), (m) => simBonus(sim, m, stat, []));
  if (!a) return false;
  startBeat(sim, 'discovery', meet.title);
  playOutcome(sim, { id: 'press_on', title: meet.title, kind: 'discovery', weight: 1, a: {}, intro: '' }, { a }, meet);
  return true;
}

/** Everything that happens at the end of every beat out in the Reach. */
function endBeat(sim: Sim, kind: MidKind): void {
  if (kind === 'combat' || kind === 'hazard') rattleVehicles(sim);
  resolveWounds(sim);
  const crew = standing(sim);

  for (const m of crew) {
    if (sim.loc.radiation > 0) absorbRads(m, sim.loc.radiation * RADS_PER_BEAT);

    // The company you keep.
    let delta = 0;
    const others = crew.filter((o) => o !== m);
    const hasRival = others.some((o) => {
      const label = relationshipLabel(sim.state, m.s.id, o.s.id);
      return label === 'rival' || label === 'feud';
    });
    delta += (sim.loc.danger - 1) * STRESS_PER_DANGER_BEAT;
    // No fire out there in winter (§9.15), unless something keeps it off (a Wool Cap).
    if (!gearHooks(m.s).some((h) => h.warm)) delta += roadColdOn(sim.state, simDay(sim));
    if (hasRival) delta += STRESS_RIVAL_PER_BEAT;
    if (crew.length >= 3) delta += sumTraitHook(m.s, 'crowdStress');
    for (const o of others) delta -= sumTraitHook(o.s, 'crewStressRelief');
    for (const o of crew) delta -= sumGearHook(o.s, 'crewStressRelief');
    delta -= sumGearHook(m.s, 'stressRelief');
    if (delta !== 0) stress(sim, m, delta, 'the strain of the road');
  }

  useMeds(sim);

  if (!sim.turnBack && sim.plan.retreat === 'wounded') {
    const hurtOne = standing(sim).find(isHurt);
    if (hurtOne) {
      sim.turnBack = true;
      say(sim, sim.members.length === 1 ? `${hurtOne.s.firstName} is in no state to go on, and turns for home as ordered.` : `${hurtOne.s.firstName} is in no state to go on. As ordered, the crew turns for home.`);
    }
  }
}

// ---------------------------------------------------------------- coming home

function relationshipLine(a: Member, b: Member, to: ReturnType<typeof labelFor>, warmer: boolean): string {
  const names = `${a.s.firstName} and ${b.s.firstName}`;
  switch (to) {
    case 'bonded':
      return `${names} would walk into fire for each other now.`;
    case 'friend':
      return warmer ? `${names} have become friends.` : `${names} are not as close as they were.`;
    case 'neutral':
      return warmer ? `${names} seem to have made their peace.` : `Something has cooled between ${names}.`;
    case 'rival':
      return warmer ? `${names} have stepped back from the brink.` : `${names} can barely stand each other.`;
    case 'feud':
      return `${names} are at each other's throats.`;
  }
}

/** What the run made of the people who came back. */
function aftermath(sim: Sim): void {
  const day = simDay(sim);
  const crew = alive(sim);

  for (const m of crew) {
    m.s.counters.runs += 1;
    if (sim.loc.danger >= HARD_RUN_DANGER) m.s.counters.hardRuns += 1;
    if (m.s.counters.runs === 1) addChronicle(m.s, day, `First run for the Depot: ${sim.loc.name}.`, ['run']);

    if (m.tally.rads >= RAD_SICKNESS_THRESHOLD && !m.down) {
      const result = check(sim, m, 'grit', Math.min(16, 7 + Math.floor(m.tally.rads / 10)));
      if (!result.success) {
        addTrait(m.s, 'rad_sickness', { day, rng: sim.rng });
        say(sim, `${m.s.firstName} comes home with radiation sickness.`, { check: result.info, tone: 'bad' });
      }
    }
  }

  // Time on the road together.
  for (let i = 0; i < crew.length; i++) {
    for (let j = i + 1; j < crew.length; j++) {
      const a = crew[i]!;
      const b = crew[j]!;
      // A fight side by side brings together those who get along; it doesn't mend the rest (1.6.2).
      const affinity = traitAffinity(a.s, b.s);
      const delta = REL_RUN_BASE + REL_RUN_PER_AFFINITY * affinity + (sim.hadCombat && affinity >= 0 ? REL_COMBAT_TOGETHER : 0);
      const change = adjustRelationship(sim.state, a.s.id, b.s.id, delta, { day });
      if (change.labelChange) {
        say(sim, relationshipLine(a, b, change.labelChange.to, change.after > change.before), {
          tone: change.after > change.before ? 'good' : 'bad',
        });
      }
      // An old hand takes a newcomer under their wing.
      const label = labelFor(change.after);
      if (label === 'friend' || label === 'bonded') {
        for (const [mentor, pupil] of [
          [a, b],
          [b, a],
        ] as const) {
          const flags = getRelationship(sim.state, a.s.id, b.s.id)?.flags ?? [];
          if (mentor.s.counters.runs >= MENTOR_RUNS && pupil.s.counters.runs <= MENTOR_NEWCOMER_RUNS && !flags.some((f) => f.kind === 'mentor')) {
            addFlag(sim.state, a.s.id, b.s.id, { kind: 'mentor', mentor: mentor.s.id });
            addChronicle(mentor.s, day, `Took ${fullName(pupil.s)} under ${pronounForms(mentor.s.pronouns).their} wing.`, ['mentor', pupil.s.id]);
            addChronicle(pupil.s, day, `Started learning from ${fullName(mentor.s)}.`, ['mentor', mentor.s.id]);
            say(sim, `${mentor.s.firstName} has started showing ${pupil.s.firstName} the ropes.`, { tone: 'good' });
          }
        }
      }
    }
  }

  // Shares: someone Greedy, or quick to anger, may fall out with another over who carried what (1.6.2).
  if (crew.length >= 2 && RESOURCE_IDS.some((r) => sim.loot[r] > 0)) {
    for (const m of crew) {
      if (!sim.rng.chance(sumTraitHook(m.s, 'lootArgueChance'))) continue;
      const other = sim.rng.pick(crew.filter((o) => o !== m));
      adjustRelationship(sim.state, m.s.id, other.s.id, REL_ARGUMENT, { day });
      say(sim, `${m.s.firstName} and ${other.s.firstName} argue over the shares the whole way home.`, { tone: 'bad' });
      revealHook(sim, m, 'lootArgueChance');
    }
  }

  for (const m of crew) {
    // Experience leaves its mark.
    for (const id of applyEvolutions(m.s, { when: 'run', rng: sim.rng, day, tally: m.tally })) {
      say(sim, `${m.s.firstName} is not the same person who left: now ${getTrait(id).name}.`, { tone: 'good' });
    }

    // People show who they are after a few runs.
    for (const t of m.s.traits) {
      if (!t.hidden) continue;
      const runs = m.s.counters.runs;
      if (sim.rng.chance(runs >= 3 ? 1 : runs === 2 ? 0.5 : 0.34)) {
        revealTrait(m.s, t.id, day);
        const name = getTrait(t.id).name;
        say(sim, sim.members.length === 1 ? `Some things show, even out alone. ${m.s.firstName} is ${name}.` : `The others have ${m.s.firstName} figured out by now: ${name}.`);
      }
    }

    // Feats leave names behind: on weapons, and on people.
    nameWeapon(sim, m);
    earnNickname(sim, m);

    // Trinkets become precious.
    const trinket = m.s.equipment.trinket;
    if (trinket && itemDef(trinket).slot === 'trinket') {
      trinket.runsWithHolder = (trinket.runsWithHolder ?? 0) + 1;
      if (trinket.runsWithHolder >= CHERISH_RUNS && trinket.cherishedBy !== m.s.id) {
        trinket.cherishedBy = m.s.id;
        addChronicle(m.s, day, `Would not part with the ${itemName(trinket)} now.`, ['cherished']);
        say(sim, `${m.s.firstName} has grown attached to the ${itemName(trinket)}. It means more now.`, { tone: 'good' });
      }
    }
  }
}

/** Round the loot and cut it down to what the crew can carry. */
function packLoot(sim: Sim, outcome: RunOutcome): { loot: Resources; leftBehind: number } {
  const loot: Resources = { scrap: 0, rations: 0, meds: 0, ammo: 0, tech: 0, gas: 0 };
  if (outcome === 'routed' || outcome === 'lost') {
    sim.items = [];
    return { loot, leftBehind: 0 };
  }
  for (const res of RESOURCE_IDS) loot[res] = Math.round(sim.loot[res]);

  let capacity = 0;
  for (const m of sim.members) {
    if (m.dead) continue;
    capacity += m.down ? -CARRY_COST_DOWNED : carryCapacity(m.s);
  }
  // What still runs carries a load home, and so does anything found and got running.
  for (const r of running(sim)) capacity += r.def.cargo;
  for (const v of sim.foundVehicles) capacity += getVehicleDef(v.defId).cargo;
  // Packs and vehicles full of nothing but goods on a trade run (§7.14).
  if (sim.plan.job === 'trade') capacity *= TRADE_LOAD;
  capacity = Math.max(0, capacity);

  let leftBehind = 0;
  if (sim.items.length > capacity) {
    leftBehind += sim.items.length - capacity;
    sim.items = sim.items.slice(0, capacity);
  }
  // A load out of a richer place holds more (§7.6): the finds were made bigger, so the packs hold as many loads.
  const rich = simRichness(sim);
  const room = Math.round((capacity - sim.items.length) * rich);
  const total = (): number => RESOURCE_IDS.reduce((sum, r) => sum + loot[r], 0);
  let dropped = 0;
  while (total() > room) {
    // Drop from the biggest pile that isn't the priority.
    const droppable = RESOURCE_IDS.filter((r) => loot[r] > 0 && r !== sim.plan.lootPriority);
    const pool: readonly ResourceId[] = droppable.length > 0 ? droppable : RESOURCE_IDS.filter((r) => loot[r] > 0);
    const drop = pool.reduce((a, b) => (loot[b] > loot[a] ? b : a));
    loot[drop] -= 1;
    dropped += 1;
  }
  leftBehind += Math.ceil(dropped / rich);
  return { loot, leftBehind };
}

function lootSummary(loot: Resources, items: readonly string[]): string {
  const parts: string[] = [];
  for (const res of RESOURCE_IDS) if (loot[res] > 0) parts.push(amountOf(res, loot[res]));
  parts.push(...items);
  return parts.join(', ');
}

// ---------------------------------------------------------------- the run

export interface SimulatedRun {
  returnAt: number;
  rations: number;
  beats: Beat[];
  result: RunResult;
  /** The id counter after the run (found items take ids). */
  nextId: number;
  /** The fork the run came to, if any (§7.12). */
  fork?: SimFork;
  /** On a led run, every fight it stopped and called home for (§7.13). */
  stops?: SimStop[];
  /** Each commanded fight as it ended, by its place in `stops`. */
  ends?: (FightView | undefined)[];
}

/** Replaying a run with the player's part in it. */
/** Someone setting out on a run, or standing at the gate in a raid (§9.8). */
export function newMember(s: Survivor): Member {
  const rerolls = startingRerolls(s);
  return {
    s,
    down: false,
    dead: false,
    fled: false,
    fleeRolled: false,
    tally: newTally(),
    rerollFails: rerolls.fails,
    rerollSuccesses: rerolls.successes,
    chronicleStart: s.chronicle.length,
    weaponKillsAtStart: s.equipment.weapon?.kills ?? 0,
    countersAtStart: { ...s.counters },
    traitsAtStart: s.traits.map((t) => t.id),
  };
}

export interface SimOptions {
  /** The order the guild gives at the fork (§7.12)... */
  answer?: string;
  /** ...and how long the crew waited for it (ms; 0 when missing). */
  answerWait?: number;
  /** On a led run, the player's part in each fight so far (§7.13); none for a fight nobody took up. */
  fights?: (FightPlan | undefined)[];
  /** Names already in use when the run set out; a replay from a run's start copy needs them, since the copy keeps only the crew. */
  taken?: readonly string[];
  /** Called home over the radio this long after setting out (ms, §9.8): the crew turns back instead of going on. */
  recallAt?: number;
  /** On a led run, a stand-in for the player that gives every round's orders as it's played (3.8.0; tests and measuring only). */
  commander?: (view: FightView) => RoundOrders;
  /** Keep each fight blow by blow on its beat, to be watched (§7.17, 3.20.0): the game's own runs, not estimates. */
  film?: boolean;
}

/**
 * What a run reads of the guild, copied: the crew, how they get on with each
 * other, the nemeses, and the rest of the guild without its history. A led
 * run keeps this, and is replayed from it with the player's orders (§7.13).
 */
export function runStart(state: GameState, plan: RunPlan): GameState {
  const crew = plan.crew.map((id) => {
    const s = state.survivors.find((x) => x.id === id);
    if (!s) throw new Error(`Unknown survivor: ${id}`);
    return structuredClone(s);
  });
  const relationships: Record<string, Relationship> = {};
  for (let i = 0; i < crew.length; i++) {
    for (let j = i + 1; j < crew.length; j++) {
      const rel = getRelationship(state, crew[i]!.id, crew[j]!.id);
      if (rel) relationships[pairKey(rel.a, rel.b)] = structuredClone(rel);
    }
  }
  const nemeses = structuredClone(state.nemeses ?? []);
  // Haven's file goes along without the hints' text: a run only needs to know which it has heard (§9.11).
  const haven = havenForRun(state.haven);
  return { ...state, survivors: crew, memorial: [], relationships, stash: [], runs: [], reports: [], log: [], nemeses, ...(haven ? { haven } : {}) };
}

/**
 * Simulate a run from start to finish. Does not change `state`: the crew is
 * cloned, and the outcome is returned for startRun/completeRun to apply.
 * `opts`: replay it with the player's answer at a fork (§7.12) or orders in its fights (§7.13).
 * A fight under command that needs the next round's orders throws a FightPause.
 */
export function simulateRun(state: GameState, plan: RunPlan, seed: string, departAt: number, opts: SimOptions = {}): SimulatedRun {
  // Deeper levels are the same place, only more dangerous (§7.10).
  // A nest of hollows there when they set out (§9.16, 3.24.0) makes the place worse.
  const nest = nestOnRun(state, plan, dayAt(state, departAt));
  const loc = nest ? withNest(atDepth(getLocation(plan.locationId), planDepth(plan))) : atDepth(getLocation(plan.locationId), planDepth(plan));
  const restStop = outpostNear(state, plan.locationId);
  const rng = new Rng(`run:${seed}`);
  const duration = runDuration(state, plan);

  const shell = runStart(state, plan);
  const crew = shell.survivors;

  const sim: Sim = {
    state: shell,
    rng,
    plan,
    loc,
    members: crew.map(newMember),
    departAt,
    offset: 0,
    beats: [],
    loot: { scrap: 0, rations: 0, meds: 0, ammo: 0, tech: 0, gas: 0 },
    items: [],
    meds: plan.meds,
    ammo: plan.ammo,
    // Nobody dies on a new guild's first trip (3.14.0).
    mercy: state.settings.difficulty === 'gentle' || plan.first === true,
    hadCombat: false,
    turnBack: false,
    routed: false,
    discovered: [],
    deaths: [],
    beatCounts: {},
    events: [],
    exploreBonus: 0,
    nemeses: shell.nemeses,
    nemesisNews: {},
    nemesisMet: false,
    takenNames: opts.taken ? new Set(opts.taken) : takenNames(state),
    rides: seating(state, plan).map(({ vehicleId, riders }) => {
      const v = structuredClone(state.vehicles.find((x) => x.id === vehicleId)!);
      return { v, def: getVehicleDef(v.defId), riders, wrecked: false };
    }),
    foundVehicles: [],
    animals: [],
    found: [],
    thin: onTurf(state, plan.locationId) ? VULTURES_TURF_FINDS : 1,
    // What's left of each level's finds, as it is when they set out (3.35.0).
    picked: [1, 2, 3].map((d) => pickedOver(state, plan.locationId, d)),
    ...simVultures(state, plan),
    delay: 0,
    // Crews carry a radio: at a fork they call home, tower or not (Aviel, 2.8.2; it took a
    // Radio Tower before). The tower is for calls for help, recruits, outposts, and calling
    // a crew home when raiders are seen.
    radio: true,
    ...(opts.answer !== undefined ? { answer: opts.answer, answerWait: opts.answerWait ?? 0 } : {}),
    ...(opts.film ? { film: true } : {}),
  };
  // A led run stops at every fight and calls home (§7.13). Any crew can be led (2.2.0).
  if (plan.lead) sim.lead = { plans: opts.fights ?? [], stops: [], ends: [], ...(opts.commander ? { commander: opts.commander } : {}) };
  // What's at the place for a while (§9.16, 3.24.0): the nest, and what the crew goes for, as when they set out.
  if (nest) sim.nest = nest;
  const happening = happeningOnRun(state, plan);
  if (happening) sim.happening = happening;
  // A rescue run carries the person who called for help, and what trouble they're in (§10.1).
  const call = state.rescue?.call;
  if (plan.job === 'rescue' && call && call.locationId === plan.locationId) sim.rescue = { person: structuredClone(call.person), trouble: call.trouble };

  startBeat(sim, 'depart', 'Setting Out');
  say(sim, plan.job === 'haven' ? HAVEN_JOURNEY.depart : flavor(sim, DEPART_LINES));
  if (sim.rides.length > 0) {
    // "The engine coughs and catches. Onto the Motorcycle and away." (2.8.6: it said "Engines" and "into" for a motorcycle.)
    const boarded = sim.rides.map((r) => `${r.def.board} the ${r.def.name}`);
    const where = boarded.length === 1 ? `${boarded[0]!} and away` : `${boarded.join(', ')}, and away`;
    const engines = sim.rides.length === 1 ? 'The engine coughs and catches.' : 'Engines cough and catch.';
    say(sim, `${engines} ${where.charAt(0).toUpperCase()}${where.slice(1)}.`);
  }
  // A trade run's packs are full of goods (§7.14): they're carried like anything found, and lost the same way.
  if (plan.job === 'trade' && plan.trade) sim.loot[plan.trade.give] += plan.trade.amount;
  // So is the price of something at a traders' camp (§9.16).
  if (sim.happening?.offer) for (const r of RESOURCE_IDS) sim.loot[r] += sim.happening.offer.price[r] ?? 0;
  // Short of rations, the crew goes anyway; whoever has none goes hungry.
  for (const s of hungryCrew(state, plan)) {
    const m = sim.members.find((x) => x.s.id === s.id)!;
    say(sim, fmt('{a.first} goes out on an empty stomach.', { a: m }), { tone: 'bad' });
    stress(sim, m, HUNGER_STRESS, 'going out hungry');
  }

  // Beats come from the distance, so a vehicle gets there sooner but meets as much on the way.
  const foot = footDuration(state, plan);
  const totalBeats = Math.max(MIN_BEATS, Math.min(MAX_BEATS, Math.round(foot / 60_000 / MINUTES_PER_BEAT) + 2));
  const middle = totalBeats - 1;
  const tradeAt = plan.job === 'trade' ? Math.floor(middle / 2) : -1;
  // The place's elite (§7.15, 3.12.0), on dice of its own.
  const elite = eliteOnRun(state, plan, seed, middle);
  if (elite) sim.elite = elite;
  // The best part of the level they're going to (§7.16, 3.13.0): a scavenging crew goes for it the first time it searches,
  // if it comes to it (3.30.0): known and not yet opened, or stumbled on. The next level's too, for pressing on.
  sim.partsKnown = locationState(state, plan.locationId).parts ?? [];
  sim.wander = wanderOnRun(state, seed);
  sim.partsOn = PART_JOBS.includes(plan.job) ? [planDepth(plan), planDepth(plan) + 1].filter((l) => comesToPart(state, plan.locationId, l, seed)) : [];
  const part = sim.partsOn.includes(planDepth(plan)) ? partAt(plan.locationId, planDepth(plan)) : undefined;
  // Pairs in the crew whose traits work together (§7.16).
  sim.perks = crewPerks(sim.members.map((m) => m.s));
  const slot = duration / totalBeats;
  let previous: MidKind | undefined;
  let done = 0;
  // The road east is a script, not random beats (§9.12, 3.0.0).
  let road: RoadPlayed | undefined;
  if (plan.job === 'haven') {
    road = playHavenRoad(sim, state, newMember);
    done = middle;
  }
  for (let i = 0; i < middle && !road; i++) {
    if (sim.turnBack || sim.routed || standing(sim).length === 0) break;
    // Time spent at a fork (waiting on the radio, or on what was ordered) pushes the rest back.
    sim.offset = Math.round(slot * (i + 1) + slot * (rng.next() - 0.5) * 0.4) + sim.delay;
    // Called home (§9.8): what would have come next never does.
    if (opts.recallAt !== undefined && sim.offset >= opts.recallAt) {
      calledHome(sim, Math.max(opts.recallAt, sim.beats.at(-1)?.at ?? 0));
      break;
    }
    // A trade run reaches the market halfway (§7.14).
    const kind = i === tradeAt ? 'trade' : pickBeatKind(sim, previous, i === middle - 1);
    // A new guild's first trip (3.14.0): the hounds come first, the first fight the player leads.
    if (plan.first && i === 0) {
      firstFight(sim);
      endBeat(sim, 'combat');
      previous = 'combat';
    } else if (plan.warband && i === 0) {
      // The warband, where it's camped (§9.17): they find it first, and strike first.
      warbandBeat(sim);
      endBeat(sim, 'combat');
      previous = 'combat';
    } else if (sim.happening && !sim.happening.reached && i === Math.min(1, middle - 1)) {
      // What they came for (§9.16): the convoy, the herd, the camp, on the second stretch.
      happeningBeat(sim);
      const k = sim.beats.at(-1)!.kind as MidKind;
      endBeat(sim, k);
      previous = k;
    } else if (kind === 'scavenge' && part && !sim.parts?.length) {
      // The place's best part (§7.16), instead of their first search: what it holds if they get in, nothing if they can't.
      partBeat(sim, part, planDepth(plan));
      endBeat(sim, 'scavenge');
      previous = 'scavenge';
    } else {
      if (kind === 'trade') tradeBeat(sim);
      else if (!tryFork(sim, kind) && !tryEvent(sim, kind)) BEAT_FNS[kind](sim);
      endBeat(sim, kind);
      previous = kind;
    }
    done += 1;
    // Someone sees the place's elite for the first time (3.12.0).
    if (i === elite?.signsAt && !sim.turnBack && !sim.routed && standing(sim).length > 0) eliteSigns(sim);
  }

  // Going after the place's elite (3.12.0): at the deepest point they find where it lives, unless they met it on the way.
  if (!road && plan.elite && elite?.known && !elite.met && done === middle && !sim.turnBack && !sim.routed && standing(sim).length > 0) {
    sim.delay += slot;
    sim.offset += slot;
    eliteLair(sim, () => eliteEncounter(sim, (budget, type) => escortFor(sim, budget, type), encounterBudget(sim)));
    endBeat(sim, 'combat');
  }

  // A hunt where hollows have nested (§9.16): at the deepest point, into the nest to burn it out.
  if (!road && plan.job === 'hunt' && sim.nest && done === middle && !sim.turnBack && !sim.routed && standing(sim).length > 0) {
    sim.delay += slot;
    sim.offset += slot;
    nestBeat(sim, sim.nest);
    endBeat(sim, 'combat');
  }

  // Press on or come home (3.11.0): at the deepest point, when going further in is a real gamble, they call.
  const deeper =
    !road && plan.pressOn && done === middle && !sim.turnBack && !sim.routed && !sim.fork && standing(sim).length > 0
      ? pressOnCall(sim, slot, duration, opts.recallAt)
      : undefined;

  const cutShort = done < middle || sim.turnBack || sim.routed;
  const outcome: RunOutcome =
    alive(sim).length === 0 ? 'lost' : sim.routed ? 'routed' : cutShort ? 'turnedBack' : 'completed';

  // Haven (§9.11): a crew that got there looks for what the lead said, and anyone home again may have come across a hint. Own dice.
  const havenLook = road ? undefined : runHaven(state, plan, departAt);
  const haven =
    havenLook && outcome !== 'lost'
      ? playRunHaven(
          outcome === 'completed' ? havenLook : { tries: 0, hints: havenLook.hints, ...(havenLook.dreamer ? { dreamer: havenLook.dreamer } : {}) },
          seed,
          alive(sim).map((m) => m.s),
          plan.job === 'scout',
          (s) => s.stats.wits,
          standing(sim).map((m) => m.s.id),
        )
      : undefined;
  if (haven?.lead?.found) {
    startBeat(sim, 'discovery', 'For Haven');
    const clue = getClue(haven.lead.clue);
    const found = findLine(clue, alive(sim).find((m) => m.s.id === haven.lead!.by)!.s);
    say(sim, found, { tone: 'good' });
    // A run's biggest moment, most likely (3.21.0); Haven's finds are filed at home, not in the Chronicle out here.
    sim.beats.at(-1)!.marks = [{ who: haven.lead.by!, text: found, tags: ['haven', 'clue'] }];
    // What it says, and where it points (Aviel, 2.9.1: "it should be very clear... what the clue says... what's the next clue that it leads to").
    say(sim, clue.text);
    const next = pointsLine(state, clue.id);
    if (next) say(sim, next);
  }
  if (haven?.hint) {
    startBeat(sim, 'travel', 'On the road');
    say(sim, haven.hint.text);
  }
  // The one Haven's broadcast pulled in walks off east (§9.11). They're still counted with the crew for the rest of the run, so nothing else changes.
  if (haven?.ran) {
    startBeat(sim, 'travel', 'The highway east');
    say(sim, fillRoles(dreamerWords(state).run, { a: sim.members.find((m) => m.s.id === haven.ran!.id)!.s }), { tone: 'bad' });
  }
  sim.offset =
    sim.walkingFrom !== undefined
      ? Math.round(sim.walkingFrom + foot * WALK_HOME_SHARE)
      : cutShort
        ? Math.min(duration + sim.delay, Math.max(sim.offset + 60_000, Math.round((sim.offset - sim.delay) * 1.5) + sim.delay))
        : duration + sim.delay;

  startBeat(sim, 'return', outcome === 'lost' ? 'Silence' : 'Home');
  if (road && outcome !== 'lost') say(sim, road.end.won ? HAVEN_JOURNEY.home.won : HAVEN_JOURNEY.home.lost, road.end.won ? { tone: 'good' } : { tone: 'bad' });
  else say(sim, flavor(sim, RETURN_LINES[outcome]), outcome === 'completed' ? {} : { tone: 'bad' });
  const rescue = rescueNews(sim, outcome);
  // The road itself wears on people (§6): a little for going out at all, more the longer they're away.
  // By the length, the danger (the level's) and the runs they've already set out on today (3.35.0).
  const departDay = dayAt(state, departAt);
  for (const m of alive(sim)) stress(sim, m, roadStress(sim.offset, sim.loc.danger, roadOn(m.s, departDay).runs), 'the road');
  if (sim.walkingFrom !== undefined && outcome !== 'lost') {
    say(sim, sim.members.length === 1 ? 'It is a long way on foot.' : 'It is a long way on foot, and nobody talks much.', { tone: 'bad' });
    for (const m of alive(sim)) stress(sim, m, WALK_HOME_STRESS, 'the long walk home');
  } else if (restStop && outcome !== 'lost') {
    // A rest stop at the guild's outpost on the way home (§7.9).
    const where = getLocation(restStop.locationId).name;
    say(sim, sim.members.length === 1 ? `${sim.members[0]!.s.firstName} stops at the outpost at ${where} to rest and get patched up.` : `The crew stops at the outpost at ${where} to rest and get patched up.`, { tone: 'good' });
    for (const m of alive(sim)) {
      m.s.hp = Math.min(maxHp(m.s), m.s.hp + OUTPOST_REST_HP);
      stress(sim, m, -OUTPOST_REST_STRESS);
    }
  }
  // Every run wears a vehicle down.
  const vehicleNews: VehicleNews[] = sim.rides.map((r) => {
    // Nobody drives home from a lost run.
    if (r.wrecked || outcome === 'lost') return { id: r.v.id, defId: r.v.defId, condition: 0, wrecked: true };
    // Ordinary wear goes with the distance (3.7.2): a short hop wears it a little, a long road the full amount.
    const near = Math.max(WEAR_NEAR_SHARE, Math.min(1, sim.loc.durationMin / WEAR_FULL_MIN));
    const condition = Math.max(0, r.v.condition - Math.max(1, Math.round(rng.int(r.def.wear[0], r.def.wear[1]) * near)));
    return { id: r.v.id, defId: r.v.defId, condition };
  });
  if (outcome !== 'lost') aftermath(sim);

  const { loot, leftBehind } = packLoot(sim, outcome);
  if (outcome === 'completed' || outcome === 'turnedBack') {
    const summary = lootSummary(loot, sim.items.map(itemName));
    const solo = sim.members.length === 1 ? sim.members[0]!.s.firstName : undefined;
    const loads = `${leftBehind} ${leftBehind === 1 ? 'load' : 'loads'}`;
    if (solo) {
      say(sim, summary ? `${solo} brings back: ${summary}.` : `${solo} brings back nothing but a sore back.`, summary ? { tone: 'good' } : {});
      if (leftBehind > 0) say(sim, `${solo} had to leave ${loads} behind: too much for one person to carry.`);
    } else {
      say(sim, summary ? `They bring back: ${summary}.` : 'They bring back nothing but themselves.', summary ? { tone: 'good' } : {});
      if (leftBehind > 0) say(sim, `They had to leave ${loads} behind: too much to carry.`);
    }
  }

  const range = EXPLORE_GAIN[plan.job];
  // A short place maps less a run (3.35.0): six quick runs map about what one longer one does.
  const fullGain = Math.round(rng.int(range[0], range[1]) * exploreScale(plan.locationId, planDepth(plan))) + sim.exploreBonus;
  const exploredGain = outcome === 'completed' ? fullGain : outcome === 'turnedBack' ? Math.floor(fullGain / 2) : 0;
  // What they now know of the place's best parts (§7.16): the ones they came to, and, scouting all the way, the next level's.
  const scoutedAhead = plan.job === 'scout' && outcome === 'completed' && planDepth(plan) < DEPTHS && partAt(plan.locationId, planDepth(plan) + 1) ? [planDepth(plan) + 1] : [];
  const partsSeen = [...new Set([...(sim.parts ?? []), ...scoutedAhead])].sort((a, b) => a - b);

  // The last beat's marks (3.21.0).
  noteMarks(sim);
  const highlights: RunHighlight[] = [];
  for (const m of sim.members) {
    for (const entry of m.s.chronicle.slice(m.chronicleStart)) highlights.push({ survivorId: m.s.id, text: entry.text });
  }

  return {
    returnAt: departAt + sim.offset,
    rations: rationsPacked(state, plan),
    beats: sim.beats,
    nextId: shell.nextId,
    ...(sim.fork ? { fork: sim.fork } : {}),
    ...(sim.lead ? { stops: sim.lead.stops, ends: sim.lead.ends } : {}),
    result: {
      outcome,
      ...(deeper !== undefined ? { deeper } : {}),
      crew: sim.members.map((m) => m.s),
      relationships: Object.values(shell.relationships),
      loot,
      items: sim.items,
      leftBehind,
      medsLeft: outcome === 'lost' || outcome === 'routed' ? 0 : sim.meds,
      ammoLeft: outcome === 'lost' || outcome === 'routed' ? 0 : sim.ammo,
      exploredGain,
      discovered: outcome === 'lost' ? [] : sim.discovered,
      deaths: sim.deaths,
      highlights,
      events: sim.events,
      nemeses: nemesisNewsList(sim),
      ...(elite && eliteNewsMatters(elite.news, outcome) ? { elites: [eliteNewsHome(elite.news, outcome)] } : {}),
      ...(sim.warbandNews ? { warband: sim.warbandNews } : {}),
      ...(sim.happening || sim.happeningNews ? { happenings: [...(sim.happening ? [{ id: sim.happening.h.id, reached: sim.happening.reached === true }] : []), ...(sim.happeningNews ?? [])] } : {}),
      ...(outcome !== 'lost' && partsSeen.length > 0 ? { parts: partsSeen } : {}),
      ...(outcome !== 'lost' && (sim.opened?.length ?? 0) > 0 ? { opened: [...sim.opened!] } : {}),
      ...(outcome !== 'lost' && (sim.specialsFound?.length ?? 0) > 0 ? { specials: [...sim.specialsFound!] } : {}),
      ...(vehicleNews.length > 0 ? { vehicles: vehicleNews } : {}),
      ...(sim.foundVehicles.length > 0 && outcome !== 'lost' ? { foundVehicles: sim.foundVehicles } : {}),
      ...(rescue ? { rescue } : {}),
      ...(sim.animals.length > 0 && (outcome === 'completed' || outcome === 'turnedBack') ? { animals: sim.animals } : {}),
      ...(sim.found.length > 0 && (outcome === 'completed' || outcome === 'turnedBack') ? { found: sim.found } : {}),
      ...(sim.vultures && vultureNewsMatters(sim.vultures.news) ? { vultures: sim.vultures.news } : {}),
      ...(haven ? { haven } : {}),
      ...(road ? { havenEnd: road.end } : {}),
    },
  };
}

/** The Vultures as this run sees them: only in their turf, or when going for a camp (§7.11). Copies, so the real ones don't change. */
function simVultures(state: GameState, plan: RunPlan): { vultures?: SimVultures } {
  if (!vulturesActive(state) || (!onTurf(state, plan.locationId) && plan.job !== 'assault')) return {};
  const v = state.vultures;
  const camp = campAt(state, plan.locationId);
  const leader = camp ? campLeader(state, camp) : undefined;
  const near = neighbours(plan.locationId)
    .map((id) => campAt(state, id))
    .map((c) => (c ? campLeader(state, c) : undefined))
    .find((m) => m !== undefined);
  return {
    vultures: {
      band: vultureBand(state),
      standing: v.standing,
      strength: v.strength,
      ...(camp ? { camp: { locationId: camp.locationId, home: camp.home === true, ...(leader ? { leader: structuredClone(leader) } : {}) } } : {}),
      ...(near ? { nearby: structuredClone(near) } : {}),
      met: false,
      news: { standing: 0, strength: 0, met: [], killed: [], captured: [], history: [] },
    },
  };
}

function vultureNewsMatters(n: VultureNews): boolean {
  return n.standing !== 0 || n.strength !== 0 || n.met.length > 0 || n.killed.length > 0 || n.captured.length > 0 || n.campTaken !== undefined || n.history.length > 0;
}
