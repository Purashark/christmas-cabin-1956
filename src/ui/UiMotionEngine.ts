/**
 * UiMotionEngine — 1956 Liquid Glass × Telegram / X 物理微交互引擎
 *
 * 零外部依赖、全 GPU 合成（transform / opacity），统一负责全站交互质感：
 * 1. 欠阻尼弹簧按压回弹（Spring Press & Release Overshoot）
 * 2. Liquid Glass 光标跟随镜面折射高光（--lg-mx / --lg-my）
 * 3. 1D & 2D 跨项丝滑滑移高亮囊（Sliding Pill + 飞行果冻拉伸变形）
 * 4. Twitter / X 风格精致香槟金星芒微粒子爆发 + SVG 图标专属关键帧动效
 * 5. 自定义液态流光滑块增强器（实时进度填充 + 阻尼悬浮数值气泡 + 刻度微拟音）
 * 6. 全局 4 档克制 Web Audio 液态触感微音效统一分流
 */

export type SparkPalette = 'gold' | 'crimson' | 'ice' | 'aurora';

export interface UiMotionAudioHooks {
  onTap?: () => void;
  onToggle?: (on: boolean) => void;
  onSliderTick?: (norm: number) => void;
  onSparkle?: () => void;
}

interface PillState {
  pill: HTMLSpanElement;
  lastRect: { x: number; y: number; w: number; h: number } | null;
  lastActive: HTMLElement | null;
  initialized: boolean;
  anim: Animation | null;
}

const INTERACTIVE_SELECTOR = [
  'button',
  '[role="tab"]',
  '[role="switch"]',
  '.lg-press',
  '.dock-btn',
  '.wheel-step-btn',
  '.chip-btn',
  '.stamp-card',
  '.foil-tool-btn',
  '.foil-wide-btn',
  '.vintage-crest-btn',
  '.wish-wallet-pill',
  '.finale-launch-pill',
  '.atmos-preset-btn',
  '.atmos-palette-btn',
  '.atmos-chip-btn',
  '.atmos-aurora-btn',
  '.atmos-mini-btn',
  '.atmos-close-btn',
  '.atmos-postcard-btn',
  '.train-throttle-btn',
  '.train-action-btn',
  '.train-estop-btn',
  '.lg-switch',
  '.drawer-close-btn',
  '.drawer-tab-btn',
  '.restore-ui-btn',
  '.tip-mini-btn',
  '.folio-miracle-btn',
  '.ritual-pill-btn',
  '.ritual-close-btn',
  '.ritual-go-btn',
  '.ritual-action-btn',
  '.gesture-pip-close',
  '.modal-close-btn',
  '.photo-thumb-del',
  '.ps-chip',
  '.ps-ghost-btn',
  '.ps-link-btn',
  '.ps-primary-btn',
  '.ps-secondary-btn',
  '.bss-tab',
  '.bss-close-btn',
  '.bss-del-btn',
  '.bss-btn',
  '.vwm-close-btn',
  '.vwm-tab-btn',
  '.vwm-filter-btn',
  '.vwm-mini-btn',
  '.vwm-stub-stamp-circle',
  '.vwm-gold-btn',
  '.vwm-ghost-btn',
  '.vwm-crimson-btn',
  '.ad-btn',
  '.ad-close-btn',
  '.sf-exit-btn',
  '.sf-open-wallet-btn',
  '.cp-seg-btn',
  '.cp-chain-item',
  '.cp-exit-btn',
  '.cp-reward-open-btn',
  '.cp-reward-close',
  '.td-seg-btn',
  '.td-act-btn',
  '.td-icon-btn',
  '.td-exit-btn',
  '.td-sub-arrow',
  '.td-sub-btn',
  '.td-reward-open-btn',
  '.td-reward-close',
  '.sb-nav-btn',
  '.sb-stage-btn',
  '.sb-icon-btn',
  '.sb-close-btn',
  '.piano-mode-btn',
  '.piano-ghost-btn',
  '.piano-close-btn',
  '.piano-song-pill',
  '.piano-mini-btn',
  '.piano-reward-chip',
  '.cw-pill-btn',
  '.cw-close-btn',
  '.cw-reward-chip',
  '.pl-film-btn',
  '.pl-close-btn',
  '.pl-reward-open-btn',
  '.pl-reward-close',
  '.pl-nudge-btn',
  '.pl-act-btn',
  '.fn-ctrl-btn',
  '.fn-btn-primary',
  '.fn-btn-ghost',
].join(',');

