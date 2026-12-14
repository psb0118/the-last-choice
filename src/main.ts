import * as THREE from 'three';
import './style.css';
import { loadState, saveState, getCompletedRuns, recordCompletedRun, createInitialState, type StoryState } from './state';
import { createModalController, type ActiveModal } from './ui';
import { createBox, createPointLight } from './world';

const app = document.querySelector<HTMLDivElement>('#app')!;
const debugMarkup = import.meta.env.DEV ? '<div id="debug" aria-live="off">입력 확인 대기 중</div>' : '';
app.innerHTML = `
  <div id="game">
    <div id="vignette"></div>
    <div id="topline"><span>THE LAST CHOICE</span><span>CHAPTER 01 — AWAKENING</span></div>
    <div id="crosshair"></div>
    <div id="prompt"></div>
    <div id="message" aria-live="polite"></div>
    ${debugMarkup}
    <div id="intro" class="panel">
      <p class="eyebrow">A PSYCHOLOGICAL HORROR EXPERIENCE</p>
      <h1>THE LAST<br><em>CHOICE</em></h1>
      <p class="intro-copy">모든 선택에는 흔적이 남는다.</p>
      <button id="start">게임 시작</button>
      <p class="controls">WASD 이동 <span>·</span> 마우스 시점 <span>·</span> E 조사 <span>·</span> ESC 메뉴</p>
    </div>
    <div id="inspect" class="panel hidden"><p class="eyebrow">OBSERVATION</p><h2 id="inspect-title"></h2><p id="inspect-copy"></p><button id="close-inspect">닫기</button></div>
    <div id="puzzle" class="panel hidden"><p class="eyebrow">OBSERVATION / LOCK</p><h2>세 자리 숫자를 입력하라</h2><p>방에서 찾은 단서를 조합해 문을 열어야 한다.</p><input id="puzzle-code" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="___" /><p id="puzzle-feedback" aria-live="polite"></p><div class="choice-buttons"><button id="puzzle-submit">확인</button><button id="puzzle-close" class="secondary">돌아가기</button></div></div>
    <div id="sleep" class="panel hidden"><p class="eyebrow">NIGHT CHECK</p><h2 id="sleep-title"></h2><p id="sleep-copy"></p><button id="sleep-action">잠들기</button></div>
    <div id="dialogue" class="panel hidden"><p class="eyebrow">A VOICE OUTSIDE</p><h2 id="dialogue-speaker">문밖의 사람</h2><p id="dialogue-copy" aria-live="polite"></p><button id="dialogue-next">다음</button></div>
    <div id="notebook" class="panel hidden"><p class="eyebrow">FIELD NOTES</p><h2>조사 수첩</h2><p id="notebook-progress">아직 기록된 단서가 없다.</p><ul id="notebook-list"></ul><button id="notebook-close">닫기</button></div>
    <div id="notebook-toggle" class="notebook-toggle" aria-hidden="true">[N] 조사 수첩</div>
    <div id="choice" class="panel hidden"><p class="eyebrow">YOUR DECISION</p><h2>그 사람이 당신을 바라본다.</h2><p>잠깐의 침묵 끝에, 대답을 기다리는 듯하다.</p><p id="choice-hesitation" aria-live="polite"></p><div class="choice-buttons"><button id="choose-help">무슨 일이 있었는지 묻는다</button><button id="choose-leave" class="secondary">문을 닫고 물러난다</button></div></div>
    <div id="pause" class="panel hidden"><p class="eyebrow">PAUSED</p><h2>잠시 멈춤</h2><button id="resume">계속하기</button></div>
    <div id="story" class="panel hidden"><p class="eyebrow" id="story-eyebrow">CHAPTER 02</p><h2 id="story-title"></h2><p id="story-copy"></p><div class="choice-buttons" id="story-options"></div><button id="story-next" class="hidden">계속</button></div>
    <div id="footer"><span>W A S D 이동</span><span>E 조사</span><span>N 수첩</span></div>
  </div>
`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const ui = {
  intro: $('#intro'), start: $('#start'), prompt: $('#prompt'), message: $('#message'), choiceHesitation: $('#choice-hesitation'),
  dialogue: $('#dialogue'), dialogueSpeaker: $('#dialogue-speaker'), dialogueCopy: $('#dialogue-copy'), dialogueNext: $('#dialogue-next'),
  notebook: $('#notebook'), notebookProgress: $('#notebook-progress'), notebookList: $('#notebook-list'), notebookToggle: $('#notebook-toggle'), notebookClose: $('#notebook-close'),
  debug: $('#debug'), inspect: $('#inspect'), inspectTitle: $('#inspect-title'), inspectCopy: $('#inspect-copy'),
  closeInspect: $('#close-inspect'), choice: $('#choice'), chooseHelp: $('#choose-help'),
  chooseLeave: $('#choose-leave'), puzzle: $('#puzzle'), puzzleCode: $('#puzzle-code') as HTMLInputElement, puzzleFeedback: $('#puzzle-feedback'), puzzleSubmit: $('#puzzle-submit'), puzzleClose: $('#puzzle-close'), sleep: $('#sleep'), sleepTitle: $('#sleep-title'), sleepCopy: $('#sleep-copy'), sleepAction: $('#sleep-action'), pause: $('#pause'), resume: $('#resume'),
  story: $('#story'), storyEyebrow: $('#story-eyebrow'), storyTitle: $('#story-title'), storyCopy: $('#story-copy'), storyOptions: $('#story-options'), storyNext: $('#story-next'),
};
const modal = createModalController({ intro: ui.intro, inspect: ui.inspect, puzzle: ui.puzzle, sleep: ui.sleep, dialogue: ui.dialogue, notebook: ui.notebook, choice: ui.choice, pause: ui.pause, story: ui.story });
modal.setModal('intro');

