import type { QualityConfig, SpaceController, SpaceId } from '../types';
import type { PostProcessingPipeline } from './PostProcessing';

export type SpaceTransitionStyle = 'default' | 'warm-flash' | 'door-entry';

export interface SpaceTransitionOptions {
  warmFlash?: boolean;
  style?: SpaceTransitionStyle;
  fadeMs?: number;
  revealMs?: number;
  minHoldMs?: number;
  waitIfBusy?: boolean;
  beforeReveal?: () => Promise<void>;
  onCovered?: () => void;
  onRevealStart?: () => void;
}

const DOOR_ENTRY_INTERTITLES = [
  {
    eyebrow: 'ELM STREET · 1956',
    title: '雪白小萨听见门铃，咧着笑脸跑来开门啦',
    subtitle: '屋里壁炉火光正暖，棉花糖热可可刚好冒出甜香',
  },
  {
    eyebrow: 'CHRISTMAS EVE · 1956',
    title: '抖落肩头的小雪花，快进屋里暖暖手',
    subtitle: '微笑天使摇着蓬松大尾巴，在暖黄门廊等你回家',
  },
  {
    eyebrow: 'WINTER SANCTUARY · 1956',
    title: '烤姜饼与肉桂香，顺着门缝溜出来接你啦',
    subtitle: '黑胶唱片轻轻转着，小萨摩耶正守在壁炉边打盹',
  },
  {
    eyebrow: 'DECEMBER 24 · 1956',
    title: '外头雪夜好凉呀，快进客厅烤烤火',
    subtitle: '满室松木暖光与圣诞彩灯，平安夜刚好开场',
  },
] as const;

export class SpaceManager {
  private spaces = new Map<SpaceId, SpaceController>();
  private activeId: SpaceId = 'exterior';
  private transitioning = false;
  private activeTransitionPromise: Promise<void> | null = null;
  private doorEntryCount = 0;
  private post: PostProcessingPipeline;
  private curtainEl: HTMLElement;
  private onSpaceChanged: (id: SpaceId) => void;

  constructor(
    post: PostProcessingPipeline,
    curtainEl: HTMLElement,
    onSpaceChanged: (id: SpaceId) => void
  ) {
    this.post = post;
    this.curtainEl = curtainEl;
    this.onSpaceChanged = onSpaceChanged;
  }

  register(space: SpaceController): void {
    this.spaces.set(space.id, space);
  }

  setInitial(id: SpaceId): void {
    const space = this.spaces.get(id);
    if (!space) return;
    this.activeId = id;
    space.onEnter();
    this.post.setTarget(space.scene, space.camera, space.bloomConfig, space.aoConfig);
    this.onSpaceChanged(id);
  }

  getActive(): SpaceController {
    return this.spaces.get(this.activeId)!;
  }

  getActiveId(): SpaceId {
    return this.activeId;
  }

  isTransitioning(): boolean {
    return this.transitioning;
  }

  private applyDoorIntertitle(): void {
    const entry = DOOR_ENTRY_INTERTITLES[this.doorEntryCount % DOOR_ENTRY_INTERTITLES.length];
    this.doorEntryCount += 1;
    const eyebrowEl = this.curtainEl.querySelector<HTMLElement>('[data-tc-eyebrow]');
    const titleEl = this.curtainEl.querySelector<HTMLElement>('[data-tc-title]');
    const subtitleEl = this.curtainEl.querySelector<HTMLElement>('[data-tc-subtitle]');
    if (eyebrowEl) eyebrowEl.textContent = entry.eyebrow;
    if (titleEl) titleEl.textContent = entry.title;
    if (subtitleEl) subtitleEl.textContent = entry.subtitle;
  }

