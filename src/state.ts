export type StoryChoice = 'help' | 'leave' | null;
export type StoryDecision = 'truth' | 'hide';
export type StoryEnding = 'truth' | 'escape' | 'stay' | null;
export type StoryState = {
  version: 3;
  choice: StoryChoice;
  inspected: string[];
  completedRunRecorded: boolean;
  storyStep: number;
  storyChoices: StoryDecision[];
  truth: boolean;
  ending: StoryEnding;
};
export const SAVE_KEY = 'the-last-choice-save-v3';
const LEGACY_SAVE_KEY = 'the-last-choice-save-v1';
export const COMPLETED_RUNS_KEY = 'the-last-choice-completed-runs-v1';
export const createInitialState = (): StoryState => ({
  version: 3, choice: null, inspected: [], completedRunRecorded: false,
  storyStep: 0, storyChoices: [], truth: false, ending: null
});

function isValidState(value: unknown): value is StoryState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.version === 3
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected) && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean'
    && Number.isInteger(v.storyStep) && Number(v.storyStep) >= 0 && Number(v.storyStep) <= 4
    && Array.isArray(v.storyChoices) && v.storyChoices.every(item => item === 'truth' || item === 'hide')
    && typeof v.truth === 'boolean'
    && (v.ending === null || v.ending === 'truth' || v.ending === 'escape' || v.ending === 'stay');
}

function migrateState(value: unknown): StoryState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.version === 3) return isValidState(v) ? v : null;
  if ((v.version === 1 || v.version === 2)
    && (v.choice === null || v.choice === 'help' || v.choice === 'leave')
    && Array.isArray(v.inspected) && v.inspected.every(item => typeof item === 'string')
    && typeof v.completedRunRecorded === 'boolean') {
    const priorStep = v.version === 2 && Number.isInteger(v.storyStep) ? Number(v.storyStep) : 0;
    const priorTruth = v.version === 2 && typeof v.truth === 'boolean' ? v.truth : false;
    const priorEnding = v.version === 2 && (v.ending === null || v.ending === 'truth' || v.ending === 'escape' || v.ending === 'stay') ? v.ending : null;
    return {
      version: 3, choice: v.choice, inspected: v.inspected,
      completedRunRecorded: priorEnding !== null && v.completedRunRecorded,
      storyStep: Math.max(0, Math.min(4, priorStep)),
      storyChoices: [],
      truth: priorTruth,
      ending: priorEnding
    };
  }
  return null;
}

export function loadState(): StoryState {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    const migrated = migrateState(parsed);
    if (!migrated) return createInitialState();
    if (migrated.version !== (parsed as { version?: number }).version) saveState(migrated);
    return migrated;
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
