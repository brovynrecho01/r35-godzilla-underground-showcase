"use client";

import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { gtrAudioEngine } from "@/audio/gtrAudioEngine";
import { useEngineAudio } from "@/context/EngineAudioContext";

/**
 * 60 FPS Engine Telemetry Physics Driver inside R3F Canvas:
 * - Reads real-time `isRevHolding` and `AnalyserNode` energy from `GtrAudioEngine`
 * - Drives rapid climb to 6,750–7,100 RPM with authentic rev-limiter bounce while holding throttle
 * - Elastically drops RPM back to ~950 RPM idle when pedal is released
 */
export default function EnginePhysicsTicker() {
  const { engineState, telemetryRef } = useEngineAudio();
  const limiterPhaseRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const telemetry = telemetryRef.current;

    const energy = gtrAudioEngine.getAudioEnergy();
    const holding = gtrAudioEngine.getIsRevHolding();
    const { startElapsed, revElapsed, revDuration } =
      gtrAudioEngine.getTimingInfo();

    telemetry.audioEnergy = energy;
    telemetry.isRevHolding = holding;
    telemetry.revElapsed = revElapsed;
    telemetry.revDuration = revDuration;
    telemetry.eqBars = gtrAudioEngine.getEqualizerBars();

    let targetRpm = 0;
    let targetBoost = 0;
    let targetThrottle = 0;
    let attackRate = 7.0;

    if (engineState === "OFF") {
      targetRpm = 0;
      targetBoost = 0;
      targetThrottle = 0;
      attackRate = 6.5;
    } else if (engineState === "STARTING") {
      if (startElapsed < 0.42) {
        targetRpm = 380 + Math.sin(t * 28) * 90;
        targetBoost = -0.15;
        attackRate = 12;
      } else if (startElapsed < 1.35) {
        targetRpm = 2400 + energy * 240;
        targetBoost = 0.25 + energy * 0.2;
        attackRate = 14;
      } else {
        const settleT = Math.min(1, (startElapsed - 1.35) / 2.2);
        const eased = 1 - Math.pow(1 - settleT, 2.2);
        targetRpm = THREE.MathUtils.lerp(2400, 955, eased) + energy * 85;
        targetBoost = THREE.MathUtils.lerp(0.18, -0.42, eased);
        attackRate = 5.5;
      }
      targetThrottle = 0;
    } else if (holding) {
      // Hold-to-Rev: rocket rapidly toward 7,100 RPM redline with crisp rev-limiter bounce (6,750–7,100 RPM)
      targetThrottle = 1.0;

      if (telemetry.rpm < 6680) {
        // Rapid full-throttle pull up through the gears/rev band
        targetRpm = 7160;
        attackRate = 9.2;
      } else {
        // Authentic electronic fuel-cut rev-limiter bounce between 6,750 and 7,100 RPM
        limiterPhaseRef.current += dt * 11.5;
        const sawBounce = Math.abs(Math.sin(limiterPhaseRef.current * Math.PI));
        const jitter = Math.sin(t * 54) * 35 + energy * 55;
        targetRpm = THREE.MathUtils.clamp(
          6750 + sawBounce * 350 + jitter,
          6750,
          7100
        );
        attackRate = 28.0;
      }

      const rpmLoad = THREE.MathUtils.clamp((telemetry.rpm - 1200) / 5700, 0, 1);
      targetBoost = THREE.MathUtils.lerp(-0.35, 1.55, Math.pow(rpmLoad, 0.8));
    } else {
      // Released -> elastic drop back down to smooth ~950 RPM VR38DETT idle
      const organicRipple =
        Math.sin(t * 7.4) * 14 + Math.sin(t * 15.8) * 6;
      targetRpm = THREE.MathUtils.clamp(
        950 + (energy - 0.2) * 140 + organicRipple,
        920,
        1020
      );
      targetBoost = -0.44 + energy * 0.12;
      targetThrottle = 0;
      // Elastic engine-braking drop when falling from redline, gentle tracking at idle
      attackRate = telemetry.rpm > 1400 ? 4.9 : 8.0;
    }

    const alpha = 1 - Math.exp(-attackRate * dt);
    telemetry.rpm = THREE.MathUtils.lerp(telemetry.rpm, targetRpm, alpha);
    if (engineState === "OFF" && telemetry.rpm < 8) {
      telemetry.rpm = 0;
    }

    telemetry.boostBar = THREE.MathUtils.lerp(
      telemetry.boostBar,
      targetBoost,
      1 - Math.exp(-9.5 * dt)
    );
    telemetry.throttlePressure = THREE.MathUtils.lerp(
      telemetry.throttlePressure,
      targetThrottle,
      1 - Math.exp(-(holding ? 18 : 11) * dt)
    );
  });

  return null;
}
