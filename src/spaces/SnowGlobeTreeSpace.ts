import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  GestureKind,
  InteractiveMeta,
  PhotoItem,
  QualityConfig,
  SnowGlobeMode,
  SnowGlobeThemeId,
  SpaceController,
} from '../types';
import type { SceneFilmConfig } from '../core/PostProcessing';
import type { PhotoStore } from '../storage/PhotoStore';
import type { ProceduralTextureLibrary } from '../materials/ProceduralTextures';
import type { HandGestureController } from '../gesture/HandGestureController';
import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import {
  GESTURE_PICK_TUNING,
  GesturePhotoPicker,
  gestureEdgePush,
  type PickCandidate,
} from '../gesture/GesturePhotoPicker';
import { GestureCursorHud } from '../gesture/GestureCursorHud';
import { SnowGlobeThemeEngine, SNOW_GLOBE_THEMES } from './snowglobe/SnowGlobeThemes';
import { SnowGlobeBackdrop } from './snowglobe/SnowGlobeBackdrop';
import {
  buildSnowGlobeLayouts,
  populateTextLayout,
  type SnowGlobeParticleAttributes,
} from './snowglobe/SnowGlobeLayouts';
import {
  SnowGlobeAccents,
  createFinePhotoCard,
  type FinePhotoFrameRefs,
} from './snowglobe/SnowGlobeAccents';
import { EntranceHeroComets, SupernovaBurstSystem } from './snowglobe/SnowGlobeEntranceFx';

/** 悬浮相片半宽/半高（对齐 createFinePhotoCard 尺寸） */
const GLOBE_PHOTO_HALF_W = 0.58;
const GLOBE_PHOTO_HALF_H = 0.56;

const MAX_GLOBE_PARTICLES = 40000;
const WISP_COUNT = 5;
const WISP_TRAIL_POINTS = 42;
const POINTER_TRAIL_POINTS = 28;
const ENTRANCE_DURATION = 11.5;
const DEFAULT_CAMERA_FOV = 45.0;
const DEFAULT_TREE_LOOK_Y = 0.72;
const DEFAULT_TREE_CAM_Y = 0.78;

/** 自动导入原始系统文件名识别正则（命中后前端悬停提示自动美化，用户自定义标题原样显示） */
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

interface FloatingTreePhoto {
  photo: PhotoItem;
  displayTitle: string;
  refs: FinePhotoFrameRefs;
  treePos: THREE.Vector3;
  galaxyPos: THREE.Vector3;
  phase: number;
  aspect: number;
  /** 0 = 树上清透星辰记忆泡态，1 = 1956 典藏相框态 */
  cardBlend: number;
  /** 0..1 鼠标/手势悬停放大与圆形羽化显影进度 */
  hoverBlend: number;
  /** 记忆泡流光环连续相位（避免悬停加速时产生相位跳变） */
  orbSpinPhase: number;
  /** 内部环绕星尘连续公转相位 */
  orbDustPhase: number;
  /** 聚焦态鼠标微视差阻尼倾角（弧度） */
  tiltX: number;
  tiltY: number;
}

export interface SnowGlobeCallbacks {
  onStateChange?: (state: {
    mode: SnowGlobeMode;
    theme: SnowGlobeThemeId;
    auroraEnabled: boolean;
    customText: string;
    focusedPhoto: PhotoItem | null;
  }) => void;
  onEntranceCinemaChange?: (inCinema: boolean) => void;
  onToast: (message: string) => void;
}

/**
 * 3 束游离盘旋上升的「星轨流光精灵」系统（Single Draw Call · 零 GC）：
 * 沿树冠外缘或星河外环缓慢螺旋盘升，自带丝滑渐逝星尘拖尾，色阶严格对齐当前电影主题。
 */
class OrbitingLightWisps {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly positions: Float32Array;
  private readonly progressAttr: Float32Array;
  private readonly headFlags: Float32Array;

  constructor(theme: SnowGlobeThemeEngine) {
    const total = WISP_COUNT * WISP_TRAIL_POINTS;
    this.positions = new Float32Array(total * 3);
    this.progressAttr = new Float32Array(total);
    this.headFlags = new Float32Array(total);

    for (let w = 0; w < WISP_COUNT; w++) {
      for (let s = 0; s < WISP_TRAIL_POINTS; s++) {
        const idx = w * WISP_TRAIL_POINTS + s;
        // 0 = 精灵头部，1 = 尾端消散
        this.progressAttr[idx] = s / (WISP_TRAIL_POINTS - 1);
        this.headFlags[idx] = s === 0 ? 1 : 0;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geom.setAttribute('aTrail', new THREE.BufferAttribute(this.progressAttr, 1));
    geom.setAttribute('aIsHead', new THREE.BufferAttribute(this.headFlags, 1));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uRibbonColor: { value: c.particleRibbon.clone() },
        uSparkColor: { value: c.particleSpark.clone() },
        uOpacity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aTrail;
        attribute float aIsHead;
        uniform float uPixelRatio;
        varying float vTrail;
        varying float vIsHead;

        void main() {
          vTrail = aTrail;
          vIsHead = aIsHead;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(4.5, -mv.z);
          float baseSz = aIsHead > 0.5 ? 3.5 : mix(2.3, 0.72, pow(aTrail, 0.72));
          float persp = pow(20.0 / dist, 0.58) * 2.15;
          float maxPt = (aIsHead > 0.5 ? 11.0 : 6.2) * uPixelRatio;
          gl_PointSize = clamp(baseSz * uPixelRatio * persp, 1.6 * uPixelRatio, maxPt);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRibbonColor;
        uniform vec3 uSparkColor;
        uniform float uOpacity;
        varying float vTrail;
        varying float vIsHead;

        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.16, d);

          float core = exp(-d * d * 26.0);
          float halo = exp(-d * d * 10.5) * 0.26 * radialZero;
          float crossRay = 0.0;
          if (vIsHead > 0.5) {
            float rx = exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 6.8);
            float ry = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 6.8);
            crossRay = (rx + ry) * 0.36 * smoothstep(0.48, 0.18, d);
          }

          float tailFade = pow(1.0 - vTrail, 1.85);
          float intensity = (core * 0.78 + halo + crossRay) * radialZero * tailFade * uOpacity;
          if (intensity < 0.004) discard;

          vec3 col = mix(uRibbonColor, uSparkColor, vIsHead > 0.5 ? 0.80 : (1.0 - vTrail) * 0.45);
          // AdditiveBlending (SRC_ALPHA, ONE)：直接输出线性辐射度，alpha=1.0 杜绝双乘衰减
          gl_FragColor = vec4(col * min(intensity, 1.05), 1.0);
        }
      `,
    });

    this.points = new THREE.Points(geom, mat);
    this.points.renderOrder = 4;
    this.points.frustumCulled = false;
    this.points.userData.ignoreAO = true;
  }

  update(
    elapsed: number,
    theme: SnowGlobeThemeEngine,
    mode: SnowGlobeMode,
    visibility: number
  ): void {
    const c = theme.colors;
    const mat = this.points.material;
    (mat.uniforms.uRibbonColor.value as THREE.Color).copy(c.ribbonAccent);
    (mat.uniforms.uSparkColor.value as THREE.Color).copy(c.particleSpark);

    const effectiveVis = visibility * (1 - theme.letterSoften * 0.72);
    this.points.visible = effectiveVis > 0.02;
    if (!this.points.visible) return;

    const isTreeLike = mode === 'tree';
    const isText = mode === 'text';
    mat.uniforms.uOpacity.value = effectiveVis * (isText ? 0.46 : 0.88);

    for (let w = 0; w < WISP_COUNT; w++) {
      const phaseOffset = (w / WISP_COUNT) * Math.PI * 2;
      const cycleSpeed = 0.115 + w * 0.017;

      for (let s = 0; s < WISP_TRAIL_POINTS; s++) {
        const idx = (w * WISP_TRAIL_POINTS + s) * 3;
        const lagTime = elapsed - s * 0.036;

        if (isTreeLike) {
          // 沿圣诞树外轮廓自下而上盘旋攀升，再从暗镜星海重新升起
          const rawCycle = (lagTime * cycleSpeed + w * (1 / WISP_COUNT)) % 1;
          const u = rawCycle < 0 ? rawCycle + 1 : rawCycle;
          const y = -5.45 + u * 11.45;
          const coneR = Math.pow(1 - u, 1.02) * 5.25 + 0.45;
          const flutter = Math.sin(lagTime * 2.4 + w * 2.1 + s * 0.15) * 0.22;
          const r = coneR + flutter;
          const theta = (w % 2 === 0 ? 1 : -1) * u * Math.PI * 2 * 3.1 + phaseOffset + lagTime * 0.28;

          this.positions[idx] = Math.cos(theta) * r;
          this.positions[idx + 1] = y;
          this.positions[idx + 2] = Math.sin(theta) * r;
        } else {
          // 星河 / 雪花 / 星云球 / 粒子字：优雅环绕的椭圆星轨精灵
          const orbitR = isText ? 8.8 + w * 0.9 : 6.4 + w * 1.45;
          const theta = lagTime * (0.48 + w * 0.11) + phaseOffset;
          const tilt = (w - 1) * 0.46;
          const ox = Math.cos(theta) * orbitR;
          const oz = Math.sin(theta) * orbitR;
          const oy = Math.sin(theta * 2.0 + w) * 1.15;

          this.positions[idx] = ox;
          this.positions[idx + 1] = oy * Math.cos(tilt) - oz * Math.sin(tilt);
          this.positions[idx + 2] = oy * Math.sin(tilt) + oz * Math.cos(tilt);
        }
      }
    }

    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  resize(pixelRatio: number): void {
    this.points.material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/**
 * 3D 指尖 / 鼠标「星尘魔杖光丝拖尾」（Single Draw Call · 零 GC）：
 * 随鼠标滑过或摄像头单指拨动，在 3D 星尘中留下一道细若游丝的同主题流光涟漪轨迹。
 */
class PointerRibbonTrail {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly positions = new Float32Array(POINTER_TRAIL_POINTS * 3);
  private readonly ages = new Float32Array(POINTER_TRAIL_POINTS);
  private head = 0;
  private emitAcc = 0;

  constructor(theme: SnowGlobeThemeEngine) {
    this.ages.fill(99);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geom.setAttribute('aAge', new THREE.BufferAttribute(this.ages, 1));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uRibbonColor: { value: c.particleRibbon.clone() },
        uSparkColor: { value: c.particleSpark.clone() },
      },
      vertexShader: /* glsl */ `
        attribute float aAge;
        uniform float uPixelRatio;
        varying float vLife;

