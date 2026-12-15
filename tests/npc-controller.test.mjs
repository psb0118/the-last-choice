import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNpcController } from '../src/npc.ts';

function fixture() {
  const outsideFigure = new THREE.Group();
  const figureBody = new THREE.Group();
  const figureArms = new THREE.Group();
  const figureHead = new THREE.Group();
  outsideFigure.add(figureBody, figureArms, figureHead);
  outsideFigure.position.set(0, 0, -5);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 30);
  camera.position.set(0, 1.65, 0);
  camera.lookAt(0, 1.65, -5);
  return { outsideFigure, figureBody, figureArms, figureHead, camera };
}

test('NPC controller smoothly applies story mood to the visitor transforms', () => {
  const parts = fixture();
  const controller = createNpcController({ ...parts, startX: 0, startZ: -5 });
  controller.setMood({ x: 0.2, z: -5.3, bodyTilt: 0.1, armTilt: -0.1, headYaw: 0.2, headTilt: -0.05 });
  controller.updateMood(1 / 30, 1000, true, false);
  assert.ok(parts.outsideFigure.position.x > 0);
  assert.ok(parts.outsideFigure.position.z < -5);
  assert.ok(parts.figureBody.rotation.z > 0);
  assert.ok(parts.figureArms.rotation.z < 0);
});

test('NPC controller leaves story pose untouched when the story panel is not visible', () => {
  const parts = fixture();
  const controller = createNpcController({ ...parts, startX: 0, startZ: -5 });
  controller.setMood({ x: 1, z: -6, bodyTilt: 0.2, armTilt: 0.1, headYaw: 0.3, headTilt: 0.1 });
  controller.updateMood(1 / 30, 1000, false, false);
  assert.equal(parts.outsideFigure.position.x, 0);
  assert.equal(parts.outsideFigure.position.z, -5);
  assert.equal(parts.figureBody.rotation.z, 0);
});

test('NPC controller updates proximity and tracking only while gameplay is active', () => {
  const parts = fixture();
  const controller = createNpcController({ ...parts, startX: 0, startZ: -5 });
  controller.updatePresence({ dt: 1 / 30, time: 1000, active: false, sprinting: false, stoppedRecently: false, inspectingRecently: false, repeatedInspections: 0 });
  assert.equal(parts.outsideFigure.position.z, -5);
  controller.updatePresence({ dt: 1 / 30, time: 1033, active: true, sprinting: true, stoppedRecently: false, inspectingRecently: false, repeatedInspections: 0 });
  assert.notEqual(parts.outsideFigure.position.z, -5);
});

test('NPC controller applies response beats to the current mood without resetting position', () => {
  const parts = fixture();
  const controller = createNpcController({ ...parts, startX: 0, startZ: -5 });
  controller.setMood({ x: 0.2, z: -5.3, bodyTilt: 0.1, armTilt: -0.1, headYaw: 0.2, headTilt: -0.05 });
  controller.adjustMood({ headYaw: 0.12, headTilt: -0.03, bodyTilt: 0.04 });
  controller.updateMood(1 / 30, 1000, true, false);
  assert.ok(parts.outsideFigure.position.x > 0);
  assert.ok(parts.figureBody.rotation.z > 0.1);
});
