import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { instantiateBoatModel } from './boatModel';
import { RIB_HULL } from '../engine/boatNavigation';

export interface LoadedCabinRibInstance {
  group: THREE.Group;
  propellers: THREE.Object3D[];
  dispose: () => void;
}

const BOAT_GLB_URL = '/assets/boats/cabin_rib.glb';
const boatLoader = new GLTFLoader();
let cachedBoatGltfPromise: Promise<GLTF> | null = null;

function loadCachedBoatGltf(): Promise<GLTF> {
  if (!cachedBoatGltfPromise) {
    cachedBoatGltfPromise = boatLoader.loadAsync(BOAT_GLB_URL).catch(error => {
      cachedBoatGltfPromise = null; // A transient fetch failure must not poison every later spawn.
      throw error;
    });
  }
  return cachedBoatGltfPromise;
}

export async function createCabinRibBoatInstance(): Promise<LoadedCabinRibInstance> {
  const gltf = await loadCachedBoatGltf();
  return instantiateBoatModel(gltf.scene, {
    name: 'cabin-rib-boat', bow: '-Z', scale: 1, draft: RIB_HULL.draft,
  });
}
