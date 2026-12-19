import * as THREE from 'three';
import {
  createLetterMedallionTexture,
  createRingNumberTexture,
  ProceduralTextures,
} from './textures';
import { AirplaneDesignInfo, AnimalObstacleKind, RING_RADIUS } from './types';

export interface AirplaneHandle {
  group: THREE.Group;
  propellerGroup: THREE.Group;
  leftNavLight: THREE.Mesh;
  rightNavLight: THREE.Mesh;
  setPalette: (hullHex: number, accentHex: number) => void;
  setDesign: (design: AirplaneDesignInfo) => void;
  dispose: () => void;
}

export interface BirdHandle {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  tipMat: THREE.MeshStandardMaterial;
  flapPhase: number;
  flapSpeedMult: number;
  driftSpeed: number;
  baseX: number;
  baseY: number;
  swayAmp: number;
  swayPhase: number;
  setSpecies: (bodyHex: number, tipHex: number, scale: number) => void;
  dispose: () => void;
}

export interface RingGateHandle {
  group: THREE.Group;
  outerMat: THREE.MeshStandardMaterial;
  innerMat: THREE.MeshStandardMaterial;
  badgeMesh: THREE.Mesh;
  index: number; // 1-based display number
  sizeScale: number; // 0.76 .. 1.44 variable ring size
  passed: boolean;
  passAnim: number;
  baseX: number;
  baseY: number;
  swayPhase: number;
  swayAmpX: number;
  swayAmpY: number;
  setLabel: (displayNum: number, hexColor?: number) => void;
  setColor: (hexColor: number) => void;
  setSizeScale: (scale: number) => void;
  dispose: () => void;
}

export interface CoinHandle {
  group: THREE.Group;
  collected: boolean;
  bobPhase: number;
  baseY: number;
  spinOffset: number;
  dispose: () => void;
}

export interface LetterPickupHandle {
  group: THREE.Group;
  letter: string;
  collected: boolean;
  bobPhase: number;
  baseY: number;
  haloMesh: THREE.Mesh;
  dispose: () => void;
}

export type ObstacleKind = AnimalObstacleKind;

export interface RedObstacleHandle {
  group: THREE.Group;
  kind: ObstacleKind;
  halfWidth: number;
  halfHeight: number;
  halfDepth: number;
  spinSpeed: number;
  bobPhase: number;
  bobAmp: number;
  baseX: number;
  baseY: number;
  slideAmp: number;
  slideSpeed: number;
  animPartA: THREE.Object3D | null;
  animPartB: THREE.Object3D | null;
  bodyPivot: THREE.Group | null;
  headPivot: THREE.Group | null;
  jawPivot: THREE.Group | null;
  trunkPivot: THREE.Group | null;
  limbs: THREE.Group[];
  roarPlayed: boolean;
  dispose: () => void;
}

/**
 * Shared mobile-optimized geometry & material cache so recycled coins, rings, clouds,
 * and 3D animal obstacles reuse GPU buffers without triggering frame-drop allocations.
 */
interface SharedAssetCache {
  // Multi-tier LOD geometries for ring gates
  ringOuterGeoHi: THREE.TorusGeometry;
  ringOuterGeoMid: THREE.TorusGeometry;
  ringOuterGeoLow: THREE.TorusGeometry;
  ringInnerGeoHi: THREE.TorusGeometry;
  ringInnerGeoMid: THREE.TorusGeometry;
  ringBracketGeo: THREE.BoxGeometry;
  ringBadgeGeo: THREE.CircleGeometry;
  ringBracketMat: THREE.MeshPhysicalMaterial;
  // High-shine PBR coin geometry & materials
  coinDiscGeo: THREE.CylinderGeometry;
  coinRimGeo: THREE.TorusGeometry;
  coinInnerGeo: THREE.TorusGeometry;
  coinGoldRimMat: THREE.MeshPhysicalMaterial;
  coinFaceMat: THREE.MeshPhysicalMaterial;
  cloudPuffGeo: THREE.DodecahedronGeometry;
  pedestalDiscGeo: THREE.CylinderGeometry;
  pedestalRimGeo: THREE.TorusGeometry;
  boxGeo: THREE.BoxGeometry;
  cylGeo: THREE.CylinderGeometry;
  coneGeo: THREE.ConeGeometry;
  sphereGeo: THREE.SphereGeometry;
  // Smooth organic sculpting primitives for lifelike muscle & skull silhouettes
  organicSphereGeo: THREE.SphereGeometry;
  capsuleGeo: THREE.CapsuleGeometry;
  taperedLimbGeo: THREE.CylinderGeometry;
  // Modern PBR animal fur, mane & wrinkled hide materials
  tigerOrangeMat: THREE.MeshPhysicalMaterial;
  tigerStripeMat: THREE.MeshPhysicalMaterial;
  creamMat: THREE.MeshPhysicalMaterial;
  lionGoldMat: THREE.MeshPhysicalMaterial;
  lionManeMat: THREE.MeshPhysicalMaterial;
  elephantGreyMat: THREE.MeshPhysicalMaterial;
  elephantEarMat: THREE.MeshPhysicalMaterial;
  elephantSaddleMat: THREE.MeshStandardMaterial;
  ivoryMat: THREE.MeshPhysicalMaterial;
  wetNoseMat: THREE.MeshPhysicalMaterial;
  darkPedestalMat: THREE.MeshStandardMaterial;
  eyeGlowMat: THREE.MeshPhysicalMaterial;
  pupilMat: THREE.MeshBasicMaterial;
  hazardEdgeMat: THREE.MeshStandardMaterial;
}

/**
 * Extends MeshPhysicalMaterial with a modern GLSL fur/skin shader:
 * - View-space backlit hair/velvet rim scatter (soft warm light wrapping around animal silhouettes)
 * - Subtle procedural micro-breakup to prevent smooth plastic shading in 4K close-ups
 */
function applyRealisticFurSkinShader(
  mat: THREE.MeshPhysicalMaterial,
  cacheKey: string,
  rimColorHex: number,
  rimStrength: number,
  rimPower: number,
  grainStrength: number
): void {
  const rimCol = new THREE.Color(rimColorHex);
  mat.customProgramCacheKey = () => `realistic_fur_skin_${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFurRimColor = { value: rimCol };
    shader.uniforms.uFurRimStrength = { value: rimStrength };
    shader.uniforms.uFurRimPower = { value: rimPower };
    shader.uniforms.uGrainStrength = { value: grainStrength };

    shader.vertexShader =
      `varying vec3 vObjPosFur;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n  vObjPosFur = position;`
      );

    shader.fragmentShader =
      `uniform vec3 uFurRimColor;\n` +
      `uniform float uFurRimStrength;\n` +
      `uniform float uFurRimPower;\n` +
      `uniform float uGrainStrength;\n` +
      `varying vec3 vObjPosFur;\n` +
      `float furHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  float microGrain = (furHash(floor(vObjPosFur * 48.0)) - 0.5) * uGrainStrength;
  diffuseColor.rgb = clamp(diffuseColor.rgb * (1.0 + microGrain), 0.0, 1.0);`
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 furViewDir = normalize(vViewPosition);
  float furNdotV = clamp(abs(dot(normalize(normal), furViewDir)), 0.0, 1.0);
  float furFresnel = pow(max(0.0, 1.0 - furNdotV), uFurRimPower);
  float topMask = smoothstep(-0.35, 0.85, normal.y) * 0.55 + 0.45;
  outgoingLight += uFurRimColor * furFresnel * topMask * uFurRimStrength;
  #include <opaque_fragment>`
        );
  };
}

let cachedAssets: SharedAssetCache | null = null;

