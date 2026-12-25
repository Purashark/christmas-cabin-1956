import {
  ATMOSPHERE_SCENE_PRESETS,
  AURORA_PALETTES,
  TREE_LIGHT_PALETTES,
  TREE_LIGHT_PATTERNS,
  type AuroraPaletteId,
  type IndoorDustMode,
  type InteriorAtmosphereConfig,
  type TreeLightPaletteId,
  type TreeLightPatternId,
} from '../scene/interior/InteriorAtmosphere';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export interface AtmosphereStudioCallbacks {
  getConfig: () => InteriorAtmosphereConfig;
  onChange: (partial: Partial<InteriorAtmosphereConfig>) => InteriorAtmosphereConfig;
  onReset: () => InteriorAtmosphereConfig;
  isCandleMode: () => boolean;
  onSetCandleMode: (candleMode: boolean) => void;
  onOpenPostcard?: () => void;
  onToast?: (msg: string) => void;
  onPlayClick?: () => void;
}

export class AtmosphereStudio {
  private host: HTMLElement;
  private cb: AtmosphereStudioCallbacks;
  private panelEl: HTMLElement;
  private openState = false;
  private keyHandler: (e: KeyboardEvent) => void;

  constructor(host: HTMLElement, callbacks: AtmosphereStudioCallbacks) {
    this.host = host;
    this.cb = callbacks;

    this.panelEl = document.createElement('aside');
    this.panelEl.id = 'atmosphere-studio-panel';
    this.panelEl.className = 'atmos-panel collapsed';
    this.panelEl.setAttribute('aria-label', '1956 树灯与客厅氛围 DIY 调光台');
    this.panelEl.innerHTML = this.renderHtml();
    this.host.appendChild(this.panelEl);

    this.bindEvents();
    this.syncUI();

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.openState) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler, true);
  }

  private renderHtml(): string {
    const presetHtml = ATMOSPHERE_SCENE_PRESETS.map(
      (p) => `
      <button type="button" class="atmos-preset-btn" data-preset="${p.id}" data-lg-spark="gold" title="${p.desc}">
        <span class="atmos-preset-name">${p.name}</span>
        <span class="atmos-preset-desc">${p.desc}</span>
      </button>`
    ).join('');

    const paletteHtml = TREE_LIGHT_PALETTES.map(
      (p) => `
      <button type="button" class="atmos-palette-btn" data-palette="${p.id}" title="${p.subtitle}">
        <span class="atmos-swatches">
          <i style="background:${p.swatches[0]}"></i>
          <i style="background:${p.swatches[1]}"></i>
          <i style="background:${p.swatches[2]}"></i>
        </span>
        <span class="atmos-palette-name">${p.name}</span>
      </button>`
    ).join('');

    const patternHtml = TREE_LIGHT_PATTERNS.map(
      (pt) => `
      <button type="button" class="atmos-chip-btn" data-pattern="${pt.id}">
        ${pt.name}
      </button>`
    ).join('');

    const auroraPalHtml = AURORA_PALETTES.map(
      (ap) => `
      <button type="button" class="atmos-aurora-btn" data-aurora-pal="${ap.id}" data-lg-spark="aurora">
        <span class="atmos-aurora-dot" style="background:${ap.swatch}"></span>
        <span>${ap.name}</span>
      </button>`
    ).join('');

    return `
      <div class="atmos-header">
        <div>
          <p class="atmos-eyebrow">1956 · ATMOSPHERE DIAL</p>
          <h3 class="atmos-title">树灯与客厅氛围 DIY</h3>
        </div>
        <div class="atmos-header-actions">
          <button type="button" id="btn-atmos-reset" class="atmos-mini-btn" data-lg-icon-anim="spin" title="恢复 1956 暖金默认">
            ${UI_ICONS.reset}<span>重置</span>
          </button>
          <button type="button" id="btn-atmos-close" class="atmos-close-btn" aria-label="收起调光台">${UI_ICONS.close}</button>
        </div>
      </div>

      <div class="atmos-scroll">
        <section class="atmos-section">
          <p class="atmos-sec-label">一键氛围配方</p>
          <div class="atmos-preset-grid" data-lg-group data-lg-pill="crimson">${presetHtml}</div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">圣诞树灯配色</p>
          <div class="atmos-palette-grid" data-lg-group data-lg-pill="gold">${paletteHtml}</div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">闪烁韵律</p>
          <div class="atmos-chip-row atmos-pattern-row" data-lg-group data-lg-pill="glass">${patternHtml}</div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">光晕微调</p>
          <div class="atmos-slider-row">
            <div class="atmos-slider-head">
              <span>树灯亮度</span>
              <span id="atmos-val-bright" class="atmos-val">100%</span>
            </div>
            <input type="range" id="atmos-rng-bright" class="lg-range vintage-range" data-lg-format="percent" min="35" max="165" step="5" value="100" />
          </div>
          <div class="atmos-slider-row">
            <div class="atmos-slider-head">
              <span>顶星暖晕</span>
              <span id="atmos-val-star" class="atmos-val">100%</span>
            </div>
            <input type="range" id="atmos-rng-star" class="lg-range vintage-range" data-lg-format="percent" min="20" max="180" step="5" value="100" />
          </div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">客厅飘雪与微尘</p>
          <div class="atmos-chip-row" data-lg-group data-lg-pill="gold">
            <button type="button" class="atmos-chip-btn" data-dust="off">关闭</button>
            <button type="button" class="atmos-chip-btn" data-dust="gold-dust">暖金微尘</button>
            <button type="button" class="atmos-chip-btn" data-dust="indoor-snow">梦幻雪花</button>
          </div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">窗外极光定制</p>
          <div class="atmos-aurora-grid" data-lg-group data-lg-pill="gold">${auroraPalHtml}</div>
          <div class="atmos-chip-row" data-lg-group data-lg-pill="glass" style="margin-top:8px;">
            <button type="button" class="atmos-chip-btn" data-aurora-mode="auto">跟随窗景</button>
            <button type="button" class="atmos-chip-btn" data-aurora-mode="soft">柔和常亮</button>
            <button type="button" class="atmos-chip-btn" data-aurora-mode="vivid">璀璨极光</button>
          </div>
        </section>

        <section class="atmos-section">
          <p class="atmos-sec-label">客厅照明基调</p>
          <div class="atmos-chip-row" data-lg-group data-lg-pill="gold">
            <button type="button" class="atmos-chip-btn" data-warmth="warm">温馨暖光</button>
            <button type="button" class="atmos-chip-btn" data-warmth="candle">炉火烛光</button>
          </div>
        </section>
      </div>

      <div class="atmos-footer">
        <button type="button" id="btn-atmos-snap" class="foil-wide-btn" data-lg-spark="gold" data-lg-icon-anim="pop">
          ${UI_ICONS.camera}<span>定格此刻 · 拍张 1956 明信片</span>
        </button>
      </div>
    `;
  }

  private bindEvents(): void {
    this.panelEl.querySelector('#btn-atmos-close')?.addEventListener('click', () => {
      this.close();
    });

    this.panelEl.querySelector('#btn-atmos-reset')?.addEventListener('click', () => {
      this.cb.onReset();
      if (this.cb.isCandleMode()) {
        this.cb.onSetCandleMode(false);
      }
      this.syncUI();
      this.cb.onToast?.('已恢复 1956 经典暖金客厅氛围');
    });

    this.panelEl.querySelector('#btn-atmos-snap')?.addEventListener('click', () => {
      this.close();
      this.cb.onOpenPostcard?.();
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.preset;
        const preset = ATMOSPHERE_SCENE_PRESETS.find((p) => p.id === id);
        if (!preset) return;
        this.cb.onChange({ ...preset.config });
        if (this.cb.isCandleMode() !== preset.candleMode) {
          this.cb.onSetCandleMode(preset.candleMode);
        }
        this.syncUI();
        this.cb.onToast?.(`已应用「${preset.name}」客厅氛围配方`);
      });
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pal = btn.dataset.palette as TreeLightPaletteId | undefined;
        if (!pal) return;
        this.cb.onChange({ treePalette: pal });
        this.syncUI();
      });
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-pattern]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pat = btn.dataset.pattern as TreeLightPatternId | undefined;
        if (!pat) return;
        this.cb.onChange({ treePattern: pat });
        this.syncUI();
      });
    });

    const brightInput = this.panelEl.querySelector('#atmos-rng-bright') as HTMLInputElement | null;
    brightInput?.addEventListener('input', () => {
      const v = Number(brightInput.value) / 100;
      this.cb.onChange({ treeBrightness: v });
      const valEl = this.panelEl.querySelector('#atmos-val-bright');
      if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
    });

    const starInput = this.panelEl.querySelector('#atmos-rng-star') as HTMLInputElement | null;
    starInput?.addEventListener('input', () => {
      const v = Number(starInput.value) / 100;
      this.cb.onChange({ starGlow: v });
      const valEl = this.panelEl.querySelector('#atmos-val-star');
      if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-dust]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dust = btn.dataset.dust as IndoorDustMode | undefined;
        if (!dust) return;
        this.cb.onChange({ indoorDustMode: dust });
        this.syncUI();
      });
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-aurora-pal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ap = btn.dataset.auroraPal as AuroraPaletteId | undefined;
        if (!ap) return;
        const cur = this.cb.getConfig();
        // 选极光配色时如果当前极光未开启，自动切到柔和常亮方便即时看到窗外变色
        const nextOverride = cur.auroraOverride === null ? 0.92 : cur.auroraOverride;
        this.cb.onChange({ auroraPalette: ap, auroraOverride: nextOverride });
        this.syncUI();
      });
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-aurora-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.auroraMode;
        if (mode === 'auto') {
          this.cb.onChange({ auroraOverride: null });
        } else if (mode === 'soft') {
          this.cb.onChange({ auroraOverride: 0.78 });
        } else if (mode === 'vivid') {
          this.cb.onChange({ auroraOverride: 1.18 });
        }
        this.syncUI();
      });
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-warmth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = btn.dataset.warmth;
        const wantCandle = w === 'candle';
        if (this.cb.isCandleMode() !== wantCandle) {
          this.cb.onSetCandleMode(wantCandle);
        }
        this.syncUI();
      });
    });
  }

  syncUI(): void {
    const cfg = this.cb.getConfig();
    const isCandle = this.cb.isCandleMode();

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) => {
      b.classList.toggle('active', b.dataset.palette === cfg.treePalette);
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-pattern]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pattern === cfg.treePattern);
    });

    const brightInput = this.panelEl.querySelector('#atmos-rng-bright') as HTMLInputElement | null;
    if (brightInput) brightInput.value = String(Math.round(cfg.treeBrightness * 100));
    const brightVal = this.panelEl.querySelector('#atmos-val-bright');
    if (brightVal) brightVal.textContent = `${Math.round(cfg.treeBrightness * 100)}%`;

    const starInput = this.panelEl.querySelector('#atmos-rng-star') as HTMLInputElement | null;
    if (starInput) starInput.value = String(Math.round(cfg.starGlow * 100));
    const starVal = this.panelEl.querySelector('#atmos-val-star');
    if (starVal) starVal.textContent = `${Math.round(cfg.starGlow * 100)}%`;

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-dust]').forEach((b) => {
      b.classList.toggle('active', b.dataset.dust === cfg.indoorDustMode);
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-aurora-pal]').forEach((b) => {
      b.classList.toggle('active', b.dataset.auroraPal === cfg.auroraPalette);
    });

    const aurMode =
      cfg.auroraOverride === null ? 'auto' : cfg.auroraOverride >= 1.0 ? 'vivid' : 'soft';
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-aurora-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.auroraMode === aurMode);
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-warmth]').forEach((b) => {
      b.classList.toggle('active', (b.dataset.warmth === 'candle') === isCandle);
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
      const p = ATMOSPHERE_SCENE_PRESETS.find((x) => x.id === b.dataset.preset);
      const match =
        !!p &&
        p.candleMode === isCandle &&
        p.config.treePalette === cfg.treePalette &&
        p.config.treePattern === cfg.treePattern &&
        p.config.indoorDustMode === cfg.indoorDustMode &&
        p.config.auroraPalette === cfg.auroraPalette &&
        p.config.auroraOverride === cfg.auroraOverride;
      b.classList.toggle('active', match);
    });

    uiMotion.syncScope(this.panelEl, !this.openState);
  }

  open(): void {
    this.openState = true;
    this.syncUI();
    this.panelEl.classList.remove('collapsed');
    requestAnimationFrame(() => uiMotion.syncScope(this.panelEl, true));
  }

  close(): void {
    this.openState = false;
    this.panelEl.classList.add('collapsed');
  }

  toggle(): boolean {
    if (this.openState) {
      this.close();
    } else {
      this.open();
    }
    return this.openState;
  }

  isOpen(): boolean {
    return this.openState;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler, true);
    this.panelEl.remove();
  }
}
