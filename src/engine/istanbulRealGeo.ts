import * as THREE from 'three';
import { GpsCoordinate, MAP_CONFIG } from '../config/gameConfig';

export interface WorldPoint {
  x: number;
  z: number;
}

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
  maxY?: number;
}

export interface BridgeZone {
  id: string;
  start: WorldPoint;
  end: WorldPoint;
  halfWidth: number;
  deckY: number;
}

const METERS_PER_LAT = 111132;

export function latLngToWorld(
  coord: GpsCoordinate,
  center: GpsCoordinate = MAP_CONFIG.center,
): WorldPoint {
  const metersPerLng = 111320 * Math.cos(THREE.MathUtils.degToRad(center.lat));
  return {
    x: (coord.lng - center.lng) * metersPerLng,
    z: -(coord.lat - center.lat) * METERS_PER_LAT,
  };
}

export function worldToLatLng(
  x: number,
  z: number,
  center: GpsCoordinate = MAP_CONFIG.center,
): GpsCoordinate {
  const metersPerLng = 111320 * Math.cos(THREE.MathUtils.degToRad(center.lat));
  return {
    lat: center.lat - z / METERS_PER_LAT,
    lng: center.lng + x / metersPerLng,
  };
}

// ----------------------------------------------------------------------------
// REAL ISTANBUL WGS84 COASTLINE (GOLDEN HORN, BOSPHORUS & SEA OF MARMARA)
// Continuous non-self-intersecting shoreline polygon surrounding European
// peninsula & Historic Peninsula (Sultanahmet / Eminönü).
// ----------------------------------------------------------------------------
export const ISTANBUL_WATER_WGS84: GpsCoordinate[] = [
  // European Bank (Unkapanı -> Azapkapı -> Galata Bridge North -> Karaköy -> Kabataş -> Ortaköy)
  { lat: 41.0246, lng: 28.9520 },
  { lat: 41.0226, lng: 28.9675 },
  { lat: 41.0220, lng: 28.9720 },
  { lat: 41.0216, lng: 28.9736 }, // Galata Bridge N
  { lat: 41.0224, lng: 28.9758 }, // Karaköy Pier
  { lat: 41.0246, lng: 28.9794 }, // Galataport
  { lat: 41.0278, lng: 28.9838 }, // Tophane
  { lat: 41.0315, lng: 28.9885 }, // Fındıklı
  { lat: 41.0348, lng: 28.9922 }, // Kabataş
  { lat: 41.0392, lng: 28.9998 }, // Dolmabahçe
  { lat: 41.0428, lng: 29.0085 }, // Beşiktaş
  { lat: 41.0467, lng: 29.0248 }, // Ortaköy W
  { lat: 41.0472, lng: 29.0271 }, // Ortaköy Mosque Point
  { lat: 41.0484, lng: 29.0308 }, // Bosphorus Bridge Europe N
  { lat: 41.0575, lng: 29.0410 }, // Kuruçeşme
  { lat: 41.0720, lng: 29.0540 },
  // Asian Bank horizon bounds
  { lat: 41.0720, lng: 29.0750 },
  { lat: 41.0250, lng: 29.0420 },
  { lat: 40.9850, lng: 29.0200 },
  // Sea of Marmara South bounds
  { lat: 40.9850, lng: 28.9520 },
  // Historic Peninsula Coastline (Kumkapı -> Cankurtaran -> Sarayburnu -> Sirkeci -> Eminönü)
  { lat: 41.0008, lng: 28.9520 },
  { lat: 41.0018, lng: 28.9745 },
  { lat: 41.0038, lng: 28.9818 },
  { lat: 41.0076, lng: 28.9862 },
  { lat: 41.0145, lng: 28.9876 }, // Sarayburnu Tip
  { lat: 41.0176, lng: 28.9766 }, // Sirkeci
  { lat: 41.0185, lng: 28.9726 }, // Galata Bridge S (Eminönü)
  { lat: 41.0192, lng: 28.9675 },
  { lat: 41.0204, lng: 28.9520 },
];

// European European/Golden Horn shoreline subset for spawning waterfront props cleanly
export const EUROPEAN_SHORELINE_WGS84: GpsCoordinate[] = ISTANBUL_WATER_WGS84.slice(0, 15);

