/**
 * A place's best part on a run (§7.16, 3.13.0): a scavenging crew goes for it instead of its first search, and someone
 * who covers each of its needs has a go at it: a roll, and a good chance (3.30.0). With nobody who covers one, an
 * aggressive crew has a go anyway, against the odds; any other leaves it, and that stretch brings nothing. A go that
 * doesn't work costs what it costs, and the part waits for the next run.
 */
import { NEEDS, PART_HAUL, getTrait, type NeedDef, type PartDef } from '../content/index.ts';
import { NEED_CARGO, NEED_FIND, NEED_FIND_PER_DANGER, NEED_TOOL, NEED_TRY_DC, PART_DC } from '../constants.ts';
import { coverNeed, gearCalled, needBar, partDanger, type NeedCover } from '../needs.ts';
import { addChronicle } from '../chronicle.ts';
import { createItem } from '../gear.ts';
import { fullName } from '../text.ts';
import { revealTrait } from '../traits.ts';
import { RESOURCE_IDS, type CheckInfo, type ResourceId } from '../types.ts';
import { addLoot, lootMult, lootText, pickResource, resolveFight, richFind } from './beats.ts';
import { buildEncounter, describeGroup } from './combat.ts';
import { absorbRads, bestBy, capitalize, check, flavor, fmt, hurt, practice, running, say, simBonus, simDay, standing, startBeat, stress, type Member, type Sim } from './context.ts';

/** The vehicle a load would go on: running, with room for it. */
function rideFor(sim: Sim): string | undefined {
  const ride = running(sim).find((r) => r.def.cargo >= NEED_CARGO);
  return ride ? `the ${ride.def.name}` : undefined;
}

/** Whether the crew has a vehicle running with room for a load. */
export function simCarries(sim: Sim): boolean {
  return rideFor(sim) !== undefined;
}

/** Play the part: the stretch is spent on it, whether they get in or not. */
export function partBeat(sim: Sim, part: PartDef, level: number): void {
  startBeat(sim, 'scavenge', part.title);
  say(sim, sim.rng.pick(part.sight));
  (sim.parts ??= []).push(level);
  const danger = partDanger(sim.plan.locationId, level);
  let finder: Member | undefined;
  for (const need of part.needs) {
    const def = NEEDS[need.kind];
    const it = need.it ?? part.it;
    const vars = { it, It: capitalize(it) };
    const crew = standing(sim);
    const ride = def.vehicle ? rideFor(sim) : undefined;
    const cover = coverNeed(
      crew.map((m) => m.s),
      need.kind,
      danger,
      { vehicle: ride !== undefined, hidden: true },
    );
    if (cover) {
      const a = crew.find((m) => m.s.id === cover.by)!;
      const result = check(sim, a, def.stat, partDc(sim, a, def, cover, danger), def.contexts);
      if (result.success) {
        finder = covered(sim, def, cover, crew, { ...vars, ...(ride ? { ride } : {}) }, result.info);
        continue;
      }
      say(sim, fmt(sim.rng.pick(def.tries), { a }, vars));
      failed(sim, def, a, vars, result.info);
      return;
    }
    if (sim.plan.approach !== 'aggressive') {
      say(sim, flavor(sim, def.skip, {}, vars));
      return;
    }
    const a = bestBy(crew, (m) => simBonus(sim, m, def.stat, def.contexts))!;
    say(sim, fmt(sim.rng.pick(def.tries), { a }, vars));
    const result = check(sim, a, def.stat, NEED_TRY_DC + danger, def.contexts);
    if (result.success) {
      say(sim, fmt(sim.rng.pick(def.won), { a }, vars), { check: result.info });
      finder = a;
      continue;
    }
    failed(sim, def, a, vars, result.info);
    return;
  }
  inside(sim, part, finder ?? bestBy(standing(sim), (m) => simBonus(sim, m, 'wits', ['scavenge']))!);
  (sim.opened ??= []).push(level);
}

/**
 * How hard someone who covers a need finds it: PART_DC plus the danger there, less NEED_TOOL with a tool or a second pair
 * of hands; a trait, gear or a vehicle that does it puts them a point past the bar, however good they are.
 */
function partDc(sim: Sim, a: Member, def: NeedDef, cover: NeedCover, danger: number): number {
  const dc = PART_DC + danger;
  if (cover.how === 'stat') return dc;
  if (cover.how === 'tool' || cover.how === 'together') return dc - NEED_TOOL;
  return dc - Math.max(0, needBar(danger) + 1 - simBonus(sim, a, def.stat, def.contexts));
}

