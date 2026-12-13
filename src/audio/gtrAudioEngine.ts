"use client";

export type EngineAudioState = "OFF" | "STARTING" | "IDLE" | "REVVING";

type AudioStateListener = (state: EngineAudioState) => void;
type RevHoldListener = (isHolding: boolean) => void;
export type ExhaustPopListener = (pipeIndex: number, intensity: number) => void;

const AUDIO_PATHS = {
  start: "/audio/gtr-start.mp3",
  idle: "/audio/gtr-idle-loop.mp3",
  rev: "/audio/gtr-rev-burst.mp3",
  ambience: "/audio/garage-ambience.mp3",
} as const;

const EXTERIOR_CUTOFF_HZ = 18000;
const INTERIOR_CUTOFF_HZ = 2200;
const AMBIENCE_GAIN = 0.22;
const START_GAIN = 0.9;
const IDLE_GAIN = 0.75;
const IDLE_HOLD_DUCK_GAIN = 0.12;
const REV_GAIN = 1.0;
const REV_ATTACK_SEC = 0.08;
const REV_RELEASE_SEC = 0.22;
const CROSSFADE_SEC = 0.8;
const STOP_FADE_SEC = 0.35;

/**
 * Creates a warm asymmetric soft-clipping WaveShaper curve for organic exhaust pop grit.
 */
function createPopDistortionCurve(amount = 28): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/**
 * Generates a short procedural concrete-garage impulse response (0.42s) for subtle pop reverb.
 */
function createGarageReverbImpulse(ctx: AudioContext): AudioBuffer {
  const duration = 0.42;
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 3.2);
      data[i] = (Math.random() * 2 - 1) * decay;
    }
  }
  return impulse;
}

/**
 * Pure Web Audio API VR38DETT Engine Sound Synthesizer & Mixer Singleton:
 * - Zero HTML <audio> tags (gapless AudioBuffer looping & zero-latency triggers)
 * - Seamless 0.8s cold-start -> idle crossfade
 * - Hold-to-Rev seamless high-RPM loop (15%–62% slice of gtr-rev-burst.mp3, 0.08s attack, 0.22s release)
 * - Blended procedural exhaust pop/backfire synth (140ms–340ms while holding) with 1:1 onExhaustPop callback
 * - Real-time lowpass BiquadFilterNode acoustic shift (2200 Hz cabin vs 18000 Hz garage)
 */
class GtrAudioEngine {
  private static instance: GtrAudioEngine | null = null;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private lowpassFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  // Procedural exhaust pop synth assets (built once per AudioContext)
  private noiseBuffer: AudioBuffer | null = null;
  private popDriveCurve: Float32Array<ArrayBuffer> | null = null;
  private popReverbConvolver: ConvolverNode | null = null;
  private popReverbSend: GainNode | null = null;

  private buffers: Partial<Record<keyof typeof AUDIO_PATHS, AudioBuffer>> = {};
  private loadPromise: Promise<void> | null = null;

  private ambienceSource: AudioBufferSourceNode | null = null;
  private startSource: AudioBufferSourceNode | null = null;
  private startGainNode: GainNode | null = null;
  private idleSource: AudioBufferSourceNode | null = null;
  private idleGainNode: GainNode | null = null;
  private revSource: AudioBufferSourceNode | null = null;
  private revGainNode: GainNode | null = null;

  private state: EngineAudioState = "OFF";
  private isMuted = true;
  private isInterior = false;
  private isRevHolding = false;

  private stateListeners = new Set<AudioStateListener>();
  private revHoldListeners = new Set<RevHoldListener>();
  private exhaustPopListeners = new Set<ExhaustPopListener>();

  private startTransitionTimer: ReturnType<typeof setTimeout> | null = null;
  private revReleaseCleanupTimer: ReturnType<typeof setTimeout> | null = null;
  private popSchedulerTimer: ReturnType<typeof setTimeout> | null = null;
  private stopCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  private engineStartTimestampSec = 0;
  private revStartTimestampSec = 0;
  private revDurationSec = 7.4;
  private lastPopPipe = -1;

