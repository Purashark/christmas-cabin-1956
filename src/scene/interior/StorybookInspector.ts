import * as THREE from 'three';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { UI_ICONS } from '../../ui/icons';
import { uiMotion } from '../../ui/UiMotionEngine';
import {
  PopupStorybookRig,
  STORYBOOK_PROP_CATALOG,
  STORYBOOK_STAGE_META,
  type StorybookPage,
  type StorybookPropId,
  type StorybookStage,
} from './PopupStorybookRig';

export interface StorybookInspectorCallbacks {
  /** Fired when user enters or leaves close-up storybook focus (toggles bottom HUD bar & ducking context). */
  onStateChange: (focused: boolean) => void;
  /** Fired when a brief camera fly-in / fly-out finishes or is interrupted by user drag/wheel so InteriorCameraRig resumes seamlessly. */
  onCameraControlRelease: (position: THREE.Vector3, target: THREE.Vector3) => void;
  /** Fired right before starting a brief cinematic fly-in / fly-out so InteriorCameraRig yields for ~0.7s. */
  onCameraFlyStart: () => void;
  onToast: (message: string) => void;
}

interface StageCameraPreset {
  yaw: number;
  pitch: number;
  radius: number;
  fov: number;
  look: [number, number, number];
}

// Tailored macro cinematic framing per stage in bookGroup local coordinates (+Z faces reader).
// All landing poses stay cleanly above the coffee-table clearance and outside the anti-clip envelope
// so handing control straight back to InteriorCameraRig produces zero jump or snap!
const STAGE_CAMERA_PRESETS: Record<StorybookStage, StageCameraPreset> = {
  // Stage 1: Snow-night chapel, bell tower, stained glass & lantern choir
  1: {
    yaw: -0.15,
    pitch: 0.44,
    radius: 0.46,
    fov: 40,
    look: [0.0, 0.088, 0.008],
  },
  // Stage 2: Low heroic upward glance catching hovering sleigh, aurora silk & twin cabins
  2: {
    yaw: 0.16,
    pitch: 0.36,
    radius: 0.48,
    fov: 41,
    look: [0.0, 0.098, -0.004],
  },
  // Stage 3: Classic elevated 3/4 view framing the bow arch, grand tree, skaters, cocoa stall & snowman
  3: {
    yaw: 0.07,
    pitch: 0.46,
    radius: 0.49,
    fov: 41,
    look: [0.0, 0.086, 0.004],
  },
};

// Proximity hysteresis thresholds so zooming out / turning away smoothly reveals the living room HUD & other props
const FOCUS_ENTER_DIST = 1.12;
const FOCUS_EXIT_DIST = 1.28;
const FOCUS_ENTER_FACING = 0.50;
const FOCUS_EXIT_FACING = 0.34;
const PROP_INTERACT_MAX_DIST = 1.38;
const PROP_INTERACT_MIN_FACING = 0.40;
const MARGIN_INTERACT_MAX_DIST = 1.18;
const MARGIN_INTERACT_MIN_FACING = 0.55;

const easeInOutCubic = (u: number): number =>
  u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;

export class StorybookInspector {
  private readonly rig: PopupStorybookRig;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly audio: ChristmasAudioEngine;
  private readonly callbacks: StorybookInspectorCallbacks;

  /** True while the camera is close to and facing the open storybook (drives bottom bar, BGM ducking & micro-snow boost). */
  private focused = false;
  /** True while pointer/keyboard listeners are attached (kept active whenever the book is open in the room). */
  private eventsAttached = false;

  /** Brief non-locking cinematic camera transition ('toBook' on click-open, 'toSaved' on close-from-closeup). */
  private flyMode: 'none' | 'toBook' | 'toSaved' = 'none';
  private flyT = 0;
  private flyDur = 0.74;

  // Saved living-room framing before flying in so "合上书本" can gently pull back if still nearby
  private readonly savedPos = new THREE.Vector3();
  private readonly savedTarget = new THREE.Vector3();
  private savedFov = 50;
  private hasSavedView = false;

