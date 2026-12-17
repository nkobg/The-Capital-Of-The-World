import { districtSpawn, travelBounds } from './worldTravel';
import * as THREE from 'three';
import {
  AssetPackOptions,
  DEFAULT_ASSET_PACK_OPTIONS,
} from '../assets-pack/istanbulAssetPack';
import {
  AVATAR_CONFIG,
  DEFAULT_GRAPHICS_CONFIG,
  GpsCoordinate,
  GraphicsConfig,
  MAP_CONFIG,
  MemoryGalleryPayload,
  MissionDefinition,
  MISSIONS,
} from '../config/gameConfig';
import {
  alignTaxiToTerrain,
  AmbientIstanbulLife,
  applyBoatHydrodynamics,
  CabinRibBoat,
  SimitCart,
  StrayCat,
  YellowTaxi,
} from './ambientLife';
import { gameAudio } from './audioSynth';
import { CharacterRig } from './avatarSystem';
import {
  buildIstanbulWorldMesh,
  exactGroundHeightAt,
  groundHeightAt,
  IstanbulMapData,
  isWaterAt,
  latLngToWorld,
  loadIstanbulMapData,
  ObstacleCollider,
  pushOutOfWater,
  sampleTerrainNormalAt,
  sampleWaterCurrentAt,
  signedShoreDistanceAt,
  surfaceKindAt,
  worldToLatLng,
} from './istanbulMap';
import { getBlueprintMaskTexture } from './istanbulRealGeo';
import { Map3mfTileStreamer } from './map3mfLoader';
import {
  createIstanbulGraphicsPipeline,
  GraphicsPipeline,
  sampleOceanWaveHeight,
} from './rendererPipeline';

export type GameMode = 'title' | 'playing' | 'paused';

export interface HudSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  partnerX: number;
  partnerZ: number;
  lat: number;
  lng: number;
  inTaxi: boolean;
  inBoat?: boolean;
  inFerry?: boolean;
  ferryPier?: { name: string; x: number; z: number; yaw: number };
  isSwimming?: boolean;
  speedKmh: number;
  activeMission: MissionDefinition | null;
  activeMissionIndex: number;
  completedMissionIds: string[];
  waypointX: number;
  waypointZ: number;
  waypointDistanceM: number;
  promptLabel: string | null;
  mapSource: 'curated-geojson' | 'osm-overpass';
  districtName: string;
  osmBuildingCount: number;
  osmRoadCount: number;
  osmParkCount: number;
  osmTreeCount: number;
  liraBalance: number;
  simitCount: number;
  taxis: Array<{ x: number; z: number }>;
  boats?: Array<{ x: number; z: number }>;
}

export interface MissionBannerEvent {
  type: 'started' | 'passed';
  title: string;
  subtitle: string;
}

export interface DialogueState {
  speaker: string;
  text: string;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMapDataReady: (data: IstanbulMapData) => void;
  onMissionBanner: (banner: MissionBannerEvent | null) => void;
  onDialogueChange: (dialogue: DialogueState | null) => void;
  onOpenMemoryGallery: (memory: MemoryGalleryPayload) => void;
  onStatusToast: (msg: string) => void;
  onWebGLContextLost: (lost: boolean) => void;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _camIdeal = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _waterCurrent = { x: 0, z: 0 };
const _terrainNorm = new THREE.Vector3();

export class IstanbulGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pipeline: GraphicsPipeline;
  private clock = new THREE.Clock();

  private mapData: IstanbulMapData | null = null;
  private worldGroup: THREE.Group | null = null;
  private tileStreamer: Map3mfTileStreamer | null = null;
  private ambientLife: AmbientIstanbulLife | null = null;

  private playerRig: CharacterRig;
  private partnerRig: CharacterRig;
  private playerPos = new THREE.Vector3(38, 1.45, 224);
  private playerYaw = Math.PI * 0.85; // facing NW toward Galata Tower
  private partnerPos = new THREE.Vector3(36, 1.45, 226);
  private partnerYaw = Math.PI * 0.85;

  private currentTaxi: YellowTaxi | null = null;
  private currentBoat: CabinRibBoat | null = null;
  private playerSwimming = false;
  private startleToastCooldown = 0;
  private mode: GameMode = 'title';
  private graphicsConfig: GraphicsConfig = { ...DEFAULT_GRAPHICS_CONFIG };
  private assetPackOptions: AssetPackOptions = { ...DEFAULT_ASSET_PACK_OPTIONS };
  private currentCenter: GpsCoordinate = { ...MAP_CONFIG.center };
  private currentDistrictName = MAP_CONFIG.districtName;

  // Waypoint 3D glowing beacon
  private beaconGroup = new THREE.Group();
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;

  // Mission & cutscene state
  private activeMissionIndex = 0;
  private completedMissionIds = new Set<string>();
  private dialogueQueue: Array<{ speaker: string; text: string; remaining: number }> = [];
  private activeMissionForGallery: MissionDefinition | null = null;

  // Input state
  private heldKeys = new Set<string>();
  private virtualMove = { x: 0, y: 0 };
  private virtualSprint = false;
  private snapCamera = true;
  private limits = travelBounds(undefined, MAP_CONFIG.center);
  private camYaw = Math.PI * 0.85;
  private camPitch = 0.16;
  private camDistance = 4.35;
  private liraBalance = 250;
  private simitCount = 0;
  private isDraggingCam = false;
  private lastPointer = { x: 0, y: 0 };

