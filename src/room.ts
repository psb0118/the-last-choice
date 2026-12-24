import * as THREE from 'three';
import { createBox, createPointLight } from './world.ts';
import { getMemoryRoomTraces } from './campaign.ts';

export type RoomInteractable = {
  mesh: THREE.Object3D;
  id: string;
  title: string;
  copy: string;
  action?: 'choice' | 'puzzle' | 'sleep';
  hitObjects?: THREE.Object3D[];
};

function createMemoryFingerprint(scene: THREE.Scene, id: string, position: [number,number,number], rotation: [number,number,number] = [0,0,0]): void {
  const group = new THREE.Group();
  group.name = `memory-trace-${id}`;
  group.position.set(...position);
  group.rotation.set(...rotation);
  const seed = [...id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  group.scale.setScalar(0.78 + (seed % 5) * 0.05);
  group.rotation.z += ((seed % 7) - 3) * 0.12;
  const printMaterial = new THREE.MeshStandardMaterial({ color: 0x514a40, metalness: 0.22, roughness: 0.38, emissive: 0x090806, transparent: true, opacity: 0.16, depthWrite: false });
  for (const [x,y,radius,angle] of [[0,0,.026,0], [.034,.012,.019,.45], [-.026,.024,.014,-.35]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius,.0028,4,16), printMaterial);
    ring.position.set(x,y,0);
    ring.rotation.z=angle;
    group.add(ring);
  }
  group.visible = false;
  scene.add(group);
}

function getTraceStrength(repetitions: number): number {
  return Math.min(1, 0.45 + (repetitions - 2) * 0.12);
}

const TRACE_OFFSET_SCALE = 0.7;

function getTraceMap(inspectionCounts: Record<string, number>): Record<string, number> {
  const map: Record<string, number> = {};
  for (const trace of getMemoryRoomTraces(inspectionCounts)) map[trace.target] = trace.repetitions;
  return map;
}

function getDrawerRepetitions(traceMap: Record<string, number>): number {
  return Math.max(traceMap['desk-drawer'] ?? 0, traceMap['drawer-paper'] ?? 0);
}

function getDrawerRestZ(drawerRepetitions: number): number {
  return drawerRepetitions ? 0.35 - 0.075 * TRACE_OFFSET_SCALE * getTraceStrength(drawerRepetitions) : 0.35;
}

/** Closed resting position of the desk drawer, including repeated-inspection traces. */
export function getDrawerTraceRestZ(inspectionCounts: Record<string, number> = {}): number {
  return getDrawerRestZ(getDrawerRepetitions(getTraceMap(inspectionCounts)));
}

export function applyDailyRoomChanges(scene: THREE.Scene, day: number, inspectionCounts: Record<string, number> = {}, inspected: readonly string[] = []): void {
  scene.userData.inspectionCounts = inspectionCounts;
  const traceMap = getTraceMap(inspectionCounts);
  const traceStrength = (id: string) => traceMap[id] ? getTraceStrength(traceMap[id]) : 0;
  const photo = scene.getObjectByName('photo-frame');
  const photoImage = scene.getObjectByName('photo-image');
  const clockHand = scene.getObjectByName('clock-hand');
  const note = scene.getObjectByName('note');
  const archiveFile = scene.getObjectByName('archive-files');
  const maintenanceLog = scene.getObjectByName('maintenance-log');
  const breakerSwitch = scene.getObjectByName('maintenance-breaker-switch');
  const mirrorFrame = scene.getObjectByName('mirror-frame');
  const mirror = scene.getObjectByName('mirror');
  const deskDrawer = scene.getObjectByName('desk-drawer');
  const photoFrame = photo;
  if (photo) photo.rotation.z = day >= 8 ? -0.035 : 0;
  if (photoImage) photoImage.rotation.z = day >= 8 ? -0.035 : 0;
  if (clockHand) clockHand.rotation.z = day >= 5 ? (day - 4) * 0.045 : 0;
  if (note) {
    const noteStrength = traceStrength('note');
    note.rotation.z = day >= 7 ? 0.055 : day >= 4 ? 0.025 : 0;
    note.rotation.x = 0.055*TRACE_OFFSET_SCALE*noteStrength;
    note.position.x = 2.55 + 0.045*TRACE_OFFSET_SCALE*noteStrength;
  }
  if (archiveFile) {
    const archiveStrength = traceStrength('archive-files');
    archiveFile.rotation.y = (day >= 6 ? 0.045 : 0) - 0.075*TRACE_OFFSET_SCALE*archiveStrength;
    archiveFile.rotation.z = (day >= 10 ? -0.035 : 0) - 0.03*TRACE_OFFSET_SCALE*archiveStrength;
    archiveFile.position.x = 6.95 + 0.04*TRACE_OFFSET_SCALE*archiveStrength;
  }
  if (maintenanceLog) {
    maintenanceLog.rotation.z = day >= 9 ? -0.065 : day >= 4 ? 0.035 : 0;
    maintenanceLog.rotation.y = day >= 7 ? 0.045 : 0;
  }
  if (breakerSwitch) breakerSwitch.rotation.z = day >= 7 ? -0.42 : 0.42;

  // Recorder evidence leaves a single, persistent fingerprint on the bedroom mirror.
  const recorderTrace = scene.getObjectByName('memory-trace-archive-recorder');
  if (recorderTrace) recorderTrace.visible = inspected.includes('archive-recorder');

  // Every repeatedly inspected object keeps its own faint fingerprint trace.
  for (const id of ['mirror','desk-drawer','drawer-paper','photo','clock','note','archive-files']) {
    const mark = scene.getObjectByName(`memory-trace-${id}`);
    if (mark) mark.visible = Boolean(traceMap[id]);
  }
  const mirrorStrength = traceStrength('mirror');
  if (mirrorFrame) { mirrorFrame.rotation.y = -0.018*TRACE_OFFSET_SCALE*mirrorStrength; mirrorFrame.position.x = 2.55 + 0.035*TRACE_OFFSET_SCALE*mirrorStrength; }
  if (mirror) { mirror.rotation.y = -0.012*TRACE_OFFSET_SCALE*mirrorStrength; mirror.position.x = 2.55 + 0.035*TRACE_OFFSET_SCALE*mirrorStrength; }
  if (deskDrawer) {
    const drawerRepetitions = getDrawerRepetitions(traceMap);
    deskDrawer.position.z = getDrawerRestZ(drawerRepetitions);
    deskDrawer.rotation.x = drawerRepetitions ? 0.018 * TRACE_OFFSET_SCALE * getTraceStrength(drawerRepetitions) : 0;
  }
  // The photo also receives a choice-driven tilt in applyChoiceRoomChanges, so keep both offsets.
  if (photoFrame) photoFrame.rotation.z = (day >= 8 ? -0.035 : 0) - 0.022 * TRACE_OFFSET_SCALE * traceStrength('photo');
  const clock = scene.getObjectByName('clock');
  if (clock) clock.rotation.z = 0.012 * TRACE_OFFSET_SCALE * traceStrength('clock');
}


