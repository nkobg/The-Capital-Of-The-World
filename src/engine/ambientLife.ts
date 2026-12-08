import * as THREE from 'three';
import {
  AssetPackOptions,
  createBosphorusFerryAsset,
  createIstanbulMaterialLibrary,
  createIstanbulTaxiAsset,
  createNostalgicTramAsset,
  createSimitCartAsset,
  DEFAULT_ASSET_PACK_OPTIONS,
} from '../assets-pack/istanbulAssetPack';
import {
  BuildingCollider,
  findWaterShippingPoint,
  groundHeightAt,
  isWaterAt,
  IstanbulMapData,
  latLngToWorld,
  pushOutOfWater,
  sampleLocalShorelinePoints,
} from './istanbulMap';

export interface YellowTaxi {
  id: string;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  steerAngle: number;
  isNpc: boolean;
  npcPathIndex: number;
  occupiedByPlayer: boolean;
}

export interface StrayCat {
  id: string;
  group: THREE.Group;
  tail: THREE.Object3D;
  head: THREE.Object3D;
  position: THREE.Vector3;
  baseY: number;
  phase: number;
  hopTimer: number;
}

export interface SimitCart {
  id: string;
  position: THREE.Vector3;
  group: THREE.Group;
}

interface FerryShip {
  group: THREE.Group;
  centerX: number;
  centerZ: number;
  speed: number;
  dir: number;
  phase: number;
}

interface DockedBoat {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

interface Seagull {
  group: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  centerX: number;
  centerZ: number;
  radius: number;
  altitude: number;
  speed: number;
  angle: number;
  flapOffset: number;
}

interface Pedestrian {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  t: number;
  dir: number;
  speed: number;
  phase: number;
}

interface NostalgicTram {
  group: THREE.Group;
  path: Array<{ x: number; z: number }>;
  segIndex: number;
  segProgress: number;
  dir: number;
  speed: number;
}

function buildSeawallFisherman(): THREE.Group {
  const g = new THREE.Group();
  const stoolMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.8 });
  const coatMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#dfb190', roughness: 0.65 });
  const rodMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.4, metalness: 0.5 });

  const stool = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), stoolMat);
  stool.position.y = 0.24;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.45, 0.45), pantsMat);
  legs.position.set(0, 0.36, 0.25);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.24), coatMat);
  torso.position.set(0, 0.78, 0.04);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), skinMat);
  head.position.set(0, 1.2, 0.06);

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 3.8, 6), rodMat);
  rod.rotation.x = Math.PI * 0.36;
  rod.position.set(0.18, 1.35, 1.75);

  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.13, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.6 }),
  );
  bucket.position.set(-0.42, 0.14, 0.15);

  g.add(stool, legs, torso, head, rod, bucket);
  return g;
}

function buildWoodenHarborBoat(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.5 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.35, 2.8), hullMat);
  hull.position.y = 0.35;
  hull.castShadow = true;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(7.35, 0.22, 2.9), trimMat);
  trim.position.y = 1.02;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 2.1), cabinMat);
  cabin.position.set(-0.6, 1.55, 0);
  g.add(hull, trim, cabin);
  return g;
}

function buildPedestrianMesh(coatHex: string, pantsHex: string): {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
} {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#deb08e', roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#271e1a', roughness: 0.8 });

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.1, 0.78, 0);
  const ll = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.54, 4, 8), pantsMat);
  ll.position.y = -0.35;
  ll.castShadow = true;
  leftLeg.add(ll);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.1, 0.78, 0);
  const rl = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.54, 4, 8), pantsMat);
  rl.position.y = -0.35;
  rl.castShadow = true;
  rightLeg.add(rl);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.22), coatMat);
  torso.position.y = 1.06;
  torso.castShadow = true;

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 1.28, 0);
  const la = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.4, 4, 8), coatMat);
  la.position.y = -0.22;
  leftArm.add(la);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.25, 1.28, 0);
  const ra = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.4, 4, 8), coatMat);
  ra.position.y = -0.22;
  rightArm.add(ra);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), skinMat);
  head.position.y = 1.49;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat,
  );
  hair.position.set(0, 1.51, -0.01);

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, hair);
  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

