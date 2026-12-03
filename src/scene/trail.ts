/**
 * A crew out on a run, watched as it happens (§7.17, 3.20.0): side-on across the place's backdrop, the ground going
 * by under their feet, with the little things people do on the way (one stops to look back, they crouch for a rest,
 * the one in front points the way), and a stamp dropping in for each thing that happens to them. A fight plays on the
 * battle stage instead. Drawn on the stage's 400 x 250, with its people (`fighters.ts`) and backdrops.
 *
 * What moves is CSS keyframes timed by the clock it's drawn at, like the yard's, so a drawing made again a moment
 * later picks up where the last one was.
 */
import { BEAT_KINDS, beatIconSvg } from './pictures.ts';
import { HORIZON, STAGE_H, STAGE_W, backdropSvg } from './backdrops.ts';
import { INK, ellipse, hash, line, rect } from './draw.ts';
import { crewBody, personSvg, type PersonPose } from './fighters.ts';
import type { FigureLook } from './model.ts';
import { vehicle } from './vehicles.ts';

/** What the crew is doing: walking on, one of the little things, or stopped (on the radio, at a moment). */
export type TrailDoing = 'walk' | 'look' | 'point' | 'rest' | 'still';

export interface TrailModel {
  /** The backdrop's place. */
  place: string;
  /** Those on foot, the one in front first. */
  crew: { key: string; look: FigureLook; weapon?: string }[];
  /** Vehicles they're riding in, with who's in each. */
  rides?: { defId: string; id: string; riders: FigureLook[] }[];
  doing: TrailDoing;
  /** Who does the little thing: the one who looks back. */
  who?: number;
  /** Something just happened: its stamp drops in over them. `at`: when, epoch ms; `ms`: how long it stays. */
  stamp?: { kind: string; title: string; at: number; ms: number };
  /**
   * Easing into a stop or out of one (3.28.2; Aviel: "they stop all of a sudden ... very abrupt"): still walking,
   * and the screen brings everything that moves down to a halt, or up from one (`components/RunWatch.tsx`).
   */
  pace?: 'slowing' | 'starting';
}

/** How fast the ground goes by, walking, in stage units a second; a crew riding goes faster. */
export const TRAIL_PACE = 26;
/** The place behind them goes by slower than the ground at their feet, as far things do (3.28.2). */
export const FAR_PACE = 0.3;
/** How far the place goes by in one loop: the place and its mirror, overlapping by a unit (styles.css's tr-far-slide). */
export const FAR_LOOP = STAGE_W * 2 - 2;
const RIDE_PACE = 70;
/** Where they walk: the feet of the one in front, and the gap between them. */
const FEET = 214;
const LEAD_X = 236;
const GAP = 44;
const SCALE = 1.12;

const n = (v: number): string => `${+v.toFixed(2)}`;

/** The ground near them, stones, tufts and ruts, drawn twice over so it can slide by without a seam. */
function groundBits(place: string): string {
  let out = '';
  for (let k = 0; k < 26; k++) {
    const h = hash(`trail-${place}-${k}`);
    const x = h % STAGE_W;
    const y = HORIZON + 22 + ((h >>> 8) % (STAGE_H - HORIZON - 26));
    const kind = (h >>> 16) % 3;
    const near = (y - HORIZON) / (STAGE_H - HORIZON);
    let bit: string;
    if (kind === 0) bit = ellipse(x, y, 2.5 + near * 4, 1.4 + near * 2, '#7c6d58', `stroke="${INK}" stroke-width="0.6" opacity="0.8"`);
    else if (kind === 1) bit = line(x, y, x - 2, y - 4 - near * 3, 0.9, '#6f7c4c') + line(x + 2, y, x + 3, y - 3 - near * 3, 0.9, '#6f7c4c');
    else bit = line(x - 6 - near * 6, y, x + 6 + near * 6, y, 0.8, '#00000033');
    out += bit;
  }
  return out;
}

