import { Map, Sliders, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AssetPackOptions,
  DEFAULT_ASSET_PACK_OPTIONS,
} from './assets-pack/istanbulAssetPack';
import { MemoryGalleryModal } from './components/MemoryGalleryModal';
import { MiniMapRadar } from './components/MiniMapRadar';
import { MissionOverlay } from './components/MissionOverlay';
import { MobileTouchControls } from './components/MobileTouchControls';
import { StudioDrawer } from './components/StudioDrawer';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import {
  DEFAULT_GRAPHICS_CONFIG,
  GraphicsConfig,
  MAP_CONFIG,
  MemoryGalleryPayload,
  MISSIONS,
} from './config/gameConfig';
import { gameAudio } from './engine/audioSynth';
import { IstanbulMapData } from './engine/istanbulMap';
import {
  DialogueState,
  GameMode,
  HudSnapshot,
  IstanbulGameEngine,
  MissionBannerEvent,
} from './engine/IstanbulGameEngine';

const INITIAL_HUD: HudSnapshot = {
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  partnerX: 0,
  partnerZ: 0,
  lat: MAP_CONFIG.center.lat,
  lng: MAP_CONFIG.center.lng,
  inTaxi: false,
  speedKmh: 0,
  activeMission: MISSIONS[0] ?? null,
  activeMissionIndex: 0,
  completedMissionIds: [],
  waypointX: 0,
  waypointZ: 0,
  waypointDistanceM: 0,
  promptLabel: null,
  mapSource: 'curated-geojson',
  districtName: MAP_CONFIG.districtName,
  osmBuildingCount: 0,
  osmRoadCount: 0,
  osmParkCount: 0,
  osmTreeCount: 0,
  liraBalance: 250,
  simitCount: 0,
  taxis: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IstanbulGameEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mapData, setMapData] = useState<IstanbulMapData | null>(null);
  const [banner, setBanner] = useState<MissionBannerEvent | null>(null);
  const [dialogue, setDialogue] = useState<DialogueState | null>(null);
  const [memoryGallery, setMemoryGallery] = useState<MemoryGalleryPayload | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [graphics, setGraphics] = useState<GraphicsConfig>(DEFAULT_GRAPHICS_CONFIG);
  const [assetPackOptions, setAssetPackOptions] = useState<AssetPackOptions>(
    DEFAULT_ASSET_PACK_OPTIONS,
  );
  const [toast, setToast] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new IstanbulGameEngine(mount, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMapDataReady: (data) => setMapData(data),
      onMissionBanner: (evt) => setBanner(evt),
      onDialogueChange: (d) => setDialogue(d),
      onOpenMemoryGallery: (mem) => setMemoryGallery(mem),
      onStatusToast: (msg) => showToast(msg),
      onWebGLContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  const handleStartGame = useCallback(() => {
    setMode('playing');
    engineRef.current?.setMode('playing');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Tab' && mode === 'playing') {
        e.preventDefault();
        setMapOpen(false);
        setStudioOpen((prev) => !prev);
      } else if (e.code === 'KeyM' && !e.repeat && mode === 'playing') {
        e.preventDefault();
        setStudioOpen(false);
        setMapOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        if (mapOpen) setMapOpen(false);
        else if (memoryGallery) setMemoryGallery(null);
        else if (studioOpen) setStudioOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, mapOpen, memoryGallery, studioOpen]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameAudio.setMuted(next);
  };

  const handleUpdateGraphics = (cfg: GraphicsConfig) => {
    setGraphics(cfg);
    engineRef.current?.updateGraphicsConfig(cfg);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-stone-950">
      {/* Isolated WebGL2 Viewport Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full touch-none-canvas" />

      {/* Graceful WebGL Context Loss Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 p-6 text-center">
          <div className="max-w-md space-y-2">
            <h2 className="text-lg font-semibold text-amber-300">WebGL Context Suspended</h2>
            <p className="text-sm text-stone-300">
              Your browser paused GPU rendering. Reload or focus the tab to restore the Istanbul 3D world.
            </p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleScreen onStart={handleStartGame} onOpenStudio={() => setStudioOpen(true)} />
      )}

      {/* Playing HUD (Zero Viewport Occlusion, no backdrop-filter over WebGL) */}
      {mode === 'playing' && (
        <>
          {/* Top-Left District & Vehicle Telemetry */}
          <div className="fixed top-4 left-4 z-10 pointer-events-none flex items-center gap-3">
            <div className="bg-stone-950/85 border border-white/10 px-3.5 py-2 rounded-lg">
              <div className="font-display text-lg font-bold tracking-wide text-amber-300 leading-none uppercase">
                {hud.districtName}
              </div>
              <div className="text-[11px] text-stone-400 mt-0.5">
                {hud.inFerry ? `Paşabahçe · ${hud.speedKmh} km/h` : hud.inBoat
                  ? `Cabin RIB · ${hud.speedKmh} km/h`
                  : hud.inTaxi
                    ? `Istanbul Taksi · ${hud.speedKmh} km/h`
                    : hud.isSwimming
                      ? 'Swimming Bosphorus'
                      : 'On Foot · Partner Following'}{' '}
                ·{' '}
                {mapData?.is3mfWorld ? '3MF terrain' : hud.mapSource === 'osm-overpass'
                  ? `OSM Live (${hud.osmBuildingCount})`
                  : `GeoJSON (${hud.osmBuildingCount})`}
              </div>
            </div>
          </div>

          {/* Top-Right Turkish Tea / Lira GTA Status + Studio & Mission Objective */}
          <div className="fixed top-4 right-4 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              {/* GTA-Style Turkish Tea (Çay) & Lira Cluster */}
              <div className="pointer-events-none flex items-center gap-2.5 bg-stone-950/90 border border-amber-400/25 px-3 py-1.5 rounded-lg">
                <svg viewBox="0 0 28 32" className="w-5 h-6 shrink-0" aria-hidden="true">
                  <path
                    d="M7 5 L21 5 L18 14 Q17 19 20 26 L8 26 Q11 19 10 14 Z"
                    fill="#991b1b"
                    stroke="#e7e5e4"
                    strokeWidth="1.5"
                  />
                  <ellipse cx="14" cy="28" rx="10" ry="2.2" fill="#d6d3d1" />
                </svg>
                <div className="text-right leading-tight">
                  <div className="font-mono-tabular text-sm font-bold text-emerald-400">
                    ₺{hud.liraBalance}
                  </div>
                  <div className="text-[10px] font-mono-tabular text-amber-200/90">
                    Simit {hud.simitCount}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleMute}
                className="p-2.5 rounded-lg bg-stone-950/88 hover:bg-stone-900 text-stone-200 border border-white/15 transition-colors cursor-pointer"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMapOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-950/88 hover:bg-stone-900 text-stone-100 text-xs font-medium border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Map className="w-3.5 h-3.5 text-amber-400" />
                Map (M)
              </button>
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-950/88 hover:bg-stone-900 text-stone-100 text-xs font-medium border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                Studio
              </button>
            </div>

            {hud.activeMission && (
              <div className="pointer-events-none max-w-xs bg-stone-950/88 border border-amber-400/25 px-4 py-2.5 rounded-lg text-right">
                <div className="text-[11px] font-mono-tabular text-amber-300">
                  Mission 0{hud.activeMission.order} · {hud.waypointDistanceM}m
                </div>
                <div className="text-xs font-semibold text-stone-100 mt-0.5">
                  {hud.activeMission.title}
                </div>
                <div className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                  {hud.activeMission.objectiveText}
                </div>
              </div>
            )}
          </div>

          {/* Bottom-Left GTA-Style Mini-Map Radar (hidden behind mobile stick on small portrait screens if overlapping, positioned cleanly on md+ and top-left/above on mobile) */}
          <div className="hidden md:block fixed bottom-5 left-5 z-10">
            <MiniMapRadar hud={hud} mapData={mapData} onOpenFullMap={() => setMapOpen(true)} />
          </div>

          {/* GTA Mission Banners, Dialogue & Interaction Prompt */}
          <MissionOverlay
            banner={banner}
            dialogue={dialogue}
            promptLabel={hud.promptLabel}
            onAdvanceDialogue={() => engineRef.current?.handleInteract()}
          />

          {/* Mobile Touch Virtual Joysticks */}
          <MobileTouchControls
            onMoveInput={(x, y, s) => engineRef.current?.setVirtualInput(x, y, s)}
            onCameraLook={(dy, dp) => engineRef.current?.orbitCamera(dy, dp)}
            onToggleTaxi={() => engineRef.current?.handleToggleTaxi()}
            onInteract={() => engineRef.current?.handleInteract()}
            inTaxi={hud.inTaxi || Boolean(hud.inBoat || hud.inFerry)}
            ship={Boolean(hud.inFerry || hud.inBoat || hud.promptLabel?.startsWith('E · Ferry'))}
          />
        </>
      )}

      {/* Subtle Transient Toast */}
      {toast && (
        <div className="fixed top-20 left-4 z-30 pointer-events-none bg-stone-950/90 border border-amber-400/30 px-3.5 py-2 rounded-lg text-xs text-amber-100">
          {toast}
        </div>
      )}

      {/* Full Interactive 3MF Istanbul World Map (Press M or click Minimap) */}
      <WorldMapModal
        open={mapOpen}
        hud={hud}
        mapData={mapData}
        onClose={() => setMapOpen(false)}
        onFastTravel={(x, z, label, yaw) => {
          void engineRef.current?.teleportToWorldPoint(x, z, label, yaw);
        }}
      />

      {/* MemoryGallery Photo & MP3 Modal */}
      <MemoryGalleryModal
        memory={memoryGallery}
        muted={muted}
        onToggleMute={handleToggleMute}
        onClose={() => setMemoryGallery(null)}
      />

      {/* Modular Studio & Avatar Customizer Drawer */}
      <StudioDrawer
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        graphics={graphics}
        onUpdateGraphics={handleUpdateGraphics}
        assetPackOptions={assetPackOptions}
        onUpdateAssetPackOptions={(opts) => {
          setAssetPackOptions(opts);
          engineRef.current?.updateAssetPackOptions(opts);
        }}
        onApplyFacePhoto={(who, url) => engineRef.current?.updateAvatarFace(who, url)}
        onApplyGlb={(who, url) => engineRef.current?.updateAvatarGlb(who, url) ?? Promise.resolve(false)}
        onSelectMission={(idx) => {
          if (mode === 'title') handleStartGame();
          engineRef.current?.selectMission(idx);
        }}
        onPreviewMemory={(mem) => setMemoryGallery(mem)}
        onTeleportDistrict={async (center, name, forceRefresh) => {
          if (mode === 'title') handleStartGame();
          await engineRef.current?.loadDistrictAt(center, name, forceRefresh);
        }}
        mapSource={hud.mapSource}
        districtName={hud.districtName}
        osmBuildingCount={hud.osmBuildingCount}
        osmRoadCount={hud.osmRoadCount}
        osmParkCount={hud.osmParkCount}
        osmTreeCount={hud.osmTreeCount}
      />
    </div>
  );
}