  private frameId = 0;
  private hudTimer = 0;
  private avgFrameMs = 16.7;
  private adaptiveCheckTimer = 0;
  private lastAdaptiveTier: 'high' | 'balanced' | 'fast' = 'high';
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      56,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.2,
      6800,
    );

    this.pipeline = createIstanbulGraphicsPipeline(
      container,
      this.scene,
      this.camera,
      this.graphicsConfig,
    );

    // Build Player & Partner avatars
    this.playerRig = new CharacterRig(AVATAR_CONFIG.player, (msg) =>
      this.callbacks.onStatusToast(msg),
    );
    this.partnerRig = new CharacterRig(AVATAR_CONFIG.partner, (msg) =>
      this.callbacks.onStatusToast(msg),
    );
    this.scene.add(this.playerRig.root);
    this.scene.add(this.partnerRig.root);

    // Build subtle non-glowing architectural brass GPS Waypoint Ring
    const ringGeo = new THREE.TorusGeometry(2.2, 0.12, 12, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#d9a43c',
      roughness: 0.35,
      metalness: 0.78,
    });
    this.beaconRing = new THREE.Mesh(ringGeo, ringMat);

    const beamGeo = new THREE.ConeGeometry(0.45, 1.4, 8);
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#d9a43c',
      roughness: 0.3,
      metalness: 0.85,
    });
    this.beaconBeam = new THREE.Mesh(beamGeo, beamMat);
    this.beaconBeam.rotation.x = Math.PI;
    this.beaconBeam.position.y = 2.4;
    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.scene.add(this.beaconGroup);

    this.attachEvents();
    this.initWorld();

    if (!this.pipeline.isSoftwareGl) {
      this.pipeline.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private async initWorld() {
    await this.loadDistrictAt(this.currentCenter, this.currentDistrictName, false);
  }

  private disposeGroupResources(group: THREE.Object3D) {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          m.dispose();
        }
      }
    });
  }

  private clearWorldObjects() {
    if (this.currentTaxi) {
      this.currentTaxi.occupiedByPlayer = false;
      this.currentTaxi = null;
      gameAudio.stopEngineLoop();
    }
    if (this.currentBoat) {
      this.currentBoat.occupiedByPlayer = false;
      this.currentBoat = null;
      gameAudio.stopEngineLoop();
    }
    this.playerSwimming = false;

    this.tileStreamer = null;

    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      const customDispose = this.worldGroup.userData.disposeAssetPack as (() => void) | undefined;
      customDispose?.();
      this.disposeGroupResources(this.worldGroup);
      this.worldGroup = null;
    }
    if (this.ambientLife) {
      this.scene.remove(this.ambientLife.root);
      this.ambientLife.disposeAssets();
      this.disposeGroupResources(this.ambientLife.root);
      this.ambientLife = null;
    }
  }

  public updateAssetPackOptions(opts: AssetPackOptions) {
    this.assetPackOptions = { ...opts };
    if (!this.mapData) return;

    this.clearWorldObjects();
    this.worldGroup = buildIstanbulWorldMesh(
      this.mapData,
      this.pipeline.renderer,
      this.assetPackOptions,
    );
    this.tileStreamer =
      (this.worldGroup.userData.tileStreamer as Map3mfTileStreamer | undefined) ?? null;
    if (this.worldGroup.userData.shoreSdfTexture instanceof THREE.DataTexture) {
      const extent = (this.worldGroup.userData.shoreHalfExtent as number | undefined) ?? 950;
      this.pipeline.setShoreSdfTexture(this.worldGroup.userData.shoreSdfTexture, extent);
    }
    this.syncBlueprintWaterUniforms();
    this.scene.add(this.worldGroup);
    if (this.tileStreamer) {
      void this.tileStreamer.preloadAround(this.playerPos.x, this.playerPos.z, 2600);
    }

    this.ambientLife = new AmbientIstanbulLife(
      this.mapData,
      this.assetPackOptions,
      this.tileStreamer,
    );
    this.scene.add(this.ambientLife.root);
    this.callbacks.onStatusToast('Updated Istanbul Asset Pack props & materials');
  }

  public async loadDistrictAt(
    center: GpsCoordinate,
    districtName: string,
    forceRefresh = false,
  ): Promise<void> {

    // When playing on the continuous 12.5 km TerraPrinter 3MF world, travel directly to the district!
    if (this.worldGroup && this.mapData?.is3mfWorld && !forceRefresh) {
      this.ambientLife?.ferryTransport?.cancelRide();
      this.currentDistrictName = districtName;
      const destWorld = districtSpawn(center, this.currentCenter, true);
      const safeDest = pushOutOfWater(destWorld.x, destWorld.z);
      this.callbacks.onStatusToast(`Streaming Istanbul city chunks for ${districtName}...`);
      if (this.tileStreamer) {
        await this.tileStreamer.preloadAround(safeDest.x, safeDest.z, 640);
      }
      if (this.disposed) return;

      if (this.currentTaxi) {
        this.currentTaxi.occupiedByPlayer = false;
        this.currentTaxi = null;
        gameAudio.stopEngineLoop();
      }
      if (this.currentBoat) {
        this.currentBoat.occupiedByPlayer = false;
        this.currentBoat = null;
        gameAudio.stopEngineLoop();
      }
      this.playerSwimming = false;
      this.playerPos.set(safeDest.x, exactGroundHeightAt(safeDest.x, safeDest.z), safeDest.z);
      this.resolveFootCollisions(this.playerPos, false);
      this.playerPos.y = exactGroundHeightAt(this.playerPos.x, this.playerPos.z);
      this.partnerPos.set(
        this.playerPos.x - 2.2,
        exactGroundHeightAt(this.playerPos.x - 2.2, this.playerPos.z + 1.2),
        this.playerPos.z + 1.2,
      );
      this.snapCamera = true;
      this.playerRig.root.position.copy(this.playerPos);
      this.partnerRig.root.position.copy(this.partnerPos);
      this.syncMissionBeacon();
      this.pushHudSnapshot();
      this.callbacks.onStatusToast(`Arrived at ${districtName}`);
      return;
    }

    this.callbacks.onStatusToast(
      `Loading ${districtName} blueprint terrain & architecture...`,
    );
    const data = await loadIstanbulMapData(center, forceRefresh);
    if (this.disposed) return;

    this.clearWorldObjects();

    this.currentCenter = { ...data.center };
    this.currentDistrictName = districtName;
    this.mapData = data;
    this.worldGroup = buildIstanbulWorldMesh(
      data,
      this.pipeline.renderer,
      this.assetPackOptions,
    );
    this.tileStreamer =
      (this.worldGroup.userData.tileStreamer as Map3mfTileStreamer | undefined) ?? null;
    if (this.worldGroup.userData.shoreSdfTexture instanceof THREE.DataTexture) {
      const extent = (this.worldGroup.userData.shoreHalfExtent as number | undefined) ?? 950;
      this.pipeline.setShoreSdfTexture(this.worldGroup.userData.shoreSdfTexture, extent);
    }
    this.syncBlueprintWaterUniforms();
    this.scene.add(this.worldGroup);

    this.limits = travelBounds(data.terraManifest?.bounds, this.currentCenter);
    const startWorld = districtSpawn(center, this.currentCenter, !!data.is3mfWorld);
    const safeStart = pushOutOfWater(startWorld.x, startWorld.z);

    if (this.tileStreamer) {
      await this.tileStreamer.preloadAround(safeStart.x, safeStart.z, 640);
      if (this.disposed) return;
    }

    this.ambientLife = new AmbientIstanbulLife(data, this.assetPackOptions, this.tileStreamer);
    this.scene.add(this.ambientLife.root);

    this.playerPos.set(
      safeStart.x,
      exactGroundHeightAt(safeStart.x, safeStart.z),
      safeStart.z,
    );
    this.resolveFootCollisions(this.playerPos);
    this.playerPos.y = exactGroundHeightAt(this.playerPos.x, this.playerPos.z);

    this.partnerPos.set(
      this.playerPos.x - 2.2,
      exactGroundHeightAt(this.playerPos.x - 2.2, this.playerPos.z + 1.2),
      this.playerPos.z + 1.2,
    );
    this.snapCamera = true;
    this.playerRig.root.position.copy(this.playerPos);
    this.partnerRig.root.position.copy(this.partnerPos);

    this.syncMissionBeacon();
    this.callbacks.onMapDataReady(data);
    this.pushHudSnapshot();

    if (data.is3mfWorld && data.terraManifest) {
      this.callbacks.onStatusToast(
        'The Capital Of The World · Blueprint Terrain & Landmarks Ready',
      );
    } else if (data.source === 'osm-overpass') {
      this.callbacks.onStatusToast(
        `OSM Live: ${data.buildings.length} structures & ${data.roads.length} streets loaded`,
      );
    } else {
      this.callbacks.onStatusToast(`Loaded ${districtName} architectural district`);
    }
  }

  private syncBlueprintWaterUniforms() {
    const manifest = this.mapData?.terraManifest;
    const bpTex = getBlueprintMaskTexture();
    if (!manifest || !bpTex) return;
    const sw = latLngToWorld(
      { lat: manifest.bounds.minLat, lng: manifest.bounds.minLng },
      manifest.origin,
    );
    const ne = latLngToWorld(
      { lat: manifest.bounds.maxLat, lng: manifest.bounds.maxLng },
      manifest.origin,
    );
    this.pipeline.setBlueprintWaterMask(bpTex, {
      minX: Math.min(sw.x, ne.x),
      maxX: Math.max(sw.x, ne.x),
      minZ: Math.min(sw.z, ne.z),
      maxZ: Math.max(sw.z, ne.z),
    });
  }

  private attachEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);

    const dom = this.pipeline.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onWebGLContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onWebGLContextLost(false);
  };

  private onResize = () => {
    this.pipeline.resize(
      this.container.clientWidth,
      this.container.clientHeight,
      this.camera,
    );
  };

  private onWindowBlur = () => {
    this.heldKeys.clear();
    this.isDraggingCam = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    if (e.button === 0 || e.button === 2) {
      this.isDraggingCam = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam || this.mode !== 'playing') return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.orbitCamera(-dx * 0.0055, dy * 0.0045);
  };

  private onPointerUp = () => {
    this.isDraggingCam = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'playing') return;
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.005, 4.2, 16);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    if (!e.repeat) {
      if (this.mode === 'playing') {
        if (code === 'KeyE') this.handleToggleTaxi();
        else if (code === 'Space') {
          e.preventDefault();
          this.handleInteract();
        } else if (code === 'KeyH') {
          if (this.currentTaxi) {
            gameAudio.playTaxiHorn();
            this.notifyCatDisturbance(
              this.currentTaxi.position.x,
              this.currentTaxi.position.z,
              18,
            );
          } else if (this.currentBoat) {
            gameAudio.playBoatHorn();
            this.notifyCatDisturbance(
              this.currentBoat.position.x,
              this.currentBoat.position.z,
              24,
            );
          }
        }
      }
    }
    this.heldKeys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  public orbitCamera(deltaYaw: number, deltaPitch: number) {
    this.camYaw += deltaYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaPitch, 0.08, 1.05);
  }

  public setVirtualInput(x: number, y: number, sprint: boolean) {
    this.virtualMove.x = x;
    this.virtualMove.y = y;
    this.virtualSprint = sprint;
  }

  public setMode(mode: GameMode) {
    if (this.mode === 'title' && mode === 'playing') this.snapCamera = true;
    this.mode = mode;
    if (mode === 'playing') {
      gameAudio.unlock();
      if (this.activeMissionIndex === 0 && !this.completedMissionIds.has(MISSIONS[0].id)) {
        this.triggerBanner('started', MISSIONS[0].title, MISSIONS[0].subtitle);
        gameAudio.playMissionStart();
      }
    } else {
      gameAudio.stopEngineLoop();
    }
  }

  public updateGraphicsConfig(cfg: GraphicsConfig) {
    this.graphicsConfig = { ...cfg };
    this.pipeline.applyConfig(cfg);
  }

  public updateAvatarFace(who: 'player' | 'partner', url: string) {
    const rig = who === 'player' ? this.playerRig : this.partnerRig;
    rig.setFaceTexture(url);
  }

  public updateAvatarGlb(who: 'player' | 'partner', url: string) {
    const rig = who === 'player' ? this.playerRig : this.partnerRig;
    return rig.loadGlbModel(url);
  }

  public selectMission(index: number) {
    if (index < 0 || index >= MISSIONS.length) return;
    this.activeMissionIndex = index;
    this.syncMissionBeacon();
    const m = MISSIONS[index];
    this.triggerBanner('started', m.title, m.subtitle);
    gameAudio.playMissionStart();
    this.pushHudSnapshot();
  }

  public async teleportToWorldPoint(x: number, z: number, label?: string, lookYaw?: number) {
    this.ambientLife?.ferryTransport?.cancelRide();
    const cx = THREE.MathUtils.clamp(x, this.limits.minX, this.limits.maxX);
    const cz = THREE.MathUtils.clamp(z, this.limits.minZ, this.limits.maxZ);

    if (this.currentTaxi) {
      this.currentTaxi.occupiedByPlayer = false;
      this.currentTaxi = null;
      gameAudio.stopEngineLoop();
    }
    if (this.currentBoat) {
      this.currentBoat.occupiedByPlayer = false;
      this.currentBoat = null;
      gameAudio.stopEngineLoop();
    }

    if (this.tileStreamer) {
      await this.tileStreamer.preloadAround(cx, cz, 2400);
      if (this.disposed) return;
    }

    if (lookYaw !== undefined) this.camYaw = this.playerYaw = lookYaw;
    const waterSpot = isWaterAt(cx, cz);
    if (waterSpot) {
      this.playerSwimming = true;
      this.playerPos.set(cx, -0.78, cz);
      this.partnerPos.set(cx - 1.8, -0.74, cz + 1.2);
    } else {
      this.playerSwimming = false;
      const startY = exactGroundHeightAt(cx, cz);
      this.playerPos.set(cx, startY, cz);
      this.resolveFootCollisions(this.playerPos, false);
      this.playerPos.y = exactGroundHeightAt(this.playerPos.x, this.playerPos.z);
      this.partnerPos.set(
        this.playerPos.x - 2.0,
        exactGroundHeightAt(this.playerPos.x - 2.0, this.playerPos.z + 1.2),
        this.playerPos.z + 1.2,
      );
    }

    this.snapCamera = true;
    this.playerRig.root.position.copy(this.playerPos);
    this.partnerRig.root.position.copy(this.partnerPos);
    this.pushHudSnapshot();
    this.callbacks.onStatusToast(label ? `Fast traveled to ${label}` : 'Fast traveled on Istanbul map');
  }

  private syncMissionBeacon() {
    const mission = MISSIONS[this.activeMissionIndex];
    const isKarakoy =
      Math.hypot(this.currentCenter.lat - 41.0256, this.currentCenter.lng - 28.9744) < 0.025;
    if (!mission || (!isKarakoy && !this.mapData?.is3mfWorld)) {
      this.beaconGroup.visible = false;
      return;
    }
    const wp = latLngToWorld(mission.waypoint, this.currentCenter);
    const y = exactGroundHeightAt(wp.x, wp.z);
    this.beaconGroup.position.set(wp.x, y, wp.z);
    this.beaconGroup.visible = true;
  }

  public handleToggleTaxi() {
    if (this.mode !== 'playing' || !this.ambientLife) return;

    const ferry = this.ambientLife.ferryTransport;
    if (ferry?.isAboard) {
      const shore = ferry.disembark();
      if (!shore) {
        this.callbacks.onStatusToast(`Next stop: ${ferry.destination} · Wait for the pier`);
        return;
      }
      this.playerPos.set(shore.x, exactGroundHeightAt(shore.x, shore.z), shore.z);
      this.resolveFootCollisions(this.playerPos);
      this.playerPos.y = exactGroundHeightAt(this.playerPos.x, this.playerPos.z);
      this.partnerPos.copy(this.playerPos);
      this.playerSwimming = false;
      this.snapCamera = true;
      this.currentDistrictName = ferry.docks[ferry.dockIndex].name;
      this.callbacks.onStatusToast(`Welcome to ${this.currentDistrictName}`);
      this.pushHudSnapshot();
      return;
    }
    if (!this.currentTaxi && !this.currentBoat && !this.playerSwimming &&
        ferry?.tryBoard(this.playerPos.x, this.playerPos.z)) {
      this.camYaw = ferry.pose.yaw + 0.85;
      this.snapCamera = true;
      this.callbacks.onStatusToast(`Paşabahçe · Next stop: ${ferry.destination}`);
      this.pushHudSnapshot();
      return;
    }

    // 1. Disembark Cabin RIB boat if piloting
    if (this.currentBoat) {
      const portX = this.currentBoat.position.x - Math.cos(this.currentBoat.yaw) * 3.1;
      const portZ = this.currentBoat.position.z + Math.sin(this.currentBoat.yaw) * 3.1;
      this.currentBoat.occupiedByPlayer = false;
      this.currentBoat = null;
      gameAudio.stopEngineLoop();

      const shoreDist = signedShoreDistanceAt(portX, portZ);
      if (shoreDist > -7.5) {
        const safeDry = pushOutOfWater(portX, portZ);
        this.playerSwimming = false;
        this.playerPos.set(safeDry.x, groundHeightAt(safeDry.x, safeDry.z), safeDry.z);
        this.resolveFootCollisions(this.playerPos, false);
        this.partnerPos.set(
          this.playerPos.x + 1.4,
          groundHeightAt(this.playerPos.x + 1.4, this.playerPos.z + 1.0),
          this.playerPos.z + 1.0,
        );
        this.callbacks.onStatusToast('Stepped ashore from Cabin RIB');
      } else {
        this.playerSwimming = true;
        this.playerPos.set(portX, -0.78, portZ);
        this.partnerPos.set(portX - 1.6, -0.75, portZ + 1.3);
        this.callbacks.onStatusToast('Dived into Bosphorus · Shift Sprint Swim · Space Climb Seawall');
      }
      this.pushHudSnapshot();
      return;
    }

    // 2. Exit Istanbul Taxi
    if (this.currentTaxi) {
      const exitX = this.currentTaxi.position.x - Math.cos(this.currentTaxi.yaw) * 2.3;
      const exitZ = this.currentTaxi.position.z + Math.sin(this.currentTaxi.yaw) * 2.3;
      this.currentTaxi.occupiedByPlayer = false;
      this.currentTaxi = null;
      gameAudio.stopEngineLoop();
      this.playerSwimming = isWaterAt(exitX, exitZ);
      this.playerPos.set(
        exitX,
        this.playerSwimming ? -0.78 : groundHeightAt(exitX, exitZ),
        exitZ,
      );
      this.partnerPos.set(exitX + 1.5, groundHeightAt(exitX + 1.5, exitZ + 1.2), exitZ + 1.2);
      this.callbacks.onStatusToast('Exited Istanbul Taxi');
      this.pushHudSnapshot();
      return;
    }

    // 3. Board nearest Cabin RIB boat (from land, quay, or water) OR nearest Yellow Taxi
    const nearBoat = this.findNearestBoat(6.8);
    const nearTaxi = this.playerSwimming ? null : this.findNearestTaxi(5.8);

    const boatDist = nearBoat
      ? Math.hypot(nearBoat.position.x - this.playerPos.x, nearBoat.position.z - this.playerPos.z)
      : Infinity;
    const taxiDist = nearTaxi
      ? Math.hypot(nearTaxi.position.x - this.playerPos.x, nearTaxi.position.z - this.playerPos.z)
      : Infinity;

    if (nearBoat && boatDist <= taxiDist) {
      nearBoat.isAi = false;
      nearBoat.occupiedByPlayer = true;
      this.currentBoat = nearBoat;
      this.playerSwimming = false;
      gameAudio.playBoatHorn();
      this.callbacks.onStatusToast('Piloting Cabin RIB · WASD Helm · Shift Boost · H Horn · E Disembark');
      this.pushHudSnapshot();
      return;
    }

    if (nearTaxi) {
      nearTaxi.isNpc = false;
      nearTaxi.occupiedByPlayer = true;
      this.currentTaxi = nearTaxi;
      this.playerSwimming = false;
      gameAudio.playTaxiHorn();
      this.callbacks.onStatusToast('Driving Istanbul Taksi · WASD Drive · H Horn · E Exit');
      this.pushHudSnapshot();
    }
  }

  public handleInteract() {
    if (this.mode !== 'playing') return;

    // 1. Advance dialogue if active
    if (this.dialogueQueue.length > 0) {
      this.dialogueQueue.shift();
      if (this.dialogueQueue.length > 0) {
        const next = this.dialogueQueue[0];
        this.callbacks.onDialogueChange({ speaker: next.speaker, text: next.text });
      } else {
        this.callbacks.onDialogueChange(null);
        this.finishMissionCutscene();
      }
      return;
    }

    if (this.ambientLife?.ferryTransport?.isAboard) return;

    // 1b. Seawall / Pier Climb-Out when swimming close to dry land
    if (this.playerSwimming) {
      const shoreDist = signedShoreDistanceAt(this.playerPos.x, this.playerPos.z);
      if (shoreDist > -3.8) {
        const safe = pushOutOfWater(this.playerPos.x, this.playerPos.z);
        this.playerPos.set(safe.x, groundHeightAt(safe.x, safe.z), safe.z);
        this.resolveFootCollisions(this.playerPos, false);
        this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);
        this.playerSwimming = false;
        this.partnerPos.set(
          this.playerPos.x - 1.5,
          groundHeightAt(this.playerPos.x - 1.5, this.playerPos.z + 1.1),
          this.playerPos.z + 1.1,
        );
        gameAudio.playFootstep(0.5, 4, false);
        this.callbacks.onStatusToast('Climbed onto Karaköy quay');
        this.pushHudSnapshot();
        return;
      }
    }

    // 2. Buy a crispy sesame Simit at nearby Simit Cart
    const nearCart = this.findNearestSimitCart(4.2);
    if (nearCart) {
      if (this.liraBalance >= 15) {
        this.liraBalance -= 15;
        this.simitCount += 1;
        gameAudio.playMissionStart();
        this.callbacks.onStatusToast('Bought warm sesame Simit (-₺15)');
        this.pushHudSnapshot();
      } else {
        this.callbacks.onStatusToast('Not enough Lira for a Simit');
      }
      // Also trigger Mission 1 if standing at the pier cart
      const mission = MISSIONS[this.activeMissionIndex];
      if (mission && this.beaconGroup.visible) {
        const wp = latLngToWorld(mission.waypoint, this.currentCenter);
        if (Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z) <= mission.triggerRadiusMeters + 6) {
          this.beginMissionCutscene(mission);
        }
      }
      return;
    }

    // 3. Pet nearby stray Istanbul cat
    const nearCat = this.findNearestCat(3.8);
    if (nearCat && this.ambientLife) {
      this.ambientLife.triggerCatPet(nearCat);
      gameAudio.playCatMeow();
      this.callbacks.onStatusToast(`Purring ${nearCat.coatLabel} appreciates the pets!`);
      return;
    }

    // 4. Trigger waypoint manually if close
    const mission = MISSIONS[this.activeMissionIndex];
    if (mission && this.beaconGroup.visible) {
      const wp = latLngToWorld(mission.waypoint, this.currentCenter);
      const dist = Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z);
      if (dist <= mission.triggerRadiusMeters + 4) {
        this.beginMissionCutscene(mission);
      }
    }
  }

  private notifyCatDisturbance(x: number, z: number, radiusM: number) {
    if (!this.ambientLife) return;
    const woke = this.ambientLife.notifyDisturbance(x, z, radiusM);
    if (woke && this.startleToastCooldown <= 0) {
      this.startleToastCooldown = 4.0;
      gameAudio.playCatMeow();
      this.callbacks.onStatusToast('Startled a sleeping quay cat!');
    }
  }

  private findNearestSimitCart(maxDist: number): SimitCart | null {
    if (!this.ambientLife) return null;
    let best: SimitCart | null = null;
    let bestD = maxDist;
    for (const c of this.ambientLife.simitCarts) {
      const d = Math.hypot(c.position.x - this.playerPos.x, c.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private findNearestBoat(maxDist: number): CabinRibBoat | null {
    if (!this.ambientLife) return null;
    let best: CabinRibBoat | null = null;
    let bestD = maxDist;
    for (const b of this.ambientLife.ribBoats) {
      const d = Math.hypot(b.position.x - this.playerPos.x, b.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private findNearestTaxi(maxDist: number): YellowTaxi | null {
    if (!this.ambientLife) return null;
    let best: YellowTaxi | null = null;
    let bestD = maxDist;
    for (const t of this.ambientLife.taxis) {
      const d = Math.hypot(t.position.x - this.playerPos.x, t.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private findNearestCat(maxDist: number): StrayCat | null {
    if (!this.ambientLife) return null;
    let best: StrayCat | null = null;
    let bestD = maxDist;
    for (const c of this.ambientLife.cats) {
      const d = Math.hypot(c.position.x - this.playerPos.x, c.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private beginMissionCutscene(mission: MissionDefinition) {
    if (this.activeMissionForGallery?.id === mission.id) return;
    this.activeMissionForGallery = mission;

    if (mission.dialogue.length > 0) {
      this.dialogueQueue = mission.dialogue.map((d) => ({
        speaker: d.speaker,
        text: d.text,
        remaining: d.durationSec,
      }));
      this.callbacks.onDialogueChange({
        speaker: this.dialogueQueue[0].speaker,
        text: this.dialogueQueue[0].text,
      });
    } else {
      this.finishMissionCutscene();
    }
  }

  private finishMissionCutscene() {
    const mission = this.activeMissionForGallery;
    if (!mission) return;
    this.activeMissionForGallery = null;
    this.completedMissionIds.add(mission.id);

    gameAudio.playMissionPassed();
    this.triggerBanner('passed', mission.title, mission.rewardLabel);
    this.callbacks.onOpenMemoryGallery(mission.memoryGallery);

    // Advance to next mission automatically
    if (this.activeMissionIndex < MISSIONS.length - 1) {
      this.activeMissionIndex++;
      this.syncMissionBeacon();
    } else {
      this.beaconGroup.visible = false;
    }
    this.pushHudSnapshot();
  }

  private triggerBanner(type: 'started' | 'passed', title: string, subtitle: string) {
    this.callbacks.onMissionBanner({ type, title, subtitle });
    window.setTimeout(() => {
      this.callbacks.onMissionBanner(null);
    }, 3600);
  }

  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.pipeline.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const frameStart = performance.now();
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      this.stepSimulation(dt, elapsed);
      this.pipeline.renderFrame();

      if (!this.pipeline.isSoftwareGl) {
        const frameMs = performance.now() - frameStart;
        this.avgFrameMs = this.avgFrameMs * 0.92 + Math.min(60, frameMs) * 0.08;
        this.adaptiveCheckTimer += dt;
        if (this.adaptiveCheckTimer >= 1.8) {
          this.adaptiveCheckTimer = 0;
          const nextTier: 'high' | 'balanced' | 'fast' =
            this.avgFrameMs > 30
              ? 'fast'
              : this.avgFrameMs > 21
                ? 'balanced'
                : 'high';
          if (nextTier !== this.lastAdaptiveTier) {
            this.lastAdaptiveTier = nextTier;
            this.pipeline.setAdaptiveQuality(nextTier, this.graphicsConfig);
          }
        }
      }

      if (this.pipeline.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.pipeline.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private stepSimulation(dt: number, elapsed: number) {
    this.ambientLife?.update(dt, elapsed, this.playerPos.x, this.playerPos.z);
    this.pipeline.setWaterExclusionHulls(this.ambientLife?.getWaterExclusionHulls() ?? []);

    // Animate 3D Mission Waypoint Beacon
    if (this.beaconGroup.visible) {
      this.beaconRing.rotation.z = elapsed * 1.4;
      const pulse = 1 + Math.sin(elapsed * 3.2) * 0.1;
      this.beaconRing.scale.set(pulse, pulse, 1);
      this.beaconBeam.rotation.y = elapsed * 0.7;
    }

    // Dialogue auto-advance timer
    if (this.dialogueQueue.length > 0 && this.mode === 'playing') {
      this.dialogueQueue[0].remaining -= dt;
      if (this.dialogueQueue[0].remaining <= 0) {
        this.dialogueQueue.shift();
        if (this.dialogueQueue.length > 0) {
          this.callbacks.onDialogueChange({
            speaker: this.dialogueQueue[0].speaker,
            text: this.dialogueQueue[0].text,
          });
        } else {
          this.callbacks.onDialogueChange(null);
          this.finishMissionCutscene();
        }
      }
    }

    if (this.mode === 'title') {
      // Cinematic golden-hour aerial pan over Karaköy Pier & rebuilt Galata Tower on the 3MF world
      const orbit = elapsed * 0.11;
      const cx = 36 + Math.cos(orbit) * 115;
      const cz = 225 + Math.sin(orbit) * 70;
      this.camera.position.set(cx, 66 + Math.sin(elapsed * 0.25) * 5, cz);
      this.camera.lookAt(-16, 48, -4);
      this.tileStreamer?.updateFocus(0, 120);
      this.pipeline.updateAtmosphere(elapsed, 0, 120, 32);
      return;
    }

    if (this.startleToastCooldown > 0) {
      this.startleToastCooldown = Math.max(0, this.startleToastCooldown - dt);
    }

    const ride = this.ambientLife?.ferryTransport?.getPassengerPose();
    if (this.mode === 'playing') {
      if (ride) {
        this.playerPos.set(ride.x, ride.y, ride.z);
        this.partnerPos.copy(this.playerPos);
        this.playerYaw = ride.yaw;
        this.playerRig.updateAnimation(dt, 0, false, true);
        this.partnerRig.updateAnimation(dt, 0, false, true);
      } else if (this.currentBoat) {
        this.stepBoating(dt, elapsed);
      } else if (this.currentTaxi) {
        this.stepDriving(dt, elapsed);
      } else {
        this.stepOnFoot(dt, elapsed);
      }

      // Check active mission arrival
      const mission = MISSIONS[this.activeMissionIndex];
      if (
        !ride && mission &&
        this.beaconGroup.visible &&
        !this.completedMissionIds.has(mission.id) &&
        this.activeMissionForGallery?.id !== mission.id
      ) {
        const wp = latLngToWorld(mission.waypoint, this.currentCenter);
        const dist = Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z);
        if (dist <= mission.triggerRadiusMeters) {
          this.beginMissionCutscene(mission);
        }
      }
    }

    // Smoothly update third-person follow camera
    const targetFov = this.currentBoat
      ? 58 + Math.min(13, Math.abs(this.currentBoat.speed) * 0.45)
      : this.currentTaxi
        ? 58 + Math.min(12, Math.abs(this.currentTaxi.speed) * 0.45)
        : this.isSprinting()
          ? 60
          : 55;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const dist = ride ? this.camDistance + 41 : this.currentBoat
      ? this.camDistance + 5.2
      : this.currentTaxi
        ? this.camDistance + 3.6
        : this.camDistance;
    const heightOffset = ride ? 3 : this.currentBoat
      ? 2.15
      : this.currentTaxi
        ? 1.85
        : this.playerSwimming
          ? 1.05
          : 1.48;
    const shoulderOffset = ride || this.currentTaxi || this.currentBoat ? 0 : 0.42;
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);
    _camTarget.set(
      this.playerPos.x + rightX * shoulderOffset,
      this.playerPos.y + heightOffset,
      this.playerPos.z + rightZ * shoulderOffset,
    );

    const pitch = ride ? Math.max(0.21, this.camPitch) : this.camPitch;
    const horizDist = Math.cos(pitch) * dist;
    const vertDist = Math.sin(pitch) * dist;
    _camIdeal.set(
      _camTarget.x - Math.sin(this.camYaw) * horizDist,
      _camTarget.y + vertDist,
      _camTarget.z - Math.cos(this.camYaw) * horizDist,
    );

    // Keep camera safely above Karaköy sloped terrain
    const terrainFloor = groundHeightAt(_camIdeal.x, _camIdeal.z) + 1.2;
    if (_camIdeal.y < terrainFloor) _camIdeal.y = terrainFloor;

    const camAlpha = this.snapCamera ? 1 : 1 - Math.exp(-9.5 * dt);
    this.snapCamera = false;
    this.camera.position.lerp(_camIdeal, camAlpha);
    this.camera.lookAt(_camTarget);

    this.tileStreamer?.updateFocus(this.playerPos.x, this.playerPos.z);
    this.pipeline.updateAtmosphere(elapsed, this.playerPos.x, this.playerPos.z, this.playerPos.y);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.07) {
      this.hudTimer = 0;
      this.pushHudSnapshot();
    }
  }

  private isSprinting(): boolean {
    return (
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.virtualSprint
    );
  }

  private stepOnFoot(dt: number, elapsed = 0) {
    let inputX = this.virtualMove.x;
    let inputY = this.virtualMove.y;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inputX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inputX += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inputY += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inputY -= 1;

    const len = Math.hypot(inputX, inputY);
    const sprinting = this.isSprinting();
    const currentlyInWater = isWaterAt(this.playerPos.x, this.playerPos.z);
    if (currentlyInWater && !this.playerSwimming) {
      this.playerSwimming = true;
      this.callbacks.onStatusToast('Swimming in the Bosphorus · Shift Sprint · Space Climb Quay');
    } else if (!currentlyInWater && this.playerSwimming) {
      this.playerSwimming = false;
    }

    const moveSpeed =
      len > 0.08
        ? this.playerSwimming
          ? sprinting
            ? 4.4
            : 2.6
          : sprinting
            ? 8.8
            : 4.8
        : 0;

    if (len > 0.08) {
      const nx = inputX / Math.max(1, len);
      const ny = inputY / Math.max(1, len);

      // Forward & Right relative to camera yaw
      const fwdX = Math.sin(this.camYaw);
      const fwdZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);

      _moveDir.set(fwdX * ny + rightX * nx, 0, fwdZ * ny + rightZ * nx).normalize();

      const totalDist = moveSpeed * dt;
      const steps = Math.max(1, Math.ceil(totalDist / 0.3));
      const stepLen = totalDist / steps;
      for (let s = 0; s < steps; s++) {
        this.playerPos.x += _moveDir.x * stepLen;
        this.playerPos.z += _moveDir.z * stepLen;
        this.resolveFootCollisions(this.playerPos, true);
      }

      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * (this.playerSwimming ? 7 : 12));
    }

    this.playerSwimming = isWaterAt(this.playerPos.x, this.playerPos.z);
    if (this.playerSwimming) {
      // Bosphorus / Golden Horn surface current drift on swimmer
      sampleWaterCurrentAt(this.playerPos.x, this.playerPos.z, elapsed, _waterCurrent);
      this.playerPos.x += _waterCurrent.x * 0.72 * dt;
      this.playerPos.z += _waterCurrent.z * 0.72 * dt;
      this.resolveFootCollisions(this.playerPos, true);
      const waveY = sampleOceanWaveHeight(
        this.playerPos.x,
        this.playerPos.z,
        elapsed,
        signedShoreDistanceAt(this.playerPos.x, this.playerPos.z),
      );
      this.playerPos.y = waveY - 0.88;
      gameAudio.playSwimStroke(dt, moveSpeed, sprinting);
    } else {
      this.playerPos.y = exactGroundHeightAt(this.playerPos.x, this.playerPos.z);
      gameAudio.playFootstep(dt, moveSpeed, sprinting);
      if (sprinting && moveSpeed > 6.5) {
        this.notifyCatDisturbance(this.playerPos.x, this.playerPos.z, 5.4);
      }
    }

    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.updateAnimation(dt, moveSpeed, sprinting, false, this.playerSwimming);

    // Partner Companion AI: trails naturally beside/behind Player (walks on land, swims in Bosphorus)
    const offsetAngle = this.playerYaw - Math.PI * 0.72;
    const goalX = this.playerPos.x + Math.sin(offsetAngle) * 2.1;
    const goalZ = this.playerPos.z + Math.cos(offsetAngle) * 2.1;
    const dx = goalX - this.partnerPos.x;
    const dz = goalZ - this.partnerPos.z;
    const dist = Math.hypot(dx, dz);

    let partnerSpeed = 0;
    if (dist > 0.45) {
      const pWaterNow = isWaterAt(this.partnerPos.x, this.partnerPos.z);
      const maxP = pWaterNow ? 4.3 : 8.6;
      partnerSpeed = dist > 5 ? maxP : Math.min(pWaterNow ? 3.2 : 5.4, dist * 2.8);
      this.partnerPos.x += (dx / dist) * partnerSpeed * dt;
      this.partnerPos.z += (dz / dist) * partnerSpeed * dt;
      this.resolveFootCollisions(this.partnerPos, true);

      const pTargetYaw = Math.atan2(dx, dz);
      let diff = pTargetYaw - this.partnerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.partnerYaw += diff * Math.min(1, dt * 9);
    } else if (this.dialogueQueue.length > 0) {
      const lookYaw = Math.atan2(
        this.playerPos.x - this.partnerPos.x,
        this.playerPos.z - this.partnerPos.z,
      );
      this.partnerYaw = lookYaw;
    }

    const partnerSwimming = isWaterAt(this.partnerPos.x, this.partnerPos.z);
    if (partnerSwimming) {
      sampleWaterCurrentAt(this.partnerPos.x, this.partnerPos.z, elapsed, _waterCurrent);
      this.partnerPos.x += _waterCurrent.x * 0.58 * dt;
      this.partnerPos.z += _waterCurrent.z * 0.58 * dt;
      this.resolveFootCollisions(this.partnerPos, true);
      const pWaveY = sampleOceanWaveHeight(
        this.partnerPos.x,
        this.partnerPos.z,
        elapsed,
        signedShoreDistanceAt(this.partnerPos.x, this.partnerPos.z),
      );
      this.partnerPos.y = pWaveY - 0.84;
    } else {
      this.partnerPos.y = exactGroundHeightAt(this.partnerPos.x, this.partnerPos.z);
    }
    this.partnerRig.root.position.copy(this.partnerPos);
    this.partnerRig.root.rotation.y = this.partnerYaw;
    this.partnerRig.updateAnimation(dt, partnerSpeed, partnerSpeed > 6.5, false, partnerSwimming);
  }

  private stepBoating(dt: number, elapsed: number) {
    const boat = this.currentBoat;
    if (!boat || !this.ambientLife) return;

    let throttle = this.virtualMove.y;
    let steer = -this.virtualMove.x;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttle += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) throttle -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steer += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steer -= 1;

    throttle = THREE.MathUtils.clamp(throttle, -1, 1);
    steer = THREE.MathUtils.clamp(steer, -1, 1);

    const maxFwd = this.isSprinting() ? 25 : 18.5;
    if (throttle > 0.05) {
      boat.speed = Math.min(maxFwd, boat.speed + throttle * 14 * dt);
    } else if (throttle < -0.05) {
      boat.speed = Math.max(-7, boat.speed + throttle * 12 * dt);
    } else {
      boat.speed *= Math.exp(-1.25 * dt);
    }

    const turnFactor = THREE.MathUtils.clamp(Math.abs(boat.speed) / 4.5, 0.2, 1);
    const reverseSign = boat.speed >= -0.1 ? 1 : -1;
    boat.yaw += steer * turnFactor * reverseSign * 1.65 * dt;
    boat.steerAngle = THREE.MathUtils.damp(boat.steerAngle, steer, 7, dt);

    sampleWaterCurrentAt(boat.position.x, boat.position.z, elapsed, _waterCurrent);
    boat.position.x += (Math.sin(boat.yaw) * boat.speed + _waterCurrent.x * 0.72) * dt;
    boat.position.z += (Math.cos(boat.yaw) * boat.speed + _waterCurrent.z * 0.72) * dt;
    this.ambientLife.resolveBoatCollisions(boat);

    applyBoatHydrodynamics(boat, elapsed, dt, boat.steerAngle);

    if (!this.isDraggingCam) {
      let yawDiff = boat.yaw - this.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.camYaw += yawDiff * Math.min(1, dt * 2.1);
    }

    this.playerPos.copy(boat.position);
    this.playerYaw = boat.yaw;
    this.partnerPos.copy(boat.position);
    this.playerRig.updateAnimation(dt, 0, false, true);
    this.partnerRig.updateAnimation(dt, 0, false, true);

    gameAudio.updateEngineLoop(true, Math.abs(boat.speed) / maxFwd);
  }

  private stepDriving(dt: number, elapsed: number) {
    const taxi = this.currentTaxi;
    if (!taxi || !this.ambientLife) return;

    let throttle = this.virtualMove.y;
    let steer = -this.virtualMove.x;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttle += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) throttle -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steer += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steer -= 1;

    throttle = THREE.MathUtils.clamp(throttle, -1, 1);
    steer = THREE.MathUtils.clamp(steer, -1, 1);

    const surf = surfaceKindAt(taxi.position.x, taxi.position.z);
    const traction = surf === 'road' || surf === 'pier' ? 1.0 : surf === 'cobble' ? 0.92 : 0.78;
    sampleTerrainNormalAt(taxi.position.x, taxi.position.z, _terrainNorm);
    const slopeAssist = (_terrainNorm.x * Math.sin(taxi.yaw) + _terrainNorm.z * Math.cos(taxi.yaw)) * 5.2;

    const maxFwd = (this.isSprinting() ? 24 : 18.5) * traction;
    if (throttle > 0.05) {
      taxi.speed = Math.min(maxFwd, taxi.speed + (throttle * 16 * traction + slopeAssist * 0.5) * dt);
    } else if (throttle < -0.05) {
      taxi.speed = Math.max(-9, taxi.speed + (throttle * 18 * traction + slopeAssist * 0.5) * dt);
    } else {
      taxi.speed *= Math.exp(-(2.1 + (1 - traction) * 1.4) * dt);
      if (Math.abs(taxi.speed) > 0.35) {
        taxi.speed += slopeAssist * 0.32 * dt;
      }
    }

    const turnStrength = THREE.MathUtils.clamp(Math.abs(taxi.speed) / 6, 0, 1);
    const reverseSign = taxi.speed >= -0.1 ? 1 : -1;
    taxi.yaw += steer * turnStrength * reverseSign * 2.15 * traction * dt;
    taxi.steerAngle = THREE.MathUtils.damp(taxi.steerAngle, steer * 0.42, 12, dt);

    const driveDist = taxi.speed * dt;
    const driveSteps = Math.max(1, Math.ceil(Math.abs(driveDist) / 0.35));
    const driveStepLen = driveDist / driveSteps;
    for (let s = 0; s < driveSteps; s++) {
      taxi.position.x += Math.sin(taxi.yaw) * driveStepLen;
      taxi.position.z += Math.cos(taxi.yaw) * driveStepLen;
      this.ambientLife.resolveVehicleCollisions(taxi);
    }

    alignTaxiToTerrain(taxi, dt, elapsed);

    const wheelSpin = (taxi.speed * dt) / 0.34;
    for (const w of taxi.wheels) w.rotation.x += wheelSpin;
    for (const fp of taxi.frontWheelPivots) fp.rotation.y = taxi.steerAngle;

    if (Math.abs(taxi.speed) > 9.5) {
      this.notifyCatDisturbance(taxi.position.x, taxi.position.z, 10);
    }

    // Gentle chase camera auto-alignment behind taxi when user isn't manually dragging
    if (!this.isDraggingCam) {
      let yawDiff = taxi.yaw - this.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.camYaw += yawDiff * Math.min(1, dt * 2.4);
    }

    this.playerPos.copy(taxi.position);
    this.playerYaw = taxi.yaw;
    this.partnerPos.copy(taxi.position);
    this.playerRig.updateAnimation(dt, 0, false, true);
    this.partnerRig.updateAnimation(dt, 0, false, true);

    gameAudio.updateEngineLoop(true, taxi.speed / maxFwd);
  }

  private resolveFootCollisions(pos: THREE.Vector3, allowWater = false) {
    const r = 0.72;
    pos.x = THREE.MathUtils.clamp(pos.x, this.limits.minX, this.limits.maxX);
    pos.z = THREE.MathUtils.clamp(pos.z, this.limits.minZ, this.limits.maxZ);
    if (!allowWater && isWaterAt(pos.x, pos.z)) {
      const safe = pushOutOfWater(pos.x, pos.z);
      pos.x = safe.x;
      pos.z = safe.z;
    }

    const propColliders =
      (this.worldGroup?.userData.propColliders as ObstacleCollider[] | undefined) ?? [];
    const ambientObstacles = this.ambientLife?.obstacleColliders ?? [];

    for (let pass = 0; pass < 2; pass++) {
      if (this.mapData) {
        for (const c of this.mapData.colliders) {
          if (c.maxY <= pos.y + 0.35) continue;
          if (
            pos.x + r > c.minX &&
            pos.x - r < c.maxX &&
            pos.z + r > c.minZ &&
            pos.z - r < c.maxZ
          ) {
            const penLeft = pos.x + r - c.minX;
            const penRight = c.maxX - (pos.x - r);
            const penTop = pos.z + r - c.minZ;
            const penBot = c.maxZ - (pos.z - r);
            const minPen = Math.min(penLeft, penRight, penTop, penBot);
            if (minPen === penLeft) pos.x = c.minX - r;
            else if (minPen === penRight) pos.x = c.maxX + r;
            else if (minPen === penTop) pos.z = c.minZ - r;
            else pos.z = c.maxZ + r;
          }
        }
      }

      for (const ob of propColliders) {
        if (ob.maxY !== undefined && ob.maxY <= pos.y + 0.25) continue;
        const minDist = r + ob.radius;
        const dx = pos.x - ob.x;
        const dz = pos.z - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < minDist) {
          const nx = d > 1e-4 ? dx / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          pos.x = ob.x + nx * minDist;
          pos.z = ob.z + nz * minDist;
        }
      }

      for (const ob of ambientObstacles) {
        if (ob.maxY !== undefined && ob.maxY <= pos.y + 0.25) continue;
        const minDist = r + ob.radius;
        const dx = pos.x - ob.x;
        const dz = pos.z - ob.z;
        const d = Math.hypot(dx, dz);
        if (d < minDist) {
          const nx = d > 1e-4 ? dx / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          pos.x = ob.x + nx * minDist;
          pos.z = ob.z + nz * minDist;
        }
      }

      if (this.ambientLife) {
        for (const taxi of this.ambientLife.taxis) {
          if (taxi === this.currentTaxi) continue;
          const minDist = r + 1.55;
          const dx = pos.x - taxi.position.x;
          const dz = pos.z - taxi.position.z;
          const d = Math.hypot(dx, dz);
          if (d < minDist) {
            const nx = d > 1e-4 ? dx / d : 1;
            const nz = d > 1e-4 ? dz / d : 0;
            pos.x = taxi.position.x + nx * minDist;
            pos.z = taxi.position.z + nz * minDist;
          }
        }
      }
    }

    this.tileStreamer?.resolveSolidWallCollisions(pos, pos.y, r, 2);
  }

  private pushHudSnapshot() {
    const mission = MISSIONS[this.activeMissionIndex] ?? null;
    const wp = mission
      ? latLngToWorld(mission.waypoint, this.currentCenter)
      : { x: 0, z: 0 };
    const wpDist = mission
      ? Math.round(Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z))
      : 0;
    const gps = worldToLatLng(this.playerPos.x, this.playerPos.z, this.currentCenter);

    const ferry = this.ambientLife?.ferryTransport;
    const boarding = ferry?.boardingAt(this.playerPos.x, this.playerPos.z);
    const pier = ferry?.docks[ferry.state === 'docked' ? ferry.dockIndex : 1 - ferry.dockIndex];
    let promptLabel: string | null = null;
    if (this.dialogueQueue.length > 0) {
      promptLabel = 'Space · Next Line';
    } else if (ferry?.isAboard) {
      promptLabel = ferry.state === 'docked'
        ? `E · Step ashore at ${ferry.docks[ferry.dockIndex].name} · ${Math.ceil(ferry.departureIn)}s`
        : `Paşabahçe · Next stop: ${ferry.destination}`;
    } else if (this.currentBoat) {
      promptLabel = 'E · Disembark Boat   H · Horn';
    } else if (this.currentTaxi) {
      promptLabel = 'E · Exit Taxi   H · Horn';
    } else {
      const nearBoat = this.findNearestBoat(6.8);
      if (this.playerSwimming) {
        const shoreDist = signedShoreDistanceAt(this.playerPos.x, this.playerPos.z);
        if (nearBoat) promptLabel = 'E · Climb Aboard Cabin RIB';
        else if (shoreDist > -3.8) promptLabel = 'Space · Climb Seawall onto Quay';
        else promptLabel = 'Shift · Sprint Swim';
      } else {
        const nearTaxi = this.findNearestTaxi(5.8);
        const nearCart = this.findNearestSimitCart(4.2);
        const nearCat = this.findNearestCat(3.8);
        if (boarding) {
          promptLabel = `E · Ferry to ${boarding.destination} · ${Math.ceil(boarding.departureIn)}s`;
        } else if (nearBoat && (!nearTaxi || Math.hypot(nearBoat.position.x - this.playerPos.x, nearBoat.position.z - this.playerPos.z) < Math.hypot(nearTaxi.position.x - this.playerPos.x, nearTaxi.position.z - this.playerPos.z))) {
          promptLabel = 'E · Board Cabin RIB Boat';
        } else if (nearTaxi) promptLabel = 'E · Drive Istanbul Taxi';
        else if (nearCart) promptLabel = 'Space · Buy Warm Simit (₺15)';
        else if (nearCat) promptLabel = 'Space · Pet Karaköy Cat';
        else if (mission && this.beaconGroup.visible && wpDist <= mission.triggerRadiusMeters + 4) {
          promptLabel = `Space · Inspect ${mission.waypoint.label}`;
        }
      }
    }

    if (!promptLabel && pier && Math.hypot(pier.shore.x - this.playerPos.x, pier.shore.z - this.playerPos.z) < 6) {
      promptLabel = `Waiting for Paşabahçe · ${pier.name}`;
    }
    const activeSpeed = ferry?.isAboard ? ferry.speed : this.currentBoat
      ? this.currentBoat.speed
      : this.currentTaxi
        ? this.currentTaxi.speed
        : 0;

    this.callbacks.onHudUpdate({
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      partnerX: this.partnerPos.x,
      partnerZ: this.partnerPos.z,
      lat: gps.lat,
      lng: gps.lng,
      inTaxi: Boolean(this.currentTaxi),
      inBoat: Boolean(this.currentBoat),
      inFerry: ferry?.isAboard,
      ferryPier: pier && !ferry?.isAboard ? { name: pier.name, ...pier.shore, yaw: pier.yaw } : undefined,
      isSwimming: this.playerSwimming,
      speedKmh: Math.round(Math.abs(activeSpeed) * 3.6),
      activeMission: mission,
      activeMissionIndex: this.activeMissionIndex,
      completedMissionIds: Array.from(this.completedMissionIds),
      waypointX: wp.x,
      waypointZ: wp.z,
      waypointDistanceM: wpDist,
      promptLabel,
      mapSource: this.mapData?.source ?? 'curated-geojson',
      districtName: ferry?.isAboard ? 'Karaköy ↔ Eminönü' : this.currentDistrictName,
      osmBuildingCount: this.mapData?.buildings.length ?? 0,
      osmRoadCount: this.mapData?.roads.length ?? 0,
      osmParkCount: this.mapData?.parks.length ?? 0,
      osmTreeCount: this.mapData?.osmTreeCoords.length ?? 0,
      liraBalance: this.liraBalance,
      simitCount: this.simitCount,
      taxis:
        this.ambientLife?.taxis.map((t) => ({ x: t.position.x, z: t.position.z })) ?? [],
      boats:
        this.ambientLife?.ribBoats.map((b) => ({ x: b.position.x, z: b.position.z })) ?? [],
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.pipeline.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    gameAudio.stopEngineLoop();
    gameAudio.stopMemoryAudio();
    this.pipeline.dispose();
  }
}
