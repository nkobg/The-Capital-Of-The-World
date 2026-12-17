/** Vessel dimensions are in metres, matching the supplied GLBs after loader transforms. */
export const RIB_HULL = { halfLength: 4.41, halfWidth: 1.79, draft: 0.55 };
export const FERRY_HULL = { halfLength: 24.3, halfWidth: 3.72, draft: 1.2825 };

export interface WaterPoint { x: number; z: number }
export type WaterQuery = (x: number, z: number) => boolean;

/** Check the interior as well as the corners: a centre-only test misses seawalls/islets. */
export function isHullInWater(
  point: WaterPoint, yaw: number, hull: { halfLength: number; halfWidth: number },
  water: WaterQuery,
): boolean {
  const nx = Math.ceil(hull.halfWidth * 2 / 2);
  const nz = Math.ceil(hull.halfLength * 2 / 2);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  for (let iz = 0; iz <= nz; iz++) {
    const forward = -hull.halfLength + iz / nz * hull.halfLength * 2;
    for (let ix = 0; ix <= nx; ix++) {
      const side = -hull.halfWidth + ix / nx * hull.halfWidth * 2;
      if (!water(point.x + sin * forward + cos * side, point.z + cos * forward - sin * side)) return false;
    }
  }
  return water(point.x, point.z);
}

/** Swept, oriented hull, including the closing leg of a loop. */
export function isWaterLegClear(
  from: WaterPoint, to: WaterPoint, hull: { halfLength: number; halfWidth: number },
  water: WaterQuery,
): boolean {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 2));
  const yaw = Math.atan2(to.x - from.x, to.z - from.z);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isHullInWater({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, yaw, hull, water)) return false;
  }
  return true;
}

/** A circumscribed hull disk permits safe, gradual turns at route nodes and berths. */
export function hasTurningRoom(point: WaterPoint, water: WaterQuery): boolean {
  const radius = Math.hypot(FERRY_HULL.halfLength, FERRY_HULL.halfWidth) + 1;
  for (let z = -radius; z <= radius; z += 3) {
    for (let x = -radius; x <= radius; x += 3) {
      if (x * x + z * z <= radius * radius && !water(point.x + x, point.z + z)) return false;
    }
  }
  for (let i = 0; i < 64; i++) {
    const angle = i / 64 * Math.PI * 2;
    if (!water(point.x + Math.sin(angle) * radius, point.z + Math.cos(angle) * radius)) return false;
  }
  return true;
}

export function shortestYaw(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Keep the centre inside the engine's 6.8m boarding reach, with the port exit ashore. */
export function findRibMooring(shore: WaterPoint, outwardYaw: number, water: WaterQuery) {
  const sin = Math.sin(outwardYaw), cos = Math.cos(outwardYaw);
  let dry = { ...shore };
  for (let d = 0.5; d <= 20; d += 0.5) {
    const point = { x: shore.x + sin * d, z: shore.z + cos * d };
    if (!water(point.x, point.z)) { dry = point; continue; }
    const yaw = outwardYaw - Math.PI / 2;
    for (const offset of [2.5, 3, 3.5, 4, 4.5, 5]) {
      const position = { x: dry.x + sin * offset, z: dry.z + cos * offset };
      if (isHullInWater(position, yaw, RIB_HULL, water)) return { ...position, yaw };
    }
    return null;
  }
  return null;
}
