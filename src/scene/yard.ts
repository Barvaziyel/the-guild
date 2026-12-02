/**
 * The yard: the whole Depot as one SVG drawing. Everything is drawn back to
 * front by where it stands, then the light of the time of day goes over it,
 * then the lights that shine through the dark.
 */
import type { AnimalKind, BuildingId, ProjectId } from '../engine/types.ts';
import { BUILDING_BASE, BUILDING_DRAWINGS, bulbs, flame, stationHouse } from './buildings.ts';
import { C, INK, circle, hash, hit, ink, line, mix, pathEl, rect, tappable } from './draw.ts';
import { figure, headTop, trader, type Work } from './figures.ts';
import { errandFor, errandMotion, errandTrack, gatherMotion, gateTimes, roadLife, skyLife, trackKeyframes, tripMotion, type Motion, type Track } from './life.ts';
import { bubbleLines } from './battle.ts';
import { BUILDING_AREAS, CHILD_SPOTS, GATE, GATE_SPOTS, H, IDLE_SPOTS, PARKING_X, POST_SPOTS, PROJECT_SPOTS, RADIO_SPOTS, REST_SPOTS, W, Y, type Spot } from './layout.ts';
import { PROJECT_BASE, PROJECT_DRAWINGS, wallRun, wallShare, type ProjectLook } from './projects.ts';
import type { DayPhase, YardModel, YardPerson } from './model.ts';
import { vehicle } from './vehicles.ts';
import { ANIMAL_SPOTS, cat, crow, dog, goat } from './animals.ts';

const SKY: Record<DayPhase, string> = { dawn: '#e6c6a2', day: '#cdd8cd', dusk: '#dca37c', night: '#2e3b4b' };
const SHADE: Record<DayPhase, { color: string; opacity: number }> = {
  dawn: { color: '#f0a868', opacity: 0.12 },
  day: { color: '#000000', opacity: 0 },
  dusk: { color: '#b4583a', opacity: 0.2 },
  night: { color: '#0f1b2c', opacity: 0.6 },
};

const BUILDING_NAMES: Record<BuildingId, string> = {
  bunks: 'Bunks',
  garden: 'Garden',
  scrapyard: 'Scrapyard',
  firepit: 'Firepit',
  infirmary: 'Infirmary',
  workshop: 'Workshop',
  radio_tower: 'Radio Tower',
  watchtower: 'Watchtower',
  training_yard: 'Training Yard',
};

/** Where someone in the model stands. */
export function spotFor(person: YardPerson): Spot | undefined {
  const p = person.place;
  switch (p.kind) {
    case 'post':
      return POST_SPOTS[p.building][p.slot];
    case 'project':
      return PROJECT_SPOTS[p.project][p.slot];
    case 'idle':
      return IDLE_SPOTS[p.slot];
    case 'resting':
      return (p.infirmary ? REST_SPOTS.infirmary : REST_SPOTS.bunks)[p.slot];
    case 'gate':
      return GATE_SPOTS[p.slot];
    case 'child': {
      const spot = CHILD_SPOTS[p.slot];
      return spot && p.baby ? { ...spot, pose: 'sit' } : spot;
    }
    case 'radio':
      return RADIO_SPOTS[p.slot];
  }
}

type SeasonLook = NonNullable<YardModel['season']>;

/** The sky's colour in a season: greyer in winter, bluer in summer, warmer in autumn. */
function skyColor(phase: DayPhase, season: SeasonLook | undefined): string {
  const base = SKY[phase];
  if (!season || phase === 'night') return base;
  if (season.season === 'winter') return mix(base, '#dfe3e6', 0.45);
  if (season.season === 'summer') return mix(base, '#b4d2e2', 0.35);
  if (season.season === 'autumn') return mix(base, '#e6c79c', 0.25);
  return season.rain ? mix(base, '#a9b4b8', 0.4) : base;
}

