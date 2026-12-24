import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { getAmbientHorrorEvent, getClockTickCue, canStartCorridorReaction, canStartFalseDoorEvent, canStartArchivePresenceEvent } from '../src/horror-events.ts';

const base={gameActive:true,locked:true,paused:false,modalOpen:false,storyVisible:false,corridorShadowVisible:false,archivePresenceVisible:false,falseDoorVisible:false,mirrorEventActive:false,time:50000,nextAt:40000,randomValue:0,delayRandomValue:.5};

test('ambient horror events use three restrained cues with fixed durations',()=>{
 const expected=[['light-dim',900],['low-tone',0],['footstep-echo',0]];
 for(let i=0;i<3;i++){
  const event=getAmbientHorrorEvent({...base,randomValue:i/3});
  assert.equal(event?.kind,expected[i][0]); assert.equal(event?.durationMs,expected[i][1]);
  assert.equal(event?.nextAt,50000+45000+Math.round(.5*20000));
 }
});

test('ambient omens wait until due and never overlap another active horror event',()=>{
 assert.equal(getAmbientHorrorEvent({...base,time:39999}),null);
 for(const key of ['paused','modalOpen','storyVisible','corridorShadowVisible','archivePresenceVisible','falseDoorVisible','mirrorEventActive'])
  assert.equal(getAmbientHorrorEvent({...base,[key]:true}),null,key);
 assert.equal(getAmbientHorrorEvent({...base,gameActive:false}),null);
 assert.equal(getAmbientHorrorEvent({...base,locked:false}),null);
});

test('clock cues preserve original stage strengths and scheduling gates',()=>{
 assert.equal(getClockTickCue({...base,environmentStage:0})?.strength,.85);
 assert.equal(getClockTickCue({...base,environmentStage:1})?.strength,1.15);
 assert.equal(getClockTickCue({...base,environmentStage:2})?.strength,1.4);
 assert.equal(getClockTickCue({...base,time:39999}),null);
 assert.equal(getClockTickCue({...base,paused:true}),null);
});

test('corridor reaction is scheduled only on DAY 3 with position boundaries and shared cooldown',()=>{
 const b={panelOpen:false,day:3,reactionDay:0,playerZ:-8,time:50000,lastMajorEventAt:0};
 assert.equal(canStartCorridorReaction(b),true);
 for(const patch of [{panelOpen:true},{day:2},{day:4},{day:10},{reactionDay:3},{playerZ:-5.5},{playerZ:-14.8},{time:19999}])
  assert.equal(canStartCorridorReaction({...b,...patch}),false);
});

test('false-door is scheduled only on DAY 6 and archive presence only on DAY 8',()=>{
 const d={panelOpen:false,day:6,falseDoorDay:0,playerX:0,playerZ:-9,time:50000,lastMajorEventAt:0};
 assert.equal(canStartFalseDoorEvent(d),true);
 for(const patch of [{day:4},{day:5},{day:7},{falseDoorDay:6},{playerX:1.25},{playerZ:-7.4},{time:19999}])
  assert.equal(canStartFalseDoorEvent({...d,...patch}),false);
 const a={panelOpen:false,day:8,archiveEventDay:0,archiveEvidenceKnown:true,playerX:3.2,playerZ:-9,time:50000,lastMajorEventAt:0};
 assert.equal(canStartArchivePresenceEvent(a),true);
 for(const patch of [{day:7},{day:9},{day:10},{archiveEventDay:8},{archiveEvidenceKnown:false},{playerX:3.15},{playerZ:-7},{time:19999}])
  assert.equal(canStartArchivePresenceEvent({...a,...patch}),false);
});


