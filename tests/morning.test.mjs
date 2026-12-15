import test from 'node:test';
import assert from 'node:assert/strict';
import { getMorningChoice, hasMorningChoice, applyMorningChoice } from '../src/morning.ts';

test('morning choice lookup is scoped to the requested day and validates values', () => {
  const entries = ['1:trust', '2:doubt', '3:invalid'];
  assert.equal(getMorningChoice(entries, 1), 'trust');
  assert.equal(getMorningChoice(entries, 2), 'doubt');
  assert.equal(getMorningChoice(entries, 3), undefined);
  assert.equal(hasMorningChoice(entries, 1), true);
  assert.equal(hasMorningChoice(entries, 3), false);
});

test('morning choice updates score once and records the selected day', () => {
  assert.deepEqual(applyMorningChoice([], 3, 'trust', 1, 2), {
    dailyChoices: ['3:trust'], trust: 2, doubt: 2, changed: true
  });
});

test('changing a morning choice reverses only the old score before applying the new one', () => {
  assert.deepEqual(applyMorningChoice(['1:trust', '2:doubt'], 1, 'doubt', 3, 4), {
    dailyChoices: ['1:doubt', '2:doubt'], trust: 2, doubt: 5, changed: true
  });
});

test('reselecting the same choice is a no-op and preserves the original entries array', () => {
  const entries = ['4:trust'];
  const result = applyMorningChoice(entries, 4, 'trust', 2, 0);
  assert.equal(result.changed, false);
  assert.equal(result.dailyChoices, entries);
  assert.deepEqual({ trust: result.trust, doubt: result.doubt }, { trust: 2, doubt: 0 });
});