  // Active fly endpoints
  private readonly fromPos = new THREE.Vector3();
  private readonly fromTarget = new THREE.Vector3();
  private fromFov = 50;
  private readonly toPos = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private toFov = 40;

  // Dynamic FOV breathing: smoothly relaxes from macro bookFov back to savedFov as user zooms out to see the room
  private bookFov = 40;
  private fovTrackingActive = false;

  // Non-blocking click & hover tracking (never blocks InteriorCameraRig drag or wheel!)
  private pointerDownActive = false;
  private pointerDownId = -1;
  private movedPx = 0;
  private pointerDownTime = 0;
  private lastPointer = { x: 0, y: 0 };
  private hoveredPropId: StorybookPropId | null = null;
  private hoveredMargin: 'prev' | 'next' | null = null;
  private tipOverrideText = '';
  private tipOverrideTimer = 0;
  private lastTipText = '';
  private lastTipVisible = false;
  private lastTipHighlight = false;
  private cachedRect: DOMRect | null = null;
  private rectDirty = true;
  private hoverRaf = 0;
  private pendingHover: { x: number; y: number } | null = null;

  // Liquid Glass minimalist bottom bar DOM
  private hudRoot: HTMLDivElement | null = null;
  private tipEl: HTMLDivElement | null = null;
  private chapterTitleEl: HTMLSpanElement | null = null;
  private stageBtns: Record<StorybookStage, HTMLButtonElement> | null = null;
  private dotsEl: HTMLDivElement | null = null;

  // Reusable scratch vectors (zero per-frame allocations)
  private readonly tmpLocalPos = new THREE.Vector3();
  private readonly tmpBookCenter = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly tmpToBook = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpNdc = new THREE.Vector2();

  constructor(
    rig: PopupStorybookRig,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    audio: ChristmasAudioEngine,
    callbacks: StorybookInspectorCallbacks
  ) {
    this.rig = rig;
    this.camera = camera;
    this.domElement = domElement;
    this.audio = audio;
    this.callbacks = callbacks;
  }

  /** True when the user is currently near & focused on the open storybook (HUD bar visible). */
  isActive(): boolean {
    return this.focused;
  }

  /** True ONLY during the brief (~0.7s) fly-in or fly-out camera glide. Free camera owns control at all other times! */
  isCameraFlying(): boolean {
    return this.flyMode !== 'none';
  }

  /** Legacy alias kept for safe compatibility: only locks camera during the brief fly glide, never after landing. */
  isCameraLocked(): boolean {
    return this.flyMode !== 'none';
  }

  /** Suppresses the coarse outer book hitbox only while near-focused so clicks reach miniature props & room neighbors cleanly. */
  shouldSuppressBookHitBox(): boolean {
    return this.rig.getPage() >= 1 && (this.focused || this.flyMode === 'toBook');
  }

  enter(currentLookTarget: THREE.Vector3, initialStage?: StorybookStage): boolean {
    const curPage = this.rig.getPage();
    const stage: StorybookStage =
      initialStage ?? (curPage >= 1 ? (curPage as StorybookStage) : 1);

    // Save the living-room view when entering from afar so closing nearby can glide back nicely
    const metrics = this.computeBookProximity();
    if (!this.focused && metrics.dist > 0.92) {
      this.savedPos.copy(this.camera.position);
      this.savedTarget.copy(currentLookTarget);
      this.savedFov = this.camera.fov;
      this.hasSavedView = true;
    } else if (!this.hasSavedView) {
      this.savedPos.set(0.06, 1.46, 2.0);
      this.savedTarget.set(-0.04, 1.38, -1.85);
      this.savedFov = 50;
      this.hasSavedView = true;
    }

    if (curPage === 0) {
      this.rig.setPage(stage, { silentToast: true, direction: 1 });
    } else if (curPage !== stage) {
      this.rig.setPage(stage, { silentToast: true });
    } else {
      // Ensure egg discovery fires even when refocusing an already-open book
      this.rig.setPage(stage, { silentToast: true });
    }

    this.attachEvents();
    this.ensureUiMounted();
    this.syncUi(stage);
    this.setFocusedState(true);
    this.setTipOverride(
      `${STORYBOOK_STAGE_META[stage].inspectHint} · 滚轮自由缩放可赏客厅全景`,
      5.4
    );

    this.startFlyToStage(stage, currentLookTarget);
    return true;
  }

