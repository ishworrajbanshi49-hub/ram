export type GamePhase = 'title' | 'playing' | 'paused' | 'levelcomplete' | 'won' | 'gameover';

export type CameraMode = 'chase' | 'cockpit' | 'top' | 'side';

export type CameraZoom = 'normal' | 'close' | 'far';

export type HandCameraStatus = 'off' | 'starting' | 'ready' | 'error';

export type HandTrackerEngineMode = 'mediapipe' | 'motion';

export type AccentThemeId = 'amber' | 'emerald' | 'cyan' | 'coral';

export type PanelStyleId = 'dark' | 'midnight' | 'light';

export interface AccentThemeConfig {
  id: AccentThemeId;
  name: string;
  swatchHex: string;
  btnBg: string;
  btnHover: string;
  btnText: string;
  textAccent: string;
  borderAccent: string;
  barBg: string;
  planeHullHex: number;
  planeAccentHex: number;
  planeStripeHex: number;
}

export const ACCENT_THEMES: AccentThemeConfig[] = [
  {
    id: 'amber',
    name: 'Amber Sky',
    swatchHex: '#fbbf24',
    btnBg: 'bg-amber-400',
    btnHover: 'hover:bg-amber-300',
    btnText: 'text-[#0b1929]',
    textAccent: 'text-amber-300',
    borderAccent: 'border-amber-300/55',
    barBg: 'bg-amber-400',
    planeHullHex: 0x0f3b6e,
    planeAccentHex: 0xf59e0b,
    planeStripeHex: 0xfbbf24,
  },
  {
    id: 'emerald',
    name: 'Emerald Pulse',
    swatchHex: '#34d399',
    btnBg: 'bg-emerald-400',
    btnHover: 'hover:bg-emerald-300',
    btnText: 'text-[#052316]',
    textAccent: 'text-emerald-300',
    borderAccent: 'border-emerald-300/55',
    barBg: 'bg-emerald-400',
    planeHullHex: 0x065f46,
    planeAccentHex: 0x34d399,
    planeStripeHex: 0x6ee7b7,
  },
  {
    id: 'cyan',
    name: 'Arctic Cyan',
    swatchHex: '#38bdf8',
    btnBg: 'bg-sky-400',
    btnHover: 'hover:bg-sky-300',
    btnText: 'text-[#061d2e]',
    textAccent: 'text-sky-300',
    borderAccent: 'border-sky-300/55',
    barBg: 'bg-sky-400',
    planeHullHex: 0x075985,
    planeAccentHex: 0x38bdf8,
    planeStripeHex: 0xbae6fd,
  },
  {
    id: 'coral',
    name: 'Royal Coral',
    swatchHex: '#fb7185',
    btnBg: 'bg-rose-400',
    btnHover: 'hover:bg-rose-300',
    btnText: 'text-[#280710]',
    textAccent: 'text-rose-300',
    borderAccent: 'border-rose-300/55',
    barBg: 'bg-rose-400',
    planeHullHex: 0x881337,
    planeAccentHex: 0xfb7185,
    planeStripeHex: 0xfda4af,
  },
];

export const PANEL_STYLES: Array<{ id: PanelStyleId; name: string }> = [
  { id: 'dark', name: 'Slate' },
  { id: 'midnight', name: 'Midnight' },
  { id: 'light', name: 'Light' },
];

export interface HandTrackingUpdate {
  status: HandCameraStatus;
  engineMode: HandTrackerEngineMode;
  detected: boolean;
  handsDetected: number; // 0, 1, or 2
  twoFingersDetected: boolean;
  tenFingersSteering: boolean; // true when both hands (10 open fingers) are actively steering
  fingerCount: number; // total extended fingers across visible hands (0..10)
  isPinching: boolean;
  pinchJustStarted: boolean;
  fiveFingersProgress: number; // 0..1 hold indicator before restart
  tenFingersProgress: number; // 0..1 hold indicator before toggling Drag & Trail ON/OFF
  turboPumpActive: boolean; // true while rapidly pumping 5 fingers for speed boost
  normX: number; // 0 (left) .. 1 (right), mirrored naturally
  normY: number; // 0 (top) .. 1 (bottom)
  errorMessage: string | null;
}

export type TenFingerMode = 'steer' | 'toggle';

