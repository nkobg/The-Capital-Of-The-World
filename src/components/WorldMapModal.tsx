import { Compass, LocateFixed, Minus, Plus, X } from 'lucide-react';
import { PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState, WheelEvent as ReactWheelEvent } from 'react';
import { MAP_CONFIG } from '../config/gameConfig';
import { HudSnapshot } from '../engine/IstanbulGameEngine';
import { IstanbulMapData, latLngToWorld } from '../engine/istanbulMap';
import {
  getMasterMapRaster,
  MasterMapRaster,
  rasterPxToWorld,
  worldToRasterPx,
} from '../engine/mapRasterRenderer';

interface WorldMapModalProps {
  open: boolean;
  hud: HudSnapshot;
  mapData: IstanbulMapData | null;
  onClose: () => void;
  onFastTravel: (x: number, z: number, label?: string, yaw?: number) => void;
}

const ISTANBUL_MAP_LABELS: Array<{ name: string; lat: number; lng: number; kind: 'landmark' | 'district' }> = [
  { name: 'Galata Tower', lat: 41.0256, lng: 28.9741, kind: 'landmark' },
  { name: 'Karaköy Pier', lat: 41.0225, lng: 28.9756, kind: 'landmark' },
  { name: 'Galata Bridge', lat: 41.0200, lng: 28.9731, kind: 'landmark' },
  { name: 'Eminönü', lat: 41.0180, lng: 28.9726, kind: 'district' },
  { name: 'Topkapı / Sarayburnu', lat: 41.0115, lng: 28.9838, kind: 'district' },
  { name: 'Hagia Sophia', lat: 41.0086, lng: 28.9802, kind: 'landmark' },
  { name: 'Taksim Square', lat: 41.0369, lng: 28.9851, kind: 'district' },
  { name: 'İstiklal / Pera', lat: 41.0335, lng: 28.9778, kind: 'district' },
  { name: 'Kabataş Quay', lat: 41.0348, lng: 28.9922, kind: 'district' },
  { name: 'Dolmabahçe', lat: 41.0392, lng: 28.9998, kind: 'landmark' },
  { name: "Maiden's Tower", lat: 41.0211, lng: 29.0041, kind: 'landmark' },
];

