import * as THREE from 'three';

export function createPlayerMotor(
  camera: THREE.Camera,
  canOccupy: (x: number, z: number) => boolean
) {
  const inputDirection = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();

  function move(keys: ReadonlySet<string>, deltaSeconds: number, speed: number): boolean {
    const dt = Math.max(0, Math.min(deltaSeconds, 0.04));
    inputDirection.set(
      Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      0,
      Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
    );
    if (inputDirection.lengthSq() === 0 || dt === 0) return false;
    inputDirection.normalize();

    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, camera.up).normalize();

    const movement = forward.clone().multiplyScalar(-inputDirection.z)
      .add(right.clone().multiplyScalar(inputDirection.x))
      .multiplyScalar(speed * dt);
    const nextX = camera.position.x + movement.x;
    const nextZ = camera.position.z + movement.z;
    const oldX = camera.position.x;
    const oldZ = camera.position.z;

    // Resolve axes separately so the player can slide along walls instead of sticking.
    if (canOccupy(nextX, oldZ)) camera.position.x = nextX;
    if (canOccupy(camera.position.x, nextZ)) camera.position.z = nextZ;
    return Math.abs(camera.position.x - oldX) + Math.abs(camera.position.z - oldZ) > 0.0001;
  }
  return { move };
}