export interface TouchIndicatorPoint {
  x: number;
  y: number;
}

export type TouchDragMode = 'any' | 'two-finger';

export interface AirplaneDesignInfo {
  level: number;
  airframeIndex: number; // 0..4 distinct 3D geometry silhouettes
  airframeName: string;
  variantName: string;
  displayName: string;
  bodyHex: number;
  wingHex: number;
  hullHex: number;
  accentHex: number;
  wingScaleX: number;
  wingletScale: number;
}

const AIRFRAME_SPECS = [
  { name: 'Classic Racer', wingScaleX: 1.0, wingletScale: 1.0 },
  { name: 'Twin-Boom', wingScaleX: 1.06, wingletScale: 0.7 },
  { name: 'Aero Biplane', wingScaleX: 0.94, wingletScale: 0.65 },
  { name: 'Delta Canard', wingScaleX: 0.92, wingletScale: 1.35 },
  { name: 'Turbo Cruiser', wingScaleX: 1.15, wingletScale: 1.1 },
] as const;

const LIVERY_PALETTES = [
  { name: 'Cobalt Gold', body: 0xf1f5f9, wing: 0xe2e8f0, hull: 0x0f3b6e, accent: 0xf59e0b },
  { name: 'Crimson Jet', body: 0xfff1f2, wing: 0xfecdd3, hull: 0x9f1239, accent: 0xfacc15 },
  { name: 'Emerald Ace', body: 0xecfdf5, wing: 0xa7f3d0, hull: 0x065f46, accent: 0x38bdf8 },
  { name: 'Sunset Viper', body: 0xfff7ed, wing: 0xfed7aa, hull: 0x7c2d12, accent: 0xfb7185 },
  { name: 'Arctic Ghost', body: 0xf0f9ff, wing: 0xbae6fd, hull: 0x0c4a6e, accent: 0x34d399 },
  { name: 'Night Falcon', body: 0x334155, wing: 0x475569, hull: 0x0f172a, accent: 0x38bdf8 },
  { name: 'Royal Violet', body: 0xf5f3ff, wing: 0xddd6fe, hull: 0x4c1d95, accent: 0xfbbf24 },
  { name: 'Desert Hawk', body: 0xfefce8, wing: 0xfde68a, hull: 0x713f12, accent: 0xe11d48 },
  { name: 'Teal Storm', body: 0xf0fdfa, wing: 0x99f6e4, hull: 0x134e4a, accent: 0xf97316 },
  { name: 'Obsidian Fire', body: 0x1e293b, wing: 0x334155, hull: 0x111827, accent: 0xf43f5e },
] as const;

export interface SpookyLevelAtmosphere {
  level: number;
  moodName: string;
  skyTintHex: number;
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  keyColorHex: number;
  keyIntensity: number;
  rimColorHex: number;
  mountainTintHex: number;
  mountainEmissiveHex: number;
  mountainEmissiveIntensity: number;
  snowTintHex: number;
  treePalette: number[];
  templeWallHex: number;
  templeRoofHex: number;
  waterHex: number;
  waterEmissiveHex: number;
  waterSkyReflectHex: number;
  cloudHex: number;
  cloudEmissiveHex: number;
}

