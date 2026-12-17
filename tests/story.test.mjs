import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/state.ts';
import { getStoryChapter, getStoryEnding, evaluateEnding, getNpcMemory, getNpcDialogueBranch, getNpcMaintenanceConfrontation, getMaintenanceDeduction, getFinalSceneProfile, getNpcPreviousRunMemory, getNpcHabitChangeLine, getNpcResponseTiming } from '../src/story.ts';

test('story chapter selection clamps to the available range', () => {
  const state = createInitialState();
  assert.equal(getStoryChapter(state, -3).chapter, 'CHAPTER 02 — THE CHOICE');
  assert.equal(getStoryChapter(state, 99).chapter, 'CHAPTER 05 — THE LAST CHOICE');
});

test('door flow records the first choice before the final conversation', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const revealDoor = main.slice(main.indexOf('function revealDoor()'), main.indexOf('function submitPuzzle()'));
  assert.match(revealDoor, /window\.setTimeout\(\(\) => beginDialogue\(\), 650\)/);
  assert.doesNotMatch(revealDoor, /beginStory\(\)/);
  const advanceDialogue = main.slice(main.indexOf('function advanceDialogue()'), main.indexOf('function revealDoor()'));
  assert.match(advanceDialogue, /closePanel\(ui\.dialogue\)/);
  assert.match(advanceDialogue, /openPanel\(ui\.choice\)/);
  assert.match(advanceDialogue, /startChoiceHesitation\(\)/);
  assert.match(main, /ui\.chooseHelp\.addEventListener\('click', \(\) => choose\('help'\)\)/);
  assert.match(main, /ui\.chooseLeave\.addEventListener\('click', \(\) => choose\('leave'\)\)/);
  const choose = main.slice(main.indexOf('function choose('), main.indexOf('function updateTarget('));
  assert.match(choose, /state\.choice = value;/);
  assert.ok(choose.indexOf('state.choice = value;') < choose.indexOf('beginStory();'), 'the choice must be saved before the story starts');
});

test('first story chapter responds to the recorded first choice', () => {
  const state = createInitialState();
  state.choice = 'help';
  assert.match(getStoryChapter(state, 0).body, /젖은 발자국/);
  state.choice = 'leave';
  assert.match(getStoryChapter(state, 0).body, /외면한 것도 선택/);
});

test('the visitor names the first clue actually inspected in the final conversation', async () => {
  const base = { dailyChoices: [], inspected: [], trust: 0, doubt: 0, choice: 'help' };
  assert.match(getNpcMemory({ ...base, inspected: ['photo'] }).evidenceLine, /사진이었어/);
  assert.match(getNpcMemory({ ...base, inspected: ['clock', 'photo'] }).evidenceLine, /시계부터 확인했지/);
  assert.match(getNpcMemory({ ...base, inspected: ['archive-recorder'] }).evidenceLine, /녹음기를 먼저 켰지/);
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.ok(main.includes(`const memoryLine = step === 0
    ? memory.evidenceLine`));
});

test('final NPC dialogue branch responds to evidence and relationship history', () => {
  const base = { choice: 'help', dailyChoices: [], trust: 0, doubt: 0, inspected: [] };
  const uncertain = getNpcDialogueBranch(base, 0);
  assert.equal(uncertain.branch, 'uncertain');

  const compassionate = getNpcDialogueBranch({
    ...base, trust: 4, dailyChoices: ['day-1:trust', 'day-2:trust']
  }, 0);
  assert.equal(compassionate.branch, 'compassionate');
  assert.match(compassionate.line, /혼자 두지 않으려 했지/);

  const guarded = getNpcDialogueBranch({
    ...base, choice: 'leave', doubt: 4, dailyChoices: ['day-1:doubt', 'day-2:doubt']
  }, 0);
  assert.equal(guarded.branch, 'guarded');
  assert.match(guarded.line, /처음부터 나를 믿지 않았지/);

  const investigator = getNpcDialogueBranch({
    ...base, inspected: ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper']
  }, 2);
  assert.equal(investigator.branch, 'investigator');
  assert.match(investigator.line, /마지막 판단도 네가 내려/);
  assert.match(investigator.optionLabels[0], /모든 기록/);

  assert.notEqual(uncertain.line, compassionate.line);
  assert.notEqual(compassionate.line, guarded.line);
  assert.notEqual(guarded.line, investigator.line);
});

test('ending requires both truth and compassion; stay always repeats', () => {
  assert.equal(getStoryEnding('escape', true, true), 'truth');
  assert.equal(getStoryEnding('escape', true, false), 'escape');
  assert.equal(getStoryEnding('escape', false, true), 'escape');
  assert.equal(getStoryEnding('stay', true, true), 'stay');
});


