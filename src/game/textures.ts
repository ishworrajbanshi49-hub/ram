import * as THREE from 'three';

/**
 * High-resolution procedural PBR CanvasTextures (albedo, tangent-space normal maps,
 * roughness maps, bump relief, species-authentic fur/mane/hide coats, flowing water,
 * and crisp sky domes) with zero external asset dependencies.
 */
export interface ProceduralTextures {
  fuselageMap: THREE.CanvasTexture;
  fuselageRoughnessMap: THREE.CanvasTexture;
  fuselageBumpMap: THREE.CanvasTexture;
  wingMap: THREE.CanvasTexture;
  wingRoughnessMap: THREE.CanvasTexture;
  wingBumpMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  terrainRoughnessMap: THREE.CanvasTexture;
  waterBumpMap: THREE.CanvasTexture;
  furBumpMap: THREE.CanvasTexture;
  // Species-authentic high-res animal PBR sets
  tigerAlbedoMap: THREE.CanvasTexture;
  tigerNormalMap: THREE.CanvasTexture;
  tigerRoughnessMap: THREE.CanvasTexture;
  lionCoatAlbedoMap: THREE.CanvasTexture;
  lionCoatNormalMap: THREE.CanvasTexture;
  lionCoatRoughnessMap: THREE.CanvasTexture;
  lionManeAlbedoMap: THREE.CanvasTexture;
  lionManeNormalMap: THREE.CanvasTexture;
  elephantSkinAlbedoMap: THREE.CanvasTexture;
  elephantSkinNormalMap: THREE.CanvasTexture;
  elephantSkinRoughnessMap: THREE.CanvasTexture;
  // Himalayan peaks & conifer forest PBR maps
  barkAlbedoMap: THREE.CanvasTexture;
  barkNormalMap: THREE.CanvasTexture;
  foliageAlbedoMap: THREE.CanvasTexture;
  mountainNormalMap: THREE.CanvasTexture;
  skyDomeMap: THREE.CanvasTexture;
  softShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  wrap = true,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic hash for procedural grain/rock/fur noise
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number, period = 16): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const n00 = hash2(x0, y0);
  const n10 = hash2(x1, y0);
  const n01 = hash2(x0, y1);
  const n11 = hash2(x1, y1);

  return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
}

