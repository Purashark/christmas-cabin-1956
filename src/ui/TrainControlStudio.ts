import type {
  TrainCameraView,
  TrainControlState,
  TrainSmokeStyle,
  TrainThrottle,
} from '../scene/interior/buildInteriorToys';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export interface TrainControlStudioCallbacks {
  getState: () => TrainControlState;
  isRiding: () => boolean;
  onSetThrottle: (throttle: TrainThrottle) => TrainControlState;
  onSetHeadlight: (on: boolean) => TrainControlState;
  onSetSmokeStyle: (style: TrainSmokeStyle) => TrainControlState;
  onSetCameraView: (view: TrainCameraView) => TrainControlState;
  onSetRiding: (riding: boolean) => boolean;
  onFocusTreeTrain: () => void;
  onBlowWhistle: () => void;
  onRingBell: () => void;
  onReleaseSteam: () => void;
  onEmergencyStop: () => TrainControlState;
  onOpenChange?: (open: boolean) => void;
  onOpenPostcard?: () => void;
  onToast?: (msg: string) => void;
}

const THROTTLE_OPTIONS: Array<{ value: TrainThrottle; label: string; mph: number; short: string }> = [
  { value: -2, label: '倒车快速', mph: 21, short: '倒快' },
  { value: -1, label: '倒车慢行', mph: 9, short: '倒慢' },
  { value: 0, label: '停靠待命', mph: 0, short: '停靠' },
  { value: 1, label: '慢速巡游', mph: 10, short: '巡航' },
  { value: 2, label: '圣诞特快', mph: 24, short: '特快' },
  { value: 3, label: '极速蒸汽', mph: 36, short: '极速' },
];

const SMOKE_OPTIONS: Array<{ id: TrainSmokeStyle; label: string; dot: string }> = [
  { id: 'classic', label: '经典白烟', dot: 'linear-gradient(135deg, #f8f2e8, #cfc7ba)' },
  { id: 'gold-sparkle', label: '星尘金烟', dot: 'linear-gradient(135deg, #ffe79e, #d89b3c)' },
  { id: 'aurora-mist', label: '极光幻烟', dot: 'linear-gradient(135deg, #8df0c8, #ec9ad2)' },
];

const VIEW_OPTIONS: Array<{ id: 'free' | TrainCameraView; label: string; sub: string }> = [
  { id: 'free', label: '自由遥控', sub: '客厅自由视角' },
  { id: 'chase', label: '低位跟车', sub: '三节车厢全景' },
  { id: 'cab', label: '司炉视角', sub: '车头第一人称' },
  { id: 'orbit', label: '树畔俯瞰', sub: '圣诞沙盘环视' },
];

export class TrainControlStudio {
  private host: HTMLElement;
  private cb: TrainControlStudioCallbacks;
  private panelEl: HTMLElement;
  private openState = false;
  private keyHandler: (e: KeyboardEvent) => void;

