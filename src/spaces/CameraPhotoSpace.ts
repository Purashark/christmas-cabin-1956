import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  GestureKind,
  InteractiveMeta,
  PhotoFormation,
  PhotoItem,
  QualityConfig,
  SpaceController,
} from '../types';
import type { SceneFilmConfig } from '../core/PostProcessing';
import type { PhotoStore } from '../storage/PhotoStore';
import type { ProceduralTextureLibrary } from '../materials/ProceduralTextures';
import type { HandGestureController } from '../gesture/HandGestureController';
import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import { GESTURE_PICK_TUNING, GesturePhotoPicker, gestureEdgePush, type PickCandidate } from '../gesture/GesturePhotoPicker';
import { GestureCursorHud } from '../gesture/GestureCursorHud';
import { SNOW_GLOBE_THEMES } from './snowglobe/SnowGlobeThemes';
import { createFinePhotoCard, type FinePhotoFrameRefs } from './snowglobe/SnowGlobeAccents';

/** 典藏相框在画廊阵型中的基准缩放倍率（匹配 createFinePhotoCard 基准高 1.174 -> 实高 ~1.74） */
const BASE_CARD_SCALE = 1.48;
/** 聚焦赏图时相框与镜头的基准视距 */
const FOCUS_DISTANCE = 4.15;

/** 自动导入原始系统文件名识别正则（命中后前端提示自动美化，用户自定义标题原样显示） */
const AUTO_IMPORT_FILENAME_PATTERNS: RegExp[] = [
  /^(?:微信图片|qq图片|wx_camera|mmexport|micromsg|screenshot|screen\s*shot|img|dscn?|dscf|pxl|mvimg|dcim|photo|pic|snap|svid|pano|cimg|dji|gopr|fullsizerender|unadjustedraw)(?:[_\-\s.]|$|\d)/i,
  /^image(?:[_\-\s.]?\d+)?$/i,
  /^[\d_\-\s.]{6,}$/,
  /^20\d{2}[-_.]?\d{2}[-_.]?\d{2}(?:[-_.\sT]?\d{2,6}){0,3}(?:[-_.]?\d+)?$/i,
  /^[0-9a-f]{12,}$/i,
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f-]{4,}$/i,
];

function formatPhotoDisplayTitle(rawTitle: string, index: number): string {
  const trimmed = (rawTitle ?? '').trim();
  if (!trimmed) return `冬夜珍藏记忆 #${index + 1}`;
  for (const pattern of AUTO_IMPORT_FILENAME_PATTERNS) {
    if (pattern.test(trimmed)) {
      return `冬夜珍藏记忆 #${index + 1}`;
    }
  }
  return trimmed;
}

interface PhotoCardNode {
  photo: PhotoItem;
  displayTitle: string;
  refs: FinePhotoFrameRefs;
  basePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  floatPhase: number;
  /** 聚焦态鼠标/手势微视差阻尼倾角（弧度） */
  tiltX: number;
  tiltY: number;
}

export interface CameraPhotoSpaceCallbacks {
  onStateChange?: (state: {
    scattered: boolean;
    formation: PhotoFormation;
    focusedPhoto: PhotoItem | null;
  }) => void;
  onToast: (message: string) => void;
}

const FORMATIONS: PhotoFormation[] = ['helix', 'arc', 'sphere', 'ring'];

export class CameraPhotoSpace implements SpaceController {
  readonly id = 'cameraSpace' as const;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly bloomConfig = { threshold: 0.78, strength: 0.46, radius: 0.50 };
  readonly aoConfig = {
    enabled: false,
    radius: 0.5,
    distanceExponent: 1.8,
    thickness: 1.0,
    blendIntensity: 0,
  };
  private readonly filmConfig: SceneFilmConfig = {
    vignette: 0.32,
    warmth: 0.015,
    shadowTint: [-0.004, -0.002, 0.008],
    contrast: 1.04,
  };

  private domElement: HTMLElement;
  private controls: OrbitControls;
  private photoStore: PhotoStore;
  private gestureController: HandGestureController;
  private audio: ChristmasAudioEngine;
  private callbacks: CameraPhotoSpaceCallbacks;

