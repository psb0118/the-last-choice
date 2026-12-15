import test from 'node:test';
import assert from 'node:assert/strict';
import { getAmbientHorrorEvent, getClockTickCue, canStartCorridorReaction, canStartFalseDoorEvent, canStartArchivePresenceEvent } from '../src/horror-events.ts';

const base={gameActive:true,paused:false,modalOpen:false,storyVisible:false,chaseActive:false,corridorShadowVisible:false,archivePresenceVisible:false,falseDoorVisible:false,mirrorEventActive:false,time:50000,nextAt:40000,day:4,randomValue:0,delayRandomValue:.5};

test('ambient horror event types and durations remain unchanged',()=>{
 const expected=[['corridor-creak',1050],['corridor-footsteps',850],['light-shift',1100],['distant-tone',0]];
 for(let i=0;i<4;i++){
  const event=getAmbientHorrorEvent({...base,randomValue:i/4});
  assert.equal(event?.kind,expected[i][0]); assert.equal(event?.durationMs,expected[i][1]);
  assert.equal(event?.nextAt,50000+getExpectedDelay());
 }
 function getExpectedDelay(){return 46000-(4-1)/9*6000+Math.round(.5*16000);}
});

test('ambient omens wait until due and never overlap another active horror event',()=>{
 assert.equal(getAmbientHorrorEvent({...base,time:39999}),null);
 for(const key of ['paused','modalOpen','storyVisible','chaseActive','corridorShadowVisible','archivePresenceVisible','falseDoorVisible','mirrorEventActive'])
  assert.equal(getAmbientHorrorEvent({...base,[key]:true}),null,key);
 assert.equal(getAmbientHorrorEvent({...base,gameActive:false}),null);
});

test('clock cues preserve original stage strengths and scheduling gates',()=>{
 assert.equal(getClockTickCue({...base,environmentStage:0})?.strength,.85);
 assert.equal(getClockTickCue({...base,environmentStage:1})?.strength,1.15);
 assert.equal(getClockTickCue({...base,environmentStage:2})?.strength,1.4);
 assert.equal(getClockTickCue({...base,time:39999}),null);
 assert.equal(getClockTickCue({...base,paused:true}),null);
});

test('corridor reaction gate retains its original day and position boundaries',()=>{
 const b={panelOpen:false,chaseActive:false,chaseEncounterDay:0,day:4,reactionDay:0,playerZ:-8};
 assert.equal(canStartCorridorReaction(b),true);
 for(const patch of [{panelOpen:true},{chaseActive:true},{chaseEncounterDay:4},{day:1},{reactionDay:4},{playerZ:-5.5},{playerZ:-14.8}])
  assert.equal(canStartCorridorReaction({...b,...patch}),false);
});

test('false-door and archive gates retain their original exclusions and bounds',()=>{
 const d={panelOpen:false,corridorShadowVisible:false,chaseActive:false,day:5,falseDoorDay:0,playerX:0,playerZ:-9};
 assert.equal(canStartFalseDoorEvent(d),true);
 for(const patch of [{day:4},{falseDoorDay:5},{corridorShadowVisible:true},{playerX:1.25},{playerZ:-7.4}])
  assert.equal(canStartFalseDoorEvent({...d,...patch}),false);
 const a={panelOpen:false,corridorShadowVisible:false,chaseActive:false,falseDoorVisible:false,day:4,archiveEventDay:0,playerX:3.2,playerZ:-9};
 assert.equal(canStartArchivePresenceEvent(a),true);
 for(const patch of [{day:10},{archiveEventDay:4},{falseDoorVisible:true},{playerX:3.15},{playerZ:-7}])
  assert.equal(canStartArchivePresenceEvent({...a,...patch}),false);
});