function getSharedAssets(textures?: ProceduralTextures): SharedAssetCache {
  if (cachedAssets) {
    if (textures && !cachedAssets.tigerOrangeMat.map) {
      cachedAssets.tigerOrangeMat.map = textures.tigerAlbedoMap;
      cachedAssets.tigerOrangeMat.normalMap = textures.tigerNormalMap;
      cachedAssets.tigerOrangeMat.roughnessMap = textures.tigerRoughnessMap;
      cachedAssets.tigerOrangeMat.needsUpdate = true;

      cachedAssets.lionGoldMat.map = textures.lionCoatAlbedoMap;
      cachedAssets.lionGoldMat.normalMap = textures.lionCoatNormalMap;
      cachedAssets.lionGoldMat.roughnessMap = textures.lionCoatRoughnessMap;
      cachedAssets.lionGoldMat.needsUpdate = true;

      cachedAssets.lionManeMat.map = textures.lionManeAlbedoMap;
      cachedAssets.lionManeMat.normalMap = textures.lionManeNormalMap;
      cachedAssets.lionManeMat.needsUpdate = true;

      cachedAssets.elephantGreyMat.map = textures.elephantSkinAlbedoMap;
      cachedAssets.elephantGreyMat.normalMap = textures.elephantSkinNormalMap;
      cachedAssets.elephantGreyMat.roughnessMap = textures.elephantSkinRoughnessMap;
      cachedAssets.elephantGreyMat.needsUpdate = true;

      cachedAssets.elephantEarMat.map = textures.elephantSkinAlbedoMap;
      cachedAssets.elephantEarMat.normalMap = textures.elephantSkinNormalMap;
      cachedAssets.elephantEarMat.roughnessMap = textures.elephantSkinRoughnessMap;
      cachedAssets.elephantEarMat.needsUpdate = true;

      cachedAssets.creamMat.normalMap = textures.lionCoatNormalMap;
      cachedAssets.creamMat.needsUpdate = true;
    }
    return cachedAssets;
  }

  const tigerOrangeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.tigerAlbedoMap ?? null,
    normalMap: textures?.tigerNormalMap ?? null,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: textures?.tigerRoughnessMap ?? null,
    roughness: 0.94,
    metalness: 0.02,
    sheen: 0.85,
    sheenRoughness: 0.52,
    sheenColor: new THREE.Color(0xffbe76),
    envMapIntensity: 0.72,
  });
  applyRealisticFurSkinShader(tigerOrangeMat, 'tiger_fur', 0xffc680, 0.34, 2.7, 0.09);

  const tigerStripeMat = new THREE.MeshPhysicalMaterial({
    color: 0x221611,
    normalMap: textures?.tigerNormalMap ?? null,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.86,
    metalness: 0.04,
    sheen: 0.45,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0x5c3c28),
    envMapIntensity: 0.58,
  });
  applyRealisticFurSkinShader(tigerStripeMat, 'dark_fur', 0x8d6346, 0.16, 3.0, 0.06);

  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4ead8,
    normalMap: textures?.lionCoatNormalMap ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.86,
    metalness: 0.01,
    sheen: 0.9,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0xfff7e6),
    envMapIntensity: 0.75,
  });
  applyRealisticFurSkinShader(creamMat, 'cream_fur', 0xfff3d6, 0.3, 2.5, 0.07);

  const lionGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.lionCoatAlbedoMap ?? null,
    normalMap: textures?.lionCoatNormalMap ?? null,
    normalScale: new THREE.Vector2(1.38, 1.38),
    roughnessMap: textures?.lionCoatRoughnessMap ?? null,
    roughness: 0.95,
    metalness: 0.02,
    sheen: 0.82,
    sheenRoughness: 0.54,
    sheenColor: new THREE.Color(0xf6cf8e),
    envMapIntensity: 0.76,
  });
  applyRealisticFurSkinShader(lionGoldMat, 'lion_coat', 0xfad799, 0.32, 2.6, 0.08);

  const lionManeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.lionManeAlbedoMap ?? null,
    normalMap: textures?.lionManeNormalMap ?? null,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughness: 0.94,
    metalness: 0.02,
    sheen: 0.95,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0xd98a42),
    envMapIntensity: 0.62,
  });
  applyRealisticFurSkinShader(lionManeMat, 'lion_mane', 0xe59b4e, 0.42, 2.2, 0.12);

  const elephantGreyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures?.elephantSkinAlbedoMap ?? null,
    normalMap: textures?.elephantSkinNormalMap ?? null,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: textures?.elephantSkinRoughnessMap ?? null,
    roughness: 0.96,
    metalness: 0.03,
    sheen: 0.25,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xb6a99a),
    envMapIntensity: 0.66,
  });
  applyRealisticFurSkinShader(elephantGreyMat, 'elephant_hide', 0xbfb4a6, 0.2, 3.2, 0.08);

  const elephantEarMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dcd2,
    map: textures?.elephantSkinAlbedoMap ?? null,
    normalMap: textures?.elephantSkinNormalMap ?? null,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: textures?.elephantSkinRoughnessMap ?? null,
    roughness: 0.94,
    metalness: 0.02,
    sheen: 0.32,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color(0xd4b8a3),
    envMapIntensity: 0.68,
  });
  // Thin backlit ear scatter warmth!
  applyRealisticFurSkinShader(elephantEarMat, 'elephant_ear', 0xc99374, 0.36, 2.3, 0.07);

  cachedAssets = {
    ringOuterGeoHi: new THREE.TorusGeometry(RING_RADIUS, 0.28, 16, 40),
    ringOuterGeoMid: new THREE.TorusGeometry(RING_RADIUS, 0.28, 10, 22),
    ringOuterGeoLow: new THREE.TorusGeometry(RING_RADIUS, 0.3, 6, 12),
    ringInnerGeoHi: new THREE.TorusGeometry(RING_RADIUS - 0.36, 0.085, 12, 36),
    ringInnerGeoMid: new THREE.TorusGeometry(RING_RADIUS - 0.36, 0.095, 6, 18),
    ringBracketGeo: new THREE.BoxGeometry(0.45, 0.72, 0.55),
    ringBadgeGeo: new THREE.CircleGeometry(0.88, 22),
    ringBracketMat: new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.72,
      clearcoat: 0.7,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
    }),
    coinDiscGeo: (() => {
      const g = new THREE.CylinderGeometry(0.95, 0.95, 0.22, 20);
      g.rotateX(Math.PI / 2);
      return g;
    })(),
    coinRimGeo: new THREE.TorusGeometry(0.95, 0.13, 10, 24),
    coinInnerGeo: new THREE.TorusGeometry(0.56, 0.06, 8, 18),
    coinGoldRimMat: new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.94,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    }),
    coinFaceMat: new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 0.24,
      roughness: 0.2,
      metalness: 0.88,
      clearcoat: 0.5,
      envMapIntensity: 1.35,
    }),
    cloudPuffGeo: new THREE.DodecahedronGeometry(1, 0),
    pedestalDiscGeo: new THREE.CylinderGeometry(1, 1.08, 0.28, 16),
    pedestalRimGeo: (() => {
      const g = new THREE.TorusGeometry(1.03, 0.085, 8, 22);
      g.rotateX(Math.PI / 2);
      return g;
    })(),
    boxGeo: new THREE.BoxGeometry(1, 1, 1),
    cylGeo: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    coneGeo: new THREE.ConeGeometry(0.5, 1, 10),
    sphereGeo: new THREE.SphereGeometry(0.5, 12, 10),
    organicSphereGeo: new THREE.SphereGeometry(0.5, 18, 14),
    capsuleGeo: new THREE.CapsuleGeometry(0.35, 0.65, 8, 14),
    taperedLimbGeo: new THREE.CylinderGeometry(0.52, 0.34, 1, 12),

    tigerOrangeMat,
    tigerStripeMat,
    creamMat,
    lionGoldMat,
    lionManeMat,
    elephantGreyMat,
    elephantEarMat,
    elephantSaddleMat: new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x3b0707,
      emissiveIntensity: 0.28,
      roughness: 0.58,
      metalness: 0.22,
      envMapIntensity: 0.85,
    }),
    ivoryMat: new THREE.MeshPhysicalMaterial({
      color: 0xf4efe4,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.18,
    }),
    wetNoseMat: new THREE.MeshPhysicalMaterial({
      color: 0x171212,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    }),
    darkPedestalMat: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.78,
      envMapIntensity: 1.2,
    }),
    eyeGlowMat: new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
    pupilMat: new THREE.MeshBasicMaterial({ color: 0x090707 }),
    hazardEdgeMat: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.45,
    }),
  };

  return cachedAssets;
}

export function disposeSharedModelCache(): void {
  if (!cachedAssets) return;
  Object.values(cachedAssets).forEach((item) => {
    if (item && typeof item.dispose === 'function') {
      item.dispose();
    }
  });
  cachedAssets = null;
}

/**
 * Builds a sleek composite prop-driven racing airplane oriented along -Z (forward).
 */
