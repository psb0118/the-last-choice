import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_KEY,
  SAVE_RECOVERY_KEY,
  COMPLETED_RUNS_KEY,
  ENDING_HISTORY_KEY,
  createInitialState,
  loadState,
  consumeSaveRecoveryNotice,
  saveState,
  getCompletedRuns,
  recordCompletedRun,
  getEndingHistory,
  recordEndingHistory,
  shouldResumeFinalConversation
} from '../src/state.ts';

function createStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); }
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: createStorage()
  });
});

test('save and load preserve investigation, daily progress, choices and NPC memory', () => {
  const state = createInitialState();
  state.inspected = ['photo', 'clock', 'mirror'];
  state.inspectionCounts = { photo: 3, clock: 1, mirror: 2 };
  state.day = 4;
  state.dayInspected = ['drawer-paper'];
  state.dailyChoices = ['1:trust', '2:doubt', '3:trust', '4:doubt'];
  state.trust = 4;
  state.doubt = 2;
  state.choice = 'leave';
  state.completedRunRecorded = true;
  state.storyStep = 2;
  state.storyChoices = ['truth', 'hide'];
  state.storyDialogueHistory = ['0:truth', '1:trust', '2:stay'];
  state.truth = true;
  state.ending = 'stay';
  state.roomReturnCount = 8;
  state.morningBriefed = true;

  saveState(state);
  assert.deepEqual(loadState(), state);
});

test('older valid v4 saves without optional memory fields remain loadable', () => {
  const state = createInitialState();
  delete state.inspectionCounts;
  delete state.storyDialogueHistory;
  delete state.roomReturnCount;
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));

  const loaded = loadState();
  assert.equal(loaded.version, 4);
  assert.deepEqual(loaded.inspected, []);
  assert.equal(loaded.inspectionCounts, undefined);
  assert.equal(loaded.storyDialogueHistory, undefined);
  assert.equal(loaded.roomReturnCount, undefined);
});

test('malformed JSON and unsupported save versions safely fall back to a fresh state', () => {
  localStorage.setItem(SAVE_KEY, '{not valid json');
  assert.deepEqual(loadState(), createInitialState());

  localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialState(), version: 3 }));
  assert.deepEqual(loadState(), createInitialState());
});

test('unrecognized saves are preserved separately before a fresh state is returned', () => {
  const malformed = '{broken campaign save';
  localStorage.setItem(SAVE_KEY, malformed);

  assert.deepEqual(loadState(), createInitialState());
  assert.equal(consumeSaveRecoveryNotice(), 'preserved');
  const recovery = JSON.parse(localStorage.getItem(SAVE_RECOVERY_KEY));
  assert.equal(recovery.length, 1);
  assert.equal(recovery[0].reason, 'unrecognized-save');
  assert.equal(recovery[0].raw, malformed);

  const unsupported = JSON.stringify({ ...createInitialState(), version: 3 });
  localStorage.setItem(SAVE_KEY, unsupported);
  assert.deepEqual(loadState(), createInitialState());
  assert.equal(consumeSaveRecoveryNotice(), 'preserved');
  const updatedRecovery = JSON.parse(localStorage.getItem(SAVE_RECOVERY_KEY));
  assert.equal(updatedRecovery.length, 2);
  assert.equal(updatedRecovery[1].raw, unsupported);
});

test('recovery backup failure is reported without preventing a fresh game state', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) { return key === SAVE_KEY ? '{broken save' : null; },
      setItem() { throw new Error('QuotaExceededError'); }
    }
  });

  assert.deepEqual(loadState(), createInitialState());
  assert.equal(consumeSaveRecoveryNotice(), 'unavailable');
});

