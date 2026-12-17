import * as THREE from 'three';
import {
  AssetPackOptions,
  createIstanbulMaterialLibrary,
  createIstanbulTaxiAsset,
  createSimitCartAsset,
  DEFAULT_ASSET_PACK_OPTIONS,
} from '../assets-pack/istanbulAssetPack';
import {
  CatGlbKind,
  createNormalizedGlbCat,
  WALK_CAT_COAT_PACKAGES,
  WalkCatCoatId,
} from '../assets-pack/catGlbLoader';
import { createCabinRibBoatInstance } from '../assets-pack/boatGlbLoader';
import { createPasabahceFerryInstance } from '../assets-pack/ferryGlbLoader';
import { FERRY_HULL, RIB_HULL, findRibMooring, isHullInWater, isWaterLegClear } from './boatNavigation';
import { createIstanbulFerryTransport, FerryTransport } from './ferryTransport';
import { createFerryGangway } from './boatDocks';
import { createTaksimTramInstance } from '../assets-pack/tramGlbLoader';
import { findSafeCatPlacement, isCatSegmentSafe } from './catNavigation';
import {
  BuildingCollider,
  exactGroundHeightAt,
  findWaterShippingPoint,
  groundHeightAt,
  groundSlopeAt,
  isInsideBoxCollider,
  isNearRoadMaskAt,
  isWaterAt,
  IstanbulMapData,
  latLngToWorld,
  ObstacleCollider,
  probeShorelineEdge,
  pushOutOfWater,
  sampleLocalShorelinePoints,
  sampleWaterCurrentAt,
  signedShoreDistanceAt,
  surfaceKindAt,
} from './istanbulMap';
import { Map3mfTileStreamer } from './map3mfLoader';
import { sampleOceanWaveHeight, WaterExclusionHull } from './rendererPipeline';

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
  chassisPitch: number;
  chassisRoll: number;
  suspY: number;
  suspVelY: number;
}

export interface StrayCat {
  id: string;
  kind: CatGlbKind;
  coat: WalkCatCoatId;
  coatLabel: string;
  group: THREE.Group;
  sleepVisual: THREE.Group | null;
  awakeVisual: THREE.Group | null;
  mixer: THREE.AnimationMixer | null;
  action: THREE.AnimationAction | null;
  position: THREE.Vector3;
  baseY: number;
  baseYaw: number;
  aiState: 'patrol' | 'pause' | 'sleeping' | 'startled' | 'fleeing' | 'rest';
  waypoints: Array<{ x: number; z: number }>;
  wpIndex: number;
  wpDir: 1 | -1;
  walkSpeed: number;
  stateTimer: number;
  fleeTarget: { x: number; z: number } | null;
  phase: number;
  hopTimer: number;
}

export interface CabinRibBoat {
  id: string;
  group: THREE.Group;
  propellers: THREE.Object3D[];
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  steerAngle: number;
  isAi: boolean;
  occupiedByPlayer: boolean;
  route: Array<{ x: number; z: number }>;
  routeIndex: number;
  phase: number;
  pitch: number;
  roll: number;
}

export interface SimitCart {
  id: string;
  position: THREE.Vector3;
  group: THREE.Group;
}

interface FerryShip {
  group: THREE.Group;
  gangways: THREE.Group[];
}

interface DockedBoat {
  group: THREE.Group;
  x: number;
  z: number;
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

/**
 * 4-probe hull buoyancy (bow, stern, port, starboard) using synchronized Gerstner ocean height
 * and shore wave-damping. Mutates boat position/pitch/roll in place with zero allocations.
 */
export function applyBoatHydrodynamics(
  boat: CabinRibBoat,
  elapsedSec: number,
  dt: number,
  steerBias = 0,
): void {
  const sinY = Math.sin(boat.yaw);
  const cosY = Math.cos(boat.yaw);
  const halfL = RIB_HULL.halfLength * 0.8;
  const halfW = RIB_HULL.halfWidth * 0.8;

  const bowX = boat.position.x + sinY * halfL;
  const bowZ = boat.position.z + cosY * halfL;
  const sternX = boat.position.x - sinY * halfL;
  const sternZ = boat.position.z - cosY * halfL;
  const portX = boat.position.x + cosY * halfW;
  const portZ = boat.position.z - sinY * halfW;
  const stbdX = boat.position.x - cosY * halfW;
  const stbdZ = boat.position.z + sinY * halfW;

  const yBow = sampleOceanWaveHeight(bowX, bowZ, elapsedSec, signedShoreDistanceAt(bowX, bowZ));
  const yStern = sampleOceanWaveHeight(sternX, sternZ, elapsedSec, signedShoreDistanceAt(sternX, sternZ));
  const yPort = sampleOceanWaveHeight(portX, portZ, elapsedSec, signedShoreDistanceAt(portX, portZ));
  const yStbd = sampleOceanWaveHeight(stbdX, stbdZ, elapsedSec, signedShoreDistanceAt(stbdX, stbdZ));

  const planingLift = Math.min(0.068, Math.max(0, boat.speed) * 0.0034);
  const steerLean = steerBias * Math.min(0.145, Math.abs(boat.speed) * 0.0075);

  const targetPitch =
    THREE.MathUtils.clamp(Math.atan2(yStern - yBow, halfL * 2), -0.26, 0.26) - planingLift;
  const targetRoll =
    THREE.MathUtils.clamp(Math.atan2(yPort - yStbd, halfW * 2), -0.28, 0.28) - steerLean;

  const avgY = 0.25 * (yBow + yStern + yPort + yStbd);
  boat.pitch = THREE.MathUtils.damp(boat.pitch, targetPitch, 5.2, dt);
  boat.roll = THREE.MathUtils.damp(boat.roll, targetRoll, 5.8, dt);
  boat.position.y = THREE.MathUtils.damp(boat.position.y, avgY, 7.5, dt);

  boat.group.position.copy(boat.position);
  boat.group.rotation.set(boat.pitch, boat.yaw, boat.roll, 'YXZ');
}

/**
 * 4-wheel slope alignment + damped spring suspension + cobble micro-vibration for taxis.
 */
export function alignTaxiToTerrain(
  taxi: YellowTaxi,
  dt: number,
  elapsedSec: number,
): void {
  const sinY = Math.sin(taxi.yaw);
  const cosY = Math.cos(taxi.yaw);
  const halfWheelbase = 1.55;
  const halfTrack = 0.92;

  const yFront = groundHeightAt(taxi.position.x + sinY * halfWheelbase, taxi.position.z + cosY * halfWheelbase);
  const yRear = groundHeightAt(taxi.position.x - sinY * halfWheelbase, taxi.position.z - cosY * halfWheelbase);
  const yPlusX = groundHeightAt(taxi.position.x + cosY * halfTrack, taxi.position.z - sinY * halfTrack);
  const yMinusX = groundHeightAt(taxi.position.x - cosY * halfTrack, taxi.position.z + sinY * halfTrack);
  const yCenter = exactGroundHeightAt(taxi.position.x, taxi.position.z);

  const speedMag = Math.abs(taxi.speed);
  const targetPitch = THREE.MathUtils.clamp(Math.atan2(yRear - yFront, halfWheelbase * 2), -0.44, 0.44);
  const targetRoll =
    THREE.MathUtils.clamp(Math.atan2(yPlusX - yMinusX, halfTrack * 2), -0.35, 0.35) +
    taxi.steerAngle * Math.min(0.055, speedMag * 0.003);

  const wheelPlaneY = 0.25 * (yFront + yRear + yPlusX + yMinusX);
  const surf = surfaceKindAt(taxi.position.x, taxi.position.z);
  const cobbleVib =
    surf === 'cobble' && speedMag > 0.8
      ? Math.sin(elapsedSec * 36 + taxi.position.x * 2.1) * Math.min(0.018, speedMag * 0.0014)
      : 0;
  const targetSusp = THREE.MathUtils.clamp(wheelPlaneY - yCenter, -0.14, 0.16) + cobbleVib;
  const springAccel = (targetSusp - taxi.suspY) * 68 - taxi.suspVelY * 13.5;
  taxi.suspVelY = THREE.MathUtils.clamp(taxi.suspVelY + springAccel * dt, -1.6, 1.6);
  taxi.suspY = THREE.MathUtils.clamp(taxi.suspY + taxi.suspVelY * dt, -0.18, 0.2);

  taxi.position.y = Math.max(0.2, yCenter);
  taxi.chassisPitch = THREE.MathUtils.damp(taxi.chassisPitch, targetPitch, 9.5, dt);
  taxi.chassisRoll = THREE.MathUtils.damp(taxi.chassisRoll, targetRoll, 9.5, dt);

  taxi.group.position.set(taxi.position.x, taxi.position.y + taxi.suspY, taxi.position.z);
  taxi.group.rotation.set(taxi.chassisPitch, taxi.yaw, taxi.chassisRoll, 'YXZ');
}

export class AmbientIstanbulLife {
  public readonly root = new THREE.Group();
  public readonly taxis: YellowTaxi[] = [];
  public readonly cats: StrayCat[] = [];
  public readonly ribBoats: CabinRibBoat[] = [];
  public readonly ferryTransport: FerryTransport | null;
  public readonly simitCarts: SimitCart[] = [];
  public readonly obstacleColliders: ObstacleCollider[] = [];

