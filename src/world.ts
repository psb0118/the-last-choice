import * as THREE from 'three';

const geometryCache = new Map<string, THREE.BoxGeometry>();

function getBoxGeometry(size: [number, number, number]) {
  const key = size.join('|');
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = new THREE.BoxGeometry(...size);
    geometryCache.set(key, geometry);
  }
  return geometry;
}

export function createBox(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  name: string,
  size: [number, number, number],
  pos: [number, number, number],
  material: THREE.Material,
  solid = true
) {
  const mesh = new THREE.Mesh(getBoxGeometry(size), material);
  mesh.name = name;
  mesh.position.set(...pos);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
  mesh.updateMatrixWorld(true);
  if (solid) {
    // These boxes are axis-aligned room geometry. Updating the world matrix first
    // prevents stale transforms from producing misplaced collision bounds.
    colliders.push(new THREE.Box3().setFromObject(mesh));
  }
  return mesh;
}

export function createPointLight(
  scene: THREE.Scene,
  color: number,
  intensity: number,
  pos: [number, number, number],
  distance: number
) {
  const light = new THREE.PointLight(color, intensity, distance, 2);
  light.position.set(...pos);
  scene.add(light);
  return light;
}
