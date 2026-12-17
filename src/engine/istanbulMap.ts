import * as THREE from 'three';
import {
  AssetPackOptions,
  createBosphorusSuspensionBridgeAsset,
  createBosphorusTeaTableAsset,
  createFerryTerminalAsset,
  createGalataBridgeAsset,
  createGalataTowerAsset,
  createIstanbulMaterialLibrary,
  createOttomanMosqueAsset,
  createParkBenchAsset,
  createSandyShoreMoundAsset,
  DEFAULT_ASSET_PACK_OPTIONS,
} from '../assets-pack/istanbulAssetPack';
import { loadNormalizedLandmarkGlb } from '../assets-pack/landmarkGlbLoader';
import { GpsCoordinate, MAP_CONFIG } from '../config/gameConfig';
import { buildCivilEngineeredStreetNetwork } from './civilRoadNetwork';
import {
  BridgeZone,
  createShorelineSdfTexture,
  exactGroundHeightAt,
  findWaterShippingPoint,
  getActiveWaterPolygons,
  getTerraPrinterLandmarks,
  groundHeightAt,
  groundSlopeAt,
  is3mfTerrainActive,
  isInsideBoxCollider,
  isNearRoadMaskAt,
  isRoadMaskAt,
  isWaterAt,
  ISTANBUL_WATER_WGS84,
  latLngToWorld,
  loadTerraPrinterDem,
  ObstacleCollider,
  probeShorelineEdge,
  pushOutOfWater,
  sampleLocalShorelinePoints,
  sampleTerrainNormalAt,
  sampleWaterCurrentAt,
  set3mfGroundRaycaster,
  setActiveGeoContext,
  signedShoreDistanceAt,
  surfaceKindAt,
  worldToLatLng,
  WorldPoint,
} from './istanbulRealGeo';
import {
  HERO_LANDMARK_SPOTS,
  loadTerra3mfColliders,
  loadTerra3mfManifest,
  Map3mfTileStreamer,
  Terra3mfManifest,
} from './map3mfLoader';

export {
  exactGroundHeightAt,
  findWaterShippingPoint,
  getActiveWaterPolygons,
  groundHeightAt,
  groundSlopeAt,
  is3mfTerrainActive,
  isInsideBoxCollider,
  isNearRoadMaskAt,
  isRoadMaskAt,
  isWaterAt,
  latLngToWorld,
  probeShorelineEdge,
  pushOutOfWater,
  sampleLocalShorelinePoints,
  sampleTerrainNormalAt,
  sampleWaterCurrentAt,
  signedShoreDistanceAt,
  surfaceKindAt,
  worldToLatLng,
};
export type { ObstacleCollider };

export interface RoadSegment {
  id: string;
  name: string;
  points: WorldPoint[];
  width: number;
  kind: 'avenue' | 'cobble' | 'promenade' | 'tram';
}

export interface BuildingFootprint {
  id: string;
  name?: string;
  polygon: WorldPoint[];
  height: number;
  style: 'limestone' | 'terracotta' | 'ochre' | 'ottoman' | 'brick' | 'modern';
  kind?: 'building' | 'mosque' | 'tower';
  customColor?: string;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface IstanbulMapData {
  source: 'curated-geojson' | 'osm-overpass';
  center: GpsCoordinate;
  roads: RoadSegment[];
  buildings: BuildingFootprint[];
  colliders: BuildingCollider[];
  parks: WorldPoint[][];
  piers: WorldPoint[][];
  waterPolygons: WorldPoint[][];
  osmTreeCoords: WorldPoint[];
  cafeCoords: WorldPoint[];
  taxiWaypoints: WorldPoint[];
  tramPath: WorldPoint[];
  simitCartCoords: Array<{ x: number; z: number; yaw: number }>;
  bridges: BridgeZone[];
  is3mfWorld?: boolean;
  terraManifest?: Terra3mfManifest;
}

const CURATED_GEO_ROADS: Array<{
  id: string;
  name: string;
  width: number;
  kind: 'avenue' | 'cobble' | 'promenade' | 'tram';
  coords: Array<[number, number]>;
}> = [
  {
    id: 'kemankes-cad',
    name: 'Kemankeş Karamustafa Paşa Cd.',
    width: 11.5,
    kind: 'avenue',
    coords: [
      [41.0226, 28.9736],
      [41.0231, 28.9752],
      [41.0238, 28.9772],
      [41.0249, 28.9794],
    ],
  },
  {
    id: 'rihtim-promenade',
    name: 'Karaköy Rıhtım Promenade',
    width: 11.0,
    kind: 'promenade',
    coords: [
      [41.0220, 28.9738],
      [41.0226, 28.9756],
      [41.0234, 28.9776],
      [41.0245, 28.9792],
    ],
  },
  {
    id: 'yuksek-kaldirim',
    name: 'Yüksek Kaldırım Cd.',
    width: 8.8,
    kind: 'cobble',
    coords: [
      [41.0231, 28.9746],
      [41.0242, 28.9743],
      [41.0252, 28.9740],
      [41.0260, 28.9744],
    ],
  },
  {
    id: 'bankalar-cad',
    name: 'Voyvoda (Bankalar) Cd.',
    width: 11.0,
    kind: 'tram',
    coords: [
      [41.0232, 28.9718],
      [41.0238, 28.9738],
      [41.0244, 28.9760],
      [41.0252, 28.9784],
    ],
  },
  {
    id: 'galata-kulesi-sok',
    name: 'Galata Kulesi Sk.',
    width: 8.0,
    kind: 'cobble',
    coords: [
      [41.0252, 28.9726],
      [41.0254, 28.9741],
      [41.0258, 28.9759],
      [41.0250, 28.9772],
    ],
  },
  {
    id: 'necati-bey',
    name: 'Necatibey Cd.',
    width: 10.5,
    kind: 'avenue',
    coords: [
      [41.0240, 28.9762],
      [41.0248, 28.9785],
      [41.0256, 28.9804],
    ],
  },
];

function createRectPolygon(
  cx: number,
  cz: number,
  w: number,
  d: number,
  angleRad = 0,
): WorldPoint[] {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, lz]) => ({
    x: cx + lx * cos - lz * sin,
    z: cz + lx * sin + lz * cos,
  }));
}

function computePolygonCollider(b: BuildingFootprint): BuildingCollider {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of b.polygon) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX, maxX, minZ, maxZ, maxY: b.height };
}