/** Small prop shifts reflect the player's accumulated trust/doubt choices. */
export function applyChoiceRoomChanges(scene: THREE.Scene, day: number, dailyChoices: readonly string[]): void {
  const trust = dailyChoices.filter(choice => choice.endsWith(':trust')).length;
  const doubt = dailyChoices.filter(choice => choice.endsWith(':doubt')).length;
  const leaning = trust > doubt ? 1 : doubt > trust ? -1 : 0;
  const photo = scene.getObjectByName('photo-frame');
  const photoImage = scene.getObjectByName('photo-image');
  const paperA = scene.getObjectByName('paper-scrap-a');
  const paperB = scene.getObjectByName('paper-scrap-b');
  const cable = scene.getObjectByName('bedside-cable-loop');
  const archiveFile = scene.getObjectByName('archive-files');
  const inspectionCounts = (scene.userData.inspectionCounts ?? {}) as Record<string, number>;
  const photoRepetitions = getTraceMap(inspectionCounts).photo ?? 0;
  const photoTraceTilt = photoRepetitions ? -0.022 * TRACE_OFFSET_SCALE * getTraceStrength(photoRepetitions) : 0;
  if (photo) photo.rotation.z = (day >= 8 ? -0.035 : 0) + leaning * 0.018 + photoTraceTilt;
  if (photoImage) photoImage.rotation.z = (day >= 8 ? -0.035 : 0) + leaning * 0.018;
  if (paperA) paperA.position.x = 1.25 + leaning * 0.12;
  if (paperB) paperB.position.z = 0.72 - leaning * 0.1;
  if (cable) cable.rotation.z = leaning * 0.22;
  if (archiveFile) archiveFile.rotation.x = leaning * 0.025;
}

export function applyRoomReturnChanges(scene: THREE.Scene, returnCount: number, dailyChoices: readonly string[] = []): void {
  const count = Number.isFinite(returnCount) ? Math.max(0, Math.min(8, Math.floor(returnCount))) : 0;
  const trust = dailyChoices.filter(choice => choice.endsWith(':trust')).length;
  const doubt = dailyChoices.filter(choice => choice.endsWith(':doubt')).length;
  const leaning = trust > doubt ? 1 : doubt > trust ? -1 : 0;
  const paper = scene.getObjectByName('paper-scrap-b');
  const adapter = scene.getObjectByName('bedside-adapter');
  if (paper) {
    paper.position.x = 1.55 - count * 0.012;
    paper.position.z = 0.72 - leaning * 0.1 + count * 0.015;
    paper.rotation.y = 0.31 - count * 0.025;
  }
  if (adapter) {
    adapter.position.x = -2.98 + count * 0.012;
    adapter.position.z = -2.62 - count * 0.008;
    adapter.rotation.y = count * 0.018;
  }

  // The room's lighting and chair subtly lose their original alignment after each return.
  // All offsets are bounded and reset to the authored layout when count is zero.
  const ceilingLight = scene.getObjectByName('bedroom-ceiling-light') as THREE.PointLight | null;
  if (ceilingLight) {
    ceilingLight.position.x = -2.5 + count * 0.018;
    ceilingLight.position.z = -1.1 - count * 0.012;
  }

  const chair = scene.getObjectByName('desk-chair-memory-group');
  if (chair) chair.rotation.y = count * 0.012;
}

