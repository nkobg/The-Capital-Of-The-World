/**
 * Original procedural Istanbul cast. Metres, Y-up, forward +Z.
 * No textures, network access, lights, shadows, movement or scene side effects.
 * Color strings are interpreted by THREE.Color (sRGB CSS inputs -> linear colors).
 */
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type V = [number, number, number]
const ivory = '#e9dfc8',
  ink = '#202c32',
  brass = '#bf9553'
const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.05 })
const enamel = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.22 })
const glass = '#365860'
class Batch {
  private geometries: T.BufferGeometry[] = []
  private marks: number[] = []
  private count = 0
  add(
    g: T.BufferGeometry,
    color: string,
    pos: V = [0, 0, 0],
    scale: V = [1, 1, 1],
    rot: V = [0, 0, 0],
    coat = false,
  ): void {
    let geometry = g.index ? g.toNonIndexed() : g
    if (geometry !== g) g.dispose()
    geometry.deleteAttribute('uv')
    const matrix = new T.Matrix4().compose(
      new T.Vector3(...pos),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(...scale),
    )
    geometry.applyMatrix4(matrix)
    const n = geometry.getAttribute('position').count
    const c = new T.Color(color),
      colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      c.toArray(colors, i * 3)
      if (coat) this.marks.push(this.count + i)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.count += n
    this.geometries.push(geometry)
  }
  ell(c: string, p: V, s: V, coat = false): void {
    this.add(new T.SphereGeometry(1, 12, 8), c, p, s, [0, 0, 0], coat)
  }
  box(c: string, p: V, s: V, rot: V = [0, 0, 0], coat = false): void {
    this.add(new T.BoxGeometry(1, 1, 1), c, p, s, rot, coat)
  }
  tube(c: string, a: V, b: V, r: number, r2 = r, coat = false): void {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      d = end.clone().sub(start)
    const g = new T.CylinderGeometry(r2, r, d.length(), 10, 1)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
    this.add(g, c, start.add(end).multiplyScalar(0.5).toArray() as V, [1, 1, 1], [0, 0, 0], coat)
  }
  ring(c: string, p: V, r: number, t: number, rot: V = [0, 0, 0]): void {
    this.add(new T.TorusGeometry(r, t, 6, 24), c, p, [1, 1, 1], rot)
  }
  mesh(parent: T.Group, material = enamel): { mesh: T.Mesh; tint: (c: string) => void } {
    const merged = mergeGeometries(this.geometries, false)
    if (!merged) throw new Error('Actor geometry merge failed')
    for (const g of this.geometries) g.dispose()
    const mesh = new T.Mesh(merged, material)
    parent.add(mesh)
    const marks = this.marks
    return {
      mesh,
      tint: (color: string) => {
        const c = new T.Color(color)
        const attr = merged.getAttribute('color')
        for (const i of marks) attr.setXYZ(i, c.r, c.g, c.b)
        attr.needsUpdate = true
      },
    }
  }
}
function pivot(parent: T.Group, p: V): T.Group {
  const g = new T.Group()
  g.position.set(...p)
  parent.add(g)
  return g
}
function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n))
}

