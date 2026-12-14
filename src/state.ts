export type StoryChoice = 'help' | 'leave' | null;
export type StoryState = { version: 1; choice: StoryChoice; inspected: string[]; completedRunRecorded: boolean };
export const SAVE_KEY = 'the-last-choice-save-v1';
export const COMPLETED_RUNS_KEY = 'the-last-choice-completed-runs-v1';
export const createInitialState = (): StoryState => ({ version: 1, choice: null, inspected: [], completedRunRecorded: false });

function isValidState(value: unknown): value is StoryState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.version === 1
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected)
    && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean';
}

export function loadState(): StoryState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    return isValidState(parsed) ? parsed : createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveState(state: StoryState): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* Storage is optional. */ }
}

export function getCompletedRuns(): number {
  try {
    const value = Number(localStorage.getItem(COMPLETED_RUNS_KEY) ?? '0');
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch { return 0; }
}

export function recordCompletedRun(state: StoryState): number {
  if (!state.choice || state.completedRunRecorded) return getCompletedRuns();
  const next = getCompletedRuns() + 1;
  try { localStorage.setItem(COMPLETED_RUNS_KEY, String(next)); } catch { /* Storage is optional. */ }
  state.completedRunRecorded = true;
  saveState(state);
  return next;
}