export function createRoom(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  interactables: RoomInteractable[]
) {
const surfaceTextureCache = new Map<'plaster' | 'wood' | 'fabric', THREE.DataTexture>();

function makeSurfaceTexture(kind: 'plaster' | 'wood' | 'fabric'): THREE.DataTexture {
  const cached = surfaceTextureCache.get(kind);
  if (cached) return cached;
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      const hash = (x * 374761393 + y * 668265263) >>> 0;
      const noise = ((Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0) % 23) - 11;
      const broadWear = Math.round(Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2.4) * 5);
      const grain = noise + broadWear;
      const plasterVariation = kind === 'plaster'
        ? grain - (Math.sin(x * 0.035 + y * 0.021) > 0.92 ? 15 : 0)
        : 0;
      const woodVariation = kind === 'wood'
        ? Math.round(Math.sin(y * 0.72 + Math.sin(x * 0.16) * 2) * 7) + noise
        : 0;
      const fabricVariation = kind === 'fabric'
        ? ((x % 4 === 0 || y % 4 === 0) ? -7 : 2) + noise * 0.55
        : 0;
      const variation = plasterVariation + woodVariation + fabricVariation;
      const value = Math.max(0, Math.min(255, 218 + variation));
      pixels[index] = value;
      pixels[index + 1] = value;
      pixels[index + 2] = value;
      pixels[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(kind === 'plaster' ? 2.5 : 2, kind === 'plaster' ? 1.8 : 2);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  surfaceTextureCache.set(kind, texture);
  return texture;
}
const materials = {
  wall: new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.98, map: makeSurfaceTexture('plaster'), bumpMap: makeSurfaceTexture('plaster'), bumpScale: 0.018 }),
  floor: new THREE.MeshStandardMaterial({ color: 0x292522, roughness: 0.96, map: makeSurfaceTexture('wood'), bumpMap: makeSurfaceTexture('wood'), bumpScale: 0.012 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x39291f, roughness: 0.92, map: makeSurfaceTexture('wood'), bumpMap: makeSurfaceTexture('wood'), bumpScale: 0.009 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.82 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x55504b, roughness: 1, map: makeSurfaceTexture('fabric'), bumpMap: makeSurfaceTexture('fabric'), bumpScale: 0.01 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x77716a, metalness: 0.65, roughness: 0.38 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x171b22, metalness: 0.45, roughness: 0.16 }),
  woodEdge: new THREE.MeshStandardMaterial({ color: 0x59402e, roughness: 0.76 }),
  brass: new THREE.MeshStandardMaterial({ color: 0x88704b, metalness: 0.58, roughness: 0.42 }),
  paperLight: new THREE.MeshStandardMaterial({ color: 0xd1c3a6, roughness: 1 }),
  fabricSeam: new THREE.MeshStandardMaterial({ color: 0x71685f, roughness: 1 }),
};

function box(name: string, size: [number, number, number], pos: [number, number, number], mat: THREE.Material, solid = true) {
  return createBox(scene, colliders, name, size, pos, mat, solid);
}
function addInteractable(mesh: THREE.Object3D, id: string, title: string, copy: string, action?: 'choice' | 'puzzle' | 'sleep', hitObjects: THREE.Object3D[] = []) {
  interactables.push({ mesh, id, title, copy, action, hitObjects });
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
// The right corridor wall opens into a compact archive annex.
box('hall-right-upper', [.2, 3.5, 4.8], [1.7, 1.65, -13.6], materials.wall);
box('hall-right-lower', [.2, 3.5, 4.8], [1.7, 1.65, -6.4], materials.wall);
box('archive-floor', [6.1, .2, 6.2], [4.85, -.12, -10], materials.floor, false);
// The archive's east wall has a doorway into a compact maintenance room.
box('archive-outer-wall-upper', [.2, 3.5, 1.9], [7.9, 1.65, -10.35], materials.wall);
box('archive-outer-wall-lower', [.2, 3.5, 1.9], [7.9, 1.65, -13.85], materials.wall);
box('maintenance-floor', [4.8, .2, 5.4], [10.4, -.12, -12.1], materials.floor, false);
box('maintenance-east-wall', [.2, 3.5, 5.4], [12.8, 1.65, -12.1], materials.wall);
box('maintenance-front-wall', [4.8, 3.5, .2], [10.4, 1.65, -9.4], materials.wall);
box('maintenance-back-wall', [4.8, 3.5, .2], [10.4, 1.65, -14.8], materials.wall);
box('maintenance-ceiling', [4.8, .2, 5.4], [10.4, 3.4, -12.1], materials.dark, false);

// A narrow workbench and two optional records make the annex worth exploring
// without changing the eight clues required by the main ending.
box('maintenance-bench', [1.9, .14, .75], [10.4, .82, -13.55], materials.wood);
box('maintenance-bench-leg-left', [.1, .82, .1], [9.58, .41, -13.55], materials.wood);
box('maintenance-bench-leg-right', [.1, .82, .1], [11.22, .41, -13.55], materials.wood);
const maintenanceLog = box('maintenance-log', [.52, .025, .36], [10.4, .91, -13.55], materials.paperLight, false);
addInteractable(maintenanceLog, 'maintenance-log', '관리실 작업 일지', '작업 일지에는 짧은 점검 기록이 남아 있다. “복도 조명은 고장 난 적이 없다. 누군가 지나갈 때만 스스로 꺼진다.” 마지막 줄의 날짜는 아직 오지 않은 내일이다.');
const breakerPanel = box('maintenance-breaker-panel', [.035, .82, .68], [12.67, 1.62, -11.1], materials.metal, false);
const breakerSwitch = box('maintenance-breaker-switch', [.045, .22, .11], [12.625, 1.62, -11.1], materials.dark, false);
addInteractable(breakerPanel, 'maintenance-breaker', '낡은 분전반', '분전반의 스위치는 모두 켜져 있다. 그런데 복도 조명 회로 옆에는 작은 메모가 붙어 있다. “불을 끄는 건 전기가 아니다.”', undefined, [breakerSwitch]);

// Optional investigation props: these add narrative texture but never count as
// mandatory campaign clues, so existing day objectives and ending requirements stay intact.
const archiveCabinet = box('archive-cabinet', [.72, 1.28, .52], [2.45, .66, -8.25], materials.wood);
// The cabinet sits beside the archive entrance; slightly expand its collision footprint
// to cover the protruding frame and prevent the player clipping through its edge.
colliders.push(new THREE.Box3().setFromObject(archiveCabinet).expandByVector(new THREE.Vector3(.1, 0, .1)));
box('archive-cabinet-top', [.78, .07, .57], [2.45, 1.335, -8.25], materials.woodEdge, false);
const archiveCabinetDrawer = box('archive-cabinet-drawer', [.58, .24, .035], [2.45, .98, -7.975], materials.metal, false);
const archiveCabinetHandle = box('archive-cabinet-handle', [.16, .035, .035], [2.45, .99, -7.94], materials.brass, false);
addInteractable(archiveCabinet, 'archive-cabinet', '기록실의 잠긴 서랍장', '서랍장에는 오래된 분류표가 붙어 있다. 가장 위 칸만 잠겨 있고, 손잡이에는 최근에 만진 듯한 온기가 남아 있다.', undefined, [archiveCabinetDrawer, archiveCabinetHandle]);

const archiveIntercom = box('archive-intercom', [.09, .42, .34], [7.58, 1.62, -12.15], materials.metal, false);
const intercomSpeaker = box('archive-intercom-speaker', [.018, .2, .2], [7.525, 1.64, -12.15], materials.dark, false);
const intercomButton = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), materials.brass);
intercomButton.position.set(7.51, 1.43, -12.02);
scene.add(intercomButton);
addInteractable(archiveIntercom, 'archive-intercom', '기록실 내부 호출기', '호출기에는 수신 기록이 없다. 그런데 스피커 구멍 안쪽에서 방금 네가 이곳에 들어올 때 냈던 발소리가 아주 작게 반복된다.', undefined, [intercomSpeaker, intercomButton]);

