import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { findInteractableAncestor, isWithinInteractionRange, isRefreshDue } from '../src/targeting.ts';
import { createRoom } from '../src/room.ts';

test('target resolution recognizes a registered object through multiple child levels', () => {
  const root = new THREE.Group();
  const child = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  root.add(child);
  child.add(mesh);
  const target = { mesh: root, id: 'clock' };

  assert.equal(findInteractableAncestor(mesh, [target]), target);
});

test('target resolution ignores scene objects that do not belong to an interactable', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const target = { mesh: new THREE.Group(), id: 'photo' };

  assert.equal(findInteractableAncestor(wall, [target]), null);
});


test('target resolution recognizes separately registered pieces of one object', () => {
  const root = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const surface = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const target = { mesh: root, hitObjects: [frame, surface], id: 'mirror' };
  assert.equal(findInteractableAncestor(frame, [target]), target);
  assert.equal(findInteractableAncestor(surface, [target]), target);
});


test('photo and mirror decorative overlays remain part of their interactable targets', () => {
  const scene = new THREE.Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);

  const photo = interactables.find(item => item.id === 'photo');
  const mirror = interactables.find(item => item.id === 'mirror');
  assert.ok(photo);
  assert.ok(mirror);

  for (const name of ['photo-image', 'photo-inner-mat']) {
    const object = scene.getObjectByName(name);
    assert.ok(object, name + ' exists');
    assert.equal(findInteractableAncestor(object, interactables), photo);
  }
  for (const name of ['mirror-frame', 'mirror-inner-lip']) {
    const object = scene.getObjectByName(name);
    assert.ok(object, name + ' exists');
    assert.equal(findInteractableAncestor(object, interactables), mirror);
  }
  const pin = scene.children.find(object => object instanceof THREE.Mesh && object.geometry instanceof THREE.SphereGeometry && object.position.x < -2.7 && object.position.y < 1.1);
  assert.ok(pin, 'photo corner pin exists');
  assert.equal(findInteractableAncestor(pin, interactables), photo);
});


test('interaction range rejects distant, negative, and invalid ray distances', () => {
  assert.equal(isWithinInteractionRange(3.2), true);
  assert.equal(isWithinInteractionRange(3.21), false);
  assert.equal(isWithinInteractionRange(-0.1), false);
  assert.equal(isWithinInteractionRange(Number.NaN), false);
  assert.equal(isWithinInteractionRange(2.5, 2.4), false);
  assert.equal(isWithinInteractionRange(2.4, 2.4), true);
});

test('target refresh scheduler limits expensive targeting work to the configured cadence', () => {
  const interval = 1000 / 30;
  let nextRefreshAt = 0;
  let refreshCount = 0;
  for (let frame = 0; frame <= 60; frame++) {
    const now = frame * (1000 / 60);
    if (isRefreshDue(now, nextRefreshAt)) {
      refreshCount++;
      nextRefreshAt = now + interval;
    }
  }
  assert.equal(refreshCount, 31);
  assert.equal(isRefreshDue(100, 100), true);
  assert.equal(isRefreshDue(99, 100), false);
  assert.equal(isRefreshDue(Number.NaN, 0), false);
  assert.equal(isRefreshDue(1, Number.POSITIVE_INFINITY), false);
});

test('main throttles target raycasts and campaign HUD refresh independently', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /const TARGET_REFRESH_INTERVAL_MS = 1000 \/ 30/);
  assert.match(main, /const HUD_REFRESH_INTERVAL_MS = 250/);
  assert.match(main, /if \(!force && !isRefreshDue\(time, nextTargetRefreshAt\)\) return/);
  assert.match(main, /function updateTarget\(time: number, force = false\)/);
  assert.match(main, /if \(isRefreshDue\(time, nextHudRefreshAt\)\) \{\s*updateCampaignHud\(\)/);
  assert.match(main, /updateTarget\(time\)/);
});

test('E target refresh updates the camera world matrix before the fast-turn raycast', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /refreshCurrentTarget: \(\) => \{[^}]*camera\.updateMatrixWorld\(true\);\s*updateTarget\(performance\.now\(\), true\);\s*\}/);
});
