import test from 'node:test';
import assert from 'node:assert/strict';
import { getNpcBehavior, shouldMaintainNpcGaze, getNpcProximityBehavior, getNpcTrackingPose, getNpcRememberedTrackingPose, getNpcActionReaction } from '../src/npc.ts';

test('visitor gaze response remains restrained and evidence-aware', () => {
  assert.deepEqual(getNpcBehavior(900, false), { avoidGaze: false, evidenceCaution: false, gazeYawOffset: 0, distanceOffset: 0 });
  assert.equal(getNpcBehavior(2200, false).avoidGaze, true);
  assert.equal(getNpcBehavior(900, true).distanceOffset, 0.16);
});

test('visitor briefly maintains eye contact after the player looks away', () => {
  assert.equal(shouldMaintainNpcGaze(true, 5000), true);
  assert.equal(shouldMaintainNpcGaze(false, 700), true);
  assert.equal(shouldMaintainNpcGaze(false, 1050), false);
  assert.equal(shouldMaintainNpcGaze(false, -1), false);
});

test('visitor proximity uses hysteresis to avoid jitter', () => {
  assert.deepEqual(getNpcProximityBehavior(2.8, false), { retreating: true, retreatDistance: 0.78 });
  assert.deepEqual(getNpcProximityBehavior(3.7, true), { retreating: true, retreatDistance: 0.78 });
  assert.deepEqual(getNpcProximityBehavior(4.2, true), { retreating: false, retreatDistance: 0 });
  assert.equal(getNpcProximityBehavior(NaN, false).retreating, false);
});

test('visitor tracks nearby players with a restrained turning range', () => {
  const centered = getNpcTrackingPose(0, 4, 4);
  const left = getNpcTrackingPose(-3, 3, Math.hypot(3, 3));
  const right = getNpcTrackingPose(3, 3, Math.hypot(3, 3));
  assert.equal(centered.bodyYaw, 0);
  assert.ok(left.bodyYaw < 0 && right.bodyYaw > 0);
  assert.ok(Math.abs(left.bodyYaw) <= 0.82);
  assert.equal(getNpcTrackingPose(3, 10, 10.44).influence, 0);
});

test('visitor remembers the last visible bearing briefly when player moves behind', () => {
  const visible = getNpcRememberedTrackingPose(2, 4, 4.47, 0, 0, 0);
  const behind = getNpcRememberedTrackingPose(0, -4, 4, 0, visible.memoryYaw, 500);
  const expired = getNpcRememberedTrackingPose(0, -4, 4, 0, visible.memoryYaw, 1600);
  assert.equal(visible.remembering, false);
  assert.equal(behind.remembering, true);
  assert.equal(expired.remembering, false);
});

test('visitor physical reaction responds to sprint, stopping, and repeated inspection', () => {
  assert.ok(getNpcActionReaction(true, false, false, 0).distanceOffset > 0);
  assert.ok(getNpcActionReaction(false, true, false, 0).headTilt > 0);
  assert.ok(getNpcActionReaction(false, false, true, 4).distanceOffset > 0);
  assert.deepEqual(getNpcActionReaction(false, false, false, 0), { bodyTilt: 0, armTilt: 0, headTilt: 0, distanceOffset: 0 });
});

test('NPC behavior helpers return finite values for invalid numeric input', () => {
  const tracking = getNpcRememberedTrackingPose(NaN, Infinity, NaN, 0, 0, NaN);
  assert.ok(Object.values(tracking).filter(v => typeof v === 'number').every(Number.isFinite));
  assert.equal(getNpcBehavior(NaN, false).avoidGaze, false);
});
