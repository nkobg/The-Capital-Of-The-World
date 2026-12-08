import * as THREE from 'three';
import {
  AssetPackOptions,
  createOrnateStreetLampAsset,
  createStonePlanterPotAsset,
  createStormDrainGrateAsset,
  createTrafficConeAsset,
  createTrafficSignalPoleAsset,
  IstanbulMaterialLibrary,
} from '../assets-pack/istanbulAssetPack';
import type { RoadSegment } from './istanbulMap';
import { groundHeightAt, isWaterAt, WorldPoint } from './istanbulRealGeo';

interface RibbonStation {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  tx: number;
  tz: number;
  arc: number;
}

interface JunctionNode {
  x: number;
  z: number;
  radius: number;
  kind: 'avenue' | 'cobble';
  armAngles: number[];
}

function segmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = THREE.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function intersectSegments2D(
  a1: WorldPoint,
  a2: WorldPoint,
  b1: WorldPoint,
  b2: WorldPoint,
): WorldPoint | null {
  const dax = a2.x - a1.x;
  const daz = a2.z - a1.z;
  const dbx = b2.x - b1.x;
  const dbz = b2.z - b1.z;
  const denom = dax * dbz - daz * dbx;
  if (Math.abs(denom) < 1e-5) return null;

  const dx = b1.x - a1.x;
  const dz = b1.z - a1.z;
  const t = (dx * dbz - dz * dbx) / denom;
  const u = (dx * daz - dz * dax) / denom;

  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) {
    return {
      x: a1.x + THREE.MathUtils.clamp(t, 0, 1) * dax,
      z: a1.z + THREE.MathUtils.clamp(t, 0, 1) * daz,
    };
  }
  return null;
}

function resampleRoadPolyline(points: WorldPoint[], stepMeters = 3.2): RibbonStation[] {
  if (points.length < 2) return [];
  const raw: WorldPoint[] = [points[0]];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.4) continue;
    const sub = Math.max(1, Math.ceil(len / stepMeters));
    for (let s = 1; s <= sub; s++) {
      const t = s / sub;
      raw.push({
        x: THREE.MathUtils.lerp(a.x, b.x, t),
        z: THREE.MathUtils.lerp(a.z, b.z, t),
      });
    }
  }

  if (raw.length < 2) return [];
  const stations: RibbonStation[] = [];
  let arc = 0;

  for (let i = 0; i < raw.length; i++) {
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    if (i > 0) {
      arc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    }
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const tx = dx / dLen;
    const tz = dz / dLen;
    stations.push({
      x: raw[i].x,
      y: groundHeightAt(raw[i].x, raw[i].z),
      z: raw[i].z,
      nx: -tz,
      nz: tx,
      tx,
      tz,
      arc,
    });
  }
  return stations;
}