  /** Re-syncs open-book listeners if returning to interior space while the storybook is still open on the table. */
  syncSessionOnEnter(): void {
    if (this.rig.getPage() >= 1) {
      this.attachEvents();
      this.ensureUiMounted();
      this.syncUi(this.rig.getActiveStage());
    }
  }

  /** Called when user picks an external camera preset so we stop flying & adopt the preset's FOV without fighting it. */
  onExternalCameraChange(nextRoomFov: number): void {
    this.flyMode = 'none';
    this.savedFov = nextRoomFov;
    this.fovTrackingActive = false;
    this.setFocusedState(false);
  }

  exit(immediate = false, closeBook = true): boolean {
    const wasFocused = this.focused;
    const wasFlying = this.flyMode !== 'none';
    const wasOpen = this.rig.getPage() !== 0;

    if (!wasFocused && !wasFlying && !(closeBook && wasOpen)) {
      return false;
    }

    this.hoveredPropId = null;
    this.hoveredMargin = null;

    if (closeBook && wasOpen) {
      this.rig.setPage(0, { silentToast: true });
      this.detachEvents();
    } else if (immediate) {
      this.detachEvents();
    }

    this.setFocusedState(false);

    if (immediate) {
      this.flyMode = 'none';
      this.fovTrackingActive = false;
      return true;
    }

    // Only glide back to the saved living-room view if user was still close to the book;
    // if they already zoomed out / looked at other scenery, close quietly in place without hijacking their view!
    if (closeBook && wasFocused && this.hasSavedView) {
      this.fromPos.copy(this.camera.position);
      this.camera.getWorldDirection(this.tmpCamDir);
      this.fromTarget.copy(this.camera.position).addScaledVector(this.tmpCamDir, 1.4);
      this.fromFov = this.camera.fov;

      this.toPos.copy(this.savedPos);
      this.toTarget.copy(this.savedTarget);
      this.toFov = this.savedFov;

      this.flyMode = 'toSaved';
      this.flyT = 0;
      this.flyDur = 0.65;
      this.fovTrackingActive = false;
      this.callbacks.onCameraFlyStart();
      return true;
    }

    this.flyMode = 'none';
    return wasFocused || wasFlying || (closeBook && wasOpen);
  }

  goToStage(stage: StorybookStage, direction?: 1 | -1, refocusCamera = false): void {
    this.rig.setPage(stage, { silentToast: true, direction });
    this.bookFov = STAGE_CAMERA_PRESETS[stage].fov;
    this.syncUi(stage);
    this.setTipOverride(STORYBOOK_STAGE_META[stage].inspectHint, 4.4);

    if (refocusCamera) {
      this.camera.getWorldDirection(this.tmpCamDir);
      this.tmpLook.copy(this.camera.position).addScaledVector(this.tmpCamDir, 1.2);
      this.startFlyToStage(stage, this.tmpLook);
    }
  }

  stepStage(delta: 1 | -1): void {
    const next = this.rig.stepStage(delta);
    this.bookFov = STAGE_CAMERA_PRESETS[next].fov;
    this.syncUi(next);
    this.setTipOverride(STORYBOOK_STAGE_META[next].inspectHint, 4.4);

    // Respect the user's current angle & zoom when already close; gently re-frame only if drifted far off
    const m = this.computeBookProximity();
    if (m.dist > 0.96 || m.facing < 0.62) {
      this.camera.getWorldDirection(this.tmpCamDir);
      this.tmpLook.copy(this.camera.position).addScaledVector(this.tmpCamDir, 1.2);
      this.startFlyToStage(next, this.tmpLook);
    }
  }

