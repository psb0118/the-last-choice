import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getRoomReturnAudioProfile } from '../src/audio.ts';
import { getAmbientOmenDelay, getAmbientOmenIndex, getClockTickDelay } from '../src/horror.ts';
import { getAtmosphereFogTarget } from '../src/campaign.ts';

test('gameplay lighting prioritizes a narrow flashlight cone over ambient fill', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
  assert.match(main, /PerspectiveCamera\(58,/);
  assert.match(main, /SpotLight\(0xffdfb5, 14, 9, 0\.52/);
  assert.match(main, /HemisphereLight\([^\n]+0\.22\)/);
  assert.match(main, /roomFillLight = new THREE\.PointLight\([^\n]+0\.08/);
  assert.match(main, /toneMappingExposure = 0\.9/);
  assert.match(main, /new THREE\.FogExp2\(0x090b10, getDayAtmosphere\(state\.day\)\.fogDensity\)/);
  assert.match(main, /getEnvironmentFrameState\(/);
  assert.match(environment, /getAtmosphereFogTarget\(day, stage\)/);
  assert.equal(getAtmosphereFogTarget(1, 0), 0.018);
  assert.ok(Math.abs(getAtmosphereFogTarget(4, 1) - 0.026) < 1e-9);
  assert.ok(Math.abs(getAtmosphereFogTarget(10, 2) - 0.037) < 1e-9);
});

test('selective soft shadows are enabled with a low-cost map and dynamic casters', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /renderer\.shadowMap\.enabled = gameSettings\.quality === 'balanced'/);
  assert.match(main, /renderer\.shadowMap\.type = THREE\.PCFSoftShadowMap/);
  assert.match(main, /moon\.castShadow = gameSettings\.quality === 'balanced'/);
  assert.match(main, /moon\.shadow\.mapSize\.set\(512, 512\)/);
  assert.match(main, /\[outsideFigure, corridorShadow, mirrorSilhouette, doorPivot\]/);
});

test('first core clue causes an immediate physical corridor shadow event', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /let nextOmenAt = 0/);
  assert.match(main, /nextOmenAt = performance\.now\(\) \+ getAmbientOmenDelay\(state\.day, Math\.random\(\), true\)/);
  assert.match(main, /nextClockTickAt = performance\.now\(\) \+ getClockTickDelay\(environmentStage, Math\.random\(\)\)/);
  assert.match(main, /isFirstCoreInspection/);
  assert.match(main, /firstInspectionOmenPending = true/);
  assert.match(main, /corridorShadow\.position\.set\(-0\.35, 0, -8\.8\)/);
  assert.match(main, /firstInspectionOmenTriggered = true/);
  assert.match(main, /corridorShadow\.visible = true/);
});


test('ambient omen execution uses the extracted event plan', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(main, /ambientEvent\.kind === 'corridor-creak'/);
  assert.match(main, /audio\.playDoorCreak\(-0\.6\)/);
  assert.match(events, /'corridor-creak','corridor-footsteps','light-shift','distant-tone'/);
});


test('environmental omens use visible or audible events instead of explanatory subtitles', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(main, /getAmbientHorrorEvent\(/);
  assert.match(events, /!input\.corridorShadowVisible && !input\.archivePresenceVisible/);
  assert.match(main, /audio\.playDoorCreak\(-0\.6\)/);
  assert.match(main, /corridorShadow\.visible = true/);
  assert.doesNotMatch(main, /showMessage\(omens\[omenIndex\]\)/);
  assert.doesNotMatch(main, /복도 끝의 그림자가, 네가 움직이기 전에 먼저 움직였다/);
});

test('selected campaign days activate a sprint-escapable corridor pursuit with a daily-progress penalty', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /\[4, 7, 9\]\.includes\(state\.day\)/);
  assert.match(main, /chaseActive = true/);
  assert.match(main, /const decision = getPursuerDecision\(/);
  assert.match(main, /const approachSpeed = decision\.approachSpeed/);
  assert.match(main, /approachSpeed \* dt/);
  assert.match(main, /camera\.position\.z > -4\.65/);
  assert.match(main, /state\.dayInspected = \[\]/);
  assert.match(main, /ui\.glitch\.classList\.add\('active'\)/);
});


