"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  ContactShadows,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  Sparkles,
} from "@react-three/drei";
import {
  createConcreteWallTextures,
  createGarageConcreteTextures,
} from "@/utils/proceduralTextures";
import type { PerformanceProfile } from "@/hooks/usePerformanceTier";

interface NeonTubeSpec {
  id: string;
  shape: "cylinder" | "strip";
  position: [number, number, number];
  rotation: [number, number, number];
  length: number;
  thickness: number;
  color: "#00F0FF" | "#FF0055" | "#E5A93B";
  intensity: number;
}

/**
 * 9 asymmetric neon tubes/strips across the underground garage ceiling & side walls.
 * Placed safely outside all 5 camera keyframes so framing remains unobstructed.
 */
const NEON_FIXTURES: NeonTubeSpec[] = [
  {
    id: "ceil-cyan-main",
    shape: "cylinder",
    position: [-1.4, 4.15, 2.2],
    rotation: [0.06, 0.32, Math.PI / 2 - 0.14],
    length: 6.2,
    thickness: 0.036,
    color: "#00F0FF",
    intensity: 3.1,
  },
  {
    id: "ceil-magenta-slash",
    shape: "strip",
    position: [1.85, 3.95, -1.6],
    rotation: [-0.08, -0.44, Math.PI / 2 + 0.18],
    length: 5.8,
    thickness: 0.065,
    color: "#FF0055",
    intensity: 3.0,
  },
  {
    id: "ceil-amber-cross",
    shape: "cylinder",
    position: [0.4, 4.45, 5.4],
    rotation: [0.12, -0.22, Math.PI / 2 - 0.09],
    length: 4.8,
    thickness: 0.032,
    color: "#E5A93B",
    intensity: 2.7,
  },
  {
    id: "ceil-cyan-rear",
    shape: "strip",
    position: [-2.4, 4.25, -5.2],
    rotation: [-0.1, 0.38, Math.PI / 2 + 0.12],
    length: 5.2,
    thickness: 0.06,
    color: "#00F0FF",
    intensity: 2.8,
  },
  {
    id: "wall-left-cyan-upper",
    shape: "cylinder",
    position: [-6.8, 2.45, 3.1],
    rotation: [0.42, 0.12, 0.24],
    length: 4.4,
    thickness: 0.036,
    color: "#00F0FF",
    intensity: 3.2,
  },
  {
    id: "wall-left-amber-mid",
    shape: "strip",
    position: [-7.1, 1.55, -2.6],
    rotation: [-0.36, 0.08, -0.18],
    length: 4.0,
    thickness: 0.06,
    color: "#E5A93B",
    intensity: 2.6,
  },
  {
    id: "wall-right-magenta-upper",
    shape: "cylinder",
    position: [6.9, 2.65, 1.8],
    rotation: [-0.38, -0.1, -0.22],
    length: 4.8,
    thickness: 0.036,
    color: "#FF0055",
    intensity: 3.2,
  },
  {
    id: "wall-right-cyan-low",
    shape: "strip",
    position: [7.2, 1.35, -3.4],
    rotation: [0.3, -0.08, 0.15],
    length: 4.2,
    thickness: 0.06,
    color: "#00F0FF",
    intensity: 2.8,
  },
  {
    id: "rear-bay-amber-accent",
    shape: "cylinder",
    position: [0.6, 2.2, -8.8],
    rotation: [0, 0.08, Math.PI / 2 - 0.16],
    length: 7.4,
    thickness: 0.038,
    color: "#E5A93B",
    intensity: 2.9,
  },
];

const REAR_WALL_PANELS = [-10, -7.5, -5, -2.5, 0, 2.5, 5, 7.5, 10];
const SIDE_WALL_PANELS = [-9, -6, -3, 0, 3, 6, 9];

interface GarageEnvProps {
  profile: PerformanceProfile;
  isCarLoaded: boolean;
}