const maintenanceCassette = box('maintenance-cassette', [.34, .055, .24], [9.55, .94, -13.55], materials.dark, false);
const cassetteLabel = box('maintenance-cassette-label', [.19, .008, .08], [9.55, .972, -13.55], materials.paperLight, false);
addInteractable(maintenanceCassette, 'maintenance-cassette', '점검용 카세트테이프', '카세트 라벨에는 날짜 대신 “재생하지 말 것”이라고 적혀 있다. 테이프 릴은 멈춰 있는데, 케이스 안쪽에서는 재생이 끝난 듯한 따뜻한 열기가 느껴진다.', undefined, [cassetteLabel]);
box('maintenance-pipe', [3.6, .075, .075], [10.4, 3.02, -14.42], materials.metal, false);
box('maintenance-cable-tray', [2.8, .045, .12], [11.35, 2.78, -10.05], materials.dark, false);
box('archive-back-wall', [6.2, 3.5, .2], [4.85, 1.65, -13.1], materials.wall);
box('archive-front-wall', [6.2, 3.5, .2], [4.85, 1.65, -6.9], materials.wall);
box('archive-ceiling', [6.2, .2, 6.2], [4.85, 3.4, -10], materials.dark, false);
box('archive-shelf', [.55, 2.1, 2.6], [7.35, 1.05, -10.2], materials.wood);
box('archive-desk', [1.7, .16, .8], [4.45, .85, -11.55], materials.wood);
const recorder = box('archive-recorder', [.42, .18, .3], [4.45, 1.03, -11.55], materials.metal, false);
addInteractable(recorder, 'archive-recorder', '오래된 녹음기', '녹음기에는 짧은 음성이 남아 있다. “첫 번째 날부터 누군가 당신의 선택을 기록했다.” 음성 끝에는 당신과 똑같은 숨소리가 들린다.');
const archiveFile = box('archive-files', [.72, .08, .48], [6.95, 1.15, -8.65], new THREE.MeshStandardMaterial({ color: 0x9b8060, roughness: 1 }), false);
addInteractable(archiveFile, 'archive-files', '분류되지 않은 기록철', '기록철에는 아홉 개의 날짜와 열 개의 아침이 적혀 있다. 마지막 페이지에는 “관찰자와 관찰 대상은 같은 사람”이라는 문장이 있다.');
const archivePresence = new THREE.Group();
archivePresence.name = 'archive-presence';
archivePresence.position.set(6.25, 0, -11.7);
const archiveShade = new THREE.MeshBasicMaterial({ color: 0x010203 });
const archiveBody = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .92, 4, 8), archiveShade);
archiveBody.position.y = .82;
archivePresence.add(archiveBody);
const archiveHead = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 10), archiveShade);
archiveHead.position.set(0, 1.85, 0);
archivePresence.add(archiveHead);
archivePresence.visible = false;
scene.add(archivePresence);

// A false doorway briefly appears in the corridor on later days. It is deliberately
// non-colliding: it should disturb the player's sense of space, not block movement.
const corridorFalseDoor = new THREE.Group();
corridorFalseDoor.name = 'corridor-false-door';
const falseDoorFrameMat = new THREE.MeshStandardMaterial({ color: 0x211a16, roughness: 0.96 });
const falseDoorPanelMat = new THREE.MeshBasicMaterial({ color: 0x020305, transparent: true, opacity: 0.96, side: THREE.DoubleSide });
const falseDoorPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 2.05), falseDoorPanelMat);
falseDoorPanel.rotation.y = Math.PI / 2;
falseDoorPanel.position.set(-1.545, 1.12, -10.5);
corridorFalseDoor.add(falseDoorPanel);
for (const z of [-11.12, -9.88]) {
  const jamb = new THREE.Mesh(new THREE.BoxGeometry(.09, 2.28, .09), falseDoorFrameMat);
  jamb.position.set(-1.53, 1.14, z);
  corridorFalseDoor.add(jamb);
}
const falseDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(.09, .11, 1.32), falseDoorFrameMat);
falseDoorHeader.position.set(-1.53, 2.28, -10.5);
corridorFalseDoor.add(falseDoorHeader);
const falseDoorThreshold = new THREE.Mesh(new THREE.BoxGeometry(.12, .055, 1.25), materials.woodEdge);
falseDoorThreshold.position.set(-1.5, .035, -10.5);
corridorFalseDoor.add(falseDoorThreshold);
corridorFalseDoor.visible = false;
scene.add(corridorFalseDoor);

