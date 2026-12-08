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

