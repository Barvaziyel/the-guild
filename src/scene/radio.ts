/**
 * The radio in the tower, up close (3.17.0, step 5: the night of the broadcast): a set on the bench in the dark, lit
 * only by its own dial. The needle sweeps across as the dial is turned, overshoots and settles on the station; the
 * glow breathes; the meter's needle kicks while a voice comes through. Drawn on a 400 x 600 frame like the faces of
 * the opening, moved by CSS in styles.css (`.rd-*`). Zero dependencies.
 */
import { INK } from '../portrait/palette.ts';

export interface RadioShot {
  /** Turning the dial: the needle sweeps from the left and settles (the first shot of it). */
  tuning?: boolean;
  /** Someone's voice coming through: the meter kicks. */
  voice?: boolean;
}

export function radioSetSvg(shot: RadioShot = {}): string {
  const wood = '#5b3a22';
  const woodDark = '#3d2716';
  const marks = Array.from({ length: 21 }, (_, i) => {
    const x = 92 + i * 10.8;
    const tall = i % 5 === 0;
    return `<line x1="${x.toFixed(1)}" y1="${tall ? 262 : 268}" x2="${x.toFixed(1)}" y2="276" stroke="#5a3a14" stroke-width="${tall ? 1.6 : 1}"/>`;
  }).join('');
  const numbers = ['55', '70', '90', '110', '140']
    .map((n, i) => `<text x="${(92 + i * 54).toFixed(0)}" y="256" font-size="11" text-anchor="middle" fill="#6b4719" font-family="sans-serif">${n}</text>`)
    .join('');
  const grille = Array.from({ length: 9 }, (_, i) => `<rect x="96" y="${318 + i * 13}" width="208" height="5" rx="2.5" fill="${woodDark}" opacity="0.9"/>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" class="yard opening-shot rd-set${shot.tuning ? ' is-tuning' : ''}${shot.voice ? ' is-voice' : ''}" role="img" aria-label="The radio, its dial lit">` +
    `<defs>` +
    `<radialGradient id="rd-glow" cx="50%" cy="44%" r="70%"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.55"/><stop offset="0.5" stop-color="#b4761f" stop-opacity="0.18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="rd-dial" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe1a0"/><stop offset="1" stop-color="#e9a64a"/></linearGradient>` +
    `<radialGradient id="rd-vig" cx="50%" cy="46%" r="62%"><stop offset="0.35" stop-color="#05040a" stop-opacity="0"/><stop offset="1" stop-color="#05040a" stop-opacity="0.95"/></radialGradient>` +
    `</defs>` +
    `<rect width="400" height="600" fill="#0a0a0d"/>` +
    // The bench, and the set's glow on the wall behind it.
    `<rect class="rd-wash" width="400" height="600" fill="url(#rd-glow)"/>` +
    `<rect x="0" y="470" width="400" height="130" fill="#17110c"/>` +
    `<ellipse cx="200" cy="474" rx="170" ry="10" fill="#000" opacity="0.45"/>` +
    // The case: wood, rounded at the top, with a darker edge.
    `<path d="M 60 470 L 60 230 Q 60 180 110 176 L 290 176 Q 340 180 340 230 L 340 470 Z" fill="${wood}" stroke="${INK}" stroke-width="3"/>` +
    `<path d="M 74 462 L 74 236 Q 74 194 114 190 L 286 190 Q 326 194 326 236 L 326 462 Z" fill="none" stroke="${woodDark}" stroke-width="3" opacity="0.8"/>` +
    // The dial's window, lit from behind, with its marks and the needle.
    `<rect x="82" y="238" width="236" height="48" rx="8" fill="url(#rd-dial)" stroke="${INK}" stroke-width="2.5"/>` +
    `<rect class="rd-lamp" x="82" y="238" width="236" height="48" rx="8" fill="#fff3cf" opacity="0.25"/>` +
    numbers +
    marks +
    `<g class="rd-needle"><rect x="228" y="242" width="3" height="40" fill="#b3261e"/></g>` +
    // The speaker's grille, and two knobs.
    `<rect x="88" y="306" width="224" height="128" rx="10" fill="#2a1b10" stroke="${INK}" stroke-width="2"/>` +
    grille +
    `<g><circle cx="128" cy="452" r="13" fill="#2b2420" stroke="${INK}" stroke-width="2"/><line class="rd-turn" x1="128" y1="452" x2="128" y2="441" stroke="#d8cbb0" stroke-width="2.5" stroke-linecap="round" style="transform-origin:128px 452px"/></g>` +
    `<g><circle cx="272" cy="452" r="13" fill="#2b2420" stroke="${INK}" stroke-width="2"/><line x1="272" y1="452" x2="281" y2="445" stroke="#d8cbb0" stroke-width="2.5" stroke-linecap="round"/></g>` +
    // The meter: a needle that kicks with a voice.
    `<rect x="182" y="440" width="36" height="22" rx="3" fill="#f2e3b8" stroke="${INK}" stroke-width="1.8"/>` +
    `<line class="rd-vu" x1="200" y1="460" x2="190" y2="445" stroke="#2b2420" stroke-width="1.6" style="transform-origin:200px 460px"/>` +
    `<rect width="400" height="600" fill="url(#rd-vig)" pointer-events="none"/>` +
    `</svg>`
  );
}