function sky(phase: DayPhase, season?: SeasonLook): string {
  const color = skyColor(phase, season);
  let out = rect(0, 0, W, Y.skyline + 4, color, 'stroke="none"');
  if (phase === 'night') {
    for (let i = 0; i < 26; i++) {
      const h = hash(`star${i}`);
      out += `<circle cx="${h % W}" cy="${(h >>> 9) % 120}" r="${0.6 + ((h >>> 4) % 3) * 0.3}" fill="#efe6d2" opacity="0.8"/>`;
    }
    out += circle(70, 40, 11, '#e9e4cf', 'stroke="none"') + circle(75, 37, 10, SKY.night, 'stroke="none"');
  } else {
    const sun = phase === 'day' ? [300, 42, '#f4e3b0'] : phase === 'dawn' ? [52, 118, '#f6c27a'] : [352, 116, '#f19a5a'];
    // Summer's sun is big and white-hot; winter's low and pale; behind spring's rain, hardly there.
    const big = season?.season === 'summer' ? 18 : season?.season === 'winter' ? 11 : 14;
    const sunColor = season?.season === 'winter' ? mix(sun[2] as string, '#f4f1e6', 0.6) : (sun[2] as string);
    if (!season?.rain) {
      if (season?.season === 'summer' && phase === 'day') out += `<circle class="yard-sun-glare" cx="${sun[0]}" cy="${sun[1]}" r="30" fill="#fbf1cf" opacity="0.35"/>`;
      out += circle(sun[0] as number, sun[1] as number, big, sunColor, 'stroke="none"');
    }
    const cloud = season?.rain ? mix(color, '#7f8a8e', 0.35) : mix(color, '#ffffff', 0.35);
    for (const [cx, cy, w] of [
      [110, 34, 30],
      [250, 24, 26],
      [190, 78, 22],
    ] as const) {
      // Clouds drift, each at its own pace (3.2.0).
      out += `<g class="yard-cloud" style="animation-duration:${50 + w * 2}s;animation-delay:-${cx % 37}s"><ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${w / 4}" fill="${cloud}"/><ellipse cx="${cx + w / 3}" cy="${cy - w / 6}" rx="${w / 2}" ry="${w / 4}" fill="${cloud}"/></g>`;
    }
  }
  // What's left of the city on the horizon.
  const far = mix(color, '#45504c', 0.45);
  let d = `M 0 ${Y.skyline}`;
  let x = 0;
  let i = 0;
  while (x < W) {
    const h = hash(`city${i++}`);
    const w = 14 + (h % 26);
    const top = Y.skyline - 14 - ((h >>> 6) % 34);
    const broken = (h >>> 3) % 3 === 0;
    d += ` L ${x} ${top} L ${x + w * 0.6} ${top + (broken ? 8 : 0)} L ${x + w} ${top + (broken ? 3 : 0)}`;
    x += w;
  }
  d += ` L ${W} ${Y.skyline} Z`;
  out += `<path d="${d}" fill="${far}" stroke="none"/>`;
  // Summer's heat shimmering off the ruins, behind everything in the yard.
  if (season?.season === 'summer' && phase !== 'night') out += `<rect class="yard-haze" x="0" y="${Y.skyline - 24}" width="${W}" height="26" fill="#fbf1cf" pointer-events="none"/>`;
  return out;
}

function ground(): string {
  let out = rect(0, Y.skyline, W, Y.road - Y.skyline, C.dirt, 'stroke="none"');
  for (let i = 0; i < 9; i++) {
    const h = hash(`patch${i}`);
    out += `<ellipse cx="${h % W}" cy="${Y.skyline + 40 + ((h >>> 8) % 330)}" rx="${18 + (h % 30)}" ry="${4 + (h % 5)}" fill="${C.dirtDark}" opacity="0.5"/>`;
  }
  // A worn path from the gate up into the yard.
  out += `<path d="M ${GATE.x + 6} ${Y.fence} L ${GATE.x + GATE.w - 6} ${Y.fence} L 222 440 L 202 440 Z" fill="#c8b48e" opacity="0.6"/>`;
  out += rect(0, Y.road, W, H - Y.road, C.road, 'stroke="none"');
  out += line(0, Y.road + 34, W, Y.road + 30, 1, '#8a7b60') + line(0, Y.road + 48, W, Y.road + 52, 1, '#8a7b60');
  return out;
}

function rails(): string {
  let out = '';
  for (let x = 2; x < W; x += 12) out += rect(x, Y.rails - 3, 5, 7, C.tie, 'stroke="none"');
  out += line(0, Y.rails - 1, W, Y.rails - 1, 1.6, C.rail) + line(0, Y.rails + 3, W, Y.rails + 3, 1.6, C.rail);
  return out;
}

/**
 * The chain-link fence, and the Wall where it has replaced it (§9.6): a third
 * of the fence's length a stage, from the left, skipping the gate.
 */
function fence(wall: ProjectLook): string {
  const top = Y.fence - 24;
  const length = W - GATE.w;
  const walled = wallShare(wall) * length;
  // Where the wall ends on the drawing, counting the fence on both sides of the gate.
  const end = walled <= GATE.x ? walled : walled + GATE.w;
  let out = '';
  for (const [x1, x2] of [
    [0, GATE.x],
    [GATE.x + GATE.w, W],
  ] as const) {
    const from = Math.max(x1, Math.min(x2, end));
    if (from < x2) {
      out += `<rect x="${from}" y="${top}" width="${x2 - from}" height="24" fill="url(#yard-chain)"/>` + line(from, top, x2, top, 1.2, C.fence);
      for (let x = 4; x < W; x += 24) if (x >= from && x < x2 && !(x > GATE.x - 4 && x < GATE.x + GATE.w + 4)) out += rect(x - 1.5, top - 3, 3, 27, C.fence, ink(0.7));
    }
    out += wallRun(x1, Math.min(x2, end));
  }
  return out;
}

/** The gate; with `open` (3.2.0) its two leaves swing back while a crew goes through, timed like the crew. */
function gate(open?: { seconds: number; elapsed: number }): string {
  const top = Y.fence - 26;
  const half = GATE.w / 2;
  let body = '';
  // It swings open in about a second (3.15.0: a set share of the time open, which made it snap open for a crew of one).
  let swing = '';
  let keys = '';
  if (open) {
    const f = Math.round(Math.min(30, (90 / open.seconds)) * 10) / 10;
    const name = `yard-gate-${Math.round(open.seconds * 100)}`;
    keys = `<style>@keyframes ${name}{0%{transform:scaleX(1);animation-timing-function:cubic-bezier(0.4,0,0.3,1)}${f}%,${100 - f}%{transform:scaleX(0.12)}100%{transform:scaleX(1)}}</style>`;
    swing = ` style="animation:${name} ${open.seconds.toFixed(2)}s linear ${(-open.elapsed).toFixed(2)}s 1 both"`;
  }
  for (const [i, x] of [GATE.x, GATE.x + half].entries()) {
    body += `<g class="yard-gate-leaf yard-gate-${i === 0 ? 'l' : 'r'}"${swing}>`;
    body += `<rect x="${x + 1}" y="${top}" width="${half - 2}" height="26" fill="url(#yard-chain)" ${ink(1.2)}/>`;
    body += line(x + 1, Y.fence, x + half - 1, top, 0.9);
    body += '</g>';
  }
  body += rect(GATE.x - 3, top - 6, 4, 32, C.steelDark) + rect(GATE.x + GATE.w - 1, top - 6, 4, 32, C.steelDark) + keys;
  return tappable('gate', '#/recruits', 'The gate. See who is asking to join.', hit(GATE.x - 4, top - 8, GATE.w + 8, 36) + body);
}

