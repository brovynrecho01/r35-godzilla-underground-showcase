"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { Eye, FileSpreadsheet, Orbit } from "lucide-react";
import {
  GTR_SCROLL_SECTIONS,
  type GtrScrollSection,
  type HudAlignment,
} from "@/data/gtrData";
import EngineControlsDock from "./EngineControlsDock";

interface HudSectionsProps {
  activeSectionId: string;
  isFreeOrbit: boolean;
  isSpecsOpen: boolean;
  isCockpitLookAround: boolean;
  isHoodOpen: boolean;
  onToggleHood: () => void;
  onEnterFreeOrbit: () => void;
  onOpenSpecs: () => void;
}

const SECTION_LAYOUT: Record<HudAlignment, string> = {
  // Mobile (<768px): compact copy anchored at bottom so upper 55%+ remains clean 3D car stage
  left: "items-end justify-start px-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] md:items-center md:px-12 md:pb-0",
  right:
    "items-end justify-start px-5 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] md:items-center md:justify-end md:px-12 md:pb-0",
  "top-left": "items-start justify-start px-5 pt-20 md:px-12 md:pt-24",
  "bottom-center":
    "items-end justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+2.25rem)] md:px-12 md:pb-14",
};

const SCRAMBLE_DIGITS = "0123456789";

function scrambleNumericString(target: string, progress: number): string {
  if (progress >= 1) return target;
  let out = "";
  for (let i = 0; i < target.length; i++) {
    const ch = target[i];
    if (ch >= "0" && ch <= "9") {
      const lockAt = (i / Math.max(1, target.length)) * 0.65 + 0.25;
      if (progress >= lockAt) {
        out += ch;
      } else {
        const idx = Math.floor((progress * 37 + i * 7) % SCRAMBLE_DIGITS.length);
        out += SCRAMBLE_DIGITS[idx];
      }
    } else {
      out += ch;
    }
  }
  return out;
}

interface KineticSectionBlockProps {
  section: GtrScrollSection;
  isActive: boolean;
  hideOverlay: boolean;
  isHoodOpen: boolean;
  onToggleHood: () => void;
  onEnterFreeOrbit: () => void;
  onOpenSpecs: () => void;
}