let state: StoryState = loadState();
const introCopy = $('#intro .intro-copy');
if (getCompletedRuns() >= 1) introCopy.textContent = '다시 돌아왔군요. 이번엔 다른 선택을 할 건가요?';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b10);
scene.fog = new THREE.FogExp2(0x090b10, 0.018);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 80);
camera.position.set(0, 1.65, 3.35);
camera.rotation.order = 'YXZ';
// A soft, shadow-free inspection light follows the camera so nearby objects remain readable.
const playerLight = new THREE.SpotLight(0xffdfb5, 24, 15, 0.68, 0.62, 1.0);
playerLight.position.set(0, 0, 0);
playerLight.target.position.set(0, 0, -1);
camera.add(playerLight, playerLight.target);
scene.add(camera);
const MOUSE_SENSITIVITY = 0.0022;
const PITCH_LIMIT = Math.PI / 2 - 0.08;
// Low-spec laptop profile: reduce GPU load and memory bandwidth.
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 0.85));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
$('#game').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9aa9c0, 0x332a22, 1.15));
const moon = new THREE.DirectionalLight(0x899bbd, 1.05);
moon.position.set(-4, 7, 3); moon.castShadow = false;
scene.add(moon);
const lamp = new THREE.PointLight(0xffc184, 10, 9, 1.7);
lamp.position.set(-2.5, 2.45, -1.1); scene.add(lamp);

const materials = {
  wall: new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.96 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x292522, roughness: 0.93 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x39291f, roughness: 0.82 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.75 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x55504b, roughness: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x77716a, metalness: 0.65, roughness: 0.38 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x171b22, metalness: 0.45, roughness: 0.16 }),
};
const colliders: THREE.Box3[] = [];
const interactables: { mesh: THREE.Object3D; id: string; title: string; copy: string; action?: 'choice' | 'puzzle' | 'sleep' }[] = [];

function box(name: string, size: [number, number, number], pos: [number, number, number], mat: THREE.Material, solid = true) {
  return createBox(scene, colliders, name, size, pos, mat, solid);
}
function addInteractable(mesh: THREE.Object3D, id: string, title: string, copy: string, action?: 'choice' | 'puzzle' | 'sleep') {
  interactables.push({ mesh, id, title, copy, action });
}
function pointLight(color: number, intensity: number, pos: [number, number, number], distance: number) {
  return createPointLight(scene, color, intensity, pos, distance);
}

