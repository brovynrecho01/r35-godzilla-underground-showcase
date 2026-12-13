"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { gtrAudioEngine } from "@/audio/gtrAudioEngine";
import { useEngineAudio } from "@/context/EngineAudioContext";

/**
 * Calibrated Quad Titanium Exhaust Tip Coordinates for normalized 4.70m GT-R R35 NISMO
 * (measured directly from `Prim 8 / chrome_a` in `gtr-web.glb` after `-0.075m` stance drop).
 * Outer pipes are naturally recessed ~6.8 cm forward following the R35 curved rear diffuser.
 * Adjust `globalOffset`, `pitchDeg`, or individual `tips[i].pos` for effortless micro-tuning.
 */
export const EXHAUST_TIPS_CALIBRATION = {
  /** Global fine-tuning offset [x, y, z] in meters applied to all 4 exhaust tips */
  globalOffset: [0, 0, 0] as [number, number, number],
  /** Upward exhaust pitch tilt in degrees (0 = dead horizontal straight back along -Z) */
  pitchDeg: 0.4,
  /** Outward yaw splay in degrees (0 = strictly parallel to -Z muffler barrels) */
  yawOutDeg: 0.0,
  /** Individual pipe mouth origins seated ~3 cm inside each 120mm slash-cut titanium barrel */
  tips: [
    {
      id: "left-outer",
      side: "left" as const,
      pos: [0.708, 0.276, -2.092] as [number, number, number],
      seed: 1.17,
    },
    {
      id: "left-inner",
      side: "left" as const,
      pos: [0.573, 0.271, -2.16] as [number, number, number],
      seed: 3.73,
    },
    {
      id: "right-inner",
      side: "right" as const,
      pos: [-0.584, 0.271, -2.16] as [number, number, number],
      seed: 6.29,
    },
    {
      id: "right-outer",
      side: "right" as const,
      pos: [-0.719, 0.276, -2.092] as [number, number, number],
      seed: 8.83,
    },
  ],
} as const;

const SPARK_POOL_CAPACITY = 60;
const FLOOR_Y = 0.014;

export interface ExhaustFlamesProps {
  /** Adaptive max spark particles (HIGH: 60, MEDIUM: 35, LOW: 20) */
  maxSparks?: number;
  /** Adaptive FBM noise octave quality (1.0 = 4 octaves HIGH/MEDIUM, 0.0 = 2 octaves LOW) */
  quality?: number;
}

/**
 * Custom GLSL Volumetric Racing Afterburner Flame Vertex Shader:
 * - Scales flame length dynamically along -Z via `uLength` (0.85m – 1.45m)
 * - Adds supersonic radial pulsation & high-frequency lateral whip scaled by distance from nozzle
 */
const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uLength;
  uniform float uSeed;
  uniform float uIsCore;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // vUv.y = 0.0 at titanium pipe mouth (z = 0), 1.0 at far tearing tip (z = -1)
    float t = clamp(vUv.y, 0.0, 1.0);

    // Dynamic radial expansion when throttle pressure surges
    float pressureSwell = 1.0 + uIntensity * (uIsCore > 0.5 ? 0.16 : 0.34) * smoothstep(0.0, 0.32, t);
    pos.xy *= pressureSwell;

    // Supersonic high-frequency lateral jet whip (zero at nozzle throat, tearing near tip)
    float whipAmp = t * t * (0.018 + 0.036 * uIntensity) * (uIsCore > 0.5 ? 0.65 : 1.15);
    float phaseA = uTime * 36.0 - t * 14.0 + uSeed * 6.2831;
    float phaseB = uTime * 27.0 - t * 9.5 + uSeed * 3.1415;
    pos.x += sin(phaseA) * whipAmp;
    pos.y += cos(phaseB) * whipAmp * 0.85;

    // Slight thermal buoyancy lift at extreme flame tail
    pos.y += t * t * t * 0.032 * uLength;

    // Stretch smoothly along -Z according to dynamic uLength (meters)
    pos.z *= max(0.05, uLength);

    vLocalPos = pos;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

/**
 * Custom GLSL Volumetric Flame-Throwing Fragment Shader:
 * - True 3D Simplex Noise + 4-octave FBM flowing rapidly rearward (uv.y - uTime * 22.0)
 * - Distance-amplified lateral distortion for razor-sharp tearing flame tongues (zero blurry cone)
 * - Authentic Racing Afterburner Combustion Ramp:
 *    0% – 22%: Electric Blue-White Nozzle Core & Pulsing Mach Shock Diamonds (#E8FAFF -> #2563EB -> #6D28D9)
 *   22% – 68%: Super-Bright Golden-Orange Mid Plasma Jet (#FFE885 -> #FF7B00)
 *   68% – 100%: Incandescent Tearing Red-Orange Flame Tips (#FF1E00)
 */