function fbmTileable(u: number, v: number, basePeriod: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(u * p, v * p, p);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/**
 * Converts a grayscale height canvas (tileable) into a genuine OpenGL tangent-space normal map.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const dst = nCtx.createImageData(w, h);

  const sample = (x: number, y: number): number => {
    const sx = ((x % w) + w) % w;
    const sy = ((y % h) + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y + 1);
      const hU = sample(x, y - 1);

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);
  return finalizeTexture(nCanvas, anisotropy, true, false);
}

/**
 * Generates high-resolution Bengal Tiger fur PBR maps (organic jagged stripes, layered hair strands,
 * warm amber-to-cream dorsal gradient, tangent-space normal map, and per-strand roughness map).
 */
function buildTigerCoatMaps(size: number, anisotropy: number) {
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  // Warm burnt-amber dorsal coat fading into softer tawny sides
  const baseGrad = aCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.0, '#9c4314');
  baseGrad.addColorStop(0.28, '#cf6a1c');
  baseGrad.addColorStop(0.62, '#dc8028');
  baseGrad.addColorStop(0.86, '#e5b887');
  baseGrad.addColorStop(1.0, '#f3e3c9');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(120,120,120)';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = 'rgb(188,188,188)'; // natural matte-silky fur (~0.74)
  rCtx.fillRect(0, 0, size, size);

  // Subtle mottled undercoat patches
  for (let i = 0; i < 60; i++) {
    const px = hash2(i, 2.7) * size;
    const py = hash2(i, 8.3) * size;
    const rad = size * (0.04 + hash2(i, 4.1) * 0.08);
    const g = aCtx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(92,35,8,0.16)' : 'rgba(248,214,162,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Organic Bengal tiger vertical tapering jagged stripes (broken by soft fur edges)
  const stripeCount = 11;
  for (let s = 0; s < stripeCount; s++) {
    const baseX = ((s + 0.35 + hash2(s, 1.9) * 0.3) / stripeCount) * size;
    const segs = 22;
    const pts: Array<{ x: number; y: number; w: number }> = [];
    let curX = baseX;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      curX += (hash2(s * 17 + k, 5.3) - 0.5) * size * 0.035;
      const w = size * (0.012 + Math.sin(t * Math.PI) * (0.022 + hash2(s, k) * 0.018));
      pts.push({ x: curX, y: t * size, w });
    }

    aCtx.fillStyle = '#1b110d';
    aCtx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) aCtx.moveTo(p.x - p.w, p.y);
      else aCtx.lineTo(p.x - p.w, p.y);
    });
    for (let idx = pts.length - 1; idx >= 0; idx--) {
      aCtx.lineTo(pts[idx].x + pts[idx].w, pts[idx].y);
    }
    aCtx.closePath();
    aCtx.fill();

    // Dark stripes are slightly denser/smoother in roughness
    rCtx.fillStyle = 'rgb(208,208,208)';
    rCtx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) rCtx.moveTo(p.x - p.w, p.y);
      else rCtx.lineTo(p.x - p.w, p.y);
    });
    for (let idx = pts.length - 1; idx >= 0; idx--) {
      rCtx.lineTo(pts[idx].x + pts[idx].w, pts[idx].y);
    }
    rCtx.closePath();
    rCtx.fill();
  }

  // Paint thousands of overlapping directional hair strands into albedo, height & roughness
  const strandCount = size >= 1024 ? 14000 : 5200;
  for (let i = 0; i < strandCount; i++) {
    const sx = hash2(i, 1.13) * size;
    const sy = hash2(i, 6.71) * size;
    const len = size * (0.016 + hash2(i, 3.89) * 0.028);
    const angle = Math.PI * 0.5 + (hash2(i, 9.21) - 0.5) * 0.28; // flowing downward/back
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len;
    const bright = hash2(i, 14.5);

    aCtx.strokeStyle =
      bright > 0.72
        ? 'rgba(255, 224, 178, 0.22)'
        : bright < 0.28
        ? 'rgba(38, 18, 8, 0.26)'
        : 'rgba(186, 98, 28, 0.16)';
    aCtx.lineWidth = size >= 1024 ? 1.3 : 1.1;
    aCtx.beginPath();
    aCtx.moveTo(sx, sy);
    aCtx.lineTo(ex, ey);
    aCtx.stroke();

    const hv = Math.round(70 + bright * 165);
    hCtx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.lineWidth = size >= 1024 ? 1.6 : 1.2;
    hCtx.beginPath();
    hCtx.moveTo(sx, sy);
    hCtx.lineTo(ex, ey);
    hCtx.stroke();

    const rv = Math.round(150 + (1 - bright) * 85);
    rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.35)`;
    rCtx.lineWidth = 1.3;
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.lineTo(ex, ey);
    rCtx.stroke();
  }

  return {
    albedo: finalizeTexture(albedo, anisotropy, true, true),
    normal: heightCanvasToNormalTexture(height, 2.8, anisotropy),
    roughness: finalizeTexture(rough, anisotropy, true, false),
  };
}

/**
 * Generates African Lion tawny fur PBR maps + thick coarse layered Mane PBR maps.
 */
function buildLionCoatMaps(size: number, anisotropy: number) {
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const coatGrad = aCtx.createLinearGradient(0, 0, 0, size);
  coatGrad.addColorStop(0.0, '#a67433');
  coatGrad.addColorStop(0.35, '#c99749');
  coatGrad.addColorStop(0.75, '#d6af6a');
  coatGrad.addColorStop(1.0, '#ebd3a3');
  aCtx.fillStyle = coatGrad;
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(122,122,122)';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(196,196,196)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle sun-bleached coat mottling
  for (let i = 0; i < 80; i++) {
    const px = hash2(i, 3.3) * size;
    const py = hash2(i, 9.9) * size;
    const rad = size * (0.04 + hash2(i, 1.7) * 0.09);
    const g = aCtx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(110,72,26,0.14)' : 'rgba(255,236,192,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  const coatStrands = size >= 1024 ? 12000 : 4800;
  for (let i = 0; i < coatStrands; i++) {
    const sx = hash2(i, 4.17) * size;
    const sy = hash2(i, 11.43) * size;
    const len = size * (0.015 + hash2(i, 2.31) * 0.024);
    const angle = Math.PI * 0.5 + (hash2(i, 7.11) - 0.5) * 0.34;
    const bright = hash2(i, 13.7);
    aCtx.strokeStyle =
      bright > 0.68
        ? 'rgba(252, 228, 174, 0.25)'
        : bright < 0.28
        ? 'rgba(92, 56, 18, 0.22)'
        : 'rgba(176, 128, 56, 0.16)';
    aCtx.lineWidth = size >= 1024 ? 1.25 : 1.05;
    aCtx.beginPath();
    aCtx.moveTo(sx, sy);
    aCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    aCtx.stroke();

    const hv = Math.round(75 + bright * 160);
    hCtx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.lineWidth = 1.4;
    hCtx.beginPath();
    hCtx.moveTo(sx, sy);
    hCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    hCtx.stroke();

    const rv = Math.round(160 + (1 - bright) * 75);
    rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.3)`;
    rCtx.lineWidth = 1.2;
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    rCtx.stroke();
  }

  // Thick, coarse, multi-toned Lion Mane (dark espresso roots -> auburn -> amber tips)
  const maneSize = size >= 1024 ? 512 : 256;
  const maneAlbedo = document.createElement('canvas');
  maneAlbedo.width = maneSize;
  maneAlbedo.height = maneSize;
  const maCtx = maneAlbedo.getContext('2d')!;
  const mGrad = maCtx.createLinearGradient(0, 0, 0, maneSize);
  mGrad.addColorStop(0.0, '#2a160c');
  mGrad.addColorStop(0.42, '#5c2d13');
  mGrad.addColorStop(0.78, '#8a4c1d');
  mGrad.addColorStop(1.0, '#c08238');
  maCtx.fillStyle = mGrad;
  maCtx.fillRect(0, 0, maneSize, maneSize);

  const maneHeight = document.createElement('canvas');
  maneHeight.width = maneSize;
  maneHeight.height = maneSize;
  const mhCtx = maneHeight.getContext('2d')!;
  mhCtx.fillStyle = 'rgb(90,90,90)';
  mhCtx.fillRect(0, 0, maneSize, maneSize);

  const maneLocks = maneSize >= 512 ? 3200 : 1200;
  for (let i = 0; i < maneLocks; i++) {
    const sx = hash2(i, 5.1) * maneSize;
    const sy = hash2(i, 8.8) * maneSize;
    const len = maneSize * (0.08 + hash2(i, 2.2) * 0.14);
    const wave = (hash2(i, 12.1) - 0.5) * 0.42;
    const bright = hash2(i, 15.9);
    const ex = sx + Math.sin(wave) * len;
    const ey = sy + Math.cos(wave) * len;

    maCtx.strokeStyle =
      bright > 0.78
        ? 'rgba(218, 156, 72, 0.36)'
        : bright < 0.34
        ? 'rgba(24, 11, 5, 0.48)'
        : 'rgba(116, 62, 24, 0.3)';
    maCtx.lineWidth = maneSize >= 512 ? 2.2 : 1.7;
    maCtx.beginPath();
    maCtx.moveTo(sx, sy);
    maCtx.quadraticCurveTo((sx + ex) * 0.5 + wave * 20, (sy + ey) * 0.5, ex, ey);
    maCtx.stroke();

    const hv = Math.round(40 + bright * 210);
    mhCtx.strokeStyle = `rgb(${hv},${hv},${hv})`;
    mhCtx.lineWidth = 2.6;
    mhCtx.beginPath();
    mhCtx.moveTo(sx, sy);
    mhCtx.quadraticCurveTo((sx + ex) * 0.5 + wave * 20, (sy + ey) * 0.5, ex, ey);
    mhCtx.stroke();
  }

  return {
    coatAlbedo: finalizeTexture(albedo, anisotropy, true, true),
    coatNormal: heightCanvasToNormalTexture(height, 2.6, anisotropy),
    coatRoughness: finalizeTexture(rough, anisotropy, true, false),
    maneAlbedo: finalizeTexture(maneAlbedo, anisotropy, true, true),
    maneNormal: heightCanvasToNormalTexture(maneHeight, 4.2, anisotropy),
  };
}

