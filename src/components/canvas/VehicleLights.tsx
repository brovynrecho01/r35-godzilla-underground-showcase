"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useEngineAudio } from "@/context/EngineAudioContext";

export interface VehicleLightsProps {
  /** Mobile LOW performance tier uses 1 shared center headlight SpotLight while keeping emissives & volumetric cones */
  isLowTier?: boolean;
}

/**
 * Calibrated Headlight & Quad-Ring Taillight Coordinates (measured directly from `gtr-web.glb` Prim 4 & Prim 12).
 */
const HEADLIGHT_SOCKETS = [
  { id: "left", pos: [0.686, 0.655, 1.84] as [number, number, number] },
  { id: "right", pos: [-0.698, 0.655, 1.84] as [number, number, number] },
] as const;

const QUAD_TAILLIGHT_RINGS = [
  // 2 Larger Outer Rings
  {
    id: "left-outer",
    pos: [0.668, 0.795, -2.027] as [number, number, number],
    radius: 0.044,
    tube: 0.0058,
    rotY: 0.14,
  },
  {
    id: "right-outer",
    pos: [-0.674, 0.795, -2.027] as [number, number, number],
    radius: 0.044,
    tube: 0.0058,
    rotY: -0.14,
  },
  // 2 Slightly Smaller Inner Rings
  {
    id: "left-inner",
    pos: [0.467, 0.774, -2.125] as [number, number, number],
    radius: 0.034,
    tube: 0.0052,
    rotY: 0.06,
  },
  {
    id: "right-inner",
    pos: [-0.474, 0.774, -2.125] as [number, number, number],
    radius: 0.034,
    tube: 0.0052,
    rotY: -0.06,
  },
] as const;

const XENON_CONE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const XENON_CONE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uIntensity;
  uniform vec3 uColor;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDir;

  void main() {
    if (uIntensity < 0.01) discard;

    // vUv.y = 0.0 at headlight lens mouth, 1.0 at far end of beam
    float dist = clamp(vUv.y, 0.0, 1.0);

    // Smooth Fresnel edge-fade: 0.0 at grazing silhouette edges so cone NEVER looks like rigid plastic
    float ndotv = abs(dot(normalize(vViewDir), normalize(vWorldNormal)));
    float fresnelSoft = pow(clamp(ndotv, 0.0, 1.0), 1.85);

    // Longitudinal attenuation: smooth fade-in from 0 inside housing so no bright dot forms at cone base
    float mouthFade = smoothstep(0.0, 0.16, dist);
    float lengthFade = pow(1.0 - dist, 2.35);

    // Subtle atmospheric opacity (~0.13 peak) in cool 10000K Xenon blue-white
    float alpha = fresnelSoft * mouthFade * lengthFade * 0.13 * uIntensity;
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(uColor * (1.2 * alpha), alpha);
  }
