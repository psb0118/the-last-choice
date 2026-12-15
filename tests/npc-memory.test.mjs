import test from 'node:test';
import assert from 'node:assert/strict';
import { createNpcMemory } from '../src/npc-memory.ts';

test('NPC memory remembers sustained gaze and briefly avoids direct eye contact', () => {
  const memory = createNpcMemory();
  const first = memory.updateGaze({ isWatching: true, dt: 2.2, time: 2200, hasArchiveEvidence: false });
  assert.equal(first.behavior.avoidGaze, true);
  assert.equal(first.avoidingGaze, true);
  const held = memory.updateGaze({ isWatching: false, dt: 0.1, time: 2300, hasArchiveEvidence: false });
  assert.equal(held.avoidingGaze, true);
  assert.equal(held.maintainingGaze, true);
  const expired = memory.updateGaze({ isWatching: false, dt: 1.4, time: 3700, hasArchiveEvidence: false });
  assert.equal(expired.avoidingGaze, false);
  assert.equal(expired.maintainingGaze, false);
});

test('NPC memory only exposes gaze memory and reset after cleanup', () => {
  const memory = createNpcMemory();
  assert.deepEqual(Object.keys(memory).sort(), ['reset', 'updateGaze']);
});

test('resetting NPC memory clears sustained gaze and avoidance state', () => {
  const memory = createNpcMemory();
  memory.updateGaze({ isWatching: true, dt: 2.2, time: 2200, hasArchiveEvidence: false });
  memory.reset();
  const afterReset = memory.updateGaze({ isWatching: false, dt: 0.1, time: 2300, hasArchiveEvidence: false });
  assert.equal(afterReset.avoidingGaze, false);
  assert.equal(afterReset.maintainingGaze, false);
  assert.equal(afterReset.behavior.avoidGaze, false);
});