// Abandoned-house bedroom. The rear wall has a real doorway aligned with the hall.
box('bedroom-floor', [8, .2, 8], [0, -.12, 0], materials.floor, false);
// Rear wall: two side sections and a lintel leave a 1.8 m wide, 2.8 m high opening.
box('back-wall-left', [3.1, 3.5, .2], [-2.45, 1.65, -4], materials.wall);
box('back-wall-right', [3.1, 3.5, .2], [2.45, 1.65, -4], materials.wall);
// The collision system is horizontal (X/Z only), so the overhead lintel must not be a collider.
box('back-wall-lintel', [1.8, .6, .2], [0, 3.1, -4], materials.wall, false);
box('left-wall', [.2, 3.5, 8], [-4, 1.65, 0], materials.wall);
box('right-wall', [.2, 3.5, 8], [4, 1.65, 0], materials.wall);
box('front-wall', [8, 3.5, .2], [0, 1.65, 4], materials.wall);
box('ceiling', [8, .2, 8], [0, 3.4, 0], materials.dark, false);
box('hall-floor', [3.2, .2, 12], [0, -.12, -10], materials.floor, false);
box('hall-left', [.2, 3.5, 12], [-1.7, 1.65, -10], materials.wall);
box('hall-right', [.2, 3.5, 12], [1.7, 1.65, -10], materials.wall);
box('hall-end-left', [.5, 3.5, .2], [-1.35, 1.65, -16], materials.wall);
box('hall-end-right', [.5, 3.5, .2], [1.35, 1.65, -16], materials.wall);
box('hall-end-lintel', [2.2, .7, .2], [0, 3.05, -16], materials.wall, false);
box('outside-floor', [3.2, .2, 5], [0, -.12, -18.5], materials.dark, false);
// Worn timber door frame around the open passage.
box('door-jamb-left', [.08, 2.72, .16], [-.86, 1.36, -3.78], materials.wood, false);
box('door-jamb-right', [.08, 2.72, .16], [.86, 1.36, -3.78], materials.wood, false);
box('door-header', [1.72, .08, .16], [0, 2.76, -3.78], materials.wood, false);
// Cracked, stained plaster patches and old floorboards add age without blocking movement.
const stainMat = new THREE.MeshStandardMaterial({ color: 0x39342f, roughness: 1 });
const plasterMat = new THREE.MeshStandardMaterial({ color: 0x62594d, roughness: 1 });
// Removed the incorrectly oriented left-wall plaster slab that protruded into the bedroom.
box('plaster-wear-right', [.95, .72, .025], [3.82, 2.25, 1.7], stainMat, false);
box('plaster-patch-back', [1.2, .42, .025], [-2.55, 2.35, -3.87], plasterMat, false);
box('old-rug', [2.4, .035, 2.0], [.75, .015, -.25], new THREE.MeshStandardMaterial({ color: 0x40352d, roughness: 1 }), false);
box('loose-floorboard', [1.7, .045, .16], [.65, .025, 1.45], materials.wood, false);
box('loose-floorboard-2', [1.1, .045, .13], [-.65, .025, -2.0], materials.wood, false);

