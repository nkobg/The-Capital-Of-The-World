import * as THREE from 'three';

// Fast deterministic integer hash -> [0, 1)
function hash2(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

// Tileable 2D value noise on periodic lattice [0..1)
function tileNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, freq, seed);
  const n10 = hash2(x0 + 1, y0, freq, seed);
  const n01 = hash2(x0, y0 + 1, freq, seed);
  const n11 = hash2(x0 + 1, y0 + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Converts a scalar heightfield [0..1] into a crisp tileable Tangent-Space Normal Map DataTexture.
 */
function bakeTangentNormalMap(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      // 3x3 Sobel gradient for smooth anti-aliased tangent normals
      const tl = heights[ym * size + xm];
      const t = heights[ym * size + x];
      const tr = heights[ym * size + xp];
      const l = heights[row + xm];
      const r = heights[row + xp];
      const bl = heights[yp * size + xm];
      const b = heights[yp * size + x];
      const br = heights[yp * size + xp];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      let nx = -dX;
      let ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      const nzz = nz * invLen;

      const idx = (row + x) * 4;
      rgba[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      rgba[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      rgba[idx + 2] = Math.round((nzz * 0.5 + 0.5) * 255);
      rgba[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 Photorealistic Aeolian Wind-Rippled Sand & Crystalline Grain PBR Set:
 * Crisp asymmetric wind-dune ripples + individual quartz/shell grain sparkle + Sobel tangent normal map.
 */
export function createUltraSandPbrMaps(maxAniso: number): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 1024;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Macro dune undulation + wind-warped aeolian ripples (asymmetric slip-face wavelets)
      const macro = tileFbm(u, v, 4, 3, 11);
      const warp = tileFbm(u + 0.31, v + 0.17, 6, 3, 29);
      const phase = (v * 18 + u * 6 + warp * 1.45) * Math.PI * 2;
      // Sharp crest, curved trough (characteristic Sketchfab sand ripple profile)
      const rippleRaw = Math.sin(phase) + 0.34 * Math.sin(phase * 2.0 - 0.65);
      const ripple = (rippleRaw * 0.5 + 0.5) * 0.62;

      // Fine crystalline quartz grain & micro-shell flecks
      const micro1 = hash2(x, y, size, 71);
      const micro2 = tileNoise(u, v, 128, 103);
      const grainBump = micro1 * 0.24 + micro2 * 0.16;

      const h = THREE.MathUtils.clamp(macro * 0.32 + ripple * 0.46 + grainBump * 0.22, 0, 1);
      const idx = y * size + x;
      heights[idx] = h;

      // Warm golden Aegean/Bosphorus sand palette with trough AO & bright crest mineral highlights
      const crestBoost = THREE.MathUtils.clamp((h - 0.32) * 1.15, 0, 1);
      const grainVar = (micro1 - 0.5) * 26;
      const darkFleck = micro1 > 0.965 ? -36 : micro1 < 0.04 ? 22 : 0; // shell & basalt grains

      const r = THREE.MathUtils.clamp(192 + crestBoost * 36 + grainVar + darkFleck, 0, 255);
      const g = THREE.MathUtils.clamp(171 + crestBoost * 34 + grainVar * 0.9 + darkFleck, 0, 255);
      const b = THREE.MathUtils.clamp(132 + crestBoost * 28 + grainVar * 0.75 + darkFleck, 0, 255);

      const p = idx * 4;
      albedo[p] = Math.round(r);
      albedo[p + 1] = Math.round(g);
      albedo[p + 2] = Math.round(b);
      albedo[p + 3] = 255;

      // Dry sand troughs matte (~238), quartz crystal glints sharp specular (~55) on random sand grains!
      const isSparkle = micro1 > 0.982;
      const rv = isSparkle ? 55 : Math.round(234 - crestBoost * 24 - micro2 * 18);
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [map, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const normalMap = bakeTangentNormalMap(heights, size, 3.6, maxAniso);
  return { map, normalMap, roughnessMap };
}

/**
 * 1024x1024 Sedimentary Earth, Sand & Coastal Bedrock Base Map for Full Terrain Mesh.
 * Uses vertex color tinting for shoreline gold sand vs inland hillside stone & turf.
 */
export function createUltraTerrainPbrMaps(maxAniso: number): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 1024;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 6, 4, 211);
      const warp = tileFbm(u + 0.19, v + 0.43, 12, 3, 307);
      const ripple = Math.sin((u * 14 + v * 10 + warp * 1.3) * Math.PI * 2) * 0.5 + 0.5;
      const grit = hash2(x, y, size, 409) * 0.35 + tileNoise(u, v, 96, 503) * 0.65;

      const h = macro * 0.42 + ripple * 0.33 + grit * 0.25;
      const idx = y * size + x;
      heights[idx] = h;

      // Neutral high-value sedimentary albedo (vertexColors supply beach gold / seabed / upland olive)
      const val = THREE.MathUtils.clamp(196 + (h - 0.5) * 68 + (grit - 0.5) * 26, 140, 250);
      const p = idx * 4;
      albedo[p] = Math.round(val);
      albedo[p + 1] = Math.round(val * 0.99);
      albedo[p + 2] = Math.round(val * 0.96);
      albedo[p + 3] = 255;

      const rv = THREE.MathUtils.clamp(Math.round(238 - grit * 42 - ripple * 16), 140, 248);
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [map, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const normalMap = bakeTangentNormalMap(heights, size, 4.2, maxAniso);
  return { map, normalMap, roughnessMap };
}

/**
 * 1024x1024 Seamless Multi-Octave Ocean Capillary Normal Map for Crisp 4K Sun Reflections ("Deniz Dalgası").
 */
export function createWaterWaveNormalMap(maxAniso: number): THREE.DataTexture {
  const size = 512;
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Sharp multi-directional wind wavelets + fine capillary chop
      const d1 = Math.sin((u * 6 + v * 4 + tileFbm(u, v, 4, 2, 13) * 0.5) * Math.PI * 2);
      const d2 = Math.cos((u * 11 - v * 9 + tileFbm(u + 0.5, v, 6, 2, 37) * 0.4) * Math.PI * 2);
      const d3 = Math.sin((u * 23 + v * 17) * Math.PI * 2) * 0.35;
      const d4 = (tileFbm(u, v, 16, 3, 83) - 0.5) * 1.4;
      const sharpen = Math.pow(Math.abs(d1 * 0.5 + 0.5), 1.45) * 0.55;
      heights[y * size + x] = THREE.MathUtils.clamp(
        0.5 + sharpen * 0.25 + d2 * 0.14 + d3 * 0.08 + d4 * 0.18,
        0,
        1,
      );
    }
  }

  return bakeTangentNormalMap(heights, size, 5.2, maxAniso);
}

/**
 * 512x512 Tileable Cellular Lacy Seafoam Mask Texture for Shoreline Surf & Breaking Crest Whitecaps.
 */
export function createSeafoamMaskTexture(maxAniso: number): THREE.DataTexture {
  const size = 512;
  const rgba = new Uint8Array(size * size * 4);

  // Tileable Worley cellular bubble distance + FBM lacy perforation
  const cells = 12;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cy * cells + cx;
      ptsX[idx] = cx + 0.15 + hash2(cx, cy, cells, 19) * 0.7;
      ptsY[idx] = cy + 0.15 + hash2(cx, cy, cells, 61) * 0.7;
    }
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const gy = v * cells;
    const iy = Math.floor(gy);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const gx = u * cells;
      const ix = Math.floor(gx);

      let minD1 = 99;
      let minD2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % cells + cells) % cells;
          const cy = ((iy + oy) % cells + cells) % cells;
          const pIdx = cy * cells + cx;
          const px = ptsX[pIdx] + (ix + ox - cx);
          const py = ptsY[pIdx] + (iy + oy - cy);
          const d = Math.hypot(gx - px, gy - py);
          if (d < minD1) {
            minD2 = minD1;
            minD1 = d;
          } else if (d < minD2) {
            minD2 = d;
          }
        }
      }

      // Thin lacy foam web along Voronoi cell borders + micro bubbles
      const web = THREE.MathUtils.smoothstep(minD2 - minD1, 0.02, 0.24);
      const ridge = 1.0 - web;
      const detail = tileFbm(u, v, 8, 3, 99);
      const fine = hash2(x, y, size, 127) * 0.18;
      const mask = THREE.MathUtils.clamp(ridge * 0.72 + detail * 0.42 + fine - 0.12, 0, 1);

      const p = (y * size + x) * 4;
      const b = Math.round(mask * 255);
      rgba[p] = b;
      rgba[p + 1] = b;
      rgba[p + 2] = b;
      rgba[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 Genoese Rubble-Stone Masonry PBR Set matching Galata Tower (galata02_479269b9.webp):
 * Irregular multi-toned fieldstone courses, deep mortar beds, vertical rainwater stains & limestone highlights.
 */
export function createGalataMasonryPbrMaps(maxAniso: number): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 1024;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  const rows = 28;
  const cols = 18;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const gy = y / cellH;
    const iy = Math.floor(gy);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const rowOffset = (iy % 2) * 0.5;
      const gx = x / cellW + rowOffset;
      const ix = Math.floor(gx);

      let minD1 = 99;
      let minD2 = 99;
      let winCellId = 0;

      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cy = ((iy + oy) % rows + rows) % rows;
          const cx = ((ix + ox) % cols + cols) % cols;
          const jx = 0.22 + hash2(cx, cy, 64, 13) * 0.56;
          const jy = 0.25 + hash2(cx, cy, 64, 41) * 0.50;
          const px = ix + ox + jx;
          const py = iy + oy + jy;
          const d = Math.hypot((gx - px) * 0.78, (gy - py) * 1.15);
          if (d < minD1) {
            minD2 = minD1;
            minD1 = d;
            winCellId = cy * 97 + cx * 31;
          } else if (d < minD2) {
            minD2 = d;
          }
        }
      }

      const edgeDist = minD2 - minD1;
      const isMortar = THREE.MathUtils.smoothstep(edgeDist, 0.04, 0.14);
      const stoneSeed = hash2(winCellId, winCellId >> 2, 256, 77);
      const macroWeather = tileFbm(u, v, 5, 3, 91);
      const verticalStreaks = tileFbm(u * 2.5, v * 0.4, 8, 2, 117);
      const microChisel = hash2(x, y, size, 151) * 0.12 + tileNoise(u, v, 64, 181) * 0.15;

      const idx = y * size + x;
      heights[idx] = THREE.MathUtils.clamp(isMortar * (0.55 + stoneSeed * 0.30) + microChisel, 0, 1);

      let sr = 148 + (stoneSeed - 0.5) * 64;
      let sg = 138 + (stoneSeed - 0.5) * 58;
      let sb = 123 + (stoneSeed - 0.5) * 52;
      if (stoneSeed > 0.72) {
        sr += 26;
        sg += 25;
        sb += 20;
      } else if (stoneSeed < 0.24) {
        sr -= 28;
        sg -= 26;
        sb -= 22;
      }

      const mortarR = 166;
      const mortarG = 158;
      const mortarB = 145;
      const weatherDarken = 0.78 + macroWeather * 0.26 - Math.max(0, verticalStreaks - 0.58) * 0.45;
      const grain = (microChisel - 0.12) * 55;

      const r = THREE.MathUtils.clamp(THREE.MathUtils.lerp(mortarR, sr, isMortar) * weatherDarken + grain, 32, 245);
      const g = THREE.MathUtils.clamp(THREE.MathUtils.lerp(mortarG, sg, isMortar) * weatherDarken + grain, 30, 240);
      const b = THREE.MathUtils.clamp(THREE.MathUtils.lerp(mortarB, sb, isMortar) * weatherDarken + grain, 28, 232);

      const p = idx * 4;
      albedo[p] = Math.round(r);
      albedo[p + 1] = Math.round(g);
      albedo[p + 2] = Math.round(b);
      albedo[p + 3] = 255;

      const rv = Math.round(THREE.MathUtils.clamp(224 - isMortar * 24 + (1 - macroWeather) * 18, 150, 248));
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [map, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const normalMap = bakeTangentNormalMap(heights, size, 4.8, maxAniso);
  return { map, normalMap, roughnessMap };
}

