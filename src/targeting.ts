import type * as THREE from 'three';

export type Targetable = { mesh: THREE.Object3D; hitObjects?: readonly THREE.Object3D[] };

/** Finds the registered interactable that owns a raycast hit, including nested meshes. */
export function findInteractableAncestor<T extends Targetable>(
  object: THREE.Object3D,
  interactables: readonly T[]
): T | null {
  let current: THREE.Object3D | null = object;
  while (current) {
    const candidate = current;
    const match = interactables.find(item => item.mesh === candidate || item.hitObjects?.includes(candidate));
    if (match) return match;
    current = current.parent;
  }
  return null;
}


/** Keeps interaction prompts and actions within a believable reach of the player. */
export function isWithinInteractionRange(distance: number, maxDistance = 3.2): boolean {
  return Number.isFinite(distance) && distance >= 0 && distance <= maxDistance;
}

/** Avoids repeating high-cost pointer targeting work more often than its schedule allows. */
export function isRefreshDue(now: number, nextRefreshAt: number): boolean {
  return Number.isFinite(now) && Number.isFinite(nextRefreshAt) && now + 0.01 >= nextRefreshAt;
}
