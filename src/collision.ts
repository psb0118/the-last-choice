import type * as THREE from 'three';

export type WorldBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export function createCollisionSystem(
  colliders: readonly THREE.Box3[],
  bounds: WorldBounds,
  radius = 0.28
) {
  function canOccupy(x: number, z: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
    return !colliders.some(box =>
      x > box.min.x - radius && x < box.max.x + radius
      && z > box.min.z - radius && z < box.max.z + radius
    );
  }
  return { canOccupy };
}
