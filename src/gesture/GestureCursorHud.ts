import type { GestureFrame } from '../types';

export interface GestureCursorState {
  /** 悬停预选中的照片标题（null 表示未悬停） */
  hoverLabel: string | null;
  /** 已通过捏合抓取或展开展示中 */
  grabbed: boolean;
  /** 可选：当前手势招式微提示（如「指尖星尘」「双手缩放」「流光换色」） */
  modeHint?: string | null;
  /** 可选：自定义文案覆盖（用于「轻捏展开 / 再捏收拢」精确反馈） */
  labelOverride?: string | null;
  /** 可选：是否处于磁吸锁定态（收紧高亮锁环） */
  locked?: boolean;
  /** 可选：主题星芒强调色（CSS hex/rgb，默认暖香槟金） */
  accentColor?: string;
}

const STYLE_ID = 'gesture-cursor-hud-style-v2';
const TRAIL_COUNT = 5;

const CSS = `
@keyframes gcOrbitSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.gesture-cursor-trail {
  position: fixed; left: 0; top: 0; width: 0; height: 0;
  pointer-events: none; z-index: 9998; opacity: 0;
  transition: opacity 0.24s ease;
  --gc-accent: #f3d79e;
}
.gesture-cursor-trail.is-visible { opacity: 1; }
.gesture-cursor-trail__pt {
  position: absolute; left: -3px; top: -3px; width: 6px; height: 6px;
  border-radius: 50%;
  background: radial-gradient(circle, #fff8e8 0%, var(--gc-accent) 55%, transparent 100%);
  will-change: transform, opacity;
}

.gesture-cursor {
  position: fixed; left: 0; top: 0; width: 0; height: 0;
  pointer-events: none; z-index: 9999; opacity: 0;
  transition: opacity 0.22s ease;
  will-change: transform;
  --gc-accent: #f3d79e;
  --gc-scale: 1;
}
.gesture-cursor.is-visible { opacity: 1; }

.gesture-cursor__halo {
  position: absolute; left: -24px; top: -24px; width: 48px; height: 48px;
  border-radius: 50%;
  transform: scale(var(--gc-scale, 1));
  transition: transform 0.08s linear;
}
.gesture-cursor__orbit {
  position: absolute; inset: 0; border-radius: 50%;
  border: 1px dashed color-mix(in srgb, var(--gc-accent) 55%, transparent);
  animation: gcOrbitSpin 9s linear infinite;
  opacity: 0.72;
}
.gesture-cursor__ring {
  position: absolute; inset: 4px; border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--gc-accent) 88%, #ffffff 12%);
  box-shadow:
    0 0 12px color-mix(in srgb, var(--gc-accent) 42%, transparent),
    inset 0 0 8px color-mix(in srgb, var(--gc-accent) 18%, transparent);
  background: radial-gradient(circle, color-mix(in srgb, var(--gc-accent) 10%, transparent) 0%, transparent 72%);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

/* 中心微缩四角星芒准星 */
.gesture-cursor__star {
  position: absolute; left: -9px; top: -9px; width: 18px; height: 18px;
  display: grid; place-items: center;
}
.gesture-cursor__star::before,
.gesture-cursor__star::after {
  content: '';
  position: absolute;
  background: linear-gradient(90deg, transparent, #fff8ea 50%, transparent);
  border-radius: 99px;
  filter: drop-shadow(0 0 4px var(--gc-accent));
}
.gesture-cursor__star::before { width: 14px; height: 1.5px; }
.gesture-cursor__star::after { width: 1.5px; height: 14px; background: linear-gradient(180deg, transparent, #fff8ea 50%, transparent); }

.gesture-cursor__label {
  position: absolute; left: 30px; top: -16px; white-space: nowrap;
  padding: 5px 12px; border-radius: 999px;
  font: 500 12px/18px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  letter-spacing: 0.025em;
  color: var(--lg-text-strong, rgba(255, 251, 242, 0.96));
  background: var(--lg-surface-pill, linear-gradient(155deg, rgba(24, 38, 32, 0.56) 0%, rgba(12, 20, 17, 0.44) 100%));
  backdrop-filter: var(--lg-blur-pill, blur(24px) saturate(170%) brightness(1.05));
  -webkit-backdrop-filter: var(--lg-blur-pill, blur(24px) saturate(170%) brightness(1.05));
  border: 1px solid color-mix(in srgb, var(--gc-accent) 44%, rgba(255, 248, 232, 0.22));
  box-shadow:
    0 10px 26px rgba(0, 0, 0, 0.38),
    0 0 14px color-mix(in srgb, var(--gc-accent) 18%, transparent),
    inset 0 1px 0 var(--lg-border-specular-top, rgba(255, 252, 244, 0.36)),
    inset 0 -1px 0 rgba(0, 0, 0, 0.20);
  opacity: 0; transform: translateX(-6px) scale(0.95);
  transition: opacity 0.18s ease, transform 0.24s cubic-bezier(0.22, 1.32, 0.36, 1);
}
.gesture-cursor.has-label .gesture-cursor__label {
  opacity: 1; transform: translateX(0) scale(1);
}

.gesture-cursor.is-hover .gesture-cursor__ring {
  border-color: #fff3d6;
  box-shadow:
    0 0 18px color-mix(in srgb, var(--gc-accent) 78%, transparent),
    inset 0 0 10px color-mix(in srgb, var(--gc-accent) 32%, transparent);
  background: radial-gradient(circle, color-mix(in srgb, var(--gc-accent) 18%, transparent) 0%, transparent 72%);
}
.gesture-cursor.is-locked .gesture-cursor__orbit {
  border-style: solid;
  border-color: #fff5df;
  opacity: 0.94;
  box-shadow: 0 0 14px color-mix(in srgb, var(--gc-accent) 55%, transparent);
}
.gesture-cursor.is-locked .gesture-cursor__ring {
  border-width: 2px;
}
.gesture-cursor.is-point .gesture-cursor__ring {
  border-width: 1.5px;
  box-shadow: 0 0 20px var(--gc-accent), inset 0 0 10px color-mix(in srgb, var(--gc-accent) 35%, transparent);
}
.gesture-cursor.is-twohand .gesture-cursor__orbit {
  border-style: solid;
  border-color: color-mix(in srgb, var(--gc-accent) 75%, #ffffff 25%);
  opacity: 0.95;
}
.gesture-cursor.is-pinch .gesture-cursor__ring {
  border-color: #fff6e0;
  border-width: 2.5px;
  background: radial-gradient(circle, color-mix(in srgb, var(--gc-accent) 52%, transparent) 0%, transparent 82%);
  box-shadow: 0 0 24px var(--gc-accent), 0 0 6px #ffffff;
}
`;

