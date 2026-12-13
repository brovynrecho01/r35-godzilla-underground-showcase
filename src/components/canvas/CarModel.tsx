"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { GTR_MODEL_CONFIG } from "@/data/gtrData";
import { useEngineAudio } from "@/context/EngineAudioContext";
import {
  createCarbonFiberTextures,
  createLeatherAlcantaraTextures,
} from "@/utils/proceduralTextures";
import CockpitInterior, {
  COCKPIT_DRIVER_EYE_POS,
  COCKPIT_DRIVER_LOOK_TARGET,
} from "./CockpitInterior";
import EngineBay from "./EngineBay";
import ExhaustFlames from "./ExhaustFlames";
import VehicleLights, { evaluateXenonHidRamp } from "./VehicleLights";

/**
 * Toggle between architectural R35 placeholder (`false`)
 * and compressed real GLB model at `/models/gtr-web.glb` (`true`).
 */
export const USE_REAL_MODEL = true;

const TARGET_CAR_LENGTH = 4.7;
const DRACO_DECODER_PATH = "/draco/";
const SUSPENSION_DROP = 0.075; // Lowered stance drop (0.06–0.09 range)
const NEGATIVE_CAMBER_DEG = 4.5; // Aggressive inward-top negative camber
const TIRE_SQUASH_SINK = 0.005; // 5mm tire load compression into floor for zero air gap

interface TireFootprint {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
}

const FALLBACK_TIRE_FOOTPRINTS: TireFootprint[] = [
  { id: "Wheel.Ft.L", x: 0.82, z: 1.38, width: 0.3, length: 0.66 },
  { id: "Wheel.Ft.R", x: -0.82, z: 1.38, width: 0.3, length: 0.66 },
  { id: "Wheel.Bk.L", x: 0.84, z: -1.36, width: 0.32, length: 0.66 },
  { id: "Wheel.Bk.R", x: -0.84, z: -1.36, width: 0.32, length: 0.66 },
];

/**
 * Easy-to-calibrate driver eye POV constants relative to the 4.7m normalized car (+Z front, +X left).
 * Synced directly to the bespoke CockpitInterior driver bucket seat & racing steering wheel.
 */
export const DRIVER_EYE_CALIBRATION = {
  /** Distance behind steering wheel center along -Z (meters) */
  backOffset: 0.51,
  /** Eye height above steering wheel rim top (meters) */
  aboveRimOffset: 0.055,
  /** Fine manual offset [x, y, z] for micro-tuning seat height / fore-aft */
  fineOffset: [0, 0, 0] as [number, number, number],
  /** Standard R35 fallbacks aligned with CockpitInterior */
  fallbackLHD: [...COCKPIT_DRIVER_EYE_POS] as [number, number, number],
  fallbackRHD: [
    -COCKPIT_DRIVER_EYE_POS[0],
    COCKPIT_DRIVER_EYE_POS[1],
    COCKPIT_DRIVER_EYE_POS[2],
  ] as [number, number, number],
  /** Vertical clamp inside cabin roof & above steering column */
  minEyeY: 0.9,
  maxEyeY: 1.03,
} as const;

export interface DriverCockpitPose {
  eyePos: [number, number, number];
  lookTarget: [number, number, number];
  side: "LHD" | "RHD";
}

/**
 * Calibrated driver seat POV (`driverEyePos`) aligned with the bespoke CockpitInterior
 * driver bucket seat headrest, racing steering wheel, 3-dial cluster, and center MFD.
 */
function detectDriverCockpitPose(): DriverCockpitPose {
  const [fx, fy, fz] = DRIVER_EYE_CALIBRATION.fineOffset;
  const [ex, ey, ez] = COCKPIT_DRIVER_EYE_POS;
  const [lx, ly, lz] = COCKPIT_DRIVER_LOOK_TARGET;

  return {
    eyePos: [ex + fx, ey + fy, ez + fz],
    lookTarget: [lx + fx, ly + fy, lz + fz],
    side: "LHD",
  };
}

const WHEEL_NODE_NAMES = new Set([
  "Wheel.Ft.L",
  "Wheel.Ft.R",
  "Wheel.Bk.L",
  "Wheel.Bk.R",
]);

/**
 * Audited Body primitive indices in `gtr-web.glb` (Node 0 `Body`, 25 primitives):
 *  00: Main body panels (CarpaintMetallicBlack) -> Glossy Jet Black
 *  01: Clear headlight/lamp lenses -> Clear glass cover
 *  02: License plate -> Preserve texture
 *  04: Headlight emitters -> Emissive Bloom
 *  06, 18, 21: Front bumper lip, hood, roof, diffuser, rear spoiler -> 2x2 Twill Carbon Fiber
 *  09, 11, 15, 24: Lower body trim stripe, mirrors, badges -> Glossy Nismo Red
 *  10, 16, 23: Bucket seats, steering wheel, cabin suede trim -> Matte Alcantara (#0A0B0E)
 *  12: Taillight emitters -> Emissive red Bloom
 *  13: Red taillight lenses -> Translucent ruby lens
 *  17: Dashboard, door trim, center console (Leather_all) -> Charcoal Leather (#0D0E12)
 *  19: Cabin windows & windshield -> Window Tint Black Pearl
 *  20: Gloss piano black interior inlay
 */
const BODY_CARBON_INDICES = new Set([6, 18, 21]);
const BODY_RED_LIVERY_INDICES = new Set([9, 11, 15, 24]);
const BODY_LEATHER_INDICES = new Set([17]);
const BODY_ALCANTARA_INDICES = new Set([10, 16, 23]);
const BODY_PIANO_BLACK_INDICES = new Set([20]);
const BODY_WINDOW_TINT_INDICES = new Set([19]);
const BODY_CLEAR_LENS_INDICES = new Set([1]);
const BODY_RED_LENS_INDICES = new Set([13]);
const BODY_EMISSIVE_INDICES = new Set([4, 12]);
const BODY_CHROME_INDICES = new Set([8, 14]);