test('partially damaged v4 saves recover valid progress and reset only invalid fields', () => {
  const damaged = {
    ...createInitialState(),
    day: 6,
    inspected: ['photo', 42, 'clock'],
    dayInspected: ['note', null],
    dailyChoices: ['1:trust', false, '2:doubt'],
    trust: 5,
    doubt: 'broken',
    storyStep: 99,
    storyChoices: ['truth', 'bad-choice', 'hide'],
    completedRunRecorded: true,
    morningBriefed: true,
    inspectionCounts: { photo: 4, clock: -1, mirror: 'many', note: 2 },
    roomReturnCount: 99,
    storyDialogueHistory: ['0:truth', 'bad-entry', '1:trust']
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(damaged));

  const loaded = loadState();
  assert.equal(loaded.day, 6);
  assert.deepEqual(loaded.inspected, ['photo', 'clock']);
  assert.deepEqual(loaded.dayInspected, ['note']);
  assert.deepEqual(loaded.dailyChoices, ['1:trust', '2:doubt']);
  assert.equal(loaded.trust, 5);
  assert.equal(loaded.doubt, 0);
  assert.equal(loaded.storyStep, 0);
  assert.deepEqual(loaded.storyChoices, ['truth', 'hide']);
  assert.equal(loaded.completedRunRecorded, true);
  assert.equal(loaded.morningBriefed, true);
  assert.deepEqual(loaded.inspectionCounts, { photo: 4, note: 2 });
  assert.equal(loaded.roomReturnCount, 0);
  assert.deepEqual(loaded.storyDialogueHistory, ['0:truth', '1:trust']);
});

test('invalid daily choices and relationship scores cannot distort recovered campaign state', () => {
  const damaged = {
    ...createInitialState(),
    dailyChoices: [
      '1:trust',
      '1:doubt',
      '2:trust',
      '11:doubt',
      '3:unknown',
      'not-a-day:trust',
      '4:doubt',
      42
    ],
    trust: 1e308,
    doubt: 2.5
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(damaged));

  const loaded = loadState();
  assert.deepEqual(loaded.dailyChoices, ['1:trust', '2:trust', '4:doubt']);
  assert.equal(loaded.trust, 0);
  assert.equal(loaded.doubt, 0);
});

test('valid relationship scores remain intact while negative scores are reset', () => {
  const saved = {
    ...createInitialState(),
    dailyChoices: ['10:doubt', '2:trust'],
    trust: 10,
    doubt: 3
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  assert.deepEqual(loadState().dailyChoices, ['10:doubt', '2:trust']);
  assert.equal(loadState().trust, 10);
  assert.equal(loadState().doubt, 3);

  saved.trust = -1;
  saved.doubt = 11;
  localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  assert.equal(loadState().trust, 0);
  assert.equal(loadState().doubt, 0);

  saved.trust = 11;
  saved.doubt = 10;
  localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  assert.equal(loadState().trust, 0);
  assert.equal(loadState().doubt, 10);
});

test('completed run count increments once and is retained in the saved state', () => {
  const state = createInitialState();
  assert.equal(getCompletedRuns(), 0);
  assert.equal(recordCompletedRun(state), 0);

  state.ending = 'truth';
  assert.equal(recordCompletedRun(state), 1);
  assert.equal(state.completedRunRecorded, true);
  assert.equal(getCompletedRuns(), 1);
  assert.equal(loadState().completedRunRecorded, true);

  assert.equal(recordCompletedRun(state), 1);
  assert.equal(getCompletedRuns(), 1);
  assert.equal(localStorage.getItem(COMPLETED_RUNS_KEY), '1');
});

test('ending history persists independently from the current run save', () => {
  const state = createInitialState();
  state.ending = 'escape';
  state.choice = 'help';
  state.day = 10;
  state.inspected = ['photo', 'clock', 'note', 'mirror', 'maintenance-log'];
  state.inspectionCounts = { photo: 3, clock: 1, note: 1, mirror: 2 };

  const history = recordEndingHistory(state);
  assert.equal(history.length, 1);
  assert.equal(history[0].ending, 'escape');
  assert.equal(history[0].run, 1);
  assert.equal(history[0].firstInspected, 'photo');
  assert.equal(history[0].mostInspected, 'photo');
  assert.deepEqual(history[0].uninspectedOptional, ['maintenance-breaker']);
  assert.deepEqual(getEndingHistory(), history);

  saveState(createInitialState());
  assert.deepEqual(getEndingHistory(), history);
  assert.equal(loadState().ending, null);
  assert.equal(localStorage.getItem(ENDING_HISTORY_KEY) !== null, true);
});

test('ending history ignores malformed records instead of exposing invalid entries', () => {
  localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify([
    { ending: 'truth', run: 1, day: 10, clues: 8, trust: 2, doubt: 0, timestamp: 123 },
    { ending: 'unknown', run: 2, day: 10, clues: 8, trust: 2, doubt: 0, timestamp: 124 },
    { ending: 'stay', run: 'three', day: 10, clues: 8, trust: 2, doubt: 0, timestamp: 125 }
  ]));

  const history = getEndingHistory();
  assert.equal(history.length, 1);
  assert.equal(history[0].ending, 'truth');
});


