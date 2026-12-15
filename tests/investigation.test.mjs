import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE_CLUE_IDS, getCoreClueCount, isFirstCoreClueInspection } from '../src/investigation.ts';

test('first core clue is detected only before any core clue in this run', () => {
  assert.equal(isFirstCoreClueInspection('photo', []), true);
  assert.equal(isFirstCoreClueInspection('clock', ['photo']), false);
  assert.equal(isFirstCoreClueInspection('chair', []), false);
  assert.equal(isFirstCoreClueInspection('archive-files', ['chair']), true);
});

test('core clue count counts unique discovered IDs in the requested group', () => {
  assert.equal(getCoreClueCount(['photo', 'photo', 'clock', 'chair'], ['photo', 'clock', 'note']), 2);
  assert.equal(getCoreClueCount([], ['photo', 'clock']), 0);
});

test('core clue registry includes all eight final evidence items', () => {
  assert.equal(CORE_CLUE_IDS.length, 8);
  assert.deepEqual([...CORE_CLUE_IDS], ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files']);
});
