import test from 'node:test';
import assert from 'node:assert/strict';
import { composeNpcDialogueBody } from '../src/dialogue.ts';

test('NPC dialogue keeps one branch and at most two memory lines', () => {
  const body = composeNpcDialogueBody({
    baseBody: '기본 대사',
    branchLine: '분기 대사',
    memoryLines: ['첫 번째 기억', '두 번째 기억', '세 번째 기억']
  });
  const parts = body.split('\n\n');
  assert.deepEqual(parts, ['기본 대사', '분기 대사', '첫 번째 기억', '두 번째 기억']);
});

test('NPC dialogue deduplicates repeated and blank memory lines', () => {
  const body = composeNpcDialogueBody({
    baseBody: '기본 대사',
    branchLine: '기본 대사',
    memoryLines: ['  ', ' 첫 번째 기억 ', '첫 번째 기억', '두 번째 기억']
  });
  assert.deepEqual(body.split('\n\n'), ['기본 대사', '첫 번째 기억', '두 번째 기억']);
});

test('NPC dialogue with no memory lines stays focused on the current exchange', () => {
  assert.equal(composeNpcDialogueBody({ baseBody: '질문', branchLine: '분기', memoryLines: [] }), '질문\n\n분기');
  assert.equal(composeNpcDialogueBody({ baseBody: '질문', branchLine: '' }), '질문');
});