function buildStrayCat(furHex: string): {
  group: THREE.Group;
  tail: THREE.Object3D;
  head: THREE.Object3D;
} {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: furHex, roughness: 0.86 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#e5989b', roughness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#a3e635',
    emissive: '#3f6212',
    emissiveIntensity: 0.4,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 10), furMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.2, 0);
  body.castShadow = true;
  group.add(body);

  for (const [lx, lz] of [
    [-0.1, -0.06],
    [-0.1, 0.06],
    [0.11, -0.06],
    [0.11, 0.06],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), furMat);
    leg.position.set(lx, 0.09, lz);
    group.add(leg);
  }

  const head = new THREE.Group();
  head.position.set(0.19, 0.34, 0);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), furMat));

  const earGeo = new THREE.ConeGeometry(0.036, 0.075, 4);
  for (const ez of [-0.052, 0.052]) {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(0, 0.095, ez);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeMat);
    eye.position.set(0.085, 0.015, ez * 0.65);
    head.add(ear, eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), noseMat);
  nose.position.set(0.095, -0.015, 0);
  head.add(nose);
  group.add(head);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.18, 0.24, 0);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.24, 4, 8), furMat);
  tail.rotation.z = Math.PI * 0.32;
  tail.position.set(-0.08, 0.1, 0);
  tailPivot.add(tail);
  group.add(tailPivot);

  return { group, tail: tailPivot, head };
}

export class AmbientIstanbulLife {
  public readonly root = new THREE.Group();
  public readonly taxis: YellowTaxi[] = [];
  public readonly cats: StrayCat[] = [];
  public readonly simitCarts: SimitCart[] = [];

  private ferries: FerryShip[] = [];
  private boats: DockedBoat[] = [];
  private seagulls: Seagull[] = [];
  private pedestrians: Pedestrian[] = [];
  private tram: NostalgicTram | null = null;
  private npcWaypoints: Array<{ x: number; z: number }>;
  private colliders: BuildingCollider[];
  private disposeMats: () => void;