// Bed, bedside table, lamp, framed photograph, clock, mirror and note.
box('bed-frame', [2.5, .38, 3.1], [-2.25, .24, -.7], materials.wood);
const mattress = box('mattress', [2.38, .32, 2.95], [-2.25, .58, -.7], materials.cloth);
box('pillow', [.88, .16, .5], [-2.25, .79, -1.7], new THREE.MeshStandardMaterial({ color: 0x8b8175, roughness: 1 }));
box('nightstand', [.85, .9, .8], [-2.45, .45, -2.7], materials.wood);
const photo = box('photo-frame', [.72, .9, .08], [-2.45, 1.35, -2.7], materials.metal, false);
box('photo-image', [.57, .72, .025], [-2.45, 1.35, -2.64], materials.glass, false);
addInteractable(photo, 'photo', '낡은 사진', '사진 뒷면에는 희미하게 숫자 세 개가 적혀 있다. 첫 번째 숫자는 3이다. 나머지는 다른 물건에 남아 있을지 모른다.');
const clock = new THREE.Group(); clock.position.set(-1.35, 2.55, -3.82); scene.add(clock);
const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .08, 32), materials.metal);
clockFace.rotation.x = Math.PI / 2; clock.add(clockFace);
const hand = new THREE.Mesh(new THREE.BoxGeometry(.025, .24, .025), new THREE.MeshStandardMaterial({ color: 0x171717 }));
hand.position.z = .055; hand.position.y = .08; clock.add(hand);
addInteractable(clock, 'clock', '멈춰 있는 시계', '시계는 3시 17분에 멈춰 있다. 사진의 숫자와 쪽지의 문장을 함께 생각해 보자.');
// Move the mirror to the rear-right wall, fully visible from the room's central aisle.
const mirrorFrame = box('mirror-frame', [1.12, 1.72, .10], [2.55, 1.62, -3.82], materials.wood, false);
const mirror = box('mirror', [.94, 1.48, .035], [2.55, 1.62, -3.75], materials.glass, false);
// A delayed silhouette appears on the mirror only while the player is looking at it.
const mirrorSilhouette = new THREE.Group(); mirrorSilhouette.position.set(2.55, 1.55, -3.715); scene.add(mirrorSilhouette);
const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x030405, transparent: true, opacity: .92, depthWrite: false });
const silhouetteBody = new THREE.Mesh(new THREE.BoxGeometry(.28, .72, .025), silhouetteMat); silhouetteBody.position.y = -.12; mirrorSilhouette.add(silhouetteBody);
const silhouetteHead = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 10), silhouetteMat); silhouetteHead.position.y = .38; mirrorSilhouette.add(silhouetteHead);
mirrorSilhouette.visible = false;
let mirrorRevealAt = Number.POSITIVE_INFINITY;
let mirrorEventTriggered = false;
addInteractable(mirror, 'mirror', '흐릿한 거울', '거울 표면은 먼지로 뒤덮여 있다. 당신의 모습이 어렴풋이 비치지만, 움직임이 아주 조금 늦는 것 같다.');
addInteractable(mattress, 'bed', '낡은 침대', '침대에 누워 잠들 수 있을 것 같다. 하지만 방 안에 남은 흔적을 먼저 확인해야 하지 않을까?', 'sleep');
// A boarded window remains on the right wall, away from the mirror and furniture.
const windowFrame = box('window-frame', [.08, 1.55, 1.45], [3.82, 1.75, -1.8], materials.wood, false);
box('window-dark-glass', [.035, 1.32, 1.22], [3.77, 1.75, -1.8], materials.glass, false);
box('window-board-a', [.09, .13, 1.5], [3.72, 1.35, -1.8], materials.wood, false);
box('window-board-b', [.09, .13, 1.5], [3.72, 2.0, -1.8], materials.wood, false);
addInteractable(windowFrame, 'boarded-window', '못 박힌 창문', '창문은 오래된 판자로 막혀 있다. 판자 틈 사이로 바깥의 빛이 거의 들어오지 않는다.');
// A complete writing desk placed along the right side, leaving the room's center aisle clear.
const desk = box('desk', [1.5, .16, .8], [2.55, .85, .35], materials.wood);
box('desk-leg-front-left', [.12, .85, .12], [1.95, .4, .02], materials.wood);
box('desk-leg-front-right', [.12, .85, .12], [3.15, .4, .02], materials.wood);
box('desk-leg-back-left', [.12, .85, .12], [1.95, .4, .68], materials.wood);
box('desk-leg-back-right', [.12, .85, .12], [3.15, .4, .68], materials.wood);
box('desk-drawer', [1.12, .22, .58], [2.55, .68, .35], materials.wood, false);
box('desk-drawer-pull', [.18, .045, .035], [2.55, .68, .045], materials.metal, false);
// A small chair is tucked under the front edge, not across the walking route.
box('desk-chair-seat', [.72, .14, .62], [2.55, .48, 1.12], materials.wood);
box('desk-chair-back', [.72, .85, .12], [2.55, .88, 1.42], materials.wood);
box('desk-chair-leg-a', [.09, .48, .09], [2.27, .22, .9], materials.wood);
box('desk-chair-leg-b', [.09, .48, .09], [2.83, .22, .9], materials.wood);
const note = box('note', [.42, .03, .32], [2.55, .945, .35], new THREE.MeshStandardMaterial({ color: 0xb8a98b }), false);
addInteractable(note, 'note', '접힌 쪽지', '쪽지에는 “사진의 숫자를 앞에 쓰고, 시계에 적힌 분을 뒤에 붙여라”라고 적혀 있다. 세 단서를 연결하면 세 자리 숫자가 된다.');
// Door at the end of the hall.
const doorPivot = new THREE.Group();
doorPivot.position.set(-1.08, 1.35, -15.82); scene.add(doorPivot);
const door = new THREE.Mesh(new THREE.BoxGeometry(2.16, 2.7, .12), materials.wood);
door.position.set(1.08, 0, 0); door.castShadow = false; doorPivot.add(door);
const doorCollider = new THREE.Box3(new THREE.Vector3(-1.08, 0, -15.9), new THREE.Vector3(1.08, 2.7, -15.74));
colliders.push(doorCollider);
// The person stays mostly hidden behind the right side of the exit wall.
const outsideFigure = new THREE.Group(); outsideFigure.position.set(1.42, 0, -16.72); scene.add(outsideFigure);
const figureMat = new THREE.MeshBasicMaterial({ color: 0x030405 });
const figureBody = new THREE.Mesh(new THREE.CapsuleGeometry(.23, .95, 4, 8), figureMat); figureBody.position.set(.12, .82, 0); outsideFigure.add(figureBody);
const figureHead = new THREE.Group(); figureHead.position.set(.08, 1.92, 0); outsideFigure.add(figureHead);
const figureHeadShape = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), figureMat); figureHead.add(figureHeadShape);
const figureNeck = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .22, 8), figureMat); figureNeck.position.y = -.2; figureHead.add(figureNeck);
outsideFigure.visible = false;
figureHead.position.x = .05;
const knob = pointLight(0xffc77b, 1.1, [.78, 1.25, -15.5], 2);
addInteractable(door, 'door', '복도 끝의 잠긴 문', '문에는 세 자리 숫자 잠금장치가 달려 있다. 방 안에서 찾은 단서를 조합해야 할 것 같다.', 'puzzle');

const ceilingLamp = pointLight(0xffc184, 4.0, [-2.5, 2.8, -1.1], 9);
const hallwayLight = pointLight(0x8999bd, 3.2, [0, 2.5, -8.8], 8);
void ceilingLamp; void hallwayLight; void knob;

