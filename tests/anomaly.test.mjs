import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DAILY_ANOMALY_SCHEDULE,
  evaluateAnomalyDay,
  getAnomalyAftermath,
  getAnomalyReport,
  getCarryoverAnomaly,
  getDailyAnomaly,
  getFalseAlarmCount,
  isAnomalyPresent,
  isAnomalyReportDay,
  normalizeAnomalyReports,
  setAnomalyReport
} from '../src/anomaly.ts';

test('daily anomaly schedule covers the authored days and marks the safe-zone breach', () => {
  assert.deepEqual(DAILY_ANOMALY_SCHEDULE.map(anomaly => anomaly.day), [2, 3, 5, 6, 8]);
  assert.equal(getDailyAnomaly(2)?.id, 'mirror');
  assert.equal(getDailyAnomaly(2)?.tier, 'subtle');
  assert.equal(getDailyAnomaly(2)?.zone, 'bedroom');
  assert.equal(getDailyAnomaly(3)?.id, 'corridor-shadow');
  assert.equal(getDailyAnomaly(5)?.id, 'drifting-prop');
  assert.equal(getDailyAnomaly(6)?.id, 'false-door');
  assert.equal(getDailyAnomaly(6)?.tier, 'hard');
  assert.equal(getDailyAnomaly(8)?.id, 'archive-presence');
  assert.equal(getDailyAnomaly(8)?.safeZoneBreach, true);
  for (const day of [1, 4, 7, 9, 10, 0, 2.5, Number.NaN]) {
    assert.equal(getDailyAnomaly(day), null);
  }
});

test('anomaly reports are accepted only for judged days 2 through 9', () => {
  for (let day = 2; day <= 9; day += 1) assert.equal(isAnomalyReportDay(day), true);
  for (const day of [1, 10, 0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isAnomalyReportDay(day), false);
  }
});

test('report normalization drops invalid entries, duplicate days, and non-array input', () => {
  assert.deepEqual(normalizeAnomalyReports([
    '5:clear', '2:flagged', '2:clear', '3:maybe', '10:clear', 'bad', 7, '8:flagged', '3:clear'
  ]), ['2:flagged', '3:clear', '5:clear', '8:flagged']);
  assert.deepEqual(normalizeAnomalyReports(null), []);
  assert.deepEqual(normalizeAnomalyReports({ '2': 'flagged' }), []);
  assert.deepEqual(normalizeAnomalyReports(['9:flagged', '1:clear', 'unknown']), ['9:flagged']);
});

test('setting a report replaces the day without mutating prior entries', () => {
  const original = Object.freeze(['3:clear']);
  const withReport = setAnomalyReport(original, 2, 'flagged');
  assert.deepEqual(withReport, ['2:flagged', '3:clear']);
  assert.deepEqual(original, ['3:clear']);
  assert.equal(getAnomalyReport(withReport, 2), 'flagged');
  assert.equal(getAnomalyReport(withReport, 3), 'clear');
  assert.equal(getAnomalyReport(withReport, 4), undefined);

  assert.deepEqual(setAnomalyReport(withReport, 2, 'clear'), ['2:clear', '3:clear']);
  assert.deepEqual(setAnomalyReport(withReport, 1, 'flagged'), ['2:flagged', '3:clear']);
  assert.deepEqual(setAnomalyReport(withReport, 10, 'clear'), ['2:flagged', '3:clear']);
  assert.deepEqual(setAnomalyReport(withReport, 4, 'unexpected'), ['2:flagged', '3:clear']);
});

test('evaluating a scheduled day classifies unreported, matched, and missed reports', () => {
  const unreported = evaluateAnomalyDay([], 2);
  assert.equal(unreported.present, true);
  assert.equal(unreported.anomalyId, 'mirror');
  assert.equal(unreported.scheduled?.id, 'mirror');
  assert.equal(unreported.report, undefined);
  assert.equal(unreported.outcome, 'unreported');

  const matched = evaluateAnomalyDay(['2:flagged'], 2);
  assert.equal(matched.present, true);
  assert.equal(matched.outcome, 'matched');

  const missed = evaluateAnomalyDay(['2:clear'], 2);
  assert.equal(missed.present, true);
  assert.equal(missed.outcome, 'missed');
});