  private ferries: FerryShip[] = [];
  private boats: DockedBoat[] = [];
  private seagulls: Seagull[] = [];
  private pedestrians: Pedestrian[] = [];
  private tram: NostalgicTram | null = null;
  private npcWaypoints: Array<{ x: number; z: number }>;
  private colliders: BuildingCollider[];
  private tileStreamer: Map3mfTileStreamer | null;
  private disposeMats: () => void;
  private assetDisposers: Array<() => void> = [];
  private isDisposed = false;

  constructor(
    mapData: IstanbulMapData,
    assetOptions: AssetPackOptions = DEFAULT_ASSET_PACK_OPTIONS,
    tileStreamer: Map3mfTileStreamer | null = null,
  ) {
    this.npcWaypoints = mapData.taxiWaypoints;
    this.colliders = mapData.colliders;
    this.tileStreamer = tileStreamer;

    const mats = createIstanbulMaterialLibrary(4, assetOptions.wetnessIntensity);
    this.disposeMats = mats.dispose;

    const shorePoints = sampleLocalShorelinePoints(
      mapData.center,
      mapData.is3mfWorld ? 560 : 270,
    );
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
      const y = exactGroundHeightAt(safe.x, safe.z);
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
        chassisPitch: 0,
        chassisRoll: 0,
        suspY: 0,
        suspVelY: 0,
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
          chassisPitch: 0,
          chassisRoll: 0,
          suspY: 0,
          suspVelY: 0,
        });
      }
    }

    // 3. Red-and-White Striped Simit Carts from Asset Pack (placed strictly clear of roads & walls)
    if (assetOptions.enableSidewalkProps) {
      mapData.simitCartCoords.forEach((sc, idx) => {
        let safe = pushOutOfWater(sc.x, sc.z);
        if (
          isNearRoadMaskAt(safe.x, safe.z, 2.4) ||
          isInsideBoxCollider(safe.x, safe.z, this.colliders, 1.5)
        ) {
          let relocated = safe;
          let found = false;
          for (const rad of [3.5, 6.5, 10, 14]) {
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              const tx = sc.x + Math.cos(ang) * rad;
              const tz = sc.z + Math.sin(ang) * rad;
              if (
                !isWaterAt(tx, tz) &&
                !isNearRoadMaskAt(tx, tz, 2.4) &&
                !isInsideBoxCollider(tx, tz, this.colliders, 1.5) &&
                groundSlopeAt(tx, tz) < 0.38
              ) {
                relocated = { x: tx, z: tz };
                found = true;
                break;
              }
            }
            if (found) break;
          }
          safe = relocated;
        }
        const cart = createSimitCartAsset(mats);
        const y = exactGroundHeightAt(safe.x, safe.z);
        cart.position.set(safe.x, y, safe.z);
        cart.rotation.y = sc.yaw;
        this.root.add(cart);
        this.simitCarts.push({
          id: `simit-${idx}`,
          position: new THREE.Vector3(safe.x, y, safe.z),
          group: cart,
        });
        this.obstacleColliders.push({ x: safe.x, z: safe.z, radius: 1.4, maxY: y + 2.5 });
      });
    }

    // 4. Nostalgic Red Istanbul Taksim Tramvay on Real Tram / Avenue Track (extracted GLB + tailored interior)
    if (mapData.tramPath.length >= 2) {
      const tramContainer = new THREE.Group();
      tramContainer.name = 'TaksimTramRoot';
      const start = mapData.tramPath[0];
      tramContainer.position.set(start.x, groundHeightAt(start.x, start.z) + 0.14, start.z);
      this.root.add(tramContainer);
      this.tram = {
        group: tramContainer,
        path: mapData.tramPath,
        segIndex: 0,
        segProgress: 0,
        dir: 1,
        speed: 6.2,
      };
      void createTaksimTramInstance()
        .then((loaded) => {
          if (this.isDisposed) {
            loaded.dispose();
            return;
          }
          tramContainer.add(loaded.group);
          this.assetDisposers.push(loaded.dispose);
        })
        .catch((err) => {
          console.warn('Failed to load Taksim tram GLB:', err);
        });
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
            boat.position.set(bx, 0.22, bz);
            boat.rotation.y = sp.yawTowardWater + Math.PI * 0.5;
            this.root.add(boat);
            this.boats.push({ group: boat, x: bx, z: bz, baseY: 0.22, phase: idx * 1.4 });
          }
        }
      });
    }

    // 6. Scheduled Karaköy–Eminönü vapur, with dry boarding points and validated hull clearance.
    const waterCenter = findWaterShippingPoint(mapData.center, { x: 165, z: 545 });
    this.ferryTransport = createIstanbulFerryTransport(
      latLngToWorld({ lat: 41.0224, lng: 28.9758 }, mapData.center),
      latLngToWorld({ lat: 41.0182, lng: 28.9758 }, mapData.center),
      isWaterAt, exactGroundHeightAt,
    );
    if (this.ferryTransport) {
      const transport = this.ferryTransport;
      transport.available = false;
      const fg = new THREE.Group();
      fg.name = 'PasabahceSteamboatRoot';
      fg.position.set(transport.pose.x, 0, transport.pose.z);
      fg.rotation.y = transport.pose.yaw;
      const gangways = transport.docks.map(dock => {
        const gangway = createFerryGangway(dock, exactGroundHeightAt(dock.shore.x, dock.shore.z));
        gangway.visible = false;
        this.root.add(gangway);
        return gangway;
      });
      gangways[1].visible = false;
      this.root.add(fg);
      this.ferries.push({ group: fg, gangways });
      void createPasabahceFerryInstance()
        .then(loaded => {
          if (this.isDisposed) { loaded.dispose(); return; }
          fg.add(loaded.group);
          transport.available = true;
          this.assetDisposers.push(loaded.dispose);
        })
        .catch(err => console.warn('Failed to load Pasabahce ferry GLB:', err));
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

    // 8. Istanbul cats: authored coats, connected dry patrols and safe wake-ups.
    const buildPromenadePath = (
      startPt: { x: number; z: number; yawTowardWater: number } | undefined,
      seedIdx: number,
    ): Array<{ x: number; z: number }> => {
      if (!startPt) {
        const bx = (seedIdx - 3) * 14;
        const bz = 14 + (seedIdx % 2) * 8;
        return this.safeCatPatrol([
          { x: bx, z: bz }, { x: bx + 7, z: bz + 3 }, { x: bx + 14, z: bz + 1 },
        ]);
      }
      // Walk parallel to shoreline (perpendicular to yawTowardWater), pulled safely onto stone promenade
      const tangentX = Math.cos(startPt.yawTowardWater);
      const tangentZ = -Math.sin(startPt.yawTowardWater);
      const inlandOffset = 2.8 + (seedIdx % 3) * 1.1;
      const baseX = startPt.x - Math.sin(startPt.yawTowardWater) * inlandOffset;
      const baseZ = startPt.z - Math.cos(startPt.yawTowardWater) * inlandOffset;
      const dirSign = seedIdx % 2 === 0 ? 1 : -1;
      const span = 8.5 + (seedIdx % 3) * 2.5;
      return this.safeCatPatrol([-0.5, 0.0, 0.5].map((frac, k) => {
        const tx = baseX + tangentX * frac * span * dirSign;
        const tz = baseZ + tangentZ * frac * span * dirSign - (k === 1 ? Math.cos(startPt.yawTowardWater) * 0.9 : 0);
        return { x: tx, z: tz };
      }));
    };

    const catRoster: Array<{ kind: CatGlbKind; coat: WalkCatCoatId }> = [
      { kind: 'walk', coat: WALK_CAT_COAT_PACKAGES[0].id },
      { kind: 'walk', coat: WALK_CAT_COAT_PACKAGES[1].id },
      { kind: 'sleeping', coat: 'warm-tabby' },
      { kind: 'walk', coat: WALK_CAT_COAT_PACKAGES[2].id },
      { kind: 'gajuannie', coat: 'ginger-sarman' },
      { kind: 'walk', coat: WALK_CAT_COAT_PACKAGES[3].id },
      { kind: 'sleeping', coat: 'silver-grey' },
      { kind: 'gajuannie', coat: 'warm-tabby' },
      { kind: 'sleeping', coat: 'calico-cream' },
      { kind: 'walk', coat: WALK_CAT_COAT_PACKAGES[1].id },
    ];

    catRoster.forEach((spec, i) => {
      const sp = shorePoints[(i * 2) % Math.max(1, shorePoints.length)];
      const waypoints =
        spec.kind === 'walk' ? buildPromenadePath(sp, i) : [];
      const rawX =
        waypoints[0]?.x ??
        (sp ? sp.x - Math.sin(sp.yawTowardWater) * (spec.kind === 'gajuannie' ? 3.8 : 2.7) : (i - 4) * 10);
      const rawZ =
        waypoints[0]?.z ??
        (sp ? sp.z - Math.cos(sp.yawTowardWater) * (spec.kind === 'gajuannie' ? 3.8 : 2.7) : 12 + (i % 3) * 7);
      // The bench includes paving and has a much wider footprint than a cat.
      const radius = spec.kind === 'gajuannie' ? 1.2 : spec.kind === 'sleeping' ? 0.42 : 0.35;
      const safe = findSafeCatPlacement(
        { x: rawX, z: rawZ },
        (x, z) => this.isCatPointSafe(x, z, radius) && exactGroundHeightAt(x, z) >= 0.35,
      );
      if (!safe) return; // Omit a cat rather than spawn it inside a wall/road.
      const cy = exactGroundHeightAt(safe.x, safe.z);
      const baseYaw =
        spec.kind === 'gajuannie' && sp
          ? sp.yawTowardWater
          : waypoints.length >= 2
            ? Math.atan2(waypoints[1].x - waypoints[0].x, waypoints[1].z - waypoints[0].z)
            : i * 1.15;

      const catGroup = new THREE.Group();
      catGroup.name = `stray-cat-${i}`;
      catGroup.position.set(safe.x, cy, safe.z);
      catGroup.rotation.y = baseYaw;
      if (spec.kind !== 'gajuannie') {
        catGroup.scale.setScalar(0.96 + (i % 3) * 0.05);
      }
      this.root.add(catGroup);

      const walkSpeed = spec.kind === 'walk' ? 0.78 + (i % 3) * 0.14 : 0;
      const coatPkg = WALK_CAT_COAT_PACKAGES.find((c) => c.id === spec.coat);

      const catEntry: StrayCat = {
        id: `cat-${i}`,
        kind: spec.kind,
        coat: spec.coat,
        coatLabel:
          spec.kind === 'walk'
            ? coatPkg?.label ?? 'Istanbul Street Cat'
            : spec.kind === 'sleeping'
              ? 'Sleeping Quay Cat'
              : 'Bench Pair of Istanbul Cats',
        group: catGroup,
        sleepVisual: null,
        awakeVisual: null,
        mixer: null,
        action: null,
        position: new THREE.Vector3(safe.x, cy, safe.z),
        baseY: cy,
        baseYaw,
        aiState: spec.kind === 'walk' ? 'patrol' : 'sleeping',
        waypoints,
        wpIndex: waypoints.length > 1 ? 1 : 0,
        wpDir: 1,
        walkSpeed,
        stateTimer: 0,
        fleeTarget: null,
        phase: i * 1.35,
        hopTimer: 0,
      };
      this.cats.push(catEntry);

      void createNormalizedGlbCat(spec.kind, spec.coat)
        .then((loaded) => {
          if (this.isDisposed) {
            loaded.dispose();
            return;
          }
          catEntry.coatLabel = loaded.coatLabel;
          if (spec.kind === 'sleeping') {
            catEntry.sleepVisual = loaded.group;
          } else {
            catEntry.mixer = loaded.mixer;
            catEntry.action = loaded.action;
            if (loaded.action && spec.kind === 'walk') {
              loaded.action.time = (i * 0.19) % Math.max(0.1, loaded.action.getClip().duration);
              loaded.action.timeScale = 1.1 * (walkSpeed / 0.85);
              loaded.mixer?.update(0);
            }
          }
          catGroup.add(loaded.group);
          this.assetDisposers.push(loaded.dispose);
        })
        .catch((err) => {
          console.warn(`Failed to load 3D cat model (${spec.kind}):`, err);
        });

      // Pre-load awake walking/fleeing rig for solo sleeping cats so startle wake-ups swap instantaneously
      if (spec.kind === 'sleeping') {
        void createNormalizedGlbCat('walk', spec.coat)
          .then((awakeLoaded) => {
            if (this.isDisposed) {
              awakeLoaded.dispose();
              return;
            }
            awakeLoaded.group.visible = false;
            catEntry.awakeVisual = awakeLoaded.group;
            catEntry.mixer = awakeLoaded.mixer;
            catEntry.action = awakeLoaded.action;
            if (awakeLoaded.action) {
              awakeLoaded.action.timeScale = 2.4;
            }
            catGroup.add(awakeLoaded.group);
            this.assetDisposers.push(awakeLoaded.dispose);
          })
          .catch(() => {
            // Keep the static sleeper; disturbances wait for a usable awake rig.
          });
      }
    });

    // 8b. Docked & AI-Cruising Cabin RIB Boats (Bosphorus & Karaköy Quay)
    const spawnRibBoat = (
      id: string,
      sx: number,
      sz: number,
      yaw: number,
      isAi: boolean,
      route: Array<{ x: number; z: number }>,
      phase: number,
    ) => {
      const boatGroup = new THREE.Group();
      boatGroup.name = id;
      boatGroup.position.set(sx, 0.15, sz);
      boatGroup.rotation.y = yaw;
      this.root.add(boatGroup);

      const boatEntry: CabinRibBoat = {
        id,
        group: boatGroup,
        propellers: [],
        position: new THREE.Vector3(sx, 0.15, sz),
        yaw,
        speed: isAi ? 8.2 + (phase % 3) * 1.4 : 0,
        steerAngle: 0,
        isAi,
        occupiedByPlayer: false,
        route,
        routeIndex: 0,
        phase,
        pitch: 0,
        roll: 0,
      };
      this.ribBoats.push(boatEntry);

      void createCabinRibBoatInstance()
        .then((loaded) => {
          if (this.isDisposed) {
            loaded.dispose();
            return;
          }
          boatEntry.propellers = loaded.propellers;
          boatGroup.add(loaded.group);
          this.assetDisposers.push(loaded.dispose);
        })
        .catch((err) => {
          console.warn('Failed to load Cabin RIB boat model:', err);
        });
    };

    // Parallel moorings: the full hull stays wet, the centre is within boarding reach,
    // and the engine's port-side disembarkation points back at the quay.
    const karakoyQuayXStops = [48, 78, 165];
    let dockedCount = 0;
    for (const scanX of karakoyQuayXStops) {
      const edge = probeShorelineEdge(scanX, 340, 0, 1, 220);
      if (edge) {
        const mooring = findRibMooring({ x: edge.landX, z: edge.landZ }, edge.yawTowardWater, isWaterAt);
        if (mooring) {
          spawnRibBoat(`docked-rib-${dockedCount + 1}`, mooring.x, mooring.z, mooring.yaw, false, [], dockedCount * 1.7);
          dockedCount++;
        }
      }
    }
    if (dockedCount === 0) {
      shorePoints.slice(0, 2).forEach((sp, dIdx) => {
        const mooring = findRibMooring(sp, sp.yawTowardWater, isWaterAt);
        if (mooring) {
          spawnRibBoat(
            `docked-rib-${dIdx + 1}`,
            mooring.x,
            mooring.z,
            mooring.yaw,
            false,
            [],
            dIdx * 1.7,
          );
        }
      });
    }

    // 3 AI-Cruising Cabin RIBs driving open Bosphorus / Golden Horn shipping routes
    const shipAnchor = waterCenter ?? findWaterShippingPoint(mapData.center, { x: 165, z: 545 });
    if (shipAnchor) {
      const channelConfigs = [
        { ox: -25, oz: 15, rx: 95, rz: 38, phase: 0.4 },
        { ox: 45, oz: 70, rx: 135, rz: 52, phase: 2.2 },
        { ox: 15, oz: 120, rx: 115, rz: 44, phase: 4.1 },
      ];
      channelConfigs.forEach((cfg, cIdx) => {
        const cx = shipAnchor.x + cfg.ox;
        const cz = shipAnchor.z + cfg.oz;
        const route: Array<{ x: number; z: number }> = [];
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const rx = cx + Math.cos(ang) * cfg.rx;
          const rz = cz + Math.sin(ang) * cfg.rz;
          if (isWaterAt(rx, rz)) {
            route.push({ x: rx, z: rz });
          }
        }
        if (route.length >= 3 && route.every((point, i) =>
          isWaterLegClear(point, route[(i + 1) % route.length], RIB_HULL, isWaterAt))) {
          const p0 = route[0];
          const p1 = route[1];
          const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          spawnRibBoat(`ai-rib-${cIdx + 1}`, p0.x, p0.z, yaw, true, route, cfg.phase);
        }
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
    const isSpotClear = (px: number, pz: number, minObstacleDist = 2.6): boolean => {
      if (isWaterAt(px, pz)) return false;
      if (isNearRoadMaskAt(px, pz, 2.5)) return false;
      if (isInsideBoxCollider(px, pz, this.colliders, 1.4)) return false;
      if (groundSlopeAt(px, pz) > 0.42) return false;
      for (const ob of this.obstacleColliders) {
        if (Math.hypot(ob.x - px, ob.z - pz) < minObstacleDist + ob.radius) return false;
      }
      return true;
    };

    if (assetOptions.enableStreetLamps) {
      const poleCoords: Array<{ x: number; z: number }> = [];
      shorePoints.forEach((sp) => {
        const lx = sp.x - Math.sin(sp.yawTowardWater) * 1.85;
        const lz = sp.z - Math.cos(sp.yawTowardWater) * 1.85;
        if (isSpotClear(lx, lz, 2.4)) {
          poleCoords.push({ x: lx, z: lz });
        }
      });
      for (const road of mapData.roads.slice(0, 12)) {
        for (let i = 0; i < road.points.length; i += 2) {
          const pt = road.points[i];
          const lx = pt.x + 5.2;
          const lz = pt.z + 2.4;
          if (isSpotClear(lx, lz, 2.8)) {
            poleCoords.push({ x: lx, z: lz });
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
          color: '#efe4c8',
          emissive: '#8f6c38',
          emissiveIntensity: 0.15,
        });

        const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 4.4, 8);
        const bulbGeo = new THREE.SphereGeometry(0.24, 10, 10);
        const polesInst = new THREE.InstancedMesh(poleGeo, ironMat, poleCoords.length);
        const bulbsInst = new THREE.InstancedMesh(bulbGeo, bulbMat, poleCoords.length);
        polesInst.castShadow = true;

        poleCoords.forEach((p, idx) => {
          const y = groundHeightAt(p.x, p.z);
          this.obstacleColliders.push({ x: p.x, z: p.z, radius: 0.45, maxY: y + 4.5 });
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
      const treeLim = mapData.is3mfWorld ? 2400 : 380;
      const osmTrees: Array<[number, number]> = mapData.osmTreeCoords
        .filter(
          (t) =>
            Math.abs(t.x) < treeLim &&
            Math.abs(t.z) < treeLim &&
            isSpotClear(t.x, t.z, 2.2),
        )
        .slice(0, 96)
        .map((t) => [t.x, t.z]);

      const fallbackTrees: Array<[number, number]> = [];
      for (const r of mapData.roads.slice(0, 6)) {
        const mid = r.points[Math.floor(r.points.length / 2)];
        if (mid && isSpotClear(mid.x - 6.8, mid.z - 5.6, 2.4)) {
          fallbackTrees.push([mid.x - 6.8, mid.z - 5.6]);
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
          this.obstacleColliders.push({ x: tx, z: tz, radius: 0.65, maxY: y + 5 });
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
    this.finalizeCatPlacements();
  }

  private finalizeCatPlacements() {
    // Trees/lamps are registered after the cat roster. Check the complete
    // scenery before using any of the asynchronously loaded cat visuals.
    for (let i = this.cats.length - 1; i >= 0; i--) {
      const cat = this.cats[i];
      const radius = cat.kind === 'gajuannie' ? 1.2 : cat.kind === 'sleeping' ? 0.42 : 0.35;
      const safe = findSafeCatPlacement(
        cat.position,
        (x, z) => this.isCatPointSafe(x, z, radius) && exactGroundHeightAt(x, z) >= 0.35,
      );
      if (!safe) {
        this.root.remove(cat.group);
        this.cats.splice(i, 1);
        continue;
      }
      cat.baseY = exactGroundHeightAt(safe.x, safe.z);
      cat.position.set(safe.x, cat.baseY, safe.z);
      cat.group.position.copy(cat.position);
      if (cat.kind === 'walk') {
        cat.waypoints = this.safeCatPatrol([safe, ...cat.waypoints.slice(1)]);
        cat.wpIndex = cat.waypoints.length > 1 ? 1 : 0;
      }
    }
  }

  public disposeAssets() {
    this.isDisposed = true;
    for (const disposeFn of this.assetDisposers) {
      disposeFn();
    }
    this.assetDisposers = [];
    this.disposeMats();
  }

  private readonly isCatPointSafe = (x: number, z: number, radius = 0.35): boolean => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const height = groundHeightAt(x, z);
    // The real DEM has -2.4m cells that the polygon water mask marks as land.
    // A dry mask pixel alone must not spawn cats below the Bosphorus surface.
    if (!Number.isFinite(height) || height < 0.35) return false;
    if (
      isNearRoadMaskAt(x, z, radius + 0.35) ||
      isInsideBoxCollider(x, z, this.colliders, radius) ||
      this.obstacleColliders.some(ob => Math.hypot(x - ob.x, z - ob.z) < radius + ob.radius) ||
      groundSlopeAt(x, z) > 0.55
    ) return false;
    // A dry center alone is insufficient at the quay edge.
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const px = x + Math.sin(angle) * radius;
      const pz = z + Math.cos(angle) * radius;
      if (isWaterAt(px, pz) || groundHeightAt(px, pz) < 0.35) return false;
    }
    return !isWaterAt(x, z);
  };

  private safeCatPatrol(candidates: Array<{ x: number; z: number }>) {
    const path: Array<{ x: number; z: number }> = [];
    for (const candidate of candidates) {
      const point = findSafeCatPlacement(candidate, this.isCatPointSafe);
      if (!point) break;
      const previous = path[path.length - 1];
      if (previous && !isCatSegmentSafe(previous, point, this.isCatPointSafe)) break;
      if (!previous || Math.hypot(point.x - previous.x, point.z - previous.z) > 0.35) {
        path.push(point);
      }
    }
    return path;
  }

  public triggerCatPet(cat: StrayCat) {
    // The scans include a concrete bench or a blanket: never hop that scenery.
    if (cat.kind === 'gajuannie' || (cat.kind === 'sleeping' && cat.aiState === 'sleeping')) return;
    cat.hopTimer = 0.55;
    if (cat.kind === 'walk' && cat.aiState === 'patrol') {
      cat.aiState = 'pause';
      cat.stateTimer = 1.6;
    }
  }

  /**
   * Notifies nearby solo sleeping cats of sprinting, horns, or sudden disturbance.
   * Wakes them into a brief alert dash along safe dry stone before resting again.
   * Returns true if any sleeping cat just woke up startled.
   */
  public notifyDisturbance(x: number, z: number, radiusM: number): boolean {
    let triggered = false;
    for (const cat of this.cats) {
      if (cat.kind !== 'sleeping') continue;
      if (cat.aiState !== 'sleeping' && cat.aiState !== 'rest') continue;
      if (!cat.sleepVisual || !cat.awakeVisual) continue;

      const dx = cat.position.x - x;
      const dz = cat.position.z - z;
      const d = Math.hypot(dx, dz);
      if (d > radiusM) continue;

      // A dry destination may be across water or behind a wall. Validate every
      // segment before changing state; if trapped, stay safely asleep/resting.
      const awayYaw = d > 0.1 ? Math.atan2(dx, dz) : cat.baseYaw;
      let chosenTarget: { x: number; z: number } | null = null;
      for (const angleOffset of [0, 0.55, -0.55, 1.1, -1.1, Math.PI]) {
        const ang = awayYaw + angleOffset;
        const tx = cat.position.x + Math.sin(ang) * 11.5;
        const tz = cat.position.z + Math.cos(ang) * 11.5;
        if (isCatSegmentSafe(cat.position, { x: tx, z: tz }, this.isCatPointSafe)) {
          chosenTarget = { x: tx, z: tz };
          break;
        }
      }
      if (!chosenTarget) continue;
      triggered = true;
      cat.aiState = 'startled';
      cat.stateTimer = 0.28;
      cat.hopTimer = 0.45;
      cat.coatLabel = 'Startled Quay Cat';
      cat.fleeTarget = chosenTarget;
      cat.sleepVisual.visible = false;
      cat.awakeVisual.visible = true;
      if (cat.action) {
        cat.action.timeScale = 2.6;
      }
    }
    return triggered;
  }

  private waterCurrentScratch = { x: 0, z: 0 };

  public update(dt: number, elapsedSec: number, focusX = 0, focusZ = 0) {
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
          const steerStep = diff * Math.min(1, dt * 3.6);
          taxi.yaw += steerStep;
          taxi.steerAngle = THREE.MathUtils.clamp(diff * 0.45, -0.4, 0.4);

          const step = taxi.speed * dt;
          taxi.position.x += Math.sin(taxi.yaw) * step;
          taxi.position.z += Math.cos(taxi.yaw) * step;
          this.resolveVehicleCollisions(taxi);
        }
      } else if (Math.abs(taxi.speed) > 0.05) {
        taxi.speed *= Math.exp(-2.8 * dt);
        taxi.position.x += Math.sin(taxi.yaw) * taxi.speed * dt;
        taxi.position.z += Math.cos(taxi.yaw) * taxi.speed * dt;
        this.resolveVehicleCollisions(taxi);
      }

      alignTaxiToTerrain(taxi, dt, elapsedSec);

      const wheelSpin = (taxi.speed * dt) / 0.34;
      for (const w of taxi.wheels) w.rotation.x += wheelSpin;
      for (const fp of taxi.frontWheelPivots) fp.rotation.y = taxi.steerAngle;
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
      const tramYaw = Math.atan2((pB.x - pA.x) * tr.dir, (pB.z - pA.z) * tr.dir);
      const tfX = Math.sin(tramYaw) * 2.2;
      const tfZ = Math.cos(tramYaw) * 2.2;
      const tramPitch = THREE.MathUtils.clamp(
        Math.atan2(groundHeightAt(tx - tfX, tz - tfZ) - groundHeightAt(tx + tfX, tz + tfZ), 4.4),
        -0.28,
        0.28,
      );
      tr.group.position.set(tx, ty, tz);
      tr.group.rotation.set(tramPitch, tramYaw, 0, 'YXZ');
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
      const distSq = (px - focusX) * (px - focusX) + (pz - focusZ) * (pz - focusZ);
      if (distSq > 165 * 165) continue;

      const py = groundHeightAt(px, pz);
      if (py > 0.3) {
        p.group.position.set(px, py, pz);
      }
      p.group.rotation.y = Math.atan2((p.endX - p.startX) * p.dir, (p.endZ - p.startZ) * p.dir);

      if (distSq < 95 * 95) {
        const swing = Math.sin(elapsedSec * 5.2 + p.phase) * 0.52;
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -swing * 0.7;
        p.rightArm.rotation.x = swing * 0.7;
      }
    }

    for (const b of this.boats) {
      const yA = sampleOceanWaveHeight(b.x + 2.4, b.z, elapsedSec, signedShoreDistanceAt(b.x + 2.4, b.z));
      const yB = sampleOceanWaveHeight(b.x - 2.4, b.z, elapsedSec, signedShoreDistanceAt(b.x - 2.4, b.z));
      const yC = sampleOceanWaveHeight(b.x, b.z + 1.1, elapsedSec, signedShoreDistanceAt(b.x, b.z + 1.1));
      const yD = sampleOceanWaveHeight(b.x, b.z - 1.1, elapsedSec, signedShoreDistanceAt(b.x, b.z - 1.1));
      b.group.position.y = Math.max(b.baseY, 0.25 * (yA + yB + yC + yD));
      b.group.rotation.x = THREE.MathUtils.clamp(Math.atan2(yD - yC, 2.2), -0.18, 0.18);
      b.group.rotation.z = THREE.MathUtils.clamp(Math.atan2(yA - yB, 4.8), -0.18, 0.18);
    }

    this.ferryTransport?.update(dt);
    for (const f of this.ferries) {
      const transport = this.ferryTransport!;
      const { x, z, yaw } = transport.pose;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const halfL = FERRY_HULL.halfLength * 0.8, halfW = FERRY_HULL.halfWidth * 0.8;
      const wave = (px: number, pz: number) =>
        sampleOceanWaveHeight(px, pz, elapsedSec, signedShoreDistanceAt(px, pz));
      const yBow = wave(x + sin * halfL, z + cos * halfL);
      const yStern = wave(x - sin * halfL, z - cos * halfL);
      const yPort = wave(x + cos * halfW, z - sin * halfW);
      const yStbd = wave(x - cos * halfW, z + sin * halfW);
      transport.pose.y = 0.25 * (yBow + yStern + yPort + yStbd);
      f.group.position.set(x, transport.pose.y, z);
      const pitch = THREE.MathUtils.clamp(Math.atan2(yStern - yBow, halfL * 2), -0.06, 0.06);
      const roll = THREE.MathUtils.clamp(Math.atan2(yPort - yStbd, halfW * 2), -0.05, 0.05);
      f.group.rotation.set(pitch, yaw, roll, 'YXZ');
      f.gangways.forEach((gangway, i) => {
        gangway.visible = transport.available && transport.state === 'docked' && transport.dockIndex === i;
      });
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

    // Update Cabin RIB Boats (4-probe wave buoyancy, Bosphorus current drift & spinning propellers)
    for (const boat of this.ribBoats) {
      if (!boat.occupiedByPlayer) {
        if (boat.isAi && boat.route.length >= 2) {
          const target = boat.route[boat.routeIndex];
          const dx = target.x - boat.position.x;
          const dz = target.z - boat.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 14) {
            boat.routeIndex = (boat.routeIndex + 1) % boat.route.length;
          } else {
            const desiredYaw = Math.atan2(dx, dz);
            let diff = desiredYaw - boat.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            boat.yaw += diff * Math.min(1, dt * 1.85);
            boat.steerAngle = THREE.MathUtils.clamp(diff, -0.8, 0.8);
            sampleWaterCurrentAt(boat.position.x, boat.position.z, elapsedSec, this.waterCurrentScratch);
            boat.position.x += (Math.sin(boat.yaw) * boat.speed + this.waterCurrentScratch.x * 0.55) * dt;
            boat.position.z += (Math.cos(boat.yaw) * boat.speed + this.waterCurrentScratch.z * 0.55) * dt;
            this.resolveBoatCollisions(boat);
          }
          applyBoatHydrodynamics(boat, elapsedSec, dt, boat.steerAngle);
        } else {
          if (Math.abs(boat.speed) > 0.08) {
            boat.speed *= Math.exp(-1.4 * dt);
            sampleWaterCurrentAt(boat.position.x, boat.position.z, elapsedSec, this.waterCurrentScratch);
            boat.position.x += (Math.sin(boat.yaw) * boat.speed + this.waterCurrentScratch.x * 0.35) * dt;
            boat.position.z += (Math.cos(boat.yaw) * boat.speed + this.waterCurrentScratch.z * 0.35) * dt;
            this.resolveBoatCollisions(boat);
          }
          applyBoatHydrodynamics(boat, elapsedSec, dt, 0);
        }
      }

      const propSpin = (boat.speed * 2.8 + (boat.isAi ? 4 : 0)) * dt;
      for (const prop of boat.propellers) {
        prop.rotation.z += propSpin;
      }
    }

    // Update 3D Istanbul Cats (Waypoint Promenade Patrols + Startled Sleeper AI)
    for (const cat of this.cats) {
      const catDistSq =
        (cat.position.x - focusX) * (cat.position.x - focusX) +
        (cat.position.z - focusZ) * (cat.position.z - focusZ);
      let moved = false;

      if (cat.kind === 'walk' && cat.waypoints.length >= 2) {
        if (cat.aiState === 'pause') {
          cat.stateTimer -= dt;
          if (cat.stateTimer <= 0) {
            cat.aiState = 'patrol';
            if (cat.action) cat.action.timeScale = 1.1 * (cat.walkSpeed / 0.85);
          }
        } else {
          const target = cat.waypoints[cat.wpIndex];
          const dx = target.x - cat.position.x;
          const dz = target.z - cat.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            const atEndpoint = cat.wpIndex === 0 || cat.wpIndex === cat.waypoints.length - 1;
            if (cat.wpIndex === cat.waypoints.length - 1) cat.wpDir = -1;
            else if (cat.wpIndex === 0) cat.wpDir = 1;
            cat.wpIndex = Math.max(0, Math.min(cat.waypoints.length - 1, cat.wpIndex + cat.wpDir));
            // Natural brief sniff/pause at promenade turnarounds
            if (atEndpoint) {
              cat.aiState = 'pause';
              cat.stateTimer = 1.4 + (cat.phase % 1.2);
            }
          } else {
            const step = Math.min(dist, cat.walkSpeed * dt);
            const nx = cat.position.x + (dx / dist) * step;
            const nz = cat.position.z + (dz / dist) * step;
            const ny = exactGroundHeightAt(nx, nz);
            if (ny >= 0.35 && isCatSegmentSafe(cat.position, { x: nx, z: nz }, this.isCatPointSafe)) {
              cat.baseY = ny;
              cat.position.set(nx, ny, nz);
              cat.group.position.x = nx;
              cat.group.position.z = nz;
              const desiredYaw = Math.atan2(dx, dz);
              let diff = desiredYaw - cat.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              cat.group.rotation.y += diff * Math.min(1, dt * 6.5);
              moved = step > 0;
            } else {
              // A streamed collider/road can invalidate a previously safe route.
              cat.wpDir = cat.wpDir === 1 ? -1 : 1;
              cat.wpIndex = Math.max(0, Math.min(cat.waypoints.length - 1, cat.wpIndex + cat.wpDir));
              cat.aiState = 'pause';
              cat.stateTimer = 1.2;
            }
          }
        }
      } else if (cat.kind === 'sleeping') {
        if (cat.aiState === 'startled') {
          cat.stateTimer -= dt;
          if (cat.stateTimer <= 0) {
            cat.aiState = 'fleeing';
            cat.stateTimer = 3.8;
          }
        } else if (cat.aiState === 'fleeing' && cat.fleeTarget) {
          cat.stateTimer -= dt;
          const dx = cat.fleeTarget.x - cat.position.x;
          const dz = cat.fleeTarget.z - cat.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.65 || cat.stateTimer <= 0) {
            cat.aiState = 'rest';
            cat.stateTimer = 4.5;
          } else {
            const fleeSpeed = 3.4;
            const step = Math.min(dist, fleeSpeed * dt);
            const nx = cat.position.x + (dx / dist) * step;
            const nz = cat.position.z + (dz / dist) * step;
            const ny = exactGroundHeightAt(nx, nz);
            if (ny >= 0.35 && isCatSegmentSafe(cat.position, { x: nx, z: nz }, this.isCatPointSafe)) {
              cat.baseY = ny;
              cat.position.set(nx, ny, nz);
              cat.group.position.x = nx;
              cat.group.position.z = nz;
              const desiredYaw = Math.atan2(dx, dz);
              let diff = desiredYaw - cat.group.rotation.y;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              cat.group.rotation.y += diff * Math.min(1, dt * 11);
              moved = step > 0;
            } else {
              cat.aiState = 'rest';
              cat.stateTimer = 4.5;
            }
          }
        } else if (cat.aiState === 'rest') {
          cat.stateTimer -= dt;
          if (cat.stateTimer <= 0) {
            cat.aiState = 'sleeping';
            cat.coatLabel = 'Sleeping Quay Cat';
            cat.baseYaw = cat.group.rotation.y;
            if (cat.sleepVisual && cat.awakeVisual) {
              cat.sleepVisual.visible = true;
              cat.awakeVisual.visible = false;
            }
          }
        } else {
          // Gentle breathing sway for curled sleeping cat
          cat.group.rotation.y =
            cat.baseYaw + Math.sin(elapsedSec * 0.45 + cat.phase) * 0.025;
        }
      } else {
        // Full-scale bench pair cats stay cleanly seated facing the strait
        cat.group.rotation.y = cat.baseYaw;
      }

      // Advance the real gait only when translation succeeded. Pauses and
      // blocked paths must not walk in place; resumed fleeing keeps its speed.
      if (cat.mixer && moved && catDistSq < 90 * 90) {
        if (cat.action) cat.action.timeScale = cat.kind === 'walk' ? 1.1 * (cat.walkSpeed / 0.85) : 2.6;
        cat.mixer.update(dt);
      }

      if (cat.hopTimer > 0) {
        cat.hopTimer = Math.max(0, cat.hopTimer - dt);
        const progress = cat.hopTimer / 0.55;
        const lift = cat.kind === 'gajuannie' ? 0.04 : cat.kind === 'walk' ? 0.26 : 0.22;
        const arc = Math.sin(progress * Math.PI) * lift;
        cat.group.position.y = cat.baseY + arc;
        cat.group.rotation.z =
          cat.kind === 'gajuannie' ? 0 : Math.sin(progress * Math.PI * 3) * 0.07;
      } else {
        cat.group.position.y = cat.baseY;
        cat.group.rotation.z = 0;
      }
    }
  }

  public getWaterExclusionHulls(): WaterExclusionHull[] {
    const hulls: WaterExclusionHull[] = [];
    for (const boat of this.ribBoats) {
      hulls.push({
        x: boat.position.x,
        z: boat.position.z,
        yaw: boat.yaw,
        halfWidth: RIB_HULL.halfWidth,
        halfLength: RIB_HULL.halfLength,
        speed: boat.speed,
      });
    }
    for (const b of this.boats) {
      hulls.push({
        x: b.x,
        z: b.z,
        yaw: b.group.rotation.y + Math.PI * 0.5,
        halfWidth: 1.35,
        halfLength: 3.5,
        speed: 0,
      });
    }
    for (const f of this.ferries) {
      hulls.push({
        x: f.group.position.x,
        z: f.group.position.z,
        yaw: f.group.rotation.y,
        halfWidth: FERRY_HULL.halfWidth,
        halfLength: FERRY_HULL.halfLength,
        speed: this.ferryTransport?.speed ?? 0,
      });
    }
    return hulls;
  }

  public resolveBoatCollisions(boat: CabinRibBoat) {
    boat.position.x = THREE.MathUtils.clamp(boat.position.x, -5600, 5600);
    boat.position.z = THREE.MathUtils.clamp(boat.position.z, -5600, 5600);
    // group.position is the last rendered, known-wet pose (before movement this frame).
    // Sweep the whole hull so high-speed motion cannot tunnel across a thin seawall.
    const previous = boat.group.position;
    const previousYaw = boat.group.rotation.y;
    if (isHullInWater(previous, previousYaw, RIB_HULL, isWaterAt) &&
      (!isHullInWater(previous, boat.yaw, RIB_HULL, isWaterAt) ||
        !isWaterLegClear(previous, boat.position, RIB_HULL, isWaterAt))) {
      boat.position.x = previous.x;
      boat.position.z = previous.z;
      boat.yaw = previousYaw;
      boat.speed *= -0.15;
    }
    if (!isHullInWater(boat.position, boat.yaw, RIB_HULL, isWaterAt)) {
      // Push boat smoothly off seawall/land back into open water
      for (const rad of [3, 6, 11, 18]) {
        let fixed = false;
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          const tx = boat.position.x + Math.cos(ang) * rad;
          const tz = boat.position.z + Math.sin(ang) * rad;
          if (isHullInWater({ x: tx, z: tz }, boat.yaw, RIB_HULL, isWaterAt)) {
            boat.position.x = tx;
            boat.position.z = tz;
            boat.speed *= -0.3;
            fixed = true;
            break;
          }
        }
        if (fixed) break;
      }
    }
  }

  public resolveVehicleCollisions(taxi: YellowTaxi) {
    const r = 1.95;
    taxi.position.x = THREE.MathUtils.clamp(taxi.position.x, -5600, 5600);
    taxi.position.z = THREE.MathUtils.clamp(taxi.position.z, -5600, 5600);
    if (isWaterAt(taxi.position.x, taxi.position.z)) {
      const safe = pushOutOfWater(taxi.position.x, taxi.position.z);
      taxi.position.x = safe.x;
      taxi.position.z = safe.z;
      taxi.speed *= -0.35;
    }

    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (c.maxY <= taxi.position.y + 0.35) continue;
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

      for (const ob of this.obstacleColliders) {
        if (ob.maxY !== undefined && ob.maxY <= taxi.position.y + 0.25) continue;
        const minDist = r + ob.radius;
        const dx = taxi.position.x - ob.x;
        const dz = taxi.position.z - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < minDist) {
          const nx = d > 1e-4 ? dx / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          taxi.position.x = ob.x + nx * minDist;
          taxi.position.z = ob.z + nz * minDist;
          taxi.speed *= 0.45;
        }
      }
    }

    this.tileStreamer?.resolveSolidWallCollisions(taxi.position, taxi.position.y, r, 2);
  }
}