// A non-colliding corridor silhouette makes the world react even when the player
// skips optional inspection. It appears briefly at a distance based on daily attention.
const corridorShadow = new THREE.Group();
corridorShadow.name = 'corridor-shadow';
const corridorShadowMaterial = new THREE.MeshBasicMaterial({ color: 0x020304, transparent: true, opacity: 0.88, depthWrite: false });
const corridorShadowBody = new THREE.Mesh(new THREE.ConeGeometry(.29, 1.02, 9, 1), corridorShadowMaterial);
corridorShadowBody.position.set(0, .76, 0);
corridorShadowBody.rotation.z = -.035;
corridorShadow.add(corridorShadowBody);
const corridorShoulders = new THREE.Mesh(new THREE.CapsuleGeometry(.105, .48, 3, 7), corridorShadowMaterial);
corridorShoulders.rotation.z = Math.PI / 2;
corridorShoulders.position.set(0, 1.25, 0);
corridorShadow.add(corridorShoulders);
const corridorShadowArms = new THREE.Group();
corridorShadowArms.name = 'corridor-shadow-arms';
for (const side of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.name = side < 0 ? 'corridor-shadow-arm-left' : 'corridor-shadow-arm-right';
  pivot.position.set(side * .29, 1.23, side === -1 ? .015 : -.035);
  pivot.rotation.z = side * -.13 + (side === -1 ? .12 : -.04);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .075, .82, 7), corridorShadowMaterial);
  arm.position.y = -.39;
  pivot.add(arm);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(.065, 7, 6), corridorShadowMaterial);
  hand.scale.set(.72, 1.55, .72);
  hand.position.y = -.83;
  pivot.add(hand);
  corridorShadowArms.add(pivot);
}
corridorShadow.add(corridorShadowArms);
const corridorShadowLegs = new THREE.Group();
corridorShadowLegs.name = 'corridor-shadow-legs';
for (const side of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.name = side < 0 ? 'corridor-shadow-leg-left' : 'corridor-shadow-leg-right';
  pivot.position.set(side * .105, .38, 0);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(.065, .085, .78, 7), corridorShadowMaterial);
  leg.position.y = -.37;
  pivot.add(leg);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(.13, .09, .24), corridorShadowMaterial);
  foot.position.set(0, -.75, .055);
  pivot.add(foot);
  corridorShadowLegs.add(pivot);
}
corridorShadow.add(corridorShadowLegs);
const corridorShadowNeck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, .25, 7), corridorShadowMaterial);
corridorShadowNeck.position.set(.035, 1.39, 0);
corridorShadowNeck.rotation.z = -.16;
corridorShadow.add(corridorShadowNeck);
const corridorShadowHead = new THREE.Group();
corridorShadowHead.name = 'corridor-shadow-head';
const corridorShadowHeadShape = new THREE.Mesh(new THREE.SphereGeometry(.145, 10, 8), corridorShadowMaterial);
corridorShadowHeadShape.scale.set(.82, 1.34, .88);
corridorShadowHeadShape.position.set(.025, 0, .015);
corridorShadowHead.add(corridorShadowHeadShape);
corridorShadowHead.position.set(.055, 1.57, 0);
corridorShadow.add(corridorShadowHead);
corridorShadow.position.set(.68, 0, -8.75);
corridorShadow.visible = false;
scene.add(corridorShadow);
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
// Removed: the right-wall plaster slab was oriented perpendicular to the wall and protruded into the room.
box('plaster-patch-back', [1.2, .42, .025], [-2.55, 2.35, -3.87], plasterMat, false);
box('old-rug', [2.4, .035, 2.0], [.75, .015, -.25], new THREE.MeshStandardMaterial({ color: 0x40352d, roughness: 1 }), false);
box('loose-floorboard', [1.7, .045, .16], [.65, .025, 1.45], materials.wood, false);
box('loose-floorboard-2', [1.1, .045, .13], [-.65, .025, -2.0], materials.wood, false);

// Quiet signs of long-term use: low skirting, scattered paper, and a neglected power lead.
const trimMat = new THREE.MeshStandardMaterial({ color: 0x302820, roughness: 0.92 });
box('bedroom-baseboard-left', [.055, .16, 7.72], [-3.87, .015, 0], trimMat, false);
box('bedroom-baseboard-right', [.055, .16, 7.72], [3.87, .015, 0], trimMat, false);
box('bedroom-baseboard-front', [7.72, .16, .055], [0, .015, 3.87], trimMat, false);
box('hall-baseboard-left', [.055, .16, 11.7], [-1.57, .015, -10], trimMat, false);
box('paper-scrap-a', [.32, .012, .22], [1.25, .012, .9], materials.paperLight, false).rotation.y = -.24;
box('paper-scrap-b', [.24, .012, .16], [1.55, .013, .72], materials.paperLight, false).rotation.y = .31;
const bedsideCable = new THREE.Mesh(
  new THREE.TorusGeometry(.12, .012, 5, 18, Math.PI * 1.55),
  materials.dark
);
bedsideCable.name = 'bedside-cable-loop';
bedsideCable.rotation.x = Math.PI / 2;
bedsideCable.position.set(-2.95, .035, -2.45);
scene.add(bedsideCable);
box('bedside-adapter', [.12, .055, .09], [-2.98, .04, -2.62], materials.dark, false);

