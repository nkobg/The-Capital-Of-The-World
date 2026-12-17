import * as T from 'three'
import { blocks, height } from './layout'

/** Static, deterministic architecture. Invoke once; owns no lights, sky, water or actors.
 * All physical building footprints come from layout. Decorative overhangs <= .65m.
 * Geometry is merged by material / 160m spatial cell; no animation or frame work.
 */
export function createCity(scene: T.Scene): void {
  let seed = 91731
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const root = new T.Group()
  root.name = 'Istanbul • masonry and waterfront'
  scene.add(root)
  const texture = (kind: 'facade' | 'stone' | 'roof' | 'shop'): T.CanvasTexture => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const c = canvas.getContext('2d')
    if (!c) throw new Error('City textures require Canvas2D')
    c.fillStyle = kind === 'roof' ? '#a76d52' : kind === 'stone' ? '#b3a48b' : '#ddd0b3'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 10500; i++) {
      const v = Math.floor(rnd() * 65)
      c.fillStyle = `rgba(${v},${v - 6},${v - 12},.09)`
      c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 4, 1 + rnd() * 3)
    }
    if (kind === 'stone' || kind === 'roof') {
      if (kind === 'stone') {
        for (let j = 0; j < 16; j++)
          for (let k = -1; k < 8; k++) {
            const xx = k * 64 + (j % 2) * 32,
              yy = j * 32
            const warm = rnd() > 0.55
            c.fillStyle = warm ? `rgba(255,232,196,${rnd() * 0.34})` : `rgba(55,54,57,${rnd() * 0.27})`
            c.fillRect(xx, yy, 64, 32)
          }
        for (let j = 0; j < 23000; j++) {
          const l = rnd()
          c.fillStyle = l > 0.5 ? 'rgba(250,230,202,.24)' : 'rgba(44,41,32,.16)'
          c.fillRect(rnd() * 512, rnd() * 512, 1 + 2 * rnd(), 1 + rnd())
        }
      }
      const dy = kind === 'stone' ? 32 : 22,
        dx = kind === 'stone' ? 64 : 25
      c.lineWidth = kind === 'stone' ? 2 : 3
      for (let y = 0; y < 512; y += dy) {
        c.strokeStyle = 'rgba(60,43,30,.23)'
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(512, y)
        c.stroke()
        for (let x = -dx; x < 512; x += dx) {
          const xx = x + (((y / dy) % 2) * dx) / 2
          c.beginPath()
          c.moveTo(xx, y)
          c.lineTo(xx, y + dy)
          c.stroke()
          c.fillStyle = 'rgba(255,238,205,.12)'
          c.fillRect(xx + 3, y + 3, dx - 6, 2)
        }
      }
    }
    if (kind === 'facade') {
      // One repeating storey: plaster, deeply recessed sash windows, carved lintels and shutters.
      c.fillStyle = 'rgba(71,48,28,.15)'
      c.fillRect(0, 470, 512, 42)
      c.fillStyle = '#edddbf'
      c.fillRect(0, 468, 512, 10)
      for (const x of [68, 300]) {
        c.fillStyle = 'rgba(52,35,23,.3)'
        c.fillRect(x - 12, 82, 151, 323)
        c.fillStyle = '#e9d7b5'
        c.fillRect(x - 8, 70, 144, 320)
        c.fillStyle = '#4a4841'
        c.fillRect(x + 3, 90, 122, 279)
        const grad = c.createLinearGradient(0, 90, 0, 365)
        grad.addColorStop(0, '#354a50')
        grad.addColorStop(0.55, '#607575')
        grad.addColorStop(1, '#b29a6c')
        c.fillStyle = grad
        c.fillRect(x + 10, 99, 108, 260)
        c.fillStyle = '#c9b99b'
        c.fillRect(x + 61, 96, 6, 268)
        c.fillRect(x + 9, 216, 110, 7)
        c.fillStyle = 'rgba(18,25,25,.45)'
        c.fillRect(x + 12, 102, 46, 111)
        c.fillStyle = '#e4d2b1'
        c.fillRect(x - 15, 381, 160, 12)
        c.fillRect(x - 17, 61, 164, 12)
        for (const sx of [x - 43, x + 140]) {
          c.fillStyle = '#62716b'
          c.fillRect(sx, 100, 27, 263)
          c.fillStyle = '#374a43'
          for (let yy = 106; yy < 360; yy += 12) c.fillRect(sx + 3, yy, 21, 4)
        }
      }
      c.fillStyle = 'rgba(255,248,221,.45)'
      c.fillRect(0, 7, 512, 5)
    }
    if (kind === 'shop') {
      const names = ['KARAKÖY FIRINI', 'SAHAF • KİTAP', 'HALİÇ KAHVESİ', 'İSTANBUL TERZİ']
      for (let i = 0; i < 4; i++) {
        const y = i * 128
        c.fillStyle = ['#405c55', '#7d463b', '#2e505a', '#686143'][i]!
        c.fillRect(0, y, 512, 128)
        c.fillStyle = '#d6be87'
        c.fillRect(6, y + 5, 500, 3)
        c.fillRect(6, y + 120, 500, 3)
        c.textAlign = 'center'
        c.font = 'bold 30px Georgia'
        c.fillText(names[i]!, 256, y + 76)
      }
    }
    const t = new T.CanvasTexture(canvas)
    t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    return t
  }
  const mats = [
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
    new T.MeshStandardMaterial({ map: texture('facade'), vertexColors: true, roughness: 0.92 }),
    new T.MeshStandardMaterial({ map: texture('stone'), vertexColors: true, roughness: 1 }),
    new T.MeshStandardMaterial({ map: texture('roof'), vertexColors: true, roughness: 0.94 }),
    new T.MeshStandardMaterial({ map: texture('shop'), vertexColors: true, roughness: 0.84 }),
  ]
  type Batch = { p: number[]; n: number[]; u: number[]; c: number[]; m: number }
  const batches = new Map<string, Batch>()
  const matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    v = new T.Vector3(),
    nn = new T.Vector3(),
    col = new T.Color()
  const add = (
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    color: T.ColorRepresentation,
    m = 0,
    rx = 0,
    ry = 0,
    uvx = 1,
    uvy = 1,
    uvo = 0,
  ): void => {
    const key = `${m}:${Math.floor(x / 160)}:${Math.floor(z / 160)}`
    let b = batches.get(key)
    if (!b) {
      b = { p: [], n: [], u: [], c: [], m }
      batches.set(key, b)
    }
    matrix.compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, 0)),
      new T.Vector3(1, 1, 1),
    )
    normal.getNormalMatrix(matrix)
    col.set(color)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      u = g.getAttribute('uv'),
      idx = g.index
    for (let j = 0; j < (idx ? idx.count : p.count); j++) {
      const i = idx ? idx.getX(j) : j
      v.fromBufferAttribute(p, i).applyMatrix4(matrix)
      nn.fromBufferAttribute(n, i).applyMatrix3(normal).normalize()
      b.p.push(v.x, v.y, v.z)
      b.n.push(nn.x, nn.y, nn.z)
      b.u.push(u ? u.getX(i) * uvx : 0, u ? u.getY(i) * uvy + uvo : 0)
      const ao = 0.78 + 0.22 * Math.max(0, nn.y)
      b.c.push(col.r * ao, col.g * ao, col.b * ao)
    }
    g.dispose()
  }
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: T.ColorRepresentation,
    m = 0,
  ): void => add(new T.BoxGeometry(w, h, d), x, y, z, c, m)
  const cyl = (
    x: number,
    y: number,
    z: number,
    rt: number,
    rb: number,
    h: number,
    c: T.ColorRepresentation,
    m = 0,
    s = 24,
  ): void => add(new T.CylinderGeometry(rt, rb, h, s), x, y, z, c, m)
  const slab = (x: number, y: number, z: number, w: number, d: number, c: T.ColorRepresentation, m = 2): void =>
    add(new T.PlaneGeometry(w, d), x, y, z, c, m, -Math.PI / 2, 0, w / 5, d / 5)
  const beam = (a: T.Vector3, b: T.Vector3, r: number, c: T.ColorRepresentation): void => {
    const g = new T.CylinderGeometry(r, r, a.distanceTo(b), 5)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()),
    )
    add(g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, c)
  }
  // Continuous sloped land, explicitly split at the Galata rise. Water is intentionally absent.
  for (const [za, zb] of [
    [-460, -30],
    [-30, 0],
    [156, 460],
  ] as const) {
    const g = new T.PlaneGeometry(960, zb - za, 1, 1)
    g.rotateX(-Math.PI / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i) + (za + zb) / 2
      p.setY(i, height(z))
    }
    g.computeVertexNormals()
    add(g, 0, -0.035, (za + zb) / 2, '#b4a68a', 2, 0, 0, 100, (zb - za) / 5)
  }
  // North promenade, south quay: pale hand-laid stone and dark retaining masonry.
  slab(0, 0.022, -8, 600, 16, '#f1ebe3')
  slab(0, 0.022, 164, 600, 16, '#d4c7ac')
  box(0, -1.85, 0.25, 640, 3.7, 0.5, '#8c8776', 2)
  box(0, -1.85, 155.75, 640, 3.7, 0.5, '#8c8776', 2)
  box(0, -0.05, -0.3, 640, 0.22, 0.65, '#dacdb6')
  box(0, -0.05, 156.3, 640, 0.22, 0.65, '#dacdb6')
  const road = (x: number, z: number, w: number, d: number): void => {
    // Terrain conforming road vertices, including the exact hill breakpoint.
    const g = new T.PlaneGeometry(w, d, 1, Math.max(1, Math.ceil(d / 3)))
    g.rotateX(-Math.PI / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getZ(i) + z) + 0.035)
    g.computeVertexNormals()
    add(g, x, 0, z, '#68665f')
  }
  for (const z of [-24, -84, -144, -204, 180, 240]) {
    road(0, z, 492, 12)
    for (let x = -234; x < 240; x += 12) {
      if (Math.abs(x % 60) < 10) continue
      slab(x, height(z) + 0.06, z, 4, 0.13, '#c5bb9c', 0)
    }
    for (let x = -240; x <= 240; x += 60)
      for (let n = -3; n <= 3; n++) {
        slab(x + n * 1.1, height(z) + 0.07, z + 4.6, 0.55, 2.2, '#d7cfb7', 0)
      }
    for (const zz of [z - 6.2, z + 6.2]) {
      const gg = new T.PlaneGeometry(492, 0.35)
      gg.rotateX(-Math.PI / 2)
      add(gg, 0, height(zz) + 0.065, zz, '#d0c4a9')
    }
  }
  for (let x = -240; x <= 240; x += 60) {
    road(x, -123, 12, 186)
    road(x, 219, 12, 90)
    for (let z = -195; z < -33; z += 12)
      add(new T.PlaneGeometry(0.14, 4), x, height(z) + 0.07, z, '#b7af96', 0, -Math.PI / 2 - Math.atan(0.135))
  }
  // Embedded tram rails, no sleepers protruding above the shared road surface.
  for (const z of [-27.75, -26.25]) box(0, height(z) + 0.055, z, 490, 0.055, 0.09, '#b7b6a9')
  // Flat-deck Galata bridge with ornamental balustrades and cutwater piers.
  box(-120, -0.42, 78, 16, 0.84, 156, '#b5b09e', 2)
  slab(-120, 0.012, 78, 12, 156, '#77766b', 0)
  for (const x of [-127.2, -112.8]) {
    box(x, 0.035, 78, 1.3, 0.12, 156, '#d1c9b2', 2)
    for (let z = 1; z < 156; z += 3) {
      box(x, 0.68, z, 0.14, 1.25, 0.14, '#53635d')
    }
    box(x, 1.25, 78, 0.17, 0.12, 156, '#8a9788')
    box(x, 0.44, 78, 0.12, 0.1, 156, '#738177')
  }
  for (const z of [26, 65, 104, 143]) {
    box(-120, -3, z, 13, 5, 3, '#9d9a89', 2)
    cyl(-120, -1.2, z, 3, 4, 2, '#bab4a0', 2, 8)
  }
  for (const [x, z, w, d] of [
    [-48, 6, 8, 12],
    [-48, 150, 8, 12],
    [60, 5, 5, 10],
  ]) {
    box(x, -0.2, z, w, 0.4, d, '#a3977b', 2)
    for (let xx = x - w / 2 + 1; xx < x + w / 2; xx += 2) box(xx, -1.4, z, 0.23, 2.7, d - 0.5, '#5d6258')
    for (let zz = z - d / 2 + 0.5; zz < z + d / 2; zz += 0.7) box(x, 0.012, zz, w, 0.025, 0.035, '#625944')
  }
  const palette = ['#f2bd8a', '#f4edcd', '#c28f72', '#d78e70', '#81a79c', '#f7dc99', '#c8b79a', '#99acc0']
  for (const b of blocks) {
    const { x, z, w, d } = b
    const y = height(z),
      floors = 2 + Math.floor(rnd() * 5),
      h = 3.9 + floors * 3.3
    const color = palette[Math.floor(rnd() * palette.length)]!
    // Foundations reach the downhill edge while entrances follow the centre terrain.
    const base = height(z - d / 2)
    box(x, y, z, w, Math.abs(base - y) * 2 + 0.14, d, '#968b76', 2)
    box(x, y + h / 2, z, w, h, d, color)
    box(x, y + 0.5, z, w + 0.12, 1, d + 0.12, '#a39177', 2)
    for (const side of [-1, 1]) {
      const zz = z + side * (d / 2 + 0.013)
      add(
        new T.PlaneGeometry(w, h - 3.6),
        x,
        y + 3.6 + (h - 3.6) / 2,
        zz,
        color,
        1,
        0,
        side === 1 ? 0 : Math.PI,
        Math.round(w / 5.6),
        floors,
      )
      // Shop bays: dark glazed recesses, stone piers and individually lettered fascias.
      const bays = Math.max(2, Math.floor(w / 3.7))
      for (let j = 0; j < bays; j++) {
        const xx = x - w / 2 + ((j + 0.5) * w) / bays
        box(xx, y + 1.4, zz, w / bays - 0.36, 2.65, 0.055, '#344a48')
        box(xx, y + 0.12, zz, w / bays - 0.1, 0.15, 0.38, '#b5a184')
        box(xx, y + 1.3, zz + side * 0.04, 0.065, 2.4, 0.06, '#bda984')
      }
      add(
        new T.PlaneGeometry(w - 0.3, 0.65),
        x,
        y + 3.13,
        zz + side * 0.035,
        '#ffffff',
        4,
        0,
        side === 1 ? 0 : Math.PI,
        1,
        0.25,
        Math.floor(rnd() * 4) / 4,
      )
      // Cornices, stringcourses, pilasters, and alternating wrought iron balconies.
      for (let f = 1; f <= floors; f++) {
        const yy = y + 3.6 + (f - 1) * 3.3
        box(x, yy, zz, w + 0.24, 0.15, 0.25, '#e1d0b0')
        if (f < floors && f % 2 === 1) {
          const bw = Math.min(w - 1.1, 8.4)
          box(x, yy + 0.1, zz + side * 0.32, bw, 0.17, 0.64, '#c5b494')
          box(x, yy + 1.08, zz + side * 0.59, bw, 0.075, 0.065, '#3e4a45')
          for (let k = -bw / 2; k <= bw / 2; k += 0.65)
            add(
              new T.PlaneGeometry(0.055, 0.85),
              x + k,
              yy + 0.64,
              zz + side * 0.59,
              '#42514b',
              0,
              0,
              side === 1 ? 0 : Math.PI,
            )
        }
      }
      const awning = ['#914537', '#426760', '#b17a43', '#455365'][Math.floor(rnd() * 4)]
      if (rnd() > 0.18) {
        add(new T.BoxGeometry(w - 0.3, 0.09, 1.15), x, y + 2.79, zz + side * 0.47, awning, 0, side * 0.24)
        box(x, y + 2.5, zz + side * 1, w - 0.3, 0.23, 0.08, awning)
        box(x, y + 2.4, zz + side * 1, w - 0.3, 0.038, 0.095, '#ebdab2')
      }
      for (const xx of [x - w / 2 + 0.18, x + w / 2 - 0.18]) box(xx, y + h / 2, zz, 0.28, h, 0.19, '#d9c8aa')
      box(x, y + h - 0.1, zz, w + 0.5, 0.22, 0.48, '#e2cfad')
      box(x, y + h + 0.15, zz, w + 0.64, 0.14, 0.6, '#b2a085')
    }
    // Side elevations have the same crafted window rhythm, not blank extrusion walls.
    for (const side of [-1, 1])
      add(
        new T.PlaneGeometry(d, h - 3.6),
        x + side * (w / 2 + 0.014),
        y + 3.6 + (h - 3.6) / 2,
        z,
        color,
        1,
        0,
        (side * Math.PI) / 2,
        Math.round(d / 5.6),
        floors,
      )
    // Gabled clay roof; each slope is an actual pitched plane, not a flat red cap.
    const rise = 2 + w * 0.07,
      half = d / 2 + 0.45,
      slope = Math.hypot(half, rise),
      angle = Math.atan2(rise, half)
    for (const side of [-1, 1])
      add(
        new T.PlaneGeometry(w + 0.8, slope),
        x,
        y + h + rise / 2,
        z + (side * half) / 2,
        '#c5a18b',
        3,
        -Math.PI / 2 + side * angle,
        0,
        w / 4,
        slope / 4,
      )
    box(x, y + h + rise, z, w + 0.9, 0.17, 0.22, '#a87758')
    // Close the pitched roof on each gable end.
    for (const s of [-1, 1]) {
      const g = new T.BufferGeometry().setFromPoints([
        new T.Vector3(0, 0, s * half),
        new T.Vector3(0, 0, -s * half),
        new T.Vector3(0, rise, 0),
      ])
      g.computeVertexNormals()
      add(g, x + s * (w / 2), y + h, z, color)
    }
    if (rnd() > 0.45) box(x + w * 0.24, y + h + rise * 0.8, z, 1.1, 2, 1, '#a49680', 2)
  }
  // Galata Tower: tapered Genoese masonry shaft, ring balcony, arcaded gallery and lead cone.
  {
    const x = -90,
      z = -54,
      y = height(z)
    const pavement = new T.PlaneGeometry(42, 42)
    pavement.rotateX(-Math.PI / 2)
    const pp = pavement.getAttribute('position')
    for (let i = 0; i < pp.count; i++) pp.setY(i, height(z + pp.getZ(i)) + 0.02)
    pavement.computeVertexNormals()
    add(pavement, x, 0, z, '#d0c1a3', 2, 0, 0, 8, 8)
    cyl(x, y + 0.4, z, 8.25, 8.5, 3.4, '#b8aa8e', 2, 40)
    cyl(x, y + 16, z, 7.2, 8, 30, '#c5b593', 2, 40)
    for (const yy of [3, 15, 27, 31])
      cyl(x, y + yy, z, 7.95 - yy * 0.023, 8.04 - yy * 0.023, 0.38, '#dfccaa', 2, 40)
    cyl(x, y + 32, z, 8.6, 7.35, 1.5, '#c7b593', 2, 40)
    cyl(x, y + 34.5, z, 6.8, 6.8, 4, '#b9a88a', 2, 40)
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        s = Math.sin(a),
        c = Math.cos(a)
      for (const yy of [9, 19, 26]) {
        const r = 8.08 - yy * 0.026
        add(new T.PlaneGeometry(0.85, 1.8), x + s * r, y + yy, z + c * r, '#43504b', 0, 0, a)
        add(
          new T.CircleGeometry(0.425, 10, 0, Math.PI),
          x + s * (r + 0.005),
          y + yy + 0.9,
          z + c * (r + 0.005),
          '#43504b',
          0,
          0,
          a,
        )
      }
      add(new T.PlaneGeometry(1.3, 2.6), x + s * 6.86, y + 34.5, z + c * 6.86, '#35463f', 0, 0, a)
      const r = 8.4
      box(x + s * r, y + 33.6, z + c * r, 0.11, 1.3, 0.11, '#5b6255')
    }
    cyl(x, y + 34.22, z, 8.55, 8.55, 0.15, '#696e5f', 0, 40)
    cyl(x, y + 37, z, 7.6, 7.8, 0.55, '#d4c3a2', 2, 40)
    for (let i = 0; i < 26; i++) {
      const a = (i * Math.PI) / 26,
        r = 1.72
      add(
        new T.BoxGeometry(0.224, 0.24, 0.4).rotateZ(a),
        x + Math.cos(a) * r,
        y + 4.6 + Math.sin(a) * r,
        z + 8.42,
        '#dac3a0',
      )
    }
    add(new T.CircleGeometry(1.5, 32), x, y + 4.6, z + 8.52, '#35332f')
    for (const s of [-1, 1]) {
      box(x + 1.72 * s, y + 1.61, z + 8.47, 0.25, 6, 0.34, '#dac3a0')
      for (let j = 0; j < 6; j++)
        box(x + s * (0.09 + 0.23 * j), y + 0.82, z + 8.53, 0.215, 4.55, 0.02, '#643a2a')
      box(x + s * 0.17, y + 0.04, z + 8.56, 0.085, 0.32, 0.07, '#d1ab60')
    }
    cyl(x, y + 43, z, 0.08, 7.8, 12, '#435c62', 0, 48)
    cyl(x, y + 49.65, z, 0.11, 0.24, 1.3, '#d6b665', 0, 12)
    add(new T.SphereGeometry(0.32, 10, 8), x, y + 50.4, z, '#d6b665')
    add(new T.PlaneGeometry(2.95, 6.4), x, y + 1.7, z + 8.51, '#484b3e')
  }
  const dome = (x: number, y: number, z: number, r: number, color: string): void => {
    add(new T.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), x, y, z, color)
    cyl(x, y - 0.15, z, r + 0.2, r + 0.2, 0.4, '#cabd9e', 2, 32)
    cyl(x, y + r + 0.65, z, 0.07, 0.12, 1.3, '#caab62', 0, 8)
  }
  const minaret = (x: number, y: number, z: number, scale = 1): void => {
    cyl(x, y + 2 * scale, z, 1.7 * scale, 2.1 * scale, 4 * scale, '#ccbda0', 2, 16)
    cyl(x, y + 20 * scale, z, 0.82 * scale, 1.24 * scale, 36 * scale, '#d8cbb0', 2, 16)
    for (const yy of [24, 34]) {
      cyl(x, y + yy * scale, z, 1.65 * scale, 1.12 * scale, 1.05 * scale, '#c8b695', 2, 20)
      cyl(x, y + (yy + 0.7) * scale, z, 1.65 * scale, 1.65 * scale, 0.22 * scale, '#e0cfab', 0, 20)
    }
    cyl(x, y + 40 * scale, z, 0, 1.0 * scale, 6 * scale, '#687c75', 0, 20)
    cyl(x, y + 43.6 * scale, z, 0.06, 0.12, 0.9 * scale, '#d4b66a', 0, 8)
  }
  // Historic Ottoman imperial mosque, 34 x 34 solid base, cascaded domes and four slender minarets.
  {
    const x = 30,
      z = 210,
      y = height(z)
    slab(x, y + 0.03, z, 48, 48, '#d9c9ab')
    box(x, y + 0.6, z, 34, 1.2, 34, '#bdb198', 2)
    box(x, y + 6.8, z, 30, 12, 30, '#d1c3a6', 2)
    cyl(x, y + 14, z, 10.8, 11.7, 3, '#cbbd9f', 2, 32)
    dome(x, y + 15.5, z, 10.8, '#82908a')
    for (const [dx, dz] of [
      [-10, 0],
      [10, 0],
      [0, 10],
      [0, -10],
    ]) {
      dome(x + dx, y + 10.8, z + dz, 6.5, '#89968b')
    }
    for (const dx of [-11, 11]) for (const dz of [-11, 11]) dome(x + dx, y + 10.5, z + dz, 4, '#89968b')
    for (const dx of [-15, 15]) for (const dz of [-15, 15]) minaret(x + dx, y, z + dz)
    for (const side of [-1, 1])
      for (let i = -2; i <= 2; i++) {
        const xx = x + i * 4.7,
          zz = z + side * 15.05
        add(new T.PlaneGeometry(1.6, 3.8), xx, y + 5.7, zz, '#49615c', 0, 0, side === 1 ? 0 : Math.PI)
        add(
          new T.CircleGeometry(0.8, 12, 0, Math.PI),
          xx,
          y + 7.6,
          zz + side * 0.01,
          '#49615c',
          0,
          0,
          side === 1 ? 0 : Math.PI,
        )
        box(xx, y + 2, zz, 2.5, 0.18, 0.3, '#bbaa8c')
      }
    for (let i = -2; i <= 2; i++) {
      cyl(x + i * 4.6, y + 2.7, z - 18, 0.25, 0.28, 5, '#d7c8a9', 2, 10)
      dome(x + i * 4.6, y + 5.3, z - 17, 2.5, '#89958a')
    }
  }
  // A few catenary service wires follow facade-to-facade street spans, not collision objects.
  for (let x = -210; x < 220; x += 120)
    for (const z of [-84, -144]) {
      const y = height(z) + 10
      for (let i = 0; i < 8; i++) {
        const t = i / 8,
          u = (i + 1) / 8
        beam(
          new T.Vector3(x - 23 + t * 46, y - 2 * Math.sin(t * Math.PI), z),
          new T.Vector3(x - 23 + u * 46, y - 2 * Math.sin(u * Math.PI), z),
          0.024,
          '#4c5046',
        )
      }
    }
  // Distant city is strictly outside the playable rectangle, clustered low-detail skyline.
  for (let i = 0; i < 170; i++) {
    const x = -540 + rnd() * 1080,
      z = i % 2 === 0 ? -260 - rnd() * 140 : 300 + rnd() * 150,
      w = 7 + rnd() * 14,
      d = 8 + rnd() * 14,
      h = 8 + rnd() * 25,
      y = height(z)
    const tint = new T.Color().setHSL(0.095 + rnd() * 0.025, 0.12, 0.48 + rnd() * 0.14)
    box(x, y + h / 2, z, w, h, d, tint)
    box(x, y + h, z, w + 0.5, 0.55, d + 0.5, '#958e7b')
  }
  for (const [x, z] of [
    [-330, 310],
    [280, 340],
    [-300, -290],
    [300, -300],
  ]) {
    const y = height(z)
    box(x, y + 5, z, 20, 10, 20, '#9c9d8d')
    dome(x, y + 10, z, 9, '#7c8c82')
    minaret(x + 14, y, z, 0.7)
    minaret(x - 14, y, z, 0.7)
  }
  let triangles = 0
  for (const [key, b] of batches) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mats[b.m])
    mesh.name = `city:${key}`
    mesh.receiveShadow = true
    mesh.castShadow = b.m === 0 || b.m === 3
    root.add(mesh)
    triangles += b.p.length / 9
  }
  root.userData.cityStats = { drawCalls: batches.size, triangles, buildings: blocks.length }
}