export function person(style: number): {
  root: T.Group
  animate: (time: number, speed: number) => void
  recolor: (coat: string) => void
  sit: (seated: boolean) => void
} {
  const female = style === 1 || (style > 1 && style % 3 === 0),
    hero = style < 2
  const palette = ['#263e57', '#a92f39', '#6a725e', '#aa7854', '#4e6670', '#746271']
  let coat = palette[Math.abs(Math.floor(style)) % palette.length]!
  const skin = ['#c78e6c', '#d4a080', '#a57154', '#deb495'][Math.abs(Math.floor(style)) % 4]!
  const hair = style % 4 === 3 ? '#5a3f2e' : '#262222',
    denim = female ? '#2e333d' : '#2e4356'
  const root = new T.Group()
  root.name = style === 0 ? 'Deniz' : style === 1 ? 'Leyla' : `Istanbul pedestrian ${style}`
  root.scale.setScalar(1.05)
  const hips = pivot(root, [0, 0.859, 0]),
    torso = pivot(hips, [0, 0, 0])
  const b = new Batch(),
    tint: Array<(c: string) => void> = []
  // Shaped trouser seat, fitted jacket, collar, waist and layered hems.
  b.ell(denim, [0, 0.01, 0], [0.175, 0.14, 0.115])
  b.ell(coat, [0, 0.285, 0], [female ? 0.177 : 0.205, 0.267, 0.118], true)
  b.ell(coat, [0, 0.105, 0.003], [female ? 0.155 : 0.185, 0.115, 0.118], true)
  b.tube(coat, [-0.17, 0.44, 0], [0.17, 0.44, 0], 0.077, 0.077, true)
  b.ell(coat, [0, 0.4, 0], [0.227, 0.101, 0.106], true)
  b.box('#d5c7ab', [0, 0.32, 0.111], [0.085, 0.25, 0.015])
  for (const s of [-1, 1]) {
    b.box(coat, [s * 0.065, 0.392, 0.115], [0.062, 0.155, 0.024], [0, 0, s * -0.25], true)
    b.tube('#a89d8b', [s * 0.012, 0.14, 0.125], [s * 0.012, 0.42, 0.125], 0.003)
    b.box(coat, [s * 0.116, 0.245, 0.109], [0.077, 0.083, 0.021], [0, 0, s * -0.06], true)
    b.tube('#75818a', [s * 0.082, 0.285, 0.125], [s * 0.153, 0.285, 0.12], 0.002)
  }
  for (let y = 0.17; y < 0.4; y += 0.064) b.ell(brass, [0, y, 0.129], [0.006, 0.006, 0.004])
  b.tube(skin, [0, 0.48, 0], [0, 0.555, 0], 0.052)
  // Sculpted face with jaw, cheekbones, nose, brows, ears and eyes.
  b.ell(skin, [0, 0.66, 0.013], [0.104, 0.14, 0.094])
  b.ell(skin, [0, 0.59, 0.035], [0.074, 0.067, 0.075])
  b.ell(skin, [0, 0.645, 0.109], [0.024, 0.037, 0.028])
  b.ell('#ac6d59', [0, 0.592, 0.102], [0.031, 0.006, 0.004])
  for (const s of [-1, 1]) {
    b.ell(skin, [s * 0.105, 0.65, 0], [0.022, 0.037, 0.022])
    b.ell('#a56e59', [s * 0.115, 0.65, 0.008], [0.007, 0.019, 0.01])
    b.ell('#f3e7d4', [s * 0.041, 0.68, 0.091], [0.022, 0.01, 0.007])
    b.ell('#3b3026', [s * 0.041, 0.68, 0.098], [0.009, 0.01, 0.004])
    b.tube(hair, [s * 0.023, 0.701, 0.092], [s * 0.063, 0.699, 0.085], 0.006)
  }
  b.ell(hair, [0, 0.733, -0.012], [0.113, 0.091, 0.109])
  b.ell(hair, [0, 0.682, -0.055], [0.106, 0.102, 0.073])
  for (let strand = 0; strand < 7; strand++) {
    const a = (strand - 3) * 0.024
    b.ell(strand % 2 ? '#32282a' : hair, [a, 0.727 - 0.44 * Math.abs(a), -0.066], [0.039, 0.062, 0.053])
  }
  b.tube(coat, [0, 0.455, 0], [0, 0.522, 0], 0.109, 0.084, true)
  b.ell(hair, [-0.05, 0.715, 0.057], [0.063, 0.036, 0.058])
  b.ell(hair, [0.074, 0.709, -0.006], [0.037, 0.06, 0.074])
  if (female) {
    b.ell(hair, [0, 0.625, -0.068], [0.112, 0.155, 0.064])
    for (const s of [-1, 1]) b.ell(hair, [s * 0.089, 0.608, -0.03], [0.036, 0.13, 0.048])
    for (let i = -3; i <= 3; i++) b.tube('#4a3029', [i * 0.025, 0.73, -0.085], [i * 0.023, 0.51, -0.085], 0.004)
    b.ell(brass, [0.117, 0.62, 0.005], [0.012, 0.018, 0.006])
    b.ell(brass, [-0.117, 0.62, 0.005], [0.012, 0.018, 0.006])
    // Shoulder bag and broad diagonal leather strap, visible from either side.
    b.ell('#6a3e2f', [0.21, 0.1, -0.023], [0.083, 0.112, 0.053])
    b.box('#784835', [0.21, 0.151, -0.07], [0.143, 0.07, 0.025])
    b.ell(brass, [0.21, 0.128, -0.086], [0.012, 0.018, 0.005])
    b.tube('#85563c', [-0.14, 0.47, -0.13], [0.17, 0.08, -0.135], 0.016)
    b.tube('#85563c', [-0.14, 0.47, 0.13], [0.17, 0.08, 0.135], 0.014)
  } else {
    // Warm worn tan backpack with piping, lid, zipped pocket and shoulder straps.
    b.ell('#a97543', [0, 0.27, -0.177], [0.146, 0.183, 0.073])
    b.ell('#bd8e58', [0, 0.4, -0.182], [0.148, 0.06, 0.074])
    b.box('#9b693e', [0, 0.205, -0.245], [0.21, 0.1, 0.027])
    b.tube('#d3ac76', [-0.1, 0.25, -0.263], [0.1, 0.25, -0.263], 0.004)
    for (const s of [-1, 1]) {
      b.tube('#b78c57', [s * 0.104, 0.455, -0.13], [s * 0.14, 0.06, -0.12], 0.017)
      b.tube('#bb915d', [s * 0.104, 0.46, 0.07], [s * 0.137, 0.08, 0.1], 0.015)
      b.box(brass, [s * 0.135, 0.19, 0.113], [0.025, 0.032, 0.008])
    }
    b.tube('#704b32', [-0.047, 0.459, -0.183], [0.047, 0.459, -0.183], 0.012)
  }
  tint.push(b.mesh(torso, fabric).tint)
  const upperLegs: T.Group[] = [],
    lowerLegs: T.Group[] = [],
    upperArms: T.Group[] = [],
    lowerArms: T.Group[] = []
  for (const s of [-1, 1]) {
    const leg = pivot(hips, [s * 0.095, -0.025, 0])
    upperLegs.push(leg)
    const lb = new Batch()
    lb.tube(denim, [0, 0, 0], [0, -0.405, 0.01], female ? 0.073 : 0.081, 0.061)
    lb.ell(denim, [0, -0.04, 0], [0.081, 0.11, 0.082])
    const lower = hero ? pivot(leg, [0, -0.405, 0.01]) : leg
    lowerLegs.push(lower)
    const shin = hero ? new Batch() : lb,
      off = hero ? 0 : -0.405
    shin.tube(denim, [0, off, hero ? 0 : 0.01], [0, off - 0.33, 0], 0.06, 0.044)
    shin.box('#8c8d88', [0, off - 0.327, 0], [0.093, 0.035, 0.095])
    shin.ell(female ? '#51392f' : '#e1dac7', [0, off - 0.365, 0.045], [0.068, 0.064, 0.14])
    shin.box('#45423b', [0, off - 0.407, 0.046], [0.132, 0.025, 0.245])
    shin.tube('#c2bcae', [-0.035, off - 0.33, 0.08], [0.035, off - 0.33, 0.08], 0.004)
    lb.mesh(leg, fabric)
    if (hero) shin.mesh(lower, fabric)
    const arm = pivot(torso, [s * 0.215, 0.433, 0])
    upperArms.push(arm)
    const ab = new Batch()
    ab.ell(coat, [s * 0.006, -0.04, 0], [0.075, 0.093, 0.081], true)
    ab.tube(coat, [0, -0.025, 0], [s * 0.015, -0.245, 0.012], 0.067, 0.052, true)
    const fore = hero ? pivot(arm, [s * 0.015, -0.245, 0.012]) : arm
    lowerArms.push(fore)
    const fb = hero ? new Batch() : ab,
      dy = hero ? 0 : -0.245
    fb.tube(coat, [0, dy, 0], [0, dy - 0.225, 0.033], 0.052, 0.04, true)
    fb.tube('#b5a38c', [0, dy - 0.217, 0.031], [0, dy - 0.24, 0.035], 0.042)
    fb.ell(skin, [0, dy - 0.277, 0.04], [0.04, 0.062, 0.031])
    fb.ell(skin, [-s * 0.032, dy - 0.26, 0.061], [0.015, 0.028, 0.018])
    tint.push(ab.mesh(arm, fabric).tint)
    if (hero) tint.push(fb.mesh(fore, fabric).tint)
    arm.rotation.z = s * 0.055
  }
  return {
    root,
    sit: (seated: boolean) => {
      for (let i = 0; i < 2; i++) {
        if (seated) {
          upperLegs[i]!.rotation.x = -1.42
          lowerLegs[i]!.rotation.x = 1.4
          upperArms[i]!.rotation.x = -0.59
          lowerArms[i]!.rotation.x = -0.8
        }
      }
    },
    recolor: (color: string) => {
      coat = color
      for (const f of tint) f(coat)
    },
    animate: (time: number, speed: number) => {
      const v = clamp(Math.abs(Number.isFinite(speed) ? speed : 0), 0, 8),
        walk = clamp(v / 0.75, 0, 1),
        run = clamp((v - 2) / 3, 0, 1)
      const phase = time * (hero ? 9.7 : 5.6),
        stride = (0.44 + run * 0.37) * walk
      hips.position.y =
        0.859 + Math.abs(Math.sin(phase)) * (0.022 + run * 0.045) * walk + Math.sin(time * 1.8) * 0.003
      torso.rotation.set(
        0.035 * walk + run * 0.11,
        Math.sin(phase) * 0.055 * walk,
        Math.cos(phase) * 0.018 * walk,
      )
      for (let i = 0; i < 2; i++) {
        const p = phase + i * Math.PI,
          swing = Math.sin(p)
        upperLegs[i]!.rotation.x = swing * stride
        if (hero) lowerLegs[i]!.rotation.x = Math.max(0, -Math.cos(p)) * (0.35 + run * 0.9) * walk
        upperArms[i]!.rotation.x = -swing * stride * 0.75
        if (hero) lowerArms[i]!.rotation.x = -0.16 - run * 0.8 - Math.max(0, swing) * 0.15 * walk
      }
    },
  }
}