test('saveState reports blocked or full browser storage instead of silently claiming success', () => {
  const state = createInitialState();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem() { return null; },
      setItem() { throw new Error('QuotaExceededError'); }
    }
  });
  assert.equal(saveState(state), false);
});

test('loadState safely handles browser storage access being blocked', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('SecurityError'); }
  });
  assert.deepEqual(loadState(), createInitialState());
});

test('game save wrapper informs the player when persistence fails', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /const saved = saveState\(state\)/);
  assert.match(main, /저장 실패/);
  assert.match(main, /storageWarningShown/);
});


test('completed-run counter is not incremented when the primary save fails', () => {
  const state = createInitialState();
  state.ending = 'truth';
  const storage = createStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) { return storage.getItem(key); },
      setItem(key, value) {
        if (key === SAVE_KEY) throw new Error('QuotaExceededError');
        storage.setItem(key, value);
      }
    }
  });

  assert.equal(recordCompletedRun(state), 0);
  assert.equal(state.completedRunRecorded, false);
  assert.equal(getCompletedRuns(), 0);
});

test('completed-run counter failure rolls back the saved completion flag', () => {
  const state = createInitialState();
  state.ending = 'escape';
  const storage = createStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) { return storage.getItem(key); },
      setItem(key, value) {
        if (key === COMPLETED_RUNS_KEY) throw new Error('QuotaExceededError');
        storage.setItem(key, value);
      }
    }
  });

  assert.equal(recordCompletedRun(state), 0);
  assert.equal(state.completedRunRecorded, false);
  assert.equal(loadState().completedRunRecorded, false);
  assert.equal(getCompletedRuns(), 0);
});


test('final conversation resumes after reload from its own marker without requiring an unrelated choice', () => {
  const state = createInitialState();
  state.day = 10;
  state.finalConversationStarted = true;
  state.storyStep = 0;
  assert.equal(shouldResumeFinalConversation(state), true);

  state.ending = 'truth';
  assert.equal(shouldResumeFinalConversation(state), false);

  state.ending = null;
  state.finalConversationStarted = false;
  assert.equal(shouldResumeFinalConversation(state), false);

  // Older v4 saves used the initial choice as an indirect resume marker.
  state.choice = 'leave';
  assert.equal(shouldResumeFinalConversation(state), true);

  state.day = 9;
  assert.equal(shouldResumeFinalConversation(state), false);
});

test('older v4 saves without the final conversation marker remain readable', () => {
  const state = createInitialState();
  state.day = 10;
  state.choice = null;
  const legacy = { ...state };
  delete legacy.finalConversationStarted;
  localStorage.setItem(SAVE_KEY, JSON.stringify(legacy));

  const loaded = loadState();
  assert.equal(loaded.finalConversationStarted, false);
  assert.equal(shouldResumeFinalConversation(loaded), false);
});

test('game startup restores the saved final conversation instead of returning to free movement', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if \(shouldResumeFinalConversation\(state\)\)\s*\{\s*openPanel\(ui\.story\);\s*renderStory\(\);\s*document\.exitPointerLock\(\);\s*return;/);
});