export function createAirplane(textures: ProceduralTextures): AirplaneHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const fuselageMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.fuselageMap,
      roughnessMap: textures.fuselageRoughnessMap,
      bumpMap: textures.fuselageBumpMap,
      bumpScale: 0.018,
      roughness: 0.92, // modulated by roughnessMap (~0.29 gloss paint / ~0.6 seams)
      metalness: 0.32,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.25,
    })
  );

  const wingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.wingMap,
      roughnessMap: textures.wingRoughnessMap,
      bumpMap: textures.wingBumpMap,
      bumpScale: 0.016,
      roughness: 0.95, // modulated by roughnessMap (~0.33 gloss skin)
      metalness: 0.25,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.18,
    })
  );

  const navyAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f3b6e,
      roughness: 0.26,
      metalness: 0.45,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.3,
    })
  );

  const amberAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      roughness: 0.24,
      metalness: 0.48,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.3,
    })
  );

  const brushedMetalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe4ee,
      roughness: 0.16,
      metalness: 0.94,
      anisotropy: 0.65,
      envMapIntensity: 1.45,
    })
  );

  const darkRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.88,
      metalness: 0.08,
    })
  );

  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x67b8e3,
      roughness: 0.06,
      metalness: 0.05,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.45,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );

  // 1. Primary sculpted fuselage using LatheGeometry along Y, rotated to point along -Z
  const lathePts = [
    new THREE.Vector2(0.01, -2.55), // tail tip
    new THREE.Vector2(0.14, -2.15),
    new THREE.Vector2(0.28, -1.4),
    new THREE.Vector2(0.46, -0.5),
    new THREE.Vector2(0.54, 0.35),
    new THREE.Vector2(0.52, 1.05),
    new THREE.Vector2(0.42, 1.55), // engine cowling
    new THREE.Vector2(0.28, 1.72),
    new THREE.Vector2(0.01, 1.74),
  ];
  const fuselageGeo = trackGeo(new THREE.LatheGeometry(lathePts, 28));
  fuselageGeo.rotateX(-Math.PI / 2); // +Y lathe -> -Z nose forward
  const fuselage = new THREE.Mesh(fuselageGeo, fuselageMat);
  fuselage.scale.set(0.92, 1.02, 1);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // 2. Nose cowling collar & intake ring
  const cowlGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.48, 0.34, 24));
  cowlGeo.rotateX(Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeo, navyAccentMat);
  cowl.position.set(0, 0, -1.52);
  cowl.castShadow = true;
  group.add(cowl);

  // 3. Spinner cone + Propeller group
  const propellerGroup = new THREE.Group();
  propellerGroup.position.set(0, 0, -1.78);

  const spinnerGeo = trackGeo(new THREE.ConeGeometry(0.25, 0.56, 20));
  spinnerGeo.rotateX(-Math.PI / 2);
  const spinner = new THREE.Mesh(spinnerGeo, brushedMetalMat);
  spinner.position.set(0, 0, -0.18);
  propellerGroup.add(spinner);

  const bladeGeo = trackGeo(new THREE.BoxGeometry(2.15, 0.16, 0.04));
  const blade1 = new THREE.Mesh(bladeGeo, darkRubberMat);
  blade1.position.set(0, 0, -0.02);
  propellerGroup.add(blade1);

  const bladeTipGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.17, 0.045));
  const tipL = new THREE.Mesh(bladeTipGeo, amberAccentMat);
  tipL.position.set(-0.98, 0, -0.02);
  const tipR = new THREE.Mesh(bladeTipGeo, amberAccentMat);
  tipR.position.set(0.98, 0, -0.02);
  propellerGroup.add(tipL, tipR);

  // Motion-blur translucent propeller disc
  const discGeo = trackGeo(new THREE.CircleGeometry(1.12, 32));
  const discMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const propDisc = new THREE.Mesh(discGeo, discMat);
  propDisc.position.set(0, 0, -0.04);
  propellerGroup.add(propDisc);

  group.add(propellerGroup);

  // 4. Swept main wings (beveled ExtrudeGeometry)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -0.68);
  wingShape.lineTo(3.15, -0.1);
  wingShape.lineTo(3.15, 0.32);
  wingShape.lineTo(0, 0.52);
  wingShape.closePath();

  const wingExtrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.05,
    bevelSegments: 2,
  };
  const rightWingGeo = trackGeo(new THREE.ExtrudeGeometry(wingShape, wingExtrudeOpts));
  rightWingGeo.rotateX(Math.PI / 2);
  const rightWing = new THREE.Mesh(rightWingGeo, wingMat);
  rightWing.position.set(0.15, -0.02, -0.15);
  rightWing.rotation.z = 0.04; // subtle dihedral
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  group.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.15;
  leftWing.rotation.z = -0.04;
  group.add(leftWing);

  // 5. Wingtip winglets + Red/Green navigation lights
  const wingletGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.44, 0.56));
  const rightWinglet = new THREE.Mesh(wingletGeo, amberAccentMat);
  rightWinglet.position.set(3.32, 0.25, -0.02);
  rightWinglet.rotation.z = -0.22;
  group.add(rightWinglet);

  const leftWinglet = new THREE.Mesh(wingletGeo, amberAccentMat);
  leftWinglet.position.set(-3.32, 0.25, -0.02);
  leftWinglet.rotation.z = 0.22;
  group.add(leftWinglet);

  const navGeo = trackGeo(new THREE.SphereGeometry(0.1, 12, 12));
  const leftNavMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const rightNavMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const leftNavLight = new THREE.Mesh(navGeo, leftNavMat);
  leftNavLight.position.set(-3.37, 0.14, -0.15);
  const rightNavLight = new THREE.Mesh(navGeo, rightNavMat);
  rightNavLight.position.set(3.37, 0.14, -0.15);
  group.add(leftNavLight, rightNavLight);

  // 6. Cockpit seat interior & curved glass canopy
  const seatGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.42, 0.45));
  const seat = new THREE.Mesh(seatGeo, darkRubberMat);
  seat.position.set(0, 0.28, 0.05);
  group.add(seat);

  const pilotHeadGeo = trackGeo(new THREE.SphereGeometry(0.19, 14, 14));
  const pilotHelmetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.25,
    })
  );
  const pilotHead = new THREE.Mesh(pilotHeadGeo, pilotHelmetMat);
  pilotHead.position.set(0, 0.56, 0.0);
  group.add(pilotHead);

  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.43, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55));
  canopyGeo.scale(0.95, 1.0, 2.2);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.36, -0.1);
  canopy.renderOrder = 2;
  group.add(canopy);

  // Canopy frame arch
  const archGeo = trackGeo(new THREE.TorusGeometry(0.4, 0.035, 8, 24, Math.PI));
  const arch = new THREE.Mesh(archGeo, navyAccentMat);
  arch.position.set(0, 0.36, -0.25);
  group.add(arch);

  // 7. Tail stabilizers (vertical fin + horizontal elevators)
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(1.05, 0);
  vFinShape.lineTo(0.42, 1.25);
  vFinShape.lineTo(-0.08, 1.25);
  vFinShape.closePath();

  const vFinGeo = trackGeo(
    new THREE.ExtrudeGeometry(vFinShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    })
  );
  vFinGeo.rotateY(-Math.PI / 2);
  vFinGeo.translate(0.04, 0.1, 2.35);
  const vFin = new THREE.Mesh(vFinGeo, navyAccentMat);
  vFin.castShadow = true;
  group.add(vFin);

  const rudderStripeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.32, 0.55));
  const rudderStripe = new THREE.Mesh(rudderStripeGeo, amberAccentMat);
  rudderStripe.position.set(0, 0.92, 2.1);
  group.add(rudderStripe);

  const hStabGeo = trackGeo(new THREE.BoxGeometry(2.5, 0.09, 0.62));
  const hStab = new THREE.Mesh(hStabGeo, wingMat);
  hStab.position.set(0, 0.18, 2.02);
  hStab.castShadow = true;
  group.add(hStab);

  // 8. Twin exhaust stubs & fixed nose/main landing gear struts (adds rich underside detail)
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.42, 12));
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustL = new THREE.Mesh(exhaustGeo, brushedMetalMat);
  exhaustL.position.set(-0.46, -0.18, -1.05);
  const exhaustR = new THREE.Mesh(exhaustGeo, brushedMetalMat);
  exhaustR.position.set(0.46, -0.18, -1.05);
  group.add(exhaustL, exhaustR);

  const strutGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.62, 0.14));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 16));
  wheelGeo.rotateZ(Math.PI / 2);

  [-0.95, 0.95].forEach((x) => {
    const strut = new THREE.Mesh(strutGeo, brushedMetalMat);
    strut.position.set(x, -0.45, -0.35);
    strut.rotation.z = x > 0 ? 0.18 : -0.18;
    const wheel = new THREE.Mesh(wheelGeo, darkRubberMat);
    wheel.position.set(x * 1.07, -0.76, -0.35);
    group.add(strut, wheel);
  });

  // 9. Level-specific airframe attachments (5 distinct aircraft silhouettes)
  // a) Aero Biplane upper wing + interplane struts (airframeIndex === 2)
  const biplaneGroup = new THREE.Group();
  const topWingGeo = trackGeo(new THREE.BoxGeometry(6.1, 0.1, 1.05));
  const topWing = new THREE.Mesh(topWingGeo, wingMat);
  topWing.position.set(0, 1.28, -0.35);
  topWing.castShadow = true;
  biplaneGroup.add(topWing);
  const biStrutGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.28, 8));
  [-1.9, -0.95, 0.95, 1.9].forEach((sx) => {
    const s = new THREE.Mesh(biStrutGeo, navyAccentMat);
    s.position.set(sx, 0.64, -0.32);
    biplaneGroup.add(s);
  });
  biplaneGroup.visible = false;
  group.add(biplaneGroup);

  // b) Twin-Boom Interceptor tail booms + twin vertical fins (airframeIndex === 1)
  const twinBoomGroup = new THREE.Group();
  const boomGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 12));
  boomGeo.rotateX(Math.PI / 2);
  const twinFinGeo = trackGeo(new THREE.BoxGeometry(0.1, 1.25, 0.95));
  [-1.55, 1.55].forEach((bx) => {
    const boom = new THREE.Mesh(boomGeo, navyAccentMat);
    boom.position.set(bx, 0.05, 0.95);
    const fin = new THREE.Mesh(twinFinGeo, amberAccentMat);
    fin.position.set(bx, 0.62, 2.25);
    twinBoomGroup.add(boom, fin);
  });
  const twinBarGeo = trackGeo(new THREE.BoxGeometry(3.3, 0.1, 0.55));
  const twinBar = new THREE.Mesh(twinBarGeo, wingMat);
  twinBar.position.set(0, 1.15, 2.25);
  twinBoomGroup.add(twinBar);
  twinBoomGroup.visible = false;
  group.add(twinBoomGroup);

  // c) Delta Canard forward swept foreplanes + delta extensions (airframeIndex === 3)
  const canardGroup = new THREE.Group();
  const canardGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.075, 0.52));
  const canard = new THREE.Mesh(canardGeo, amberAccentMat);
  canard.position.set(0, 0.05, -1.15);
  const deltaTailGeo = trackGeo(new THREE.ConeGeometry(1.5, 2.2, 3));
  deltaTailGeo.rotateX(-Math.PI / 2);
  deltaTailGeo.scale(1.6, 0.08, 1);
  const deltaTail = new THREE.Mesh(deltaTailGeo, navyAccentMat);
  deltaTail.position.set(0, 0.06, 0.65);
  canardGroup.add(canard, deltaTail);
  canardGroup.visible = false;
  group.add(canardGroup);

  // d) Turbo Cruiser twin under-wing engine pods + T-tail (airframeIndex === 4)
  const cruiserGroup = new THREE.Group();
  const podGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.18, 1.55, 14));
  podGeo.rotateX(Math.PI / 2);
  const podTipGeo = trackGeo(new THREE.ConeGeometry(0.22, 0.45, 14));
  podTipGeo.rotateX(-Math.PI / 2);
  [-1.75, 1.75].forEach((px) => {
    const pod = new THREE.Mesh(podGeo, navyAccentMat);
    pod.position.set(px, -0.28, -0.35);
    const tip = new THREE.Mesh(podTipGeo, amberAccentMat);
    tip.position.set(px, -0.28, -1.32);
    cruiserGroup.add(pod, tip);
  });
  const tTailGeo = trackGeo(new THREE.BoxGeometry(2.85, 0.09, 0.62));
  const tTail = new THREE.Mesh(tTailGeo, amberAccentMat);
  tTail.position.set(0, 1.38, 2.15);
  cruiserGroup.add(tTail);
  cruiserGroup.visible = false;
  group.add(cruiserGroup);

  // Slightly scale airplane so it reads boldly across chase, top, and side views
  group.scale.setScalar(0.9);

  const setDesign = (design: AirplaneDesignInfo) => {
    // Repaint body, wings, hull accents, and trim
    fuselageMat.color.setHex(design.bodyHex);
    wingMat.color.setHex(design.wingHex);
    navyAccentMat.color.setHex(design.hullHex);
    amberAccentMat.color.setHex(design.accentHex);

    // Adjust wingspan & winglet geometry feel
    rightWing.scale.set(design.wingScaleX, 1, 1);
    leftWing.scale.set(-design.wingScaleX, 1, 1);
    rightWinglet.scale.set(1, design.wingletScale, 1);
    leftWinglet.scale.set(1, design.wingletScale, 1);
    rightWinglet.position.x = 3.32 * design.wingScaleX;
    leftWinglet.position.x = -3.32 * design.wingScaleX;
    rightNavLight.position.x = 3.37 * design.wingScaleX;
    leftNavLight.position.x = -3.37 * design.wingScaleX;

    // Toggle airframe-specific 3D silhouette modules
    const idx = design.airframeIndex % 5;
    twinBoomGroup.visible = idx === 1;
    biplaneGroup.visible = idx === 2;
    canardGroup.visible = idx === 3;
    cruiserGroup.visible = idx === 4;

    // Hide classic single center fin/hStab on twin-boom so silhouette stays super clean
    vFin.visible = idx !== 1;
    rudderStripe.visible = idx !== 1;
    hStab.visible = idx !== 1 && idx !== 4;
  };

  return {
    group,
    propellerGroup,
    leftNavLight,
    rightNavLight,
    setPalette: (hullHex: number, accentHex: number) => {
      navyAccentMat.color.setHex(hullHex);
      amberAccentMat.color.setHex(accentHex);
    },
    setDesign,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Builds a luminous circular gate ring (1..500) that the player flies through.
 */
export function createRingGate(
  index: number,
  x: number,
  y: number,
  z: number,
  swayAmpX = 0,
  swayAmpY = 0,
  sizeScale = 1.0
): RingGateHandle {
  const shared = getSharedAssets();
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.scale.setScalar(sizeScale);

  const outerMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.86,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.78,
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: 0.92,
  });

  // 3-tier THREE.LOD for crisp 4K detail up close & fast silhouettes at distance
  const ringLod = new THREE.LOD();

  const lodHi = new THREE.Group();
  const outerHi = new THREE.Mesh(shared.ringOuterGeoHi, outerMat);
  outerHi.castShadow = true;
  outerHi.receiveShadow = true;
  lodHi.add(outerHi);
  lodHi.add(new THREE.Mesh(shared.ringInnerGeoHi, innerMat));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const bracket = new THREE.Mesh(shared.ringBracketGeo, shared.ringBracketMat);
    bracket.position.set(
      Math.cos(angle) * (RING_RADIUS + 0.06),
      Math.sin(angle) * (RING_RADIUS + 0.06),
      0
    );
    bracket.rotation.z = angle + Math.PI / 2;
    bracket.castShadow = true;
    lodHi.add(bracket);
  }
  ringLod.addLevel(lodHi, 0);

  const lodMid = new THREE.Group();
  lodMid.add(new THREE.Mesh(shared.ringOuterGeoMid, outerMat));
  lodMid.add(new THREE.Mesh(shared.ringInnerGeoMid, innerMat));
  ringLod.addLevel(lodMid, 95);

  const lodLow = new THREE.Mesh(shared.ringOuterGeoLow, outerMat);
  ringLod.addLevel(lodLow, 195);

  group.add(ringLod);

  // Number medallion sitting atop the ring (kept readable even on tighter rings)
  let currentHex = 0xfbbf24;
  let badgeTex = createRingNumberTexture(String(index), '#fbbf24');
  const badgeMat = new THREE.MeshBasicMaterial({
    map: badgeTex,
    side: THREE.DoubleSide,
  });
  const badgeMesh = new THREE.Mesh(shared.ringBadgeGeo, badgeMat);
  badgeMesh.position.set(0, RING_RADIUS + 1.18, 0);
  badgeMesh.scale.setScalar(Math.min(1.22, Math.max(0.82, 1 / Math.sqrt(sizeScale))));
  group.add(badgeMesh);

  let currentScale = sizeScale;

  const setColor = (hexColor: number) => {
    currentHex = hexColor;
    outerMat.color.setHex(hexColor);
    outerMat.emissive.setHex(hexColor);
    innerMat.color.setHex(hexColor);
    innerMat.emissive.setHex(hexColor);
  };

  const setSizeScale = (nextScale: number) => {
    currentScale = nextScale;
    group.scale.setScalar(nextScale);
    badgeMesh.scale.setScalar(Math.min(1.22, Math.max(0.82, 1 / Math.sqrt(nextScale))));
  };

  const setLabel = (displayNum: number, hexColor?: number) => {
    const colorToUse = hexColor ?? currentHex;
    const cssHex = `#${colorToUse.toString(16).padStart(6, '0')}`;
    if (hexColor !== undefined) {
      setColor(hexColor);
    }
    const oldTex = badgeTex;
    badgeTex = createRingNumberTexture(String(displayNum), cssHex);
    badgeMat.map = badgeTex;
    badgeMat.needsUpdate = true;
    oldTex.dispose();
  };

  return {
    group,
    outerMat,
    innerMat,
    badgeMesh,
    index,
    get sizeScale() {
      return currentScale;
    },
    set sizeScale(v: number) {
      currentScale = v;
    },
    passed: false,
    passAnim: 0,
    baseX: x,
    baseY: y,
    swayPhase: index * 0.85,
    swayAmpX,
    swayAmpY,
    setLabel,
    setColor,
    setSizeScale,
    dispose: () => {
      outerMat.dispose();
      innerMat.dispose();
      badgeMat.dispose();
      badgeTex.dispose();
    },
  };
}

