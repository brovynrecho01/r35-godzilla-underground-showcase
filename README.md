# GT-R // GODZILLA — R35 Rocket Bunny 3D Underground Showcase

**Live Demo:** https://r35-godzilla-underground-showcase.vercel.app

An interactive real-time WebGL automotive showcase and technical case study built with **Next.js (App Router)**, **TypeScript**, **React Three Fiber**, **Three.js**, **GSAP**, **Lenis**, and the **Web Audio API**.

Engineered around the **Nissan GT-R CBA-R35 ("Godzilla")** fitted with a **TRA Kyoto Rocket Bunny** widebody specification, this project combines scroll-choreographed 3D cinematography, bespoke procedural PBR textures, custom GLSL shaders, real-time acoustic synthesis, and adaptive multi-tier GPU scaling—wrapped in a frameless, high-contrast **Need for Speed** kinetic editorial HUD (zero glassmorphism).

---

## Key Engineering Highlights

### 1. 6-Section Scroll-Driven Cinematic Camera Rig (`600vh`)
- **GSAP `ScrollTrigger` + Lenis Smooth Scroll:** Synchronizes camera position, gaze target, field of view (`fov`), and near clipping plane across six seamless chapters (`Hero`, `VR38DETT Powertrain`, `Rocket Bunny Stance`, `360° Cockpit POV`, `Rear Aero & Quad Titanium`, and `Homologation Finale`).
- **Handheld Micro-Breathing:** Subtle multi-harmonic sinusoidal camera sway simulates an organic cinema rig and automatically dampens to zero when entering the tight cabin interior.
- **Responsive Portrait Compensation:** Dynamically widens exterior FOV (`+14°` to `+18°`) and extends orbit distance on portrait mobile viewports (`aspect < 1`) so the full `4.70 m` R35 silhouette remains cleanly framed edge-to-edge.
- **360° Free Orbit Mode:** Unlocks damped hemisphere inspection around the vehicle at any time while keeping ignition, hood X-ray, and throttle blip controls live.

### 2. Interactive 360° Driver Cockpit POV (Zero `BoxGeometry`)
- **Seamless Cabin Entry (`60%–78%` Scroll):** Transitions the camera smoothly to the calibrated LHD driver headrest (`near = 0.04`, `fov = 62°`), lowers Black Pearl window tint opacity from `0.88` to `0.22` for clear interior-to-garage visibility, and hands off to a zero-distance micro-orbit look-around controller (`rotateSpeed = -0.55`).
- **Sculpted Organic Interior (`CockpitInterior.tsx`):** Built strictly without raw `BoxGeometry` primitives—combining `ExtrudeGeometry` multi-bevel curves, `LatheGeometry` gauge cups and turbine air vents, `TubeGeometry` ergonomic D-shape steering wheel with thumb grips and red contrast piping, and anatomical Recaro carbon-backed bucket seats.
- **Live 3D Telemetry & Controls:** Clickable 3D `ENGINE START / STOP` console button, real-time `0–9,000 RPM` 3D tachometer needle, dynamic 8-LED shift light bar (green → amber → rapid redline flash), and high-resolution procedural `CanvasTexture` instrument cluster & Multi-Function Display (MFD).

### 3. Sculpted VR38DETT 3.8L Twin-Turbo Engine Bay
- **Zero-Blocky Mechanical Architecture (`EngineBay.tsx`):** Features a 60° V6 block, ribbed sand-cast twin intake plenums, dual round throttle bodies, NISMO Crinkle Red (`#B80F1E`) valve covers, billet oil cap, engraved `512×256` Yokohama Takumi plaque, anodized red fuel rails, 6 coil packs, braided stainless AN lines, twin GT3-spec snail-scroll turbochargers with visible CNC compressor blades, pleated cone filters, pie-cut titanium charge pipes & 3-into-1 headers, and a dry-carbon strut tower bar.
- **Instanced Hardware:** Uses `InstancedMesh` pools for 44+ stainless hex bolts and 16 T-bolt hose clamps to preserve 60 FPS draw-call efficiency.
- **Surgical Carbon Ghost X-Ray Hood:** Runtime triangle partitioning (`partitionHoodGhostGeometry`) isolates only the hood polygons from the merged GLB body mesh, transitioning the hood smoothly to `opacity: 0.14` during the Powertrain chapter or manual toggle while keeping the roof, front splitter, and GT wing 100% opaque.

