import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  getActiveCenter, getBlueprintMaskTexture, groundHeightAt, isWaterAt, latLngToWorld,
  loadTerraPrinterDem, setActiveGeoContext,
} from './istanbulRealGeo';
import { loadIstanbulMapData } from './istanbulMap';
import { Map3mfTileStreamer } from './map3mfLoader';

const base = new URL('../../public', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/map/tiles_manifest.json', `${base}/`), 'utf8'));

test('actual coastline mask agrees in GPU, ground and walking; live district data stays in source frame', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.window = globalThis as unknown as Window & typeof globalThis;
  // No external calls: use the committed terrain and an explicit live-OSM fixture.
  globalThis.fetch = async (url) => {
    const path = String(url);
    if (path.startsWith('/assets/map/')) {
      const file = readFileSync(new URL(`.${path}`, `${base}/`));
      return new Response(file, { status: 200 });
    }
    return new Response(JSON.stringify({ elements: [
      ...Array.from({ length: 4 }, (_, i) => ({
        type: 'node', id: i + 1, lat: 41.025 + (i > 1 ? .0001 : 0), lon: 28.975 + (i % 2 ? .0001 : 0),
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        type: 'way', id: 100 + i, nodes: [1, 2, 4, 3, 1], tags: { building: 'yes', height: '12' },
      })),
    ] }), { status: 200 });
  };
  try {
    const dem = await loadTerraPrinterDem();
    assert.ok(dem?.waterMask);
    setActiveGeoContext(manifest.origin);
    // Actual overlap sea+dry cells used to be walkable land despite being
    // submerged by sanitation and blue in the GPU mask.
    const index = dem.waterMask.indexOf(9);
    assert.ok(index >= 0);
    const gps = {
      lat: dem.minLat + Math.floor(index / dem.width) / (dem.height - 1) * (dem.maxLat - dem.minLat),
      lng: dem.minLng + (index % dem.width) / (dem.width - 1) * (dem.maxLng - dem.minLng),
    };
    const p = latLngToWorld(gps, manifest.origin);
    assert.equal(isWaterAt(p.x, p.z), true);
    assert.equal(groundHeightAt(p.x, p.z), -1.45);
    const textureData = getBlueprintMaskTexture()!.image.data;
    assert.ok(textureData);
    assert.equal(textureData[index * 4 + 2], 255);
    // Well inside known geography, not a hand-painted fallback coastline.
    for (const [lat, lng, expected] of [
      [41.0256, 28.9741, false], // Galata
      [41.0365, 28.9855, false], // Taksim
      [41.0086, 28.9802, false], // Sultanahmet
      [41.027, 29.005, true],   // Bosphorus
    ] as const) {
      const q = latLngToWorld({ lat, lng }, manifest.origin);
      assert.equal(isWaterAt(q.x, q.z), expected, `${lat},${lng}`);
    }
    const district = { lat: 41.0365, lng: 28.9855 };
    const map = await loadIstanbulMapData(district, true);
    assert.equal(map.source, 'osm-overpass');
    assert.deepEqual(map.center, manifest.origin);
    assert.deepEqual(getActiveCenter(), manifest.origin);
    const expected = latLngToWorld({ lat: 41.025, lng: 28.975 }, manifest.origin);
    assert.deepEqual(map.buildings[0].polygon[0], expected);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});

test('source collider fragments remain solid from both sides of a chunk seam', () => {
  // Exercise the public collision interface without constructing a browser atlas.
  const streamer = Object.create(Map3mfTileStreamer.prototype) as any;
  streamer.colliderBuckets = new Map();
  streamer.chunks = new Map();
  streamer.solidEntries = [];
  streamer.manifest = manifest;
  streamer.bucketsInitialized = false;
  const building = { minX: 195, maxX: 215, minZ: 8, maxZ: 18, maxY: 20 };
  const narrow = { minX: 180, maxX: 181, minZ: 8, maxZ: 18, maxY: 20 };
  streamer.indexColliders([building, narrow]);
  for (const [key, colliders] of streamer.colliderBuckets) streamer.chunks.set(key, { colliders });
  for (const x of [196, 214]) {
    const pos = new THREE.Vector3(x, 0, 12);
    streamer.resolveSolidWallCollisions(pos, 0, .5);
    assert.ok(pos.x <= 194.5 || pos.x >= 215.5 || pos.z <= 7.5 || pos.z >= 18.5);
  }
  const pos = new THREE.Vector3(180.5, 0, 12);
  streamer.resolveSolidWallCollisions(pos, 0, .5);
  assert.ok(pos.x <= 179.5 || pos.x >= 181.5);
});

test('streamer exact surface samples its rendered geometry rather than a fresh DEM value', () => {
  const streamer = Object.create(Map3mfTileStreamer.prototype) as any;
  const geometry = new THREE.PlaneGeometry(200, 200, 42, 42);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.getAttribute('position');
  // Deliberately unlike the DEM: test both negative chunk coordinates and the
  // road-offset/deformed vertices actually owned by the rendered mesh.
  for (let i = 0; i < pos.count; i++) pos.setY(i, 3 + (i % 3) * 2);
  streamer.chunks = new Map([['-1,0', { geometries: [geometry] }]]);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.position.set(-100, 0, 100);
  mesh.updateMatrixWorld(true);
  for (const [x, z] of [[-195, 10], [-178, 30], [-45, 126]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0));
    const expected = ray.intersectObject(mesh)[0].point.y;
    assert.ok(Math.abs(streamer.sampleExactSurfaceY(x, z, 99) - expected) < 1e-5);
  }
  assert.equal(streamer.sampleExactSurfaceY(500, 500, 99), null);
  geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});