/**
 * 512x512 Weathered Zinc/Lead Standing-Seam Roof Texture for Galata Tower Conical Cap.
 */
export function createGalataLeadRoofPbrMaps(maxAniso: number): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 512;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  const panelsU = 24;
  const coursesV = 8;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const coursePhase = (v * coursesV) % 1;
    const horizSeam = coursePhase < 0.04 ? 1 : 0;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const panelPhase = (u * panelsU) % 1;
      const seamDist = Math.min(panelPhase, 1 - panelPhase);
      const standingRib = 1 - THREE.MathUtils.smoothstep(seamDist, 0.03, 0.11);
      const patina = tileFbm(u, v, 8, 3, 223);
      const idx = y * size + x;
      heights[idx] = THREE.MathUtils.clamp(0.45 + standingRib * 0.42 - horizSeam * 0.16 + patina * 0.12, 0, 1);

      const base = 92 + patina * 34 - standingRib * 18 - horizSeam * 14;
      const p = idx * 4;
      albedo[p] = Math.round(base * 0.94);
      albedo[p + 1] = Math.round(base * 1.02);
      albedo[p + 2] = Math.round(base * 1.12);
      albedo[p + 3] = 255;

      const rv = Math.round(125 + patina * 55 + standingRib * 22);
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [map, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const normalMap = bakeTangentNormalMap(heights, size, 3.8, maxAniso);
  return { map, normalMap, roughnessMap };
}

