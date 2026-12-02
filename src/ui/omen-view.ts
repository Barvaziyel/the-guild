/**
 * The storyteller's signs on screen (§9.13, 3.18.0): no meter, only what anyone at the Depot could see. Smoke from a
 * camp before raiders, the Vultures' black smoke and feathers before them: over the yard and near the Depot on the map.
 * A fever going round shows only in the news.
 */
import type { GameState } from '../engine/index.ts';

export type Omen = 'smoke' | 'vultures';

export function omenOf(state: GameState): Omen | undefined {
  const kind = state.storyteller?.kind;
  // A warband's fires (§9.17) smoke on the horizon too; on the map it shows where it is instead.
  return kind === 'raiders' || kind === 'warband' ? 'smoke' : kind === 'vultures' ? 'vultures' : undefined;
}

/** Where its smoke rises on the map: off to one side of the Depot, a camp out past it. */
export function mapSmokeAt(depot: { x: number; y: number }, omen: Omen): { x: number; y: number } {
  return omen === 'vultures' ? { x: depot.x + 11, y: depot.y - 7 } : { x: depot.x - 12, y: depot.y - 6 };
}
