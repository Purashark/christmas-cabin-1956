import type { GestureFrame, GestureKind } from '../types';
import { resolvePublicUrl } from '../utils/assetUrl';

interface Landmark {
  x: number;
  y: number;
  z: number;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

/** 手势映射与防抖参数（集中可调） */
export const GESTURE_TUNING = {
  /** 手部有效活动区间（摄像头归一化坐标），映射到屏幕 [0, 1] 并 clamp */
  comfortMin: 0.14,
  comfortMax: 0.86,
  /** MediaPipe 检测最小间隔（ms），~30FPS 保证捏合与光标响应干脆 */
  detectIntervalMs: 33,
  /** One-Euro 自适应滤波参数（常规瞄准：慢稳快灵） */
  oneEuroMinCutoff: 1.15,
  oneEuroBeta: 4.5,
  oneEuroDCutoff: 1.0,
  /** 预捏合/捏合瞬间进一步压低截止频率，锁定准星防合指偏移 */
  oneEuroPinchMinCutoff: 0.5,
  oneEuroPinchBeta: 1.25,
  /** 掌长归一化下限（防除零与过远手掌噪声放大） */
  minPalmSize: 0.055,
  /** 捏合迟滞（指尖 2D 距离 / 掌长）：自然轻触即进，明显拉开才退 */
  pinchEnterRatio: 0.42,
  pinchExitRatio: 0.62,
  /** 进入捏合连续稳定时长（ms，约 2~3 帧） */
  pinchEnterMs: 45,
  /** 退出捏合连续稳定时长（ms，防止拇指食指遮挡瞬间跳断） */
  pinchExitMs: 140,
  /** 松开捏合后的模式切换冷却锁（ms），杜绝松手误触星河/握拳/换主题 */
  pinchReleaseCooldownMs: 450,
  /** 摄像头偶发丢手保持时长（ms，约 1~4 帧），不立即重置手势与准星 */
  lostGraceMs: 180,
  /** 预捏合判定（手指开始靠拢） */
  pinchArm: 0.56,
  pinchDisarm: 0.66,
  /** 预捏合期间手部仍在移动则刷新预捏合时间戳 */
  armMoveRefresh: 0.032,
  /** 切换形态类手势连续蓄力确认时长（ms） */
  openHoldMs: 300,
  fistHoldMs: 300,
  victoryHoldMs: 340,
  pointHoldMs: 120,
  noneHoldMs: 90,
  /** 兼容保留字段 */
  pinchPress: 0.42,
  pinchRelease: 0.62,
} as const;

/** One-Euro 自适应低通滤波器（慢速稳如磐石、快速挥手零拖尾） */
class OneEuroFilter {
  private xPrev = 0;
  private dxPrev = 0;
  private initialized = false;

  reset(): void {
    this.initialized = false;
    this.xPrev = 0;
    this.dxPrev = 0;
  }

  filter(x: number, dtSec: number, minCutoff: number, beta: number, dCutoff: number): number {
    if (!this.initialized) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.initialized = true;
      return x;
    }
    const dt = Math.max(0.008, Math.min(0.2, dtSec));
    const dx = (x - this.xPrev) / dt;
    const aD = OneEuroFilter.alpha(dCutoff, dt);
    const edx = aD * dx + (1 - aD) * this.dxPrev;
    const cutoff = Math.max(0.05, minCutoff + beta * Math.abs(edx));
    const aX = OneEuroFilter.alpha(cutoff, dt);
    const xHat = aX * x + (1 - aX) * this.xPrev;
    this.xPrev = xHat;
    this.dxPrev = edx;
    return xHat;
  }

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * Math.max(0.001, cutoff));
    return 1 / (1 + tau / dt);
  }
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const createIdleFrame = (): GestureFrame => ({
  active: false,
  detected: false,
  gesture: 'none',
  palmX: 0,
  palmY: 0,
  pinchStrength: 0,
  confidence: 0,
  cursorX: 0.5,
  cursorY: 0.5,
  pinching: false,
  pinchArmMs: 0,
  openness: 0.5,
  velX: 0,
  velY: 0,
  handCount: 0,
  twoHandSpan: 0,
  twoHandDelta: 0,
  twoHandCenterX: 0.5,
  twoHandCenterY: 0.5,
  pointerX: 0.5,
  pointerY: 0.5,
});

