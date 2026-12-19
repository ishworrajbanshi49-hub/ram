import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FlightAudio } from './audio';
import {
  AirplaneHandle,
  BirdHandle,
  CoinHandle,
  createAirplane,
  createBird,
  createCloudCluster,
  createCoin,
  createLetterPickup,
  createLightningBolt,
  createRedObstacle,
  createRingGate,
  createTerrainTile,
  disposeSharedModelCache,
  LetterPickupHandle,
  RedObstacleHandle,
  RingGateHandle,
} from './models';
import { createProceduralTextures, createSkyThemeTexture, ProceduralTextures } from './textures';
import {
  ACTIVE_RING_COUNT,
  CAMERA_MODE_ORDER,
  CAMERA_ZOOM_ORDER,
  CameraMode,
  CameraZoom,
  FLIGHT_BOUNDS,
  GamePhase,
  getAirplaneDesignForLevel,
  getAnimalMixLabelForLevel,
  getLevelName,
  getObstacleAnimalForLevel,
  getSpookyAtmosphereForLevel,
  getTargetRingsForLevel,
  getThemeIndexForLevel,
  HudSnapshot,
  NAME_FIRST_LETTER_RING,
  NAME_FIRST_WORD,
  NAME_LAST_WORD,
  NAME_LETTER_RING_INTERVAL,
  RING_HIT_MARGIN,
  RING_RADIUS,
  RING_SIZE_PRESETS,
  SKY_THEMES,
  STORAGE_KEYS,
  TOTAL_LEVELS,
  TouchDragMode,
  TouchIndicatorPoint,
} from './types';

// Reusable module-scope math helpers (zero GC inside animation loop)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _treeTint = new THREE.Color();

interface BurstParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: THREE.Vector3;
  gravity: number;
}