// Real SRTM topographic anchor elevations in meters across central Istanbul
const ELEVATION_ANCHORS: Array<{ lat: number; lng: number; elevM: number }> = [
  { lat: 41.0225, lng: 28.9756, elevM: 1.6 }, // Karaköy Pier
  { lat: 41.0235, lng: 28.9736, elevM: 3.5 }, // Bankalar West
  { lat: 41.0246, lng: 28.9750, elevM: 11.0 }, // Yüksek Kaldırım mid
  { lat: 41.0256, lng: 28.9741, elevM: 22.0 }, // Galata Tower base
  { lat: 41.0275, lng: 28.9735, elevM: 31.0 }, // Şişhane Ridge
  { lat: 41.0335, lng: 28.9778, elevM: 42.0 }, // İstiklal Ave · Pera Ridge
  { lat: 41.0365, lng: 28.9855, elevM: 44.0 }, // Taksim Square
  { lat: 41.0282, lng: 28.9835, elevM: 2.0 }, // Tophane Shore
  { lat: 41.0352, lng: 28.9918, elevM: 2.0 }, // Kabataş Shore
  { lat: 41.0472, lng: 29.0268, elevM: 1.8 }, // Ortaköy Waterfront
  { lat: 41.0492, lng: 29.0245, elevM: 18.0 }, // Ortaköy Inland Hill
  { lat: 41.0462, lng: 29.0150, elevM: 28.0 }, // Yıldız Slope
  { lat: 41.0180, lng: 28.9726, elevM: 2.0 }, // Eminönü Quay
  { lat: 41.0125, lng: 28.9835, elevM: 22.0 }, // Topkapı / Gülhane Ridge
  { lat: 41.0086, lng: 28.9802, elevM: 26.0 }, // Sultanahmet Square
  { lat: 41.0054, lng: 28.9768, elevM: 24.0 }, // Blue Mosque Plaza
  { lat: 41.0040, lng: 28.9822, elevM: 2.2 }, // Cankurtaran Shore
];

// Active runtime geospatial context synchronized to active district center
let activeCenter: GpsCoordinate = { ...MAP_CONFIG.center };
let activeWaterPolygons: WorldPoint[][] = [
  ISTANBUL_WATER_WGS84.map((c) => latLngToWorld(c, MAP_CONFIG.center)),
];
let activePierPolygons: WorldPoint[][] = [];
let activeBridgeZones: BridgeZone[] = [];

export interface TerraLandmark {
  kind: 'lighthouse' | 'bridge-tower';
  lat: number;
  lng: number;
  elevM: number;
}

export interface TerraDemGrid {
  width: number;
  height: number;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  worldSpaceY?: boolean;
  elevations: Float32Array;
  waterMask: Uint8Array | null;
  landmarks: TerraLandmark[];
}

let cachedDemGrid: TerraDemGrid | null = null;
let demLoadPromise: Promise<TerraDemGrid | null> | null = null;
let cachedBlueprintMaskTex: THREE.DataTexture | null = null;
let exactGroundRaycaster: ((x: number, z: number, hintY: number) => number | null) | null = null;

export function set3mfGroundRaycaster(
  fn: ((x: number, z: number, hintY: number) => number | null) | null,
) {
  exactGroundRaycaster = fn;
}

export function is3mfTerrainActive(): boolean {
  return Boolean(cachedDemGrid?.worldSpaceY && cachedDemGrid.waterMask);
}

/**
 * Eliminates 3D-printer street/hillside cavities (e.g. -55m holes inside dry mask=1 cells),
 * smooths jagged slicing steps into drivable/walkable real terrain, and depresses every
 * water body (Bosphorus, Golden Horn, canals, inland pools) cleanly to -2.4m so water fills them.
 */