/**
 * Builds a gleaming composite golden collectible coin with beveled outer rim and embossed core.
 */
export function createCoin(x: number, y: number, z: number, phase = 0): CoinHandle {
  const shared = getSharedAssets();
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const disc = new THREE.Mesh(shared.coinDiscGeo, shared.coinFaceMat);
  group.add(disc);

  const rim = new THREE.Mesh(shared.coinRimGeo, shared.coinGoldRimMat);
  group.add(rim);

  const innerFront = new THREE.Mesh(shared.coinInnerGeo, shared.coinGoldRimMat);
  innerFront.position.z = 0.115;
  const innerBack = new THREE.Mesh(shared.coinInnerGeo, shared.coinGoldRimMat);
  innerBack.position.z = -0.115;
  group.add(innerFront, innerBack);

  return {
    group,
    collected: false,
    bobPhase: phase,
    baseY: y,
    spinOffset: phase,
    dispose: () => {
      // Shared geometries & materials are disposed via disposeSharedModelCache()
    },
  };
}

/**
 * Builds a prominent glowing 3D collectible letter medallion (I, S, H, W, O, R / R, A, J, B, A, N, S, H, I).
 */
export function createLetterPickup(
  letter: string,
  x: number,
  y: number,
  z: number,
  isLastName: boolean,
  phase = 0
): LetterPickupHandle {
  const shared = getSharedAssets();
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const primaryHex = isLastName ? '#34d399' : '#fbbf24';
  const secondaryHex = isLastName ? '#38bdf8' : '#f472b6';
  const tex = createLetterMedallionTexture(letter, primaryHex, secondaryHex);

  const discGeo = new THREE.CircleGeometry(1.58, 22);
  const discMat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.DoubleSide,
    transparent: true,
  });
  const discMesh = new THREE.Mesh(discGeo, discMat);
  group.add(discMesh);

  // Outer glowing rotating halo ring so players spot the letter from far away
  const haloMat = new THREE.MeshStandardMaterial({
    color: isLastName ? 0x34d399 : 0xfbbf24,
    emissive: isLastName ? 0x10b981 : 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.85,
  });
  const haloMesh = new THREE.Mesh(shared.coinRimGeo, haloMat);
  haloMesh.scale.setScalar(1.88);
  group.add(haloMesh);

  return {
    group,
    letter,
    collected: false,
    bobPhase: phase,
    baseY: y,
    haloMesh,
    dispose: () => {
      discGeo.dispose();
      discMat.dispose();
      haloMat.dispose();
      tex.dispose();
    },
  };
}

/**
 * Helper to place a scaled shared primitive mesh cleanly inside a 3D animal group.
 */
function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(px, py, pz);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

/**
 * Builds composite low-poly 3D Tiger, Lion, or Elephant hazard obstacles facing the player (+Z).
 * Uses exclusively shared GPU geometries & materials so mobile phones stay lag-free.
 */
