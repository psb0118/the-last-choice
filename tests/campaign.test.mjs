import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_MISSIONS, getDailyMission, getMissionProgress, canSleep, canOpenFinalDoor, recordDailyInspection } from '../src/campaign.ts';

test('campaign contains ten distinct daily missions',()=>{
 assert.equal(DAILY_MISSIONS.length,10);
 assert.notEqual(getDailyMission(1).title,getDailyMission(2).title);
 assert.equal(getDailyMission(10).required.length,8);
});
test('a day cannot advance until every daily objective is inspected',()=>{
 const mission=getDailyMission(1);
 assert.equal(canSleep(1,[]),false);
 let inspected=[];
 for(const id of mission.required) inspected=recordDailyInspection(inspected,id);
 assert.equal(getMissionProgress(1,inspected).done,true);
 assert.equal(canSleep(1,inspected),true);
 assert.equal(canSleep(10,inspected),false);
});
test('final door requires day ten, all eight daily objectives and all eight collected clues',()=>{
 const mission=getDailyMission(10);
 const all=[...mission.required];
 assert.equal(canOpenFinalDoor(9,all,all),false);
 assert.equal(canOpenFinalDoor(10,all.slice(0,7),all),false);
 assert.equal(canOpenFinalDoor(10,all,all.slice(0,7)),false);
 assert.equal(canOpenFinalDoor(10,all,all),true);
});
test('daily inspection recording is unique but repeatable across days after reset',()=>{
 assert.deepEqual(recordDailyInspection(['photo'],'photo'),['photo']);
 assert.deepEqual(recordDailyInspection([],'photo'),['photo']);
});
