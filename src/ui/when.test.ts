import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { byText, whenText } from './dilemma-view.ts';

describe('times in words', () => {
  const now = new Date(2026, 11, 3, 10, 0).getTime();
  const at = (days: number, h = 21, m = 40): number => new Date(2026, 11, 3 + days, h, m).getTime();

  test('after a verb: "comes in 2 days, at ..."', () => {
    assert.match(whenText(at(2), now), /^in 2 days, at /);
  });

  test('after "by", "till", "until" or "before" (3.34.2): a moment, never "in 2 days"', () => {
    assert.doesNotMatch(byText(at(0), now), /tomorrow|in |day/);
    assert.match(byText(at(1), now), /^tomorrow, /);
    // 3 December 2026 is a Thursday.
    assert.match(byText(at(2), now), /^Saturday, /);
    assert.match(byText(at(6), now), /^Wednesday, /);
    assert.match(byText(at(9), now), /^Dec 12, /);
  });
});