/**
 * 顶层 Liquid Glass 星芒手势准星（全局单例，100% 兼容 CameraPhotoSpace 与 SnowGlobeTreeSpace）：
 * - 纤细旋转星轨外环 + 中心四角星芒微标 + 5 节轻盈流光跟驰拖尾；
 * - 精准响应捏合、悬停抓图、单指拨星尘、✌️ 换色与双手连携缩放。
 */
export class GestureCursorHud {
  private static instance: GestureCursorHud | null = null;

  static shared(): GestureCursorHud {
    if (!GestureCursorHud.instance) GestureCursorHud.instance = new GestureCursorHud();
    return GestureCursorHud.instance;
  }

  private readonly root: HTMLDivElement;
  private readonly halo: HTMLDivElement;
  private readonly label: HTMLDivElement;
  private readonly trailRoot: HTMLDivElement;
  private readonly trailNodes: HTMLDivElement[] = [];
  private readonly trailPts: Array<{ x: number; y: number }> = [];

  private dispX = -1;
  private dispY = -1;
  private dispScale = 1;
  private visible = false;
  private lastLabel = '';
  private lastAccent = '';

  private constructor() {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    this.trailRoot = document.createElement('div');
    this.trailRoot.className = 'gesture-cursor-trail';
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const pt = document.createElement('div');
      pt.className = 'gesture-cursor-trail__pt';
      this.trailRoot.appendChild(pt);
      this.trailNodes.push(pt);
      this.trailPts.push({ x: -100, y: -100 });
    }
    document.body.appendChild(this.trailRoot);

    this.root = document.createElement('div');
    this.root.className = 'gesture-cursor';

    this.halo = document.createElement('div');
    this.halo.className = 'gesture-cursor__halo';
    const orbit = document.createElement('div');
    orbit.className = 'gesture-cursor__orbit';
    const ring = document.createElement('div');
    ring.className = 'gesture-cursor__ring';
    this.halo.append(orbit, ring);

