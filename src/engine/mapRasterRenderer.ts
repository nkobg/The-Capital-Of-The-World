import * as THREE from 'three';
import { GpsCoordinate, MAP_CONFIG } from '../config/gameConfig';
import { IstanbulMapData } from './istanbulMap';
import {
  getActiveCenter,
  getTerraDemRaster,
  latLngToWorld,
  TerraDemGrid,
  worldToLatLng,
} from './istanbulRealGeo';

export interface MasterMapRaster {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  dem: TerraDemGrid;
  center: GpsCoordinate;
  worldMinX: number;
  worldMaxX: number;
  worldMinZ: number;
  worldMaxZ: number;
  pxPerMeterX: number;
  pxPerMeterZ: number;
}

let cachedRaster: MasterMapRaster | null = null;
let cachedKey = '';

export function worldToRasterPx(
  x: number,
  z: number,
  raster: MasterMapRaster,
): { px: number; py: number } {
  const gps = worldToLatLng(x, z, raster.center);
  const u = (gps.lng - raster.dem.minLng) / (raster.dem.maxLng - raster.dem.minLng);
  const v = (gps.lat - raster.dem.minLat) / (raster.dem.maxLat - raster.dem.minLat);
  return {
    px: u * raster.width,
    py: (1 - v) * raster.height,
  };
}

export function rasterPxToWorld(
  px: number,
  py: number,
  raster: MasterMapRaster,
): { x: number; z: number; lat: number; lng: number; mask: number; elevM: number } {
  const u = THREE.MathUtils.clamp(px / raster.width, 0, 1);
  const v = THREE.MathUtils.clamp(1 - py / raster.height, 0, 1);
  const lng = raster.dem.minLng + u * (raster.dem.maxLng - raster.dem.minLng);
  const lat = raster.dem.minLat + v * (raster.dem.maxLat - raster.dem.minLat);
  const world = latLngToWorld({ lat, lng }, raster.center);

  const gx = Math.min(raster.dem.width - 1, Math.max(0, Math.round(u * (raster.dem.width - 1))));
  const gy = Math.min(raster.dem.height - 1, Math.max(0, Math.round(v * (raster.dem.height - 1))));
  const idx = gy * raster.dem.width + gx;
  const mask = raster.dem.waterMask ? raster.dem.waterMask[idx] : 1;
  const elevM = raster.dem.elevations[idx] ?? 0;

  return { x: world.x, z: world.z, lat, lng, mask, elevM };
}

