"use client";

import {
  createContext,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type EngineAudioState,
  gtrAudioEngine,
} from "@/audio/gtrAudioEngine";

export interface LiveEngineTelemetry {
  rpm: number;
  boostBar: number;
  throttlePressure: number;
  audioEnergy: number;
  revElapsed: number;
  revDuration: number;
  isRevHolding: boolean;
  eqBars: [number, number, number];
}

interface EngineAudioContextValue {
  isAudioMuted: boolean;
  engineState: EngineAudioState;
  isRevHolding: boolean;
  telemetryRef: MutableRefObject<LiveEngineTelemetry>;
  initAndUnlock: (startMuted?: boolean) => Promise<void>;
  toggleMute: () => Promise<void>;
  startEngine: () => Promise<void>;
  stopEngine: () => void;
  toggleEngine: () => Promise<void>;
  startRevHold: () => Promise<void>;
  stopRevHold: () => void;
  setInteriorAcoustic: (isInterior: boolean) => void;
}

const EngineAudioContext = createContext<EngineAudioContextValue | null>(null);

export function EngineAudioProvider({ children }: { children: ReactNode }) {
  const [isAudioMuted, setIsAudioMuted] = useState(true);
  const [engineState, setEngineState] = useState<EngineAudioState>("OFF");
  const [isRevHolding, setIsRevHolding] = useState(false);

  // 60 FPS mutable telemetry ref — read inside R3F useFrame & HUD RAF loops with zero React re-renders
  const telemetryRef = useRef<LiveEngineTelemetry>({
    rpm: 0,
    boostBar: 0,
    throttlePressure: 0,
    audioEnergy: 0,
    revElapsed: 0,
    revDuration: 7.4,
    isRevHolding: false,
    eqBars: [0, 0, 0],
  });

  useEffect(() => {
    const unsubState = gtrAudioEngine.subscribeState((nextState) => {
      setEngineState(nextState);
    });
    const unsubHold = gtrAudioEngine.subscribeRevHold((holding) => {
      setIsRevHolding(holding);
      telemetryRef.current.isRevHolding = holding;
    });
    return () => {
      unsubState();
      unsubHold();
    };
  }, []);

  const initAndUnlock = useCallback(async (startMuted = false) => {
    setIsAudioMuted(startMuted);
    await gtrAudioEngine.initAndUnlock(startMuted);
  }, []);

  const toggleMute = useCallback(async () => {
    const nextMuted = !gtrAudioEngine.getMuted();
    setIsAudioMuted(nextMuted);
    await gtrAudioEngine.setMuted(nextMuted);
  }, []);

  const startEngine = useCallback(async () => {
    setIsAudioMuted(false);
    await gtrAudioEngine.startEngine();
  }, []);

  const stopEngine = useCallback(() => {
    gtrAudioEngine.stopEngine();
  }, []);

  const toggleEngine = useCallback(async () => {
    if (gtrAudioEngine.getState() === "OFF") {
      setIsAudioMuted(false);
      await gtrAudioEngine.startEngine();
    } else {
      gtrAudioEngine.stopEngine();
    }
  }, []);

  const startRevHold = useCallback(async () => {
    const state = gtrAudioEngine.getState();
    if (state !== "IDLE" && state !== "REVVING") return;
    await gtrAudioEngine.startRevHold();
  }, []);

  const stopRevHold = useCallback(() => {
    gtrAudioEngine.stopRevHold();
  }, []);

  const setInteriorAcoustic = useCallback((isInterior: boolean) => {
    gtrAudioEngine.setInteriorAcoustic(isInterior);
  }, []);

  return (
    <EngineAudioContext.Provider
      value={{
        isAudioMuted,
        engineState,
        isRevHolding,
        telemetryRef,
        initAndUnlock,
        toggleMute,
        startEngine,
        stopEngine,
        toggleEngine,
        startRevHold,
        stopRevHold,
        setInteriorAcoustic,
      }}
    >
      {children}
    </EngineAudioContext.Provider>
  );
}

export function useEngineAudio(): EngineAudioContextValue {
  const ctx = useContext(EngineAudioContext);
  if (!ctx) {
    throw new Error("useEngineAudio must be used within an EngineAudioProvider");
  }
  return ctx;
}
