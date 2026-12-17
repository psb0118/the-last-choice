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

test('E refreshes the target from the latest camera direction before reading it', async () => {
  const { registerGameInput } = await import('../src/input.ts');
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const listeners = {};
  const calls = [];
  const canvas = { addEventListener() {} };
  const target = { id: 'mirror' };
  globalThis.document = {
    pointerLockElement: canvas,
    addEventListener() {},
    exitPointerLock() {}
  };
  globalThis.window = {
    addEventListener(name, callback) { listeners[name] = callback; }
  };
  try {
    registerGameInput({
      canvas,
      camera: { rotation: { x: 0, y: 0 } },
      keys: new Set(),
      pitchLimit: 1,
      getState: () => ({ locked: true, gameActive: true, paused: false, inspecting: false, choosing: false }),
      setLocked() {},
      requestPointerLock() {},
      getCurrentTarget: () => { calls.push('read'); return target; },
      refreshCurrentTarget: () => { calls.push('refresh'); },
      getMouseSensitivity: () => 0.002,
      getActiveModal: () => 'none',
      hasBlockingPanelOpen: () => false,
      consumeIgnoreNextMouseDelta: () => false,
      setIgnoreNextMouseDelta() {},
      onInspect: value => calls.push(value === target ? 'inspect' : 'wrong-target'),
      onToggleNotebook() {},
      onPause() {},
      onResumeFromPointerLock() {},
      onCloseNotebook() {},
      onResetClock() {},
      onMouseDebug() {}
    });
    listeners.keydown({ code: 'KeyE', repeat: false, preventDefault() {} });
    assert.deepEqual(calls, ['refresh', 'read', 'inspect']);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