test('major horror events respect the exact cooldown boundary and cannot double-start in one frame',()=>{
 const time=20000;
 const corridor={panelOpen:false,day:3,reactionDay:0,playerZ:-8,time,lastMajorEventAt:0};
 const door={panelOpen:false,day:6,falseDoorDay:0,playerX:0,playerZ:-9,time,lastMajorEventAt:0};
 const archive={panelOpen:false,day:8,archiveEventDay:0,archiveEvidenceKnown:true,playerX:3.2,playerZ:-9,time,lastMajorEventAt:0};
 assert.equal(canStartCorridorReaction(corridor),true);
 assert.equal(canStartFalseDoorEvent(door),true);
 assert.equal(canStartArchivePresenceEvent(archive),true);

 // The first event updates the shared timestamp. The other two are then blocked,
 // even though their own day and position requirements are satisfied.
 const startedAt=time;
 assert.equal(canStartFalseDoorEvent({...door,lastMajorEventAt:startedAt}),false);
 assert.equal(canStartArchivePresenceEvent({...archive,lastMajorEventAt:startedAt}),false);
 assert.equal(canStartCorridorReaction({...corridor,lastMajorEventAt:startedAt}),false);
});

test('major horror event gates fail closed for invalid clock values',()=>{
 const common={panelOpen:false,time:Number.NaN,lastMajorEventAt:0};
 assert.equal(canStartCorridorReaction({...common,day:3,reactionDay:0,playerZ:-8}),false);
 assert.equal(canStartFalseDoorEvent({...common,day:6,falseDoorDay:0,playerX:0,playerZ:-9}),false);
 assert.equal(canStartArchivePresenceEvent({...common,day:8,archiveEventDay:0,archiveEvidenceKnown:true,playerX:3.2,playerZ:-9}),false);
});

test('safe-zone calm blocks ambient omens and clock ticks without changing the base inputs',()=>{
 assert.equal(getAmbientHorrorEvent({...base,inSafeZone:true}),null);
 assert.equal(getClockTickCue({...base,environmentStage:1,inSafeZone:true}),null);
 assert.equal(getAmbientHorrorEvent({...base,inSafeZone:false})?.kind,'light-dim');
 assert.equal(getClockTickCue({...base,environmentStage:1,inSafeZone:false})?.strength,1.15);
});

test('main wires every major apparition to the shared cooldown before the next event can start', async () => {
 const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 const corridorGate = main.indexOf('if (canStartCorridorReaction(');
 const corridorStamp = main.indexOf('lastMajorEventAt = time;', corridorGate);
 const falseDoorGate = main.indexOf('if (canStartFalseDoorEvent(');
 const falseDoorStamp = main.indexOf('lastMajorEventAt = time;', falseDoorGate);
 const archiveGate = main.indexOf('if (canStartArchivePresenceEvent(');
 const archiveStamp = main.indexOf('lastMajorEventAt = time;', archiveGate);
 assert.ok(corridorGate >= 0 && corridorStamp > corridorGate && falseDoorGate > corridorStamp);
 assert.ok(falseDoorStamp > falseDoorGate && archiveGate > falseDoorStamp);
 assert.ok(archiveStamp > archiveGate);
 assert.match(main, /lastMajorEventAt = mirrorEventStartedAt/);
});

test('a mirror event starts the same cooldown used by corridor, false-door, and archive apparitions', () => {
 const mirrorStartedAt = 50000;
 const cooldownEnd = mirrorStartedAt + 20000;
 const corridor = { panelOpen:false, day:3, reactionDay:0, playerZ:-8, time:cooldownEnd - 1, lastMajorEventAt:mirrorStartedAt };
 const door = { panelOpen:false, day:6, falseDoorDay:0, playerX:0, playerZ:-9, time:cooldownEnd - 1, lastMajorEventAt:mirrorStartedAt };
 const archive = { panelOpen:false, day:8, archiveEventDay:0, archiveEvidenceKnown:true, playerX:3.2, playerZ:-9, time:cooldownEnd - 1, lastMajorEventAt:mirrorStartedAt };
 assert.equal(canStartCorridorReaction(corridor), false);
 assert.equal(canStartFalseDoorEvent(door), false);
 assert.equal(canStartArchivePresenceEvent(archive), false);
 assert.equal(canStartCorridorReaction({...corridor,time:cooldownEnd}), true);
 assert.equal(canStartFalseDoorEvent({...door,time:cooldownEnd}), true);
 assert.equal(canStartArchivePresenceEvent({...archive,time:cooldownEnd}), true);
});