  refocusCurrentStage(): void {
    const stage = this.rig.getActiveStage();
    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpLook.copy(this.camera.position).addScaledVector(this.tmpCamDir, 1.2);
    this.startFlyToStage(stage, this.tmpLook);
    this.setTipOverride('已为你回到当前书页最佳观赏角度 · 可随时滚轮缩放或拖拽环视', 3.4);
  }

  onExternalPageChange(page: StorybookPage): void {
    if (page === 0) {
      this.detachEvents();
      this.setFocusedState(false);
      this.flyMode = 'none';
      return;
    }
    this.attachEvents();
    this.ensureUiMounted();
    this.bookFov = STAGE_CAMERA_PRESETS[page].fov;
    this.syncUi(page);
  }

  private startFlyToStage(stage: StorybookStage, currentLookTarget: THREE.Vector3): void {
    const preset = STAGE_CAMERA_PRESETS[stage];
    this.computeStagePresetWorldPose(preset, this.toPos, this.toTarget);
    this.toFov = preset.fov;
    this.bookFov = preset.fov;

    this.fromPos.copy(this.camera.position);
    this.fromTarget.copy(currentLookTarget);
    this.fromFov = this.camera.fov;

    this.flyMode = 'toBook';
    this.flyT = 0;
    this.flyDur = 0.74;
    this.fovTrackingActive = true;
    this.callbacks.onCameraFlyStart();
  }

  private computeStagePresetWorldPose(
    preset: StageCameraPreset,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ): void {
    this.rig.group.updateWorldMatrix(true, false);
    const cosP = Math.cos(preset.pitch);
    const [lx, ly, lz] = preset.look;
    this.tmpLocalPos.set(
      lx + preset.radius * cosP * Math.sin(preset.yaw),
      ly + preset.radius * Math.sin(preset.pitch),
      lz + preset.radius * cosP * Math.cos(preset.yaw)
    );
    outPos.copy(this.tmpLocalPos).applyMatrix4(this.rig.group.matrixWorld);
    outTarget.set(lx, ly, lz).applyMatrix4(this.rig.group.matrixWorld);
  }

  private computeBookProximity(): { dist: number; facing: number } {
    this.rig.group.updateWorldMatrix(true, false);
    this.tmpBookCenter.set(0, 0.09, 0).applyMatrix4(this.rig.group.matrixWorld);
    const dist = this.camera.position.distanceTo(this.tmpBookCenter);
    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpToBook.subVectors(this.tmpBookCenter, this.camera.position).normalize();
    const facing = this.tmpCamDir.dot(this.tmpToBook);
    return { dist, facing };
  }

  private isNearBookInteractable(): boolean {
    if (this.rig.getPage() === 0 || this.flyMode !== 'none') return false;
    const m = this.computeBookProximity();
    return m.dist < PROP_INTERACT_MAX_DIST && m.facing > PROP_INTERACT_MIN_FACING;
  }

  private setFocusedState(next: boolean): void {
    if (this.focused === next) return;
    this.focused = next;
    this.rig.setInspecting(next);
    this.audio.setStorybookDucking(next);

    if (this.hudRoot) {
      if (next) {
        requestAnimationFrame(() => {
          if (this.focused && this.hudRoot) {
            this.hudRoot.classList.add('visible');
            uiMotion.syncScope(this.hudRoot, true);
          }
        });
      } else {
        this.hudRoot.classList.remove('visible');
      }
    }

    if (!next) {
      this.hoveredPropId = null;
      this.hoveredMargin = null;
      this.refreshTipDisplay();
    }

    this.callbacks.onStateChange(next);
  }

  /** Called by InteriorCameraRig onUserInteract if the user drags or scrolls mid-glide. */
  interruptFlyForUserControl(): void {
    if (this.flyMode === 'none') return;
    this.flyMode = 'none';
    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpLook.copy(this.camera.position).addScaledVector(this.tmpCamDir, 2.0);
    this.callbacks.onCameraControlRelease(this.camera.position, this.tmpLook);
  }

