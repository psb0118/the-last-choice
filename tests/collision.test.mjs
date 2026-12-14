import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createCollisionSystem } from '../src/collision.ts';

test('collision system blocks wall overlap but permits open space', () => {
  const wall = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 3, 1));
  const collision = createCollisionSystem([wall], { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, 0.28);
  assert.equal(collision.canOccupy(0, 0), false);
  assert.equal(collision.canOccupy(2, 0), true);
});

test('collision system respects room bounds and rejects invalid coordinates', () => {
  const collision = createCollisionSystem([], { minX: -3, maxX: 3, minZ: -4, maxZ: 4 });
  assert.equal(collision.canOccupy(-3.1, 0), false);
  assert.equal(collision.canOccupy(0, 4.1), false);
  assert.equal(collision.canOccupy(Number.NaN, 0), false);
});