const keys = new Set<string>();
let locked = false, gameActive = false, paused = false, inspecting = false, choosing = false;
let mouseDebug = '마우스: 대기';
let ignoreNextMouseDelta = true;
let lastTime = 0, lastRender = 0, messageTimer = 0, cinematicUntil = 0;
let nextOmenAt = 28000, omenLightUntil = 0;
let hallwayBlackout = false;
let choiceHesitationTimer = 0;
let dialogueTimer = 0;
let notebookOpen = false;
let footstepAccumulator = 0;
let audioContext: AudioContext | null = null;
let soundEnabled = true;
let environmentStage = 0;
let dialogueLineIndex = 0;
let dialogueTyping = false;
const dialogueLines = [
  '……드디어 알아차렸구나.',
  '여기서 나가려고 하는 거지? 그런데 그 문을 연 건 정말 네 의지였을까?',
  '방 안에 있던 것들을 다시 떠올려 봐. 네가 발견한 것들은 누군가 일부러 놓아둔 거야.',
  '부탁이 있어. 지금 여기서, 네가 누구의 말을 믿는지 말해 줘.'
];
const TARGET_FRAME_MS = 1000 / 60;
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
let currentTarget: typeof interactables[number] | null = null;
const bounds = { minX: -3.55, maxX: 3.55, minZ: -20.5, maxZ: 3.55 };

