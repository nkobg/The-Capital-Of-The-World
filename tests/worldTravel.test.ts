import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ISTANBUL_DISTRICTS } from '../src/config/gameConfig';
import { districtSpawn, travelBounds } from '../src/engine/worldTravel';
import { worldToLatLng } from '../src/engine/istanbulRealGeo';
const { origin, bounds } = JSON.parse(readFileSync('public/assets/map/tiles_manifest.json','utf8'));
test('districts arrive at their own pins, except the street entrance to Karaköy', () => {
  for (const d of ISTANBUL_DISTRICTS) {
    const {x,z} = districtSpawn(d, origin, true);
    const gps = worldToLatLng(x,z,origin);
    const goal = d.id === 'karakoy-galata' ? {lat:41.0231,lng:28.9749} : d;
    assert.ok(Math.hypot(gps.lat-goal.lat, gps.lng-goal.lng) < 1e-6, d.name);
  }
});
test('travel bounds preserve the eastern shore and stop at all four scan edges', () => {
  const {minX,maxX,minZ,maxZ} = travelBounds(bounds,origin);
  assert.ok(maxX > 7600 && minX > -4700);
  const nw = worldToLatLng(minX,minZ,origin), se = worldToLatLng(maxX,maxZ,origin);
  for (const margin of [nw.lng-bounds.minLng,bounds.maxLat-nw.lat,bounds.maxLng-se.lng,se.lat-bounds.minLat]) assert.ok(margin > 0 && margin < 0.00003);
});
