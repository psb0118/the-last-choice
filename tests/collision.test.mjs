import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Scene } from 'three';
import { createCollisionSystem } from '../src/collision.ts';
import { createRoom } from '../src/room.ts';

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


test('collision uses a circular player footprint around box corners', () => {
  const obstacle = new Box3(new Vector3(0, 0, 0), new Vector3(1, 2, 1));
  const collision = createCollisionSystem([obstacle], { minX: -2, maxX: 3, minZ: -2, maxZ: 3 }, 0.28);

  // The corner is inside the old expanded square, but outside the player's circle.
  assert.equal(collision.canOccupy(-0.2, -0.2), true);
  // Moving slightly closer puts the player's circular footprint into the corner.
  assert.equal(collision.canOccupy(-0.19, -0.19), false);
  assert.equal(collision.canOccupy(-0.28, 0.5), true);
  assert.equal(collision.canOccupy(-0.279, 0.5), false);
});

test('room collision layout leaves a continuous route from bedroom to archive', () => {
  const scene = new Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);
  const collision = createCollisionSystem(
    colliders,
    { minX: -3.55, maxX: 7.55, minZ: -20.5, maxZ: 3.55 },
    0.28
  );

  for (const [x, z] of [[0, 0], [0, -3], [0, -5], [0, -8], [0, -10], [1.5, -10], [2.4, -10], [4, -10], [6, -10]]) {
    assert.equal(collision.canOccupy(x, z), true, `expected open route at ${x}, ${z}`);
  }
  assert.equal(collision.canOccupy(2.45, -8.25), false, 'archive entrance cabinet must block player movement');
  assert.equal(collision.canOccupy(3.95, 0), false, 'right bedroom wall remains solid');
  assert.equal(collision.canOccupy(1.2, -4), false, 'bedroom rear wall remains solid outside the doorway');
});


test('walkable room regions prevent leaving the map through empty outer space', () => {
  const collision = createCollisionSystem([], {
    minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55,
    walkableRegions: [
      { minX: -3.55, maxX: 3.55, minZ: -3.8, maxZ: 3.55 },
      { minX: -1.45, maxX: 1.45, minZ: -16, maxZ: -3.55 },
      { minX: 1.45, maxX: 7.75, minZ: -13, maxZ: -7 },
      { minX: 7.65, maxX: 12.45, minZ: -14.6, maxZ: -9.6 },
      { minX: -1.05, maxX: 1.05, minZ: -20.5, maxZ: -15.6 }
    ]
  });
  assert.equal(collision.canOccupy(0, 0), true, 'bedroom floor remains walkable');
  assert.equal(collision.canOccupy(0, -8), true, 'hallway remains walkable');
  assert.equal(collision.canOccupy(5, -10), true, 'archive remains walkable');
  assert.equal(collision.canOccupy(10, -12), true, 'maintenance annex remains walkable');
  assert.equal(collision.canOccupy(0, -18), true, 'exit vestibule remains walkable');
  assert.equal(collision.canOccupy(8, 0), false, 'empty space east of the corridor is blocked');
  assert.equal(collision.canOccupy(5, 0), false, 'empty space outside the archive is blocked');
  assert.equal(collision.canOccupy(-2, -10), false, 'empty space west of the hallway is blocked');
});

test('real room collision keeps the full player footprint inside connected walkable areas', () => {
  const scene = new Scene();
  const colliders = [];
  const interactables = [];
  createRoom(scene, colliders, interactables);
  const collision = createCollisionSystem(colliders, {
    minX: -3.55, maxX: 12.5, minZ: -20.5, maxZ: 3.55,
    walkableRegions: [
      { minX: -3.55, maxX: 3.55, minZ: -3.8, maxZ: 3.55 },
      { minX: -1.45, maxX: 1.45, minZ: -16.0, maxZ: -3.55 },
      { minX: 1.45, maxX: 7.75, minZ: -13.0, maxZ: -7.0 },
      { minX: 7.65, maxX: 12.45, minZ: -14.6, maxZ: -9.6 },
      { minX: -1.05, maxX: 1.05, minZ: -20.5, maxZ: -15.6 }
    ]
  }, .28);

  for (const [x, z] of [[0, 0], [0, -3], [0, -5], [0, -8], [0, -10], [1.5, -10], [2.4, -10], [4, -10], [6, -10], [8, -12.1], [10, -12]]) {
    assert.equal(collision.canOccupy(x, z), true, `connected route should remain open at ${x}, ${z}`);
  }
  assert.equal(collision.canOccupy(-3.4, 0), false, 'player footprint cannot protrude through bedroom outer edge');
  assert.equal(collision.canOccupy(0, -5.0 + 0.0) && collision.canOccupy(1.3, -5), false,
    'player footprint cannot extend beyond the narrow hallway side wall');
  assert.equal(collision.canOccupy(8, 0), false, 'space outside the map remains blocked');
});