  /** Drives ONLY the brief fly-in / fly-out camera glide, then hands control back to InteriorCameraRig immediately. */
  updateCameraFly(dt: number): void {
    if (this.flyMode === 'none') return;
    const safeDt = Math.min(dt, 0.05);
    this.flyT = Math.min(1, this.flyT + safeDt / this.flyDur);
    const e = easeInOutCubic(this.flyT);

    this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
    this.tmpLook.lerpVectors(this.fromTarget, this.toTarget, e);
    this.camera.fov = THREE.MathUtils.lerp(this.fromFov, this.toFov, e);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.tmpLook);

    if (this.flyT >= 1) {
      const doneTarget = this.toTarget.clone();
      this.flyMode = 'none';
      this.callbacks.onCameraControlRelease(this.camera.position, doneTarget);
    }
  }

  /** Runs every frame while interior is active: smoothly toggles focus HUD/ducking & restores FOV as user zooms out. */
  updateProximity(dt: number, allowFreeEffects: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.tipOverrideTimer > 0) {
      this.tipOverrideTimer = Math.max(0, this.tipOverrideTimer - safeDt);
      if (this.tipOverrideTimer <= 0) {
        this.tipOverrideText = '';
        this.refreshTipDisplay();
      }
    }

    const isOpen = this.rig.getPage() >= 1;
    if (!isOpen) {
      if (this.focused) this.setFocusedState(false);
      if (this.eventsAttached) this.detachEvents();
      return;
    }

    if (!allowFreeEffects) {
      if (this.focused && this.flyMode !== 'toBook') {
        this.setFocusedState(false);
      }
      return;
    }

    const m = this.computeBookProximity();

    // Hysteresis focus detection so zooming out or turning to admire the fireplace/tree/piano restores the living-room HUD cleanly
    if (this.flyMode === 'toBook') {
      if (!this.focused) this.setFocusedState(true);
    } else if (this.flyMode === 'none') {
      if (!this.focused && m.dist < FOCUS_ENTER_DIST && m.facing > FOCUS_ENTER_FACING) {
        this.setFocusedState(true);
      } else if (this.focused && (m.dist > FOCUS_EXIT_DIST || m.facing < FOCUS_EXIT_FACING)) {
        this.setFocusedState(false);
      }
    }

    // Smooth FOV breathing while free-roaming after opening the book:
    // macro 40° right next to the pages -> gracefully opens back to saved room FOV (e.g. 50°) as you scroll out!
    if (this.flyMode === 'none' && this.fovTrackingActive) {
      const distFactor = THREE.MathUtils.smoothstep(m.dist, 0.62, 1.48);
      const facingRelax = 1 - THREE.MathUtils.smoothstep(m.facing, 0.25, 0.65);
      const relaxU = Math.max(distFactor, facingRelax);
      const desiredFov = THREE.MathUtils.lerp(this.bookFov, this.savedFov, relaxU);
      if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, Math.min(1, safeDt * 6.5));
        this.camera.updateProjectionMatrix();
      }
    }
  }

  private readonly onViewportResize = (): void => {
    this.rectDirty = true;
  };

  private cancelPendingHover(): void {
    this.pendingHover = null;
    if (this.hoverRaf) {
      cancelAnimationFrame(this.hoverRaf);
      this.hoverRaf = 0;
    }
  }

  private getPointerNdc(clientX: number, clientY: number): THREE.Vector2 {
    if (this.rectDirty || !this.cachedRect) {
      this.cachedRect = this.domElement.getBoundingClientRect();
      this.rectDirty = false;
    }
    const rect = this.cachedRect;
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    return this.tmpNdc.set(x, y);
  }

  private runHoverCheck(clientX: number, clientY: number): void {
    if (this.rig.getPage() === 0 || this.flyMode !== 'none' || this.rig.isAnimating()) return;
    if (!this.isNearBookInteractable()) {
      if (this.hoveredPropId || this.hoveredMargin) {
        this.hoveredPropId = null;
        this.hoveredMargin = null;
        this.refreshTipDisplay();
      }
      return;
    }

    const ndc = this.getPointerNdc(clientX, clientY);
    const propHit = this.rig.pickInteractiveProp(ndc, this.camera);
    if (propHit) {
      this.hoveredPropId = propHit.propId;
      this.hoveredMargin = null;
      if (this.domElement.style.cursor !== 'pointer') {
        this.domElement.style.cursor = 'pointer';
      }
      this.refreshTipDisplay();
      return;
    }

    const m = this.computeBookProximity();
    const marginHit =
      m.dist < MARGIN_INTERACT_MAX_DIST && m.facing > MARGIN_INTERACT_MIN_FACING
        ? this.rig.pickSpreadMargin(ndc, this.camera)
        : null;
    this.hoveredPropId = null;
    this.hoveredMargin = marginHit;
    if (marginHit && this.domElement.style.cursor !== 'pointer') {
      this.domElement.style.cursor = 'pointer';
    }
    this.refreshTipDisplay();
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.rig.getPage() === 0) return;
    if (e.button !== 0 || e.target !== this.domElement) return;
    this.cancelPendingHover();
    this.pointerDownActive = true;
    this.pointerDownId = e.pointerId;
    this.movedPx = 0;
    this.pointerDownTime = performance.now();
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.rig.getPage() === 0) return;

    if (this.pointerDownActive && e.pointerId === this.pointerDownId) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.pointerDownActive = false;
        this.pointerDownId = -1;
      } else {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.movedPx += Math.hypot(dx, dy);
        return;
      }
    }

    // Pause hover raycasting during right/middle-drag, fly-in glide, or active page flip
    if (e.buttons !== 0 || this.flyMode !== 'none' || this.rig.isAnimating()) {
      this.cancelPendingHover();
      return;
    }

    if (e.target !== this.domElement || !this.isNearBookInteractable()) {
      this.cancelPendingHover();
      if (this.hoveredPropId || this.hoveredMargin) {
        this.hoveredPropId = null;
        this.hoveredMargin = null;
        this.refreshTipDisplay();
      }
      return;
    }

    this.pendingHover = { x: e.clientX, y: e.clientY };
    if (!this.hoverRaf) {
      this.hoverRaf = requestAnimationFrame(() => {
        this.hoverRaf = 0;
        const pos = this.pendingHover;
        this.pendingHover = null;
        if (pos) {
          this.runHoverCheck(pos.x, pos.y);
        }
      });
    }
  };

  private readonly onPointerUpCapture = (e: PointerEvent): void => {
    if (!this.pointerDownActive || e.pointerId !== this.pointerDownId) return;
    this.pointerDownActive = false;
    this.pointerDownId = -1;

    const wasClick = this.movedPx < 7 && performance.now() - this.pointerDownTime < 460;
    if (!wasClick || e.button !== 0 || e.target !== this.domElement) return;
    if (!this.isNearBookInteractable()) return;

    const ndc = this.getPointerNdc(e.clientX, e.clientY);

    // 1. Priority: interactive miniature star props inside the open diorama
    const propHit = this.rig.pickInteractiveProp(ndc, this.camera);
    if (propHit) {
      e.stopImmediatePropagation();
      const res = this.rig.triggerProp(propHit.propId, propHit.subKey);
      this.setTipOverride(`${res.label} · ${res.message}`, 3.8);
      this.syncUi(this.rig.getActiveStage(), res.propId);
      if (res.allCollectedNow) {
        this.callbacks.onToast(
          `✨ 你已点亮《1956 平安夜童话》三幕全部 ${res.totalCount} 处微缩八音盒机关：愿每个冬夜，书页里的烛火、极光与星辰都为你轻轻旋转。`
        );
      }
      return;
    }

    // 2. Secondary: outer page margins turn to previous / next stage when close to the book
    const m = this.computeBookProximity();
    if (m.dist < MARGIN_INTERACT_MAX_DIST && m.facing > MARGIN_INTERACT_MIN_FACING) {
      const marginHit = this.rig.pickSpreadMargin(ndc, this.camera);
      if (marginHit === 'prev') {
        e.stopImmediatePropagation();
        this.stepStage(-1);
      } else if (marginHit === 'next') {
        e.stopImmediatePropagation();
        this.stepStage(1);
      }
    }
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.pointerDownId) {
      this.pointerDownActive = false;
      this.pointerDownId = -1;
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.focused) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.stepStage(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.stepStage(1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.exit(false, true);
    }
  };

  private attachEvents(): void {
    if (this.eventsAttached) return;
    this.eventsAttached = true;
    this.rectDirty = true;
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerup', this.onPointerUpCapture, true);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('resize', this.onViewportResize);
  }

  private detachEvents(): void {
    if (!this.eventsAttached) return;
    this.eventsAttached = false;
    this.cancelPendingHover();
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUpCapture, true);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('resize', this.onViewportResize);
    this.pointerDownActive = false;
    this.pointerDownId = -1;
  }

  private ensureUiMounted(): void {
    if (this.hudRoot) return;
    const root = document.createElement('div');
    root.className = 'sb-inspect-hud';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', '立体故事书鉴赏控制条');
    root.innerHTML = `
      <div class="sb-inspect-tip lg-surface" id="sb-inspect-tip" aria-live="polite"></div>
      <div class="sb-inspect-bar lg-surface">
        <button type="button" class="sb-nav-btn" id="sb-btn-prev" data-lg-sound="none" title="上一幕（方向键 ← 或轻点左页缘）" aria-label="上一幕">
          ${UI_ICONS.chevronLeft}
          <span>上一幕</span>
        </button>
        <div class="sb-chapter-meta">
          <div class="sb-stage-tabs" role="tablist" aria-label="立体故事书三幕切换" data-lg-group="sb-stage" data-lg-pill="gold">
            <button type="button" class="sb-stage-btn active" role="tab" data-sb-stage="1" data-lg-sound="none" title="第 I 幕 · ${STORYBOOK_STAGE_META[1].title}">I</button>
            <button type="button" class="sb-stage-btn" role="tab" data-sb-stage="2" data-lg-sound="none" title="第 II 幕 · ${STORYBOOK_STAGE_META[2].title}">II</button>
            <button type="button" class="sb-stage-btn" role="tab" data-sb-stage="3" data-lg-sound="none" title="第 III 幕 · ${STORYBOOK_STAGE_META[3].title}">III</button>
          </div>
          <span class="sb-chapter-title" id="sb-chapter-title">雪夜小教堂</span>
          <div class="sb-prop-dots" id="sb-prop-dots" title="本幕微缩彩蛋发现进度"></div>
        </div>
        <button type="button" class="sb-nav-btn" id="sb-btn-next" data-lg-sound="none" title="下一幕（方向键 → 或轻点右页缘）" aria-label="下一幕">
          <span>下一幕</span>
          ${UI_ICONS.chevronRight}
        </button>
        <button type="button" class="sb-icon-btn" id="sb-btn-focus" data-lg-icon-anim="pop" title="镜头居中聚焦当前书页" aria-label="居中聚焦当前书页">
          ${UI_ICONS.target}
        </button>
        <span class="sb-sep" aria-hidden="true"></span>
        <button type="button" class="sb-close-btn" id="sb-btn-close" data-lg-sound="none" title="合上童话书并返回客厅视角（Esc）">
          ${UI_ICONS.book}
          <span>合上书本</span>
          <kbd class="sb-kbd">Esc</kbd>
        </button>
      </div>
    `;

    root.querySelector('#sb-btn-prev')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.stepStage(-1);
    });
    root.querySelector('#sb-btn-next')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.stepStage(1);
    });
    root.querySelector('#sb-btn-focus')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.refocusCurrentStage();
    });
    root.querySelector('#sb-btn-close')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.exit(false, true);
    });

    const stageBtns: Record<StorybookStage, HTMLButtonElement> = {
      1: root.querySelector<HTMLButtonElement>('[data-sb-stage="1"]')!,
      2: root.querySelector<HTMLButtonElement>('[data-sb-stage="2"]')!,
      3: root.querySelector<HTMLButtonElement>('[data-sb-stage="3"]')!,
    };
    ([1, 2, 3] as StorybookStage[]).forEach((stageNum) => {
      stageBtns[stageNum].addEventListener('click', (ev) => {
        ev.stopPropagation();
        const cur = this.rig.getActiveStage();
        if (cur === stageNum) {
          this.refocusCurrentStage();
          return;
        }
        this.goToStage(stageNum, stageNum > cur ? 1 : -1, false);
      });
    });

    document.body.appendChild(root);
    this.hudRoot = root;
    this.tipEl = root.querySelector('#sb-inspect-tip');
    this.chapterTitleEl = root.querySelector('#sb-chapter-title');
    this.stageBtns = stageBtns;
    this.dotsEl = root.querySelector('#sb-prop-dots');
  }

  private setTipOverride(text: string, durationSec: number): void {
    this.tipOverrideText = text;
    this.tipOverrideTimer = durationSec;
    this.refreshTipDisplay();
  }

  private refreshTipDisplay(): void {
    if (!this.tipEl) return;
    let text = '';
    let highlight = false;
    if (this.hoveredPropId) {
      const desc = STORYBOOK_PROP_CATALOG[this.hoveredPropId];
      text = `${desc.label} · ${desc.hint}`;
      highlight = true;
    } else if (this.hoveredMargin === 'prev') {
      text = '轻点左页缘 · 翻回上一幕';
      highlight = true;
    } else if (this.hoveredMargin === 'next') {
      text = '轻点右页缘 · 翻开下一幕';
      highlight = true;
    } else if (this.tipOverrideText) {
      text = this.tipOverrideText;
    }

    const visible = Boolean(text);
    if (
      visible === this.lastTipVisible &&
      text === this.lastTipText &&
      highlight === this.lastTipHighlight
    ) {
      return;
    }
    this.lastTipVisible = visible;
    this.lastTipText = text;
    this.lastTipHighlight = highlight;

    if (visible) {
      this.tipEl.textContent = text;
      this.tipEl.classList.add('visible');
      this.tipEl.classList.toggle('highlight', highlight);
    } else {
      this.tipEl.classList.remove('visible', 'highlight');
    }
  }

  private syncUi(stage: StorybookStage, pulsedPropId?: StorybookPropId): void {
    const meta = STORYBOOK_STAGE_META[stage];
    if (this.stageBtns) {
      ([1, 2, 3] as StorybookStage[]).forEach((num) => {
        const active = num === stage;
        const btn = this.stageBtns![num];
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }
    if (this.chapterTitleEl) {
      this.chapterTitleEl.textContent = meta.title;
    }
    if (this.dotsEl) {
      const discovered = this.rig.getDiscoveredProps();
      this.dotsEl.innerHTML = meta.props
        .map((pid) => {
          const desc = STORYBOOK_PROP_CATALOG[pid];
          const found = discovered.has(pid);
          const pulse = pid === pulsedPropId ? ' pulse' : '';
          return `<span class="sb-prop-dot${found ? ' found' : ''}${pulse}" data-sb-prop="${pid}" title="${desc.label}${found ? '（已点亮）' : '（待探索）'}"></span>`;
        })
        .join('');

      if (pulsedPropId && this.focused) {
        const dot = this.dotsEl.querySelector<HTMLElement>(`[data-sb-prop="${pulsedPropId}"]`);
        if (dot) {
          const rect = dot.getBoundingClientRect();
          if (rect.width > 0) {
            uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 6);
          }
        }
      }
    }
    if (this.hudRoot && this.focused) {
      requestAnimationFrame(() => {
        if (this.hudRoot) uiMotion.syncScope(this.hudRoot, false);
      });
    }
  }

  dispose(): void {
    this.exit(true, false);
    this.detachEvents();
    this.hudRoot?.remove();
    this.hudRoot = null;
    this.tipEl = null;
    this.chapterTitleEl = null;
    this.stageBtns = null;
    this.dotsEl = null;
  }
}
