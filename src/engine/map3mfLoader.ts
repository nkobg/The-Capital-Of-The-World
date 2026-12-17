import * as THREE from 'three';
import type { createIstanbulMaterialLibrary } from '../assets-pack/istanbulAssetPack';
import { createTurkishArchitecturePbrAtlas } from '../assets-pack/pbrTextureForge';
import {
  getBlueprintMaskTexture,
  groundHeightAt,
  isRoadMaskAt,
  isWaterAt,
  latLngToWorld,
} from './istanbulRealGeo';

export const HERO_LANDMARK_SPOTS = {
  copperShop: { x: 24, z: 294, clearRadiusM: 11 },
  endemTvTower: { x: 215, z: -245, clearRadiusM: 16 },
} as const;

export interface Terra3mfTileMeta {
  id: string;
  url: string;
  centerX: number;
  centerZ: number;
  tris: number;
  bytes: number;
}

export interface Terra3mfManifest {
  origin: { lat: number; lng: number };
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  demWidth: number;
  demHeight: number;
  galataTower: {
    x: number;
    y: number;
    z: number;
    radiusM: number;
    heightM: number;
  };
  tiles: Terra3mfTileMeta[];
}

export interface BuildingColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface Terra3mfColliderData {
  colliders: BuildingColliderBox[];
  roadPoints: Array<[number, number]>;
}

let manifestPromise: Promise<Terra3mfManifest | null> | null = null;
let collidersPromise: Promise<Terra3mfColliderData | null> | null = null;

export async function loadTerra3mfManifest(): Promise<Terra3mfManifest | null> {
  if (!manifestPromise) {
    manifestPromise = fetch('/assets/map/tiles_manifest.json')
      .then((res) => (res.ok ? (res.json() as Promise<Terra3mfManifest>) : null))
      .catch(() => null);
  }
  return manifestPromise;
}

export async function loadTerra3mfColliders(): Promise<Terra3mfColliderData | null> {
  if (!collidersPromise) {
    collidersPromise = fetch('/assets/map/istanbul_3mf_colliders.json')
      .then((res) => (res.ok ? (res.json() as Promise<Terra3mfColliderData>) : null))
      .catch(() => null);
  }
  return collidersPromise;
}