function cart(): string {
  const x = 318;
  const y = 574;
  const body =
    circle(x - 18, y - 8, 8, '#4a3d33') +
    circle(x - 18, y - 8, 2.5, C.steel, ink(0.8)) +
    rect(x - 38, y - 24, 52, 10, C.wood) +
    pathEl(`M ${x - 36} ${y - 24} Q ${x - 12} ${y - 52} ${x + 12} ${y - 24} Z`, C.canvas) +
    rect(x + 14, y - 22, 18, 3, C.woodDark, ink(0.8)) +
    rect(x - 34, y - 32, 10, 8, '#8a6844', ink(0.8)) +
    trader(x + 34, y);
  return tappable('trader', '#/depot', 'A trader caravan at the gate. Their offer is on the Today tab.', hit(x - 42, y - 54, 90, 56) + body);
}

/** Lights that shine through the dusk and the dark, drawn over the shade. */
function lights(model: YardModel): string {
  const { buildings: b } = model;
  const glow = (x: number, y: number, r: number): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#yard-glow)"/>`;
  // The old depot before the guild: no light anywhere, or only the first fire's.
  if (model.bare) return model.bare === 'fire' ? glow(211, Y.front - 30, 46) : '';
  let out = glow(211, Y.front - 30, 46);
  for (const x of [36, 64, 92, 156, 184, 212]) out += rect(x + 2, Y.back - 38, 8, 18, C.lit, 'stroke="none" opacity="0.85"');
  for (let i = 0; i < Math.max(1, Math.min(3, b.bunks)); i++) out += rect(10 + i * 64 + 7, Y.rails - 31, 6, 4, C.lit, 'stroke="none" opacity="0.85"');
  if (b.workshop >= 3) out += rect(208, 285, 8, 6, C.lit, 'stroke="none" opacity="0.85"');
  if (b.infirmary >= 3) out += rect(317, 281, 12, 8, C.lit, 'stroke="none" opacity="0.85"') + rect(371, 281, 12, 8, C.lit, 'stroke="none" opacity="0.85"');
  else if (b.infirmary >= 1) out += glow(350, Y.middle - 10, 14);
  if (b.firepit >= 3) out += glow(212, 340, 40) + bulbs();
  if (b.radio_tower >= 1) out += `<circle class="yard-blink" cx="348" cy="${80 - 14 - b.radio_tower * 12}" r="2" fill="#ff6a5a"/>`;
  if (model.character?.gate === 'welcoming') out += gateLanterns(26);
  return out + flame();
}

const ANIMAL_DRAWINGS: Record<AnimalKind, (x: number, y: number, facing: 1 | -1) => string> = {
  dog: (x, y, facing) => dog(x, y, facing),
  cat: (x, y) => cat(x, y),
  goat: (x, y, facing) => goat(x, y, facing),
  crow: (x, y) => crow(x, y),
};

/** Where an animal is: the dog at its keeper's side (or waiting by the gate), the rest in their places. */
function animalSpot(model: YardModel, kind: AnimalKind, keeperId?: string): { x: number; y: number; facing: 1 | -1 } {
  if (kind === 'dog') {
    const keeper = model.people.find((p) => p.id === keeperId && p.place.kind !== 'gate');
    const spot = keeper && spotFor(keeper);
    // At their feet, looking up at them.
    if (spot) return { x: spot.x + 15 * spot.facing, y: spot.y + (spot.pose === 'lie' ? 10 : 8), facing: spot.facing === 1 ? -1 : 1 };
    return { ...ANIMAL_SPOTS.dogWaiting, facing: -1 };
  }
  if (kind === 'goat') return { ...ANIMAL_SPOTS.goat, facing: 1 };
  return { ...ANIMAL_SPOTS[kind], facing: 1 };
}

/**
 * A building put up or improved since the last look (3.7.0): it rises from its footing with a little
 * bounce, and dust puffs out along the ground.
 */
export function goingUp(a: { x: number; y: number; w: number; h: number }, base: number, drawn: string): string {
  const cx = a.x + a.w / 2;
  let dust = '';
  for (let k = 0; k < 7; k++) {
    const x = a.x + (a.w * (k + 0.5)) / 7;
    const dx = (x - cx) * 0.35 + (k % 2 ? 4 : -4);
    dust += `<circle class="yard-dust" cx="${x.toFixed(1)}" cy="${(base - 2).toFixed(1)}" r="${(4 + (k % 3) * 1.5).toFixed(1)}" fill="#cfc2a6" style="--dx:${dx.toFixed(1)}px;animation-delay:${(0.25 + (k % 3) * 0.05).toFixed(2)}s"/>`;
  }
  return `<g class="yard-built" style="transform-origin:${cx.toFixed(1)}px ${base.toFixed(1)}px">${drawn}</g><g class="yard-dusts">${dust}</g>`;
}

