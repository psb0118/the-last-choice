import test from 'node:test';
import * as THREE from 'three';
import { createRoom } from '../src/room.ts';
import { createCollisionSystem } from '../src/collision.ts';
import { findInteractableAncestor } from '../src/targeting.ts';
import { getInteractionRoute, isCorrectPuzzleCode } from '../src/interaction.ts';
import { getNextEndingRunNumber } from '../src/state.ts';
import assert from 'node:assert/strict';
import { DAILY_MISSIONS, getDailyMission, getMissionProgress, canSleep, canOpenFinalDoor, recordDailyInspection, getDayAtmosphere, getDailyRoomEvent, getCorridorReaction, getMemoryRoomTraces, getUnobservedPropDriftProgress } from '../src/campaign.ts';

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

test('day atmosphere changes in four clear stages without harsh flashing',()=>{
 const day1=getDayAtmosphere(1), day4=getDayAtmosphere(4), day7=getDayAtmosphere(7), day10=getDayAtmosphere(10);
 assert.equal(day1.band,'calm');
 assert.equal(day4.band,'cold');
 assert.equal(day7.band,'unsettling');
 assert.equal(day10.band,'final');
 assert.ok(day1.fogDensity < day4.fogDensity);
 assert.ok(day4.fogDensity < day7.fogDensity);
 assert.ok(day7.fogDensity < day10.fogDensity);
 assert.notEqual(day4.roomLightColor,day1.roomLightColor);
 assert.match(day7.sleepLine,/수첩/);
 assert.match(day7.notebookLine,/눈을 감았어/);
});

test('daily room events are tied to the intended objective for all ten days',()=>{
 const expected=['photo','mirror','boarded-window','drawer-paper','clock','archive-files','drawer-paper','photo','drawer-paper','archive-files'];
 for(let day=1;day<=10;day++){
  assert.equal(typeof getDailyRoomEvent(day,expected[day-1]),'string',`missing day ${day} event`);
  assert.equal(getDailyRoomEvent(day,'bed'),null);
 }
});

test('rushing past the story still triggers a closer corridor reaction',()=>{
 assert.equal(getCorridorReaction(1,0),null);
 const rushed=getCorridorReaction(5,0);
 const attentive=getCorridorReaction(5,3);
 assert.ok(rushed && attentive);
 assert.ok(rushed.x < attentive.x);
 assert.ok(rushed.z > attentive.z);
 assert.match(rushed.message,/먼저 알아봤다/);
 assert.ok(getCorridorReaction(10,0).durationMs > rushed.durationMs);
 const trusting=getCorridorReaction(5,3,4,1,false);
 const doubtful=getCorridorReaction(5,3,1,4,false);
 assert.ok(trusting && doubtful);
 assert.notEqual(trusting.rotationY,doubtful.rotationY);
 assert.notEqual(trusting.headTurn,doubtful.headTurn);
 assert.ok(trusting.z < attentive.z);
 assert.ok(doubtful.z > attentive.z);
 const noticedDrawer=getCorridorReaction(5,3,2,1,true);
 assert.match(noticedDrawer.message,/책상/);
});


test('NPC memory reflects morning choices, first evidence, and optional attention', async()=>{
 const {getNpcMemory}=await import('../src/story.ts');
 const trusting=getNpcMemory({dailyChoices:['1:trust','2:trust','3:doubt'],inspected:['photo','clock'],trust:4,doubt:1,choice:'help'});
 assert.match(trusting.choiceLine,/믿어/);
 assert.match(trusting.openingLine,/말을 걸었지/);
 assert.match(trusting.lastChoiceLine,/마지막 아침에도/);
 assert.match(trusting.recordLine,/흔적은 2개/);
 assert.match(trusting.evidenceLine,/사진/);
 assert.match(trusting.attentionLine,/열지 않았지/);
 const doubtful=getNpcMemory({dailyChoices:['1:doubt','2:doubt'],inspected:['mirror','desk-drawer'],trust:0,doubt:4,choice:'leave'});
 assert.match(doubtful.choiceLine,/의심/);
 assert.match(doubtful.openingLine,/두고 떠나려/);
 assert.match(doubtful.evidenceLine,/거울/);
 assert.match(doubtful.attentionLine,/서랍 안쪽까지/);
 const rushed=getNpcMemory({dailyChoices:[],inspected:[],trust:0,doubt:0,choice:null});
 assert.match(rushed.evidenceLine,/아무것도 살피지 않고/);
 assert.match(rushed.lastChoiceLine,/기록에 남아 있지 않아/);
 assert.equal(trusting.pose,'open');
 assert.equal(doubtful.pose,'guarded');
 assert.equal(rushed.pose,'neutral');
 assert.match(trusting.finalLine,/한 걸음/);
 assert.match(doubtful.finalLine,/의심/);
 const complete=getNpcMemory({dailyChoices:[],inspected:['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'],trust:0,doubt:0,choice:'help'});
 assert.match(complete.finalLine,/모든 기록/);
 assert.match(complete.recordLine,/여덟 가지 흔적/);
});


test('ending evaluation combines final choice with the full run history', async()=>{
 const {evaluateEnding,getEndingPresentation}=await import('../src/story.ts');
 const complete={
  choice:'help',
  inspected:['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'],
  dailyChoices:['1:trust','2:trust','3:trust','4:trust','5:trust','6:trust','7:trust','8:trust','9:trust','10:trust'],
  trust:10,doubt:0,truth:true
 };
 assert.equal(evaluateEnding(complete,'truth-final').ending,'truth');
 assert.equal(evaluateEnding(complete,'stay').ending,'stay');
 assert.equal(evaluateEnding({...complete,choice:'leave'},'truth-final').ending,'escape');
 assert.equal(evaluateEnding({...complete,trust:1,doubt:9},'truth-final').ending,'escape');
 assert.equal(evaluateEnding({...complete,inspected:['photo']},'truth-final').ending,'escape');
 assert.equal(getEndingPresentation('truth').title,'진실 엔딩');
 assert.notEqual(getEndingPresentation('stay').description,getEndingPresentation('escape').description);
});


