import test from 'node:test';
import assert from 'node:assert/strict';
import { composeNpcDialogueBody } from '../src/dialogue.ts';
test('NPC dialogue keeps the opening focused on the current question and core relationship',()=>{
 const body=composeNpcDialogueBody({step:0,baseBody:'기본 대사',branchLine:'분기 대사',previousRunLine:'이전 회차 기억',replyLine:'덜 중요한 답변',openingLine:'첫 선택 기억',choiceLine:'신뢰 선택 기억'});
 assert.match(body,/이전 회차 기억/); assert.match(body,/첫 선택 기억/); assert.doesNotMatch(body,/덜 중요한 답변/);
});
test('NPC dialogue selects only one secondary memory in the middle exchange',()=>{
 const body=composeNpcDialogueBody({step:1,baseBody:'기본',branchLine:'분기',conversationLine:'직전 답변',consistencyLine:'선택 일관성',claimLine:'주장 검증',orderLine:'조사 순서',habitLine:'반복 조사',actionLine:'움직임 기억'});
 assert.match(body,/직전 답변/); assert.match(body,/선택 일관성/); assert.doesNotMatch(body,/주장 검증|조사 순서|반복 조사|움직임 기억/);
});
test('NPC dialogue preserves the maintenance contradiction or explicit evidence correction at the end',()=>{
 const body=composeNpcDialogueBody({step:2,baseBody:'마지막 질문',branchLine:'분기',conversationLine:'직전 선택',maintenanceLine:'전원 기록의 모순',finalLine:'마지막 선택'});
 assert.match(body,/전원 기록의 모순/); assert.match(body,/마지막 선택/); assert.ok(body.split('\n\n').length<=5);
 const claim=composeNpcDialogueBody({step:2,baseBody:'마지막 질문',branchLine:'분기',claimLine:'기록철 주장을 확인',maintenanceLine:'다른 단서',finalLine:'마지막 선택'});
 assert.match(claim,/기록철 주장을 확인/); assert.doesNotMatch(claim,/다른 단서/);
});

test('repeated-choice memory takes priority over a generic previous-answer reminder',()=>{
 const body=composeNpcDialogueBody({step:1,baseBody:'기본',branchLine:'분기',conversationLine:'일반 답변',repetitionLine:'반복 선택 기억',patternLine:'선택 패턴'});
 assert.match(body,/반복 선택 기억/);
 assert.doesNotMatch(body,/일반 답변|선택 패턴/);
});