/** What people do with their hands at each post (3.2.0). Projects' crews hammer. */
const WORK: Partial<Record<BuildingId, Work>> = {
  workshop: 'hammer',
  scrapyard: 'hammer',
  firepit: 'poke',
  training_yard: 'spar',
  infirmary: 'tend',
  watchtower: 'watch',
};

function workFor(person: YardPerson, pose: string): Work | undefined {
  const p = person.place;
  if (p.kind === 'project') return 'hammer';
  if (p.kind !== 'post') return undefined;
  if (p.building === 'garden') return pose === 'kneel' ? 'hoe' : 'tend';
  return WORK[p.building];
}

/** How long the gate stands open for the crews going through it now, and how far into that it is. */
function gateOpen(model: YardModel, clock: number): { seconds: number; elapsed: number } | undefined {
  const trips = (model.trips ?? []).filter((t) => tripMotion(t, clock));
  if (trips.length === 0) return undefined;
  // Shut until the first of them gets there (3.15.0: it used to stand open from when they set out), and
  // shut again once the last is through.
  const from = Math.min(...trips.map((t) => t.at + (gateTimes(t).reach - 0.5) * 1000));
  const to = Math.max(...trips.map((t) => t.at + (gateTimes(t).through + 0.6) * 1000));
  return { seconds: (to - from) / 1000, elapsed: (clock - from) / 1000 };
}

/**
 * The whole yard as an SVG document. `clock` (epoch ms) times what moves
 * (3.2.0): people's errands and crews going through the gate, so the same
 * moment drawn again looks the same.
 */
/**
 * Smoke from a camp out past the skyline (§9.13): puffs rising and spreading from one spot, one after another. The
 * Vultures' is blacker and further round.
 */
function smokeOnTheHorizon(omen: 'smoke' | 'vultures', phase: DayPhase): string {
  const dark = phase === 'night' || phase === 'dusk';
  const x = omen === 'vultures' ? 178 : 70;
  // Lighter after dark, lit by the camp's fire, so it shows against the night sky.
  const color = omen === 'vultures' ? (dark ? '#5e5850' : '#2a2824') : dark ? '#9a9284' : '#6a665d';
  // It rises from behind the station's roof.
  const base = Y.skyline - 40;
  let puffs = '';
  for (let i = 0; i < 7; i++) {
    const dx = ((i * 7) % 5) - 2;
    puffs += `<ellipse class="yard-omen-puff" cx="${x + dx}" cy="${base}" rx="10" ry="7" fill="${color}" style="animation-delay:-${(i * 1.0).toFixed(1)}s"/>`;
  }
  return `<g class="yard-omen" pointer-events="none" aria-hidden="true">${puffs}</g>`;
}

/**
 * What kind of Depot it is, at its gate (§9.14): lanterns hung on the posts, lit, for one that's welcoming; a row of
 * sharpened stakes along the fence on both sides for one that's wary; a banner on a pole by the gate, waving, pale with
 * a green sprig for merciful, dark red with crossed blades for ruthless.
 */
/**
 * The season on the ground (§9.15): snow lying in winter, the slush of the path; leaves in autumn; spring's green
 * and its puddles; summer's baked, cracked dirt.
 */
