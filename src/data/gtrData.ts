export type Vec3 = [number, number, number];

export type HudAccent = "cyan" | "magenta" | "gold";

export type HudAlignment = "left" | "right" | "top-left" | "bottom-center";

export interface CameraKeyframe {
  /** World-space camera position [x, y, z] in meters */
  position: Vec3;
  /** World-space lookAt target [x, y, z] in meters */
  target: Vec3;
  /** Vertical field of view in degrees */
  fov: number;
  /** Camera near clipping plane (0.04 inside cockpit, 0.1 exterior) */
  near: number;
}

export interface GtrScrollSection {
  id: string;
  index: string;
  chapterName: string;
  eyebrow: string;
  headline: string;
  subcopy?: string;
  telemetryStrip?: string[];
  accent: HudAccent;
  alignment: HudAlignment;
  /** Target scroll progress keyframe [0..1] across the 600vh showcase */
  scrollProgress: number;
  /** Optional dwell end progress (used by Cockpit POV 0.60 -> 0.78) */
  scrollEnd?: number;
  camera: CameraKeyframe;
}

export interface TechSpecRow {
  parameter: string;
  specification: string;
}

export interface TechSpecCategory {
  id: string;
  code: string;
  title: string;
  accent: HudAccent;
  fullWidth?: boolean;
  rows: TechSpecRow[];
}

export const COCKPIT_SCROLL_RANGE = {
  /** Scroll progress where camera finishes entering driverEyePos */
  enter: 0.6,
  /** Scroll progress where camera begins exiting back to Rear Aero */
  exit: 0.78,
  /** Slightly wider window for smoothly fading Black Pearl window tint */
  glassFadeStart: 0.54,
  glassFadeEnd: 0.81,
} as const;

export const GTR_MODEL_CONFIG = {
  path: "/models/gtr-web.glb",
  chassisCode: "CBA-R35 // ROCKET BUNNY",
  badgeLabel: "NISSAN // GT-R NISMO R35",
  facility: "YOKOHAMA PLANT — TRA KYOTO SPEC",
  engineCode: "VR38DETT 3.8L TWIN-TURBO V6",
} as const;

export const GTR_GODZILLA_HERITAGE = {
  code: "HERITAGE // 00",
  title: "LINEAGE // THE GODZILLA MONIKER",
  summary:
    'Forged in the crucible of Group A touring car racing where the Skyline GT-R dismantled Europe\'s finest machinery with relentless all-wheel-drive superiority, the "Godzilla" moniker became motorsport shorthand for unstoppable Japanese engineering. Carried forward by the hand-built CBA-R35 chassis and honed on the Nürburgring Nordschleife, this TRA Kyoto Rocket Bunny widebody build channels that untamed circuit bloodline onto the midnight street.',
} as const;