interface MeshSpatialEntry {
  mesh: THREE.Mesh;
  tileRoot: THREE.Object3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ChunkData {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  group: THREE.Group;
  lod0Group: THREE.Group;
  lod1Group: THREE.Group;
  colliders: BuildingColliderBox[];
  geometries: THREE.BufferGeometry[];
}

const CHUNK_SIZE_M = 200;
const TERRAIN_SEGS = 42;
const LOD_DETAIL_DIST_M = 310;
const WALL_RAY_DIRS: THREE.Vector3[] = Array.from({ length: 8 }, (_, idx) => {
  const a = (idx / 8) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
});

type IstanbulDistrictStyle =
  | 'karakoy-arcade'
  | 'galata-cumba'
  | 'pera-mansard'
  | 'ottoman-masonry';

const BUILDING_PALETTE: Array<[number, number, number]> = [
  [0.92, 0.88, 0.81], // Beyoglu warm limestone
  [0.88, 0.84, 0.77], // Aged cream stucco
  [0.85, 0.74, 0.62], // Warm Levant sandstone
  [0.82, 0.64, 0.56], // Historic dusty terracotta wash
  [0.84, 0.86, 0.85], // Galata cool stone grey
  [0.89, 0.80, 0.66], // Golden-ochre Levantine plaster
];

const ROOF_PALETTE: Array<[number, number, number]> = [
  [0.78, 0.44, 0.34], // Classic Alaturka barrel clay
  [0.72, 0.39, 0.30], // Weathered burnt sienna clay
  [0.52, 0.54, 0.57], // Slate / lead hip roof
];

function hashBuilding(x: number, z: number): number {
  const ix = Math.floor(x * 13.7);
  const iz = Math.floor(z * 17.3);
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

class MeshGeometryBatcher {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private vertCount = 0;

  private pushVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
  ): number {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(
      Math.max(0, Math.min(255, Math.round(r * 255))),
      Math.max(0, Math.min(255, Math.round(g * 255))),
      Math.max(0, Math.min(255, Math.round(b * 255))),
    );
    return this.vertCount++;
  }

  public addTri(
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    r: number,
    g: number,
    b: number,
  ) {
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const i0 = this.pushVertex(p0[0], p0[1], p0[2], nx, ny, nz, r, g, b);
    const i1 = this.pushVertex(p1[0], p1[1], p1[2], nx, ny, nz, r, g, b);
    const i2 = this.pushVertex(p2[0], p2[1], p2[2], nx, ny, nz, r, g, b);
    this.indices.push(i0, i1, i2);
  }

  public addQuad(
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    r: number,
    g: number,
    b: number,
  ) {
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const i0 = this.pushVertex(p0[0], p0[1], p0[2], nx, ny, nz, r, g, b);
    const i1 = this.pushVertex(p1[0], p1[1], p1[2], nx, ny, nz, r, g, b);
    const i2 = this.pushVertex(p2[0], p2[1], p2[2], nx, ny, nz, r, g, b);
    const i3 = this.pushVertex(p3[0], p3[1], p3[2], nx, ny, nz, r, g, b);
    this.indices.push(i0, i1, i2, i0, i2, i3);
  }

  public addBox(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    r: number,
    g: number,
    b: number,
    includeTop = true,
    includeBottom = false,
  ) {
    // +Z front
    this.addQuad(
      [minX, minY, maxZ],
      [maxX, minY, maxZ],
      [maxX, maxY, maxZ],
      [minX, maxY, maxZ],
      r,
      g,
      b,
    );
    // -Z back
    this.addQuad(
      [maxX, minY, minZ],
      [minX, minY, minZ],
      [minX, maxY, minZ],
      [maxX, maxY, minZ],
      r,
      g,
      b,
    );
    // +X right
    this.addQuad(
      [maxX, minY, maxZ],
      [maxX, minY, minZ],
      [maxX, maxY, minZ],
      [maxX, maxY, maxZ],
      r,
      g,
      b,
    );
    // -X left
    this.addQuad(
      [minX, minY, minZ],
      [minX, minY, maxZ],
      [minX, maxY, maxZ],
      [minX, maxY, minZ],
      r,
      g,
      b,
    );
    if (includeTop) {
      this.addQuad(
        [minX, maxY, maxZ],
        [maxX, maxY, maxZ],
        [maxX, maxY, minZ],
        [minX, maxY, minZ],
        r,
        g,
        b,
      );
    }
    if (includeBottom) {
      this.addQuad(
        [minX, minY, minZ],
        [maxX, minY, minZ],
        [maxX, minY, maxZ],
        [minX, minY, maxZ],
        r * 0.85,
        g * 0.85,
        b * 0.85,
      );
    }
  }

  public addHippedRoof(
    minX: number,
    maxX: number,
    baseY: number,
    topY: number,
    minZ: number,
    maxZ: number,
    r: number,
    g: number,
    b: number,
  ) {
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const wx = maxX - minX;
    const wz = maxZ - minZ;
    const ridgeHalfX = wx > wz ? Math.max(0.2, (wx - wz * 0.65) * 0.5) : 0.25;
    const ridgeHalfZ = wz >= wx ? Math.max(0.2, (wz - wx * 0.65) * 0.5) : 0.25;

    const rMinX = cx - ridgeHalfX;
    const rMaxX = cx + ridgeHalfX;
    const rMinZ = cz - ridgeHalfZ;
    const rMaxZ = cz + ridgeHalfZ;

    this.addQuad([minX, baseY, maxZ], [maxX, baseY, maxZ], [rMaxX, topY, rMaxZ], [rMinX, topY, rMaxZ], r, g, b);
    this.addQuad([maxX, baseY, minZ], [minX, baseY, minZ], [rMinX, topY, rMinZ], [rMaxX, topY, rMinZ], r, g, b);
    this.addQuad([maxX, baseY, maxZ], [maxX, baseY, minZ], [rMaxX, topY, rMinZ], [rMaxX, topY, rMaxZ], r, g, b);
    this.addQuad([minX, baseY, minZ], [minX, baseY, maxZ], [rMinX, topY, rMaxZ], [rMinX, topY, rMinZ], r, g, b);
    this.addQuad(
      [rMinX, topY, rMaxZ],
      [rMaxX, topY, rMaxZ],
      [rMaxX, topY, rMinZ],
      [rMinX, topY, rMinZ],
      r * 0.92,
      g * 0.92,
      b * 0.92,
    );
  }

  /**
   * French-Levantine double-pitched Mansard roof characteristic of 19th-century Pera / Beyoglu apartman blocks.
   */
  public addMansardRoof(
    minX: number,
    maxX: number,
    baseY: number,
    midY: number,
    topY: number,
    minZ: number,
    maxZ: number,
    r: number,
    g: number,
    b: number,
  ) {
    const inset1 = Math.min(0.95, Math.min(maxX - minX, maxZ - minZ) * 0.14);
    const mMinX = minX + inset1;
    const mMaxX = maxX - inset1;
    const mMinZ = minZ + inset1;
    const mMaxZ = maxZ - inset1;

    // Steep lower zinc/slate skirt
    this.addQuad([minX, baseY, maxZ], [maxX, baseY, maxZ], [mMaxX, midY, mMaxZ], [mMinX, midY, mMaxZ], r, g, b);
    this.addQuad([maxX, baseY, minZ], [minX, baseY, minZ], [mMinX, midY, mMinZ], [mMaxX, midY, mMinZ], r, g, b);
    this.addQuad([maxX, baseY, maxZ], [maxX, baseY, minZ], [mMaxX, midY, mMinZ], [mMaxX, midY, mMaxZ], r, g, b);
    this.addQuad([minX, baseY, minZ], [minX, baseY, maxZ], [mMinX, midY, mMaxZ], [mMinX, midY, mMinZ], r, g, b);

    // Upper shallow crown cap
    this.addHippedRoof(mMinX, mMaxX, midY, topY, mMinZ, mMaxZ, r * 0.92, g * 0.92, b * 0.95);
  }

  /**
   * Octagonal Ottoman lead-clad dome resting on a masonry drum.
   */
  public addOttomanDome(
    cx: number,
    baseY: number,
    cz: number,
    radius: number,
    height: number,
    r: number,
    g: number,
    b: number,
  ) {
    const segs = 8;
    const drumH = height * 0.38;
    const midH = height * 0.78;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);

      // Drum face
      this.addQuad(
        [cx + c0 * radius, baseY, cz + s0 * radius],
        [cx + c1 * radius, baseY, cz + s1 * radius],
        [cx + c1 * radius * 0.96, baseY + drumH, cz + s1 * radius * 0.96],
        [cx + c0 * radius * 0.96, baseY + drumH, cz + s0 * radius * 0.96],
        r * 1.06,
        g * 1.04,
        b * 1.0,
      );
      // Lower dome curve
      this.addQuad(
        [cx + c0 * radius * 0.96, baseY + drumH, cz + s0 * radius * 0.96],
        [cx + c1 * radius * 0.96, baseY + drumH, cz + s1 * radius * 0.96],
        [cx + c1 * radius * 0.56, baseY + midH, cz + s1 * radius * 0.56],
        [cx + c0 * radius * 0.56, baseY + midH, cz + s0 * radius * 0.56],
        r,
        g,
        b,
      );
      // Finial cone
      this.addTri(
        [cx + c0 * radius * 0.56, baseY + midH, cz + s0 * radius * 0.56],
        [cx + c1 * radius * 0.56, baseY + midH, cz + s1 * radius * 0.56],
        [cx, baseY + height, cz],
        r * 0.94,
        g * 0.94,
        b * 0.96,
      );
    }
  }

  public build(): THREE.BufferGeometry | null {
    if (this.positions.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    const colAttr = new THREE.Uint8BufferAttribute(new Uint8Array(this.colors), 3, true);
    geo.setAttribute('color', colAttr);
    if (this.vertCount < 65535) {
      geo.setIndex(new THREE.Uint16BufferAttribute(this.indices, 1));
    } else {
      geo.setIndex(new THREE.Uint32BufferAttribute(this.indices, 1));
    }
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }
}

export class Map3mfTileStreamer {
  public readonly root = new THREE.Group();
  private manifest: Terra3mfManifest;
  private mats: ReturnType<typeof createIstanbulMaterialLibrary>;
  private chunks = new Map<string, ChunkData>();
  private colliderBuckets = new Map<string, BuildingColliderBox[]>();
  private bucketsInitialized = false;
  private worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  private solidEntries: MeshSpatialEntry[] = [];
  private wallRaycaster = new THREE.Raycaster();
  private wallRayOrigin = new THREE.Vector3();
  private archAtlas: ReturnType<typeof createTurkishArchitecturePbrAtlas>;
  private buildingMaterial: THREE.MeshStandardMaterial;
  private terrainMaterial: THREE.MeshStandardMaterial;
  private ownedTextures: THREE.Texture[] = [];
  private disposed = false;

