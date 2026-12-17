import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type CatGlbKind = 'walk' | 'gajuannie' | 'sleeping';

export type WalkCatCoatId =
  | 'warm-tabby'
  | 'silver-grey'
  | 'ginger-sarman'
  | 'calico-cream';

export interface WalkCatCoatPackage {
  id: WalkCatCoatId;
  label: string;
  tintRgb: [number, number, number];
}

// Keep the existing IDs, but describe tints honestly: the walking asset is a
// tuxedo cat, not four different UV layouts or breed-specific coat patterns.
export const WALK_CAT_COAT_PACKAGES: WalkCatCoatPackage[] = [
  { id: 'warm-tabby', label: 'Warm Tuxedo Street Cat', tintRgb: [1.0, 0.97, 0.92] },
  { id: 'silver-grey', label: 'Cool Tuxedo Sokak Kedisi', tintRgb: [0.83, 0.87, 0.92] },
  { id: 'ginger-sarman', label: 'Warm-toned Tuxedo Cat', tintRgb: [1.08, 0.85, 0.64] },
  { id: 'calico-cream', label: 'Cream-tinted Tuxedo Cat', tintRgb: [1.06, 1.02, 0.94] },
];

export interface LoadedGlbCatInstance {
  kind: CatGlbKind;
  coatLabel: string;
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  action: THREE.AnimationAction | null;
  dispose: () => void;
}

const GLB_URLS: Record<CatGlbKind, string> = {
  walk: '/assets/cats/cat_walk.glb',
  gajuannie: '/assets/cats/cats_gajuannie.glb',
  sleeping: '/assets/cats/sleeping_cat.glb',
};

const loader = new GLTFLoader();
const gltfPromiseCache = new Map<CatGlbKind, Promise<GLTF>>();

function loadCachedGltf(kind: CatGlbKind): Promise<GLTF> {
  let cached = gltfPromiseCache.get(kind);
  if (!cached) {
    cached = loader.loadAsync(GLB_URLS[kind]).catch((error: unknown) => {
      // A temporary download failure must not poison every subsequent instance.
      gltfPromiseCache.delete(kind);
      throw error;
    });
    gltfPromiseCache.set(kind, cached);
  }
  return cached;
}

function createCatMaterial(
  source: THREE.Material,
  kind: CatGlbKind,
  coat: WalkCatCoatId,
): THREE.Material {
  // The GLBs have unrelated UV atlases. Repainting them with pixels sampled
  // from the sleeper destroyed faces, paws, and even the bench and paving.
  // Clone instead: retain alpha (especially the eye shell), sidedness, map
  // resolution/sampling, and the scan's KHR_materials_unlit baked lighting.
  const material = source.clone();
  material.name = `${source.name}_${coat}`;
  const isEye = /eye/i.test(source.name);
  if (kind !== 'gajuannie' && !isEye) {
    const tint = WALK_CAT_COAT_PACKAGES.find(pkg => pkg.id === coat)!.tintRgb;
    (material as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(...tint));
  }
  if (material instanceof THREE.MeshStandardMaterial) {
    material.metalness = 0;
    material.roughness = isEye ? 0.16 : 0.82;
    material.envMapIntensity = isEye ? 1.15 : 0.62;
  }
  return material;
}

export async function createNormalizedGlbCat(
  kind: CatGlbKind,
  walkCoat: WalkCatCoatId = 'warm-tabby',
): Promise<LoadedGlbCatInstance> {
  // Each model is independently usable; a sleeper failure cannot hide walkers
  // or bench cats, and there is no canvas/image-readback dependency.
  const gltf = await loadCachedGltf(kind);
  const clonedRoot = SkeletonUtils.clone(gltf.scene) as THREE.Group;
  const geometries = new Set<THREE.BufferGeometry>();
  const skeletons = new Set<THREE.Skeleton>();
  const materialClones = new Map<THREE.Material, THREE.Material>();

  const cloneMaterial = (source: THREE.Material) => {
    let cloned = materialClones.get(source);
    if (!cloned) {
      cloned = createCatMaterial(source, kind, walkCoat);
      materialClones.set(source, cloned);
    }
    return cloned;
  };
  clonedRoot.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    // Static scans can use frustum culling; a skinned gait changes its bounds.
    if (obj instanceof THREE.SkinnedMesh) {
      obj.frustumCulled = false;
      skeletons.add(obj.skeleton);
    }
    obj.geometry = obj.geometry.clone();
    geometries.add(obj.geometry);
    obj.material = Array.isArray(obj.material)
      ? obj.material.map(cloneMaterial)
      : cloneMaterial(obj.material);
  });

  let mixer: THREE.AnimationMixer | null = null;
  let action: THREE.AnimationAction | null = null;
  if (kind === 'walk' && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedRoot);
    action = mixer.clipAction(gltf.animations[0]);
    action.play();
    mixer.update(0);
  }
  clonedRoot.updateMatrixWorld(true);
  // Vertex bounds, not a rotated local AABB: the sleeping mesh's authored
  // rotation otherwise gives it the wrong length and an off-center pivot.
  const rawBox = new THREE.Box3().setFromObject(clonedRoot, true);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const targetLengthM = kind === 'walk' ? 0.62 : kind === 'gajuannie' ? 2.05 : 0.58;
  const normScale = targetLengthM / Math.max(rawSize.x, rawSize.z, 0.001);
  const pivot = new THREE.Group();
  pivot.scale.setScalar(normScale);
  pivot.position.set(
    -rawCenter.x * normScale,
    -rawBox.min.y * normScale,
    -rawCenter.z * normScale,
  );
  // Normalization lives outside the authored hierarchy and animation tracks.
  pivot.add(clonedRoot);
  const group = new THREE.Group();
  group.name = `cat-glb-${kind}`;
  group.add(pivot);

  let disposed = false;
  return {
    kind,
    coatLabel: kind === 'walk'
      ? WALK_CAT_COAT_PACKAGES.find(pkg => pkg.id === walkCoat)!.label
      : kind === 'sleeping' ? 'Sleeping Quay Cat' : 'Bench Pair of Istanbul Cats',
    group,
    mixer,
    action,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      mixer?.stopAllAction();
      mixer?.uncacheRoot(clonedRoot);
      for (const geometry of geometries) geometry.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      for (const material of materialClones.values()) material.dispose();
      // Maps belong to the cached GLTF, not to an individual cat.
    },
  };
}