test('ending history rejects out-of-range required fields and repairs malformed optional memory', () => {
  const valid = {
    ending: 'truth', run: 2, day: 10, clues: 8, trust: 5, doubt: 1,
    choice: 'help', firstInspected: 'photo', mostInspected: 'archive-files',
    uninspectedOptional: ['maintenance-log', 'maintenance-log', 'unknown'],
    timestamp: 123456
  };
  localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify([
    valid,
    { ...valid, run: 0 },
    { ...valid, day: 11 },
    { ...valid, clues: 9 },
    { ...valid, trust: 2.5 },
    { ...valid, trust: 11 },
    { ...valid, doubt: 11 },
    { ...valid, choice: 'maybe' },
    { ...valid, timestamp: -1 },
    { ...valid, firstInspected: 'not-a-clue', mostInspected: 42, uninspectedOptional: ['unknown'] }
  ]));

  const history = getEndingHistory();
  assert.equal(history.length, 2);
  assert.equal(history[0].run, 2);
  assert.deepEqual(history[0].uninspectedOptional, ['maintenance-log']);
  assert.equal(history[1].firstInspected, undefined);
  assert.equal(history[1].mostInspected, undefined);
  assert.deepEqual(history[1].uninspectedOptional, []);
});

test('ending history keeps legacy records when optional memory fields are absent', () => {
  localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify([{
    ending: 'escape', run: 1, day: 9, clues: 3, trust: 0, doubt: 4,
    choice: 'leave', timestamp: 123456
  }]));
  const history = getEndingHistory();
  assert.equal(history.length, 1);
  assert.equal(history[0].ending, 'escape');
  assert.equal(history[0].firstInspected, undefined);
  assert.equal(history[0].uninspectedOptional, undefined);
});


test('NPC previous-run memory uses only normalized ending history facts', async () => {
  const { getNpcPreviousRunMemory } = await import('../src/story.ts');
  const valid = {
    ending: 'truth', run: 2, day: 10, clues: 8, trust: 5, doubt: 1,
    choice: 'help', firstInspected: 'photo', mostInspected: 'archive-files',
    uninspectedOptional: ['maintenance-log'], timestamp: 123456
  };
  localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify([valid]));

  const memory = getNpcPreviousRunMemory(getEndingHistory(), 2, 0, [], 0, 0);
  assert.match(memory.line, /진실에 도달했지/);
  assert.match(memory.line, /핵심 흔적은 8개/);
  assert.match(memory.line, /처음 확인한 건 사진/);
  assert.match(memory.line, /가장 여러 번 살펴본 건 기록철/);
  assert.match(memory.line, /작업 일지 확인하지 않았어/);

  localStorage.setItem(ENDING_HISTORY_KEY, JSON.stringify([{ ...valid, clues: 99 }]));
  const rejectedMemory = getNpcPreviousRunMemory(getEndingHistory(), 2, 0, [], 0, 0);
  assert.equal(rejectedMemory.line, '');
  assert.equal(rejectedMemory.previousEnding, null);
});

test('optional anomaly reports are saved, loaded, and normalized independently', () => {
  const state = createInitialState();
  state.day = 5;
  state.anomalyReports = ['2:flagged', '3:clear', '5:clear'];
  saveState(state);
  assert.deepEqual(loadState().anomalyReports, ['2:flagged', '3:clear', '5:clear']);

  localStorage.setItem(SAVE_KEY, JSON.stringify({
    ...state,
    anomalyReports: ['5:clear', '2:flagged', '2:clear', '10:flagged', '4:unknown', 7]
  }));
  const loaded = loadState();
  assert.equal(loaded.day, 5);
  assert.deepEqual(loaded.anomalyReports, ['2:flagged', '5:clear']);
  assert.equal(loaded.dayInspected.length, 0);

  localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, anomalyReports: 'not-an-array' }));
  assert.deepEqual(loadState().anomalyReports, []);
});

test('older v4 saves without anomaly reports keep the optional field absent', () => {
  const state = createInitialState();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  const loaded = loadState();
  assert.equal(loaded.version, 4);
  assert.equal(loaded.anomalyReports, undefined);
  assert.equal(loaded.day, 1);
});