/**
 * Generates weathered African Elephant leathery hide PBR maps with cracked reticulated creases,
 * horizontal neck folds, dusty ochre AO crevices, and high-relief tangent-space normals.
 */
function buildElephantSkinMaps(size: number, anisotropy: number) {
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;
  const hImg = hCtx.createImageData(size, size);

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Macro organic hide blotches + criss-crossing leather folds + fine pebble pores
      const macro = fbmTileable(u, v, 6, 4);
      const ridgeA = Math.abs(Math.sin((v * 18 + macro * 2.2) * Math.PI));
      const ridgeB = Math.abs(Math.sin((u * 14 - v * 5 + macro * 3.1) * Math.PI));
      const crack = Math.min(1, Math.pow(Math.min(ridgeA, ridgeB), 0.42));
      const micro = fbmTileable(u, v, 32, 2);

      // Height combines deep leather folds + subtle pebbled dermis
      const hVal = Math.max(0, Math.min(1, crack * 0.62 + macro * 0.24 + micro * 0.14));

      // Warm weathered gray-umber skin with dusty ochre sitting in deep creases
      const crevice = 1 - crack;
      const rCol = Math.round(68 + hVal * 52 + crevice * 26); // dusty brown-grey in folds
      const gCol = Math.round(66 + hVal * 49 + crevice * 18);
      const bCol = Math.round(68 + hVal * 48 + crevice * 6);

      // Subtle glossy sheen on worn raised skin ridges, very matte dust inside crevices
      const rVal = Math.round(162 + crevice * 82 + (1 - micro) * 10);

      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.max(20, Math.min(200, rCol));
      aImg.data[idx + 1] = Math.max(20, Math.min(195, gCol));
      aImg.data[idx + 2] = Math.max(22, Math.min(195, bCol));
      aImg.data[idx + 3] = 255;

      const hb = Math.round(hVal * 255);
      hImg.data[idx] = hb;
      hImg.data[idx + 1] = hb;
      hImg.data[idx + 2] = hb;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = Math.min(255, rVal);
      rImg.data[idx + 1] = Math.min(255, rVal);
      rImg.data[idx + 2] = Math.min(255, rVal);
      rImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    albedo: finalizeTexture(albedo, anisotropy, true, true),
    normal: heightCanvasToNormalTexture(height, 4.4, anisotropy),
    roughness: finalizeTexture(rough, anisotropy, true, false),
  };
}

