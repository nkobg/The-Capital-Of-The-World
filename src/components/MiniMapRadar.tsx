import { useEffect, useRef } from 'react';
import { HudSnapshot } from '../engine/IstanbulGameEngine';
import { IstanbulMapData } from '../engine/istanbulMap';

interface MiniMapRadarProps {
  hud: HudSnapshot;
  mapData: IstanbulMapData | null;
}

export function MiniMapRadar({ hud, mapData }: MiniMapRadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 156;
    const half = size * 0.5;
    const scale = 0.55; // pixels per meter

    ctx.clearRect(0, 0, size, size);

    // Base Istanbul land surface
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);

    if (mapData) {
      // 1. Real WGS84 / OSM Water Polygons (Bosphorus, Golden Horn, Sea of Marmara)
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

      // 2. Real OSM Ferry Piers over water
      ctx.fillStyle = '#44403c';
      for (const pier of mapData.piers) {
        if (pier.length < 3) continue;
        ctx.beginPath();
        pier.forEach((pt, idx) => {
          const sx = (pt.x - hud.playerX) * scale;
          const sy = (pt.z - hud.playerZ) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }

      // 3. Real Bridges (e.g. Galata Bridge across Golden Horn)
      ctx.strokeStyle = '#78716c';
      ctx.lineCap = 'butt';
      for (const br of mapData.bridges) {
        ctx.lineWidth = Math.max(4, br.halfWidth * 2 * scale);
        ctx.beginPath();
        ctx.moveTo((br.start.x - hud.playerX) * scale, (br.start.z - hud.playerZ) * scale);
        ctx.lineTo((br.end.x - hud.playerX) * scale, (br.end.z - hud.playerZ) * scale);
        ctx.stroke();
      }

      // 4. Real OSM Green Parks & Gardens
      ctx.fillStyle = '#243c24';
      for (const park of mapData.parks) {
        if (park.length < 3) continue;
        ctx.beginPath();
        park.forEach((pt, idx) => {
          const sx = (pt.x - hud.playerX) * scale;
          const sy = (pt.z - hud.playerZ) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }

      // 5. Real OSM Roads & Tramway Lines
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

      // 6. Real OSM Building Footprints (mosques highlighted subtly)
      for (const b of mapData.buildings) {
        if (b.polygon.length < 3) continue;
        ctx.fillStyle = b.kind === 'mosque' ? '#44403c' : '#292524';
        ctx.beginPath();
        b.polygon.forEach((pt, idx) => {
          const sx = (pt.x - hud.playerX) * scale;
          const sy = (pt.z - hud.playerZ) * scale;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fill();
      }
    }

    // Nearby Yellow Taxis
    ctx.fillStyle = '#f59e0b';
    for (const t of hud.taxis) {
      const tx = (t.x - hud.playerX) * scale;
      const ty = (t.z - hud.playerZ) * scale;
      ctx.fillRect(tx - 2, ty - 2, 4, 4);
    }

    // Partner dot
    const px = (hud.partnerX - hud.playerX) * scale;
    const py = (hud.partnerZ - hud.playerZ) * scale;
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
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
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Player direction chevron at center
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }, [hud, mapData]);

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="relative w-[156px] h-[156px] rounded-xl overflow-hidden border-2 border-amber-400/50 bg-stone-950 shadow-lg">
        <canvas ref={canvasRef} width={156} height={156} className="block w-full h-full" />
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-mono-tabular font-semibold text-amber-200 bg-stone-950/85 px-1.5 py-0.5 rounded">
          N
        </div>
        {hud.activeMission && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[11px] font-mono-tabular font-semibold text-amber-300 bg-stone-950/90 px-2 py-0.5 rounded whitespace-nowrap">
            {hud.waypointDistanceM}m
          </div>
        )}
      </div>
      <div className="text-[11px] font-mono-tabular text-stone-300 bg-stone-950/85 px-2.5 py-1 rounded border border-white/10">
        {hud.lat.toFixed(4)}° N · {hud.lng.toFixed(4)}° E
      </div>
    </div>
  );
}
