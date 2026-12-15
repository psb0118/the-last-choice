import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRoom, applyDailyRoomChanges } from '../src/room.ts';

function makeRoom() {
  const scene = new THREE.Scene();
  const colliders = [];
  const interactables = [];
  const room = createRoom(scene, colliders, interactables);
  return { scene, colliders, interactables, room };
}

test('bedroom and hallway scene creates the expected clue interactions', () => {
  const { scene, interactables } = makeRoom();
  const ids = new Set(interactables.map(item => item.id));
  for (const id of ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'bed', 'door', 'desk-drawer', 'archive-recorder', 'archive-files']) {
    assert.equal(ids.has(id), true, `missing interaction: ${id}`);
  }
  assert.ok(scene.getObjectByName('bed-frame'));
  assert.ok(scene.getObjectByName('desk'));
  assert.ok(scene.getObjectByName('mirror-frame'));
  assert.ok(scene.getObjectByName('desk-drawer'));
  assert.ok(scene.getObjectByName('desk-drawer-pull'));
  assert.ok(scene.getObjectByName('archive-floor'));
  assert.ok(scene.getObjectByName('archive-recorder'));
  assert.ok(scene.getObjectByName('archive-files'));
  assert.ok(scene.getObjectByName('drawer-paper'));
  assert.equal(scene.getObjectByName('drawer-paper').visible, false);
  assert.equal(interactables.some(item => item.id === 'drawer-paper'), true);
});

test('hallway exit door and its collider share the same center', () => {
  const { colliders, room } = makeRoom();
  assert.equal(room.doorPivot.position.z, -15.82);
  assert.equal(room.doorCollider.getCenter(new THREE.Vector3()).z, -15.82);
  assert.ok(colliders.includes(room.doorCollider));
  assert.equal(room.door.geometry.parameters.width, 2.16);
});

test('removed protruding wall slabs are not recreated in the bedroom', () => {
  const { scene } = makeRoom();
  assert.equal(scene.getObjectByName('plaster-patch-left'), undefined);
  assert.equal(scene.getObjectByName('plaster-patch-right'), undefined);
});

test('bed uses one collision footprint instead of stacked mattress and pillow boxes', () => {
  const { colliders } = makeRoom();
  const bedArea = colliders.filter(box =>
    box.min.x < -1 && box.max.x > -3.5 &&
    box.min.z < .9 && box.max.z > -2.3 &&
    box.min.y >= 0.05 && box.max.y < 1.1
  );
  assert.equal(bedArea.length, 1);
});


test('maintenance annex includes a targetable breaker switch and day-reactive props', () => {
  const { scene, interactables } = makeRoom();
  const breaker = interactables.find(item => item.id === 'maintenance-breaker');
  assert.ok(breaker);
  assert.ok(breaker.hitObjects?.includes(scene.getObjectByName('maintenance-breaker-switch')));
  assert.ok(scene.getObjectByName('maintenance-log'));
  assert.ok(scene.getObjectByName('maintenance-breaker-switch'));
  applyDailyRoomChanges(scene, 1);
  const earlyAngle = scene.getObjectByName('maintenance-breaker-switch').rotation.z;
  applyDailyRoomChanges(scene, 7);
  const laterAngle = scene.getObjectByName('maintenance-breaker-switch').rotation.z;
  assert.notEqual(earlyAngle, laterAngle);
});
