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

test('focus loss clears held movement keys, pauses once, and resets the frame clock', async () => {
  const { registerGameInput } = await import('../src/input.ts');
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const documentListeners = {};
  const windowListeners = {};
  const keys = new Set(['KeyW', 'ShiftLeft']);
  const state = { locked: true, gameActive: true, paused: false, inspecting: false, choosing: false };
  const calls = { pauses: 0, clockResets: 0, ignoreMouse: [] };
  const canvas = { addEventListener() {} };
  globalThis.document = {
    pointerLockElement: canvas,
    addEventListener(name, callback) { documentListeners[name] = callback; },
    exitPointerLock() {}
  };
  globalThis.window = {
    addEventListener(name, callback) { windowListeners[name] = callback; }
  };
  try {
    registerGameInput({
      canvas,
      camera: { rotation: { x: 0, y: 0 } },
      keys,
      pitchLimit: 1,
      getState: () => state,
      setLocked(value) { state.locked = value; },
      requestPointerLock() {},
      getCurrentTarget: () => null,
      refreshCurrentTarget() {},
      getMouseSensitivity: () => 0.002,
      getActiveModal: () => state.paused ? 'pause' : 'none',
      hasBlockingPanelOpen: () => state.paused,
      consumeIgnoreNextMouseDelta: () => false,
      setIgnoreNextMouseDelta(value) { calls.ignoreMouse.push(value); },
      onInspect() {},
      onToggleNotebook() {},
      onPause() { calls.pauses++; state.paused = true; },
      onResumeFromPointerLock() {},
      onCloseNotebook() {},
      onResetClock() { calls.clockResets++; },
      onMouseDebug() {}
    });

    windowListeners.blur();
    assert.equal(keys.size, 0, 'blur must release all held movement keys');
    assert.equal(calls.pauses, 1, 'blur must pause active gameplay');
    assert.equal(calls.clockResets, 1, 'blur must reset the frame clock');
    assert.equal(calls.ignoreMouse.at(-1), true, 'blur must discard the first mouse delta after focus returns');

    keys.add('KeyW');
    document.hidden = true;
    documentListeners.visibilitychange();
    assert.equal(keys.size, 0, 'hidden-tab transition must also clear held keys');
    assert.equal(calls.pauses, 1, 'visibility loss must not open a second pause over the existing pause panel');

    keys.add('KeyW');
    document.hidden = false;
    documentListeners.visibilitychange();
    assert.equal(keys.size, 1, 'returning to a visible tab must not synthesize or clear new key presses');
    assert.equal(calls.clockResets, 3, 'each focus transition must reset the frame clock');
    assert.equal(calls.ignoreMouse.at(-1), true);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
