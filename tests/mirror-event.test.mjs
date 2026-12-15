import test from 'node:test';
import assert from 'node:assert/strict';
import { getMirrorEventFrame } from '../src/mirror-event.ts';

test('mirror visitor follows the recorded player position with the original 350ms delay', () => {
  const history = [
    { time: 1000, x: -1 },
    { time: 1200, x: 0 },
    { time: 1400, x: 1 }
  ];
  const frame = getMirrorEventFrame({
    time: 1550, cameraX: 0.5, cameraY: 1.65, cameraZ: -1,
    directionX: 0, directionY: 0, directionZ: -1, history
  });
  assert.equal(frame.targetX, 2.3);
});

test('mirror target position remains within the original wall bounds', () => {
  const base = { time: 2000, cameraY: 1.65, cameraZ: -1, directionX: 0, directionY: 0, directionZ: -1, history: [{ time: 1600, x: 100 }] };
  assert.equal(getMirrorEventFrame({ ...base, cameraX: -100 }).targetX, 2.92);
  assert.equal(getMirrorEventFrame({ ...base, cameraX: 100, history: [{ time: 1600, x: -100 }] }).targetX, 2.18);
});

test('mirror visitor is visible only within the original distance and facing thresholds', () => {
  const base = { time: 2000, cameraX: 2.55, cameraY: 1.65, cameraZ: -1, history: [] };
  assert.equal(getMirrorEventFrame({ ...base, directionX: 0, directionY: 0, directionZ: -1 }).visible, true);
  assert.equal(getMirrorEventFrame({ ...base, directionX: 0, directionY: 0, directionZ: 1 }).visible, false);
  assert.equal(getMirrorEventFrame({ ...base, cameraZ: 1, directionX: 0, directionZ: -1 }).visible, false);
});

test('mirror visitor falls back to the current player position when no delayed sample exists', () => {
  const frame = getMirrorEventFrame({
    time: 1000, cameraX: 0.5, cameraY: 1.65, cameraZ: -1,
    directionX: 0, directionY: 0, directionZ: -1, history: []
  });
  assert.equal(frame.targetX, 2.55);
});
