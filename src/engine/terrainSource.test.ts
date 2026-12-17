import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TERRAIN_BUILDING_BOUNDS } from './terrainBuildingBounds';
import { extractTerrainBuildings, TerrainBuildingStreamer, terrainTileDistance } from './terrainBuildings';

const asset = (path: string) => readFileSync(new URL(`../../public/assets/map/${path}`, import.meta.url));
const manifest = JSON.parse(asset('tiles_manifest.json').toString());
function glb(file: Buffer) {
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  assert.equal(file.readUInt32LE(4), 2);
  assert.equal(file.readUInt32LE(8), file.length);
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
}

test('all 28 real GLBs match manifest bytes/triangles and exact building bounds', () => {
  assert.equal(manifest.tiles.length, 28);
  let total = 0;
  for (const tile of manifest.tiles) {
    const bytes = asset(`tiles/tile_${tile.id}.glb`);
    const json = glb(bytes);
    assert.equal(bytes.length, tile.bytes);
    const primitives = json.meshes.flatMap((m: any) => m.primitives);
    const tris = primitives.reduce((n: number, p: any) => n + json.accessors[p.indices].count / 3, 0);
    assert.equal(tris, tile.tris, tile.id);
    total += tris;
    const b = primitives.filter((p: any) => json.materials[p.material].name === 'buildings')
      .map((p: any) => json.accessors[p.attributes.POSITION]);
    if (b.length) {
      assert.deepEqual(TERRAIN_BUILDING_BOUNDS[tile.id], {
        minX: Math.min(...b.map((p: any) => p.min[0])),
        maxX: Math.max(...b.map((p: any) => p.max[0])),
        minZ: Math.min(...b.map((p: any) => p.min[2])),
        maxZ: Math.max(...b.map((p: any) => p.max[2])),
      }, tile.id);
    } else assert.equal(TERRAIN_BUILDING_BOUNDS[tile.id], undefined);
  }
  assert.ok(total > 1_000_000);
});

test('DEM/mask dimensions and geography agree with the original 3MF selection', () => {
  const meta = JSON.parse(asset('istanbul_dem.json').toString());
  assert.equal(asset('istanbul_dem.bin').length, meta.width * meta.height * 4);
  assert.equal(asset('istanbul_water.bin').length, meta.width * meta.height);
  for (const key of ['minLat', 'maxLat', 'minLng', 'maxLng']) assert.equal(meta[key], manifest.bounds[key]);
  const zip = readFileSync(new URL('../../3d assets/Map/terrain-terraprinter.com.3mf', import.meta.url));
  let cursor = zip.length - 22;
  while (zip.readUInt32LE(cursor) !== 0x06054b50) cursor--;
  let cd = zip.readUInt32LE(cursor + 16), xml: Buffer | undefined;
  for (let n = 0; n < zip.readUInt16LE(cursor + 10); n++) {
    const nameLength = zip.readUInt16LE(cd + 28);
    const name = zip.subarray(cd + 46, cd + 46 + nameLength).toString();
    if (name === '3D/3dmodel.model') {
      const local = zip.readUInt32LE(cd + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      xml = inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(cd + 20)));
      break;
    }
    cd += 46 + nameLength + zip.readUInt16LE(cd + 30) + zip.readUInt16LE(cd + 32);
  }
  assert.ok(xml);
  const metadata = xml.subarray(0, 6000).toString();
  assert.match(metadata, /OpenStreetMap contributors/);
  assert.match(metadata, /Copernicus DEM GLO-30/);
  assert.match(metadata, /ve=1.5/); // Source is vertically exaggerated, not survey-grade elevation.
  const polygon = decodeURIComponent(metadata.match(/sel=poly%3A([^<]+)/)![1])
    .split(';').map((p) => p.split(',').map(Number));
  assert.equal(Math.min(...polygon.map((p) => p[0])), meta.minLng);
  assert.equal(Math.max(...polygon.map((p) => p[0])), meta.maxLng);
  assert.equal(Math.min(...polygon.map((p) => p[1])), meta.minLat);
  assert.equal(Math.max(...polygon.map((p) => p[1])), meta.maxLat);
});

test('source building extraction preserves actual indexed triangles, transforms and roofs', async () => {
  const bytes = asset('tiles/tile_2_2.glb');
  const json = glb(bytes);
  const parsed = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
  );
  const material = new THREE.MeshStandardMaterial();
  const result = extractTerrainBuildings(parsed.scene, material);
  const source = json.meshes[0].primitives.find((p: any) => json.materials[p.material].name === 'buildings');
  assert.ok(result.children.length > 1);
  const mesh = result.children[0] as THREE.Mesh;
  assert.equal(mesh.geometry.getAttribute('position').count, json.accessors[source.attributes.POSITION].count);
  assert.equal(result.children.reduce((n, m) => n + (m as THREE.Mesh).geometry.index!.count, 0),
    json.accessors[source.indices].count);
  assert.ok(mesh.userData.terrainChunkKey);
  assert.equal(mesh.material, material);
  assert.equal(mesh.name, 'Source3mfBuildings');
  assert.ok(mesh.geometry.getAttribute('normal'));
  result.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
  material.dispose();
});