test('corridor and outside figures use irregular human silhouettes rather than capsule mannequins', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  assert.match(room, /corridorShoulders/);
  assert.match(room, /corridorShadowNeck/);
  assert.match(room, /new THREE\.ConeGeometry\(\.29, 1\.02, 9, 1\)/);
  assert.match(room, /figureShoulders/);
  assert.match(room, /figureHeadShape\.scale\.set\(\.82, 1\.36, \.9\)/);
  assert.match(room, /new THREE\.CylinderGeometry\(\.045, \.078, \.86, 7\)/);
});


test('corridor pursuer has articulated arm and leg gait plus independent irregular head motion', async () => {
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const chase = await readFile(new URL('../src/chase.ts', import.meta.url), 'utf8');
  assert.match(room, /corridor-shadow-arms/);
  assert.match(room, /corridor-shadow-legs/);
  assert.match(main, /getPursuerAnimationPose\(/);
  assert.match(main, /corridorShadowArms\.children\.forEach/);
  assert.match(main, /corridorShadowLegs\.children\.forEach/);
  assert.match(chase, /Math\.sin\(phase \* 9\.2\)/);
  assert.match(chase, /headSnap = .*0\.34/);
  assert.match(main, /corridorShadowHead\.rotation\.z = THREE\.MathUtils\.lerp/);
});


test('the pursuer nearly freezes when watched and approaches faster outside the players view', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const chase = await readFile(new URL('../src/chase.ts', import.meta.url), 'utf8');
  assert.match(main, /camera\.getWorldDirection\(chaseLookDirection\)/);
  assert.match(main, /const facingDot = \(chaseLookDirection\.x \* -dx \+ chaseLookDirection\.z \* -dz\) \/ distance/);
  assert.match(main, /const isObserved = facingDot > 0\.72/);
  assert.match(main, /const decision = getPursuerDecision\(/);
  assert.match(main, /const approachSpeed = decision\.approachSpeed/);
  assert.match(main, /decision\.gaitWeight/);
  assert.match(main, /getPursuerAnimationPose\(/);
  assert.match(chase, /observed \? Math\.sin\(phase \* 1\.3\)/);
});


test('flashlight can be toggled with F and its light output follows the toggle state', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const input = await readFile(new URL('../src/input.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(main, /registerGameInput\(/);
  assert.match(input, /event\.code === 'KeyF'/);
  assert.match(main, /playerLight\.visible = flashlightEnabled/);
  const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
  assert.match(main, /playerLight\.intensity = environment\.playerLightIntensity/);
  assert.match(environment, /input\.flashlightEnabled \? 1 : 0/);
  assert.match(ui, /id="flashlight-hud"/);
});

test('the pursuer can be evaded by staying still, switching off the flashlight, and looking away', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /const hidingNow = !flashlightEnabled && !isObserved && !playerTryingToMove/);
  assert.match(main, /const decision = getPursuerDecision\(/);
  assert.match(main, /const approachSpeed = decision\.approachSpeed/);
  assert.match(main, /hasPursuerHideSucceeded\(hidingNow, hidingElapsedMs, activePursuerHideDurationMs\)/);
  assert.match(main, /chaseHideStartedAt === 0/);
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(ui, /id="glitch"/);
  assert.match(css, /failure-glitch/);
});


test('the corridor folds back on itself after the exit threshold on later days', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /corridorLoopUsedDay !== state\.day/);
  assert.match(main, /camera\.position\.set\(-0\.55, 1\.65, -8\.15\)/);
  assert.match(main, /YOU ARE STILL HERE/);
});

test('pause screen and browser title carry fourth-wall details', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(main, /ui\.pauseWhisper\.textContent/);
  assert.match(ui, /id="pause-whisper"/);
  assert.match(main, /document\.title = 'THE LAST CHOICE — YOU ARE STILL HERE'/);
});

test('procedural foley is used for footsteps and manual dynamo charging', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(main, /audio\.playFootstepImpact/);
  assert.match(main, /audio\.playDynamoCrank/);
  assert.match(audio, /function playFootstepImpact/);
  assert.match(audio, /function playDynamoCrank/);
});


