"use client";

import { useEffect, useRef, useState } from "react";
import { useEngineAudio } from "@/context/EngineAudioContext";

interface EngineControlsDockProps {
  visible: boolean;
  allowKeyboardRev: boolean;
}

/**
 * Custom Tactile 3D Hardware Engine Controls Dock:
 * A. Lamborghini Aventador-style hexagonal Engine Start/Stop with 3D flip-up red fighter-jet cover
 * B. White Glassmorphism Racing Accelerator Pedal with 3D tilt-in hold animation, live glow & pressure bar
 * Synchronized to Hold-to-Rev Web Audio, staccato exhaust flames, RPM rev-limiter, and keyboard R / Spacebar.
 */
export default function EngineControlsDock({
  visible,
  allowKeyboardRev,
}: EngineControlsDockProps) {
  const {
    engineState,
    isRevHolding,
    telemetryRef,
    toggleEngine,
    startRevHold,
    stopRevHold,
  } = useEngineAudio();

  const [isCoverOpen, setIsCoverOpen] = useState(false);

  const rpmTextRef = useRef<HTMLSpanElement>(null);
  const boostTextRef = useRef<HTMLSpanElement>(null);
  const throttleBarFillRef = useRef<HTMLDivElement>(null);
  const pedalGlowRef = useRef<HTMLDivElement>(null);

  const isRunning = engineState !== "OFF";
  const canRev = engineState === "IDLE" || engineState === "REVVING";

  // 60 FPS zero-rerender DOM updates for RPM, Boost BAR, Throttle Pressure Bar & Pedal Inner Glow
  useEffect(() => {
    if (!visible) return;
    let rafId = 0;

    const updateReadout = () => {
      const { rpm, boostBar, throttlePressure, audioEnergy } =
        telemetryRef.current;

      if (rpmTextRef.current) {
        const roundedRpm = Math.round(rpm);
        rpmTextRef.current.textContent = `${String(roundedRpm).padStart(4, "0")} RPM`;
        rpmTextRef.current.style.color =
          roundedRpm > 6300 ? "#E60026" : "#FFFFFF";
      }

      if (boostTextRef.current) {
        const sign = boostBar >= 0 ? "+" : "";
        boostTextRef.current.textContent = `${sign}${boostBar.toFixed(2)} BAR`;
      }

      if (throttleBarFillRef.current) {
        const pct = Math.max(0, Math.min(100, throttlePressure * 100));
        throttleBarFillRef.current.style.height = `${pct.toFixed(1)}%`;
        throttleBarFillRef.current.style.background =
          rpm > 6300
            ? "linear-gradient(to top, #FF5511, #E60026)"
            : pct > 40
              ? "linear-gradient(to top, #FFFFFF, #FF7B00)"
              : "#FFFFFF";
      }

      if (pedalGlowRef.current) {
        const glowPower =
          throttlePressure * (0.55 + Math.min(0.45, audioEnergy * 0.55));
        pedalGlowRef.current.style.opacity = glowPower.toFixed(3);
      }

      rafId = requestAnimationFrame(updateReadout);
    };

    rafId = requestAnimationFrame(updateReadout);
    return () => cancelAnimationFrame(rafId);
  }, [visible, telemetryRef]);

  // Keyboard Hold-to-Rev: hold Spacebar or R -> startRevHold, release -> stopRevHold
  useEffect(() => {
    if (!visible || !allowKeyboardRev) {
      stopRevHold();
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      const isRKey = event.key === "r" || event.key === "R";
      const isSpaceKey = event.code === "Space";

      if (isSpaceKey || isRKey) {
        if (isSpaceKey) {
          event.preventDefault();
        }
        void startRevHold();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const isRKey = event.key === "r" || event.key === "R";
      const isSpaceKey = event.code === "Space";
      if (isSpaceKey || isRKey) {
        stopRevHold();
      }
    };

    const onWindowBlur = () => {
      stopRevHold();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      stopRevHold();
    };
  }, [visible, allowKeyboardRev, startRevHold, stopRevHold]);

  if (!visible) return null;

  const coverFlipped = isCoverOpen || isRunning;

  return (
    <aside
      aria-label="Engine Ignition & Racing Throttle Controls"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex flex-col items-end gap-2.5 md:right-10 md:bottom-8 pointer-events-auto select-none"
    >
      {/* Live Digital RPM + Boost BAR Readout (Frameless Share Tech Mono) */}
      <div className="flex items-center gap-2.5 font-mono nfs-text-shadow text-[11px] uppercase tabular-nums tracking-[0.12em] sm:gap-3 sm:text-xs sm:tracking-[0.14em]">
        <span className="inline-flex items-center gap-1.5 text-[#9CA3AF]">
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 ${
              isRevHolding
                ? "animate-pulse bg-[#FF5511]"
                : isRunning
                  ? "bg-[#E60026]"
                  : "bg-white/30"
            }`}
          />
          <span>{engineState}</span>
        </span>
        <span className="text-[#E60026]">{"//"}</span>
        <span ref={rpmTextRef} className="text-xs text-white sm:text-sm">
          0000 RPM
        </span>
        <span className="text-[#E60026]">{"//"}</span>
        <span ref={boostTextRef} className="text-[#9CA3AF]">
          +0.00 BAR
        </span>
      </div>

      {/* Hardware Controls Pair: Aventador Flip-Cover Ignition + White Glassmorphism Racing Pedal */}
      <div className="flex items-end gap-3.5 sm:gap-4">
        {/* === A. LAMBORGHINI AVENTADOR-STYLE ENGINE START/STOP WITH FLIP-UP SAFETY COVER === */}
        <div
          className="relative flex flex-col items-center touch-none select-none"
          style={{ perspective: "600px" }}
          onMouseEnter={() => setIsCoverOpen(true)}
          onMouseLeave={() => setIsCoverOpen(false)}
        >
          {/* Hexagonal / Aerodynamic Brushed Dark Aluminum Console Bezel */}
          <div
            className="relative flex h-[92px] w-[82px] items-center justify-center p-[2px] sm:h-[100px] sm:w-[88px]"
            style={{
              clipPath:
                "polygon(18% 0%, 82% 0%, 100% 22%, 100% 78%, 82% 100%, 18% 100%, 0% 78%, 0% 22%)",
              background:
                "linear-gradient(155deg, #4b5262 0%, #1c2028 38%, #0c0e13 78%, #323845 100%)",
              boxShadow:
                "0 14px 28px rgba(0,0,0,0.78), 0 0 0 1px rgba(230,0,38,0.35)",
            }}
          >
            {/* Inner Dark Brushed Aluminum Plate + Thin Red Accent Perimeter */}
            <div
              className="relative flex h-full w-full flex-col items-center justify-center"
              style={{
                clipPath:
                  "polygon(18% 0%, 82% 0%, 100% 22%, 100% 78%, 82% 100%, 18% 100%, 0% 78%, 0% 22%)",
                background:
                  "repeating-linear-gradient(90deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 3px), linear-gradient(180deg, #1b1f27 0%, #0d0f14 60%, #08090d 100%)",
              }}
            >
              {/* Subtle Top & Bottom Red Machined Accent Lines */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-[6px] h-[2px] w-7 bg-[#E60026]/80"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[6px] h-[2px] w-7 bg-[#E60026]/55"
              />

              {/* Underlying Circular Illuminated START / ENGINE / STOP Button */}
              <button
                type="button"
                aria-label={isRunning ? "Stop VR38DETT engine" : "Start VR38DETT engine"}
                onClick={(e) => {
                  e.currentTarget.blur();
                  void toggleEngine();
                }}
                className="group relative flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-full transition-transform duration-100 active:translate-y-[3px] active:scale-[0.96] sm:h-[60px] sm:w-[60px]"
                style={{
                  background: isRunning
                    ? "radial-gradient(circle at 35% 30%, #ff3b52 0%, #c8001f 58%, #5c000d 100%)"
                    : "radial-gradient(circle at 35% 30%, #2d323e 0%, #14171f 64%, #090b0f 100%)",
                  boxShadow: isRunning
                    ? "0 0 18px rgba(230,0,38,0.85), inset 0 2px 5px rgba(255,255,255,0.42), inset 0 -5px 10px rgba(0,0,0,0.75)"
                    : "0 0 10px rgba(230,0,38,0.28), inset 0 2px 4px rgba(255,255,255,0.22), inset 0 -5px 10px rgba(0,0,0,0.88)",
                  border: isRunning
                    ? "2px solid rgba(255, 110, 128, 0.9)"
                    : "2px solid rgba(230, 0, 38, 0.65)",
                }}
              >
                {/* Pulsing LED Ring when Engine is Running */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-[5px] rounded-full border transition-opacity duration-300 ${
                    isRunning
                      ? "animate-pulse border-[#FF1E38] opacity-100 shadow-[0_0_16px_rgba(255,30,56,0.9)]"
                      : "border-white/15 opacity-60"
                  }`}
                />

                {/* Button Center Specular & Engraved Typography */}
                <span className="relative flex flex-col items-center leading-none">
                  <span className="font-mono text-[7px] tracking-[0.18em] text-white/80">
                    ENGINE
                  </span>
                  <span className="mt-0.5 font-subhead text-[10px] font-bold tracking-[0.14em] text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]">
                    {isRunning ? "STOP" : "START"}
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* 3D Flip-Up Fighter-Jet Metallic Red Safety Cover (Hinged at Top) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[7px] top-[5px] bottom-[8px] transition-all duration-300 ease-out"
            style={{
              transformOrigin: "top center",
              transformStyle: "preserve-3d",
              transform: coverFlipped
                ? "rotateX(115deg) translateY(-2px)"
                : "rotateX(0deg)",
              filter: coverFlipped
                ? "drop-shadow(0 18px 16px rgba(0,0,0,0.72))"
                : "drop-shadow(0 5px 8px rgba(0,0,0,0.62))",
            }}
          >
            {/* Top Hinge Bar */}
            <div
              className="mx-auto h-[6px] w-[34px] rounded-t-[2px]"
              style={{
                background:
                  "linear-gradient(180deg, #9aa3b2 0%, #3a404d 60%, #1a1d24 100%)",
              }}
            />
            {/* Sculpted Metallic Crimson Safety Flap */}
            <div
              className="relative h-[calc(100%-6px)] w-full overflow-hidden"
              style={{
                clipPath:
                  "polygon(14% 0%, 86% 0%, 100% 20%, 96% 86%, 78% 100%, 22% 100%, 4% 86%, 0% 20%)",
                background:
                  "linear-gradient(148deg, #ff334b 0%, #d90429 36%, #990018 76%, #59000d 100%)",
                boxShadow:
                  "inset 0 2px 4px rgba(255,255,255,0.42), inset 0 -4px 8px rgba(0,0,0,0.55)",
              }}
            >
              {/* Specular Diagonal Metallic Sheen */}
              <div
                className="absolute -inset-y-4 -left-4 w-10 rotate-[24deg] bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
              {/* Center Fighter-Jet Bevel Ridge & Micro-Grip */}
              <div className="flex h-full flex-col items-center justify-between py-2.5">
                <div className="h-[2px] w-7 bg-black/35 shadow-[0_1px_0_rgba(255,255,255,0.28)]" />
                <span className="font-mono text-[8px] font-bold tracking-[0.22em] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
                  IGNITION
                </span>
                <div className="flex gap-1">
                  <span className="h-[3px] w-3 bg-white/40" />
                  <span className="h-[3px] w-3 bg-white/40" />
                </div>
              </div>
            </div>
          </div>

          <span className="mt-1.5 font-mono nfs-text-shadow text-[9px] uppercase tracking-[0.18em] text-[#9CA3AF]">
            {isRunning ? "ENGINE ON" : "START"}
          </span>
        </div>

        {/* === B. WHITE GLASSMORPHISM RACING GAS PEDAL + LIVE THROTTLE PRESSURE BAR === */}
        <div
          className="relative flex flex-col items-center touch-none select-none"
          style={{ perspective: "600px" }}
        >
          <div className="flex items-end gap-2">
            {/* Slim Live Throttle Pressure Gauge Bar beside Pedal */}
            <div
              aria-hidden="true"
              className="relative flex h-[98px] w-[7px] flex-col justify-end overflow-hidden border border-white/25 bg-[#07080B]/90 sm:h-[108px]"
            >
              <div
                ref={throttleBarFillRef}
                className="w-full transition-[background] duration-100"
                style={{
                  height: "0%",
                  background: "#FFFFFF",
                  boxShadow: isRevHolding
                    ? "0 0 10px rgba(255, 85, 17, 0.9)"
                    : "none",
                }}
              />
            </div>

            {/* Ergonomic Sports Car Gas Pedal (White Glassmorphism + 3D Tilt-In Hold) */}
            <button
              type="button"
              disabled={!canRev}
              aria-label="Hold to rev VR38DETT throttle"
              onPointerDown={(e) => {
                if (!canRev) return;
                e.preventDefault();
                e.currentTarget.blur();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer events
                }
                void startRevHold();
              }}
              onPointerUp={() => stopRevHold()}
              onPointerLeave={() => stopRevHold()}
              onPointerCancel={() => stopRevHold()}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative flex h-[108px] w-[62px] flex-col items-center justify-between overflow-hidden py-3 transition-all duration-100 ease-out touch-none select-none sm:h-[118px] sm:w-[68px] ${
                canRev
                  ? "cursor-pointer opacity-100"
                  : "cursor-not-allowed opacity-40 saturate-50"
              }`}
              style={{
                transformOrigin: "bottom center",
                transform: isRevHolding
                  ? "rotateX(22deg) translateY(6px) scale(0.97)"
                  : "rotateX(0deg) translateY(0px) scale(1)",
                // Ergonomic slightly tapered racing pedal silhouette
                clipPath:
                  "polygon(8% 0%, 92% 0%, 100% 10%, 93% 92%, 82% 100%, 18% 100%, 7% 92%, 0% 10%)",
                background:
                  "linear-gradient(155deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.21) 52%, rgba(255,255,255,0.16) 100%)",
                backdropFilter: "blur(16px)",
                WebkitBackdropFilter: "blur(16px)",
                border: "1px solid rgba(255, 255, 255, 0.55)",
                boxShadow: isRevHolding
                  ? "0 4px 10px rgba(0,0,0,0.85), inset 0 2px 14px rgba(255,85,17,0.55)"
                  : "0 18px 34px rgba(0,0,0,0.75), 0 4px 10px rgba(0,0,0,0.5), inset 0 1px 2px rgba(255,255,255,0.65)",
              }}
            >
              {/* Dynamic Red-Orange Inner Underglow behind White Glass while Holding Throttle */}
              <div
                ref={pedalGlowRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  opacity: 0,
                  background:
                    "radial-gradient(circle at 50% 62%, rgba(255, 68, 16, 0.68) 0%, rgba(230, 0, 38, 0.34) 55%, rgba(255, 130, 40, 0.08) 100%)",
                }}
              />

              {/* Diagonal Specular Glass Sheen across Upper Pedal Surface */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 -left-8 h-24 w-24 rotate-[32deg] bg-gradient-to-b from-white/45 via-white/15 to-transparent"
              />

              {/* Top Footplate Grip Rib */}
              <div
                aria-hidden="true"
                className="relative z-10 h-[2px] w-7 bg-white/65"
              />

              {/* 3 Iconic Vertical Oval Racing Pedal Drilled Grip Holes */}
              <div
                aria-hidden="true"
                className="relative z-10 flex flex-col items-center gap-2"
              >
                {[0, 1, 2].map((slot) => (
                  <span
                    key={slot}
                    className="block rounded-full border border-white/50 bg-[#050608]/55 shadow-[inset_0_2px_4px_rgba(0,0,0,0.85)]"
                    style={{
                      width: slot === 0 ? "18px" : slot === 1 ? "15px" : "12px",
                      height: "14px",
                    }}
                  />
                ))}
              </div>

              {/* Lower Angled Heel Grip Micro-Stamp */}
              <span className="relative z-10 font-mono text-[8px] font-bold tracking-[0.18em] text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                {canRev ? (isRevHolding ? "REV" : "GAS") : "LOCK"}
              </span>
            </button>
          </div>

          <span className="mt-1.5 font-mono nfs-text-shadow text-[9px] uppercase tracking-[0.18em] text-[#9CA3AF]">
            {canRev ? "HOLD GAS" : "LOCKED"}
          </span>
        </div>
      </div>
    </aside>
  );
}