if (USE_REAL_MODEL) {
  useGLTF.preload(GTR_MODEL_CONFIG.path, DRACO_DECODER_PATH);
}

export interface CarModelProps {
  /** Lowers Black Pearl window tint opacity to 0.22 when inspecting inside cabin */
  isInteriorView?: boolean;
  /** Transitions carbon hood into Carbon Ghost X-Ray (opacity 0.14) revealing the VR38DETT engine bay */
  isHoodOpen?: boolean;
  /** Smart visibility culling for EngineBay (only rendered when hood open, Powertrain, Free Orbit, or warmup) */
  isEngineBayVisible?: boolean;
  /** Powers CockpitInterior point lights only during Cockpit POV or Free Orbit */
  isCabinLightActive?: boolean;
  /** Delays showing floor glow & tire AO until ContactShadows finishes its 1-frame bake */
  showFloorOverlays?: boolean;
  /** Mobile LOW tier uses 1 shared center Xenon SpotLight for high FPS */
  isLowTier?: boolean;
  /** Adaptive max spark particles for ExhaustFlames (60 HIGH / 35 MEDIUM / 20 LOW) */
  flameSparkCount?: number;
  /** Adaptive FBM noise octave quality for ExhaustFlames (1.0 HIGH/MED / 0.0 LOW) */
  flameQuality?: number;
  /** Emits auto-detected driver eye position & gaze target once GLB finishes normalizing */
  onDriverEyeDetected?: (pose: DriverCockpitPose) => void;
  /** Fires once when normalized GLB model has mounted so ContactShadows can bake once */
  onCarReady?: () => void;
}

/**
 * Splits a multi-part carbon mesh (`Prim 18` / `Prim 6`) into 2 draw groups on the exact same geometry:
 *  - Group 0: Opaque non-hood parts (roof, rear wing, front splitter, diffuser)
 *  - Group 1: Hood surface triangles only (world Z: 0.80..2.09, Y > 0.62, |X| < 0.77) -> Carbon Ghost X-Ray
 */
function partitionHoodGhostGeometry(
  mesh: THREE.Mesh,
  opaqueMat: THREE.Material,
  ghostMat: THREE.Material
): THREE.BufferGeometry | null {
  const srcGeo = mesh.geometry;
  const posAttr = srcGeo.getAttribute("position");
  if (!posAttr) return null;

  mesh.updateMatrixWorld(true);
  const worldMat = mesh.matrixWorld;

  const indexAttr = srcGeo.getIndex();
  const triCount = indexAttr
    ? Math.floor(indexAttr.count / 3)
    : Math.floor(posAttr.count / 3);

  const solidIndices: number[] = [];
  const hoodIndices: number[] = [];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    a.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
    b.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
    c.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);

    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);

    const isHoodTri =
      centroid.z > 0.8 &&
      centroid.z < 2.09 &&
      centroid.y > 0.62 &&
      Math.abs(centroid.x) < 0.77;

    if (isHoodTri) {
      hoodIndices.push(i0, i1, i2);
    } else {
      solidIndices.push(i0, i1, i2);
    }
  }

  if (hoodIndices.length === 0) return null;

  const nextGeo = srcGeo.clone();
  const combined = new Uint32Array(solidIndices.length + hoodIndices.length);
  combined.set(solidIndices, 0);
  combined.set(hoodIndices, solidIndices.length);

  nextGeo.setIndex(new THREE.BufferAttribute(combined, 1));
  nextGeo.clearGroups();
  if (solidIndices.length > 0) {
    nextGeo.addGroup(0, solidIndices.length, 0);
  }
  nextGeo.addGroup(solidIndices.length, hoodIndices.length, 1);

  mesh.geometry = nextGeo;
  mesh.material = [opaqueMat, ghostMat];
  return nextGeo;
}

/**
 * Partitions Prim 14 (`chrome_b`) so the rear backglass window triangles use Black Pearl Window Tint
 * while preserving exterior chrome emblems/trim elsewhere on the body.
 */
function partitionRearWindowGlass(
  mesh: THREE.Mesh,
  chromeMat: THREE.Material,
  windowMat: THREE.Material
): THREE.BufferGeometry | null {
  const srcGeo = mesh.geometry;
  const posAttr = srcGeo.getAttribute("position");
  if (!posAttr) return null;

  mesh.updateMatrixWorld(true);
  const worldMat = mesh.matrixWorld;

  const indexAttr = srcGeo.getIndex();
  const triCount = indexAttr
    ? Math.floor(indexAttr.count / 3)
    : Math.floor(posAttr.count / 3);

  const chromeIndices: number[] = [];
  const rearGlassIndices: number[] = [];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    a.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
    b.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
    c.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);

    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);

    const isRearWindowTri =
      centroid.z > -1.77 &&
      centroid.z < -0.93 &&
      centroid.y > 0.93 &&
      Math.abs(centroid.x) < 0.63;

    if (isRearWindowTri) {
      rearGlassIndices.push(i0, i1, i2);
    } else {
      chromeIndices.push(i0, i1, i2);
    }
  }

  if (rearGlassIndices.length === 0) return null;

  const partitionedMeshGeo = srcGeo.clone();
  const combined = new Uint32Array(chromeIndices.length + rearGlassIndices.length);
  combined.set(chromeIndices, 0);
  combined.set(rearGlassIndices, chromeIndices.length);

  partitionedMeshGeo.setIndex(new THREE.BufferAttribute(combined, 1));
  partitionedMeshGeo.clearGroups();
  if (chromeIndices.length > 0) {
    partitionedMeshGeo.addGroup(0, chromeIndices.length, 0);
  }
  partitionedMeshGeo.addGroup(chromeIndices.length, rearGlassIndices.length, 1);

  mesh.geometry = partitionedMeshGeo;
  mesh.material = [chromeMat, windowMat];
  return partitionedMeshGeo;
}

const UNDERGLOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const UNDERGLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec4 uTire0;
  uniform vec4 uTire1;
  uniform vec4 uTire2;
  uniform vec4 uTire3;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  // Rounded capsule / elliptical signed distance field in world-space meters
  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Elliptical occlusion cutout beneath each tire contact patch (drops glow to ~0.0 under rubber)
  float tireOcclusionMask(vec2 xz, vec4 tire) {
    vec2 delta = (xz - tire.xy) / max(tire.zw, vec2(0.06));
    float d = length(delta);
    return smoothstep(0.68, 1.42, d);
  }

  void main() {
    // True world-space XZ coordinates (exact match to 4 wheel footprints)
    vec2 worldP = vWorldPos.xz;

    // Organic rounded-capsule footprint well inside 1.9m x 4.7m chassis with large corner radius
    vec2 halfSize = vec2(0.76, 1.96);
    float cornerRadius = 0.68;
    float sdf = sdRoundedBox(worldP, halfSize, cornerRadius);
    float d = max(sdf, 0.0);

    // Multi-layer exponential Gaussian falloff:
    //  - core: dense crimson spill right beneath bumpers, side skirts & diffuser
    //  - halo: wide atmospheric bleed reaching true alpha 0.0 well before plane edges
    float core = exp(-d * 3.8);
    float halo = exp(-d * 1.4);
    float radialGlow = core * 0.68 + halo * 0.42;

    // Under-chassis central floorpan occlusion mask (strongest emission spills out around perimeter)
    float normRadius = length(worldP / vec2(0.78, 1.92));
    float underbodyOcclusion = mix(0.42, 1.0, smoothstep(0.12, 0.95, normRadius));

    // 4-wheel elliptical occlusion cutouts so red neon NEVER lights up tire contact patches
    float wheelCutout =
      tireOcclusionMask(worldP, uTire0) *
      tireOcclusionMask(worldP, uTire1) *
      tireOcclusionMask(worldP, uTire2) *
      tireOcclusionMask(worldP, uTire3);

    // Guarantee true 0.0 alpha smoothly well inside plane bounds (zero visible quad edges)
    vec2 edgeCoord = abs(vUv - 0.5) * 2.0;
    float edgeFade = smoothstep(1.0, 0.66, max(edgeCoord.x, edgeCoord.y));

    // Smooth organic heartbeat pulse via uTime
    float primaryWave = 0.5 + 0.5 * sin(uTime * 2.1);
    float harmonic = 0.5 + 0.5 * sin(uTime * 4.2 - 0.6);
    float pulse = 0.72 + 0.36 * (primaryWave * 0.78 + harmonic * 0.22);

    float intensity = radialGlow * underbodyOcclusion * wheelCutout * edgeFade * pulse;
    if (intensity < 0.002) discard;

    // Saturated crimson core (#FF0022) blending into deeper red outer wash
    vec3 coreColor = vec3(1.0, 0.0, 0.133);
    vec3 haloColor = vec3(0.86, 0.0, 0.08);
    vec3 color = mix(haloColor, coreColor, clamp(core, 0.0, 1.0));

    gl_FragColor = vec4(color * intensity * 1.15, clamp(intensity, 0.0, 1.0));
  }
