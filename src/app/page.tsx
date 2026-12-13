"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Eye, RotateCcw } from "lucide-react";
import { EngineAudioProvider } from "@/context/EngineAudioContext";
import { COCKPIT_SCROLL_RANGE, GTR_SCROLL_SECTIONS } from "@/data/gtrData";
import HudSections from "@/components/ui/HudSections";
import HudTopBar from "@/components/ui/HudTopBar";
import Preloader from "@/components/ui/Preloader";
import SpecsModal from "@/components/ui/SpecsModal";

gsap.registerPlugin(ScrollTrigger);

const GarageCanvas = dynamic(
  () => import("@/components/canvas/GarageCanvas"),
  { ssr: false }
);

function getChapterIndexFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  if (p < 0.1) return 0; // Hero (0%)
  if (p < 0.3) return 1; // Powertrain (20%)
  if (p < 0.5) return 2; // Stance (40%)
  if (p <= COCKPIT_SCROLL_RANGE.exit + 0.02) return 3; // Cockpit POV (60%–78%)
  if (p < 0.94) return 4; // Rear Aero (88%)
  return 5; // Finale (100%)
}

function ShowcaseApp() {
  const [isPreloaderOpen, setIsPreloaderOpen] = useState(true);
  const [isShaderWarm, setIsShaderWarm] = useState(false);
  const [isFreeOrbit, setIsFreeOrbit] = useState(false);
  const [isSpecsOpen, setIsSpecsOpen] = useState(false);
  const [isInteriorView, setIsInteriorView] = useState(false);
  const [isPowertrainAutoHood, setIsPowertrainAutoHood] = useState(false);
  const [manualHoodOpen, setManualHoodOpen] = useState<boolean | null>(null);
  const [isCockpitLookAround, setIsCockpitLookAround] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  const lenisRef = useRef<Lenis | null>(null);
  const lastPercentRef = useRef(0);
  const lastChapterRef = useRef(0);

  // Initialize Lenis smooth scroll synced with GSAP ScrollTrigger & HUD telemetry
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ({ progress }) => {
      ScrollTrigger.update();

      const nextPercent = Math.round(Math.max(0, Math.min(1, progress)) * 100);
      if (nextPercent !== lastPercentRef.current) {
        lastPercentRef.current = nextPercent;
        setScrollPercent(nextPercent);
      }

      const nextChapter = getChapterIndexFromProgress(progress);
      if (nextChapter !== lastChapterRef.current) {
        lastChapterRef.current = nextChapter;
        setActiveChapterIdx(nextChapter);
      }
    });

    const raf = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(raf);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Pause Lenis scroll while Preloader, Free Orbit Mode, or Specs Modal is open
  useEffect(() => {
    const lenis = lenisRef.current;

    if (isPreloaderOpen || isFreeOrbit || isSpecsOpen) {
      lenis?.stop();
    } else {
      lenis?.start();
      ScrollTrigger.refresh();
    }
  }, [isPreloaderOpen, isFreeOrbit, isSpecsOpen]);

  // Allow Escape to exit Free Orbit Mode
  useEffect(() => {
    if (!isFreeOrbit) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFreeOrbit(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFreeOrbit]);

  const handleInteriorChange = useCallback((interior: boolean) => {
    setIsInteriorView(interior);
  }, []);

  const handlePowertrainChange = useCallback((inPowertrain: boolean) => {
    setIsPowertrainAutoHood(inPowertrain);
    setManualHoodOpen(null);
  }, []);

  const handleCockpitLookAroundChange = useCallback((active: boolean) => {
    setIsCockpitLookAround(active);
  }, []);

  const handleShaderWarm = useCallback(() => {
    setIsShaderWarm(true);
  }, []);

  const handlePreloaderEntered = useCallback(() => {
    setIsPreloaderOpen(false);
  }, []);

  const isHoodOpen = isFreeOrbit
    ? Boolean(manualHoodOpen)
    : manualHoodOpen !== null
      ? manualHoodOpen
      : isPowertrainAutoHood;

  const handleToggleHood = useCallback(() => {
    setManualHoodOpen((prev) => {
      if (isFreeOrbit) {
        return !prev;
      }
      const current = prev !== null ? prev : isPowertrainAutoHood;
      return !current;
    });
  }, [isFreeOrbit, isPowertrainAutoHood]);

  const activeSection =
    GTR_SCROLL_SECTIONS[activeChapterIdx] ?? GTR_SCROLL_SECTIONS[0];

  return (
    <div className="relative min-h-screen bg-[var(--bg-void)] text-[var(--nfs-white)]">
      {/* NFS Kinetic Preloader + Web Audio Context Unlock Gate */}
      <Preloader
        isShaderWarm={isShaderWarm}
        onEntered={handlePreloaderEntered}
      />

      {/* Fixed full-viewport Adaptive 3D WebGL Garage Canvas */}
      <GarageCanvas
        activeSectionId={activeSection.id}
        isFreeOrbit={isFreeOrbit}
        isInteriorView={isInteriorView}
        isHoodOpen={isHoodOpen}
        scrollTriggerSelector="#scroll-showcase"
        onInteriorChange={handleInteriorChange}
        onPowertrainChange={handlePowertrainChange}
        onCockpitLookAroundChange={handleCockpitLookAroundChange}
        onShaderWarm={handleShaderWarm}
      />

      {/* Frameless NFS Top Telemetry Strip + Audio Equalizer Toggle */}
      <HudTopBar
        scrollPercent={scrollPercent}
        activeChapter={activeSection.chapterName}
        isFreeOrbit={isFreeOrbit}
        isCockpitLookAround={isCockpitLookAround}
      />

      {/* 600vh Kinetic Editorial HUD Sections + Bottom-Right Ignition/Rev Dock */}
      <HudSections
        activeSectionId={activeSection.id}
        isFreeOrbit={isFreeOrbit}
        isSpecsOpen={isSpecsOpen}
        isCockpitLookAround={isCockpitLookAround}
        isHoodOpen={isHoodOpen}
        onToggleHood={handleToggleHood}
        onEnterFreeOrbit={() => setIsFreeOrbit(true)}
        onOpenSpecs={() => setIsSpecsOpen(true)}
      />

      {/* Solid Tactical Garage Telemetry / Specs Menu */}
      <SpecsModal
        isOpen={isSpecsOpen}
        onClose={() => setIsSpecsOpen(false)}
      />

      {/* Frameless Solid Tactical Controls while Free Orbit Mode is Active (44x44px+ touch targets, clears mobile Engine Dock) */}
      {isFreeOrbit && (
        <div className="fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+5.25rem)] left-4 z-30 flex flex-wrap items-center gap-2.5 sm:bottom-[max(1rem,env(safe-area-inset-bottom))] md:bottom-8 md:left-10 md:gap-3 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleHood();
            }}
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border px-3.5 py-2.5 transition-colors duration-150 sm:px-4 ${
              isHoodOpen
                ? "border-[#E60026] bg-[#E60026] text-white"
                : "border-white/50 bg-[#07080B] text-white hover:border-[#E60026] hover:bg-[#E60026]"
            }`}
            style={{ transform: "skewX(-10deg)" }}
          >
            <span
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] sm:text-xs sm:tracking-[0.16em]"
              style={{ transform: "skewX(10deg)" }}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>
                {isHoodOpen ? "[ HOOD: CLOSE ]" : "[ HOOD: OPEN ]"}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsFreeOrbit(false)}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border border-white bg-white px-3.5 py-2.5 text-[#07080B] transition-colors duration-150 hover:border-[#E60026] hover:bg-[#E60026] hover:text-white sm:px-4"
            style={{ transform: "skewX(-10deg)" }}
          >
            <span
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] sm:text-xs sm:tracking-[0.16em]"
              style={{ transform: "skewX(10deg)" }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>[ EXIT ORBIT ]</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  return (
    <EngineAudioProvider>
      <ShowcaseApp />
    </EngineAudioProvider>
  );
}
