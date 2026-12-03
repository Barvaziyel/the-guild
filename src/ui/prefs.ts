/**
 * Display preferences that belong to this device, not to the guild (they are
 * not part of the save).
 */
import type { Seen } from './attention-view.ts';
import type { TextSize } from './look.ts';
import type { KeyValueStore } from './persist.ts';

export interface Prefs {
  /** Hand-drawn wobble on portrait lines. Off can make long lists scroll faster. */
  wobble: boolean;
  /** Tell the player when crews come back. */
  notify: boolean;
  /** Show developer shortcuts on game screens (skip ahead to a crew's return). */
  devTools: boolean;
  /** The tour step on screen (see tour.ts), or null when the tour isn't running. */
  tour: string | null;
  /**
   * The first-time tips already shown (3.25.1, `tour.ts`'s `TIPS`). Missing on a device that played before tips:
   * the app fills it in once with `tipsSeenAtStart`.
   */
  tipsSeen?: string[];
  /** Tips at all: "No more tips" turns them off; Settings turns them back on. */
  tips: boolean;
  /** The card before a new Depot's tour, notices and cloud save, has been shown on this phone (3.28.1). */
  startAsked: boolean;
  /** Sound at all (3.1.0), and how loud each part is, 0–1. */
  sound: boolean;
  musicVolume: number;
  effectsVolume: number;
  ambienceVolume: number;
  /** A short buzz of the phone when someone in a fight is hit hard or goes down. */
  buzz: boolean;
  /** How big the text is (3.28.0, `look.ts`). */
  textSize: TextSize;
  /** Lighter graphics (3.28.0): what loops forever stands still, for an old phone and its battery. */
  lighter: boolean;
  /** What the player has looked at, so the red dots mark only what's new (3.5.0; `attention-view.ts`). */
  seen?: Seen;
}

export const PREFS_KEY = 'the-guild:prefs';
const DEFAULT_PREFS: Prefs = {
  wobble: true,
  notify: false,
  devTools: false,
  tour: null,
  tips: true,
  startAsked: false,
  sound: true,
  musicVolume: 0.6,
  effectsVolume: 0.8,
  ambienceVolume: 0.5,
  buzz: true,
  textSize: 'normal',
  lighter: false,
};

export interface PrefsStore {
  get(): Prefs;
  set(change: Partial<Prefs>): void;
  subscribe(listener: () => void): () => void;
}

export function createPrefsStore(kv: KeyValueStore): PrefsStore {
  let prefs: Prefs = { ...DEFAULT_PREFS };
  try {
    const raw = kv.getItem(PREFS_KEY);
    if (raw) prefs = { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    // Unreadable preferences fall back to the defaults.
  }
  const listeners = new Set<() => void>();
  return {
    get: () => prefs,
    set(change) {
      prefs = { ...prefs, ...change };
      try {
        kv.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // Not worth bothering the player about.
      }
      for (const l of listeners) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