const FLAME_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uLength;
  uniform float uSeed;
  uniform float uIsCore;
  uniform float uQuality;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  // --- Ashima 3D Simplex Noise (seamless on cylindrical shells & volumetric fins) ---
  vec4 permute(vec4 x) {
    return mod(((x * 34.0) + 1.0) * x, 289.0);
  }
  vec4 taylorInvSqrt(vec4 r) {
    return 1.79284291400159 - 0.85373472095314 * r;
  }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm(vec3 p) {
    float val = 0.0;
    float amp = 0.54;
    int maxOctaves = uQuality > 0.5 ? 4 : 2;
    for (int i = 0; i < 4; i++) {
      if (i >= maxOctaves) break;
      val += amp * snoise(p);
      p = p * 2.12 + vec3(1.7, -2.3, 0.9);
      amp *= 0.48;
    }
    return val;
  }

  void main() {
    if (uIntensity < 0.015) discard;

    float t = clamp(vUv.y, 0.0, 1.0);
    float angle = vUv.x * 6.2831853;

    // Seamless 3D sample coordinates: ring on Core Jet Shell, true XY on Crossed Turbulent Fins
    vec2 radialCoord = uIsCore > 0.5
      ? vec2(cos(angle), sin(angle)) * (1.35 + t * 0.65)
      : vLocalPos.xy * 21.0;

    // High-speed supersonic rearward advection (uv.y - uTime * 22.0) + secondary turbulent shear
    float jetSpeed = t * (2.8 * max(0.65, uLength)) - uTime * 22.0;
    float shearSpeed = t * (5.2 * max(0.65, uLength)) - uTime * 31.0;

    // Distance-based lateral distortion so nozzle stays tight while mid/tail shreds violently
    float distortAmt = pow(t, 1.32) * 1.45;
    float nLateral = snoise(vec3(radialCoord * 0.85, shearSpeed * 0.45 + uSeed * 7.1));
    vec2 distortedCoord = radialCoord + vec2(nLateral, -nLateral * 0.8) * distortAmt;

    // 4-octave FBM turbulent plasma density in [0..1]
    float fbmMain = fbm(vec3(distortedCoord * 1.15, jetSpeed + uSeed * 11.3)) * 0.5 + 0.5;
    float fbmFine = snoise(vec3(distortedCoord * 2.75, shearSpeed + uSeed * 19.7)) * 0.5 + 0.5;
    float turb = clamp(fbmMain * 0.68 + fbmFine * 0.32, 0.0, 1.0);

    // Effective flame reach scaled by live uIntensity
    float activeReach = mix(0.32, 1.0, pow(clamp(uIntensity, 0.0, 1.0), 0.72));
    float tScaled = t / max(0.25, activeReach);

    // Sharp tearing axial cutout at the flame tip (jagged fire tongues, NOT blurry cone)
    float tipErosion = mix(0.26, 0.92, smoothstep(0.18, 0.98, tScaled));
    float tearingMask = smoothstep(tipErosion - 0.16, tipErosion + 0.07, turb + (1.0 - tScaled) * 0.52);

    // Smooth entry right inside the titanium nozzle mouth & clean 0.0 exit before mesh end
    float nozzleFade = smoothstep(0.0, 0.038, t);
    float tailSafetyFade = 1.0 - smoothstep(0.84, 0.995, tScaled);

    // Radial / fin-edge profile + grazing-angle fade (eliminates flat-plane edge artifacts in 360° orbit)
    float absNdotV = abs(dot(normalize(vViewDir), normalize(vWorldNormal)));
    float shapeMask = 1.0;

    if (uIsCore > 0.5) {
      // Core Jet Shell: bright dense core with slight Fresnel wall concentration
      float fresnelBoost = mix(0.72, 1.18, pow(absNdotV, 0.55));
      shapeMask = fresnelBoost * mix(1.0, tearingMask, smoothstep(0.14, 0.62, tScaled));
    } else {
      // Crossed Turbulent Fins: lateral radial falloff heavily torn by FBM noise
      float finDist = abs(vUv.x - 0.5) * 2.0;
      float radialNoise = (turb - 0.45) * (0.28 + t * 0.85);
      float finProfile = 1.0 - smoothstep(0.22, 0.94, finDist - radialNoise);
      // Smoothly attenuate a fin only when viewed nearly edge-on so 360° views stay volumetric
      float viewAngleFade = smoothstep(0.09, 0.44, absNdotV);
      shapeMask = finProfile * tearingMask * viewAngleFade;
    }

    // --- AUTHENTIC RACING AFTERBURNER COLOR RAMP ---
    // Perturb zone lookup slightly with turbulence so color zones flicker organically
    float zoneT = clamp(tScaled + (turb - 0.5) * 0.13 * smoothstep(0.05, 0.55, tScaled), 0.0, 1.0);

    vec3 colWhiteBlue = vec3(0.910, 0.980, 1.000); // #E8FAFF incandescent nozzle plasma
    vec3 colElecBlue  = vec3(0.145, 0.388, 0.922); // #2563EB electric blue
    vec3 colViolet    = vec3(0.427, 0.157, 0.851); // #6D28D9 violet transition
    vec3 colGold      = vec3(1.000, 0.910, 0.522); // #FFE885 super-hot mid plasma
    vec3 colOrange    = vec3(1.000, 0.482, 0.000); // #FF7B00 racing orange jet
    vec3 colRedEmber  = vec3(1.000, 0.118, 0.000); // #FF1E00 tearing flame tips

    // 0% – 22%: Nozzle Core & Electric Blue-Violet Transition
    vec3 coreRamp = mix(colWhiteBlue, colElecBlue, smoothstep(0.02, 0.14, zoneT));
    coreRamp = mix(coreRamp, colViolet, smoothstep(0.13, 0.22, zoneT));

    // 22% – 68%: Mid Plasma Jet (Gold -> Bright Orange)
    vec3 midRamp = mix(colGold, colOrange, smoothstep(0.26, 0.66, zoneT));

    // 68% – 100%: Tearing Flame Tips (Orange -> Deep Red-Orange)
    vec3 tipRamp = mix(colOrange, colRedEmber, smoothstep(0.64, 0.92, zoneT));

    vec3 flameColor = mix(coreRamp, midRamp, smoothstep(0.17, 0.28, zoneT));
    flameColor = mix(flameColor, tipRamp, smoothstep(0.60, 0.74, zoneT));

    // Mach Shock Diamonds (rapid standing pressure rings right out of the titanium pipe: 0% – 24%)
    float diamondFreq = 52.0 * max(0.75, uLength);
    float diamondWave = pow(max(0.0, cos(t * diamondFreq - uTime * 16.0 + uSeed * 3.5)), 4.5);
    float diamondZone = smoothstep(0.015, 0.055, tScaled) * (1.0 - smoothstep(0.16, 0.29, tScaled));
    float diamondCenter = uIsCore > 0.5 ? 1.0 : (1.0 - smoothstep(0.0, 0.48, abs(vUv.x - 0.5) * 2.0));
    float shockDiamond = diamondWave * diamondZone * diamondCenter;

    flameColor = mix(flameColor, colWhiteBlue, clamp(shockDiamond * 0.92, 0.0, 1.0));

    // Crisp hot plasma filaments threading through mid-jet
    float hotStreak = smoothstep(0.68, 0.92, turb) * (1.0 - smoothstep(0.32, 0.78, tScaled));
    flameColor = mix(flameColor, colGold, hotStreak * 0.45);

    // HDR Emission scaling (triggers cinematic <Bloom luminanceThreshold={1.1}> on core & diamonds)
    float hdrGain = mix(2.75, 1.45, smoothstep(0.05, 0.65, zoneT));
    hdrGain += shockDiamond * 1.95;
    if (uIsCore < 0.5) {
      hdrGain *= 0.86;
    }

    float alpha = nozzleFade * tailSafetyFade * shapeMask * clamp(uIntensity * 1.15, 0.0, 1.0);
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(flameColor * hdrGain * alpha, alpha);
  }
