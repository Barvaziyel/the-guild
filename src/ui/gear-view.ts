/**
 * The Gear screen: what's in the guild's stash, who could take each piece,
 * and what everyone is carrying. Plain TypeScript so it can be tested in Node.
 */
import { SLOTS, buildingLevel, canChangeGear, costText, itemDef, itemName, salvageProblem, salvageValue, spareGear, spareValue, type GameState, type ItemInstance, type Slot, type Survivor } from '../engine/index.ts';
import { supplyChips, type Chip } from './glyphs.ts';
import { missingGear } from './attention-view.ts';
import { itemView, stashFor, type ItemView } from './view.ts';

export const SLOT_GROUPS: Record<Slot, string> = { weapon: 'Weapons', armor: 'Armor', head: 'Headwear', tool: 'Tools', trinket: 'Trinkets' };

export interface StashGroup {
  slot: Slot;
  title: string;
  items: ItemView[];
}

/** The stash by slot, best first. Empty slots are left out. */
export function stashGroups(state: GameState): StashGroup[] {
  return SLOTS.map((slot) => ({ slot, title: SLOT_GROUPS[slot], items: stashFor(state, slot).map(itemView) })).filter((g) => g.items.length > 0);
}

/** "The stash is empty." / "Lockpicks in the stash." / "5 pieces of gear in the stash." */
export function stashLine(state: GameState): string {
  const n = state.stash.length;
  if (n === 0) return 'The stash is empty.';
  if (n <= 2) return `${state.stash.map(itemName).join(' and ')} in the stash.`;
  return `${n} pieces of gear in the stash.`;
}

export interface Taker {
  survivor: Survivor;
  /** What they carry in that slot now: "Carrying Rusty Crowbar", "No tool". */
  current: string;
  /** Why they can't take it now, if they can't. */
  problem?: string;
}

/** Everyone who could be handed a stash item: those at the Depot first, then those who are out. */
export function gearTakers(state: GameState, uid: string): Taker[] {
  const item = state.stash.find((i) => i.uid === uid);
  if (!item) return [];
  const slot = itemDef(item).slot;
  const takers = state.survivors.map((s): Taker => {
    const held = s.equipment[slot];
    const current = held ? `Carrying ${itemName(held)}` : `No ${slot}`;
    return canChangeGear(s) ? { survivor: s, current } : { survivor: s, current, problem: 'Out on a run' };
  });
  return takers.sort((a, b) => Number(a.problem !== undefined) - Number(b.problem !== undefined) || a.survivor.firstName.localeCompare(b.survivor.firstName));
}

export interface CarriedRow {
  survivor: Survivor;
  /** Item names in slot order: weapon, armor, head, tool, trinket. */
  items: string[];
  away: boolean;
}

/** What each survivor carries, for those carrying anything. */
export function carriedRows(state: GameState): CarriedRow[] {
  return state.survivors
    .map((s) => ({
      survivor: s,
      items: SLOTS.flatMap((slot) => {
        const it = s.equipment[slot];
        return it ? [itemName(it)] : [];
      }),
      away: !canChangeGear(s),
    }))
    .filter((r) => r.items.length > 0)
    .sort((a, b) => a.survivor.firstName.localeCompare(b.survivor.firstName));
}

/** Taking one piece apart: "Take apart for 10 scrap, 2 tech", or why it can't be. */
export function salvageButton(state: GameState, uid: string): { label: string; problem?: string } {
  const item = state.stash.find((i) => i.uid === uid);
  if (!item) return { label: 'Take apart', problem: 'Only gear in the stash can be taken apart.' };
  const problem = salvageProblem(state, uid);
  return { label: `Take apart for ${costText(salvageValue(item))}`, ...(problem ? { problem } : {}) };
}

/** The spare gear panel: Rusty and Common weapons and armor nobody needs, or undefined if there are none. */
export function sparesPanel(state: GameState): { text: string; button?: string; chips?: Chip[] } | undefined {
  if (buildingLevel(state, 'workshop') === 0) {
    const plain = state.stash.filter((i) => i.quality === 'rusty' || i.quality === 'common').length;
    return plain > 0 ? { text: 'With a Workshop, spare gear can be taken apart for scrap.' } : undefined;
  }
  const spares = spareGear(state);
  if (spares.length === 0) return undefined;
  const value = costText(spareValue(state));
  const what = spares.length === 1 ? `One Rusty or Common piece of gear` : `${spares.length} Rusty and Common weapons and pieces of armor`;
  return {
    text: `${what} in the stash would come to ${value} in the Workshop.`,
    button: `Take ${spares.length === 1 ? 'it' : 'them all'} apart`,
    // 3.6.0: shown instead of the sentence: how many pieces, and what they come to.
    chips: [{ glyph: 'crate', text: `${spares.length}`, label: what }, { glyph: 'arrow', text: '' }, ...supplyChips(spareValue(state), { tone: 'good' })],
  };
}

/** One of someone's slots, for the row of little pictures on their card (3.5.0). */
export interface SlotView {
  slot: Slot;
  item?: { defId: string; quality: ItemInstance['quality']; name: string };
  /** Empty, though the stash has something for it: weapon and armor only. */
  wanting: boolean;
}

/**
 * What someone carries, slot by slot, with the empty weapon and armor slots the stash could fill
 * marked (a player didn't notice his people were going out with nothing on).
 */
export function slotViews(state: GameState, s: Survivor): SlotView[] {
  const wanting = missingGear(state, s);
  return SLOTS.map((slot) => {
    const it = s.equipment[slot];
    return it ? { slot, item: { defId: it.defId, quality: it.quality, name: itemName(it) }, wanting: false } : { slot, wanting: wanting.includes(slot) };
  });
}