export const GTR_SCROLL_SECTIONS: GtrScrollSection[] = [
  {
    id: "hero",
    index: "01",
    chapterName: "00 // GODZILLA",
    eyebrow: "CBA-R35 // ROCKET BUNNY WIDEBODY",
    headline: "THE GODZILLA LEGEND. WIDENED FOR WAR.",
    subcopy:
      'Christened "Godzilla" by motorsport history for dismantling European exotics, this R35 elevates Japan\'s apex supercar slayer with a TRA Kyoto Rocket Bunny widebody conversion and dry-carbon aero.',
    telemetryStrip: [
      "VR38DETT 3.8L V6",
      "600 PS / 652 NM",
      "ROCKET BUNNY SPEC",
    ],
    accent: "cyan",
    alignment: "left",
    scrollProgress: 0,
    camera: {
      position: [-2.8, 0.75, 3.6],
      target: [0, 0.65, 0.3],
      fov: 38,
      near: 0.1,
    },
  },
  {
    id: "powertrain",
    index: "02",
    chapterName: "01 // VR38DETT",
    eyebrow: "01 // THE HEART OF GODZILLA",
    headline: "VR38DETT TWIN-TURBO. 600 HORSEPOWER.",
    subcopy:
      "Hand-assembled by a single Takumi master in Yokohama. High-flow GT3-spec twin turbochargers and heat-cycled titanium piping sustain relentless torque surge to the 7,100 RPM redline.",
    telemetryStrip: [
      "0–100 KM/H: 2.7S",
      "PEAK BOOST: 1.55 BAR",
      "REDLINE: 7,100 RPM",
    ],
    accent: "magenta",
    alignment: "right",
    scrollProgress: 0.2,
    camera: {
      position: [2.1, 1.15, 2.2],
      target: [0.2, 0.75, 0.9],
      fov: 36,
      near: 0.1,
    },
  },
  {
    id: "stance",
    index: "03",
    chapterName: "02 // ROCKET BUNNY",
    eyebrow: "02 // TRA KYOTO ROCKET BUNNY & STANCE",
    headline: "RIVETED WIDEBODY. NEGATIVE CAMBER.",
    subcopy:
      "Sculpted with Kei Miura's iconic Rocket Bunny overfenders that drastically expand front and rear track width. Lowered coilover geometry and -4.5° negative camber lock 20-inch gold-spoked forged alloys flush to the arches.",
    telemetryStrip: [
      "BODYKIT: ROCKET BUNNY",
      "STANCE: -4.5° CAMBER",
      "BRAKES: 390MM BREMBO",
    ],
    accent: "gold",
    alignment: "left",
    scrollProgress: 0.4,
    camera: {
      position: [-2.3, 0.42, 0.85],
      target: [-0.85, 0.38, 1.35],
      fov: 35,
      near: 0.1,
    },
  },
  {
    id: "cockpit",
    index: "04",
    chapterName: "03 // COCKPIT",
    eyebrow: "03 // DRIVER-CENTRIC CARBON COCKPIT",
    headline: "ALCANTARA. CARBON. TOTAL COMMAND.",
    subcopy:
      "Recaro carbon-backed bucket seats, flat-bottom Alcantara racing wheel, and a live Multi-Function Display streaming boost pressure, oil temperature, and G-force telemetry straight from the chassis.",
    telemetryStrip: [
      "GEARBOX: GR6 6-SPEED DCT",
      "SHIFT TIME: 0.15S",
      "SEATS: RECARO CARBON",
    ],
    accent: "magenta",
    alignment: "top-left",
    scrollProgress: 0.6,
    scrollEnd: 0.78,
    camera: {
      // Calibrated to CockpitInterior driver bucket seat headrest facing steering wheel, cluster & MFD
      position: [0.35, 0.965, -0.22],
      target: [0.24, 0.835, 1.45],
      fov: 62,
      near: 0.04,
    },
  },
  {
    id: "aero",
    index: "05",
    chapterName: "04 // AERO & EXHAUST",
    eyebrow: "04 // ROCKET BUNNY AERO & QUAD TITANIUM",
    headline: "TRACK-SPEC DOWNFORCE. FLAME-SPITTING FURY.",
    subcopy:
      "A dry-carbon GT rear wing and widened Rocket Bunny underbody diffuser pin the chassis at triple-digit speeds, backed by a free-flowing quad titanium exhaust spitting raw overrun flames.",
    telemetryStrip: [
      "TOP SPEED: 315 KM/H",
      "AERO: DRY-CARBON GT",
      "EXHAUST: QUAD TITANIUM",
    ],
    accent: "cyan",
    alignment: "right",
    scrollProgress: 0.88,
    camera: {
      position: [2.5, 1.05, -3.4],
      target: [0, 0.72, -1.6],
      fov: 38,
      near: 0.1,
    },
  },
  {
    id: "finale",
    index: "06",
    chapterName: "05 // BLOODLINE",
    eyebrow: "05 // APEX STREET-TRACK BLOODLINE",
    headline: "MONSTER FROM JAPAN. BUILT WITHOUT MERCY.",
    subcopy:
      "From Group A circuit domination to midnight underground royalty, the Godzilla bloodline remains untouchable—reborn in glossy jet black, exposed dry carbon, and bespoke Rocket Bunny aggression.",
    accent: "gold",
    alignment: "bottom-center",
    scrollProgress: 1,
    camera: {
      position: [0, 2.6, 5.2],
      target: [0, 0.5, 0],
      fov: 40,
      near: 0.1,
    },
  },
];