export function createRedObstacle(
  kind: ObstacleKind,
  x: number,
  y: number,
  z: number,
  _textures: ProceduralTextures,
  scale = 1,
  options?: {
    slideAmp?: number;
    slideSpeed?: number;
    bobAmp?: number;
    biomeIndex?: number;
    primaryHex?: number;
    emissiveHex?: number;
  }
): RedObstacleHandle {
  const s = getSharedAssets(_textures);
  const group = new THREE.Group();
  group.position.set(x, y, z);

  // Wrap beast in 3-tier THREE.LOD so distant animals use minimal triangles in 4K
  const beastLod = new THREE.LOD();
  const hiGroup = new THREE.Group();
  beastLod.addLevel(hiGroup, 0);

  // Subtle floating obsidian hazard pedestal grounding the beast so it clearly reads as an obstacle
  const pedRadius = kind === 'elephant' ? 2.45 : kind === 'lion' ? 2.05 : 1.95;
  const pedDisc = addPart(hiGroup, s.pedestalDiscGeo, s.darkPedestalMat, pedRadius, 1, pedRadius * 1.18, 0, -1.65, 0);
  pedDisc.receiveShadow = true;
  addPart(hiGroup, s.pedestalRimGeo, s.hazardEdgeMat, pedRadius, 1, pedRadius * 1.18, 0, -1.52, 0);

  // Build simplified mid-distance silhouette (LOD 1: 90m+)
  const midGroup = new THREE.Group();
  const primaryMat =
    kind === 'elephant' ? s.elephantGreyMat : kind === 'lion' ? s.lionGoldMat : s.tigerOrangeMat;
  addPart(midGroup, s.pedestalDiscGeo, s.darkPedestalMat, pedRadius, 1, pedRadius * 1.18, 0, -1.65, 0);
  addPart(midGroup, s.pedestalRimGeo, s.hazardEdgeMat, pedRadius, 1, pedRadius * 1.18, 0, -1.52, 0);
  addPart(
    midGroup,
    s.boxGeo,
    primaryMat,
    kind === 'elephant' ? 2.2 : 1.4,
    kind === 'elephant' ? 1.9 : 1.2,
    2.9,
    0,
    kind === 'elephant' ? 0.15 : -0.1,
    0
  );
  addPart(
    midGroup,
    s.boxGeo,
    kind === 'lion' ? s.lionManeMat : primaryMat,
    kind === 'elephant' ? 1.8 : 1.45,
    kind === 'elephant' ? 1.7 : 1.45,
    1.15,
    0,
    0.5,
    1.35
  );
  beastLod.addLevel(midGroup, 90);

  // Ultra-light far beacon silhouette (LOD 2: 190m+)
  const lowGroup = new THREE.Group();
  addPart(lowGroup, s.pedestalRimGeo, s.hazardEdgeMat, pedRadius, 1, pedRadius * 1.18, 0, -1.52, 0);
  addPart(lowGroup, s.boxGeo, primaryMat, kind === 'elephant' ? 2.3 : 1.6, 2.0, 2.2, 0, 0, 0);
  beastLod.addLevel(lowGroup, 190);

  let animPartA: THREE.Object3D | null = null;
  let animPartB: THREE.Object3D | null = null;
  const bodyPivot = new THREE.Group();
  hiGroup.add(bodyPivot);
  let headPivot: THREE.Group | null = null;
  let jawPivot: THREE.Group | null = null;
  let trunkPivot: THREE.Group | null = null;
  const limbs: THREE.Group[] = [];
  let halfWidth = 1.6;
  let halfHeight = 1.5;
  let halfDepth = 2.0;

  if (kind === 'tiger') {
    // 1. Organic sculpted muscular Bengal Tiger torso, chest & haunches (real striped fur PBR shader!)
    const chest = addPart(bodyPivot, s.organicSphereGeo, s.tigerOrangeMat, 1.56, 1.32, 1.8, 0, -0.08, 0.55);
    chest.castShadow = true;
    const belly = addPart(bodyPivot, s.organicSphereGeo, s.tigerOrangeMat, 1.36, 1.12, 1.85, 0, -0.18, -0.45);
    belly.castShadow = true;
    const haunch = addPart(bodyPivot, s.organicSphereGeo, s.tigerOrangeMat, 1.44, 1.26, 1.45, 0, -0.06, -1.02);
    haunch.castShadow = true;
    addPart(bodyPivot, s.organicSphereGeo, s.creamMat, 1.0, 0.46, 2.55, 0, -0.62, 0.02);

    // 2. Articulated neck + roaring head + hinged lower jaw
    const neck = addPart(bodyPivot, s.organicSphereGeo, s.tigerOrangeMat, 1.05, 0.96, 1.18, 0, 0.24, 1.22, -0.35, 0, 0);
    neck.castShadow = true;
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.42, 1.45);
    const skull = addPart(headPivot, s.organicSphereGeo, s.tigerOrangeMat, 1.28, 1.08, 1.22, 0, 0.04, 0.17);
    skull.castShadow = true;
    addPart(headPivot, s.organicSphereGeo, s.creamMat, 0.72, 0.54, 0.62, -0.44, -0.12, 0.27);
    addPart(headPivot, s.organicSphereGeo, s.creamMat, 0.72, 0.54, 0.62, 0.44, -0.12, 0.27);
    addPart(headPivot, s.organicSphereGeo, s.creamMat, 0.68, 0.4, 0.64, 0, -0.16, 0.7);
    addPart(headPivot, s.organicSphereGeo, s.wetNoseMat, 0.28, 0.19, 0.2, 0, -0.1, 0.99);
    // Hinged roaring lower jaw with fangs
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.3, 0.45);
    addPart(jawPivot, s.organicSphereGeo, s.creamMat, 0.58, 0.22, 0.52, 0, -0.04, 0.28);
    addPart(jawPivot, s.coneGeo, s.ivoryMat, 0.08, 0.22, 0.08, -0.15, 0.08, 0.42, 0, 0, 0);
    addPart(jawPivot, s.coneGeo, s.ivoryMat, 0.08, 0.22, 0.08, 0.15, 0.08, 0.42, 0, 0, 0);
    headPivot.add(jawPivot);
    // Rounded ears with dark outer tips
    addPart(headPivot, s.organicSphereGeo, s.tigerOrangeMat, 0.34, 0.36, 0.18, -0.44, 0.56, -0.01, 0, 0, 0.28);
    addPart(headPivot, s.organicSphereGeo, s.tigerOrangeMat, 0.34, 0.36, 0.18, 0.44, 0.56, -0.01, 0, 0, -0.28);
    addPart(headPivot, s.organicSphereGeo, s.tigerStripeMat, 0.24, 0.24, 0.12, -0.44, 0.54, -0.07);
    addPart(headPivot, s.organicSphereGeo, s.tigerStripeMat, 0.24, 0.24, 0.12, 0.44, 0.54, -0.07);
    // Glossy amber predator eyes + dark pupils
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.21, 0.17, 0.18, -0.29, 0.16, 0.63);
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.21, 0.17, 0.18, 0.29, 0.16, 0.63);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.08, 0.12, 0.06, -0.29, 0.16, 0.73);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.08, 0.12, 0.06, 0.29, 0.16, 0.73);
    // Upper canines
    addPart(headPivot, s.coneGeo, s.ivoryMat, 0.1, 0.28, 0.1, -0.17, -0.4, 0.83, Math.PI, 0, 0);
    addPart(headPivot, s.coneGeo, s.ivoryMat, 0.1, 0.28, 0.1, 0.17, -0.4, 0.83, Math.PI, 0, 0);
    bodyPivot.add(headPivot);

    // 3. Four articulated striding limbs pivoting cleanly at shoulder/hip
    [
      [-0.5, 0.9],
      [0.5, 0.9],
      [-0.5, -1.0],
      [0.5, -1.0],
    ].forEach(([lx, lz]) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.42, lz);
      addPart(legPivot, s.taperedLimbGeo, s.tigerOrangeMat, 0.54, 1.12, 0.56, 0, -0.56, 0);
      addPart(legPivot, s.organicSphereGeo, s.creamMat, 0.46, 0.24, 0.58, 0, -1.0, 0.08);
      bodyPivot.add(legPivot);
      limbs.push(legPivot);
    });

    // 4. Curved sweeping striped tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.18, -1.52);
    addPart(tailPivot, s.taperedLimbGeo, s.tigerOrangeMat, 0.24, 1.38, 0.24, 0, 0.46, -0.46, -0.82, 0, 0);
    addPart(tailPivot, s.organicSphereGeo, s.tigerStripeMat, 0.22, 0.34, 0.22, 0, 0.88, -0.94, -0.6, 0, 0);
    bodyPivot.add(tailPivot);
    animPartA = tailPivot;

    halfWidth = 1.65 * scale;
    halfHeight = 1.48 * scale;
    halfDepth = 2.15 * scale;
  } else if (kind === 'lion') {
    // 1. Muscular African Lion shoulders, torso & haunches (tawny coat PBR shader!)
    const chest = addPart(bodyPivot, s.organicSphereGeo, s.lionGoldMat, 1.64, 1.4, 1.88, 0, -0.04, 0.5);
    chest.castShadow = true;
    const belly = addPart(bodyPivot, s.organicSphereGeo, s.lionGoldMat, 1.38, 1.14, 1.75, 0, -0.18, -0.5);
    belly.castShadow = true;
    const haunch = addPart(bodyPivot, s.organicSphereGeo, s.lionGoldMat, 1.48, 1.28, 1.45, 0, -0.06, -1.06);
    haunch.castShadow = true;
    addPart(bodyPivot, s.organicSphereGeo, s.creamMat, 1.02, 0.48, 2.5, 0, -0.64, 0.0);

    // 2. Articulated Lion mane + regal roaring head + hinged jaw
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.42, 1.12);
    const maneCore = addPart(headPivot, s.organicSphereGeo, s.lionManeMat, 2.32, 2.28, 1.68, 0, 0.06, 0);
    maneCore.castShadow = true;
    for (let m = 0; m < 10; m++) {
      const ang = (m / 10) * Math.PI * 2;
      const mx = Math.cos(ang) * 0.92;
      const my = 0.06 + Math.sin(ang) * 0.92;
      addPart(
        headPivot,
        s.coneGeo,
        s.lionManeMat,
        0.78,
        1.15,
        0.82,
        mx,
        my,
        -0.16,
        -0.35,
        0,
        ang - Math.PI * 0.5
      );
    }
    const skull = addPart(headPivot, s.organicSphereGeo, s.lionGoldMat, 1.24, 1.1, 1.16, 0, 0.04, 0.56);
    skull.castShadow = true;
    addPart(headPivot, s.organicSphereGeo, s.creamMat, 0.72, 0.44, 0.66, 0, -0.18, 1.06);
    addPart(headPivot, s.organicSphereGeo, s.wetNoseMat, 0.3, 0.2, 0.22, 0, -0.08, 1.34);
    jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.32, 0.85);
    addPart(jawPivot, s.organicSphereGeo, s.creamMat, 0.62, 0.24, 0.54, 0, -0.04, 0.26);
    addPart(jawPivot, s.coneGeo, s.ivoryMat, 0.09, 0.22, 0.09, -0.16, 0.08, 0.42, 0, 0, 0);
    addPart(jawPivot, s.coneGeo, s.ivoryMat, 0.09, 0.22, 0.09, 0.16, 0.08, 0.42, 0, 0, 0);
    headPivot.add(jawPivot);
    addPart(headPivot, s.organicSphereGeo, s.lionGoldMat, 0.36, 0.34, 0.22, -0.52, 0.64, 0.42);
    addPart(headPivot, s.organicSphereGeo, s.lionGoldMat, 0.36, 0.34, 0.22, 0.52, 0.64, 0.42);
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.21, 0.17, 0.18, -0.28, 0.16, 1.02);
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.21, 0.17, 0.18, 0.28, 0.16, 1.02);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.08, 0.12, 0.06, -0.28, 0.16, 1.12);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.08, 0.12, 0.06, 0.28, 0.16, 1.12);
    bodyPivot.add(headPivot);

    // 3. Four articulated strong limbs & paws
    [
      [-0.54, 0.92],
      [0.54, 0.92],
      [-0.54, -1.06],
      [0.54, -1.06],
    ].forEach(([lx, lz]) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.42, lz);
      addPart(legPivot, s.taperedLimbGeo, s.lionGoldMat, 0.58, 1.12, 0.6, 0, -0.56, 0);
      addPart(legPivot, s.organicSphereGeo, s.creamMat, 0.48, 0.24, 0.6, 0, -1.0, 0.06);
      bodyPivot.add(legPivot);
      limbs.push(legPivot);
    });

    // 4. Swinging tufted tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.18, -1.55);
    addPart(tailPivot, s.taperedLimbGeo, s.lionGoldMat, 0.18, 1.44, 0.18, 0, 0.35, -0.55, -1.05, 0, 0);
    addPart(tailPivot, s.organicSphereGeo, s.lionManeMat, 0.44, 0.52, 0.44, 0, 0.68, -1.16);
    bodyPivot.add(tailPivot);
    animPartA = tailPivot;

    halfWidth = 1.9 * scale;
    halfHeight = 1.75 * scale;
    halfDepth = 2.25 * scale;
  } else {
    // 'elephant' — colossal weathered charging Elephant (cracked leather normal-map PBR shader!)
    const torso = addPart(bodyPivot, s.organicSphereGeo, s.elephantGreyMat, 2.55, 2.28, 3.45, 0, 0.14, -0.1);
    torso.castShadow = true;
    const hump = addPart(bodyPivot, s.organicSphereGeo, s.elephantGreyMat, 2.15, 1.6, 1.85, 0, 0.68, 0.8);
    hump.castShadow = true;
    addPart(bodyPivot, s.boxGeo, s.elephantSaddleMat, 2.34, 0.88, 1.18, 0, 0.72, -0.18);

    // Articulated heavy head with flapping ears, lifting trunk & tusks
    headPivot = new THREE.Group();
    headPivot.position.set(0, 0.62, 1.45);
    const head = addPart(headPivot, s.organicSphereGeo, s.elephantGreyMat, 2.02, 2.04, 1.75, 0, 0.02, 0.2);
    head.castShadow = true;
    addPart(headPivot, s.organicSphereGeo, s.elephantGreyMat, 1.05, 1.0, 0.85, -0.45, 0.62, 0.07);
    addPart(headPivot, s.organicSphereGeo, s.elephantGreyMat, 1.05, 1.0, 0.85, 0.45, 0.62, 0.07);
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.2, 0.18, 0.18, -0.62, 0.06, 0.87);
    addPart(headPivot, s.sphereGeo, s.eyeGlowMat, 0.2, 0.18, 0.18, 0.62, 0.06, 0.87);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.09, 0.09, 0.06, -0.64, 0.06, 0.96);
    addPart(headPivot, s.sphereGeo, s.pupilMat, 0.09, 0.09, 0.06, 0.64, 0.06, 0.96);

    const leftEar = new THREE.Group();
    leftEar.position.set(-0.92, 0.1, -0.07);
    addPart(leftEar, s.organicSphereGeo, s.elephantEarMat, 1.48, 1.85, 0.24, -0.62, -0.08, -0.1, 0, 0.24, 0);
    headPivot.add(leftEar);

    const rightEar = new THREE.Group();
    rightEar.position.set(0.92, 0.1, -0.07);
    addPart(rightEar, s.organicSphereGeo, s.elephantEarMat, 1.48, 1.85, 0.24, 0.62, -0.08, -0.1, 0, -0.24, 0);
    headPivot.add(rightEar);
    animPartA = leftEar;
    animPartB = rightEar;

    // Articulated trumpeting trunk pivot
    trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.26, 0.92);
    addPart(trunkPivot, s.taperedLimbGeo, s.elephantGreyMat, 0.84, 0.85, 0.84, 0, -0.14, 0.05, 0.36, 0, 0);
    addPart(trunkPivot, s.taperedLimbGeo, s.elephantGreyMat, 0.68, 0.82, 0.68, 0, -0.76, 0.31, 0.48, 0, 0);
    addPart(trunkPivot, s.taperedLimbGeo, s.elephantEarMat, 0.52, 0.72, 0.52, 0, -1.3, 0.58, 0.68, 0, 0);
    addPart(trunkPivot, s.organicSphereGeo, s.elephantEarMat, 0.36, 0.34, 0.38, 0, -1.56, 0.83);
    headPivot.add(trunkPivot);

    // Two gleaming curved ivory tusks
    addPart(headPivot, s.taperedLimbGeo, s.ivoryMat, 0.34, 0.92, 0.34, -0.56, -0.58, 1.17, Math.PI * 0.42, 0.14, 0);
    addPart(headPivot, s.coneGeo, s.ivoryMat, 0.24, 0.95, 0.24, -0.68, -0.78, 1.8, Math.PI * 0.34, 0.22, 0);
    addPart(headPivot, s.taperedLimbGeo, s.ivoryMat, 0.34, 0.92, 0.34, 0.56, -0.58, 1.17, Math.PI * 0.42, -0.14, 0);
    addPart(headPivot, s.coneGeo, s.ivoryMat, 0.24, 0.95, 0.24, 0.68, -0.78, 1.8, Math.PI * 0.34, -0.22, 0);
    bodyPivot.add(headPivot);

    // Four articulated thick stomping legs grounded flush on pedestal
    [
      [-0.82, 1.0],
      [0.82, 1.0],
      [-0.82, -1.08],
      [0.82, -1.08],
    ].forEach(([lx, lz]) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, -0.26, lz);
      addPart(legPivot, s.cylGeo, s.elephantGreyMat, 0.78, 1.32, 0.78, 0, -0.66, 0);
      addPart(legPivot, s.organicSphereGeo, s.elephantEarMat, 0.84, 0.28, 0.88, 0, -1.18, 0.06);
      bodyPivot.add(legPivot);
      limbs.push(legPivot);
    });

    halfWidth = 2.35 * scale;
    halfHeight = 1.98 * scale;
    halfDepth = 2.45 * scale;
  }

  group.add(beastLod);
  group.scale.setScalar(scale);

  return {
    group,
    kind,
    halfWidth,
    halfHeight,
    halfDepth,
    spinSpeed: 0,
    bobPhase: Math.random() * Math.PI * 2,
    bobAmp: options?.bobAmp ?? 0.35,
    baseX: x,
    baseY: y,
    slideAmp: options?.slideAmp ?? 0,
    slideSpeed: options?.slideSpeed ?? 0,
    animPartA,
    animPartB,
    bodyPivot,
    headPivot,
    jawPivot,
    trunkPivot,
    limbs,
    roarPlayed: false,
    dispose: () => {
      // Shared geometries & materials are kept alive in cache for mobile performance
    },
  };
}

