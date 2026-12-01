import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { openGame } from '../engine/test-utils.ts';
import { mapSmokeAt, omenOf } from './omen-view.ts';
import { yardModel } from './yard-view.ts';

describe('signs of trouble on the way (3.18.0)', () => {
  test('smoke before raiders, the Vultures’ smoke and feathers before them; nothing for a fever, nor with nothing coming', () => {
    const state = openGame('omen');
    assert.equal(omenOf(state), undefined);
    state.storyteller = { next: 9, kind: 'raiders', warned: 7, count: 0 };
    assert.equal(omenOf(state), 'smoke');
    assert.equal(yardModel(state, 12).omen, 'smoke');
    state.storyteller.kind = 'vultures';
    assert.equal(yardModel(state, 12).omen, 'vultures');
    state.storyteller.kind = 'fever';
    assert.equal(omenOf(state), undefined);
    assert.equal(yardModel(state, 12).omen, undefined);
    assert.notDeepEqual(mapSmokeAt({ x: 50, y: 50 }, 'smoke'), mapSmokeAt({ x: 50, y: 50 }, 'vultures'));
  });
});
