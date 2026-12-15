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