export function cat(style: number): { root: T.Group; animate: (time: number, speed: number) => void } {
  const root = new T.Group()
  root.name = 'Istanbul street cat'
  const body = pivot(root, [0, 0.27, 0]),
    b = new Batch(),
    ginger = style % 2 === 0
  const fur = ginger ? '#c88848' : '#85827b',
    stripe = ginger ? '#865632' : '#454747',
    white = '#e8dfcc'
  b.ell(fur, [0, 0, 0], [0.105, 0.13, 0.235])
  b.ell(white, [0, -0.035, 0.16], [0.085, 0.09, 0.09])
  b.ell(fur, [0, 0.125, 0.225], [0.11, 0.105, 0.095])
  for (const s of [-1, 1]) {
    b.add(new T.ConeGeometry(0.055, 0.12, 3), fur, [s * 0.072, 0.233, 0.216], [1, 1, 0.6], [0, 0, -s * 0.15])
    b.add(new T.ConeGeometry(0.035, 0.071, 3), '#bf8a81', [s * 0.072, 0.234, 0.24], [1, 1, 0.4])
    b.ell('#b5be70', [s * 0.05, 0.147, 0.304], [0.024, 0.018, 0.006])
    b.ell('#24342c', [s * 0.05, 0.147, 0.31], [0.004, 0.014, 0.003])
    b.ell(white, [s * 0.028, 0.098, 0.309], [0.04, 0.026, 0.024])
    for (let i = 0; i < 3; i++)
      b.tube(white, [s * 0.04, 0.1, 0.326], [s * 0.15, 0.095 + i * 0.015, 0.305 - i * 0.015], 0.0014)
    for (let i = 0; i < 4; i++) b.ell(stripe, [s * 0.096, 0.025, -0.145 + i * 0.085], [0.012, 0.065, 0.018])
  }
  b.ell('#b87976', [0, 0.114, 0.338], [0.013, 0.009, 0.006])
  for (let i = -1; i <= 1; i++) b.tube(stripe, [i * 0.024, 0.212, 0.245], [i * 0.025, 0.18, 0.298], 0.006)
  b.mesh(body, fabric)
  const legs: T.Group[] = []
  for (const z of [-0.145, 0.15])
    for (const s of [-1, 1]) {
      const g = pivot(body, [s * 0.069, -0.045, z]),
        q = new Batch()
      q.tube(fur, [0, 0, 0], [0, -0.17, 0], 0.034, 0.023)
      q.ell(white, [0, -0.2, 0.025], [0.033, 0.031, 0.055])
      q.mesh(g, fabric)
      legs.push(g)
    }
  const tail = pivot(body, [0, 0.035, -0.2]),
    t = new Batch()
  t.tube(fur, [0, 0, 0], [0, 0.17, -0.13], 0.026, 0.02)
  t.tube(fur, [0, 0.17, -0.13], [0.025, 0.29, -0.11], 0.02, 0.014)
  t.ell(stripe, [0.025, 0.29, -0.11], [0.017, 0.025, 0.017])
  t.mesh(tail, fabric)
  return {
    root,
    animate: (time, speed) => {
      const v = clamp(Math.abs(speed), 0, 4)
      body.position.y = 0.27 + Math.sin(time * 9) * 0.01 * Math.min(v, 1)
      legs.forEach(
        (leg, i) =>
          (leg.rotation.x = Math.sin(time * (7 + v) + [0, Math.PI, Math.PI, 0][i]!) * Math.min(v, 0.8)),
      )
      tail.rotation.z = Math.sin(time * 1.4) * 0.22
      tail.rotation.y = Math.sin(time * 0.8) * 0.15
    },
  }
}