const SPOOKY_PRESETS = [
  {
    mood: 'Blood Mist',
    skyTint: 0xd98080,
    bg: 0x260d14,
    fog: 0x451a24,
    hemiSky: 0xdd6b7a,
    hemiGround: 0x1a0b10,
    key: 0xff8a7a,
    rim: 0xc026d3,
    mountainTint: 0x7f444c,
    mountainEmissive: 0x3b0a14,
    water: 0x7f1d1d,
    waterEmissive: 0x450a0a,
    cloud: 0x5c2b35,
    cloudEmissive: 0x260b12,
  },
  {
    mood: 'Cursed Violet',
    skyTint: 0xa78bfa,
    bg: 0x130b24,
    fog: 0x2e1a4a,
    hemiSky: 0xa855f7,
    hemiGround: 0x110a1c,
    key: 0xd8b4fe,
    rim: 0x22d3ee,
    mountainTint: 0x58447a,
    mountainEmissive: 0x1e0e38,
    water: 0x3b0764,
    waterEmissive: 0x2e1065,
    cloud: 0x402a5e,
    cloudEmissive: 0x190c2c,
  },
  {
    mood: 'Toxic Hollow',
    skyTint: 0x7ec89b,
    bg: 0x0a1c17,
    fog: 0x1b3b30,
    hemiSky: 0x4ade80,
    hemiGround: 0x081410,
    key: 0xa7f3d0,
    rim: 0xfacc15,
    mountainTint: 0x3a6152,
    mountainEmissive: 0x0a2e20,
    water: 0x065f46,
    waterEmissive: 0x064e3b,
    cloud: 0x2a453c,
    cloudEmissive: 0x091e16,
  },
  {
    mood: 'Sulfur Ash',
    skyTint: 0xd9a066,
    bg: 0x1f140a,
    fog: 0x472d18,
    hemiSky: 0xf59e0b,
    hemiGround: 0x170f08,
    key: 0xfdba74,
    rim: 0xef4444,
    mountainTint: 0x6e5038,
    mountainEmissive: 0x331807,
    water: 0x9a3412,
    waterEmissive: 0x431407,
    cloud: 0x4f3828,
    cloudEmissive: 0x211208,
  },
  {
    mood: 'Eclipse Fog',
    skyTint: 0x8aa1b8,
    bg: 0x0b1220,
    fog: 0x1e2b3d,
    hemiSky: 0x94a3b8,
    hemiGround: 0x090e17,
    key: 0xcbd5e1,
    rim: 0xf43f5e,
    mountainTint: 0x455366,
    mountainEmissive: 0x111a26,
    water: 0x0f172a,
    waterEmissive: 0x1e293b,
    cloud: 0x2e3b4f,
    cloudEmissive: 0x0f172a,
  },
  {
    mood: 'Phantom Ember',
    skyTint: 0xd4789c,
    bg: 0x1f0a17,
    fog: 0x471834,
    hemiSky: 0xf472b6,
    hemiGround: 0x14070f,
    key: 0xf9a8d4,
    rim: 0xfb923c,
    mountainTint: 0x6b3a55,
    mountainEmissive: 0x360b23,
    water: 0x831843,
    waterEmissive: 0x500724,
    cloud: 0x52253e,
    cloudEmissive: 0x240a18,
  },
  {
    mood: 'Blighted Teal',
    skyTint: 0x66b5b5,
    bg: 0x06191e,
    fog: 0x133840,
    hemiSky: 0x2dd4bf,
    hemiGround: 0x061217,
    key: 0x99f6e4,
    rim: 0xc084fc,
    mountainTint: 0x335c63,
    mountainEmissive: 0x08282e,
    water: 0x115e59,
    waterEmissive: 0x042f2e,
    cloud: 0x21444a,
    cloudEmissive: 0x071c21,
  },
] as const;

