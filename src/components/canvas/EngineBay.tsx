"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import {
  createCarbonFiberTextures,
  createCrinklePaintTextures,
  createHeatCycledTitaniumTexture,
  createRadiatorFinTexture,
  createSandCastAluminumTextures,
  createStainlessBraidedHoseTextures,
  createTakumiPlaqueTexture,
} from "@/utils/proceduralTextures";

export interface EngineBayProps {
  /** Smoothly illuminates engine bay work SpotLight when hood opens/ghosts */
  isHoodOpen: boolean;
  /** Smart visibility culling: false hides engine bay draw calls when hood is closed outside Powertrain/Free Orbit */
  visible?: boolean;
}

interface EngineBayMaterials {
  bayFrame: THREE.MeshStandardMaterial;
  castBlock: THREE.MeshStandardMaterial;
  sandCastAlum: THREE.MeshStandardMaterial;
  crinkleRed: THREE.MeshStandardMaterial;
  anodizedRed: THREE.MeshPhysicalMaterial;
  anodizedBlue: THREE.MeshPhysicalMaterial;
  anodizedGold: THREE.MeshPhysicalMaterial;
  siliconeRed: THREE.MeshStandardMaterial;
  polishedAlum: THREE.MeshStandardMaterial;
  stainless: THREE.MeshStandardMaterial;
  braidedHose: THREE.MeshStandardMaterial;
  heatTitanium: THREE.MeshStandardMaterial;
  castIronBronze: THREE.MeshStandardMaterial;
  carbon: THREE.MeshPhysicalMaterial;
  coneFilterRed: THREE.MeshStandardMaterial;
  coilHousing: THREE.MeshStandardMaterial;
  harnessBlack: THREE.MeshStandardMaterial;
  radiatorCore: THREE.MeshStandardMaterial;
  takumiPlaque: THREE.MeshStandardMaterial;
}

interface EngineBayGeometries {
  firewallGeo: THREE.ExtrudeGeometry;
  bellyPanGeo: THREE.ExtrudeGeometry;
  frameRailGeo: THREE.ExtrudeGeometry;
  strutTowerLathe: THREE.LatheGeometry;
  strutTopRingLathe: THREE.LatheGeometry;
  v6BlockGeo: THREE.ExtrudeGeometry;
  timingCoverGeo: THREE.ExtrudeGeometry;
  pulleyLathe: THREE.LatheGeometry;
  serpentineBeltTube: THREE.TubeGeometry;
  cylinderHeadGeo: THREE.ExtrudeGeometry;
  valveCoverGeo: THREE.ExtrudeGeometry;
  oilCapLathe: THREE.LatheGeometry;
  intakePlenumGeo: THREE.ExtrudeGeometry;
  plenumRibGeo: THREE.ExtrudeGeometry;
  throttleBodyLathe: THREE.LatheGeometry;
  fuelRailGeo: THREE.ExtrudeGeometry;
  coilPackGeo: THREE.ExtrudeGeometry;
  compressorBellLathe: THREE.LatheGeometry;
  compressorScrollL: THREE.TubeGeometry;
  compressorScrollR: THREE.TubeGeometry;
  compressorBladeGeo: THREE.ExtrudeGeometry;
  turbineHotLathe: THREE.LatheGeometry;
  wastegateLathe: THREE.LatheGeometry;
  pleatedConeGeo: THREE.BufferGeometry;
  bovBodyLathe: THREE.LatheGeometry;
  coolantTankLathe: THREE.LatheGeometry;
  catchCanLathe: THREE.LatheGeometry;
  fmicEndTankGeo: THREE.ExtrudeGeometry;
  fmicCoreFrameGeo: THREE.ExtrudeGeometry;
  radSupportBarGeo: THREE.ExtrudeGeometry;
  strutBarWingGeo: THREE.ExtrudeGeometry;
  strutBracketGeo: THREE.ExtrudeGeometry;
  chargePipes: THREE.TubeGeometry[];
  headerPipes: THREE.TubeGeometry[];
  braidedHoses: THREE.TubeGeometry[];
  harnessLooms: THREE.TubeGeometry[];
  vacuumTubes: THREE.TubeGeometry[];
  hexBoltGeo: THREE.CylinderGeometry;
  hoseClampGeo: THREE.TorusGeometry;
  dispose: () => void;
}

