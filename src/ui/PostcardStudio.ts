import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export type PostcardLayout = 'classic' | 'polaroid';
export type PostcardFilter = 'kodachrome' | 'hearth' | 'silver' | 'natural';

export interface PostcardStudioCallbacks {
  /** Synchronously render & return the WebGL canvas for crisp zero-blackout capture */
  onCaptureFrame: () => HTMLCanvasElement | null;
  /** Optional: save generated postcard PNG into local IndexedDB album */
  onSaveToAlbum?: (file: File) => Promise<void>;
  /** Fired whenever the user snaps or exports a postcard (for Ritual step 5) */
  onPostcardActivity?: (kind: 'capture' | 'download' | 'album') => void;
  /** Toast notification */
  onToast?: (msg: string) => void;
}

interface BlessingPreset {
  heading: string;
  body: string;
  sign: string;
}

const BLESSING_PRESETS: BlessingPreset[] = [
  {
    heading: 'Merry Christmas · 1956',
    body: '榆树街的雪落了一整夜，壁炉里的松木正暖，愿这份 1956 年的炉火与星光，伴你岁岁平安。',
    sign: '— 寄自 Elm Street 平安夜',
  },
  {
    heading: 'Silent Night, Holy Night',
    body: '蒸汽小火车绕着冷杉树呜呜启程，钢琴角飘出温柔的平安夜旋律。祝你圣诞快乐，所愿皆成。',
    sign: '— 1956 · 圣诞小屋留念',
  },
  {
    heading: 'Warm Wishes From 1956',
    body: '窗外是漫天极光与飞雪，窗内是热可可与摇曳烛光。把这一刻的冬夜温暖，装进明信片寄给你。',
    sign: '— 致最珍贵的冬日回忆',
  },
  {
    heading: 'Season’s Greetings',
    body: '愿你的圣诞袜装满惊喜，愿你的冬天永远有壁炉、猫、音乐与久违的温柔。',
    sign: '— Elm Street · Dec 24, 1956',
  },
];

const FILTER_LABELS: Record<PostcardFilter, string> = {
  kodachrome: '1956 柯达暖棕',
  hearth: '壁炉暖金',
  silver: '冬夜银盐',
  natural: '原片直出',
};

const CANVAS_W = 1600;
const CANVAS_H = 1120;

export class PostcardStudio {
  private audio: ChristmasAudioEngine;
  private callbacks: PostcardStudioCallbacks;

  private backdropEl!: HTMLDivElement;
  private previewCanvas!: HTMLCanvasElement;
  private flashEl!: HTMLDivElement;
  private headingInput!: HTMLInputElement;
  private bodyInput!: HTMLTextAreaElement;
  private signInput!: HTMLInputElement;
  private sealHintEl!: HTMLElement;
  private saveAlbumBtn!: HTMLButtonElement;

  private sourceSnapshot: HTMLCanvasElement | null = null;
  private paperPattern: CanvasPattern | null = null;
  private isOpen = false;
  private ritualCompleted = false;

  private layout: PostcardLayout = 'classic';
  private filter: PostcardFilter = 'kodachrome';
  private presetIdx = 0;
  private boundKeyDown: (e: KeyboardEvent) => void;