test('NPC connects maintenance records only after the player inspects them', async () => {
  const { getNpcMaintenanceMemory } = await import('../src/story.ts');
  const none = getNpcMaintenanceMemory(['photo']);
  assert.equal(none.discovered, 'none');
  assert.equal(none.line, '');

  const log = getNpcMaintenanceMemory(['maintenance-log']);
  assert.equal(log.discovered, 'log');
  assert.match(log.line, /작업 일지를 읽었구나/);
  assert.match(log.line, /전원은 꺼져 있었다고/);

  const breaker = getNpcMaintenanceMemory(['maintenance-breaker']);
  assert.equal(breaker.discovered, 'breaker');
  assert.match(breaker.line, /전원 표시등은 켜져 있었지/);

  const both = getNpcMaintenanceMemory(['maintenance-log', 'maintenance-breaker']);
  assert.equal(both.discovered, 'both');
  assert.match(both.line, /서로 맞지 않아/);

  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /getNpcMaintenanceMemory\(state\.inspected\)/);
  assert.doesNotMatch(main, /step === 2 && maintenanceMemory\.line/);
  assert.match(main, /maintenanceMemory\.discovered === 'both'/);
});


test('maintenance confrontation is available only with both records and changes the NPC reply', () => {
  assert.equal(getNpcMaintenanceConfrontation(['maintenance-log'], 0, 0), '');
  const both = ['maintenance-log', 'maintenance-breaker'];
  const balanced = getNpcMaintenanceConfrontation(both, 0, 0);
  const trusting = getNpcMaintenanceConfrontation(both, 3, 0);
  const doubtful = getNpcMaintenanceConfrontation(both, 0, 3);
  assert.match(balanced, /전원은 살아 있었고/);
  assert.match(trusting, /전원 표시등이 계속 켜져/);
  assert.match(doubtful, /네 의심이 맞아/);
  assert.notEqual(trusting, doubtful);
  assert.ok(getNpcResponseTiming('confront-maintenance', 0, 0).delayMs > 0);
});

test('final conversation exposes the maintenance confrontation only after both records are inspected', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /maintenanceMemory\.discovered === 'both'/);
  assert.match(main, /kind:'confront-maintenance'/);
  assert.match(main, /getNpcMaintenanceConfrontation\(state\.inspected, state\.trust, state\.doubt\)/);
  const state = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
  assert.match(state, /confront-maintenance/);
});


test('maintenance contradiction becomes an optional notebook deduction and reveals the observation link when confronted', () => {
  const records = ['maintenance-log', 'maintenance-breaker'];
  assert.equal(getMaintenanceDeduction(['maintenance-log']), null);
  const pending = getMaintenanceDeduction(records);
  assert.ok(pending);
  assert.equal(pending.confronted, false);
  assert.match(pending.title, /전원 기록/);
  assert.match(pending.line, /의도적으로 조작/);
  const resolved = getMaintenanceDeduction(records, ['2:confront-maintenance']);
  assert.ok(resolved);
  assert.equal(resolved.confronted, true);
  assert.match(resolved.line, /관찰자와 관찰 대상이 같다고/);
  assert.match(resolved.line, /녹음기/);
});

test('maintenance confrontation promotes the discovered contradiction to the truth reveal without adding a ninth core clue', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /getMaintenanceDeduction\(state\.inspected, state\.storyDialogueHistory \?\? \[\]\)/);
  assert.match(main, /state\.truth = true/);
  assert.match(main, /state\.storyChoices\.push\('truth'\)/);
  const story = await readFile(new URL('../src/story.ts', import.meta.url), 'utf8');
  assert.match(story, /const clueIds = \['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'\]/);
});


test('final scene behavior changes with evidence and whether the contradiction was confronted', () => {
  const records = ['maintenance-log', 'maintenance-breaker'];
  const ordinary = getFinalSceneProfile(['photo'], []);
  assert.equal(ordinary.key, 'ordinary');
  const unresolved = getFinalSceneProfile(records, []);
  assert.equal(unresolved.key, 'unresolved');
  assert.match(unresolved.line, /직접 묻지 않은 질문/);
  const confronted = ['2:confront-maintenance'];
  const partial = getFinalSceneProfile(records, confronted);
  assert.equal(partial.key, 'contradiction');
  assert.ok(partial.xOffset < 0);
  const complete = getFinalSceneProfile([...records, 'archive-recorder', 'archive-files'], confronted);
  assert.equal(complete.key, 'exposed');
  assert.match(complete.line, /관찰자는 문밖에만 있었던 것이 아니었다/);
  assert.ok(complete.zOffset < 0);
});