export function getSpookyAtmosphereForLevel(level: number): SpookyLevelAtmosphere {
  const safe = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  const zero = safe - 1;
  const preset = SPOOKY_PRESETS[zero % SPOOKY_PRESETS.length];
  // Slight deterministic hue/lightness shift per level so even repeated moods feel distinct
  const shift = ((zero * 37) % 100) / 100; // 0..1
  const tintOffset = Math.round((shift - 0.5) * 0x141010);
  const clampHex = (hex: number, delta: number) => {
    const r = Math.max(10, Math.min(245, ((hex >> 16) & 255) + ((delta >> 16) & 31) - 15));
    const g = Math.max(10, Math.min(245, ((hex >> 8) & 255) + ((delta >> 8) & 31) - 15));
    const b = Math.max(10, Math.min(245, (hex & 255) + (delta & 31) - 15));
    return (r << 16) | (g << 8) | b;
  };
  const fogDensity = 0.0052 + Math.min(0.0022, (safe / TOTAL_LEVELS) * 0.0018);

  const TREE_PALETTES: number[][] = [
    [0x2d6a4f, 0xd97706, 0x9a3412, 0x52796f], // Autumn Himalayan: spruce, golden birch, crimson maple, sage
    [0x4c1d95, 0x7e22ce, 0x1e3a5f, 0xa21caf], // Mystic Twilight: violet plum, berry, indigo pine, orchid
    [0x15803d, 0x65a30d, 0x0f766e, 0x3f6212], // Lush Monsoon: emerald, lime canopy, teal fir, mossy oak
    [0xb45309, 0xea580c, 0x854d0e, 0x57534e], // Sunset Amber: copper, fiery maple, ochre, dusk cedar
    [0x0369a1, 0x0f766e, 0x64748b, 0x38bdf8], // Glacial Frost: blue spruce, teal pine, silver birch, ice cedar
    [0x9f1239, 0xd97706, 0x4d7c0f, 0x831843], // Crimson Blossom: sakura ruby, gold, olive, plum
    [0x0e7490, 0x155e75, 0x047857, 0x475569], // Coastal Mist: deep cyan fir, sea pine, jade, slate
  ];
  const SNOW_TINTS = [0xfef2f2, 0xf3e8ff, 0xecfdf5, 0xffedd5, 0xe0f2fe, 0xffe4e6, 0xcffafe];
  const TEMPLE_WALLS = [0xf5ebe0, 0xede9fe, 0xe2e8f0, 0xfef3c7, 0xf1f5f9, 0xfce7f3, 0xecfeff];
  const TEMPLE_ROOFS = [0x9f1239, 0x5b21b6, 0x115e59, 0xb45309, 0x1e40af, 0xbe123c, 0x0f766e];
  const WATER_REFLECT = [0xfda4af, 0xc4b5fd, 0x6ee7b7, 0xfcd34d, 0x7dd3fc, 0xf9a8d4, 0x5eead4];
  const palIdx = zero % TREE_PALETTES.length;

  return {
    level: safe,
    moodName: preset.mood,
    skyTintHex: clampHex(preset.skyTint, tintOffset),
    bgHex: clampHex(preset.bg, tintOffset),
    fogHex: clampHex(preset.fog, tintOffset),
    fogDensity,
    hemiSkyHex: clampHex(preset.hemiSky, tintOffset),
    hemiGroundHex: preset.hemiGround,
    keyColorHex: clampHex(preset.key, tintOffset),
    keyIntensity: 1.55 + (zero % 3) * 0.18,
    rimColorHex: preset.rim,
    mountainTintHex: clampHex(preset.mountainTint, tintOffset),
    mountainEmissiveHex: preset.mountainEmissive,
    mountainEmissiveIntensity: 0.22 + shift * 0.14,
    snowTintHex: SNOW_TINTS[palIdx],
    treePalette: TREE_PALETTES[palIdx],
    templeWallHex: TEMPLE_WALLS[palIdx],
    templeRoofHex: TEMPLE_ROOFS[palIdx],
    waterHex: clampHex(preset.water, tintOffset),
    waterEmissiveHex: preset.waterEmissive,
    waterSkyReflectHex: WATER_REFLECT[palIdx],
    cloudHex: clampHex(preset.cloud, tintOffset),
    cloudEmissiveHex: preset.cloudEmissive,
  };
}

export function getAirplaneDesignForLevel(level: number): AirplaneDesignInfo {
  const safe = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  const zero = safe - 1;
  // Combine 5 airframes × 10 liveries with shifted indexing so consecutive levels look drastically different
  const airframeIndex = zero % AIRFRAME_SPECS.length;
  const liveryIndex = (zero + Math.floor(zero / AIRFRAME_SPECS.length)) % LIVERY_PALETTES.length;
  const airframe = AIRFRAME_SPECS[airframeIndex];
  const livery = LIVERY_PALETTES[liveryIndex];
  return {
    level: safe,
    airframeIndex,
    airframeName: airframe.name,
    variantName: livery.name,
    displayName: `${livery.name} · ${airframe.name}`,
    bodyHex: livery.body,
    wingHex: livery.wing,
    hullHex: livery.hull,
    accentHex: livery.accent,
    wingScaleX: airframe.wingScaleX,
    wingletScale: airframe.wingletScale,
  };
}

