"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useProgress } from "@react-three/drei";
import { Volume2, VolumeX } from "lucide-react";
import { useEngineAudio } from "@/context/EngineAudioContext";

const PRELOADER_STAGES = [
  "LOADING CHASSIS // CBA-R35",
  "CALIBRATING VR38DETT ENGINE BAY",
  "COMPILING EXHAUST GLSL SHADERS",
  "READY FOR IGNITION",
] as const;

function getStageLabel(percent: number, isReady: boolean): string {
  if (isReady && percent >= 100) return PRELOADER_STAGES[3];
  if (percent < 32) return PRELOADER_STAGES[0];
  if (percent < 66) return PRELOADER_STAGES[1];
  return PRELOADER_STAGES[2];
}

interface PreloaderProps {
  /** Signals that EngineBay & ExhaustFlames GLSL shaders have been compiled via gl.compile() */
  isShaderWarm: boolean;
  /** Fires after the diagonal slash wipe completes */
  onEntered?: () => void;
}

/**
 * Production NFS Kinetic Preloader & Web Audio Unlock Gate (Zero Glassmorphism):
 * - Solid #050608 void with subtle diagonal racing grid lines
 * - Tracks live GLB/Draco/texture asset progress via `@react-three/drei` `useProgress()` + GPU shader warmup
 * - Unlocks AudioContext on `[ ENTER GARAGE ]` / `[ ENTER MUTED ]` via `gtrAudioEngine.initAndUnlock()`
 * - Exits with a sharp 0.65s GSAP diagonal slash wipe (`clip-path`, `expo.inOut`)
 */
