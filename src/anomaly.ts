export type AnomalyId = 'mirror' | 'corridor-shadow' | 'drifting-prop' | 'false-door' | 'archive-presence';
export type AnomalyTier = 'subtle' | 'clear' | 'hard';
export type AnomalyZone = 'bedroom' | 'corridor' | 'archive';
export type AnomalyReportDecision = 'clear' | 'flagged';
export type AnomalyOutcome = 'quiet' | 'matched' | 'missed' | 'false-alarm' | 'unreported';

export type DailyAnomaly = {
  day: number;
  id: AnomalyId;
  tier: AnomalyTier;
  zone: AnomalyZone;
  safeZoneBreach?: boolean;
};

export type AnomalyDayEvaluation = {
  day: number;
  scheduled: DailyAnomaly | null;
  carryover: AnomalyId | null;
  present: boolean;
  anomalyId: AnomalyId | null;
  report: AnomalyReportDecision | undefined;
  outcome: AnomalyOutcome;
};

export const ANOMALY_REPORT_LABELS: Record<AnomalyReportDecision, string> = {
  clear: '이상 없음',
  flagged: '이상 있음'
};

export const DAILY_ANOMALY_SCHEDULE: readonly DailyAnomaly[] = [
  { day: 2, id: 'mirror', tier: 'subtle', zone: 'bedroom' },
  { day: 3, id: 'corridor-shadow', tier: 'clear', zone: 'corridor' },
  { day: 5, id: 'drifting-prop', tier: 'subtle', zone: 'bedroom' },
  { day: 6, id: 'false-door', tier: 'hard', zone: 'corridor' },
  { day: 8, id: 'archive-presence', tier: 'hard', zone: 'archive', safeZoneBreach: true }
];

const REPORT_ENTRY = /^([2-9]):(clear|flagged)$/;

function parseReportEntry(entry: string): { day: number; decision: AnomalyReportDecision } | null {
  const match = REPORT_ENTRY.exec(entry);
  if (!match) return null;
  return { day: Number(match[1]), decision: match[2] as AnomalyReportDecision };
}

function sortReportEntries(entries: string[]): string[] {
  return entries.sort((a, b) => Number(a.split(':')[0]) - Number(b.split(':')[0]));
}

/** Reports are accepted only for the judged days, DAY 2 through DAY 9. */
export function isAnomalyReportDay(day: number): boolean {
  return Number.isInteger(day) && day >= 2 && day <= 9;
}

/** Returns the scheduled physical anomaly for one day, if the day has one. */
export function getDailyAnomaly(day: number): DailyAnomaly | null {
  return DAILY_ANOMALY_SCHEDULE.find(anomaly => anomaly.day === day) ?? null;
}

/** Keeps one valid entry per judged day, sorted by day. Invalid entries are dropped. */
export function normalizeAnomalyReports(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const byDay = new Map<number, AnomalyReportDecision>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const parsed = parseReportEntry(item);
    if (!parsed || byDay.has(parsed.day)) continue;
    byDay.set(parsed.day, parsed.decision);
  }
  return sortReportEntries([...byDay.entries()].map(([day, decision]) => `${day}:${decision}`));
}

export function getAnomalyReport(entries: readonly string[], day: number): AnomalyReportDecision | undefined {
  if (!isAnomalyReportDay(day)) return undefined;
  for (const entry of entries) {
    const parsed = parseReportEntry(entry);
    if (parsed?.day === day) return parsed.decision;
  }
  return undefined;
}

/** Records or replaces one day's report without mutating the saved entries. */
export function setAnomalyReport(
  entries: readonly string[],
  day: number,
  decision: AnomalyReportDecision
): string[] {
  const normalized = normalizeAnomalyReports(entries);
  if (!isAnomalyReportDay(day) || (decision !== 'clear' && decision !== 'flagged')) return normalized;
  const next = normalized.filter(entry => !entry.startsWith(`${day}:`));
  next.push(`${day}:${decision}`);
  return sortReportEntries(next);
}

/** A missed anomaly remains visible as the next day's physical anomaly until acknowledged. */
export function getCarryoverAnomaly(entries: readonly string[], day: number): AnomalyId | null {
  if (!Number.isInteger(day) || day < 2) return null;
  const normalized = normalizeAnomalyReports(entries);
  let carryover: AnomalyId | null = null;
  const lastPriorDay = Math.min(9, day - 1);
  for (let priorDay = 2; priorDay <= lastPriorDay; priorDay += 1) {
    const report = getAnomalyReport(normalized, priorDay);
    if (report === undefined) continue;
    const scheduled = getDailyAnomaly(priorDay);
    const present = scheduled !== null || carryover !== null;
    if (!present) {
      carryover = null;
      continue;
    }
    if (report === 'clear') carryover = scheduled?.id ?? carryover;
    else carryover = null;
  }
  return carryover;
}

export function isAnomalyPresent(entries: readonly string[], day: number): boolean {
  return getDailyAnomaly(day) !== null || getCarryoverAnomaly(entries, day) !== null;
}

export type AnomalyAftermath = {
  carryover: AnomalyId | null;
  falseAlarmCount: number;
};

/** Counts days where the player reported an anomaly that was not physically present. */
export function getFalseAlarmCount(entries: readonly string[]): number {
  const normalized = normalizeAnomalyReports(entries);
  let count = 0;
  for (let day = 2; day <= 9; day += 1) {
    if (evaluateAnomalyDay(normalized, day).outcome === 'false-alarm') count += 1;
  }
  return count;
}

/** Returns the persistent next-day physical aftermath plus ambient tension from false alarms. */
export function getAnomalyAftermath(entries: readonly string[], day: number): AnomalyAftermath {
  return {
    carryover: getCarryoverAnomaly(entries, day),
    falseAlarmCount: getFalseAlarmCount(entries)
  };
}

export function evaluateAnomalyDay(entries: readonly string[], day: number): AnomalyDayEvaluation {
  const scheduled = getDailyAnomaly(day);
  const carryover = getCarryoverAnomaly(entries, day);
  const anomalyId = scheduled?.id ?? carryover;
  const present = anomalyId !== null;
  const report = getAnomalyReport(entries, day);
  let outcome: AnomalyOutcome = 'unreported';
  if (report !== undefined) {
    if (present) outcome = report === 'flagged' ? 'matched' : 'missed';
    else outcome = report === 'flagged' ? 'false-alarm' : 'quiet';
  }
  return { day, scheduled, carryover, present, anomalyId, report, outcome };
}