test('a missed anomaly carries over until a later flagged report acknowledges it', () => {
  assert.equal(getCarryoverAnomaly(['2:clear'], 2), null);
  assert.equal(getCarryoverAnomaly(['2:clear'], 3), 'mirror');
  assert.equal(isAnomalyPresent(['2:clear'], 4), true);

  const quietWithCarryover = evaluateAnomalyDay(['2:clear'], 4);
  assert.equal(quietWithCarryover.present, true);
  assert.equal(quietWithCarryover.carryover, 'mirror');
  assert.equal(quietWithCarryover.anomalyId, 'mirror');
  assert.equal(quietWithCarryover.report, undefined);
  assert.equal(quietWithCarryover.outcome, 'unreported');

  assert.equal(getCarryoverAnomaly(['2:clear'], 4), 'mirror');
  assert.equal(getCarryoverAnomaly(['2:clear', '4:flagged'], 5), null);
  assert.equal(getCarryoverAnomaly(['2:clear', '3:flagged'], 4), null);

  const scheduledAndCarryover = evaluateAnomalyDay(['2:clear'], 3);
  assert.equal(scheduledAndCarryover.carryover, 'mirror');
  assert.equal(scheduledAndCarryover.anomalyId, 'corridor-shadow');
  assert.equal(scheduledAndCarryover.present, true);

  assert.equal(getCarryoverAnomaly(['2:clear', '3:clear'], 4), 'corridor-shadow');
  assert.equal(evaluateAnomalyDay(['2:clear', '3:clear', '4:clear'], 4).outcome, 'missed');
  assert.equal(evaluateAnomalyDay(['2:clear', '3:clear', '4:flagged'], 4).outcome, 'matched');
});

test('reports on normal days distinguish quiet from false alarms and do not punish legacy saves', () => {
  assert.equal(evaluateAnomalyDay([], 4).present, false);
  assert.equal(evaluateAnomalyDay([], 4).outcome, 'unreported');
  assert.equal(isAnomalyPresent([], 4), false);

  const quiet = evaluateAnomalyDay(['2:flagged', '3:flagged', '4:clear'], 4);
  assert.equal(quiet.present, false);
  assert.equal(quiet.outcome, 'quiet');

  const falseAlarm = evaluateAnomalyDay(['2:flagged', '3:flagged', '4:flagged'], 4);
  assert.equal(falseAlarm.present, false);
  assert.equal(falseAlarm.outcome, 'false-alarm');

  assert.equal(getAnomalyReport([], 10), undefined);
});

test('false alarm pressure counts only unmatched flagged days and keeps next-day carryover', () => {
  assert.equal(getFalseAlarmCount([]), 0);
  assert.equal(getFalseAlarmCount(['2:flagged', '3:flagged', '4:flagged']), 1);
  assert.equal(getFalseAlarmCount(['2:flagged', '3:flagged', '4:flagged', '7:flagged']), 2);
  assert.equal(getFalseAlarmCount(['2:clear', '3:flagged']), 0, 'a flagged day with unresolved carryover is not a false alarm');
  assert.equal(getFalseAlarmCount(['2:flagged', '3:flagged', '4:clear', '5:flagged', '6:flagged']), 0);
  assert.deepEqual(getAnomalyAftermath(['2:clear'], 4), { carryover: 'mirror', falseAlarmCount: 0 });
  assert.deepEqual(getAnomalyAftermath(['2:flagged', '3:flagged', '4:flagged'], 5), { carryover: null, falseAlarmCount: 1 });
});

test('gameplay wiring keeps scheduled anomalies, aftermath, and notebook records truthful', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /canTriggerMirrorVisitor\(state\.day\)/);
  assert.match(main, /isFirstCoreInspection && getDailyAnomaly\(state\.day\)\?\.id === 'corridor-shadow'/);
  assert.match(main, /if \(state\.day === 5\) \{\s*for \(const prop of driftingProps\)/);
  assert.match(main, /carryoverAnomaly === 'corridor-shadow'/);
  assert.match(main, /carryoverAnomaly === 'mirror'/);
  assert.match(main, /carryoverAnomaly === 'false-door'/);
  assert.match(main, /carryoverAnomaly === 'archive-presence'/);
  assert.match(main, /if \(state\.day >= 2\) \{[\s\S]*?reportLabels\[report\]/);
  assert.doesNotMatch(main, /notebook[\s\S]{0,1600}(matched|missed|false-alarm|outcome)/);
});
