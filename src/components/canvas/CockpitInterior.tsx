"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { useEngineAudio } from "@/context/EngineAudioContext";
import {
  createBrushedTitaniumTextures,
  createCarbonFiberTextures,
  createCockpitGaugeTexture,
  createCockpitMfdTexture,
  createDiamondKnurlTextures,
  createDoubleRedStitchTexture,
  createLeatherAlcantaraTextures,
  createPerforatedAlcantaraTextures,
  createSpeakerGrilleTexture,
} from "@/utils/proceduralTextures";
import CockpitRearPack from "./CockpitRearPack";

/**
 * Calibrated Driver Seat Head POV inside the bespoke LHD CockpitInterior (+Z front, +X left):
 * - Driver Recaro seat center: x = +0.35, S-curve backrest behind z = -0.32
 * - Ergonomic D-shape steering wheel: x = +0.35, y = 0.765, z = +0.29 (0.51m ahead)
 * - Deep-recessed 3-dial gauge cluster: x = +0.35, y = 0.825, z = +0.555
 * - Recessed GT-R MFD screen: x = 0.0, y = 0.755, z = +0.54
 */
export const COCKPIT_DRIVER_EYE_POS: [number, number, number] = [
  0.35, 0.965, -0.22,
];

export const COCKPIT_DRIVER_LOOK_TARGET: [number, number, number] = [
  0.24, 0.835, 1.45,
];

interface CockpitMaterials {
  alcantara: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  perforatedNappa: THREE.MeshStandardMaterial;
  carbon: THREE.MeshPhysicalMaterial;
  nismoRed: THREE.MeshPhysicalMaterial;
  redAmbientGlow: THREE.MeshStandardMaterial;
  redStitch: THREE.MeshStandardMaterial;
  brushedTitanium: THREE.MeshStandardMaterial;
  knurledMetal: THREE.MeshStandardMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  curvedGlass: THREE.MeshPhysicalMaterial;
  beltRed: THREE.MeshStandardMaterial;
  speakerGrille: THREE.MeshStandardMaterial;
  gaugeEmissive: THREE.MeshStandardMaterial;
  mfdEmissive: THREE.MeshStandardMaterial;
  needleRed: THREE.MeshStandardMaterial;
  startBtnGlow: THREE.MeshStandardMaterial;
}

interface CockpitGeometries {
  // Dashboard sculpted shapes
  upperDashCowl: THREE.ExtrudeGeometry;
  midDashCarbon: THREE.ExtrudeGeometry;
  lowerDashBulkhead: THREE.ExtrudeGeometry;
  dashAmbientTube: THREE.TubeGeometry;
  dashStitchTube: THREE.TubeGeometry;
  // Turbine vents & cluster bowls (Lathe 36+ segs)
  turbineOuterLathe: THREE.LatheGeometry;
  turbineKnobLathe: THREE.LatheGeometry;
  bigDialBowlLathe: THREE.LatheGeometry;
  smallDialBowlLathe: THREE.LatheGeometry;
  needleTachGeo: THREE.ExtrudeGeometry;
  needleSpeedoGeo: THREE.ExtrudeGeometry;
  clusterCurvedGlass: THREE.CylinderGeometry;
  // MFD hollow recessed carbon bezel
  mfdRecessedBezel: THREE.ExtrudeGeometry;
  // Ergonomic D-shape steering wheel
  wheelDShapeRim: THREE.TubeGeometry;
  wheelInnerStitch: THREE.TubeGeometry;
  wheelThumbGripL: THREE.TubeGeometry;
  wheelThumbGripR: THREE.TubeGeometry;
  wheelTopMarkerArc: THREE.TubeGeometry;
  wheelSideSpokeL: THREE.ExtrudeGeometry;
  wheelSideSpokeR: THREE.ExtrudeGeometry;
  wheelBottomSpoke: THREE.ExtrudeGeometry;
  wheelHubDomeLathe: THREE.LatheGeometry;
  paddleShifterL: THREE.ExtrudeGeometry;
  paddleShifterR: THREE.ExtrudeGeometry;
  // Switchgear & Transmission (Lathe 36+ segs)
  rotaryDialLathe: THREE.LatheGeometry;
  miniDialLathe: THREE.LatheGeometry;
  toggleGuardGeo: THREE.ExtrudeGeometry;
  startButtonBezelLathe: THREE.LatheGeometry;
  centerTunnelArch: THREE.ExtrudeGeometry;
  tunnelStitchL: THREE.TubeGeometry;
  tunnelStitchR: THREE.TubeGeometry;
  pleatedShiftBootLathe: THREE.LatheGeometry;
  teardropKnobLathe: THREE.LatheGeometry;
  handbrakeStalkGeo: THREE.ExtrudeGeometry;
  handbrakeGripLathe: THREE.LatheGeometry;
  // Anatomical Recaro Bucket Seat
  seatCarbonShell: THREE.ExtrudeGeometry;
  seatSideBolsterL: THREE.ExtrudeGeometry;
  seatSideBolsterR: THREE.ExtrudeGeometry;
  seatPipingL: THREE.TubeGeometry;
  seatPipingR: THREE.TubeGeometry;
  harnessSlotOval: THREE.ExtrudeGeometry;
  harnessStrapCurveL: THREE.TubeGeometry;
  harnessStrapCurveR: THREE.TubeGeometry;
  lapBeltL: THREE.TubeGeometry;
  lapBeltR: THREE.TubeGeometry;
  antiSubStrap: THREE.TubeGeometry;
  camlockBuckleLathe: THREE.LatheGeometry;
  // Door cards, pillars & pedals
  doorCardSculpted: THREE.ExtrudeGeometry;
  doorUpperBolsterGeo: THREE.ExtrudeGeometry;
  doorPocketGeo: THREE.ExtrudeGeometry;
  doorStitchCurve: THREE.TubeGeometry;
  doorStitchCurveLower: THREE.TubeGeometry;
  speakerBezelLathe: THREE.LatheGeometry;
  aPillarL: THREE.TubeGeometry;
  aPillarR: THREE.TubeGeometry;
  bPillarL: THREE.TubeGeometry;
  bPillarR: THREE.TubeGeometry;
  headlinerShellGeo: THREE.BufferGeometry;
  pedalPlateGeo: THREE.ExtrudeGeometry;
  pedalArmTube: THREE.TubeGeometry;
  dispose: () => void;
}

/**
 * Helper to create a smooth CatmullRom TubeGeometry from 3D control points.
 */
function makeTube(
  pts: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 36,
  radialSegments = 14,
  closed = false
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    closed,
    "centripetal"
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
}

/**
 * Helper to generate points along an ergonomic D-shape (flat-bottom) racing steering wheel loop.
 */
function sampleDShapePoint(angle: number, rx = 0.162, ry = 0.16, flatY = -0.128): [number, number, number] {
  const x = Math.cos(angle) * rx;
  let y = Math.sin(angle) * ry;
  if (y < flatY) {
    // Smoothly blend into flat bottom bar without sharp kinks
    y = flatY + (y - flatY) * 0.16;
  }
  return [x, y, 0];
}

/**
 * Builds all sculpted organic cockpit geometries (zero raw BoxGeometry!).
 */