`;

const NOZZLE_GLOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NOZZLE_GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uIntensity;
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    if (uIntensity < 0.015) discard;
    float r = length((vUv - 0.5) * 2.0);
    if (r > 1.0) discard;

    float flicker = 0.88 + 0.12 * sin(uTime * 48.0 + uSeed * 9.0);
    float core = exp(-r * r * 3.4);
    float rim = smoothstep(1.0, 0.35, r);
    vec3 col = mix(vec3(0.18, 0.45, 1.0), vec3(0.95, 0.99, 1.0), core);
    float a = rim * uIntensity * flicker;
    gl_FragColor = vec4(col * 2.6 * a, a);
  }
`;

/**
 * Builds the 3D Core Jet Shell geometry:
 * Exact CylinderGeometry(0.048, 0.012, 1.0, 20, 16, true) oriented along -Z
 * with base radius 0.048 at z = 0 (uv.y = 0) and tapered tip 0.012 at z = -1.0 (uv.y = 1).
 */
function createCoreJetGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.048, 0.012, 1.0, 20, 16, true);
  // Rotate so top (+Y, r=0.048) aligns to +Z, bottom (-Y, r=0.012) aligns to -Z
  geo.rotateX(Math.PI / 2);
  // Shift rearward so nozzle mouth sits at exact z = 0 and tip extends to z = -1.0
  geo.translate(0, 0, -0.5);

  // Flip V so uv.y = 0.0 at nozzle mouth (z = 0) and uv.y = 1.0 at far tip (z = -1.0)
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, 1.0 - uv.getY(i));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 3 intersecting curved & tapered longitudinal flame fins rotated at 0°, 60°, and 120°
 * around the exhaust axis (-Z) so the flame jet reads richly volumetric from every 360° angle.
 */