  private constructor() {}

  public static getInstance(): GtrAudioEngine {
    if (!GtrAudioEngine.instance) {
      GtrAudioEngine.instance = new GtrAudioEngine();
    }
    return GtrAudioEngine.instance;
  }

  public subscribeState(listener: AudioStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public subscribeRevHold(listener: RevHoldListener): () => void {
    this.revHoldListeners.add(listener);
    return () => {
      this.revHoldListeners.delete(listener);
    };
  }

  public subscribeExhaustPop(listener: ExhaustPopListener): () => void {
    this.exhaustPopListeners.add(listener);
    return () => {
      this.exhaustPopListeners.delete(listener);
    };
  }

  private setState(next: EngineAudioState): void {
    if (this.state === next) return;
    this.state = next;
    this.stateListeners.forEach((cb) => cb(next));
  }

  private setRevHolding(next: boolean): void {
    if (this.isRevHolding === next) return;
    this.isRevHolding = next;
    this.revHoldListeners.forEach((cb) => cb(next));
  }

  private emitExhaustPop(pipeIndex: number, intensity: number): void {
    this.exhaustPopListeners.forEach((cb) => cb(pipeIndex, intensity));
  }

  public getState(): EngineAudioState {
    return this.state;
  }

  public getIsRevHolding(): boolean {
    return this.isRevHolding;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public getTimingInfo(): {
    startElapsed: number;
    revElapsed: number;
    revDuration: number;
  } {
    const now = this.ctx ? this.ctx.currentTime : 0;
    return {
      startElapsed:
        this.state === "STARTING"
          ? Math.max(0, now - this.engineStartTimestampSec)
          : 0,
      revElapsed:
        this.isRevHolding
          ? Math.max(0, now - this.revStartTimestampSec)
          : 0,
      revDuration: this.revDurationSec,
    };
  }

  /**
   * Initializes AudioContext (complying with Browser Autoplay Policy) and preloads/decodes all 4 MP3s.
   */
  public async ensureReady(): Promise<void> {
    if (typeof window === "undefined") return;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.isMuted ? 0 : 1;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Garage ambience path (bypasses engine lowpass so concrete room hum stays spacious)
      const ambGain = ctx.createGain();
      ambGain.gain.value = AMBIENCE_GAIN;
      ambGain.connect(master);
      this.ambienceGain = ambGain;

      // Engine bus -> BiquadFilterNode (lowpass) -> AnalyserNode -> masterGain
      const engineBus = ctx.createGain();
      engineBus.gain.value = 1.0;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = this.isInterior
        ? INTERIOR_CUTOFF_HZ
        : EXTERIOR_CUTOFF_HZ;
      filter.Q.value = 0.85;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      engineBus.connect(filter);
      filter.connect(analyser);
      analyser.connect(master);

      // Subtle procedural concrete-garage reverb send for exhaust backfire pops
      const convolver = ctx.createConvolver();
      convolver.buffer = createGarageReverbImpulse(ctx);
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.26;
      reverbSend.connect(convolver);
      convolver.connect(engineBus);

      // Pre-build 0.35s white noise buffer for zero-allocation pop synthesis
      const noiseLen = Math.floor(ctx.sampleRate * 0.35);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const noiseData = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        noiseData[i] = Math.random() * 2 - 1;
      }

      this.engineBus = engineBus;
      this.lowpassFilter = filter;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.noiseBuffer = noiseBuf;
      this.popDriveCurve = createPopDistortionCurve(30);
      this.popReverbConvolver = convolver;
      this.popReverbSend = reverbSend;
    }

    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    if (!this.loadPromise) {
      const ctx = this.ctx;
      this.loadPromise = Promise.all(
        (Object.keys(AUDIO_PATHS) as Array<keyof typeof AUDIO_PATHS>).map(
          async (key) => {
            const res = await fetch(AUDIO_PATHS[key]);
            if (!res.ok) {
              throw new Error(`Failed to fetch audio asset: ${AUDIO_PATHS[key]}`);
            }
            const arrayBuf = await res.arrayBuffer();
            this.buffers[key] = await ctx.decodeAudioData(arrayBuf);
          }
        )
      ).then(() => undefined);
    }

    await this.loadPromise;
    this.ensureAmbienceRunning();
  }