// Hull cross sections: elliptical stern, flared shoulder, pointed bow. Waterline y=0.
function hull(b: Batch, color: string, width: number, length: number, height: number): void {
  const shape = new T.Shape()
  shape.moveTo(0, length / 2)
  shape.bezierCurveTo(-width * 0.33, length * 0.38, -width * 0.5, length * 0.18, -width * 0.5, -length * 0.25)
  shape.quadraticCurveTo(-width * 0.5, -length * 0.5, 0, -length * 0.5)
  shape.quadraticCurveTo(width * 0.5, -length * 0.5, width * 0.5, -length * 0.25)
  shape.bezierCurveTo(width * 0.5, length * 0.18, width * 0.33, length * 0.38, 0, length / 2)
  const geo = new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: width * 0.025,
    bevelThickness: 0.08,
    curveSegments: 12,
  })
  // Extrusion along local Z -> world Y; shape Y -> world forward Z.
  geo.rotateX(Math.PI / 2)
  geo.translate(0, height - 0.08, 0)
  b.add(geo, color)
}
function wheels(b: Batch, width: number, zs: number[], r: number): void {
  for (const z of zs)
    for (const s of [-1, 1]) {
      b.add(
        new T.CylinderGeometry(r, r, 0.17, 20),
        '#24282a',
        [(s * width) / 2, r, z],
        [1, 1, 1],
        [0, 0, Math.PI / 2],
      )
      b.add(
        new T.CylinderGeometry(r * 0.61, r * 0.61, 0.176, 16),
        '#bbb9ad',
        [s * (width / 2 + 0.01), r, z],
        [1, 1, 1],
        [0, 0, Math.PI / 2],
      )
      b.add(
        new T.CylinderGeometry(r * 0.2, r * 0.2, 0.18, 12),
        ink,
        [s * (width / 2 + 0.02), r, z],
        [1, 1, 1],
        [0, 0, Math.PI / 2],
      )
    }
}
// Tiny original stroke alphabet, solid geometry rather than canvas textures.
const glyph: Record<string, number[][]> = {
  T: [
    [0, 1, 1, 1],
    [0.5, 1, 0.5, 0],
  ],
  A: [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
    [0.22, 0.42, 0.78, 0.42],
  ],
  K: [
    [0, 0, 0, 1],
    [0, 0.45, 1, 1],
    [0, 0.45, 1, 0],
  ],
  S: [
    [1, 1, 0, 1],
    [0, 1, 0, 0.5],
    [0, 0.5, 1, 0.5],
    [1, 0.5, 1, 0],
    [1, 0, 0, 0],
  ],
  İ: [
    [0.5, 0, 0.5, 0.8],
    [0.5, 0.97, 0.5, 1],
  ],
  '1': [
    [0.35, 0.8, 0.5, 1],
    [0.5, 1, 0.5, 0],
  ],
  '0': [
    [0, 0, 0, 1],
    [0, 1, 1, 1],
    [1, 1, 1, 0],
    [1, 0, 0, 0],
  ],
}
function letters(b: Batch, text: string, color: string, origin: V, height: number): void {
  const w = height * 0.62,
    total = text.length * w * 1.3
  ;[...text].forEach((c, i) => {
    for (const a of glyph[c] ?? [])
      b.tube(
        color,
        [origin[0] - total / 2 + i * w * 1.3 + a[0]! * w, origin[1] + a[1]! * height, origin[2]],
        [origin[0] - total / 2 + i * w * 1.3 + a[2]! * w, origin[1] + a[3]! * height, origin[2]],
        height * 0.055,
      )
  })
}
export function taxi(paint?: string): T.Group {
  const root = new T.Group()
  root.name = 'Istanbul yellow taksi'
  const b = new Batch(),
    yellow = paint ?? '#f5b924'
  b.box(yellow, [0, 0.62, 0], [1.79, 0.49, 4.23])
  b.ell(yellow, [0, 0.79, 1.2], [0.89, 0.18, 0.98])
  b.ell(yellow, [0, 0.78, -1.65], [0.88, 0.16, 0.49])
  b.box(yellow, [0, 0.95, -0.15], [1.59, 0.17, 2.25])
  b.box(glass, [0, 1.2, -0.16], [1.55, 0.41, 2.05])
  b.box(yellow, [0, 1.46, -0.23], [1.57, 0.1, 1.76])
  b.box(glass, [0, 1.15, 0.94], [1.48, 0.48, 0.035], [-0.4, 0, 0])
  b.box(glass, [0, 1.14, -1.27], [1.46, 0.42, 0.035], [0.4, 0, 0])
  for (const s of [-1, 1]) {
    for (const z of [-1.22, -0.12, 0.9]) b.tube(yellow, [s * 0.799, 0.92, z], [s * 0.76, 1.45, z * 0.83], 0.033)
    b.tube('#343a36', [s * 0.906, 0.76, -1.95], [s * 0.906, 0.76, 1.75], 0.024)
    for (const z of [-0.6, 0.55]) b.box('#d6c8a0', [s * 0.909, 0.88, z], [0.018, 0.038, 0.17])
    b.ell(yellow, [s * 0.958, 1.05, 0.75], [0.1, 0.069, 0.145])
    b.box('#efead4', [s * 0.61, 0.71, 2.133], [0.43, 0.135, 0.028])
    b.box('#ad3c29', [s * 0.64, 0.7, -2.133], [0.4, 0.14, 0.028])
    for (const z of [-1.35, 1.35]) b.ell(yellow, [s * 0.86, 0.56, z], [0.07, 0.3, 0.46])
  }
  b.box('#3d4441', [0, 0.5, 2.135], [1.58, 0.12, 0.05])
  b.box('#3d4441', [0, 0.49, -2.135], [1.55, 0.1, 0.05])
  b.box(ink, [0, 0.68, 2.14], [0.57, 0.16, 0.03])
  b.box(ivory, [0, 0.52, 2.17], [0.37, 0.07, 0.02])
  if (!paint) {
    b.box(yellow, [0, 1.58, -0.16], [0.57, 0.18, 0.26])
    letters(b, 'TAKSİ', ink, [0, 1.53, -0.021], 0.095)
  }
  wheels(b, 1.69, [-1.35, 1.35], 0.31)
  b.mesh(root)
  return root
}
function flag(b: Batch, p: V, size: number): void {
  b.tube(ivory, p, [p[0], p[1] + size * 1.8, p[2]], 0.018)
  const cx = p[0] + size * 0.43,
    cy = p[1] + size * 1.34,
    z = p[2]
  b.box('#bb3435', [cx, cy, z], [size * 0.85, size * 0.53, 0.015])
  // Crescent opening points +X. Red inset cuts the white disk visually.
  b.add(new T.CircleGeometry(size * 0.16, 24), ivory, [cx - size * 0.1, cy, z + 0.012])
  b.add(new T.CircleGeometry(size * 0.132, 24), '#bb3435', [cx - size * 0.055, cy + size * 0.015, z + 0.017])
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      r = size * (i % 2 ? 0.035 : 0.084),
      x = Math.cos(a) * r,
      y = Math.sin(a) * r
    if (i === 0) star.moveTo(x, y)
    else star.lineTo(x, y)
  }
  star.closePath()
  b.add(new T.ShapeGeometry(star), ivory, [cx + size * 0.15, cy, z + 0.02])
  // Repeat on reverse, because the flag is viewed from both shores.
  b.add(
    new T.CircleGeometry(size * 0.16, 24),
    ivory,
    [cx - size * 0.1, cy, z - 0.012],
    [1, 1, 1],
    [0, Math.PI, 0],
  )
  b.add(
    new T.CircleGeometry(size * 0.132, 24),
    '#bb3435',
    [cx - size * 0.055, cy + size * 0.015, z - 0.017],
    [1, 1, 1],
    [0, Math.PI, 0],
  )
  b.add(new T.ShapeGeometry(star), ivory, [cx + size * 0.15, cy, z - 0.02], [1, 1, 1], [0, Math.PI, 0])
}
function rails(b: Batch, width: number, z0: number, z1: number, y: number, step: number): void {
  for (const s of [-1, 1]) {
    for (let z = z0; z <= z1; z += step)
      b.tube(ivory, [(s * width) / 2, y, z], [(s * width) / 2, y + 0.65, z], 0.025)
    for (const h of [0.28, 0.65])
      b.tube(ivory, [(s * width) / 2, y + h, z0], [(s * width) / 2, y + h, z1], 0.025)
  }
}
export function ferry(): T.Group {
  const root = new T.Group()
  root.name = 'Bosphorus passenger ferry'
  const b = new Batch()
  hull(b, '#29383c', 5.65, 22.6, 0.84)
  hull(b, ivory, 5.7, 22.7, 0.2)
  b.box(ivory, [0, 1.45, -0.25], [4.9, 1.65, 16.5])
  b.box('#55594d', [0, 0.97, -0.15], [5.5, 0.12, 20.6])
  b.box(ivory, [0, 2.42, -0.4], [5.62, 0.2, 18.6])
  b.box(ivory, [0, 3.05, -0.6], [4.3, 1.1, 13.3])
  b.box(ivory, [0, 3.69, -0.7], [4.9, 0.18, 14.3])
  // Dense framed windows make the ferry recognizably human-scale.
  for (const s of [-1, 1]) {
    for (let z = -7.3; z < 7.6; z += 1.04) {
      b.box(glass, [s * 2.46, 1.72, z], [0.025, 0.82, 0.72])
      b.box(brass, [s * 2.48, 1.26, z], [0.03, 0.06, 0.78])
    }
    for (let z = -6; z < 5.5; z += 1.04) b.box(glass, [s * 2.16, 3.04, z], [0.025, 0.67, 0.74])
    for (const z of [-6, -1, 4]) {
      b.ring('#df653b', [s * 2.83, 2.93, z], 0.26, 0.065, [0, Math.PI / 2, 0])
      for (const dy of [-0.23, 0.23]) b.box(ivory, [s * 2.835, 2.93 + dy, z], [0.13, 0.1, 0.12])
    }
    b.tube(brass, [s * 2.66, 0.68, -9], [s * 2.66, 0.68, 8.1], 0.055)
    for (const z of [-5.8, -3.5, 3.4]) b.box('#906d43', [s * 1.65, 2.68, z], [0.65, 0.09, 1.55])
  }
  b.box(ivory, [0, 4.05, 4.8], [3.7, 0.88, 2.3])
  b.box(glass, [0, 4.12, 5.965], [3.38, 0.51, 0.035])
  b.box(ivory, [0, 4.55, 4.8], [4.05, 0.14, 2.65])
  for (const s of [-1, 1]) b.box(glass, [s * 1.86, 4.1, 4.8], [0.03, 0.52, 1.8])
  // Ochre funnel, black cap, vents, mast and rigging.
  b.add(new T.CylinderGeometry(0.58, 0.7, 2.1, 20), '#d1a148', [0, 4.65, -1.75])
  b.add(new T.CylinderGeometry(0.61, 0.61, 0.42, 20), ink, [0, 5.59, -1.75])
  for (let i = 0; i < 5; i++) b.box(ink, [-0.37 + i * 0.18, 4.4, -2.36], [0.06, 0.56, 0.025])
  b.tube(ivory, [0, 4.6, 4.2], [0, 6.55, 4.2], 0.065, 0.035)
  b.tube(ivory, [-1.7, 5.65, 4.2], [1.7, 5.65, 4.2], 0.035)
  for (const s of [-1, 1]) b.tube('#7a7b6c', [s * 1.7, 3.8, 3], [0, 6.45, 4.2], 0.012)
  rails(b, 5.45, -9.1, 8.6, 2.53, 0.95)
  rails(b, 4.65, -7.4, 5.8, 3.79, 1)
  for (const z of [-8, 8]) b.tube(ink, [-1.4, 1.15, z], [1.4, 1.15, z], 0.08)
  flag(b, [0, 1.08, -10.3], 0.88)
  b.mesh(root)
  return root
}
export function tram(): T.Group {
  const root = new T.Group()
  root.name = 'Nostalgic Istanbul tram'
  const b = new Batch(),
    red = '#a83830'
  b.box('#353d39', [0, 0.48, 0], [2.25, 0.3, 8.4])
  b.box(red, [0, 1.18, 0], [2.48, 1.2, 8.55])
  b.box('#decab0', [0, 2.17, 0], [2.42, 1.15, 8.24])
  b.box(red, [0, 2.8, 0], [2.56, 0.15, 8.7])
  b.ell('#665a47', [0, 2.93, 0], [1.3, 0.23, 4.44])
  for (const s of [-1, 1]) {
    for (let z = -3.5; z <= 3.5; z += 1) {
      b.box(glass, [s * 1.222, 2.18, z], [0.025, 0.85, 0.74])
      b.box(brass, [s * 1.24, 1.7, z], [0.03, 0.055, 0.85])
      b.box(red, [s * 1.251, 1.11, z], [0.04, 0.65, 0.82])
    }
    b.tube(brass, [s * 1.27, 1.57, -4.16], [s * 1.27, 1.57, 4.16], 0.025)
    for (const z of [-3.8, 3.8]) b.tube(brass, [s * 0.89, 0.58, z], [s * 0.89, 2.58, z], 0.027)
  }
  for (const s of [-1, 1]) {
    const z = s * 4.29
    for (const x of [-0.76, 0, 0.76]) b.box(glass, [x, 2.16, z], [0.62, 0.86, 0.025])
    b.box('#e6d9b7', [0, 2.65, z + s * 0.02], [1.55, 0.18, 0.025])
    b.add(
      new T.CylinderGeometry(0.14, 0.14, 0.055, 16),
      ivory,
      [0, 1.25, z + s * 0.04],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    )
    b.box('#2f3b37', [0, 0.7, z + s * 0.08], [2.15, 0.17, 0.1])
    b.box('#6b6556', [0, 0.48, z + s * 0.12], [1.5, 0.12, 0.2])
    b.box('#dcc8a6', [0, 0.98, z + s * 0.03], [0.35, 0.1, 0.025])
  }
  letters(b, '10', ink, [0, 2.59, 4.335], 0.12)
  wheels(b, 2.05, [-2.7, 2.7], 0.37)
  // Diamond pantograph, delicate enough to read against the sunset.
  for (const s of [-1, 1]) {
    b.tube(ink, [s * 0.49, 3.11, -1.1], [s * 0.49, 3.85, 0], 0.035)
    b.tube(ink, [s * 0.49, 3.85, 0], [s * 0.49, 4.42, -1.1], 0.035)
  }
  b.tube(ink, [-0.8, 4.42, -1.1], [0.8, 4.42, -1.1], 0.045)
  b.mesh(root)
  return root
}
export function launch(): T.Group {
  const root = new T.Group()
  root.name = 'Bosphorus private launch'
  const b = new Batch()
  hull(b, '#dedbcb', 1.84, 4.83, 0.48)
  hull(b, '#365960', 1.89, 4.89, 0.13)
  b.box('#ae8859', [0, 0.55, -0.45], [1.6, 0.08, 2.9])
  b.ell(ivory, [0, 0.59, 1.35], [0.75, 0.16, 1.0])
  b.box(ink, [0, 0.73, 0.13], [1.58, 0.27, 0.13])
  b.box(glass, [0, 1.03, 0.28], [1.56, 0.52, 0.035], [-0.27, 0, 0])
  b.tube('#b8b9ab', [-0.8, 0.8, 0.35], [-0.73, 1.3, 0.2], 0.018)
  b.tube('#b8b9ab', [0.8, 0.8, 0.35], [0.73, 1.3, 0.2], 0.018)
  b.tube('#b8b9ab', [-0.73, 1.3, 0.2], [0.73, 1.3, 0.2], 0.018)
  for (const s of [-1, 1]) {
    b.box(ivory, [s * 0.45, 0.72, -0.45], [0.54, 0.22, 0.64])
    b.box('#c7b496', [s * 0.45, 0.95, -0.69], [0.54, 0.37, 0.15])
    b.tube('#c6c5b6', [s * 0.73, 0.64, 0.95], [s * 0.45, 0.85, 2.02], 0.019)
    b.tube('#c6c5b6', [s * 0.45, 0.85, 2.02], [0, 0.85, 2.31], 0.019)
    for (const z of [-1.65, -0.55]) b.ell('#353d3c', [s * 0.96, 0.4, z], [0.065, 0.14, 0.1])
  }
  b.box(ivory, [0, 0.65, -1.65], [1.5, 0.19, 0.6])
  b.box('#b5a48a', [0, 0.79, -1.7], [1.47, 0.12, 0.55])
  b.box(ink, [0, 0.22, -2.35], [0.49, 0.67, 0.26])
  b.ell('#343d40', [0, 0.62, -2.24], [0.27, 0.21, 0.28])
  flag(b, [0.67, 0.63, -1.99], 0.4)
  b.mesh(root)
  return root
}
