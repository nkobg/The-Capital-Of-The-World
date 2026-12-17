import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { instantiateBoatModel } from './boatModel';
import { FERRY_HULL } from '../engine/boatNavigation';

export interface LoadedPasabahceFerryInstance {
  group: THREE.Group;
  dispose: () => void;
}

const FERRY_GLB_URL = '/assets/boats/pasabahce_ferry.glb';
const ferryLoader = new GLTFLoader();
let cachedFerryPromise: Promise<GLTF> | null = null;

function loadCachedFerryGltf(): Promise<GLTF> {
  if (!cachedFerryPromise) {
    cachedFerryPromise = ferryLoader.loadAsync(FERRY_GLB_URL).catch(error => {
      cachedFerryPromise = null;
      throw error;
    });
  }
  return cachedFerryPromise;
}

export async function createPasabahceFerryInstance(): Promise<LoadedPasabahceFerryInstance> {
  const gltf = await loadCachedFerryGltf();
  // Supplied GLB: 36m long, bow +Z, authored waterline y=0, keel y=-0.95.
  // Preserve the existing 1.35 world scale, not a second arbitrary axis correction.
  return instantiateBoatModel(gltf.scene, {
    name: 'pasabahce-vapur-ferry', bow: '+Z', scale: 1.35, draft: FERRY_HULL.draft,
  });
}
