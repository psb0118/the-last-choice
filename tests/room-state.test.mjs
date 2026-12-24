import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { createRoom } from '../src/room.ts';
import { applyRoomState } from '../src/room-state.ts';

function makeScene() {
  const scene = new THREE.Scene();
  createRoom(scene, [], []);
  return scene;
}

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: expected ${expected}, got ${actual}`);
}

test('room state combines day, choice, repeated-inspection, and return layers', () => {
  const scene = makeScene();
  const state = { day: 9, inspectionCounts: { photo: 3, mirror: 3, note: 2 }, dailyChoices: ['1:trust', '2:trust'], roomReturnCount: 4 };
  applyRoomState(scene, state);
  const strength = 0.57;
  const traceScale = 0.7;
  close(scene.getObjectByName('photo-frame').rotation.z, -0.035 + 0.018 - 0.022 * traceScale * strength, 'photo combined offset');
  close(scene.getObjectByName('mirror-frame').position.x, 2.55 + 0.035 * traceScale * strength, 'mirror trace offset');
  close(scene.getObjectByName('note').rotation.z, 0.055, 'note day rotation');
  close(scene.getObjectByName('note').rotation.x, 0.055 * traceScale * 0.45, 'note inspection trace');
  close(scene.getObjectByName('paper-scrap-b').position.x, 1.55 - 4 * 0.012, 'room return paper offset');
  close(scene.getObjectByName('bedside-adapter').position.x, -2.98 + 4 * 0.012, 'room return adapter offset');
  assert.equal(scene.getObjectByName('memory-trace-photo').visible, true);
  assert.equal(scene.getObjectByName('memory-trace-mirror').visible, true);
});

test('reapplying the same saved room state is idempotent', () => {
  const scene = makeScene();
  const state = { day: 6, inspectionCounts: { clock: 4, 'desk-drawer': 3 }, dailyChoices: ['1:doubt', '2:trust'], roomReturnCount: 5 };
  applyRoomState(scene, state);
  const names = ['photo-frame', 'clock-hand', 'desk-drawer', 'paper-scrap-b', 'bedside-adapter', 'bedroom-ceiling-light'];
  const first = names.map(name => {
    const object = scene.getObjectByName(name);
    return { name, position: object.position.toArray(), rotation: object.rotation.toArray(), intensity: object.intensity };
  });
  applyRoomState(scene, state);
  const second = names.map(name => {
    const object = scene.getObjectByName(name);
    return { name, position: object.position.toArray(), rotation: object.rotation.toArray(), intensity: object.intensity };
  });
  assert.deepEqual(second, first);
});

test('room state defaults missing optional counters without mutating the snapshot', () => {
  const scene = makeScene();
  const state = { day: 1, dailyChoices: [] };
  applyRoomState(scene, state);
  assert.equal(scene.getObjectByName('memory-trace-photo').visible, false);
  close(scene.getObjectByName('bedside-adapter').position.x, -2.98, 'default adapter position');
  assert.deepEqual(state, { day: 1, dailyChoices: [] });
});


test('finding the archive recorder leaves a persistent fingerprint on the bedroom mirror', () => {
  const scene = makeScene();
  const mark = scene.getObjectByName('memory-trace-archive-recorder');
  assert.ok(mark);
  assert.equal(mark.visible, false);

  applyRoomState(scene, { day: 4, dailyChoices: [], inspected: ['archive-recorder'] });
  assert.equal(mark.visible, true);

  applyRoomState(scene, { day: 4, dailyChoices: [], inspected: [] });
  assert.equal(mark.visible, false);
});

test('missed anomaly aftermath applies after regular layers and stays idempotent', () => {
  const scene = makeScene();
  const archiveState = { day: 9, dailyChoices: ['1:trust'], anomalyReports: ['2:flagged', '3:flagged', '4:flagged', '5:flagged', '6:flagged', '7:flagged', '8:clear'] };
  applyRoomState(scene, archiveState);
  const archiveLight = scene.getObjectByName('archive-light');
  const archiveFile = scene.getObjectByName('archive-files');
  close(archiveLight.intensity, 0.85, 'dimmed archive light');
  close(archiveFile.position.z, -8.6, 'shifted archive file');
  const firstArchive = { x: archiveFile.position.x, z: archiveFile.position.z, ry: archiveFile.rotation.y };
  applyRoomState(scene, archiveState);
  close(archiveFile.position.x, firstArchive.x, 'idempotent archive x');
  close(archiveFile.position.z, firstArchive.z, 'idempotent archive z');
  close(archiveFile.rotation.y, firstArchive.ry, 'idempotent archive rotation');

  const driftState = { day: 6, dailyChoices: ['1:doubt'], anomalyReports: ['2:flagged', '3:flagged', '4:clear', '5:clear'] };
  applyRoomState(scene, driftState);
  const paperA = scene.getObjectByName('paper-scrap-a');
  const cable = scene.getObjectByName('bedside-cable-loop');
  close(paperA.position.z, 0.78, 'drifted paper');
  close(cable.position.z, -2.365, 'drifted cable');
  close(cable.rotation.z, -0.2, 'drifted cable rotation');
  applyRoomState(scene, driftState);
  close(paperA.position.z, 0.78, 'idempotent drifted paper');
  close(scene.getObjectByName('archive-light').intensity, 1.45, 'archive light restored without carryover');

  applyRoomState(scene, { ...driftState, anomalyReports: ['2:flagged', '3:flagged', '4:clear', '5:flagged'] });
  close(paperA.position.z, 0.9, 'paper reset after acknowledged anomaly');
  close(paperA.rotation.z, 0, 'paper rotation reset');
  close(cable.position.z, -2.45, 'cable reset');
  close(cable.rotation.z, -0.22, 'choice offset restored after reset');
});

test('recorder evidence fingerprint receives the same flashlight reveal treatment as other room traces', async () => {
  const { readFile } = await import('node:fs/promises');
  const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const match = mainSource.match(/const memoryTraceMarks = \[([^\]]+)\]/);
  assert.ok(match, 'memory trace focus list must exist');
  const traceIds = [...match[1].matchAll(/'([^']+)'/g)].map(entry => entry[1]);
  assert.ok(traceIds.includes('archive-recorder'),
    'the recorder fingerprint on the bedroom mirror must brighten when illuminated');
});
