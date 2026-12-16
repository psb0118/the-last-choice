import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE_CLUE_IDS, getCoreClueCount, isFirstCoreClueInspection, canTriggerMirrorVisitor } from '../src/investigation.ts';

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

test('mirror description connects to recorder evidence only after it has been discovered', async () => {
  const { getMirrorEvidenceCopy } = await import('../src/investigation.ts');
  assert.equal(getMirrorEvidenceCopy([]), null);
  const linked = getMirrorEvidenceCopy(['archive-recorder']);
  assert.match(linked, /녹음기에서 들렸던 숨소리/);
  assert.match(linked, /이 방에 남아 있을까/);
  const main = await (await import('node:fs/promises')).readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /target\.id === 'mirror' \? getMirrorEvidenceCopy\(state\.inspected\)/);
});


test('mirror visitor is gated by recorder discovery, not by mirror inspection alone', () => {
  assert.equal(canTriggerMirrorVisitor([]), false);
  assert.equal(canTriggerMirrorVisitor(['mirror']), false);
  assert.equal(canTriggerMirrorVisitor(['archive-recorder']), true);
  assert.equal(canTriggerMirrorVisitor(['mirror', 'archive-recorder']), true);
});
