import test from 'node:test';
import assert from 'node:assert/strict';
import { getEnvironmentFrameState, shouldBeginHallwayBlackout } from '../src/environment.ts';

const base = { day: 1, environmentStage: 0, time: 0, lightStressUntil: -1, hallwayFlickerStartedAt: -Infinity, hallwayBlackoutPending: false, hallwayBlackout: false, choiceDarkness: false, omenLightUntil: -1, panelBlend: 0, pressureActive: false, baseFov: 58, roomReturnLevel: 0 };

test('environment frame preserves baseline and stage-based horror presentation', () => {
  const calm = getEnvironmentFrameState(base);
  assert.equal(calm.targetFov, 58);
  assert.equal(calm.targetFog, .018);
  assert.equal(calm.playerLightAngle, .56);
  assert.equal(calm.playerLightIntensity, 16);
  const late = getEnvironmentFrameState({ ...base, day: 10, environmentStage: 2, time: 5000 });
  assert.ok(Math.abs(late.targetFog - .037) < 1e-9);
  assert.equal(late.targetFov, 55);
  assert.ok(late.playerLightIntensity < calm.playerLightIntensity);
  assert.ok(late.ceilingLampIntensity < calm.ceilingLampIntensity);
});

test('panel readability blends lighting without changing horror state or flashlight toggle', () => {
  const normal = getEnvironmentFrameState({ ...base, day: 8, environmentStage: 2, panelBlend: 0 });
  const panel = getEnvironmentFrameState({ ...base, day: 8, environmentStage: 2, panelBlend: 1 });
  assert.equal(panel.playerLightAngle, .58);
  assert.ok(Math.abs(panel.playerLightIntensity - (16 - 7 / 9 * 2)) < 1e-9);
  assert.ok(Math.abs(panel.lampIntensity - (4.3 - 7 / 9 * .6)) < 1e-9);
  assert.equal(panel.ceilingLampIntensity, 1.55);
  assert.ok(panel.hallwayLightIntensity <= normal.hallwayLightIntensity);
});

test('blackout and choice darkness retain priority over panel readability', () => {
  const blackedOut = getEnvironmentFrameState({ ...base, hallwayBlackout: true, panelBlend: 1 });
  const choice = getEnvironmentFrameState({ ...base, choiceDarkness: true, panelBlend: 1 });
  assert.equal(blackedOut.hallwayLightIntensity, 0);
  assert.equal(choice.hallwayLightIntensity, 0);
});

test('room return level dims ceiling and hallway lighting together', () => {
  const calm = getEnvironmentFrameState(base);
  const returned = getEnvironmentFrameState({ ...base, roomReturnLevel: 8 });
  assert.ok(Math.abs((calm.ceilingLampIntensity - returned.ceilingLampIntensity) - 8 * 0.045) < 1e-9);
  assert.ok(Math.abs((calm.hallwayLightIntensity - returned.hallwayLightIntensity) - 8 * 0.025) < 1e-9);
});

test('environment inputs are clamped and non-finite optional values do not create invalid outputs', () => {
  const state = getEnvironmentFrameState({ ...base, day: 99, environmentStage: 99, roomReturnLevel: Infinity, panelBlend: Infinity, time: NaN, baseFov: 58 });
  for (const value of Object.values(state)) assert.ok(Number.isFinite(value));
  assert.ok(Math.abs(state.targetFog - .037) < 1e-9);
  assert.equal(state.targetFov, 55);
});


test('environment smoothing is consistent at 30, 60, and 120 FPS', async () => {
  const { getFrameRateIndependentBlend } = await import('../src/environment.ts');
  const simulate = (fps) => {
    let value = 0;
    const dt = 1 / fps;
    for (let frame = 0; frame < fps; frame++) {
      value += (1 - value) * getFrameRateIndependentBlend(dt, 3.2);
    }
    return value;
  };
  const at30 = simulate(30);
  const at60 = simulate(60);
  const at120 = simulate(120);
  assert.ok(Math.abs(at30 - at60) < 1e-10);
  assert.ok(Math.abs(at60 - at120) < 1e-10);
});

test('environment smoothing safely handles invalid and negative timing values', async () => {
  const { getFrameRateIndependentBlend } = await import('../src/environment.ts');
  assert.equal(getFrameRateIndependentBlend(-1, 3), 0);
  assert.equal(getFrameRateIndependentBlend(Infinity, 3), 0);
  assert.equal(getFrameRateIndependentBlend(1, NaN), 0);
  assert.equal(getFrameRateIndependentBlend(1, -3), 0);
});

test('hallway blackout begins once and cannot restart its flicker timer every frame', () => {
  const trigger = { hallwayBlackoutPending: false, hallwayBlackout: false, playerZ: -8, facingDot: -0.5 };
  assert.equal(shouldBeginHallwayBlackout(trigger), true);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, hallwayBlackoutPending: true }), false);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, hallwayBlackout: true }), false);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, playerZ: -5.2 }), false);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, facingDot: -0.15 }), false);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, playerZ: NaN }), false);
  assert.equal(shouldBeginHallwayBlackout({ ...trigger, facingDot: Infinity }), false);
});
