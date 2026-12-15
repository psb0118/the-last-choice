import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/state.ts';
import { getStoryChapter, getStoryEnding, getNpcMaintenanceConfrontation, getMaintenanceDeduction, getNpcResponseTiming } from '../src/story.ts';

test('story chapter selection clamps to the available range', () => {
  const state = createInitialState();
  assert.equal(getStoryChapter(state, -3).chapter, 'CHAPTER 02 — THE CHOICE');
  assert.equal(getStoryChapter(state, 99).chapter, 'CHAPTER 05 — THE LAST CHOICE');
});

test('first story chapter responds to the recorded first choice', () => {
  const state = createInitialState();
  state.choice = 'help';
  assert.match(getStoryChapter(state, 0).body, /젖은 발자국/);
  state.choice = 'leave';
  assert.match(getStoryChapter(state, 0).body, /외면한 것도 선택/);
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
  assert.match(log.line, /조명은 고장 난 적이 없고/);

  const breaker = getNpcMaintenanceMemory(['maintenance-breaker']);
  assert.equal(breaker.discovered, 'breaker');
  assert.match(breaker.line, /전원 표시등은 켜져 있었지/);

  const both = getNpcMaintenanceMemory(['maintenance-log', 'maintenance-breaker']);
  assert.equal(both.discovered, 'both');
  assert.match(both.line, /서로 맞지 않아/);

  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /getNpcMaintenanceMemory\(state\.inspected\)/);
  assert.match(main, /step === 2 && maintenanceMemory\.line/);
});


test('maintenance confrontation is available only with both records and changes the NPC reply', () => {
  assert.equal(getNpcMaintenanceConfrontation(['maintenance-log'], 0, 0), '');
  const both = ['maintenance-log', 'maintenance-breaker'];
  const balanced = getNpcMaintenanceConfrontation(both, 0, 0);
  const trusting = getNpcMaintenanceConfrontation(both, 3, 0);
  const doubtful = getNpcMaintenanceConfrontation(both, 0, 3);
  assert.match(balanced, /두 기록 중 하나는 사실과 달라/);
  assert.match(trusting, /더는 피하지 않을게/);
  assert.match(doubtful, /네가 의심한 게 옳았어/);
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