export type CatCoatVariant = 'tabby-grey' | 'ginger-tabby' | 'calico' | 'tuxedo';

export interface CatCoatMaps {
  bodyMap: THREE.CanvasTexture;
  headMap: THREE.CanvasTexture;
  furBumpMap: THREE.CanvasTexture;
  eyeMap: THREE.CanvasTexture;
}

/**
 * 4 Curated Feline Fur & Iris Coat Packages matching real-world reference `images_40cb5e96.jpg`
 * (Silver-Grey Mackerel Tabby & White) plus 3 Istanbul street-cat variations (Ginger Sarman, Calico, Tuxedo).
 */
export function createCatCoatPbrMaps(variant: CatCoatVariant, maxAniso: number): CatCoatMaps {
  const size = 512;
  const bodyCanvas = document.createElement('canvas');
  const headCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  bodyCanvas.width = headCanvas.width = bumpCanvas.width = size;
  bodyCanvas.height = headCanvas.height = bumpCanvas.height = size;

  const bCtx = bodyCanvas.getContext('2d')!;
  const hCtx = headCanvas.getContext('2d')!;
  const mCtx = bumpCanvas.getContext('2d')!;

  const palettes: Record<
    CatCoatVariant,
    {
      baseHex: string;
      stripeHex: string;
      highlightHex: string;
      whiteHex: string;
      patchB?: string;
      eyeOuter: string;
      eyeInner: string;
    }
  > = {
    // Reference cat (images_40cb5e96.jpg): cool grey-brown mackerel tabby with crisp white bib/blaze/socks
    'tabby-grey': {
      baseHex: '#7d776d',
      stripeHex: '#2f2d2a',
      highlightHex: '#b3aa9c',
      whiteHex: '#f4f2ec',
      eyeOuter: '#738c26',
      eyeInner: '#d8e354',
    },
    // Istanbul Sarman Ginger Marmalade Tabby & Cream
    'ginger-tabby': {
      baseHex: '#d9843b',
      stripeHex: '#943c12',
      highlightHex: '#f0b673',
      whiteHex: '#fcf5e8',
      eyeOuter: '#b46f12',
      eyeInner: '#f4c948',
    },
    // Istanbul Üç Renkli Tekir (Snow-white base with ginger-fox & espresso patches)
    calico: {
      baseHex: '#f3efe6',
      stripeHex: '#d46322',
      highlightHex: '#f7f4ec',
      whiteHex: '#f7f4ec',
      patchB: '#262322',
      eyeOuter: '#9e7c1c',
      eyeInner: '#ebd14c',
    },
    // Midnight Black Tuxedo & Snow Bib
    tuxedo: {
      baseHex: '#202226',
      stripeHex: '#121316',
      highlightHex: '#3e434d',
      whiteHex: '#f5f6f7',
      eyeOuter: '#478c28',
      eyeInner: '#a8e64c',
    },
  };

  const pal = palettes[variant];

  // --- 1. BODY & TAIL FUR MAP (u=0/1 ventral belly, u=0.5 dorsal spine; y=0 chest/neck, y=512 rump) ---
  bCtx.fillStyle = pal.baseHex;
  bCtx.fillRect(0, 0, size, size);

  if (variant === 'tabby-grey' || variant === 'ginger-tabby') {
    // Dark dorsal eel stripe down center back (x = 256)
    const dorsalGrad = bCtx.createLinearGradient(205, 0, 307, 0);
    dorsalGrad.addColorStop(0, 'rgba(0,0,0,0)');
    dorsalGrad.addColorStop(0.5, pal.stripeHex);
    dorsalGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = dorsalGrad;
    bCtx.fillRect(205, 0, 102, size);

    // Classic Mackerel Tabby Vertical Flank Tiger Stripes curving from spine toward flanks
    bCtx.strokeStyle = pal.stripeHex;
    for (let s = 0; s < 14; s++) {
      const y = 18 + s * 35;
      const thick = 8 + ((s * 7) % 7);
      bCtx.lineWidth = thick;
      bCtx.globalAlpha = 0.78;
      bCtx.beginPath();
      bCtx.moveTo(256, y);
      bCtx.quadraticCurveTo(168, y + 18, 74, y + 8);
      bCtx.moveTo(256, y);
      bCtx.quadraticCurveTo(344, y + 18, 438, y + 8);
      bCtx.stroke();

      // Interleaving pale agouti ticking bands
      bCtx.strokeStyle = pal.highlightHex;
      bCtx.lineWidth = 4;
      bCtx.globalAlpha = 0.42;
      bCtx.beginPath();
      bCtx.moveTo(256, y + 16);
      bCtx.quadraticCurveTo(174, y + 32, 86, y + 22);
      bCtx.moveTo(256, y + 16);
      bCtx.quadraticCurveTo(338, y + 32, 426, y + 22);
      bCtx.stroke();
      bCtx.strokeStyle = pal.stripeHex;
    }
    bCtx.globalAlpha = 1;
  } else if (variant === 'calico') {
    // Bold organic tricolor calico patches over snow-white base coat
    const patches: Array<[number, number, number, number, string]> = [
      [256, 130, 128, 92, pal.stripeHex],
      [182, 260, 96, 86, pal.patchB!],
      [335, 310, 112, 95, pal.stripeHex],
      [240, 425, 118, 72, pal.patchB!],
      [130, 80, 62, 54, pal.patchB!],
    ];
    for (const [px, py, rx, ry, col] of patches) {
      bCtx.fillStyle = col;
      bCtx.beginPath();
      bCtx.ellipse(px, py, rx, ry, (px % 5) * 0.25, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (variant === 'tuxedo') {
    // Subtle charcoal sheen along shoulders and spine
    const sheen = bCtx.createLinearGradient(0, 0, size, 0);
    sheen.addColorStop(0.2, pal.baseHex);
    sheen.addColorStop(0.5, pal.highlightHex);
    sheen.addColorStop(0.8, pal.baseHex);
    bCtx.fillStyle = sheen;
    bCtx.fillRect(0, 0, size, size);
  }

  // Soft snow-white ventral belly & deep chest bib at ventral margins (x near 0 & 512, flaring at neck y<210)
  for (const edgeX of [0, size]) {
    const bellyGrad = bCtx.createLinearGradient(edgeX, 0, edgeX === 0 ? 115 : size - 115, 0);
    bellyGrad.addColorStop(0, pal.whiteHex);
    bellyGrad.addColorStop(0.62, pal.whiteHex);
    bellyGrad.addColorStop(1, 'rgba(255,255,255,0)');
    bCtx.fillStyle = bellyGrad;
    bCtx.fillRect(edgeX === 0 ? 0 : size - 115, 0, 115, size);

    // Wide white chest bib tapering back beneath throat/forelegs
    const bibGrad = bCtx.createRadialGradient(edgeX, 34, 18, edgeX, 55, 175);
    bibGrad.addColorStop(0, pal.whiteHex);
    bibGrad.addColorStop(0.68, pal.whiteHex);
    bibGrad.addColorStop(1, 'rgba(255,255,255,0)');
    bCtx.fillStyle = bibGrad;
    bCtx.fillRect(0, 0, size, 240);
  }

  // --- 2. HEAD FACE & CROWN MAP (u=0.5 centered at x=256 is face front, y=0 top of crown, y=512 chin) ---
  hCtx.fillStyle = pal.baseHex;
  hCtx.fillRect(0, 0, size, size);

  if (variant === 'tabby-grey' || variant === 'ginger-tabby') {
    // Forehead tabby "M" crown stripes + cheek mascara markings
    hCtx.strokeStyle = pal.stripeHex;
    hCtx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      hCtx.lineWidth = 7;
      hCtx.beginPath();
      hCtx.moveTo(256 + dir * 18, 178);
      hCtx.quadraticCurveTo(256 + dir * 24, 108, 256 + dir * 12, 36);
      hCtx.moveTo(256 + dir * 44, 188);
      hCtx.quadraticCurveTo(256 + dir * 68, 118, 256 + dir * 42, 42);
      hCtx.stroke();

      // Cheek bars extending from outer eye corners
      hCtx.lineWidth = 5;
      hCtx.beginPath();
      hCtx.moveTo(256 + dir * 56, 254);
      hCtx.quadraticCurveTo(256 + dir * 112, 276, 256 + dir * 165, 294);
      hCtx.moveTo(256 + dir * 52, 276);
      hCtx.quadraticCurveTo(256 + dir * 105, 304, 256 + dir * 156, 326);
      hCtx.stroke();
    }
    // Crown center stripe
    hCtx.lineWidth = 6;
    hCtx.beginPath();
    hCtx.moveTo(256, 174);
    hCtx.lineTo(256, 38);
    hCtx.stroke();
  } else if (variant === 'calico') {
    // Bold asymmetric left-orange / right-black calico cap over white face
    hCtx.fillStyle = pal.stripeHex;
    hCtx.beginPath();
    hCtx.ellipse(158, 155, 118, 138, -0.25, 0, Math.PI * 2);
    hCtx.fill();

    hCtx.fillStyle = pal.patchB!;
    hCtx.beginPath();
    hCtx.ellipse(358, 165, 116, 142, 0.25, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Iconic inverted-V white face blaze + white whisker muzzle & chin (all coats!)
  hCtx.fillStyle = pal.whiteHex;
  hCtx.beginPath();
  hCtx.moveTo(256, 206);
  hCtx.quadraticCurveTo(298, 266, 358, 344);
  hCtx.lineTo(358, 512);
  hCtx.lineTo(154, 512);
  hCtx.lineTo(154, 344);
  hCtx.quadraticCurveTo(214, 266, 256, 206);
  hCtx.closePath();
  hCtx.fill();

  // --- 3. FUR HAIR-STROKE GRAIN (subtle silky anisotropic hair lines on body, head, and bump map) ---
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9500; i++) {
    const x = (i * 197 + (i >> 4) * 53) % size;
    const y = (i * 131 + (i >> 5) * 89) % size;
    const len = 7 + (i % 7);
    const tilt = ((i % 7) - 3) * 0.45;
    const bright = i % 2 === 0;

    bCtx.strokeStyle = bright ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.075)';
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + tilt, y + len);
    bCtx.stroke();

    hCtx.strokeStyle = bright ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.065)';
    hCtx.lineWidth = 1.1;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + tilt, y + len * 0.85);
    hCtx.stroke();

    const g = 100 + ((i * 29) % 105);
    mCtx.strokeStyle = `rgb(${g},${g},${g})`;
    mCtx.lineWidth = 1.3;
    mCtx.beginPath();
    mCtx.moveTo(x, y);
    mCtx.lineTo(x + tilt, y + len);
    mCtx.stroke();
  }

  // --- 4. EXPRESSIVE FELINE IRIS & SLIT PUPIL MAP (256x256) ---
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 256;
  eyeCanvas.height = 256;
  const eCtx = eyeCanvas.getContext('2d')!;
  eCtx.fillStyle = '#0d0f11';
  eCtx.fillRect(0, 0, 256, 256);

  const irisGrad = eCtx.createRadialGradient(128, 128, 18, 128, 128, 108);
  irisGrad.addColorStop(0, pal.eyeInner);
  irisGrad.addColorStop(0.68, pal.eyeOuter);
  irisGrad.addColorStop(0.95, '#1b2410');
  irisGrad.addColorStop(1, '#0c0e0c');
  eCtx.fillStyle = irisGrad;
  eCtx.beginPath();
  eCtx.arc(128, 128, 108, 0, Math.PI * 2);
  eCtx.fill();

  // Sharp vertical cat slit pupil
  eCtx.fillStyle = '#050507';
  eCtx.beginPath();
  eCtx.ellipse(128, 128, 22, 80, 0, 0, Math.PI * 2);
  eCtx.fill();

  // Glossy sunlight corneal catchlight
  eCtx.fillStyle = 'rgba(255, 255, 252, 0.92)';
  eCtx.beginPath();
  eCtx.arc(154, 96, 15, 0, Math.PI * 2);
  eCtx.fill();
  eCtx.beginPath();
  eCtx.arc(105, 158, 7, 0, Math.PI * 2);
  eCtx.fill();

  const bodyMap = new THREE.CanvasTexture(bodyCanvas);
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  const headMap = new THREE.CanvasTexture(headCanvas);
  headMap.colorSpace = THREE.SRGBColorSpace;
  const furBumpMap = new THREE.CanvasTexture(bumpCanvas);
  furBumpMap.colorSpace = THREE.NoColorSpace;
  const eyeMap = new THREE.CanvasTexture(eyeCanvas);
  eyeMap.colorSpace = THREE.SRGBColorSpace;

  for (const t of [bodyMap, headMap, furBumpMap, eyeMap]) {
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }
  bodyMap.wrapS = THREE.RepeatWrapping;
  furBumpMap.wrapS = THREE.RepeatWrapping;
  furBumpMap.wrapT = THREE.RepeatWrapping;

  return { bodyMap, headMap, furBumpMap, eyeMap };
}

