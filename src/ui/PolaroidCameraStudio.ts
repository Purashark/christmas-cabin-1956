import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import { getSurpriseConfig } from '../config/surpriseConfig';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export type PolaroidFilmId = 'kodachrome' | 'fujiNight' | 'creamMist' | 'silver56';

type PolaroidStage = 'closed' | 'viewfinder' | 'ejecting' | 'developing' | 'developed';

export interface PolaroidFilmPreset {
  id: PolaroidFilmId;
  label: string;
  stampCode: string;
  previewBackdropFilter: string;
  previewTint: string;
  canvasFilter: string;
}

const FILM_PRESETS: PolaroidFilmPreset[] = [
  {
    id: 'kodachrome',
    label: '暖金柯达',
    stampCode: 'KODACHROME 56',
    previewBackdropFilter: 'contrast(1.06) saturate(1.09) sepia(0.14) brightness(1.02)',
    previewTint: 'rgba(255, 198, 128, 0.06)',
    canvasFilter: 'contrast(1.07) saturate(1.11) sepia(0.16) brightness(1.03)',
  },
  {
    id: 'fujiNight',
    label: '冷月富士',
    stampCode: 'FUJI MIDNIGHT',
    previewBackdropFilter: 'contrast(1.08) saturate(1.03) hue-rotate(-6deg) brightness(1.01)',
    previewTint: 'rgba(130, 182, 238, 0.07)',
    canvasFilter: 'contrast(1.1) saturate(1.04) hue-rotate(-6deg) brightness(1.01)',
  },
  {
    id: 'creamMist',
    label: '奶油柔焦',
    stampCode: 'CREAM MIST 56',
    previewBackdropFilter: 'contrast(0.97) saturate(1.06) sepia(0.12) brightness(1.06)',
    previewTint: 'rgba(255, 224, 196, 0.09)',
    canvasFilter: 'contrast(0.99) saturate(1.07) sepia(0.11) brightness(1.05)',
  },
  {
    id: 'silver56',
    label: '银盐黑白',
    stampCode: 'SILVER GELATIN',
    previewBackdropFilter: 'grayscale(1) contrast(1.18) brightness(1.02) sepia(0.06)',
    previewTint: 'rgba(235, 228, 214, 0.04)',
    canvasFilter: 'grayscale(1) contrast(1.22) brightness(1.02) sepia(0.08)',
  },
];

const FILM_MAP: Record<PolaroidFilmId, PolaroidFilmPreset> = {
  kodachrome: FILM_PRESETS[0],
  fujiNight: FILM_PRESETS[1],
  creamMist: FILM_PRESETS[2],
  silver56: FILM_PRESETS[3],
};

interface SessionShot {
  id: string;
  film: PolaroidFilmId;
  cleanDataUrl: string;
  caption: string;
  savedToAlbum: boolean;
  shotIndex: number;
}

export interface PolaroidCameraCallbacks {
  /** Synchronously render & return the active WebGL canvas so capture never blanks */
  onCaptureFrame: () => HTMLCanvasElement | null;
  /** Persist clean film-graded square photo + caption into PhotoStore IndexedDB */
  onSaveToAlbum: (dataUrl: string, title: string, caption: string) => Promise<void>;
  /** Fired whenever open/close state changes (for dock active state & panel exclusivity) */
  onOpenChange?: (open: boolean) => void;
  /** Fired when a Polaroid finishes developing to 100% */
  onDeveloped?: (shotCount: number, film: PolaroidFilmId) => void;
  /** Fired after a Polaroid is synced into the cabin album */
  onSavedToAlbum?: (caption: string, totalSaved: number) => void;
  /** Open S2 Voucher Wallet from the slim reward whisper chip */
  onOpenVoucherWallet?: () => void;
  /** Subtle toast feedback */
  onToast?: (msg: string) => void;
}

const PHOTO_RENDER_SIZE = 960;
const EXPORT_W = 1080;
const EXPORT_H = 1320;
const EXPORT_PAD_X = 72;
const EXPORT_PAD_TOP = 74;
const EXPORT_PHOTO_SIZE = EXPORT_W - EXPORT_PAD_X * 2; // 936

export class PolaroidCameraStudio {
  private audio: ChristmasAudioEngine;
  private callbacks: PolaroidCameraCallbacks;

  // Root DOM elements (mounted directly on document.body)
  private rootEl!: HTMLDivElement;
  private flashEl!: HTMLDivElement;
  private hudStackEl!: HTMLDivElement;
  private filmCountEl!: HTMLElement;
  private rewardChipEl!: HTMLDivElement;
  private rewardLabelEl!: HTMLElement;

  // Viewfinder elements
  private viewfinderLayerEl!: HTMLDivElement;
  private viewfinderFrameEl!: HTMLDivElement;
  private viewfinderGlassEl!: HTMLDivElement;
  private rangefinderEl!: HTMLDivElement;
  private viewfinderFilmCodeEl!: HTMLElement;
  private viewfinderShotNoEl!: HTMLElement;
  private shutterDockEl!: HTMLDivElement;
  private shutterBtn!: HTMLButtonElement;

  // Darkroom / Shake-to-develop elements
  private darkroomLayerEl!: HTMLDivElement;
  private ejectSlotEl!: HTMLDivElement;
  private cardWrapEl!: HTMLDivElement;
  private cardEl!: HTMLDivElement;
  private photoCanvas!: HTMLCanvasElement;
  private emulsionEl!: HTMLDivElement;
  private sheenEl!: HTMLDivElement;
  private finishSweepEl!: HTMLDivElement;
  private sparkleHostEl!: HTMLDivElement;
  private captionRowEl!: HTMLDivElement;
  private captionInput!: HTMLInputElement;
  private captionCycleBtn!: HTMLButtonElement;
  private cardStampFilmEl!: HTMLElement;
  private cardStampDateEl!: HTMLElement;

  // Developing progress & post-develop action bar
  private devBarEl!: HTMLDivElement;
  private devFillEl!: HTMLDivElement;
  private devTextEl!: HTMLElement;
  private nudgeShakeBtn!: HTMLButtonElement;
  private actionsBarEl!: HTMLDivElement;
  private saveAlbumBtn!: HTMLButtonElement;
  private downloadPngBtn!: HTMLButtonElement;
  private retakeBtn!: HTMLButtonElement;

  // Session film strip & cinema subtitle
  private stripEl!: HTMLDivElement;
  private subtitleEl!: HTMLDivElement;
  private subtitleTextEl!: HTMLElement;

  // Reusable offline paper texture & raw negative canvas for live re-grading
  private paperPatternCanvas: HTMLCanvasElement | null = null;
  private grainCanvas: HTMLCanvasElement | null = null;
  private rawSnapshotCanvas: HTMLCanvasElement;
  private lastRawShotId: string | null = null;
  private currentPhotoCanvas: HTMLCanvasElement;

  // State machine
  private stage: PolaroidStage = 'closed';
  private activeFilm: PolaroidFilmId = 'kodachrome';
  private shotCounter = 0;
  private savedAlbumCounter = 0;
  private captionPresetIdx = 0;
  private sessionShots: SessionShot[] = [];
  private activeShot: SessionShot | null = null;

  // Shake-to-develop spring physics
  private developProgress = 0; // 0..1
  private rafId = 0;
  private lastRafTime = 0;
  private ejectTimer: number | null = null;
  private subtitleTimer: number | null = null;
  private focusPulseTimer: number | null = null;

  private posX = 0;
  private posY = 0;
  private velX = 0;
  private velY = 0;
  private rotZ = 0;
  private velRotZ = 0;
  private rotY = 0;
  private velRotY = 0;
  private rotX = 0;
  private velRotX = 0;

  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastPointerT = 0;
  private hasPointerSample = false;
  private lastDirX = 0;
  private lastShakeSfxTime = 0;
  private lastSparkleTime = 0;
  private hoverParallaxX = 0;
  private hoverParallaxY = 0;

