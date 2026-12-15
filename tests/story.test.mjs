import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/state.ts';
import { getStoryChapter, getStoryEnding } from '../src/story.ts';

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