test('player settings are persistent and control graphics, sensitivity, and field of view', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const input = await readFile(new URL('../src/input.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(main, /saveGameSettings\(gameSettings\)/);
  assert.match(main, /registerGameInput\(/);
  assert.match(input, /rotation\.y -= dx \* sensitivity/);
  assert.match(main, /camera\.fov = gameSettings\.fov/);
  assert.match(main, /renderer\.setPixelRatio\(Math\.min\(devicePixelRatio, performanceMode \? 0\.7 : 0\.9\)\)/);
  assert.match(ui, /id="settings-quality"/);
  assert.match(ui, /id="settings-sensitivity"/);
  assert.match(ui, /id="settings-fov"/);
});


test('pursuer stores player habits and applies the remembered response on later encounters', async () => {
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/recordPursuerHabit\('sprintCount'\)/);
 assert.match(main,/recordPursuerHabit\('stopCount'\)/);
 assert.match(main,/recordPursuerHabit\('noiseCount'\)/);
 assert.match(main,/recordPursuerHabit\('hideSuccessCount'\)/);
 assert.match(main,/getPursuerMemoryResponse\(state\.pursuerMemory/);
 assert.match(main,/rememberedResponse\.spawnZ/);
 assert.match(main,/activePursuerHideDurationMs/);
 assert.match(main,/npcInspectionHistory\.clear\(\)/);
 assert.match(main,/npcSprintCount = 0/);
 assert.match(state,/pursuerMemory\?: PursuerMemory/);
});


test('room-return ambience shifts gradually in pitch and stereo position with safe bounds', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  const initial = getRoomReturnAudioProfile(0);
  const middle = getRoomReturnAudioProfile(4);
  const maximum = getRoomReturnAudioProfile(8);
  const malformed = getRoomReturnAudioProfile(Infinity);
  assert.deepEqual(initial, { frequencyOffset: 0, pan: 0 });
  assert.equal(middle.frequencyOffset, 0.88);
  assert.equal(middle.pan, 0.09);
  assert.equal(maximum.frequencyOffset, 1.76);
  assert.equal(maximum.pan, 0.18);
  assert.deepEqual(malformed, initial);
  assert.match(audio, /ambientPanner\.pan\.setTargetAtTime\(profile\.pan, now, 1\.8\)/);
  assert.match(audio, /ambientOscillator\.frequency\.setTargetAtTime/);
  assert.match(main, /audio\.setRoomReturnLevel\(state\.roomReturnCount\)/);
  assert.match(main, /audio\.setRoomReturnLevel\(0\)/);
});


test('distant footsteps only occur after stillness in the bedroom and stop during movement or chase', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /let nextDistantFootstepAt = 0/);
  assert.match(main, /if \(actuallyMoved \|\| chaseActive \|\| camera\.position\.z <= -4\.8\)/);
  assert.match(main, /nextDistantFootstepAt = time \+ getDistantFootstepDelay\(Math\.random\(\), true\)/);
  assert.match(main, /audio\.playDistantFootsteps\(startPan, endPan\)/);
  assert.match(main, /getDistantFootstepPan\(camera\.position\.x, camera\.position\.z, camera\.rotation\.y, startX, startZ\)/);
  assert.match(main, /nextDistantFootstepAt = 0/);
});


test('distant footsteps shift away when the player looks toward the last sound and pan along a short path', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(main, /lookingTowardLastSound/);
  assert.match(main, /if \(lookingTowardLastSound\) side = side === 1 \? -1 : 1/);
  assert.match(main, /lastDistantFootstepSourceZ \+ 0\.42/);
  assert.match(main, /getDistantFootstepPan\(camera\.position\.x, camera\.position\.z, camera\.rotation\.y, startX, startZ\)/);
  assert.match(main, /audio\.playDistantFootsteps\(startPan, endPan\)/);
  assert.match(audio, /panner\.pan\.linearRampToValueAtTime\(Math\.max\(-0\.9, Math\.min\(0\.9, endPan\)\), now \+ 0\.36\)/);
});


test('transient corridor shadow animation eases toward neutral and expires without changing chase logic', async () => {
  const { getCorridorShadowFrame } = await import('../src/corridor-shadow.ts');
  const mid = getCorridorShadowFrame({
    time: 100, reactionUntil: 200, deltaSeconds: 0.1,
    scale: 0.92, headRotationY: -0.2, headTarget: 0.4
  });
  assert.equal(mid.expired, false);
  assert.ok(Math.abs(mid.scale - (0.92 + (1 - 0.92) * 0.24)) < 1e-12);
  assert.ok(Math.abs(mid.headRotationY - (-0.2 + (0.4 - (-0.2)) * 0.28)) < 1e-12);

  const expired = getCorridorShadowFrame({
    time: 200, reactionUntil: 200, deltaSeconds: 0.016,
    scale: 0.99, headRotationY: 0.1, headTarget: 0.4
  });
  assert.equal(expired.expired, true);

  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if \(corridorShadow\.visible && !chaseActive\)/);
  assert.match(main, /getCorridorShadowFrame\(/);
  assert.match(main, /if \(chaseActive && gameActive && locked/);
});
