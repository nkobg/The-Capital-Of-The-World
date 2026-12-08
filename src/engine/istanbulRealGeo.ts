import * as THREE from 'three';
import { GpsCoordinate, MAP_CONFIG } from '../config/gameConfig';

export interface WorldPoint {
  x: number;
  z: number;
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
  for (const pier of activePierPolygons) {
    if (pier.length >= 3 && pointInPolygon(x, z, pier)) return false;
  }
  if (pointOnBridgeZone(x, z)) return false;
  for (const poly of activeWaterPolygons) {
    if (poly.length >= 3 && pointInPolygon(x, z, poly)) return true;
  }
  return false;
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
 * Generates a 256x256 UnsignedByte DataTexture encoding signedShoreDistanceAt
 * across [-halfExtent, +halfExtent] meters for real-time coastal seafoam & shallow water shaders.
 * Red channel: 0.5 = shoreline, 0.0 = -80m deep sea, 1.0 = +80m inland.
 */
export function createShorelineSdfTexture(halfExtent = 950): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const maxRange = 80;

  for (let row = 0; row < size; row++) {
    const v = row / (size - 1);
    const wz = (0.5 - v) * (halfExtent * 2); // PlaneGeometry rotated -PI/2 maps UV v=1 to -Z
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
 * Topographic Istanbul ground height in meters (Water surface = 0.15m, Quays = 1.6m).
 * Supports real coastlines, gradual sandy shelves, and elevated historic ridges (Galata, İstiklal, Sultanahmet).
 */
export function groundHeightAt(x: number, z: number): number {
  const bridge = pointOnBridgeZone(x, z);
  if (bridge) return bridge.deckY;

  for (const pier of activePierPolygons) {
    if (pier.length >= 3 && pointInPolygon(x, z, pier)) return 1.65;
  }

  // Smooth bathymetry underwater so shallow sandy edges visibly drop below breaking waves
  const mainWater = activeWaterPolygons[0];
  for (const poly of activeWaterPolygons) {
    if (poly.length >= 3 && pointInPolygon(x, z, poly)) {
      const seaDist = mainWater ? distToPolygonBoundary(x, z, mainWater) : 20;
      const shelf = THREE.MathUtils.smoothstep(seaDist, 0, 18);
      const sandRipple = Math.sin(x * 0.19 + z * 0.14) * 0.14 * (1 - shelf);
      return THREE.MathUtils.lerp(-0.22, -3.2, shelf) + sandRipple;
    }
  }

  // Inverse-Distance Weighting over real Istanbul SRTM anchors
  const gps = worldToLatLng(x, z, activeCenter);
  let weightSum = 0;
  let valSum = 0;
  for (const a of ELEVATION_ANCHORS) {
    const dLat = (gps.lat - a.lat) * 111.132; // km
    const dLng = (gps.lng - a.lng) * 84.0;
    const d2 = dLat * dLat + dLng * dLng + 0.0028;
    const w = 1 / (d2 * d2);
    weightSum += w;
    valSum += a.elevM * w;
  }
  const baseElev = weightSum > 0 ? valSum / weightSum : 4;

  // Smooth shoreline ramp down to seawall quay (1.55m) with organic terrain micro-undulation inland
  const shoreDist = mainWater ? distToPolygonBoundary(x, z, mainWater) : 200;
  const quayBlend = THREE.MathUtils.smoothstep(shoreDist, 0.5, 4.2);
  const shoreFlatten = THREE.MathUtils.smoothstep(shoreDist, 3.5, 48);
  const ridgeHarmonic =
    (Math.sin(x * 0.021) * Math.cos(z * 0.019) * 0.34 +
      Math.sin(x * 0.065 + z * 0.052) * 0.11) *
    shoreFlatten;

  const inlandY = THREE.MathUtils.lerp(1.58, Math.max(1.58, baseElev), shoreFlatten) + ridgeHarmonic;
  return THREE.MathUtils.lerp(0.10, inlandY, quayBlend);
}

/**
 * Finds the nearest safe dry-land point & shoreline azimuth for pushing actors back onto quays.
 */
export function pushOutOfWater(x: number, z: number): WorldPoint {
  if (!isWaterAt(x, z)) return { x, z };
  const radiusSteps = [6, 14, 24, 38, 56, 80];
  for (const rad of radiusSteps) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = x + Math.cos(a) * rad;
      const tz = z + Math.sin(a) * rad;
      if (!isWaterAt(tx, tz)) return { x: tx, z: tz };
    }
  }
  return { x: 0, z: 0 };
}

/**
 * Returns sampled shoreline positions (land side) near current active center,
 * useful for placing waterfront fishermen, moored boats, and promenade benches on real quays.
 */
export function sampleLocalShorelinePoints(
  center: GpsCoordinate,
  maxRadiusM = 280,
): Array<{ x: number; z: number; yawTowardWater: number }> {
  const results: Array<{ x: number; z: number; yawTowardWater: number }> = [];
  const shorePts = ISTANBUL_WATER_WGS84.map((c) => latLngToWorld(c, center));

  for (let i = 0; i < shorePts.length - 1; i++) {
    const a = shorePts[i];
    const b = shorePts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 2 || segLen > 2400) continue;

    const steps = Math.max(1, Math.floor(segLen / 35));
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const pz = THREE.MathUtils.lerp(a.z, b.z, t);
      if (Math.hypot(px, pz) > maxRadiusM) continue;

      // Test both perpendicular normals to find which points to water vs dry land
      const dx = (b.x - a.x) / segLen;
      const dz = (b.z - a.z) / segLen;
      const nx = -dz;
      const nz = dx;
      const sideAWater = isWaterAt(px + nx * 6, pz + nz * 6);
      const sideBWater = isWaterAt(px - nx * 6, pz - nz * 6);
      if (sideAWater === sideBWater) continue;

      const toWaterX = sideAWater ? nx : -nx;
      const toWaterZ = sideAWater ? nz : -nz;
      const landX = px - toWaterX * 2.5;
      const landZ = pz - toWaterZ * 2.5;
      if (!isWaterAt(landX, landZ)) {
        results.push({
          x: landX,
          z: landZ,
          yawTowardWater: Math.atan2(toWaterX, toWaterZ),
        });
      }
    }
  }
  return results;
}

export function findWaterShippingPoint(
  center: GpsCoordinate,
  preferredOffset: WorldPoint = { x: 0, z: 160 },
): WorldPoint | null {
  if (isWaterAt(preferredOffset.x, preferredOffset.z)) return preferredOffset;
  for (let r = 80; r <= 420; r += 60) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      if (isWaterAt(tx, tz) && !isWaterAt(tx + 18, tz) && !isWaterAt(tx - 18, tz)) {
        continue;
      }
      if (
        isWaterAt(tx, tz) &&
        isWaterAt(tx + 35, tz) &&
        isWaterAt(tx - 35, tz)
      ) {
        return { x: tx, z: tz };
      }
    }
  }
  // Fall back to open Bosphorus straight east/south if visible in current coords
  const bos = latLngToWorld({ lat: 41.032, lng: 29.012 }, center);
  if (Math.hypot(bos.x, bos.z) < 900) return bos;
  return null;
}

export function getActiveWaterPolygons(): WorldPoint[][] {
  return activeWaterPolygons;
}