  private cardRoot = new THREE.Group();
  private cards: PhotoCardNode[] = [];
  private interactiveMeshes: THREE.Object3D[] = [];

  private dustGeo: THREE.BufferGeometry;
  private dustMat: THREE.ShaderMaterial;

  private active = false;
  private formation: PhotoFormation = 'helix';
  private scattered = false;
  private focusedIdx: number | null = null;
  private hoveredIdx: number | null = null;
  private lastGesture: GestureKind = 'none';
  private gestureGrabbed = false;
  private picker = new GesturePhotoPicker();
  private pickCandidates: PickCandidate[] = [];
  private cursorHud = GestureCursorHud.shared();

  // 鼠标微视差与聚焦轻点归位状态（同步水晶球典藏相框手感）
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private pointerHovering = false;
  private cachedRect: DOMRect | null = null;
  private rectDirty = true;
  private lastPointerClientX = -1;
  private lastPointerClientY = -1;
  private focusDismissArmed = false;
  private focusDownX = 0;
  private focusDownY = 0;

  private readonly handlePointerMove: (ev: PointerEvent) => void;
  private readonly handlePointerLeave: () => void;
  private readonly handlePointerDown: (ev: PointerEvent) => void;
  private readonly handlePointerUp: (ev: PointerEvent) => void;
  private readonly handleRectInvalidate = (): void => {
    this.rectDirty = true;
  };

  // 与水晶球 3.9「暖金暗夜」同源的 1956 复古圣诞典藏相框配色（零 GC 复用）
  private readonly frameGold: THREE.Color;
  private readonly ribbonColor: THREE.Color;
  private readonly sparkColor: THREE.Color;
  private readonly frameTint: THREE.Color;
  private readonly filletColor: THREE.Color;
  private readonly plaqueColor: THREE.Color;
  private readonly decorTint: THREE.Color;
  private readonly matCardColor: THREE.Color;
  private readonly matCardEmissive: THREE.Color;

  private unsubscribePhotos: () => void;
  private tmpMatrix = new THREE.Matrix4();
  private tmpInvRoot = new THREE.Matrix4();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpQuat = new THREE.Quaternion();
  private tmpVec = new THREE.Vector3();
  private tmpCamDir = new THREE.Vector3();
  private tmpHeroLocal = new THREE.Vector3();

  constructor(
    domElement: HTMLElement,
    envMap: THREE.Texture,
    _textures: ProceduralTextureLibrary,
    photoStore: PhotoStore,
    gestureController: HandGestureController,
    audio: ChristmasAudioEngine,
    callbacks: CameraPhotoSpaceCallbacks
  ) {
    this.domElement = domElement;
    this.photoStore = photoStore;
    this.gestureController = gestureController;
    this.audio = audio;
    this.callbacks = callbacks;

    // 预计算与水晶球 3.9 暖金主题严格一致的典藏相框色彩
    const warmSpec = SNOW_GLOBE_THEMES.warmGold;
    this.frameGold = new THREE.Color(warmSpec.frameGold);
    this.ribbonColor = new THREE.Color(warmSpec.particleRibbon);
    this.sparkColor = new THREE.Color(warmSpec.particleSpark);
    this.frameTint = this.frameGold.clone().lerp(this.ribbonColor, 0.14);
    this.filletColor = this.frameGold.clone().lerp(this.sparkColor, 0.22);
    this.plaqueColor = new THREE.Color(0xf6ebd4).lerp(this.frameGold, 0.18);
    this.decorTint = new THREE.Color(0xf4eee6).lerp(this.frameGold, 0.08);
    this.matCardColor = new THREE.Color(0xbab0a0).lerp(this.frameGold, 0.065);
    this.matCardEmissive = new THREE.Color(0xe5dbc8).lerp(this.ribbonColor, 0.065);

    this.scene.background = new THREE.Color('#060b16');
    this.scene.fog = new THREE.FogExp2('#060b16', 0.022);
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.72;
    this.scene.userData.bloomConfig = this.bloomConfig;
    this.scene.userData.filmConfig = this.filmConfig;

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 100);
    this.camera.position.set(0, 0.5, 9.4);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 18;
    this.controls.enablePan = false;
    this.controls.enabled = false;

