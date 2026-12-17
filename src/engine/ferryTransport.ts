import {
  FERRY_HULL, hasTurningRoom, isWaterLegClear, shortestYaw,
  type WaterPoint, type WaterQuery,
} from './boatNavigation';

export interface FerryDock {
  id: string;
  name: string;
  /** Dry boarding/arrival point; never the vessel centre in open water. */
  shore: WaterPoint;
  berth: WaterPoint;
  yaw: number;
}

export interface FerryPose extends WaterPoint { y: number; yaw: number }
export interface FerryBoarding {
  origin: string;
  destination: string;
  departureIn: number;
}

/**
 * One scheduled, bidirectional vapur. No input/scene dependencies: the engine owns
 * the passenger controls, while this module owns route, docking and passenger safety.
 * The route must include both berth endpoints. An invalid route fails closed.
 */
export class FerryTransport {
  public readonly boardingRadius = 6;
  /** Scene adapters keep this false until the vessel's visible GLB is ready. */
  public available = true;
  public readonly pose: FerryPose;
  public state: 'docked' | 'turning' | 'sailing' = 'docked';
  public speed = 0;
  public departureIn = 18;
  public dockIndex = 0;
  public readonly docks: readonly [FerryDock, FerryDock];
  public readonly route: readonly WaterPoint[];
  private direction = 1;
  private node = 0;
  private passenger = false;
  private readonly water: WaterQuery;

  constructor(docks: readonly [FerryDock, FerryDock], route: readonly WaterPoint[], water: WaterQuery) {
    const finite = (p: WaterPoint) => Number.isFinite(p.x) && Number.isFinite(p.z);
    if (route.length < 2 || route.some(p => !finite(p)) ||
      docks.some(d => !finite(d.shore) || !finite(d.berth) || !Number.isFinite(d.yaw) || water(d.shore.x, d.shore.z)) ||
      Math.hypot(route[0].x - docks[0].berth.x, route[0].z - docks[0].berth.z) > 0.01 ||
      Math.hypot(route.at(-1)!.x - docks[1].berth.x, route.at(-1)!.z - docks[1].berth.z) > 0.01 ||
      route.some((p, i) => !hasTurningRoom(p, water) ||
        (i > 0 && (!isWaterLegClear(route[i - 1], p, FERRY_HULL, water) ||
          Math.hypot(p.x - route[i - 1].x, p.z - route[i - 1].z) < 1)))) {
      throw new Error('Ferry route needs dry docks and clear, turnable water along every leg');
    }
    // Own snapshots: callers cannot invalidate a previously checked route.
    this.docks = docks.map(d => ({ ...d, shore: { ...d.shore }, berth: { ...d.berth } })) as [FerryDock, FerryDock];
    this.route = route.map(p => ({ ...p }));
    this.water = water;
    this.pose = { ...route[0], y: 0, yaw: docks[0].yaw };
  }

  public get isAboard(): boolean { return this.passenger; }
  public get destination(): string { return this.docks[this.direction > 0 ? 1 : 0].name; }
  public boardingAt(x: number, z: number): FerryBoarding | null {
    const dock = this.docks[this.dockIndex];
    if (!this.available || !Number.isFinite(x) || !Number.isFinite(z) || this.water(x, z) ||
      this.passenger || this.state !== 'docked' ||
      Math.hypot(x - dock.shore.x, z - dock.shore.z) > this.boardingRadius) return null;
    return { origin: dock.name, destination: this.destination, departureIn: this.departureIn };
  }
  public tryBoard(x: number, z: number): boolean {
    if (!this.boardingAt(x, z)) return false;
    this.passenger = true;
    return true;
  }
  /** Clear passenger ownership on fast travel/reload without inventing an unsafe exit point. */
  public cancelRide(): void { this.passenger = false; }
  /** Refuse mid-channel disembarkation instead of dropping the passenger in the sea. */
  public disembark(): WaterPoint | null {
    if (!this.passenger || this.state !== 'docked') return null;
    const shore = this.docks[this.dockIndex].shore;
    if (this.water(shore.x, shore.z)) return null;
    this.passenger = false;
    return { ...shore };
  }
  public getPassengerPose(): FerryPose | null {
    return this.passenger ? { ...this.pose, y: this.pose.y + 2.5 } : null;
  }

