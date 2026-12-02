import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { GameState } from '../engine/index.ts';
import { openGame } from '../engine/test-utils.ts';
import { yardSvg } from '../scene/index.ts';
import { characterAtGate, characterChips, characterLine, characterName } from './character-view.ts';
import { yardModel } from './yard-view.ts';

const known = (open: number, mercy: number): GameState => {
  const state = openGame('cv');
  state.character = { open, mercy };
  return state;
};

describe('what kind of Depot, on screen (§9.14, 3.22.0)', () => {
  test('what the road says, in words', () => {
    assert.equal(characterLine(known(0, 0)), undefined);
    assert.equal(characterLine(known(50, 0)), 'Word on the road: the Depot takes in anyone who comes to the gate.');
    assert.equal(characterLine(known(0, -50)), 'Word on the road: nobody crosses the Depot twice.');
    assert.equal(characterLine(known(-50, 50)), 'Word on the road: the Depot keeps its gate shut to strangers, and spares those who come at it.');
    assert.equal(characterLine(known(50, -50)), 'Word on the road: the Depot takes in anyone who comes to the gate, and nobody crosses it twice.');
    assert.equal(characterName(known(-50, -50)), 'Wary and ruthless');
    assert.equal(characterName(known(10, 10)), undefined);
  });

  test('each end shows its good and its bad, and no numbers', () => {
    for (const [o, m] of [[60, 0], [-60, 0], [0, 60], [0, -60]] as const) {
      const [end] = characterChips(known(o, m));
      assert.ok(end!.chips.some((c) => c.tone === 'good') && end!.chips.some((c) => c.tone === 'bad'), end!.name);
      for (const c of end!.chips) assert.doesNotMatch(`${c.text} ${c.label}`, /\d/);
    }
  });

  test('at the gate: lanterns or stakes, and a banner', () => {
    assert.equal(characterAtGate(known(0, 0)), undefined);
    assert.deepEqual(characterAtGate(known(60, -60)), { gate: 'welcoming', banner: 'ruthless' });
    const svg = (o: number, m: number): string => {
      const state = known(o, m);
      return yardSvg(yardModel(state, 12), 0);
    };
    assert.match(svg(60, 0), /yard-lantern-glow/);
    assert.doesNotMatch(svg(60, 0), /yard-banner/);
    assert.match(svg(-60, 0), /fill="#8a6b45"/);
    assert.match(svg(0, 60), /class="yard-banner"[^>]*>[^]*#e8e0c8/);
    assert.match(svg(0, -60), /#7a2a1e/);
    assert.doesNotMatch(svg(0, 0), /yard-character/);
  });
});
