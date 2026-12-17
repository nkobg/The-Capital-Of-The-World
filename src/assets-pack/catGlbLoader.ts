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

export const WALK_CAT_COAT_PACKAGES: WalkCatCoatPackage[] = [
  { id: 'warm-tabby', label: 'Warm Tabby Street Cat', tintRgb: [1.0, 0.97, 0.92] },
  { id: 'silver-grey', label: 'Silver Tabby Sokak Kedisi', tintRgb: [0.83, 0.87, 0.92] },
  { id: 'ginger-sarman', label: 'Ginger Sarman Cat', tintRgb: [1.08, 0.85, 0.64] },
  { id: 'calico-cream', label: 'Cream Calico Cat', tintRgb: [1.06, 1.02, 0.94] },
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

let sleepingFurTilePromise: Promise<ImageData | null> | null = null;
const walkCoatTexCache = new Map<WalkCatCoatId, THREE.CanvasTexture>();
const sleepCoatTexCache = new Map<WalkCatCoatId, THREE.CanvasTexture>();
const benchCoatTexCache = new Map<WalkCatCoatId, THREE.CanvasTexture>();

function loadCachedGltf(kind: CatGlbKind): Promise<GLTF> {
  let cached = gltfPromiseCache.get(kind);
  if (!cached) {
    cached = loader.loadAsync(GLB_URLS[kind]);
    gltfPromiseCache.set(kind, cached);
  }
  return cached;
}

function getSleepingImageFromGltf(gltf: GLTF): CanvasImageSource | null {
  let foundImg: CanvasImageSource | null = null;
  gltf.scene.traverse((obj) => {
    if (foundImg) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const map = (m as THREE.MeshStandardMaterial).map;
      const imgObj = map?.image as { width?: number } | null | undefined;
      if (imgObj && typeof imgObj.width === 'number' && imgObj.width > 0) {
        foundImg = imgObj as CanvasImageSource;
        return;
      }
    }
  });
  return foundImg;
}

/**
 * Extracts a clean, seamless 256x256 tabby fur patch from sleeping_cat.glb's embedded texture,
 * skipping dark UV-atlas background borders so the fur wraps naturally across every cat mesh.
 */
