import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDistantFootstepDelay, getDistantFootstepPan } from '../src/audio.ts';

test('ambient drone uses a softly detuned second tone and slow pitch modulation', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /ambientSecondOscillator\.frequency\.setValueAtTime\(73\.5, now\)/);
  assert.match(audio, /ambientLfo\.frequency\.setValueAtTime\(0\.11, now\)/);
  assert.match(audio, /lfoDepth\.gain\.setValueAtTime\(0\.42, now\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.018, now \+ 1\.1\)/);
});

test('environment cues have shaped frequency movement and bounded gain', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /band\.frequency\.exponentialRampToValueAtTime\(720, now \+ 0\.48\)/);
  assert.match(audio, /band\.frequency\.exponentialRampToValueAtTime\(940, now \+ 0\.78\)/);
  assert.match(audio, /linearRampToValueAtTime\(0\.018, now \+ 0\.2\)/);
  assert.match(audio, /linearRampToValueAtTime\(0\.04, now \+ 0\.09\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.03, now \+ 0\.022\)/);
  assert.match(audio, /Math\.min\(0\.045, Number\.isFinite\(peakGain\)/);
});

test('clock tick strength changes pitch and loudness with a safe upper limit', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(audio, /const intensity = Number\.isFinite\(strength\).*Math\.min\(1\.5, strength\)/);
  assert.match(audio, /const frequency = 760 \+ intensity \* 125/);
  assert.match(audio, /const peakGain = Math\.min\(0\.044/);
  assert.match(main, /const tickStrength = environmentStage >= 2 \? 1\.4 : environmentStage >= 1 \? 1\.15 : 0\.85/);
  assert.match(main, /audio\.playTick\(tickStrength\)/);
  assert.match(main, /getClockTickDelay\(environmentStage, Math\.random\(\)\)/);
});


test('ambient includes a restrained midrange layer for small speakers', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /ambientPresenceOscillator\.frequency\.setValueAtTime\(147, now\)/);
  assert.match(audio, /presenceGain\.gain\.setValueAtTime\(0\.22, now\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.018, now \+ 1\.1\)/);
});


test('distant footsteps use delayed, low-volume paired impacts and bounded timing', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.equal(getDistantFootstepDelay(0, true), 8000);
  assert.equal(getDistantFootstepDelay(1, true), 13000);
  assert.equal(getDistantFootstepDelay(0), 24000);
  assert.equal(getDistantFootstepDelay(1), 36000);
  assert.equal(getDistantFootstepDelay(Infinity, true), 10500);
  assert.match(audio, /function playDistantFootsteps/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.0055, now \+ 0\.014\)/);
  assert.match(audio, /filter\.frequency\.setValueAtTime\(310, now\)/);
  assert.match(audio, /playDistantFootsteps/);
});


test('distant footsteps pan from a world position relative to the player camera', () => {
  const right = getDistantFootstepPan(0, 0, 0, 2, 0);
  const left = getDistantFootstepPan(0, 0, 0, -2, 0);
  const behind = getDistantFootstepPan(0, 0, 0, 0, 2);
  const turned = getDistantFootstepPan(0, 0, Math.PI / 2, 2, 0);
  assert.ok(right > 0.85);
  assert.ok(left < -0.85);
  assert.ok(Math.abs(behind) < 0.001);
  assert.ok(Math.abs(turned) < 0.001);
  assert.equal(getDistantFootstepPan(0, 0, 0, Infinity, 2), 0);
});