function buildCockpitGeometries(): CockpitGeometries {
  const bevelFine = {
    bevelEnabled: true,
    bevelSegments: 5,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    curveSegments: 24,
  };

  const bevelCrisp = {
    bevelEnabled: true,
    bevelSegments: 5,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    curveSegments: 24,
  };

  // === 1. SCULPTED MULTI-TIER DASHBOARD (Sweeping Bezier ExtrudeGeometry) ===
  // Upper Alcantara cowl sweeping across X (width 1.38m) with pronounced driver gauge binnacle dome at x = +0.35
  const upperDashShape = new THREE.Shape();
  upperDashShape.moveTo(-0.69, 0.77);
  upperDashShape.quadraticCurveTo(-0.4, 0.805, -0.05, 0.805);
  // Rise smoothly into arched driver gauge binnacle hood over x = +0.35
  upperDashShape.bezierCurveTo(0.08, 0.805, 0.14, 0.915, 0.35, 0.918);
  upperDashShape.bezierCurveTo(0.55, 0.915, 0.6, 0.815, 0.69, 0.785);
  upperDashShape.lineTo(0.69, 0.755);
  upperDashShape.bezierCurveTo(0.56, 0.775, 0.52, 0.875, 0.35, 0.88);
  upperDashShape.bezierCurveTo(0.18, 0.875, 0.12, 0.77, -0.05, 0.768);
  upperDashShape.quadraticCurveTo(-0.4, 0.768, -0.69, 0.742);
  upperDashShape.closePath();

  const upperDashCowl = new THREE.ExtrudeGeometry(upperDashShape, {
    depth: 0.24,
    ...bevelFine,
  });

  // Mid-tier carbon fascia curving cleanly beneath upper brow
  const midDashShape = new THREE.Shape();
  midDashShape.moveTo(-0.68, 0.74);
  midDashShape.quadraticCurveTo(0, 0.76, 0.68, 0.75);
  midDashShape.lineTo(0.67, 0.65);
  midDashShape.quadraticCurveTo(0, 0.665, -0.67, 0.645);
  midDashShape.closePath();

  const midDashCarbon = new THREE.ExtrudeGeometry(midDashShape, {
    depth: 0.08,
    ...bevelFine,
  });

  // Lower curved leather bulkhead knee-line
  const lowerDashShape = new THREE.Shape();
  lowerDashShape.moveTo(-0.69, 0.645);
  lowerDashShape.quadraticCurveTo(0, 0.66, 0.69, 0.645);
  lowerDashShape.lineTo(0.68, 0.48);
  lowerDashShape.quadraticCurveTo(0, 0.51, -0.68, 0.48);
  lowerDashShape.closePath();

  const lowerDashBulkhead = new THREE.ExtrudeGeometry(lowerDashShape, {
    depth: 0.16,
    ...bevelFine,
  });

  // Recessed groove crimson ambient light strip & parallel double-red-stitch welt
  const dashAmbientTube = makeTube(
    [
      [-0.66, 0.746, 0.528],
      [-0.36, 0.762, 0.522],
      [-0.08, 0.766, 0.518],
      [0.14, 0.768, 0.516],
      [0.54, 0.766, 0.518],
      [0.66, 0.754, 0.526],
    ],
    0.0042,
    48,
    10
  );

  const dashStitchTube = makeTube(
    [
      [-0.66, 0.774, 0.522],
      [-0.35, 0.794, 0.515],
      [-0.05, 0.798, 0.512],
      [0.16, 0.875, 0.506],
      [0.35, 0.918, 0.504],
      [0.54, 0.875, 0.508],
      [0.67, 0.785, 0.522],
    ],
    0.005,
    56,
    10
  );

  // === 2. TURBINE AIR VENTS & DEEP-RECESSED CLUSTER BOWLS (LatheGeometry 36 segs) ===
  const turbineOuterLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.032, 0.0),
      new THREE.Vector2(0.038, 0.004),
      new THREE.Vector2(0.044, 0.012),
      new THREE.Vector2(0.045, 0.022),
      new THREE.Vector2(0.039, 0.026),
      new THREE.Vector2(0.034, 0.02),
      new THREE.Vector2(0.032, 0.0),
    ],
    36
  );

  const turbineKnobLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.009, 0.0),
      new THREE.Vector2(0.0095, 0.006),
      new THREE.Vector2(0.0065, 0.012),
      new THREE.Vector2(0.0, 0.013),
    ],
    32
  );

  const makeGaugeBowl = (rInner: number, rOuter: number, depth: number) =>
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(rInner, 0),
        new THREE.Vector2(rInner, depth * 0.82),
        new THREE.Vector2(rInner + 0.004, depth),
        new THREE.Vector2(rOuter, depth),
        new THREE.Vector2(rOuter + 0.003, depth * 0.85),
        new THREE.Vector2(rOuter, 0),
      ],
      36
    );

  const bigDialBowlLathe = makeGaugeBowl(0.056, 0.063, 0.038);
  const smallDialBowlLathe = makeGaugeBowl(0.042, 0.048, 0.032);

  // 3D Tapered Racing Needles (ExtrudeGeometry)
  const makeTaperedNeedle = (len: number) => {
    const s = new THREE.Shape();
    s.moveTo(-0.0032, -0.01);
    s.lineTo(0.0032, -0.01);
    s.lineTo(0.0008, len);
    s.lineTo(-0.0008, len);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.0022,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0006,
      bevelThickness: 0.0006,
    });
  };
  const needleTachGeo = makeTaperedNeedle(0.048);
  const needleSpeedoGeo = makeTaperedNeedle(0.036);

  // Curved reflective protective cluster glass arc
  const clusterCurvedGlass = new THREE.CylinderGeometry(
    0.42,
    0.42,
    0.145,
    36,
    1,
    true,
    -0.38,
    0.76
  );

  // === 3. RECESSED HOLLOW MFD CARBON BEZEL ===
  const mfdOuter = new THREE.Shape();
  const mw = 0.142;
  const mh = 0.08;
  const mr = 0.016;
  mfdOuter.moveTo(-mw + mr, -mh);
  mfdOuter.lineTo(mw - mr, -mh);
  mfdOuter.quadraticCurveTo(mw, -mh, mw, -mh + mr);
  mfdOuter.lineTo(mw, mh - mr);
  mfdOuter.quadraticCurveTo(mw, mh, mw - mr, mh);
  mfdOuter.lineTo(-mw + mr, mh);
  mfdOuter.quadraticCurveTo(-mw, mh, -mw, mh - mr);
  mfdOuter.lineTo(-mw, -mh + mr);
  mfdOuter.quadraticCurveTo(-mw, -mh, -mw + mr, -mh);

  const mfdHole = new THREE.Path();
  const hw = 0.12;
  const hh = 0.058;
  mfdHole.moveTo(-hw, -hh);
  mfdHole.lineTo(hw, -hh);
  mfdHole.lineTo(hw, hh);
  mfdHole.lineTo(-hw, hh);
  mfdHole.closePath();
  mfdOuter.holes.push(mfdHole);

  const mfdRecessedBezel = new THREE.ExtrudeGeometry(mfdOuter, {
    depth: 0.026,
    ...bevelCrisp,
  });

  // === 4. ERGONOMIC D-SHAPE RACING STEERING WHEEL ===
  const dLoopPts: Array<[number, number, number]> = [];
  const dSamples = 36;
  for (let i = 0; i < dSamples; i++) {
    const a = (i / dSamples) * Math.PI * 2;
    dLoopPts.push(sampleDShapePoint(a));
  }
  const wheelDShapeRim = makeTube(dLoopPts, 0.017, 72, 20, true);

  const innerStitchPts: Array<[number, number, number]> = [];
  for (let i = 0; i < dSamples; i++) {
    const a = (i / dSamples) * Math.PI * 2;
    innerStitchPts.push(sampleDShapePoint(a, 0.145, 0.143, -0.111));
  }
  const wheelInnerStitch = makeTube(innerStitchPts, 0.0028, 64, 10, true);

  // Thickened 10-o'clock & 2-o'clock Ergonomic Perforated Leather Thumb Grips
  const makeRimArc = (aStart: number, aEnd: number, radius: number, zBias = 0) => {
    const pts: Array<[number, number, number]> = [];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = aStart + t * (aEnd - aStart);
      const [px, py] = sampleDShapePoint(a);
      // Slight ergonomic palm contour bulge in center of thumb grip
      const bulge = Math.sin(t * Math.PI) * 0.004;
      pts.push([px, py, zBias - bulge]);
    }
    return makeTube(pts, radius, 24, 16, false);
  };

  const wheelThumbGripL = makeRimArc(Math.PI * 0.68, Math.PI * 0.98, 0.0215);
  const wheelThumbGripR = makeRimArc(Math.PI * 0.02, Math.PI * 0.32, 0.0215);
  const wheelTopMarkerArc = makeRimArc(Math.PI * 0.472, Math.PI * 0.528, 0.0185);

  // Sculpted Curved Carbon Spokes (Left, Right, Bottom Twin-V)
  const makeSideSpoke = (dir: 1 | -1) => {
    const s = new THREE.Shape();
    s.moveTo(dir * 0.042, 0.024);
    s.quadraticCurveTo(dir * 0.095, 0.026, dir * 0.15, 0.016);
    s.lineTo(dir * 0.148, -0.022);
    s.quadraticCurveTo(dir * 0.095, -0.016, dir * 0.042, -0.026);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.016,
      ...bevelCrisp,
    });
  };
  const wheelSideSpokeL = makeSideSpoke(-1);
  const wheelSideSpokeR = makeSideSpoke(1);

  const botSpokeShape = new THREE.Shape();
  botSpokeShape.moveTo(-0.036, -0.04);
  botSpokeShape.quadraticCurveTo(-0.042, -0.085, -0.026, -0.125);
  botSpokeShape.lineTo(0.026, -0.125);
  botSpokeShape.quadraticCurveTo(0.042, -0.085, 0.036, -0.04);
  botSpokeShape.closePath();
  const botHole = new THREE.Path();
  botHole.moveTo(-0.012, -0.062);
  botHole.lineTo(0.012, -0.062);
  botHole.lineTo(0.009, -0.106);
  botHole.lineTo(-0.009, -0.106);
  botHole.closePath();
  botSpokeShape.holes.push(botHole);
  const wheelBottomSpoke = new THREE.ExtrudeGeometry(botSpokeShape, {
    depth: 0.015,
    ...bevelCrisp,
  });

  // Domed Contoured Center Steering Hub (LatheGeometry 36 segs — not a flat cylinder!)
  const wheelHubDomeLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.064, 0.0),
      new THREE.Vector2(0.062, 0.014),
      new THREE.Vector2(0.054, 0.026),
      new THREE.Vector2(0.04, 0.034),
      new THREE.Vector2(0.018, 0.037),
      new THREE.Vector2(0.0, 0.038),
    ],
    36
  );

  // Curved Ergonomic Brushed-Titanium Paddle Shifters
  const makePaddle = (dir: 1 | -1) => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.036);
    s.quadraticCurveTo(dir * 0.022, -0.034, dir * 0.03, -0.012);
    s.bezierCurveTo(dir * 0.036, 0.022, dir * 0.032, 0.058, dir * 0.018, 0.078);
    s.quadraticCurveTo(dir * 0.004, 0.082, -dir * 0.008, 0.072);
    s.quadraticCurveTo(-dir * 0.004, 0.02, 0, -0.036);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.0045,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.0018,
      bevelThickness: 0.0018,
    });
  };
  const paddleShifterL = makePaddle(-1);
  const paddleShifterR = makePaddle(1);

  // === 5. TACTILE KNURLED SWITCHGEAR & TRANSMISSION (LatheGeometry 36 segs) ===
  const rotaryDialLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.021, 0),
      new THREE.Vector2(0.021, 0.004),
      new THREE.Vector2(0.0185, 0.006),
      new THREE.Vector2(0.0185, 0.018),
      new THREE.Vector2(0.016, 0.021),
      new THREE.Vector2(0.0, 0.021),
    ],
    36
  );

  const miniDialLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.013, 0),
      new THREE.Vector2(0.012, 0.009),
      new THREE.Vector2(0.01, 0.011),
      new THREE.Vector2(0.0, 0.011),
    ],
    32
  );

  // Curved Hinged Red Safety Flip Guard for Aircraft Toggle Switches
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.008, 0);
  guardShape.lineTo(0.008, 0);
  guardShape.quadraticCurveTo(0.009, 0.018, 0.006, 0.026);
  guardShape.quadraticCurveTo(0, 0.03, -0.006, 0.026);
  guardShape.quadraticCurveTo(-0.009, 0.018, -0.008, 0);
  guardShape.closePath();
  const toggleGuardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.0015,
    bevelThickness: 0.0015,
  });

  // Recessed Chrome Bezel for ENGINE START/STOP Button
  const startButtonBezelLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0155, 0),
      new THREE.Vector2(0.0155, 0.009),
      new THREE.Vector2(0.0195, 0.011),
      new THREE.Vector2(0.022, 0.007),
      new THREE.Vector2(0.022, 0),
    ],
    36
  );

  // Wide Curved Arched Center Tunnel (ExtrudeGeometry)
  const tunnelProfile = new THREE.Shape();
  tunnelProfile.moveTo(-0.145, 0.24);
  tunnelProfile.bezierCurveTo(-0.145, 0.44, -0.135, 0.535, -0.095, 0.545);
  tunnelProfile.quadraticCurveTo(0, 0.558, 0.095, 0.545);
  tunnelProfile.bezierCurveTo(0.135, 0.535, 0.145, 0.44, 0.145, 0.24);
  tunnelProfile.closePath();

  const centerTunnelArch = new THREE.ExtrudeGeometry(tunnelProfile, {
    depth: 1.04,
    ...bevelFine,
  });

  const tunnelStitchL = makeTube(
    [
      [0.125, 0.538, 0.44],
      [0.126, 0.545, 0.1],
      [0.124, 0.545, -0.25],
      [0.12, 0.538, -0.52],
    ],
    0.0042,
    36,
    10
  );

  const tunnelStitchR = makeTube(
    [
      [-0.125, 0.538, 0.44],
      [-0.126, 0.545, 0.1],
      [-0.124, 0.545, -0.25],
      [-0.12, 0.538, -0.52],
    ],
    0.0042,
    36,
    10
  );

  // Pleated / Wrinkled Leather Shift Boot (LatheGeometry with sinusoidal folds, 36 segs)
  const bootPts: THREE.Vector2[] = [];
  const bootSteps = 28;
  for (let i = 0; i <= bootSteps; i++) {
    const t = i / bootSteps;
    const baseR = THREE.MathUtils.lerp(0.048, 0.015, Math.pow(t, 0.85));
    const pleat = Math.sin(t * Math.PI * 7.5) * 0.0055 * (1 - t * 0.45);
    bootPts.push(new THREE.Vector2(Math.max(0.011, baseR + pleat), t * 0.092));
  }
  const pleatedShiftBootLathe = new THREE.LatheGeometry(bootPts, 36);

  // Ergonomic Teardrop Carbon + Red Ring Shift Knob (LatheGeometry, 36 segs)
  const knobPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.014, 0.012),
    new THREE.Vector2(0.019, 0.028),
    new THREE.Vector2(0.025, 0.048),
    new THREE.Vector2(0.0245, 0.062),
    new THREE.Vector2(0.019, 0.072),
    new THREE.Vector2(0.009, 0.077),
    new THREE.Vector2(0.0, 0.078),
  ];
  const teardropKnobLathe = new THREE.LatheGeometry(knobPts, 36);

  // Contoured Hydraulic Drift Handbrake Stalk & Ergonomic Grip
  const hbStalkShape = new THREE.Shape();
  hbStalkShape.moveTo(-0.011, 0);
  hbStalkShape.lineTo(0.011, 0);
  hbStalkShape.quadraticCurveTo(0.014, 0.08, 0.008, 0.16);
  hbStalkShape.lineTo(-0.008, 0.16);
  hbStalkShape.quadraticCurveTo(-0.012, 0.08, -0.011, 0);
  hbStalkShape.closePath();
  const handbrakeStalkGeo = new THREE.ExtrudeGeometry(hbStalkShape, {
    depth: 0.012,
    ...bevelCrisp,
  });

  const handbrakeGripLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.014, 0.0),
      new THREE.Vector2(0.018, 0.02),
      new THREE.Vector2(0.017, 0.055),
      new THREE.Vector2(0.0195, 0.095),
      new THREE.Vector2(0.0155, 0.112),
      new THREE.Vector2(0.0, 0.114),
    ],
    32
  );

  // === 6. ANATOMICAL NISMO RECARO BUCKET SEAT (S-Curve Spine Shell + Hug-Forward Bolsters) ===
  // Side-profile S-curve spine in (Z_local, Y_local) extruded along X width = 0.42m
  const shellProfile = new THREE.Shape();
  shellProfile.moveTo(0.28, 0.06); // Front under-thigh edge
  shellProfile.quadraticCurveTo(0.05, 0.04, -0.14, 0.085); // Under-pelvis curve
  shellProfile.bezierCurveTo(-0.22, 0.12, -0.21, 0.28, -0.25, 0.44); // Lumbar S-curve inward
  shellProfile.bezierCurveTo(-0.29, 0.58, -0.34, 0.72, -0.35, 0.88); // Upper thoracic + headrest lean
  shellProfile.quadraticCurveTo(-0.345, 0.94, -0.305, 0.94); // Headrest crown
  shellProfile.bezierCurveTo(-0.28, 0.76, -0.23, 0.56, -0.19, 0.42); // Inner S-spine face
  shellProfile.bezierCurveTo(-0.15, 0.28, -0.14, 0.15, -0.08, 0.13); // Inner pelvis cradle
  shellProfile.quadraticCurveTo(0.08, 0.11, 0.27, 0.115); // Inner thigh pan
  shellProfile.closePath();

  const seatCarbonShell = new THREE.ExtrudeGeometry(shellProfile, {
    depth: 0.42,
    ...bevelFine,
  });
  // Rotate so profile (X_2d = Z_seat, Y_2d = Y_seat) maps cleanly into seat local space centered at X=0
  seatCarbonShell.translate(0, 0, -0.21);
  seatCarbonShell.rotateY(-Math.PI / 2);

  // Hug-forward contoured side bolster profile (thigh -> waist -> shoulder wing)
  const makeSideBolster = (sideSign: 1 | -1) => {
    const bs = new THREE.Shape();
    bs.moveTo(0.27, 0.12);
    bs.quadraticCurveTo(0.08, 0.22, -0.06, 0.22); // Deep thigh cradle
    bs.bezierCurveTo(-0.08, 0.34, -0.11, 0.48, -0.16, 0.64); // Deep rib & waist bolster hugging forward
    bs.bezierCurveTo(-0.19, 0.73, -0.24, 0.77, -0.3, 0.76); // Flared shoulder wing
    bs.bezierCurveTo(-0.31, 0.58, -0.25, 0.34, -0.19, 0.13); // Outer contour merging into carbon shell
    bs.quadraticCurveTo(0.02, 0.08, 0.27, 0.12);
    bs.closePath();

    const geo = new THREE.ExtrudeGeometry(bs, {
      depth: 0.068,
      ...bevelFine,
    });
    geo.translate(0, 0, -0.034);
    geo.rotateY(-Math.PI / 2);
    geo.translate(sideSign * 0.195, 0, 0);
    return geo;
  };
  const seatSideBolsterL = makeSideBolster(1);
  const seatSideBolsterR = makeSideBolster(-1);

  // Continuous Red Piping Tubes hugging the forward crest of both side bolsters
  const makeSeatPiping = (sideSign: 1 | -1) =>
    makeTube(
      [
        [sideSign * 0.19, 0.135, 0.275],
        [sideSign * 0.195, 0.215, 0.08],
        [sideSign * 0.195, 0.235, -0.055],
        [sideSign * 0.205, 0.42, -0.095],
        [sideSign * 0.215, 0.63, -0.155],
        [sideSign * 0.21, 0.755, -0.245],
        [sideSign * 0.165, 0.79, -0.305],
      ],
      0.0055,
      44,
      10
    );
  const seatPipingL = makeSeatPiping(1);
  const seatPipingR = makeSeatPiping(-1);

  // Oval Gunmetal Harness Pass-Through Bezel (ExtrudeGeometry with oval hole)
  const slotOuter = new THREE.Shape();
  slotOuter.absellipse(0, 0, 0.044, 0.024, 0, Math.PI * 2, false, 0);
  const slotHole = new THREE.Path();
  slotHole.absellipse(0, 0, 0.032, 0.014, 0, Math.PI * 2, true, 0);
  slotOuter.holes.push(slotHole);
  const harnessSlotOval = new THREE.ExtrudeGeometry(slotOuter, {
    depth: 0.048,
    ...bevelCrisp,
  });

  // Curved 5-Point FIA Red Racing Harness Shoulder Straps:
  // Wrap around Roll Cage Harness Bar (local y=0.50, z=-0.58 -> world y=0.74, z=-0.60), pass through seat slots & hug S-curve backrest down to camlock
  const makeHarnessStrap = (sideSign: 1 | -1) =>
    makeTube(
      [
        [sideSign * 0.092, 0.505, -0.58],
        [sideSign * 0.09, 0.64, -0.45],
        [sideSign * 0.088, 0.73, -0.32],
        [sideSign * 0.088, 0.705, -0.255],
        [sideSign * 0.084, 0.56, -0.215],
        [sideSign * 0.072, 0.39, -0.165],
        [sideSign * 0.044, 0.25, -0.1],
        [sideSign * 0.015, 0.215, -0.06],
      ],
      0.016,
      44,
      10
    );
  const harnessStrapCurveL = makeHarnessStrap(1);
  const harnessStrapCurveR = makeHarnessStrap(-1);

  // 5-Point FIA Lap Belts curving from center camlock down to left/right lower seat anchors
  const makeLapBelt = (sideSign: 1 | -1) =>
    makeTube(
      [
        [sideSign * 0.028, 0.195, -0.052],
        [sideSign * 0.115, 0.175, -0.075],
        [sideSign * 0.185, 0.14, -0.11],
        [sideSign * 0.205, 0.105, -0.145],
      ],
      0.015,
      20,
      10
    );
  const lapBeltL = makeLapBelt(1);
  const lapBeltR = makeLapBelt(-1);

  // 5th Point Anti-Submarine Strap rising from front-center thigh cushion slot to camlock bottom
  const antiSubStrap = makeTube(
    [
      [0, 0.118, 0.09],
      [0, 0.145, 0.045],
      [0, 0.175, -0.01],
      [0, 0.192, -0.048],
    ],
    0.014,
    18,
    10
  );

  // Machined CNC Rotary Cam-Lock Racing Buckle (LatheGeometry, 36 segs)
  const camlockBuckleLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.036, 0.0),
      new THREE.Vector2(0.038, 0.005),
      new THREE.Vector2(0.035, 0.014),
      new THREE.Vector2(0.024, 0.018),
      new THREE.Vector2(0.0, 0.019),
    ],
    36
  );

  // === 7. SCULPTED DOOR CARDS, DOUBLE STITCHING, LOWER POCKET, A/B-PILLARS & PEDALS ===
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-0.58, -0.26);
  doorShape.lineTo(0.58, -0.26);
  doorShape.quadraticCurveTo(0.62, 0.02, 0.54, 0.26);
  doorShape.quadraticCurveTo(0.0, 0.3, -0.56, 0.24);
  doorShape.quadraticCurveTo(-0.62, 0.0, -0.58, -0.26);
  doorShape.closePath();

  const doorCardSculpted = new THREE.ExtrudeGeometry(doorShape, {
    depth: 0.042,
    ...bevelFine,
  });
  doorCardSculpted.translate(0, 0, -0.021);
  doorCardSculpted.rotateY(Math.PI / 2);

  // Upper Sculpted Alcantara Door Bolster (ExtrudeGeometry curved beltline)
  const doorUpperShape = new THREE.Shape();
  doorUpperShape.moveTo(-0.55, 0.14);
  doorUpperShape.lineTo(0.53, 0.15);
  doorUpperShape.quadraticCurveTo(0.54, 0.24, 0.52, 0.265);
  doorUpperShape.quadraticCurveTo(0.0, 0.305, -0.54, 0.245);
  doorUpperShape.closePath();
  const doorUpperBolsterGeo = new THREE.ExtrudeGeometry(doorUpperShape, {
    depth: 0.032,
    ...bevelFine,
  });
  doorUpperBolsterGeo.translate(0, 0, -0.016);
  doorUpperBolsterGeo.rotateY(Math.PI / 2);

  // Sculpted Lower Door Map Pocket Lip (ExtrudeGeometry)
  const doorPocketShape = new THREE.Shape();
  doorPocketShape.moveTo(-0.34, -0.245);
  doorPocketShape.lineTo(0.18, -0.245);
  doorPocketShape.quadraticCurveTo(0.22, -0.19, 0.16, -0.145);
  doorPocketShape.quadraticCurveTo(-0.08, -0.135, -0.34, -0.16);
  doorPocketShape.closePath();
  const doorPocketGeo = new THREE.ExtrudeGeometry(doorPocketShape, {
    depth: 0.034,
    ...bevelFine,
  });
  doorPocketGeo.translate(0, 0, -0.017);
  doorPocketGeo.rotateY(Math.PI / 2);

  // Double Red Contrast Stitching Lines Along Upper Door Alcantara Bolster
  const doorStitchCurve = makeTube(
    [
      [0, 0.175, 0.52],
      [0, 0.205, 0.15],
      [0, 0.2, -0.2],
      [0, 0.165, -0.52],
    ],
    0.004,
    32,
    10
  );
  const doorStitchCurveLower = makeTube(
    [
      [0, 0.158, 0.52],
      [0, 0.188, 0.15],
      [0, 0.183, -0.2],
      [0, 0.148, -0.52],
    ],
    0.0036,
    32,
    10
  );

  const speakerBezelLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.072, 0),
      new THREE.Vector2(0.084, 0.004),
      new THREE.Vector2(0.082, 0.014),
      new THREE.Vector2(0.072, 0.016),
      new THREE.Vector2(0.072, 0),
    ],
    36
  );

  // Alcantara-wrapped Interior A-Pillars & B-Pillars curving smoothly to roof
  const aPillarL = makeTube(
    [
      [0.67, 0.81, 0.65],
      [0.65, 0.98, 0.43],
      [0.61, 1.13, 0.2],
    ],
    0.032,
    24,
    14
  );
  const aPillarR = makeTube(
    [
      [-0.67, 0.81, 0.65],
      [-0.65, 0.98, 0.43],
      [-0.61, 1.13, 0.2],
    ],
    0.032,
    24,
    14
  );
  const bPillarL = makeTube(
    [
      [0.68, 0.72, -0.54],
      [0.64, 0.95, -0.52],
      [0.59, 1.13, -0.48],
    ],
    0.036,
    20,
    14
  );
  const bPillarR = makeTube(
    [
      [-0.68, 0.72, -0.54],
      [-0.64, 0.95, -0.52],
      [-0.59, 1.13, -0.48],
    ],
    0.036,
    20,
    14
  );

  // Sculpted Vaulted Alcantara Headliner Dome hugging inside R35 roof & A/B/C pillars (zero exterior poke-through)
  const headlinerShellGeo = (() => {
    const segX = 18;
    const segZ = 18;
    const zFront = 0.24;
    const zRear = -0.98;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const vz = iz / segZ; // 0 = front windshield header, 1 = rear glass header
      const z = THREE.MathUtils.lerp(zFront, zRear, vz);
      // Width tapers slightly toward front windshield & rear fastback
      const halfW = 0.585 - 0.045 * Math.pow((vz - 0.45) * 2, 2);
      // Longitudinal roof arch closely tracking measured GLB roof underside (1.15 -> 1.225 -> 1.135)
      const centerY = 1.142 + Math.sin(vz * Math.PI) * 0.082;

      for (let ix = 0; ix <= segX; ix++) {
        const ux = ix / segX;
        const sx = (ux - 0.5) * 2; // -1..+1
        const x = sx * halfW;
        // Lateral dome curvature tucking down smoothly into top of A/B/C pillar rails
        const y = centerY - Math.pow(Math.abs(sx), 2.15) * 0.052;

        positions.push(x, y, z);
        uvs.push(ux * 3, vz * 4);
      }
    }

    const row = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  })();

  // Drilled Aluminum Racing Pedal Plate (ExtrudeGeometry with 6 circular grip cutouts)
  const pedalShape = new THREE.Shape();
  const pw = 0.032;
  const ph = 0.068;
  const pr = 0.01;
  pedalShape.moveTo(-pw + pr, -ph);
  pedalShape.lineTo(pw - pr, -ph);
  pedalShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  pedalShape.lineTo(pw, ph - pr);
  pedalShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  pedalShape.lineTo(-pw + pr, ph);
  pedalShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  pedalShape.lineTo(-pw, -ph + pr);
  pedalShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  for (const hy of [-0.038, 0, 0.038]) {
    for (const hx of [-0.012, 0.012]) {
      const hole = new THREE.Path();
      hole.absarc(hx, hy, 0.006, 0, Math.PI * 2, true);
      pedalShape.holes.push(hole);
    }
  }
  const pedalPlateGeo = new THREE.ExtrudeGeometry(pedalShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.0015,
    bevelThickness: 0.0015,
  });

  const pedalArmTube = makeTube(
    [
      [0, 0, 0.006],
      [0, 0.06, 0.035],
      [0, 0.14, 0.065],
    ],
    0.0065,
    16,
    10
  );

  const allGeos: THREE.BufferGeometry[] = [
    upperDashCowl,
    midDashCarbon,
    lowerDashBulkhead,
    dashAmbientTube,
    dashStitchTube,
    turbineOuterLathe,
    turbineKnobLathe,
    bigDialBowlLathe,
    smallDialBowlLathe,
    needleTachGeo,
    needleSpeedoGeo,
    clusterCurvedGlass,
    mfdRecessedBezel,
    wheelDShapeRim,
    wheelInnerStitch,
    wheelThumbGripL,
    wheelThumbGripR,
    wheelTopMarkerArc,
    wheelSideSpokeL,
    wheelSideSpokeR,
    wheelBottomSpoke,
    wheelHubDomeLathe,
    paddleShifterL,
    paddleShifterR,
    rotaryDialLathe,
    miniDialLathe,
    toggleGuardGeo,
    startButtonBezelLathe,
    centerTunnelArch,
    tunnelStitchL,
    tunnelStitchR,
    pleatedShiftBootLathe,
    teardropKnobLathe,
    handbrakeStalkGeo,
    handbrakeGripLathe,
    seatCarbonShell,
    seatSideBolsterL,
    seatSideBolsterR,
    seatPipingL,
    seatPipingR,
    harnessSlotOval,
    harnessStrapCurveL,
    harnessStrapCurveR,
    lapBeltL,
    lapBeltR,
    antiSubStrap,
    camlockBuckleLathe,
    doorCardSculpted,
    doorUpperBolsterGeo,
    doorPocketGeo,
    doorStitchCurve,
    doorStitchCurveLower,
    speakerBezelLathe,
    aPillarL,
    aPillarR,
    bPillarL,
    bPillarR,
    headlinerShellGeo,
    pedalPlateGeo,
    pedalArmTube,
  ];

  return {
    upperDashCowl,
    midDashCarbon,
    lowerDashBulkhead,
    dashAmbientTube,
    dashStitchTube,
    turbineOuterLathe,
    turbineKnobLathe,
    bigDialBowlLathe,
    smallDialBowlLathe,
    needleTachGeo,
    needleSpeedoGeo,
    clusterCurvedGlass,
    mfdRecessedBezel,
    wheelDShapeRim,
    wheelInnerStitch,
    wheelThumbGripL,
    wheelThumbGripR,
    wheelTopMarkerArc,
    wheelSideSpokeL,
    wheelSideSpokeR,
    wheelBottomSpoke,
    wheelHubDomeLathe,
    paddleShifterL,
    paddleShifterR,
    rotaryDialLathe,
    miniDialLathe,
    toggleGuardGeo,
    startButtonBezelLathe,
    centerTunnelArch,
    tunnelStitchL,
    tunnelStitchR,
    pleatedShiftBootLathe,
    teardropKnobLathe,
    handbrakeStalkGeo,
    handbrakeGripLathe,
    seatCarbonShell,
    seatSideBolsterL,
    seatSideBolsterR,
    seatPipingL,
    seatPipingR,
    harnessSlotOval,
    harnessStrapCurveL,
    harnessStrapCurveR,
    lapBeltL,
    lapBeltR,
    antiSubStrap,
    camlockBuckleLathe,
    doorCardSculpted,
    doorUpperBolsterGeo,
    doorPocketGeo,
    doorStitchCurve,
    doorStitchCurveLower,
    speakerBezelLathe,
    aPillarL,
    aPillarR,
    bPillarL,
    bPillarR,
    headlinerShellGeo,
    pedalPlateGeo,
    pedalArmTube,
    dispose: () => {
      allGeos.forEach((g) => g.dispose());
    },
  };
}