function seasonGround(look: SeasonLook): string {
  const dirt = Y.road - Y.skyline;
  let out = '';
  if (look.season === 'winter') {
    out += `<rect x="0" y="${Y.skyline}" width="${W}" height="${dirt}" fill="#eef1f0" opacity="0.86"/>`;
    for (let i = 0; i < 10; i++) {
      const h = hash(`thaw${i}`);
      out += `<ellipse cx="${h % W}" cy="${Y.skyline + 30 + ((h >>> 8) % 340)}" rx="${10 + (h % 22)}" ry="${2.5 + (h % 4)}" fill="${C.dirt}" opacity="0.45"/>`;
    }
    for (let i = 0; i < 14; i++) {
      const h = hash(`drift${i}`);
      out += `<ellipse cx="${h % W}" cy="${Y.skyline + 20 + ((h >>> 7) % 360)}" rx="${14 + (h % 26)}" ry="${2 + (h % 3)}" fill="#ffffff" opacity="0.7"/>`;
    }
    out += `<path d="M ${GATE.x + 6} ${Y.fence} L ${GATE.x + GATE.w - 6} ${Y.fence} L 222 440 L 202 440 Z" fill="#c9c3b6" opacity="0.7"/>`;
    out += `<rect x="0" y="${Y.road}" width="${W}" height="${H - Y.road}" fill="#e9ecea" opacity="0.55"/>`;
    out += line(0, Y.road + 34, W, Y.road + 30, 3, '#b8b2a4') + line(0, Y.road + 48, W, Y.road + 52, 3, '#b8b2a4');
  }
  if (look.season === 'autumn') {
    out += `<rect x="0" y="${Y.skyline}" width="${W}" height="${dirt}" fill="#c98a3c" opacity="0.1"/>`;
    const colors = ['#c4662e', '#a8402a', '#d9a03a', '#8c5a2b'];
    for (let i = 0; i < 90; i++) {
      const h = hash(`litter${i}`);
      const x = h % W;
      const y = Y.skyline + 12 + ((h >>> 8) % (H - Y.skyline - 20));
      out += `<ellipse cx="${x}" cy="${y}" rx="2" ry="1" fill="${colors[h % colors.length]}" transform="rotate(${(h >>> 4) % 180} ${x} ${y})"/>`;
    }
  }
  if (look.season === 'spring') {
    out += `<rect x="0" y="${Y.skyline}" width="${W}" height="${dirt}" fill="#7f9a52" opacity="0.12"/>`;
    for (let i = 0; i < 46; i++) {
      const h = hash(`tuft${i}`);
      const x = h % W;
      const y = Y.skyline + 16 + ((h >>> 8) % (Y.fence - Y.skyline - 24));
      out += `<path d="M ${x - 3} ${y} l 1.5 -4 l 1.5 4 l 1.5 -5 l 1.5 5" fill="none" stroke="#6f8c4c" stroke-width="1" stroke-linejoin="round"/>`;
    }
    for (const [x, y, w] of [[214, 458, 16], [120, 404, 12], [300, 470, 18], [60, 300, 10], [330, 350, 12]] as const) {
      out += `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w / 4}" fill="#8fa3ad" opacity="${look.rain ? 0.75 : 0.5}"/>` + `<ellipse cx="${x - w / 4}" cy="${y - 0.6}" rx="${w / 3}" ry="${w / 12}" fill="#d6e0e3" opacity="0.6"/>`;
    }
  }
  if (look.season === 'summer') {
    out += `<rect x="0" y="${Y.skyline}" width="${W}" height="${dirt}" fill="#e6c682" opacity="0.14"/>`;
    for (let i = 0; i < 26; i++) {
      const h = hash(`crack${i}`);
      const x = h % W;
      const y = Y.skyline + 24 + ((h >>> 8) % (Y.fence - Y.skyline - 30));
      out += `<path d="M ${x} ${y} l 4 1.5 l 3 -2 l 4 1 M ${x + 7} ${y - 0.5} l 1 -3" fill="none" stroke="${C.dirtDark}" stroke-width="0.8" stroke-linecap="round" opacity="0.8"/>`;
    }
  }
  return `<g pointer-events="none">${out}</g>`;
}

/** Snow lying on the station house's roof and along the top of the fence. */
function snowOnTop(): string {
  return (
    `<g pointer-events="none">` +
    `<path d="M 16 121 Q 30 115 60 117 T 130 116 T 200 117 T 244 121 L 244 123 L 16 123 Z" fill="#f7f8f6" stroke="${INK}" stroke-width="0.6"/>` +
    `<rect x="103" y="101.5" width="54" height="3" rx="1.5" fill="#f7f8f6" stroke="${INK}" stroke-width="0.5"/>` +
    line(0, Y.fence - 25, GATE.x, Y.fence - 25, 1.6, '#f7f8f6') +
    line(GATE.x + GATE.w, Y.fence - 25, W, Y.fence - 25, 1.6, '#f7f8f6') +
    `</g>`
  );
}

/** What falls: snow in winter, leaves in autumn, rain in spring while the creeks are up, a haze over summer's horizon. */
function weather(look: SeasonLook): string {
  let out = '';
  if (look.season === 'winter') {
    for (let i = 0; i < 40; i++) {
      const h = hash(`flake${i}`);
      const r = 0.9 + (h % 4) * 0.3;
      out += `<circle class="yard-flake" cx="${h % W}" cy="-8" r="${r}" fill="#ffffff" style="animation-duration:${9 + ((h >>> 5) % 70) / 10}s;animation-delay:-${(h >>> 9) % 16}s;--drift:${((h >>> 3) % 40) - 20}px"/>`;
    }
  }
  if (look.season === 'autumn') {
    const colors = ['#c4662e', '#a8402a', '#d9a03a'];
    for (let i = 0; i < 9; i++) {
      const h = hash(`leaf${i}`);
      out += `<g class="yard-leaf" style="animation-duration:${11 + ((h >>> 5) % 60) / 10}s;animation-delay:-${(h >>> 9) % 17}s;--drift:${((h >>> 3) % 120) - 30}px"><path d="M ${h % W} -8 q 3 -3 6 0 q -3 3 -6 0 Z" fill="${colors[h % colors.length]}" stroke="${INK}" stroke-width="0.4"/></g>`;
    }
  }
  if (look.season === 'spring' && look.rain) {
    for (let i = 0; i < 60; i++) {
      const h = hash(`rain${i}`);
      const x = h % (W + 40);
      out += `<line class="yard-rain" x1="${x}" y1="-12" x2="${x - 1}" y2="-2" stroke="#9fb3bf" stroke-width="1" stroke-linecap="round" style="animation-duration:${0.7 + ((h >>> 5) % 40) / 100}s;animation-delay:-${((h >>> 9) % 100) / 100}s"/>`;
    }
  }
  return `<g class="yard-weather" pointer-events="none" aria-hidden="true">${out}</g>`;
}

