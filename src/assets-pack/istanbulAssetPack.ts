import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  CatCoatVariant,
  createCatCoatPbrMaps,
  createGalataLeadRoofPbrMaps,
  createGalataMasonryPbrMaps,
  createUltraSandPbrMaps,
  createUltraTerrainPbrMaps,
} from './pbrTextureForge';

export type { CatCoatVariant } from './pbrTextureForge';

export const CAT_COAT_PACKAGES: CatCoatVariant[] = [
  'tabby-grey',
  'ginger-tabby',
  'calico',
  'tuxedo',
];

export interface AssetPackOptions {
  enableSidewalkProps: boolean;
  enableStreetLamps: boolean;
  enableTeaCafes: boolean;
  enableTrees: boolean;
  wetnessIntensity: number; // 0..1 rain puddle & clearcoat sheen on streets
}

export const DEFAULT_ASSET_PACK_OPTIONS: AssetPackOptions = {
  enableSidewalkProps: true,
  enableStreetLamps: true,
  enableTeaCafes: true,
  enableTrees: true,
  wetnessIntensity: 0.75,
};

export interface AssetPackCatalogEntry {
  id: string;
  name: string;
  trName: string;
  category: 'Landmark' | 'Vehicle' | 'Street Prop' | 'Architecture';
  partsCount: number;
  dimensionsM: string;
  description: string;
}

export const ISTANBUL_ASSET_PACK_CATALOG: AssetPackCatalogEntry[] = [
  {
    id: 'galata-tower',
    name: 'Galata Tower',
    trName: 'Galata Kulesi',
    category: 'Landmark',
    partsCount: 10,
    dimensionsM: '16m × 16m × 61m',
    description: 'Medieval Genoese stone cylinder, arched belvedere, lead conical roof & gilded alem.',
  },
  {
    id: 'ottoman-mosque',
    name: 'Ottoman Waterfront Mosque',
    trName: 'Osmanlı Sahil Camii',
    category: 'Landmark',
    partsCount: 12,
    dimensionsM: '36m × 36m × 40m',
    description: 'Neo-Baroque courtyard terrace, lead dome, twin fluted minarets with şerefe & flags.',
  },
  {
    id: 'simit-cart',
    name: 'Simit Street Cart',
    trName: 'Simitçi Arabası',
    category: 'Street Prop',
    partsCount: 9,
    dimensionsM: '1.8m × 1.1m × 2.9m',
    description: 'Crimson & white striped awning, glass vitrine, sesame simit rings & vendor.',
  },
  {
    id: 'nostalgic-tram',
    name: 'Beyoğlu Nostalgic Tram',
    trName: 'Nostaljik Tramvay',
    category: 'Vehicle',
    partsCount: 8,
    dimensionsM: '2.3m × 8.6m × 4.2m',
    description: 'Heritage red-and-cream streetcar with brass trim, pantograph & glowing saloon.',
  },
  {
    id: 'istanbul-taxi',
    name: 'Istanbul Yellow Taksi',
    trName: 'Sarı Taksi',
    category: 'Vehicle',
    partsCount: 11,
    dimensionsM: '1.9m × 4.4m × 1.6m',
    description: 'Metallic canary yellow sedan, checkered side decals, roof beacon & steerable wheels.',
  },
  {
    id: 'bosphorus-ferry',
    name: 'Şehir Hatları Vapur',
    trName: 'Boğaz Vapuru',
    category: 'Vehicle',
    partsCount: 9,
    dimensionsM: '10.5m × 34m × 13.5m',
    description: 'Classic two-deck white passenger ferry with ochre funnel, wheelhouse & lit cabins.',
  },
  {
    id: 'cay-table',
    name: 'Tea Garden Café Table',
    trName: 'Çay Bahçesi Masası',
    category: 'Street Prop',
    partsCount: 8,
    dimensionsM: '1.8m × 1.8m × 0.9m',
    description: 'Wrought-iron café table, two bentwood chairs, saucers & tulip-glass Turkish tea.',
  },
  {
    id: 'street-lamp',
    name: 'Beyoğlu Cast-Iron Lamp',
    trName: 'Sokak Feneri',
    category: 'Street Prop',
    partsCount: 5,
    dimensionsM: '0.7m × 0.7m × 4.7m',
    description: 'Fluted cast-iron streetlamp column with octagonal glass lantern & warm tungsten bulb.',
  },
  {
    id: 'park-bench',
    name: 'Bosphorus Promenade Bench',
    trName: 'Sahil Bankı',
    category: 'Street Prop',
    partsCount: 6,
    dimensionsM: '2.1m × 0.6m × 0.95m',
    description: 'Curved cast-iron armrest frame with oiled teak slats facing the strait.',
  },
  {
    id: 'traffic-signal',
    name: 'Cantilever Traffic Signal',
    trName: 'Trafik Sinyalizasyon Direği',
    category: 'Street Prop',
    partsCount: 7,
    dimensionsM: '0.6m × 4.2m × 5.8m',
    description: 'Curved galvanized mast arm with suspended illuminated amber/green/red signal heads.',
  },
  {
    id: 'sandy-shore-mound',
    name: 'Coastal Sedimentary Sand Mound',
    trName: 'Kıyı Kumulu',
    category: 'Architecture',
    partsCount: 4,
    dimensionsM: '7.5m × 7.5m × 1.8m',
    description: 'Wind-rippled coastal sand bank with layered sedimentary grain and smooth shoreline stones.',
  },
  {
    id: 'stray-cat',
    name: 'Istanbul Street Cats (3D GLB)',
    trName: 'Karaköy Kedileri',
    category: 'Street Prop',
    partsCount: 4,
    dimensionsM: '0.22m × 0.62m × 0.45m',
    description: 'Rigged skeletal walking cat (4 fur coat packages), sleeping quay cat scan & lounging 3D scan.',
  },
];

export interface CatCoatMaterialSet {
  label: string;
  bodyMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  earOuterMat: THREE.MeshStandardMaterial;
  sockMat: THREE.MeshStandardMaterial;
  innerEarMat: THREE.MeshStandardMaterial;
  noseMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  whiskerMat: THREE.MeshStandardMaterial;
  tailTipMat: THREE.MeshStandardMaterial;
}

export interface IstanbulMaterialLibrary {
  cobbleRoad: THREE.MeshPhysicalMaterial;
  promenadeStone: THREE.MeshPhysicalMaterial;
  asphaltRoad: THREE.MeshPhysicalMaterial;
  unmarkedAsphaltRoad: THREE.MeshPhysicalMaterial;
  crosswalkRoad: THREE.MeshPhysicalMaterial;
  sidewalkPavement: THREE.MeshStandardMaterial;
  graniteCurb: THREE.MeshStandardMaterial;
  terrainEarthSand: THREE.MeshStandardMaterial;
  sandMoundMat: THREE.MeshStandardMaterial;
  tramPaving: THREE.MeshPhysicalMaterial;
  parkGrass: THREE.MeshStandardMaterial;
  facades: Record<'limestone' | 'terracotta' | 'ochre' | 'ottoman' | 'brick' | 'modern', THREE.MeshStandardMaterial>;
  galataMasonry: THREE.MeshStandardMaterial;
  galataRoof: THREE.MeshStandardMaterial;
  cartCabinet: THREE.MeshStandardMaterial;
  cartSignage: THREE.MeshStandardMaterial;
  brassTrim: THREE.MeshStandardMaterial;
  stainlessSteel: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  leadDome: THREE.MeshStandardMaterial;
  turkishFlag: THREE.MeshStandardMaterial;
  checkerDecal: THREE.MeshStandardMaterial;
  stripedAwning: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  teakWood: THREE.MeshStandardMaterial;
  warmBulb: THREE.MeshStandardMaterial;
  roadTextures: {
    cobbleBase: THREE.Texture;
    cobbleNormal: THREE.Texture;
    cobbleRoughness: THREE.Texture;
    tramBase: THREE.Texture;
    tramNormal: THREE.Texture;
    lowRoadBase: THREE.Texture;
    lowRoadNormal: THREE.Texture;
  };
  catCoats: Record<CatCoatVariant, CatCoatMaterialSet>;
  textures: THREE.Texture[];
  dispose: () => void;
}