        void main() {
          vLife = clamp(1.0 - aAge / 0.52, 0.0, 1.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float sz = mix(0.6, 4.4, pow(vLife, 0.7));
          gl_PointSize = clamp(sz * uPixelRatio * (38.0 / max(4.0, -mv.z)), 0.0, 22.0) * step(0.01, vLife);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uRibbonColor;
        uniform vec3 uSparkColor;
        varying float vLife;

        void main() {
          if (vLife < 0.01) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.18, d);
          float core = exp(-d * d * 28.0) * radialZero;
          float alpha = core * pow(vLife, 1.65) * 0.72;
          if (alpha < 0.004) discard;
          vec3 col = mix(uRibbonColor, uSparkColor, vLife * 0.65);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    this.points = new THREE.Points(geom, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.userData.ignoreAO = true;
  }

  reset(): void {
    this.ages.fill(99);
    (this.points.geometry.getAttribute('aAge') as THREE.BufferAttribute).needsUpdate = true;
  }

  update(
    dt: number,
    theme: SnowGlobeThemeEngine,
    active: boolean,
    localPos: THREE.Vector3,
    speed: number
  ): void {
    const c = theme.colors;
    const mat = this.points.material;
    (mat.uniforms.uRibbonColor.value as THREE.Color).copy(c.particleRibbon);
    (mat.uniforms.uSparkColor.value as THREE.Color).copy(c.particleSpark);

    let anyAlive = false;
    for (let i = 0; i < POINTER_TRAIL_POINTS; i++) {
      if (this.ages[i] < 1.2) {
        this.ages[i] += dt;
        // 拖尾微粒轻轻上浮漂散
        this.positions[i * 3 + 1] += dt * 0.28;
        if (this.ages[i] < 0.55) anyAlive = true;
      }
    }

    if (active && speed > 0.06 && localPos.y < 500) {
      this.emitAcc += dt;
      if (this.emitAcc >= 0.014) {
        this.emitAcc = 0;
        const idx = this.head;
        this.head = (this.head + 1) % POINTER_TRAIL_POINTS;
        this.positions[idx * 3] = localPos.x + (Math.random() - 0.5) * 0.08;
        this.positions[idx * 3 + 1] = localPos.y + (Math.random() - 0.5) * 0.08;
        this.positions[idx * 3 + 2] = localPos.z + (Math.random() - 0.5) * 0.08;
        this.ages[idx] = 0;
        anyAlive = true;
      }
    }

    this.points.visible = anyAlive;
    if (anyAlive) {
      (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.points.geometry.getAttribute('aAge') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  resize(pixelRatio: number): void {
    this.points.material.uniforms.uPixelRatio.value = Math.min(pixelRatio, 2);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

export class SnowGlobeTreeSpace implements SpaceController {
  readonly id = 'snowGlobeSpace' as const;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly bloomConfig = { threshold: 0.78, strength: 0.52, radius: 0.56 };
  readonly aoConfig = {
    enabled: false,
    radius: 0.5,
    distanceExponent: 1.8,
    thickness: 1.0,
    blendIntensity: 0,
  };

  private readonly domElement: HTMLElement;
  private readonly controls: OrbitControls;
  private readonly photoStore: PhotoStore;
  private readonly gestureController: HandGestureController;
  private readonly audio: ChristmasAudioEngine;
  private readonly callbacks: SnowGlobeCallbacks;

  private readonly themeEngine = new SnowGlobeThemeEngine('warmGold');
  private savedUserTheme: SnowGlobeThemeId = 'warmGold';
  private readonly filmConfig: SceneFilmConfig = {
    vignette: 0.34,
    warmth: 0.026,
    shadowTint: [-0.008, -0.004, 0.012],
    contrast: 1.03,
  };

  private readonly backdrop: SnowGlobeBackdrop;
  private readonly accents: SnowGlobeAccents;
  private readonly wisps: OrbitingLightWisps;
  private readonly pointerTrail: PointerRibbonTrail;
  private readonly heroComets: EntranceHeroComets;
  private readonly supernovaBurst: SupernovaBurstSystem;
  private readonly worldPivot = new THREE.Group();

  // 场景主题跟随灯光 + 领航彗星实时追光
  private readonly ambientLight: THREE.AmbientLight;
  private readonly keyLight: THREE.PointLight;
  private readonly rimLight: THREE.PointLight;
  private readonly floorBounceLight: THREE.PointLight;
  private readonly cometLight: THREE.PointLight;

  // 40K GPU 分型粒子系统（Single Draw Call）
  private readonly layoutData: SnowGlobeParticleAttributes;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMat: THREE.ShaderMaterial;
  private readonly particlePoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly currentFromPositions: Float32Array;
  private readonly currentToPositions: Float32Array;
  private morphProgress = 1.0;

  // 悬浮琉璃记忆球 / 鎏金相片画廊
  private treePhotos: FloatingTreePhoto[] = [];
  private readonly photoGroup = new THREE.Group();
  private interactiveMeshes: THREE.Object3D[] = [];
  private focusedPhotoIdx: number | null = null;
  private hoveredPhotoIdx: number | null = null;
  private photoCycleQueue: number[] = [];
  private lastCycledPhotoIdx: number | null = null;

  // 状态与交互控制
  private mode: SnowGlobeMode = 'tree';
  private auroraEnabled = true;
  private customText = 'NOEL 1956';
  private treeAccentFactor = 1.0;
  private modePoolSpread = 1.0;
  private active = false;

  // 11.5s 电影级「极夜创世」五幕出场状态机
  // （极夜破镜 → 双龙织树边升边拉远 → 全景退位与树顶 1.5s 屏息聚能 → 顶星加冕全景爆燃 → 黄金全景巡礼定格）
  private entrance = {
    active: false,
    elapsed: 0,
    duration: ENTRANCE_DURATION,
    progress: 1.0,
    cameraOwned: false,
    impactTriggered: false,
    guideMeteor1Triggered: false,
    guideMeteor2Triggered: false,
    crownTriggered: false,
    ignitionAudioPlayed: false,
    armedDeferred: false,
    waitingReveal: false,
    holdRemaining: 0,
    currentRoll: 0,
    rollRecovering: false,
    fovRecovering: false,
  };
  private entranceCinemaActive = false;

  // 待机自下而上呼吸星光波
  private breathWaveCycle = 0;

  // 指针 / 指尖 3D 星尘涡流交互力场状态（同时支持鼠标悬停划过与阶段 5 摄像头手势）
  private readonly pointerRaycaster = new THREE.Raycaster();
  private readonly pointerPlane = new THREE.Plane();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly pointerWorld = new THREE.Vector3(0, 999, 0);
  private readonly pointerLocal = new THREE.Vector3(0, 999, 0);
  private readonly prevPointerLocal = new THREE.Vector3(0, 999, 0);
  private readonly pointerVelLocal = new THREE.Vector3();
  private pointerHovering = false;
  private pointerForceStrength = 0;

  // 惯性旋转与手掌张力预留通道（阶段 5 全面接管升级）
  private pivotVelY = 0;
  private pivotTiltX = 0;
  private gestureTension = 0;
  private themeCycleCooldownUntil = 0;

  // 手势交互拾取器与准星 HUD
  private lastGesture: GestureKind = 'none';
  private pinchToggleCooldownUntil = 0;
  private readonly picker = new GesturePhotoPicker();
  private pickCandidates: PickCandidate[] = [];
  private readonly cursorHud = GestureCursorHud.shared();
  private readonly unsubscribePhotos: () => void;

  // 零 GC 复用临时对象
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly tmpHeroLocal = new THREE.Vector3();
  private readonly tmpInvPivot = new THREE.Matrix4();
  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpLookPos = new THREE.Vector3();
  private readonly tmpFrameTint = new THREE.Color();
  private readonly tmpMatCardColor = new THREE.Color();
  private readonly tmpMatCardEmissive = new THREE.Color();
  private readonly tmpFilletColor = new THREE.Color();
  private readonly tmpPlaqueColor = new THREE.Color();
  private readonly tmpDecorTint = new THREE.Color();
  private readonly matIvoryDiffuseBase = new THREE.Color(0xbab0a0);
  private readonly matIvoryEmissiveBase = new THREE.Color(0xe5dbc8);
  private readonly plaqueWarmBase = new THREE.Color(0xf6ebd4);
  private readonly decorNeutralBase = new THREE.Color(0xf4eee6);

  // S10 平安夜四幕终章导演相机引擎
  private finaleCinema: {
    active: boolean;
    stage: 'none' | 'introTree' | 'textShowcase' | 'galaxyPhotos' | 'letterBackdrop';
    elapsed: number;
    stageElapsed: number;
    stageDuration: number;
    wordIndex: number;
    wordTotal: number;
    camPos: THREE.Vector3;
    lookPos: THREE.Vector3;
    desiredCamPos: THREE.Vector3;
    desiredLookPos: THREE.Vector3;
    desiredFov: number;
    roll: number;
  } = {
    active: false,
    stage: 'none',
    elapsed: 0,
    stageElapsed: 0,
    stageDuration: 3.2,
    wordIndex: 0,
    wordTotal: 2,
    camPos: new THREE.Vector3(0, DEFAULT_TREE_CAM_Y, 25.2),
    lookPos: new THREE.Vector3(0, DEFAULT_TREE_LOOK_Y, 0),
    desiredCamPos: new THREE.Vector3(0, DEFAULT_TREE_CAM_Y, 25.2),
    desiredLookPos: new THREE.Vector3(0, DEFAULT_TREE_LOOK_Y, 0),
    desiredFov: DEFAULT_CAMERA_FOV,
    roll: 0,
  };

  private readonly handlePointerMove: (ev: PointerEvent) => void;
  private readonly handlePointerLeave: () => void;
  private readonly handlePointerDown: (ev: PointerEvent) => void;
  private readonly handlePointerUp: (ev: PointerEvent) => void;
  private readonly handleControlStart: () => void;
  private readonly handleRectInvalidate = (): void => {
    this.rectDirty = true;
  };
  private cachedRect: DOMRect | null = null;
  private rectDirty = true;
  private lastPointerClientX = -1;
  private lastPointerClientY = -1;
  private focusDismissArmed = false;
  private focusDownX = 0;
  private focusDownY = 0;

  constructor(
    domElement: HTMLElement,
    envMap: THREE.Texture,
    _textures: ProceduralTextureLibrary,
    photoStore: PhotoStore,
    gestureController: HandGestureController,
    audio: ChristmasAudioEngine,
    quality: QualityConfig,
    callbacks: SnowGlobeCallbacks
  ) {
    this.domElement = domElement;
    this.photoStore = photoStore;
    this.gestureController = gestureController;
    this.audio = audio;
    this.callbacks = callbacks;

    this.camera = new THREE.PerspectiveCamera(DEFAULT_CAMERA_FOV, window.innerWidth / window.innerHeight, 0.1, 240);
    const initialFullDist = this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV);
    this.camera.position.set(0, DEFAULT_TREE_CAM_Y, initialFullDist);

    this.scene.environment = envMap;
    this.scene.background = this.themeEngine.colors.skyZenith.clone();
    this.scene.fog = new THREE.FogExp2(this.themeEngine.colors.fogColor.getHex(), 0.0042);
    this.themeEngine.writeFilmConfig(this.filmConfig);
    this.scene.userData.filmConfig = this.filmConfig;
    this.scene.userData.bloomConfig = this.bloomConfig;

    // 轨道控制器：柔和阻尼 + 宽阔缩放视距（放宽至 44.0 避免自适应全景距被钳制），任何操作立即无损接管出场镜头
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 7.2;
    this.controls.maxDistance = 44.0;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.target.set(0, DEFAULT_TREE_LOOK_Y, 0);
    this.controls.enabled = false;

    this.handleControlStart = () => {
      if (this.entrance.waitingReveal) {
        this.ignitePendingEntrance();
      }
      if (this.entrance.cameraOwned) {
        this.interruptEntranceCamera();
      }
    };
    this.controls.addEventListener('start', this.handleControlStart);

    // 实时鼠标指针跟踪，用于 3D 星尘涡流拨动与聚焦态相框微视差倾角（仅在水晶球空间激活时工作，缓存画布矩形避免重排）
    this.handlePointerMove = (ev: PointerEvent) => {
      if (!this.active || this.finaleCinema.active) return;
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
      this.hoveredPhotoIdx = null;
      this.focusDismissArmed = false;
    };
    // 聚焦展开期间隐藏交互气泡以防遮挡人物，同时允许再次轻点相框或空白优雅收拢（拖拽旋转不误关）
    this.handlePointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || !this.active || this.finaleCinema.active) {
        this.focusDismissArmed = false;
        return;
      }
      this.focusDismissArmed = this.focusedPhotoIdx !== null;
      this.focusDownX = ev.clientX;
      this.focusDownY = ev.clientY;
    };
    this.handlePointerUp = (ev: PointerEvent) => {
      if (!this.focusDismissArmed) return;
      this.focusDismissArmed = false;
      if (ev.button !== 0 || !this.active || this.finaleCinema.active || this.focusedPhotoIdx === null) return;
      const dist = Math.hypot(ev.clientX - this.focusDownX, ev.clientY - this.focusDownY);
      if (dist > 6) return;
      this.focusedPhotoIdx = null;
      this.hoveredPhotoIdx = null;
      this.audio.playSwitchClick();
      this.emitState();
    };
    this.domElement.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.domElement.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
    this.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    this.domElement.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('resize', this.handleRectInvalidate, { passive: true });

    // 克制三点电影光（服务棱面珠宝微晶、镂空八芒顶星与纤细相框）
    const c = this.themeEngine.colors;
    this.ambientLight = new THREE.AmbientLight(c.ambientColor.getHex(), 0.58);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.PointLight(c.keyLightColor.getHex(), 4.2, 34, 1.5);
    this.keyLight.position.set(4.5, 8.2, 7.5);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(c.rimLightColor.getHex(), 2.3, 34, 1.5);
    this.rimLight.position.set(-6.5, 4.5, -7.2);
    this.scene.add(this.rimLight);

    this.floorBounceLight = new THREE.PointLight(c.floorPool.getHex(), 2.8, 26, 1.5);
    this.floorBounceLight.position.set(0, -4.6, 2.2);
    this.scene.add(this.floorBounceLight);

    this.cometLight = new THREE.PointLight(c.starCore.getHex(), 0, 26, 1.4);
    this.cometLight.position.set(0, -5.5, 0);
    this.worldPivot.add(this.cometLight);

    // 1. 电影级背景深空、FBM 丝绸极光、流星与树底暗镜星海
    this.backdrop = new SnowGlobeBackdrop(this.themeEngine);
    this.scene.add(this.backdrop.group);

    // 2. 旋转舞台主节点
    this.scene.add(this.worldPivot);

    // 3. 40K 分型 GPU 粒子引擎
    this.layoutData = buildSnowGlobeLayouts(MAX_GLOBE_PARTICLES, this.customText);
    this.currentFromPositions = new Float32Array(this.layoutData.layouts.tree);
    this.currentToPositions = new Float32Array(this.layoutData.layouts.tree);

    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.currentFromPositions, 3));
    this.particleGeo.setAttribute('aTarget', new THREE.BufferAttribute(this.currentToPositions, 3));
    this.particleGeo.setAttribute('aBirth', new THREE.BufferAttribute(this.layoutData.birthPositions, 3));
    this.particleGeo.setAttribute('aKind', new THREE.BufferAttribute(this.layoutData.kinds, 1));
    this.particleGeo.setAttribute('aColorRole', new THREE.BufferAttribute(this.layoutData.colorRoles, 1));
    this.particleGeo.setAttribute('aSize', new THREE.BufferAttribute(this.layoutData.sizes, 1));
    this.particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.layoutData.phases, 1));
    this.particleGeo.setAttribute('aDelay', new THREE.BufferAttribute(this.layoutData.delays, 1));

    this.particleMat = this.createParticleShaderMaterial(quality);
    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.particlePoints.renderOrder = 2;
    this.particlePoints.userData.ignoreAO = true;
    this.worldPivot.add(this.particlePoints);

    // 4. 96 颗微缩切面珠宝微晶 & 双层纤薄镂空八芒光环顶星
    this.accents = new SnowGlobeAccents(this.themeEngine);
    this.worldPivot.add(this.accents.group);

    // 5. 5 束游离盘旋星轨流光精灵 + 3D 指尖魔杖拖尾 + 出场双龙彗星 + 超新星高空礼花星雨
    this.wisps = new OrbitingLightWisps(this.themeEngine);
    this.worldPivot.add(this.wisps.points);

    this.pointerTrail = new PointerRibbonTrail(this.themeEngine);
    this.worldPivot.add(this.pointerTrail.points);

    this.heroComets = new EntranceHeroComets(this.themeEngine);
    this.worldPivot.add(this.heroComets.points);

    this.supernovaBurst = new SupernovaBurstSystem(this.themeEngine);
    this.worldPivot.add(this.supernovaBurst.points);

    // 6. 超纤细鎏金悬浮相片画廊
    this.worldPivot.add(this.photoGroup);
    this.unsubscribePhotos = this.photoStore.subscribe((photos) => this.rebuildFloatingPhotos(photos));

    this.applyQuality(quality);
  }