function sanitizeBlueprintDem(dem: TerraDemGrid) {
  const { width, height, elevations, waterMask } = dem;
  if (!waterMask) return;
  const n = width * height;

  const isPureWaterCell = (m: number) => m === 0 || (m & 8) !== 0 && (m & 6) === 0;
  const isLandOrDeck = (m: number) => (m & 6) !== 0 || ((m & 1) !== 0 && (m & 8) === 0);

  // 1. Identify corrupt negative cavities inside dry land/roads (elev < 0.35 on dry/road cells)
  const validDry = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const m = waterMask[i];
    if (isLandOrDeck(m) && elevations[i] >= 0.35) {
      validDry[i] = 1;
    } else if ((m & 6) !== 0 && elevations[i] >= 0.2) {
      validDry[i] = 1;
    }
  }

  // 2. Iteratively inpaint cavities from valid dry neighbors (fills every character-level sinkhole)
  const nextElev = new Float32Array(elevations);
  for (let pass = 0; pass < 14; pass++) {
    let changed = false;
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        if (!isLandOrDeck(waterMask[i]) || validDry[i]) continue;
        let sum = 0;
        let cnt = 0;
        for (const ni of [i - 1, i + 1, i - width, i + width]) {
          if (validDry[ni]) {
            sum += nextElev[ni];
            cnt++;
          }
        }
        if (cnt > 0) {
          nextElev[i] = sum / cnt;
          validDry[i] = 1;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // Clamp any remaining isolated edge dry cells & submerge water cells cleanly
  for (let i = 0; i < n; i++) {
    const m = waterMask[i];
    if (isPureWaterCell(m)) {
      nextElev[i] = -2.4;
    } else if (nextElev[i] < 0.65) {
      nextElev[i] = (m & 4) !== 0 ? 1.55 : 0.85;
    }
  }

  // 3. Two gentle Gaussian smoothing passes strictly over dry land/road cells (keeps coastlines & cliffs crisp)
  const buf = new Float32Array(nextElev);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? nextElev : buf;
    const dst = pass === 0 ? buf : nextElev;
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        if (isPureWaterCell(waterMask[i])) {
          dst[i] = -2.4;
          continue;
        }
        let acc = src[i] * 4;
        let wSum = 4;
        for (const [ox, oy, w] of [
          [-1, 0, 2],
          [1, 0, 2],
          [0, -1, 2],
          [0, 1, 2],
          [-1, -1, 1],
          [1, -1, 1],
          [-1, 1, 1],
          [1, 1, 1],
        ] as const) {
          const ni = (y + oy) * width + (x + ox);
          if (!isPureWaterCell(waterMask[ni])) {
            acc += src[ni] * w;
            wSum += w;
          }
        }
        dst[i] = acc / wSum;
      }
    }
  }

  // 4. Extra slope-grading pass along steep cobbled streets & hillside paths to soften abrupt 3MF voxel steps
  const roadStepBuf = new Float32Array(nextElev);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const m = waterMask[i];
      if (isPureWaterCell(m)) continue;
      const isRoad = (m & 2) !== 0;
      const gx = (nextElev[i + 1] - nextElev[i - 1]) * 0.5;
      const gz = (nextElev[i + width] - nextElev[i - width]) * 0.5;
      const grad = Math.hypot(gx, gz);
      if (!isRoad && grad < 1.2) continue;
      let acc = nextElev[i] * (isRoad ? 2 : 3);
      let wSum = isRoad ? 2 : 3;
      for (const ni of [i - 1, i + 1, i - width, i + width]) {
        if (!isPureWaterCell(waterMask[ni])) {
          acc += nextElev[ni];
          wSum += 1;
        }
      }
      roadStepBuf[i] = acc / wSum;
    }
  }

  elevations.set(roadStepBuf);
}

/**
 * Returns a GPU-ready RGBA DataTexture encoding the 1024x844 blueprint land/road/pier/water mask.
 * R = Road/Bridge, G = Pier, B = Water (sea/canal/pool), A = Dry Land
 */
export function getBlueprintMaskTexture(): THREE.DataTexture | null {
  if (cachedBlueprintMaskTex) return cachedBlueprintMaskTex;
  const dem = cachedDemGrid;
  if (!dem?.waterMask) return null;

  const { width, height, waterMask } = dem;
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const m = waterMask[i];
    const isBridge = (m & 2) !== 0 && (m & 8) !== 0;
    const isRoad = (m & 2) !== 0;
    const isPier = (m & 4) !== 0;
    const isWater = m === 0 || ((m & 8) !== 0 && (m & 6) === 0);
    const isLand = !isWater || isBridge;

    const p = i * 4;
    rgba[p] = isRoad ? 255 : 0;
    rgba[p + 1] = isPier ? 255 : 0;
    rgba[p + 2] = isWater ? 255 : 0;
    rgba[p + 3] = isLand ? 255 : 0;
  }

  const tex = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedBlueprintMaskTex = tex;
  return tex;
}

/**
 * Loads the pre-processed 1024x844 Float32 elevation grid & water/road/pier mask
 * rasterized directly from TerraPrinter 3MF geometry, then repairs street cavities.
 */
export async function loadTerraPrinterDem(): Promise<TerraDemGrid | null> {
  if (cachedDemGrid) return cachedDemGrid;
  if (!demLoadPromise) {
    demLoadPromise = (async () => {
      try {
        const [metaRes, binRes, maskRes] = await Promise.all([
          fetch('/assets/map/istanbul_dem.json'),
          fetch('/assets/map/istanbul_dem.bin'),
          fetch('/assets/map/istanbul_water.bin'),
        ]);
        if (!metaRes.ok || !binRes.ok) return null;
        const meta = (await metaRes.json()) as Omit<TerraDemGrid, 'elevations' | 'waterMask'>;
        const buf = await binRes.arrayBuffer();
        const elevations = new Float32Array(buf);
        if (elevations.length < meta.width * meta.height) return null;

        let waterMask: Uint8Array | null = null;
        if (maskRes.ok) {
          const mbuf = await maskRes.arrayBuffer();
          const m = new Uint8Array(mbuf);
          if (m.length >= meta.width * meta.height) {
            waterMask = m;
          }
        }

        const grid: TerraDemGrid = { ...meta, elevations, waterMask };
        sanitizeBlueprintDem(grid);
        cachedDemGrid = grid;
        return cachedDemGrid;
      } catch {
        return null;
      }
    })();
  }
  return demLoadPromise;
}

