import {
  bridge,
  buildings,
  clamp,
  distance,
  docks,
  inside,
  stops,
  story,
  wet,
  type Point,
  type Block,
} from './layout'
export type Mode = 'Walk' | 'Taxi' | 'Motorboat' | 'Ferry' | 'Tram'
export type Command = { forward: number; right: number; sprint: boolean; yaw: number }
const west = -Math.PI / 2
const taxiStart = { x: 30, z: -20, yaw: west }
const boatStart = { x: 64.5, z: 8, yaw: 0 }
export const step = 1 / 90
export const forward = (yaw: number) => ({ x: Math.sin(yaw), z: Math.cos(yaw) })
export const shortest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const toward = (a: number, b: number, amount: number) => a + clamp(b - a, -amount, amount)
const ease = (t: number) => t * t * (3 - 2 * t)
export function ferryAt(t: number) {
  // Twelve seconds alongside each quay, then an eased thirty-second crossing.
  const leg = t % 84,
    north = leg < 42,
    k = clamp(((leg % 42) - 12) / 30, 0, 1)
  return {
    x: -48,
    z: north ? 24 + 108 * ease(k) : 132 - 108 * ease(k),
    yaw: north ? 0 : Math.PI,
    moored: k === 0,
    north,
  }
}
export function tramAt(t: number) {
  const stations = [8, -90, -202, -90, 8, 122, 212, 122]
  const i = Math.floor(t / 21) % stations.length,
    a = stations[i],
    b = stations[(i + 1) % stations.length]
  const k = clamp(((t % 21) - 6) / 15, 0, 1)
  return { x: a + (b - a) * ease(k), z: -27, yaw: b > a ? -west : west, moored: k === 0 }
}
export class Journey {
  player = { x: 34, z: -9, yaw: west }
  partner = { x: 34.5, z: -10.3, yaw: west }
  partnerSpeed = 0
  taxi = { ...taxiStart }
  boat = { ...boatStart }
  mode: Mode = 'Walk'
  time = 0
  speed = 0
  stage = 0
  private vx = 0
  private vz = 0
  private cells = new Map<string, Block[]>()
  constructor(props: Block[] = []) {
    for (const b of [...buildings, ...props]) {
      for (let i = Math.floor((b.x - b.w / 2 - 3) / 20); i <= Math.floor((b.x + b.w / 2 + 3) / 20); i++)
        for (let j = Math.floor((b.z - b.d / 2 - 3) / 20); j <= Math.floor((b.z + b.d / 2 + 3) / 20); j++) {
          const key = i + ',' + j
          if (!this.cells.has(key)) this.cells.set(key, [])
          this.cells.get(key)!.push(b)
        }
    }
  }
  get swim() {
    return this.mode === 'Walk' && wet(this.player)
  }
  get goal() {
    return story[this.stage]
  }
  get ferry() {
    return ferryAt(this.time)
  }
  get tram() {
    return tramAt(this.time)
  }
  get action(): string {
    const p = this.player
    switch (this.mode) {
      case 'Ferry':
        return this.ferry.moored ? 'Step ashore' : ''
      case 'Tram':
        return this.tram.moored ? 'Leave tram' : ''
      case 'Motorboat':
        return 'Leave boat'
      case 'Taxi':
        return 'Leave taxi'
    }
    if (this.goal && distance(p, this.goal) < (this.stage === 2 ? 8 : 4.5)) return this.goal.action
    if (distance(p, this.taxi) < 4.8 && !this.swim) return 'Drive taxi'
    if (distance(p, this.boat) < 5.5) return 'Take the helm'
    if (Math.abs(p.x + 48) < 4.5 && (Math.abs(p.z - 10) < 4 || Math.abs(p.z - 146) < 4)) {
      if (this.ferry.moored && this.ferry.north === p.z < 78) return 'Board ferry'
    }
    if (this.tram.moored && distance(p, this.tram) < 6) return 'Ride tram'
    if (distance(p, story[1]) < 4.5) return 'Stroke the cat'
    return ''
  }
  get hint() {
    if (this.mode === 'Ferry') return 'Crossing the Golden Horn'
    if (this.mode === 'Tram') return 'Next stop ahead'
    if (
      this.mode === 'Walk' &&
      Math.abs(this.player.x + 48) < 5 &&
      (Math.abs(this.player.z - 10) < 5 || Math.abs(this.player.z - 146) < 5)
    )
      return 'Wait at the pier for the ferry'
    if (
      this.mode === 'Walk' &&
      Math.abs(this.player.z + 27) < 5 &&
      [8, -90, -202, 122, 212].some((x) => Math.abs(x - this.player.x) < 6)
    )
      return 'Wait for the tram to stop'
    return ''
  }
  solid(p: Point, r = 0.32) {
    return (
      this.cells.get(Math.floor(p.x / 20) + ',' + Math.floor(p.z / 20))?.some((b) => inside(p, b, r)) ?? false
    )
  }
  private legal(p: Point, mode: Mode) {
    if (Math.abs(p.x) > 239 || p.z < -203 || p.z > 239) return false
    if (mode === 'Motorboat')
      return (
        p.z > 2.5 &&
        p.z < 153.5 &&
        !inside(p, bridge, 2.4) &&
        !docks.some((b) => inside(p, b, 1.8)) &&
        !inside(p, { ...this.ferry, w: 6, d: 23 }, 2)
      )
    if (mode === 'Taxi')
      return !this.solid(p, 2.15) && (p.z < -2.3 || p.z > 158.3 || Math.abs(p.x + 120) < 5.65)
    return !this.solid(p) && distance(p, this.taxi) > 1.3
  }
  private walkTo(p: Point, x: number, z: number) {
    if (this.legal({ x, z: p.z }, 'Walk')) p.x = x
    if (this.legal({ x: p.x, z }, 'Walk')) p.z = z
  }
  private land(p: Point, yaw: number) {
    this.mode = 'Walk'
    this.speed = this.vx = this.vz = 0
    const dest = this.freePoint(p)
    this.player = { ...dest, yaw }
    this.partner = {
      ...this.freePoint({ x: dest.x - Math.cos(yaw) * 1.15, z: dest.z + Math.sin(yaw) * 1.15 }),
      yaw,
    }
  }
  private freePoint(p: Point) {
    if (this.legal(p, 'Walk')) return { x: p.x, z: p.z }
    for (let r = 1; r <= 8; r++)
      for (let a = 0; a < 6.28; a += Math.PI / 8) {
        const v = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }
        if (this.legal(v, 'Walk') && !wet(v)) return v
      }
    return { x: 34, z: -9 }
  }
  travel(i: number) {
    const s = stops[i]
    if (!s) return
    this.land(s, s.angle)
  }
  summon(mode: 'Taxi' | 'Motorboat') {
    if (mode === 'Taxi') this.taxi = { ...taxiStart }
    else this.boat = { ...boatStart }
    this.land(mode === 'Taxi' ? { x: 30, z: -17 } : stops[5], mode === 'Taxi' ? Math.PI : 1.45)
  }
  interact() {
    const a = this.action
    if (!a) return
    if (a === this.goal?.action) return story[this.stage++]
    const p = this.player
    switch (a) {
      case 'Drive taxi':
        this.mode = 'Taxi'
        break
      case 'Take the helm':
        this.mode = 'Motorboat'
        break
      case 'Board ferry':
        this.mode = 'Ferry'
        break
      case 'Ride tram':
        this.mode = 'Tram'
        break
      case 'Step ashore':
        this.travel(this.ferry.north ? 4 : 7)
        return
      case 'Leave tram':
        this.land({ x: p.x, z: -30 }, 0)
        return
      case 'Leave taxi':
      case 'Leave boat': {
        const car = this.mode === 'Taxi',
          offset = (sign: number) => ({
            x: p.x + Math.cos(p.yaw) * 2.6 * sign,
            z: p.z - Math.sin(p.yaw) * 2.6 * sign,
          })
        const spots = [offset(-1), offset(1)]
        const exit = spots.find((q) => this.legal(q, 'Walk') && !wet(q)) ?? (car ? this.freePoint(p) : spots[0])
        this.land(exit, p.yaw)
        return
      }
      default:
        return
    }
    this.speed = this.vx = this.vz = 0
    this.board()
  }
  private board() {
    const v =
      this.mode === 'Ferry'
        ? this.ferry
        : this.mode === 'Tram'
          ? this.tram
          : this.mode === 'Taxi'
            ? this.taxi
            : this.boat
    this.player = { x: v.x, z: v.z, yaw: v.yaw }
  }
  tick(c: Command) {
    const dt = step,
      p = this.player
    this.time += dt
    if (this.mode === 'Ferry' || this.mode === 'Tram') {
      this.board()
      return
    }
    if (this.mode !== 'Walk') {
      const boat = this.mode === 'Motorboat',
        braking = this.speed * c.forward < 0
      if (Math.abs(c.forward) > 0.08)
        this.speed = toward(
          this.speed,
          c.forward * (c.forward < 0 ? 6 : boat ? 14 : 23),
          dt * (braking ? 16 : boat ? 5 : 8),
        )
      else this.speed = toward(this.speed, 0, (boat ? 1.3 : 2.7) * dt)
      const v = this.mode === 'Taxi' ? this.taxi : this.boat
      v.yaw -=
        (c.right * dt * (boat ? 1.16 : 1.75) * clamp(this.speed / 3, -1, 1)) /
        (1 + Math.abs(this.speed) * 0.024)
      const h = forward(v.yaw),
        nx = v.x + h.x * this.speed * dt,
        nz = v.z + h.z * this.speed * dt
      if (this.legal({ x: nx, z: nz }, this.mode)) {
        v.x = nx
        v.z = nz
      } else this.speed *= -0.18
      this.board()
      return
    }
    const h = forward(c.yaw),
      len = Math.max(1, Math.hypot(c.forward, c.right))
    const rate = (this.swim ? (c.sprint ? 4 : 2.3) : c.sprint ? 8.2 : 4.1) / len
    const accel = dt * (this.swim ? 7 : 28)
    this.vx = toward(this.vx, rate * (c.forward * h.x - c.right * h.z), accel)
    this.vz = toward(this.vz, rate * (c.forward * h.z + c.right * h.x), accel)
    const old = { ...p }
    this.walkTo(p, p.x + this.vx * dt, p.z + this.vz * dt)
    this.speed = distance(p, old) / dt
    if (this.speed > 0.1) p.yaw += shortest(Math.atan2(this.vx, this.vz) - p.yaw) * dt * 13
    const f = forward(p.yaw),
      mate = this.partner
    const x = p.x - 0.65 * f.x - 1.18 * f.z,
      z = p.z - 0.65 * f.z + 1.18 * f.x
    const gap = Math.hypot(x - mate.x, z - mate.z),
      a = Math.atan2(x - mate.x, z - mate.z)
    this.partnerSpeed = gap < 0.13 ? 0 : Math.min(9, gap * 4)
    mate.yaw += shortest((gap > 1 ? a : p.yaw) - mate.yaw) * dt * 8
    this.walkTo(
      mate,
      mate.x + Math.sin(a) * this.partnerSpeed * dt,
      mate.z + Math.cos(a) * this.partnerSpeed * dt,
    )
    if (distance(p, mate) > 7) Object.assign(mate, this.freePoint({ x, z }))
  }
}