  constructor(
    mapData: IstanbulMapData,
    assetOptions: AssetPackOptions = DEFAULT_ASSET_PACK_OPTIONS,
  ) {
    this.npcWaypoints = mapData.taxiWaypoints;
    this.colliders = mapData.colliders;

    const mats = createIstanbulMaterialLibrary(4, assetOptions.wetnessIntensity);
    this.disposeMats = mats.dispose;

    const shorePoints = sampleLocalShorelinePoints(mapData.center, 270);
    const isNearKarakoy =
      Math.hypot(mapData.center.lat - 41.0256, mapData.center.lng - 28.9744) < 0.012;

    // 1. Drivable Hero Taxis from Istanbul Asset Pack
    const heroTaxiCandidates = isNearKarakoy
      ? [
          latLngToWorld({ lat: 41.0231, lng: 28.9752 }, mapData.center),
          latLngToWorld({ lat: 41.0252, lng: 28.9744 }, mapData.center),
        ]
      : [
          mapData.taxiWaypoints[0] ?? { x: 8, z: 10 },
          mapData.taxiWaypoints[Math.floor(mapData.taxiWaypoints.length / 2)] ?? { x: -16, z: -12 },
        ];

    heroTaxiCandidates.forEach((cand, idx) => {
      const safe = pushOutOfWater(cand.x, cand.z);
      const built = createIstanbulTaxiAsset(mats);
      const y = groundHeightAt(safe.x, safe.z);
      const yaw = idx === 0 ? 1.15 : 0.4;
      built.group.position.set(safe.x, y, safe.z);
      built.group.rotation.y = yaw;
      this.root.add(built.group);
      this.taxis.push({
        id: `hero-taxi-${idx + 1}`,
        group: built.group,
        wheels: built.wheels,
        frontWheelPivots: built.frontWheelPivots,
        position: new THREE.Vector3(safe.x, y, safe.z),
        yaw,
        speed: 0,
        steerAngle: 0,
        isNpc: false,
        npcPathIndex: 0,
        occupiedByPlayer: false,
      });
    });

    // 2. NPC Yellow Taxis cruising real OSM streets
    if (this.npcWaypoints.length >= 2) {
      for (let i = 0; i < 4; i++) {
        const idx = (i * 2) % this.npcWaypoints.length;
        const wp = pushOutOfWater(this.npcWaypoints[idx].x, this.npcWaypoints[idx].z);
        const nextWp = this.npcWaypoints[(idx + 1) % this.npcWaypoints.length];
        const yaw = Math.atan2(nextWp.x - wp.x, nextWp.z - wp.z);
        const built = createIstanbulTaxiAsset(mats);
        const y = groundHeightAt(wp.x, wp.z);
        built.group.position.set(wp.x, y, wp.z);
        built.group.rotation.y = yaw;
        this.root.add(built.group);
        this.taxis.push({
          id: `npc-taxi-${i}`,
          group: built.group,
          wheels: built.wheels,
          frontWheelPivots: built.frontWheelPivots,
          position: new THREE.Vector3(wp.x, y, wp.z),
          yaw,
          speed: 7.5 + (i % 2) * 1.6,
          steerAngle: 0,
          isNpc: true,
          npcPathIndex: (idx + 1) % this.npcWaypoints.length,
          occupiedByPlayer: false,
        });
      }
    }

    // 3. Red-and-White Striped Simit Carts from Asset Pack
    if (assetOptions.enableSidewalkProps) {
      mapData.simitCartCoords.forEach((sc, idx) => {
        const safe = pushOutOfWater(sc.x, sc.z);
        const cart = createSimitCartAsset(mats);
        const y = groundHeightAt(safe.x, safe.z);
        cart.position.set(safe.x, y, safe.z);
        cart.rotation.y = sc.yaw;
        this.root.add(cart);
        this.simitCarts.push({
          id: `simit-${idx}`,
          position: new THREE.Vector3(safe.x, y, safe.z),
          group: cart,
        });
      });
    }

    // 4. Nostalgic Red Istanbul Tramvay on Real Tram / Avenue Track
    if (mapData.tramPath.length >= 2) {
      const tramMesh = createNostalgicTramAsset(mats);
      const start = mapData.tramPath[0];
      tramMesh.position.set(start.x, groundHeightAt(start.x, start.z) + 0.14, start.z);
      this.root.add(tramMesh);
      this.tram = {
        group: tramMesh,
        path: mapData.tramPath,
        segIndex: 0,
        segProgress: 0,
        dir: 1,
        speed: 6.2,
      };
    }

    // 5. Seated Seawall Fishermen & Docked Boats along REAL Coastlines!
    if (shorePoints.length > 0) {
      shorePoints.slice(0, 4).forEach((sp, idx) => {
        const fm = buildSeawallFisherman();
        fm.position.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
        fm.rotation.y = sp.yawTowardWater;
        this.root.add(fm);

        // Dock wooden fishing boat right off seawall in actual water
        if (idx % 2 === 0) {
          const bx = sp.x + Math.sin(sp.yawTowardWater) * 7.5;
          const bz = sp.z + Math.cos(sp.yawTowardWater) * 7.5;
          if (isWaterAt(bx, bz)) {
            const boat = buildWoodenHarborBoat();
            boat.position.set(bx, 0.18, bz);
            boat.rotation.y = sp.yawTowardWater + Math.PI * 0.5;
            this.root.add(boat);
            this.boats.push({ group: boat, baseY: 0.18, phase: idx * 1.4 });
          }
        }
      });
    }

    // 6. Bosphorus Passenger Ferries (Vapur) cruising ONLY verified real open water
    const waterCenter = findWaterShippingPoint(mapData.center, { x: 40, z: 160 });
    if (waterCenter) {
      for (const [ox, oz, speed, dir, phase] of [
        [-40, 20, 5.8, 1, 0],
        [60, 80, 4.9, -1, 2.1],
      ] as Array<[number, number, number, number, number]>) {
        const fx = waterCenter.x + ox;
        const fz = waterCenter.z + oz;
        if (isWaterAt(fx, fz)) {
          const fg = createBosphorusFerryAsset(mats);
          fg.position.set(fx, 0.15, fz);
          if (dir < 0) fg.rotation.y = Math.PI;
          this.root.add(fg);
          this.ferries.push({ group: fg, centerX: fx, centerZ: fz, speed, dir, phase });
        }
      }
    }

    // 7. Walking Istanbul Pedestrians along Real OSM Streets
    const coatColors = ['#334155', '#7c2d12', '#3f6212', '#1e293b', '#78350f', '#4c1d95', '#52525b'];
    const pantColors = ['#18181b', '#1e293b', '#292524', '#334155'];
    const pedestrianRoutes: Array<[number, number, number, number]> = [];
    for (const r of mapData.roads.slice(0, 10)) {
      if (r.points.length >= 2) {
        const a = r.points[0];
        const b = r.points[r.points.length - 1];
        if (!isWaterAt(a.x, a.z) && !isWaterAt(b.x, b.z)) {
          pedestrianRoutes.push([a.x + 2.2, a.z, b.x + 2.2, b.z]);
        }
      }
    }
    if (pedestrianRoutes.length > 0) {
      for (let i = 0; i < 20; i++) {
        const [sx, sz, ex, ez] = pedestrianRoutes[i % pedestrianRoutes.length];
        const built = buildPedestrianMesh(
          coatColors[i % coatColors.length],
          pantColors[i % pantColors.length],
        );
        const t = (i * 0.37) % 1;
        const px = THREE.MathUtils.lerp(sx, ex, t);
        const pz = THREE.MathUtils.lerp(sz, ez, t);
        built.group.position.set(px, groundHeightAt(px, pz), pz);
        this.root.add(built.group);
        this.pedestrians.push({
          group: built.group,
          leftLeg: built.leftLeg,
          rightLeg: built.rightLeg,
          leftArm: built.leftArm,
          rightArm: built.rightArm,
          startX: sx,
          startZ: sz,
          endX: ex,
          endZ: ez,
          t,
          dir: i % 2 === 0 ? 1 : -1,
          speed: 1.55 + (i % 4) * 0.25,
          phase: i * 1.1,
        });
      }
    }

    // 8. Stray Istanbul Cats along Real Quays & Plazas
    const furColors = ['#d97736', '#292524', '#e7c496', '#c26b38', '#57534e'];
    for (let i = 0; i < 5; i++) {
      const sp = shorePoints[i % Math.max(1, shorePoints.length)];
      const rawX = sp ? sp.x - Math.sin(sp.yawTowardWater) * 2.2 : (i - 2) * 14;
      const rawZ = sp ? sp.z - Math.cos(sp.yawTowardWater) * 2.2 : 12 + (i % 3) * 8;
      const safe = pushOutOfWater(rawX, rawZ);
      const catMesh = buildStrayCat(furColors[i]);
      const cy = groundHeightAt(safe.x, safe.z);
      catMesh.group.position.set(safe.x, cy, safe.z);
      catMesh.group.rotation.y = i * 1.1;
      this.root.add(catMesh.group);
      this.cats.push({
        id: `cat-${i}`,
        group: catMesh.group,
        tail: catMesh.tail,
        head: catMesh.head,
        position: new THREE.Vector3(safe.x, cy, safe.z),
        baseY: cy,
        phase: i * 1.4,
        hopTimer: 0,
      });
    }

    // 9. Drifting Bosphorus Seagulls
    const wingMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
    const gullAnchor = waterCenter ?? { x: 0, z: 40 };
    for (let i = 0; i < 14; i++) {
      const gull = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.35, 4, 8), bodyMat);
      body.rotation.x = Math.PI / 2;
      gull.add(body);