test('render loop reuses cached interactable raycast objects and center pointer', async()=>{
 const fs=await import('node:fs/promises');
 const source=await fs.readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(source,/const targetRaycastObjects = interactables\.flatMap/);
 assert.match(source,/const centerScreen = new THREE\.Vector2\(0, 0\)/);
 assert.match(source,/raycaster\.setFromCamera\(centerScreen, camera\)/);
 assert.doesNotMatch(source,/const targetObjects = interactables\.flatMap/);
});


test('room lighting keeps the flashlight dominant with a restrained ambient fill',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
 assert.match(source, /new THREE\.HemisphereLight\([^;]+\.3\)/);
 assert.match(source, /const roomFillLight = new THREE\.PointLight\(0xc3c9d2, 0\.16, 4\.5, 2\)/);
 assert.match(source, /roomFillLight\.intensity = 0\.16/);
 assert.match(environment, /ceilingLampIntensity: lerp\(normalCeilingIntensity, 1\.55, panelBlend\)/);
});


test('corridor blackout has a readable slow flicker before the permanent light-off state',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
 assert.match(source, /let hallwayBlackoutPending = false/);
 assert.match(source, /hallwayFlickerStartedAt = time/);
 assert.match(source, /blackoutElapsed >= 1120/);
 assert.match(environment, /\.22 \+ \.78 \* Math\.abs\(Math\.sin\(blackoutElapsed \* \.0085\)\)/);
 assert.match(source, /audio\.playTone\(72, \.48, \.22, 'sine'\)/);
 assert.equal(source.includes("showMessage('뒤돌아본 순간, 복도 조명이 꺼졌다.'"), false);
});


test('room props include restrained frame, clock, desk, and chair detailing',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
 assert.match(source, /photo-inner-mat/);
 assert.match(source, /photo-frame/);
 assert.match(source, /clock-ticks/);
 assert.match(source, /desk-front-edge/);
 assert.match(source, /desk-stretcher-front/);
 assert.match(source, /desk-chair-rear-leg-a/);
 assert.match(source, /desk-chair-back-rail/);
 assert.match(source, /mirror-inner-lip/);
});


test('room surfaces use lightweight procedural plaster, wood, and fabric textures',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
 assert.match(source, /function makeSurfaceTexture\(kind: 'plaster' \| 'wood' \| 'fabric'\)/);
 assert.match(source, /new THREE\.DataTexture\(pixels, size, size, THREE\.RGBAFormat\)/);
 assert.match(source, /map: makeSurfaceTexture\('plaster'\)/);
 assert.match(source, /map: makeSurfaceTexture\('wood'\)/);
 assert.match(source, /map: makeSurfaceTexture\('fabric'\)/);
 assert.match(source, /texture\.generateMipmaps = true/);
});


test('camera composition uses a slightly narrower default view while preserving close inspection focus',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 const environment = await readFile(new URL('../src/environment.ts', import.meta.url), 'utf8');
 const npc = await readFile(new URL('../src/npc.ts', import.meta.url), 'utf8');
 assert.match(source, /new THREE\.PerspectiveCamera\(58, innerWidth \/ innerHeight, 0\.1, 80\)/);
 assert.match(environment, /const targetFov = input\.pressureActive \? Math\.max\(48, input\.baseFov - 6\) : stage >= 2 \? Math\.max\(50, input\.baseFov - 3\) : input\.baseFov/);
 assert.match(source, /z: outsideFigureStartZ \+ \(memory\.pose === 'open' \? -0\.38 : memory\.pose === 'guarded' \? 0\.28 : 0\) \+ emotionalPose\.distance/);
 assert.match(npc, /if \(!moodActive \|\| !storyVisible\) return/);
 assert.match(npc, /figureHead\.rotation\.y = THREE\.MathUtils\.lerp/);
});


test('room includes subtle lived-in environmental details without adding colliders',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
 assert.match(source, /bedroom-baseboard-left/);
 assert.match(source, /hall-baseboard-left/);
 assert.match(source, /paper-scrap-a/);
 assert.match(source, /paper-scrap-b/);
 assert.match(source, /bedside-cable-loop/);
 assert.match(source, /bedside-adapter/);
});


test('choice-driven room details are deterministic and based on accumulated daily choices',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
 const roomState = await readFile(new URL('../src/room-state.ts', import.meta.url), 'utf8');
 const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 assert.match(source, /export function applyChoiceRoomChanges\(scene: THREE\.Scene, day: number, dailyChoices: readonly string\[\]\)/);
 assert.match(source, /choice\.endsWith\(':trust'\)/);
 assert.match(source, /choice\.endsWith\(':doubt'\)/);
 assert.match(source, /paper-scrap-a/);
 assert.match(source, /bedside-cable-loop/);
 assert.match(roomState, /applyChoiceRoomChanges\(scene, state\.day, state\.dailyChoices\)/);
 assert.match(mainSource, /applyRoomState\(scene, state\)/);
});


test('NPC gaze response is camera-aligned, smooth, and allocation-free in the render loop',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/npc.ts', import.meta.url), 'utf8');
 const memory = await readFile(new URL('../src/npc-memory.ts', import.meta.url), 'utf8');
 assert.ok(source.includes('const npcHeadWorld = new THREE.Vector3()'));
 assert.ok(source.includes('const gazeAlignment = npcGazeDirection.dot(cameraToNpc)'));
 assert.ok(source.includes('gazeAlignment > 0.78'));
 assert.ok(source.includes('Math.atan2(playerDirection.x, playerDirection.z)'));
 assert.ok(source.includes('figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, gazeHeadYaw, moodBlend)'));
 assert.ok(source.includes('const evidenceHeadTilt = behavior.evidenceCaution ? -0.055 : 0'));
 assert.ok(memory.includes('avoidGazeUntil = time + 1350'));
 assert.ok(source.includes('const gazeHeadYaw = avoidingGaze ? moodTarget.headYaw + behavior.gazeYawOffset : naturalHeadYaw'));
 assert.ok(source.includes('let moodActive = false'));
});


