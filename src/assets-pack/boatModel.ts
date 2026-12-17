import * as THREE from 'three';

export interface BoatModelSpec {
  name: string;
  /** The GLB's authored bow axis; movement and hull masks always use local +Z. */
  bow: '+Z' | '-Z';
  scale: number;
  draft: number;
}

/** Clone resources once per instance, retaining authored PBR/textures and material sharing. */
export function instantiateBoatModel(source: THREE.Group, spec: BoatModelSpec) {
  const visual = source.clone(true);
  const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const propellers: THREE.Object3D[] = [];
  visual.traverse(obj => {
    // Multi-primitive GLTF nodes become a named Group with named Mesh children.
    // Animate only the pivot, not both pivot and children (which double-spins blades).
    const isPropeller = (name: string) => /^Propeller_(Starboard|Port)/.test(name);
    if (isPropeller(obj.name) && !isPropeller(obj.parent?.name ?? '')) propellers.push(obj);
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const originalGeometry = mesh.geometry;
    if (!geometries.has(originalGeometry)) geometries.set(originalGeometry, originalGeometry.clone());
    mesh.geometry = geometries.get(originalGeometry)!;
    const cloneMaterial = (original: THREE.Material) => {
      if (!materials.has(original)) {
        const material = original.clone();
        const pbr = material as THREE.MeshStandardMaterial;
        if (pbr.map) pbr.map.colorSpace = THREE.SRGBColorSpace;
        if (pbr.emissiveMap) pbr.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        // Normal/roughness/metalness textures stay linear. Keep authored glass alpha,
        // tint, navigation colours, emissive strength and texture assignments intact.
        if (material.transparent && material.opacity < 1) material.depthWrite = false;
        materials.set(original, material);
      }
      return materials.get(original)!;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cloneMaterial) : cloneMaterial(mesh.material);
    const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.castShadow = !meshMaterials.every(m => m.transparent && m.opacity < 1);
    mesh.receiveShadow = true;
  });
  // Keep the raw node transforms (including propeller pivots) below an orientation pivot.
  const pivot = new THREE.Group();
  pivot.rotation.y = spec.bow === '-Z' ? Math.PI : 0;
  pivot.scale.setScalar(spec.scale);
  pivot.add(visual);
  pivot.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(pivot);
  const center = bounds.getCenter(new THREE.Vector3());
  pivot.position.set(-center.x, -bounds.min.y - spec.draft, -center.z);
  const group = new THREE.Group();
  group.name = spec.name;
  group.add(pivot);
  let disposed = false;
  return {
    group, propellers,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const geometry of geometries.values()) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      // Textures belong to the cached GLB, not to this instance.
    },
  };
}
