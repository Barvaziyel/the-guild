/**
 * Screens are addressed by the URL hash (#/roster, #/s/s3/bonds), so the
 * browser's and Android's back button move between them.
 */

export const SHEET_TABS = ['stats', 'bonds', 'story'] as const;
export type SheetTab = (typeof SHEET_TABS)[number];

/** A place's tabs on the Reach. 'about' is the default and has no part in the hash. */
export const PLACE_TABS = ['about', 'outpost'] as const;
export type PlaceTab = (typeof PLACE_TABS)[number];

/** The Haven tab's parts (§9.11). 'leads' is the default and has no part in the hash. */
export const HAVEN_TABS = ['leads', 'found', 'heard'] as const;
export type HavenTab = (typeof HAVEN_TABS)[number];

/**
 * The Depot's tabs. 'yard' is the default (Aviel, 2.2.0) and has no part in the hash. Since 3.34.0 each is small
 * (Aviel, 2026-12-03: "the yard should only be the yard ... everything needs its own tab ... each tab minimal"): the
 * Yard is the drawing and the season; Now is what's waiting, a row each (Today's, whose old hash opens it); the animals
 * and the corners have tabs of their own while there's something there.
 */
export const DEPOT_TABS = ['yard', 'now', 'buildings', 'projects', 'animals', 'corners', 'news'] as const;
export type DepotTab = (typeof DEPOT_TABS)[number];

/** The Settings tabs (3.34.0; "Settings page can get tabs too"). The first has no part in the hash. */
export const SETTINGS_TABS = ['game', 'save', 'about'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Route =
  /** The Depot: what needs you today, the buildings, or the news. */
  | { screen: 'depot'; tab?: Exclude<DepotTab, 'yard'> }
  /** A Depot building: its workers and what it does. */
  | { screen: 'building'; id: string }
  /** Who is at the gate. */
  | { screen: 'recruits' }
  /** The stash, and what everyone carries. */
  | { screen: 'gear' }
  /** The guild's vehicles: condition, repairs, and building more. */
  | { screen: 'vehicles' }
  | { screen: 'roster' }
  | { screen: 'survivor'; id: string; tab: SheetTab }
  | { screen: 'memorial' }
  | { screen: 'settings'; tab?: Exclude<SettingsTab, 'game'> }
  /** The Reach map, optionally with a location picked, and its outpost tab. */
  | { screen: 'reach'; id?: string; tab?: Exclude<PlaceTab, 'about'> }
  | { screen: 'plan'; locationId: string; step?: 'orders' }
  /** The Vultures (§7.11). */
  | { screen: 'vultures' }
  /** Haven (§9.11): what the guild has found and heard. A tab once the broadcast is heard. */
  | { screen: 'haven'; tab?: Exclude<HavenTab, 'leads'> }
  | { screen: 'raid' }
  | { screen: 'runs' }
  /** A crew that is out, or the report once they're back (same id). */
  | { screen: 'run'; id: string }
  /** A fight on a led run, under the player's command (§7.13). */
  | { screen: 'fight'; id: string };

/** The screens in the tab bar. */
export type TabScreen = 'depot' | 'roster' | 'gear' | 'reach' | 'runs' | 'haven' | 'settings';

export const DEFAULT_ROUTE: Route = { screen: 'depot' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [head, a, b] = parts;
  switch (head) {
    case 'depot': {
      const tab = a === 'today' ? 'now' : DEPOT_TABS.find((t) => t === a);
      return tab && tab !== 'yard' ? { screen: 'depot', tab } : DEFAULT_ROUTE;
    }
    case 'roster':
      return { screen: 'roster' };
    case 'recruits':
      return { screen: 'recruits' };
    case 'gear':
      return { screen: 'gear' };
    case 'vehicles':
      return { screen: 'vehicles' };
    case 'b':
      return a ? { screen: 'building', id: a } : DEFAULT_ROUTE;
    case 'memorial':
      return { screen: 'memorial' };
    case 'settings': {
      const tab = SETTINGS_TABS.find((t) => t === a);
      return tab && tab !== 'game' ? { screen: 'settings', tab } : { screen: 'settings' };
    }
    case 'runs':
      return { screen: 'runs' };
    case 'reach': {
      if (!a) return { screen: 'reach' };
      const tab = PLACE_TABS.find((t) => t === b);
      return tab && tab !== 'about' ? { screen: 'reach', id: a, tab } : { screen: 'reach', id: a };
    }
    case 'plan':
      return a ? { screen: 'plan', locationId: a, ...(b === 'orders' ? { step: 'orders' as const } : {}) } : { screen: 'reach' };
    case 'vultures':
      return { screen: 'vultures' };
    case 'haven': {
      const tab = HAVEN_TABS.find((t) => t === a);
      return tab && tab !== 'leads' ? { screen: 'haven', tab } : { screen: 'haven' };
    }
    case 'raid':
      return { screen: 'raid' };
    case 'run':
      return a ? { screen: 'run', id: a } : { screen: 'runs' };
    case 'fight':
      return a ? { screen: 'fight', id: a } : { screen: 'runs' };
    case 's': {
      if (!a) return DEFAULT_ROUTE;
      const tab = SHEET_TABS.find((t) => t === b) ?? 'stats';
      return { screen: 'survivor', id: a, tab };
    }
    default:
      return DEFAULT_ROUTE;
  }
}

export function routeHash(route: Route): string {
  const enc = encodeURIComponent;
  switch (route.screen) {
    case 'depot':
      return route.tab ? `#/depot/${route.tab}` : '#/depot';
    case 'recruits':
    case 'gear':
    case 'vehicles':
    case 'roster':
    case 'memorial':
    case 'runs':
    case 'vultures':
    case 'raid':
      return `#/${route.screen}`;
    case 'haven':
      return route.tab ? `#/haven/${route.tab}` : '#/haven';
    case 'settings':
      return route.tab ? `#/settings/${route.tab}` : '#/settings';
    case 'building':
      return `#/b/${enc(route.id)}`;
    case 'reach':
      return route.id ? `#/reach/${enc(route.id)}${route.tab ? `/${route.tab}` : ''}` : '#/reach';
    case 'plan':
      return `#/plan/${enc(route.locationId)}${route.step === 'orders' ? '/orders' : ''}`;
    case 'run':
      return `#/run/${enc(route.id)}`;
    case 'fight':
      return `#/fight/${enc(route.id)}`;
    case 'survivor':
      return `#/s/${enc(route.id)}${route.tab === 'stats' ? '' : `/${route.tab}`}`;
  }
}

/** Which tab bar entry is lit for a route. */
export function tabFor(route: Route): TabScreen {
  switch (route.screen) {
    case 'depot':
    case 'building':
    case 'recruits':
    case 'raid':
      return 'depot';
    // Gear is a tab of its own (3.5.0: a player didn't notice his people had nothing on).
    case 'gear':
    case 'vehicles':
      return 'gear';
    case 'roster':
    case 'survivor':
    case 'memorial':
      return 'roster';
    case 'reach':
    case 'plan':
    case 'vultures':
      return 'reach';
    case 'runs':
    case 'run':
    case 'fight':
      return 'runs';
    case 'haven':
      return 'haven';
    case 'settings':
      return 'settings';
  }
}
