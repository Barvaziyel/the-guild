/**
 * What the yard drawing shows, as plain data. `src/ui/yard-view.ts` builds it
 * from the game; this module only draws it. Positions are the drawing's
 * business: the model says where someone is (at a post, by the fire, on a cot,
 * at the gate), and `layout.ts` turns that into a spot.
 */
import type { AnimalKind, BuildingId, ProjectId } from '../engine/types.ts';

/** How a small figure is drawn: colors from the survivor's portrait. */
export interface FigureLook {
  skin: string;
  skinShade: string;
  hair: string;
  hairDark: string;
  /** Long hair falls past the shoulders. */
  longHair: boolean;
  bald: boolean;
  cloth: string;
  accent: string;
  /** A vest or suit over the clothes, by armor id. */
  armor?: string;
  /** On the head: the portrait's own look, or what they wear in the head slot (3.31.0). */
  hat?: 'beanie' | 'bandana' | 'goggles' | 'cowboy' | 'straw' | 'hardhat' | 'headlamp' | 'gasmask' | 'moto' | 'skullhelm' | 'firehelm';
  /** Bandaged: wounded or badly wounded. */
  hurt: boolean;
  /** How tall they're drawn: 1 for grown-ups, less for children. */
  size?: number;
}

export type Place =
  /** Working a post at a building: slot 0, 1 or 2. */
  | { kind: 'post'; building: BuildingId; slot: number }
  /** On a project's crew, at work on it: slot 0, 1 or 2. */
  | { kind: 'project'; project: ProjectId; slot: number }
  /** Hanging out, around the fire first. Partners get neighbouring slots. */
  | { kind: 'idle'; slot: number }
  /** Resting until healed, on a cot by the Infirmary (or by the Bunks without one). */
  | { kind: 'resting'; slot: number; infirmary: boolean }
  /** Waiting outside the gate to join. */
  | { kind: 'gate'; slot: number }
  /** One of the Depot's children, playing in front of the fire; babies sit. */
  | { kind: 'child'; slot: number; baby: boolean }
  /**
   * Gathered at the foot of the Radio Tower, the night of the broadcast (3.17.0); `walkIn`: walking in once from
   * that point, setting off `after` so many seconds.
   */
  | { kind: 'radio'; slot: number; walkIn?: { x: number; y: number; after: number } };

export interface YardPerson {
  id: string;
  look: FigureLook;
  place: Place;
  /** Where a tap leads: a route hash such as "#/s/s3". */
  go: string;
  /** Read out for screen readers, and shown when tapped: "Mara Quill, working the Garden". */
  label: string;
}

export interface YardVehicle {
  id: string;
  defId: string;
  broken: boolean;
  label: string;
}

/** One of the guild's animals (§9.7). The dog keeps by its keeper when they're in the yard. */
export interface YardAnimal {
  id: string;
  kind: AnimalKind;
  keeperId?: string;
  label: string;
}

/**
 * Someone, or a vehicle, setting out through the gate or coming home (3.2.0).
 * People riding in a vehicle aren't drawn walking.
 */
export interface YardTrip {
  /** The person's or the vehicle's id. */
  id: string;
  look?: FigureLook;
  /** With a vehicle, who rides in it (3.7.2; Aviel: a pair "on the motorcycle … it just sped out without the characters"). */
  vehicle?: { defId: string; id: string; slot: number; riders?: FigureLook[] };
  way: 'out' | 'in';
  /** What they carry on their back (3.7.0): a small pack for a short run, a big one for a long one; fuller on the way home. */
  pack?: 'day' | 'big';
  /** When it began, epoch ms. */
  at: number;
  /** Their place in the line through the gate. */
  order: number;
}

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface YardModel {
  /** Level of every building; 0 is an empty lot. */
  buildings: Record<BuildingId, number>;
  /** How far each project has got (§9.6). */
  projects: Record<ProjectId, { done: number; working: boolean }>;
  /** Everyone at the Depot, and the recruits at the gate. */
  people: YardPerson[];
  /** A trader's cart at the gate. */
  trader: boolean;
  /** Vehicles at home. */
  vehicles: YardVehicle[];
  /** The guild's animals. */
  animals: YardAnimal[];
  phase: DayPhase;
  /** Crews and vehicles going out through the gate or coming home just now (3.2.0). */
  trips?: YardTrip[];
  /** Buildings put up or improved since the yard was last looked at (3.7.0): they go up before your eyes, in a cloud of dust. */
  fresh?: BuildingId[];
  /**
   * The old depot before the guild (the opening scene, 3.14.0): none of the guild's buildings, not even the outlines
   * of where they'd go, only the station, the water tower and the fence. `fire`: the first fire lit in the yard.
   */
  bare?: 'empty' | 'fire';
  /**
   * Trouble on its way (the storyteller's signs, §9.13, 3.18.0): smoke from a camp on the horizon before raiders;
   * black smoke, and black feathers tied to the fence, before the Vultures.
   */
  omen?: 'smoke' | 'vultures';
  /**
   * What kind of Depot it is (§9.14, 3.22.0), at the gate: lanterns on the posts for a welcoming one, sharpened stakes
   * along the fence for a wary one, and a banner by the gate, pale with a green sprig for a merciful one, dark red
   * with crossed blades for a ruthless one.
   */
  character?: { gate?: 'welcoming' | 'wary'; banner?: 'merciful' | 'ruthless' };
  /** The season (§9.15, 3.23.0): snow, leaves, spring's green (and rain while a road's flooded), summer's haze. Missing: no weather. */
  season?: { season: 'spring' | 'summer' | 'autumn' | 'winter'; rain?: true };
  /** People saying something (§4.7, 3.19.0): a bubble over each, that goes where they go. */
  says?: YardSay[];
}

/** Someone saying something in the yard: their id, the line, from when (epoch ms) and for how many seconds. */
export interface YardSay {
  id: string;
  text: string;
  from: number;
  for: number;
}

/** The light by the hour on the player's clock. */
export function dayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 18) return 'day';
  if (hour >= 18 && hour < 20) return 'dusk';
  return 'night';
}
