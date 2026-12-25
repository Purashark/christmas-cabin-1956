import {
  FORTUNE_EMBLEM_META,
  getSurpriseConfig,
  RARITY_META,
  type FortuneEmblem,
  type SurpriseConfig,
} from '../config/surpriseConfig';
import type { OwnedVoucher, SurpriseStateStore } from '../core/SurpriseStateStore';
import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import type { SpaceId } from '../types';
import {
  VoucherWalletModal,
  buildFortuneCornerFrameSvg,
  buildFortuneEmblemSvg,
} from './VoucherWalletModal';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export interface FinaleDirectorCallbacks {
  getActiveSpaceId: () => SpaceId;
  switchToSpace: (
    id: SpaceId,
    options?: { warmFlash?: boolean; fadeMs?: number; waitIfBusy?: boolean }
  ) => Promise<void>;
  getPhotoCount?: () => number;
  ensureSoundForFinale?: () => boolean;
  onPauseMedia?: (paused: boolean) => void;
  beginInteriorAct1: (durationSec: number) => void;
  beginInteriorAct2: (durationSec: number) => void;
  endInteriorFinale: (restoreCamera: boolean) => void;
  beginSnowGlobeIntro: (durationSec: number) => void;
  showSnowGlobeWord: (text: string, idx: number, total: number, durationSec: number) => void;
  beginSnowGlobeGalaxyPhotos: (durationSec: number) => void;
  focusSnowGlobePhoto: (slotIndex: number) => void;
  clearSnowGlobePhotoFocus: () => void;
  beginSnowGlobeLetterBackdrop: () => void;
  endSnowGlobeFinale: () => void;
  onFinaleActiveChange: (active: boolean) => void;
  onOpenWallet?: () => void;
  onToast: (message: string) => void;
}

type FinaleAct = 0 | 1 | 2 | 3 | 4;

interface SealParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'wax' | 'star' | 'spark';
}

const CANDLE_WISH_SESSION_KEY = 'xmas1956_latest_candle_wish';