/** Someone covers it and their go worked: say how, and let a hidden trait that did it show. The roll was their practice. */
function covered(sim: Sim, def: NeedDef, cover: NeedCover, crew: readonly Member[], vars: Record<string, string>, info: CheckInfo): Member {
  const a = crew.find((m) => m.s.id === cover.by)!;
  const b = cover.with ? crew.find((m) => m.s.id === cover.with) : undefined;
  const lines = def.covered;
  const withTool = cover.item ? { ...vars, tool: gearCalled(cover.item) } : vars;
  switch (cover.how) {
    case 'trait':
      say(sim, fmt(sim.rng.pick(lines.trait ?? lines.stat), { a }, vars), { tone: 'good', check: info });
      if (a.s.traits.some((t) => t.id === cover.trait && t.hidden)) {
        revealTrait(a.s, cover.trait!, simDay(sim));
        say(sim, `So that is how it is: ${a.s.firstName} is ${getTrait(cover.trait!).name}.`);
      }
      break;
    case 'gear':
      say(sim, fmt(sim.rng.pick(lines.gear ?? lines.stat), { a }, withTool), { tone: 'good', check: info });
      break;
    case 'tool':
      say(sim, fmt(sim.rng.pick(lines.tool ?? lines.stat), { a }, withTool), { tone: 'good', check: info });
      break;
    case 'together':
      say(sim, fmt(sim.rng.pick(lines.together ?? lines.stat), { a, b: b! }, vars), { tone: 'good', check: info });
      break;
    case 'vehicle':
      say(sim, flavor(sim, lines.vehicle!, { a }, vars), { tone: 'good', check: info });
      break;
    case 'stat':
      say(sim, fmt(sim.rng.pick(lines.stat), { a }, vars), { tone: 'good', check: info });
      break;
  }
  if (b) practice(sim, b, def.stat, info.dc);
  return a;
}

/** A go that didn't work: what it cost, and whether something came. */
function failed(sim: Sim, def: NeedDef, a: Member, vars: Record<string, string>, info: CheckInfo): void {
  const fail = def.fail;
  let tail = '';
  if (fail.hurt) {
    const damage = sim.rng.int(fail.hurt[0], fail.hurt[1]) + (fail.danger ? sim.loc.danger : 0);
    const down = hurt(sim, a, damage, fail.cause ?? 'a bad try');
    tail = ` (-${damage} HP)${down ? ` ${a.s.firstName} is down.` : ''}`;
  }
  say(sim, `${fmt(sim.rng.pick(def.lost), { a }, vars)}${tail}`, { check: info, tone: 'bad' });
  if (fail.rads) absorbRads(a, sim.rng.int(fail.rads[0], fail.rads[1]));
  if (fail.stress) stress(sim, a, fail.stress, fail.cause ?? 'a bad try');
  if (fail.fight && standing(sim).length > 0 && sim.rng.chance(fail.fight.chance)) {
    if (fail.fight.line) say(sim, fail.fight.line, { tone: 'bad' });
    const enemies = buildEncounter(sim, fail.fight.type);
    say(sim, `${capitalize(describeGroup(enemies))}${enemies.length === 1 ? ' attacks' : ' attack'} at once.`, { tone: 'bad' });
    resolveFight(sim, enemies, { ambushed: false, drop: false });
  } else if (fail.quiet) {
    say(sim, flavor(sim, fail.quiet, { a }, vars));
  }
}

/**
 * In: what's there, the haul and a piece of gear, prime (3.30.0: got into once, so it pays like it). Half of the haul is what
 * the part holds, the other half what the place gives up anyway (mostly scrap, most places), each in two lots.
 */
function inside(sim: Sim, part: PartDef, finder: Member): void {
  say(sim, sim.rng.pick(part.inside));
  const units = (NEED_FIND + NEED_FIND_PER_DANGER * (sim.loc.danger - 1)) * (part.size ?? 1) * lootMult(finder);
  const taken: Partial<Record<ResourceId, number>> = {};
  for (let k = 0; k < 4; k++) {
    const res = k < 2 ? sim.rng.weightedBy(RESOURCE_IDS, (r) => part.loot[r] ?? 0) : pickResource(sim);
    const n = richFind(sim, units / 4);
    addLoot(sim, res, n);
    taken[res] = (taken[res] ?? 0) + n;
  }
  say(sim, flavor(sim, PART_HAUL, { a: finder }, { loot: lootText(taken) }), { tone: 'good' });
  // And the prize (3.32.0): one of a kind, with its name and where it was.
  const day = simDay(sim);
  const prize = createItem(sim.state, part.prize.item, 'relic');
  prize.name = part.prize.name;
  prize.history = [{ day, text: part.prize.story }, { day, text: `Found by ${fullName(finder.s)}.` }];
  sim.items.push(prize);
  say(sim, `And the best of it: ${part.prize.name}. ${finder.s.firstName} takes it.`, { tone: 'good' });
  addChronicle(finder.s, day, `Found ${part.prize.name} in ${part.it} at ${sim.loc.name.replace(/^The /, 'the ')}.`, ['special', part.prize.item]);
}