const GLOW_SURFACE_SELECTOR = [
  '.vintage-drawer',
  '.atmos-panel',
  '.dock-bar',
  '.vintage-crest-btn',
  '.wish-wallet-pill',
  '.finale-launch-pill',
  '.ritual-pill-btn',
  '.ritual-card',
  '.gesture-pip',
  '.modal-card',
  '.upload-zone',
  '.bss-panel',
  '.bss-card',
  '.bss-voucher-row',
  '.bss-stat-tile',
  '.bss-vouchers-toolbar',
  '.vwm-panel',
  '.vwm-wallet-toolbar',
  '.vwm-locked-card',
  '.vwm-empty-stage',
  '.vwm-filter-empty',
  '.airdrop-report-card',
  '.ad-metric',
  '.ad-reward-box',
  '.snowfight-hud',
  '.sf-frost-prompt',
  '.cp-hud',
  '.cp-reward-chip',
  '.td-hud',
  '.td-subbar',
  '.td-reward-chip',
  '.sb-inspect-bar',
  '.sb-inspect-tip',
  '.piano-studio-card',
  '.piano-reward-chip',
  '.cw-top-bar',
  '.cw-bottom-card',
  '.cw-reward-chip',
  '.pl-hud',
  '.pl-reward-chip',
  '.pl-shutter-dock',
  '.pl-dev-bar',
  '.pl-actions-bar',
  '.fn-epilogue-actions',
  '.stamp-card',
  '.foil-tool-btn',
  '.foil-wide-btn',
  '.atmos-preset-btn',
  '.atmos-palette-btn',
  '.train-action-btn',
  '.train-gauge-cell',
  '.compendium-item',
  '.lg-surface',
].join(',');

const SPARK_COLORS: Record<SparkPalette, string[]> = {
  gold: ['#fff6dc', '#f5d283', '#e7b552', '#ffeab3', '#ffd470'],
  crimson: ['#ffdfe3', '#f5b8c0', '#f4d38a', '#e05766', '#fff2da'],
  ice: ['#ffffff', '#cceeff', '#98dcff', '#f5d896', '#dff6ff'],
  aurora: ['#b8ffe3', '#f8b9df', '#9be4ff', '#ffe6a3', '#ffffff'],
};

const RANGE_SELECTOR =
  'input[type="range"].lg-range, input[type="range"].vintage-range, input[type="range"].gold-range';

class UiMotionEngine {
  private started = false;
  private audio: UiMotionAudioHooks = {};
  private fxLayer: HTMLDivElement | null = null;
  private pillMap = new WeakMap<HTMLElement, PillState>();
  private trackedGroups = new Set<HTMLElement>();
  private trackedRanges = new WeakSet<HTMLInputElement>();
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;

  private activePressedEl: HTMLElement | null = null;
  private pointerMoveRaf = 0;
  private latestPointerEvent: PointerEvent | null = null;
  private lastHoveredGlowEl: HTMLElement | null = null;
  private pendingSyncGroups = new Set<HTMLElement>();
  private groupSyncRaf = 0;
  private pendingScanRoots = new Set<HTMLElement>();
  private scanRaf = 0;
  private reducedMotion = false;

  init(audioHooks?: UiMotionAudioHooks): void {
    if (audioHooks) {
      this.audio = { ...this.audio, ...audioHooks };
    }
    if (this.started) return;
    this.started = true;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.ensureFxLayer();
    this.setupObservers();
    this.bindGlobalEvents();
    this.scan(document.body);
  }

  setAudioHooks(audioHooks: UiMotionAudioHooks): void {
    this.audio = { ...this.audio, ...audioHooks };
  }

  private ensureFxLayer(): void {
    if (this.fxLayer && this.fxLayer.isConnected) return;
    const existing = document.getElementById('lg-fx-layer') as HTMLDivElement | null;
    if (existing) {
      this.fxLayer = existing;
      return;
    }
    const layer = document.createElement('div');
    layer.id = 'lg-fx-layer';
    layer.className = 'lg-fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    this.fxLayer = layer;
  }

