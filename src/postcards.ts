import * as T from 'three'

/** A dedicated wide camera keeps the album independent of screen orientation and player yaw. */
export function postcardCamera(scene: T.Scene, renderer: T.WebGLRenderer, cast: T.Object3D[], cat: T.Group) {
  const camera = new T.PerspectiveCamera(42, 5 / 3, 0.025, 1000)
  const tea = new T.Group()
  tea.visible = false
  scene.add(tea)
  function cylinder(x: number, y: number, z: number, r: number, h: number, color: string) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 40), new T.MeshStandardMaterial({ color }))
    m.position.set(x, y, z)
    tea.add(m)
  }
  cylinder(0, 0, 0, 0.53, 0.045, '#83523b')
  for (const side of [-1, 1]) {
    const x = side * 0.18,
      z = side * 0.064
    cylinder(x, 0.026, z, 0.102, 0.01, '#eee0be')
    cylinder(x, 0.032, z, 0.086, 0.004, '#843e32')
    cylinder(x, 0.036, z, 0.079, 0.005, '#fff0cc')
    const points = [
      [0.002, 0],
      [0.043, 0],
      [0.045, 0.026],
      [0.031, 0.071],
      [0.034, 0.106],
      [0.046, 0.138],
      [0.044, 0.14],
      [0.042, 0.135],
      [0.026, 0.105],
      [0.026, 0.07],
      [0.039, 0.024],
      [0.002, 0.006],
    ]
    const glass = new T.Mesh(
      new T.LatheGeometry(
        points.map(([x, y]) => new T.Vector2(x, y)),
        36,
      ),
      new T.MeshPhongMaterial({
        color: 0xfff4df,
        transparent: true,
        opacity: 0.42,
        shininess: 90,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    glass.position.set(x, 0.038, z)
    tea.add(glass)
    const brew = new T.Mesh(
      new T.LatheGeometry(
        [
          [0, 0.004],
          [0.041, 0.004],
          [0.042, 0.025],
          [0.028, 0.07],
          [0.031, 0.105],
          [0.037, 0.12],
          [0, 0.12],
        ].map(([x, y]) => new T.Vector2(x, y)),
        32,
      ),
      new T.MeshStandardMaterial({ color: 0x852410, emissive: 0x471007, roughness: 0.26 }),
    )
    brew.position.copy(glass.position)
    tea.add(brew)
    const ring = new T.Mesh(
      new T.TorusGeometry(0.046, 0.0018, 8, 32),
      new T.MeshBasicMaterial({ color: 0xffecaa }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.set(x, 0.178, z)
    tea.add(ring)
  }
  return (stage: number) => {
    const size = renderer.getSize(new T.Vector2()),
      ratio = renderer.getPixelRatio()
    const visible = cast.map((r) => r.visible),
      rotation = cat.rotation.y
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 540
    try {
      cast.forEach((r) => (r.visible = false))
      if (stage === 1) {
        camera.position.set(18.2, 1.7, -10.7)
        camera.lookAt(13.75, 1.4, -7.05)
        camera.fov = 43
      }
      if (stage === 2) {
        const v = cat.position
        camera.position.set(v.x + 1.18, 0.56, v.z - 0.65)
        camera.lookAt(v.x, 0.39, v.z + 0.13)
        camera.fov = 41
        cat.rotation.y = 2.03
      }
      if (stage === 3) {
        tea.visible = true
        tea.position.set(-90, 38, -44.6)
        camera.position.set(-90.26, 38.34, -45.35)
        camera.lookAt(-89.94, 38.09, -44.57)
        camera.fov = 45
      }
      camera.updateProjectionMatrix()
      renderer.setDrawingBufferSize(c.width, c.height, 1)
      renderer.render(scene, camera)
      c.getContext('2d')!.drawImage(renderer.domElement, 0, 0, c.width, c.height)
      return c.toDataURL('image/jpeg', 0.89)
    } finally {
      cat.rotation.y = rotation
      tea.visible = false
      cast.forEach((r, i) => (r.visible = visible[i]))
      renderer.setDrawingBufferSize(size.x, size.y, ratio)
    }
  }
}