async function getSleepingFurTile(): Promise<ImageData | null> {
  if (!sleepingFurTilePromise) {
    sleepingFurTilePromise = (async () => {
      const sleepGltf = await loadCachedGltf('sleeping');
      const img = getSleepingImageFromGltf(sleepGltf);
      if (!img) return null;

      const srcW = (img as HTMLImageElement).width || 1024;
      const srcH = (img as HTMLImageElement).height || 512;
      const sampleW = Math.min(1024, srcW);
      const sampleH = Math.min(512, srcH);

      const scanCanvas = document.createElement('canvas');
      scanCanvas.width = sampleW;
      scanCanvas.height = sampleH;
      const scanCtx = scanCanvas.getContext('2d');
      if (!scanCtx) return null;

      scanCtx.drawImage(img, 0, 0, sampleW, sampleH);
      const srcData = scanCtx.getImageData(0, 0, sampleW, sampleH).data;

      // Collect clean fur pixels (avoid dark shadow/background pixels in the photogrammetry strip)
      const furSamples: number[] = [];
      for (let i = 0; i < srcData.length; i += 16) {
        const r = srcData[i];
        const g = srcData[i + 1];
        const b = srcData[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum >= 58 && lum <= 228) {
          furSamples.push(r, g, b);
        }
      }
      if (furSamples.length < 300) return null;

      // Also sample the cleanest contiguous tabby crop around (x: 0.44..0.54, y: 0.08..0.38)
      const tileSize = 256;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = tileSize;
      outCanvas.height = tileSize;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return null;

      const outData = outCtx.createImageData(tileSize, tileSize);
      const dst = outData.data;
      const sampleCount = furSamples.length / 3;

      for (let y = 0; y < tileSize; y++) {
        // Mirror-tile coordinates vertically & horizontally for zero seam edges
        const my = y < tileSize / 2 ? y : tileSize - 1 - y;
        const sy = Math.min(sampleH - 1, Math.floor((my / (tileSize / 2)) * (sampleH * 0.28) + sampleH * 0.06));
        for (let x = 0; x < tileSize; x++) {
          const mx = x < tileSize / 2 ? x : tileSize - 1 - x;
          const sx = Math.min(sampleW - 1, Math.floor((mx / (tileSize / 2)) * (sampleW * 0.14) + sampleW * 0.44));
          const sIdx = (sy * sampleW + sx) * 4;
          let r = srcData[sIdx];
          let g = srcData[sIdx + 1];
          let b = srcData[sIdx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          if (lum < 56) {
            const pick = ((x * 73 + y * 139) % sampleCount) * 3;
            r = furSamples[pick];
            g = furSamples[pick + 1];
            b = furSamples[pick + 2];
          }
          // Subtle directional tabby strand modulation
          const strand = 0.94 + 0.09 * Math.sin(x * 0.28 + Math.sin(y * 0.12) * 1.5);
          const dIdx = (y * tileSize + x) * 4;
          dst[dIdx] = Math.min(255, Math.round(r * strand));
          dst[dIdx + 1] = Math.min(255, Math.round(g * strand));
          dst[dIdx + 2] = Math.min(255, Math.round(b * strand));
          dst[dIdx + 3] = 255;
        }
      }
      return outData;
    })();
  }
  return sleepingFurTilePromise;
}

function getCoatTint(coat: WalkCatCoatId): [number, number, number] {
  return (
    WALK_CAT_COAT_PACKAGES.find((c) => c.id === coat)?.tintRgb ?? [1.0, 0.97, 0.92]
  );
}

/**
 * Applies the sleeping cat fur texture + subtle coat tint to cat_walk.glb,
 * preserving anatomical AO shading from the model's original fur map.
 */
function buildWalkCatTextureWithSleepingFur(
  origMap: THREE.Texture | null,
  furTile: ImageData | null,
  coat: WalkCatCoatId,
): THREE.Texture | null {
  if (!furTile) return origMap;
  const cached = walkCoatTexCache.get(coat);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return origMap;

  const origImg = origMap?.image as CanvasImageSource | undefined;
  let origPixels: Uint8ClampedArray | null = null;
  if (origImg) {
    ctx.drawImage(origImg, 0, 0, size, size);
    origPixels = ctx.getImageData(0, 0, size, size).data;
  }

  const outFrame = ctx.createImageData(size, size);
  const out = outFrame.data;
  const fur = furTile.data;
  const furSize = furTile.width;
  const [tr, tg, tb] = getCoatTint(coat);

  for (let y = 0; y < size; y++) {
    const fy = (y * 2) % furSize;
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const fx = (x * 2) % furSize;
      const nx = x / size;
      const dIdx = (y * size + x) * 4;
      const fIdx = (fy * furSize + fx) * 4;

      const fr = fur[fIdx];
      const fg = fur[fIdx + 1];
      const fb = fur[fIdx + 2];

      let aoShade = 1.0;
      if (origPixels) {
        const or = origPixels[dIdx];
        const og = origPixels[dIdx + 1];
        const ob = origPixels[dIdx + 2];
        const oLum = (0.299 * or + 0.587 * og + 0.114 * ob) / 255;
        const chroma = Math.max(or, og, ob) - Math.min(or, og, ob);
        if (chroma > 28 && or > ob + 18) {
          out[dIdx] = or;
          out[dIdx + 1] = og;
          out[dIdx + 2] = ob;
          out[dIdx + 3] = 255;
          continue;
        }
        aoShade = THREE.MathUtils.clamp(0.68 + oLum * 1.15, 0.62, 1.18);
      }

      let cr = tr;
      let cg = tg;
      let cb = tb;
      if (coat === 'calico-cream') {
        const patchA = Math.sin(nx * 10 + ny * 8) + Math.cos(nx * 7 - ny * 11);
        const patchB = Math.cos(nx * 12 + ny * 5) - Math.sin(nx * 6 - ny * 9);
        if (patchA > 0.78) {
          cr = 1.12;
          cg = 0.82;
          cb = 0.58;
        } else if (patchB > 0.86) {
          cr = 0.52;
          cg = 0.50;
          cb = 0.49;
        }
      }

      out[dIdx] = Math.min(255, Math.round(fr * cr * aoShade));
      out[dIdx + 1] = Math.min(255, Math.round(fg * cg * aoShade));
      out[dIdx + 2] = Math.min(255, Math.round(fb * cb * aoShade));
      out[dIdx + 3] = 255;
    }
  }

  ctx.putImageData(outFrame, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = origMap ? origMap.flipY : false;
  tex.wrapS = origMap ? origMap.wrapS : THREE.RepeatWrapping;
  tex.wrapT = origMap ? origMap.wrapT : THREE.RepeatWrapping;
  tex.needsUpdate = true;

  walkCoatTexCache.set(coat, tex);
  return tex;
}

/**
 * Generates subtle coat tint variants of sleeping_cat.glb's original UV map.
 */
function buildTintedSleepingTexture(
  origMap: THREE.Texture | null,
  coat: WalkCatCoatId,
): THREE.Texture | null {
  if (!origMap || coat === 'warm-tabby') return origMap;
  const cached = sleepCoatTexCache.get(coat);
  if (cached) return cached;

  const img = origMap.image as CanvasImageSource | undefined;
  if (!img || !('width' in img) || !(img as HTMLImageElement).width) return origMap;

  const w = Math.min(1024, (img as HTMLImageElement).width);
  const h = Math.min(512, (img as HTMLImageElement).height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return origMap;

  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const d = frame.data;
  const [tr, tg, tb] = getCoatTint(coat);

  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.min(255, Math.round(d[i] * tr));
    d[i + 1] = Math.min(255, Math.round(d[i + 1] * tg));
    d[i + 2] = Math.min(255, Math.round(d[i + 2] * tb));
  }
  ctx.putImageData(frame, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = origMap.flipY;
  tex.wrapS = origMap.wrapS;
  tex.wrapT = origMap.wrapT;
  tex.needsUpdate = true;

  sleepCoatTexCache.set(coat, tex);
  return tex;
}

/**
 * Blends the sleeping cat fur texture & coat tint into the fur regions of the
 * 2-cats-on-a-bench scan (cats_gajuannie.glb) while preserving wood/iron bench surfaces.
 */
function buildBenchWithSleepingFurTexture(
  origMap: THREE.Texture | null,
  furTile: ImageData | null,
  coat: WalkCatCoatId,
): THREE.Texture | null {
  if (!origMap || !furTile) return origMap;
  const cached = benchCoatTexCache.get(coat);
  if (cached) return cached;

  const img = origMap.image as CanvasImageSource | undefined;
  if (!img || !('width' in img) || !(img as HTMLImageElement).width) return origMap;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return origMap;

  ctx.drawImage(img, 0, 0, size, size);
  const frame = ctx.getImageData(0, 0, size, size);
  const d = frame.data;
  const fur = furTile.data;
  const furSize = furTile.width;
  const [tr, tg, tb] = getCoatTint(coat);

  for (let y = 0; y < size; y++) {
    const fy = (y * 2) % furSize;
    for (let x = 0; x < size; x++) {
      const fx = (x * 2) % furSize;
      const idx = (y * size + x) * 4;
      const fIdx = (fy * furSize + fx) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Preserve very dark wrought iron & weathered greenish/dark timber; blend fur onto mid-bright cat coats
      if (lum > 0.28) {
        const blend = THREE.MathUtils.smoothstep(lum, 0.28, 0.58) * 0.58;
        const fr = fur[fIdx] * tr * (0.65 + lum * 0.55);
        const fg = fur[fIdx + 1] * tg * (0.65 + lum * 0.55);
        const fb = fur[fIdx + 2] * tb * (0.65 + lum * 0.55);
        d[idx] = Math.min(255, Math.round(r * (1 - blend) + fr * blend));
        d[idx + 1] = Math.min(255, Math.round(g * (1 - blend) + fg * blend));
        d[idx + 2] = Math.min(255, Math.round(b * (1 - blend) + fb * blend));
      }
    }
  }
  ctx.putImageData(frame, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = origMap.flipY;
  tex.wrapS = origMap.wrapS;
  tex.wrapT = origMap.wrapT;
  tex.needsUpdate = true;

  benchCoatTexCache.set(coat, tex);
  return tex;
}

function upgradeMaterial(
  srcMat: THREE.Material,
  kind: CatGlbKind,
  coat: WalkCatCoatId,
  furTile: ImageData | null,
  createdMaterials: THREE.Material[],
): THREE.Material {
  const matLike = srcMat as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  const matName = srcMat.name ?? '';
  const baseMap = matLike.map ?? null;
  if (baseMap) {
    baseMap.colorSpace = THREE.SRGBColorSpace;
  }

  if (kind === 'walk') {
    const isEye = /eye/i.test(matName);
    const mapToUse = isEye
      ? baseMap
      : buildWalkCatTextureWithSleepingFur(baseMap, furTile, coat);

    const std = new THREE.MeshStandardMaterial({
      name: `${matName}_${coat}`,
      map: mapToUse,
      color: new THREE.Color('#ffffff'),
      roughness: isEye ? 0.16 : 0.78,
      metalness: isEye ? 0.08 : 0.02,
      envMapIntensity: isEye ? 1.15 : 0.62,
    });
    createdMaterials.push(std);
    return std;
  }

  if (kind === 'sleeping') {
    const mapToUse = buildTintedSleepingTexture(baseMap, coat);
    const std = new THREE.MeshStandardMaterial({
      name: `${matName || 'sleeping'}_${coat}`,
      map: mapToUse,
      color: new THREE.Color('#ffffff'),
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.58,
    });
    createdMaterials.push(std);
    return std;
  }

  // gajuannie (2 cats seated on a bench): convert unlit to lit PBR + sleeping fur blend
  const mapToUse = buildBenchWithSleepingFurTexture(baseMap, furTile, coat);
  const std = new THREE.MeshStandardMaterial({
    name: `${matName || 'bench_cats'}_${coat}`,
    map: mapToUse,
    color: new THREE.Color('#ffffff'),
    roughness: 0.82,
    metalness: 0.03,
    envMapIntensity: 0.55,
  });
  createdMaterials.push(std);
  return std;
}

export async function createNormalizedGlbCat(
  kind: CatGlbKind,
  walkCoat: WalkCatCoatId = 'warm-tabby',
): Promise<LoadedGlbCatInstance> {
  const [gltf, furTile] = await Promise.all([
    loadCachedGltf(kind),
    getSleepingFurTile(),
  ]);

  const clonedRoot =
    kind === 'walk'
      ? (SkeletonUtils.clone(gltf.scene) as THREE.Group)
      : (gltf.scene.clone(true) as THREE.Group);

  const clonedGeometries: THREE.BufferGeometry[] = [];
  const createdMaterials: THREE.Material[] = [];

  clonedRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    if (mesh.geometry) {
      mesh.geometry = mesh.geometry.clone();
      clonedGeometries.push(mesh.geometry);
    }

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) =>
        upgradeMaterial(m, kind, walkCoat, furTile, createdMaterials),
      );
    } else if (mesh.material) {
      mesh.material = upgradeMaterial(
        mesh.material,
        kind,
        walkCoat,
        furTile,
        createdMaterials,
      );
    }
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
  const rawBox = new THREE.Box3().setFromObject(clonedRoot);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());

  // Proper real-world sizing:
  // - walk: ~0.62m street cat body length
  // - gajuannie: 2 cats sitting on a full 2.05m park bench (so each cat is life-size ~0.46m!)
  // - sleeping: ~0.58m curled sleeping cat
  const targetLengthM =
    kind === 'walk' ? 0.62 : kind === 'gajuannie' ? 2.05 : 0.58;
  const horizExtent = Math.max(rawSize.x, rawSize.z, 0.001);
  const normScale = targetLengthM / horizExtent;

  const pivot = new THREE.Group();
  clonedRoot.scale.multiplyScalar(normScale);
  clonedRoot.position.set(
    -rawCenter.x * normScale,
    -rawBox.min.y * normScale,
    -rawCenter.z * normScale,
  );
  pivot.add(clonedRoot);

  const outerGroup = new THREE.Group();
  outerGroup.name = `cat-glb-${kind}`;
  outerGroup.add(pivot);

  const coatPkg = WALK_CAT_COAT_PACKAGES.find((c) => c.id === walkCoat);
  const coatLabel =
    kind === 'walk'
      ? coatPkg?.label ?? 'Istanbul Street Cat'
      : kind === 'sleeping'
        ? 'Sleeping Quay Cat'
        : 'Bench Pair of Istanbul Cats';

  return {
    kind,
    coatLabel,
    group: outerGroup,
    mixer,
    action,
    dispose: () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(clonedRoot);
      }
      for (const g of clonedGeometries) g.dispose();
      for (const m of createdMaterials) m.dispose();
    },
  };
}
