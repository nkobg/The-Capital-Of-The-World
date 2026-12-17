import * as THREE from 'three';
import { TerrainBuildingStreamer } from './terrainBuildings';
import { sampleTerrainTriangle } from './terrainRaster';
import type { createIstanbulMaterialLibrary } from '../assets-pack/istanbulAssetPack';
import { createTurkishArchitecturePbrAtlas } from '../assets-pack/pbrTextureForge';
import {
  getBlueprintMaskTexture,
  groundHeightAt,
  isRoadMaskAt,
  isWaterAt,
  latLngToWorld,
} from './istanbulRealGeo';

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
  colliders: BuildingColliderBox[];
  geometries: THREE.BufferGeometry[];
}

const CHUNK_SIZE_M = 200;
const TERRAIN_SEGS = 42;
const WALL_RAY_DIRS: THREE.Vector3[] = Array.from({ length: 8 }, (_, idx) => {
  const a = (idx / 8) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
});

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
  private sourceBuildings: TerrainBuildingStreamer;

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
    this.sourceBuildings = TerrainBuildingStreamer.withMaterial(manifest.tiles, this.buildingMaterial);
    this.root.add(this.sourceBuildings.root);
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
    for (const c of colliders) {
      if (![c.minX, c.maxX, c.minZ, c.maxZ, c.maxY].every(Number.isFinite) ||
          c.maxX <= c.minX || c.maxZ <= c.minZ) continue;
      // Index every overlapped chunk, not just the centre. Otherwise a long or
      // rotated building becomes non-solid when approached across a chunk seam.
      for (let cz = Math.floor(c.minZ / CHUNK_SIZE_M); cz <= Math.floor(c.maxZ / CHUNK_SIZE_M); cz++) {
        for (let cx = Math.floor(c.minX / CHUNK_SIZE_M); cx <= Math.floor(c.maxX / CHUNK_SIZE_M); cx++) {
          const key = `${cx},${cz}`;
          const list = this.colliderBuckets.get(key) ?? [];
          list.push(c);
          this.colliderBuckets.set(key, list);
        }
      }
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
          vec3 seabed = mix(vec3(0.68, 0.60, 0.44), vec3(0.14, 0.23, 0.28), (1.0 - smoothstep(-2.1, -0.3, vBpWorldPos.y)));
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
            // Project along the actual wall. A 16m world grid split windows
            // partway across a facade and stretched diagonal streets.
            vec2 n = wn.xz / max(length(wn.xz), 0.001);
            float plane = floor(dot(n, wp.xz) * 0.5 + 0.5);
            float seed = triHash(vec2(plane, floor(n.x * 8.0 + 0.5)));
            bandIndex = floor(seed * 4.0);
            float u = dot(wp.xz, vec2(n.y, -n.x)) / 14.0 + seed;
            float localV = clamp(fract(wp.y / 6.6), 0.01, 0.99);
            float v = (bandIndex + localV) * 0.25;
            return vec2(u, v);
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 triW = normalize(cross(dFdx(vTriWorldPos), dFdy(vTriWorldPos)));
          if (dot(triW, vTriWorldNormal) < 0.0) triW = -triW;
          float fBand = 0.0;
          vec2 triFacadeUv = computeArchFacadeUv(vTriWorldPos, triW, fBand);
          vec2 triRoofUv = vTriWorldPos.xz / 10.5;
          float isRoofTri = smoothstep(0.45, 0.76, triW.y);

          float roughVal = texture2D(uFacadeRoughnessMap, triFacadeUv).g;
          vec3 worldViewDir = normalize(cameraPosition - vTriWorldPos);
          vec3 wallTan = normalize(cross(vec3(0.0, 1.0, 0.0), triW + vec3(0.0005, 0.0, 0.0)));
          vec2 parallaxShift = vec2(dot(worldViewDir, wallTan) * 0.032, clamp(worldViewDir.y, -0.6, 0.6) * 0.008);
          float isGlass = 1.0 - smoothstep(0.18, 0.36, roughVal);

          vec3 facadeTex = texture2D(uFacadeMap, triFacadeUv).rgb;
          vec2 innerUv = vec2(
            triFacadeUv.x - parallaxShift.x,
            clamp((fract(vTriWorldPos.y / 6.6) - parallaxShift.y), 0.04, 0.96) * 0.25 + fBand * 0.25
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

    // Building visuals come from the converted source triangles, never collider AABBs.
    const chunkColliders = this.colliderBuckets.get(key) ?? [];

    this.root.add(group);
    const data: ChunkData = {
      key,
      cx,
      cz,
      centerX,
      centerZ,
      group,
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
    await this.sourceBuildings.preloadAround(focusX, focusZ);
    this.updateFocus(focusX, focusZ);
  }

  public updateFocus(focusX: number, focusZ: number) {
    if (this.disposed) return;

    this.sourceBuildings.updateFocus(focusX, focusZ);
    const loadRadiusM = 640;
    const visibleRadiusM = 740;
    const unloadRadiusM = 980;

    // 1. Keep source buildings and terrain on the same visible chunk footprint; GC distant terrain.
    for (const chunk of this.chunks.values()) {
      const dist = Math.hypot(chunk.centerX - focusX, chunk.centerZ - focusZ);
      if (dist > unloadRadiusM) {
        this.unloadChunk(chunk);
      } else {
        chunk.group.visible = dist <= visibleRadiusM;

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

    missing.sort((a, b) => a.dist - b.dist);
    for (const item of missing.slice(0, 2)) {
      this.buildChunk(item.cx, item.cz);
    }
    this.sourceBuildings.setVisibleChunks(new Set(
      [...this.chunks.values()].filter((chunk) => chunk.group.visible).map((chunk) => chunk.key),
    ));
  }

  /**
   * Exact O(1) height on the rendered terrain triangle, including its road offset.
   */
  public sampleExactSurfaceY(x: number, z: number, _hintY: number): number | null {
    const cx = Math.floor(x / CHUNK_SIZE_M), cz = Math.floor(z / CHUNK_SIZE_M);
    const chunk = this.chunks.get(`${cx},${cz}`);
    if (!chunk) return null;
    const u = (x - cx * CHUNK_SIZE_M) / CHUNK_SIZE_M * TERRAIN_SEGS;
    const v = (z - cz * CHUNK_SIZE_M) / CHUNK_SIZE_M * TERRAIN_SEGS;
    const ix = Math.min(TERRAIN_SEGS - 1, Math.floor(u));
    const iz = Math.min(TERRAIN_SEGS - 1, Math.floor(v));
    const pos = chunk.geometries[0].getAttribute('position');
    const i = iz * (TERRAIN_SEGS + 1) + ix;
    return sampleTerrainTriangle(
      pos.getY(i), pos.getY(i + 1),
      pos.getY(i + TERRAIN_SEGS + 1), pos.getY(i + TERRAIN_SEGS + 2),
      u - ix, v - iz,
    );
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
    this.sourceBuildings.dispose();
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