  constructor(host: HTMLElement, callbacks: TrainControlStudioCallbacks) {
    this.host = host;
    this.cb = callbacks;

    this.panelEl = document.createElement('aside');
    this.panelEl.id = 'train-control-studio-panel';
    this.panelEl.className = 'atmos-panel train-panel collapsed';
    this.panelEl.setAttribute('aria-label', '1956 蒸汽小火车深度控制台');
    this.panelEl.innerHTML = this.renderHtml();
    this.host.appendChild(this.panelEl);

    this.bindEvents();
    this.syncUI();

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.openState) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }
      if (e.key === '[' || e.key === '-') {
        e.preventDefault();
        e.stopPropagation();
        const cur = this.cb.getState().throttle;
        const next = Math.max(-2, cur - 1) as TrainThrottle;
        this.cb.onSetThrottle(next);
        this.syncUI();
      } else if (e.key === ']' || e.key === '=') {
        e.preventDefault();
        e.stopPropagation();
        const cur = this.cb.getState().throttle;
        const next = Math.min(3, cur + 1) as TrainThrottle;
        this.cb.onSetThrottle(next);
        this.syncUI();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        e.stopPropagation();
        this.cb.onRingBell();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        e.stopPropagation();
        this.cycleCameraView();
      }
    };
    window.addEventListener('keydown', this.keyHandler, true);
  }

  private renderHtml(): string {
    const throttleBtns = THROTTLE_OPTIONS.map(
      (opt) => `
      <button type="button" class="train-throttle-btn" data-throttle="${opt.value}" title="${opt.label}">
        <span>${opt.short}</span>
      </button>`
    ).join('');

    const smokeBtns = SMOKE_OPTIONS.map(
      (opt) => `
      <button type="button" class="atmos-aurora-btn train-smoke-btn" data-smoke="${opt.id}">
        <span class="atmos-aurora-dot" style="background:${opt.dot}"></span>
        <span>${opt.label}</span>
      </button>`
    ).join('');

    const viewBtns = VIEW_OPTIONS.map(
      (v) => `
      <button type="button" class="atmos-preset-btn train-view-btn" data-view="${v.id}">
        <span class="atmos-preset-name">${v.label}</span>
        <span class="atmos-preset-desc">${v.sub}</span>
      </button>`
    ).join('');

    return `
      <div class="atmos-header">
        <div>
          <p class="atmos-eyebrow">1956 · LIONEL DISPATCH</p>
          <h3 class="atmos-title">蒸汽小火车控制台</h3>
        </div>
        <div class="atmos-header-actions">
          <button type="button" id="btn-train-focus" class="atmos-mini-btn" data-lg-icon-anim="pulse" title="推镜对准树下铁轨">
            ${UI_ICONS.target}<span>对准铁轨</span>
          </button>
          <button type="button" id="btn-train-close" class="atmos-close-btn" aria-label="收起小火车控制台">${UI_ICONS.close}</button>
        </div>
      </div>

      <div class="atmos-body">
        <section class="train-gauge-strip" aria-label="蒸汽机车仪表">
          <div class="train-gauge-cell">
            <span class="train-gauge-label">运行状态</span>
            <strong id="train-gauge-status" class="train-gauge-val">巡航中</strong>
          </div>
          <div class="train-gauge-cell">
            <span class="train-gauge-label">换算时速</span>
            <strong id="train-gauge-speed" class="train-gauge-val">10 MPH</strong>
          </div>
          <div class="train-gauge-cell">
            <span class="train-gauge-label">绕树圈数</span>
            <strong id="train-gauge-laps" class="train-gauge-val">0 圈</strong>
          </div>
        </section>

        <section class="atmos-section">
          <div class="atmos-section-head">
            <span>黄铜节气门 · 6 档调速</span>
            <button type="button" id="btn-train-estop" class="train-estop-btn" data-lg-spark="crimson" data-lg-icon-anim="wave" title="汽缸泄压紧急制动">
              ${UI_ICONS.estop}<span>紧急制动</span>
            </button>
          </div>
          <div class="train-throttle-grid" data-lg-group data-lg-pill="gold">${throttleBtns}</div>
          <p class="train-shortcut-hint">快捷键：<code>[</code> / <code>]</code> 调速 · <code>B</code> 摇铜铃 · <code>V</code> 切机位</p>
        </section>

        <section class="atmos-section">
          <div class="atmos-section-head">
            <span>机车物理机关</span>
          </div>
          <div class="train-action-grid">
            <button type="button" id="btn-train-whistle" class="train-action-btn" data-lg-spark="gold" data-lg-icon-anim="wave" data-lg-sound="none">
              <span class="train-action-icon">${UI_ICONS.whistle}</span>
              <span>拉响汽笛</span>
            </button>
            <button type="button" id="btn-train-bell" class="train-action-btn" data-lg-spark="gold" data-lg-icon-anim="bell" data-lg-sound="none">
              <span class="train-action-icon">${UI_ICONS.bell}</span>
              <span>摇响铜铃</span>
            </button>
            <button type="button" id="btn-train-steam" class="train-action-btn" data-lg-spark="ice" data-lg-icon-anim="wave" data-lg-sound="none">
              <span class="train-action-icon">${UI_ICONS.steam}</span>
              <span>汽缸泄压</span>
            </button>
          </div>
        </section>

        <section class="atmos-section">
          <div class="atmos-section-head">
            <span>驾乘与观景机位</span>
          </div>
          <div class="atmos-preset-grid" data-lg-group data-lg-pill="crimson">${viewBtns}</div>
        </section>

        <section class="atmos-section">
          <div class="atmos-section-head">
            <span>车灯与烟囱蒸汽</span>
            <button type="button" id="btn-train-headlight" class="lg-switch active" role="switch" aria-checked="true" aria-label="切换蒸汽机车前照灯">
              <span class="lg-switch-icon">${UI_ICONS.headlight}</span>
              <span id="train-headlight-label" class="lg-switch-label">前照灯 · 开</span>
              <span class="lg-switch-track" aria-hidden="true"><span class="lg-switch-knob"></span></span>
            </button>
          </div>
          <div class="train-smoke-grid" data-lg-group data-lg-pill="gold">${smokeBtns}</div>
        </section>
      </div>

      <div class="atmos-footer">
        <button type="button" id="btn-train-postcard" class="atmos-postcard-btn" data-lg-spark="gold" data-lg-icon-anim="pop">
          ${UI_ICONS.camera}<span>定格此刻 · 拍张 1956 火车明信片</span>
        </button>
      </div>
    `;
  }

  private bindEvents(): void {
    this.panelEl.querySelector('#btn-train-close')!.addEventListener('click', () => {
      this.close();
    });

    this.panelEl.querySelector('#btn-train-focus')!.addEventListener('click', () => {
      if (this.cb.isRiding()) {
        this.cb.onSetRiding(false);
      }
      this.cb.onFocusTreeTrain();
      this.syncUI();
    });

    this.panelEl.querySelector('#btn-train-estop')!.addEventListener('click', () => {
      this.cb.onEmergencyStop();
      this.syncUI();
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-throttle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.throttle) as TrainThrottle;
        this.cb.onSetThrottle(val);
        this.syncUI();
      });
    });

    this.panelEl.querySelector('#btn-train-whistle')!.addEventListener('click', () => {
      this.cb.onBlowWhistle();
      this.cb.onToast?.('呜——呜！双音蒸汽汽笛鸣响，滚滚蒸汽直冲圣诞树梢！');
    });

    this.panelEl.querySelector('#btn-train-bell')!.addEventListener('click', () => {
      this.cb.onRingBell();
      this.cb.onToast?.('当——当！4-4-0 黄铜进站铃清脆敲响！');
    });

    this.panelEl.querySelector('#btn-train-steam')!.addEventListener('click', () => {
      this.cb.onReleaseSteam();
      this.cb.onToast?.('嘶——车头双侧汽缸同步泄压喷汽！');
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.view as 'free' | TrainCameraView;
        if (id === 'free') {
          this.cb.onSetRiding(false);
        } else {
          this.cb.onSetCameraView(id);
          if (!this.cb.isRiding()) {
            this.cb.onSetRiding(true);
          } else {
            const labelMap: Record<TrainCameraView, string> = {
              chase: '已切至「低位跟车」三节车厢全景机位',
              cab: '已切至「司炉第一视角」，感受贴轨驰骋！',
              orbit: '已切至「树畔俯瞰」圣诞沙盘环视机位',
            };
            this.cb.onToast?.(labelMap[id]);
          }
        }
        this.syncUI();
      });
    });

    this.panelEl.querySelector('#btn-train-headlight')!.addEventListener('click', () => {
      const cur = this.cb.getState().headlightOn;
      this.cb.onSetHeadlight(!cur);
      this.syncUI();
    });

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-smoke]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const style = btn.dataset.smoke as TrainSmokeStyle;
        this.cb.onSetSmokeStyle(style);
        this.syncUI();
      });
    });

    this.panelEl.querySelector('#btn-train-postcard')!.addEventListener('click', () => {
      this.close();
      this.cb.onOpenPostcard?.();
    });
  }

  private cycleCameraView(): void {
    const order: Array<'free' | TrainCameraView> = ['free', 'chase', 'cab', 'orbit'];
    const cur: 'free' | TrainCameraView = this.cb.isRiding() ? this.cb.getState().cameraView : 'free';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if (next === 'free') {
      this.cb.onSetRiding(false);
    } else {
      this.cb.onSetCameraView(next);
      if (!this.cb.isRiding()) this.cb.onSetRiding(true);
    }
    this.syncUI();
  }

  syncUI(): void {
    const st = this.cb.getState();
    const riding = this.cb.isRiding();
    const meta = THROTTLE_OPTIONS.find((o) => o.value === st.throttle) ?? THROTTLE_OPTIONS[2];

    const statusEl = this.panelEl.querySelector<HTMLElement>('#train-gauge-status');
    const speedEl = this.panelEl.querySelector<HTMLElement>('#train-gauge-speed');
    const lapsEl = this.panelEl.querySelector<HTMLElement>('#train-gauge-laps');

    if (statusEl) {
      statusEl.textContent = meta.label;
      statusEl.dataset.dir = st.throttle < 0 ? 'rev' : st.throttle === 0 ? 'stop' : 'fwd';
    }
    if (speedEl) {
      speedEl.textContent = st.throttle < 0 ? `-${meta.mph} MPH` : `${meta.mph} MPH`;
    }
    if (lapsEl) {
      lapsEl.textContent = `${st.laps} 圈`;
    }

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-throttle]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.throttle) === st.throttle);
    });

    const activeView: 'free' | TrainCameraView = riding ? st.cameraView : 'free';
    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === activeView);
    });

    const hlBtn = this.panelEl.querySelector<HTMLButtonElement>('#btn-train-headlight');
    if (hlBtn) {
      hlBtn.classList.toggle('active', st.headlightOn);
      hlBtn.setAttribute('aria-checked', String(st.headlightOn));
      const labelEl = hlBtn.querySelector<HTMLElement>('#train-headlight-label');
      if (labelEl) {
        labelEl.textContent = st.headlightOn ? '前照灯 · 开' : '前照灯 · 关';
      }
    }

    this.panelEl.querySelectorAll<HTMLButtonElement>('[data-smoke]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.smoke === st.smokeStyle);
    });

    uiMotion.syncScope(this.panelEl, !this.openState);
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(): void {
    if (this.openState) return;
    this.openState = true;
    this.syncUI();
    this.panelEl.classList.remove('collapsed');
    requestAnimationFrame(() => uiMotion.syncScope(this.panelEl, true));
    this.cb.onOpenChange?.(true);
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.panelEl.classList.add('collapsed');
    this.cb.onOpenChange?.(false);
  }

  toggle(): boolean {
    if (this.openState) {
      this.close();
    } else {
      this.open();
    }
    return this.openState;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler, true);
    this.panelEl.remove();
  }
}
