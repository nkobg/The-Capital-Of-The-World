import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedPasabahceFerryInstance {
  group: THREE.Group;
  dispose: () => void;
}

const FERRY_GLB_URL = '/assets/boats/pasabahce_ferry.glb';
const ferryLoader = new GLTFLoader();
let cachedFerryPromise: Promise<GLTF> | null = null;

function loadCachedFerryGltf(): Promise<GLTF> {
  if (!cachedFerryPromise) {
    cachedFerryPromise = ferryLoader.loadAsync(FERRY_GLB_URL);
  }
  return cachedFerryPromise;
}

export async function createPasabahceFerryInstance(): Promise<LoadedPasabahceFerryInstance> {
  const gltf = await loadCachedFerryGltf();
  const cloned = gltf.scene.clone(true) as THREE.Group;

  const clonedGeometries: THREE.BufferGeometry[] = [];
  const clonedMaterials: THREE.Material[] = [];

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (mesh.geometry) {
      mesh.geometry = mesh.geometry.clone();
      clonedGeometries.push(mesh.geometry);
    }

    const fixMat = (m: THREE.Material) => {
      const c = m.clone() as THREE.MeshStandardMaterial;
      if (c.map) c.map.colorSpace = THREE.SRGBColorSpace;
      c.emissiveIntensity = Math.min(c.emissiveIntensity || 0, 0.1);
      c.envMapIntensity = 0.85;
      clonedMaterials.push(c);
      return c;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(fixMat);
    } else if (mesh.material) {
      mesh.material = fixMat(mesh.material);
    }

    const isGlass = Boolean((mesh.material as THREE.Material)?.transparent);
    mesh.castShadow = !isGlass;
    mesh.receiveShadow = true;
  });

  const outer = new THREE.Group();
  outer.name = 'pasabahce-vapur-ferry';
  outer.scale.setScalar(1.35);
  outer.add(cloned);

  return {
    group: outer,
    dispose: () => {
      for (const g of clonedGeometries) g.dispose();
      for (const m of clonedMaterials) m.dispose();
    },
  };
}