  public update(dt: number): void {
    if (!this.available || !Number.isFinite(dt) || dt <= 0) return;
    // Fixed maximum integration step: no overshoot/teleport when a tab stutters.
    // A suspended tab must not simulate hours of transport on its first frame.
    let remaining = Math.min(dt, 60);
    while (remaining > 1e-8) {
      const h = Math.min(remaining, 0.05);
      remaining -= h;
      if (this.state === 'docked') {
        this.departureIn = Math.max(0, this.departureIn - h);
        if (this.departureIn === 0) this.state = 'turning';
        continue;
      }
      const target = this.route[this.node + this.direction];
      const dx = target.x - this.pose.x, dz = target.z - this.pose.z;
      const yaw = Math.atan2(dx, dz);
      if (this.state === 'turning') {
        const diff = shortestYaw(this.pose.yaw, yaw);
        this.pose.yaw += Math.sign(diff) * Math.min(Math.abs(diff), 0.2 * h);
        if (Math.abs(diff) < 0.001) {
          this.pose.yaw = yaw;
          this.state = 'sailing';
        }
        continue;
      }
      const distance = Math.hypot(dx, dz);
      const brakingSpeed = Math.sqrt(2 * 0.7 * distance);
      this.speed = Math.min(6, this.speed + 0.7 * h, brakingSpeed);
      const travel = Math.min(distance, this.speed * h);
      const next = { x: this.pose.x + dx / distance * travel, z: this.pose.z + dz / distance * travel };
      // Water context may change during a district reload: stop, never strand the hull.
      if (!isWaterLegClear(this.pose, next, FERRY_HULL, this.water)) {
        this.speed = 0;
        continue;
      }
      this.pose.x = next.x;
      this.pose.z = next.z;
      if (distance - travel <= 0.001) {
        this.pose.x = target.x;
        this.pose.z = target.z;
        this.node += this.direction;
        this.speed = 0;
        if (this.node === 0 || this.node === this.route.length - 1) {
          this.dockIndex = this.node === 0 ? 0 : 1;
          this.direction *= -1;
          this.departureIn = 18;
          this.state = 'docked';
        } else {
          this.state = 'turning';
        }
      }
    }
  }
}

/**
 * Find a dry quay near a named terminal's geographic anchor, then place the berth
 * far enough offshore for the entire ferry to turn. No arbitrary open-water spawn.
 */
export function findFerryDock(
  id: string, name: string, anchor: WaterPoint, outwardYaw: number, water: WaterQuery,
  ground?: (x: number, z: number) => number,
): FerryDock | null {
  const sin = Math.sin(outwardYaw), cos = Math.cos(outwardYaw);
  for (const side of [0, -20, 20, -40, 40, -60, 60, -90, 90]) {
    const base = { x: anchor.x + cos * side, z: anchor.z - sin * side };
    for (let distance = -100; distance <= 120; distance += 2) {
      const shore = { x: base.x + sin * distance, z: base.z + cos * distance };
      if (water(shore.x, shore.z) || !water(shore.x + sin * 4, shore.z + cos * 4)) continue;
      const berth = { x: shore.x + sin * 34, z: shore.z + cos * 34 };
      if (!hasTurningRoom(berth, water)) continue;
      // A dry cell near the waterline can still be below the waves after interpolation.
      // Keep the validated berth; extend the gangway inland to solid ground.
      for (let step = 0; step <= 20; step++) {
        const landing = { x: shore.x - sin * step, z: shore.z - cos * step };
        if (water(landing.x, landing.z)) break;
        if (!ground || ground(landing.x, landing.z) >= 0.7) {
          return { id, name, shore: landing, berth, yaw: outwardYaw };
        }
      }
    }
  }
  return null;
}

export function createIstanbulFerryTransport(
  karakoyAnchor: WaterPoint, eminonuAnchor: WaterPoint, water: WaterQuery,
  ground?: (x: number, z: number) => number,
): FerryTransport | null {
  const first = findFerryDock('karakoy', 'Karaköy', karakoyAnchor, 0, water, ground);
  const last = findFerryDock('eminonu', 'Eminönü', eminonuAnchor, Math.PI, water, ground);
  if (!first || !last) return null;
  // Prefer a direct crossing east of Galata Bridge; try offshore detours only when
  // every segment and turn fits the actual water mask. Never connect wet nodes over land.
  const a = first.berth, b = last.berth;
  const candidates = [[a, b]];
  for (const east of [80, 160, 280, 400]) {
    candidates.push([a, { x: Math.max(a.x, b.x) + east, z: (a.z + b.z) / 2 }, b]);
  }
  for (const route of candidates) {
    try { return new FerryTransport([first, last], route, water); } catch { /* Try next water corridor. */ }
  }
  return null;
}
