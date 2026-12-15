import test from 'node:test';
import assert from 'node:assert/strict';
import { getPursuerExitReason, hasPursuerHideSucceeded, getPursuerAnimationPose } from '../src/chase.ts';

test('returning to the bedroom takes priority over chase timeout and distance', () => {
  assert.equal(getPursuerExitReason({ returnedToBedroom: true, distance: 0.1, elapsedMs: 12000, hideStartedAt: 0 }), 'escaped');
});

test('pursuer catches only at the existing distance and timeout thresholds', () => {
  assert.equal(getPursuerExitReason({ returnedToBedroom: false, distance: 0.91, elapsedMs: 1000, hideStartedAt: 0 }), 'caught');
  assert.equal(getPursuerExitReason({ returnedToBedroom: false, distance: 3, elapsedMs: 9001, hideStartedAt: 1 }), 'caught');
  assert.equal(getPursuerExitReason({ returnedToBedroom: false, distance: 3, elapsedMs: 3601, hideStartedAt: 0 }), 'caught');
  assert.equal(getPursuerExitReason({ returnedToBedroom: false, distance: 3, elapsedMs: 3600, hideStartedAt: 0 }), null);
});

test('hiding succeeds only while the player is actually hidden for the full duration', () => {
  assert.equal(hasPursuerHideSucceeded(true, 1250, 1250), true);
  assert.equal(hasPursuerHideSucceeded(true, 1249, 1250), false);
  assert.equal(hasPursuerHideSucceeded(false, 3000, 1250), false);
  assert.equal(hasPursuerHideSucceeded(true, Infinity, 1250), false);
});

test('pursuer animation keeps opposite limbs in opposing phases', () => {
  const pose = getPursuerAnimationPose(250, 1, 1, false, 1);
  assert.ok(Math.abs(pose.armSwing[0] + pose.armSwing[1]) < 1e-9);
  assert.ok(Math.abs(pose.legSwing[0] + pose.legSwing[1]) < 1e-9);
  assert.ok(pose.bodyBounce >= 0);
});

test('observed pursuer keeps a restrained head movement and finite pose values', () => {
  const pose = getPursuerAnimationPose(1200, 0.42, 1.3, true, -1);
  assert.ok(Math.abs(pose.headTarget) <= 0.035);
  assert.equal(pose.headTilt, 0.025);
  assert.ok(Object.values(pose).flat().every(Number.isFinite));
});

test('non-finite animation inputs fall back to safe finite values', () => {
  const pose = getPursuerAnimationPose(NaN, Infinity, NaN, false, Infinity);
  assert.ok(Object.values(pose).flat().every(Number.isFinite));
});
