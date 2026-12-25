import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import type { SpaceId } from '../types';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export type RitualStepId = 'hearth' | 'radio' | 'train' | 'piano' | 'postcard';

interface RitualStepDef {
  id: RitualStepId;
  order: string;
  title: string;
  desc: string;
  presetId: string;
  actionLabel: string;
  icon: string;
}

const RITUAL_STEPS: RitualStepDef[] = [
  {
    id: 'hearth',
    order: 'I',
    title: '添柴旺炉火',
    desc: '轻点中央雕花壁炉添入松木，让炉火温暖整间客厅',
    presetId: 'hearthCat',
    actionLabel: '前往壁炉',
    icon: UI_ICONS.flame,
  },
  {
    id: 'radio',
    order: 'II',
    title: '调频老收音机',
    desc: '旋动左角 1956 真空管收音机（或开启冬夜声景）',
    presetId: 'readingCorner',
    actionLabel: '前往边几',
    icon: UI_ICONS.soundOn,
  },
  {
    id: 'train',
    order: 'III',
    title: '唤醒蒸汽小火车',
    desc: '点击树下迷你蒸汽小火车，鸣笛绕行冷杉圣诞树',
    presetId: 'treeTrain',
    actionLabel: '前往树下',
    icon: UI_ICONS.train,
  },
  {
    id: 'piano',
    order: 'IV',
    title: '奏响钢琴乐音',
    desc: '在复古立式钢琴前弹响 3 个琴键或完成一首圣诞曲',
    presetId: 'pianoCorner',
    actionLabel: '前往琴角',
    icon: UI_ICONS.piano,
  },
  {
    id: 'postcard',
    order: 'V',
    title: '寄出 1956 明信片',
    desc: '按快门定格此刻客厅光影，印制专属复古明信片',
    presetId: 'livingOverview',
    actionLabel: '立即拍照',
    icon: UI_ICONS.polaroid,
  },
];

const STORAGE_KEY = 'xmas1956_eve_ritual_v1';

export interface ChristmasEveRitualCallbacks {
  onFocusPreset: (presetId: string) => void;
  onOpenPostcardStudio: () => void;
  onAllCompleted: (allDone: boolean, justFinished: boolean) => void;
  onReplayMiracle: () => void;
  onToast: (msg: string) => void;
  onExpandChange?: (open: boolean) => void;
}

export class ChristmasEveRitual {
  private audio: ChristmasAudioEngine;
  private callbacks: ChristmasEveRitualCallbacks;

  private rootEl!: HTMLDivElement;
  private pillBtn!: HTMLButtonElement;
  private pillCountEl!: HTMLElement;
  private cardEl!: HTMLDivElement;
  private sealEl!: HTMLElement;
  private listEl!: HTMLDivElement;
  private footerEl!: HTMLDivElement;

  private completed = new Set<RitualStepId>();
  private pianoNoteCount = 0;
  private expanded = false;
  private visible = false;
  private uiHidden = false;
  private celebrationTriggered = false;

  constructor(audio: ChristmasAudioEngine, callbacks: ChristmasEveRitualCallbacks) {
    this.audio = audio;
    this.callbacks = callbacks;
    this.loadProgress();
    this.buildDom();
    this.bindEvents();
    this.render();
    if (this.isAllCompleted()) {
      this.celebrationTriggered = true;
      this.callbacks.onAllCompleted(true, false);
    }
  }