const ACT_LABELS: Record<Exclude<FinaleAct, 0>, string> = {
  1: 'ACT I · 暖夜极光',
  2: 'ACT II · 掠窗雪橇',
  3: 'ACT III · 名字星河',
  4: 'ACT IV · 平安夜来信',
};

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateCn(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export class FinaleDirector {
  private store: SurpriseStateStore;
  private audio: ChristmasAudioEngine;
  private callbacks: FinaleDirectorCallbacks;

  private rootEl!: HTMLElement;
  private topBarEl!: HTMLElement;
  private bottomBarEl!: HTMLElement;
  private actLabelEl!: HTMLElement;
  private stepDotsEl!: HTMLElement;
  private nextBtnEl!: HTMLButtonElement;
  private exitBtnEl!: HTMLButtonElement;
  private subtitleWrapEl!: HTMLElement;
  private subtitleEyebrowEl!: HTMLElement;
  private subtitleTextEl!: HTMLElement;
  private goldFadeEl!: HTMLElement;
  private act4StageEl!: HTMLElement;
  private fxCanvas!: HTMLCanvasElement;
  private fxCtx!: CanvasRenderingContext2D;

  private active = false;
  private paused = false;
  private previewMode = false;
  private currentAct: FinaleAct = 0;
  private runId = 0;
  private timers: Array<{
    id: number | null;
    remainingMs: number;
    startedAt: number;
    expectedRun: number;
    fn: () => void;
  }> = [];
  private sealOpened = false;
  private latestWish = '';
  private ssrVoucher: OwnedVoucher | null = null;
  private ssrNewlyGranted = false;

  private fxParticles: SealParticle[] = [];
  private fxRafId: number | null = null;
  private fxLastMs = 0;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundResize: () => void;

  constructor(
    store: SurpriseStateStore,
    audio: ChristmasAudioEngine,
    callbacks: FinaleDirectorCallbacks
  ) {
    this.store = store;
    this.audio = audio;
    this.callbacks = callbacks;

    this.mountDom();

    this.boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.boundResize = () => this.resizeFxCanvas();
    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('resize', this.boundResize);
  }

  private mountDom(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'finale-director-root';
    this.rootEl.className = 'fn-root';
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.rootEl.innerHTML = `
      <div class="fn-letterbox fn-letterbox-top" id="fn-top-bar">
        <div class="fn-top-left">
          <span class="fn-act-label" id="fn-act-label">ACT I · 暖夜极光</span>
          <span class="fn-step-dots" id="fn-step-dots" aria-hidden="true">
            <i data-step="1"></i>
            <i data-step="2"></i>
            <i data-step="3"></i>
            <i data-step="4"></i>
          </span>
        </div>
        <div class="fn-top-right">
          <button type="button" class="fn-ctrl-btn fn-ctrl-next" id="fn-btn-next" data-lg-sound="none">
            <span>下一幕</span>${UI_ICONS.arrowRight}
          </button>
          <span class="fn-ctrl-sep" aria-hidden="true"></span>
          <button type="button" class="fn-ctrl-btn subtle" id="fn-btn-exit" data-lg-sound="none">
            ${UI_ICONS.close}<span>退出专场</span><kbd class="fn-kbd">Esc</kbd>
          </button>
        </div>
      </div>

      <div class="fn-subtitle-wrap" id="fn-subtitle-wrap" aria-live="polite">
        <div class="fn-subtitle-eyebrow" id="fn-subtitle-eyebrow"></div>
        <div class="fn-subtitle-text" id="fn-subtitle-text"></div>
      </div>

      <div class="fn-letterbox fn-letterbox-bottom" id="fn-bottom-bar"></div>
      <div class="fn-gold-fade" id="fn-gold-fade" aria-hidden="true"></div>
      <div class="fn-act4-stage" id="fn-act4-stage"></div>
      <canvas class="fn-fx-canvas" id="fn-fx-canvas" aria-hidden="true"></canvas>
    `;
    document.body.appendChild(this.rootEl);

    this.topBarEl = this.rootEl.querySelector('#fn-top-bar')!;
    this.bottomBarEl = this.rootEl.querySelector('#fn-bottom-bar')!;
    this.actLabelEl = this.rootEl.querySelector('#fn-act-label')!;
    this.stepDotsEl = this.rootEl.querySelector('#fn-step-dots')!;
    this.nextBtnEl = this.rootEl.querySelector('#fn-btn-next')!;
    this.exitBtnEl = this.rootEl.querySelector('#fn-btn-exit')!;
    this.subtitleWrapEl = this.rootEl.querySelector('#fn-subtitle-wrap')!;
    this.subtitleEyebrowEl = this.rootEl.querySelector('#fn-subtitle-eyebrow')!;
    this.subtitleTextEl = this.rootEl.querySelector('#fn-subtitle-text')!;
    this.goldFadeEl = this.rootEl.querySelector('#fn-gold-fade')!;
    this.act4StageEl = this.rootEl.querySelector('#fn-act4-stage')!;
    this.fxCanvas = this.rootEl.querySelector('#fn-fx-canvas')!;
    this.fxCtx = this.fxCanvas.getContext('2d')!;

    this.nextBtnEl.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.advanceToNextAct();
    });
    this.exitBtnEl.addEventListener('click', () => {
      this.audio.playSwitchClick();
      void this.stop(true);
    });
  }

  isActive(): boolean {
    return this.active;
  }

  private readLatestCandleWish(): string {
    try {
      return (window.sessionStorage.getItem(CANDLE_WISH_SESSION_KEY) ?? '').trim();
    } catch {
      return '';
    }
  }

  private clearTimers(): void {
    for (const task of this.timers) {
      if (task.id !== null) {
        window.clearTimeout(task.id);
      }
    }
    this.timers = [];
  }

  private armTimerTask(task: {
    id: number | null;
    remainingMs: number;
    startedAt: number;
    expectedRun: number;
    fn: () => void;
  }): void {
    task.startedAt = performance.now();
    task.id = window.setTimeout(() => {
      task.id = null;
      const idx = this.timers.indexOf(task);
      if (idx >= 0) this.timers.splice(idx, 1);
      if (!this.active || this.runId !== task.expectedRun) return;
      task.fn();
    }, Math.max(0, task.remainingMs));
  }

  private schedule(ms: number, expectedRun: number, fn: () => void): void {
    const task = {
      id: null as number | null,
      remainingMs: Math.max(0, ms),
      startedAt: performance.now(),
      expectedRun,
      fn,
    };
    this.timers.push(task);
    if (!this.paused) {
      this.armTimerTask(task);
    }
  }

  /** Pause/resume Finale timers & video cleanly when browser tab goes hidden/visible */
  setPaused(paused: boolean): void {
    if (!this.active || this.paused === paused) return;
    this.paused = paused;
    const now = performance.now();
    if (paused) {
      for (const task of this.timers) {
        if (task.id !== null) {
          window.clearTimeout(task.id);
          task.id = null;
          task.remainingMs = Math.max(0, task.remainingMs - (now - task.startedAt));
        }
      }
    } else {
      for (const task of [...this.timers]) {
        if (task.id === null) {
          this.armTimerTask(task);
        }
      }
    }
    this.callbacks.onPauseMedia?.(paused);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.active) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      void this.stop(true);
    } else if ((e.key === 'Enter' || e.key === ' ') && this.currentAct === 4 && !this.sealOpened) {
      e.preventDefault();
      e.stopPropagation();
      const sealBtn = this.act4StageEl.querySelector<HTMLButtonElement>('#fn-wax-seal-btn');
      sealBtn?.click();
    }
  }

  private setActChrome(act: Exclude<FinaleAct, 0>): void {
    this.currentAct = act;
    this.actLabelEl.textContent = ACT_LABELS[act];
    this.stepDotsEl.querySelectorAll<HTMLElement>('i[data-step]').forEach((dot) => {
      const n = Number(dot.dataset.step);
      dot.classList.toggle('active', n === act);
      dot.classList.toggle('done', n < act);
    });
    this.nextBtnEl.style.display = act < 4 ? 'inline-flex' : 'none';
    const sep = this.rootEl.querySelector<HTMLElement>('.fn-ctrl-sep');
    if (sep) sep.style.display = act < 4 ? 'inline-block' : 'none';

    const inLetter = act === 4;
    this.topBarEl.classList.toggle('letter-mode', inLetter);
    this.bottomBarEl.classList.toggle('letter-mode', inLetter);
  }

  private showSubtitle(eyebrow: string, text: string, durationMs = 4200): void {
    const myRun = this.runId;
    this.subtitleWrapEl.classList.remove('visible');
    this.schedule(140, myRun, () => {
      this.subtitleEyebrowEl.textContent = eyebrow;
      this.subtitleTextEl.textContent = text;
      this.subtitleWrapEl.classList.add('visible');
    });
    if (durationMs > 0) {
      this.schedule(durationMs, myRun, () => {
        this.subtitleWrapEl.classList.remove('visible');
      });
    }
  }

  private hideSubtitle(): void {
    this.subtitleWrapEl.classList.remove('visible');
  }

  private setGoldFade(visible: boolean): void {
    this.goldFadeEl.classList.toggle('active', visible);
  }

  /** Launch the complete 4-Act 1956 Christmas Eve Finale experience */
  async start(options?: { preview?: boolean }): Promise<void> {
    this.runId++;
    const myRun = this.runId;
    this.clearTimers();
    this.stopFxLoop();

    this.active = true;
    this.paused = document.hidden;
    this.currentAct = 0;
    this.previewMode = Boolean(options?.preview);
    this.sealOpened = false;
    this.latestWish = this.readLatestCandleWish();
    this.ssrVoucher = null;
    this.ssrNewlyGranted = false;

    if (!this.previewMode) {
      this.store.unlockFinale();
    }
    this.callbacks.onFinaleActiveChange(true);

    const soundReady = this.callbacks.ensureSoundForFinale ? this.callbacks.ensureSoundForFinale() : this.audio.isEnabled();
    if (!soundReady) {
      this.callbacks.onToast('当前处于静音状态，按 M 键可随时开启终章平安夜配乐');
    }

    this.nextBtnEl.style.display = 'none';
    const sepEl = this.rootEl.querySelector<HTMLElement>('.fn-ctrl-sep');
    if (sepEl) sepEl.style.display = 'none';
    this.act4StageEl.classList.remove('visible', 'letter-open');
    this.act4StageEl.innerHTML = '';
    this.hideSubtitle();

    this.rootEl.classList.add('active');
    this.rootEl.setAttribute('aria-hidden', 'false');
    this.resizeFxCanvas();

    this.audio.setFinaleMusicDuck(true);
    this.setGoldFade(true);

    // Ensure we begin inside the cozy 1956 Living Room (waits for any ongoing transition)
    if (this.callbacks.getActiveSpaceId() !== 'interior') {
      await this.callbacks.switchToSpace('interior', { warmFlash: true, fadeMs: 280, waitIfBusy: true });
    }
    if (!this.active || this.runId !== myRun) return;

    this.runAct1(myRun);
  }

  /** Smoothly advance to the next act when clicking "下一幕 →" */
  advanceToNextAct(): void {
    if (!this.active || this.currentAct === 0) return;
    const next = (this.currentAct + 1) as FinaleAct;
    if (next > 4) return;

    this.runId++;
    const myRun = this.runId;
    this.clearTimers();
    this.hideSubtitle();
    this.audio.stopFinaleAudio();

    if (next === 2) {
      this.runAct2(myRun);
    } else if (next === 3) {
      void this.transitionToAct3(myRun);
    } else if (next === 4) {
      void this.transitionToAct4(myRun);
    }
  }

  /** Gracefully exit the Finale and 100% restore interior lights, camera & HUD */
  async stop(returnToInterior = true): Promise<void> {
    if (!this.active) return;
    this.runId++;
    this.clearTimers();
    this.stopFxLoop();

    this.active = false;
    this.paused = false;
    this.currentAct = 0;
    this.sealOpened = false;

    this.audio.stopFinaleAudio();
    this.audio.setFinaleMusicDuck(false);

    this.setGoldFade(false);
    this.hideSubtitle();
    this.act4StageEl.classList.remove('visible', 'letter-open');
    this.act4StageEl.innerHTML = '';
    this.rootEl.classList.remove('active');
    this.rootEl.setAttribute('aria-hidden', 'true');

    this.callbacks.endSnowGlobeFinale();

    if (returnToInterior && this.callbacks.getActiveSpaceId() !== 'interior') {
      this.callbacks.endInteriorFinale(false);
      await this.callbacks.switchToSpace('interior', { warmFlash: true, fadeMs: 320, waitIfBusy: true });
    } else {
      this.callbacks.endInteriorFinale(true);
    }

    this.callbacks.onFinaleActiveChange(false);
  }

  // =========================================================================
  // ACT I · 暖夜极光与八音盒序曲 (Interior Continuous 3-Beat Cinema Track)
  // =========================================================================
  private runAct1(myRun: number): void {
    const cfg = getSurpriseConfig();
    const act1Sec = 10.6;
    this.setActChrome(1);
    this.callbacks.beginInteriorAct1(act1Sec);
    this.audio.playFinaleOverture();

    this.schedule(240, myRun, () => this.setGoldFade(false));

    this.schedule(650, myRun, () => {
      this.showSubtitle(
        cfg.anniversaryTag,
        '雪夜喧嚣渐渐退去，这一刻只留壁炉暖火与为你亮起的微光。',
        3900
      );
    });

    this.schedule(4850, myRun, () => {
      const line = this.latestWish
        ? `方才乘着烛烟许下的「${this.latestWish}」，1956 的冬夜已经悄悄听见了。`
        : `整间 1956 圣诞木屋的钟声、灯火与飘雪，都在等待今晚最温柔的主角。`;
      this.showSubtitle(`致 · ${cfg.recipientPetName}`, line, 3550);
    });

    this.schedule(8650, myRun, () => {
      this.showSubtitle('望向拱形窗外', '看——翡翠与琥珀极光，正悄然在冬夜深处为你展开……', 2200);
    });

    this.schedule(Math.round(act1Sec * 1000), myRun, () => {
      this.runAct2(myRun);
    });
  }

  // =========================================================================
  // ACT II · 2.5D 圣诞老人窗外中远景掠过 -> 穿窗金尘退摇拉开客厅纵深 -> 水晶球唤醒定格溶入幕三
  // =========================================================================
  private runAct2(myRun: number): void {
    const act2Sec = 14.2;
    this.setActChrome(2);
    this.setGoldFade(false);
    this.callbacks.beginInteriorAct2(act2Sec);
    this.audio.playFinaleSleighPass();

    this.schedule(550, myRun, () => {
      this.showSubtitle(
        '远方银铃掠过冬夜',
        '六只驯鹿踏着暗夜极光凌空而至，圣诞老人正隔窗向你招手致意。',
        4200
      );
    });

    this.schedule(5450, myRun, () => {
      this.showSubtitle(
        '穿过窗格的金色星尘',
        '一缕星尘穿过木棂拂过暖屋，牵引视线回望满室灯火与圣诞树。',
        3450
      );
    });

    this.schedule(9550, myRun, () => {
      this.showSubtitle(
        '茶几水晶球悄然苏醒',
        '金尘轻落球顶泛起微光——随它靠近，走进为你藏起的漫天星河。',
        3550
      );
    });

    // Warm champagne veil blooms gently as the camera glides up to the illuminated Snow Globe
    this.schedule(Math.round((act2Sec - 0.65) * 1000), myRun, () => {
      this.setGoldFade(true);
    });

    this.schedule(Math.round(act2Sec * 1000), myRun, () => {
      void this.transitionToAct3(myRun);
    });
  }

  // =========================================================================
  // ACT III · 名字与合照粒子星河 (SnowGlobeTreeSpace Spiral Cinema Track)
  // =========================================================================
  private buildGalaxyWordSequence(cfg: SurpriseConfig): Array<{ word: string; eyebrow: string; line: string }> {
    const seq: Array<{ word: string; eyebrow: string; line: string }> = [];
    const customName = cfg.recipientName.trim();
    const isCustomizedName =
      customName.length > 0 &&
      customName !== '冬夜里的你' &&
      customName !== '亲爱的' &&
      customName.length <= 12;

    if (isCustomizedName) {
      seq.push({
        word: customName,
        eyebrow: '把你的名字写进星河',
        line: `两万颗星尘正沿着极光旋涡缓缓聚拢，轻声拼出今晚独一无二的主角——${customName}。`,
      });
    } else {
      const w0 = cfg.galaxyWords[0] || 'MERRY XMAS';
      seq.push({
        word: w0,
        eyebrow: `致 · ${cfg.recipientPetName}`,
        line: '两万颗星尘正沿着极光旋涡缓缓聚拢，只为在这一夜拼出写给你的星光。',
      });
    }

    const secondCandidate =
      cfg.galaxyWords.find((w) => w.trim() && w.trim().toLowerCase() !== seq[0].word.toLowerCase()) ||
      cfg.galaxyWords[1] ||
      'WINTER MAGIC';

    seq.push({
      word: secondCandidate,
      eyebrow: '致往后每一个冬天',
      line: '愿往后每一场初雪、每一次零点钟声，总有暖灯与好梦与你相逢。',
    });

    return seq;
  }

  private async transitionToAct3(myRun: number): Promise<void> {
    this.setGoldFade(true);
    this.callbacks.endInteriorFinale(false);

    if (this.callbacks.getActiveSpaceId() !== 'snowGlobeSpace') {
      await this.callbacks.switchToSpace('snowGlobeSpace', { warmFlash: true, fadeMs: 360, waitIfBusy: true });
    }
    if (!this.active || this.runId !== myRun) return;

    const cfg = getSurpriseConfig();
    this.setActChrome(3);

    // Phase 3A (0.0s ~ 4.2s): Serene, unhurried emergence out of the crystal snow globe into the particle tree
    const introDur = 4.2;
    this.callbacks.beginSnowGlobeIntro(introDur);
    this.audio.playFinaleGalaxyChime(0);

    this.schedule(340, myRun, () => this.setGoldFade(false));

    this.schedule(620, myRun, () => {
      this.showSubtitle(
        '水晶球里的深空圣诞树',
        '欢迎坠入 1956 平安夜的星尘宇宙——这一整片极光与星海，全部归你所有。',
        3250
      );
    });

    // Phase 3B (4.2s ~ 10.6s): Morph stardust into her name & custom galaxy phrases
    const words = this.buildGalaxyWordSequence(cfg);
    const wordDur = 3.2;
    words.forEach((entry, idx) => {
      const atMs = Math.round((introDur + idx * wordDur) * 1000);
      this.schedule(atMs, myRun, () => {
        this.callbacks.showSnowGlobeWord(entry.word, idx, words.length, wordDur);
        this.audio.playFinaleGalaxyChime(idx + 1);
        this.showSubtitle(entry.eyebrow, entry.line, 2950);
      });
    });

    // Phase 3C (10.6s ~ 15.4s): Explode into glittering galaxy & sweep past floating couple / Polaroid photos
    const galaxyStartMs = Math.round((introDur + words.length * wordDur) * 1000);
    const hasPhotos = (this.callbacks.getPhotoCount ? this.callbacks.getPhotoCount() : 1) > 0;
    const galaxyDurSec = hasPhotos ? 4.8 : 2.8;

    this.schedule(galaxyStartMs, myRun, () => {
      this.callbacks.beginSnowGlobeGalaxyPhotos(galaxyDurSec);
      this.audio.playFinaleGalaxyChime(3);
      if (hasPhotos) {
        this.showSubtitle(
          '漫天星河与冬夜留影',
          '把一路攒下的笑脸、刚甩出的拍立得，全部悬挂在这条不会褪色的银河里。',
          4100
        );
      } else {
        this.showSubtitle(
          '漫天星河与冬夜祝愿',
          '整片极光与星尘轻轻散开，把 1956 平安夜最温柔的一封信递到你掌心。',
          2400
        );
      }
    });

    if (hasPhotos) {
      // Highlight latest user / Polaroid photo up close mid-sweep
      this.schedule(galaxyStartMs + 1450, myRun, () => {
        this.callbacks.focusSnowGlobePhoto(0);
      });

      this.schedule(galaxyStartMs + 4150, myRun, () => {
        this.callbacks.clearSnowGlobePhotoFocus();
      });
    }

    this.schedule(galaxyStartMs + Math.round(galaxyDurSec * 1000) + 50, myRun, () => {
      void this.transitionToAct4(myRun);
    });
  }

  // =========================================================================
  // ACT IV · 亲手点破立体红火漆启阅 1956 平安夜长信 & SSR 传说幸运签
  // =========================================================================
  private async transitionToAct4(myRun: number): Promise<void> {
    this.hideSubtitle();
    if (this.callbacks.getActiveSpaceId() !== 'snowGlobeSpace') {
      this.setGoldFade(true);
      this.callbacks.endInteriorFinale(false);
      await this.callbacks.switchToSpace('snowGlobeSpace', { warmFlash: true, fadeMs: 240, waitIfBusy: true });
      if (!this.active || this.runId !== myRun) return;
      this.setGoldFade(false);
    }

    this.setActChrome(4);
    this.callbacks.beginSnowGlobeLetterBackdrop();

    if (this.previewMode) {
      this.ssrVoucher = this.store.buildPreviewSsrVoucher();
      this.ssrNewlyGranted = false;
    } else {
      this.store.markFinaleWatched();
      const ssrRes = this.store.ensureFinaleSsrVoucher();
      this.ssrVoucher = ssrRes.voucher;
      this.ssrNewlyGranted = ssrRes.isNewGrant;
    }

    this.renderAct4EnvelopeStage();
  }

  private renderAct4EnvelopeStage(): void {
    const cfg = getSurpriseConfig();
    this.sealOpened = false;
    this.act4StageEl.classList.remove('letter-open');

    this.act4StageEl.innerHTML = `
      <div class="fn-envelope-wrap" id="fn-envelope-wrap">
        <p class="fn-env-kicker">${esc(cfg.anniversaryTag)}</p>
        <div class="fn-envelope-scene" id="fn-envelope-scene">
          <div class="fn-envelope-card" id="fn-envelope-card" data-lg-no-press data-lg-no-fx>
            <div class="fn-env-paper-grain" aria-hidden="true"></div>
            <div class="fn-env-gold-border" aria-hidden="true"></div>

            <div class="fn-env-header-row">
              <span class="fn-env-origin">ELM STREET · DEC 24, 1956</span>
              <span class="fn-env-postmark">SPECIAL<br/>DELIVERY</span>
            </div>

            <div class="fn-env-flap" id="fn-env-flap" aria-hidden="true"></div>

            <button
              type="button"
              class="fn-wax-seal-btn"
              id="fn-wax-seal-btn"
              data-lg-no-press
              data-lg-no-fx
              aria-label="点破 1956 火漆印章启阅平安夜来信"
            >
              <span class="fn-wax-outer"></span>
              <span class="fn-wax-rim"></span>
              <span class="fn-wax-inner">
                <span class="fn-wax-star">✦</span>
                <span class="fn-wax-year">1956</span>
              </span>
            </button>

            <div class="fn-env-address">
              <span class="fn-env-to-label">WINTER EVE SPECIAL · TO</span>
              <div class="fn-env-to-name">${esc(cfg.recipientName)}</div>
              <div class="fn-env-from-line">来自 ${esc(cfg.senderName)} · 平安夜亲笔封缄</div>
            </div>
          </div>
        </div>
        <p class="fn-env-prompt">轻点暗朱砂火漆印章或信封 · 启阅 1956 平安夜来信</p>
      </div>
    `;

    requestAnimationFrame(() => {
      this.act4StageEl.classList.add('visible');
    });

    // Subtle luxury 3D parallax tilt on the cotton-paper envelope (restrained so seal stays rock-steady)
    const sceneEl = this.act4StageEl.querySelector<HTMLElement>('#fn-envelope-scene');
    const cardEl = this.act4StageEl.querySelector<HTMLElement>('#fn-envelope-card');
    if (sceneEl && cardEl) {
      sceneEl.addEventListener('pointermove', (e) => {
        if (this.sealOpened) return;
        const rect = sceneEl.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        const rx = Math.max(-2.6, Math.min(2.6, -ny * 4.4));
        const ry = Math.max(-3.2, Math.min(3.2, nx * 5.6));
        cardEl.style.setProperty('--env-rx', `${rx.toFixed(2)}deg`);
        cardEl.style.setProperty('--env-ry', `${ry.toFixed(2)}deg`);
      });
      sceneEl.addEventListener('pointerleave', () => {
        cardEl.style.setProperty('--env-rx', '0deg');
        cardEl.style.setProperty('--env-ry', '0deg');
      });
    }

    const sealBtn = this.act4StageEl.querySelector<HTMLButtonElement>('#fn-wax-seal-btn');
    const triggerOpenEnvelope = () => {
      if (this.sealOpened) return;
      this.sealOpened = true;

      if (cardEl) {
        cardEl.style.setProperty('--env-rx', '0deg');
        cardEl.style.setProperty('--env-ry', '0deg');
      }

      const burstTarget = sealBtn ?? cardEl;
      if (burstTarget) {
        const rect = burstTarget.getBoundingClientRect();
        this.spawnWaxSealBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      }
      this.audio.playWaxSealBreak();

      sealBtn?.classList.add('cracking');
      cardEl?.classList.add('unsealing');

      const myRun = this.runId;
      this.schedule(860, myRun, () => {
        this.renderAct4LetterAndVoucher();
      });
    };

    sealBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerOpenEnvelope();
    });

    cardEl?.addEventListener('click', () => {
      triggerOpenEnvelope();
    });
  }

  private renderAct4LetterAndVoucher(): void {
    const cfg = getSurpriseConfig();
    const ssr =
      this.ssrVoucher ??
      (this.previewMode ? this.store.buildPreviewSsrVoucher() : this.store.ensureFinaleSsrVoucher().voucher);
    this.ssrVoucher = ssr;

    const paragraphsHtml = cfg.letter.paragraphs
      .map(
        (p, idx) =>
          `<p class="fn-letter-p" style="--p-delay:${(0.18 + idx * 0.34).toFixed(2)}s">${esc(p)}</p>`
      )
      .join('');

    const wishInsetHtml = this.latestWish
      ? `
        <div class="fn-letter-wish-note" style="--p-delay:${(0.28 + cfg.letter.paragraphs.length * 0.34).toFixed(2)}s">
          <span class="fn-wish-note-tag">CANDLELIGHT WISH · 今夜烛烟心愿</span>
          <p class="fn-wish-note-body">「${esc(this.latestWish)}」—— 已悄悄封存入 1956 冬夜心愿簿，愿它随着今夜星光慢慢成真。</p>
        </div>
      `
      : '';

    const footerDelay = (0.42 + cfg.letter.paragraphs.length * 0.34).toFixed(2);
    const voucherDelay = (0.72 + cfg.letter.paragraphs.length * 0.34).toFixed(2);
    const ssrEmblem: FortuneEmblem =
      ssr.emblem && ssr.emblem in FORTUNE_EMBLEM_META ? ssr.emblem : 'star';
    const ssrEmblemMeta = FORTUNE_EMBLEM_META[ssrEmblem];
    const ssrRarityMeta = RARITY_META[ssr.rarity];
    const ssrTriviaHtml = ssr.triviaNote
      ? `
        <div class="fn-ssr-trivia">
          <span class="fn-ssr-trivia-tag">✦ 1956 冬夜手记 · ${esc(ssrEmblemMeta.label)}</span>
          <p class="fn-ssr-trivia-text">${esc(ssr.triviaNote)}</p>
        </div>
      `
      : '';

    this.act4StageEl.classList.add('letter-open');
    this.act4StageEl.innerHTML = `
      <div class="fn-letter-scroll" id="fn-letter-scroll">
        <article class="fn-letter-sheet">
          <div class="fn-sheet-frame" aria-hidden="true"></div>
          <header class="fn-sheet-header">
            <span class="fn-sheet-kicker">${esc(cfg.anniversaryTag)}</span>
            <h2 class="fn-sheet-title">${esc(cfg.letter.heading)}</h2>
            <div class="fn-sheet-ornament" aria-hidden="true"><span>✦</span></div>
          </header>

          <div class="fn-letter-greeting">${esc(cfg.letter.greeting)}</div>

          <div class="fn-letter-body">
            ${paragraphsHtml}
            ${wishInsetHtml}
          </div>

          ${
            cfg.letter.ps
              ? `<p class="fn-letter-ps" style="--p-delay:${footerDelay}s">${esc(cfg.letter.ps)}</p>`
              : ''
          }

          <footer class="fn-sheet-sign" style="--p-delay:${footerDelay}s">
            <div class="fn-sign-stamp" aria-hidden="true">
              <span>1956</span>
              <small>SEALED</small>
            </div>
            <div class="fn-sign-right">
              <div class="fn-sign-name">${esc(cfg.letter.signature)}</div>
              <div class="fn-sign-date">${esc(cfg.letter.dateLabel)}</div>
            </div>
          </footer>
        </article>

        <!-- Unique-Serial Holographic SSR Christmas Cracker Miracle Fortune Card -->
        <section class="fn-ssr-wrap" style="--p-delay:${voucherDelay}s">
          <div class="fn-ssr-eyebrow">
            <span>SSR · 平安夜唯一传说幸运签</span>
            <span>${
              this.previewMode
                ? '后台预览模式 · 不写入真实签册与进度'
                : this.ssrNewlyGranted
                  ? '已为你永久封存入冬夜幸运签册'
                  : '已珍藏于你的冬夜幸运签册'
            }</span>
          </div>

          <div class="fn-ssr-card" id="fn-ssr-card">
            <div class="fn-ssr-sheen" aria-hidden="true"></div>
            ${buildFortuneCornerFrameSvg()}

            <div class="fn-ssr-top">
              <span class="fn-ssr-badge">✦ ${esc(ssrRarityMeta.label)}</span>
              <span class="fn-ssr-serial">${esc(ssr.serialCode)}</span>
            </div>

            <div class="fn-ssr-hero">
              <div class="fn-ssr-emblem" title="${esc(ssrEmblemMeta.label)}">
                ${buildFortuneEmblemSvg(ssrEmblem)}
                <span class="fn-ssr-emblem-tag">${esc(ssrEmblemMeta.shortTag)}</span>
              </div>
              <div class="fn-ssr-head-copy">
                <div class="fn-ssr-to">致收签人 · <strong>${esc(cfg.recipientName)}</strong></div>
                <h3 class="fn-ssr-title">${esc(ssr.title)}</h3>
                <div class="fn-ssr-subtitle">${esc(ssr.subtitle)}</div>
              </div>
            </div>

            <p class="fn-ssr-detail">${esc(ssr.detail)}</p>
            ${ssrTriviaHtml}

            <div class="fn-ssr-foot">
              <div class="fn-ssr-meta">
                <span>${esc(ssr.validRule)}</span>
                <span>落款：${esc(cfg.senderName)}</span>
              </div>
              <span class="fn-ssr-wax-tag ${ssr.redeemedAt ? 'sealed' : ''}">
                ${ssr.redeemedAt ? `✓ 好运签收 · ${esc(ssr.stampText)}` : `✦ ${esc(ssr.stampText)}`}
              </span>
            </div>
          </div>
        </section>

        <!-- Minimal Liquid Glass Epilogue Action Strip -->
        <div class="fn-epilogue-actions lg-surface" style="--p-delay:${voucherDelay}s">
          <button type="button" class="fn-btn-primary" id="fn-dl-keepsake" data-lg-sound="none">
            ${UI_ICONS.download}<span>保存永久纪念长图 (PNG)</span>
          </button>
          <button type="button" class="fn-btn-ghost" id="fn-open-wallet" data-lg-sound="none">
            ${UI_ICONS.ticket}<span>查看冬夜幸运签册</span>
          </button>
          <button type="button" class="fn-btn-ghost" id="fn-replay" data-lg-sound="none">
            ${UI_ICONS.refresh}<span>重温四幕演出</span>
          </button>
          <button type="button" class="fn-btn-ghost" id="fn-back-room" data-lg-sound="none">
            ${UI_ICONS.home}<span>回到暖灯客厅</span>
          </button>
        </div>
      </div>
    `;

    // Holographic champagne sheen tilting smoothly with pointer on the SSR golden voucher
    const ssrCard = this.act4StageEl.querySelector<HTMLElement>('#fn-ssr-card');
    if (ssrCard) {
      ssrCard.addEventListener('pointermove', (e) => {
        const rect = ssrCard.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        ssrCard.style.setProperty('--ssr-rx', `${(-ny * 7).toFixed(2)}deg`);
        ssrCard.style.setProperty('--ssr-ry', `${(nx * 9).toFixed(2)}deg`);
        ssrCard.style.setProperty('--sheen-x', `${(50 + nx * 72).toFixed(1)}%`);
        ssrCard.style.setProperty('--sheen-y', `${(50 + ny * 72).toFixed(1)}%`);
      });
      ssrCard.addEventListener('pointerleave', () => {
        ssrCard.style.setProperty('--ssr-rx', '0deg');
        ssrCard.style.setProperty('--ssr-ry', '0deg');
        ssrCard.style.setProperty('--sheen-x', '50%');
        ssrCard.style.setProperty('--sheen-y', '50%');
      });
    }

    this.act4StageEl.querySelector('#fn-dl-keepsake')?.addEventListener('click', (e) => {
      const btn = e.currentTarget as HTMLElement | null;
      this.audio.playFinaleLetterChord();
      if (btn) uiMotion.spawnSparkAtElement(btn, 'gold', 14);
      this.exportKeepsakeScrollPng();
    });
    this.act4StageEl.querySelector('#fn-open-wallet')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      void this.stop(true).then(() => {
        this.callbacks.onOpenWallet?.();
      });
    });
    this.act4StageEl.querySelector('#fn-replay')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      void this.start({ preview: this.previewMode });
    });
    this.act4StageEl.querySelector('#fn-back-room')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      void this.stop(true);
    });
  }

  // =========================================================================
  // Wax Seal Shatter & Champagne Gold Stardust Particle Canvas
  // =========================================================================
  private resizeFxCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.fxCanvas.width = Math.round(w * dpr);
    this.fxCanvas.height = Math.round(h * dpr);
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private spawnWaxSealBurst(cx: number, cy: number): void {
    this.resizeFxCanvas();
    const paletteWax = ['#7a1d24', '#94262e', '#5a1319', '#a6333a'];
    const paletteGold = ['#ebd5a5', '#d6b87c', '#fff4d8', '#c69e57'];

    for (let i = 0; i < 62; i++) {
      const isWax = i < 24;
      const angle = Math.random() * Math.PI * 2;
      const speed = isWax ? 95 + Math.random() * 210 : 70 + Math.random() * 290;
      this.fxParticles.push({
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isWax ? 65 : 115),
        size: isWax ? 3.5 + Math.random() * 5.2 : 2.8 + Math.random() * 5.6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        alpha: 1,
        life: 0,
        maxLife: isWax ? 0.95 + Math.random() * 0.55 : 1.15 + Math.random() * 0.85,
        color: isWax
          ? paletteWax[i % paletteWax.length]
          : paletteGold[i % paletteGold.length],
        shape: isWax ? 'wax' : i % 2 === 0 ? 'star' : 'spark',
      });
    }

    if (this.fxRafId === null) {
      this.fxLastMs = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.fxLastMs) / 1000));
        this.fxLastMs = now;
        this.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        for (let i = this.fxParticles.length - 1; i >= 0; i--) {
          const p = this.fxParticles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            this.fxParticles.splice(i, 1);
            continue;
          }
          const u = p.life / p.maxLife;
          p.vy += (p.shape === 'wax' ? 520 : 185) * dt;
          p.vx *= 1 - dt * 1.4;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          p.alpha = (1 - u) * Math.min(1, u * 10);

          this.fxCtx.save();
          this.fxCtx.globalAlpha = Math.max(0, p.alpha);
          this.fxCtx.translate(p.x, p.y);
          this.fxCtx.rotate(p.rot);
          this.fxCtx.fillStyle = p.color;
          if (p.shape === 'wax') {
            // Irregular faceted beeswax chip
            this.fxCtx.beginPath();
            this.fxCtx.moveTo(-p.size * 0.7, -p.size * 0.4);
            this.fxCtx.lineTo(p.size * 0.6, -p.size * 0.55);
            this.fxCtx.lineTo(p.size * 0.8, p.size * 0.35);
            this.fxCtx.lineTo(-p.size * 0.4, p.size * 0.65);
            this.fxCtx.closePath();
            this.fxCtx.fill();
          } else if (p.shape === 'star') {
            this.drawFourStar(this.fxCtx, 0, 0, p.size, p.size * 0.32);
            this.fxCtx.fill();
          } else {
            this.fxCtx.beginPath();
            this.fxCtx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            this.fxCtx.fill();
          }
          this.fxCtx.restore();
        }

        if (this.fxParticles.length > 0 && this.active) {
          this.fxRafId = requestAnimationFrame(tick);
        } else {
          this.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
          this.fxRafId = null;
        }
      };
      this.fxRafId = requestAnimationFrame(tick);
    }
  }

  private drawFourStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number): void {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = (i * Math.PI) / 4;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private stopFxLoop(): void {
    if (this.fxRafId !== null) {
      cancelAnimationFrame(this.fxRafId);
      this.fxRafId = null;
    }
    this.fxParticles = [];
    if (this.fxCtx) {
      this.fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  // =========================================================================
  // Museum-Grade 1200px Keepsake Long-Scroll PNG Generator
  // (1956 Cotton Love Letter + Candle Wish + Wax Seal + All Unlocked Vouchers)
  // =========================================================================
  private measureWrappedLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
  ): string[] {
    const chars = Array.from(text);
    const lines: string[] = [];
    let current = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(current);
        current = '';
        continue;
      }
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  private drawRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  private exportKeepsakeScrollPng(): void {
    const cfg = getSurpriseConfig();
    const snap = this.store.getSnapshot();
    const ssr =
      this.ssrVoucher ??
      (this.previewMode ? this.store.buildPreviewSsrVoucher() : this.store.ensureFinaleSsrVoucher().voucher);

    // Collect SSR first + all other unlocked vouchers (deduplicated by instanceId)
    const allVouchers: OwnedVoucher[] = [
      ssr,
      ...snap.unlockedVouchers.filter((v) => v.instanceId !== ssr.instanceId),
    ];

    const W = 1200;
    const padX = 76;
    const sheetX = padX;
    const sheetW = W - padX * 2;
    const textW = sheetW - 144;

    // Measure exact height on a scratch canvas first so there is zero clipping or excess whitespace
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d')!;
    mCtx.font = '400 26px "Noto Serif SC", "Songti SC", Georgia, serif';

    const paragraphLayouts = cfg.letter.paragraphs.map((p) =>
      this.measureWrappedLines(mCtx, p, textW)
    );
    const bodyLinesTotal = paragraphLayouts.reduce((acc, lines) => acc + lines.length, 0);
    const bodyHeight = bodyLinesTotal * 44 + Math.max(0, paragraphLayouts.length - 1) * 24;

    mCtx.font = 'italic 22px "Noto Serif SC", "Songti SC", Georgia, serif';
    const wishLines = this.latestWish
      ? this.measureWrappedLines(mCtx, `「${this.latestWish}」—— 今夜乘烛烟寄出的心愿`, textW - 44)
      : [];
    const wishBoxH = wishLines.length > 0 ? 64 + wishLines.length * 34 : 0;

    mCtx.font = '400 21px "Noto Serif SC", "Songti SC", Georgia, serif';
    const psLines = cfg.letter.ps ? this.measureWrappedLines(mCtx, cfg.letter.ps, textW) : [];
    const psHeight = psLines.length > 0 ? 32 + psLines.length * 34 : 0;

    const headerH = 210;
    const letterSheetH = 240 + bodyHeight + wishBoxH + psHeight + 175;
    const voucherSectionHeaderH = 114;
    const ssrCardH = 392;
    const otherVouchers = allVouchers.slice(1);
    const smallCardH = 272;
    const smallGap = 24;
    const rows = Math.ceil(otherVouchers.length / 2);
    const otherGridH = rows > 0 ? 32 + rows * (smallCardH + smallGap) : 0;
    const footerH = 135;

    const totalH =
      headerH + letterSheetH + 56 + voucherSectionHeaderH + ssrCardH + otherGridH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Math.max(1200, Math.round(totalH));
    const ctx = canvas.getContext('2d')!;

    // 1. Deep 1956 Obsidian Velvet Night Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, '#0d1011');
    bgGrad.addColorStop(0.5, '#121413');
    bgGrad.addColorStop(1, '#090b0b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, canvas.height);

    // Subtle scattered champagne pinpoint stars in header & margins
    for (let i = 0; i < 95; i++) {
      const sx = ((i * 197.3) % 1) * W;
      const sy = ((i * 311.7) % 1) * canvas.height;
      const sr = 0.8 + (i % 3) * 0.55;
      ctx.fillStyle = `rgba(235, 213, 165, ${0.12 + (i % 4) * 0.06})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer hairline champagne gold museum frame
    ctx.strokeStyle = 'rgba(214, 184, 124, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, W - 56, canvas.height - 56);

    // 2. Top Edition Masthead
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d6b87c';
    ctx.font = '600 18px "Cinzel", Georgia, serif';
    ctx.fillText(cfg.anniversaryTag.toUpperCase(), W / 2, 92);

    ctx.fillStyle = '#f3ede2';
    ctx.font = '600 40px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText('1956 平安夜珍藏手账 · 冬夜来信与幸运签册', W / 2, 148);

    ctx.strokeStyle = 'rgba(214, 184, 124, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 220, 178);
    ctx.lineTo(W / 2 + 220, 178);
    ctx.stroke();

    // 3. Cotton-Paper Love Letter Sheet
    let curY = headerH;
    this.drawRoundRect(ctx, sheetX, curY, sheetW, letterSheetH, 16);
    const paperGrad = ctx.createLinearGradient(sheetX, curY, sheetX + sheetW, curY + letterSheetH);
    paperGrad.addColorStop(0, '#f7f1e3');
    paperGrad.addColorStop(0.5, '#f2e8d4');
    paperGrad.addColorStop(1, '#ebe0c9');
    ctx.fillStyle = paperGrad;
    ctx.fill();

    // Subtle cotton paper inner double hairline frame
    ctx.strokeStyle = 'rgba(150, 118, 66, 0.34)';
    ctx.lineWidth = 1.5;
    this.drawRoundRect(ctx, sheetX + 20, curY + 20, sheetW - 40, letterSheetH - 40, 10);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 118, 66, 0.16)';
    ctx.lineWidth = 1;
    this.drawRoundRect(ctx, sheetX + 28, curY + 28, sheetW - 56, letterSheetH - 56, 7);
    ctx.stroke();

    // Letter Title & Greeting
    let ly = curY + 86;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b6a37';
    ctx.font = '600 15px "Cinzel", Georgia, serif';
    ctx.fillText('A LETTER FROM ELM STREET · 1956', W / 2, ly);

    ly += 48;
    ctx.fillStyle = '#251d17';
    ctx.font = '600 33px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(cfg.letter.heading, W / 2, ly);

    ly += 58;
    ctx.textAlign = 'left';
    const textX = sheetX + 72;
    ctx.fillStyle = '#33261d';
    ctx.font = '600 26px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(cfg.letter.greeting, textX, ly);

    ly += 52;
    ctx.font = '400 26px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillStyle = '#362a21';
    for (let pi = 0; pi < paragraphLayouts.length; pi++) {
      for (const line of paragraphLayouts[pi]) {
        ctx.fillText(line, textX, ly);
        ly += 44;
      }
      if (pi < paragraphLayouts.length - 1) ly += 24;
    }

    // Optional Candlelight Wish Callout
    if (wishLines.length > 0) {
      ly += 12;
      this.drawRoundRect(ctx, textX, ly - 16, textW, wishBoxH - 12, 8);
      ctx.fillStyle = 'rgba(164, 128, 68, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 118, 66, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#8b6a37';
      ctx.font = '600 14px "Cinzel", Georgia, serif';
      ctx.fillText('CANDLELIGHT WISH', textX + 22, ly + 12);

      ctx.fillStyle = '#473628';
      ctx.font = 'italic 22px "Noto Serif SC", "Songti SC", Georgia, serif';
      let wy = ly + 44;
      for (const wl of wishLines) {
        ctx.fillText(wl, textX + 22, wy);
        wy += 34;
      }
      ly += wishBoxH;
    }

    // P.S.
    if (psLines.length > 0) {
      ly += 24;
      ctx.fillStyle = '#6c533c';
      ctx.font = '400 21px "Noto Serif SC", "Songti SC", Georgia, serif';
      for (const pl of psLines) {
        ctx.fillText(pl, textX, ly);
        ly += 34;
      }
    }

    // Sculpted Dark Crimson Wax Seal + Signature on Letter Bottom
    const signY = curY + letterSheetH - 96;
    const sealX = textX + 54;
    const sealY = signY + 6;
    const sealGrad = ctx.createRadialGradient(sealX - 10, sealY - 12, 6, sealX, sealY, 44);
    sealGrad.addColorStop(0, '#9d2a32');
    sealGrad.addColorStop(0.65, '#721920');
    sealGrad.addColorStop(1, '#4b0f14');
    ctx.fillStyle = sealGrad;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 213, 165, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2dfc0';
    ctx.font = '700 17px "Cinzel", Georgia, serif';
    ctx.fillText('1956', sealX, sealY + 4);
    ctx.font = '600 10px "Cinzel", Georgia, serif';
    ctx.fillText('SEALED', sealX, sealY + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#251d17';
    ctx.font = '600 30px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(cfg.letter.signature, sheetX + sheetW - 72, signY + 4);
    ctx.fillStyle = '#7b6147';
    ctx.font = '400 19px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(cfg.letter.dateLabel, sheetX + sheetW - 72, signY + 38);

    // 4. Fortune Cards Collection Section
    curY += letterSheetH + 56;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d6b87c';
    ctx.font = '600 16px "Cinzel", Georgia, serif';
    ctx.fillText('1956 CHRISTMAS CRACKER FORTUNES · 冬夜幸运签典藏', W / 2, curY + 34);
    ctx.fillStyle = '#f3ede2';
    ctx.font = '500 28px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(`共收录 ${allVouchers.length} 枚 1956 冬夜幸运签`, W / 2, curY + 78);

    curY += voucherSectionHeaderH;

    // 4A. Hero SSR Miracle Fortune Card (Full Width)
    this.drawKeepsakeVoucherCard(ctx, sheetX, curY, sheetW, ssrCardH, ssr, cfg, true);
    curY += ssrCardH + 32;

    // 4B. Remaining Unlocked Fortune Cards (2-Column Grid)
    const colW = (sheetW - smallGap) / 2;
    otherVouchers.forEach((v, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const vx = sheetX + col * (colW + smallGap);
      const vy = curY + row * (smallCardH + smallGap);
      this.drawKeepsakeVoucherCard(ctx, vx, vy, colW, smallCardH, v, cfg, false);
    });

    // 5. Footer Colophon
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(243, 237, 226, 0.56)';
    ctx.font = '400 18px "Noto Serif SC", "Songti SC", Georgia, serif';
    ctx.fillText(
      `本纪念手账签发予「${cfg.recipientName}」 · 愿 1956 平安夜的暖灯与好运常伴左右 · 署名：${cfg.senderName}`,
      W / 2,
      canvas.height - 76
    );
    ctx.fillStyle = 'rgba(214, 184, 124, 0.55)';
    ctx.font = '500 14px "Cinzel", Georgia, serif';
    ctx.fillText(`ELM STREET 1956 · PRINTED ${formatDateCn(Date.now())}`, W / 2, canvas.height - 46);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `1956平安夜冬夜来信与幸运签_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    this.callbacks.onToast('已保存「1956 平安夜冬夜来信与幸运签」高清纪念长图 (PNG)！');
  }

  private drawKeepsakeVoucherCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    v: OwnedVoucher,
    cfg: SurpriseConfig,
    isHeroSsr: boolean
  ): void {
    const meta = RARITY_META[v.rarity];
    const emblem: FortuneEmblem =
      v.emblem && v.emblem in FORTUNE_EMBLEM_META ? v.emblem : isHeroSsr ? 'star' : 'holly';
    const emblemMeta = FORTUNE_EMBLEM_META[emblem];

    ctx.save();
    ctx.translate(x, y);

    // Card Surface
    this.drawRoundRect(ctx, 0, 0, w, h, isHeroSsr ? 16 : 14);
    const g = ctx.createLinearGradient(0, 0, w, h);
    if (isHeroSsr || v.rarity === 'SSR') {
      g.addColorStop(0, '#241e14');
      g.addColorStop(0.5, '#17130e');
      g.addColorStop(1, '#292014');
    } else if (v.rarity === 'SR') {
      g.addColorStop(0, '#22171c');
      g.addColorStop(1, '#140f12');
    } else if (v.rarity === 'R') {
      g.addColorStop(0, '#141e26');
      g.addColorStop(1, '#0f1419');
    } else {
      g.addColorStop(0, '#152019');
      g.addColorStop(1, '#0f1612');
    }
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle =
      isHeroSsr || v.rarity === 'SSR' ? 'rgba(235, 213, 165, 0.62)' : 'rgba(214, 184, 124, 0.28)';
    ctx.lineWidth = isHeroSsr ? 2 : 1.25;
    ctx.stroke();

    // Inner engraved frame
    ctx.strokeStyle =
      isHeroSsr || v.rarity === 'SSR' ? 'rgba(235, 213, 165, 0.24)' : 'rgba(235, 213, 165, 0.11)';
    ctx.lineWidth = 1;
    this.drawRoundRect(ctx, 11, 11, w - 22, h - 22, isHeroSsr ? 11 : 9);
    ctx.stroke();

    if (isHeroSsr) {
      VoucherWalletModal.drawCardCornerOrnaments(ctx, w, h, 'rgba(235, 213, 165, 0.68)');

      // Top rarity & serial row
      const padL = 58;
      const padR = w - 58;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f3d796';
      ctx.font = '600 16px "Noto Serif SC", "Cinzel", Georgia, serif';
      ctx.fillText(`✦ ${meta.label}`, padL, 52);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(235, 213, 165, 0.72)';
      ctx.font = '500 15px monospace';
      ctx.fillText(v.serialCode, padR, 52);

      // Left engraved emblem medallion
      const medalCx = 104;
      const medalCy = 132;
      ctx.save();
      ctx.beginPath();
      ctx.arc(medalCx, medalCy, 40, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(247, 213, 124, 0.10)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(247, 213, 124, 0.56)';
      ctx.stroke();
      ctx.restore();
      VoucherWalletModal.drawFortuneEmblemOnCanvas(
        ctx,
        emblem,
        medalCx,
        medalCy,
        26,
        '#f7d57c',
        'rgba(247, 213, 124, 0.16)'
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(235, 213, 165, 0.68)';
      ctx.font = '600 11px "Cinzel", Georgia, serif';
      ctx.fillText(emblemMeta.shortTag, medalCx, medalCy + 56);

      // Right title + subtitle + poetic blessing
      const tx = 166;
      const detailRightPad = v.redeemedAt ? 174 : 58;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f7f0e2';
      ctx.font = '600 31px "Noto Serif SC", "Songti SC", Georgia, serif';
      ctx.fillText(v.title, tx, 108);

      ctx.fillStyle = 'rgba(235, 213, 165, 0.72)';
      ctx.font = '500 14px "Cinzel", Georgia, serif';
      ctx.fillText(v.subtitle, tx, 134);

      ctx.fillStyle = 'rgba(242, 236, 225, 0.80)';
      ctx.font = '400 19px "Noto Serif SC", "Songti SC", Georgia, serif';
      const dLines = this.measureWrappedLines(ctx, v.detail, w - tx - detailRightPad);
      dLines.slice(0, 3).forEach((dl, idx) => {
        ctx.fillText(dl, tx, 170 + idx * 29);
      });

      // 1956 Winter Trivia Note callout
      if (v.triviaNote) {
        const boxX = 58;
        const boxY = 252;
        const boxW = w - (v.redeemedAt ? 236 : 116);
        const boxH = 74;
        this.drawRoundRect(ctx, boxX, boxY, boxW, boxH, 10);
        ctx.fillStyle = 'rgba(247, 213, 124, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(235, 213, 165, 0.26)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#ebd5a5';
        ctx.fillRect(boxX + 12, boxY + 12, 3, boxH - 24);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ebd5a5';
        ctx.font = '600 13px "Noto Serif SC", Georgia, serif';
        ctx.fillText(`✦ 1956 冬夜手记 · ${emblemMeta.label}`, boxX + 24, boxY + 26);

        ctx.fillStyle = 'rgba(242, 236, 225, 0.78)';
        ctx.font = '400 14.5px "Noto Serif SC", Georgia, serif';
        const tLines = this.measureWrappedLines(ctx, v.triviaNote, boxW - 38);
        tLines.slice(0, 2).forEach((tl, idx) => {
          ctx.fillText(tl, boxX + 24, boxY + 48 + idx * 20);
        });
      }

      // Optional pressed crimson wax seal
      if (v.redeemedAt) {
        VoucherWalletModal.drawWaxSealOnCanvas(ctx, w - 108, 250, 48, v.stampText, v.redeemedAt);
      }

      // Bottom divider & signature
      const footY = h - 26;
      ctx.strokeStyle = 'rgba(214, 184, 124, 0.20)';
      ctx.beginPath();
      ctx.moveTo(padL, footY - 24);
      ctx.lineTo(padR, footY - 24);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(242, 236, 225, 0.60)';
      ctx.font = '400 15px "Noto Serif SC", Georgia, serif';
      ctx.fillText(`${v.validRule} · 落款：${cfg.senderName}`, padL, footY);

      ctx.textAlign = 'right';
      ctx.fillStyle = v.redeemedAt ? '#f3b8b8' : '#ebd5a5';
      ctx.font = '600 15px "Noto Serif SC", Georgia, serif';
      ctx.fillText(v.redeemedAt ? `✓ 好运签收 · ${v.stampText}` : `✦ ${v.stampText}`, padR, footY);
    } else {
      // Compact 2-column Keepsake Fortune Card
      ctx.fillStyle = 'rgba(235, 213, 165, 0.48)';
      for (const [sx, sy] of [
        [20, 20],
        [w - 20, 20],
        [20, h - 20],
        [w - 20, h - 20],
      ]) {
        VoucherWalletModal.drawFourPointStar(ctx, sx, sy, 3.6, 1.3);
        ctx.fill();
      }

      const px = 28;
      const rightX = w - 28;

      ctx.textAlign = 'left';
      ctx.fillStyle = meta.accent;
      ctx.font = '600 13px "Noto Serif SC", "Cinzel", Georgia, serif';
      ctx.fillText(`✦ ${meta.label}`, px, 38);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(235, 213, 165, 0.62)';
      ctx.font = '500 12.5px monospace';
      ctx.fillText(v.serialCode, rightX, 38);

      // Compact copperplate emblem medallion
      const medalCx = 56;
      const medalCy = 92;
      ctx.save();
      ctx.beginPath();
      ctx.arc(medalCx, medalCy, 26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(235, 213, 165, 0.08)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = meta.accent;
      ctx.globalAlpha = 0.65;
      ctx.stroke();
      ctx.restore();
      VoucherWalletModal.drawFortuneEmblemOnCanvas(
        ctx,
        emblem,
        medalCx,
        medalCy,
        17.5,
        meta.accent,
        'rgba(235, 213, 165, 0.14)'
      );

      const tx = 96;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f5efe3';
      ctx.font = '600 20px "Noto Serif SC", "Songti SC", Georgia, serif';
      ctx.fillText(v.title, tx, 84);

      ctx.fillStyle = 'rgba(235, 213, 165, 0.62)';
      ctx.font = '500 12px "Noto Serif SC", Georgia, serif';
      ctx.fillText(`${emblemMeta.label} · ${v.subtitle}`, tx, 108, w - tx - 26);

      ctx.fillStyle = 'rgba(242, 236, 225, 0.78)';
      ctx.font = '400 14.5px "Noto Serif SC", "Songti SC", Georgia, serif';
      const dLines = this.measureWrappedLines(ctx, v.detail, w - 56);
      dLines.slice(0, 2).forEach((dl, idx) => {
        ctx.fillText(dl, px, 148 + idx * 23);
      });

      if (v.triviaNote) {
        ctx.fillStyle = 'rgba(235, 213, 165, 0.74)';
        ctx.font = '400 12.5px "Noto Serif SC", Georgia, serif';
        const tLines = this.measureWrappedLines(ctx, `✦ ${v.triviaNote}`, w - 56);
        if (tLines[0]) {
          const lineText = tLines.length > 1 ? `${tLines[0].slice(0, -1)}…` : tLines[0];
          ctx.fillText(lineText, px, 206);
        }
      }

      const footY = h - 22;
      ctx.strokeStyle = 'rgba(214, 184, 124, 0.16)';
      ctx.beginPath();
      ctx.moveTo(px, footY - 22);
      ctx.lineTo(rightX, footY - 22);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(242, 236, 225, 0.56)';
      ctx.font = '400 12.5px "Noto Serif SC", Georgia, serif';
      ctx.fillText(v.validRule, px, footY, w - 210);

      ctx.textAlign = 'right';
      ctx.fillStyle = v.redeemedAt ? '#f3b8b8' : meta.accent;
      ctx.font = '600 12.5px "Noto Serif SC", Georgia, serif';
      ctx.fillText(v.redeemedAt ? `✓ 好运签收 · ${v.stampText}` : `✦ ${v.stampText}`, rightX, footY);
    }

    ctx.restore();
  }

  dispose(): void {
    this.runId++;
    this.clearTimers();
    this.stopFxLoop();
    window.removeEventListener('keydown', this.boundKeyDown, true);
    window.removeEventListener('resize', this.boundResize);
    this.rootEl.remove();
  }
}