/**
 * Generates an endless tileable Himalayan-style sunlit mountain valley strip.
 */
export function createTerrainTile(
  width: number,
  length: number,
  seedOffset: number,
  textures?: ProceduralTextures
): THREE.Group {
  const group = new THREE.Group();

  const buildTerrainGeo = (segX: number, segZ: number) => {
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const worldZ = z + seedOffset;
      const distFromCenter = Math.abs(x);

      const riverOffset = Math.sin(worldZ * 0.018) * 14;
      const valleyDist = Math.abs(x - riverOffset);

      let h = -16;
      if (valleyDist < 12) {
        h = -18.5;
      } else {
        const bank = Math.min(1, (valleyDist - 12) / 55);
        const ridge1 = Math.sin(x * 0.055 + worldZ * 0.032) * 0.5 + 0.5;
        const ridge2 = Math.cos(x * 0.11 - worldZ * 0.065) * 0.5 + 0.5;
        const noise = ridge1 * 0.65 + ridge2 * 0.35;
        h = -17 + Math.pow(bank, 1.35) * (24 + noise * 36);
        if (distFromCenter > 65) {
          h += ((distFromCenter - 65) / 60) * 16;
        }
      }

      pos.setY(i, h);

      if (h < -17.2) {
        c.setHex(0x1f7ea8);
      } else if (h < -8) {
        c.setHex(0x2d7a5e).lerp(new THREE.Color(0x3f8f66), (h + 17.2) / 9.2);
      } else if (h < 10) {
        c.setHex(0x4b7c68).lerp(new THREE.Color(0x64748b), (h + 8) / 18);
      } else if (h < 22) {
        c.setHex(0x64748b).lerp(new THREE.Color(0xcbd5e1), (h - 10) / 12);
      } else {
        c.setHex(0xf1f5f9);
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    roughnessMap: textures?.terrainRoughnessMap ?? null,
    bumpMap: textures?.terrainBumpMap ?? null,
    bumpScale: 1.65,
    normalMap: textures?.mountainNormalMap ?? null,
    normalScale: new THREE.Vector2(1.45, 1.45),
    metalness: 0.04,
    flatShading: false, // smooth natural mountain ridges instead of cartoon triangles
    emissive: 0x000000,
    emissiveIntensity: 0.18,
    envMapIntensity: 0.85,
  });

  // 3-tier THREE.LOD mountain valley ridges for razor-sharp 4K closeup & fast horizon
  const terrainLod = new THREE.LOD();
  const meshHi = new THREE.Mesh(buildTerrainGeo(48, 28), mat);
  meshHi.receiveShadow = true;
  terrainLod.addLevel(meshHi, 0);

  const meshMid = new THREE.Mesh(buildTerrainGeo(26, 16), mat);
  meshMid.receiveShadow = true;
  terrainLod.addLevel(meshMid, 210);

  const meshLow = new THREE.Mesh(buildTerrainGeo(14, 10), mat);
  terrainLod.addLevel(meshLow, 360);

  group.add(terrainLod);

  // Sculpted jagged realistic Himalayan peaks with dynamic per-level rock & snow colors
  const peakRockMat = new THREE.MeshStandardMaterial({
    color: 0x5c6674,
    normalMap: textures?.mountainNormalMap ?? null,
    normalScale: new THREE.Vector2(2.0, 2.0),
    roughnessMap: textures?.terrainRoughnessMap ?? null,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: false,
    envMapIntensity: 0.72,
  });
  const snowCapMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8fc,
    normalMap: textures?.mountainNormalMap ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.48,
    metalness: 0.0,
    sheen: 0.42,
    sheenColor: new THREE.Color(0xdbeafe),
    clearcoat: 0.28,
    clearcoatRoughness: 0.36,
    flatShading: false,
    envMapIntensity: 1.05,
  });
  // Organic displaced alpine peak geometry (craggy ridges instead of toy cones!)
  const makePeakGeo = (radiusTop: number, height: number, seedVal: number) => {
    const g = new THREE.CylinderGeometry(radiusTop, 1.0, height, 12, 5);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.01) {
        const ang = Math.atan2(vz, vx);
        const hNorm = (vy + height * 0.5) / height;
        const crag = 1.0 + Math.sin(ang * 3 + seedVal) * 0.22 + Math.cos(ang * 5 - hNorm * 4 + seedVal) * 0.12;
        p.setX(i, vx * crag);
        p.setZ(i, vz * crag);
      }
    }
    g.computeVertexNormals();
    return g;
  };
  const sharedPeakGeo = makePeakGeo(0.14, 1.0, seedOffset * 0.17);
  const sharedSnowGeo = makePeakGeo(0.08, 0.44, seedOffset * 0.17 + 1.2);
  for (let p = 0; p < 6; p++) {
    const side = p % 2 === 0 ? -1 : 1;
    const seed = Math.abs(Math.sin((seedOffset + p * 37.3) * 0.13));
    const peakH = 58 + seed * 48;
    const peakR = 28 + seed * 16;
    const px = side * (62 + seed * 24);
    const pz = -length * 0.42 + (p / 5) * length * 0.84;

    const rockMesh = new THREE.Mesh(sharedPeakGeo, peakRockMat);
    rockMesh.position.set(px, peakH * 0.36 - 16, pz);
    rockMesh.scale.set(peakR, peakH, peakR * 0.9);
    rockMesh.rotation.y = seed * Math.PI * 2;
    group.add(rockMesh);

    const capMesh = new THREE.Mesh(sharedSnowGeo, snowCapMat);
    capMesh.position.set(px, peakH * 0.68 - 16, pz);
    capMesh.scale.set(peakR * 0.58, peakH * 0.96, peakR * 0.52);
    capMesh.rotation.y = seed * Math.PI * 2;
    group.add(capMesh);
  }

  // Scenic Himalayan cliffside Temple / Pagoda shrines whose walls & roofs change color each level!
  const templeWallMat = new THREE.MeshStandardMaterial({
    color: 0xf5ebe0,
    roughness: 0.78,
    metalness: 0.04,
  });
  const templeRoofMat = new THREE.MeshPhysicalMaterial({
    color: 0x9f1239,
    roughness: 0.38,
    metalness: 0.32,
    clearcoat: 0.45,
    envMapIntensity: 1.1,
  });
  const templeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.9,
  });
  for (let tIdx = 0; tIdx < 2; tIdx++) {
    const tSide = tIdx === 0 ? -1 : 1;
    const tz = -length * 0.25 + tIdx * length * 0.52;
    const riverOff = Math.sin((tz + seedOffset) * 0.018) * 14;
    const tx = riverOff + tSide * 32;
    const vDist = Math.abs(tx - riverOff);
    const bank = Math.min(1, Math.max(0, (vDist - 12) / 55));
    const r1 = Math.sin(tx * 0.055 + (tz + seedOffset) * 0.032) * 0.5 + 0.5;
    const r2 = Math.cos(tx * 0.11 - (tz + seedOffset) * 0.065) * 0.5 + 0.5;
    const ty = -17 + Math.pow(bank, 1.35) * (24 + (r1 * 0.65 + r2 * 0.35) * 36);

    const temple = new THREE.Group();
    temple.position.set(tx, ty + 0.5, tz);
    temple.rotation.y = tSide > 0 ? -Math.PI * 0.35 : Math.PI * 0.35;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 6.8), peakRockMat);
    plinth.position.y = -0.2;
    const body1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.2, 4.6), templeWallMat);
    body1.position.y = 2.4;
    const roof1 = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.8, 4), templeRoofMat);
    roof1.position.y = 4.6;
    roof1.rotation.y = Math.PI * 0.25;
    const body2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.2, 3.0), templeWallMat);
    body2.position.y = 6.0;
    const roof2 = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.7, 4), templeRoofMat);
    roof2.position.y = 7.7;
    roof2.rotation.y = Math.PI * 0.25;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 8), templeGoldMat);
    spire.position.y = 9.4;

    temple.add(plinth, body1, roof1, body2, roof2, spire);
    group.add(temple);
  }

  // Diverse multi-color organic forest (Conifers + Broadleaf canopies via InstancedMesh!)
  const treeCount = 28;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 4.4, 7);
  const tier1Geo = new THREE.ConeGeometry(2.6, 5.2, 9);
  const tier2Geo = new THREE.ConeGeometry(2.0, 4.4, 9);
  const canopyGeo = new THREE.IcosahedronGeometry(2.35, 1); // smooth organic rounded broadleaf crown!

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.barkAlbedoMap ?? null,
    normalMap: textures?.barkNormalMap ?? null,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughness: 0.92,
    metalness: 0.0,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures?.foliageAlbedoMap ?? null,
    roughness: 0.82,
    metalness: 0.0,
    flatShading: false, // soft sunlit organic leaves
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCount);
  const t1Inst = new THREE.InstancedMesh(tier1Geo, foliageMat, treeCount);
  const t2Inst = new THREE.InstancedMesh(tier2Geo, foliageMat, treeCount);
  const crownInst = new THREE.InstancedMesh(canopyGeo, foliageMat, treeCount);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const treeSeeds: number[] = [];
  const defaultPalette = [0x2d6a4f, 0xd97706, 0x9a3412, 0x52796f];

  for (let i = 0; i < treeCount; i++) {
    const r1 = Math.abs(Math.sin((seedOffset + i * 19.7) * 0.27));
    const r2 = Math.abs(Math.cos((seedOffset + i * 43.1) * 0.19));
    treeSeeds.push(i);
    const side = i % 2 === 0 ? -1 : 1;
    const zLocal = -length * 0.46 + (i / treeCount) * length * 0.92;
    const worldZ = zLocal + seedOffset;
    const riverOffset = Math.sin(worldZ * 0.018) * 14;
    const distOut = 20 + r1 * 26;
    const xLocal = riverOffset + side * distOut;

    const valleyDist = Math.abs(xLocal - riverOffset);
    const bank = Math.min(1, Math.max(0, (valleyDist - 12) / 55));
    const ridge1 = Math.sin(xLocal * 0.055 + worldZ * 0.032) * 0.5 + 0.5;
    const ridge2 = Math.cos(xLocal * 0.11 - worldZ * 0.065) * 0.5 + 0.5;
    const groundY = -17 + Math.pow(bank, 1.35) * (24 + (ridge1 * 0.65 + ridge2 * 0.35) * 36);

    const sc = 0.85 + r2 * 0.95;
    const isBroadleaf = i % 3 === 0;
    dummy.rotation.set((r1 - 0.5) * 0.08, r1 * Math.PI * 2, (r2 - 0.5) * 0.08);

    dummy.position.set(xLocal, groundY + 1.8 * sc, zLocal);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    if (isBroadleaf) {
      // Hide pine cones for broadleaf trees by scaling to zero, show rounded leafy crown!
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      t1Inst.setMatrixAt(i, dummy.matrix);
      t2Inst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(xLocal, groundY + 5.6 * sc, zLocal);
      dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.08);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    } else {
      dummy.position.set(xLocal, groundY + 4.8 * sc, zLocal);
      dummy.scale.set(sc, sc * 1.05, sc);
      dummy.updateMatrix();
      t1Inst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(xLocal, groundY + 7.8 * sc, zLocal);
      dummy.scale.set(sc * 0.95, sc * 1.02, sc * 0.95);
      dummy.updateMatrix();
      t2Inst.setMatrixAt(i, dummy.matrix);

      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);
    }

    tint.setHex(defaultPalette[i % defaultPalette.length]);
    tint.offsetHSL((r1 - 0.5) * 0.03, 0, (r2 - 0.5) * 0.08);
    t1Inst.setColorAt(i, tint);
    tint.offsetHSL(0, 0, 0.06);
    t2Inst.setColorAt(i, tint);
    crownInst.setColorAt(i, tint);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  t1Inst.instanceMatrix.needsUpdate = true;
  t2Inst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (t1Inst.instanceColor) t1Inst.instanceColor.needsUpdate = true;
  if (t2Inst.instanceColor) t2Inst.instanceColor.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  t1Inst.computeBoundingSphere();
  t2Inst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, t1Inst, t2Inst, crownInst);

  // Hyper-realistic animated Fresnel water shader on top of MeshPhysicalMaterial
  const waterGeo = new THREE.PlaneGeometry(60, length, 16, 16);
  waterGeo.rotateX(-Math.PI / 2);
  const waterUniforms = {
    uTime: { value: 0 },
    uSkyReflect: { value: new THREE.Color(0x9bd3ff) },
  };
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d6f8a,
    emissive: 0x071e2b,
    emissiveIntensity: 0.35,
    roughness: 0.07,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    bumpMap: textures?.waterBumpMap ?? null,
    bumpScale: 0.42,
    envMapIntensity: 1.85,
    transparent: true,
    opacity: 0.94,
  });
  waterMat.customProgramCacheKey = () => 'realistic_fresnel_river_v1';
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSkyReflect = waterUniforms.uSkyReflect;
    shader.vertexShader =
      `uniform float uTime;\nvarying vec3 vWaterObj;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  float w1 = sin(position.x * 0.24 + uTime * 2.1) * 0.12;
  float w2 = cos(position.z * 0.18 - uTime * 2.8) * 0.14;
  transformed.y += w1 + w2;
  vWaterObj = transformed;`
      );
    shader.fragmentShader =
      `uniform float uTime;\nuniform vec3 uSkyReflect;\nvarying vec3 vWaterObj;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 wView = normalize(vViewPosition);
  float wNdotV = clamp(abs(dot(normalize(normal), wView)), 0.0, 1.0);
  float fresnel = pow(max(0.0, 1.0 - wNdotV), 3.2);
  float shimmer = pow(max(0.0, sin(vWaterObj.x * 0.9 + vWaterObj.z * 0.45 + uTime * 3.4) * 0.5 + 0.5), 14.0);
  outgoingLight = mix(outgoingLight, uSkyReflect, fresnel * 0.52);
  outgoingLight += uSkyReflect * shimmer * 0.26;
  #include <opaque_fragment>`
      );
  };
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -17.2;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Expose materials & instanced trees so EVERY level dynamically repaints peaks, snow, temples, trees & water!
  group.userData.terrainMat = mat;
  group.userData.waterMat = waterMat;
  group.userData.waterUniforms = waterUniforms;
  group.userData.peakRockMat = peakRockMat;
  group.userData.snowCapMat = snowCapMat;
  group.userData.templeWallMat = templeWallMat;
  group.userData.templeRoofMat = templeRoofMat;
  group.userData.treeInsts = { t1Inst, t2Inst, crownInst, count: treeCount, seeds: treeSeeds };

  return group;
}

