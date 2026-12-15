import test from 'node:test';
import { getNextEndingRunNumber } from '../src/state.ts';
import assert from 'node:assert/strict';
import { DAILY_MISSIONS, getDailyMission, getMissionProgress, canSleep, canOpenFinalDoor, recordDailyInspection, getDayAtmosphere, getDailyRoomEvent, getCorridorReaction, getPursuerDecision, getPursuerMemoryResponse, getMemoryRoomTraces, getPursuerNoiseChance, shouldPlayPursuerCounterCue, getUnobservedPropDriftProgress } from '../src/campaign.ts';

test('campaign contains ten distinct daily missions without an unused duplicate clue count',()=>{
 assert.equal(DAILY_MISSIONS.length,10);
 assert.ok(DAILY_MISSIONS.every(mission => !('clueGoal' in mission)));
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
 assert.match(source, /new THREE\.HemisphereLight\([^;]+0\.22\)/);
 assert.match(source, /const roomFillLight = new THREE\.PointLight\(0xc3c9d2, 0\.08, 4\.5, 2\)/);
 assert.match(source, /roomFillLight\.intensity = 0\.08/);
 assert.match(source, /ceilingLamp\.intensity = environment\.ceilingLampIntensity/);
 assert.match(environment, /lerp\(normalCeilingIntensity, 1\.35, panelBlend\)/);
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
 assert.match(source, /getEnvironmentFrameState\(/);
 assert.match(environment, /input\.pressureActive \? Math\.max\(48, input\.baseFov - 6\) : stage >= 2 \? Math\.max\(50, input\.baseFov - 3\) : input\.baseFov/);
 assert.match(source, /npcController\.setMood\(/);
 assert.match(source, /npcController\.updateMood\(/);
 assert.match(npc, /moodTarget\.z/);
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
 const mainSource = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
 assert.match(source, /export function applyChoiceRoomChanges\(scene: THREE\.Scene, day: number, dailyChoices: readonly string\[\]\)/);
 assert.match(source, /choice\.endsWith\(':trust'\)/);
 assert.match(source, /choice\.endsWith\(':doubt'\)/);
 assert.match(source, /paper-scrap-a/);
 assert.match(source, /bedside-cable-loop/);
 const roomStateSource = await readFile(new URL('../src/room-state.ts', import.meta.url), 'utf8');
 assert.match(mainSource, /applyRoomState\(scene, state\)/);
 assert.match(roomStateSource, /applyChoiceRoomChanges\(scene, state\.day, state\.dailyChoices\)/);
});


test('NPC gaze response is camera-aligned, smooth, and allocation-free in the render loop',async()=>{
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/npc.ts', import.meta.url), 'utf8');
 const memorySource = await readFile(new URL('../src/npc-memory.ts', import.meta.url), 'utf8');
 assert.ok(source.includes('const npcHeadWorld = new THREE.Vector3()'));
 assert.ok(source.includes('const gazeAlignment = npcGazeDirection.dot(cameraToNpc)'));
 assert.ok(source.includes('gazeAlignment > 0.78'));
 assert.ok(source.includes('Math.atan2(playerDirection.x, playerDirection.z)'));
 assert.ok(source.includes('figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, gazeHeadYaw, moodBlend)'));
 assert.ok(source.includes('const gazeHeadTilt = moodTarget.headTilt + evidenceHeadTilt'));
 assert.ok(memorySource.includes('avoidGazeUntil = time + 1350'));
 assert.ok(source.includes('const gazeHeadYaw = avoidingGaze ? moodTarget.headYaw + behavior.gazeYawOffset : naturalHeadYaw'));
 assert.ok(source.includes('function updateMood('));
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
 const {getNpcProximityBehavior}=await import('../src/story.ts');
 assert.deepEqual(getNpcProximityBehavior(2.8,false),{retreating:true,retreatDistance:0.78});
 assert.deepEqual(getNpcProximityBehavior(3.7,true),{retreating:true,retreatDistance:0.78});
 assert.deepEqual(getNpcProximityBehavior(4.2,true),{retreating:false,retreatDistance:0});
});

test('NPC proximity reaction uses hysteresis and eases back after the player leaves', async () => {
 const {getNpcProximityBehavior}=await import('../src/story.ts');
 assert.equal(getNpcProximityBehavior(3.1,false).retreating,true);
 assert.equal(getNpcProximityBehavior(3.7,true).retreating,true);
 assert.equal(getNpcProximityBehavior(4.2,true).retreating,false);
 assert.equal(getNpcProximityBehavior(Number.NaN,false).retreating,false);
});


test('NPC tracking turns body, torso, and head toward a nearby player with distance falloff', async () => {
 const {getNpcTrackingPose}=await import('../src/story.ts');
 const centered=getNpcTrackingPose(0,4,4);
 assert.ok(Math.abs(centered.bodyYaw) < 0.001);
 assert.ok(centered.influence > 0);
 const left=getNpcTrackingPose(-3,3,4.24);
 const right=getNpcTrackingPose(3,3,4.24);
 assert.ok(left.bodyYaw < 0);
 assert.ok(right.bodyYaw > 0);
 assert.ok(Math.abs(left.bodyYaw) <= 0.82);
 assert.ok(Math.abs(left.torsoYaw) < Math.abs(left.bodyYaw));
 assert.ok(Math.abs(left.headYaw) < 0.32);
 const far=getNpcTrackingPose(3,10,10.44);
 assert.equal(far.influence,0);
 assert.equal(far.bodyYaw,0);
 const invalid=getNpcTrackingPose(Number.NaN,0,2);
 assert.equal(invalid.influence,0);
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../src/npc.ts',import.meta.url),'utf8');
 assert.match(source,/outsideFigure\.rotation\.y = THREE\.MathUtils\.lerp/);
 assert.match(source,/figureBody\.rotation\.y = THREE\.MathUtils\.lerp/);
 assert.match(source,/figureArms\.rotation\.y = THREE\.MathUtils\.lerp/);
});


test('NPC briefly remembers the last visible bearing when the player circles behind', async () => {
 const {getNpcRememberedTrackingPose}=await import('../src/story.ts');
 const visible=getNpcRememberedTrackingPose(2,4,4.47,0,0,0);
 assert.equal(visible.remembering,false);
 assert.ok(visible.memoryYaw>0);
 const behind=getNpcRememberedTrackingPose(0,-4,4,0,visible.memoryYaw,500);
 assert.equal(behind.remembering,true);
 assert.equal(behind.memoryYaw,visible.memoryYaw);
 assert.ok(behind.bodyYaw>0);
 const expired=getNpcRememberedTrackingPose(0,-4,4,0,visible.memoryYaw,1600);
 assert.equal(expired.remembering,false);
 assert.equal(expired.bodyYaw,0);
 const far=getNpcRememberedTrackingPose(0,-12,12,0,visible.memoryYaw,500);
 assert.equal(far.remembering,false);
 assert.equal(far.bodyYaw,0);
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../src/npc-memory.ts',import.meta.url),'utf8');
 assert.match(source,/lastKnownWorldYaw/);
 assert.match(source,/time - lastKnownAt/);
});


test('NPC reacts differently to sprinting, sudden stops, and repeated inspection', async () => {
 const {getNpcActionReaction}=await import('../src/story.ts');
 const sprint=getNpcActionReaction(true,false,false,0);
 assert.ok(sprint.bodyTilt>0);
 assert.ok(sprint.distanceOffset>0);
 const stop=getNpcActionReaction(false,true,false,0);
 assert.ok(stop.headTilt>0);
 assert.equal(stop.distanceOffset,0);
 const inspect=getNpcActionReaction(false,false,true,1);
 const repeated=getNpcActionReaction(false,false,true,4);
 assert.ok(inspect.headTilt<0);
 assert.ok(repeated.distanceOffset>inspect.distanceOffset);
 assert.ok(Math.abs(repeated.armTilt)>Math.abs(inspect.armTilt));
 const neutral=getNpcActionReaction(false,false,false,0);
 assert.deepEqual(neutral,{bodyTilt:0,armTilt:0,headTilt:0,distanceOffset:0});
});


test('NPC final conversation recalls the player\'s observed movement and inspection habits', async () => {
  const {getNpcActionMemory}=await import('../src/story.ts');
  assert.match(getNpcActionMemory(3,0,0).actionLine,/서둘러 지나갈/);
  assert.match(getNpcActionMemory(0,3,0).actionLine,/갑자기 멈추곤/);
  assert.match(getNpcActionMemory(0,0,8).actionLine,/빠짐없이 살폈어/);
  assert.match(getNpcActionMemory(0,0,3,3).actionLine,/몇 번이고 다시 확인/);
  assert.match(getNpcActionMemory(0,0,3).actionLine,/꼼꼼히 살폈어/);
  assert.match(getNpcActionMemory(0,0,0).actionLine,/천천히 주변/);
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
  assert.match(source,/npcSprintCount \+= 1/);
  assert.match(source,/npcStopCount \+= 1/);
  assert.match(source,/npcInspectionCount \+= 1/);
  assert.match(source,/actionMemory\.actionLine/);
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


test('NPC conversation remembers the previous answer and recognizes repeated choice patterns', async () => {
 const {getNpcConversationMemory}=await import('../src/story.ts');
 assert.match(getNpcConversationMemory(['0:truth'],1).line,/누구인지부터/);
 assert.match(getNpcConversationMemory(['0:trust'],1).line,/믿어도 되냐고/);
 assert.match(getNpcConversationMemory(['0:doubt'],1).line,/거울 속의 나냐고/);
 assert.match(getNpcConversationMemory(['0:truth','1:truth'],2).line,/기록을 직접 확인/);
 assert.match(getNpcConversationMemory(['0:truth','1:truth'],2).patternLine,/두 번 모두 사실/);
 assert.match(getNpcConversationMemory(['0:trust','1:trust'],2).patternLine,/두 번 모두 내게 답/);
 assert.match(getNpcConversationMemory(['0:doubt','1:doubt'],2).patternLine,/두 번 모두 한 걸음/);
 assert.equal(getNpcConversationMemory([],0).line,'');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcConversationMemory\(state\.storyDialogueHistory \?\? \[\], step\)/);
 assert.match(main,/state\.storyDialogueHistory\.push/);
 assert.match(main,/state\.storyDialogueHistory = \[\]/);
 assert.match(state,/storyDialogueHistory\?: string\[\]/);
 assert.match(state,/v\.storyDialogueHistory === undefined/);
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
 assert.match(main,/getNpcConsistencyMemory\(state\.dailyChoices, state\.storyDialogueHistory \?\? \[\], step\)/);
 assert.match(main,/consistencyLine: consistencyMemory\.line/);
});


test('NPC verifies an explicit evidence claim against actual inspected records', async () => {
 const {getNpcClaimMemory}=await import('../src/story.ts');
 const falseClaim=getNpcClaimMemory(['photo','clock'],['1:claim-files'],2);
 assert.equal(falseClaim.verdict,'contradicted');
 assert.match(falseClaim.line,/조사 기록에는 그 흔적이 없어/);
 assert.match(falseClaim.line,/단정하진 않겠어/);
 const trueClaim=getNpcClaimMemory(['photo','archive-files'],['1:claim-files'],2);
 assert.equal(trueClaim.verdict,'verified');
 assert.match(trueClaim.line,/네 말을 믿을게/);
 assert.equal(getNpcClaimMemory(['archive-files'],[],2).verdict,'none');
 assert.equal(getNpcClaimMemory([],['1:claim-files'],1).verdict,'none');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcClaimMemory\(state\.inspected, state\.storyDialogueHistory \?\? \[\], step\)/);
 assert.match(main,/kind:'claim-files'/);
 assert.match(main,/claimLine: claimMemory\.line/);
 assert.match(state,/claim-files/);
});


test('NPC checks the claimed first clue against the real inspection order', async () => {
 const {getNpcOrderMemory}=await import('../src/story.ts');
 const correct=getNpcOrderMemory(['photo','clock','note'],['1:claim-first-photo'],2);
 assert.equal(correct.verdict,'verified');
 assert.match(correct.line,/처음 살펴본 건 사진/);
 const incorrect=getNpcOrderMemory(['clock','photo','note'],['1:claim-first-photo'],2);
 assert.equal(incorrect.verdict,'contradicted');
 assert.match(incorrect.line,/시계/);
 assert.match(incorrect.line,/기억과 실제 순서가 다른/);
 assert.equal(getNpcOrderMemory([],['1:claim-first-photo'],2).verdict,'contradicted');
 assert.equal(getNpcOrderMemory(['photo'],[],2).verdict,'none');
 assert.equal(getNpcOrderMemory(['photo'],['1:claim-first-photo'],1).verdict,'none');
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../src/main.ts',import.meta.url),'utf8');
 const state=await readFile(new URL('../src/state.ts',import.meta.url),'utf8');
 assert.match(main,/getNpcOrderMemory\(state\.inspected, state\.storyDialogueHistory \?\? \[\], step\)/);
 assert.match(main,/kind:'claim-first-photo'/);
 assert.match(state,/claim-first-photo/);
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
 assert.match(main,/habitLine: habitMemory\.line/);
 assert.match(state,/inspectionCounts\?: Record<string, number>/);
 assert.match(state,/v\.inspectionCounts === undefined/);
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
 assert.match(main,/bodyTilt: .*\+ emotionalPose\.bodyLean/);
 assert.match(main,/armTilt: .*\+ emotionalPose\.armAngle/);
 assert.match(main,/headTilt: .*\+ emotionalPose\.headTilt/);
 assert.match(main,/headYaw: .*\+ emotionalPose\.headYaw/);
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
 assert.match(main,/getNpcReplyMemory\(state\.storyDialogueHistory/);
 assert.match(main,/replyLine: replyMemory\.line/);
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
 assert.match(main,/getNpcRepetitionMemory\(state\.storyDialogueHistory \?\? \[\], step, state\.inspected\)/);
 assert.match(main,/repetitionLine: repetitionMemory\.line/);
 assert.match(main,/patternLine: conversationMemory\.patternLine/);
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
 assert.match(main,/previousRunLine: previousRunMemory\.line/);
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
    assert.equal(getMissionProgress(index + 1, []).required, mission.required.length, `DAY ${index + 1} objective count mismatch`);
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


test('maintenance annex receives optional day-specific anomalies without changing core ending clues', () => {
  assert.match(getDailyRoomEvent(4, 'maintenance-log') ?? '', /전원은 꺼져 있었다/);
  assert.match(getDailyRoomEvent(7, 'maintenance-breaker') ?? '', /반대 방향/);
  assert.match(getDailyRoomEvent(9, 'maintenance-log') ?? '', /내일의 점검 결과/);
  assert.equal(getDailyRoomEvent(3, 'maintenance-log'), null);
  assert.equal(getDailyRoomEvent(10, 'maintenance-breaker'), null);
  assert.deepEqual(DAILY_MISSIONS[9].required, [
    'photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'
  ]);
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


test('corridor NPC changes its position and posture to match observed player habits',()=>{
 const base=getCorridorReaction(5,3);
 const repeated=getCorridorReaction(5,3,0,0,false,{repeatedInspectionCount:3,repeatedInspectionTarget:'desk-drawer'});
 const sprinting=getCorridorReaction(5,3,0,0,false,{sprintCount:3});
 const stopping=getCorridorReaction(5,3,0,0,false,{stopCount:3});
 assert.ok(base && repeated && sprinting && stopping);
 assert.notEqual(repeated.x,base.x);
 assert.notEqual(repeated.headTurn,base.headTurn);
 assert.ok(repeated.durationMs>base.durationMs);
 assert.ok(sprinting.z>base.z);
 assert.notEqual(sprinting.rotationY,base.rotationY);
 assert.ok(stopping.z<base.z);
 assert.ok(stopping.durationMs>base.durationMs);
 assert.notEqual(stopping.armSpread,base.armSpread);
});


test('pursuer chooses between watching, hiding response, noise investigation, and pursuit',()=>{
 const watch=getPursuerDecision({observed:true,distance:5});
 const hide=getPursuerDecision({hiding:true,distance:1});
 const noise=getPursuerDecision({noise:true,distance:5});
 const rush=getPursuerDecision({moving:true,sprintCount:3,distance:5});
 const hesitate=getPursuerDecision({moving:false,stopCount:3,distance:5,elapsedMs:2000});
 const pursue=getPursuerDecision({distance:5});
 assert.equal(watch.mode,'watch');
 assert.equal(watch.approachSpeed,0.16);
 assert.equal(hide.mode,'hide');
 assert.equal(hide.approachSpeed,0);
 assert.equal(noise.mode,'investigate');
 assert.ok(noise.approachSpeed>pursue.approachSpeed);
 assert.equal(rush.mode,'rush');
 assert.ok(rush.approachSpeed>pursue.approachSpeed);
 assert.equal(hesitate.mode,'hesitate');
 assert.ok(hesitate.approachSpeed<pursue.approachSpeed);
 assert.equal(pursue.mode,'pursue');
 assert.equal(pursue.approachSpeed,7.4);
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

test('remembered sound sensitivity scales recharge attraction chance safely',()=>{
 assert.equal(getPursuerNoiseChance(1),0.28);
 assert.ok(getPursuerNoiseChance(1.2)>getPursuerNoiseChance(1));
 assert.equal(getPursuerNoiseChance(Infinity),0.28);
 assert.ok(Math.abs(getPursuerNoiseChance(100)-0.42)<1e-9);
});

test('patient pursuer plays one counter-cue only after a sustained hide',()=>{
 assert.equal(shouldPlayPursuerCounterCue('patient',649),false);
 assert.equal(shouldPlayPursuerCounterCue('patient',650),true);
 assert.equal(shouldPlayPursuerCounterCue('standard',900),false);
 assert.equal(shouldPlayPursuerCounterCue('observer',900),false);
});

test('remembered interceptor and observer profiles change pursuit decisions',()=>{
 const interceptor=getPursuerDecision({distance:3,memoryStyle:'interceptor'});
 const standard=getPursuerDecision({distance:3,memoryStyle:'standard'});
 const observer=getPursuerDecision({distance:5,moving:false,memoryStyle:'observer'});
 const ordinary=getPursuerDecision({distance:5,moving:false,memoryStyle:'standard'});
 assert.equal(interceptor.mode,'rush');
 assert.ok(interceptor.approachSpeed>standard.approachSpeed);
 assert.equal(observer.mode,'hesitate');
 assert.ok(observer.approachSpeed<ordinary.approachSpeed);
 assert.ok(observer.headIntensity>ordinary.headIntensity);
});

test('pursuer decision safely clamps invalid and extreme player habit values',()=>{
 const safe=getPursuerDecision({distance:NaN,sprintCount:Infinity,stopCount:-8,elapsedMs:NaN});
 assert.equal(safe.mode,'pursue');
 assert.equal(safe.approachSpeed,7.4);
});


test('pursuer remembers player habits and changes the next encounter profile',()=>{
 const standard=getPursuerMemoryResponse();
 const sprinter=getPursuerMemoryResponse({sprintCount:4});
 const noisy=getPursuerMemoryResponse({noiseCount:3});
 const hider=getPursuerMemoryResponse({hideSuccessCount:1});
 const watcher=getPursuerMemoryResponse({stopCount:4});
 assert.equal(standard.style,'standard');
 assert.equal(sprinter.style,'interceptor');
 assert.ok(sprinter.spawnZ>standard.spawnZ);
 assert.ok(sprinter.speedMultiplier>standard.speedMultiplier);
 assert.equal(noisy.style,'sound-hunter');
 assert.ok(noisy.noiseMultiplier>1);
 assert.equal(hider.style,'patient');
 assert.ok(hider.hideDurationMs>standard.hideDurationMs);
 assert.ok(hider.spawnZ<standard.spawnZ);
 assert.equal(watcher.style,'observer');
});

test('pursuer memory response clamps malformed saved values',()=>{
 const safe=getPursuerMemoryResponse({sprintCount:Infinity,noiseCount:-5,hideSuccessCount:NaN});
 assert.equal(safe.style,'standard');
 assert.equal(safe.spawnZ,-14.25);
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
 assert.match(stateSource,/Number\(v\.roomReturnCount\) <= 8/);
 assert.match(mainSource,/state\.roomReturnCount = Math\.min\(8, \(state\.roomReturnCount \?\? 0\) \+ 1\)/);
 assert.match(mainSource,/state\.roomReturnCount = 0/);
  const roomStateSource=await readFile(new URL('../src/room-state.ts',import.meta.url),'utf8');
  assert.match(mainSource,/applyRoomState\(scene, state\)/);
  assert.match(roomStateSource,/applyRoomReturnChanges\(scene, state\.roomReturnCount \?\? 0, state\.dailyChoices\)/);
 assert.match(roomSource,/export function applyRoomReturnChanges/);
 assert.match(roomSource,/paper\.position\.z = 0\.72 - leaning \* 0\.1 \+ count \* 0\.015/);
 assert.match(roomSource,/adapter\.position\.x = -2\.98 \+ count \* 0\.012/);
 assert.match(roomSource,/ceilingLight\.position\.x = -2\.5 \+ count \* 0\.018/);
 assert.match(roomSource,/ceilingLight\.intensity = 4\.0 - count \* 0\.045/);
 assert.match(roomSource,/hallwayLight\.intensity = 3\.2 - count \* 0\.025/);
 assert.match(roomSource,/chair\.rotation\.y = count \* 0\.012/);
 assert.match(roomSource,/desk-chair-memory-group/);
 assert.match(roomSource,/desk-chair-side-brace-b/);
});