export function getTerraPrinterLandmarks(): TerraLandmark[] {
  return cachedDemGrid?.landmarks ?? [];
}

export function getTerraDemRaster(): TerraDemGrid | null {
  return cachedDemGrid;
}

export function getActiveCenter(): GpsCoordinate {
  return { ...activeCenter };
}

function sampleTerraDemElevation(lat: number, lng: number): number | null {
  const dem = cachedDemGrid;
  if (!dem) return null;
  if (lat < dem.minLat || lat > dem.maxLat || lng < dem.minLng || lng > dem.maxLng) {
    return null;
  }
  const u = ((lng - dem.minLng) / (dem.maxLng - dem.minLng)) * (dem.width - 1);
  const v = ((lat - dem.minLat) / (dem.maxLat - dem.minLat)) * (dem.height - 1);
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const x1 = Math.min(dem.width - 1, x0 + 1);
  const y1 = Math.min(dem.height - 1, y0 + 1);
  const tx = u - x0;
  const ty = v - y0;

  const h00 = dem.elevations[y0 * dem.width + x0];
  const h10 = dem.elevations[y0 * dem.width + x1];
  const h01 = dem.elevations[y1 * dem.width + x0];
  const h11 = dem.elevations[y1 * dem.width + x1];
  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * ty;
}

function sample3mfMaskAtLatLng(lat: number, lng: number): number | null {
  const dem = cachedDemGrid;
  if (!dem?.waterMask) return null;
  if (lat < dem.minLat || lat > dem.maxLat || lng < dem.minLng || lng > dem.maxLng) {
    return null;
  }
  const px = Math.round(((lng - dem.minLng) / (dem.maxLng - dem.minLng)) * (dem.width - 1));
  const py = Math.round(((lat - dem.minLat) / (dem.maxLat - dem.minLat)) * (dem.height - 1));
  return dem.waterMask[py * dem.width + px];
}

export function setActiveGeoContext(
  center: GpsCoordinate,
  extraWaterPolys: WorldPoint[][] = [],
  pierPolys: WorldPoint[][] = [],
  bridgeZones: BridgeZone[] = [],
) {
  activeCenter = { ...center };
  const baseWater = ISTANBUL_WATER_WGS84.map((c) => latLngToWorld(c, center));
  activeWaterPolygons = [baseWater, ...extraWaterPolys];
  activePierPolygons = pierPolys;
  activeBridgeZones = bridgeZones;
}

export function pointInPolygon(x: number, z: number, poly: WorldPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointOnBridgeZone(x: number, z: number): BridgeZone | null {
  for (const b of activeBridgeZones) {
    const dx = b.end.x - b.start.x;
    const dz = b.end.z - b.start.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1) continue;
    const t = ((x - b.start.x) * dx + (z - b.start.z) * dz) / len2;
    if (t < -0.02 || t > 1.02) continue;
    const px = b.start.x + t * dx;
    const pz = b.start.z + t * dz;
    if (Math.hypot(x - px, z - pz) <= b.halfWidth) return b;
  }
  return null;
}

export function isWaterAt(x: number, z: number): boolean {
  if (pointOnBridgeZone(x, z)) return false;

  if (cachedDemGrid?.waterMask) {
    const gps = worldToLatLng(x, z, activeCenter);
    const mask = sample3mfMaskAtLatLng(gps.lat, gps.lng);
    if (mask !== null) {
      // mask bits: 1 = dry terrain, 2 = road/bridge deck, 4 = pier, 8 = sea terrain
      if ((mask & 2) !== 0 || (mask & 4) !== 0) return false;
      if ((mask & 1) !== 0) return false;
      if ((mask & 8) !== 0) return true;
      // Outer void beyond TerraPrinter polygon counts as navigable outer Bosphorus sea
      return true;
    }
  }

  for (const pier of activePierPolygons) {
    if (pier.length >= 3 && pointInPolygon(x, z, pier)) return false;
  }
  for (const poly of activeWaterPolygons) {
    if (poly.length >= 3 && pointInPolygon(x, z, poly)) return true;
  }
  return false;
}

