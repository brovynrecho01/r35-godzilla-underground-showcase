"use client";

import {
  Suspense,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  Bloom,
  EffectComposer,
  Vignette,
} from "@react-three/postprocessing";
import { GTR_SCROLL_SECTIONS } from "@/data/gtrData";
import { useEngineAudio } from "@/context/EngineAudioContext";
import { usePerformanceTier } from "@/hooks/usePerformanceTier";
import CameraRig from "./CameraRig";
import CarModel, { type DriverCockpitPose } from "./CarModel";
import {
  COCKPIT_DRIVER_EYE_POS,
  COCKPIT_DRIVER_LOOK_TARGET,
} from "./CockpitInterior";
import EnginePhysicsTicker from "./EnginePhysicsTicker";
import GarageEnv from "./GarageEnv";

interface GarageCanvasProps {
  activeSectionId?: string;
  isFreeOrbit?: boolean;
  isInteriorView?: boolean;
  isHoodOpen?: boolean;
  scrollTriggerSelector?: string;
  onInteriorChange?: (isInterior: boolean) => void;
  onPowertrainChange?: (inPowertrain: boolean) => void;
  onCockpitLookAroundChange?: (active: boolean) => void;
  onShaderWarm?: () => void;
  children?: ReactNode;
}

const DEFAULT_DRIVER_POSE: DriverCockpitPose = {
  eyePos: [...COCKPIT_DRIVER_EYE_POS],
  lookTarget: [...COCKPIT_DRIVER_LOOK_TARGET],
  side: "LHD",
};

/**
 * Orchestrates exact post-load grounding bake & shader pre-compilation behind the Preloader:
 *  - Frame 1 (after GLB snap): `ContactShadows` bakes clean car silhouette while floor overlays stay hidden
 *  - Frame 2: reveals RedNeonUnderglow & TireContactShadows so they never contaminate ContactShadows
 *  - Frame 3: runs `gl.compile(scene, camera)` across all active materials & notifies Preloader ready
 */
function ShaderWarmup({
  isCarLoaded,
  onShadowsBaked,
  onReady,
}: {
  isCarLoaded: boolean;
  onShadowsBaked: () => void;
  onReady: () => void;
}) {
  const frameCountRef = useRef(0);
  const bakedNotifiedRef = useRef(false);
  const compiledRef = useRef(false);

  useFrame((state) => {
    if (compiledRef.current || !isCarLoaded) return;
    frameCountRef.current += 1;

    // Frame 1: ContactShadows (frames=1) bakes the snapped GLB car without underglow/AO planes in scene
    if (frameCountRef.current === 2 && !bakedNotifiedRef.current) {
      bakedNotifiedRef.current = true;
      onShadowsBaked();
    }

    // Frame 3: All overlays + EngineBay + ExhaustFlames visible -> compile GLSL programs once
    if (frameCountRef.current >= 3) {
      state.gl.compile(state.scene, state.camera);
      compiledRef.current = true;
      onReady();
    }
  });

  return null;
}

