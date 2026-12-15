import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('gameplay lighting prioritizes a narrow flashlight cone over ambient fill', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /PerspectiveCamera\(58,/);
  assert.match(main, /SpotLight\(0xffdfb5, 14, 9, 0\.52/);
  assert.match(main, /HemisphereLight\([^\n]+0\.22\)/);
  assert.match(main, /roomFillLight = new THREE\.PointLight\([^\n]+0\.08/);
  assert.match(main, /toneMappingExposure = 0\.9/);
  assert.match(main, /new THREE\.FogExp2\(0x090b10, 0\.045\)/);
  assert.match(main, /0\.045 \+ dayPressure \* 0\.012/);
});

test('selective soft shadows are enabled with a low-cost map and dynamic casters', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /renderer\.shadowMap\.enabled = true/);
  assert.match(main, /renderer\.shadowMap\.type = THREE\.PCFSoftShadowMap/);
  assert.match(main, /moon\.castShadow = true/);
  assert.match(main, /moon\.shadow\.mapSize\.set\(512, 512\)/);
  assert.match(main, /\[outsideFigure, corridorShadow, mirrorSilhouette, doorPivot\]/);
});

test('first core clue causes an immediate physical corridor shadow event', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /let nextOmenAt = 8000/);
  assert.match(main, /isFirstCoreInspection/);
  assert.match(main, /firstInspectionOmenPending = true/);
  assert.match(main, /corridorShadow\.position\.set\(-0\.35, 0, -8\.8\)/);
  assert.match(main, /firstInspectionOmenTriggered = true/);
  assert.match(main, /corridorShadow\.visible = true/);
});


test('the first corridor creak omen plays the matching door creak cue', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if \(omenIndex === 0\) \{\s*audio\.playDoorCreak\(-0\.6\);/);
  assert.match(main, /else if \(omenIndex === 3 \|\| omenIndex >= 4\)/);
});
