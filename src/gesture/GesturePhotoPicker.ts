import * as THREE from 'three';
import type { GestureFrame } from '../types';

/** 手势拾取参数（集中可调） */
export const GESTURE_PICK_TUNING = {
  /** 照片真实屏幕矩形外扩倍率（放大碰撞热区） */
  hotZoneScale: 1.24,
  /** 额外像素外扩，保证远处小照片也好瞄准 */
  hotZonePadPx: 20,
  /** 屏幕短边归一化保底磁吸半径（任意距离保底约 7.5%~9%） */
  minSnapRatio: 0.082,
  /** 无命中时按屏幕距离做最近容错吸附的基准半径（px） */
  snapRadiusPx: 84,
  /** 捏合兜底宽容吸附半径（占屏幕短边比例） */
  fallbackSnapRatio: 0.14,
  /** 磁吸滞后退出倍率（锁住后退出半径比进入半径大 1.35x，绝不横跳） */
  hysteresisExitScale: 1.35,
  /** 悬停需连续保持多久才进入「锁定」状态 */
  lockDwellMs: 100,
  /** 光标短暂滑出后锁定保留时长 */
  lockGraceMs: 280,
  /** 捏合前目标记忆时长（ms），解决合指瞬间手偏脱靶 */
  hoverMemoryMs: 300,
  /** 捏合抓取时最多回溯多久的锁定历史 */
  pinchLookbackMs: 320,
  /** 锁定历史保留时长 */
  historyMs: 900,
  /** 悬停预选中放大倍率 */
  hoverScale: 1.08,
  /** 屏幕边缘推动旋转区域（占屏宽比例） */
  edgeZone: 0.1,
} as const;

export interface PickCandidate {
  object: THREE.Object3D;
  /** 照片本地半宽/半高（未乘缩放） */
  halfW: number;
  halfH: number;
}

export interface PickUpdateOptions {
  /** 可选：主体中心（用于区分前半球与后半球，避免隔着树干误吸背面照片） */
  hemisphereOrigin?: THREE.Object3D;
  /** 前半球容差（米，大于 0 允许赤道附近微后方被纳入前半球） */
  frontMargin?: number;
}

interface LockSample {
  t: number;
  idx: number | null;
}

interface ProjectedSample {
  idx: number;
  distPx: number;
  isFront: boolean;
  depth: number;
  enterRadiusPx: number;
}

/**
 * 屏幕边缘推动：光标位于中央区域时返回 0（画廊静止便于瞄准），
 * 进入左右边缘 edgeZone 区域时线性返回 -1..0 / 0..1。
 */
export function gestureEdgePush(cursorX: number, edgeZone: number = GESTURE_PICK_TUNING.edgeZone): number {
  const e = edgeZone;
  if (cursorX < e) return -(e - cursorX) / e;
  if (cursorX > 1 - e) return (cursorX - (1 - e)) / e;
  return 0;
}

/**
 * 手势照片拾取器：
 * - 每帧按屏幕空间矩形 + 保底磁吸半径（屏幕短边 >= 8.2%）判定悬停目标；
 * - 支持前半球优先筛选（避开树背面误吸）与 1.35x 磁吸滞后防横跳；
 * - 记忆最近 300ms 有效目标并在捏合瞬间提供屏幕短边 14% 内的正面必中兜底。
 */
export class GesturePhotoPicker {
  hoverIdx: number | null = null;
  lockedIdx: number | null = null;

  private hoverSince = 0;
  private lastHoverSeen = 0;
  private lastHoverIdx: number | null = null;
  private lastHoverTime = 0;
  private history: LockSample[] = [];
  private lastProjected: ProjectedSample[] = [];
  private lastMinDim = 900;
  private candidatesRef: PickCandidate[] = [];

  private tmpPos = new THREE.Vector3();
  private tmpOriginPos = new THREE.Vector3();
  private tmpView = new THREE.Vector3();
  private tmpScale = new THREE.Vector3();

  reset(): void {
    this.hoverIdx = null;
    this.lockedIdx = null;
    this.hoverSince = 0;
    this.lastHoverSeen = 0;
    this.lastHoverIdx = null;
    this.lastHoverTime = 0;
    this.history.length = 0;
    this.lastProjected.length = 0;
  }