  constructor(audio: ChristmasAudioEngine, callbacks: PostcardStudioCallbacks) {
    this.audio = audio;
    this.callbacks = callbacks;
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      }
    };
    this.buildDom();
    this.bindEvents();
  }

  private buildDom(): void {
    // Fullscreen warm shutter flash overlay
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'postcard-shutter-flash';
    document.body.appendChild(this.flashEl);

    // Modal backdrop
    this.backdropEl = document.createElement('div');
    this.backdropEl.id = 'postcard-studio-modal';
    this.backdropEl.className = 'modal-backdrop postcard-studio-backdrop';
    this.backdropEl.setAttribute('role', 'dialog');
    this.backdropEl.setAttribute('aria-modal', 'true');
    this.backdropEl.setAttribute('aria-label', '1956 复古明信片拍照工坊');

    const first = BLESSING_PRESETS[0];
    this.backdropEl.innerHTML = `
      <div class="modal-card postcard-studio-card lg-surface">
        <div class="modal-header">
          <div>
            <p class="studio-eyebrow">ELM STREET PHOTO STUDIO · 1956</p>
            <h2 class="modal-title">1956 复古明信片拍照工坊</h2>
          </div>
          <button type="button" id="ps-close" class="modal-close-btn" aria-label="关闭">
            ${UI_ICONS.close}
          </button>
        </div>

        <div class="ps-body">
          <div class="ps-preview-col">
            <div class="ps-canvas-stage">
              <canvas id="ps-preview-canvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
            </div>
            <div class="ps-preview-meta">
              <span id="ps-seal-hint" class="ps-seal-hint">${UI_ICONS.stamp}<span>已加盖 1956 榆树街复古邮票与邮戳</span></span>
              <button type="button" id="ps-retake" class="ps-ghost-btn">${UI_ICONS.camera}<span>重新取景再拍</span></button>
            </div>
          </div>

          <div class="ps-controls-col">
            <div class="ps-field-group">
              <span class="ps-label">明信片版式</span>
              <div class="ps-chip-row" data-lg-group="ps-layout" data-lg-pill="crimson">
                <button type="button" class="ps-chip active" data-ps-layout="classic">典藏画报款</button>
                <button type="button" class="ps-chip" data-ps-layout="polaroid">宝丽来手账款</button>
              </div>
            </div>

            <div class="ps-field-group">
              <span class="ps-label">1956 胶片滤镜</span>
              <div class="ps-chip-row four" data-lg-group="ps-filter" data-lg-pill="gold">
                ${(Object.keys(FILTER_LABELS) as PostcardFilter[])
                  .map(
                    (k) =>
                      `<button type="button" class="ps-chip ${k === this.filter ? 'active' : ''}" data-ps-filter="${k}">${FILTER_LABELS[k]}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="ps-field-group">
              <div class="ps-label-row">
                <span class="ps-label">明信片寄语（实时排版）</span>
                <button type="button" id="ps-next-blessing" class="ps-link-btn" data-lg-spark="gold">${UI_ICONS.sparkle}<span>换一条复古祝福</span></button>
              </div>
              <input id="ps-heading-input" class="ps-input" type="text" maxlength="36" value="${this.escapeAttr(first.heading)}" placeholder="节日标题…" />
              <textarea id="ps-body-input" class="ps-textarea" rows="3" maxlength="92" placeholder="写下你的平安夜祝福…">${this.escapeHtml(first.body)}</textarea>
              <input id="ps-sign-input" class="ps-input" type="text" maxlength="32" value="${this.escapeAttr(first.sign)}" placeholder="落款署名…" />
            </div>

            <div class="ps-actions">
              <button type="button" id="ps-download" class="ps-primary-btn" data-lg-spark="gold">${UI_ICONS.download}<span>下载高清明信片 (.png)</span></button>
              <button type="button" id="ps-save-album" class="ps-secondary-btn" data-lg-spark="gold">${UI_ICONS.photo}<span>珍藏到我的相册</span></button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(this.backdropEl);

    this.previewCanvas = this.backdropEl.querySelector('#ps-preview-canvas') as HTMLCanvasElement;
    this.headingInput = this.backdropEl.querySelector('#ps-heading-input') as HTMLInputElement;
    this.bodyInput = this.backdropEl.querySelector('#ps-body-input') as HTMLTextAreaElement;
    this.signInput = this.backdropEl.querySelector('#ps-sign-input') as HTMLInputElement;
    this.sealHintEl = this.backdropEl.querySelector('#ps-seal-hint') as HTMLElement;
    this.saveAlbumBtn = this.backdropEl.querySelector('#ps-save-album') as HTMLButtonElement;
  }

  private bindEvents(): void {
    this.backdropEl.querySelector('#ps-close')!.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.backdropEl.querySelector('#ps-retake')!.addEventListener('click', () => {
      this.close();
      this.callbacks.onToast?.('调整到心仪的镜头角度后，点击底栏「明信片」或按 C 键即可重新抓拍');
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-ps-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.layout = btn.dataset.psLayout as PostcardLayout;
        this.backdropEl.querySelectorAll('[data-ps-layout]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderPostcard();
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-ps-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filter = btn.dataset.psFilter as PostcardFilter;
        this.backdropEl.querySelectorAll('[data-ps-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderPostcard();
      });
    });

    this.backdropEl.querySelector('#ps-next-blessing')!.addEventListener('click', () => {
      this.presetIdx = (this.presetIdx + 1) % BLESSING_PRESETS.length;
      const p = BLESSING_PRESETS[this.presetIdx];
      this.headingInput.value = p.heading;
      this.bodyInput.value = p.body;
      this.signInput.value = p.sign;
      this.audio.playBookFlip();
      this.renderPostcard();
    });

    const onTextEdit = () => this.renderPostcard();
    this.headingInput.addEventListener('input', onTextEdit);
    this.bodyInput.addEventListener('input', onTextEdit);
    this.signInput.addEventListener('input', onTextEdit);

    this.backdropEl.querySelector('#ps-download')!.addEventListener('click', () => this.downloadPng());
    this.saveAlbumBtn.addEventListener('click', () => void this.saveToLocalAlbum());

    window.addEventListener('keydown', this.boundKeyDown, true);
  }

  setRitualCompleted(done: boolean): void {
    this.ritualCompleted = done;
    this.sealHintEl.innerHTML = done
      ? `${UI_ICONS.sparkle}<span>已解锁「1956 平安夜守护者」金箔火漆纪念章</span>`
      : `${UI_ICONS.stamp}<span>已加盖 1956 榆树街复古邮票与邮戳（完成平安夜仪式升级金箔章）</span>`;
    this.sealHintEl.classList.toggle('is-gold-seal', done);
    if (this.isOpen) {
      this.renderPostcard();
    }
  }

  isModalOpen(): boolean {
    return this.isOpen;
  }

  /** Capture current 3D frame with vintage shutter sound & flash, then open studio */
  captureAndOpen(): void {
    const webglCanvas = this.callbacks.onCaptureFrame();
    if (!webglCanvas || webglCanvas.width === 0 || webglCanvas.height === 0) {
      this.callbacks.onToast?.('场景正在加载中，请稍候再试拍照');
      return;
    }

    // Copy WebGL canvas synchronously right after post.render() so it never blanks out
    if (!this.sourceSnapshot) {
      this.sourceSnapshot = document.createElement('canvas');
    }
    this.sourceSnapshot.width = webglCanvas.width;
    this.sourceSnapshot.height = webglCanvas.height;
    const sctx = this.sourceSnapshot.getContext('2d');
    if (sctx) {
      sctx.drawImage(webglCanvas, 0, 0);
    }

    // Vintage shutter audio + soft warm camera flash
    this.audio.playCameraShutter();
    this.flashEl.classList.remove('active');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('active');

    this.isOpen = true;
    this.renderPostcard();
    this.backdropEl.classList.add('open');
    requestAnimationFrame(() => uiMotion.syncScope(this.backdropEl, true));
    this.callbacks.onPostcardActivity?.('capture');
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdropEl.classList.remove('open');
  }

  private ensurePaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (this.paperPattern) return this.paperPattern;
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 160;
    pCanvas.height = 160;
    const pctx = pCanvas.getContext('2d');
    if (!pctx) return null;
    pctx.fillStyle = '#f5ead6';
    pctx.fillRect(0, 0, 160, 160);
    const img = pctx.getImageData(0, 0, 160, 160);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.82));
    }
    pctx.putImageData(img, 0, 0);
    this.paperPattern = ctx.createPattern(pCanvas, 'repeat');
    return this.paperPattern;
  }

  private getCanvasFilterCss(): string {
    switch (this.filter) {
      case 'kodachrome':
        return 'contrast(1.07) saturate(1.09) sepia(0.18) brightness(1.02)';
      case 'hearth':
        return 'contrast(1.05) saturate(1.18) sepia(0.11) brightness(1.04)';
      case 'silver':
        return 'contrast(1.13) saturate(0.74) sepia(0.08) brightness(0.99)';
      case 'natural':
      default:
        return 'none';
    }
  }

  private drawCoverPhoto(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void {
    if (!this.sourceSnapshot) return;
    const sw = this.sourceSnapshot.width;
    const sh = this.sourceSnapshot.height;
    const srcRatio = sw / sh;
    const dstRatio = dw / dh;

    let sx = 0;
    let sy = 0;
    let cw = sw;
    let ch = sh;
    if (srcRatio > dstRatio) {
      cw = sh * dstRatio;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / dstRatio;
      sy = (sh - ch) * 0.5;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();

    ctx.filter = this.getCanvasFilterCss();
    ctx.drawImage(this.sourceSnapshot, sx, sy, cw, ch, dx, dy, dw, dh);
    ctx.filter = 'none';

    // Subtle film color glaze
    if (this.filter === 'kodachrome') {
      ctx.fillStyle = 'rgba(218, 162, 86, 0.08)';
      ctx.fillRect(dx, dy, dw, dh);
    } else if (this.filter === 'hearth') {
      const glow = ctx.createRadialGradient(dx + dw * 0.5, dy + dh * 0.55, dw * 0.08, dx + dw * 0.5, dy + dh * 0.55, dw * 0.68);
      glow.addColorStop(0, 'rgba(255, 198, 112, 0.09)');
      glow.addColorStop(1, 'rgba(34, 16, 8, 0.24)');
      ctx.fillStyle = glow;
      ctx.fillRect(dx, dy, dw, dh);
    } else if (this.filter === 'silver') {
      ctx.fillStyle = 'rgba(36, 56, 84, 0.10)';
      ctx.fillRect(dx, dy, dw, dh);
    }

    // Soft classic optical vignette
    const vig = ctx.createRadialGradient(
      dx + dw * 0.5,
      dy + dh * 0.5,
      Math.min(dw, dh) * 0.36,
      dx + dw * 0.5,
      dy + dh * 0.5,
      Math.max(dw, dh) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(18, 12, 7, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(dx, dy, dw, dh);

    ctx.restore();
  }

  private renderPostcard(): void {
    const ctx = this.previewCanvas.getContext('2d');
    if (!ctx) return;

    const heading = this.headingInput.value.trim() || 'Merry Christmas · 1956';
    const body = this.bodyInput.value.trim() || '愿 1956 年的壁炉暖光与星尘，伴你度过每一个平安喜乐的冬夜。';
    const sign = this.signInput.value.trim() || '— Elm Street · Dec 24, 1956';

    // Base warm cream parchment background
    const pat = this.ensurePaperPattern(ctx);
    ctx.fillStyle = pat ?? '#f5ead6';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle paper edge aging gradient
    const edgeGrad = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_H * 0.35,
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_W * 0.65
    );
    edgeGrad.addColorStop(0, 'rgba(255, 250, 240, 0.08)');
    edgeGrad.addColorStop(1, 'rgba(148, 114, 68, 0.16)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (this.layout === 'classic') {
      this.renderClassicLayout(ctx, heading, body, sign);
    } else {
      this.renderPolaroidLayout(ctx, heading, body, sign);
    }
  }

  private renderClassicLayout(
    ctx: CanvasRenderingContext2D,
    heading: string,
    body: string,
    sign: string
  ): void {
    // Double antique bronze foil border
    ctx.strokeStyle = 'rgba(166, 125, 62, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, CANVAS_W - 48, CANVAS_H - 48);

    ctx.strokeStyle = 'rgba(166, 125, 62, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(34, 34, CANVAS_W - 68, CANVAS_H - 68);

    // Photo frame area
    const px = 56;
    const py = 54;
    const pw = CANVAS_W - 112;
    const ph = 770;

    // Subtle inner drop shadow behind photo
    ctx.save();
    ctx.fillStyle = 'rgba(32, 20, 10, 0.20)';
    ctx.fillRect(px + 4, py + 5, pw, ph);
    ctx.restore();

    this.drawCoverPhoto(ctx, px, py, pw, ph);

    // Crisp gold hairline around photo
    ctx.strokeStyle = 'rgba(196, 154, 88, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);

    // Corner tiny gold diamonds on photo frame
    this.drawCornerOrnaments(ctx, px, py, pw, ph);

    // Bottom editorial text & stamp band (y = 842..1074)
    const textX = 64;
    const textMaxW = 1010;

    ctx.fillStyle = '#6f2222';
    ctx.font = '600 40px Georgia, "Times New Roman", "Noto Serif SC", serif';
    ctx.textBaseline = 'top';
    ctx.fillText(heading, textX, 854, textMaxW);

    ctx.fillStyle = '#3c2b1e';
    ctx.font = '400 24px "Noto Serif SC", Georgia, serif';
    this.drawWrappedText(ctx, body, textX, 912, textMaxW, 36, 2);

    ctx.fillStyle = '#7c5d36';
    ctx.font = 'italic 22px Georgia, "Noto Serif SC", serif';
    ctx.fillText(sign, textX, 1004, textMaxW);

    // Subtle vertical postal divider line
    ctx.strokeStyle = 'rgba(166, 125, 62, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(1118, 852);
    ctx.lineTo(1118, 1054);
    ctx.stroke();

    // Right side: 1956 Vintage Postage Stamp + Circular Postmark + Wax Seal
    this.drawVintageStamp(ctx, 1384, 862, 138, 168);
    this.drawPostmark(ctx, 1264, 938, 72, -0.14);
    this.drawWaxSeal(ctx, 1184, 1008, 36, this.ritualCompleted);
  }

  private renderPolaroidLayout(
    ctx: CanvasRenderingContext2D,
    heading: string,
    body: string,
    sign: string
  ): void {
    // Soft Polaroid card shadow & warm ivory mat
    ctx.fillStyle = '#fbf5e8';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle paper grain overlay
    const pat = this.ensurePaperPattern(ctx);
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.restore();
    }

    const px = 68;
    const py = 58;
    const pw = CANVAS_W - 136;
    const ph = 796;

    this.drawCoverPhoto(ctx, px, py, pw, ph);

    ctx.strokeStyle = 'rgba(72, 54, 36, 0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);

    // Centered handwritten note block
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    ctx.fillStyle = '#2d1f15';
    ctx.font = '600 42px Georgia, "Noto Serif SC", serif';
    ctx.fillText(heading, CANVAS_W * 0.5, 882, 1120);

    ctx.fillStyle = '#4e3b2b';
    ctx.font = '400 24px "Noto Serif SC", Georgia, serif';
    this.drawWrappedText(ctx, body, CANVAS_W * 0.5, 938, 1080, 32, 2);

    ctx.fillStyle = '#8b6a41';
    ctx.font = 'italic 21px Georgia, "Noto Serif SC", serif';
    ctx.fillText(`${sign}   ·   DEC 24, 1956`, CANVAS_W * 0.5, 1012, 1020);
    ctx.textAlign = 'left';

    // Tilted postmark & wax seal at bottom-right
    this.drawPostmark(ctx, 1418, 962, 66, 0.16);
    this.drawWaxSeal(ctx, 1306, 998, 34, this.ritualCompleted);
  }

  private drawCornerOrnaments(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const corners: Array<[number, number]> = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    ctx.fillStyle = '#c99b52';
    for (const [cx, cy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }

  private drawVintageStamp(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    ctx.save();
    // Perforated white paper backing
    ctx.fillStyle = '#fbf4e3';
    ctx.shadowColor = 'rgba(42, 24, 10, 0.18)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillRect(x, y, w, h);
    ctx.shadowColor = 'transparent';

    // Perforation notches along edges
    ctx.fillStyle = '#efe2c7';
    const step = 14;
    for (let tx = x + 7; tx < x + w; tx += step) {
      ctx.beginPath();
      ctx.arc(tx, y, 3.2, 0, Math.PI * 2);
      ctx.arc(tx, y + h, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let ty = y + 7; ty < y + h; ty += step) {
      ctx.beginPath();
      ctx.arc(x, ty, 3.2, 0, Math.PI * 2);
      ctx.arc(x + w, ty, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner deep crimson stamp body
    const pad = 11;
    ctx.fillStyle = '#7e2226';
    ctx.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2);

    ctx.strokeStyle = 'rgba(235, 200, 128, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + pad + 4, y + pad + 4, w - (pad + 4) * 2, h - (pad + 4) * 2);

    // Stylized gold Christmas tree emblem
    const cx = x + w * 0.5;
    ctx.fillStyle = '#f0cc82';
    // Star
    ctx.beginPath();
    ctx.arc(cx, y + 40, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Tree tiers
    const tiers = [
      { top: y + 46, bot: y + 74, halfW: 18 },
      { top: y + 64, bot: y + 96, halfW: 26 },
      { top: y + 84, bot: y + 118, halfW: 34 },
    ];
    for (const t of tiers) {
      ctx.beginPath();
      ctx.moveTo(cx, t.top);
      ctx.lineTo(cx - t.halfW, t.bot);
      ctx.lineTo(cx + t.halfW, t.bot);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(cx - 5, y + 118, 10, 10);

    // Denomination & Year
    ctx.fillStyle = '#f8e6be';
    ctx.textAlign = 'center';
    ctx.font = '700 13px Georgia, serif';
    ctx.fillText('5¢ · USA 1956', cx, y + h - 22);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  private drawPostmark(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    angle: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(84, 54, 34, 0.44)';
    ctx.fillStyle = 'rgba(84, 54, 34, 0.50)';
    ctx.lineWidth = 2.2;

    // Outer & inner rings
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
    ctx.stroke();

    // Wavy cancellation lines extending right toward stamp
    ctx.lineWidth = 1.6;
    for (let row = -1; row <= 1; row++) {
      const ly = row * 12;
      ctx.beginPath();
      ctx.moveTo(r + 6, ly);
      for (let x = 0; x <= 68; x += 8) {
        ctx.lineTo(r + 6 + x, ly + Math.sin(x * 0.24) * 3.5);
      }
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px Georgia, serif';
    ctx.fillText('ELM STREET', 0, -22);
    ctx.font = '700 15px Georgia, serif';
    ctx.fillText('DEC 24', 0, 0);
    ctx.font = '700 13px Georgia, serif';
    ctx.fillText('1956', 0, 21);

    ctx.textAlign = 'left';
    ctx.restore();
  }

  private drawWaxSeal(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    goldEdition: boolean
  ): void {
    ctx.save();
    ctx.translate(cx, cy);

    // Organic scalloped wax perimeter
    ctx.beginPath();
    const lobes = 14;
    for (let i = 0; i <= lobes * 4; i++) {
      const a = (i / (lobes * 4)) * Math.PI * 2;
      const rr = r + Math.sin(a * lobes) * 2.1 + Math.cos(a * 5) * 1.4;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.1);
    if (goldEdition) {
      grad.addColorStop(0, '#f4d58d');
      grad.addColorStop(0.55, '#c6933c');
      grad.addColorStop(1, '#7c5319');
    } else {
      grad.addColorStop(0, '#b53a3e');
      grad.addColorStop(0.6, '#841e22');
      grad.addColorStop(1, '#4f1013');
    }
    ctx.shadowColor = 'rgba(38, 16, 10, 0.28)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Recessed inner ring
    ctx.strokeStyle = goldEdition ? 'rgba(255, 242, 200, 0.72)' : 'rgba(244, 206, 146, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Center star or 56 monogram
    ctx.fillStyle = goldEdition ? '#fff5d6' : '#f4d9a6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 16px Georgia, serif';
    ctx.fillText(goldEdition ? '★56' : '56', 0, 1);

    ctx.textAlign = 'left';
    ctx.restore();
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number
  ): void {
    const chars = Array.from(text);
    let line = '';
    let curY = y;
    let lineCount = 0;

    for (let i = 0; i < chars.length; i++) {
      const testLine = line + chars[i];
      if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
        lineCount++;
        if (lineCount >= maxLines) {
          ctx.fillText(line.slice(0, -1) + '…', x, curY);
          return;
        }
        ctx.fillText(line, x, curY);
        line = chars[i];
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, curY);
    }
  }

  private downloadPng(): void {
    const pad = (n: number) => String(n).padStart(2, '0');
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const link = document.createElement('a');
    link.download = `1956-christmas-postcard-${stamp}.png`;
    link.href = this.previewCanvas.toDataURL('image/png');
    link.click();

    this.audio.playSparkleChime();
    this.callbacks.onPostcardActivity?.('download');
    this.callbacks.onToast?.('1956 复古圣诞明信片高清 PNG 已保存！');
  }

  private async saveToLocalAlbum(): Promise<void> {
    if (!this.callbacks.onSaveToAlbum) return;
    this.saveAlbumBtn.disabled = true;
    const labelSpan = this.saveAlbumBtn.querySelector('span');
    const origText = labelSpan ? labelSpan.textContent : this.saveAlbumBtn.textContent;
    if (labelSpan) {
      labelSpan.textContent = '正在冲印入册…';
    } else {
      this.saveAlbumBtn.textContent = '正在冲印入册…';
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        this.previewCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (blob) {
        const file = new File([blob], `1956-postcard-${Date.now()}.png`, { type: 'image/png' });
        await this.callbacks.onSaveToAlbum(file);
        this.callbacks.onPostcardActivity?.('album');
      }
    } finally {
      this.saveAlbumBtn.disabled = false;
      if (labelSpan) {
        labelSpan.textContent = origText ?? '珍藏到我的相册';
      } else {
        this.saveAlbumBtn.textContent = origText ?? '珍藏到我的相册';
      }
    }
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private escapeAttr(str: string): string {
    return this.escapeHtml(str).replace(/"/g, '&quot;');
  }

  dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown, true);
    this.backdropEl.remove();
    this.flashEl.remove();
  }
}