/**
 * Builds a dramatic jagged 3D sky lightning bolt used during thunderstorms & name-complete cloudbursts.
 */
export function createLightningBolt(): { group: THREE.Group; mat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const pts: Array<[number, number]> = [
    [0, 56],
    [-4.5, 42],
    [3.8, 28],
    [-5.2, 12],
    [2.6, -2],
    [-2.4, -18],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const segGeo = new THREE.BoxGeometry(0.65 - i * 0.08, len + 0.5, 0.35);
    const seg = new THREE.Mesh(segGeo, mat);
    seg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
    seg.rotation.z = -Math.atan2(dx, dy);
    group.add(seg);
  }
  group.visible = false;
  return { group, mat };
}

/**
 * Builds a moody multi-puff cloud cluster whose material can be tinted per level.
 */
export function createCloudCluster(scale = 1): THREE.Group {
  const shared = getSharedAssets();
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x5c2b35,
    emissive: 0x1a0b10,
    emissiveIntensity: 0.28,
    roughness: 0.94,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  group.userData.cloudMat = mat;

  const puffs = [
    { x: 0, y: 0, z: 0, r: 2.3 },
    { x: -1.9, y: -0.35, z: 0.3, r: 1.75 },
    { x: 2.0, y: -0.25, z: -0.2, r: 1.85 },
    { x: 0.7, y: 0.75, z: 0.35, r: 1.65 },
  ];

  puffs.forEach((p) => {
    const m = new THREE.Mesh(shared.cloudPuffGeo, mat);
    m.position.set(p.x, p.y, p.z);
    m.scale.set(p.r * 1.15, p.r * 0.72, p.r);
    group.add(m);
  });

  group.scale.setScalar(scale);
  return group;
}