  private setupObservers(): void {
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (el.hasAttribute('data-lg-group')) {
          const state = this.pillMap.get(el);
          // 面板刚从隐藏变为可见时瞬间无动画贴合，避免飞入错位
          const instant = !state?.initialized || entry.contentRect.width === 0;
          this.syncGroup(el, instant);
        }
      }
    });

    this.mutationObserver = new MutationObserver((records) => {
      for (const rec of records) {
        if (rec.type === 'attributes') {
          const target = rec.target as HTMLElement;
          if (
            target === this.fxLayer ||
            target.id === 'hover-tooltip' ||
            target.id === 'hud-toast' ||
            target.classList.contains('lg-spark-burst') ||
            target.classList.contains('lg-sliding-pill')
          ) {
            continue;
          }
          const group = target.closest<HTMLElement>('[data-lg-group]');
          if (group) {
            this.scheduleGroupSync(group);
          }
          // 监听父面板展开（去掉 collapsed / 新增 open）后重新校准所有内部滑移囊与滑块
          if (
            target.classList.contains('vintage-drawer') ||
            target.classList.contains('atmos-panel') ||
            target.classList.contains('modal-backdrop') ||
            target.classList.contains('lg-surface')
          ) {
            const isNowOpen =
              !target.classList.contains('collapsed') &&
              (target.classList.contains('open') || !target.classList.contains('modal-backdrop'));
            if (isNowOpen) {
              requestAnimationFrame(() => {
                this.syncScope(target, true);
              });
            }
          }
        } else if (rec.type === 'childList' && rec.addedNodes.length > 0) {
          if (rec.target === this.fxLayer) continue;
          for (let i = 0; i < rec.addedNodes.length; i++) {
            const node = rec.addedNodes[i];
            if (!(node instanceof HTMLElement)) continue;
            const cl = node.classList;
            if (
              cl.contains('lg-fx-layer') ||
              cl.contains('lg-spark-burst') ||
              cl.contains('lg-sliding-pill') ||
              cl.contains('lg-range-bubble') ||
              cl.contains('lg-range-shell')
            ) {
              continue;
            }
            this.pendingScanRoots.add(node);
          }
        }
      }
      if (this.pendingScanRoots.size > 0 && !this.scanRaf) {
        this.scanRaf = requestAnimationFrame(() => {
          this.scanRaf = 0;
          const roots = Array.from(this.pendingScanRoots);
          this.pendingScanRoots.clear();
          for (const root of roots) {
            if (root.isConnected) this.scan(root);
          }
        });
      }
    });

    this.mutationObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'aria-selected', 'aria-pressed', 'aria-checked'],
    });

    window.addEventListener(
      'resize',
      () => {
        this.trackedGroups.forEach((g) => {
          if (g.isConnected) this.syncGroup(g, true);
          else this.trackedGroups.delete(g);
        });
      },
      { passive: true }
    );
  }

  private bindGlobalEvents(): void {
    // 1. 弹簧压感（pointerdown / pointerup / pointercancel）
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const target = e.target as HTMLElement | null;
        const btn = target?.closest<HTMLElement>(INTERACTIVE_SELECTOR);
        if (!btn || (btn as HTMLButtonElement).disabled) return;
        if (btn.closest('[data-lg-no-press]')) return;

        this.activePressedEl = btn;
        btn.classList.remove('lg-released');
        // 按控件尺寸自适应压感深度，保持 Q 弹又克制
        const rect = btn.getBoundingClientRect();
        const maxSide = Math.max(rect.width, rect.height);
        const pressScale = maxSide <= 42 ? 0.91 : maxSide <= 120 ? 0.945 : 0.972;
        btn.style.setProperty('--lg-press-scale', String(pressScale));
        btn.classList.add('lg-pressed');
      },
      { capture: true, passive: true }
    );

    const releasePressed = (withBounce: boolean) => {
      const btn = this.activePressedEl;
      if (!btn) return;
      this.activePressedEl = null;
      btn.classList.remove('lg-pressed');
      if (withBounce && !this.reducedMotion && btn.isConnected) {
        btn.classList.remove('lg-released');
        void btn.offsetWidth;
        btn.classList.add('lg-released');
        window.setTimeout(() => {
          btn.classList.remove('lg-released');
        }, 380);
      }
    };

    document.addEventListener('pointerup', () => releasePressed(true), { capture: true, passive: true });
    document.addEventListener('pointercancel', () => releasePressed(false), { capture: true, passive: true });

    // 2. 光标镜面折射高光追踪（rAF 节流）
    document.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        // 鼠标在 3D 画布上滑动且当前无激活高光表面时，直接跳过避免无谓 rAF 与 DOM 查祖先
        if (e.target instanceof HTMLCanvasElement && !this.lastHoveredGlowEl) return;
        this.latestPointerEvent = e;
        if (this.pointerMoveRaf) return;
        this.pointerMoveRaf = requestAnimationFrame(() => {
          this.pointerMoveRaf = 0;
          const ev = this.latestPointerEvent;
          if (!ev) return;
          const el = (ev.target as HTMLElement | null)?.closest<HTMLElement>(GLOW_SURFACE_SELECTOR) ?? null;
          if (this.lastHoveredGlowEl && this.lastHoveredGlowEl !== el) {
            this.lastHoveredGlowEl.classList.remove('lg-glow-active');
          }
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              const mx = ((ev.clientX - rect.left) / rect.width) * 100;
              const my = ((ev.clientY - rect.top) / rect.height) * 100;
              el.style.setProperty('--lg-mx', `${mx.toFixed(1)}%`);
              el.style.setProperty('--lg-my', `${my.toFixed(1)}%`);
              el.classList.add('lg-glow-active');
            }
          }
          this.lastHoveredGlowEl = el;
        });
      },
      { passive: true }
    );

    // 3. 全局点击：星芒爆发 + SVG 图标专属微动效 + 触感微音效
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target as HTMLElement | null;
        const btn = target?.closest<HTMLElement>(INTERACTIVE_SELECTOR);
        if (!btn || (btn as HTMLButtonElement).disabled) return;
        if (btn.closest('[data-lg-no-fx]')) return;

        // a) SVG 图标关键帧微动画
        const iconAnim = btn.dataset.lgIconAnim || (btn.hasAttribute('data-lg-spark') ? 'pop' : '');
        if (iconAnim && !this.reducedMotion) {
          this.triggerIconAnim(btn, iconAnim);
        }

        // b) 推特级星芒爆发（带 data-lg-spark 或开启的果冻开关）
        const sparkAttr = btn.dataset.lgSpark;
        const isSwitch = btn.classList.contains('lg-switch') || btn.getAttribute('role') === 'switch';
        const soundMode = btn.dataset.lgSound;

        if (isSwitch) {
          // 稍微延迟到业务事件翻转 .active / aria-checked 后判断开/关态
          queueMicrotask(() => {
            const isOn =
              btn.classList.contains('active') ||
              btn.getAttribute('aria-checked') === 'true' ||
              btn.getAttribute('aria-pressed') === 'true';
            if (soundMode !== 'none') {
              this.audio.onToggle?.(isOn);
            }
            if (isOn && !this.reducedMotion) {
              const knob = btn.querySelector<HTMLElement>('.lg-switch-knob') ?? btn;
              const r = knob.getBoundingClientRect();
              this.spawnSparkBurst(r.left + r.width * 0.5, r.top + r.height * 0.5, 'gold', 7);
            }
          });
          return;
        }

        if (sparkAttr && !this.reducedMotion) {
          const palette: SparkPalette =
            sparkAttr === 'crimson' || sparkAttr === 'ice' || sparkAttr === 'aurora' ? sparkAttr : 'gold';
          const iconEl = btn.querySelector<HTMLElement>('svg, .stamp-icon, .train-action-icon, .wish-ring');
          const r = (iconEl ?? btn).getBoundingClientRect();
          const cx = e.clientX > 0 && !iconEl ? e.clientX : r.left + r.width * 0.5;
          const cy = e.clientY > 0 && !iconEl ? e.clientY : r.top + r.height * 0.5;
          this.spawnSparkBurst(cx, cy, palette, 8);
        }

        // c) 4 档液态触感微音效分流
        if (soundMode === 'none') return;
        if (soundMode === 'sparkle' || sparkAttr) {
          this.audio.onSparkle?.();
        } else if (soundMode === 'toggle') {
          queueMicrotask(() => {
            const isOn = btn.classList.contains('active');
            this.audio.onToggle?.(isOn);
          });
        } else {
          this.audio.onTap?.();
        }
      },
      { passive: true }
    );
  }

  /** 扫描 DOM 树，注册所有滑移分组与液态滑块 */
  scan(scope: ParentNode = document.body): void {
    if (!scope) return;

    // 1. 滑移高亮囊分组（兼容 scope 自身）
    if (scope instanceof HTMLElement && scope.matches('[data-lg-group]')) {
      this.registerGroup(scope);
    }
    const groups = scope.querySelectorAll<HTMLElement>('[data-lg-group]');
    groups.forEach((group) => this.registerGroup(group));

    // 2. 液态流光滑块（兼容 scope 自身）
    if (scope instanceof HTMLInputElement && scope.matches(RANGE_SELECTOR)) {
      this.enhanceRange(scope);
    }
    const ranges = scope.querySelectorAll<HTMLInputElement>(RANGE_SELECTOR);
    ranges.forEach((input) => this.enhanceRange(input));
  }

  /** 校准指定区域内所有滑移囊与滑块（如面板展开/重置后调用） */
  syncScope(scope: ParentNode = document.body, instant = false): void {
    this.scan(scope);
    scope.querySelectorAll<HTMLElement>('[data-lg-group]').forEach((g) => this.syncGroup(g, instant));
    scope.querySelectorAll<HTMLInputElement>(RANGE_SELECTOR).forEach((r) => this.syncRange(r));
  }

  private registerGroup(group: HTMLElement): void {
    if (this.pillMap.has(group)) {
      this.scheduleGroupSync(group);
      return;
    }

    // 保证容器为定位上下文
    const pos = getComputedStyle(group).position;
    if (pos === 'static') {
      group.style.position = 'relative';
    }

    let pill = group.querySelector<HTMLSpanElement>(':scope > .lg-sliding-pill');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'lg-sliding-pill';
      pill.setAttribute('aria-hidden', 'true');
      const variant = group.dataset.lgPill || 'glass';
      pill.dataset.variant = variant;
      group.prepend(pill);
    }

    this.pillMap.set(group, {
      pill,
      lastRect: null,
      lastActive: null,
      initialized: false,
      anim: null,
    });
    this.trackedGroups.add(group);
    this.resizeObserver?.observe(group);
    this.syncGroup(group, true);
  }

  private scheduleGroupSync(group: HTMLElement): void {
    this.pendingSyncGroups.add(group);
    if (this.groupSyncRaf) return;
    this.groupSyncRaf = requestAnimationFrame(() => {
      this.groupSyncRaf = 0;
      const batch = Array.from(this.pendingSyncGroups);
      this.pendingSyncGroups.clear();
      for (const g of batch) {
        if (g.isConnected) this.syncGroup(g, false);
      }
    });
  }

  syncGroup(group: HTMLElement, instant = false): void {
    const state = this.pillMap.get(group);
    if (!state) {
      this.registerGroup(group);
      return;
    }

    const active = group.querySelector<HTMLElement>(
      ':scope > .active, :scope > [aria-selected="true"], :scope > [aria-pressed="true"].active'
    );

    // 容器不可见时先标记未就绪，等可见再瞬间贴合
    if (group.offsetWidth === 0 || group.offsetHeight === 0) {
      state.initialized = false;
      return;
    }

    if (!active) {
      state.pill.style.opacity = '0';
      state.pill.style.transform = state.lastRect
        ? `translate3d(${state.lastRect.x}px, ${state.lastRect.y}px, 0) scale(0.92)`
        : 'scale(0.92)';
      state.lastActive = null;
      return;
    }

    const targetRect = {
      x: active.offsetLeft,
      y: active.offsetTop,
      w: active.offsetWidth,
      h: active.offsetHeight,
    };

    if (targetRect.w === 0 || targetRect.h === 0) {
      state.initialized = false;
      return;
    }

    // 拷贝激活项的圆角，让胶囊/卡片完美吻合
    const br = getComputedStyle(active).borderRadius;
    if (br) state.pill.style.borderRadius = br;

    const prev = state.lastRect;
    const sameRect =
      prev &&
      Math.abs(prev.x - targetRect.x) < 0.5 &&
      Math.abs(prev.y - targetRect.y) < 0.5 &&
      Math.abs(prev.w - targetRect.w) < 0.5 &&
      Math.abs(prev.h - targetRect.h) < 0.5;

    if (sameRect && state.initialized) {
      state.pill.style.opacity = '1';
      state.lastActive = active;
      return;
    }

    // 取消上一次飞行动画，无缝衔接连续快切
    if (state.anim) {
      try {
        state.anim.cancel();
      } catch {
        // ignore
      }
      state.anim = null;
    }

    const shouldAnimate = !instant && !this.reducedMotion && state.initialized && prev !== null;

    if (!shouldAnimate) {
      state.pill.style.opacity = '1';
      state.pill.style.width = `${targetRect.w}px`;
      state.pill.style.height = `${targetRect.h}px`;
      state.pill.style.transform = `translate3d(${targetRect.x}px, ${targetRect.y}px, 0)`;
    } else {
      const dx = targetRect.x - prev.x;
      const dy = targetRect.y - prev.y;
      const dist = Math.hypot(dx, dy);
      const horizontalBias = Math.abs(dx) >= Math.abs(dy);

      // Telegram 纸飞机级流体果冻形变：飞行中段沿运动轴优雅拉伸，落位微微欠阻尼回弹
      const stretchMain = dist > 20 ? 1.055 : 1.028;
      const squishCross = dist > 20 ? 0.948 : 0.975;
      const midSx = horizontalBias ? stretchMain : squishCross;
      const midSy = horizontalBias ? squishCross : stretchMain;

      const overX = targetRect.x + Math.max(-4.5, Math.min(4.5, dx * 0.045));
      const overY = targetRect.y + Math.max(-4.5, Math.min(4.5, dy * 0.045));
      const midX = prev.x + dx * 0.56;
      const midY = prev.y + dy * 0.56;
      const midW = prev.w + (targetRect.w - prev.w) * 0.62;
      const midH = prev.h + (targetRect.h - prev.h) * 0.62;

      state.pill.style.opacity = '1';
      state.pill.style.width = `${targetRect.w}px`;
      state.pill.style.height = `${targetRect.h}px`;
      state.pill.style.transform = `translate3d(${targetRect.x}px, ${targetRect.y}px, 0)`;

      const duration = Math.min(460, Math.max(300, 260 + dist * 0.42));
      state.anim = state.pill.animate(
        [
          {
            transform: `translate3d(${prev.x}px, ${prev.y}px, 0) scale(1, 1)`,
            width: `${prev.w}px`,
            height: `${prev.h}px`,
          },
          {
            transform: `translate3d(${midX}px, ${midY}px, 0) scale(${midSx}, ${midSy})`,
            width: `${midW}px`,
            height: `${midH}px`,
            offset: 0.44,
          },
          {
            transform: `translate3d(${overX}px, ${overY}px, 0) scale(0.99, 1.012)`,
            width: `${targetRect.w}px`,
            height: `${targetRect.h}px`,
            offset: 0.78,
          },
          {
            transform: `translate3d(${targetRect.x}px, ${targetRect.y}px, 0) scale(1, 1)`,
            width: `${targetRect.w}px`,
            height: `${targetRect.h}px`,
          },
        ],
        {
          duration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'none',
        }
      );
      state.anim.onfinish = () => {
        state.anim = null;
      };
    }

    state.lastRect = targetRect;
    state.lastActive = active;
    state.initialized = true;
  }

  /** 为自定义滑块注入实时进度填充、悬浮数值气泡与刻度拟音 */
  private enhanceRange(input: HTMLInputElement): void {
    if (this.trackedRanges.has(input)) {
      this.syncRange(input);
      return;
    }
    this.trackedRanges.add(input);
    input.classList.add('lg-range');

    // 自动用 .lg-range-shell 包裹（若外部尚未包裹）以承载悬浮数值气泡
    let shell = input.closest<HTMLElement>('.lg-range-shell');
    if (!shell && input.parentElement) {
      shell = document.createElement('div');
      shell.className = 'lg-range-shell';
      input.parentElement.insertBefore(shell, input);
      shell.appendChild(input);
    }

    let bubble = shell?.querySelector<HTMLSpanElement>('.lg-range-bubble') ?? null;
    if (shell && !bubble) {
      bubble = document.createElement('span');
      bubble.className = 'lg-range-bubble';
      bubble.setAttribute('aria-hidden', 'true');
      shell.appendChild(bubble);
    }

    const startDrag = () => {
      shell?.classList.add('is-dragging');
      this.syncRange(input);
    };
    const endDrag = () => {
      shell?.classList.remove('is-dragging');
    };

    input.addEventListener('pointerdown', startDrag, { passive: true });
    input.addEventListener('pointerup', endDrag, { passive: true });
    input.addEventListener('pointercancel', endDrag, { passive: true });
    input.addEventListener('blur', endDrag, { passive: true });

    input.addEventListener('input', () => {
      const norm = this.syncRange(input);
      this.audio.onSliderTick?.(norm);
    });

    this.syncRange(input);
  }

  syncRange(input: HTMLInputElement): number {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const val = Number(input.value || 0);
    const norm = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
    const pct = norm * 100;
    input.style.setProperty('--lg-pct', `${pct.toFixed(2)}%`);

    const shell = input.closest<HTMLElement>('.lg-range-shell');
    if (shell) {
      shell.style.setProperty('--lg-pct', `${pct.toFixed(2)}%`);
      const bubble = shell.querySelector<HTMLSpanElement>('.lg-range-bubble');
      if (bubble) {
        const fmt = input.dataset.lgFormat;
        if (fmt === 'snow') {
          bubble.textContent = val < 0.7 ? '微雪' : val < 1.35 ? '经典' : '大雪';
        } else if (fmt === 'percent' || max >= 100) {
          bubble.textContent = `${Math.round(val)}%`;
        } else {
          bubble.textContent = `${val}`;
        }
      }
    }
    return norm;
  }

  /** 触发按钮内部 SVG 图标专属弹性关键帧动效 */
  triggerIconAnim(btn: HTMLElement, animName: string): void {
    const icon = btn.querySelector<HTMLElement>('svg, .stamp-icon, .train-action-icon') ?? btn;
    const cls = `lg-anim-${animName}`;
    icon.classList.remove('lg-anim-pop', 'lg-anim-bell', 'lg-anim-spin', 'lg-anim-wave', 'lg-anim-pulse');
    void icon.offsetWidth;
    icon.classList.add(cls);
    window.setTimeout(() => {
      icon.classList.remove(cls);
    }, 560);
  }

  /** 在指定 DOM 元素中心触发星芒微粒子爆发（自动防空与隐身跳过） */
  spawnSparkAtElement(
    el: Element | null | undefined,
    palette: SparkPalette = 'gold',
    count = 8
  ): void {
    if (!el || this.reducedMotion) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, palette, count);
  }

  /** Twitter / X 风格精致香槟金星芒微粒子爆发（零重排，纯 GPU 合成层） */
  spawnSparkBurst(x: number, y: number, palette: SparkPalette = 'gold', count = 8): void {
    if (this.reducedMotion) return;
    this.ensureFxLayer();
    if (!this.fxLayer) return;

    const colors = SPARK_COLORS[palette] ?? SPARK_COLORS.gold;
    const host = document.createElement('div');
    host.className = 'lg-spark-burst';
    host.style.left = `${x}px`;
    host.style.top = `${y}px`;

    // 1. 中心细折射光环
    const ring = document.createElement('span');
    ring.className = 'lg-spark-ring';
    ring.style.borderColor = colors[1];
    host.appendChild(ring);

    ring.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.28)', opacity: 0.92 },
        { transform: 'translate(-50%, -50%) scale(1.65)', opacity: 0 },
      ],
      { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
    );

    // 2. 交错星芒与琉璃光珠
    const baseOffset = Math.random() * Math.PI * 0.35;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      const isDiamond = i % 2 === 0;
      p.className = isDiamond ? 'lg-spark-star' : 'lg-spark-dot';
      const color = colors[i % colors.length];
      p.style.background = color;
      p.style.boxShadow = `0 0 8px ${color}`;

      const angle = baseOffset + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
      const dist = (isDiamond ? 22 : 16) + Math.random() * 14;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist;
      const rot = Math.round((Math.random() - 0.5) * 140);
      const startScale = isDiamond ? 0.5 : 0.65;
      const peakScale = isDiamond ? 1.15 : 0.95;

      host.appendChild(p);
      p.animate(
        [
          { transform: `translate(-50%, -50%) translate3d(0,0,0) scale(${startScale}) rotate(0deg)`, opacity: 1 },
          {
            transform: `translate(-50%, -50%) translate3d(${(tx * 0.68).toFixed(1)}px, ${(ty * 0.68).toFixed(1)}px, 0) scale(${peakScale}) rotate(${Math.round(rot * 0.5)}deg)`,
            opacity: 0.95,
            offset: 0.42,
          },
          {
            transform: `translate(-50%, -50%) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(0.08) rotate(${rot}deg)`,
            opacity: 0,
          },
        ],
        {
          duration: 380 + Math.random() * 110,
          delay: isDiamond ? 0 : 28,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'forwards',
        }
      );
    }

    this.fxLayer.appendChild(host);
    window.setTimeout(() => {
      host.remove();
    }, 540);
  }
}

export const uiMotion = new UiMotionEngine();