function computeDistrictBridges(center: GpsCoordinate): BridgeZone[] {
  const bridges: BridgeZone[] = [];
  // Real Galata Bridge across the Golden Horn
  const gbDist = Math.hypot(center.lat - 41.020, center.lng - 28.973);
  if (gbDist < 0.015) {
    const start = latLngToWorld({ lat: 41.0215, lng: 28.9736 }, center);
    const end = latLngToWorld({ lat: 41.0185, lng: 28.9726 }, center);
    bridges.push({
      id: 'galata-bridge',
      start,
      end,
      halfWidth: 12,
      deckY: 4.9,
    });
  }
  return bridges;
}

function generateCuratedIstanbulBlocks(center: GpsCoordinate): IstanbulMapData {
  const bridges = computeDistrictBridges(center);
  const waterPolygons = [ISTANBUL_WATER_WGS84.map((c) => latLngToWorld(c, center))];
  setActiveGeoContext(center, [], [], bridges);

  const roads: RoadSegment[] = CURATED_GEO_ROADS.map((r) => ({
    id: r.id,
    name: r.name,
    width: r.width,
    kind: r.kind,
    points: r.coords.map(([lat, lng]) => latLngToWorld({ lat, lng }, center)),
  }));

  const buildings: BuildingFootprint[] = [];
  const styles: BuildingFootprint['style'][] = [
    'limestone',
    'terracotta',
    'ochre',
    'ottoman',
    'brick',
    'modern',
  ];

  // City blocks placed along real Karaköy & Galata dry-land coordinates
  const blockAnchorsLatLng: Array<[number, number, number, number, number, number]> = [
    [41.0235, 28.9728, 24, 18, 16, -8],
    [41.0238, 28.9742, 24, 18, 17, -8],
    [41.0241, 28.9756, 25, 19, 18, -8],
    [41.0245, 28.9772, 24, 18, 16, -10],
    [41.0252, 28.9788, 26, 20, 17, -12],
    [41.0246, 28.9724, 28, 22, 20, -6],
    [41.0249, 28.9738, 24, 20, 19, -5],
    [41.0252, 28.9754, 26, 22, 21, -6],
    [41.0256, 28.9772, 28, 22, 18, -7],
    [41.0260, 28.9725, 26, 22, 20, 4],
    [41.0264, 28.9742, 26, 22, 19, -4],
    [41.0265, 28.9762, 26, 22, 21, -5],
    [41.0272, 28.9735, 28, 22, 22, 2],
    [41.0274, 28.9754, 28, 22, 20, -2],
  ];

  blockAnchorsLatLng.forEach(([lat, lng, w, d, h, deg], idx) => {
    const pt = latLngToWorld({ lat, lng }, center);
    if (isWaterAt(pt.x, pt.z)) return;
    buildings.push({
      id: `curated-bldg-${idx}`,
      polygon: createRectPolygon(pt.x, pt.z, w, d, THREE.MathUtils.degToRad(deg)),
      height: h,
      style: styles[idx % styles.length],
    });
  });

  const colliders = buildings.map(computePolygonCollider);
  const towerWorld = latLngToWorld({ lat: 41.0256, lng: 28.9741 }, center);
  if (Math.hypot(towerWorld.x, towerWorld.z) < 420) {
    colliders.push({
      minX: towerWorld.x - 10,
      maxX: towerWorld.x + 10,
      minZ: towerWorld.z - 10,
      maxZ: towerWorld.z + 10,
      maxY: 65,
    });
  }

  const taxiWaypoints = roads[0].points.concat([...roads[3].points].reverse());
  const tramPath = roads.find((r) => r.kind === 'tram')?.points ?? [];
  const simitPoint = latLngToWorld({ lat: 41.0229, lng: 28.9754 }, center);

  return {
    source: 'curated-geojson',
    center,
    roads,
    buildings,
    colliders,
    parks: [],
    piers: [],
    waterPolygons,
    osmTreeCoords: [],
    cafeCoords: [
      latLngToWorld({ lat: 41.0234, lng: 28.9751 }, center),
      latLngToWorld({ lat: 41.0252, lng: 28.9745 }, center),
    ],
    taxiWaypoints,
    tramPath,
    simitCartCoords: [
      { x: simitPoint.x - 4, z: simitPoint.z - 2, yaw: -0.5 },
      { x: simitPoint.x - 28, z: simitPoint.z + 6, yaw: 0.4 },
    ],
    bridges,
  };
}

interface OverpassJson {
  elements?: Array<{
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    nodes?: number[];
    tags?: Record<string, string>;
  }>;
}

async function fetchOverpassWithMirrors(query: string): Promise<OverpassJson | null> {
  for (const endpoint of MAP_CONFIG.overpassEndpoints) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (res.ok) {
        return (await res.json()) as OverpassJson;
      }
    } catch {
      window.clearTimeout(timeout);
    }
  }
  return null;
}

/**
 * Fetches real live Istanbul map layers from OpenStreetMap Overpass API:
 * buildings, streets, tramways, ferry piers, parks, trees, cafes & water polygons.
 */