  private isDisposed = false;

  constructor(audio: ChristmasAudioEngine, callbacks: PolaroidCameraCallbacks) {
    this.audio = audio;
    this.callbacks = callbacks;
    this.rawSnapshotCanvas = document.createElement('canvas');
    this.rawSnapshotCanvas.width = PHOTO_RENDER_SIZE;
    this.rawSnapshotCanvas.height = PHOTO_RENDER_SIZE;
    this.currentPhotoCanvas = document.createElement('canvas');
    this.currentPhotoCanvas.width = PHOTO_RENDER_SIZE;
    this.currentPhotoCanvas.height = PHOTO_RENDER_SIZE;

    this.buildDom();
    this.applyRealCardstockTexture();
    this.bindEvents();
    this.syncFilmUi();
  }

  /** Apply real subtle 1956 cotton paper fiber grain onto the live Polaroid card frame */
  private applyRealCardstockTexture(): void {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const pctx = c.getContext('2d');
    if (!pctx) return;
    pctx.fillStyle = '#f5eedf';
    pctx.fillRect(0, 0, 160, 160);
    const img = pctx.getImageData(0, 0, 160, 160);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.94));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.85));
    }
    pctx.putImageData(img, 0, 0);
    this.paperPatternCanvas = c;
    const url = c.toDataURL('image/png');
    this.cardEl.style.backgroundImage =
      `radial-gradient(circle at 26% 14%, rgba(255, 253, 248, 0.52), rgba(244, 236, 220, 0.36) 65%, rgba(226, 212, 188, 0.48) 100%), url("${url}")`;
    this.cardEl.style.backgroundRepeat = 'no-repeat, repeat';
    this.cardEl.style.backgroundSize = '100% 100%, 160px 160px';
  }

  private getCaptionPresets(): string[] {
    const cfg = getSurpriseConfig();
    const name = cfg.recipientName?.trim() || '你';
    const sender = cfg.senderName?.trim() || '圣诞小屋';
    return [
      `给${name} · 1956 平安夜暖光`,
      `壁炉正暖，雪夜与${name}刚刚好`,
      `把这一秒的星光留给${name}`,
      `Merry Christmas · 1956 · ${sender}`,
      `榆树街落雪夜 · 愿岁岁皆如此刻`,
      `冬夜慢摇显影 · 只属于我们的 1956`,
    ];
  }

  private buildDom(): void {
    // 1. Subtle warm tungsten shutter flash overlay
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'pl-flash';
    document.body.appendChild(this.flashEl);

    // 2. Main container mounted directly on document.body
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'pl-root';
    this.rootEl.setAttribute('aria-hidden', 'true');

    const filmButtonsHtml = FILM_PRESETS.map(
      (f) =>
        `<button type="button" class="pl-film-btn ${f.id === this.activeFilm ? 'active' : ''}" data-pl-film="${f.id}" data-lg-sound="none" title="${f.stampCode}">${f.label}</button>`
    ).join('');

    this.rootEl.innerHTML = `
      <!-- Top slim native 1956 Liquid Glass HUD -->
      <div class="pl-hud-stack">
        <div class="pl-hud lg-surface" role="toolbar" aria-label="1956 复古拍立得控制台">
          <div class="pl-brand">
            <span class="pl-brand-icon" aria-hidden="true">${UI_ICONS.polaroid}</span>
            <span class="pl-brand-title">1956 拍立得</span>
            <span class="pl-film-count" id="pl-film-count">NO.01</span>
          </div>
          <span class="pl-sep" aria-hidden="true"></span>
          <div class="pl-film-group" role="group" aria-label="胶片风格" data-lg-group="pl-film" data-lg-pill="crimson">
            ${filmButtonsHtml}
          </div>
          <span class="pl-sep" aria-hidden="true"></span>
          <button type="button" class="pl-close-btn" id="pl-close-btn" title="退出拍立得（Esc）" aria-label="退出拍立得">
            ${UI_ICONS.close}<span>退出</span>
          </button>
        </div>

        <!-- Slim reward whisper chip (shown once golden cracker drops) -->
        <div class="pl-reward-chip lg-surface" id="pl-reward-chip">
          <span class="pl-reward-star" aria-hidden="true">${UI_ICONS.sparkle}</span>
          <span class="pl-reward-label" id="pl-reward-label">已收获「1956 复古拍立得 · 鎏金拉炮」</span>
          <button type="button" class="pl-reward-open-btn" id="pl-reward-open">立即拉响</button>
          <button type="button" class="pl-reward-close" id="pl-reward-close" aria-label="关闭提示">${UI_ICONS.close}</button>
        </div>
      </div>

      <!-- Stage 1: Live 3D Optical Rangefinder Viewfinder (pointer-events: none for smooth 3D orbit!) -->
      <div class="pl-viewfinder-layer" id="pl-viewfinder-layer">
        <div class="pl-vf-shell">
          <div class="pl-vf-frame" id="pl-vf-frame">
            <div class="pl-vf-glass" id="pl-vf-glass"></div>
            <div class="pl-vf-grid"></div>
            <div class="pl-vf-corner tl"></div>
            <div class="pl-vf-corner tr"></div>
            <div class="pl-vf-corner bl"></div>
            <div class="pl-vf-corner br"></div>
            <div class="pl-vf-top-meta">
              <span class="pl-vf-engraving">POLAROID LAND · MODEL 1956</span>
              <span class="pl-vf-shot-no" id="pl-vf-shot-no">EXP 01</span>
            </div>
            <div class="pl-vf-rangefinder" id="pl-vf-rangefinder">
              <span class="pl-rf-ring"></span>
              <span class="pl-rf-split"></span>
              <span class="pl-rf-dot"></span>
            </div>
            <div class="pl-vf-bottom-meta">
              <span id="pl-vf-film-code">KODACHROME 56</span>
              <span>f/2.8 · 1/60s · ISO 100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Tactile mechanical shutter bar (elevated above HUD z-layer without blocking orbit) -->
      <div class="pl-shutter-dock lg-surface" id="pl-shutter-dock">
        <span class="pl-shutter-hint">拖拽画面构图 · 滚轮变焦</span>
        <button type="button" class="pl-shutter-btn" id="pl-shutter-btn" data-lg-sound="none" data-lg-no-press title="按下快门（Space）" aria-label="按下拍立得快门">
          <span class="pl-shutter-ring"></span>
          <span class="pl-shutter-core"></span>
        </button>
        <span class="pl-shutter-hint">点击快门或按 Space</span>
      </div>

      <!-- Stage 2 & 3: Ejection Slot + Shake-to-Develop Card + Handwritten Caption -->
      <div class="pl-darkroom-layer" id="pl-darkroom-layer">
        <div class="pl-card-stage" id="pl-card-stage">
          <div class="pl-eject-slot" id="pl-eject-slot" aria-hidden="true">
            <div class="pl-eject-lip"></div>
            <div class="pl-eject-felt"></div>
            <span class="pl-eject-mark">POLAROID LAND · 1956</span>
          </div>

          <div class="pl-card-wrap" id="pl-card-wrap">
            <div class="pl-sparkle-host" id="pl-sparkle-host" aria-hidden="true"></div>
            <div class="pl-card" id="pl-card">
              <div class="pl-photo-well">
                <canvas class="pl-photo-canvas" id="pl-photo-canvas" width="${PHOTO_RENDER_SIZE}" height="${PHOTO_RENDER_SIZE}"></canvas>
                <div class="pl-emulsion" id="pl-emulsion"></div>
                <div class="pl-sheen" id="pl-sheen"></div>
                <div class="pl-finish-sweep" id="pl-finish-sweep"></div>
              </div>

              <div class="pl-card-footer">
                <div class="pl-caption-row" id="pl-caption-row">
                  <input
                    type="text"
                    class="pl-caption-input"
                    id="pl-caption-input"
                    maxlength="24"
                    placeholder="写下这一刻的冬夜签语…"
                    autocomplete="off"
                    spellcheck="false"
                  />
                  <button type="button" class="pl-caption-cycle" id="pl-caption-cycle" data-lg-sound="none" data-lg-no-fx title="换一句 1956 温柔签语" aria-label="换一句签语">
                    ${UI_ICONS.refresh}
                  </button>
                </div>
                <div class="pl-card-stamps">
                  <span class="pl-stamp-film" id="pl-stamp-film">KODACHROME 56</span>
                  <span class="pl-stamp-date" id="pl-stamp-date">DEC 24 · 1956</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Developing progress indicator & one-tap gentle shake fallback -->
          <div class="pl-dev-bar lg-surface" id="pl-dev-bar">
            <div class="pl-dev-progress-wrap">
              <div class="pl-dev-track">
                <div class="pl-dev-fill" id="pl-dev-fill"></div>
              </div>
              <span class="pl-dev-text" id="pl-dev-text">化学显影 0% · 左右晃动鼠标甩一甩加速显影</span>
            </div>
            <button type="button" class="pl-nudge-btn" id="pl-nudge-btn" data-lg-sound="none" title="轻摇相纸推进显影">
              ${UI_ICONS.shakeWave}<span>轻摇一下</span>
            </button>
          </div>

          <!-- Post-develop actions -->
          <div class="pl-actions-bar lg-surface" id="pl-actions-bar">
            <button type="button" class="pl-act-btn primary" id="pl-save-album" data-lg-sound="none">
              ${UI_ICONS.photo}<span>存入小屋相册</span>
            </button>
            <button type="button" class="pl-act-btn" id="pl-download-png">
              ${UI_ICONS.download}<span>保存拍立得 PNG</span>
            </button>
            <button type="button" class="pl-act-btn ghost" id="pl-retake" data-lg-sound="none">
              ${UI_ICONS.camera}<span>再拍一张</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Mini session film stack (bottom-left above dock) -->
      <div class="pl-strip" id="pl-strip" aria-label="本次已冲洗相纸"></div>

      <!-- Borderless 1956 bottom cinema subtitle -->
      <div class="pl-subtitle" id="pl-subtitle" aria-live="polite">
        <span class="pl-subtitle-ornament">✦</span>
        <span class="pl-subtitle-text" id="pl-subtitle-text"></span>
        <span class="pl-subtitle-ornament">✦</span>
      </div>
    `;

    document.body.appendChild(this.rootEl);

    // Cache DOM refs
    this.hudStackEl = this.rootEl.querySelector('.pl-hud-stack') as HTMLDivElement;
    this.filmCountEl = this.rootEl.querySelector('#pl-film-count') as HTMLElement;
    this.rewardChipEl = this.rootEl.querySelector('#pl-reward-chip') as HTMLDivElement;
    this.rewardLabelEl = this.rootEl.querySelector('#pl-reward-label') as HTMLElement;

    this.viewfinderLayerEl = this.rootEl.querySelector('#pl-viewfinder-layer') as HTMLDivElement;
    this.viewfinderFrameEl = this.rootEl.querySelector('#pl-vf-frame') as HTMLDivElement;
    this.viewfinderGlassEl = this.rootEl.querySelector('#pl-vf-glass') as HTMLDivElement;
    this.rangefinderEl = this.rootEl.querySelector('#pl-vf-rangefinder') as HTMLDivElement;
    this.viewfinderFilmCodeEl = this.rootEl.querySelector('#pl-vf-film-code') as HTMLElement;
    this.viewfinderShotNoEl = this.rootEl.querySelector('#pl-vf-shot-no') as HTMLElement;
    this.shutterDockEl = this.rootEl.querySelector('#pl-shutter-dock') as HTMLDivElement;
    this.shutterBtn = this.rootEl.querySelector('#pl-shutter-btn') as HTMLButtonElement;

    this.darkroomLayerEl = this.rootEl.querySelector('#pl-darkroom-layer') as HTMLDivElement;
    this.ejectSlotEl = this.rootEl.querySelector('#pl-eject-slot') as HTMLDivElement;
    this.cardWrapEl = this.rootEl.querySelector('#pl-card-wrap') as HTMLDivElement;
    this.cardEl = this.rootEl.querySelector('#pl-card') as HTMLDivElement;
    this.photoCanvas = this.rootEl.querySelector('#pl-photo-canvas') as HTMLCanvasElement;
    this.emulsionEl = this.rootEl.querySelector('#pl-emulsion') as HTMLDivElement;
    this.sheenEl = this.rootEl.querySelector('#pl-sheen') as HTMLDivElement;
    this.finishSweepEl = this.rootEl.querySelector('#pl-finish-sweep') as HTMLDivElement;
    this.sparkleHostEl = this.rootEl.querySelector('#pl-sparkle-host') as HTMLDivElement;
    this.captionRowEl = this.rootEl.querySelector('#pl-caption-row') as HTMLDivElement;
    this.captionInput = this.rootEl.querySelector('#pl-caption-input') as HTMLInputElement;
    this.captionCycleBtn = this.rootEl.querySelector('#pl-caption-cycle') as HTMLButtonElement;
    this.cardStampFilmEl = this.rootEl.querySelector('#pl-stamp-film') as HTMLElement;
    this.cardStampDateEl = this.rootEl.querySelector('#pl-stamp-date') as HTMLElement;

    this.devBarEl = this.rootEl.querySelector('#pl-dev-bar') as HTMLDivElement;
    this.devFillEl = this.rootEl.querySelector('#pl-dev-fill') as HTMLDivElement;
    this.devTextEl = this.rootEl.querySelector('#pl-dev-text') as HTMLElement;
    this.nudgeShakeBtn = this.rootEl.querySelector('#pl-nudge-btn') as HTMLButtonElement;

    this.actionsBarEl = this.rootEl.querySelector('#pl-actions-bar') as HTMLDivElement;
    this.saveAlbumBtn = this.rootEl.querySelector('#pl-save-album') as HTMLButtonElement;
    this.downloadPngBtn = this.rootEl.querySelector('#pl-download-png') as HTMLButtonElement;
    this.retakeBtn = this.rootEl.querySelector('#pl-retake') as HTMLButtonElement;

    this.stripEl = this.rootEl.querySelector('#pl-strip') as HTMLDivElement;
    this.subtitleEl = this.rootEl.querySelector('#pl-subtitle') as HTMLDivElement;
    this.subtitleTextEl = this.rootEl.querySelector('#pl-subtitle-text') as HTMLElement;
  }

  private bindEvents(): void {
    this.rootEl.querySelector('#pl-close-btn')!.addEventListener('click', () => this.close());

    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pl-film]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFilm = btn.dataset.plFilm as PolaroidFilmId;
        if (!nextFilm || nextFilm === this.activeFilm) return;
        this.activeFilm = nextFilm;
        this.audio.playPolaroidLensClick();
        this.syncFilmUi();
        if (this.stage === 'viewfinder') {
          this.pulseRangefinder();
          this.showSubtitle(`已装入「${FILM_MAP[nextFilm].label}」· ${FILM_MAP[nextFilm].stampCode}`, 2200);
        } else if (
          (this.stage === 'developing' || this.stage === 'developed') &&
          this.activeShot &&
          this.activeShot.id === this.lastRawShotId
        ) {
          this.regradeLatestShot(nextFilm);
        }
      });
    });

    this.shutterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.captureShot();
    });

    this.nudgeShakeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerGentleShakeImpulse();
    });

    this.captionInput.addEventListener('input', () => {
      if (this.activeShot) {
        this.activeShot.caption = this.captionInput.value;
      }
    });

    this.captionCycleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const presets = this.getCaptionPresets();
      this.captionPresetIdx = (this.captionPresetIdx + 1) % presets.length;
      const next = presets[this.captionPresetIdx];
      this.captionInput.value = next;
      if (this.activeShot) {
        this.activeShot.caption = next;
      }
      this.audio.playPolaroidPenTick();
    });

    this.saveAlbumBtn.addEventListener('click', () => void this.handleSaveToAlbum());
    this.downloadPngBtn.addEventListener('click', () => this.handleDownloadPolaroidPng());
    this.retakeBtn.addEventListener('click', () => {
      this.audio.playPolaroidLensClick();
      this.enterViewfinder(false);
    });

    this.rootEl.querySelector('#pl-reward-open')!.addEventListener('click', () => {
      this.hideRewardChip();
      this.close();
      this.callbacks.onOpenVoucherWallet?.();
    });
    this.rootEl.querySelector('#pl-reward-close')!.addEventListener('click', () => {
      this.hideRewardChip();
    });

    window.addEventListener('pointermove', this.handleWindowPointerMove, { passive: true });
    window.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('devicemotion', this.handleDeviceMotion, { passive: true });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.stage === 'closed') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Enter') {
        this.captionInput.blur();
      }
      return;
    }

    if (e.code === 'Space' && this.stage === 'viewfinder') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.captureShot();
    }
  };

  private handleWindowPointerMove = (e: PointerEvent): void => {
    if (this.stage === 'viewfinder') {
      // Subtle rangefinder parallax micro-breathing when moving cursor
      const rect = this.viewfinderFrameEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
        this.rangefinderEl.style.transform = `translate3d(${(nx * 5).toFixed(1)}px, ${(ny * 5).toFixed(1)}px, 0)`;
      }
      return;
    }

    if (this.stage === 'developing') {
      const now = performance.now();
      if (!this.hasPointerSample) {
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.lastPointerT = now;
        this.hasPointerSample = true;
        return;
      }

      const dtMs = Math.max(4, Math.min(80, now - this.lastPointerT));
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.lastPointerT = now;

      const dist = Math.hypot(dx, dy);
      if (dist < 1.5) return;

      const vx = dx / (dtMs * 0.001); // px/s
      const vy = dy / (dtMs * 0.001);
      const speed = Math.hypot(vx, vy);

      // Inject physical whip impulse into spring oscillator
      const clampedVx = Math.max(-2400, Math.min(2400, vx));
      const clampedVy = Math.max(-1800, Math.min(1800, vy));
      this.velX += clampedVx * 0.095;
      this.velY += clampedVy * 0.045;
      this.velRotZ += clampedVx * 0.022;
      this.velRotY += clampedVx * 0.015;
      this.velRotX -= clampedVy * 0.008;

      // Detect crisp wrist-snap reversal for extra tactile audio & development boost
      const dirX = Math.abs(dx) > 4 ? Math.sign(dx) : this.lastDirX;
      const reversed = dirX !== 0 && this.lastDirX !== 0 && dirX !== this.lastDirX;
      if (dirX !== 0) this.lastDirX = dirX;

      if (speed > 260) {
        const speedNorm = Math.min(1.5, (speed - 240) / 1450);
        const reversalBonus = reversed ? 1.55 : 1.0;
        const deltaDev = Math.min(0.055, (dist / 2450) * (0.65 + speedNorm * 0.72) * reversalBonus);
        this.advanceDevelopment(deltaDev);

        // Throttled air-flutter paper shake sound aligned to wrist whip
        const minGap = reversed ? 132 : 205;
        if (now - this.lastShakeSfxTime > minGap && speed > 420) {
          this.lastShakeSfxTime = now;
          const intensity = Math.min(1, Math.max(0.28, (speed - 360) / 1600));
          this.audio.playPolaroidShake(intensity);
        }

        if (now - this.lastSparkleTime > 155 && speed > 520) {
          this.lastSparkleTime = now;
          this.spawnDevelopSparkle();
        }
      }
      return;
    }

    if (this.stage === 'developed') {
      // Gentle resting parallax & glossy film sheen follow
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.hoverParallaxX = (e.clientX / w - 0.5) * 2;
      this.hoverParallaxY = (e.clientY / h - 0.5) * 2;
    }
  };

  private handleDeviceMotion = (e: DeviceMotionEvent): void => {
    if (this.stage !== 'developing') return;
    const acc = e.accelerationIncludingGravity ?? e.acceleration;
    if (!acc) return;
    const ax = acc.x ?? 0;
    const ay = acc.y ?? 0;
    const az = acc.z ?? 0;
    const mag = Math.hypot(ax, ay, az);
    if (mag > 14.5) {
      const now = performance.now();
      this.velRotZ += (Math.random() - 0.5) * 140;
      this.velX += (Math.random() - 0.5) * 260;
      this.advanceDevelopment(0.042);
      if (now - this.lastShakeSfxTime > 165) {
        this.lastShakeSfxTime = now;
        this.audio.playPolaroidShake(0.78);
      }
    }
  };

  isOpen(): boolean {
    return this.stage !== 'closed';
  }

  isViewfinderActive(): boolean {
    return this.stage === 'viewfinder';
  }

  toggle(): boolean {
    if (this.isOpen()) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  open(): void {
    if (this.isDisposed) return;
    if (this.stage !== 'closed') return;
    this.audio.playPolaroidLensClick();
    this.rootEl.setAttribute('aria-hidden', 'false');
    this.rootEl.classList.add('visible');
    this.hudStackEl.classList.add('visible');
    this.enterViewfinder(true);
    this.callbacks.onOpenChange?.(true);
    requestAnimationFrame(() => uiMotion.syncScope(this.rootEl, true));
  }

  close(): void {
    if (this.stage === 'closed') return;
    this.clearTimers();
    this.stopSpringLoop();
    this.stage = 'closed';
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.rootEl.classList.remove('visible', 'stage-viewfinder', 'stage-ejecting', 'stage-developing', 'stage-developed');
    this.hudStackEl.classList.remove('visible');
    this.viewfinderLayerEl.classList.remove('visible');
    this.shutterDockEl.classList.remove('visible');
    this.darkroomLayerEl.classList.remove('visible');
    this.ejectSlotEl.classList.remove('visible');
    this.devBarEl.classList.remove('visible');
    this.actionsBarEl.classList.remove('visible');
    this.captionRowEl.classList.remove('editable');
    this.subtitleEl.classList.remove('visible');
    this.hideRewardChip();
    this.callbacks.onOpenChange?.(false);
  }

  showRewardChip(label: string): void {
    if (!this.isOpen()) return;
    this.rewardLabelEl.textContent = label;
    this.rewardChipEl.classList.add('visible');
    requestAnimationFrame(() => uiMotion.spawnSparkAtElement(this.rewardChipEl, 'gold', 8));
  }

  hideRewardChip(): void {
    this.rewardChipEl.classList.remove('visible');
  }

  /** Reset temporary film strip & shot counter during one-click gifting reset */
  resetSession(): void {
    this.close();
    this.sessionShots = [];
    this.activeShot = null;
    this.shotCounter = 0;
    this.savedAlbumCounter = 0;
    this.captionPresetIdx = 0;
    this.lastRawShotId = null;
    this.renderSessionStrip();
    this.syncShotCounterText();
  }

  private enterViewfinder(showIntroSubtitle: boolean): void {
    this.clearTimers();
    this.stopSpringLoop();
    this.stage = 'viewfinder';
    this.rootEl.classList.remove('stage-ejecting', 'stage-developing', 'stage-developed');
    this.rootEl.classList.add('stage-viewfinder');
    this.viewfinderLayerEl.classList.add('visible');
    this.shutterDockEl.classList.add('visible');
    this.darkroomLayerEl.classList.remove('visible');
    this.ejectSlotEl.classList.remove('visible');
    this.devBarEl.classList.remove('visible');
    this.actionsBarEl.classList.remove('visible');
    this.captionRowEl.classList.remove('editable');
    this.cardEl.classList.remove('is-ejecting', 'is-developed');
    this.syncFilmUi();
    this.syncShotCounterText();
    this.pulseRangefinder();

    if (showIntroSubtitle) {
      this.showSubtitle('1956 旁轴取景器已就绪 · 拖动画面自由构图，按快门吐出相纸', 3600);
    }
  }

  private syncFilmUi(): void {
    const preset = FILM_MAP[this.activeFilm];
    this.rootEl.querySelectorAll<HTMLButtonElement>('[data-pl-film]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.plFilm === this.activeFilm);
    });
    this.viewfinderFilmCodeEl.textContent = preset.stampCode;
    this.viewfinderGlassEl.style.backdropFilter = preset.previewBackdropFilter;
    this.viewfinderGlassEl.style.setProperty('-webkit-backdrop-filter', preset.previewBackdropFilter);
    this.viewfinderGlassEl.style.background = preset.previewTint;
    if (this.isOpen()) {
      uiMotion.syncScope(this.rootEl, false);
    }
  }

  private syncShotCounterText(): void {
    const nextNo = String(this.shotCounter + 1).padStart(2, '0');
    this.filmCountEl.textContent = `NO.${nextNo}`;
    this.viewfinderShotNoEl.textContent = `EXP ${nextNo}`;
  }

  private pulseRangefinder(): void {
    if (this.focusPulseTimer !== null) {
      window.clearTimeout(this.focusPulseTimer);
    }
    this.rangefinderEl.classList.remove('locked');
    void this.rangefinderEl.offsetWidth;
    this.rangefinderEl.classList.add('locked');
    this.focusPulseTimer = window.setTimeout(() => {
      this.rangefinderEl.classList.remove('locked');
      this.focusPulseTimer = null;
    }, 520);
  }

  private captureShot(): void {
    if (this.stage !== 'viewfinder') return;

    const webglCanvas = this.callbacks.onCaptureFrame();
    if (!webglCanvas || webglCanvas.width === 0 || webglCanvas.height === 0) {
      this.callbacks.onToast?.('3D 场景正在渲染中，请稍候再按快门');
      return;
    }

    // Compute exact pixel crop matching the visible optical viewfinder square!
    const vfRect = this.viewfinderFrameEl.getBoundingClientRect();
    const cvRect = webglCanvas.getBoundingClientRect();
    let sx = 0;
    let sy = 0;
    let sw = webglCanvas.width;
    let sh = webglCanvas.height;

    if (vfRect.width > 10 && vfRect.height > 10 && cvRect.width > 10 && cvRect.height > 10) {
      const scaleX = webglCanvas.width / cvRect.width;
      const scaleY = webglCanvas.height / cvRect.height;
      sx = (vfRect.left - cvRect.left) * scaleX;
      sy = (vfRect.top - cvRect.top) * scaleY;
      sw = vfRect.width * scaleX;
      sh = vfRect.height * scaleY;
      // Keep crop square and strictly inside source buffer bounds
      const side = Math.min(sw, sh, webglCanvas.width, webglCanvas.height);
      const cx = sx + sw * 0.5;
      const cy = sy + sh * 0.5;
      sx = Math.max(0, Math.min(webglCanvas.width - side, cx - side * 0.5));
      sy = Math.max(0, Math.min(webglCanvas.height - side, cy - side * 0.5));
      sw = side;
      sh = side;
    } else {
      const side = Math.min(webglCanvas.width, webglCanvas.height);
      sx = (webglCanvas.width - side) * 0.5;
      sy = (webglCanvas.height - side) * 0.5;
      sw = side;
      sh = side;
    }

    // Capture raw square negative first so user can live-switch films after developing
    const rctx = this.rawSnapshotCanvas.getContext('2d');
    if (rctx) {
      rctx.clearRect(0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
      rctx.drawImage(webglCanvas, sx, sy, sw, sh, 0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
    }

    // Bake graded 1956 film photo onto offscreen canvas synchronously before next GL swap
    const film = this.activeFilm;
    this.renderGradedPhoto(this.rawSnapshotCanvas, 0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE, film);
    const cleanDataUrl = this.currentPhotoCanvas.toDataURL('image/jpeg', 0.92);

    // Copy to visible card canvas
    const pctx = this.photoCanvas.getContext('2d');
    if (pctx) {
      pctx.clearRect(0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
      pctx.drawImage(this.currentPhotoCanvas, 0, 0);
    }

    this.shotCounter++;
    const presets = this.getCaptionPresets();
    const defaultCaption = presets[(this.shotCounter - 1) % presets.length];
    this.captionPresetIdx = (this.shotCounter - 1) % presets.length;

    const shot: SessionShot = {
      id: `pl-${Date.now()}-${this.shotCounter}`,
      film,
      cleanDataUrl,
      caption: defaultCaption,
      savedToAlbum: false,
      shotIndex: this.shotCounter,
    };
    this.activeShot = shot;
    this.lastRawShotId = shot.id;

    // Trigger authentic shutter + motorized roller ejection sound & subtle warm flash
    this.audio.playPolaroidShutterEject();
    this.flashEl.classList.remove('active');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('active');

    // Prepare darkroom card in 0% un-developed chemical emulsion state
    this.stage = 'ejecting';
    this.developProgress = 0;
    this.resetSpringState();
    this.captionInput.value = shot.caption;
    this.cardStampFilmEl.textContent = FILM_MAP[film].stampCode;
    this.cardStampDateEl.textContent = 'DEC 24 · 1956';
    this.syncSaveButtonState();
    this.applyDevelopmentVisuals(0);

    this.rootEl.classList.remove('stage-viewfinder', 'stage-developing', 'stage-developed');
    this.rootEl.classList.add('stage-ejecting');
    this.viewfinderLayerEl.classList.remove('visible');
    this.shutterDockEl.classList.remove('visible');
    this.darkroomLayerEl.classList.add('visible');
    this.ejectSlotEl.classList.add('visible');
    this.devBarEl.classList.remove('visible');
    this.actionsBarEl.classList.remove('visible');
    this.captionRowEl.classList.remove('editable');

    // Trigger smooth slot ejection animation
    this.cardEl.classList.remove('is-developed', 'is-ejecting');
    this.cardWrapEl.style.transform = 'translate3d(0, 0, 0)';
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('is-ejecting');

    this.showSubtitle('咔嚓！相纸正从 1956 暗盒吐出…', 1300);

    // Transition into interactive shake-to-develop stage once roller stops
    this.ejectTimer = window.setTimeout(() => {
      this.ejectTimer = null;
      if (this.stage !== 'ejecting') return;
      this.beginDevelopingStage();
    }, 840);
  }

  private beginDevelopingStage(): void {
    this.stage = 'developing';
    this.rootEl.classList.remove('stage-ejecting');
    this.rootEl.classList.add('stage-developing');
    this.ejectSlotEl.classList.remove('visible');
    this.cardEl.classList.remove('is-ejecting');
    this.devBarEl.classList.add('visible');
    this.hasPointerSample = false;
    this.lastDirX = 0;

    // Gentle welcoming wobble impulse so the card immediately feels physically alive
    this.velRotZ = 22;
    this.velRotY = -12;
    this.startSpringLoop();
    this.showSubtitle('左右挥动鼠标「甩一甩」相纸，唤醒暗房显影（静止也会慢慢浮现）', 4200);
  }

  private triggerGentleShakeImpulse(): void {
    if (this.stage !== 'developing') return;
    const sign = Math.random() > 0.5 ? 1 : -1;
    this.velX += sign * 380;
    this.velRotZ += sign * 115;
    this.velRotY += sign * 65;
    this.audio.playPolaroidShake(0.75);
    this.spawnDevelopSparkle();
    this.spawnDevelopSparkle();
    this.advanceDevelopment(0.28);
  }

  private advanceDevelopment(delta: number): void {
    if (this.stage !== 'developing') return;
    this.developProgress = Math.min(1, this.developProgress + Math.max(0, delta));
    this.applyDevelopmentVisuals(this.developProgress);

    if (this.developProgress >= 1) {
      this.finishDevelopment();
    }
  }

  private applyDevelopmentVisuals(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    // Smooth nonlinear optical emergence curve
    const easeOut = 1 - Math.pow(1 - clamped, 2.25);
    const blurPx = (1 - easeOut) * 11.5;
    const brightness = 0.22 + 0.78 * easeOut;
    const contrast = 0.56 + 0.44 * clamped;
    const saturate = 0.1 + 0.9 * Math.pow(clamped, 1.38);
    const sepia = (1 - clamped) * 0.4;

    if (clamped >= 0.999) {
      this.photoCanvas.style.filter = 'none';
      this.emulsionEl.style.opacity = '0';
    } else {
      this.photoCanvas.style.filter =
        `blur(${blurPx.toFixed(2)}px) brightness(${brightness.toFixed(3)}) ` +
        `contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)})`;

      // Darkrooms emulsion dissolves organically from outer glow inward
      const emOpacity = Math.max(0, 1 - Math.pow(clamped / 0.92, 1.18));
      this.emulsionEl.style.opacity = emOpacity.toFixed(3);
      const holeStop = Math.round(14 + clamped * 68);
      this.emulsionEl.style.background =
        `radial-gradient(circle at 50% 48%, rgba(22, 31, 27, ${(0.95 * emOpacity).toFixed(3)}) 0%, ` +
        `rgba(16, 23, 20, ${(0.98 * emOpacity).toFixed(3)}) ${holeStop}%, ` +
        `rgba(12, 18, 16, ${(0.88 * emOpacity).toFixed(3)}) 100%)`;
    }

    const pct = Math.round(clamped * 100);
    this.devFillEl.style.width = `${pct}%`;
    if (pct < 35) {
      this.devTextEl.textContent = `暗房感光显影 ${pct}% · 左右晃动鼠标甩一甩加速`;
    } else if (pct < 75) {
      this.devTextEl.textContent = `色彩正在苏醒 ${pct}% · 继续轻甩唤醒暖光细节`;
    } else if (pct < 100) {
      this.devTextEl.textContent = `即将定影锁色 ${pct}% · 马上就清晰啦`;
    } else {
      this.devTextEl.textContent = `显影完成 100%`;
    }
  }

  private finishDevelopment(): void {
    if (this.stage !== 'developing') return;
    this.stage = 'developed';
    this.developProgress = 1;
    this.applyDevelopmentVisuals(1);

    this.rootEl.classList.remove('stage-developing');
    this.rootEl.classList.add('stage-developed');
    this.cardEl.classList.add('is-developed');
    this.devBarEl.classList.remove('visible');
    this.actionsBarEl.classList.add('visible');
    this.captionRowEl.classList.add('editable');

    // Warm champagne fixing shimmer sweep across the glossy print
    this.finishSweepEl.classList.remove('active');
    void this.finishSweepEl.offsetWidth;
    this.finishSweepEl.classList.add('active');

    this.audio.playPolaroidDeveloped();
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => this.spawnDevelopSparkle(), i * 75);
    }

    if (this.activeShot) {
      // Add to session strip if not already present
      if (!this.sessionShots.some((s) => s.id === this.activeShot!.id)) {
        this.sessionShots.unshift(this.activeShot);
        if (this.sessionShots.length > 6) {
          this.sessionShots.length = 6;
        }
        this.renderSessionStrip();
      }
      this.callbacks.onDeveloped?.(this.shotCounter, this.activeShot.film);
    }

    this.showSubtitle('显影完成！写一句冬夜签语，可一键同步挂上客厅相框与圣诞树水晶球', 4600);
  }

  private resetSpringState(): void {
    this.posX = 0;
    this.posY = 0;
    this.velX = 0;
    this.velY = 0;
    this.rotZ = 0;
    this.velRotZ = 0;
    this.rotY = 0;
    this.velRotY = 0;
    this.rotX = 0;
    this.velRotX = 0;
    this.hoverParallaxX = 0;
    this.hoverParallaxY = 0;
    this.hasPointerSample = false;
  }

  private startSpringLoop(): void {
    this.stopSpringLoop();
    this.lastRafTime = performance.now();
    const step = (now: number) => {
      if (this.stage !== 'developing' && this.stage !== 'developed') {
        this.rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastRafTime) * 0.001));
      this.lastRafTime = now;

      if (this.stage === 'developing') {
        // Passive natural darkroom development fallback (~8.6s even without shaking)
        this.advanceDevelopment(dt * 0.115);

        // Under-damped tactile cardstock spring
        const kPos = 54;
        const cPos = 9.2;
        const kRot = 68;
        const cRot = 7.4;

        this.velX += (-kPos * this.posX - cPos * this.velX) * dt;
        this.velY += (-kPos * this.posY - cPos * this.velY) * dt;
        this.posX = Math.max(-135, Math.min(135, this.posX + this.velX * dt));
        this.posY = Math.max(-55, Math.min(55, this.posY + this.velY * dt));

        this.velRotZ += (-kRot * this.rotZ - cRot * this.velRotZ) * dt;
        this.velRotY += (-kRot * this.rotY - cRot * this.velRotY) * dt;
        this.velRotX += (-kRot * this.rotX - cRot * this.velRotX) * dt;
        this.rotZ = Math.max(-24, Math.min(24, this.rotZ + this.velRotZ * dt));
        this.rotY = Math.max(-22, Math.min(22, this.rotY + this.velRotY * dt));
        this.rotX = Math.max(-14, Math.min(14, this.rotX + this.velRotX * dt));
      } else {
        // Developed stage: calm resting pose with subtle vintage tilt (-1.1deg) & soft hover parallax
        const targetRotZ = -1.1 + this.hoverParallaxX * 1.4;
        const targetRotY = this.hoverParallaxX * 5.2;
        const targetRotX = -this.hoverParallaxY * 3.8;
        const lerp = 1 - Math.exp(-dt * 8);
        this.posX += (0 - this.posX) * lerp;
        this.posY += (0 - this.posY) * lerp;
        this.rotZ += (targetRotZ - this.rotZ) * lerp;
        this.rotY += (targetRotY - this.rotY) * lerp;
        this.rotX += (targetRotX - this.rotX) * lerp;
      }

      this.cardWrapEl.style.transform =
        `perspective(1100px) translate3d(${this.posX.toFixed(1)}px, ${this.posY.toFixed(1)}px, 0) ` +
        `rotateZ(${this.rotZ.toFixed(2)}deg) rotateY(${this.rotY.toFixed(2)}deg) rotateX(${this.rotX.toFixed(2)}deg)`;

      // Dynamic glossy specular film reflection sweep tied to physical card tilt
      const sheenShift = 50 + this.rotY * 2.4 + this.rotZ * 1.25;
      const tiltEnergy = Math.min(1, (Math.abs(this.rotY) + Math.abs(this.rotZ) * 0.65) / 18);
      this.sheenEl.style.backgroundPosition = `${sheenShift.toFixed(1)}% 50%`;
      this.sheenEl.style.opacity = (0.16 + tiltEnergy * 0.42).toFixed(3);

      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private stopSpringLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private spawnDevelopSparkle(): void {
    if (!this.sparkleHostEl || this.sparkleHostEl.childElementCount > 14) return;
    const dot = document.createElement('span');
    dot.className = 'pl-sparkle';
    const angle = Math.random() * Math.PI * 2;
    const rx = 44 + Math.random() * 14;
    const ry = 44 + Math.random() * 14;
    dot.style.left = `${(50 + Math.cos(angle) * rx).toFixed(1)}%`;
    dot.style.top = `${(50 + Math.sin(angle) * ry).toFixed(1)}%`;
    dot.style.setProperty('--pl-dx', `${((Math.random() - 0.5) * 44).toFixed(1)}px`);
    dot.style.setProperty('--pl-dy', `${(-18 - Math.random() * 36).toFixed(1)}px`);
    this.sparkleHostEl.appendChild(dot);
    window.setTimeout(() => dot.remove(), 920);
  }

  private syncSaveButtonState(): void {
    const saved = Boolean(this.activeShot?.savedToAlbum);
    this.saveAlbumBtn.disabled = saved;
    this.saveAlbumBtn.classList.toggle('saved', saved);
    this.saveAlbumBtn.innerHTML = saved
      ? `${UI_ICONS.check}<span>已同步小屋相册</span>`
      : `${UI_ICONS.photo}<span>存入小屋相册</span>`;
  }

  private async handleSaveToAlbum(): Promise<void> {
    if (!this.activeShot || this.activeShot.savedToAlbum) return;
    const caption = this.captionInput.value.trim() || this.getCaptionPresets()[0];
    this.activeShot.caption = caption;

    this.saveAlbumBtn.disabled = true;
    this.saveAlbumBtn.innerHTML = `${UI_ICONS.photo}<span>正在同步…</span>`;

    try {
      const title = caption.slice(0, 22) || `1956 拍立得 #${this.activeShot.shotIndex}`;
      const fullCaption = `${caption} · ${FILM_MAP[this.activeShot.film].stampCode}`;
      await this.callbacks.onSaveToAlbum(this.activeShot.cleanDataUrl, title, fullCaption);
      this.activeShot.savedToAlbum = true;
      this.savedAlbumCounter++;
      this.audio.playSparkleChime();
      this.syncSaveButtonState();
      uiMotion.spawnSparkAtElement(this.saveAlbumBtn, 'gold', 12);
      this.renderSessionStrip();
      this.callbacks.onSavedToAlbum?.(caption, this.savedAlbumCounter);
      this.showSubtitle('已存入小屋相册！客厅茶几相框、圣诞树水晶球与 3D 照片星河均已实时同步', 4200);
    } catch {
      this.saveAlbumBtn.disabled = false;
      this.syncSaveButtonState();
      this.callbacks.onToast?.('写入本地相册失败，请稍后重试');
    }
  }

  private handleDownloadPolaroidPng(): void {
    if (!this.activeShot) return;
    const caption = this.captionInput.value.trim() || this.getCaptionPresets()[0];
    this.activeShot.caption = caption;

    const out = document.createElement('canvas');
    out.width = EXPORT_W;
    out.height = EXPORT_H;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // 1. Cream vintage cotton cardstock base
    ctx.fillStyle = '#f5eedf';
    ctx.fillRect(0, 0, EXPORT_W, EXPORT_H);
    const paperPat = this.getPaperPattern(ctx);
    if (paperPat) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.fillStyle = paperPat;
      ctx.fillRect(0, 0, EXPORT_W, EXPORT_H);
      ctx.restore();
    }

    // Subtle warm paper edge vignette & micro-bevel border
    const paperGrad = ctx.createRadialGradient(
      EXPORT_W * 0.5,
      EXPORT_H * 0.45,
      EXPORT_W * 0.25,
      EXPORT_W * 0.5,
      EXPORT_H * 0.5,
      EXPORT_H * 0.72
    );
    paperGrad.addColorStop(0, 'rgba(255, 252, 245, 0.16)');
    paperGrad.addColorStop(1, 'rgba(176, 152, 118, 0.24)');
    ctx.fillStyle = paperGrad;
    ctx.fillRect(0, 0, EXPORT_W, EXPORT_H);

    ctx.strokeStyle = 'rgba(138, 116, 86, 0.24)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, EXPORT_W - 4, EXPORT_H - 4);

    // 2. Slightly recessed Polaroid photo well
    ctx.save();
    ctx.fillStyle = '#121815';
    ctx.fillRect(EXPORT_PAD_X - 2, EXPORT_PAD_TOP - 2, EXPORT_PHOTO_SIZE + 4, EXPORT_PHOTO_SIZE + 4);
    ctx.drawImage(
      this.photoCanvas,
      EXPORT_PAD_X,
      EXPORT_PAD_TOP,
      EXPORT_PHOTO_SIZE,
      EXPORT_PHOTO_SIZE
    );
    // Subtle inner recess shadow around photo rim
    ctx.strokeStyle = 'rgba(24, 18, 14, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(EXPORT_PAD_X, EXPORT_PAD_TOP, EXPORT_PHOTO_SIZE, EXPORT_PHOTO_SIZE);
    ctx.restore();

    // 3. Handwritten-style commemorative caption
    const footerTop = EXPORT_PAD_TOP + EXPORT_PHOTO_SIZE;
    const footerH = EXPORT_H - footerTop;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2d241c';
    ctx.font = 'italic 500 40px "Georgia", "Songti SC", "STSong", "Noto Serif SC", serif';
    ctx.fillText(caption, EXPORT_W * 0.5, footerTop + footerH * 0.43, EXPORT_PHOTO_SIZE - 40);

    // Subtle vintage divider line
    ctx.strokeStyle = 'rgba(148, 122, 82, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(EXPORT_PAD_X + 24, footerTop + footerH * 0.67);
    ctx.lineTo(EXPORT_W - EXPORT_PAD_X - 24, footerTop + footerH * 0.67);
    ctx.stroke();

    // Embossed stamps along bottom edge
    ctx.font = '600 18px "Georgia", serif';
    ctx.fillStyle = 'rgba(128, 102, 66, 0.72)';
    ctx.textAlign = 'left';
    ctx.fillText(FILM_MAP[this.activeShot.film].stampCode, EXPORT_PAD_X + 26, footerTop + footerH * 0.8);

    ctx.textAlign = 'right';
    ctx.fillText('ELM STREET · DEC 24, 1956', EXPORT_W - EXPORT_PAD_X - 26, footerTop + footerH * 0.8);
    ctx.restore();

    this.audio.playPolaroidPenTick();

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const link = document.createElement('a');
    link.download = `elm-street-1956-polaroid-${stamp}.png`;
    link.href = out.toDataURL('image/png');
    link.click();

    this.showSubtitle('已保存高清 1956 实体拍立得收藏照 (.png)', 2800);
  }

  private renderSessionStrip(): void {
    if (this.sessionShots.length === 0) {
      this.stripEl.classList.remove('visible');
      this.stripEl.innerHTML = '';
      return;
    }

    const visibleShots = this.sessionShots.slice(0, 4);
    this.stripEl.innerHTML = visibleShots
      .map((s, idx) => {
        const isCurrent = this.activeShot?.id === s.id && this.stage === 'developed';
        const rot = idx % 2 === 0 ? -3.5 + idx * 0.6 : 2.8 - idx * 0.5;
        return `
          <button
            type="button"
            class="pl-strip-item ${isCurrent ? 'active' : ''}"
            data-pl-shot-id="${s.id}"
            style="--pl-thumb-rot:${rot.toFixed(1)}deg"
            title="重温拍立得 #${String(s.shotIndex).padStart(2, '0')} · ${this.escapeAttr(s.caption)}"
          >
            <img src="${s.cleanDataUrl}" alt="拍立得 #${s.shotIndex}" />
            <span class="pl-strip-cap">${s.savedToAlbum ? '✓ ' : ''}#${String(s.shotIndex).padStart(2, '0')}</span>
          </button>
        `;
      })
      .join('');

    this.stripEl.classList.add('visible');

    this.stripEl.querySelectorAll<HTMLButtonElement>('[data-pl-shot-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.plShotId;
        const found = this.sessionShots.find((s) => s.id === id);
        if (!found) return;
        this.reopenSessionShot(found);
      });
    });
  }

  private reopenSessionShot(shot: SessionShot): void {
    this.clearTimers();
    this.activeShot = shot;
    this.activeFilm = shot.film;
    this.syncFilmUi();

    const img = new Image();
    img.onload = () => {
      const ctx = this.photoCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
        ctx.drawImage(img, 0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
      }
    };
    img.src = shot.cleanDataUrl;

    this.stage = 'developed';
    this.developProgress = 1;
    this.resetSpringState();
    this.captionInput.value = shot.caption;
    this.cardStampFilmEl.textContent = FILM_MAP[shot.film].stampCode;
    this.cardStampDateEl.textContent = 'DEC 24 · 1956';
    this.applyDevelopmentVisuals(1);
    this.syncSaveButtonState();

    this.rootEl.classList.remove('stage-viewfinder', 'stage-ejecting', 'stage-developing');
    this.rootEl.classList.add('stage-developed');
    this.viewfinderLayerEl.classList.remove('visible');
    this.shutterDockEl.classList.remove('visible');
    this.darkroomLayerEl.classList.add('visible');
    this.ejectSlotEl.classList.remove('visible');
    this.devBarEl.classList.remove('visible');
    this.actionsBarEl.classList.add('visible');
    this.captionRowEl.classList.add('editable');
    this.cardEl.classList.remove('is-ejecting');
    this.cardEl.classList.add('is-developed');

    this.audio.playPolaroidPenTick();
    this.startSpringLoop();
    this.renderSessionStrip();
  }

  private regradeLatestShot(film: PolaroidFilmId): void {
    if (!this.activeShot || this.activeShot.id !== this.lastRawShotId) return;
    this.renderGradedPhoto(this.rawSnapshotCanvas, 0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE, film);
    const pctx = this.photoCanvas.getContext('2d');
    if (pctx) {
      pctx.clearRect(0, 0, PHOTO_RENDER_SIZE, PHOTO_RENDER_SIZE);
      pctx.drawImage(this.currentPhotoCanvas, 0, 0);
    }
    this.activeShot.film = film;
    this.activeShot.cleanDataUrl = this.currentPhotoCanvas.toDataURL('image/jpeg', 0.92);
    this.activeShot.savedToAlbum = false;
    this.cardStampFilmEl.textContent = FILM_MAP[film].stampCode;
    this.syncSaveButtonState();
    this.renderSessionStrip();
    if (this.stage === 'developed') {
      this.finishSweepEl.classList.remove('active');
      void this.finishSweepEl.offsetWidth;
      this.finishSweepEl.classList.add('active');
    }
    this.showSubtitle(`已重新冲洗为「${FILM_MAP[film].label}」风格`, 2000);
  }

  private renderGradedPhoto(
    srcCanvas: HTMLCanvasElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    film: PolaroidFilmId
  ): void {
    const ctx = this.currentPhotoCanvas.getContext('2d');
    if (!ctx) return;
    const size = PHOTO_RENDER_SIZE;
    const preset = FILM_MAP[film];

    ctx.save();
    ctx.clearRect(0, 0, size, size);

    // Base color-graded draw
    ctx.filter = preset.canvasFilter;
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, size, size);
    ctx.filter = 'none';

    // Film-specific optical glaze & halation
    if (film === 'kodachrome') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(255, 198, 122, 0.14)';
      ctx.fillRect(0, 0, size, size);
      // Subtle warm vintage shadow lift with evergreen undertone
      ctx.globalCompositeOperation = 'lighten';
      ctx.fillStyle = 'rgba(18, 34, 28, 0.14)';
      ctx.fillRect(0, 0, size, size);
    } else if (film === 'fujiNight') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(122, 178, 238, 0.15)';
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = 'lighten';
      ctx.fillStyle = 'rgba(14, 24, 38, 0.12)';
      ctx.fillRect(0, 0, size, size);
    } else if (film === 'creamMist') {
      // Authentic 1/4 Black Pro-Mist dreamy glow halation
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.27;
      ctx.filter = 'blur(12px) brightness(1.08) saturate(1.12)';
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, size, size);
      ctx.restore();

      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(255, 224, 194, 0.16)';
      ctx.fillRect(0, 0, size, size);
    } else if (film === 'silver56') {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(220, 214, 198, 0.10)';
      ctx.fillRect(0, 0, size, size);
    }

    ctx.globalCompositeOperation = 'source-over';

    // Organic fine film grain overlay
    const grain = this.getGrainCanvas();
    if (grain) {
      ctx.save();
      ctx.globalAlpha = film === 'silver56' ? 0.13 : 0.085;
      ctx.globalCompositeOperation = 'overlay';
      const pat = ctx.createPattern(grain, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, size, size);
      }
      ctx.restore();
    }

    // Classic 1956 optical lens vignette
    const vig = ctx.createRadialGradient(
      size * 0.5,
      size * 0.48,
      size * 0.34,
      size * 0.5,
      size * 0.5,
      size * 0.74
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, film === 'silver56' ? 'rgba(8, 8, 8, 0.38)' : 'rgba(14, 10, 6, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    ctx.restore();
  }

  private getPaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (!this.paperPatternCanvas) {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const pctx = c.getContext('2d');
      if (pctx) {
        pctx.fillStyle = '#f5eedf';
        pctx.fillRect(0, 0, 160, 160);
        const img = pctx.getImageData(0, 0, 160, 160);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const n = (Math.random() - 0.5) * 16;
          d[i] = Math.max(0, Math.min(255, d[i] + n));
          d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.94));
          d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.85));
        }
        pctx.putImageData(img, 0, 0);
      }
      this.paperPatternCanvas = c;
    }
    return ctx.createPattern(this.paperPatternCanvas, 'repeat');
  }

  private getGrainCanvas(): HTMLCanvasElement | null {
    if (this.grainCanvas) return this.grainCanvas;
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 180;
    const gctx = c.getContext('2d');
    if (!gctx) return null;
    const img = gctx.createImageData(180, 180);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 128 + Math.round((Math.random() - 0.5) * 90);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
    this.grainCanvas = c;
    return c;
  }

  private showSubtitle(text: string, durationMs = 3600): void {
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    this.subtitleTextEl.textContent = text;
    this.subtitleEl.classList.add('visible');
    this.subtitleTimer = window.setTimeout(() => {
      this.subtitleEl.classList.remove('visible');
      this.subtitleTimer = null;
    }, durationMs);
  }

  private clearTimers(): void {
    if (this.ejectTimer !== null) {
      window.clearTimeout(this.ejectTimer);
      this.ejectTimer = null;
    }
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    if (this.focusPulseTimer !== null) {
      window.clearTimeout(this.focusPulseTimer);
      this.focusPulseTimer = null;
    }
  }

  private escapeAttr(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.close();
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('devicemotion', this.handleDeviceMotion);
    this.rootEl.remove();
    this.flashEl.remove();
  }
}
