import {
  Compass,
  Download,
  MapPin,
  Package,
  RefreshCw,
  Sliders,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ChangeEvent, useState } from 'react';
import {
  AssetPackOptions,
  exportAssetPackEntryToGlb,
  ISTANBUL_ASSET_PACK_CATALOG,
} from '../assets-pack/istanbulAssetPack';
import {
  AVATAR_CONFIG,
  AVATAR_SETUP_INSTRUCTIONS,
  GpsCoordinate,
  GraphicsConfig,
  ISTANBUL_DISTRICTS,
  MAP_CONFIG,
  MemoryGalleryPayload,
  MISSIONS,
} from '../config/gameConfig';

interface StudioDrawerProps {
  open: boolean;
  onClose: () => void;
  graphics: GraphicsConfig;
  onUpdateGraphics: (cfg: GraphicsConfig) => void;
  assetPackOptions: AssetPackOptions;
  onUpdateAssetPackOptions: (opts: AssetPackOptions) => void;
  onApplyFacePhoto: (who: 'player' | 'partner', url: string) => void;
  onApplyGlb: (who: 'player' | 'partner', url: string) => Promise<boolean>;
  onSelectMission: (idx: number) => void;
  onPreviewMemory: (memory: MemoryGalleryPayload) => void;
  onTeleportDistrict: (
    center: GpsCoordinate,
    districtName: string,
    forceRefresh?: boolean,
  ) => Promise<void>;
  mapSource: 'curated-geojson' | 'osm-overpass';
  districtName: string;
  osmBuildingCount: number;
  osmRoadCount: number;
  osmParkCount: number;
  osmTreeCount: number;
}

