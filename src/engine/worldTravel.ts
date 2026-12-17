import type { GpsCoordinate } from '../config/gameConfig';
import { MAP_CONFIG } from '../config/gameConfig';
import { latLngToWorld } from './istanbulRealGeo';

type Extent = { minLat: number; maxLat: number; minLng: number; maxLng: number };

// Only the default district needs the hand-placed street spawn. A degree-based
// proximity check also swallowed the entire İstiklal district to the north.
export function districtSpawn(target: GpsCoordinate, origin: GpsCoordinate, blueprint: boolean) {
  const offset = latLngToWorld(target, MAP_CONFIG.center);
  if (Math.hypot(offset.x, offset.z) < 1) {
    return latLngToWorld({ lat: 41.0231, lng: 28.9749 }, origin);
  }
  return blueprint ? latLngToWorld(target, origin) : { x: 0, z: 6 };
}

// The 3MF origin is Galata, not the centre of the rectangular scan.
export function travelBounds(bounds: Extent | undefined, origin: GpsCoordinate) {
  if (!bounds) return { minX: -5600, maxX: 5600, minZ: -5600, maxZ: 5600 };
  const nw = latLngToWorld({ lat: bounds.maxLat, lng: bounds.minLng }, origin);
  const se = latLngToWorld({ lat: bounds.minLat, lng: bounds.maxLng }, origin);
  return { minX: nw.x + 2, maxX: se.x - 2, minZ: nw.z + 2, maxZ: se.z - 2 };
}
