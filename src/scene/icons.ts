/**
 * An icon for every piece of gear (3.3.0), in the field journal's ink: a
 * 40 x 40 drawing on a paper tile, with the item's quality marked (rust on a
 * rusty one, a star for each step above common, a gold edge on a relic).
 * Pure SVG strings, like the portraits and the yard.
 */
import type { Quality } from '../engine/types.ts';
import { C, INK, circle, ellipse, ink, line, pathEl, poly, rect } from './draw.ts';

const FINE = ink(1);
const BOLD = ink(1.4);
const METAL = '#9aa2a2';
const METAL_DARK = '#6b7272';
const LEATHER = '#7a5236';
const PAPER = '#eadfc8';
const PAPER_EDGE = '#cdbf9f';

/** Each item's drawing, inside a 40 x 40 box with a margin. */
export const ITEM_DRAWINGS: Record<string, () => string> = {
  // ---------------------------------------------------------------- melee
  pipe: () =>
    pathEl('M 9 31 L 25 15 L 25 11 L 31 11', 'none', `stroke="${INK}" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"`) +
    pathEl('M 9 31 L 25 15 L 25 11 L 31 11', 'none', `stroke="${METAL}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`) +
    rect(22.6, 12, 5, 5, METAL_DARK, FINE) +
    line(12, 29, 14, 27, 1, '#c9cfcf'),
  machete: () =>
    pathEl('M 15 25 L 30 8 Q 34 6 33 11 L 18 28 Z', '#c9cfcf', BOLD) +
    line(18, 25, 30.5, 10.5, 0.8, METAL_DARK) +
    rect(6, 27, 11, 4.4, C.woodDark, BOLD).replace('<rect', '<rect transform="rotate(-48 11.5 29.2)"') +
    line(13.5, 23.5, 19.5, 29.5, 1.8, INK),
  sledge: () =>
    line(10, 32, 25, 14, 3.4, INK) +
    line(10, 32, 25, 14, 2, C.wood) +
    poly(
      [
        [19, 8],
        [30, 17],
        [34, 13],
        [23, 4],
      ],
      METAL_DARK,
      BOLD,
    ) +
    line(23, 6, 31, 14, 1, METAL),
  shock_baton: () =>
    line(10, 31, 28, 13, 5.2, INK) +
    line(10, 31, 28, 13, 3.4, '#3f4a52') +
    line(13, 26, 16, 29, 2, '#c07a3c') +
    line(17, 22, 20, 25, 2, '#c07a3c') +
    line(21, 18, 24, 21, 2, '#c07a3c') +
    pathEl('M 30 6 L 27 11 L 31 11 L 28 16', 'none', `stroke="#f2c66d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`),
  // ---------------------------------------------------------------- guns
  pipe_pistol: () =>
    rect(9, 13, 23, 6, METAL, BOLD) +
    line(11, 16, 30, 16, 0.8, METAL_DARK) +
    pathEl('M 11 19 L 18 19 L 16 31 L 9 31 Z', C.wood, BOLD) +
    pathEl('M 17 19 Q 19 25 22 19', 'none', FINE) +
    rect(29, 11, 2, 3, INK, 'stroke="none"'),
  hunting_rifle: () =>
    pathEl('M 4 26 L 13 22 L 16 24 L 36 13 L 37 15 L 17 27 L 9 31 Z', C.wood, BOLD) +
    line(16, 23.5, 37, 12, 2.4, INK) +
    rect(19, 14.5, 9, 3.4, '#3f4a52', FINE).replace('<rect', '<rect transform="rotate(-28 23.5 16.2)"') +
    line(17, 27, 18, 30, 1.2),
  crossbow: () =>
    line(20, 34, 20, 9, 4.4, INK) +
    line(20, 34, 20, 9, 2.8, C.wood) +
    pathEl('M 6 14 Q 20 4 34 14', 'none', `stroke="${INK}" stroke-width="3.4" stroke-linecap="round"`) +
    pathEl('M 6 14 Q 20 4 34 14', 'none', `stroke="${METAL}" stroke-width="1.8" stroke-linecap="round"`) +
    pathEl('M 6 14 L 20 21 L 34 14', 'none', 'stroke="#d8cfb8" stroke-width="0.9"') +
    line(20, 21, 20, 5, 1.2, '#5b3d2a') +
    poly(
      [
        [18.4, 6],
        [20, 2.5],
        [21.6, 6],
      ],
      METAL_DARK,
      FINE,
    ),
  scattergun: () =>
    rect(13, 11, 22, 4, METAL, BOLD) +
    rect(13, 15, 22, 4, METAL, BOLD) +
    pathEl('M 5 25 L 14 11 L 17 11 L 17 21 L 11 31 L 5 31 Z', C.wood, BOLD) +
    line(15, 20, 18, 25, 1.2),
  // ---------------------------------------------------------------- armor
  leather_jacket: () =>
    pathEl('M 12 8 L 17 6 L 20 10 L 23 6 L 28 8 L 33 14 L 31 30 L 27 30 L 27 33 L 13 33 L 13 30 L 9 30 L 7 14 Z', LEATHER, BOLD) +
    pathEl('M 17 6 L 20 16 L 23 6', 'none', FINE) +
    line(20, 16, 20, 33, 1, '#c9a46a') +
    line(13, 18, 13, 29, 0.8, '#5a3a24') +
    line(27, 18, 27, 29, 0.8, '#5a3a24'),
  scrap_vest: () =>
    pathEl('M 12 7 L 17 7 L 20 12 L 23 7 L 28 7 L 31 13 L 30 33 L 10 33 L 9 13 Z', '#6f6a60', BOLD) +
    rect(12, 15, 7, 7, '#a2a6a2', FINE) +
    rect(21, 14, 7, 8, '#8d9494', FINE) +
    rect(12, 24, 16, 7, '#b0896a', FINE) +
    circle(13.5, 16.5, 0.6, INK, 'stroke="none"') +
    circle(26.5, 15.5, 0.6, INK, 'stroke="none"') +
    circle(13.5, 29.5, 0.6, INK, 'stroke="none"') +
    circle(26.5, 29.5, 0.6, INK, 'stroke="none"'),
  riot_gear: () =>
    pathEl('M 8 21 Q 8 6 20 6 Q 32 6 32 21 L 32 25 L 8 25 Z', '#3f4a52', BOLD) +
    pathEl('M 10 16 L 30 16 L 30 26 Q 20 30 10 26 Z', '#9fb7b0', BOLD) +
    line(12, 18, 17, 24, 1, '#d9e6e2') +
    rect(15, 29, 10, 4, '#3f4a52', FINE),
  hazmat_suit: () =>
    pathEl('M 8 34 L 8 20 Q 8 5 20 5 Q 32 5 32 20 L 32 34 Z', '#c9a83e', BOLD) +
    ellipse(20, 17, 8, 7, '#9fb7b0', BOLD) +
    circle(20, 28, 4, '#3a302a', FINE) +
    circle(20, 28, 1.6, METAL, FINE) +
    line(15, 14, 18, 12, 1, '#d9e6e2'),
  // ---------------------------------------------------------------- the head (3.31.0)
  bandana: () =>
    pathEl('M 6 16 Q 20 9 34 16 L 31 25 Q 20 31 9 25 Z', '#9e3b2e', BOLD) +
    pathEl('M 31 18 L 37 15 L 36 21 L 34 22 Z', '#9e3b2e', FINE) +
    circle(14, 19, 1, '#efe2c4', 'stroke="none"') +
    circle(20, 17, 1, '#efe2c4', 'stroke="none"') +
    circle(26, 19, 1, '#efe2c4', 'stroke="none"') +
    circle(17, 24, 1, '#efe2c4', 'stroke="none"') +
    circle(23, 24, 1, '#efe2c4', 'stroke="none"'),
  goggles: () =>
    pathEl('M 4 20 Q 20 12 36 20', 'none', `stroke="${INK}" stroke-width="4.4" stroke-linecap="round"`) +
    pathEl('M 4 20 Q 20 12 36 20', 'none', `stroke="${LEATHER}" stroke-width="2.6" stroke-linecap="round"`) +
    circle(13, 21, 6.4, '#3a3d3f', BOLD) +
    circle(27, 21, 6.4, '#3a3d3f', BOLD) +
    circle(13, 21, 4, '#86aaa3', FINE) +
    circle(27, 21, 4, '#86aaa3', FINE) +
    line(11, 19, 13, 18, 1, '#d9e6e2') +
    line(25, 19, 27, 18, 1, '#d9e6e2'),
  cowboy_hat: () =>
    pathEl('M 3 25 Q 20 31 37 25 Q 34 29 20 30 Q 6 29 3 25 Z', '#8a5a34', BOLD) +
    pathEl('M 11 25 L 12 13 Q 16 9 20 12 Q 24 9 28 13 L 29 25 Q 20 28 11 25 Z', '#8a5a34', BOLD) +
    pathEl('M 11.5 21 Q 20 24 28.5 21 L 28.8 24 Q 20 27 11.2 24 Z', '#3a2a20', FINE),
  wool_cap: () =>
    pathEl('M 8 27 Q 7 9 20 8 Q 33 9 32 27 Z', '#5f7a52', BOLD) +
    rect(7, 24, 26, 7, '#4a6141', BOLD) +
    line(12, 25, 12, 30, 1, '#33452c') +
    line(17, 25, 17, 30, 1, '#33452c') +
    line(23, 25, 23, 30, 1, '#33452c') +
    line(28, 25, 28, 30, 1, '#33452c') +
    circle(20, 7, 3, '#c9a23f', FINE),
  hard_hat: () =>
    pathEl('M 9 26 Q 9 10 20 9 Q 31 10 31 26 Z', '#e0b13a', BOLD) +
    pathEl('M 4 26 L 36 26 L 35 30 L 5 30 Z', '#e0b13a', BOLD) +
    pathEl('M 17 10 L 17 26 M 23 10 L 23 26', 'none', `stroke="#b88d24" stroke-width="1.2"`) +
    line(12, 16, 14, 13, 1, '#f5dc96'),
  headlamp: () =>
    pathEl('M 4 24 Q 20 15 36 24', 'none', `stroke="${INK}" stroke-width="4.4" stroke-linecap="round"`) +
    pathEl('M 4 24 Q 20 15 36 24', 'none', `stroke="#3f4a52" stroke-width="2.6" stroke-linecap="round"`) +
    rect(13, 15, 14, 11, '#3f4a52', BOLD) +
    circle(20, 20.5, 4, '#f2e6a8', FINE) +
    pathEl('M 20 9 L 20 5 M 13 10 L 10 7 M 27 10 L 30 7', 'none', `stroke="#c9a23f" stroke-width="1.4" stroke-linecap="round"`),
  gas_mask: () =>
    pathEl('M 9 13 Q 20 5 31 13 L 31 23 Q 28 33 20 34 Q 12 33 9 23 Z', '#4f5446', BOLD) +
    circle(14.5, 17, 4, '#9fb7b0', BOLD) +
    circle(25.5, 17, 4, '#9fb7b0', BOLD) +
    circle(20, 29, 4.6, METAL_DARK, BOLD) +
    circle(20, 29, 2, METAL, FINE) +
    line(13, 15.5, 14.5, 14.5, 1, '#d9e6e2') +
    line(24, 15.5, 25.5, 14.5, 1, '#d9e6e2'),
  // ---------------------------------------------------------------- the specials (3.32.0)
  motorcycle_helmet: () =>
    pathEl('M 7 30 Q 5 6 20 6 Q 35 6 33 30 L 26 31 L 26 19 Q 20 15 14 19 L 14 31 Z', '#2f3336', BOLD) +
    pathEl('M 14 19 Q 20 15 26 19', 'none', `stroke="#9aa2a2" stroke-width="1.6"`) +
    line(11, 14, 15, 9, 1.4, '#7d8586'),
  conductors_greatcoat: () =>
    pathEl('M 12 6 L 28 6 L 33 13 L 32 35 L 8 35 L 7 13 Z', '#2f3a4a', BOLD) +
    pathEl('M 17 6 L 20 15 L 23 6', 'none', FINE) +
    line(20, 15, 20, 35, 1, INK) +
    circle(17, 19, 1.1, '#c9a23f', FINE) + circle(17, 25, 1.1, '#c9a23f', FINE) + circle(17, 31, 1.1, '#c9a23f', FINE),
  spike_maul: () =>
    line(9, 33, 23, 15, 3.4, INK) + line(9, 33, 23, 15, 2, C.wood) +
    pathEl('M 16 9 L 32 21 L 34 18 L 19 6 Z', METAL_DARK, BOLD) +
    pathEl('M 32 21 L 36 25 L 35 18 Z', METAL, FINE),
  dog_whistle: () =>
    pathEl('M 10 22 L 28 14 L 31 19 L 13 27 Z', '#c9cfcf', BOLD) +
    rect(9, 21, 4, 5, '#c9cfcf', FINE).replace('<rect', '<rect transform="rotate(-24 11 23.5)"') +
    pathEl('M 30 16 Q 34 9 29 6 Q 24 5 25 10', 'none', `stroke="#9aa2a2" stroke-width="1.2"`),
  revolver: () =>
    rect(10, 13, 22, 4.6, METAL, BOLD) +
    ellipse(17, 18.5, 5, 4.2, METAL_DARK, BOLD) +
    pathEl('M 11 20 L 17 20 L 14 32 L 7 32 Z', '#6b3f24', BOLD) +
    pathEl('M 16 22 Q 19 26 21 21', 'none', FINE),
  kevlar_vest: () =>
    pathEl('M 10 7 L 16 7 Q 20 11 24 7 L 30 7 L 32 33 L 8 33 Z', '#3a3d3f', BOLD) +
    rect(13, 15, 14, 12, '#4f5446', FINE) +
    line(13, 20, 27, 20, 1, '#2b2c2d'),
  straw_hat: () =>
    pathEl('M 3 25 Q 20 31 37 25 Q 34 29 20 30 Q 6 29 3 25 Z', '#d8b86a', BOLD) +
    pathEl('M 11 25 L 12 14 Q 20 9 28 14 L 29 25 Q 20 28 11 25 Z', '#d8b86a', BOLD) +
    pathEl('M 11.5 21 Q 20 24 28.5 21 L 28.8 24 Q 20 27 11.2 24 Z', '#9e3b2e', FINE) +
    line(15, 13, 16, 22, 0.6, '#b8974a') + line(24, 13, 23, 22, 0.6, '#b8974a'),
  pitchfork: () =>
    line(8, 35, 26, 13, 2.6, INK) + line(8, 35, 26, 13, 1.4, C.wood) +
    pathEl('M 22 14 L 30 22 M 23 9 L 35 21 M 26 6 L 34 14 M 21 12 L 32 5', 'none', `stroke="${METAL_DARK}" stroke-width="1.8" stroke-linecap="round"`),
  bolt_action_rifle: () =>
    pathEl('M 4 26 L 13 22 L 16 24 L 36 13 L 37 15 L 17 27 L 9 31 Z', '#5a3a22', BOLD) +
    line(16, 22, 36, 11, 2.4, METAL_DARK) +
    line(21, 17, 23, 13, 1.6, METAL) + circle(23, 12.5, 1.2, METAL, FINE),
  master_keys: () =>
    circle(14, 14, 7, 'none', `stroke="${INK}" stroke-width="2.4"`) +
    circle(14, 14, 7, 'none', `stroke="#c9a23f" stroke-width="1.2"`) +
    pathEl('M 18 19 L 30 31 L 28 33 L 26 31 L 24 33 L 17 22', '#c9cfcf', FINE) +
    pathEl('M 11 20 L 9 34 L 12 34 L 12 31 L 14 31 L 14 21', '#c9a23f', FINE),
  rubber_waders: () =>
    pathEl('M 10 5 L 30 5 L 30 20 L 27 33 L 21 33 L 20 22 L 19 33 L 13 33 L 10 20 Z', '#3f5a3a', BOLD) +
    line(12, 5, 12, 2, 1.4, INK) + line(28, 5, 28, 2, 1.4, INK) +
    line(13, 30, 19, 30, 1, '#2b3a28') + line(21, 30, 27, 30, 1, '#2b3a28'),
  night_vision: () =>
    pathEl('M 4 18 Q 20 10 36 18', 'none', `stroke="${INK}" stroke-width="4"`) +
    rect(11, 15, 18, 9, '#3a3d3f', BOLD) +
    rect(13, 23, 5, 8, '#3a3d3f', BOLD) + rect(22, 23, 5, 8, '#3a3d3f', BOLD) +
    circle(15.5, 31, 2.2, '#8ccf7e', FINE) + circle(24.5, 31, 2.2, '#8ccf7e', FINE),
  pill_case: () =>
    rect(6, 13, 28, 14, '#c9cfcf', BOLD) +
    line(13, 13, 13, 27, 1, INK) + line(20, 13, 20, 27, 1, INK) + line(27, 13, 27, 27, 1, INK) +
    circle(9.5, 20, 1.6, '#e0b13a', FINE) + circle(16.5, 20, 1.6, '#c06a4a', FINE) + circle(23.5, 20, 1.6, '#efe2c4', FINE) + circle(30.5, 20, 1.6, '#86aaa3', FINE),
  riot_shotgun: () =>
    rect(5, 14, 30, 4.4, '#2f3336', BOLD) +
    rect(12, 18.4, 10, 3.4, '#4f5446', FINE) +
    pathEl('M 5 16 L 2 16 L 2 24 L 6 22', 'none', `stroke="${INK}" stroke-width="1.8"`) +
    pathEl('M 14 18.4 L 12 30 L 7 30 L 9 18.4 Z', '#2f3336', BOLD),
  goalie_pads: () =>
    pathEl('M 9 6 L 31 6 L 33 22 L 28 34 L 12 34 L 7 22 Z', '#d9d2c0', BOLD) +
    pathEl('M 9 14 L 31 14 M 8 22 L 32 22', 'none', `stroke="#9e3b2e" stroke-width="2.2"`) +
    pathEl('M 17 26 L 20 30 L 23 26', 'none', FINE),
  last_broadcast: () =>
    rect(5, 10, 30, 20, '#3a3d3f', BOLD) +
    rect(9, 13, 22, 8, '#efe2c4', FINE) +
    circle(14, 24.5, 2.8, '#c9cfcf', FINE) + circle(26, 24.5, 2.8, '#c9cfcf', FINE) +
    line(11, 16, 27, 16, 0.8, '#9e3b2e'),
  field_radio: () =>
    rect(9, 13, 22, 21, '#4f5446', BOLD) +
    line(27, 13, 33, 3, 1.4, INK) +
    circle(15, 20, 3, '#3a3d3f', FINE) + rect(21, 17, 7, 4, '#9fb7b0', FINE) +
    line(13, 28, 27, 28, 1, '#2f3a2a') + line(13, 31, 27, 31, 1, '#2f3a2a'),
  scoped_rifle: () =>
    pathEl('M 4 28 L 13 24 L 16 26 L 36 15 L 37 17 L 17 29 L 9 33 Z', C.wood, BOLD) +
    rect(16, 13, 13, 4, '#2f3336', BOLD).replace('<rect', '<rect transform="rotate(-29 22.5 15)"') +
    circle(15.5, 18.5, 2.2, '#86aaa3', FINE),
  trauma_bag: () =>
    pathEl('M 6 14 L 34 14 L 34 33 L 6 33 Z', '#b2453a', BOLD) +
    pathEl('M 14 14 L 14 10 L 26 10 L 26 14', 'none', `stroke="${INK}" stroke-width="2"`) +
    rect(17.5, 18, 5, 12, '#efe8da', 'stroke="none"') + rect(14, 21.5, 12, 5, '#efe8da', 'stroke="none"'),
  lead_apron: () =>
    pathEl('M 12 5 L 28 5 L 33 12 L 31 35 L 9 35 L 7 12 Z', '#4a6a7a', BOLD) +
    pathEl('M 12 5 Q 20 12 28 5', 'none', FINE) +
    circle(20, 20, 5, '#e0b13a', FINE) + pathEl('M 20 20 L 20 15 M 20 20 L 24.3 22.5 M 20 20 L 15.7 22.5', 'none', `stroke="${INK}" stroke-width="1.6"`),
  saint_jude_medal: () =>
    pathEl('M 20 4 L 20 10', 'none', `stroke="${METAL_DARK}" stroke-width="1.4"`) +
    ellipse(20, 21, 9, 11, '#c9a23f', BOLD) +
    ellipse(20, 21, 6, 8, '#d9b85a', FINE) +
    circle(20, 17, 2.2, '#b08a2a', FINE) + pathEl('M 16 27 Q 20 21 24 27', 'none', `stroke="#b08a2a" stroke-width="1.4"`),
  valve_wrench: () =>
    line(9, 33, 28, 12, 3.4, INK) + line(9, 33, 28, 12, 2, '#b2453a') +
    pathEl('M 24 6 Q 34 4 35 13 L 30 13 Q 29 9 26 10 Z', METAL_DARK, BOLD) +
    pathEl('M 35 13 L 32 18 L 28 15', METAL_DARK, FINE),
  diving_mask: () =>
    pathEl('M 8 12 Q 20 6 32 12 L 32 26 Q 20 34 8 26 Z', '#3a3d3f', BOLD) +
    pathEl('M 11 14 Q 20 10 29 14 L 29 23 Q 20 29 11 23 Z', '#86aaa3', FINE) +
    rect(30, 20, 6, 10, '#e0b13a', FINE) +
    line(13, 16, 16, 14, 1, '#d9e6e2'),
  nail_gun: () =>
    pathEl('M 6 12 L 30 12 L 34 16 L 34 20 L 18 20 L 16 32 L 9 32 L 11 20 L 6 20 Z', '#e0b13a', BOLD) +
    rect(30, 16, 7, 2, METAL_DARK, FINE) +
    rect(10, 25, 7, 5, '#3a3d3f', FINE),
  compound_bow: () =>
    pathEl('M 12 4 Q 26 20 12 36', 'none', `stroke="${INK}" stroke-width="3"`) +
    pathEl('M 12 4 Q 26 20 12 36', 'none', `stroke="#3f4a52" stroke-width="1.6"`) +
    circle(12, 5, 2.4, METAL, FINE) + circle(12, 35, 2.4, METAL, FINE) +
    line(12, 5, 12, 35, 0.8, INK) +
    pathEl('M 8 20 L 36 20 M 33 17 L 36 20 L 33 23', 'none', `stroke="${C.wood}" stroke-width="1.4"`),
  swamp_rosary: () =>
    pathEl('M 20 6 Q 34 8 30 20 Q 27 27 20 26 Q 13 27 10 20 Q 6 8 20 6', 'none', `stroke="${INK}" stroke-width="0.8"`) +
    [[20, 6], [27, 8], [31, 14], [30, 20], [25, 25], [15, 25], [10, 20], [9, 14], [13, 8]].map(([x, y]) => circle(x!, y!, 1.8, '#6b7272', FINE)).join('') +
    pathEl('M 20 26 L 20 36 M 16 30 L 24 30', 'none', `stroke="${INK}" stroke-width="2.6"`) +
    pathEl('M 20 26 L 20 36 M 16 30 L 24 30', 'none', `stroke="#9aa2a2" stroke-width="1.2"`),
  gator_coat: () =>
    pathEl('M 12 5 L 28 5 L 33 12 L 32 35 L 8 35 L 7 12 Z', '#5a6a3a', BOLD) +
    pathEl('M 12 12 l 3 3 l 3 -3 l 3 3 l 3 -3 l 3 3 M 11 20 l 3 3 l 3 -3 l 3 3 l 3 -3 l 3 3 l 3 -3 M 11 28 l 3 3 l 3 -3 l 3 3 l 3 -3 l 3 3 l 3 -3', 'none', `stroke="#3f4a2a" stroke-width="1"`),
  service_rifle: () =>
    pathEl('M 3 25 L 11 21 L 13 24 L 35 13 L 36 15 L 15 26 L 7 30 Z', '#2f3336', BOLD) +
    rect(19, 19, 3.4, 9, '#2f3336', BOLD).replace('<rect', '<rect transform="rotate(-25 20.7 23.5)"') +
    pathEl('M 23 13 L 25 10 L 29 8', 'none', `stroke="${INK}" stroke-width="1.6"`) +
    line(31, 13, 34, 11, 1.4, METAL),
  mine_detector: () =>
    line(9, 6, 24, 28, 2.4, INK) + line(9, 6, 24, 28, 1.2, METAL) +
    ellipse(27, 31, 8, 3.4, '#3f4a52', BOLD) +
    rect(7, 10, 7, 6, '#e0b13a', FINE).replace('<rect', '<rect transform="rotate(-34 10.5 13)"') +
    pathEl('M 30 22 Q 33 19 33 15 M 33 24 Q 37 20 37 14', 'none', `stroke="#c9a23f" stroke-width="1.2"`),
  plate_carrier: () =>
    pathEl('M 10 6 L 16 6 Q 20 9 24 6 L 30 6 L 32 33 L 8 33 Z', '#6b6248', BOLD) +
    rect(12, 12, 16, 13, '#4f4a38', FINE) +
    rect(11, 27, 4, 5, '#4f4a38', FINE) + rect(18, 27, 4, 5, '#4f4a38', FINE) + rect(25, 27, 4, 5, '#4f4a38', FINE),
  red_hand_token: () =>
    pathEl('M 20 3 L 20 9', 'none', `stroke="${LEATHER}" stroke-width="1.6"`) +
    circle(20, 21, 11, '#d8c9a8', BOLD) +
    pathEl('M 16 29 L 15 19 Q 15 17 16.5 17 L 17 22 L 17.5 14 Q 19 13 19.5 14.5 L 20 21 L 21 13.5 Q 22.5 13 23 14.5 L 22.5 21 L 24 16 Q 25.5 15.8 25.5 17.5 L 24.5 26 Q 23 30 20 30 Z', '#9e2b22', FINE),
  katana: () =>
    pathEl('M 15 25 Q 26 15 35 4 Q 34 9 17 27 Z', '#dfe5e5', BOLD) +
    pathEl('M 12 24 L 18 30', 'none', `stroke="${INK}" stroke-width="3"`) +
    pathEl('M 12 24 L 18 30', 'none', `stroke="#c9a23f" stroke-width="1.6"`) +
    line(6, 34, 15, 27, 3.4, INK) + line(6, 34, 15, 27, 2, '#2b2c2d') +
    line(8, 32, 9.5, 30.5, 1, '#9e3b2e') + line(11, 29.6, 12.5, 28.2, 1, '#9e3b2e'),
  skull_helm: () =>
    pathEl('M 8 32 Q 6 9 20 9 Q 34 9 32 32 L 26 32 L 26 21 Q 20 17 14 21 L 14 32 Z', '#2f3336', BOLD) +
    pathEl('M 13 12 Q 4 10 2 3 Q 8 8 14 9 Z M 27 12 Q 36 10 38 3 Q 32 8 26 9 Z', '#e8dcc0', FINE) +
    pathEl('M 14 9 Q 20 6 26 9 L 24 19 Q 20 22 16 19 Z', '#e8dcc0', FINE) +
    circle(17.6, 12.5, 1.6, INK, 'stroke="none"') + circle(22.4, 12.5, 1.6, INK, 'stroke="none"'),
  lead_glass_visor: () =>
    pathEl('M 4 20 Q 20 12 36 20', 'none', `stroke="${INK}" stroke-width="4"`) +
    pathEl('M 7 14 Q 20 9 33 14 L 31 28 Q 20 32 9 28 Z', '#d9b23a', BOLD) +
    pathEl('M 10 17 Q 20 13 30 17', 'none', `stroke="#f2dc8a" stroke-width="1.4"`),
  shock_rifle: () =>
    pathEl('M 4 26 L 12 22 L 15 25 L 33 15 L 35 18 L 16 28 L 8 31 Z', '#3f4a52', BOLD) +
    [[18, 21], [22, 19], [26, 17], [30, 15]].map(([x, y]) => circle(x!, y!, 2, '#c07a3c', FINE)).join('') +
    pathEl('M 35 9 L 32 13 L 36 13 L 33 17', 'none', `stroke="#9fd8f2" stroke-width="1.6" stroke-linecap="round"`),
  bomb_suit: () =>
    pathEl('M 7 35 L 7 18 Q 7 5 20 5 Q 33 5 33 18 L 33 35 Z', '#4f5a3f', BOLD) +
    rect(11, 10, 18, 9, '#6b7d72', BOLD) +
    rect(12.5, 11.5, 15, 6, '#9fb7b0', FINE) +
    pathEl('M 7 24 L 33 24', 'none', `stroke="#3a4230" stroke-width="2"`),
  // ---------------------------------------------------------------- the elites' specials (3.33.0)
  track_bar: () =>
    line(6, 34, 31, 8, 3.6, INK) + line(6, 34, 31, 8, 2.2, '#5f6a70') +
    pathEl('M 29 5 L 36 7 L 33 12 Z', '#5f6a70', BOLD) + rect(9, 27, 5, 4, '#9e3b2e', FINE),
  mothers_tags: () =>
    pathEl('M 8 4 Q 20 22 32 4', 'none', `stroke="${METAL_DARK}" stroke-width="1.2" stroke-dasharray="1.5 1"`) +
    rect(11, 16, 11, 16, '#c9cfcf', BOLD).replace('<rect', '<rect rx="3"') +
    rect(18, 18, 11, 16, '#b8bfbf', BOLD).replace('<rect', '<rect rx="3"') +
    line(20.5, 23, 26.5, 23, 0.8, INK) + line(20.5, 26, 26.5, 26, 0.8, INK),
  meat_cleaver: () =>
    pathEl('M 8 8 L 30 8 L 32 22 L 10 24 Z', '#c9cfcf', BOLD) +
    pathEl('M 30 8 Q 37 8 36 14', 'none', `stroke="${METAL_DARK}" stroke-width="1.8"`) +
    line(16, 24, 12, 35, 3.6, INK) + line(16, 24, 12, 35, 2.2, C.wood) + circle(13, 12, 1.4, '#3a3d3f', FINE),
  subway_token: () =>
    circle(20, 20, 12, '#c9a23f', BOLD) + circle(20, 20, 8.5, '#d9b85a', FINE) +
    pathEl('M 16 16 L 24 16 M 20 16 L 20 25', 'none', `stroke="#9a7a2a" stroke-width="2.2"`),
  shell_vest: () =>
    pathEl('M 10 6 L 16 6 Q 20 10 24 6 L 30 6 L 32 33 L 8 33 Z', '#6b6a4a', BOLD) +
    pathEl('M 12 14 L 20 11 L 28 14 L 26 22 L 20 24 L 14 22 Z', '#8a8a5a', FINE) +
    pathEl('M 14 22 L 20 24 L 26 22 M 20 11 L 20 24', 'none', `stroke="#4f4f38" stroke-width="1"`),
  long_rifle: () =>
    pathEl('M 3 27 L 11 23 L 14 25 L 37 12 L 38 14 L 15 27 L 7 31 Z', '#3f4a52', BOLD) +
    rect(14, 12, 14, 4, '#2f3336', BOLD).replace('<rect', '<rect transform="rotate(-29 21 14)"') +
    line(25, 22, 22, 31, 1.2, INK) + line(25, 22, 28, 30, 1.2, INK),
  matrons_bag: () =>
    pathEl('M 6 15 Q 6 11 10 11 L 30 11 Q 34 11 34 15 L 34 33 L 6 33 Z', '#efe8da', BOLD) +
    pathEl('M 14 11 Q 14 5 20 5 Q 26 5 26 11', 'none', `stroke="${INK}" stroke-width="2"`) +
    rect(17.5, 17, 5, 12, '#b2453a', 'stroke="none"') + rect(14, 20.5, 12, 5, '#b2453a', 'stroke="none"'),
  wardens_plate: () =>
    pathEl('M 9 6 L 31 6 L 34 14 L 31 34 L 9 34 L 6 14 Z', '#3f4a52', BOLD) +
    pathEl('M 9 14 L 31 14', 'none', `stroke="#2f3336" stroke-width="1.6"`) +
    rect(13, 19, 14, 4, '#e0b13a', FINE) + circle(11, 10, 1, '#9aa2a2', FINE) + circle(29, 10, 1, '#9aa2a2', FINE),
  bog_hide: () =>
    pathEl('M 12 5 L 28 5 L 34 13 L 31 35 L 9 35 L 6 13 Z', '#3f4a2a', BOLD) +
    pathEl('M 11 14 q 3 -3 6 0 q 3 -3 6 0 q 3 -3 6 0 M 10 23 q 3 -3 6 0 q 3 -3 6 0 q 3 -3 6 0', 'none', `stroke="#5f6a3a" stroke-width="1.4"`),
  auto_shotgun: () =>
    rect(5, 13, 28, 5, '#4f5446', BOLD) + circle(18, 22, 5.5, '#3a3d3f', BOLD) +
    pathEl('M 9 18 L 6 30 L 11 30 L 13 18', '#4f5446', BOLD) + rect(33, 14, 3, 3, METAL_DARK, FINE),
  war_maul: () =>
    line(8, 34, 24, 14, 3.6, INK) + line(8, 34, 24, 14, 2.2, '#9e3b2e') +
    pathEl('M 18 6 L 33 18 L 28 24 L 13 12 Z', METAL_DARK, BOLD) +
    pathEl('M 20 5 L 22 2 L 24 7 M 33 15 L 37 14 L 34 19 M 26 11 L 30 8 M 23 19 L 26 22', 'none', `stroke="${METAL}" stroke-width="1.4"`),
  glass_suit: () =>
    pathEl('M 8 35 L 8 18 Q 8 5 20 5 Q 32 5 32 18 L 32 35 Z', '#d9dcd6', BOLD) +
    ellipse(20, 15, 8, 6, '#9fb7b0', BOLD) + line(16, 13, 19, 11, 1, '#e8f2f0') +
    rect(15, 25, 10, 5, '#e0b13a', FINE),
  // ---------------------------------------------------------------- specials that turn up anywhere (3.33.0)
  flight_jacket: () =>
    pathEl('M 12 7 L 28 7 L 34 14 L 32 34 L 8 34 L 6 14 Z', '#6b4a32', BOLD) +
    pathEl('M 12 7 L 16 15 L 20 11 L 24 15 L 28 7', '#e8dcc0', FINE) +
    line(20, 15, 20, 34, 1, INK) + circle(14, 22, 2.6, '#3f5a8a', FINE),
  fire_helmet: () =>
    pathEl('M 9 27 Q 9 9 20 9 Q 31 9 31 27 Z', '#b2453a', BOLD) +
    pathEl('M 3 27 L 37 27 Q 36 33 30 31 L 10 31 Q 4 33 3 27 Z', '#9e3b2e', BOLD) +
    pathEl('M 16 13 L 24 13 L 24 22 L 20 24 L 16 22 Z', '#c9a23f', FINE) + line(20, 9, 20, 13, 1.6, '#c9a23f'),
  bike_chain: () =>
    [[8, 30], [12, 25], [16, 20], [21, 16], [26, 12], [31, 8]].map(([x, y]) => ellipse(x!, y!, 3.2, 2.2, METAL, FINE).replace('<ellipse', `<ellipse transform="rotate(-40 ${x} ${y})"`)).join('') +
    rect(4, 30, 6, 6, '#2b2c2d', FINE),
  flare_pistol: () =>
    pathEl('M 7 12 L 30 12 Q 34 12 34 16 L 34 19 L 18 19 L 16 32 L 9 32 L 11 19 L 7 19 Z', '#e0773a', BOLD) +
    circle(34, 16, 3.4, '#2b2c2d', FINE) + pathEl('M 35 7 L 37 3 M 31 6 L 31 2', 'none', `stroke="#e0b13a" stroke-width="1.4"`),
  ghillie_suit: () =>
    pathEl('M 10 6 L 30 6 L 35 16 L 32 35 L 8 35 L 5 16 Z', '#5a6a3a', BOLD) +
    pathEl('M 8 14 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 M 7 24 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4 l 2 4 l 2 -4', 'none', `stroke="#8a9a5a" stroke-width="1.2"`),
  bowie_knife: () =>
    pathEl('M 14 22 L 34 5 Q 33 13 17 26 Z', '#dfe5e5', BOLD) +
    pathEl('M 11 20 L 18 27', 'none', `stroke="${INK}" stroke-width="3"`) + pathEl('M 11 20 L 18 27', 'none', `stroke="#c9a23f" stroke-width="1.6"`) +
    line(6, 35, 14, 25, 3.6, INK) + line(6, 35, 14, 25, 2.2, C.wood),
  pocket_watch: () =>
    pathEl('M 20 3 L 20 8', 'none', `stroke="${METAL_DARK}" stroke-width="1.4"`) + circle(20, 8, 2, METAL, FINE) +
    circle(20, 22, 12, '#c9cfcf', BOLD) + circle(20, 22, 9.5, '#efe8da', FINE) +
    pathEl('M 20 22 L 20 15 M 20 22 L 23 23', 'none', `stroke="${INK}" stroke-width="1.4"`),
  welding_mask: () =>
    pathEl('M 8 8 Q 20 3 32 8 L 32 30 Q 20 36 8 30 Z', '#3a3d3f', BOLD) +
    rect(12, 14, 16, 6, '#2b4a3a', BOLD) +
    pathEl('M 12 26 Q 16 22 18 27 Q 21 21 24 27 Q 26 23 28 26', 'none', `stroke="#e0773a" stroke-width="1.6"`),
  // ---------------------------------------------------------------- tools
  crowbar: () =>
    pathEl('M 9 33 L 27 10 Q 30 5 34 8 Q 35 11 32 12', 'none', `stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`) +
    pathEl('M 9 33 L 27 10 Q 30 5 34 8 Q 35 11 32 12', 'none', `stroke="#b2453a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`) +
    line(8, 34, 6, 32, 2.4, INK),
  geiger_counter: () =>
    rect(7, 13, 19, 18, '#c9a83e', BOLD) +
    circle(16.5, 21, 5, PAPER, FINE) +
    line(16.5, 21, 19.5, 18, 1.2, '#b2453a') +
    line(13, 21, 20, 21, 0.6, INK) +
    rect(10, 28, 4, 1.6, INK, 'stroke="none"') +
    pathEl('M 26 22 Q 32 22 33 14', 'none', FINE) +
    rect(30, 6, 5, 9, METAL_DARK, FINE),
  medkit: () =>
    rect(6, 11, 28, 21, '#efe8da', BOLD) +
    pathEl('M 15 11 L 15 8 L 25 8 L 25 11', 'none', BOLD) +
    rect(17.5, 15, 5, 13, '#b2453a', 'stroke="none"') +
    rect(13.5, 19, 13, 5, '#b2453a', 'stroke="none"'),
  binoculars: () =>
    rect(7, 14, 10, 17, '#3f4a52', BOLD) +
    rect(23, 14, 10, 17, '#3f4a52', BOLD) +
    rect(16, 17, 8, 6, METAL_DARK, FINE) +
    rect(8, 9, 8, 6, '#5b6670', FINE) +
    rect(24, 9, 8, 6, '#5b6670', FINE) +
    circle(12, 31, 3.4, '#9fb7b0', FINE) +
    circle(28, 31, 3.4, '#9fb7b0', FINE),
  lockpicks: () =>
    rect(6, 18, 28, 13, LEATHER, BOLD) +
    line(11, 18, 11, 6, 1.4, METAL) +
    pathEl('M 11 6 L 13 7', 'none', `stroke="${METAL}" stroke-width="1.4"`) +
    line(16, 18, 16, 8, 1.4, METAL) +
    pathEl('M 16 8 L 17.5 6.5 L 18.5 8', 'none', `stroke="${METAL}" stroke-width="1.2"`) +
    line(21, 18, 21, 5, 1.4, METAL) +
    line(26, 18, 26, 9, 1.4, METAL) +
    pathEl('M 26 9 Q 28 9 27 11', 'none', `stroke="${METAL}" stroke-width="1.2"`) +
    line(6, 25, 34, 25, 0.8, '#5a3a24'),
  multitool: () =>
    line(20, 20, 9, 7, 2.4, METAL) +
    line(20, 20, 20, 5, 2.4, METAL) +
    line(20, 20, 31, 8, 2.4, METAL) +
    rect(12, 19, 16, 14, '#b2453a', BOLD) +
    circle(20, 23, 1.2, '#efe8da', 'stroke="none"') +
    rect(19.4, 25, 1.2, 4, '#efe8da', 'stroke="none"') +
    rect(17, 27, 6, 1.2, '#efe8da', 'stroke="none"'),
  // ---------------------------------------------------------------- trinkets
  lucky_coin: () =>
    circle(20, 20, 12, '#d8b66c', BOLD) +
    circle(20, 20, 9, 'none', FINE) +
    poly(
      [
        [20, 13.5],
        [21.8, 18.4],
        [26.8, 18.4],
        [22.8, 21.5],
        [24.3, 26.4],
        [20, 23.4],
        [15.7, 26.4],
        [17.2, 21.5],
        [13.2, 18.4],
        [18.2, 18.4],
      ],
      '#b0893e',
      FINE,
    ),
  old_photo: () =>
    `<g transform="rotate(-6 20 20)">` +
    rect(8, 9, 24, 22, '#f3ecdc', BOLD) +
    rect(11, 12, 18, 13, '#b7a98a', FINE) +
    circle(17, 17, 2.2, '#8b7b61', 'stroke="none"') +
    rect(15, 19.5, 4, 5.5, '#8b7b61', 'stroke="none"') +
    circle(23, 17.5, 2, '#8b7b61', 'stroke="none"') +
    rect(21.2, 19.6, 3.6, 5.4, '#8b7b61', 'stroke="none"') +
    rect(15, 7, 10, 4, 'rgba(230,220,180,0.75)', 'stroke="none"') +
    '</g>',
  dog_tags: () =>
    pathEl('M 10 6 Q 20 22 30 6', 'none', `stroke="${METAL_DARK}" stroke-width="1" stroke-dasharray="1.2 1"`) +
    `<g transform="rotate(-12 16 24)">${rect(11, 17, 10, 15, METAL, BOLD)}${line(13, 22, 19, 22, 0.7)}${line(13, 25, 18, 25, 0.7)}${circle(16, 19.2, 0.9, PAPER, FINE)}</g>` +
    `<g transform="rotate(10 24 25)">${rect(19, 18, 10, 15, '#b6bcbc', BOLD)}${line(21, 23, 27, 23, 0.7)}${line(21, 26, 26, 26, 0.7)}${circle(24, 20.2, 0.9, PAPER, FINE)}</g>`,
  music_box: () =>
    rect(8, 15, 22, 15, C.wood, BOLD) +
    pathEl('M 8 15 L 12 10 L 34 10 L 30 15 Z', '#a07a52', BOLD) +
    pathEl('M 30 15 L 34 10 L 34 25 L 30 30 Z', C.woodDark, BOLD) +
    line(12, 21, 26, 21, 0.8, '#d8b66c') +
    line(32, 18, 36, 18, 1.2) +
    line(36, 18, 36, 22, 1.2) +
    circle(36, 22.5, 1.2, '#d8b66c', FINE),
  rabbits_foot: () =>
    pathEl('M 20 4 L 20 10', 'none', `stroke="${METAL_DARK}" stroke-width="1.2"`) +
    circle(20, 11, 1.6, 'none', `stroke="${METAL}" stroke-width="1.2"`) +
    pathEl('M 15 14 Q 20 11 25 14 L 26 26 Q 27 33 20 34 Q 13 33 14 26 Z', '#ddd3bd', BOLD) +
    pathEl('M 16 27 Q 20 30 24 27', 'none', FINE) +
    ellipse(16.5, 32.2, 2, 1.4, '#cfc4ab', FINE) +
    ellipse(20, 33.2, 2, 1.4, '#cfc4ab', FINE) +
    ellipse(23.5, 32.2, 2, 1.4, '#cfc4ab', FINE) +
    line(17, 18, 18, 23, 0.7, '#b7a98a') +
    line(23, 18, 22, 23, 0.7, '#b7a98a'),
};