export function isRoadMaskAt(x: number, z: number): boolean {
  if (pointOnBridgeZone(x, z)) return true;
  if (cachedDemGrid?.waterMask) {
    const gps = worldToLatLng(x, z, activeCenter);
    const mask = sample3mfMaskAtLatLng(gps.lat, gps.lng);
    if (mask !== null && (mask & 2) !== 0) {
      return true;
    }
  }
  return false;
}

export function isNearRoadMaskAt(x: number, z: number, marginM = 3.2): boolean {
  if (isRoadMaskAt(x, z)) return true;
  if (!cachedDemGrid?.waterMask) return false;
  const radii = marginM > 2.2 ? [marginM * 0.55, marginM] : [marginM];
  for (const r of radii) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (isRoadMaskAt(x + Math.cos(a) * r, z + Math.sin(a) * r)) {
        return true;
      }
    }
  }
  return false;
}

export function isInsideBoxCollider(
  x: number,
  z: number,
  colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>,
  pad = 1.4,
): boolean {
  for (const c of colliders) {
    if (x + pad > c.minX && x - pad < c.maxX && z + pad > c.minZ && z - pad < c.maxZ) {
      return true;
    }
  }
  return false;
}

export function groundSlopeAt(x: number, z: number): number {
  const step = 1.5;
  const hc = groundHeightAt(x, z);
  const hx1 = groundHeightAt(x + step, z);
  const hx0 = groundHeightAt(x - step, z);
  const hz1 = groundHeightAt(x, z + step);
  const hz0 = groundHeightAt(x, z - step);
  const maxD = Math.max(
    Math.abs(hx1 - hc),
    Math.abs(hx0 - hc),
    Math.abs(hz1 - hc),
    Math.abs(hz0 - hc),
  );
  return maxD / step;
}

/**
 * Computes unit surface normal at world (x, z) into caller-provided target Vector3 (zero GC).
 */
export function sampleTerrainNormalAt(
  x: number,
  z: number,
  outNormal: THREE.Vector3,
  sampleStep = 1.25,
): THREE.Vector3 {
  const hx1 = groundHeightAt(x + sampleStep, z);
  const hx0 = groundHeightAt(x - sampleStep, z);
  const hz1 = groundHeightAt(x, z + sampleStep);
  const hz0 = groundHeightAt(x, z - sampleStep);
  outNormal.set(hx0 - hx1, 2 * sampleStep, hz0 - hz1).normalize();
  return outNormal;
}

export function surfaceKindAt(x: number, z: number): 'road' | 'cobble' | 'pier' | 'earth' {
  if (isWaterAt(x, z)) return 'earth';
  if (cachedDemGrid?.waterMask) {
    const gps = worldToLatLng(x, z, activeCenter);
    const mask = sample3mfMaskAtLatLng(gps.lat, gps.lng);
    if (mask !== null) {
      if ((mask & 4) !== 0) return 'pier';
      if ((mask & 2) !== 0) {
        return groundSlopeAt(x, z) > 0.08 ? 'cobble' : 'road';
      }
    }
  }
  return pointOnBridgeZone(x, z) ? 'road' : 'earth';
}

/**
 * Real-world Istanbul hydrodynamic surface current vector (m/s):
 * - Bosphorus Strait (east channel): Predominant North-to-South Black Sea outflow (~1.2–1.9 m/s, +Z)
 *   curving slightly southwest near Sarayburnu & Karaköy capes.
 * - Golden Horn Estuary (Haliç, west of Karaköy): Slower tidal exchange & gentle confluence eddies (~0.35–0.65 m/s),
 *   damped very close to stone seawalls so docked hulls rest cleanly.
 */
export function sampleWaterCurrentAt(
  x: number,
  z: number,
  elapsedSec: number,
  out?: { x: number; z: number },
): { x: number; z: number } {
  const res = out ?? { x: 0, z: 0 };
  const shoreDist = signedShoreDistanceAt(x, z);
  // Damp current near seawalls (within 6m of quay) so docked boats stay gentle
  const shoreMask = shoreDist >= 0 ? 0 : THREE.MathUtils.clamp((-shoreDist - 2.5) / 14.0, 0.12, 1.0);

  // Golden Horn vs Main Bosphorus throat blend across Karaköy confluence (x ≈ 140..260)
  const bosphorusWeight = THREE.MathUtils.smoothstep(x, 80, 320);

  // Main Bosphorus Black-Sea -> Marmara southward stream (+Z is South in game world)
  const capeBoost = 1.0 + 0.38 * Math.exp(-Math.pow((x - 360) / 240, 2) - Math.pow((z - 560) / 260, 2));
  const bosphorusVx = (-0.28 + Math.sin(z * 0.004 + elapsedSec * 0.12) * 0.16) * capeBoost;
  const bosphorusVz = 1.38 * capeBoost;

  // Golden Horn slow eastward outflow + confluence eddy
  const eddyAngle = x * 0.008 + z * 0.009 + elapsedSec * 0.09;
  const halicVx = 0.42 + Math.cos(eddyAngle) * 0.22;
  const halicVz = 0.16 + Math.sin(eddyAngle) * 0.24;

  res.x = THREE.MathUtils.lerp(halicVx, bosphorusVx, bosphorusWeight) * shoreMask;
  res.z = THREE.MathUtils.lerp(halicVz, bosphorusVz, bosphorusWeight) * shoreMask;
  return res;
}

