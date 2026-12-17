import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMouseLook, canToggleNotebook, shouldPauseAfterPointerUnlock, shouldPauseFromEscape } from '../src/input.ts';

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

test('N toggles progress while playing and can close it after pointer lock is released', () => {
  assert.equal(canToggleNotebook(true, true, 'none'), true);
  assert.equal(canToggleNotebook(true, false, 'notebook'), true);
  assert.equal(canToggleNotebook(true, false, 'pause'), false);
  assert.equal(canToggleNotebook(false, true, 'none'), false);
});


test('Escape pauses only active gameplay and never overrides an existing modal or pause state', () => {
  assert.equal(shouldPauseFromEscape(true, false, 'none', false, false), true);
  assert.equal(shouldPauseFromEscape(true, true, 'none', false, false), false);
  assert.equal(shouldPauseFromEscape(true, false, 'pause', false, false), false);
  assert.equal(shouldPauseFromEscape(true, false, 'notebook', false, false), false);
  assert.equal(shouldPauseFromEscape(true, false, 'none', true, false), false);
  assert.equal(shouldPauseFromEscape(true, false, 'none', false, true), false);
  assert.equal(shouldPauseFromEscape(false, false, 'none', false, false), false);
});
