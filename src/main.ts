import * as THREE from 'three';
import './style.css';
import { loadState, saveState, getCompletedRuns, recordCompletedRun, createInitialState, type StoryState } from './state';
import { createModalController, mountGameUI, type ActiveModal } from './ui';
import { createRoom, type RoomInteractable } from './room';
import { createGameAudio } from './audio';
import { createCollisionSystem } from './collision';
import { createPlayerMotor } from './player';
import { findInteractableAncestor } from './targeting';
import { getStoryChapter, getStoryEnding, type StoryOption } from './story';

const app = document.querySelector<HTMLDivElement>('#app')!;
const debugMarkup = import.meta.env.DEV ? '<div id="debug" aria-live="off">입력 확인 대기 중</div>' : '';
mountGameUI(app, debugMarkup);

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const ui = {
  intro: $('#intro'), start: $('#start'), prompt: $('#prompt'), crosshair: $('#crosshair'), message: $('#message'), choiceHesitation: $('#choice-hesitation'),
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

const colliders: THREE.Box3[] = [];
const interactables: RoomInteractable[] = [];
const room = createRoom(scene, colliders, interactables);
const { door, doorPivot, doorCollider, outsideFigure, figureHead, mirrorSilhouette, ceilingLamp, hallwayLight } = room;
let mirrorRevealAt = Number.POSITIVE_INFINITY;
let mirrorEventTriggered = false;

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
const audio = createGameAudio();
const initialClueCount = state.inspected.filter(id => ['photo','clock','note','mirror','boarded-window'].includes(id)).length;
let environmentStage = initialClueCount >= 4 ? 2 : initialClueCount >= 2 ? 1 : 0;
let dialogueLineIndex = 0;
let dialogueTyping = false;
const dialogueLines = [
  '……이제야 알아차렸구나.',
  '여기서 나가려는 거지? 하지만 그 문을 연 게 정말 네 선택이었을까?',
  '방 안에서 발견한 물건들을 떠올려 봐. 그것들은 우연히 그 자리에 놓인 게 아니야.',
  '마지막으로 하나만 물을게. 지금 누구의 말을 믿기로 했어?'
];
const TARGET_FRAME_MS = 1000 / 60;
const velocity = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
raycaster.near = 0.05;
raycaster.far = 3.2;
let currentTarget: typeof interactables[number] | null = null;
let drawerOpen = false;
let drawerAnimating = false;
const collision = createCollisionSystem(colliders, { minX: -3.55, maxX: 3.55, minZ: -20.5, maxZ: 3.55 }, .28);
const playerMotor = createPlayerMotor(camera, collision.canOccupy);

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
function openPanel(panel: HTMLElement) {
  const target = modalName(panel);
  keys.clear();
  modal.setModal(target);
  inspecting = target === 'inspect';
  paused = target === 'pause';
  notebookOpen = target === 'notebook';
  if (target === 'dialogue' || target === 'choice') choosing = true;
  if (target === 'story') choosing = false;
}
function closePanel(panel: HTMLElement) {
  const target = modalName(panel);
  const wasActive = modal.getActive() === target;
  modal.close(target);
  if (!wasActive) return;
  keys.clear();
  if (target === 'inspect') inspecting = false;
  if (target === 'pause') paused = false;
  if (target === 'notebook') notebookOpen = false;
  if (target === 'choice') choosing = false;
}
function renderNotebook() {
  const labels: Record<string, string> = { photo: '낡은 사진', clock: '멈춰 있는 시계', note: '접힌 쪽지', mirror: '흐릿한 거울', 'boarded-window': '못 박힌 창문', 'drawer-paper': '서랍 속 메모' };
  const details: Record<string, string> = { photo: '사진 뒷면의 첫 번째 숫자: 3', clock: '시계가 멈춘 시각: 3시 17분', note: '사진의 숫자를 앞에 쓰고 시계의 분을 뒤에 붙인다.', mirror: '거울 속 모습이 아주 조금 늦게 움직이는 것 같다.', 'boarded-window': '창문은 낡은 판자로 막혀 있다.', 'drawer-paper': '문이 열렸다고 해서, 밖이 출구라는 뜻은 아니다.' };
  const found = state.inspected.filter(id => labels[id]);
  ui.notebookProgress.textContent = `발견한 흔적: ${found.length}/6`;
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
function animateDrawer() {
  const drawer = scene.getObjectByName('desk-drawer');
  if (!drawer || drawerAnimating) return;
  drawerAnimating = true;
  drawerOpen = !drawerOpen;
  const from = drawer.position.z;
  const to = drawerOpen ? 0.66 : 0.35;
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
  if (target.id === 'desk-drawer') animateDrawer();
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
    ui.sleepTitle.textContent = '아직 잠들 때가 아니다';
    ui.sleepCopy.textContent = '아직 확인하지 않은 흔적이 있다: ' + missing.map(id => labels[id]).join(', ') + '. 방을 더 조사한 뒤 다시 침대로 돌아오자.';
    ui.sleepAction.textContent = '계속 조사하기';
    ui.sleepAction.onclick = () => {
      closePanel(ui.sleep);
      showMessage('남은 단서를 모두 확인한 뒤 침대로 돌아오자.');
      renderer.domElement.requestPointerLock();
    };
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
type StoryChoice = StoryOption;
let storyStep = state.storyStep;
let storyFlags = { truth: state.truth, compassion: state.choice === 'help' };

function renderStory() {
 const chapter=getStoryChapter(state, storyStep);
 ui.storyEyebrow.textContent=chapter.chapter; ui.storyTitle.textContent=chapter.title; ui.storyCopy.textContent=chapter.body; ui.storyOptions.innerHTML='';
 const add=(label:string, value:StoryChoice, secondary=false)=>{const b=document.createElement('button');b.textContent=label;if(secondary)b.classList.add('secondary');b.addEventListener('click',()=>{
  if (value === 'truth' || value === 'hide') {
   state.storyChoices.push(value);
   storyFlags.truth = state.storyChoices.filter(item => item === 'truth').length >= 2;
   state.truth = storyFlags.truth;
   save();
  }
  if(value==='escape'||value==='stay'){
   const ending = getStoryEnding(value, storyFlags.truth, storyFlags.compassion);
   state.ending = ending;
   recordCompletedRun(state);
   save();
   ui.storyTitle.textContent=ending==='stay'?'반복 엔딩':ending==='truth'?'진실 엔딩':'탈출 엔딩';
   ui.storyCopy.textContent=ending==='stay'?'당신은 기록실에 남는다. 모니터 하나가 켜지고 새로운 관찰 대상의 파일이 생성된다.':ending==='truth'?'당신은 기록을 공개하고 반복을 끝냈다. 문밖에는 처음으로 아침이 찾아온다.':'당신은 집을 빠져나왔지만, 마지막 기록 한 줄은 여전히 비어 있다.';
   ui.storyOptions.innerHTML='';const again=document.createElement('button');again.textContent='처음부터 다시';again.addEventListener('click',()=>{state=createInitialState();save();location.reload();});ui.storyOptions.append(again);return;
  }
  storyStep++;
  state.storyStep = storyStep;
  save();
  renderStory();
 });ui.storyOptions.append(b);};
 if(storyStep===0){add('쪽지의 뒷면을 확인한다','truth');add('아무것도 보지 않은 척한다','hide',true);}
 else if(storyStep===1){add('녹음 파일을 듣는다','truth');add('기록을 끄고 나간다','hide',true);}
 else if(storyStep===2){add('빈 마지막 줄에 진실을 적는다','truth');add('종이를 접어 숨긴다','hide',true);}
 else {add('기록을 끝내고 밖으로 나간다','escape');add('기록실에 남는다','stay',true);}
}
function beginStory(){storyStep=state.storyStep;openPanel(ui.story);renderStory();document.exitPointerLock();}
function choose(value: 'help' | 'leave') {
  window.clearTimeout(choiceHesitationTimer);
  ui.choiceHesitation.textContent = '';
  state.choice = value;
  state.storyStep = 0;
  state.truth = false;
  state.storyChoices = [];
  state.ending = null;
  state.completedRunRecorded = false;
  storyStep = 0;
  storyFlags = { truth: false, compassion: value === 'help' };
  save();
  choosing = false;
  closePanel(ui.choice);
  showMessage(value === 'help' ? '당신은 그 사람에게 말을 걸었다.' : '당신은 문에서 물러섰다. 하지만 그 사람의 시선이 따라온다.');
  lamp.intensity = value === 'help' ? 10 : 7;
  // The decision begins a multi-scene story; it is not an immediate ending.
  beginStory();
}
function updateTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  // Cast against the whole visible scene: a wall or piece of furniture must
  // block an interactable instead of allowing the player to select through it.
  const hit = raycaster.intersectObjects(scene.children, true)[0];
  currentTarget = hit ? findInteractableAncestor(hit.object, interactables) : null;
  const canShowPrompt = !!currentTarget && gameActive && !paused && !inspecting && !choosing;
  if (currentTarget?.id === 'bed') {
    const found = ['photo', 'clock', 'note', 'mirror', 'boarded-window'].filter(id => state.inspected.includes(id)).length;
    ui.prompt.textContent = `[ E ] 침대 조사하기 · 단서 ${found}/5`;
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
    const actuallyMoved = playerMotor.move(keys, dt, keys.has('ShiftLeft') ? 4.3 : 2.6);
    if (actuallyMoved) { footstepAccumulator += dt; if (footstepAccumulator > (keys.has('ShiftLeft') ? .34 : .48)) { footstepAccumulator = 0; audio.playTone(72 + Math.random()*18, .11, Math.sin(camera.rotation.y), 'triangle'); } } else footstepAccumulator = 0;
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
    if (omenIndex === 3) audio.playTone(180, .42, Math.random() < .5 ? -.8 : .8, 'sine');
    omenLightUntil = time + 1100;
    nextOmenAt = time + 36000 + Math.random() * 18000;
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
  if (state.ending !== null) {
    state = createInitialState();
    save();
    storyStep = 0;
    storyFlags = { truth: false, compassion: false };
  }
  if (state.choice && state.ending === null) beginStory();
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
  if (event.code === 'KeyE' && gameActive && locked && modal.getActive() === 'none' && !paused && currentTarget && !inspecting && !choosing) inspect(currentTarget);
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