test('NPC behavior changes after sustained gaze and recorded archive discoveries',async()=>{
 const {getNpcBehavior}=await import('../src/story.ts');
 const brief=getNpcBehavior(900,false);
 assert.equal(brief.avoidGaze,false);
 assert.equal(brief.evidenceCaution,false);
 const watched=getNpcBehavior(2400,false);
 assert.equal(watched.avoidGaze,true);
 assert.equal(watched.gazeYawOffset,0.52);
 const discovered=getNpcBehavior(900,true);
 assert.equal(discovered.evidenceCaution,true);
 assert.equal(discovered.distanceOffset,0.16);
 const {shouldMaintainNpcGaze}=await import('../src/story.ts');
 assert.equal(shouldMaintainNpcGaze(true,5000),true);
 assert.equal(shouldMaintainNpcGaze(false,700),true);
 assert.equal(shouldMaintainNpcGaze(false,1050),false);
 assert.equal(shouldMaintainNpcGaze(false,-1),false);
 });



test('final NPC dialogue and option labels branch from earlier player choices and collected evidence', async () => {
 const {getNpcDialogueBranch}=await import('../src/story.ts');
 const base={choice:'help',dailyChoices:['1:trust','2:trust','3:trust'],trust:3,doubt:0,inspected:['photo','clock']};
 const compassionate=getNpcDialogueBranch(base,1);
 assert.equal(compassionate.branch,'compassionate');
 assert.match(compassionate.line,/나도 숨기지 않고/);
 assert.match(compassionate.optionLabels[2],/함께 나가자/);
 const guarded=getNpcDialogueBranch({...base,choice:'leave',dailyChoices:['1:doubt'],trust:0,doubt:1},1);
 assert.equal(guarded.branch,'guarded');
 assert.match(guarded.optionLabels[0],/직접 판단/);
 const investigator=getNpcDialogueBranch({...base,inspected:['photo','clock','note','mirror','boarded-window','drawer-paper']},2);
 assert.equal(investigator.branch,'investigator');
 assert.match(investigator.optionLabels[0],/모든 기록/);
 const uncertain=getNpcDialogueBranch({...base,dailyChoices:[],trust:0,doubt:0},0);
 assert.equal(uncertain.branch,'uncertain');
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(source,/getNpcDialogueBranch\(state, step\)/);
 assert.match(source,/dialogueBranch\.optionLabels/);
});



test('NPC notices consistency or contradiction between daily choices and dialogue', async () => {
 const {getNpcConsistencyMemory}=await import('../src/story.ts');
 const trustDays=['1:trust','2:trust','3:trust','4:doubt'];
 const doubtDays=['1:doubt','2:doubt','3:doubt','4:trust'];
 const consistent=getNpcConsistencyMemory(trustDays,['0:trust'],1);
 assert.equal(consistent.pattern,'consistent');
 assert.match(consistent.line,/아침마다 보여 준 태도/);
 const contradictsDaily=getNpcConsistencyMemory(trustDays,['0:doubt'],1);
 assert.equal(contradictsDaily.pattern,'conflicted');
 assert.match(contradictsDaily.line,/아침마다 내 쪽을 믿는/);
 const reversedDaily=getNpcConsistencyMemory(doubtDays,['0:trust'],1);
 assert.equal(reversedDaily.pattern,'conflicted');
 assert.match(reversedDaily.line,/아침마다 나를 의심/);
 const changesMind=getNpcConsistencyMemory(trustDays,['0:trust','1:doubt'],2);
 assert.equal(changesMind.pattern,'changed');
 assert.match(changesMind.line,/처음에는 내 말을 믿어/);
 const keepsCourse=getNpcConsistencyMemory(doubtDays,['0:doubt','1:doubt'],2);
 assert.equal(keepsCourse.pattern,'consistent');
 assert.match(keepsCourse.line,/네 태도는 일관돼/);
 assert.equal(getNpcConsistencyMemory([],[],0).pattern,'none');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcConsistencyMemory\(state\.dailyChoices, history, step\)/);
 assert.match(main,/consistencyMemory\.line/);
});