export function StudioDrawer({
  open,
  onClose,
  graphics,
  onUpdateGraphics,
  assetPackOptions,
  onUpdateAssetPackOptions,
  onApplyFacePhoto,
  onApplyGlb,
  onSelectMission,
  onPreviewMemory,
  onTeleportDistrict,
  mapSource,
  districtName,
  osmBuildingCount,
  osmRoadCount,
  osmParkCount,
  osmTreeCount,
}: StudioDrawerProps) {
  const [tab, setTab] = useState<'avatars' | 'assets' | 'graphics' | 'world' | 'missions'>('assets');
  const [playerGlb, setPlayerGlb] = useState(AVATAR_CONFIG.player.glbUrl);
  const [partnerGlb, setPartnerGlb] = useState(AVATAR_CONFIG.partner.glbUrl);
  const [playerFace, setPlayerFace] = useState(AVATAR_CONFIG.player.faceTextureUrl);
  const [partnerFace, setPartnerFace] = useState(AVATAR_CONFIG.partner.faceTextureUrl);
  const [customLat, setCustomLat] = useState(String(MAP_CONFIG.center.lat));
  const [customLng, setCustomLng] = useState(String(MAP_CONFIG.center.lng));
  const [isLoadingOsm, setIsLoadingOsm] = useState(false);
  const [exportingAssetId, setExportingAssetId] = useState<string | null>(null);

  if (!open) return null;

  const handleExportAssetGlb = async (assetId: string) => {
    setExportingAssetId(assetId);
    try {
      const blob = await exportAssetPackEntryToGlb(assetId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `istanbul-${assetId}.glb`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setExportingAssetId(null);
    }
  };

  const handleFileUpload = (who: 'player' | 'partner', e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (who === 'player') setPlayerFace(dataUrl);
      else setPartnerFace(dataUrl);
      onApplyFacePhoto(who, dataUrl);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-md bg-stone-950/96 border-l border-white/15 flex flex-col shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2 className="text-base font-semibold text-stone-100">World &amp; Avatar Studio</h2>
          <p className="text-xs text-stone-400">
            {districtName} · {mapSource === 'osm-overpass' ? `OSM Live (${osmBuildingCount})` : 'GeoJSON'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-300 transition-colors cursor-pointer"
          aria-label="Close studio"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-5 gap-1 p-2 bg-stone-900/70 border-b border-white/10">
        <button
          type="button"
          onClick={() => setTab('assets')}
          className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'assets'
              ? 'bg-amber-500 text-stone-950'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Assets
        </button>
        <button
          type="button"
          onClick={() => setTab('world')}
          className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'world'
              ? 'bg-amber-500 text-stone-950'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          Real Map
        </button>
        <button
          type="button"
          onClick={() => setTab('avatars')}
          className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'avatars'
              ? 'bg-amber-500 text-stone-950'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Avatars
        </button>
        <button
          type="button"
          onClick={() => setTab('graphics')}
          className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'graphics'
              ? 'bg-amber-500 text-stone-950'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          DLSS
        </button>
        <button
          type="button"
          onClick={() => setTab('missions')}
          className={`flex items-center justify-center gap-1 py-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'missions'
              ? 'bg-amber-500 text-stone-950'
              : 'text-stone-300 hover:bg-stone-800'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          Missions
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {tab === 'assets' && (
          <div className="space-y-5">
            <div className="bg-stone-900/90 border border-white/10 rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-amber-300">
                Istanbul 3D Asset Package (Active in World)
              </div>
              <p className="text-xs text-stone-400 leading-relaxed">
                Modular 3–12 part prefabs &amp; PBR paving/facade textures placed automatically onto real OpenStreetMap coordinates.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {(
                  [
                    ['enableSidewalkProps', 'Simit Carts & Benches'],
                    ['enableTeaCafes', 'Sidewalk Çay Cafés'],
                    ['enableStreetLamps', 'Beyoğlu Street Lamps'],
                    ['enableTrees', 'Plane & Cypress Trees'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      onUpdateAssetPackOptions({
                        ...assetPackOptions,
                        [key]: !assetPackOptions[key],
                      })
                    }
                    className={`px-3 py-2 text-left text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      assetPackOptions[key]
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-stone-950 border-white/10 text-stone-400'
                    }`}
                  >
                    {label} · {assetPackOptions[key] ? 'On' : 'Off'}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-xs text-stone-400 mb-1">
                  <span>Rain Puddle Reflections &amp; Wet Stone Sheen</span>
                  <span className="font-mono-tabular">
                    {Math.round(assetPackOptions.wetnessIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={assetPackOptions.wetnessIntensity}
                  onChange={(e) =>
                    onUpdateAssetPackOptions({
                      ...assetPackOptions,
                      wetnessIntensity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-stone-200">
                Package Prefabs ({ISTANBUL_ASSET_PACK_CATALOG.length}) · Export Reusable .GLB
              </div>
              {ISTANBUL_ASSET_PACK_CATALOG.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-stone-900 border border-white/10 rounded-xl p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-tabular text-amber-300">
                      {asset.category} · {asset.partsCount} Parts · {asset.dimensionsM}
                    </div>
                    <div className="text-sm font-semibold text-stone-100 mt-0.5">
                      {asset.name}{' '}
                      <span className="text-xs font-normal text-stone-400">({asset.trName})</span>
                    </div>
                    <p className="text-xs text-stone-400 mt-0.5 leading-snug">
                      {asset.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportingAssetId === asset.id}
                    onClick={() => handleExportAssetGlb(asset.id)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-stone-800 hover:bg-stone-700 disabled:opacity-50 text-stone-100 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3 text-amber-400" />
                    {exportingAssetId === asset.id ? 'Packing...' : '.GLB'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === 'avatars' && (
          <>
            {(['player', 'partner'] as const).map((who) => {
              const isPlayer = who === 'player';
              const glbVal = isPlayer ? playerGlb : partnerGlb;
              const setGlbVal = isPlayer ? setPlayerGlb : setPartnerGlb;
              const faceVal = isPlayer ? playerFace : partnerFace;
              const setFaceVal = isPlayer ? setPlayerFace : setPartnerFace;

              return (
                <div key={who} className="space-y-3 pb-5 border-b border-white/10">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-amber-300">
                      {isPlayer ? 'Player Avatar' : 'Partner Companion Avatar'}
                    </h3>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-100 rounded-md cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Face Photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(who, e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs text-stone-400 mb-1">
                      Face Photo URL (stylized character head slot)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={faceVal}
                        onChange={(e) => setFaceVal(e.target.value)}
                        placeholder="https://... or upload image"
                        className="flex-1 bg-stone-900 border border-white/15 rounded-md px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-600 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => onApplyFacePhoto(who, faceVal)}
                        className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-xs font-medium text-stone-100 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-stone-400 mb-1">
                      3D .GLB Model URL (Ready Player Me / Avaturn)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={glbVal}
                        onChange={(e) => setGlbVal(e.target.value)}
                        placeholder="https://models.readyplayer.me/xxx.glb"
                        className="flex-1 bg-stone-900 border border-white/15 rounded-md px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-600 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => onApplyGlb(who, glbVal)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-stone-950 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        Load GLB
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Free 3D Face-Scan Avatar Guide */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                How to Generate Free 3D Face-Scanned Avatars
              </div>
              {AVATAR_SETUP_INSTRUCTIONS.map((guide) => (
                <div
                  key={guide.title}
                  className="bg-stone-900/80 border border-white/10 rounded-lg p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-semibold text-amber-200">{guide.title}</div>
                  <ol className="text-xs text-stone-400 space-y-1 list-decimal list-inside">
                    {guide.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'graphics' && (
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-2">
                Anti-Aliasing Edge Clarity
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['SMAA', 'FXAA'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateGraphics({ ...graphics, aaMode: mode })}
                    className={`py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      graphics.aaMode === mode
                        ? 'bg-amber-500 text-stone-950 border-amber-400'
                        : 'bg-stone-900 text-stone-300 border-white/10 hover:bg-stone-800'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-white/10">
              <div>
                <div className="text-sm font-medium text-stone-200">SSAO Ambient Occlusion</div>
                <div className="text-xs text-stone-400">Contact depth around streets &amp; walls</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateGraphics({ ...graphics, ssaoEnabled: !graphics.ssaoEnabled })
                }
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  graphics.ssaoEnabled
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-800 text-stone-300'
                }`}
              >
                {graphics.ssaoEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-stone-200">Optional Lens Bloom</div>
                  <div className="text-xs text-stone-400">Off by default for crisp natural lighting</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateGraphics({ ...graphics, bloomEnabled: !graphics.bloomEnabled })
                  }
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    graphics.bloomEnabled
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-stone-800 text-stone-300'
                  }`}
                >
                  {graphics.bloomEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <div>
                <div className="flex justify-between text-xs text-stone-400 mb-1">
                  <span>Bloom Intensity</span>
                  <span className="font-mono-tabular">{graphics.bloomStrength.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.8}
                  step={0.05}
                  value={graphics.bloomStrength}
                  onChange={(e) =>
                    onUpdateGraphics({ ...graphics, bloomStrength: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-stone-400 mb-1">
                <span>DLSS Clarity · Contrast-Adaptive Sharpness</span>
                <span className="font-mono-tabular">{Math.round(graphics.sharpness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={graphics.sharpness}
                onChange={(e) =>
                  onUpdateGraphics({ ...graphics, sharpness: Number(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-stone-400 mb-1">
                <span>High-DPI Resolution Cap</span>
                <span className="font-mono-tabular">{graphics.pixelRatioCap.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={2}
                step={0.25}
                value={graphics.pixelRatioCap}
                onChange={(e) =>
                  onUpdateGraphics({ ...graphics, pixelRatioCap: Number(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>
          </div>
        )}

        {tab === 'world' && (
          <div className="space-y-5">
            <div className="bg-stone-900/90 border border-white/10 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-amber-300">
                  Live OpenStreetMap Overpass Stream
                </div>
                <span className="text-[11px] font-mono-tabular text-emerald-400">
                  {mapSource === 'osm-overpass' ? 'Connected' : 'Curated Cache'}
                </span>
              </div>
              <div className="text-xs text-stone-300">
                Active Zone: <span className="font-semibold text-stone-100">{districtName}</span>
              </div>
              <div className="text-[11px] font-mono-tabular text-stone-400">
                {osmBuildingCount} Buildings · {osmRoadCount} Streets · {osmParkCount} Parks ·{' '}
                {osmTreeCount} Trees
              </div>
              <button
                type="button"
                disabled={isLoadingOsm}
                onClick={async () => {
                  const lat = parseFloat(customLat);
                  const lng = parseFloat(customLng);
                  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                  setIsLoadingOsm(true);
                  await onTeleportDistrict({ lat, lng }, districtName, true);
                  setIsLoadingOsm(false);
                }}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 py-2 bg-stone-800 hover:bg-stone-700 disabled:opacity-50 text-stone-100 text-xs font-medium rounded-md cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOsm ? 'animate-spin' : ''}`} />
                {isLoadingOsm ? 'Streaming OSM Structures...' : 'Force Refresh Live OSM Structures'}
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-stone-200">
                Teleport Across Istanbul (Real OSM Districts)
              </div>
              {ISTANBUL_DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={isLoadingOsm}
                  onClick={async () => {
                    setCustomLat(String(d.lat));
                    setCustomLng(String(d.lng));
                    setIsLoadingOsm(true);
                    await onTeleportDistrict({ lat: d.lat, lng: d.lng }, d.name, false);
                    setIsLoadingOsm(false);
                    onClose();
                  }}
                  className="w-full text-left bg-stone-900 hover:bg-stone-800 border border-white/10 hover:border-amber-400/40 rounded-xl p-3.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-stone-100">{d.name}</span>
                    <span className="text-[11px] font-mono-tabular text-amber-300">
                      {d.lat.toFixed(4)}° N
                    </span>
                  </div>
                  <div className="text-xs text-stone-400 mt-0.5">{d.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-stone-200">
                Custom GPS Coordinates
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customLat}
                  onChange={(e) => setCustomLat(e.target.value)}
                  placeholder="Lat (41.0474)"
                  className="bg-stone-900 border border-white/15 rounded-md px-3 py-1.5 text-xs font-mono-tabular text-stone-100 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  value={customLng}
                  onChange={(e) => setCustomLng(e.target.value)}
                  placeholder="Lng (29.0268)"
                  className="bg-stone-900 border border-white/15 rounded-md px-3 py-1.5 text-xs font-mono-tabular text-stone-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="button"
                disabled={isLoadingOsm}
                onClick={async () => {
                  const lat = parseFloat(customLat);
                  const lng = parseFloat(customLng);
                  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                  setIsLoadingOsm(true);
                  await onTeleportDistrict(
                    { lat, lng },
                    `Custom · ${lat.toFixed(3)}°N`,
                    true,
                  );
                  setIsLoadingOsm(false);
                  onClose();
                }}
                className="w-full py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-stone-950 text-xs font-semibold rounded-md cursor-pointer"
              >
                Load Coordinates from OpenStreetMap
              </button>
            </div>
          </div>
        )}

        {tab === 'missions' && (
          <div className="space-y-3">
            <p className="text-xs text-stone-400 leading-relaxed">
              Modular JSON-driven mission slots from <code className="text-amber-300">gameConfig.ts</code>.
              Jump to any waypoint or preview its MemoryGallery card.
            </p>
            {MISSIONS.map((m, idx) => (
              <div
                key={m.id}
                className="bg-stone-900 border border-white/10 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-amber-300 font-mono-tabular">
                      0{m.order} · {m.district}
                    </div>
                    <div className="text-sm font-semibold text-stone-100">{m.title}</div>
                  </div>
                </div>
                <p className="text-xs text-stone-400">{m.objectiveText}</p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMission(idx);
                      onClose();
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Set Waypoint
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewMemory(m.memoryGallery)}
                    className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Preview Memory
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
