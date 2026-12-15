export interface GazeBlinkPosition {
  x: number;
  z: number;
  advance: number;
}

/** Move the pursuer forward only a short distance, preserving a readable safety gap. */
export function getGazeBlinkPosition(
  playerX: number,
  playerZ: number,
  pursuerX: number,
  pursuerZ: number,
  minDistance = 2.8,
  maxAdvance = 1.25,
): GazeBlinkPosition {
  const dx = playerX - pursuerX;
  const dz = playerZ - pursuerZ;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance <= minDistance || distance === 0) {
    return { x: pursuerX, z: pursuerZ, advance: 0 };
  }
  const advance = Math.min(maxAdvance, distance - minDistance);
  return { x: pursuerX + (dx / distance) * advance, z: pursuerZ + (dz / distance) * advance, advance };
}

export type PursuerExitReason = 'escaped' | 'caught' | null;

export function getPursuerExitReason(input: {
  returnedToBedroom: boolean;
  distance: number;
  elapsedMs: number;
  hideStartedAt: number;
}): PursuerExitReason {
  if (input.returnedToBedroom) return 'escaped';
  if (input.distance < 0.92 || input.elapsedMs > 9000
    || (input.elapsedMs > 3600 && input.hideStartedAt === 0)) return 'caught';
  return null;
}

export function hasPursuerHideSucceeded(hidingNow: boolean, hidingElapsedMs: number, requiredMs: number): boolean {
  return hidingNow && Number.isFinite(hidingElapsedMs) && hidingElapsedMs >= Math.max(0, requiredMs);
}

export interface PursuerAnimationPose {
  gait: number;
  oppositeGait: number;
  bodyBounce: number;
  armSwing: [number, number];
  legSwing: [number, number];
  headTarget: number;
  headTilt: number;
}

export function getPursuerAnimationPose(
  elapsedMs: number,
  gaitWeight: number,
  headIntensity: number,
  observed: boolean,
  headSnapDirection: number,
): PursuerAnimationPose {
  const phase = (Number.isFinite(elapsedMs) ? elapsedMs : 0) / 1000;
  const safeGait = Number.isFinite(gaitWeight) ? Math.max(0, gaitWeight) : 0;
  const safeHead = Number.isFinite(headIntensity) ? Math.max(0, headIntensity) : 0;
  const gait = Math.sin(phase * 9.2);
  const oppositeGait = Math.sin(phase * 9.2 + Math.PI);
  const headDrift = Math.sin(phase * 2.1) * 0.16 * safeHead;
  const headSnap = (Number.isFinite(headSnapDirection) ? headSnapDirection : 0) * 0.34 * safeHead;
  return {
    gait,
    oppositeGait,
    bodyBounce: Math.abs(gait) * 0.045 * safeGait,
    armSwing: [gait * 0.38 * safeGait, oppositeGait * 0.38 * safeGait],
    legSwing: [oppositeGait * 0.27 * safeGait, gait * 0.27 * safeGait],
    headTarget: observed ? Math.sin(phase * 1.3) * 0.035 : headDrift + headSnap,
    headTilt: observed ? 0.025 : Math.sin(phase * 1.7) * 0.13,
  };
}