export function createProceduralTextures(
  maxAnisotropy: number,
  highRes = true
): ProceduralTextures {
  const heroSize = highRes ? 1024 : 512;
  const dataSize = highRes ? 512 : 256;

  // ---------------------------------------------------------------------------
  // 1. Airplane Fuselage PBR Set (Albedo + Roughness + Bump with rivets/panels)
  // ---------------------------------------------------------------------------
  const fuseCanvas = document.createElement('canvas');
  fuseCanvas.width = heroSize;
  fuseCanvas.height = heroSize;
  const fCtx = fuseCanvas.getContext('2d')!;

  const fuseRoughCanvas = document.createElement('canvas');
  fuseRoughCanvas.width = dataSize;
  fuseRoughCanvas.height = dataSize;
  const frCtx = fuseRoughCanvas.getContext('2d')!;

  const fuseBumpCanvas = document.createElement('canvas');
  fuseBumpCanvas.width = dataSize;
  fuseBumpCanvas.height = dataSize;
  const fbCtx = fuseBumpCanvas.getContext('2d')!;

  fCtx.fillStyle = '#f4f6f9';
  fCtx.fillRect(0, 0, heroSize, heroSize);
  frCtx.fillStyle = 'rgb(74,74,74)';
  frCtx.fillRect(0, 0, dataSize, dataSize);
  fbCtx.fillStyle = 'rgb(128,128,128)';
  fbCtx.fillRect(0, 0, dataSize, dataSize);

  const fuseGrad = fCtx.createLinearGradient(0, 0, heroSize, 0);
  fuseGrad.addColorStop(0, 'rgba(255,255,255,0.32)');
  fuseGrad.addColorStop(0.28, 'rgba(225,233,244,0.1)');
  fuseGrad.addColorStop(0.5, 'rgba(198,212,230,0.2)');
  fuseGrad.addColorStop(0.72, 'rgba(225,233,244,0.1)');
  fuseGrad.addColorStop(1, 'rgba(255,255,255,0.32)');
  fCtx.fillStyle = fuseGrad;
  fCtx.fillRect(0, 0, heroSize, heroSize);

  fCtx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 180; i++) {
    const sy = Math.floor(hash2(i, 3.1) * heroSize);
    fCtx.fillRect(0, sy, heroSize, 1);
  }

  const bandW = heroSize * 0.066;
  const pinW = heroSize * 0.022;
  fCtx.fillStyle = '#124e8a';
  fCtx.fillRect(heroSize * 0.18, 0, bandW, heroSize);
  fCtx.fillRect(heroSize * 0.754, 0, bandW, heroSize);
  fCtx.fillStyle = '#f59e0b';
  fCtx.fillRect(heroSize * 0.25, 0, pinW, heroSize);
  fCtx.fillRect(heroSize * 0.728, 0, pinW, heroSize);

  const seamCount = 8;
  const stepH = heroSize / seamCount;
  const dStepH = dataSize / seamCount;
  fCtx.strokeStyle = 'rgba(22, 42, 68, 0.22)';
  fCtx.lineWidth = Math.max(1.5, heroSize / 340);
  frCtx.strokeStyle = 'rgb(155,155,155)';
  frCtx.lineWidth = 2;
  fbCtx.strokeStyle = 'rgb(45,45,45)';
  fbCtx.lineWidth = 2.5;

  for (let s = 1; s < seamCount; s++) {
    const y = s * stepH;
    const dy = s * dStepH;
    fCtx.beginPath();
    fCtx.moveTo(0, y);
    fCtx.lineTo(heroSize, y);
    fCtx.stroke();

    frCtx.beginPath();
    frCtx.moveTo(0, dy);
    frCtx.lineTo(dataSize, dy);
    frCtx.stroke();

    fbCtx.beginPath();
    fbCtx.moveTo(0, dy);
    fbCtx.lineTo(dataSize, dy);
    fbCtx.stroke();

    const rivets = 24;
    for (let r = 0; r < rivets; r++) {
      const rx = ((r + 0.5) / rivets) * dataSize;
      fbCtx.fillStyle = 'rgb(185,185,185)';
      fbCtx.beginPath();
      fbCtx.arc(rx, dy - 6, 1.4, 0, Math.PI * 2);
      fbCtx.arc(rx, dy + 6, 1.4, 0, Math.PI * 2);
      fbCtx.fill();

      fCtx.fillStyle = 'rgba(30,45,68,0.18)';
      const hrx = ((r + 0.5) / rivets) * heroSize;
      fCtx.beginPath();
      fCtx.arc(hrx, y - stepH * 0.08, 1.8, 0, Math.PI * 2);
      fCtx.arc(hrx, y + stepH * 0.08, 1.8, 0, Math.PI * 2);
      fCtx.fill();
    }
  }

  [0.08, 0.36, 0.5, 0.64, 0.92].forEach((uFrac) => {
    const x = uFrac * heroSize;
    const dx = uFrac * dataSize;
    fCtx.strokeStyle = 'rgba(22, 42, 68, 0.14)';
    fCtx.beginPath();
    fCtx.moveTo(x, 0);
    fCtx.lineTo(x, heroSize);
    fCtx.stroke();

    fbCtx.strokeStyle = 'rgb(65,65,65)';
    fbCtx.lineWidth = 1.6;
    fbCtx.beginPath();
    fbCtx.moveTo(dx, 0);
    fbCtx.lineTo(dx, dataSize);
    fbCtx.stroke();
  });

  const fuselageMap = finalizeTexture(fuseCanvas, maxAnisotropy, true, true);
  const fuselageRoughnessMap = finalizeTexture(fuseRoughCanvas, maxAnisotropy, true, false);
  const fuselageBumpMap = finalizeTexture(fuseBumpCanvas, maxAnisotropy, true, false);

  // ---------------------------------------------------------------------------
  // 2. Wing Racing Livery PBR Set (Albedo + Roughness + Bump with ribs/flaps)
  // ---------------------------------------------------------------------------
  const wingW = heroSize;
  const wingH = heroSize / 2;
  const wingCanvas = document.createElement('canvas');
  wingCanvas.width = wingW;
  wingCanvas.height = wingH;
  const wCtx = wingCanvas.getContext('2d')!;

  const wRoughCanvas = document.createElement('canvas');
  wRoughCanvas.width = dataSize;
  wRoughCanvas.height = dataSize / 2;
  const wrCtx = wRoughCanvas.getContext('2d')!;

  const wBumpCanvas = document.createElement('canvas');
  wBumpCanvas.width = dataSize;
  wBumpCanvas.height = dataSize / 2;
  const wbCtx = wBumpCanvas.getContext('2d')!;

  wCtx.fillStyle = '#f2f5f9';
  wCtx.fillRect(0, 0, wingW, wingH);
  wrCtx.fillStyle = 'rgb(84,84,84)';
  wrCtx.fillRect(0, 0, dataSize, dataSize / 2);
  wbCtx.fillStyle = 'rgb(128,128,128)';
  wbCtx.fillRect(0, 0, dataSize, dataSize / 2);

  wCtx.fillStyle = '#124e8a';
  wCtx.fillRect(0, 0, wingW, wingH * 0.16);
  wCtx.fillStyle = '#f59e0b';
  wCtx.fillRect(0, wingH * 0.16, wingW, wingH * 0.065);
  wCtx.fillStyle = '#1e3a5f';
  wCtx.fillRect(0, wingH * 0.77, wingW, wingH * 0.23);

  const wGrad = wCtx.createLinearGradient(0, 0, 0, wingH);
  wGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
  wGrad.addColorStop(0.65, 'rgba(205,220,238,0.08)');
  wGrad.addColorStop(1, 'rgba(15,23,42,0.12)');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, wingW, wingH);

  const ribs = 10;
  for (let i = 1; i < ribs; i++) {
    const x = (i / ribs) * wingW;
    const dx = (i / ribs) * dataSize;
    wCtx.strokeStyle = 'rgba(20, 40, 70, 0.16)';
    wCtx.lineWidth = Math.max(1.5, wingW / 512);
    wCtx.beginPath();
    wCtx.moveTo(x, 0);
    wCtx.lineTo(x, wingH);
    wCtx.stroke();

    wbCtx.strokeStyle = 'rgb(52,52,52)';
    wbCtx.lineWidth = 2;
    wbCtx.beginPath();
    wbCtx.moveTo(dx, 0);
    wbCtx.lineTo(dx, dataSize / 2);
    wbCtx.stroke();

    wrCtx.strokeStyle = 'rgb(148,148,148)';
    wrCtx.lineWidth = 2;
    wrCtx.beginPath();
    wrCtx.moveTo(dx, 0);
    wrCtx.lineTo(dx, dataSize / 2);
    wrCtx.stroke();
  }

  wCtx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
  wCtx.lineWidth = 3;
  wCtx.beginPath();
  wCtx.moveTo(0, wingH * 0.72);
  wCtx.lineTo(wingW, wingH * 0.72);
  wCtx.stroke();
  wbCtx.strokeStyle = 'rgb(28,28,28)';
  wbCtx.lineWidth = 3;
  wbCtx.beginPath();
  wbCtx.moveTo(0, (dataSize / 2) * 0.72);
  wbCtx.lineTo(dataSize, (dataSize / 2) * 0.72);
  wbCtx.stroke();

  const wingMap = finalizeTexture(wingCanvas, maxAnisotropy, false, true);
  const wingRoughnessMap = finalizeTexture(wRoughCanvas, maxAnisotropy, false, false);
  const wingBumpMap = finalizeTexture(wBumpCanvas, maxAnisotropy, false, false);

  // ---------------------------------------------------------------------------
  // 3. Crisp High-Res Diagonal Aviation Hazard Stripes
  // ---------------------------------------------------------------------------
  const hazSize = dataSize;
  const hazCanvas = document.createElement('canvas');
  hazCanvas.width = hazSize;
  hazCanvas.height = hazSize;
  const hCtx = hazCanvas.getContext('2d')!;
  hCtx.fillStyle = '#dc2626';
  hCtx.fillRect(0, 0, hazSize, hazSize);

  hCtx.fillStyle = '#fee2e2';
  const stripeStep = hazSize / 4;
  for (let i = -hazSize; i < hazSize * 2; i += stripeStep) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + stripeStep * 0.38, 0);
    hCtx.lineTo(i + stripeStep * 0.38 + hazSize, hazSize);
    hCtx.lineTo(i + hazSize, hazSize);
    hCtx.closePath();
    hCtx.fill();
  }
  hCtx.fillStyle = 'rgba(220, 38, 38, 0.32)';
  hCtx.fillRect(0, 0, hazSize, hazSize);
  const hazardStripeMap = finalizeTexture(hazCanvas, maxAnisotropy, true, true);
  hazardStripeMap.repeat.set(1, 2);

  // ---------------------------------------------------------------------------
  // 4. Procedural Mountain Rock Bump & Roughness Maps
  // ---------------------------------------------------------------------------
  const rockSize = highRes ? 512 : 256;
  const tBumpCanvas = document.createElement('canvas');
  tBumpCanvas.width = rockSize;
  tBumpCanvas.height = rockSize;
  const tbCtx = tBumpCanvas.getContext('2d')!;
  const tbImg = tbCtx.createImageData(rockSize, rockSize);

  const tRoughCanvas = document.createElement('canvas');
  tRoughCanvas.width = rockSize;
  tRoughCanvas.height = rockSize;
  const trCtx = tRoughCanvas.getContext('2d')!;
  const trImg = trCtx.createImageData(rockSize, rockSize);

  for (let y = 0; y < rockSize; y++) {
    const v = y / rockSize;
    for (let x = 0; x < rockSize; x++) {
      const u = x / rockSize;
      const n = fbmTileable(u, v, 8, 4);
      const ridge = 1 - Math.abs(n * 2 - 1);
      const bVal = Math.max(0, Math.min(255, Math.round((n * 0.65 + ridge * 0.35) * 255)));
      const rVal = Math.max(150, Math.min(250, Math.round(175 + n * 70)));
      const idx = (y * rockSize + x) * 4;
      tbImg.data[idx] = bVal;
      tbImg.data[idx + 1] = bVal;
      tbImg.data[idx + 2] = bVal;
      tbImg.data[idx + 3] = 255;

      trImg.data[idx] = rVal;
      trImg.data[idx + 1] = rVal;
      trImg.data[idx + 2] = rVal;
      trImg.data[idx + 3] = 255;
    }
  }
  tbCtx.putImageData(tbImg, 0, 0);
  trCtx.putImageData(trImg, 0, 0);
  const terrainBumpMap = finalizeTexture(tBumpCanvas, maxAnisotropy, true, false);
  terrainBumpMap.repeat.set(6, 5);
  const terrainRoughnessMap = finalizeTexture(tRoughCanvas, maxAnisotropy, true, false);
  terrainRoughnessMap.repeat.set(6, 5);

  // ---------------------------------------------------------------------------
  // 5. Flowing Water Ripple Bump Map
  // ---------------------------------------------------------------------------
  const waterSize = highRes ? 256 : 128;
  const watCanvas = document.createElement('canvas');
  watCanvas.width = waterSize;
  watCanvas.height = waterSize;
  const waCtx = watCanvas.getContext('2d')!;
  const waImg = waCtx.createImageData(waterSize, waterSize);
  for (let y = 0; y < waterSize; y++) {
    const v = y / waterSize;
    for (let x = 0; x < waterSize; x++) {
      const u = x / waterSize;
      const w1 = Math.sin((u * 6 + v * 2) * Math.PI * 2) * 0.35;
      const w2 = Math.cos((u * 4 - v * 7) * Math.PI * 2) * 0.3;
      const n = fbmTileable(u, v, 6, 3) - 0.5;
      const val = Math.max(0, Math.min(255, Math.round((0.5 + w1 * 0.25 + w2 * 0.22 + n * 0.5) * 255)));
      const idx = (y * waterSize + x) * 4;
      waImg.data[idx] = val;
      waImg.data[idx + 1] = val;
      waImg.data[idx + 2] = val;
      waImg.data[idx + 3] = 255;
    }
  }
  waCtx.putImageData(waImg, 0, 0);
  const waterBumpMap = finalizeTexture(watCanvas, maxAnisotropy, true, false);
  waterBumpMap.repeat.set(3, 8);

  // ---------------------------------------------------------------------------
  // 6. Legacy fallback fine fur micro-bump
  // ---------------------------------------------------------------------------
  const furSize = 256;
  const furCanvas = document.createElement('canvas');
  furCanvas.width = furSize;
  furCanvas.height = furSize;
  const fuCtx = furCanvas.getContext('2d')!;
  fuCtx.fillStyle = 'rgb(128,128,128)';
  fuCtx.fillRect(0, 0, furSize, furSize);
  for (let i = 0; i < 900; i++) {
    const fx = hash2(i, 1.3) * furSize;
    const fy = hash2(i, 7.9) * furSize;
    const shade = Math.round(92 + hash2(i, 11.7) * 76);
    fuCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    fuCtx.fillRect(fx, fy, 1.8, 7 + hash2(i, 4.2) * 8);
  }
  const furBumpMap = finalizeTexture(furCanvas, maxAnisotropy, true, false);
  furBumpMap.repeat.set(2, 2);

  // ---------------------------------------------------------------------------
  // 7. High-Resolution Lifelike Wild Animal PBR Coat & Skin Sets
  // ---------------------------------------------------------------------------
  const coatSize = highRes ? 512 : 256;
  const tigerMaps = buildTigerCoatMaps(coatSize, maxAnisotropy);
  const lionMaps = buildLionCoatMaps(coatSize, maxAnisotropy);
  const elephantMaps = buildElephantSkinMaps(highRes ? 512 : 256, maxAnisotropy);

  // ---------------------------------------------------------------------------
  // 8. High-Resolution Atmospheric Sky Dome & Contact Shadow
  // ---------------------------------------------------------------------------
  const skyDomeMap = createSkyThemeTexture(
    {
      zenith: '#164b8c',
      midSky: '#2d7dc4',
      horizon: '#cfe7f4',
      lowerGlow: '#f7e6cb',
      groundTint: '#2c4c63',
      sunColor: 'rgba(255, 252, 232, 0.95)',
      stars: false,
    },
    highRes
  );

  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 120);
  shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.52)');
  shGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const softShadowMap = finalizeTexture(shCanvas, 1, false, true);

  // Pine tree bark PBR albedo + normal maps
  const bSize = highRes ? 256 : 128;
  const barkCol = document.createElement('canvas');
  barkCol.width = bSize;
  barkCol.height = bSize;
  const bCtx = barkCol.getContext('2d')!;
  const barkH = document.createElement('canvas');
  barkH.width = bSize;
  barkH.height = bSize;
  const bhCtx = barkH.getContext('2d')!;
  bCtx.fillStyle = '#4a3122';
  bCtx.fillRect(0, 0, bSize, bSize);
  bhCtx.fillStyle = '#7a7a7a';
  bhCtx.fillRect(0, 0, bSize, bSize);
  for (let i = 0; i < bSize * 2.5; i++) {
    const x = hash2(i, 1.3) * bSize;
    const y = hash2(i, 4.7) * bSize;
    const w = 2 + hash2(i, 8.9) * 5;
    const h = 18 + hash2(i, 11.2) * 38;
    const shade = hash2(i, 15.1);
    bCtx.fillStyle = shade > 0.5 ? 'rgba(92, 62, 42, 0.55)' : 'rgba(34, 20, 12, 0.65)';
    bCtx.fillRect(x, y, w, h);
    const gv = Math.round(45 + shade * 175);
    bhCtx.fillStyle = `rgb(${gv},${gv},${gv})`;
    bhCtx.fillRect(x, y, w, h);
  }
  const barkAlbedoMap = finalizeTexture(barkCol, maxAnisotropy, true, true);
  barkAlbedoMap.repeat.set(1, 2);
  const barkNormalMap = heightCanvasToNormalTexture(barkH, 2.6, maxAnisotropy);
  barkNormalMap.repeat.set(1, 2);

  // Pine needle foliage albedo map
  const folCol = document.createElement('canvas');
  folCol.width = bSize;
  folCol.height = bSize;
  const folCtx = folCol.getContext('2d')!;
  folCtx.fillStyle = '#1e462d';
  folCtx.fillRect(0, 0, bSize, bSize);
  for (let i = 0; i < (highRes ? 1600 : 650); i++) {
    const fx = hash2(i, 2.1) * bSize;
    const fy = hash2(i, 7.4) * bSize;
    const ang = hash2(i, 3.8) * Math.PI * 2;
    const len = 5 + hash2(i, 6.2) * 10;
    const lum = hash2(i, 9.5);
    folCtx.strokeStyle =
      lum > 0.72
        ? 'rgba(62, 118, 72, 0.72)'
        : lum > 0.35
        ? 'rgba(36, 82, 48, 0.8)'
        : 'rgba(18, 46, 26, 0.85)';
    folCtx.lineWidth = 1.4;
    folCtx.beginPath();
    folCtx.moveTo(fx, fy);
    folCtx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
    folCtx.stroke();
  }
  const foliageAlbedoMap = finalizeTexture(folCol, maxAnisotropy, true, true);

  // Rugged granite ridge & snow normal map for Himalayan peaks
  const mSize = highRes ? 256 : 128;
  const mH = document.createElement('canvas');
  mH.width = mSize;
  mH.height = mSize;
  const mCtx = mH.getContext('2d')!;
  const mImg = mCtx.createImageData(mSize, mSize);
  for (let y = 0; y < mSize; y++) {
    for (let x = 0; x < mSize; x++) {
      const n = fbmTileable(x / mSize, y / mSize, 6, 4);
      const ridge = 1 - Math.abs(n * 2 - 1);
      const v = Math.round(Math.max(0, Math.min(255, (n * 0.45 + ridge * 0.55) * 255)));
      const idx = (y * mSize + x) * 4;
      mImg.data[idx] = v;
      mImg.data[idx + 1] = v;
      mImg.data[idx + 2] = v;
      mImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  const mountainNormalMap = heightCanvasToNormalTexture(mH, 3.2, maxAnisotropy);
  mountainNormalMap.repeat.set(3, 3);

  return {
    fuselageMap,
    fuselageRoughnessMap,
    fuselageBumpMap,
    wingMap,
    wingRoughnessMap,
    wingBumpMap,
    hazardStripeMap,
    terrainBumpMap,
    terrainRoughnessMap,
    waterBumpMap,
    furBumpMap,
    tigerAlbedoMap: tigerMaps.albedo,
    tigerNormalMap: tigerMaps.normal,
    tigerRoughnessMap: tigerMaps.roughness,
    lionCoatAlbedoMap: lionMaps.coatAlbedo,
    lionCoatNormalMap: lionMaps.coatNormal,
    lionCoatRoughnessMap: lionMaps.coatRoughness,
    lionManeAlbedoMap: lionMaps.maneAlbedo,
    lionManeNormalMap: lionMaps.maneNormal,
    elephantSkinAlbedoMap: elephantMaps.albedo,
    elephantSkinNormalMap: elephantMaps.normal,
    elephantSkinRoughnessMap: elephantMaps.roughness,
    barkAlbedoMap,
    barkNormalMap,
    foliageAlbedoMap,
    mountainNormalMap,
    skyDomeMap,
    softShadowMap,
    dispose: () => {
      fuselageMap.dispose();
      fuselageRoughnessMap.dispose();
      fuselageBumpMap.dispose();
      wingMap.dispose();
      wingRoughnessMap.dispose();
      wingBumpMap.dispose();
      hazardStripeMap.dispose();
      terrainBumpMap.dispose();
      terrainRoughnessMap.dispose();
      waterBumpMap.dispose();
      furBumpMap.dispose();
      tigerMaps.albedo.dispose();
      tigerMaps.normal.dispose();
      tigerMaps.roughness.dispose();
      lionMaps.coatAlbedo.dispose();
      lionMaps.coatNormal.dispose();
      lionMaps.coatRoughness.dispose();
      lionMaps.maneAlbedo.dispose();
      lionMaps.maneNormal.dispose();
      elephantMaps.albedo.dispose();
      elephantMaps.normal.dispose();
      elephantMaps.roughness.dispose();
      barkAlbedoMap.dispose();
      barkNormalMap.dispose();
      foliageAlbedoMap.dispose();
      mountainNormalMap.dispose();
      skyDomeMap.dispose();
      softShadowMap.dispose();
    },
  };
}

export function createSkyThemeTexture(
  theme: {
    zenith: string;
    midSky: string;
    horizon: string;
    lowerGlow: string;
    groundTint: string;
    sunColor: string;
    stars: boolean;
    aurora?: boolean;
  },
  highRes = true
): THREE.CanvasTexture {
  const sw = highRes ? 1024 : 512;
  const sh = highRes ? 512 : 256;
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = sw;
  skyCanvas.height = sh;
  const sCtx = skyCanvas.getContext('2d')!;
  const skyGrad = sCtx.createLinearGradient(0, 0, 0, sh);
  skyGrad.addColorStop(0.0, theme.zenith);
  skyGrad.addColorStop(0.28, theme.midSky);
  skyGrad.addColorStop(0.49, theme.horizon);
  skyGrad.addColorStop(0.58, theme.lowerGlow);
  skyGrad.addColorStop(0.75, theme.groundTint);
  skyGrad.addColorStop(1.0, theme.groundTint);
  sCtx.fillStyle = skyGrad;
  sCtx.fillRect(0, 0, sw, sh);

  for (let i = 0; i < 18; i++) {
    const cy = sh * (0.2 + hash2(i, 5.1) * 0.28);
    const cx = hash2(i, 9.7) * sw;
    const cw = sw * (0.12 + hash2(i, 2.3) * 0.18);
    const ch = sh * (0.015 + hash2(i, 6.4) * 0.02);
    const cGrad = sCtx.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
    cGrad.addColorStop(0, 'rgba(255,255,255,0.09)');
    cGrad.addColorStop(1, 'rgba(255,255,255,0)');
    sCtx.fillStyle = cGrad;
    sCtx.beginPath();
    sCtx.ellipse(cx, cy, cw * 0.55, ch, 0, 0, Math.PI * 2);
    sCtx.fill();
  }

  if (theme.stars) {
    const starCount = highRes ? 280 : 150;
    for (let i = 0; i < starCount; i++) {
      const px = hash2(i, 12.9898) * sw;
      const py = hash2(i, 78.233) * (sh * 0.45);
      const r = (highRes ? 0.8 : 0.6) + (i % 3) * 0.55;
      sCtx.fillStyle = `rgba(255, 255, 255, ${0.42 + (i % 5) * 0.12})`;
      sCtx.beginPath();
      sCtx.arc(px, py, r, 0, Math.PI * 2);
      sCtx.fill();
    }
  }

  if (theme.aurora) {
    const band = sCtx.createLinearGradient(0, sh * 0.2, sw, sh * 0.44);
    band.addColorStop(0, 'rgba(52, 211, 153, 0)');
    band.addColorStop(0.24, 'rgba(52, 211, 153, 0.36)');
    band.addColorStop(0.54, 'rgba(56, 189, 248, 0.34)');
    band.addColorStop(0.82, 'rgba(167, 243, 208, 0.26)');
    band.addColorStop(1, 'rgba(52, 211, 153, 0)');
    sCtx.fillStyle = band;
    sCtx.beginPath();
    sCtx.moveTo(0, sh * 0.36);
    sCtx.bezierCurveTo(sw * 0.26, sh * 0.18, sw * 0.52, sh * 0.44, sw * 0.78, sh * 0.22);
    sCtx.lineTo(sw, sh * 0.32);
    sCtx.lineTo(sw, sh * 0.44);
    sCtx.bezierCurveTo(sw * 0.7, sh * 0.32, sw * 0.42, sh * 0.52, 0, sh * 0.43);
    sCtx.closePath();
    sCtx.fill();
  }

  const sx = sw * 0.68;
  const sy = sh * 0.485;
  const sunGlow = sCtx.createRadialGradient(sx, sy, 4, sx, sy, sh * 0.24);
  sunGlow.addColorStop(0, theme.sunColor);
  sunGlow.addColorStop(0.18, theme.sunColor.replace(/[\d.]+\)$/, '0.46)'));
  sunGlow.addColorStop(0.52, theme.sunColor.replace(/[\d.]+\)$/, '0.12)'));
  sunGlow.addColorStop(1, theme.sunColor.replace(/[\d.]+\)$/, '0.0)'));
  sCtx.fillStyle = sunGlow;
  sCtx.fillRect(0, 0, sw, sh);

  return finalizeTexture(skyCanvas, 1, false, true);
}

/**
 * Generates a crisp circular badge texture displaying the ring numeral in English.
 */
export function createRingNumberTexture(label: string, strokeHex = '#fbbf24'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.fillStyle = '#0f2338';
  ctx.fill();
  ctx.lineWidth = 16;
  ctx.strokeStyle = strokeHex;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  const fontSize = label.length >= 3 ? 84 : 108;
  ctx.font = `800 ${fontSize}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a luminous double-sided medallion texture for collectible ISHWOR / RAJBANSHI letters.
 */
export function createLetterMedallionTexture(
  letter: string,
  accentHex = '#fbbf24',
  secondaryHex = '#38bdf8'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 256, 56, 256, 256, 240);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.66, '#0c2340');
  grad.addColorStop(0.86, accentHex);
  grad.addColorStop(1, secondaryHex);

  ctx.beginPath();
  ctx.arc(256, 256, 236, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 20;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(256, 256, 192, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '800 264px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = secondaryHex;
  ctx.shadowBlur = 32;
  ctx.fillStyle = '#fef9c3';
  ctx.fillText(letter.toUpperCase(), 256, 268);
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
