import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface LoadedTaksimTramInstance {
  group: THREE.Group;
  dispose: () => void;
}

const TRAM_GLB_URL = '/assets/vehicles/taksim_tram.glb';
const tramLoader = new GLTFLoader();
let cachedTramPromise: Promise<GLTF> | null = null;

function loadCachedTramGltf(): Promise<GLTF> {
  if (!cachedTramPromise) {
    cachedTramPromise = tramLoader.loadAsync(TRAM_GLB_URL);
  }
  return cachedTramPromise;
}

/**
 * Instantiates the extracted Beyoglu Nostalgic Taksim Tram with customized interior wood & velvet seats
 * matched to the crimson-and-cream exterior, semi-transparent saloon glass, and rail grounding at Y=0.
 */
export async function createTaksimTramInstance(): Promise<LoadedTaksimTramInstance> {
  const gltf = await loadCachedTramGltf();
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

    const restyleMat = (m: THREE.Material) => {
      const c = m.clone() as THREE.MeshStandardMaterial;
      if (c.map) c.map.colorSpace = THREE.SRGBColorSpace;
      c.emissiveIntensity = Math.min(c.emissiveIntensity || 0, 0.12);

      const mName = c.name || '';
      if (mName === 'cablock' || c.transparent) {
        // Clear reflective heritage tram saloon glass so customized interior shows crisply
        c.transparent = true;
        c.opacity = 0.28;
        c.roughness = 0.08;
        c.metalness = 0.15;
        c.depthWrite = false;
        mesh.castShadow = false;
      } else if (mName === 'tabantavan') {
        // Warm varnished mahogany interior ceiling & floorboards matching Taksim heritage tram
        c.color.set('#5a321d');
        c.roughness = 0.56;
        c.metalness = 0.06;
        mesh.castShadow = true;
      } else if (mName === 'koltuk') {
        // Deep crimson-burgundy leatherette / velvet bench seating matching the red exterior
        c.color.set('#7b1e23');
        c.roughness = 0.62;
        c.metalness = 0.05;
        mesh.castShadow = true;
      } else if (mName === 'demir') {
        // Brass / dark-bronze stanchion handrails & bogie ironwork
        c.color.set('#c4983d');
        c.roughness = 0.34;
        c.metalness = 0.78;
        mesh.castShadow = true;
      } else {
        c.envMapIntensity = 0.9;
        mesh.castShadow = true;
      }
      mesh.receiveShadow = true;
      clonedMaterials.push(c);
      return c;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(restyleMat);
    } else if (mesh.material) {
      mesh.material = restyleMat(mesh.material);
    }
  });

  // Normalize Taksim tram dimensions cleanly onto track rails (min.y = 0, ~9.2m long along +Z)
  cloned.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const pivot = new THREE.Group();

  // Orient longest horizontal axis along +Z
  if (rawSize.x > rawSize.z) {
    cloned.rotation.y = Math.PI * 0.5;
    cloned.updateMatrixWorld(true);
  }
  const alignedBox = new THREE.Box3().setFromObject(cloned);
  const alignedSize = alignedBox.getSize(new THREE.Vector3());
  const targetLen = 9.2;
  const scale = targetLen / Math.max(alignedSize.z, 0.01);
  cloned.scale.setScalar(scale);
  cloned.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const center = scaledBox.getCenter(new THREE.Vector3());
  cloned.position.set(-center.x, -scaledBox.min.y, -center.z);
  pivot.add(cloned);

  const outer = new THREE.Group();
  outer.name = 'taksim-tram';
  outer.add(pivot);

  return {
    group: outer,
    dispose: () => {
      for (const g of clonedGeometries) g.dispose();
      for (const m of clonedMaterials) m.dispose();
    },
  };
}
