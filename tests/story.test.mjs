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