test('ending applies the evidence-based final scene profile to the NPC and room', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /getFinalSceneProfile\(state\.inspected, state\.storyDialogueHistory \?\? \[\]\)/);
  assert.match(main, /let endingFigureX = outsideFigureStartX/);
  assert.match(main, /endingFigureX=2\.5; endingFigureZ=outsideFigureStartZ-0\.7/);
  assert.match(main, /endingFigureX=1\.05; endingFigureZ=outsideFigureStartZ\+0\.35/);
  assert.match(main, /endingHeadYaw=Math\.PI\*\.45/);
  assert.match(main, /outsideFigure\.position\.x = endingFigureX \+ finalScene\.xOffset/);
  assert.match(main, /outsideFigure\.position\.z = endingFigureZ \+ finalScene\.zOffset/);
  assert.match(main, /figureHead\.rotation\.y = endingHeadYaw \+ finalScene\.headYaw/);
  assert.doesNotMatch(main, /outsideFigure\.position\.x = outsideFigureStartX \+ finalScene\.xOffset/);
  assert.doesNotMatch(main, /figureHead\.rotation\.y = 0;\s*\} else if\(ending==='stay'\)\{[\s\S]{0,900}figureHead\.rotation\.y = finalScene\.headYaw/);
  assert.match(main, /마지막 장면/);
});


test('the visitor recognizes the previous ending and the player approach on the first day of a new run', () => {
  const truthRun = getNpcPreviousRunMemory([
    { ending: 'truth', clues: 8, trust: 5, doubt: 1, choice: 'help' }
  ], 1, 0, [], 0, 0);
  assert.equal(truthRun.previousEnding, 'truth');
  assert.match(truthRun.line, /진실에 도달했지/);
  assert.match(truthRun.line, /핵심 흔적은 8개/);
  assert.match(truthRun.line, /먼저 손을 내밀었지/);

  const escapeRun = getNpcPreviousRunMemory([
    { ending: 'escape', clues: 3, trust: 1, doubt: 4, choice: 'leave' }
  ], 1, 0, [], 0, 0);
  assert.match(escapeRun.line, /문을 통과했어/);
  assert.match(escapeRun.line, /물러섰지/);
  assert.equal(getNpcPreviousRunMemory([], 0, 0, [], 0, 0).line, '');
});

test('previous-run memory is shown in the next run DAY 01 briefing', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /state\.day === 1 && getCompletedRuns\(\) > 0/);
  assert.match(main, /getNpcPreviousRunMemory\(getEndingHistory\(\), getCompletedRuns\(\), 0, \[\], 0, 0\)/);
  assert.match(main, /returnMemory\.line/);
});


test('previous-run memory identifies only recorded first and most-inspected core objects', () => {
  const memory = getNpcPreviousRunMemory([
    { ending: 'truth', clues: 6, trust: 2, doubt: 1, choice: 'help', firstInspected: 'mirror', mostInspected: 'archive-recorder' }
  ], 1, 0, [], 0, 0);
  assert.match(memory.line, /처음 확인한 건 거울/);
  assert.match(memory.line, /가장 여러 번 살펴본 건 녹음기/);

  const legacy = getNpcPreviousRunMemory([
    { ending: 'escape', clues: 2, trust: 0, doubt: 2, choice: 'leave' }
  ], 1, 0, [], 0, 0);
  assert.doesNotMatch(legacy.line, /처음 확인한 건/);
  assert.doesNotMatch(legacy.line, /가장 여러 번 살펴본 건/);
});

test('ending history records first and most-inspected core clues without guessing', async () => {
  const { readFile } = await import('node:fs/promises');
  const state = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
  assert.match(state, /firstInspected = state\.inspected\.find/);
  assert.match(state, /mostInspected = clueIds/);
  assert.match(state, /inspectionCounts\?\./);
  assert.match(state, /firstInspected\?: string/);
  assert.match(state, /mostInspected\?: string/);
});


test('NPC notices whether the player changes the first clue inspected on a new run', () => {
  const changed = getNpcHabitChangeLine('mirror', 'photo');
  assert.match(changed, /지난번에는 거울부터 살폈지/);
  assert.match(changed, /이번에는 사진이 먼저였어/);

  const repeated = getNpcHabitChangeLine('mirror', 'mirror');
  assert.match(repeated, /이번에도 거울부터 확인했네/);
  assert.equal(getNpcHabitChangeLine(undefined, 'photo'), '');
  assert.equal(getNpcHabitChangeLine('unknown-object', 'photo'), '');
});

test('first-clue comparison is triggered only on the first core clue inspection', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const investigation = await readFile(new URL('../src/investigation.ts', import.meta.url), 'utf8');
  assert.match(investigation, /export function isFirstCoreClueInspection/);
  assert.match(investigation, /!inspectedIds\.some/);
  assert.match(main, /const isFirstCoreInspection = isFirstCoreClueInspection\(target\.id, state\.inspected\)/);
  assert.match(main, /previousFirstCoreClue = getEndingHistory\(\)\.slice\(-1\)\[0\]\?\.firstInspected/);
  assert.match(main, /if \(isFirstCoreInspection && previousFirstCoreClue\)/);
  assert.match(main, /getNpcHabitChangeLine\(previousFirstCoreClue, target\.id\)/);
});