export async function loadIstanbulMapData(
  center: GpsCoordinate = MAP_CONFIG.center,
  forceRefresh = false,
): Promise<IstanbulMapData> {
  const [, terraManifest, terraColliderData] = await Promise.all([
    loadTerraPrinterDem(),
    loadTerra3mfManifest(),
    loadTerra3mfColliders(),
  ]);

  // Keep world frame pinned to 3MF origin (41.0256, 28.9744) whenever TerraPrinter 3MF map is active
  const mapOrigin = terraManifest ? MAP_CONFIG.center : center;
  const baseData = generateCuratedIstanbulBlocks(mapOrigin);

  const attach3mfMetadata = (data: IstanbulMapData): IstanbulMapData => {
    if (!terraManifest) return data;
    const gt = terraManifest.galataTower;
    const copperSpot = HERO_LANDMARK_SPOTS.copperShop;
    const endemSpot = HERO_LANDMARK_SPOTS.endemTvTower;
    const mergedColliders = terraColliderData
      ? [
          ...terraColliderData.colliders.filter((c) => {
            const cx = (c.minX + c.maxX) * 0.5;
            const cz = (c.minZ + c.maxZ) * 0.5;
            if (Math.hypot(cx - gt.x, cz - gt.z) < Math.max(17, gt.radiusM + 8)) return false;
            if (Math.hypot(cx - copperSpot.x, cz - copperSpot.z) < copperSpot.clearRadiusM) return false;
            if (Math.hypot(cx - endemSpot.x, cz - endemSpot.z) < endemSpot.clearRadiusM) return false;
            // Keep Karaköy street spawn (+42, +277.8) clear of minor grid edge boxes
            if (42 > c.minX - 4.5 && 42 < c.maxX + 4.5 && 277.8 > c.minZ - 4.5 && 277.8 < c.maxZ + 4.5) {
              return false;
            }
            return true;
          }),
          {
            minX: gt.x - gt.radiusM,
            maxX: gt.x + gt.radiusM,
            minZ: gt.z - gt.radiusM,
            maxZ: gt.z + gt.radiusM,
            maxY: gt.y + gt.heightM,
          },
        ]
      : data.colliders;

    return {
      ...data,
      colliders: mergedColliders,
      is3mfWorld: true,
      terraManifest,
    };
  };

  if (!MAP_CONFIG.useLiveOverpassApi) {
    return attach3mfMetadata(baseData);
  }

  const cacheKey = `istanbul_osm_v3_${center.lat.toFixed(4)}_${center.lng.toFixed(4)}`;
  let json: OverpassJson | null = null;

  if (!forceRefresh) {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) json = JSON.parse(cached) as OverpassJson;
    } catch {
      // ignore storage errors
    }
  }

  if (!json) {
    const r = Math.min(440, MAP_CONFIG.radiusMeters);
    const query = `[out:json][timeout:9];(way["building"](around:${r},${center.lat},${center.lng});way["highway"~"primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|footway|steps"](around:${r},${center.lat},${center.lng});way["railway"~"tram|light_rail"](around:${r},${center.lat},${center.lng});way["man_made"="pier"](around:${r},${center.lat},${center.lng});way["leisure"~"park|garden"](around:${r},${center.lat},${center.lng});way["natural"="water"](around:${r},${center.lat},${center.lng});node["natural"="tree"](around:${r},${center.lat},${center.lng});node["amenity"~"cafe|restaurant"](around:${r},${center.lat},${center.lng}););out body;>;out skel qt;`;
    json = await fetchOverpassWithMirrors(query);
    if (json?.elements && json.elements.length > 0) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(json));
      } catch {
        // ignore quota errors
      }
    }
  }

  if (!json?.elements || json.elements.length === 0) {
    return attach3mfMetadata(baseData);
  }

  const nodeMap = new Map<number, { lat: number; lng: number }>();
  const osmTreeCoords: WorldPoint[] = [];
  const cafeCoords: WorldPoint[] = [];

  for (const el of json.elements) {
    if (el.type === 'node' && el.lat !== undefined && el.lon !== undefined) {
      nodeMap.set(el.id, { lat: el.lat, lng: el.lon });
      if (el.tags?.natural === 'tree') {
        osmTreeCoords.push(latLngToWorld({ lat: el.lat, lng: el.lon }, center));
      } else if (el.tags?.amenity === 'cafe' || el.tags?.amenity === 'restaurant') {
        cafeCoords.push(latLngToWorld({ lat: el.lat, lng: el.lon }, center));
      }
    }
  }

  const osmBuildings: BuildingFootprint[] = [];
  const osmRoads: RoadSegment[] = [];
  const tramPolylines: WorldPoint[][] = [];
  const parks: WorldPoint[][] = [];
  const piers: WorldPoint[][] = [];
  const extraWater: WorldPoint[][] = [];
  const styles: BuildingFootprint['style'][] = [
    'limestone',
    'terracotta',
    'ochre',
    'ottoman',
    'brick',
    'modern',
  ];

  const galataWorld = latLngToWorld({ lat: 41.0256, lng: 28.9741 }, center);
  const isNearKarakoy = Math.hypot(center.lat - 41.0256, center.lng - 28.9744) < 0.012;

  for (const el of json.elements) {
    if (el.type !== 'way' || !el.nodes || !el.tags) continue;
    const pts: WorldPoint[] = [];
    for (const nid of el.nodes) {
      const nd = nodeMap.get(nid);
      if (nd) pts.push(latLngToWorld(nd, center));
    }
    if (pts.length < 2) continue;

    if (el.tags.building && pts.length >= 3) {
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;

      // Keep Galata Tower hero footprint reserved when near Karaköy
      if (isNearKarakoy && Math.hypot(cx - galataWorld.x, cz - galataWorld.z) < 16) continue;

      const rawHeight = parseFloat(el.tags.height || '0');
      const levels = Number(el.tags['building:levels'] || 0);
      const height =
        rawHeight > 0
          ? Math.min(54, rawHeight)
          : levels > 0
            ? Math.min(36, levels * 3.5)
            : 12 + (el.id % 11);

      const isMosque =
        el.tags.building === 'mosque' ||
        el.tags.amenity === 'place_of_worship' ||
        /camii|mosque|ayasofya|hagia/i.test(el.tags.name || '');

      osmBuildings.push({
        id: `osm-b-${el.id}`,
        name: el.tags.name,
        polygon: pts.slice(0, -1),
        height,
        style: el.tags.building === 'commercial' ? 'modern' : styles[el.id % styles.length],
        kind: isMosque ? 'mosque' : 'building',
        customColor: el.tags['building:colour'],
      });
    } else if (el.tags.railway === 'tram' || el.tags.railway === 'light_rail') {
      tramPolylines.push(pts);
      osmRoads.push({
        id: `osm-tram-${el.id}`,
        name: el.tags.name || 'Istanbul Tramway',
        width: 5.5,
        kind: 'tram',
        points: pts,
      });
    } else if (el.tags.man_made === 'pier' && pts.length >= 3) {
      piers.push(pts.slice(0, -1));
    } else if (el.tags.natural === 'water' && pts.length >= 3) {
      extraWater.push(pts.slice(0, -1));
    } else if ((el.tags.leisure === 'park' || el.tags.leisure === 'garden') && pts.length >= 3) {
      parks.push(pts.slice(0, -1));
    } else if (el.tags.highway) {
      const hw = el.tags.highway;
      const surface = el.tags.surface || '';
      const isCobble =
        surface === 'cobblestone' ||
        surface === 'sett' ||
        surface === 'paving_stones' ||
        hw === 'pedestrian' ||
        hw === 'steps';
      osmRoads.push({
        id: `osm-r-${el.id}`,
        name: el.tags.name || 'Istanbul Street',
        width:
          hw === 'primary' || hw === 'secondary'
            ? 11.0
            : hw === 'footway' || hw === 'steps'
              ? 4.8
              : hw === 'pedestrian'
                ? 7.8
                : 8.6,
        kind: isCobble ? 'cobble' : 'avenue',
        points: pts,
      });
    }
  }

  if (osmBuildings.length >= 8) {
    const bridges = computeDistrictBridges(center);
    setActiveGeoContext(center, extraWater, piers, bridges);

    const colliders = osmBuildings.map(computePolygonCollider);
    if (isNearKarakoy) {
      colliders.push({
        minX: galataWorld.x - 10,
        maxX: galataWorld.x + 10,
        minZ: galataWorld.z - 10,
        maxZ: galataWorld.z + 10,
        maxY: 65,
      });
    }

    const taxiWaypoints = isNearKarakoy
      ? baseData.taxiWaypoints
      : osmRoads
          .filter((r) => r.kind === 'avenue' && r.points.length >= 2)
          .slice(0, 5)
          .flatMap((r) => [r.points[0], r.points[r.points.length - 1]])
          .filter((p) => !isWaterAt(p.x, p.z));

    const tramPath =
      tramPolylines[0] ??
      (isNearKarakoy ? baseData.tramPath : osmRoads.find((r) => r.kind === 'avenue')?.points ?? []);

    const simitAnchor = isNearKarakoy
      ? latLngToWorld({ lat: 41.0230, lng: 28.9754 }, center)
      : pushOutOfWater(8, 10);

    return attach3mfMetadata({
      source: 'osm-overpass',
      center: mapOrigin,
      roads: osmRoads.length > 3 ? osmRoads : baseData.roads,
      buildings: osmBuildings,
      colliders,
      parks,
      piers,
      waterPolygons: getActiveWaterPolygons(),
      osmTreeCoords,
      cafeCoords: cafeCoords.slice(0, 18),
      taxiWaypoints: taxiWaypoints.length >= 3 ? taxiWaypoints : baseData.taxiWaypoints,
      tramPath,
      simitCartCoords: [
        { x: simitAnchor.x - 4, z: simitAnchor.z - 2, yaw: -0.45 },
        { x: simitAnchor.x + 26, z: simitAnchor.z - 14, yaw: 0.6 },
      ],
      bridges,
    });
  }

  return attach3mfMetadata(baseData);
}

