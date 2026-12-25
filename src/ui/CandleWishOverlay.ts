import { BlowDetector, type BlowMicStatus } from '../audio/BlowDetector';
import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import { getSurpriseConfig } from '../config/surpriseConfig';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export interface CandleWishOverlayCallbacks {
  /** Called every frame while open with smoothed wind strength [0..1] to bend 3D flames */
  onWindChange: (strength: number) => void;
  /** Checks whether any mantel candle is currently lit */
  areCandlesLit: () => boolean;
  /** Extinguishes all mantel candles with curling smoke & ascending wish stardust */
  onExtinguishCandles: () => void;
  /** Relights all mantel candles */
  onRelightCandles: () => void;
  /** Triggered when a candle wish is successfully blown out (hook ready for S10 Finale!) */
  onWishCompleted?: (wishText: string, viaMic: boolean) => void;
  onOpenChange?: (open: boolean) => void;
  onOpenWallet?: () => void;
  onStartFinale?: () => void;
}

const WISH_PRESETS = [
  '愿往后的每一个冬天，都与你窝在暖灯与炉火旁',
  '愿所有温柔的奇迹，都在今夜悄悄落进你怀里',
  '愿我们把 1956 年的浪漫，一直写到白头偕老',
];

/**
 * CandleWishOverlay — Native 1956 pine-velvet & matte-gold minimal floating controls
 * for blowing out the 3D fireplace mantel candles via real microphone airflow or hold-to-blow.
 *
 * Mounted directly on `document.body` so HUD re-renders never tear it down.
 */
export class CandleWishOverlay {
  private audio: ChristmasAudioEngine;
  private callbacks: CandleWishOverlayCallbacks;
  private detector: BlowDetector;

  private rootEl: HTMLDivElement;
  private statusTextEl!: HTMLSpanElement;
  private micBtnEl!: HTMLButtonElement;
  private relightBtnEl!: HTMLButtonElement;
  private finaleBtnEl!: HTMLButtonElement;
  private rewardChipEl!: HTMLButtonElement;
  private wishInputEl!: HTMLInputElement;
  private blowBtnEl!: HTMLButtonElement;
  private meterFillEl!: HTMLDivElement;
  private meterGlowEl!: HTMLDivElement;
  private breathWaveEl!: HTMLDivElement;
  private bottomPromptEl!: HTMLDivElement;
  private subtitleEl!: HTMLDivElement;

  private openState = false;
  private rafId: number | null = null;
  private lastTickMs = 0;
  private subtitleTimer: number | null = null;
  private rewardTimer: number | null = null;
  private spaceHeld = false;
  private lastAppliedWind = -1;
  private lastMeterPct = -1;
  private lastMeterGlow = -1;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;

  constructor(audio: ChristmasAudioEngine, callbacks: CandleWishOverlayCallbacks) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.detector = new BlowDetector((status, msg) => {
      this.syncMicButton(status);
      if (msg) {
        this.showSubtitle(msg, 4200);
      } else if (status === 'listening') {
        this.showSubtitle('麦克风已就绪 · 请轻轻对着屏幕吹一口气，看壁炉烛火摇曳熄灭', 4400);
      }
    });

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'cw-root';
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.rootEl.innerHTML = this.buildTemplate();
    document.body.appendChild(this.rootEl);

