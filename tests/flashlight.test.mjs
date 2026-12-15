import test from 'node:test';
import assert from 'node:assert/strict';
import { drainFlashlightBattery, rechargeFlashlightBattery, shouldPursuerReactToNoise } from '../src/flashlight.ts';
test('battery drains to zero and never becomes negative', () => { assert.equal(drainFlashlightBattery(1, 2), 0); assert.equal(drainFlashlightBattery(50, 1), 48.85); assert.equal(drainFlashlightBattery(0, 2), 0); });
test('manual charging restores charge but never exceeds 100 percent', () => { assert.equal(rechargeFlashlightBattery(90, 1), 100); assert.equal(rechargeFlashlightBattery(0, 1), 26); });
test('dynamo noise attracts the pursuer probabilistically', () => { assert.equal(shouldPursuerReactToNoise(0.1, 0.28), true); assert.equal(shouldPursuerReactToNoise(0.7, 0.28), false); assert.equal(shouldPursuerReactToNoise(Number.NaN), false); });