// Bed, bedside table, lamp, framed photograph, clock, mirror and note.
box('bed-frame', [2.5, .38, 3.1], [-2.25, .24, -.7], materials.wood);
// The bed frame owns the bed's collision volume. The mattress and pillow are
// visual/interactable surfaces only, avoiding stacked invisible collision boxes.
const mattress = box('mattress', [2.38, .32, 2.95], [-2.25, .58, -.7], materials.cloth, false);
box('pillow', [.88, .16, .5], [-2.25, .79, -1.7], new THREE.MeshStandardMaterial({ color: 0x8b8175, roughness: 1 }), false);
box('nightstand', [.85, .9, .8], [-2.45, .45, -2.7], materials.wood);
const photo = box('photo-frame', [.72, .9, .08], [-2.45, 1.35, -2.7], materials.metal, false);
const photoImage = box('photo-image', [.57, .72, .025], [-2.45, 1.35, -2.64], materials.glass, false);
// A narrow inner mat and four corner pins give the photograph a readable frame silhouette.
const photoInnerMat = box('photo-inner-mat', [.61, .76, .018], [-2.45, 1.35, -2.625], materials.woodEdge, false);
const photoPins: THREE.Object3D[] = [];
for (const [x, y] of [[-.29, -.37], [.29, -.37], [-.29, .37], [.29, .37]] as const) {
  const pin = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), materials.brass);
  pin.position.set(-2.45 + x, 1.35 + y, -2.57);
  scene.add(pin);
  photoPins.push(pin);
}
addInteractable(photo, 'photo', '낡은 사진', '사진 뒷면에는 희미하게 숫자 세 개가 적혀 있다. 첫 번째 숫자는 3이다. 나머지는 다른 물건에 남아 있을지 모른다.', undefined, [photoImage, photoInnerMat, ...photoPins]);
const clock = new THREE.Group(); clock.name = 'clock'; clock.position.set(-1.35, 2.55, -3.82); scene.add(clock);
const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .08, 32), materials.metal);
clockFace.rotation.x = Math.PI / 2; clock.add(clockFace);
const hand = new THREE.Mesh(new THREE.BoxGeometry(.025, .24, .025), new THREE.MeshStandardMaterial({ color: 0x171717 }));
hand.name = 'clock-hand';
hand.position.z = .055; hand.position.y = .08; clock.add(hand);
const clockTicks = new THREE.Group();
clockTicks.name = 'clock-ticks';
for (let i = 0; i < 12; i++) {
  const angle = (i / 12) * Math.PI * 2;
  const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 3 === 0 ? .035 : .018, i % 3 === 0 ? .075 : .045, .012), materials.dark);
  tick.position.set(Math.sin(angle) * .265, Math.cos(angle) * .265, .052);
  tick.rotation.z = -angle;
  clockTicks.add(tick);
}
clock.add(clockTicks);
addInteractable(clock, 'clock', '멈춰 있는 시계', '시계는 3시 17분에 멈춰 있다. 사진의 숫자와 쪽지의 문장을 함께 생각해 보자.');
// Move the mirror to the rear-right wall, fully visible from the room's central aisle.
const mirrorFrame = box('mirror-frame', [1.12, 1.72, .10], [2.55, 1.62, -3.82], materials.wood, false);
const mirror = box('mirror', [.94, 1.48, .035], [2.55, 1.62, -3.75], materials.glass, false);
const mirrorInnerLip = box('mirror-inner-lip', [1.0, 1.54, .025], [2.55, 1.62, -3.69], materials.woodEdge, false);
// A delayed silhouette appears on the mirror only while the player is looking at it.
const mirrorSilhouette = new THREE.Group(); mirrorSilhouette.name = 'mirror-silhouette'; mirrorSilhouette.position.set(2.55, 1.55, -3.715); scene.add(mirrorSilhouette);
const silhouetteMat = new THREE.MeshBasicMaterial({ color: 0x030405, transparent: true, opacity: .92, depthWrite: false });
const silhouetteBody = new THREE.Mesh(new THREE.BoxGeometry(.28, .72, .025), silhouetteMat); silhouetteBody.position.y = -.12; mirrorSilhouette.add(silhouetteBody);
const silhouetteHead = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 10), silhouetteMat); silhouetteHead.position.y = .38; mirrorSilhouette.add(silhouetteHead);
mirrorSilhouette.visible = false;
addInteractable(mirror, 'mirror', '흐릿한 거울', '거울 표면은 먼지로 뒤덮여 있다. 당신의 모습이 어렴풋이 비치지만, 움직임이 아주 조금 늦는 것 같다.', undefined, [mirrorFrame, mirrorInnerLip]);
addInteractable(mattress, 'bed', '낡은 침대', '침대에 누워 잠들 수 있을 것 같다. 하지만 방 안에 남은 흔적을 먼저 확인해야 하지 않을까?', 'sleep');
// A boarded window remains on the right wall, away from the mirror and furniture.
const windowFrame = box('window-frame', [.08, 1.55, 1.45], [3.82, 1.75, -1.8], materials.wood, false);
const windowGlass = box('window-dark-glass', [.035, 1.32, 1.22], [3.77, 1.75, -1.8], materials.glass, false);
const windowBoardA = box('window-board-a', [.09, .13, 1.5], [3.72, 1.35, -1.8], materials.wood, false);
const windowBoardB = box('window-board-b', [.09, .13, 1.5], [3.72, 2.0, -1.8], materials.wood, false);
addInteractable(windowFrame, 'boarded-window', '못 박힌 창문', '창문은 오래된 판자로 막혀 있다. 판자 틈 사이로 바깥의 빛이 거의 들어오지 않는다.', undefined, [windowGlass, windowBoardA, windowBoardB]);
// A complete writing desk placed along the right side, leaving the room's center aisle clear.
const desk = box('desk', [1.5, .16, .8], [2.55, .85, .35], materials.wood);
box('desk-leg-front-left', [.12, .85, .12], [1.95, .4, .02], materials.wood);
box('desk-leg-front-right', [.12, .85, .12], [3.15, .4, .02], materials.wood);
box('desk-leg-back-left', [.12, .85, .12], [1.95, .4, .68], materials.wood);
box('desk-leg-back-right', [.12, .85, .12], [3.15, .4, .68], materials.wood);
// Thin edge bands and a pair of lower stretchers make the desk read as joined timber.
box('desk-front-edge', [1.46, .045, .045], [2.55, .755, .735], materials.woodEdge, false);
box('desk-back-edge', [1.46, .045, .045], [2.55, .755, -.035], materials.woodEdge, false);
box('desk-left-edge', [.045, .045, .72], [1.81, .755, .35], materials.woodEdge, false);
box('desk-right-edge', [.045, .045, .72], [3.29, .755, .35], materials.woodEdge, false);
box('desk-stretcher-front', [1.12, .075, .07], [2.55, .34, .08], materials.woodEdge, false);
const deskDrawer = new THREE.Group();
deskDrawer.name = 'desk-drawer';
deskDrawer.position.set(2.55, .68, .35);
scene.add(deskDrawer);
const drawerBody = new THREE.Mesh(new THREE.BoxGeometry(1.12, .22, .58), materials.wood);
drawerBody.name = 'desk-drawer-body';
deskDrawer.add(drawerBody);
const drawerPull = new THREE.Mesh(new THREE.BoxGeometry(.18, .045, .035), materials.metal);
drawerPull.name = 'desk-drawer-pull';
drawerPull.position.set(0, 0, -.305);
deskDrawer.add(drawerPull);
addInteractable(deskDrawer, 'desk-drawer', '책상 서랍', '서랍 안에는 오래된 종이 몇 장이 들어 있다.');
const drawerPaper = new THREE.Group();
drawerPaper.name = 'drawer-paper';
drawerPaper.position.set(0, .125, -.015);
drawerPaper.visible = false;
deskDrawer.add(drawerPaper);
const paperSheet = new THREE.Mesh(
  new THREE.BoxGeometry(.48, .012, .34),
  new THREE.MeshStandardMaterial({ color: 0xc7b995, roughness: 1 })
);
paperSheet.name = 'drawer-paper-sheet';
drawerPaper.add(paperSheet);
const paperMark = new THREE.Mesh(
  new THREE.BoxGeometry(.24, .004, .018),
  new THREE.MeshBasicMaterial({ color: 0x51483b })
);
paperMark.position.set(0, .009, -.07);
drawerPaper.add(paperMark);
addInteractable(drawerPaper, 'drawer-paper', '서랍 속 메모', '종이에는 짧은 문장이 적혀 있다. “문이 열렸다고 해서, 밖이 출구라는 뜻은 아니다.” 누군가 이 방을 나간 뒤에도 돌아온 흔적이 남아 있다.');
// A small chair is tucked under the front edge, not across the walking route.
box('desk-chair-seat', [.72, .14, .62], [2.55, .48, 1.12], materials.wood);
box('desk-chair-back', [.72, .85, .12], [2.55, .88, 1.42], materials.wood);
box('desk-chair-leg-a', [.09, .48, .09], [2.27, .22, .9], materials.wood);
box('desk-chair-leg-b', [.09, .48, .09], [2.83, .22, .9], materials.wood);
box('desk-chair-rear-leg-a', [.09, .48, .09], [2.27, .22, 1.34], materials.wood);
box('desk-chair-rear-leg-b', [.09, .48, .09], [2.83, .22, 1.34], materials.wood);
box('desk-chair-back-rail', [.56, .07, .045], [2.55, .57, 1.35], materials.woodEdge, false);
box('desk-chair-side-brace-a', [.055, .07, .34], [2.27, .35, 1.12], materials.woodEdge, false);
box('desk-chair-side-brace-b', [.055, .07, .34], [2.83, .35, 1.12], materials.woodEdge, false);
const deskChairMemoryGroup = new THREE.Group();
deskChairMemoryGroup.name = 'desk-chair-memory-group';
deskChairMemoryGroup.position.set(2.55, 0, 1.12);
scene.add(deskChairMemoryGroup);
for (const partName of [
  'desk-chair-seat','desk-chair-back','desk-chair-leg-a','desk-chair-leg-b',
  'desk-chair-rear-leg-a','desk-chair-rear-leg-b','desk-chair-back-rail',
  'desk-chair-side-brace-a','desk-chair-side-brace-b'
]) {
  const part = scene.getObjectByName(partName);
  if (part) deskChairMemoryGroup.attach(part);
}
const note = box('note', [.42, .03, .32], [2.55, .945, .35], new THREE.MeshStandardMaterial({ color: 0xb8a98b }), false);
addInteractable(note, 'note', '접힌 쪽지', '쪽지에는 “사진의 숫자를 앞에 쓰고, 시계에 적힌 분을 뒤에 붙여라”라고 적혀 있다. 세 단서를 연결하면 세 자리 숫자가 된다.');
// Door at the end of the hall.
const doorPivot = new THREE.Group();
doorPivot.position.set(-1.08, 1.35, -15.82); scene.add(doorPivot);
const door = new THREE.Mesh(new THREE.BoxGeometry(2.16, 2.7, .12), materials.wood);
door.position.set(1.08, 0, 0); door.castShadow = false; doorPivot.add(door);
// Small hardware gives the exit a recognizable scale and a more believable silhouette.
const doorHandle = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), materials.brass);
doorHandle.position.set(.28, -.06, .105);
doorPivot.add(doorHandle);
for (const hingeY of [-.92, .92]) {
  const hinge = new THREE.Mesh(new THREE.BoxGeometry(.055, .2, .035), materials.metal);
  hinge.position.set(.075, hingeY, .085);
  doorPivot.add(hinge);
}
const doorCollider = new THREE.Box3(new THREE.Vector3(-1.08, 0, -15.9), new THREE.Vector3(1.08, 2.7, -15.74));
colliders.push(doorCollider);
// The person stays mostly hidden behind the right side of the exit wall.
const outsideFigure = new THREE.Group(); outsideFigure.position.set(1.42, 0, -16.72); scene.add(outsideFigure);
const figureMat = new THREE.MeshBasicMaterial({ color: 0x030405 });
const figureBody = new THREE.Mesh(new THREE.ConeGeometry(.34, 1.12, 9, 1), figureMat);
figureBody.position.set(.12, .79, 0);
figureBody.rotation.z = -.035;
outsideFigure.add(figureBody);
const figureShoulders = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .48, 3, 7), figureMat);
figureShoulders.rotation.z = Math.PI / 2;
figureShoulders.position.set(.12, 1.3, 0);
outsideFigure.add(figureShoulders);
const figureArms = new THREE.Group();
for (const side of [-1, 1]) {
  const armPivot = new THREE.Group();
  armPivot.position.set(.12 + side * .29, 1.34, side === -1 ? .015 : -.035);
  armPivot.rotation.z = side === -1 ? -.18 : .08;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .078, .86, 7), figureMat);
  arm.position.y = -.39;
  armPivot.add(arm);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(.065, 7, 6), figureMat);
  hand.scale.set(.72, 1.5, .72);
  hand.position.y = -.83;
  armPivot.add(hand);
  figureArms.add(armPivot);
}
outsideFigure.add(figureArms);
const figureHead = new THREE.Group(); figureHead.position.set(.16, 1.83, 0); figureHead.rotation.z = -.2; outsideFigure.add(figureHead);
const figureHeadShape = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), figureMat);
figureHeadShape.scale.set(.82, 1.36, .9);
figureHead.add(figureHeadShape);
const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x626a68 });
for (const [eyeX, eyeY] of [[-.065, .012], [.078, -.018]] as const) {
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.012, 6, 6), eyeMaterial);
  eye.position.set(eyeX, eyeY, .153);
  figureHead.add(eye);
}
const figureNeck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .085, .28, 7), figureMat);
figureNeck.position.set(-.025, -.22, 0);
figureNeck.rotation.z = .22;
figureHead.add(figureNeck);
outsideFigure.visible = false;
figureHead.position.x = .05;
const knob = pointLight(0xffc77b, 1.1, [.78, 1.25, -15.5], 2);
addInteractable(door, 'door', '복도 끝의 잠긴 문', '문에는 세 자리 숫자 잠금장치가 달려 있다. 방 안에서 찾은 단서를 조합해야 할 것 같다.', 'puzzle');