test('final dialogue reuses reply memory for evidence claims instead of a second claim block', async () => {
 const {getNpcReplyMemory}=await import('../src/story.ts');
 const falseClaim=getNpcReplyMemory(['1:claim-files'],0,0,[],['photo','clock'],2);
 assert.match(falseClaim.line,/아직 네 조사 기록에 없어/);
 const trueClaim=getNpcReplyMemory(['1:claim-files'],0,0,[],['photo','archive-files'],2);
 assert.match(trueClaim.line,/사실이야/);
 assert.equal(getNpcReplyMemory([],0,0,[],[],1).line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const story=await readFile(new URL('../src/story.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/claimLine = lastChoice === 'claim-files' \|\| lastChoice === 'claim-first-photo' \? replyMemory\.line : ''/);
 assert.match(main,/kind:'claim-files'/);
 assert.match(state,/claim-files/);
 assert.doesNotMatch(story,/export (type|function) getNpcClaimMemory|export type NpcClaimMemory/);
 assert.doesNotMatch(main,/getNpcClaimMemory|claimMemory/);
});


test('NPC checks the claimed first clue through reply memory against the real inspection order', async () => {
 const {getNpcReplyMemory}=await import('../src/story.ts');
 const correct=getNpcReplyMemory(['1:claim-first-photo'],0,0,[],['photo','clock'],2);
 assert.match(correct.line,/사진이 처음이었지/);
 const incorrect=getNpcReplyMemory(['1:claim-first-photo'],0,0,[],['clock','photo'],2);
 assert.match(incorrect.line,/시계/);
 assert.match(incorrect.line,/기록은 그대로 남아/);
 assert.equal(getNpcReplyMemory([],0,0,[],[],1).line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const story=await readFile(new URL('../src/story.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/claimLine = lastChoice === 'claim-files' \|\| lastChoice === 'claim-first-photo' \? replyMemory\.line : ''/);
 assert.match(main,/kind:'claim-first-photo'/);
 assert.match(state,/claim-first-photo/);
 assert.doesNotMatch(story,/export (type|function) getNpcOrderMemory|export type NpcOrderMemory/);
 assert.doesNotMatch(main,/getNpcOrderMemory|orderMemory/);
});


test('NPC remembers repeatedly inspected objects and carefully qualifies unexamined clues', async () => {
 const {getNpcHabitMemory}=await import('../src/story.ts');
 const repeated=getNpcHabitMemory({photo:3,clock:1,note:1},['photo','clock','note']);
 assert.equal(repeated.repeatedTarget,'photo');
 assert.equal(repeated.skippedTarget,'mirror');
 assert.match(repeated.line,/사진을 여러 번 확인했지/);
 assert.match(repeated.line,/거울은 끝내 확인하지 않았어/);
 assert.match(repeated.line,/일부러 피한 건지/);
 const noRepeated=getNpcHabitMemory({photo:1,clock:1,note:1,mirror:1},['photo','clock','note','mirror']);
 assert.equal(noRepeated.repeatedTarget,null);
 assert.equal(noRepeated.skippedTarget,'boarded-window');
 const insufficient=getNpcHabitMemory({photo:1,clock:1},['photo','clock']);
 assert.equal(insufficient.line,'');
 const empty=getNpcHabitMemory({},[]);
 assert.equal(empty.line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/state\.inspectionCounts\[target\.id\] = Math\.min\(100/);
 assert.match(main,/getNpcHabitMemory\(state\.inspectionCounts \?\? \{\}, state\.inspected\)/);
 assert.match(main,/step === 1 \? habitMemory\.line : ''/);
 assert.match(state,/inspectionCounts\?: Record<string, number>/);
 assert.match(state,/value\.inspectionCounts !== undefined/);
});


test('NPC body language reflects trust, doubt, repeated inspection, and skipped clues', async () => {
 const {getNpcEmotionalPose}=await import('../src/story.ts');
 const open=getNpcEmotionalPose(6,1,[],{photo:1,clock:1},['photo','clock']);
 assert.equal(open.expression,'open');
 assert.ok(open.armAngle>0);
 assert.ok(open.distance<0);
 const guarded=getNpcEmotionalPose(0,6,[],{photo:1,clock:1},['photo','clock']);
 assert.equal(guarded.expression,'guarded');
 assert.ok(guarded.armAngle<0);
 assert.ok(guarded.distance>0);
 const curious=getNpcEmotionalPose(0,0,[],{photo:3,clock:1},['photo','clock']);
 assert.equal(curious.expression,'curious');
 assert.ok(curious.headTilt<0);
 const evasive=getNpcEmotionalPose(0,0,[],{photo:1,clock:1,note:1,mirror:1},['photo','clock','note','mirror']);
 assert.equal(evasive.expression,'evasive');
 assert.ok(evasive.headYaw>0);
 const neutral=getNpcEmotionalPose(0,0,[],{photo:1},['photo']);
 assert.equal(neutral.expression,'neutral');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcEmotionalPose\(state\.trust, state\.doubt, state\.dailyChoices, state\.inspectionCounts \?\? \{\}, state\.inspected\)/);
 assert.match(main,/bodyTilt: \(memory\.pose === 'open' \? -0\.045 : memory\.pose === 'guarded' \? 0\.065 : 0\) \+ emotionalPose\.bodyLean/);
 assert.match(main,/armTilt: \(memory\.pose === 'open' \? 0\.18 : memory\.pose === 'guarded' \? -0\.12 : 0\) \+ emotionalPose\.armAngle/);
 assert.match(main,/headTilt: \(memory\.pose === 'guarded' \? -0\.12 : 0\) \+ emotionalPose\.headTilt/);
 assert.match(main,/headYaw: \(memory\.pose === 'open' \? -0\.16 : memory\.pose === 'guarded' \? 0\.42 : 0\.08\) \+ emotionalPose\.headYaw/);
});


test('NPC response timing reflects contradictions, relationship, and final choices', async () => {
 const {getNpcResponseTiming}=await import('../src/story.ts');
 const falseClaim=getNpcResponseTiming('claim-files',0,0,[],['photo','clock']);
 assert.equal(falseClaim.delayMs,1250);
 assert.match(falseClaim.beatLine,/기록철이 놓였던 자리/);
 const falseOrder=getNpcResponseTiming('claim-first-photo',0,0,[],['clock','photo']);
 assert.equal(falseOrder.delayMs,980);
 const guardedTrust=getNpcResponseTiming('trust',0,5,[],[]);
 assert.equal(guardedTrust.delayMs,900);
 const openTrust=getNpcResponseTiming('trust',5,0,[],[]);
 assert.equal(openTrust.delayMs,360);
 const finalStay=getNpcResponseTiming('stay',0,0,[],[]);
 assert.equal(finalStay.delayMs,1050);
 assert.ok(finalStay.headYawOffset > 0);
 assert.ok(finalStay.bodyLean > 0);
 const truth=getNpcResponseTiming('truth',0,0,[],[]);
 assert.equal(truth.delayMs,720);
 assert.ok(Math.abs(truth.headYawOffset) < 0.1);
 const falseClaimPose=getNpcResponseTiming('claim-files',0,0,[],['photo']);
 assert.ok(falseClaimPose.headYawOffset > 0.3);
 assert.ok(falseClaimPose.headTilt < 0);
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcResponseTiming\(/);
 assert.match(main,/if \(npcResponsePending\) return/);
 assert.match(main,/item as HTMLButtonElement\)\.disabled = true/);
 assert.match(main,/response\.beatLine/);
 assert.match(main,/response\.delayMs/);
});

test('NPC reply content and length adapt to the previous answer, evidence, and relationship', async () => {
 const {getNpcReplyMemory}=await import('../src/story.ts');
 const open=getNpcReplyMemory(['0:trust'],5,0,[],['photo','clock'],1);
 assert.equal(open.tone,'open');
 assert.equal(open.length,'long');
 assert.match(open.line,/중요한 사실을 숨기지 않을게/);
 const guarded=getNpcReplyMemory(['0:trust'],0,5,[],['photo'],1);
 assert.equal(guarded.tone,'measured');
 assert.equal(guarded.length,'long');
 const doubt=getNpcReplyMemory(['0:doubt'],0,5,[],['photo'],1);
 assert.equal(doubt.tone,'guarded');
 assert.equal(doubt.length,'short');
 const verified=getNpcReplyMemory(['1:claim-files'],0,0,[],['photo','archive-files'],2);
 assert.match(verified.line,/사실이야/);
 const contradicted=getNpcReplyMemory(['1:claim-files'],0,0,[],['photo'],2);
 assert.match(contradicted.line,/아직 네 조사 기록에 없어/);
 const firstWrong=getNpcReplyMemory(['1:claim-first-photo'],0,0,[],['clock','photo'],2);
 assert.match(firstWrong.line,/시계/);
 const evidenceRich=getNpcReplyMemory(['1:truth'],0,0,[],['photo','clock','note','mirror','boarded-window','drawer-paper'],2);
 assert.equal(evidenceRich.length,'long');
 assert.match(evidenceRich.line,/여덟 개 중 6개/);
 assert.equal(getNpcReplyMemory([],0,0,[],[],1).line,'');
 assert.equal(getNpcReplyMemory(['0:truth'],0,0,[],[],0).tone,'none');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcReplyMemory\(history, state\.trust, state\.doubt, state\.dailyChoices, state\.inspected, step\)/);
 assert.match(main,/claimLine = lastChoice === 'claim-files' \|\| lastChoice === 'claim-first-photo' \? replyMemory\.line : ''/);
 assert.match(main,/!claimLine \? replyMemory\.line : ''/);
});


test('NPC avoids repeating the same answer when the player repeats a dialogue choice', async () => {
 const {getNpcRepetitionMemory}=await import('../src/story.ts');
 const trust=getNpcRepetitionMemory(['0:trust','1:trust'],2,['photo','clock']);
 assert.equal(trust.repeatedChoice,'trust');
 assert.equal(trust.repeatCount,2);
 assert.match(trust.line,/같은 말을 되풀이하지 않을게/);
 const doubt=getNpcRepetitionMemory(['0:doubt','1:doubt'],2,['photo']);
 assert.equal(doubt.repeatedChoice,'doubt');
 assert.match(doubt.line,/같은 변명을 늘어놓지는 않겠어/);
 const truth=getNpcRepetitionMemory(['0:truth','1:truth'],2,['photo','clock','note']);
 assert.equal(truth.repeatedChoice,'truth');
 assert.match(truth.line,/흔적은 3개/);
 const changed=getNpcRepetitionMemory(['0:trust','1:doubt'],2,[]);
 assert.equal(changed.line,'');
 assert.equal(changed.repeatCount,1);
 assert.equal(getNpcRepetitionMemory(['0:trust'],2,[]).line,'');
 assert.equal(getNpcRepetitionMemory(['0:trust','1:trust'],1,[]).line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcRepetitionMemory\(history, step, state\.inspected\)/);
 assert.match(main,/\|\| repetitionMemory\.line/);
 assert.match(main,/state\.storyDialogueHistory\.push/);
 assert.doesNotMatch(main,/getNpcConversationMemory|conversationMemory/);
});


test('NPC remembers the previous playthrough ending and compares current progress', async () => {
 const {getNpcPreviousRunMemory}=await import('../src/story.ts');
 const history=[{ending:'truth',clues:8,trust:7,doubt:1,choice:'help'}];
 const opening=getNpcPreviousRunMemory(history,1,0,['photo'],2,0);
 assert.equal(opening.previousEnding,'truth');
 assert.match(opening.line,/진실에 도달했지/);
 const progress=getNpcPreviousRunMemory(history,1,1,['photo','clock'],2,0);
 assert.match(progress.line,/지난번보다 아직 확인하지 못한 흔적이 많아/);
 assert.match(progress.line,/지난번에는 8개였고, 지금은 2개/);
 const attitude=getNpcPreviousRunMemory(history,1,2,['photo','clock'],0,5);
 assert.match(attitude.line,/지난번보다 나를 더 의심하고 있네/);
 const escape=getNpcPreviousRunMemory([{ending:'escape',clues:5,trust:2,doubt:4,choice:'leave'}],2,0,[],0,0);
 assert.match(escape.line,/문을 통과했어/);
 const stay=getNpcPreviousRunMemory([{ending:'stay',clues:3,trust:0,doubt:6,choice:'leave'}],2,0,[],0,0);
 assert.match(stay.line,/이곳에 남기로 했지/);
 assert.equal(getNpcPreviousRunMemory([],0,0,[],0,0).line,'');
 assert.equal(getNpcPreviousRunMemory(history,0,0,[],0,0).line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcPreviousRunMemory\(getEndingHistory\(\), getCompletedRuns\(\), step/);
 assert.ok(main.includes(`const memoryLine = step === 0
    ? memory.evidenceLine
    : previousRunMemory.line`));
});


test('ending history run numbers remain unique after the 30-record history limit', () => {
  assert.equal(getNextEndingRunNumber([], 0), 1);
  const firstThirty = Array.from({ length: 30 }, (_, index) => ({ run: index + 1 }));
  assert.equal(getNextEndingRunNumber(firstThirty, 30), 31);
  const retainedAfterSixty = Array.from({ length: 30 }, (_, index) => ({ run: index + 31 }));
  assert.equal(getNextEndingRunNumber(retainedAfterSixty, 60), 61);
  assert.equal(getNextEndingRunNumber([{ run: 40 }], 3), 41);
  assert.equal(getNextEndingRunNumber([{ run: 4 }], 9), 10);
  assert.equal(getNextEndingRunNumber([], -5), 1);
  assert.equal(getNextEndingRunNumber([], Number.NaN), 1);
});

test('ending, credits, archive, and NPC response text use actual newline escapes', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\\\\n/);
  assert.match(source, /presentation\.description\s*\+\s*'\\n\\n플레이 기록'/);
  assert.match(source, /ui\.storyCopy\.textContent='THE LAST CHOICE\\n심리 공포 게임/);
  assert.match(source, /ui\.storyCopy\.textContent='발견한 결말\\n'/);
  assert.match(source, /ui\.storyCopy\.textContent \+= `\\n\\n\$\{response\.beatLine\}`/);
});


test('daily mission briefings name every required investigation target and use matching counts', async () => {
  const targetLabels = {
    photo: '사진',
    clock: '시계',
    note: '쪽지',
    mirror: '거울',
    'boarded-window': '창문',
    'desk-drawer': '서랍',
    'drawer-paper': '메모',
    'archive-recorder': '녹음기',
    'archive-files': '기록철'
  };
  const { readFile } = await import('node:fs/promises');
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  for (const [index, mission] of DAILY_MISSIONS.entries()) {
    assert.ok(mission.required.length > 0, `DAY ${index + 1} has no required targets`);
    assert.equal(new Set(mission.required).size, mission.required.length, `DAY ${index + 1} repeats a target`);
    for (const id of mission.required) {
      assert.ok(room.includes(`'${id}'`), `DAY ${index + 1} references missing interactable ${id}`);
    }
  }
  for (const day of [3, 6, 8]) {
    const mission = DAILY_MISSIONS[day - 1];
    for (const id of mission.required) {
      assert.ok(mission.story.includes(targetLabels[id]), `DAY ${day} briefing omits ${id}`);
    }
  }
  assert.match(DAILY_MISSIONS[9].story, /여덟 가지 핵심 흔적/);
});


test('maintenance annex receives optional day-specific records without changing core ending clues', () => {
  assert.match(getDailyRoomEvent(4, 'maintenance-log') ?? '', /전원은 꺼져 있었다/);
  assert.match(getDailyRoomEvent(7, 'maintenance-breaker') ?? '', /어제와 같은 방향/);
  assert.match(getDailyRoomEvent(9, 'maintenance-log') ?? '', /내일의 점검 결과/);
  assert.equal(getDailyRoomEvent(3, 'maintenance-log'), null);
  assert.equal(getDailyRoomEvent(10, 'maintenance-breaker'), null);
  assert.deepEqual(DAILY_MISSIONS[9].required, [
    'photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'
  ]);
});

test('normal days describe baseline observations instead of new physical anomalies', () => {
  const baselineKeys = {
    1: [['photo', /기준 상태/]],
    4: [['drawer-paper', /어제와 같다/], ['maintenance-log', /어제의 기록/]],
    7: [['drawer-paper', /어제와 같다/], ['maintenance-breaker', /어제와 같은 방향/]],
    9: [['drawer-paper', /오래된 필체/], ['maintenance-log', /내일의 점검 결과는 아직 비어/]]
  };
  for (const [day, entries] of Object.entries(baselineKeys)) {
    for (const [id, pattern] of entries) {
      const copy = getDailyRoomEvent(Number(day), id) ?? '';
      assert.match(copy, pattern, `DAY ${day} ${id} should describe a baseline observation`);
    }
  }
  for (const day of [1, 4, 7, 9]) {
    for (const id of ['photo', 'drawer-paper', 'maintenance-log', 'maintenance-breaker']) {
      const copy = getDailyRoomEvent(day, id) ?? '';
      assert.doesNotMatch(copy, /새로 적|추가됐|달라졌|바뀌었다|생겼다|기울어 있다/, `quiet DAY ${day} ${id}`);
    }
  }
  assert.match(getDailyRoomEvent(2, 'mirror') ?? '', /늦게 움직인다/);
});


test('optional archive and maintenance investigations exist without changing the eight mandatory ending clues', async () => {
 const { readFile } = await import('node:fs/promises');
 const roomSource = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
 const campaignSource = await readFile(new URL('../src/campaign.ts', import.meta.url), 'utf8');
 for (const id of ['archive-cabinet','archive-intercom','maintenance-cassette']) assert.ok(roomSource.includes(`'${id}'`), `missing optional interactable ${id}`);
 assert.match(campaignSource, /id:'archive-intercom'/);
 assert.match(campaignSource, /id:'archive-cabinet'/);
 assert.match(campaignSource, /id:'maintenance-cassette'/);
 assert.match(campaignSource, /'photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'/);
});


test('corridor visitor turns toward the archive wing only after recorder evidence is found',()=>{
 const ordinary=getCorridorReaction(5,3);
 const evidence=getCorridorReaction(5,3,0,0,false,{archiveEvidenceKnown:true});
 assert.ok(ordinary && evidence);
 assert.notEqual(evidence.x,ordinary.x);
 assert.equal(evidence.x,2.05);
 assert.equal(evidence.z,-10.45);
 assert.equal(evidence.headTurn,0.72);
 assert.ok(evidence.durationMs>ordinary.durationMs);
 assert.match(evidence.message,/기록실 쪽/);
});

test('corridor NPC changes its position and posture after repeated inspections',()=>{
 const base=getCorridorReaction(5,3);
 const repeated=getCorridorReaction(5,3,0,0,false,{repeatedInspectionCount:3,repeatedInspectionTarget:'desk-drawer'});
 assert.ok(base && repeated);
 assert.notEqual(repeated.x,base.x);
 assert.notEqual(repeated.headTurn,base.headTurn);
 assert.ok(repeated.durationMs>base.durationMs);
});


test('every prop inspected at least twice gets its own persistent room trace',()=>{
 assert.deepEqual(getMemoryRoomTraces({photo:2,note:3,'archive-files':4,mirror:1,clock:Infinity}),[
  {target:'photo',repetitions:2},
  {target:'note',repetitions:3},
  {target:'archive-files',repetitions:4},
 ]);
 assert.deepEqual(getMemoryRoomTraces({'drawer-paper':2,'desk-drawer':2}),[
  {target:'desk-drawer',repetitions:2},
  {target:'drawer-paper',repetitions:2},
 ]);
 assert.deepEqual(getMemoryRoomTraces({photo:1,note:-3,clock:0}),[]);
});


test('decorative props only begin drifting after remaining unseen, with a bounded offset',()=>{
 assert.equal(getUnobservedPropDriftProgress(0),0);
 assert.equal(getUnobservedPropDriftProgress(1599),0);
 assert.equal(getUnobservedPropDriftProgress(1600),0);
 assert.ok(getUnobservedPropDriftProgress(3850)>0.49);
 assert.equal(getUnobservedPropDriftProgress(6100),1);
 assert.equal(getUnobservedPropDriftProgress(9000),1);
 assert.equal(getUnobservedPropDriftProgress(Infinity),0);
 assert.equal(getUnobservedPropDriftProgress(NaN),0);
});


test('room return state is saved, bounded, and reset for a new day', async()=>{
 const {readFile}=await import('node:fs/promises');
 const stateSource=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 const mainSource=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const roomSource=await readFile(new URL('../src/room.ts',import.meta.url),'utf8');
 assert.match(stateSource,/roomReturnCount\?: number/);
 assert.match(stateSource,/value\.roomReturnCount === undefined/);
 const roomStateSource=await readFile(new URL('../src/room-state.ts',import.meta.url),'utf8');
 const environmentSource=await readFile(new URL('../src/environment.ts',import.meta.url),'utf8');
 assert.match(mainSource,/state\.roomReturnCount = Math\.min\(8, \(state\.roomReturnCount \?\? 0\) \+ 1\)/);
 assert.match(mainSource,/state\.roomReturnCount = 0/);
 assert.match(mainSource,/applyRoomReturnChanges\(scene, state\.roomReturnCount, state\.dailyChoices\)/);
 assert.match(roomStateSource,/applyRoomReturnChanges\(scene, state\.roomReturnCount \?\? 0, state\.dailyChoices\)/);
 assert.match(roomSource,/export function applyRoomReturnChanges/);
 assert.match(roomSource,/paper\.position\.z = 0\.72 - leaning \* 0\.1 \+ count \* 0\.015/);
 assert.match(roomSource,/adapter\.position\.x = -2\.98 \+ count \* 0\.012/);
 assert.match(roomSource,/ceilingLight\.position\.x = -2\.5 \+ count \* 0\.018/);
 assert.doesNotMatch(roomSource,/ceilingLight\.intensity/);
 assert.doesNotMatch(roomSource,/hallwayLight\.intensity/);
 assert.match(mainSource,/const roomReturnLevel = Math\.max\(0, Math\.min\(8, Math\.floor\(state\.roomReturnCount \?\? 0\)\)\)/);
 assert.match(environmentSource,/returnLevel \* 0\.045/);
 assert.match(environmentSource,/returnLevel \* 0\.025/);
 assert.match(roomSource,/chair\.rotation\.y = count \* 0\.012/);
 assert.match(roomSource,/desk-chair-memory-group/);
 assert.match(roomSource,/desk-chair-side-brace-b/);
});

test('final conversation shows one branch and at most two deduplicated memory lines', async()=>{
 const { readFile } = await import('node:fs/promises');
 const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 const story = await readFile(new URL('../src/story.ts', import.meta.url), 'utf8');
 const dialogue = await readFile(new URL('../src/dialogue.ts', import.meta.url), 'utf8');
 const campaignSource = await readFile(new URL('../src/campaign.ts', import.meta.url), 'utf8');
 assert.match(main, /body = composeNpcDialogueBody\(\{/);
 assert.match(main, /branchLine: dialogueBranch\.line/);
 assert.match(main, /memoryLines: \[coreMemoryLine, claimLine, memoryLine\]/);
 assert.match(dialogue, /if \(memoryCount >= 2\) break/);
 assert.doesNotMatch(main, /getNpcClaimMemory|getNpcOrderMemory|getNpcConversationMemory|getNpcActionMemory/);
 for (const name of ['getNpcProximityBehavior', 'getNpcTrackingPose', 'getNpcRememberedTrackingPose', 'getNpcActionReaction', 'getNpcActionMemory', 'getNpcConversationMemory', 'getNpcClaimMemory', 'getNpcOrderMemory']) {
  assert.doesNotMatch(story, new RegExp(`export function ${name}`), `${name} should be removed`);
 }
 assert.doesNotMatch(campaignSource, /PursuerMemoryProfile|getPursuerDecision|getPursuerNoiseChance|shouldPlayPursuerCounterCue/);
});


test('every daily mission objective has a matching physical interactable in the room', async () => {
  const { readFile } = await import('node:fs/promises');
  const room = await readFile(new URL('../src/room.ts', import.meta.url), 'utf8');
  const interactableIds = new Set(
    [...room.matchAll(/addInteractable\([^,]+,\s*'([^']+)'/g)].map(match => match[1])
  );

  for (const [index, mission] of DAILY_MISSIONS.entries()) {
    assert.ok(mission.required.length > 0, `DAY ${index + 1} must have objectives`);
    assert.equal(new Set(mission.required).size, mission.required.length,
      `DAY ${index + 1} must not repeat an objective`);
    for (const id of mission.required) {
      assert.ok(interactableIds.has(id),
        `DAY ${index + 1} objective "${id}" must exist as a physical interactable`);
    }
  }
});

test('the final-day objective set is exactly the eight core clues used by the final door', () => {
  const expected = [
    'photo', 'clock', 'note', 'mirror', 'boarded-window',
    'drawer-paper', 'archive-recorder', 'archive-files'
  ];
  assert.deepEqual(getDailyMission(10).required, expected);
});


test('DAY 3 recorder and DAY 6 archive files are reachable and unobstructed from playable positions', () => {
  const scene = new THREE.Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);
  scene.updateMatrixWorld(true);

  const collision = createCollisionSystem(
    colliders,
    { minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55 },
    0.28
  );
  const targetObjects = interactables.flatMap(item => [item.mesh, ...(item.hitObjects ?? [])]);
  const raycaster = new THREE.Raycaster();
  raycaster.near = 0.05;
  raycaster.far = 3.2;

  const routes = [
    { id: 'archive-recorder', origin: new THREE.Vector3(4.45, 1.65, -10.45) },
    { id: 'archive-files', origin: new THREE.Vector3(6.95, 1.65, -7.95) }
  ];

  for (const route of routes) {
    assert.equal(
      collision.canOccupy(route.origin.x, route.origin.z),
      true,
      `player must be able to stand at the inspection position for ${route.id}`
    );

    const target = scene.getObjectByName(route.id);
    assert.ok(target, `missing scene object for ${route.id}`);
    const destination = target.getWorldPosition(new THREE.Vector3());
    raycaster.set(route.origin, destination.sub(route.origin).normalize());

    const targetHit = raycaster.intersectObjects(targetObjects, true)[0];
    assert.ok(targetHit, `${route.id} must be hit by the interaction ray`);
    const candidate = findInteractableAncestor(targetHit.object, interactables);
    assert.equal(candidate?.id, route.id, `interaction ray must resolve to ${route.id}`);

    const sceneHit = raycaster.intersectObjects(scene.children, true)[0];
    assert.ok(sceneHit, `scene occlusion ray must hit ${route.id}`);
    const sceneOwner = findInteractableAncestor(sceneHit.object, interactables);
    assert.equal(sceneOwner?.id, route.id, `${route.id} must not be hidden behind another object`);
    assert.ok(sceneHit.distance <= targetHit.distance + 0.025);
  }
});


test('DAY 10 final door is reachable from the corridor, correctly gated, and opens only with the clue code', async () => {
  const scene = new THREE.Scene();
  const colliders = [];
  const interactables = [];
  const room = createRoom(scene, colliders, interactables);
  scene.updateMatrixWorld(true);

  const collision = createCollisionSystem(
    colliders,
    { minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55 },
    0.28
  );
  const approach = new THREE.Vector3(0, 1.65, -14.2);
  assert.equal(collision.canOccupy(approach.x, approach.z), true,
    'player must be able to stand in front of the final door');

  const doorTarget = interactables.find(item => item.id === 'door');
  assert.ok(doorTarget, 'the final door must be registered as an interactable');
  assert.equal(getInteractionRoute(doorTarget.action), 'puzzle');

  const doorCenter = doorTarget.mesh.getWorldPosition(new THREE.Vector3());
  const raycaster = new THREE.Raycaster(approach, doorCenter.sub(approach).normalize(), 0.05, 3.2);
  const hit = raycaster.intersectObjects(scene.children, true)[0];
  assert.ok(hit, 'the final door must be visible to the interaction ray');
  assert.equal(findInteractableAncestor(hit.object, interactables)?.id, 'door',
    'the first visible hit must resolve to the final door');

  const allClues = [
    'photo', 'clock', 'note', 'mirror', 'boarded-window',
    'drawer-paper', 'archive-recorder', 'archive-files'
  ];
  assert.equal(canOpenFinalDoor(9, allClues, allClues), false,
    'the door must remain locked before DAY 10');
  assert.equal(canOpenFinalDoor(10, allClues.slice(0, 7), allClues), false,
    'the door must remain locked when the final daily objective is incomplete');
  assert.equal(canOpenFinalDoor(10, allClues, allClues.slice(0, 7)), false,
    'the door must remain locked when one core clue has not been collected');
  assert.equal(canOpenFinalDoor(10, allClues, allClues), true,
    'the door gate must pass only after all eight objectives and clues are complete');

  assert.equal(isCorrectPuzzleCode('317'), true);
  assert.equal(isCorrectPuzzleCode(' 317 '), true);
  assert.equal(isCorrectPuzzleCode('371'), false);
  assert.equal(isCorrectPuzzleCode(''), false);

  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if\s*\(!canOpenFinalDoor\(state\.day,state\.dayInspected,state\.inspected\)\)/);
  assert.match(main, /if \(isCorrectPuzzleCode\(ui\.puzzleCode\.value\)\)/);
  assert.match(main, /function revealDoor\(\)/);
  assert.match(main, /outsideFigure\.visible = true/);
  assert.match(main, /colliders\.splice\(index, 1\)/);
  assert.match(main, /window\.setTimeout\(\(\) => beginDialogue\(\), 650\)/);
});