export default function Preloader({
  isShaderWarm,
  onEntered,
}: PreloaderProps) {
  const { active, progress } = useProgress();
  const { initAndUnlock } = useEngineAudio();

  const overlayRef = useRef<HTMLDivElement>(null);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [isReadyToEnter, setIsReadyToEnter] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isUnmounted, setIsUnmounted] = useState(false);

  const assetProgressRef = useRef(0);
  const shaderWarmRef = useRef(isShaderWarm);
  const mountTimeRef = useRef<number | null>(null);

  useEffect(() => {
    shaderWarmRef.current = isShaderWarm;
  }, [isShaderWarm]);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(100, progress));
    if (clamped > assetProgressRef.current) {
      assetProgressRef.current = clamped;
    }
    if (!active && progress >= 100) {
      assetProgressRef.current = 100;
    }
  }, [active, progress]);

  // Monotonic 60 FPS progress interpolator waiting for both assets (100%) & shader compilation
  useEffect(() => {
    mountTimeRef.current = performance.now();
    let rafId = 0;
    let current = 0;
    let markedReady = false;

    const tick = (now: number) => {
      const elapsed = now - (mountTimeRef.current ?? now);

      // Safety fallback if Suspense finishes before useProgress fires or on slow GPU
      const timedFallbackReady = elapsed > 4800;
      const assetsDone =
        assetProgressRef.current >= 100 ||
        (elapsed > 1500 && !active && assetProgressRef.current === 0) ||
        timedFallbackReady;
      const fullyReady =
        (assetsDone && shaderWarmRef.current) || timedFallbackReady;

      const baselineRamp = Math.min(82, (elapsed / 1400) * 82);
      const rawGoal = fullyReady
        ? 100
        : assetsDone
          ? 94
          : Math.max(assetProgressRef.current * 0.9, baselineRamp);

      current += (rawGoal - current) * 0.14;
      if (fullyReady && current > 99.3) {
        current = 100;
      }

      setDisplayProgress(Math.round(current));

      if (current >= 100 && fullyReady && !markedReady) {
        markedReady = true;
        setIsReadyToEnter(true);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  const handleEnter = (startMuted: boolean) => {
    if (isExiting) return;
    setIsExiting(true);

    // Unlock Web AudioContext synchronously inside user click gesture (Autoplay Policy compliant)
    void initAndUnlock(startMuted);

    const el = overlayRef.current;
    if (!el) {
      setIsUnmounted(true);
      onEntered?.();
      return;
    }

    // Crisp 0.65s GSAP Diagonal Slash Wipe revealing the 3D Underground Garage
    gsap.fromTo(
      el,
      {
        clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
      },
      {
        clipPath: "polygon(0% 0%, 100% 0%, 100% 0%, 0% -22%)",
        duration: 0.65,
        ease: "expo.inOut",
        onComplete: () => {
          setIsUnmounted(true);
          onEntered?.();
        },
      }
    );
  };

  if (isUnmounted) return null;

  const stageLabel = getStageLabel(displayProgress, isReadyToEnter);
  const formattedPct = `${String(displayProgress).padStart(3, "0")}%`;

  return (
    <div
      ref={overlayRef}
      role="status"
      aria-live="polite"
      aria-label="Initializing R35 NISMO Underground Garage"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050608] px-6 pb-[env(safe-area-inset-bottom)]"
      style={{
        backgroundImage:
          "repeating-linear-gradient(-45deg, rgba(255,255,255,0.032) 0px, rgba(255,255,255,0.032) 1px, transparent 1px, transparent 28px)",
      }}
    >
      {/* Top & bottom solid crimson racing stripes */}
      <div className="absolute inset-x-0 top-0 h-[3px] bg-[#E60026]" />
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10" />

      <div className="flex w-full max-w-lg flex-col items-center">
        {/* Extracted GT-R // Godzilla Shield Emblem */}
        <div className="relative mb-5 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/godzilla-emblem.png"
            alt="GT-R Godzilla Shield Emblem"
            width={112}
            height={114}
            className="h-24 w-auto select-none object-contain sm:h-28"
          />
        </div>

        {/* NFS Technical Identity */}
        <div className="mb-1.5 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="nfs-skew-block inline-block h-3.5 w-1.5 bg-[#E60026]"
          />
          <span className="font-subhead text-xs font-bold uppercase tracking-[0.24em] text-[#9CA3AF]">
            CBA-R35 <span className="text-[#E60026]">{"//"}</span> ROCKET BUNNY
            SPEC
          </span>
        </div>

        <h1 className="nfs-headline mb-6 text-center text-4xl text-white sm:text-5xl">
          GT-R {"//"} GODZILLA
        </h1>

        {/* Large Technical Percentage Readout + Status Ticker */}
        <div className="mb-2.5 flex w-full items-end justify-between gap-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white sm:text-xs">
            {stageLabel}
          </span>
          <span className="font-mono text-2xl leading-none tabular-nums tracking-[0.08em] text-[#E60026] sm:text-3xl">
            {formattedPct}
          </span>
        </div>

        {/* Sharp Skewed Solid Progress Bar (-12deg, zero rounded pills) */}
        <div className="nfs-skew-block h-[7px] w-full bg-white/15">
          <div
            className="h-full bg-[#E60026] transition-[width] duration-100 ease-out"
            style={{ width: `${displayProgress}%` }}
          />
        </div>

        {/* Audio Context Unlock Gate Buttons (revealed at 100% + shader warmup) */}
        <div className="mt-7 flex min-h-[56px] w-full flex-col items-center justify-center gap-3 sm:flex-row">
          {isReadyToEnter ? (
            <>
              <button
                type="button"
                disabled={isExiting}
                onClick={() => handleEnter(false)}
                className="nfs-skew-block flex min-h-[48px] min-w-[44px] w-full cursor-pointer items-center justify-center border border-[#E60026] bg-[#E60026] px-7 py-3 text-white transition-colors duration-150 hover:bg-white hover:text-[#07080B] sm:w-auto"
              >
                <span className="nfs-unskew inline-flex items-center gap-2.5 font-subhead text-xs font-bold uppercase tracking-[0.22em]">
                  <Volume2 className="h-4 w-4" />
                  <span>[ ENTER GARAGE ]</span>
                </span>
              </button>

              <button
                type="button"
                disabled={isExiting}
                onClick={() => handleEnter(true)}
                className="nfs-skew-block flex min-h-[44px] min-w-[44px] w-full cursor-pointer items-center justify-center border border-white/35 bg-[#07080B] px-5 py-2.5 text-[#9CA3AF] transition-colors duration-150 hover:border-white hover:text-white sm:w-auto"
              >
                <span className="nfs-unskew inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em]">
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>[ ENTER MUTED ]</span>
                </span>
              </button>
            </>
          ) : (
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9CA3AF]">
              SYNCHRONIZING WEBGL PIPELINE{" "}
              <span className="text-[#E60026]">{"//"}</span> DRACO + GLSL
            </span>
          )}
        </div>
      </div>

      {/* Bottom Technical Chassis Stamp */}
      <div className="absolute bottom-5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]/65">
        VR38DETT 3.8L TWIN-TURBO <span className="text-[#E60026]">{"//"}</span>{" "}
        TRA KYOTO WIDEBODY
      </div>
    </div>
  );
}
