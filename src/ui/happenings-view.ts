/**
 * What comes and goes in the Reach, on screen (§9.16, 3.24.0): a mark on the map and a tag in the Reach's list
 * for each, a card in the planner with what it means (and, at a traders' camp, the goods to pick from), and a dot
 * on a place for something new there.
 */
import {
  canAffordOffer,
  dayStart,
  getGear,
  happeningFor,
  happeningsAt,
  RESOURCE_IDS,
  type CampOffer,
  type GameState,
  type Happening,
  type HappeningKind,
  type Quality,
  type RunPlan,
} from '../engine/index.ts';
import { whenText } from './dilemma-view.ts';
import { supplyChips, type Chip, type GlyphName } from './glyphs.ts';

export const HAPPENING_LOOK: Record<HappeningKind, { name: string; glyph: GlyphName; tag: string }> = {
  convoy: { name: 'A burned convoy', glyph: 'truck', tag: 'Convoy' },
  herd: { name: 'A herd passing', glyph: 'deer', tag: 'Herd' },
  camp: { name: 'Traders’ camp', glyph: 'stall', tag: 'Traders' },
  nest: { name: 'A nest of hollows', glyph: 'nest', tag: 'Nest' },
};

function today(state: GameState): number {
  return state.depot.lastDay;
}

/** What's at a place now. */
export function happeningsHere(state: GameState, placeId: string): Happening[] {
  return happeningsAt(state, placeId, today(state));
}

export interface OfferView {
  index: number;
  item: string;
  quality: Quality;
  name: string;
  price: Chip[];
  sold: boolean;
  short: boolean;
  picked: boolean;
}

export interface HappeningCardView {
  id: string;
  /** What's there; the warband (§9.17) shows on the same card. */
  kind: HappeningKind | 'warband';
  name: string;
  glyph: GlyphName;
  /** "Gone tomorrow, at 3:40 PM." / "Spreads in 2 days, at 9:00 AM." */
  when: string;
  chips: Chip[];
  /** Whether this crew, planned as it is, goes for it. */
  going?: boolean;
  offers?: OfferView[];
}

function chipsFor(state: GameState, h: Happening, plan: RunPlan | undefined, going: boolean): Chip[] {
  const out: Chip[] = [];
  if (h.kind === 'convoy') {
    out.push({ glyph: 'crate', text: 'Strip it', tone: 'good', label: 'The first crew there takes what’s left of its loads: gas, scrap, ammo and meds, and maybe gear.' });
    out.push({ glyph: 'cargo', text: 'More than a crew can carry', label: 'A vehicle carries more of it home.' });
    out.push({ glyph: 'war', text: 'Others want it', tone: 'bad', label: 'Scavengers may have got there first.' });
    if (h.taken) out.push({ glyph: 'arrow', text: 'A crew is on its way', label: 'A crew of the Depot’s has gone for it.' });
  }
  if (h.kind === 'herd') {
    out.push({ glyph: 'rations', text: 'Rations for a hunt', tone: 'good', label: 'A hunting crew brings back rations by the sackful.' });
    out.push({ glyph: 'paw', text: 'Predators follow it', tone: 'bad', label: 'Something else hunts the herd too.' });
    if (h.taken) out.push({ glyph: 'arrow', text: 'A crew is on its way', label: 'A crew of the Depot’s has gone after it.' });
    else if (plan && plan.locationId === h.at && plan.job !== 'hunt') out.push({ glyph: 'swords', text: 'Only a hunt', label: 'Only a crew sent to hunt goes after the herd.' });
  }
  if (h.kind === 'camp') {
    out.push({ glyph: 'star', text: 'Prime goods', tone: 'good', label: 'Things nobody sees at the Drive-In, prime and hardly used.' });
    out.push({ glyph: 'crate', text: 'The price goes in the packs', label: 'Whatever’s lost on the way is lost from the price.' });
  }
  if (h.kind === 'nest') {
    out.push({ glyph: 'skull', text: 'More dangerous', tone: 'bad', label: 'Every run here is more dangerous, with hollows in half the fights.' });
    out.push({ glyph: 'arrow', text: 'It spreads', tone: 'bad', label: 'Left alone, it spreads to a place next to it.' });
    out.push({ glyph: 'swords', text: 'A hunt burns it out', tone: 'good', label: 'A hunting crew goes into the nest at the deepest point and burns it out, if it wins.' });
  }
  if (going) out.unshift({ glyph: 'arrow', text: 'This crew goes for it', tone: 'good', label: 'This crew, sent like this, goes for it.' });
  return out;
}

function offerView(state: GameState, offer: CampOffer, index: number, plan: RunPlan | undefined): OfferView {
  const price = Object.fromEntries(RESOURCE_IDS.filter((r) => (offer.price[r] ?? 0) > 0).map((r) => [r, offer.price[r]!]));
  return {
    index,
    item: offer.item,
    quality: offer.quality,
    name: getGear(offer.item).name,
    price: supplyChips(price, { have: state.resources }),
    sold: offer.sold !== undefined,
    short: !canAffordOffer(state, offer),
    picked: plan?.buy === index,
  };
}

/** The cards for a place, for the planner (with the plan) or the place's panel. */
export function happeningCards(state: GameState, placeId: string, now: number, plan?: RunPlan): HappeningCardView[] {
  const goes = plan ? happeningFor(state, plan, today(state)) : undefined;
  return happeningsHere(state, placeId).map((h) => {
    const look = HAPPENING_LOOK[h.kind];
    const when =
      h.kind === 'nest'
        ? h.spreads !== undefined
          ? `It spreads ${whenText(dayStart(state, h.spreads), now)}, unless it’s burnt out.`
          : ''
        : h.until !== undefined
          ? `Gone ${whenText(dayStart(state, h.until), now)}.`
          : '';
    const going = goes?.id === h.id || (h.kind === 'nest' && plan?.job === 'hunt' && plan.locationId === h.at);
    return {
      id: h.id,
      kind: h.kind,
      name: look.name,
      glyph: look.glyph,
      when,
      chips: chipsFor(state, h, plan, going === true),
      ...(going ? { going: true } : {}),
      ...(h.kind === 'camp' ? { offers: (h.offers ?? []).map((o, i) => offerView(state, o, i, plan)) } : {}),
    };
  });
}

/** The Reach's tags for a place: one a thing there. */
export function happeningTags(state: GameState, placeId: string): { kind: HappeningKind; text: string }[] {
  return happeningsHere(state, placeId).map((h) => ({ kind: h.kind, text: HAPPENING_LOOK[h.kind].tag }));
}

/** A plan with something at a camp picked, or unpicked. */
export function withBuy(plan: RunPlan, index: number | undefined): RunPlan {
  const { buy: _old, ...rest } = plan;
  return index === undefined || plan.buy === index ? rest : { ...rest, buy: index };
}