function distToPolygonBoundary(x: number, z: number, poly: WorldPoint[]): number {
  let minD2 = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j].x;
    const az = poly[j].z;
    const bx = poly[i].x;
    const bz = poly[i].z;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-6 ? THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1) : 0;
    const cx = ax + t * dx;
    const cz = az + t * dz;
    const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

/**
 * Signed coastal distance in meters:
 *  < 0 => open water (depth grows toward channel center)
 *  = 0 => exact shoreline / seawall / pier edge
 *  > 0 => dry land inland distance
 */
export function signedShoreDistanceAt(x: number, z: number): number {
  if (cachedDemGrid?.waterMask) {
    const inSea = isWaterAt(x, z);
    const rings = [2.5, 6, 12, 22, 36, 56, 82];
    let hitDist = 82;
    let found = false;
    for (const r of rings) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (isWaterAt(x + Math.cos(a) * r, z + Math.sin(a) * r) !== inSea) {
          hitDist = r;
          found = true;
          break;
        }
      }
      if (found) break;
    }
    return inSea ? -hitDist : hitDist;
  }

  for (const pier of activePierPolygons) {
    if (pier.length >= 3 && pointInPolygon(x, z, pier)) {
      return Math.max(0.5, distToPolygonBoundary(x, z, pier));
    }
  }
  const mainWater = activeWaterPolygons[0];
  if (!mainWater || mainWater.length < 3) return 50;

  let minD = distToPolygonBoundary(x, z, mainWater);
  for (let k = 1; k < activeWaterPolygons.length; k++) {
    const p = activeWaterPolygons[k];
    if (p.length >= 3) {
      minD = Math.min(minD, distToPolygonBoundary(x, z, p));
    }
  }
  for (const pier of activePierPolygons) {
    if (pier.length >= 3) {
      minD = Math.min(minD, distToPolygonBoundary(x, z, pier));
    }
  }
  return isWaterAt(x, z) ? -minD : minD;
}

/**
 * Generates an UnsignedByte DataTexture encoding signedShoreDistanceAt
 * across [-halfExtent, +halfExtent] meters for real-time coastal seafoam & shallow water shaders.
 * Red channel: 0.5 = shoreline, 0.0 = -80m deep sea, 1.0 = +80m inland.
 */
