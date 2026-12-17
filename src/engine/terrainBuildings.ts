import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TERRAIN_BUILDING_BOUNDS } from './terrainBuildingBounds';

interface Tile {
  id: string;
  url: string;
}

export interface TerrainBuildingTileBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Distance to actual building geometry, not a tile's (potentially distant) centre. */
export function terrainTileDistance(x: number, z: number, b: TerrainBuildingTileBounds): number {
  return Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
}

/** Keep the converted 3MF building triangles, including irregular footprints and roofs.
 * Terrain/roads remain on the repaired DEM: the printer's hollow undersides are not walkable.
 */
export function extractTerrainBuildings(scene: THREE.Object3D, material: THREE.Material): THREE.Group {
  const result = new THREE.Group();
  scene.updateMatrixWorld(true);
  const sourceMaterials = new Set<THREE.Material>();
  scene.traverse((object) => {
    const source = object as THREE.Mesh;
    if (!source.isMesh) return;
    const materials = Array.isArray(source.material) ? source.material : [source.material];
    materials.forEach((m) => sourceMaterials.add(m));
    // The converter exports separate primitives/materials for buildings, terrain,
    // roads, rail, parks, piers and landmarks. Never texture the seabed as a facade.
    if (materials.length === 1 && materials[0].name === 'buildings') {
      const transformed = source.geometry.clone().applyMatrix4(source.matrixWorld);
      const positions = transformed.getAttribute('position');
      const index = transformed.index;
      const buckets = new Map<string, number[]>();
      // Match the terrain's 200m chunks. Whole ~2km source tiles otherwise leave
      // buildings hovering beyond the rendered terrain at its streaming edge.
      const count = index?.count ?? positions.count;
      for (let i = 0; i < count; i += 3) {
        const a = index ? index.getX(i) : i;
        const b = index ? index.getX(i + 1) : i + 1;
        const c = index ? index.getX(i + 2) : i + 2;
        const x = (positions.getX(a) + positions.getX(b) + positions.getX(c)) / 3;
        const z = (positions.getZ(a) + positions.getZ(b) + positions.getZ(c)) / 3;
        const key = `${Math.floor(x / 200)},${Math.floor(z / 200)}`;
        const indices = buckets.get(key) ?? [];
        indices.push(a, b, c);
        buckets.set(key, indices);
      }
      for (const [key, indices] of buckets) {
        const geometry = new THREE.BufferGeometry();
        // Share the immutable source vertex attributes; only triangle indices vary.
        for (const [name, attribute] of Object.entries(transformed.attributes)) geometry.setAttribute(name, attribute);
        geometry.setIndex(indices);
        const bounds = new THREE.Box3();
        const vertex = new THREE.Vector3();
        for (const i of indices) bounds.expandByPoint(vertex.fromBufferAttribute(positions, i));
        geometry.boundingBox = bounds;
        geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = 'Source3mfBuildings';
        mesh.userData.terrainChunkKey = key;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        result.add(mesh);
      }
      transformed.dispose();
    }
    source.geometry.dispose();
  });
  sourceMaterials.forEach((m) => m.dispose());
  return result;
}

function disposeBuildings(group: THREE.Group) {
  group.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).geometry.dispose();
  });
}

type LoadBuildings = (tile: Tile, signal: AbortSignal) => Promise<THREE.Group>;

/** Bounded asynchronous source-tile streaming; the caller owns the shared material.
 * No synthetic infill: missing/failed data leaves terrain, not invented buildings.
 */
export class TerrainBuildingStreamer {
  readonly root = new THREE.Group();
  private loaded = new Map<string, THREE.Group>();
  private pending = new Map<string, { controller: AbortController; promise: Promise<void> }>();
  private retryAfter = new Map<string, number>();
  private focus = { x: 0, z: 0 };
  private disposed = false;
  private desired: Tile[] = [];
  private visibleChunks: ReadonlySet<string> | null = null;

  constructor(private tiles: Tile[], private load: LoadBuildings) {
    this.root.name = 'IstanbulSource3mfBuildings';
  }

  static withMaterial(tiles: Tile[], material: THREE.Material): TerrainBuildingStreamer {
    const loader = new GLTFLoader();
    return new TerrainBuildingStreamer(tiles, async (tile, signal) => {
      const response = await fetch(tile.url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(90_000)]),
      });
      if (!response.ok) throw new Error(`${tile.url}: HTTP ${response.status}`);
      const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
      return extractTerrainBuildings(gltf.scene, material);
    });
  }

  updateFocus(x: number, z: number) {
    if (this.disposed) return;
    this.focus = { x, z };
    const distance = (tile: Tile) => {
      const bounds = TERRAIN_BUILDING_BOUNDS[tile.id];
      return bounds ? terrainTileDistance(x, z, bounds) : Infinity;
    };
    // 640m terrain visibility + hysteresis. At most two downloads/decodes at once.
    this.desired = this.tiles.filter((t) => distance(t) <= 740).sort((a, b) => distance(a) - distance(b));
    for (const tile of this.tiles) {
      if (distance(tile) <= 1180) continue;
      const group = this.loaded.get(tile.id);
      if (group) {
        this.root.remove(group);
        disposeBuildings(group);
        this.loaded.delete(tile.id);
      }
      this.pending.get(tile.id)?.controller.abort();
    }
    this.pump();
  }

  setVisibleChunks(keys: ReadonlySet<string>) {
    this.visibleChunks = keys;
    this.loaded.forEach((group) => this.applyVisibility(group));
  }

  private applyVisibility(group: THREE.Group) {
    for (const mesh of group.children) {
      mesh.visible = !this.visibleChunks || this.visibleChunks.has(mesh.userData.terrainChunkKey);
    }
  }

  private pump() {
    if (this.disposed) return;
    for (const tile of this.desired) {
      if (this.pending.size >= 2) break;
      if (this.loaded.has(tile.id) || this.pending.has(tile.id) ||
          (this.retryAfter.get(tile.id) ?? 0) > Date.now()) continue;
      const controller = new AbortController();
      // Defer load so even a synchronously throwing adapter follows cleanup.
      const promise = Promise.resolve().then(() => this.load(tile, controller.signal))
        .then((group) => {
          const bounds = TERRAIN_BUILDING_BOUNDS[tile.id];
          if (this.disposed || controller.signal.aborted || !bounds ||
              terrainTileDistance(this.focus.x, this.focus.z, bounds) > 1180) {
            disposeBuildings(group);
            return;
          }
          this.loaded.set(tile.id, group);
          this.applyVisibility(group);
          this.root.add(group);
          this.retryAfter.delete(tile.id);
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            this.retryAfter.set(tile.id, Date.now() + 30_000);
            console.warn(`Source 3MF buildings unavailable (${tile.id}); keeping terrain only`, error);
          }
        })
        .finally(() => {
          this.pending.delete(tile.id);
          this.pump();
        });
      this.pending.set(tile.id, { controller, promise });
    }
  }

  async preloadAround(x: number, z: number) {
    this.updateFocus(x, z);
    // pump starts the next queued tile in finally; include those in this preload.
    while (!this.disposed && this.pending.size) {
      await Promise.all([...this.pending.values()].map((p) => p.promise));
    }
  }

  dispose() {
    this.disposed = true;
    this.pending.forEach((p) => p.controller.abort());
    this.loaded.forEach(disposeBuildings);
    this.loaded.clear();
    this.root.clear();
  }
}
