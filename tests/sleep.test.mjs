import test from 'node:test';
import assert from 'node:assert/strict';
import { getSleepGate, getAdvancedDayState } from '../src/sleep.ts';
import { getDailyMission } from '../src/campaign.ts';

test('sleep is blocked on an unfinished mission and names missing evidence', () => {
  const gate = getSleepGate(1, []);
  assert.equal(gate.kind, 'incomplete');
  assert.match(gate.message, /낡은 사진/);
  assert.match(gate.message, /멈춘 시계/);
  assert.match(gate.message, /0\/2/);
});

test('sleep is allowed only after all daily objectives are inspected', () => {
  assert.equal(getSleepGate(4, getDailyMission(4).required).kind, 'ready');
});

test('DAY 10 never allows sleep and directs the player to the final door', () => {
  const gate = getSleepGate(10, getDailyMission(10).required);
  assert.equal(gate.kind, 'final-day');
  assert.match(gate.message, /복도 끝의 문/);
});

test('nine successful transitions move DAY 01 to DAY 10 and reset daily progress', () => {
  let day = 1;
  for (let count = 0; count < 9; count++) {
    const next = getAdvancedDayState(day);
    day = next.day;
    assert.deepEqual(next.dayInspected, []);
    assert.equal(next.morningBriefed, false);
  }
  assert.equal(day, 10);
});

test('day transition is bounded and handles invalid day input safely', () => {
  assert.equal(getAdvancedDayState(10).day, 10);
  assert.equal(getAdvancedDayState(0).day, 2);
  assert.equal(getAdvancedDayState(Number.NaN).day, 2);
});