/** A lantern hung out from each gate post on a bracket, for a welcoming Depot: lit day and night. */
function gateLanterns(glow: number): string {
  let out = '';
  const top = Y.fence - 24;
  for (const [post, side] of [[GATE.x, -1], [GATE.x + GATE.w, 1]] as const) {
    const x = post + side * 7;
    out +=
      `<circle cx="${x}" cy="${top + 6}" r="${glow}" fill="url(#yard-glow)" class="yard-lantern-glow"/>` +
      line(post, top - 4, x, top - 4, 1.2, C.steelDark) +
      line(x, top - 4, x, top - 1, 0.8) +
      `<g class="yard-lantern" style="transform-origin:${x}px ${top - 4}px">` +
      `<path d="M ${x - 2.5} ${top} q 2.5 -3 5 0" fill="none" stroke="${INK}" stroke-width="0.8"/>` +
      `<rect x="${x - 4}" y="${top}" width="8" height="2" rx="0.6" fill="${C.steelDark}" stroke="${INK}" stroke-width="0.7"/>` +
      `<rect x="${x - 3.4}" y="${top + 2}" width="6.8" height="8" rx="1" fill="${C.lit}" stroke="${INK}" stroke-width="0.8"/>` +
      line(x, top + 2, x, top + 10, 0.6) +
      `<rect x="${x - 4}" y="${top + 10}" width="8" height="1.8" rx="0.6" fill="${C.steelDark}" stroke="${INK}" stroke-width="0.7"/>` +
      `</g>`;
  }
  return out;
}

function characterAtTheGate(c: NonNullable<YardModel['character']>, dark: boolean): string {
  let out = '';
  const top = Y.fence - 26;
  // In the dark the lanterns are drawn again over the shade, with the other lights.
  if (c.gate === 'welcoming' && !dark) out += gateLanterns(10);
  if (c.gate === 'wary') {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const x = side < 0 ? GATE.x - 10 - k * 9 : GATE.x + GATE.w + 10 + k * 9;
        const lean = side * 4;
        out += `<path d="M ${x - 1.6} ${Y.fence - 2} L ${x + lean} ${Y.fence - 21} L ${x + 1.6} ${Y.fence - 2} Z" fill="#8a6b45" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;
      }
    }
  }
  if (c.banner) {
    const px = GATE.x + GATE.w + 16;
    const cloth = c.banner === 'merciful' ? '#e8e0c8' : '#7a2a1e';
    const mark =
      c.banner === 'merciful'
        ? `<path d="M ${px + 9} ${top - 6} q 0 -8 0 -14 M ${px + 9} ${top - 11} q -4 -2 -5 -6 q 4 1 5 5 M ${px + 9} ${top - 15} q 4 -2 5 -6 q -4 1 -5 5" fill="#6f8c4c" stroke="#4d6b33" stroke-width="1" stroke-linecap="round"/>`
        : `<path d="M ${px + 4} ${top - 22} L ${px + 14} ${top - 6} M ${px + 14} ${top - 22} L ${px + 4} ${top - 6}" stroke="#1a1512" stroke-width="2.2" stroke-linecap="round"/>`;
    out +=
      line(px, Y.fence + 2, px, top - 34, 1.6, C.steelDark) +
      `<g class="yard-banner" style="transform-origin:${px}px ${top - 30}px"><path d="M ${px} ${top - 30} L ${px + 18} ${top - 28} L ${px + 18} ${top - 2} L ${px + 9} ${top - 5} L ${px} ${top - 2} Z" fill="${cloth}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>${mark}</g>`;
  }
  return `<g class="yard-character" pointer-events="none" aria-hidden="true">${out}</g>`;
}

/** Black feathers tied along the fence by the gate in the night: the Vultures have been looking. */
function feathersOnTheFence(): string {
  let out = '';
  for (const fx of [GATE.x - 30, GATE.x - 12, GATE.x + GATE.w + 10, GATE.x + GATE.w + 28]) {
    out += `<g class="yard-feather" style="transform-origin:${fx}px ${Y.fence - 12}px"><line x1="${fx}" y1="${Y.fence - 12}" x2="${fx}" y2="${Y.fence - 8}" stroke="#2b2420" stroke-width="0.8"/><path d="M ${fx} ${Y.fence - 8} q 2.5 5 0 10 q -2.5 -5 0 -10 Z" fill="#141210"/></g>`;
  }
  return `<g pointer-events="none" aria-hidden="true">${out}</g>`;
}

/** A radio on a crate, its dial glowing, for everyone to sit round. */
function radioOnCrate(): string {
  return (
    `<circle cx="347" cy="196" r="16" fill="#ffcf7a" opacity="0.22" pointer-events="none"/>` +
    rect(339, 199, 16, 7, C.wood) +
    line(339, 202.5, 355, 202.5, 0.6) +
    rect(340.5, 191, 13, 8, '#5b3a22') +
    rect(342, 192.5, 7, 2.6, '#ffcf7a') +
    circle(351, 196.5, 1.2, '#2b2420') +
    line(352, 191, 356, 184, 0.7)
  );
}

/** How a line is drawn in a bubble in the yard: its size, and how many letters fit on a line. */
const SAY_FONT = 11;
const SAY_WRAP = 20;
/** The tail, from the top of their head up to the bubble. */
const SAY_TAIL = 7;
/** The paper of a bubble: the stage's, and the UI's `--paper`. */
const SAY_PAPER = '#eadfc8';

/**
 * A bubble with a line in it over someone's head (3.19.0; Aviel: "if someone walks around, the speech bubble should
 * follow them around"). The outer group goes where their head goes (`track`, in step with their errand), the middle
 * one pops it in and out at its time, and the box inside slides to stay within the drawing near its edges while the
 * tail keeps pointing at them. With reduced motion, it stays over them at home and only fades.
 */
