import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { createIstanbulFerryTransport } from '../src/engine/ferryTransport';
import { FERRY_HULL, RIB_HULL, findRibMooring, isHullInWater } from '../src/engine/boatNavigation';
import { exactGroundHeightAt, isWaterAt, latLngToWorld, loadTerraPrinterDem, signedShoreDistanceAt } from '../src/engine/istanbulRealGeo';
import { AmbientIstanbulLife, applyBoatHydrodynamics, type CabinRibBoat } from '../src/engine/ambientLife';
import { sampleOceanWaveHeight } from '../src/engine/rendererPipeline';

function boatAt(x: number, z: number, yaw: number): CabinRibBoat {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  return { id: 'test', group, position: group.position.clone(), yaw, speed: 10, steerAngle: 0, propellers: [],
    isAi: false, occupiedByPlayer: false, route: [], routeIndex: 0, phase: 0, pitch: 0, roll: 0 };
}

test('Karaköy–Eminönü: actual coastline and supplied 3MF mask support board, cross and dry arrival', async () => {
  const karakoy = latLngToWorld({ lat: 41.0224, lng: 28.9758 });
  const eminonu = latLngToWorld({ lat: 41.0182, lng: 28.9758 });
  const polygon = createIstanbulFerryTransport(karakoy, eminonu, isWaterAt);
  assert.ok(polygon, 'fallback coastline must support the ferry too');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string) => new Response(await readFile(`public${input}`))) as typeof fetch;
  try { assert.ok(await loadTerraPrinterDem()); } finally { globalThis.fetch = originalFetch; }
  const transport = createIstanbulFerryTransport(karakoy, eminonu, isWaterAt, exactGroundHeightAt);
  assert.ok(transport, 'supplied real terrain mask must have a usable ferry connection');
  for (const { shore } of transport.docks) assert.ok(exactGroundHeightAt(shore.x,shore.z) >= 0.7);
  const mooring = findRibMooring(transport.docks[0].shore, 0, isWaterAt)!;
  assert.ok(mooring);
  const rib = boatAt(mooring.x, mooring.z, mooring.yaw);
  const safePosition = rib.position.clone();
  rib.position.z -= 20;
  Reflect.apply(AmbientIstanbulLife.prototype.resolveBoatCollisions, null, [rib]);
  assert.equal(rib.position.x, safePosition.x);
  assert.equal(rib.position.z, safePosition.z);
  assert.ok(rib.speed < 0);
  rib.yaw = 0; // A long bow cannot rotate into the seawall even if its centre remains wet.
  Reflect.apply(AmbientIstanbulLife.prototype.resolveBoatCollisions, null, [rib]);
  assert.equal(rib.yaw, mooring.yaw);
  console.log('Actual 3MF RIB mooring:', JSON.stringify(mooring), 'sweep and turn rollback verified');
  console.log('Actual 3MF docks/route:', JSON.stringify({ docks: transport.docks, route: transport.route }));
  assert.equal(transport.tryBoard(transport.docks[0].shore.x, transport.docks[0].shore.z), true);
  let seconds = 0;
  while (transport.dockIndex === 0 && seconds < 600) {
    transport.update(0.1);
    seconds += 0.1;
    assert.equal(isHullInWater(transport.pose, transport.pose.yaw, FERRY_HULL, isWaterAt), true);
  }
  assert.equal(transport.dockIndex, 1);
  const destination = transport.disembark()!;
  assert.ok(destination);
  assert.equal(isWaterAt(destination.x, destination.z), false);
  console.log(`Actual 3MF first departure/arrival including initial dwell: ${seconds.toFixed(1)}s`);
  while (transport.dockIndex === 1 && seconds < 1200) { transport.update(0.1); seconds += 0.1; }
  assert.equal(transport.dockIndex, 0);
  console.log(`Actual 3MF full round trip including both 18s dwell windows: ${seconds.toFixed(1)}s`);

  // Buoyancy must follow troughs, not clamp every boat above +0.15m.
  const midpoint = transport.route[Math.floor(transport.route.length / 2)];
  const floating = boatAt(midpoint.x, midpoint.z, 0);
  floating.speed = 0;
  const hl = RIB_HULL.halfLength * 0.8, hw = RIB_HULL.halfWidth * 0.8;
  for (let elapsed = 0; elapsed < 20; elapsed += 0.5) {
    floating.position.y = 0;
    const points = [[midpoint.x, midpoint.z + hl], [midpoint.x, midpoint.z - hl],
      [midpoint.x + hw, midpoint.z], [midpoint.x - hw, midpoint.z]];
    const average = points.reduce((sum, [x, z]) =>
      sum + sampleOceanWaveHeight(x, z, elapsed, signedShoreDistanceAt(x, z)), 0) / 4;
    applyBoatHydrodynamics(floating, elapsed, 1);
    assert.ok(Math.abs(floating.position.y - average * (1 - Math.exp(-7.5))) < 1e-8);
    assert.ok(Number.isFinite(floating.pitch) && Number.isFinite(floating.roll));
  }
  const hulls = Reflect.apply(AmbientIstanbulLife.prototype.getWaterExclusionHulls,
    { ribBoats: [floating], boats: [], ferries: [] }, []);
  assert.equal(hulls[0].halfLength, RIB_HULL.halfLength);
  assert.equal(hulls[0].halfWidth, RIB_HULL.halfWidth);
});

test('sheltered harbour swell stays below the gangway at the waterline', () => {
  for (let i=0; i<1200; i++) {
    const sea = sampleOceanWaveHeight(98, 476, i/10, -1);
    assert.ok(sea > 0 && sea < 0.32);
  }
});