export interface GameSettings {
  sensitivity: number; // 0.6 .. 1.6
  pinchClickEnabled: boolean;
  touchDragMode: TouchDragMode;
  tenFingerMode: TenFingerMode;
  accentTheme: AccentThemeId;
  panelStyle: PanelStyleId;
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  levelName: string;
  totalLevels: number;
  levelRingsCleared: number;
  levelTargetRings: number;
  totalRingsCleared: number;
  highestUnlockedLevel: number;
  coinsCollected: number;
  bestCoins: number;
  elapsedSec: number;
  speedKmh: number;
  turboCharge: number; // 0..1 fast 5-finger pump turbo boost gauge
  altitudeM: number;
  themeIndex: number;
  themeName: string;
  atmosphereMood: string;
  weatherLabel: string;
  soundLabel: string;
  obstacleLabel: string;
  birdSpeciesName: string;
  planeDesignName: string;
  themeToast: string | null;
  cameraMode: CameraMode;
  cameraZoom: CameraZoom;
  muted: boolean;
  trailEnabled: boolean;
  touchActive: boolean;
  touchPoints: TouchIndicatorPoint[];
  nextRingDistM: number;
  nameStage: 'first' | 'last' | 'complete';
  nameFirstCollected: number; // 0..6 for ISHWOR
  nameLastCollected: number; // 0..9 for RAJBANSHI
  nameBanner: string | null;
  crashReason: 'obstacle' | null;
  webglError: string | null;
}

export interface SkyThemeConfig {
  id: 'alpine' | 'canyon' | 'night' | 'storm' | 'aurora';
  name: string;
  levelRange: string;
  soundLabel: string;
  obstacleLabel: string;
  zenith: string;
  midSky: string;
  horizon: string;
  lowerGlow: string;
  groundTint: string;
  sunColor: string;
  fogHex: number;
  bgHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  keyColorHex: number;
  keyIntensity: number;
  rimColorHex: number;
  stars: boolean;
  aurora?: boolean;
  obstaclePrimaryHex: number;
  obstacleEmissiveHex: number;
  ringPalette: number[];
  birdSpeciesName: string;
  birdBodyHex: number;
  birdTipHex: number;
  birdScale: number;
  birdFlapSpeed: number;
}

export const TOTAL_LEVELS = 50;
export const ACTIVE_RING_COUNT = 4;
export const LEVELS_PER_THEME = 10;

export function getTargetRingsForLevel(level: number): number {
  const safe = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  return safe * 10; // Level 1 -> 10, ..., Level 50 -> 500 rings
}

export function getThemeIndexForLevel(level: number): number {
  const safe = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  return Math.min(SKY_THEMES.length - 1, Math.floor((safe - 1) / LEVELS_PER_THEME));
}

