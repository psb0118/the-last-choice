import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMouseLook, shouldPauseAfterPointerUnlock } from '../src/input.ts';

test('mouse look preserves horizontal sensitivity and clamps vertical pitch', () => {
  const rotation = { x: 0.2, y: 0.4 };
  applyMouseLook(rotation, 10, 100, 0.01, 0.5);
  assert.ok(Math.abs(rotation.y - 0.3) < 1e-12);
  assert.equal(rotation.x, -0.5);
});

test('mouse look supports both pitch limits without changing the opposite axis', () => {
  const rotation = { x: -0.4, y: -0.2 };
  applyMouseLook(rotation, -5, -20, 0.01, 0.6);
  assert.ok(Math.abs(rotation.y - -0.15) < 1e-12);
  assert.ok(Math.abs(rotation.x - -0.2) < 1e-12);
});

test('pointer unlock pauses active gameplay but not an existing modal or pause state', () => {
  assert.equal(shouldPauseAfterPointerUnlock(true, false, false), true);
  assert.equal(shouldPauseAfterPointerUnlock(true, true, false), false);
  assert.equal(shouldPauseAfterPointerUnlock(true, false, true), false);
  assert.equal(shouldPauseAfterPointerUnlock(false, false, false), false);
});