/**
 * Deep Turbine Air Vent with LatheGeometry gunmetal barrel, red inner ring, angled louvers & Lathe knob.
 */
function SculptedTurbineVent({
  position,
  rotation = [0, 0, 0],
  scale = 1,
  mats,
  geos,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  mats: CockpitMaterials;
  geos: CockpitGeometries;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Deep Lathe gunmetal outer barrel */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geos.turbineOuterLathe}
        material={mats.gunmetal}
      />
      {/* Anodized crimson inner ring */}
      <mesh position={[0, 0, 0.022]} material={mats.nismoRed}>
        <torusGeometry args={[0.036, 0.0028, 12, 32]} />
      </mesh>
      {/* Dark interior air duct cavity */}
      <mesh position={[0, 0, 0.005]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.033, 0.03, 0.012, 24]} />
        <meshStandardMaterial color="#030406" roughness={0.95} />
      </mesh>
      {/* 6 Angled Turbine Louver Blades (RoundedBox) */}
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <group
          key={idx}
          position={[0, 0, 0.014]}
          rotation={[0, 0, (idx * Math.PI) / 3]}
        >
          <RoundedBox
            args={[0.062, 0.0032, 0.008]}
            radius={0.0012}
            smoothness={3}
            rotation={[0.35, 0, 0]}
            material={mats.brushedTitanium}
          />
        </group>
      ))}
      {/* Sculpted Lathe Center Adjuster Knob */}
      <mesh
        position={[0, 0, 0.016]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geos.turbineKnobLathe}
        material={mats.brushedTitanium}
      />
    </group>
  );
}