export function createShorelineSdfTexture(halfExtent = 3400): THREE.DataTexture {
  const size = 384;
  const data = new Uint8Array(size * size * 4);
  const maxRange = 80;

  for (let row = 0; row < size; row++) {
    const v = row / (size - 1);
    const wz = (0.5 - v) * (halfExtent * 2);
    for (let col = 0; col < size; col++) {
      const u = col / (size - 1);
      const wx = (u - 0.5) * (halfExtent * 2);
      const sd = signedShoreDistanceAt(wx, wz);
      const norm = THREE.MathUtils.clamp((sd + maxRange) / (maxRange * 2), 0, 1);
      const byte = Math.round(norm * 255);
      const idx = (row * size + col) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Topographic Istanbul ground height in meters directly matching the TerraPrinter 3MF surface
 * when active, or fallback SRTM anchor interpolation outside 3MF bounds.
 */
export function groundHeightAt(x: number, z: number): number {
  const gps = worldToLatLng(x, z, activeCenter);
  const demElev = sampleTerraDemElevation(gps.lat, gps.lng);

  if (cachedDemGrid?.worldSpaceY && demElev !== null) {
    if (isWaterAt(x, z)) {
      return -1.45;
    }
    return demElev;
  }

  const bridge = pointOnBridgeZone(x, z);
  if (bridge) return bridge.deckY;

  for (const pier of activePierPolygons) {
    if (pier.length >= 3 && pointInPolygon(x, z, pier)) return 1.65;
  }

  const mainWater = activeWaterPolygons[0];
  for (const poly of activeWaterPolygons) {
    if (poly.length >= 3 && pointInPolygon(x, z, poly)) {
      const seaDist = mainWater ? distToPolygonBoundary(x, z, mainWater) : 20;
      const shelf = THREE.MathUtils.smoothstep(seaDist, 0, 18);
      const sandRipple = Math.sin(x * 0.19 + z * 0.14) * 0.14 * (1 - shelf);
      return THREE.MathUtils.lerp(-0.22, -3.2, shelf) + sandRipple;
    }
  }

  let weightSum = 0;
  let valSum = 0;
  for (const a of ELEVATION_ANCHORS) {
    const dLat = (gps.lat - a.lat) * 111.132;
    const dLng = (gps.lng - a.lng) * 84.0;
    const d2 = dLat * dLat + dLng * dLng + 0.0028;
    const w = 1 / (d2 * d2);
    weightSum += w;
    valSum += a.elevM * w;
  }
  const anchorElev = weightSum > 0 ? valSum / weightSum : 4;
  const shoreDist = mainWater ? distToPolygonBoundary(x, z, mainWater) : 200;
  const quayBlend = THREE.MathUtils.smoothstep(shoreDist, 0.5, 4.2);
  const shoreFlatten = THREE.MathUtils.smoothstep(shoreDist, 3.5, 48);
  const ridgeHarmonic =
    (Math.sin(x * 0.021) * Math.cos(z * 0.019) * 0.34 +
      Math.sin(x * 0.065 + z * 0.052) * 0.11) *
    shoreFlatten;

  const inlandY = THREE.MathUtils.lerp(1.58, Math.max(1.58, anchorElev), shoreFlatten) + ridgeHarmonic;
  return THREE.MathUtils.lerp(0.10, inlandY, quayBlend);
}

/**
 * Exact 3D triangle surface elevation on the rendered 3MF Terrain/Road/Pier mesh when loaded,
 * smoothly falling back to the 1024x844 DEM grid.
 */
export function exactGroundHeightAt(x: number, z: number): number {
  const hint = groundHeightAt(x, z);
  if (isWaterAt(x, z)) return -1.45;
  if (exactGroundRaycaster) {
    const hit = exactGroundRaycaster(x, z, hint);
    if (hit !== null && Math.abs(hit - hint) < 35) {
      return hit;
    }
  }
  return hint;
}

/**
 * Finds the nearest safe dry-land point & shoreline azimuth for pushing actors back onto quays.
 */
export function pushOutOfWater(x: number, z: number): WorldPoint {
  if (!isWaterAt(x, z)) return { x, z };
  const radiusSteps = [6, 14, 24, 38, 56, 80, 120, 180];
  for (const rad of radiusSteps) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = x + Math.cos(a) * rad;
      const tz = z + Math.sin(a) * rad;
      if (!isWaterAt(tx, tz)) return { x: tx, z: tz };
    }
  }
  return { x: 42, z: 277 };
}

/**
 * Walks along direction (dirX, dirZ) to locate the exact dry-to-water seawall transition
 * on the active 3MF mask or polygon map.
 */
export function probeShorelineEdge(
  startX: number,
  startZ: number,
  dirX = 0,
  dirZ = 1,
  maxStepsM = 280,
): { landX: number; landZ: number; waterX: number; waterZ: number; yawTowardWater: number } | null {
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len;
  const dz = dirZ / len;
  let wasDry = !isWaterAt(startX, startZ);

  for (let d = 4; d <= maxStepsM; d += 4) {
    const px = startX + dx * d;
    const pz = startZ + dz * d;
    const nowWater = isWaterAt(px, pz);
    if (wasDry && nowWater && isWaterAt(px + dx * 12, pz + dz * 12)) {
      return {
        landX: px - dx * 5.5,
        landZ: pz - dz * 5.5,
        waterX: px + dx * 9.5,
        waterZ: pz + dz * 9.5,
        yawTowardWater: Math.atan2(dx, dz),
      };
    }
    wasDry = !nowWater;
  }
  return null;
}

/**
 * Returns sampled shoreline positions (land side) near current active center,
 * combining WGS84 harbor coastline & real 3MF DEM coastline scan, sorted near Karaköy quay.
 */
export function sampleLocalShorelinePoints(
  center: GpsCoordinate,
  maxRadiusM = 620,
): Array<{ x: number; z: number; yawTowardWater: number }> {
  const results: Array<{ x: number; z: number; yawTowardWater: number }> = [];
  const shorePts = ISTANBUL_WATER_WGS84.map((c) => latLngToWorld(c, center));

  const tryPushPoint = (lx: number, lz: number, yawTowardWater: number) => {
    if (results.some((r) => Math.hypot(r.x - lx, r.z - lz) < 26)) return;
    if (!isWaterAt(lx, lz)) {
      results.push({ x: lx, z: lz, yawTowardWater });
    }
  };

  // Direct 3MF DEM coastline probe south from Karaköy / Tophane / Galataport so real 3MF seawall quays come first
  if (cachedDemGrid?.waterMask) {
    for (const scanX of [48, 86, 128, 12, -48, 185, 255, 315]) {
      const edge = probeShorelineEdge(scanX, 340, 0, 1, 220);
      if (
        edge &&
        Math.hypot(edge.landX, edge.landZ) <= maxRadiusM + 120 &&
        !isNearRoadMaskAt(edge.landX, edge.landZ, 1.8) &&
        groundSlopeAt(edge.landX, edge.landZ) < 0.65
      ) {
        tryPushPoint(edge.landX, edge.landZ, edge.yawTowardWater);
      }
    }
  }

  for (let i = 0; i < shorePts.length - 1; i++) {
    const a = shorePts[i];
    const b = shorePts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 2 || segLen > 2400) continue;

    const steps = Math.max(1, Math.floor(segLen / 45));
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const pz = THREE.MathUtils.lerp(a.z, b.z, t);
      if (Math.hypot(px, pz) > maxRadiusM) continue;

      const dx = (b.x - a.x) / segLen;
      const dz = (b.z - a.z) / segLen;
      const nx = -dz;
      const nz = dx;
      const sideAWater = isWaterAt(px + nx * 16, pz + nz * 16);
      const sideBWater = isWaterAt(px - nx * 16, pz - nz * 16);
      if (sideAWater === sideBWater) continue;

      const toWaterX = sideAWater ? nx : -nx;
      const toWaterZ = sideAWater ? nz : -nz;
      let landX = px - toWaterX * 4;
      let landZ = pz - toWaterZ * 4;
      let valid = false;
      for (const offset of [0, 5, 10, 16, 24, -5]) {
        const tx = px - toWaterX * (4 + offset);
        const tz = pz - toWaterZ * (4 + offset);
        if (
          !isWaterAt(tx, tz) &&
          isWaterAt(tx + toWaterX * 18, tz + toWaterZ * 18) &&
          !isNearRoadMaskAt(tx, tz, 2.2) &&
          groundSlopeAt(tx, tz) < 0.55
        ) {
          landX = tx;
          landZ = tz;
          valid = true;
          break;
        }
      }
      if (valid) {
        tryPushPoint(landX, landZ, Math.atan2(toWaterX, toWaterZ));
      }
    }
  }

  // Prefer quays closest to Karaköy waterfront focal area (x=72, z=455) so nearby boats/fishermen spawn right near player!
  const focusX = Math.hypot(center.lat - 41.0256, center.lng - 28.9744) < 0.02 ? 72 : 0;
  const focusZ = Math.hypot(center.lat - 41.0256, center.lng - 28.9744) < 0.02 ? 455 : 0;
  results.sort(
    (a, b) =>
      Math.hypot(a.x - focusX, a.z - focusZ) - Math.hypot(b.x - focusX, b.z - focusZ),
  );
  return results;
}

