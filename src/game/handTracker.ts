import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HandTrackerEngineMode, HandTrackingUpdate, TenFingerMode } from './types';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],        // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],        // Index
  [5, 9], [9, 10], [10, 11], [11, 12],   // Middle
  [9, 13], [13, 14], [14, 15], [15, 16], // Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17],
];

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const GUIDE_HOLD_MS = 380;
const FIVE_FINGER_HOLD_MS = 1150;
const TEN_FINGER_HOLD_MS = 450;
const GESTURE_COOLDOWN_MS = 1600;
const FIVE_FINGER_COOLDOWN_MS = 2200;
const TEN_FINGER_COOLDOWN_MS = 2200;
const PUMP_COOLDOWN_MS = 140;
const PINCH_ENTER_DIST = 0.056;
const PINCH_EXIT_DIST = 0.082;
const PINCH_COOLDOWN_MS = 320;

function dist2(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export interface HandGestureCallbacks {
  onUpdate: (data: HandTrackingUpdate) => void;
  onThreeFingerShowDrag?: () => void;
  onFourFingerHideDrag?: () => void;
  onFiveFingerRestart?: () => void;
  onFiveFingerBoostPump?: () => void;
  onTenFingersToggleDragTrail?: () => void;
}

/**
 * Live webcam hand tracker powered by MediaPipe HandLandmarker (2 hands, up to 10 fingers).
 * - 10 fingers (both hands open): directly steer the airplane Left/Right/Up/Down ('steer' mode) OR toggle Drag & Trail ('toggle' mode)
 * - 2 fingers (single hand): steer airplane & move virtual screen cursor
 * - Pinch (thumb + index): click UI buttons cleanly with hysteresis
 * - 3 fingers (single hand): show drag options panel
 * - 4 fingers (single hand): hide drag options panel
 * - 5 fingers (single hand): restart game / current level
 * - Mobile-throttled inference so phones stay cool and lag-free.
 */
export class LiveHandTracker {
  private cb: HandGestureCallbacks;

  private videoEl: HTMLVideoElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private engineMode: HandTrackerEngineMode = 'mediapipe';

  private rafId = 0;
  private active = false;
  private lastVideoTime = -1;
  private smoothedX = 0.5;
  private smoothedY = 0.5;
  private hasSmoothed = false;
  private lastEmitTs = 0;

  // Pinch click state
  private isPinching = false;
  private lastPinchClickTs = 0;

  // Gesture hold timers
  private threeFingerStartTs = 0;
  private fourFingerStartTs = 0;
  private guideCooldownUntil = 0;
  private fiveFingerStartTs = 0;
  private restartCooldownUntil = 0;
  private tenFingerStartTs = 0;
  private toggleCooldownUntil = 0;
  private tenFingerMode: TenFingerMode = 'steer';
  private lastTenSteerTs = 0;
  private isTenSteering = false;

  // Rapid 5-finger pump / forward-push Turbo Speed detector
  private prevPalmSpan = 0;
  private lastFingerOpenState = false;
  private lastPumpTs = 0;
  private lastPumpMotionTs = 0;

  // Mobile optimization throttle so phones stay lag-free while running 3D + webcam
  private isMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
  private lastDetectTs = 0;

  // Fallback motion tracker buffer
  private motionCanvas: HTMLCanvasElement | null = null;
  private motionCtx: CanvasRenderingContext2D | null = null;
  private prevMotionFrame: Uint8ClampedArray | null = null;

  constructor(cb: HandGestureCallbacks) {
    this.cb = cb;
  }

  public attachPreview(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
    this.previewCtx = canvas ? canvas.getContext('2d') : null;
  }

  public isRunning(): boolean {
    return this.active;
  }

  public setTenFingerMode(mode: TenFingerMode): void {
    this.tenFingerMode = mode;
    this.tenFingerStartTs = 0;
    this.isTenSteering = false;
  }

  public async start(): Promise<void> {
    if (this.active) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.cb.onUpdate({
        status: 'error',
        engineMode: this.engineMode,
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
        errorMessage: 'Camera is not supported in this browser.',
      });
      return;
    }

    this.cb.onUpdate({
      status: 'starting',
      engineMode: this.engineMode,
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
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: this.isMobile ? 320 : 480 },
          height: { ideal: this.isMobile ? 240 : 360 },
        },
        audio: false,
      });

      this.stream = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');
      await video.play();
      this.videoEl = video;
    } catch (err) {
      const msg =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Camera permission denied. Please allow camera access in your browser.'
          : 'Could not open camera. Please check your camera device.';
      this.cb.onUpdate({
        status: 'error',
        engineMode: this.engineMode,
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
        errorMessage: msg,
      });
      return;
    }

    await this.initDetector();

    this.active = true;
    this.hasSmoothed = false;
    this.lastVideoTime = -1;
    this.threeFingerStartTs = 0;
    this.fourFingerStartTs = 0;
    this.fiveFingerStartTs = 0;
    this.tenFingerStartTs = 0;
    this.isTenSteering = false;
    this.isPinching = false;

    this.cb.onUpdate({
      status: 'ready',
      engineMode: this.engineMode,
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
    });

    this.rafId = requestAnimationFrame(this.loop);
  }

  private async initDetector(): Promise<void> {
    if (this.handLandmarker) {
      this.engineMode = 'mediapipe';
      return;
    }

    try {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      try {
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.42,
        });
      } catch {
        this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.45,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.42,
        });
      }
      this.engineMode = 'mediapipe';
    } catch {
      this.engineMode = 'motion';
      const mc = document.createElement('canvas');
      mc.width = 64;
      mc.height = 48;
      this.motionCanvas = mc;
      this.motionCtx = mc.getContext('2d', { willReadFrequently: true });
      this.prevMotionFrame = null;
    }
  }

  private loop = (ts: number): void => {
    if (!this.active || !this.videoEl) return;

    const video = this.videoEl;
    const minDetectInterval = this.isMobile ? 55 : 22;
    if (
      video.readyState >= 2 &&
      video.currentTime !== this.lastVideoTime &&
      ts - this.lastDetectTs >= minDetectInterval
    ) {
      this.lastVideoTime = video.currentTime;
      this.lastDetectTs = ts;

      const canvas = this.previewCanvas;
      const ctx = this.previewCtx;
      const cw = canvas ? canvas.width : 320;
      const ch = canvas ? canvas.height : 240;

      if (ctx && canvas) {
        ctx.save();
        ctx.clearRect(0, 0, cw, ch);
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, cw, ch);
        ctx.restore();
      }

      if (this.engineMode === 'mediapipe' && this.handLandmarker) {
        this.processMediaPipe(video, ts, ctx, cw, ch);
      } else {
        this.processMotionFallback(video, ts, ctx, cw, ch);
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private processMediaPipe(
    video: HTMLVideoElement,
    ts: number,
    ctx: CanvasRenderingContext2D | null,
    cw: number,
    ch: number
  ): void {
    if (!this.handLandmarker) return;

    let result;
    try {
      result = this.handLandmarker.detectForVideo(video, ts);
    } catch {
      return;
    }

    const hands = result.landmarks ?? [];
    if (hands.length === 0 || !hands[0] || hands[0].length < 21) {
      this.threeFingerStartTs = 0;
      this.fourFingerStartTs = 0;
      this.fiveFingerStartTs = 0;
      this.tenFingerStartTs = 0;
      this.isTenSteering = false;
      this.isPinching = false;
      if (ts - this.lastEmitTs > 120) {
        this.lastEmitTs = ts;
        this.cb.onUpdate({
          status: 'ready',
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
          normX: this.smoothedX,
          normY: this.smoothedY,
          errorMessage: null,
        });
      }
      return;
    }

    const mirror = (lm: { x: number; y: number }) => ({ x: 1 - lm.x, y: lm.y });
    const analyzeHand = (lms: Array<{ x: number; y: number }>) => {
      const wrist = mirror(lms[0]);
      const thumbTip = mirror(lms[4]);
      const thumbIp = mirror(lms[3]);
      const indexMcp = mirror(lms[5]);
      const indexPip = mirror(lms[6]);
      const indexTip = mirror(lms[8]);
      const middlePip = mirror(lms[10]);
      const middleTip = mirror(lms[12]);
      const ringPip = mirror(lms[14]);
      const ringTip = mirror(lms[16]);
      const pinkyMcp = mirror(lms[17]);
      const pinkyPip = mirror(lms[18]);
      const pinkyTip = mirror(lms[20]);

      const isExtended = (tip: { x: number; y: number }, pip: { x: number; y: number }) =>
        dist2(tip.x, tip.y, wrist.x, wrist.y) > dist2(pip.x, pip.y, wrist.x, wrist.y) * 1.09;

      const indexUp = isExtended(indexTip, indexPip);
      const middleUp = isExtended(middleTip, middlePip);
      const ringUp = isExtended(ringTip, ringPip);
      const pinkyUp = isExtended(pinkyTip, pinkyPip);
      const thumbUp =
        dist2(thumbTip.x, thumbTip.y, pinkyMcp.x, pinkyMcp.y) >
          dist2(thumbIp.x, thumbIp.y, pinkyMcp.x, pinkyMcp.y) * 1.12 &&
        dist2(thumbTip.x, thumbTip.y, indexMcp.x, indexMcp.y) > 0.06;

      const count =
        (thumbUp ? 1 : 0) +
        (indexUp ? 1 : 0) +
        (middleUp ? 1 : 0) +
        (ringUp ? 1 : 0) +
        (pinkyUp ? 1 : 0);

      const middleMcp = mirror(lms[9]);
      const palmCenter = {
        x: (wrist.x + middleMcp.x) * 0.5,
        y: (wrist.y + middleMcp.y) * 0.5,
      };

      const palmSpan = dist2(wrist.x, wrist.y, middleMcp.x, middleMcp.y);

      return {
        lms,
        count,
        thumbUp,
        indexUp,
        middleUp,
        ringUp,
        pinkyUp,
        thumbTip,
        indexTip,
        middleTip,
        ringTip,
        pinkyTip,
        palmCenter,
        palmSpan,
      };
    };

    const analyzed = hands.filter((h) => h && h.length >= 21).slice(0, 2).map(analyzeHand);
    const totalFingerCount = analyzed.reduce((sum, h) => sum + h.count, 0);
    const primary = analyzed[0];
    const singleHand = analyzed.length === 1;

    // 10 fingers (both hands open):
    // - In 'steer' mode: directly steer the airplane Left / Right / Up / Down in real time
    // - In 'toggle' mode: hold briefly to toggle Drag Controls & Plane Trail ON/OFF
    let tenFingersProgress = 0;
    let tenFingersSteering = false;
    if (this.tenFingerMode === 'steer') {
      this.tenFingerStartTs = 0;
      if (analyzed.length === 2 && totalFingerCount === 10) {
        this.isTenSteering = true;
        this.lastTenSteerTs = ts;
        tenFingersSteering = true;
      } else if (
        this.isTenSteering &&
        analyzed.length === 2 &&
        totalFingerCount >= 9 &&
        ts - this.lastTenSteerTs < 360
      ) {
        tenFingersSteering = true;
      } else {
        this.isTenSteering = false;
      }
    } else {
      this.isTenSteering = false;
      if (totalFingerCount === 10 && analyzed.length === 2 && ts >= this.toggleCooldownUntil) {
        if (this.tenFingerStartTs === 0) this.tenFingerStartTs = ts;
        const held = ts - this.tenFingerStartTs;
        tenFingersProgress = Math.min(1, held / TEN_FINGER_HOLD_MS);
        if (held >= TEN_FINGER_HOLD_MS) {
          this.tenFingerStartTs = 0;
          this.toggleCooldownUntil = ts + TEN_FINGER_COOLDOWN_MS;
          tenFingersProgress = 0;
          this.cb.onTenFingersToggleDragTrail?.();
        }
      } else {
        this.tenFingerStartTs = 0;
      }
    }

    // Pinch detection on primary hand (Thumb Tip #4 <-> Index Tip #8)
    const pinchDist = dist2(primary.thumbTip.x, primary.thumbTip.y, primary.indexTip.x, primary.indexTip.y);
    let pinchJustStarted = false;
    if (singleHand && primary.count < 4) {
      if (!this.isPinching && pinchDist < PINCH_ENTER_DIST) {
        this.isPinching = true;
        if (ts - this.lastPinchClickTs > PINCH_COOLDOWN_MS) {
          pinchJustStarted = true;
          this.lastPinchClickTs = ts;
        }
      } else if (this.isPinching && pinchDist > PINCH_EXIT_DIST) {
        this.isPinching = false;
      }
    } else {
      this.isPinching = false;
    }

    // 3 fingers (single hand) -> Show Drag Options
    if (singleHand && primary.count === 3 && !this.isPinching && ts >= this.guideCooldownUntil) {
      if (this.threeFingerStartTs === 0) this.threeFingerStartTs = ts;
      if (ts - this.threeFingerStartTs >= GUIDE_HOLD_MS) {
        this.threeFingerStartTs = 0;
        this.guideCooldownUntil = ts + GESTURE_COOLDOWN_MS;
        this.cb.onThreeFingerShowDrag?.();
      }
    } else {
      this.threeFingerStartTs = 0;
    }

    // 4 fingers (single hand) -> Hide Drag Options
    if (singleHand && primary.count === 4 && ts >= this.guideCooldownUntil) {
      if (this.fourFingerStartTs === 0) this.fourFingerStartTs = ts;
      if (ts - this.fourFingerStartTs >= GUIDE_HOLD_MS) {
        this.fourFingerStartTs = 0;
        this.guideCooldownUntil = ts + GESTURE_COOLDOWN_MS;
        this.cb.onFourFingerHideDrag?.();
      }
    } else {
      this.fourFingerStartTs = 0;
    }

    // Fast 5-finger pump / push-push gesture -> TURBO SPEED BOOST!
    // Detected either by rapidly opening/closing fingers (<=2 <-> >=4) OR pumping palm forward fast toward camera
    let turboPumpActive = ts - this.lastPumpMotionTs < 420;
    const isOpenFive = primary.count >= 4;
    if (singleHand) {
      const palmDelta = this.prevPalmSpan > 0 ? primary.palmSpan - this.prevPalmSpan : 0;
      const openPulse = isOpenFive && !this.lastFingerOpenState;
      const pushPulse = isOpenFive && Math.abs(palmDelta) > 0.014;
      if ((openPulse || pushPulse) && ts - this.lastPumpTs >= PUMP_COOLDOWN_MS) {
        this.lastPumpTs = ts;
        this.lastPumpMotionTs = ts;
        this.fiveFingerStartTs = 0; // Pumping suppresses restart!
        turboPumpActive = true;
        this.cb.onFiveFingerBoostPump?.();
      }
      this.prevPalmSpan = primary.palmSpan;
      this.lastFingerOpenState = isOpenFive;
    } else {
      this.prevPalmSpan = 0;
      this.lastFingerOpenState = false;
    }

    // 5 fingers held COMPLETELY STILL (single hand, no rapid pump) -> Restart current level
    let fiveFingersProgress = 0;
    const stillFive = singleHand && primary.count === 5 && !turboPumpActive && ts - this.lastPumpMotionTs > 500;
    if (stillFive && ts >= this.restartCooldownUntil) {
      if (this.fiveFingerStartTs === 0) this.fiveFingerStartTs = ts;
      const held = ts - this.fiveFingerStartTs;
      fiveFingersProgress = Math.min(1, held / FIVE_FINGER_HOLD_MS);
      if (held >= FIVE_FINGER_HOLD_MS) {
        this.fiveFingerStartTs = 0;
        this.restartCooldownUntil = ts + FIVE_FINGER_COOLDOWN_MS;
        fiveFingersProgress = 0;
        this.cb.onFiveFingerRestart?.();
      }
    } else {
      this.fiveFingerStartTs = 0;
    }

    // Pointer/steering point on primary hand
    let f1 = primary.indexTip;
    let f2 = primary.indexTip;
    let twoFingersDetected = false;

    if (this.isPinching) {
      f1 = primary.thumbTip;
      f2 = primary.indexTip;
    } else if (singleHand && primary.count === 2) {
      if (primary.indexUp && primary.middleUp) {
        f1 = primary.indexTip;
        f2 = primary.middleTip;
      } else if (primary.indexUp && primary.thumbUp) {
        f1 = primary.thumbTip;
        f2 = primary.indexTip;
      } else if (primary.thumbUp && primary.pinkyUp) {
        f1 = primary.thumbTip;
        f2 = primary.pinkyTip;
      } else {
        const raised = [
          primary.thumbUp ? primary.thumbTip : null,
          primary.indexUp ? primary.indexTip : null,
          primary.middleUp ? primary.middleTip : null,
          primary.ringUp ? primary.ringTip : null,
          primary.pinkyUp ? primary.pinkyTip : null,
        ].filter(Boolean) as Array<{ x: number; y: number }>;
        if (raised.length >= 2) {
          f1 = raised[0];
          f2 = raised[1];
        }
      }
      twoFingersDetected = true;
    }

    let rawMidX = (f1.x + f2.x) * 0.5;
    let rawMidY = (f1.y + f2.y) * 0.5;

    // When steering with 10 fingers (both hands), use the ultra-steady midpoint between both palms
    if (tenFingersSteering && analyzed.length === 2) {
      rawMidX = (analyzed[0].palmCenter.x + analyzed[1].palmCenter.x) * 0.5;
      rawMidY = (analyzed[0].palmCenter.y + analyzed[1].palmCenter.y) * 0.5;
    }

    const alpha = tenFingersSteering ? 0.42 : this.isPinching ? 0.4 : 0.3;
    if (!this.hasSmoothed) {
      this.smoothedX = rawMidX;
      this.smoothedY = rawMidY;
      this.hasSmoothed = true;
    } else {
      this.smoothedX += (rawMidX - this.smoothedX) * alpha;
      this.smoothedY += (rawMidY - this.smoothedY) * alpha;
    }

    // Draw live skeletons for ALL detected hands (1 or 2 hands)
    if (ctx) {
      const strokeColor =
        totalFingerCount === 10
          ? 'rgba(52, 211, 153, 0.96)'
          : singleHand && primary.count === 5
          ? 'rgba(251, 146, 60, 0.9)'
          : singleHand && (primary.count === 3 || primary.count === 4)
          ? 'rgba(56, 189, 248, 0.9)'
          : this.isPinching
          ? 'rgba(52, 211, 153, 0.92)'
          : 'rgba(125, 211, 252, 0.6)';

      for (const h of analyzed) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = totalFingerCount === 10 || h.count >= 3 || this.isPinching ? 2 : 1.5;
        ctx.beginPath();
        for (const [a, b] of HAND_CONNECTIONS) {
          const pa = mirror(h.lms[a]);
          const pb = mirror(h.lms[b]);
          ctx.moveTo(pa.x * cw, pa.y * ch);
          ctx.lineTo(pb.x * cw, pb.y * ch);
        }
        ctx.stroke();

        if (totalFingerCount === 10 || h.count === 5) {
          const tipColor = totalFingerCount === 10 ? '#34d399' : '#fb923c';
          const tipFill = totalFingerCount === 10 ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 146, 60, 0.45)';
          [h.thumbTip, h.indexTip, h.middleTip, h.ringTip, h.pinkyTip].forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt.x * cw, pt.y * ch, 6.2, 0, Math.PI * 2);
            ctx.fillStyle = tipFill;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = tipColor;
            ctx.stroke();
          });
        }
      }

      if (tenFingersSteering && analyzed.length === 2) {
        const p0 = analyzed[0].palmCenter;
        const p1 = analyzed[1].palmCenter;
        ctx.beginPath();
        ctx.moveTo(p0.x * cw, p0.y * ch);
        ctx.lineTo(p1.x * cw, p1.y * ch);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#6ee7b7';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else if (this.isPinching) {
        ctx.beginPath();
        ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.42)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#34d399';
        ctx.stroke();
      } else if (twoFingersDetected) {
        [f1, f2].forEach((pt) => {
          ctx.beginPath();
          ctx.arc(pt.x * cw, pt.y * ch, 7, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.3)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
        });
        ctx.beginPath();
        ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }

    if (pinchJustStarted || ts - this.lastEmitTs > 28) {
      this.lastEmitTs = ts;
      this.cb.onUpdate({
        status: 'ready',
        engineMode: 'mediapipe',
        detected: true,
        handsDetected: analyzed.length,
        twoFingersDetected,
        tenFingersSteering,
        fingerCount: totalFingerCount,
        isPinching: this.isPinching,
        pinchJustStarted,
        fiveFingersProgress,
        tenFingersProgress,
        turboPumpActive,
        normX: this.smoothedX,
        normY: this.smoothedY,
        errorMessage: null,
      });
    }
  }

  private processMotionFallback(
    video: HTMLVideoElement,
    ts: number,
    ctx: CanvasRenderingContext2D | null,
    cw: number,
    ch: number
  ): void {
    const mc = this.motionCanvas;
    const mCtx = this.motionCtx;
    if (!mc || !mCtx) return;

    const mw = mc.width;
    const mh = mc.height;
    mCtx.save();
    mCtx.translate(mw, 0);
    mCtx.scale(-1, 1);
    mCtx.drawImage(video, 0, 0, mw, mh);
    mCtx.restore();

    const frame = mCtx.getImageData(0, 0, mw, mh).data;
    if (!this.prevMotionFrame) {
      this.prevMotionFrame = new Uint8ClampedArray(frame);
      return;
    }

    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = (y * mw + x) * 4;
        const diff =
          Math.abs(frame[i] - this.prevMotionFrame[i]) +
          Math.abs(frame[i + 1] - this.prevMotionFrame[i + 1]) +
          Math.abs(frame[i + 2] - this.prevMotionFrame[i + 2]);
        if (diff > 68) {
          sumX += x / mw;
          sumY += y / mh;
          count++;
        }
      }
    }
    this.prevMotionFrame.set(frame);

    const detected = count > 24;
    if (detected) {
      const mx = sumX / count;
      const my = sumY / count;
      this.smoothedX += (mx - this.smoothedX) * 0.25;
      this.smoothedY += (my - this.smoothedY) * 0.25;
    }

    if (ctx && detected) {
      ctx.beginPath();
      ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 12, 0, Math.PI * 2);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(this.smoothedX * cw, this.smoothedY * ch, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    }

    if (ts - this.lastEmitTs > 40) {
      this.lastEmitTs = ts;
      this.cb.onUpdate({
        status: 'ready',
        engineMode: 'motion',
        detected,
        handsDetected: detected ? 1 : 0,
        twoFingersDetected: detected,
        tenFingersSteering: false,
        fingerCount: detected ? 1 : 0,
        isPinching: false,
        pinchJustStarted: false,
        fiveFingersProgress: 0,
        tenFingersProgress: 0,
        turboPumpActive: false,
        normX: this.smoothedX,
        normY: this.smoothedY,
        errorMessage: null,
      });
    }
  }

  public stop(): void {
    this.active = false;
    this.threeFingerStartTs = 0;
    this.fourFingerStartTs = 0;
    this.fiveFingerStartTs = 0;
    this.tenFingerStartTs = 0;
    this.isTenSteering = false;
    this.isPinching = false;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;

    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    this.prevMotionFrame = null;
    this.hasSmoothed = false;

    this.cb.onUpdate({
      status: 'off',
      engineMode: this.engineMode,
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
    });
  }

  public dispose(): void {
    this.stop();
    try {
      this.handLandmarker?.close();
    } catch {
      // Safe cleanup
    }
    this.handLandmarker = null;
    this.previewCanvas = null;
    this.previewCtx = null;
  }
}