export default function GarageCanvas({
  activeSectionId = "hero",
  isFreeOrbit = false,
  isInteriorView = false,
  isHoodOpen = false,
  scrollTriggerSelector = "#scroll-showcase",
  onInteriorChange,
  onPowertrainChange,
  onCockpitLookAroundChange,
  onShaderWarm,
  children,
}: GarageCanvasProps) {
  const initialCamera = GTR_SCROLL_SECTIONS[0].camera;
  const { setInteriorAcoustic } = useEngineAudio();
  const { profile, downgradeTier } = usePerformanceTier();

  const [driverPose, setDriverPose] =
    useState<DriverCockpitPose>(DEFAULT_DRIVER_POSE);
  const [isCockpitInteractive, setIsCockpitInteractive] = useState(false);
  const [isCarLoaded, setIsCarLoaded] = useState(false);
  const [isShadowBaked, setIsShadowBaked] = useState(false);
  const [isShaderWarm, setIsShaderWarm] = useState(false);

  // Shift Web Audio lowpass acoustic filter: 2200 Hz inside cabin vs 18000 Hz exterior garage
  useEffect(() => {
    setInteriorAcoustic(isInteriorView);
  }, [isInteriorView, setInteriorAcoustic]);

  const handleDriverEyeDetected = useCallback((pose: DriverCockpitPose) => {
    setDriverPose(pose);
  }, []);

  const handleCarReady = useCallback(() => {
    setIsCarLoaded(true);
  }, []);

  const handleShadowsBaked = useCallback(() => {
    setIsShadowBaked(true);
  }, []);

  const handleShaderWarm = useCallback(() => {
    setIsShaderWarm(true);
    onShaderWarm?.();
  }, [onShaderWarm]);

  const handleCockpitLookAround = useCallback(
    (active: boolean) => {
      setIsCockpitInteractive(active);
      onCockpitLookAroundChange?.(active);
    },
    [onCockpitLookAroundChange]
  );

  // Keep EngineBay visible during initial 2-frame shader warmup behind Preloader, then apply smart culling
  const isEngineBayVisible =
    !isShaderWarm ||
    isHoodOpen ||
    activeSectionId === "powertrain" ||
    isFreeOrbit;

  // Power CockpitInterior cabin lights only when inside Cockpit POV or Free Orbit Mode
  const isCabinLightActive = isInteriorView || isFreeOrbit;

  const isGrabCursor = isFreeOrbit || isCockpitInteractive;

  return (
    <div
      className={`fixed inset-0 z-0 ${
        isGrabCursor ? "cursor-grab active:cursor-grabbing" : ""
      } ${isFreeOrbit ? "touch-none" : ""}`}
    >
      <Canvas
        shadows={profile.enableRealtimeShadows ? "percentage" : false}
        dpr={profile.dpr}
        camera={{
          position: initialCamera.position,
          fov: initialCamera.fov,
          near: initialCamera.near,
          far: 100,
        }}
        gl={{
          antialias: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          powerPreference: "high-performance",
        }}
      >
        <color attach="background" args={["#050608"]} />

        {/* Dynamic FPS Guard: automatically steps down GPU tier if sustained FPS drops below 40 */}
        <PerformanceMonitor
          bounds={() => [40, 58]}
          onDecline={downgradeTier}
        />

        <GarageEnv profile={profile} isCarLoaded={isCarLoaded} />

        <EnginePhysicsTicker />

        <Suspense fallback={null}>
          <CarModel
            isInteriorView={isInteriorView}
            isHoodOpen={isHoodOpen}
            isEngineBayVisible={isEngineBayVisible}
            isCabinLightActive={isCabinLightActive}
            showFloorOverlays={isShadowBaked}
            isLowTier={profile.tier === "LOW"}
            flameSparkCount={profile.flameSparkCount}
            flameQuality={profile.flameQuality}
            onDriverEyeDetected={handleDriverEyeDetected}
            onCarReady={handleCarReady}
          />
        </Suspense>

        <ShaderWarmup
          isCarLoaded={isCarLoaded}
          onShadowsBaked={handleShadowsBaked}
          onReady={handleShaderWarm}
        />

        <CameraRig
          isFreeOrbit={isFreeOrbit}
          driverPose={driverPose}
          scrollTriggerSelector={scrollTriggerSelector}
          onInteriorChange={onInteriorChange}
          onPowertrainChange={onPowertrainChange}
          onCockpitLookAroundChange={handleCockpitLookAround}
        />

        {children}

        {profile.enableBloom ? (
          <EffectComposer multisampling={0}>
            <Bloom
              luminanceThreshold={1.1}
              intensity={0.65}
              mipmapBlur
            />
            <Vignette darkness={0.75} offset={0.3} />
          </EffectComposer>
        ) : (
          <EffectComposer multisampling={0}>
            <Vignette darkness={0.75} offset={0.3} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
