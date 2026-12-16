import type * as THREE from 'three';

export type WorldRegion = { minX: number; maxX: number; minZ: number; maxZ: number };
export type WorldBounds = WorldRegion & { walkableRegions?: readonly WorldRegion[] };

export function createCollisionSystem(
  colliders: readonly THREE.Box3[],
  bounds: WorldBounds,
  radius = 0.28
) {
  const safeRadius = Number.isFinite(radius) ? Math.max(0, radius) : 0.28;
  const radiusSquared = safeRadius * safeRadius;

  const footprintOffsets = bounds.walkableRegions
    ? Array.from({ length: 8 }, (_, index) => {
        const angle = (Math.PI * 2 * index) / 8;
        return [Math.cos(angle) * safeRadius, Math.sin(angle) * safeRadius] as const;
      })
    : [];

  function canOccupy(x: number, z: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return false;
    if (bounds.walkableRegions && !footprintOffsets.every(([offsetX, offsetZ]) => {
      const footprintX = x + offsetX;
      const footprintZ = z + offsetZ;
      return footprintX >= bounds.minX && footprintX <= bounds.maxX &&
        footprintZ >= bounds.minZ && footprintZ <= bounds.maxZ &&
        bounds.walkableRegions!.some(region =>
          footprintX >= region.minX && footprintX <= region.maxX &&
          footprintZ >= region.minZ && footprintZ <= region.maxZ
        );
    })) return false;

    return !colliders.some(box => {
      // Find the closest point on the box in the horizontal plane. This models
      // the player's circular footprint without treating empty box corners as solid.
      const closestX = Math.max(box.min.x, Math.min(x, box.max.x));
      const closestZ = Math.max(box.min.z, Math.min(z, box.max.z));
      const dx = x - closestX;
      const dz = z - closestZ;
      return dx * dx + dz * dz < radiusSquared;
    });
  }

  return { canOccupy };
}
