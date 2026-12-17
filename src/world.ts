import { postcardCamera } from './postcards'
import * as T from 'three'
import { atmosphere } from './atmosphere'
import { createCity } from './city'
import { createQuay, obstacles } from './quay'
import { person, cat, taxi, launch, ferry, tram } from './actors'
import { height, wet, distance, clamp, type Point } from './layout'
import { Journey, forward, shortest } from './travel'

export function makeWorld(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.09, 1150)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const sky = atmosphere(scene)
  createCity(scene)
  createQuay(scene)
  const game = new Journey(obstacles)
  const driver = person(0),
    partner = person(1),
    car = taxi(),
    boat = launch(),
    ship = ferry(),
    red = tram()
  const cats = [
    [-28, -5],
    [10, -4],
    [-94, -39],
    [81, -11],
    [-48, 163],
    [38, 184],
  ].map(([x, z], i) => ({ rig: cat(i), x, z }))
  const crowds = Array.from({ length: 14 }, (_, i) => person(2 + (i % 6)))
  const traffic = ['#f0e3c9', '#8e3b34', '#46545c', '#cbd0cd', '#525d51', '#ebcb92', '#363a42', '#5d777c'].map(
    taxi,
  )
  const fleet = [car, boat, ship, red, ...traffic]
  const living = [driver, partner, ...cats.map((c) => c.rig), ...crowds]
  for (const root of [...fleet, ...living.map((c) => c.root)]) {
    root.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = true
    })
    scene.add(root)
  }
  const shade = document.createElement('canvas')
  shade.width = shade.height = 64
  const sc = shade.getContext('2d')!,
    grad = sc.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(36,16,22,.6)')
  grad.addColorStop(0.48, 'rgba(38,17,24,.35)')
  grad.addColorStop(1, 'rgba(45,28,35,0)')
  sc.fillStyle = grad
  sc.fillRect(0, 0, 64, 64)
  const disk = new T.PlaneGeometry(),
    shadow = new T.MeshBasicMaterial({ transparent: true, map: new T.CanvasTexture(shade), depthWrite: false })
  const blobs = [...living.map((c) => c.root), car, red].map((root, i) => {
    const m = new T.Mesh(disk, shadow)
    scene.add(m)
    m.rotation.x = -Math.PI / 2
    const dims =
      root === car
        ? ([3.8, 6, 1] as const)
        : root === red
          ? ([4, 10, 1] as const)
          : i >= 2 && i < 8
            ? ([0.76, 0.86, 1] as const)
            : ([1.46, 1.1, 1] as const)
    m.scale.set(dims[0], dims[1], 1)
    return { root, m }
  })
  const look = { yaw: game.player.yaw, pitch: 0.2, distance: 5.1, manual: 0 }
  const target = new T.Vector3(),
    projected = new T.Vector3()
  let ratio = 1,
    quality = 'Auto',
    debt = 0
  function resize() {
    const w = innerWidth,
      h = innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio, Math.sqrt(2350000 / (w * h))))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  function detail(value: string) {
    quality = value
    debt = 0
    ratio = value === 'High' ? 1.6 : value === 'Eco' ? 0.76 : 1.12
    renderer.shadowMap.enabled = value !== 'Eco'
    resize()
  }
  detail(quality)
  addEventListener('resize', resize)
  function adapt(ms: number) {
    if (quality !== 'Auto' || document.hidden) return
    debt = clamp(debt + (ms > 32 ? 1 : ms < 19 ? -1 : 0), -150, 42)
    if (debt >= 42 && ratio > 0.73) {
      ratio = Math.max(0.72, ratio - 0.2)
      debt = 0
      renderer.shadowMap.enabled = ratio > 0.8
      resize()
    }
    if (debt <= -150 && ratio < 1.12) {
      ratio = Math.min(1.12, ratio + 0.2)
      debt = 0
      renderer.shadowMap.enabled = true
      resize()
    }
  }
  const center = (x: number, z: number) => {
    target.set(x, height(z), z)
  }
  function view(title: boolean, t: number, dt: number) {
    const p = game.player,
      mode = game.mode
    if (title) {
      const k = camera.aspect < 1
      camera.fov = k ? 52 : 47
      camera.position.set(-38 + Math.sin(t * 0.065) * 5, k ? 12 : 11.5, k ? 68 : 62)
      target.set(k ? -95 : -137, k ? 7 : 15, -46)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      return
    }
    if (mode !== 'Walk' && look.manual < t) look.yaw += shortest(p.yaw - look.yaw) * (1 - Math.exp(-dt * 3.8))
    const dir = forward(look.yaw)
    const portrait = camera.aspect < 0.9
    const offset =
      mode === 'Ferry'
        ? 18
        : mode === 'Tram'
          ? 12
          : mode === 'Taxi' || mode === 'Motorboat'
            ? 8
            : look.distance * (portrait ? 1.24 : 1)
    const lift =
      mode === 'Ferry' ? 4.1 : mode === 'Tram' ? 2.2 : mode === 'Motorboat' ? 0.62 : game.swim ? 0.12 : 1.42
    const tilt = mode === 'Walk' ? look.pitch : Math.max(0.18, look.pitch) + 0.12
    center(p.x, p.z)
    target.y += lift
    const shoulder = mode === 'Walk' ? (portrait ? 0.45 : -0.32) : 0
    target.x -= dir.z * shoulder
    target.z += dir.x * shoulder
    let range = offset
    for (let i = 0.35; i < offset; i += 0.28) {
      if (game.solid({ x: p.x - i * dir.x, z: p.z - i * dir.z }, 0.19)) {
        range = Math.max(0.25, i - 0.22)
        break
      }
    }
    const cx = target.x - dir.x * range,
      cz = target.z - dir.z * range
    camera.position.set(cx, Math.max(height(cz) + 0.62, target.y + Math.tan(tilt) * range), cz)
    if (range < 1.12 && mode === 'Walk') driver.root.visible = false
    camera.fov = 60 + Math.min(7, Math.abs(game.speed) * 0.27)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
  }
  function place(root: T.Object3D, p: Point & { yaw: number }, y = height(p.z) + 0.045) {
    root.position.set(p.x, y, p.z)
    root.rotation.y = p.yaw
  }
  function draw(title: boolean, t: number, dt: number) {
    const p = game.player,
      clock = title ? t : game.time
    place(car, game.taxi, 0.06 + height(game.taxi.z))
    const incline = game.taxi.z < -30 ? Math.atan(0.135) : 0
    car.rotation.order = 'YXZ'
    car.rotation.x = incline * Math.cos(game.taxi.yaw)
    car.rotation.z = incline * Math.sin(game.taxi.yaw)
    traffic.forEach((o, i) => {
      const row = Math.floor(i / 2),
        speed = 6.9 + row * 0.7,
        k = ((clock * speed + i * 131) % 538) - 269
      const x = (i % 2 ? -1 : 1) * k,
        z = [-84, -144, 180, 240][row] + (i % 2 ? 2.8 : -2.8)
      o.visible = Math.abs(x) < 245 && Math.hypot(x - game.taxi.x, z - game.taxi.z) > 4.5
      if (o.visible) place(o, { x, z, yaw: i % 2 ? -Math.PI / 2 : Math.PI / 2 }, height(z) + 0.05)
    })
    place(boat, game.boat, -0.65 + Math.sin(t * 1.8) * 0.05)
    boat.rotation.z = 0.025 * Math.sin(1.4 * t)
    place(ship, game.ferry, -0.65 + Math.sin(t) * 0.064)
    place(red, game.tram, 0.075)
    for (const [rig, who, speed] of [
      [driver, p, game.speed],
      [partner, game.partner, game.partnerSpeed],
    ] as const) {
      rig.root.visible = game.mode === 'Walk'
      const swim = wet(who)
      place(rig.root, who, swim ? -1.86 + Math.cos(t * 3) * 0.045 : height(who.z) + 0.055)
      rig.animate(t, speed)
    }
    if (game.mode === 'Motorboat') {
      for (const [i, rig] of [driver, partner].entries()) {
        const u = i === 0 ? -0.435 : 0.435,
          v = -0.42,
          yaw = game.boat.yaw
        rig.root.visible = true
        rig.root.rotation.y = yaw
        rig.animate(t, 0)
        rig.sit(true)
        rig.root.position.set(
          p.x + u * Math.cos(yaw) + v * Math.sin(yaw),
          boat.position.y + 0.02,
          p.z - u * Math.sin(yaw) + v * Math.cos(yaw),
        )
      }
    }
    cats.forEach(({ rig, x, z }, i) => {
      const a = t * 0.47 + i * 2,
        dx = (i ? 2.5 : 0.58) * Math.sin(a)
      rig.root.visible = distance(p, { x, z }) < 68 || title
      if (!rig.root.visible) return
      rig.root.position.set(x + dx, height(z) + 0.06, z)
      rig.root.rotation.y = i ? Math.atan2(Math.cos(a), 0.17) : Math.atan2(p.x - x - dx, p.z - z)
      rig.animate(t, i ? Math.abs(Math.cos(a)) : 0.16)
    })
    crowds.forEach((rig, i) => {
      const a = clock * (0.013 + (i % 4) * 0.002) + i * 2.38,
        x = 96 * Math.sin(a) + ((i % 5) - 2) * 24,
        z = i < 8 ? (i % 2 === 0 ? -13.6 : -3.35) : i < 11 ? 166 : -32.2
      rig.root.visible = title || distance(p, { x, z }) < 85
      if (!rig.root.visible) return
      place(rig.root, { x, z, yaw: Math.cos(a) > 0 ? Math.PI / 2 : -Math.PI / 2 })
      rig.animate(t + i * 0.37, Math.abs(Math.cos(a)) * 1.54)
    })
    view(title, t, dt)
    for (const { m, root } of blobs) {
      const v = root.position
      m.visible = root.visible && v.y >= 0
      if (!m.visible) continue
      m.position.set(v.x, height(v.z) + 0.084, v.z)
      m.rotation.order = 'ZXY'
      m.rotation.x = -Math.PI / 2 - (v.z < -30 ? Math.atan(0.135) : 0)
      m.rotation.y = 0
      m.rotation.z = 0
      if (root === car || root === red) {
        m.rotation.order = 'YXZ'
        m.rotation.y = root.rotation.y
      }
    }
    sky(t, target, camera)
    renderer.render(scene, camera)
  }
  function pin(p: Point, altitude = 3) {
    projected.set(p.x, height(p.z) + altitude, p.z).project(camera)
    return {
      visible:
        projected.z < 1 && projected.z > 0 && Math.abs(projected.x) < 0.92 && Math.abs(projected.y) < 0.84,
      x: ((projected.x + 1) * innerWidth) / 2,
      y: ((1 - projected.y) * innerHeight) / 2,
    }
  }
  const snap = postcardCamera(
    scene,
    renderer,
    [
      driver.root,
      partner.root,
      ...crowds.map((c) => c.root),
      ...blobs.filter(({ root }) => root !== cats[0].rig.root).map(({ m }) => m),
    ],
    cats[0].rig.root,
  )
  function postcard() {
    const shot = snap(game.stage)
    renderer.render(scene, camera)
    return shot
  }
  return {
    draw,
    game,
    look,
    pin,
    detail,
    adapt,
    postcard,
    coat: (i: number, color: string) => [driver, partner][i].recolor(color),
  }
}
