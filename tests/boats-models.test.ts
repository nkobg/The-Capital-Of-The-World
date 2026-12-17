import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { instantiateBoatModel } from '../src/assets-pack/boatModel';
import { FERRY_HULL, RIB_HULL } from '../src/engine/boatNavigation';
import { createCabinRibBoatInstance } from '../src/assets-pack/boatGlbLoader';
import { createPasabahceFerryInstance } from '../src/assets-pack/ferryGlbLoader';

test('per-instance resources preserve shared materials, glass and source ownership', () => {
  const source = new THREE.Group();
  const geometry = new THREE.BoxGeometry(2, 3, 8);
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.42, color: '#126677' });
  const red = new THREE.MeshStandardMaterial({ emissive: '#ff0000', emissiveIntensity: 1 });
  const a = new THREE.Mesh(geometry, [glass, red]), b = new THREE.Mesh(geometry, glass);
  source.add(a, b);
  const first = instantiateBoatModel(source, { name: 'test', bow: '-Z', scale: 1, draft: 0.55 });
  const second = instantiateBoatModel(source, { name: 'test2', bow: '-Z', scale: 1, draft: 0.55 });
  const meshes: THREE.Mesh[] = [];
  first.group.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  assert.equal(meshes[0].geometry, meshes[1].geometry);
  assert.notEqual(meshes[0].geometry, geometry);
  assert.equal((meshes[0].material as THREE.Material[])[0], meshes[1].material);
  assert.equal((meshes[1].material as THREE.Material).opacity, 0.42);
  assert.equal((meshes[1].material as THREE.Material).depthWrite, false);
  assert.equal(meshes[1].castShadow, false);
  assert.equal(meshes[0].castShadow, true);
  assert.equal(((meshes[0].material as THREE.Material[])[1] as THREE.MeshStandardMaterial).emissiveIntensity, 1);
  let sourceDisposals = 0, firstDisposals = 0;
  geometry.addEventListener('dispose', () => sourceDisposals++);
  meshes[0].geometry.addEventListener('dispose', () => firstDisposals++);
  first.dispose(); first.dispose();
  assert.equal(firstDisposals, 1);
  assert.equal(sourceDisposals, 0);
  assert.ok(new THREE.Box3().setFromObject(second.group).getSize(new THREE.Vector3()).z > 7.9);
  second.dispose();
});

// Decode actual mesh/material data from the supplied GLBs. Node has no image decoder;
// stub only image decoding, not GLTF parsing, transforms, geometry or material creation.
test('supplied GLBs: measured scale, draft, pivots, maps and authored fidelity', async () => {
  const oldSelf = globalThis.self;
  Object.assign(globalThis, { self: globalThis, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }) });
  try {
    for (const [path, bow, scale, hull] of [
      ['cabin_rib.glb', '-Z', 1, RIB_HULL],
      ['pasabahce_ferry.glb', '+Z', 1.35, FERRY_HULL],
    ] as const) {
      const bytes = await readFile(`public/assets/boats/${path}`);
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
      const model = instantiateBoatModel(gltf.scene, { name: path, bow, scale, draft: hull.draft });
      const bounds = new THREE.Box3().setFromObject(model.group);
      const size = bounds.getSize(new THREE.Vector3());
      // Ferry contains a small asymmetric flag overhang: use a conservative 48.6m hull.
      assert.ok(size.z <= hull.halfLength * 2 && size.z > hull.halfLength * 2 - 0.15, `${path} length ${size.z}`);
      assert.ok(Math.abs(size.x - hull.halfWidth * 2) < 0.02, `${path} beam ${size.x}`);
      assert.ok(Math.abs(bounds.min.y + hull.draft) < 1e-5);
      assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).z) < 1e-5);
      let glassCount = 0, maps = 0, navLights = 0;
      model.group.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
          if (m.transparent) { glassCount++; assert.equal(m.depthWrite, false); }
          if (m.map) { maps++; assert.equal(m.map.colorSpace, THREE.SRGBColorSpace); }
          if (/Navigation_/.test(m.name)) { navLights++; assert.equal(m.emissiveIntensity, 1); }
          if (m.normalMap) assert.equal(m.normalMap.colorSpace, THREE.NoColorSpace);
        }
      });
      assert.ok(glassCount > 0);
      assert.ok(maps > 0);
      if (path === 'cabin_rib.glb') {
        assert.ok(navLights >= 2);
        assert.equal(model.propellers.length, 2);
        for (const propeller of model.propellers) {
          const before = new THREE.Box3().setFromObject(propeller).getCenter(new THREE.Vector3());
          propeller.rotation.z += Math.PI / 2;
          const after = new THREE.Box3().setFromObject(propeller).getCenter(new THREE.Vector3());
          assert.ok(before.distanceTo(after) < 0.03, 'propeller spins on its shaft instead of orbiting the boat');
        }
      }
      console.log(`${path}: ${size.x.toFixed(3)}m beam x ${size.z.toFixed(3)}m length, keel ${bounds.min.y.toFixed(3)}m`);
      model.dispose();
    }
  } finally {
    Object.assign(globalThis, { self: oldSelf });
    delete (globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap;
  }
});

test('both loader caches retry a failed fetch and coalesce successful concurrent loads', async () => {
  const originalLoad = GLTFLoader.prototype.loadAsync;
  try {
    for (const create of [createCabinRibBoatInstance, createPasabahceFerryInstance]) {
      let requests = 0;
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 3, 8), new THREE.MeshStandardMaterial()));
      GLTFLoader.prototype.loadAsync = (async () => {
        requests++;
        if (requests === 1) throw new Error('temporary network failure');
        return { scene };
      }) as unknown as typeof originalLoad;
      await assert.rejects(create(), /temporary network failure/);
      const [a, b] = await Promise.all([create(), create()]);
      assert.equal(requests, 2);
      assert.notEqual(a.group, b.group);
      a.dispose(); b.dispose();
    }
  } finally { GLTFLoader.prototype.loadAsync = originalLoad; }
});
