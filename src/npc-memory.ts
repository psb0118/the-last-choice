import { getNpcBehavior, shouldMaintainNpcGaze, type NpcBehavior } from './npc-behavior.ts';

export interface NpcGazeMemoryInput {
  isWatching: boolean;
  dt: number;
  time: number;
  hasArchiveEvidence: boolean;
}

/** Stores short-lived gaze observations about the player without owning any scene objects. */
export function createNpcMemory() {
  let sustainedGazeMs = 0;
  let lastSeenAt = Number.NEGATIVE_INFINITY;
  let avoidGazeUntil = 0;
  let avoidGazeOffset = 0.52;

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

  function reset() {
    sustainedGazeMs = 0;
    lastSeenAt = Number.NEGATIVE_INFINITY;
    avoidGazeUntil = 0;
    avoidGazeOffset = 0.52;
  }

  return { updateGaze, reset };
}