/** A placeholder for an empty slot: the slot's outline, dashed. */
const EMPTY = rect(8, 8, 24, 24, 'none', `stroke="${INK}" stroke-width="1" stroke-dasharray="2 2" opacity="0.4"`);

/** The marks of an item's quality, over its drawing. */
function qualityMarks(quality: Quality | undefined): string {
  if (quality === 'rusty') {
    let out = '';
    for (const [x, y, r] of [
      [13, 23, 2.4],
      [24, 14, 1.8],
      [27, 27, 2],
      [17, 11, 1.2],
      [9, 15, 1.4],
    ] as const) out += circle(x, y, r, '#a8603f', 'stroke="none" opacity="0.55"');
    return out;
  }
  const stars = quality === 'solid' ? 1 : quality === 'prime' ? 2 : quality === 'relic' ? 3 : 0;
  let out = '';
  for (let i = 0; i < stars; i++) {
    const cx = 34 - i * 5.4;
    const cy = 5.5;
    out += poly(
      Array.from({ length: 10 }, (_, k): [number, number] => {
        const a = (Math.PI / 5) * k - Math.PI / 2;
        const r = k % 2 === 0 ? 2.6 : 1.1;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      }),
      quality === 'relic' ? '#f2c66d' : '#a64d27',
      'stroke="#2b2420" stroke-width="0.6" stroke-linejoin="round"',
    );
  }
  return out;
}

/** An item's icon as an SVG document: the paper tile, the drawing, its quality. An unknown id draws an empty slot. */
export function itemIconSvg(defId: string | undefined, quality?: Quality, label = ''): string {
  const draw = defId ? ITEM_DRAWINGS[defId] : undefined;
  const relic = quality === 'relic';
  const tile = `<rect x="0.75" y="0.75" width="38.5" height="38.5" rx="5" fill="${PAPER}" stroke="${relic ? '#c9a43e' : PAPER_EDGE}" stroke-width="${relic ? 1.8 : 1}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" class="item-icon"${label ? ` role="img" aria-label="${label.replace(/"/g, '&quot;')}"` : ' aria-hidden="true"'}>` +
    tile +
    (draw ? draw() : EMPTY) +
    (draw ? qualityMarks(quality) : '') +
    '</svg>'
  );
}
