import * as THREE from 'three';
import { getNpcActionReaction, getNpcBehavior, getNpcProximityBehavior, getNpcRememberedTrackingPose, shouldMaintainNpcGaze } from './npc-behavior.ts';
import { createNpcMemory } from './npc-memory.ts';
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

export interface NpcPresenceFrame {
  dt: number;
  time: number;
  active: boolean;
  sprinting: boolean;
  stoppedRecently: boolean;
  inspectingRecently: boolean;
  repeatedInspections: number;
}

/** Owns the visitor's in-scene transforms while leaving story decisions in the story layer. */
export function createNpcController(options: NpcControllerOptions) {
  const { outsideFigure, figureBody, figureArms, figureHead, camera, startX, startZ } = options;
  const npcHeadWorld = new THREE.Vector3();
  const npcToPlayer = new THREE.Vector3();
  const cameraToNpc = new THREE.Vector3();
  const npcGazeDirection = new THREE.Vector3();
  const npcAwayDirection = new THREE.Vector3();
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
    const moodBlend = Math.min(1, dt * 1.8);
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

  function updatePresence(frame: NpcPresenceFrame) {
    if (!frame.active) return;
    const dx = outsideFigure.position.x - camera.position.x;
    const dz = outsideFigure.position.z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    const proximity = memory.updateProximity(distance);
    let targetX = startX;
    let targetZ = startZ;
    const actionReaction = getNpcActionReaction(
      frame.sprinting,
      frame.stoppedRecently,
      frame.inspectingRecently,
      frame.repeatedInspections
    );
    const actionDistance = proximity.retreatDistance + actionReaction.distanceOffset;
    if ((proximity.retreating || actionDistance > 0) && distance > 0.001) {
      npcAwayDirection.set(dx / distance, 0, dz / distance);
      targetX += npcAwayDirection.x * actionDistance;
      targetZ += npcAwayDirection.z * actionDistance;
    }
    const proximityBlend = Math.min(1, frame.dt * 1.35);
    outsideFigure.position.x = THREE.MathUtils.lerp(outsideFigure.position.x, targetX, proximityBlend);
    outsideFigure.position.z = THREE.MathUtils.lerp(outsideFigure.position.z, targetZ, proximityBlend);

    const trackingDx = camera.position.x - outsideFigure.position.x;
    const trackingDz = camera.position.z - outsideFigure.position.z;
    const playerBearing = Math.atan2(trackingDx, trackingDz);
    const relativeBearing = Math.atan2(
      Math.sin(playerBearing - outsideFigure.rotation.y),
      Math.cos(playerBearing - outsideFigure.rotation.y)
    );
    const tracking = memory.updateTracking({
      dx: trackingDx,
      dz: trackingDz,
      distance,
      currentBodyYaw: outsideFigure.rotation.y,
      relativeBearing,
      time: frame.time
    });
    const retreatYaw = proximity.retreating ? 0.24 : 0.08;
    outsideFigure.rotation.y = THREE.MathUtils.lerp(outsideFigure.rotation.y, tracking.bodyYaw, Math.min(1, frame.dt * 1.15));
    figureBody.rotation.y = THREE.MathUtils.lerp(figureBody.rotation.y, tracking.torsoYaw, Math.min(1, frame.dt * 1.4));
    figureArms.rotation.y = THREE.MathUtils.lerp(figureArms.rotation.y, tracking.torsoYaw * 0.55, Math.min(1, frame.dt * 1.2));
    const trackedHeadYaw = tracking.remembering || tracking.bodyYaw !== 0 ? tracking.headYaw : retreatYaw;
    figureHead.rotation.y = THREE.MathUtils.lerp(figureHead.rotation.y, trackedHeadYaw, proximityBlend);
    figureBody.rotation.z = THREE.MathUtils.lerp(figureBody.rotation.z, actionReaction.bodyTilt + (proximity.retreating ? 0.035 : 0), proximityBlend);
    figureArms.rotation.z = THREE.MathUtils.lerp(figureArms.rotation.z, actionReaction.armTilt, proximityBlend);
    figureHead.rotation.z = THREE.MathUtils.lerp(figureHead.rotation.z, moodTarget.headTilt + actionReaction.headTilt, proximityBlend);
  }

  return { setMood, clearMood, adjustMood, updateMood, updatePresence };
}