/**
 * Anatomical NISMO Recaro Racing Bucket Seat:
 * - Glossy dry-carbon S-curve spine rear shell (ExtrudeGeometry)
 * - Hug-forward Alcantara side bolsters + continuous red piping (TubeGeometry)
 * - 5 Segmented Perforated Nappa Leather center cushions (RoundedBox) with recessed shadow gaps
 * - Oval gunmetal harness pass-through bezels + curved 4-point red harness straps + Lathe camlock buckle
 */
function AnatomicalBucketSeat({
  xPos,
  mats,
  geos,
}: {
  xPos: number;
  mats: CockpitMaterials;
  geos: CockpitGeometries;
}) {
  return (
    <group
      position={[xPos, 0.24, -0.02]}
      name={`recaro-bucket-seat-${xPos > 0 ? "driver" : "passenger"}`}
    >
      {/* Sculpted Glossy Dry-Carbon S-Curve Spine Monocoque Rear Shell */}
      <mesh geometry={geos.seatCarbonShell} material={mats.carbon} />

      {/* Hug-Forward Alcantara Side Bolsters (Shoulder, Waist, Thigh) */}
      <mesh geometry={geos.seatSideBolsterL} material={mats.alcantara} />
      <mesh geometry={geos.seatSideBolsterR} material={mats.alcantara} />

      {/* Continuous NISMO Red Piping Tracing Both Bolster Silhouettes */}
      <mesh geometry={geos.seatPipingL} material={mats.nismoRed} />
      <mesh geometry={geos.seatPipingR} material={mats.nismoRed} />

      {/* === Segmented Perforated Nappa Leather Center Cushions (Distinct Shadow Gaps) === */}
      {/* 1. Front Extendable Thigh Support Pad */}
      <RoundedBox
        args={[0.285, 0.068, 0.145]}
        radius={0.024}
        smoothness={4}
        position={[0, 0.145, 0.215]}
        rotation={[-0.14, 0, 0]}
        material={mats.perforatedNappa}
      />
      {/* 2. Main Pelvis Seat Cushion */}
      <RoundedBox
        args={[0.285, 0.062, 0.235]}
        radius={0.024}
        smoothness={4}
        position={[0, 0.132, 0.015]}
        rotation={[-0.08, 0, 0]}
        material={mats.perforatedNappa}
      />
      {/* 3. Lower Lumbar Cushion Segment */}
      <RoundedBox
        args={[0.275, 0.185, 0.062]}
        radius={0.022}
        smoothness={4}
        position={[0, 0.275, -0.175]}
        rotation={[-0.18, 0, 0]}
        material={mats.perforatedNappa}
      />
      {/* 4. Mid/Upper Thoracic Backrest Cushion Segment */}
      <RoundedBox
        args={[0.27, 0.24, 0.06]}
        radius={0.022}
        smoothness={4}
        position={[0, 0.505, -0.232]}
        rotation={[-0.26, 0, 0]}
        material={mats.perforatedNappa}
      />
      {/* 5. Contoured Alcantara Headrest Pad with Subtle Red NISMO Shoulder Accent */}
      <RoundedBox
        args={[0.24, 0.165, 0.072]}
        radius={0.028}
        smoothness={4}
        position={[0, 0.845, -0.312]}
        rotation={[-0.12, 0, 0]}
        material={mats.alcantara}
      />

      {/* Oval Gunmetal Harness Pass-Through Bezels in Upper Shoulder Zone */}
      {[-0.088, 0.088].map((slotX) => (
        <mesh
          key={`harness-bezel-${slotX}`}
          position={[slotX, 0.725, -0.305]}
          rotation={[-0.24, 0, 0]}
          geometry={geos.harnessSlotOval}
          material={mats.gunmetal}
        />
      ))}

      {/* 5-Point FIA Red Racing Harness: Shoulder Straps wrapped to Roll Cage Harness Bar + Lap Belts + Anti-Sub Strap */}
      <mesh
        geometry={geos.harnessStrapCurveL}
        scale={[1.45, 1, 0.42]}
        material={mats.beltRed}
      />
      <mesh
        geometry={geos.harnessStrapCurveR}
        scale={[1.45, 1, 0.42]}
        material={mats.beltRed}
      />
      <mesh
        geometry={geos.lapBeltL}
        scale={[1, 0.55, 1.25]}
        material={mats.beltRed}
      />
      <mesh
        geometry={geos.lapBeltR}
        scale={[1, 0.55, 1.25]}
        material={mats.beltRed}
      />
      <mesh
        geometry={geos.antiSubStrap}
        scale={[1.5, 1, 0.45]}
        material={mats.beltRed}
      />

      {/* Recessed Anti-Submarine Pass-Through Bezel in Front Center Cushion */}
      <RoundedBox
        args={[0.064, 0.012, 0.036]}
        radius={0.004}
        smoothness={3}
        position={[0, 0.148, 0.088]}
        rotation={[-0.12, 0, 0]}
        material={mats.gunmetal}
      />

      {/* Padded Racing Shoulder Pads with Crisp White-Red NISMO Accent Stripes */}
      {[-0.086, 0.086].map((sx) => (
        <group
          key={`shoulder-pad-${sx}`}
          position={[sx, 0.585, -0.214]}
          rotation={[-0.25, 0, 0]}
        >
          <RoundedBox
            args={[0.062, 0.145, 0.022]}
            radius={0.008}
            smoothness={3}
            material={mats.alcantara}
          />
          {/* White + Red Racing Accent Bars on Shoulder Pad */}
          <RoundedBox
            args={[0.044, 0.012, 0.004]}
            radius={0.0015}
            smoothness={2}
            position={[0, 0.025, 0.011]}
            material={mats.chrome}
          />
          <RoundedBox
            args={[0.044, 0.014, 0.004]}
            radius={0.0015}
            smoothness={2}
            position={[0, -0.002, 0.011]}
            material={mats.nismoRed}
          />
        </group>
      ))}

      {/* Brushed-Titanium Harness Adjuster Buckles below Shoulder Pads */}
      {[-0.076, 0.076].map((ax) => (
        <RoundedBox
          key={`adj-${ax}`}
          args={[0.056, 0.022, 0.012]}
          radius={0.004}
          smoothness={3}
          position={[ax, 0.43, -0.175]}
          rotation={[-0.26, 0, 0]}
          material={mats.brushedTitanium}
        />
      ))}

      {/* Central CNC Rotary Cam-Lock Racing Buckle (LatheGeometry + Anodized Red Release Lever) */}
      <group position={[0, 0.205, -0.05]} rotation={[0.45, 0, 0]}>
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.camlockBuckleLathe}
          material={mats.brushedTitanium}
        />
        {/* Anodized Red Rotary Release Center Cap */}
        <mesh
          position={[0, 0, 0.018]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.nismoRed}
        >
          <cylinderGeometry args={[0.019, 0.019, 0.006, 28]} />
        </mesh>
        {/* Rotary Release Thumb Lever */}
        <RoundedBox
          args={[0.046, 0.012, 0.008]}
          radius={0.003}
          smoothness={3}
          position={[0, 0, 0.021]}
          rotation={[0, 0, 0.28]}
          material={mats.nismoRed}
        />
      </group>
    </group>
  );
}

