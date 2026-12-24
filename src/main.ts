import * as THREE from 'three';
import { createPerformanceMonitor } from './performance-monitor.ts';
import './style.css';
import { loadState, saveState, getCompletedRuns, recordCompletedRun, createInitialState, getEndingHistory, recordEndingHistory, shouldResumeFinalConversation, consumeSaveRecoveryNotice, type StoryState } from './state';
import { createModalController, mountGameUI, type ActiveModal } from './ui';
import { createRoom, applyRoomReturnChanges, getDrawerTraceRestZ, type RoomInteractable } from './room';
import { applyRoomState } from './room-state.ts';
import { getPanelAudioPolicy, createGameAudio, getDistantFootstepDelay, getDistantFootstepPan } from './audio';
import { loadGameSettings, saveGameSettings, sanitizeGameSettings, type GameSettings } from './settings.ts';
import { createCollisionSystem } from './collision';
import { createPlayerMotor } from './player';
import { findInteractableAncestor, isWithinInteractionRange, isRefreshDue } from './targeting';
import { getMissionProgress, getDailyMission, canOpenFinalDoor, recordDailyInspection, getDayAtmosphere, getDailyRoomEvent, getCorridorReaction, getUnobservedPropDriftProgress } from './campaign';
import { getAmbientOmenDelay, getClockTickDelay } from './horror.ts';
import { getAmbientHorrorEvent, getClockTickCue, canPlayClockTick, canStartCorridorReaction, canStartFalseDoorEvent, canStartArchivePresenceEvent } from './horror-events.ts';
import { getMirrorEventFrame } from './mirror-event.ts';
import { getCorridorShadowFrame, getCorridorShadowAppearance } from './corridor-shadow.ts';
import { getEnvironmentFrameState, getFrameRateIndependentBlend, shouldBeginHallwayBlackout } from './environment.ts';
import { composeNpcDialogueBody } from './dialogue.ts';
import { getNpcMemory, getNpcMaintenanceMemory, getNpcMaintenanceConfrontation, getMaintenanceDeduction, getNpcDialogueBranch, getNpcConsistencyMemory, getNpcHabitMemory, getNpcEmotionalPose, getNpcResponseTiming, getNpcReplyMemory, getNpcRepetitionMemory, getNpcPreviousRunMemory, getNpcHabitChangeLine, evaluateEnding, getEndingPresentation, getFinalSceneProfile } from './story';
import { createNpcController } from './npc.ts';
import { registerGameInput } from './input.ts';
import { getInteractionRoute, isCorrectPuzzleCode } from './interaction.ts';
import { applyMorningChoice, getMorningChoice, hasMorningChoice } from './morning.ts';
import { getCoreClueCount, isFirstCoreClueInspection, getMirrorEvidenceCopy, canTriggerMirrorVisitor } from './investigation.ts';
import { getSleepGate, getAdvancedDayState } from './sleep.ts';
import { ANOMALY_REPORT_LABELS, getAnomalyReport, isAnomalyReportDay, setAnomalyReport, getAnomalyAftermath, getFalseAlarmCount, getDailyAnomaly, type AnomalyReportDecision } from './anomaly.ts';
import { getArchiveSafeZoneState, isArchiveAmbientBlocked, isInArchiveSafeZone } from './safe-zone.ts';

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
  anomalyReport: $('#anomaly-report'), anomalyReportStatus: $('#anomaly-report-status'), anomalyClear: $('#anomaly-clear') as HTMLButtonElement, anomalyFlagged: $('#anomaly-flagged') as HTMLButtonElement,
  dayChoices: $('#day-choice-options'), dayHud: $('#day-hud'), missionHud: $('#mission-hud'), pauseWhisper: $('#pause-whisper'), story: $('#story'), storyEyebrow: $('#story-eyebrow'), storyTitle: $('#story-title'), storyCopy: $('#story-copy'), storyOptions: $('#story-options'), storyNext: $('#story-next'),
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
const playerLight = new THREE.SpotLight(0xffdfb5, 16, 9, 0.52, 0.78, 1.0);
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
renderer.toneMappingExposure = 1.05;
$('#game').prepend(renderer.domElement);
const performanceMonitor = createPerformanceMonitor({ enabled: new URLSearchParams(location.search).get('perf') === '1' });

scene.add(new THREE.HemisphereLight(0x9aa9c0, 0x332a22, 0.3));
const moon = new THREE.DirectionalLight(0x899bbd, 0.12);
moon.castShadow = gameSettings.quality === 'balanced';
moon.position.set(-4, 7, 3);
moon.shadow.mapSize.set(512, 512);
moon.shadow.camera.left = -18; moon.shadow.camera.right = 18;
moon.shadow.camera.top = 18; moon.shadow.camera.bottom = -18;
moon.shadow.camera.near = 0.5; moon.shadow.camera.far = 38;
moon.shadow.bias = -0.00025; moon.shadow.normalBias = 0.025;
scene.add(moon);
const lamp = new THREE.PointLight(0xffc184, 4.2, 7, 1.7);
lamp.position.set(-2.5, 2.45, -1.1); scene.add(lamp);
// Minimal fill preserves object silhouettes without flattening the flashlight contrast.
const roomFillLight = new THREE.PointLight(0xc3c9d2, 0.16, 4.5, 2);
roomFillLight.position.set(2.55, 2.15, 0.65);
scene.add(roomFillLight);

const colliders: THREE.Box3[] = [];
const interactables: RoomInteractable[] = [];
const room = createRoom(scene, colliders, interactables);
// Interactable geometry is static after room creation; cache it instead of rebuilding arrays every frame.
const targetRaycastObjects = interactables.flatMap(item => [item.mesh, ...(item.hitObjects ?? [])]);
const centerScreen = new THREE.Vector2(0, 0);
applyRoomState(scene, state);
const { door, doorPivot, doorCollider, outsideFigure, figureBody, figureArms, figureHead, mirrorSilhouette, ceilingLamp, hallwayLight, archiveLight, archivePresence, corridorShadow, corridorShadowHead, corridorShadowArms, corridorFalseDoor } = room;
const memoryTraceMarks = ['mirror','desk-drawer','drawer-paper','photo','clock','note','archive-files','archive-recorder']
  .map(id => scene.getObjectByName(`memory-trace-${id}`))
  .filter((mark): mark is THREE.Group => mark instanceof THREE.Group);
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
function resetDriftingProps(): void {
  for (const prop of driftingProps) { prop.awaySince = -1; prop.progress = 0; }
}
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
let corridorHeadTarget = 0;
const viewDirection = new THREE.Vector3();
const doorWorldPosition = new THREE.Vector3();
const doorDirection = new THREE.Vector3();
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
let lastMajorEventAt = Number.NEGATIVE_INFINITY;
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
const TARGET_REFRESH_INTERVAL_MS = 1000 / 30;
const HUD_REFRESH_INTERVAL_MS = 250;
let nextTargetRefreshAt = 0;
let nextHudRefreshAt = 0;
const velocity = new THREE.Vector3();
const npcController = createNpcController({ outsideFigure, figureBody, figureArms, figureHead, camera, startX: outsideFigureStartX, startZ: outsideFigureStartZ });
const raycaster = new THREE.Raycaster();
raycaster.near = 0.05;
raycaster.far = 3.2;
let currentTarget: typeof interactables[number] | null = null;
let drawerOpen = false;
let drawerAnimating = false;
const collision = createCollisionSystem(colliders, {
  minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55,
  // The playable map is a chain of connected rooms, not one giant rectangle.
  // These overlapping floor regions prevent walking through the empty space outside the walls.
  walkableRegions: [
    { minX: -3.55, maxX: 3.55, minZ: -3.8, maxZ: 3.55 },       // bedroom
    { minX: -1.45, maxX: 1.45, minZ: -16.0, maxZ: -3.55 },     // hallway
    { minX: 1.45, maxX: 7.75, minZ: -13.0, maxZ: -7.0 },       // archive
    { minX: 7.65, maxX: 12.45, minZ: -14.6, maxZ: -9.6 },     // maintenance annex
    { minX: -1.05, maxX: 1.05, minZ: -20.5, maxZ: -15.6 }     // exit vestibule
  ]
}, .28);
const playerMotor = createPlayerMotor(camera, collision.canOccupy);
function applyRoomVisualState() {
  applyRoomState(scene, state);
  audio.setRoomReturnLevel(state.roomReturnCount ?? 0);
  const drawer = scene.getObjectByName('desk-drawer');
  if (drawer && drawerOpen && !drawerAnimating) drawer.position.z = 0.66;
}

