import * as THREE from 'three';
import { createNpcMemory } from './npc-memory.ts';
import { getNpcMoodBlend } from './npc-behavior.ts';
export * from './npc-behavior.ts';

export interface NpcMoodTarget {
  x: number;
  z: number;
  bodyTilt: number;
  armTilt: number;
  headYaw: number;
  headTilt: number;
}

export interface NpcControllerOptions {
  outsideFigure: THREE.Group;
  figureBody: THREE.Object3D;
  figureArms: THREE.Object3D;
  figureHead: THREE.Object3D;
  camera: THREE.Camera;
  startX: number;
  startZ: number;
}

/** Owns the visitor's in-scene transforms during the final conversation. */
export function createNpcController(options: NpcControllerOptions) {
  const { outsideFigure, figureBody, figureArms, figureHead, camera, startX, startZ } = options;
  const npcHeadWorld = new THREE.Vector3();
  const npcToPlayer = new THREE.Vector3();
  const cameraToNpc = new THREE.Vector3();
  const npcGazeDirection = new THREE.Vector3();
  let moodActive = false;
  let moodTarget: NpcMoodTarget = {
    x: startX, z: startZ, bodyTilt: 0, armTilt: 0, headYaw: 0.08, headTilt: 0
  };
  const memory = createNpcMemory();

  function setMood(target: NpcMoodTarget) {
    moodTarget = target;
    moodActive = true;
  }

  function clearMood() {
    moodActive = false;
  }

  function adjustMood(delta: Partial<NpcMoodTarget>) {
    moodTarget = {
      ...moodTarget,
      ...Object.fromEntries(Object.entries(delta).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)))
    };
  }

  function updateMood(dt: number, time: number, storyVisible: boolean, hasArchiveEvidence: boolean) {
    if (!moodActive || !storyVisible) return;
    const moodBlend = getNpcMoodBlend(dt);
    outsideFigure.position.x = THREE.MathUtils.lerp(outsideFigure.position.x, moodTarget.x, moodBlend);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, moodTarget.z, moodBlend);
    figureBody.rotation.z = THREE.MathUtils.lerp(figureBody.rotation.z, moodTarget.bodyTilt, moodBlend);
    figureArms.rotation.z = THREE.MathUtils.lerp(figureArms.rotation.z, moodTarget.armTilt, moodBlend);

    figureHead.getWorldPosition(npcHeadWorld);
    npcGazeDirection.copy(camera.getWorldDirection(npcGazeDirection)).normalize();
    cameraToNpc.subVectors(npcHeadWorld, camera.position).normalize();
    const gazeAlignment = npcGazeDirection.dot(cameraToNpc);
    const isWatchingNpc = gazeAlignment > 0.78;
    const gazeMemory = memory.updateGaze({ isWatching: isWatchingNpc, dt, time, hasArchiveEvidence });
    const maintainingGaze = gazeMemory.maintainingGaze;
    const behavior = gazeMemory.behavior;
    const avoidingGaze = gazeMemory.avoidingGaze;
    const playerDirection = npcToPlayer.subVectors(camera.position, outsideFigure.position).normalize();
    const naturalHeadYaw = maintainingGaze && !avoidingGaze
      ? THREE.MathUtils.clamp(Math.atan2(playerDirection.x, playerDirection.z) * 0.55, -0.32, 0.32)
      : moodTarget.headYaw;
    const gazeHeadYaw = avoidingGaze ? moodTarget.headYaw + behavior.gazeYawOffset : naturalHeadYaw;
    const evidenceHeadTilt = behavior.evidenceCaution ? -0.055 : 0;
    const gazeHeadTilt = moodTarget.headTilt + evidenceHeadTilt + (maintainingGaze && !avoidingGaze ? -0.025 : 0);
    const evidenceTargetZ = moodTarget.z + (behavior.evidenceCaution ? behavior.distanceOffset : 0);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, evidenceTargetZ, moodBlend);
    figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, gazeHeadYaw, moodBlend);
    figureHead.rotation.z = THREE.MathUtils.lerp(figureHead.rotation.z, gazeHeadTilt, moodBlend);
  }

  return { setMood, clearMood, adjustMood, updateMood };
}