function createCrossedTurbulentFinsGeometry(): THREE.BufferGeometry {
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const segsU = 8;
  const segsV = 22;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let vertexOffset = 0;

  for (let f = 0; f < angles.length; f++) {
    const theta = angles[f];
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Fin plane tangent (in XY) and normal (perpendicular in XY)
    const tx = cosT;
    const ty = sinT;
    const nx = -sinT;
    const ny = cosT;

    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV; // 0 at nozzle (z = 0), 1 at far tip (z = -1)
      const z = -v;

      // Plume envelope: starts at pipe radius (~0.052), expands cleanly in turbulent mid-zone (~0.088), tapers to 0.016 tip
      const swell = Math.sin(Math.pow(v, 0.7) * Math.PI);
      const halfWidth = 0.048 * (1.0 - v * 0.72) + swell * 0.048;

      for (let iu = 0; iu <= segsU; iu++) {
        const u = iu / segsU; // 0..1 across width
        const s = (u - 0.5) * 2.0; // -1..1

        // Subtle curved transverse arch & gentle longitudinal S-curve so fins never look rigid
        const archOffset = (1.0 - s * s) * 0.008 * Math.sin(v * Math.PI + f * 1.2);
        const lateral = s * halfWidth;

        const px = tx * lateral + nx * archOffset;
        const py = ty * lateral + ny * archOffset;

        positions.push(px, py, z);
        normals.push(nx, ny, 0);
        uvs.push(u, v);
      }
    }

    const rowStride = segsU + 1;
    for (let iv = 0; iv < segsV; iv++) {
      for (let iu = 0; iu < segsU; iu++) {
        const a = vertexOffset + iv * rowStride + iu;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    vertexOffset += (segsV + 1) * (segsU + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface FlameUniforms {
  [uniform: string]: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
  uLength: THREE.IUniform<number>;
  uSeed: THREE.IUniform<number>;
  uIsCore: THREE.IUniform<number>;
  uQuality: THREE.IUniform<number>;
}

interface NozzleUniforms {
  [uniform: string]: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
  uSeed: THREE.IUniform<number>;
}

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
}

/**
 * Volumetric 360° Quad Titanium Exhaust Flame-Throwing System:
 * - Mounted at the 4 calibrated GT-R R35 NISMO quad exhaust tips inside `CarModel.tsx`
 * - Dual-layer geometry per tip: Core Jet Shell + 3 Crossed Turbulent Fins (0°/60°/120°) + Nozzle Glow
 * - Custom GLSL 3D Simplex FBM Afterburner Shader (Mach Shock Diamonds -> Golden Plasma -> Tearing Red Tips)
 * - Adaptive InstancedMesh hot carbon sparks with floor bounce & gravity (60 / 35 / 20)
 * - 2 dynamic `#FF5511` bounce PointLights synced 1:1 to staccato exhaust pop impulses
 * - Strictly gated by `isRevHolding`: rapid extinction (<0.15s) on throttle release
 */
export default function ExhaustFlames({
  maxSparks = 60,
  quality = 1.0,
}: ExhaustFlamesProps) {
  const { telemetryRef } = useEngineAudio();
  const maxSparksRef = useRef(maxSparks);
  const qualityRef = useRef(quality);

  useEffect(() => {
    maxSparksRef.current = Math.max(
      1,
      Math.min(SPARK_POOL_CAPACITY, Math.round(maxSparks))
    );
  }, [maxSparks]);

  useEffect(() => {
    qualityRef.current = quality;
  }, [quality]);

  const flamesGroupRef = useRef<THREE.Group>(null);
  const sparksMeshRef = useRef<THREE.InstancedMesh>(null);
  const leftBounceLightRef = useRef<THREE.PointLight>(null);
  const rightBounceLightRef = useRef<THREE.PointLight>(null);

  // Per-pipe mutable physics state (60 FPS zero-allocation)
  const pipeIntensityRef = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const pipeLengthRef = useRef<[number, number, number, number]>([0.85, 0.85, 0.85, 0.85]);
  const pipePopImpulseRef = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const pendingSparkPipesRef = useRef<Array<{ pipeIndex: number; strength: number }>>([]);

  // Pre-allocated scratch math objects for 60 FPS InstancedMesh spark updates
  const sparkPoolRef = useRef<SparkParticle[] | null>(null);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const upAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const sparkWhiteHot = useMemo(() => new THREE.Color("#FFF6CC"), []);
  const sparkOrange = useMemo(() => new THREE.Color("#FF6B00"), []);
  const sparkRed = useMemo(() => new THREE.Color("#FF1800"), []);
  const flameBounceBase = useMemo(() => new THREE.Color("#FF5511"), []);
  const flameBounceHot = useMemo(() => new THREE.Color("#FF9955"), []);

  // Calibrated 4 pipe world positions (inside car root space)
  const calibratedTips = useMemo(() => {
    const [gx, gy, gz] = EXHAUST_TIPS_CALIBRATION.globalOffset;
    const pitchRad = THREE.MathUtils.degToRad(EXHAUST_TIPS_CALIBRATION.pitchDeg);
    const yawOutRad = THREE.MathUtils.degToRad(EXHAUST_TIPS_CALIBRATION.yawOutDeg);

    return EXHAUST_TIPS_CALIBRATION.tips.map((tip) => ({
      ...tip,
      worldPos: [
        tip.pos[0] + gx,
        tip.pos[1] + gy,
        tip.pos[2] + gz,
      ] as [number, number, number],
      rotation: [
        pitchRad,
        tip.side === "left" ? yawOutRad : -yawOutRad,
        0,
      ] as [number, number, number],
    }));
  }, []);

  // Build shared geometries & per-pipe shader materials once
  const {
    coreJetGeo,
    crossedFinsGeo,
    nozzleGlowGeo,
    sparkGeo,
    sparkMat,
    pipeMaterials,
    cleanup,
  } = useMemo(() => {
    const coreGeo = createCoreJetGeometry();
    const finsGeo = createCrossedTurbulentFinsGeometry();
    const nozzleGeo = new THREE.CircleGeometry(0.047, 20);
    // Face -Z (rearward out of the exhaust barrel)
    nozzleGeo.rotateY(Math.PI);

    // Sleek stretched ember streak geometry aligned along +Y for quaternion.setFromUnitVectors
    const emberGeo = new THREE.CylinderGeometry(0.0008, 0.0028, 0.042, 4, 1);
    const emberMat = new THREE.MeshBasicMaterial({
      color: "#FFFFFF",
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    const materials = EXHAUST_TIPS_CALIBRATION.tips.map((tip) => {
      const coreUniforms: FlameUniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uLength: { value: 0.9 },
        uSeed: { value: tip.seed },
        uIsCore: { value: 1.0 },
        uQuality: { value: 1.0 },
      };

      const finsUniforms: FlameUniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uLength: { value: 0.9 },
        uSeed: { value: tip.seed + 0.41 },
        uIsCore: { value: 0.0 },
        uQuality: { value: 1.0 },
      };

      const nozzleUniforms: NozzleUniforms = {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uSeed: { value: tip.seed },
      };

      const coreMat = new THREE.ShaderMaterial({
        vertexShader: FLAME_VERTEX_SHADER,
        fragmentShader: FLAME_FRAGMENT_SHADER,
        uniforms: coreUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

      const finsMat = new THREE.ShaderMaterial({
        vertexShader: FLAME_VERTEX_SHADER,
        fragmentShader: FLAME_FRAGMENT_SHADER,
        uniforms: finsUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

      const nozzleMat = new THREE.ShaderMaterial({
        vertexShader: NOZZLE_GLOW_VERTEX_SHADER,
        fragmentShader: NOZZLE_GLOW_FRAGMENT_SHADER,
        uniforms: nozzleUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

      return {
        coreMat,
        finsMat,
        nozzleMat,
        coreUniforms,
        finsUniforms,
        nozzleUniforms,
      };
    });

    return {
      coreJetGeo: coreGeo,
      crossedFinsGeo: finsGeo,
      nozzleGlowGeo: nozzleGeo,
      sparkGeo: emberGeo,
      sparkMat: emberMat,
      pipeMaterials: materials,
      cleanup: () => {
        coreGeo.dispose();
        finsGeo.dispose();
        nozzleGeo.dispose();
        emberGeo.dispose();
        emberMat.dispose();
        materials.forEach((m) => {
          m.coreMat.dispose();
          m.finsMat.dispose();
          m.nozzleMat.dispose();
        });
      },
    };
  }, []);

  // Initialize spark pool and zero-scale all instances on mount
  useEffect(() => {
    const pool: SparkParticle[] = Array.from(
      { length: SPARK_POOL_CAPACITY },
      () => ({
        active: false,
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.4,
        size: 1,
      })
    );
    sparkPoolRef.current = pool;

    if (sparksMeshRef.current) {
      const zeroDummy = new THREE.Object3D();
      zeroDummy.scale.set(0, 0, 0);
      zeroDummy.updateMatrix();
      for (let i = 0; i < SPARK_POOL_CAPACITY; i++) {
        sparksMeshRef.current.setMatrixAt(i, zeroDummy.matrix);
        sparksMeshRef.current.setColorAt(i, sparkOrange);
      }
      sparksMeshRef.current.instanceMatrix.needsUpdate = true;
      if (sparksMeshRef.current.instanceColor) {
        sparksMeshRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [sparkOrange]);

  // Subscribe 1:1 to GtrAudioEngine exhaust pop impulses (fires after 1st rev loop cycle & during smooth trailing overrun)
  useEffect(() => {
    const unsubscribe = gtrAudioEngine.subscribeExhaustPop(
      (pipeIndex, intensity) => {
        if (!gtrAudioEngine.isExhaustPopActive()) return;
        const safeIdx = Math.max(0, Math.min(3, pipeIndex));
        pipePopImpulseRef.current[safeIdx] = Math.max(
          pipePopImpulseRef.current[safeIdx],
          intensity
        );
        pendingSparkPipesRef.current.push({
          pipeIndex: safeIdx,
          strength: intensity,
        });

        // 45% chance of rapid companion twin-pipe crackle on same bank for organic quad-tip cadence
        if (Math.random() < 0.45) {
          const companion =
            safeIdx === 0 ? 1 : safeIdx === 1 ? 0 : safeIdx === 2 ? 3 : 2;
          pipePopImpulseRef.current[companion] = Math.max(
            pipePopImpulseRef.current[companion],
            intensity * 0.72
          );
          pendingSparkPipesRef.current.push({
            pipeIndex: companion,
            strength: intensity * 0.7,
          });
        }
      }
    );
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const isPopWindowActive = gtrAudioEngine.isExhaustPopActive();
    const isHoldingAfterLoop = gtrAudioEngine.isRevHoldingAfterFirstLoop();

    const telemetry = telemetryRef.current;
    const liveEnergy = isPopWindowActive
      ? Math.max(telemetry.audioEnergy, gtrAudioEngine.getAudioEnergy())
      : 0;

    const pipeInt = pipeIntensityRef.current;
    const pipeLen = pipeLengthRef.current;
    const pipePop = pipePopImpulseRef.current;
    const pool = sparkPoolRef.current;
    const activeSparkLimit = maxSparksRef.current;

    const spawnSparkBurst = (pipeIndex: number, count: number, boostVel = 1.0) => {
      if (!pool) return;
      const origin = calibratedTips[pipeIndex].worldPos;
      let spawned = 0;

      for (let i = 0; i < activeSparkLimit && spawned < count; i++) {
        const p = pool[i];
        if (p.active) continue;

        p.active = true;
        p.age = 0;
        p.maxAge = 0.22 + Math.random() * 0.32;
        p.size = 0.7 + Math.random() * 1.15;

        const rAngle = Math.random() * Math.PI * 2;
        const rRad = Math.random() * 0.032;
        p.pos.set(
          origin[0] + Math.cos(rAngle) * rRad,
          origin[1] + Math.sin(rAngle) * rRad,
          origin[2] - 0.04 - Math.random() * 0.08
        );

        const speed = (5.4 + Math.random() * 5.8) * boostVel;
        const spread = 0.44 + Math.random() * 0.78;
        p.vel.set(
          (Math.random() - 0.5) * spread * 1.45,
          (Math.random() - 0.35) * spread * 1.1 + 0.22,
          -speed
        );

        spawned++;
      }
    };

    // Drain 1:1 audio-triggered spark bursts (active after 1st rev loop & during trailing overrun tail)
    if (pendingSparkPipesRef.current.length > 0) {
      if (isPopWindowActive) {
        for (const ev of pendingSparkPipesRef.current) {
          spawnSparkBurst(ev.pipeIndex, 5 + Math.round(ev.strength * 4), 1.2);
        }
      }
      pendingSparkPipesRef.current.length = 0;
    }

    // --- 1. Post-First-Loop & Trailing Overrun Staccato Flame Envelope ---
    let leftBankPower = 0;
    let rightBankPower = 0;

    for (let i = 0; i < 4; i++) {
      if (!isPopWindowActive) {
        // Extinguish cleanly to 0.0 once trailing overrun finishes (zero flame at idle or during 1st loop)
        pipePop[i] = 0;
        pipeInt[i] = THREE.MathUtils.lerp(
          pipeInt[i],
          0,
          1 - Math.exp(-32.0 * dt)
        );
        if (pipeInt[i] < 0.012) pipeInt[i] = 0;

        pipeLen[i] = THREE.MathUtils.lerp(
          pipeLen[i],
          0.35,
          1 - Math.exp(-24.0 * dt)
        );
      } else {
        // Crisp staccato pop retraction (~120ms snap-back after each 30ms spike)
        pipePop[i] = Math.max(0, pipePop[i] - dt * 8.2);

        // Subtle ember flutter ONLY while still holding past loop 1 (pure discrete pops during trailing tail)
        const seed = calibratedTips[i].seed;
        const microCrack = isHoldingAfterLoop
          ? Math.max(
              0,
              Math.sin(t * 38.0 + seed * 5.3) * Math.cos(t * 21.0 + seed)
            ) *
            (0.16 + liveEnergy * 0.22)
          : 0;

        const desiredIntensity = Math.min(1.0, Math.max(pipePop[i], microCrack));

        // 30ms explosive attack spike (0.0 -> 1.0), snappy breakup retraction
        const rate = desiredIntensity > pipeInt[i] ? 95.0 : 14.5;
        pipeInt[i] = THREE.MathUtils.lerp(
          pipeInt[i],
          desiredIntensity,
          1 - Math.exp(-rate * dt)
        );
        if (pipeInt[i] < 0.008) pipeInt[i] = 0;

        // Explosive length expansion up to 1.45m on pop peaks, compact nozzle lick between pops
        const targetLength =
          pipePop[i] > 0.15
            ? THREE.MathUtils.lerp(
                0.85,
                1.45,
                Math.min(1, pipePop[i] * 0.85 + liveEnergy * 0.25)
              )
            : 0.34 + microCrack * 0.85;

        const lenRate = targetLength > pipeLen[i] ? 68.0 : 15.0;
        pipeLen[i] = THREE.MathUtils.lerp(
          pipeLen[i],
          THREE.MathUtils.clamp(targetLength, 0.32, 1.45),
          1 - Math.exp(-lenRate * dt)
        );
      }

      if (i < 2) {
        leftBankPower = Math.max(leftBankPower, pipeInt[i]);
      } else {
        rightBankPower = Math.max(rightBankPower, pipeInt[i]);
      }
    }

    // Push per-pipe uniform updates through the Three.js scene graph ref (React 19 immutability-safe)
    if (flamesGroupRef.current) {
      flamesGroupRef.current.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const pipeIdx = obj.userData?.pipeIndex;
        if (typeof pipeIdx !== "number") return;
        const mat = obj.material;
        if (!(mat instanceof THREE.ShaderMaterial)) return;

        if (mat.uniforms.uTime) {
          mat.uniforms.uTime.value = t;
        }
        if (mat.uniforms.uIntensity) {
          mat.uniforms.uIntensity.value = pipeInt[pipeIdx];
        }
        if (mat.uniforms.uLength) {
          mat.uniforms.uLength.value = pipeLen[pipeIdx];
        }
        if (mat.uniforms.uQuality) {
          mat.uniforms.uQuality.value = qualityRef.current;
        }
      });
    }

    // --- 3. Dynamic Bounce PointLights (#FF5511, decay 2, distance 4.5) ---
    if (leftBounceLightRef.current) {
      const flickerL = 0.84 + 0.24 * Math.sin(t * 58.0) * Math.cos(t * 23.0 + 0.7);
      leftBounceLightRef.current.intensity =
        leftBankPower > 0.02 ? leftBankPower * 12.5 * flickerL : 0;
      leftBounceLightRef.current.color.lerpColors(
        flameBounceBase,
        flameBounceHot,
        Math.min(1, leftBankPower * 0.65)
      );
    }

    if (rightBounceLightRef.current) {
      const flickerR = 0.84 + 0.24 * Math.sin(t * 62.0 + 1.9) * Math.cos(t * 27.0);
      rightBounceLightRef.current.intensity =
        rightBankPower > 0.02 ? rightBankPower * 12.5 * flickerR : 0;
      rightBounceLightRef.current.color.lerpColors(
        flameBounceBase,
        flameBounceHot,
        Math.min(1, rightBankPower * 0.65)
      );
    }

    // --- 4. Simulate & Render Adaptive Hot Carbon Sparks (InstancedMesh: 60 / 35 / 20) ---
    if (pool && sparksMeshRef.current) {
      let anyUpdated = false;

      for (let i = 0; i < SPARK_POOL_CAPACITY; i++) {
        const p = pool[i];
        if (!p.active) continue;

        anyUpdated = true;
        p.age += dt;
        if (p.age >= p.maxAge || i >= activeSparkLimit) {
          p.active = false;
          dummyObj.position.set(0, -10, 0);
          dummyObj.scale.set(0, 0, 0);
          dummyObj.updateMatrix();
          sparksMeshRef.current.setMatrixAt(i, dummyObj.matrix);
          continue;
        }

        // Subtle gravity + aerodynamic drag
        p.vel.y -= 6.8 * dt;
        p.vel.multiplyScalar(1 - 1.35 * dt);
        p.pos.addScaledVector(p.vel, dt);

        // Concrete garage floor skitter bounce
        if (p.pos.y < FLOOR_Y) {
          p.pos.y = FLOOR_Y;
          p.vel.y = Math.abs(p.vel.y) * 0.42;
          p.vel.x += (Math.random() - 0.5) * 0.6;
          p.vel.z *= 0.78;
        }

        const life = p.age / p.maxAge;
        const speed = p.vel.length();

        dummyObj.position.copy(p.pos);
        if (speed > 0.05) {
          tmpDir.copy(p.vel).divideScalar(speed);
          dummyObj.quaternion.setFromUnitVectors(upAxis, tmpDir);
        }

        const fade = 1.0 - life * life;
        const streakLen = THREE.MathUtils.clamp(speed * 0.26, 0.55, 2.4) * p.size * fade;
        const radiusScale = p.size * fade;
        dummyObj.scale.set(radiusScale, streakLen, radiusScale);
        dummyObj.updateMatrix();
        sparksMeshRef.current.setMatrixAt(i, dummyObj.matrix);

        // Cooling incandescent color ramp: White-Gold -> Blazing Orange -> Red Ember
        if (life < 0.3) {
          tmpColor.lerpColors(sparkWhiteHot, sparkOrange, life / 0.3);
        } else {
          tmpColor.lerpColors(sparkOrange, sparkRed, (life - 0.3) / 0.7);
        }
        // HDR boost so sparks sparkle crisply through postprocessing Bloom
        tmpColor.multiplyScalar(2.4 * fade);
        sparksMeshRef.current.setColorAt(i, tmpColor);
      }

      if (anyUpdated) {
        sparksMeshRef.current.instanceMatrix.needsUpdate = true;
        if (sparksMeshRef.current.instanceColor) {
          sparksMeshRef.current.instanceColor.needsUpdate = true;
        }
      }
    }
  });

  return (
    <group ref={flamesGroupRef} name="gtr-quad-exhaust-flames">
      {/* 4 Volumetric Quad Titanium Exhaust Flame Assemblies */}
      {calibratedTips.map((tip, idx) => (
        <group
          key={tip.id}
          name={`exhaust-flame-${tip.id}`}
          position={tip.worldPos}
          rotation={tip.rotation}
        >
          {/* (a) Core Jet Shell: Tapered supersonic plasma cylinder + Mach shock diamonds */}
          <mesh
            geometry={coreJetGeo}
            material={pipeMaterials[idx].coreMat}
            userData={{ pipeIndex: idx }}
            frustumCulled={false}
            renderOrder={12}
          />

          {/* (b) Crossed Turbulent Fins: 3 intersecting longitudinal planes (0°/60°/120°) */}
          <mesh
            geometry={crossedFinsGeo}
            material={pipeMaterials[idx].finsMat}
            userData={{ pipeIndex: idx }}
            frustumCulled={false}
            renderOrder={13}
          />

          {/* (c) Recessed Incandescent Nozzle Throat Glow inside titanium barrel */}
          <mesh
            position={[0, 0, 0.012]}
            geometry={nozzleGlowGeo}
            material={pipeMaterials[idx].nozzleMat}
            userData={{ pipeIndex: idx }}
            frustumCulled={false}
            renderOrder={11}
          />
        </group>
      ))}

      {/* Adaptive Hot Carbon Sparks (60 HIGH / 35 MEDIUM / 20 LOW) */}
      <instancedMesh
        ref={sparksMeshRef}
        args={[sparkGeo, sparkMat, SPARK_POOL_CAPACITY]}
        frustumCulled={false}
        renderOrder={14}
      />

      {/* 2 Dynamic Rear Bounce PointLights (#FF5511) illuminating carbon diffuser & wet floor */}
      <pointLight
        ref={leftBounceLightRef}
        position={[0.64, 0.28, -2.38]}
        color="#FF5511"
        intensity={0}
        distance={4.5}
        decay={2}
      />
      <pointLight
        ref={rightBounceLightRef}
        position={[-0.65, 0.28, -2.38]}
        color="#FF5511"
        intensity={0}
        distance={4.5}
        decay={2}
      />
    </group>
  );
}
