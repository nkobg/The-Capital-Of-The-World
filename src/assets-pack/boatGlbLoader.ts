import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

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
    cachedBoatGltfPromise = boatLoader.loadAsync(BOAT_GLB_URL);
  }
  return cachedBoatGltfPromise;
}

export async function createCabinRibBoatInstance(): Promise<LoadedCabinRibInstance> {
  const gltf = await loadCachedBoatGltf();
  const cloned = gltf.scene.clone(true) as THREE.Group;

  const propellers: THREE.Object3D[] = [];
  const clonedGeometries: THREE.BufferGeometry[] = [];
  const clonedMaterials: THREE.Material[] = [];

  cloned.traverse((obj) => {
    if (
      obj.name.startsWith('Propeller_Starboard') ||
      obj.name.startsWith('Propeller_Port')
    ) {
      propellers.push(obj);
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const isGlass = mesh.name.startsWith('Glass_');
    mesh.castShadow = !isGlass;
    mesh.receiveShadow = true;

    if (mesh.geometry) {
      mesh.geometry = mesh.geometry.clone();
      clonedGeometries.push(mesh.geometry);
    }

    const cloneMat = (m: THREE.Material) => {
      const c = m.clone();
      const std = c as THREE.MeshStandardMaterial;
      if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
      if (isGlass) {
        std.transparent = true;
        std.opacity = 0.42;
        std.roughness = 0.08;
        std.metalness = 0.15;
        std.depthWrite = false;
      } else if (/Navigation_/i.test(std.name)) {
        std.emissiveIntensity = 0.28;
      } else {
        std.envMapIntensity = 0.85;
      }
      clonedMaterials.push(c);
      return c;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(cloneMat);
    } else if (mesh.material) {
      mesh.material = cloneMat(mesh.material);
    }
  });

  // Bow in raw OBJ points toward -Z; rotate 180 deg so local +Z is bow-forward matching yaw=atan2(x,z)
  const orientPivot = new THREE.Group();
  cloned.rotation.y = Math.PI;
  cloned.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(cloned);
  const center = box.getCenter(new THREE.Vector3());
  cloned.position.set(-center.x, -box.min.y - 0.18, -center.z);
  orientPivot.add(cloned);

  const outer = new THREE.Group();
  outer.name = 'cabin-rib-boat';
  outer.add(orientPivot);

  return {
    group: outer,
    propellers,
    dispose: () => {
      for (const g of clonedGeometries) g.dispose();
      for (const m of clonedMaterials) m.dispose();
    },
  };
}
