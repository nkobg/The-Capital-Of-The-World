import * as T from 'three'

// Tileable wave slopes. Each octave repeats an integer number of times in the same atlas.
function swell() {
  const n = 256,
    values = new Float32Array(n * n),
    bytes = new Uint8Array(n * n * 4)
  let seed = 1279
  for (const k of [4, 8, 16, 32, 64, 128]) {
    const a = Float32Array.from(
      { length: k * k },
      () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296,
    )
    const at = (x: number, y: number) => a[(y % k) * k + (x % k)]
    for (let i = 0; i < n * n; i++) {
      const u = ((i % n) * k) / n,
        v = ((i >> 8) * k) / n,
        x = Math.floor(u),
        y = Math.floor(v),
        s = u - x,
        t = v - y
      values[i] +=
        ((1 - t) * ((1 - s) * at(x, y) + s * at(x + 1, y)) +
          t * ((1 - s) * at(x, y + 1) + s * at(x + 1, y + 1))) /
        k
    }
  }
  for (let i = 0; i < n * n; i++) {
    const dx = values[(i & ~255) | ((i + 1) & 255)] - values[i],
      dz = values[(i + 256) % (n * n)] - values[i]
    bytes.set(
      [
        T.MathUtils.clamp(128 + dx * 9500, 0, 255),
        T.MathUtils.clamp(128 + dz * 9500, 0, 255),
        values[i] * 510,
        255,
      ],
      i * 4,
    )
  }
  const map = new T.DataTexture(bytes, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
export function atmosphere(scene: T.Scene) {
  scene.fog = new T.FogExp2(0xf7c8ab, 0.00435)
  const skyLight = new T.HemisphereLight(0xfdf7ed, 0xd9cad4, 1.86)
  const sun = new T.DirectionalLight(0xffe1b2, 2.32)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -0.00019
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 5, far: 410 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(skyLight, sun, sun.target)
  const uniforms = { t: { value: 0 }, waves: { value: swell() } }
  const vertexShader = `varying vec3 world;
    void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`
  const common = `varying vec3 world;uniform float t;uniform sampler2D waves;
    const vec3 lightDir=vec3(-.938,.165,.304);
    vec3 sky(vec3 dir){
      float h=clamp(dir.y,0.,1.);
      float light=length(dir-lightDir);
      vec3 horizon=mix(vec3(1.,.66,.41),vec3(1.,.46,.16),exp(-light*3.));
      vec3 c=mix(horizon,vec3(.067,.306,.61),smoothstep(.012,.52,h));
      c=mix(c,vec3(.035,.18,.42),smoothstep(.5,1.,h));
      c+=vec3(.64,.24,.06)*exp(-light*5.);
      return c;
    }`
  const dome = new T.Mesh(
    new T.SphereGeometry(900, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader,
      fragmentShader:
        common +
        `void main(){
      vec3 d=normalize(world-cameraPosition); vec3 c=sky(d);
      vec2 uv=d.xz/(max(d.y,0.)+.07)*vec2(.16,.085)+vec2(t*.00052,0.);
      float n=texture2D(waves,uv).b+.27*texture2D(waves,uv*3.2).b+.08*texture2D(waves,uv*9.).b;
      c=mix(c,vec3(1.,.79,.63),smoothstep(.68,.87,n)*.65*smoothstep(.0,.20,d.y));
      float r=length(d-lightDir);c+=vec3(1.,.73,.36)*exp(-r*16.);
      c=mix(c,vec3(1.,1.,.9),1.-smoothstep(.028,.031,r));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  dome.renderOrder = 400
  scene.add(dome)
  const sea = new T.Mesh(
    new T.PlaneGeometry(1560, 156),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader:
        common +
        `void main(){
      vec3 view=cameraPosition-world;float dist=length(view);vec3 eye=normalize(view);
      vec2 uv=world.xz*vec2(.033,.066);
      vec2 a=texture2D(waves,uv+vec2(.012,-.021)*t).rg-.5;
      vec2 b=texture2D(waves,uv.yx*2.22+vec2(.038,.014)*t).gr-.5;
      vec2 slope=(a*.64+b*.32)*mix(1.,.48,smoothstep(6.,260.,dist));
      vec3 norm=normalize(vec3(slope.x,1.,slope.y));vec3 ray=reflect(-eye,norm);
      float fres=pow(1.-max(0.,dot(eye,norm)),3.);
      vec3 c=mix(vec3(.013,.12,.17),vec3(.018,.245,.29),clamp(.5+slope.x*2.,0.,1.));
      c=mix(c,sky(ray),(.13+.63*fres)*smoothstep(-.16,.28,ray.y));
      float sun=max(dot(ray,lightDir),0.);
      c+=vec3(1.,.54,.23)*(3.*pow(sun,600.)+.3*pow(sun,45.));
      c=mix(c,vec3(.91,.65,.50),smoothstep(85.,430.,dist));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  sea.rotation.x = -Math.PI / 2
  sea.position.set(0, -0.65, 78)
  scene.add(sea)
  // Paired wings share a single dynamic buffer, to keep the skyline in motion even on low detail.
  const gulls = new T.BufferGeometry(),
    v = new Float32Array(18 * 28)
  const attr = new T.BufferAttribute(v, 3)
  gulls.setAttribute('position', attr)
  const flock = new T.Mesh(gulls, new T.MeshBasicMaterial({ color: 0x645464, side: T.DoubleSide }))
  flock.frustumCulled = false
  scene.add(flock)
  return (time: number, focus: T.Vector3, camera: T.Camera) => {
    uniforms.t.value = time
    dome.position.copy(camera.position)
    sun.target.position.copy(focus)
    sun.position.copy(focus).add(new T.Vector3(-148, 88, 101))
    for (let i = 0; i < 28; i++) {
      const a = i * 2.28 + time * (0.11 + (i % 4) * 0.018),
        x = Math.sin(a) * (14 + (i % 7) * 6) - i * 4 + 44,
        z = Math.cos(a) * 32 + 38,
        y = 10 + (i % 11) * 1.75 + 1.6 * Math.cos(a * 3.2)
      const dy = 0.19 + Math.max(0, Math.sin(time * 0.56 + i)) * 0.44 * Math.cos(time * 6 + i)
      for (const s of [-1, 1])
        v.set(
          [
            x,
            y,
            z,
            x + 0.3 * Math.cos(a),
            y + 0.04,
            z - 0.3 * Math.sin(a),
            x + s * 0.84 * Math.sin(a),
            y + dy,
            z + s * 0.84 * Math.cos(a),
          ],
          i * 18 + (s === 1 ? 9 : 0),
        )
    }
    attr.needsUpdate = true
  }
}
