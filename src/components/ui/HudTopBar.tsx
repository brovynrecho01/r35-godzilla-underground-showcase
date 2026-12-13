"use client";

import { useEffect, useRef } from "react";
import { useEngineAudio } from "@/context/EngineAudioContext";

interface HudTopBarProps {
  scrollPercent: number;
  activeChapter: string;
  isFreeOrbit: boolean;
  isCockpitLookAround?: boolean;
}

export default function HudTopBar({
  scrollPercent,
  activeChapter,
  isFreeOrbit,
  isCockpitLookAround = false,
}: HudTopBarProps) {
  const { isAudioMuted, toggleMute, telemetryRef } = useEngineAudio();
  const eqBarRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Animate 3 thin vertical equalizer bars directly via RAF (zero React re-renders)
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const bars = telemetryRef.current.eqBars;
      for (let i = 0; i < 3; i++) {
        const el = eqBarRefs.current[i];
        if (!el) continue;
        const level = isAudioMuted
          ? 0.16
          : Math.max(0.2, Math.min(1, 0.2 + bars[i] * 0.85));
        el.style.transform = `scaleY(${level.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isAudioMuted, telemetryRef]);

  const clamped = Math.max(0, Math.min(100, Math.round(scrollPercent)));
  const formattedPercent = `${String(clamped).padStart(2, "0")}%`;

  const camMode = isFreeOrbit
    ? { label: "CAM // 360° ORBIT", accent: "bg-[#E60026] text-white" }
    : isCockpitLookAround
      ? { label: "CAM // COCKPIT", accent: "bg-[#E60026] text-white" }
      : { label: "CAM // LOCKED", accent: "bg-white text-[#07080B]" };

  return (
    <header className="fixed inset-x-0 top-0 z-30 flex items-start justify-between bg-gradient-to-b from-[#050608]/85 via-[#050608]/30 to-transparent px-5 pt-5 pb-8 md:px-10 md:pt-6 pointer-events-none">
      {/* Left: Frameless NISSAN // GT-R NISMO R35 Racing Identity */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="nfs-skew-block inline-block h-4 w-2 bg-[#E60026]"
          />
          <span className="font-subhead nfs-text-shadow text-xs font-bold uppercase tracking-[0.22em] text-white sm:text-sm">
            NISSAN <span className="text-[#E60026]">{"//"}</span> GT-R NISMO R35
          </span>
        </div>
        <div className="h-[1px] w-44 bg-gradient-to-r from-[#E60026] via-white/35 to-transparent" />
      </div>

      {/* Right: Audio Toggle + Live 3-Bar Equalizer + Scroll Progress + Chapter + Camera Mode */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Minimalist Zero-Glass Audio Toggle with 3-Bar Live Equalizer (44px+ touch target) */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            void toggleMute();
          }}
          className={`pointer-events-auto flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-2.5 border px-3.5 py-2 transition-colors duration-150 ${
            isAudioMuted
              ? "border-white/35 bg-[#07080B] text-[#9CA3AF] hover:border-white hover:text-white"
              : "border-[#E60026] bg-[#07080B] text-white hover:bg-[#E60026]"
          }`}
          style={{ transform: "skewX(-10deg)" }}
        >
          <span
            className="inline-flex items-center gap-2"
            style={{ transform: "skewX(10deg)" }}
          >
            {/* 3 Vertical Thin Equalizer Bars */}
            <span
              aria-hidden="true"
              className="inline-flex h-3 items-end gap-[2px]"
            >
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  ref={(el) => {
                    eqBarRefs.current[idx] = el;
                  }}
                  className={`inline-block h-full w-[2px] origin-bottom ${
                    isAudioMuted ? "bg-[#9CA3AF]/60" : "bg-[#E60026]"
                  }`}
                  style={{ transform: "scaleY(0.2)" }}
                />
              ))}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em]">
              {isAudioMuted ? "[ AUDIO: MUTE ]" : "[ AUDIO: ON ]"}
            </span>
          </span>
        </button>

        <span
          aria-hidden="true"
          className="hidden font-subhead text-xs font-bold text-[#E60026] sm:inline"
        >
          {"//"}
        </span>

        {/* Skewed Solid Progress Bar + Tabular Share Tech Mono Percentage */}
        <div className="hidden items-center gap-2.5 sm:flex">
          <div className="nfs-skew-block hidden h-[5px] w-16 bg-white/15 xl:block">
            <div
              className="h-full bg-[#E60026] transition-[width] duration-150 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <span className="font-mono nfs-text-shadow text-sm tabular-nums tracking-[0.12em] text-white">
            {formattedPercent}
          </span>
        </div>

        <span
          aria-hidden="true"
          className="hidden font-subhead text-xs font-bold text-[#E60026] lg:inline"
        >
          {"//"}
        </span>

        {/* Active Chapter Name */}
        <span className="font-subhead nfs-text-shadow hidden text-xs font-semibold uppercase tracking-[0.18em] text-[#9CA3AF] lg:inline">
          {activeChapter}
        </span>

        <span
          aria-hidden="true"
          className="hidden font-subhead text-xs font-bold text-[#E60026] md:inline"
        >
          {"//"}
        </span>

        {/* Sharp Solid Skewed Camera Mode Tag (Zero Glass, Zero Rounded Pill) */}
        <div
          className={`hidden px-3 py-1 md:block ${camMode.accent}`}
          style={{ transform: "skewX(-10deg)" }}
        >
          <span
            className="block font-mono text-[11px] uppercase tracking-[0.16em]"
            style={{ transform: "skewX(10deg)" }}
          >
            {camMode.label}
          </span>
        </div>
      </div>
    </header>
  );
}
