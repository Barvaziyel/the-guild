/**
 * Two things to set up before a new Depot starts (3.28.1; Aviel, 2026-12-03: "let's tell people to allow the
 * notifications and to turn on cloud saves right at the beginning"): notices when a crew is home or needs the
 * player, and a copy of the save online. Shown once on the phone, after the opening and before the tour.
 */
import type { GlyphName } from './glyphs.ts';

export type StartRowId = 'notices' | 'cloud';

export interface StartRow {
  id: StartRowId;
  glyph: GlyphName;
  title: string;
  line: string;
  /** The button before it's done. */
  act: string;
}

/** The rows to show: only what this phone can do and hasn't done yet. */
export function startRows(opts: { notices: boolean; noticesOn: boolean; cloud: boolean; cloudOn: boolean }): StartRow[] {
  const rows: StartRow[] = [];
  if (opts.notices && !opts.noticesOn) rows.push({ id: 'notices', glyph: 'bell', title: 'Notices', line: 'When a crew is home, or needs you.', act: 'Allow' });
  if (opts.cloud && !opts.cloudOn) rows.push({ id: 'cloud', glyph: 'cloud', title: 'Cloud save', line: 'Your Depot, even if this phone goes.', act: 'Turn on' });
  return rows;
}
