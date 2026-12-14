import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { findInteractableAncestor } from '../src/targeting.ts';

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