export default function GarageEnv({ profile, isCarLoaded }: GarageEnvProps) {
  const floorTextures = useMemo(() => createGarageConcreteTextures(9, 9), []);
  const wallTextures = useMemo(() => createConcreteWallTextures(2, 4), []);

  const floorNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);
  const wallNormalScale = useMemo(() => new THREE.Vector2(0.65, 0.65), []);

  useEffect(() => {
    return () => {
      floorTextures.dispose();
      wallTextures.dispose();
    };
  }, [floorTextures, wallTextures]);

  const shadowRes = profile.shadowMapSize || 512;

  return (
    <>
      {/* Deep void exponential fog — direct child of Canvas so it attaches to scene.fog */}
      <fogExp2 attach="fog" args={["#050608", 0.044]} />

      <group name="underground-garage-env">
        {/* === LAYER 3: Low Ambient Light (<= 0.15) to preserve deep NFS dark garage contrast === */}
        <ambientLight intensity={0.12} color="#8ba3c7" />

        {/* === LAYER 1: 2 Primary Overhead SpotLights (Anti-Peter-Panning shadow-bias -0.00015 / normalBias 0.012) === */}
        <spotLight
          position={[-3.2, 6.2, 4.2]}
          angle={0.58}
          penumbra={0.68}
          intensity={92}
          distance={19}
          decay={2}
          color="#e2f1ff"
          castShadow={profile.enableRealtimeShadows}
          shadow-mapSize={[shadowRes, shadowRes]}
          shadow-bias={-0.00015}
          shadow-normalBias={0.012}
        />
        <spotLight
          position={[3.4, 5.9, -4.4]}
          angle={0.56}
          penumbra={0.72}
          intensity={80}
          distance={19}
          decay={2}
          color="#ffe0ea"
          castShadow={profile.enableRealtimeShadows}
          shadow-mapSize={[shadowRes, shadowRes]}
          shadow-bias={-0.00015}
          shadow-normalBias={0.012}
        />

        {/* Subtle non-shadow colored bounce lights from neon walls */}
        <pointLight
          position={[-5.4, 2.4, 2.8]}
          intensity={14}
          distance={14}
          decay={2}
          color="#00F0FF"
        />
        <pointLight
          position={[5.5, 2.3, -2.4]}
          intensity={14}
          distance={14}
          decay={2}
          color="#FF0055"
        />
        <pointLight
          position={[0.4, 2.5, -6.8]}
          intensity={9}
          distance={12}
          decay={2}
          color="#E5A93B"
        />

        {/* === Adaptive Wet/Dry Concrete Garage Floor (Reflector on HIGH/MED, Glossy PBR on LOW) === */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0, 0]}
          receiveShadow={profile.enableRealtimeShadows}
          name="garage-floor"
        >
          <planeGeometry args={[64, 64]} />
          {profile.useReflectorFloor ? (
            <MeshReflectorMaterial
              key={`reflector-${profile.reflectorResolution}`}
              color="#1c202b"
              map={floorTextures.map}
              normalMap={floorTextures.normalMap}
              normalScale={floorNormalScale}
              roughnessMap={floorTextures.roughnessMap}
              roughness={0.85}
              metalness={0.55}
              blur={[300, 100]}
              mixStrength={45}
              mixBlur={1}
              resolution={profile.reflectorResolution}
              depthScale={1.1}
              minDepthThreshold={0.4}
              maxDepthThreshold={1.4}
              mirror={0.65}
            />
          ) : (
            <meshPhysicalMaterial
              color="#1c202b"
              map={floorTextures.map}
              normalMap={floorTextures.normalMap}
              normalScale={floorNormalScale}
              roughnessMap={floorTextures.roughnessMap}
              roughness={0.34}
              metalness={0.38}
              clearcoat={0.6}
              clearcoatRoughness={0.18}
              envMapIntensity={1.6}
            />
          )}
        </mesh>

        {/* Layer A — Wide Chassis Shadow (Baked once AFTER GLB snap to y=0; excludes underglow pass) */}
        {isCarLoaded && (
          <ContactShadows
            key={`contact-shadows-${profile.tier}`}
            frames={1}
            position={[0, 0.002, 0]}
            opacity={0.95}
            scale={9}
            blur={1.15}
            far={1.1}
            resolution={profile.tier === "LOW" ? 256 : 512}
            color="#000000"
          />
        )}

        {/* === Underground Garage Architectural Depth === */}
        {/* Textured vertical concrete pillars with reinforced base plinths */}
        <group name="garage-pillars">
          {[-7.5, 7.5].map((xPos) =>
            [-7.2, -1.2, 4.8].map((zPos) => (
              <group key={`pillar-${xPos}-${zPos}`} position={[xPos, 0, zPos]}>
                {/* Main cast-concrete column */}
                <mesh position={[0, 2.85, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.62, 5.7, 0.62]} />
                  <meshStandardMaterial
                    color="#1a1d26"
                    map={wallTextures.map}
                    normalMap={wallTextures.normalMap}
                    normalScale={wallNormalScale}
                    roughnessMap={wallTextures.roughnessMap}
                    roughness={0.88}
                    metalness={0.18}
                  />
                </mesh>
                {/* Heavy concrete base plinth */}
                <mesh position={[0, 0.22, 0]} receiveShadow>
                  <boxGeometry args={[0.82, 0.44, 0.82]} />
                  <meshStandardMaterial
                    color="#12141b"
                    roughness={0.92}
                    metalness={0.15}
                  />
                </mesh>
                {/* Subtle worn amber safety band near pillar base */}
                <mesh position={[0, 0.52, 0]}>
                  <boxGeometry args={[0.64, 0.06, 0.64]} />
                  <meshStandardMaterial
                    color="#E5A93B"
                    roughness={0.65}
                    metalness={0.2}
                  />
                </mesh>
              </group>
            ))
          )}
        </group>

        {/* Far dark industrial corrugated / paneled perimeter walls receding into fog */}
        <group name="industrial-perimeter-walls">
          {/* Far rear corrugated wall (z = -12.6) */}
          <mesh position={[0, 3.0, -12.8]} receiveShadow>
            <boxGeometry args={[26, 6.2, 0.25]} />
            <meshStandardMaterial
              color="#0b0d13"
              map={wallTextures.map}
              normalMap={wallTextures.normalMap}
              roughness={0.85}
              metalness={0.35}
            />
          </mesh>
          {REAR_WALL_PANELS.map((xPos) => (
            <mesh key={`rear-rib-${xPos}`} position={[xPos, 3.0, -12.55]}>
              <boxGeometry args={[0.28, 6.0, 0.24]} />
              <meshStandardMaterial
                color="#0e1118"
                roughness={0.7}
                metalness={0.48}
              />
            </mesh>
          ))}

          {/* Outer left & right industrial corrugated walls (x = ±10.6) */}
          {[-10.6, 10.6].map((wallX) => (
            <group key={`side-wall-${wallX}`} position={[wallX, 0, -1]}>
              <mesh position={[0, 3.0, 0]} receiveShadow>
                <boxGeometry args={[0.25, 6.2, 26]} />
                <meshStandardMaterial
                  color="#0a0c11"
                  map={wallTextures.map}
                  normalMap={wallTextures.normalMap}
                  roughness={0.86}
                  metalness={0.32}
                />
              </mesh>
              {SIDE_WALL_PANELS.map((zPos) => (
                <mesh
                  key={`side-rib-${wallX}-${zPos}`}
                  position={[wallX > 0 ? -0.18 : 0.18, 3.0, zPos]}
                >
                  <boxGeometry args={[0.22, 6.0, 0.34]} />
                  <meshStandardMaterial
                    color="#0f121a"
                    roughness={0.68}
                    metalness={0.45}
                  />
                </mesh>
              ))}
            </group>
          ))}
        </group>

        {/* Overhead industrial structural ceiling beams & conduit pipes */}
        <group name="ceiling-pipes-and-beams">
          {/* Longitudinal overhead steel pipes */}
          {[-4.2, -3.7, 3.8, 4.35].map((pipeX, idx) => (
            <mesh
              key={`pipe-${pipeX}`}
              position={[pipeX, 4.85 + (idx % 2) * 0.16, -1.5]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.075, 0.075, 24, 14]} />
              <meshStandardMaterial
                color="#181c26"
                metalness={0.82}
                roughness={0.34}
              />
            </mesh>
          ))}

          {/* Transverse overhead concrete/steel I-beams */}
          {[-7.2, -1.2, 4.8].map((beamZ) => (
            <mesh key={`beam-${beamZ}`} position={[0, 5.25, beamZ]}>
              <boxGeometry args={[16.5, 0.36, 0.42]} />
              <meshStandardMaterial
                color="#11141c"
                metalness={0.55}
                roughness={0.62}
              />
            </mesh>
          ))}
        </group>

        {/* Adaptive airborne dust motes drifting through the neon beams */}
        {profile.sparklesPrimary > 0 && (
          <Sparkles
            count={profile.sparklesPrimary}
            scale={[14, 4.4, 14]}
            position={[0, 2.3, 0]}
            size={1.35}
            speed={0.2}
            opacity={0.26}
            color="#a8e4ff"
          />
        )}
        {profile.sparklesSecondary > 0 && (
          <Sparkles
            count={profile.sparklesSecondary}
            scale={[12, 3.8, 12]}
            position={[0, 1.9, -0.8]}
            size={1.15}
            speed={0.16}
            opacity={0.18}
            color="#ff8da8"
          />
        )}

        {/* === LAYER 2A: 9 Asymmetric Neon Tubes & Strip Fixtures (toneMapped={false} for Bloom) === */}
        <group name="neon-fixtures">
          {NEON_FIXTURES.map((fixture) => (
            <group
              key={fixture.id}
              position={fixture.position}
              rotation={fixture.rotation}
            >
              <mesh position={[0, 0, -0.045]}>
                <boxGeometry
                  args={[fixture.thickness * 1.6, fixture.length + 0.14, 0.04]}
                />
                <meshStandardMaterial
                  color="#0e1017"
                  metalness={0.8}
                  roughness={0.4}
                />
              </mesh>

              <mesh>
                {fixture.shape === "cylinder" ? (
                  <cylinderGeometry
                    args={[
                      fixture.thickness,
                      fixture.thickness,
                      fixture.length,
                      16,
                    ]}
                  />
                ) : (
                  <boxGeometry
                    args={[
                      fixture.thickness,
                      fixture.length,
                      fixture.thickness * 0.65,
                    ]}
                  />
                )}
                <meshStandardMaterial
                  color={fixture.color}
                  emissive={fixture.color}
                  emissiveIntensity={fixture.intensity}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}
        </group>

        {/* === LAYER 2B: Procedural IBL Environment with Elongated Angled Neon Lightformers === */}
        <Environment resolution={256} frames={1}>
          <group>
            <Lightformer
              form="rect"
              intensity={3.6}
              color="#00F0FF"
              scale={[10, 0.35, 1]}
              position={[-1.5, 4.4, 2.0]}
              rotation={[Math.PI / 2, 0, 0.36]}
            />
            <Lightformer
              form="rect"
              intensity={3.4}
              color="#FF0055"
              scale={[9.5, 0.32, 1]}
              position={[2.0, 4.1, -1.8]}
              rotation={[Math.PI / 2, 0, -0.45]}
            />
            <Lightformer
              form="rect"
              intensity={2.4}
              color="#E8F4FF"
              scale={[8.5, 0.22, 1]}
              position={[0.2, 4.9, 0.4]}
              rotation={[Math.PI / 2, 0, 0.12]}
            />
            <Lightformer
              form="rect"
              intensity={3.2}
              color="#00F0FF"
              scale={[9.0, 0.28, 1]}
              position={[-6.2, 1.9, 0.8]}
              rotation={[0, Math.PI / 2, 0.22]}
            />
            <Lightformer
              form="rect"
              intensity={3.2}
              color="#FF0055"
              scale={[9.0, 0.28, 1]}
              position={[6.2, 2.0, -0.6]}
              rotation={[0, -Math.PI / 2, -0.24]}
            />
            <Lightformer
              form="rect"
              intensity={2.8}
              color="#E5A93B"
              scale={[8.0, 0.3, 1]}
              position={[0, 2.1, -7.2]}
              rotation={[0, 0, -0.14]}
            />
            <Lightformer
              form="rect"
              intensity={1.9}
              color="#E5A93B"
              scale={[6.5, 0.24, 1]}
              position={[0.8, 1.8, 7.2]}
              rotation={[0, Math.PI, 0.16]}
            />
          </group>
        </Environment>
      </group>
    </>
  );
}