function sayBubble(k: string, say: { text: string; from: number; for: number }, home: { x: number; y: number }, clock: number, track?: Track): { svg: string; css: string } {
  const lines = bubbleLines(say.text, SAY_WRAP);
  const w = Math.max(...lines.map((l) => l.length)) * SAY_FONT * 0.56 + 14;
  const h = lines.length * (SAY_FONT + 2) + 9;
  // The box's left edge from their head: centred, kept 3 in from either side, and never so far the tail misses it.
  const shift = (x: number): number => Math.max(-(w - 10), Math.min(-10, Math.max(3 - x, Math.min(W - 3 - w - x, -w / 2))));
  const n = (v: number): string => `${+v.toFixed(2)}`;
  let css = '';
  if (track) {
    css =
      trackKeyframes(`${k}-p`, track, (p) => `transform:translate(${n(p.x)}px,${n(p.y)}px)`) +
      trackKeyframes(`${k}-x`, track, (p) => `transform:translate(${n(shift(p.x))}px,0px)`) +
      `.yard .${k}-p{animation:${k}-p ${track.total}s linear ${track.delay.toFixed(2)}s infinite}` +
      `.yard .${k}-x{animation:${k}-x ${track.total}s linear ${track.delay.toFixed(2)}s infinite}`;
  }
  const top = -SAY_TAIL - h;
  const text = lines
    .map((l, i) => `<text x="${n(w / 2)}" y="${n(top + 12 + i * (SAY_FONT + 2))}" font-size="${SAY_FONT}" text-anchor="middle" class="yard-say-text">${escapeXml(l)}</text>`)
    .join('');
  const box = `<g${track ? ` class="${k}-x"` : ''} transform="translate(${n(shift(home.x))} 0)"><rect y="${n(top)}" width="${n(w)}" height="${n(h)}" rx="5" fill="${SAY_PAPER}" stroke="${INK}" stroke-width="1.1"/>${text}</g>`;
  const tail = `<path d="M -3.5 ${-SAY_TAIL - 0.6} L 0 0 L 3.5 ${-SAY_TAIL - 0.6} Z" fill="${SAY_PAPER}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><rect x="-2.9" y="${-SAY_TAIL - 2}" width="5.8" height="2.4" fill="${SAY_PAPER}"/>`;
  const delay = ((say.from - clock) / 1000).toFixed(2);
  const svg =
    `<g${track ? ` class="${k}-p"` : ''} transform="translate(${n(home.x)} ${n(home.y)})" pointer-events="none" aria-hidden="true">` +
    `<g class="yard-say" style="animation-delay:${delay}s;animation-duration:${say.for}s">${box}${tail}</g></g>`;
  return { svg, css };
}