// ----------------------------------------------------------------------------
// BUILD 3D REAL-MAP ISTANBUL ENVIRONMENT FROM ISTANBUL ASSET PACK OR 3MF TILES
// ----------------------------------------------------------------------------
export function buildIstanbulWorldMesh(
  mapData: IstanbulMapData,
  renderer: THREE.WebGLRenderer,
  assetOptions: AssetPackOptions = DEFAULT_ASSET_PACK_OPTIONS,
): THREE.Group {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'IstanbulWorld';
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const mats = createIstanbulMaterialLibrary(maxAniso, assetOptions.wetnessIntensity);

  // Store material disposer & coastal SDF map so GameEngine can update water waves across the map
  const sdfExtent = mapData.is3mfWorld ? 3400 : 950;
  const shoreSdfTex = createShorelineSdfTexture(sdfExtent);
  worldGroup.userData.shoreSdfTexture = shoreSdfTex;
  worldGroup.userData.shoreHalfExtent = sdfExtent;

  const propColliders: ObstacleCollider[] = [];
  worldGroup.userData.propColliders = propColliders;

  let tileStreamer: Map3mfTileStreamer | null = null;
  if (mapData.is3mfWorld && mapData.terraManifest) {
    tileStreamer = new Map3mfTileStreamer(mapData.terraManifest, mats, maxAniso);
    worldGroup.userData.tileStreamer = tileStreamer;
    set3mfGroundRaycaster((x, z, hintY) => tileStreamer!.sampleExactSurfaceY(x, z, hintY));
    worldGroup.add(tileStreamer.root);

    // Rebuild Galata Tower right on its exact excised 3MF footprint & hill elevation
    const gt = mapData.terraManifest.galataTower;
    const hillPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(8.9, 10.6, 10.5, 24),
      mats.galataMasonry,
    );
    hillPlinth.position.set(gt.x, gt.y - 4.6, gt.z);
    hillPlinth.castShadow = true;
    hillPlinth.receiveShadow = true;
    worldGroup.add(hillPlinth);

    const rebuiltTower = createGalataTowerAsset(mats);
    rebuiltTower.position.set(gt.x, gt.y - 0.85, gt.z);
    worldGroup.add(rebuiltTower);

    tileStreamer.registerExternalSolidObject(hillPlinth);
    tileStreamer.registerExternalSolidObject(rebuiltTower);
    propColliders.push({
      x: gt.x,
      z: gt.z,
      radius: Math.max(10.6, gt.radiusM + 1.2),
      maxY: gt.y + gt.heightM,
    });
  } else {
    set3mfGroundRaycaster(null);
  }

  const externalDisposers: Array<() => void> = [];
  let worldDisposed = false;

  worldGroup.userData.disposeAssetPack = () => {
    worldDisposed = true;
    for (const d of externalDisposers) d();
    set3mfGroundRaycaster(null);
    tileStreamer?.dispose();
    mats.dispose();
    shoreSdfTex.dispose();
  };

  if (mapData.is3mfWorld) {
    // Keep bollards, benches & cafe tables strictly on road-free, flat 3MF quays & register colliders
    const shorePoints = sampleLocalShorelinePoints(mapData.center, 580);
    const bollardGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.92, 10);
    shorePoints.forEach((sp, idx) => {
      if (
        !isNearRoadMaskAt(sp.x, sp.z, 2.6) &&
        !isInsideBoxCollider(sp.x, sp.z, mapData.colliders, 1.4) &&
        groundSlopeAt(sp.x, sp.z) < 0.45
      ) {
        const sy = groundHeightAt(sp.x, sp.z);
        const bollard = new THREE.Mesh(bollardGeo, mats.wroughtIron);
        bollard.position.set(sp.x, sy + 0.45, sp.z);
        bollard.castShadow = true;
        worldGroup.add(bollard);
        propColliders.push({ x: sp.x, z: sp.z, radius: 0.58, maxY: sy + 1.4 });
      }

      if (assetOptions.enableSidewalkProps && idx % 2 === 0) {
        const bench = createParkBenchAsset(mats);
        const bx = sp.x - Math.sin(sp.yawTowardWater) * 3.1;
        const bz = sp.z - Math.cos(sp.yawTowardWater) * 3.1;
        const cosY = Math.cos(sp.yawTowardWater);
        const sinY = Math.sin(sp.yawTowardWater);
        const endAx = bx + cosY * 1.2;
        const endAz = bz - sinY * 1.2;
        const endBx = bx - cosY * 1.2;
        const endBz = bz + sinY * 1.2;
        if (
          !isWaterAt(bx, bz) &&
          !isWaterAt(endAx, endAz) &&
          !isWaterAt(endBx, endBz) &&
          !isNearRoadMaskAt(bx, bz, 3.1) &&
          !isRoadMaskAt(endAx, endAz) &&
          !isRoadMaskAt(endBx, endBz) &&
          !isInsideBoxCollider(bx, bz, mapData.colliders, 1.8) &&
          groundSlopeAt(bx, bz) < 0.34
        ) {
          const by = groundHeightAt(bx, bz);
          bench.position.set(bx, by, bz);
          bench.rotation.y = sp.yawTowardWater;
          worldGroup.add(bench);
          propColliders.push({ x: bx, z: bz, radius: 1.48, maxY: by + 1.4 });
        }
      }
    });

    if (assetOptions.enableTeaCafes) {
      mapData.cafeCoords.forEach((cc, idx) => {
        if (
          isWaterAt(cc.x, cc.z) ||
          isNearRoadMaskAt(cc.x, cc.z, 3.2) ||
          isInsideBoxCollider(cc.x, cc.z, mapData.colliders, 2.0) ||
          groundSlopeAt(cc.x, cc.z) > 0.38
        ) {
          return;
        }
        const cafeGroup = createBosphorusTeaTableAsset(mats);
        const cy = groundHeightAt(cc.x, cc.z);
        cafeGroup.position.set(cc.x, cy, cc.z);
        cafeGroup.rotation.y = idx * 0.8;
        worldGroup.add(cafeGroup);
        propColliders.push({ x: cc.x, z: cc.z, radius: 1.42, maxY: cy + 1.4 });
      });
    }

    // Place Karakoy Ferry Terminal right on the actual 3MF shoreline edge seated cleanly at ground elevation
    const pierShore = probeShorelineEdge(78, 350, 0, 1, 220);
    const pierPos3mf = pierShore
      ? { x: pierShore.landX, z: pierShore.landZ }
      : pushOutOfWater(78, 438);
    const pierY = Math.max(0.2, groundHeightAt(pierPos3mf.x, pierPos3mf.z) - 0.8);
    const pier = createFerryTerminalAsset(mats);
    pier.position.set(pierPos3mf.x, pierY, pierPos3mf.z);
    pier.rotation.y = pierShore ? pierShore.yawTowardWater + Math.PI * 0.5 : 0.25;
    worldGroup.add(pier);

    for (const br of mapData.bridges) {
      if (br.id === 'galata-bridge') {
        const mx = (br.start.x + br.end.x) * 0.5;
        const mz = (br.start.z + br.end.z) * 0.5;
        const len = Math.hypot(br.end.x - br.start.x, br.end.z - br.start.z);
        const gb = createGalataBridgeAsset(len, mats);
        gb.position.set(mx, 0, mz);
        gb.rotation.y = Math.atan2(br.end.x - br.start.x, br.end.z - br.start.z);
        worldGroup.add(gb);
      }
    }

    const bospBridgePos3mf = latLngToWorld({ lat: 41.0454, lng: 29.0338 }, mapData.center);
    const bridge3mf = createBosphorusSuspensionBridgeAsset();
    bridge3mf.position.set(
      THREE.MathUtils.clamp(bospBridgePos3mf.x, -1800, 1800),
      0,
      THREE.MathUtils.clamp(bospBridgePos3mf.z, -1800, 1800),
    );
    bridge3mf.rotation.y = -0.58;
    worldGroup.add(bridge3mf);

    for (const lm of getTerraPrinterLandmarks()) {
      if (lm.kind !== 'lighthouse') continue;
      const lp = latLngToWorld({ lat: lm.lat, lng: lm.lng }, mapData.center);
      if (Math.hypot(lp.x, lp.z) < 2200) {
        const tower = new THREE.Group();
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(4.2, 5.1, 3.2, 12),
          mats.promenadeStone,
        );
        base.position.y = 1.4;
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(1.3, 2.0, 14, 12),
          mats.facades.limestone,
        );
        shaft.position.y = 9.5;
        shaft.castShadow = true;
        const lantern = new THREE.Mesh(
          new THREE.CylinderGeometry(1.45, 1.45, 2.4, 10),
          mats.warmBulb,
        );
        lantern.position.y = 17.6;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 10), mats.leadDome);
        roof.position.y = 20.4;
        tower.add(base, shaft, lantern, roof);
        tower.position.set(lp.x, 0, lp.z);
        worldGroup.add(tower);
      }
    }

    // Place Antique Copper Shop GLB right near Karakoy spawn plaza on dedicated cleared lot (24m SW of spawn)
    const copperPos = HERO_LANDMARK_SPOTS.copperShop;
    void loadNormalizedLandmarkGlb('/assets/landmarks/copper_shop.glb', 8.8, 0.35)
      .then((loaded) => {
        if (worldDisposed) {
          loaded.dispose();
          return;
        }
        const cy = groundHeightAt(copperPos.x, copperPos.z);
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(13.5, 4.2, 12.5),
          mats.promenadeStone,
        );
        plinth.position.set(copperPos.x, cy - 2.05, copperPos.z);
        plinth.rotation.y = 0.68;
        plinth.receiveShadow = true;
        worldGroup.add(plinth);

        loaded.group.position.set(copperPos.x, cy, copperPos.z);
        loaded.group.rotation.y = 0.68;
        worldGroup.add(loaded.group);
        tileStreamer?.registerExternalSolidObject(loaded.group);
        propColliders.push({ x: copperPos.x, z: copperPos.z, radius: 5.2, maxY: cy + 10 });
        externalDisposers.push(loaded.dispose);
      })
      .catch((err) => {
        console.warn('Failed to load copper_shop.glb:', err);
      });

    // Place Endem TV Tower GLB on visible Beyoğlu / Cihangir hillside ridge overlooking Karaköy & Galata
    const endemPos = HERO_LANDMARK_SPOTS.endemTvTower;
    void loadNormalizedLandmarkGlb('/assets/landmarks/endem_tv_tower.glb', 168, 2.0)
      .then((loaded) => {
        if (worldDisposed) {
          loaded.dispose();
          return;
        }
        const ey = groundHeightAt(endemPos.x, endemPos.z);
        const basePad = new THREE.Mesh(
          new THREE.CylinderGeometry(14, 17, 10, 18),
          mats.promenadeStone,
        );
        basePad.position.set(endemPos.x, ey - 4.2, endemPos.z);
        basePad.receiveShadow = true;
        worldGroup.add(basePad);

        loaded.group.position.set(endemPos.x, ey, endemPos.z);
        worldGroup.add(loaded.group);
        tileStreamer?.registerExternalSolidObject(loaded.group);
        propColliders.push({ x: endemPos.x, z: endemPos.z, radius: 11.5, maxY: ey + 170 });
        externalDisposers.push(loaded.dispose);
      })
      .catch((err) => {
        console.warn('Failed to load endem_tv_tower.glb:', err);
      });

    // Place iconic Istanbul mosques at verified waterfront / peninsula sites for skyline depth
    for (const [mx, mz, yaw, scale] of [
      [-125, 745, 0.15, 0.92], // Eminönü Yeni Camii across Galata Bridge
      [255, 195, -0.45, 0.78], // Nusretiye / Tophane Mosque
    ] as Array<[number, number, number, number]>) {
      if (!isWaterAt(mx, mz)) {
        const mq = createOttomanMosqueAsset(mats, scale);
        mq.position.set(mx, Math.max(1.2, groundHeightAt(mx, mz) - 0.6), mz);
        mq.rotation.y = yaw;
        worldGroup.add(mq);
      }
    }

    return worldGroup;
  }

  // 1. High-Density Real-Elevation Terrain Mesh (1150m x 1150m, 270x270 quads) with 4K-Grade Sand & Earth Normal Maps
  const terrainSize = 1150;
  const terrainSegs = 270;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSeabed = new THREE.Color('#2c434d');
  const cShallowSand = new THREE.Color('#c7b189');
  const cDrySand = new THREE.Color('#d8c49e');
  const cQuayEarth = new THREE.Color('#8c8277');
  const cHill = new THREE.Color('#6b7060');

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    let vy = groundHeightAt(vx, vz);
    const sd = signedShoreDistanceAt(vx, vz);

    // Subtle organic coastline micro-berm variation along exposed sandbars (without disturbing roads)
    if (sd > -2.5 && sd < 6.0 && vy < 1.9) {
      const microBerm =
        Math.sin(vx * 0.19 + Math.cos(vz * 0.14) * 1.4) * 0.11 +
        Math.cos(vz * 0.27 - vx * 0.11) * 0.07;
      vy += microBerm * (1 - THREE.MathUtils.clamp(vy / 2.2, 0, 1));
    }
    pos.setY(i, vy);

    if (sd < -2.2) {
      const depthT = THREE.MathUtils.clamp((-sd - 2.2) / 14, 0, 1);
      const col = cShallowSand.clone().lerp(cSeabed, depthT);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    } else if (sd < 5.5) {
      const shoreT = THREE.MathUtils.clamp((sd + 2.2) / 7.7, 0, 1);
      const col = cDrySand.clone().lerp(cQuayEarth, THREE.MathUtils.smoothstep(shoreT, 0.45, 1));
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    } else {
      const hillT = THREE.MathUtils.clamp((vy - 2.0) / 34, 0, 1);
      const col = cQuayEarth.clone().lerp(cHill, hillT);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrainEarthSand);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // 2. Real OpenStreetMap Parks & Green Gardens
  for (const parkPoly of mapData.parks) {
    if (parkPoly.length < 3) continue;
    const cx = parkPoly.reduce((s, p) => s + p.x, 0) / parkPoly.length;
    const cz = parkPoly.reduce((s, p) => s + p.z, 0) / parkPoly.length;
    const shape = new THREE.Shape();
    parkPoly.forEach((p, idx) => {
      const lx = p.x - cx;
      const ly = -(p.z - cz);
      if (idx === 0) shape.moveTo(lx, ly);
      else shape.lineTo(lx, ly);
    });
    shape.closePath();
    const parkGeo = new THREE.ShapeGeometry(shape);
    parkGeo.rotateX(-Math.PI / 2);
    const parkMesh = new THREE.Mesh(parkGeo, mats.parkGrass);
    parkMesh.position.set(cx, groundHeightAt(cx, cz) + 0.04, cz);
    parkMesh.receiveShadow = true;
    worldGroup.add(parkMesh);
  }

  // 3. Real OpenStreetMap Ferry Piers over Water
  for (const pierPoly of mapData.piers) {
    if (pierPoly.length < 3) continue;
    const cx = pierPoly.reduce((s, p) => s + p.x, 0) / pierPoly.length;
    const cz = pierPoly.reduce((s, p) => s + p.z, 0) / pierPoly.length;
    const shape = new THREE.Shape();
    pierPoly.forEach((p, idx) => {
      const lx = p.x - cx;
      const ly = -(p.z - cz);
      if (idx === 0) shape.moveTo(lx, ly);
      else shape.lineTo(lx, ly);
    });
    shape.closePath();
    const pierGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false });
    pierGeo.rotateX(-Math.PI / 2);
    const pierMesh = new THREE.Mesh(pierGeo, mats.promenadeStone);
    pierMesh.position.set(cx, 0.85, cz);
    pierMesh.receiveShadow = true;
    pierMesh.castShadow = true;
    worldGroup.add(pierMesh);
  }

  // 4. Real-Coastline Seawall Mooring Bollards, Promenade Benches & Coastal Sand Mounds
  const shorePoints = sampleLocalShorelinePoints(mapData.center, 290);
  const bollardGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.92, 10);
  shorePoints.forEach((sp, idx) => {
    const sy = groundHeightAt(sp.x, sp.z);
    const bollard = new THREE.Mesh(bollardGeo, mats.wroughtIron);
    bollard.position.set(sp.x, sy + 0.45, sp.z);
    bollard.castShadow = true;
    worldGroup.add(bollard);
    propColliders.push({ x: sp.x, z: sp.z, radius: 0.58, maxY: sy + 1.4 });

    // Scatter uniquely randomized coastal sand dunes where shoreline meets waves
    if (idx % 2 === 1) {
      const seed = idx * 137 + 19;
      const jx = Math.sin(seed * 0.7) * 0.85;
      const jz = Math.cos(seed * 1.1) * 0.85;
      const mx = sp.x + Math.sin(sp.yawTowardWater) * 1.05 + jx;
      const mz = sp.z + Math.cos(sp.yawTowardWater) * 1.05 + jz;
      const mound = createSandyShoreMoundAsset(mats, seed);
      mound.position.set(mx, Math.max(0.02, groundHeightAt(mx, mz) - 0.16), mz);
      mound.rotation.y = sp.yawTowardWater + ((seed % 628) / 100);
      mound.scale.set(
        1.05 + ((seed % 7) * 0.08),
        0.65 + ((seed % 5) * 0.11),
        0.92 + ((seed % 6) * 0.07),
      );
      worldGroup.add(mound);
    }

    if (assetOptions.enableSidewalkProps && idx % 2 === 0) {
      const bench = createParkBenchAsset(mats);
      const bx = sp.x - Math.sin(sp.yawTowardWater) * 2.8;
      const bz = sp.z - Math.cos(sp.yawTowardWater) * 2.8;
      if (!isWaterAt(bx, bz) && !isInsideBoxCollider(bx, bz, mapData.colliders, 1.5)) {
        const by = groundHeightAt(bx, bz);
        bench.position.set(bx, by, bz);
        bench.rotation.y = sp.yawTowardWater;
        worldGroup.add(bench);
        propColliders.push({ x: bx, z: bz, radius: 1.48, maxY: by + 1.4 });
      }
    }
  });

  // 5. Civil-Engineered Street Network (Deduplicated Corridors, Unmarked Plazas & Clipped Sidewalks/Crosswalks)
  buildCivilEngineeredStreetNetwork(worldGroup, mapData.roads, mats, assetOptions);

  // 6. Steel Tram Rails & Overhead Globe Light Garlands on Real Tram Route
  buildTramTrackAndGarlands(worldGroup, mapData.tramPath, mats);

  // 7. Sidewalk Çay Café Tables at Real OSM `amenity=cafe` Locations
  if (assetOptions.enableTeaCafes) {
    mapData.cafeCoords.forEach((cc, idx) => {
      if (isWaterAt(cc.x, cc.z) || isInsideBoxCollider(cc.x, cc.z, mapData.colliders, 1.6)) return;
      const cafeGroup = createBosphorusTeaTableAsset(mats);
      const cy = groundHeightAt(cc.x, cc.z);
      cafeGroup.position.set(cc.x, cy, cc.z);
      cafeGroup.rotation.y = idx * 0.8;
      worldGroup.add(cafeGroup);
      propColliders.push({ x: cc.x, z: cc.z, radius: 1.42, maxY: cy + 1.4 });
    });
  }

  // 8. Real Live OSM Buildings (Automatic Mosque Dome & Minaret Assemblies + Authentic Facades)
  mapData.buildings.forEach((b, bIdx) => {
    if (b.polygon.length < 3) return;
    const cx = b.polygon.reduce((s, p) => s + p.x, 0) / b.polygon.length;
    const cz = b.polygon.reduce((s, p) => s + p.z, 0) / b.polygon.length;
    if (isWaterAt(cx, cz) && b.kind !== 'mosque') return;

    const baseY = Math.max(0.5, groundHeightAt(cx, cz)) - 0.8;

    const shape = new THREE.Shape();
    b.polygon.forEach((p, idx) => {
      const lx = p.x - cx;
      const ly = -(p.z - cz);
      if (idx === 0) shape.moveTo(lx, ly);
      else shape.lineTo(lx, ly);
    });
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: b.height,
      bevelEnabled: true,
      bevelThickness: 0.25,
      bevelSize: 0.18,
      bevelSegments: 1,
    });
    extrudeGeo.rotateX(-Math.PI / 2);

    const mesh = new THREE.Mesh(extrudeGeo, mats.facades[b.style]);
    mesh.position.set(cx, baseY, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);

    if (b.kind === 'mosque') {
      // Estimate real footprint span so Hagia Sophia / Blue Mosque / Ortaköy Camii dome scales to real footprint!
      let maxR = 8;
      for (const p of b.polygon) {
        maxR = Math.max(maxR, Math.hypot(p.x - cx, p.z - cz));
      }
      const domeR = THREE.MathUtils.clamp(maxR * 0.48, 6.5, 19);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(domeR, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
        mats.leadDome,
      );
      dome.position.set(cx, baseY + b.height, cz);
      dome.castShadow = true;
      worldGroup.add(dome);

      for (const [mx, mz] of [
        [domeR * 1.15, -domeR * 0.75],
        [-domeR * 1.15, -domeR * 0.75],
      ]) {
        const minaretH = b.height + 16 + domeR * 0.5;
        const minaret = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.3, minaretH, 12),
          mats.facades.limestone,
        );
        minaret.position.set(cx + mx, baseY + minaretH * 0.5, cz + mz);
        minaret.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.5, 12), mats.leadDome);
        spire.position.set(cx + mx, baseY + minaretH + 3.1, cz + mz);
        worldGroup.add(minaret, spire);
      }
    } else {
      const capGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.65,
        bevelEnabled: true,
        bevelThickness: 0.25,
        bevelSize: 0.35,
        bevelSegments: 1,
      });
      capGeo.rotateX(-Math.PI / 2);
      const capMesh = new THREE.Mesh(capGeo, mats.terracottaRoof);
      capMesh.position.set(cx, baseY + b.height, cz);
      capMesh.castShadow = true;
      worldGroup.add(capMesh);
    }

    if (bIdx % 6 === 0) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.1), mats.turkishFlag);
      flag.position.set(cx, baseY + b.height * 0.62, cz + 9.5);
      flag.rotation.y = 0.25;
      worldGroup.add(flag);
    }
  });

  // 9. Real Istanbul Hero Landmarks at Exact GPS Coordinates
  const galataPos = latLngToWorld({ lat: 41.0256, lng: 28.9741 }, mapData.center);
  if (Math.hypot(galataPos.x, galataPos.z) < 650) {
    const tower = createGalataTowerAsset(mats);
    tower.position.set(galataPos.x, groundHeightAt(galataPos.x, galataPos.z) - 0.3, galataPos.z);
    worldGroup.add(tower);
  }

  const pierPos = latLngToWorld({ lat: 41.0226, lng: 28.9756 }, mapData.center);
  if (Math.hypot(pierPos.x, pierPos.z) < 520) {
    const pier = createFerryTerminalAsset(mats);
    pier.position.set(pierPos.x, 0, pierPos.z);
    pier.rotation.y = 0.32;
    worldGroup.add(pier);
  }

  // Real Ortaköy Mosque landmark if near Ortaköy coordinates (or when no OSM mosque matched)
  const ortakoyPos = latLngToWorld({ lat: 41.0472, lng: 29.0270 }, mapData.center);
  if (
    Math.hypot(ortakoyPos.x, ortakoyPos.z) < 520 &&
    !mapData.buildings.some((b) => b.kind === 'mosque')
  ) {
    const mosque = createOttomanMosqueAsset(mats, 0.88);
    mosque.position.set(ortakoyPos.x, 0.2, ortakoyPos.z);
    mosque.rotation.y = -0.35;
    worldGroup.add(mosque);
  }

  // Real Galata Bridge spanning Golden Horn
  for (const br of mapData.bridges) {
    if (br.id === 'galata-bridge') {
      const mx = (br.start.x + br.end.x) * 0.5;
      const mz = (br.start.z + br.end.z) * 0.5;
      const len = Math.hypot(br.end.x - br.start.x, br.end.z - br.start.z);
      const gb = createGalataBridgeAsset(len, mats);
      gb.position.set(mx, 0, mz);
      gb.rotation.y = Math.atan2(br.end.x - br.start.x, br.end.z - br.start.z);
      worldGroup.add(gb);
    }
  }

  // Real 15 July Martyrs (Bosphorus) Bridge at actual coordinates (visible in Ortaköy & across Bosphorus horizon)
  const bospBridgePos = latLngToWorld({ lat: 41.0454, lng: 29.0338 }, mapData.center);
  const clampedBridgeScale = Math.hypot(bospBridgePos.x, bospBridgePos.z) < 950 ? 1 : 0.7;
  const bridgeMesh = createBosphorusSuspensionBridgeAsset();
  if (Math.hypot(bospBridgePos.x, bospBridgePos.z) < 2800) {
    bridgeMesh.position.set(
      THREE.MathUtils.clamp(bospBridgePos.x, -720, 720),
      0,
      THREE.MathUtils.clamp(bospBridgePos.z, -720, 720),
    );
    bridgeMesh.rotation.y = -0.58;
    bridgeMesh.scale.setScalar(clampedBridgeScale);
  } else {
    bridgeMesh.position.set(220, 0, 560);
  }
  worldGroup.add(bridgeMesh);

  // Place extracted TerraPrinter 3MF lighthouse / coastal beacons (e.g. Maiden's Tower / Sarayburnu Channel Beacon)
  for (const lm of getTerraPrinterLandmarks()) {
    if (lm.kind !== 'lighthouse') continue;
    const lp = latLngToWorld({ lat: lm.lat, lng: lm.lng }, mapData.center);
    if (Math.hypot(lp.x, lp.z) < 950) {
      const tower = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 5.1, 3.2, 12),
        mats.promenadeStone,
      );
      base.position.y = 1.4;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 2.0, 14, 12),
        mats.facades.limestone,
      );
      shaft.position.y = 9.5;
      shaft.castShadow = true;
      const lantern = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.45, 2.4, 10),
        mats.warmBulb,
      );
      lantern.position.y = 17.6;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 10), mats.leadDome);
      roof.position.y = 20.4;
      tower.add(base, shaft, lantern, roof);
      tower.position.set(lp.x, 0, lp.z);
      worldGroup.add(tower);
    }
  }

  worldGroup.add(buildDistantSkylineSilhouettes());

  return worldGroup;
}


