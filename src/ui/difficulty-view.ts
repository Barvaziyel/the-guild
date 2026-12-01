/**
 * How hard the game is (§9.13, 3.18.0): Gentle, Standard or Hard, picked on the title before a new game's opening and
 * changed in Settings. What each does is a row of pictures, from the storyteller's own numbers.
 */
import { CRISIS_GAP, CRISIS_SIZE, type GameDifficulty } from '../engine/index.ts';
import type { Chip } from './glyphs.ts';
import type { Choice } from './runs-view.ts';

/** Real days between crises, as a span: 8 game days are a real day. */
function realDays(d: GameDifficulty): string {
  const [lo, hi] = CRISIS_GAP[d];
  return `${Math.round(lo / 8)}–${Math.round(hi / 8)}`;
}

const NAMES: Record<GameDifficulty, string> = { gentle: 'Gentle', standard: 'Standard', hard: 'Hard' };

export function difficultyChoices(): Choice<GameDifficulty>[] {
  return (['gentle', 'standard', 'hard'] as const).map((d) => {
    const days = realDays(d);
    const size = CRISIS_SIZE[d];
    const chips: Chip[] = [
      d === 'gentle'
        ? { glyph: 'skull', text: 'none', tone: 'good', label: 'Nobody dies: a wound that would kill leaves a scar' }
        : { glyph: 'skull', text: 'can die', tone: 'bad', label: 'People can die' },
      { glyph: 'clock', text: `${days} days`, label: `Trouble every ${days.replace('–', ' to ')} real days`, ...(d === 'hard' ? { tone: 'bad' as const } : {}) },
      size < 1
        ? { glyph: 'swords', text: 'smaller', tone: 'good', label: 'Smaller raids' }
        : size > 1.2
          ? { glyph: 'swords', text: 'bigger', tone: 'bad', label: 'Bigger raids' }
          : { glyph: 'swords', text: 'as they come', label: 'Raids as big as the Depot draws' },
    ];
    return { id: d, name: NAMES[d], description: chips.map((c) => c.label).join('. ') + '.', chips };
  });
}
