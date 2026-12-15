import { getNpcBehavior, getNpcProximityBehavior, getNpcRememberedTrackingPose, shouldMaintainNpcGaze, type NpcBehavior, type NpcProximityBehavior, type NpcRememberedTrackingPose } from './npc-behavior.ts';

export interface NpcGazeMemoryInput {
  isWatching: boolean;
  dt: number;
  time: number;
  hasArchiveEvidence: boolean;
}

export interface NpcTrackingMemoryInput {
  dx: number;
  dz: number;
  distance: number;
  currentBodyYaw: number;
  relativeBearing: number;
  time: number;
}

/** Stores short-lived observations about the player without owning any scene objects. */
export function createNpcMemory() {
  let sustainedGazeMs = 0;
  let lastSeenAt = Number.NEGATIVE_INFINITY;
  let avoidGazeUntil = 0;
  let avoidGazeOffset = 0.52;
  let proximityActive = false;
  let lastKnownWorldYaw = 0;
  let lastKnownAt = Number.NEGATIVE_INFINITY;

  function updateGaze(input: NpcGazeMemoryInput): {
    maintainingGaze: boolean;
    avoidingGaze: boolean;
    behavior: NpcBehavior;
  } {
    const { isWatching, dt, time, hasArchiveEvidence } = input;
    if (isWatching) {
      sustainedGazeMs += Math.max(0, Number.isFinite(dt) ? dt : 0) * 1000;
      lastSeenAt = time;
    } else {
      sustainedGazeMs = Math.max(0, sustainedGazeMs - Math.max(0, Number.isFinite(dt) ? dt : 0) * 1800);
    }
    const maintainingGaze = shouldMaintainNpcGaze(isWatching, time - lastSeenAt);
    const behavior = getNpcBehavior(sustainedGazeMs, hasArchiveEvidence);
    if (behavior.avoidGaze && avoidGazeUntil < time) {
      avoidGazeUntil = time + 1350;
      avoidGazeOffset = behavior.gazeYawOffset;
      sustainedGazeMs = 0;
    }
    return { maintainingGaze, avoidingGaze: time < avoidGazeUntil, behavior: { ...behavior, gazeYawOffset: avoidGazeOffset } };
  }

  function updateProximity(distance: number): NpcProximityBehavior {
    const result = getNpcProximityBehavior(distance, proximityActive);
    proximityActive = result.retreating;
    return result;
  }

  function updateTracking(input: NpcTrackingMemoryInput): NpcRememberedTrackingPose {
    const { dx, dz, distance, currentBodyYaw, relativeBearing, time } = input;
    if (distance < 9 && Math.abs(relativeBearing) <= 1.15) lastKnownAt = time;
    const tracking = getNpcRememberedTrackingPose(
      dx, dz, distance, currentBodyYaw, lastKnownWorldYaw, time - lastKnownAt
    );
    lastKnownWorldYaw = tracking.memoryYaw;
    return tracking;
  }

  function reset() {
    sustainedGazeMs = 0;
    lastSeenAt = Number.NEGATIVE_INFINITY;
    avoidGazeUntil = 0;
    avoidGazeOffset = 0.52;
    proximityActive = false;
    lastKnownWorldYaw = 0;
    lastKnownAt = Number.NEGATIVE_INFINITY;
  }

  return { updateGaze, updateProximity, updateTracking, reset };
}
