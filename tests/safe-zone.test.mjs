import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ARCHIVE_SAFE_ZONE_BOUNDS, getArchiveSafeZoneState, isArchiveAmbientBlocked, isInArchiveSafeZone } from '../src/safe-zone.ts';

test('archive safe zone covers the main archive room and excludes the maintenance annex', () => {
  assert.deepEqual(ARCHIVE_SAFE_ZONE_BOUNDS, { minX: 1.45, maxX: 7.65, minZ: -13.0, maxZ: -7.0 });
  assert.equal(isInArchiveSafeZone(1.45, -13), true);
  assert.equal(isInArchiveSafeZone(7.65, -7), true);
  assert.equal(isInArchiveSafeZone(4.85, -10), true);
  assert.equal(isInArchiveSafeZone(1.44, -10), false);
  assert.equal(isInArchiveSafeZone(7.66, -10), false);
  assert.equal(isInArchiveSafeZone(10.4, -12), false);
  assert.equal(isInArchiveSafeZone(-0.2, -8), false);
  assert.equal(isInArchiveSafeZone(Number.NaN, -10), false);
});

test('archive protection holds on DAY 1-7, breaks once on DAY 8, and ends from DAY 9', () => {
  assert.equal(getArchiveSafeZoneState(1), 'protected');
  assert.equal(getArchiveSafeZoneState(7), 'protected');
  assert.equal(getArchiveSafeZoneState(8), 'breach-day');
  assert.equal(getArchiveSafeZoneState(9), 'unprotected');
  assert.equal(getArchiveSafeZoneState(10), 'unprotected');
  assert.equal(isArchiveAmbientBlocked(4.85, -10, 7), true);
  assert.equal(isArchiveAmbientBlocked(4.85, -10, 8), true);
  assert.equal(isArchiveAmbientBlocked(4.85, -10, 9), false);
  assert.equal(isArchiveAmbientBlocked(10.4, -12, 3), false);
});

test('gameplay wires safe-zone calm into ambient cues, clock ticks, and DAY 8 archive presence', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  assert.match(main, /inSafeZone: safeZoneCalm/);
  assert.match(main, /isArchiveAmbientBlocked\(camera\.position\.x, camera\.position\.z, state\.day\)/);
  assert.match(main, /!safeZoneCalm && camera\.position\.z < -5\.2/);
  assert.match(main, /isInArchiveSafeZone\(camera\.position\.x, camera\.position\.z\)/);
  assert.match(main, /getArchiveSafeZoneState\(state\.day\)/);
  assert.match(events, /getDailyAnomaly\(input\.day\)\?\.id === 'archive-presence'/);
});