`;

/**
 * Generates a crisp pitch-black (#000000) procedural radial AO texture for tire contact patches:
 * 100% solid opaque core across tire tread footprint with tight falloff to transparent edges.
 */
function createTireContactAoTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, half * 0.12, half, half, half);
    grad.addColorStop(0.0, "rgba(0, 0, 0, 1.0)");
    grad.addColorStop(0.44, "rgba(0, 0, 0, 0.98)");
    grad.addColorStop(0.72, "rgba(0, 0, 0, 0.62)");
    grad.addColorStop(0.9, "rgba(0, 0, 0, 0.16)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Layer B — Crisp Tire Contact Patch AO:
 * 4 pitch-black NormalBlending contact patches at exact wheel XZ coordinates,
 * positioned at y = 0.009 (strictly above underglow at y = 0.005) with renderOrder = 10
 * so tire-to-floor contact stays pitch black and is never washed out by red neon glow.
 */
function TireContactShadows({
  tires,
  visible = true,
}: {
  tires: TireFootprint[];
  visible?: boolean;
}) {
  const { aoMat, cleanup } = useMemo(() => {
    const tex = createTireContactAoTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: "#000000",
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    return {
      aoMat: mat,
      cleanup: () => {
        tex.dispose();
        mat.dispose();
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return (
    <group name="tire-contact-patch-ao" visible={visible}>
      {tires.map((tire) => (
        <mesh
          key={`ao-${tire.id}`}
          position={[tire.x, 0.009, tire.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={10}
          castShadow={false}
          receiveShadow={false}
          material={aoMat}
        >
          <planeGeometry args={[tire.width * 1.38, tire.length * 0.82]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Smooth Organic Red Neon Pulse Underglow (y = 0.005, renderOrder = 5):
 * - Oversized 5.2 x 8.2 plane with custom GLSL Rounded Capsule SDF + 4 elliptical tire occlusion cutouts
 * - Strictly below TireContactShadows (y = 0.009, renderOrder = 10) & excluded from ContactShadows bake
 * - 2 hidden short-range left/right PointLights (distance = 2.8, decay = 2) illuminating tires & lower body lip
 */
function RedNeonUnderglow({
  tires,
  visible = true,
}: {
  tires: TireFootprint[];
  visible?: boolean;
}) {
  const leftLightRef = useRef<THREE.PointLight>(null);
  const rightLightRef = useRef<THREE.PointLight>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(() => {
    const toVec4 = (t: TireFootprint | undefined) => {
      const f = t ?? FALLBACK_TIRE_FOOTPRINTS[0];
      return new THREE.Vector4(
        f.x,
        f.z,
        Math.max(0.18, f.width * 0.72),
        Math.max(0.28, f.length * 0.56)
      );
    };
    return {
      uTime: { value: 0 },
      uTire0: { value: toVec4(tires[0]) },
      uTire1: { value: toVec4(tires[1]) },
      uTire2: { value: toVec4(tires[2]) },
      uTire3: { value: toVec4(tires[3]) },
    };
  }, [tires]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (shaderMatRef.current) {
      shaderMatRef.current.uniforms.uTime.value = t;
    }

    const primaryWave = 0.5 + 0.5 * Math.sin(t * 2.1);
    const harmonic = 0.5 + 0.5 * Math.sin(t * 4.2 - 0.6);
    const pulse = primaryWave * 0.78 + harmonic * 0.22;

    const lightPower = 3.2 + pulse * 3.6;
    if (leftLightRef.current) {
      leftLightRef.current.intensity = lightPower;
    }
    if (rightLightRef.current) {
      rightLightRef.current.intensity = lightPower;
    }
  });

  return (
    <group name="red-neon-underglow" visible={visible}>
      {/* 2 hidden short-range left/right under-chassis PointLights (tire walls & lower body spill) */}
      <pointLight
        ref={leftLightRef}
        position={[0.68, 0.14, 0.0]}
        color="#FF0022"
        intensity={4.8}
        distance={2.8}
        decay={2}
      />
      <pointLight
        ref={rightLightRef}
        position={[-0.68, 0.14, 0.0]}
        color="#FF0022"
        intensity={4.8}
        distance={2.8}
        decay={2}
      />

      {/* Oversized 5.2 x 8.2 organic SDF ShaderMaterial glow plane at y = 0.005, renderOrder = 5 */}
      <mesh
        position={[0, 0.005, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={5}
        castShadow={false}
        receiveShadow={false}
      >
        <planeGeometry args={[5.2, 8.2]} />
        <shaderMaterial
          ref={shaderMatRef}
          vertexShader={UNDERGLOW_VERTEX_SHADER}
          fragmentShader={UNDERGLOW_FRAGMENT_SHADER}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

interface WheelProps {
  position: [number, number, number];
  side: "left" | "right";
}

function PlaceholderWheel({ position, side }: WheelProps) {
  const dir = side === "left" ? -1 : 1;
  const camber =
    THREE.MathUtils.degToRad(NEGATIVE_CAMBER_DEG) * (side === "left" ? -1 : 1);

  return (
    <group position={position} rotation={[0, 0, camber]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.28, 36]} />
        <meshStandardMaterial color="#101217" roughness={0.86} metalness={0.08} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.25, 0.25, 0.285, 28]} />
        <meshStandardMaterial color="#070709" roughness={0.15} metalness={0.85} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <mesh
          key={idx}
          position={[dir * 0.136, 0, 0]}
          rotation={[(idx * Math.PI) / 3, 0, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.016, 0.45, 0.032]} />
          <meshPhysicalMaterial
            color="#D4AF37"
            metalness={0.95}
            roughness={0.14}
            clearcoat={0.9}
          />
        </mesh>
      ))}
    </group>
  );
}

function PlaceholderCar({
  isInteriorView = false,
  isHoodOpen = false,
}: CarModelProps) {
  return (
    <group name="gtr-r35-placeholder">
      <group position={[0, -SUSPENSION_DROP, 0]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.86, 0.5, 4.56]} />
          <meshPhysicalMaterial
            color="#050507"
            metalness={0.9}
            roughness={0.1}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            envMapIntensity={1.8}
          />
        </mesh>
        <mesh position={[0, 1.04, -0.18]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.5, 1.56]} />
          <meshPhysicalMaterial
            color="#05070B"
            metalness={0.35}
            roughness={0.05}
            clearcoat={1.0}
            transmission={0}
            transparent
            opacity={isInteriorView ? 0.22 : 0.88}
            envMapIntensity={2.2}
          />
        </mesh>
      </group>
      <PlaceholderWheel position={[-0.81, 0.34, 1.39]} side="left" />
      <PlaceholderWheel position={[0.81, 0.34, 1.39]} side="right" />
      <PlaceholderWheel position={[-0.81, 0.34, -1.39]} side="left" />
      <PlaceholderWheel position={[0.81, 0.34, -1.39]} side="right" />
      <CockpitInterior />
      <EngineBay isHoodOpen={isHoodOpen} />
      <RedNeonUnderglow tires={FALLBACK_TIRE_FOOTPRINTS} />
      <TireContactShadows tires={FALLBACK_TIRE_FOOTPRINTS} />
    </group>
  );
}

/**
 * Real GLB R35 NISMO loader with:
 * - Audited exterior & interior PBR material overrides (Jet Black body, Nismo Red livery,
 *   2x2 Twill Carbon Fiber, Black Pearl window tint, Charcoal Leather dashboard/door trims,
 *   Matte Alcantara bucket seats & steering wheel, 2-zone Glossy Black / Glossy Gold rims)
 * - Lowered suspension (-0.075u body drop) & re-centered Box3 pivot 4.5° negative camber
 * - Normalized 4.70u length with bottom of tires flush at y = 0 on [0, 0, 0]
 * - Full shadow casting & receiving across body, wheels, and aero wing
 * - Cockpit glowing gauges/MFD + red accent strips + warm-red cabin PointLight + Red Neon Pulse Underglow
 */
function RealCarModel({
  isInteriorView = false,
  isHoodOpen = false,
  isEngineBayVisible = true,
  isCabinLightActive = true,
  showFloorOverlays = true,
  isLowTier = false,
  flameSparkCount = 60,
  flameQuality = 1.0,
  onDriverEyeDetected,
  onCarReady,
}: CarModelProps) {
  const { scene } = useGLTF(GTR_MODEL_CONFIG.path, DRACO_DECODER_PATH);
  const { engineState, telemetryRef } = useEngineAudio();

  const assemblyRef = useRef<THREE.Group>(null);
  const chassisVibRef = useRef<THREE.Group>(null);
  const hoodOpacityRef = useRef(1.0);
  const engineStateRef = useRef(engineState);
  const lightOnElapsedRef = useRef(0);
  const xenonEmitterLevelRef = useRef(0);
  const tailEmitterLevelRef = useRef(0);

  useEffect(() => {
    engineStateRef.current = engineState;
  }, [engineState]);

  const { carRoot, driverPose, tireFootprints, cleanup } = useMemo(() => {
    const cloned = scene.clone(true);
    const disposables: THREE.Material[] = [];
    const disposableGeos: THREE.BufferGeometry[] = [];
    const hoodCandidateMeshes: THREE.Mesh[] = [];
    let rearChromeCandidateMesh: THREE.Mesh | null = null;

    const carbonTex = createCarbonFiberTextures(22, 22);
    const alcantaraTex = createLeatherAlcantaraTextures("alcantara", 18, 18);

    // 1. Glossy Jet Black Main Body (DoubleSide prevents backface see-through from inside cabin)
    const jetBlackBodyMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_jet_black_body",
      color: "#050507",
      metalness: 0.9,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
      side: THREE.DoubleSide,
    });

    // 2. Glossy Nismo Red Livery Accent
    const redLiveryMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_red_livery",
      color: "#D90429",
      metalness: 0.25,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
    });

    // 3. Carbon Fiber 2x2 Twill Weave (Hood, Front Lip, Roof, Rear Diffuser, Rear Wing — DoubleSide anti-see-through)
    const carbonFiberMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_carbon_2x2_twill",
      color: "#ffffff",
      map: carbonTex.map,
      bumpMap: carbonTex.bumpMap,
      bumpScale: 0.015,
      normalMap: carbonTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: carbonTex.roughnessMap,
      roughness: 0.42,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.75,
      side: THREE.DoubleSide,
    });

    // 3b. Dedicated Carbon Ghost X-Ray Hood Material (smoothly transitions opacity 1.0 -> 0.14)
    const hoodGhostMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_hood_ghost",
      color: "#ffffff",
      map: carbonTex.map,
      bumpMap: carbonTex.bumpMap,
      bumpScale: 0.015,
      normalMap: carbonTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: carbonTex.roughnessMap,
      roughness: 0.42,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.85,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
    });

    // 4. Window Tint Black Pearl (opacity toggles 0.88 -> 0.22 in Interior View)
    const blackPearlWindowMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_window_black_pearl",
      color: "#05070B",
      metalness: 0.35,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transmission: 0,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 2.2,
    });

    const clearLensMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_clear_lens",
      color: "#dce8ff",
      metalness: 0.1,
      roughness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 2.0,
    });

    const redLensMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_ruby_lens",
      color: "#b8001f",
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.52,
      envMapIntensity: 1.8,
    });

    // 5. Matte Suede / Alcantara Exterior-Adjacent Trim (#0A0B0E, roughness: 0.85)
    const seatAlcantaraMat = new THREE.MeshStandardMaterial({
      name: "nismo_seat_alcantara",
      color: "#0A0B0E",
      bumpMap: alcantaraTex.bumpMap,
      bumpScale: 0.01,
      normalMap: alcantaraTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: alcantaraTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    const pianoBlackMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_piano_black",
      color: "#07080c",
      metalness: 0.25,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    });

    const smokedChromeMat = new THREE.MeshStandardMaterial({
      name: "nismo_smoked_chrome",
      color: "#9aa6b8",
      metalness: 0.96,
      roughness: 0.16,
      envMapIntensity: 1.6,
    });

    // 7. Two-Zone Wheel Rim Materials: Glossy Black Outer Lip/Barrel + Glossy Gold Spokes
    const rimOuterBlackMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_rim_outer_black",
      color: "#070709",
      metalness: 0.85,
      roughness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.7,
    });

    const rimSpokesGoldMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_rim_spokes_gold",
      color: "#D4AF37",
      metalness: 0.95,
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.9,
    });

    const caliperMat = new THREE.MeshPhysicalMaterial({
      name: "nismo_brembo_caliper",
      color: "#D90429",
      metalness: 0.5,
      roughness: 0.22,
      clearcoat: 0.9,
      envMapIntensity: 1.4,
    });

    disposables.push(
      jetBlackBodyMat,
      redLiveryMat,
      carbonFiberMat,
      hoodGhostMat,
      blackPearlWindowMat,
      clearLensMat,
      redLensMat,
      seatAlcantaraMat,
      pianoBlackMat,
      smokedChromeMat,
      rimOuterBlackMat,
      rimSpokesGoldMat,
      caliperMat
    );

    // --- Step A: Normalize raw scene length to exact 4.70 world units ---
    const root = new THREE.Group();
    root.name = "gtr-r35-normalized-root";

    cloned.position.set(0, 0, 0);
    cloned.rotation.set(0, 0, 0);
    cloned.scale.set(1, 1, 1);
    cloned.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const rawLength = Math.max(rawSize.z, rawSize.x);
    const uniformScale = rawLength > 0 ? TARGET_CAR_LENGTH / rawLength : 1;
    cloned.scale.setScalar(uniformScale);
    cloned.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(cloned);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    cloned.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
    root.add(cloned);
    root.updateMatrixWorld(true);

    // --- Step B: Apply Audited Material Overrides & Enable Shadows on Every Mesh ---
    const bodyNode = cloned.getObjectByName("Body");
    if (bodyNode) {
      let primIdx = 0;
      bodyNode.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;

        const currentIdx = primIdx++;
        const origMat = Array.isArray(child.material)
          ? child.material[0]
          : child.material;
        const matName = origMat?.name || "";

        if (matName === "plate") {
          return;
        }

        if (BODY_EMISSIVE_INDICES.has(currentIdx) || /headlight|taillight/i.test(matName)) {
          if (origMat) {
            const emissiveClone = origMat.clone() as THREE.MeshStandardMaterial;
            emissiveClone.toneMapped = false;
            if (currentIdx === 12 || /taillight/i.test(matName)) {
              emissiveClone.name = "nismo_taillight_emitter";
              emissiveClone.emissive = new THREE.Color("#FF0018");
              emissiveClone.emissiveIntensity = 0;
            } else {
              emissiveClone.name = "nismo_headlight_emitter";
              emissiveClone.emissive = new THREE.Color("#EBF6FF");
              emissiveClone.emissiveIntensity = 0;
            }
            disposables.push(emissiveClone);
            child.material = emissiveClone;
          }
          return;
        }

        if (BODY_WINDOW_TINT_INDICES.has(currentIdx)) {
          child.material = blackPearlWindowMat;
          return;
        }

        if (BODY_CLEAR_LENS_INDICES.has(currentIdx)) {
          child.material = clearLensMat;
          return;
        }

        if (BODY_RED_LENS_INDICES.has(currentIdx)) {
          child.material = redLensMat;
          return;
        }

        if (BODY_CARBON_INDICES.has(currentIdx)) {
          child.material = carbonFiberMat;
          if (currentIdx === 6 || currentIdx === 18) {
            hoodCandidateMeshes.push(child);
          }
          return;
        }

        if (BODY_RED_LIVERY_INDICES.has(currentIdx) || /redg|redlogo|goldstripe/i.test(matName)) {
          child.material = redLiveryMat;
          return;
        }

        if (BODY_LEATHER_INDICES.has(currentIdx)) {
          // Cull the low-poly GLB interior mesh (Prim 17 Leather_all) so bespoke CockpitInterior never clips
          child.visible = false;
          child.castShadow = false;
          child.receiveShadow = false;
          return;
        }

        if (BODY_ALCANTARA_INDICES.has(currentIdx)) {
          child.material = seatAlcantaraMat;
          return;
        }

        if (BODY_PIANO_BLACK_INDICES.has(currentIdx)) {
          child.material = pianoBlackMat;
          return;
        }

        if (BODY_CHROME_INDICES.has(currentIdx)) {
          child.material = smokedChromeMat;
          if (currentIdx === 14) {
            rearChromeCandidateMesh = child;
          }
          return;
        }

        child.material = jetBlackBodyMat;
      });
    }

    // Apply Two-Zone Wheel Rim materials & Brake Caliper finishes + shadows
    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      let ancestor: THREE.Object3D | null = obj;
      let isWheelMesh = false;
      let isCaliperMesh = false;
      while (ancestor) {
        if (WHEEL_NODE_NAMES.has(ancestor.name)) {
          isWheelMesh = true;
          break;
        }
        if (ancestor.name.startsWith("WheelBrake")) {
          isCaliperMesh = true;
          break;
        }
        ancestor = ancestor.parent;
      }

      if (isCaliperMesh) {
        obj.material = caliperMat;
        return;
      }

      if (!isWheelMesh) return;

      const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const matName = origMat?.name || "";

      if (matName === "tirerubber") {
        const tireClone = origMat.clone() as THREE.MeshStandardMaterial;
        tireClone.color = new THREE.Color("#14161b");
        tireClone.roughness = 0.84;
        tireClone.metalness = 0.08;
        disposables.push(tireClone);
        obj.material = tireClone;
      } else if (matName === "disc") {
        const discClone = origMat.clone() as THREE.MeshStandardMaterial;
        discClone.metalness = 0.85;
        discClone.roughness = 0.28;
        disposables.push(discClone);
        obj.material = discClone;
      } else if (
        matName === "CarpaintMetallicBlack" ||
        matName === "CarpaintMetallicGoldenYellow"
      ) {
        obj.material = rimSpokesGoldMat;
      } else if (matName === "chrome_a" || matName === "blackglossmat") {
        obj.material = rimOuterBlackMat;
      }
    });

    // --- Step C: Lower Suspension (Body Sprung Mass Drop) ---
    if (bodyNode) {
      root.attach(bodyNode);
      bodyNode.position.y -= SUSPENSION_DROP;
      root.updateMatrixWorld(true);
    }

    // --- Step D: Re-center Each Wheel's Box3 Pivot & Apply 4.5° Negative Camber ---
    const camberRadMag = THREE.MathUtils.degToRad(NEGATIVE_CAMBER_DEG);
    const wheelPivots: Array<{ id: string; pivot: THREE.Group }> = [];

    WHEEL_NODE_NAMES.forEach((wheelName) => {
      const wheelNode = cloned.getObjectByName(wheelName);
      if (!wheelNode) return;

      root.updateMatrixWorld(true);
      const wheelBox = new THREE.Box3().setFromObject(wheelNode);
      const wheelCenter = new THREE.Vector3();
      wheelBox.getCenter(wheelCenter);

      const wheelPivot = new THREE.Group();
      wheelPivot.name = `${wheelName}_camber_pivot`;
      wheelPivot.position.copy(wheelCenter);
      root.add(wheelPivot);
      wheelPivot.attach(wheelNode);

      const isLeftSide = wheelCenter.x >= 0;
      wheelPivot.rotation.z = isLeftSide ? camberRadMag : -camberRadMag;
      wheelPivots.push({ id: wheelName, pivot: wheelPivot });
    });

    // --- Step E: Post-Camber Tire Grounding Snap (Measure ONLY 4 Wheels + 5mm Tire Squash) ---
    root.updateMatrixWorld(true);
    const overallBox = new THREE.Box3().setFromObject(root);
    const overallCenter = new THREE.Vector3();
    overallBox.getCenter(overallCenter);

    // Center car horizontally on [0, _, 0] first
    root.position.x -= overallCenter.x;
    root.position.z -= overallCenter.z;
    root.updateMatrixWorld(true);

    // Measure minY EXCLUSIVELY from the 4 cambered wheel meshes (never body, underglow, or flames)
    let tireMinY = Infinity;
    for (const { pivot } of wheelPivots) {
      const wb = new THREE.Box3().setFromObject(pivot);
      if (wb.min.y < tireMinY) {
        tireMinY = wb.min.y;
      }
    }

    if (Number.isFinite(tireMinY)) {
      // Shift entire car group by (-tireMinY - 0.005m) to sink tires 5mm into floor for natural load squash
      root.position.y += -tireMinY - TIRE_SQUASH_SINK;
    } else {
      root.position.y -= overallBox.min.y + TIRE_SQUASH_SINK;
    }
    root.updateMatrixWorld(true);

    // Capture final post-snap world XZ contact patch footprints for all 4 wheels
    const measuredTires: TireFootprint[] = wheelPivots.map(({ id, pivot }) => {
      const wb = new THREE.Box3().setFromObject(pivot);
      const wc = new THREE.Vector3();
      const ws = new THREE.Vector3();
      wb.getCenter(wc);
      wb.getSize(ws);
      return {
        id,
        x: wc.x,
        z: wc.z,
        width: ws.x,
        length: ws.z,
      };
    });

    // --- Step F: Partition Hood Triangles into Carbon Ghost X-Ray Group (keeps roof/wing/splitter solid) ---
    for (const hoodMesh of hoodCandidateMeshes) {
      const splitGeo = partitionHoodGhostGeometry(
        hoodMesh,
        carbonFiberMat,
        hoodGhostMat
      );
      if (splitGeo) {
        disposableGeos.push(splitGeo);
      }
    }

    // --- Step G: Partition Rear Backglass Window to Black Pearl Window Tint ---
    if (rearChromeCandidateMesh) {
      const partitionedMeshGeo = partitionRearWindowGlass(
        rearChromeCandidateMesh,
        smokedChromeMat,
        blackPearlWindowMat
      );
      if (partitionedMeshGeo) {
        disposableGeos.push(partitionedMeshGeo);
      }
    }

    const detectedPose = detectDriverCockpitPose();

    return {
      carRoot: root,
      driverPose: detectedPose,
      tireFootprints:
        measuredTires.length === 4 ? measuredTires : FALLBACK_TIRE_FOOTPRINTS,
      cleanup: () => {
        disposables.forEach((mat) => mat.dispose());
        disposableGeos.forEach((geo) => geo.dispose());
        carbonTex.dispose();
        alcantaraTex.dispose();
      },
    };
  }, [scene]);

  // Smoothly animate hood Carbon Ghost X-Ray opacity & VR38DETT Chassis Micro-Vibration
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const state = engineStateRef.current;
    const { audioEnergy, isRevHolding } = telemetryRef.current;

    // 1. Chassis Micro-Vibration (Y heave + Z torque roll synced to engine state, hold-to-rev & audioEnergy)
    if (chassisVibRef.current) {
      if (state === "OFF") {
        const settle = 1 - Math.exp(-8 * dt);
        chassisVibRef.current.position.y = THREE.MathUtils.lerp(
          chassisVibRef.current.position.y,
          0,
          settle
        );
        chassisVibRef.current.rotation.z = THREE.MathUtils.lerp(
          chassisVibRef.current.rotation.z,
          0,
          settle
        );
      } else {
        const isHardRev = isRevHolding || state === "REVVING";
        const isStart = state === "STARTING";
        const ampY = isHardRev
          ? 0.0022 + audioEnergy * 0.0042
          : isStart
            ? 0.0016 + audioEnergy * 0.0028
            : 0.0012;
        const ampRoll = isHardRev
          ? 0.0018 + audioEnergy * 0.0044
          : isStart
            ? 0.0012 + audioEnergy * 0.0026
            : 0.00075;
        const freq = isHardRev ? 58 + audioEnergy * 34 : isStart ? 44 : 32;

        const vibY =
          (Math.sin(t * freq) * 0.65 + Math.sin(t * freq * 1.73 + 1.1) * 0.35) *
          ampY;
        const vibRoll =
          (Math.sin(t * freq * 0.85 + 0.5) * 0.7 +
            Math.cos(t * freq * 1.4) * 0.3) *
          ampRoll;

        chassisVibRef.current.position.y = vibY;
        chassisVibRef.current.rotation.z = vibRoll;
      }
    }

    // 2. Engine-Synced White Xenon Headlight & Quad Red Taillight GLB Emitter Updates
    const engineOn = state !== "OFF";
    let xenonTarget = 0;
    if (engineOn) {
      lightOnElapsedRef.current += dt;
      xenonTarget = evaluateXenonHidRamp(lightOnElapsedRef.current).intensity;
      tailEmitterLevelRef.current = Math.min(
        1,
        tailEmitterLevelRef.current + dt / 0.25
      );
    } else {
      lightOnElapsedRef.current = 0;
      xenonTarget = 0;
      tailEmitterLevelRef.current = Math.max(
        0,
        tailEmitterLevelRef.current - dt / 0.22
      );
    }

    const prevXenon = xenonEmitterLevelRef.current;
    xenonEmitterLevelRef.current = THREE.MathUtils.lerp(
      xenonEmitterLevelRef.current,
      xenonTarget,
      1 - Math.exp(-(engineOn ? 24 : 12) * dt)
    );
    if (!engineOn && xenonEmitterLevelRef.current < 0.005) {
      xenonEmitterLevelRef.current = 0;
    }

    // 3. Hood Carbon Ghost X-Ray opacity transition (1.0 closed <-> 0.14 open)
    const group = assemblyRef.current;
    if (!group) return;

    const targetOpacity = isHoodOpen ? 0.14 : 1.0;
    const nextOpacity = THREE.MathUtils.lerp(
      hoodOpacityRef.current,
      targetOpacity,
      1 - Math.exp(-6.5 * dt)
    );

    const hoodChanged = Math.abs(nextOpacity - hoodOpacityRef.current) >= 0.0005;
    const lightsChanged =
      Math.abs(xenonEmitterLevelRef.current - prevXenon) >= 0.001 ||
      (engineOn && tailEmitterLevelRef.current <= 1.0) ||
      (!engineOn && tailEmitterLevelRef.current > 0);

    if (!hoodChanged && !lightsChanged) return;
    if (hoodChanged) {
      hoodOpacityRef.current = nextOpacity;
    }

    const isGhost = hoodOpacityRef.current < 0.985;

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (hoodChanged && mat.name === "nismo_hood_ghost") {
          mat.opacity = hoodOpacityRef.current;
          if (mat.transparent !== isGhost) {
            mat.transparent = isGhost;
            mat.depthWrite = !isGhost;
            mat.needsUpdate = true;
          }
        } else if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name === "nismo_headlight_emitter"
        ) {
          mat.emissiveIntensity = xenonEmitterLevelRef.current * 4.0;
        } else if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name === "nismo_taillight_emitter"
        ) {
          mat.emissiveIntensity = tailEmitterLevelRef.current * 3.8;
        }
      }
    });
  });

  // Publish auto-detected driver eye position to CameraRig & notify scene that GLB is ready for shadow bake
  useEffect(() => {
    onDriverEyeDetected?.(driverPose);
    onCarReady?.();
  }, [driverPose, onDriverEyeDetected, onCarReady]);

  // Dynamically toggle Black Pearl window tint opacity (0.88 exterior <-> 0.22 interior)
  useEffect(() => {
    const group = assemblyRef.current;
    if (!group) return;

    const targetOpacity = isInteriorView ? 0.22 : 0.88;
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && mat.name === "nismo_window_black_pearl") {
          mat.opacity = targetOpacity;
          mat.needsUpdate = true;
        }
      }
    });
  }, [isInteriorView]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return (
    <group ref={assemblyRef} name="gtr-r35-nismo-assembly">
      {/* Sprung Car Assembly with VR38DETT Chassis Micro-Vibration */}
      <group ref={chassisVibRef} name="gtr-chassis-vibration-group">
        <primitive object={carRoot} />

        {/* Bespoke High-Detail GT-R NISMO Racing Cockpit Interior */}
        <CockpitInterior isCabinLightActive={isCabinLightActive} />

        {/* Ultra-Detailed VR38DETT 3.8L Twin-Turbo V6 Racing Engine Bay (Smart Culling) */}
        <EngineBay isHoodOpen={isHoodOpen} visible={isEngineBayVisible} />

        {/* Volumetric 360° Quad Titanium Exhaust Flame-Throwing, Adaptive Sparks & Bounce Lights */}
        <ExhaustFlames maxSparks={flameSparkCount} quality={flameQuality} />

        {/* Engine-Synced 10000K White Xenon Headlights, Volumetric Cones & Quad-Ring Afterburner Taillights */}
        <VehicleLights isLowTier={isLowTier} />
      </group>

      {/* Layer 1 (y = 0.005, renderOrder = 5): Organic GLSL SDF Red Neon Underglow with 4-wheel occlusion cutouts */}
      <RedNeonUnderglow tires={tireFootprints} visible={showFloorOverlays} />

      {/* Layer 2 (y = 0.009, renderOrder = 10): Pitch-Black Tire Contact Patch AO strictly above underglow */}
      <TireContactShadows tires={tireFootprints} visible={showFloorOverlays} />
    </group>
  );
}

export default function CarModel({
  isInteriorView = false,
  isHoodOpen = false,
  isEngineBayVisible = true,
  isCabinLightActive = true,
  showFloorOverlays = true,
  isLowTier = false,
  flameSparkCount = 60,
  flameQuality = 1.0,
  onDriverEyeDetected,
  onCarReady,
}: CarModelProps) {
  return USE_REAL_MODEL ? (
    <RealCarModel
      isInteriorView={isInteriorView}
      isHoodOpen={isHoodOpen}
      isEngineBayVisible={isEngineBayVisible}
      isCabinLightActive={isCabinLightActive}
      showFloorOverlays={showFloorOverlays}
      isLowTier={isLowTier}
      flameSparkCount={flameSparkCount}
      flameQuality={flameQuality}
      onDriverEyeDetected={onDriverEyeDetected}
      onCarReady={onCarReady}
    />
  ) : (
    <PlaceholderCar
      isInteriorView={isInteriorView}
      isHoodOpen={isHoodOpen}
    />
  );
}