export class FlightGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private isMobile = false;
  // Automatic Dynamic Resolution Scaling (DRS) governor
  private currentPixelRatio = 1;
  private minPixelRatio = 0.85;
  private maxPixelRatio = 2.0;
  private avgFrameMs = 16.6;
  private slowFrameAccum = 0;
  private fastFrameAccum = 0;
  private drsCooldownUntil = 0;
  private fillLight!: THREE.DirectionalLight;

  private textures!: ProceduralTextures;
  private themeSkyTextures: THREE.CanvasTexture[] = [];
  private audio = new FlightAudio();
  private airplane!: AirplaneHandle;
  private skyDome!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private terrainTiles: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private birds: BirdHandle[] = [];
  private rings: RingGateHandle[] = [];
  private coins: CoinHandle[] = [];
  private letters: LetterPickupHandle[] = [];
  private obstacles: RedObstacleHandle[] = [];
  private particlePool: BurstParticle[] = [];
  private particlePoolIdx = 0;
  private particleGeo!: THREE.DodecahedronGeometry;
  private contrailPool: THREE.Mesh[] = [];
  private contrailMat!: THREE.MeshBasicMaterial;
  private contrailIdx = 0;
  private contrailTimer = 0;
  private speedLines!: THREE.LineSegments;
  // Dynamic weather: 3D rainfall streaks, lightning bolts & name-complete cloudburst
  private rainLines!: THREE.LineSegments;
  private rainMat!: THREE.LineBasicMaterial;
  private rainIntensity = 0.0;
  private targetRainIntensity = 0.0;
  private weatherCycleTimer = 14;
  private weatherMode: 'clear' | 'rain' | 'storm' = 'clear';
  private cloudburstTimer = 0;
  private lightningTimer = 6;
  private lightningFlash = 0;
  private lightningBolt!: { group: THREE.Group; mat: THREE.MeshBasicMaterial };
  private baseKeyIntensity = 1.65;
  private baseHemiIntensity = 0.92;
  private lastAnimalRoarTs = 0;

  // 50-Level Progression State
  private phase: GamePhase = 'title';
  private level = 1;
  private highestUnlockedLevel = 1;
  private levelRingsCleared = 0;
  private levelTargetRings = getTargetRingsForLevel(1);
  private totalRingsCleared = 0;
  private coinsCollected = 0;
  private bestCoins = 0;
  private elapsedSec = 0;
  private crashReason: 'obstacle' | null = null;
  private webglError: string | null = null;

  // Collectible Name Board State (ISHWOR -> RAJBANSHI)
  private nameStage: 'first' | 'last' | 'complete' = 'first';
  private nameFirstCollected = 0;
  private nameLastCollected = 0;
  private nextLetterRingAt = NAME_FIRST_LETTER_RING;
  private letterSpawnedOnCourse = false;
  private nameBanner: string | null = null;
  private nameBannerTimer = 0;

  // Controls settings (Drag & Trail toggle together via 10 fingers)
  private sensitivity = 1.0;
  private touchDragMode: TouchDragMode = 'any';
  private dragControlEnabled = false;
  private trailEnabled = false;
  private onLockedDragAttempt: (() => void) | null = null;
  private lastLockedToastTs = 0;

  // Theme & design state (biome & birds change every 10 levels, plane & spooky atmosphere change every level)
  private themeIndex = 0;
  private ringColorCursor = 0;
  private planeDesignName = getAirplaneDesignForLevel(1).displayName;
  private atmosphereMood = getSpookyAtmosphereForLevel(1).moodName;
  private themeToast: string | null = null;
  private themeToastTimer = 0;

  // Airplane kinematics
  private planeX = 0;
  private planeY = 11.2;
  private planeZ = 0;
  private targetX = 0;
  private targetY = 11.2;
  private velX = 0;
  private velY = 0;
  private forwardSpeed = 30;
  private turboCharge = 0;
  private turboSpeedBonus = 0;
  private waterSkyReflectHex = 0x9bd3ff;
  private rollAngle = 0;
  private pitchAngle = 0;
  private prevPlaneZ = 0;

  // Camera rig
  private cameraMode: CameraMode = 'chase';
  private cameraZoom: CameraZoom = 'normal';
  private shakeTime = 0;
  private shakeStrength = 0;
  private victoryOrbitAngle = 0;
  private fovSurge = 0;

  // Input state (single-finger drag, two-finger drag, keyboard, mouse drag)
  private keys = new Set<string>();
  private touchActive = false;
  private lastTouchMidX = 0;
  private lastTouchMidY = 0;
  private touchPoints: TouchIndicatorPoint[] = [];
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Endless 4-ring course generation tracking
  private furthestZ = 0;
  private nextSpawnNumber = 1;
  private segmentCounter = 0;
  private worldTime = 0;

  // Loop & lifecycle
  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;
  private lastHudEmit = 0;
  private envMapRT: THREE.WebGLRenderTarget | null = null;

  private readonly ringSpacing = 62;
  private readonly tileLength = 150;
  private readonly numTiles = 5;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.loadRecords();

    this.initScene();
    if (this.webglError) {
      this.emitHud(true);
      return;
    }

    this.bindEvents();
    this.resetCourse(this.level, false);
    this.snapCameraImmediate();
    this.emitHud(true);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private loadRecords(): void {
    try {
      const hl = Number(window.localStorage.getItem(STORAGE_KEYS.highestLevel));
      if (Number.isFinite(hl) && hl >= 1) {
        this.highestUnlockedLevel = Math.min(TOTAL_LEVELS, Math.floor(hl));
      }
      const bc = Number(window.localStorage.getItem(STORAGE_KEYS.bestCoins));
      if (Number.isFinite(bc) && bc > 0) this.bestCoins = Math.floor(bc);
    } catch {
      // Ignore storage restrictions
    }
  }

  private saveRecords(): void {
    try {
      window.localStorage.setItem(STORAGE_KEYS.highestLevel, String(this.highestUnlockedLevel));
      if (this.coinsCollected > this.bestCoins) {
        this.bestCoins = this.coinsCollected;
        window.localStorage.setItem(STORAGE_KEYS.bestCoins, String(this.bestCoins));
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && !this.isMobile,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      this.webglError = 'WebGL 3D graphics are not available in this browser.';
      return;
    }

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    if (this.isSoftwareGl) {
      this.minPixelRatio = 1;
      this.maxPixelRatio = 1;
      this.currentPixelRatio = 1;
    } else if (this.isMobile) {
      this.minPixelRatio = 0.75;
      this.maxPixelRatio = Math.min(nativeDpr, 1.5);
      this.currentPixelRatio = Math.min(nativeDpr, 1.25);
    } else {
      // Allow crisp native high-DPI / 4K scaling up to 2.0, scaling down gracefully if GPU is busy
      this.minPixelRatio = 0.85;
      this.maxPixelRatio = Math.min(nativeDpr, 2.0);
      this.currentPixelRatio = this.maxPixelRatio;
    }
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(width, height);

    // Realistic crisp PCFSoftShadowMap on capable GPUs
    const enableShadows = !this.isSoftwareGl && !this.isMobile;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    const initTheme = SKY_THEMES[0];
    this.scene.background = new THREE.Color(initTheme.bgHex);
    this.scene.fog = new THREE.FogExp2(initTheme.fogHex, 0.0044);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 520);

    // Studio IBL environment map via PMREMGenerator for authentic metallic/clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envMapRT.texture;
    this.scene.environmentIntensity = 0.88;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso, !this.isMobile);

    // Pre-generate all 5 high-res environment sky dome textures (Levels 1-10 .. 41-50)
    this.themeSkyTextures = SKY_THEMES.map((theme) =>
      createSkyThemeTexture(theme, !this.isMobile)
    );

    const skyGeo = new THREE.SphereGeometry(380, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.themeSkyTextures[0],
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Warm/cool balanced 3-point + hemisphere studio outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(initTheme.hemiSkyHex, initTheme.hemiGroundHex, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initTheme.keyColorHex, initTheme.keyIntensity);
    this.keyLight.position.set(36, 62, 30);
    this.keyLight.castShadow = enableShadows;
    const isLargeDisplay = width * height >= 1920 * 1080;
    const shadowSize = isLargeDisplay ? 2048 : 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 185;
    this.keyLight.shadow.camera.left = -36;
    this.keyLight.shadow.camera.right = 36;
    this.keyLight.shadow.camera.top = 36;
    this.keyLight.shadow.camera.bottom = -36;
    this.keyLight.shadow.radius = 2.8;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Soft cool bounce fill light opposite key light for crisp aircraft/animal sculpting
    this.fillLight = new THREE.DirectionalLight(0x9bd3ff, 0.42);
    this.fillLight.position.set(-34, 18, 22);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(initTheme.rimColorHex, 0.85);
    this.rimLight.position.set(-35, 24, -40);
    this.scene.add(this.rimLight);

    this.airplane = createAirplane(this.textures);
    this.scene.add(this.airplane.group);

    // Pre-allocated zero-GC burst particle pool (replaces per-coin/ring new Mesh+Material)
    this.particleGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const poolSize = this.isMobile ? 36 : 56;
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        mat,
        active: false,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        rotSpeed: new THREE.Vector3(),
        gravity: -4,
      });
    }

    // Pre-allocated luminous wingtip & exhaust trail pool (toggled ON/OFF with 10 fingers!)
    const contrailGeo = new THREE.SphereGeometry(0.24, 6, 5);
    this.contrailMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const trailCount = this.isMobile ? 30 : 48;
    for (let i = 0; i < trailCount; i++) {
      const m = new THREE.Mesh(contrailGeo, this.contrailMat);
      m.visible = false;
      m.userData.life = 0;
      this.scene.add(m);
      this.contrailPool.push(m);
    }

    const lineCount = this.isMobile ? 48 : 76;
    const linePositions = new Float32Array(lineCount * 2 * 3);
    for (let i = 0; i < lineCount; i++) {
      const lx = (Math.random() - 0.5) * 44;
      const ly = 2 + Math.random() * 24;
      const lz = -Math.random() * 140;
      const len = 3.5 + Math.random() * 5.0;
      linePositions[i * 6] = lx;
      linePositions[i * 6 + 1] = ly;
      linePositions[i * 6 + 2] = lz;
      linePositions[i * 6 + 3] = lx;
      linePositions[i * 6 + 4] = ly;
      linePositions[i * 6 + 5] = lz - len;
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
    });
    this.speedLines = new THREE.LineSegments(lineGeo, lineMat);
    this.scene.add(this.speedLines);

    // 3D falling rain streak system (GPU-friendly LineSegments wrapping around camera/plane)
    const rainCount = this.isMobile ? 220 : 420;
    const rainPositions = new Float32Array(rainCount * 2 * 3);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 62;
      const ry = Math.random() * 34;
      const rz = -Math.random() * 110 + 18;
      const dropLen = 1.9 + Math.random() * 1.4;
      rainPositions[i * 6] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;
      rainPositions[i * 6 + 3] = rx - 0.25;
      rainPositions[i * 6 + 4] = ry - dropLen;
      rainPositions[i * 6 + 5] = rz + 0.35;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // Jagged 3D sky lightning bolt for storms & name-complete cloudbursts
    this.lightningBolt = createLightningBolt();
    this.scene.add(this.lightningBolt.group);

    for (let i = 0; i < this.numTiles; i++) {
      const tileZ = -i * this.tileLength + 60;
      const tile = createTerrainTile(220, this.tileLength, tileZ, this.textures);
      tile.position.z = tileZ;
      this.scene.add(tile);
      this.terrainTiles.push(tile);
    }

    // Pre-warm WebGL PBR shaders on GPU devices to avoid first-frame hitching
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Safe fallback if driver skips precompile
      }
    }

    const cloudCount = this.isMobile ? 14 : 20;
    for (let i = 0; i < cloudCount; i++) {
      const cloud = createCloudCluster(0.95 + Math.random() * 1.4);
      const side = i % 2 === 0 ? -1 : 1;
      cloud.position.set(
        side * (19 + Math.random() * 34),
        Math.random() * 24 - 1,
        -i * 22 + 35
      );
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    // Create soaring 3D bird flock (species/color/wing speed switches every 10 levels)
    const initBirdTheme = SKY_THEMES[0];
    const birdCount = this.isMobile ? 10 : 16;
    for (let i = 0; i < birdCount; i++) {
      const bird = createBird(
        initBirdTheme.birdScale * (0.86 + (i % 4) * 0.1),
        initBirdTheme.birdBodyHex,
        initBirdTheme.birdTipHex,
        i
      );
      const flockSide = i % 2 === 0 ? -1 : 1;
      const laneX = flockSide * (9 + (i % 6) * 4.5);
      const laneY = 14 + (i % 5) * 2.9;
      bird.baseX = laneX;
      bird.baseY = laneY;
      bird.group.position.set(laneX, laneY, -24 - i * 11);
      // Slight angled heading so flocks glide across the sky dramatically
      bird.group.rotation.y = Math.PI + flockSide * 0.18;
      this.scene.add(bird.group);
      this.birds.push(bird);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applySkyTheme(idx: number, announce = false): void {
    const safeIdx = Math.max(0, Math.min(SKY_THEMES.length - 1, idx));
    const changed = safeIdx !== this.themeIndex;
    this.themeIndex = safeIdx;
    const theme = SKY_THEMES[safeIdx];

    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = this.themeSkyTextures[safeIdx];
    skyMat.needsUpdate = true;

    (this.scene.background as THREE.Color).setHex(theme.bgHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(theme.fogHex);
    this.hemiLight.color.setHex(theme.hemiSkyHex);
    this.hemiLight.groundColor.setHex(theme.hemiGroundHex);
    this.keyLight.color.setHex(theme.keyColorHex);
    this.keyLight.intensity = theme.keyIntensity;
    this.rimLight.color.setHex(theme.rimColorHex);

    this.audio.setBiome(safeIdx);

    // Morph flying bird flocks to match the new 10-level biome background
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.setSpecies(
        theme.birdBodyHex,
        theme.birdTipHex,
        theme.birdScale * (0.86 + (i % 4) * 0.1)
      );
    }

    if (announce && changed) {
      this.themeToast = `New World: ${theme.name} — ${theme.birdSpeciesName}`;
      this.themeToastTimer = 3.8;
      this.audio.playThemeShift();
    }
  }

  /**
   * Repaints sky, fog, lighting, mountains, river/chasm, and clouds ominously on EVERY level.
   */
  private applySpookyAtmosphereForLevel(level: number): void {
    const atmo = getSpookyAtmosphereForLevel(level);
    this.atmosphereMood = atmo.moodName;

    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.color.setHex(atmo.skyTintHex);
    skyMat.needsUpdate = true;

    (this.scene.background as THREE.Color).setHex(atmo.bgHex);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.setHex(atmo.fogHex);
    fog.density = atmo.fogDensity;

    this.hemiLight.color.setHex(atmo.hemiSkyHex);
    this.hemiLight.groundColor.setHex(atmo.hemiGroundHex);
    this.keyLight.color.setHex(atmo.keyColorHex);
    this.baseKeyIntensity = atmo.keyIntensity;
    this.baseHemiIntensity = 0.92;
    this.keyLight.intensity = atmo.keyIntensity;
    this.rimLight.color.setHex(atmo.rimColorHex);

    // Recolor all mountain terrain tiles, snowcaps, cliffside temples, multi-color trees & valley rivers
    this.waterSkyReflectHex = atmo.waterSkyReflectHex;
    const palette = atmo.treePalette;
    for (let i = 0; i < this.terrainTiles.length; i++) {
      const tile = this.terrainTiles[i];
      const tMat = tile.userData.terrainMat as THREE.MeshStandardMaterial | undefined;
      if (tMat) {
        tMat.color.setHex(atmo.mountainTintHex);
        tMat.emissive.setHex(atmo.mountainEmissiveHex);
        tMat.emissiveIntensity = atmo.mountainEmissiveIntensity;
      }
      const peakRockMat = tile.userData.peakRockMat as THREE.MeshStandardMaterial | undefined;
      if (peakRockMat) {
        peakRockMat.color.setHex(atmo.mountainTintHex);
        peakRockMat.emissive.setHex(atmo.mountainEmissiveHex);
        peakRockMat.emissiveIntensity = atmo.mountainEmissiveIntensity * 0.65;
      }
      const snowCapMat = tile.userData.snowCapMat as THREE.MeshPhysicalMaterial | undefined;
      if (snowCapMat) {
        snowCapMat.color.setHex(atmo.snowTintHex);
      }
      const templeWallMat = tile.userData.templeWallMat as THREE.MeshStandardMaterial | undefined;
      if (templeWallMat) {
        templeWallMat.color.setHex(atmo.templeWallHex);
      }
      const templeRoofMat = tile.userData.templeRoofMat as THREE.MeshStandardMaterial | undefined;
      if (templeRoofMat) {
        templeRoofMat.color.setHex(atmo.templeRoofHex);
      }
      const wMat = tile.userData.waterMat as THREE.MeshPhysicalMaterial | undefined;
      if (wMat) {
        wMat.color.setHex(atmo.waterHex);
        wMat.emissive.setHex(atmo.waterEmissiveHex);
        wMat.emissiveIntensity = 0.44;
      }
      const wUniforms = tile.userData.waterUniforms as
        | { uTime: { value: number }; uSkyReflect: { value: THREE.Color } }
        | undefined;
      if (wUniforms) {
        wUniforms.uSkyReflect.value.setHex(atmo.waterSkyReflectHex);
      }
      const treeInsts = tile.userData.treeInsts as
        | {
            t1Inst: THREE.InstancedMesh;
            t2Inst: THREE.InstancedMesh;
            crownInst: THREE.InstancedMesh;
            count: number;
            seeds: number[];
          }
        | undefined;
      if (treeInsts && palette.length > 0) {
        for (let k = 0; k < treeInsts.count; k++) {
          const seed = (treeInsts.seeds[k] ?? k) + i * 7;
          const r1 = Math.abs(Math.sin(seed * 1.73 + level * 0.41));
          const r2 = Math.abs(Math.cos(seed * 2.19 + level * 0.27));
          _treeTint.setHex(palette[(k + i) % palette.length]);
          _treeTint.offsetHSL((r1 - 0.5) * 0.04, 0, (r2 - 0.5) * 0.08);
          treeInsts.t1Inst.setColorAt(k, _treeTint);
          _treeTint.offsetHSL(0, 0, 0.06);
          treeInsts.t2Inst.setColorAt(k, _treeTint);
          treeInsts.crownInst.setColorAt(k, _treeTint);
        }
        if (treeInsts.t1Inst.instanceColor) treeInsts.t1Inst.instanceColor.needsUpdate = true;
        if (treeInsts.t2Inst.instanceColor) treeInsts.t2Inst.instanceColor.needsUpdate = true;
        if (treeInsts.crownInst.instanceColor) treeInsts.crownInst.instanceColor.needsUpdate = true;
      }
    }

    // Recolor all cloud clusters to match the spooky level atmosphere
    for (let i = 0; i < this.clouds.length; i++) {
      const cMat = this.clouds[i].userData.cloudMat as THREE.MeshStandardMaterial | undefined;
      if (cMat) {
        cMat.color.setHex(atmo.cloudHex);
        cMat.emissive.setHex(atmo.cloudEmissiveHex);
        cMat.emissiveIntensity = 0.34;
      }
    }
  }

  private nextRingColor(): number {
    const palette = SKY_THEMES[this.themeIndex]?.ringPalette ?? [0xfbbf24, 0x38bdf8, 0x34d399, 0xfb923c];
    const hex = palette[this.ringColorCursor % palette.length];
    this.ringColorCursor = (this.ringColorCursor + 1) % palette.length;
    return hex;
  }

  private clearCourseEntities(): void {
    this.rings.forEach((r) => {
      this.scene.remove(r.group);
      r.dispose();
    });
    this.rings = [];

    this.coins.forEach((c) => {
      this.scene.remove(c.group);
      c.dispose();
    });
    this.coins = [];

    this.letters.forEach((l) => {
      this.scene.remove(l.group);
      l.dispose();
    });
    this.letters = [];
    this.letterSpawnedOnCourse = false;

    this.obstacles.forEach((o) => {
      this.scene.remove(o.group);
      o.dispose();
    });
    this.obstacles = [];

    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      p.active = false;
      p.mesh.visible = false;
    }

    this.contrailPool.forEach((m) => {
      m.visible = false;
      m.userData.life = 0;
    });
  }

  private resetCourse(targetLevel: number, announceThemeShift: boolean): void {
    this.clearCourseEntities();

    this.level = Math.max(1, Math.min(TOTAL_LEVELS, targetLevel));
    this.levelTargetRings = getTargetRingsForLevel(this.level);
    this.levelRingsCleared = 0;

    this.planeX = 0;
    this.planeY = 11.2;
    this.planeZ = 0;
    this.prevPlaneZ = 0;
    this.targetX = 0;
    this.targetY = 11.2;
    this.velX = 0;
    this.velY = 0;
    this.rollAngle = 0;
    this.pitchAngle = 0;
    // Slight smooth speed progression across the 50 levels
    this.forwardSpeed = Math.min(46, 28 + (this.level - 1) * 0.32);
    this.turboCharge = 0;
    this.turboSpeedBonus = 0;
    this.elapsedSec = 0;
    this.crashReason = null;
    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.fovSurge = 0;
    this.victoryOrbitAngle = 0;
    this.nextSpawnNumber = 1;
    this.segmentCounter = 0;

    const newThemeIdx = getThemeIndexForLevel(this.level);
    this.applySkyTheme(newThemeIdx, announceThemeShift);
    this.applySpookyAtmosphereForLevel(this.level);

    // Change airplane 3D airframe design & livery every single level!
    const design = getAirplaneDesignForLevel(this.level);
    this.airplane.setDesign(design);
    this.planeDesignName = design.displayName;
    if (this.contrailMat) {
      this.contrailMat.color.setHex(design.accentHex);
    }
    if (announceThemeShift && !this.themeToast) {
      this.themeToast = `Lv ${this.level} · ${getLevelName(this.level)} · ${this.atmosphereMood}`;
      this.themeToastTimer = 3.0;
    }

    this.airplane.group.visible = true;
    this.airplane.group.position.set(this.planeX, this.planeY, this.planeZ);
    this.airplane.group.rotation.set(0, 0, 0);

    for (let i = 0; i < this.terrainTiles.length; i++) {
      this.terrainTiles[i].position.z = -i * this.tileLength + 60;
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.clouds[i].position.set(
        side * (19 + ((i * 13) % 32)),
        (i * 7) % 24,
        -i * 22 + 35
      );
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      const flockSide = i % 2 === 0 ? -1 : 1;
      b.baseX = flockSide * (9 + (i % 6) * 4.5);
      b.baseY = 14 + (i % 5) * 2.9;
      b.group.position.set(b.baseX, b.baseY, -24 - i * 11);
    }

    let cursorZ = -48;
    const initialCoords: Array<[number, number]> = [
      [0, 11.2],
      [4.8, 13.2],
      [-5.2, 9.4],
      [5.5, 14.0],
    ];

    const theme = SKY_THEMES[this.themeIndex] ?? SKY_THEMES[0];
    for (let i = 0; i < ACTIVE_RING_COUNT; i++) {
      const [rx, ry] = initialCoords[i % initialCoords.length];
      const num = this.nextSpawnNumber++;
      // Distinct ring sizes right from the opening flight corridor!
      const sizeScale = RING_SIZE_PRESETS[(i * 2 + this.level) % RING_SIZE_PRESETS.length];
      const ring = createRingGate(num, rx, ry, cursorZ, 0, 0, sizeScale);
      ring.setLabel(num, this.nextRingColor());
      this.scene.add(ring.group);
      this.rings.push(ring);

      // Spawn the very first letter ('I') prominently on Ring #2 right along the flight path!
      if (
        this.nameStage === 'first' &&
        this.nameFirstCollected === 0 &&
        i === NAME_FIRST_LETTER_RING - 1 &&
        !this.letterSpawnedOnCourse
      ) {
        this.spawnNextNameLetter(rx, ry, cursorZ + 16);
      } else {
        this.spawnCoinsLine(
          i === 0 ? 0 : initialCoords[i - 1][0],
          i === 0 ? 11.2 : initialCoords[i - 1][1],
          cursorZ + this.ringSpacing * 0.68,
          rx,
          ry,
          cursorZ + 12,
          3
        );
      }

      if (i === 0) {
        const obs = createRedObstacle(
          getObstacleAnimalForLevel(this.level, 0),
          -6.8,
          10.8,
          cursorZ + 22,
          this.textures,
          1.05,
          {
            biomeIndex: this.themeIndex,
            primaryHex: theme.obstaclePrimaryHex,
            emissiveHex: theme.obstacleEmissiveHex,
            bobAmp: 0.4,
          }
        );
        this.scene.add(obs.group);
        this.obstacles.push(obs);
      } else {
        this.spawnObstaclePattern(this.segmentCounter++, rx, ry, cursorZ + this.ringSpacing * 0.5);
      }

      this.furthestZ = cursorZ;
      cursorZ -= this.ringSpacing;
    }

    this.speedLines.position.set(0, 0, 0);
  }

  private spawnCoinsLine(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    count: number
  ): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const cx = THREE.MathUtils.lerp(x0, x1, t);
      const cy = THREE.MathUtils.lerp(y0, y1, t);
      const cz = THREE.MathUtils.lerp(z0, z1, t);
      const coin = createCoin(cx, cy, cz, i * 0.9 + Math.random() * 0.8);
      this.scene.add(coin.group);
      this.coins.push(coin);
    }
  }

  private getPendingLetter(): { char: string; isLast: boolean; stepIdx: number } | null {
    if (this.nameStage === 'first' && this.nameFirstCollected < NAME_FIRST_WORD.length) {
      return {
        char: NAME_FIRST_WORD[this.nameFirstCollected],
        isLast: false,
        stepIdx: this.nameFirstCollected,
      };
    }
    if (this.nameStage === 'last' && this.nameLastCollected < NAME_LAST_WORD.length) {
      return {
        char: NAME_LAST_WORD[this.nameLastCollected],
        isLast: true,
        stepIdx: NAME_FIRST_WORD.length + this.nameLastCollected,
      };
    }
    return null;
  }

  private spawnNextNameLetter(x: number, y: number, z: number): void {
    const pending = this.getPendingLetter();
    if (!pending) return;
    const pickup = createLetterPickup(pending.char, x, y, z, pending.isLast, this.worldTime);
    this.scene.add(pickup.group);
    this.letters.push(pickup);
    this.letterSpawnedOnCourse = true;
  }

  private spawnObstaclePattern(segmentIdx: number, ringX: number, ringY: number, z: number): void {
    const animal = getObstacleAnimalForLevel(this.level, segmentIdx);
    const diffBoost = Math.min(1, (this.level - 1) / 30);

    const oppX =
      ringX >= 0
        ? THREE.MathUtils.clamp(ringX - 9.8, -9.2, -2.8)
        : THREE.MathUtils.clamp(ringX + 9.8, 2.8, 9.2);
    const altY = ringY > 11.5 ? 7.6 : 15.0;

    const theme = SKY_THEMES[this.themeIndex] ?? SKY_THEMES[0];
    const animalOpts = {
      biomeIndex: this.themeIndex,
      primaryHex: theme.obstaclePrimaryHex,
      emissiveHex: theme.obstacleEmissiveHex,
    };

    const baseScale = animal === 'elephant' ? 1.02 + diffBoost * 0.14 : 1.08 + diffBoost * 0.18;
    const slideAmp = animal !== 'elephant' && (segmentIdx >= 3 || this.level >= 3) ? 1.6 + diffBoost * 1.3 : 0;

    const mainObs = createRedObstacle(animal, oppX, ringY > 12 ? ringY - 1.2 : ringY + 0.8, z, this.textures, baseScale, {
      ...animalOpts,
      slideAmp,
      slideSpeed: 0.95 + diffBoost * 0.55,
      bobAmp: animal === 'elephant' ? 0.35 : 0.65 + diffBoost * 0.3,
    });
    this.scene.add(mainObs.group);
    this.obstacles.push(mainObs);

    // Add a second beast on higher segments/levels for thrilling slalom flying!
    if (segmentIdx >= 2 || this.level >= 2) {
      const secondAnimal = getObstacleAnimalForLevel(this.level, segmentIdx + 1);
      const secondX = THREE.MathUtils.clamp(ringX * 0.45 + (oppX > 0 ? -5.5 : 5.5), -10.5, 10.5);
      if (Math.hypot(secondX - ringX, altY - ringY) > 5.4) {
        const obs2 = createRedObstacle(secondAnimal, secondX, altY, z - 8, this.textures, 0.94 + diffBoost * 0.12, {
          ...animalOpts,
          bobAmp: 0.5,
        });
        this.scene.add(obs2.group);
        this.obstacles.push(obs2);
      }
    }
  }

  private recycleRingAhead(r: RingGateHandle): void {
    const newZ = this.furthestZ - this.ringSpacing;
    this.furthestZ = newZ;

    const newX = (Math.random() - 0.5) * 14.5;
    const newY = 7.0 + Math.random() * 9.0;
    const newNum = this.nextSpawnNumber++;

    // Vary every ring size dynamically (Tight, Compact, Standard, Wide, Giant)
    const sizeScale = RING_SIZE_PRESETS[Math.floor(Math.random() * RING_SIZE_PRESETS.length)];

    r.passed = false;
    r.passAnim = 0;
    r.index = newNum;
    r.baseX = newX;
    r.baseY = newY;
    r.swayAmpX = this.level >= 8 || newNum > 8 ? 1.15 : 0;
    r.swayAmpY = this.level >= 15 || newNum > 12 ? 0.6 : 0;
    r.group.position.set(newX, newY, newZ);
    r.setSizeScale(sizeScale);
    r.innerMat.opacity = 0.92;
    r.setLabel(newNum, this.nextRingColor());

    // Spawn next ISHWOR / RAJBANSHI letter in place of coins on the scheduled ring!
    const projectedRingNumber = this.totalRingsCleared + ACTIVE_RING_COUNT;
    const shouldSpawnLetter =
      !this.letterSpawnedOnCourse &&
      this.nameStage !== 'complete' &&
      projectedRingNumber >= this.nextLetterRingAt;

    if (shouldSpawnLetter) {
      this.spawnNextNameLetter(newX, newY, newZ + 18);
    } else {
      this.spawnCoinsLine(
        THREE.MathUtils.clamp(newX * 0.35, -7, 7),
        THREE.MathUtils.clamp(newY + (Math.random() - 0.5) * 3, 6.5, 16),
        newZ + 34,
        newX,
        newY,
        newZ + 11,
        3
      );
    }

    this.spawnObstaclePattern(this.segmentCounter++, newX, newY, newZ + this.ringSpacing * 0.5);
  }

  // --- Public API for React Shell ---

  public startGame(): void {
    this.startLevel(this.level);
  }

  public startLevel(levelNum: number): void {
    this.audio.unlock();
    this.resetCourse(levelNum, true);
    this.phase = 'playing';
    this.audio.setEngineState(true, 0.65);
    this.snapCameraImmediate();
    this.emitHud(true);
  }

  public nextLevel(): void {
    if (this.level < TOTAL_LEVELS) {
      this.startLevel(this.level + 1);
    } else {
      this.startLevel(1);
    }
  }

  public restartGame(): void {
    this.startLevel(this.level);
  }

  public setSensitivity(val: number): void {
    this.sensitivity = THREE.MathUtils.clamp(val, 0.6, 1.6);
  }

  public setTouchDragMode(mode: TouchDragMode): void {
    this.touchDragMode = mode;
  }

  public setDragControlEnabled(enabled: boolean): void {
    this.dragControlEnabled = enabled;
    this.trailEnabled = enabled;
    if (!enabled) {
      this.touchActive = false;
      this.touchPoints = [];
      this.mouseDragging = false;
      for (let i = 0; i < this.contrailPool.length; i++) {
        this.contrailPool[i].visible = false;
        this.contrailPool[i].userData.life = 0;
      }
    }
    this.emitHud(true);
  }

  public setOnLockedDragAttempt(cb: (() => void) | null): void {
    this.onLockedDragAttempt = cb;
  }

  public setAirplanePalette(hullHex: number, accentHex: number): void {
    this.airplane?.setPalette(hullHex, accentHex);
    this.contrailMat?.color.setHex(accentHex);
  }

  public resetLevelPlaneDesign(): void {
    const design = getAirplaneDesignForLevel(this.level);
    this.airplane?.setDesign(design);
    this.contrailMat?.color.setHex(design.accentHex);
    this.planeDesignName = design.displayName;
    this.emitHud(true);
  }

  public playPinchClickSound(): void {
    this.audio.unlock();
    this.audio.playPinchClick();
  }

  public triggerTurboBoostPump(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.turboCharge = Math.min(1, this.turboCharge + 0.24);
    this.fovSurge = Math.max(this.fovSurge, 4 + this.turboCharge * 7);
    this.audio.playTurboPumpChime(this.turboCharge);
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.setEngineState(false, 0);
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.unlock();
      this.audio.setEngineState(true, 0.65);
      this.lastTimestamp = performance.now();
      this.emitHud(true);
    }
  }

  public pauseIfPlaying(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.setEngineState(false, 0);
      this.emitHud(true);
    }
  }

  public cycleCameraMode(): void {
    this.audio.unlock();
    const idx = CAMERA_MODE_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODE_ORDER[(idx + 1) % CAMERA_MODE_ORDER.length];
    this.audio.playCameraSwitch();
    this.emitHud(true);
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    this.audio.unlock();
    this.cameraMode = mode;
    this.audio.playCameraSwitch();
    this.emitHud(true);
  }

  public cycleCameraZoom(): void {
    this.audio.unlock();
    const idx = CAMERA_ZOOM_ORDER.indexOf(this.cameraZoom);
    this.cameraZoom = CAMERA_ZOOM_ORDER[(idx + 1) % CAMERA_ZOOM_ORDER.length];
    this.audio.playCameraSwitch();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud(true);
  }

  public setHandSteeringTarget(normX: number, normY: number): void {
    if (this.phase !== 'playing') return;
    const span = 0.72 / Math.max(0.65, Math.min(1.6, this.sensitivity));
    const tx = THREE.MathUtils.clamp((normX - 0.5) / span + 0.5, 0, 1);
    const ty = THREE.MathUtils.clamp((normY - 0.5) / span + 0.5, 0, 1);
    this.targetX = THREE.MathUtils.lerp(FLIGHT_BOUNDS.minX, FLIGHT_BOUNDS.maxX, tx);
    this.targetY = THREE.MathUtils.lerp(FLIGHT_BOUNDS.maxY, FLIGHT_BOUNDS.minY, ty);
  }

  // --- Event Listeners ---

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: false });

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    if (this.renderer?.domElement) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('touchstart', this.handleTouchStart);
      canvas.removeEventListener('touchmove', this.handleTouchMove);
      canvas.removeEventListener('touchend', this.handleTouchEnd);
      canvas.removeEventListener('touchcancel', this.handleTouchEnd);
      canvas.removeEventListener('pointerdown', this.handlePointerDown);
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    this.maxPixelRatio = this.isSoftwareGl ? 1 : this.isMobile ? Math.min(nativeDpr, 1.5) : Math.min(nativeDpr, 2.0);
    this.currentPixelRatio = Math.min(this.currentPixelRatio, this.maxPixelRatio);
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'KeyC') this.cycleCameraMode();
    if (e.code === 'KeyM') this.toggleMute();
    if (e.code === 'KeyP') this.togglePause();
    if (
      e.code === 'KeyR' &&
      (this.phase === 'playing' || this.phase === 'gameover' || this.phase === 'won')
    ) {
      this.restartGame();
    }
    if (e.code === 'Enter' && this.phase === 'title') {
      this.startGame();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private getTouchMid(touches: TouchList): { x: number; y: number } {
    if (touches.length >= 2) {
      return {
        x: (touches[0].clientX + touches[1].clientX) * 0.5,
        y: (touches[0].clientY + touches[1].clientY) * 0.5,
      };
    }
    return { x: touches[0].clientX, y: touches[0].clientY };
  }

  private updateTouchPoints(touches: TouchList): void {
    const pts: TouchIndicatorPoint[] = [];
    for (let i = 0; i < Math.min(2, touches.length); i++) {
      pts.push({ x: touches[i].clientX, y: touches[i].clientY });
    }
    this.touchPoints = pts;
  }

  private notifyLockedDrag(): void {
    const now = performance.now();
    if (now - this.lastLockedToastTs > 1400) {
      this.lastLockedToastTs = now;
      this.onLockedDragAttempt?.();
    }
  }

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
    this.audio.unlock();
    if (!this.dragControlEnabled) {
      if (this.phase === 'playing') this.notifyLockedDrag();
      return;
    }
    if (e.touches.length >= 1) {
      const mid = this.getTouchMid(e.touches);
      this.touchActive = true;
      this.lastTouchMidX = mid.x;
      this.lastTouchMidY = mid.y;
      this.updateTouchPoints(e.touches);
      this.emitHud(true);
    }
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
    if (!this.dragControlEnabled) return;
    if (this.phase !== 'playing' || e.touches.length === 0) return;
    if (this.touchDragMode === 'two-finger' && e.touches.length < 2) {
      this.updateTouchPoints(e.touches);
      return;
    }

    const mid = this.getTouchMid(e.touches);
    if (!this.touchActive) {
      this.touchActive = true;
      this.lastTouchMidX = mid.x;
      this.lastTouchMidY = mid.y;
    }

    const dx = mid.x - this.lastTouchMidX;
    const dy = mid.y - this.lastTouchMidY;
    this.lastTouchMidX = mid.x;
    this.lastTouchMidY = mid.y;

    const scaleX = (24 / Math.max(250, window.innerWidth * 0.52)) * this.sensitivity;
    const scaleY = (16 / Math.max(250, window.innerHeight * 0.52)) * this.sensitivity;

    this.targetX = THREE.MathUtils.clamp(
      this.targetX + dx * scaleX,
      FLIGHT_BOUNDS.minX,
      FLIGHT_BOUNDS.maxX
    );
    this.targetY = THREE.MathUtils.clamp(
      this.targetY - dy * scaleY,
      FLIGHT_BOUNDS.minY,
      FLIGHT_BOUNDS.maxY
    );
    this.updateTouchPoints(e.touches);
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length >= 1) {
      const mid = this.getTouchMid(e.touches);
      this.lastTouchMidX = mid.x;
      this.lastTouchMidY = mid.y;
      this.updateTouchPoints(e.touches);
    } else {
      this.touchActive = false;
      this.touchPoints = [];
      this.emitHud(true);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    this.audio.unlock();
    if (!this.dragControlEnabled) {
      if (this.phase === 'playing') this.notifyLockedDrag();
      return;
    }
    this.mouseDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.dragControlEnabled || !this.mouseDragging || e.pointerType !== 'mouse' || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    const scaleX = (24 / Math.max(320, window.innerWidth * 0.55)) * this.sensitivity;
    const scaleY = (16 / Math.max(320, window.innerHeight * 0.55)) * this.sensitivity;

    this.targetX = THREE.MathUtils.clamp(
      this.targetX + dx * scaleX,
      FLIGHT_BOUNDS.minX,
      FLIGHT_BOUNDS.maxX
    );
    this.targetY = THREE.MathUtils.clamp(
      this.targetY - dy * scaleY,
      FLIGHT_BOUNDS.minY,
      FLIGHT_BOUNDS.maxY
    );
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.mouseDragging = false;
    }
  };

  // --- Particle Bursts ---

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
    gravity = -5
  ): void {
    if (this.particlePool.length === 0) return;
    for (let i = 0; i < count; i++) {
      const p = this.particlePool[this.particlePoolIdx % this.particlePool.length];
      this.particlePoolIdx++;
      p.active = true;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 1;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      const scale = 0.55 + Math.random() * 1.05;
      p.mesh.scale.setScalar(scale);

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.3) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.8);
      p.vel.set(
        Math.cos(angle) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 1.5,
        Math.sin(angle) * Math.cos(elev) * spd
      );
      p.rotSpeed.set(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8
      );
      p.maxLife = 0.85 + Math.random() * 0.4;
      p.life = p.maxLife;
      p.gravity = gravity;
    }
  }

  private spawnConfetti(): void {
    const palette = [0xfbbf24, 0x34d399, 0x38bdf8, 0xf43f5e, 0xffffff];
    palette.forEach((hex) => {
      this.spawnBurst(this.planeX, this.planeY + 1.5, this.planeZ - 4, hex, 7, 13, -3.5);
    });
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      p.mesh.rotation.z += p.rotSpeed.z * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mat.opacity = ratio;
      p.mesh.scale.setScalar(0.3 + ratio * 0.88);
    }

    // Only emit luminous wingtip & tail trail when toggled ON with 10 fingers!
    if (this.trailEnabled && this.phase === 'playing') {
      this.contrailTimer -= dt;
      if (this.contrailTimer <= 0) {
        this.contrailTimer = this.isMobile ? 0.065 : 0.04;
        [-2.95, 0, 2.95].forEach((offsetX) => {
          const puff = this.contrailPool[this.contrailIdx % this.contrailPool.length];
          this.contrailIdx++;
          puff.visible = true;
          _tmpVec.set(offsetX, offsetX === 0 ? 0.02 : 0.1, offsetX === 0 ? 2.15 : 0.35).applyQuaternion(this.airplane.group.quaternion);
          puff.position.set(
            this.planeX + _tmpVec.x,
            this.planeY + _tmpVec.y,
            this.planeZ + _tmpVec.z
          );
          puff.scale.setScalar(offsetX === 0 ? 0.72 : 0.48);
          puff.userData.life = 0.82;
        });
      }
    }

    for (let i = 0; i < this.contrailPool.length; i++) {
      const puff = this.contrailPool[i];
      if (!puff.visible) continue;
      puff.userData.life -= dt;
      if (puff.userData.life <= 0) {
        puff.visible = false;
      } else {
        puff.scale.setScalar(0.45 + (0.82 - puff.userData.life) * 1.15);
      }
    }
  }

  private triggerLightningStrike(): void {
    this.lightningFlash = 1.0;
    const side = Math.random() > 0.5 ? 1 : -1;
    this.lightningBolt.group.position.set(
      this.planeX + side * (16 + Math.random() * 24),
      22,
      this.planeZ - (70 + Math.random() * 55)
    );
    this.lightningBolt.group.rotation.z = (Math.random() - 0.5) * 0.25;
    this.lightningBolt.group.scale.setScalar(0.85 + Math.random() * 0.55);
    this.lightningBolt.group.visible = true;
    this.lightningBolt.mat.opacity = 1.0;
    this.audio.playLightningThunder();
  }

  private triggerNameCloudburst(): void {
    this.cloudburstTimer = 6.5;
    this.weatherMode = 'storm';
    this.targetRainIntensity = 1.0;
    this.triggerLightningStrike();
  }

  private updateDynamicWeather(dt: number): void {
    // Cloudburst countdown (triggered right when ISHWOR or RAJBANSHI finishes!)
    if (this.cloudburstTimer > 0) {
      this.cloudburstTimer = Math.max(0, this.cloudburstTimer - dt);
      this.weatherMode = 'storm';
      this.targetRainIntensity = 1.0;
    } else if (this.phase === 'playing' || this.phase === 'title') {
      // Stormy Dawn biome stays rainy/stormy; other biomes cycle dynamically Clear → Rain → Storm!
      if (this.themeIndex === 3) {
        this.weatherMode = 'storm';
        this.targetRainIntensity = 0.85;
      } else {
        this.weatherCycleTimer -= dt;
        if (this.weatherCycleTimer <= 0) {
          if (this.weatherMode === 'clear') {
            this.weatherMode = 'rain';
            this.targetRainIntensity = 0.55;
            this.weatherCycleTimer = 14 + Math.random() * 8;
          } else if (this.weatherMode === 'rain') {
            this.weatherMode = 'storm';
            this.targetRainIntensity = 0.92;
            this.weatherCycleTimer = 12 + Math.random() * 8;
            this.lightningTimer = 1.8;
          } else {
            this.weatherMode = 'clear';
            this.targetRainIntensity = 0.0;
            this.weatherCycleTimer = 16 + Math.random() * 10;
          }
        }
      }
    }

    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, this.targetRainIntensity, 1.8, dt);
    this.audio.setRainIntensity(this.rainIntensity);

    // Update 3D falling diagonal rain streaks around the airplane
    if (this.rainIntensity > 0.02) {
      this.rainLines.visible = true;
      this.rainMat.opacity = Math.min(0.72, this.rainIntensity * 0.68);
      const rPos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const fallSpeed = 48 + this.rainIntensity * 30;
      const windX = -10 * this.rainIntensity;
      for (let i = 0; i < rPos.count; i += 2) {
        let x0 = rPos.getX(i) + windX * dt;
        let y0 = rPos.getY(i) - fallSpeed * dt;
        let z0 = rPos.getZ(i);
        if (y0 < 0 || z0 > this.planeZ + 22 || Math.abs(x0 - this.planeX) > 38) {
          x0 = this.planeX + (Math.random() - 0.5) * 64;
          y0 = 26 + Math.random() * 14;
          z0 = this.planeZ - Math.random() * 108 + 16;
        }
        const dropLen = 1.9 + this.rainIntensity * 1.8;
        rPos.setXYZ(i, x0, y0, z0);
        rPos.setXYZ(i + 1, x0 - 0.28, y0 - dropLen, z0 + 0.35);
      }
      rPos.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Periodic lightning flashes & thunder during storm / cloudburst
    if (this.weatherMode === 'storm' && this.phase === 'playing') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.triggerLightningStrike();
        this.lightningTimer = this.cloudburstTimer > 0 ? 1.8 + Math.random() * 1.5 : 4.2 + Math.random() * 5.0;
      }
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      const boost = Math.pow(this.lightningFlash, 1.5);
      this.keyLight.intensity = this.baseKeyIntensity + boost * 4.2;
      this.hemiLight.intensity = this.baseHemiIntensity + boost * 2.2;
      this.lightningBolt.mat.opacity = Math.min(1, boost * 1.25);
      if (this.lightningFlash <= 0.02) {
        this.lightningBolt.group.visible = false;
      }
    } else {
      this.keyLight.intensity = THREE.MathUtils.damp(
        this.keyLight.intensity,
        this.baseKeyIntensity * (1 - this.rainIntensity * 0.22),
        3,
        dt
      );
      this.hemiLight.intensity = THREE.MathUtils.damp(
        this.hemiLight.intensity,
        this.baseHemiIntensity * (1 - this.rainIntensity * 0.16),
        3,
        dt
      );
    }
  }

  // --- World Recycling ---

  private updateWorldProps(dt: number): void {
    this.skyDome.position.set(this.planeX, 10, this.planeZ);
    this.keyLight.position.set(this.planeX + 36, 62, this.planeZ + 30);
    this.keyLight.target.position.set(this.planeX, 8, this.planeZ - 14);
    this.fillLight.position.set(this.planeX - 34, 18, this.planeZ + 22);

    // Subtle flowing river surface wave animation + Fresnel sky reflection shader clock
    if (this.textures?.waterBumpMap) {
      this.textures.waterBumpMap.offset.y = (this.textures.waterBumpMap.offset.y + dt * 0.22) % 1;
      this.textures.waterBumpMap.offset.x = Math.sin(this.worldTime * 0.35) * 0.04;
    }

    const flashMix = this.lightningFlash > 0 ? Math.min(1, Math.pow(this.lightningFlash, 1.4)) : 0;
    for (let i = 0; i < this.terrainTiles.length; i++) {
      const tile = this.terrainTiles[i];
      const wUniforms = tile.userData.waterUniforms as
        | { uTime: { value: number }; uSkyReflect: { value: THREE.Color } }
        | undefined;
      if (wUniforms) {
        wUniforms.uTime.value = this.worldTime;
        wUniforms.uSkyReflect.value.setHex(this.waterSkyReflectHex);
        if (flashMix > 0.01) {
          _treeTint.setHex(0xe0f2fe);
          wUniforms.uSkyReflect.value.lerp(_treeTint, flashMix * 0.78);
        }
      }
      if (tile.position.z - this.planeZ > this.tileLength * 1.15) {
        let minZ = Infinity;
        for (let j = 0; j < this.terrainTiles.length; j++) {
          minZ = Math.min(minZ, this.terrainTiles[j].position.z);
        }
        tile.position.z = minZ - this.tileLength;
      }
    }

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      if (c.position.z - this.planeZ > 55) {
        c.position.z -= this.clouds.length * 22;
        const side = Math.random() > 0.5 ? 1 : -1;
        c.position.x = side * (19 + Math.random() * 34);
      }
    }

    // Animate flapping flying bird flocks in the sky background
    const activeTheme = SKY_THEMES[this.themeIndex] ?? SKY_THEMES[0];
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      const flapAngle =
        Math.sin(this.worldTime * activeTheme.birdFlapSpeed * b.flapSpeedMult + b.flapPhase) * 0.62;
      b.leftWing.rotation.z = flapAngle;
      b.rightWing.rotation.z = -flapAngle;

      b.group.position.z -= b.driftSpeed * dt;
      b.group.position.x =
        b.baseX + Math.sin(this.worldTime * 0.55 + b.swayPhase) * b.swayAmp;
      b.group.position.y =
        b.baseY + Math.cos(this.worldTime * 0.8 + b.swayPhase) * 0.9;
      b.group.rotation.z = -Math.cos(this.worldTime * 0.55 + b.swayPhase) * 0.14;

      if (b.group.position.z > this.planeZ + 28) {
        b.group.position.z = this.planeZ - 145 - (i % 6) * 14;
        const flockSide = i % 2 === 0 ? -1 : 1;
        b.baseX = flockSide * (8 + Math.random() * 26);
        b.baseY = 12 + Math.random() * 14;
      } else if (b.group.position.z < this.planeZ - 210) {
        b.group.position.z = this.planeZ - 35 - Math.random() * 45;
      }
    }

    const pos = this.speedLines.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 2) {
      const z = pos.getZ(i);
      if (z > this.planeZ + 18) {
        const lx = this.planeX + (Math.random() - 0.5) * 44;
        const ly = THREE.MathUtils.clamp(this.planeY + (Math.random() - 0.5) * 20, 2, 26);
        const lz = this.planeZ - 95 - Math.random() * 50;
        const len = 3.5 + Math.random() * 5.0;
        pos.setXYZ(i, lx, ly, lz);
        pos.setXYZ(i + 1, lx, ly, lz - len);
      }
    }
    pos.needsUpdate = true;

    this.airplane.propellerGroup.rotation.z += dt * (this.phase === 'gameover' ? 4 : 44);

    const nextRing = this.getNextRing();
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.passed) {
        r.passAnim = Math.min(1, r.passAnim + dt * 2.5);
        r.group.scale.setScalar(r.sizeScale * (1 + r.passAnim * 0.45));
        r.outerMat.emissiveIntensity = 1.1 * (1 - r.passAnim * 0.65);
        r.innerMat.opacity = Math.max(0.12, 0.92 * (1 - r.passAnim * 0.85));
        if (r.passAnim >= 0.85 || r.group.position.z > this.planeZ + 14) {
          this.recycleRingAhead(r);
        }
      } else {
        if (r.swayAmpX > 0) {
          r.group.position.x = r.baseX + Math.sin(this.worldTime * 0.9 + r.swayPhase) * r.swayAmpX;
        }
        if (r.swayAmpY > 0) {
          r.group.position.y = r.baseY + Math.sin(this.worldTime * 1.1 + r.swayPhase) * r.swayAmpY;
        }
        const isNext = r === nextRing;
        r.outerMat.emissiveIntensity = isNext ? 0.88 + Math.sin(this.worldTime * 5) * 0.25 : 0.3;
        r.innerMat.emissiveIntensity = isNext ? 1.15 : 0.55;
        const targetScale = r.sizeScale * (isNext ? 1.04 + Math.sin(this.worldTime * 4) * 0.03 : 1.0);
        r.group.scale.setScalar(THREE.MathUtils.damp(r.group.scale.x, targetScale, 8, dt));
      }
      r.badgeMesh.rotation.y = Math.sin(this.worldTime * 0.8 + i) * 0.1;
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.collected || c.group.position.z > this.planeZ + 16) {
        this.scene.remove(c.group);
        c.dispose();
        this.coins.splice(i, 1);
        continue;
      }
      c.group.rotation.y = this.worldTime * 2.8 + c.spinOffset;
      c.group.position.y = c.baseY + Math.sin(this.worldTime * 2.4 + c.bobPhase) * 0.35;
    }

    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      if (l.collected || l.group.position.z > this.planeZ + 16) {
        const missed = !l.collected;
        this.scene.remove(l.group);
        l.dispose();
        this.letters.splice(i, 1);
        this.letterSpawnedOnCourse = false;
        // If player missed the letter, re-queue it quickly so they never get stuck!
        if (missed && this.nameStage !== 'complete') {
          this.nextLetterRingAt = Math.min(this.nextLetterRingAt, this.totalRingsCleared + 2);
        }
        continue;
      }
      l.group.position.y = l.baseY + Math.sin(this.worldTime * 2.6 + l.bobPhase) * 0.45;
      l.haloMesh.rotation.z = this.worldTime * 2.2 + l.bobPhase;
      l.group.rotation.y = Math.sin(this.worldTime * 1.4 + l.bobPhase) * 0.22;
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.group.position.z > this.planeZ + 28) {
        this.scene.remove(o.group);
        o.dispose();
        this.obstacles.splice(i, 1);
        continue;
      }
      // Full articulated living animal animations (striding legs, roaring head & jaw, chest breathing, ears, trunk, tail)
      const phase = this.worldTime * (o.kind === 'elephant' ? 3.2 : 5.4) + o.bobPhase;
      const distToPlane = this.planeZ - o.group.position.z;
      const isClose = distToPlane > 6 && distToPlane < 56 && this.phase === 'playing';

      // Trigger realistic animal roar / trumpet once as the player approaches closely
      if (isClose && !o.roarPlayed && distToPlane < 44) {
        const nowMs = performance.now();
        if (nowMs - this.lastAnimalRoarTs > 1800) {
          o.roarPlayed = true;
          this.lastAnimalRoarTs = nowMs;
          if (o.kind === 'tiger') this.audio.playTigerRoar();
          else if (o.kind === 'lion') this.audio.playLionRoar();
          else this.audio.playElephantTrumpet();
        }
      }

      // 1. Diagonal striding/running/stomping leg gait
      if (o.limbs.length === 4) {
        const strideAmp = o.kind === 'elephant' ? 0.24 : 0.42;
        const swing = Math.sin(phase) * strideAmp;
        o.limbs[0].rotation.x = swing;       // Front-left
        o.limbs[1].rotation.x = -swing;      // Front-right
        o.limbs[2].rotation.x = -swing;      // Back-left
        o.limbs[3].rotation.x = swing;       // Back-right
      }

      // 2. Subtle breathing / muscular stride bounce on body pivot
      if (o.bodyPivot) {
        const bounceAmp = o.kind === 'elephant' ? 0.08 : 0.14;
        o.bodyPivot.position.y = Math.abs(Math.sin(phase)) * bounceAmp;
        o.bodyPivot.rotation.x = Math.sin(phase * 0.5) * 0.035;
      }

      // 3. Species-specific vivid head/jaw/ear/trunk/tail performance
      if (o.kind === 'elephant') {
        const flap = Math.sin(this.worldTime * 3.8 + o.bobPhase) * (isClose ? 0.48 : 0.28);
        if (o.animPartA) o.animPartA.rotation.y = flap;
        if (o.animPartB) o.animPartB.rotation.y = -flap;
        if (o.headPivot) {
          o.headPivot.rotation.x = Math.sin(this.worldTime * 2.2 + o.bobPhase) * 0.08 - (isClose ? 0.14 : 0);
          o.headPivot.rotation.y = Math.sin(this.worldTime * 1.4 + o.bobPhase) * 0.12;
        }
        if (o.trunkPivot) {
          // Lift and curl trunk dramatically when trumpeting near the plane!
          const lift = isClose
            ? -0.78 + Math.sin(this.worldTime * 6.5 + o.bobPhase) * 0.18
            : -0.18 + Math.sin(this.worldTime * 2.6 + o.bobPhase) * 0.22;
          o.trunkPivot.rotation.x = THREE.MathUtils.damp(o.trunkPivot.rotation.x, lift, 6, dt);
        }
      } else {
        // Tiger & Lion roaring head nod + opening fanged jaw + sweeping tail
        if (o.headPivot) {
          o.headPivot.rotation.x = Math.sin(this.worldTime * 2.8 + o.bobPhase) * 0.07 - (isClose ? 0.1 : 0);
          o.headPivot.rotation.y = Math.sin(this.worldTime * 1.8 + o.bobPhase) * 0.14;
        }
        if (o.jawPivot) {
          const roarTarget = isClose ? 0.42 + Math.sin(this.worldTime * 10 + o.bobPhase) * 0.12 : 0.05;
          o.jawPivot.rotation.x = THREE.MathUtils.damp(o.jawPivot.rotation.x, roarTarget, 8, dt);
        }
        if (o.animPartA) {
          o.animPartA.rotation.y = Math.sin(this.worldTime * 4.8 + o.bobPhase) * 0.48;
        }
      }

      if (o.slideAmp > 0) {
        o.group.position.x =
          o.baseX + Math.sin(this.worldTime * o.slideSpeed + o.bobPhase) * o.slideAmp;
      }
      if (o.bobAmp > 0) {
        o.group.position.y = o.baseY + Math.sin(this.worldTime * 1.4 + o.bobPhase) * o.bobAmp;
      }
    }
  }

  private getNextRing(): RingGateHandle | null {
    let best: RingGateHandle | null = null;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.passed) continue;
      if (!best || r.group.position.z > best.group.position.z) {
        best = r;
      }
    }
    return best;
  }

  // --- Gameplay Simulation ---

  private updatePlaying(dt: number): void {
    this.elapsedSec += dt;
    this.audio.tickAmbience(dt);

    if (this.themeToastTimer > 0) {
      this.themeToastTimer = Math.max(0, this.themeToastTimer - dt);
      if (this.themeToastTimer === 0) {
        this.themeToast = null;
      }
    }

    if (this.nameBannerTimer > 0) {
      this.nameBannerTimer = Math.max(0, this.nameBannerTimer - dt);
      if (this.nameBannerTimer === 0) {
        this.nameBanner = null;
        this.emitHud(true);
      }
    }

    const keySpeedX = 16.5 * this.sensitivity;
    const keySpeedY = 12.5 * this.sensitivity;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) {
      this.targetX = THREE.MathUtils.clamp(
        this.targetX - keySpeedX * dt,
        FLIGHT_BOUNDS.minX,
        FLIGHT_BOUNDS.maxX
      );
    }
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) {
      this.targetX = THREE.MathUtils.clamp(
        this.targetX + keySpeedX * dt,
        FLIGHT_BOUNDS.minX,
        FLIGHT_BOUNDS.maxX
      );
    }
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) {
      this.targetY = THREE.MathUtils.clamp(
        this.targetY + keySpeedY * dt,
        FLIGHT_BOUNDS.minY,
        FLIGHT_BOUNDS.maxY
      );
    }
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) {
      this.targetY = THREE.MathUtils.clamp(
        this.targetY - keySpeedY * dt,
        FLIGHT_BOUNDS.minY,
        FLIGHT_BOUNDS.maxY
      );
    }

    // Keyboard turbo helper (Space / Shift)
    if (this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) {
      this.turboCharge = Math.min(1, this.turboCharge + dt * 1.15);
    } else {
      this.turboCharge = Math.max(0, this.turboCharge - dt * 0.28);
    }
    this.turboSpeedBonus = THREE.MathUtils.damp(this.turboSpeedBonus, this.turboCharge * 26, 5.5, dt);

    const baseSpeed = Math.min(48, 28 + (this.level - 1) * 0.34 + Math.min(4, this.levelRingsCleared * 0.05));
    const desiredSpeed = Math.min(76, baseSpeed + this.turboSpeedBonus);
    this.forwardSpeed = THREE.MathUtils.damp(this.forwardSpeed, desiredSpeed, this.turboCharge > 0.05 ? 4.2 : 2.2, dt);
    if (this.turboCharge > 0.12) {
      this.fovSurge = Math.max(this.fovSurge, this.turboCharge * 9.5);
    }

    const prevX = this.planeX;
    const prevY = this.planeY;
    this.prevPlaneZ = this.planeZ;

    this.planeX = THREE.MathUtils.damp(this.planeX, this.targetX, 9.5, dt);
    this.planeY = THREE.MathUtils.damp(this.planeY, this.targetY, 9.5, dt);
    this.planeZ -= this.forwardSpeed * dt;

    this.velX = (this.planeX - prevX) / Math.max(dt, 0.0001);
    this.velY = (this.planeY - prevY) / Math.max(dt, 0.0001);

    const targetRoll = THREE.MathUtils.clamp(-this.velX * 0.055, -0.78, 0.78);
    const targetPitch = THREE.MathUtils.clamp(this.velY * 0.042, -0.45, 0.45);
    this.rollAngle = THREE.MathUtils.damp(this.rollAngle, targetRoll, 9, dt);
    this.pitchAngle = THREE.MathUtils.damp(this.pitchAngle, targetPitch, 9, dt);

    this.airplane.group.position.set(this.planeX, this.planeY, this.planeZ);
    this.airplane.group.rotation.set(this.pitchAngle, 0, this.rollAngle, 'YXZ');

    const maneuverLoad = Math.min(1, Math.hypot(this.velX, this.velY) / 18);
    this.audio.setEngineState(
      true,
      0.45 + Math.min(0.4, (this.level / TOTAL_LEVELS) * 0.4) + maneuverLoad * 0.25 + this.turboCharge * 0.85
    );

    // Coin collection
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.collected) continue;
      const dist = Math.hypot(
        this.planeX - c.group.position.x,
        this.planeY - c.group.position.y,
        this.planeZ - c.group.position.z
      );
      if (dist < 2.65) {
        c.collected = true;
        this.coinsCollected += 1;
        this.saveRecords();
        this.spawnBurst(c.group.position.x, c.group.position.y, c.group.position.z, 0xfef08a, 9, 8, -2);
        this.audio.playCoinCollect();
        this.emitHud(true);
      }
    }

    // Collectible Name Letter pickup check (ISHWOR -> RAJBANSHI)
    for (let i = 0; i < this.letters.length; i++) {
      const l = this.letters[i];
      if (l.collected) continue;
      const dist = Math.hypot(
        this.planeX - l.group.position.x,
        this.planeY - l.group.position.y,
        this.planeZ - l.group.position.z
      );
      if (dist < 3.45) {
        l.collected = true;
        this.letterSpawnedOnCourse = false;
        const step =
          this.nameStage === 'first'
            ? this.nameFirstCollected
            : NAME_FIRST_WORD.length + this.nameLastCollected;

        this.spawnBurst(
          l.group.position.x,
          l.group.position.y,
          l.group.position.z,
          this.nameStage === 'last' ? 0x34d399 : 0xfbbf24,
          16,
          12,
          -2.5
        );
        this.audio.playLetterCollect(step);

        if (this.nameStage === 'first') {
          this.nameFirstCollected += 1;
          if (this.nameFirstCollected >= NAME_FIRST_WORD.length) {
            this.nameStage = 'last';
            this.nameBanner = `Congratulations! ${NAME_FIRST_WORD} Complete! Next: ${NAME_LAST_WORD}`;
            this.nameBannerTimer = 4.6;
            this.audio.playVictory();
            this.spawnConfetti();
            // Trigger dramatic rolling rain & lightning cloudburst upon completing name!
            this.triggerNameCloudburst();
          } else {
            this.themeToast = `Collected Letter "${l.letter}"! (${this.nameFirstCollected}/${NAME_FIRST_WORD.length})`;
            this.themeToastTimer = 2.0;
          }
          this.nextLetterRingAt = this.totalRingsCleared + NAME_LETTER_RING_INTERVAL;
        } else if (this.nameStage === 'last') {
          this.nameLastCollected += 1;
          if (this.nameLastCollected >= NAME_LAST_WORD.length) {
            this.nameStage = 'complete';
            this.nameBanner = `Congratulations! ${NAME_FIRST_WORD} ${NAME_LAST_WORD} Complete!`;
            this.nameBannerTimer = 5.8;
            this.audio.playVictory();
            this.spawnConfetti();
            // Trigger grand celebratory storm cloudburst!
            this.triggerNameCloudburst();
          } else {
            this.themeToast = `Collected Letter "${l.letter}"! (${this.nameLastCollected}/${NAME_LAST_WORD.length})`;
            this.themeToastTimer = 2.0;
            this.nextLetterRingAt = this.totalRingsCleared + NAME_LETTER_RING_INTERVAL;
          }
        }
        this.emitHud(true);
      }
    }

    // Ring pass check against current level's target (10 * level, up to 500!)
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.passed) continue;

      const rz = r.group.position.z;
      const crossedPlane = this.prevPlaneZ >= rz - 0.8 && this.planeZ <= rz + 0.8;
      if (crossedPlane) {
        const dx = this.planeX - r.group.position.x;
        const dy = this.planeY - r.group.position.y;
        const radial = Math.hypot(dx, dy);
        // Variable pass-through radius matched strictly to each ring's size!
        if (radial <= RING_RADIUS * r.sizeScale + RING_HIT_MARGIN) {
          r.passed = true;
          this.levelRingsCleared += 1;
          this.totalRingsCleared += 1;

          r.outerMat.color.setHex(0x10b981);
          r.outerMat.emissive.setHex(0x059669);
          r.innerMat.color.setHex(0x6ee7b7);
          r.innerMat.emissive.setHex(0x10b981);

          this.fovSurge = 6.5;
          this.spawnBurst(r.group.position.x, r.group.position.y, rz, 0xfbbf24, 14, 12, -3);
          this.audio.playRingPass((this.levelRingsCleared % 15) + 1);

          if (this.levelRingsCleared >= this.levelTargetRings) {
            this.handleLevelCompleted();
            return;
          }

          this.emitHud(true);
        }
      } else if (rz > this.planeZ + 12) {
        this.recycleRingAhead(r);
      }
    }

    // 3D Wild Animal obstacle collision check (Tiger, Lion, Elephant)
    const pHalfX = 1.55;
    const pHalfY = 0.62;
    const pHalfZ = 1.4;

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const ox = o.group.position.x;
      const oy = o.group.position.y;
      const oz = o.group.position.z;

      if (Math.abs(oz - this.planeZ) > o.halfDepth + pHalfZ + 0.5) continue;

      const hit =
        Math.abs(this.planeX - ox) < o.halfWidth + pHalfX &&
        Math.abs(this.planeY - oy) < o.halfHeight + pHalfY &&
        Math.abs(this.planeZ - oz) < o.halfDepth + pHalfZ;

      if (hit) {
        this.triggerGameOver();
        return;
      }
    }
  }

  private handleLevelCompleted(): void {
    this.saveRecords();
    if (this.level >= TOTAL_LEVELS) {
      this.phase = 'won';
      this.audio.setEngineState(true, 0.35);
      this.audio.playVictory();
      this.spawnConfetti();
    } else {
      if (this.level + 1 > this.highestUnlockedLevel) {
        this.highestUnlockedLevel = this.level + 1;
        this.saveRecords();
      }
      this.phase = 'levelcomplete';
      this.audio.setEngineState(true, 0.35);
      this.audio.playLevelComplete();
      this.spawnConfetti();
    }
    this.emitHud(true);
  }

  private triggerGameOver(): void {
    this.phase = 'gameover';
    this.crashReason = 'obstacle';
    this.saveRecords();
    this.shakeTime = 0.55;
    this.shakeStrength = 1.15;
    this.audio.setEngineState(false, 0);
    this.audio.playCrash();
    this.spawnBurst(this.planeX, this.planeY, this.planeZ, 0xef4444, 24, 15, -7);
    this.spawnBurst(this.planeX, this.planeY, this.planeZ, 0xf97316, 16, 12, -5);
    this.spawnBurst(this.planeX, this.planeY, this.planeZ, 0x334155, 14, 9, 2);
    this.emitHud(true);
  }

  // --- Camera Rig ---

  private getZoomFactor(): number {
    if (this.cameraZoom === 'close') return 0.78;
    if (this.cameraZoom === 'far') return 1.28;
    return 1.0;
  }

  private computeDesiredCamera(): void {
    const zf = this.getZoomFactor();

    if (this.phase === 'won' || this.phase === 'levelcomplete') {
      const r = 13.5 * zf;
      _camTargetPos.set(
        this.planeX + Math.sin(this.victoryOrbitAngle) * r,
        this.planeY + 4.2,
        this.planeZ + Math.cos(this.victoryOrbitAngle) * r
      );
      _camTargetLook.set(this.planeX, this.planeY + 0.5, this.planeZ);
      return;
    }

    if (this.cameraMode === 'cockpit') {
      _camTargetPos.set(
        this.planeX,
        this.planeY + 0.85,
        this.planeZ - 0.55 - (zf < 1 ? 0.55 : zf > 1 ? -1.4 : 0)
      );
      _camTargetLook.set(
        this.planeX + this.velX * 0.16,
        this.planeY + 0.45 + this.velY * 0.12,
        this.planeZ - 42
      );
    } else if (this.cameraMode === 'top') {
      _camTargetPos.set(this.planeX * 0.55, this.planeY + 24 * zf, this.planeZ + 12 * zf);
      _camTargetLook.set(this.planeX * 0.55, this.planeY - 1, this.planeZ - 14);
    } else if (this.cameraMode === 'side') {
      _camTargetPos.set(this.planeX + 16.5 * zf, this.planeY + 3.2, this.planeZ + 4.5);
      _camTargetLook.set(this.planeX, this.planeY, this.planeZ - 8);
    } else {
      _camTargetPos.set(
        this.planeX * 0.88,
        this.planeY + 3.4 * zf,
        this.planeZ + 11.8 * zf
      );
      _camTargetLook.set(this.planeX * 0.94, this.planeY + 0.65, this.planeZ - 26);
    }
  }

  private snapCameraImmediate(): void {
    this.computeDesiredCamera();
    this.camera.position.copy(_camTargetPos);
    this.camera.lookAt(_camTargetLook);
  }

  private updateCamera(dt: number): void {
    this.computeDesiredCamera();

    const lambda = this.cameraMode === 'cockpit' ? 18 : 7.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, lambda, dt);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amt = this.shakeStrength * (this.shakeTime / 0.55);
      this.camera.position.x += (Math.random() - 0.5) * amt;
      this.camera.position.y += (Math.random() - 0.5) * amt;
    }

    this.camera.lookAt(_camTargetLook);

    if (this.phase === 'playing' && (this.cameraMode === 'chase' || this.cameraMode === 'cockpit')) {
      this.camera.rotation.z += this.rollAngle * (this.cameraMode === 'cockpit' ? 0.35 : 0.14);
    }

    this.fovSurge = THREE.MathUtils.damp(this.fovSurge, 0, 3.2, dt);
    const baseFov = this.cameraMode === 'cockpit' ? 70 : this.cameraMode === 'top' ? 58 : 62;
    const nextFov = baseFov + this.fovSurge;
    if (Math.abs(this.camera.fov - nextFov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  // --- Main Loop ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private applyDynamicResolution(): void {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.renderer.setSize(width, height, false);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawMs = now - this.lastTimestamp;
    const rawDt = rawMs / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Automatic Dynamic Resolution Scaling (DRS):
    // Smoothly adapts render pixelRatio to device GPU capacity & 4K load for lag-free flight
    if (!this.isSoftwareGl && rawMs > 0 && rawMs < 200) {
      this.avgFrameMs = this.avgFrameMs * 0.9 + rawMs * 0.1;
      if (now >= this.drsCooldownUntil) {
        const downThreshold = this.isMobile ? 26 : 21; // <38 FPS mobile / <48 FPS desktop
        const upThreshold = this.isMobile ? 16.5 : 14.5; // solid headroom
        if (this.avgFrameMs > downThreshold && this.currentPixelRatio > this.minPixelRatio + 0.01) {
          this.slowFrameAccum += rawMs;
          this.fastFrameAccum = 0;
          if (this.slowFrameAccum > 900) {
            this.currentPixelRatio = Math.max(
              this.minPixelRatio,
              Math.round((this.currentPixelRatio - 0.12) * 100) / 100
            );
            this.applyDynamicResolution();
            this.slowFrameAccum = 0;
            this.drsCooldownUntil = now + 1000;
          }
        } else if (this.avgFrameMs < upThreshold && this.currentPixelRatio < this.maxPixelRatio - 0.01) {
          this.fastFrameAccum += rawMs;
          this.slowFrameAccum = 0;
          if (this.fastFrameAccum > 2400) {
            this.currentPixelRatio = Math.min(
              this.maxPixelRatio,
              Math.round((this.currentPixelRatio + 0.1) * 100) / 100
            );
            this.applyDynamicResolution();
            this.fastFrameAccum = 0;
            this.drsCooldownUntil = now + 1400;
          }
        } else {
          this.slowFrameAccum = Math.max(0, this.slowFrameAccum - rawMs * 0.5);
          this.fastFrameAccum = 0;
        }
      }
    }

    if (this.phase !== 'paused') {
      this.worldTime += dt;

      if (this.phase === 'title') {
        this.planeZ -= 14 * dt;
        this.planeX = Math.sin(this.worldTime * 0.45) * 4.2;
        this.planeY = 11.4 + Math.cos(this.worldTime * 0.65) * 1.1;
        this.rollAngle = -Math.cos(this.worldTime * 0.45) * 0.22;
        this.pitchAngle = -Math.sin(this.worldTime * 0.65) * 0.08;
        this.airplane.group.position.set(this.planeX, this.planeY, this.planeZ);
        this.airplane.group.rotation.set(this.pitchAngle, 0, this.rollAngle, 'YXZ');

        for (let i = 0; i < this.rings.length; i++) {
          const r = this.rings[i];
          if (r.group.position.z > this.planeZ + 22) {
            this.recycleRingAhead(r);
          }
        }
      } else if (this.phase === 'playing') {
        this.updatePlaying(dt);
      } else if (this.phase === 'won' || this.phase === 'levelcomplete') {
        this.victoryOrbitAngle += dt * 0.7;
        this.planeZ -= 12 * dt;
        this.planeY = THREE.MathUtils.damp(this.planeY, 12.2, 2, dt);
        this.rollAngle = THREE.MathUtils.damp(
          this.rollAngle,
          Math.sin(this.worldTime * 1.2) * 0.14,
          3,
          dt
        );
        this.airplane.group.position.set(this.planeX, this.planeY, this.planeZ);
        this.airplane.group.rotation.set(0.05, 0, this.rollAngle, 'YXZ');
      } else if (this.phase === 'gameover') {
        this.airplane.group.rotation.z += dt * 1.6;
        this.airplane.group.rotation.x += dt * 0.6;
        this.airplane.group.position.y = Math.max(-8, this.airplane.group.position.y - dt * 5.2);
      }

      this.updateWorldProps(dt);
      this.updateDynamicWeather(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudEmit > 110) {
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  };

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 95) return;
    this.lastHudEmit = now;

    const nextRing = this.getNextRing();
    const nextRingDistM = nextRing ? Math.max(0, Math.round(this.planeZ - nextRing.group.position.z)) : 0;

    const currentTheme = SKY_THEMES[this.themeIndex] ?? SKY_THEMES[0];
    const weatherLabel =
      this.cloudburstTimer > 0
        ? 'Cloudburst'
        : this.weatherMode === 'storm'
        ? 'Storm & Lightning'
        : this.weatherMode === 'rain'
        ? 'Rain'
        : 'Clear Sky';
    this.onHudUpdate({
      phase: this.phase,
      level: this.level,
      levelName: getLevelName(this.level),
      totalLevels: TOTAL_LEVELS,
      levelRingsCleared: this.levelRingsCleared,
      levelTargetRings: this.levelTargetRings,
      totalRingsCleared: this.totalRingsCleared,
      highestUnlockedLevel: this.highestUnlockedLevel,
      coinsCollected: this.coinsCollected,
      bestCoins: this.bestCoins,
      elapsedSec: this.elapsedSec,
      speedKmh: Math.round(this.forwardSpeed * 6.5),
      turboCharge: this.turboCharge,
      altitudeM: Math.round(this.planeY * 45),
      themeIndex: this.themeIndex,
      themeName: currentTheme.name,
      atmosphereMood: this.atmosphereMood,
      weatherLabel,
      soundLabel: currentTheme.soundLabel,
      obstacleLabel: getAnimalMixLabelForLevel(this.level),
      birdSpeciesName: currentTheme.birdSpeciesName,
      planeDesignName: this.planeDesignName,
      themeToast: this.themeToast,
      cameraMode: this.cameraMode,
      cameraZoom: this.cameraZoom,
      muted: this.audio.isMuted(),
      trailEnabled: this.trailEnabled,
      touchActive: this.touchActive,
      touchPoints: this.touchPoints.slice(0, 2),
      nextRingDistM,
      nameStage: this.nameStage,
      nameFirstCollected: this.nameFirstCollected,
      nameLastCollected: this.nameLastCollected,
      nameBanner: this.nameBanner,
      crashReason: this.crashReason,
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.clearCourseEntities();

    this.birds.forEach((b) => {
      this.scene?.remove(b.group);
      b.dispose();
    });
    this.birds = [];

    this.particlePool.forEach((p) => {
      this.scene?.remove(p.mesh);
      p.mat.dispose();
    });
    this.particlePool = [];

    this.airplane?.dispose();
    this.textures?.dispose();
    this.themeSkyTextures.forEach((t) => t.dispose());
    this.themeSkyTextures = [];
    this.particleGeo?.dispose();
    this.rainLines?.geometry.dispose();
    this.rainMat?.dispose();
    this.lightningBolt?.mat.dispose();
    this.contrailMat?.dispose();
    this.envMapRT?.dispose();
    this.audio.dispose();
    disposeSharedModelCache();

    if (this.scene) {
      this.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