  constructor(
    manifest: Terra3mfManifest,
    mats: ReturnType<typeof createIstanbulMaterialLibrary>,
    maxAniso = 8,
  ) {
    this.manifest = manifest;
    this.mats = mats;
    this.root.name = 'IstanbulBlueprintWorld';

    const sw = latLngToWorld(
      { lat: manifest.bounds.minLat, lng: manifest.bounds.minLng },
      manifest.origin,
    );
    const ne = latLngToWorld(
      { lat: manifest.bounds.maxLat, lng: manifest.bounds.maxLng },
      manifest.origin,
    );
    this.worldBounds = {
      minX: Math.min(sw.x, ne.x),
      maxX: Math.max(sw.x, ne.x),
      minZ: Math.min(sw.z, ne.z),
      maxZ: Math.max(sw.z, ne.z),
    };

    this.archAtlas = createTurkishArchitecturePbrAtlas(maxAniso);
    this.ownedTextures.push(
      this.archAtlas.facadeMap,
      this.archAtlas.facadeNormalMap,
      this.archAtlas.facadeRoughnessMap,
      this.archAtlas.facadeEmissiveMap,
      this.archAtlas.roofMap,
      this.archAtlas.roofNormalMap,
      this.archAtlas.roofRoughnessMap,
    );

    this.buildingMaterial = this.createTurkishBuildingMaterial();
    this.terrainMaterial = this.createBlueprintTerrainMaterial();
  }