    // 实时鼠标跟踪：驱动聚焦态 1956 典藏相框微视差倾角与轻点归位（拖拽旋转不误关）
    this.handlePointerMove = (ev: PointerEvent) => {
      if (!this.active) return;
      if (this.rectDirty || !this.cachedRect) {
        this.cachedRect = this.domElement.getBoundingClientRect();
        this.rectDirty = false;
      }
      const rect = this.cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return;
      this.lastPointerClientX = ev.clientX;
      this.lastPointerClientY = ev.clientY;
      this.pointerNdc.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.pointerHovering = true;
    };
    this.handlePointerLeave = () => {
      this.pointerHovering = false;
      this.hoveredIdx = null;
      this.focusDismissArmed = false;
    };
    this.handlePointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || !this.active) {
        this.focusDismissArmed = false;
        return;
      }
      this.focusDismissArmed = this.focusedIdx !== null;
      this.focusDownX = ev.clientX;
      this.focusDownY = ev.clientY;
    };
    this.handlePointerUp = (ev: PointerEvent) => {
      if (!this.focusDismissArmed) return;
      this.focusDismissArmed = false;
      if (ev.button !== 0 || !this.active || this.focusedIdx === null) return;
      const dist = Math.hypot(ev.clientX - this.focusDownX, ev.clientY - this.focusDownY);
      if (dist > 6) return;
      this.focusedIdx = null;
      this.hoveredIdx = null;
      this.audio.playSwitchClick();
      this.emitState();
    };
    this.domElement.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.domElement.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
    this.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    this.domElement.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('resize', this.handleRectInvalidate, { passive: true });

    // 克制三点展陈暖光：突出鎏金连珠阶梯框立体高光与红丝绒层次，同时防止象牙米白嵌边过曝发白
    this.scene.add(new THREE.AmbientLight('#8d9cb5', 0.54));
    const key = new THREE.DirectionalLight('#ffebc7', 0.88);
    key.position.set(4.5, 7.8, 8.8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#98b4c9', 0.34);
    rim.position.set(-6.2, 3.8, -6.5);
    this.scene.add(rim);

    this.scene.add(this.cardRoot);

    // Floating warm golden bokeh dust galaxy backdrop
    const dustCount = 1200;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSeed = new Float32Array(dustCount * 2);
    for (let i = 0; i < dustCount; i++) {
      const r = 4.5 + Math.random() * 19;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dustPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      dustPos[i * 3 + 1] = r * Math.cos(ph) * 0.75;
      dustPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      dustSeed[i * 2] = 0.6 + Math.random() * 1.8;
      dustSeed[i * 2 + 1] = Math.random() * Math.PI * 2;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 2));
    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.55 + aSeed.y) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aSeed.x * 26.0 * uPixelRatio / max(2.0, -mv.z), 1.2, 14.0);
          vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.1 + aSeed.y));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float c = smoothstep(0.5, 0.0, d);
          vec3 col = mix(vec3(0.55, 0.76, 1.0), vec3(1.0, 0.84, 0.48), c);
          gl_FragColor = vec4(col, c * vAlpha * 0.72);
        }
      `,
    });
    const dustPts = new THREE.Points(this.dustGeo, this.dustMat);
    dustPts.frustumCulled = false;
    this.scene.add(dustPts);

    this.unsubscribePhotos = this.photoStore.subscribe((photos) => {
      this.rebuildCards(photos);
    });
  }

  /** 安全清理旧典藏相框（严格跳过 sharedSingleton 共享纹理与几何，保护水晶球跨空间共用资源） */
  private disposeCards(): void {
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    for (const c of this.cards) {
      this.cardRoot.remove(c.refs.group);
      c.refs.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const r = obj as THREE.Mesh | THREE.Points;
          if (r.geometry && !r.geometry.userData?.sharedSingleton && !disposedGeoms.has(r.geometry)) {
            disposedGeoms.add(r.geometry);
            r.geometry.dispose();
          }
          const mats = Array.isArray(r.material) ? r.material : [r.material];
          for (const mt of mats) {
            if (mt && !mt.userData?.sharedSingleton && !disposedMats.has(mt)) {
              disposedMats.add(mt);
              mt.dispose();
            }
          }
        }
      });
    }
    this.cards = [];
    this.interactiveMeshes = [];
    this.pickCandidates = [];
  }

  /** 聚焦展开高清典藏相框瞬间，触发一次无害指针刷新以立即隐藏旧悬停提示气泡，防止遮挡照片人物 */
  private clearFocusHoverTooltip(): void {
    this.hoveredIdx = null;
    if (!this.active || this.lastPointerClientX < 0) return;
    requestAnimationFrame(() => {
      if (!this.active || this.focusedIdx === null) return;
      this.domElement.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: this.lastPointerClientX,
          clientY: this.lastPointerClientY,
          bubbles: false,
        })
      );
    });
  }

  private rebuildCards(photos: PhotoItem[]): void {
    this.disposeCards();
    this.picker.reset();
    this.focusedIdx = null;
    this.hoveredIdx = null;
    this.focusDismissArmed = false;

    const list = photos.slice(0, 18); // Cap at 18 floating cards for pristine readability & speed

    list.forEach((photo, idx) => {
      const tex = this.photoStore.getTexture(photo);
      const safeAspect = THREE.MathUtils.clamp(photo.aspect || 1.25, 0.65, 1.8);
      const displayTitle = formatPhotoDisplayTitle(photo.title, idx);

      // 与水晶球 3.9 100% 同源的 9-Slice 1956 复古圣诞鎏金珠边 × 红丝带松枝典藏相框
      const refs = createFinePhotoCard(tex, safeAspect, this.frameGold, this.ribbonColor, this.sparkColor);

      // 复古胶片画廊始终以典藏相框本体展陈，关闭树上记忆泡子层
      refs.orbGroup.visible = false;
      refs.cardGroup.visible = true;
      refs.frameMat.color.copy(this.frameTint);
      refs.frameMat.emissive.copy(this.frameGold);
      refs.frameMat.depthWrite = true;
      refs.matCardMat.color.copy(this.matCardColor);
      refs.matCardMat.emissive.copy(this.matCardEmissive);
      refs.matCardMat.depthWrite = true;
      refs.filletMat.color.copy(this.filletColor);
      refs.filletMat.emissive.copy(this.frameGold);
      refs.filletMat.depthWrite = true;
      for (let k = 0; k < refs.decorMats.length; k++) {
        refs.decorMats[k].color.copy(this.decorTint);
        refs.decorMats[k].emissive.copy(this.decorTint);
      }
      refs.badgeMat.color.copy(this.decorTint);
      refs.badgeMat.emissive.copy(this.decorTint);
      refs.plaqueMat.color.copy(this.plaqueColor);
      refs.plaqueMat.emissive.copy(this.frameGold);
      refs.photoMat.depthWrite = true;
      refs.photoMat.uniforms.uOpacity.value = 1.0;
      refs.backMat.depthWrite = true;
      refs.backMat.opacity = 1.0;

      // Compute organic 360° scattered position
      const ang = (idx / Math.max(1, list.length)) * Math.PI * 2 + 0.3;
      const rad = 5.4 + (idx % 3) * 1.45;
      const scatterPos = new THREE.Vector3(
        Math.cos(ang) * rad,
        ((idx % 5) - 2) * 1.15 + Math.sin(idx * 2.1) * 0.45,
        Math.sin(ang) * rad
      );

      const node: PhotoCardNode = {
        photo,
        displayTitle,
        refs,
        basePos: new THREE.Vector3(),
        scatterPos,
        targetPos: new THREE.Vector3(),
        floatPhase: idx * 0.85,
        tiltX: 0,
        tiltY: 0,
      };

      const meta: InteractiveMeta = {
        id: `cam-photo-${idx}`,
        label: displayTitle,
        hint: '点击抓取放大查看 / 再次点击归位',
        onHoverChange: (hovered) => {
          if (this.focusedIdx !== null) {
            this.hoveredIdx = null;
            return;
          }
          if (hovered) {
            this.hoveredIdx = idx;
          } else if (this.hoveredIdx === idx) {
            this.hoveredIdx = null;
          }
        },
        onClick: () => {
          this.toggleFocusCard(idx);
        },
      };
      refs.hitMesh.userData.interactive = meta;
      this.interactiveMeshes.push(refs.hitMesh);

      this.cardRoot.add(refs.group);
      this.cards.push(node);
      this.pickCandidates.push({
        object: refs.group,
        halfW: refs.frameOuterW * 0.5,
        halfH: refs.frameOuterH * 0.5,
      });
    });

    this.recomputeFormationTargets();
    // Place immediately on rebuild with clean scale & orientation
    for (const c of this.cards) {
      c.refs.group.position.copy(c.basePos);
      c.refs.group.scale.setScalar(BASE_CARD_SCALE);
      c.refs.group.lookAt(this.camera.position);
    }
    this.emitState();
  }

  private recomputeFormationTargets(): void {
    const n = Math.max(1, this.cards.length);
    this.cards.forEach((card, i) => {
      const u = n > 1 ? i / (n - 1) : 0.5;
      if (this.formation === 'helix') {
        const turns = 1.6;
        const ang = u * Math.PI * 2 * turns - Math.PI;
        const r = 3.85;
        card.basePos.set(Math.cos(ang) * r, (u - 0.5) * 3.8, Math.sin(ang) * r);
      } else if (this.formation === 'arc') {
        const ang = (u - 0.5) * Math.PI * 1.28;
        const r = 5.3;
        card.basePos.set(Math.sin(ang) * r, Math.sin(u * Math.PI * 2) * 0.55, -Math.cos(ang) * r + 3.2);
      } else if (this.formation === 'sphere') {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const r = 4.15;
        card.basePos.set(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) * 0.82, r * Math.sin(phi) * Math.sin(theta));
      } else {
        // Festive star ring
        const ang = (i / n) * Math.PI * 2;
        const r = 4.45 + (i % 2) * 0.55;
        card.basePos.set(Math.cos(ang) * r, (i % 2 === 0 ? 0.55 : -0.55), Math.sin(ang) * r);
      }
    });
  }

  private emitState(): void {
    this.callbacks.onStateChange?.({
      scattered: this.scattered,
      formation: this.formation,
      focusedPhoto: this.focusedIdx !== null && this.cards[this.focusedIdx] ? this.cards[this.focusedIdx].photo : null,
    });
  }

  setScattered(scatter: boolean): void {
    this.scattered = scatter;
    if (scatter) this.focusedIdx = null;
    this.audio.playSparkleChime();
    this.emitState();
  }

  cycleFormation(): PhotoFormation {
    this.scattered = false;
    this.focusedIdx = null;
    const nextIdx = (FORMATIONS.indexOf(this.formation) + 1) % FORMATIONS.length;
    this.formation = FORMATIONS[nextIdx];
    this.recomputeFormationTargets();
    this.audio.playSwitchClick();
    this.emitState();
    return this.formation;
  }

  setFormation(f: PhotoFormation): void {
    this.scattered = false;
    this.focusedIdx = null;
    this.formation = f;
    this.recomputeFormationTargets();
    this.emitState();
  }

  toggleFocusNearest(): void {
    if (this.focusedIdx !== null) {
      this.focusedIdx = null;
      this.audio.playSwitchClick();
      this.emitState();
      return;
    }
    const idx = this.findCardClosestToCamera();
    if (idx !== null) {
      this.focusedIdx = idx;
      this.clearFocusHoverTooltip();
      this.audio.playCameraShutter();
      this.emitState();
    } else {
      this.callbacks.onToast('相册暂未添加照片，点击「相册」上传后即可抓取赏析');
    }
  }

  private toggleFocusCard(idx: number): void {
    if (this.focusedIdx === idx) {
      this.focusedIdx = null;
      this.audio.playSwitchClick();
    } else {
      this.focusedIdx = idx;
      this.clearFocusHoverTooltip();
      this.audio.playCameraShutter();
    }
    this.emitState();
  }

  private findCardClosestToCamera(): number | null {
    if (this.cards.length === 0) return null;
    let bestIdx = 0;
    let bestDist = Infinity;
    const worldPos = new THREE.Vector3();
    for (let i = 0; i < this.cards.length; i++) {
      this.cards[i].refs.group.getWorldPosition(worldPos);
      const d = worldPos.distanceTo(this.camera.position);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  setEnvironment(envMap: THREE.Texture): void {
    this.scene.environment = envMap;
  }

  onEnter(): void {
    this.active = true;
    this.rectDirty = true;
    this.camera.position.set(0, 0.5, 9.6);
    this.controls.target.set(0, 0, 0);
    this.controls.enabled = true;
    this.focusedIdx = null;
    this.hoveredIdx = null;
    this.focusDismissArmed = false;
    this.lastGesture = 'none';
    this.gestureGrabbed = false;
    this.picker.reset();
    this.recomputeFormationTargets();
    this.emitState();
    if (this.cards.length === 0) {
      this.callbacks.onToast('相册暂未添加照片 · 点击「相册」上传后即可漫游 3D 星河画廊');
    }
  }

  onExit(): void {
    this.active = false;
    this.controls.enabled = false;
    this.focusedIdx = null;
    this.hoveredIdx = null;
    this.pointerHovering = false;
    this.focusDismissArmed = false;
    this.gestureGrabbed = false;
    this.picker.reset();
    this.cursorHud.hide();
  }

  applyQuality(config: QualityConfig): void {
    this.dustMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, config.maxDpr);
  }

  resize(width: number, height: number): void {
    this.rectDirty = true;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  getInteractiveObjects(): THREE.Object3D[] {
    // 聚焦展开高清典藏相框期间隐藏悬停提示气泡，防止遮挡照片人物
    if (this.focusedIdx !== null) return [];
    return this.interactiveMeshes;
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.dustMat.uniforms.uTime.value = elapsed;

    // 1. Poll live MediaPipe gesture stream if active
    const g = this.gestureController.getFrame();
    const now = performance.now();
    const gestureLive = g.active && g.detected;

    // 手势准星悬停拾取提前至手势动作判定前执行，确保捏合当帧命中最新锁定的前半球相框
    if (gestureLive) {
      if (this.focusedIdx === null) {
        this.picker.update(this.camera, this.pickCandidates, g.cursorX, g.cursorY, now, {
          hemisphereOrigin: this.cardRoot,
          frontMargin: 0.45,
        });
      } else {
        this.picker.clearHover(now);
      }

      // 中央区域画廊保持静止便于瞄准；仅当准星推到左右边缘且未悬停任何照片时缓慢旋转画廊
      const push = this.focusedIdx === null && this.picker.hoverIdx === null && !g.pinching ? gestureEdgePush(g.cursorX) : 0;
      this.cardRoot.rotation.y -= push * safeDt * 1.5;
      this.cardRoot.rotation.x = THREE.MathUtils.lerp(this.cardRoot.rotation.x, 0, safeDt * 2.5);

      if (g.gesture !== this.lastGesture) {
        const prev = this.lastGesture;
        if (g.gesture === 'open' && prev !== 'pinch') {
          this.setScattered(true);
          this.callbacks.onToast('手势识别：张开手掌 · 照片散开环绕星河');
        } else if (g.gesture === 'fist') {
          this.gestureGrabbed = false;
          const nextF = this.cycleFormation();
          const labels: Record<PhotoFormation, string> = {
            helix: '螺旋画廊',
            arc: '电影弧幕',
            sphere: '立体相册球',
            ring: '圣诞星环',
          };
          this.callbacks.onToast(`手势识别：握拳聚合 · 切换为「${labels[nextF]}」`);
        } else if (g.gesture === 'pinch') {
          // 优先抓取「捏合前稳定悬停锁定」的目标，而非捏合帧偏移坐标现算
          const best = this.picker.resolvePinchTarget(g, now);
          if (best !== null && this.cards[best]) {
            this.focusedIdx = best;
            this.gestureGrabbed = true;
            this.clearFocusHoverTooltip();
            this.audio.playCameraShutter();
            this.emitState();
            this.callbacks.onToast(`手势识别：捏合抓取 · 正在欣赏「${this.cards[best].displayTitle}」`);
          } else if (this.focusedIdx === null) {
            this.callbacks.onToast('请先把金色准星移到照片上，待光环亮起后再捏合抓取');
          }
        }
        if (prev === 'pinch' && g.gesture !== 'pinch' && this.gestureGrabbed) {
          this.gestureGrabbed = false;
          this.focusedIdx = null;
          this.emitState();
        }
        this.lastGesture = g.gesture;
      }
    } else {
      // Gentle living gallery drift when no webcam gesture overrides
      if (this.focusedIdx === null) {
        this.cardRoot.rotation.y += safeDt * (this.scattered ? 0.08 : 0.16);
      }
      this.cardRoot.rotation.x = THREE.MathUtils.lerp(this.cardRoot.rotation.x, 0, safeDt * 2);
      this.controls.update();
    }

    // 2. Smooth spring-like positioning & 1956 ornate frame updates
    this.cardRoot.updateMatrixWorld();
    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpHeroLocal.copy(this.camera.position).addScaledVector(this.tmpCamDir, FOCUS_DISTANCE);
    this.tmpInvRoot.copy(this.cardRoot.matrixWorld).invert();
    this.tmpHeroLocal.applyMatrix4(this.tmpInvRoot);

    // 聚焦态视口安全可视范围（预留四角红丝带蝴蝶结与松枝探出边距，避免横图或窄屏裁切）
    const focusVisibleH = 2.0 * FOCUS_DISTANCE * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const focusVisibleW = focusVisibleH * Math.max(0.65, this.camera.aspect);

    for (let idx = 0; idx < this.cards.length; idx++) {
      const card = this.cards[idx];
      const { refs } = card;
      const isFocused = this.focusedIdx === idx;
      const gestureHover = gestureLive && this.focusedIdx === null && this.picker.hoverIdx === idx;
      const pointerHover = !gestureLive && this.focusedIdx === null && this.hoveredIdx === idx;
      const isHover = gestureHover || pointerHover;

      if (isFocused) {
        card.targetPos.copy(this.tmpHeroLocal);
      } else {
        const src = this.scattered ? card.scatterPos : card.basePos;
        card.targetPos.set(
          src.x,
          src.y + Math.sin(elapsed * 1.4 + card.floatPhase) * 0.14,
          src.z
        );
      }

      const speed = isFocused ? 7.8 : 4.2;
      refs.group.position.lerp(card.targetPos, Math.min(1, safeDt * speed));

      // Orientation: face camera cleanly when focused, or gently face viewer in formation
      if (isFocused) {
        refs.group.lookAt(this.camera.position);
      } else {
        this.tmpVec.copy(this.camera.position).applyMatrix4(this.tmpInvRoot);
        this.tmpMatrix.lookAt(this.tmpVec, refs.group.position, this.tmpUp);
        this.tmpQuat.setFromRotationMatrix(this.tmpMatrix);
        refs.group.quaternion.slerp(this.tmpQuat, Math.min(1, safeDt * 4.5));
      }

      // 聚焦态微视差阻尼倾角（±2.7°~3.0°），带动鎏金珠边立体高光与防眩玻璃掠光
      const allowHandParallax = isFocused && gestureLive;
      const allowMouseParallax = isFocused && !gestureLive && this.pointerHovering;
      let parallaxX = 0;
      let parallaxY = 0;
      if (allowHandParallax) {
        parallaxX = g.cursorX * 2 - 1;
        parallaxY = -(g.cursorY * 2 - 1);
      } else if (allowMouseParallax) {
        parallaxX = this.pointerNdc.x;
        parallaxY = this.pointerNdc.y;
      }
      const allowParallax = allowHandParallax || allowMouseParallax;
      const targetTiltY = allowParallax ? THREE.MathUtils.clamp(parallaxX, -1, 1) * (3.0 * Math.PI / 180) : 0;
      const targetTiltX = allowParallax ? THREE.MathUtils.clamp(-parallaxY, -1, 1) * (2.7 * Math.PI / 180) : 0;
      const tiltSmooth = 1 - Math.exp(-safeDt * (isFocused ? 6.5 : 8.8));
      card.tiltX = THREE.MathUtils.lerp(card.tiltX, targetTiltX, tiltSmooth);
      card.tiltY = THREE.MathUtils.lerp(card.tiltY, targetTiltY, tiltSmooth);
      refs.cardGroup.rotation.set(card.tiltX, card.tiltY, 0);

      let focusTargetSc = 2.35;
      if (isFocused) {
        const maxByH = (focusVisibleH * 0.76) / Math.max(0.5, refs.frameOuterH);
        const maxByW = (focusVisibleW * 0.80) / Math.max(0.5, refs.frameOuterW);
        focusTargetSc = Math.min(2.35, maxByH, maxByW);
      }
      const targetScale = isFocused
        ? focusTargetSc
        : this.focusedIdx !== null
          ? BASE_CARD_SCALE * 0.82
          : isHover
            ? BASE_CARD_SCALE * GESTURE_PICK_TUNING.hoverScale
            : BASE_CARD_SCALE;
      const curScale = THREE.MathUtils.lerp(
        refs.group.scale.x,
        targetScale,
        Math.min(1, safeDt * (isFocused ? 8.2 : isHover ? 10 : 6))
      );
      refs.group.scale.setScalar(curScale);

      // 动态分层 renderOrder（聚焦态整体前置，避免装饰角花或微星被背景遮挡）
      const baseOrder = isFocused ? 10 : 2;
      refs.haloMesh.renderOrder = baseOrder;
      refs.backMesh.renderOrder = baseOrder + 1;
      refs.photoMesh.renderOrder = baseOrder + 2;
      refs.matCardMesh.renderOrder = baseOrder + 2;
      refs.filletMesh.renderOrder = baseOrder + 3;
      refs.frameMesh.renderOrder = baseOrder + 3;
      refs.plaqueMesh.renderOrder = baseOrder + 4;
      refs.badgeMesh.renderOrder = baseOrder + 4;
      for (let k = 0; k < refs.decorMeshes.length; k++) {
        refs.decorMeshes[k].renderOrder = baseOrder + 5;
      }
      refs.cornerSparkPoints.renderOrder = baseOrder + 6;

      // 各层典藏相框材质与呼吸微星动态校准（同步水晶球 3.9 质感，严防 Bloom 发白）
      refs.frameMat.emissiveIntensity = isFocused ? 0.13 : isHover ? 0.115 : 0.095;
      refs.matCardMat.emissiveIntensity = isFocused ? 0.30 : 0.26;
      refs.filletMat.emissiveIntensity = isFocused ? 0.15 : isHover ? 0.13 : 0.10;
      for (let k = 0; k < refs.decorMats.length; k++) {
        refs.decorMats[k].emissiveIntensity = isFocused ? 0.24 : 0.19;
      }
      refs.badgeMat.emissiveIntensity = isFocused ? 0.24 : 0.19;
      refs.plaqueMat.emissiveIntensity = isFocused ? 0.17 : 0.13;

      refs.photoMat.uniforms.uDimVignette.value = isFocused ? 0.045 : 0.10;
      (refs.photoMat.uniforms.uTilt.value as THREE.Vector2).set(card.tiltX, card.tiltY);
      refs.photoMat.uniforms.uGlassSheen.value = isFocused ? 1.0 : 0.45;

      refs.haloMat.uniforms.uOpacity.value = isFocused ? 0.15 : isHover ? 0.13 : 0.07;

      const spU = refs.cornerSparkMat.uniforms;
      spU.uTime.value = elapsed + card.floatPhase;
      spU.uOpacity.value = isFocused ? 0.78 : isHover ? 0.56 : 0.36;
    }

    // 3. 更新手势 HUD 准星状态
    if (gestureLive) {
      const hover = this.picker.hoverIdx;
      this.cursorHud.update(
        g,
        {
          hoverLabel: hover !== null && this.cards[hover] ? this.cards[hover].displayTitle : null,
          grabbed: this.gestureGrabbed && this.focusedIdx !== null,
        },
        safeDt
      );
    } else {
      if (this.picker.hoverIdx !== null || this.picker.lockedIdx !== null) this.picker.reset();
      this.cursorHud.hide();
    }
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleRectInvalidate);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.unsubscribePhotos();
    this.disposeCards();
    this.controls.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
  }
}