test('previous-run memory names only optional maintenance investigations that were actually skipped', () => {
  const bothSkipped = getNpcPreviousRunMemory([
    { ending: 'escape', clues: 8, trust: 0, doubt: 2, choice: 'leave', uninspectedOptional: ['maintenance-log', 'maintenance-breaker'] }
  ], 1, 0, [], 0, 0);
  assert.match(bothSkipped.line, /작업 일지와 분전반은 끝내 확인하지 않았지/);

  const oneSkipped = getNpcPreviousRunMemory([
    { ending: 'truth', clues: 8, trust: 2, doubt: 0, choice: 'help', uninspectedOptional: ['maintenance-breaker'] }
  ], 1, 0, [], 0, 0);
  assert.match(oneSkipped.line, /지난번에는 분전반 확인하지 않았어/);
  assert.doesNotMatch(oneSkipped.line, /작업 일지와 분전반/);

  const bothInspected = getNpcPreviousRunMemory([
    { ending: 'truth', clues: 8, trust: 2, doubt: 0, choice: 'help', uninspectedOptional: [] }
  ], 1, 0, [], 0, 0);
  assert.doesNotMatch(bothInspected.line, /끝내 확인하지 않았/);

  const legacy = getNpcPreviousRunMemory([
    { ending: 'escape', clues: 8, trust: 0, doubt: 2, choice: 'leave' }
  ], 1, 0, [], 0, 0);
  assert.doesNotMatch(legacy.line, /끝내 확인하지 않았/);
});

test('ending history stores skipped optional investigation IDs without changing core clue count', async () => {
  const { readFile } = await import('node:fs/promises');
  const state = await readFile(new URL('../src/state.ts', import.meta.url), 'utf8');
  assert.match(state, /uninspectedOptional = optionalInvestigationIds/);
  assert.match(state, /uninspectedOptional,/);
  assert.match(state, /maintenance-log.*maintenance-breaker/);
  assert.match(state, /clues: clueIds\.filter/);
});


test('final ending evaluation requires all eight unique clues, enough daily choices, truth, and compassion', () => {
  const complete = createInitialState();
  complete.choice = 'help';
  complete.truth = true;
  complete.trust = 4;
  complete.doubt = 1;
  complete.dailyChoices = Array.from({ length: 8 }, (_, i) => `day-${i + 1}:trust`);
  complete.inspected = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];

  const truth = evaluateEnding(complete, 'escape');
  assert.equal(truth.ending, 'truth');
  assert.equal(truth.clueCount, 8);
  assert.equal(truth.choiceCount, 8);

  const missingClue = { ...complete, inspected: complete.inspected.slice(1) };
  assert.equal(evaluateEnding(missingClue, 'escape').ending, 'escape');

  const tooFewChoices = { ...complete, dailyChoices: complete.dailyChoices.slice(0, 7) };
  assert.equal(evaluateEnding(tooFewChoices, 'escape').ending, 'escape');

  const noTruth = { ...complete, truth: false };
  assert.equal(evaluateEnding(noTruth, 'escape').ending, 'escape');

  const noCompassion = { ...complete, choice: 'leave' };
  assert.equal(evaluateEnding(noCompassion, 'escape').ending, 'escape');

  assert.equal(evaluateEnding({ ...complete, trust: 0, doubt: 4 }, 'escape').ending, 'escape');
  assert.equal(evaluateEnding({ ...complete, trust: 0, doubt: 4 }, 'stay').ending, 'stay');
});

test('NPC inspection habit memory uses actual repeated counts and never invents a skipped clue too early', async () => {
  const { getNpcHabitMemory } = await import('../src/story.ts');
  const early = getNpcHabitMemory({ photo: 1, clock: 1 }, ['photo','clock']);
  assert.equal(early.repeatedTarget, null);
  assert.equal(early.skippedTarget, null);

  const repeated = getNpcHabitMemory({ photo: 3, clock: 1, note: 1 }, ['photo','clock','note']);
  assert.equal(repeated.repeatedTarget, 'photo');
  assert.equal(repeated.skippedTarget, 'mirror');
  assert.match(repeated.line, /사진을 여러 번 확인했지/);
  assert.match(repeated.line, /거울은 끝내 확인하지 않았어/);

  const skipped = getNpcHabitMemory({ photo: 3, clock: 1, note: 1, mirror: 1 }, ['photo','clock','note','mirror']);
  assert.equal(skipped.skippedTarget, 'boarded-window');
  assert.match(skipped.line, /못 박힌 창문은 끝내 확인하지 않았어/);
});
