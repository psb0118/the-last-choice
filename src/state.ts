import { normalizeAnomalyReports } from './anomaly.ts';

export type StoryChoice = 'help' | 'leave' | null;
export type StoryDecision = 'truth' | 'hide';
export type StoryEnding = 'truth' | 'escape' | 'stay' | null;
export type StoryState = {
  version: 4;
  choice: StoryChoice;
  inspected: string[];
  completedRunRecorded: boolean;
  finalConversationStarted: boolean;
  storyStep: number;
  storyChoices: StoryDecision[];
  /** Optional for compatibility with existing v4 saves. */
  storyDialogueHistory?: string[];
  /** Optional per-object inspection totals, retained across saves and days. */
  inspectionCounts?: Record<string, number>;
  /** Number of corridor departures followed by returns during the current day. */
  roomReturnCount?: number;
  /** Optional per-day anomaly reports, stored as "day:clear" or "day:flagged". */
  anomalyReports?: string[];
  truth: boolean;
  ending: StoryEnding;
  day: number;
  dayInspected: string[];
  dailyChoices: string[];
  trust: number;
  doubt: number;
  morningBriefed: boolean;
};
export const SAVE_KEY = 'the-last-choice-campaign-v4';
export const COMPLETED_RUNS_KEY = 'the-last-choice-completed-runs-v1';
export const createInitialState = (): StoryState => ({
  version: 4, choice: null, inspected: [], completedRunRecorded: false,
  finalConversationStarted: false, storyStep: 0, storyChoices: [], truth: false, ending: null,
  day: 1, dayInspected: [], dailyChoices: [], trust: 0, doubt: 0, morningBriefed: false
});
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.length <= 160)
    .slice(0, 200);
}

function normalizeDailyChoices(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seenDays = new Set<number>();
  const choices: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const match = /^(10|[1-9]):(trust|doubt)$/.exec(item);
    if (!match) continue;
    const day = Number(match[1]);
    if (seenDays.has(day)) continue;
    seenDays.add(day);
    choices.push(item);
  }
  return choices;
}

function normalizeScore(value: unknown): number {
  // Each of the ten mornings contributes at most one point to either score.
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 10
    ? Number(value)
    : 0;
}

/**
 * Recover valid fields independently. A damaged counter should not erase a
 * player's otherwise healthy campaign progress.
 */
function normalizeState(value: unknown): StoryState {
  if (!isRecord(value) || value.version !== 4) return createInitialState();

  const initial = createInitialState();
  const choice: StoryChoice = value.choice === 'help' || value.choice === 'leave'
    ? value.choice
    : null;
  const ending: StoryEnding = value.ending === 'truth' || value.ending === 'escape' || value.ending === 'stay'
    ? value.ending
    : null;
  const storyChoices = Array.isArray(value.storyChoices)
    ? value.storyChoices.filter((item): item is StoryDecision => item === 'truth' || item === 'hide').slice(0, 4)
    : [];
  const dialogueHistory = Array.isArray(value.storyDialogueHistory)
    ? value.storyDialogueHistory.filter((item): item is string =>
        typeof item === 'string'
        && /^(0|1|2):(truth|trust|doubt|truth-final|stay|claim-files|claim-first-photo|confront-maintenance)$/.test(item)
      ).slice(0, 4)
    : undefined;

  let inspectionCounts: Record<string, number> | undefined;
  if (value.inspectionCounts !== undefined) {
    inspectionCounts = {};
    if (isRecord(value.inspectionCounts)) {
      for (const [key, count] of Object.entries(value.inspectionCounts)) {
        if (key.length > 0 && key.length <= 160 && Number.isSafeInteger(count)
          && Number(count) >= 0 && Number(count) <= 100) {
          inspectionCounts[key] = Number(count);
        }
      }
    }
  }

  const roomReturnCount = value.roomReturnCount === undefined
    ? undefined
    : Number.isInteger(value.roomReturnCount) && Number(value.roomReturnCount) >= 0 && Number(value.roomReturnCount) <= 8
      ? Number(value.roomReturnCount)
      : 0;
  const anomalyReports = value.anomalyReports === undefined
    ? undefined
    : normalizeAnomalyReports(value.anomalyReports);

  return {
    ...initial,
    choice,
    inspected: normalizeStringArray(value.inspected),
    completedRunRecorded: typeof value.completedRunRecorded === 'boolean' ? value.completedRunRecorded : false,
    finalConversationStarted: typeof value.finalConversationStarted === 'boolean' ? value.finalConversationStarted : false,
    storyStep: Number.isInteger(value.storyStep) && Number(value.storyStep) >= 0 && Number(value.storyStep) <= 4
      ? Number(value.storyStep)
      : 0,
    storyChoices,
    ...(value.storyDialogueHistory === undefined ? {} : { storyDialogueHistory: dialogueHistory ?? [] }),
    ...(inspectionCounts === undefined ? {} : { inspectionCounts }),
    ...(roomReturnCount === undefined ? {} : { roomReturnCount }),
    ...(anomalyReports === undefined ? {} : { anomalyReports }),
    truth: typeof value.truth === 'boolean' ? value.truth : false,
    ending,
    day: Number.isInteger(value.day) && Number(value.day) >= 1 && Number(value.day) <= 10
      ? Number(value.day)
      : 1,
    dayInspected: normalizeStringArray(value.dayInspected),
    dailyChoices: normalizeDailyChoices(value.dailyChoices),
    trust: normalizeScore(value.trust),
    doubt: normalizeScore(value.doubt),
    morningBriefed: typeof value.morningBriefed === 'boolean' ? value.morningBriefed : false
  };
}
export function shouldResumeFinalConversation(state: StoryState): boolean {
  // Keep legacy v4 saves resumable, but do not require an unrelated initial-choice field.
  return state.day === 10 && (state.finalConversationStarted || state.choice !== null) && state.ending === null;
}

