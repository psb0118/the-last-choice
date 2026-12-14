export type StoryChoice = 'help' | 'leave' | null;
export type StoryEnding = 'truth' | 'escape' | 'stay' | null;
export type StoryState = {
  version: 2;
  choice: StoryChoice;
  inspected: string[];
  completedRunRecorded: boolean;
  storyStep: number;
  truth: boolean;
  ending: StoryEnding;
};
export const SAVE_KEY = 'the-last-choice-save-v1';
export const COMPLETED_RUNS_KEY = 'the-last-choice-completed-runs-v1';
export const createInitialState = (): StoryState => ({
  version: 2, choice: null, inspected: [], completedRunRecorded: false,
  storyStep: 0, truth: false, ending: null
});

function isValidState(value: unknown): value is StoryState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.version === 2
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected)
    && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean'
    && Number.isInteger(v.storyStep) && Number(v.storyStep) >= 0 && Number(v.storyStep) <= 4
    && typeof v.truth === 'boolean'
    && (v.ending === null || v.ending === 'truth' || v.ending === 'escape' || v.ending === 'stay');
}

function migrateState(value: unknown): StoryState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.version === 2) return isValidState(v) ? v : null;
  // Preserve valid version-1 progress instead of discarding an existing player's clues.
  if (v.version === 1
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected) && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean') {
    return {
      version: 2,
      choice: v.choice,
      inspected: v.inspected,
      completedRunRecorded: v.completedRunRecorded,
      storyStep: 0,
      truth: false,
      ending: null
    };
  }
  return null;
}

export function loadState(): StoryState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    return migrateState(parsed) ?? createInitialState();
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
  if (state.ending === null || state.completedRunRecorded) return getCompletedRuns();
  const next = getCompletedRuns() + 1;
  try { localStorage.setItem(COMPLETED_RUNS_KEY, String(next)); } catch { /* Storage is optional. */ }
  state.completedRunRecorded = true;
  saveState(state);
  return next;
}
