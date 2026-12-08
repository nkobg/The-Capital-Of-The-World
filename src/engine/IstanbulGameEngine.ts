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
import { AmbientIstanbulLife, SimitCart, StrayCat, YellowTaxi } from './ambientLife';
import { gameAudio } from './audioSynth';
import { CharacterRig } from './avatarSystem';
import {
  buildIstanbulWorldMesh,
  groundHeightAt,
  IstanbulMapData,
  isWaterAt,
  latLngToWorld,
  loadIstanbulMapData,
  pushOutOfWater,
  worldToLatLng,
} from './istanbulMap';
import { createIstanbulGraphicsPipeline, GraphicsPipeline } from './rendererPipeline';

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

export class IstanbulGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pipeline: GraphicsPipeline;
  private clock = new THREE.Clock();

  private mapData: IstanbulMapData | null = null;
  private worldGroup: THREE.Group | null = null;
  private ambientLife: AmbientIstanbulLife | null = null;

  private playerRig: CharacterRig;
  private partnerRig: CharacterRig;
  private playerPos = new THREE.Vector3(38, 1.45, 224);
  private playerYaw = Math.PI * 0.85; // facing NW toward Galata Tower
  private partnerPos = new THREE.Vector3(36, 1.45, 226);
  private partnerYaw = Math.PI * 0.85;

  private currentTaxi: YellowTaxi | null = null;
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
  private camYaw = Math.PI * 0.85;
  private camPitch = 0.16;
  private camDistance = 4.35;
  private liraBalance = 250;
  private simitCount = 0;
  private isDraggingCam = false;
  private lastPointer = { x: 0, y: 0 };

  private frameId = 0;
  private hudTimer = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      56,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.2,
      1400,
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

    // Build 3D Glowing GPS Waypoint Beacon
    const ringGeo = new THREE.TorusGeometry(2.4, 0.14, 12, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#fcd34d',
      emissive: '#f59e0b',
      emissiveIntensity: 2.8,
    });
    this.beaconRing = new THREE.Mesh(ringGeo, ringMat);

    const beamGeo = new THREE.CylinderGeometry(0.42, 0.85, 36, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconBeam = new THREE.Mesh(beamGeo, beamMat);
    this.beaconBeam.position.y = 18;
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
    if (this.worldGroup.userData.shoreSdfTexture instanceof THREE.DataTexture) {
      this.pipeline.setShoreSdfTexture(this.worldGroup.userData.shoreSdfTexture, 950);
    }
    this.scene.add(this.worldGroup);

    this.ambientLife = new AmbientIstanbulLife(this.mapData, this.assetPackOptions);
    this.scene.add(this.ambientLife.root);
    this.callbacks.onStatusToast('Updated Istanbul Asset Pack props & materials');
  }

  public async loadDistrictAt(
    center: GpsCoordinate,
    districtName: string,
    forceRefresh = false,
  ): Promise<void> {
    this.callbacks.onStatusToast(
      `Fetching live OpenStreetMap structures for ${districtName}...`,
    );
    const data = await loadIstanbulMapData(center, forceRefresh);
    if (this.disposed) return;

    this.clearWorldObjects();

    this.currentCenter = { ...center };
    this.currentDistrictName = districtName;
    this.mapData = data;
    this.worldGroup = buildIstanbulWorldMesh(
      data,
      this.pipeline.renderer,
      this.assetPackOptions,
    );
    if (this.worldGroup.userData.shoreSdfTexture instanceof THREE.DataTexture) {
      this.pipeline.setShoreSdfTexture(this.worldGroup.userData.shoreSdfTexture, 950);
    }
    this.scene.add(this.worldGroup);

    this.ambientLife = new AmbientIstanbulLife(data, this.assetPackOptions);
    this.scene.add(this.ambientLife.root);

    const isKarakoy =
      Math.hypot(center.lat - 41.0256, center.lng - 28.9744) < 0.012;
    const startWorld = isKarakoy
      ? latLngToWorld({ lat: 41.0231, lng: 28.9749 }, center)
      : { x: 0, z: 6 };
    const safeStart = pushOutOfWater(startWorld.x, startWorld.z);
    this.playerPos.set(
      safeStart.x,
      groundHeightAt(safeStart.x, safeStart.z),
      safeStart.z,
    );
    this.resolveFootCollisions(this.playerPos);
    this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);

    this.partnerPos.set(
      this.playerPos.x - 2.2,
      groundHeightAt(this.playerPos.x - 2.2, this.playerPos.z + 1.2),
      this.playerPos.z + 1.2,
    );
    this.playerRig.root.position.copy(this.playerPos);
    this.partnerRig.root.position.copy(this.partnerPos);

    this.syncMissionBeacon();
    this.callbacks.onMapDataReady(data);
    this.pushHudSnapshot();

    if (data.source === 'osm-overpass') {
      this.callbacks.onStatusToast(
        `OSM Live: ${data.buildings.length} structures & ${data.roads.length} streets loaded`,
      );
    } else {
      this.callbacks.onStatusToast(`Loaded ${districtName} architectural district`);
    }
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
        } else if (code === 'KeyH' && this.currentTaxi) {
          gameAudio.playTaxiHorn();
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

  private syncMissionBeacon() {
    const mission = MISSIONS[this.activeMissionIndex];
    const isKarakoy =
      Math.hypot(this.currentCenter.lat - 41.0256, this.currentCenter.lng - 28.9744) < 0.025;
    if (!mission || !isKarakoy) {
      this.beaconGroup.visible = false;
      return;
    }
    const wp = latLngToWorld(mission.waypoint, this.currentCenter);
    const y = groundHeightAt(wp.x, wp.z);
    this.beaconGroup.position.set(wp.x, y, wp.z);
    this.beaconGroup.visible = true;
  }

  public handleToggleTaxi() {
    if (this.mode !== 'playing' || !this.ambientLife) return;
    if (this.currentTaxi) {
      // Exit taxi onto safe passenger side
      const exitX = this.currentTaxi.position.x - Math.cos(this.currentTaxi.yaw) * 2.3;
      const exitZ = this.currentTaxi.position.z + Math.sin(this.currentTaxi.yaw) * 2.3;
      this.currentTaxi.occupiedByPlayer = false;
      this.currentTaxi = null;
      gameAudio.stopEngineLoop();
      this.playerPos.set(exitX, groundHeightAt(exitX, exitZ), exitZ);
      this.partnerPos.set(exitX + 1.5, groundHeightAt(exitX + 1.5, exitZ + 1.2), exitZ + 1.2);
      this.callbacks.onStatusToast('Exited Istanbul Taxi');
      this.pushHudSnapshot();
      return;
    }

    const nearest = this.findNearestTaxi(5.8);
    if (nearest) {
      nearest.isNpc = false;
      nearest.occupiedByPlayer = true;
      this.currentTaxi = nearest;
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
      this.callbacks.onStatusToast('Purring Karaköy cat appreciates the pets!');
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
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = this.clock.elapsedTime;

      this.stepSimulation(dt, elapsed);
      this.pipeline.renderFrame();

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
    this.ambientLife?.update(dt, elapsed);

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
      // Cinematic golden-hour aerial pan over Karaköy Pier & Galata Tower
      const orbit = elapsed * 0.11;
      const cx = 35 + Math.cos(orbit) * 95;
      const cz = 250 + Math.sin(orbit) * 55;
      this.camera.position.set(cx, 38 + Math.sin(elapsed * 0.25) * 4, cz);
      this.camera.lookAt(-18, 22, 20);
      this.pipeline.updateAtmosphere(elapsed, 0, 120);
      return;
    }

    if (this.mode === 'playing') {
      if (this.currentTaxi) {
        this.stepDriving(dt);
      } else {
        this.stepOnFoot(dt);
      }

      // Check active mission arrival
      const mission = MISSIONS[this.activeMissionIndex];
      if (
        mission &&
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
    const targetFov = this.currentTaxi
      ? 58 + Math.min(12, Math.abs(this.currentTaxi.speed) * 0.45)
      : this.isSprinting()
        ? 60
        : 55;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const dist = this.currentTaxi ? this.camDistance + 3.6 : this.camDistance;
    const heightOffset = this.currentTaxi ? 1.85 : 1.48;
    const shoulderOffset = this.currentTaxi ? 0 : 0.42;
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);
    _camTarget.set(
      this.playerPos.x + rightX * shoulderOffset,
      this.playerPos.y + heightOffset,
      this.playerPos.z + rightZ * shoulderOffset,
    );

    const horizDist = Math.cos(this.camPitch) * dist;
    const vertDist = Math.sin(this.camPitch) * dist;
    _camIdeal.set(
      _camTarget.x - Math.sin(this.camYaw) * horizDist,
      _camTarget.y + vertDist,
      _camTarget.z - Math.cos(this.camYaw) * horizDist,
    );

    // Keep camera safely above Karaköy sloped terrain
    const terrainFloor = groundHeightAt(_camIdeal.x, _camIdeal.z) + 1.2;
    if (_camIdeal.y < terrainFloor) _camIdeal.y = terrainFloor;

    const camAlpha = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(_camIdeal, camAlpha);
    this.camera.lookAt(_camTarget);

    this.pipeline.updateAtmosphere(elapsed, this.playerPos.x, this.playerPos.z);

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

  private stepOnFoot(dt: number) {
    let inputX = this.virtualMove.x;
    let inputY = this.virtualMove.y;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inputX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inputX += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inputY += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inputY -= 1;

    const len = Math.hypot(inputX, inputY);
    const sprinting = this.isSprinting();
    const moveSpeed = len > 0.08 ? (sprinting ? 8.8 : 4.8) : 0;

    if (len > 0.08) {
      const nx = inputX / Math.max(1, len);
      const ny = inputY / Math.max(1, len);

      // Forward & Right relative to camera yaw
      const fwdX = Math.sin(this.camYaw);
      const fwdZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);

      _moveDir.set(fwdX * ny + rightX * nx, 0, fwdZ * ny + rightZ * nx).normalize();

      this.playerPos.x += _moveDir.x * moveSpeed * dt;
      this.playerPos.z += _moveDir.z * moveSpeed * dt;
      this.resolveFootCollisions(this.playerPos);

      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);
    }

    this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.updateAnimation(dt, moveSpeed, sprinting, false);

    gameAudio.playFootstep(dt, moveSpeed, sprinting);

    // Partner Companion AI: trails naturally beside/behind Player
    const offsetAngle = this.playerYaw - Math.PI * 0.72;
    const goalX = this.playerPos.x + Math.sin(offsetAngle) * 2.1;
    const goalZ = this.playerPos.z + Math.cos(offsetAngle) * 2.1;
    const dx = goalX - this.partnerPos.x;
    const dz = goalZ - this.partnerPos.z;
    const dist = Math.hypot(dx, dz);

    let partnerSpeed = 0;
    if (dist > 0.45) {
      partnerSpeed = dist > 5 ? 8.6 : Math.min(5.4, dist * 2.8);
      this.partnerPos.x += (dx / dist) * partnerSpeed * dt;
      this.partnerPos.z += (dz / dist) * partnerSpeed * dt;
      this.resolveFootCollisions(this.partnerPos);

      const pTargetYaw = Math.atan2(dx, dz);
      let diff = pTargetYaw - this.partnerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.partnerYaw += diff * Math.min(1, dt * 9);
    } else if (this.dialogueQueue.length > 0) {
      // Face player during dialogue
      const lookYaw = Math.atan2(
        this.playerPos.x - this.partnerPos.x,
        this.playerPos.z - this.partnerPos.z,
      );
      this.partnerYaw = lookYaw;
    }

    this.partnerPos.y = groundHeightAt(this.partnerPos.x, this.partnerPos.z);
    this.partnerRig.root.position.copy(this.partnerPos);
    this.partnerRig.root.rotation.y = this.partnerYaw;
    this.partnerRig.updateAnimation(dt, partnerSpeed, partnerSpeed > 6.5, false);
  }

  private stepDriving(dt: number) {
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

    const maxFwd = this.isSprinting() ? 24 : 18.5;
    if (throttle > 0.05) {
      taxi.speed = Math.min(maxFwd, taxi.speed + throttle * 16 * dt);
    } else if (throttle < -0.05) {
      taxi.speed = Math.max(-9, taxi.speed + throttle * 18 * dt);
    } else {
      taxi.speed *= Math.exp(-2.2 * dt);
    }

    const turnStrength = THREE.MathUtils.clamp(Math.abs(taxi.speed) / 6, 0, 1);
    const reverseSign = taxi.speed >= -0.1 ? 1 : -1;
    taxi.yaw += steer * turnStrength * reverseSign * 2.15 * dt;
    taxi.steerAngle = THREE.MathUtils.damp(taxi.steerAngle, steer * 0.42, 12, dt);

    taxi.position.x += Math.sin(taxi.yaw) * taxi.speed * dt;
    taxi.position.z += Math.cos(taxi.yaw) * taxi.speed * dt;
    this.ambientLife.resolveVehicleCollisions(taxi);

    taxi.position.y = groundHeightAt(taxi.position.x, taxi.position.z);
    taxi.group.position.copy(taxi.position);
    taxi.group.rotation.y = taxi.yaw;

    const wheelSpin = (taxi.speed * dt) / 0.34;
    for (const w of taxi.wheels) w.rotation.x += wheelSpin;
    for (const fp of taxi.frontWheelPivots) fp.rotation.y = taxi.steerAngle;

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

  private resolveFootCollisions(pos: THREE.Vector3) {
    const r = 0.65;
    pos.x = THREE.MathUtils.clamp(pos.x, -420, 420);
    pos.z = THREE.MathUtils.clamp(pos.z, -420, 420);
    if (isWaterAt(pos.x, pos.z)) {
      const safe = pushOutOfWater(pos.x, pos.z);
      pos.x = safe.x;
      pos.z = safe.z;
    }

    if (!this.mapData) return;
    for (const c of this.mapData.colliders) {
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

  private pushHudSnapshot() {
    const mission = MISSIONS[this.activeMissionIndex] ?? null;
    const wp = mission
      ? latLngToWorld(mission.waypoint, this.currentCenter)
      : { x: 0, z: 0 };
    const wpDist = mission
      ? Math.round(Math.hypot(this.playerPos.x - wp.x, this.playerPos.z - wp.z))
      : 0;
    const gps = worldToLatLng(this.playerPos.x, this.playerPos.z, this.currentCenter);

    let promptLabel: string | null = null;
    if (this.dialogueQueue.length > 0) {
      promptLabel = 'Space · Next Line';
    } else if (this.currentTaxi) {
      promptLabel = 'E · Exit Taxi   H · Horn';
    } else {
      const nearTaxi = this.findNearestTaxi(5.8);
      const nearCart = this.findNearestSimitCart(4.2);
      const nearCat = this.findNearestCat(3.8);
      if (nearTaxi) promptLabel = 'E · Drive Istanbul Taxi';
      else if (nearCart) promptLabel = 'Space · Buy Warm Simit (₺15)';
      else if (nearCat) promptLabel = 'Space · Pet Karaköy Cat';
      else if (mission && this.beaconGroup.visible && wpDist <= mission.triggerRadiusMeters + 4) {
        promptLabel = `Space · Inspect ${mission.waypoint.label}`;
      }
    }

    this.callbacks.onHudUpdate({
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      partnerX: this.partnerPos.x,
      partnerZ: this.partnerPos.z,
      lat: gps.lat,
      lng: gps.lng,
      inTaxi: Boolean(this.currentTaxi),
      speedKmh: this.currentTaxi ? Math.round(Math.abs(this.currentTaxi.speed) * 3.6) : 0,
      activeMission: mission,
      activeMissionIndex: this.activeMissionIndex,
      completedMissionIds: Array.from(this.completedMissionIds),
      waypointX: wp.x,
      waypointZ: wp.z,
      waypointDistanceM: wpDist,
      promptLabel,
      mapSource: this.mapData?.source ?? 'curated-geojson',
      districtName: this.currentDistrictName,
      osmBuildingCount: this.mapData?.buildings.length ?? 0,
      osmRoadCount: this.mapData?.roads.length ?? 0,
      osmParkCount: this.mapData?.parks.length ?? 0,
      osmTreeCount: this.mapData?.osmTreeCoords.length ?? 0,
      liraBalance: this.liraBalance,
      simitCount: this.simitCount,
      taxis:
        this.ambientLife?.taxis.map((t) => ({ x: t.position.x, z: t.position.z })) ?? [],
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
