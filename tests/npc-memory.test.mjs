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

test('NPC memory retains proximity hysteresis across frames', () => {
  const memory = createNpcMemory();
  assert.equal(memory.updateProximity(2.9).retreating, true);
  assert.equal(memory.updateProximity(3.7).retreating, true);
  assert.equal(memory.updateProximity(4.2).retreating, false);
});

test('NPC memory holds the last visible player bearing briefly, then expires it', () => {
  const memory = createNpcMemory();
  const visible = memory.updateTracking({
    dx: 2, dz: 4, distance: Math.hypot(2, 4), currentBodyYaw: 0, relativeBearing: 0.46, time: 1000
  });
  const behind = memory.updateTracking({
    dx: 0, dz: -4, distance: 4, currentBodyYaw: 0, relativeBearing: Math.PI, time: 1500
  });
  const expired = memory.updateTracking({
    dx: 0, dz: -4, distance: 4, currentBodyYaw: 0, relativeBearing: Math.PI, time: 2600
  });
  assert.equal(visible.remembering, false);
  assert.equal(behind.remembering, true);
  assert.equal(expired.remembering, false);
});
