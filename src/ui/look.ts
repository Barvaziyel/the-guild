/**
 * How the game looks on this phone (3.28.0, DESIGN §14.5): the text size, and lighter graphics for an old or cheap
 * phone and its battery. Kept with the device's settings (`prefs.ts`), applied to the page's root by `useLook`.
 */
import type { Choice } from './runs-view.ts';

export type TextSize = 'normal' | 'large' | 'largest';

/** How much bigger than normal each size is: the root's font size, so everything set in rem grows with it. */
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.125, largest: 1.25 };

/** The root's font size for a text size, as a percentage of the phone's own. */
export function rootFontSize(size: TextSize): string {
  return `${TEXT_SCALE[size] * 100}%`;
}

export function textSizeChoices(): Choice<TextSize>[] {
  const names: Record<TextSize, string> = { normal: 'Normal', large: 'Larger', largest: 'Largest' };
  return (Object.keys(TEXT_SCALE) as TextSize[]).map((id) => ({ id, name: names[id], description: `${Math.round(TEXT_SCALE[id] * 100)}%` }));
}

/**
 * The classes on the page's root. `is-lighter` stills what loops forever (the yard's people at work and on errands,
 * its weather and smoke, the map's and the season card's falling snow or leaves) and hides the weather; one-off
 * moves (a card dropping in, a stamp) still play. On a slowed phone it takes the yard from about half the main
 * thread to almost none.
 */
export function lookClasses(look: { lighter: boolean }): string[] {
  return look.lighter ? ['is-lighter'] : [];
}

/**
 * Whether a phone that hasn't chosen should start with lighter graphics: one with 2 GB of memory or less (Android's
 * WebView says so through `navigator.deviceMemory`; elsewhere it's unknown, and the answer is no).
 */
export function startLighter(storedPrefs: string | null, deviceMemory: number | undefined): boolean {
  if (deviceMemory === undefined || deviceMemory > 2) return false;
  try {
    return storedPrefs === null || !('lighter' in (JSON.parse(storedPrefs) as object));
  } catch {
    return true;
  }
}