export const SKY_THEMES: SkyThemeConfig[] = [
  {
    id: 'alpine',
    name: 'Alpine Valley',
    levelRange: '1–10',
    soundLabel: 'Birds & Breeze',
    obstacleLabel: 'Wild Tigers & Lions',
    zenith: '#164b8c',
    midSky: '#2d7dc4',
    horizon: '#cfe7f4',
    lowerGlow: '#f7e6cb',
    groundTint: '#2c4c63',
    sunColor: 'rgba(255, 252, 232, 0.95)',
    fogHex: 0xbfdcef,
    bgHex: 0x8cc9ec,
    hemiSkyHex: 0xcbe8ff,
    hemiGroundHex: 0x3b6e5c,
    keyColorHex: 0xfff1d6,
    keyIntensity: 2.2,
    rimColorHex: 0x9bd3ff,
    stars: false,
    obstaclePrimaryHex: 0xe11d48,
    obstacleEmissiveHex: 0x881337,
    ringPalette: [0xfbbf24, 0x38bdf8, 0x34d399, 0xfb923c],
    birdSpeciesName: 'Alpine Swallows',
    birdBodyHex: 0xf8fafc,
    birdTipHex: 0x334155,
    birdScale: 0.95,
    birdFlapSpeed: 8.2,
  },
  {
    id: 'canyon',
    name: 'Sunset Canyon',
    levelRange: '11–20',
    soundLabel: 'Hawks & Desert Wind',
    obstacleLabel: 'Tigers, Lions & Elephants',
    zenith: '#2b1e4a',
    midSky: '#9c3d54',
    horizon: '#f59e56',
    lowerGlow: '#fde68a',
    groundTint: '#3b2434',
    sunColor: 'rgba(255, 214, 130, 0.95)',
    fogHex: 0xd98664,
    bgHex: 0xc96b59,
    hemiSkyHex: 0xffb38a,
    hemiGroundHex: 0x452736,
    keyColorHex: 0xffb36b,
    keyIntensity: 2.0,
    rimColorHex: 0xf472b6,
    stars: false,
    obstaclePrimaryHex: 0xef4444,
    obstacleEmissiveHex: 0x991b1b,
    ringPalette: [0xfde047, 0xf472b6, 0x2dd4bf, 0xfb923c],
    birdSpeciesName: 'Canyon Hawks',
    birdBodyHex: 0xfde68a,
    birdTipHex: 0x7c2d12,
    birdScale: 1.32,
    birdFlapSpeed: 4.8,
  },
  {
    id: 'night',
    name: 'Starry Night',
    levelRange: '21–30',
    soundLabel: 'Owls & Crickets',
    obstacleLabel: 'Shadow Beasts',
    zenith: '#050b18',
    midSky: '#0f2140',
    horizon: '#1e3a5f',
    lowerGlow: '#335c81',
    groundTint: '#09111f',
    sunColor: 'rgba(226, 238, 255, 0.9)',
    fogHex: 0x162942,
    bgHex: 0x0b1628,
    hemiSkyHex: 0x6ea8fe,
    hemiGroundHex: 0x142033,
    keyColorHex: 0xcbe0ff,
    keyIntensity: 1.5,
    rimColorHex: 0x38bdf8,
    stars: true,
    obstaclePrimaryHex: 0xf43f5e,
    obstacleEmissiveHex: 0xbe123c,
    ringPalette: [0x38bdf8, 0xc084fc, 0x34d399, 0xfacc15],
    birdSpeciesName: 'Night Owls',
    birdBodyHex: 0xe2e8f0,
    birdTipHex: 0x6366f1,
    birdScale: 1.24,
    birdFlapSpeed: 5.5,
  },
  {
    id: 'storm',
    name: 'Stormy Dawn',
    levelRange: '31–40',
    soundLabel: 'Rain & Thunder',
    obstacleLabel: 'Storm Elephants & Tigers',
    zenith: '#1e293b',
    midSky: '#475569',
    horizon: '#c299a4',
    lowerGlow: '#f1d4b3',
    groundTint: '#253140',
    sunColor: 'rgba(255, 240, 210, 0.85)',
    fogHex: 0x8b95a5,
    bgHex: 0x64748b,
    hemiSkyHex: 0xe2e8f0,
    hemiGroundHex: 0x334155,
    keyColorHex: 0xfde6c4,
    keyIntensity: 1.75,
    rimColorHex: 0x93c5fd,
    stars: false,
    obstaclePrimaryHex: 0xdc2626,
    obstacleEmissiveHex: 0x7f1d1d,
    ringPalette: [0xfb923c, 0x22d3ee, 0xf472b6, 0xa3e635],
    birdSpeciesName: 'Storm Petrels',
    birdBodyHex: 0xcbd5e1,
    birdTipHex: 0x0f172a,
    birdScale: 1.05,
    birdFlapSpeed: 9.6,
  },
  {
    id: 'aurora',
    name: 'Polar Aurora',
    levelRange: '41–50',
    soundLabel: 'Arctic Wind & Gulls',
    obstacleLabel: 'Frost Lions & Elephants',
    zenith: '#061321',
    midSky: '#0c3042',
    horizon: '#1e6070',
    lowerGlow: '#34d399',
    groundTint: '#081b26',
    sunColor: 'rgba(167, 243, 208, 0.85)',
    fogHex: 0x154454,
    bgHex: 0x0a2533,
    hemiSkyHex: 0x5eead4,
    hemiGroundHex: 0x0f2d38,
    keyColorHex: 0xcdf7ea,
    keyIntensity: 1.85,
    rimColorHex: 0x34d399,
    stars: true,
    aurora: true,
    obstaclePrimaryHex: 0xf43f5e,
    obstacleEmissiveHex: 0x9f1239,
    ringPalette: [0x34d399, 0x38bdf8, 0xfbbf24, 0xe879f9],
    birdSpeciesName: 'Arctic Terns',
    birdBodyHex: 0xffffff,
    birdTipHex: 0x5eead4,
    birdScale: 1.12,
    birdFlapSpeed: 7.4,
  },
];

