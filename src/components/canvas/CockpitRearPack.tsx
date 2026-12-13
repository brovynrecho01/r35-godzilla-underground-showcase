"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { gtrAudioEngine } from "@/audio/gtrAudioEngine";
import { useEngineAudio } from "@/context/EngineAudioContext";
import {
  createBrushedTitaniumTextures,
  createCarbonFiberTextures,
  createLeatherAlcantaraTextures,
  createNosBottleLabelTexture,
  createNosPsiGaugeTexture,
  createStainlessBraidedHoseTextures,
} from "@/utils/proceduralTextures";

export interface CockpitRearPackProps {
  /** Only powers rear deck red bounce PointLight when inside Cockpit POV or Free Orbit */
  isCabinLightActive?: boolean;
}

/**
 * Track-Spec Rear Cabin Upgrade (Mounted inside CockpitInterior, 100% Anti-Clipping inside R35 glass/roof):
 * 1. Bolt-In Half Roll Cage (NISMO Red #C80424 TubeGeometry radius 0.022): Main hoop, harness bar, X-brace, rear down-bars, gussets & floor plates
 * 2. Twin Nitrous Oxide (NOS) Package: Dual LatheGeometry Cobalt Blue (#0047FF) bottles, N2O labels, CNC brass/alum valves, analog PSI gauges, billet brackets & braided stainless AN hoses
 * 3. Custom Rear-Seat-Delete Audio System: Carbon/Alcantara enclosure, dual 12" subwoofers with live audio cone excursion, central monoblock amp with cooling fins, Red Neon Pulse rings/strips, and rear red bounce PointLight
 */