function buildOffsetRibbonGeometry(
  stations: RibbonStation[],
  offsetLeft: number,
  offsetRight: number,
  yOffsetLeft: number,
  yOffsetRight: number,
  uLeft: number,
  uRight: number,
  vScale: number,
): THREE.BufferGeometry {
  const count = stations.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const st = stations[i];
    const lx = st.x + st.nx * offsetLeft;
    const lz = st.z + st.nz * offsetLeft;
    const ly = groundHeightAt(lx, lz) + yOffsetLeft;

    const rx = st.x + st.nx * offsetRight;
    const rz = st.z + st.nz * offsetRight;
    const ry = groundHeightAt(rx, rz) + yOffsetRight;

    const vi = i * 6;
    positions[vi] = lx;
    positions[vi + 1] = ly;
    positions[vi + 2] = lz;
    positions[vi + 3] = rx;
    positions[vi + 4] = ry;
    positions[vi + 5] = rz;

    const ui = i * 4;
    uvs[ui] = uLeft;
    uvs[ui + 1] = st.arc / vScale;
    uvs[ui + 2] = uRight;
    uvs[ui + 3] = st.arc / vScale;

    if (i < count - 1) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Terrain-conforming unmarked asphalt/cobble intersection plaza mesh.
 */
function buildJunctionApronGeometry(cx: number, cz: number, radius: number): THREE.BufferGeometry {
  const rings = 4;
  const slices = 22;
  const positions: number[] = [cx, groundHeightAt(cx, cz) + 0.049, cz];
  const uvs: number[] = [0.5, 0.5];
  const indices: number[] = [];

  for (let r = 1; r <= rings; r++) {
    const rr = (r / rings) * radius;
    for (let s = 0; s < slices; s++) {
      const ang = (s / slices) * Math.PI * 2;
      const wx = cx + Math.cos(ang) * rr;
      const wz = cz + Math.sin(ang) * rr;
      positions.push(wx, groundHeightAt(wx, wz) + 0.049, wz);
      uvs.push(wx * 0.09, wz * 0.09);
    }
  }

  // Center fan (CCW facing +Y)
  for (let s = 0; s < slices; s++) {
    const next = (s + 1) % slices;
    indices.push(0, 1 + next, 1 + s);
  }
  // Concentric rings
  for (let r = 1; r < rings; r++) {
    const baseA = 1 + (r - 1) * slices;
    const baseB = 1 + r * slices;
    for (let s = 0; s < slices; s++) {
      const next = (s + 1) % slices;
      const a = baseA + s;
      const b = baseA + next;
      const c = baseB + s;
      const d = baseB + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function deduplicateOverlappingRoads(roads: RoadSegment[]): RoadSegment[] {
  // Prioritize wider avenues and cobble streets over overlapping duplicate tram corridors
  const sorted = [...roads].sort((a, b) => {
    const score = (r: RoadSegment) => (r.kind === 'tram' ? -10 : r.width);
    return score(b) - score(a);
  });

  const kept: RoadSegment[] = [];
  for (const cand of sorted) {
    if (cand.points.length < 2) continue;

    // Check if candidate's stations nearly overlap an already accepted road along its majority
    let overlappedPts = 0;
    const samplePts: WorldPoint[] = [];
    for (let i = 0; i < cand.points.length - 1; i++) {
      samplePts.push(cand.points[i]);
      samplePts.push({
        x: (cand.points[i].x + cand.points[i + 1].x) * 0.5,
        z: (cand.points[i].z + cand.points[i + 1].z) * 0.5,
      });
    }
    samplePts.push(cand.points[cand.points.length - 1]);

    for (const sp of samplePts) {
      let minD = Infinity;
      for (const ex of kept) {
        const threshold = Math.max(ex.width, cand.width) * 0.48 + 1.0;
        for (let j = 0; j < ex.points.length - 1; j++) {
          const d = segmentDist2D(
            sp.x,
            sp.z,
            ex.points[j].x,
            ex.points[j].z,
            ex.points[j + 1].x,
            ex.points[j + 1].z,
          );
          if (d < threshold) {
            minD = d;
            break;
          }
        }
        if (minD < Infinity) break;
      }
      if (minD < Infinity) overlappedPts++;
    }

    if (samplePts.length > 0 && overlappedPts / samplePts.length > 0.7) {
      continue;
    }
    kept.push(cand);
  }
  return kept;
}

function computeRoadJunctionNodes(roads: RoadSegment[]): JunctionNode[] {
  interface RawHit {
    x: number;
    z: number;
    radius: number;
    kind: 'avenue' | 'cobble';
    angles: number[];
  }
  const hits: RawHit[] = [];

  for (let i = 0; i < roads.length; i++) {
    const rA = roads[i];
    for (let j = i + 1; j < roads.length; j++) {
      const rB = roads[j];

      // Check segment-segment intersections
      for (let sa = 0; sa < rA.points.length - 1; sa++) {
        const a1 = rA.points[sa];
        const a2 = rA.points[sa + 1];
        for (let sb = 0; sb < rB.points.length - 1; sb++) {
          const b1 = rB.points[sb];
          const b2 = rB.points[sb + 1];
          const cross = intersectSegments2D(a1, a2, b1, b2);
          if (cross && !isWaterAt(cross.x, cross.z)) {
            const rad = THREE.MathUtils.clamp(Math.max(rA.width, rB.width) * 0.56 + 2.8, 5.4, 9.6);
            hits.push({
              x: cross.x,
              z: cross.z,
              radius: rad,
              kind: rA.kind === 'avenue' || rB.kind === 'avenue' ? 'avenue' : 'cobble',
              angles: [
                Math.atan2(a2.x - a1.x, a2.z - a1.z),
                Math.atan2(b2.x - b1.x, b2.z - b1.z),
              ],
            });
          }
        }
      }

      // Check T-junctions where endpoint of A touches interior of B (or vice versa)
      const endpointsA = [rA.points[0], rA.points[rA.points.length - 1]];
      for (const ep of endpointsA) {
        if (isWaterAt(ep.x, ep.z)) continue;
        for (let sb = 0; sb < rB.points.length - 1; sb++) {
          const d = segmentDist2D(
            ep.x,
            ep.z,
            rB.points[sb].x,
            rB.points[sb].z,
            rB.points[sb + 1].x,
            rB.points[sb + 1].z,
          );
          if (d <= (rA.width + rB.width) * 0.45 + 1.4) {
            const rad = THREE.MathUtils.clamp(Math.max(rA.width, rB.width) * 0.54 + 2.6, 5.2, 9.2);
            hits.push({
              x: ep.x,
              z: ep.z,
              radius: rad,
              kind: rA.kind === 'avenue' || rB.kind === 'avenue' ? 'avenue' : 'cobble',
              angles: [Math.atan2(rB.points[sb + 1].x - rB.points[sb].x, rB.points[sb + 1].z - rB.points[sb].z)],
            });
            break;
          }
        }
      }
    }
  }

  // Cluster close intersections (< 13m) into unified junction plazas
  const clusters: JunctionNode[] = [];
  for (const h of hits) {
    const existing = clusters.find((c) => Math.hypot(c.x - h.x, c.z - h.z) < 13.0);
    if (existing) {
      existing.x = (existing.x + h.x) * 0.5;
      existing.z = (existing.z + h.z) * 0.5;
      existing.radius = Math.max(existing.radius, h.radius);
      if (h.kind === 'avenue') existing.kind = 'avenue';
      existing.armAngles.push(...h.angles);
    } else {
      clusters.push({
        x: h.x,
        z: h.z,
        radius: h.radius,
        kind: h.kind,
        armAngles: [...h.angles],
      });
    }
  }

  return clusters;
}

function isPointInsideAnyRoadCarriageway(
  x: number,
  z: number,
  roads: RoadSegment[],
  ignoreRoadIdx: number,
  extraMargin = 0.85,
): boolean {
  for (let i = 0; i < roads.length; i++) {
    if (i === ignoreRoadIdx) continue;
    const r = roads[i];
    const thr = r.width * 0.5 + extraMargin;
    for (let s = 0; s < r.points.length - 1; s++) {
      if (segmentDist2D(x, z, r.points[s].x, r.points[s].z, r.points[s + 1].x, r.points[s + 1].z) < thr) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Civil-Engineering Road Network Solver:
 * - Resolves road hierarchy (deduplicates overlapping tram/duplicate ways)
 * - Detects crossing & T-junction intersections -> unified unmarked terrain-draped plazas
 * - Splits mid-block carriageways, striped lanes, curbs & elevated sidewalks OUTSIDE intersection zones
 *   so no sidewalk curb or yellow stripe ever slashes across perpendicular streets
 * - Places pedestrian crosswalks & cantilever traffic lights cleanly at plaza mouths & corners
 */
export function buildCivilEngineeredStreetNetwork(
  worldGroup: THREE.Group,
  rawRoads: RoadSegment[],
  mats: IstanbulMaterialLibrary,
  assetOptions: AssetPackOptions,
) {
  const roads = deduplicateOverlappingRoads(rawRoads);
  const junctions = computeRoadJunctionNodes(roads);

  const placedSignalCells = new Set<string>();
  const placedLampCells = new Set<string>();

  // 1. Render Terrain-Conforming Unmarked Intersection Plazas first
  for (const j of junctions) {
    const plazaGeo = buildJunctionApronGeometry(j.x, j.z, j.radius);
    const plazaMat = j.kind === 'cobble' ? mats.cobbleRoad : mats.unmarkedAsphaltRoad;
    const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
    plazaMesh.receiveShadow = true;
    worldGroup.add(plazaMesh);
  }

  // 2. Render Clipped Mid-Block Roadways, Curbs & Sidewalks outside Junction Plazas
  roads.forEach((road, roadIdx) => {
    const stations = resampleRoadPolyline(road.points, 3.0);
    if (stations.length < 2) return;

    const halfW = road.width * 0.5;
    const roadMat =
      road.kind === 'cobble'
        ? mats.cobbleRoad
        : road.kind === 'promenade'
          ? mats.promenadeStone
          : road.kind === 'tram'
            ? mats.tramPaving
            : mats.asphaltRoad;

    // Split stations into clean mid-block runs OUTSIDE intersection plazas
    interface SubSpan {
      stations: RibbonStation[];
      startsAtJunction: boolean;
      endsAtJunction: boolean;
    }
    const subSpans: SubSpan[] = [];
    let current: RibbonStation[] = [];
    let startJunc = false;

    const inJunction = (st: RibbonStation) =>
      junctions.some((j) => Math.hypot(st.x - j.x, st.z - j.z) <= j.radius - 0.55);

    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const hitJunc = inJunction(st);
      if (hitJunc) {
        if (current.length >= 2) {
          subSpans.push({ stations: current, startsAtJunction: startJunc, endsAtJunction: true });
        }
        current = [];
        startJunc = true;
      } else {
        if (current.length === 0) {
          startJunc = i > 0;
        }
        current.push(st);
      }
    }
    if (current.length >= 2) {
      subSpans.push({ stations: current, startsAtJunction: startJunc, endsAtJunction: false });
    }

    const vScale = road.kind === 'avenue' ? 14.0 : 5.5;
    const uSpan = road.kind === 'avenue' ? 1.0 : 2.2;
    const hasSidewalks =
      (road.kind === 'avenue' || road.kind === 'cobble' || road.kind === 'tram') && road.width >= 6.2;
    const curbW = 0.28;
    const sidewalkW = road.kind === 'avenue' ? 2.4 : 1.55;
    const curbH = 0.21;

    for (const span of subSpans) {
      const sStations = span.stations;
      const spanLen = sStations[sStations.length - 1].arc - sStations[0].arc;
      if (spanLen < 1.8) continue;

      // Mid-block striped carriageway ribbon
      const roadGeo = buildOffsetRibbonGeometry(sStations, -halfW, halfW, 0.045, 0.045, 0, uSpan, vScale);
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.receiveShadow = true;
      worldGroup.add(roadMesh);

      if (!hasSidewalks) continue;

      // Raised sidewalks & granite curbstones STRICTLY on mid-block runs (never bisecting crossings!)
      if (spanLen >= 5.2) {
        for (const side of [-1, 1] as const) {
          const inner = side * halfW;
          const curbOuter = side * (halfW + curbW);
          const walkOuter = side * (halfW + curbW + sidewalkW);

          const curbFaceGeo = buildOffsetRibbonGeometry(
            sStations,
            side === -1 ? inner - 0.06 : inner,
            side === -1 ? inner : inner + 0.06,
            side === -1 ? curbH : -0.06,
            side === -1 ? -0.06 : curbH,
            0,
            0.25,
            3.2,
          );
          const curbFace = new THREE.Mesh(curbFaceGeo, mats.graniteCurb);
          curbFace.castShadow = true;
          curbFace.receiveShadow = true;
          worldGroup.add(curbFace);

          const curbCapGeo = buildOffsetRibbonGeometry(
            sStations,
            Math.min(inner, curbOuter),
            Math.max(inner, curbOuter),
            curbH,
            curbH,
            0,
            0.3,
            3.2,
          );
          const curbCap = new THREE.Mesh(curbCapGeo, mats.graniteCurb);
          curbCap.receiveShadow = true;
          worldGroup.add(curbCap);

          const walkGeo = buildOffsetRibbonGeometry(
            sStations,
            Math.min(curbOuter, walkOuter),
            Math.max(curbOuter, walkOuter),
            curbH - 0.01,
            curbH - 0.01,
            0,
            sidewalkW / 2.6,
            2.6,
          );
          const walkMesh = new THREE.Mesh(walkGeo, mats.sidewalkPavement);
          walkMesh.receiveShadow = true;
          worldGroup.add(walkMesh);

          const skirtGeo = buildOffsetRibbonGeometry(
            sStations,
            side === -1 ? walkOuter - 0.08 : walkOuter,
            side === -1 ? walkOuter : walkOuter + 0.08,
            side === -1 ? -0.18 : curbH - 0.01,
            side === -1 ? curbH - 0.01 : -0.18,
            0,
            0.2,
            2.6,
          );
          worldGroup.add(new THREE.Mesh(skirtGeo, mats.graniteCurb));
        }
      }

      // Pedestrian Zebra Crosswalks cleanly framing junction approaches on paved avenues
      if (road.kind === 'avenue' && spanLen >= 9.0) {
        const approachIndices: number[] = [];
        if (span.startsAtJunction && sStations.length >= 2) approachIndices.push(1);
        if (span.endsAtJunction && sStations.length >= 3) approachIndices.push(sStations.length - 2);

        for (const ci of approachIndices) {
          const st = sStations[ci];
          if (isWaterAt(st.x, st.z)) continue;
          const cwPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(road.width - 0.35, 3.0),
            mats.crosswalkRoad,
          );
          cwPlane.rotation.order = 'YXZ';
          cwPlane.rotation.y = Math.atan2(st.tx, st.tz);
          cwPlane.rotation.x = -Math.PI / 2;
          cwPlane.position.set(st.x, groundHeightAt(st.x, st.z) + 0.056, st.z);
          cwPlane.receiveShadow = true;
          worldGroup.add(cwPlane);
        }
      }

      // Sidewalk furniture (storm grates, streetlamps, planters, cones) keeping clear of other streets & intersections
      if (assetOptions.enableSidewalkProps && spanLen >= 8.0) {
        for (let si = 2; si < sStations.length - 1; si += 5) {
          const st = sStations[si];
          const roadYaw = Math.atan2(st.tx, st.tz);

          if (si % 10 === 2) {
            const side = (si + roadIdx) % 2 === 0 ? 1 : -1;
            const gx = st.x + st.nx * side * (halfW - 0.38);
            const gz = st.z + st.nz * side * (halfW - 0.38);
            if (!isWaterAt(gx, gz) && !isPointInsideAnyRoadCarriageway(gx, gz, roads, roadIdx, 0.2)) {
              const grate = createStormDrainGrateAsset(mats);
              grate.position.set(gx, groundHeightAt(gx, gz) + 0.048, gz);
              grate.rotation.y = roadYaw;
              worldGroup.add(grate);
            }
          }

          const side = (si + roadIdx) % 2 === 0 ? -1 : 1;
          const propDist = halfW + curbW + 0.85;
          const px = st.x + st.nx * side * propDist;
          const pz = st.z + st.nz * side * propDist;

          if (
            !isWaterAt(px, pz) &&
            !isPointInsideAnyRoadCarriageway(px, pz, roads, roadIdx, 1.0) &&
            !junctions.some((j) => Math.hypot(px - j.x, pz - j.z) < j.radius + 1.1)
          ) {
            const cellKey = `${Math.round(px / 14)},${Math.round(pz / 14)}`;
            if (!placedLampCells.has(cellKey)) {
              placedLampCells.add(cellKey);
              const py = groundHeightAt(px, pz) + curbH - 0.01;

              if (assetOptions.enableStreetLamps && si % 10 === 2) {
                const lamp = createOrnateStreetLampAsset(mats);
                lamp.position.set(px, py, pz);
                lamp.rotation.y = roadYaw;
                worldGroup.add(lamp);
              } else if (si % 10 === 7) {
                const planter = createStonePlanterPotAsset(mats);
                planter.position.set(px, py, pz);
                worldGroup.add(planter);
              } else if (road.kind === 'avenue' && si % 15 === 12) {
                const cone = createTrafficConeAsset(mats);
                cone.position.set(
                  st.x + st.nx * side * (halfW + 0.14),
                  py,
                  st.z + st.nz * side * (halfW + 0.14),
                );
                worldGroup.add(cone);
              }
            }
          }
        }
      }
    }
  });

  // 3. Place Cantilever Traffic Signals cleanly on the sidewalk corners of major avenues
  if (assetOptions.enableSidewalkProps) {
    for (const j of junctions) {
      if (j.kind !== 'avenue') continue;
      const cornerDist = j.radius + 1.3;
      const baseAngle = (j.armAngles[0] ?? 0) + Math.PI * 0.25;
      const sx = j.x + Math.sin(baseAngle) * cornerDist;
      const sz = j.z + Math.cos(baseAngle) * cornerDist;
      if (isWaterAt(sx, sz) || isPointInsideAnyRoadCarriageway(sx, sz, roads, -1, 0.9)) continue;

      const cellKey = `${Math.round(sx / 26)},${Math.round(sz / 26)}`;
      if (placedSignalCells.has(cellKey)) continue;
      placedSignalCells.add(cellKey);

      const sig = createTrafficSignalPoleAsset(mats);
      sig.position.set(sx, groundHeightAt(sx, sz) + 0.21, sz);
      sig.rotation.y = baseAngle + Math.PI;
      worldGroup.add(sig);
    }
  }
}