  public registerExternalSolidObject(obj: THREE.Object3D) {
    obj.updateMatrixWorld(true);
    obj.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const box = new THREE.Box3().setFromObject(m);
      this.solidEntries.push({
        mesh: m,
        tileRoot: obj,
        minX: box.min.x - 0.5,
        maxX: box.max.x + 0.5,
        minZ: box.min.z - 0.5,
        maxZ: box.max.z + 0.5,
      });
    });
  }

  private indexColliders(colliders: BuildingColliderBox[]) {
    if (this.bucketsInitialized) return;
    this.bucketsInitialized = true;
    const gt = this.manifest.galataTower;
    const copperSpot = HERO_LANDMARK_SPOTS.copperShop;
    const endemSpot = HERO_LANDMARK_SPOTS.endemTvTower;
    const dedupMap = new Set<string>();
    // Sort tallest/largest footprint buildings first so clean primary blocks win over narrow 3MF sub-slices
    const sorted = [...colliders].sort((a, b) => {
      const areaA = (a.maxX - a.minX) * (a.maxZ - a.minZ);
      const areaB = (b.maxX - b.minX) * (b.maxZ - b.minZ);
      return areaB - areaA;
    });

    for (const c of sorted) {
      const w = c.maxX - c.minX;
      const d = c.maxZ - c.minZ;
      if (w < 2.8 || d < 2.8) continue;
      // Skip elongated paper-thin perimeter wall slices
      if (Math.max(w, d) / Math.min(w, d) > 8.5 && Math.min(w, d) < 3.6) continue;

      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      // Keep rebuilt Galata Tower, Antique Copper Shop, Endem TV Tower & spawn plaza unobstructed
      if (Math.hypot(cx - gt.x, cz - gt.z) < Math.max(17, gt.radiusM + 8)) continue;
      if (Math.hypot(cx - copperSpot.x, cz - copperSpot.z) < copperSpot.clearRadiusM) continue;
      if (Math.hypot(cx - endemSpot.x, cz - endemSpot.z) < endemSpot.clearRadiusM) continue;
      if (42 > c.minX - 4.5 && 42 < c.maxX + 4.5 && 277.8 > c.minZ - 4.5 && 277.8 < c.maxZ + 4.5) {
        continue;
      }

      // Deduplicate identical stacked boxes at the same footprint
      const dedupKey = `${Math.round(cx * 0.5)},${Math.round(cz * 0.5)},${Math.round(w * 0.5)},${Math.round(d * 0.5)}`;
      if (dedupMap.has(dedupKey)) continue;
      dedupMap.add(dedupKey);

      const chunkX = Math.floor(cx / CHUNK_SIZE_M);
      const chunkZ = Math.floor(cz / CHUNK_SIZE_M);
      const key = `${chunkX},${chunkZ}`;
      let list = this.colliderBuckets.get(key);
      if (!list) {
        list = [];
        this.colliderBuckets.set(key, list);
      }

      // Suppress smaller redundant overlapping 3MF fragment boxes inside an already accepted building volume
      const cArea = w * d;
      let redundant = false;
      for (const existing of list) {
        const ox = Math.max(0, Math.min(c.maxX, existing.maxX) - Math.max(c.minX, existing.minX));
        const oz = Math.max(0, Math.min(c.maxZ, existing.maxZ) - Math.max(c.minZ, existing.minZ));
        if (ox > 0 && oz > 0 && ox * oz > cArea * 0.52) {
          redundant = true;
          break;
        }
      }
      if (redundant) continue;

      list.push(c);
    }
  }

  private createBlueprintTerrainMaterial(): THREE.MeshStandardMaterial {
    const maskTex =
      getBlueprintMaskTexture() ??
      new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    const rTex = this.mats.roadTextures;
    const wb = this.worldBounds;

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.mats.terrainEarthSand.map,
      normalMap: this.mats.terrainEarthSand.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.8,
    });
    mat.customProgramCacheKey = () => 'istanbul-blueprint-terrain-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBlueprintMask = { value: maskTex };
      shader.uniforms.uWorldBounds = {
        value: new THREE.Vector4(wb.minX, wb.maxX, wb.minZ, wb.maxZ),
      };
      shader.uniforms.uCobbleMap = { value: rTex.cobbleBase };
      shader.uniforms.uCobbleNorm = { value: rTex.cobbleNormal };
      shader.uniforms.uCobbleRough = { value: rTex.cobbleRoughness };
      shader.uniforms.uTramMap = { value: rTex.tramBase };
      shader.uniforms.uTramNorm = { value: rTex.tramNormal };
      shader.uniforms.uRoadMap = { value: rTex.lowRoadBase };
      shader.uniforms.uRoadNorm = { value: rTex.lowRoadNormal };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vBpWorldPos;
          varying vec3 vBpWorldNormal;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBpWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vBpWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uBlueprintMask;
          uniform vec4 uWorldBounds;
          uniform sampler2D uCobbleMap;
          uniform sampler2D uCobbleNorm;
          uniform sampler2D uCobbleRough;
          uniform sampler2D uTramMap;
          uniform sampler2D uTramNorm;
          uniform sampler2D uRoadMap;
          uniform sampler2D uRoadNorm;
          varying vec3 vBpWorldPos;
          varying vec3 vBpWorldNormal;

          float bpHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float bpNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(bpHash(i), bpHash(i + vec2(1.0, 0.0)), u.x),
              mix(bpHash(i + vec2(0.0, 1.0)), bpHash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 maskUv = vec2(
            (vBpWorldPos.x - uWorldBounds.x) / max(1.0, uWorldBounds.y - uWorldBounds.x),
            (uWorldBounds.w - vBpWorldPos.z) / max(1.0, uWorldBounds.w - uWorldBounds.z)
          );
          float inBp = step(0.0, maskUv.x) * step(maskUv.x, 1.0) * step(0.0, maskUv.y) * step(maskUv.y, 1.0);
          vec4 bpMask = texture2D(uBlueprintMask, clamp(maskUv, 0.0, 1.0)) * inBp;

          vec2 roadUv = vBpWorldPos.xz * 0.24;
          vec2 tramUv = vBpWorldPos.xz * 0.20;
          vec2 landUv = vBpWorldPos.xz * 0.14;
          float nPatch = bpNoise(vBpWorldPos.xz * 0.045);

          vec3 cobbleCol = texture2D(uCobbleMap, roadUv).rgb;
          vec3 roadCol = texture2D(uRoadMap, roadUv * 0.65).rgb;
          vec3 tramCol = texture2D(uTramMap, tramUv).rgb;
          vec3 earthCol = texture2D(map, landUv).rgb;

          float slopeSteep = clamp(1.0 - vBpWorldNormal.y, 0.0, 1.0);
          float hillMix = smoothstep(5.0, 28.0, vBpWorldPos.y);
          vec3 greenTurf = mix(vec3(0.32, 0.40, 0.27), vec3(0.46, 0.44, 0.36), smoothstep(0.10, 0.34, slopeSteep));
          vec3 cityPaving = mix(tramCol * 0.94, earthCol * vec3(0.76, 0.72, 0.67), 0.35 + nPatch * 0.25);
          vec3 landCol = mix(cityPaving, greenTurf * (0.85 + 0.3 * nPatch), hillMix * 0.55);

          // Blend slope-steep streets (Galata / Beyoglu alleys) toward extracted Ottoman cobblestone, flat avenues toward asphalt
          vec3 streetTex = mix(roadCol * 0.92, cobbleCol * 0.96, smoothstep(0.05, 0.18, slopeSteep) * 0.85 + 0.25);
          float roadBlend = smoothstep(0.28, 0.62, bpMask.r);
          float pierBlend = smoothstep(0.28, 0.62, bpMask.g);
          float bedBlend = smoothstep(0.35, 0.75, bpMask.b);

          vec3 finalGround = mix(landCol, streetTex, roadBlend);
          finalGround = mix(finalGround, tramCol * 1.04, pierBlend * (1.0 - roadBlend * 0.5));
          vec3 seabed = mix(vec3(0.68, 0.60, 0.44), vec3(0.14, 0.23, 0.28), smoothstep(-0.3, -2.1, vBpWorldPos.y));
          finalGround = mix(finalGround, seabed, bedBlend);

          diffuseColor.rgb = finalGround;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float cobRough = texture2D(uCobbleRough, vBpWorldPos.xz * 0.24).g;
          roughnessFactor = mix(0.92, clamp(cobRough * 0.95, 0.35, 0.95), roadBlend);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 cN = texture2D(uCobbleNorm, vBpWorldPos.xz * 0.24).xyz * 2.0 - 1.0;
          vec3 rN = texture2D(uRoadNorm, vBpWorldPos.xz * 0.16).xyz * 2.0 - 1.0;
          vec3 tN = texture2D(uTramNorm, vBpWorldPos.xz * 0.20).xyz * 2.0 - 1.0;
          vec3 groundTanN = mix(vec3(0.0, 0.0, 1.0), mix(rN, cN, 0.65), roadBlend);
          groundTanN = mix(groundTanN, tN, pierBlend * 0.8);
          vec3 worldNP = vec3(groundTanN.x * 0.65, 0.0, -groundTanN.y * 0.65);
          normal = normalize(normal + (viewMatrix * vec4(worldNP, 0.0)).xyz);`,
        );
    };
    return mat;
  }

  private createTurkishBuildingMaterial(): THREE.MeshStandardMaterial {
    const atlas = this.archAtlas;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 0.95,
    });
    mat.customProgramCacheKey = () => 'istanbul-blueprint-arch-parallax-v4';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFacadeMap = { value: atlas.facadeMap };
      shader.uniforms.uFacadeNormalMap = { value: atlas.facadeNormalMap };
      shader.uniforms.uFacadeRoughnessMap = { value: atlas.facadeRoughnessMap };
      shader.uniforms.uRoofMap = { value: atlas.roofMap };
      shader.uniforms.uRoofNormalMap = { value: atlas.roofNormalMap };
      shader.uniforms.uRoofRoughnessMap = { value: atlas.roofRoughnessMap };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNormal;
          varying vec3 vTriViewAxisX;
          varying vec3 vTriViewAxisY;
          varying vec3 vTriViewAxisZ;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 triWp = modelMatrix * vec4(transformed, 1.0);
          vTriWorldPos = triWp.xyz;
          vTriWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vTriViewAxisX = (modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
          vTriViewAxisY = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          vTriViewAxisZ = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFacadeMap;
          uniform sampler2D uFacadeNormalMap;
          uniform sampler2D uFacadeRoughnessMap;
          uniform sampler2D uRoofMap;
          uniform sampler2D uRoofNormalMap;
          uniform sampler2D uRoofRoughnessMap;
          varying vec3 vTriWorldPos;
          varying vec3 vTriWorldNormal;
          varying vec3 vTriViewAxisX;
          varying vec3 vTriViewAxisY;
          varying vec3 vTriViewAxisZ;

          float triHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }

          vec2 computeArchFacadeUv(vec3 wp, vec3 wn, out float bandIndex) {
            vec3 triAbs = abs(wn);
            float useZPlane = step(triAbs.x, triAbs.z);
            vec2 blockCell = floor(wp.xz / 16.0);
            float seedA = triHash(blockCell);
            float seedB = triHash(blockCell + vec2(3.7, 9.1));
            bandIndex = floor(seedB * 4.0);
            float wallUCoord = mix(wp.z, wp.x, useZPlane);
            float u = fract(wallUCoord / 18.0 + seedA * 0.5);
            float localV = clamp(fract(wp.y / 11.5), 0.03, 0.97);
            float v = (bandIndex + localV) * 0.25;
            return vec2(u, v);
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 triW = normalize(vTriWorldNormal);
          float fBand = 0.0;
          vec2 triFacadeUv = computeArchFacadeUv(vTriWorldPos, triW, fBand);
          float blockSeed = triHash(floor(vTriWorldPos.xz / 16.0));
          vec2 triRoofUv = vTriWorldPos.xz / 10.5 + blockSeed * 0.25;
          float isRoofTri = smoothstep(0.45, 0.76, triW.y);

          float roughVal = texture2D(uFacadeRoughnessMap, triFacadeUv).g;
          vec3 worldViewDir = normalize(cameraPosition - vTriWorldPos);
          vec3 wallTan = normalize(cross(vec3(0.0, 1.0, 0.0), triW + vec3(0.0005, 0.0, 0.0)));
          vec2 parallaxShift = vec2(dot(worldViewDir, wallTan) * 0.032, clamp(worldViewDir.y, -0.6, 0.6) * 0.008);
          float isGlass = 1.0 - smoothstep(0.18, 0.36, roughVal);

          vec3 facadeTex = texture2D(uFacadeMap, triFacadeUv).rgb;
          vec2 innerUv = vec2(
            triFacadeUv.x - parallaxShift.x,
            clamp((fract(vTriWorldPos.y / 11.5) - parallaxShift.y), 0.04, 0.96) * 0.25 + fBand * 0.25
          );
          vec3 innerRoom = texture2D(uFacadeMap, innerUv).rgb * vec3(0.46, 0.52, 0.58);
          float fresnel = pow(1.0 - clamp(abs(dot(worldViewDir, triW)), 0.0, 1.0), 3.0);
          vec3 glassCol = mix(innerRoom, vec3(0.36, 0.54, 0.70), fresnel * 0.58);
          vec3 facadeCombined = mix(facadeTex, glassCol, isGlass * 0.68);

          vec3 roofTex = texture2D(uRoofMap, triRoofUv).rgb;
          vec3 archSample = mix(facadeCombined, roofTex, isRoofTri);
          diffuseColor.rgb *= archSample;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rRough = texture2D(uRoofRoughnessMap, triRoofUv).g;
          roughnessFactor *= mix(roughVal, rRough, isRoofTri);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 fMapN = texture2D(uFacadeNormalMap, triFacadeUv).xyz * 2.0 - 1.0;
          vec3 rMapN = texture2D(uRoofNormalMap, triRoofUv).xyz * 2.0 - 1.0;
          vec3 wPerturbWall = wallTan * (fMapN.x * 0.9) + vec3(0.0, fMapN.y * 0.9, 0.0);
          vec3 wPerturbRoof = vec3(rMapN.x * 0.8, 0.0, -rMapN.y * 0.8);
          vec3 wPerturb = mix(wPerturbWall, wPerturbRoof, isRoofTri);

          vec3 viewPerturb =
            wPerturb.x * normalize(vTriViewAxisX) +
            wPerturb.y * normalize(vTriViewAxisY) +
            wPerturb.z * normalize(vTriViewAxisZ);
          normal = normalize(normal + viewPerturb);`,
        );
    };
    return mat;
  }

  private buildChunk(cx: number, cz: number): ChunkData {
    const key = `${cx},${cz}`;
    const x0 = cx * CHUNK_SIZE_M;
    const z0 = cz * CHUNK_SIZE_M;
    const centerX = x0 + CHUNK_SIZE_M * 0.5;
    const centerZ = z0 + CHUNK_SIZE_M * 0.5;

    const group = new THREE.Group();
    group.name = `chunk-${key}`;
    const geometries: THREE.BufferGeometry[] = [];

    // 1. Cavity-free smooth blueprint terrain mesh covering this 200m x 200m chunk
    const terrainGeo = new THREE.PlaneGeometry(
      CHUNK_SIZE_M,
      CHUNK_SIZE_M,
      TERRAIN_SEGS,
      TERRAIN_SEGS,
    );
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const norm = terrainGeo.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    const step = 2.0;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = centerX + lx;
      const wz = centerZ + lz;
      const roadBoost = isRoadMaskAt(wx, wz) ? 0.04 : 0;
      const wy = groundHeightAt(wx, wz) + roadBoost;
      pos.setXYZ(i, wx, wy, wz);

      // Seamless cross-chunk central difference normals
      const hx1 = groundHeightAt(wx + step, wz);
      const hx0 = groundHeightAt(wx - step, wz);
      const hz1 = groundHeightAt(wx, wz + step);
      const hz0 = groundHeightAt(wx, wz - step);
      let nx = hx0 - hx1;
      let ny = 2 * step;
      let nz = hz0 - hz1;
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(i, nx / len, ny / len, nz / len);

      col[i * 3] = 1;
      col[i * 3 + 1] = 1;
      col[i * 3 + 2] = 1;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    terrainGeo.computeBoundingBox();
    terrainGeo.computeBoundingSphere();
    geometries.push(terrainGeo);

    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMaterial);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    group.add(terrainMesh);

    const lod0Group = new THREE.Group();
    const lod1Group = new THREE.Group();
    lod0Group.name = `chunk-${key}-lod0`;
    lod1Group.name = `chunk-${key}-lod1`;
    group.add(lod0Group, lod1Group);

    // 2. Regional Istanbul Architectural Remake with LOD0 (cumbas, balconies, pilasters, mansards, dormers, domes) + LOD1 silhouettes
    let chunkColliders = this.colliderBuckets.get(key) ?? [];
    if (
      chunkColliders.length === 0 &&
      (Math.abs(centerX) > 1050 || Math.abs(centerZ) > 1050) &&
      Math.abs(centerX) < 3800 &&
      Math.abs(centerZ) < 3800
    ) {
      const infill: BuildingColliderBox[] = [];
      for (let gz = z0 + 18; gz < z0 + CHUNK_SIZE_M - 16; gz += 34) {
        for (let gx = x0 + 18; gx < x0 + CHUNK_SIZE_M - 16; gx += 34) {
          const seed = hashBuilding(gx, gz);
          if (seed < 0.28) continue;
          const bw = 12 + ((seed * 7) % 10);
          const bd = 12 + ((seed * 13) % 9);
          const minX = gx - bw * 0.5;
          const maxX = gx + bw * 0.5;
          const minZ = gz - bd * 0.5;
          const maxZ = gz + bd * 0.5;
          if (
            isWaterAt(gx, gz) ||
            isWaterAt(minX, minZ) ||
            isWaterAt(maxX, maxZ) ||
            isRoadMaskAt(gx, gz) ||
            isRoadMaskAt(minX, minZ) ||
            isRoadMaskAt(maxX, maxZ)
          ) {
            continue;
          }
          const gy = groundHeightAt(gx, gz);
          if (gy < 1.2) continue;
          infill.push({
            minX,
            maxX,
            minZ,
            maxZ,
            maxY: gy + 11 + ((seed * 23) % 14),
          });
        }
      }
      chunkColliders = infill;
    }

    if (chunkColliders.length > 0) {
      const lod0Batcher = new MeshGeometryBatcher();
      const lod1Batcher = new MeshGeometryBatcher();

      for (const b of chunkColliders) {
        const w = Math.max(2.8, b.maxX - b.minX);
        const d = Math.max(2.8, b.maxZ - b.minZ);
        const bx = (b.minX + b.maxX) * 0.5;
        const bz = (b.minZ + b.maxZ) * 0.5;
        const hw = w * 0.5;
        const hd = d * 0.5;
        const minX = bx - hw;
        const maxX = bx + hw;
        const minZ = bz - hd;
        const maxZ = bz + hd;

        const c00 = groundHeightAt(minX, minZ);
        const c10 = groundHeightAt(maxX, minZ);
        const c01 = groundHeightAt(minX, maxZ);
        const c11 = groundHeightAt(maxX, maxZ);
        const minCornerY = Math.min(c00, c10, c01, c11);
        const maxCornerY = Math.max(c00, c10, c01, c11);

        // Anchor deep into hillside slopes so masonry basements sit flush without air gaps
        const baseY = minCornerY - 3.1;
        const roofY = Math.max(b.maxY, maxCornerY + 7.6);
        const h = roofY - baseY;

        const seed = hashBuilding(bx, bz);
        const style: IstanbulDistrictStyle =
          bz > 440
            ? 'ottoman-masonry'
            : bz < -150
              ? 'pera-mansard'
              : bz > 115 && Math.abs(bx) < 440
                ? 'karakoy-arcade'
                : 'galata-cumba';

        const pal = BUILDING_PALETTE[Math.floor(seed * BUILDING_PALETTE.length) % BUILDING_PALETTE.length];
        const shade = 0.94 + seed * 0.12;
        const wr = pal[0] * shade;
        const wg = pal[1] * shade;
        const wb = pal[2] * shade;
        const trimR = Math.min(1, wr * 0.86 + 0.14);
        const trimG = Math.min(1, wg * 0.85 + 0.13);
        const trimB = Math.min(1, wb * 0.82 + 0.11);
        const darkTrimR = 0.44;
        const darkTrimG = 0.31;
        const darkTrimB = 0.22;

        const rPal =
          style === 'pera-mansard'
            ? [0.38, 0.41, 0.46] // Deep Parisian zinc/slate mansard on Beyoglu & Bankalar Ridge
            : ROOF_PALETTE[Math.floor((seed * 17.3) % ROOF_PALETTE.length)];
        const roofH = Math.min(3.1, Math.max(1.05, Math.min(w, d) * 0.2));

        // ---- LOD1 (streamlined mid/far silhouette) ----
        lod1Batcher.addBox(minX, maxX, baseY, roofY, minZ, maxZ, wr, wg, wb, false);
        lod1Batcher.addHippedRoof(
          minX - 0.16,
          maxX + 0.16,
          roofY,
          roofY + roofH,
          minZ - 0.16,
          maxZ + 0.16,
          rPal[0],
          rPal[1],
          rPal[2],
        );

        // ---- LOD0 (multi-tier regional Turkish/Levantine architectural kit) ----
        // 1. Heavy Genoese/Ottoman cut-stone rusticated ground plinth
        const groundTopY = Math.min(roofY - 2.4, maxCornerY + 3.9);
        lod0Batcher.addBox(
          minX - 0.1,
          maxX + 0.1,
          baseY,
          groundTopY,
          minZ - 0.1,
          maxZ + 0.1,
          wr * 0.76,
          wg * 0.75,
          wb * 0.72,
          false,
        );
        // Upper piano-nobile stone massing
        lod0Batcher.addBox(minX, maxX, groundTopY, roofY, minZ, maxZ, wr, wg, wb, false);

        // 2. First-floor Ottoman stone belt stringcourse
        if (h > 7.8) {
          lod0Batcher.addBox(
            minX - 0.26,
            maxX + 0.26,
            groundTopY - 0.18,
            groundTopY + 0.22,
            minZ - 0.26,
            maxZ + 0.26,
            trimR,
            trimG,
            trimB,
            true,
          );
        }

        // 3. District-specific facade articulations along BOTH Z and X street faces
        const frontSignZ = seed > 0.5 ? 1 : -1;
        const frontSignX = ((seed * 7.3) % 1) > 0.5 ? 1 : -1;
        const primaryFaceZ = frontSignZ > 0 ? maxZ : minZ;
        const primaryFaceX = frontSignX > 0 ? maxX : minX;

        if ((style === 'karakoy-arcade' || style === 'pera-mansard') && Math.max(w, d) >= 5.6) {
          // Vertical neoclassical corner & mid pilasters framing arcade bays on Z & X facades
          const pilasterW = 0.48;
          const pilOffsets =
            w > 10.5
              ? [minX + 0.28, bx - w * 0.22, bx + w * 0.22, maxX - 0.28]
              : [minX + 0.28, maxX - 0.28];
          for (const px of pilOffsets) {
            lod0Batcher.addBox(
              px - pilasterW * 0.5,
              px + pilasterW * 0.5,
              maxCornerY,
              roofY - 0.3,
              primaryFaceZ + (frontSignZ > 0 ? -0.02 : -0.22),
              primaryFaceZ + (frontSignZ > 0 ? 0.22 : 0.02),
              trimR,
              trimG,
              trimB,
              true,
            );
          }

          // Projecting French/Levantine stone balcony slabs + wrought-iron rails on upper floors
          const floorGap = 3.5;
          for (let by = groundTopY + 3.1; by < roofY - 1.4; by += floorGap) {
            const balW = Math.min(w * 0.48, 4.8);
            const balMinZ = frontSignZ > 0 ? maxZ : minZ - 0.92;
            const balMaxZ = frontSignZ > 0 ? maxZ + 0.92 : minZ;
            lod0Batcher.addBox(
              bx - balW * 0.5,
              bx + balW * 0.5,
              by - 0.14,
              by + 0.1,
              balMinZ,
              balMaxZ,
              trimR,
              trimG,
              trimB,
              true,
              true,
            );
            const railZ0 = frontSignZ > 0 ? balMaxZ - 0.1 : balMinZ;
            const railZ1 = frontSignZ > 0 ? balMaxZ : balMinZ + 0.1;
            lod0Batcher.addBox(
              bx - balW * 0.48,
              bx + balW * 0.48,
              by + 0.72,
              by + 0.88,
              railZ0,
              railZ1,
              0.14,
              0.15,
              0.17,
              true,
            );
            // Side X-axis balcony when footprint depth is substantial
            if (d >= 7.5) {
              const balD = Math.min(d * 0.42, 4.2);
              const balMinX = frontSignX > 0 ? maxX : minX - 0.85;
              const balMaxX = frontSignX > 0 ? maxX + 0.85 : minX;
              lod0Batcher.addBox(
                balMinX,
                balMaxX,
                by - 0.14,
                by + 0.1,
                bz - balD * 0.5,
                bz + balD * 0.5,
                trimR,
                trimG,
                trimB,
                true,
                true,
              );
              const railX0 = frontSignX > 0 ? balMaxX - 0.1 : balMinX;
              const railX1 = frontSignX > 0 ? balMaxX : balMinX + 0.1;
              lod0Batcher.addBox(
                railX0,
                railX1,
                by + 0.72,
                by + 0.88,
                bz - balD * 0.48,
                bz + balD * 0.48,
                0.14,
                0.15,
                0.17,
                true,
              );
            }
          }
        } else if (w >= 4.6 && d >= 4.6 && h > 8.0) {
          // Cantilevered overhanging Turkish cumba (bay window) projecting above street clearance on primary & side faces
          const cumbaMinY = Math.max(groundTopY + 0.25, maxCornerY + 3.8);
          const cumbaMaxY = roofY - 0.4;
          if (cumbaMaxY - cumbaMinY >= 2.1) {
            const cSpanW = Math.min(w * 0.56, 5.4);
            const proj = 0.92;
            const cMinZ = frontSignZ > 0 ? maxZ : minZ - proj;
            const cMaxZ = frontSignZ > 0 ? maxZ + proj : minZ;
            // Warm Ottoman cedar/ochre cumba bay
            lod0Batcher.addBox(
              bx - cSpanW * 0.5,
              bx + cSpanW * 0.5,
              cumbaMinY,
              cumbaMaxY,
              cMinZ,
              cMaxZ,
              0.76,
              0.61,
              0.46,
              true,
              true,
            );
            // Angled support brackets (elibogründe) under both cumba edges
            for (const brX of [bx - cSpanW * 0.38, bx + cSpanW * 0.38]) {
              lod0Batcher.addBox(
                brX - 0.16,
                brX + 0.16,
                cumbaMinY - 0.75,
                cumbaMinY,
                frontSignZ > 0 ? maxZ : minZ - proj * 0.76,
                frontSignZ > 0 ? maxZ + proj * 0.76 : minZ,
                darkTrimR,
                darkTrimG,
                darkTrimB,
                true,
              );
            }
            // Also project secondary X-axis cumba on corner townhouses facing N-S streets
            if (d >= 6.8) {
              const cSpanD = Math.min(d * 0.48, 4.6);
              const cMinX = frontSignX > 0 ? maxX : minX - proj * 0.88;
              const cMaxX = frontSignX > 0 ? maxX + proj * 0.88 : minX;
              lod0Batcher.addBox(
                cMinX,
                cMaxX,
                cumbaMinY,
                cumbaMaxY,
                bz - cSpanD * 0.5,
                bz + cSpanD * 0.5,
                0.76,
                0.61,
                0.46,
                true,
                true,
              );
              for (const brZ of [bz - cSpanD * 0.36, bz + cSpanD * 0.36]) {
                lod0Batcher.addBox(
                  frontSignX > 0 ? maxX : minX - proj * 0.68,
                  frontSignX > 0 ? maxX + proj * 0.68 : minX,
                  cumbaMinY - 0.75,
                  cumbaMinY,
                  brZ - 0.16,
                  brZ + 0.16,
                  darkTrimR,
                  darkTrimG,
                  darkTrimB,
                  true,
                );
              }
            }
          }
          // Vertical corner pilasters on X side
          lod0Batcher.addBox(
            primaryFaceX + (frontSignX > 0 ? -0.02 : -0.18),
            primaryFaceX + (frontSignX > 0 ? 0.18 : 0.02),
            maxCornerY,
            roofY - 0.3,
            minZ + 0.25,
            minZ + 0.65,
            trimR,
            trimG,
            trimB,
            true,
          );
        }

        // 4. Deep overhanging carved eaves cornice crowning the main stone volume
        lod0Batcher.addBox(
          minX - 0.38,
          maxX + 0.38,
          roofY - 0.42,
          roofY + 0.12,
          minZ - 0.38,
          maxZ + 0.38,
          trimR,
          trimG,
          trimB,
          true,
        );

        // 5. Roof typology matched by district character
        const rfY = roofY + 0.12;
        if (style === 'pera-mansard' && Math.min(w, d) >= 5.2) {
          const midY = rfY + roofH * 0.7;
          const topY = rfY + roofH * 1.24;
          lod0Batcher.addMansardRoof(
            minX - 0.22,
            maxX + 0.22,
            rfY,
            midY,
            topY,
            minZ - 0.22,
            maxZ + 0.22,
            rPal[0],
            rPal[1],
            rPal[2],
          );
          // Classic attic dormer windows along primary avenue elevation
          if (w > 7.5) {
            for (const dx of [bx - w * 0.22, bx + w * 0.22]) {
              const dmMinZ = frontSignZ > 0 ? maxZ - 0.68 : minZ - 0.14;
              const dmMaxZ = frontSignZ > 0 ? maxZ + 0.14 : minZ + 0.68;
              lod0Batcher.addBox(
                dx - 0.75,
                dx + 0.75,
                rfY + 0.08,
                rfY + roofH * 0.62,
                dmMinZ,
                dmMaxZ,
                trimR,
                trimG,
                trimB,
                true,
              );
            }
          }
        } else {
          lod0Batcher.addHippedRoof(
            minX - 0.22,
            maxX + 0.22,
            rfY,
            rfY + roofH,
            minZ - 0.22,
            maxZ + 0.22,
            rPal[0],
            rPal[1],
            rPal[2],
          );
          // Masonry stove chimney stack on Galata/Karakoy townhouses
          if (seed > 0.42) {
            lod0Batcher.addBox(
              bx - w * 0.26,
              bx - w * 0.26 + 0.68,
              rfY + roofH * 0.45,
              rfY + roofH + 0.85,
              bz - 0.34,
              bz + 0.34,
              trimR * 0.9,
              trimG * 0.88,
              trimB * 0.86,
              true,
            );
          }
        }

        // Historic Peninsula / Ottoman Civic Structures receive a traditional lead-gray dome crown
        if (style === 'ottoman-masonry' && Math.min(w, d) >= 12.5 && seed > 0.68) {
          const domeRad = Math.min(w, d) * 0.24;
          lod0Batcher.addOttomanDome(
            bx,
            rfY + roofH * 0.55,
            bz,
            domeRad,
            domeRad * 1.15,
            0.52,
            0.55,
            0.58,
          );
        }
      }

      const bldgGeo0 = lod0Batcher.build();
      if (bldgGeo0) {
        geometries.push(bldgGeo0);
        const bldgMesh0 = new THREE.Mesh(bldgGeo0, this.buildingMaterial);
        bldgMesh0.castShadow = true;
        bldgMesh0.receiveShadow = true;
        lod0Group.add(bldgMesh0);
      }

      const bldgGeo1 = lod1Batcher.build();
      if (bldgGeo1) {
        geometries.push(bldgGeo1);
        const bldgMesh1 = new THREE.Mesh(bldgGeo1, this.buildingMaterial);
        bldgMesh1.castShadow = false;
        bldgMesh1.receiveShadow = true;
        lod1Group.add(bldgMesh1);
      }
      lod1Group.visible = false;
    }

    this.root.add(group);
    const data: ChunkData = {
      key,
      cx,
      cz,
      centerX,
      centerZ,
      group,
      lod0Group,
      lod1Group,
      colliders: chunkColliders,
      geometries,
    };
    this.chunks.set(key, data);
    return data;
  }

  private unloadChunk(chunk: ChunkData) {
    this.root.remove(chunk.group);
    for (const g of chunk.geometries) {
      g.dispose();
    }
    this.chunks.delete(chunk.key);
  }

  public async preloadAround(focusX: number, focusZ: number, immediateRadiusM = 600): Promise<void> {
    const colliderData = await loadTerra3mfColliders();
    if (this.disposed) return;
    if (colliderData) {
      this.indexColliders(colliderData.colliders);
    }

    const rad = Math.min(immediateRadiusM, 640);
    const minCx = Math.floor((focusX - rad) / CHUNK_SIZE_M);
    const maxCx = Math.floor((focusX + rad) / CHUNK_SIZE_M);
    const minCz = Math.floor((focusZ - rad) / CHUNK_SIZE_M);
    const maxCz = Math.floor((focusZ + rad) / CHUNK_SIZE_M);

    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) continue;
        const dist = Math.hypot(
          cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - focusX,
          cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - focusZ,
        );
        if (dist <= rad) {
          this.buildChunk(cx, cz);
        }
      }
    }
    this.updateFocus(focusX, focusZ);
  }

  public updateFocus(focusX: number, focusZ: number) {
    if (this.disposed) return;

    const loadRadiusM = 640;
    const visibleRadiusM = 740;
    const unloadRadiusM = 980;

    // 1. Distance LOD switching (LOD0 rich regional facades nearby, LOD1 clean silhouettes mid/far) & GC
    for (const chunk of this.chunks.values()) {
      const dist = Math.hypot(chunk.centerX - focusX, chunk.centerZ - focusZ);
      if (dist > unloadRadiusM) {
        this.unloadChunk(chunk);
      } else {
        const vis = dist <= visibleRadiusM;
        chunk.group.visible = vis;
        if (vis) {
          const useDetail = dist <= LOD_DETAIL_DIST_M;
          chunk.lod0Group.visible = useDetail;
          chunk.lod1Group.visible = !useDetail;
        }
      }
    }

    // 2. Build at most 2 missing nearby chunks per frame for buttery 60fps streaming
    const minCx = Math.floor((focusX - loadRadiusM) / CHUNK_SIZE_M);
    const maxCx = Math.floor((focusX + loadRadiusM) / CHUNK_SIZE_M);
    const minCz = Math.floor((focusZ - loadRadiusM) / CHUNK_SIZE_M);
    const maxCz = Math.floor((focusZ + loadRadiusM) / CHUNK_SIZE_M);

    const missing: Array<{ cx: number; cz: number; dist: number }> = [];
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cz}`;
        if (this.chunks.has(key)) continue;
        const dist = Math.hypot(
          cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - focusX,
          cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5 - focusZ,
        );
        if (dist <= loadRadiusM) {
          missing.push({ cx, cz, dist });
        }
      }
    }
    if (missing.length === 0) return;

    missing.sort((a, b) => a.dist - b.dist);
    for (const item of missing.slice(0, 2)) {
      this.buildChunk(item.cx, item.cz);
    }
  }

  /**
   * Fast O(1) smooth blueprint ground height query (zero cavity raycast overhead).
   */
  public sampleExactSurfaceY(x: number, z: number, _hintY: number): number | null {
    return groundHeightAt(x, z) + (isRoadMaskAt(x, z) ? 0.04 : 0);
  }

  /**
   * Smooth push-out against chunk building AABBs + external solid landmarks (Galata Tower, Copper Shop, etc.).
   */
  public resolveSolidWallCollisions(
    pos: THREE.Vector3,
    feetY: number,
    radius: number,
    passes = 2,
  ) {
    // 1. Check fast 2D chunk building AABB colliders around player
    const minCx = Math.floor((pos.x - radius - 2) / CHUNK_SIZE_M);
    const maxCx = Math.floor((pos.x + radius + 2) / CHUNK_SIZE_M);
    const minCz = Math.floor((pos.z - radius - 2) / CHUNK_SIZE_M);
    const maxCz = Math.floor((pos.z + radius + 2) / CHUNK_SIZE_M);

    for (let pass = 0; pass < passes; pass++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        for (let cx = minCx; cx <= maxCx; cx++) {
          const chunk = this.chunks.get(`${cx},${cz}`);
          if (!chunk) continue;
          for (const c of chunk.colliders) {
            if (c.maxY <= feetY + 0.35) continue;
            if (
              pos.x + radius > c.minX &&
              pos.x - radius < c.maxX &&
              pos.z + radius > c.minZ &&
              pos.z - radius < c.maxZ
            ) {
              const penLeft = pos.x + radius - c.minX;
              const penRight = c.maxX - (pos.x - radius);
              const penTop = pos.z + radius - c.minZ;
              const penBot = c.maxZ - (pos.z - radius);
              const minPen = Math.min(penLeft, penRight, penTop, penBot);
              if (minPen === penLeft) pos.x = c.minX - radius;
              else if (minPen === penRight) pos.x = c.maxX + radius;
              else if (minPen === penTop) pos.z = c.minZ - radius;
              else pos.z = c.maxZ + radius;
            }
          }
        }
      }
    }

    // 2. Raycast push-out against complex external solid landmarks (e.g. cylindrical Galata Tower, Copper Shop)
    if (this.solidEntries.length === 0) return;
    const candidateMeshes: THREE.Mesh[] = [];
    for (const entry of this.solidEntries) {
      if (!entry.tileRoot.visible) continue;
      if (
        pos.x + radius < entry.minX ||
        pos.x - radius > entry.maxX ||
        pos.z + radius < entry.minZ ||
        pos.z - radius > entry.maxZ
      ) {
        continue;
      }
      candidateMeshes.push(entry.mesh);
    }
    if (candidateMeshes.length === 0) return;

    this.wallRaycaster.far = radius;
    for (let pass = 0; pass < passes; pass++) {
      let moved = false;
      this.wallRayOrigin.set(pos.x, feetY + 0.9, pos.z);
      for (const dir of WALL_RAY_DIRS) {
        this.wallRaycaster.set(this.wallRayOrigin, dir);
        const hits = this.wallRaycaster.intersectObjects(candidateMeshes, false);
        if (hits.length === 0) continue;
        const hit = hits[0];
        if (hit.distance < radius) {
          const push = radius - hit.distance + 0.03;
          pos.x -= dir.x * push;
          pos.z -= dir.z * push;
          this.wallRayOrigin.x = pos.x;
          this.wallRayOrigin.z = pos.z;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  public dispose() {
    this.disposed = true;
    this.solidEntries = [];
    for (const chunk of Array.from(this.chunks.values())) {
      this.unloadChunk(chunk);
    }
    this.colliderBuckets.clear();
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures = [];
    this.buildingMaterial.dispose();
    this.terrainMaterial.dispose();
  }
}