  private createParticleShaderMaterial(quality: QualityConfig): THREE.ShaderMaterial {
    const c = this.themeEngine.colors;
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 1.0 },
        uEntrance: { value: 1.0 },
        uSpiralClimb: { value: 1.0 },
        uStarBurst: { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, quality.maxDpr) },
        uColShadow: { value: c.particleShadow.clone() },
        uColBase: { value: c.particleBase.clone() },
        uColPrimary: { value: c.particlePrimary.clone() },
        uColRibbon: { value: c.particleRibbon.clone() },
        uColAccent: { value: c.ribbonAccent.clone() },
        uColSpark: { value: c.particleSpark.clone() },
        uColTrunk: { value: c.treeTrunk.clone() },
        uBreathWaveY: { value: -0.3 },
        uTreeMode: { value: 1.0 },
        uTextMode: { value: 0.0 },
        uTension: { value: 0.0 },
        uPulseProgress: { value: 0.0 },
        uPulseIntensity: { value: 0.0 },
        uPulseColor: { value: c.particleRibbon.clone() },
        uPointerPos: { value: new THREE.Vector3(0, 999, 0) },
        uPointerVel: { value: new THREE.Vector3() },
        uPointerStrength: { value: 0.0 },
        uSoften: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aTarget;
        attribute vec3 aBirth;
        attribute float aKind;
        attribute float aColorRole;
        attribute float aSize;
        attribute float aPhase;
        attribute float aDelay;

        uniform float uTime;
        uniform float uMorph;
        uniform float uEntrance;
        uniform float uSpiralClimb;
        uniform float uStarBurst;
        uniform float uPixelRatio;
        uniform float uBreathWaveY;
        uniform float uTreeMode;
        uniform float uTextMode;
        uniform float uTension;
        uniform float uPulseProgress;
        uniform float uPulseIntensity;
        uniform vec3 uPointerPos;
        uniform vec3 uPointerVel;
        uniform float uPointerStrength;

        varying float vKind;
        varying float vColorRole;
        varying float vTwinkle;
        varying float vWaveBoost;
        varying float vPulseBoost;
        varying float vPointerGlow;
        varying float vEntranceVis;
        varying float vTipDamp;
        varying float vPhase;
        varying float vNormH;
        varying float vAngle;
        varying float vPointSize;
        varying float vDistBoost;

        void main() {
          // 1. 形态丝滑切变（含黄金螺旋切向过渡）
          float m = smoothstep(0.0, 1.0, uMorph);
          vec3 pos = mix(position, aTarget, m);
          float swirlEnv = sin(m * 3.14159265);
          if (swirlEnv > 0.001) {
            float swirlAng = swirlEnv * (0.68 + fract(aPhase) * 0.45);
            float cs = cos(swirlAng);
            float sn = sin(swirlAng);
            pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
            pos.y += swirlEnv * sin(aPhase * 3.0) * 0.35;
          }

          // 2. 五幕史诗出场：双龙领航彗星掠过该高度瞬间，粒子由核心螺旋爆裂外扩再弹性落定！
          float entranceBoost = 0.0;
          float entranceVis = 1.0;
          if (uEntrance < 0.999) {
            float localE = clamp((uSpiralClimb - aDelay * 0.88 + 0.02) / 0.22, 0.0, 1.0);
            float ease = 1.0 - pow(max(0.0, 1.0 - localE), 3.2);
            entranceVis = smoothstep(0.0, 0.14, localE);

            vec3 born = mix(aBirth, pos, ease);
            float burstArch = max(0.0, sin(localE * 3.14159265));
            float overshoot = 1.0 + burstArch * (0.24 + fract(aPhase * 1.9) * 0.18);
            born.xz *= overshoot;
            born.y += burstArch * (0.55 + fract(aPhase) * 0.45);

            float vortexAng = pow(max(0.0, 1.0 - ease), 1.75) * (4.2 + fract(aPhase) * 2.4);
            float cv = cos(vortexAng);
            float sv = sin(vortexAng);
            born.xz = mat2(cv, -sv, sv, cv) * born.xz;
            pos = born;

            entranceBoost = pow(burstArch, 0.75) * 1.15;
          }

          // 2b. 顶星超新星加冕瞬间（u=0.65）：自树顶向树底横扫一道璀璨黄金洗礼波
          float normH = clamp((pos.y + 5.45) / 11.2, 0.0, 1.0);
          float crownWave = 0.0;
          if (uStarBurst > 0.002) {
            float downFront = 1.0 - clamp((uEntrance - 0.65) / 0.19, 0.0, 1.0);
            float dCrown = abs(normH - downFront);
            crownWave = exp(-dCrown * dCrown * 18.0) * uStarBurst;
            pos.xz *= 1.0 + crownWave * 0.045 * uTreeMode;
          }

          // 3. 诗意待机微动（文字模式严守清晰稳态，树/星河/雪花温柔呼吸）
          float motionScale = mix(1.0, 0.14, uTextMode);
          if (aKind > 3.5) {
            float drift = sin(uTime * 0.65 + aPhase) * 0.24 * motionScale;
            float rise = (fract(uTime * 0.042 + aPhase * 0.15915) - 0.5) * 1.25 * uTreeMode;
            pos.x += drift;
            pos.y += rise + cos(uTime * 0.52 + aPhase * 1.3) * 0.15 * motionScale;
            pos.z += cos(uTime * 0.61 + aPhase) * 0.24 * motionScale;
          } else if (aKind > 1.5 && aKind < 2.5) {
            pos.y += sin(uTime * 1.45 + aPhase * 2.0 + pos.y * 0.6) * 0.065 * motionScale;
          } else {
            pos.x += sin(uTime * 0.72 + aPhase) * 0.045 * motionScale;
            pos.y += cos(uTime * 0.88 + aPhase * 1.2) * 0.052 * motionScale;
            pos.z += sin(uTime * 0.64 + aPhase * 0.8) * 0.045 * motionScale;
          }

          // 4. 手掌开合度连续星尘呼吸张力
          if (abs(uTension) > 0.002) {
            float radialLen = length(pos) + 0.001;
            vec3 radialDir = pos / radialLen;
            float spreadAmp = (0.35 + fract(aPhase * 1.7) * 0.65) * uTension;
            pos += radialDir * spreadAmp * mix(1.0, 0.28, uTextMode);
          }

          // 5. 自下而上螺旋呼吸星光波
          float waveDist = abs(normH - uBreathWaveY);
          float waveBoost = exp(-waveDist * waveDist * 32.0) * (1.0 - uTextMode * 0.65) + crownWave * 1.25;
          pos.xz *= 1.0 + waveBoost * 0.022 * uTreeMode;

          // 6. 主题换色中心扩散流光脉冲波
          float pulseBoost = 0.0;
          if (uPulseIntensity > 0.002) {
            float distFromCore = length(pos * vec3(0.85, 0.62, 0.85));
            float waveRadius = mix(0.2, 13.5, uPulseProgress);
            float shell = exp(-pow((distFromCore - waveRadius) * 0.82, 2.0));
            pulseBoost = shell * uPulseIntensity;
            pos += normalize(pos + vec3(0.0001)) * pulseBoost * 0.18 * motionScale;
          }

          // 7. 3D 指针 / 指尖星尘涡流斥力与微光拨动场
          float pointerGlow = 0.0;
          if (uPointerStrength > 0.004) {
            vec3 toP = pos - uPointerPos;
            float d2 = dot(toP, toP);
            float radius = 2.85;
            if (d2 < radius * radius) {
              float d = sqrt(d2) + 0.001;
              float falloff = pow(1.0 - d / radius, 2.0) * uPointerStrength;
              vec3 repelDir = toP / d;
              vec3 swirlDir = normalize(cross(repelDir, vec3(0.0, 0.0, 1.0)) + vec3(0.0001, 0.0001, 0.0));
              float pushScale = mix(1.0, 0.32, uTextMode);
              pos += repelDir * (falloff * 0.72 * pushScale)
                   + swirlDir * (falloff * 0.46 * pushScale)
                   + uPointerVel * (falloff * 0.26 * pushScale);
              pointerGlow = falloff;
            }
          }

          // 8. 闪烁节奏
          float twSpeed = aKind > 2.5 && aKind < 3.5 ? 3.2 : 1.65;
          float twBase = aKind > 2.5 && aKind < 3.5 ? 0.36 : 0.68;
          float tw = twBase + (1.0 - twBase) * (0.5 + 0.5 * sin(uTime * twSpeed + aPhase * 4.0));

          vKind = aKind;
          vColorRole = aColorRole;
          vTwinkle = tw + entranceBoost * 0.72;
          vWaveBoost = waveBoost;
          vPulseBoost = pulseBoost;
          vPointerGlow = pointerGlow;
          vEntranceVis = entranceVis;
          vPhase = aPhase;
          vNormH = normH;
          vAngle = atan(pos.z, pos.x);
          // 树尖柔和微压：最大衰减收敛至 0.14（<= 0.16），保留顶部丰盈星辉且不过曝
          vTipDamp = 1.0 - smoothstep(2.2, 5.75, pos.y) * 0.14 * uTreeMode;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(4.5, -mv.z);
          float sizeMul = 1.0 + entranceBoost * 0.40 + waveBoost * 0.28 + pulseBoost * 0.30 + pointerGlow * 0.36;
          float textRefine = mix(1.0, aKind < 1.5 ? 0.74 : 0.88, uTextMode);
          // 亚线性透视点径曲线（pow 0.56）：近景精致如珠宝，拉远至 36 时点径温和收敛、彻底杜绝跌穿亚像素蒸发
          float perspScale = pow(21.0 / dist, 0.56) * 2.48;
          float ptSize = aSize * sizeMul * textRefine * uPixelRatio * perspScale;
          float baseMin = aKind > 3.5 ? 2.25 : (aKind > 2.5 ? 2.75 : (aKind > 1.5 ? 2.25 : 2.05));
          float minClamp = baseMin * mix(1.0, 0.72, uTextMode) * uPixelRatio;
          float maxClamp = (aKind > 3.5 ? 8.2 : (aKind > 2.5 ? 11.8 : (aKind > 1.5 ? 7.0 : 6.0))) * uPixelRatio;
          gl_PointSize = clamp(ptSize, minClamp, maxClamp);
          vPointSize = gl_PointSize / max(1.0, uPixelRatio);
          // 远距能量守恒补偿：镜头拉远时适度补偿辐射能量，确保远景依然饱满璀璨（文字模式保持克制）
          float rawDistBoost = mix(0.92, 1.48, smoothstep(11.0, 36.0, dist));
          vDistBoost = mix(rawDistBoost, min(rawDistBoost, 1.14), uTextMode);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColShadow;
        uniform vec3 uColBase;
        uniform vec3 uColPrimary;
        uniform vec3 uColRibbon;
        uniform vec3 uColAccent;
        uniform vec3 uColSpark;
        uniform vec3 uColTrunk;
        uniform vec3 uPulseColor;
        uniform float uTreeMode;
        uniform float uTextMode;
        uniform float uSoften;

        varying float vKind;
        varying float vColorRole;
        varying float vTwinkle;
        varying float vWaveBoost;
        varying float vPulseBoost;
        varying float vPointerGlow;
        varying float vEntranceVis;
        varying float vTipDamp;
        varying float vPhase;
        varying float vNormH;
        varying float vAngle;
        varying float vPointSize;
        varying float vDistBoost;

        void main() {
          if (vEntranceVis < 0.005) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          // 任意粒子在 d = 0.48 处平滑归零，彻底杜绝方形切边与硬圆盘边缘
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.20, d);

          // 抗亚像素高斯核自适应：微收核心与外晕权重让树冠颗粒清脆晶莹不发糊，同时保住远景不闪烁
          float smallPt = 1.0 - smoothstep(2.0, 4.4, vPointSize);
          float coreExp = mix(40.0, 14.0, smallPt);
          float haloExp = mix(15.5, 7.2, smallPt);

          float shapeAlpha = 0.0;
          float coreHighlight = 0.0;
          float ribbonFlowBoost = 0.0;
          float kindGain = 0.66;

          if (vKind < 0.5) {
            // Dust 深冷杉内芯与微缩树干：收紧外晕稳固暗部深度对比，不发灰雾
            float core = exp(-d * d * mix(34.0, 12.5, smallPt)) * 0.74;
            float mist = exp(-d * d * haloExp) * 0.18 * radialZero;
            shapeAlpha = (core + mist) * smoothstep(0.48, 0.22, d);
            kindGain = 0.58;
          } else if (vKind < 1.5) {
            // Core 16 层冷杉主冠与暖金/冰银枝梢：清脆立体颗粒松针簇
            float core = exp(-d * d * coreExp);
            float halo = exp(-d * d * haloExp) * 0.17 * radialZero;
            shapeAlpha = (core * 0.94 + halo) * smoothstep(0.48, 0.22, d);
            coreHighlight = core * 0.30;
            kindGain = 0.72;
          } else if (vKind < 2.5) {
            // Ribbon 4.5 圈璀璨流沙星瀑：清脆颗粒流金光带 + 跃动流光相位波，自然轻触 Bloom 阈值
            float core = exp(-d * d * coreExp);
            float halo = exp(-d * d * haloExp) * 0.21 * radialZero;
            float flowPhase = vNormH * 15.0 - uTime * 1.55 + vAngle * 0.55;
            float silkWave = 0.5 + 0.5 * sin(flowPhase);
            float silkShimmer = 0.5 + 0.5 * sin(vNormH * 30.0 - uTime * 2.4 + vPhase * 2.0);
            ribbonFlowBoost = (pow(silkWave, 2.2) * 0.36 + pow(silkShimmer, 3.4) * 0.20) * uTreeMode;
            shapeAlpha = (core * (0.96 + ribbonFlowBoost * 0.36) + halo) * smoothstep(0.48, 0.20, d);
            coreHighlight = core * (0.42 + ribbonFlowBoost * 0.48);
            kindGain = 0.65;
          } else if (vKind < 3.5) {
            // Sparkle（7%）：刀锋纤细星芒灯点，强制圆盘边界平滑归零杜绝方角
            float starZero = smoothstep(0.48, 0.16, d);
            float pin = exp(-d * d * mix(52.0, 18.0, smallPt));
            float ang = vPhase * 0.35;
            float cs = cos(ang);
            float sn = sin(ang);
            vec2 pr = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
            float raySharp = mix(46.0, 24.0, smallPt);
            float rayH = exp(-abs(pr.y) * raySharp) * exp(-abs(pr.x) * 6.0);
            float rayV = exp(-abs(pr.x) * raySharp) * exp(-abs(pr.y) * 6.0);
            vec2 q = vec2(pr.x + pr.y, pr.x - pr.y) * 0.70710678;
            float diag = (exp(-abs(q.y) * (raySharp + 6.0)) * exp(-abs(q.x) * 9.0)
                        + exp(-abs(q.x) * (raySharp + 6.0)) * exp(-abs(q.y) * 9.0)) * 0.26;
            shapeAlpha = (pin * 1.02 + ((rayH + rayV) * 0.58 + diag) * starZero) * smoothstep(0.48, 0.22, d);
            coreHighlight = pin * 0.86;
            kindGain = 0.88;
          } else {
            // Bokeh（3%）：克制小巧柔光星火，在 d = 0.48 丝滑归零
            float bokehZero = smoothstep(0.48, 0.14, d);
            float softDisk = pow(smoothstep(0.48, 0.04, d), 2.1);
            float gentleGlow = exp(-d * d * 10.5) * 0.38;
            shapeAlpha = (softDisk * 0.34 + gentleGlow) * bokehZero;
            kindGain = 0.18;
          }

          bool isTrunk = (vColorRole < -0.01);
          float role = abs(vColorRole);

          vec3 col;
          if (isTrunk && vKind < 0.5) {
            // 微缩树干：树形下呈现深暗金棕质感并微染暖金边光，切至其他形态无缝回退为常规星尘色
            vec3 trunkTone = mix(uColTrunk * 0.78, uColTrunk * 1.42, role);
            trunkTone = mix(trunkTone, uColAccent, smoothstep(0.72, 1.0, role) * 0.24);
            vec3 nonTreeTone = mix(uColAccent * 0.85, uColPrimary, role);
            col = mix(nonTreeTone, trunkTone, uTreeMode);
          } else if (vKind > 2.5 && vKind < 3.5) {
            vec3 starBase = mix(uColPrimary, uColRibbon, smoothstep(0.45, 0.88, role));
            col = mix(starBase, uColSpark, 0.28 + coreHighlight * 0.62);
          } else if (vKind > 1.5 && vKind < 2.5) {
            vec3 bandTone = mix(uColPrimary, uColRibbon, smoothstep(0.48, 0.86, role));
            col = mix(bandTone, uColSpark, clamp(coreHighlight * 0.36 + ribbonFlowBoost * 0.42, 0.0, 0.76));
          } else if (vKind > 3.5) {
            col = mix(uColAccent, uColPrimary, role);
          } else {
            // 深冷杉主冠底蕴（role < 0.50）与外廓高光枝梢（role > 0.52）形成清晰立体的高定色彩层次；
            // 非树形态（星河/雪花/球/文字）自动偏向纯正星河高光色阶，避免树底色串入星河或文字
            float treeFoliage = uTreeMode * (1.0 - uTextMode);
            vec3 shadowTone = mix(uColAccent * 0.68, uColShadow, treeFoliage);
            vec3 baseTone = mix(uColAccent * 0.96, uColBase, treeFoliage);
            vec3 foliageBand = mix(shadowTone, baseTone, smoothstep(0.05, 0.46, role));
            vec3 goldTipBand = mix(uColPrimary, uColRibbon, smoothstep(0.66, 0.96, role));
            col = mix(foliageBand, goldTipBand, smoothstep(0.48, 0.66, role));
          }

          col = mix(col, uColSpark, clamp(coreHighlight * 0.24 + vWaveBoost * 0.30 + vPointerGlow * 0.38, 0.0, 0.76));
          if (vPulseBoost > 0.01) {
            col = mix(col, uPulseColor * 1.18, clamp(vPulseBoost * 0.80, 0.0, 0.88));
          }

          // AdditiveBlending (SRC_ALPHA, ONE)：采用精确单次线性辐射度输出（alpha = 1.0），
          // 彻底根治既往 col*alpha 再被 SRC_ALPHA 平方导致的 60% 树冠主色隐形黑洞！
          float energy = (0.76 + vTwinkle * 0.34 + ribbonFlowBoost * 0.62 + vWaveBoost * 0.44 + vPulseBoost * 0.42 + vPointerGlow * 0.40);
          float textTrim = mix(1.0, 0.74, uTextMode);
          float softenMul = (1.0 - uSoften * 0.56) * vTipDamp * vDistBoost * textTrim;
          float intensity = shapeAlpha * energy * kindGain * vEntranceVis * softenMul;
          if (intensity < 0.003) discard;

          vec3 outCol = col * min(intensity, 1.38);
          gl_FragColor = vec4(outCol, 1.0);
        }
      `,
    });
  }

  /**
   * 安全释放每张相框实例的非共享几何与材质，严禁 dispose 模块级共享单例纹理（连珠边/亚麻纹/四角装饰/雪花徽章/黄铜铭牌）及 PhotoStore 原图纹理。
   */
  private disposeFloatingPhotos(): void {
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    for (const tp of this.treePhotos) {
      this.photoGroup.remove(tp.refs.group);
      tp.refs.group.traverse((obj) => {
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
    this.treePhotos = [];
    this.interactiveMeshes = [];
    this.pickCandidates = [];
  }

  /**
   * 聚焦展开高清典藏相框瞬间，触发一次当前指针位置的无害刷新以立即隐藏旧悬停提示气泡，防止遮挡照片人物。
   */
  private clearFocusHoverTooltip(): void {
    this.hoveredPhotoIdx = null;
    if (!this.active || this.lastPointerClientX < 0) return;
    requestAnimationFrame(() => {
      if (!this.active || this.focusedPhotoIdx === null) return;
      this.domElement.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: this.lastPointerClientX,
          clientY: this.lastPointerClientY,
          bubbles: false,
        })
      );
    });
  }

  private rebuildFloatingPhotos(providedPhotos?: PhotoItem[]): void {
    // 清理旧悬浮相框与记忆泡并安全释放非共享 Mesh / Points 几何与材质（保留共享单例纹理）
    this.disposeFloatingPhotos();
    this.focusedPhotoIdx = null;
    this.hoveredPhotoIdx = null;
    this.focusDismissArmed = false;
    this.photoCycleQueue = [];
    this.lastCycledPhotoIdx = null;
    this.picker.reset();

    const photos = providedPhotos ?? this.photoStore.getActivePhotos();
    const total = photos.length;
    const tc = this.themeEngine.colors;

    photos.forEach((photo, idx) => {
      const tex = this.photoStore.getTexture(photo);
      const safeAspect = THREE.MathUtils.clamp(photo.aspect || 1.25, 0.65, 1.8);
      const displayTitle = formatPhotoDisplayTitle(photo.title, idx);
      const refs = createFinePhotoCard(tex, safeAspect, tc.frameGold, tc.particleRibbon, tc.particleSpark);

      // 树形排布：严格黄金角紧贴树冠外缘与螺旋星带附近（与树冠真实高度/圆锥半径同源），彻底消除悬空树外违和感
      const tNorm = total <= 1 ? 0.44 : 0.15 + (idx / Math.max(1, total - 1)) * 0.61;
      const y = -5.45 + tNorm * 11.20;
      const coneR = Math.pow(1 - tNorm, 1.02) * 4.84 + 0.20;
      const rTree = coneR * (0.94 + (idx % 3) * 0.03) + 0.10;
      const angTree = idx * 2.3999632 + 0.55;
      const treePos = new THREE.Vector3(Math.cos(angTree) * rTree, y, Math.sin(angTree) * rTree);

      // 星河排布：环绕中景纵深画廊环
      const angGal = (idx / Math.max(1, total)) * Math.PI * 2 + 0.4;
      const rGal = 5.4 + (idx % 3) * 1.45;
      const yGal = Math.sin(idx * 1.6) * 2.15 + 0.25;
      const galaxyPos = new THREE.Vector3(Math.cos(angGal) * rGal, yGal, Math.sin(angGal) * rGal);

      refs.group.position.copy(this.mode === 'tree' ? treePos : galaxyPos);

      const meta: InteractiveMeta = {
        id: `globe-photo-${photo.id}`,
        label: displayTitle,
        hint: '悬停显影 · 点击展开高清珍藏',
        onHoverChange: (hovered) => {
          if (this.focusedPhotoIdx !== null) {
            this.hoveredPhotoIdx = null;
            return;
          }
          if (hovered) {
            this.hoveredPhotoIdx = idx;
          } else if (this.hoveredPhotoIdx === idx) {
            this.hoveredPhotoIdx = null;
          }
        },
        onClick: () => {
          if (this.focusedPhotoIdx === idx) {
            this.focusedPhotoIdx = null;
            this.audio.playSwitchClick();
          } else {
            this.focusedPhotoIdx = idx;
            this.lastCycledPhotoIdx = idx;
            const qPos = this.photoCycleQueue.indexOf(idx);
            if (qPos !== -1) this.photoCycleQueue.splice(qPos, 1);
            this.clearFocusHoverTooltip();
            this.audio.playSparkleChime();
          }
          this.emitState();
        },
      };
      refs.hitMesh.userData.interactive = meta;
      this.interactiveMeshes.push(refs.hitMesh);

      this.photoGroup.add(refs.group);
      this.treePhotos.push({
        photo,
        displayTitle,
        refs,
        treePos,
        galaxyPos,
        phase: idx * 1.27,
        aspect: safeAspect,
        cardBlend: this.mode === 'galaxy' ? 1 : 0,
        hoverBlend: 0,
        orbSpinPhase: idx * 1.37,
        orbDustPhase: idx * 2.11,
        tiltX: 0,
        tiltY: 0,
      });
      this.pickCandidates.push({
        object: refs.group,
        halfW: GLOBE_PHOTO_HALF_W,
        halfH: GLOBE_PHOTO_HALF_H,
      });
    });
  }

  private morphToBuffer(targetBuf: Float32Array): void {
    const posAttr = this.particleGeo.getAttribute('position') as THREE.BufferAttribute;
    const targetAttr = this.particleGeo.getAttribute('aTarget') as THREE.BufferAttribute;
    const fromArr = posAttr.array as Float32Array;
    const toArr = targetAttr.array as Float32Array;

    // 从当前真实插值位置平滑衔接起跳，连按多形态绝不闪跳
    const m = THREE.MathUtils.smoothstep(this.morphProgress, 0, 1);
    for (let i = 0; i < fromArr.length; i++) {
      fromArr[i] = fromArr[i] + (toArr[i] - fromArr[i]) * m;
      toArr[i] = targetBuf[i];
    }

    posAttr.needsUpdate = true;
    targetAttr.needsUpdate = true;
    this.morphProgress = 0;
    this.particleMat.uniforms.uMorph.value = 0;
  }

  // =========================================================================
  // 公共控制接口（100% 向后兼容 + 主题/出场仪式扩展）
  // =========================================================================

  setMode(mode: SnowGlobeMode): void {
    if (this.mode === mode && this.morphProgress > 0.96) return;
    this.mode = mode;
    if (mode !== 'galaxy' && mode !== 'tree') {
      this.focusedPhotoIdx = null;
    }
    this.morphToBuffer(this.layoutData.layouts[mode]);
    this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.particleRibbon);
    this.audio.playSparkleChime();
    this.emitState();
  }

  applyCustomText(text: string): void {
    const clean = (text || 'NOEL 1956').trim().slice(0, 22) || 'NOEL 1956';
    this.customText = clean;
    populateTextLayout(
      this.layoutData.layouts.text,
      this.layoutData.kinds,
      this.layoutData.count,
      clean
    );
    this.mode = 'text';
    this.focusedPhotoIdx = null;
    this.morphToBuffer(this.layoutData.layouts.text);
    this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.particleRibbon);
    this.audio.playSparkleChime();
    this.emitState();
  }

  getTheme(): SnowGlobeThemeId {
    return this.themeEngine.getThemeId();
  }

  setTheme(
    themeId: SnowGlobeThemeId,
    options?: { silent?: boolean; pulse?: boolean; immediate?: boolean }
  ): void {
    if (!SNOW_GLOBE_THEMES[themeId]) return;
    if (!this.finaleCinema.active) {
      this.savedUserTheme = themeId;
    }
    const changed = this.themeEngine.setTheme(themeId, {
      immediate: options?.immediate,
      pulse: options?.pulse ?? true,
    });
    if (changed && !options?.silent) {
      this.audio.playSparkleChime();
      const spec = SNOW_GLOBE_THEMES[themeId];
      this.callbacks.onToast(`主题切换 · ${spec.label}（${spec.subtitle}）`);
    }
    this.emitState();
  }

  cycleTheme(silent = false): SnowGlobeThemeId {
    const next = this.themeEngine.cycleNext(true);
    if (!this.finaleCinema.active) {
      this.savedUserTheme = next;
    }
    if (!silent) {
      this.audio.playSparkleChime();
      const spec = SNOW_GLOBE_THEMES[next];
      this.callbacks.onToast(`流光换色 · ${spec.label}`);
    }
    this.emitState();
    return next;
  }

  /**
   * 外部空间切换（如 SpaceManager 黑幕过渡）前调用：
   * 让 onEnter 首帧先定格于贴湖幽暗蓄势姿态，待转场遮罩真正揭开后再释放落星，避免遮罩吞掉开头。
   */
  armDeferredEntrance(): void {
    this.entrance.armedDeferred = true;
  }

  /**
   * SpaceManager 遮罩揭开瞬间（onRevealStart）调用：保留极短屏息静帧后正式点火。
   */
  releaseDeferredEntrance(delaySec = 0.22): void {
    this.entrance.armedDeferred = false;
    if (this.entrance.active && this.entrance.waitingReveal) {
      this.entrance.holdRemaining = Math.min(this.entrance.holdRemaining, Math.max(0, delaySec));
    }
  }

  replayEntrance(): void {
    this.entrance.armedDeferred = false;
    if (this.mode !== 'tree') {
      this.mode = 'tree';
      const posAttr = this.particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const targetAttr = this.particleGeo.getAttribute('aTarget') as THREE.BufferAttribute;
      (posAttr.array as Float32Array).set(this.layoutData.layouts.tree);
      (targetAttr.array as Float32Array).set(this.layoutData.layouts.tree);
      posAttr.needsUpdate = true;
      targetAttr.needsUpdate = true;
      this.morphProgress = 1.0;
      this.particleMat.uniforms.uMorph.value = 1.0;
      this.emitState();
    }
    this.focusedPhotoIdx = null;
    this.worldPivot.rotation.set(0, 0, 0);
    this.startEntranceRitual(true, 0, false);
  }

  setAuroraEnabled(enabled: boolean): void {
    this.auroraEnabled = enabled;
    this.emitState();
  }

  toggleAurora(): boolean {
    this.auroraEnabled = !this.auroraEnabled;
    this.audio.playSwitchClick();
    this.emitState();
    return this.auroraEnabled;
  }

  private refillPhotoCycleQueue(avoidIdx: number | null): void {
    const total = this.treePhotos.length;
    const indices: number[] = [];
    for (let i = 0; i < total; i++) {
      indices.push(i);
    }
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    // 队尾作为 pop() 优先弹出的下一张；若撞上避让索引则与队首交换，杜绝跨轮连出同一张
    if (total > 1 && avoidIdx !== null && indices[indices.length - 1] === avoidIdx) {
      const last = indices.length - 1;
      const tmp = indices[last];
      indices[last] = indices[0];
      indices[0] = tmp;
    }
    this.photoCycleQueue = indices;
  }

  toggleFocusNearestPhoto(): void {
    const total = this.treePhotos.length;
    if (total === 0) {
      this.callbacks.onToast('相册暂未添加照片，点击底部「相册」上传后即可点亮星河照片泡');
      return;
    }

    if (total === 1) {
      if (this.focusedPhotoIdx === 0) {
        this.focusedPhotoIdx = null;
        this.audio.playSwitchClick();
      } else {
        this.focusedPhotoIdx = 0;
        this.lastCycledPhotoIdx = 0;
        this.clearFocusHoverTooltip();
        this.audio.playSparkleChime();
      }
      this.emitState();
      return;
    }

    const avoidIdx = this.focusedPhotoIdx ?? this.lastCycledPhotoIdx;
    let nextIdx: number | null = null;
    while (this.photoCycleQueue.length > 0) {
      const candidate = this.photoCycleQueue.pop()!;
      if (candidate >= 0 && candidate < total && candidate !== avoidIdx) {
        nextIdx = candidate;
        break;
      }
    }

    if (nextIdx === null) {
      this.refillPhotoCycleQueue(avoidIdx);
      nextIdx = this.photoCycleQueue.pop() ?? 0;
    }

    this.focusedPhotoIdx = nextIdx;
    this.lastCycledPhotoIdx = nextIdx;
    this.clearFocusHoverTooltip();
    this.audio.playSparkleChime();
    this.emitState();
  }

  private setModeSilent(mode: SnowGlobeMode): void {
    this.mode = mode;
    if (mode !== 'galaxy' && mode !== 'tree') {
      this.focusedPhotoIdx = null;
    }
    this.morphToBuffer(this.layoutData.layouts[mode]);
    this.emitState();
  }

  private setEntranceCinemaActive(inCinema: boolean): void {
    if (this.entranceCinemaActive === inCinema) return;
    this.entranceCinemaActive = inCinema;
    this.callbacks.onEntranceCinemaChange?.(inCinema);
  }

  private interruptEntranceCamera(): void {
    this.entrance.cameraOwned = false;
    this.entrance.rollRecovering = Math.abs(this.entrance.currentRoll) > 0.0004;
    this.entrance.fovRecovering = Math.abs(this.camera.fov - 45.0) > 0.05;
    this.setEntranceCinemaActive(false);
  }

  private ignitePendingEntrance(): void {
    if (!this.entrance.waitingReveal) return;
    this.entrance.waitingReveal = false;
    this.entrance.holdRemaining = 0;
    if (!this.entrance.ignitionAudioPlayed && !this.finaleCinema.active) {
      this.entrance.ignitionAudioPlayed = true;
      this.audio.playTreeEntranceIgnition();
    }
  }

  /**
   * 数学级自适应完整全景距离计算：
   * 圣诞树视觉纵向跨度 y ∈ [-5.8, +7.3]（重心 lookY = 0.72），底部最大直径 ~10.0m（前缘 +4.8m）。
   * 同步考虑当前 FOV 与屏幕宽高比，确保上下左右均保留约 18%~22% 呼吸留白，顶星光针与满地星霜 100% 完整入画。
   */
  private computeFullTreeCameraDistance(fovDeg = DEFAULT_CAMERA_FOV): number {
    const vHalf = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
    const distV = (7.4 / vHalf) * 1.18 + 3.6;
    const aspect = this.camera.aspect > 0 ? this.camera.aspect : window.innerWidth / Math.max(1, window.innerHeight);
    const distH = (5.8 / Math.max(0.45, vHalf * aspect)) * 1.18 + 3.0;
    return Math.max(25.2, Math.min(34.0, Math.max(distV, distH)));
  }

  /**
   * 11.5s 五幕电影级「极夜创世」连续运镜路径解析：
   * 1. [0.00, 0.17] 极夜破镜（中远低仰角追随奇点砸穿湖心）
   * 2. [0.17, 0.52] 双龙织树·边升边拉远（舒展环绕 108° 仰升并持续平滑后拉，彻底告别贴脸裁树）
   * 3. [0.52, 0.65] 全景退位与树顶 1.50s 屏息聚能（前快后缓提前退至略超全景距并凝滞蓄势）
   * 4. [0.65, 0.84] 顶星加冕·全景爆燃（完整全景位上叠加细腻冲击微震 + 轻微推进呼吸感）
   * 5. [0.84, 1.00] 黄金全景巡礼定格（极慢极稳归正至正面完整全景，零跳变衔接稳态）
   */
  private evaluateEntranceCamera(
    u: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3
  ): { fov: number; roll: number } {
    const cu = THREE.MathUtils.clamp(u, 0, 1);
    const sstep = (t: number): number => t * t * (3 - 2 * t);
    const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
    const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
    const fullDist = this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV);

    let theta = 0;
    let radius = fullDist;
    let camY = DEFAULT_TREE_CAM_Y;
    let lookY = DEFAULT_TREE_LOOK_Y;
    let fov = DEFAULT_CAMERA_FOV;
    let roll = 0.0;

    if (cu < 0.17) {
      // 第 1 幕（0.00s ~ 1.95s）：极夜破镜——中远低仰角展现远山湖面格局，顺滑追随高空奇点砸穿湖心
      const t = cu / 0.17;
      const e = sstep(t);
      theta = THREE.MathUtils.lerp(-2.65, -2.40, e);
      radius = THREE.MathUtils.lerp(fullDist * 0.74, fullDist * 0.66, e);
      camY = THREE.MathUtils.lerp(-2.40, -2.90, e);
      lookY = THREE.MathUtils.lerp(6.80, -3.20, Math.pow(t, 1.72));
      fov = THREE.MathUtils.lerp(48.0, 50.0, e);
      roll = THREE.MathUtils.lerp(-0.028, -0.036, e);
    } else if (cu < 0.52) {
      // 第 2 幕（1.95s ~ 5.98s）：双龙织树·边升边拉远——舒展环绕约 108° 仰升并持续平滑后拉
      const t = (cu - 0.17) / 0.35;
      const e = smoother(t);
      const s = sstep(t);
      theta = THREE.MathUtils.lerp(-2.40, -0.52, 0.22 * t + 0.78 * e);
      radius = THREE.MathUtils.lerp(fullDist * 0.66, fullDist * 0.88, s);
      camY = THREE.MathUtils.lerp(-2.90, 2.80, e);
      lookY = THREE.MathUtils.lerp(-3.20, 1.80, 0.24 * t + 0.76 * s);
      fov = THREE.MathUtils.lerp(50.0, 46.0, s);
      roll = THREE.MathUtils.lerp(-0.036, 0.022, s);
    } else if (cu < 0.65) {
      // 第 3 幕（5.98s ~ 7.48s，1.50s 戏剧张力）：前快后缓提前退至略超全景距并屏息凝滞，u>=0.55 即 100% 装下整树
      const t = (cu - 0.52) / 0.13;
      const outE = easeOutCubic(t);
      const s = sstep(t);
      theta = THREE.MathUtils.lerp(-0.52, -0.18, outE);
      radius = THREE.MathUtils.lerp(fullDist * 0.88, fullDist * 1.04, outE);
      camY = THREE.MathUtils.lerp(2.80, 1.15, outE);
      lookY = THREE.MathUtils.lerp(1.80, 0.85, outE);
      fov = THREE.MathUtils.lerp(46.0, 43.5, s);
      roll = THREE.MathUtils.lerp(0.022, 0.008, outE);
    } else if (cu < 0.84) {
      // 第 4 幕（7.48s ~ 9.66s）：顶星加冕·全景爆燃——保持完整全景构图，叠加微震与细腻前推呼吸感
      const t = (cu - 0.65) / 0.19;
      const e = smoother(t);
      const s = sstep(t);
      theta = THREE.MathUtils.lerp(-0.18, -0.05, s);
      radius = THREE.MathUtils.lerp(fullDist * 1.04, fullDist * 0.99, e);
      camY = THREE.MathUtils.lerp(1.15, 0.84, e);
      lookY = THREE.MathUtils.lerp(0.85, 0.74, e);
      fov = THREE.MathUtils.lerp(43.5, 45.2, s);
      roll = THREE.MathUtils.lerp(0.008, 0.002, s);
    } else {
      // 第 5 幕（9.66s ~ 11.50s，约 1.84s 余韵）：黄金全景巡礼定格，极慢极稳归正至正面完整全景
      const t = (cu - 0.84) / 0.16;
      const e = smoother(t);
      theta = THREE.MathUtils.lerp(-0.05, 0.0, e);
      radius = THREE.MathUtils.lerp(fullDist * 0.99, fullDist, e);
      camY = THREE.MathUtils.lerp(0.84, DEFAULT_TREE_CAM_Y, e);
      lookY = THREE.MathUtils.lerp(0.74, DEFAULT_TREE_LOOK_Y, e);
      fov = THREE.MathUtils.lerp(45.2, DEFAULT_CAMERA_FOV, e);
      roll = THREE.MathUtils.lerp(0.002, 0.0, e);
    }

    // 破镜撞击（u=0.17）与顶星加冕（u=0.65）克制高频衰减微震（绝不乱晃切框）
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (cu >= 0.17 && cu < 0.24) {
      const env = Math.pow(1 - (cu - 0.17) / 0.07, 2.0);
      shakeX += Math.sin(cu * 290.0) * 0.13 * env;
      shakeY += Math.cos(cu * 245.0) * 0.11 * env;
      shakeRoll += Math.sin(cu * 210.0) * 0.009 * env;
    }
    if (cu >= 0.65 && cu < 0.71) {
      const env = Math.pow(1 - (cu - 0.65) / 0.06, 2.0);
      shakeX += Math.cos(cu * 260.0) * 0.075 * env;
      shakeY += Math.sin(cu * 305.0) * 0.095 * env;
      shakeRoll += Math.cos(cu * 225.0) * 0.006 * env;
    }

    outPos.set(Math.sin(theta) * radius + shakeX, camY + shakeY, Math.cos(theta) * radius);
    outLook.set(0, lookY, 0);
    return { fov, roll: roll + shakeRoll };
  }

  private startEntranceRitual(takeCamera: boolean, initialProgress = 0, waitForReveal = false): void {
    this.entrance.active = true;
    this.entrance.elapsed = initialProgress * this.entrance.duration;
    this.entrance.progress = initialProgress;
    this.entrance.cameraOwned = takeCamera;
    this.entrance.impactTriggered = initialProgress >= 0.17;
    this.entrance.guideMeteor1Triggered = initialProgress >= 0.30;
    this.entrance.guideMeteor2Triggered = initialProgress >= 0.44;
    this.entrance.crownTriggered = initialProgress >= 0.65;
    this.entrance.waitingReveal = waitForReveal && initialProgress < 0.01 && !this.finaleCinema.active;
    this.entrance.holdRemaining = this.entrance.waitingReveal ? 1.4 : 0;
    this.entrance.ignitionAudioPlayed = false;
    this.entrance.rollRecovering = false;
    this.entrance.fovRecovering = false;

    this.particleMat.uniforms.uEntrance.value = initialProgress;
    this.particleMat.uniforms.uSpiralClimb.value = THREE.MathUtils.clamp((initialProgress - 0.17) / 0.35, 0, 1);
    this.particleMat.uniforms.uStarBurst.value = 0;
    this.supernovaBurst.reset();

    if (takeCamera && !this.finaleCinema.active) {
      const { fov, roll } = this.evaluateEntranceCamera(initialProgress, this.tmpCamPos, this.tmpLookPos);
      this.entrance.currentRoll = roll;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.tmpCamPos);
      this.controls.target.copy(this.tmpLookPos);
      this.camera.lookAt(this.tmpLookPos);
      this.camera.rotateZ(roll);
      this.setEntranceCinemaActive(initialProgress < 0.88);
    } else {
      this.entrance.currentRoll = 0;
      this.setEntranceCinemaActive(false);
    }

    if (!this.entrance.waitingReveal) {
      if (initialProgress < 0.05 && !this.finaleCinema.active) {
        this.entrance.ignitionAudioPlayed = true;
        this.audio.playTreeEntranceIgnition();
      } else if (initialProgress >= 0.17) {
        this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.floorRipple);
      }
    }
  }

  // =========================================================================
  // S10 平安夜四幕终章 7 项无损演出接口（自动锁定暖金暗夜 + 幕 4 情书护眼柔化）
  // =========================================================================

  beginFinaleIntroTree(durationSec = 6.2): void {
    this.controls.enabled = false;
    this.focusedPhotoIdx = null;
    this.hoveredPhotoIdx = null;
    this.auroraEnabled = true;

    // 终章自动锁入 1956 暖金暗夜，完美承接客厅幕二金幕
    this.themeEngine.setTheme('warmGold', { immediate: true, pulse: false });
    this.themeEngine.setLetterSoftenTarget(0);

    this.finaleCinema.active = true;
    this.finaleCinema.stage = 'introTree';
    this.finaleCinema.elapsed = 0;
    this.finaleCinema.stageElapsed = 0;
    this.finaleCinema.stageDuration = Math.max(2.6, durationSec);
    this.finaleCinema.roll = 0;

    // 终章幕 1 起幅拉远至 r=15.5，平滑拉出至完整全景距，确保整棵巨树 100% 完整露全
    const startAngle = -0.22;
    const startRadius = 15.5;
    this.finaleCinema.camPos.set(Math.sin(startAngle) * startRadius, -0.15, Math.cos(startAngle) * startRadius);
    this.finaleCinema.lookPos.set(0, DEFAULT_TREE_LOOK_Y, 0);
    this.camera.position.copy(this.finaleCinema.camPos);
    this.camera.fov = 48.0;
    this.camera.rotation.z = 0;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.finaleCinema.lookPos);

    this.worldPivot.rotation.set(0, -0.24, 0);
    this.setModeSilent('tree');
    // 复用更舒缓优雅的星尘升腾曲线（从 28% 起柔和绽放，镜头由金幕淡出时不空场）
    this.startEntranceRitual(false, 0.28);
  }

  showFinaleTextWord(text: string, wordIndex: number, totalWords: number, durationSec = 3.1): void {
    this.controls.enabled = false;
    this.focusedPhotoIdx = null;
    this.hoveredPhotoIdx = null;
    this.auroraEnabled = true;
    this.themeEngine.setLetterSoftenTarget(0);
    this.entrance.active = false;
    this.entrance.progress = 1;
    this.particleMat.uniforms.uEntrance.value = 1;

    this.finaleCinema.active = true;
    this.finaleCinema.stage = 'textShowcase';
    this.finaleCinema.stageElapsed = 0;
    this.finaleCinema.stageDuration = Math.max(2.0, durationSec);
    this.finaleCinema.wordIndex = wordIndex;
    this.finaleCinema.wordTotal = Math.max(1, totalWords);

    const clean = (text || 'NOEL 1956').trim().slice(0, 22) || 'NOEL 1956';
    this.customText = clean;
    populateTextLayout(
      this.layoutData.layouts.text,
      this.layoutData.kinds,
      this.layoutData.count,
      clean
    );
    this.setModeSilent('text');
  }

  beginFinaleGalaxyPhotos(durationSec = 4.8): void {
    this.controls.enabled = false;
    this.auroraEnabled = true;
    this.themeEngine.setLetterSoftenTarget(0);
    this.entrance.active = false;
    this.entrance.progress = 1;
    this.particleMat.uniforms.uEntrance.value = 1;

    this.finaleCinema.active = true;
    this.finaleCinema.stage = 'galaxyPhotos';
    this.finaleCinema.stageElapsed = 0;
    this.finaleCinema.stageDuration = Math.max(3.0, durationSec);
    this.focusedPhotoIdx = null;
    this.setModeSilent('galaxy');
    this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.particleRibbon);
  }

  beginFinaleLetterBackdrop(): void {
    this.controls.enabled = false;
    this.auroraEnabled = true;
    // 幕 4 火漆情书自动柔化背景极光与粒子亮部，护眼突出信笺文字
    this.themeEngine.setLetterSoftenTarget(1.0);
    this.entrance.active = false;
    this.entrance.progress = 1;
    this.particleMat.uniforms.uEntrance.value = 1;

    this.finaleCinema.active = true;
    this.finaleCinema.stage = 'letterBackdrop';
    this.finaleCinema.stageElapsed = 0;
    this.focusedPhotoIdx = null;
    if (this.mode !== 'galaxy') {
      this.setModeSilent('galaxy');
    }
  }

  focusFinaleFeaturedPhoto(slotIndex = 0): void {
    if (this.treePhotos.length === 0) return;
    const userPhotos = this.treePhotos
      .map((tp, idx) => ({ tp, idx }))
      .filter(({ tp }) => !tp.photo.isDefault);
    if (userPhotos.length > 0) {
      const picked = userPhotos[slotIndex % userPhotos.length];
      this.focusedPhotoIdx = picked.idx;
      return;
    }
    this.focusedPhotoIdx = slotIndex % this.treePhotos.length;
  }

  clearFinaleFocusedPhoto(): void {
    this.focusedPhotoIdx = null;
  }

  endFinaleMode(): void {
    if (!this.finaleCinema.active) return;
    this.finaleCinema.active = false;
    this.finaleCinema.stage = 'none';
    this.focusedPhotoIdx = null;
    this.themeEngine.setLetterSoftenTarget(0);
    // 恢复用户此前选择的主题
    this.themeEngine.setTheme(this.savedUserTheme, { pulse: false });
    this.camera.rotation.z = 0;
    this.camera.fov = DEFAULT_CAMERA_FOV;
    this.camera.updateProjectionMatrix();
    const fullDist = this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV);
    this.camera.position.set(0, DEFAULT_TREE_CAM_Y, fullDist);
    this.controls.target.set(0, DEFAULT_TREE_LOOK_Y, 0);
    this.controls.enabled = true;
    this.controls.update();
    this.emitState();
  }

  // =========================================================================
  // 空间生命周期
  // =========================================================================

  private emitState(): void {
    this.callbacks.onStateChange?.({
      mode: this.mode,
      theme: this.themeEngine.getThemeId(),
      auroraEnabled: this.auroraEnabled,
      customText: this.customText,
      focusedPhoto:
        this.focusedPhotoIdx !== null && this.treePhotos[this.focusedPhotoIdx]
          ? this.treePhotos[this.focusedPhotoIdx].photo
          : null,
    });
  }

  setEnvironment(envMap: THREE.Texture): void {
    this.scene.environment = envMap;
  }

  onEnter(): void {
    this.active = true;
    this.themeEngine.setLetterSoftenTarget(0);
    this.controls.enabled = true;
    this.focusedPhotoIdx = null;
    this.hoveredPhotoIdx = null;
    this.photoCycleQueue = [];
    this.lastCycledPhotoIdx = null;
    this.lastGesture = 'none';
    this.pinchToggleCooldownUntil = 0;
    this.pivotVelY = 0;
    this.pivotTiltX = 0;
    this.gestureTension = 0;
    this.pointerHovering = false;
    this.pointerForceStrength = 0;
    this.pointerTrail.reset();
    this.picker.reset();
    this.worldPivot.rotation.set(0, 0, 0);

    // 非终章日常进入：直接对齐圣诞树并开启 11.5s「极夜创世」五幕电影开场（若由空间切换触发则待遮罩揭开后再点火）
    if (!this.finaleCinema.active) {
      this.mode = 'tree';
      // 同步起止缓冲为树形，使破镜升腾从暗镜直达云杉冠
      const posAttr = this.particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const targetAttr = this.particleGeo.getAttribute('aTarget') as THREE.BufferAttribute;
      (posAttr.array as Float32Array).set(this.layoutData.layouts.tree);
      (targetAttr.array as Float32Array).set(this.layoutData.layouts.tree);
      posAttr.needsUpdate = true;
      targetAttr.needsUpdate = true;
      this.morphProgress = 1.0;
      this.particleMat.uniforms.uMorph.value = 1.0;

      const waitForReveal = this.entrance.armedDeferred;
      this.entrance.armedDeferred = false;
      this.startEntranceRitual(true, 0, waitForReveal);
    }
    this.emitState();
  }

  onExit(): void {
    this.active = false;
    this.finaleCinema.active = false;
    this.finaleCinema.stage = 'none';
    this.entrance.active = false;
    this.entrance.cameraOwned = false;
    this.entrance.waitingReveal = false;
    this.entrance.armedDeferred = false;
    this.entrance.currentRoll = 0;
    this.entrance.rollRecovering = false;
    this.entrance.fovRecovering = false;
    this.entrance.progress = 1.0;
    this.setEntranceCinemaActive(false);
    this.cometLight.intensity = 0;
    this.supernovaBurst.reset();
    this.themeEngine.setLetterSoftenTarget(0);
    this.camera.rotation.z = 0;
    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = false;
    this.focusedPhotoIdx = null;
    this.hoveredPhotoIdx = null;
    this.focusDismissArmed = false;
    this.photoCycleQueue = [];
    this.lastCycledPhotoIdx = null;
    this.pinchToggleCooldownUntil = 0;
    this.pointerHovering = false;
    this.picker.reset();
    this.cursorHud.hide();
  }

  applyQuality(config: QualityConfig): void {
    const drawCount = Math.min(MAX_GLOBE_PARTICLES, config.snowGlobeParticles);
    this.particleGeo.setDrawRange(0, drawCount);
    this.backdrop.setQualityScale(drawCount / MAX_GLOBE_PARTICLES);
    const pr = Math.min(window.devicePixelRatio || 1, config.maxDpr);
    this.particleMat.uniforms.uPixelRatio.value = pr;
    this.backdrop.resize(pr);
    this.wisps.resize(pr);
    this.pointerTrail.resize(pr);
    this.heroComets.resize(pr);
    this.supernovaBurst.resize(pr);
    for (const tp of this.treePhotos) {
      tp.refs.orbitDustMat.uniforms.uPixelRatio.value = pr;
    }
  }

  resize(width: number, height: number): void {
    this.rectDirty = true;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  getInteractiveObjects(): THREE.Object3D[] {
    // 聚焦展开高清大图期间隐藏悬停提示气泡，防止遮挡照片主体人物
    if (this.focusedPhotoIdx !== null) return [];
    return this.interactiveMeshes;
  }

  // =========================================================================
  // 每帧更新主循环
  // =========================================================================

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    // 1. 电影主题状态机更新 + 实时同步场景背景/雾/灯光/后处理胶片配置
    this.themeEngine.update(safeDt);
    const tc = this.themeEngine.colors;
    const pulse = this.themeEngine.getPulse();

    (this.scene.background as THREE.Color).copy(tc.skyZenith);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(tc.fogColor);
    }
    this.ambientLight.color.copy(tc.ambientColor);
    this.keyLight.color.copy(tc.keyLightColor);
    this.rimLight.color.copy(tc.rimLightColor);
    this.floorBounceLight.color.copy(tc.floorPool);
    this.themeEngine.writeFilmConfig(this.filmConfig);

    // 2. 11.5s 五幕电影级「极夜创世」出场推进
    //    （极夜破镜 → 双龙织树边升边拉远 → 全景退位与树顶 1.5s 屏息聚能 → 顶星加冕全景爆燃 → 黄金全景巡礼定格）
    let entranceRippleProg = 0;
    let entranceRippleStrength = 0;
    let starShockProg = 0;
    let starShockStrength = 0;
    let spiralClimb = 1.0;
    let particleSpiralClimb = 1.0;
    let entranceBreathTension = 0.0;
    let skyAwaken = 1.0;
    let skyFlash = 0.0;
    let floorAwaken = 1.0;
    let galaxyReveal = 1.0;
    let auroraCurtain = 1.0;
    let starAwakenWave = 1.0;
    let snowFlowSpeed = 1.0;
    let snowSwirl = 0.0;
    let snowOpacity = 1.0;
    let horizonMistGlow = 0.0;
    let foregroundDustBoost = 0.16;
    let foregroundDustUpdraft = 0.0;
    let bloomBoost = 0.0;
    let gatherLightBoost = 0.0;

    if (this.entrance.active) {
      if (this.entrance.waitingReveal) {
        this.entrance.holdRemaining -= safeDt;
        if (this.entrance.holdRemaining <= 0) {
          this.ignitePendingEntrance();
        }
      }

      if (!this.entrance.waitingReveal) {
        // 终章幕 1 自适应推进速率：按 stageDuration 优雅织满并加冕，不拖慢四幕终章节奏
        const speedMul = this.finaleCinema.active
          ? (this.entrance.duration * 0.72) / Math.max(2.6, this.finaleCinema.stageDuration)
          : 1.0;
        this.entrance.elapsed += safeDt * speedMul;
      }

      const u = Math.min(1, this.entrance.elapsed / this.entrance.duration);
      this.entrance.progress = u;
      this.particleMat.uniforms.uEntrance.value = u;

      // 第 2 幕起点（u=0.17，1.95s）：奇点破镜撞湖触发全盘星霜涟漪
      if (u >= 0.17 && !this.entrance.impactTriggered) {
        this.entrance.impactTriggered = true;
        this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.floorRipple);
      }

      // 第 2 幕攀升期划过 2 道高空引路流星（u=0.30 与 u=0.44）
      if (u >= 0.30 && !this.entrance.guideMeteor1Triggered && !this.finaleCinema.active) {
        this.entrance.guideMeteor1Triggered = true;
        this.backdrop.triggerGuideMeteor(-0.78, 1);
      }
      if (u >= 0.44 && !this.entrance.guideMeteor2Triggered && !this.finaleCinema.active) {
        this.entrance.guideMeteor2Triggered = true;
        this.backdrop.triggerGuideMeteor(0.28, -1);
      }

      // 双阶段全盘星霜涟漪：破镜波（0.165..0.48） + 加冕广域星霜地毯冲击波（0.65..0.90）
      if (u >= 0.165 && u < 0.48) {
        const ru = (u - 0.165) / 0.315;
        entranceRippleProg = 1 - Math.pow(1 - ru, 2.2);
        entranceRippleStrength = Math.sin(ru * Math.PI) * 1.28;
      } else if (u >= 0.65 && u < 0.90) {
        const ru = (u - 0.65) / 0.25;
        entranceRippleProg = 1 - Math.pow(1 - ru, 2.0);
        entranceRippleStrength = Math.sin(ru * Math.PI) * 1.45;
      }

      floorAwaken = u < 0.17
        ? 0.05
        : u < 0.65
          ? 0.05 + 0.73 * THREE.MathUtils.smoothstep(u, 0.17, 0.50)
          : 0.78 + 0.22 * THREE.MathUtils.smoothstep(u, 0.65, 0.80);

      // 第 2 幕双龙织树（u ∈ [0.17, 0.52] 织满树冠；u ∈ [0.52, 0.58] 顺滑余波让最顶尖粒子彻底落位无跳变）
      const rawClimb = THREE.MathUtils.clamp((u - 0.17) / 0.35, 0, 1);
      spiralClimb = rawClimb < 0.5
        ? 2 * rawClimb * rawClimb * 0.84 + rawClimb * 0.16
        : 1 - Math.pow(-2 * rawClimb + 2, 2.2) / 2;
      const tipSettle = u >= 0.52 ? THREE.MathUtils.smoothstep(u, 0.52, 0.58) * 0.06 : 0.0;
      particleSpiralClimb = spiralClimb + tipSettle;

      // 第 3 幕屏息聚能（u ∈ [0.52, 0.65]，1.50s）：粒子轻微内收蓄力，加冕瞬间弹性微舒回归
      if (u >= 0.52 && u < 0.65) {
        const gt = (u - 0.52) / 0.13;
        entranceBreathTension = -0.115 * Math.pow(Math.sin(gt * Math.PI * 0.5), 1.35);
        gatherLightBoost = Math.pow(gt, 1.5) * (0.65 + 0.35 * Math.sin(gt * Math.PI * 7.0));
      } else if (u >= 0.65 && u < 0.82) {
        const bt = (u - 0.65) / 0.17;
        // 由 -0.115 迅速弹出至 +0.055 后平缓回零
        entranceBreathTension = bt < 0.28
          ? THREE.MathUtils.lerp(-0.115, 0.055, THREE.MathUtils.smoothstep(bt, 0, 0.28))
          : THREE.MathUtils.lerp(0.055, 0.0, THREE.MathUtils.smoothstep(bt, 0.28, 1.0));
      }

      // 第 4 幕全景高潮引爆（u=0.65，7.48s）：顶星加冕 + 超新星礼花 + 7 道齐射流星雨 + 广域星霜冲击波
      if (u >= 0.65) {
        if (!this.entrance.crownTriggered) {
          this.entrance.crownTriggered = true;
          this.supernovaBurst.trigger();
          this.backdrop.triggerMeteorShower(7);
          this.backdrop.triggerSurfaceRipple(this.themeEngine.colors.starCore);
          if (!this.finaleCinema.active) {
            this.audio.playTreeStarCrowning();
          }
        }
        const su = Math.min(1, (u - 0.65) / 0.22);
        starShockProg = 1 - Math.pow(1 - su, 2.2);
        starShockStrength = Math.sin(su * Math.PI);
        skyFlash = Math.pow(Math.max(0, 1 - su * 1.45), 2.0);
        bloomBoost = starShockStrength * 0.30;
      }

      // 全背景五幕克制蓄势 → 全景爆燃反差编排
      // 第 1 幕压暗；第 2~3 幕严格压住极光/银河/天穹，仅唤醒局部繁星；第 4 幕（u>=0.65）轰然推满 1.0！
      const crownEase = (start: number, end: number): number => {
        const t = THREE.MathUtils.clamp((u - start) / Math.max(0.001, end - start), 0, 1);
        return 1 - Math.pow(1 - t, 2.2);
      };

      skyAwaken = u < 0.17
        ? 0.08
        : u < 0.52
          ? 0.08 + 0.18 * THREE.MathUtils.smoothstep(u, 0.17, 0.52)
          : u < 0.65
            ? 0.26
            : 0.26 + 0.74 * crownEase(0.65, 0.82);

      galaxyReveal = u < 0.17
        ? 0.04
        : u < 0.52
          ? 0.04 + 0.20 * THREE.MathUtils.smoothstep(u, 0.20, 0.52)
          : u < 0.65
            ? 0.24
            : 0.24 + 0.76 * crownEase(0.65, 0.83);

      auroraCurtain = u < 0.17
        ? 0.0
        : u < 0.52
          ? 0.22 * THREE.MathUtils.smoothstep(u, 0.22, 0.52)
          : u < 0.65
            ? 0.22
            : 0.22 + 0.78 * crownEase(0.65, 0.81);

      starAwakenWave = u < 0.17
        ? 0.04
        : u < 0.52
          ? 0.04 + 0.48 * THREE.MathUtils.smoothstep(u, 0.17, 0.52)
          : u < 0.65
            ? 0.52 + 0.06 * THREE.MathUtils.smoothstep(u, 0.52, 0.65)
            : 0.58 + 0.42 * crownEase(0.65, 0.79);

      // 破镜冷雾脉冲 + 开局幽暗远山可读托光 + 加冕广域回光
      const impactMist = u >= 0.17 && u < 0.34
        ? Math.sin(((u - 0.17) / 0.17) * Math.PI) * 0.84
        : 0.0;
      const baseHoldMist = u < 0.17 ? 0.18 : 0.06 * (1 - THREE.MathUtils.smoothstep(u, 0.78, 1.0));
      horizonMistGlow = Math.min(1.0, baseHoldMist + impactMist + skyFlash * 0.88);

      // 星雪动态：蓄势静悬 → 双龙盘升逆流吸卷飞升 → 第 3 幕屏息悬停（-0.02） → 加冕后漫天温柔飘落
      if (u < 0.17) {
        snowFlowSpeed = 0.14;
        snowSwirl = 0.0;
        snowOpacity = 0.36;
      } else if (u < 0.52) {
        const upT = (u - 0.17) / 0.35;
        const upEnv = Math.sin(upT * Math.PI);
        snowFlowSpeed = -0.55 - 2.85 * upEnv;
        snowSwirl = 0.22 + 0.76 * upEnv;
        snowOpacity = THREE.MathUtils.lerp(0.46, 0.90, upT);
      } else if (u < 0.65) {
        const pauseT = THREE.MathUtils.smoothstep(u, 0.52, 0.61);
        snowFlowSpeed = THREE.MathUtils.lerp(-0.55, -0.02, pauseT);
        snowSwirl = THREE.MathUtils.lerp(0.22, 0.02, pauseT);
        snowOpacity = 0.86;
      } else {
        const postT = THREE.MathUtils.smoothstep(u, 0.65, 0.84);
        snowFlowSpeed = THREE.MathUtils.lerp(-0.02, 1.0, postT);
        snowSwirl = THREE.MathUtils.lerp(0.02, 0.0, postT);
        snowOpacity = THREE.MathUtils.lerp(0.90, 1.0, postT);
      }

      // 前景擦镜微距光尘：攀升期强视差 → 屏息期凝滞悬停 → 加冕后优雅回落至稳态 0.16 呼吸微尘
      if (u < 0.17) {
        foregroundDustBoost = 0.54;
        foregroundDustUpdraft = 0.0;
      } else if (u < 0.52) {
        foregroundDustBoost = 1.0;
        foregroundDustUpdraft = Math.sin(((u - 0.17) / 0.35) * Math.PI);
      } else if (u < 0.65) {
        const pauseT = THREE.MathUtils.smoothstep(u, 0.52, 0.62);
        foregroundDustBoost = THREE.MathUtils.lerp(1.0, 0.78, pauseT);
        foregroundDustUpdraft = THREE.MathUtils.lerp(0.16, 0.02, pauseT);
      } else if (u < 0.82) {
        const burstT = THREE.MathUtils.smoothstep(u, 0.65, 0.82);
        foregroundDustBoost = THREE.MathUtils.lerp(0.96, 0.44, burstT);
        foregroundDustUpdraft = THREE.MathUtils.lerp(0.18, 0.04, burstT);
      } else {
        const settleT = THREE.MathUtils.smoothstep(u, 0.82, 1.0);
        foregroundDustBoost = THREE.MathUtils.lerp(0.44, 0.16, settleT);
        foregroundDustUpdraft = THREE.MathUtils.lerp(0.04, 0.0, settleT);
      }

      // 第 5 幕后半段（u >= 0.88，约 10.12s）优雅浮现四周 HUD
      if (this.entrance.cameraOwned && !this.finaleCinema.active && u >= 0.88) {
        this.setEntranceCinemaActive(false);
      }

      // 电影运镜接管（期间跳过 controls.update，确保五幕曲线与局部光轴 Roll 丝滑无阻尼干扰）
      if (this.entrance.cameraOwned && !this.finaleCinema.active) {
        const { fov, roll } = this.evaluateEntranceCamera(u, this.tmpCamPos, this.tmpLookPos);
        if (this.entrance.waitingReveal || u <= 0.001) {
          this.camera.position.copy(this.tmpCamPos);
          this.controls.target.copy(this.tmpLookPos);
          this.camera.fov = fov;
          this.entrance.currentRoll = roll;
        } else {
          // 第 5 幕末尾收紧追随刚度，使 u→1.0 时零误差连续贴合稳态黄金全景，杜绝收尾跳变
          const followRate = u > 0.84 ? 22.0 : 16.0;
          const follow = 1 - Math.exp(-safeDt * followRate);
          this.camera.position.lerp(this.tmpCamPos, follow);
          this.controls.target.lerp(this.tmpLookPos, follow);
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, follow);
          this.entrance.currentRoll = THREE.MathUtils.lerp(this.entrance.currentRoll, roll, follow);
        }
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.controls.target);
        if (Math.abs(this.entrance.currentRoll) > 0.0001) {
          this.camera.rotateZ(this.entrance.currentRoll);
        }
      }

      if (u >= 1) {
        const wasOwned = this.entrance.cameraOwned;
        this.entrance.active = false;
        this.entrance.cameraOwned = false;
        this.entrance.waitingReveal = false;
        this.entrance.progress = 1.0;
        this.entrance.currentRoll = 0;
        this.particleMat.uniforms.uEntrance.value = 1.0;
        this.particleMat.uniforms.uSpiralClimb.value = 1.0;
        this.particleMat.uniforms.uStarBurst.value = 0.0;
        this.setEntranceCinemaActive(false);
        if (wasOwned && !this.finaleCinema.active) {
          const fullDist = this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV);
          this.camera.position.set(0, DEFAULT_TREE_CAM_Y, fullDist);
          this.controls.target.set(0, DEFAULT_TREE_LOOK_Y, 0);
          this.camera.fov = DEFAULT_CAMERA_FOV;
          this.camera.updateProjectionMatrix();
          this.camera.lookAt(this.controls.target);
          this.controls.update();
        }
      }
    }

    this.bloomConfig.threshold = Math.max(0.64, this.themeEngine.bloomState.threshold - bloomBoost * 0.42);
    this.bloomConfig.strength = this.themeEngine.bloomState.strength + bloomBoost * 0.85;
    this.bloomConfig.radius = Math.min(0.60, this.themeEngine.bloomState.radius + bloomBoost * 0.36);

    const cometStr = this.heroComets.update(this.entrance.progress, this.entrance.active, this.themeEngine);
    this.cometLight.color.copy(tc.starCore);
    this.cometLight.position.copy(this.heroComets.headPos);
    this.cometLight.intensity = cometStr > 0.01 ? cometStr * (9.5 + gatherLightBoost * 5.2) : 0;
    this.supernovaBurst.update(safeDt, this.themeEngine);

    // 3. 粒子形态平滑过渡
    if (this.morphProgress < 1) {
      this.morphProgress = Math.min(1, this.morphProgress + safeDt * 0.76);
      this.particleMat.uniforms.uMorph.value = this.morphProgress;
    }

    // 4. 自下而上螺旋呼吸星光波（周期约 7.2s，其中前 2.8s 温和扫过树冠，随后静谧间歇）
    this.breathWaveCycle = (this.breathWaveCycle + safeDt) % 7.2;
    const breathWaveY =
      this.breathWaveCycle < 2.9
        ? -0.18 + (this.breathWaveCycle / 2.9) * 1.38
        : -0.5;

    // 5. 手势、终章或日常运镜更新
    const g = this.gestureController.getFrame();
    const now = performance.now();
    const gestureLive = !this.finaleCinema.active && g.active && g.detected;
    const photosPickable = this.mode === 'tree' || this.mode === 'galaxy';

    if (gestureLive && (this.entrance.cameraOwned || this.entrance.waitingReveal)) {
      this.ignitePendingEntrance();
      this.interruptEntranceCamera();
    }

    if (this.finaleCinema.active) {
      this.updateFinaleCinema(safeDt);
    } else if (gestureLive) {
      // 帧序修复：在手势判定之前先执行拾取投影，保证捏合永远使用本帧最新坐标与前半球筛选
      if (this.focusedPhotoIdx === null && photosPickable) {
        this.worldPivot.updateMatrixWorld();
        this.picker.update(this.camera, this.pickCandidates, g.cursorX, g.cursorY, now, {
          hemisphereOrigin: this.worldPivot,
          frontMargin: 0.25,
        });
      } else {
        this.picker.clearHover(now);
      }
      this.updateGestureControl(g, safeDt, now, photosPickable);
    } else {
      this.updateIdleTurntable(safeDt, elapsed);
    }

    // 6. 更新 3D 指针/指尖星尘涡流力场与 3D 魔杖光丝拖尾
    this.updatePointerVortexField(safeDt, gestureLive, g);
    this.pointerTrail.update(
      safeDt,
      this.themeEngine,
      this.pointerForceStrength > 0.15,
      this.pointerLocal,
      this.pointerVelLocal.length()
    );

    // 7. 同步 40K GPU 粒子着色器 Uniform
    const pU = this.particleMat.uniforms;
    pU.uTime.value = elapsed;
    pU.uSpiralClimb.value = particleSpiralClimb;
    pU.uStarBurst.value = starShockStrength;
    (pU.uColShadow.value as THREE.Color).copy(tc.particleShadow);
    (pU.uColBase.value as THREE.Color).copy(tc.particleBase);
    (pU.uColPrimary.value as THREE.Color).copy(tc.particlePrimary);
    (pU.uColRibbon.value as THREE.Color).copy(tc.particleRibbon);
    (pU.uColAccent.value as THREE.Color).copy(tc.ribbonAccent);
    (pU.uColSpark.value as THREE.Color).copy(tc.particleSpark);
    (pU.uColTrunk.value as THREE.Color).copy(tc.treeTrunk);
    pU.uBreathWaveY.value = breathWaveY;

    const targetTreeMode = this.mode === 'tree' ? 1.0 : 0.0;
    this.treeAccentFactor = THREE.MathUtils.lerp(
      this.treeAccentFactor,
      targetTreeMode,
      Math.min(1, safeDt * 3.2)
    );
    pU.uTreeMode.value = this.treeAccentFactor;
    pU.uTextMode.value = THREE.MathUtils.lerp(
      pU.uTextMode.value as number,
      this.mode === 'text' ? 1.0 : 0.0,
      Math.min(1, safeDt * 3.6)
    );
    const targetTension = this.entrance.active && !this.finaleCinema.active
      ? entranceBreathTension
      : this.gestureTension;
    pU.uTension.value = THREE.MathUtils.lerp(
      pU.uTension.value as number,
      targetTension,
      Math.min(1, safeDt * (this.entrance.active ? 9.0 : 5.0))
    );
    pU.uPulseProgress.value = pulse.progress;
    pU.uPulseIntensity.value = pulse.intensity;
    (pU.uPulseColor.value as THREE.Color).copy(pulse.color);
    (pU.uPointerPos.value as THREE.Vector3).copy(this.pointerLocal);
    (pU.uPointerVel.value as THREE.Vector3).copy(this.pointerVelLocal);
    pU.uPointerStrength.value = this.pointerForceStrength;
    pU.uSoften.value = this.themeEngine.letterSoften;

    // 8. 更新背景深空、FBM 丝绸极光、流星与树底无边界暗镜星海
    const targetPoolSpread =
      this.mode === 'galaxy' ? 1.42 : this.mode === 'sphere' ? 1.2 : this.mode === 'text' ? 0.92 : 1.0;
    this.modePoolSpread = THREE.MathUtils.lerp(this.modePoolSpread, targetPoolSpread, Math.min(1, safeDt * 2.8));
    const poolEnergy = this.entrance.active
      ? this.entrance.progress < 0.17
        ? 0.20
        : this.entrance.progress < 0.65
          ? 0.20 + 0.42 * THREE.MathUtils.smoothstep(this.entrance.progress, 0.17, 0.54)
          : 0.62 + 0.38 * THREE.MathUtils.smoothstep(this.entrance.progress, 0.65, 0.80)
      : 1.0;

    const treeFloorWeight =
      this.mode === 'tree'
        ? 1.0
        : this.mode === 'galaxy'
          ? 0.26
          : this.mode === 'text'
            ? 0.42
            : 0.58;

    const terrainWeight = this.mode === 'galaxy' || this.mode === 'text' ? 0.0 : 1.0;

    this.backdrop.update({
      dt: safeDt,
      elapsed,
      theme: this.themeEngine,
      auroraEnabled: this.auroraEnabled,
      poolEnergy,
      poolSpread: this.modePoolSpread,
      entranceRippleProgress: entranceRippleProg,
      entranceRippleStrength,
      treeFloorWeight,
      pointerWorld: this.pointerWorld,
      pointerStrength: this.pointerForceStrength,
      suppressMeteors:
        (this.finaleCinema.active && this.finaleCinema.stage === 'letterBackdrop') ||
        (this.entrance.active && this.entrance.progress < 0.24),
      skyAwaken,
      skyFlash,
      floorAwaken,
      galaxyReveal,
      auroraCurtain,
      starAwakenWave,
      snowFlowSpeed,
      snowSwirl,
      snowOpacity,
      horizonMistGlow,
      terrainWeight,
      foregroundDustBoost,
      foregroundDustUpdraft,
    });

    // 9. 更新树芯体积光、24 颗复古玻璃球、152 颗微星钻与精工镂空金丝伯利恒顶星
    //    将新五幕加冕卡点（u=0.65）精确映射至 Accents 内部顶星弹跃区间（0.675..0.785），零改动 SnowGlobeAccents.ts
    const rawU = this.entrance.progress;
    const accentsEntranceProgress = !this.entrance.active
      ? 1.0
      : rawU < 0.635
        ? (rawU / 0.635) * 0.66
        : rawU < 0.65
          ? THREE.MathUtils.lerp(0.675, 0.690, (rawU - 0.635) / 0.015)
          : rawU < 0.73
            ? THREE.MathUtils.lerp(0.690, 0.785, (rawU - 0.65) / 0.08)
            : THREE.MathUtils.lerp(0.785, 1.0, (rawU - 0.73) / 0.27);

    this.accents.update({
      dt: safeDt,
      elapsed,
      theme: this.themeEngine,
      treeWeight: this.treeAccentFactor,
      entranceProgress: accentsEntranceProgress,
      spiralClimbProgress: Math.min(1, spiralClimb),
      breathWaveHeight: breathWaveY,
      starShockProgress: starShockProg,
      starShockStrength,
    });

    // 10. 更新 5 束游离盘旋上升星轨流光精灵（顶星加冕后绚丽渐显融入）
    const wispVis = this.entrance.active
      ? THREE.MathUtils.smoothstep(this.entrance.progress, 0.65, 0.86)
      : 1.0;
    this.wisps.update(elapsed, this.themeEngine, this.mode, wispVis);

    // 11. 更新超纤细鎏金悬浮相片画廊与手势悬停光晕
    this.updateFloatingPhotos(safeDt, elapsed, gestureLive, photosPickable);

    // 12. 更新手势星芒准星 HUD（拾取投影已提前至 updateGestureControl 之前执行）
    if (gestureLive) {
      const hover = this.picker.hoverIdx;
      const isViewing = this.focusedPhotoIdx !== null;
      const hoverTitle =
        !isViewing && hover !== null && this.treePhotos[hover]
          ? this.treePhotos[hover].displayTitle
          : null;
      const isLocked = !isViewing && hover !== null && this.picker.lockedIdx === hover;
      const labelOverride = isViewing
        ? '再捏收拢'
        : hoverTitle
          ? `轻捏展开「${hoverTitle}」`
          : null;
      const modeHint =
        g.handCount >= 2
          ? '双手拉开 / 合拢 · 缩放景深'
          : g.gesture === 'point'
            ? '指尖拨动星尘'
            : g.gesture === 'victory'
              ? '剪刀手 · 流光换主题'
              : null;
      this.cursorHud.update(
        g,
        {
          hoverLabel: hoverTitle,
          labelOverride,
          locked: isLocked,
          grabbed: isViewing,
          modeHint,
          accentColor: `#${tc.particleRibbon.getHexString()}`,
        },
        safeDt
      );
    } else {
      if (this.picker.hoverIdx !== null || this.picker.lockedIdx !== null) this.picker.reset();
      this.cursorHud.hide();
    }
  }

  private updateIdleTurntable(safeDt: number, elapsed: number): void {
    // 阻尼消散惯性旋转与手掌张力
    this.pivotVelY *= Math.exp(-safeDt * 3.8);
    this.pivotTiltX = THREE.MathUtils.lerp(this.pivotTiltX, 0, safeDt * 3.0);
    this.gestureTension = THREE.MathUtils.lerp(this.gestureTension, 0, safeDt * 3.2);

    if (this.mode === 'text' || this.mode === 'snowflake') {
      this.worldPivot.rotation.y = THREE.MathUtils.lerp(
        this.worldPivot.rotation.y,
        Math.sin(elapsed * 0.38) * 0.12,
        safeDt * 4.2
      );
      this.worldPivot.rotation.z =
        this.mode === 'snowflake'
          ? THREE.MathUtils.lerp(this.worldPivot.rotation.z, Math.sin(elapsed * 0.3) * 0.22, safeDt * 2.8)
          : THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 4.0);
    } else {
      this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 4.0);
      if (this.focusedPhotoIdx === null) {
        const baseSpin = this.mode === 'galaxy' ? 0.068 : 0.135;
        // 开场螺旋爬升与屏息聚能期保持树轴稳定，加冕爆燃后再顺滑融回悠然自转
        const spinGate = this.entrance.active
          ? THREE.MathUtils.smoothstep(this.entrance.progress, 0.74, 0.94)
          : 1.0;
        this.worldPivot.rotation.y += safeDt * (baseSpin * spinGate + this.pivotVelY);
      }
    }
    this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, this.pivotTiltX, safeDt * 3.0);

    // 电影运镜掌控期间跳过 OrbitControls.update，防止阻尼与强制竖直覆盖 200° 轨道与局部光轴 Roll
    if (this.entrance.active && this.entrance.cameraOwned) {
      return;
    }

    this.controls.update();

    // 若用户中途交互打断电影运镜，平滑把剩余 Roll 与 FOV 柔和归正，实现零跳变无缝接管
    if (this.entrance.rollRecovering) {
      this.entrance.currentRoll *= Math.exp(-safeDt * 9.5);
      if (Math.abs(this.entrance.currentRoll) < 0.0004) {
        this.entrance.currentRoll = 0;
        this.entrance.rollRecovering = false;
      } else {
        this.camera.rotateZ(this.entrance.currentRoll);
      }
    }
    if (this.entrance.fovRecovering) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 45.0, 1 - Math.exp(-safeDt * 7.5));
      if (Math.abs(this.camera.fov - 45.0) < 0.05) {
        this.camera.fov = 45.0;
        this.entrance.fovRecovering = false;
      }
      this.camera.updateProjectionMatrix();
    }
  }

  private updateGestureControl(
    g: ReturnType<HandGestureController['getFrame']>,
    safeDt: number,
    now: number,
    photosPickable: boolean
  ): void {
    if (g.handCount >= 2 && Math.abs(g.twoHandDelta) > 0.001) {
      // 双手拉开/合拢无级缩放镜头景深
      const dist = this.camera.position.distanceTo(this.controls.target);
      const maxGestureDist = Math.max(36.0, this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV) * 1.25);
      const nextDist = THREE.MathUtils.clamp(dist - g.twoHandDelta * 14.0, 6.2, maxGestureDist);
      this.tmpVec.copy(this.camera.position).sub(this.controls.target).normalize().multiplyScalar(nextDist);
      this.camera.position.copy(this.controls.target).add(this.tmpVec);
      if (this.focusedPhotoIdx === null) {
        if (g.twoHandSpan > 0.58 && this.mode === 'tree') {
          this.setMode('galaxy');
          this.callbacks.onToast('双手展开 · 星河破界盛放！');
        } else if (g.twoHandSpan < 0.22 && this.mode === 'galaxy') {
          this.setMode('tree');
          this.callbacks.onToast('双手合拢 · 星尘重聚圣诞树');
        }
      }
    } else {
      // 瞄准与旋转彻底解耦：吸附目标、捏合中或赏图期间平滑刹停，稳住星辰记忆泡等你轻捏
      const freeAim = this.focusedPhotoIdx === null && this.picker.hoverIdx === null && !g.pinching;
      if (freeAim) {
        // 屏幕左右外侧（x < 0.16 或 x > 0.84）提供柔和连续转向
        const edgePush = gestureEdgePush(g.cursorX, 0.16);
        const inAimZone = g.cursorX >= 0.18 && g.cursorX <= 0.82;
        let velPush = 0;
        if (inAimZone) {
          // 中央稳定瞄准区施加明显速度死区：平稳瞄准绝不晃树，仅快速大幅平挥才带动惯性旋转
          const velDeadzone = 0.58;
          const absVx = Math.abs(g.velX);
          if (absVx > velDeadzone) {
            velPush = THREE.MathUtils.clamp(Math.sign(g.velX) * (absVx - velDeadzone) * 0.58, -1.45, 1.45);
          }
        }
        const targetVelY = -edgePush * 1.15 + velPush;
        this.pivotVelY = THREE.MathUtils.lerp(this.pivotVelY, targetVelY, safeDt * 5.2);
        this.worldPivot.rotation.y += this.pivotVelY * safeDt;
        const targetTilt = THREE.MathUtils.clamp((g.cursorY - 0.5) * 0.18, -0.12, 0.12);
        this.pivotTiltX = THREE.MathUtils.lerp(this.pivotTiltX, targetTilt, safeDt * 3.5);
      } else {
        this.pivotVelY *= Math.exp(-safeDt * 12.0);
        if (Math.abs(this.pivotVelY) < 0.002) this.pivotVelY = 0;
      }
    }

    this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, this.pivotTiltX, safeDt * 3.5);
    this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 3.5);

    // 连续手掌开合度微调粒子呼吸张力（握紧 -0.18，自然 0，大张 +0.34）
    this.gestureTension = THREE.MathUtils.clamp((g.openness - 0.5) * 0.65, -0.22, 0.38);

    if (g.gesture !== this.lastGesture) {
      const prev = this.lastGesture;
      if (g.gesture === 'pinch' && prev !== 'pinch') {
        // 轻捏切换（Toggle）：展开无需一直死捏，再轻捏一下优雅收拢（420ms 防连击冷却）
        if (now >= this.pinchToggleCooldownUntil) {
          if (this.focusedPhotoIdx !== null) {
            this.focusedPhotoIdx = null;
            this.pinchToggleCooldownUntil = now + 420;
            this.emitState();
            this.callbacks.onToast('轻捏收拢 · 记忆化作星泡回归树梢');
          } else if (photosPickable) {
            const best = this.picker.resolvePinchTarget(g, now);
            if (best !== null && this.treePhotos[best]) {
              this.focusedPhotoIdx = best;
              this.pinchToggleCooldownUntil = now + 420;
              this.clearFocusHoverTooltip();
              this.audio.playSparkleChime();
              this.emitState();
              this.callbacks.onToast(`轻捏展开 · 正在欣赏「${this.treePhotos[best].displayTitle}」`);
            } else {
              this.callbacks.onToast('将星芒准星移近星辰记忆泡，光环锁住后轻捏即可展开');
            }
          }
        }
      } else if (g.gesture === 'fist') {
        // 正在赏图时握拳先收拢照片，不瞬间硬切形态
        if (this.focusedPhotoIdx !== null) {
          this.focusedPhotoIdx = null;
          this.pinchToggleCooldownUntil = now + 420;
          this.emitState();
          this.callbacks.onToast('握拳收拢 · 返回星光圣诞树');
        } else if (this.mode !== 'tree') {
          this.setMode('tree');
          this.callbacks.onToast('手势识别：握拳 · 粒子重聚为圣诞树');
        }
      } else if (g.gesture === 'open' && prev !== 'pinch') {
        // 赏图期间严禁张掌切星河打断看图
        if (this.focusedPhotoIdx === null && this.mode !== 'galaxy') {
          this.setMode('galaxy');
          this.callbacks.onToast('手势识别：张掌 · 圣诞树化作璀璨星河');
        }
      } else if (g.gesture === 'victory' && this.focusedPhotoIdx === null && now >= this.themeCycleCooldownUntil) {
        this.themeCycleCooldownUntil = now + 1550;
        this.cycleTheme(false);
      }
      this.lastGesture = g.gesture;
    }

    this.controls.update();
  }

  private updatePointerVortexField(
    safeDt: number,
    gestureLive: boolean,
    g: ReturnType<HandGestureController['getFrame']>
  ): void {
    const useHandPointer =
      gestureLive &&
      (g.gesture === 'point' || g.gesture === 'open' || g.gesture === 'none') &&
      !g.pinching &&
      this.focusedPhotoIdx === null;
    const useMousePointer = !gestureLive && this.pointerHovering && !this.finaleCinema.active;

    const wantActive = useHandPointer || useMousePointer;
    const targetStrength = useHandPointer
      ? g.gesture === 'point'
        ? 1.15
        : 0.68
      : useMousePointer
        ? 0.72
        : 0;

    this.pointerForceStrength = THREE.MathUtils.lerp(
      this.pointerForceStrength,
      targetStrength,
      1 - Math.exp(-safeDt * (wantActive ? 8.0 : 4.5))
    );

    if (!wantActive && this.pointerForceStrength < 0.01) {
      this.pointerVelLocal.set(0, 0, 0);
      return;
    }

    if (useHandPointer) {
      this.pointerNdc.set(g.pointerX * 2 - 1, -(g.pointerY * 2 - 1));
    }

    // 与经过原点且面向相机的交互平面求交，得到精准直观的 3D 指针深度
    this.camera.getWorldDirection(this.tmpCamDir);
    this.pointerPlane.setFromNormalAndCoplanarPoint(this.tmpCamDir, this.controls.target);
    this.pointerRaycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.pointerRaycaster.ray.intersectPlane(this.pointerPlane, this.pointerWorld)) {
      this.worldPivot.updateMatrixWorld();
      this.tmpInvPivot.copy(this.worldPivot.matrixWorld).invert();
      this.prevPointerLocal.copy(this.pointerLocal);
      this.pointerLocal.copy(this.pointerWorld).applyMatrix4(this.tmpInvPivot);

      if (this.prevPointerLocal.y < 500) {
        const invDt = 1 / Math.max(0.012, safeDt);
        this.tmpVec.subVectors(this.pointerLocal, this.prevPointerLocal).multiplyScalar(invDt * 0.14);
        this.tmpVec.clampLength(0, 3.2);
        this.pointerVelLocal.lerp(this.tmpVec, Math.min(1, safeDt * 10));
      } else {
        this.pointerVelLocal.set(0, 0, 0);
      }
    }
  }

  private updateFinaleCinema(safeDt: number): void {
    this.finaleCinema.elapsed += safeDt;
    this.finaleCinema.stageElapsed += safeDt;
    const su = Math.min(1, this.finaleCinema.stageElapsed / Math.max(0.5, this.finaleCinema.stageDuration));
    const easeSu = su < 0.5 ? 2 * su * su : 1 - Math.pow(-2 * su + 2, 2) / 2;

    if (this.finaleCinema.stage === 'introTree') {
      const fullDist = this.computeFullTreeCameraDistance(DEFAULT_CAMERA_FOV);
      const angle = THREE.MathUtils.lerp(-0.22, 0.16, easeSu);
      const radius = THREE.MathUtils.lerp(15.5, fullDist, easeSu);
      const height = THREE.MathUtils.lerp(-0.15, DEFAULT_TREE_CAM_Y, easeSu);
      this.finaleCinema.desiredCamPos.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      this.finaleCinema.desiredLookPos.set(0, DEFAULT_TREE_LOOK_Y, 0);
      this.finaleCinema.desiredFov = THREE.MathUtils.lerp(48.0, DEFAULT_CAMERA_FOV, easeSu);
      this.finaleCinema.roll = Math.sin(su * Math.PI) * 0.012;
      this.worldPivot.rotation.y += safeDt * 0.22;
      this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, 0, safeDt * 3.0);
      this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 3.0);
    } else if (this.finaleCinema.stage === 'textShowcase') {
      const dir = this.finaleCinema.wordIndex % 2 === 0 ? 1 : -1;
      const arcAngle = THREE.MathUtils.lerp(-0.18 * dir, 0.18 * dir, easeSu);
      const radius = THREE.MathUtils.lerp(14.0, 12.2, easeSu);
      const height = 0.65 + Math.sin(su * Math.PI) * 0.42;
      this.finaleCinema.desiredCamPos.set(Math.sin(arcAngle) * radius, height, Math.cos(arcAngle) * radius);
      this.finaleCinema.desiredLookPos.set(0, 0.35, 0);
      this.finaleCinema.desiredFov = 43.0 - Math.sin(su * Math.PI) * 1.8;
      this.finaleCinema.roll = 0;
      this.worldPivot.rotation.y = THREE.MathUtils.lerp(this.worldPivot.rotation.y, 0, safeDt * 4.5);
      this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, 0, safeDt * 4.0);
      this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 4.0);
    } else if (this.finaleCinema.stage === 'galaxyPhotos') {
      const burstKick = Math.sin(Math.min(1, su * 2.6) * Math.PI) * 2.1;
      const orbitAngle = THREE.MathUtils.lerp(0.18, 1.42, easeSu);
      const radius = THREE.MathUtils.lerp(13.8, 10.6, easeSu) + burstKick;
      const height = THREE.MathUtils.lerp(1.4, -0.45, easeSu) + Math.sin(su * Math.PI * 1.5) * 1.05;
      this.finaleCinema.desiredCamPos.set(Math.sin(orbitAngle) * radius, height, Math.cos(orbitAngle) * radius);
      this.finaleCinema.desiredLookPos.set(0, 0.24, 0);
      this.finaleCinema.desiredFov = 48.5 - easeSu * 4.5 + burstKick * 1.2;
      this.finaleCinema.roll = Math.sin(su * Math.PI) * -0.02;
      if (this.focusedPhotoIdx === null) {
        this.worldPivot.rotation.y += safeDt * 0.2;
      }
      this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, 0, safeDt * 3.0);
      this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 3.0);
    } else {
      // 幕 4：静谧深空星河背景（配合情书自动柔化护眼）
      const driftAngle = this.finaleCinema.stageElapsed * 0.065 + 1.42;
      this.finaleCinema.desiredCamPos.set(
        Math.sin(driftAngle) * 14.0,
        0.9 + Math.sin(this.finaleCinema.stageElapsed * 0.2) * 0.38,
        Math.cos(driftAngle) * 14.0
      );
      this.finaleCinema.desiredLookPos.set(0, 0.35, 0);
      this.finaleCinema.desiredFov = 46;
      this.finaleCinema.roll = 0;
      this.worldPivot.rotation.y += safeDt * 0.048;
      this.worldPivot.rotation.x = THREE.MathUtils.lerp(this.worldPivot.rotation.x, 0, safeDt * 2.5);
      this.worldPivot.rotation.z = THREE.MathUtils.lerp(this.worldPivot.rotation.z, 0, safeDt * 2.5);
    }

    const camFollow = Math.min(1, safeDt * (this.finaleCinema.stage === 'introTree' ? 3.2 : 3.8));
    this.finaleCinema.camPos.lerp(this.finaleCinema.desiredCamPos, camFollow);
    this.finaleCinema.lookPos.lerp(this.finaleCinema.desiredLookPos, Math.min(1, safeDt * 4.6));
    this.camera.position.copy(this.finaleCinema.camPos);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.finaleCinema.desiredFov, Math.min(1, safeDt * 4.2));
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.finaleCinema.lookPos);
    this.camera.rotation.z += this.finaleCinema.roll;
    this.controls.target.copy(this.finaleCinema.lookPos);
  }

  private updateFloatingPhotos(
    safeDt: number,
    elapsed: number,
    gestureLive: boolean,
    photosPickable: boolean
  ): void {
    if (this.treePhotos.length === 0) return;

    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpHeroLocal.copy(this.camera.position).addScaledVector(this.tmpCamDir, 4.1);
    this.worldPivot.updateMatrixWorld();
    this.tmpInvPivot.copy(this.worldPivot.matrixWorld).invert();
    this.tmpHeroLocal.applyMatrix4(this.tmpInvPivot);
    // 局部坐标系下的相机位置（用于悬停时将琉璃球微微向镜头前探，避开松枝粒子遮挡）
    this.tmpCamPos.copy(this.camera.position).applyMatrix4(this.tmpInvPivot);

    const photosDimmed = this.mode === 'text' || this.mode === 'snowflake';
    const tc = this.themeEngine.colors;
    const frameGold = tc.frameGold;
    const entranceScale = this.entrance.active
      ? THREE.MathUtils.smoothstep(this.entrance.progress, 0.56, 0.86)
      : 1.0;

    // 预计算四主题同步色（零 GC）：外鎏金连珠框、内细金线、黄铜铭牌、极克制吸收 8% 主题环境倾向的红丝带松枝与暖象牙米白嵌边
    this.tmpFrameTint.copy(frameGold).lerp(tc.particleRibbon, 0.14);
    this.tmpFilletColor.copy(frameGold).lerp(tc.particleSpark, 0.22);
    this.tmpPlaqueColor.copy(this.plaqueWarmBase).lerp(frameGold, 0.18);
    this.tmpDecorTint.copy(this.decorNeutralBase).lerp(frameGold, 0.08);
    this.tmpMatCardColor.copy(this.matIvoryDiffuseBase).lerp(frameGold, 0.065);
    this.tmpMatCardEmissive.copy(this.matIvoryEmissiveBase).lerp(tc.particleRibbon, 0.065);

    // 聚焦态视口安全可视范围（距离 4.1 处），防止宽横图或偏窄窗口裁切金框边缘
    const focusVisibleH = 2.0 * 4.1 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const focusVisibleW = focusVisibleH * Math.max(0.65, this.camera.aspect);

    for (let idx = 0; idx < this.treePhotos.length; idx++) {
      const tp = this.treePhotos[idx];
      const isFocused = this.focusedPhotoIdx === idx;
      const gestureHover =
        gestureLive && photosPickable && this.focusedPhotoIdx === null && this.picker.hoverIdx === idx;
      const pointerHover =
        !gestureLive && photosPickable && this.focusedPhotoIdx === null && this.hoveredPhotoIdx === idx;
      const isHover = gestureHover || pointerHover;

      // 圣诞树/雪花/文字/星核态收束为清透星辰记忆泡，点击/捏合聚焦或切「星河模式」丝滑展开 1956 典藏相框
      const wantCard = isFocused || this.mode === 'galaxy';
      tp.cardBlend = THREE.MathUtils.lerp(
        tp.cardBlend,
        wantCard ? 1 : 0,
        1 - Math.exp(-safeDt * (isFocused ? 9.5 : 5.8))
      );
      tp.hoverBlend = THREE.MathUtils.lerp(
        tp.hoverBlend,
        isHover ? 1 : 0,
        1 - Math.exp(-safeDt * 10.0)
      );

      if (isFocused) {
        this.tmpVec.copy(this.tmpHeroLocal);
      } else if (photosDimmed) {
        const pAng = (idx / Math.max(1, this.treePhotos.length)) * Math.PI * 2 + elapsed * 0.06;
        this.tmpVec.set(Math.cos(pAng) * 9.0, Math.sin(pAng) * 4.6, -3.4);
      } else {
        this.tmpVec.lerpVectors(tp.treePos, tp.galaxyPos, this.mode === 'galaxy' ? 1 : 0);
        this.tmpVec.y += Math.sin(elapsed * 1.35 + tp.phase) * 0.10;
        if (this.mode === 'tree' && tp.hoverBlend > 0.005) {
          this.tmpLookPos.subVectors(this.tmpCamPos, this.tmpVec).normalize();
          this.tmpVec.addScaledVector(this.tmpLookPos, 0.28 * tp.hoverBlend);
        }
      }

      tp.refs.group.position.lerp(this.tmpVec, Math.min(1, safeDt * (isFocused ? 7.8 : isHover ? 7.5 : 4.4)));
      tp.refs.group.lookAt(this.camera.position);

      let focusTargetSc = 2.00;
      if (isFocused) {
        // 预留外缘红丝带蝴蝶结与松枝探出的安全边距，避免宽横图或偏窄窗口裁切角饰
        const maxByH = (focusVisibleH * 0.76) / Math.max(0.5, tp.refs.frameOuterH);
        const maxByW = (focusVisibleW * 0.80) / Math.max(0.5, tp.refs.frameOuterW);
        focusTargetSc = Math.min(2.00, maxByH, maxByW);
      }
      const masterTargetSc =
        (isFocused ? focusTargetSc : photosDimmed ? 0.54 : this.mode === 'galaxy' ? 1.10 : 1.0) * entranceScale;
      const masterSc = THREE.MathUtils.lerp(
        tp.refs.group.scale.x,
        Math.max(0.001, masterTargetSc),
        Math.min(1, safeDt * (isFocused ? 8.5 : 6.0))
      );
      tp.refs.group.scale.setScalar(masterSc);
      const groupVis = masterSc > 0.015;
      tp.refs.group.visible = groupVis;
      tp.refs.hitMesh.visible = groupVis && photosPickable;

      // 1. 三层清透光学星辰记忆泡子层（待机 100% 隐藏照片，悬停丝滑放大至 ~1.22x、星核柔散并圆形羽化显影）
      const orbAlpha = THREE.MathUtils.smoothstep(1.0 - tp.cardBlend, 0.08, 0.90);
      tp.refs.orbGroup.visible = orbAlpha > 0.015;
      if (tp.refs.orbGroup.visible) {
        const orbSc = 1.0 + tp.hoverBlend * 0.22 + tp.cardBlend * 0.24;
        tp.refs.orbGroup.scale.setScalar(orbSc);

        // 连续角相位积分：待机缓慢巡游，悬停丝滑加速微旋（绝无相位倒跳）
        tp.orbSpinPhase += safeDt * (0.95 + tp.hoverBlend * 2.95);
        tp.orbDustPhase += safeDt * (1.0 + tp.hoverBlend * 1.45);

        const elevateOrder = tp.hoverBlend > 0.08;
        tp.refs.orbPhotoMesh.renderOrder = elevateOrder ? 5 : 0;
        tp.refs.diamondMesh.renderOrder = elevateOrder ? 6 : 0;
        tp.refs.starFlareMesh.renderOrder = elevateOrder ? 6 : 0;
        tp.refs.orbitDustPoints.renderOrder = elevateOrder ? 6 : 0;
        tp.refs.orbShellMesh.renderOrder = elevateOrder ? 7 : 0;

        // ① 外壳层：清透 Fresnel 折射水晶微泡，严格读取四主题实时色彩
        const shellU = tp.refs.orbShellMat.uniforms;
        (shellU.uFrameColor.value as THREE.Color).copy(frameGold);
        (shellU.uRibbonColor.value as THREE.Color).copy(tc.particleRibbon);
        (shellU.uSparkColor.value as THREE.Color).copy(tc.particleSpark);
        shellU.uHover.value = tp.hoverBlend;
        shellU.uOpacity.value = orbAlpha;
        shellU.uSpinPhase.value = tp.orbSpinPhase;

        // ② 星核层：待机优雅自转呼吸，悬停时钻石/星芒轻柔散隐、4 粒星尘向外舒展环绕水晶环
        const corePulse = 0.86 + 0.14 * Math.sin(elapsed * 2.3 + tp.phase);
        const centerCoreFade = 1.0 - THREE.MathUtils.smoothstep(tp.hoverBlend, 0.04, 0.72);
        const centerCoreOpacity = centerCoreFade * orbAlpha;
        const centerVisible = centerCoreOpacity > 0.008;
        tp.refs.diamondMesh.visible = centerVisible;
        tp.refs.starFlareMesh.visible = centerVisible;
        if (centerVisible) {
          tp.refs.diamondMesh.rotation.y = elapsed * 0.75 + tp.phase;
          tp.refs.diamondMesh.rotation.x = Math.sin(elapsed * 0.55 + tp.phase) * 0.28;
          const dSc = 0.72 + 0.28 * centerCoreFade;
          tp.refs.diamondMesh.scale.set(0.78 * dSc, 1.24 * dSc, 0.78 * dSc);
          const dU = tp.refs.diamondMat.uniforms;
          (dU.uEdgeColor.value as THREE.Color).copy(frameGold);
          (dU.uFacetColor.value as THREE.Color).copy(tc.particleRibbon);
          (dU.uCoreColor.value as THREE.Color).copy(tc.particleSpark);
          dU.uOpacity.value = centerCoreOpacity;
          dU.uPulse.value = corePulse;

          const fSc = 0.84 + 0.16 * corePulse;
          tp.refs.starFlareMesh.scale.setScalar(fSc * (0.7 + 0.3 * centerCoreFade));
          const fU = tp.refs.starFlareMat.uniforms;
          (fU.uCoreColor.value as THREE.Color).copy(tc.particleSpark);
          (fU.uHaloColor.value as THREE.Color).copy(tc.particleRibbon);
          fU.uOpacity.value = centerCoreOpacity;
          fU.uPulse.value = corePulse;
        }

        const dustU = tp.refs.orbitDustMat.uniforms;
        (dustU.uCoreColor.value as THREE.Color).copy(tc.particleSpark);
        (dustU.uGlowColor.value as THREE.Color).copy(tc.particleRibbon);
        dustU.uTime.value = tp.orbDustPhase;
        dustU.uSpread.value = 1.0 + tp.hoverBlend * 0.48;
        dustU.uOpacity.value = orbAlpha * (1.0 - tp.hoverBlend * 0.38);

        // ③ 隐藏照片层：待机严格隐藏（visible = false, opacity = 0），悬停圆形羽化柔和显影
        const photoReveal = THREE.MathUtils.smoothstep(tp.hoverBlend, 0.06, 0.94);
        const showOrbPhoto = photoReveal * orbAlpha > 0.005;
        tp.refs.orbPhotoMesh.visible = showOrbPhoto;
        if (showOrbPhoto) {
          const pU = tp.refs.orbPhotoMat.uniforms;
          pU.uReveal.value = photoReveal;
          pU.uOpacity.value = orbAlpha;
        }
      }

      // 聚焦态微视差阻尼倾角（±2.7°~3.0°）：支持鼠标或手掌微移体验相框立体高光，收拢时平滑归零
      const allowHandParallax = isFocused && !this.finaleCinema.active && gestureLive;
      const allowMouseParallax = isFocused && !this.finaleCinema.active && !gestureLive && this.pointerHovering;
      let parallaxX = 0;
      let parallaxY = 0;
      if (allowHandParallax) {
        const gf = this.gestureController.getFrame();
        parallaxX = gf.cursorX * 2 - 1;
        parallaxY = -(gf.cursorY * 2 - 1);
      } else if (allowMouseParallax) {
        parallaxX = this.pointerNdc.x;
        parallaxY = this.pointerNdc.y;
      }
      const allowParallax = allowHandParallax || allowMouseParallax;
      const targetTiltY = allowParallax
        ? THREE.MathUtils.clamp(parallaxX, -1, 1) * (3.0 * Math.PI / 180)
        : 0;
      const targetTiltX = allowParallax
        ? THREE.MathUtils.clamp(-parallaxY, -1, 1) * (2.7 * Math.PI / 180)
        : 0;
      const tiltSmooth = 1 - Math.exp(-safeDt * (isFocused ? 6.5 : 8.8));
      tp.tiltX = THREE.MathUtils.lerp(tp.tiltX, targetTiltX, tiltSmooth);
      tp.tiltY = THREE.MathUtils.lerp(tp.tiltY, targetTiltY, tiltSmooth);

      // 2. 1956 复古圣诞鎏金珠边 × 红丝带松枝典藏相框子层（聚焦或星河模式丝滑舒展显现）
      const cardAlpha = THREE.MathUtils.smoothstep(tp.cardBlend, 0.14, 0.96);
      tp.refs.cardGroup.visible = cardAlpha > 0.015;
      if (tp.refs.cardGroup.visible) {
        const cardSc = (0.48 + 0.52 * cardAlpha) * (isHover && !isFocused ? GESTURE_PICK_TUNING.hoverScale : 1.0);
        tp.refs.cardGroup.scale.setScalar(cardSc);
        tp.refs.cardGroup.rotation.set(tp.tiltX, tp.tiltY, 0);

        const solidCard = cardAlpha > 0.85;
        const baseOrder = isFocused ? 8 : 2;
        tp.refs.haloMesh.renderOrder = baseOrder;
        tp.refs.backMesh.renderOrder = baseOrder + 1;
        tp.refs.photoMesh.renderOrder = baseOrder + 2;
        tp.refs.matCardMesh.renderOrder = baseOrder + 2;
        tp.refs.filletMesh.renderOrder = baseOrder + 3;
        tp.refs.frameMesh.renderOrder = baseOrder + 3;
        tp.refs.plaqueMesh.renderOrder = baseOrder + 4;
        tp.refs.badgeMesh.renderOrder = baseOrder + 4;
        for (let k = 0; k < tp.refs.decorMeshes.length; k++) {
          tp.refs.decorMeshes[k].renderOrder = baseOrder + 5;
        }
        tp.refs.cornerSparkPoints.renderOrder = baseOrder + 6;

        // ① 外缘复古鎏金连珠阶梯框：聚焦态自发光压低至 0.13（0.10~0.16），立体金属明暗绝无塑料橙感
        tp.refs.frameMat.color.copy(this.tmpFrameTint);
        tp.refs.frameMat.emissive.copy(frameGold);
        tp.refs.frameMat.emissiveIntensity = isFocused ? 0.13 : isHover ? 0.115 : 0.095;
        tp.refs.frameMat.opacity = cardAlpha;
        tp.refs.frameMat.depthWrite = solidCard;

        // ② 中层暖象牙米白内嵌边：哑光低反光校准，融合 6.5% 主题环境光，严格低于 Bloom 阈值不发白
        tp.refs.matCardMat.color.copy(this.tmpMatCardColor);
        tp.refs.matCardMat.emissive.copy(this.tmpMatCardEmissive);
        tp.refs.matCardMat.emissiveIntensity = isFocused ? 0.35 : 0.30;
        tp.refs.matCardMat.opacity = cardAlpha;
        tp.refs.matCardMat.depthWrite = solidCard;

        // ③-A 内口极细 3D 斜切亮金内衬线
        tp.refs.filletMat.color.copy(this.tmpFilletColor);
        tp.refs.filletMat.emissive.copy(frameGold);
        tp.refs.filletMat.emissiveIntensity = isFocused ? 0.15 : isHover ? 0.13 : 0.10;
        tp.refs.filletMat.opacity = cardAlpha;
        tp.refs.filletMat.depthWrite = solidCard;

        // ④ 四角复古圣诞立体装饰与右上内角雪花徽章（保留 1956 圣诞暖调，仅吸收 8% 主题倾向）
        for (let k = 0; k < tp.refs.decorMats.length; k++) {
          const dm = tp.refs.decorMats[k];
          dm.color.copy(this.tmpDecorTint);
          dm.emissive.copy(this.tmpDecorTint);
          dm.emissiveIntensity = isFocused ? 0.25 : 0.20;
          dm.opacity = cardAlpha;
        }
        tp.refs.badgeMat.color.copy(this.tmpDecorTint);
        tp.refs.badgeMat.emissive.copy(this.tmpDecorTint);
        tp.refs.badgeMat.emissiveIntensity = isFocused ? 0.26 : 0.20;
        tp.refs.badgeMat.opacity = cardAlpha;

        // ⑤ 底部居中复古黄铜铭牌（✦ MERRY CHRISTMAS ✦）
        tp.refs.plaqueMat.color.copy(this.tmpPlaqueColor);
        tp.refs.plaqueMat.emissive.copy(frameGold);
        tp.refs.plaqueMat.emissiveIntensity = isFocused ? 0.17 : 0.13;
        tp.refs.plaqueMat.opacity = cardAlpha;

        // ③-B 高清照片主体（内凹装裱纵深阴影 + 微润玻璃光泽随倾角流转）
        tp.refs.photoMat.depthWrite = solidCard;
        tp.refs.photoMat.uniforms.uOpacity.value = cardAlpha;
        tp.refs.photoMat.uniforms.uDimVignette.value = isFocused ? 0.045 : 0.12;
        (tp.refs.photoMat.uniforms.uTilt.value as THREE.Vector2).set(tp.tiltX, tp.tiltY);
        tp.refs.photoMat.uniforms.uGlassSheen.value = isFocused ? 1.0 : 0.45;

        // ③-D 规整暗丝绒背板
        tp.refs.backMat.opacity = cardAlpha;
        tp.refs.backMat.depthWrite = solidCard;

        // ⑥ 纯净贴框微暖轮廓晕（聚焦态严格收敛至 0.15，落于 0.12~0.18）+ 外缘缓慢呼吸微星闪光
        (tp.refs.haloMat.uniforms.uColor.value as THREE.Color).copy(frameGold);
        (tp.refs.haloMat.uniforms.uAccentColor.value as THREE.Color).copy(tc.particleRibbon);
        tp.refs.haloMat.uniforms.uOpacity.value = (isFocused ? 0.15 : isHover ? 0.13 : 0.075) * cardAlpha;

        const spU = tp.refs.cornerSparkMat.uniforms;
        (spU.uColor.value as THREE.Color).copy(tc.particleSpark);
        (spU.uGoldColor.value as THREE.Color).copy(frameGold);
        spU.uTime.value = elapsed + tp.phase;
        spU.uOpacity.value = (isFocused ? 0.78 : isHover ? 0.56 : 0.36) * cardAlpha;
      }

      // 3. 拾取热区保持宽容好点（待机严格保留 3.8 记忆泡约 0.75×0.75 热区，展框态贴合新外框轮廓）
      if (tp.cardBlend < 0.5) {
        const orbHit = 0.75 * (1.0 + tp.hoverBlend * 0.22);
        tp.refs.hitMesh.scale.set(
          orbHit / Math.max(0.4, tp.refs.frameOuterW),
          orbHit / Math.max(0.4, tp.refs.frameOuterH),
          1
        );
        if (this.pickCandidates[idx]) {
          this.pickCandidates[idx].halfW = 0.42;
          this.pickCandidates[idx].halfH = 0.42;
        }
      } else {
        tp.refs.hitMesh.scale.set(1, 1, 1);
        if (this.pickCandidates[idx]) {
          this.pickCandidates[idx].halfW = GLOBE_PHOTO_HALF_W;
          this.pickCandidates[idx].halfH = GLOBE_PHOTO_HALF_H;
        }
      }
    }
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleRectInvalidate);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.removeEventListener('start', this.handleControlStart);
    this.unsubscribePhotos();
    this.disposeFloatingPhotos();
    this.controls.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.backdrop.dispose();
    this.accents.dispose();
    this.wisps.dispose();
    this.pointerTrail.dispose();
    this.heroComets.dispose();
    this.supernovaBurst.dispose();
  }
}