const ceilingLamp = pointLight(0xffc184, 4.0, [-2.5, 2.8, -1.1], 9);
ceilingLamp.name = 'bedroom-ceiling-light';
const hallwayLight = pointLight(0x8999bd, 3.2, [0, 2.5, -8.8], 8);
hallwayLight.name = 'hallway-light';
const archiveLight = pointLight(0x8791a8, 1.45, [4.9, 2.5, -10], 6.5);
archiveLight.name = 'archive-light';
pointLight(0xa5b3c8, 1.25, [10.4, 2.65, -11.8], 5.2);
void knob;

// Faint oil marks on repeatedly inspected items become clearer under the player's flashlight.
createMemoryFingerprint(scene, 'mirror', [2.55, 1.62, -3.724]);
createMemoryFingerprint(scene, 'desk-drawer', [2.55, .68, .054]);
createMemoryFingerprint(scene, 'drawer-paper', [2.55, .817, .34], [-Math.PI/2, 0, 0]);
createMemoryFingerprint(scene, 'photo', [-2.45, 1.35, -2.552]);
createMemoryFingerprint(scene, 'clock', [-1.35, 2.55, -3.772]);
createMemoryFingerprint(scene, 'note', [2.55, .967, .35], [-Math.PI/2, 0, 0]);
createMemoryFingerprint(scene, 'archive-files', [6.95, 1.195, -8.65], [-Math.PI/2, 0, 0]);
// The recorder's evidence leaves a faint print on the bedroom mirror after it is found.
createMemoryFingerprint(scene, 'archive-recorder', [2.55, 1.13, -3.724]);


  return {
    door,
    doorPivot,
    doorCollider,
    outsideFigure,
    figureBody,
    figureArms,
    figureHead,
    mirrorSilhouette,
    ceilingLamp,
    hallwayLight,
    archiveLight,
    archivePresence,
    corridorShadow,
    corridorShadowHead,
    corridorShadowArms,
    corridorShadowLegs,
    corridorFalseDoor
  };
}