export const GTR_TECH_SPECS: TechSpecCategory[] = [
  {
    id: "rocket-bunny-exterior",
    code: "SYS-00",
    title: "EXTERIOR & WIDEBODY // ROCKET BUNNY (TRA KYOTO)",
    accent: "magenta",
    fullWidth: true,
    rows: [
      {
        parameter: "Body Conversion",
        specification: "TRA Kyoto Rocket Bunny Widebody Overfenders",
      },
      {
        parameter: "Carbon Aero",
        specification:
          "Dry-Carbon Hood, Front Chin Splitter, Rear Diffuser & GT Wing",
      },
      {
        parameter: "Paint & Trim",
        specification: "Glossy Jet Black + NISMO Red Livery Accents",
      },
      {
        parameter: "Wheel & Stance",
        specification:
          '20" Black-Lip / Gold-Spoke Forged Alloys · -4.5° Negative Camber',
      },
      {
        parameter: "Window Glass",
        specification: "Black Pearl Optical Tint",
      },
    ],
  },
  {
    id: "powertrain",
    code: "SYS-01",
    title: "POWERTRAIN",
    accent: "magenta",
    rows: [
      {
        parameter: "Engine Code & Layout",
        specification: "VR38DETT 3.8L 60° V6 DOHC 24-Valve",
      },
      {
        parameter: "Displacement",
        specification: "3,799 cc (95.5 mm Bore × 88.4 mm Stroke)",
      },
      {
        parameter: "Forced Induction",
        specification: "Twin IHI GT3-Spec Turbochargers (1.55 bar peak)",
      },
      {
        parameter: "Maximum Output",
        specification: "600 PS (441 kW) @ 6,800 RPM",
      },
      {
        parameter: "Maximum Torque",
        specification: "652 Nm (481 lb-ft) @ 3,600–5,600 RPM",
      },
      {
        parameter: "Redline",
        specification: "7,100 RPM",
      },
      {
        parameter: "0–100 km/h Sprint",
        specification: "2.7 s (R-Mode Launch Control)",
      },
      {
        parameter: "Assembly",
        specification: "Hand-Built by 1 Takumi Master, Yokohama",
      },
    ],
  },
  {
    id: "transmission",
    code: "SYS-02",
    title: "TRANSMISSION & DRIVETRAIN",
    accent: "cyan",
    rows: [
      {
        parameter: "Gearbox",
        specification: "GR6 6-Speed Dual-Clutch Sequential Transaxle",
      },
      {
        parameter: "Drivetrain Architecture",
        specification: "ATTESA E-TS Independent Rear Transaxle AWD",
      },
      {
        parameter: "Front Differential",
        specification: "NISMO Mechanical Limited-Slip Differential (LSD)",
      },
      {
        parameter: "Torque Vectoring Split",
        specification: "0:100 to 50:50 Dynamic Front:Rear",
      },
      {
        parameter: "Shift Calibration",
        specification: "Normal / Save / R-Mode (0.15 s Shift Time)",
      },
      {
        parameter: "Exhaust Architecture",
        specification: "Free-Flowing Quad-Tip Hand-Welded Titanium",
      },
    ],
  },
  {
    id: "suspension-braking",
    code: "SYS-03",
    title: "SUSPENSION & BRAKING",
    accent: "cyan",
    rows: [
      {
        parameter: "Front Brakes",
        specification: "390 mm Brembo 6-Piston Monoblock (410 mm CCB Opt.)",
      },
      {
        parameter: "Rear Brakes",
        specification: "380 mm Brembo 4-Piston Monoblock (390 mm CCB Opt.)",
      },
      {
        parameter: "Forged Wheels",
        specification: "20-inch NISMO RAYS Forged 9-Spoke Aluminum",
      },
      {
        parameter: "Front Tires",
        specification: "255/40 ZRF20 Dunlop SP Sport Maxx GT600 DSST",
      },
      {
        parameter: "Rear Tires",
        specification: "285/35 ZRF20 Dunlop SP Sport Maxx GT600 DSST",
      },
      {
        parameter: "Active Dampers",
        specification: "NISMO Custom-Valved Bilstein DampTronic 3-Mode",
      },
    ],
  },
  {
    id: "aero-dimensions",
    code: "SYS-04",
    title: "AERODYNAMICS & DIMENSIONS",
    accent: "gold",
    rows: [
      {
        parameter: "Length × Width × Height",
        specification: "4,690 mm × 1,895 mm+ (Widebody) × 1,370 mm",
      },
      {
        parameter: "Wheelbase",
        specification: "2,780 mm",
      },
      {
        parameter: "Curb Weight",
        specification: "1,720 kg",
      },
      {
        parameter: "Drag Coefficient",
        specification: "0.26 Cd (Base Aero Reference)",
      },
      {
        parameter: "Additional Downforce",
        specification: "+100 kg @ 300 km/h (Dry-Carbon GT Wing & Diffuser)",
      },
      {
        parameter: "Top Speed",
        specification: "315 km/h (196 mph)",
      },
      {
        parameter: "Dry-Carbon Construction",
        specification: "Hood, Roof, Front Splitter, Rear Wing & Diffuser",
      },
      {
        parameter: "Nürburgring Nordschleife",
        specification: "7:08.679 Official Lap Record",
      },
    ],
  },
];
