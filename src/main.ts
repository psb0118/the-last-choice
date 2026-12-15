import * as THREE from 'three';
import './style.css';
import { loadState, saveState, getCompletedRuns, recordCompletedRun, createInitialState, getEndingHistory, recordEndingHistory, type StoryState } from './state';
import { createModalController, mountGameUI, type ActiveModal } from './ui';
import { createRoom, applyDailyRoomChanges, applyChoiceRoomChanges, applyRoomReturnChanges, getDrawerTraceRestZ, type RoomInteractable } from './room';
import { createGameAudio, getDistantFootstepDelay, getDistantFootstepPan } from './audio';
import { loadGameSettings, saveGameSettings, sanitizeGameSettings, type GameSettings } from './settings.ts';
import { drainFlashlightBattery, rechargeFlashlightBattery, shouldPursuerReactToNoise } from './flashlight.ts';
import { createCollisionSystem } from './collision';
import { createPlayerMotor } from './player';
import { getGazeBlinkPosition } from './chase';
import { findInteractableAncestor } from './targeting';
import { getMissionProgress, getDailyMission, canSleep, canOpenFinalDoor, recordDailyInspection, getDayAtmosphere, getAtmosphereFogTarget, getDailyRoomEvent, getCorridorReaction, getPursuerDecision, getPursuerMemoryResponse, getPursuerNoiseChance, shouldPlayPursuerCounterCue, getUnobservedPropDriftProgress } from './campaign';
import { getAmbientOmenDelay, getAmbientOmenIndex, getClockTickDelay } from './horror.ts';
import { composeNpcDialogueBody } from './dialogue.ts';
import { getNpcMemory, getNpcMaintenanceMemory, getNpcMaintenanceConfrontation, getMaintenanceDeduction, getNpcBehavior, getNpcProximityBehavior, getNpcRememberedTrackingPose, getNpcActionReaction, getNpcActionMemory, getNpcDialogueBranch, getNpcConversationMemory, getNpcConsistencyMemory, getNpcClaimMemory, getNpcOrderMemory, getNpcHabitMemory, getNpcEmotionalPose, getNpcResponseTiming, getNpcReplyMemory, getNpcRepetitionMemory, getNpcPreviousRunMemory, getNpcHabitChangeLine, shouldMaintainNpcGaze, evaluateEnding, getEndingPresentation, getFinalSceneProfile } from './story';

const app = document.querySelector<HTMLDivElement>('#app')!;
const debugMarkup = import.meta.env.DEV ? '<div id="debug" aria-live="off">입력 확인 대기 중</div>' : '';
mountGameUI(app, debugMarkup);

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const ui = {
  settings: $('#settings'), settingsBack: $('#settings-back'), settingsQuality: $('#settings-quality') as HTMLSelectElement,
  settingsSensitivity: $('#settings-sensitivity') as HTMLInputElement, settingsSensitivityValue: $('#settings-sensitivity-value'),
  settingsFov: $('#settings-fov') as HTMLInputElement, settingsFovValue: $('#settings-fov-value'), settingsOpen: $('#settings-open'),
  intro: $('#intro'), start: $('#start'), prompt: $('#prompt'), crosshair: $('#crosshair'), message: $('#message'), choiceHesitation: $('#choice-hesitation'),
  dialogue: $('#dialogue'), dialogueSpeaker: $('#dialogue-speaker'), dialogueCopy: $('#dialogue-copy'), dialogueNext: $('#dialogue-next'),
  notebook: $('#notebook'), notebookProgress: $('#notebook-progress'), notebookList: $('#notebook-list'), notebookToggle: $('#notebook-toggle'), notebookClose: $('#notebook-close'),
  debug: $('#debug'), inspect: $('#inspect'), inspectTitle: $('#inspect-title'), inspectCopy: $('#inspect-copy'),
  closeInspect: $('#close-inspect'), choice: $('#choice'), chooseHelp: $('#choose-help'),
  chooseLeave: $('#choose-leave'), puzzle: $('#puzzle'), puzzleCode: $('#puzzle-code') as HTMLInputElement, puzzleFeedback: $('#puzzle-feedback'), puzzleSubmit: $('#puzzle-submit'), puzzleClose: $('#puzzle-close'), sleep: $('#sleep'), sleepTitle: $('#sleep-title'), sleepCopy: $('#sleep-copy'), sleepAction: $('#sleep-action') as HTMLButtonElement, pause: $('#pause'), resume: $('#resume'),
  dayChoices: $('#day-choice-options'), dayHud: $('#day-hud'), missionHud: $('#mission-hud'), flashlightHud: $('#flashlight-hud'), batteryFill: $('#battery-fill'), pauseWhisper: $('#pause-whisper'), glitch: $('#glitch'), story: $('#story'), storyEyebrow: $('#story-eyebrow'), storyTitle: $('#story-title'), storyCopy: $('#story-copy'), storyOptions: $('#story-options'), storyNext: $('#story-next'),
};
const modal = createModalController({ intro: ui.intro, inspect: ui.inspect, puzzle: ui.puzzle, sleep: ui.sleep, dialogue: ui.dialogue, notebook: ui.notebook, choice: ui.choice, pause: ui.pause, settings: ui.settings, story: ui.story });
modal.setModal('intro');

let state: StoryState = loadState();
const introCopy = $('#intro .intro-copy');
if (getCompletedRuns() >= 1) introCopy.textContent = '다시 돌아왔군요. 이번엔 다른 선택을 할 건가요?';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b10);
scene.fog = new THREE.FogExp2(0x090b10, getDayAtmosphere(state.day).fogDensity);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 80);
camera.position.set(0, 1.65, 3.35);
camera.rotation.order = 'YXZ';
// A soft, shadow-free inspection light follows the camera so nearby objects remain readable.
const playerLight = new THREE.SpotLight(0xffdfb5, 14, 9, 0.52, 0.78, 1.0);
playerLight.position.set(0, 0, 0);
playerLight.target.position.set(0, 0, -1);
camera.add(playerLight, playerLight.target);
scene.add(camera);
let gameSettings: GameSettings = loadGameSettings();
let mouseSensitivity = gameSettings.mouseSensitivity;
const PITCH_LIMIT = Math.PI / 2 - 0.08;
// Low-spec laptop profile: reduce GPU load and memory bandwidth.
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, gameSettings.quality === 'performance' ? 0.7 : 0.9));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = gameSettings.quality === 'balanced';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
$('#game').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9aa9c0, 0x332a22, 0.22));
const moon = new THREE.DirectionalLight(0x899bbd, 0.12);
moon.castShadow = gameSettings.quality === 'balanced';
moon.position.set(-4, 7, 3);
moon.shadow.mapSize.set(512, 512);
moon.shadow.camera.left = -18; moon.shadow.camera.right = 18;
moon.shadow.camera.top = 18; moon.shadow.camera.bottom = -18;
moon.shadow.camera.near = 0.5; moon.shadow.camera.far = 38;
moon.shadow.bias = -0.00025; moon.shadow.normalBias = 0.025;
scene.add(moon);
const lamp = new THREE.PointLight(0xffc184, 3.6, 7, 1.7);
lamp.position.set(-2.5, 2.45, -1.1); scene.add(lamp);
// Minimal fill preserves object silhouettes without flattening the flashlight contrast.
const roomFillLight = new THREE.PointLight(0xc3c9d2, 0.08, 4.5, 2);
roomFillLight.position.set(2.55, 2.15, 0.65);
scene.add(roomFillLight);

const colliders: THREE.Box3[] = [];
const interactables: RoomInteractable[] = [];
const room = createRoom(scene, colliders, interactables);
// Interactable geometry is static after room creation; cache it instead of rebuilding arrays every frame.
const targetRaycastObjects = interactables.flatMap(item => [item.mesh, ...(item.hitObjects ?? [])]);
const centerScreen = new THREE.Vector2(0, 0);
applyDailyRoomChanges(scene, state.day, state.inspectionCounts);
applyChoiceRoomChanges(scene, state.day, state.dailyChoices);
applyRoomReturnChanges(scene, state.roomReturnCount ?? 0, state.dailyChoices);
const { door, doorPivot, doorCollider, outsideFigure, figureBody, figureArms, figureHead, mirrorSilhouette, ceilingLamp, hallwayLight, archivePresence, corridorShadow, corridorShadowHead, corridorShadowArms, corridorShadowLegs, corridorFalseDoor } = room;
// Decorative props drift only while outside the player's view.
type DriftingProp = { object: THREE.Object3D; baseZ: number; maxZ: number; maxRotationZ: number; awaySince: number; progress: number };
const paperScrap = scene.getObjectByName('paper-scrap-a')!;
const bedsideCable = scene.getObjectByName('bedside-cable-loop')!;
const driftingProps: DriftingProp[] = [
  { object: paperScrap, baseZ: paperScrap.position.z, maxZ: -0.12, maxRotationZ: 0.16, awaySince: -1, progress: 0 },
  { object: bedsideCable, baseZ: bedsideCable.position.z, maxZ: 0.085, maxRotationZ: -0.2, awaySince: -1, progress: 0 },
];
const propWorldPosition = new THREE.Vector3();
const propToCamera = new THREE.Vector3();
const propViewDirection = new THREE.Vector3();
let nextPropObservationCheckAt = 0;
// A corridor visit arms a one-time room-return change for the current day.
let hasLeftBedroom = false;
let roomReturnTrackingDay = state.day;
// Keep real-time shadows selective for Iris Xe-class GPUs: dynamic figures and the exit door cast;
// room geometry receives them. A single 512px directional shadow map limits the cost.
scene.traverse(object => { if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).receiveShadow = true; });
for (const caster of [outsideFigure, corridorShadow, mirrorSilhouette, doorPivot]) {
  caster.traverse(object => { if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).castShadow = true; });
}
let mirrorRevealAt = Number.POSITIVE_INFINITY;
let archiveEventDay = 0;
let archivePresenceUntil = 0;
let corridorReactionDay = 0;
let corridorReactionUntil = 0;
let chaseActive = false;
let chaseEncounterDay = 0;
let chaseStartedAt = 0;
let corridorHeadTarget = 0;
let chaseHeadSnapUntil = 0;
let chaseHeadSnapDirection = 1;
let chaseLookedAwayAt = 0;
let chaseBlinkUsed = false;
let chaseHideStartedAt = 0;
let flashlightEnabled = true;
let flashlightBattery = 100;
let lastRechargePulseAt = 0;
let chaseNoiseBoostUntil = 0;
let corridorLoopUsedDay = 0;
let metaTitleUntil = 0;
const chaseLookDirection = new THREE.Vector3();
let falseDoorDay = 0;
let falseDoorUntil = 0;
let firstInspectionOmenPending = false;
let firstInspectionOmenTriggered = false;
let mirrorEventTriggered = false;
let mirrorRevealPending = false;
let mirrorEndTonePlayed = false;
const mirrorXHistory: { time: number; x: number }[] = [];
const outsideFigureStartX = outsideFigure.position.x;
const outsideFigureStartZ = outsideFigure.position.z;
let npcMoodActive = false;
let npcTargetX = outsideFigureStartX;
let npcTargetZ = outsideFigureStartZ;
let npcTargetBodyTilt = 0;
let npcTargetArmTilt = 0;
let npcTargetHeadYaw = 0.08;
let npcTargetHeadTilt = 0;
let npcSustainedGazeMs = 0;
let npcLastSeenAt = Number.NEGATIVE_INFINITY;
let npcAvoidGazeUntil = 0;
let npcAvoidGazeOffset = 0.52;
let npcProximityActive = false;
let npcLastKnownWorldYaw = 0;
let npcLastKnownAt = Number.NEGATIVE_INFINITY;
let npcStopReactionUntil = 0;
let npcInspectReactionUntil = 0;
let npcLastInspectAt = Number.NEGATIVE_INFINITY;
let npcRecentInspectCount = 0;
let npcIsSprinting = false;
let npcWasSprinting = false;
let npcSprintCount = state.pursuerMemory?.sprintCount ?? 0;
let npcStopCount = state.pursuerMemory?.stopCount ?? 0;
let npcInspectionCount = Object.values(state.inspectionCounts ?? {}).reduce((sum,count)=>sum+count,0);
let npcRepeatedInspectionCount = Object.values(state.inspectionCounts ?? {}).reduce((sum,count)=>sum+Math.max(0,count-1),0);
const npcInspectionHistory = new Map<string, number>(Object.entries(state.inspectionCounts ?? {}));
let activePursuerSpeedMultiplier = 1;
let activePursuerNoiseMultiplier = 1;
let activePursuerMemoryStyle: 'standard'|'interceptor'|'sound-hunter'|'patient'|'observer' = 'standard';
let activePursuerHideDurationMs = 1250;
let chaseHideRecorded = false;
let chaseCounterCuePlayed = false;
let rechargeSessionActive = false;
let choiceDarkness = false;
let choiceDarknessTimer = 0;