const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function yardSvg(model: YardModel, clock = 0): string {
  const items: { y: number; svg: string }[] = [];
  const motions: Motion[] = [];
  // Bubbles over people, drawn over everything so they can be read (3.19.0).
  const said: string[] = [];
  // Who is coming home through the gate right now, so their own figure waits for them.
  const arriving = new Map<string, string>();
  for (const trip of model.trips ?? []) {
    const m = tripMotion(trip, clock);
    if (!m) continue;
    motions.push(m);
    items.push(...m.items);
    if (m.homeClass) arriving.set(trip.id, m.homeClass);
  }
  const hideUntil = (id: string, svg: string): string => {
    const cls = arriving.get(id);
    return cls ? `<g class="${cls}">${svg}</g>` : svg;
  };
  items.push({ y: Y.back - 2, svg: stationHouse() });
  items.push({ y: Y.rails - 1, svg: rails() });

  for (const id of Object.keys(BUILDING_DRAWINGS) as BuildingId[]) {
    if (model.bare) {
      // Before the guild: the water tower stands; the first fire, once it's lit.
      if (id === 'radio_tower' || (id === 'firepit' && model.bare === 'fire')) items.push({ y: BUILDING_BASE[id], svg: BUILDING_DRAWINGS[id](id === 'firepit' ? 1 : 0) });
      continue;
    }
    const a = BUILDING_AREAS[id];
    const level = model.buildings[id] ?? 0;
    const label = level > 0 ? `${BUILDING_NAMES[id]}, level ${level}.` : `${BUILDING_NAMES[id]}: not built yet.`;
    const drawn = BUILDING_DRAWINGS[id](level);
    items.push({ y: BUILDING_BASE[id], svg: tappable(`b:${id}`, `#/b/${id}`, label, hit(a.x, a.y, a.w, a.h) + (model.fresh?.includes(id) && level > 0 ? goingUp(a, BUILDING_BASE[id], drawn) : drawn)) });
  }

  for (const p of model.people) {
    const spot = spotFor(p);
    if (!spot) continue;
    // People at a building stand in front of it, even up on a platform.
    const y = p.place.kind === 'post' ? Math.max(spot.y, BUILDING_BASE[p.place.building] + 0.5) : p.place.kind === 'project' ? Math.max(spot.y, (PROJECT_BASE[p.place.project] ?? 0) + 0.5) : spot.y;
    const size = p.look.size ?? 1;
    const tall = (spot.pose === 'lie' ? 14 : 30) * size;
    const wide = (spot.pose === 'lie' ? 30 : 16) * Math.max(size, 0.8);
    let drawn = figure(p.look, spot, p.id, workFor(p, spot.pose));
    // Walking in to the radio, the night of the broadcast (3.17.0).
    const walkIn = p.place.kind === 'radio' ? p.place.walkIn : undefined;
    // Now and then they step away for a bit (3.2.0), but not while just coming home.
    const errand = arriving.has(p.id) || walkIn ? undefined : errandFor(p, spot);
    if (walkIn) {
      const m = gatherMotion(p, { x: walkIn.x, y: walkIn.y, pose: 'stand', facing: 1 }, spot, walkIn.after);
      motions.push(m);
      items.push(...m.items);
      drawn = `<g class="${m.homeClass}">${drawn}</g>`;
    } else if (errand) {
      const m = errandMotion(p, spot, errand, clock);
      motions.push(m);
      items.push(...m.items);
      drawn = `<g class="${m.homeClass}">${drawn}</g>`;
    }
    const body = hit(spot.x - wide / 2, spot.y - tall, wide, tall + 2) + hideUntil(p.id, drawn);
    items.push({ y, svg: tappable(`s:${p.id}`, p.go, p.label, body) });
    // Saying something (3.19.0): a bubble over their head, wherever they walk to. Not while coming in through the gate.
    const say = model.says?.find((s) => s.id === p.id && clock < s.from + s.for * 1000);
    if (say && !arriving.has(p.id)) {
      const head = headTop(spot.pose, p.look, spot.facing);
      const home = { x: spot.x + head.dx, y: spot.y + head.dy - 2 };
      const track = errand ? errandTrack(p, spot, errand, clock, home) : undefined;
      const bubble = sayBubble(`ys${hash(p.id).toString(36)}`, say, home, clock, track);
      if (bubble.css) motions.push({ css: bubble.css, items: [] });
      said.push(bubble.svg);
    }
  }

  model.vehicles.forEach((v, i) => {
    const x = PARKING_X[i]!;
    const body = hit(x - 44, Y.parking - 44, 88, 46) + hideUntil(v.id, vehicle(v.defId, v.id, x, Y.parking, v.broken));
    items.push({ y: Y.parking, svg: tappable(`v:${v.id}`, '#/vehicles', v.label, body) });
  });

  const projectLabels: Record<ProjectId, string> = { the_line: 'The Line', the_wall: 'The Wall', the_clinic: 'The Clinic', the_relay: 'The Relay', memorial_garden: 'The Memorial Garden' };
  for (const id of Object.keys(PROJECT_DRAWINGS) as ProjectId[]) {
    const look = model.projects[id];
    if (!look || (look.done === 0 && !look.working)) continue;
    const label = `${projectLabels[id]}: ${look.done === 3 ? 'finished' : `${look.done} of 3 stages done${look.working ? ', work under way' : ''}`}.`;
    items.push({ y: PROJECT_BASE[id]!, svg: tappable(`p:${id}`, '#/depot/projects', label, PROJECT_DRAWINGS[id]!(look)) });
  }

  // The night of the broadcast (3.17.0): the radio set out on a crate at the foot of the tower, its dial lit.
  if (model.people.some((p) => p.place.kind === 'radio')) items.push({ y: 205, svg: radioOnCrate() });

  for (const a of model.animals ?? []) {
    const at = animalSpot(model, a.kind, a.keeperId);
    const body = hit(at.x - 12, at.y - 22, 24, 24) + ANIMAL_DRAWINGS[a.kind](at.x, at.y, at.facing);
    items.push({ y: at.y + 0.2, svg: tappable(`a:${a.id}`, '#/depot/yard', a.label, body) });
  }

  items.push({ y: Y.fence, svg: fence(model.projects.the_wall ?? { done: 0, working: false }) + gate(gateOpen(model, clock)) });
  if (model.trader) items.push({ y: 574, svg: cart() });
  items.push({ y: Y.road + 42, svg: roadLife() });

  items.sort((a, b) => a.y - b.y);
  const shade = SHADE[model.phase];
  const dark = model.phase === 'night' || model.phase === 'dusk';

  const defs =
    `<pattern id="yard-chain" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M 0 0 L 6 6 M 6 0 L 0 6" stroke="${C.fence}" stroke-width="0.6"/></pattern>` +
    `<radialGradient id="yard-glow"><stop offset="0" stop-color="${C.lit}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.lit}" stop-opacity="0"/></radialGradient>` +
    (motions.length > 0 ? `<style>${motions.map((m) => m.css).join('')}</style>` : '');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="yard yard-${model.phase}" role="group" aria-label="The Depot yard">` +
    `<defs>${defs}</defs>` +
    sky(model.phase, model.season) +
    (model.omen ? smokeOnTheHorizon(model.omen, model.phase) : '') +
    skyLife(model.phase) +
    ground() +
    (model.season ? seasonGround(model.season) : '') +
    items.map((i) => i.svg).join('') +
    (model.season?.season === 'winter' && !model.bare ? snowOnTop() : '') +
    (model.season ? weather(model.season) : '') +
    (model.omen === 'vultures' ? feathersOnTheFence() : '') +
    (model.character ? characterAtTheGate(model.character, dark) : '') +
    (shade.opacity > 0 ? `<rect class="yard-shade" width="${W}" height="${H}" fill="${shade.color}" opacity="${shade.opacity}" pointer-events="none"/>` : '') +
    (dark ? `<g class="yard-lights" pointer-events="none">${lights(model)}</g>` : '') +
    said.join('') +
    '</svg>'
  );
}


