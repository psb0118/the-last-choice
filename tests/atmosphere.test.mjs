import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getRoomReturnAudioProfile } from '../src/audio.ts';

test('gameplay lighting prioritizes a narrow flashlight cone over ambient fill', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const campaign = await readFile(new URL('../src/campaign.ts', import.meta.url), 'utf8');
  assert.match(main, /PerspectiveCamera\(58,/);
  assert.match(main, /SpotLight\(0xffdfb5, 16, 9, 0\.52/);
  assert.match(main, /HemisphereLight\([^\n]+0\.3\)/);
  assert.match(main, /roomFillLight = new THREE\.PointLight\([^\n]+0\.16/);
  assert.match(main, /toneMappingExposure = 1\.05/);
  assert.match(main, /new THREE\.FogExp2\(0x090b10, getDayAtmosphere\(state\.day\)\.fogDensity\)/);
  assert.match(campaign, /Math\.min\(0\.04,getDayAtmosphere\(day\)\.fogDensity \+ stage\*0\.002\)/);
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
  assert.match(main, /nextOmenAt = performance\.now\(\) \+ getAmbientOmenDelay\(Math\.random\(\)\)/);
  assert.match(main, /isFirstCoreInspection/);
  assert.match(main, /firstInspectionOmenPending = true/);
  assert.match(main, /getCorridorShadowAppearance\(\{/);
  assert.match(main, /x: -0\.35, z: -8\.8, rotationY: 0\.18/);
  assert.match(main, /firstInspectionOmenTriggered = true/);
  assert.match(main, /corridorShadow\.visible = true/);
});

test('ambient omens use only three restrained cues at a long interval', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const horror = await readFile(new URL('../src/horror.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(horror, /Math\.floor\(unit\(randomValue\) \* 3\)/);
  assert.match(horror, /45000 \+ unit\(randomValue\) \* 20000/);
  assert.match(events, /\['light-dim', 'low-tone', 'footstep-echo'\]/);
  assert.match(events, /const durations = \[900, 0, 0\]/);
  assert.match(main, /ambientEvent\.kind === 'light-dim'/);
  assert.match(main, /omenLightUntil = time \+ ambientEvent\.durationMs/);
  assert.match(main, /audio\.playTone\(180, \.58, Math\.random\(\) < \.5 \? -\.8 : \.8, 'sine'\)/);
  assert.match(main, /audio\.playFootstepEcho\(Math\.random\(\) < \.5 \? -\.82 : \.82\)/);
  assert.match(main, /nextOmenAt = ambientEvent\.nextAt/);
  assert.doesNotMatch(main + events, /corridor-creak|corridor-footsteps|light-shift|distant-tone/);
  assert.doesNotMatch(main, /showMessage\(omens\[omenIndex\]\)/);
  assert.doesNotMatch(main, /corridorShadow\.position\.set\(camera\.position\.x/);
  assert.doesNotMatch(main, /archivePresenceUntil = time \+ 1050/);
});

test('corridor presence reacts once per day without chasing, and later major events share a cooldown', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(events, /const MAJOR_EVENT_COOLDOWN_MS = 20000/);
  assert.match(events, /input\.reactionDay !== input\.day/);
  assert.ok((events.match(/input\.time - input\.lastMajorEventAt >= cooldown/g) ?? []).length >= 3);
  assert.match(main, /getCorridorReaction\(/);
  assert.ok((main.match(/lastMajorEventAt = time/g) ?? []).length >= 3);
  assert.doesNotMatch(main, /chaseActive|getPursuerDecision|getPursuerMemoryResponse|recordPursuerHabit/);
  assert.doesNotMatch(main, /chasePhase|corridorShadowLegs\.children\.forEach/);
  assert.doesNotMatch(main, /ui\.glitch/);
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

test('corridor false doorway is the only remaining impossible-corridor event', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(events, /getDailyAnomaly\(input\.day\)\?\.id === 'false-door' && input\.falseDoorDay !== input\.day/);
  assert.match(main, /corridorFalseDoor\.visible = true/);
  assert.match(main, /falseDoorUntil = time \+ 2200/);
  assert.match(main, /corridorFalseDoor\.visible = false/);
  assert.doesNotMatch(main, /corridorLoopUsedDay/);
  assert.doesNotMatch(main, /camera\.position\.set\(-0\.55, 1\.65, -8\.15\)/);
  assert.doesNotMatch(main, /camera\.rotation\.y \+= Math\.PI/);
  assert.doesNotMatch(main, /YOU ARE STILL HERE/);
  assert.doesNotMatch(main, /document\.title\s*=/);
});

test('the flashlight stays on without battery, toggle, HUD, or glitch overlays', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(main, /playerLight\.visible = true/);
  assert.match(main, /playerLight\.intensity = environment\.playerLightIntensity/);
  assert.match(environment, /const panelPlayerIntensity = 16 - dayPressure \* 2/);
  assert.match(environment, /playerLightIntensity: lerp\(normalPlayerIntensity, panelPlayerIntensity, panelBlend\)/);
  assert.doesNotMatch(main, /flashlightEnabled|flashlightBattery|drainFlashlightBattery|rechargeFlashlightBattery/);
  assert.doesNotMatch(main, /KeyF|KeyR/);
  assert.doesNotMatch(ui, /flashlight-hud|battery-meter|battery-fill|id="glitch"/);
  assert.doesNotMatch(css, /flashlight-hud|battery-meter|battery-fill|failure-glitch|#glitch/);
});

test('pause screen keeps its whisper but the browser tab title is never rewritten', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(main, /ui\.pauseWhisper\.textContent/);
  assert.match(ui, /id="pause-whisper"/);
  assert.doesNotMatch(main, /document\.title\s*=/);
  assert.doesNotMatch(main, /metaTitleUntil/);
});

test('procedural foley is used for footsteps without manual dynamo charging', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(main, /audio\.playFootstepImpact/);
  assert.doesNotMatch(main, /audio\.playDynamoCrank/);
  assert.match(audio, /function playFootstepImpact/);
  assert.doesNotMatch(audio, /function playDynamoCrank/);
});

test('player settings are persistent and control graphics, sensitivity, and field of view', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const input = await readFile(new URL('../src/input.ts', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(main, /saveGameSettings\(gameSettings\)/);
  assert.match(input, /rotation\.y -= dx \* sensitivity/);
  assert.match(input, /applyMouseLook\(camera\.rotation, dx, dy, getMouseSensitivity\(\), pitchLimit\)/);
  assert.match(main, /camera\.fov = gameSettings\.fov/);
  assert.match(main, /renderer\.setPixelRatio\(Math\.min\(devicePixelRatio, performanceMode \? 0\.7 : 0\.9\)\)/);
  assert.match(ui, /id="settings-quality"/);
  assert.match(ui, /id="settings-sensitivity"/);
  assert.match(ui, /id="settings-fov"/);
});

test('pursuer memory is gone from saved state and gameplay code', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const state = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /pursuerMemory|PursuerMemory|npcSprintCount|npcStopCount|npcInspectionCount|npcInspectionHistory/);
  assert.doesNotMatch(state, /pursuerMemory|PursuerMemory/);
});

test('room-return lighting fade is computed in one place and room geometry keeps only positional drift', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  assert.match(main, /const roomReturnLevel = Math\.max\(0, Math\.min\(8, Math\.floor\(state\.roomReturnCount \?\? 0\)\)\)/);
  assert.match(environment, /returnLevel \* 0\.045/);
  assert.match(environment, /returnLevel \* 0\.025/);
  assert.doesNotMatch(room, /ceilingLight\.intensity/);
  assert.doesNotMatch(room, /hallwayLight\.intensity/);
  assert.match(room, /ceilingLight\.position\.x = -2\.5 \+ count \* 0\.018/);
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

test('distant footsteps only occur after stillness in the bedroom and stop during movement', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /let nextDistantFootstepAt = 0/);
  assert.match(main, /if \(actuallyMoved \|\| camera\.position\.z <= -4\.8\)/);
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


test('corridor appearance plans normalize first-clue and daily-reaction poses consistently', async () => {
  const { getCorridorShadowAppearance } = await import('../src/corridor-shadow.ts');
  const firstClue = getCorridorShadowAppearance({
    x: -0.35, z: -8.8, rotationY: 0.18, headRotationY: -0.25, durationMs: 1450, scale: 0.92
  });
  assert.deepEqual(firstClue, {
    x: -0.35, z: -8.8, rotationY: 0.18, headRotationY: -0.25,
    armSpread: 0, headTarget: 0, durationMs: 1450, scale: 0.92
  });
  const daily = getCorridorShadowAppearance({
    x: 1.2, z: -9.4, rotationY: 0.4, armSpread: 0.14, headTarget: -0.36, durationMs: 1700, scale: 0.92
  });
  assert.equal(daily.armSpread, 0.14);
  assert.equal(daily.headTarget, -0.36);
  assert.equal(daily.headRotationY, 0);
  assert.equal(getCorridorShadowAppearance({
    x: NaN, z: Infinity, rotationY: 0, durationMs: -20, scale: 8
  }).durationMs, 0);
  assert.equal(getCorridorShadowAppearance({
    x: NaN, z: Infinity, rotationY: 0, durationMs: -20, scale: 8
  }).scale, 2);
});

test('first-clue corridor appearance participates in the shared major-event cooldown', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const block = main.slice(main.indexOf("if (target === 'inspect' && firstInspectionOmenPending"), main.indexOf('\n  }', main.indexOf("if (target === 'inspect' && firstInspectionOmenPending")));
  assert.match(block, /lastMajorEventAt = now/);
  assert.match(block, /getCorridorShadowAppearance\(/);
  assert.match(block, /corridorReactionUntil = now \+ appearance\.durationMs/);
});


test('corridor shadow expiry restores a neutral pose and rejects invalid clocks', async () => {
  const { getCorridorShadowFrame } = await import('../src/corridor-shadow.ts');
  const expired = getCorridorShadowFrame({
    time: 1200, reactionUntil: 1200, deltaSeconds: 0.016,
    scale: 0.4, headRotationY: 0.8, headTarget: -0.5
  });
  assert.deepEqual(expired, { scale: 1, headRotationY: 0, expired: true });

  const invalidClock = getCorridorShadowFrame({
    time: Number.NaN, reactionUntil: 5000, deltaSeconds: 0.016,
    scale: 0.4, headRotationY: 0.8, headTarget: -0.5
  });
  assert.deepEqual(invalidClock, { scale: 1, headRotationY: 0, expired: true });

  const active = getCorridorShadowFrame({
    time: 1000, reactionUntil: 1200, deltaSeconds: -1,
    scale: 4, headRotationY: 0.8, headTarget: -0.5
  });
  assert.equal(active.expired, false);
  assert.equal(active.scale, 2);
  assert.equal(active.headRotationY, 0.8);
});

test('corridor shadow expiry clears transient scene state', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if \(shadowFrame\.expired\) \{[\s\S]*?corridorShadow\.visible = false;[\s\S]*?corridorShadowArms\.rotation\.z = 0;[\s\S]*?corridorShadow\.rotation\.y = 0;[\s\S]*?corridorHeadTarget = 0;[\s\S]*?corridorReactionUntil = 0;/);
});


test('mirror reveal joins the major-event cooldown and takes priority over the first-clue corridor omen', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const mirrorStart = main.indexOf("if (target === 'inspect' && mirrorRevealPending)");
  const firstClueStart = main.indexOf("if (target === 'inspect' && firstInspectionOmenPending");
  assert.ok(mirrorStart >= 0 && firstClueStart > mirrorStart);
  const mirrorBlock = main.slice(mirrorStart, firstClueStart);
  assert.match(mirrorBlock, /lastMajorEventAt = mirrorEventStartedAt/);
  assert.match(mirrorBlock, /firstInspectionOmenPending = false/);
  assert.match(mirrorBlock, /firstInspectionOmenTriggered = true/);
  assert.match(mirrorBlock, /mirrorSilhouette\.visible = true/);
});
