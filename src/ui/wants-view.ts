/**
 * What people want (§4.8, 3.19.0), on screen: a card on the top of the Depot's yard with each open want, whose it is, until
 * when, and where to see to it (the planner for a place, their sheet for a post or a day off, the Gear tab for a
 * trinket, the Reach for a nemesis). There's no saying no (Aviel: "do it or let it lapse"). Each also has a red dot
 * on its row and the yard, and is said in the yard.
 */
import { GEAR, WANT_DONE_RELIEF, dayStart, getLocation, wantValues, type GameState, type Want } from '../engine/index.ts';
import type { Chip } from './glyphs.ts';
import { byText } from './dilemma-view.ts';
import type { Route } from './route.ts';

export interface WantRow {
  id: string;
  who: string;
  name: string;
  /** What they want, said plainly, to follow their name: "wants to see the Drowned Mall." */
  text: string;
  /** Until when: "until tomorrow, 21:00". */
  until: string;
  /** Where to see to it, if there's somewhere. */
  go?: { label: string; to: Route };
}

/** What they want, as "wants ..." (or "doesn't want ..."), to follow their name. */
function what(state: GameState, w: Want): string {
  const v = wantValues(state, w);
  switch (w.kind) {
    case 'place': {
      const dead = w.why === 'lost' ? state.memorial.find((d) => d.id === w.dead) : undefined;
      return dead ? `wants to go back to ${v.place}, where ${dead.firstName} died.` : `wants to see ${v.place}.`;
    }
    case 'trinket':
      return `wants ${v.athing} to keep.`;
    case 'nemesis':
      return `wants ${v.nemesis} dead.`;
    case 'rest':
      return 'wants a day off at home, with no post.';
    case 'post':
      return `wants to work the ${v.building}.`;
    case 'apart':
      return `doesn’t want to go out with ${v.b} again.`;
  }
}

function where(state: GameState, w: Want): WantRow['go'] {
  switch (w.kind) {
    case 'place':
      return { label: `Plan a run to ${getLocation(w.target).name.replace(/^The /, 'the ')}`, to: { screen: 'plan', locationId: w.target } };
    case 'trinket':
      return GEAR.some((g) => g.id === w.target) ? { label: 'Look in the stash', to: { screen: 'gear' } } : undefined;
    case 'nemesis': {
      const n = state.nemeses.find((x) => x.id === w.target);
      return n ? { label: `Where it was met`, to: { screen: 'reach', id: n.locationId } } : undefined;
    }
    case 'rest':
    case 'post':
      return { label: 'Open their sheet', to: { screen: 'survivor', id: w.who, tab: 'stats' } };
    default:
      return undefined;
  }
}

/** The wants open now, soonest to lapse first. */
export function wantRows(state: GameState, now: number): WantRow[] {
  return [...(state.wants ?? [])]
    .sort((a, b) => a.until - b.until)
    .flatMap((w) => {
      const s = state.survivors.find((x) => x.id === w.who);
      if (!s) return [];
      const go = where(state, w);
      return [{ id: w.id, who: s.id, name: s.firstName, text: what(state, w), until: `until ${byText(dayStart(state, w.until + 1), now)}`, ...(go ? { go } : {}) }];
    });
}

/** Someone's want, for their sheet (3.34.2, a card of its own: Aviel, "you don't notice it"). */
export interface SheetWant {
  /** "Wants to see the Drowned Mall." */
  text: string;
  /** "Until Saturday, 9:40 PM." */
  until: string;
  /** Seen to, or let lapse: as tags. */
  chips: Chip[];
  go?: WantRow['go'];
}

export function wantFor(state: GameState, id: string, now: number): SheetWant | undefined {
  const row = wantRows(state, now).find((r) => r.who === id);
  if (!row) return undefined;
  return {
    text: row.text.replace(/^\w/, (c) => c.toUpperCase()),
    until: `${row.until.replace(/^\w/, (c) => c.toUpperCase())}.`,
    chips: [
      { glyph: 'stress', text: `−${WANT_DONE_RELIEF}`, tone: 'good', label: `${WANT_DONE_RELIEF} stress off when it's seen to` },
      { glyph: 'stress', text: 'Resentful', tone: 'bad', label: 'Resentful if it lapses' },
    ],
    // Their own sheet is where they are: no button back to it.
    ...(row.go && row.go.to.screen !== 'survivor' ? { go: row.go } : {}),
  };
}