function save() { saveState(state); }
function showMessage(text: string) {
  ui.message.textContent = text; ui.message.classList.add('visible');
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => ui.message.classList.remove('visible'), 3200);
}
function modalName(panel: HTMLElement): Exclude<ActiveModal, 'none'> {
  const entry = Object.entries({ intro: ui.intro, inspect: ui.inspect, puzzle: ui.puzzle, sleep: ui.sleep, dialogue: ui.dialogue, notebook: ui.notebook, choice: ui.choice, pause: ui.pause, story: ui.story }).find(([, element]) => element === panel);
  if (!entry) throw new Error('Unknown modal panel');
  return entry[0] as Exclude<ActiveModal, 'none'>;
}
function openPanel(panel: HTMLElement) { modal.setModal(modalName(panel)); }
function closePanel(panel: HTMLElement) { modal.close(modalName(panel)); }
function renderNotebook() {
  const labels: Record<string, string> = { photo: '낡은 사진', clock: '멈춰 있는 시계', note: '접힌 쪽지', mirror: '흐릿한 거울', 'boarded-window': '못 박힌 창문' };
  const details: Record<string, string> = { photo: '사진 뒷면의 첫 번째 숫자: 3', clock: '시계가 멈춘 시각: 3시 17분', note: '사진의 숫자를 앞에 쓰고 시계의 분을 뒤에 붙인다.', mirror: '거울 속 모습이 아주 조금 늦게 움직이는 것 같다.', 'boarded-window': '창문은 낡은 판자로 막혀 있다.' };
  const found = state.inspected.filter(id => labels[id]);
  ui.notebookProgress.textContent = `발견한 흔적: ${found.length}/5`;
  ui.notebookList.innerHTML = '';
  if (!found.length) { const li=document.createElement('li'); li.textContent='아직 기록된 단서가 없다.'; ui.notebookList.append(li); return; }
  for (const id of found) { const li=document.createElement('li'); const strong=document.createElement('strong'); strong.textContent=labels[id]; const p=document.createElement('p'); p.textContent=details[id]; li.append(strong,p); ui.notebookList.append(li); }
}
function toggleNotebook() {
  if (!gameActive || paused || inspecting || choosing || !['none', 'notebook'].includes(modal.getActive())) return;
  notebookOpen = modal.getActive() !== 'notebook';
  if (notebookOpen) { renderNotebook(); openPanel(ui.notebook); document.exitPointerLock(); }
  else { closePanel(ui.notebook); if (gameActive) renderer.domElement.requestPointerLock(); }
}
function inspect(target: typeof interactables[number]) {
  if (target.action === 'choice') { openChoice(); return; }
  if (target.action === 'puzzle') { openPuzzle(); return; }
  if (target.action === 'sleep') { attemptSleep(); return; }
  inspecting = true; ui.inspectTitle.textContent = target.title; ui.inspectCopy.textContent = target.copy;
  openPanel(ui.inspect); state.inspected = [...new Set([...state.inspected, target.id])]; save();
  if (target.id === 'mirror') { mirrorEventTriggered = true; mirrorRevealAt = performance.now() + 2600; }
  const foundCount = state.inspected.filter(id => ['photo','clock','note','mirror','boarded-window'].includes(id)).length;
  if (foundCount >= 2 && environmentStage < 1) { environmentStage = 1; showMessage('방 안의 공기가 조금 달라진 것 같다.'); }
  if (foundCount >= 4 && environmentStage < 2) { environmentStage = 2; showMessage('책상 쪽에서 작은 소리가 났다.'); }
  document.exitPointerLock();
}
function openPuzzle() {
  const found = ['photo','clock','note'].filter(id => state.inspected.includes(id)).length;
  if (found < 3) {
    showMessage(`잠금장치에는 아직 단서가 부족하다. 방 안에서 더 조사해야 한다. (${found}/3)`);
    return;
  }
  ui.puzzleCode.value = '';
  ui.puzzleFeedback.textContent = '사진, 시계, 쪽지의 단서를 조합해 보자.';
  openPanel(ui.puzzle);
  document.exitPointerLock();
  setTimeout(() => ui.puzzleCode.focus(), 0);
}
function attemptSleep() {
  const required = ['photo', 'clock', 'note', 'mirror', 'boarded-window'];
  const labels: Record<string, string> = { photo: '낡은 사진', clock: '멈춘 시계', note: '접힌 쪽지', mirror: '흐릿한 거울', 'boarded-window': '못 박힌 창문' };
  const missing = required.filter(id => !state.inspected.includes(id));
  document.exitPointerLock();
  openPanel(ui.sleep);
  if (missing.length) {
    ui.sleepTitle.textContent = '아직 잠들면 안 됐다';
    ui.sleepCopy.textContent = '확인하지 않은 흔적: ' + missing.map(id => labels[id]).join(', ') + '. 놓친 것이 남아 있던 밤은 조용히 지나가지 않았다. GAME OVER';
    ui.sleepAction.textContent = '처음부터 다시';
    ui.sleepAction.onclick = () => { state = createInitialState(); save(); location.reload(); };
  } else {
    ui.sleepTitle.textContent = '밤이 지나갔다';
    ui.sleepCopy.textContent = '방 안의 다섯 흔적을 모두 확인했다. 이번 밤은 무사히 지나갔다. 잠시 후 다시 눈을 뜬다.';
    ui.sleepAction.textContent = '아침을 맞이한다';
    ui.sleepAction.onclick = () => { closePanel(ui.sleep); showMessage('아침이 왔다. 하지만 복도 끝의 문은 여전히 열려 있다.'); renderer.domElement.requestPointerLock(); };
  }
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
  ui.choiceHesitation.textContent = '';
  choiceHesitationTimer = window.setTimeout(() => {
    if (choosing) ui.choiceHesitation.textContent = '왜 망설이고 있어?';
  }, 10000);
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
type StoryChoice = 'truth' | 'hide' | 'escape' | 'stay';
let storyStep = 0;
let storyFlags = { truth: false, compassion: state.choice === 'help' };
const storyChapters = [
 { chapter:'CHAPTER 02 — THE CHOICE', title:'문 너머의 목소리', body:()=>state.choice==='help'?'문을 열자 복도에는 아무도 없다. 바닥에는 젖은 발자국만 남아 있다. 발자국은 당신의 방 안쪽에서 시작해 문 앞에서 끝난다.':'돌아서려는 순간 복도 끝의 시계가 멈춘다. 쪽지 뒷면에 없던 문장이 떠오른다. “외면한 것도 선택이다.”' },
 { chapter:'CHAPTER 03 — THE RECORD', title:'기록실', body:()=>'벽 뒤에서 작은 문이 열린다. 안에는 오래된 모니터와 수많은 녹음 파일이 있다. 가장 최근 파일에는 오늘 날짜가 적혀 있다. 파일의 이름은 당신이 방금 내린 선택이다.' },
 { chapter:'CHAPTER 04 — THE FUTURE', title:'아직 오지 않은 방', body:()=>'방으로 돌아오자 가구의 위치가 달라져 있다. 거울에는 지금의 당신이 아니라 낯선 방에 서 있는 모습이 비친다. 책상 위 종이에는 다음에 일어날 일이 적혀 있고, 마지막 줄만 비어 있다.' },
 { chapter:'CHAPTER 05 — THE LAST CHOICE', title:'마지막 선택', body:()=>'이 집은 미래를 예언한 것이 아니다. 당신의 선택을 기록하고 다음 선택의 조건으로 사용해 왔다. 마지막 파일에는 아직 저장되지 않은 한 줄이 남아 있다. “이 기록을 끝낼 것인가, 반복할 것인가?”' }
];
function renderStory() {
 const chapter=storyChapters[storyStep];
 ui.storyEyebrow.textContent=chapter.chapter; ui.storyTitle.textContent=chapter.title; ui.storyCopy.textContent=chapter.body(); ui.storyOptions.innerHTML='';
 const add=(label:string, value:StoryChoice, secondary=false)=>{const b=document.createElement('button');b.textContent=label;if(secondary)b.classList.add('secondary');b.addEventListener('click',()=>{
  if(value==='truth')storyFlags.truth=true;
  if(value==='hide')storyFlags.truth=false;
  if(value==='escape'||value==='stay'){
   ui.storyTitle.textContent=value==='stay'?'반복 엔딩':storyFlags.truth&&storyFlags.compassion?'진실 엔딩':'탈출 엔딩';
   ui.storyCopy.textContent=value==='stay'?'당신은 기록실에 남는다. 모니터 하나가 켜지고 새로운 관찰 대상의 파일이 생성된다.':storyFlags.truth&&storyFlags.compassion?'당신은 기록을 공개하고 반복을 끝냈다. 문밖에는 처음으로 아침이 찾아온다.':'당신은 집을 빠져나왔지만, 마지막 기록 한 줄은 여전히 비어 있다.';
   ui.storyOptions.innerHTML='';const again=document.createElement('button');again.textContent='처음부터 다시';again.addEventListener('click',()=>{state={choice:null,inspected:[]};save();location.reload();});ui.storyOptions.append(again);return;
  }
  storyStep++;renderStory();
 });ui.storyOptions.append(b);};
 if(storyStep===0){add('쪽지의 뒷면을 확인한다','truth');add('아무것도 보지 않은 척한다','hide',true);}
 else if(storyStep===1){add('녹음 파일을 듣는다','truth');add('기록을 끄고 나간다','hide',true);}
 else if(storyStep===2){add('빈 마지막 줄에 진실을 적는다','truth');add('종이를 접어 숨긴다','hide',true);}
 else {add('기록을 끝내고 밖으로 나간다','escape');add('기록실에 남는다','stay',true);}
}
function beginStory(){storyStep=0;openPanel(ui.story);renderStory();document.exitPointerLock();}
function choose(value: 'help' | 'leave') {
  window.clearTimeout(choiceHesitationTimer);
  ui.choiceHesitation.textContent = '';
  state.choice = value; recordCompletedRun(state); save(); choosing = false; closePanel(ui.choice);
  showMessage(value === 'help' ? '당신은 그 사람에게 말을 걸었다.' : '당신은 문에서 물러섰다. 하지만 그 사람의 시선이 따라온다.');
  lamp.intensity = value === 'help' ? 10 : 7;
  // The decision begins a multi-scene story; it is not an immediate ending.
  beginStory();
}
function playTone(frequency: number, duration: number, pan = 0, type: OscillatorType = 'sine') {
  if (!soundEnabled || !audioContext) return;
  const now = audioContext.currentTime; const osc=audioContext.createOscillator(); const gain=audioContext.createGain();
  const panner=audioContext.createStereoPanner(); osc.type=type; osc.frequency.setValueAtTime(frequency,now);
  gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(.045,now+.012); gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  panner.pan.value=THREE.MathUtils.clamp(pan,-1,1); osc.connect(gain); gain.connect(panner); panner.connect(audioContext.destination); osc.start(now); osc.stop(now+duration+.02);
}
function updateTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const hits = raycaster.intersectObjects(interactables.map(x => x.mesh), true);
  const hit = hits.find(x => x.distance < 3.2);
  currentTarget = hit ? interactables.find(x => x.mesh === hit.object || x.mesh === hit.object.parent) ?? null : null;
  ui.prompt.textContent = currentTarget ? `[ E ] ${currentTarget.title} 조사하기` : '';
  ui.prompt.classList.toggle('visible', !!currentTarget && gameActive && !paused && !inspecting && !choosing);
}
function canMoveTo(x: number, z: number) {
  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
  const p = new THREE.Vector3(x, 1.65, z);
  return !colliders.some(b => p.x > b.min.x - .28 && p.x < b.max.x + .28 && p.z > b.min.z - .28 && p.z < b.max.z + .28);
}
function tick(time: number) {
  requestAnimationFrame(tick);
  const dt = Math.min((time - lastTime) / 1000 || 0, .04); lastTime = time;
  if (gameActive && !paused && !inspecting && !choosing && time > cinematicUntil) {
    direction.set(Number(keys.has('KeyD')) - Number(keys.has('KeyA')), 0, Number(keys.has('KeyS')) - Number(keys.has('KeyW'))).normalize();
    const speed = keys.has('ShiftLeft') ? 4.3 : 2.6;
    const forward = new THREE.Vector3(); camera.getWorldDirection(forward); forward.y = 0; forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up);
    const move = forward.multiplyScalar(-direction.z).add(right.multiplyScalar(direction.x)).multiplyScalar(speed * dt);
    const nx = camera.position.x + move.x, nz = camera.position.z + move.z;
    const oldX = camera.position.x, oldZ = camera.position.z;
    if (canMoveTo(nx, camera.position.z)) camera.position.x = nx;
    if (canMoveTo(camera.position.x, nz)) camera.position.z = nz;
    const actuallyMoved = Math.abs(camera.position.x - oldX) + Math.abs(camera.position.z - oldZ) > 0.0001;
    if (actuallyMoved) { footstepAccumulator += dt; if (footstepAccumulator > (keys.has('ShiftLeft') ? .34 : .48)) { footstepAccumulator = 0; playTone(72 + Math.random()*18, .11, Math.sin(camera.rotation.y), 'triangle'); } } else footstepAccumulator = 0;
    const pressed = ['KeyW','KeyA','KeyS','KeyD'].filter(code => keys.has(code)).map(code => code.slice(3)).join('');
    if (import.meta.env.DEV) { ui.debug.textContent = `입력: ${pressed || '없음'} | 위치: ${camera.position.x.toFixed(2)}, ${camera.position.z.toFixed(2)} | 상태: ${!gameActive ? '시작 전' : paused ? '일시정지' : pressed ? (actuallyMoved ? '이동 중' : '이동 차단') : '대기'}`; ui.debug.textContent += ` | ${mouseDebug}`; }
    camera.position.y = 1.65 + Math.sin(time * .008) * (actuallyMoved ? .018 : .004);
    updateTarget();
  } else {
    const pressed = ['KeyW','KeyA','KeyS','KeyD'].filter(code => keys.has(code)).map(code => code.slice(3)).join('');
    if (import.meta.env.DEV) ui.debug.textContent = `입력: ${pressed || '없음'} | 상태: ${!gameActive ? '시작 전' : paused ? '일시정지' : inspecting ? '조사 중' : choosing ? '선택 중' : '이동 대기'}`;
  }
  // Narrow the field of view during inspection and decisions, then ease back to normal.
  const storyVisible = modal.getActive() === 'story';
  const pressureActive = inspecting || choosing || !ui.puzzle.classList.contains('hidden') || storyVisible;
  const targetFov = pressureActive ? 61 : 72;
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
      hallwayBlackout = true;
      showMessage('뒤돌아본 순간, 복도 조명이 꺼졌다.');
    }
  }

  // The mirror's delayed visitor is visible only while directly facing the glass.
  if (mirrorEventTriggered && time >= mirrorRevealAt) {
    const toMirror = new THREE.Vector3(2.55, 1.55, -3.75).sub(camera.position);
    const facing = new THREE.Vector3(); camera.getWorldDirection(facing);
    mirrorSilhouette.visible = toMirror.length() < 4.5 && facing.dot(toMirror.normalize()) > .94;
  }
  if (environmentStage >= 1) lamp.intensity = 10 + Math.sin(time * .0021) * .45 + Math.sin(time * .013) * .12 + Math.sin(time * .006) * .35;
  if (environmentStage >= 2) ceilingLamp.intensity = 3.4 + Math.sin(time * .009) * .7;
  // Subtle environmental unease: restrained light variation and rare, non-intrusive cues.
  lamp.intensity = 10 + Math.sin(time * .0021) * .45 + Math.sin(time * .013) * .12 + (environmentStage >= 1 ? Math.sin(time * .006) * .35 : 0);
  hallwayLight.intensity = hallwayBlackout ? 0 : time < omenLightUntil ? 1.0 : 3.0 + Math.sin(time * .0007) * .18;
  if (gameActive && !paused && !inspecting && !choosing && !storyVisible && time >= nextOmenAt) {
    const omens = [
      '복도 쪽에서 바닥이 한 번 삐걱였다.',
      '방금 누군가 시야 끝을 지나간 것 같았다.',
      '복도 조명이 잠깐 약해졌다. 다시 보니 아무 일도 없다.',
      '어딘가에서 짧은 노크 소리가 들린 듯하다.'
    ];
    const omenIndex = Math.floor(Math.random() * omens.length);
    showMessage(omens[omenIndex]);
    if (omenIndex === 3) playTone(180, .42, Math.random() < .5 ? -.8 : .8, 'sine');
    omenLightUntil = time + 1100;
    nextOmenAt = time + 36000 + Math.random() * 18000;
  }
  if (time - lastRender >= TARGET_FRAME_MS) {
    renderer.render(scene, camera);
    lastRender = time;
  }
}
requestAnimationFrame(tick);

ui.start.addEventListener('click', () => { gameActive = true; paused = false; closePanel(ui.intro); audioContext = audioContext ?? new AudioContext(); if (audioContext.state === 'suspended') void audioContext.resume(); renderer.domElement.requestPointerLock(); });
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
  if (choosing && !['Tab','ShiftLeft','ShiftRight'].includes(event.code)) startChoiceHesitation();
  if (['KeyW','KeyA','KeyS','KeyD','ShiftLeft'].includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
  if (event.code === 'KeyE' && gameActive && !paused && currentTarget && !inspecting && !choosing) inspect(currentTarget);
  if (event.code === 'KeyN' && !event.repeat) { event.preventDefault(); toggleNotebook(); }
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
  camera.rotation.y -= dx * MOUSE_SENSITIVITY;
  camera.rotation.x -= dy * MOUSE_SENSITIVITY;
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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 0.85)); renderer.setSize(innerWidth, innerHeight);
});
if (state.choice) showMessage(state.choice === 'help' ? '기록된 선택: 문을 열었다.' : '기록된 선택: 돌아섰다.');
