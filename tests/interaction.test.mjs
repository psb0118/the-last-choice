import test from 'node:test';
import assert from 'node:assert/strict';
import { getInteractionRoute, isCorrectPuzzleCode, updateDailyChoice } from '../src/interaction.ts';

test('interaction action routes preserve special object behavior', () => {
  assert.equal(getInteractionRoute(undefined), 'inspect');
  assert.equal(getInteractionRoute('choice'), 'choice');
  assert.equal(getInteractionRoute('puzzle'), 'puzzle');
  assert.equal(getInteractionRoute('sleep'), 'sleep');
});

test('puzzle code comparison trims whitespace but rejects incorrect values', () => {
  assert.equal(isCorrectPuzzleCode('317'), true);
  assert.equal(isCorrectPuzzleCode(' 317 '), true);
  assert.equal(isCorrectPuzzleCode('371'), false);
  assert.equal(isCorrectPuzzleCode(''), false);
});

test('daily choice adds one score and records the selected value', () => {
  assert.deepEqual(updateDailyChoice([], 3, 'trust', 1, 2), { dailyChoices: ['3:trust'], trust: 2, doubt: 2, changed: true });
});

test('changing a daily choice reverses the old score before applying the new one', () => {
  assert.deepEqual(updateDailyChoice(['1:trust', '2:doubt'], 1, 'doubt', 3, 4), { dailyChoices: ['1:doubt', '2:doubt'], trust: 2, doubt: 5, changed: true });
});

test('reselecting the same daily choice is a no-op and does not mutate entries', () => {
  const entries = ['4:trust'];
  const result = updateDailyChoice(entries, 4, 'trust', 2, 0);
  assert.equal(result.changed, false);
  assert.equal(result.dailyChoices, entries);
  assert.deepEqual({ trust: result.trust, doubt: result.doubt }, { trust: 2, doubt: 0 });
});