const keys = new Set<string>();
let locked = false, gameActive = false, paused = false, inspecting = false, choosing = false;
let mouseDebug = '마우스: 대기';
let ignoreNextMouseDelta = true;
let lastTime = 0, lastRender = 0, messageTimer = 0, cinematicUntil = 0;
let nextOmenAt = 0, omenLightUntil = 0;
let hallwayBlackout = false;
let hallwayBlackoutPending = false;
let hallwayFlickerStartedAt = Number.NEGATIVE_INFINITY;
let choiceHesitationTimer = 0;
let dialogueTimer = 0;
let notebookOpen = false;
let footstepAccumulator = 0;
let wasMoving = false;
let nextDistantFootstepAt = 0;
let lastDistantFootstepSide: -1 | 0 | 1 = 0;
let lastDistantFootstepSourceX = 0;
let lastDistantFootstepSourceZ = 0;
let hasDistantFootstepSource = false;
let footstepEchoTimer = 0;
let panelAudioSnapshot: { enabled: boolean; ambientEnabled: boolean } | null = null;
let nextClockTickAt = 0;
let lightStressUntil = 0;
// Smoothly crossfade between gameplay lighting and readable-panel lighting.
let panelLightingBlend = 0;
const audio = createGameAudio();
audio.setRoomReturnLevel(state.roomReturnCount ?? 0);
const initialClueCount = state.inspected.filter(id => ['photo','clock','note','mirror','boarded-window'].includes(id)).length;
let environmentStage = initialClueCount >= 4 ? 2 : initialClueCount >= 2 ? 1 : 0;
let dialogueLineIndex = 0;
let dialogueTyping = false;
let npcResponsePending = false;
let npcResponseTimer = 0;
const dialogueLines = [
  '……이제야 알아차렸구나.',
  '여기서 나가려는 거지? 하지만 그 문을 연 게 정말 네 선택이었을까?',
  '방 안에서 발견한 물건들을 떠올려 봐. 그것들은 우연히 그 자리에 놓인 게 아니야.',
  '마지막으로 하나만 물을게. 지금 누구의 말을 믿기로 했어?'
];
const TARGET_FRAME_MS = 1000 / 60;
const velocity = new THREE.Vector3();
// Reused vectors keep the visitor's gaze check allocation-free in the render loop.
const npcHeadWorld = new THREE.Vector3();
const npcToPlayer = new THREE.Vector3();
const cameraToNpc = new THREE.Vector3();
const npcGazeDirection = new THREE.Vector3();
const npcAwayDirection = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
raycaster.near = 0.05;
raycaster.far = 3.2;
let currentTarget: typeof interactables[number] | null = null;
let drawerOpen = false;
let drawerAnimating = false;
const collision = createCollisionSystem(colliders, { minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55 }, .28);
const playerMotor = createPlayerMotor(camera, collision.canOccupy);
function applyRoomVisualState() {
  applyDailyRoomChanges(scene, state.day, state.inspectionCounts);
  applyChoiceRoomChanges(scene, state.day, state.dailyChoices);
  applyRoomReturnChanges(scene, state.roomReturnCount ?? 0, state.dailyChoices);
  audio.setRoomReturnLevel(state.roomReturnCount ?? 0);
  const drawer = scene.getObjectByName('desk-drawer');
  if (drawer && drawerOpen && !drawerAnimating) drawer.position.z = 0.66;
}