// ----------------------------------------------------------------------------
// PROCEDURAL PBR TEXTURE GENERATORS (ZERO 404s, PROPER COLOR SPACE & ANISO)
// ----------------------------------------------------------------------------
function createCobblePbrMaps(
  maxAniso: number,
  wetness: number,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#38332e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 10;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const seed = (r * 37 + c * 73) & 255;
      const shade = 102 + (seed % 42);
      const x = c * cellW + offset + 3;
      const y = r * cellH + 3;
      const w = cellW - 6;
      const h = cellH - 6;

      cCtx.fillStyle = `rgb(${shade + 12}, ${shade + 6}, ${shade - 4})`;
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 6);
      cCtx.fill();

      const bVal = 195 + (seed % 50);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
      bCtx.fill();

      const rVal = Math.round((135 + (seed % 70)) * (1 - wetness * 0.22));
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 6);
      rCtx.fill();
    }
  }

  if (wetness > 0.1) {
    for (const [px, py, rx, ry] of [
      [160, 180, 96, 64],
      [390, 380, 86, 56],
      [90, 410, 58, 42],
    ]) {
      const grad = rCtx.createRadialGradient(px, py, 8, px, py, rx);
      grad.addColorStop(0, `rgba(12,12,12,${(0.95 * wetness).toFixed(2)})`);
      grad.addColorStop(0.7, `rgba(34,34,34,${(0.8 * wetness).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(180,180,180,0)');
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, 0.25, 0, Math.PI * 2);
      rCtx.fill();

      const cGrad = cCtx.createRadialGradient(px, py, 8, px, py, rx);
      cGrad.addColorStop(0, `rgba(18,22,28,${(0.32 * wetness).toFixed(2)})`);
      cGrad.addColorStop(1, 'rgba(18,22,28,0)');
      cCtx.fillStyle = cGrad;
      cCtx.beginPath();
      cCtx.ellipse(px, py, rx, ry, 0.25, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  for (const tex of [map, bumpMap, roughnessMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 16);
    tex.anisotropy = maxAniso;
  }
  return { map, bumpMap, roughnessMap };
}

function createPromenadePbrMaps(
  maxAniso: number,
  wetness: number,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#5c5247';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  for (let r = 0; r < 10; r++) {
    const off = (r % 2) * 32;
    for (let c = -1; c < 8; c++) {
      const seed = (r * 29 + c * 53) & 255;
      const shade = 136 + (seed % 32);
      const x = c * 64 + off + 3;
      const y = r * 51 + 3;
      cCtx.fillStyle = `rgb(${shade + 10}, ${shade + 3}, ${shade - 8})`;
      cCtx.fillRect(x, y, 58, 45);
      bCtx.fillStyle = `rgb(${195 + (seed % 40)},${195 + (seed % 40)},${195 + (seed % 40)})`;
      bCtx.fillRect(x + 1, y + 1, 56, 43);
      rCtx.fillStyle = `rgb(${120 + (seed % 60)},${120 + (seed % 60)},${120 + (seed % 60)})`;
      rCtx.fillRect(x, y, 58, 45);
    }
  }

  if (wetness > 0.1) {
    for (const [px, py, rx] of [
      [220, 260, 110],
      [410, 120, 75],
    ]) {
      const rGrad = rCtx.createRadialGradient(px, py, 10, px, py, rx);
      rGrad.addColorStop(0, `rgba(12,12,12,${(0.95 * wetness).toFixed(2)})`);
      rGrad.addColorStop(0.65, `rgba(38,38,38,${(0.82 * wetness).toFixed(2)})`);
      rGrad.addColorStop(1, 'rgba(160,160,160,0)');
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.arc(px, py, rx, 0, Math.PI * 2);
      rCtx.fill();

      const cGrad = cCtx.createRadialGradient(px, py, 10, px, py, rx);
      cGrad.addColorStop(0, `rgba(18,22,28,${(0.3 * wetness).toFixed(2)})`);
      cGrad.addColorStop(1, 'rgba(18,22,28,0)');
      cCtx.fillStyle = cGrad;
      cCtx.beginPath();
      cCtx.arc(px, py, rx, 0, Math.PI * 2);
      cCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  for (const tex of [map, bumpMap, roughnessMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 20);
    tex.anisotropy = maxAniso;
  }
  return { map, bumpMap, roughnessMap };
}

function createWeatheredAsphaltPbrMaps(
  maxAniso: number,
  wetness: number,
  mode: 'lane' | 'crosswalk' | 'junction' = 'lane',
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Rich weathered slate-charcoal asphalt aggregate base (matches reference photo)
  cCtx.fillStyle = '#333840';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Fine mineral asphalt speckle
  for (let i = 0; i < 6500; i++) {
    const x = (i * 97 + ((i >> 4) * 31)) % size;
    const y = (i * 193 + ((i >> 5) * 47)) % size;
    const shade = 44 + (i % 34);
    cCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    cCtx.fillRect(x, y, 2, 2);

    const b = 100 + (i % 65);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Sun-bleached weathered wear blotches & patched tarmac splotches (like real city avenues)
  for (let p = 0; p < 14; p++) {
    const px = ((p * 173 + 61) % (size - 80)) + 40;
    const py = ((p * 211 + 37) % (size - 80)) + 40;
    const rx = 38 + (p % 4) * 18;
    const ry = 24 + (p % 3) * 14;
    const patchGrad = cCtx.createRadialGradient(px, py, 4, px, py, rx);
    const lightWear = p % 2 === 0;
    patchGrad.addColorStop(0, lightWear ? 'rgba(132,140,152,0.34)' : 'rgba(28,31,36,0.32)');
    patchGrad.addColorStop(0.65, lightWear ? 'rgba(116,124,136,0.16)' : 'rgba(28,31,36,0.12)');
    patchGrad.addColorStop(1, 'rgba(60,64,72,0)');
    cCtx.fillStyle = patchGrad;
    cCtx.beginPath();
    cCtx.ellipse(px, py, rx, ry, (p * 0.7) % Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    // Worn polish lowers roughness slightly in tire channels
    const rGrad = rCtx.createRadialGradient(px, py, 6, px, py, rx);
    const roughByte = Math.round(lightWear ? 145 - wetness * 55 : 195);
    rGrad.addColorStop(0, `rgba(${roughByte},${roughByte},${roughByte},0.65)`);
    rGrad.addColorStop(1, 'rgba(210,210,210,0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, (p * 0.7) % Math.PI, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Faint longitudinal tire polishing tracks along lanes
  for (const tx of [118, 178, 334, 394]) {
    const tGrad = cCtx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    tGrad.addColorStop(0, 'rgba(40,44,50,0)');
    tGrad.addColorStop(0.5, 'rgba(26,30,36,0.22)');
    tGrad.addColorStop(1, 'rgba(40,44,50,0)');
    cCtx.fillStyle = tGrad;
    cCtx.fillRect(tx - 24, 0, 48, size);
  }

  // Subtle puddle clear-reflection basins when wetness > 0.1
  if (wetness > 0.1) {
    for (const [px, py, rx, ry] of [
      [152, 200, 72, 46],
      [356, 368, 66, 42],
    ]) {
      const rGrad = rCtx.createRadialGradient(px, py, 6, px, py, rx);
      rGrad.addColorStop(0, `rgba(14,14,14,${(0.92 * wetness).toFixed(2)})`);
      rGrad.addColorStop(0.65, `rgba(42,42,42,${(0.68 * wetness).toFixed(2)})`);
      rGrad.addColorStop(1, 'rgba(180,180,180,0)');
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, 0.18, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Hairline asphalt stress cracks
  cCtx.strokeStyle = 'rgba(20,22,26,0.42)';
  cCtx.lineWidth = 1.4;
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 1.6;
  for (let k = 0; k < 5; k++) {
    let cx = (k * 107 + 44) % size;
    let cy = (k * 89) % size;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += ((s * 23 + k * 11) % 28) - 13;
      cy += 22;
      cCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  if (mode !== 'junction') {
    // Crisp curb-gutter solid white edge lines (left & right shoulder)
    cCtx.fillStyle = 'rgba(232,235,238,0.88)';
    cCtx.fillRect(16, 0, 7, size);
    cCtx.fillRect(size - 23, 0, 7, size);

    if (mode === 'crosswalk') {
      // High-contrast pedestrian zebra crosswalk bars
      cCtx.fillStyle = 'rgba(238,240,242,0.92)';
      for (let x = 44; x <= size - 80; x += 56) {
        cCtx.fillRect(x, 110, 32, 290);
      }
    } else {
      // Double yellow-ochre center divider + dashed white lane markers (urban boulevard look)
      cCtx.fillStyle = 'rgba(232,192,88,0.88)';
      cCtx.fillRect(size * 0.5 - 8, 0, 5, size);
      cCtx.fillRect(size * 0.5 + 3, 0, 5, size);

      cCtx.fillStyle = 'rgba(234,237,240,0.84)';
      for (let y = 24; y < size; y += 128) {
        cCtx.fillRect(size * 0.27 - 3, y, 6, 62);
        cCtx.fillRect(size * 0.73 - 3, y, 6, 62);
      }
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  for (const tex of [map, bumpMap, roughnessMap]) {
    tex.wrapS = mode === 'junction' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
  }
  return { map, bumpMap, roughnessMap };
}

function createSidewalkSlabPbrMaps(
  maxAniso: number,
  wetness: number,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Dark grout seam base
  cCtx.fillStyle = '#8b9097';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  // Grid of pale sunlit concrete sidewalk slabs (matches image_a2b30689.png)
  const cells = 4;
  const step = size / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const seed = (r * 41 + c * 79) & 255;
      const base = 198 + (seed % 22);
      const x = c * step + 3;
      const y = r * step + 3;
      const w = step - 6;
      const h = step - 6;

      cCtx.fillStyle = `rgb(${base},${base + 2},${base + 5})`;
      cCtx.fillRect(x, y, w, h);

      const bv = 190 + (seed % 30);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 1, y + 1, w - 2, h - 2);

      const rv = Math.round((165 + (seed % 38)) * (1 - wetness * 0.12));
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, w, h);
    }
  }

  // Fine mineral grain & subtle urban weathering stains across concrete slabs
  for (let i = 0; i < 4200; i++) {
    const x = (i * 83) % size;
    const y = (i * 157) % size;
    const g = 165 + (i % 48);
    cCtx.fillStyle = `rgba(${g},${g},${g + 3},0.22)`;
    cCtx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  for (const tex of [map, bumpMap, roughnessMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
  }
  return { map, bumpMap, roughnessMap };
}

function createGraniteCurbPbrMaps(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = size;
  cCanvas.height = bCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;

  cCtx.fillStyle = '#73787f';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  for (let b = 0; b < 4; b++) {
    const y = b * 64 + 3;
    const tone = 148 + ((b * 29) % 24);
    cCtx.fillStyle = `rgb(${tone},${tone + 2},${tone + 4})`;
    cCtx.fillRect(3, y, size - 6, 58);
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(4, y + 1, size - 8, 56);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bCanvas);
  for (const tex of [map, bumpMap]) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
  }
  return { map, bumpMap };
}

function createFacadeTextures(
  baseHex: string,
  accentHex: string,
  shopName: string,
  maxAniso: number,
  variant: 'neoclassical' | 'brick' | 'modern',
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  canvas.width = bCanvas.width = 512;
  canvas.height = bCanvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 768);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, 512, 768);

  if (variant === 'brick') {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < 590; y += 16) {
      ctx.fillRect(0, y, 512, 2);
      bCtx.fillStyle = '#505050';
      bCtx.fillRect(0, y, 512, 2);
    }
  }

  // Carved stone cornice moldings & pilasters
  ctx.fillStyle = accentHex;
  bCtx.fillStyle = '#ffffff';
  for (const py of [150, 310, 470, 590]) {
    ctx.fillRect(0, py, 512, 10);
    bCtx.fillRect(0, py, 512, 10);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (const px of [12, 134, 256, 378, 496]) {
    ctx.fillRect(px, 0, 12, 590);
    bCtx.fillRect(px, 0, 12, 590);
  }

  // Windows & wrought-iron Istanbul balconies
  for (let row = 0; row < 3; row++) {
    const wy = 40 + row * 160;
    for (let col = 0; col < 4; col++) {
      const wx = 34 + col * 122;
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      if (variant === 'modern') {
        ctx.roundRect(wx - 6, wy - 8, 86, 112, 4);
      } else {
        ctx.roundRect(wx - 6, wy - 8, 68, 106, [34, 34, 4, 4]);
      }
      ctx.fill();

      const lit = (row * 5 + col * 3) % 7 < 4;
      ctx.fillStyle = lit ? '#ffd382' : '#242e3b';
      ctx.beginPath();
      if (variant === 'modern') {
        ctx.roundRect(wx, wy, 74, 100, 2);
      } else {
        ctx.roundRect(wx, wy, 56, 94, [28, 28, 2, 2]);
      }
      ctx.fill();

      bCtx.fillStyle = '#303030';
      bCtx.fillRect(wx, wy, variant === 'modern' ? 74 : 56, 94);

      ctx.fillStyle = accentHex;
      ctx.fillRect(wx + 26, wy, 4, 94);
      ctx.fillRect(wx, wy + 44, variant === 'modern' ? 74 : 56, 4);

      if (row === 1 && variant !== 'modern') {
        ctx.fillStyle = '#1d1f22';
        ctx.fillRect(wx - 10, wy + 82, 76, 18);
        ctx.fillStyle = '#3f6212';
        ctx.fillRect(wx - 4, wy + 76, 64, 7);
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(wx + 4, wy + 74, 8, 5);
        ctx.fillRect(wx + 28, wy + 74, 8, 5);
        ctx.fillRect(wx + 48, wy + 74, 8, 5);
      }
    }
  }

  // Ground-floor Istanbul storefront arcade
  ctx.fillStyle = '#252629';
  ctx.fillRect(0, 600, 512, 168);

  ctx.fillStyle = '#18181b';
  ctx.fillRect(42, 608, 428, 36);
  ctx.fillStyle = '#f5d08a';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(shopName, 256, 633);

  for (let col = 0; col < 3; col++) {
    const sx = 32 + col * 160;
    ctx.fillStyle = col === 1 ? '#ffcf7a' : '#2f3a47';
    ctx.fillRect(sx, 654, 128, 98);
    ctx.strokeStyle = '#111214';
    ctx.lineWidth = 6;
    ctx.strokeRect(sx, 654, 128, 98);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createTurkishFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 86;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d91622';
  ctx.fillRect(0, 0, 128, 86);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(46, 43, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d91622';
  ctx.beginPath();
  ctx.arc(52, 43, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(73, 43, 6.5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTaxiCheckeredTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4b400';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#18181b';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 16, 4, 8, 12);
    ctx.fillRect(i * 16 + 8, 16, 8, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createStripedAwningTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 14;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#bd2424' : '#fbf3e0';
    ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
  }
  // Subtle canvas weave shading & warm gold piping edge
  ctx.fillStyle = 'rgba(80, 32, 16, 0.08)';
  for (let y = 0; y < canvas.height; y += 6) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
  ctx.fillStyle = '#d9a43c';
  ctx.fillRect(0, canvas.height - 6, canvas.width, 6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createCartSignageTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f292e';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#d6a543';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.strokeStyle = '#997228';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 156);

  ctx.fillStyle = '#f8efd8';
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('KESTANE · SİMİT', 256, 88);

  ctx.fillStyle = '#d6a543';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('— GELENEKSEL İSTANBUL LEZZETİ —', 256, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCartCabinetPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich crimson enamel coat
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#aa1c1e');
  grad.addColorStop(0.5, '#b92022');
  grad.addColorStop(1, '#8c1416');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Brass frame border
  ctx.strokeStyle = '#dfb04b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 240);

  // Right-side gold-bordered calligraphic panel matching t7BZo7_2871f602.png
  ctx.strokeStyle = '#dfb04b';
  ctx.lineWidth = 4;
  ctx.strokeRect(184, 34, 300, 188);
  ctx.strokeStyle = '#9e7523';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(192, 42, 284, 172);

  ctx.fillStyle = '#fdf4d6';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('KÖZDE', 334, 96);
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('MISIR', 334, 154);
  ctx.fillStyle = '#dfb04b';
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('~ Taze Simit & Kestane ~', 334, 194);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createIstanbulMaterialLibrary(
  maxAniso = 8,
  wetness = 0.75,
): IstanbulMaterialLibrary {
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const cobblePbr = createCobblePbrMaps(maxAniso, wetness);
  track(cobblePbr.map);
  track(cobblePbr.bumpMap);
  track(cobblePbr.roughnessMap);

  const promPbr = createPromenadePbrMaps(maxAniso, wetness);
  track(promPbr.map);
  track(promPbr.bumpMap);
  track(promPbr.roughnessMap);

  const asphaltPbr = createWeatheredAsphaltPbrMaps(maxAniso, wetness, 'lane');
  track(asphaltPbr.map);
  track(asphaltPbr.bumpMap);
  track(asphaltPbr.roughnessMap);

  const unmarkedAsphaltPbr = createWeatheredAsphaltPbrMaps(maxAniso, wetness, 'junction');
  track(unmarkedAsphaltPbr.map);
  track(unmarkedAsphaltPbr.bumpMap);
  track(unmarkedAsphaltPbr.roughnessMap);

  const crosswalkPbr = createWeatheredAsphaltPbrMaps(maxAniso, wetness, 'crosswalk');
  track(crosswalkPbr.map);
  track(crosswalkPbr.bumpMap);
  track(crosswalkPbr.roughnessMap);

  const sidewalkPbr = createSidewalkSlabPbrMaps(maxAniso, wetness);
  track(sidewalkPbr.map);
  track(sidewalkPbr.bumpMap);
  track(sidewalkPbr.roughnessMap);

  const curbPbr = createGraniteCurbPbrMaps(maxAniso);
  track(curbPbr.map);
  track(curbPbr.bumpMap);

  const ultraTerrain = createUltraTerrainPbrMaps(maxAniso);
  track(ultraTerrain.map);
  track(ultraTerrain.normalMap);
  track(ultraTerrain.roughnessMap);

  const ultraSand = createUltraSandPbrMaps(maxAniso);
  track(ultraSand.map);
  track(ultraSand.normalMap);
  track(ultraSand.roughnessMap);

  const galataMasonryPbr = createGalataMasonryPbrMaps(maxAniso);
  for (const t of [galataMasonryPbr.map, galataMasonryPbr.normalMap, galataMasonryPbr.roughnessMap]) {
    t.repeat.set(3.2, 3.8);
    track(t);
  }

  const galataRoofPbr = createGalataLeadRoofPbrMaps(maxAniso);
  for (const t of [galataRoofPbr.map, galataRoofPbr.normalMap, galataRoofPbr.roughnessMap]) {
    t.repeat.set(1.0, 1.0);
    track(t);
  }

  const flagTex = track(createTurkishFlagTexture());
  const checkerTex = track(createTaxiCheckeredTexture());
  const awningTex = track(createStripedAwningTexture());
  const cartSignTex = track(createCartSignageTexture());
  const cartPlaqueTex = track(createCartCabinetPlaqueTexture());

  const fLimestone = createFacadeTextures('#cfc0ac', '#877664', 'EKSEN GİYİM', maxAniso, 'neoclassical');
  const fTerra = createFacadeTextures('#ba7056', '#724231', 'GALATA KAHVESİ', maxAniso, 'neoclassical');
  const fOchre = createFacadeTextures('#d5ad72', '#826136', 'KARAKÖY FIRINI', maxAniso, 'neoclassical');
  const fOttoman = createFacadeTextures('#a4ada8', '#565f5b', 'BOĞAZ KİTABEVİ', maxAniso, 'neoclassical');
  const fBrick = createFacadeTextures('#9f5946', '#683b2e', 'PERA SAHAF', maxAniso, 'brick');
  const fModern = createFacadeTextures('#687482', '#333b44', 'KARAKÖY LİMAN', maxAniso, 'modern');

  for (const f of [fLimestone, fTerra, fOchre, fOttoman, fBrick, fModern]) {
    track(f.map);
    track(f.bumpMap);
  }

  const texLoader = new THREE.TextureLoader();
  const loadRoadTex = (url: string, isColor: boolean, repeatX = 1, repeatY = 1): THREE.Texture => {
    const tex = texLoader.load(url);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    return track(tex);
  };

  const roadTextures = {
    cobbleBase: loadRoadTex('/assets/textures/roads/cobblestoneroad_basecolor.jpg', true, 1, 1),
    cobbleNormal: loadRoadTex('/assets/textures/roads/cobblestoneroad_normal.jpg', false, 1, 1),
    cobbleRoughness: loadRoadTex('/assets/textures/roads/cobblestoneroad_roughness.jpg', false, 1, 1),
    tramBase: loadRoadTex('/assets/textures/roads/tram_zemin_base.png', true, 1, 1),
    tramNormal: loadRoadTex('/assets/textures/roads/tram_zemin_norm.png', false, 1, 1),
    lowRoadBase: loadRoadTex('/assets/textures/roads/low_road_base.jpg', true, 1, 1),
    lowRoadNormal: loadRoadTex('/assets/textures/roads/low_road_norm.png', false, 1, 1),
  };

  const cobbleRoad = new THREE.MeshPhysicalMaterial({
    map: loadRoadTex('/assets/textures/roads/cobblestoneroad_basecolor.jpg', true, 3, 16),
    normalMap: loadRoadTex('/assets/textures/roads/cobblestoneroad_normal.jpg', false, 3, 16),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: loadRoadTex('/assets/textures/roads/cobblestoneroad_roughness.jpg', false, 3, 16),
    roughness: 0.92,
    metalness: 0.05,
    clearcoat: 0.08 + wetness * 0.28,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const promenadeStone = new THREE.MeshPhysicalMaterial({
    map: loadRoadTex('/assets/textures/roads/tram_zemin_base.png', true, 4, 20),
    normalMap: loadRoadTex('/assets/textures/roads/tram_zemin_norm.png', false, 4, 20),
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.88 - wetness * 0.12,
    metalness: 0.04,
    clearcoat: 0.08 + wetness * 0.25,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.95,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const tramPaving = new THREE.MeshPhysicalMaterial({
    map: loadRoadTex('/assets/textures/roads/tram_zemin_base.png', true, 3, 16),
    normalMap: loadRoadTex('/assets/textures/roads/tram_zemin_norm.png', false, 3, 16),
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.72 - wetness * 0.14,
    clearcoat: wetness * 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const asphaltRoad = new THREE.MeshPhysicalMaterial({
    map: asphaltPbr.map,
    bumpMap: asphaltPbr.bumpMap,
    bumpScale: 0.045,
    roughnessMap: asphaltPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.08 + wetness * 0.28,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const unmarkedAsphaltRoad = new THREE.MeshPhysicalMaterial({
    map: loadRoadTex('/assets/textures/roads/low_road_base.jpg', true, 4, 4),
    normalMap: loadRoadTex('/assets/textures/roads/low_road_norm.png', false, 4, 4),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.86,
    metalness: 0.05,
    clearcoat: 0.06 + wetness * 0.22,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const crosswalkRoad = new THREE.MeshPhysicalMaterial({
    map: crosswalkPbr.map,
    bumpMap: crosswalkPbr.bumpMap,
    bumpScale: 0.045,
    roughnessMap: crosswalkPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    clearcoat: 0.08 + wetness * 0.4,
    clearcoatRoughness: 0.24,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const sidewalkPavement = new THREE.MeshStandardMaterial({
    map: sidewalkPbr.map,
    bumpMap: sidewalkPbr.bumpMap,
    bumpScale: 0.04,
    roughnessMap: sidewalkPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const graniteCurb = new THREE.MeshStandardMaterial({
    map: curbPbr.map,
    bumpMap: curbPbr.bumpMap,
    bumpScale: 0.05,
    roughness: 0.78,
    metalness: 0.06,
  });

  // High-frequency UV repeat (4.5m per full 1024px normal/roughness tile -> sub-centimeter surface crispness)
  ultraTerrain.map.repeat.set(220, 220);
  ultraTerrain.normalMap.repeat.set(220, 220);
  ultraTerrain.roughnessMap.repeat.set(220, 220);

  // Domain-warped anti-tiling sand/earth shader so beaches and sandbars have zero repeating square grid
  const antiTileNoiseGlsl = `
    float sHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float sNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x),
        mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float sFbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * sNoise(p);
        p = rot * p * 2.07;
        a *= 0.5;
      }
      return v;
    }
  `;

  const terrainEarthSand = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: ultraTerrain.map,
    normalMap: ultraTerrain.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: ultraTerrain.roughnessMap,
    roughness: 0.94,
    metalness: 0.03,
  });
  terrainEarthSand.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainWorldPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTerrainWorldPos;\n${antiTileNoiseGlsl}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wp = vTerrainWorldPos.xz;
        float macroDrift = sFbm(wp * 0.075);
        float mesoPatch = sFbm(wp * 0.34 + vec2(macroDrift * 1.9, -macroDrift * 1.4));
        float shellFleck = smoothstep(0.82, 0.97, sNoise(wp * 3.8 + vec2(mesoPatch * 2.2)));
        // Break any repeating square tile texture with organic sand-bar moisture & mineral variation
        vec3 rotatedTex = texture2D(map, vec2(
          wp.x * 0.16 + wp.y * 0.11 + macroDrift * 0.42,
          -wp.x * 0.11 + wp.y * 0.16 - mesoPatch * 0.35
        )).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * rotatedTex * 1.38, 0.48);
        diffuseColor.rgb *= mix(0.86, 1.16, macroDrift * 0.65 + mesoPatch * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.89, 0.84, 0.72), shellFleck * 0.24);
        float swashWet = (1.0 - smoothstep(0.08, 0.72, vTerrainWorldPos.y)) * smoothstep(-0.35, 0.02, vTerrainWorldPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.48, 0.42, 0.34), swashWet * 0.85);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float dampPatch = sFbm(vTerrainWorldPos.xz * 0.22);
        roughnessFactor = clamp(roughnessFactor * mix(0.88, 1.06, dampPatch), 0.12, 0.99);
        float swashRough = (1.0 - smoothstep(0.08, 0.72, vTerrainWorldPos.y)) * smoothstep(-0.35, 0.02, vTerrainWorldPos.y);
        roughnessFactor = mix(roughnessFactor, 0.14, swashRough * 0.88);`,
      );
  };

  ultraSand.map.repeat.set(2.4, 2.4);
  ultraSand.normalMap.repeat.set(2.4, 2.4);
  ultraSand.roughnessMap.repeat.set(2.4, 2.4);

  const sandMoundMat = new THREE.MeshStandardMaterial({
    map: ultraSand.map,
    normalMap: ultraSand.normalMap,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughnessMap: ultraSand.roughnessMap,
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 1.05,
  });
  sandMoundMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSandWorldPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSandWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSandWorldPos;\n${antiTileNoiseGlsl}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 sp = vSandWorldPos.xz;
        float drift = sFbm(sp * 0.45);
        float shellNoise = smoothstep(0.80, 0.96, sNoise(sp * 5.2 + vec2(drift * 3.1)));
        vec3 altSand = texture2D(map, vec2(sp.x * 0.31 - sp.y * 0.24, sp.x * 0.24 + sp.y * 0.31) + drift * 0.25).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, altSand * vec3(1.06, 1.0, 0.93), 0.45);
        diffuseColor.rgb *= mix(0.88, 1.14, drift);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.87, 0.76), shellNoise * 0.28);
        float wetSkirt = 1.0 - smoothstep(0.14, 0.68, vSandWorldPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.44, 0.35), wetSkirt * 0.82);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetRough = 1.0 - smoothstep(0.14, 0.68, vSandWorldPos.y);
        roughnessFactor = mix(roughnessFactor, 0.15, wetRough * 0.86);`,
      );
  };

  const parkGrass = new THREE.MeshStandardMaterial({
    color: '#466a3c',
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const facades = {
    limestone: new THREE.MeshStandardMaterial({
      map: fLimestone.map,
      bumpMap: fLimestone.bumpMap,
      bumpScale: 0.04,
      roughness: 0.74,
      metalness: 0.05,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      map: fTerra.map,
      bumpMap: fTerra.bumpMap,
      bumpScale: 0.04,
      roughness: 0.72,
      metalness: 0.05,
    }),
    ochre: new THREE.MeshStandardMaterial({
      map: fOchre.map,
      bumpMap: fOchre.bumpMap,
      bumpScale: 0.04,
      roughness: 0.76,
      metalness: 0.05,
    }),
    ottoman: new THREE.MeshStandardMaterial({
      map: fOttoman.map,
      bumpMap: fOttoman.bumpMap,
      bumpScale: 0.04,
      roughness: 0.7,
      metalness: 0.08,
    }),
    brick: new THREE.MeshStandardMaterial({
      map: fBrick.map,
      bumpMap: fBrick.bumpMap,
      bumpScale: 0.05,
      roughness: 0.8,
      metalness: 0.04,
    }),
    modern: new THREE.MeshStandardMaterial({
      map: fModern.map,
      bumpMap: fModern.bumpMap,
      bumpScale: 0.02,
      roughness: 0.48,
      metalness: 0.25,
    }),
  };

  const galataMasonry = new THREE.MeshStandardMaterial({
    map: galataMasonryPbr.map,
    normalMap: galataMasonryPbr.normalMap,
    normalScale: new THREE.Vector2(1.65, 1.65),
    roughnessMap: galataMasonryPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
  });
  const galataRoof = new THREE.MeshStandardMaterial({
    map: galataRoofPbr.map,
    normalMap: galataRoofPbr.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: galataRoofPbr.roughnessMap,
    roughness: 0.56,
    metalness: 0.48,
  });
  const cartCabinet = new THREE.MeshPhysicalMaterial({
    map: cartPlaqueTex,
    roughness: 0.36,
    metalness: 0.18,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });
  const cartSignage = new THREE.MeshStandardMaterial({
    map: cartSignTex,
    roughness: 0.42,
    metalness: 0.14,
  });
  const brassTrim = new THREE.MeshStandardMaterial({
    color: '#d9a43c',
    roughness: 0.26,
    metalness: 0.88,
  });
  const stainlessSteel = new THREE.MeshStandardMaterial({
    color: '#cbd5df',
    roughness: 0.24,
    metalness: 0.88,
  });

  const terracottaRoof = new THREE.MeshStandardMaterial({ color: '#843b2a', roughness: 0.84 });
  const leadDome = new THREE.MeshStandardMaterial({
    color: '#58646e',
    roughness: 0.38,
    metalness: 0.44,
  });
  const turkishFlag = new THREE.MeshStandardMaterial({
    map: flagTex,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });
  const checkerDecal = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.45 });
  const stripedAwning = new THREE.MeshStandardMaterial({
    map: awningTex,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const wroughtIron = new THREE.MeshStandardMaterial({
    color: '#1e2226',
    roughness: 0.48,
    metalness: 0.72,
  });
  const teakWood = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.74 });
  const warmBulb = new THREE.MeshStandardMaterial({
    color: '#efe7d2',
    emissive: '#8f6c38',
    emissiveIntensity: 0.12,
    roughness: 0.35,
  });

  const coatMeta: Record<
    CatCoatVariant,
    { label: string; earOuter: string; sock: string; nose: string; tailTip: string }
  > = {
    'tabby-grey': {
      label: 'Silver-Grey Mackerel Tabby',
      earOuter: '#4c4943',
      sock: '#f3f1eb',
      nose: '#eb9c9e',
      tailTip: '#2f2d2a',
    },
    'ginger-tabby': {
      label: 'Ginger Sarman Tabby',
      earOuter: '#b85a21',
      sock: '#fbf4e6',
      nose: '#ef9e8e',
      tailTip: '#943c12',
    },
    calico: {
      label: 'Istanbul Tricolour Calico',
      earOuter: '#d46322',
      sock: '#f7f4ec',
      nose: '#f0a2a6',
      tailTip: '#262322',
    },
    tuxedo: {
      label: 'Midnight Tuxedo & Snow',
      earOuter: '#202226',
      sock: '#f5f6f7',
      nose: '#4c4448',
      tailTip: '#f5f6f7',
    },
  };

  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#e6a6aa', roughness: 0.85 });
  const whiskerMat = new THREE.MeshStandardMaterial({
    color: '#fafaf9',
    roughness: 0.4,
    transparent: true,
    opacity: 0.85,
  });

  const catCoats = {} as Record<CatCoatVariant, CatCoatMaterialSet>;
  for (const variant of CAT_COAT_PACKAGES) {
    const maps = createCatCoatPbrMaps(variant, maxAniso);
    track(maps.bodyMap);
    track(maps.headMap);
    track(maps.furBumpMap);
    track(maps.eyeMap);

    const meta = coatMeta[variant];
    catCoats[variant] = {
      label: meta.label,
      bodyMat: new THREE.MeshStandardMaterial({
        map: maps.bodyMap,
        bumpMap: maps.furBumpMap,
        bumpScale: 0.012,
        roughness: 0.84,
        metalness: 0.02,
      }),
      headMat: new THREE.MeshStandardMaterial({
        map: maps.headMap,
        bumpMap: maps.furBumpMap,
        bumpScale: 0.01,
        roughness: 0.84,
        metalness: 0.02,
      }),
      earOuterMat: new THREE.MeshStandardMaterial({
        color: meta.earOuter,
        bumpMap: maps.furBumpMap,
        bumpScale: 0.01,
        roughness: 0.85,
      }),
      sockMat: new THREE.MeshStandardMaterial({
        color: meta.sock,
        bumpMap: maps.furBumpMap,
        bumpScale: 0.008,
        roughness: 0.82,
      }),
      innerEarMat,
      noseMat: new THREE.MeshStandardMaterial({ color: meta.nose, roughness: 0.36 }),
      eyeMat: new THREE.MeshStandardMaterial({
        map: maps.eyeMap,
        roughness: 0.14,
        metalness: 0.08,
        emissive: '#ffffff',
        emissiveMap: maps.eyeMap,
        emissiveIntensity: 0.16,
      }),
      whiskerMat,
      tailTipMat: new THREE.MeshStandardMaterial({ color: meta.tailTip, roughness: 0.84 }),
    };
  }

  const dispose = () => {
    textures.forEach((t) => t.dispose());
    cobbleRoad.dispose();
    promenadeStone.dispose();
    tramPaving.dispose();
    asphaltRoad.dispose();
    unmarkedAsphaltRoad.dispose();
    crosswalkRoad.dispose();
    sidewalkPavement.dispose();
    graniteCurb.dispose();
    terrainEarthSand.dispose();
    sandMoundMat.dispose();
    parkGrass.dispose();
    Object.values(facades).forEach((m) => m.dispose());
    galataMasonry.dispose();
    galataRoof.dispose();
    cartCabinet.dispose();
    cartSignage.dispose();
    brassTrim.dispose();
    stainlessSteel.dispose();
    terracottaRoof.dispose();
    leadDome.dispose();
    turkishFlag.dispose();
    checkerDecal.dispose();
    stripedAwning.dispose();
    wroughtIron.dispose();
    teakWood.dispose();
    warmBulb.dispose();
    innerEarMat.dispose();
    whiskerMat.dispose();
    for (const c of Object.values(catCoats)) {
      c.bodyMat.dispose();
      c.headMat.dispose();
      c.earOuterMat.dispose();
      c.sockMat.dispose();
      c.noseMat.dispose();
      c.eyeMat.dispose();
      c.tailTipMat.dispose();
    }
  };

  return {
    cobbleRoad,
    promenadeStone,
    asphaltRoad,
    unmarkedAsphaltRoad,
    crosswalkRoad,
    sidewalkPavement,
    graniteCurb,
    terrainEarthSand,
    sandMoundMat,
    tramPaving,
    parkGrass,
    facades,
    galataMasonry,
    galataRoof,
    cartCabinet,
    cartSignage,
    brassTrim,
    stainlessSteel,
    terracottaRoof,
    leadDome,
    turkishFlag,
    checkerDecal,
    stripedAwning,
    wroughtIron,
    teakWood,
    warmBulb,
    roadTextures,
    catCoats,
    textures,
    dispose,
  };
}

// ----------------------------------------------------------------------------
// COMPOSITE 3–12 PART 3D ASSET PREFABS (GROUNDED AT Y = 0)
// ----------------------------------------------------------------------------

/**
 * Hero Galata Tower matching Genoese stone reference (galata02_479269b9.webp):
 * Irregular multi-course rubble masonry cylinder, recessed arched loophole slits,
 * stone corbel brackets, 14-bay Romanesque arched Revak gallery, parapet balustrade,
 * standing-seam zinc/lead conical roof with 4 gable dormers & 3-sphere golden alem.
 */
export function createGalataTowerAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'GalataTower';

  const limestoneMat = new THREE.MeshStandardMaterial({ color: '#c4b8a6', roughness: 0.82, metalness: 0.04 });
  const recessGlassMat = new THREE.MeshStandardMaterial({
    color: '#1b262d',
    roughness: 0.16,
    metalness: 0.35,
  });
  const darkMasonryTrim = new THREE.MeshStandardMaterial({ color: '#6b6359', roughness: 0.9, metalness: 0.04 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e5b84b',
    roughness: 0.24,
    metalness: 0.92,
  });

  // Stepped polygonal plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(8.15, 8.75, 4.6, 20), mats.galataMasonry);
  plinth.position.y = 2.3;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main Genoese rubble-stone cylindrical shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(6.82, 7.45, 33.4, 32, 4), mats.galataMasonry);
  shaft.position.y = 21.3;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Mid-height & upper ashlar limestone string-course rings
  for (const [ry, rr, tube] of [
    [12.5, 7.28, 0.28],
    [25.5, 7.05, 0.24],
    [37.4, 7.12, 0.36],
  ]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, tube, 8, 32), limestoneMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // Scattered medieval arched loopholes & deeply recessed gothic tower windows along shaft
  const loopholes: Array<[number, number, number, number]> = [
    [0.12, 33.2, 0.85, 1.75],
    [0.64, 34.4, 0.45, 1.15],
    [1.18, 31.4, 0.65, 1.35],
    [1.82, 27.6, 0.42, 1.1],
    [2.45, 33.8, 0.82, 1.65],
    [3.12, 22.8, 0.48, 1.2],
    [3.88, 32.0, 0.78, 1.55],
    [4.62, 28.4, 0.46, 1.1],
    [5.34, 34.8, 0.54, 1.25],
    [5.85, 29.6, 0.45, 1.15],
  ];
  for (const [ang, ly, w, h] of loopholes) {
    const t = THREE.MathUtils.clamp((ly - 4.6) / 33.4, 0, 1);
    const rad = THREE.MathUtils.lerp(7.45, 6.82, t);
    const bay = new THREE.Group();
    bay.position.set(Math.sin(ang) * (rad - 0.04), ly, Math.cos(ang) * (rad - 0.04));
    bay.rotation.y = ang;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, h + 0.28, 0.32), darkMasonryTrim);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.36), recessGlassMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, 0.18, 0.48), limestoneMat);
    sill.position.y = -h * 0.5 - 0.1;
    bay.add(frame, pane, sill);
    group.add(bay);
  }

  // 20 projecting stone corbel brackets supporting the cantilevered observation deck
  const corbelCount = 20;
  for (let i = 0; i < corbelCount; i++) {
    const a = (i / corbelCount) * Math.PI * 2;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 1.05), limestoneMat);
    bracket.position.set(Math.sin(a) * 7.12, 38.05, Math.cos(a) * 7.12);
    bracket.rotation.y = a;
    bracket.rotation.x = 0.22;
    bracket.castShadow = true;
    group.add(bracket);
  }

  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(7.72, 7.36, 1.1, 32), limestoneMat);
  galleryDeck.position.y = 39.05;
  galleryDeck.castShadow = true;
  galleryDeck.receiveShadow = true;
  group.add(galleryDeck);

  // Recessed inner arcade core (belvedere cylinder)
  const belvedereCore = new THREE.Mesh(new THREE.CylinderGeometry(6.18, 6.18, 5.4, 28), recessGlassMat);
  belvedereCore.position.y = 42.3;
  belvedereCore.castShadow = true;
  group.add(belvedereCore);

  // 14-bay Romanesque stone arcade (Revak) with pilasters, stone piers & arched spandrels
  const bayCount = 14;
  const ringR = 6.95;
  for (let i = 0; i < bayCount; i++) {
    const a = (i / bayCount) * Math.PI * 2;
    const pilaster = new THREE.Group();
    pilaster.position.set(Math.sin(a) * ringR, 42.1, Math.cos(a) * ringR);
    pilaster.rotation.y = a;

    const col = new THREE.Mesh(new THREE.BoxGeometry(0.76, 4.9, 0.86), limestoneMat);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.36, 1.05), limestoneMat);
    cap.position.y = 2.42;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 1.02), darkMasonryTrim);
    base.position.y = -2.35;
    pilaster.add(col, cap, base);
    group.add(pilaster);

    // Arched limestone spandrel spanning between adjacent pilasters
    const midA = ((i + 0.5) / bayCount) * Math.PI * 2;
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.sin(midA) * ringR, 43.35, Math.cos(midA) * ringR);
    archGroup.rotation.y = midA;

    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.25, 6, 14, Math.PI), limestoneMat);
    arch.castShadow = true;
    const lintelWall = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.9, 0.72), limestoneMat);
    lintelWall.position.y = 1.2;
    archGroup.add(arch, lintelWall);
    group.add(archGroup);
  }

  // Upper observation parapet terrace & carved stone balustrade piers
  const parapetFloor = new THREE.Mesh(new THREE.CylinderGeometry(7.25, 7.12, 0.75, 28), limestoneMat);
  parapetFloor.position.y = 45.35;
  group.add(parapetFloor);

  for (let i = 0; i < bayCount; i++) {
    const a = (i / bayCount) * Math.PI * 2;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.25, 0.64), limestoneMat);
    pier.position.set(Math.sin(a) * 6.86, 46.3, Math.cos(a) * 6.86);
    pier.rotation.y = a;
    group.add(pier);
  }
  const parapetRail = new THREE.Mesh(new THREE.TorusGeometry(6.86, 0.2, 8, 28), limestoneMat);
  parapetRail.rotation.x = Math.PI / 2;
  parapetRail.position.y = 46.85;
  group.add(parapetRail);

  // Standing-seam zinc/lead conical roof with eaves apron
  const coneDrum = new THREE.Mesh(new THREE.CylinderGeometry(6.18, 6.26, 1.4, 28), mats.galataRoof);
  coneDrum.position.y = 46.9;
  const coneRoof = new THREE.Mesh(new THREE.ConeGeometry(6.55, 13.8, 28), mats.galataRoof);
  coneRoof.position.y = 54.4;
  coneRoof.castShadow = true;
  group.add(coneDrum, coneRoof);

  // 4 cardinal peaked gable dormer windows nestled into the lead cone slope
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const dormer = new THREE.Group();
    dormer.position.set(Math.sin(a) * 4.55, 51.8, Math.cos(a) * 4.55);
    dormer.rotation.y = a;

    const dBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 1.45), limestoneMat);
    const dCap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.9, 4), mats.galataRoof);
    dCap.position.y = 1.08;
    dCap.rotation.y = Math.PI / 4;
    const dPane = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.84, 0.16), recessGlassMat);
    dPane.position.set(0, -0.05, 0.72);
    dormer.add(dBox, dCap, dPane);
    group.add(dormer);
  }

  // 3-tier gilded Ottoman alem finial crowning the peak
  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 4.1, 12), goldMat);
  finialStem.position.y = 62.3;
  const orbLarge = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 14), goldMat);
  orbLarge.position.y = 62.1;
  const orbMid = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), goldMat);
  orbMid.position.y = 63.0;
  const orbTop = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), goldMat);
  orbTop.position.y = 63.75;
  group.add(finialStem, orbLarge, orbMid, orbTop);

  return group;
}

export function createOttomanMosqueAsset(
  mats: IstanbulMaterialLibrary,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'OttomanMosque';

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.7, metalness: 0.06 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#b5a289', roughness: 0.76 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f5c451', roughness: 0.2, metalness: 0.9 });

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(44, 1.8, 40), trimMat);
  terrace.position.y = 0.9;
  terrace.receiveShadow = true;
  g.add(terrace);

  const hall = new THREE.Mesh(new THREE.BoxGeometry(22, 13, 22), stoneMat);
  hall.position.set(0, 8.3, 0);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(10, 6.5, 0.4), mats.warmBulb);
    win.position.set(0, 8.8, side * 11.05);
    g.add(win);
  }

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 4.2, 20), trimMat);
  drum.position.set(0, 16.8, 0);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(8.6, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mats.leadDome,
  );
  dome.position.set(0, 18.6, 0);
  dome.castShadow = true;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.2, 8), goldMat);
  finial.position.set(0, 28.4, 0);
  g.add(drum, dome, finial);

  for (const mx of [-13.5, 13.5]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11, 3.4), trimMat);
    base.position.set(mx, 6.9, -8);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 22, 14), stoneMat);
    shaft.position.set(mx, 22.9, -8);
    shaft.castShadow = true;
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.45, 0.8, 14), trimMat);
    balcony.position.set(mx, 25.4, -8);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.5, 14), mats.leadDome);
    spire.position.set(mx, 37.6, -8);
    g.add(base, shaft, balcony, spire);
  }

  for (const fx of [-18, -11]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 8, 8), trimMat);
    pole.position.set(fx, 5.8, 16);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.2), mats.turkishFlag);
    flag.position.set(fx + 1.7, 8.5, 16);
    g.add(pole, flag);
  }

  g.scale.setScalar(scale);
  return g;
}

export function createBosphorusSuspensionBridgeAsset(): THREE.Group {
  const bridge = new THREE.Group();
  bridge.name = 'BosphorusBridge';

  const towerMat = new THREE.MeshStandardMaterial({ color: '#c8d1dc', roughness: 0.45, metalness: 0.55 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#39414a', roughness: 0.65, metalness: 0.35 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#9aa5b1', roughness: 0.4, metalness: 0.6 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(720, 2.6, 18), deckMat);
  deck.position.y = 42;
  bridge.add(deck);

  for (const px of [-210, 210]) {
    for (const pz of [-8.2, 8.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(5.8, 118, 5.8), towerMat);
      leg.position.set(px, 59, pz);
      bridge.add(leg);
    }
    for (const cy of [68, 108]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(4.8, 4.4, 18.5), towerMat);
      cross.position.set(px, cy, 0);
      bridge.add(cross);
    }
  }

  for (const cz of [-8.2, 8.2]) {
    const pts: THREE.Vector3[] = [];
    for (let sx = -350; sx <= 350; sx += 18) {
      let y = 114;
      if (Math.abs(sx) <= 210) {
        const t = sx / 210;
        y = 47 + 68 * (t * t);
      } else {
        const t = (Math.abs(sx) - 210) / 140;
        y = 115 - 70 * t;
      }
      pts.push(new THREE.Vector3(sx, y, cz));

      if (Math.abs(sx) < 205 && sx % 36 === 0) {
        const hLen = Math.max(2, y - 43);
        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, hLen, 6), cableMat);
        hanger.position.set(sx, 43 + hLen * 0.5, cz);
        bridge.add(hanger);
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.68, 6, false), cableMat);
    bridge.add(cable);
  }

  return bridge;
}

export function createGalataBridgeAsset(
  lengthMeters: number,
  mats: IstanbulMaterialLibrary,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GalataBridge';
  const deckMat = new THREE.MeshStandardMaterial({ color: '#47505a', roughness: 0.72, metalness: 0.25 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#29323c', roughness: 0.5, metalness: 0.6 });

  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, lengthMeters), deckMat);
  mainDeck.position.y = 4.2;
  mainDeck.receiveShadow = true;
  mainDeck.castShadow = true;
  g.add(mainDeck);

  // Lower Golden Horn café gallery deck
  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 1.0, lengthMeters * 0.94), steelMat);
  lowerDeck.position.y = 1.9;
  g.add(lowerDeck);

  // Bridge piers & warm lamps along railing
  const spanCount = Math.max(4, Math.floor(lengthMeters / 45));
  for (let i = 0; i <= spanCount; i++) {
    const z = -lengthMeters * 0.5 + (i / spanCount) * lengthMeters;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(24.6, 5.2, 2.8), steelMat);
    pier.position.set(0, 1.2, z);
    g.add(pier);

    for (const sx of [-11.4, 11.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.4, 6), mats.wroughtIron);
      post.position.set(sx, 6.5, z);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.warmBulb);
      lamp.position.set(sx, 8.3, z);
      g.add(post, lamp);
    }
  }

  return g;
}

export function createFerryTerminalAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'KarakoyFerryPier';

  const hallMat = new THREE.MeshStandardMaterial({ color: '#eadcc7', roughness: 0.72, metalness: 0.05 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.7, 54), mats.teakWood);
  deck.position.set(0, 1.35, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  for (let px = -14; px <= 14; px += 10) {
    for (let pz = -22; pz <= 22; pz += 11) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 4.6, 10), mats.wroughtIron);
      pile.position.set(px, -0.7, pz);
      group.add(pile);
    }
  }

  const hall = new THREE.Mesh(new THREE.BoxGeometry(19, 5.2, 21), hallMat);
  hall.position.set(0, 4.2, -5);
  hall.castShadow = true;
  hall.receiveShadow = true;
  group.add(hall);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(15.2, 4.2, 4), mats.terracottaRoof);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 8.8, -5);
  roof.castShadow = true;
  group.add(roof);

  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.4, 13), mats.warmBulb);
    win.position.set(side * 9.55, 4.2, -5);
    group.add(win);
  }

  for (const lz of [12, 22]) {
    for (const lx of [-13, 13]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), mats.wroughtIron);
      post.position.set(lx, 3.4, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), mats.warmBulb);
      bulb.position.set(lx, 5.3, lz);
      group.add(post, bulb);
    }
  }

  return group;
}

/**
 * Detailed Istanbul Simit / Kestane / Közde Mısır Street Cart matching t7BZo7_2871f602.png:
 * Barrel-vaulted striped scalloped awning with gold edge trim, hanging signboard,
 * crimson brass-trimmed enameled cabinet with "KÖZDE MISIR" plaque, stainless steel deck,
 * charcoal corn grill, sesame simit glass tray, dial scale, 16-spoke carriage wheels & caster wheels.
 */
export function createSimitCartAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SimitCart';

  const redEnamelMat = new THREE.MeshPhysicalMaterial({
    color: '#aa1c1e',
    roughness: 0.34,
    metalness: 0.16,
    clearcoat: 0.45,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#e5f2f8',
    roughness: 0.08,
    transparent: true,
    opacity: 0.34,
  });
  const simitMat = new THREE.MeshStandardMaterial({ color: '#d48b3b', roughness: 0.72 });
  const cornMat = new THREE.MeshStandardMaterial({ color: '#ebbd2f', roughness: 0.58 });
  const chestnutMat = new THREE.MeshStandardMaterial({ color: '#452312', roughness: 0.62 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#2b120c',
    emissive: '#9c2d0c',
    emissiveIntensity: 0.35,
  });
  const paperMat = new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.85 });

  // 1. Enameled Crimson Cabinet Body with Side Plaque & Brass Corner Moldings
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.72, 0.86), redEnamelMat);
  cabinet.position.set(0, 0.74, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  for (const sz of [-0.436, 0.436]) {
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.66), mats.cartCabinet);
    plaque.position.set(0, 0.74, sz);
    if (sz < 0) plaque.rotation.y = Math.PI;
    g.add(plaque);
  }

  for (const [cx, cz] of [
    [-0.87, -0.43],
    [0.87, -0.43],
    [-0.87, 0.43],
    [0.87, 0.43],
  ]) {
    const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.74, 0.045), mats.brassTrim);
    cornerPost.position.set(cx, 0.74, cz);
    g.add(cornerPost);
  }
  const chassisFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.05, 0.9), mats.brassTrim);
  chassisFrame.position.set(0, 0.37, 0);
  g.add(chassisFrame);

  // 2. Overhanging Brushed Stainless-Steel Deck
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.055, 0.98), mats.stainlessSteel);
  counterTop.position.set(0, 1.13, 0);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  g.add(counterTop);

  // Left: Retro red dial scale & kraft paper cone cups
  const scaleBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.2), redEnamelMat);
  scaleBase.position.set(-0.74, 1.24, 0.12);
  const scaleDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.4 }),
  );
  scaleDial.rotation.x = Math.PI / 2;
  scaleDial.position.set(-0.74, 1.32, 0.2);
  const scalePan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.03, 14), mats.stainlessSteel);
  scalePan.position.set(-0.74, 1.37, 0.12);
  g.add(scaleBase, scaleDial, scalePan);

  for (const cx of [-0.46, -0.37]) {
    const coneCup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.018, 0.17, 10), paperMat);
    coneCup.position.set(cx, 1.24, -0.22);
    g.add(coneCup);
  }

  // Center-Left: Roast chestnut pan & sesame Simit glass showcase tray
  const chestnutPan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.04, 18), mats.wroughtIron);
  chestnutPan.position.set(-0.22, 1.17, -0.02);
  g.add(chestnutPan);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.3;
    const r = (i % 3) * 0.06;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), chestnutMat);
    nut.scale.set(1.2, 0.72, 1.0);
    nut.position.set(-0.22 + Math.cos(a) * r, 1.2, -0.02 + Math.sin(a) * r);
    g.add(nut);
  }

  const vitrine = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.36), glassMat);
  vitrine.position.set(-0.18, 1.3, 0.24);
  g.add(vitrine);
  const simitGeo = new THREE.TorusGeometry(0.085, 0.028, 7, 14);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const ring = new THREE.Mesh(simitGeo, simitMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-0.34 + col * 0.16, 1.22 + row * 0.065, 0.24);
      g.add(ring);
    }
  }

  // Right: Charcoal Ember Box Grill with Golden Corn Cobs ("Közde Mısır")
  const grillBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.56), mats.wroughtIron);
  grillBox.position.set(0.46, 1.22, 0.02);
  const emberBed = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.48), emberMat);
  emberBed.position.set(0.46, 1.27, 0.02);
  g.add(grillBox, emberBed);

  for (let r = -2; r <= 2; r++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.66, 6), mats.wroughtIron);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0.46, 1.295, 0.02 + r * 0.095);
    g.add(bar);
  }
  for (let c = 0; c < 8; c++) {
    const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.21, 10), cornMat);
    cob.rotation.x = Math.PI / 2;
    cob.rotation.z = (c % 2 === 0 ? 1 : -1) * 0.12;
    cob.position.set(0.24 + (c % 4) * 0.145, 1.335 + Math.floor(c / 4) * 0.055, (c % 2) * 0.14 - 0.05);
    g.add(cob);
  }

  // 3. 4 Slender Brass Canopy Poles + Ball Finials + Hanging Sign
  for (const [px, pz] of [
    [-0.84, -0.4],
    [0.84, -0.4],
    [-0.84, 0.4],
    [0.84, 0.4],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 1.18, 10), mats.brassTrim);
    pole.position.set(px, 1.72, pz);
    pole.castShadow = true;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), mats.brassTrim);
    finial.position.set(px, 2.66, pz);
    g.add(pole, finial);
  }

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.026), mats.cartSignage);
  signBoard.position.set(0, 2.04, 0.18);
  g.add(signBoard);

  // 4. Vaulted Barrel-Arch Striped Canvas Awning + Scalloped Valance Fringe
  const canopyArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 2.04, 24, 1, false, 0, Math.PI),
    mats.stripedAwning,
  );
  canopyArch.rotation.z = Math.PI / 2;
  canopyArch.rotation.y = Math.PI;
  canopyArch.position.set(0, 2.28, 0);
  canopyArch.scale.set(1.0, 1.0, 0.62);
  canopyArch.castShadow = true;
  g.add(canopyArch);

  // Scalloped front & rear awning valance border
  for (const vz of [-0.55, 0.55]) {
    const valance = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.14, 0.02), mats.stripedAwning);
    valance.position.set(0, 2.21, vz);
    g.add(valance);
  }
  for (const vx of [-1.01, 1.01]) {
    const sideValance = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 1.12), mats.stripedAwning);
    sideValance.position.set(vx, 2.21, 0);
    g.add(sideValance);
  }

  // 5. Twin Large 16-Spoke Carriage Wheels with Fenders + Twin Rear Swivel Casters + Push Bar
  for (const wz of [-0.49, 0.49]) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(-0.36, 0.36, wz);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.024, 8, 28), mats.wroughtIron);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.07, 12), mats.brassTrim);
    hub.rotation.x = Math.PI / 2;
    wheelGroup.add(rim, hub);

    for (let s = 0; s < 16; s++) {
      const ang = (s / 16) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.68, 6), mats.stainlessSteel);
      spoke.rotation.z = ang;
      wheelGroup.add(spoke);
    }

    // Curved crimson wheel fender above wheel
    const fender = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.024, 6, 18, Math.PI * 0.92),
      mats.brassTrim,
    );
    fender.rotation.z = 0.14;
    wheelGroup.add(fender);
    g.add(wheelGroup);
  }

  // Rear pivoting casters at push-handle side (+X)
  for (const cz of [-0.34, 0.34]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.22, 8), mats.brassTrim);
    leg.position.set(0.74, 0.25, cz);
    const casterWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 14), mats.wroughtIron);
    casterWheel.rotation.x = Math.PI / 2;
    casterWheel.position.set(0.74, 0.095, cz);
    g.add(leg, casterWheel);
  }

  // Chrome & teak push handle bar extending from right (+X) deck
  for (const hz of [-0.32, 0.32]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 8), mats.stainlessSteel);
    arm.rotation.z = -Math.PI * 0.34;
    arm.position.set(1.06, 1.12, hz);
    g.add(arm);
  }
  const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 10), mats.teakWood);
  gripBar.rotation.x = Math.PI / 2;
  gripBar.position.set(1.22, 1.21, 0);
  g.add(gripBar);

  // 6. Istanbul Street Vendor behind cart (-Z)
  const vendor = new THREE.Group();
  vendor.position.set(-0.08, 0, -0.82);
  const vCoat = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.62, 0.24),
    new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.8 }),
  );
  vCoat.position.y = 1.08;
  const vLegs = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.78, 0.2),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 }),
  );
  vLegs.position.y = 0.4;
  const vHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#dfb190', roughness: 0.65 }),
  );
  vHead.position.y = 1.56;
  const vBeanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mats.wroughtIron,
  );
  vBeanie.position.y = 1.6;
  vendor.add(vCoat, vLegs, vHead, vBeanie);
  g.add(vendor);

  return g;
}

export function createNostalgicTramAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const tram = new THREE.Group();
  tram.name = 'NostalgicTram';

  const redMat = new THREE.MeshPhysicalMaterial({
    color: '#b91c1c',
    roughness: 0.3,
    metalness: 0.25,
    clearcoat: 0.75,
  });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });

  const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 6.2), mats.wroughtIron);
  bogie.position.y = 0.26;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.35, 8.6), redMat);
  lower.position.y = 1.15;
  lower.castShadow = true;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.25, 8.3), creamMat);
  upper.position.y = 2.45;
  upper.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.32, 8.0), roofMat);
  roof.position.y = 3.2;

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.85, 6.8), mats.warmBulb);
  sideWin.position.y = 2.45;
  const headFront = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), mats.warmBulb);
  headFront.rotation.x = Math.PI / 2;
  headFront.position.set(0, 1.25, 4.32);

  const panto = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 1.4), roofMat);
  panto.position.y = 3.8;

  tram.add(bogie, lower, upper, roof, sideWin, headFront, panto);
  return tram;
}

export function createIstanbulTaxiAsset(mats: IstanbulMaterialLibrary): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
} {
  const group = new THREE.Group();
  group.name = 'IstanbulTaxi';

  const yellowPaint = new THREE.MeshPhysicalMaterial({
    color: '#f5b800',
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1b2631',
    roughness: 0.12,
    metalness: 0.85,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#b8251e',
    emissive: '#6e110c',
    emissiveIntensity: 0.28,
    roughness: 0.25,
  });
  const taxiSignMat = new THREE.MeshStandardMaterial({
    color: '#f5d47a',
    emissive: '#9e7018',
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.64, 4.35), yellowPaint);
  lowerBody.position.y = 0.62;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  group.add(lowerBody);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.25), yellowPaint);
  cabin.position.set(0, 1.18, -0.15);
  cabin.castShadow = true;
  group.add(cabin);

  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.08), glassMat);
  glassBand.position.set(0, 1.17, -0.15);
  group.add(glassBand);

  for (const sx of [-0.95, 0.95]) {
    const decal = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 2.8), mats.checkerDecal);
    decal.position.set(sx, 0.66, -0.1);
    group.add(decal);
  }

  const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.2, 0.28), taxiSignMat);
  signBox.position.set(0, 1.56, 0.12);
  group.add(signBox);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.18), mats.wroughtIron);
  frontBumper.position.set(0, 0.38, 2.18);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.18), mats.wroughtIron);
  rearBumper.position.set(0, 0.38, -2.18);
  group.add(frontBumper, rearBumper);

  for (const lx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), mats.warmBulb);
    hl.position.set(lx, 0.68, 2.17);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), taillightMat);
    tl.position.set(lx, 0.68, -2.17);
    group.add(hl, tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hubMat = new THREE.MeshStandardMaterial({ color: '#b4bac2', roughness: 0.35, metalness: 0.75 });

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-0.92, 1.32, true],
    [0.92, 1.32, true],
    [-0.92, -1.32, false],
    [0.92, -1.32, false],
  ];

  for (const [wx, wz, isFront] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.34, wz);
    const wheelMesh = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, mats.wroughtIron);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    wheelMesh.add(tire, hub);
    steerPivot.add(wheelMesh);
    group.add(steerPivot);
    wheels.push(wheelMesh);
    if (isFront) frontWheelPivots.push(steerPivot);
  }

  return { group, wheels, frontWheelPivots };
}

export function createBosphorusFerryAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const ferry = new THREE.Group();
  ferry.name = 'BosphorusFerry';
  const hullMat = new THREE.MeshStandardMaterial({ color: '#1b2632', roughness: 0.65, metalness: 0.2 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3efe8', roughness: 0.55, metalness: 0.06 });
  const funnelMat = new THREE.MeshStandardMaterial({ color: '#e6a32e', roughness: 0.5, metalness: 0.2 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(34, 3.8, 10.5), hullMat);
  hull.position.y = 1.9;
  hull.castShadow = true;
  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 3.1, 9.2), whiteMat);
  lowerDeck.position.y = 5.1;
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(21, 2.7, 7.8), whiteMat);
  upperDeck.position.y = 7.9;

  for (const sz of [-4.65, 4.65]) {
    const strip1 = new THREE.Mesh(new THREE.BoxGeometry(24, 1.3, 0.14), mats.warmBulb);
    strip1.position.set(0, 5.2, sz);
    ferry.add(strip1);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.4, 6.2), whiteMat);
  bridge.position.set(6.5, 10.3, 0);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 4.6, 12), funnelMat);
  funnel.position.set(-2.5, 11.1, 0);
  const funnelTop = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.9, 12), hullMat);
  funnelTop.position.set(-2.5, 13.3, 0);
  ferry.add(hull, lowerDeck, upperDeck, bridge, funnel, funnelTop);
  return ferry;
}

export function createBosphorusTeaTableAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CayGardenTable';

  const teaMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    emissive: '#7f1d1d',
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });
  const saucerMat = new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.3 });

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 16), mats.teakWood);
  tableTop.position.y = 0.74;
  tableTop.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 8), mats.wroughtIron);
  stem.position.y = 0.36;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.04, 12), mats.wroughtIron);
  foot.position.y = 0.02;
  g.add(tableTop, stem, foot);

  for (const sx of [-0.14, 0.14]) {
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.015, 12), saucerMat);
    saucer.position.set(sx, 0.775, 0);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.095, 10), teaMat);
    glass.position.set(sx, 0.83, 0);
    g.add(saucer, glass);
  }

  for (const dir of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), mats.teakWood);
    seat.position.set(dir * 0.72, 0.46, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.42), mats.teakWood);
    back.position.set(dir * 0.91, 0.68, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.45, 0.38), mats.wroughtIron);
    leg.position.set(dir * 0.72, 0.225, 0);
    g.add(seat, back, leg);
  }

  return g;
}

export function createOrnateStreetLampAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'IstanbulStreetLamp';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.8, 10), mats.wroughtIron);
  base.position.y = 0.4;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 3.6, 8), mats.wroughtIron);
  shaft.position.y = 2.6;
  shaft.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.12, 0.16, 8), mats.wroughtIron);
  neck.position.y = 4.42;
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.42, 6), mats.warmBulb);
  bulb.position.y = 4.68;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.25, 6), mats.wroughtIron);
  cap.position.y = 4.98;
  g.add(base, shaft, neck, bulb, cap);
  return g;
}

export function createParkBenchAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'PromenadeBench';
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.55), mats.teakWood);
  seat.position.y = 0.48;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.08), mats.teakWood);
  back.position.set(0, 0.78, -0.24);
  back.rotation.x = -0.15;
  back.castShadow = true;
  for (const lx of [-0.88, 0.88]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.52), mats.wroughtIron);
    leg.position.set(lx, 0.24, 0);
    g.add(leg);
  }
  g.add(seat, back);
  return g;
}

export function createTrafficConeAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'TrafficCone';
  const orangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.42 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.25,
    emissive: '#fef3c7',
    emissiveIntensity: 0.22,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), mats.wroughtIron);
  base.position.y = 0.03;
  base.castShadow = true;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.76, 14), orangeMat);
  cone.position.y = 0.43;
  cone.castShadow = true;
  const collarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.108, 0.11, 14), stripeMat);
  collarTop.position.y = 0.56;
  const collarLow = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.11, 14), stripeMat);
  collarLow.position.y = 0.34;
  g.add(base, cone, collarTop, collarLow);
  return g;
}

export function createStormDrainGrateAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'StormDrainGrate';
  const darkRecess = new THREE.MeshStandardMaterial({ color: '#111316', roughness: 0.95 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.46), mats.wroughtIron);
  frame.position.y = 0.015;
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.032, 0.36), darkRecess);
  recess.position.y = 0.016;
  g.add(frame, recess);
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.36), mats.wroughtIron);
    bar.position.set(i * 0.088, 0.02, 0);
    g.add(bar);
  }
  return g;
}

export function createStonePlanterPotAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SidewalkPlanterPot';
  const potMat = new THREE.MeshStandardMaterial({ color: '#b4a590', roughness: 0.86 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3e2d20', roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#3b6b2f', roughness: 0.84 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.68, 16), potMat);
  pot.position.y = 0.34;
  pot.castShadow = true;
  pot.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 14), soilMat);
  soil.position.y = 0.67;
  g.add(pot, soil);

  for (const [bx, by, bz, r] of [
    [0, 0.95, 0, 0.36],
    [-0.18, 0.85, 0.14, 0.25],
    [0.19, 0.88, -0.1, 0.26],
  ]) {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), foliageMat);
    bush.position.set(bx, by, bz);
    bush.castShadow = true;
    g.add(bush);
  }
  return g;
}

export function createTrafficSignalPoleAsset(mats: IstanbulMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'TrafficSignalMast';
  const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.38, metalness: 0.72 });
  const redHead = new THREE.MeshStandardMaterial({ color: '#c42b2b', emissive: '#661111', emissiveIntensity: 0.28, roughness: 0.28 });
  const greenHead = new THREE.MeshStandardMaterial({ color: '#22a352', emissive: '#0c4f24', emissiveIntensity: 0.3, roughness: 0.28 });
  const amberHead = new THREE.MeshStandardMaterial({ color: '#d98c16', emissive: '#6b3e06', emissiveIntensity: 0.25, roughness: 0.28 });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 5.4, 12), steelMat);
  mast.position.y = 2.7;
  mast.castShadow = true;
  g.add(mast);

  // Curved cantilevered arm stretching out over roadway
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.1, 0),
    new THREE.Vector3(1.2, 5.55, 0),
    new THREE.Vector3(3.4, 5.65, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.075, 8, false), steelMat);
  arm.castShadow = true;
  g.add(arm);

  for (const [hx, activeCol] of [
    [2.1, amberHead],
    [3.2, greenHead],
  ] as const) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.76, 0.24), mats.wroughtIron);
    housing.position.set(hx, 5.18, 0);
    housing.castShadow = true;
    const lampTop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), redHead);
    lampTop.position.set(hx, 5.4, 0.11);
    const lampMid = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), activeCol);
    lampMid.position.set(hx, 5.18, 0.11);
    g.add(housing, lampTop, lampMid);
  }
  return g;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSandyShoreMoundAsset(mats: IstanbulMaterialLibrary, seed = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SandyShoreMound';
  const rand = mulberry32(seed + 101);

  // Randomized multi-lobe organic sand bank (unique dune silhouette, wind-ripple angle & pebbles per placement)
  const size = 8.4 + rand() * 3.0;
  const segs = 72;
  const sandGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  sandGeo.rotateX(-Math.PI / 2);

  const lobeCount = 2 + Math.floor(rand() * 3);
  const lobes: Array<{ ox: number; oz: number; rx: number; rz: number; h: number }> = [];
  for (let l = 0; l < lobeCount; l++) {
    const a = rand() * Math.PI * 2;
    const dist = l === 0 ? rand() * 0.14 : 0.22 + rand() * 0.34;
    lobes.push({
      ox: Math.cos(a) * dist,
      oz: Math.sin(a) * dist,
      rx: 0.72 + rand() * 0.65,
      rz: 0.72 + rand() * 0.65,
      h: l === 0 ? 1.15 + rand() * 0.55 : 0.52 + rand() * 0.55,
    });
  }

  const windAng = rand() * Math.PI * 2;
  const cosW = Math.cos(windAng);
  const sinW = Math.sin(windAng);
  const rippleFreq = 2.6 + rand() * 2.1;
  const ridgeTilt = (rand() - 0.5) * 0.85;
  const ridgeStrength = 0.24 + rand() * 0.32;
  const phaseShift = rand() * 10;

  const pos = sandGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (size * 0.5);
    const nz = z / (size * 0.5);

    let baseHeight = 0;
    for (let l = 0; l < lobes.length; l++) {
      const lb = lobes[l];
      const d = Math.hypot((nx - lb.ox) / lb.rx, (nz - lb.oz) / lb.rz);
      const fall = Math.max(0, 1 - d * d);
      baseHeight += Math.pow(fall, 1.38 + (l % 2) * 0.2) * lb.h;
    }

    const rFall = Math.max(0, 1 - (nx * nx + nz * nz));
    const ridgeLine = Math.exp(-Math.pow((nz - nx * ridgeTilt) * 3.8, 2)) * rFall;
    baseHeight += ridgeLine * ridgeStrength;

    const wx = x * cosW - z * sinW;
    const wz = x * sinW + z * cosW;
    const windRipple =
      (Math.sin(wx * rippleFreq + phaseShift + Math.sin(wz * 1.15) * 0.9) * 0.044 +
        Math.cos(wz * (rippleFreq * 1.45) - wx * 1.9) * 0.024) *
      Math.min(1, baseHeight * 2.1);
    const strataStep = Math.sin(baseHeight * (9.0 + ridgeStrength * 6.0) + phaseShift) * 0.025 * rFall;

    const finalY = baseHeight > 0.015 ? baseHeight + windRipple + strataStep : -0.2;
    pos.setY(i, finalY);
  }
  sandGeo.computeVertexNormals();

  const mound = new THREE.Mesh(sandGeo, mats.sandMoundMat);
  mound.receiveShadow = true;
  mound.castShadow = true;
  g.add(mound);

  // Seeded scattered coastal basalt, pebble & driftwood stones nestled around sand skirt
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#787066', roughness: 0.88 });
  const stoneCount = 3 + Math.floor(rand() * 4);
  for (let s = 0; s < stoneCount; s++) {
    const a = rand() * Math.PI * 2;
    const dist = size * (0.22 + rand() * 0.19);
    const sr = 0.20 + rand() * 0.26;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 1), stoneMat);
    rock.scale.set(1.0 + rand() * 0.5, 0.45 + rand() * 0.28, 0.9 + rand() * 0.4);
    rock.position.set(Math.cos(a) * dist, sr * 0.26, Math.sin(a) * dist);
    rock.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.4);
    rock.castShadow = true;
    rock.receiveShadow = true;
    g.add(rock);
  }
  return g;
}

function buildCatTorsoGeometry(): THREE.BufferGeometry {
  // Anatomical spline cross-sections along +Z (rump -> hip -> tucked waist -> chest -> neck)
  const rings: Array<[number, number, number, number]> = [
    [-0.225, 0.245, 0.020, 0.020],
    [-0.195, 0.258, 0.068, 0.064],
    [-0.125, 0.270, 0.094, 0.078],
    [-0.025, 0.265, 0.090, 0.074],
    [0.070, 0.270, 0.104, 0.082],
    [0.150, 0.282, 0.096, 0.080],
    [0.205, 0.312, 0.074, 0.066],
    [0.228, 0.342, 0.052, 0.050],
    [0.236, 0.355, 0.020, 0.020],
  ];

  const radialSegs = 20;
  const stride = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const [z, cy, rY, rX] = rings[r];
    const v = r / (rings.length - 1);
    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const phi = u * Math.PI * 2;
      const x = Math.sin(phi) * rX;
      const y = cy - Math.cos(phi) * rY;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * stride + c;
      const b = r * stride + (c + 1);
      const cV = (r + 1) * stride + c;
      const dV = (r + 1) * stride + (c + 1);
      indices.push(a, b, cV, b, dV, cV);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Photorealistic Istanbul Shorthair Cat matching `images_40cb5e96.jpg` proportions:
 * Lofted ribcage/haunches, white chest bib, articulated forelegs & booted hindlegs,
 * S-curved high tail, sculpted cheeks/muzzle, pink inner ears, slit-pupil almond eyes & whiskers.
 */
export function createIstanbulCatAsset(
  mats: IstanbulMaterialLibrary,
  variant: CatCoatVariant = 'tabby-grey',
): {
  group: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Object3D[];
} {
  const coat = mats.catCoats[variant] ?? mats.catCoats['tabby-grey'];
  const group = new THREE.Group();
  group.name = `IstanbulCat_${variant}`;

  // 1. Sculpted Lofted Body & Chest Bib
  const torso = new THREE.Mesh(buildCatTorsoGeometry(), coat.bodyMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Subtle fluffy chest bib tuft at breastbone
  const bibTuft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), coat.sockMat);
  bibTuft.scale.set(0.95, 1.18, 0.72);
  bibTuft.position.set(0, 0.25, 0.175);
  bibTuft.castShadow = true;
  group.add(bibTuft);

  // 2. Articulated Front & Back Legs with White Socks & Sculpted Paws (Forward = +Z)
  const legs: THREE.Object3D[] = [];

  for (const side of [-1, 1]) {
    // Foreleg assembly (shoulder at y=0.255)
    const forePivot = new THREE.Group();
    forePivot.position.set(side * 0.062, 0.255, 0.135);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.115, 12), coat.bodyMat);
    upperArm.position.set(0, -0.055, -0.008);
    upperArm.rotation.x = 0.14;
    upperArm.castShadow = true;

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.022, 0.105, 12), coat.bodyMat);
    forearm.position.set(0, -0.145, 0.0);
    forearm.castShadow = true;

    const wristSock = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.021, 0.058, 12), coat.sockMat);
    wristSock.position.set(0, -0.214, 0.004);
    wristSock.castShadow = true;

    const frontPaw = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), coat.sockMat);
    frontPaw.scale.set(0.96, 0.62, 1.38);
    frontPaw.position.set(0, -0.239, 0.020);
    frontPaw.castShadow = true;

    forePivot.add(upperArm, forearm, wristSock, frontPaw);
    group.add(forePivot);
    legs.push(forePivot);
  }

  for (const side of [-1, 1]) {
    // Hindleg assembly (hip at y=0.265)
    const hindPivot = new THREE.Group();
    hindPivot.position.set(side * 0.068, 0.265, -0.145);

    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), coat.bodyMat);
    thigh.scale.set(0.68, 1.18, 1.05);
    thigh.position.set(0, -0.045, 0.012);
    thigh.castShadow = true;

    const crus = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.022, 0.11, 12), coat.bodyMat);
    crus.position.set(0, -0.11, -0.022);
    crus.rotation.x = 0.44;
    crus.castShadow = true;

    // Signature tall white rear sock/boot like reference image
    const hindBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, 0.118, 12), coat.sockMat);
    hindBoot.position.set(0, -0.195, -0.022);
    hindBoot.rotation.x = -0.24;
    hindBoot.castShadow = true;

    const hindPaw = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), coat.sockMat);
    hindPaw.scale.set(0.95, 0.60, 1.45);
    hindPaw.position.set(0, -0.248, 0.012);
    hindPaw.castShadow = true;

    hindPivot.add(thigh, crus, hindBoot, hindPaw);
    group.add(hindPivot);
    legs.push(hindPivot);
  }

  // 3. Sculpted Head, Forehead Tabby Stripes, Eyes, Pink Ears & Whiskers
  const head = new THREE.Group();
  head.position.set(0, 0.365, 0.238);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 16), coat.headMat);
  cranium.scale.set(1.04, 0.90, 1.04);
  cranium.rotation.y = -Math.PI / 2;
  cranium.castShadow = true;
  head.add(cranium);

  // Twin rounded white whisker muzzle pads + chin
  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), coat.sockMat);
    pad.scale.set(1.05, 0.85, 1.15);
    pad.position.set(side * 0.021, -0.022, 0.078);
    head.add(pad);
  }
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), coat.sockMat);
  chin.scale.set(1.15, 0.65, 1.0);
  chin.position.set(0, -0.042, 0.068);
  head.add(chin);

  // Rose-pink nose leather
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.014, 3), coat.noseMat);
  nose.rotation.x = Math.PI * 0.56;
  nose.rotation.z = Math.PI;
  nose.position.set(0, -0.008, 0.104);
  head.add(nose);

  // Glossy slit-pupil feline almond eyes & pointed pink-lined ears
  const earOuterGeo = new THREE.ConeGeometry(0.037, 0.082, 4);
  const earInnerGeo = new THREE.ConeGeometry(0.022, 0.056, 3);
  const whiskerGeo = new THREE.CylinderGeometry(0.0008, 0.0003, 0.095, 4);

  for (const side of [-1, 1]) {
    // Eye
    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.036, 0.017, 0.074);
    eyePivot.rotation.set(0, side * 0.30, side * 0.14);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 14, 12), coat.eyeMat);
    eyeball.scale.set(1.15, 0.92, 0.58);
    eyeball.rotation.y = -Math.PI / 2;
    eyePivot.add(eyeball);
    head.add(eyePivot);

    // Sculpted Ear
    const ear = new THREE.Group();
    ear.position.set(side * 0.050, 0.072, -0.004);
    ear.rotation.set(0.18, side * 0.14, -side * 0.25);

    const earOuter = new THREE.Mesh(earOuterGeo, coat.earOuterMat);
    earOuter.scale.set(1.0, 1.0, 0.54);
    earOuter.rotation.y = Math.PI / 4;
    earOuter.castShadow = true;

    const earInner = new THREE.Mesh(earInnerGeo, coat.innerEarMat);
    earInner.scale.set(1.0, 1.0, 0.35);
    earInner.position.set(0, -0.004, 0.010);
    ear.add(earOuter, earInner);
    head.add(ear);

    // 5 crisp translucent white whiskers per cheek
    for (let w = 0; w < 5; w++) {
      const whisker = new THREE.Mesh(whiskerGeo, coat.whiskerMat);
      const fanY = (w - 2) * 0.14;
      whisker.position.set(side * 0.062, -0.022 + (w - 2) * 0.005, 0.080 - Math.abs(w - 2) * 0.004);
      whisker.rotation.z = Math.PI / 2 + side * (0.14 + fanY * 0.4);
      whisker.rotation.y = side * (-0.28 + fanY * 0.22);
      head.add(whisker);
    }
  }
  group.add(head);

  // 4. Upright Proudly Curved Tail (`TubeGeometry` along greeting S-curve)
  const tail = new THREE.Group();
  tail.position.set(0, 0.268, -0.205);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.055, -0.068),
    new THREE.Vector3(0, 0.165, -0.098),
    new THREE.Vector3(0, 0.285, -0.092),
    new THREE.Vector3(0, 0.355, -0.072),
  ]);
  const tailTube = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 18, 0.024, 10, false), coat.bodyMat);
  tailTube.castShadow = true;

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), coat.tailTipMat);
  tailTip.position.set(0, 0.355, -0.072);
  tailTip.castShadow = true;

  tail.add(tailTube, tailTip);
  group.add(tail);

  return { group, head, tail, legs };
}

// ----------------------------------------------------------------------------
// RUNTIME .GLB EXPORT FROM THE ISTANBUL ASSET PACKAGE
// ----------------------------------------------------------------------------
export async function exportAssetPackEntryToGlb(assetId: string): Promise<Blob> {
  const mats = createIstanbulMaterialLibrary(4, 0.65);
  let targetGroup: THREE.Group;

  switch (assetId) {
    case 'galata-tower':
      targetGroup = createGalataTowerAsset(mats);
      break;
    case 'ottoman-mosque':
      targetGroup = createOttomanMosqueAsset(mats, 1);
      break;
    case 'simit-cart':
      targetGroup = createSimitCartAsset(mats);
      break;
    case 'nostalgic-tram':
      targetGroup = createNostalgicTramAsset(mats);
      break;
    case 'istanbul-taxi':
      targetGroup = createIstanbulTaxiAsset(mats).group;
      break;
    case 'bosphorus-ferry':
      targetGroup = createBosphorusFerryAsset(mats);
      break;
    case 'cay-table':
      targetGroup = createBosphorusTeaTableAsset(mats);
      break;
    case 'street-lamp':
      targetGroup = createOrnateStreetLampAsset(mats);
      break;
    case 'traffic-signal':
      targetGroup = createTrafficSignalPoleAsset(mats);
      break;
    case 'sandy-shore-mound':
      targetGroup = createSandyShoreMoundAsset(mats);
      break;
    case 'stray-cat': {
      const resp = await fetch('/assets/cats/cat_walk.glb');
      if (resp.ok) {
        mats.dispose();
        return await resp.blob();
      }
      targetGroup = createIstanbulCatAsset(mats, 'tabby-grey').group;
      break;
    }
    case 'park-bench':
    default:
      targetGroup = createParkBenchAsset(mats);
      break;
  }

  const exporter = new GLTFExporter();
  return new Promise<Blob>((resolve, reject) => {
    exporter.parse(
      targetGroup,
      (result) => {
        mats.dispose();
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          resolve(new Blob([JSON.stringify(result)], { type: 'application/json' }));
        }
      },
      (err) => {
        mats.dispose();
        reject(err);
      },
      { binary: true },
    );
  });
}
