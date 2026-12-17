import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  createNormalizedGlbCat,
  type CatGlbKind,
} from '../src/assets-pack/catGlbLoader';

// Parse the checked-in GLB buffers, skins, materials and animation tracks. Only
// image decoding is replaced for Node (the browser proof covers real images).
const originalLoad = GLTFLoader.prototype.loadAsync;
const sources = new Map<string, GLTF>();
const requests: string[] = [];
let failSleeper = true;
before(() => {
  Object.assign(globalThis, { self: globalThis });
  GLTFLoader.prototype.loadAsync = async function (url: string) {
    requests.push(url);
    if (url.endsWith('sleeping_cat.glb') && failSleeper) {
      failSleeper = false;
      throw new Error('transient sleeper download failure');
    }
    this.register(() => ({
      name: 'node-cat-image-decoder',
      loadTexture: async () => new THREE.Texture(),
    }));
    const bytes = await readFile(new URL(`../public${url}`, import.meta.url));
    const gltf = await this.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    sources.set(url, gltf);
    return gltf;
  };
});
after(() => { GLTFLoader.prototype.loadAsync = originalLoad; });

function materials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    found.push(...(Array.isArray(obj.material) ? obj.material : [obj.material]));
  });
  return found;
}

test('a failed sleeper request neither blocks walkers nor poisons the cache', async () => {
  await assert.rejects(createNormalizedGlbCat('sleeping'), /transient/);
  const walk = await createNormalizedGlbCat('walk');
  assert.equal(requests.filter(url => url.endsWith('sleeping_cat.glb')).length, 1);
  const sleep = await createNormalizedGlbCat('sleeping');
  assert.equal(requests.filter(url => url.endsWith('sleeping_cat.glb')).length, 2);
  walk.dispose();
  sleep.dispose();
});

test('real GLB material semantics survive upgrades, including eye alpha and scan backsides', async () => {
  const walk = await createNormalizedGlbCat('walk');
  const eye = materials(walk.group).find(mat => /eye/i.test(mat.name))!;
  assert.equal(eye.transparent, true, 'the real eye material uses alphaMode BLEND');
  for (const kind of ['walk', 'sleeping', 'gajuannie'] as const) {
    const cat = await createNormalizedGlbCat(kind);
    const url = {
      walk: '/assets/cats/cat_walk.glb',
      sleeping: '/assets/cats/sleeping_cat.glb',
      gajuannie: '/assets/cats/cats_gajuannie.glb',
    }[kind];
    const original = materials(sources.get(url)!.scene);
    const cloned = materials(cat.group);
    cloned.forEach((mat, i) => {
      assert.notEqual(mat, original[i]);
      assert.equal(mat.map, original[i].map, `${kind}: preserve the authored UV atlas`);
      assert.equal(mat.side, original[i].side);
      assert.equal(mat.transparent, original[i].transparent);
      assert.equal(mat.opacity, original[i].opacity);
    });
    if (kind === 'gajuannie') {
      assert.equal(cloned[0].type, 'MeshBasicMaterial', 'scan already has baked lighting');
      assert.equal(cloned[0].side, THREE.DoubleSide);
    }
    cat.dispose();
  }
  walk.dispose();
});

test('real assets have metre-scale, centered, grounded vertex bounds', async () => {
  for (const [kind, length] of [
    ['walk', 0.62], ['sleeping', 0.58], ['gajuannie', 2.05],
  ] as Array<[CatGlbKind, number]>) {
    const cat = await createNormalizedGlbCat(kind);
    cat.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(cat.group, true);
    const size = bounds.getSize(new THREE.Vector3());
    assert.ok(Math.abs(Math.max(size.x, size.z) - length) < 1e-5, kind);
    assert.ok(Math.abs(bounds.min.y) < 1e-5, `${kind}: ground contact`);
    assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).x) < 1e-5, kind);
    assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).z) < 1e-5, kind);
    cat.dispose();
  }
});

test('walkers clone independent skeletons and actions; full real clip remains bound and in place', async () => {
  const a = await createNormalizedGlbCat('walk', 'silver-grey');
  const b = await createNormalizedGlbCat('walk', 'ginger-sarman');
  const headA = a.group.getObjectByName('cat_bip-Head')!;
  const headB = b.group.getObjectByName('cat_bip-Head')!;
  assert.notEqual(headA, headB);
  assert.notEqual(a.mixer, b.mixer);
  const initialB = headB.quaternion.clone();
  const initialA = headA.quaternion.clone();
  a.mixer!.update(0.2);
  assert.ok(initialA.angleTo(headA.quaternion) > 0.01);
  assert.ok(initialB.angleTo(headB.quaternion) < 1e-5);
  for (let i = 0; i <= 24; i++) {
    a.mixer!.setTime(a.action!.getClip().duration * i / 24);
    a.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(a.group, true);
    assert.ok(bounds.min.y > -0.015 && bounds.min.y < 0.02, `gait frame ${i}`);
    assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).z) < 0.04, `no root drift ${i}`);
    assert.ok(bounds.getSize(new THREE.Vector3()).z < 0.7, `no skin explosion ${i}`);
    const pelvis = a.group.getObjectByName('cat_bip-Pelvis')!;
    assert.ok(headA.getWorldPosition(new THREE.Vector3()).z > pelvis.getWorldPosition(new THREE.Vector3()).z);
  }
  a.dispose();
  b.mixer!.update(0.2);
  assert.ok(initialB.angleTo(headB.quaternion) > 0.01);
  b.dispose();
});

test('dispose is idempotent and does not dispose cached source maps or other cats', async () => {
  const a = await createNormalizedGlbCat('walk');
  const b = await createNormalizedGlbCat('walk');
  let disposedMaterial = 0;
  let disposedTexture = 0;
  const mat = materials(a.group)[0];
  mat.addEventListener('dispose', () => { disposedMaterial++; });
  mat.map!.addEventListener('dispose', () => { disposedTexture++; });
  a.dispose();
  a.dispose();
  assert.equal(disposedMaterial, 1);
  assert.equal(disposedTexture, 0);
  assert.notEqual(mat, materials(b.group)[0]);
  b.dispose();
});