    this.bindDom();

    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => {
      this.spaceHeld = false;
      this.detector.setManualBlowing(false);
      this.blowBtnEl.classList.remove('blowing');
      this.audio.setCandleBlowBreath(0);
    };

    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('keyup', this.boundKeyUp, true);
    window.addEventListener('blur', this.boundBlur);
  }

  private buildTemplate(): string {
    return `
      <div class="cw-top-stack">
        <div class="cw-top-bar lg-surface" role="region" aria-label="壁炉烛光许愿台">
          <div class="cw-brand">
            <span class="cw-icon" aria-hidden="true">${UI_ICONS.flame}</span>
            <span class="cw-title">平安夜烛光许愿</span>
            <span class="cw-sep" aria-hidden="true"></span>
            <span id="cw-status-text" class="cw-status">壁炉烛火正暖 · 闭眼默念心愿后吹灭</span>
          </div>
          <div class="cw-top-actions">
            <button id="cw-finale-btn" class="cw-pill-btn cw-finale-btn" type="button" data-lg-sound="none" style="display:none;" title="乘着烛烟开启 1956 平安夜终极四幕演出">
              ${UI_ICONS.sparkle}<span>启幕终极惊喜</span>${UI_ICONS.arrowRight}
            </button>
            <button id="cw-mic-btn" class="cw-pill-btn" type="button" title="开启麦克风实时捕捉吹气气流（关闭自动释放权限）">
              ${UI_ICONS.mic}<span>麦克风吹气</span>
            </button>
            <button id="cw-relight-btn" class="cw-pill-btn" type="button" data-lg-sound="none" title="重新擦亮火柴点燃壁炉烛台">
              ${UI_ICONS.match}<span>重燃烛火</span>
            </button>
            <button id="cw-close-btn" class="cw-close-btn" type="button" title="收起吹烛许愿 (Esc)" aria-label="收起吹烛许愿">
              ${UI_ICONS.close}
            </button>
          </div>
        </div>

        <button id="cw-reward-chip" class="cw-reward-chip lg-surface" type="button" aria-hidden="true">
          <span class="cw-reward-icon" aria-hidden="true">${UI_ICONS.gift}</span>
          <span class="cw-reward-text"></span>
          <span class="cw-reward-cta">去拉拉炮</span>
        </button>
      </div>

      <div id="cw-subtitle" class="cw-subtitle" aria-live="polite"></div>

      <div class="cw-bottom-dock">
        <div id="cw-bottom-prompt" class="cw-bottom-card lg-surface">
          <div class="cw-control-row">
            <input
              id="cw-wish-input"
              class="cw-wish-input"
              type="text"
              maxlength="46"
              autocomplete="off"
              placeholder="可选：写下一句 1956 平安夜秘密心愿…"
            />
            <div id="cw-breath-wave" class="cw-breath-wave" aria-hidden="true">
              <i></i><i></i><i></i><i></i>
            </div>
            <button id="cw-blow-btn" class="cw-blow-btn" type="button" data-lg-sound="none" data-lg-no-press>
              ${UI_ICONS.wind}
              <span>按住吹气</span>
              <kbd>Space</kbd>
            </button>
          </div>
          <div class="cw-meter-track" aria-hidden="true">
            <div id="cw-meter-fill" class="cw-meter-fill"></div>
            <div id="cw-meter-glow" class="cw-meter-glow"></div>
          </div>
        </div>
      </div>
    `;
  }

  private bindDom(): void {
    this.statusTextEl = this.rootEl.querySelector('#cw-status-text') as HTMLSpanElement;
    this.micBtnEl = this.rootEl.querySelector('#cw-mic-btn') as HTMLButtonElement;
    this.relightBtnEl = this.rootEl.querySelector('#cw-relight-btn') as HTMLButtonElement;
    this.finaleBtnEl = this.rootEl.querySelector('#cw-finale-btn') as HTMLButtonElement;
    this.rewardChipEl = this.rootEl.querySelector('#cw-reward-chip') as HTMLButtonElement;
    this.wishInputEl = this.rootEl.querySelector('#cw-wish-input') as HTMLInputElement;
    this.blowBtnEl = this.rootEl.querySelector('#cw-blow-btn') as HTMLButtonElement;
    this.meterFillEl = this.rootEl.querySelector('#cw-meter-fill') as HTMLDivElement;
    this.meterGlowEl = this.rootEl.querySelector('#cw-meter-glow') as HTMLDivElement;
    this.breathWaveEl = this.rootEl.querySelector('#cw-breath-wave') as HTMLDivElement;
    this.bottomPromptEl = this.rootEl.querySelector('#cw-bottom-prompt') as HTMLDivElement;
    this.subtitleEl = this.rootEl.querySelector('#cw-subtitle') as HTMLDivElement;

    this.rootEl.querySelector('#cw-close-btn')?.addEventListener('click', () => this.close());

    this.rewardChipEl.addEventListener('click', () => {
      this.hideRewardChip();
      this.callbacks.onOpenWallet?.();
    });

    this.micBtnEl.addEventListener('click', () => {
      if (this.detector.isMicListening()) {
        this.detector.stopMic(true);
        this.showSubtitle('已关闭麦克风 · 随时可长按空格或按钮吹气', 2800);
      } else {
        void this.detector.startMic();
      }
    });

    this.relightBtnEl.addEventListener('click', () => {
      this.relightNow();
    });

    this.finaleBtnEl.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.close();
      this.callbacks.onStartFinale?.();
    });

    const startHold = (e: PointerEvent) => {
      e.preventDefault();
      if (!this.callbacks.areCandlesLit()) {
        this.relightNow();
        return;
      }
      this.blowBtnEl.setPointerCapture?.(e.pointerId);
      this.detector.setManualBlowing(true);
      this.blowBtnEl.classList.add('blowing');
    };
    const endHold = () => {
      this.detector.setManualBlowing(false);
      this.blowBtnEl.classList.remove('blowing');
      this.audio.setCandleBlowBreath(0);
    };

    this.blowBtnEl.addEventListener('pointerdown', startHold);
    this.blowBtnEl.addEventListener('pointerup', endHold);
    this.blowBtnEl.addEventListener('pointercancel', endHold);
    this.blowBtnEl.addEventListener('lostpointercapture', endHold);
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(): void {
    const cfg = getSurpriseConfig();
    const petName = cfg.recipientPetName || cfg.recipientName || '你';
    this.wishInputEl.placeholder = `可选：写给${petName}的 1956 平安夜心愿（不填也可直接吹灭）…`;

    if (this.openState) {
      this.syncLitUI();
      return;
    }

    this.openState = true;
    this.detector.resetCharge();
    this.lastAppliedWind = -1;
    this.lastMeterPct = -1;
    this.lastMeterGlow = -1;
    this.rootEl.classList.add('open');
    this.rootEl.setAttribute('aria-hidden', 'false');
    this.syncMicButton(this.detector.getMicStatus());
    this.syncLitUI();
    this.startLoop();
    this.callbacks.onOpenChange?.(true);

    if (this.callbacks.areCandlesLit()) {
      this.showSubtitle('长按空格 /「按住吹气」，或开启麦克风轻吹一口气吹灭壁炉烛火', 4600);
    } else {
      this.showSubtitle('壁炉烛火已静静熄灭 · 点击「重燃烛火」可再次许愿吹熄', 3800);
    }
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.spaceHeld = false;
    this.detector.stopMic(true);
    this.detector.resetCharge();
    this.audio.setCandleBlowBreath(0);
    this.callbacks.onWindChange(0);
    this.stopLoop();
    this.hideRewardChip();
    this.blowBtnEl.classList.remove('blowing');
    this.rootEl.classList.remove('open');
    this.rootEl.setAttribute('aria-hidden', 'true');
    this.callbacks.onOpenChange?.(false);
  }

  toggle(): boolean {
    if (this.openState) {
      this.close();
      return false;
    }
    this.open();
    return true;
  }

  /** Clear wish text input during one-click gifting reset */
  resetInput(): void {
    this.wishInputEl.value = '';
    this.detector.resetCharge();
  }

  showRewardChip(text: string): void {
    const label = this.rewardChipEl.querySelector('.cw-reward-text');
    if (label) label.textContent = text;
    this.rewardChipEl.classList.add('visible');
    this.rewardChipEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => uiMotion.spawnSparkAtElement(this.rewardChipEl, 'gold', 8));
    if (this.rewardTimer !== null) window.clearTimeout(this.rewardTimer);
    this.rewardTimer = window.setTimeout(() => {
      this.hideRewardChip();
    }, 9500);
  }

  private hideRewardChip(): void {
    this.rewardChipEl.classList.remove('visible');
    this.rewardChipEl.setAttribute('aria-hidden', 'true');
    if (this.rewardTimer !== null) {
      window.clearTimeout(this.rewardTimer);
      this.rewardTimer = null;
    }
  }

  private relightNow(): void {
    this.detector.resetCharge();
    this.callbacks.onRelightCandles();
    this.callbacks.onWindChange(0);
    this.audio.playCandleLight();
    this.syncLitUI();
    uiMotion.spawnSparkAtElement(this.relightBtnEl, 'gold', 8);
    this.showSubtitle('火柴微光划过，壁炉架上的复古黄铜烛台再次温柔燃起', 3200);
  }

  private syncMicButton(status: BlowMicStatus): void {
    this.micBtnEl.classList.toggle('active', status === 'listening');
    this.micBtnEl.classList.toggle('busy', status === 'requesting');
    if (status === 'listening') {
      this.micBtnEl.innerHTML = `${UI_ICONS.mic}<span>收音中</span>`;
    } else if (status === 'requesting') {
      this.micBtnEl.innerHTML = `${UI_ICONS.mic}<span>请求权限…</span>`;
    } else {
      this.micBtnEl.innerHTML = `${UI_ICONS.mic}<span>麦克风吹气</span>`;
    }
  }

  private syncLitUI(): void {
    const lit = this.callbacks.areCandlesLit();
    this.rootEl.classList.toggle('extinguished', !lit);
    this.relightBtnEl.classList.toggle('highlight', !lit);
    this.finaleBtnEl.style.display = !lit && this.callbacks.onStartFinale ? 'inline-flex' : 'none';
    if (lit) {
      this.statusTextEl.textContent = this.detector.isMicListening()
        ? '麦克风实时监测气流中 · 对着屏幕轻吹一口气'
        : '壁炉烛火正暖 · 长按空格 / 按钮吹灭许愿';
      this.blowBtnEl.innerHTML = `${UI_ICONS.wind}<span>按住吹气</span><kbd>Space</kbd>`;
      this.bottomPromptEl.classList.remove('done');
    } else {
      this.statusTextEl.textContent = '烛火已随心愿熄灭 · 缕缕暖金青烟袅袅升空';
      this.blowBtnEl.innerHTML = `${UI_ICONS.match}<span>再点亮许愿</span>`;
      this.bottomPromptEl.classList.add('done');
    }
  }

  private showSubtitle(text: string, durationMs = 4600): void {
    this.subtitleEl.textContent = text;
    this.subtitleEl.classList.add('visible');
    if (this.subtitleTimer !== null) window.clearTimeout(this.subtitleTimer);
    this.subtitleTimer = window.setTimeout(() => {
      this.subtitleEl.classList.remove('visible');
      this.subtitleTimer = null;
    }, durationMs);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.openState) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
      return;
    }

    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
      if (e.key === 'Enter') {
        this.wishInputEl.blur();
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || this.spaceHeld) return;
      if (!this.callbacks.areCandlesLit()) {
        this.relightNow();
        return;
      }
      this.spaceHeld = true;
      this.detector.setManualBlowing(true);
      this.blowBtnEl.classList.add('blowing');
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (!this.openState) return;
    if (e.code === 'Space' && this.spaceHeld) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.spaceHeld = false;
      this.detector.setManualBlowing(false);
      this.blowBtnEl.classList.remove('blowing');
      this.audio.setCandleBlowBreath(0);
    }
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTickMs = performance.now();
    const tick = (now: number) => {
      if (!this.openState) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;

      const lit = this.callbacks.areCandlesLit();
      const sample = this.detector.sample(dt, lit);

      // Drive 3D flame wind lean smoothly
      const effectiveWind = lit ? sample.strength : 0;
      if (Math.abs(effectiveWind - this.lastAppliedWind) > 0.002) {
        this.lastAppliedWind = effectiveWind;
        this.callbacks.onWindChange(effectiveWind);
      }

      // Play subtle synthesized airflow swoosh ONLY for manual blowing (avoid mic feedback loop!)
      if (lit && sample.source === 'manual' && sample.strength > 0.04) {
        this.audio.setCandleBlowBreath(sample.strength);
      } else {
        this.audio.setCandleBlowBreath(0);
      }

      // Update slim golden airflow gauge + subtle wave bars (deduped to avoid idle DOM writes)
      const pct = Math.round((lit ? sample.progress : 1) * 100);
      if (pct !== this.lastMeterPct) {
        this.lastMeterPct = pct;
        this.meterFillEl.style.width = `${pct}%`;
      }
      const glowVal = Math.round(Math.min(1, sample.strength * 1.15) * 100) / 100;
      if (glowVal !== this.lastMeterGlow) {
        this.lastMeterGlow = glowVal;
        this.meterGlowEl.style.opacity = String(glowVal);
      }

      const bars = this.breathWaveEl.children;
      const activeWave = lit && sample.strength > 0.05;
      this.breathWaveEl.classList.toggle('active', activeWave);
      for (let i = 0; i < bars.length; i++) {
        const el = bars[i] as HTMLElement;
        if (activeWave) {
          const waveH =
            22 +
            sample.strength *
              (52 + 24 * Math.sin(now * 0.018 + i * 1.15));
          el.style.height = `${Math.max(18, Math.min(100, Math.round(waveH)))}%`;
        } else {
          el.style.height = '';
        }
      }

      if (sample.extinguishedNow) {
        this.completeCandleBlow(sample.source === 'mic');
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private completeCandleBlow(viaMic: boolean): void {
    this.spaceHeld = false;
    this.detector.setManualBlowing(false);
    this.blowBtnEl.classList.remove('blowing');
    this.audio.setCandleBlowBreath(0);
    this.callbacks.onWindChange(0);
    this.callbacks.onExtinguishCandles();
    this.audio.playCandleWishExtinguish();
    this.syncLitUI();
    uiMotion.spawnSparkAtElement(this.bottomPromptEl, 'gold', 14);
    window.setTimeout(() => {
      if (this.openState) {
        uiMotion.spawnSparkAtElement(this.bottomPromptEl, 'aurora', 8);
      }
    }, 180);

    // Release microphone cleanly right after wish succeeds so browser mic indicator turns off
    if (this.detector.isMicListening()) {
      this.detector.stopMic(true);
    }

    const rawWish = this.wishInputEl.value.trim();
    const wishText = rawWish || WISH_PRESETS[Math.floor(Math.random() * WISH_PRESETS.length)];
    this.showSubtitle(`「${wishText}」 —— 已乘着缕缕烛烟，悄然寄往 1956 平安夜星河`, 6500);
    this.callbacks.onWishCompleted?.(wishText, viaMic);
  }

  dispose(): void {
    this.close();
    this.detector.dispose();
    window.removeEventListener('keydown', this.boundKeyDown, true);
    window.removeEventListener('keyup', this.boundKeyUp, true);
    window.removeEventListener('blur', this.boundBlur);
    if (this.subtitleTimer !== null) window.clearTimeout(this.subtitleTimer);
    if (this.rewardTimer !== null) window.clearTimeout(this.rewardTimer);
    this.rootEl.remove();
  }
}
