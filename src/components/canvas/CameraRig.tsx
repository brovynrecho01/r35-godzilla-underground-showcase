"use client";

import { type ComponentRef, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { COCKPIT_SCROLL_RANGE, GTR_SCROLL_SECTIONS } from "@/data/gtrData";
import type { DriverCockpitPose } from "./CarModel";

gsap.registerPlugin(ScrollTrigger);

interface CameraRigProps {
  isFreeOrbit: boolean;
  driverPose: DriverCockpitPose;
  scrollTriggerSelector?: string;
  onInteriorChange?: (isInterior: boolean) => void;
  onPowertrainChange?: (inPowertrain: boolean) => void;
  onCockpitLookAroundChange?: (active: boolean) => void;
}

interface RigTweenState {
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  fov: number;
  near: number;
}

const MICRO_ORBIT_OFFSET = 0.01;

export default function CameraRig({
  isFreeOrbit,
  driverPose,
  scrollTriggerSelector = "#scroll-showcase",
  onInteriorChange,
  onPowertrainChange,
  onCockpitLookAroundChange,
}: CameraRigProps) {
  const freeOrbitRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const cockpitOrbitRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  const [isCockpitLookAround, setIsCockpitLookAround] = useState(false);

  const initializedRef = useRef(false);
  const cockpitInitPendingRef = useRef(false);
  const isCockpitLookAroundRef = useRef(false);
  const inCockpitRangeRef = useRef(false);
  const lastInteriorFlagRef = useRef(false);
  const lastPowertrainFlagRef = useRef(false);
  const isFreeOrbitRef = useRef(isFreeOrbit);

  useEffect(() => {
    isFreeOrbitRef.current = isFreeOrbit;
  }, [isFreeOrbit]);

  const hero = GTR_SCROLL_SECTIONS[0].camera;

  // GSAP-driven camera state across the 600vh timeline (mutated without React re-renders)
  const rigStateRef = useRef<RigTweenState>({
    posX: hero.position[0],
    posY: hero.position[1],
    posZ: hero.position[2],
    targetX: hero.target[0],
    targetY: hero.target[1],
    targetZ: hero.target[2],
    fov: hero.fov,
    near: hero.near,
  });

  // Pre-allocated vectors for zero-GC useFrame calculations
  const desiredPosRef = useRef(new THREE.Vector3(...hero.position));
  const desiredTargetRef = useRef(new THREE.Vector3(...hero.target));
  const currentLookAtRef = useRef(new THREE.Vector3(...hero.target));
  const driverEyeVecRef = useRef(new THREE.Vector3(...driverPose.eyePos));
  const driverLookVecRef = useRef(new THREE.Vector3(...driverPose.lookTarget));
  const gazeDirRef = useRef(new THREE.Vector3());

  useEffect(() => {
    driverEyeVecRef.current.set(...driverPose.eyePos);
    driverLookVecRef.current.set(...driverPose.lookTarget);
  }, [driverPose]);

  // Notify parent when 360° Cockpit look-around toggles
  useEffect(() => {
    isCockpitLookAroundRef.current = isCockpitLookAround;
    onCockpitLookAroundChange?.(isCockpitLookAround);
  }, [isCockpitLookAround, onCockpitLookAroundChange]);

  // Bind GSAP ScrollTrigger across 600vh container:
  // 0% Hero -> 20% Powertrain -> 40% Stance -> 60%..78% Cockpit POV (dwell) -> 88% Rear Aero -> 100% Finale
  useEffect(() => {
    const triggerEl = document.querySelector(scrollTriggerSelector);
    if (!triggerEl) return;

    const rig = rigStateRef.current;
    const [, powertrain, stance, , aero, finale] = GTR_SCROLL_SECTIONS;

    const [eyeX, eyeY, eyeZ] = driverPose.eyePos;
    const [lookX, lookY, lookZ] = driverPose.lookTarget;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: triggerEl,
          start: "top top",
          end: "bottom bottom",
          scrub: 1.2,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const p = self.progress;
            const inRange =
              !isFreeOrbitRef.current &&
              p >= COCKPIT_SCROLL_RANGE.enter &&
              p <= COCKPIT_SCROLL_RANGE.exit;
            inCockpitRangeRef.current = inRange;

            const shouldFadeGlass =
              !isFreeOrbitRef.current &&
              p >= COCKPIT_SCROLL_RANGE.glassFadeStart &&
              p <= COCKPIT_SCROLL_RANGE.glassFadeEnd;

            if (shouldFadeGlass !== lastInteriorFlagRef.current) {
              lastInteriorFlagRef.current = shouldFadeGlass;
              onInteriorChange?.(shouldFadeGlass);
            }

            // Section 02 (Powertrain, centered at 20% scroll) auto-reveals VR38DETT hood X-Ray
            const inPowertrain =
              !isFreeOrbitRef.current && p >= 0.13 && p <= 0.3;
            if (inPowertrain !== lastPowertrainFlagRef.current) {
              lastPowertrainFlagRef.current = inPowertrain;
              onPowertrainChange?.(inPowertrain);
            }

            // Immediately release 360° cockpit lock when user scrolls outside 60%–78%
            if (!inRange && isCockpitLookAroundRef.current) {
              isCockpitLookAroundRef.current = false;
              setIsCockpitLookAround(false);
            }
          },
        },
      });

      // Segment 1: 0% -> 20% (Hero -> Powertrain)
      tl.to(rig, {
        duration: 20,
        posX: powertrain.camera.position[0],
        posY: powertrain.camera.position[1],
        posZ: powertrain.camera.position[2],
        targetX: powertrain.camera.target[0],
        targetY: powertrain.camera.target[1],
        targetZ: powertrain.camera.target[2],
        fov: powertrain.camera.fov,
        near: powertrain.camera.near,
      });

      // Segment 2: 20% -> 40% (Powertrain -> Stance)
      tl.to(rig, {
        duration: 20,
        posX: stance.camera.position[0],
        posY: stance.camera.position[1],
        posZ: stance.camera.position[2],
        targetX: stance.camera.target[0],
        targetY: stance.camera.target[1],
        targetZ: stance.camera.target[2],
        fov: stance.camera.fov,
        near: stance.camera.near,
      });

      // Segment 3: 40% -> 60% (Stance -> smoothly enter Driver Cockpit POV)
      tl.to(rig, {
        duration: 20,
        posX: eyeX,
        posY: eyeY,
        posZ: eyeZ,
        targetX: lookX,
        targetY: lookY,
        targetZ: lookZ,
        fov: 62,
        near: 0.04,
      });

      // Segment 4: 60% -> 78% (Cockpit POV Dwell Plateau for 360° look-around)
      tl.to(rig, {
        duration: 18,
        posX: eyeX,
        posY: eyeY,
        posZ: eyeZ,
        targetX: lookX,
        targetY: lookY,
        targetZ: lookZ,
        fov: 62,
        near: 0.04,
      });

      // Segment 5: 78% -> 88% (Smooth exit from cabin -> Rear Aero, restore fov 38 & near 0.1)
      tl.to(rig, {
        duration: 10,
        posX: aero.camera.position[0],
        posY: aero.camera.position[1],
        posZ: aero.camera.position[2],
        targetX: aero.camera.target[0],
        targetY: aero.camera.target[1],
        targetZ: aero.camera.target[2],
        fov: 38,
        near: 0.1,
      });

      // Segment 6: 88% -> 100% (Rear Aero -> Finale)
      tl.to(rig, {
        duration: 12,
        posX: finale.camera.position[0],
        posY: finale.camera.position[1],
        posZ: finale.camera.position[2],
        targetX: finale.camera.target[0],
        targetY: finale.camera.target[1],
        targetZ: finale.camera.target[2],
        fov: finale.camera.fov,
        near: finale.camera.near,
      });
    });

    ScrollTrigger.refresh();

    return () => {
      ctx.revert();
    };
  }, [scrollTriggerSelector, driverPose, onInteriorChange, onPowertrainChange]);

  // Sync exterior Free OrbitControls target cleanly on entry
  useEffect(() => {
    if (isFreeOrbit) {
      if (isCockpitLookAroundRef.current) {
        isCockpitLookAroundRef.current = false;
        setIsCockpitLookAround(false);
      }
      if (freeOrbitRef.current) {
        freeOrbitRef.current.target.copy(currentLookAtRef.current);
        freeOrbitRef.current.update();
      }
    }
  }, [isFreeOrbit]);

  // Arm micro-orbit initialization when entering 360° Cockpit Look-Around
  useEffect(() => {
    if (isCockpitLookAround) {
      cockpitInitPendingRef.current = true;
    }
  }, [isCockpitLookAround]);

  useFrame((state, delta) => {
    const cam = state.camera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const isPortrait = aspect < 1;
    // Dynamic portrait mobile FOV compensation (+14° to +18° exterior, gentler +6°..+10° inside cockpit)
    const portraitFactor = isPortrait
      ? THREE.MathUtils.clamp((1 - aspect) / 0.55, 0, 1)
      : 0;
    const exteriorFovBoost = isPortrait ? 14 + portraitFactor * 4 : 0;
    const cockpitFovBoost = isPortrait ? 6 + portraitFactor * 4 : 0;

    // Initial frame snap to current timeline state
    if (!initializedRef.current) {
      const rig = rigStateRef.current;
      cam.position.set(rig.posX, rig.posY, rig.posZ);
      currentLookAtRef.current.set(rig.targetX, rig.targetY, rig.targetZ);
      cam.lookAt(currentLookAtRef.current);
      if (cam instanceof THREE.PerspectiveCamera) {
        cam.fov = rig.fov + exteriorFovBoost;
        cam.near = rig.near;
        cam.updateProjectionMatrix();
      }
      initializedRef.current = true;
    }

    // Mode 1: Exterior Free Orbit Mode (Finale)
    if (isFreeOrbit) {
      if (freeOrbitRef.current) {
        currentLookAtRef.current.copy(freeOrbitRef.current.target);
        const desiredMaxDist = isPortrait ? 9.2 : 7.5;
        if (Math.abs(freeOrbitRef.current.maxDistance - desiredMaxDist) > 0.05) {
          freeOrbitRef.current.maxDistance = desiredMaxDist;
        }
      }
      if (cam instanceof THREE.PerspectiveCamera) {
        const targetOrbitFov = 40 + exteriorFovBoost;
        const nextOrbitFov = THREE.MathUtils.lerp(
          cam.fov,
          targetOrbitFov,
          1 - Math.exp(-6 * Math.min(delta, 0.1))
        );
        if (
          Math.abs(cam.near - 0.1) > 0.002 ||
          Math.abs(cam.fov - nextOrbitFov) > 0.01
        ) {
          cam.fov = nextOrbitFov;
          cam.near = 0.1;
          cam.updateProjectionMatrix();
        }
      }
      return;
    }

    // Mode 2: 360° Driver Cockpit Micro-Orbit Look-Around
    if (isCockpitLookAroundRef.current) {
      if (cockpitInitPendingRef.current && cockpitOrbitRef.current) {
        const eye = driverEyeVecRef.current;
        const look = driverLookVecRef.current;

        // Place camera cleanly at driverEyePos and OrbitControls target 0.01u ahead toward dashboard
        cam.position.copy(eye);
        gazeDirRef.current.subVectors(look, eye).normalize();
        cockpitOrbitRef.current.target
          .copy(eye)
          .addScaledVector(gazeDirRef.current, MICRO_ORBIT_OFFSET);
        cockpitOrbitRef.current.update();

        if (cam instanceof THREE.PerspectiveCamera) {
          cam.fov = 62 + cockpitFovBoost;
          cam.near = 0.04;
          cam.updateProjectionMatrix();
        }

        cockpitInitPendingRef.current = false;
      }

      // Track current gaze direction so exiting the cockpit interpolates smoothly with zero snap
      cam.getWorldDirection(gazeDirRef.current);
      currentLookAtRef.current
        .copy(cam.position)
        .addScaledVector(gazeDirRef.current, 2.0);
      return;
    }

    // Mode 3: Cinematic Scroll-Driven Interpolation + Handheld Micro-Breathing
    const dt = Math.min(delta, 0.1);
    const lerpAlpha = 1 - Math.exp(-6.5 * dt);
    const rig = rigStateRef.current;
    const t = state.clock.elapsedTime;

    // Dampen handheld sway as camera approaches tight cockpit interior
    const swayScale = inCockpitRangeRef.current ? 0 : 1;
    const swayX =
      (Math.sin(t * 0.65) * 0.026 + Math.sin(t * 1.35) * 0.007) * swayScale;
    const swayY = Math.sin(t * 0.9 + 1.2) * 0.02 * swayScale;
    const swayZ = Math.sin(t * 0.5 + 2.4) * 0.016 * swayScale;
    const lookSwayX = Math.sin(t * 0.55 + 0.6) * 0.01 * swayScale;
    const lookSwayY = Math.sin(t * 0.8 + 2.0) * 0.008 * swayScale;

    desiredPosRef.current.set(
      rig.posX + swayX,
      rig.posY + swayY,
      rig.posZ + swayZ
    );
    desiredTargetRef.current.set(
      rig.targetX + lookSwayX,
      rig.targetY + lookSwayY,
      rig.targetZ
    );

    cam.position.lerp(desiredPosRef.current, lerpAlpha);
    currentLookAtRef.current.lerp(desiredTargetRef.current, lerpAlpha);
    cam.lookAt(currentLookAtRef.current);

    if (cam instanceof THREE.PerspectiveCamera) {
      const targetFov =
        rig.fov +
        (inCockpitRangeRef.current ? cockpitFovBoost : exteriorFovBoost);
      const nextFov = THREE.MathUtils.lerp(cam.fov, targetFov, lerpAlpha);
      const nextNear = THREE.MathUtils.lerp(cam.near, rig.near, lerpAlpha);
      if (
        Math.abs(cam.fov - nextFov) > 0.005 ||
        Math.abs(cam.near - nextNear) > 0.0005
      ) {
        cam.fov = nextFov;
        cam.near = nextNear;
        cam.updateProjectionMatrix();
      }
    }

    // Hand off seamlessly to 360° micro-orbit once camera arrives at driverEyePos inside 60%–78%
    if (
      inCockpitRangeRef.current &&
      cam.position.distanceTo(driverEyeVecRef.current) < 0.08
    ) {
      isCockpitLookAroundRef.current = true;
      setIsCockpitLookAround(true);
    }
  });

  if (isFreeOrbit) {
    return (
      <OrbitControls
        ref={freeOrbitRef}
        makeDefault
        enableDamping
        dampingFactor={0.06}
        enablePan={false}
        minDistance={2.8}
        maxDistance={7.5}
        maxPolarAngle={Math.PI / 2 - 0.05}
        target={[0, 0.5, 0]}
      />
    );
  }

  if (isCockpitLookAround) {
    return (
      <OrbitControls
        ref={cockpitOrbitRef}
        makeDefault
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        rotateSpeed={-0.55}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI - 0.35}
      />
    );
  }

  return null;
}
