import test from 'node:test';
import assert from 'node:assert/strict';
import { getGazeBlinkPosition } from '../src/chase.ts';

test('gaze blink advances the pursuer by no more than the configured short step', () => {
  const next = getGazeBlinkPosition(0, 0, 0, -8);
  assert.equal(next.advance, 1.25);
  assert.equal(next.x, 0);
  assert.equal(next.z, -6.75);
});

test('gaze blink never moves the pursuer inside the minimum safety distance', () => {
  const next = getGazeBlinkPosition(0, 0, 0, -3);
  assert.ok(Math.hypot(next.x, next.z) >= 2.8 - 1e-9);
  assert.ok(next.advance <= 1.25);
});

test('gaze blink does not advance a pursuer already inside the safety distance', () => {
  const next = getGazeBlinkPosition(0, 0, 0, -2);
  assert.deepEqual(next, { x: 0, z: -2, advance: 0 });
});
