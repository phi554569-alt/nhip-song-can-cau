/**
 * Zero-Dependency Pure WebGL 1.0 3D Scenic Engine:
 * - Procedural 3D Sky Dome (day/dawn/dusk/night gradients, sun/moon halo, twinkling stars, clouds)
 * - Flat-shaded & emissive 3D Low-Poly Worlds for all 8 fishing zones
 * - Real-time Planar Water Reflection FBO (512×256) mirroring 3D mountains, cabins, waterfalls,
 *   lighthouse beams, mangrove roots, boats & Aurora Borealis onto the water
 * - GPU Water Surface Shader combining real 3D Fresnel reflections + live 2D double-buffered
 *   ripple normals + refracted underwater lakebed/caustics/fish shadows!
 * - Subtle 3/4 dynamic camera sway following aim & fish surges
 * - Built-in 3D snapshot renderer for all 8 Map tiles & Zone Detail Popup!
 */

import { WATER_CONFIG } from '../../config/constants.js?v=21';
import { buildFarmDynamicMesh, buildFarmStaticMesh, getFarmStaticSignature } from './farmScene3d.js?v=21';
import { Mat4, MeshBuilder, VERTEX_STRIDE, hexRgb } from './math3d.js?v=21';
import { appendAngler3D, appendBoat3D, appendCampExtras3D, appendCrabTraps3D, appendPet3D } from './models3d.js?v=21';
import { getZoneDeckY, getZoneScene3D } from './zoneScenes3d.js?v=21';

const SKY_VS = `
attribute vec2 aQuad;
varying vec2 vNdc;
void main() {
  vNdc = aQuad;
  gl_Position = vec4(aQuad, 0.9999, 1.0);
}
`;

const SKY_FS = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uDaylight;
uniform float uStarAlpha;
uniform float uCloudCover;
uniform float uRainIntensity;
uniform float uTime;
uniform float uCamYaw;
uniform float uFlipped;
uniform float uHorizonNdc;
uniform float uBloodMoon;
uniform float uAuroraSurge;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  v += 0.50 * noise(p);
  v += 0.27 * noise(p * 2.07 + vec2(3.1, 1.7));
  v += 0.14 * noise(p * 4.25 - vec2(1.4, 2.3));
  v += 0.07 * noise(p * 8.4 + vec2(5.2, -3.1));
  return v;
}

