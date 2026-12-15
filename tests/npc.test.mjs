import test from 'node:test';
import assert from 'node:assert/strict';
import * as npc from '../src/npc.ts';
const { getNpcBehavior, shouldMaintainNpcGaze } = npc;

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

test('visitor proximity, tracking, and action reactions are removed', () => {
  for (const name of ['getNpcProximityBehavior', 'getNpcTrackingPose', 'getNpcRememberedTrackingPose', 'getNpcActionReaction']) {
    assert.equal(name in npc, false, `${name} should be removed`);
  }
});

test('NPC behavior helpers return finite values for invalid numeric input', () => {
  assert.equal(getNpcBehavior(NaN, false).avoidGaze, false);
  assert.equal(shouldMaintainNpcGaze(NaN, NaN), false);
});