export interface TurkishArchitecturePbrAtlas {
  facadeMap: THREE.CanvasTexture;
  facadeNormalMap: THREE.DataTexture;
  facadeRoughnessMap: THREE.CanvasTexture;
  facadeEmissiveMap: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofNormalMap: THREE.DataTexture;
  roofRoughnessMap: THREE.CanvasTexture;
}

/**
 * 2048x2048 4-Band Architectural Facade PBR Package:
 * Renders an immediate 4-band procedural stone/masonry/glass atlas (so frame 0 is never blank),
 * then composites clean cropped architectural bays from `/assets/aistudio/image_8837ea5c.png`
 * (Beyoğlu historic stone & arched shopfronts) and `/assets/aistudio/image_a2b30689.png`
 * (urban curtain-wall glass & brick facades) and bakes high-detail Sobel normal & roughness maps.
 *
 * V-axis layout (4 distinct architectural bands, each 512px tall):
 *   Band 0 (y:    0.. 512): Historic Beyoğlu Carvings & Balcony Stone (image_8837ea5c.png)
 *   Band 1 (y:  512..1024): Beyoğlu Pilaster Arcade & Ochre Townhouse (image_8837ea5c.png)
 *   Band 2 (y: 1024..1536): Historic Weathered Ashlar Brick/Stone Masonry (image_a2b30689.png)
 *   Band 3 (y: 1536..2048): Modern Urban Curtain-Wall Glass & Concrete (image_a2b30689.png)
 */