interface InstanceTransform {
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function makeTube(
  points: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 30,
  radialSegments = 14
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    "centripetal"
  );
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

/**
 * Builds a true star-fluted pleated racing cone air filter geometry (24 sharp radial pleats).
 */
function buildPleatedConeFilterGeometry(): THREE.BufferGeometry {
  const pleats = 24;
  const radialSegs = pleats * 2;
  const heightSegs = 6;
  const length = 0.145;
  const rTop = 0.036;
  const rBot = 0.062;

  const geo = new THREE.CylinderGeometry(
    rTop,
    rBot,
    length,
    radialSegs,
    heightSegs,
    false
  );
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.002) {
      const ang = Math.atan2(z, x);
      const pleatWave = Math.cos(ang * pleats) * 0.0048;
      const scale = (r + pleatWave) / r;
      pos.setXYZ(i, x * scale, y, z * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an expanding snail-scroll spiral TubeGeometry for GT3-spec turbo compressor housings.
 */
function buildTurboScrollTube(side: 1 | -1): THREE.TubeGeometry {
  const pts: Array<[number, number, number]> = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = -Math.PI * 0.25 + t * Math.PI * 1.95;
    const spiralR = 0.042 + t * 0.028;
    const x = Math.cos(angle) * spiralR * side;
    const y = Math.sin(angle) * spiralR;
    const z = 0.045 - t * 0.012;
    pts.push([x, y, z]);
  }
  // Tangential discharge neck curving up toward charge pipe
  pts.push([-side * 0.042, 0.078, 0.036]);
  return makeTube(pts, 0.024, 36, 16);
}

/**
 * Builds all sculpted, zero-BoxGeometry mechanical VR38DETT engine bay geometries.
 */
function buildEngineBayGeometries(): EngineBayGeometries {
  const bevelMed = {
    bevelEnabled: true,
    bevelSegments: 5,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    curveSegments: 24,
  };
  const bevelCrisp = {
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    curveSegments: 20,
  };

  // === 1. ENGINE BAY STRUCTURE ===
  const fwShape = new THREE.Shape();
  fwShape.moveTo(-0.62, 0.25);
  fwShape.lineTo(0.62, 0.25);
  fwShape.quadraticCurveTo(0.64, 0.52, 0.56, 0.74);
  fwShape.quadraticCurveTo(0, 0.78, -0.56, 0.74);
  fwShape.quadraticCurveTo(-0.64, 0.52, -0.62, 0.25);
  const firewallGeo = new THREE.ExtrudeGeometry(fwShape, { depth: 0.045, ...bevelMed });

  const panShape = new THREE.Shape();
  panShape.moveTo(-0.56, -0.52);
  panShape.lineTo(0.56, -0.52);
  panShape.quadraticCurveTo(0.58, 0, 0.5, 0.52);
  panShape.lineTo(-0.5, 0.52);
  panShape.quadraticCurveTo(-0.58, 0, -0.56, -0.52);
  const bellyPanGeo = new THREE.ExtrudeGeometry(panShape, { depth: 0.025, ...bevelCrisp });
  bellyPanGeo.rotateX(Math.PI / 2);

  const railShape = new THREE.Shape();
  railShape.moveTo(-0.042, -0.07);
  railShape.lineTo(0.042, -0.07);
  railShape.quadraticCurveTo(0.048, 0, 0.036, 0.07);
  railShape.lineTo(-0.036, 0.07);
  railShape.quadraticCurveTo(-0.048, 0, -0.042, -0.07);
  const frameRailGeo = new THREE.ExtrudeGeometry(railShape, { depth: 0.96, ...bevelCrisp });

  const strutTowerLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.13, 0),
      new THREE.Vector2(0.122, 0.12),
      new THREE.Vector2(0.106, 0.22),
      new THREE.Vector2(0.095, 0.24),
      new THREE.Vector2(0.0, 0.24),
    ],
    36
  );

  const strutTopRingLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.038, 0),
      new THREE.Vector2(0.076, 0),
      new THREE.Vector2(0.076, 0.015),
      new THREE.Vector2(0.068, 0.022),
      new THREE.Vector2(0.038, 0.022),
      new THREE.Vector2(0.038, 0),
    ],
    36
  );

  // === 2. VR38DETT V6 BLOCK, CYLINDER HEADS, CRINKLE VALVE COVERS & TWIN PLENUMS ===
  const blockShape = new THREE.Shape();
  blockShape.moveTo(-0.15, -0.11);
  blockShape.lineTo(0.15, -0.11);
  blockShape.quadraticCurveTo(0.21, -0.02, 0.2, 0.11);
  blockShape.lineTo(-0.2, 0.11);
  blockShape.quadraticCurveTo(-0.21, -0.02, -0.15, -0.11);
  const v6BlockGeo = new THREE.ExtrudeGeometry(blockShape, { depth: 0.52, ...bevelMed });
  v6BlockGeo.translate(0, 0, -0.26);

  const timingShape = new THREE.Shape();
  timingShape.moveTo(-0.14, -0.12);
  timingShape.lineTo(0.14, -0.12);
  timingShape.quadraticCurveTo(0.22, 0.02, 0.19, 0.13);
  timingShape.quadraticCurveTo(0, 0.15, -0.19, 0.13);
  timingShape.quadraticCurveTo(-0.22, 0.02, -0.14, -0.12);
  const timingCoverGeo = new THREE.ExtrudeGeometry(timingShape, { depth: 0.04, ...bevelCrisp });

  const pulleyLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.012, 0),
      new THREE.Vector2(0.044, 0),
      new THREE.Vector2(0.044, 0.005),
      new THREE.Vector2(0.039, 0.007),
      new THREE.Vector2(0.039, 0.017),
      new THREE.Vector2(0.044, 0.019),
      new THREE.Vector2(0.044, 0.024),
      new THREE.Vector2(0.012, 0.024),
    ],
    36
  );

  const serpentineBeltTube = makeTube(
    [
      [0, 0.34, 1.695],
      [0.105, 0.48, 1.695],
      [0, 0.51, 1.695],
      [-0.105, 0.48, 1.695],
      [0, 0.34, 1.695],
    ],
    0.006,
    36,
    10
  );

  // Sculpted Sand-Cast Cylinder Head
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.082, -0.052);
  headShape.lineTo(0.082, -0.052);
  headShape.quadraticCurveTo(0.09, 0, 0.08, 0.052);
  headShape.lineTo(-0.08, 0.052);
  headShape.quadraticCurveTo(-0.09, 0, -0.082, -0.052);
  const cylinderHeadGeo = new THREE.ExtrudeGeometry(headShape, { depth: 0.5, ...bevelCrisp });
  cylinderHeadGeo.translate(0, 0, -0.25);

  // Domed Sculpted Crinkle Red Valve Cover Casting
  const vcShape = new THREE.Shape();
  vcShape.moveTo(-0.078, 0);
  vcShape.lineTo(0.078, 0);
  vcShape.bezierCurveTo(0.082, 0.042, 0.062, 0.062, 0.032, 0.064);
  vcShape.lineTo(0.022, 0.054); // Central spark-plug valley recess
  vcShape.lineTo(-0.022, 0.054);
  vcShape.lineTo(-0.032, 0.064);
  vcShape.bezierCurveTo(-0.062, 0.062, -0.082, 0.042, -0.078, 0);
  const valveCoverGeo = new THREE.ExtrudeGeometry(vcShape, { depth: 0.48, ...bevelMed });
  valveCoverGeo.translate(0, 0, -0.24);

  // CNC Billet Oil Filler Cap (Lathe 36 segs)
  const oilCapLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.022, 0),
      new THREE.Vector2(0.025, 0.004),
      new THREE.Vector2(0.025, 0.018),
      new THREE.Vector2(0.021, 0.024),
      new THREE.Vector2(0.0, 0.024),
    ],
    36
  );

  // Arched Sculpted Sand-Cast Intake Plenum Chamber
  const plenumShape = new THREE.Shape();
  plenumShape.moveTo(-0.056, -0.032);
  plenumShape.lineTo(0.056, -0.032);
  plenumShape.bezierCurveTo(0.068, -0.01, 0.062, 0.034, 0.028, 0.042);
  plenumShape.quadraticCurveTo(0, 0.048, -0.028, 0.042);
  plenumShape.bezierCurveTo(-0.062, 0.034, -0.068, -0.01, -0.056, -0.032);
  const intakePlenumGeo = new THREE.ExtrudeGeometry(plenumShape, { depth: 0.43, ...bevelMed });
  intakePlenumGeo.translate(0, 0, -0.215);

  // Cast stiffening rib arch across plenum
  const ribShape = new THREE.Shape();
  ribShape.moveTo(-0.06, 0);
  ribShape.quadraticCurveTo(0, 0.052, 0.06, 0);
  ribShape.lineTo(0.052, -0.008);
  ribShape.quadraticCurveTo(0, 0.04, -0.052, -0.008);
  ribShape.closePath();
  const plenumRibGeo = new THREE.ExtrudeGeometry(ribShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.002,
    bevelThickness: 0.002,
  });

  // Round CNC Throttle Body (Lathe 36 segs)
  const throttleBodyLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.026, 0),
      new THREE.Vector2(0.038, 0),
      new THREE.Vector2(0.038, 0.012),
      new THREE.Vector2(0.032, 0.015),
      new THREE.Vector2(0.032, 0.045),
      new THREE.Vector2(0.035, 0.05),
      new THREE.Vector2(0.026, 0.052),
    ],
    36
  );

  // Chamfered Octagonal Billet Fuel Rail
  const railProfile = new THREE.Shape();
  railProfile.moveTo(-0.011, -0.014);
  railProfile.lineTo(0.011, -0.014);
  railProfile.lineTo(0.015, -0.006);
  railProfile.lineTo(0.015, 0.006);
  railProfile.lineTo(0.011, 0.014);
  railProfile.lineTo(-0.011, 0.014);
  railProfile.lineTo(-0.015, 0.006);
  railProfile.lineTo(-0.015, -0.006);
  railProfile.closePath();
  const fuelRailGeo = new THREE.ExtrudeGeometry(railProfile, { depth: 0.45, ...bevelCrisp });
  fuelRailGeo.translate(0, 0, -0.225);

  // Contoured Ignition Coil Pack Head
  const coilShape = new THREE.Shape();
  coilShape.moveTo(-0.02, -0.018);
  coilShape.lineTo(0.02, -0.018);
  coilShape.quadraticCurveTo(0.025, 0, 0.018, 0.022);
  coilShape.lineTo(-0.018, 0.022);
  coilShape.quadraticCurveTo(-0.025, 0, -0.02, -0.018);
  const coilPackGeo = new THREE.ExtrudeGeometry(coilShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.003,
    bevelThickness: 0.003,
  });
  coilPackGeo.rotateX(Math.PI / 2);

  // === 3. TWIN GT3 TURBOCHARGERS (SNAIL SCROLL + VISIBLE COMPRESSOR BLADES) ===
  const compressorBellLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.028, 0.0),
      new THREE.Vector2(0.058, 0.012),
      new THREE.Vector2(0.068, 0.036),
      new THREE.Vector2(0.052, 0.064),
      new THREE.Vector2(0.036, 0.072),
      new THREE.Vector2(0.032, 0.072),
      new THREE.Vector2(0.028, 0.048),
    ],
    36
  );

  const compressorScrollL = buildTurboScrollTube(1);
  const compressorScrollR = buildTurboScrollTube(-1);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.004, 0);
  bladeShape.quadraticCurveTo(0.016, 0.006, 0.027, 0.002);
  bladeShape.lineTo(0.026, -0.003);
  bladeShape.quadraticCurveTo(0.014, 0, 0.004, -0.004);
  bladeShape.closePath();
  const compressorBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.012,
    bevelEnabled: false,
  });

  const turbineHotLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.028, 0),
      new THREE.Vector2(0.056, 0.014),
      new THREE.Vector2(0.06, 0.038),
      new THREE.Vector2(0.044, 0.062),
      new THREE.Vector2(0.03, 0.066),
    ],
    36
  );

  const wastegateLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.024, 0.004),
      new THREE.Vector2(0.026, 0.016),
      new THREE.Vector2(0.024, 0.032),
      new THREE.Vector2(0.012, 0.036),
      new THREE.Vector2(0.0, 0.036),
    ],
    32
  );

  const pleatedConeGeo = buildPleatedConeFilterGeometry();

  // === 4. BOV, RESERVOIRS, FMIC & STRUT BAR ===
  const bovBodyLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.014, 0),
      new THREE.Vector2(0.021, 0.008),
      new THREE.Vector2(0.022, 0.028),
      new THREE.Vector2(0.025, 0.034),
      new THREE.Vector2(0.024, 0.046),
      new THREE.Vector2(0.014, 0.052),
      new THREE.Vector2(0.0, 0.052),
    ],
    36
  );

  const coolantTankLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.052, 0.005),
      new THREE.Vector2(0.058, 0.02),
      new THREE.Vector2(0.058, 0.135),
      new THREE.Vector2(0.05, 0.158),
      new THREE.Vector2(0.022, 0.168),
      new THREE.Vector2(0.022, 0.184),
      new THREE.Vector2(0.0, 0.184),
    ],
    36
  );

  const catchCanLathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.046, 0.006),
      new THREE.Vector2(0.05, 0.018),
      new THREE.Vector2(0.05, 0.152),
      new THREE.Vector2(0.046, 0.168),
      new THREE.Vector2(0.0, 0.172),
    ],
    36
  );

  // Curved Cast-Aluminum FMIC End Tanks & Frame
  const endTankShape = new THREE.Shape();
  endTankShape.moveTo(-0.035, -0.14);
  endTankShape.lineTo(0.022, -0.14);
  endTankShape.quadraticCurveTo(0.048, -0.06, 0.045, 0.0);
  endTankShape.quadraticCurveTo(0.048, 0.06, 0.022, 0.14);
  endTankShape.lineTo(-0.035, 0.14);
  endTankShape.closePath();
  const fmicEndTankGeo = new THREE.ExtrudeGeometry(endTankShape, { depth: 0.075, ...bevelMed });
  fmicEndTankGeo.translate(0, 0, -0.0375);

  const coreFrameShape = new THREE.Shape();
  coreFrameShape.moveTo(-0.39, -0.14);
  coreFrameShape.lineTo(0.39, -0.14);
  coreFrameShape.lineTo(0.39, 0.14);
  coreFrameShape.lineTo(-0.39, 0.14);
  coreFrameShape.closePath();
  const fmicCoreFrameGeo = new THREE.ExtrudeGeometry(coreFrameShape, {
    depth: 0.062,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  fmicCoreFrameGeo.translate(0, 0, -0.031);

  const radSupShape = new THREE.Shape();
  radSupShape.moveTo(-0.54, -0.024);
  radSupShape.lineTo(0.54, -0.024);
  radSupShape.quadraticCurveTo(0.56, 0, 0.52, 0.026);
  radSupShape.lineTo(-0.52, 0.026);
  radSupShape.quadraticCurveTo(-0.56, 0, -0.54, -0.024);
  const radSupportBarGeo = new THREE.ExtrudeGeometry(radSupShape, { depth: 0.078, ...bevelCrisp });
  radSupportBarGeo.translate(0, 0, -0.039);

  // Aerodynamic Wing-Section Dry-Carbon Strut Tower Bar
  const wingSection = new THREE.Shape();
  wingSection.moveTo(-0.028, 0);
  wingSection.quadraticCurveTo(0, 0.016, 0.028, 0);
  wingSection.quadraticCurveTo(0, -0.011, -0.028, 0);
  const strutBarWingGeo = new THREE.ExtrudeGeometry(wingSection, {
    depth: 0.9,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  strutBarWingGeo.translate(0, 0, -0.45);
  strutBarWingGeo.rotateY(Math.PI / 2);

  // CNC Billet Strut Bar End Bracket
  const bracketShape = new THREE.Shape();
  bracketShape.moveTo(-0.052, -0.028);
  bracketShape.lineTo(0.052, -0.028);
  bracketShape.quadraticCurveTo(0.06, 0.018, 0.028, 0.038);
  bracketShape.lineTo(-0.028, 0.038);
  bracketShape.quadraticCurveTo(-0.06, 0.018, -0.052, -0.028);
  const strutBracketGeo = new THREE.ExtrudeGeometry(bracketShape, { depth: 0.052, ...bevelCrisp });
  strutBracketGeo.translate(0, 0, -0.026);

  // === 5. PIE-CUT TITANIUM CHARGE PIPES, 3-INTO-1 HEADERS, BRAIDED HOSES & HARNESSES ===
  const chargePipes = [
    // Hot charge pipes: Turbo scroll -> FMIC end tanks
    makeTube(
      [
        [0.33, 0.56, 1.5],
        [0.44, 0.58, 1.71],
        [0.46, 0.45, 1.85],
        [0.41, 0.37, 1.9],
      ],
      0.021,
      36,
      16
    ),
    makeTube(
      [
        [-0.33, 0.56, 1.5],
        [-0.44, 0.58, 1.71],
        [-0.46, 0.45, 1.85],
        [-0.41, 0.37, 1.9],
      ],
      0.021,
      36,
      16
    ),
    // Cold return charge pipes: FMIC upper -> Dual throttle bodies
    makeTube(
      [
        [0.37, 0.49, 1.88],
        [0.3, 0.64, 1.79],
        [0.2, 0.68, 1.67],
        [0.14, 0.67, 1.59],
      ],
      0.022,
      36,
      16
    ),
    makeTube(
      [
        [-0.37, 0.49, 1.88],
        [-0.3, 0.64, 1.79],
        [-0.2, 0.68, 1.67],
        [-0.14, 0.67, 1.59],
      ],
      0.022,
      36,
      16
    ),
  ];

  // 3-into-1 Tubular Exhaust Headers & Downpipes (both banks)
  const headerPipes: THREE.TubeGeometry[] = [];
  for (const side of [1, -1] as const) {
    const zPorts = [1.18, 1.35, 1.52];
    zPorts.forEach((zp, idx) => {
      headerPipes.push(
        makeTube(
          [
            [side * 0.25, 0.5, zp],
            [side * 0.39, 0.525 - idx * 0.015, zp + (1 - idx) * 0.05],
            [side * 0.41, 0.485, 1.38 + (idx - 1) * 0.02],
            [side * 0.37, 0.48, 1.39],
          ],
          0.0145,
          24,
          12
        )
      );
    });
    // Sweeping Titanium Downpipe
    headerPipes.push(
      makeTube(
        [
          [side * 0.37, 0.47, 1.34],
          [side * 0.35, 0.41, 1.18],
          [side * 0.25, 0.31, 1.02],
          [side * 0.16, 0.26, 0.9],
        ],
        0.023,
        28,
        14
      )
    );
  }

  // Stainless Braided Fuel & Oil Breather Hoses
  const braidedHoses = [
    makeTube(
      [
        [0.23, 0.625, 1.11],
        [0.25, 0.645, 0.99],
        [0.14, 0.61, 0.92],
      ],
      0.0068,
      20,
      10
    ),
    makeTube(
      [
        [-0.23, 0.625, 1.11],
        [-0.25, 0.645, 0.99],
        [-0.14, 0.61, 0.92],
      ],
      0.0068,
      20,
      10
    ),
    makeTube(
      [
        [-0.27, 0.605, 1.24],
        [-0.4, 0.63, 1.19],
        [-0.48, 0.615, 1.14],
      ],
      0.0075,
      20,
      10
    ),
    makeTube(
      [
        [0.27, 0.605, 1.22],
        [0.4, 0.63, 1.17],
        [0.48, 0.615, 1.12],
      ],
      0.007,
      20,
      10
    ),
  ];

  // Black Clipped Ignition Wiring Harness Looms
  const harnessLooms = [
    makeTube(
      [
        [0.24, 0.59, 1.54],
        [0.25, 0.595, 1.35],
        [0.24, 0.59, 1.12],
        [0.18, 0.57, 0.94],
      ],
      0.0085,
      24,
      10
    ),
    makeTube(
      [
        [-0.24, 0.59, 1.54],
        [-0.25, 0.595, 1.35],
        [-0.24, 0.59, 1.12],
        [-0.18, 0.57, 0.94],
      ],
      0.0085,
      24,
      10
    ),
  ];

  // Wastegate Vacuum Lines
  const vacuumTubes = [
    makeTube(
      [
        [0.42, 0.555, 1.43],
        [0.38, 0.6, 1.48],
        [0.34, 0.56, 1.52],
      ],
      0.0038,
      16,
      8
    ),
    makeTube(
      [
        [-0.42, 0.555, 1.43],
        [-0.38, 0.6, 1.48],
        [-0.34, 0.56, 1.52],
      ],
      0.0038,
      16,
      8
    ),
  ];

  // InstancedMesh Fastener Geometries (Hex Bolts & Stainless T-Bolt Clamps)
  const hexBoltGeo = new THREE.CylinderGeometry(0.0072, 0.0072, 0.009, 6);
  const hoseClampGeo = new THREE.TorusGeometry(0.029, 0.003, 10, 24);

  const allGeos: THREE.BufferGeometry[] = [
    firewallGeo,
    bellyPanGeo,
    frameRailGeo,
    strutTowerLathe,
    strutTopRingLathe,
    v6BlockGeo,
    timingCoverGeo,
    pulleyLathe,
    serpentineBeltTube,
    cylinderHeadGeo,
    valveCoverGeo,
    oilCapLathe,
    intakePlenumGeo,
    plenumRibGeo,
    throttleBodyLathe,
    fuelRailGeo,
    coilPackGeo,
    compressorBellLathe,
    compressorScrollL,
    compressorScrollR,
    compressorBladeGeo,
    turbineHotLathe,
    wastegateLathe,
    pleatedConeGeo,
    bovBodyLathe,
    coolantTankLathe,
    catchCanLathe,
    fmicEndTankGeo,
    fmicCoreFrameGeo,
    radSupportBarGeo,
    strutBarWingGeo,
    strutBracketGeo,
    ...chargePipes,
    ...headerPipes,
    ...braidedHoses,
    ...harnessLooms,
    ...vacuumTubes,
    hexBoltGeo,
    hoseClampGeo,
  ];

  return {
    firewallGeo,
    bellyPanGeo,
    frameRailGeo,
    strutTowerLathe,
    strutTopRingLathe,
    v6BlockGeo,
    timingCoverGeo,
    pulleyLathe,
    serpentineBeltTube,
    cylinderHeadGeo,
    valveCoverGeo,
    oilCapLathe,
    intakePlenumGeo,
    plenumRibGeo,
    throttleBodyLathe,
    fuelRailGeo,
    coilPackGeo,
    compressorBellLathe,
    compressorScrollL,
    compressorScrollR,
    compressorBladeGeo,
    turbineHotLathe,
    wastegateLathe,
    pleatedConeGeo,
    bovBodyLathe,
    coolantTankLathe,
    catchCanLathe,
    fmicEndTankGeo,
    fmicCoreFrameGeo,
    radSupportBarGeo,
    strutBarWingGeo,
    strutBracketGeo,
    chargePipes,
    headerPipes,
    braidedHoses,
    harnessLooms,
    vacuumTubes,
    hexBoltGeo,
    hoseClampGeo,
    dispose: () => {
      allGeos.forEach((g) => g.dispose());
    },
  };
}

/**
 * GT3-Spec Racing Turbocharger Unit:
 * - Expanding snail-scroll compressor housing + polished bellmouth + 8 visible CNC compressor wheel blades
 * - Sand-cast bronze hot turbine housing + V-band clamp
 * - Anodized wastegate actuator canister + linkage rod + pleated deep-red cone air filter
 */
function GT3TurboUnit({
  side,
  mats,
  geos,
}: {
  side: 1 | -1;
  mats: EngineBayMaterials;
  geos: EngineBayGeometries;
}) {
  return (
    <group position={[side * 0.37, 0.48, 1.46]} name={`gt3-turbo-${side > 0 ? "L" : "R"}`}>
      {/* Expanding Snail-Scroll Compressor Housing (Polished Aluminum) */}
      <mesh
        geometry={side > 0 ? geos.compressorScrollL : geos.compressorScrollR}
        material={mats.polishedAlum}
      />
      <mesh
        position={[0, 0, 0.025]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geos.compressorBellLathe}
        material={mats.polishedAlum}
      />

      {/* Visible Billet Compressor Wheel Inducer Blades inside intake mouth */}
      <group position={[0, 0, 0.088]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.stainless}>
          <coneGeometry args={[0.008, 0.018, 16]} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <mesh
            key={`blade-${idx}`}
            position={[0, 0, -0.008]}
            rotation={[0.45, 0, (idx * Math.PI) / 4]}
            geometry={geos.compressorBladeGeo}
            material={mats.stainless}
          />
        ))}
      </group>

      {/* Center Bearing Cartridge (CHRA) & Stainless V-Band Clamp */}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.castBlock}>
        <cylinderGeometry args={[0.032, 0.034, 0.068, 24]} />
      </mesh>
      <mesh position={[0, 0, -0.024]} material={mats.stainless}>
        <torusGeometry args={[0.044, 0.006, 12, 28]} />
      </mesh>

      {/* Cast-Iron Bronze Hot Turbine Housing */}
      <mesh
        position={[0, 0, -0.092]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geos.turbineHotLathe}
        material={mats.castIronBronze}
      />

      {/* External Wastegate Actuator Canister + Actuator Linkage Rod */}
      <group position={[side * 0.052, 0.072, -0.02]}>
        <mesh
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.wastegateLathe}
          material={mats.anodizedGold}
        />
        <mesh
          position={[0, -0.026, -0.032]}
          rotation={[0.45, 0, 0]}
          material={mats.stainless}
        >
          <cylinderGeometry args={[0.0028, 0.0028, 0.065, 10]} />
        </mesh>
      </group>

      {/* Red Silicone Intake Coupler + Star-Fluted Deep-Red Pleated Cone Filter */}
      <mesh position={[0, 0, 0.122]} rotation={[Math.PI / 2, 0, 0]} material={mats.siliconeRed}>
        <cylinderGeometry args={[0.033, 0.033, 0.042, 24]} />
      </mesh>
      <mesh
        position={[0, 0, 0.215]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geos.pleatedConeGeo}
        material={mats.coneFilterRed}
      />
      <mesh position={[0, 0, 0.289]} rotation={[Math.PI / 2, 0, 0]} material={mats.polishedAlum}>
        <cylinderGeometry args={[0.038, 0.038, 0.012, 24]} />
      </mesh>
    </group>
  );
}