    const star = document.createElement('div');
    star.className = 'gesture-cursor__star';

    this.label = document.createElement('div');
    this.label.className = 'gesture-cursor__label';

    this.root.append(this.halo, star, this.label);
    document.body.appendChild(this.root);
  }

  update(frame: GestureFrame, state: GestureCursorState, dt: number): void {
    const usePointer = frame.gesture === 'point' && !state.hoverLabel && !state.grabbed;
    const normX = usePointer ? frame.pointerX : frame.cursorX;
    const normY = usePointer ? frame.pointerY : frame.cursorY;
    const tx = normX * window.innerWidth;
    const ty = normY * window.innerHeight;

    if (!this.visible || this.dispX < 0) {
      this.dispX = tx;
      this.dispY = ty;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        this.trailPts[i].x = tx;
        this.trailPts[i].y = ty;
      }
    }

    const safeDt = Math.min(Math.max(dt, 0.001), 0.06);
    const k = 1 - Math.exp(-safeDt * 26);
    this.dispX += (tx - this.dispX) * k;
    this.dispY += (ty - this.dispY) * k;

    // 级联丝滑更新 5 节星尘光尾
    const trailK = 1 - Math.exp(-safeDt * 18);
    let prevX = this.dispX;
    let prevY = this.dispY;
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const p = this.trailPts[i];
      p.x += (prevX - p.x) * trailK;
      p.y += (prevY - p.y) * trailK;
      const dist = Math.hypot(p.x - this.dispX, p.y - this.dispY);
      const scale = (1 - i / (TRAIL_COUNT + 1)) * (0.55 + Math.min(0.65, dist * 0.012));
      const opacity = Math.min(0.75, dist * 0.022) * (1 - i / (TRAIL_COUNT + 0.5));
      this.trailNodes[i].style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;
      this.trailNodes[i].style.opacity = opacity.toFixed(2);
      prevX = p.x;
      prevY = p.y;
    }

    const pinchLike = frame.pinching || state.grabbed;
    const isPoint = frame.gesture === 'point' && !pinchLike;
    const isTwoHand = frame.handCount >= 2;
    const targetScale = pinchLike
      ? 0.52
      : isPoint
        ? 0.74
        : isTwoHand
          ? 1.18
          : state.hoverLabel
            ? 1.12 - frame.pinchStrength * 0.36
            : 1 - frame.pinchStrength * 0.3;
    this.dispScale += (targetScale - this.dispScale) * (1 - Math.exp(-safeDt * 18));

    if (state.accentColor && state.accentColor !== this.lastAccent) {
      this.lastAccent = state.accentColor;
      this.root.style.setProperty('--gc-accent', state.accentColor);
      this.trailRoot.style.setProperty('--gc-accent', state.accentColor);
    }

    this.root.style.transform = `translate3d(${this.dispX.toFixed(1)}px, ${this.dispY.toFixed(1)}px, 0)`;
    this.halo.style.setProperty('--gc-scale', this.dispScale.toFixed(3));

    this.root.classList.toggle('is-pinch', pinchLike);
    this.root.classList.toggle('is-hover', !!state.hoverLabel && !pinchLike);
    this.root.classList.toggle('is-locked', !!state.locked && !pinchLike);
    this.root.classList.toggle('is-point', isPoint);
    this.root.classList.toggle('is-twohand', isTwoHand);

    const labelText = state.labelOverride
      ? state.labelOverride
      : state.hoverLabel
        ? `捏合欣赏「${state.hoverLabel}」`
        : state.modeHint
          ? state.modeHint
          : '';
    this.root.classList.toggle('has-label', !!labelText);
    if (labelText !== this.lastLabel) {
      this.lastLabel = labelText;
      if (labelText) this.label.textContent = labelText;
    }

    const flip = this.dispX > window.innerWidth - 230;
    this.label.style.left = flip ? 'auto' : '30px';
    this.label.style.right = flip ? '30px' : 'auto';

    if (!this.visible) {
      this.visible = true;
      this.root.classList.add('is-visible');
      this.trailRoot.classList.add('is-visible');
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.root.classList.remove('is-visible', 'is-hover', 'is-locked', 'is-pinch', 'is-point', 'is-twohand', 'has-label');
    this.trailRoot.classList.remove('is-visible');
  }
}