### 4. Custom GLSL Volumetric 360° Flame-Throwing Exhaust
- **Calibrated Quad Titanium Mufflers (`ExhaustFlames.tsx`):** Measured directly from the normalized GLB exhaust barrels (`120 mm` slash-cut tips with authentic ~`6.8 cm` outer-tip bumper stagger).
- **360° Volumetric Multi-Layer Plume:** Combines an open tapered `Core Jet Shell` cylinder, 3 intersecting curved longitudinal `Crossed Turbulent Fins` (`0° / 60° / 120°`) with grazing-angle edge attenuation, and recessed incandescent throat glow discs so flames never look flat from side or low-angle orbits.
- **3D Simplex FBM Afterburner Shader:** Supersonic rearward advection (`uv.y - uTime * 22.0`) with distance-amplified lateral tearing and authentic racing combustion physics:
  - `0%–22%`: Electric blue-white core (`#E8FAFF` → `#2563EB` → `#6D28D9`) with standing **Mach shock diamonds**.
  - `22%–68%`: Super-bright golden-orange plasma jet (`#FFE885` → `#FF7B00`).
  - `68%–100%`: Shredded red-orange flame tongues (`#FF1E00`) stretching dynamically up to `0.85–1.45 m`.
- **Overrun Pops, Carbon Sparks & Bounce Lighting:** Synchronized to real-time `AnalyserNode` audio transients—sustained jets at peak RPM, 4–5 staggered left/right anti-lag explosions on deceleration, up to 60 floor-bouncing `InstancedMesh` carbon sparks, and dual `#FF5511` bounce `PointLight`s illuminating the carbon diffuser and wet concrete floor.

### 5. GLSL SDF Underglow & Post-Camber Grounding Lock
- **Post-Camber Tire Squash Snap (`CarModel.tsx`):** After normalizing to `4.70 m`, dropping sprung body height (`-0.075 m`), and applying `-4.5°` negative camber around each wheel's true `Box3` center, `minY` is measured *exclusively* across the four wheel assemblies and sunk `-5 mm` (`-0.005 m`) into the floor to simulate loaded tire compression and eliminate floating air gaps.
- **Strict Dual-Layer Shadow & Glow Stacking:**
  1. `y = 0.002`: Static 1-frame baked `<ContactShadows>` (`opacity: 0.95`, `blur: 1.15`), captured cleanly *before* floor overlays reveal so glow planes never contaminate the shadow map.
  2. `y = 0.005` (`renderOrder = 5`): Oversized `5.2 × 8.2 m` custom GLSL Rounded-Capsule SDF Red Neon Underglow featuring **4 elliptical wheel occlusion cutouts** that drop red emission to `~0.0` beneath the tires.
  3. `y = 0.009` (`renderOrder = 10`): Four pitch-black `NormalBlending` procedural radial AO `TireContactShadows` anchored directly over each tire contact patch, ensuring tire-to-concrete contact remains absolute black.

### 6. Pure Web Audio API VR38DETT Synthesizer (`GtrAudioEngine`)
- **Zero `<audio>` Tags:** Gapless `AudioBufferSourceNode` playback with zero trigger latency.
- **Seamless Cold-Start → Idle Crossfade:** Schedules a `0.8 s` linear gain crossfade before the cold-start bark ends into a gapless idle loop, plus dynamic idle ducking (`0.75 → 0.15 → 0.75`) during aggressive rev bursts.
- **Interior vs. Exterior Acoustic Filtering:** Real-time `BiquadFilterNode` lowpass shift (`2,200 Hz` muffled cabin resonance inside Cockpit POV vs. `18,000 Hz` raw titanium echo in the concrete garage).
- **Preloader Audio Unlock Gate:** Unlocks `AudioContext` cleanly inside the user's `[ ENTER GARAGE ]` gesture before executing a `0.65 s` GSAP diagonal slash wipe.

### 7. Adaptive GPU & Mobile Performance Engine
- **3-Tier Hardware Profiler (`usePerformanceTier.ts`) + `<PerformanceMonitor>`:** Classifies devices into `HIGH`, `MEDIUM`, or `LOW` on mount and automatically steps down quality if sustained frame rates dip below `40 FPS`:
  - **`HIGH`:** `dpr [1, 1.5]`, `MeshReflectorMaterial` (`512px`), `1024px` SpotLight shadows, HDR mipmap Bloom, 60 sparks, 4-octave FBM flames.
  - **`MEDIUM`:** `dpr [1, 1.25]`, `MeshReflectorMaterial` (`384px`), `1024px` SpotLight shadows, HDR mipmap Bloom, 35 sparks, 4-octave FBM flames.
  - **`LOW`:** `dpr [1, 1]`, single-pass glossy PBR concrete floor (`envMapIntensity: 1.6`), baked `ContactShadows` + IBL `Lightformer`s (realtime shadow maps & Bloom disabled), 20 sparks, 2-octave FBM shader (`uQuality = 0.0`).
- **2-Frame `gl.compile()` Pre-Warmup & Smart Culling:** Pre-compiles `EngineBay` and `ExhaustFlames` shaders behind the preloader to prevent first-trigger stutter, then culls `EngineBay` draw calls whenever the hood is closed outside Powertrain/Orbit modes.

---