function save() { saveState(state); }
function recordPursuerHabit(key: 'sprintCount'|'stopCount'|'noiseCount'|'hideSuccessCount') {
  state.pursuerMemory ??= { sprintCount:0, stopCount:0, noiseCount:0, hideSuccessCount:0 };
  state.pursuerMemory[key] = Math.min(100, state.pursuerMemory[key] + 1);
  save();
}
function updateCampaignHud() {
  const progress=getMissionProgress(state.day,state.dayInspected);
  const normalTitle = `THE LAST CHOICE · DAY ${String(state.day).padStart(2, '0')}`;
  if (performance.now() >= metaTitleUntil && document.title !== normalTitle) document.title = normalTitle;
  ui.dayHud.textContent='DAY '+String(state.day).padStart(2,'0')+' / 10';
  ui.missionHud.textContent='오늘의 임무 '+progress.complete+'/'+progress.required+' · 핵심 흔적 '+['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'].filter(id=>state.inspected.includes(id)).length+'/8';
}
function applyGameSettings() {
  mouseSensitivity = gameSettings.mouseSensitivity;
  camera.fov = gameSettings.fov;
  camera.updateProjectionMatrix();
  const performanceMode = gameSettings.quality === 'performance';
  renderer.setPixelRatio(Math.min(devicePixelRatio, performanceMode ? 0.7 : 0.9));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = !performanceMode;
  moon.castShadow = !performanceMode;
}
function syncSettingsUI() {
  ui.settingsQuality.value = gameSettings.quality;
  ui.settingsSensitivity.value = String(gameSettings.mouseSensitivity);
  ui.settingsSensitivityValue.textContent = `${gameSettings.mouseSensitivity.toFixed(4)} · ${Math.round(gameSettings.mouseSensitivity / 0.0022 * 100)}%`;
  ui.settingsFov.value = String(gameSettings.fov);
  ui.settingsFovValue.textContent = `${gameSettings.fov}°`;
}
function commitGameSettings(next: Partial<GameSettings>) {
  gameSettings = sanitizeGameSettings({ ...gameSettings, ...next });
  saveGameSettings(gameSettings);
  syncSettingsUI();
  applyGameSettings();
}
function showMessage(text: string) {
  ui.message.textContent = text; ui.message.classList.add('visible');
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => ui.message.classList.remove('visible'), 3200);
}
function modalName(panel: HTMLElement): Exclude<ActiveModal, 'none'> {
  const entry = Object.entries({ intro: ui.intro, inspect: ui.inspect, puzzle: ui.puzzle, sleep: ui.sleep, dialogue: ui.dialogue, notebook: ui.notebook, choice: ui.choice, pause: ui.pause, settings: ui.settings, story: ui.story }).find(([, element]) => element === panel);
  if (!entry) throw new Error('Unknown modal panel');
  return entry[0] as Exclude<ActiveModal, 'none'>;
}
function syncPanelAudio() {
  const active = modal.getActive();
  const muteAll = active === 'dialogue' || active === 'choice' || active === 'story';
  const muteAmbient = muteAll || (active === 'inspect' && currentTarget?.id === 'mirror');
  if (muteAll || muteAmbient) {
    if (!panelAudioSnapshot) panelAudioSnapshot = { enabled: audio.getEnabled(), ambientEnabled: audio.getAmbientEnabled() };
    if (muteAll) audio.setEnabled(false);
    audio.setAmbientEnabled(false);
    return;
  }
  if (panelAudioSnapshot) {
    audio.setEnabled(panelAudioSnapshot.enabled);
    audio.setAmbientEnabled(panelAudioSnapshot.ambientEnabled);
    panelAudioSnapshot = null;
  }
}
function openPanel(panel: HTMLElement) {
  const target = modalName(panel);
  // Reading panels take priority over ambient horror effects.
  lightStressUntil = 0;
  keys.clear();
  modal.setModal(target);
  inspecting = target === 'inspect';
  paused = target === 'pause' || target === 'settings';
  notebookOpen = target === 'notebook';
  if (target === 'pause') {
    ui.pauseWhisper.textContent = state.day >= 7
      ? '다시 돌아왔네. 이번에는 네가 멈춘 곳까지 기억하고 있어.'
      : getCompletedRuns() > 0 ? '지난번에도 여기서 멈췄지.' : '잠깐 멈춰도, 복도는 그대로 있다.';
  }
  if (target === 'dialogue' || target === 'choice') choosing = true;
  if (target === 'story') choosing = false;
  syncPanelAudio();
}
function closePanel(panel: HTMLElement) {
  const target = modalName(panel);
  const wasActive = modal.getActive() === target;
  modal.close(target);
  if (!wasActive) return;
  syncPanelAudio();
  keys.clear();
  if (target === 'inspect') inspecting = false;
  if (target === 'pause') paused = false;
  if (target === 'notebook') notebookOpen = false;
  if (target === 'choice') choosing = false;
  if (target === 'inspect' && mirrorRevealPending) {
    mirrorRevealPending = false;
    mirrorEventTriggered = true;
    mirrorEndTonePlayed = false;
    mirrorXHistory.length = 0;
    mirrorRevealAt = performance.now() + 2500;
    mirrorSilhouette.visible = true;
  }
  if (target === 'inspect' && firstInspectionOmenPending && !firstInspectionOmenTriggered) {
    firstInspectionOmenPending = false;
    firstInspectionOmenTriggered = true;
    corridorShadow.position.set(-0.35, 0, -8.8);
    corridorShadow.rotation.y = 0.18;
    corridorShadowHead.rotation.y = -0.25;
    corridorShadow.visible = true;
    corridorReactionUntil = performance.now() + 1450;
    audio.playDoorCreak(-0.6);
    audio.playTone(66, 0.42, -0.68, 'sine');
  }
}
function renderNotebook() {
  const labels: Record<string, string> = { photo: '낡은 사진', clock: '멈춰 있는 시계', note: '접힌 쪽지', mirror: '흐릿한 거울', 'boarded-window': '못 박힌 창문', 'drawer-paper': '서랍 속 메모', 'archive-recorder':'오래된 녹음기', 'archive-files':'분류되지 않은 기록철' };
  const details: Record<string, string> = { photo: '사진 뒷면의 첫 번째 숫자: 3', clock: '시계가 멈춘 시각: 3시 17분', note: '사진의 숫자를 앞에 쓰고 시계의 분을 뒤에 붙인다.', mirror: '거울 속 모습이 아주 조금 늦게 움직이는 것 같다.', 'boarded-window': '창문은 낡은 판자로 막혀 있다.', 'drawer-paper': '문이 열렸다고 해서, 밖이 출구라는 뜻은 아니다.', 'archive-recorder':'첫날부터 누군가 선택을 기록했다.', 'archive-files':'관찰자와 관찰 대상은 같은 사람.' };
  const found = state.inspected.filter(id => labels[id]);
  ui.notebookProgress.textContent = `발견한 흔적: ${found.length}/8 · DAY ${state.day}/10`;
  ui.notebookList.innerHTML = '';
  if (!found.length) { const li=document.createElement('li'); li.textContent='아직 기록된 단서가 없다.'; ui.notebookList.append(li); }
  for (const id of found) { const li=document.createElement('li'); const strong=document.createElement('strong'); strong.textContent=labels[id]; const p=document.createElement('p'); p.textContent=details[id]; li.append(strong,p); ui.notebookList.append(li); }
  const maintenanceDeduction = getMaintenanceDeduction(state.inspected, state.storyDialogueHistory ?? []);
  if (maintenanceDeduction) {
    const item = document.createElement('li');
    item.className = 'notebook-intrusion';
    const mark = document.createElement('span'); mark.textContent = maintenanceDeduction.confronted ? '추론 완료 · 추가 기록' : '추가 추론 · 확인 필요';
    const title = document.createElement('strong'); title.textContent = maintenanceDeduction.title;
    const note = document.createElement('p'); note.textContent = maintenanceDeduction.line;
    item.append(mark, title, note); ui.notebookList.append(item);
  }
  // These entries are deliberately not saved: they appear in the notebook UI
  // without ever being added to the player's actual collected evidence.
  if (state.day >= 2 && found.length >= 1) {
    const intrusion=document.createElement('li'); intrusion.className='notebook-intrusion';
    const mark=document.createElement('span'); mark.textContent='손글씨 · 기록되지 않은 문장';
    const note=document.createElement('p'); note.textContent=getDayAtmosphere(state.day).notebookLine;
    intrusion.append(mark,note); ui.notebookList.append(intrusion);
  }
  if (state.day >= 5 || state.inspected.includes('archive-recorder')) {
    const intrusion=document.createElement('li'); intrusion.className='notebook-intrusion';
    const mark=document.createElement('span'); mark.textContent='다른 필체';
    const note=document.createElement('p'); note.textContent='저 사람은 거짓말을 하고 있어.';
    intrusion.append(mark,note); ui.notebookList.append(intrusion);
  }
  if (environmentStage === 2 || getCompletedRuns() >= 1) {
    const intrusion=document.createElement('li'); intrusion.className='notebook-intrusion';
    const mark=document.createElement('span'); mark.textContent='기록되지 않은 항목';
    const title=document.createElement('strong'); title.textContent='방 안의 시선';
    const note=document.createElement('p'); note.textContent='네가 수첩을 펼칠 때마다 문밖의 사람이 안쪽을 들여다보고 있다.';
    intrusion.append(mark,title,note); ui.notebookList.append(intrusion);
  }
}
function toggleNotebook() {
  if (!gameActive || paused || inspecting || choosing || !['none', 'notebook'].includes(modal.getActive())) return;
  notebookOpen = modal.getActive() !== 'notebook';
  if (notebookOpen) { renderNotebook(); openPanel(ui.notebook); audio.playWhisperCue(Math.random() < .5 ? -0.88 : 0.88); document.exitPointerLock(); }
  else { closePanel(ui.notebook); if (gameActive) renderer.domElement.requestPointerLock(); }
}
function animateDrawer() {
  const drawer = scene.getObjectByName('desk-drawer');
  if (!drawer || drawerAnimating) return;
  drawerAnimating = true;
  drawerOpen = !drawerOpen;
  const from = drawer.position.z;
  const to = drawerOpen ? 0.66 : getDrawerTraceRestZ(state.inspectionCounts ?? {});
  const paper = drawer.getObjectByName('drawer-paper');
  if (paper && drawerOpen) paper.visible = true;
  const started = performance.now();
  const duration = 520;
  const step = (now: number) => {
    const t = Math.min(1, (now - started) / duration);
    const eased = t * t * (3 - 2 * t);
    drawer.position.z = THREE.MathUtils.lerp(from, to, eased);
    if (t < 1) requestAnimationFrame(step);
    else {
      drawerAnimating = false;
      if (paper && !drawerOpen) paper.visible = false;
    }
  };
  requestAnimationFrame(step);
}
function inspect(target: typeof interactables[number]) {
  const inspectNow = performance.now();
  if (target.action !== 'choice' && target.action !== 'puzzle' && target.action !== 'sleep') {
    npcInspectionCount += 1;
    const previousInspections = npcInspectionHistory.get(target.id) ?? 0;
    if (previousInspections > 0) npcRepeatedInspectionCount += 1;
    npcInspectionHistory.set(target.id, previousInspections + 1);
  }
  npcRecentInspectCount = inspectNow - npcLastInspectAt < 12000 ? Math.min(5, npcRecentInspectCount + 1) : 1;
  npcLastInspectAt = inspectNow;
  npcInspectReactionUntil = inspectNow + 1800;
  if (target.action === 'choice') { openChoice(); return; }
  if (target.action === 'puzzle') { openPuzzle(); return; }
  if (target.action === 'sleep') { attemptSleep(); return; }
  inspecting = true; ui.inspectTitle.textContent = target.title;
  const coreClueIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const firstCoreClueThisRun = state.inspected.find(id => coreClueIds.includes(id));
  const isFirstCoreInspection = !firstCoreClueThisRun && coreClueIds.includes(target.id);
  const previousFirstCoreClue = getEndingHistory().slice(-1)[0]?.firstInspected;
  const dailyEvent = getDailyRoomEvent(state.day, target.id);
  ui.inspectCopy.textContent = dailyEvent ? `${target.copy}\n\n${dailyEvent}` : target.copy;
  if (isFirstCoreInspection && previousFirstCoreClue) {
    ui.inspectCopy.textContent += getNpcHabitChangeLine(previousFirstCoreClue, target.id);
  }
  openPanel(ui.inspect);
  state.inspectionCounts ??= {};
  state.inspectionCounts[target.id] = Math.min(100, (state.inspectionCounts[target.id] ?? 0) + 1);
  state.inspected = [...new Set([...state.inspected, target.id])];
  if (isFirstCoreInspection) firstInspectionOmenPending = true;
  state.dayInspected = recordDailyInspection(state.dayInspected,target.id);
  applyRoomVisualState();
  if (target.id === 'desk-drawer') animateDrawer();
  save();
  updateCampaignHud();
  if (target.id === 'mirror' || target.id === 'archive-recorder' || target.id === 'archive-files') lightStressUntil = performance.now() + 1900;
  if (target.id === 'mirror') { mirrorRevealPending = true; mirrorSilhouette.visible = false; }
  const foundCount = state.inspected.filter(id => ['photo','clock','note','mirror','boarded-window'].includes(id)).length;
  if (foundCount >= 2 && environmentStage < 1) environmentStage = 1;
  if (foundCount >= 4 && environmentStage < 2) environmentStage = 2;
  document.exitPointerLock();
}
function openPuzzle() {
  if(!canOpenFinalDoor(state.day,state.dayInspected,state.inspected)){
    const progress=getMissionProgress(state.day,state.dayInspected);
    showMessage(state.day<10 ? `아직 DAY 10이 아니다. 현재 DAY ${state.day}/10.` : `문밖에서 목소리가 들린다. “방 안을 제대로 살펴보지도 않고 대답하려는 건가요?” 임무 ${progress.complete}/${progress.required}, 핵심 흔적 ${['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'].filter(id=>state.inspected.includes(id)).length}/8.`);
    return;
  }
  const found = ['photo','clock','note'].filter(id => state.inspected.includes(id)).length;
  if (found < 3) {
    showMessage(`잠금장치에는 아직 단서가 부족하다. 방 안에서 더 조사해야 한다. (${found}/3)`);
    return;
  }
  ui.puzzleCode.value = '';
  ui.puzzleFeedback.textContent = '사진, 시계, 쪽지의 단서를 조합해 보자.';
  openPanel(ui.puzzle);
  audio.playWhisperCue(Math.random() < .5 ? -0.88 : 0.88);
  document.exitPointerLock();
  setTimeout(() => ui.puzzleCode.focus(), 0);
}
function showDayBriefing() {
  const mission = getDailyMission(state.day);
  const progress = getMissionProgress(state.day, state.dayInspected);
  ui.sleepTitle.textContent = `DAY ${String(state.day).padStart(2,'0')} — ${mission.title}`;
  ui.sleepCopy.textContent = `${mission.story}\n\n오늘의 임무: ${mission.required.map(id => ({photo:'낡은 사진',clock:'멈춘 시계',note:'접힌 쪽지',mirror:'흐릿한 거울','boarded-window':'못 박힌 창문','desk-drawer':'책상 서랍','drawer-paper':'서랍 속 메모','archive-recorder':'오래된 녹음기','archive-files':'기록철'}[id] ?? id)).join(', ')} 조사하기.\n진행: ${progress.complete}/${progress.required}`;
  if (state.day === 1 && getCompletedRuns() > 0) {
    const returnMemory = getNpcPreviousRunMemory(getEndingHistory(), getCompletedRuns(), 0, [], 0, 0);
    if (returnMemory.line) ui.sleepCopy.textContent += `\n\n문밖의 사람 · 이전 회차의 기억\n${returnMemory.line}`;
  }
  const briefingText = ui.sleepCopy.textContent;
  ui.dayChoices.innerHTML = '';
  const prior = state.dailyChoices.find(item => item.startsWith(`${state.day}:`));
  const selectedValue = prior?.split(':')[1] as 'trust'|'doubt'|undefined;
  const addChoice = (label:string, value:'trust'|'doubt') => {
    const button=document.createElement('button');
    const isSelected = selectedValue === value;
    button.textContent = isSelected ? `${label} ✓` : label;
    button.classList.toggle('secondary', value==='doubt');
    button.classList.toggle('selected', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
    button.addEventListener('click',()=>{
      const currentIndex = state.dailyChoices.findIndex(item=>item.startsWith(`${state.day}:`));
      const currentValue = currentIndex >= 0 ? state.dailyChoices[currentIndex].split(':')[1] : null;
      if(currentValue === value) return;
      if(currentValue === 'trust') state.trust = Math.max(0, state.trust - 1);
      if(currentValue === 'doubt') state.doubt = Math.max(0, state.doubt - 1);
      if(value === 'trust') state.trust += 1; else state.doubt += 1;
      const entry = `${state.day}:${value}`;
      if(currentIndex >= 0) state.dailyChoices[currentIndex] = entry;
      else state.dailyChoices.push(entry);
      save();
      applyRoomVisualState();
      for(const item of Array.from(ui.dayChoices.querySelectorAll('button'))) {
        const choiceButton = item as HTMLButtonElement;
        const selected = choiceButton === button;
        const baseLabel = choiceButton.textContent!.replace(/ ✓$/, '');
        choiceButton.textContent = selected ? `${baseLabel} ✓` : baseLabel;
        choiceButton.classList.toggle('selected', selected);
        choiceButton.setAttribute('aria-pressed', String(selected));
      }
      ui.sleepAction.disabled=false;
      ui.sleepCopy.textContent = `${briefingText}\n\n현재 선택: ${label}. 게임을 시작하기 전까지 다른 선택지를 눌러 변경할 수 있다.`;
    });
    ui.dayChoices.append(button);
  };
  addChoice(mission.choiceA,'trust');
  addChoice(mission.choiceB,'doubt');
  ui.sleepAction.textContent='오늘을 시작한다';
  ui.sleepAction.disabled=!prior;
  ui.sleepAction.onclick=()=>{
    if(!state.dailyChoices.some(item=>item.startsWith(`${state.day}:`))) return;
    state.morningBriefed=true; save();
    closePanel(ui.sleep);
    renderer.domElement.requestPointerLock();
    showMessage(`DAY ${state.day}. 오늘의 흔적을 확인하자.`);
  };
  openPanel(ui.sleep);
  document.exitPointerLock();
}
function attemptSleep() {
  document.exitPointerLock();
  openPanel(ui.sleep);
  ui.dayChoices.innerHTML='';
  if(state.day===10){
    ui.sleepTitle.textContent='마지막 날은 잠들 수 없다';
    ui.sleepCopy.textContent='열 번째 아침은 반복되지 않는다. 오늘의 임무와 여덟 가지 핵심 흔적을 모두 확인한 뒤 복도 끝의 문으로 가야 한다.';
    ui.sleepAction.textContent='문으로 향한다';
    ui.sleepAction.disabled=false;
    ui.sleepAction.onclick=()=>{closePanel(ui.sleep);showMessage('마지막 기록을 완성하고 복도 끝의 문으로 가자.');renderer.domElement.requestPointerLock();};
    return;
  }
  const mission=getDailyMission(state.day);
  const progress=getMissionProgress(state.day,state.dayInspected);
  if(!canSleep(state.day,state.dayInspected)){
    const labels:Record<string,string>={photo:'낡은 사진',clock:'멈춘 시계',note:'접힌 쪽지',mirror:'흐릿한 거울','boarded-window':'못 박힌 창문','desk-drawer':'책상 서랍','drawer-paper':'서랍 속 메모','archive-recorder':'오래된 녹음기','archive-files':'기록철'};
    ui.sleepTitle.textContent='오늘의 임무가 끝나지 않았다';
    ui.sleepCopy.textContent=`아직 확인하지 않은 흔적: ${progress.missing.map(id=>labels[id]??id).join(', ')}.\n진행도 ${progress.complete}/${progress.required}. 임무를 마치기 전에는 다음 날로 넘어갈 수 없다.`;
    ui.sleepAction.textContent='계속 조사하기';
    ui.sleepAction.disabled=false;
    ui.sleepAction.onclick=()=>{closePanel(ui.sleep);renderer.domElement.requestPointerLock();};
    return;
  }
  ui.sleepTitle.textContent=`DAY ${state.day} 완료`;
  ui.sleepCopy.textContent=getDayAtmosphere(state.day).sleepLine + '\n\n하루의 선택은 사라지지 않는다.';
  ui.sleepAction.textContent='잠들기';
  ui.sleepAction.disabled=false;
  ui.sleepAction.onclick=()=>{
    state.day=Math.min(10,state.day+1);
    state.roomReturnCount = 0;
    hasLeftBedroom = false;
    roomReturnTrackingDay = state.day;
    flashlightBattery = 100;
    flashlightEnabled = true;
    lastRechargePulseAt = 0;
    applyRoomVisualState();
    state.dayInspected=[];
    state.morningBriefed=false;
    save();
    showDayBriefing();
  };
}
function beginDialogue() {
  dialogueLineIndex = 0;
  dialogueTyping = false;
  ui.dialogueCopy.textContent = '';
  ui.dialogueNext.textContent = '다음';
  openPanel(ui.dialogue);
  typeDialogueLine();
}
function typeDialogueLine() {
  window.clearInterval(dialogueTimer);
  const line = dialogueLines[dialogueLineIndex];
  let charIndex = 0;
  dialogueTyping = true;
  ui.dialogueNext.textContent = '건너뛰기';
  ui.dialogueCopy.textContent = '';
  dialogueTimer = window.setInterval(() => {
    charIndex += 1;
    ui.dialogueCopy.textContent = line.slice(0, charIndex);
    if (charIndex >= line.length) {
      window.clearInterval(dialogueTimer);
      dialogueTyping = false;
      ui.dialogueNext.textContent = dialogueLineIndex === dialogueLines.length - 1 ? '선택하기' : '다음';
    }
  }, 42);
}
function advanceDialogue() {
  if (dialogueTyping) {
    window.clearInterval(dialogueTimer);
    dialogueTyping = false;
    ui.dialogueCopy.textContent = dialogueLines[dialogueLineIndex];
    ui.dialogueNext.textContent = dialogueLineIndex === dialogueLines.length - 1 ? '선택하기' : '다음';
    return;
  }
  if (dialogueLineIndex < dialogueLines.length - 1) {
    dialogueLineIndex += 1;
    typeDialogueLine();
  } else {
    closePanel(ui.dialogue);
    openPanel(ui.choice);
    startChoiceHesitation();
  }
}
function revealDoor() {
  choosing = true;
  document.exitPointerLock();
  showMessage('잠금장치가 풀렸다. 문 너머에서 희미한 기척이 느껴진다.');
  const start = performance.now();
  const from = doorPivot.rotation.y;
  const duration = 1900;
  const headStartX = .05;
  const headEndX = -.68;
  const animateDoor = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = t * t * (3 - 2 * t);
    doorPivot.rotation.y = from + (Math.PI / 2) * eased;
    if (t > .35) {
      outsideFigure.visible = true;
      const peek = THREE.MathUtils.clamp((t - .35) / .5, 0, 1);
      figureHead.position.x = THREE.MathUtils.lerp(headStartX, headEndX, peek);
      figureHead.rotation.z = THREE.MathUtils.lerp(0, -.22, peek);
    }
    if (t < 1) requestAnimationFrame(animateDoor);
    else {
      const index = colliders.indexOf(doorCollider);
      if (index >= 0) colliders.splice(index, 1);
      window.setTimeout(() => beginStory(), 650);
    }
  };
  requestAnimationFrame(animateDoor);
}
function submitPuzzle() {
  if (ui.puzzleCode.value.trim() === '317') {
    closePanel(ui.puzzle);
    revealDoor();
  } else {
    ui.puzzleFeedback.textContent = '맞지 않는다. 단서들을 다시 살펴보자.';
    ui.puzzleCode.value = '';
    ui.puzzleCode.focus();
  }
}
function startChoiceHesitation() {
  window.clearTimeout(choiceHesitationTimer);
  window.clearTimeout(choiceDarknessTimer);
  ui.choiceHesitation.textContent = '';
  choiceDarkness = false;
  choiceHesitationTimer = window.setTimeout(() => {
    if (choosing) ui.choiceHesitation.textContent = '……대답하지 않아도, 문은 이미 열려 있어.';
  }, 8000);
  choiceDarknessTimer = window.setTimeout(() => {
    if (!choosing) return;
    choiceDarkness = true;
    hallwayLight.intensity = 0;
    outsideFigure.position.z = outsideFigureStartZ + 1;
  }, 15000);
}
function openChoice() {
  choosing = true; openPanel(ui.choice); startChoiceHesitation(); document.exitPointerLock();
  // A restrained camera cue: ease the view toward the door, then restore player control.
  const start = camera.quaternion.clone();
  const target = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, new THREE.Vector3(0, 1.4, -11.5), camera.up));
  const begin = performance.now();
  cinematicUntil = begin + 900;
  const animateCue = (now: number) => {
    const t = Math.min(1, (now - begin) / 650);
    camera.quaternion.slerpQuaternions(start, target, t * t * (3 - 2 * t));
    if (t < 1) requestAnimationFrame(animateCue);
  };
  requestAnimationFrame(animateCue);
}
let storyStep = state.storyStep;

