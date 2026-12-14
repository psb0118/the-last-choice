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
  storyStep: 0, storyChoices: [], truth: false, ending: null,
  day: 1, dayInspected: [], dailyChoices: [], trust: 0, doubt: 0, morningBriefed: false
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
    && typeof v.truth === 'boolean'
    && (v.ending === null || v.ending === 'truth' || v.ending === 'escape' || v.ending === 'stay')
    && Number.isInteger(v.day) && Number(v.day) >= 1 && Number(v.day) <= 10
    && Array.isArray(v.dayInspected) && v.dayInspected.every(item => typeof item === 'string')
    && Array.isArray(v.dailyChoices) && v.dailyChoices.every(item => typeof item === 'string')
    && Number.isFinite(v.trust) && Number.isFinite(v.doubt)
    && typeof v.morningBriefed === 'boolean';
}
export function loadState(): StoryState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed: unknown = JSON.parse(raw);
    return isValidState(parsed) ? parsed : createInitialState();
  } catch { return createInitialState(); }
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