type GestureStatusCallback = (status: {
  running: boolean;
  loading: boolean;
  error?: string;
  gesture: GestureKind;
}) => void;

export class HandGestureController {
  private video: HTMLVideoElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private startToken = 0;
  private landmarker: {
    detectForVideo: (video: HTMLVideoElement, timestampMs: number) => { landmarks?: Landmark[][] };
    close?: () => void;
  } | null = null;

  private running = false;
  private loading = false;
  private rafId = 0;
  private lastDetectMs = 0;

  private cursorX = 0.5;
  private cursorY = 0.5;
  private pointerX = 0.5;
  private pointerY = 0.5;
  private velX = 0;
  private velY = 0;
  private openness = 0.5;
  private hasCursor = false;
  private hasHand = false;
  private lastHandSeenMs = 0;
  private lastProcessMs = 0;
  private prevTwoHandSpan = 0;
  private smoothTwoHandSpan = 0;
  private hasTwoHands = false;
  private pinching = false;
  private pinchEnterSince = 0;
  private pinchExitSince = 0;
  private modeCooldownUntil = 0;
  private pinchArmed = false;
  private pinchArmMs = 0;
  private stableGesture: GestureKind = 'none';
  private pendingGesture: GestureKind = 'none';
  private pendingSince = 0;

  private readonly cursorFilterX = new OneEuroFilter();
  private readonly cursorFilterY = new OneEuroFilter();
  private readonly pointerFilterX = new OneEuroFilter();
  private readonly pointerFilterY = new OneEuroFilter();

  private latestFrame: GestureFrame = createIdleFrame();

  private statusListeners = new Set<GestureStatusCallback>();

  attachPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
    this.previewCtx = canvas ? canvas.getContext('2d') : null;
  }

  onStatusChange(cb: GestureStatusCallback): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private emitStatus(error?: string): void {
    for (const cb of this.statusListeners) {
      cb({
        running: this.running,
        loading: this.loading,
        error,
        gesture: this.latestFrame.gesture,
      });
    }
  }

  isRunning(): boolean {
    return this.running;
  }

  isLoading(): boolean {
    return this.loading;
  }

  getFrame(): GestureFrame {
    return this.latestFrame;
  }

  async start(): Promise<boolean> {
    if (this.running || this.loading) return this.running;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.emitStatus('当前浏览器不支持摄像头接口，已自动使用鼠标/触控手势模式');
      return false;
    }

    const token = ++this.startToken;
    this.loading = true;
    this.emitStatus();

    const releaseStream = (s: MediaStream | null) => {
      if (!s) return;
      for (const track of s.getTracks()) {
        track.stop();
      }
    };

    try {
      // 1. Acquire lightweight 320x240 webcam feed first
      const acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
        audio: false,
      });
      if (token !== this.startToken) {
        releaseStream(acquiredStream);
        return false;
      }
      this.stream = acquiredStream;

      const video = document.createElement('video');
      video.srcObject = acquiredStream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      if (token !== this.startToken) {
        video.pause();
        video.srcObject = null;
        releaseStream(acquiredStream);
        if (this.stream === acquiredStream) this.stream = null;
        return false;
      }
      this.video = video;

      // 2. Dynamically lazy-import @mediapipe/tasks-vision from local self-hosted WASM & model (zero external CDN required)
      if (!this.landmarker) {
        const visionMod = await import('@mediapipe/tasks-vision');
        if (token !== this.startToken) return false;
        const wasmRoot = resolvePublicUrl('/mediapipe/wasm').replace(/\/+$/, '');
        const modelPath = resolvePublicUrl('/mediapipe/hand_landmarker.task');
        const fileset = await visionMod.FilesetResolver.forVisionTasks(wasmRoot);
        if (token !== this.startToken) return false;

        const createLandmarker = (delegate: 'GPU' | 'CPU') =>
          visionMod.HandLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.5,
          });

        let created: Awaited<ReturnType<typeof createLandmarker>>;
        try {
          created = await createLandmarker('GPU');
        } catch {
          // Graceful fallback to CPU delegate for ultrabook iGPUs or older WebGL drivers
          created = await createLandmarker('CPU');
        }
        if (token !== this.startToken) {
          created.close();
          return false;
        }
        this.landmarker = created;
      }

      if (token !== this.startToken) return false;
      this.loading = false;
      this.running = true;
      this.latestFrame.active = true;
      this.emitStatus();
      this.loop();
      return true;
    } catch (err) {
      if (token !== this.startToken) return false;
      this.stop();
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '摄像头权限未开启，可随时使用鼠标拖拽与底部快捷手势体验全部特效'
          : '手势模型或摄像头不可用（无设备/权限受限），已平滑降级为鼠标/触控手势模式';
      this.emitStatus(msg);
      return false;
    }
  }

  stop(): void {
    this.startToken++;
    this.running = false;
    this.loading = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    if (this.previewCtx && this.previewCanvas) {
      this.previewCtx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
    }
    this.latestFrame = createIdleFrame();
    this.hasCursor = false;
    this.hasHand = false;
    this.lastHandSeenMs = 0;
    this.lastProcessMs = 0;
    this.hasTwoHands = false;
    this.velX = 0;
    this.velY = 0;
    this.openness = 0.5;
    this.prevTwoHandSpan = 0;
    this.smoothTwoHandSpan = 0;
    this.modeCooldownUntil = 0;
    this.resetPinchState();
    this.cursorFilterX.reset();
    this.cursorFilterY.reset();
    this.pointerFilterX.reset();
    this.pointerFilterY.reset();
    this.stableGesture = 'none';
    this.pendingGesture = 'none';
    this.pendingSince = 0;
    this.emitStatus();
  }

  private loop = (): void => {
    if (!this.running || !this.video || !this.landmarker) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    // ~30 FPS 轻量检测，保证 60 FPS WebGL 流畅同时提升捏合与准星跟手度
    if (now - this.lastDetectMs < GESTURE_TUNING.detectIntervalMs || this.video.readyState < 2) return;
    this.lastDetectMs = now;

    try {
      const res = this.landmarker.detectForVideo(this.video, now);
      const hands = (res.landmarks ?? []).filter((h) => h && h.length >= 21);

      if (hands.length > 0) {
        this.hasHand = true;
        this.lastHandSeenMs = now;
        this.processLandmarks(hands, now);
        this.drawPreview(hands);
      } else if (this.hasHand && now - this.lastHandSeenMs <= GESTURE_TUNING.lostGraceMs) {
        // 偶发 1~3 帧丢手宽容保持：冻结位置与捏合态，仅归零瞬时速度避免乱甩
        this.velX = 0;
        this.velY = 0;
        this.latestFrame.velX = 0;
        this.latestFrame.velY = 0;
        this.latestFrame.twoHandDelta = 0;
        this.drawPreview([]);
      } else {
        this.hasHand = false;
        this.hasCursor = false;
        this.hasTwoHands = false;
        this.lastProcessMs = 0;
        this.velX = 0;
        this.velY = 0;
        this.latestFrame.detected = false;
        this.latestFrame.pinchStrength = 0;
        this.latestFrame.handCount = 0;
        this.latestFrame.velX = 0;
        this.latestFrame.velY = 0;
        this.latestFrame.twoHandSpan = 0;
        this.latestFrame.twoHandDelta = 0;
        this.resetPinchState();
        this.cursorFilterX.reset();
        this.cursorFilterY.reset();
        this.pointerFilterX.reset();
        this.pointerFilterY.reset();
        this.latestFrame.pinching = false;
        this.latestFrame.pinchArmMs = 0;
        this.stableGesture = 'none';
        this.pendingGesture = 'none';
        this.pendingSince = now;
        if (this.latestFrame.gesture !== 'none') {
          this.latestFrame.gesture = 'none';
          this.emitStatus();
        }
        this.drawPreview([]);
      }
    } catch {
      // Keep running smoothly on occasional frame hiccup
    }
  };

  private resetPinchState(): void {
    this.pinching = false;
    this.pinchEnterSince = 0;
    this.pinchExitSince = 0;
    this.pinchArmed = false;
    this.pinchArmMs = 0;
  }

  private processLandmarks(hands: Landmark[][], now: number): void {
    const T = GESTURE_TUNING;
    const span = T.comfortMax - T.comfortMin;
    const dtSec = this.lastProcessMs > 0 ? Math.max(0.012, Math.min(0.16, (now - this.lastProcessMs) / 1000)) : 0.034;
    this.lastProcessMs = now;

    // 多手时优先追踪距离上一帧光标最近的那只主手，避免双手进出画面时主光标来回跳闪
    let primaryHand = hands[0];
    if (hands.length >= 2 && this.hasCursor) {
      let bestDist = Infinity;
      for (const h of hands) {
        const ax = (h[0].x + h[5].x + h[17].x) / 3;
        const ay = (h[0].y + h[5].y + h[17].y) / 3;
        const mx = clamp01((1 - ax - T.comfortMin) / span);
        const my = clamp01((ay - T.comfortMin) / span);
        const d = Math.hypot(mx - this.cursorX, my - this.cursorY);
        if (d < bestDist) {
          bestDist = d;
          primaryHand = h;
        }
      }
    }

    const lm = primaryHand;
    const wrist = lm[0];
    const midMcp = lm[9];
    // 手掌尺度归一化：结合手腕→中指根长度与掌宽保底（防倾角缩短与除零）
    const d09 = Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y);
    const d517 = Math.hypot(lm[5].x - lm[17].x, lm[5].y - lm[17].y);
    const palmSize = Math.max(T.minPalmSize, d09, d517 * 1.05);

    // 1. 稳定掌心锚点：手腕(0)、食指根(5)、小指根(17)三角中心，彻底不受拇指/食指捏合弯折拉偏
    const anchorX = (lm[0].x + lm[5].x + lm[17].x) / 3;
    const anchorY = (lm[0].y + lm[5].y + lm[17].y) / 3;

    // 2. 镜像 X 并做舒适区缩放 -> [0, 1]
    const targetX = clamp01((1 - anchorX - T.comfortMin) / span);
    const targetY = clamp01((anchorY - T.comfortMin) / span);

    // 3. 捏合比值（按掌长归一化），远近手距灵敏度完全一致
    const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / palmSize;
    const pinchStrength = clamp01(1 - (pinchRatio - 0.3) / 0.44);

    // 4. One-Euro 自适应低通滤波 + 瞬时速度提取
    const prevCursorX = this.cursorX;
    const prevCursorY = this.cursorY;
    const useTightFilter = this.pinching || this.pinchArmed;
    const minCut = useTightFilter ? T.oneEuroPinchMinCutoff : T.oneEuroMinCutoff;
    const beta = useTightFilter ? T.oneEuroPinchBeta : T.oneEuroBeta;

    if (!this.hasCursor) {
      this.cursorFilterX.reset();
      this.cursorFilterY.reset();
      this.pointerFilterX.reset();
      this.pointerFilterY.reset();
      this.cursorX = this.cursorFilterX.filter(targetX, dtSec, minCut, beta, T.oneEuroDCutoff);
      this.cursorY = this.cursorFilterY.filter(targetY, dtSec, minCut, beta, T.oneEuroDCutoff);
      this.pointerX = this.cursorX;
      this.pointerY = this.cursorY;
      this.hasCursor = true;
    } else {
      this.cursorX = clamp01(this.cursorFilterX.filter(targetX, dtSec, minCut, beta, T.oneEuroDCutoff));
      this.cursorY = clamp01(this.cursorFilterY.filter(targetY, dtSec, minCut, beta, T.oneEuroDCutoff));
    }

    const moveSpeed = Math.hypot(this.cursorX - prevCursorX, this.cursorY - prevCursorY);
    const instVx = (this.cursorX - prevCursorX) / dtSec;
    const instVy = (this.cursorY - prevCursorY) / dtSec;
    this.velX += (instVx - this.velX) * 0.34;
    this.velY += (instVy - this.velY) * 0.34;

    // 5. 逐指伸展判定（精准区分 open / fist / point / victory）
    const isExtended = (tipIdx: number, pipIdx: number): boolean => {
      const tipD = Math.hypot(lm[tipIdx].x - wrist.x, lm[tipIdx].y - wrist.y);
      const pipD = Math.hypot(lm[pipIdx].x - wrist.x, lm[pipIdx].y - wrist.y);
      return tipD > pipD * 1.12;
    };
    const indexExt = isExtended(8, 6);
    const middleExt = isExtended(12, 10);
    const ringExt = isExtended(16, 14);
    const pinkyExt = isExtended(20, 18);
    const thumbTipD = Math.hypot(lm[4].x - lm[17].x, lm[4].y - lm[17].y);
    const thumbIpD = Math.hypot(lm[3].x - lm[17].x, lm[3].y - lm[17].y);
    const thumbExt = thumbTipD > thumbIpD * 1.08;

    const extended =
      (indexExt ? 1 : 0) +
      (middleExt ? 1 : 0) +
      (ringExt ? 1 : 0) +
      (pinkyExt ? 1 : 0) +
      (thumbExt ? 1 : 0);

    // 连续手掌张开程度（0=紧握拳，1=完全张开）
    const avgTipNorm =
      (Math.hypot(lm[8].x - wrist.x, lm[8].y - wrist.y) +
        Math.hypot(lm[12].x - wrist.x, lm[12].y - wrist.y) +
        Math.hypot(lm[16].x - wrist.x, lm[16].y - wrist.y) +
        Math.hypot(lm[20].x - wrist.x, lm[20].y - wrist.y)) /
      (4 * palmSize);
    const rawOpenness = clamp01((avgTipNorm - 0.92) / 0.92);
    this.openness += (rawOpenness - this.openness) * 0.28;

    // 捏合双阈值迟滞 + 时间防抖（自然轻触即进，允许其余三指放松弯曲，绝不因紧握拳误进捏合）
    const indexTipToMcp = Math.hypot(lm[8].x - lm[5].x, lm[8].y - lm[5].y) / palmSize;
    const pinchCanEnter = extended >= 1 && (middleExt || ringExt || pinkyExt || indexTipToMcp > 0.42);
    const wasPinching = this.pinching;

    if (!this.pinching) {
      if (pinchCanEnter && pinchRatio < T.pinchEnterRatio) {
        if (this.pinchEnterSince === 0) this.pinchEnterSince = now;
        if (now - this.pinchEnterSince >= T.pinchEnterMs) {
          this.pinching = true;
          this.pinchExitSince = 0;
        }
      } else {
        this.pinchEnterSince = 0;
      }
    } else {
      if (pinchRatio > T.pinchExitRatio) {
        if (this.pinchExitSince === 0) this.pinchExitSince = now;
        if (now - this.pinchExitSince >= T.pinchExitMs) {
          this.pinching = false;
          this.pinchEnterSince = 0;
          this.pinchExitSince = 0;
        }
      } else {
        this.pinchExitSince = 0;
      }
    }

    // 松开捏合瞬间启动 450ms 模式冷却锁，彻底根治「松手炸成星河 / 误触发握拳换色」
    if (wasPinching && !this.pinching) {
      this.modeCooldownUntil = now + T.pinchReleaseCooldownMs;
      this.pendingGesture = 'none';
      this.pendingSince = now;
      this.stableGesture = 'none';
      this.latestFrame.gesture = 'none';
      this.emitStatus();
    }

    // 预捏合定时记录
    if (!this.pinchArmed) {
      if (pinchCanEnter && pinchRatio < T.pinchArm) {
        this.pinchArmed = true;
        this.pinchArmMs = now;
      }
    } else if (!this.pinching && (pinchRatio > T.pinchDisarm || !pinchCanEnter)) {
      this.pinchArmed = false;
      this.pinchArmMs = 0;
    } else if (!this.pinching && moveSpeed > T.armMoveRefresh) {
      this.pinchArmMs = now;
    }

    // 剪刀手 ✌️（食指+中指伸直且明显叉开，无名指+小指收拢）
    const vSpread = Math.hypot(lm[8].x - lm[12].x, lm[8].y - lm[12].y) / palmSize;
    const isVictoryPose = indexExt && middleExt && !ringExt && !pinkyExt && vSpread > 0.28 && pinchRatio > 0.5;
    // 单食指轻指 ☝️（仅食指伸直，中/无名/小指收拢）
    const isPointPose = indexExt && !middleExt && !ringExt && !pinkyExt && pinchRatio > 0.48;
    const inModeCooldown = now < this.modeCooldownUntil;

    let rawGesture: GestureKind = 'none';
    if (this.pinching) {
      // 捏合拥有绝对优先权：绝不允许其余三指弯曲将其判为 'fist'
      rawGesture = 'pinch';
    } else if (inModeCooldown) {
      // 冷却锁期间禁止触发 open / fist / victory / point，平稳归回 none
      rawGesture = 'none';
    } else if (this.pinchArmed && pinchCanEnter && !isVictoryPose && !isPointPose) {
      rawGesture = 'none';
    } else if (isVictoryPose) {
      rawGesture = 'victory';
    } else if (isPointPose) {
      rawGesture = 'point';
    } else if (extended >= 4) {
      rawGesture = 'open';
    } else if (extended <= 1) {
      rawGesture = 'fist';
    }

    // 指尖涡流坐标：point 态使用食指尖 lm[8] 套 One-Euro 滤波，其他态复用稳定光标
    const rawPtrX = rawGesture === 'point' ? clamp01((1 - lm[8].x - T.comfortMin) / span) : this.cursorX;
    const rawPtrY = rawGesture === 'point' ? clamp01((lm[8].y - T.comfortMin) / span) : this.cursorY;
    this.pointerX = clamp01(this.pointerFilterX.filter(rawPtrX, dtSec, T.oneEuroMinCutoff, T.oneEuroBeta, T.oneEuroDCutoff));
    this.pointerY = clamp01(this.pointerFilterY.filter(rawPtrY, dtSec, T.oneEuroMinCutoff, T.oneEuroBeta, T.oneEuroDCutoff));

    // 6. 双手连携跨距检测（双手缩放景深 + 星河爆发）
    let twoHandSpan = 0;
    let twoHandDelta = 0;
    let twoHandCenterX = 0.5;
    let twoHandCenterY = 0.5;
    if (hands.length >= 2) {
      const h0 = hands[0][9];
      const h1 = hands[1][9];
      const p0x = clamp01((1 - h0.x - T.comfortMin) / span);
      const p0y = clamp01((h0.y - T.comfortMin) / span);
      const p1x = clamp01((1 - h1.x - T.comfortMin) / span);
      const p1y = clamp01((h1.y - T.comfortMin) / span);
      const rawSpan = Math.hypot(p0x - p1x, p0y - p1y);
      twoHandCenterX = (p0x + p1x) * 0.5;
      twoHandCenterY = (p0y + p1y) * 0.5;

      if (!this.hasTwoHands) {
        this.smoothTwoHandSpan = rawSpan;
        this.prevTwoHandSpan = rawSpan;
        this.hasTwoHands = true;
      } else {
        this.smoothTwoHandSpan += (rawSpan - this.smoothTwoHandSpan) * 0.34;
        const delta = this.smoothTwoHandSpan - this.prevTwoHandSpan;
        this.prevTwoHandSpan = this.smoothTwoHandSpan;
        twoHandDelta = Math.abs(delta) > 0.0025 ? delta : 0;
      }
      twoHandSpan = this.smoothTwoHandSpan;
    } else {
      this.hasTwoHands = false;
      this.prevTwoHandSpan = 0;
      this.smoothTwoHandSpan = 0;
    }

    const f = this.latestFrame;
    f.active = true;
    f.detected = true;
    f.cursorX = this.cursorX;
    f.cursorY = this.cursorY;
    f.palmX = this.cursorX * 2 - 1;
    f.palmY = 1 - this.cursorY * 2;
    f.pinchStrength = pinchStrength;
    f.confidence = 1;
    f.pinching = this.pinching;
    f.pinchArmMs = this.pinchArmed ? this.pinchArmMs : 0;
    f.openness = this.openness;
    f.velX = this.velX;
    f.velY = this.velY;
    f.handCount = hands.length;
    f.twoHandSpan = twoHandSpan;
    f.twoHandDelta = twoHandDelta;
    f.twoHandCenterX = twoHandCenterX;
    f.twoHandCenterY = twoHandCenterY;
    f.pointerX = this.pointerX;
    f.pointerY = this.pointerY;

    this.updateDebouncedGesture(rawGesture, now);
  }

  private updateDebouncedGesture(next: GestureKind, now: number): void {
    // 捏合已通过双阈值时间窗确认，拥有绝对优先权直接锁定输出
    if (next === 'pinch') {
      this.pendingGesture = 'pinch';
      this.pendingSince = now;
      if (this.stableGesture !== 'pinch') {
        this.stableGesture = 'pinch';
        this.latestFrame.gesture = 'pinch';
        this.emitStatus();
      }
      return;
    }

    if (next === this.stableGesture) {
      this.pendingGesture = next;
      this.pendingSince = now;
      return;
    }

    if (next !== this.pendingGesture) {
      this.pendingGesture = next;
      this.pendingSince = now;
      return;
    }

    const T = GESTURE_TUNING;
    const holdNeed =
      next === 'open'
        ? T.openHoldMs
        : next === 'fist'
          ? T.fistHoldMs
          : next === 'victory'
            ? T.victoryHoldMs
            : next === 'point'
              ? T.pointHoldMs
              : T.noneHoldMs;

    if (now - this.pendingSince >= holdNeed) {
      this.stableGesture = next;
      this.latestFrame.gesture = next;
      this.emitStatus();
    }
  }

  private drawPreview(hands: Landmark[][]): void {
    if (!this.previewCanvas || !this.previewCtx || !this.video) return;
    const ctx = this.previewCtx;
    const w = this.previewCanvas.width;
    const h = this.previewCanvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.globalAlpha = 0.52;
    ctx.drawImage(this.video, 0, 0, w, h);
    ctx.restore();

    if (hands.length === 0) return;

    ctx.save();
    // 双手同框时在两掌心间绘制精致暖金虚线能量桥
    if (hands.length >= 2) {
      const a = hands[0][9];
      const b = hands[1][9];
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(247, 224, 178, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo((1 - a.x) * w, a.y * h);
      ctx.lineTo((1 - b.x) * w, b.y * h);
      ctx.stroke();
      ctx.restore();
    }

    hands.forEach((hand, hIdx) => {
      ctx.strokeStyle = hIdx === 0 ? 'rgba(242, 212, 152, 0.90)' : 'rgba(176, 218, 245, 0.84)';
      ctx.lineWidth = 1.9;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo((1 - hand[a].x) * w, hand[a].y * h);
        ctx.lineTo((1 - hand[b].x) * w, hand[b].y * h);
        ctx.stroke();
      }
      for (let i = 0; i < hand.length; i++) {
        const isTip = i === 4 || i === 8 || i === 12;
        ctx.fillStyle = isTip ? '#fff4d6' : 'rgba(242, 212, 152, 0.85)';
        ctx.beginPath();
        ctx.arc((1 - hand[i].x) * w, hand[i].y * h, isTip ? 3.2 : 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  dispose(): void {
    this.stop();
    this.landmarker?.close?.();
    this.landmarker = null;
    this.statusListeners.clear();
  }
}
