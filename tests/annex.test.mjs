import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createRoom } from '../src/room.ts';
import { createCollisionSystem } from '../src/collision.ts';
import { DAILY_MISSIONS } from '../src/campaign.ts';

test('maintenance annex is connected to the archive by a walkable doorway', () => {
  const scene = new Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);
  const collision = createCollisionSystem(
    colliders,
    { minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55 },
    0.28
  );

  for (const [x, z] of [[6.8, -12.1], [7.4, -12.1], [8.3, -12.1], [9.2, -12.1], [10.4, -12.1], [10.4, -12.7]]) {
    assert.equal(collision.canOccupy(x, z), true, `expected open route at ${x}, ${z}`);
  }
  assert.equal(collision.canOccupy(12.5, -12.1), false, 'maintenance east wall blocks the room boundary');
  assert.equal(collision.canOccupy(10.4, -14.7), false, 'maintenance back wall remains solid');
});

test('maintenance records are optional and do not alter campaign clue requirements', () => {
  const scene = new Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);

  for (const id of ['maintenance-log', 'maintenance-breaker']) {
    assert.ok(interactables.some(item => item.id === id), `missing optional interactable: ${id}`);
    assert.ok(scene.getObjectByName(id === 'maintenance-log' ? 'maintenance-log' : 'maintenance-breaker-panel'));
    assert.ok(DAILY_MISSIONS.every(mission => !mission.required.includes(id)));
  }
  const coreClues = ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'];
  assert.ok(coreClues.every(id => interactables.some(item => item.id === id)));
  assert.ok(DAILY_MISSIONS[9].required.every(id => coreClues.includes(id)));
});