export function getMasterMapRaster(mapData: IstanbulMapData | null): MasterMapRaster | null {
  const dem = getTerraDemRaster();
  if (!dem) return null;

  const center = mapData?.center ?? getActiveCenter() ?? MAP_CONFIG.center;
  const colliderCount = mapData?.colliders.length ?? 0;
  const key = `${dem.width}x${dem.height}_${center.lat.toFixed(5)}_${center.lng.toFixed(5)}_${colliderCount}`;
  if (cachedRaster && cachedKey === key) {
    return cachedRaster;
  }

  const outW = dem.width * 2;
  const outH = dem.height * 2;

  // 1. Render base DEM + hillshade + contour + mask raster at native 1024x844 resolution
  const demCanvas = document.createElement('canvas');
  demCanvas.width = dem.width;
  demCanvas.height = dem.height;
  const demCtx = demCanvas.getContext('2d');
  if (!demCtx) return null;

  const img = demCtx.createImageData(dem.width, dem.height);
  const pixels = img.data;
  const w = dem.width;
  const h = dem.height;
  const waterMask = dem.waterMask;
  const elevs = dem.elevations;

  for (let demRow = 0; demRow < h; demRow++) {
    // North-up output row: demRow 0 = minLat (South) -> canvas bottom (h - 1)
    const canvasRow = h - 1 - demRow;
    const rowN = Math.min(h - 1, demRow + 1);
    const rowS = Math.max(0, demRow - 1);

    for (let col = 0; col < w; col++) {
      const idx = demRow * w + col;
      const mask = waterMask ? waterMask[idx] : 1;
      const isRoad = (mask & 2) !== 0;
      const isPier = (mask & 4) !== 0;
      const isDry = (mask & 1) !== 0;
      const isWater = !isRoad && !isPier && !isDry;

      const outIdx = (canvasRow * w + col) * 4;

      if (isWater) {
        // Check 3px coastal glow near land/piers for crisp Sea-of-Thieves-like shallow turquoise trim
        let nearCoast = false;
        if (waterMask) {
          for (let dy = -2; dy <= 2 && !nearCoast; dy += 2) {
            const nr = demRow + dy;
            if (nr < 0 || nr >= h) continue;
            for (let dx = -2; dx <= 2; dx += 2) {
              const nc = col + dx;
              if (nc < 0 || nc >= w) continue;
              const nm = waterMask[nr * w + nc];
              if ((nm & 1) !== 0 || (nm & 2) !== 0 || (nm & 4) !== 0) {
                nearCoast = true;
                break;
              }
            }
          }
        }
        const waveTex = Math.sin(col * 0.14 + demRow * 0.11) * 4;
        if (nearCoast) {
          pixels[outIdx] = Math.round(22 + waveTex);
          pixels[outIdx + 1] = Math.round(86 + waveTex);
          pixels[outIdx + 2] = Math.round(108 + waveTex);
        } else {
          pixels[outIdx] = Math.round(13 + waveTex * 0.6);
          pixels[outIdx + 1] = Math.round(50 + waveTex * 0.8);
          pixels[outIdx + 2] = Math.round(72 + waveTex);
        }
        pixels[outIdx + 3] = 255;
        continue;
      }

      const elev = Math.max(0, elevs[idx]);
      const colW = Math.max(0, col - 1);
      const colE = Math.min(w - 1, col + 1);
      const dX = (elevs[demRow * w + colE] - elevs[demRow * w + colW]) * 0.45;
      const dY = (elevs[rowN * w + col] - elevs[rowS * w + col]) * 0.45;
      const shade = THREE.MathUtils.clamp(0.88 + (-dX + dY) * 0.045, 0.62, 1.18);

      if (isRoad) {
        // Warm illuminated streets & Galata/Golden Horn bridges
        pixels[outIdx] = Math.round(THREE.MathUtils.clamp(112 * shade, 0, 255));
        pixels[outIdx + 1] = Math.round(THREE.MathUtils.clamp(100 * shade, 0, 255));
        pixels[outIdx + 2] = Math.round(THREE.MathUtils.clamp(86 * shade, 0, 255));
        pixels[outIdx + 3] = 255;
      } else if (isPier) {
        pixels[outIdx] = Math.round(THREE.MathUtils.clamp(138 * shade, 0, 255));
        pixels[outIdx + 1] = Math.round(THREE.MathUtils.clamp(128 * shade, 0, 255));
        pixels[outIdx + 2] = Math.round(THREE.MathUtils.clamp(114 * shade, 0, 255));
        pixels[outIdx + 3] = 255;
      } else {
        // Topographic Istanbul hill relief + subtle 8m contour isolines
        const elevT = THREE.MathUtils.clamp(elev / 65, 0, 1);
        const mod8 = elev % 8;
        const isContour = elev > 2 && (mod8 < 0.55 || mod8 > 7.45);
        const contourMul = isContour ? 0.84 : 1.0;

        const r = THREE.MathUtils.lerp(46, 86, elevT) * shade * contourMul;
        const g = THREE.MathUtils.lerp(44, 82, elevT) * shade * contourMul;
        const b = THREE.MathUtils.lerp(40, 68, elevT) * shade * contourMul;
        pixels[outIdx] = Math.round(THREE.MathUtils.clamp(r, 0, 255));
        pixels[outIdx + 1] = Math.round(THREE.MathUtils.clamp(g, 0, 255));
        pixels[outIdx + 2] = Math.round(THREE.MathUtils.clamp(b, 0, 255));
        pixels[outIdx + 3] = 255;
      }
    }
  }
  demCtx.putImageData(img, 0, 0);

  // 2. Composite crisp 2x master cartographic canvas with architectural footprints & landmarks
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(demCanvas, 0, 0, outW, outH);

  const sw = latLngToWorld({ lat: dem.minLat, lng: dem.minLng }, center);
  const ne = latLngToWorld({ lat: dem.maxLat, lng: dem.maxLng }, center);
  const worldSpanX = ne.x - sw.x;
  const worldSpanZ = sw.z - ne.z; // positive south - negative north

  const tempRaster: MasterMapRaster = {
    canvas,
    width: outW,
    height: outH,
    dem,
    center,
    worldMinX: sw.x,
    worldMaxX: ne.x,
    worldMinZ: ne.z,
    worldMaxZ: sw.z,
    pxPerMeterX: outW / Math.max(1, worldSpanX),
    pxPerMeterZ: outH / Math.max(1, worldSpanZ),
  };

  if (mapData) {
    // Draw OSM Parks if available
    ctx.fillStyle = 'rgba(42, 74, 46, 0.55)';
    for (const park of mapData.parks) {
      if (park.length < 3) continue;
      ctx.beginPath();
      park.forEach((pt, idx) => {
        const p = worldToRasterPx(pt.x, pt.z, tempRaster);
        if (idx === 0) ctx.moveTo(p.px, p.py);
        else ctx.lineTo(p.px, p.py);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Draw all 28,449 TerraPrinter 3MF building colliders cleanly onto master map!
    for (const c of mapData.colliders) {
      const p0 = worldToRasterPx(c.minX, c.minZ, tempRaster);
      const p1 = worldToRasterPx(c.maxX, c.maxZ, tempRaster);
      const rx = Math.min(p0.px, p1.px);
      const ry = Math.min(p0.py, p1.py);
      const rw = Math.max(1.2, Math.abs(p1.px - p0.px));
      const rh = Math.max(1.2, Math.abs(p1.py - p0.py));

      const heightBoost = THREE.MathUtils.clamp(c.maxY / 55, 0, 1);
      ctx.fillStyle = `rgb(${Math.round(34 + heightBoost * 24)}, ${Math.round(30 + heightBoost * 20)}, ${Math.round(27 + heightBoost * 16)})`;
      ctx.fillRect(rx, ry, rw, rh);

      if (rw > 3 && rh > 3) {
        ctx.strokeStyle = 'rgba(218, 193, 152, 0.22)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }

    // Highlight Galata Tower real stone cylinder on map
    if (mapData.terraManifest?.galataTower) {
      const gt = mapData.terraManifest.galataTower;
      const gp = worldToRasterPx(gt.x, gt.z, tempRaster);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(gp.px, gp.py, Math.max(4.5, gt.radiusM * tempRaster.pxPerMeterX * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  cachedRaster = tempRaster;
  cachedKey = key;
  return cachedRaster;
}