`;

/**
 * Computes realistic Xenon HID 10000K ignition curve:
 * - 0.00s – 0.12s: crisp electric blue-white arc strike flash
 * - 0.12s – 0.77s (0.65s warmup): smooth exponential rise to full operating brightness
 */
export function evaluateXenonHidRamp(elapsedSec: number): {
  intensity: number;
  strikeTint: number;
} {
  if (elapsedSec <= 0) return { intensity: 0, strikeTint: 0 };
  if (elapsedSec < 0.12) {
    const u = elapsedSec / 0.12;
    const flash = Math.sin(u * Math.PI) * 1.25 + u * 0.42;
    return { intensity: Math.min(1.35, flash), strikeTint: 1.0 - u * 0.35 };
  }
  const warmT = Math.min(1, (elapsedSec - 0.12) / 0.65);
  const eased = 1 - Math.pow(1 - warmT, 2.4);
  return {
    intensity: THREE.MathUtils.lerp(0.45, 1.0, eased),
    strikeTint: (1 - warmT) * 0.55,
  };
}

/**
 * Engine-Synced 10000K White Xenon Headlights (SpotLights + Fresnel Volumetric Cones + Projectors)
 * & Iconic GT-R Quad-Ring Afterburner Red Taillights + Rear Diffuser Bounce PointLight.
 */
export default function VehicleLights({ isLowTier = false }: VehicleLightsProps) {
  const { engineState } = useEngineAudio();
  const isEngineOnRef = useRef(engineState !== "OFF");

  const lightsGroupRef = useRef<THREE.Group>(null);
  const spotLeftRef = useRef<THREE.SpotLight>(null);
  const spotRightRef = useRef<THREE.SpotLight>(null);
  const spotSharedRef = useRef<THREE.SpotLight>(null);
  const targetLeftRef = useRef<THREE.Object3D>(null);
  const targetRightRef = useRef<THREE.Object3D>(null);
  const targetSharedRef = useRef<THREE.Object3D>(null);
  const rearTailLightRef = useRef<THREE.PointLight>(null);

  const onElapsedRef = useRef(0);
  const xenonLevelRef = useRef(0);
  const tailLevelRef = useRef(0);

  const xenonStrikeColor = useMemo(() => new THREE.Color("#A8DCFF"), []);
  const xenonWarmColor = useMemo(() => new THREE.Color("#EBF6FF"), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    isEngineOnRef.current = engineState !== "OFF";
  }, [engineState]);

  const { coneGeo, coneMat, tailRingMat, cleanup } = useMemo(() => {
    // Open volumetric cone extending 6.8m forward along +Z from inside headlight housing
    const geo = new THREE.CylinderGeometry(0.065, 1.38, 6.8, 28, 1, true);
    // Rotate so small radius (top +Y) is at -Z, large radius (bottom -Y) at +Z
    geo.rotateX(-Math.PI / 2);
    // Translate so lens mouth (r = 0.065) starts at z = 0 and widens forward to z = +6.8
    geo.translate(0, 0, 3.4);
    // Flip UV.y so 0.0 = lens mouth (z = 0), 1.0 = far end (z = +6.8)
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, 1.0 - uv.getY(i));
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();

    const cMat = new THREE.ShaderMaterial({
      vertexShader: XENON_CONE_VERTEX_SHADER,
      fragmentShader: XENON_CONE_FRAGMENT_SHADER,
      uniforms: {
        uIntensity: { value: 0 },
        uColor: { value: new THREE.Color("#E6F4FF") },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    const tMat = new THREE.MeshStandardMaterial({
      name: "gtr_quad_tail_ring",
      color: "#FF0018",
      emissive: new THREE.Color("#FF0018"),
      emissiveIntensity: 0,
      toneMapped: false,
      roughness: 0.15,
    });

    return {
      coneGeo: geo,
      coneMat: cMat,
      tailRingMat: tMat,
      cleanup: () => {
        geo.dispose();
        cMat.dispose();
        tMat.dispose();
      },
    };
  }, []);

  // Wire SpotLight targets to forward floor points (z + 9, y = 0.05)
  useEffect(() => {
    if (spotLeftRef.current && targetLeftRef.current) {
      spotLeftRef.current.target = targetLeftRef.current;
    }
    if (spotRightRef.current && targetRightRef.current) {
      spotRightRef.current.target = targetRightRef.current;
    }
    if (spotSharedRef.current && targetSharedRef.current) {
      spotSharedRef.current.target = targetSharedRef.current;
    }
  }, [isLowTier]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const engineOn = isEngineOnRef.current;

    let xenonTarget = 0;
    let strikeTint = 0;

    if (engineOn) {
      onElapsedRef.current += dt;
      const ramp = evaluateXenonHidRamp(onElapsedRef.current);
      xenonTarget = ramp.intensity;
      strikeTint = ramp.strikeTint;
      tailLevelRef.current = Math.min(1, tailLevelRef.current + dt / 0.25);
    } else {
      onElapsedRef.current = 0;
      xenonTarget = 0;
      strikeTint = 0;
      tailLevelRef.current = Math.max(0, tailLevelRef.current - dt / 0.22);
    }

    const xenonRate = engineOn ? 24.0 : 12.0;
    xenonLevelRef.current = THREE.MathUtils.lerp(
      xenonLevelRef.current,
      xenonTarget,
      1 - Math.exp(-xenonRate * dt)
    );
    if (!engineOn && xenonLevelRef.current < 0.005) {
      xenonLevelRef.current = 0;
    }

    const xVal = xenonLevelRef.current;
    const tVal = tailLevelRef.current;
    tmpColor.lerpColors(xenonWarmColor, xenonStrikeColor, strikeTint);

    // Update SpotLights (14 intensity at full Xenon operating level)
    if (spotLeftRef.current) {
      spotLeftRef.current.intensity = xVal * 14.0;
      spotLeftRef.current.color.copy(tmpColor);
    }
    if (spotRightRef.current) {
      spotRightRef.current.intensity = xVal * 14.0;
      spotRightRef.current.color.copy(tmpColor);
    }
    if (spotSharedRef.current) {
      spotSharedRef.current.intensity = xVal * 16.0;
      spotSharedRef.current.color.copy(tmpColor);
    }

    // Update Rear Taillight Bounce PointLight (intensity 2.2 when lit)
    if (rearTailLightRef.current) {
      rearTailLightRef.current.intensity = tVal * 2.2;
    }

    // Update volumetric cone uniforms & emissive meshes through scene-graph ref (React 19 immutability-safe)
    if (lightsGroupRef.current) {
      lightsGroupRef.current.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material;
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms.uIntensity) {
          mat.uniforms.uIntensity.value = xVal;
          if (mat.uniforms.uColor) {
            mat.uniforms.uColor.value.copy(tmpColor);
          }
        } else if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name === "gtr_quad_tail_ring"
        ) {
          mat.emissiveIntensity = tVal * 3.8;
        }
      });
    }
  });

  return (
    <group ref={lightsGroupRef} name="gtr-xenon-and-quad-taillights">
      {/* === 1. WHITE XENON HEADLIGHTS (SOFT-START VOLUMETRIC CONES + FORWARD SPOTLIGHTS — ZERO FLOATING DOTS) === */}
      {HEADLIGHT_SOCKETS.map((sock) => (
        <group key={`xenon-${sock.id}`} position={sock.pos}>
          {/* Fresnel-Faded Volumetric Xenon Light Cone tucked inside housing with smooth 0->1 mouth fade */}
          <mesh
            position={[0, -0.01, 0]}
            rotation={[0.07, 0, 0]}
            geometry={coneGeo}
            material={coneMat}
            renderOrder={9}
            frustumCulled={false}
          />
        </group>
      ))}

      {/* Real-Time Forward-Throw Xenon SpotLights (2 on HIGH/MEDIUM, 1 shared center on LOW mobile) */}
      {isLowTier ? (
        <>
          <object3D ref={targetSharedRef} position={[0, 0.05, 10.95]} />
          <spotLight
            ref={spotSharedRef}
            position={[0, 0.66, 1.98]}
            color="#E6F4FF"
            angle={0.58}
            penumbra={0.72}
            distance={18}
            decay={1.6}
            intensity={0}
          />
        </>
      ) : (
        <>
          <object3D ref={targetLeftRef} position={[0.686, 0.05, 10.94]} />
          <spotLight
            ref={spotLeftRef}
            position={[0.686, 0.655, 1.98]}
            color="#E6F4FF"
            angle={0.52}
            penumbra={0.72}
            distance={18}
            decay={1.6}
            intensity={0}
          />
          <object3D ref={targetRightRef} position={[-0.698, 0.05, 10.94]} />
          <spotLight
            ref={spotRightRef}
            position={[-0.698, 0.655, 1.98]}
            color="#E6F4FF"
            angle={0.52}
            penumbra={0.72}
            distance={18}
            decay={1.6}
            intensity={0}
          />
        </>
      )}

      {/* === 2. ICONIC GT-R QUAD-RING AFTERBURNER RED TAILLIGHTS === */}
      <group name="gtr-quad-afterburner-taillights">
        {QUAD_TAILLIGHT_RINGS.map((ring) => (
          <mesh
            key={`tail-ring-${ring.id}`}
            position={ring.pos}
            rotation={[0, ring.rotY, 0]}
            material={tailRingMat}
          >
            <torusGeometry args={[ring.radius, ring.tube, 12, 32]} />
          </mesh>
        ))}

        {/* Dedicated Subtle Red Taillight Rear Floor & Diffuser Bounce Light */}
        <pointLight
          ref={rearTailLightRef}
          position={[0, 0.62, -2.36]}
          color="#FF0820"
          intensity={0}
          distance={3.8}
          decay={2}
        />
      </group>
    </group>
  );
}