test('tile selection uses its extent, not centre distance', () => {
  assert.equal(terrainTileDistance(0, 0, { minX: -10, maxX: 2100, minZ: -20, maxZ: 2100 }), 0);
  assert.equal(terrainTileDistance(-13, -24, { minX: -10, maxX: 2100, minZ: -20, maxZ: 2100 }), 5);
});

test('source streaming coalesces focus updates, unloads, and handles disposal during load', async () => {
  let calls = 0, finish: (group: THREE.Group) => void = () => {};
  const streamer = new TerrainBuildingStreamer([{ id: '2_2', url: '/test.glb' }], async () => {
    calls++;
    return new Promise<THREE.Group>((resolve) => { finish = resolve; });
  });
  streamer.updateFocus(0, 0);
  streamer.updateFocus(0, 0);
  await Promise.resolve();
  assert.equal(calls, 1);
  const geometry = new THREE.BoxGeometry();
  let disposed = false;
  geometry.addEventListener('dispose', () => { disposed = true; });
  const group = new THREE.Group().add(new THREE.Mesh(geometry));
  streamer.dispose();
  finish(group);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(streamer.root.children.length, 0);
  assert.equal(disposed, true);
});

test('failed source tiles back off instead of retrying every animation frame', async () => {
  let calls = 0;
  const streamer = new TerrainBuildingStreamer([{ id: '2_2', url: '/test.glb' }], async () => {
    calls++;
    throw new Error('offline fixture');
  });
  await streamer.preloadAround(0, 0);
  for (let i = 0; i < 10; i++) streamer.updateFocus(0, 0);
  await Promise.resolve();
  assert.equal(calls, 1);
  streamer.dispose();
});

test('successful streaming is bounded, visibility follows terrain, and unload frees geometry', async () => {
  let active = 0, peak = 0, disposed = 0;
  const resolvers: Array<() => void> = [];
  const ids = ['2_2', '1_2', '2_3', '1_3'];
  const streamer = new TerrainBuildingStreamer(ids.map((id) => ({ id, url: '/fixture.glb' })), async () => {
    active++;
    peak = Math.max(active, peak);
    await new Promise<void>((resolve) => resolvers.push(resolve));
    active--;
    const geometry = new THREE.BoxGeometry();
    geometry.addEventListener('dispose', () => disposed++);
    const group = new THREE.Group();
    for (const key of ['0,0', '1,0']) {
      const mesh = new THREE.Mesh(geometry);
      mesh.userData.terrainChunkKey = key;
      group.add(mesh);
    }
    return group;
  });
  streamer.setVisibleChunks(new Set(['0,0']));
  const preload = streamer.preloadAround(0, 0);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(peak, 2);
  while (resolvers.length) {
    resolvers.splice(0).forEach((resolve) => resolve());
    await new Promise((r) => setTimeout(r, 0));
  }
  await preload;
  assert.equal(streamer.root.children.length, 4);
  for (const tile of streamer.root.children) {
    assert.equal(tile.children[0].visible, true);
    assert.equal(tile.children[1].visible, false);
  }
  streamer.updateFocus(100_000, 100_000);
  assert.equal(streamer.root.children.length, 0);
  assert.equal(disposed, 8);
  streamer.dispose();
});

test('extraction bakes source transforms and never includes terrain primitives', () => {
  const scene = new THREE.Group();
  const original = new THREE.BoxGeometry(2, 4, 6);
  const sourceMaterial = new THREE.MeshStandardMaterial();
  sourceMaterial.name = 'buildings';
  const building = new THREE.Mesh(original, sourceMaterial);
  building.position.set(420, 12, -210);
  building.rotation.y = Math.PI / 2;
  scene.add(building);
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  scene.add(seabed);
  const material = new THREE.MeshStandardMaterial();
  const result = extractTerrainBuildings(scene, material);
  const bounds = new THREE.Box3().setFromObject(result);
  assert.ok(Math.abs(bounds.min.x - 417) < 1e-5);
  assert.ok(Math.abs(bounds.max.z + 209) < 1e-5);
  assert.equal(bounds.min.y, 10);
  assert.equal(bounds.max.y, 14);
  result.children.forEach((m) => (m as THREE.Mesh).geometry.dispose());
  material.dispose();
});
