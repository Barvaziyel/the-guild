/**
 * What someone says (§4.7, 3.19.0): a short line in their own voice, picked from how they are, who they're with, where
 * they work, what they want and their traits. Pure and seeded by whoever asks (the yard's visit, a fight's act), so the
 * same moment says the same thing. The lines are data in `content/lines.ts`.
 */
import { BOND_LINES, FIGHT_LINES, FIGHT_TRAIT_LINES, MOOD_LINES, PLACE_WANT_LINES, POST_LINES, TRAIT_LINES, WANT_LINES } from './content/lines.ts';
import { GEAR, getLocation } from './content/index.ts';
import { atDepot, buildingName } from './depot/buildings.ts';
import { arePartners, relationshipLabel, relationshipScore } from './relationships.ts';
import type { Rng } from './rng.ts';
import { hasTrait } from './traits.ts';
import type { BuildingId, GameState, Survivor, Want } from './types.ts';

interface Option {
  weight: number;
  lines: readonly string[];
  fill?: Record<string, string>;
}

const fill = (text: string, values: Record<string, string> = {}): string => text.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);

/** The one gone that `s` misses most: someone in the Memorial they were close to, the latest first. */
export function missing(state: GameState, s: Survivor): Survivor | undefined {
  return [...state.memorial].reverse().find((d) => relationshipScore(state, s.id, d.id) >= 20);
}

/** What someone with this want says about it: back where someone died, or somewhere to see, by why they want it. */
function wantLines(want: Want): readonly string[] {
  if (want.kind !== 'place') return WANT_LINES[want.kind];
  return [...WANT_LINES.place, ...(want.why === 'lost' && want.dead ? PLACE_WANT_LINES.lost : PLACE_WANT_LINES.see)];
}

/** The words of a want, filled in. */
export function wantLine(state: GameState, want: Want, rng: Rng): string {
  return fill(rng.pick(wantLines(want)), wantValues(state, want));
}

/** "an old photo", "a lucky coin", "dog tags": a trinket's name with its article, if it takes one. */
export function withArticle(name: string): string {
  if (/s$/.test(name) && !/ss$/.test(name)) return name;
  return /^[aeiou]/.test(name) ? `an ${name}` : `a ${name}`;
}

/** What a want's placeholders stand for. */
export function wantValues(state: GameState, want: Want): Record<string, string> {
  switch (want.kind) {
    case 'place': {
      const dead = state.memorial.find((d) => d.id === want.dead);
      // Mid-sentence, "the Rail Yard": no line starts with the place.
      return { place: getLocation(want.target).name.replace(/^The /, 'the '), ...(dead ? { dead: dead.firstName } : {}) };
    }
    case 'trinket': {
      const thing = (GEAR.find((g) => g.id === want.target)?.name ?? 'keepsake').toLowerCase();
      return { thing, athing: withArticle(thing) };
    }
    case 'nemesis':
      return { nemesis: state.nemeses.find((n) => n.id === want.target)?.name ?? 'it' };
    case 'post':
      return { building: buildingName(state, want.target as BuildingId) };
    case 'apart':
      return { b: state.survivors.find((x) => x.id === want.target)?.firstName ?? 'them' };
    default:
      return {};
  }
}

/** Something `s` might say in the yard now, or nothing. */
export function yardLine(state: GameState, s: Survivor, rng: Rng): string | undefined {
  const options: Option[] = [];
  const want = state.wants?.find((w) => w.who === s.id);
  if (want) options.push({ weight: 6, lines: wantLines(want), fill: wantValues(state, want) });
  if (hasTrait(s, 'down_with_fever') || hasTrait(s, 'feverish')) options.push({ weight: 5, lines: MOOD_LINES.fever });
  if (hasTrait(s, 'badly_wounded')) options.push({ weight: 5, lines: MOOD_LINES.badly });
  else if (hasTrait(s, 'wounded')) options.push({ weight: 4, lines: MOOD_LINES.wounded });
  if (hasTrait(s, 'exhausted')) options.push({ weight: 2, lines: MOOD_LINES.tired });
  if (hasTrait(s, 'expecting') || hasTrait(s, 'nearly_due')) options.push({ weight: 3, lines: MOOD_LINES.expecting });
  const gone = hasTrait(s, 'grieving') ? missing(state, s) : undefined;
  if (gone) options.push({ weight: 6, lines: MOOD_LINES.grieving, fill: { dead: gone.firstName } });
  if (s.stress >= 70) options.push({ weight: 4, lines: MOOD_LINES.stressed });
  else if (s.stress <= 15) options.push({ weight: 1, lines: MOOD_LINES.happy });
  const home = state.survivors.filter(atDepot);
  if (state.resources.rations < home.length) options.push({ weight: 3, lines: MOOD_LINES.hungry });
  for (const o of home) {
    if (o === s) continue;
    const label = arePartners(state, s.id, o.id) ? 'partner' : relationshipLabel(state, s.id, o.id);
    if (label === 'partner' || label === 'bonded' || label === 'rival' || label === 'feud') {
      options.push({ weight: label === 'feud' ? 3 : 1.5, lines: BOND_LINES[label], fill: { b: o.firstName } });
    }
  }
  if (s.post && 'building' in s.post) options.push({ weight: 2, lines: POST_LINES[s.post.building] });
  for (const t of s.traits) {
    const lines = TRAIT_LINES[t.id];
    if (lines && !t.hidden) options.push({ weight: 2, lines });
  }
  if (options.length === 0) return undefined;
  const pick = rng.weightedBy(options, (o) => o.weight);
  return fill(rng.pick(pick.lines), pick.fill);
}

export type FightMoment = 'down' | 'kill' | 'save' | 'hurt' | 'avenge';

/** What someone shouts in a fight: now and then in their own voice, by trait. `b` is whoever it's about. */
export function fightLine(s: Survivor, moment: FightMoment, rng: Rng, b?: string): string {
  const own = moment === 'down' || moment === 'kill' || moment === 'hurt' ? s.traits.flatMap((t) => (t.hidden ? [] : (FIGHT_TRAIT_LINES[t.id]?.[moment] ?? []))) : [];
  const lines = own.length > 0 && rng.chance(0.45) ? own : FIGHT_LINES[moment];
  return fill(rng.pick(lines), b ? { b } : {});
}
