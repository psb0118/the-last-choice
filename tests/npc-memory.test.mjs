import test from 'node:test';
import assert from 'node:assert/strict';
import { createNpcMemory } from '../src/npc-memory.ts';
import { getNpcBehavior, getNpcMoodBlend, shouldMaintainNpcGaze } from '../src/npc-behavior.ts';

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


test('NPC gaze thresholds use milliseconds and hold eye contact for exactly the intended window', () => {
  assert.equal(shouldMaintainNpcGaze(true, 999999), true);
  assert.equal(shouldMaintainNpcGaze(false, 1049), true);
  assert.equal(shouldMaintainNpcGaze(false, 1050), false);
  assert.equal(shouldMaintainNpcGaze(false, -1), false);
  assert.equal(shouldMaintainNpcGaze(false, Number.NaN), false);
});

test('NPC only avoids sustained gaze after 2200ms and releases avoidance after 1350ms', () => {
  const memory = createNpcMemory();
  const beforeThreshold = memory.updateGaze({
    isWatching: true, dt: 2.199, time: 2199, hasArchiveEvidence: false
  });
  assert.equal(beforeThreshold.behavior.avoidGaze, false);
  assert.equal(beforeThreshold.avoidingGaze, false);

  const threshold = memory.updateGaze({
    isWatching: true, dt: 0.001, time: 2200, hasArchiveEvidence: false
  });
  assert.equal(threshold.behavior.avoidGaze, true);
  assert.equal(threshold.avoidingGaze, true);

  const beforeRelease = memory.updateGaze({
    isWatching: false, dt: 0.001, time: 3549, hasArchiveEvidence: false
  });
  assert.equal(beforeRelease.avoidingGaze, true);

  const release = memory.updateGaze({
    isWatching: false, dt: 0.001, time: 3550, hasArchiveEvidence: false
  });
  assert.equal(release.avoidingGaze, false);
});

test('archive evidence changes NPC caution and distance without changing gaze threshold', () => {
  const ordinary = getNpcBehavior(2199, false);
  assert.equal(ordinary.evidenceCaution, false);
  assert.equal(ordinary.distanceOffset, 0);
  assert.equal(ordinary.avoidGaze, false);

  const evidence = getNpcBehavior(2199, true);
  assert.equal(evidence.evidenceCaution, true);
  assert.equal(evidence.distanceOffset, 0.16);
  assert.equal(evidence.avoidGaze, false);

  const sustained = getNpcBehavior(2200, true);
  assert.equal(sustained.avoidGaze, true);
  assert.equal(sustained.evidenceCaution, true);
  assert.equal(sustained.distanceOffset, 0.16);
});

test('NPC behavior remains stable for invalid gaze durations', () => {
  for (const duration of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const behavior = getNpcBehavior(duration, false);
    assert.equal(behavior.avoidGaze, false);
    assert.equal(behavior.gazeYawOffset, 0);
  }
});


test('NPC mood interpolation is stable across common frame rates', () => {
  const blendAtRate = (fps) => {
    const dt = 1 / fps;
    let remaining = 1;
    for (let frame = 0; frame < fps; frame += 1) {
      remaining *= 1 - getNpcMoodBlend(dt);
    }
    return 1 - remaining;
  };

  const at30 = blendAtRate(30);
  const at60 = blendAtRate(60);
  const at120 = blendAtRate(120);
  assert.ok(Math.abs(at30 - at60) < 1e-10);
  assert.ok(Math.abs(at60 - at120) < 1e-10);
});

test('NPC mood interpolation ignores invalid time and caps long frame gaps', () => {
  assert.equal(getNpcMoodBlend(0), 0);
  assert.equal(getNpcMoodBlend(-1), 0);
  assert.equal(getNpcMoodBlend(Number.NaN), 0);
  assert.equal(getNpcMoodBlend(Number.POSITIVE_INFINITY), 0);
  assert.equal(getNpcMoodBlend(0.25), getNpcMoodBlend(5));
  assert.ok(getNpcMoodBlend(1 / 60) > 0);
  assert.ok(getNpcMoodBlend(1 / 60) < 1);
});
