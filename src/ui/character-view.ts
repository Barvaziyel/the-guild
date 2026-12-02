/**
 * What kind of Depot it is (§9.14, 3.22.0), on screen (Aviel, 2026-12-02: "in the yard, and a line"): what the road
 * says of it, in words, never numbers; its name (Welcoming, Wary, Merciful, Ruthless: Aviel's words); what it does,
 * as tags, the good and the bad of each end; and what the yard shows at the gate.
 */
import { leanings, type GameState, type Leaning } from '../engine/index.ts';
import type { YardModel } from '../scene/index.ts';
import type { Chip } from './glyphs.ts';

/** The ends as the game names them. */
export const LEANING_NAMES: Record<Leaning, string> = {
  welcoming: 'Welcoming',
  wary: 'Wary',
  merciful: 'Merciful',
  ruthless: 'Ruthless',
};

const SAYS_OPEN: Record<'welcoming' | 'wary', string> = {
  welcoming: 'takes in anyone who comes to the gate',
  wary: 'keeps its gate shut to strangers',
};
const SAYS_MERCY: Record<'merciful' | 'ruthless', string> = {
  merciful: 'spares those who come at it',
  ruthless: 'nobody crosses it twice',
};

/** What the road says of the Depot, if it's known for anything yet. */
export function characterLine(state: GameState): string | undefined {
  const ls = leanings(state);
  const open = ls.find((l): l is 'welcoming' | 'wary' => l === 'welcoming' || l === 'wary');
  const mercy = ls.find((l): l is 'merciful' | 'ruthless' => l === 'merciful' || l === 'ruthless');
  if (!open && !mercy) return undefined;
  if (open && mercy) return `Word on the road: the Depot ${SAYS_OPEN[open]}, and ${SAYS_MERCY[mercy]}.`;
  if (open) return `Word on the road: the Depot ${SAYS_OPEN[open]}.`;
  return mercy === 'ruthless' ? 'Word on the road: nobody crosses the Depot twice.' : `Word on the road: the Depot ${SAYS_MERCY[mercy!]}.`;
}

/** What it's known for, by name: "Welcoming", "Wary and Ruthless". */
export function characterName(state: GameState): string | undefined {
  const ls = leanings(state);
  return ls.length > 0 ? ls.map((l, i) => (i === 0 ? LEANING_NAMES[l] : LEANING_NAMES[l].toLowerCase())).join(' and ') : undefined;
}

/** What each end does, the good and the bad of it, as tags (no numbers: Aviel, 2.8.2). */
const DOES: Record<Leaning, Chip[]> = {
  welcoming: [
    { glyph: 'home', text: 'More at the gate', tone: 'good', label: 'More strangers come to the gate asking to join.' },
    { glyph: 'scales', text: 'More traders', tone: 'good', label: 'Traders come by more often.' },
    { glyph: 'radio', text: 'More calls for help', tone: 'good', label: 'More calls for help come over the radio.' },
    { glyph: 'war', text: 'Raiders sooner', tone: 'bad', label: 'Raiders come sooner: they know the gate opens.' },
  ],
  wary: [
    { glyph: 'shield', text: 'Raiders later', tone: 'good', label: 'Raiders leave the Depot alone longer.' },
    { glyph: 'war', text: 'Smaller raids', tone: 'good', label: 'Raids are smaller.' },
    { glyph: 'home', text: 'Fewer at the gate', tone: 'bad', label: 'Fewer strangers come asking to join.' },
    { glyph: 'scales', text: 'Fewer traders', tone: 'bad', label: 'Traders come by less often.' },
    { glyph: 'radio', text: 'Fewer calls for help', tone: 'bad', label: 'Fewer calls for help come over the radio.' },
  ],
  merciful: [
    { glyph: 'heart', text: 'Captives stay', tone: 'good', label: 'Captives asked to join say yes more often.' },
    { glyph: 'hearts', text: 'The Vultures warm', tone: 'good', label: 'The Vultures think better of the Depot, day by day.' },
    { glyph: 'scrap', text: 'Tolls cost more', tone: 'bad', label: 'Raiders at the gate ask more to go away.' },
    { glyph: 'eye', text: 'Hard to stare down', tone: 'bad', label: 'Raiders are harder to stare down: they think the Depot is soft.' },
  ],
  ruthless: [
    { glyph: 'scrap', text: 'Tolls cost less', tone: 'good', label: 'Raiders at the gate ask less to go away.' },
    { glyph: 'eye', text: 'Easy to stare down', tone: 'good', label: 'Raiders are easier to stare down.' },
    { glyph: 'crate', text: 'Captives talk', tone: 'good', label: 'Captives give up more, and sooner.' },
    { glyph: 'skull', text: 'Captives never stay', tone: 'bad', label: 'Captives asked to join say no.' },
    { glyph: 'war', text: 'The Vultures cool', tone: 'bad', label: 'The Vultures think worse of the Depot, day by day.' },
    { glyph: 'home', text: 'Fewer dare the gate', tone: 'bad', label: 'Fewer strangers dare the gate.' },
  ],
};

/** What being known for it does, end by end. */
export function characterChips(state: GameState): { leaning: Leaning; name: string; chips: Chip[] }[] {
  return leanings(state).map((l) => ({ leaning: l, name: LEANING_NAMES[l], chips: DOES[l] }));
}

/** What the yard shows of it at the gate. */
export function characterAtGate(state: GameState): YardModel['character'] | undefined {
  const ls = leanings(state);
  const gate = ls.find((l): l is 'welcoming' | 'wary' => l === 'welcoming' || l === 'wary');
  const banner = ls.find((l): l is 'merciful' | 'ruthless' => l === 'merciful' || l === 'ruthless');
  return gate || banner ? { ...(gate ? { gate } : {}), ...(banner ? { banner } : {}) } : undefined;
}