function buildTramTrackAndGarlands(
  worldGroup: THREE.Group,
  tramPath: WorldPoint[],
  mats: ReturnType<typeof createIstanbulMaterialLibrary>,
) {
  if (tramPath.length < 2) return;
  const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.85 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#1c1917' });

  for (let i = 0; i < tramPath.length - 1; i++) {
    const a = tramPath[i];
    const b = tramPath[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1) continue;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const hy0 = groundHeightAt(a.x, a.z);
    const hy1 = groundHeightAt(b.x, b.z);
    const pitch = Math.atan2(hy1 - hy0, len);

    for (const offset of [-0.62, 0.62]) {
      const rx = mx + Math.cos(yaw) * offset;
      const rz = mz - Math.sin(yaw) * offset;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, len), railMat);
      rail.position.set(rx, (hy0 + hy1) * 0.5 + 0.14, rz);
      rail.rotation.order = 'YXZ';
      rail.rotation.y = yaw;
      rail.rotation.x = -pitch;
      worldGroup.add(rail);
    }

    const steps = Math.max(1, Math.floor(len / 28));
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1);
      const gx = THREE.MathUtils.lerp(a.x, b.x, t);
      const gz = THREE.MathUtils.lerp(a.z, b.z, t);
      const gy = groundHeightAt(gx, gz) + 9.5;
      const span = new THREE.Mesh(new THREE.BoxGeometry(20, 0.06, 0.06), wireMat);
      span.position.set(gx, gy, gz);
      span.rotation.y = yaw;
      worldGroup.add(span);
      for (const ox of [-5, 0, 5]) {
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), mats.warmBulb);
        globe.position.set(gx + Math.cos(yaw) * ox, gy - 0.35, gz - Math.sin(yaw) * ox);
        worldGroup.add(globe);
      }
    }
  }
}