export function WorldMapModal({
  open,
  hud,
  mapData,
  onClose,
  onFastTravel,
}: WorldMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(2.2);
  const [panRaster, setPanRaster] = useState<{ px: number; py: number } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    lat: number;
    lng: number;
    surface: string;
    elevM: number;
  } | null>(null);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPanPx: number;
    startPanPy: number;
    movedPx: number;
  }>({ active: false, startX: 0, startY: 0, startPanPx: 0, startPanPy: 0, movedPx: 0 });

  const centerOnPlayer = useCallback(() => {
    const raster = getMasterMapRaster(mapData);
    if (!raster) return;
    const p = worldToRasterPx(hud.playerX, hud.playerZ, raster);
    setPanRaster({ px: p.px, py: p.py });
  }, [mapData, hud.playerX, hud.playerZ]);

  useEffect(() => {
    if (open) {
      centerOnPlayer();
    }
  }, [open, centerOnPlayer]);

  const getTransform = useCallback(
    (raster: MasterMapRaster, canvasW: number, canvasH: number) => {
      const fitScale = Math.min(canvasW / raster.width, canvasH / raster.height);
      const scale = fitScale * zoom;
      const focus = panRaster ?? worldToRasterPx(hud.playerX, hud.playerZ, raster);
      return {
        scale,
        focusX: focus.px,
        focusY: focus.py,
        drawOffsetX: canvasW * 0.5 - focus.px * scale,
        drawOffsetY: canvasH * 0.5 - focus.py * scale,
      };
    },
    [zoom, panRaster, hud.playerX, hud.playerZ],
  );

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = container.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#092231';
    ctx.fillRect(0, 0, w, h);

    const raster = getMasterMapRaster(mapData);
    if (!raster) {
      ctx.fillStyle = '#d6d3d1';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Loading TerraPrinter 3MF Istanbul topography...', w * 0.5, h * 0.5);
      return;
    }

    const tf = getTransform(raster, w, h);
    const toScreen = (rx: number, ry: number) => ({
      sx: tf.drawOffsetX + rx * tf.scale,
      sy: tf.drawOffsetY + ry * tf.scale,
    });

    ctx.imageSmoothingEnabled = zoom < 4.5;
    ctx.drawImage(
      raster.canvas,
      tf.drawOffsetX,
      tf.drawOffsetY,
      raster.width * tf.scale,
      raster.height * tf.scale,
    );

    // Subtle WGS84 Cartographic Graticule Lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    const center = mapData?.center ?? MAP_CONFIG.center;
    for (let lat = 40.99; lat <= 41.06; lat += 0.01) {
      const wp = latLngToWorld({ lat, lng: center.lng }, center);
      const rp = worldToRasterPx(wp.x, wp.z, raster);
      const sp = toScreen(rp.px, rp.py);
      if (sp.sy >= 0 && sp.sy <= h) {
        ctx.beginPath();
        ctx.moveTo(0, sp.sy);
        ctx.lineTo(w, sp.sy);
        ctx.stroke();
      }
    }
    for (let lng = 28.94; lng <= 29.04; lng += 0.01) {
      const wp = latLngToWorld({ lat: center.lat, lng }, center);
      const rp = worldToRasterPx(wp.x, wp.z, raster);
      const sp = toScreen(rp.px, rp.py);
      if (sp.sx >= 0 && sp.sx <= w) {
        ctx.beginPath();
        ctx.moveTo(sp.sx, 0);
        ctx.lineTo(sp.sx, h);
        ctx.stroke();
      }
    }

    // Landmark Pins & Names
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const lm of ISTANBUL_MAP_LABELS) {
      if (
        lm.lat < raster.dem.minLat ||
        lm.lat > raster.dem.maxLat ||
        lm.lng < raster.dem.minLng ||
        lm.lng > raster.dem.maxLng
      ) {
        continue;
      }
      const wp = latLngToWorld({ lat: lm.lat, lng: lm.lng }, center);
      const rp = worldToRasterPx(wp.x, wp.z, raster);
      const sp = toScreen(rp.px, rp.py);
      if (sp.sx < -40 || sp.sx > w + 40 || sp.sy < -20 || sp.sy > h + 20) continue;

      ctx.fillStyle = lm.kind === 'landmark' ? '#fbbf24' : '#e7e5e4';
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, lm.kind === 'landmark' ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(12, 10, 9, 0.82)';
      const tw = ctx.measureText(lm.name).width;
      ctx.fillRect(sp.sx + 7, sp.sy - 8, tw + 8, 16);
      ctx.fillStyle = lm.kind === 'landmark' ? '#fde68a' : '#d6d3d1';
      ctx.fillText(lm.name, sp.sx + 11, sp.sy + 0.5);
    }

    // Yellow Taxis
    ctx.fillStyle = '#f59e0b';
    for (const t of hud.taxis) {
      const rp = worldToRasterPx(t.x, t.z, raster);
      const sp = toScreen(rp.px, rp.py);
      ctx.fillRect(sp.sx - 3, sp.sy - 3, 6, 6);
    }

    // Cabin RIB Boats
    if (hud.boats) {
      for (const b of hud.boats) {
        const rp = worldToRasterPx(b.x, b.z, raster);
        const sp = toScreen(rp.px, rp.py);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Active Mission Waypoint + Bearing Line
    const pRp = worldToRasterPx(hud.playerX, hud.playerZ, raster);
    const pSp = toScreen(pRp.px, pRp.py);

    if (hud.activeMission && hud.waypointDistanceM > 0) {
      const wRp = worldToRasterPx(hud.waypointX, hud.waypointZ, raster);
      const wSp = toScreen(wRp.px, wRp.py);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pSp.sx, pSp.sy);
      ctx.lineTo(wSp.sx, wSp.sy);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(wSp.sx, wSp.sy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Partner Dot
    const ptRp = worldToRasterPx(hud.partnerX, hud.partnerZ, raster);
    const ptSp = toScreen(ptRp.px, ptRp.py);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(ptSp.sx, ptSp.sy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Player Chevron
    ctx.save();
    ctx.translate(pSp.sx, pSp.sy);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 6.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6.5, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [open, hud, mapData, zoom, panRaster, getTransform]);

  if (!open) return null;

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const raster = getMasterMapRaster(mapData);
    if (!raster) return;
    const focus = panRaster ?? worldToRasterPx(hud.playerX, hud.playerZ, raster);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanPx: focus.px,
      startPanPy: focus.py,
      movedPx: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const raster = getMasterMapRaster(mapData);
    if (!canvas || !container || !raster) return;

    const rect = container.getBoundingClientRect();
    const tf = getTransform(raster, rect.width, rect.height);

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      dragRef.current.movedPx = Math.max(dragRef.current.movedPx, Math.hypot(dx, dy));
      setPanRaster({
        px: THREEClamp(dragRef.current.startPanPx - dx / tf.scale, 0, raster.width),
        py: THREEClamp(dragRef.current.startPanPy - dy / tf.scale, 0, raster.height),
      });
    }

    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const rpx = (sx - tf.drawOffsetX) / tf.scale;
    const rpy = (sy - tf.drawOffsetY) / tf.scale;
    if (rpx >= 0 && rpx <= raster.width && rpy >= 0 && rpy <= raster.height) {
      const info = rasterPxToWorld(rpx, rpy, raster);
      const m = info.mask;
      const surface =
        (m & 2) !== 0
          ? 'Street / Bridge'
          : (m & 4) !== 0
            ? 'Ferry Pier'
            : (m & 1) !== 0
              ? 'Terrain / Quayside'
              : 'Bosphorus Water';
      setHoverInfo({ lat: info.lat, lng: info.lng, surface, elevM: Math.round(info.elevM) });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const wasClick = dragRef.current.active && dragRef.current.movedPx < 6;
    dragRef.current.active = false;
    if (!wasClick) return;

    const container = containerRef.current;
    const raster = getMasterMapRaster(mapData);
    if (!container || !raster) return;

    const rect = container.getBoundingClientRect();
    const tf = getTransform(raster, rect.width, rect.height);
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const rpx = (sx - tf.drawOffsetX) / tf.scale;
    const rpy = (sy - tf.drawOffsetY) / tf.scale;
    if (rpx >= 0 && rpx <= raster.width && rpy >= 0 && rpy <= raster.height) {
      const info = rasterPxToWorld(rpx, rpy, raster);
      onFastTravel(info.x, info.z, `${info.lat.toFixed(4)}°N, ${info.lng.toFixed(4)}°E`);
      onClose();
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    setZoom((z) => THREEClamp(z * factor, 1, 14));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-950/88 p-4 md:p-8">
      <div className="w-full h-full max-w-6xl max-h-[88vh] flex flex-col rounded-xl border border-amber-400/35 bg-stone-950 shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-stone-900/90">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-base font-bold tracking-wider uppercase text-amber-300">
                The Capital Of The World · Istanbul Map
              </h2>
              <p className="text-xs text-stone-400">
                Drag to pan · Scroll to zoom · Click anywhere to fast travel
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hud.ferryPier && (
              <button type="button" className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-200 text-xs font-medium cursor-pointer"
                onClick={() => {
                  const pier = hud.ferryPier;
                  if (!pier) return;
                  onFastTravel(pier.x, pier.z, `${pier.name} ferry pier`, pier.yaw);
                  onClose();
                }}>
                Ferry · {hud.ferryPier.name}
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoom((z) => THREEClamp(z * 1.3, 1, 14))}
              className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-white/10 cursor-pointer"
              aria-label="Zoom in"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => THREEClamp(z / 1.3, 1, 14))}
              className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-white/10 cursor-pointer"
              aria-label="Zoom out"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={centerOnPlayer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-200 text-xs font-medium border border-white/10 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Center
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-medium border border-amber-400/40 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Close (M)
            </button>
          </div>
        </div>

        {/* Interactive Canvas */}
        <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            className="block w-full h-full cursor-crosshair"
          />

          {/* Compact Legend & Hover GPS */}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
            <div className="flex flex-wrap items-center gap-3 bg-stone-950/90 border border-white/15 px-3 py-1.5 rounded-lg text-stone-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white inline-block" /> You
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" /> Partner
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-500 inline-block" /> Taxis
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Boats
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-300 inline-block" /> Mission
              </span>
            </div>

            {hoverInfo && (
              <div className="bg-stone-950/90 border border-amber-400/30 px-3 py-1.5 rounded-lg text-amber-200">
                {hoverInfo.lat.toFixed(5)}° N · {hoverInfo.lng.toFixed(5)}° E · {hoverInfo.surface} ({hoverInfo.elevM}m)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function THREEClamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
