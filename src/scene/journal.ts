/**
 * The page for the road east (3.17.0, step 5; DESIGN §9.11), in the journal's style: a page of the Depot's own
 * notebook with the road drawn on it in ink, from the Depot to "Haven?", torn across so the way there goes with the
 * torn-off piece; and what lies ahead, as small ink sketches. Moved by CSS in styles.css (`.jr-*`). Zero dependencies.
 */
import { INK } from '../portrait/palette.ts';

const PAPER = '#e9dfc6';
const RULE = '#b9ab8a';

/** What lies ahead, in the order the page shows it. */
export const AHEAD = ['clues', 'vultures', 'glow', 'road', 'truth'] as const;
export type AheadId = (typeof AHEAD)[number];

/** The tear, top to bottom: the page's left part keeps the Depot and the start of the road. */
const TEAR = [
  [236, 0],
  [243, 18],
  [231, 40],
  [247, 63],
  [235, 88],
  [251, 112],
  [238, 139],
  [253, 166],
  [241, 194],
  [255, 221],
  [243, 248],
  [257, 274],
  [249, 300],
] as const;

const tearLine = TEAR.map(([x, y]) => `L ${x} ${y}`).join(' ');

/** The page: `day` is the day the broadcast was heard, written at the top like an entry. */
export function journalPageSvg(day: number): string {
  const rules = Array.from({ length: 12 }, (_, i) => `<line x1="14" y1="${38 + i * 22}" x2="346" y2="${38 + i * 22}" stroke="${RULE}" stroke-width="1" opacity="0.55"/>`).join('');
  const road = 'M 52 246 C 96 236 118 204 160 196 S 222 168 248 142 S 300 96 318 70';
  // The road and everything on it, drawn once and shown through each piece.
  const ink =
    rules +
    `<line x1="40" y1="0" x2="40" y2="300" stroke="#c77b6a" stroke-width="1.2" opacity="0.6"/>` +
    `<text x="50" y="27" font-size="19" fill="${INK}" opacity="0.85" style="font-family:var(--hand)">Day ${day}</text>` +
    // The Depot: a shed with its roof and the fence.
    `<path d="M 26 262 L 26 240 L 46 228 L 66 240 L 66 262 Z M 40 262 L 40 250 L 52 250 L 52 262 M 70 262 L 70 252 M 78 262 L 78 252 M 86 262 L 86 252 M 66 256 L 92 256" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<text x="20" y="286" font-size="18" fill="${INK}" style="font-family:var(--hand)">the Depot</text>` +
    // The road east, inked in as the page comes up.
    `<path class="jr-road" d="${road}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/>` +
    // Haven, a guess at the far end: a ring and a question.
    `<circle cx="318" cy="62" r="13" fill="none" stroke="#b3261e" stroke-width="2.2"/>` +
    `<text x="282" y="36" font-size="24" fill="#b3261e" style="font-family:var(--hand)">Haven?</text>`;
  const keep = `M 0 0 ${tearLine} L 0 300 Z`;
  const torn = `M 360 0 ${tearLine} L 360 300 Z`;
  const edge = TEAR.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 300" class="jr-page" role="img" aria-label="The road east, torn off the page">` +
    `<defs><clipPath id="jr-keep"><path d="${keep}"/></clipPath><clipPath id="jr-torn"><path d="${torn}"/></clipPath>` +
    `<filter id="jr-rough"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.18  0 0 0 0.16 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>` +
    `<g class="jr-keep"><path d="${keep}" fill="${PAPER}"/><path d="${keep}" fill="${PAPER}" filter="url(#jr-rough)"/><g clip-path="url(#jr-keep)">${ink}</g>` +
    `<path d="${edge}" fill="none" stroke="#fbf6e8" stroke-width="3" stroke-linejoin="round"/></g>` +
    `<g class="jr-torn"><path d="${torn}" fill="${PAPER}"/><path d="${torn}" fill="${PAPER}" filter="url(#jr-rough)"/><g clip-path="url(#jr-torn)">${ink}</g></g>` +
    `</svg>`
  );
}

const line = (d: string, extra = ''): string => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

/** A small ink sketch of what lies ahead, on a 64 x 64 grid. */
export function aheadSketchSvg(id: AheadId): string {
  let body = '';
  switch (id) {
    case 'clues':
      // A scrap of paper pinned up, scribbled on.
      body = `<path d="M 14 14 L 50 10 L 54 50 L 18 54 Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>` + line('M 22 24 L 44 21 M 23 32 L 46 29 M 24 40 L 38 38') + `<circle cx="32" cy="13" r="3.4" fill="#b3261e" stroke="${INK}" stroke-width="1.6"/>`;
      break;
    case 'vultures':
      // A vulture hunched on a post, wings half open.
      body =
        line('M 32 58 L 32 40') +
        `<path d="M 32 40 C 22 38 14 30 10 20 C 18 24 22 24 26 26 C 26 20 28 16 32 14 C 36 16 38 20 38 26 C 42 24 46 24 54 20 C 50 30 42 38 32 40 Z" fill="${INK}"/>` +
        `<path d="M 32 14 C 33 10 36 9 38 11 L 41 13 L 37 14" fill="${INK}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
      break;
    case 'glow':
      // A figure in the dark with the green about it.
      body =
        `<circle cx="32" cy="34" r="24" fill="#7fd36a" opacity="0.28"/>` +
        line('M 32 10 L 32 6 M 50 18 L 54 14 M 14 18 L 10 14 M 56 34 L 60 34 M 8 34 L 4 34', ' stroke="#3f8a33"') +
        `<circle cx="32" cy="22" r="7" fill="${INK}"/><path d="M 22 58 C 22 40 26 32 32 32 C 38 32 42 40 42 58 Z" fill="${INK}"/>` +
        `<circle cx="29.5" cy="21.5" r="1.6" fill="#b8f5a0"/><circle cx="34.5" cy="21.5" r="1.6" fill="#b8f5a0"/>`;
      break;
    case 'road':
      // The highway running off to the hills, a truck on it.
      body =
        line('M 4 26 L 20 22 L 30 26 L 44 18 L 60 24') +
        line('M 26 60 L 31 30 M 38 60 L 33 30') +
        line('M 32 56 L 32 50 M 32 44 L 32 40', ' stroke-width="1.8"') +
        `<path d="M 36 40 L 48 40 L 48 34 L 42 34 L 40 31 L 36 31 Z" fill="#fbf6e8" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
        `<circle cx="39" cy="41" r="2.2" fill="${INK}"/><circle cx="46" cy="41" r="2.2" fill="${INK}"/>`;
      break;
    case 'truth':
      body = `<text x="32" y="50" font-size="46" text-anchor="middle" fill="#b3261e" style="font-family:var(--stencil)">?</text>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="jr-sketch" aria-hidden="true">${body}</svg>`;
}