/**
 * Overhauled Ultra-Realistic VR38DETT 3.8L Twin-Turbo V6 Racing Engine Bay (Zero BoxGeometry!):
 * - Sculpted ExtrudeGeometry, LatheGeometry (32–36 segs), TubeGeometry, and InstancedMesh hardware (44 hex bolts + 16 clamps)
 * - NISMO Crinkle Red powder-coat valve covers, sand-cast aluminum plenums, heat-cycled pie-cut titanium piping,
 *   stainless braided hoses with red/blue AN fittings, Takumi 512x256 engraved plaque, GT3 turbos w/ visible blades,
 *   and focused cool-white SpotLight (#E6F0FF, intensity 1.6, distance 3.2) when hood opens.
 */
export default function EngineBay({
  isHoodOpen,
  visible = true,
}: EngineBayProps) {
  const spotLightRef = useRef<THREE.SpotLight>(null);
  const spotTargetRef = useRef<THREE.Object3D>(null);
  const hexBoltsRef = useRef<THREE.InstancedMesh>(null);
  const hoseClampsRef = useRef<THREE.InstancedMesh>(null);
  const lightIntensityRef = useRef(0);

  const { mats, geos, hexBoltTransforms, hoseClampTransforms, cleanup } =
    useMemo(() => {
      const crinkleTex = createCrinklePaintTextures(10, 10);
      const sandCastTex = createSandCastAluminumTextures(6, 6);
      const carbonTex = createCarbonFiberTextures(14, 14);
      const radTex = createRadiatorFinTexture();
      const heatTiTex = createHeatCycledTitaniumTexture();
      const braidedTex = createStainlessBraidedHoseTextures(18, 2);
      const takumiTex = createTakumiPlaqueTexture();

      const bayFrame = new THREE.MeshStandardMaterial({
        color: "#090b10",
        roughness: 0.8,
        metalness: 0.38,
      });

      const castBlock = new THREE.MeshStandardMaterial({
        color: "#2a303d",
        normalMap: sandCastTex.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: sandCastTex.roughnessMap,
        roughness: 0.56,
        metalness: 0.76,
      });

      const sandCastAlum = new THREE.MeshStandardMaterial({
        color: "#c6cfdc",
        map: sandCastTex.map,
        normalMap: sandCastTex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        bumpMap: sandCastTex.bumpMap,
        bumpScale: 0.012,
        roughnessMap: sandCastTex.roughnessMap,
        metalness: 0.86,
        roughness: 0.36,
        envMapIntensity: 1.6,
      });

      const crinkleRed = new THREE.MeshStandardMaterial({
        color: "#B80F1E",
        normalMap: crinkleTex.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        bumpMap: crinkleTex.bumpMap,
        bumpScale: 0.02,
        roughnessMap: crinkleTex.roughnessMap,
        roughness: 0.48,
        metalness: 0.16,
        envMapIntensity: 1.4,
      });

      const anodizedRed = new THREE.MeshPhysicalMaterial({
        color: "#D90429",
        metalness: 0.88,
        roughness: 0.2,
        clearcoat: 0.9,
        envMapIntensity: 1.65,
      });

      const anodizedBlue = new THREE.MeshPhysicalMaterial({
        color: "#0055E6",
        metalness: 0.88,
        roughness: 0.2,
        clearcoat: 0.9,
        envMapIntensity: 1.65,
      });

      const anodizedGold = new THREE.MeshPhysicalMaterial({
        color: "#D4AF37",
        metalness: 0.9,
        roughness: 0.22,
        clearcoat: 0.85,
        envMapIntensity: 1.6,
      });

      const siliconeRed = new THREE.MeshStandardMaterial({
        color: "#d40928",
        roughness: 0.32,
        metalness: 0.05,
      });

      const polishedAlum = new THREE.MeshStandardMaterial({
        color: "#e2e9f5",
        metalness: 0.97,
        roughness: 0.1,
        envMapIntensity: 2.0,
      });

      const stainless = new THREE.MeshStandardMaterial({
        color: "#d0dae8",
        metalness: 0.96,
        roughness: 0.18,
        envMapIntensity: 1.8,
      });

      const braidedHose = new THREE.MeshStandardMaterial({
        color: "#d4dce8",
        map: braidedTex.map,
        normalMap: braidedTex.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        bumpMap: braidedTex.bumpMap,
        bumpScale: 0.016,
        roughnessMap: braidedTex.roughnessMap,
        metalness: 0.9,
        roughness: 0.3,
        envMapIntensity: 1.65,
      });

      const heatTitanium = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: heatTiTex.map,
        bumpMap: heatTiTex.bumpMap,
        bumpScale: 0.012,
        metalness: 0.93,
        roughness: 0.18,
        envMapIntensity: 1.85,
      });

      const castIronBronze = new THREE.MeshStandardMaterial({
        color: "#6e5240",
        normalMap: sandCastTex.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: sandCastTex.roughnessMap,
        metalness: 0.84,
        roughness: 0.42,
        envMapIntensity: 1.3,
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
        envMapIntensity: 1.75,
      });

      const coneFilterRed = new THREE.MeshStandardMaterial({
        color: "#9E0B1C",
        normalMap: crinkleTex.normalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.8,
        metalness: 0.06,
      });

      const coilHousing = new THREE.MeshStandardMaterial({
        color: "#151821",
        roughness: 0.42,
        metalness: 0.25,
      });

      const harnessBlack = new THREE.MeshStandardMaterial({
        color: "#0b0d12",
        roughness: 0.78,
        metalness: 0.1,
      });

      const radiatorCore = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: radTex.map,
        normalMap: radTex.normalMap,
        normalScale: new THREE.Vector2(1.0, 1.0),
        bumpMap: radTex.bumpMap,
        bumpScale: 0.016,
        metalness: 0.82,
        roughness: 0.3,
        envMapIntensity: 1.5,
      });

      const takumiPlaque = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: takumiTex,
        metalness: 0.74,
        roughness: 0.22,
        envMapIntensity: 1.55,
      });

      const materials: EngineBayMaterials = {
        bayFrame,
        castBlock,
        sandCastAlum,
        crinkleRed,
        anodizedRed,
        anodizedBlue,
        anodizedGold,
        siliconeRed,
        polishedAlum,
        stainless,
        braidedHose,
        heatTitanium,
        castIronBronze,
        carbon,
        coneFilterRed,
        coilHousing,
        harnessBlack,
        radiatorCore,
        takumiPlaque,
      };

      const geometries = buildEngineBayGeometries();

      // === Build 44+ Stainless Hex Bolt Instance Transforms (Single Draw Call!) ===
      const bolts: InstanceTransform[] = [];

      // 1. Strut tower top mounts (3 per side = 6) + Strut bracket fasteners (4 per side = 8)
      for (const side of [1, -1] as const) {
        for (let b = 0; b < 3; b++) {
          const ang = (b * Math.PI * 2) / 3;
          bolts.push({
            pos: [
              side * 0.51 + Math.cos(ang) * 0.056,
              0.684,
              1.38 + Math.sin(ang) * 0.056,
            ],
          });
        }
        for (const bz of [-0.016, 0.016]) {
          for (const bx of [-0.022, 0.022]) {
            bolts.push({
              pos: [side * 0.49 + bx, 0.735, 1.38 + bz],
            });
          }
        }
      }

      // 2. Both Crinkle Red Valve Cover Perimeter Bolts (8 per bank = 16)
      for (const side of [1, -1] as const) {
        const tilt = -side * (Math.PI / 6);
        for (const bz of [1.14, 1.28, 1.42, 1.56]) {
          for (const localX of [-0.064, 0.064]) {
            const cosT = Math.cos(tilt);
            const sinT = Math.sin(tilt);
            const wx = side * 0.175 + localX * cosT - 0.118 * sinT;
            const wy = 0.515 + localX * sinT + 0.118 * cosT;
            bolts.push({
              pos: [wx, wy, bz],
              rot: [0, 0, tilt],
            });
          }
        }
      }

      // 3. Twin Intake Plenum Flange Bolts (6 per plenum = 12) + Radiator Support Bolts (4)
      for (const side of [1, -1] as const) {
        for (const bz of [1.16, 1.27, 1.38, 1.49, 1.54, 1.21]) {
          bolts.push({
            pos: [side * 0.188, 0.658, bz],
            scale: [0.85, 0.85, 0.85],
          });
        }
      }
      for (const rx of [-0.42, -0.18, 0.18, 0.42]) {
        bolts.push({ pos: [rx, 0.612, 1.88] });
      }

      // === Build 16 Stainless T-Bolt Hose Clamps (Single Draw Call!) ===
      const clamps: InstanceTransform[] = [];
      for (const side of [1, -1] as const) {
        // Throttle body silicone coupler clamps (2 per side)
        clamps.push({ pos: [side * 0.14, 0.672, 1.572] });
        clamps.push({ pos: [side * 0.14, 0.672, 1.602] });
        // Turbo intake cone filter coupler clamps (2 per side)
        clamps.push({ pos: [side * 0.37, 0.48, 1.565], scale: [1.15, 1.15, 1.15] });
        clamps.push({ pos: [side * 0.37, 0.48, 1.595], scale: [1.15, 1.15, 1.15] });
        // Upper charge pipe coupler clamps (2 per side)
        clamps.push({
          pos: [side * 0.34, 0.56, 1.51],
          rot: [0.25, side * 0.35, 0],
          scale: [0.82, 0.82, 0.82],
        });
        clamps.push({
          pos: [side * 0.41, 0.37, 1.89],
          rot: [0.2, side * 0.5, 0],
          scale: [0.82, 0.82, 0.82],
        });
        // FMIC cold return clamps (2 per side)
        clamps.push({
          pos: [side * 0.365, 0.495, 1.875],
          rot: [0.6, side * 0.3, 0],
          scale: [0.85, 0.85, 0.85],
        });
        clamps.push({
          pos: [side * 0.25, 0.66, 1.73],
          rot: [0.15, side * 0.55, 0],
          scale: [0.85, 0.85, 0.85],
        });
      }

      return {
        mats: materials,
        geos: geometries,
        hexBoltTransforms: bolts,
        hoseClampTransforms: clamps,
        cleanup: () => {
          crinkleTex.dispose();
          sandCastTex.dispose();
          carbonTex.dispose();
          radTex.dispose();
          heatTiTex.dispose();
          braidedTex.dispose();
          takumiTex.dispose();
          Object.values(materials).forEach((m) => m.dispose());
          geometries.dispose();
        },
      };
    }, []);

  // Populate InstancedMesh matrices for 44+ hex bolts & 16 T-bolt hose clamps once on mount
  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (hexBoltsRef.current) {
      hexBoltTransforms.forEach((item, idx) => {
        dummy.position.set(...item.pos);
        dummy.rotation.set(...(item.rot ?? [0, 0, 0]));
        dummy.scale.set(...(item.scale ?? [1, 1, 1]));
        dummy.updateMatrix();
        hexBoltsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      hexBoltsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (hoseClampsRef.current) {
      hoseClampTransforms.forEach((item, idx) => {
        dummy.position.set(...item.pos);
        dummy.rotation.set(...(item.rot ?? [0, 0, 0]));
        dummy.scale.set(...(item.scale ?? [1, 1, 1]));
        dummy.updateMatrix();
        hoseClampsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      hoseClampsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [hexBoltTransforms, hoseClampTransforms]);

  // Attach SpotLight target to center of VR38DETT
  useEffect(() => {
    if (spotLightRef.current && spotTargetRef.current) {
      spotLightRef.current.target = spotTargetRef.current;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  // Smoothly ramp focused cool-white SpotLight (#E6F0FF, intensity 1.6, distance 3.2) when hood opens
  useFrame((_, delta) => {
    if (!visible) return;
    const dt = Math.min(delta, 0.1);
    const targetIntensity = isHoodOpen ? 1.6 : 0.0;
    lightIntensityRef.current = THREE.MathUtils.lerp(
      lightIntensityRef.current,
      targetIntensity,
      1 - Math.exp(-6.0 * dt)
    );

    if (spotLightRef.current) {
      spotLightRef.current.intensity = lightIntensityRef.current;
    }
  });

  return (
    <group name="vr38dett-sculpted-engine-bay" visible={visible}>
      {/* === 4. ENGINE BAY MICRO-LIGHTING: Focused Cool-White Key SpotLight (#E6F0FF) === */}
      <object3D ref={spotTargetRef} position={[0, 0.56, 1.42]} />
      <spotLight
        ref={spotLightRef}
        position={[0.18, 1.82, 1.72]}
        angle={0.72}
        penumbra={0.55}
        color="#E6F0FF"
        intensity={0}
        distance={3.2}
        decay={0.8}
      />

      {/* === ENGINE BAY CHASSIS STRUCTURE (ZERO BOXGEOMETRY) === */}
      <group name="engine-bay-chassis">
        <mesh position={[0, 0, 0.87]} geometry={geos.firewallGeo} material={mats.bayFrame} />
        <mesh position={[0, 0.255, 1.42]} geometry={geos.bellyPanGeo} material={mats.bayFrame} />
        {[-0.53, 0.53].map((rx) => (
          <mesh
            key={`frame-rail-${rx}`}
            position={[rx, 0.35, 0.92]}
            geometry={geos.frameRailGeo}
            material={mats.bayFrame}
          />
        ))}

        {/* Left & Right Sculpted Strut Towers + Anodized Red Billet Mount Rings */}
        {[-0.51, 0.51].map((tx) => (
          <group key={`tower-${tx}`} position={[tx, 0.43, 1.38]}>
            <mesh geometry={geos.strutTowerLathe} material={mats.bayFrame} />
            <mesh
              position={[0, 0.236, 0]}
              geometry={geos.strutTopRingLathe}
              material={mats.anodizedRed}
            />
            <mesh position={[0, 0.262, 0]} material={mats.stainless}>
              <cylinderGeometry args={[0.015, 0.015, 0.016, 6]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* === 3A. VR38DETT 60° V6 BLOCK, CRINKLE RED VALVE COVERS & TWIN INTAKE PLENUMS === */}
      <group name="vr38dett-v6-assembly">
        {/* Sculpted Ribbed V6 Crankcase Block */}
        <mesh position={[0, 0.38, 1.35]} geometry={geos.v6BlockGeo} material={mats.castBlock} />
        {/* Contoured Front Timing Cover + CNC Pulleys + Serpentine Belt */}
        <mesh position={[0, 0.43, 1.62]} geometry={geos.timingCoverGeo} material={mats.sandCastAlum} />
        <mesh
          position={[0, 0.365, 1.675]}
          rotation={[Math.PI / 2, 0, 0]}
          geometry={geos.pulleyLathe}
          material={mats.anodizedRed}
        />
        {[-0.105, 0.105].map((px) => (
          <mesh
            key={`pulley-${px}`}
            position={[px, 0.48, 1.675]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[0.8, 0.8, 0.8]}
            geometry={geos.pulleyLathe}
            material={mats.polishedAlum}
          />
        ))}
        <mesh geometry={geos.serpentineBeltTube} material={mats.harnessBlack} />

        {/* Dual 60° Banks (±30°): Cylinder Heads, Crinkle Red Valve Covers, Fuel Rails & 6 Coil Packs */}
        {([1, -1] as const).map((side) => (
          <group
            key={`bank-${side}`}
            position={[side * 0.175, 0.515, 1.35]}
            rotation={[0, 0, -side * (Math.PI / 6)]}
          >
            {/* Sand-Cast Aluminum Cylinder Head */}
            <mesh geometry={geos.cylinderHeadGeo} material={mats.sandCastAlum} />

            {/* Domed NISMO Crinkle Red Powder-Coat Valve Cover (#B80F1E) */}
            <mesh position={[0, 0.052, 0]} geometry={geos.valveCoverGeo} material={mats.crinkleRed} />

            {/* CNC Billet Oil Filler Cap on Left Bank (+X) */}
            {side === 1 && (
              <mesh
                position={[0.036, 0.114, 0.165]}
                geometry={geos.oilCapLathe}
                material={mats.polishedAlum}
              />
            )}

            {/* Chamfered Anodized Red Billet Fuel Rail + Red/Blue Hex AN Fittings */}
            <mesh position={[-side * 0.068, 0.098, 0]} geometry={geos.fuelRailGeo} material={mats.anodizedRed} />
            {/* Rear Blue/Red Hex AN Fuel Fitting */}
            <mesh
              position={[-side * 0.068, 0.098, -0.238]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.anodizedBlue}
            >
              <cylinderGeometry args={[0.012, 0.012, 0.02, 6]} />
            </mesh>
            <mesh
              position={[-side * 0.068, 0.098, -0.252]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.anodizedRed}
            >
              <cylinderGeometry args={[0.0095, 0.0095, 0.016, 6]} />
            </mesh>

            {/* 3 Contoured Ignition Coil Packs per Bank (6 Total) */}
            {[-0.155, 0, 0.155].map((cz, cIdx) => (
              <group key={`coil-${side}-${cIdx}`} position={[0, 0.12, cz]}>
                <mesh geometry={geos.coilPackGeo} material={mats.coilHousing} />
                <RoundedBox
                  args={[0.026, 0.009, 0.028]}
                  radius={0.003}
                  smoothness={3}
                  position={[0, 0.006, 0]}
                  material={mats.anodizedRed}
                />
              </group>
            ))}
          </group>
        ))}

        {/* Twin Sand-Cast Aluminum Intake Plenums with Cast Ribs & Dual Round Throttle Bodies */}
        {([1, -1] as const).map((side) => (
          <group key={`plenum-${side}`} position={[side * 0.135, 0.652, 1.34]}>
            {/* Sculpted Sand-Cast Intake Plenum */}
            <mesh geometry={geos.intakePlenumGeo} material={mats.sandCastAlum} />

            {/* 5 Cast Structural Ribs across Plenum Spine */}
            {[-0.16, -0.08, 0, 0.08, 0.16].map((rz) => (
              <mesh
                key={`rib-${rz}`}
                position={[0, 0.004, rz]}
                geometry={geos.plenumRibGeo}
                material={mats.sandCastAlum}
              />
            ))}

            {/* Round CNC Throttle Body + TPS Black Sensor Module */}
            <mesh
              position={[0, 0.008, 0.215]}
              rotation={[Math.PI / 2, 0, 0]}
              geometry={geos.throttleBodyLathe}
              material={mats.sandCastAlum}
            />
            <RoundedBox
              args={[0.026, 0.032, 0.028]}
              radius={0.005}
              smoothness={3}
              position={[side * 0.036, 0.012, 0.238]}
              material={mats.coilHousing}
            />

            {/* Red Silicone Throttle Coupler */}
            <mesh
              position={[0, 0.014, 0.252]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.siliconeRed}
            >
              <cylinderGeometry args={[0.028, 0.028, 0.042, 24]} />
            </mesh>
          </group>
        ))}

        {/* Front Collector Carbon Bridge + Engraved 512x256 Takumi Master Plaque */}
        <RoundedBox
          args={[0.165, 0.018, 0.23]}
          radius={0.006}
          smoothness={4}
          position={[0, 0.684, 1.39]}
          material={mats.carbon}
        />
        <mesh
          position={[0, 0.696, 1.42]}
          rotation={[-Math.PI / 2, 0, Math.PI]}
          material={mats.takumiPlaque}
        >
          <planeGeometry args={[0.146, 0.073]} />
        </mesh>

        {/* Stainless Braided Fuel/Oil Hoses, Black Wiring Harnesses & Wastegate Vacuum Lines */}
        {geos.braidedHoses.map((geo, idx) => (
          <mesh key={`braided-${idx}`} geometry={geo} material={mats.braidedHose} />
        ))}
        {geos.harnessLooms.map((geo, idx) => (
          <mesh key={`harness-${idx}`} geometry={geo} material={mats.harnessBlack} />
        ))}
        {geos.vacuumTubes.map((geo, idx) => (
          <mesh key={`vac-${idx}`} geometry={geo} material={mats.harnessBlack} />
        ))}
      </group>

      {/* === 3B. TWIN GT3-SPEC TURBOCHARGERS === */}
      <GT3TurboUnit side={1} mats={mats} geos={geos} />
      <GT3TurboUnit side={-1} mats={mats} geos={geos} />

      {/* === 3C. PIE-CUT HEAT-CYCLED TITANIUM CHARGE PIPES, DUAL BOVs, FMIC & TIG RESERVOIRS === */}
      <group name="titanium-piping-and-cooling">
        {geos.chargePipes.map((geo, idx) => (
          <mesh key={`charge-pipe-${idx}`} geometry={geo} material={mats.heatTitanium} />
        ))}

        {/* Dual-Port Racing Blow-Off Valves (LatheGeometry) */}
        {[-0.27, 0.27].map((bx) => (
          <group key={`bov-${bx}`} position={[bx, 0.648, 1.76]}>
            <mesh geometry={geos.bovBodyLathe} material={mats.coilHousing} />
            <mesh position={[0, 0.044, 0]} material={mats.anodizedRed}>
              <cylinderGeometry args={[0.022, 0.024, 0.014, 24]} />
            </mesh>
            {/* Dual trumpet discharge ports */}
            <mesh
              position={[bx > 0 ? 0.024 : -0.024, 0.024, 0]}
              rotation={[0, 0, Math.PI / 2]}
              material={mats.polishedAlum}
            >
              <cylinderGeometry args={[0.008, 0.011, 0.022, 16]} />
            </mesh>
          </group>
        ))}

        {/* Front-Mount Intercooler (FMIC) & Louvered Radiator Core */}
        <group name="fmic-radiator" position={[0, 0.43, 1.9]}>
          <mesh geometry={geos.fmicCoreFrameGeo} material={mats.radiatorCore} />
          {/* Curved Sand-Cast Aluminum End Tanks */}
          <mesh position={[0.415, 0, 0]} geometry={geos.fmicEndTankGeo} material={mats.sandCastAlum} />
          <mesh
            position={[-0.415, 0, 0]}
            rotation={[0, Math.PI, 0]}
            geometry={geos.fmicEndTankGeo}
            material={mats.sandCastAlum}
          />
          {/* Sculpted Carbon Upper Radiator Support Bar + Billet Red Pressure Cap */}
          <mesh
            position={[0, 0.165, -0.02]}
            geometry={geos.radSupportBarGeo}
            material={mats.carbon}
          />
          <mesh
            position={[0.26, 0.19, -0.02]}
            geometry={geos.oilCapLathe}
            material={mats.anodizedRed}
          />
        </group>

        {/* TIG-Welded Spun-Aluminum Coolant Expansion Reservoir (Left) & Baffled Oil Catch Can (Right) */}
        <group position={[0.48, 0.45, 1.12]} name="tig-coolant-reservoir">
          <mesh geometry={geos.coolantTankLathe} material={mats.polishedAlum} />
          <mesh position={[0, 0.184, 0]} material={mats.anodizedRed}>
            <cylinderGeometry args={[0.025, 0.025, 0.016, 24]} />
          </mesh>
          {/* TIG weld bead ring */}
          <mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.stainless}>
            <torusGeometry args={[0.058, 0.0025, 8, 28]} />
          </mesh>
        </group>

        <group position={[-0.48, 0.45, 1.14]} name="tig-oil-catch-can">
          <mesh geometry={geos.catchCanLathe} material={mats.polishedAlum} />
          <mesh position={[0, 0.148, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.stainless}>
            <torusGeometry args={[0.05, 0.0025, 8, 28]} />
          </mesh>
          {/* Twin Anodized Red/Blue Hex AN Breather Fittings */}
          <mesh position={[-0.018, 0.178, 0]} material={mats.anodizedBlue}>
            <cylinderGeometry args={[0.0095, 0.0095, 0.018, 6]} />
          </mesh>
          <mesh position={[0.018, 0.178, 0]} material={mats.anodizedRed}>
            <cylinderGeometry args={[0.0095, 0.0095, 0.018, 6]} />
          </mesh>
        </group>
      </group>

      {/* === 3D. HEAT-CYCLED PIE-CUT TITANIUM 3-INTO-1 EXHAUST HEADERS & DOWNPIPES === */}
      <group name="heat-cycled-exhaust-headers">
        {geos.headerPipes.map((geo, idx) => (
          <mesh key={`header-${idx}`} geometry={geo} material={mats.heatTitanium} />
        ))}
      </group>

      {/* === 3E. DRY-CARBON 2x2 TWILL STRUT TOWER BAR & CNC BILLET BRACKETS === */}
      <group name="carbon-strut-tower-bar" position={[0, 0.722, 1.38]}>
        <mesh geometry={geos.strutBarWingGeo} material={mats.carbon} />
        {[-0.49, 0.49].map((bx) => (
          <mesh
            key={`cnc-bracket-${bx}`}
            position={[bx, -0.022, 0]}
            geometry={geos.strutBracketGeo}
            material={mats.anodizedRed}
          />
        ))}
      </group>

      {/* === INSTANCED HARDWARE (44 Stainless Hex Bolts + 16 Stainless T-Bolt Hose Clamps — 2 Draw Calls!) === */}
      <instancedMesh
        ref={hexBoltsRef}
        args={[geos.hexBoltGeo, mats.stainless, hexBoltTransforms.length]}
        name="engine-hex-bolts-instanced"
      />
      <instancedMesh
        ref={hoseClampsRef}
        args={[geos.hoseClampGeo, mats.stainless, hoseClampTransforms.length]}
        name="engine-hose-clamps-instanced"
      />
    </group>
  );
}
