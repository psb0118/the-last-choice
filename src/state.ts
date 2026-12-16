export type StoryChoice = 'help' | 'leave' | null;
export type StoryDecision = 'truth' | 'hide';
export type StoryEnding = 'truth' | 'escape' | 'stay' | null;
export type StoryState = {
  version: 4;
  choice: StoryChoice;
  inspected: string[];
  completedRunRecorded: boolean;
  storyStep: number;
  storyChoices: StoryDecision[];
  /** Optional for compatibility with existing v4 saves. */
  storyDialogueHistory?: string[];
  /** Optional per-object inspection totals, retained across saves and days. */
  inspectionCounts?: Record<string, number>;
  /** Number of corridor departures followed by returns during the current day. */
  roomReturnCount?: number;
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
  storyStep: 0, storyChoices: [], storyDialogueHistory: [], truth: false, ending: null,
  day: 1, dayInspected: [], dailyChoices: [], trust: 0, doubt: 0, morningBriefed: false, roomReturnCount: 0
});
function isValidState(value: unknown): value is StoryState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.version === 4
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected) && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean'
    && Number.isInteger(v.storyStep) && Number(v.storyStep) >= 0 && Number(v.storyStep) <= 4
    && Array.isArray(v.storyChoices) && v.storyChoices.every(item => item === 'truth' || item === 'hide')
    && (v.storyDialogueHistory === undefined || (Array.isArray(v.storyDialogueHistory) && v.storyDialogueHistory.every(item => typeof item === 'string' && /^(0|1|2):(truth|trust|doubt|truth-final|stay|claim-files|claim-first-photo|confront-maintenance)$/.test(item))))
    && (v.inspectionCounts === undefined || (!!v.inspectionCounts && typeof v.inspectionCounts === 'object' && !Array.isArray(v.inspectionCounts) && Object.entries(v.inspectionCounts as Record<string, unknown>).every(([key,count]) => key.length > 0 && Number.isInteger(count) && Number(count) >= 0 && Number(count) <= 100)))
    && (v.roomReturnCount === undefined || (Number.isInteger(v.roomReturnCount) && Number(v.roomReturnCount) >= 0 && Number(v.roomReturnCount) <= 8))
    && typeof v.truth === 'boolean'
    && (v.ending === null || v.ending === 'truth' || v.ending === 'escape' || v.ending === 'stay')
    && Number.isInteger(v.day) && Number(v.day) >= 1 && Number(v.day) <= 10
    && Array.isArray(v.dayInspected) && v.dayInspected.every(item => typeof item === 'string')
    && Array.isArray(v.dailyChoices) && v.dailyChoices.every(item => typeof item === 'string')
    && Number.isFinite(v.trust) && Number.isFinite(v.doubt)
    && typeof v.morningBriefed === 'boolean';
}
export function shouldResumeFinalConversation(state: StoryState): boolean {
  return state.day === 10 && state.choice !== null && state.ending === null;
}

export function loadState(): StoryState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    return isValidState(parsed) ? parsed : createInitialState();
  } catch { return createInitialState(); }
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

export function getEndingHistory(): EndingHistoryRecord[] {
  try {
    const raw = localStorage.getItem(ENDING_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is EndingHistoryRecord =>
      !!item && typeof item === 'object'
      && (item.ending === 'truth' || item.ending === 'escape' || item.ending === 'stay')
      && Number.isInteger(item.run) && Number.isInteger(item.day)
      && Number.isInteger(item.clues) && Number.isFinite(item.trust)
      && Number.isFinite(item.doubt) && Number.isFinite(item.timestamp)
      && (item.firstInspected === undefined || typeof item.firstInspected === 'string')
      && (item.mostInspected === undefined || typeof item.mostInspected === 'string')
      && (item.uninspectedOptional === undefined || (Array.isArray(item.uninspectedOptional) && item.uninspectedOptional.every((id: unknown) => id === 'maintenance-log' || id === 'maintenance-breaker')))
    );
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