/**
 * Overhauled Organic Ultra-Realistic GT-R R35 NISMO Cockpit Interior (Zero Raw BoxGeometry!):
 * Built exclusively with ExtrudeGeometry (Bezier curves + bevels), RoundedBox, LatheGeometry (32+ segs),
 * and TubeGeometry (CatmullRomCurve3) + High-Res Procedural PBR Textures.
 */
export interface CockpitInteriorProps {
  /** Only powers cabin point lights while inside Cockpit POV or Free Orbit Mode */
  isCabinLightActive?: boolean;
}

export default function CockpitInterior({
  isCabinLightActive = true,
}: CockpitInteriorProps) {
  const { engineState, telemetryRef, toggleEngine } = useEngineAudio();

  const tachNeedleRef = useRef<THREE.Group>(null);
  const shiftLedsRef = useRef<THREE.Group>(null);
  const startBtnMeshRef = useRef<THREE.Mesh>(null);
  const startRingMeshRef = useRef<THREE.Mesh>(null);
  const [isStartHovered, setIsStartHovered] = useState(false);

  const isStartHoveredRef = useRef(false);
  const isEngineOnRef = useRef(false);

  useEffect(() => {
    isStartHoveredRef.current = isStartHovered;
    return () => {
      document.body.style.cursor = "";
    };
  }, [isStartHovered]);

  useEffect(() => {
    isEngineOnRef.current = engineState !== "OFF";
  }, [engineState]);

  const { mats, geos, cleanup } = useMemo(() => {
    const alcantaraTex = createLeatherAlcantaraTextures("alcantara", 12, 12);
    const leatherTex = createLeatherAlcantaraTextures("leather", 10, 10);
    const perfNappaTex = createPerforatedAlcantaraTextures(6, 9);
    const carbonTex = createCarbonFiberTextures(14, 14);
    const brushedTiTex = createBrushedTitaniumTextures(4, 4);
    const knurlTex = createDiamondKnurlTextures(10, 2);
    const redStitchTex = createDoubleRedStitchTexture(18, 1);
    const speakerTex = createSpeakerGrilleTexture();
    const gaugeTex = createCockpitGaugeTexture();
    const mfdTex = createCockpitMfdTexture();

    const alcantara = new THREE.MeshStandardMaterial({
      color: "#0A0B0F",
      normalMap: alcantaraTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      bumpMap: alcantaraTex.bumpMap,
      bumpScale: 0.01,
      roughnessMap: alcantaraTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.72,
    });

    const leather = new THREE.MeshStandardMaterial({
      color: "#0D0E12",
      normalMap: leatherTex.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      bumpMap: leatherTex.bumpMap,
      bumpScale: 0.012,
      roughnessMap: leatherTex.roughnessMap,
      roughness: 0.7,
      metalness: 0.08,
      envMapIntensity: 0.95,
    });

    const perforatedNappa = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: perfNappaTex.map,
      normalMap: perfNappaTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      bumpMap: perfNappaTex.bumpMap,
      bumpScale: 0.016,
      roughnessMap: perfNappaTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.06,
      envMapIntensity: 0.85,
    });

    const carbon = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: carbonTex.map,
      bumpMap: carbonTex.bumpMap,
      bumpScale: 0.012,
      normalMap: carbonTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: carbonTex.roughnessMap,
      roughness: 0.34,
      metalness: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.7,
    });

    const nismoRed = new THREE.MeshPhysicalMaterial({
      color: "#D90429",
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.55,
    });

    const redAmbientGlow = new THREE.MeshStandardMaterial({
      color: "#D90429",
      emissive: new THREE.Color("#FF002A"),
      emissiveIntensity: 1.15,
      roughness: 0.2,
      toneMapped: false,
    });

    const redStitch = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: redStitchTex.map,
      bumpMap: redStitchTex.bumpMap,
      bumpScale: 0.012,
      roughnessMap: redStitchTex.roughnessMap,
      roughness: 0.55,
      metalness: 0.08,
    });

    const brushedTitanium = new THREE.MeshStandardMaterial({
      color: "#c2ccdc",
      map: brushedTiTex.map,
      normalMap: brushedTiTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: brushedTiTex.roughnessMap,
      metalness: 0.94,
      roughness: 0.24,
      envMapIntensity: 1.7,
    });

    const knurledMetal = new THREE.MeshStandardMaterial({
      color: "#cfd8e6",
      map: knurlTex.map,
      normalMap: knurlTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      bumpMap: knurlTex.bumpMap,
      bumpScale: 0.018,
      roughnessMap: knurlTex.roughnessMap,
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.65,
    });

    const gunmetal = new THREE.MeshStandardMaterial({
      color: "#252a36",
      normalMap: brushedTiTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.45,
    });

    const chrome = new THREE.MeshStandardMaterial({
      color: "#dce4f2",
      metalness: 0.98,
      roughness: 0.08,
      envMapIntensity: 1.9,
    });

    const curvedGlass = new THREE.MeshPhysicalMaterial({
      color: "#090d16",
      metalness: 0.12,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.16,
      envMapIntensity: 2.2,
      side: THREE.DoubleSide,
    });

    const beltRed = new THREE.MeshStandardMaterial({
      color: "#c90425",
      roughness: 0.72,
      metalness: 0.05,
    });

    const speakerGrille = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: speakerTex.map,
      bumpMap: speakerTex.bumpMap,
      bumpScale: 0.016,
      metalness: 0.72,
      roughness: 0.42,
    });

    const gaugeEmissive = new THREE.MeshStandardMaterial({
      map: gaugeTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: gaugeTex,
      emissiveIntensity: 1.38,
      roughness: 0.2,
      metalness: 0.08,
      toneMapped: false,
    });

    const mfdEmissive = new THREE.MeshStandardMaterial({
      map: mfdTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: mfdTex,
      emissiveIntensity: 1.3,
      roughness: 0.18,
      metalness: 0.08,
      toneMapped: false,
    });

    const needleRed = new THREE.MeshStandardMaterial({
      color: "#FF1E38",
      emissive: new THREE.Color("#FF1E38"),
      emissiveIntensity: 2.6,
      roughness: 0.2,
      toneMapped: false,
    });

    const startBtnGlow = new THREE.MeshStandardMaterial({
      color: "#FF0022",
      emissive: new THREE.Color("#FF0022"),
      emissiveIntensity: 2.3,
      roughness: 0.18,
      toneMapped: false,
    });

    const allMaterials: CockpitMaterials = {
      alcantara,
      leather,
      perforatedNappa,
      carbon,
      nismoRed,
      redAmbientGlow,
      redStitch,
      brushedTitanium,
      knurledMetal,
      gunmetal,
      chrome,
      curvedGlass,
      beltRed,
      speakerGrille,
      gaugeEmissive,
      mfdEmissive,
      needleRed,
      startBtnGlow,
    };

    const builtGeos = buildCockpitGeometries();

    return {
      mats: allMaterials,
      geos: builtGeos,
      cleanup: () => {
        alcantaraTex.dispose();
        leatherTex.dispose();
        perfNappaTex.dispose();
        carbonTex.dispose();
        brushedTiTex.dispose();
        knurlTex.dispose();
        redStitchTex.dispose();
        speakerTex.dispose();
        gaugeTex.dispose();
        mfdTex.dispose();
        Object.values(allMaterials).forEach((m) => m.dispose());
        builtGeos.dispose();
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  // Real-time 60 FPS Tachometer Needle, 8-LED Shift Light Bar & Start/Stop Button Glow
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const { rpm } = telemetryRef.current;

    // 1. Linear Tachometer Needle mapping: 0 RPM (+135° / +0.75π) -> 9,000 RPM (-135° / -0.75π)
    if (tachNeedleRef.current) {
      const rpmFrac = THREE.MathUtils.clamp(rpm / 9000, 0, 1);
      tachNeedleRef.current.rotation.z =
        Math.PI * 0.75 - rpmFrac * Math.PI * 1.5;
    }

    // 2. Dynamic 8-LED Shift Light Bar driven by real-time RPM & Hold-to-Rev Redline Limiter
    //    < 3,500: dark | 3,500–5,000: LEDs 1–3 green | 5,000–6,300: LEDs 4–6 amber | > 6,300: ALL 8 LEDs rapid red shift flash
    if (shiftLedsRef.current) {
      const isShiftFlash = rpm > 6300;
      const flashOn = Math.sin(t * 44) > 0;
      const baseColors = [
        "#00FF66",
        "#00FF66",
        "#00FF66",
        "#FFB000",
        "#FFB000",
        "#FFB000",
        "#FF0022",
        "#FF0022",
      ];

      shiftLedsRef.current.children.forEach((child, idx) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mat = child.material as THREE.MeshStandardMaterial;

        if (isShiftFlash) {
          mat.emissive.set("#FF0022");
          mat.emissiveIntensity = flashOn ? 4.8 : 0.14;
        } else if (rpm >= 5000) {
          mat.emissive.set(baseColors[idx] ?? "#FFB000");
          mat.emissiveIntensity = idx < 6 ? 3.2 : 0.04;
        } else if (rpm >= 3500) {
          mat.emissive.set(baseColors[idx] ?? "#00FF66");
          mat.emissiveIntensity = idx < 3 ? 3.0 : 0.04;
        } else {
          mat.emissive.set(baseColors[idx] ?? "#00FF66");
          mat.emissiveIntensity = 0.04;
        }
      });
    }

    // 3. Engine Start/Stop Button Hover & Running Illumination Ring
    const engineOn = isEngineOnRef.current;
    const hovered = isStartHoveredRef.current;

    if (startBtnMeshRef.current) {
      const mat = startBtnMeshRef.current.material as THREE.MeshStandardMaterial;
      const pulse = engineOn ? 0.35 * Math.sin(t * 4.5) : 0;
      mat.emissiveIntensity = (engineOn ? 2.8 : 1.1) + (hovered ? 1.2 : 0) + pulse;
    }

    if (startRingMeshRef.current) {
      const mat = startRingMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = engineOn
        ? 3.4 + 0.6 * Math.sin(t * 5.0)
        : hovered
          ? 1.4
          : 0.08;
    }
  });

  const wheelButtons: Array<{ pos: [number, number, number]; color: string }> = [
    { pos: [-0.088, 0.015, -0.002], color: "#FF1E38" },
    { pos: [-0.088, -0.011, -0.002], color: "#E5A93B" },
    { pos: [0.088, 0.015, -0.002], color: "#00B4FF" },
    { pos: [0.088, -0.011, -0.002], color: "#F4F6FA" },
  ];

  // 8 Shift Light LEDs: 1–3 Green, 4–6 Amber, 7–8 Crimson Red
  const shiftLedColors = [
    "#00FF66",
    "#00FF66",
    "#00FF66",
    "#FFB000",
    "#FFB000",
    "#FFB000",
    "#FF0022",
    "#FF0022",
  ];

  return (
    <group name="gtr-organic-cockpit-interior">
      {/* === CABIN LIGHTING (Powered only during Cockpit POV or Free Orbit for GPU savings) === */}
      {isCabinLightActive && (
        <>
          <pointLight
            position={[0, 1.09, -0.05]}
            color="#ff4252"
            intensity={0.44}
            distance={2.2}
            decay={2}
          />
          <pointLight
            position={[0.15, 0.92, 0.32]}
            color="#dbe9ff"
            intensity={0.34}
            distance={1.8}
            decay={2}
          />
        </>
      )}

      {/* === FLOORPAN, REAR BULKHEAD & A/B-PILLARS === */}
      <RoundedBox
        args={[1.44, 0.036, 1.88]}
        radius={0.012}
        smoothness={4}
        position={[0, 0.235, -0.18]}
        material={mats.alcantara}
      />
      <RoundedBox
        args={[1.38, 0.76, 0.065]}
        radius={0.025}
        smoothness={4}
        position={[0, 0.58, -1.04]}
        material={mats.alcantara}
      />

      {/* Alcantara-Wrapped Interior A-Pillars & B-Pillars */}
      <mesh geometry={geos.aPillarL} material={mats.alcantara} />
      <mesh geometry={geos.aPillarR} material={mats.alcantara} />
      <mesh geometry={geos.bPillarL} material={mats.alcantara} />
      <mesh geometry={geos.bPillarR} material={mats.alcantara} />

      {/* === 1B. SCULPTED ALCANTARA HEADLINER, SUN VISORS, REARVIEW MIRROR & MAP-LIGHT CONSOLE === */}
      <group name="sculpted-alcantara-headliner">
        {/* Vaulted Dark Charcoal Alcantara Ceiling Dome (DoubleSide, zero garage light leak) */}
        <mesh geometry={geos.headlinerShellGeo}>
          <meshStandardMaterial
            color="#0A0B0E"
            normalMap={mats.alcantara.normalMap}
            normalScale={mats.alcantara.normalScale}
            roughnessMap={mats.alcantara.roughnessMap}
            roughness={0.9}
            metalness={0.03}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Pair of Folded Alcantara Sun Visors at Top Windshield Header */}
        {[0.295, -0.295].map((vx) => (
          <group
            key={`sun-visor-${vx}`}
            position={[vx, 1.138, 0.145]}
            rotation={[0.32, 0, vx > 0 ? -0.04 : 0.04]}
          >
            <RoundedBox
              args={[0.31, 0.018, 0.115]}
              radius={0.008}
              smoothness={3}
              material={mats.alcantara}
            />
            {/* Pivot Clip */}
            <mesh
              position={[vx > 0 ? -0.145 : 0.145, 0.012, 0.03]}
              material={mats.gunmetal}
            >
              <cylinderGeometry args={[0.007, 0.007, 0.022, 12]} />
            </mesh>
          </group>
        ))}

        {/* Overhead Map-Light Console Bezel with 2 Tactile Map-Light Buttons */}
        <group position={[0, 1.178, 0.02]} rotation={[0.14, 0, 0]}>
          <RoundedBox
            args={[0.165, 0.022, 0.135]}
            radius={0.009}
            smoothness={4}
            material={mats.gunmetal}
          />
          {[-0.036, 0.036].map((mx, idx) => (
            <group key={`map-btn-${idx}`} position={[mx, -0.012, 0.018]}>
              <RoundedBox
                args={[0.036, 0.006, 0.028]}
                radius={0.002}
                smoothness={2}
                material={mats.brushedTitanium}
              />
            </group>
          ))}
        </group>

        {/* Suspended Interior Rearview Mirror with Reflective Mirror Glass */}
        <group position={[0, 1.072, 0.215]}>
          {/* Windshield Mounting Stalk */}
          <mesh position={[0, 0.045, 0.022]} rotation={[0.45, 0, 0]} material={mats.gunmetal}>
            <cylinderGeometry args={[0.007, 0.009, 0.088, 12]} />
          </mesh>
          {/* Aerodynamic Mirror Housing */}
          <RoundedBox
            args={[0.195, 0.056, 0.024]}
            radius={0.01}
            smoothness={4}
            rotation={[0.06, 0, 0]}
            material={mats.gunmetal}
          />
          {/* Thin Reflective Mirror Face (faces rearward toward driver eyes) */}
          <mesh position={[0, 0, -0.0125]} rotation={[0.06, Math.PI, 0]}>
            <planeGeometry args={[0.178, 0.044]} />
            <meshPhysicalMaterial
              color="#c8d6e8"
              metalness={0.98}
              roughness={0.04}
              clearcoat={1.0}
              envMapIntensity={2.0}
            />
          </mesh>
        </group>
      </group>

      {/* Track-Spec Rear Cabin Pack: NISMO Red Half Roll Cage, Twin NOS System & Dual 12" Subwoofers + Red Neon Pulse */}
      <CockpitRearPack isCabinLightActive={isCabinLightActive} />

      {/* === 8. UPGRADED 3D SCULPTED DOOR PANELS (LEFT & RIGHT) === */}
      {[0.715, -0.715].map((doorX) => {
        const inward = doorX > 0 ? -1 : 1;
        return (
          <group key={`door-card-${doorX}`} position={[doorX, 0.54, 0.06]}>
            {/* Sculpted ExtrudeGeometry Leather Door Card Base */}
            <mesh geometry={geos.doorCardSculpted} material={mats.leather} />

            {/* Sculpted Upper Dark Alcantara Bolster (ExtrudeGeometry) */}
            <mesh
              position={[inward * 0.016, 0, 0]}
              geometry={geos.doorUpperBolsterGeo}
              material={mats.alcantara}
            />

            {/* Double Red Contrast Stitching Along Upper Alcantara Beltline */}
            <mesh
              position={[inward * 0.034, 0, 0]}
              geometry={geos.doorStitchCurve}
              material={mats.redStitch}
            />
            <mesh
              position={[inward * 0.035, 0, 0]}
              geometry={geos.doorStitchCurveLower}
              material={mats.redStitch}
            />

            {/* Recessed Mid-Panel 2x2 Twill Carbon Fiber Insert */}
            <RoundedBox
              args={[0.024, 0.11, 0.88]}
              radius={0.008}
              smoothness={4}
              position={[inward * 0.026, 0.082, 0.04]}
              material={mats.carbon}
            />

            {/* Ergonomic Padded Contoured Armrest + Angled Elbow Bolster */}
            <RoundedBox
              args={[0.068, 0.072, 0.74]}
              radius={0.024}
              smoothness={4}
              position={[inward * 0.044, -0.045, 0.02]}
              material={mats.alcantara}
            />

            {/* Power Window Switch Cluster on Armrest Front with 2 Glowing Micro Red LEDs */}
            <group position={[inward * 0.048, -0.004, 0.22]}>
              <RoundedBox
                args={[0.042, 0.014, 0.115]}
                radius={0.005}
                smoothness={3}
                material={mats.gunmetal}
              />
              {[-0.024, 0.024].map((wz, wIdx) => (
                <group key={`win-sw-${wIdx}`} position={[0, 0.009, wz]}>
                  <RoundedBox
                    args={[0.018, 0.01, 0.026]}
                    radius={0.003}
                    smoothness={2}
                    material={mats.brushedTitanium}
                  />
                  {/* Glowing Micro Red Window Switch LED */}
                  <mesh position={[0, 0.006, 0]}>
                    <sphereGeometry args={[0.0028, 10, 10]} />
                    <meshStandardMaterial
                      color="#FF0022"
                      emissive="#FF0022"
                      emissiveIntensity={3.2}
                      toneMapped={false}
                    />
                  </mesh>
                </group>
              ))}
            </group>

            {/* Recessed Brushed-Titanium Door Pull Handle inside Dark Bezel Pocket */}
            <group position={[inward * 0.028, 0.128, 0.25]}>
              <RoundedBox
                args={[0.022, 0.048, 0.135]}
                radius={0.008}
                smoothness={4}
                material={mats.gunmetal}
              />
              <RoundedBox
                args={[0.014, 0.036, 0.112]}
                radius={0.005}
                smoothness={3}
                position={[inward * 0.005, 0, 0]}
                material={mats.alcantara}
              />
              <RoundedBox
                args={[0.014, 0.016, 0.095]}
                radius={0.006}
                smoothness={4}
                position={[inward * 0.012, 0, 0]}
                material={mats.brushedTitanium}
              />
            </group>

            {/* Sculpted Lower Door Map Pocket (ExtrudeGeometry) */}
            <mesh
              position={[inward * 0.024, 0, 0]}
              geometry={geos.doorPocketGeo}
              material={mats.leather}
            />

            {/* Circular Perforated Metallic Speaker Grille + Lathe Gunmetal Bezel */}
            <group
              position={[inward * 0.028, -0.15, 0.34]}
              rotation={[0, inward > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            >
              <mesh
                rotation={[Math.PI / 2, 0, 0]}
                geometry={geos.speakerBezelLathe}
                material={mats.gunmetal}
              />
              <mesh position={[0, 0, 0.009]} material={mats.speakerGrille}>
                <circleGeometry args={[0.074, 32]} />
              </mesh>
              <mesh position={[0, 0, 0.014]} material={mats.nismoRed}>
                <torusGeometry args={[0.076, 0.0022, 10, 32]} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* === 8B. 3 DRILLED ALUMINUM RACING PEDALS (DRIVER FOOTWELL) === */}
      <group name="racing-aluminum-pedals" position={[0.35, 0.32, 0.67]}>
        {[
          { x: 0.135, scaleY: 1.12, rotX: -0.35 }, // Dead-pedal footrest
          { x: 0.015, scaleY: 0.96, rotX: -0.28 }, // Brake pedal
          { x: -0.095, scaleY: 1.18, rotX: -0.25 }, // Throttle pedal
        ].map((p, idx) => (
          <group
            key={`pedal-${idx}`}
            position={[p.x, 0.04, 0]}
            rotation={[p.rotX, Math.PI, 0]}
          >
            <mesh
              scale={[1, p.scaleY, 1]}
              geometry={geos.pedalPlateGeo}
              material={mats.brushedTitanium}
            />
            {idx > 0 && (
              <mesh geometry={geos.pedalArmTube} material={mats.gunmetal} />
            )}
          </group>
        ))}
      </group>

      {/* === 3. SCULPTED MULTI-TIER DASHBOARD & 4 TURBINE AIR VENTS === */}
      <group name="sculpted-dashboard">
        {/* Upper Sweeping Alcantara Cowl with Arched Gauge Binnacle */}
        <mesh
          position={[0, 0, 0.515]}
          geometry={geos.upperDashCowl}
          material={mats.alcantara}
        />

        {/* Mid-Tier Curved 2x2 Carbon Fiber Fascia */}
        <mesh
          position={[0, 0, 0.525]}
          geometry={geos.midDashCarbon}
          material={mats.carbon}
        />

        {/* Lower Sculpted Leather Bulkhead */}
        <mesh
          position={[0, 0, 0.555]}
          geometry={geos.lowerDashBulkhead}
          material={mats.leather}
        />

        {/* Recessed Groove Thin Crimson Ambient Light Strip + Double Red Stitching Seam */}
        <mesh geometry={geos.dashAmbientTube} material={mats.redAmbientGlow} />
        <mesh geometry={geos.dashStitchTube} material={mats.redStitch} />

        {/* 4 Deep Turbine Air Vents (LatheGeometry Barrels + Red Inner Rings) */}
        <SculptedTurbineVent
          position={[0.6, 0.72, 0.522]}
          rotation={[0, Math.PI + 0.14, 0]}
          mats={mats}
          geos={geos}
        />
        <SculptedTurbineVent
          position={[0.165, 0.73, 0.528]}
          rotation={[0, Math.PI + 0.06, 0]}
          scale={0.82}
          mats={mats}
          geos={geos}
        />
        <SculptedTurbineVent
          position={[-0.165, 0.73, 0.528]}
          rotation={[0, Math.PI - 0.06, 0]}
          scale={0.82}
          mats={mats}
          geos={geos}
        />
        <SculptedTurbineVent
          position={[-0.6, 0.72, 0.522]}
          rotation={[0, Math.PI - 0.14, 0]}
          mats={mats}
          geos={geos}
        />
      </group>

      {/* === 4. DEEP-RECESSED 3-DIAL INSTRUMENT CLUSTER (LATHE BOWLS + CURVED GLASS) === */}
      <group
        name="deep-recessed-cluster"
        position={[0.35, 0.818, 0.545]}
        rotation={[-0.1, Math.PI, 0]}
      >
        {/* High-Res 1024x512 Emissive 3-Dial Backplate */}
        <mesh position={[0, 0, -0.018]} material={mats.gaugeEmissive}>
          <planeGeometry args={[0.312, 0.142]} />
        </mesh>

        {/* 3 Deep-Recessed LatheGeometry Gauge Bowls + Brushed Titanium Rim Bezels */}
        <mesh
          position={[-0.098, -0.004, -0.018]}
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.smallDialBowlLathe}
          material={mats.brushedTitanium}
        />
        <mesh
          position={[0, -0.002, -0.018]}
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.bigDialBowlLathe}
          material={mats.chrome}
        />
        <mesh
          position={[0.098, -0.004, -0.018]}
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.smallDialBowlLathe}
          material={mats.brushedTitanium}
        />

        {/* 3D Tapered Glowing Red Needles + Machined Titanium Center Caps */}
        <group ref={tachNeedleRef} position={[0, -0.002, -0.011]} rotation={[0, 0, Math.PI * 0.75]}>
          <mesh geometry={geos.needleTachGeo} material={mats.needleRed} />
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedTitanium}>
            <cylinderGeometry args={[0.007, 0.008, 0.008, 24]} />
          </mesh>
        </group>

        <group position={[0.098, -0.004, -0.012]} rotation={[0, 0, 2.35]}>
          <mesh geometry={geos.needleSpeedoGeo} material={mats.needleRed} />
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedTitanium}>
            <cylinderGeometry args={[0.0055, 0.0065, 0.007, 24]} />
          </mesh>
        </group>

        {/* Curved Protective Reflective Cluster Glass (Catches Garage Neon Sheen) */}
        <mesh
          position={[0, 0, -0.395]}
          geometry={geos.clusterCurvedGlass}
          material={mats.curvedGlass}
        />

        {/* Top Row of 8 Recessed Cylindrical LED Shift Lights under Binnacle Arch */}
        <group ref={shiftLedsRef} position={[0, 0.068, 0.022]}>
          {shiftLedColors.map((hex, idx) => (
            <mesh
              key={idx}
              position={[(idx - 3.5) * 0.017, 0, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.0042, 0.0042, 0.006, 16]} />
              <meshStandardMaterial
                color={hex}
                emissive={hex}
                emissiveIntensity={1.6}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* === 5. ERGONOMIC D-SHAPE RACING STEERING WHEEL === */}
      <group
        name="ergonomic-dshape-steering-wheel"
        position={[0.35, 0.765, 0.29]}
        rotation={[0.28, 0, 0]}
      >
        {/* Sculpted Tapered Steering Column Shroud */}
        <mesh
          position={[0, 0, 0.13]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.alcantara}
        >
          <cylinderGeometry args={[0.044, 0.056, 0.24, 28]} />
        </mesh>

        {/* D-Shape Flat-Bottom Alcantara Rim (TubeGeometry) */}
        <mesh geometry={geos.wheelDShapeRim} material={mats.alcantara} />

        {/* Inner Double Red Contrast Stitch Seam */}
        <mesh geometry={geos.wheelInnerStitch} material={mats.redStitch} />

        {/* Thickened 10-o'clock & 2-o'clock Perforated Nappa Ergonomic Thumb Grips */}
        <mesh geometry={geos.wheelThumbGripL} material={mats.perforatedNappa} />
        <mesh geometry={geos.wheelThumbGripR} material={mats.perforatedNappa} />

        {/* Flush Inlaid Glossy NISMO Red 12-o'clock Top Center Strip */}
        <mesh geometry={geos.wheelTopMarkerArc} material={mats.nismoRed} />

        {/* 3 Sculpted Curved Carbon & Brushed Titanium Spokes */}
        <mesh position={[0, 0, 0.002]} geometry={geos.wheelSideSpokeL} material={mats.carbon} />
        <mesh position={[0, 0, 0.002]} geometry={geos.wheelSideSpokeR} material={mats.carbon} />
        <mesh
          position={[0, 0, 0.002]}
          geometry={geos.wheelBottomSpoke}
          material={mats.brushedTitanium}
        />

        {/* Contoured Domed Center Hub (LatheGeometry — not a flat cylinder!) */}
        <mesh
          position={[0, 0, 0.018]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={geos.wheelHubDomeLathe}
          material={mats.alcantara}
        />
        <mesh position={[0, 0, -0.018]} material={mats.brushedTitanium}>
          <torusGeometry args={[0.038, 0.0028, 12, 32]} />
        </mesh>
        {/* Recessed Beveled GT-R Center Emblem */}
        <RoundedBox
          args={[0.034, 0.022, 0.006]}
          radius={0.003}
          smoothness={3}
          position={[0, 0, -0.019]}
          material={mats.nismoRed}
        />

        {/* 4 Recessed Beveled Racing Function Buttons */}
        {wheelButtons.map((btn, idx) => (
          <group key={idx} position={btn.pos}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.gunmetal}>
              <cylinderGeometry args={[0.011, 0.012, 0.006, 20]} />
            </mesh>
            <mesh position={[0, 0, -0.003]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.0078, 0.0085, 0.006, 20]} />
              <meshStandardMaterial
                color={btn.color}
                emissive={btn.color}
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
          </group>
        ))}

        {/* Miniature Knurled Rotary Traction/Map Dial on Lower Right Spoke */}
        <group position={[0.048, -0.046, -0.003]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh geometry={geos.miniDialLathe} material={mats.knurledMetal} />
          <mesh position={[0, 0.002, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.redAmbientGlow}>
            <torusGeometry args={[0.0135, 0.0014, 8, 24]} />
          </mesh>
        </group>

        {/* Pair of Curved Swept Brushed-Titanium Paddle Shifters behind Spokes */}
        <mesh
          position={[-0.085, 0.008, 0.032]}
          rotation={[0, 0.16, 0]}
          geometry={geos.paddleShifterL}
          material={mats.brushedTitanium}
        />
        <mesh
          position={[0.085, 0.008, 0.032]}
          rotation={[0, -0.16, 0]}
          geometry={geos.paddleShifterR}
          material={mats.brushedTitanium}
        />
      </group>

      {/* === 4B & 7B. RECESSED GT-R MFD TELEMETRY SCREEN & TACTILE MECHANICAL SWITCHGEAR === */}
      <group
        name="center-mfd-and-switchgear"
        position={[0, 0.71, 0.525]}
        rotation={[-0.14, Math.PI + 0.09, 0]}
      >
        {/* Sculpted Carbon Center Stack Backing Plate (RoundedBox) */}
        <RoundedBox
          args={[0.29, 0.28, 0.026]}
          radius={0.012}
          smoothness={4}
          position={[0, -0.022, -0.015]}
          material={mats.carbon}
        />

        {/* Deeply Recessed Hollow Carbon MFD Bezel (ExtrudeGeometry with cutout) */}
        <group position={[0, 0.048, -0.006]}>
          <mesh geometry={geos.mfdRecessedBezel} material={mats.carbon} />
          {/* Live-Styled 1024x512 Emissive Telemetry Display seated deep inside bezel */}
          <mesh position={[0, 0, 0.006]} material={mats.mfdEmissive}>
            <planeGeometry args={[0.242, 0.118]} />
          </mesh>
          {/* Thin Reflective Anti-Glare Glass Layer */}
          <mesh position={[0, 0, 0.018]} material={mats.curvedGlass}>
            <planeGeometry args={[0.242, 0.118]} />
          </mesh>
        </group>

        {/* Row 1: 3 Diamond-Knurled Aluminum Rotary Dials (LatheGeometry) + Glowing Red Halo Rings */}
        {[-0.078, 0, 0.078].map((dx, idx) => (
          <group key={`knurl-rotary-${idx}`} position={[dx, -0.056, 0.0]}>
            <mesh
              rotation={[Math.PI / 2, 0, 0]}
              geometry={geos.rotaryDialLathe}
              material={mats.knurledMetal}
            />
            <mesh position={[0, 0, 0.003]} material={mats.redAmbientGlow}>
              <torusGeometry args={[0.0225, 0.0018, 10, 32]} />
            </mesh>
            {/* Brushed face cap */}
            <mesh position={[0, 0, 0.0215]} material={mats.gunmetal}>
              <circleGeometry args={[0.014, 24]} />
            </mesh>
          </group>
        ))}

        {/* Row 2: 5 Metallic Aircraft Toggle Switches with Curved Hinged Red Safety Guards */}
        {[-0.09, -0.045, 0, 0.045, 0.09].map((sx, idx) => (
          <group key={`aircraft-toggle-${idx}`} position={[sx, -0.108, 0.0]}>
            {/* Hex machined mounting nut */}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedTitanium}>
              <cylinderGeometry args={[0.0085, 0.0095, 0.008, 6]} />
            </mesh>
            {/* Tapered chrome toggle stalk */}
            <mesh position={[0, 0.004, 0.011]} rotation={[0.38, 0, 0]} material={mats.chrome}>
              <cylinderGeometry args={[0.0022, 0.0038, 0.022, 14]} />
            </mesh>
            {/* Hinged Curved Red Safety Flip Guard on Primary Racing Switches */}
            {(idx === 0 || idx === 2 || idx === 4) && (
              <mesh
                position={[0, 0.006, 0.006]}
                rotation={[-0.62, 0, 0]}
                geometry={geos.toggleGuardGeo}
                material={mats.nismoRed}
              />
            )}
          </group>
        ))}

        {/* Clickable 3D ENGINE START / STOP Push Button with Illuminated Running Ring */}
        <group
          position={[0.104, -0.144, 0.0]}
          onClick={(e) => {
            e.stopPropagation();
            void toggleEngine();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setIsStartHovered(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setIsStartHovered(false);
            document.body.style.cursor = "";
          }}
        >
          <mesh
            rotation={[Math.PI / 2, 0, 0]}
            geometry={geos.startButtonBezelLathe}
            material={mats.chrome}
          />
          {/* Illuminated Crimson Status Ring encircling Start/Stop Button */}
          <mesh ref={startRingMeshRef} position={[0, 0, 0.009]}>
            <torusGeometry args={[0.0172, 0.0018, 12, 32]} />
            <meshStandardMaterial
              color="#FF0022"
              emissive="#FF0022"
              emissiveIntensity={0.08}
              toneMapped={false}
            />
          </mesh>
          <mesh
            ref={startBtnMeshRef}
            position={[0, 0, 0.005]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.startBtnGlow}
          >
            <cylinderGeometry args={[0.0148, 0.0148, 0.006, 32]} />
          </mesh>
        </group>
      </group>

      {/* === 7. SCULPTED CENTER TUNNEL, TRANSMISSION & R35 SETUP SWITCHES === */}
      <group name="sculpted-center-tunnel">
        {/* Wide Curved Arched Leather Center Tunnel (ExtrudeGeometry) */}
        <mesh
          position={[0, 0, -0.56]}
          geometry={geos.centerTunnelArch}
          material={mats.leather}
        />

        {/* Curved Beveled Carbon Upper Console Deck (RoundedBox) */}
        <RoundedBox
          args={[0.235, 0.024, 0.96]}
          radius={0.01}
          smoothness={4}
          position={[0, 0.548, -0.04]}
          material={mats.carbon}
        />

        {/* Padded Leather Knee Bolsters on Left & Right Sides of Tunnel */}
        {[-0.145, 0.145].map((kx) => (
          <RoundedBox
            key={`knee-pad-${kx}`}
            args={[0.045, 0.14, 0.46]}
            radius={0.02}
            smoothness={4}
            position={[kx, 0.475, 0.22]}
            rotation={[0, 0, kx > 0 ? -0.14 : 0.14]}
            material={mats.alcantara}
          />
        ))}

        {/* Continuous Double Red Contrast Stitching Along Tunnel Edges */}
        <mesh geometry={geos.tunnelStitchL} material={mats.redStitch} />
        <mesh geometry={geos.tunnelStitchR} material={mats.redStitch} />

        {/* 3 Iconic R35 Setup Switches (TRANSMISSION · SUSPENSION · VDC-R) in Recessed Housing */}
        <group position={[0, 0.562, 0.36]}>
          <RoundedBox
            args={[0.19, 0.018, 0.068]}
            radius={0.007}
            smoothness={4}
            material={mats.gunmetal}
          />
          {[
            { x: -0.058, led: "#E5A93B" },
            { x: 0, led: "#FF1E38" },
            { x: 0.058, led: "#00F0FF" },
          ].map((sw, idx) => (
            <group key={`r35-sw-${idx}`} position={[sw.x, 0.012, 0]}>
              <RoundedBox
                args={[0.028, 0.016, 0.036]}
                radius={0.004}
                smoothness={3}
                rotation={[0.22, 0, 0]}
                material={mats.brushedTitanium}
              />
              <mesh position={[0, 0.009, 0.018]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.004, 16]} />
                <meshStandardMaterial
                  color={sw.led}
                  emissive={sw.led}
                  emissiveIntensity={2.3}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}
        </group>

        {/* Pleated Leather Shift Boot & Teardrop Carbon/Red Racing Shift Knob */}
        <group position={[-0.01, 0.56, 0.21]}>
          {/* Machined Brushed-Titanium Shifter Surround Ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedTitanium}>
            <torusGeometry args={[0.052, 0.006, 14, 36]} />
          </mesh>
          {/* Wrinkled/Pleated Leather Shift Boot (LatheGeometry 36 segs) */}
          <mesh geometry={geos.pleatedShiftBootLathe} material={mats.leather} />
          {/* Brushed Titanium Shifter Shaft */}
          <mesh position={[0, 0.11, 0]} material={mats.brushedTitanium}>
            <cylinderGeometry args={[0.0075, 0.009, 0.05, 20]} />
          </mesh>
          {/* Anodized Red Collar Ring */}
          <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.nismoRed}>
            <torusGeometry args={[0.013, 0.0032, 12, 28]} />
          </mesh>
          {/* Ergonomic Teardrop Carbon Shift Knob (LatheGeometry 36 segs) */}
          <mesh
            position={[0, 0.124, 0]}
            geometry={geos.teardropKnobLathe}
            material={mats.carbon}
          />
        </group>

        {/* Contoured Hydraulic Drift Handbrake Lever */}
        <group position={[0.084, 0.558, 0.04]} rotation={[-0.38, 0, -0.07]}>
          <mesh
            position={[0, 0, -0.006]}
            geometry={geos.handbrakeStalkGeo}
            material={mats.brushedTitanium}
          />
          <mesh
            position={[0, 0.155, 0]}
            geometry={geos.handbrakeGripLathe}
            material={mats.alcantara}
          />
          <mesh position={[0, 0.235, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.nismoRed}>
            <torusGeometry args={[0.0185, 0.0045, 12, 28]} />
          </mesh>
          <mesh position={[0, 0.272, 0]} material={mats.chrome}>
            <cylinderGeometry args={[0.0075, 0.0085, 0.014, 20]} />
          </mesh>
        </group>

        {/* Contoured Rear Center Armrest Lid (RoundedBox) */}
        <RoundedBox
          args={[0.215, 0.052, 0.36]}
          radius={0.022}
          smoothness={4}
          position={[0, 0.578, -0.26]}
          material={mats.alcantara}
        />
      </group>

      {/* === 6. DUAL ANATOMICAL NISMO RECARO RACING BUCKET SEATS (LEFT & RIGHT) === */}
      <AnatomicalBucketSeat xPos={0.35} mats={mats} geos={geos} />
      <AnatomicalBucketSeat xPos={-0.35} mats={mats} geos={geos} />
    </group>
  );
}