/** The crew and what they ride in, as a group sliding nowhere: the ground goes by under them instead. */
function walkers(model: TrailModel): string {
  let out = '';
  const pose = (i: number): PersonPose => {
    switch (model.doing) {
      case 'walk':
        return 'walk';
      case 'rest':
        return 'kneel';
      case 'point':
        return i === 0 ? 'point' : 'stand';
      default:
        return 'stand';
    }
  };
  // From the back of the line to the front, so the one in front is drawn last.
  const rides = model.rides ?? [];
  const startX = LEAD_X - rides.length * 110;
  for (let i = model.crew.length - 1; i >= 0; i--) {
    const c = model.crew[i]!;
    const x = startX - i * GAP;
    const back = model.doing === 'look' && model.who === i;
    // Whoever looks back wonders what's there: a mark over their head while they do (3.28.2).
    if (back) out += wonder(x, FEET);
    // Out of step with each other: each has a stride of their own.
    const step = `style="animation-delay:-${((hash(`step:${c.key}`) % 700) / 1000).toFixed(2)}s"`;
    const body = personSvg(crewBody(c.look, c.weapon), pose(i)).replace(/class="tr-leg /g, `${step} class="tr-leg `).replace(/class="tr-bob"/g, `${step} class="tr-bob"`);
    out += `<g transform="translate(${n(x)} ${FEET}) scale(${back ? -SCALE : SCALE} ${SCALE})" class="tr-person">${body}</g>`;
  }
  // A vehicle out in front, with whoever rides in it, at twice the yard's size.
  rides.forEach((r, k) => {
    const x = LEAD_X - k * 110 + 40;
    out += `<g transform="translate(${n(x)} ${FEET + 4}) scale(2)" class="tr-ride">${vehicle(r.defId, r.id, 0, 0, false, r.riders)}</g>`;
  });
  return out;
}

/** A thought over someone's head: a little cloud with a question in it, popping up. */
function wonder(x: number, feet: number): string {
  const y = feet - 92;
  return (
    `<g class="tr-wonder" transform="translate(${n(x)} ${n(y)})">` +
    `<circle cx="10" cy="20" r="2" fill="#f3ecdc" stroke="${INK}" stroke-width="1"/>` +
    `<rect x="4" y="-8" width="22" height="20" rx="9" fill="#f3ecdc" stroke="${INK}" stroke-width="1.4"/>` +
    `<text x="15" y="7" text-anchor="middle" font-size="15" font-weight="700" fill="${INK}">?</text>` +
    '</g>'
  );
}

/** A stamp for what just happened, dropped in over them, with its name on a slip of paper. */
function stamp(s: NonNullable<TrailModel['stamp']>, clock: number): string {
  const kind = (BEAT_KINDS as readonly string[]).includes(s.kind) ? s.kind : 'travel';
  const icon = beatIconSvg(kind as (typeof BEAT_KINDS)[number]).replace('<svg ', '<svg x="164" y="22" width="72" height="72" ');
  const since = Math.max(0, (clock - s.at) / 1000);
  const w = Math.max(90, s.title.length * 7.4 + 24);
  const label =
    rect(200 - w / 2, 98, w, 22, '#eadfc8', `stroke="${INK}" stroke-width="1.2"`) +
    `<text x="200" y="114" text-anchor="middle" font-size="13" class="tr-stamp-title">${escapeXml(s.title)}</text>`;
  return `<g class="tr-stamp" style="animation-duration:${(s.ms / 1000).toFixed(2)}s;animation-delay:-${since.toFixed(2)}s">${icon}${label}</g>`;
}

const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The crew out there, watched (§7.17). `ground`: the clock the ground and the place go by on, behind `clock` by however
 * long they've stood still (3.28.2); a stamp keeps to `clock`.
 */
export function trailSvg(model: TrailModel, clock = 0, ground = clock): string {
  const moving = model.doing === 'walk';
  const pace = (model.rides?.length ?? 0) > 0 && model.crew.length === 0 ? RIDE_PACE : TRAIL_PACE;
  const period = STAGE_W / pace;
  const slide = `style="animation-duration:${n(period)}s;animation-delay:-${n((ground / 1000) % period)}s"`;
  // The place itself drifts by behind them (Aviel, 2026-12-03: "the background doesn't move at all"): the backdrop
  // and its mirror side by side, so the two meet without a seam, going by slower than the ground.
  const farPeriod = FAR_LOOP / (pace * FAR_PACE);
  const drift = `style="animation-duration:${n(farPeriod)}s;animation-delay:-${n((ground / 1000) % farPeriod)}s"`;
  const back = backdropSvg(model.place);
  const bits = groundBits(model.place);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE_W} ${STAGE_H}" class="trail${moving ? '' : ' is-still'}" role="img" aria-label="The crew out there">` +
    // The place, its mirror and the place again, each overlapping the last by a unit so no seam shows: the window
    // of the stage always lands on drawing, and a whole loop (FAR_LOOP) ends where it began (3.28.2: one copy and its
    // mirror ran out, and the screen went dark behind them).
    `<g class="tr-far" ${drift}>${back}<g transform="translate(${FAR_LOOP + 1} 0) scale(-1 1)">${back}</g><g transform="translate(${FAR_LOOP} 0)">${back}</g></g>` +
    // A path worn into the ground where they walk.
    rect(0, FEET - 10, STAGE_W, 18, '#00000014', 'stroke="none"') +
    `<g class="tr-ground" ${slide}>${bits}<g transform="translate(${STAGE_W} 0)">${bits}</g></g>` +
    walkers(model) +
    (model.stamp ? stamp(model.stamp, clock) : '') +
    '</svg>'
  );
}