  /** 暂停悬停（例如已抓取放大中），同时记录空历史 */
  clearHover(now: number): void {
    this.hoverIdx = null;
    this.lockedIdx = null;
    this.lastProjected.length = 0;
    this.pushHistory(now);
  }

  update(
    camera: THREE.PerspectiveCamera,
    candidates: PickCandidate[],
    cursorX: number,
    cursorY: number,
    now: number,
    options?: PickUpdateOptions
  ): number | null {
    const T = GESTURE_PICK_TUNING;
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const minDim = Math.min(vw, vh);
    this.lastMinDim = minDim;
    this.candidatesRef = candidates;

    const px = cursorX * vw;
    const py = cursorY * vh;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const minSnapPx = Math.max(T.snapRadiusPx * 0.85, minDim * T.minSnapRatio);

    camera.updateMatrixWorld();

    let hasHemisphere = false;
    let centerDepth = Infinity;
    if (options?.hemisphereOrigin) {
      options.hemisphereOrigin.getWorldPosition(this.tmpOriginPos);
      this.tmpView.copy(this.tmpOriginPos).applyMatrix4(camera.matrixWorldInverse);
      centerDepth = -this.tmpView.z + (options.frontMargin ?? 0.25);
      hasHemisphere = true;
    }

    this.lastProjected.length = 0;

    let bestIdx: number | null = null;
    let bestHemiRank = 2; // 0 = 前半球, 1 = 后半球
    let bestTier = 3; // 0 = 真实矩形, 1 = 外扩热区, 2 = 保底磁吸圈
    let bestScore = Infinity;

    let curInHysteresis = false;
    let curHemiRank = 2;
    let curTier = 3;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c.object.visible) continue;
      c.object.getWorldPosition(this.tmpPos);
      c.object.getWorldScale(this.tmpScale);
      this.tmpView.copy(this.tmpPos).applyMatrix4(camera.matrixWorldInverse);
      const depth = -this.tmpView.z;
      if (depth <= camera.near) continue;

      this.tmpPos.project(camera);
      // 跳过完全在视口外的投影点
      if (this.tmpPos.z < -1 || this.tmpPos.z > 1) continue;

      const sx = (this.tmpPos.x * 0.5 + 0.5) * vw;
      const sy = (0.5 - this.tmpPos.y * 0.5) * vh;
      const halfWpx = ((c.halfW * this.tmpScale.x) / (depth * tanHalf * camera.aspect)) * (vw * 0.5);
      const halfHpx = ((c.halfH * this.tmpScale.y) / (depth * tanHalf)) * (vh * 0.5);
      const dx = Math.abs(px - sx);
      const dy = Math.abs(py - sy);
      const distPx = Math.hypot(dx, dy);

      const isFront = !hasHemisphere || depth <= centerDepth;
      const hemiRank = isFront ? 0 : 1;
      const enterRadiusPx = Math.max(minSnapPx, Math.max(halfWpx, halfHpx) * T.hotZoneScale + T.hotZonePadPx);

      this.lastProjected.push({ idx: i, distPx, isFront, depth, enterRadiusPx });

      const isCurrent = i === this.hoverIdx;
      const exitScale = isCurrent ? T.hysteresisExitScale : 1.0;

      if (isCurrent && distPx <= enterRadiusPx * T.hysteresisExitScale) {
        curInHysteresis = true;
        curHemiRank = hemiRank;
      }

      let tier = 3;
      if (dx <= halfWpx && dy <= halfHpx) tier = 0;
      else if (dx <= halfWpx * T.hotZoneScale + T.hotZonePadPx && dy <= halfHpx * T.hotZoneScale + T.hotZonePadPx) tier = 1;
      else if (distPx <= enterRadiusPx * exitScale) tier = 2;

      if (tier === 3) continue;

      if (isCurrent) curTier = tier;

