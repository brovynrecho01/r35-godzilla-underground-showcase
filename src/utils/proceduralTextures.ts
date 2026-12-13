import * as THREE from "three";

export interface CarbonFiberTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface InteriorTextureSet {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface GarageConcreteTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

/**
 * Seamlessly tileable periodic smooth value noise on an integer period grid.
 */
function periodicNoise2D(
  x: number,
  y: number,
  period: number,
  seed: number
): number {
  const px = x * period;
  const py = y * period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;

  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const a = hash2D(ix0, iy0, seed);
  const b = hash2D(ix1, iy0, seed);
  const c = hash2D(ix0, iy1, seed);
  const d = hash2D(ix1, iy1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmPeriodic(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let value = 0;
  let amp = 0.5;
  let freq = basePeriod;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    value += periodicNoise2D(u, v, freq, seed + o * 37) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

/**
 * Convert a seamlessly tileable scalar heightfield [0..1] into a tangent-space normal map.
 */
function buildNormalCanvasFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const data = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates sharp, seamlessly tileable 2x2 Twill Carbon Fiber PBR textures:
 * - Dark directional weave color map
 * - Height bump map + tangent-space normal map
 * - Anisotropic-feel roughness map
 */
export function createCarbonFiberTextures(
  repeatX = 18,
  repeatY = 18
): CarbonFiberTextureSet {
  const size = 512;
  const cells = 16;
  const cellSize = size / cells;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && bumpCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const cellY = Math.floor(y / cellSize);
      const localV = (y % cellSize) / cellSize;

      for (let x = 0; x < size; x++) {
        const cellX = Math.floor(x / cellSize);
        const localU = (x % cellSize) / cellSize;

        const twillPhase = (cellX + cellY) & 3;
        const isWarpHorizontal = twillPhase < 2;

        const along = isWarpHorizontal ? localU : localV;
        const across = isWarpHorizontal ? localV : localU;

        const spanHalf = twillPhase % 2;
        const spanPos = (spanHalf + along) * 0.5;

        const alongArch = Math.sin(spanPos * Math.PI);
        const acrossArch = Math.sin(across * Math.PI);
        const strandRipple = 0.5 + 0.5 * Math.sin(across * Math.PI * 10);

        const towHeight =
          Math.pow(alongArch, 0.55) * Math.pow(acrossArch, 0.4) * 0.85 +
          strandRipple * 0.08 +
          0.07;

        const clampedHeight = Math.max(0, Math.min(1, towHeight));
        heightField[y * size + x] = clampedHeight;

        const orientationBias = isWarpHorizontal ? 1.0 : 0.72;
        const microHighlight = Math.pow(alongArch, 1.4) * Math.pow(acrossArch, 0.6);

        const baseLum =
          10 +
          microHighlight * 28 * orientationBias +
          strandRipple * 4 * orientationBias;

        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.min(255, Math.round(baseLum * 0.94));
        colorImg.data[idx + 1] = Math.min(255, Math.round(baseLum * 0.98));
        colorImg.data[idx + 2] = Math.min(255, Math.round(baseLum * 1.08));
        colorImg.data[idx + 3] = 255;

        const bumpVal = Math.round(clampedHeight * 255);
        bumpImg.data[idx] = bumpVal;
        bumpImg.data[idx + 1] = bumpVal;
        bumpImg.data[idx + 2] = bumpVal;
        bumpImg.data[idx + 3] = 255;

        const roughScalar = isWarpHorizontal
          ? 0.24 + (1 - clampedHeight) * 0.42
          : 0.34 + (1 - clampedHeight) * 0.4;
        const roughVal = Math.round(Math.max(0, Math.min(1, roughScalar)) * 255);
        roughImg.data[idx] = roughVal;
        roughImg.data[idx + 1] = roughVal;
        roughImg.data[idx + 2] = roughVal;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.8);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false);

  return {
    map,
    bumpMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates seamlessly tileable Micro-Grain Leather or Alcantara normal + roughness + bump maps
 * for automotive cabin upholstery (dashboard, door trims, bucket seats, steering wheel).
 */
export function createLeatherAlcantaraTextures(
  variant: "leather" | "alcantara" = "leather",
  repeatX = 12,
  repeatY = 12
): InteriorTextureSet {
  const size = 512;
  const heightField = new Float32Array(size * size);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  if (variant === "leather") {
    const grid = 28;
    const ptsX = new Float32Array(grid * grid);
    const ptsY = new Float32Array(grid * grid);

    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const i = gy * grid + gx;
        ptsX[i] = gx + 0.15 + hash2D(gx, gy, 11) * 0.7;
        ptsY[i] = gy + 0.15 + hash2D(gx, gy, 29) * 0.7;
      }
    }

    for (let y = 0; y < size; y++) {
      const py = (y / size) * grid;
      const cy = Math.floor(py);

      for (let x = 0; x < size; x++) {
        const px = (x / size) * grid;
        const cx = Math.floor(px);

        let d1 = 999;
        let d2 = 999;

        for (let oy = -1; oy <= 1; oy++) {
          const ngy = ((cy + oy) % grid + grid) % grid;
          for (let ox = -1; ox <= 1; ox++) {
            const ngx = ((cx + ox) % grid + grid) % grid;
            const idx = ngy * grid + ngx;

            let dx = ptsX[idx] - px;
            let dy = ptsY[idx] - py;
            if (dx > grid * 0.5) dx -= grid;
            if (dx < -grid * 0.5) dx += grid;
            if (dy > grid * 0.5) dy -= grid;
            if (dy < -grid * 0.5) dy += grid;

            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }

        const edge = Math.min(1, (d2 - d1) * 2.4);
        const microNoise = hash2D(x, y, 73) * 0.08;
        const h = Math.max(0, Math.min(1, Math.pow(edge, 0.55) * 0.92 + microNoise));
        heightField[y * size + x] = h;
      }
    }
  } else {
    for (let y = 0; y < size; y++) {
      const ny = (y / size) * Math.PI * 2;
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * Math.PI * 2;
        const fineGrain = hash2D(x, y, 97);
        const medGrain = hash2D(x >> 1, y >> 1, 131);
        const nap = 0.5 + 0.5 * Math.sin(nx * 6 + Math.cos(ny * 4) * 1.4);
        const h = fineGrain * 0.58 + medGrain * 0.27 + nap * 0.15;
        heightField[y * size + x] = Math.max(0, Math.min(1, h));
      }
    }
  }

  if (bumpCtx && roughCtx) {
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let i = 0; i < size * size; i++) {
      const h = heightField[i];
      const bumpByte = Math.round(h * 255);

      const roughScalar =
        variant === "leather"
          ? 0.56 + (1 - h) * 0.28
          : 0.8 + (1 - h) * 0.18;

      const roughByte = Math.round(Math.max(0, Math.min(1, roughScalar)) * 255);

      const p = i * 4;
      bumpImg.data[p] = bumpByte;
      bumpImg.data[p + 1] = bumpByte;
      bumpImg.data[p + 2] = bumpByte;
      bumpImg.data[p + 3] = 255;

      roughImg.data[p] = roughByte;
      roughImg.data[p + 1] = roughByte;
      roughImg.data[p + 2] = roughByte;
      roughImg.data[p + 3] = 255;
    }

    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalStrength = variant === "leather" ? 1.85 : 1.15;
  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, normalStrength);

  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false);

  return {
    normalMap,
    roughnessMap,
    bumpMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * High-resolution seamless Underground Garage Concrete Floor PBR textures:
 * - Fine concrete mineral grain + aggregate variation
 * - Recessed concrete slab expansion joints (2x2 grid per tile)
 * - Subtle rubber tire tracks across slabs
 * - Wet/dry puddle masks in roughnessMap & flattened water normals in normalMap
 *   so neon lights & red underglow break naturally across damp vs dry asphalt-concrete
 */
export function createGarageConcreteTextures(
  repeatX = 9,
  repeatY = 9
): GarageConcreteTextureSet {
  const size = 1024;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    const half = size / 2;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      // Distance to nearest horizontal expansion joint (at y = 0 and y = 512)
      const distJointY = Math.min(
        Math.min(y, size - y),
        Math.abs(y - half)
      );

      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Distance to nearest vertical expansion joint (at x = 0 and x = 512)
        const distJointX = Math.min(
          Math.min(x, size - x),
          Math.abs(x - half)
        );
        const jointDist = Math.min(distJointX, distJointY);

        // Expansion joint recessed groove profile (width ~6px with soft bevel)
        const jointFactor =
          jointDist < 4
            ? 0.0
            : jointDist < 10
              ? (jointDist - 4) / 6
              : 1.0;

        // Multi-scale concrete grain & macro mottling
        const macroMottle = fbmPeriodic(u, v, 4, 3, 211);
        const midGrain = fbmPeriodic(u, v, 16, 3, 419);
        const fineSpeck = hash2D(x, y, 607);

        // Wet puddle mask: organic low-frequency pools with smooth damp halos
        const puddleNoise = fbmPeriodic(u, v, 3, 4, 883);
        // Smoothstep wet puddle factor: 0 = dry concrete, 1 = standing wet puddle
        const wetRaw = Math.max(0, Math.min(1, (puddleNoise - 0.44) / 0.2));
        const wetness = wetRaw * wetRaw * (3 - 2 * wetRaw);

        // Subtle dual tire-rubber tracks sweeping smoothly along the slab
        const trackWave = Math.sin(v * Math.PI * 2) * 0.035;
        const tireDist1 = Math.abs(((u + trackWave + 1) % 1) - 0.31);
        const tireDist2 = Math.abs(((u + trackWave + 1) % 1) - 0.69);
        const minTireDist = Math.min(tireDist1, tireDist2);
        const tireMark =
          minTireDist < 0.055
            ? (1 - minTireDist / 0.055) * (0.45 + 0.55 * midGrain) * 0.42
            : 0;

        // Concrete surface height: rough when dry, flattened glassy plane inside puddles
        const dryHeight =
          (macroMottle * 0.38 + midGrain * 0.42 + fineSpeck * 0.2) *
            (0.45 + 0.55 * jointFactor);
        const waterLevel = 0.52;
        const h =
          dryHeight * (1 - wetness * 0.88) + waterLevel * (wetness * 0.88);
        heightField[y * size + x] = Math.max(0, Math.min(1, h));

        // Base color: dark underground concrete, darker in wet puddles, expansion joints & tire marks
        const dryLum = 22 + macroMottle * 16 + midGrain * 10 + fineSpeck * 5;
        const wetDarken = 1 - wetness * 0.38;
        const jointDarken = 0.32 + 0.68 * jointFactor;
        const tireDarken = 1 - tireMark * 0.55;
        const lum = dryLum * wetDarken * jointDarken * tireDarken;

        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(Math.max(4, Math.min(255, lum * 0.94)));
        colorImg.data[idx + 1] = Math.round(Math.max(5, Math.min(255, lum * 0.99)));
        colorImg.data[idx + 2] = Math.round(Math.max(8, Math.min(255, lum * 1.16)));
        colorImg.data[idx + 3] = 255;

        // Roughness: glassy puddles (0.09..0.18), damp halos (0.35..0.55), dry concrete (0.72..0.92)
        const dryRough = 0.72 + midGrain * 0.16 + fineSpeck * 0.06 - tireMark * 0.14;
        const wetRough = 0.09 + fineSpeck * 0.05;
        let roughScalar = dryRough * (1 - wetness) + wetRough * wetness;
        // Joints trap slight moisture
        if (jointFactor < 0.7) {
          roughScalar = Math.min(roughScalar, 0.45);
        }

        const roughByte = Math.round(Math.max(0.06, Math.min(0.98, roughScalar)) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.4);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Seamless cast-concrete architectural pillar & wall panel PBR texture set.
 */
export function createConcreteWallTextures(
  repeatX = 2,
  repeatY = 4
): GarageConcreteTextureSet {
  const size = 512;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      // Horizontal formwork panel seam every 128px
      const seamDist = Math.min(y % 128, 128 - (y % 128));
      const seam = seamDist < 3 ? 0.25 : 1.0;

      for (let x = 0; x < size; x++) {
        const u = x / size;
        const streak = fbmPeriodic(u, v * 0.25, 8, 3, 521);
        const grain = fbmPeriodic(u, v, 16, 3, 733);
        const fine = hash2D(x, y, 919);

        const h = (streak * 0.35 + grain * 0.45 + fine * 0.2) * seam;
        heightField[y * size + x] = h;

        const lum = (16 + streak * 14 + grain * 10 + fine * 4) * seam;
        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(lum * 0.92);
        colorImg.data[idx + 1] = Math.round(lum * 0.96);
        colorImg.data[idx + 2] = Math.round(lum * 1.12);
        colorImg.data[idx + 3] = 255;

        const roughByte = Math.round((0.78 + (1 - h) * 0.18) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.2);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 4);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 4);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 4);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates seamlessly tileable Perforated Nappa Leather textures (Albedo + Normal + Bump + Roughness)
 * with fine organic leather pebble pores and crisp regular diamond micro-perforations.
 */
export function createPerforatedAlcantaraTextures(
  repeatX = 6,
  repeatY = 9
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && bumpCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    const step = 16;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = Math.floor(y / step);
      const localY = (y % step) - step * 0.5;
      const xShift = (row % 2) * (step * 0.5);

      for (let x = 0; x < size; x++) {
        const u = x / size;
        const shiftedX = (x + xShift) % size;
        const localX = (shiftedX % step) - step * 0.5;
        const holeDist = Math.hypot(localX, localY);

        // Organic Nappa leather micro-pore grain
        const pebble = fbmPeriodic(u, v, 24, 3, 401);
        const micro = hash2D(x, y, 613) * 0.12;
        let h = 0.72 + pebble * 0.22 + micro * 0.06;

        let r = Math.round(14 + pebble * 8);
        let g = Math.round(15 + pebble * 8);
        let b = Math.round(19 + pebble * 9);
        let rough = 0.52 + (1 - pebble) * 0.24;

        // Crisp bevelled micro-perforation hole with subtle crimson backing peek
        if (holeDist < 3.4) {
          const rimT = Math.max(0, Math.min(1, (holeDist - 1.8) / 1.6));
          h *= 0.1 + 0.9 * rimT * rimT;
          if (holeDist < 1.85) {
            // Deep hole with faint crimson Alcantara backing
            r = 26;
            g = 4;
            b = 9;
            rough = 0.96;
          } else {
            // Recessed hole bevel rim
            r = Math.round(r * (0.4 + 0.6 * rimT));
            g = Math.round(g * (0.35 + 0.65 * rimT));
            b = Math.round(b * (0.35 + 0.65 * rimT));
            rough = 0.82;
          }
        }

        const clampedH = Math.max(0, Math.min(1, h));
        heightField[y * size + x] = clampedH;

        const idx = (y * size + x) * 4;
        colorImg.data[idx] = r;
        colorImg.data[idx + 1] = g;
        colorImg.data[idx + 2] = b;
        colorImg.data[idx + 3] = 255;

        const bumpByte = Math.round(clampedH * 255);
        bumpImg.data[idx] = bumpByte;
        bumpImg.data[idx + 1] = bumpByte;
        bumpImg.data[idx + 2] = bumpByte;
        bumpImg.data[idx + 3] = 255;

        const roughByte = Math.round(Math.max(0.1, Math.min(0.98, rough)) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.6);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates directional Brushed Dark Titanium PBR textures (Albedo + Normal + Roughness)
 * for gauge bezels, paddle shifters, switchgear panels, and racing pedals.
 */
export function createBrushedTitaniumTextures(
  repeatX = 4,
  repeatY = 4
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      // Fine anisotropic brushed streaks along horizontal X axis
      const rowStreak = hash2D(0, y, 701) * 0.55 + hash2D(0, y >> 1, 709) * 0.45;
      for (let x = 0; x < size; x++) {
        const longGrain = periodicNoise2D(x / size, y / size, 6, 719);
        const micro = hash2D(x >> 2, y, 727) * 0.28;
        const h = Math.max(0, Math.min(1, rowStreak * 0.55 + longGrain * 0.25 + micro * 0.2));
        heightField[y * size + x] = h;

        const lum = 108 + h * 46;
        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(lum * 0.94);
        colorImg.data[idx + 1] = Math.round(lum * 0.98);
        colorImg.data[idx + 2] = Math.round(Math.min(255, lum * 1.07));
        colorImg.data[idx + 3] = 255;

        const roughByte = Math.round((0.18 + (1 - h) * 0.22) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 1.35);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates sharp 45-degree Diamond Knurling PBR textures (Albedo + Normal + Bump + Roughness)
 * for machined rotary climate/setup dials and mini steering wheel traction dial.
 */
export function createDiamondKnurlTextures(
  repeatX = 10,
  repeatY = 2
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && bumpCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    const freq = 16; // 16 diamond pyramids per tile

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;

        // 45-degree crossed triangular saw waves forming crisp diamond pyramids
        const d1 = Math.abs((((u + v) * freq) % 1 + 1) % 1 - 0.5) * 2;
        const d2 = Math.abs((((u - v) * freq) % 1 + 1) % 1 - 0.5) * 2;
        const pyramid = Math.min(d1, d2);
        const h = Math.pow(pyramid, 0.72);
        heightField[y * size + x] = h;

        const lum = 48 + h * 150;
        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(lum * 0.95);
        colorImg.data[idx + 1] = Math.round(lum * 0.98);
        colorImg.data[idx + 2] = Math.round(Math.min(255, lum * 1.05));
        colorImg.data[idx + 3] = 255;

        const bumpByte = Math.round(h * 255);
        bumpImg.data[idx] = bumpByte;
        bumpImg.data[idx + 1] = bumpByte;
        bumpImg.data[idx + 2] = bumpByte;
        bumpImg.data[idx + 3] = 255;

        const roughByte = Math.round((0.16 + (1 - h) * 0.42) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 3.4);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates precision Double Red Contrast Stitching strip textures (Albedo + Bump + Roughness)
 * for dashboard leather seams, knee bolsters, armrests, and center console edges.
 */
export function createDoubleRedStitchTexture(
  repeatX = 18,
  repeatY = 1
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 256;
  const h = 64;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext("2d");

  if (colorCtx && bumpCtx && roughCtx) {
    // Dark leather backing
    colorCtx.fillStyle = "#0b0c10";
    colorCtx.fillRect(0, 0, w, h);

    bumpCtx.fillStyle = "#888888";
    bumpCtx.fillRect(0, 0, w, h);

    roughCtx.fillStyle = "#b8b8b8";
    roughCtx.fillRect(0, 0, w, h);

    // Recessed center seam groove
    colorCtx.fillStyle = "#040507";
    colorCtx.fillRect(0, 29, w, 6);
    bumpCtx.fillStyle = "#222222";
    bumpCtx.fillRect(0, 29, w, 6);

    // Twin parallel crimson stitch dashes above & below center seam
    const stitchYs = [16, 48];
    for (const sy of stitchYs) {
      for (let x = 6; x < w; x += 28) {
        // Needle puncture dimples
        bumpCtx.fillStyle = "#141414";
        bumpCtx.fillRect(x - 2, sy - 2, 3, 5);
        bumpCtx.fillRect(x + 17, sy - 2, 3, 5);

        // Raised glossy red thread dash
        colorCtx.fillStyle = "#E0082E";
        colorCtx.fillRect(x, sy - 2, 17, 5);
        colorCtx.fillStyle = "#FF3A5C";
        colorCtx.fillRect(x + 2, sy - 1, 13, 2);

        bumpCtx.fillStyle = "#f2f2f2";
        bumpCtx.fillRect(x, sy - 2, 17, 5);

        roughCtx.fillStyle = "#666666";
        roughCtx.fillRect(x, sy - 2, 17, 5);
      }
    }
  }

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates a fine dark metallic perforated speaker grille mesh texture for door cards.
 */
export function createSpeakerGrilleTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  if (colorCtx && bumpCtx) {
    colorCtx.fillStyle = "#1b1f29";
    colorCtx.fillRect(0, 0, size, size);
    bumpCtx.fillStyle = "#d8d8d8";
    bumpCtx.fillRect(0, 0, size, size);

    const step = 10;
    for (let row = 0; row < size / step; row++) {
      const cy = row * step + step * 0.5;
      const offset = (row % 2) * (step * 0.5);
      for (let col = -1; col <= size / step; col++) {
        const cx = col * step + offset + step * 0.5;
        colorCtx.beginPath();
        colorCtx.arc(cx, cy, 2.8, 0, Math.PI * 2);
        colorCtx.fillStyle = "#040507";
        colorCtx.fill();

        bumpCtx.beginPath();
        bumpCtx.arc(cx, cy, 3.0, 0, Math.PI * 2);
        bumpCtx.fillStyle = "#141414";
        bumpCtx.fill();
      }
    }
  }

  const map = configureTexture(colorCanvas, 2, 2, true, 4);
  const bumpMap = configureTexture(bumpCanvas, 2, 2, false, 4);

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates an ultra-sharp 1024x512 emissive Nissan GT-R R35 NISMO 3-dial instrument cluster texture:
 * - Left: Multi-info Boost & Gear digital/analog pod
 * - Center: Large NISMO Tachometer (0–9 x1000 RPM) with glowing 7,000–9,000 RPM redline
 * - Right: Speedometer up to 340 km/h
 * (3D glowing red needles are rendered as real 3D meshes in CockpitInterior.tsx)
 */
export function createCockpitGaugeTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#040508";
    ctx.fillRect(0, 0, w, h);

    // Subtle cockpit red-amber ambient backlight glow
    const bgGlow = ctx.createRadialGradient(w * 0.5, h * 0.52, 30, w * 0.5, h * 0.52, 460);
    bgGlow.addColorStop(0, "rgba(217, 4, 41, 0.24)");
    bgGlow.addColorStop(0.6, "rgba(18, 22, 34, 0.14)");
    bgGlow.addColorStop(1, "rgba(4, 5, 8, 0)");
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    const drawAnalogDial = (opts: {
      cx: number;
      cy: number;
      radius: number;
      faceInner: string;
      faceOuter: string;
      maxVal: number;
      majorStep: number;
      minorPerMajor: number;
      redlineFrom?: number;
      unitLabel: string;
      subLabel?: string;
    }) => {
      const {
        cx,
        cy,
        radius,
        faceInner,
        faceOuter,
        maxVal,
        majorStep,
        minorPerMajor,
        redlineFrom,
        unitLabel,
        subLabel,
      } = opts;

      const startA = Math.PI * 0.75;
      const endA = Math.PI * 2.25;

      // Deep dial face gradient
      const faceGrad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
      faceGrad.addColorStop(0, faceInner);
      faceGrad.addColorStop(1, faceOuter);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = faceGrad;
      ctx.fill();

      // Subtle inner metallic ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 4, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.stroke();

      // Glowing redline arc (7,000–9,000 RPM)
      if (redlineFrom !== undefined) {
        const redStartA = startA + (redlineFrom / maxVal) * (endA - startA);
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 18, redStartA, endA);
        ctx.lineWidth = 14;
        ctx.strokeStyle = "rgba(255, 0, 34, 0.85)";
        ctx.stroke();
      }

      const majorCount = Math.round(maxVal / majorStep);
      const totalTicks = majorCount * minorPerMajor;

      for (let i = 0; i <= totalTicks; i++) {
        const val = (i / totalTicks) * maxVal;
        const a = startA + (i / totalTicks) * (endA - startA);
        const isMajor = i % minorPerMajor === 0;
        const isRed = redlineFrom !== undefined && val >= redlineFrom;

        const rOuter = radius - 10;
        const rInner = isMajor ? radius - 34 : radius - 22;

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
        ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
        ctx.lineWidth = isMajor ? 4 : 2;
        ctx.strokeStyle = isRed ? "#FF1E38" : isMajor ? "#F4F6FA" : "rgba(244,246,250,0.55)";
        ctx.stroke();

        if (isMajor) {
          const textR = radius - 58;
          const labelNum = Math.round(val);
          ctx.fillStyle = isRed ? "#FF2E4C" : "#F4F6FA";
          ctx.font = `bold ${radius > 160 ? 28 : 20}px monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            String(labelNum),
            cx + Math.cos(a) * textR,
            cy + Math.sin(a) * textR
          );
        }
      }

      // Labels
      ctx.fillStyle = "#E5A93B";
      ctx.font = `bold ${radius > 160 ? 22 : 16}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText(unitLabel, cx, cy + radius * 0.48);

      if (subLabel) {
        ctx.fillStyle = "rgba(244,246,250,0.72)";
        ctx.font = "bold 14px monospace";
        ctx.fillText(subLabel, cx, cy + radius * 0.64);
      }
    };

    // === LEFT POD: Multi-Info Boost / Gear Display ===
    const lx = 185;
    const ly = 270;
    const lr = 148;
    const lGrad = ctx.createRadialGradient(lx, ly, 10, lx, ly, lr);
    lGrad.addColorStop(0, "#10141f");
    lGrad.addColorStop(1, "#06080d");
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fillStyle = lGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.stroke();

    // Boost pressure arc around top of left pod
    ctx.beginPath();
    ctx.arc(lx, ly, lr - 16, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, lr - 16, Math.PI * 0.85, Math.PI * 1.85);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#00F0FF";
    ctx.stroke();

    ctx.fillStyle = "#8A93A6";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "center";
    ctx.fillText("R-MODE // GEAR", lx, ly - 58);

    ctx.fillStyle = "#FF1E38";
    ctx.font = "bold 92px monospace";
    ctx.fillText("1", lx, ly + 8);

    ctx.fillStyle = "#00F0FF";
    ctx.font = "bold 20px monospace";
    ctx.fillText("BOOST 1.52 BAR", lx, ly + 66);

    ctx.fillStyle = "#E5A93B";
    ctx.font = "bold 14px monospace";
    ctx.fillText("OIL 94°C  ·  H2O 86°C", lx, ly + 96);

    // === CENTER POD: Large Iconic NISMO Carbon-Face Tachometer (0–9 x1000 RPM, Redline 7,000–9,000) ===
    // Draw subtle diagonal 2x2 carbon weave clipped inside the central tachometer circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(512, 266, 196, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#120408";
    ctx.fillRect(316, 70, 392, 392);
    for (let cy = 70; cy < 462; cy += 12) {
      for (let cx = 316; cx < 708; cx += 12) {
        const phase = ((cx + cy) / 12) % 4;
        ctx.fillStyle = phase < 2 ? "rgba(255, 255, 255, 0.055)" : "rgba(0, 0, 0, 0.35)";
        ctx.fillRect(cx, cy, 10, 10);
      }
    }
    ctx.restore();

    drawAnalogDial({
      cx: 512,
      cy: 266,
      radius: 196,
      faceInner: "rgba(96, 6, 20, 0.56)",
      faceOuter: "rgba(18, 3, 7, 0.88)",
      maxVal: 9,
      majorStep: 1,
      minorPerMajor: 4,
      redlineFrom: 7,
      unitLabel: "NISMO",
      subLabel: "x1000 RPM",
    });

    // === RIGHT POD: 340 KM/H Speedometer ===
    drawAnalogDial({
      cx: 839,
      cy: 270,
      radius: 148,
      faceInner: "#12151f",
      faceOuter: "#06080d",
      maxVal: 340,
      majorStep: 40,
      minorPerMajor: 2,
      unitLabel: "KM/H",
      subLabel: "GT-R R35",
    });

    // Digital odometer / speed box at bottom of right dial
    ctx.fillStyle = "rgba(0, 240, 255, 0.14)";
    ctx.fillRect(787, 362, 104, 28);
    ctx.strokeStyle = "rgba(0, 240, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(787, 362, 104, 28);
    ctx.fillStyle = "#F4F6FA";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "center";
    ctx.fillText("000 KM/H", 839, 377);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ultra-sharp 1024x512 emissive GT-R R35 NISMO Multi-Function Display (MFD):
 * Boost Pressure (BAR), Oil Temp, Water Temp, circular G-Force meter, and NISMO Torque Curve.
 */
export function createCockpitMfdTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Deep OLED black canvas
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, w, h);

    // Subtle telemetry grid background
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 54);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 54; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Header bar
    ctx.fillStyle = "#D90429";
    ctx.fillRect(0, 0, w, 54);
    ctx.fillStyle = "#F4F6FA";
    ctx.font = "bold 24px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("GT-R NISMO // MFD LIVE TELEMETRY", 26, 27);
    ctx.textAlign = "right";
    ctx.fillStyle = "#FFE3E8";
    ctx.fillText("VR38DETT · R-MODE", w - 26, 27);

    // === LEFT COLUMN: Boost, Oil Temp, Water Temp Bars ===
    const metrics = [
      { label: "BOOST PRESSURE", value: "1.52 BAR", fill: 0.85, color: "#FF1E38" },
      { label: "ENGINE OIL TEMP", value: "94 °C", fill: 0.62, color: "#E5A93B" },
      { label: "WATER COOLANT", value: "86 °C", fill: 0.54, color: "#00F0FF" },
    ];

    metrics.forEach((m, idx) => {
      const y = 92 + idx * 82;
      ctx.fillStyle = "#8A93A6";
      ctx.font = "bold 18px monospace";
      ctx.textAlign = "left";
      ctx.fillText(m.label, 30, y);

      ctx.fillStyle = "#F4F6FA";
      ctx.font = "bold 22px monospace";
      ctx.textAlign = "right";
      ctx.fillText(m.value, 470, y);

      ctx.fillStyle = "#121621";
      ctx.fillRect(30, y + 18, 440, 24);
      ctx.fillStyle = m.color;
      ctx.fillRect(30, y + 18, Math.round(440 * m.fill), 24);

      // Tick dividers on bar
      ctx.strokeStyle = "#05060a";
      ctx.lineWidth = 2;
      for (let t = 1; t < 10; t++) {
        const tx = 30 + t * 44;
        ctx.beginPath();
        ctx.moveTo(tx, y + 18);
        ctx.lineTo(tx, y + 42);
        ctx.stroke();
      }
    });

    // === BOTTOM LEFT: NISMO Torque & Power Curve Graph ===
    const gx = 30;
    const gy = 340;
    const gw = 440;
    const gh = 142;

    ctx.fillStyle = "rgba(12, 15, 24, 0.9)";
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(gx, gy, gw, gh);

    ctx.fillStyle = "#E5A93B";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "left";
    ctx.fillText("TORQUE CURVE // 652 NM PEAK", gx + 12, gy + 20);

    // Torque curve (gold/amber)
    ctx.beginPath();
    ctx.moveTo(gx + 16, gy + gh - 18);
    ctx.bezierCurveTo(
      gx + 110,
      gy + 34,
      gx + 260,
      gy + 32,
      gx + gw - 16,
      gy + 68
    );
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#E5A93B";
    ctx.stroke();

    // Power curve (crimson)
    ctx.beginPath();
    ctx.moveTo(gx + 16, gy + gh - 14);
    ctx.bezierCurveTo(
      gx + 180,
      gy + gh - 34,
      gx + 320,
      gy + 42,
      gx + gw - 16,
      gy + 28
    );
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#FF1E38";
    ctx.stroke();

    // === RIGHT PANEL: Circular G-Force Meter & AWD Split ===
    const cx = 752;
    const cy = 248;

    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 2;
    [45, 90, 136].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    ctx.beginPath();
    ctx.moveTo(cx - 146, cy);
    ctx.lineTo(cx + 146, cy);
    ctx.moveTo(cx, cy - 146);
    ctx.lineTo(cx, cy + 146);
    ctx.strokeStyle = "rgba(229,169,59,0.4)";
    ctx.stroke();

    // Active G-force indicator dot + glowing halo
    ctx.beginPath();
    ctx.arc(cx + 18, cy - 14, 22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 30, 56, 0.3)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 18, cy - 14, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#FF1E38";
    ctx.fill();

    ctx.fillStyle = "#F4F6FA";
    ctx.font = "bold 20px monospace";
    ctx.textAlign = "center";
    ctx.fillText("G-FORCE METER // 0.00G", cx, 424);

    ctx.fillStyle = "#00F0FF";
    ctx.font = "bold 17px monospace";
    ctx.fillText("ATTESA E-TS TORQUE SPLIT  35F : 65R", cx, 464);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-frequency cast Crinkle / Wrinkle Paint micro-bump & roughness textures
 * for authentic NISMO Crinkle Red VR38DETT valve covers.
 */
/**
 * Generates high-frequency NISMO Crinkle Red Powder-Coat PBR textures (Normal + Bump + Roughness)
 * with fine sand-grain wrinkle micro-relief and 0.42–0.54 roughness range for VR38DETT valve covers.
 */
export function createCrinklePaintTextures(
  repeatX = 10,
  repeatY = 10
): {
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (bumpCtx && roughCtx) {
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const wrinkle = fbmPeriodic(u, v, 36, 3, 307);
        const sandGrain = hash2D(x, y, 509);
        const subGrain = hash2D(x >> 1, y >> 1, 523);
        const h = Math.max(
          0,
          Math.min(1, wrinkle * 0.42 + subGrain * 0.3 + sandGrain * 0.28)
        );
        heightField[y * size + x] = h;

        const bumpByte = Math.round(h * 255);
        // Authentic powder-coat roughness range: 0.42 – 0.54
        const roughScalar = 0.42 + (1 - h) * 0.12;
        const roughByte = Math.round(roughScalar * 255);

        const idx = (y * size + x) * 4;
        bumpImg.data[idx] = bumpByte;
        bumpImg.data[idx + 1] = bumpByte;
        bumpImg.data[idx + 2] = bumpByte;
        bumpImg.data[idx + 3] = 255;

        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.4);

  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    normalMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates Sand-Cast Aluminum PBR textures (Albedo + Normal + Bump + Roughness)
 * for VR38DETT twin intake plenums, throttle bodies, and cylinder heads (metalness 0.86, roughness ~0.36).
 */
export function createSandCastAluminumTextures(
  repeatX = 6,
  repeatY = 6
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && bumpCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const mottle = fbmPeriodic(u, v, 10, 3, 631);
        const microPit = fbmPeriodic(u, v, 40, 2, 643);
        const grit = hash2D(x, y, 653);
        const h = Math.max(
          0,
          Math.min(1, mottle * 0.35 + microPit * 0.4 + grit * 0.25)
        );
        heightField[y * size + x] = h;

        const lum = 148 + h * 46;
        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(lum * 0.96);
        colorImg.data[idx + 1] = Math.round(lum * 0.99);
        colorImg.data[idx + 2] = Math.round(Math.min(255, lum * 1.04));
        colorImg.data[idx + 3] = 255;

        const bumpByte = Math.round(h * 255);
        bumpImg.data[idx] = bumpByte;
        bumpImg.data[idx + 1] = bumpByte;
        bumpImg.data[idx + 2] = bumpByte;
        bumpImg.data[idx + 3] = 255;

        const roughByte = Math.round((0.3 + (1 - h) * 0.16) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 1.85);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates sharp Stainless Steel Braided Hose PBR textures (Albedo + Normal + Bump + Roughness)
 * with interlocking 45-degree diamond wire-strand weave for fuel & oil lines (metalness 0.9).
 */
export function createStainlessBraidedHoseTextures(
  repeatX = 18,
  repeatY = 2
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext("2d");

  const heightField = new Float32Array(size * size);

  if (colorCtx && bumpCtx && roughCtx) {
    const colorImg = colorCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    const strands = 12;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Over-under woven diagonal wire bundles
        const a = (u + v) * strands;
        const b = (u - v) * strands;
        const waveA = 0.5 + 0.5 * Math.sin(a * Math.PI * 2);
        const waveB = 0.5 + 0.5 * Math.sin(b * Math.PI * 2);
        const wireFine =
          0.5 + 0.5 * Math.sin((u + v) * strands * Math.PI * 6) * 0.35;

        const weave = Math.max(waveA * 0.92, waveB * 0.85) * 0.78 + wireFine * 0.22;
        const h = Math.max(0, Math.min(1, weave));
        heightField[y * size + x] = h;

        const lum = 72 + h * 155;
        const idx = (y * size + x) * 4;
        colorImg.data[idx] = Math.round(lum * 0.95);
        colorImg.data[idx + 1] = Math.round(lum * 0.98);
        colorImg.data[idx + 2] = Math.round(Math.min(255, lum * 1.05));
        colorImg.data[idx + 3] = 255;

        const bumpByte = Math.round(h * 255);
        bumpImg.data[idx] = bumpByte;
        bumpImg.data[idx + 1] = bumpByte;
        bumpImg.data[idx + 2] = bumpByte;
        bumpImg.data[idx + 3] = 255;

        const roughByte = Math.round((0.16 + (1 - h) * 0.38) * 255);
        roughImg.data[idx] = roughByte;
        roughImg.data[idx + 1] = roughByte;
        roughImg.data[idx + 2] = roughByte;
        roughImg.data[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, size, 2.9);

  const map = configureTexture(colorCanvas, repeatX, repeatY, true, 8);
  const normalMap = configureTexture(normalCanvas, repeatX, repeatY, false, 8);
  const bumpMap = configureTexture(bumpCanvas, repeatX, repeatY, false, 8);
  const roughnessMap = configureTexture(roughCanvas, repeatX, repeatY, false, 8);

  return {
    map,
    normalMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates a high-detail metallic Intercooler & Radiator Core cooling fins PBR texture set
 * (Albedo + Normal + Bump) with deep micro-louvered aluminum fins and dark cooling gaps.
 */
export function createRadiatorFinTexture(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 512;
  const h = 256;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext("2d");

  const heightField = new Float32Array(w * h);

  if (colorCtx && bumpCtx) {
    colorCtx.fillStyle = "#0a0c10";
    colorCtx.fillRect(0, 0, w, h);

    bumpCtx.fillStyle = "#101010";
    bumpCtx.fillRect(0, 0, w, h);

    // Dense horizontal flattened cooling tubes + recessed wavy louvered micro-fins
    for (let y = 0; y < h; y += 8) {
      colorCtx.fillStyle = "#b4becd";
      colorCtx.fillRect(0, y, w, 2);
      colorCtx.fillStyle = "#626c7e";
      colorCtx.fillRect(0, y + 2, w, 1);
      colorCtx.fillStyle = "#0e1118";
      colorCtx.fillRect(0, y + 3, w, 5);

      bumpCtx.fillStyle = "#f2f2f2";
      bumpCtx.fillRect(0, y, w, 2);
      bumpCtx.fillStyle = "#888888";
      bumpCtx.fillRect(0, y + 2, w, 1);
      bumpCtx.fillStyle = "#181818";
      bumpCtx.fillRect(0, y + 3, w, 5);

      for (let x = 0; x < w; x += 4) {
        const bright = x % 8 === 0;
        colorCtx.fillStyle = bright ? "#7c8799" : "#222834";
        colorCtx.fillRect(x, y + 3, 2, 5);
        bumpCtx.fillStyle = bright ? "#b8b8b8" : "#1c1c1c";
        bumpCtx.fillRect(x, y + 3, 2, 5);
      }
    }

    // Subtle crimson NISMO intercooler core stencil
    colorCtx.fillStyle = "rgba(217, 4, 41, 0.72)";
    colorCtx.font = "italic bold 66px sans-serif";
    colorCtx.textAlign = "center";
    colorCtx.textBaseline = "middle";
    colorCtx.fillText("NISMO", w * 0.5, h * 0.52);

    const bData = bumpCtx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      heightField[i] = bData[i * 4] / 255;
    }
  }

  // Build non-square normal canvas matching 512x256
  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext("2d");
  if (nCtx) {
    const nImg = nCtx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hL = heightField[y * w + ((x - 1 + w) % w)];
        const hR = heightField[y * w + ((x + 1) % w)];
        const hU = heightField[((y - 1 + h) % h) * w + x];
        const hD = heightField[((y + 1) % h) * w + x];
        const dx = (hL - hR) * 2.6;
        const dy = (hU - hD) * 2.6;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const p = (y * w + x) * 4;
        nImg.data[p] = Math.round(((dx * inv) * 0.5 + 0.5) * 255);
        nImg.data[p + 1] = Math.round(((dy * inv) * 0.5 + 0.5) * 255);
        nImg.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        nImg.data[p + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return {
    map,
    normalMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates authentic Heat-Cycled Pie-Cut Titanium PBR textures (Albedo + Bump)
 * with raw titanium -> straw gold -> violet -> cobalt blue thermal halos at every circular TIG weld seam.
 */
export function createHeatCycledTitaniumTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 1024;
  const h = 256;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  if (ctx && bCtx) {
    // Raw satin titanium base
    ctx.fillStyle = "#b8b4aa";
    ctx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Subtle circumferential brushed grain
    for (let y = 0; y < h; y += 2) {
      const shade = 175 + Math.round(hash2D(0, y, 811) * 20);
      ctx.fillStyle = `rgba(${shade}, ${shade - 4}, ${shade - 10}, 0.22)`;
      ctx.fillRect(0, y, w, 1);
    }

    // 8 Pie-Cut TIG Weld Seams with authentic thermal oxidation halos on both sides
    const seamSpacing = w / 8;
    for (let s = 0; s < 8; s++) {
      const cx = s * seamSpacing + seamSpacing * 0.5;
      const haloW = seamSpacing * 0.44;

      const grad = ctx.createLinearGradient(cx - haloW, 0, cx + haloW, 0);
      grad.addColorStop(0.0, "rgba(184, 180, 170, 0.0)");
      grad.addColorStop(0.18, "rgba(218, 175, 92, 0.78)"); // Straw gold
      grad.addColorStop(0.34, "rgba(156, 74, 134, 0.85)"); // Magenta-violet
      grad.addColorStop(0.45, "rgba(46, 92, 214, 0.92)"); // Cobalt blue near weld
      grad.addColorStop(0.5, "rgba(215, 224, 240, 0.95)"); // Silver TIG weld bead crown
      grad.addColorStop(0.55, "rgba(46, 92, 214, 0.92)"); // Cobalt blue
      grad.addColorStop(0.66, "rgba(156, 74, 134, 0.85)"); // Violet
      grad.addColorStop(0.82, "rgba(218, 175, 92, 0.78)"); // Straw gold
      grad.addColorStop(1.0, "rgba(184, 180, 170, 0.0)");

      ctx.fillStyle = grad;
      ctx.fillRect(cx - haloW, 0, haloW * 2, h);

      // Stacked dime TIG weld bead ripples along the seam
      for (let y = 0; y < h; y += 10) {
        ctx.beginPath();
        ctx.ellipse(cx, y, 4.5, 5.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(230, 236, 248, 0.55)";
        ctx.fill();

        bCtx.beginPath();
        bCtx.ellipse(cx, y, 5.0, 5.8, 0, 0, Math.PI * 2);
        bCtx.fillStyle = "#f0f0f0";
        bCtx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates an ultra-sharp 512x256 engraved metallic Takumi Master Plaque
 * reading `VR38DETT // HAND-BUILT IN YOKOHAMA // TAKUMI`.
 */
export function createTakumiPlaqueTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Dark brushed anodized aluminum plate background
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#11141c");
    grad.addColorStop(0.5, "#1f2430");
    grad.addColorStop(1, "#0c0f15");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine horizontal brushed metal texture
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle =
        y % 4 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(0, y, w, 1);
    }

    // Precision machined silver frame
    ctx.strokeStyle = "#d0dae8";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // 4 Corner machined stainless rivets
    for (const [rx, ry] of [
      [30, 30],
      [w - 30, 30],
      [30, h - 30],
      [w - 30, h - 30],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#b8c4d6";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#323a48";
      ctx.fill();
    }

    // NISMO Red top stripe & badge
    ctx.fillStyle = "#E60026";
    ctx.fillRect(46, 36, 128, 36);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "italic bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("NISMO", 110, 54);

    ctx.fillStyle = "#E5A93B";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "right";
    ctx.fillText("VR38DETT // 3.8L V6", w - 46, 54);

    // Engraved divider hairline
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(46, 90, w - 92, 2);

    // Primary engraved Takumi title
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 25px monospace";
    ctx.textAlign = "center";
    ctx.fillText("VR38DETT // TAKUMI", w * 0.5, 134);

    ctx.fillStyle = "#D1D5DB";
    ctx.font = "bold 18px monospace";
    ctx.fillText("HAND-BUILT IN YOKOHAMA", w * 0.5, 174);

    ctx.fillStyle = "#E60026";
    ctx.font = "bold 14px monospace";
    ctx.fillText("MASTER CRAFTSMAN · IZUMI KUROSAWA", w * 0.5, 212);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-Resolution Metallic NOS Cobalt Blue Bottle Label Texture (512x512):
 * Displays crisp "N2O // NITROUS SYSTEM" racing graphics, diagonal stripes, and technical pressure stencil.
 */
export function createNosBottleLabelTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Rich Cobalt Blue metallic base (#0047FF)
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, "#0030b8");
    bg.addColorStop(0.5, "#0047FF");
    bg.addColorStop(1, "#0030b8");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle metallic horizontal micro-sheen
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 128, w, 256);

    // Dark carbon-black graphic wrap band across center
    ctx.fillStyle = "#080b14";
    ctx.fillRect(0, 156, w, 198);

    // Sharp crimson & silver top/bottom racing borders
    ctx.fillStyle = "#E60026";
    ctx.fillRect(0, 152, w, 7);
    ctx.fillRect(0, 351, w, 7);

    ctx.fillStyle = "#dce6f7";
    ctx.fillRect(0, 162, w, 2);
    ctx.fillRect(0, 346, w, 2);

    // Diagonal motorsport speed slashes
    ctx.save();
    ctx.fillStyle = "rgba(0, 120, 255, 0.22)";
    for (let sx = -40; sx < w + 80; sx += 44) {
      ctx.beginPath();
      ctx.moveTo(sx, 164);
      ctx.lineTo(sx + 16, 164);
      ctx.lineTo(sx - 18, 346);
      ctx.lineTo(sx - 34, 346);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Primary "N2O" Hero Graphic
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "italic 900 78px sans-serif";
    ctx.fillText("N2O", w / 2, 224);

    // Red divider bar
    ctx.fillStyle = "#E60026";
    ctx.fillRect(w / 2 - 120, 266, 240, 4);

    // Subtitle: "NITROUS SYSTEM"
    ctx.fillStyle = "#E6F0FF";
    ctx.font = "bold 24px monospace";
    ctx.fillText("NITROUS SYSTEM", w / 2, 296);

    // Micro racing spec stencil
    ctx.fillStyle = "#94A3B8";
    ctx.font = "bold 14px monospace";
    ctx.fillText("10 LB // DOT-3AL // 1800 PSI MAX", w / 2, 326);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sharp Analog NOS Bottle Pressure Gauge Dial (256x256):
 * 0–1500 PSI scale, green optimal pressure band (900–1100 PSI), red warning zone, needle at ~1050 PSI.
 */
export function createNosPsiGaugeTexture(): THREE.CanvasTexture {
  const size = 256;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#080a0f";
    ctx.fillRect(0, 0, size, size);

    // Outer white ring
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(half, half, 114, 0, Math.PI * 2);
    ctx.stroke();

    // Optimal green arc (900–1100 PSI)
    ctx.strokeStyle = "#00e676";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(half, half, 96, Math.PI * 1.62, Math.PI * 1.94);
    ctx.stroke();

    // Red over-pressure arc (1200–1500 PSI)
    ctx.strokeStyle = "#ff1e38";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(half, half, 96, Math.PI * 1.96, Math.PI * 2.25);
    ctx.stroke();

    // Tick marks (0..1500 PSI across 270 deg)
    for (let i = 0; i <= 15; i++) {
      const a = Math.PI * 0.75 + (i / 15) * Math.PI * 1.5;
      const isMajor = i % 3 === 0;
      const r0 = isMajor ? 74 : 84;
      const r1 = 102;
      ctx.strokeStyle = i >= 12 ? "#ff2a44" : "#f1f5f9";
      ctx.lineWidth = isMajor ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(a) * r0, half + Math.sin(a) * r0);
      ctx.lineTo(half + Math.cos(a) * r1, half + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Center label
    ctx.fillStyle = "#00B4FF";
    ctx.font = "bold 20px monospace";
    ctx.textAlign = "center";
    ctx.fillText("N2O", half, half + 44);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 14px monospace";
    ctx.fillText("PSI", half, half + 64);

    // Glowing red needle pointing to ~1,050 PSI (ready pressure)
    const needleAngle = Math.PI * 0.75 + (1050 / 1500) * Math.PI * 1.5;
    ctx.strokeStyle = "#ff1e38";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(half - Math.cos(needleAngle) * 18, half - Math.sin(needleAngle) * 18);
    ctx.lineTo(half + Math.cos(needleAngle) * 86, half + Math.sin(needleAngle) * 86);
    ctx.stroke();

    // Center cap
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(half, half, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
