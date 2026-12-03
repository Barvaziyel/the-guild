/**
 * Specials that turn up anywhere (§7.16, 3.33.0; Aviel, 2026-12-03: "from bosses or named enemies, or maybe even just
 * randomly, very rarely"): what a named enemy hoarded, now and then, or a find on an ordinary search, very rarely. Each
 * once only: the run takes what's left of them at departure (`GameState.found`), and its own dice (`special:` and the
 * run's seed) decide, so nothing else on the run changes for it.
 */
import { WANDER_SPECIALS } from '../content/index.ts';
import { addChronicle } from '../chronicle.ts';
import { NEMESIS_SPECIAL, WANDER_FIND } from '../constants.ts';
import { createItem } from '../gear.ts';
import { Rng } from '../rng.ts';
import { fullName } from '../text.ts';
import type { GameState } from '../types.ts';
import { say, simDay, type Member, type Sim } from './context.ts';

/** What's left to find, and the dice for it. */
export function wanderOnRun(state: GameState, seed: string): Sim['wander'] {
  const had = new Set(state.found ?? []);
  return { dice: new Rng(`special:${seed}`), left: WANDER_SPECIALS.filter((g) => !had.has(g.id)).map((g) => g.id) };
}

/** One of them, if the dice say so: in someone's hands, with its name and story. */
function give(sim: Sim, m: Member, line: (name: string) => string): boolean {
  const w = sim.wander;
  if (!w || w.left.length === 0) return false;
  const id = w.dice.pick(w.left);
  w.left = w.left.filter((x) => x !== id);
  const def = WANDER_SPECIALS.find((g) => g.id === id)!;
  const day = simDay(sim);
  const item = createItem(sim.state, id, 'relic');
  item.name = def.prize.name;
  item.history = [{ day, text: def.prize.story }, { day, text: `Found by ${fullName(m.s)} at ${sim.loc.name.replace(/^The /, 'the ')}.` }];
  sim.items.push(item);
  (sim.specialsFound ??= []).push(id);
  say(sim, line(def.prize.name), { tone: 'good' });
  addChronicle(m.s, day, `Found ${def.prize.name} at ${sim.loc.name.replace(/^The /, 'the ')}.`, ['special', id]);
  return true;
}

/** A named enemy's hoard, now and then (in place of the Relic it would leave). */
export function nemesisSpecial(sim: Sim, m: Member, nemesis: string): boolean {
  if (!sim.wander?.left.length || !sim.wander.dice.chance(NEMESIS_SPECIAL)) return false;
  return give(sim, m, (name) => `Among what ${nemesis} hoarded, ${m.s.firstName} finds something there is only one of: ${name}.`);
}

/** A good search, very rarely. */
export function searchSpecial(sim: Sim, m: Member): boolean {
  if (!sim.wander?.left.length || !sim.wander.dice.chance(WANDER_FIND)) return false;
  return give(sim, m, (name) => `Under a heap of nothing much, ${m.s.firstName} turns up something that is a great deal: ${name}.`);
}
