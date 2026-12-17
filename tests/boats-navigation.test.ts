import test from 'node:test';
import assert from 'node:assert/strict';
import { RIB_HULL, findRibMooring, hasTurningRoom, isHullInWater, isWaterLegClear } from '../src/engine/boatNavigation';
import { FerryTransport, createIstanbulFerryTransport, type FerryDock } from '../src/engine/ferryTransport';

const channel = (x: number, z: number) => Math.abs(x) < 100 && z > 0 && z < 500;
const docks: [FerryDock, FerryDock] = [
  { id: 'a', name: 'Karaköy', shore: { x: 0, z: -1 }, berth: { x: 0, z: 40 }, yaw: 0 },
  { id: 'b', name: 'Eminönü', shore: { x: 0, z: 501 }, berth: { x: 0, z: 460 }, yaw: Math.PI },
];
const create = () => new FerryTransport(docks, docks.map(d => d.berth), channel);

test('hull checks bow, beam and interior, not only wet centre/corners', () => {
  assert.equal(isHullInWater({ x: 0, z: 3 }, 0, RIB_HULL, (_x, z) => z > 0), false);
  assert.equal(isHullInWater({ x: 0, z: 3 }, Math.PI / 2, RIB_HULL, (_x, z) => z > 0), true);
  assert.equal(isHullInWater({ x: 0, z: 0 }, 0, RIB_HULL, (x, z) => !(Math.abs(x) < 0.8 && z > 1 && z < 3)), false);
});

test('swept hull catches thin seawall between wet route endpoints', () => {
  const water = (_x: number, z: number) => !(z > 49 && z < 51);
  assert.equal(isWaterLegClear({ x: 0, z: 10 }, { x: 0, z: 90 }, RIB_HULL, water), false);
  assert.equal(hasTurningRoom({ x: 0, z: 1 }, channel), false);
});

test('RIB moors within boarding reach with its full hull wet and port-side exit dry', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const water = (x: number, z: number) => x * Math.sin(yaw) + z * Math.cos(yaw) > 0;
    const shore = { x: -Math.sin(yaw) * 4, z: -Math.cos(yaw) * 4 };
    const mooring = findRibMooring(shore, yaw, water)!;
    assert.ok(mooring);
    assert.equal(isHullInWater(mooring, mooring.yaw, RIB_HULL, water), true);
    assert.ok(Math.hypot(mooring.x, mooring.z) <= 6.8);
    const exit = { x: mooring.x - Math.cos(mooring.yaw) * 3.1, z: mooring.z + Math.sin(mooring.yaw) * 3.1 };
    assert.equal(water(exit.x, exit.z), false);
  }
  assert.equal(findRibMooring({ x: 0, z: 0 }, 0, () => false), null);
});

test('ferry requires dry, finite docks and verifies every route segment', () => {
  assert.throws(() => new FerryTransport(docks, [docks[0].berth, { x: NaN, z: 100 }, docks[1].berth], channel));
  assert.throws(() => new FerryTransport(docks, [{ x: 0, z: 100 }, docks[1].berth], channel));
  assert.throws(() => new FerryTransport(docks, docks.map(d => d.berth), (_x, z) => z > 0 && z < 500 && !(z > 249 && z < 251)));
  assert.equal(createIstanbulFerryTransport({ x: 0, z: 0 }, { x: 0, z: 500 }, () => true), null);
});

test('scheduled passenger trip: board dry quay, refuse sea exit, dock exactly and return', () => {
  const transport = create();
  assert.equal(transport.boardingAt(20, -1), null);
  assert.equal(transport.boardingAt(0, 1), null); // no boarding from the water
  assert.equal(transport.tryBoard(NaN, -1), false);
  assert.equal(transport.tryBoard(0, -1), true);
  assert.equal(transport.tryBoard(0, -1), false);
  assert.equal(transport.getPassengerPose()!.y, 2.5);
  transport.update(17.9);
  assert.equal(transport.state, 'docked');
  let maxYawStep = 0, previousYaw = transport.pose.yaw, maxSpeed = 0;
  for (let i = 0; i < 4000 && transport.dockIndex !== 1; i++) {
    transport.update(0.05);
    maxYawStep = Math.max(maxYawStep, Math.abs(transport.pose.yaw - previousYaw));
    previousYaw = transport.pose.yaw;
    maxSpeed = Math.max(maxSpeed, transport.speed);
    assert.ok(transport.speed <= 6);
    if (transport.state !== 'docked') assert.equal(transport.disembark(), null);
  }
  assert.equal(transport.dockIndex, 1);
  assert.equal(transport.state, 'docked');
  assert.equal(transport.pose.z, 460);
  assert.equal(transport.speed, 0);
  assert.ok(maxSpeed > 5.9);
  assert.ok(maxYawStep <= 0.011);
  assert.deepEqual(transport.disembark(), docks[1].shore);
  assert.equal(transport.isAboard, false);
  assert.equal(transport.destination, 'Karaköy');
  assert.equal(transport.tryBoard(0, 501), true);
  for (let i = 0; i < 4000 && Number(transport.dockIndex) !== 0; i++) {
    transport.update(0.05);
    assert.ok(Math.abs(transport.pose.yaw - previousYaw) <= 0.011);
    previousYaw = transport.pose.yaw;
  }
  assert.equal(transport.dockIndex, 0);
  assert.deepEqual(transport.disembark(), docks[0].shore);
});

test('fast travel can cancel a ride mid-channel without changing the vessel route', () => {
  const t = create();
  t.tryBoard(0, -1);
  t.update(40);
  assert.equal(t.state, 'sailing');
  t.cancelRide();
  assert.equal(t.isAboard, false);
  assert.equal(t.getPassengerPose(), null);
  assert.equal(t.disembark(), null);
  const before = t.pose.z;
  t.update(2);
  assert.ok(t.pose.z > before);
});

test('an unavailable visual cannot board passengers or silently sail away before loading', () => {
  const t = create();
  t.available = false;
  t.update(40);
  assert.equal(t.departureIn, 18);
  assert.equal(t.tryBoard(0, -1), false);
  t.available = true;
  assert.equal(t.tryBoard(0, -1), true);
});

test('frame cadence and stutters do not overshoot berths or create invalid poses', () => {
  const a = create(), b = create();
  for (let i = 0; i < 6000; i++) a.update(1 / 60);
  for (let i = 0; i < 100; i++) b.update(1);
  assert.equal(a.state, b.state);
  assert.ok(Math.hypot(a.pose.x - b.pose.x, a.pose.z - b.pose.z) < 0.5);
  const before = { ...a.pose };
  for (const dt of [-1, 0, NaN, Infinity]) a.update(dt);
  assert.deepEqual(a.pose, before);
});

test('runtime water-mask change stops sailing rather than running the hull aground', () => {
  let blocked = false;
  const t = new FerryTransport(docks, docks.map(d => d.berth), (x, z) => channel(x, z) && (!blocked || z < 180));
  t.update(35);
  blocked = true;
  for (let i = 0; i < 200; i++) t.update(0.1);
  assert.ok(t.pose.z + 24.3 < 180);
  assert.equal(t.speed, 0);
});