/**
 * Builds an articulated 3D flying bird with flapping left/right wings for the sky background.
 */
export function createBird(
  scale: number,
  bodyHex: number,
  tipHex: number,
  seed: number
): BirdHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.65,
    metalness: 0.08,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: tipHex,
    roughness: 0.55,
    metalness: 0.12,
  });

  // Tapered fuselage body
  const bodyGeo = new THREE.ConeGeometry(0.18, 1.05, 8);
  bodyGeo.rotateX(Math.PI / 2);
  geometries.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  // Forked tail fan
  const tailGeo = new THREE.BoxGeometry(0.45, 0.04, 0.42);
  geometries.push(tailGeo);
  const tail = new THREE.Mesh(tailGeo, tipMat);
  tail.position.set(0, 0, -0.58);
  group.add(tail);

  // Articulated flapping wing pivots
  const innerWingGeo = new THREE.BoxGeometry(0.85, 0.055, 0.42);
  const outerWingGeo = new THREE.BoxGeometry(0.68, 0.045, 0.28);
  geometries.push(innerWingGeo, outerWingGeo);

  const leftWing = new THREE.Group();
  const lInner = new THREE.Mesh(innerWingGeo, bodyMat);
  lInner.position.set(-0.42, 0, 0);
  const lOuter = new THREE.Mesh(outerWingGeo, tipMat);
  lOuter.position.set(-1.12, 0.04, -0.08);
  lOuter.rotation.y = 0.22;
  leftWing.add(lInner, lOuter);
  group.add(leftWing);

  const rightWing = new THREE.Group();
  const rInner = new THREE.Mesh(innerWingGeo, bodyMat);
  rInner.position.set(0.42, 0, 0);
  const rOuter = new THREE.Mesh(outerWingGeo, tipMat);
  rOuter.position.set(1.12, 0.04, -0.08);
  rOuter.rotation.y = -0.22;
  rightWing.add(rInner, rOuter);
  group.add(rightWing);

  group.scale.setScalar(scale);

  return {
    group,
    leftWing,
    rightWing,
    bodyMat,
    tipMat,
    flapPhase: seed * 1.7,
    flapSpeedMult: 0.88 + (seed % 5) * 0.06,
    driftSpeed: 7 + (seed % 7) * 1.8,
    baseX: 0,
    baseY: 16,
    swayAmp: 1.8 + (seed % 4) * 0.9,
    swayPhase: seed * 1.1,
    setSpecies: (newBodyHex: number, newTipHex: number, newScale: number) => {
      bodyMat.color.setHex(newBodyHex);
      tipMat.color.setHex(newTipHex);
      group.scale.setScalar(newScale);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      bodyMat.dispose();
      tipMat.dispose();
    },
  };
}

