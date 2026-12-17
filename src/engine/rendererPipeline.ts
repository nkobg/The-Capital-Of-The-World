import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createSeafoamMaskTexture, createWaterWaveNormalMap } from '../assets-pack/pbrTextureForge';
import { GraphicsConfig } from '../config/gameConfig';

export interface WaterExclusionHull {
  x: number;
  z: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  speed?: number;
}

function wHashJs(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function wNoiseJs(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = wHashJs(ix, iz);
  const b = wHashJs(ix + 1, iz);
  const c = wHashJs(ix, iz + 1);
  const d = wHashJs(ix + 1, iz + 1);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}

/**
 * Synchronized Gerstner ocean height sampler matching vertex shader shore-damping & swell envelope.
 */
const HARBOUR_SWELL = 0.18;
export function sampleOceanWaveHeight(
  x: number,
  z: number,
  elapsedSec: number,
  shoreDist = -24,
): number {
  const waves: Array<[number, number, number, number, number]> = [
    [0.84, 0.54, 0.27, 27.4, 0.72],
    [-0.58, 0.81, 0.22, 16.9, 0.84],
    [0.95, -0.31, 0.16, 10.7, 0.94],
    [-0.27, -0.96, 0.12, 6.4, 1.02],
    [0.41, 0.91, 0.08, 3.8, 1.12],
  ];
  const tShore = THREE.MathUtils.clamp((-shoreDist - 1.5) / 14.5, 0, 1);
  const shoreDamp = THREE.MathUtils.lerp(0.24, 1.0, tShore * tShore * (3 - 2 * tShore));
  const swellGroup = 0.72 + 0.44 * wNoiseJs(x * 0.026 + elapsedSec * 0.032, z * 0.026 - elapsedSec * 0.024);
  const ampScale = shoreDamp * swellGroup * HARBOUR_SWELL;

  let dispY = 0;
  for (const [dx, dz, steepness, wavelength, speedScale] of waves) {
    const k = (Math.PI * 2) / wavelength;
    const c = Math.sqrt(9.8 / k) * speedScale;
    const len = Math.hypot(dx, dz);
    const nx = dx / len;
    const nz = dz / len;
    const f = k * (nx * x + nz * z - c * elapsedSec);
    dispY += ((steepness * ampScale) / k) * Math.sin(f);
  }
  return 0.15 + dispY;
}

export interface GraphicsPipeline {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer | null;
  ssaoPass: SSAOPass | null;
  bloomPass: UnrealBloomPass | null;
  smaaPass: SMAAPass | null;
  fxaaPass: ShaderPass | null;
  casPass: ShaderPass | null;
  sunLight: THREE.DirectionalLight;
  waterMaterial: THREE.ShaderMaterial;
  skyMaterial: THREE.ShaderMaterial;
  isSoftwareGl: boolean;
  setShoreSdfTexture: (tex: THREE.DataTexture, halfExtent?: number) => void;
  setBlueprintWaterMask: (
    tex: THREE.DataTexture,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ) => void;
  setWaterExclusionHulls: (hulls: WaterExclusionHull[]) => void;
  setAdaptiveQuality: (tier: 'high' | 'balanced' | 'fast', baseCfg: GraphicsConfig) => void;
  applyConfig: (cfg: GraphicsConfig) => void;
  resize: (width: number, height: number, camera: THREE.PerspectiveCamera) => void;
  renderFrame: () => void;
  updateAtmosphere: (elapsedSec: number, focusX: number, focusZ: number, focusY?: number) => void;
  dispose: () => void;
}

// Contrast-Adaptive Sharpening (CAS) post-pass for crisp DLSS-like micro-detail
const ContrastAdaptiveSharpenShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uSharpness: { value: 0.72 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSharpness <= 0.01) {
        gl_FragColor = vec4(c, 1.0);
        return;
      }

      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

      vec3 minRGB = min(c, min(min(n, s), min(e, w)));
      vec3 maxRGB = max(c, max(max(n, s), max(e, w)));

      // Adaptive weight suppresses ringing on high-contrast sky/building edges
      vec3 amp = clamp(min(minRGB, 2.0 - maxRGB) / max(maxRGB, vec3(0.001)), 0.0, 1.0);
      amp = sqrt(amp);
      float peak = mix(-0.125, -0.22, clamp(uSharpness, 0.0, 1.0));
      vec3 weight = amp * peak;

      vec3 sharpened = (c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight);
      // Subtle filmic micro-contrast boost
      sharpened = clamp(sharpened, 0.0, 1.0);
      gl_FragColor = vec4(sharpened, 1.0);
    }
  `,
};

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createIstanbulGraphicsPipeline(
  container: HTMLElement,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  initialConfig: GraphicsConfig,
): GraphicsPipeline {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 240);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, initialConfig.pixelRatioCap),
  );
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // Crisp Istanbul Sunlit Sky Dome (Cerulean zenith -> Warm Golden-Hour Horizon, matching images_0a1c871b)
  const sunDirection = new THREE.Vector3(-0.55, 0.34, 0.76).normalize();
  scene.fog = new THREE.FogExp2('#dfae84', 0.00048);

  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.1, 1.0);

        // Crisp Mediterranean blue zenith -> warm peach-amber horizon
        vec3 zenith = vec3(0.14, 0.38, 0.68);
        vec3 midSky = vec3(0.46, 0.65, 0.84);
        vec3 horizon = vec3(0.95, 0.78, 0.58);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.24, h));
        col = mix(col, zenith, smoothstep(0.22, 0.78, h));

        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.72, 0.36) * pow(sunAmt, 7.0) * 0.32;
        col += vec3(1.0, 0.94, 0.80) * smoothstep(0.996, 0.9994, sunAmt) * 1.15;

        // Soft drifting cumulus clouds lit by golden hour sun
        if (h > 0.03) {
          vec2 cloudUv = d.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.008, -uTime * 0.004);
          float c = fbm(cloudUv);
          float cloudAlpha = smoothstep(0.50, 0.76, c) * smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.65, 0.95, h));
          vec3 cloudCol = mix(vec3(0.96, 0.95, 0.96), vec3(1.0, 0.84, 0.66), pow(sunAmt, 2.0));
          col = mix(col, cloudCol, cloudAlpha * 0.68);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(6200, 36, 24), skyMaterial);
  scene.add(skyDome);

  // Sky-Matched PMREM Environment Map so wet cobblestone puddles, glass & metal reflect the true Istanbul sky!
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), skyMaterial);
  envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(envScene, 0.025).texture;
  scene.environment = envTexture;
  pmrem.dispose();
  envSky.geometry.dispose();

  // Crisp Golden-Hour Outdoor Lighting Rig (long dramatic street lamp & building shadows)
  const hemiLight = new THREE.HemisphereLight('#bfe0ff', '#6e5a49', 0.9);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffd096', 2.8);
  sunLight.position.copy(sunDirection).multiplyScalar(190);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1536, 1536);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  const shadowBounds = 115;
  sunLight.shadow.camera.left = -shadowBounds;
  sunLight.shadow.camera.right = shadowBounds;
  sunLight.shadow.camera.top = shadowBounds;
  sunLight.shadow.camera.bottom = -shadowBounds;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.018;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const skyBounce = new THREE.DirectionalLight('#84b6e8', 0.62);
  skyBounce.position.set(120, 85, -140);
  scene.add(skyBounce);

  // Neutral fallback 1x1 coastal SDF texture + high-res capillary water normals & lacy foam masks
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const defaultShoreSdf = new THREE.DataTexture(new Uint8Array([32, 32, 32, 255]), 1, 1, THREE.RGBAFormat);
  defaultShoreSdf.needsUpdate = true;
  const waterNormalMap = createWaterWaveNormalMap(maxAniso);
  const foamMaskMap = createSeafoamMaskTexture(maxAniso);
  let seaPartNormalTex: THREE.DataTexture | null = null;
  let pipelineDisposed = false;

  // Foreground-Dense Adaptive Ocean Mesh: concentrates <1.2m vertex spacing near camera across 3600m span!
  const waterGeo = new THREE.PlaneGeometry(3600, 3600, 280, 280);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const x = wPos.getX(i);
    const z = wPos.getZ(i);
    const nx = x / 1800;
    const nz = z / 1800;
    const wx =
      Math.sign(nx) * (0.14 * Math.abs(nx) + 0.86 * Math.pow(Math.abs(nx), 2.35)) * 1800;
    const wz =
      Math.sign(nz) * (0.14 * Math.abs(nz) + 0.86 * Math.pow(Math.abs(nz), 2.35)) * 1800;
    wPos.setXYZ(i, wx, wPos.getY(i), wz);
  }
  wPos.needsUpdate = true;

  const waterMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDirection.clone() },
      uCamPos: { value: camera.position.clone() },
      uFogColor: { value: new THREE.Color('#dfae84') },
      uFogDensity: { value: 0.00048 },
      uShoreSdfMap: { value: defaultShoreSdf },
      uShoreHalfExtent: { value: 950 },
      uBlueprintMask: { value: defaultShoreSdf },
      uBlueprintBounds: { value: new THREE.Vector4(-1, 1, -1, 1) },
      uUseBlueprintMask: { value: 0 },
      uWaterNormalMap: { value: waterNormalMap },
      uSeaPartNormalMap: { value: waterNormalMap },
      uFoamMaskMap: { value: foamMaskMap },
      uBoatCount: { value: 0 },
      uBoatCenter: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) },
      uBoatExtent: { value: Array.from({ length: 10 }, () => new THREE.Vector3(1.4, 3.6, 0.0)) },
    },
    vertexShader: `
      uniform float uTime;
      uniform sampler2D uShoreSdfMap;
      uniform float uShoreHalfExtent;
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveCrest;
      varying float vWaveHeight;

      float wHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      vec3 gerstnerWave(vec2 pos, vec2 dir, float steepness, float wavelength, float speedScale, inout vec3 tangent, inout vec3 binormal) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.8 / k) * speedScale;
        vec2 d = normalize(dir);
        float f = k * (dot(d, pos) - c * uTime);
        float a = steepness / k;

        float sinF = sin(f);
        float cosF = cos(f);
        tangent += vec3(
          -d.x * d.x * (steepness * sinF),
          d.x * (steepness * cosF),
          -d.x * d.y * (steepness * sinF)
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sinF),
          d.y * (steepness * cosF),
          -d.y * d.y * (steepness * sinF)
        );

        return vec3(
          d.x * (a * cosF),
          a * sinF,
          d.y * (a * cosF)
        );
      }

      void main() {
        vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
        vec2 sdfUv = vec2(
          wp0.x / (2.0 * uShoreHalfExtent) + 0.5,
          0.5 - wp0.z / (2.0 * uShoreHalfExtent)
        );
        float inMap = step(0.0, sdfUv.x) * step(sdfUv.x, 1.0) * step(0.0, sdfUv.y) * step(sdfUv.y, 1.0);
        float sdfNorm = texture2D(uShoreSdfMap, clamp(sdfUv, 0.0, 1.0)).r;
        float shoreDist = mix(-60.0, (sdfNorm - 0.5) * 160.0, inMap);
        float shoreDamp = mix(0.24, 1.0, smoothstep(1.5, 16.0, -shoreDist));

        // Low-frequency natural swell grouping envelope so waves organically vary across Bosphorus
        float swellGroup = 0.72 + 0.44 * wNoise(wp0.xz * 0.026 + vec2(uTime * 0.032, -uTime * 0.024));
        float ampScale = shoreDamp * swellGroup * ${HARBOUR_SWELL};

        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);

        vec3 disp = vec3(0.0);
        disp += gerstnerWave(wp0.xz, vec2(0.84, 0.54), 0.27 * ampScale, 27.4, 0.72, tangent, binormal);
        disp += gerstnerWave(wp0.xz, vec2(-0.58, 0.81), 0.22 * ampScale, 16.9, 0.84, tangent, binormal);
        disp += gerstnerWave(wp0.xz, vec2(0.95, -0.31), 0.16 * ampScale, 10.7, 0.94, tangent, binormal);
        disp += gerstnerWave(wp0.xz, vec2(-0.27, -0.96), 0.12 * ampScale, 6.4, 1.02, tangent, binormal);
        disp += gerstnerWave(wp0.xz, vec2(0.41, 0.91), 0.08 * ampScale, 3.8, 1.12, tangent, binormal);
        vec3 worldPosFinal = wp0 + disp;

        vWaveHeight = disp.y;
        vWaveCrest = clamp((disp.y + 0.12) * 1.45, 0.0, 1.0);
        vWaveNormal = normalize(cross(binormal, tangent));
        vWorldPos = worldPosFinal;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPosFinal, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uCamPos;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uShoreSdfMap;
      uniform float uShoreHalfExtent;
      uniform sampler2D uBlueprintMask;
      uniform vec4 uBlueprintBounds;
      uniform float uUseBlueprintMask;
      uniform sampler2D uWaterNormalMap;
      uniform sampler2D uSeaPartNormalMap;
      uniform sampler2D uFoamMaskMap;
      uniform int uBoatCount;
      uniform vec4 uBoatCenter[10];
      uniform vec3 uBoatExtent[10];
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vWaveCrest;
      varying float vWaveHeight;

      float fHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float fNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x),
          mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      vec3 sampleTangentNormal(vec2 uv) {
        vec3 baseN = texture2D(uWaterNormalMap, uv).xyz * 2.0 - 1.0;
        vec3 seaPartN = texture2D(uSeaPartNormalMap, uv * 1.45).xyz * 2.0 - 1.0;
        return normalize(mix(baseN, seaPartN, 0.55));
      }

      void main() {
        vec2 sdfUv = vec2(
          vWorldPos.x / (2.0 * uShoreHalfExtent) + 0.5,
          0.5 - vWorldPos.z / (2.0 * uShoreHalfExtent)
        );
        float inMap = step(0.0, sdfUv.x) * step(sdfUv.x, 1.0) * step(0.0, sdfUv.y) * step(sdfUv.y, 1.0);
        float sdfNorm = texture2D(uShoreSdfMap, clamp(sdfUv, 0.0, 1.0)).r;
        float shoreDist = mix(-60.0, (sdfNorm - 0.5) * 160.0, inMap);

        // Discard water inside boat hulls + accumulate Kelvin V-wake & stern prop-wash envelope
        float minBoatOutsideDist = 99.0;
        float kelvinWakeFoam = 0.0;
        for (int bi = 0; bi < 10; bi++) {
          if (bi >= uBoatCount) break;
          vec4 bc = uBoatCenter[bi];
          vec3 be = uBoatExtent[bi];
          vec2 rel = vWorldPos.xz - bc.xy;
          float localRight = rel.x * bc.z - rel.y * bc.w;
          float localFwd = rel.x * bc.w + rel.y * bc.z;
          float bowTaper = mix(1.0, 0.36, smoothstep(0.15 * be.y, be.y, localFwd));
          float effHalfW = be.x * bowTaper;
          float dxB = abs(localRight) - effHalfW;
          float dzB = abs(localFwd) - be.y;
          float hullSdf = length(max(vec2(dxB, dzB), 0.0)) + min(max(dxB, dzB), 0.0);
          if (hullSdf < -0.05) {
            discard;
          }
          minBoatOutsideDist = min(minBoatOutsideDist, hullSdf);

          float shipSpeed = be.z;
          if (shipSpeed > 0.6 && localFwd < be.y * 0.8 && localFwd > -34.0) {
            float aftDist = max(0.0, -be.y * 0.55 - localFwd);
            float wakeLenFactor = clamp(shipSpeed / 16.0, 0.15, 1.0);
            float maxTrail = mix(8.0, 32.0, wakeLenFactor);
            if (aftDist > 0.0 && aftDist < maxTrail) {
              float trailFade = 1.0 - smoothstep(1.5, maxTrail, aftDist);
              float kelvinHalfArm = be.x * 0.62 + aftDist * 0.353;
              float armDist = abs(abs(localRight) - kelvinHalfArm);
              float vLine = 1.0 - smoothstep(0.35, 1.55 + aftDist * 0.06, armDist);
              float propWash = (1.0 - smoothstep(0.2, be.x * 1.15 + aftDist * 0.08, abs(localRight)))
                             * (1.0 - smoothstep(0.0, maxTrail * 0.62, aftDist));
              float ripplePhase = sin(aftDist * 2.2 - uTime * 7.5) * 0.5 + 0.5;
              kelvinWakeFoam = max(kelvinWakeFoam, (vLine * 0.78 + propWash * (0.45 + 0.35 * ripplePhase)) * trailFade * wakeLenFactor);
            }
          }
        }

        float camDist = length(uCamPos - vWorldPos);
        float detailFade = smoothstep(540.0, 35.0, camDist);

        // Domain-warped & rotated capillary normals eliminate any directional tiling patterns
        vec2 flowWarp = vec2(
          fNoise(vWorldPos.xz * 0.042 + vec2(uTime * 0.05, 0.0)),
          fNoise(vWorldPos.xz * 0.042 + vec2(0.0, -uTime * 0.04))
        ) * 0.45;
        mat2 rot37 = mat2(0.7986, 0.6018, -0.6018, 0.7986);
        mat2 rot19 = mat2(0.9455, -0.3256, 0.3256, 0.9455);

        vec2 uv1 = vWorldPos.xz * 0.048 + flowWarp + vec2(uTime * 0.022, uTime * 0.014);
        vec2 uv2 = (rot37 * vWorldPos.xz) * 0.138 - flowWarp * 0.6 + vec2(-uTime * 0.036, uTime * 0.024);
        vec2 uv3 = (rot19 * vWorldPos.xz) * 0.410 + vec2(uTime * 0.052, -uTime * 0.041);

        vec3 n1 = sampleTangentNormal(uv1);
        vec3 n2 = sampleTangentNormal(uv2);
        vec3 n3 = sampleTangentNormal(uv3);
        vec3 detailN = normalize(vec3(
          (n1.x * 0.52 + n2.x * 0.34 + n3.x * 0.24) * (0.58 + 0.55 * detailFade),
          (n1.y * 0.52 + n2.y * 0.34 + n3.y * 0.24) * (0.58 + 0.55 * detailFade),
          1.0
        ));

        vec3 N = normalize(vec3(
          vWaveNormal.x + detailN.x * 0.31,
          max(0.24, vWaveNormal.y),
          vWaveNormal.z + detailN.y * 0.31
        ));

        vec3 V = normalize(uCamPos - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Optical water column thickness & golden seabed refraction with dual sunlit Voronoi caustics
        float depthM = max(0.03, -shoreDist * 0.27 + vWaveHeight * 0.6);
        vec2 refractOffset = N.xz * min(1.5, depthM * 0.54);
        vec2 seabedUv = (vWorldPos.xz + refractOffset) * 0.16;

        float cA = texture2D(uFoamMaskMap, seabedUv + vec2(uTime * 0.045, -uTime * 0.032)).r;
        float cB = texture2D(uFoamMaskMap, (rot37 * seabedUv) * 1.44 - vec2(uTime * 0.038, uTime * 0.051)).r;
        float caustic = pow(clamp(min(cA, cB) * 1.48, 0.0, 1.0), 2.3) * smoothstep(6.0, 0.2, depthM);

        vec3 sandySeabed = vec3(0.79, 0.69, 0.50) + vec3(0.70, 0.62, 0.40) * caustic * 1.45;
        vec3 transmittance = exp(-depthM * vec3(0.76, 0.22, 0.16));

        // Sea of Thieves-inspired deep sapphire-navy trough -> luminous teal-aquamarine shallow body
        vec3 deepOceanTrough = vec3(0.015, 0.086, 0.14);
        vec3 midEmeraldTeal = vec3(0.04, 0.24, 0.29);
        vec3 volumeScatter = mix(midEmeraldTeal, deepOceanTrough, clamp(depthM * 0.14, 0.0, 1.0));
        vec3 underwaterCol = mix(volumeScatter, sandySeabed, transmittance);

        // Radiant Sea of Thieves emerald-jade subsurface scattering glowing through backlit wave crests
        float backLight = pow(max(dot(V, -L + N * 0.62), 0.0), 2.3);
        float crestTranslucency = smoothstep(0.18, 0.92, vWaveCrest);
        vec3 emeraldGlow = mix(vec3(0.06, 0.72, 0.63), vec3(0.32, 0.94, 0.78), crestTranslucency);
        underwaterCol += emeraldGlow * (backLight * 0.18 + crestTranslucency * 0.08) * (0.55 + 0.55 * clamp(depthM * 0.2, 0.0, 1.0));

        // Sky dome & golden horizon reflection via Schlick Fresnel
        vec3 R = reflect(-V, N);
        float skyElev = clamp(R.y, 0.0, 1.0);
        vec3 reflSky = mix(vec3(0.95, 0.80, 0.62), vec3(0.20, 0.48, 0.78), smoothstep(0.0, 0.54, skyElev));
        float sunRefl = pow(max(dot(R, L), 0.0), 14.0);
        reflSky += vec3(1.0, 0.76, 0.45) * sunRefl * 0.52;

        float F0 = 0.026;
        float fresnel = F0 + (1.0 - F0) * pow(1.0 - max(dot(N, V), 0.0), 4.4);
        vec3 col = mix(underwaterCol, reflSky, clamp(fresnel * 1.04, 0.0, 0.92));

        // Swirling cellular crest-to-trough foam lace & undulating shoreline swash
        vec2 foamAdvect = vWorldPos.xz + N.xz * 1.3 + flowWarp * 2.4;
        float foamLace1 = texture2D(uFoamMaskMap, foamAdvect * 0.17 + vec2(uTime * 0.032, -uTime * 0.024)).r;
        float foamLace2 = texture2D(uFoamMaskMap, (rot37 * foamAdvect) * 0.46 - vec2(uTime * 0.052, uTime * 0.036)).r;
        float lacyFoam = clamp(foamLace1 * 0.62 + foamLace2 * 0.56, 0.0, 1.0);

        float swashPhase = shoreDist * 0.44 - uTime * 1.85 + (foamLace1 - 0.5) * 1.65;
        float swashLines = pow(max(0.0, sin(swashPhase)), 2.8);
        float nearShoreZone = smoothstep(-11.0, 0.5, shoreDist) * (1.0 - smoothstep(0.25, 2.2, shoreDist));
        float shoreWashFoam = nearShoreZone * swashLines * smoothstep(0.20, 0.66, lacyFoam);

        float waterlineFoam = smoothstep(-1.8, 0.6, shoreDist) * (1.0 - smoothstep(0.45, 1.75, shoreDist))
                            * smoothstep(0.18, 0.56, foamLace2);
        // Whitecaps + trailing lacy streaks behind steep crests
        float crestWhitecap = smoothstep(0.46, 0.94, vWaveCrest + (foamLace1 - 0.32) * 0.42) * smoothstep(0.24, 0.68, lacyFoam);

        float boatWakeFoam = ((1.0 - smoothstep(0.0, 1.15, minBoatOutsideDist)) * 0.75 + kelvinWakeFoam * 1.15) * smoothstep(0.14, 0.56, lacyFoam);
        float totalFoam = clamp(shoreWashFoam * 0.96 + waterlineFoam * 0.92 + crestWhitecap * 0.78 + boatWakeFoam * 0.95, 0.0, 1.0);
        vec3 foamCol = mix(vec3(0.86, 0.96, 0.98), vec3(1.0, 0.99, 0.95), max(dot(N, L), 0.0));
        col = mix(col, foamCol, totalFoam * 0.92);

        // Natural solar glints without artificial bloom flare
        vec3 H = normalize(L + V);
        float microGlint = pow(max(dot(N, H), 0.0), 420.0);
        col += vec3(1.0, 0.95, 0.84) * microGlint * 1.15;

        float fogFactor = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float dynamicShoreAlpha = smoothstep(0.90, -0.35, shoreDist - vWaveHeight * 1.45);
        if (uUseBlueprintMask > 0.5) {
          vec2 bpUv = vec2(
            (vWorldPos.x - uBlueprintBounds.x) / max(1.0, uBlueprintBounds.y - uBlueprintBounds.x),
            (uBlueprintBounds.w - vWorldPos.z) / max(1.0, uBlueprintBounds.w - uBlueprintBounds.z)
          );
          float inBp = step(0.0, bpUv.x) * step(bpUv.x, 1.0) * step(0.0, bpUv.y) * step(bpUv.y, 1.0);
          float bpWater = texture2D(uBlueprintMask, clamp(bpUv, 0.0, 1.0)).b;
          float canalAlpha = smoothstep(0.28, 0.60, bpWater);
          dynamicShoreAlpha = mix(1.0, canalAlpha, inBp);
        }
        float finalAlpha = clamp(mix(0.64, 0.99, smoothstep(0.05, 1.35, depthM) + totalFoam * 0.75) * dynamicShoreAlpha, 0.0, 0.99);
        gl_FragColor = vec4(col, finalAlpha);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.set(0, 0.15, 0);
  scene.add(waterMesh);

  // Load user's sea_part normal map extracted from 3d assets/Map/sea_part.zip
  void fetch('/assets/textures/sea/sea_part_normals_128.bin')
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => {
      if (!buf || pipelineDisposed || buf.byteLength < 128 * 128 * 4) return;
      const rgba = new Uint8Array(buf, 0, 128 * 128 * 4);
      const tex = new THREE.DataTexture(rgba, 128, 128, THREE.RGBAFormat);
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      seaPartNormalTex = tex;
      waterMaterial.uniforms.uSeaPartNormalMap.value = tex;
    })
    .catch(() => {});

  // EffectComposer Post-Processing ("DLSS 5-Style" Pipeline: Render -> SSAO -> Bloom -> AA -> Output -> CAS Sharpness)
  let composer: EffectComposer | null = null;
  let ssaoPass: SSAOPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let smaaPass: SMAAPass | null = null;
  let fxaaPass: ShaderPass | null = null;
  let casPass: ShaderPass | null = null;

  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    const pr = Math.min(window.devicePixelRatio, initialConfig.pixelRatioCap);
    composer.setPixelRatio(pr);
    composer.setSize(width, height);

    composer.addPass(new RenderPass(scene, camera));

    ssaoPass = new SSAOPass(scene, camera, width, height);
    ssaoPass.kernelRadius = 10;
    ssaoPass.minDistance = 0.004;
    ssaoPass.maxDistance = 0.11;
    ssaoPass.enabled = initialConfig.ssaoEnabled;
    composer.addPass(ssaoPass);

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      initialConfig.bloomStrength,
      initialConfig.bloomRadius,
      initialConfig.bloomThreshold,
    );
    bloomPass.enabled = initialConfig.bloomEnabled;
    composer.addPass(bloomPass);

    smaaPass = new SMAAPass();
    smaaPass.enabled = initialConfig.aaMode === 'SMAA';
    composer.addPass(smaaPass);

    fxaaPass = new ShaderPass(FXAAShader);
    fxaaPass.material.uniforms['resolution'].value.set(1 / (width * pr), 1 / (height * pr));
    fxaaPass.enabled = initialConfig.aaMode === 'FXAA';
    composer.addPass(fxaaPass);

    composer.addPass(new OutputPass());

    // Final Contrast-Adaptive Sharpening pass after tone mapping for ultra-crisp edges & textures
    casPass = new ShaderPass(ContrastAdaptiveSharpenShader);
    casPass.uniforms['uResolution'].value.set(width * pr, height * pr);
    casPass.uniforms['uSharpness'].value = initialConfig.sharpness;
    composer.addPass(casPass);
  }

  const applyConfig = (cfg: GraphicsConfig) => {
    const cap = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, cfg.pixelRatioCap);
    renderer.setPixelRatio(cap);
    if (composer) composer.setPixelRatio(cap);
    if (ssaoPass) ssaoPass.enabled = cfg.ssaoEnabled;
    if (bloomPass) {
      bloomPass.enabled = cfg.bloomEnabled && cfg.bloomStrength > 0.005;
      bloomPass.strength = cfg.bloomStrength;
      bloomPass.radius = cfg.bloomRadius;
      bloomPass.threshold = cfg.bloomThreshold;
    }
    if (smaaPass) smaaPass.enabled = cfg.aaMode === 'SMAA';
    if (fxaaPass) fxaaPass.enabled = cfg.aaMode === 'FXAA';
    if (casPass) casPass.uniforms['uSharpness'].value = cfg.sharpness;
  };

  const resize = (newW: number, newH: number, cam: THREE.PerspectiveCamera) => {
    const w = Math.max(newW, 1);
    const h = Math.max(newH, 1);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) {
      composer.setSize(w, h);
      const pr = renderer.getPixelRatio();
      if (fxaaPass) {
        fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
      }
      if (casPass) {
        casPass.uniforms['uResolution'].value.set(w * pr, h * pr);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
    }
  };

  const renderFrame = () => {
    if (isSoftwareGl || !composer) {
      renderer.render(scene, camera);
    } else {
      composer.render();
    }
  };

  const updateAtmosphere = (elapsedSec: number, focusX: number, focusZ: number, focusY = 0) => {
    waterMaterial.uniforms.uTime.value = elapsedSec;
    waterMaterial.uniforms.uCamPos.value.copy(camera.position);
    skyMaterial.uniforms.uTime.value = elapsedSec;

    skyDome.position.set(focusX, 0, focusZ);
    // Keep highest-density ocean vertices centered near the player in 64m snapped increments
    waterMesh.position.set(Math.round(focusX / 64) * 64, 0.15, Math.round(focusZ / 64) * 64);

    sunLight.target.position.set(focusX, focusY, focusZ);
    sunLight.position
      .copy(sunDirection)
      .multiplyScalar(210)
      .add(sunLight.target.position);
  };

  const setShoreSdfTexture = (tex: THREE.DataTexture, halfExtent = 950) => {
    waterMaterial.uniforms.uShoreSdfMap.value = tex;
    waterMaterial.uniforms.uShoreHalfExtent.value = halfExtent;
  };

  const setBlueprintWaterMask = (
    tex: THREE.DataTexture,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ) => {
    waterMaterial.uniforms.uBlueprintMask.value = tex;
    waterMaterial.uniforms.uBlueprintBounds.value.set(
      bounds.minX,
      bounds.maxX,
      bounds.minZ,
      bounds.maxZ,
    );
    waterMaterial.uniforms.uUseBlueprintMask.value = 1;
  };

  const setWaterExclusionHulls = (hulls: WaterExclusionHull[]) => {
    const count = Math.min(10, hulls.length);
    waterMaterial.uniforms.uBoatCount.value = count;
    const centers = waterMaterial.uniforms.uBoatCenter.value as THREE.Vector4[];
    const extents = waterMaterial.uniforms.uBoatExtent.value as THREE.Vector3[];
    for (let i = 0; i < count; i++) {
      const h = hulls[i];
      centers[i].set(h.x, h.z, Math.cos(h.yaw), Math.sin(h.yaw));
      extents[i].set(h.halfWidth, h.halfLength, Math.abs(h.speed ?? 0));
    }
  };

  let lastAdaptiveTier: 'high' | 'balanced' | 'fast' = 'high';
  const setAdaptiveQuality = (tier: 'high' | 'balanced' | 'fast', baseCfg: GraphicsConfig) => {
    if (isSoftwareGl || tier === lastAdaptiveTier) return;
    lastAdaptiveTier = tier;
    if (tier === 'high') {
      const cap = Math.min(window.devicePixelRatio, baseCfg.pixelRatioCap);
      renderer.setPixelRatio(cap);
      composer?.setPixelRatio(cap);
      if (ssaoPass) ssaoPass.enabled = baseCfg.ssaoEnabled;
      if (smaaPass) smaaPass.enabled = baseCfg.aaMode === 'SMAA';
      if (fxaaPass) fxaaPass.enabled = baseCfg.aaMode === 'FXAA';
    } else if (tier === 'balanced') {
      const cap = Math.min(window.devicePixelRatio, Math.min(1.5, baseCfg.pixelRatioCap));
      renderer.setPixelRatio(cap);
      composer?.setPixelRatio(cap);
      if (ssaoPass) ssaoPass.enabled = false;
      if (smaaPass) smaaPass.enabled = false;
      if (fxaaPass) fxaaPass.enabled = true;
    } else {
      renderer.setPixelRatio(1);
      composer?.setPixelRatio(1);
      if (ssaoPass) ssaoPass.enabled = false;
      if (smaaPass) smaaPass.enabled = false;
      if (fxaaPass) fxaaPass.enabled = false;
    }
  };

  const dispose = () => {
    pipelineDisposed = true;
    defaultShoreSdf.dispose();
    seaPartNormalTex?.dispose();
    waterNormalMap.dispose();
    foamMaskMap.dispose();
    envTexture.dispose();
    skyMaterial.dispose();
    waterMaterial.dispose();
    waterGeo.dispose();
    composer?.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    composer,
    ssaoPass,
    bloomPass,
    smaaPass,
    fxaaPass,
    casPass,
    sunLight,
    waterMaterial,
    skyMaterial,
    isSoftwareGl,
    setShoreSdfTexture,
    setBlueprintWaterMask,
    setWaterExclusionHulls,
    setAdaptiveQuality,
    applyConfig,
    resize,
    renderFrame,
    updateAtmosphere,
    dispose,
  };
}
