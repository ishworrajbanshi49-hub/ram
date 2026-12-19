import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Coins,
  HelpCircle,
  Layers,
  Lock,
  Pause,
  Plane,
  Play,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trophy,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { FlightGameEngine } from './game/engine';
import { LiveHandTracker } from './game/handTracker';
import {
  ACCENT_THEMES,
  AccentThemeConfig,
  AccentThemeId,
  CAMERA_LABELS_EN,
  CAMERA_MODE_ORDER,
  CAMERA_ZOOM_LABELS_EN,
  GameSettings,
  getAirplaneDesignForLevel,
  getLevelName,
  getSpookyAtmosphereForLevel,
  getTargetRingsForLevel,
  HandTrackingUpdate,
  HudSnapshot,
  NAME_FIRST_WORD,
  NAME_LAST_WORD,
  PANEL_STYLES,
  PanelStyleId,
  SKY_THEMES,
  STORAGE_KEYS,
  TenFingerMode,
  TOTAL_LEVELS,
  TouchDragMode,
} from './game/types';

function formatTimeMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  level: 1,
  levelName: getLevelName(1),
  totalLevels: TOTAL_LEVELS,
  levelRingsCleared: 0,
  levelTargetRings: 10,
  totalRingsCleared: 0,
  highestUnlockedLevel: 1,
  coinsCollected: 0,
  bestCoins: 0,
  elapsedSec: 0,
  speedKmh: 182,
  turboCharge: 0,
  altitudeM: 504,
  themeIndex: 0,
  themeName: SKY_THEMES[0].name,
  atmosphereMood: getSpookyAtmosphereForLevel(1).moodName,
  weatherLabel: 'Clear Sky',
  soundLabel: SKY_THEMES[0].soundLabel,
  obstacleLabel: SKY_THEMES[0].obstacleLabel,
  birdSpeciesName: SKY_THEMES[0].birdSpeciesName,
  planeDesignName: getAirplaneDesignForLevel(1).displayName,
  themeToast: null,
  cameraMode: 'chase',
  cameraZoom: 'normal',
  muted: false,
  trailEnabled: false,
  touchActive: false,
  touchPoints: [],
  nextRingDistM: 48,
  nameStage: 'first',
  nameFirstCollected: 0,
  nameLastCollected: 0,
  nameBanner: null,
  crashReason: null,
  webglError: null,
};

const INITIAL_HAND: HandTrackingUpdate = {
  status: 'off',
  engineMode: 'mediapipe',
  detected: false,
  handsDetected: 0,
  twoFingersDetected: false,
  tenFingersSteering: false,
  fingerCount: 0,
  isPinching: false,
  pinchJustStarted: false,
  fiveFingersProgress: 0,
  tenFingersProgress: 0,
  turboPumpActive: false,
  normX: 0.5,
  normY: 0.5,
  errorMessage: null,
};

function getAccentConfig(id: AccentThemeId): AccentThemeConfig {
  return ACCENT_THEMES.find((t) => t.id === id) ?? ACCENT_THEMES[0];
}

function getPanelPalette(style: PanelStyleId) {
  if (style === 'light') {
    return {
      surface: 'bg-[#f8fafc]/95 border-slate-900/15 text-slate-900',
      subtleSurface: 'bg-slate-900/8 border-slate-900/15 text-slate-800 hover:bg-slate-900/15',
      mutedText: 'text-slate-600',
      divider: 'border-slate-900/10',
      barBg: 'bg-slate-900/15',
      headerBtn: 'border-slate-900/15 bg-[#f8fafc]/92 text-slate-900 hover:bg-white',
      dockSurface: 'border-slate-900/15 bg-[#f8fafc]/94 text-slate-900',
      dockTab: 'border-slate-900/15 bg-[#f8fafc]/92 text-slate-800 hover:bg-white',
      dockGroup: 'bg-slate-900/8',
      dockInactiveBtn: 'text-slate-700 hover:bg-slate-900/10 hover:text-slate-950',
      scrim: 'bg-slate-950/45',
      statLabel: 'text-slate-100 drop-shadow',
      accentTextModal: 'text-slate-900',
    };
  }
  if (style === 'midnight') {
    return {
      surface: 'bg-[#04070e]/96 border-white/15 text-white',
      subtleSurface: 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20',
      mutedText: 'text-slate-400',
      divider: 'border-white/10',
      barBg: 'bg-white/20',
      headerBtn: 'border-white/15 bg-[#04070e]/90 text-white hover:bg-[#0d1526]',
      dockSurface: 'border-white/15 bg-[#04070e]/94 text-white',
      dockTab: 'border-white/15 bg-[#04070e]/92 text-slate-200 hover:bg-[#0d1526]',
      dockGroup: 'bg-white/10',
      dockInactiveBtn: 'text-slate-200 hover:bg-white/15 hover:text-white',
      scrim: 'bg-black/60',
      statLabel: 'text-slate-200/95',
      accentTextModal: '',
    };
  }
  return {
    surface: 'bg-[#0b1a2d]/95 border-white/15 text-white',
    subtleSurface: 'bg-white/10 border-white/15 text-white hover:bg-white/20',
    mutedText: 'text-slate-300',
    divider: 'border-white/10',
    barBg: 'bg-white/20',
    headerBtn: 'border-white/15 bg-[#0b1a2d]/86 text-white hover:bg-[#152e4d]',
    dockSurface: 'border-white/15 bg-[#0b1829]/92 text-white',
    dockTab: 'border-white/15 bg-[#0b1829]/88 text-slate-200 hover:bg-[#132944]',
    dockGroup: 'bg-white/10',
    dockInactiveBtn: 'text-slate-200 hover:bg-white/15 hover:text-white',
    scrim: 'bg-[#07111e]/62',
    statLabel: 'text-slate-200/95',
    accentTextModal: '',
  };
}

function loadInitialSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const validAccent = ACCENT_THEMES.some((t) => t.id === parsed.accentTheme)
        ? (parsed.accentTheme as AccentThemeId)
        : 'amber';
      const validPanel = PANEL_STYLES.some((p) => p.id === parsed.panelStyle)
        ? (parsed.panelStyle as PanelStyleId)
        : 'dark';
      const validDrag: TouchDragMode =
        parsed.touchDragMode === 'two-finger' ? 'two-finger' : 'any';
      const validTenMode: TenFingerMode =
        parsed.tenFingerMode === 'toggle' ? 'toggle' : 'steer';
      return {
        sensitivity:
          typeof parsed.sensitivity === 'number'
            ? Math.max(0.6, Math.min(1.6, parsed.sensitivity))
            : 1.0,
        pinchClickEnabled:
          typeof parsed.pinchClickEnabled === 'boolean' ? parsed.pinchClickEnabled : true,
        touchDragMode: validDrag,
        tenFingerMode: validTenMode,
        accentTheme: validAccent,
        panelStyle: validPanel,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    sensitivity: 1.0,
    pinchClickEnabled: true,
    touchDragMode: 'any',
    tenFingerMode: 'steer',
    accentTheme: 'amber',
    panelStyle: 'dark',
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FlightGameEngine | null>(null);
  const trackerRef = useRef<LiveHandTracker | null>(null);
  const settingsRef = useRef<GameSettings>(loadInitialSettings());
  const modalOpenRef = useRef<boolean>(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [hand, setHand] = useState<HandTrackingUpdate>(INITIAL_HAND);
  const [settings, setSettings] = useState<GameSettings>(settingsRef.current);
  const [dockOpen, setDockOpen] = useState(true);
  const [showLevels, setShowLevels] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showDragOptions, setShowDragOptions] = useState(false);
  const [dragTrailEnabled, setDragTrailEnabled] = useState(false);
  const [gestureNotice, setGestureNotice] = useState<string | null>(null);
  const [pinchHoverBtn, setPinchHoverBtn] = useState(false);
  const [pinchRipple, setPinchRipple] = useState<{ x: number; y: number; key: number } | null>(null);

  const accent = getAccentConfig(settings.accentTheme);
  const panel = getPanelPalette(settings.panelStyle);

  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.setSensitivity(settings.sensitivity);
    engineRef.current?.setTouchDragMode(settings.touchDragMode);
    trackerRef.current?.setTenFingerMode(settings.tenFingerMode);
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setDragControlEnabled(dragTrailEnabled);
  }, [dragTrailEnabled]);

  useEffect(() => {
    modalOpenRef.current = showLevels || showSettings || showGuide;
  }, [showLevels, showSettings, showGuide]);

  useEffect(() => {
    if (!gestureNotice) return;
    const t = window.setTimeout(() => setGestureNotice(null), 1900);
    return () => window.clearTimeout(t);
  }, [gestureNotice]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new FlightGameEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engine.setSensitivity(settingsRef.current.sensitivity);
    engine.setTouchDragMode(settingsRef.current.touchDragMode);
    engine.setDragControlEnabled(false);
    engine.setOnLockedDragAttempt(() => {
      setGestureNotice(
        settingsRef.current.tenFingerMode === 'steer'
          ? 'Drag & Trail OFF — open Drag & Trail panel to turn ON'
          : 'Drag & Trail OFF — show 10 fingers to turn ON'
      );
      setShowDragOptions(true);
    });
    engineRef.current = engine;

    const tracker = new LiveHandTracker({
      onUpdate: (data) => {
        setHand(data);
        if (data.status !== 'ready' || !data.detected) {
          setPinchHoverBtn(false);
          return;
        }

        const cx = Math.max(0, Math.min(window.innerWidth - 1, data.normX * window.innerWidth));
        const cy = Math.max(0, Math.min(window.innerHeight - 1, data.normY * window.innerHeight));

        if (settingsRef.current.pinchClickEnabled && !data.tenFingersSteering) {
          const hitEl = document.elementFromPoint(cx, cy);
          const btn = hitEl ? (hitEl.closest('button') as HTMLButtonElement | null) : null;
          setPinchHoverBtn(Boolean(btn && !btn.disabled));

          if (data.pinchJustStarted) {
            setPinchRipple({ x: cx, y: cy, key: Date.now() });
            if (btn && !btn.disabled) {
              engine.playPinchClickSound();
              btn.click();
            }
          }
        } else {
          setPinchHoverBtn(false);
        }

        // Control the airplane with 10 fingers (both hands open: left/right/up/down),
        // or 2 fingers (single hand), or motion fallback
        const shouldSteer =
          data.engineMode === 'motion'
            ? data.detected
            : data.tenFingersSteering || (data.twoFingersDetected && !data.isPinching);
        if (shouldSteer && !modalOpenRef.current) {
          engine.setHandSteeringTarget(data.normX, data.normY);
        }
      },
      onTenFingersToggleDragTrail: () => {
        setDragTrailEnabled((prev) => {
          const next = !prev;
          engine.setDragControlEnabled(next);
          setDockOpen(true);
          setShowDragOptions(next);
          engine.playPinchClickSound();
          setGestureNotice(
            next
              ? '10 Fingers: Drag & Trail ON!'
              : '10 Fingers: Drag & Trail OFF (Deactivated)'
          );
          return next;
        });
      },
      onThreeFingerShowDrag: () => {
        setShowDragOptions(true);
        setDockOpen(true);
        setGestureNotice('3 Fingers: Drag Options Shown');
      },
      onFourFingerHideDrag: () => {
        setShowDragOptions(false);
        setGestureNotice('4 Fingers: Drag Options Hidden');
      },
      onFiveFingerBoostPump: () => {
        engine.triggerTurboBoostPump();
        setGestureNotice('5F Pump: TURBO BOOST!');
      },
      onFiveFingerRestart: () => {
        setShowLevels(false);
        setShowSettings(false);
        setShowGuide(false);
        setGestureNotice('5 Fingers: Restarting...');
        engine.restartGame();
      },
    });
    tracker.setTenFingerMode(settingsRef.current.tenFingerMode);
    trackerRef.current = tracker;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'KeyG') {
        setShowLevels(false);
        setShowSettings(false);
        setShowGuide((prev) => !prev);
      } else if (e.code === 'Escape') {
        setShowLevels(false);
        setShowSettings(false);
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      tracker.dispose();
      trackerRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    trackerRef.current?.attachPreview(previewCanvasRef.current);
  }, [hand.status]);

  useEffect(() => {
    if (!pinchRipple) return;
    const t = window.setTimeout(() => setPinchRipple(null), 320);
    return () => window.clearTimeout(t);
  }, [pinchRipple]);

  const handleToggleLiveCamera = () => {
    const tracker = trackerRef.current;
    if (!tracker) return;
    if (hand.status === 'ready' || hand.status === 'starting') {
      tracker.stop();
    } else {
      void tracker.start();
    }
  };

  const openLevelsPanel = () => {
    engineRef.current?.pauseIfPlaying();
    setShowSettings(false);
    setShowGuide(false);
    setShowLevels(true);
  };

  const openSettingsPanel = () => {
    engineRef.current?.pauseIfPlaying();
    setShowLevels(false);
    setShowGuide(false);
    setShowSettings(true);
  };

  const toggleGuidePanel = () => {
    setShowLevels(false);
    setShowSettings(false);
    setShowGuide((prev) => !prev);
  };

  const handleSelectLevel = (lvl: number) => {
    setShowLevels(false);
    setShowSettings(false);
    setShowGuide(false);
    engineRef.current?.startLevel(lvl);
  };

  const selectAccentTheme = (themeId: AccentThemeId) => {
    const next = getAccentConfig(themeId);
    setSettings((s) => ({ ...s, accentTheme: next.id }));
    engineRef.current?.setAirplanePalette(next.planeHullHex, next.planeAccentHex);
    setGestureNotice(`Theme: ${next.name}`);
  };

  const cycleAccentTheme = () => {
    const idx = ACCENT_THEMES.findIndex((t) => t.id === settings.accentTheme);
    const next = ACCENT_THEMES[(idx + 1) % ACCENT_THEMES.length];
    selectAccentTheme(next.id);
  };

  const levelProgress = Math.min(
    1,
    hud.levelTargetRings > 0 ? hud.levelRingsCleared / hud.levelTargetRings : 0
  );
  const isCamActive = hand.status === 'ready' || hand.status === 'starting';

  let handStatusText = '';
  if (hand.status === 'starting') {
    handStatusText = 'Opening camera...';
  } else if (hand.status === 'error') {
    handStatusText = hand.errorMessage ?? 'Could not open camera.';
  } else if (hand.status === 'ready') {
    const steerMode = settings.tenFingerMode === 'steer';
    if (hand.engineMode === 'motion') {
      handStatusText = hand.detected ? 'Hand motion tracked' : 'Move your hand';
    } else if (hand.tenFingersSteering) {
      handStatusText = '10 Fingers: Steering Plane';
    } else if (hand.fingerCount === 10 && hand.handsDetected === 2) {
      handStatusText = dragTrailEnabled
        ? '10 Fingers: Turning OFF...'
        : '10 Fingers: Turning ON...';
    } else if (hand.handsDetected === 2) {
      handStatusText = steerMode
        ? `${hand.fingerCount} / 10 Fingers (Open all 10 to steer)`
        : `${hand.fingerCount} / 10 Fingers (Toggle Drag & Trail)`;
    } else if (hand.turboPumpActive) {
      handStatusText = '5F Pump: TURBO BOOST!';
    } else if (hand.fingerCount === 5) {
      handStatusText = '5F: Hold still=Restart · Pump=BOOST!';
    } else if (hand.fingerCount === 4) {
      handStatusText = '4 Fingers: Hide Drag Options';
    } else if (hand.fingerCount === 3) {
      handStatusText = '3 Fingers: Show Drag Options';
    } else if (hand.isPinching) {
      handStatusText = 'Pinch: Click';
    } else if (hand.twoFingersDetected) {
      handStatusText = '2 Fingers: Steering Plane';
    } else if (hand.detected) {
      handStatusText = steerMode
        ? `${hand.fingerCount}/10 fingers · Both hands steer`
        : dragTrailEnabled
        ? 'Drag & Trail ON · 10F to turn OFF'
        : `${hand.fingerCount}/10 fingers · Show both hands`;
    } else {
      handStatusText = steerMode
        ? 'Show 10 fingers to steer plane'
        : dragTrailEnabled
        ? 'Drag & Trail ON (10F toggles OFF)'
        : 'Show 10 fingers for Drag & Trail';
    }
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#12304f] text-white">
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Virtual Hand Cursor for Pinch-to-Click UI Buttons */}
      {hand.status === 'ready' && hand.detected && settings.pinchClickEnabled && !hand.tenFingersSteering && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{
            left: `${hand.normX * 100}%`,
            top: `${hand.normY * 100}%`,
          }}
        >
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-lg transition-all duration-100 ${
              hand.isPinching
                ? 'scale-75 border-emerald-300 bg-emerald-400/50'
                : pinchHoverBtn
                ? 'scale-115 border-emerald-300 bg-emerald-400/25'
                : `${accent.borderAccent} bg-white/15`
            }`}
          >
            <div
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: hand.isPinching || pinchHoverBtn ? '#6ee7b7' : accent.swatchHex,
              }}
            />
          </div>
        </div>
      )}

      {/* Brief pinch click ripple */}
      {pinchRipple && (
        <div
          key={pinchRipple.key}
          className="pointer-events-none fixed z-50 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-300 opacity-80"
          style={{ left: pinchRipple.x, top: pinchRipple.y }}
        />
      )}

      {/* Single-finger / two-finger touch drag indicator */}
      {hud.phase === 'playing' && hud.touchActive && hud.touchPoints.length > 0 && (
        <svg className="pointer-events-none fixed inset-0 z-10 h-full w-full">
          {hud.touchPoints.length === 2 && (
            <line
              x1={hud.touchPoints[0].x}
              y1={hud.touchPoints[0].y}
              x2={hud.touchPoints[1].x}
              y2={hud.touchPoints[1].y}
              stroke={accent.swatchHex}
              strokeOpacity="0.7"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
          )}
          {hud.touchPoints.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r="22"
              fill={accent.swatchHex}
              fillOpacity="0.14"
              stroke={accent.swatchHex}
              strokeOpacity="0.88"
              strokeWidth="2"
            />
          ))}
        </svg>
      )}

      {/* WebGL unavailable fallback */}
      {hud.webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0f2338] p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/15 bg-[#162f4b] p-6">
            <h1 className="hud-title bg-gradient-to-r from-amber-300 via-rose-400 to-cyan-300 bg-clip-text text-2xl font-extrabold text-transparent">
              Ishwor Aeroplane
            </h1>
            <p className="mt-3 text-base text-slate-100">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Top-Right Camera Icon Button (strictly pinned in upper-right corner!) */}
      {!hud.webglError && (
        <button
          type="button"
          onClick={handleToggleLiveCamera}
          aria-label={isCamActive ? 'Stop live camera' : 'Open live camera'}
          title={isCamActive ? 'Stop live camera' : 'Open live camera'}
          className={`fixed right-3 top-3 z-40 flex h-12 w-12 items-center justify-center rounded-xl border shadow-xl transition active:scale-95 cursor-pointer sm:right-5 sm:top-4 ${
            isCamActive
              ? 'border-emerald-300/60 bg-emerald-500 text-[#042113] hover:bg-emerald-400'
              : `${panel.headerBtn} ${accent.borderAccent}`
          }`}
        >
          {isCamActive ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
        </button>
      )}

      {/* Top Minimal HUD + Sound, Levels, Settings, and Guide Buttons */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 bg-gradient-to-b from-[#0b1929]/78 via-[#0b1929]/30 to-transparent px-3 pb-6 pr-[68px] pt-3 sm:px-5 sm:pr-[80px] sm:pt-4">
        <div className="mx-auto flex max-w-6xl items-start justify-between gap-3">
          {/* Left: Brand + quick icon buttons */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-gradient-to-r from-[#0f172a]/90 via-[#1e1b4b]/85 to-[#0c4a6e]/90 px-2.5 py-1 shadow-lg">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-amber-300 via-rose-400 to-cyan-400 text-[#06121e] shadow-inner shrink-0">
                  <Plane className="h-3.5 w-3.5 -rotate-45 fill-current" />
                </span>
                <span className="hud-title bg-gradient-to-r from-amber-200 via-rose-300 to-cyan-200 bg-clip-text text-sm font-extrabold tracking-wide text-transparent sm:text-lg whitespace-nowrap">
                  Ishwor Aeroplane
                </span>
              </div>
              <span className={`text-xs font-semibold sm:text-sm whitespace-nowrap ${accent.textAccent}`}>
                Lv {hud.level} · {hud.levelName}
              </span>
              <span className="hidden text-[11px] font-medium text-slate-200/85 md:inline whitespace-nowrap">
                · {hud.planeDesignName}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openLevelsPanel}
                aria-label="Select level"
                title="Levels (1–50)"
                className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${panel.headerBtn}`}
              >
                <Layers className="h-4 w-4" style={{ color: accent.swatchHex }} />
                <span className="hidden sm:inline">Levels</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
                title={hud.muted ? 'Unmute' : 'Mute'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border shrink-0 cursor-pointer ${panel.headerBtn}`}
              >
                {hud.muted ? (
                  <VolumeX className="h-4 w-4 opacity-60" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
              </button>

              <button
                type="button"
                onClick={openSettingsPanel}
                aria-label="Open settings"
                title="Settings & Colors"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border shrink-0 cursor-pointer ${panel.headerBtn}`}
              >
                <Settings className="h-4 w-4 text-sky-400" />
              </button>

              <button
                type="button"
                onClick={toggleGuidePanel}
                aria-label="Toggle gesture guide"
                title="Controls Guide"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border shrink-0 cursor-pointer ${
                  showGuide ? `${accent.btnBg} ${accent.btnText} border-transparent` : panel.headerBtn
                }`}
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right stats: Rings progress (target = level * 10), Biome & Flying Birds, Coins */}
          <div className="flex items-start gap-3 sm:gap-5">
            <div className="text-right">
              <div className={`text-[10px] font-medium sm:text-xs ${panel.statLabel}`}>
                {hud.atmosphereMood} · {hud.weatherLabel}
              </div>
              <div
                className="font-mono-num text-lg font-bold leading-tight drop-shadow sm:text-2xl whitespace-nowrap"
                style={{ color: accent.swatchHex }}
              >
                {hud.levelRingsCleared}
                <span className="mx-0.5 text-sm font-medium text-white/65">/</span>
                {hud.levelTargetRings}
              </div>
            </div>

            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[10px] font-medium text-yellow-200/95 sm:text-xs">
                <Coins className="h-3 w-3 text-yellow-300" />
                <span>Coins</span>
              </div>
              <div className="font-mono-num text-lg font-bold leading-tight text-yellow-300 drop-shadow sm:text-2xl">
                {hud.coinsCollected}
              </div>
            </div>
          </div>
        </div>

        {/* Hairline progress bar for current level */}
        {hud.phase !== 'title' && (
          <div className="mx-auto mt-2 flex max-w-6xl items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
              <div
                className={`h-full rounded-full transition-transform duration-150 ease-out ${accent.barBg}`}
                style={{
                  width: '100%',
                  transformOrigin: 'left center',
                  transform: `scaleX(${levelProgress})`,
                }}
              />
            </div>
            <span className="font-mono-num text-[10px] font-medium text-slate-200/90 whitespace-nowrap">
              {Math.round(levelProgress * 100)}%
            </span>
          </div>
        )}

        {/* Live Collectible Name Board: ISHWOR -> RAJBANSHI */}
        {hud.phase !== 'title' && !hud.webglError && (
          <div className="mx-auto mt-2 flex justify-center">
            <div
              className={`inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border px-2.5 py-1 shadow-xl ${panel.surface}`}
            >
              {hud.nameStage === 'complete' ? (
                <div className="flex items-center gap-1.5 px-1 text-xs font-extrabold tracking-widest">
                  <span className="bg-gradient-to-r from-amber-300 via-emerald-300 to-cyan-300 bg-clip-text text-transparent">
                    {NAME_FIRST_WORD} {NAME_LAST_WORD}
                  </span>
                  <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] text-emerald-300">
                    COMPLETE ✓
                  </span>
                </div>
              ) : (
                <>
                  {hud.nameStage === 'last' && (
                    <span className="mr-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300">
                      {NAME_FIRST_WORD} ✓
                    </span>
                  )}
                  {(hud.nameStage === 'first' ? NAME_FIRST_WORD : NAME_LAST_WORD)
                    .split('')
                    .map((ch, idx) => {
                      const collectedCount =
                        hud.nameStage === 'first'
                          ? hud.nameFirstCollected
                          : hud.nameLastCollected;
                      const collected = idx < collectedCount;
                      const isNext = idx === collectedCount;
                      return (
                        <span
                          key={`${hud.nameStage}-${idx}`}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border text-xs font-extrabold transition-all duration-200 sm:h-7 sm:w-7 sm:text-sm ${
                            collected
                              ? hud.nameStage === 'last'
                                ? 'border-emerald-300/70 bg-gradient-to-br from-emerald-400 to-cyan-300 text-[#052019] shadow-md'
                                : 'border-amber-200/80 bg-gradient-to-br from-amber-300 via-orange-300 to-rose-300 text-[#230e04] shadow-md'
                              : isNext
                              ? 'border-amber-300 bg-white/15 text-amber-200'
                              : 'border-white/15 bg-black/25 text-white/30'
                          }`}
                        >
                          {collected ? ch : isNext ? ch : '·'}
                        </span>
                      );
                    })}
                </>
              )}
            </div>
          </div>
        )}

        {/* Compact Turbo Speed Boost Meter (shows when pumping 5 fingers fast or holding Space/Shift) */}
        {hud.phase === 'playing' && hud.turboCharge > 0.04 && (
          <div className="mx-auto mt-2 flex justify-center">
            <div
              className={`flex items-center gap-2.5 rounded-xl border border-cyan-300/50 px-3 py-1 shadow-xl ${panel.surface}`}
            >
              <span className="font-mono-num text-[11px] font-extrabold tracking-wide text-amber-300 whitespace-nowrap">
                TURBO · {hud.speedKmh} km/h
              </span>
              <div className="h-2 w-28 overflow-hidden rounded-full bg-white/15 sm:w-36">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-cyan-300 transition-transform duration-75 ease-out"
                  style={{
                    width: '100%',
                    transformOrigin: 'left center',
                    transform: `scaleX(${Math.min(1, hud.turboCharge)})`,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Live Webcam Hand-Tracking Feed PiP (pinned top-right below camera icon!) */}
      {(hand.status === 'starting' || hand.status === 'ready') && (
        <div
          className={`fixed right-3 top-[68px] z-30 w-[168px] overflow-hidden rounded-xl border shadow-2xl sm:right-5 sm:top-[76px] sm:w-[218px] ${panel.surface}`}
        >
          <div className="relative aspect-[4/3] w-full bg-[#091524]">
            <canvas
              ref={previewCanvasRef}
              width={320}
              height={240}
              className="block h-full w-full object-cover"
            />
            {hand.status === 'starting' && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#091524]/85 text-xs font-medium text-amber-200">
                Opening camera...
              </div>
            )}
            <button
              type="button"
              onClick={() => trackerRef.current?.stop()}
              aria-label="Close camera preview"
              className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-[#0b1829]/85 text-white hover:bg-red-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
              <span
                className={
                  hand.fingerCount === 10
                    ? 'text-emerald-400'
                    : hand.handsDetected === 2
                    ? 'text-cyan-300'
                    : hand.fingerCount === 5
                    ? 'text-orange-400'
                    : hand.fingerCount === 3 || hand.fingerCount === 4
                    ? 'text-sky-400'
                    : hand.isPinching || hand.twoFingersDetected
                    ? 'text-emerald-400'
                    : ''
                }
              >
                {handStatusText}
              </span>
            </div>
            {hand.tenFingersProgress > 0 && (
              <div className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${panel.barBg}`}>
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${Math.round(hand.tenFingersProgress * 100)}%` }}
                />
              </div>
            )}
            {hand.fiveFingersProgress > 0 && (
              <div className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-full ${panel.barBg}`}>
                <div
                  className="h-full rounded-full bg-orange-400"
                  style={{ width: `${Math.round(hand.fiveFingersProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Grand Name Complete Congratulations Banner (keeps flying nonstop!) */}
      {hud.nameBanner && (
        <div className="pointer-events-none fixed left-1/2 top-[134px] z-30 w-[min(92vw,520px)] -translate-x-1/2 rounded-2xl border border-amber-300/60 bg-gradient-to-r from-[#0f172a]/96 via-[#1e1b4b]/96 to-[#064e3b]/96 px-5 py-3 text-center shadow-2xl">
          <div className="flex items-center justify-center gap-2">
            <Trophy className="h-5 w-5 text-amber-300 shrink-0" />
            <span className="hud-title bg-gradient-to-r from-amber-200 via-emerald-300 to-cyan-200 bg-clip-text text-sm font-extrabold text-transparent sm:text-base">
              {hud.nameBanner}
            </span>
          </div>
        </div>
      )}

      {/* Brief toast for new world shift or gesture feedback */}
      {!hud.nameBanner && (hud.themeToast || gestureNotice) && (
        <div
          className={`pointer-events-none fixed left-1/2 top-[134px] z-30 -translate-x-1/2 rounded-xl border px-5 py-2 text-sm font-bold shadow-2xl whitespace-nowrap ${panel.surface} ${accent.borderAccent}`}
        >
          {gestureNotice ?? hud.themeToast}
        </div>
      )}

      {/* Camera permission error banner */}
      {hand.status === 'error' && hand.errorMessage && (
        <div className="fixed left-1/2 top-20 z-30 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-xl border border-red-400/40 bg-[#1a1014]/94 px-4 py-2.5 text-xs text-red-100 shadow-2xl sm:text-sm">
          <span>{hand.errorMessage}</span>
          <button
            type="button"
            onClick={() => void trackerRef.current?.start()}
            className={`rounded-lg px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${accent.btnBg} ${accent.btnText}`}
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => trackerRef.current?.stop()}
            aria-label="Dismiss error"
            className="text-red-200 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Gesture & Controls Guide Overlay (3 fingers show, 4 fingers hide, or Guide icon) */}
      {showGuide && (
        <div className={`fixed inset-0 z-40 flex items-center justify-center p-4 ${panel.scrim}`}>
          <div className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl sm:p-6 ${panel.surface}`}>
            <div className={`flex items-center justify-between border-b pb-3 ${panel.divider}`}>
              <div>
                <h2 className="hud-title text-xl font-bold">Controls & Gesture Guide</h2>
                <p className={`text-xs ${panel.mutedText}`}>
                  Hand gestures, touch steering & keyboard shortcuts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close guide"
                className={`flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer ${panel.subtleSurface}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              {[
                { key: '10 Fingers (Both Hands)', action: 'Steer plane Left, Right, Up & Down (or toggle Drag)' },
                { key: '2 Fingers (Camera)', action: 'Single-hand steering up, down, left & right' },
                { key: 'Touch / Mouse Drag', action: 'Drag to fly when Drag & Trail is ON' },
                { key: 'Pinch (Thumb + Index)', action: 'Click UI buttons with the live cursor' },
                { key: '3 Fingers (Camera)', action: 'Show Drag & Trail panel' },
                { key: '4 Fingers (Camera)', action: 'Hide Drag & Trail panel' },
                { key: '5 Fingers (1 Hand)', action: 'Hold still to restart · Pump fast for TURBO Speed!' },
                { key: 'Arrows / WASD', action: 'Keyboard flight control' },
                { key: 'Space / Shift', action: 'Hold for Turbo speed boost' },
                { key: 'C / M / P / R', action: 'Camera view, Sound, Pause, Restart' },
              ].map((row) => (
                <div
                  key={row.key}
                  className={`flex items-center justify-between gap-3 border-b pb-2 last:border-b-0 ${panel.divider}`}
                >
                  <span className="font-semibold whitespace-nowrap" style={{ color: settings.panelStyle === 'light' ? undefined : accent.swatchHex }}>
                    {row.key}
                  </span>
                  <span className={`text-right text-xs ${panel.mutedText}`}>{row.action}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className={`min-h-[42px] rounded-xl px-6 text-sm font-bold cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 50-Level Selector Modal (grouped by 5 biomes, 10 -> 500 rings!) */}
      {showLevels && (
        <div className={`fixed inset-0 z-40 flex items-center justify-center p-4 ${panel.scrim}`}>
          <div
            className={`flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${panel.surface}`}
          >
            <div className={`flex items-center justify-between border-b px-5 py-4 ${panel.divider}`}>
              <div>
                <h2 className="hud-title text-xl font-bold">Select Level (1 – 50)</h2>
                <p className={`text-xs ${panel.mutedText}`}>
                  Level 1 starts at 10 rings · +10 rings each level · Level 50 reaches 500 rings
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLevels(false)}
                aria-label="Close levels"
                className={`flex h-10 w-10 items-center justify-center rounded-lg border cursor-pointer ${panel.subtleSurface}`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4 space-y-5">
              {SKY_THEMES.map((theme, tIdx) => {
                const startLvl = tIdx * 10 + 1;
                const endLvl = startLvl + 9;
                const levels = Array.from({ length: 10 }, (_, k) => startLvl + k);
                return (
                  <div key={theme.id}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3
                        className="text-sm font-bold"
                        style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
                      >
                        {theme.name}
                        <span className={`ml-2 text-xs font-normal ${panel.mutedText}`}>
                          {theme.soundLabel} · {theme.obstacleLabel}
                        </span>
                      </h3>
                      <span className={`text-xs ${panel.mutedText}`}>
                        Levels {startLvl}–{endLvl}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-2 sm:grid-cols-5">
                      {levels.map((lvl) => {
                        const unlocked = lvl <= hud.highestUnlockedLevel;
                        const isCurrent = lvl === hud.level;
                        const target = getTargetRingsForLevel(lvl);
                        const lvlName = getLevelName(lvl);
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectLevel(lvl)}
                            title={`Level ${lvl}: ${lvlName} (${target} rings)`}
                            className={`flex min-h-[58px] flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center transition ${
                              isCurrent
                                ? `${accent.btnBg} ${accent.btnText} border-transparent cursor-pointer`
                                : unlocked
                                ? `${panel.subtleSurface} cursor-pointer`
                                : `opacity-40 border-transparent cursor-not-allowed ${panel.subtleSurface}`
                            }`}
                          >
                            {unlocked ? (
                              <>
                                <span className="font-mono-num text-xs font-bold leading-none">
                                  {lvl}
                                </span>
                                <span className="mt-0.5 max-w-full truncate text-[9px] font-semibold leading-tight opacity-95">
                                  {lvlName}
                                </span>
                                <span className="mt-0.5 text-[9px] leading-none opacity-70">
                                  {target} rings
                                </span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3 opacity-70" />
                                <span className="mt-0.5 max-w-full truncate text-[9px] leading-tight">
                                  {lvlName}
                                </span>
                                <span className="mt-0.5 font-mono-num text-[9px] leading-none opacity-70">
                                  Lv {lvl}
                                </span>
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Settings & Theme Customizer Modal */}
      {showSettings && (
        <div className={`fixed inset-0 z-40 flex items-center justify-center p-4 ${panel.scrim}`}>
          <div className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl sm:p-6 ${panel.surface}`}>
            <div className={`flex items-center justify-between border-b pb-3 ${panel.divider}`}>
              <h2 className="hud-title text-xl font-bold">Settings & Appearance</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className={`flex h-10 w-10 items-center justify-center rounded-lg border cursor-pointer ${panel.subtleSurface}`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Accent & 3D Airplane Color Swatches */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Accent & Airplane Color</span>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.resetLevelPlaneDesign();
                      setGestureNotice(`Level ${hud.level} Plane Design Restored`);
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${panel.subtleSurface}`}
                  >
                    Use Level Design
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ACCENT_THEMES.map((t) => {
                    const active = settings.accentTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => selectAccentTheme(t.id)}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          active ? `${t.btnBg} ${t.btnText} border-transparent` : panel.subtleSurface
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: t.swatchHex }}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Panel Design Style */}
              <div>
                <div className="mb-2 text-sm font-semibold">Panel Style</div>
                <div className="grid grid-cols-3 gap-2">
                  {PANEL_STYLES.map((st) => {
                    const active = settings.panelStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, panelStyle: st.id }))}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? `${accent.btnBg} ${accent.btnText} border-transparent`
                            : panel.subtleSurface
                        }`}
                      >
                        {st.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound toggle */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Audio & Biome Sounds</span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className={`min-h-[36px] rounded-lg px-4 text-xs font-bold transition cursor-pointer ${
                    hud.muted
                      ? panel.subtleSurface
                      : 'bg-emerald-500 text-[#042113] hover:bg-emerald-400'
                  }`}
                >
                  {hud.muted ? 'Muted' : 'On'}
                </button>
              </div>

              {/* 10-Finger Mode switcher */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium">10-Finger Mode</div>
                  <div className={`text-xs ${panel.mutedText}`}>
                    Both hands open steer Left/Right/Up/Down or toggle Drag
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((s) => ({ ...s, tenFingerMode: 'steer' }));
                      setGestureNotice('10 Fingers: Steer Plane Mode');
                    }}
                    className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      settings.tenFingerMode === 'steer'
                        ? `${accent.btnBg} ${accent.btnText} border-transparent`
                        : panel.subtleSurface
                    }`}
                  >
                    Steer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettings((s) => ({ ...s, tenFingerMode: 'toggle' }));
                      setGestureNotice('10 Fingers: Toggle Drag Mode');
                    }}
                    className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      settings.tenFingerMode === 'toggle'
                        ? `${accent.btnBg} ${accent.btnText} border-transparent`
                        : panel.subtleSurface
                    }`}
                  >
                    Toggle Drag
                  </button>
                </div>
              </div>

              {/* Pinch-to-click toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Pinch-to-Click</div>
                  <div className={`text-xs ${panel.mutedText}`}>
                    Pinch thumb & index in webcam to click buttons
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, pinchClickEnabled: !s.pinchClickEnabled }))
                  }
                  className={`min-h-[36px] rounded-lg px-4 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.pinchClickEnabled
                      ? 'bg-emerald-500 text-[#042113] hover:bg-emerald-400'
                      : panel.subtleSurface
                  }`}
                >
                  {settings.pinchClickEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {/* Sensitivity slider */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="font-medium">Steering Sensitivity</span>
                  <span
                    className="font-mono-num font-semibold"
                    style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
                  >
                    {settings.sensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, sensitivity: Number(e.target.value) }))
                  }
                  className="h-2 w-full cursor-pointer"
                  style={{ accentColor: accent.swatchHex }}
                />
              </div>

              {/* Actions */}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    engineRef.current?.restartGame();
                  }}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Restart Level</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className={`min-h-[44px] rounded-xl border px-5 text-sm font-semibold cursor-pointer ${panel.subtleSurface}`}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && !hud.webglError && !showLevels && !showSettings && !showGuide && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-5 text-center">
          <div
            className={`pointer-events-auto max-w-lg rounded-2xl border px-7 py-8 shadow-2xl sm:px-10 sm:py-9 ${panel.surface}`}
          >
            <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-rose-400 to-cyan-400 text-[#071422] shadow-xl">
              <Plane className="h-8 w-8 -rotate-45 fill-current" />
            </div>
            <h1 className="hud-title bg-gradient-to-r from-amber-200 via-rose-300 to-cyan-200 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl">
              Ishwor Aeroplane
            </h1>
            <p className={`mt-3 text-sm leading-relaxed sm:text-base ${panel.mutedText}`}>
              Fly through varied-size rings across 50 spooky levels, dodge 3D Tigers, Lions, and
              Elephants, and collect <strong className="text-amber-300">ISHWOR</strong> &amp;{' '}
              <strong className="text-emerald-300">RAJBANSHI</strong> letters in the sky!
            </p>
            <p
              className="mt-2.5 text-xs font-medium"
              style={{ color: settings.panelStyle === 'light' ? '#334155' : accent.swatchHex }}
            >
              Lv {hud.level}: {hud.planeDesignName} · {hud.levelTargetRings} rings
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-8 py-3 text-base font-bold shadow-lg transition-transform duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={openLevelsPanel}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${panel.subtleSurface}`}
              >
                <Layers className="h-4 w-4" style={{ color: accent.swatchHex }} />
                <span>Levels</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paused Overlay */}
      {hud.phase === 'paused' && !showLevels && !showSettings && !showGuide && (
        <div className={`fixed inset-0 z-30 flex items-center justify-center px-5 text-center ${panel.scrim}`}>
          <div className={`w-full max-w-sm rounded-2xl border px-7 py-7 shadow-2xl ${panel.surface}`}>
            <h2 className="hud-title text-2xl font-bold">Paused</h2>
            <p className={`mt-2 text-sm ${panel.mutedText}`}>
              Level {hud.level} · Rings{' '}
              <span
                className="font-mono-num font-semibold"
                style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
              >
                {hud.levelRingsCleared}/{hud.levelTargetRings}
              </span>
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${panel.subtleSurface}`}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Complete Overlay */}
      {hud.phase === 'levelcomplete' && (
        <div className={`fixed inset-0 z-30 flex items-center justify-center px-5 text-center ${panel.scrim}`}>
          <div className={`w-full max-w-sm rounded-2xl border px-7 py-8 shadow-2xl ${panel.surface} ${accent.borderAccent}`}>
            <div
              className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: `${accent.swatchHex}30`, color: accent.swatchHex }}
            >
              <Trophy className="h-8 w-8" />
            </div>
            <h2
              className="hud-title text-3xl font-bold"
              style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
            >
              Level {hud.level} Complete!
            </h2>
            <p className={`mt-2 text-sm ${panel.mutedText}`}>
              Cleared all {hud.levelTargetRings} rings. Next level target:{' '}
              {getTargetRingsForLevel(hud.level + 1)} rings!
            </p>
            <div className="mt-5 flex items-center justify-center gap-6 text-sm">
              <div>
                <div className={`text-xs ${panel.mutedText}`}>Coins</div>
                <div className="font-mono-num mt-0.5 text-xl font-bold text-yellow-400">
                  {hud.coinsCollected}
                </div>
              </div>
              <div className={`h-8 w-px ${panel.barBg}`} />
              <div>
                <div className={`text-xs ${panel.mutedText}`}>Time</div>
                <div className="font-mono-num mt-0.5 text-xl font-bold">
                  {formatTimeMmSs(hud.elapsedSec)}
                </div>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.nextLevel()}
                className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-bold shadow-lg transition whitespace-nowrap shrink-0 cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Start Level {hud.level + 1}</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border px-6 py-2 text-sm font-semibold cursor-pointer ${panel.subtleSurface}`}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Replay Level</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grand Victory (Level 50 / 500 Rings!) */}
      {hud.phase === 'won' && (
        <div className={`fixed inset-0 z-30 flex items-center justify-center px-5 text-center ${panel.scrim}`}>
          <div className={`w-full max-w-sm rounded-2xl border px-7 py-8 shadow-2xl ${panel.surface} ${accent.borderAccent}`}>
            <div
              className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full"
              style={{ backgroundColor: `${accent.swatchHex}35`, color: accent.swatchHex }}
            >
              <Trophy className="h-9 w-9" />
            </div>
            <h2
              className="hud-title text-3xl font-bold"
              style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
            >
              Grand Victory!
            </h2>
            <p className={`mt-2 text-sm ${panel.mutedText}`}>
              Congratulations! You completed all 50 levels and 500 rings across every world.
            </p>
            <p className="mt-3 text-base font-bold text-yellow-400">
              Total Coins: <span className="font-mono-num">{hud.coinsCollected}</span>
            </p>
            <button
              type="button"
              onClick={() => handleSelectLevel(1)}
              className={`mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-bold cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
            >
              <RotateCcw className="h-5 w-5" />
              <span>Play From Level 1</span>
            </button>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1c0909]/48 px-5 text-center">
          <div className="w-full max-w-sm rounded-2xl border border-red-400/35 bg-[#121622]/95 px-7 py-7 text-white shadow-2xl">
            <h2 className="hud-title text-3xl font-bold text-red-400">Game Over</h2>
            <p className="mt-2 text-sm text-slate-200">
              You hit a wild animal obstacle ({hud.obstacleLabel}). Click Retry or hold 5 fingers in
              the camera.
            </p>
            <div className="mt-5 flex items-center justify-center gap-5 text-sm">
              <div>
                <div className="text-xs text-slate-400">Level</div>
                <div className="font-mono-num mt-0.5 text-xl font-bold">{hud.level}</div>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <div className="text-xs text-slate-400">Rings</div>
                <div
                  className="font-mono-num mt-0.5 text-xl font-bold"
                  style={{ color: accent.swatchHex }}
                >
                  {hud.levelRingsCleared}/{hud.levelTargetRings}
                </div>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div>
                <div className="text-xs text-slate-400">Coins</div>
                <div className="font-mono-num mt-0.5 text-xl font-bold text-yellow-300">
                  {hud.coinsCollected}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className={`mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-bold shadow-lg transition active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
            >
              <RotateCcw className="h-5 w-5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Drag & Trail Floating Panel (Toggled ON/OFF with 10 fingers; 3F Show / 4F Hide) */}
      {showDragOptions && !hud.webglError && (
        <div
          className={`fixed bottom-[106px] left-1/2 z-30 w-[min(94vw,430px)] rounded-2xl border p-4 shadow-2xl ${panel.surface} ${accent.borderAccent}`}
          style={{ transform: 'translate(-50%, 0)' }}
        >
          <div className={`flex items-center justify-between border-b pb-2.5 ${panel.divider}`}>
            <div className="flex items-center gap-2">
              {dragTrailEnabled ? (
                <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
              ) : (
                <Lock className="h-4 w-4 text-orange-400" />
              )}
              <span className="hud-title text-sm font-bold">
                {dragTrailEnabled ? 'Drag & Trail: ON' : 'Drag & Trail: OFF'}
              </span>
              <span className={`text-[11px] ${panel.mutedText}`}>
                {settings.tenFingerMode === 'steer' ? '(10F Steer Plane)' : '(10F Toggle)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDragOptions(false)}
              aria-label="Hide drag options"
              className={`flex h-7 w-7 items-center justify-center rounded-md border cursor-pointer ${panel.subtleSurface}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 10-Finger Control Option Switcher */}
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold">10-Finger Mode</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSettings((s) => ({ ...s, tenFingerMode: 'steer' }));
                  setGestureNotice('10 Fingers: Steer Plane Mode');
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  settings.tenFingerMode === 'steer'
                    ? `${accent.btnBg} ${accent.btnText} border-transparent`
                    : panel.subtleSurface
                }`}
              >
                Steer Plane
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettings((s) => ({ ...s, tenFingerMode: 'toggle' }));
                  setGestureNotice('10 Fingers: Toggle Drag Mode');
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  settings.tenFingerMode === 'toggle'
                    ? `${accent.btnBg} ${accent.btnText} border-transparent`
                    : panel.subtleSurface
                }`}
              >
                Toggle Drag
              </button>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs font-semibold">
            <div className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${panel.divider} ${dragTrailEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 opacity-75'}`}>
              <span>Drag Control</span>
              <span>{dragTrailEnabled ? 'ON' : 'OFF'}</span>
            </div>
            <div className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${panel.divider} ${dragTrailEnabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 opacity-75'}`}>
              <span>Plane Trail</span>
              <span>{dragTrailEnabled ? 'ON' : 'OFF'}</span>
            </div>
          </div>

          {!dragTrailEnabled ? (
            <div className="mt-3 space-y-3">
              <p className={`text-xs leading-relaxed ${panel.mutedText}`}>
                {settings.tenFingerMode === 'steer' ? (
                  <>
                    Show <strong className="text-emerald-400">10 open fingers</strong> (both hands) in
                    the camera to fly <strong className="text-emerald-400">Left, Right, Up &amp; Down</strong>.
                  </>
                ) : (
                  <>
                    Show <strong className="text-emerald-400">10 open fingers</strong> (both hands) in
                    the camera to turn Drag &amp; Trail <strong className="text-emerald-400">ON</strong>.
                    Show 10 fingers again anytime to turn them OFF.
                  </>
                )}
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Detected Fingers</span>
                  <span className="font-mono-num text-emerald-400">{hand.fingerCount} / 10</span>
                </div>
                <div className={`h-2 w-full overflow-hidden rounded-full ${panel.barBg}`}>
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                    style={{
                      width: `${Math.round(
                        Math.max(
                          (hand.fingerCount / 10) * 100,
                          hand.tenFingersProgress * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {settings.tenFingerMode === 'steer' && (
                <button
                  type="button"
                  onClick={() => {
                    setDragTrailEnabled(true);
                    engineRef.current?.setDragControlEnabled(true);
                    engineRef.current?.playPinchClickSound();
                    setGestureNotice('Touch Drag & Trail ON');
                  }}
                  className={`flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border text-xs font-bold cursor-pointer ${panel.subtleSurface}`}
                >
                  <span>Turn Touch Drag &amp; Trail ON</span>
                </button>
              )}

              {!isCamActive && (
                <button
                  type="button"
                  onClick={() => void trackerRef.current?.start()}
                  className={`flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg text-xs font-bold cursor-pointer ${accent.btnBg} ${accent.btnHover} ${accent.btnText}`}
                >
                  <Video className="h-4 w-4" />
                  <span>
                    {settings.tenFingerMode === 'steer'
                      ? 'Open Camera (10-Finger Flight Control)'
                      : 'Open Camera (10 Fingers Toggle)'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Touch Drag Mode</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, touchDragMode: 'any' }))}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      settings.touchDragMode === 'any'
                        ? `${accent.btnBg} ${accent.btnText} border-transparent`
                        : panel.subtleSurface
                    }`}
                  >
                    Any Touch
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, touchDragMode: 'two-finger' }))}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      settings.touchDragMode === 'two-finger'
                        ? `${accent.btnBg} ${accent.btnText} border-transparent`
                        : panel.subtleSurface
                    }`}
                  >
                    2-Finger Only
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold">Steering Sensitivity</span>
                  <span
                    className="font-mono-num font-bold"
                    style={{ color: settings.panelStyle === 'light' ? '#0f172a' : accent.swatchHex }}
                  >
                    {settings.sensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, sensitivity: Number(e.target.value) }))
                  }
                  className="h-2 w-full cursor-pointer"
                  style={{ accentColor: accent.swatchHex }}
                />
              </div>

              {settings.tenFingerMode === 'steer' ? (
                <button
                  type="button"
                  onClick={() => {
                    setDragTrailEnabled(false);
                    engineRef.current?.setDragControlEnabled(false);
                    engineRef.current?.playPinchClickSound();
                    setGestureNotice('Touch Drag & Trail OFF');
                  }}
                  className={`flex min-h-[36px] w-full items-center justify-center rounded-lg border text-xs font-bold cursor-pointer ${panel.subtleSurface}`}
                >
                  Turn Touch Drag &amp; Trail OFF
                </button>
              ) : (
                <div className="flex items-center justify-center pt-1">
                  <span className={`text-[11px] font-medium leading-snug text-center ${panel.mutedText}`}>
                    Show <strong className="text-emerald-400">10 open fingers</strong> in camera again to turn Drag &amp; Trail OFF
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Camera Views, Drag Options, Color Swatch, Zoom, Pause, Restart) */}
      {!hud.webglError && (
        <div
          className="fixed bottom-4 left-1/2 z-20 flex w-[min(96vw,730px)] flex-col items-center transition-transform duration-200 ease-out"
          style={{
            transform: dockOpen
              ? 'translate(-50%, 0)'
              : 'translate(-50%, calc(100% - 34px))',
          }}
        >
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            aria-expanded={dockOpen}
            className={`inline-flex h-[32px] items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${panel.dockTab}`}
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" style={{ color: accent.swatchHex }} />
                <span>Camera & Controls</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </button>

          <div
            className={`flex w-full flex-wrap items-center justify-center gap-2 rounded-xl border px-3 py-2.5 shadow-2xl sm:flex-nowrap sm:justify-between sm:gap-2.5 sm:px-3.5 ${panel.dockSurface}`}
          >
            <div className={`flex items-center gap-1 rounded-lg p-1 ${panel.dockGroup}`}>
              <Camera
                className="mx-1.5 hidden h-3.5 w-3.5 sm:block"
                style={{ color: accent.swatchHex }}
              />
              {CAMERA_MODE_ORDER.map((mode) => {
                const active = hud.cameraMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => engineRef.current?.setCameraMode(mode)}
                    className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? `${accent.btnBg} ${accent.btnText}` : panel.dockInactiveBtn
                    }`}
                  >
                    {CAMERA_LABELS_EN[mode]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Drag & Trail Toggle Status Button (toggled ON/OFF with 10 fingers!) */}
              <button
                type="button"
                onClick={() => setShowDragOptions((v) => !v)}
                aria-label="Toggle drag and 10-finger options"
                title={
                  settings.tenFingerMode === 'steer'
                    ? '10-Finger Plane Steering ON · Open Drag & Trail Options'
                    : dragTrailEnabled
                    ? 'Drag & Trail ON (show 10 fingers to turn OFF)'
                    : 'Drag & Trail OFF (show 10 fingers to turn ON)'
                }
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  showDragOptions
                    ? `${accent.btnBg} ${accent.btnText} border-transparent`
                    : settings.tenFingerMode === 'steer' || dragTrailEnabled
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : panel.subtleSurface
                }`}
              >
                {settings.tenFingerMode === 'steer' || dragTrailEnabled ? (
                  <SlidersHorizontal className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4 text-orange-400" />
                )}
                <span className="hidden sm:inline">
                  {settings.tenFingerMode === 'steer'
                    ? '10F Steer'
                    : dragTrailEnabled
                    ? 'Drag & Trail'
                    : 'Drag Off'}
                </span>
              </button>

              {/* Quick Accent & Airplane Color Cycle Button */}
              <button
                type="button"
                onClick={cycleAccentTheme}
                aria-label="Switch color theme"
                title={`Theme: ${accent.name} (click to switch)`}
                className={`inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border transition shrink-0 cursor-pointer ${panel.subtleSurface}`}
              >
                <span
                  className="h-4 w-4 rounded-full border border-black/25 shadow-inner"
                  style={{ backgroundColor: accent.swatchHex }}
                />
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.cycleCameraZoom()}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${panel.subtleSurface}`}
                title="Switch camera zoom"
              >
                <ZoomIn className="h-4 w-4 text-sky-400" />
                <span className="hidden sm:inline">{CAMERA_ZOOM_LABELS_EN[hud.cameraZoom]}</span>
              </button>

              {(hud.phase === 'playing' || hud.phase === 'paused') && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
                  className={`inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border transition shrink-0 cursor-pointer ${panel.subtleSurface}`}
                >
                  {hud.phase === 'paused' ? (
                    <Play className="h-4 w-4 fill-current" />
                  ) : (
                    <Pause className="h-4 w-4" />
                  )}
                </button>
              )}

              {hud.phase !== 'title' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartGame()}
                  aria-label="Restart level"
                  className={`inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border transition shrink-0 cursor-pointer ${panel.subtleSurface}`}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