export const SAVE_RECOVERY_KEY = 'the-last-choice-save-recovery-v1';
let saveRecoveryNotice: 'preserved' | 'unavailable' | null = null;

/** Returns and clears the one-time notice produced while loading a damaged or unsupported save. */
export function consumeSaveRecoveryNotice(): 'preserved' | 'unavailable' | null {
  const notice = saveRecoveryNotice;
  saveRecoveryNotice = null;
  return notice;
}

function preserveUnrecognizedSave(raw: string): void {
  try {
    const previousRaw = localStorage.getItem(SAVE_RECOVERY_KEY);
    const previous: unknown = previousRaw ? JSON.parse(previousRaw) : [];
    const entries = Array.isArray(previous) ? previous.filter((entry) =>
      isRecord(entry) && typeof entry.raw === 'string' && typeof entry.reason === 'string'
    ) : [];
    entries.push({
      reason: 'unrecognized-save',
      timestamp: Date.now(),
      raw
    });
    localStorage.setItem(SAVE_RECOVERY_KEY, JSON.stringify(entries.slice(-3)));
    saveRecoveryNotice = 'preserved';
  } catch {
    saveRecoveryNotice = 'unavailable';
  }
}

export function loadState(): StoryState {
  saveRecoveryNotice = null;
  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return createInitialState();
  }
  if (!raw) return createInitialState();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    preserveUnrecognizedSave(raw);
    return createInitialState();
  }

  if (!isRecord(parsed) || parsed.version !== 4) {
    preserveUnrecognizedSave(raw);
    return createInitialState();
  }
  return normalizeState(parsed);
}
export function saveState(state: StoryState): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
export function getCompletedRuns(): number {
  try {
    const value = Number(localStorage.getItem(COMPLETED_RUNS_KEY) ?? '0');
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch { return 0; }
}
export function recordCompletedRun(state: StoryState): number {
  const current = getCompletedRuns();
  if (state.ending === null || state.completedRunRecorded) return current;

  const next = current + 1;
  // Persist the idempotency flag before incrementing the separate counter.
  // If the primary save fails, do not change the completed-run total.
  state.completedRunRecorded = true;
  if (!saveState(state)) {
    state.completedRunRecorded = false;
    return current;
  }

  try {
    localStorage.setItem(COMPLETED_RUNS_KEY, String(next));
    return next;
  } catch {
    // Best-effort rollback: a later save from the game loop also persists false.
    state.completedRunRecorded = false;
    saveState(state);
    return current;
  }
}


export type EndingHistoryRecord = {
  ending: Exclude<StoryEnding, null>;
  run: number;
  day: number;
  clues: number;
  trust: number;
  doubt: number;
  choice: StoryChoice;
  /** Optional for compatibility with older ending-history records. */
  firstInspected?: string;
  /** Optional most-inspected core clue, calculated from this run's actual counts. */
  mostInspected?: string;
  /** Optional side investigations not inspected in this run; older records omit this field. */
  uninspectedOptional?: string[];
  timestamp: number;
};
export const ENDING_HISTORY_KEY = 'the-last-choice-ending-history-v1';

const CORE_CLUE_IDS = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'] as const;
const OPTIONAL_INVESTIGATION_IDS = ['maintenance-log','maintenance-breaker'] as const;

function isValidHistoryScore(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 10;
}

function normalizeEndingHistoryRecord(value: unknown): EndingHistoryRecord | null {
  if (!isRecord(value)) return null;
  if (value.ending !== 'truth' && value.ending !== 'escape' && value.ending !== 'stay') return null;
  if (!Number.isSafeInteger(value.run) || Number(value.run) < 1) return null;
  if (!Number.isInteger(value.day) || Number(value.day) < 1 || Number(value.day) > 10) return null;
  if (!Number.isInteger(value.clues) || Number(value.clues) < 0 || Number(value.clues) > CORE_CLUE_IDS.length) return null;
  if (!isValidHistoryScore(value.trust) || !isValidHistoryScore(value.doubt)) return null;
  if (!Number.isSafeInteger(value.timestamp) || Number(value.timestamp) <= 0) return null;
  if (value.choice !== undefined && value.choice !== null && value.choice !== 'help' && value.choice !== 'leave') return null;

  const record: EndingHistoryRecord = {
    ending: value.ending,
    run: Number(value.run),
    day: Number(value.day),
    clues: Number(value.clues),
    trust: Number(value.trust),
    doubt: Number(value.doubt),
    choice: value.choice === 'help' || value.choice === 'leave' ? value.choice : null,
    timestamp: Number(value.timestamp)
  };
  if (typeof value.firstInspected === 'string' && (CORE_CLUE_IDS as readonly string[]).includes(value.firstInspected)) {
    record.firstInspected = value.firstInspected;
  }
  if (typeof value.mostInspected === 'string' && (CORE_CLUE_IDS as readonly string[]).includes(value.mostInspected)) {
    record.mostInspected = value.mostInspected;
  }
  if (Array.isArray(value.uninspectedOptional)) {
    record.uninspectedOptional = [...new Set(value.uninspectedOptional.filter(
      (id): id is typeof OPTIONAL_INVESTIGATION_IDS[number] =>
        typeof id === 'string' && (OPTIONAL_INVESTIGATION_IDS as readonly string[]).includes(id)
    ))];
  }
  return record;
}

export function getEndingHistory(): EndingHistoryRecord[] {
  try {
    const raw = localStorage.getItem(ENDING_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeEndingHistoryRecord)
      .filter((item): item is EndingHistoryRecord => item !== null)
      .slice(-30);
  } catch { return []; }
}

export function getNextEndingRunNumber(
  history: readonly Pick<EndingHistoryRecord, 'run'>[],
  completedRuns: number
): number {
  const highestHistoryRun = history.reduce(
    (highest, item) => Number.isSafeInteger(item.run) && item.run > highest ? item.run : highest,
    0
  );
  const safeCompletedRuns = Number.isSafeInteger(completedRuns) && completedRuns >= 0
    ? completedRuns
    : 0;
  return Math.max(highestHistoryRun, safeCompletedRuns) + 1;
}

export function recordEndingHistory(state: StoryState): EndingHistoryRecord[] {
  if (!state.ending || state.completedRunRecorded) return getEndingHistory();
  const history = getEndingHistory();
  const clueIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const firstInspected = state.inspected.find(id => clueIds.includes(id));
  const mostInspected = clueIds
    .filter(id => (state.inspectionCounts?.[id] ?? 0) > 0)
    .sort((a, b) => (state.inspectionCounts?.[b] ?? 0) - (state.inspectionCounts?.[a] ?? 0)
      || state.inspected.indexOf(a) - state.inspected.indexOf(b))[0];
  const optionalInvestigationIds = ['maintenance-log', 'maintenance-breaker'];
  const uninspectedOptional = optionalInvestigationIds.filter(id => !state.inspected.includes(id));
  const record: EndingHistoryRecord = {
    ending: state.ending,
    run: getNextEndingRunNumber(history, getCompletedRuns()),
    day: state.day,
    clues: clueIds.filter(id => state.inspected.includes(id)).length,
    trust: state.trust,
    doubt: state.doubt,
    choice: state.choice,
    ...(firstInspected ? { firstInspected } : {}),
    ...(mostInspected ? { mostInspected } : {}),
    uninspectedOptional,
    timestamp: Date.now()
  };
  history.push(record);
  try { localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify(history.slice(-30))); } catch { /* History is optional. */ }
  return history;
}