let storageWarningShown = false;
function save() {
  const saved = saveState(state);
  if (!saved && !storageWarningShown) {
    storageWarningShown = true;
    showMessage('저장 실패 · 브라우저 저장 공간을 사용할 수 없어 진행 상황이 보존되지 않을 수 있다.');
  } else if (saved) {
    storageWarningShown = false;
  }
}
function updateCampaignHud() {
  const progress = getMissionProgress(state.day, state.dayInspected);
  const labels: Record<string, string> = {
    photo: '사진', clock: '시계', note: '쪽지', mirror: '거울',
    'boarded-window': '창문', 'desk-drawer': '서랍', 'drawer-paper': '메모',
    'archive-recorder': '녹음기', 'archive-files': '기록철'
  };
  const coreCount = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files']
    .filter(id => state.inspected.includes(id)).length;
  ui.dayHud.textContent = 'DAY ' + String(state.day).padStart(2,'0') + ' / 10';
  const taskLabel = state.day === 10
    ? '핵심 흔적 ' + coreCount + '/8'
    : progress.done ? '오늘 임무 완료' : '할 일: ' + progress.missing.map(id => labels[id] ?? id).join(' · ');
  ui.missionHud.textContent = taskLabel + ' · ' + progress.complete + '/' + progress.required + ' · N 진행도';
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

const saveRecoveryNotice = consumeSaveRecoveryNotice();
if (saveRecoveryNotice === 'preserved') {
  showMessage('저장 데이터를 읽을 수 없어 새 진행을 시작했다. 이전 원본은 복구용으로 보관했다.');
} else if (saveRecoveryNotice === 'unavailable') {
  showMessage('저장 데이터를 읽을 수 없어 새 진행을 시작했다. 브라우저 저장 공간 문제로 원본 보관에는 실패했다.');
}
function handlePointerLockRequestFailure() {
  if (document.pointerLockElement === renderer.domElement || !gameActive || modal.getActive() !== 'none') return;
  keys.clear();
  locked = false;
  paused = true;
  openPanel(ui.pause);
  showMessage('마우스 잠금이 허용되지 않았다. 계속하려면 다시 시도하자.');
}
function requestGameplayPointerLock() {
  try {
    const request = renderer.domElement.requestPointerLock() as unknown as Promise<void> | void;
    if (request && typeof request.then === 'function') void request.catch(handlePointerLockRequestFailure);
  } catch {
    handlePointerLockRequestFailure();
  }
}
function modalName(panel: HTMLElement): Exclude<ActiveModal, 'none'> {
  const entry = Object.entries({ intro: ui.intro, inspect: ui.inspect, puzzle: ui.puzzle, sleep: ui.sleep, dialogue: ui.dialogue, notebook: ui.notebook, choice: ui.choice, pause: ui.pause, settings: ui.settings, story: ui.story }).find(([, element]) => element === panel);
  if (!entry) throw new Error('Unknown modal panel');
  return entry[0] as Exclude<ActiveModal, 'none'>;
}
function syncPanelAudio() {
  const active = modal.getActive();
  const audioPolicy = getPanelAudioPolicy(active, active === 'inspect' && currentTarget?.id === 'mirror');
  if (audioPolicy.muteEffects || audioPolicy.muteAmbient) {
    if (!panelAudioSnapshot) panelAudioSnapshot = { enabled: audio.getEnabled(), ambientEnabled: audio.getAmbientEnabled() };
    if (audioPolicy.muteEffects) audio.setEnabled(false);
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
    const mirrorEventStartedAt = performance.now();
    mirrorRevealAt = mirrorEventStartedAt + 2500;
    lastMajorEventAt = mirrorEventStartedAt;
    // The mirror is the primary first-clue scare; do not stack the corridor shadow on top.
    if (firstInspectionOmenPending && !firstInspectionOmenTriggered) {
      firstInspectionOmenPending = false;
      firstInspectionOmenTriggered = true;
    }
    mirrorSilhouette.visible = true;
  }
  if (target === 'inspect' && firstInspectionOmenPending && !firstInspectionOmenTriggered) {
    firstInspectionOmenPending = false;
    firstInspectionOmenTriggered = true;
    const now = performance.now();
    const appearance = getCorridorShadowAppearance({
      x: -0.35, z: -8.8, rotationY: 0.18, headRotationY: -0.25, durationMs: 1450, scale: 0.92
    });
    corridorShadow.position.set(appearance.x, 0, appearance.z);
    corridorShadow.rotation.y = appearance.rotationY;
    corridorShadowHead.rotation.y = appearance.headRotationY;
    corridorShadowArms.rotation.z = appearance.armSpread;
    corridorHeadTarget = appearance.headTarget;
    corridorShadow.scale.setScalar(appearance.scale);
    corridorShadow.visible = true;
    corridorReactionUntil = now + appearance.durationMs;
    lastMajorEventAt = now;
    audio.playDoorCreak(-0.6);
    audio.playTone(66, 0.42, -0.68, 'sine');
  }
}
function renderNotebook() {
  const labels: Record<string, string> = {
    photo: '낡은 사진', clock: '멈춘 시계', note: '접힌 쪽지', mirror: '흐릿한 거울',
    'boarded-window': '못 박힌 창문', 'desk-drawer': '책상 서랍',
    'drawer-paper': '서랍 속 메모', 'archive-recorder': '오래된 녹음기',
    'archive-files': '기록철'
  };
  const mission = getDailyMission(state.day);
  const progress = getMissionProgress(state.day, state.dayInspected);
  const coreIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const coreCount = coreIds.filter(id => state.inspected.includes(id)).length;
  ui.notebookProgress.textContent = `오늘 임무 ${progress.complete}/${progress.required} · 핵심 흔적 ${coreCount}/8`;
  const fill = document.querySelector<HTMLElement>('#notebook-progress-fill');
  if (fill) fill.style.width = `${Math.round(progress.complete / Math.max(1, progress.required) * 100)}%`;
  ui.notebookList.innerHTML = '';
  for (const id of mission.required) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = labels[id] ?? id;
    const status = document.createElement('strong');
    const complete = state.dayInspected.includes(id);
    status.textContent = complete ? '완료' : '남음';
    status.className = complete ? 'progress-done' : 'progress-pending';
    item.className = complete ? 'progress-item complete' : 'progress-item';
    item.append(label, status);
    ui.notebookList.append(item);
  }
  const baselineItem = document.createElement('li');
  baselineItem.className = 'progress-item notebook-baseline';
  const baselineLabel = document.createElement('span');
  baselineLabel.textContent = '기준 상태 · DAY 1 정상 규칙';
  const baselineStatus = document.createElement('strong');
  baselineStatus.textContent = '기록됨';
  baselineStatus.className = 'progress-done';
  baselineItem.append(baselineLabel, baselineStatus);
  ui.notebookList.append(baselineItem);
  const baselineRule = document.createElement('li');
  baselineRule.className = 'notebook-baseline-rule';
  baselineRule.textContent = '정상 규칙 · 주변음, 조명 깜빡임, 복도 정전, 방 복귀 변화는 기준 상태로 기록된다.';
  ui.notebookList.append(baselineRule);
  if (state.day >= 2) {
    const historyHeading = document.createElement('li');
    historyHeading.className = 'notebook-history-heading';
    historyHeading.textContent = '이상 보고 기록';
    ui.notebookList.append(historyHeading);
    const reportLabels: Record<AnomalyReportDecision, string> = { clear: '이상 없음', flagged: '이상 있음' };
    for (let day = 2; day <= Math.min(9, state.day); day += 1) {
      const report = getAnomalyReport(state.anomalyReports ?? [], day);
      const item = document.createElement('li');
      item.className = 'progress-item notebook-report';
      const label = document.createElement('span');
      label.textContent = `DAY ${String(day).padStart(2, '0')}`;
      const status = document.createElement('strong');
      status.textContent = report ? reportLabels[report] : '미기록';
      status.className = report ? 'progress-done' : 'progress-pending';
      item.append(label, status);
      ui.notebookList.append(item);
    }
  }
}
function toggleNotebook() {
  if (!gameActive || paused || inspecting || choosing || !['none', 'notebook'].includes(modal.getActive())) return;
  notebookOpen = modal.getActive() !== 'notebook';
  if (notebookOpen) { renderNotebook(); openPanel(ui.notebook); document.exitPointerLock(); }
  else { closePanel(ui.notebook); if (gameActive) requestGameplayPointerLock(); }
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
  const route = getInteractionRoute(target.action);
  if (route === 'choice') { openChoice(); return; }
  if (route === 'puzzle') { openPuzzle(); return; }
  if (route === 'sleep') { attemptSleep(); return; }
  inspecting = true; ui.inspectTitle.textContent = target.title;
  const isFirstCoreInspection = isFirstCoreClueInspection(target.id, state.inspected);
  const previousFirstCoreClue = getEndingHistory().slice(-1)[0]?.firstInspected;
  const dailyEvent = getDailyRoomEvent(state.day, target.id);
  const mirrorEvidenceCopy = target.id === 'mirror' ? getMirrorEvidenceCopy(state.inspected) : null;
  const inspectionCopy = mirrorEvidenceCopy ?? target.copy;
  ui.inspectCopy.textContent = dailyEvent ? `${inspectionCopy}\n\n${dailyEvent}` : inspectionCopy;
  if (isFirstCoreInspection && previousFirstCoreClue) {
    ui.inspectCopy.textContent += getNpcHabitChangeLine(previousFirstCoreClue, target.id);
  }
  openPanel(ui.inspect);
  state.inspectionCounts ??= {};
  state.inspectionCounts[target.id] = Math.min(100, (state.inspectionCounts[target.id] ?? 0) + 1);
  state.inspected = [...new Set([...state.inspected, target.id])];
  if (isFirstCoreInspection && getDailyAnomaly(state.day)?.id === 'corridor-shadow'
    && !isArchiveAmbientBlocked(camera.position.x, camera.position.z, state.day)) firstInspectionOmenPending = true;
  state.dayInspected = recordDailyInspection(state.dayInspected,target.id);
  applyRoomVisualState();
  if (target.id === 'desk-drawer') animateDrawer();
  save();
  updateCampaignHud();
  if (target.id === 'mirror' || target.id === 'archive-recorder' || target.id === 'archive-files') lightStressUntil = performance.now() + 1900;
  if (target.id === 'mirror') { mirrorRevealPending = canTriggerMirrorVisitor(state.day); mirrorSilhouette.visible = false; }
  const foundCount = getCoreClueCount(state.inspected, ['photo','clock','note','mirror','boarded-window']);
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
function hideAnomalyReport() {
  ui.anomalyReport.classList.add('hidden');
  for (const [decision, button] of [['clear', ui.anomalyClear], ['flagged', ui.anomalyFlagged]] as const) {
    button.textContent = ANOMALY_REPORT_LABELS[decision];
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  }
  ui.anomalyReportStatus.textContent = '';
}

function renderAnomalyReport() {
  const report = getAnomalyReport(state.anomalyReports ?? [], state.day);
  ui.anomalyReport.classList.remove('hidden');
  for (const [decision, button] of [['clear', ui.anomalyClear], ['flagged', ui.anomalyFlagged]] as const) {
    const selected = report === decision;
    button.textContent = selected ? `${ANOMALY_REPORT_LABELS[decision]} ✓` : ANOMALY_REPORT_LABELS[decision];
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  ui.anomalyReportStatus.textContent = report === 'clear'
    ? '이상 없음으로 기록했다.'
    : report === 'flagged'
      ? '이상 있음으로 기록했다.'
      : '오늘 본 것을 보고해야 잠들 수 있다.';
  ui.sleepAction.disabled = report === undefined;
}

function commitAnomalyReport(decision: AnomalyReportDecision) {
  if (modal.getActive() !== 'sleep' || !isAnomalyReportDay(state.day)) return;
  state.anomalyReports = setAnomalyReport(state.anomalyReports ?? [], state.day, decision);
  save();
  renderAnomalyReport();
}

function showDayBriefing() {
  hideAnomalyReport();
  const mission = getDailyMission(state.day);
  const progress = getMissionProgress(state.day, state.dayInspected);
  const clueNames: Record<string, string> = {
    photo:'사진', clock:'시계', note:'쪽지', mirror:'거울',
    'boarded-window':'창문', 'desk-drawer':'서랍', 'drawer-paper':'메모',
    'archive-recorder':'녹음기', 'archive-files':'기록철'
  };
  ui.sleepTitle.textContent = `DAY ${String(state.day).padStart(2,'0')} — ${mission.title}`;
  ui.sleepCopy.textContent = `${mission.story}\n\n오늘 할 일: ${mission.required.map(id => clueNames[id] ?? id).join(' · ')} (${progress.complete}/${progress.required})`;
  if (state.day === 1 && getCompletedRuns() > 0) {
    const returnMemory = getNpcPreviousRunMemory(getEndingHistory(), getCompletedRuns(), 0, [], 0, 0);
    if (returnMemory.line) ui.sleepCopy.textContent += `\n\n${returnMemory.line}`;
  }
  ui.dayChoices.innerHTML = '';
  const selectedValue = getMorningChoice(state.dailyChoices, state.day);
  const hasSelectedChoice = hasMorningChoice(state.dailyChoices, state.day);
  const addChoice = (label: string, value: 'trust'|'doubt') => {
    const button = document.createElement('button');
    const selected = selectedValue === value;
    button.textContent = selected ? `${label} ✓` : label;
    button.classList.toggle('secondary', value === 'doubt');
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.addEventListener('click', () => {
      const update = applyMorningChoice(state.dailyChoices, state.day, value, state.trust, state.doubt);
      if (!update.changed) return;
      state.dailyChoices = update.dailyChoices;
      state.trust = update.trust;
      state.doubt = update.doubt;
      save();
      applyRoomVisualState();
      for (const item of Array.from(ui.dayChoices.querySelectorAll('button'))) {
        const choiceButton = item as HTMLButtonElement;
        const isSelected = choiceButton === button;
        choiceButton.textContent = choiceButton.textContent!.replace(/ ✓$/, '') + (isSelected ? ' ✓' : '');
        choiceButton.classList.toggle('selected', isSelected);
        choiceButton.setAttribute('aria-pressed', String(isSelected));
      }
      ui.sleepAction.disabled = false;
    });
    ui.dayChoices.append(button);
  };
  addChoice(mission.choiceA, 'trust');
  addChoice(mission.choiceB, 'doubt');
  ui.sleepAction.textContent = '오늘을 시작한다';
  ui.sleepAction.disabled = !hasSelectedChoice;
  ui.sleepAction.onclick = () => {
    if (!state.dailyChoices.some(item => item.startsWith(`${state.day}:`))) return;
    state.morningBriefed = true;
    save();
    closePanel(ui.sleep);
    requestGameplayPointerLock();
    showMessage(`DAY ${state.day} · 오늘 할 일을 확인하자.`);
  };
  openPanel(ui.sleep);
  document.exitPointerLock();
}
function attemptSleep() {
  document.exitPointerLock();
  openPanel(ui.sleep);
  ui.dayChoices.innerHTML='';
  hideAnomalyReport();
  const sleepGate = getSleepGate(state.day, state.dayInspected);
  if(sleepGate.kind === 'final-day'){
    ui.sleepTitle.textContent='마지막 날은 잠들 수 없다';
    ui.sleepCopy.textContent='여덟 가지 핵심 흔적을 확인하고 복도 끝의 문으로 가자.';
    ui.sleepAction.textContent='문으로 향한다';
    ui.sleepAction.disabled=false;
    ui.sleepAction.onclick=()=>{closePanel(ui.sleep);showMessage('마지막 기록을 완성하고 복도 끝의 문으로 가자.');requestGameplayPointerLock();};
    return;
  }
  const mission=getDailyMission(state.day);
  if(sleepGate.kind === 'incomplete'){
    ui.sleepTitle.textContent='오늘의 임무가 끝나지 않았다';
    const labels: Record<string, string> = { photo:'사진', clock:'시계', note:'쪽지', mirror:'거울', 'boarded-window':'창문', 'desk-drawer':'서랍', 'drawer-paper':'메모', 'archive-recorder':'녹음기', 'archive-files':'기록철' };
    ui.sleepCopy.textContent = `남은 조사: ${sleepGate.missing.map(id => labels[id] ?? id).join(' · ')}\n진행도 ${sleepGate.complete}/${sleepGate.required}`;
    ui.sleepAction.textContent='계속 조사하기';
    ui.sleepAction.disabled=false;
    ui.sleepAction.onclick=()=>{closePanel(ui.sleep);requestGameplayPointerLock();};
    return;
  }
  ui.sleepTitle.textContent=`DAY ${state.day} 완료`;
  const reportRequired = isAnomalyReportDay(state.day);
  ui.sleepCopy.textContent = reportRequired
    ? '임무 완료. 오늘 본 것을 보고한 뒤 잠들면 다음 날이 시작된다.'
    : '임무 완료. 잠들면 다음 날이 시작된다.';
  ui.sleepAction.textContent='잠들기';
  if (reportRequired) renderAnomalyReport();
  else ui.sleepAction.disabled=false;
  ui.sleepAction.onclick=()=>{
    if (reportRequired && !getAnomalyReport(state.anomalyReports ?? [], state.day)) return;
    Object.assign(state, getAdvancedDayState(state.day));
    state.roomReturnCount = 0;
    hasLeftBedroom = false;
    roomReturnTrackingDay = state.day;
    resetDriftingProps();
    applyRoomVisualState();
    state.dayInspected=[];
    state.morningBriefed=false;
    save();
    showDayBriefing();
  };
}

if (import.meta.env.MODE === 'e2e') {
  const testWindow = window as Window & {
    __THE_LAST_CHOICE_TEST__?: {
      inspect: (id: string) => void;
      aimAtInteractable: (id: string) => string | null;
      facePoint: (x: number, z: number) => void;
      targetDiagnostics: (id: string) => { camera: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; targetHit: { name: string; distance: number; owner: string | null } | null; requestedHit: { name: string; distance: number } | null; sceneHit: { name: string; distance: number; owner: string | null } | null };
      attemptSleep: () => void;
      snapshot: () => StoryState;
      playerState: () => { x: number; y: number; z: number; yaw: number; pitch: number; locked: boolean; targetId: string | null };
      interactablePosition: (id: string) => { x: number; y: number; z: number } | null;
      anomalyDiagnostics: () => {
        reports: string[];
        carryover: import('./anomaly.ts').AnomalyId | null;
        falseAlarmCount: number;
        mirrorSilhouetteVisible: boolean;
        corridorShadowVisible: boolean;
        corridorFalseDoorVisible: boolean;
        archivePresenceVisible: boolean;
        archiveLightIntensity: number;
        safeZoneState: import('./safe-zone.ts').ArchiveSafeZoneState;
        inArchiveSafeZone: boolean;
        safeZoneCalm: boolean;
      };
    };
  };
  testWindow.__THE_LAST_CHOICE_TEST__ = {
    inspect: (id) => {
      const target = interactables.find(item => item.id === id);
      if (!target) throw new Error(`Unknown test interactable: ${id}`);
      inspect(target);
    },
    aimAtInteractable: (id) => {
      const target = interactables.find(item => item.id === id);
      if (!target) throw new Error(`Unknown test interactable: ${id}`);
      const position = target.mesh.getWorldPosition(new THREE.Vector3());
      camera.lookAt(position);
      camera.updateMatrixWorld(true);
      updateTarget(performance.now(), true);
      return currentTarget?.id ?? null;
    },
    facePoint: (x, z) => {
      camera.lookAt(x, camera.position.y, z);
      camera.updateMatrixWorld(true);
    },
    targetDiagnostics: (id) => {
      const target = interactables.find(item => item.id === id);
      if (!target) throw new Error(`Unknown test interactable: ${id}`);
      camera.updateMatrixWorld(true);
      raycaster.setFromCamera(centerScreen, camera);
      const targetHit = raycaster.intersectObjects(targetRaycastObjects, true)[0];
      const requestedObjects = [target.mesh, ...(target.hitObjects ?? [])];
      const requestedHit = raycaster.intersectObjects(requestedObjects, true)[0];
      const sceneHit = raycaster.intersectObjects(scene.children, true)[0];
      const ownerId = (object: THREE.Object3D | undefined) => object ? findInteractableAncestor(object, interactables)?.id ?? null : null;
      const targetPosition = target.mesh.getWorldPosition(new THREE.Vector3());
      return {
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        target: { x: targetPosition.x, y: targetPosition.y, z: targetPosition.z },
        targetHit: targetHit ? { name: targetHit.object.name, distance: targetHit.distance, owner: ownerId(targetHit.object) } : null,
        requestedHit: requestedHit ? { name: requestedHit.object.name, distance: requestedHit.distance } : null,
        sceneHit: sceneHit ? { name: sceneHit.object.name, distance: sceneHit.distance, owner: ownerId(sceneHit.object) } : null
      };
    },
    attemptSleep,
    snapshot: () => JSON.parse(JSON.stringify(state)) as StoryState,
    playerState: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: camera.rotation.y, pitch: camera.rotation.x, locked, targetId: currentTarget?.id ?? null }),
    interactablePosition: (id) => {
      const target = interactables.find(item => item.id === id);
      if (!target) return null;
      const position = target.mesh.getWorldPosition(new THREE.Vector3());
      return { x: position.x, y: position.y, z: position.z };
    },
    anomalyDiagnostics: () => {
      const reports = [...(state.anomalyReports ?? [])];
      const aftermath = getAnomalyAftermath(reports, state.day);
      const safeZoneState = getArchiveSafeZoneState(state.day);
      const inArchive = isInArchiveSafeZone(camera.position.x, camera.position.z);
      return {
        reports,
        carryover: aftermath.carryover,
        falseAlarmCount: aftermath.falseAlarmCount,
        mirrorSilhouetteVisible: mirrorSilhouette.visible,
        corridorShadowVisible: corridorShadow.visible,
        corridorFalseDoorVisible: corridorFalseDoor.visible,
        archivePresenceVisible: archivePresence.visible,
        archiveLightIntensity: archiveLight.intensity,
        safeZoneState,
        inArchiveSafeZone: inArchive,
        safeZoneCalm: inArchive && safeZoneState !== 'unprotected'
      };
    }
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
      window.setTimeout(() => beginDialogue(), 650);
    }
  };
  requestAnimationFrame(animateDoor);
}
function submitPuzzle() {
  if (isCorrectPuzzleCode(ui.puzzleCode.value)) {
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
  // The visitor's silhouette quietly reflects the accumulated relationship.
  // The visitor's distance and posture respond to the relationship, with a smooth in-scene transition.
  const emotionalPose = getNpcEmotionalPose(state.trust, state.doubt, state.dailyChoices, state.inspectionCounts ?? {}, state.inspected);
  npcController.setMood({
    x: outsideFigureStartX + (memory.pose === 'open' ? -0.18 : memory.pose === 'guarded' ? 0.22 : 0),
    z: outsideFigureStartZ + (memory.pose === 'open' ? -0.38 : memory.pose === 'guarded' ? 0.28 : 0) + emotionalPose.distance,
    bodyTilt: (memory.pose === 'open' ? -0.045 : memory.pose === 'guarded' ? 0.065 : 0) + emotionalPose.bodyLean,
    armTilt: (memory.pose === 'open' ? 0.18 : memory.pose === 'guarded' ? -0.12 : 0) + emotionalPose.armAngle,
    headYaw: (memory.pose === 'open' ? -0.16 : memory.pose === 'guarded' ? 0.42 : 0.08) + emotionalPose.headYaw,
    headTilt: (memory.pose === 'guarded' ? -0.12 : 0) + emotionalPose.headTilt
  });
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
  const history = state.storyDialogueHistory ?? [];
  const dialogueBranch = getNpcDialogueBranch(state, step);
  const replyMemory = getNpcReplyMemory(history, state.trust, state.doubt, state.dailyChoices, state.inspected, step);
  const repetitionMemory = getNpcRepetitionMemory(history, step, state.inspected);
  const previousRunMemory = getNpcPreviousRunMemory(getEndingHistory(), getCompletedRuns(), step, state.inspected, state.trust, state.doubt);
  const consistencyMemory = getNpcConsistencyMemory(state.dailyChoices, history, step);
  const habitMemory = getNpcHabitMemory(state.inspectionCounts ?? {}, state.inspected);
  const lastChoice = [...history].reverse().find(item => item.startsWith(`${step - 1}:`))?.split(':')[1];
  const claimLine = lastChoice === 'claim-files' || lastChoice === 'claim-first-photo' ? replyMemory.line : '';
  const memoryLine = step === 0
    ? memory.evidenceLine
    : previousRunMemory.line || repetitionMemory.line
    || (step === 1 ? habitMemory.line : '')
    || consistencyMemory.line
    || (!claimLine ? replyMemory.line : '');
  const coreMemoryLine = step === 0 ? memory.openingLine : step === 1 ? memory.recordLine : memory.finalLine;
  body = composeNpcDialogueBody({
    baseBody: body,
    branchLine: dialogueBranch.line,
    memoryLines: [coreMemoryLine, claimLine, memoryLine]
  });
  options = options.map((option, index) => ({ ...option, label: dialogueBranch.optionLabels[index] ?? option.label }));
  ui.storyTitle.textContent=speaker;
  ui.storyCopy.textContent=body;
  const finish=(finalChoice:'truth-final'|'trust'|'stay')=>{
    const result=evaluateEnding(state,finalChoice);
    const ending=result.ending;
    npcController.clearMood();
    state.ending=ending;
    state.finalConversationStarted=false;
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
    // Each ending changes the room's final lighting and sets the visitor's base position.
    let endingFigureX = outsideFigureStartX;
    let endingFigureZ = outsideFigureStartZ;
    let endingHeadYaw = 0;
    if(ending==='truth'){
      scene.background = new THREE.Color(0x555448);
      scene.fog = new THREE.FogExp2(0x777363,0.009);
      lamp.color.setHex(0xffd7a0); lamp.intensity=16;
      ceilingLamp.color.setHex(0xffd9a8); ceilingLamp.intensity=8;
      hallwayLight.color.setHex(0xffe4bd); hallwayLight.intensity=8;
      endingFigureX=2.5; endingFigureZ=outsideFigureStartZ-0.7;
      endingHeadYaw=0;
    } else if(ending==='stay'){
      scene.background = new THREE.Color(0x030406);
      scene.fog = new THREE.FogExp2(0x090b10,0.045);
      lamp.intensity=2; ceilingLamp.intensity=1.2; hallwayLight.intensity=.25;
      endingFigureX=1.05; endingFigureZ=outsideFigureStartZ+0.35;
      endingHeadYaw=.55;
    } else {
      scene.background = new THREE.Color(0x252c38);
      scene.fog = new THREE.FogExp2(0x252c38,0.012);
      lamp.color.setHex(0xaebbd0); lamp.intensity=5;
      ceilingLamp.intensity=2; hallwayLight.color.setHex(0xb7c7dc); hallwayLight.intensity=9;
      endingFigureZ=outsideFigureStartZ-1.8;
      endingHeadYaw=Math.PI*.45;
    }
    // The final visitor blocking and posture now reflect the evidence the player actually connected.
    outsideFigure.position.x = endingFigureX + finalScene.xOffset;
    outsideFigure.position.z = endingFigureZ + finalScene.zOffset;
    outsideFigure.rotation.y = finalScene.key === 'exposed' ? -0.3 : finalScene.key === 'contradiction' ? 0.24 : outsideFigure.rotation.y;
    figureHead.rotation.y = endingHeadYaw + finalScene.headYaw;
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
      npcController.adjustMood({
        headYaw: response.headYawOffset,
        headTilt: response.headTilt,
        bodyTilt: response.bodyLean
      });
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
function beginStory(){state.storyStep=0;state.finalConversationStarted=state.day===10;save();openPanel(ui.story);renderStory();document.exitPointerLock();}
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
function updateTarget(time: number, force = false) {
  if (!force && !isRefreshDue(time, nextTargetRefreshAt)) return;
  nextTargetRefreshAt = time + TARGET_REFRESH_INTERVAL_MS;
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
    currentTarget = candidate && !blocked && isWithinInteractionRange(targetHit.distance) ? candidate : null;
  }
  if (isRefreshDue(time, nextHudRefreshAt)) {
    updateCampaignHud();
    nextHudRefreshAt = time + HUD_REFRESH_INTERVAL_MS;
  }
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
  const tickStartedAt = performanceMonitor.enabled ? performance.now() : 0;
  const dt = Math.min((time - lastTime) / 1000 || 0, .04); lastTime = time;
  if (gameActive && locked && modal.getActive() === 'none' && !paused && !inspecting && !choosing && time > cinematicUntil) {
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
      if (state.day === 5) {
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
      // Fingerprints stay faint until the player's light falls on them at close range.
      for (const mark of memoryTraceMarks) {
        if (!mark.visible) continue;
        mark.getWorldPosition(propWorldPosition);
        propToCamera.subVectors(propWorldPosition, camera.position);
        const distance = propToCamera.length();
        const lit = distance < 2.8 && distance > 0.001
          && propViewDirection.dot(propToCamera.multiplyScalar(1 / distance)) > 0.86;
        const opacity = lit ? 0.5 : 0.16;
        mark.traverse(child => {
          const material = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (material && material.transparent) material.opacity = opacity;
        });
      }
    }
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
    if (actuallyMoved || camera.position.z <= -4.8) {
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
    updateTarget(time);
  } else {
    nextDistantFootstepAt = 0;
    const pressed = ['KeyW','KeyA','KeyS','KeyD'].filter(code => keys.has(code)).map(code => code.slice(3)).join('');
    if (import.meta.env.DEV) ui.debug.textContent = `입력: ${pressed || '없음'} | 상태: ${!gameActive ? '시작 전' : paused ? '일시정지' : inspecting ? '조사 중' : choosing ? '선택 중' : '이동 대기'}`;
  }
  // Narrow the field of view during inspection and decisions, then ease back to normal.
  const storyVisible = modal.getActive() === 'story';
  npcController.updateMood(
    dt,
    time,
    storyVisible,
    state.inspected.includes('archive-recorder') || state.inspected.includes('archive-files')
  );
  const panelOpen = gameActive && modal.getActive() !== 'none';
  const anomalyAftermath = getAnomalyAftermath(state.anomalyReports ?? [], state.day);
  const carryoverAnomaly = anomalyAftermath.carryover;
  const falseAlarmCount = anomalyAftermath.falseAlarmCount;
  const archiveSafeZoneState = getArchiveSafeZoneState(state.day);
  const inArchiveSafeZone = isInArchiveSafeZone(camera.position.x, camera.position.z);
  const safeZoneCalm = inArchiveSafeZone && archiveSafeZoneState !== 'unprotected';
  const pressureActive = !panelOpen && (inspecting || choosing || !ui.puzzle.classList.contains('hidden') || storyVisible);
  const roomReturnLevel = Math.max(0, Math.min(8, Math.floor(state.roomReturnCount ?? 0)));
  const targetFov = getEnvironmentFrameState({ day: state.day, environmentStage, time, lightStressUntil, hallwayFlickerStartedAt, hallwayBlackoutPending, hallwayBlackout, choiceDarkness, omenLightUntil, panelBlend: panelLightingBlend, pressureActive, baseFov: gameSettings.fov, roomReturnLevel }).targetFov;
  const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, getFrameRateIndependentBlend(dt, 3.2));
  if (Math.abs(nextFov - camera.fov) > 0.01) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
  $('#vignette').classList.toggle('pressure', pressureActive);

  // When the player turns away from the end of the corridor, its light stays off.
  if (!hallwayBlackoutPending && !hallwayBlackout && !safeZoneCalm && camera.position.z < -5.2) {
    camera.getWorldDirection(viewDirection);
    door.getWorldPosition(doorWorldPosition);
    doorDirection.subVectors(doorWorldPosition, camera.position).normalize();
    if (shouldBeginHallwayBlackout({
      hallwayBlackoutPending,
      hallwayBlackout,
      playerZ: camera.position.z,
      facingDot: viewDirection.dot(doorDirection)
    })) {
      hallwayBlackoutPending = true;
      hallwayFlickerStartedAt = time;
      audio.playTone(110, .34, .18, 'sine');
    }
  }

  // The corridor presence watches and reacts to the player's choices, but never chases.
  if (canStartCorridorReaction({ panelOpen, day: state.day, reactionDay: corridorReactionDay, playerZ: camera.position.z, time, lastMajorEventAt })) {
    const inspectionCounts = state.inspectionCounts ?? {};
    const repeatedInspectionCount = Object.values(inspectionCounts).reduce((sum, count) => sum + Math.max(0, count - 1), 0);
    const repeatedInspectionTarget = Object.entries(inspectionCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
    const reaction = getCorridorReaction(
      state.day,
      state.dayInspected.length,
      state.trust,
      state.doubt,
      state.inspected.includes('desk-drawer'),
      { repeatedInspectionCount, repeatedInspectionTarget, archiveEvidenceKnown: state.inspected.includes('archive-recorder') }
    );
    if (reaction) {
      corridorReactionDay = state.day;
      lastMajorEventAt = time;
      const appearance = getCorridorShadowAppearance({
        x: reaction.x, z: reaction.z, rotationY: reaction.rotationY,
        armSpread: reaction.armSpread, headTarget: reaction.headTurn,
        durationMs: reaction.durationMs, scale: 0.92
      });
      corridorShadow.position.set(appearance.x, 0, appearance.z);
      corridorShadow.rotation.y = appearance.rotationY;
      corridorShadowHead.rotation.y = appearance.headRotationY;
      corridorShadowArms.rotation.z = appearance.armSpread;
      corridorHeadTarget = appearance.headTarget;
      corridorShadow.scale.setScalar(appearance.scale);
      corridorShadow.visible = true;
      corridorReactionUntil = time + appearance.durationMs;
      audio.playTone(64 + Math.min(18, state.day * 1.5), .42, .55, 'sine');
    }
  }
  if (corridorShadow.visible) {
    const shadowFrame = getCorridorShadowFrame({
      time,
      reactionUntil: corridorReactionUntil,
      deltaSeconds: dt,
      scale: corridorShadow.scale.x,
      headRotationY: corridorShadowHead.rotation.y,
      headTarget: corridorHeadTarget
    });
    corridorShadow.scale.setScalar(shadowFrame.scale);
    corridorShadowHead.rotation.y = shadowFrame.headRotationY;
    if (shadowFrame.expired) {
      corridorShadow.visible = false;
      corridorShadowArms.rotation.z = 0;
      corridorShadow.rotation.y = 0;
      corridorHeadTarget = 0;
      corridorReactionUntil = 0;
    }
  }
  if (carryoverAnomaly === 'corridor-shadow' && corridorReactionUntil <= time) {
    corridorShadow.position.set(0.42, 0, -7.35);
    corridorShadow.rotation.y = -0.35;
    corridorShadowHead.rotation.y = 0.6;
    corridorShadowArms.rotation.z = 0.12;
    corridorShadow.scale.setScalar(0.98);
    corridorShadow.visible = true;
    corridorHeadTarget = 0;
    corridorReactionUntil = 0;
  }

  // A brief impossible doorway appears only on the scheduled DAY 6 anomaly.
  // It never blocks the player; looking directly at it does not trigger a forced scare.
  if (canStartFalseDoorEvent({ panelOpen, day: state.day, falseDoorDay, playerX: camera.position.x, playerZ: camera.position.z, time, lastMajorEventAt })) {
    falseDoorDay = state.day;
    lastMajorEventAt = time;
    corridorFalseDoor.visible = true;
    falseDoorUntil = time + 2200;
    audio.playDoorCreak(-0.82);
  }
  if (corridorFalseDoor.visible && time >= falseDoorUntil) {
    corridorFalseDoor.visible = false;
  }
  if (carryoverAnomaly === 'false-door' && falseDoorUntil <= time) {
    corridorFalseDoor.visible = true;
    falseDoorUntil = Number.POSITIVE_INFINITY;
  } else if (carryoverAnomaly !== 'false-door' && !Number.isFinite(falseDoorUntil)) {
    corridorFalseDoor.visible = false;
    falseDoorUntil = 0;
  }

  if (canStartArchivePresenceEvent({ panelOpen, day: state.day, archiveEventDay, archiveEvidenceKnown: state.inspected.includes('archive-recorder'), playerX: camera.position.x, playerZ: camera.position.z, time, lastMajorEventAt })) {
    archiveEventDay = state.day;
    lastMajorEventAt = time;
    archivePresence.visible = true;
    archivePresenceUntil = time + 1450;
    audio.playTone(68, .7, .25, 'sine');
    audio.playDoorCreak(0.82);
  }
  if (archivePresence.visible && time >= archivePresenceUntil) archivePresence.visible = false;
  if (carryoverAnomaly === 'archive-presence') archivePresence.visible = inArchiveSafeZone;

  // The mirror's delayed visitor is visible only while directly facing the glass.
  if (!panelOpen && mirrorEventTriggered && time < mirrorRevealAt) {
    mirrorXHistory.push({ time, x: camera.position.x });
    while (mirrorXHistory.length > 0 && mirrorXHistory[0].time < time - 1100) mirrorXHistory.shift();
    camera.getWorldDirection(viewDirection);
    const mirrorFrame = getMirrorEventFrame({
      time, cameraX: camera.position.x, cameraY: camera.position.y, cameraZ: camera.position.z,
      directionX: viewDirection.x, directionY: viewDirection.y, directionZ: viewDirection.z,
      history: mirrorXHistory
    });
    mirrorSilhouette.position.x = THREE.MathUtils.lerp(mirrorSilhouette.position.x, mirrorFrame.targetX, getFrameRateIndependentBlend(dt, 7));
    mirrorSilhouette.visible = mirrorFrame.visible;
  } else if (!panelOpen && mirrorEventTriggered && time >= mirrorRevealAt) {
    mirrorSilhouette.visible = false;
    mirrorEventTriggered = false;
    mirrorRevealAt = Number.POSITIVE_INFINITY;
    mirrorXHistory.length = 0;
    if (!mirrorEndTonePlayed) { audio.playTone(46, .32, 0, 'sawtooth'); mirrorEndTonePlayed = true; }
  }
  if (!mirrorEventTriggered) {
    if (carryoverAnomaly === 'mirror') {
      mirrorSilhouette.position.x = 2.55;
      mirrorSilhouette.visible = true;
    } else if (!panelOpen) {
      mirrorSilhouette.visible = false;
    }
  }
  if (canPlayClockTick({ gameActive, paused, modalOpen: modal.getActive() !== 'none', time, nextAt: nextClockTickAt, inSafeZone: safeZoneCalm })) {
    const clockCue = getClockTickCue({ gameActive, paused, modalOpen: false, time, nextAt: nextClockTickAt, environmentStage, randomValue: Math.random(), inSafeZone: safeZoneCalm });
    if (clockCue) {
      audio.playTick(clockCue.strength);
      nextClockTickAt = clockCue.nextAt;
    }
  }
  const atmosphere = getDayAtmosphere(state.day);
  const blackoutElapsed = time - hallwayFlickerStartedAt;
  if (hallwayBlackoutPending && blackoutElapsed >= 1120) {
    hallwayBlackoutPending = false;
    hallwayBlackout = true;
    audio.playTone(72, .48, .22, 'sine');
  }
  panelLightingBlend = THREE.MathUtils.lerp(panelLightingBlend, panelOpen ? 1 : 0, getFrameRateIndependentBlend(dt, 3.8));
  const environment = getEnvironmentFrameState({
    day: state.day, environmentStage, time, lightStressUntil,
    hallwayFlickerStartedAt, hallwayBlackoutPending, hallwayBlackout, choiceDarkness,
    omenLightUntil, panelBlend: panelLightingBlend, pressureActive,
    baseFov: gameSettings.fov, roomReturnLevel
  });
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, environment.targetFog, getFrameRateIndependentBlend(dt, .65));
  }
  playerLight.angle = environment.playerLightAngle;
  playerLight.intensity = environment.playerLightIntensity;
  playerLight.visible = true;
  lamp.intensity = environment.lampIntensity;
  ceilingLamp.intensity = environment.ceilingLampIntensity;
  roomFillLight.intensity = 0.16;
  hallwayLight.intensity = environment.hallwayLightIntensity;
  archiveLight.intensity = carryoverAnomaly === 'archive-presence' ? 0.85 : 1.45;

  // DAY 10 drains the room into a pale, desaturated tone without a rapid flash.
  playerLight.color.setHex(atmosphere.playerLightColor);
  lamp.color.setHex(atmosphere.roomLightColor);
  ceilingLamp.color.setHex(atmosphere.roomLightColor);
  roomFillLight.color.setHex(atmosphere.band === 'calm' ? 0xc3c9d2 : atmosphere.band === 'cold' ? 0xb9c4d4 : 0xaeb9cc);
  const ambientGate = { gameActive, locked, paused, modalOpen: modal.getActive() !== 'none', storyVisible,
    corridorShadowVisible: corridorShadow.visible, archivePresenceVisible: archivePresence.visible,
    falseDoorVisible: corridorFalseDoor.visible, mirrorEventActive: mirrorEventTriggered,
    inSafeZone: safeZoneCalm, time, nextAt: nextOmenAt };
  const ambientEvent = getAmbientHorrorEvent({ ...ambientGate, randomValue: Math.random(), delayRandomValue: Math.random() });
  if (ambientEvent) {
    if (ambientEvent.kind === 'light-dim') {
      omenLightUntil = time + ambientEvent.durationMs;
    } else if (ambientEvent.kind === 'low-tone') {
      audio.playTone(180, .58, Math.random() < .5 ? -.8 : .8, 'sine');
    } else {
      audio.playFootstepEcho(Math.random() < .5 ? -.82 : .82);
    }
    nextOmenAt = ambientEvent.nextAt;
    if (falseAlarmCount > 0) nextOmenAt = Math.max(time + 20000, nextOmenAt - Math.min(12000, falseAlarmCount * 3000));
  }
  if (time - lastRender >= TARGET_FRAME_MS) {
    const updateMs = performanceMonitor.enabled ? performance.now() - tickStartedAt : 0;
    const renderStartedAt = performanceMonitor.enabled ? performance.now() : 0;
    renderer.render(scene, camera);
    if (performanceMonitor.enabled) {
      performanceMonitor.recordFrame({
        timestamp: time,
        updateMs,
        renderSubmitMs: performance.now() - renderStartedAt,
        renderStats: renderer.info.render,
      });
    }
    lastRender = time;
  }
}
requestAnimationFrame(tick);

ui.start.addEventListener('click', () => {
  if (gameActive || modal.getActive() !== 'intro') return;
  gameActive = true;
  paused = false;
  closePanel(ui.intro);
  audio.resumeFromGesture();
  audio.startAmbient();
  nextClockTickAt = performance.now() + getClockTickDelay(environmentStage, Math.random());
  nextOmenAt = performance.now() + getAmbientOmenDelay(Math.random());
  const falseAlarmCount = getFalseAlarmCount(state.anomalyReports ?? []);
  if (falseAlarmCount > 0) nextOmenAt = Math.max(performance.now() + 20000, nextOmenAt - Math.min(12000, falseAlarmCount * 3000));
  if (state.ending !== null) {
    state = createInitialState();
    save();
    storyStep = 0;
    resetDriftingProps();
    applyRoomVisualState();
  }
  if (shouldResumeFinalConversation(state)) {
    openPanel(ui.story);
    renderStory();
    document.exitPointerLock();
    return;
  }
  if (!state.morningBriefed) showDayBriefing();
  else requestGameplayPointerLock();
});
ui.notebookClose.addEventListener('click', toggleNotebook);
ui.anomalyClear.addEventListener('click', () => commitAnomalyReport('clear'));
ui.anomalyFlagged.addEventListener('click', () => commitAnomalyReport('flagged'));
ui.closeInspect.addEventListener('click', () => { inspecting = false; closePanel(ui.inspect); requestGameplayPointerLock(); });
ui.chooseHelp.addEventListener('click', () => choose('help'));
ui.chooseLeave.addEventListener('click', () => choose('leave'));
ui.puzzleSubmit.addEventListener('click', submitPuzzle);
ui.dialogueNext.addEventListener('click', advanceDialogue);
ui.dialogue.addEventListener('keydown', event => { if (event.key === 'Enter' || event.code === 'Space') { event.preventDefault(); advanceDialogue(); } });
ui.puzzleCode.addEventListener('keydown', event => { if (event.key === 'Enter') submitPuzzle(); });
ui.puzzleClose.addEventListener('click', () => { closePanel(ui.puzzle); requestGameplayPointerLock(); });
ui.resume.addEventListener('click', () => {
  paused = false;
  closePanel(ui.pause);
  // The resume button click is a user gesture; resume now instead of waiting for the next gameplay input.
  audio.resumeFromGesture();
  requestGameplayPointerLock();
});
ui.settingsOpen.addEventListener('click', () => { syncSettingsUI(); openPanel(ui.settings); });
ui.settingsBack.addEventListener('click', () => { closePanel(ui.settings); openPanel(ui.pause); });
ui.settingsQuality.addEventListener('change', () => commitGameSettings({ quality: ui.settingsQuality.value === 'balanced' ? 'balanced' : 'performance' }));
ui.settingsSensitivity.addEventListener('input', () => commitGameSettings({ mouseSensitivity: Number(ui.settingsSensitivity.value) }));
ui.settingsFov.addEventListener('input', () => commitGameSettings({ fov: Number(ui.settingsFov.value) }));
syncSettingsUI();
applyGameSettings();
registerGameInput({
  canvas: renderer.domElement,
  camera,
  keys,
  pitchLimit: PITCH_LIMIT,
  getState: () => ({ locked, gameActive, paused, inspecting, choosing }),
  setLocked: value => { locked = value; },
  requestPointerLock: requestGameplayPointerLock,
  getCurrentTarget: () => currentTarget,
  refreshCurrentTarget: () => {
    // Fast mouse turns change rotation before the next render updates the world matrix.
    camera.updateMatrixWorld(true);
    updateTarget(performance.now(), true);
  },
  getMouseSensitivity: () => mouseSensitivity,
  getActiveModal: () => modal.getActive(),
  hasBlockingPanelOpen: () => modal.getActive() !== 'none',
  consumeIgnoreNextMouseDelta: () => {
    if (!ignoreNextMouseDelta) return false;
    ignoreNextMouseDelta = false;
    return true;
  },
  setIgnoreNextMouseDelta: value => { ignoreNextMouseDelta = value; },
  onInspect: inspect,
  onToggleNotebook: toggleNotebook,
  onPause: () => { paused = true; openPanel(ui.pause); },
  onResumeFromPointerLock: () => { paused = false; closePanel(ui.pause); },
  onCloseNotebook: () => { notebookOpen = false; closePanel(ui.notebook); },
  onResetClock: () => { lastTime = performance.now(); },
  onMouseDebug: value => { mouseDebug = value; }
});
// Browsers may suspend Web Audio after a tab is backgrounded. Resume only inside a real user gesture.
const resumeAudioFromUserGesture = () => {
  if (gameActive && !paused) audio.resumeFromGesture();
};
window.addEventListener('pointerdown', resumeAudioFromUserGesture, true);
window.addEventListener('keydown', resumeAudioFromUserGesture, true);
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  applyGameSettings();
});
if (state.choice) showMessage(state.choice === 'help' ? '기록된 선택: 문을 열었다.' : '기록된 선택: 돌아섰다.');
