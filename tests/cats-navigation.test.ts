import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { findSafeCatPlacement, isCatSegmentSafe } from '../src/engine/catNavigation';
import { AmbientIstanbulLife, type StrayCat } from '../src/engine/ambientLife';
import { exactGroundHeightAt } from '../src/engine/istanbulMap';

test('dry endpoints cannot bypass a narrow water channel, road or building', () => {
  const from = { x: 0, z: 0 };
  const to = { x: 10, z: 0 };
  for (const blocked of [
    (x: number) => x > 4.7 && x < 5.3,
    (x: number) => x >= 2 && x <= 4,
    (x: number) => x >= 6 && x <= 8,
  ]) {
    assert.equal(isCatSegmentSafe(from, to, x => !blocked(x)), false);
  }
  assert.equal(isCatSegmentSafe(from, to, () => true), true);
});

test('route checks include both endpoints, zero-length paths and invalid coordinates', () => {
  const point = { x: 2, z: 3 };
  assert.equal(isCatSegmentSafe(point, point, () => false), false);
  assert.equal(isCatSegmentSafe(point, point, () => true), true);
  assert.equal(isCatSegmentSafe(point, { x: 4, z: 3 }, x => x !== 4), false);
  assert.equal(isCatSegmentSafe(point, { x: NaN, z: 3 }, () => true), false);
});

test('placement finds nearby safe stone deterministically, or omits the cat', () => {
  const origin = { x: 0, z: 0 };
  const safe = (x: number, z: number) => x > 1 && z > 1;
  const found = findSafeCatPlacement(origin, safe)!;
  assert.ok(safe(found.x, found.z));
  assert.deepEqual(found, findSafeCatPlacement(origin, safe));
  assert.ok(Math.hypot(found.x, found.z) <= 12);
  assert.equal(findSafeCatPlacement(origin, () => false), null);
  assert.equal(findSafeCatPlacement({ x: Infinity, z: 0 }, () => true), null);
  assert.deepEqual(origin, { x: 0, z: 0 });
});

function cat(overrides: Partial<StrayCat> = {}): StrayCat {
  return {
    id: 'test-cat', kind: 'sleeping', coat: 'warm-tabby', coatLabel: 'Sleeping Quay Cat',
    group: new THREE.Group(), sleepVisual: new THREE.Group(), awakeVisual: new THREE.Group(),
    mixer: null, action: null, position: new THREE.Vector3(0, 0, 0),
    baseY: 0, baseYaw: 0, aiState: 'sleeping', waypoints: [],
    wpIndex: 1, wpDir: 1, walkSpeed: 0.85, stateTimer: 0, fleeTarget: null, phase: 0, hopTimer: 0,
    ...overrides,
  };
}

// Exercise the public cat controls/update without constructing unrelated taxis,
// boats, textures or network loaders. The navigation predicate is a flat test map.
function lifeWith(cats: StrayCat[], isSafe = (_x: number, _z: number) => true): AmbientIstanbulLife {
  return Object.assign(Object.create(AmbientIstanbulLife.prototype), {
    cats, isCatPointSafe: isSafe, taxis: [], ribBoats: [], boats: [], ferries: [],
    seagulls: [], pedestrians: [], tram: null,
  });
}

test('a sleeper never flees as a blanket while the awake rig is missing', () => {
  const sleeper = cat({ awakeVisual: null });
  const life = lifeWith([sleeper]);
  assert.equal(life.notifyDisturbance(0, 0, 10), false);
  assert.equal(sleeper.aiState, 'sleeping');
  assert.equal(sleeper.sleepVisual!.visible, true);
});

test('a trapped sleeper stays asleep without an unchecked flee fallback', () => {
  const sleeper = cat();
  const life = lifeWith([sleeper], (x, z) => Math.hypot(x, z) < 0.5);
  assert.equal(life.notifyDisturbance(0, 0, 10), false);
  assert.equal(sleeper.fleeTarget, null);
  assert.equal(sleeper.aiState, 'sleeping');
});

test('ready sleeper swaps visuals, flees on safe ground, rests and returns to sleep', () => {
  const sleeper = cat();
  sleeper.awakeVisual!.visible = false;
  const life = lifeWith([sleeper]);
  assert.equal(life.notifyDisturbance(0, 0, 10), true);
  assert.equal(sleeper.aiState, 'startled');
  assert.equal(sleeper.sleepVisual!.visible, false);
  assert.equal(sleeper.awakeVisual!.visible, true);
  life.update(0.3, 0.3);
  assert.equal(sleeper.aiState, 'fleeing');
  life.update(0.1, 0.4);
  assert.ok(sleeper.position.length() > 0);
  assert.equal(sleeper.baseY, exactGroundHeightAt(sleeper.position.x, sleeper.position.z));
  for (let i = 0; i < 90; i++) life.update(0.1, 0.5 + i * 0.1);
  assert.equal(sleeper.aiState, 'sleeping');
  assert.equal(sleeper.sleepVisual!.visible, true);
  assert.equal(sleeper.awakeVisual!.visible, false);
});

test('blocked walking does not advance gait or tunnel during a long frame', () => {
  const walker = cat({
    kind: 'walk', aiState: 'patrol',
    waypoints: [{ x: 0, z: 0 }, { x: 0, z: 5 }],
    mixer: new THREE.AnimationMixer(new THREE.Group()),
  });
  const life = lifeWith([walker], (_x, z) => z < 0.3 || z > 0.7);
  life.update(1, 1);
  assert.equal(walker.position.z, 0);
  assert.equal(walker.mixer!.time, 0);
  assert.equal(walker.aiState, 'pause');
});

test('a moving walker advances gait and pauses on the reached endpoint, not the middle waypoint', () => {
  const walker = cat({
    kind: 'walk', aiState: 'patrol',
    waypoints: [{ x: 0, z: 0 }, { x: 0, z: 5 }, { x: 0, z: 10 }],
    mixer: new THREE.AnimationMixer(new THREE.Group()),
  });
  const life = lifeWith([walker]);
  life.update(0.1, 0.1);
  assert.ok(walker.mixer!.time > 0);
  assert.equal(walker.position.y, exactGroundHeightAt(walker.position.x, walker.position.z));
  walker.position.z = 5;
  life.update(0.1, 0.2);
  assert.equal(walker.aiState, 'patrol');
  assert.equal(walker.wpIndex, 2);
  walker.position.z = 10;
  life.update(0.1, 0.3);
  assert.equal(walker.aiState, 'pause');
  assert.equal(walker.wpIndex, 1);
  assert.equal(walker.wpDir, -1);
});

test('petting static scans does not make the bench or blanket hop', () => {
  const bench = cat({ kind: 'gajuannie' });
  const sleeper = cat();
  const life = lifeWith([bench, sleeper]);
  life.triggerCatPet(bench);
  life.triggerCatPet(sleeper);
  assert.equal(bench.hopTimer, 0);
  assert.equal(sleeper.hopTimer, 0);
  const walker = cat({ kind: 'walk', aiState: 'patrol' });
  life.triggerCatPet(walker);
  assert.equal(walker.hopTimer, 0.55);
  assert.equal(walker.aiState, 'pause');
});
