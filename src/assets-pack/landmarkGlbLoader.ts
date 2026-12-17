import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const landmarkLoader = new GLTFLoader();

export async function loadNormalizedLandmarkGlb(
  url: string,
  targetHeightM: number,
  sinkBaseM = 0.15,
): Promise<{ group: THREE.Group; dispose: () => void }> {
  const gltf = await landmarkLoader.loadAsync(url);
  const scene = gltf.scene;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.push(mesh.geometry);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const cleanMat = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
      std.emissiveIntensity = Math.min(std.emissiveIntensity || 0, 0.12);
      std.envMapIntensity = 0.85;
      materials.push(m);
    };
    if (Array.isArray(mesh.material)) mesh.material.forEach(cleanMat);
    else if (mesh.material) cleanMat(mesh.material);
  });

  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const scale = targetHeightM / Math.max(size.y, 0.01);
  scene.scale.setScalar(scale);
  scene.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(scene);
  const center = scaledBox.getCenter(new THREE.Vector3());
  scene.position.set(-center.x, -scaledBox.min.y - sinkBaseM, -center.z);

  const group = new THREE.Group();
  group.add(scene);

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
