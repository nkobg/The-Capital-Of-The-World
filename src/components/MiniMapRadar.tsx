import { useEffect, useRef } from 'react';
import { HudSnapshot } from '../engine/IstanbulGameEngine';
import { IstanbulMapData } from '../engine/istanbulMap';
import { getMasterMapRaster, worldToRasterPx } from '../engine/mapRasterRenderer';

interface MiniMapRadarProps {
  hud: HudSnapshot;
  mapData: IstanbulMapData | null;
  onOpenFullMap?: () => void;
}

export function MiniMapRadar({ hud, mapData, onOpenFullMap }: MiniMapRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 156;
    const half = size * 0.5;
    const scale = 0.40; // radar display pixels per meter (~390m diameter so waterfront stays visible)

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0d3247';
    ctx.fillRect(0, 0, size, size);

    const raster = getMasterMapRaster(mapData);

    if (raster) {
      const playerPx = worldToRasterPx(hud.playerX, hud.playerZ, raster);
      const viewMeters = size / scale;
      const srcW = viewMeters * raster.pxPerMeterX;
      const srcH = viewMeters * raster.pxPerMeterZ;
      const srcX = playerPx.px - srcW * 0.5;
      const srcY = playerPx.py - srcH * 0.5;

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(raster.canvas, srcX, srcY, srcW, srcH, 0, 0, size, size);
      ctx.restore();
    } else if (mapData) {
      // Fallback vector view when DEM has not loaded
      ctx.save();
      ctx.translate(half, half);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-half, -half, size, size);

      ctx.fillStyle = '#0c3547';
      for (const poly of mapData.waterPolygons) {
        if (poly.length < 3) continue;
        ctx.beginPath();
        poly.forEach((pt, idx) => {
          const sx = (pt.x - hud.playerX) * scale;
          const sy = (pt.z - hud.playerZ) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of mapData.roads) {
        ctx.strokeStyle = road.kind === 'tram' ? '#991b1b' : '#57534e';
        ctx.lineWidth = Math.max(1.8, road.width * scale * 0.65);
        ctx.beginPath();
        road.points.forEach((pt, idx) => {
          const sx = (pt.x - hud.playerX) * scale;
          const sy = (pt.z - hud.playerZ) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(half, half);

    // Nearby Yellow Taxis
    ctx.fillStyle = '#f59e0b';
    for (const t of hud.taxis) {
      const tx = (t.x - hud.playerX) * scale;
      const ty = (t.z - hud.playerZ) * scale;
      ctx.fillRect(tx - 2.2, ty - 2.2, 4.4, 4.4);
    }

    // Cabin RIB Boats on Bosphorus (outlined sky-cyan pins; clamp nearby boats to edge)
    if (hud.boats) {
      for (const b of hud.boats) {
        let bx = (b.x - hud.playerX) * scale;
        let by = (b.z - hud.playerZ) * scale;
        const dist = Math.hypot(bx, by);
        const rim = half - 7;
        const clamped = dist > rim;
        if (clamped && dist < 120) {
          bx = (bx / dist) * rim;
          by = (by / dist) * rim;
        }
        if (!clamped || dist < 120) {
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#082f49';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(bx, by, clamped ? 2.8 : 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Partner dot
    const px = (hud.partnerX - hud.playerX) * scale;
    const py = (hud.partnerZ - hud.playerZ) * scale;
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Active Mission GPS Waypoint
    if (hud.activeMission && hud.waypointDistanceM > 0) {
      let wx = (hud.waypointX - hud.playerX) * scale;
      let wy = (hud.waypointZ - hud.playerZ) * scale;
      const dist = Math.hypot(wx, wy);
      const maxR = half - 10;
      if (dist > maxR) {
        wx = (wx / dist) * maxR;
        wy = (wy / dist) * maxR;
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(wx, wy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Player direction chevron at center
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6.8);
    ctx.lineTo(5.0, 5.0);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.0, 5.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, [hud, mapData]);

  return (
    <div className="flex flex-col items-start gap-1.5 pointer-events-auto">
      <button
        type="button"
        onClick={onOpenFullMap}
        title="Open Full Istanbul Map (M)"
        className="group relative w-[156px] h-[156px] rounded-xl overflow-hidden border-2 border-amber-400/55 hover:border-amber-300 bg-stone-950 shadow-lg cursor-pointer transition-colors"
      >
        <canvas ref={canvasRef} width={156} height={156} className="block w-full h-full" />
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-mono-tabular font-semibold text-amber-200 bg-stone-950/85 px-1.5 py-0.5 rounded">
          N
        </div>
        <div className="absolute top-1.5 right-1.5 text-[9px] font-mono-tabular font-bold tracking-wide text-amber-300 bg-stone-950/85 px-1.5 py-0.5 rounded border border-amber-400/30">
          M
        </div>
        {hud.activeMission && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[11px] font-mono-tabular font-semibold text-amber-300 bg-stone-950/90 px-2 py-0.5 rounded whitespace-nowrap">
            {hud.waypointDistanceM}m
          </div>
        )}
      </button>
      <div className="pointer-events-none text-[11px] font-mono-tabular text-stone-300 bg-stone-950/85 px-2.5 py-1 rounded border border-white/10">
        {hud.lat.toFixed(4)}° N · {hud.lng.toFixed(4)}° E
      </div>
    </div>
  );
}