  private loadProgress(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = new Set<string>(RITUAL_STEPS.map((s) => s.id));
        for (const item of parsed) {
          if (typeof item === 'string' && valid.has(item)) {
            this.completed.add(item as RitualStepId);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveProgress(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.completed)));
    } catch {
      // ignore storage errors
    }
  }

  private buildDom(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'eve-ritual-widget';
    this.rootEl.className = 'eve-ritual-widget hidden';
    this.rootEl.innerHTML = `
      <button type="button" id="ritual-pill-btn" class="ritual-pill-btn" aria-expanded="false" aria-controls="ritual-card" data-lg-icon-anim="pulse">
        <span class="ritual-pill-dot" aria-hidden="true"></span>
        <span class="ritual-pill-icon" aria-hidden="true">${UI_ICONS.candleWish}</span>
        <span class="ritual-pill-label">平安夜仪式</span>
        <span id="ritual-pill-count" class="ritual-pill-count">0/5</span>
        <span class="ritual-pill-chevron" aria-hidden="true">${UI_ICONS.menuChevron}</span>
      </button>

      <section id="ritual-card" class="ritual-card lg-surface collapsed" aria-label="1956 平安夜准备仪式">
        <div class="ritual-card-head">
          <div class="ritual-head-title-wrap">
            <p class="ritual-eyebrow">ELM STREET · EVE RITUAL</p>
            <h3 class="ritual-title">平安夜准备仪式</h3>
          </div>
          <div class="ritual-head-right">
            <span id="ritual-seal" class="wax-count-seal">0/5</span>
            <button type="button" id="ritual-close-btn" class="ritual-close-btn" aria-label="收起仪式清单">
              ${UI_ICONS.close}
            </button>
          </div>
        </div>

        <p class="ritual-lead">按部就班点亮 5 件冬夜温馨小事，唤醒 1956 平安夜金色飘雪与金箔火漆明信片章。</p>

        <div id="ritual-step-list" class="ritual-step-list"></div>

        <div id="ritual-footer" class="ritual-footer"></div>
      </section>
    `;

    document.body.appendChild(this.rootEl);

    this.pillBtn = this.rootEl.querySelector('#ritual-pill-btn') as HTMLButtonElement;
    this.pillCountEl = this.rootEl.querySelector('#ritual-pill-count') as HTMLElement;
    this.cardEl = this.rootEl.querySelector('#ritual-card') as HTMLDivElement;
    this.sealEl = this.rootEl.querySelector('#ritual-seal') as HTMLElement;
    this.listEl = this.rootEl.querySelector('#ritual-step-list') as HTMLDivElement;
    this.footerEl = this.rootEl.querySelector('#ritual-footer') as HTMLDivElement;
  }

  private bindEvents(): void {
    this.pillBtn.addEventListener('click', () => this.setExpanded(!this.expanded));
    this.rootEl.querySelector('#ritual-close-btn')!.addEventListener('click', () => this.setExpanded(false));
  }

  setActiveSpace(space: SpaceId): void {
    this.visible = space === 'interior';
    if (!this.visible) {
      this.setExpanded(false);
    }
    this.syncVisibility();
  }

  setUiHidden(hidden: boolean): void {
    this.uiHidden = hidden;
    if (hidden) this.setExpanded(false);
    this.syncVisibility();
  }

  private syncVisibility(): void {
    const show = this.visible && !this.uiHidden;
    this.rootEl.classList.toggle('hidden', !show);
  }

  setExpanded(open: boolean): void {
    const prev = this.expanded;
    this.expanded = open;
    this.cardEl.classList.toggle('collapsed', !open);
    this.pillBtn.classList.toggle('open', open);
    this.pillBtn.setAttribute('aria-expanded', String(open));
    if (prev !== open) {
      this.callbacks.onExpandChange?.(open);
    }
  }

  isAllCompleted(): boolean {
    return this.completed.size >= RITUAL_STEPS.length;
  }

  /** Called when InteriorSpace discovers eggs — maps fireplace/radio/train directly */
  syncFromInteriorEggs(discoveredIds: string[]): void {
    if (discoveredIds.includes('fireplace')) this.completeStep('hearth');
    if (discoveredIds.includes('radio')) this.completeStep('radio');
    if (discoveredIds.includes('train')) this.completeStep('train');
  }

  /** Called when a piano key is pressed in PianoMiniGame */
  recordPianoNote(): void {
    if (this.completed.has('piano')) return;
    this.pianoNoteCount++;
    if (this.pianoNoteCount >= 3) {
      this.completeStep('piano');
    }
  }

  /** Mark a specific ritual step completed */
  completeStep(id: RitualStepId): void {
    if (this.completed.has(id)) return;
    this.completed.add(id);
    this.saveProgress();
    this.render();

    const step = RITUAL_STEPS.find((s) => s.id === id);
    const doneCount = this.completed.size;
    const total = RITUAL_STEPS.length;

    if (doneCount >= total && !this.celebrationTriggered) {
      this.celebrationTriggered = true;
      this.callbacks.onAllCompleted(true, true);
      if (this.visible && !this.uiHidden) {
        const rect = this.pillBtn.getBoundingClientRect();
        if (rect.width > 0) {
          uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 12);
        }
      }
      this.callbacks.onToast('平安夜准备仪式全部达成！金色飘雪奇迹已降临，明信片解锁「金箔火漆纪念章」');
    } else if (step) {
      this.audio.playSparkleChime();
      if (this.visible && !this.uiHidden) {
        const rect = this.pillBtn.getBoundingClientRect();
        if (rect.width > 0) {
          uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 8);
        }
      }
      this.callbacks.onToast(`平安夜仪式进度 (${doneCount}/${total})：已完成「${step.title}」`);
    }
  }

  reset(silent = false): void {
    this.completed.clear();
    this.pianoNoteCount = 0;
    this.celebrationTriggered = false;
    this.saveProgress();
    this.render();
    this.callbacks.onAllCompleted(false, false);
    if (!silent) {
      this.callbacks.onToast('已重置 1956 平安夜准备仪式，重新开启冬夜旅程吧！');
    }
  }

  private render(): void {
    const doneCount = this.completed.size;
    const total = RITUAL_STEPS.length;
    const allDone = doneCount >= total;

    this.pillCountEl.textContent = allDone ? '已达成' : `${doneCount}/${total}`;
    this.pillBtn.classList.toggle('completed', allDone);
    this.sealEl.textContent = `${doneCount}/${total}`;
    this.sealEl.classList.toggle('complete', allDone);

    // Find first incomplete step to highlight as "current"
    const nextStepId = RITUAL_STEPS.find((s) => !this.completed.has(s.id))?.id ?? null;

    this.listEl.innerHTML = RITUAL_STEPS.map((s) => {
      const done = this.completed.has(s.id);
      const isCurrent = s.id === nextStepId;
      return `
        <div class="ritual-step ${done ? 'done' : ''} ${isCurrent ? 'current' : ''}">
          <span class="ritual-step-badge" aria-hidden="true">${done ? UI_ICONS.check : s.icon}</span>
          <div class="ritual-step-body">
            <div class="ritual-step-top">
              <span class="ritual-step-name"><span class="ritual-step-roman">${s.order}</span>${s.title}</span>
              ${
                !done
                  ? `<button type="button" class="ritual-go-btn" data-ritual-go="${s.id}" data-lg-spark="gold">${s.actionLabel}</button>`
                  : `<span class="ritual-done-tag">${UI_ICONS.check}<span>已点亮</span></span>`
              }
            </div>
            <p class="ritual-step-desc">${s.desc}</p>
          </div>
        </div>
      `;
    }).join('');

    this.listEl.querySelectorAll<HTMLButtonElement>('[data-ritual-go]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.ritualGo as RitualStepId;
        const step = RITUAL_STEPS.find((x) => x.id === id);
        if (!step) return;
        this.setExpanded(false);
        if (id === 'postcard') {
          this.callbacks.onOpenPostcardStudio();
        } else {
          this.callbacks.onFocusPreset(step.presetId);
          this.callbacks.onToast(`仪式指引：${step.desc}`);
        }
      });
    });

    if (allDone) {
      this.footerEl.innerHTML = `
        <div class="ritual-complete-banner">
          <div class="ritual-medal-title">${UI_ICONS.sparkle}<span>1956 平安夜守护者</span></div>
          <p class="ritual-medal-sub">所有仪式均已就绪，明信片已自动升级金箔火漆章。</p>
          <div class="ritual-complete-actions">
            <button type="button" id="ritual-replay-btn" class="ritual-action-btn primary" data-lg-spark="gold">重映飘雪奇迹</button>
            <button type="button" id="ritual-photo-btn" class="ritual-action-btn" data-lg-spark="gold">拍金箔明信片</button>
            <button type="button" id="ritual-reset-btn" class="ritual-action-btn subtle" aria-label="重置仪式">重置</button>
          </div>
        </div>
      `;
      this.footerEl.querySelector('#ritual-replay-btn')!.addEventListener('click', () => {
        this.setExpanded(false);
        this.callbacks.onReplayMiracle();
      });
      this.footerEl.querySelector('#ritual-photo-btn')!.addEventListener('click', () => {
        this.setExpanded(false);
        this.callbacks.onOpenPostcardStudio();
      });
      this.footerEl.querySelector('#ritual-reset-btn')!.addEventListener('click', () => this.reset());
    } else {
      const remain = Math.max(0, total - doneCount);
      this.footerEl.innerHTML = `
        <div class="ritual-progress-meta">
          <span>冬夜进度 · ${doneCount}/${total}</span>
          <span>还差 ${remain} 项唤醒金色飘雪</span>
        </div>
        <div class="ritual-progress-bar">
          <div class="ritual-progress-fill" style="width:${(doneCount / total) * 100}%"></div>
        </div>
      `;
    }
  }

  dispose(): void {
    this.rootEl.remove();
  }
}
