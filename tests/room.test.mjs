import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRoom, applyDailyRoomChanges, applyChoiceRoomChanges } from '../src/room.ts';
import { readFile } from 'node:fs/promises';

function assertClose(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: expected ${expected}, got ${actual}`);
}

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


test('corridor false doorway is a real scene object but is non-blocking and day-gated', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(room, /corridor-false-door/);
  assert.match(room, /corridorFalseDoor\.visible = false/);
  assert.match(room, /corridorFalseDoor\s*\n\s*};/);
  assert.match(main, /canStartFalseDoorEvent\(/);
  assert.match(events, /getDailyAnomaly\(input\.day\)\?\.id === 'false-door' && input\.falseDoorDay !== input\.day/);
  assert.match(main, /falseDoorUntil = time \+ 2200/);
  assert.match(main, /corridorFalseDoor\.visible = false/);
});

test('procedural surfaces use denser texture detail and restrained bump mapping', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  assert.match(room, /const size = 128/);
  assert.match(room, /bumpScale: 0\.018/);
  assert.match(room, /bumpScale: 0\.012/);
});

test('exit door has small hardware details and creak audio is panned', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(room, /doorHandle/);
  assert.match(room, /hingeY/);
  assert.match(audio, /function playDoorCreak\(pan = -0\.75\)/);
  assert.match(audio, /panner\.pan\.setValueAtTime/);
  assert.match(main, /audio\.playDoorCreak\(-0\.82\)/);
});


test('procedural surface textures are cached and use modest anisotropic filtering', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  assert.match(room, /surfaceTextureCache = new Map/);
  assert.match(room, /if \(cached\) return cached/);
  assert.match(room, /texture\.anisotropy = 2/);
  assert.match(room, /surfaceTextureCache\.set\(kind, texture\)/);
});


test('repeated inspection trace survives morning choice reapply and day transition', () => {
  const { scene } = makeRoom();
  const counts = { mirror: 3 };
  const choices = ['1:trust', '2:trust'];
  const TRACE = 0.7;
  const strength = 0.45 + 0.12;
  const mirrorFrame = scene.getObjectByName('mirror-frame');
  const mirror = scene.getObjectByName('mirror');

  const assertMirrorTrace = (stage) => {
    assertClose(mirrorFrame.rotation.y, -0.018 * TRACE * strength, `${stage} mirror frame rotation`);
    assertClose(mirrorFrame.position.x, 2.55 + 0.035 * TRACE * strength, `${stage} mirror frame position`);
    assertClose(mirror.rotation.y, -0.012 * TRACE * strength, `${stage} mirror rotation`);
    assertClose(mirror.position.x, 2.55 + 0.035 * TRACE * strength, `${stage} mirror position`);
    assert.equal(scene.getObjectByName('memory-trace-mirror').visible, true, `${stage} mirror fingerprint`);
  };

  applyDailyRoomChanges(scene, 2, counts);
  applyChoiceRoomChanges(scene, 2, choices);
  assertMirrorTrace('after morning choice');

  applyDailyRoomChanges(scene, 4, counts);
  applyChoiceRoomChanges(scene, 4, choices);
  assertMirrorTrace('after day transition');
});


test('photo trace appears immediately and combines with choice tilt instead of being overwritten', () => {
  const { scene } = makeRoom();
  const choices = ['1:trust', '2:trust'];
  const counts = { photo: 1 };
  const photo = scene.getObjectByName('photo-frame');

  applyDailyRoomChanges(scene, 9, counts);
  applyChoiceRoomChanges(scene, 9, choices);
  assertClose(photo.rotation.z, -0.035 + 0.018, 'photo without trace');

  counts.photo = 2;
  applyDailyRoomChanges(scene, 9, counts);
  applyChoiceRoomChanges(scene, 9, choices);
  assertClose(photo.rotation.z, -0.035 + 0.018 - 0.022 * 0.7 * 0.45, 'photo after second inspection');
  assertClose(scene.getObjectByName('photo-image').rotation.z, -0.035 + 0.018, 'photo image choice tilt');
  assert.equal(scene.getObjectByName('memory-trace-photo').visible, true, 'photo fingerprint');
});


test('note and archive-files traces follow saved counts without overwriting day and choice offsets and clear when counts reset', () => {
  const { scene } = makeRoom();
  const choices = ['1:trust', '2:trust'];
  const TRACE = 0.7;
  const strength = 0.45 + 0.12;
  const note = scene.getObjectByName('note');
  const archiveFile = scene.getObjectByName('archive-files');

  applyDailyRoomChanges(scene, 5, { note: 3 });
  applyChoiceRoomChanges(scene, 5, choices);
  assertClose(note.rotation.z, 0.025, 'note day tilt');
  assertClose(note.rotation.x, 0.055 * TRACE * strength, 'note trace tilt');
  assertClose(note.position.x, 2.55 + 0.045 * TRACE * strength, 'note trace position');
  assert.equal(scene.getObjectByName('memory-trace-note').visible, true, 'note fingerprint');
  assert.equal(scene.getObjectByName('memory-trace-archive-files').visible, false, 'archive fingerprint hidden');

  applyDailyRoomChanges(scene, 10, { 'archive-files': 3 });
  applyChoiceRoomChanges(scene, 10, choices);
  assertClose(archiveFile.rotation.y, 0.045 - 0.075 * TRACE * strength, 'archive day and trace tilt');
  assertClose(archiveFile.rotation.z, -0.035 - 0.03 * TRACE * strength, 'archive day and trace roll');
  assertClose(archiveFile.position.x, 6.95 + 0.04 * TRACE * strength, 'archive trace position');
  assertClose(archiveFile.rotation.x, 0.025, 'archive choice tilt');
  assert.equal(scene.getObjectByName('memory-trace-archive-files').visible, true, 'archive fingerprint');
  assert.equal(scene.getObjectByName('memory-trace-note').visible, false, 'note fingerprint hidden');
  assertClose(note.rotation.x, 0, 'previous note trace cleared');
  assertClose(note.position.x, 2.55, 'previous note position restored');
});


test('all repeatedly inspected props keep their traces at the same time with day and choice offsets', () => {
  const { scene } = makeRoom();
  const choices = ['1:trust', '2:trust'];
  const counts = { mirror: 2, 'desk-drawer': 2, 'drawer-paper': 3, photo: 2, clock: 2, note: 3, 'archive-files': 4 };
  const TRACE = 0.7;
  const strengthAt = (repetitions) => Math.min(1, 0.45 + (repetitions - 2) * 0.12);
  const photo = scene.getObjectByName('photo-frame');
  const note = scene.getObjectByName('note');
  const archiveFile = scene.getObjectByName('archive-files');
  const mirror = scene.getObjectByName('mirror');
  const mirrorFrame = scene.getObjectByName('mirror-frame');
  const deskDrawer = scene.getObjectByName('desk-drawer');
  const clock = scene.getObjectByName('clock');

  applyDailyRoomChanges(scene, 10, counts, ['archive-recorder']);
  applyChoiceRoomChanges(scene, 10, choices);

  assertClose(photo.rotation.z, -0.035 + 0.018 - 0.022 * TRACE * strengthAt(2), 'photo trace + choice tilt');
  assertClose(note.rotation.x, 0.055 * TRACE * strengthAt(3), 'note trace tilt');
  assertClose(note.position.x, 2.55 + 0.045 * TRACE * strengthAt(3), 'note trace position');
  assertClose(archiveFile.rotation.y, 0.045 - 0.075 * TRACE * strengthAt(4), 'archive trace yaw');
  assertClose(archiveFile.rotation.z, -0.035 - 0.03 * TRACE * strengthAt(4), 'archive trace roll');
  assertClose(archiveFile.position.x, 6.95 + 0.04 * TRACE * strengthAt(4), 'archive trace position');
  assertClose(archiveFile.rotation.x, 0.025, 'archive choice tilt');
  assertClose(mirrorFrame.rotation.y, -0.018 * TRACE * strengthAt(2), 'mirror frame trace');
  assertClose(mirror.rotation.y, -0.012 * TRACE * strengthAt(2), 'mirror trace');
  assertClose(deskDrawer.rotation.x, 0.018 * TRACE * strengthAt(3), 'drawer trace uses the strongest drawer trace');
  assertClose(clock.rotation.z, 0.012 * TRACE * strengthAt(2), 'clock trace');
  for (const id of ['mirror', 'desk-drawer', 'drawer-paper', 'photo', 'clock', 'note', 'archive-files', 'archive-recorder']) {
    assert.equal(scene.getObjectByName(`memory-trace-${id}`).visible, true, `${id} fingerprint`);
  }
});


test('fingerprints are faint by default, vary in size and angle, and sharpen near the light', async () => {
  const { scene } = makeRoom();
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const group = scene.getObjectByName('memory-trace-photo');
  assert.ok(group);
  assert.ok(group.scale.x >= 0.78 && group.scale.x <= 0.98, 'fingerprint scale varies within a small range');
  assert.ok(group.rotation.z >= -0.36 && group.rotation.z <= 0.36 && group.rotation.z !== 0, 'fingerprint angle varies');
  const mesh = group.children[0];
  assert.equal(mesh.material.transparent, true);
  assert.equal(mesh.material.opacity, 0.16);
  assert.equal(mesh.material.depthWrite, false);
  assert.ok(main.includes("const memoryTraceMarks = ['mirror','desk-drawer','drawer-paper','photo','clock','note','archive-files','archive-recorder']"));
  assert.match(main, /const lit = distance < 2\.8 && distance > 0\.001/);
  assert.match(main, /propViewDirection\.dot\(propToCamera\.multiplyScalar\(1 \/ distance\)\) > 0\.86/);
  assert.match(main, /const opacity = lit \? 0\.5 : 0\.16/);
});

test('main reapplies room visual state after inspection, morning choice, and day transition', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const helper = main.slice(main.indexOf('function applyRoomVisualState()'), main.indexOf('\n}', main.indexOf('function applyRoomVisualState()')));
  assert.match(helper, /applyRoomState\(scene, state\)/);
  const roomState = await readFile(new URL('../src/room-state.ts', import.meta.url), 'utf8');
  assert.match(roomState, /applyDailyRoomChanges\(scene, state\.day, state\.inspectionCounts \?\? \{\}, state\.inspected \?\? \[\]\)/);
  assert.match(roomState, /applyChoiceRoomChanges\(scene, state\.day, state\.dailyChoices\)/);
  assert.doesNotMatch(main, /applyDailyRoomChanges\(scene, state\.day\);/);

  const inspectBlock = main.slice(main.indexOf('function inspect('), main.indexOf('function openPuzzle('));
  const countAt = inspectBlock.indexOf('state.inspectionCounts[target.id] = Math.min(100');
  const inspectApplyAt = inspectBlock.indexOf('applyRoomVisualState();');
  const drawerAt = inspectBlock.indexOf("if (target.id === 'desk-drawer') animateDrawer();");
  assert.ok(countAt >= 0 && inspectApplyAt > countAt, 'inspection should update trace right after the count increases');
  assert.ok(drawerAt > inspectApplyAt, 'drawer animation should start after the trace update');

  const briefingBlock = main.slice(main.indexOf('function showDayBriefing()'), main.indexOf('function attemptSleep()'));
  assert.ok(briefingBlock.includes('applyRoomVisualState();'), 'morning choice should reapply room visual state');

  const sleepBlock = main.slice(main.indexOf('function attemptSleep()'), main.indexOf('function beginDialogue()'));
  const dayAdvanceAt = sleepBlock.indexOf('Object.assign(state, getAdvancedDayState(state.day));');
  const dayApplyAt = sleepBlock.indexOf('applyRoomVisualState();');
  assert.ok(dayAdvanceAt >= 0 && dayApplyAt > dayAdvanceAt, 'day transition should reapply room visual state after advancing');
  const sleepModule = await readFile(new URL('../src/sleep.ts', import.meta.url), 'utf8');
  assert.match(sleepModule, /day: Math\.min\(10, safeDay \+ 1\)/);
});