  private ensureAmbienceRunning(): void {
    if (!this.ctx || !this.ambienceGain || !this.buffers.ambience) return;
    if (this.ambienceSource) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.ambience;
    src.loop = true;
    src.connect(this.ambienceGain);
    src.start(0);
    this.ambienceSource = src;
  }

  public async setMuted(muted: boolean): Promise<void> {
    this.isMuted = muted;

    if (!muted) {
      await this.ensureReady();
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.08);
    }
  }

  /**
   * Unlocks Web AudioContext from the Preloader user gesture, preloads all 4 MP3 buffers,
   * and starts looping garage-ambience.mp3 smoothly (respecting Browser Autoplay Policy).
   */
  public async initAndUnlock(startMuted = false): Promise<void> {
    this.isMuted = startMuted;
    await this.ensureReady();

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(
        startMuted ? 0 : 1,
        now + 0.12
      );
    }
  }

  public setInteriorAcoustic(isInterior: boolean): void {
    this.isInterior = isInterior;
    if (!this.ctx || !this.lowpassFilter) return;

    const now = this.ctx.currentTime;
    const targetHz = isInterior ? INTERIOR_CUTOFF_HZ : EXTERIOR_CUTOFF_HZ;
    this.lowpassFilter.frequency.cancelScheduledValues(now);
    this.lowpassFilter.frequency.setValueAtTime(
      this.lowpassFilter.frequency.value,
      now
    );
    this.lowpassFilter.frequency.exponentialRampToValueAtTime(
      targetHz,
      now + 0.25
    );
  }

  private clearPopScheduler(): void {
    if (this.popSchedulerTimer) {
      clearTimeout(this.popSchedulerTimer);
      this.popSchedulerTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPopScheduler();
    if (this.startTransitionTimer) {
      clearTimeout(this.startTransitionTimer);
      this.startTransitionTimer = null;
    }
    if (this.revReleaseCleanupTimer) {
      clearTimeout(this.revReleaseCleanupTimer);
      this.revReleaseCleanupTimer = null;
    }
    if (this.stopCleanupTimer) {
      clearTimeout(this.stopCleanupTimer);
      this.stopCleanupTimer = null;
    }
  }

  private safeStopSource(src: AudioBufferSourceNode | null): void {
    if (!src) return;
    try {
      src.stop();
    } catch {
      // Already stopped
    }
    try {
      src.disconnect();
    } catch {
      // Already disconnected
    }
  }

  /**
   * Starts the VR38DETT cold-start bark and crossfades seamlessly into the idle loop 0.8s before end.
   */
  public async startEngine(): Promise<void> {
    if (this.state !== "OFF") return;

    if (this.isMuted) {
      this.isMuted = false;
    }
    await this.ensureReady();
    if (!this.ctx || !this.engineBus || !this.masterGain) return;

    const startBuf = this.buffers.start;
    const idleBuf = this.buffers.idle;
    if (!startBuf || !idleBuf) return;

    this.clearTimers();

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(1.0, now + 0.05);

    // 1. Play gtr-start.mp3 at gain 0.9
    const startSrc = this.ctx.createBufferSource();
    startSrc.buffer = startBuf;
    const startGain = this.ctx.createGain();
    startGain.gain.setValueAtTime(START_GAIN, now);
    startSrc.connect(startGain);
    startGain.connect(this.engineBus);

    // 2. Schedule gtr-idle-loop.mp3 to crossfade in 0.8s before start clip ends
    const crossfadeStart = now + Math.max(0.25, startBuf.duration - CROSSFADE_SEC);
    const crossfadeEnd = crossfadeStart + CROSSFADE_SEC;

    startGain.gain.setValueAtTime(START_GAIN, crossfadeStart);
    startGain.gain.linearRampToValueAtTime(0.0, crossfadeEnd);

    const idleSrc = this.ctx.createBufferSource();
    idleSrc.buffer = idleBuf;
    idleSrc.loop = true;
    const idleGain = this.ctx.createGain();
    idleGain.gain.setValueAtTime(0.0, crossfadeStart);
    idleGain.gain.linearRampToValueAtTime(IDLE_GAIN, crossfadeEnd);
    idleSrc.connect(idleGain);
    idleGain.connect(this.engineBus);

    startSrc.start(now);
    idleSrc.start(crossfadeStart);

    this.startSource = startSrc;
    this.startGainNode = startGain;
    this.idleSource = idleSrc;
    this.idleGainNode = idleGain;
    this.engineStartTimestampSec = now;
    this.setState("STARTING");

    const msUntilIdle = Math.max(400, (crossfadeEnd - now) * 1000);
    this.startTransitionTimer = setTimeout(() => {
      this.safeStopSource(this.startSource);
      this.startSource = null;
      this.startGainNode = null;
      if (this.state === "STARTING") {
        this.setState("IDLE");
      }
    }, msUntilIdle);
  }

  /**
   * Quick 0.35s fade-out of active engine loops and shuts down the VR38DETT.
   */
  public stopEngine(): void {
    if (this.state === "OFF") return;
    this.clearTimers();
    this.setRevHolding(false);

    if (!this.ctx) {
      this.setState("OFF");
      return;
    }

    const now = this.ctx.currentTime;
    const fadeNodes = [this.startGainNode, this.idleGainNode, this.revGainNode];
    for (const node of fadeNodes) {
      if (!node) continue;
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(node.gain.value, now);
      node.gain.linearRampToValueAtTime(0.0, now + STOP_FADE_SEC);
    }

    const s1 = this.startSource;
    const s2 = this.idleSource;
    const s3 = this.revSource;

    this.startSource = null;
    this.startGainNode = null;
    this.idleSource = null;
    this.idleGainNode = null;
    this.revSource = null;
    this.revGainNode = null;

    this.setState("OFF");

    this.stopCleanupTimer = setTimeout(() => {
      this.safeStopSource(s1);
      this.safeStopSource(s2);
      this.safeStopSource(s3);
    }, STOP_FADE_SEC * 1000 + 60);
  }

  /**
   * Synthesizes a single organic racing exhaust backfire pop into engineBus:
   * - Bandpass-filtered white-noise crack (650–1400 Hz)
   * - Punchy low-end sine thump drop (120 Hz -> 38 Hz)
   * - Soft WaveShaper drive + subtle garage reverb send
   * Emits 1:1 `onExhaustPop(pipeIndex, intensity)` callback for ExhaustFlames.tsx.
   */
  private triggerExhaustPop(): void {
    if (!this.isRevHolding || !this.ctx || !this.engineBus || !this.noiseBuffer) {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const intensity = 0.72 + Math.random() * 0.28;

    // Pick a random quad exhaust pipe avoiding immediate back-to-back repeats
    let pipeIndex = Math.floor(Math.random() * 4);
    if (pipeIndex === this.lastPopPipe) {
      pipeIndex = (pipeIndex + 1 + Math.floor(Math.random() * 2)) % 4;
    }
    this.lastPopPipe = pipeIndex;

    // 1. Short white-noise crack through bandpass filter (650 – 1400 Hz)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.setValueAtTime(650 + Math.random() * 750, now);
    bandpass.Q.setValueAtTime(1.6 + Math.random() * 1.4, now);

    const noiseGain = ctx.createGain();
    const crackDur = 0.055 + Math.random() * 0.05;
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.62 * intensity, now + 0.006);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + crackDur);

    noiseSrc.connect(bandpass);
    bandpass.connect(noiseGain);

    // 2. Punchy low-end sine drop (120 Hz -> 38 Hz) for exhaust chest-thump
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115 + Math.random() * 18, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.085);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.007);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(oscGain);

    // 3. Mild WaveShaper distortion + blend into engineBus & subtle garage reverb
    const shaper = ctx.createWaveShaper();
    if (this.popDriveCurve) {
      shaper.curve = this.popDriveCurve;
    }
    shaper.oversample = "2x";

    const popOutGain = ctx.createGain();
    popOutGain.gain.value = 0.72;

    noiseGain.connect(shaper);
    oscGain.connect(shaper);
    shaper.connect(popOutGain);
    popOutGain.connect(this.engineBus);
    if (this.popReverbSend) {
      popOutGain.connect(this.popReverbSend);
    }

    noiseSrc.start(now, Math.random() * 0.12, crackDur + 0.02);
    osc.start(now);
    osc.stop(now + 0.11);

    // Emit 1:1 visual flame pop impulse
    this.emitExhaustPop(pipeIndex, intensity);
  }

  /**
   * Tight randomized exhaust pop scheduler (140ms – 340ms) active ONLY while rev hold is pressed.
   */
  private scheduleNextExhaustPop(initialDelayMs?: number): void {
    this.clearPopScheduler();
    if (!this.isRevHolding) return;

    const delayMs = initialDelayMs ?? 140 + Math.random() * 200; // 140ms – 340ms
    this.popSchedulerTimer = setTimeout(() => {
      if (!this.isRevHolding) return;
      this.triggerExhaustPop();
      this.scheduleNextExhaustPop();
    }, delayMs);
  }

  /**
   * Starts seamless Hold-to-Rev loop (15%–62% peak high-RPM slice of gtr-rev-burst.mp3)
   * with 0.08s attack, ducks idle loop to 0.12, and launches the blended exhaust pop synth.
   * Active ONLY when engine is already running (`IDLE` or `REVVING`).
   */
  public async startRevHold(): Promise<void> {
    if (this.state !== "IDLE" && this.state !== "REVVING") return;
    if (this.isRevHolding) return;

    this.setRevHolding(true);

    await this.ensureReady();
    // Guard in case user already released pedal while AudioContext was resuming
    if (!this.isRevHolding || !this.ctx || !this.engineBus || !this.buffers.rev) {
      return;
    }
    if (this.state !== "IDLE" && this.state !== "REVVING") {
      this.setRevHolding(false);
      return;
    }

    const revBuf = this.buffers.rev;
    const now = this.ctx.currentTime;

    if (this.revReleaseCleanupTimer) {
      clearTimeout(this.revReleaseCleanupTimer);
      this.revReleaseCleanupTimer = null;
    }

    // Smoothly stop any residual fading rev source
    if (this.revSource && this.revGainNode) {
      const oldSrc = this.revSource;
      const oldGain = this.revGainNode;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0, now + 0.05);
      setTimeout(() => this.safeStopSource(oldSrc), 70);
    }

    // Seamless high-RPM peak loop slice: 15% to 62% of gtr-rev-burst.mp3
    const loopStart = revBuf.duration * 0.15;
    const loopEnd = Math.max(loopStart + 0.4, revBuf.duration * 0.62);

    const revSrc = this.ctx.createBufferSource();
    revSrc.buffer = revBuf;
    revSrc.loop = true;
    revSrc.loopStart = loopStart;
    revSrc.loopEnd = loopEnd;

    const revGain = this.ctx.createGain();
    revGain.gain.setValueAtTime(0.01, now);
    revGain.gain.linearRampToValueAtTime(REV_GAIN, now + REV_ATTACK_SEC);

    revSrc.connect(revGain);
    revGain.connect(this.engineBus);
    revSrc.start(now, loopStart);

    this.revSource = revSrc;
    this.revGainNode = revGain;
    this.revStartTimestampSec = now;
    this.revDurationSec = revBuf.duration;

    // Duck idle loop smoothly down to 0.12 while holding throttle
    if (this.idleGainNode) {
      this.idleGainNode.gain.cancelScheduledValues(now);
      this.idleGainNode.gain.setValueAtTime(this.idleGainNode.gain.value, now);
      this.idleGainNode.gain.linearRampToValueAtTime(
        IDLE_HOLD_DUCK_GAIN,
        now + 0.1
      );
    }

    this.setState("REVVING");

    // Kick off blended staccato exhaust pop scheduler (first pop arrives ~110ms into hold)
    this.scheduleNextExhaustPop(110);
  }

  /**
   * Immediately halts exhaust pops, fades out rev loop over 0.22s, and restores idle loop to 0.75.
   */
  public stopRevHold(): void {
    this.clearPopScheduler();
    if (!this.isRevHolding) return;
    this.setRevHolding(false);

    if (!this.ctx) {
      if (this.state === "REVVING") {
        this.setState("IDLE");
      }
      return;
    }

    const now = this.ctx.currentTime;

    // Smooth 0.22s fade-out of rev loop
    if (this.revSource && this.revGainNode) {
      const dyingSrc = this.revSource;
      const dyingGain = this.revGainNode;
      this.revSource = null;
      this.revGainNode = null;

      dyingGain.gain.cancelScheduledValues(now);
      dyingGain.gain.setValueAtTime(dyingGain.gain.value, now);
      dyingGain.gain.linearRampToValueAtTime(0.0, now + REV_RELEASE_SEC);

      if (this.revReleaseCleanupTimer) {
        clearTimeout(this.revReleaseCleanupTimer);
      }
      this.revReleaseCleanupTimer = setTimeout(() => {
        this.safeStopSource(dyingSrc);
      }, REV_RELEASE_SEC * 1000 + 45);
    }

    // Restore idle loop smoothly back to normal 0.75
    if (this.idleGainNode && this.state !== "OFF") {
      this.idleGainNode.gain.cancelScheduledValues(now);
      this.idleGainNode.gain.setValueAtTime(this.idleGainNode.gain.value, now);
      this.idleGainNode.gain.linearRampToValueAtTime(
        IDLE_GAIN,
        now + REV_RELEASE_SEC + 0.04
      );
    }

    if (this.state === "REVVING") {
      this.setState("IDLE");
    }
  }

  /**
   * Real-time normalized audio energy [0.0 .. 1.0] from AnalyserNode for 60 FPS visual reactivity.
   */
  public getAudioEnergy(): number {
    if (!this.analyser || !this.freqBins || this.state === "OFF" || this.isMuted) {
      return 0;
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    const len = this.freqBins.length;
    if (len === 0) return 0;

    const maxBin = Math.min(len, 52);
    let sum = 0;
    for (let i = 1; i < maxBin; i++) {
      sum += this.freqBins[i];
    }
    const avg = sum / ((maxBin - 1) * 255);
    return Math.max(0, Math.min(1, avg * 1.45));
  }

  /**
   * Returns 3 real-time frequency band levels [bass, mid, high] in [0..1] for the HUD equalizer bars.
   */
  public getEqualizerBars(): [number, number, number] {
    if (!this.analyser || !this.freqBins || this.isMuted) {
      return [0, 0, 0];
    }
    if (this.state === "OFF") {
      const t = performance.now() * 0.004;
      return [
        0.18 + 0.08 * Math.sin(t),
        0.14 + 0.07 * Math.sin(t * 1.3 + 1.1),
        0.12 + 0.06 * Math.sin(t * 1.7 + 2.2),
      ];
    }

    this.analyser.getByteFrequencyData(this.freqBins);
    const bandAvg = (start: number, end: number) => {
      let total = 0;
      const clampedEnd = Math.min(this.freqBins!.length, end);
      for (let i = start; i < clampedEnd; i++) {
        total += this.freqBins![i];
      }
      return Math.min(1, (total / (Math.max(1, clampedEnd - start) * 255)) * 1.55);
    };

    return [bandAvg(1, 10), bandAvg(10, 28), bandAvg(28, 56)];
  }
}

export const gtrAudioEngine = GtrAudioEngine.getInstance();
