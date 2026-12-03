/**
 * A bug report (3.34.0; Aviel, 2026-12-03: "I'd like a way to get the game data out in a bug report so that I can give
 * it to you for context on bugs"): one JSON file with what the player says went wrong, the game's version, the phone,
 * the settings on it, a short look at the Depot, and the whole save, so it can be loaded and played on from that moment.
 */
import { SAVE_VERSION, dayAt, serialize, type GameState } from '../engine/index.ts';
import type { Prefs } from './prefs.ts';

/** How many of the Depot's latest log lines go at the top, to read before opening the save. */
export const REPORT_LOG_LINES = 40;

export interface BugReportInput {
  state: GameState;
  prefs: Prefs;
  now: number;
  /** What the player says happened; may be empty. */
  note: string;
  version: string;
  /** The phone, as the browser tells it. */
  device: { userAgent: string; width: number; height: number; native: boolean };
}

export interface BugReport {
  kind: 'the-depot-bug-report';
  note: string;
  version: string;
  saveVersion: number;
  at: string;
  day: number;
  device: BugReportInput['device'];
  prefs: Prefs;
  /** The Depot at a glance: supplies, who's where, crews out, the latest log. */
  glance: {
    name: string;
    resources: GameState['resources'];
    people: number;
    atOutposts: number;
    children: number;
    out: { id: string; location: string; crew: number }[];
    log: string[];
  };
  /** The save itself, as Export save gives it: Import save loads it. */
  save: string;
}

export function bugReport({ state, prefs, now, note, version, device }: BugReportInput): BugReport {
  return {
    kind: 'the-depot-bug-report',
    note: note.trim(),
    version,
    saveVersion: SAVE_VERSION,
    at: new Date(now).toISOString(),
    day: dayAt(state, now),
    device,
    prefs,
    glance: {
      name: state.guildName,
      resources: { ...state.resources },
      people: state.survivors.length,
      atOutposts: state.survivors.filter((s) => s.outpost !== undefined).length,
      children: state.children.length,
      out: state.runs.map((r) => ({ id: r.id, location: r.plan.locationId, crew: r.plan.crew.length })),
      log: state.log.slice(-REPORT_LOG_LINES).map((l) => `Day ${l.day}: ${l.text}`),
    },
    save: serialize(state),
  };
}

/** The file it's saved as, e.g. "the-depot-bug-day-12.json". */
export function bugReportFileName(day: number): string {
  return `the-depot-bug-day-${day}.json`;
}