      const leftWing = new THREE.Group();
      const lwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.22), wingMat);
      lwMesh.position.x = -0.28;
      leftWing.add(lwMesh);

      const rightWing = new THREE.Group();
      const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.22), wingMat);
      rwMesh.position.x = 0.28;
      rightWing.add(rwMesh);
      gull.add(leftWing, rightWing);

      this.root.add(gull);
      this.seagulls.push({
        group: gull,
        leftWing,
        rightWing,
        centerX: gullAnchor.x * 0.5 + (i % 3 - 1) * 75,
        centerZ: gullAnchor.z * 0.5 + (i % 4 - 1.5) * 45,
        radius: 26 + (i % 5) * 9,
        altitude: 18 + (i % 6) * 4.5,
        speed: 0.26 + (i % 4) * 0.06,
        angle: i * 0.9,
        flapOffset: i * 1.3,
      });
    }

    // 10. Asset Pack Street Lamps & Real OSM Trees
    this.buildLampsAndTrees(mapData, assetOptions, shorePoints);
  }

  private buildLampsAndTrees(
    mapData: IstanbulMapData,
    assetOptions: AssetPackOptions,
    shorePoints: Array<{ x: number; z: number; yawTowardWater: number }>,
  ) {
    const dummy = new THREE.Object3D();

    if (assetOptions.enableStreetLamps) {
      const poleCoords: Array<{ x: number; z: number }> = [];
      shorePoints.forEach((sp) => {
        poleCoords.push({
          x: sp.x - Math.sin(sp.yawTowardWater) * 1.8,
          z: sp.z - Math.cos(sp.yawTowardWater) * 1.8,
        });
      });
      for (const road of mapData.roads.slice(0, 12)) {
        for (let i = 0; i < road.points.length; i += 2) {
          const pt = road.points[i];
          if (!isWaterAt(pt.x, pt.z)) {
            poleCoords.push({ x: pt.x + 4.4, z: pt.z + 2.0 });
          }
        }
      }

      if (poleCoords.length > 0) {
        const ironMat = new THREE.MeshStandardMaterial({
          color: '#1e2226',
          roughness: 0.55,
          metalness: 0.65,
        });
        const bulbMat = new THREE.MeshStandardMaterial({
          color: '#ffefc2',
          emissive: '#ffaa3b',
          emissiveIntensity: 2.6,
        });

        const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 4.4, 8);
        const bulbGeo = new THREE.SphereGeometry(0.24, 10, 10);
        const polesInst = new THREE.InstancedMesh(poleGeo, ironMat, poleCoords.length);
        const bulbsInst = new THREE.InstancedMesh(bulbGeo, bulbMat, poleCoords.length);
        polesInst.castShadow = true;

        poleCoords.forEach((p, idx) => {
          const y = groundHeightAt(p.x, p.z);
          dummy.position.set(p.x, y + 2.2, p.z);
          dummy.scale.set(1, 1, 1);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          polesInst.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(p.x, y + 4.55, p.z);
          dummy.updateMatrix();
          bulbsInst.setMatrixAt(idx, dummy.matrix);
        });
        polesInst.instanceMatrix.needsUpdate = true;
        bulbsInst.instanceMatrix.needsUpdate = true;
        polesInst.computeBoundingSphere();
        bulbsInst.computeBoundingSphere();
        this.root.add(polesInst, bulbsInst);
      }
    }

    if (assetOptions.enableTrees) {
      const osmTrees: Array<[number, number]> = mapData.osmTreeCoords
        .filter((t) => !isWaterAt(t.x, t.z) && Math.abs(t.x) < 380 && Math.abs(t.z) < 380)
        .slice(0, 96)
        .map((t) => [t.x, t.z]);

      const fallbackTrees: Array<[number, number]> = [];
      for (const r of mapData.roads.slice(0, 6)) {
        const mid = r.points[Math.floor(r.points.length / 2)];
        if (mid && !isWaterAt(mid.x - 6, mid.z - 5)) {
          fallbackTrees.push([mid.x - 6, mid.z - 5]);
        }
      }

      const treePositions = osmTrees.length >= 4 ? osmTrees : fallbackTrees;
      if (treePositions.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 8);
        const crownGeo = new THREE.DodecahedronGeometry(2.15, 1);
        const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4332', roughness: 0.92 });
        const crownMat = new THREE.MeshStandardMaterial({ color: '#45663b', roughness: 0.85 });

        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
        const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
        trunks.castShadow = true;
        crowns.castShadow = true;

        treePositions.forEach(([tx, tz], idx) => {
          const y = groundHeightAt(tx, tz);
          const s = 0.88 + (idx % 4) * 0.11;
          dummy.position.set(tx, y + 1.5 * s, tz);
          dummy.scale.set(s, s, s);
          dummy.rotation.set(0, idx * 0.7, 0);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(tx, y + 3.8 * s, tz);
          dummy.scale.set(s * 1.05, s * 1.12, s * 1.05);
          dummy.updateMatrix();
          crowns.setMatrixAt(idx, dummy.matrix);
          crowns.setColorAt(
            idx,
            new THREE.Color().setHSL(0.28 + (idx % 3) * 0.02, 0.34, 0.28 + (idx % 2) * 0.05),
          );
        });
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
        trunks.computeBoundingSphere();
        crowns.computeBoundingSphere();
        this.root.add(trunks, crowns);
      }
    }
  }

  public disposeAssets() {
    this.disposeMats();
  }

  public triggerCatPet(cat: StrayCat) {
    cat.hopTimer = 0.55;
  }

  public update(dt: number, elapsedSec: number) {
    for (const taxi of this.taxis) {
      if (taxi.occupiedByPlayer) continue;
      if (taxi.isNpc && this.npcWaypoints.length > 0) {
        const target = this.npcWaypoints[taxi.npcPathIndex];
        const dx = target.x - taxi.position.x;
        const dz = target.z - taxi.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 6) {
          taxi.npcPathIndex = (taxi.npcPathIndex + 1) % this.npcWaypoints.length;
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - taxi.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          taxi.yaw += diff * Math.min(1, dt * 3.6);

          const step = taxi.speed * dt;
          taxi.position.x += Math.sin(taxi.yaw) * step;
          taxi.position.z += Math.cos(taxi.yaw) * step;
        }
      } else if (Math.abs(taxi.speed) > 0.05) {
        taxi.speed *= Math.exp(-2.8 * dt);
        taxi.position.x += Math.sin(taxi.yaw) * taxi.speed * dt;
        taxi.position.z += Math.cos(taxi.yaw) * taxi.speed * dt;
        this.resolveVehicleCollisions(taxi);
      }

      const y = groundHeightAt(taxi.position.x, taxi.position.z);
      taxi.position.y = Math.max(0.2, y);
      taxi.group.position.copy(taxi.position);
      taxi.group.rotation.y = taxi.yaw;

      const wheelSpin = (taxi.speed * dt) / 0.34;
      for (const w of taxi.wheels) w.rotation.x += wheelSpin;
    }

    if (this.tram && this.tram.path.length >= 2) {
      const tr = this.tram;
      const a = tr.path[tr.segIndex];
      const b = tr.path[tr.segIndex + 1];
      const segLen = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
      tr.segProgress += (tr.dir * tr.speed * dt) / segLen;

      if (tr.segProgress >= 1) {
        if (tr.segIndex < tr.path.length - 2) {
          tr.segIndex++;
          tr.segProgress = 0;
        } else {
          tr.segProgress = 1;
          tr.dir = -1;
        }
      } else if (tr.segProgress <= 0) {
        if (tr.segIndex > 0) {
          tr.segIndex--;
          tr.segProgress = 1;
        } else {
          tr.segProgress = 0;
          tr.dir = 1;
        }
      }

      const pA = tr.path[tr.segIndex];
      const pB = tr.path[tr.segIndex + 1];
      const tx = THREE.MathUtils.lerp(pA.x, pB.x, tr.segProgress);
      const tz = THREE.MathUtils.lerp(pA.z, pB.z, tr.segProgress);
      const ty = groundHeightAt(tx, tz) + 0.14;
      tr.group.position.set(tx, ty, tz);
      tr.group.rotation.y = Math.atan2(
        (pB.x - pA.x) * tr.dir,
        (pB.z - pA.z) * tr.dir,
      );
    }

    for (const p of this.pedestrians) {
      const routeLen = Math.max(1, Math.hypot(p.endX - p.startX, p.endZ - p.startZ));
      p.t += (p.dir * p.speed * dt) / routeLen;
      if (p.t >= 1) {
        p.t = 1;
        p.dir = -1;
      } else if (p.t <= 0) {
        p.t = 0;
        p.dir = 1;
      }
      const px = THREE.MathUtils.lerp(p.startX, p.endX, p.t);
      const pz = THREE.MathUtils.lerp(p.startZ, p.endZ, p.t);
      const py = groundHeightAt(px, pz);
      if (py > 0.3) {
        p.group.position.set(px, py, pz);
      }
      p.group.rotation.y = Math.atan2((p.endX - p.startX) * p.dir, (p.endZ - p.startZ) * p.dir);

      const swing = Math.sin(elapsedSec * 5.2 + p.phase) * 0.52;
      p.leftLeg.rotation.x = swing;
      p.rightLeg.rotation.x = -swing;
      p.leftArm.rotation.x = -swing * 0.7;
      p.rightArm.rotation.x = swing * 0.7;
    }

    for (const b of this.boats) {
      b.group.position.y = b.baseY + Math.sin(elapsedSec * 1.6 + b.phase) * 0.12;
      b.group.rotation.z = Math.sin(elapsedSec * 1.3 + b.phase) * 0.03;
    }

    for (const f of this.ferries) {
      const nextX = f.group.position.x + f.dir * f.speed * dt;
      if (Math.abs(nextX - f.centerX) > 120 || !isWaterAt(nextX, f.centerZ)) {
        f.dir *= -1;
        f.group.rotation.y = f.dir > 0 ? 0 : Math.PI;
      } else {
        f.group.position.x = nextX;
      }
      f.group.position.y = 0.12 + Math.sin(elapsedSec * 1.4 + f.phase) * 0.14;
      f.group.rotation.z = Math.sin(elapsedSec * 1.1 + f.phase) * 0.015;
    }

    for (const g of this.seagulls) {
      g.angle += g.speed * dt;
      const gx = g.centerX + Math.cos(g.angle) * g.radius;
      const gz = g.centerZ + Math.sin(g.angle) * g.radius;
      const gy = g.altitude + Math.sin(elapsedSec * 1.6 + g.flapOffset) * 1.4;
      g.group.position.set(gx, gy, gz);
      g.group.rotation.y = -g.angle;
      const flap = Math.sin(elapsedSec * 7.5 + g.flapOffset) * 0.45;
      g.leftWing.rotation.z = flap;
      g.rightWing.rotation.z = -flap;
    }

    for (const cat of this.cats) {
      cat.tail.rotation.y = Math.sin(elapsedSec * 2.5 + cat.phase) * 0.32;
      cat.head.rotation.y = Math.sin(elapsedSec * 1.1 + cat.phase) * 0.25;
      if (cat.hopTimer > 0) {
        cat.hopTimer = Math.max(0, cat.hopTimer - dt);
        const arc = Math.sin((cat.hopTimer / 0.55) * Math.PI) * 0.35;
        cat.group.position.y = cat.baseY + arc;
      } else {
        cat.group.position.y = cat.baseY;
      }
    }
  }

  public resolveVehicleCollisions(taxi: YellowTaxi) {
    const r = 1.95;
    taxi.position.x = THREE.MathUtils.clamp(taxi.position.x, -420, 420);
    taxi.position.z = THREE.MathUtils.clamp(taxi.position.z, -420, 420);
    if (isWaterAt(taxi.position.x, taxi.position.z)) {
      const safe = pushOutOfWater(taxi.position.x, taxi.position.z);
      taxi.position.x = safe.x;
      taxi.position.z = safe.z;
      taxi.speed *= -0.35;
    }

    for (const c of this.colliders) {
      if (
        taxi.position.x + r > c.minX &&
        taxi.position.x - r < c.maxX &&
        taxi.position.z + r > c.minZ &&
        taxi.position.z - r < c.maxZ
      ) {
        const penLeft = taxi.position.x + r - c.minX;
        const penRight = c.maxX - (taxi.position.x - r);
        const penTop = taxi.position.z + r - c.minZ;
        const penBot = c.maxZ - (taxi.position.z - r);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen === penLeft) taxi.position.x = c.minX - r;
        else if (minPen === penRight) taxi.position.x = c.maxX + r;
        else if (minPen === penTop) taxi.position.z = c.minZ - r;
        else taxi.position.z = c.maxZ + r;
        taxi.speed *= 0.4;
      }
    }
  }
}