## Project Structure

```text
r35-nismo-showcase/
├── public/
│   ├── audio/                    # VR38DETT cold-start, idle loop, rev burst & garage ambience MP3s
│   ├── draco/                    # Self-hosted Draco WASM/JS GLTF decoders (zero external CDN dependency)
│   ├── images/                   # Extracted GT-R // Godzilla transparent shield emblem
│   ├── models/
│   │   └── gtr-web.glb           # Draco + WebP optimized R35 3D model (~3.06 MB, 13 preserved nodes)
│   ├── favicon.ico               # Multi-resolution Godzilla GT-R favicon
│   └── icon.png                  # 512x512 app & OpenGraph icon
├── raw-models/                   # Ignored in Git & Vercel (.gitignore / .vercelignore) for raw source GLBs
├── src/
│   ├── app/
│   │   ├── globals.css           # NFS typography tokens, skew utilities & zero-glass tactical styles
│   │   ├── layout.tsx            # Google Fonts (Barlow Condensed, Oxanium, Share Tech Mono) & metadata
│   │   └── page.tsx              # Lenis + ScrollTrigger root orchestrator & Free Orbit controls
│   ├── audio/
│   │   └── gtrAudioEngine.ts     # Singleton Web Audio API mixer, crossfader, lowpass filter & FFT analyser
│   ├── components/
│   │   ├── canvas/
│   │   │   ├── CameraRig.tsx           # 600vh scroll camera interpolation, portrait FOV & 360° micro-orbit
│   │   │   ├── CarModel.tsx            # GLB normalizer, PBR overrides, hood X-ray, SDF underglow & tire AO
│   │   │   ├── CockpitInterior.tsx     # Zero-BoxGeometry bespoke R35 racing cabin, live gauges & MFD
│   │   │   ├── EngineBay.tsx           # Zero-BoxGeometry VR38DETT twin-turbo assembly & instanced hardware
│   │   │   ├── EnginePhysicsTicker.tsx # 60 FPS zero-rerender RPM, boost BAR & EQ telemetry solver
│   │   │   ├── ExhaustFlames.tsx       # Volumetric 360° GLSL afterburner flames, sparks & bounce lights
│   │   │   ├── GarageCanvas.tsx        # Adaptive R3F Canvas, PerformanceMonitor, shader warmup & post-FX
│   │   │   └── GarageEnv.tsx           # Wet/dry concrete reflector, baked ContactShadows & neon Lightformers
│   │   └── ui/
│   │       ├── EngineControlsDock.tsx  # 3D Aventador flip-cover ignition & white glassmorphism gas pedal
│   │       ├── HudSections.tsx         # Frameless GSAP slash-wipe kinetic typography & HUD layout
│   │       ├── HudTopBar.tsx           # Live 3-band EQ audio toggle, scroll progress & camera mode tag
│   │       ├── Preloader.tsx           # NFS kinetic asset/shader loader, audio unlock gate & slash exit
│   │       └── SpecsModal.tsx          # Solid tactical Rocket Bunny & Godzilla heritage technical dossier
│   ├── context/
│   │   └── EngineAudioContext.tsx      # Shared engine state & mutable 60 FPS telemetry ref provider
│   ├── data/
│   │   └── gtrData.ts                  # 6-chapter camera keyframes, technical copywriting & spec tables
│   ├── hooks/
│   │   └── usePerformanceTier.ts       # Adaptive HIGH / MEDIUM / LOW GPU hardware profiler
│   └── utils/
│       └── proceduralTextures.ts       # 17 high-res procedural PBR CanvasTexture generators
├── .gitignore
├── .vercelignore
├── next.config.ts                # Immutable 1-year Cache-Control headers for /models, /audio, /draco, /fonts
├── package.json
└── tsconfig.json
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Development Server
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 3. Optional: Re-Optimize Raw Source Model
Place an uncompressed source model at `raw-models/GTR 35.glb` (excluded from Git and Vercel) and run:
```bash
npm run compress-model
```
This outputs `public/models/gtr-web.glb` with Draco geometry compression and `1024px` WebP textures while preserving separate wheel, caliper, and body nodes.

### 4. Production Build
```bash
npm run build
npm start
```

---

## Tech Stack
- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5
- **3D & Shaders:** Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, Custom GLSL (Simplex FBM & SDF)
- **Motion & Scroll:** GSAP (`ScrollTrigger` & timelines), Lenis Smooth Scroll
- **Audio:** Native Web Audio API (`AudioContext`, `BiquadFilterNode`, `AnalyserNode`)
- **Styling:** Tailwind CSS v4 (Zero-Glassmorphism Kinetic Editorial HUD)

---

## License

Released under the [MIT License](./LICENSE) — Copyright (c) 2026 **Ahmad Syafii** ([@brovynrecho01](https://github.com/brovynrecho01)).
