import * as T from 'three'

/** Static, clean-room waterfront dressing. Call once per scene, after ground creation.
 * No lights, animation loop, assets, ground, docks, buildings or global renderer changes.
 * Geometry/materials belong to the named group; dispose them if unloading the world.
 */
export const obstacles: { x: number; z: number; w: number; d: number }[] = []

type Batch = { p: number[]; n: number[]; c: number[]; uv: number[] }
const ground = (z: number): number => Math.max(0, -30 - z) * 0.135

export function createQuay(scene: T.Scene): void {
  if (scene.getObjectByName('istanbul-quay')) return
  obstacles.length = 0
  const root = new T.Group()
  root.name = 'istanbul-quay'
  const bins: Batch[] = Array.from({ length: 5 }, () => ({ p: [], n: [], c: [], uv: [] }))
  const matrix = new T.Matrix4()
  const quat = new T.Quaternion()
  const col = new T.Color()
  let seed = 5311
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const iron = '#283c3a',
    bronze = '#967746',
    wood = '#8f5b36'
  const cream = '#e6d4ae',
    red = '#b72d28',
    stone = '#bcaa8a'
  const add = (
    geometry: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    bin = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    quat.setFromEuler(new T.Euler(rx, ry, rz))
    matrix.compose(new T.Vector3(x, y, z), quat, new T.Vector3(sx, sy, sz))
    g.applyMatrix4(matrix)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv')
    col.set(color)
    const b = bins[bin]!
    for (let i = 0; i < p.count; i++) {
      b.p.push(p.getX(i), p.getY(i), p.getZ(i))
      b.n.push(n.getX(i), n.getY(i), n.getZ(i))
      b.c.push(col.r, col.g, col.b)
      b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
    }
    g.dispose()
  }
  const boxG = new T.BoxGeometry(1, 1, 1)
  const cylG = new T.CylinderGeometry(1, 1, 1, 8)
  const orbG = new T.IcosahedronGeometry(1, 1)
  const sesameG = new T.IcosahedronGeometry(1, 0)
  const lanternRoofG = new T.ConeGeometry(0.25, 0.22, 4)
  const ringG = new T.TorusGeometry(1, 0.18, 5, 16)
  const planeG = new T.PlaneGeometry(1, 1)
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    ry = 0,
    bin = 0,
  ): void => add(boxG, x, y, z, w, h, d, c, bin, 0, ry)
  const pole = (x: number, y: number, z: number, r: number, h: number, c = iron): void =>
    add(cylG, x, y, z, r, h, r, c)
  const line = (a: T.Vector3, b: T.Vector3, r: number, c: string, bin = 0): void => {
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    const e = new T.Euler().setFromQuaternion(q)
    add(cylG, mid.x, mid.y, mid.z, r, a.distanceTo(b), r, c, bin, e.x, e.y, e.z)
  }
  const v = (x: number, y: number, z: number): T.Vector3 => new T.Vector3(x, y, z)
  const collision = (x: number, z: number, w: number, d: number): void => {
    obstacles.push({ x, z, w, d })
  }

  // One hand-painted sign atlas: browser system fonts only, no network resources.
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Quay requires a browser 2D canvas')
  const labels = [
    ['SİMİTÇİ', 'TAZE • SICAK • ÇITIR', '#a62420'],
    ['KARAKÖY', 'VAPUR İSKELESİ  →', '#244845'],
    ['ÇAY BAHÇESİ', 'Boğazın kıyısında', '#31554a'],
    ['KARAKÖY', 'T1  ·  TRAMVAY', '#9e2b27'],
    ['EMİNÖNÜ', 'VAPUR İSKELESİ  ←', '#244845'],
    ['SİMİT  ·  ÇAY', 'Her gün taptaze', '#a62420'],
    ['GALATA  ↑', 'YAYA YOLU', '#244845'],
  ]
  labels.forEach(([title, sub, bg], i) => {
    const y = i * 128
    ctx.fillStyle = bg!
    ctx.fillRect(0, y, 1024, 128)
    ctx.strokeStyle = '#dcc59a'
    ctx.lineWidth = 4
    ctx.strokeRect(10, y + 8, 1004, 112)
    ctx.fillStyle = '#fff0ce'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 51px Georgia, serif'
    ctx.fillText(title!, 512, y + 49)
    ctx.font = '23px sans-serif'
    ctx.fillText(sub!, 512, y + 96)
  })
  // Turkish flag tile, a real cut-out crescent rather than overlapping disks.
  ctx.fillStyle = '#c32829'
  ctx.fillRect(0, 896, 1024, 128)
  ctx.save()
  ctx.translate(440, 960)
  ctx.fillStyle = '#fff5dc'
  ctx.beginPath()
  ctx.arc(0, 0, 42, 0, Math.PI * 2)
  ctx.arc(11, -2, 34, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 13 : 31
    const x = 65 + Math.cos(a) * r,
      y = Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  const atlas = new T.CanvasTexture(canvas)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  const label = (tile: number, x: number, y: number, z: number, w: number, h: number, ry = 0): void => {
    const g = planeG.clone(),
      uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 1 - (tile + 1 - uv.getY(i)) / 8)
    add(g, x, y, z, w, h, 1, '#ffffff', 3, 0, ry)
    g.dispose()
  }

  // Hero cart: end-on +X presentation to the opening camera, pastry-filled glazing.
  const cx = 14,
    cz = -8
  box(cx, 0.88, cz, 1.55, 1.05, 2.25, red)
  box(cx, 0.38, cz, 1.7, 0.12, 2.4, bronze)
  box(cx, 1.42, cz, 1.85, 0.12, 2.55, cream)
  for (const x of [cx - 0.69, cx + 0.69])
    for (const z of [cz - 0.91, cz + 0.91]) {
      add(ringG, x, 0.35, z, 0.33, 0.33, 0.33, '#252b29', 0, 0, Math.PI / 2)
      pole(x, 0.35, z, 0.035, 0.06, bronze)
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        line(v(x, 0.35, z), v(x, 0.35 + Math.cos(a) * 0.27, z + Math.sin(a) * 0.27), 0.012, bronze)
      }
    }
  for (const x of [cx - 0.8, cx + 0.8])
    for (const z of [cz - 1.15, cz + 1.15]) pole(x, 2.05, z, 0.028, 1.3, bronze)
  for (const y of [1.53, 2.19]) box(cx, y, cz, 1.6, 0.045, 2.32, bronze)
  // Glazing uses a dedicated non-depth-writing material and no transmission pass.
  box(cx + 0.79, 1.89, cz, 0.015, 0.69, 2.22, '#b6dfdb', 0, 2)
  box(cx - 0.79, 1.89, cz, 0.015, 0.69, 2.22, '#b6dfdb', 0, 2)
  box(cx, 1.89, cz + 1.14, 1.52, 0.69, 0.015, '#b6dfdb', 0, 2)
  for (let row = 0; row < 3; row++)
    for (let j = 0; j < 5; j++) {
      const x = cx - 0.46 + row * 0.44,
        z = cz - 0.84 + j * 0.41
      for (let layer = 0; layer < 2; layer++) {
        add(
          ringG,
          x,
          1.55 + layer * 0.073,
          z,
          0.183,
          0.183,
          0.183,
          layer ? '#d99546' : '#b56c2e',
          0,
          Math.PI / 2,
        )
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3 + j
          add(
            sesameG,
            x + Math.cos(a) * 0.18,
            1.59 + layer * 0.073,
            z + Math.sin(a) * 0.18,
            0.023,
            0.011,
            0.013,
            '#f4d79a',
          )
        }
      }
    }
  for (let i = 0; i < 12; i++) {
    const z = cz - 1.47 + (i + 0.5) * 0.245
    add(boxG, cx, 2.65, z, 2.12, 0.085, 0.245, i % 2 ? cream : red, 0, 0, 0, -0.085)
    box(cx + 1.04, 2.51, z, 0.04, 0.23, 0.245, i % 2 ? cream : red)
    add(orbG, cx + 1.04, 2.39, z, 0.026, 0.055, 0.12, i % 2 ? cream : red)
  }
  label(0, cx + 0.784, 1.0, cz, 2.02, 0.51, Math.PI / 2)
  label(5, cx, 0.94, cz + 1.131, 1.3, 0.4)
  line(v(cx - 0.8, 1.12, cz - 0.75), v(cx - 1.27, 1.12, cz - 0.75), 0.032, iron)
  collision(cx, cz, 2.2, 2.6)

  const lamp = (x: number, z: number, h = 5.0): void => {
    const y = ground(z)
    pole(x, y + 0.13, z, 0.24, 0.26)
    pole(x, y + 0.48, z, 0.115, 0.62)
    pole(x, y + h / 2, z, 0.055, h)
    for (const sign of [-1, 1]) {
      line(v(x, y + h - 0.48, z), v(x + sign * 0.64, y + h - 0.1, z), 0.032, iron)
      pole(x + sign * 0.64, y + h - 0.25, z, 0.17, 0.075)
      box(x + sign * 0.64, y + h - 0.53, z, 0.22, 0.42, 0.22, '#f5ca78', 0, 4)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) pole(x + sign * 0.64 + a * 0.13, y + h - 0.53, z + b * 0.13, 0.012, 0.48)
      add(lanternRoofG, x + sign * 0.64, y + h - 0.2, z, 1, 1, 1, iron)
    }
    collision(x, z, 0.5, 0.5)
  }
  const bench = (x: number, z: number, facing = 1): void => {
    for (const dx of [-0.86, 0.86]) {
      box(x + dx, 0.28, z, 0.07, 0.56, 0.58, iron)
      box(x + dx, 0.64, z - facing * 0.28, 0.065, 1.04, 0.065, iron)
      box(x + dx, 0.74, z, 0.075, 0.055, 0.62, iron)
    }
    for (let i = 0; i < 4; i++) box(x, 0.49, z - 0.23 + i * 0.15, 2.15, 0.055, 0.115, wood)
    for (let i = 0; i < 3; i++) box(x, 0.76 + i * 0.14, z - facing * 0.28, 2.15, 0.1, 0.055, wood)
    collision(x, z, 2.2, 0.72)
  }
  const planter = (x: number, z: number): void => {
    pole(x, 0.29, z, 0.49, 0.58, '#ba7958')
    pole(x, 0.56, z, 0.54, 0.12, '#d49a70')
    pole(x, 0.63, z, 0.43, 0.025, '#4e4532')
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      add(
        orbG,
        x + Math.cos(a) * 0.3,
        0.77 + rnd() * 0.19,
        z + Math.sin(a) * 0.3,
        0.22,
        0.27,
        0.22,
        i % 3 ? '#667948' : '#ba6680',
        1,
      )
    }
    collision(x, z, 1.1, 1.1)
  }
  const tree = (x: number, z: number, cypress = false): void => {
    const y = ground(z),
      h = cypress ? 6.8 : 5.2
    pole(x, y + 1.9, z, 0.14, 3.8, '#75644b')
    if (cypress) {
      for (let i = 0; i < 5; i++)
        add(
          orbG,
          x,
          y + 2.4 + i * 0.85,
          z,
          0.85 - i * 0.12,
          1.45,
          0.8 - i * 0.12,
          i % 2 ? '#3c5844' : '#304d3c',
          1,
        )
    } else {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3,
          dx = Math.cos(a) * 1.36,
          dz = Math.sin(a) * 1.36
        line(v(x, y + 2.6, z), v(x + dx, y + 4.9, z + dz), 0.06, '#75644b')
        add(
          orbG,
          x + dx,
          y + h + rnd() * 0.35,
          z + dz,
          1.7,
          0.98,
          1.58,
          ['#526e43', '#6c804c', '#7b8b50'][i % 3]!,
          1,
          0,
          rnd() * 6,
        )
        for (let j = 0; j < 14; j++) {
          const theta = rnd() * Math.PI * 2,
            rr = 1 + rnd() * 0.87
          add(
            sesameG,
            x + dx + Math.cos(theta) * rr,
            y + h + rnd() * 1.8 - 0.5,
            z + dz + Math.sin(theta) * rr,
            0.33 + rnd() * 0.65,
            0.31 + rnd() * 0.45,
            0.36 + rnd() * 0.51,
            ['#94a654', '#4f7138', '#6c913e', '#466337'][j % 4]!,
            1,
            0,
            rnd() * 5,
          )
        }
      }
    }
    // Permeable metal grate, not a new ground surface.
    for (let i = -3; i <= 3; i++) box(x + i * 0.18, y + 0.025, z, 0.025, 0.035, 1.4, iron)
    collision(x, z, 0.62, 0.62)
  }
  for (const x of [-222, -190, -154, -88, -64, -32, 0, 28, 86, 114, 148, 184, 220]) lamp(x, -1.7)
  for (const x of [-210, -174, -148, -134, -108, -78, -56, -33, -12, 26, 44, 70, 92, 128, 154, 175, 206])
    tree(x, -14.25)
  for (const x of [-107, -101, -79, -73]) for (const z of [-72, -57, -47, -38]) tree(x, z, true)
  for (const x of [-104, -76]) for (const z of [-66, -43]) lamp(x, z, 4.4)
  for (const x of [-186, -150, -66, -30, 30, 90, 150, 210]) for (const z of [-76, -136]) tree(x, z, true)
  for (const x of [-92, -69, -39, -4, 21, 32, 48, 66, 119, 136]) planter(x, -13.6)
  for (const x of [-192, -144, -66, 2, 88, 146, 210]) {
    bench(x, -3.5)
    planter(x + 2.2, -3.6)
  }
  // Moorings and short intermittent balustrades keep ferry / boat accesses open.
  for (let x = -230; x <= 230; x += 20) {
    if (Math.abs(x + 120) < 13 || Math.abs(x + 48) < 10 || Math.abs(x - 60) < 8) continue
    pole(x, 0.17, -0.55, 0.18, 0.34, iron)
    box(x, 0.35, -0.55, 0.64, 0.13, 0.22, iron)
    for (let i = 0; i < 3; i++)
      add(ringG, x + 0.14, 0.12 + i * 0.035, -0.7, 0.29, 0.29, 0.29, '#b5a078', 0, Math.PI / 2)
  }
  for (const x of [-206, -174, -100, -14, 100, 166, 204]) {
    for (let i = 0; i <= 6; i++) pole(x + i * 0.6, 0.5, -0.18, 0.025, 1.0)
    for (const y of [0.28, 0.92]) box(x + 1.8, y, -0.18, 3.7, 0.04, 0.04, iron)
    collision(x + 1.8, -0.18, 3.7, 0.2)
  }
  const cafe = (x: number, z: number): void => {
    pole(x, 1.44, z, 0.035, 2.88, cream)
    pole(x, 0.05, z, 0.28, 0.1, stone)
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        b = ((i + 1) * Math.PI) / 5
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            0,
            3.0,
            0,
            Math.cos(a) * 1.65,
            2.58,
            Math.sin(a) * 1.65,
            Math.cos(b) * 1.65,
            2.58,
            Math.sin(b) * 1.65,
          ],
          3,
        ),
      )
      g.computeVertexNormals()
      add(g, x, 0, z, 1, 1, 1, i % 2 ? '#e2cda3' : '#927a52')
      line(v(x, 2.96, z), v(x + Math.cos(a) * 1.65, 2.58, z + Math.sin(a) * 1.65), 0.012, cream)
      g.dispose()
    }
    pole(x, 0.76, z, 0.72, 0.07, wood)
    for (const s of [-1, 1]) {
      const xx = x + s * 1.06
      pole(xx, 0.46, z, 0.32, 0.06, '#9e7147')
      for (const dx of [-0.22, 0.22])
        for (const dz of [-0.22, 0.22]) pole(xx + dx, 0.23, z + dz, 0.019, 0.46, iron)
      box(xx + s * 0.28, 0.77, z, 0.045, 0.57, 0.52, wood)
    }
    // Tea glasses, saucers and folded paper menus.
    for (const s of [-1, 1]) {
      pole(x + s * 0.34, 0.815, z, 0.12, 0.018, cream)
      pole(x + s * 0.34, 0.875, z, 0.047, 0.1, '#9f4225')
    }
    collision(x, z, 3.1, 1.7)
  }
  for (const x of [-178, -168, -58, -22, 78, 90, 102, 188]) cafe(x, -4.1)
  label(2, 84, 2.2, -1.75, 2.9, 0.56)
  for (const x of [82.6, 85.4]) pole(x, 1.12, -1.78, 0.035, 2.24)

  // High festoon strand; no posts or pennants across the running lane.
  for (const z of [-3.1, 162.5]) {
    for (const x of [-42, -8]) {
      pole(x, 2.9, z, 0.045, 5.8)
      collision(x, z, 0.22, 0.22)
    }
    for (let i = 0; i < 34; i++) {
      const a = i / 34,
        b = (i + 1) / 34
      const ay = 5.8 - Math.sin(a * Math.PI) * 0.95
      const by = 5.8 - Math.sin(b * Math.PI) * 0.95
      line(v(-42 + 34 * a, ay, z), v(-42 + 34 * b, by, z), 0.012, iron)
      if (i % 2 === 0) {
        line(v(-42 + i, ay, z), v(-42 + i, ay - 0.18, z), 0.009, iron)
        add(orbG, -42 + i, ay - 0.23, z, 0.065, 0.09, 0.065, '#ffe0a1', 4)
      }
      if (i % 4 === 1) {
        const g = new T.BufferGeometry().setFromPoints([v(-0.19, 0, 0), v(0.19, 0, 0), v(0, -0.48, 0.11)])
        g.computeVertexNormals()
        add(g, -42 + i, ay - 0.09, z, 1, 1, 1, i % 3 ? red : cream)
        g.dispose()
      }
    }
  }
  const flag = (x: number, z: number): void => {
    pole(x, 3.4, z, 0.045, 6.8, bronze)
    add(orbG, x, 6.83, z, 0.085, 0.1, 0.085, bronze)
    const g = new T.PlaneGeometry(1.65, 1.05, 12, 4)
    const p = g.getAttribute('position'),
      uv = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i)
      p.setZ(i, Math.sin(u * 8.0 + uv.getY(i) * 1.5) * 0.15 * u)
      p.setY(i, p.getY(i) - u * u * 0.16)
      uv.setXY(i, 0.335 + uv.getX(i) * 0.21, uv.getY(i) / 8)
    }
    g.computeVertexNormals()
    add(g, x + 0.84, 6.05, z, 1, 1, 1, '#ffffff', 3)
    g.dispose()
    collision(x, z, 0.3, 0.3)
  }
  flag(-18, -2)
  flag(124, -14.5)
  flag(-74, 160)
  // South-shore rhythm is intentionally sparser to preserve the distant skyline.
  for (const x of [-210, -170, -86, -24, 24, 96, 150, 208]) {
    lamp(x, 158.0, 4.8)
    bench(x + 4, 160.6, -1)
    tree(x + 10, 168.3, x % 3 === 0)
  }
  cafe(-10, 162.5)
  cafe(2, 162.5)
  label(1, -42, 2.3, -13.7, 2.8, 0.6)
  label(4, -42, 2.3, 160.7, 2.8, 0.6, Math.PI)
  for (const z of [-13.75, 160.75]) for (const x of [-43.3, -40.7]) pole(x, 1.15, z, 0.035, 2.3)
  // Tram stops remain OUTSIDE the twelve-metre road / tram corridor.
  for (const x of [8, -90, 122, 212, -202]) {
    pole(x, 1.85, -32.2, 0.04, 3.7, bronze)
    label(3, x, 3.1, -32.15, 2.25, 0.55)
    bench(x + 5, -15.4, -1)
    collision(x, -32.2, 0.3, 0.3)
  }
  label(6, -80, 2.2, -14.8, 1.6, 0.5)
  pole(-80, 1.1, -14.85, 0.035, 2.2, bronze)

  const materials: T.Material[] = [
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.13, side: T.DoubleSide }),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }),
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.19,
      roughness: 0.22,
      depthWrite: false,
    }),
    new T.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.9, side: T.DoubleSide }),
    new T.MeshStandardMaterial({
      vertexColors: true,
      emissive: '#ffd491',
      emissiveIntensity: 0.55,
      roughness: 0.6,
    }),
  ]
  bins.forEach((b, i) => {
    if (!b.p.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3))
    if (i === 3) g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, materials[i]!)
    mesh.name = [
      'quay-painted-metal-and-timber',
      'quay-leaf-canopies',
      'quay-cart-glass',
      'quay-signs-and-flags',
      'quay-lantern-glow',
    ][i]!
    mesh.castShadow = i !== 2 && i !== 4
    mesh.receiveShadow = i !== 2 && i !== 4
    root.add(mesh)
  })
  for (const g of [boxG, cylG, orbG, sesameG, lanternRoofG, ringG, planeG]) g.dispose()
  scene.add(root)
}