function renderStory() {
  const step=state.storyStep;
  const maintenanceMemory = getNpcMaintenanceMemory(state.inspected);
  const memory=getNpcMemory(state);
  const actionMemory=getNpcActionMemory(npcSprintCount,npcStopCount,npcInspectionCount,npcRepeatedInspectionCount);
  // The visitor's silhouette quietly reflects the accumulated relationship.
  // The visitor's distance and posture respond to the relationship, with a smooth in-scene transition.
  npcMoodActive = true;
  npcTargetX = outsideFigureStartX + (memory.pose === 'open' ? -0.18 : memory.pose === 'guarded' ? 0.22 : 0);
  npcTargetZ = outsideFigureStartZ + (memory.pose === 'open' ? -0.38 : memory.pose === 'guarded' ? 0.28 : 0);
  npcTargetBodyTilt = memory.pose === 'open' ? -0.045 : memory.pose === 'guarded' ? 0.065 : 0;
  npcTargetArmTilt = memory.pose === 'open' ? 0.18 : memory.pose === 'guarded' ? -0.12 : 0;
  npcTargetHeadYaw = memory.pose === 'open' ? -0.16 : memory.pose === 'guarded' ? 0.42 : 0.08;
  npcTargetHeadTilt = memory.pose === 'guarded' ? -0.12 : 0;
  const emotionalPose = getNpcEmotionalPose(state.trust, state.doubt, state.dailyChoices, state.inspectionCounts ?? {}, state.inspected);
  npcTargetBodyTilt += emotionalPose.bodyLean;
  npcTargetArmTilt += emotionalPose.armAngle;
  npcTargetHeadTilt += emotionalPose.headTilt;
  npcTargetHeadYaw += emotionalPose.headYaw;
  npcTargetZ += emotionalPose.distance;
  ui.storyEyebrow.textContent=`FINAL CONVERSATION · DAY 10 · ${step+1}/3`;
  ui.storyOptions.innerHTML='';
  let speaker='문밖의 사람';
  let body='';
  let options:{label:string;kind:'trust'|'truth'|'doubt'|'truth-final'|'stay'|'claim-files'|'claim-first-photo'|'confront-maintenance'}[]=[];
  if(step===0){
    body='“열흘이나 걸렸네. 네가 매일 아침 내린 선택을 나는 전부 기억하고 있어.”\n\n“이제 묻고 싶겠지. 내가 누구냐고.”';
    options=[
      {label:'네가 누구인지, 왜 이곳에 있는지 말해.',kind:'truth'},
      {label:'내가 널 믿어도 될까?',kind:'trust'},
      {label:'너는 거울 속의 나야?',kind:'doubt'}
    ];
  } else if(step===1){
    body=state.trust>=2
      ? '“적어도 너는 내 말을 들으려 했어. 하지만 내가 말하지 않은 것도 있지.”'
      : state.doubt>=2
        ? '“끝까지 의심하는구나. 그 태도도 네가 여기까지 온 이유 중 하나야.”'
        : '“네 대답은 매번 달랐어. 그래도 네가 무엇을 찾았는지는 알고 있어.”';
    options=[
      {label:'사진과 기록을 보여 줘. 직접 확인하겠어.',kind:'truth'},
      {label:'여기서 있었던 일을 잊고 싶어.',kind:'doubt'},
      {label:'너도 이 반복에서 나가고 싶은 거야?',kind:'trust'},
      {label:'기록철은 이미 확인했어.',kind:'claim-files'},
      {label:'처음 확인한 건 사진이었어.',kind:'claim-first-photo'}
    ];
  } else {
    body=state.truth
      ? '“이제 기록의 빈칸이 무엇인지 알겠지. 마지막으로 문을 열지, 이곳에 남을지 네가 정해.”'
      : '“진실을 전부 알지 못해도 선택은 해야 해. 문은 한 번만 열릴 거야.”';
    options=[
      {label:'기록을 완성하고 문을 통과한다.',kind:'truth-final'},
      {label:'그 사람의 손을 잡고 함께 나간다.',kind:'trust'},
      {label:'문을 닫고 이곳에 남는다.',kind:'stay'}
    ];
    if (maintenanceMemory.discovered === 'both') {
      options.push({label:'작업 일지와 차단기 기록이 서로 모순돼.',kind:'confront-maintenance'});
    }
  }
  const dialogueBranch = getNpcDialogueBranch(state, step);
  const conversationMemory = getNpcConversationMemory(state.storyDialogueHistory ?? [], step);
  const replyMemory = getNpcReplyMemory(state.storyDialogueHistory ?? [], state.trust, state.doubt, state.dailyChoices, state.inspected, step);
  const repetitionMemory = getNpcRepetitionMemory(state.storyDialogueHistory ?? [], step, state.inspected);
  const previousRunMemory = getNpcPreviousRunMemory(getEndingHistory(), getCompletedRuns(), step, state.inspected, state.trust, state.doubt);
  const consistencyMemory = getNpcConsistencyMemory(state.dailyChoices, state.storyDialogueHistory ?? [], step);
  const claimMemory = getNpcClaimMemory(state.inspected, state.storyDialogueHistory ?? [], step);
  const orderMemory = getNpcOrderMemory(state.inspected, state.storyDialogueHistory ?? [], step);
  const habitMemory = getNpcHabitMemory(state.inspectionCounts ?? {}, state.inspected);
  body = composeNpcDialogueBody({
    step, baseBody: body, branchLine: dialogueBranch.line,
    conversationLine: conversationMemory.line, patternLine: conversationMemory.patternLine,
    repetitionLine: repetitionMemory.line, previousRunLine: previousRunMemory.line,
    replyLine: replyMemory.line, consistencyLine: consistencyMemory.line,
    claimLine: claimMemory.line, orderLine: orderMemory.line, habitLine: habitMemory.line,
    maintenanceLine: maintenanceMemory.line, openingLine: memory.openingLine,
    choiceLine: memory.choiceLine, attentionLine: memory.attentionLine,
    lastChoiceLine: memory.lastChoiceLine, recordLine: memory.recordLine,
    actionLine: actionMemory.actionLine, finalLine: memory.finalLine
  });
  options = options.map((option, index) => ({ ...option, label: dialogueBranch.optionLabels[index] ?? option.label }));  options = options.map((option, index) => ({ ...option, label: dialogueBranch.optionLabels[index] ?? option.label }));
  if(step===0){
    body += `\n\n${memory.openingLine}\n${memory.choiceLine}\n${memory.evidenceLine}`;
  } else if(step===1){
    body += `\n\n${memory.attentionLine}\n${memory.lastChoiceLine}\n${memory.recordLine}\n${actionMemory.actionLine}`;
  } else {
    body += `\n\n${memory.finalLine}`;
  }
  ui.storyTitle.textContent=speaker;
  ui.storyCopy.textContent=body;
  const finish=(finalChoice:'truth-final'|'trust'|'stay')=>{
    const result=evaluateEnding(state,finalChoice);
    const ending=result.ending;
    npcMoodActive = false;
    state.ending=ending;
    recordEndingHistory(state);
    recordCompletedRun(state);
    save();
    const presentation=getEndingPresentation(ending);
    const finalScene = getFinalSceneProfile(state.inspected, state.storyDialogueHistory ?? []);
    ui.storyEyebrow.textContent='ENDING · '+presentation.subtitle.toUpperCase();
    ui.storyTitle.textContent=presentation.title;
    ui.storyCopy.textContent=presentation.description
      + '\n\n플레이 기록'
      + `\n발견한 핵심 단서: ${result.clueCount}/8`
      + `\n아침 선택: ${result.choiceCount}/10 · 신뢰 ${result.trustCount} · 의심 ${result.doubtCount}`
      + `\n결말에 영향을 준 기록: ${result.reason}`;
    // Each ending changes the room's final lighting and the visitor's position.
    if(ending==='truth'){
      scene.background = new THREE.Color(0x555448);
      scene.fog = new THREE.FogExp2(0x777363,0.009);
      lamp.color.setHex(0xffd7a0); lamp.intensity=16;
      ceilingLamp.color.setHex(0xffd9a8); ceilingLamp.intensity=8;
      hallwayLight.color.setHex(0xffe4bd); hallwayLight.intensity=8;
      outsideFigure.position.x=2.5; outsideFigure.position.z=outsideFigureStartZ-0.7;
      figureHead.rotation.y=0;
    } else if(ending==='stay'){
      scene.background = new THREE.Color(0x030406);
      scene.fog = new THREE.FogExp2(0x090b10,0.045);
      lamp.intensity=2; ceilingLamp.intensity=1.2; hallwayLight.intensity=.25;
      outsideFigure.position.x=1.05; outsideFigure.position.z=outsideFigureStartZ+0.35;
      figureHead.rotation.y=.55;
    } else {
      scene.background = new THREE.Color(0x252c38);
      scene.fog = new THREE.FogExp2(0x252c38,0.012);
      lamp.color.setHex(0xaebbd0); lamp.intensity=5;
      ceilingLamp.intensity=2; hallwayLight.color.setHex(0xb7c7dc); hallwayLight.intensity=9;
      outsideFigure.position.z=outsideFigureStartZ-1.8;
      figureHead.rotation.y=Math.PI*.45;
    }
    // The final visitor blocking and posture now reflect the evidence the player actually connected.
    outsideFigure.position.x = outsideFigureStartX + finalScene.xOffset;
    outsideFigure.position.z = outsideFigureStartZ + finalScene.zOffset;
    outsideFigure.rotation.y = finalScene.key === 'exposed' ? -0.3 : finalScene.key === 'contradiction' ? 0.24 : outsideFigure.rotation.y;
    figureHead.rotation.y = finalScene.headYaw;
    figureBody.rotation.z = finalScene.bodyTilt;
    if (finalScene.key === 'exposed') {
      hallwayLight.color.setHex(0xffe6bf);
      hallwayLight.intensity = Math.max(hallwayLight.intensity, 10);
    } else if (finalScene.key === 'contradiction') {
      hallwayLight.intensity = Math.max(hallwayLight.intensity, 5);
    }
    ui.storyCopy.textContent += '\n\n마지막 장면\n' + finalScene.line;
    const credits=document.createElement('button');
    credits.textContent='크레딧 보기';
    credits.addEventListener('click',()=>{
      ui.storyEyebrow.textContent='THE LAST CHOICE · CREDITS';
      ui.storyTitle.textContent='만든 사람보다, 남긴 선택';
      ui.storyCopy.textContent='THE LAST CHOICE\n심리 공포 게임\n\n기획 · 개발 · 이야기 · 사운드\nTHE LAST CHOICE PROJECT\n\n'+presentation.creditLine+'\n\n플레이해 주셔서 감사합니다.';
    });
    const archive=document.createElement('button');
    archive.className='secondary';
    archive.textContent='엔딩 기록 보기';
    archive.addEventListener('click',()=>{
      const history=getEndingHistory();
      const names:Record<string,string>={truth:'진실 엔딩',escape:'탈출 엔딩',stay:'반복 엔딩'};
      const unlocked=new Set<'truth'|'escape'|'stay'>(history.map(item=>item.ending));
      const endingKeys:('truth'|'escape'|'stay')[]=['truth','escape','stay'];
      const catalogue=endingKeys.map(key=>unlocked.has(key)?names[key]:'??? · 아직 발견하지 못함');
      const recent=history.slice().reverse().slice(0,8).map(item=>`#${item.run} · ${names[item.ending]} · 단서 ${item.clues}/8 · 신뢰 ${item.trust}/의심 ${item.doubt}`);
      ui.storyEyebrow.textContent='ENDING ARCHIVE';
      ui.storyTitle.textContent='엔딩 도감';
      ui.storyCopy.textContent='발견한 결말\n'+catalogue.join('\n')+'\n\n최근 플레이\n'+(recent.length?recent.join('\n'):'아직 완료한 플레이가 없다.');
    });
    const again=document.createElement('button');
    again.textContent='새로운 선택으로 다시 시작';
    again.addEventListener('click',()=>{state=createInitialState();save();location.reload();});
    ui.storyOptions.innerHTML='';
    ui.storyOptions.append(credits,archive,again);
  };
  for(const option of options){
    const button=document.createElement('button');
    button.textContent=option.label;
    if(option.kind==='doubt'||option.kind==='stay') button.classList.add('secondary');
    button.addEventListener('click',()=>{
      if (npcResponsePending) return;
      npcResponsePending = true;
      const response = getNpcResponseTiming(
        option.kind,
        state.trust,
        state.doubt,
        state.dailyChoices,
        state.inspected
      );
      ui.storyOptions.querySelectorAll('button').forEach(item => {
        (item as HTMLButtonElement).disabled = true;
      });
      ui.storyCopy.textContent += `\n\n${response.beatLine}`;
      // React physically during the answer pause; the next story step resets this pose.
      npcTargetHeadYaw += response.headYawOffset;
      npcTargetHeadTilt += response.headTilt;
      npcTargetBodyTilt += response.bodyLean;
      npcResponseTimer = window.setTimeout(() => {
        npcResponsePending = false;
        if(option.kind==='trust'){state.trust+=2;}
        if(option.kind==='doubt'){state.doubt+=2;}
        if(option.kind==='truth'||option.kind==='truth-final'){state.truth=true;state.storyChoices.push('truth');}
        state.storyDialogueHistory ??= [];
        state.storyDialogueHistory.push(`${step}:${option.kind}`);
        if(step<2){
          state.storyStep=step+1;save();renderStory();return;
        }
        if(option.kind==='stay'){finish('stay');return;}
        if(option.kind==='confront-maintenance'){
          state.truth = true;
          if (!state.storyChoices.includes('truth')) state.storyChoices.push('truth');
          const confrontation = getNpcMaintenanceConfrontation(state.inspected, state.trust, state.doubt);
          finish('truth-final');
          const deduction = getMaintenanceDeduction(state.inspected, state.storyDialogueHistory ?? []);
          ui.storyCopy.textContent += `\n\n문밖의 사람: ${confrontation}`;
          if (deduction) ui.storyCopy.textContent += `\n\n추가로 밝혀낸 사실 · ${deduction.title}\n${deduction.line}`;
          return;
        }
        finish(option.kind==='trust'?'trust':'truth-final');
      }, response.delayMs);
    });
    ui.storyOptions.append(button);
  }
}
function beginStory(){state.storyStep=0;save();openPanel(ui.story);renderStory();document.exitPointerLock();}
function choose(value: 'help' | 'leave') {
  window.clearTimeout(choiceHesitationTimer);
  window.clearTimeout(choiceDarknessTimer);
  choiceDarkness = false;
  ui.choiceHesitation.textContent = '';
  state.choice = value;
  state.storyStep = 0;
  state.truth = false;
  state.storyChoices = [];
  state.storyDialogueHistory = [];
  state.ending = null;
  state.completedRunRecorded = false;
  storyStep = 0;
  save();
  choosing = false;
  closePanel(ui.choice);
  showMessage(value === 'help' ? '당신은 그 사람에게 말을 걸었다.' : '당신은 문에서 물러섰다. 하지만 그 사람의 시선이 따라온다.');
  lamp.intensity = value === 'help' ? 10 : 7;
  // The decision begins a multi-scene story; it is not an immediate ending.
  beginStory();
}
function updateTarget() {
  raycaster.setFromCamera(centerScreen, camera);
  // Reuse the cached interactable list; only the scene occlusion check is dynamic.
  const targetHit = raycaster.intersectObjects(targetRaycastObjects, true)[0];
  if (!targetHit) {
    currentTarget = null;
  } else {
    const candidate = findInteractableAncestor(targetHit.object, interactables);
    const sceneHit = raycaster.intersectObjects(scene.children, true)[0];
    const sceneOwner = sceneHit ? findInteractableAncestor(sceneHit.object, interactables) : null;
    const blocked = !!sceneHit && sceneOwner !== candidate && sceneHit.distance < targetHit.distance - 0.025;
    currentTarget = candidate && !blocked ? candidate : null;
  }
  updateCampaignHud();
  const canShowPrompt = !!currentTarget && gameActive && !paused && !inspecting && !choosing;
  if (currentTarget?.id === 'bed') {
    const progress=getMissionProgress(state.day,state.dayInspected);
    ui.prompt.textContent = state.day===10 ? `[ E ] 마지막 날 · 임무 ${progress.complete}/${progress.required}` : `[ E ] 침대 · DAY ${state.day} 임무 ${progress.complete}/${progress.required}`;
  } else {
    ui.prompt.textContent = currentTarget ? `[ E ] ${currentTarget.title} 조사하기` : '';
  }
  ui.prompt.classList.toggle('visible', canShowPrompt);
  ui.crosshair.classList.toggle('targeting', canShowPrompt);
}
function tick(time: number) {
  requestAnimationFrame(tick);
  const dt = Math.min((time - lastTime) / 1000 || 0, .04); lastTime = time;
  if (gameActive && locked && modal.getActive() === 'none' && !paused && !inspecting && !choosing && time > cinematicUntil) {
    if (flashlightEnabled) {
      flashlightBattery = drainFlashlightBattery(flashlightBattery, dt);
      if (flashlightBattery <= 0) {
        flashlightEnabled = false;
        audio.playTone(260, .16, 0, 'sine', .022);
      }
    }
    if (keys.has('KeyR') && flashlightBattery < 100) {
      if (!rechargeSessionActive) { rechargeSessionActive = true; recordPursuerHabit('noiseCount'); }
      flashlightBattery = rechargeFlashlightBattery(flashlightBattery, dt);
      if (time - lastRechargePulseAt >= 460) {
        lastRechargePulseAt = time;
        audio.playDynamoCrank();
        if (chaseActive && shouldPursuerReactToNoise(Math.random(), getPursuerNoiseChance(activePursuerNoiseMultiplier))) {
          chaseNoiseBoostUntil = time + 1650;
          corridorShadowHead.rotation.y = -0.42;
          audio.playFootstepEcho(0.62);
        }
      }
    } else { rechargeSessionActive = false; }
    const actuallyMoved = playerMotor.move(keys, dt, keys.has('ShiftLeft') ? 4.3 : 2.6);
    if (roomReturnTrackingDay !== state.day) {
      roomReturnTrackingDay = state.day;
      hasLeftBedroom = false;
      state.roomReturnCount = 0;
      applyRoomReturnChanges(scene, 0, state.dailyChoices);
      audio.setRoomReturnLevel(0);
    }
    if (camera.position.z < -5.0) hasLeftBedroom = true;
    else if (hasLeftBedroom && camera.position.z > -3.4) {
      hasLeftBedroom = false;
      state.roomReturnCount = Math.min(8, (state.roomReturnCount ?? 0) + 1);
      applyRoomReturnChanges(scene, state.roomReturnCount, state.dailyChoices);
      audio.setRoomReturnLevel(state.roomReturnCount);
      save();
    }
    // Check at 10 Hz; a generous view cone freezes movement as soon as the player looks back.
    if (time >= nextPropObservationCheckAt) {
      nextPropObservationCheckAt = time + 100;
      camera.getWorldDirection(propViewDirection);
      for (const prop of driftingProps) {
        prop.object.getWorldPosition(propWorldPosition);
        propToCamera.subVectors(propWorldPosition, camera.position);
        const distance = propToCamera.length();
        const observed = distance < 6.5 && distance > 0.001
          && propViewDirection.dot(propToCamera.multiplyScalar(1 / distance)) > 0.86;
        if (observed) {
          prop.awaySince = -1;
          continue;
        }
        if (prop.awaySince < 0) prop.awaySince = time;
        prop.progress = Math.max(prop.progress, getUnobservedPropDriftProgress(time - prop.awaySince));
        prop.object.position.z = prop.baseZ + prop.maxZ * prop.progress;
        prop.object.rotation.z = prop.maxRotationZ * prop.progress;
      }
    }
    npcIsSprinting = actuallyMoved && keys.has('ShiftLeft');
    if (npcIsSprinting && !npcWasSprinting) { npcSprintCount += 1; recordPursuerHabit('sprintCount'); }
    if (wasMoving && !actuallyMoved) { npcStopReactionUntil = time + 1050; npcStopCount += 1; recordPursuerHabit('stopCount'); }
    npcWasSprinting = npcIsSprinting;
    if (actuallyMoved) {
      if (footstepEchoTimer) { window.clearTimeout(footstepEchoTimer); footstepEchoTimer = 0; }
      footstepAccumulator += dt;
      if (footstepAccumulator > (keys.has('ShiftLeft') ? .34 : .48)) { footstepAccumulator = 0; audio.playFootstepImpact(Math.sin(camera.rotation.y), keys.has('ShiftLeft')); }
    } else {
      footstepAccumulator = 0;
      if (wasMoving && !footstepEchoTimer) {
        footstepEchoTimer = window.setTimeout(() => {
          footstepEchoTimer = 0;
          if (gameActive && !paused && !inspecting && !choosing && modal.getActive() === 'none') audio.playFootstepEcho(Math.random() < 0.5 ? -0.72 : 0.72);
        }, 420);
      }
    }
    wasMoving = actuallyMoved;
    // A quiet pair of distant steps may answer prolonged stillness inside the bedroom.
    if (actuallyMoved || chaseActive || camera.position.z <= -4.8) {
      nextDistantFootstepAt = 0;
    } else if (nextDistantFootstepAt === 0) {
      nextDistantFootstepAt = time + getDistantFootstepDelay(Math.random(), true);
    } else if (time >= nextDistantFootstepAt) {
      let side: -1 | 1 = lastDistantFootstepSide === 0
        ? (Math.random() < 0.5 ? -1 : 1)
        : lastDistantFootstepSide;
      if (hasDistantFootstepSource) {
        const dx = lastDistantFootstepSourceX - camera.position.x;
        const dz = lastDistantFootstepSourceZ - camera.position.z;
        const distance = Math.max(0.001, Math.hypot(dx, dz));
        const facingX = -Math.sin(camera.rotation.y);
        const facingZ = -Math.cos(camera.rotation.y);
        const lookingTowardLastSound = (facingX * dx + facingZ * dz) / distance > 0.32;
        if (lookingTowardLastSound) side = side === 1 ? -1 : 1;
      }
      const startZ = hasDistantFootstepSource && side === lastDistantFootstepSide
        ? Math.min(1.1, lastDistantFootstepSourceZ + 0.42)
        : -2.35;
      const startX = side * 2.82;
      const endX = side * 2.12;
      const endZ = Math.min(1.55, startZ + 0.52);
      const startPan = getDistantFootstepPan(camera.position.x, camera.position.z, camera.rotation.y, startX, startZ);
      const endPan = getDistantFootstepPan(camera.position.x, camera.position.z, camera.rotation.y, endX, endZ);
      audio.playDistantFootsteps(startPan, endPan);
      lastDistantFootstepSide = side;
      lastDistantFootstepSourceX = endX;
      lastDistantFootstepSourceZ = endZ;
      hasDistantFootstepSource = true;
      nextDistantFootstepAt = time + getDistantFootstepDelay(Math.random());
    }
    const pressed = ['KeyW','KeyA','KeyS','KeyD'].filter(code => keys.has(code)).map(code => code.slice(3)).join('');
    if (import.meta.env.DEV) { ui.debug.textContent = `입력: ${pressed || '없음'} | 위치: ${camera.position.x.toFixed(2)}, ${camera.position.z.toFixed(2)} | 상태: ${!gameActive ? '시작 전' : paused ? '일시정지' : pressed ? (actuallyMoved ? '이동 중' : '이동 차단') : '대기'}`; ui.debug.textContent += ` | ${mouseDebug}`; }
    camera.position.y = 1.65 + Math.sin(time * .008) * (actuallyMoved ? .018 : .004);
    updateTarget();
  } else {
    nextDistantFootstepAt = 0;
    const pressed = ['KeyW','KeyA','KeyS','KeyD'].filter(code => keys.has(code)).map(code => code.slice(3)).join('');
    if (import.meta.env.DEV) ui.debug.textContent = `입력: ${pressed || '없음'} | 상태: ${!gameActive ? '시작 전' : paused ? '일시정지' : inspecting ? '조사 중' : choosing ? '선택 중' : '이동 대기'}`;
  }
  // Narrow the field of view during inspection and decisions, then ease back to normal.
  const storyVisible = modal.getActive() === 'story';
  if (npcMoodActive && storyVisible) {
    const moodBlend = Math.min(1, dt * 1.8);
    outsideFigure.position.x = THREE.MathUtils.lerp(outsideFigure.position.x, npcTargetX, moodBlend);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, npcTargetZ, moodBlend);
    figureBody.rotation.z = THREE.MathUtils.lerp(figureBody.rotation.z, npcTargetBodyTilt, moodBlend);
    figureArms.rotation.z = THREE.MathUtils.lerp(figureArms.rotation.z, npcTargetArmTilt, moodBlend);

    // If the camera is aimed at the visitor, let the head quietly meet the player's gaze.
    // Looking elsewhere smoothly returns it to its story pose.
    figureHead.getWorldPosition(npcHeadWorld);
    npcGazeDirection.copy(camera.getWorldDirection(npcGazeDirection)).normalize();
    cameraToNpc.subVectors(npcHeadWorld, camera.position).normalize();
    const gazeAlignment = npcGazeDirection.dot(cameraToNpc);
    const isWatchingNpc = gazeAlignment > 0.78;
    if (isWatchingNpc) {
      npcSustainedGazeMs += dt * 1000;
      npcLastSeenAt = time;
    } else {
      npcSustainedGazeMs = Math.max(0, npcSustainedGazeMs - dt * 1800);
    }
    const maintainingGaze = shouldMaintainNpcGaze(isWatchingNpc, time - npcLastSeenAt);
    const behavior = getNpcBehavior(npcSustainedGazeMs, state.inspected.includes('archive-recorder') || state.inspected.includes('archive-files'));
    if (behavior.avoidGaze && npcAvoidGazeUntil < time) {
      npcAvoidGazeUntil = time + 1350;
      npcAvoidGazeOffset = behavior.gazeYawOffset;
      npcSustainedGazeMs = 0;
    }
    const avoidingGaze = time < npcAvoidGazeUntil;
    const playerDirection = npcToPlayer.subVectors(camera.position, outsideFigure.position).normalize();
    const naturalHeadYaw = maintainingGaze && !avoidingGaze
      ? THREE.MathUtils.clamp(Math.atan2(playerDirection.x, playerDirection.z) * 0.55, -0.32, 0.32)
      : npcTargetHeadYaw;
    const gazeHeadYaw = avoidingGaze ? npcTargetHeadYaw + npcAvoidGazeOffset : naturalHeadYaw;
    const evidenceHeadTilt = behavior.evidenceCaution ? -0.055 : 0;
    const gazeHeadTilt = npcTargetHeadTilt + evidenceHeadTilt + (maintainingGaze && !avoidingGaze ? -0.025 : 0);
    const evidenceDistance = behavior.distanceOffset;
    const evidenceTargetZ = npcTargetZ + (behavior.evidenceCaution ? evidenceDistance : 0);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, evidenceTargetZ, moodBlend);
    figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, gazeHeadYaw, moodBlend);
    figureHead.rotation.z = THREE.MathUtils.lerp(figureHead.rotation.z, gazeHeadTilt, moodBlend);
  }
  // The visitor yields space when the player approaches, then slowly returns.
  if (gameActive && modal.getActive() === 'none') {
    const dx = outsideFigure.position.x - camera.position.x;
    const dz = outsideFigure.position.z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    const proximity = getNpcProximityBehavior(distance, npcProximityActive);
    npcProximityActive = proximity.retreating;
    let targetX = outsideFigureStartX;
    let targetZ = outsideFigureStartZ;
    const actionReaction = getNpcActionReaction(
      npcIsSprinting,
      time < npcStopReactionUntil,
      time < npcInspectReactionUntil,
      npcRecentInspectCount
    );
    const actionDistance = proximity.retreatDistance + actionReaction.distanceOffset;
    if ((proximity.retreating || actionDistance > 0) && distance > 0.001) {
      npcAwayDirection.set(dx / distance, 0, dz / distance);
      targetX += npcAwayDirection.x * actionDistance;
      targetZ += npcAwayDirection.z * actionDistance;
    }
    const proximityBlend = Math.min(1, dt * 1.35);
    outsideFigure.position.x = THREE.MathUtils.lerp(outsideFigure.position.x, targetX, proximityBlend);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, targetZ, proximityBlend);
    // Remember the last bearing while the player is in front. If they circle behind,
    // the visitor holds that direction briefly before gradually returning to neutral.
    const trackingDx = camera.position.x - outsideFigure.position.x;
    const trackingDz = camera.position.z - outsideFigure.position.z;
    const playerBearing = Math.atan2(trackingDx, trackingDz);
    const relativeBearing = Math.atan2(
      Math.sin(playerBearing - outsideFigure.rotation.y),
      Math.cos(playerBearing - outsideFigure.rotation.y)
    );
    if (distance < 9 && Math.abs(relativeBearing) <= 1.15) npcLastKnownAt = time;
    const tracking = getNpcRememberedTrackingPose(
      trackingDx,
      trackingDz,
      distance,
      outsideFigure.rotation.y,
      npcLastKnownWorldYaw,
      time - npcLastKnownAt
    );
    npcLastKnownWorldYaw = tracking.memoryYaw;
    const retreatYaw = proximity.retreating ? 0.24 : 0.08;
    outsideFigure.rotation.y = THREE.MathUtils.lerp(outsideFigure.rotation.y, tracking.bodyYaw, Math.min(1, dt * 1.15));
    figureBody.rotation.y = THREE.MathUtils.lerp(figureBody.rotation.y, tracking.torsoYaw, Math.min(1, dt * 1.4));
    figureArms.rotation.y = THREE.MathUtils.lerp(figureArms.rotation.y, tracking.torsoYaw * 0.55, Math.min(1, dt * 1.2));
    const trackedHeadYaw = tracking.remembering || tracking.bodyYaw !== 0 ? tracking.headYaw : retreatYaw;
    figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, trackedHeadYaw, proximityBlend);
    figureBody.rotation.z = THREE.MathUtils.lerp(figureBody.rotation.z, actionReaction.bodyTilt + (proximity.retreating ? 0.035 : 0), proximityBlend);
    figureArms.rotation.z = THREE.MathUtils.lerp(figureArms.rotation.z, actionReaction.armTilt, proximityBlend);
    figureHead.rotation.z = THREE.MathUtils.lerp(figureHead.rotation.z, npcTargetHeadTilt + actionReaction.headTilt, proximityBlend);
  }
  const panelOpen = gameActive && modal.getActive() !== 'none';
  const pressureActive = !panelOpen && (inspecting || choosing || !ui.puzzle.classList.contains('hidden') || storyVisible);
  const targetFov = pressureActive ? Math.max(48, gameSettings.fov - 6) : environmentStage >= 2 ? Math.max(50, gameSettings.fov - 3) : gameSettings.fov;
  const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 3.2));
  if (Math.abs(nextFov - camera.fov) > 0.01) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
  $('#vignette').classList.toggle('pressure', pressureActive);

  // When the player turns away from the end of the corridor, its light stays off.
  if (!hallwayBlackout && camera.position.z < -5.2) {
    const viewDirection = new THREE.Vector3();
    camera.getWorldDirection(viewDirection);
    const doorWorldPosition = new THREE.Vector3();
    door.getWorldPosition(doorWorldPosition);
    const doorDirection = new THREE.Vector3().subVectors(doorWorldPosition, camera.position).normalize();
    if (viewDirection.dot(doorDirection) < -0.15) {
      hallwayBlackoutPending = true;
      hallwayFlickerStartedAt = time;
      audio.playTone(110, .34, .18, 'sine');
    }
  }

  // On selected later days, the corridor presence becomes an active pursuer.
  // Sprinting back into the bedroom is the intended escape; being caught resets
  // only today's inspection progress, never the collected story evidence.
  if (!panelOpen && gameActive && locked && !chaseActive
    && [4, 7, 9].includes(state.day) && chaseEncounterDay !== state.day
    && camera.position.z < -9.2 && camera.position.z > -11.5) {
    chaseActive = true;
    chaseEncounterDay = state.day;
    chaseStartedAt = time;
    chaseLookedAwayAt = 0;
    chaseBlinkUsed = false;
    chaseHideStartedAt = 0;
    chaseHideRecorded = false;
    chaseCounterCuePlayed = false;
    const rememberedResponse = getPursuerMemoryResponse(state.pursuerMemory ?? {});
    activePursuerSpeedMultiplier = rememberedResponse.speedMultiplier;
    activePursuerNoiseMultiplier = rememberedResponse.noiseMultiplier;
    activePursuerMemoryStyle = rememberedResponse.style;
    activePursuerHideDurationMs = rememberedResponse.hideDurationMs;
    corridorShadow.position.set(camera.position.x, 0, rememberedResponse.spawnZ);
    corridorShadow.rotation.y = Math.PI;
    corridorShadowHead.rotation.y = 0.42;
    corridorShadow.scale.setScalar(1.08);
    corridorShadow.visible = true;
    corridorReactionUntil = Number.POSITIVE_INFINITY;
    audio.playDoorCreak(-0.35);
    audio.playFootstepEcho(0.65);
  }
  if (!panelOpen && !chaseActive && chaseEncounterDay !== state.day && state.day >= 2 && corridorReactionDay !== state.day && camera.position.z < -5.5 && camera.position.z > -14.8) {
    const reaction = getCorridorReaction(
      state.day,
      state.dayInspected.length,
      state.trust,
      state.doubt,
      state.inspected.includes('desk-drawer'),
      {
        sprintCount: npcSprintCount,
        stopCount: npcStopCount,
        repeatedInspectionCount: npcRepeatedInspectionCount,
        repeatedInspectionTarget: [...npcInspectionHistory.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]
      }
    );
    if (reaction) {
      corridorReactionDay = state.day;
      corridorShadow.position.set(reaction.x, 0, reaction.z);
      corridorShadow.rotation.y = reaction.rotationY;
      corridorShadowHead.rotation.y = 0;
      corridorShadowArms.rotation.z = reaction.armSpread;
      corridorHeadTarget = reaction.headTurn;
      corridorShadow.scale.setScalar(0.92);
      corridorShadow.visible = true;
      corridorReactionUntil = time + reaction.durationMs;
      audio.playTone(64 + Math.min(18, state.day * 1.5), .42, .55, 'sine');
    }
  }
  if (corridorShadow.visible && !chaseActive) {
    corridorShadow.scale.setScalar(THREE.MathUtils.lerp(corridorShadow.scale.x, 1, Math.min(1, dt * 2.4)));
    corridorShadowHead.rotation.y = THREE.MathUtils.lerp(corridorShadowHead.rotation.y, corridorHeadTarget, Math.min(1, dt * 2.8));
    if (time >= corridorReactionUntil) {
      corridorShadow.visible = false;
      corridorShadowHead.rotation.y = 0;
      corridorShadowArms.rotation.z = 0;
      corridorShadow.rotation.y = 0;
    }
  }

  if (chaseActive && gameActive && locked && !paused && !inspecting && !choosing && modal.getActive() === 'none') {
    const dx = camera.position.x - corridorShadow.position.x;
    const dz = camera.position.z - corridorShadow.position.z;
    const distance = Math.hypot(dx, dz);
    if (camera.position.z > -4.65) {
      chaseActive = false;
      corridorShadow.visible = false;
      corridorShadow.position.y = 0;
      corridorShadowArms.children.forEach(pivot => { pivot.rotation.x = 0; });
      corridorShadowLegs.children.forEach(pivot => { pivot.rotation.x = 0; });
      corridorShadowHead.rotation.set(0, 0, 0);
      audio.playFootstepEcho(-0.65);
    } else if (distance < 0.92 || time - chaseStartedAt > 9000
      || (time - chaseStartedAt > 3600 && chaseHideStartedAt === 0)) {
      chaseActive = false;
      corridorShadow.visible = false;
      corridorShadow.position.y = 0;
      corridorShadowArms.children.forEach(pivot => { pivot.rotation.x = 0; });
      corridorShadowLegs.children.forEach(pivot => { pivot.rotation.x = 0; });
      corridorShadowHead.rotation.set(0, 0, 0);
      camera.position.set(-2.25, 1.65, 1.35);
      camera.rotation.set(0, 0, 0);
      flashlightEnabled = true;
      flashlightBattery = 100;
      lastRechargePulseAt = 0;
      keys.clear();
      wasMoving = false;
      footstepAccumulator = 0;
      state.dayInspected = [];
      save();
      updateCampaignHud();
      lightStressUntil = time + 1450;
      hallwayBlackoutPending = true;
      hallwayFlickerStartedAt = time;
      audio.playTone(54, .72, 0, 'triangle', .045);
      ui.glitch.classList.add('active');
      window.setTimeout(() => ui.glitch.classList.remove('active'), 820);
    } else if (distance > 0.001) {
      camera.getWorldDirection(chaseLookDirection);
      const facingDot = (chaseLookDirection.x * -dx + chaseLookDirection.z * -dz) / distance;
      const isObserved = facingDot > 0.72;
      const playerTryingToMove = ['KeyW','KeyA','KeyS','KeyD'].some(code => keys.has(code));
      const hidingNow = !flashlightEnabled && !isObserved && !playerTryingToMove && time >= chaseNoiseBoostUntil;
      if (hidingNow) {
        if (chaseHideStartedAt === 0) chaseHideStartedAt = time;
        const hidingElapsedMs = time - chaseHideStartedAt;
        if (!chaseCounterCuePlayed && shouldPlayPursuerCounterCue(activePursuerMemoryStyle, hidingElapsedMs)) {
          chaseCounterCuePlayed = true;
          audio.playFootstepEcho(-0.68);
        }
        if (hidingElapsedMs >= activePursuerHideDurationMs) {
          if (!chaseHideRecorded) { chaseHideRecorded = true; recordPursuerHabit('hideSuccessCount'); }
          chaseActive = false;
          corridorShadow.visible = false;
          corridorShadow.position.y = 0;
          corridorShadowArms.children.forEach(pivot => { pivot.rotation.x = 0; });
          corridorShadowLegs.children.forEach(pivot => { pivot.rotation.x = 0; });
          corridorShadowHead.rotation.set(0, 0, 0);
          audio.playFootstepEcho(0.72);
          audio.playTone(52, .3, -0.55, 'sine', .025);
        }
      } else {
        chaseHideStartedAt = 0;
      }
      if (!isObserved && chaseLookedAwayAt === 0) chaseLookedAwayAt = time;
      if (isObserved && chaseLookedAwayAt > 0 && !chaseBlinkUsed && time - chaseLookedAwayAt >= 420) {
        const blinkPosition = getGazeBlinkPosition(
          camera.position.x, camera.position.z,
          corridorShadow.position.x, corridorShadow.position.z
        );
        corridorShadow.position.x = blinkPosition.x;
        corridorShadow.position.z = blinkPosition.z;
        chaseBlinkUsed = true;
        corridorShadowHead.rotation.y = 0.48;
        audio.playTone(58, .38, 0.72, 'triangle');
      }
      const decision = getPursuerDecision({
        observed: isObserved,
        hiding: hidingNow,
        moving: playerTryingToMove,
        noise: time < chaseNoiseBoostUntil,
        distance,
        sprintCount: npcSprintCount,
        stopCount: npcStopCount,
        elapsedMs: time - chaseStartedAt,
        speedMultiplier: activePursuerSpeedMultiplier,
        noiseMultiplier: activePursuerNoiseMultiplier,
        memoryStyle: activePursuerMemoryStyle
      });
      const approachSpeed = decision.approachSpeed;
      const step = Math.min(distance - 0.72, approachSpeed * dt);
      corridorShadow.position.x += (dx / distance) * step;
      corridorShadow.position.z += (dz / distance) * step;
      corridorShadow.rotation.y = Math.atan2(dx, dz);
      const chasePhase = (time - chaseStartedAt) / 1000;
      const gait = Math.sin(chasePhase * 9.2);
      const oppositeGait = Math.sin(chasePhase * 9.2 + Math.PI);
      const gaitWeight = decision.gaitWeight;
      corridorShadow.position.y = Math.abs(gait) * 0.045 * gaitWeight;
      corridorShadowArms.children.forEach((pivot, index) => {
        pivot.rotation.x = (index === 0 ? gait : oppositeGait) * 0.38 * gaitWeight;
      });
      corridorShadowLegs.children.forEach((pivot, index) => {
        pivot.rotation.x = (index === 0 ? oppositeGait : gait) * 0.27 * gaitWeight;
      });
      if (time >= chaseHeadSnapUntil) {
        chaseHeadSnapDirection *= -1;
        chaseHeadSnapUntil = time + 720 + Math.random() * 680;
      }
      const headDrift = Math.sin(chasePhase * 2.1) * 0.16 * decision.headIntensity;
      const headSnap = chaseHeadSnapDirection * 0.34 * decision.headIntensity;
      const headTarget = isObserved ? Math.sin(chasePhase * 1.3) * 0.035 : headDrift + headSnap;
      corridorShadowHead.rotation.y = THREE.MathUtils.lerp(
        corridorShadowHead.rotation.y,
        headTarget,
        Math.min(1, dt * (isObserved ? 8 : 5.5))
      );
      corridorShadowHead.rotation.z = THREE.MathUtils.lerp(
        corridorShadowHead.rotation.z,
        isObserved ? 0.025 : Math.sin(chasePhase * 1.7) * 0.13,
        Math.min(1, dt * 2.8)
      );
    }
  }
  // A brief impossible doorway appears in the corridor from DAY 06 onward.
  // It never blocks the player; looking directly at it does not trigger a forced scare.
  if (!panelOpen && state.day >= 6 && corridorLoopUsedDay !== state.day
    && camera.position.z < -13.6 && camera.position.z > -15.3
    && camera.position.x > -1.35 && camera.position.x < 1.35) {
    corridorLoopUsedDay = state.day;
    camera.position.set(-0.55, 1.65, -8.15);
    camera.rotation.y += Math.PI;
    camera.rotation.x = 0;
    corridorShadow.position.set(0.35, 0, -12.6);
    corridorShadow.rotation.y = Math.PI;
    corridorShadow.visible = true;
    corridorReactionUntil = time + 1450;
    audio.playDoorCreak(0.78);
    audio.playWhisperCue(-0.72);
    metaTitleUntil = time + 4200;
    document.title = 'THE LAST CHOICE — YOU ARE STILL HERE';
  }
  if (!panelOpen && !corridorShadow.visible && !chaseActive && state.day >= 5 && falseDoorDay !== state.day
    && camera.position.z < -7.4 && camera.position.z > -12.2
    && camera.position.x > -1.25 && camera.position.x < 1.25) {
    falseDoorDay = state.day;
    corridorFalseDoor.visible = true;
    falseDoorUntil = time + 2200;
    audio.playDoorCreak(-0.82);
  }
  if (corridorFalseDoor.visible && time >= falseDoorUntil) {
    corridorFalseDoor.visible = false;
  }

  if (!panelOpen && !corridorShadow.visible && !chaseActive && !corridorFalseDoor.visible && state.day >= 4 && state.day <= 9 && archiveEventDay !== state.day && camera.position.x > 3.15 && camera.position.z < -7 && camera.position.z > -13.2) {
    archiveEventDay = state.day;
    archivePresence.visible = true;
    archivePresenceUntil = time + 1450;
    audio.playTone(68, .7, .25, 'sine');
    audio.playDoorCreak(0.82);
  }
  if (archivePresence.visible && time >= archivePresenceUntil) archivePresence.visible = false;

  // The mirror's delayed visitor is visible only while directly facing the glass.
  if (!panelOpen && mirrorEventTriggered && time < mirrorRevealAt) {
    mirrorXHistory.push({ time, x: camera.position.x });
    while (mirrorXHistory.length > 0 && mirrorXHistory[0].time < time - 1100) mirrorXHistory.shift();
    const delayedTime = time - 350;
    let delayedX = camera.position.x;
    for (let i = mirrorXHistory.length - 1; i >= 0; i--) {
      if (mirrorXHistory[i].time <= delayedTime) { delayedX = mirrorXHistory[i].x; break; }
    }
    const mirrorTargetX = THREE.MathUtils.clamp(2.55 + (delayedX - camera.position.x) * .5, 2.18, 2.92);
    mirrorSilhouette.position.x = THREE.MathUtils.lerp(mirrorSilhouette.position.x, mirrorTargetX, Math.min(1, dt * 7));
    const toMirror = new THREE.Vector3(2.55, 1.55, -3.75).sub(camera.position);
    const facing = new THREE.Vector3(); camera.getWorldDirection(facing);
    mirrorSilhouette.visible = toMirror.length() < 4.5 && facing.dot(toMirror.normalize()) > .94;
  } else if (!panelOpen && mirrorEventTriggered && time >= mirrorRevealAt) {
    mirrorSilhouette.visible = false;
    mirrorEventTriggered = false;
    mirrorRevealAt = Number.POSITIVE_INFINITY;
    mirrorXHistory.length = 0;
    if (!mirrorEndTonePlayed) { audio.playTone(46, .32, 0, 'sawtooth'); mirrorEndTonePlayed = true; }
  }
  if (gameActive && !paused && modal.getActive() === 'none' && time >= nextClockTickAt) {
    const tickStrength = environmentStage >= 2 ? 1.4 : environmentStage >= 1 ? 1.15 : 0.85;
    audio.playTick(tickStrength);
    nextClockTickAt = time + getClockTickDelay(environmentStage, Math.random());
  }
  const dayPressure = (state.day - 1) / 9;
  const atmosphere = getDayAtmosphere(state.day);
  if (scene.fog instanceof THREE.FogExp2) {
    const targetFog = getAtmosphereFogTarget(state.day, environmentStage);
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFog, Math.min(1, dt * .65));
  }
  const stressFlash = time < lightStressUntil ? (Math.sin(time * .043) > .15 ? 0.22 : 1) : 1;
  const slowPulse = state.day >= 4 ? 1 - Math.max(0, Math.sin(time * .0018)) * ((state.day - 3) * .012) : 1;
  const stageLightAngle = environmentStage >= 2 ? 0.48 : 0.68;
  const normalPlayerAngle = Math.max(0.34, Math.min(0.56, stageLightAngle - 0.12 - dayPressure * 0.04));
  const normalPlayerIntensity = (14 - dayPressure * 2.5) * stressFlash * slowPulse * Math.max(0.22, flashlightBattery / 100);
  const baseLampIntensity = 3.6 - dayPressure * 0.7;
  const normalLampIntensity = baseLampIntensity + Math.sin(time * .0021) * .45 + Math.sin(time * .013) * .12 + (environmentStage >= 1 ? Math.sin(time * .006) * .35 : 0);
  const normalCeilingIntensity = environmentStage === 1
    ? 1.15 + Math.sin(time * .013) * .06 + Math.sin(time * .037) * .025
    : environmentStage >= 2 ? 0.82 + Math.sin(time * .009) * .12 + Math.sin(time * .031) * .04 : 1.25;
  const blackoutElapsed = time - hallwayFlickerStartedAt;
  if (hallwayBlackoutPending && blackoutElapsed >= 1120) {
    hallwayBlackoutPending = false;
    hallwayBlackout = true;
    audio.playTone(72, .48, .22, 'sine');
  }
  // Three slow, uneven dips make the failure readable without rapid strobing.
  const flickerPulse = 0.22 + 0.78 * Math.abs(Math.sin(blackoutElapsed * 0.0085));
  const normalHallwayIntensity = choiceDarkness || hallwayBlackout ? 0
    : hallwayBlackoutPending ? (blackoutElapsed < 1120 ? (3.0 - dayPressure * 1.2) * flickerPulse : 0)
    : time < omenLightUntil ? 0.65 : (3.0 - dayPressure * 1.2) + Math.sin(time * .0007) * .18;
  panelLightingBlend = THREE.MathUtils.lerp(panelLightingBlend, panelOpen ? 1 : 0, Math.min(1, dt * 3.8));
  const blend = panelLightingBlend;
  playerLight.angle = THREE.MathUtils.lerp(normalPlayerAngle, 0.58, blend);
  playerLight.intensity = THREE.MathUtils.lerp(normalPlayerIntensity, 15 - dayPressure * 2, blend) * (flashlightEnabled ? 1 : 0);
  playerLight.visible = flashlightEnabled;
  ui.flashlightHud.textContent = `${flashlightEnabled ? 'F · 손전등 ON' : 'F · 손전등 OFF'} · ${Math.ceil(flashlightBattery)}%${keys.has('KeyR') && flashlightBattery < 100 ? ' · 충전 중' : ''}`;
  ui.flashlightHud.classList.toggle('off', !flashlightEnabled);
  ui.batteryFill.style.width = `${flashlightBattery}%`;
  ui.batteryFill.classList.toggle('critical', flashlightBattery <= 20);
  lamp.intensity = THREE.MathUtils.lerp(normalLampIntensity, 3.8 - dayPressure * 0.6, blend);
  ceilingLamp.intensity = THREE.MathUtils.lerp(normalCeilingIntensity, 1.35, blend);
  roomFillLight.intensity = 0.08;
  const readableHallwayIntensity = choiceDarkness || hallwayBlackout ? 0 : 0.85 - dayPressure * 0.25;
  hallwayLight.intensity = THREE.MathUtils.lerp(normalHallwayIntensity, readableHallwayIntensity, blend);

  // DAY 10 drains the room into a pale, desaturated tone without a rapid flash.
  playerLight.color.setHex(atmosphere.playerLightColor);
  lamp.color.setHex(atmosphere.roomLightColor);
  ceilingLamp.color.setHex(atmosphere.roomLightColor);
  roomFillLight.color.setHex(atmosphere.band === 'calm' ? 0xc3c9d2 : atmosphere.band === 'cold' ? 0xb9c4d4 : 0xaeb9cc);
  if (gameActive && !paused && modal.getActive() === 'none' && !storyVisible && !chaseActive && !corridorShadow.visible && !archivePresence.visible && !corridorFalseDoor.visible && !mirrorEventTriggered && time >= nextOmenAt) {
    const omenIndex = getAmbientOmenIndex(Math.random());
    if (omenIndex === 0) {
      audio.playDoorCreak(-0.6);
      corridorShadow.position.set(camera.position.x + 0.8, 0, -8.8);
      corridorShadow.visible = true;
      corridorReactionUntil = time + 1050;
    } else if (omenIndex === 1) {
      corridorShadow.position.set(camera.position.x < 0 ? 0.9 : -0.9, 0, -8.7);
      corridorShadow.visible = true;
      corridorReactionUntil = time + 850;
      audio.playFootstepEcho(camera.position.x < 0 ? 0.75 : -0.75);
    } else if (omenIndex === 2) {
      omenLightUntil = time + 1100;
    } else {
      audio.playTone(180, .58, Math.random() < .5 ? -.8 : .8, 'sine');
    }
    nextOmenAt = time + getAmbientOmenDelay(state.day, Math.random());
  }
  if (time - lastRender >= TARGET_FRAME_MS) {
    renderer.render(scene, camera);
    lastRender = time;
  }
}
requestAnimationFrame(tick);

