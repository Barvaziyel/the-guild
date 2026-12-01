import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { difficultyChoices } from './difficulty-view.ts';

describe('how hard the game is (3.18.0)', () => {
  test('Gentle, Standard, Hard: whether anyone dies, how often trouble comes in real days, how big the raids', () => {
    const [gentle, standard, hard] = difficultyChoices();
    assert.deepEqual([gentle!.name, standard!.name, hard!.name], ['Gentle', 'Standard', 'Hard']);
    assert.deepEqual(standard!.chips!.map((c) => c.text), ['can die', '3–5 days', 'as they come']);
    assert.deepEqual(gentle!.chips!.map((c) => c.text), ['none', '4–6 days', 'smaller']);
    assert.deepEqual(hard!.chips!.map((c) => c.text), ['can die', '2–4 days', 'bigger']);
    assert.match(standard!.description, /^People can die\. Trouble every 3 to 5 real days\./);
  });
});
