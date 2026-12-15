export type NpcBehavior = {
  avoidGaze: boolean;
  evidenceCaution: boolean;
  gazeYawOffset: number;
  distanceOffset: number;
};

/** The visitor reacts to sustained attention and to the player's recorded discoveries. */
export function getNpcBehavior(gazeDurationMs: number, hasArchiveEvidence: boolean): NpcBehavior {
  const avoidGaze = Number.isFinite(gazeDurationMs) && gazeDurationMs >= 2200;
  return {
    avoidGaze,
    evidenceCaution: hasArchiveEvidence,
    gazeYawOffset: avoidGaze ? 0.52 : 0,
    distanceOffset: hasArchiveEvidence ? 0.16 : 0
  };
}

/** Keeps the visitor's gaze for a brief beat after the player looks away. */
export function shouldMaintainNpcGaze(isWatching: boolean, elapsedSinceLookAwayMs: number, holdDurationMs = 1050): boolean {
  if (isWatching) return true;
  return Number.isFinite(elapsedSinceLookAwayMs) && elapsedSinceLookAwayMs >= 0 && elapsedSinceLookAwayMs < holdDurationMs;
}

export type NpcProximityBehavior = { retreating: boolean; retreatDistance: number };

/** Uses hysteresis so the visitor does not jitter at the approach boundary. */
export function getNpcProximityBehavior(distance: number, wasRetreating: boolean): NpcProximityBehavior {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : Number.POSITIVE_INFINITY;
  const retreating = safeDistance < (wasRetreating ? 4.1 : 3.2);
  return { retreating, retreatDistance: retreating ? 0.78 : 0 };
}


export type NpcTrackingPose = { bodyYaw: number; torsoYaw: number; headYaw: number; influence: number };

/** Turns the visitor toward a nearby player, with a restrained range and smooth falloff. */
export function getNpcTrackingPose(dx: number, dz: number, distance: number): NpcTrackingPose {
  if (![dx, dz, distance].every(Number.isFinite) || distance >= 9 || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, influence: 0 };
  }
  const influence = Math.max(0, Math.min(1, (9 - distance) / 5.5));
  const angle = Math.max(-0.82, Math.min(0.82, Math.atan2(dx, dz)));
  const bodyYaw = angle * influence;
  return {
    bodyYaw,
    torsoYaw: angle * 0.09 * influence,
    headYaw: 0.08 + (angle - bodyYaw) * 0.35 * influence,
    influence
  };
}


export type NpcRememberedTrackingPose = {
  bodyYaw: number;
  torsoYaw: number;
  headYaw: number;
  memoryYaw: number;
  remembering: boolean;
};

/** Holds the last visible bearing briefly when the player moves behind the visitor. */
export function getNpcRememberedTrackingPose(
  dx: number,
  dz: number,
  distance: number,
  currentBodyYaw: number,
  lastKnownWorldYaw: number,
  elapsedSinceSeenMs: number,
  holdDurationMs = 1450
): NpcRememberedTrackingPose {
  const values = [dx, dz, distance, currentBodyYaw, lastKnownWorldYaw, elapsedSinceSeenMs];
  if (!values.every(Number.isFinite) || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, memoryYaw: lastKnownWorldYaw, remembering: false };
  }

  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const playerYaw = Math.atan2(dx, dz);
  const relativeYaw = wrap(playerYaw - currentBodyYaw);
  const inFront = distance < 9 && Math.abs(relativeYaw) <= 1.15;
  const remembering = !inFront && distance < 9 && elapsedSinceSeenMs >= 0 && elapsedSinceSeenMs < holdDurationMs;
  const targetYaw = inFront ? playerYaw : remembering ? lastKnownWorldYaw : 0;
  const memoryYaw = inFront ? playerYaw : lastKnownWorldYaw;
  const influence = inFront || remembering
    ? Math.max(0, Math.min(1, (9 - distance) / 5.5))
    : 1;
  const delta = wrap(targetYaw - currentBodyYaw);
  const limitedDelta = Math.max(-0.82, Math.min(0.82, delta));
  const bodyYaw = currentBodyYaw + limitedDelta * influence;
  const torsoYaw = limitedDelta * 0.09 * influence;
  const headYaw = 0.08 + (delta - limitedDelta) * 0.35 * influence;

  return { bodyYaw, torsoYaw, headYaw, memoryYaw, remembering };
}


export type NpcActionReaction = {
  bodyTilt: number;
  armTilt: number;
  headTilt: number;
  distanceOffset: number;
};

/** Gives restrained physical feedback to the player's recent movement and investigation. */
export function getNpcActionReaction(
  sprinting: boolean,
  stoppedRecently: boolean,
  inspectingRecently: boolean,
  repeatedInspections: number
): NpcActionReaction {
  const repeats = Number.isFinite(repeatedInspections) ? Math.max(0, Math.min(5, repeatedInspections)) : 0;
  if (sprinting) {
    return { bodyTilt: 0.065, armTilt: -0.11, headTilt: -0.075, distanceOffset: 0.2 };
  }
  if (inspectingRecently) {
    const attention = Math.min(1, repeats / 3);
    return {
      bodyTilt: 0.018 + attention * 0.018,
      armTilt: -0.035 - attention * 0.025,
      headTilt: -0.035 - attention * 0.035,
      distanceOffset: attention * 0.12
    };
  }
  if (stoppedRecently) {
    return { bodyTilt: -0.025, armTilt: 0.025, headTilt: 0.045, distanceOffset: 0 };
  }
  return { bodyTilt: 0, armTilt: 0, headTilt: 0, distanceOffset: 0 };
}

import * as THREE from 'three';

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
  let sustainedGazeMs = 0;
  let lastSeenAt = Number.NEGATIVE_INFINITY;
  let avoidGazeUntil = 0;
  let avoidGazeOffset = 0.52;
  let proximityActive = false;
  let lastKnownWorldYaw = 0;
  let lastKnownAt = Number.NEGATIVE_INFINITY;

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
    if (isWatchingNpc) {
      sustainedGazeMs += dt * 1000;
      lastSeenAt = time;
    } else {
      sustainedGazeMs = Math.max(0, sustainedGazeMs - dt * 1800);
    }
    const maintainingGaze = shouldMaintainNpcGaze(isWatchingNpc, time - lastSeenAt);
    const behavior = getNpcBehavior(sustainedGazeMs, hasArchiveEvidence);
    if (behavior.avoidGaze && avoidGazeUntil < time) {
      avoidGazeUntil = time + 1350;
      avoidGazeOffset = behavior.gazeYawOffset;
      sustainedGazeMs = 0;
    }
    const avoidingGaze = time < avoidGazeUntil;
    const playerDirection = npcToPlayer.subVectors(camera.position, outsideFigure.position).normalize();
    const naturalHeadYaw = maintainingGaze && !avoidingGaze
      ? THREE.MathUtils.clamp(Math.atan2(playerDirection.x, playerDirection.z) * 0.55, -0.32, 0.32)
      : moodTarget.headYaw;
    const gazeHeadYaw = avoidingGaze ? moodTarget.headYaw + avoidGazeOffset : naturalHeadYaw;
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
    const proximity = getNpcProximityBehavior(distance, proximityActive);
    proximityActive = proximity.retreating;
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
    if (distance < 9 && Math.abs(relativeBearing) <= 1.15) lastKnownAt = frame.time;
    const tracking = getNpcRememberedTrackingPose(
      trackingDx,
      trackingDz,
      distance,
      outsideFigure.rotation.y,
      lastKnownWorldYaw,
      frame.time - lastKnownAt
    );
    lastKnownWorldYaw = tracking.memoryYaw;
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
