/**
 * Meeting the warband on the road (§9.17, 3.25.0): a hunt sent to where it's camped finds it at the first stretch
 * and strikes first. A bigger fight than anything else there, with its brutes and an enforcer; win, and it's broken
 * and never comes. The run goes after what the plan says (`RunPlan.warband`), so every replay agrees.
 */
import { getEnemy } from '../content/index.ts';
import { RAID_BANDS } from '../content/raids.ts';
import { MAX_ENEMIES, WARBAND_FIGHT } from '../constants.ts';
import { addChronicle } from '../chronicle.ts';
import { resolveFight } from './beats.ts';
import { encounterBudget, newEnemy, type Enemy } from './combat.ts';
import { simDay, say, standing, startBeat, type Sim } from './context.ts';

/** The warband's camp: who's there, bought like a fight at the place, but bigger. */
function camp(sim: Sim): Enemy[] {
  const kinds = RAID_BANDS.warband.kinds.map(getEnemy);
  let budget = encounterBudget(sim) * WARBAND_FIGHT;
  const out: Enemy[] = [];
  // It has an enforcer leading it, if there's room for one.
  const lead = getEnemy('raider_enforcer');
  if (lead.threat <= budget) {
    out.push(newEnemy(lead, sim.loc.danger));
    budget -= lead.threat;
  }
  while (out.length < MAX_ENEMIES) {
    const affordable = kinds.filter((d) => d.threat <= budget);
    if (affordable.length === 0) break;
    const def = sim.rng.pick(affordable);
    out.push(newEnemy(def, sim.loc.danger));
    budget -= def.threat;
  }
  if (out.length === 0) out.push(newEnemy(kinds[0]!, sim.loc.danger));
  return out;
}

export function warbandBeat(sim: Sim): void {
  startBeat(sim, 'combat', 'The warband');
  const solo = sim.members.length === 1;
  say(
    sim,
    solo
      ? 'Their fires are easy to find, and so are they: a dozen tents, men sleeping off the walk, a sentry more interested in his breakfast. There’s a way in through the ditch.'
      : 'Their fires are easy to find, and so are they: a dozen tents, men sleeping off the walk, a sentry more interested in his breakfast. The crew comes in through the ditch, quiet.',
  );
  const enemies = camp(sim);
  const fought = resolveFight(sim, enemies, { ambushed: false, drop: true });
  if (fought.end !== 'won' || standing(sim).length === 0) {
    say(sim, 'The warband picks itself up and walks on, angrier than before.', { tone: 'bad' });
    sim.warbandNews = { id: sim.plan.warband!, broken: false };
    return;
  }
  say(sim, 'What’s left of the warband scatters into the scrub, and the camp burns behind them. It won’t be walking anywhere now.', { tone: 'good' });
  sim.warbandNews = { id: sim.plan.warband!, broken: true };
  const day = simDay(sim);
  for (const m of standing(sim)) addChronicle(m.s, day, `Broke the warband at ${sim.loc.name.replace(/^The /, 'the ')} before it got anywhere.`, ['warband', 'broken']);
}