ui.start.addEventListener('click', () => {
  gameActive = true;
  paused = false;
  closePanel(ui.intro);
  audio.resumeFromGesture();
  audio.startAmbient();
  nextClockTickAt = performance.now() + getClockTickDelay(environmentStage, Math.random());
  nextOmenAt = performance.now() + getAmbientOmenDelay(state.day, Math.random(), true);
  if (state.ending !== null) {
    state = createInitialState();
    npcSprintCount = 0;
    npcStopCount = 0;
    npcInspectionCount = 0;
    npcRepeatedInspectionCount = 0;
    npcInspectionHistory.clear();
    npcWasSprinting = false;
    rechargeSessionActive = false;
    flashlightBattery = 100;
    flashlightEnabled = true;
    lastRechargePulseAt = 0;
    save();
    storyStep = 0;
  }
  if (!state.morningBriefed) showDayBriefing();
  else renderer.domElement.requestPointerLock();
});
ui.notebookClose.addEventListener('click', toggleNotebook);
ui.closeInspect.addEventListener('click', () => { inspecting = false; closePanel(ui.inspect); renderer.domElement.requestPointerLock(); });
ui.chooseHelp.addEventListener('click', () => choose('help'));
ui.chooseLeave.addEventListener('click', () => choose('leave'));
ui.puzzleSubmit.addEventListener('click', submitPuzzle);
ui.dialogueNext.addEventListener('click', advanceDialogue);
ui.dialogue.addEventListener('keydown', event => { if (event.key === 'Enter' || event.code === 'Space') { event.preventDefault(); advanceDialogue(); } });
ui.puzzleCode.addEventListener('keydown', event => { if (event.key === 'Enter') submitPuzzle(); });
ui.puzzleClose.addEventListener('click', () => { closePanel(ui.puzzle); renderer.domElement.requestPointerLock(); });
ui.resume.addEventListener('click', () => { paused = false; closePanel(ui.pause); renderer.domElement.requestPointerLock(); });
ui.settingsOpen.addEventListener('click', () => { syncSettingsUI(); openPanel(ui.settings); });
ui.settingsBack.addEventListener('click', () => { closePanel(ui.settings); openPanel(ui.pause); });
ui.settingsQuality.addEventListener('change', () => commitGameSettings({ quality: ui.settingsQuality.value === 'balanced' ? 'balanced' : 'performance' }));
ui.settingsSensitivity.addEventListener('input', () => commitGameSettings({ mouseSensitivity: Number(ui.settingsSensitivity.value) }));
ui.settingsFov.addEventListener('input', () => commitGameSettings({ fov: Number(ui.settingsFov.value) }));
syncSettingsUI();
applyGameSettings();
function hasBlockingPanelOpen() { return modal.getActive() !== 'none'; }
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (locked) {
    paused = false;
    closePanel(ui.pause);
    ignoreNextMouseDelta = true;
    lastTime = performance.now();
    keys.clear();
    return;
  }

  // Ctrl+Tab, browser focus changes, and manual pointer-lock release all stop
  // gameplay until the player explicitly chooses Continue.
  keys.clear();
  lastTime = performance.now();
  ignoreNextMouseDelta = true;
  if (gameActive && !paused && !hasBlockingPanelOpen()) {
    paused = true;
    openPanel(ui.pause);
  }
});
window.addEventListener('keydown', (event) => {
  if (['KeyW','KeyA','KeyS','KeyD','ShiftLeft'].includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
  if (event.code === 'KeyE' && gameActive && locked && modal.getActive() === 'none' && !paused && currentTarget && !inspecting && !choosing) inspect(currentTarget);
  if (event.code === 'KeyF' && !event.repeat && gameActive && locked && modal.getActive() === 'none' && !paused) { event.preventDefault(); if (flashlightBattery > 0) flashlightEnabled = !flashlightEnabled; audio.playTone(flashlightEnabled ? 740 : 310, .07, 0, 'sine', .018); }
  if (event.code === 'KeyR' && gameActive && locked && modal.getActive() === 'none' && !paused) { event.preventDefault(); keys.add('KeyR'); }
  if (event.code === 'KeyN' && !event.repeat && gameActive && locked) { event.preventDefault(); toggleNotebook(); }
  if (event.code === 'Escape') {
    keys.clear();
    if (modal.getActive() === 'notebook') { notebookOpen = false; closePanel(ui.notebook); if (gameActive) renderer.domElement.requestPointerLock(); return; }
    if (gameActive && modal.getActive() === 'none' && !inspecting && !choosing) { paused = true; openPanel(ui.pause); document.exitPointerLock(); }
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));
// Capture mouse movement at document level while the renderer canvas owns pointer lock.
document.addEventListener('mousemove', (event) => {
  const hasLock = document.pointerLockElement === renderer.domElement;
  const dx = event.movementX ?? 0;
  const dy = event.movementY ?? 0;
  mouseDebug = `마우스: 잠금=${hasLock ? '예' : '아니오'} dx=${dx} dy=${dy}`;
  if (!hasLock || !gameActive || paused || inspecting || choosing) return;
  if (ignoreNextMouseDelta) { ignoreNextMouseDelta = false; return; }
  camera.rotation.y -= dx * mouseSensitivity;
  camera.rotation.x -= dy * mouseSensitivity;
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x, -PITCH_LIMIT, PITCH_LIMIT);
}, true);
function resetInputAfterFocusChange() {
  keys.clear();
  lastTime = performance.now();
  ignoreNextMouseDelta = true;
}
function handleFocusLoss() {
  resetInputAfterFocusChange();
  if (gameActive && !hasBlockingPanelOpen()) {
    paused = true;
    openPanel(ui.pause);
  }
}
window.addEventListener('blur', handleFocusLoss);
window.addEventListener('focus', resetInputAfterFocusChange);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) handleFocusLoss();
  else resetInputAfterFocusChange();
});
renderer.domElement.addEventListener('click', () => {
  if (gameActive && !locked && !paused && !inspecting && !choosing) renderer.domElement.requestPointerLock();
});
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  applyGameSettings();
});
if (state.choice) showMessage(state.choice === 'help' ? '기록된 선택: 문을 열었다.' : '기록된 선택: 돌아섰다.');