export default function CockpitRearPack({
  isCabinLightActive = true,
}: CockpitRearPackProps) {
  const { telemetryRef } = useEngineAudio();

  const subLeftConeRef = useRef<THREE.Group>(null);
  const subRightConeRef = useRef<THREE.Group>(null);
  const neonGroupRef = useRef<THREE.Group>(null);
  const rearRedLightRef = useRef<THREE.PointLight>(null);

  const { mats, geos, cleanup } = useMemo(() => {
    const carbonTex = createCarbonFiberTextures(12, 12);
    const alcantaraTex = createLeatherAlcantaraTextures("alcantara", 10, 10);
    const brushedTiTex = createBrushedTitaniumTextures(4, 4);
    const braidedTex = createStainlessBraidedHoseTextures(16, 2);
    const nosLabelTex = createNosBottleLabelTexture();
    const nosPsiTex = createNosPsiGaugeTexture();

    // --- Materials ---
    const rollCageRed = new THREE.MeshPhysicalMaterial({
      color: "#C80424",
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.7,
    });

    const nosCobaltBlue = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: nosLabelTex,
      metalness: 0.85,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.9,
    });

    const carbon = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: carbonTex.map,
      bumpMap: carbonTex.bumpMap,
      bumpScale: 0.012,
      normalMap: carbonTex.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: carbonTex.roughnessMap,
      roughness: 0.34,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
    });

    const alcantara = new THREE.MeshStandardMaterial({
      color: "#090a0e",
      normalMap: alcantaraTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: alcantaraTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.03,
    });

    const brushedAlum = new THREE.MeshStandardMaterial({
      color: "#c5cfde",
      map: brushedTiTex.map,
      normalMap: brushedTiTex.normalMap,
      roughness: 0.24,
      metalness: 0.92,
      envMapIntensity: 1.7,
    });

    const darkGunmetal = new THREE.MeshStandardMaterial({
      color: "#1b1f29",
      metalness: 0.84,
      roughness: 0.34,
      envMapIntensity: 1.3,
    });

    const cncBrass = new THREE.MeshPhysicalMaterial({
      color: "#d4a644",
      metalness: 0.92,
      roughness: 0.22,
      clearcoat: 0.5,
      envMapIntensity: 1.6,
    });

    const anodizedRed = new THREE.MeshPhysicalMaterial({
      color: "#D90429",
      metalness: 0.82,
      roughness: 0.18,
      clearcoat: 0.85,
    });

    const anodizedBlue = new THREE.MeshPhysicalMaterial({
      color: "#0055FF",
      metalness: 0.85,
      roughness: 0.18,
      clearcoat: 0.85,
    });

    const braidedHose = new THREE.MeshStandardMaterial({
      color: "#d0d8e5",
      map: braidedTex.map,
      normalMap: braidedTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.3,
      metalness: 0.9,
    });

    const subRubberSurround = new THREE.MeshStandardMaterial({
      color: "#0b0c10",
      roughness: 0.72,
      metalness: 0.08,
    });

    const psiDial = new THREE.MeshStandardMaterial({
      map: nosPsiTex,
      emissiveMap: nosPsiTex,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    const redNeonPulse = new THREE.MeshStandardMaterial({
      color: "#FF0022",
      emissive: new THREE.Color("#FF0022"),
      emissiveIntensity: 2.6,
      toneMapped: false,
      roughness: 0.2,
    });

    const allMaterials = {
      rollCageRed,
      nosCobaltBlue,
      carbon,
      alcantara,
      brushedAlum,
      darkGunmetal,
      cncBrass,
      anodizedRed,
      anodizedBlue,
      braidedHose,
      subRubberSurround,
      psiDial,
      redNeonPulse,
    };

    // --- Geometries (100% Sculpted Curves, LatheGeometry & TubeGeometry) ---
    const allGeos: THREE.BufferGeometry[] = [];
    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      allGeos.push(g);
      return g;
    };

    const CAGE_RADIUS = 0.022;

    // 1A. Roll Cage Main Hoop (hugging inside B-pillars & roofline, max Y = 1.062 safely under 1.14 exterior roof)
    const mainHoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 0.255, -0.59),
      new THREE.Vector3(-0.56, 0.58, -0.60),
      new THREE.Vector3(-0.535, 0.86, -0.60),
      new THREE.Vector3(-0.45, 1.025, -0.605),
      new THREE.Vector3(-0.22, 1.062, -0.605),
      new THREE.Vector3(0.0, 1.066, -0.605),
      new THREE.Vector3(0.22, 1.062, -0.605),
      new THREE.Vector3(0.45, 1.025, -0.605),
      new THREE.Vector3(0.535, 0.86, -0.60),
      new THREE.Vector3(0.56, 0.58, -0.60),
      new THREE.Vector3(0.56, 0.255, -0.59),
    ]);
    const mainHoopGeo = track(
      new THREE.TubeGeometry(mainHoopCurve, 56, CAGE_RADIUS, 16, false)
    );

    // 1B. Horizontal Harness Bar (y = 0.74, z = -0.60 — aligns directly with Recaro 5-point shoulder straps)
    const harnessBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.555, 0.74, -0.60),
      new THREE.Vector3(0.0, 0.74, -0.60),
      new THREE.Vector3(0.555, 0.74, -0.60),
    ]);
    const harnessBarGeo = track(
      new THREE.TubeGeometry(harnessBarCurve, 24, CAGE_RADIUS, 16, false)
    );

    // 1C. Diagonal X-Brace inside Main Hoop
    const xBraceACurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.46, 0.995, -0.605),
      new THREE.Vector3(0.0, 0.64, -0.61),
      new THREE.Vector3(0.545, 0.28, -0.595),
    ]);
    const xBraceAGeo = track(
      new THREE.TubeGeometry(xBraceACurve, 24, CAGE_RADIUS * 0.9, 14, false)
    );

    const xBraceBCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.46, 0.995, -0.605),
      new THREE.Vector3(0.0, 0.64, -0.61),
      new THREE.Vector3(-0.545, 0.28, -0.595),
    ]);
    const xBraceBGeo = track(
      new THREE.TubeGeometry(xBraceBCurve, 24, CAGE_RADIUS * 0.9, 14, false)
    );

    // 1D. Rear Strut Tower Down-Bars (safely inside sloping rear glass Y > 0.93 at Z < -0.93)
    const rearBarLCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.44, 1.00, -0.61),
      new THREE.Vector3(0.445, 0.72, -0.78),
      new THREE.Vector3(0.45, 0.37, -0.95),
    ]);
    const rearBarLGeo = track(
      new THREE.TubeGeometry(rearBarLCurve, 20, CAGE_RADIUS * 0.92, 14, false)
    );

    const rearBarRCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.44, 1.00, -0.61),
      new THREE.Vector3(-0.445, 0.72, -0.78),
      new THREE.Vector3(-0.45, 0.37, -0.95),
    ]);
    const rearBarRGeo = track(
      new THREE.TubeGeometry(rearBarRCurve, 20, CAGE_RADIUS * 0.92, 14, false)
    );

    // 1E. Triangular Welded Gusset Plate (ExtrudeGeometry)
    const gussetShape = new THREE.Shape();
    gussetShape.moveTo(0, 0);
    gussetShape.lineTo(0.085, 0);
    gussetShape.quadraticCurveTo(0.032, 0.032, 0, 0.085);
    gussetShape.closePath();
    const gussetGeo = track(
      new THREE.ExtrudeGeometry(gussetShape, {
        depth: 0.008,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.002,
        bevelThickness: 0.002,
      })
    );
    gussetGeo.center();

    // 2A. NOS Bottle Curved-Shoulder Cylinder (LatheGeometry, 32 segs, ~0.40m tall x 0.145m dia)
    const nosPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.068, 0.0),
      new THREE.Vector2(0.072, 0.012),
      new THREE.Vector2(0.072, 0.275),
      new THREE.Vector2(0.069, 0.305),
      new THREE.Vector2(0.058, 0.335),
      new THREE.Vector2(0.04, 0.358),
      new THREE.Vector2(0.022, 0.372),
      new THREE.Vector2(0.018, 0.392),
      new THREE.Vector2(0.014, 0.392),
    ];
    const nosBottleGeo = track(new THREE.LatheGeometry(nosPts, 32));

    // 2B. Braided Stainless NOS Feed Hoses routing from twin valves -> central Y-block -> center tunnel
    const nosHoseLCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.115, 0.65, -0.66),
      new THREE.Vector3(0.075, 0.62, -0.58),
      new THREE.Vector3(0.018, 0.56, -0.54),
    ]);
    const nosHoseLGeo = track(
      new THREE.TubeGeometry(nosHoseLCurve, 20, 0.0055, 10, false)
    );

    const nosHoseRCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.115, 0.65, -0.66),
      new THREE.Vector3(-0.075, 0.62, -0.58),
      new THREE.Vector3(-0.018, 0.56, -0.54),
    ]);
    const nosHoseRGeo = track(
      new THREE.TubeGeometry(nosHoseRCurve, 20, 0.0055, 10, false)
    );

    const nosMainLineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.555, -0.54),
      new THREE.Vector3(0, 0.52, -0.45),
      new THREE.Vector3(0, 0.49, -0.34),
    ]);
    const nosMainLineGeo = track(
      new THREE.TubeGeometry(nosMainLineCurve, 16, 0.0068, 10, false)
    );

    // 3A. 12-Inch Competition Subwoofer Rubber Surround + Outer Basket (LatheGeometry, 36 segs)
    const subSurroundPts = [
      new THREE.Vector2(0.112, 0.004),
      new THREE.Vector2(0.12, 0.022),
      new THREE.Vector2(0.132, 0.026),
      new THREE.Vector2(0.144, 0.018),
      new THREE.Vector2(0.154, 0.008),
      new THREE.Vector2(0.158, 0.0),
    ];
    const subSurroundGeo = track(new THREE.LatheGeometry(subSurroundPts, 36));
    subSurroundGeo.rotateX(Math.PI / 2);

    // 3B. Concave Carbon Subwoofer Cone (LatheGeometry, 36 segs)
    const subConePts = [
      new THREE.Vector2(0.036, -0.024),
      new THREE.Vector2(0.072, -0.014),
      new THREE.Vector2(0.114, 0.005),
    ];
    const subConeGeo = track(new THREE.LatheGeometry(subConePts, 36));
    subConeGeo.rotateX(Math.PI / 2);

    // 3C. Brushed Metallic Center Dust Cap (LatheGeometry, 28 segs)
    const subCapPts = [
      new THREE.Vector2(0.0, -0.01),
      new THREE.Vector2(0.022, -0.012),
      new THREE.Vector2(0.037, -0.024),
    ];
    const subCapGeo = track(new THREE.LatheGeometry(subCapPts, 28));
    subCapGeo.rotateX(Math.PI / 2);

    // 3D. Sculpted Rear-Seat-Delete Enclosure Deck (ExtrudeGeometry curved profile)
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-0.6, 0.24);
    deckShape.lineTo(0.6, 0.24);
    deckShape.lineTo(0.58, 0.62);
    deckShape.quadraticCurveTo(0.42, 0.7, 0.22, 0.66);
    deckShape.quadraticCurveTo(0, 0.6, -0.22, 0.66);
    deckShape.quadraticCurveTo(-0.42, 0.7, -0.58, 0.62);
    deckShape.closePath();
    const rearEnclosureGeo = track(
      new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelSegments: 4,
        bevelSize: 0.014,
        bevelThickness: 0.014,
      })
    );

    return {
      mats: allMaterials,
      geos: {
        mainHoopGeo,
        harnessBarGeo,
        xBraceAGeo,
        xBraceBGeo,
        rearBarLGeo,
        rearBarRGeo,
        gussetGeo,
        nosBottleGeo,
        nosHoseLGeo,
        nosHoseRGeo,
        nosMainLineGeo,
        subSurroundGeo,
        subConeGeo,
        subCapGeo,
        rearEnclosureGeo,
      },
      cleanup: () => {
        carbonTex.dispose();
        alcantaraTex.dispose();
        brushedTiTex.dispose();
        braidedTex.dispose();
        nosLabelTex.dispose();
        nosPsiTex.dispose();
        Object.values(allMaterials).forEach((m) => m.dispose());
        allGeos.forEach((g) => g.dispose());
      },
    };
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  // Real-time 60 FPS Subwoofer Cone Excursion & Synchronized Red Neon Pulse
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const { audioEnergy, isRevHolding } = telemetryRef.current;
    const liveEnergy = Math.max(audioEnergy, gtrAudioEngine.getAudioEnergy());

    // 1. Subtle 12" Subwoofer Cone Excursion synced to live audio energy
    const bassHit =
      liveEnergy * 0.012 * Math.sin(t * 48) +
      (isRevHolding ? 0.004 * Math.sin(t * 72) : 0);
    if (subLeftConeRef.current) {
      subLeftConeRef.current.position.z = bassHit;
    }
    if (subRightConeRef.current) {
      subRightConeRef.current.position.z = bassHit;
    }

    // 2. Synchronized Red Neon Pulse (matches CarModel underglow heartbeat + rev hold surge)
    const primaryWave = 0.5 + 0.5 * Math.sin(t * 2.1);
    const harmonic = 0.5 + 0.5 * Math.sin(t * 4.2 - 0.6);
    const pulse = 0.72 + 0.36 * (primaryWave * 0.78 + harmonic * 0.22);
    const holdBoost = isRevHolding ? 1.35 + liveEnergy * 1.1 : 0;
    const emissivePower = 2.1 * pulse + holdBoost;

    if (neonGroupRef.current) {
      neonGroupRef.current.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial && mat.emissiveIntensity !== undefined) {
          mat.emissiveIntensity = emissivePower;
        }
      });
    }

    if (rearRedLightRef.current) {
      rearRedLightRef.current.intensity = 0.55 * pulse + (isRevHolding ? 0.32 : 0);
    }
  });

  return (
    <group name="cockpit-rear-track-pack">
      {/* Rear Deck Red Ambient Bounce Light (illuminates roll cage, blue NOS bottles & carbon seats) */}
      {isCabinLightActive && (
        <pointLight
          ref={rearRedLightRef}
          position={[0, 0.86, -0.72]}
          color="#FF0022"
          intensity={0.55}
          distance={1.6}
          decay={2}
        />
      )}

      {/* === 1. BOLT-IN TRACK-SPEC HALF ROLL CAGE (GLOSSY NISMO RED #C80424) === */}
      <group name="nismo-half-roll-cage">
        <mesh geometry={geos.mainHoopGeo} material={mats.rollCageRed} />
        <mesh geometry={geos.harnessBarGeo} material={mats.rollCageRed} />
        <mesh geometry={geos.xBraceAGeo} material={mats.rollCageRed} />
        <mesh geometry={geos.xBraceBGeo} material={mats.rollCageRed} />
        <mesh geometry={geos.rearBarLGeo} material={mats.rollCageRed} />
        <mesh geometry={geos.rearBarRGeo} material={mats.rollCageRed} />

        {/* Central X-Brace Welded Billet Collar */}
        <mesh
          position={[0, 0.64, -0.61]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.darkGunmetal}
        >
          <cylinderGeometry args={[0.032, 0.032, 0.038, 20]} />
        </mesh>

        {/* Triangular Welded Gusset Plates at Upper Hoop Corners & Harness Bar Junctions */}
        {[
          { pos: [0.47, 0.96, -0.605] as [number, number, number], rotZ: -Math.PI * 0.72 },
          { pos: [-0.47, 0.96, -0.605] as [number, number, number], rotZ: Math.PI * 0.22 },
          { pos: [0.51, 0.78, -0.60] as [number, number, number], rotZ: Math.PI },
          { pos: [-0.51, 0.78, -0.60] as [number, number, number], rotZ: Math.PI / 2 },
        ].map((g, idx) => (
          <mesh
            key={`cage-gusset-${idx}`}
            position={g.pos}
            rotation={[0, 0, g.rotZ]}
            geometry={geos.gussetGeo}
            material={mats.rollCageRed}
          />
        ))}

        {/* Bolted Floor Mounting Plates (Left & Right Main Hoop Feet + Rear Strut Feet) */}
        {[
          [0.56, 0.256, -0.59],
          [-0.56, 0.256, -0.59],
          [0.45, 0.365, -0.95],
          [-0.45, 0.365, -0.95],
        ].map((fp, idx) => (
          <group key={`cage-plate-${idx}`} position={fp as [number, number, number]}>
            <RoundedBox
              args={[0.1, 0.012, 0.1]}
              radius={0.003}
              smoothness={3}
              material={mats.darkGunmetal}
            />
            {[
              [-0.032, -0.032],
              [0.032, -0.032],
              [-0.032, 0.032],
              [0.032, 0.032],
            ].map(([bx, bz], bIdx) => (
              <mesh
                key={`bolt-${bIdx}`}
                position={[bx, 0.008, bz]}
                material={mats.brushedAlum}
              >
                <cylinderGeometry args={[0.0055, 0.0055, 0.008, 6]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* === 2. CUSTOM REAR-SEAT-DELETE ENCLOSURE + DUAL 12" SUBWOOFERS + MONOBLOCK AMP === */}
      <group name="rear-seat-delete-audio-system">
        {/* Sculpted Carbon & Alcantara Rear Enclosure Base */}
        <mesh
          position={[0, 0, -1.01]}
          geometry={geos.rearEnclosureGeo}
          material={mats.alcantara}
        />

        {/* Lower Center Carbon Deck Floor Platform */}
        <RoundedBox
          args={[1.18, 0.028, 0.44]}
          radius={0.01}
          smoothness={4}
          position={[0, 0.265, -0.74]}
          material={mats.carbon}
        />

        {/* Dual 12-Inch Competition Subwoofers (Left & Right Pods Angled Slightly Inward) */}
        {[
          { side: "left", x: 0.39, rotY: -0.26, coneRef: subLeftConeRef },
          { side: "right", x: -0.39, rotY: 0.26, coneRef: subRightConeRef },
        ].map((sub) => (
          <group
            key={`subwoofer-${sub.side}`}
            position={[sub.x, 0.48, -0.77]}
            rotation={[-0.18, sub.rotY, 0]}
          >
            {/* Carbon Pod Baffle */}
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.carbon}>
              <cylinderGeometry args={[0.172, 0.182, 0.042, 36]} />
            </mesh>
            {/* Machined Gunmetal Trim Ring */}
            <mesh position={[0, 0, 0.022]} material={mats.darkGunmetal}>
              <torusGeometry args={[0.158, 0.008, 12, 36]} />
            </mesh>
            {/* Thick Rolled Rubber Surround (LatheGeometry) */}
            <mesh
              position={[0, 0, 0.016]}
              geometry={geos.subSurroundGeo}
              material={mats.subRubberSurround}
            />
            {/* Live Vibrating Concave Carbon Cone + Metallic Dust Cap */}
            <group ref={sub.coneRef}>
              <mesh
                position={[0, 0, 0.018]}
                geometry={geos.subConeGeo}
                material={mats.carbon}
              />
              <mesh
                position={[0, 0, 0.018]}
                geometry={geos.subCapGeo}
                material={mats.brushedAlum}
              />
            </group>
          </group>
        ))}

        {/* Central Monoblock Amplifier (Heatsink Cooling Fins + Backlit Logo Strip) */}
        <group position={[0, 0.295, -0.58]} rotation={[0.12, 0, 0]}>
          <RoundedBox
            args={[0.34, 0.038, 0.17]}
            radius={0.008}
            smoothness={4}
            material={mats.darkGunmetal}
          />
          {/* Brushed Aluminum Center Top Plate */}
          <RoundedBox
            args={[0.18, 0.041, 0.15]}
            radius={0.004}
            smoothness={3}
            material={mats.brushedAlum}
          />
          {/* Machined Heatsink Cooling Fins Left & Right */}
          {[-0.145, -0.13, -0.115, -0.1, 0.1, 0.115, 0.13, 0.145].map(
            (fx, idx) => (
              <RoundedBox
                key={`amp-fin-${idx}`}
                args={[0.006, 0.044, 0.155]}
                radius={0.002}
                smoothness={2}
                position={[fx, 0.002, 0]}
                material={mats.darkGunmetal}
              />
            )
          )}
        </group>

        {/* === RED NEON PULSE RINGS & AMPLIFIER FRAME STRIPS === */}
        <group ref={neonGroupRef} name="rear-audio-red-neon-pulse">
          {/* Glowing Red LED Rings Encircling Both 12" Subwoofers */}
          {[
            { x: 0.39, rotY: -0.26 },
            { x: -0.39, rotY: 0.26 },
          ].map((ring, idx) => (
            <group
              key={`sub-neon-${idx}`}
              position={[ring.x, 0.48, -0.77]}
              rotation={[-0.18, ring.rotY, 0]}
            >
              <mesh position={[0, 0, 0.029]} material={mats.redNeonPulse}>
                <torusGeometry args={[0.162, 0.0042, 12, 40]} />
              </mesh>
            </group>
          ))}

          {/* Recessed Red Neon Strips Framing Central Monoblock Amplifier + Backlit Center Badge */}
          <group position={[0, 0.312, -0.58]} rotation={[0.12, 0, 0]}>
            <mesh position={[0, 0.006, 0]} material={mats.redNeonPulse}>
              <cylinderGeometry args={[0.004, 0.004, 0.09, 10]} />
            </mesh>
            <mesh
              position={[0, -0.006, 0.09]}
              rotation={[0, 0, Math.PI / 2]}
              material={mats.redNeonPulse}
            >
              <cylinderGeometry args={[0.0032, 0.0032, 0.35, 10]} />
            </mesh>
            <mesh
              position={[0, -0.006, -0.09]}
              rotation={[0, 0, Math.PI / 2]}
              material={mats.redNeonPulse}
            >
              <cylinderGeometry args={[0.0032, 0.0032, 0.35, 10]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* === 3. TWIN NITROUS OXIDE (NOS) COBALT BLUE SYSTEM === */}
      <group name="twin-nos-package-system">
        {[-0.112, 0.112].map((nx, idx) => (
          <group
            key={`nos-bottle-${idx}`}
            position={[nx, 0.33, -0.84]}
            rotation={[0.52, idx === 0 ? 0.08 : -0.08, 0]}
          >
            {/* Curved-Shoulder Cobalt Blue Cylinder (LatheGeometry, 32 segs) */}
            <mesh
              geometry={geos.nosBottleGeo}
              material={mats.nosCobaltBlue}
              rotation={[0, idx === 0 ? 0.25 : -0.25, 0]}
            />

            {/* Dual CNC Billet Aluminum Bottle Clamping Brackets */}
            {[0.08, 0.23].map((by, bIdx) => (
              <group key={`nos-bracket-${bIdx}`} position={[0, by, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedAlum}>
                  <torusGeometry args={[0.074, 0.007, 12, 32]} />
                </mesh>
                <RoundedBox
                  args={[0.036, 0.022, 0.03]}
                  radius={0.004}
                  smoothness={3}
                  position={[0, 0, -0.078]}
                  material={mats.darkGunmetal}
                />
              </group>
            ))}

            {/* CNC Brass & Aluminum Valve Neck Assembly */}
            <group position={[0, 0.392, 0]}>
              {/* Brass Valve Body */}
              <mesh position={[0, 0.022, 0]} material={mats.cncBrass}>
                <cylinderGeometry args={[0.015, 0.017, 0.044, 16]} />
              </mesh>
              {/* Anodized Red Spoked Valve Handwheel on Top */}
              <mesh
                position={[0, 0.052, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                material={mats.anodizedRed}
              >
                <torusGeometry args={[0.024, 0.0042, 10, 24]} />
              </mesh>
              {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang, sIdx) => (
                <mesh
                  key={`spoke-${sIdx}`}
                  position={[0, 0.052, 0]}
                  rotation={[0, ang, Math.PI / 2]}
                  material={mats.anodizedRed}
                >
                  <cylinderGeometry args={[0.0026, 0.0026, 0.044, 8]} />
                </mesh>
              ))}

              {/* Mini Analog PSI Pressure Gauge Facing Forward Toward Driver */}
              <group position={[idx === 0 ? 0.028 : -0.028, 0.024, 0.012]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.brushedAlum}>
                  <cylinderGeometry args={[0.021, 0.021, 0.014, 24]} />
                </mesh>
                <mesh position={[0, 0, 0.0076]} material={mats.psiDial}>
                  <circleGeometry args={[0.0185, 24]} />
                </mesh>
              </group>

              {/* Red & Blue Anodized Hex AN Outlet Fittings */}
              <mesh
                position={[0, 0.02, 0.02]}
                rotation={[Math.PI / 2, 0, 0]}
                material={mats.anodizedBlue}
              >
                <cylinderGeometry args={[0.009, 0.009, 0.016, 6]} />
              </mesh>
              <mesh
                position={[0, 0.02, 0.032]}
                rotation={[Math.PI / 2, 0, 0]}
                material={mats.anodizedRed}
              >
                <cylinderGeometry args={[0.0085, 0.0085, 0.014, 6]} />
              </mesh>
            </group>
          </group>
        ))}

        {/* Stainless Braided Feed Hoses + Central Billet Y-Block Manifold into Console */}
        <mesh geometry={geos.nosHoseLGeo} material={mats.braidedHose} />
        <mesh geometry={geos.nosHoseRGeo} material={mats.braidedHose} />
        <mesh geometry={geos.nosMainLineGeo} material={mats.braidedHose} />

        {/* Central Billet Y-Block Distribution Manifold */}
        <group position={[0, 0.555, -0.54]}>
          <RoundedBox
            args={[0.048, 0.024, 0.032]}
            radius={0.006}
            smoothness={3}
            material={mats.anodizedBlue}
          />
          {[-0.022, 0.022].map((ax, idx) => (
            <mesh
              key={`y-an-${idx}`}
              position={[ax, 0.004, -0.014]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.anodizedRed}
            >
              <cylinderGeometry args={[0.0075, 0.0075, 0.014, 6]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}
