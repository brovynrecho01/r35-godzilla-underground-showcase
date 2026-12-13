"use client";

import { useCallback, useMemo, useState } from "react";

export type PerformanceTier = "HIGH" | "MEDIUM" | "LOW";

export interface PerformanceProfile {
  tier: PerformanceTier;
  dpr: [number, number];
  reflectorResolution: number;
  useReflectorFloor: boolean;
  shadowMapSize: number;
  enableRealtimeShadows: boolean;
  enableBloom: boolean;
  flameSparkCount: number;
  flameQuality: number;
  sparklesPrimary: number;
  sparklesSecondary: number;
}

const TIER_PROFILES: Record<PerformanceTier, PerformanceProfile> = {
  HIGH: {
    tier: "HIGH",
    dpr: [1, 1.5],
    reflectorResolution: 512,
    useReflectorFloor: true,
    shadowMapSize: 1024,
    enableRealtimeShadows: true,
    enableBloom: true,
    flameSparkCount: 60,
    flameQuality: 1.0,
    sparklesPrimary: 85,
    sparklesSecondary: 45,
  },
  MEDIUM: {
    tier: "MEDIUM",
    dpr: [1, 1.25],
    reflectorResolution: 384,
    useReflectorFloor: true,
    shadowMapSize: 1024,
    enableRealtimeShadows: true,
    enableBloom: true,
    flameSparkCount: 35,
    flameQuality: 1.0,
    sparklesPrimary: 45,
    sparklesSecondary: 20,
  },
  LOW: {
    tier: "LOW",
    dpr: [1, 1],
    reflectorResolution: 0,
    useReflectorFloor: false,
    shadowMapSize: 0,
    enableRealtimeShadows: false,
    enableBloom: false,
    flameSparkCount: 20,
    flameQuality: 0.0,
    sparklesPrimary: 18,
    sparklesSecondary: 0,
  },
};

function detectInitialTier(): PerformanceTier {
  if (typeof window === "undefined") return "MEDIUM";

  const width = window.innerWidth;
  const dpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency || 4;
  const isTouch =
    window.matchMedia("(pointer: coarse)").matches ||
    navigator.maxTouchPoints > 0;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // Mobile phones or low-core power-saving devices -> LOW tier
  if (reducedMotion || (isTouch && width < 768) || cores <= 2) {
    return "LOW";
  }

  // Tablets, compact laptops, or high-DPR touch devices -> MEDIUM tier
  if (isTouch || width < 1200 || cores <= 4 || (width < 1440 && dpr > 2)) {
    return "MEDIUM";
  }

  return "HIGH";
}

/**
 * Adaptive GPU & Mobile Performance Profile Hook:
 * - Detects hardware capabilities on mount (`HIGH` | `MEDIUM` | `LOW`)
 * - Exposes `downgradeTier` for `@react-three/drei`'s `<PerformanceMonitor>` when FPS drops below 40
 */
export function usePerformanceTier(): {
  tier: PerformanceTier;
  profile: PerformanceProfile;
  downgradeTier: () => void;
} {
  const [tier, setTier] = useState<PerformanceTier>(detectInitialTier);

  const downgradeTier = useCallback(() => {
    setTier((prev) => {
      if (prev === "HIGH") return "MEDIUM";
      if (prev === "MEDIUM") return "LOW";
      return "LOW";
    });
  }, []);

  const profile = useMemo(() => TIER_PROFILES[tier], [tier]);

  return { tier, profile, downgradeTier };
}