export function createTurkishArchitecturePbrAtlas(
  maxAniso: number,
): TurkishArchitecturePbrAtlas {
  const size = 2048;
  const bandH = 512;
  const alCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  const eCanvas = document.createElement('canvas');
  alCanvas.width = hCanvas.width = rCanvas.width = size;
  alCanvas.height = hCanvas.height = rCanvas.height = size;
  eCanvas.width = 512;
  eCanvas.height = 512;

  const alCtx = alCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const eCtx = eCanvas.getContext('2d')!;

  // Zero artificial emissive glow on buildings (all lighting is sunlight + sky reflection)
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);

  // --- Immediate crisp procedural baseline across all 4 bands ---
  const bandThemes = [
    { wall: '#dfd5c5', trim: '#cec0aa', pane: '#1a2d3a', sill: '#b8a890', cols: 5 },
    { wall: '#d8c5a8', trim: '#bfa888', pane: '#1f303b', sill: '#a58d70', cols: 4 },
    { wall: '#c9b7ab', trim: '#a99588', pane: '#1e2730', sill: '#927f74', cols: 6 },
    { wall: '#c6cfd8', trim: '#8fa0b2', pane: '#20425c', sill: '#6d8296', cols: 6 },
  ];

  bandThemes.forEach((theme, bandIdx) => {
    const by = bandIdx * bandH;
    alCtx.fillStyle = theme.wall;
    alCtx.fillRect(0, by, size, bandH);
    hCtx.fillStyle = '#8e8e8e';
    hCtx.fillRect(0, by, size, bandH);
    rCtx.fillStyle = '#dadada';
    rCtx.fillRect(0, by, size, bandH);

    // Subtle masonry or panel grid
    const subRows = bandIdx === 3 ? 6 : 12;
    const subCols = bandIdx === 3 ? 12 : 20;
    const cw = size / subCols;
    const ch = bandH / subRows;
    for (let r = 0; r < subRows; r++) {
      for (let c = 0; c < subCols; c++) {
        const s = hash2(c, r + bandIdx * 13, 128, 313);
        const shade = Math.round((s - 0.5) * 18);
        alCtx.fillStyle = shade >= 0 ? `rgba(255,250,240,${shade / 255})` : `rgba(40,32,26,${-shade / 255})`;
        alCtx.fillRect(c * cw + 2, by + r * ch + 2, cw - 4, ch - 4);
        alCtx.strokeStyle = 'rgba(65,58,50,0.28)';
        alCtx.lineWidth = 2;
        alCtx.strokeRect(c * cw + 1, by + r * ch + 1, cw - 2, ch - 2);
      }
    }

    // Two sub-stories per 512px band for realistic multi-story scale
    const storiesPerBand = 2;
    const sh = bandH / storiesPerBand;
    const bw = size / theme.cols;

    for (let st = 0; st < storiesPerBand; st++) {
      const sy = by + st * sh;
      // Floor cornice
      alCtx.fillStyle = theme.trim;
      alCtx.fillRect(0, sy, size, 18);
      alCtx.fillStyle = theme.sill;
      alCtx.fillRect(0, sy + 18, size, 8);
      hCtx.fillStyle = '#dfdfdf';
      hCtx.fillRect(0, sy, size, 18);

      for (let b = 0; b < theme.cols; b++) {
        const x = b * bw;
        const wW = bandIdx === 3 ? bw * 0.72 : bw * 0.46;
        const wH = sh * (bandIdx === 3 ? 0.68 : 0.62);
        const wx = x + (bw - wW) * 0.5;
        const wy = sy + 42;
        const arch = bandIdx <= 1 ? 18 : 4;

        // Exterior stone surround
        alCtx.fillStyle = theme.trim;
        alCtx.beginPath();
        alCtx.roundRect(wx - 12, wy - 10, wW + 24, wH + 20, [arch + 8, arch + 8, 3, 3]);
        alCtx.fill();
        hCtx.fillStyle = '#c8c8c8';
        hCtx.beginPath();
        hCtx.roundRect(wx - 12, wy - 10, wW + 24, wH + 20, [arch + 8, arch + 8, 3, 3]);
        hCtx.fill();

        // Dark recessed glass pane (low roughness for crisp sky reflections + parallax room depth)
        alCtx.fillStyle = theme.pane;
        alCtx.beginPath();
        alCtx.roundRect(wx, wy, wW, wH, [arch, arch, 2, 2]);
        alCtx.fill();
        hCtx.fillStyle = '#181818';
        hCtx.beginPath();
        hCtx.roundRect(wx, wy, wW, wH, [arch, arch, 2, 2]);
        hCtx.fill();
        rCtx.fillStyle = '#1e1e1e';
        rCtx.beginPath();
        rCtx.roundRect(wx + 4, wy + 4, wW - 8, wH - 8, [arch * 0.8, arch * 0.8, 2, 2]);
        rCtx.fill();

        // Crisp mullions
        alCtx.strokeStyle = theme.sill;
        alCtx.lineWidth = 6;
        alCtx.strokeRect(wx + 4, wy + 4, wW - 8, wH - 8);
        alCtx.beginPath();
        alCtx.moveTo(wx + wW * 0.5, wy);
        alCtx.lineTo(wx + wW * 0.5, wy + wH);
        alCtx.moveTo(wx, wy + wH * 0.48);
        alCtx.lineTo(wx + wW, wy + wH * 0.48);
        alCtx.stroke();
      }
    }
  });

  // Allocate normal data array & textures right away
  const normalRgba = new Uint8Array(size * size * 4);
  const facadeNormalMap = new THREE.DataTexture(normalRgba, size, size, THREE.RGBAFormat);
  facadeNormalMap.colorSpace = THREE.NoColorSpace;

  const facadeMap = new THREE.CanvasTexture(alCanvas);
  facadeMap.colorSpace = THREE.SRGBColorSpace;
  const facadeRoughnessMap = new THREE.CanvasTexture(rCanvas);
  facadeRoughnessMap.colorSpace = THREE.NoColorSpace;
  const facadeEmissiveMap = new THREE.CanvasTexture(eCanvas);
  facadeEmissiveMap.colorSpace = THREE.SRGBColorSpace;

  const rebuildNormalsFromHeightCanvas = (strength: number) => {
    const hData = hCtx.getImageData(0, 0, size, size).data;
    const hFloat = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      hFloat[i] = hData[i * 4] / 255;
    }
    const mask = size - 1;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1) & mask;
      const yp = (y + 1) & mask;
      const row = y * size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1) & mask;
        const xp = (x + 1) & mask;
        const tl = hFloat[ym * size + xm];
        const t = hFloat[ym * size + x];
        const tr = hFloat[ym * size + xp];
        const l = hFloat[row + xm];
        const r = hFloat[row + xp];
        const bl = hFloat[yp * size + xm];
        const b = hFloat[yp * size + x];
        const br = hFloat[yp * size + xp];

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        let nx = -dX;
        let ny = -dY;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        const nzz = nz * inv;

        const p = (row + x) * 4;
        normalRgba[p] = Math.round((nx * 0.5 + 0.5) * 255);
        normalRgba[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normalRgba[p + 2] = Math.round((nzz * 0.5 + 0.5) * 255);
        normalRgba[p + 3] = 255;
      }
    }
    facadeNormalMap.needsUpdate = true;
  };

  rebuildNormalsFromHeightCanvas(4.5);

  for (const t of [facadeMap, facadeNormalMap, facadeRoughnessMap, facadeEmissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  // Helper to tile a clean cropped rectangle across a 2048x512 architectural band with mirrored transitions (zero seams!)
  const tilePhotoCropToBand = (
    img: HTMLImageElement,
    bandIdx: number,
    srcRects: Array<{ sx: number; sy: number; sw: number; sh: number }>,
    tintBoost = 'brightness(1.06) contrast(1.06)',
  ) => {
    const by = bandIdx * bandH;
    const cols = 4;
    const colW = size / cols;
    alCtx.save();
    alCtx.beginPath();
    alCtx.rect(0, by, size, bandH);
    alCtx.clip();
    alCtx.filter = tintBoost;

    for (let c = 0; c < cols; c++) {
      const rect = srcRects[c % srcRects.length];
      const dx = c * colW;
      const sxPx = rect.sx * img.naturalWidth;
      const syPx = rect.sy * img.naturalHeight;
      const swPx = rect.sw * img.naturalWidth;
      const shPx = rect.sh * img.naturalHeight;
      if (c % 2 === 1) {
        // Mirror alternating bays so adjacent edges align identically!
        alCtx.save();
        alCtx.translate(dx + colW, by);
        alCtx.scale(-1, 1);
        alCtx.drawImage(img, sxPx, syPx, swPx, shPx, 0, 0, colW, bandH);
        alCtx.restore();
      } else {
        alCtx.drawImage(img, sxPx, syPx, swPx, shPx, dx, by, colW, bandH);
      }
    }
    alCtx.filter = 'none';
    // Crisp architectural stone stringcourse separating band vertically
    alCtx.fillStyle = 'rgba(42, 36, 30, 0.25)';
    alCtx.fillRect(0, by, size, 4);
    alCtx.fillRect(0, by + bandH - 4, size, 4);
    alCtx.restore();

    // Derive per-pixel roughness (dark/cool window recesses = shiny glass ~40; sunlit stone/brick = matte ~218) & relief height
    const pixels = alCtx.getImageData(0, by, size, bandH);
    const rImg = rCtx.createImageData(size, bandH);
    const hImg = hCtx.createImageData(size, bandH);
    const d = pixels.data;
    const rd = rImg.data;
    const hd = hImg.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      // Glass panes are either deeply shadowed (<0.27 lum) or cool-blue sky reflections (b - r > 14)
      const isCoolGlass = b - r > 14 && lum < 0.62;
      const isDarkGlass = lum < 0.26;
      const glassWeight = isDarkGlass || isCoolGlass ? 1 : 0;

      const roughByte = glassWeight ? 38 : Math.round(THREE.MathUtils.clamp(192 + (1 - lum) * 52, 168, 245));
      const heightByte = glassWeight
        ? 30
        : Math.round(THREE.MathUtils.clamp(92 + lum * 155, 65, 252));

      rd[i] = roughByte;
      rd[i + 1] = roughByte;
      rd[i + 2] = roughByte;
      rd[i + 3] = 255;

      hd[i] = heightByte;
      hd[i + 1] = heightByte;
      hd[i + 2] = heightByte;
      hd[i + 3] = 255;
    }
    rCtx.putImageData(rImg, 0, by);
    hCtx.putImageData(hImg, 0, by);
  };

  // Asynchronously load user-uploaded Istanbul & urban architecture photos into the 4-band atlas
  const loadPhoto = (url: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });

  void Promise.all([
    loadPhoto('/assets/aistudio/image_8837ea5c.png'),
    loadPhoto('/assets/aistudio/image_a2b30689.png'),
  ]).then(([beyogluImg, modernImg]) => {
    let dirty = false;
    if (beyogluImg && beyogluImg.naturalWidth > 0) {
      // Band 0: Neoclassical Beyoğlu limestone rotunda balconies & stone bays (cropped away from pedestrians & logo)
      tilePhotoCropToBand(
        beyogluImg,
        0,
        [
          { sx: 0.56, sy: 0.13, sw: 0.16, sh: 0.44 },
          { sx: 0.75, sy: 0.24, sw: 0.13, sh: 0.39 },
        ],
        'brightness(1.12) contrast(1.06) saturate(0.92)',
      );
      // Band 1: Beyoğlu carved limestone pilaster arcade & warm sandstone townhouses
      tilePhotoCropToBand(
        beyogluImg,
        1,
        [
          { sx: 0.01, sy: 0.04, sw: 0.125, sh: 0.46 },
          { sx: 0.345, sy: 0.25, sw: 0.08, sh: 0.20 },
        ],
        'brightness(1.18) contrast(1.08) saturate(0.95)',
      );
      dirty = true;
    }
    if (modernImg && modernImg.naturalWidth > 0) {
      // Band 2: Historic dark brick/ashlar facade upper floors (above red neon sign, zero neon!)
      tilePhotoCropToBand(
        modernImg,
        2,
        [{ sx: 0.795, sy: 0.03, sw: 0.195, sh: 0.41 }],
        'brightness(1.22) contrast(1.06)',
      );
      // Band 3: Sleek modern urban blue curtain-wall glass & travertine office tower (above tree leaves!)
      tilePhotoCropToBand(
        modernImg,
        3,
        [
          { sx: 0.12, sy: 0.01, sw: 0.23, sh: 0.42 },
          { sx: 0.455, sy: 0.04, sw: 0.095, sh: 0.40 },
        ],
        'brightness(1.05) contrast(1.05)',
      );
      dirty = true;
    }
    if (dirty) {
      rebuildNormalsFromHeightCanvas(4.2);
      facadeMap.needsUpdate = true;
      facadeRoughnessMap.needsUpdate = true;
    }
  });

  // --- 1024x1024 ALATURKA ISTANBUL TERRACOTTA CLAY BARREL ROOF TILES ---
  const rSize = 1024;
  const roofCanvas = document.createElement('canvas');
  const roofRCanvas = document.createElement('canvas');
  roofCanvas.width = roofRCanvas.width = rSize;
  roofCanvas.height = roofRCanvas.height = rSize;
  const rfCtx = roofCanvas.getContext('2d')!;
  const rrCtx = roofRCanvas.getContext('2d')!;
  const rfH = new Float32Array(rSize * rSize);

  const tileCols = 32;
  const tileRows = 22;
  const tw = rSize / tileCols;
  const th = rSize / tileRows;

  for (let y = 0; y < rSize; y++) {
    const v = y / rSize;
    const row = Math.floor(y / th);
    const rowPhase = (y % th) / th;
    for (let x = 0; x < rSize; x++) {
      const u = x / rSize;
      const col = Math.floor(x / tw);
      const colPhase = (x % tw) / tw;
      const barrel = Math.sin(colPhase * Math.PI); // convex curved clay tile
      const stepDown = 1 - THREE.MathUtils.smoothstep(rowPhase, 0.82, 0.99);
      const seed = hash2(col, row, 64, 541);
      const moss = tileFbm(u, v, 8, 3, 613);
      const grit = hash2(x, y, rSize, 709) * 0.14;

      const h = THREE.MathUtils.clamp(barrel * 0.58 * stepDown + grit + seed * 0.12, 0, 1);
      rfH[y * rSize + x] = h;

      // Rich Turkish clay tile hues (neutral warm amber-clay so 3MF roof vertexColors tint naturally)
      const baseLum = 178 + barrel * 46 - (1 - stepDown) * 58 + (seed - 0.5) * 34 - moss * 22;
      rfCtx.fillStyle = `rgb(${Math.round(THREE.MathUtils.clamp(baseLum * 1.08, 45, 248))},${Math.round(
        THREE.MathUtils.clamp(baseLum * 0.93, 40, 232),
      )},${Math.round(THREE.MathUtils.clamp(baseLum * 0.82, 35, 218))})`;
      rfCtx.fillRect(x, y, 1, 1);

      const rv = Math.round(THREE.MathUtils.clamp(196 - barrel * 24 + moss * 36, 120, 248));
      rrCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rrCtx.fillRect(x, y, 1, 1);
    }
  }
  const roofNormalMap = bakeTangentNormalMap(rfH, rSize, 4.6, maxAniso);
  const roofMap = new THREE.CanvasTexture(roofCanvas);
  roofMap.colorSpace = THREE.SRGBColorSpace;
  const roofRoughnessMap = new THREE.CanvasTexture(roofRCanvas);
  roofRoughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [roofMap, roofRoughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  return {
    facadeMap,
    facadeNormalMap,
    facadeRoughnessMap,
    facadeEmissiveMap,
    roofMap,
    roofNormalMap,
    roofRoughnessMap,
  };
}