export function findWaterShippingPoint(
  center: GpsCoordinate,
  preferredOffset: WorldPoint = { x: 85, z: 530 },
): WorldPoint | null {
  const isOpenWater = (wx: number, wz: number) =>
    isWaterAt(wx, wz) &&
    isWaterAt(wx + 28, wz) &&
    isWaterAt(wx - 28, wz) &&
    isWaterAt(wx, wz + 24) &&
    isWaterAt(wx, wz - 24);

  if (isOpenWater(preferredOffset.x, preferredOffset.z)) {
    return preferredOffset;
  }

  // Prioritize Golden Horn / Bosphorus mouth right off Karaköy Quay (x=60..280, z=485..650)
  for (const cand of [
    { x: 95, z: 525 },
    { x: 185, z: 515 },
    { x: 265, z: 485 },
    { x: -115, z: 505 },
  ]) {
    if (isOpenWater(cand.x, cand.z)) return cand;
  }

  // Radial spiral around preferredOffset up to 1400m
  for (let r = 45; r <= 1400; r += 45) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = preferredOffset.x + Math.cos(a) * r;
      const tz = preferredOffset.z + Math.sin(a) * r;
      if (isOpenWater(tx, tz)) {
        return { x: tx, z: tz };
      }
    }
  }

  const bos = latLngToWorld({ lat: 41.032, lng: 29.012 }, center);
  if (Math.hypot(bos.x, bos.z) < 3400 && isWaterAt(bos.x, bos.z)) return bos;
  return null;
}

export function getActiveWaterPolygons(): WorldPoint[][] {
  return activeWaterPolygons;
}