function KineticSectionBlock({
  section,
  isActive,
  hideOverlay,
  isHoodOpen,
  onToggleHood,
  onEnterFreeOrbit,
  onOpenSpecs,
}: KineticSectionBlockProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const subcopyRef = useRef<HTMLParagraphElement>(null);
  const metaRef = useRef<HTMLDivElement>(null);
  const telemetryRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  const isCockpit = section.alignment === "top-left";
  const isFinale = section.alignment === "bottom-center";
  const isRight = section.alignment === "right";

  // GSAP Kinetic Motion Choreography: Enter (Slash Wipe + Chromatic Glitch + Scramble) & Fast Exit
  useEffect(() => {
    const container = containerRef.current;
    const bar = barRef.current;
    const eyebrow = eyebrowRef.current;
    const headline = headlineRef.current;
    const subcopy = subcopyRef.current;
    const meta = metaRef.current;

    if (!container || !headline) return;

    timelineRef.current?.kill();

    if (isActive && !hideOverlay) {
      const tl = gsap.timeline();
      timelineRef.current = tl;

      tl.set(container, { visibility: "visible", opacity: 1 });

      // 1. Racing Bar Wipe
      if (bar) {
        tl.fromTo(
          bar,
          { scaleX: 0, transformOrigin: "left center" },
          { scaleX: 1, duration: 0.28, ease: "expo.out" },
          0
        );
      }

      // 2. Eyebrow crisp snap-in
      if (eyebrow) {
        tl.fromTo(
          eyebrow,
          { opacity: 0, x: -18 },
          { opacity: 1, x: 0, duration: 0.32, ease: "expo.out" },
          0.06
        );
      }

      // 3. Headline Slash Wipe Reveal
      tl.fromTo(
        headline,
        {
          opacity: 1,
          x: -40,
          skewX: -18,
          clipPath: "polygon(0% 0%, 0% 0%, -15% 100%, -15% 100%)",
        },
        {
          x: 0,
          skewX: -6,
          clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
          duration: 0.5,
          ease: "expo.out",
        },
        0.08
      );

      // 4. Chromatic Glitch Flash (120ms RGB split)
      tl.call(
        () => {
          headline.classList.add("nfs-glitch-flash");
        },
        undefined,
        0.54
      );
      tl.call(
        () => {
          headline.classList.remove("nfs-glitch-flash");
        },
        undefined,
        0.66
      );

      // 5. Subcopy clean slide-in
      if (subcopy) {
        tl.fromTo(
          subcopy,
          { opacity: 0, x: -20 },
          { opacity: 1, x: 0, duration: 0.38, ease: "power3.out" },
          0.22
        );
      }

      // 6. Meta / Cue / Action Buttons entry
      if (meta) {
        tl.fromTo(
          meta,
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.35, ease: "expo.out" },
          0.32
        );
      }

      // 7. Staggered Telemetry Scramble Ticker
      const stripItems = section.telemetryStrip ?? [];
      stripItems.forEach((rawText, idx) => {
        const el = telemetryRefs.current[idx];
        if (!el) return;

        const proxy = { p: 0 };
        const startAt = 0.28 + idx * 0.08;

        tl.fromTo(
          el,
          { opacity: 0, x: -12 },
          { opacity: 1, x: 0, duration: 0.24, ease: "expo.out" },
          startAt
        );

        tl.to(
          proxy,
          {
            p: 1,
            duration: 0.42,
            ease: "none",
            onUpdate: () => {
              el.textContent = scrambleNumericString(rawText, proxy.p);
            },
            onComplete: () => {
              el.textContent = rawText;
            },
          },
          startAt
        );
      });
    } else {
      const exitTl = gsap.timeline();
      timelineRef.current = exitTl;

      headline.classList.remove("nfs-glitch-flash");

      exitTl.to(
        headline,
        {
          x: 24,
          skewX: -14,
          clipPath: "polygon(100% 0%, 100% 0%, 115% 100%, 115% 100%)",
          duration: 0.22,
          ease: "power3.in",
        },
        0
      );

      exitTl.to(
        container,
        {
          opacity: 0,
          duration: 0.2,
          ease: "power2.in",
          onComplete: () => {
            gsap.set(container, { visibility: "hidden" });
          },
        },
        0.02
      );
    }

    return () => {
      timelineRef.current?.kill();
      headline.classList.remove("nfs-glitch-flash");
    };
  }, [isActive, hideOverlay, section.telemetryStrip]);

  const eyebrowParts = section.eyebrow.split("//");

  return (
    <section
      id={`section-${section.id}`}
      className={`flex h-screen min-h-screen w-full ${SECTION_LAYOUT[section.alignment]}`}
    >
      <div
        ref={containerRef}
        className={`relative transition-none ${
          isCockpit
            ? "sticky top-20 w-full max-w-[340px] md:top-24"
            : isFinale
              ? "w-full max-w-2xl text-center"
              : "w-full max-w-[360px] lg:max-w-[400px]"
        } ${
          isActive && !hideOverlay && !isCockpit
            ? "pointer-events-auto"
            : "pointer-events-none"
        }`}
        style={{
          opacity: section.id === "hero" ? 1 : 0,
          visibility: section.id === "hero" ? "visible" : "hidden",
        }}
      >
        {/* Subtle localized dark editorial vignette behind text — zero box border, zero blur */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-x-10 -inset-y-8 -z-10 ${
            isFinale
              ? "bg-[radial-gradient(ellipse_at_center,rgba(5,6,8,0.78)_0%,rgba(5,6,8,0)_72%)]"
              : isRight
                ? "bg-[radial-gradient(ellipse_at_right,rgba(5,6,8,0.75)_0%,rgba(5,6,8,0)_75%)]"
                : "bg-[radial-gradient(ellipse_at_left,rgba(5,6,8,0.75)_0%,rgba(5,6,8,0)_75%)]"
          }`}
        />

        {/* Eyebrow with Racing Bar Wipe & Solid Red Slash */}
        <div
          className={`mb-2.5 flex items-center gap-3 ${
            isFinale ? "justify-center" : ""
          }`}
        >
          <span
            ref={barRef}
            aria-hidden="true"
            className="nfs-skew-block inline-block h-[3px] w-8 shrink-0 bg-[#E60026]"
          />
          <p
            ref={eyebrowRef}
            className="font-subhead nfs-text-shadow text-[11px] font-bold uppercase tracking-[0.18em] text-[#9CA3AF] sm:text-xs"
          >
            {eyebrowParts.length > 1 ? (
              <>
                <span className="text-white">{eyebrowParts[0].trim()}</span>{" "}
                <span className="text-[#E60026]">{"//"}</span>{" "}
                <span>{eyebrowParts.slice(1).join("//").trim()}</span>
              </>
            ) : (
              section.eyebrow
            )}
          </p>
        </div>

        {/* Frameless Need for Speed Display Headline */}
        <h2
          ref={headlineRef}
          className={`nfs-headline text-white ${
            isCockpit
              ? "text-2xl sm:text-3xl md:text-4xl"
              : isFinale
                ? "text-3xl sm:text-5xl md:text-6xl"
                : "text-3xl sm:text-5xl lg:text-[54px]"
          }`}
        >
          {section.headline}
        </h2>

        {/* Frameless High-Contrast Subcopy */}
        {section.subcopy && (
          <p
            ref={subcopyRef}
            className={`nfs-text-shadow mt-2.5 font-sans leading-relaxed text-[#D1D5DB] md:mt-3.5 ${
              isCockpit
                ? "text-xs sm:text-[13px]"
                : "text-xs sm:text-sm md:text-[15px]"
            } ${isFinale ? "mx-auto max-w-xl" : ""}`}
          >
            {section.subcopy}
          </p>
        )}

        {/* Telemetry Strip — Share Tech Mono Tabular Scramble */}
        {section.telemetryStrip && section.telemetryStrip.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-white/20 pt-2.5 md:mt-5 md:gap-x-4 md:gap-y-2 md:pt-3.5">
            {section.telemetryStrip.map((item, idx) => (
              <div key={item} className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="nfs-skew-block inline-block h-3 w-[3px] bg-[#E60026]"
                />
                <span
                  ref={(el) => {
                    telemetryRefs.current[idx] = el;
                  }}
                  className="font-mono nfs-text-shadow text-[11px] uppercase tabular-nums tracking-[0.12em] text-white sm:text-xs md:text-[13px]"
                >
                  {item}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Action Controls (44x44px+ Mobile Touch Targets) */}
        <div ref={metaRef}>
          {section.id === "powertrain" && (
            <div className="mt-4 md:mt-5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleHood();
                }}
                className={`nfs-skew-block group inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center border px-4 py-2.5 transition-colors duration-150 ${
                  isHoodOpen
                    ? "border-[#E60026] bg-[#E60026] text-white"
                    : "border-white/50 bg-[#07080B] text-white hover:border-[#E60026] hover:bg-[#E60026]"
                }`}
              >
                <span className="nfs-unskew inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em]">
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    {isHoodOpen ? "[ HOOD: CLOSE ]" : "[ HOOD: OPEN ]"}
                  </span>
                </span>
              </button>
            </div>
          )}

          {isFinale && (
            <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row md:mt-6 md:gap-3.5">
              <button
                type="button"
                onClick={onEnterFreeOrbit}
                className="nfs-skew-block group flex min-h-[44px] min-w-[44px] w-full cursor-pointer items-center justify-center border border-[#E60026] bg-[#E60026] px-6 py-3 text-white transition-all duration-150 hover:bg-white hover:text-[#07080B] sm:w-auto"
              >
                <span className="nfs-unskew inline-flex items-center gap-2.5 font-subhead text-xs font-bold uppercase tracking-[0.2em]">
                  <Orbit className="h-4 w-4 transition-transform duration-300 group-hover:rotate-90" />
                  <span>[ 360° ORBIT ]</span>
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenSpecs}
                className="nfs-skew-block flex min-h-[44px] min-w-[44px] w-full cursor-pointer items-center justify-center border border-white/60 bg-[#07080B] px-6 py-3 text-white transition-all duration-150 hover:border-[#E60026] hover:bg-[#E60026] sm:w-auto"
              >
                <span className="nfs-unskew inline-flex items-center gap-2.5 font-subhead text-xs font-bold uppercase tracking-[0.2em]">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>[ FULL SPEC SHEET ]</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function HudSections({
  activeSectionId,
  isFreeOrbit,
  isSpecsOpen,
  isCockpitLookAround,
  isHoodOpen,
  onToggleHood,
  onEnterFreeOrbit,
  onOpenSpecs,
}: HudSectionsProps) {
  const hideOverlay = isFreeOrbit || isSpecsOpen;

  const showEngineDock =
    !isSpecsOpen &&
    (activeSectionId === "powertrain" ||
      activeSectionId === "cockpit" ||
      activeSectionId === "aero" ||
      isCockpitLookAround ||
      isFreeOrbit);

  const allowKeyboardRev =
    activeSectionId === "cockpit" ||
    activeSectionId === "aero" ||
    isCockpitLookAround ||
    isFreeOrbit;

  return (
    <>
      <main
        id="scroll-showcase"
        className={`relative z-10 h-[600vh] pointer-events-none transition-opacity duration-300 ${
          hideOverlay ? "opacity-0" : "opacity-100"
        }`}
      >
        {GTR_SCROLL_SECTIONS.map((section) => {
          const isActive =
            activeSectionId === section.id ||
            (section.id === "cockpit" && isCockpitLookAround);

          return (
            <KineticSectionBlock
              key={section.id}
              section={section}
              isActive={isActive}
              hideOverlay={hideOverlay}
              isHoodOpen={isHoodOpen}
              onToggleHood={onToggleHood}
              onEnterFreeOrbit={onEnterFreeOrbit}
              onOpenSpecs={onOpenSpecs}
            />
          );
        })}
      </main>

      {/* Custom 3D Hardware Controls: Aventador Flip-Cover Ignition & White Glassmorphism Racing Pedal */}
      <EngineControlsDock
        visible={showEngineDock}
        allowKeyboardRev={allowKeyboardRev}
      />
    </>
  );
}