/**
 * 1024x1024 High-Detail Arnavutkaldırımı (Ottoman Stone Cobble & Aggregate Street PBR Set)
 * for TerraPrinter 3MF road/bridge/pier surfaces.
 */
export function createIstanbulRoadCobblePbrMaps(maxAniso: number): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 1024;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);

  const rows = 36;
  const cols = 32;
  const cw = size / cols;
  const ch = size / rows;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(y / ch);
    const ry = (y % ch) / ch;
    const rowOff = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const gx = x / cw + rowOff;
      const col = Math.floor(gx);
      const rx = gx - col;

      const edgeX = Math.min(rx, 1 - rx);
      const edgeY = Math.min(ry, 1 - ry);
      const bevel = THREE.MathUtils.smoothstep(Math.min(edgeX, edgeY), 0.04, 0.16);
      const stoneSeed = hash2(col, row, 128, 821);
      const dampWear = tileFbm(u, v, 5, 3, 911);
      const microGrit = hash2(x, y, size, 991) * 0.16;

      const h = THREE.MathUtils.clamp(bevel * (0.62 + stoneSeed * 0.24) + microGrit, 0, 1);
      const idx = y * size + x;
      heights[idx] = h;

      // High-value neutral stone so 3MF semantic road vertex colors tint accurately
      const shade = 152 + bevel * 56 + (stoneSeed - 0.5) * 34 - (1 - bevel) * 42 + (microGrit - 0.08) * 65;
      const p = idx * 4;
      albedo[p] = Math.round(THREE.MathUtils.clamp(shade * 1.01, 45, 245));
      albedo[p + 1] = Math.round(THREE.MathUtils.clamp(shade * 1.0, 45, 245));
      albedo[p + 2] = Math.round(THREE.MathUtils.clamp(shade * 0.98, 45, 245));
      albedo[p + 3] = 255;

      const rv = Math.round(THREE.MathUtils.clamp(192 - dampWear * 72 + (1 - bevel) * 35, 85, 242));
      rough[p] = rv;
      rough[p + 1] = rv;
      rough[p + 2] = rv;
      rough[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;

  for (const t of [map, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const normalMap = bakeTangentNormalMap(heights, size, 4.2, maxAniso);
  return { map, normalMap, roughnessMap };
}