void main() {
  float horizonNdc = uFlipped > 0.5 ? -uHorizonNdc : uHorizonNdc;
  float elev = clamp((vNdc.y - horizonNdc) / 0.72, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(elev, 0.68));

  // Sun or Moon atmospheric Rayleigh/Mie scatter & glowing horizon band
  vec3 ray = normalize(vec3(vNdc.x * 1.15 + uCamYaw * 0.7, max(-0.08, (vNdc.y - horizonNdc) * 0.72), -1.0));
  vec3 sDir = normalize(uSunDir);
  float sunDot = max(0.0, dot(ray, sDir));
  float horizonGlow = exp(-elev * 5.2) * pow(sunDot, 2.2) * (1.0 - uRainIntensity * 0.68);
  col += uSunColor * horizonGlow * (0.28 + (1.0 - uDaylight) * 0.25);

  float halo = pow(sunDot, 9.0) * 0.44 + pow(sunDot, 72.0) * 0.55;
  float disc = smoothstep(0.9968, 0.9990, sunDot);
  vec3 celestialTint = uBloodMoon > 0.5 ? vec3(1.0, 0.16, 0.22) : uSunColor;
  float bloodDisc = uBloodMoon > 0.5 ? smoothstep(0.991, 0.996, sunDot) * 1.35 : 0.0;
  col += celestialTint * (halo * (1.0 - uCloudCover * 0.48) + (disc + bloodDisc) * (1.0 - uRainIntensity * 0.85));

  // Animated Aurora Borealis emerald-violet ribbons during Aurora Surge cosmic event!
  if (uAuroraSurge > 0.05 && elev > 0.08) {
    float ax = (vNdc.x + uCamYaw * 0.65) * 2.8;
    float wave1 = sin(ax * 2.2 + uTime * 0.65) * 0.14 + sin(ax * 4.5 - uTime * 0.4) * 0.07;
    float band1 = exp(-pow((elev - 0.44 - wave1) * 7.5, 2.0));
    float band2 = exp(-pow((elev - 0.58 + wave1 * 0.8) * 6.2, 2.0));
    float shimmer = 0.65 + 0.35 * sin(ax * 9.0 + uTime * 1.9);
    vec3 aurCol = mix(vec3(0.12, 0.96, 0.68), vec3(0.56, 0.28, 0.98), smoothstep(0.32, 0.68, elev));
    col += aurCol * (band1 * 0.62 + band2 * 0.42) * shimmer * uAuroraSurge * smoothstep(0.08, 0.24, elev);
  }

  // Twinkling multi-tint night stars + faint Milky Way band
  if (uStarAlpha > 0.02 && elev > 0.07) {
    float mw = exp(-pow((vNdc.x * 0.65 - elev * 0.9 + 0.28) * 3.8, 2.0)) * smoothstep(0.1, 0.55, elev);
    col += vec3(0.12, 0.18, 0.30) * mw * uStarAlpha * 0.55;
    vec2 starGrid = floor(vec2((vNdc.x + uCamYaw * 0.55) * 108.0, (vNdc.y - horizonNdc) * 76.0));
    float s = hash(starGrid);
    if (s > 0.989) {
      float tw = 0.45 + 0.55 * sin(uTime * 2.9 + s * 80.0);
      vec3 starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.95, 0.82), fract(s * 17.3));
      col += starTint * uStarAlpha * tw * smoothstep(0.07, 0.32, elev) * 1.15;
    }
  }

  // Dual-lit volumetric puffy clouds (sunlit bright tops + cool shadowed bellies)
  if (elev > 0.025) {
    vec2 cloudUv = vec2((vNdc.x + uCamYaw * 0.45) / (elev + 0.32), 1.12 / (elev + 0.32));
    cloudUv.x += uTime * (0.02 + uRainIntensity * 0.018);
    float n = fbm(cloudUv * 1.85);
    float nLit = fbm((cloudUv + vec2(-sDir.x * 0.055, -0.04)) * 1.85);
    float thresh = mix(0.64, 0.28, clamp(uCloudCover, 0.0, 1.0));
    float cMask = smoothstep(thresh, thresh + 0.24, n) * smoothstep(0.025, 0.22, elev);
    float crest = clamp((n - nLit) * 2.4 + 0.52, 0.0, 1.0);

    vec3 cloudDark = mix(vec3(0.14, 0.19, 0.28), vec3(0.54, 0.62, 0.72), uDaylight);
    cloudDark = mix(cloudDark, vec3(0.18, 0.22, 0.29), uRainIntensity * 0.75);
    vec3 cloudBright = mix(vec3(0.32, 0.38, 0.50), vec3(1.0, 0.98, 0.95), uDaylight);
    cloudBright = mix(cloudBright, uSunColor * 1.08, pow(sunDot, 3.5) * (0.55 - uRainIntensity * 0.35));
    cloudBright = mix(cloudBright, vec3(0.42, 0.48, 0.56), uRainIntensity * 0.62);

    vec3 cloudCol = mix(cloudDark, cloudBright, crest);
    col = mix(col, cloudCol, cMask * (0.48 + uCloudCover * 0.44));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

const MESH_VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aEmissive;

uniform mat4 uViewProj;

varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying float vEmissive;
varying float vWorldY;
varying float vDist;

void main() {
  vNormal = aNormal;
  vColor = aColor;
  vWorldPos = aPos;
  vEmissive = aEmissive;
  vWorldY = aPos.y;
  vec4 clipPos = uViewProj * vec4(aPos, 1.0);
  vDist = clipPos.w;
  gl_Position = clipPos;
}
`;

const MESH_FS = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorldPos;
varying float vEmissive;
varying float vWorldY;
varying float vDist;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uFogColor;
uniform float uDaylight;
uniform float uFogDensity;
uniform float uClipBelowWater;

void main() {
  if (uClipBelowWater > 0.5 && vWorldY < -0.08) discard;

  vec3 n = normalize(vNormal);
  vec3 l = normalize(uSunDir);
  vec3 v = normalize(uCamPos - vWorldPos);
  float ndl = max(0.0, dot(n, l));
  // Soft wrapped diffuse for painterly low-poly volume
  float wrapNdl = clamp((dot(n, l) + 0.25) / 1.25, 0.0, 1.0);

  // Three-point outdoor lighting: sky zenith fill + shimmering teal water bounce + direct sun
  float hemi = n.y * 0.5 + 0.5;
  float waterBounce = max(0.0, -n.y) * exp(-max(0.0, vWorldY) * 0.14);
  vec3 ambient = mix(vec3(0.13, 0.23, 0.30), uSkyTop * 0.72 + vec3(0.24), hemi) * (0.28 + uDaylight * 0.56);
  ambient += vec3(0.12, 0.34, 0.38) * waterBounce * (0.24 + uDaylight * 0.42);
  vec3 direct = uSunColor * mix(ndl, wrapNdl, 0.35) * (0.20 + uDaylight * 0.88);

  // Subtle sunlit silhouette rim light + crisp Blinn-Phong glossy sheen + wet shoreline AO!
  float rim = pow(1.0 - max(0.0, dot(n, v)), 3.2) * (0.25 + 0.75 * max(0.0, dot(v, -l)));
  vec3 rimCol = uSunColor * rim * (0.14 + uDaylight * 0.24);
  vec3 halfV = normalize(l + v);
  float spec = pow(max(0.0, dot(n, halfV)), 34.0) * (0.12 + uDaylight * 0.22);
  float waterAO = mix(0.76, 1.0, smoothstep(-0.08, 0.58, vWorldY));

  vec3 lit = vColor * (ambient + direct) * waterAO + rimCol + uSunColor * spec;

  // Emissive objects (cabin windows, lanterns, lighthouse lamp, aurora) glow vividly at dusk & night!
  float glowBoost = mix(1.38, 0.92, uDaylight);
  vec3 col = mix(lit, vColor * glowBoost, clamp(vEmissive, 0.0, 1.0));

  // Atmospheric distance fog + poetic low-lying valley mist hugging distant lake shore
  float distFog = 1.0 - exp(-pow(max(0.0, vDist) * uFogDensity, 1.5));
  float valleyMist = exp(-max(0.0, vWorldY) * 0.22) * smoothstep(22.0, 88.0, vDist) * 0.36;
  float fogF = clamp((distFog + valleyMist) * (1.0 - vEmissive * 0.72), 0.0, 0.88);
  col = mix(col, uFogColor, fogF);

  // Gentle cinematic highlight roll-off so bright whites & golden sunsets stay lush
  col = col / (vec3(1.0) + col * 0.16) * 1.12;

  gl_FragColor = vec4(col, 1.0);
}
`;

const WATER_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
varying vec4 vClipPos;
varying vec3 vWorldPos;

void main() {
  vWorldPos = aPos;
  vClipPos = uViewProj * vec4(aPos, 1.0);
  gl_Position = vClipPos;
}
`;

const WATER_FS = `
precision mediump float;
varying vec4 vClipPos;
varying vec3 vWorldPos;

uniform sampler2D uReflectionTex;
uniform sampler2D uUnderwaterTex;
uniform sampler2D uRippleTex;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform vec3 uWaterDeepColor;
uniform vec3 uWaterBaseColor;
uniform float uDaylight;
uniform float uTime;
uniform float uChoppiness;
uniform float uFlow;
uniform float uHorizonRatio;
uniform float uShoreRatio;
uniform float uSideView;
uniform float uOrbitBlend;
uniform float uWaterCenterX;
uniform float uHasUnderwater;

void main() {
  vec2 ndc = vClipPos.xy / max(0.0001, vClipPos.w);
  float screenX = ndc.x * 0.5 + 0.5;
  float screenY = 0.5 - ndc.y * 0.5; // 0 = top of viewport, 1 = bottom

  // Map screen coordinates into 2D gameplay water space (0..1), rotating cleanly 90 deg in Side View,
  // and locking directly to 3D world-space water patch coordinates whenever the player orbits the 90° camera!
  float uY = (screenY - uHorizonRatio) / max(0.05, uShoreRatio - uHorizonRatio);
  float a = 1.0 - uSideView;
  float rx = screenX - 0.98 * uSideView;
  float det = a * a + 0.74 * uSideView * uSideView;
  vec2 screenWaterUV = clamp(
    vec2((a * rx + 0.74 * uSideView * uY) / det, (-uSideView * rx + a * uY) / det),
    vec2(0.002),
    vec2(0.998)
  );
  vec2 rawWorldUV = vec2(
    (vWorldPos.x - uWaterCenterX) / 26.0 + 0.5,
    1.0 - (1.8 - vWorldPos.z) / 26.0
  );
  float patchMask = mix(
    1.0,
    smoothstep(-0.08, 0.06, rawWorldUV.x) *
      smoothstep(1.08, 0.94, rawWorldUV.x) *
      smoothstep(-0.08, 0.06, rawWorldUV.y) *
      smoothstep(1.08, 0.94, rawWorldUV.y),
    uOrbitBlend
  );
  vec2 worldWaterUV = clamp(rawWorldUV, vec2(0.002), vec2(0.998));
  vec2 waterUV = mix(screenWaterUV, worldWaterUV, uOrbitBlend);

  // Sample live 2D double-buffered ripple normal + 4-octave animated 3D capillary wavelets
  vec3 rip = texture2D(uRippleTex, waterUV).rgb;
  vec2 simSlope = (rip.rg - 0.5) * 2.0 * patchMask;

  float flowT = uTime * (1.15 + uChoppiness * 1.55);
  float driftX = uFlow * 0.045 * uTime;
  float w1 = sin(vWorldPos.x * 0.82 + vWorldPos.z * 0.62 - flowT + driftX);
  float w2 = cos(vWorldPos.x * 0.45 - vWorldPos.z * 0.92 + flowT * 0.82);
  float w3 = sin(vWorldPos.x * 1.95 - vWorldPos.z * 1.48 + flowT * 1.35 + driftX * 1.3);
  float w4 = cos(vWorldPos.x * 2.75 + vWorldPos.z * 2.15 - flowT * 1.65);
  vec2 ambSlope = vec2(w1 + w3 * 0.42, w2 + w4 * 0.38) * (0.042 + uChoppiness * 0.072);
  vec2 totalSlope = simSlope * 0.96 + ambSlope;

  // 1) Refracted underwater lakebed, caustics & undulating fish shadows
  vec3 openLakeTint = mix(uWaterDeepColor, uWaterBaseColor, smoothstep(0.0, 0.95, waterUV.y)) * (0.36 + uDaylight * 0.74);
  vec3 underwaterCol;
  if (uHasUnderwater > 0.5) {
    vec2 refractUV = clamp(waterUV + totalSlope * 0.036, vec2(0.002), vec2(0.998));
    vec3 rawUnder = texture2D(uUnderwaterTex, refractUV).rgb;
    vec3 lightTint = vec3(0.28 + uDaylight * 0.74, 0.32 + uDaylight * 0.70, 0.44 + uDaylight * 0.58);
    underwaterCol = mix(openLakeTint, rawUnder * lightTint, patchMask);
  } else {
    underwaterCol = openLakeTint;
  }
  // Subtle sunlit shallow-water emerald/turquoise edge glow near foreground shore
  underwaterCol += uWaterBaseColor * smoothstep(0.65, 1.0, waterUV.y) * (0.06 + uDaylight * 0.12);

  // 2) Crisp 1024x512 real-time 3D planar reflection distorted by ripples!
  vec2 reflUV = vec2(screenX, 0.5 - ndc.y * 0.5);
  reflUV = clamp(reflUV + totalSlope * vec2(0.032, 0.054), vec2(0.003), vec2(0.997));
  vec3 reflCol = texture2D(uReflectionTex, reflUV).rgb;

  // 3) Physical Fresnel blend: distant water mirrors 3D mountains/aurora; close water reveals fish!
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vec3(-totalSlope.x * 0.68, 1.0, -totalSlope.y * 0.68));
  float ndv = max(0.0, dot(N, V));
  float fresnel = clamp(0.15 + 0.64 * pow(1.0 - ndv, 2.25), 0.15, 0.78);
  fresnel *= mix(1.0, 0.62, smoothstep(0.18, 0.86, waterUV.y));

  vec3 col = mix(underwaterCol, reflCol, fresnel);

  // 4) Shimmering sunlit / moonlit sparkle path + wave crest whitecaps in choppy/stormy water
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float specBroad = pow(max(0.0, dot(N, H)), 44.0) * (0.42 + uDaylight * 0.68);
  float specSparkle = pow(max(0.0, dot(N, H)), 155.0) * (0.75 + uDaylight * 0.95);
  float rippleGlint = max(0.0, simSlope.x * 0.55 + simSlope.y * 0.85) * (0.28 + uDaylight * 0.38);
  col += uSunColor * (specBroad * 0.65 + specSparkle * 1.15 + rippleGlint * 0.42);

  // Subtle frothy whitecap crests on choppy ocean/stream/stormy water
  float crestMask = smoothstep(0.92, 1.38, (w1 + w2 * 0.6 + w3 * 0.5) * (0.55 + uChoppiness));
  float foamAmt = crestMask * clamp((uChoppiness - 0.32) * 0.68, 0.0, 0.45);
  col = mix(col, mix(vec3(0.58, 0.68, 0.76), vec3(0.95, 0.98, 1.0), uDaylight), foamAmt);

  // Smooth atmospheric horizon blend
  float dist = length(uCamPos - vWorldPos);
  float fogF = clamp(1.0 - exp(-pow(dist * 0.0072, 1.8)), 0.0, 0.94);
  col = mix(col, uFogColor, fogF);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('[WebGL3D] Shader compile error:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[WebGL3D] Program link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export class WebGL3DEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.available = false;

    this.width = 1280;
    this.height = 720;
    this.time = 0;

    // Smooth 3-mode camera state: 'third' (Góc 3) | 'first' (Góc 1) | 'angled' (Góc nghiêng 90° từ xa)
    this.cameraMode = 'third';
    this.camBlend = 0;         // 0..1 smooth blend toward 1st-person ('first')
    this.angBlend = 0;         // 0..1 smooth blend toward distant angled overlook ('angled')
    this.activeHorizonRatio = WATER_CONFIG.HORIZON_RATIO;
    this.activeShoreRatio = WATER_CONFIG.SHORE_RATIO;
    this.camYawOffset = 0;
    this.camXOffset = 0;
    this.anglerWorldX = 0;
    this.spotWorldOffsetX = 0;
    this.anglerDepth = 0.35;
    this.walkBob = 0;
    this.camShake = 0;

    // Free 3D mouse-orbit state for Góc 90° ('angled'): yaw (360°), pitch (tilt), zoom (dolly)
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.orbitZoom = 1;
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.targetOrbitZoom = 1;
    this.waterCenterX = 0;

    // v3.0 Ultra live 3D Boat & Hand anchor state
    this.boatPos = { active: false, boatId: 'boat_none', x: 0, z: -4, heading: 0, speed: 0, anchored: true };
    this.anglerHand3D = null;
    this.using3DAngler = false;

    // Cached zone GPU buffers (zoneId -> { buffer, vertexCount, dynamicDraw })
    this.zoneBuffers = new Map();
    this.activeZoneId = null;

    // Reusable matrices
    this.projMat = Mat4.create();
    this.viewMat = Mat4.create();
    this.vpMat = Mat4.create();
    this.invVpMat = Mat4.create();
    this.reflViewMat = Mat4.create();
    this.reflVpMat = Mat4.create();

    // Offscreen 2D-compatible preview WebGL instance created lazily if needed
    this.previewCanvas = null;

    this._initGL();
  }

  isAvailable() {
    return this.available;
  }

  _initGL() {
    if (!this.canvas || typeof this.canvas.getContext !== 'function') return;
    const gl =
      this.canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true }) ||
      this.canvas.getContext('experimental-webgl', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true });
    if (!gl || typeof gl.VERTEX_SHADER !== 'number' || typeof gl.createShader !== 'function') return;

    this.gl = gl;
    this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
    this.meshProg = createProgram(gl, MESH_VS, MESH_FS);
    this.waterProg = createProgram(gl, WATER_VS, WATER_FS);
    if (!this.skyProg || !this.meshProg || !this.waterProg) return;

    // Cache uniform & attribute locations
    this.skyLoc = {
      aQuad: gl.getAttribLocation(this.skyProg, 'aQuad'),
      uSkyTop: gl.getUniformLocation(this.skyProg, 'uSkyTop'),
      uSkyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
      uSunDir: gl.getUniformLocation(this.skyProg, 'uSunDir'),
      uSunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
      uDaylight: gl.getUniformLocation(this.skyProg, 'uDaylight'),
      uStarAlpha: gl.getUniformLocation(this.skyProg, 'uStarAlpha'),
      uCloudCover: gl.getUniformLocation(this.skyProg, 'uCloudCover'),
      uRainIntensity: gl.getUniformLocation(this.skyProg, 'uRainIntensity'),
      uTime: gl.getUniformLocation(this.skyProg, 'uTime'),
      uCamYaw: gl.getUniformLocation(this.skyProg, 'uCamYaw'),
      uFlipped: gl.getUniformLocation(this.skyProg, 'uFlipped'),
      uHorizonNdc: gl.getUniformLocation(this.skyProg, 'uHorizonNdc'),
      uBloodMoon: gl.getUniformLocation(this.skyProg, 'uBloodMoon'),
      uAuroraSurge: gl.getUniformLocation(this.skyProg, 'uAuroraSurge'),
    };

    this.meshLoc = {
      aPos: gl.getAttribLocation(this.meshProg, 'aPos'),
      aNormal: gl.getAttribLocation(this.meshProg, 'aNormal'),
      aColor: gl.getAttribLocation(this.meshProg, 'aColor'),
      aEmissive: gl.getAttribLocation(this.meshProg, 'aEmissive'),
      uViewProj: gl.getUniformLocation(this.meshProg, 'uViewProj'),
      uCamPos: gl.getUniformLocation(this.meshProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.meshProg, 'uSunDir'),
      uSunColor: gl.getUniformLocation(this.meshProg, 'uSunColor'),
      uSkyTop: gl.getUniformLocation(this.meshProg, 'uSkyTop'),
      uFogColor: gl.getUniformLocation(this.meshProg, 'uFogColor'),
      uDaylight: gl.getUniformLocation(this.meshProg, 'uDaylight'),
      uFogDensity: gl.getUniformLocation(this.meshProg, 'uFogDensity'),
      uClipBelowWater: gl.getUniformLocation(this.meshProg, 'uClipBelowWater'),
    };

    this.waterLoc = {
      aPos: gl.getAttribLocation(this.waterProg, 'aPos'),
      uViewProj: gl.getUniformLocation(this.waterProg, 'uViewProj'),
      uReflectionTex: gl.getUniformLocation(this.waterProg, 'uReflectionTex'),
      uUnderwaterTex: gl.getUniformLocation(this.waterProg, 'uUnderwaterTex'),
      uRippleTex: gl.getUniformLocation(this.waterProg, 'uRippleTex'),
      uCamPos: gl.getUniformLocation(this.waterProg, 'uCamPos'),
      uSunDir: gl.getUniformLocation(this.waterProg, 'uSunDir'),
      uSunColor: gl.getUniformLocation(this.waterProg, 'uSunColor'),
      uFogColor: gl.getUniformLocation(this.waterProg, 'uFogColor'),
      uWaterDeepColor: gl.getUniformLocation(this.waterProg, 'uWaterDeepColor'),
      uWaterBaseColor: gl.getUniformLocation(this.waterProg, 'uWaterBaseColor'),
      uDaylight: gl.getUniformLocation(this.waterProg, 'uDaylight'),
      uTime: gl.getUniformLocation(this.waterProg, 'uTime'),
      uChoppiness: gl.getUniformLocation(this.waterProg, 'uChoppiness'),
      uFlow: gl.getUniformLocation(this.waterProg, 'uFlow'),
      uHorizonRatio: gl.getUniformLocation(this.waterProg, 'uHorizonRatio'),
      uShoreRatio: gl.getUniformLocation(this.waterProg, 'uShoreRatio'),
      uSideView: gl.getUniformLocation(this.waterProg, 'uSideView'),
      uOrbitBlend: gl.getUniformLocation(this.waterProg, 'uOrbitBlend'),
      uWaterCenterX: gl.getUniformLocation(this.waterProg, 'uWaterCenterX'),
      uHasUnderwater: gl.getUniformLocation(this.waterProg, 'uHasUnderwater'),
    };

    // Fullscreen sky quad VBO
    this.skyVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVBO);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    // 3D Water Plane VBO (y = 0, stretching far in all directions including 90-degree side horizon!)
    this.waterVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterVBO);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -480, 0, 180,
         480, 0, 180,
        -480, 0, -335,
        -480, 0, -335,
         480, 0, 180,
         480, 0, -335,
      ]),
      gl.STATIC_DRAW
    );

    // Reusable dynamic geometry & 3D actor VBOs (angler, boats, pets, camp extras, crab traps)
    this.dynamicVBO = gl.createBuffer();
    this.actorVBO = gl.createBuffer();

    // High-Res Planar Reflection FBO (1024 × 512 power-of-two = 4× crisper mirror water reflections!)
    this.reflW = 1024;
    this.reflH = 512;
    this.reflTex = this._createLinearTex(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.reflW, this.reflH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    this.reflDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.reflDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.reflW, this.reflH);

    this.reflFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.reflTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.reflDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // Underwater canvas texture & Ripple slope normal texture
    this.underwaterTex = this._createLinearTex(gl);
    this.rippleTex = this._createLinearTex(gl);
    // Seed a neutral flat 2×2 ripple texture for preview snapshots
    gl.bindTexture(gl.TEXTURE_2D, this.rippleTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      2,
      2,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255])
    );

    this.rippleBytes = null;
    this.rippleW = 0;
    this.rippleH = 0;
    this.farmStaticVBO = gl.createBuffer();
    this.farmStaticSig = '';
    this.farmStaticVerts = 0;

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.available = true;
  }

  _createLinearTex(gl) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  resize(cssWidth, cssHeight, dpr = 1) {
    if (!this.available) return;
    const scale = Math.min(dpr, 1.5); // Crisp & silky 60fps even on 4K displays
    this.width = Math.max(2, Math.round(cssWidth * scale));
    this.height = Math.max(2, Math.round(cssHeight * scale));
    if (this.canvas.width !== this.width || this.canvas.height !== this.height) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
  }

  getZoneDeckY(zoneId) {
    return getZoneDeckY(zoneId);
  }

  _getZoneGPU(zoneId) {
    if (!this.zoneBuffers.has(zoneId)) {
      const gl = this.gl;
      const scene = getZoneScene3D(zoneId);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, scene.staticMesh, gl.STATIC_DRAW);

      let tentBuffer = null;
      let tentVertexCount = 0;
      if (scene.tentMesh && scene.tentMesh.length > 0) {
        tentBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, tentBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, scene.tentMesh, gl.STATIC_DRAW);
        tentVertexCount = scene.tentMesh.length / VERTEX_STRIDE;
      }

      this.zoneBuffers.set(zoneId, {
        buffer,
        vertexCount: scene.staticMesh.length / VERTEX_STRIDE,
        tentBuffer,
        tentVertexCount,
        deckY: scene.deckY ?? 0.94,
        dynamicDraw: scene.dynamicDraw,
      });
    }
    return this.zoneBuffers.get(zoneId);
  }

  /**
   * Free mouse-orbit controls for Góc nhìn 90° ('angled'):
   * - Horizontal yaw: full 360° unbounded rotation around the lake & pier
   * - Vertical pitch: smooth tilt from low water-skimming (5°) to overhead bird's-eye (58°)
   * - Zoom: smooth dolly in/out (0.55× .. 1.65×)
   */
  orbitBy(deltaYawRad, deltaPitchRad = 0) {
    if (Number.isFinite(deltaYawRad)) {
      this.targetOrbitYaw += deltaYawRad;
    }
    if (Number.isFinite(deltaPitchRad)) {
      this.targetOrbitPitch = Math.max(-0.2, Math.min(0.76, this.targetOrbitPitch + deltaPitchRad));
    }
  }

  zoomBy(deltaZoom) {
    if (!Number.isFinite(deltaZoom)) return;
    this.targetOrbitZoom = Math.max(0.55, Math.min(1.65, this.targetOrbitZoom + deltaZoom));
  }

  resetOrbit() {
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.targetOrbitZoom = 1;
  }

  isOrbited() {
    return (
      Math.abs(this.orbitYaw) > 0.004 ||
      Math.abs(this.orbitPitch) > 0.004 ||
      Math.abs(this.orbitZoom - 1) > 0.008 ||
      Math.abs(this.targetOrbitYaw) > 0.004 ||
      Math.abs(this.targetOrbitPitch) > 0.004 ||
      Math.abs(this.targetOrbitZoom - 1) > 0.008
    );
  }

  getOrbitBlend() {
    if (this.angBlend <= 0.001) return 0;
    const raw = Math.min(
      1,
      Math.max(
        Math.abs(this.orbitYaw) / 0.08,
        Math.abs(this.orbitPitch) / 0.05,
        Math.abs(this.orbitZoom - 1) / 0.06
      )
    );
    return raw * this.angBlend;
  }

  getOrbitState() {
    const rawDeg = ((this.orbitYaw * 180) / Math.PI) % 360;
    const normDeg = rawDeg > 180 ? rawDeg - 360 : rawDeg < -180 ? rawDeg + 360 : rawDeg;
    return {
      yaw: this.orbitYaw,
      pitch: this.orbitPitch,
      zoom: this.orbitZoom,
      yawDeg: Math.round(normDeg),
      pitchDeg: Math.round((this.orbitPitch * 180) / Math.PI),
      orbited: this.isOrbited(),
      orbitBlend: this.getOrbitBlend(),
    };
  }

  /** Converts normalized 2D gameplay water coords (wx, wy) to 3D world coords on the lake surface (y = 0). */
  waterToWorld3D(wx, wy) {
    return {
      x: this.waterCenterX + (wx - 0.5) * 26.0,
      y: 0,
      z: 1.8 - (1.0 - wy) * 26.0,
    };
  }

  /** Projects normalized 2D gameplay water coords (wx, wy) into normalized screen coords (0..1). */
  projectWaterToScreen(wx, wy) {
    const pt = this.waterToWorld3D(wx, wy);
    return this.projectWorld(pt.x, 0, pt.z);
  }

  /** Unprojects a screen ray (sxNorm, syNorm in 0..1) onto the 3D water plane y = 0 -> gameplay (wx, wy). */
  unprojectScreenToWater(sxNorm, syNorm) {
    const inv = this.invVpMat;
    if (!inv) return null;
    const ndcX = sxNorm * 2 - 1;
    const ndcY = 1 - syNorm * 2;
    const unproj = (zNdc) => {
      const x = inv[0] * ndcX + inv[4] * ndcY + inv[8] * zNdc + inv[12];
      const y = inv[1] * ndcX + inv[5] * ndcY + inv[9] * zNdc + inv[13];
      const z = inv[2] * ndcX + inv[6] * ndcY + inv[10] * zNdc + inv[14];
      const w = inv[3] * ndcX + inv[7] * ndcY + inv[11] * zNdc + inv[15];
      if (Math.abs(w) < 1e-7) return null;
      return [x / w, y / w, z / w];
    };
    const nearPt = unproj(-1);
    const farPt = unproj(1);
    if (!nearPt || !farPt) return null;

    const dx = farPt[0] - nearPt[0];
    const dy = farPt[1] - nearPt[1];
    const dz = farPt[2] - nearPt[2];

    let worldX;
    let worldZ;
    let hitWater = false;
    if (Math.abs(dy) > 1e-5) {
      const t = -nearPt[1] / dy;
      if (t > 0 && t < 1.25) {
        worldX = nearPt[0] + dx * t;
        worldZ = nearPt[2] + dz * t;
        hitWater = true;
      }
    }
    if (!hitWater) {
      // Cursor is above the horizon: aim cleanly toward the far lake edge along the horizontal ray direction
      const hLen = Math.hypot(dx, dz) || 1;
      worldX = nearPt[0] + (dx / hLen) * 32.0;
      worldZ = nearPt[2] + (dz / hLen) * 32.0;
    }

    const rawWx = (worldX - this.waterCenterX) / 26.0 + 0.5;
    const rawWy = 1.0 - (1.8 - worldZ) / 26.0;
    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const inWater =
      hitWater &&
      worldZ <= 2.35 &&
      rawWx >= -0.08 &&
      rawWx <= 1.08 &&
      rawWy >= -0.08 &&
      rawWy <= 1.08;
    return {
      wx: clamp(rawWx, 0.02, 0.98),
      wy: clamp(rawWy, 0.04, 0.96),
      inWater,
      worldX,
      worldZ,
    };
  }

  /**
   * Smoothly updates 1st-person / 3rd-person / distant angled camera tracking the walked angler,
   * walking head-bob, fish surge shake, and 90° free mouse-orbit damping.
   */
  updateCamera(
    dt,
    {
      aimWx = 0.5,
      anglerWx = 0.54,
      anglerDepth = 0.35,
      spotOffsetX = 0,
      walkPhase = 0,
      moving = false,
      cameraMode = 'third',
      isSurging = false,
      tension = 0,
      paused = false,
    }
  ) {
    if (!paused) this.time += dt;
    this.cameraMode = cameraMode === 'first' ? 'first' : cameraMode === 'angled' ? 'angled' : 'third';
    const targetFp = this.cameraMode === 'first' ? 1 : 0;
    const targetAng = this.cameraMode === 'angled' ? 1 : 0;
    const camRate = Math.min(1, dt * 7.2);
    this.camBlend += (targetFp - this.camBlend) * camRate;
    this.angBlend += (targetAng - this.angBlend) * camRate;
    if (Math.abs(targetFp - this.camBlend) < 0.0005) this.camBlend = targetFp;
    if (Math.abs(targetAng - this.angBlend) < 0.0005) this.angBlend = targetAng;

    // Smooth inertia for 90° mouse-orbit rotation & dolly zoom (snaps cleanly to exact 0/1 at rest)
    const orbitRate = Math.min(1, dt * 13.5);
    this.orbitYaw += (this.targetOrbitYaw - this.orbitYaw) * orbitRate;
    this.orbitPitch += (this.targetOrbitPitch - this.orbitPitch) * orbitRate;
    this.orbitZoom += (this.targetOrbitZoom - this.orbitZoom) * orbitRate;
    if (Math.abs(this.targetOrbitYaw - this.orbitYaw) < 0.0004) this.orbitYaw = this.targetOrbitYaw;
    if (Math.abs(this.targetOrbitPitch - this.orbitPitch) < 0.0004) this.orbitPitch = this.targetOrbitPitch;
    if (Math.abs(this.targetOrbitZoom - this.orbitZoom) < 0.0004) this.orbitZoom = this.targetOrbitZoom;

    const baseHorizon = WATER_CONFIG.HORIZON_RATIO + (0.325 - WATER_CONFIG.HORIZON_RATIO) * this.angBlend;
    if (this.getOrbitBlend() <= 0.001) {
      this.activeHorizonRatio = baseHorizon;
    }
    this.activeShoreRatio = WATER_CONFIG.SHORE_RATIO + (0.94 - WATER_CONFIG.SHORE_RATIO) * this.angBlend;

    const targetAnglerX = (anglerWx - 0.54) * 7.6; // Walk across 3D dock/bank (-2.9 .. +2.3)
    const blend = Math.min(1, dt * 6.5);
    this.anglerWorldX += (targetAnglerX - this.anglerWorldX) * blend;
    this.spotWorldOffsetX += (spotOffsetX - this.spotWorldOffsetX) * Math.min(1, dt * 3.5);
    this.anglerDepth += (anglerDepth - this.anglerDepth) * blend;
    // Keep 3D camera & scenery rock-steady when moving the mouse pointer!
    // Mouse pointer ONLY adjusts the fishing rod & aim reticle; only Arrow/WASD walking or explicit orbit-drag moves the camera.
    this.camYawOffset = 0;
    this.camXOffset = 0;

    const targetBob = moving ? Math.abs(Math.sin(walkPhase)) * 0.11 : 0;
    this.walkBob += (targetBob - this.walkBob) * Math.min(1, dt * 12);

    const shakeTarget = isSurging ? 0.14 : tension > 0.8 ? (tension - 0.8) * 0.45 : 0;
    this.camShake += (shakeTarget - this.camShake) * Math.min(1, dt * 10);
  }

  /** Projects a 3D world point using the live View-Projection matrix into normalized screen coords (0..1). */
  projectWorld(x, y, z) {
    const vp = this.vpMat;
    if (!vp) return null;
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.1) return null;
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    return { sx: ndcX * 0.5 + 0.5, sy: 0.5 - ndcY * 0.5, cw };
  }

  /** Intersects a normalized screen ray (0..1, 0..1) with horizontal plane y = groundY. */
  raycastGround(normX, normY, groundY = 0) {
    const inv = this.invVpMat;
    if (!inv) return null;
    const ndcX = normX * 2 - 1;
    const ndcY = 1 - normY * 2;
    const unproj = (nz) => {
      const wx = inv[0] * ndcX + inv[4] * ndcY + inv[8] * nz + inv[12];
      const wy = inv[1] * ndcX + inv[5] * ndcY + inv[9] * nz + inv[13];
      const wz = inv[2] * ndcX + inv[6] * ndcY + inv[10] * nz + inv[14];
      const ww = inv[3] * ndcX + inv[7] * ndcY + inv[11] * nz + inv[15];
      if (Math.abs(ww) < 1e-6) return null;
      return [wx / ww, wy / ww, wz / ww];
    };
    const pNear = unproj(-1);
    const pFar = unproj(1);
    if (!pNear || !pFar) return null;
    const dy = pFar[1] - pNear[1];
    if (Math.abs(dy) < 1e-5) return null;
    const t = (groundY - pNear[1]) / dy;
    if (t <= 0 || t > 1.2) return null;
    return {
      x: pNear[0] + (pFar[0] - pNear[0]) * t,
      y: groundY,
      z: pNear[2] + (pFar[2] - pNear[2]) * t,
    };
  }

  /** Returns normalized screen coords (0..1) of the 3D Angler's right hand holding the fishing rod! */
  getAnglerHandScreen() {
    if (!this.anglerHand3D || !this.using3DAngler) return null;
    return this.projectWorld(this.anglerHand3D[0], this.anglerHand3D[1], this.anglerHand3D[2]);
  }

  /** Exposes smooth camera blend weights & water ratios so 2D overlays stay pixel-aligned with 3D world. */
  getCameraMetrics() {
    const orbitBlend = this.getOrbitBlend();
    return {
      cameraMode: this.cameraMode,
      fpBlend: this.camBlend,
      angBlend: this.angBlend,
      horizonRatio: this.activeHorizonRatio,
      shoreRatio: this.activeShoreRatio,
      anglerWorldX: this.anglerWorldX,
      anglerDepth: this.anglerDepth,
      spotWorldOffsetX: this.spotWorldOffsetX,
      orbitYaw: this.orbitYaw,
      orbitPitch: this.orbitPitch,
      orbitZoom: this.orbitZoom,
      orbitBlend,
      sideFacing: Math.cos(this.orbitYaw) >= 0 ? 1 : -1,
      using3DAngler: this.using3DAngler,
      boatActive: Boolean(this.boatPos?.active),
    };
  }

  /**
   * Uploads the 2D WaterSimulation underwater buffer & height-field slopes to GPU textures.
   */
  _uploadWaterTextures(waterSim) {
    const gl = this.gl;
    if (!waterSim) return false;

    // 1) Underwater refracted canvas (lakebed + caustics + undulating fish shadows + groundbait nests)
    gl.bindTexture(gl.TEXTURE_2D, this.underwaterTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, waterSim.underwaterCanvas);

    // 2) Pack 2D Float32Array wave height slopes into RGBA Uint8Array normal map
    const w = waterSim.width;
    const h = waterSim.height;
    if (this.rippleW !== w || this.rippleH !== h || !this.rippleBytes) {
      this.rippleW = w;
      this.rippleH = h;
      this.rippleBytes = new Uint8Array(w * h * 4);
    }
    const bytes = this.rippleBytes;
    const hm = waterSim.current;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const yUp = y > 0 ? row - w : row;
      const yDown = y < h - 1 ? row + w : row;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const dx = (x < w - 1 ? hm[i + 1] : hm[i]) - (x > 0 ? hm[i - 1] : hm[i]);
        const dy = hm[yDown + x] - hm[yUp + x];
        const o = i << 2;
        bytes[o]     = Math.max(0, Math.min(255, (128 + dx * 125) | 0));
        bytes[o + 1] = Math.max(0, Math.min(255, (128 + dy * 125) | 0));
        bytes[o + 2] = Math.max(0, Math.min(255, (128 + hm[i] * 90) | 0));
        bytes[o + 3] = 255;
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, this.rippleTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    return true;
  }

  /**
   * Renders the full 3D WebGL scene (Sky + Planar Water Reflection + 3D World + GPU Water + 3D Shore).
   */
  render({ zone, atmosphere, waterSim, previewMode = false, previewTime = null, v3Scene = null }) {
    if (!this.available) return;
    const gl = this.gl;
    const t = previewTime !== null ? previewTime : this.time;
    const boat = !previewMode && v3Scene?.boat?.active ? v3Scene.boat : null;
    this.boatPos = boat || { active: false, boatId: 'boat_none', x: 0, z: -4, heading: 0, speed: 0, anchored: true };

    const skyTop = atmosphere.skyTopRgb.map((v) => v / 255);
    const skyHor = atmosphere.skyHorizonRgb.map((v) => v / 255);
    const dl = atmosphere.daylight;

    // Compute 3D sun/moon direction & light color
    let sunDir = [0.25, 0.55, -0.82];
    let sunColor = [1.0, 0.96, 0.86];
    if (atmosphere.sunVisible && dl > 0.22) {
      const p = Math.max(0, Math.min(1, atmosphere.sunProgress));
      const sx = -0.65 + p * 1.3;
      const sy = 0.08 + Math.sin(p * Math.PI) * 0.65;
      sunDir = [sx, sy, -0.85];
      const warm = atmosphere.period === 'dawn' || atmosphere.period === 'dusk';
      sunColor = warm ? [1.0, 0.72, 0.45] : [1.0, 0.97, 0.88];
    } else {
      const p = Math.max(0, Math.min(1, atmosphere.moonProgress ?? 0.5));
      sunDir = [-0.5 + p * 1.0, 0.16 + Math.sin(p * Math.PI) * 0.48, -0.85];
      sunColor = [0.68, 0.82, 1.0];
    }

    // Blend seamlessly across Góc 3 ('third'), Góc 1 ('first'), and Góc nghiêng từ xa ('angled')!
    const rawFp = previewMode ? 0 : this.camBlend;
    const rawAng = previewMode ? 0 : this.angBlend;
    const sumW = rawFp + rawAng;
    const wFp = sumW > 1 ? rawFp / sumW : rawFp;
    const wAng = sumW > 1 ? rawAng / sumW : rawAng;
    const wThird = Math.max(0, 1 - wFp - wAng);
    const mix3 = (a3, a1, aA) => a3 * wThird + a1 * wFp + aA * wAng;

    const aspect = this.width / Math.max(1, this.height);
    const fovDeg = mix3(44, 54, 50); // 44° Góc 3, 54° Góc 1, 50° wide scenic Góc nghiêng 90° từ xa
    const fovRad = (fovDeg * Math.PI) / 180;
    Mat4.perspective(this.projMat, fovRad, aspect, 0.35, 360);

    const shakeX = !previewMode && this.camShake > 0.005 ? Math.sin(t * 48) * this.camShake : 0;
    const shakeY = !previewMode && this.camShake > 0.005 ? Math.cos(t * 41) * this.camShake * 0.6 : 0;

    // 1) 3rd-person camera (behind angler OR smoothly following the 3D Boat out on the lake!)
    const pegX = previewMode ? 0 : this.spotWorldOffsetX;
    const cam3X = boat
      ? boat.x - Math.sin(boat.heading || 0) * 8.2
      : previewMode
      ? 0
      : pegX * 0.55 + this.anglerWorldX * 0.65 + this.camXOffset;
    const cam3Y = boat ? 4.85 : 5.45;
    const cam3Z = boat
      ? boat.z + Math.cos(boat.heading || 0) * 8.2
      : previewMode
      ? 12.2
      : 12.2 + (this.anglerDepth - 0.35) * 1.1;
    const tgt3X = boat
      ? boat.x + Math.sin(boat.heading || 0) * 32.0
      : previewMode
      ? 0
      : pegX * 1.15 + this.anglerWorldX * 0.95 + this.camYawOffset * 1.65;
    const tgt3Y = -0.10;
    const tgt3Z = boat ? boat.z - Math.cos(boat.heading || 0) * 32.0 : -32.0;

    // 2) 1st-person camera (at angler's eye height right above the 3D dock OR boat bow!)
    const cam1X = boat ? boat.x : pegX * 0.55 + this.anglerWorldX;
    const cam1Y = boat ? 2.15 + Math.sin(t * 2.4) * 0.06 : 2.75 + this.walkBob;
    const cam1Z = boat ? boat.z - 0.6 : 3.0 + this.anglerDepth * 2.4;
    const tgt1X = boat ? boat.x + Math.sin(boat.heading || 0) * 44.0 : pegX * 1.15 + this.anglerWorldX + this.camYawOffset * 3.8;
    const tgt1Y = cam1Y - 6.61; // Calibrated for 54 deg FOV -> far water horizon at ~36.4% screen Y!
    const tgt1Z = boat ? boat.z - Math.cos(boat.heading || 0) * 44.0 : cam1Z - 44.0;

    // 3) True 90-degree distant side camera with free 360° mouse-orbit + pitch tilt + dolly zoom!
    //    At default (orbitYaw = 0, orbitPitch = 0, orbitZoom = 1, on shore):
    //    camAng = [baseX + 22.0, 7.4, baseZ], tgtAng = [baseX - 24.0, -0.6, baseZ] (bit-for-bit exact!).
    const baseAngX = boat ? boat.x : pegX * 0.55 + this.anglerWorldX * 0.35;
    const baseAngZ = boat ? boat.z - 4.0 : -7.2 + (this.anglerDepth - 0.35) * 1.1;
    this.waterCenterX = baseAngX;
    const oYaw = previewMode ? 0 : this.orbitYaw;
    const oPitch = previewMode ? 0 : this.orbitPitch;
    const oZoom = previewMode ? 1 : this.orbitZoom;

    let camAngX;
    let camAngY;
    let camAngZ;
    let tgtAngX;
    let tgtAngY;
    let tgtAngZ;
    if (oYaw === 0 && oPitch === 0 && oZoom === 1) {
      camAngX = baseAngX + 22.0;
      camAngY = 7.4;
      camAngZ = baseAngZ;
      tgtAngX = baseAngX - 24.0;
      tgtAngY = -0.6;
      tgtAngZ = baseAngZ;
    } else {
      const pivotY = 0.8;
      const elev0 = Math.atan2(6.6, 22.0);
      const radius0 = Math.hypot(22.0, 6.6);
      const elev = Math.max(0.09, Math.min(1.06, elev0 + oPitch));
      const R = radius0 * oZoom;
      const horizR = R * Math.cos(elev);
      const cosY = Math.cos(oYaw);
      const sinY = Math.sin(oYaw);
      const tgtDist = 24.0 * oZoom * (Math.cos(elev) / Math.cos(elev0));

      camAngX = baseAngX + cosY * horizR;
      camAngY = Math.max(1.35, pivotY + R * Math.sin(elev));
      camAngZ = baseAngZ + sinY * horizR;
      tgtAngX = baseAngX - cosY * tgtDist;
      tgtAngY = pivotY - 1.4 * oZoom;
      tgtAngZ = baseAngZ - sinY * tgtDist;
    }

    const camX = mix3(cam3X, cam1X, camAngX) + shakeX;
    const camY = mix3(cam3Y, cam1Y, camAngY) + shakeY;
    const camZ = mix3(cam3Z, cam1Z, camAngZ);
    const targetX = mix3(tgt3X, tgt1X, tgtAngX);
    const targetY = mix3(tgt3Y, tgt1Y, tgtAngY);
    const targetZ = mix3(tgt3Z, tgt1Z, tgtAngZ);

    // Exact yaw-aware infinite horizon NDC for SKY_FS (zero sky-water seam in Góc 3, Góc 1, Góc nghiêng & 360° orbit!)
    const horizDist = Math.max(1, Math.hypot(camX - targetX, camZ - targetZ));
    const pitchTan = (camY - targetY) / horizDist;
    const horizonNdc = pitchTan / Math.tan(fovRad * 0.5);
    const yawRad = Math.atan2(targetX - camX, -(targetZ - camZ));
    const liveOrbitBlend = previewMode ? 0 : this.getOrbitBlend();
    if (!previewMode && liveOrbitBlend > 0.001) {
      const baseHorizon = WATER_CONFIG.HORIZON_RATIO + (0.325 - WATER_CONFIG.HORIZON_RATIO) * this.angBlend;
      const projHorizon = Math.max(0.04, Math.min(0.78, 0.5 - horizonNdc * 0.5));
      this.activeHorizonRatio = baseHorizon + (projHorizon - baseHorizon) * liveOrbitBlend;
    }

    Mat4.lookAt(this.viewMat, [camX, camY, camZ], [targetX, targetY, targetZ], [0, 1, 0]);
    Mat4.multiply(this.vpMat, this.projMat, this.viewMat);
    Mat4.invert(this.invVpMat, this.vpMat);

    // Mirrored camera below water surface for planar reflection FBO
    Mat4.lookAt(this.reflViewMat, [camX, -camY, camZ], [targetX, -targetY, targetZ], [0, 1, 0]);
    Mat4.multiply(this.reflVpMat, this.projMat, this.reflViewMat);

    const zoneGPU = this._getZoneGPU(zone.id);
    let dynData = null;
    let dynVerts = 0;
    if (zoneGPU.dynamicDraw) {
      dynData = zoneGPU.dynamicDraw(t, dl);
      dynVerts = dynData.length / VERTEX_STRIDE;
      if (dynVerts > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynamicVBO);
        gl.bufferData(gl.ARRAY_BUFFER, dynData, gl.DYNAMIC_DRAW);
      }
    }

    const show3DTent = !previewMode && wAng >= 0.48 && zoneGPU.tentBuffer && zoneGPU.tentVertexCount > 0;
    const show3DAngler = !previewMode && (wAng >= 0.48 || Boolean(boat)) && wFp < 0.5;
    this.using3DAngler = Boolean(show3DAngler && v3Scene);
    this.anglerHand3D = null;

    // Build dynamic 3D actor mesh (True 3D Angler, 3D Boat/Kayak/Motorboat, 3D Pet, 3D Camp Upgrades, 3D Crab Traps!)
    let actorVerts = 0;
    if (!previewMode && v3Scene) {
      const amb = new MeshBuilder();
      const deckY = zoneGPU.deckY ?? getZoneDeckY(zone.id);
      if (show3DTent && v3Scene.camp) {
        appendCampExtras3D(amb, {
          zoneId: zone.id,
          camp: v3Scene.camp,
          time: t,
          radioActive: Boolean(v3Scene.radioActive),
        });
      }
      if (Array.isArray(v3Scene.traps) && v3Scene.traps.length > 0) {
        appendCrabTraps3D(amb, v3Scene.traps, t);
      }
      let angX = this.anglerWorldX;
      let angY = deckY;
      let angZ = 4.9 + (this.anglerDepth - 0.35) * 2.4;
      let angRotY = 0;
      let seated = Boolean(v3Scene.anglerSeated);
      if (boat) {
        const seatY = appendBoat3D(amb, {
          boatId: boat.boatId,
          x: boat.x,
          z: boat.z,
          heading: boat.heading || 0,
          time: t,
          speed: boat.speed || 0,
          anchored: Boolean(boat.anchored),
        });
        angX = boat.x;
        angY = seatY - 0.38;
        angZ = boat.z;
        angRotY = boat.heading || 0;
        seated = true;
      }
      if (v3Scene.petId && v3Scene.petId !== 'pet_none' && wFp < 0.5) {
        const petX = boat ? boat.x + Math.cos(boat.heading || 0) * 0.45 : 1.52;
        const petY = boat ? angY + 0.36 : deckY;
        const petZ = boat ? boat.z - Math.cos(boat.heading || 0) * 1.15 : 4.65;
        appendPet3D(amb, {
          petId: v3Scene.petId,
          x: petX,
          y: petY,
          z: petZ,
          rotY: boat ? boat.heading || 0 : -0.35,
          time: t,
          alertLevel: v3Scene.petAlert || 0,
        });
      }
      if (show3DAngler) {
        this.anglerHand3D = appendAngler3D(amb, {
          x: angX,
          y: angY,
          z: angZ,
          rotY: angRotY,
          seated,
          lean: v3Scene.anglerLean || 0,
          walkPhase: v3Scene.walkPhase || 0,
          moving: Boolean(v3Scene.moving && !boat),
          hooksetArc: v3Scene.hooksetArc || 0,
          wardrobe: v3Scene.wardrobe || {},
          zoneId: zone.id,
          rainIntensity: atmosphere.rainIntensity || 0,
        });
      }
      const actorData = amb.toFloat32Array();
      actorVerts = actorData.length / VERTEX_STRIDE;
      if (actorVerts > 0 && this.actorVBO) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.actorVBO);
        gl.bufferData(gl.ARRAY_BUFFER, actorData, gl.DYNAMIC_DRAW);
      }
    }

    const common = {
      skyTop,
      skyHor,
      sunDir,
      sunColor,
      dl,
      starAlpha: atmosphere.starAlpha || 0,
      cloudCover: atmosphere.cloudCover ?? 0.3,
      rainIntensity: atmosphere.rainIntensity || 0,
      waveBoost: atmosphere.waveBoost || 0,
      bloodMoon: atmosphere.cosmicEvent === 'blood_moon' ? 1.0 : 0.0,
      auroraSurge: atmosphere.cosmicEvent === 'aurora_surge' ? 1.0 : 0.0,
      camPos: [camX, camY, camZ],
      time: t,
      camYaw: previewMode ? 0 : this.camYawOffset + yawRad * 0.85,
      horizonNdc,
      horizonRatio: previewMode ? WATER_CONFIG.HORIZON_RATIO : this.activeHorizonRatio,
      shoreRatio: previewMode ? WATER_CONFIG.SHORE_RATIO : this.activeShoreRatio,
      sideView: previewMode ? 0 : wAng,
      orbitBlend: liveOrbitBlend,
      waterCenterX: baseAngX,
      fogDensity: zone.id === 'mangrove_swamp' ? 0.0092 : zone.id === 'deep_ocean' ? 0.0066 : 0.0074,
    };

    // -----------------------------------------------------------------------
    // PASS 1: Render Planar Reflection (mirrored across y = 0) into FBO
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflFBO);
    gl.viewport(0, 0, this.reflW, this.reflH);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this._drawSky(common, true);
    this._drawMeshBuffer(zoneGPU.buffer, zoneGPU.vertexCount, this.reflVpMat, common, true);
    if (show3DTent) {
      this._drawMeshBuffer(zoneGPU.tentBuffer, zoneGPU.tentVertexCount, this.reflVpMat, common, true);
    }
    if (actorVerts > 0 && this.actorVBO) {
      this._drawMeshBuffer(this.actorVBO, actorVerts, this.reflVpMat, common, true);
    }
    if (dynVerts > 0) {
      this._drawMeshBuffer(this.dynamicVBO, dynVerts, this.reflVpMat, common, true);
    }

    // -----------------------------------------------------------------------
    // PASS 2: Main 3D Scene (Sky + Water + World Geometry)
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this._drawSky(common, false);

    // Draw all 3D landmarks, mountains, cabins, lighthouse, bridges, trees, camp, boat, pet & 3D angler!
    this._drawMeshBuffer(zoneGPU.buffer, zoneGPU.vertexCount, this.vpMat, common, false);
    if (show3DTent) {
      this._drawMeshBuffer(zoneGPU.tentBuffer, zoneGPU.tentVertexCount, this.vpMat, common, false);
    }
    if (actorVerts > 0 && this.actorVBO) {
      this._drawMeshBuffer(this.actorVBO, actorVerts, this.vpMat, common, false);
    }
    if (dynVerts > 0) {
      this._drawMeshBuffer(this.dynamicVBO, dynVerts, this.vpMat, common, false);
    }

    // Draw GPU Reflective & Refractive 3D Water Plane (depth-tested against shoreline & pilings!)
    const hasUnder = !previewMode && this._uploadWaterTextures(waterSim);
    this._drawWaterPlane({
      camPos: [camX, camY, camZ],
      common,
      zone,
      hasUnderwater: hasUnder,
    });
  }

  /**
   * Renders the full-screen standalone 3D VAC Farm World (Sky Dome + cached 3D valley/buildings + live 3D animals/crops/farmer).
   */
  renderFarm({ farm, atmosphere, player, camera, wardrobe = {}, selectedTarget = null }) {
    if (!this.available || !farm) return;
    const gl = this.gl;
    const t = this.time;
    const skyTop = atmosphere.skyTopRgb.map((v) => v / 255);
    const skyHor = atmosphere.skyHorizonRgb.map((v) => v / 255);
    const dl = atmosphere.daylight;

    let sunDir = [0.25, 0.58, -0.8];
    let sunColor = [1.0, 0.96, 0.88];
    if (atmosphere.sunVisible && dl > 0.22) {
      const p = Math.max(0, Math.min(1, atmosphere.sunProgress));
      sunDir = [-0.65 + p * 1.3, 0.12 + Math.sin(p * Math.PI) * 0.65, -0.82];
      const warm = atmosphere.period === 'dawn' || atmosphere.period === 'dusk';
      sunColor = warm ? [1.0, 0.74, 0.48] : [1.0, 0.97, 0.88];
    } else {
      const p = Math.max(0, Math.min(1, atmosphere.moonProgress ?? 0.5));
      sunDir = [-0.5 + p * 1.0, 0.2 + Math.sin(p * Math.PI) * 0.45, -0.82];
      sunColor = [0.7, 0.84, 1.0];
    }

    const aspect = this.width / Math.max(1, this.height);
    const fovRad = (48 * Math.PI) / 180;
    Mat4.perspective(this.projMat, fovRad, aspect, 0.35, 240);

    const px = player?.x || 0;
    const pz = player?.z || 0;
    const yaw = camera?.yaw ?? 0;
    const pitch = Math.max(0.24, Math.min(1.08, camera?.pitch ?? 0.56));
    const dist = Math.max(8, Math.min(34, camera?.dist ?? 17.5));

    const horiz = dist * Math.cos(pitch);
    const camX = px + Math.sin(yaw) * horiz;
    const camY = 1.45 + dist * Math.sin(pitch);
    const camZ = pz + Math.cos(yaw) * horiz;
    const tgtX = px;
    const tgtY = 1.15;
    const tgtZ = pz;

    Mat4.lookAt(this.viewMat, [camX, camY, camZ], [tgtX, tgtY, tgtZ], [0, 1, 0]);
    Mat4.multiply(this.vpMat, this.projMat, this.viewMat);
    Mat4.invert(this.invVpMat, this.vpMat);

    // Cache static 3D farm valley & buildings per upgrade/season signature
    const sig = getFarmStaticSignature(farm, atmosphere.season || 'spring');
    if (sig !== this.farmStaticSig || this.farmStaticVerts === 0) {
      const staticData = buildFarmStaticMesh(farm, atmosphere.season || 'spring');
      this.farmStaticVerts = staticData.length / VERTEX_STRIDE;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.farmStaticVBO);
      gl.bufferData(gl.ARRAY_BUFFER, staticData, gl.STATIC_DRAW);
      this.farmStaticSig = sig;
    }

    // Build & upload dynamic 3D actors (Farmer + 7 Animal Species + 12 Crops + Herd Dog + Windmill Blades!)
    const dynData = buildFarmDynamicMesh({
      farm,
      player,
      wardrobe,
      time: t,
      selectedTarget,
      rainIntensity: atmosphere.rainIntensity || 0,
    });
    const dynVerts = dynData.length / VERTEX_STRIDE;
    if (dynVerts > 0 && this.actorVBO) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.actorVBO);
      gl.bufferData(gl.ARRAY_BUFFER, dynData, gl.DYNAMIC_DRAW);
    }

    const horizDist = Math.max(1, Math.hypot(camX - tgtX, camZ - tgtZ));
    const horizonNdc = ((camY - tgtY) / horizDist) / Math.tan(fovRad * 0.5);
    const common = {
      skyTop,
      skyHor,
      sunDir,
      sunColor,
      dl,
      starAlpha: atmosphere.starAlpha || 0,
      cloudCover: atmosphere.cloudCover ?? 0.25,
      rainIntensity: atmosphere.rainIntensity || 0,
      bloodMoon: atmosphere.cosmicEvent === 'blood_moon' ? 1.0 : 0.0,
      auroraSurge: atmosphere.cosmicEvent === 'aurora_surge' ? 1.0 : 0.0,
      camPos: [camX, camY, camZ],
      time: t,
      camYaw: yaw * 0.85,
      horizonNdc,
      fogDensity: 0.0052,
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this._drawSky(common, false);
    this._drawMeshBuffer(this.farmStaticVBO, this.farmStaticVerts, this.vpMat, common, false);
    if (dynVerts > 0 && this.actorVBO) {
      this._drawMeshBuffer(this.actorVBO, dynVerts, this.vpMat, common, false);
    }
  }

  _drawSky(c, flipped) {
    const gl = this.gl;
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVBO);
    gl.enableVertexAttribArray(this.skyLoc.aQuad);
    gl.vertexAttribPointer(this.skyLoc.aQuad, 2, gl.FLOAT, false, 0, 0);

    gl.uniform3fv(this.skyLoc.uSkyTop, c.skyTop);
    gl.uniform3fv(this.skyLoc.uSkyHorizon, c.skyHor);
    gl.uniform3fv(this.skyLoc.uSunDir, c.sunDir);
    gl.uniform3fv(this.skyLoc.uSunColor, c.sunColor);
    gl.uniform1f(this.skyLoc.uDaylight, c.dl);
    gl.uniform1f(this.skyLoc.uStarAlpha, c.starAlpha);
    gl.uniform1f(this.skyLoc.uCloudCover, c.cloudCover);
    gl.uniform1f(this.skyLoc.uRainIntensity, c.rainIntensity);
    gl.uniform1f(this.skyLoc.uTime, c.time);
    gl.uniform1f(this.skyLoc.uCamYaw, c.camYaw);
    gl.uniform1f(this.skyLoc.uFlipped, flipped ? 1.0 : 0.0);
    gl.uniform1f(this.skyLoc.uHorizonNdc, c.horizonNdc);
    if (this.skyLoc.uBloodMoon) gl.uniform1f(this.skyLoc.uBloodMoon, c.bloodMoon || 0);
    if (this.skyLoc.uAuroraSurge) gl.uniform1f(this.skyLoc.uAuroraSurge, c.auroraSurge || 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }

  _drawMeshBuffer(vbo, count, vpMat, c, clipBelowWater) {
    if (count <= 0) return;
    const gl = this.gl;
    const loc = this.meshLoc;
    gl.useProgram(this.meshProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = VERTEX_STRIDE * 4;
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.aNormal);
    gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.aColor);
    gl.vertexAttribPointer(loc.aColor, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc.aEmissive);
    gl.vertexAttribPointer(loc.aEmissive, 1, gl.FLOAT, false, stride, 36);

    gl.uniformMatrix4fv(loc.uViewProj, false, vpMat);
    gl.uniform3fv(loc.uCamPos, c.camPos);
    gl.uniform3fv(loc.uSunDir, c.sunDir);
    gl.uniform3fv(loc.uSunColor, c.sunColor);
    gl.uniform3fv(loc.uSkyTop, c.skyTop);
    gl.uniform3fv(loc.uFogColor, c.skyHor);
    gl.uniform1f(loc.uDaylight, c.dl);
    gl.uniform1f(loc.uFogDensity, c.fogDensity);
    gl.uniform1f(loc.uClipBelowWater, clipBelowWater ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  _drawWaterPlane({ camPos, common, zone, hasUnderwater }) {
    const gl = this.gl;
    const loc = this.waterLoc;
    gl.useProgram(this.waterProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterVBO);
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.reflTex);
    gl.uniform1i(loc.uReflectionTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.underwaterTex);
    gl.uniform1i(loc.uUnderwaterTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.rippleTex);
    gl.uniform1i(loc.uRippleTex, 2);

    gl.uniformMatrix4fv(loc.uViewProj, false, this.vpMat);
    gl.uniform3fv(loc.uCamPos, camPos);
    gl.uniform3fv(loc.uSunDir, common.sunDir);
    gl.uniform3fv(loc.uSunColor, common.sunColor);
    gl.uniform3fv(loc.uFogColor, common.skyHor);
    const deepRgb = (zone.waterPalette?.deep || [16, 48, 72]).map((v) => v / 255);
    const midRgb = (zone.waterPalette?.mid || [28, 92, 118]).map((v) => v / 255);
    gl.uniform3fv(loc.uWaterDeepColor, deepRgb);
    gl.uniform3fv(loc.uWaterBaseColor, midRgb);
    gl.uniform1f(loc.uDaylight, common.dl);
    gl.uniform1f(loc.uTime, common.time);
    gl.uniform1f(loc.uChoppiness, (zone.waveChoppiness || 0.2) + (common.waveBoost || 0));
    gl.uniform1f(loc.uFlow, zone.currentFlow || 0);
    gl.uniform1f(loc.uHorizonRatio, common.horizonRatio ?? WATER_CONFIG.HORIZON_RATIO);
    gl.uniform1f(loc.uShoreRatio, common.shoreRatio ?? WATER_CONFIG.SHORE_RATIO);
    gl.uniform1f(loc.uSideView, common.sideView ?? 0);
    if (loc.uOrbitBlend) gl.uniform1f(loc.uOrbitBlend, common.orbitBlend ?? 0);
    if (loc.uWaterCenterX) gl.uniform1f(loc.uWaterCenterX, common.waterCenterX ?? 0);
    gl.uniform1f(loc.uHasUnderwater, hasUnderwater ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /**
   * Renders a real 3D postcard preview of any zone onto a target 2D canvas (for Map tiles & Detail Popup!).
   */
  renderZonePreviewToCanvas(target2dCanvas, zone) {
    if (!this.available) return false;
    const prevW = this.width;
    const prevH = this.height;
    const pw = target2dCanvas.width;
    const ph = target2dCanvas.height;

    const isArctic = zone.id === 'frozen_lake';
    const isWarm = zone.id === 'stocked_pond' || zone.id === 'river_bend';
    const skyTopHex = isArctic ? zone.skyAccent.nightTop : isWarm ? zone.skyAccent.dawnTop : zone.skyAccent.dayTop;
    const skyHorHex = isArctic ? zone.skyAccent.nightHorizon : isWarm ? zone.skyAccent.dawnHorizon : zone.skyAccent.dayHorizon;

    const previewAtmos = {
      skyTopRgb: hexRgb(skyTopHex).map((v) => Math.round(v * 255)),
      skyHorizonRgb: hexRgb(skyHorHex).map((v) => Math.round(v * 255)),
      daylight: isArctic ? 0.26 : isWarm ? 0.68 : 0.96,
      starAlpha: isArctic ? 0.9 : 0,
      cloudCover: 0.34,
      sunVisible: !isArctic,
      sunProgress: isWarm ? 0.16 : 0.68,
      moonProgress: 0.45,
      period: isArctic ? 'night' : isWarm ? 'dawn' : 'day',
    };

    // Temporarily resize viewport, render 3D postcard, copy to 2D canvas, and restore
    this.width = pw;
    this.height = ph;
    this.canvas.width = pw;
    this.canvas.height = ph;

    // Seed neutral flat ripple texture so preview water looks silky
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.rippleTex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255])
    );

    this.render({ zone, atmosphere: previewAtmos, waterSim: null, previewMode: true, previewTime: 1.8 });

    const ctx2d = target2dCanvas.getContext('2d');
    ctx2d.clearRect(0, 0, pw, ph);
    ctx2d.drawImage(this.canvas, 0, 0, pw, ph);

    // Subtle bottom dark vignette so overlaid map tile & popup labels stay crisp
    const vig = ctx2d.createLinearGradient(0, ph * 0.56, 0, ph);
    vig.addColorStop(0, 'rgba(4, 12, 22, 0)');
    vig.addColorStop(1, 'rgba(4, 12, 22, 0.55)');
    ctx2d.fillStyle = vig;
    ctx2d.fillRect(0, ph * 0.56, pw, ph * 0.44);

    // Restore main viewport size immediately
    this.width = prevW;
    this.height = prevH;
    this.canvas.width = prevW;
    this.canvas.height = prevH;
    return true;
  }
}
