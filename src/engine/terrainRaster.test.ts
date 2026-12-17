import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { isTerrainWaterMask, sampleCoastalElevation, sampleTerrainTriangle } from './terrainRaster';

test('all source mask combinations agree: sea overrides dry, decks override sea', () => {
  for (const m of [0, 8, 9]) assert.equal(isTerrainWaterMask(m), true, `mask ${m}`);
  for (const m of [1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15]) {
    assert.equal(isTerrainWaterMask(m), false, `mask ${m}`);
  }
});

test('dry quay interpolation never blends seabed into land; interiors stay bilinear', () => {
  const heights = new Float32Array([4, -2.4, 6, -2.4]);
  const mask = new Uint8Array([3, 8, 1, 9]);
  assert.equal(sampleCoastalElevation(heights, mask, 2, 2, .49, .5), 5);
  assert.ok(Math.abs(sampleCoastalElevation(heights, mask, 2, 2, .51, .5) + 2.4) < 1e-6);
  assert.equal(sampleCoastalElevation(new Float32Array([0, 4, 8, 16]), null, 2, 2, .25, .75), 7.75);
  assert.equal(sampleCoastalElevation(heights, mask, 2, 2, 0, 1), 6);
});

test('exact terrain height agrees with ray hits on both rendered triangle halves', () => {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.getAttribute('position');
  for (const [i, h] of [2, 8, 5, 20].entries()) p.setY(i, h);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  for (const [u, v] of [[.1, .2], [.8, .7], [.5, .5], [0, 0], [1, 1]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(u - .5, 100, v - .5), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit);
    assert.ok(Math.abs(hit.point.y - sampleTerrainTriangle(2, 8, 5, 20, u, v)) < 1e-6);
  }
  geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});