      // 优先序：前半球 > 后半球；直接命中 > 外扩 > 磁吸；同层按距离+轻微深度加权
      const score = tier === 0 ? depth : distPx + depth * 1.15;
      const better =
        hemiRank < bestHemiRank ||
        (hemiRank === bestHemiRank && tier < bestTier) ||
        (hemiRank === bestHemiRank && tier === bestTier && score < bestScore);

      if (better) {
        bestHemiRank = hemiRank;
        bestTier = tier;
        bestScore = score;
        bestIdx = i;
      }
    }

    // 强磁吸滞后：已锁定目标只要仍在 1.35x 退出圈内且未被更近前半球直接矩形命中，牢牢稳住不横跳
    let next = bestIdx;
    if (this.hoverIdx !== null && curInHysteresis) {
      const stolenByDirectFront = bestIdx !== this.hoverIdx && bestHemiRank === 0 && bestTier === 0;
      const beatenByFrontFromBack = curHemiRank === 1 && bestHemiRank === 0;
      if (!stolenByDirectFront && !beatenByFrontFromBack && (bestIdx === null || curHemiRank <= bestHemiRank)) {
        if (curTier <= bestTier || bestTier > 0) {
          next = this.hoverIdx;
        }
      }
    }

    if (next !== this.hoverIdx) {
      this.hoverIdx = next;
      this.hoverSince = now;
    }
    if (next !== null) {
      this.lastHoverSeen = now;
      this.lastHoverIdx = next;
      this.lastHoverTime = now;
      if (now - this.hoverSince >= T.lockDwellMs) this.lockedIdx = next;
    } else if (this.lockedIdx !== null && now - this.lastHoverSeen > T.lockGraceMs) {
      this.lockedIdx = null;
    }
    this.pushHistory(now);
    return this.hoverIdx;
  }

  /** 查询某一时刻的锁定目标 */
  getLockedAt(t: number): number | null {
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.history[i].t <= t) return this.history[i].idx;
    }
    return this.history.length > 0 ? this.history[0].idx : this.lockedIdx;
  }

  /**
   * 解析捏合抓取目标（「捏合必中」宽容机制）：
   * 1. 优先返回当前精确吸附目标 hoverIdx；
   * 2. 若因合指瞬间手偏导致脱出，300ms 内直接命中最近一次吸附目标 lastHoverIdx；
   * 3. 其次回溯预捏合历史 lockedIdx；
   * 4. 最后在屏幕短边 14% 宽容半径内的前半球照片中兜底吸附最近一张。
   */
  resolvePinchTarget(frame: GestureFrame, now: number): number | null {
    const T = GESTURE_PICK_TUNING;
    const isAlive = (idx: number | null): idx is number =>
      idx !== null && Boolean(this.candidatesRef[idx]?.object.visible);

    if (isAlive(this.hoverIdx)) return this.hoverIdx;

    if (isAlive(this.lastHoverIdx) && now - this.lastHoverTime <= T.hoverMemoryMs) {
      return this.lastHoverIdx;
    }

    const armT = frame.pinchArmMs > 0 ? frame.pinchArmMs : now;
    const t = Math.min(now, Math.max(armT, now - T.pinchLookbackMs));
    const atArm = this.getLockedAt(t);
    if (isAlive(atArm)) return atArm;
    if (isAlive(this.lockedIdx)) return this.lockedIdx;

    // 兜底：屏幕短边 14% 内距离最近的前半球正面照片
    const fallbackPx = this.lastMinDim * T.fallbackSnapRatio;
    let fbIdx: number | null = null;
    let fbDist = Infinity;
    for (let i = 0; i < this.lastProjected.length; i++) {
      const p = this.lastProjected[i];
      if (!p.isFront || p.distPx > fallbackPx) continue;
      if (p.distPx < fbDist) {
        fbDist = p.distPx;
        fbIdx = p.idx;
      }
    }
    return isAlive(fbIdx) ? fbIdx : null;
  }

  private pushHistory(now: number): void {
    this.history.push({ t: now, idx: this.lockedIdx });
    const cutoff = now - GESTURE_PICK_TUNING.historyMs;
    let drop = 0;
    while (drop < this.history.length - 1 && this.history[drop].t < cutoff) drop++;
    if (drop > 0) this.history.splice(0, drop);
  }
}
