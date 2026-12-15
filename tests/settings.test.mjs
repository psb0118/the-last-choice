import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GAME_SETTINGS, sanitizeGameSettings } from '../src/settings.ts';
test('settings use a low-spec safe default profile', () => { assert.deepEqual(DEFAULT_GAME_SETTINGS, { quality: 'performance', mouseSensitivity: 0.0022, fov: 58 }); });
test('settings clamp invalid sensitivity and field of view values', () => { assert.deepEqual(sanitizeGameSettings({ quality: 'balanced', mouseSensitivity: 9, fov: 120 }), { quality: 'balanced', mouseSensitivity: 0.004, fov: 72 }); assert.deepEqual(sanitizeGameSettings({ quality: 'unknown', mouseSensitivity: -2, fov: 20 }), { quality: 'performance', mouseSensitivity: 0.001, fov: 50 }); });
test('settings recover from missing or non-finite numeric values', () => { assert.deepEqual(sanitizeGameSettings({ mouseSensitivity: Number.NaN, fov: Number.POSITIVE_INFINITY }), DEFAULT_GAME_SETTINGS); });