  private waitMs(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  private waitAnimationFrames(count: number): Promise<void> {
    return new Promise<void>((resolve) => {
      let left = Math.max(1, count);
      const step = () => {
        left -= 1;
        if (left <= 0) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /** Smooth cinematic curtain cross-fade / doorway threshold transition while isolating inactive 3D worlds completely! */
  async switchTo(targetId: SpaceId, options?: SpaceTransitionOptions): Promise<void> {
    if (this.transitioning) {
      if (!options?.waitIfBusy) return;
      while (this.transitioning && this.activeTransitionPromise) {
        await this.activeTransitionPromise;
      }
    }
    if (targetId === this.activeId) return;
    const next = this.spaces.get(targetId);
    if (!next) return;

    const style: SpaceTransitionStyle = options?.style ?? (options?.warmFlash ? 'warm-flash' : 'default');
    this.transitioning = true;

    const runTransition = async (): Promise<void> => {
      try {
        if (style === 'door-entry') {
          const coverMs = options?.fadeMs ?? 480;
          const minHoldMs = options?.minHoldMs ?? 780;
          const revealMs = options?.revealMs ?? 880;

          this.curtainEl.classList.remove('warm-flash', 'revealing', 'active');
          this.applyDoorIntertitle();
          this.curtainEl.classList.add('door-entry');
          // Force style flush so door wings & intertitle always animate cleanly from closed threshold state
          void this.curtainEl.offsetWidth;
          this.curtainEl.classList.add('active');

          await this.waitMs(coverMs);

          const coveredAt = performance.now();
          options?.onCovered?.();

          if (options?.beforeReveal) {
            await options.beforeReveal();
          }

          const prevId = this.activeId;
          const prev = this.spaces.get(prevId);
          prev?.onExit();

          this.activeId = targetId;
          next.onEnter(prevId);
          this.post.setTarget(next.scene, next.camera, next.bloomConfig, next.aoConfig);
          this.onSpaceChanged(targetId);

          // Render 2 clean frames behind doorway threshold so GTAO, Reflector & first-frame shaders settle smoothly
          await this.waitAnimationFrames(2);

          const elapsedHold = performance.now() - coveredAt;
          if (elapsedHold < minHoldMs) {
            await this.waitMs(minHoldMs - elapsedHold);
          }

          // Open doorway wings & melt frost warmth in sync with interior camera step-in reveal
          this.curtainEl.classList.add('revealing');
          options?.onRevealStart?.();

          await this.waitMs(revealMs);
          this.curtainEl.classList.remove('active', 'revealing', 'door-entry');
          return;
        }

        const fadeMs = options?.fadeMs ?? 360;
        this.curtainEl.classList.remove('door-entry', 'revealing');
        this.curtainEl.classList.toggle('warm-flash', style === 'warm-flash');
        this.curtainEl.classList.add('active');

        await this.waitMs(fadeMs);
        options?.onCovered?.();

        if (options?.beforeReveal) {
          await options.beforeReveal();
        }

        const prevId = this.activeId;
        const prev = this.spaces.get(prevId);
        prev?.onExit();

        this.activeId = targetId;
        next.onEnter(prevId);
        this.post.setTarget(next.scene, next.camera, next.bloomConfig, next.aoConfig);
        this.onSpaceChanged(targetId);

        // Let one frame render cleanly behind curtain before revealing
        await this.waitAnimationFrames(1);
        options?.onRevealStart?.();
        this.curtainEl.classList.remove('active');

        await this.waitMs(fadeMs);
      } finally {
        this.curtainEl.classList.remove('active', 'revealing', 'door-entry');
        this.transitioning = false;
        this.activeTransitionPromise = null;
      }
    };

    const p = runTransition();
    this.activeTransitionPromise = p;
    await p;
  }

  resize(width: number, height: number): void {
    for (const s of this.spaces.values()) {
      s.resize(width, height);
    }
  }

  applyQuality(config: QualityConfig): void {
    for (const s of this.spaces.values()) {
      s.applyQuality(config);
    }
  }

  update(dt: number, elapsed: number): void {
    // STRICT LAYER ISOLATION: Only the single active space updates & renders!
    const active = this.spaces.get(this.activeId);
    if (active) {
      active.update(dt, elapsed);
    }
  }

  dispose(): void {
    for (const s of this.spaces.values()) {
      s.dispose();
    }
    this.spaces.clear();
  }
}