function buildDistantSkylineSilhouettes(): THREE.Group {
  const skyline = new THREE.Group();
  const silMat = new THREE.MeshStandardMaterial({ color: '#3c303a', roughness: 0.9, metalness: 0.05 });

  const mosquePositions = [
    { x: -340, z: 760, scale: 1.4 },
    { x: 40, z: 820, scale: 1.7 },
    { x: 360, z: 750, scale: 1.2 },
  ];

  for (const m of mosquePositions) {
    const mg = new THREE.Group();
    mg.position.set(m.x, 0, m.z);
    mg.scale.setScalar(m.scale);

    const hill = new THREE.Mesh(new THREE.CylinderGeometry(45, 75, 22, 14), silMat);
    hill.position.y = 8;
    const mainDome = new THREE.Mesh(
      new THREE.SphereGeometry(18, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      silMat,
    );
    mainDome.position.y = 24;
    const drum = new THREE.Mesh(new THREE.BoxGeometry(36, 14, 36), silMat);
    drum.position.y = 18;
    mg.add(hill, mainDome, drum);

    for (const [mx, mz] of [
      [-22, -18],
      [22, -18],
      [-22, 18],
      [22, 18],
    ]) {
      const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 42, 10), silMat);
      minaret.position.set(mx, 34, mz);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.3, 8, 10), silMat);
      spire.position.set(mx, 58, mz);
      mg.add(minaret, spire);
    }

    skyline.add(mg);
  }

  return skyline;
}