export const FLIGHT_BOUNDS = {
  minX: -12,
  maxX: 12,
  minY: 4.5,
  maxY: 18.5,
} as const;

export const RING_RADIUS = 3.25;
export const RING_HIT_MARGIN = 0.65;
export const RING_SIZE_PRESETS = [0.76, 0.92, 1.08, 1.26, 1.44] as const;

export type AnimalObstacleKind = 'tiger' | 'lion' | 'elephant';

export function getObstacleAnimalForLevel(level: number, segmentIdx: number): AnimalObstacleKind {
  const safeLvl = Math.max(1, Math.floor(level));
  if (safeLvl === 1) {
    // Level 1 features Tigers prominently, with a Lion preview late in the level
    return segmentIdx % 4 === 3 ? 'lion' : 'tiger';
  }
  if (safeLvl === 2) {
    // Level 2 introduces Lions alongside Tigers and occasional Elephants
    const mod = segmentIdx % 5;
    if (mod === 4) return 'elephant';
    return mod % 2 === 0 ? 'tiger' : 'lion';
  }
  // Level 3+ full dynamic rotation of Tigers, Lions, and giant Elephants
  const pool: AnimalObstacleKind[] = ['tiger', 'lion', 'elephant'];
  return pool[(segmentIdx + safeLvl) % pool.length];
}

export function getAnimalMixLabelForLevel(level: number): string {
  if (level <= 1) return 'Tigers & Lions';
  return 'Tigers, Lions & Elephants';
}

// From Level 3 onward, every level is named after an iconic wild animal!
export const LEVEL_ANIMAL_NAMES: Record<number, string> = {
  1: 'Sky Valley',
  2: 'Cloud Ridge',
  3: 'Tiger',
  4: 'Lion',
  5: 'Elephant',
  6: 'Snow Leopard',
  7: 'Golden Eagle',
  8: 'Black Panther',
  9: 'Grizzly Bear',
  10: 'Bengal Wolf',
  11: 'Cheetah',
  12: 'Jaguar',
  13: 'Rhino',
  14: 'Gorilla',
  15: 'Falcon',
  16: 'Polar Bear',
  17: 'Cobra',
  18: 'Crocodile',
  19: 'Buffalo',
  20: 'Wild Horse',
  21: 'Shadow Owl',
  22: 'Lynx',
  23: 'Hyena',
  24: 'Komodo',
  25: 'Hippo',
  26: 'Red Fox',
  27: 'Caracal',
  28: 'Puma',
  29: 'Wolverine',
  30: 'Thunder Hawk',
  31: 'Frost Wolf',
  32: 'Moose',
  33: 'Yak',
  34: 'Condor',
  35: 'Viper',
  36: 'Badger',
  37: 'Bison',
  38: 'Stag',
  39: 'Leopard',
  40: 'Mammoth',
  41: 'Arctic Fox',
  42: 'Snow Owl',
  43: 'Sabertooth',
  44: 'Orca',
  45: 'Phoenix',
  46: 'Griffin',
  47: 'White Tiger',
  48: 'Alpha Lion',
  49: 'Storm Elephant',
  50: 'Apex Dragon',
};

export function getLevelName(level: number): string {
  const safe = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  return LEVEL_ANIMAL_NAMES[safe] ?? `Beast ${safe}`;
}

export const CAMERA_MODE_ORDER: CameraMode[] = ['chase', 'cockpit', 'top', 'side'];

export const CAMERA_LABELS_EN: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  top: 'Top',
  side: 'Side',
};

export const CAMERA_ZOOM_ORDER: CameraZoom[] = ['close', 'normal', 'far'];

export const CAMERA_ZOOM_LABELS_EN: Record<CameraZoom, string> = {
  close: 'Close',
  normal: 'Normal',
  far: 'Far',
};

export const NAME_FIRST_WORD = 'ISHWOR';
export const NAME_LAST_WORD = 'RAJBANSHI';
export const NAME_FIRST_LETTER_RING = 2; // 'I' appears at ring 2
export const NAME_LETTER_RING_INTERVAL = 4; // Subsequent letters appear every 4 rings

export const STORAGE_KEYS = {
  highestLevel: 'sky_flight_highest_level_v4',
  bestCoins: 'sky_flight_best_coins_v4',
  settings: 'sky_flight_settings_v4',
} as const;
