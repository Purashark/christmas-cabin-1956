import * as THREE from 'three';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { resolvePublicUrl } from '../../utils/assetUrl';

export type StorybookPage = 0 | 1 | 2 | 3;
export type StorybookStage = 1 | 2 | 3;

export type StorybookPropId =
  | 's1_bell'
  | 's1_choir'
  | 's1_puppy'
  | 's2_sleigh'
  | 's2_cabins'
  | 's2_vane'
  | 's2_rowboat'
  | 's3_tree'
  | 's3_skaters'
  | 's3_snowman'
  | 's3_cocoa'
  | 's3_gift_sled';

export interface StorybookPropDescriptor {
  id: StorybookPropId;
  stage: StorybookStage;
  label: string;
  hint: string;
}

export const STORYBOOK_STAGE_META: Record<
  StorybookStage,
  {
    roman: string;
    title: string;
    subtitle: string;
    inspectHint: string;
    props: StorybookPropId[];
  }
> = {
  1: {
    roman: 'I',
    title: '雪夜小教堂',
    subtitle: 'Chapter I · 雪夜小教堂',
    inspectHint: '轻点钟楼铜钟、提灯唱诗班或雪地红围巾小犬触发惊喜 · 拖拽微绕 · 滚轮缩放',
    props: ['s1_bell', 's1_choir', 's1_puppy'],
  },
  2: {
    roman: 'II',
    title: '飞越极光雪峰',
    subtitle: 'Chapter II · 飞越极光雪峰',
    inspectHint: '轻点驯鹿雪橇、北欧雪屋、湖畔风向标或冰湖木划船触发惊喜 · 拖拽微绕 · 滚轮缩放',
    props: ['s2_sleigh', 's2_cabins', 's2_vane', 's2_rowboat'],
  },
  3: {
    roman: 'III',
    title: '璀璨圣诞广场',
    subtitle: 'Chapter III · 璀璨圣诞广场',
    inspectHint: '轻点圣诞树、滑冰者、热可可木屋、雪人或礼盒小雪橇触发惊喜 · 拖拽微绕 · 滚轮缩放',
    props: ['s3_tree', 's3_skaters', 's3_snowman', 's3_cocoa', 's3_gift_sled'],
  },
};

export const STORYBOOK_PROP_CATALOG: Record<StorybookPropId, StorybookPropDescriptor> = {
  s1_bell: {
    id: 's1_bell',
    stage: 1,
    label: '钟楼黄铜大钟',
    hint: '点击敲响平安夜教堂钟声并震落屋檐雪粉',
  },
  s1_choir: {
    id: 's1_choir',
    stage: 1,
    label: '提灯唱诗班',
    hint: '点击聆听平安夜三声部圣歌并飘起暖金音符',
  },
  s1_puppy: {
    id: 's1_puppy',
    stage: 1,
    label: '雪地红围巾小犬',
    hint: '点击逗它摇尾欢跃、抖落雪花并轻汪回应',
  },
  s2_sleigh: {
    id: 's2_sleigh',
    stage: 2,
    label: '凌空驯鹿雪橇',
    hint: '点击跃升翻弧洒下圣诞金尘与驯鹿银铃',
  },
  s2_cabins: {
    id: 's2_cabins',
    stage: 2,
    label: '北欧圆木雪屋',
    hint: '点击抖落屋顶松雪并从烟囱噗嗤蹦出暖烟圈',
  },
  s2_vane: {
    id: 's2_vane',
    stage: 2,
    label: '湖畔星徽风向标',
    hint: '点击迎着极光微风疾速旋转',
  },
  s2_rowboat: {
    id: 's2_rowboat',
    stage: 2,
    label: '冰湖覆雪木划船',
    hint: '点击轻摇木舟激起冰湖晶莹涟漪与水珠微光',
  },
  s3_tree: {
    id: 's3_tree',
    stage: 3,
    label: '八音盒彩灯圣诞树',
    hint: '点击点亮三色灯波浪潮与清脆八音盒旋律',
  },
  s3_skaters: {
    id: 's3_skaters',
    stage: 3,
    label: '冰面滑冰者',
    hint: '点击加速华尔兹旋转划起晶莹冰花',
  },
  s3_snowman: {
    id: 's3_snowman',
    stage: 3,
    label: '招手礼帽雪人',
    hint: '点击礼貌鞠躬致意并歪帽弹起抖雪',
  },
  s3_cocoa: {
    id: 's3_cocoa',
    stage: 3,
    label: '热可可市集木屋',
    hint: '点击升腾浓醇热可可蒸汽与暖杯轻叮',
  },
  s3_gift_sled: {
    id: 's3_gift_sled',
    stage: 3,
    label: '满载礼盒小雪橇',
    hint: '点击摇响车头黄铜小铃并弹起漫天金星',
  },
};

export interface StorybookPropTriggerResult {
  propId: StorybookPropId;
  label: string;
  message: string;
  newlyDiscovered: boolean;
  allCollectedNow: boolean;
  discoveredCount: number;
  totalCount: number;
}

export interface PopupStorybookRigCallbacks {
  spawnSparkleBurst: (origin: THREE.Vector3, count: number) => void;
  onToast: (message: string) => void;
  onDiscoverEgg?: (eggId: string) => void;
  onPageChange?: (page: StorybookPage) => void;
  onAllPropsCollected?: () => void;
}

/**
 * Ported from xikhar/papercraft `FlapSpring`:
 * One scalar p (0 = flat, 1 = upright, > 1 = overshoot).
 * Rises on a soft cardstock spring, latches at upright into a 4.5 Hz quiver
 * whose air drag + crease friction settles cleanly (~8-15% overshoot, still in ~0.9s);
 * falls softly after a slight unlatch twitch and lands with a tiny paper slap.
 */
class FlapSpring {
  p: number;
  v = 0;
  target: number;
  locked: boolean;
  atRest = true;
  private readonly kUp: number;
  private readonly cUp: number;
  private readonly wL: number;
  private readonly zL: number;
  private readonly dragL: number;
  private readonly fricL: number;
  private readonly kDn: number;
  private readonly cDn: number;
  private readonly gDn: number;
  private readonly antic: number;
  private readonly rest: number;
  private readonly minBounce: number;

  constructor(opts: { p?: number; size?: number; jitter?: number } = {}) {
    const p = opts.p ?? 0;
    const size = opts.size ?? 0.4;
    const jitter = opts.jitter ?? 0;
    const t = Math.min(1, Math.max(0, (size - 0.12) / 0.58));
    const fs = (1.14 + (0.88 - 1.14) * t) * (1 + jitter * 0.03);
    const wob = 1 + t;
    this.p = p;
    this.target = p;
    this.locked = p >= 1;
    this.kUp = 62 * fs * fs;
    this.cUp = 5 * fs * (1 - 0.5 * t);
    this.wL = 2 * Math.PI * 4.5 * (1 + jitter * 0.03);
    this.zL = 0.04 / Math.sqrt(wob);
    this.dragL = 3.5 / Math.sqrt(wob);
    this.fricL = 2.2 * fs * (1 + 0.8 * t);
    this.kDn = 10 * fs * fs;
    this.cDn = 4.5 * fs;
    this.gDn = 5 * fs * fs;
    this.antic = 1.2 * fs;
    this.rest = 0.25;
    this.minBounce = 0.5 * fs;
  }

  reset(p = 0): void {
    this.p = p;
    this.v = 0;
    this.target = p;
    this.locked = p >= 1;
    this.atRest = true;
  }

  set(target: 0 | 1): void {
    if (target === this.target) return;
    if (target === 0 && this.atRest && this.p >= 1) {
      this.v = this.antic;
    }
    this.target = target;
    this.atRest = false;
    if (target === 0) {
      this.locked = false;
    }
  }

  step(dt: number): number {
    if (this.atRest) return this.p;
    const clampedDt = Math.min(dt, 0.05);
    const n = Math.max(1, Math.ceil(clampedDt * 240));
    const h = clampedDt / n;
    for (let i = 0; i < n && !this.atRest; i++) {
      let a: number;
      if (this.target === 1) {
        if (!this.locked && this.p >= 1) this.locked = true;
        a = this.locked
          ? -this.wL * this.wL * (this.p - 1) -
            (2 * this.zL * this.wL +
              this.dragL * Math.abs(this.v) +
              this.fricL / (Math.abs(this.v) + 0.05)) *
              this.v
          : this.kUp * (1 - this.p) - this.cUp * this.v;
      } else {
        a = -this.kDn * this.p - this.cDn * this.v - this.gDn;
        if (this.v > 0) a -= this.cUp * this.v * Math.min(1, this.p);
        if (this.p > 1) {
          a -= this.wL * this.wL * (this.p - 1) + 2 * this.zL * this.wL * this.v;
        }
      }
      this.v += a * h;
      this.p += this.v * h;
      if (this.p <= 0 && this.target === 0) {
        this.p = 0;
        this.v = this.v < -this.minBounce ? -this.v * this.rest : 0;
        if (this.v === 0) this.atRest = true;
      }
      if (this.target === 1 && Math.abs(this.p - 1) < 0.002 && Math.abs(this.v) < 0.024) {
        this.p = 1;
        this.v = 0;
        this.atRest = true;
      }
    }
    return this.p;
  }
}

interface TransformRest {
  node: THREE.Object3D;
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: THREE.Vector3;
}

interface StorybookStageRig {
  root: THREE.Object3D | null;
  base: THREE.Object3D | null;
  back: THREE.Object3D | null;
  mid: THREE.Object3D | null;
  front: THREE.Object3D | null;
  springs: {
    base: FlapSpring;
    back: FlapSpring;
    mid: FlapSpring;
    front: FlapSpring;
  };
  flapSoundFired: boolean;
}

interface EmissiveEntry {
  mat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  group: 'warm' | 'aurora' | 'star' | 'ruby' | 'emerald' | 'rudolph' | 'stardust';
}

interface HitBinding {
  propId: StorybookPropId;
  stage: StorybookStage;
  root: THREE.Object3D;
  meshes: THREE.Mesh[];
  subKey?: 'L' | 'R' | 'couple' | 'child';
}

type WarmStageTag = 0 | StorybookStage;

interface WarmTextureEntry {
  stage: WarmStageTag;
  tex: THREE.Texture;
}

interface WarmVboEntry {
  stage: WarmStageTag;
  geometry: THREE.BufferGeometry;
}

interface WarmShaderEntry {
  stage: WarmStageTag;
  mesh: THREE.Mesh;
}

type ParticleKind = 0 | 1 | 2 | 3; // 0=snow, 1=goldDust/note, 2=softSmoke/steam, 3=iceSparkle

interface MicroParticle {
  alive: boolean;
  age: number;
  maxAge: number;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  r: number;
  g: number;
  b: number;
}

const MAX_MICRO_PARTICLES = 240;

const SPREAD_URLS: Record<StorybookStage, string> = {
  1: resolvePublicUrl('/assets/textures/storybook/spread_1.webp'),
  2: resolvePublicUrl('/assets/textures/storybook/spread_2.webp'),
  3: resolvePublicUrl('/assets/textures/storybook/spread_3.webp'),
};

const smoother = (t: number): number => {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
};

const remap = (v: number, a: number, b: number): number => {
  if (b <= a) return v >= b ? 1 : 0;
  return THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
};

function captureRest(node: THREE.Object3D | null): TransformRest | null {
  if (!node) return null;
  return {
    node,
    pos: node.position.clone(),
    rot: node.rotation.clone(),
    scale: node.scale.clone(),
  };
}

export class PopupStorybookRig {
  readonly group = new THREE.Group();
  readonly hitBox: THREE.Mesh;

  private readonly audio: ChristmasAudioEngine;
  private readonly callbacks: PopupStorybookRigCallbacks;

  private readonly bookFallback = new THREE.Group();
  private readonly bookGlow: THREE.Sprite;
  private readonly bookCoverRimLight: THREE.PointLight;

  private bookCoverRight: THREE.Object3D | null = null;
  private bookFlipPage: THREE.Object3D | null = null;
  private bookFlipPageGeo: THREE.BufferGeometry | null = null;
  private bookFlipPageBasePos: Float32Array | null = null;
  private bookFlipPageMat: THREE.MeshStandardMaterial | null = null;

  private leftPagesMat: THREE.MeshStandardMaterial | null = null;
  private rightPagesMat: THREE.MeshStandardMaterial | null = null;
  private ribbonRest: TransformRest | null = null;

  // Stage 1 animated subparts
  private s1MoonStars: TransformRest | null = null;
  private s1Bell: TransformRest | null = null;
  private s1LanternL: TransformRest | null = null;
  private s1LanternR: TransformRest | null = null;
  private s1Choir: Array<TransformRest | null> = [null, null, null];
  private s1Puppy: TransformRest | null = null;

  // Stage 2 animated subparts
  private s2Aurora: TransformRest | null = null;
  private s2AuroraShaderMat: THREE.ShaderMaterial | null = null;
  private s2Meteor: TransformRest | null = null;
  private s2Sleigh: TransformRest | null = null;
  private s2CabinL: TransformRest | null = null;
  private s2CabinR: TransformRest | null = null;
  private s2ChimneyL: THREE.Object3D | null = null;
  private s2ChimneyR: THREE.Object3D | null = null;
  private s2Weathervane: TransformRest | null = null;
  private s2Rowboat: TransformRest | null = null;

  // Stage 3 animated subparts
  private s3Tree: TransformRest | null = null;
  private s3TreeStar: TransformRest | null = null;
  private s3Orbit1: TransformRest | null = null;
  private s3Couple: TransformRest | null = null;
  private s3Orbit2: TransformRest | null = null;
  private s3Child: TransformRest | null = null;
  private s3CocoaStall: TransformRest | null = null;
  private s3CocoaSteam: THREE.Object3D | null = null;
  private s3Snowman: TransformRest | null = null;
  private s3SnowmanHat: TransformRest | null = null;
  private s3GiftSled: TransformRest | null = null;

  private readonly stageRigs: [StorybookStageRig, StorybookStageRig, StorybookStageRig];
  private readonly emissiveMats: EmissiveEntry[] = [];
  private readonly hitBindings: HitBinding[] = [];

  // Spread hot-swap & double-sided flip canvas textures
  private readonly spreadTextures: Partial<Record<StorybookStage, THREE.Texture>> = {};
  private readonly spreadImages: Partial<Record<StorybookStage, HTMLImageElement>> = {};
  private flipCanvas: HTMLCanvasElement | null = null;
  private flipCtx: CanvasRenderingContext2D | null = null;
  private flipCanvasTex: THREE.CanvasTexture | null = null;
  private spreadTexturesLoading = false;
  private appliedLeftStage: StorybookStage | null = null;
  private appliedRightStage: StorybookStage | null = null;

  // Book animation state machine
  private bookPage: StorybookPage = 0;
  private displayedBookPage: StorybookPage = 0;
  private flipFromPage: StorybookStage = 1;
  private flipToPage: StorybookStage = 2;
  private flipDirection: 1 | -1 = 1; // +1 forward (right->left), -1 backward (left->right)
  private bookOpenProgress = 0;
  private bookFlipProgress = 0;
  private bookFlipSparkleFired = false;
  private bookAnimPhase: 'idle' | 'opening' | 'closing' | 'flipping' = 'idle';
  private inspecting = false;
  private inspectBlend = 0;

  // Interactive prop impulse states
  private bellStrikeTimer = 0;
  private choirSingTimer = 0;
  private puppyHopTimer = 0;
  private sleighLeapTimer = 0;
  private cabinLBounce = 0;
  private cabinRBounce = 0;
  private vaneSpinVel = 0;
  private vaneAngle = 0;
  private rowboatRockTimer = 0;
  private treeWaveTimer = 0;
  private treeBounceTimer = 0;
  private skater1Boost = 0;
  private skater2Boost = 0;
  private skater1OrbitAngle = 0;
  private skater2OrbitAngle = 0;
  private snowmanBowTimer = 0;
  private cocoaBounceTimer = 0;
  private giftSledJingleTimer = 0;
  private ribbonFlutter = 0;
  private meteorCycleTime = 0;

  // Discovered prop easter-egg tracker
  private readonly discoveredProps = new Set<StorybookPropId>();
  private allPropsCelebrated = false;

  // Local micro-particle pool
  private readonly particles: MicroParticle[] = [];
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMat: THREE.ShaderMaterial;
  private readonly particlePoints: THREE.Points;
  private readonly pPosArr: Float32Array;
  private readonly pColArr: Float32Array;
  private readonly pSizeArr: Float32Array;
  private readonly pAlphaArr: Float32Array;
  private readonly pKindArr: Float32Array;
  private snowSpawnAcc = 0;
  private chimneySpawnAcc = 0;
  private cocoaSpawnAcc = 0;

  // Reusable scratch objects (zero per-frame allocations)
  private readonly bookGlowTargetColor = new THREE.Color(0xffd084);
  private readonly bookRimTargetColor = new THREE.Color(0xffd48a);
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpRaycaster = new THREE.Raycaster();
  private readonly tmpSphere = new THREE.Sphere();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpRay = new THREE.Ray();
  private readonly tmpHits: THREE.Intersection[] = [];

  // Incremental zero-stutter GPU prewarm queues (textures -> VBOs -> async PBR/GLSL shaders)
  private disposed = false;
  private glbMounted = false;
  private readonly seenWarmTextures = new WeakSet<THREE.Texture>();
  private readonly seenWarmGeos = new WeakSet<THREE.BufferGeometry>();
  private readonly pendingWarmTextures: WarmTextureEntry[] = [];
  private readonly pendingWarmVbos: WarmVboEntry[] = [];
  private readonly allShaderEntries: WarmShaderEntry[] = [];
  private readonly pendingWarmShaders: WarmShaderEntry[] = [];
  private urgentStage: StorybookStage | null = null;
  private shaderCompileInFlight = false;
  private lastCompiledLightSig = '';
  private lastLightSigCheckMs = 0;
  private targetSceneMatrixSynced = false;
  private vboWarmTarget: THREE.WebGLRenderTarget | null = null;
  private vboWarmScene: THREE.Scene | null = null;
  private vboWarmCam: THREE.OrthographicCamera | null = null;
  private vboWarmMat: THREE.MeshBasicMaterial | null = null;
  private vboProxyMesh: THREE.Mesh | null = null;
  private compileProxyMesh: THREE.Mesh | null = null;

  constructor(
    glowSprite: THREE.Texture,
    audio: ChristmasAudioEngine,
    callbacks: PopupStorybookRigCallbacks,
    assetLoader?: AssetLoader
  ) {
    this.audio = audio;
    this.callbacks = callbacks;

    this.group.position.set(-0.12, 0.56, -0.42);
    this.group.rotation.y = -0.06;

    const fbBook = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.036, 0.28),
      new THREE.MeshStandardMaterial({ color: '#78141c', roughness: 0.45 })
    );
    fbBook.position.y = 0.018;
    this.bookFallback.add(fbBook);

    this.bookGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffe088',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bookGlow.position.set(0, 0.13, 0.0);
    this.bookGlow.scale.set(0.32, 0.24, 1);

    this.hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.22, 0.32),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitBox.position.set(0, 0.09, 0);

    // Single restrained warm focus light (never floods table or blows Bloom)
    this.bookCoverRimLight = new THREE.PointLight('#ffd48a', 0.02, 0.78, 1.9);
    this.bookCoverRimLight.position.set(-0.14, 0.22, 0.16);

    this.group.add(this.bookFallback, this.bookGlow, this.bookCoverRimLight, this.hitBox);

    const makeStageRig = (seed: number): StorybookStageRig => ({
      root: null,
      base: null,
      back: null,
      mid: null,
      front: null,
      springs: {
        base: new FlapSpring({ p: 0, size: 0.34, jitter: (seed - 2) * 0.25 }),
        back: new FlapSpring({ p: 0, size: 0.62, jitter: (seed - 1.5) * 0.35 }),
        mid: new FlapSpring({ p: 0, size: 0.46, jitter: (2 - seed) * 0.3 }),
        front: new FlapSpring({ p: 0, size: 0.28, jitter: (seed - 2.2) * 0.35 }),
      },
      flapSoundFired: false,
    });

    this.stageRigs = [makeStageRig(1), makeStageRig(2), makeStageRig(3)];

    // Build local micro-particle system
    this.pPosArr = new Float32Array(MAX_MICRO_PARTICLES * 3);
    this.pColArr = new Float32Array(MAX_MICRO_PARTICLES * 3);
    this.pSizeArr = new Float32Array(MAX_MICRO_PARTICLES);
    this.pAlphaArr = new Float32Array(MAX_MICRO_PARTICLES);
    this.pKindArr = new Float32Array(MAX_MICRO_PARTICLES);
    for (let i = 0; i < MAX_MICRO_PARTICLES; i++) {
      this.particles.push({
        alive: false,
        age: 0,
        maxAge: 1,
        kind: 0,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        phase: Math.random() * Math.PI * 2,
        r: 1,
        g: 1,
        b: 1,
      });
      this.pPosArr[i * 3 + 1] = -10;
    }

    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.pPosArr, 3));
    this.particleGeo.setAttribute('aColor', new THREE.BufferAttribute(this.pColArr, 3));
    this.particleGeo.setAttribute('aSize', new THREE.BufferAttribute(this.pSizeArr, 1));
    this.particleGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlphaArr, 1));
    this.particleGeo.setAttribute('aKind', new THREE.BufferAttribute(this.pKindArr, 1));

    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aKind;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vKind;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vKind = aKind;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.18, -mv.z);
          gl_PointSize = clamp(aSize * uPixelRatio * (1.25 / dist), 1.5, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vKind;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float mask = 0.0;
          if (vKind > 2.5) {
            // 4-point crisp ice/star glint
            float star = max(
              exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 5.2),
              exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 5.2)
            );
            float core = smoothstep(0.32, 0.0, d);
            mask = clamp(core * 0.85 + star * 0.9, 0.0, 1.0);
          } else if (vKind > 1.5) {
            // Soft warm chimney smoke / cocoa steam puff
            mask = pow(smoothstep(0.5, 0.02, d), 1.65);
          } else if (vKind > 0.5) {
            // Warm golden fairy dust / music note orb
            mask = pow(smoothstep(0.5, 0.0, d), 1.45);
          } else {
            // Soft snowflake dot
            mask = smoothstep(0.48, 0.08, d);
          }
          gl_FragColor = vec4(vColor, vAlpha * mask);
        }
      `,
    });

    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.particlePoints.renderOrder = 14;
    this.group.add(this.particlePoints);

    // Mount GLB model
    if (assetLoader) {
      void assetLoader.mountModelSlot('popup_storybook', this.group, this.bookFallback, undefined, (glb) => {
        this.bindGlbNodes(glb);
      });
    }
  }

  private bindGlbNodes(glb: THREE.Object3D): void {
    this.bookCoverRight = findNamedNode(glb, ['cover_right']);
    this.bookFlipPage = findNamedNode(glb, ['flip_page']);
    this.bookFlipPageGeo = null;
    this.bookFlipPageBasePos = null;
    this.bookFlipPageMat = null;
    this.leftPagesMat = null;
    this.rightPagesMat = null;
    this.hitBindings.length = 0;

    // Ribbon bookmark
    this.ribbonRest = captureRest(findNamedNode(glb, ['book_ribbon']));

    // Independent left / right top spread meshes for per-stage WebP hot-swapping
    const leftTop = findNamedNode(glb, ['book_leftpages_top']);
    const rightTop = findNamedNode(glb, ['book_rightpages_top']);
    const cloneFirstStdMat = (root: THREE.Object3D | null): THREE.MeshStandardMaterial | null => {
      if (!root) return null;
      let chosen: THREE.MeshStandardMaterial | null = null;
      root.traverse((ch) => {
        if (chosen || !(ch as THREE.Mesh).isMesh) return;
        const mesh = ch as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        if (Array.isArray(mesh.material)) {
          const idx = mesh.material.findIndex((m) => m instanceof THREE.MeshStandardMaterial);
          if (idx >= 0) {
            const cloned = (mesh.material[idx] as THREE.MeshStandardMaterial).clone();
            mesh.material[idx] = cloned;
            chosen = cloned;
          }
        } else if (mesh.material instanceof THREE.MeshStandardMaterial) {
          const cloned = mesh.material.clone();
          mesh.material = cloned;
          chosen = cloned;
        }
      });
      return chosen;
    };
    this.leftPagesMat = cloneFirstStdMat(leftTop);
    this.rightPagesMat = cloneFirstStdMat(rightTop);

    // Stages 1..3
    for (let idx = 0; idx < 3; idx++) {
      const n = idx + 1;
      const stRoot =
        findNamedNode(glb, [`popup_stage_${n}`]) ?? (n === 1 ? findNamedNode(glb, ['popup_stage']) : null);
      this.stageRigs[idx].root = stRoot;
      this.stageRigs[idx].base = findNamedNode(glb, [`stage${n}_base`]);
      this.stageRigs[idx].back = findNamedNode(glb, [`stage${n}_back`]);
      this.stageRigs[idx].mid = findNamedNode(glb, [`stage${n}_mid`]);
      this.stageRigs[idx].front = findNamedNode(glb, [`stage${n}_front`]);

      stRoot?.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.castShadow = false;
          ch.receiveShadow = true;
        }
      });
    }

    // Bind animated subparts across all 3 stages
    this.s1MoonStars = captureRest(findNamedNode(glb, ['s1_arch_moonstars']));
    this.s1Bell = captureRest(findNamedNode(glb, ['s1_bell_pivot']));
    this.s1LanternL = captureRest(findNamedNode(glb, ['s1_porch_lantern_l']));
    this.s1LanternR = captureRest(findNamedNode(glb, ['s1_porch_lantern_r']));
    const s1ChoirGroup = findNamedNode(glb, ['s1_choir_group']);
    this.s1Choir = [
      captureRest(findNamedNode(glb, ['s1_choir_1'])),
      captureRest(findNamedNode(glb, ['s1_choir_2'])),
      captureRest(findNamedNode(glb, ['s1_choir_3'])),
    ];
    this.s1Puppy = captureRest(findNamedNode(glb, ['s1_snow_puppy']));

    this.s2Aurora = captureRest(findNamedNode(glb, ['s2_aurora_curtain']));
    this.s2Meteor = captureRest(findNamedNode(glb, ['s2_meteor']));
    this.s2Sleigh = captureRest(findNamedNode(glb, ['s2_sleigh_team']));
    this.s2CabinL = captureRest(findNamedNode(glb, ['s2_cabin_l']));
    this.s2CabinR = captureRest(findNamedNode(glb, ['s2_cabin_r']));
    this.s2ChimneyL = findNamedNode(glb, ['s2_chimney_l']);
    this.s2ChimneyR = findNamedNode(glb, ['s2_chimney_r']);
    this.s2Weathervane = captureRest(findNamedNode(glb, ['s2_weathervane_spinner']));
    this.s2Rowboat = captureRest(findNamedNode(glb, ['s2_rowboat']));

    this.s3Tree = captureRest(findNamedNode(glb, ['s3_christmas_tree']));
    this.s3TreeStar = captureRest(findNamedNode(glb, ['s3_tree_star']));
    this.s3Orbit1 = captureRest(findNamedNode(glb, ['s3_skater_orbit_1']));
    this.s3Couple = captureRest(findNamedNode(glb, ['s3_skater_couple']));
    this.s3Orbit2 = captureRest(findNamedNode(glb, ['s3_skater_orbit_2']));
    this.s3Child = captureRest(findNamedNode(glb, ['s3_skater_child']));
    this.s3CocoaStall = captureRest(findNamedNode(glb, ['s3_cocoa_stall']));
    this.s3CocoaSteam = findNamedNode(glb, ['s3_cocoa_steam']);
    this.s3Snowman = captureRest(findNamedNode(glb, ['s3_snowman_pivot']));
    this.s3SnowmanHat = captureRest(findNamedNode(glb, ['s3_snowman_hat']));
    this.s3GiftSled = captureRest(findNamedNode(glb, ['s3_gift_sled']));

    // Register interactive star props for close-up raycasting (priority over page turning)
    const addHit = (
      propId: StorybookPropId,
      stage: StorybookStage,
      node: THREE.Object3D | null,
      subKey?: 'L' | 'R' | 'couple' | 'child'
    ) => {
      if (!node) return;
      const meshes: THREE.Mesh[] = [];
      node.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const mesh = ch as THREE.Mesh;
          if (mesh.geometry && !mesh.geometry.boundingSphere) {
            mesh.geometry.computeBoundingSphere();
          }
          meshes.push(mesh);
        }
      });
      this.hitBindings.push({ propId, stage, root: node, meshes, subKey });
    };
    addHit('s1_bell', 1, this.s1Bell?.node ?? null);
    addHit('s1_choir', 1, s1ChoirGroup);
    if (!s1ChoirGroup) {
      this.s1Choir.forEach((c) => addHit('s1_choir', 1, c?.node ?? null));
    }
    addHit('s1_puppy', 1, this.s1Puppy?.node ?? null);
    addHit('s2_sleigh', 2, this.s2Sleigh?.node ?? null);
    addHit('s2_cabins', 2, this.s2CabinL?.node ?? null, 'L');
    addHit('s2_cabins', 2, this.s2CabinR?.node ?? null, 'R');
    addHit('s2_vane', 2, this.s2Weathervane?.node ?? null);
    addHit('s2_rowboat', 2, this.s2Rowboat?.node ?? null);
    addHit('s3_tree', 3, this.s3Tree?.node ?? null);
    addHit('s3_tree', 3, this.s3TreeStar?.node ?? null);
    addHit('s3_skaters', 3, this.s3Couple?.node ?? null, 'couple');
    addHit('s3_skaters', 3, this.s3Child?.node ?? null, 'child');
    addHit('s3_snowman', 3, this.s3Snowman?.node ?? null);
    addHit('s3_snowman', 3, this.s3SnowmanHat?.node ?? null);
    addHit('s3_cocoa', 3, this.s3CocoaStall?.node ?? null);
    addHit('s3_gift_sled', 3, this.s3GiftSled?.node ?? null);

    // Clone flip page geometry & material for live bending + double-sided spread synthesis
    this.bookFlipPage?.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) {
        const mesh = ch as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        if (!this.bookFlipPageGeo && mesh.geometry) {
          mesh.geometry = mesh.geometry.clone();
          this.bookFlipPageGeo = mesh.geometry;
          const posAttr = this.bookFlipPageGeo.getAttribute('position');
          if (posAttr) {
            this.bookFlipPageBasePos = new Float32Array(posAttr.array as Float32Array);
          }
        }
        if (!this.bookFlipPageMat && mesh.material instanceof THREE.MeshStandardMaterial) {
          const cloned = mesh.material.clone();
          mesh.material = cloned;
          this.bookFlipPageMat = cloned;
        }
      }
    });

    // Collect emissive materials + upgrade Stage 2 aurora silk shader & Stage 2/3 crystal ice optics
    this.emissiveMats.length = 0;
    this.s2AuroraShaderMat?.dispose();
    this.s2AuroraShaderMat = null;
    const seenEmissive = new Set<THREE.Material>();
    const createAuroraSilkShader = (baseMap: THREE.Texture | null): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.92 },
          uOpenAlpha: { value: 0 },
          uHasMap: { value: baseMap ? 1.0 : 0.0 },
          uMap: { value: baseMap },
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          varying float vWave;
          void main() {
            vUv = uv;
            vec3 pos = position;
            // Subtle silk-curtain vertical drape ripple strictly inside the brass arch frame
            float edgeLock = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
            float flutter =
              sin(uv.x * 10.5 - uTime * 0.95 + pos.z * 42.0) * 0.0018 +
              cos(uv.x * 19.0 + uTime * 1.35) * 0.0009;
            pos.z += flutter * edgeLock * (0.35 + 0.65 * uv.y);
            pos.y += sin(uv.x * 7.2 + uTime * 0.72) * 0.0011 * edgeLock;
            vWave = flutter;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uIntensity;
          uniform float uOpenAlpha;
          uniform float uHasMap;
          uniform sampler2D uMap;
          varying vec2 vUv;
          varying float vWave;

          void main() {
            // Soft 4-edge silk feathering (zero hard plastic edges)
            float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
            float edgeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
            float feather = edgeX * edgeY;

            // Flowing vertical polar silk curtains
            float uShift1 = vUv.x * 18.0 - uTime * 0.42 + sin(vUv.y * 4.5 + uTime * 0.6) * 0.45;
            float uShift2 = vUv.x * 34.0 + uTime * 0.66 - vUv.y * 2.4;
            float rays = 0.54 + 0.30 * sin(uShift1) + 0.16 * sin(uShift2);
            float shimmer = 0.86 + 0.14 * sin(vUv.x * 9.0 - uTime * 1.15 + vUv.y * 3.2);

            // Vintage 1956 restrained aurora palette: emerald-teal -> twilight blue -> soft violet
            vec3 cBottom = vec3(0.14, 0.74, 0.56);
            vec3 cMid = vec3(0.18, 0.48, 0.78);
            vec3 cTop = vec3(0.42, 0.24, 0.62);
            vec3 gradCol = mix(cBottom, cMid, smoothstep(0.14, 0.58, vUv.y));
            gradCol = mix(gradCol, cTop, smoothstep(0.55, 0.94, vUv.y));

            float alpha = feather * (0.28 + 0.52 * rays) * shimmer;
            vec3 finalCol = gradCol;
            if (uHasMap > 0.5) {
              vec4 tex = texture2D(uMap, vec2(fract(vUv.x + uTime * 0.018), vUv.y));
              finalCol = mix(gradCol, tex.rgb * 1.08, 0.52);
              alpha *= (0.45 + 0.75 * tex.a);
            }

            // Strictly cap peak luminance to stay silky & avoid Bloom blowout
            finalCol *= clamp(uIntensity * (0.78 + 0.32 * rays), 0.35, 1.06);
            alpha = clamp(alpha * uOpenAlpha * 0.86, 0.0, 0.78);
            if (alpha < 0.008) discard;
            gl_FragColor = vec4(finalCol, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
      });

    glb.traverse((ch) => {
      if (!(ch as THREE.Mesh).isMesh) return;
      const mesh = ch as THREE.Mesh;
      const isArray = Array.isArray(mesh.material);
      const mats = isArray
        ? (mesh.material as THREE.Material[])
        : [mesh.material as THREE.Material];
      for (let mi = 0; mi < mats.length; mi++) {
        const mat = mats[mi];
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        const name = mat.name || '';

        // Stage 2 aurora silk curtain -> live flowing GLSL shader
        if (/AuroraRibbon/i.test(name)) {
          if (!this.s2AuroraShaderMat) {
            this.s2AuroraShaderMat = createAuroraSilkShader(mat.map ?? null);
          }
          if (isArray) {
            (mesh.material as THREE.Material[])[mi] = this.s2AuroraShaderMat;
          } else {
            mesh.material = this.s2AuroraShaderMat;
          }
          mesh.renderOrder = 3;
          continue;
        }

        // Stage 2/3 ice rink & frozen lake crisp specular clarity
        if (/IceRink/i.test(name)) {
          mat.roughness = 0.11;
          mat.metalness = 0.04;
          mat.envMapIntensity = 1.52;
          if (mat instanceof THREE.MeshPhysicalMaterial) {
            mat.clearcoat = 0.86;
            mat.clearcoatRoughness = 0.05;
          }
        } else if (/GlacierIce/i.test(name)) {
          mat.roughness = 0.14;
          mat.envMapIntensity = 1.38;
        } else if (/StardustTrail/i.test(name)) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mesh.renderOrder = 2;
        }

        if (!seenEmissive.has(mat)) {
          if (
            mat.emissiveIntensity > 0.12 ||
            /WarmWindowGlow|GoldStarGlow|RudolphGlow|StardustTrail/i.test(name)
          ) {
            seenEmissive.add(mat);
            let group: EmissiveEntry['group'] = 'warm';
            if (/StardustTrail/i.test(name)) group = 'stardust';
            else if (/GoldStarGlow/i.test(name)) group = 'star';
            else if (/RudolphGlow/i.test(name)) group = 'rudolph';
            else if (/Ruby/i.test(name)) group = 'ruby';
            else if (/Emerald/i.test(name)) group = 'emerald';
            this.emissiveMats.push({
              mat,
              baseIntensity: Math.max(mat.emissiveIntensity, 0.62),
              group,
            });
          }
        }
      }
    });

    if (this.bookFlipPage) {
      this.bookFlipPage.visible = false;
      this.bookFlipPage.rotation.z = 0;
    }

    if (this.bookCoverRight) {
      this.bookCoverRight.rotation.z = Math.PI * 0.96;
      this.bookCoverRight.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const mats = Array.isArray((ch as THREE.Mesh).material)
            ? ((ch as THREE.Mesh).material as THREE.Material[])
            : [(ch as THREE.Mesh).material as THREE.Material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1.0, 0.85);
              if (mat.metalness > 0.35 || /gold|foil|brass/i.test(mat.name)) {
                mat.emissive.set('#b88a36');
                mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 0.08);
              }
            }
          }
        }
      });
    }

    for (const rig of this.stageRigs) {
      if (rig.root) {
        rig.root.scale.set(1, 1, 1);
        rig.root.visible = false;
      }
    }

    // Collect hidden-stage GPU assets (textures, VBOs, unique shader materials) for smooth time-sliced prewarm
    this.collectGpuWarmupQueues(glb, leftTop, rightTop);
    this.glbMounted = true;
    if (this.bookPage >= 1) {
      this.prioritizeStageWarmup(this.bookPage as StorybookStage);
    }

    // Preload 3 stage spread WebP textures lazily right after GLB mounts
    this.ensureSpreadTexturesLoaded();
  }

  private enqueueWarmTexture(tex: THREE.Texture | null | undefined, stage: WarmStageTag): void {
    if (!tex || this.seenWarmTextures.has(tex)) return;
    this.seenWarmTextures.add(tex);
    this.pendingWarmTextures.push({ stage, tex });
  }

  private collectMaterialTextures(mat: THREE.Material, stage: WarmStageTag): void {
    const anyMat = mat as unknown as Record<string, unknown>;
    const texSlots = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'aoMap',
      'alphaMap',
      'bumpMap',
      'specularColorMap',
      'specularIntensityMap',
      'sheenColorMap',
      'sheenRoughnessMap',
      'clearcoatMap',
      'clearcoatRoughnessMap',
      'clearcoatNormalMap',
    ];
    for (let i = 0; i < texSlots.length; i++) {
      const candidate = anyMat[texSlots[i]];
      if (candidate instanceof THREE.Texture) {
        this.enqueueWarmTexture(candidate, stage);
      }
    }
    if (mat instanceof THREE.ShaderMaterial && mat.uniforms?.uMap?.value instanceof THREE.Texture) {
      this.enqueueWarmTexture(mat.uniforms.uMap.value, stage);
    }
  }

  private collectGpuWarmupQueues(
    glb: THREE.Object3D,
    leftTop: THREE.Object3D | null,
    rightTop: THREE.Object3D | null
  ): void {
    this.pendingWarmTextures.length = 0;
    this.pendingWarmVbos.length = 0;
    this.allShaderEntries.length = 0;
    this.pendingWarmShaders.length = 0;
    this.lastCompiledLightSig = '';

    const seenMats = new Set<THREE.Material>();
    const scanSubtree = (root: THREE.Object3D | null, stage: WarmStageTag): void => {
      if (!root) return;
      root.traverse((ch) => {
        if (!(ch as THREE.Mesh).isMesh) return;
        const mesh = ch as THREE.Mesh;
        const geom = mesh.geometry;
        if (geom && !this.seenWarmGeos.has(geom)) {
          this.seenWarmGeos.add(geom);
          if (!geom.boundingSphere) {
            geom.computeBoundingSphere();
          }
          // Stage 1..3 & flip_page start hidden so their VBOs never upload until first shown
          if (stage >= 1 || root === this.bookFlipPage) {
            this.pendingWarmVbos.push({ stage, geometry: geom });
          }
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        let hasNewMat = false;
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i];
          if (!mat) continue;
          this.collectMaterialTextures(mat, stage);
          if (!seenMats.has(mat)) {
            seenMats.add(mat);
            hasNewMat = true;
          }
        }
        if (hasNewMat) {
          this.allShaderEntries.push({ stage, mesh });
        }
      });
    };

    // Priority order: spread & flip sheet -> Stage 1 -> Stage 2 -> Stage 3 -> any remaining cover nodes
    scanSubtree(this.bookFlipPage, 0);
    scanSubtree(leftTop, 0);
    scanSubtree(rightTop, 0);
    scanSubtree(this.stageRigs[0].root, 1);
    scanSubtree(this.stageRigs[1].root, 2);
    scanSubtree(this.stageRigs[2].root, 3);
    scanSubtree(glb, 0);

    // Also include any spread textures that finished loading before GLB bound
    ([1, 2, 3] as StorybookStage[]).forEach((s) => {
      if (this.spreadTextures[s]) {
        this.enqueueWarmTexture(this.spreadTextures[s], s);
      }
    });
    if (this.flipCanvasTex) {
      this.enqueueWarmTexture(this.flipCanvasTex, 0);
    }
  }

  private prioritizeQueueByStage<T extends { stage: WarmStageTag }>(
    queue: T[],
    stage: StorybookStage
  ): void {
    if (queue.length <= 1) return;
    const rank = (s: WarmStageTag): number => (s === stage ? 0 : s === 0 ? 1 : 2);
    queue.sort((a, b) => rank(a.stage) - rank(b.stage));
  }

  private prioritizeStageWarmup(stage: StorybookStage): void {
    this.urgentStage = stage;
    this.prioritizeQueueByStage(this.pendingWarmTextures, stage);
    this.prioritizeQueueByStage(this.pendingWarmVbos, stage);
    this.prioritizeQueueByStage(this.pendingWarmShaders, stage);
  }

  private isTextureImageReady(tex: THREE.Texture): boolean {
    const img = tex.image as
      | HTMLImageElement
      | HTMLCanvasElement
      | ImageBitmap
      | { width?: number; height?: number; complete?: boolean; naturalWidth?: number }
      | undefined;
    if (!img) return false;
    if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
      return img.complete && img.naturalWidth > 0;
    }
    return true;
  }

  private computeSceneLightSignature(scene: THREE.Scene): string {
    let dir = 0;
    let spot = 0;
    let point = 0;
    let hemi = 0;
    let shadowSpots = 0;
    let shadowDirs = 0;
    let shadowPoints = 0;

    const visit = (obj: THREE.Object3D): void => {
      if (!obj.visible) return;
      if ((obj as THREE.Light).isLight) {
        if ((obj as THREE.DirectionalLight).isDirectionalLight) {
          dir++;
          if (obj.castShadow) shadowDirs++;
        } else if ((obj as THREE.SpotLight).isSpotLight) {
          spot++;
          if (obj.castShadow) shadowSpots++;
        } else if ((obj as THREE.PointLight).isPointLight) {
          point++;
          if (obj.castShadow) shadowPoints++;
        } else if ((obj as THREE.HemisphereLight).isHemisphereLight) {
          hemi++;
        }
      }
      const children = obj.children;
      for (let i = 0; i < children.length; i++) {
        visit(children[i]);
      }
    };
    visit(scene);
    const hasEnv = scene.environment ? 1 : 0;
    const hasFog = scene.fog ? 1 : 0;
    return `${dir}:${spot}:${point}:${hemi}:${shadowDirs}:${shadowSpots}:${shadowPoints}:${hasEnv}:${hasFog}`;
  }

  private disposeVboWarmResources(): void {
    this.vboWarmTarget?.dispose();
    this.vboWarmTarget = null;
    this.vboWarmMat?.dispose();
    this.vboWarmMat = null;
    this.vboWarmScene = null;
    this.vboWarmCam = null;
    this.vboProxyMesh = null;
  }

  /**
   * Time-sliced background GPU prewarmer (textures -> VBOs -> async PBR/GLSL shaders).
   * Runs strictly within a tiny frame budget (~2.2ms) without altering scene visibility,
   * eliminating the first-open & first-page-turn stutter across all 3 pop-up diorama stages.
   */
  stepGpuPrewarm(
    renderer: THREE.WebGLRenderer,
    targetScene: THREE.Scene,
    camera: THREE.Camera,
    allowShaderCompile = true
  ): void {
    if (this.disposed || !this.glbMounted) return;

    const now = performance.now();
    const hasUrgent = this.urgentStage !== null;
    const budgetMs = hasUrgent ? 3.6 : 2.1;

    // 1. Time-sliced texture uploads (40 embedded WebP + 3 spreads + double-sided flip canvas)
    if (this.pendingWarmTextures.length > 0) {
      let uploaded = 0;
      const maxPerFrame = hasUrgent ? 3 : 2;
      let scanned = 0;
      while (
        this.pendingWarmTextures.length > 0 &&
        uploaded < maxPerFrame &&
        scanned < this.pendingWarmTextures.length
      ) {
        const entry = this.pendingWarmTextures.shift()!;
        scanned++;
        if (!this.isTextureImageReady(entry.tex)) {
          this.pendingWarmTextures.push(entry);
          continue;
        }
        renderer.initTexture(entry.tex);
        uploaded++;
        if (performance.now() - now >= budgetMs) return;
      }
      if (uploaded > 0 && performance.now() - now >= budgetMs * 0.75) {
        return;
      }
    }

    // 2. Time-sliced VBO/IBO uploads via 1x1 offscreen proxy pass (zero visual flash, zero shadow rerun)
    if (this.pendingWarmVbos.length > 0) {
      if (!this.vboWarmTarget) {
        this.vboWarmTarget = new THREE.WebGLRenderTarget(1, 1, {
          depthBuffer: false,
          stencilBuffer: false,
        });
        this.vboWarmMat = new THREE.MeshBasicMaterial({
          colorWrite: false,
          depthWrite: false,
          depthTest: false,
        });
        this.vboWarmScene = new THREE.Scene();
        this.vboWarmCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
        this.vboProxyMesh = new THREE.Mesh(this.pendingWarmVbos[0].geometry, this.vboWarmMat);
        this.vboProxyMesh.frustumCulled = false;
        this.vboWarmScene.add(this.vboProxyMesh);
      }

      const prevRT = renderer.getRenderTarget();
      const prevAutoClear = renderer.autoClear;
      const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
      const prevXrEnabled = renderer.xr.enabled;
      const maxVbos = hasUrgent ? 5 : 3;
      let uploadedVbos = 0;

      try {
        renderer.shadowMap.autoUpdate = false;
        renderer.autoClear = false;
        renderer.xr.enabled = false;
        renderer.setRenderTarget(this.vboWarmTarget);

        while (this.pendingWarmVbos.length > 0 && uploadedVbos < maxVbos) {
          const entry = this.pendingWarmVbos.shift()!;
          this.vboProxyMesh!.geometry = entry.geometry;
          renderer.render(this.vboWarmScene!, this.vboWarmCam!);
          uploadedVbos++;
          if (performance.now() - now >= budgetMs) break;
        }
      } finally {
        renderer.setRenderTarget(prevRT);
        renderer.autoClear = prevAutoClear;
        renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
        renderer.xr.enabled = prevXrEnabled;
      }

      if (this.pendingWarmVbos.length === 0) {
        this.disposeVboWarmResources();
      }
      return;
    }

    // 3. Asynchronous per-material shader compilation matching exact living-room lighting signature
    if (!allowShaderCompile && !hasUrgent) return;
    if (this.shaderCompileInFlight) return;

    if (this.pendingWarmShaders.length === 0) {
      // Once settled, check light signature at most every 750ms (e.g., if user toggles candle mode)
      if (this.lastCompiledLightSig && now - this.lastLightSigCheckMs < 750) {
        if (this.urgentStage !== null) {
          this.urgentStage = null;
        }
        return;
      }
      this.lastLightSigCheckMs = now;
      const sig = this.computeSceneLightSignature(targetScene);
      if (sig === this.lastCompiledLightSig) {
        if (this.urgentStage !== null) {
          this.urgentStage = null;
        }
        return;
      }
      this.lastCompiledLightSig = sig;
      this.pendingWarmShaders.length = 0;
      for (let i = 0; i < this.allShaderEntries.length; i++) {
        this.pendingWarmShaders.push(this.allShaderEntries[i]);
      }
      if (this.urgentStage !== null) {
        this.prioritizeQueueByStage(this.pendingWarmShaders, this.urgentStage);
      }
      this.targetSceneMatrixSynced = false;
    }

    if (this.pendingWarmShaders.length === 0) return;

    if (!this.targetSceneMatrixSynced) {
      targetScene.updateMatrixWorld(false);
      this.targetSceneMatrixSynced = true;
    }

    const entry = this.pendingWarmShaders.shift()!;
    if (!this.compileProxyMesh) {
      this.compileProxyMesh = new THREE.Mesh(entry.mesh.geometry, entry.mesh.material);
      this.compileProxyMesh.frustumCulled = false;
    } else {
      this.compileProxyMesh.geometry = entry.mesh.geometry;
      this.compileProxyMesh.material = entry.mesh.material;
    }
    this.compileProxyMesh.receiveShadow = entry.mesh.receiveShadow;
    this.compileProxyMesh.castShadow = entry.mesh.castShadow;

    const rendererAny = renderer as THREE.WebGLRenderer & {
      compileAsync?: (
        scene: THREE.Object3D,
        camera: THREE.Camera,
        targetScene?: THREE.Scene
      ) => Promise<THREE.Object3D>;
    };
    if (typeof rendererAny.compileAsync === 'function') {
      this.shaderCompileInFlight = true;
      void rendererAny
        .compileAsync(this.compileProxyMesh, camera, targetScene)
        .catch(() => undefined)
        .finally(() => {
          this.shaderCompileInFlight = false;
        });
    } else {
      renderer.compile(this.compileProxyMesh, camera, targetScene);
    }
  }

  private ensureSpreadTexturesLoaded(): void {
    if (this.spreadTexturesLoading) return;
    this.spreadTexturesLoading = true;
    const loader = new THREE.TextureLoader();
    ([1, 2, 3] as StorybookStage[]).forEach((stage) => {
      loader.load(
        SPREAD_URLS[stage],
        (tex) => {
          if (this.disposed) {
            tex.dispose();
            return;
          }
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          tex.needsUpdate = true;
          const img = tex.image as HTMLImageElement | undefined;
          const finishReady = (): void => {
            if (this.disposed) {
              tex.dispose();
              return;
            }
            this.spreadTextures[stage] = tex;
            if (img) {
              this.spreadImages[stage] = img;
            }
            this.enqueueWarmTexture(tex, stage);

            // Pre-initialize double-sided flip canvas & texture off the critical click path
            if (!this.flipCanvas && this.spreadImages[1] && this.spreadImages[2]) {
              this.prepareDoubleSidedFlipTexture(1, 2, 1);
            }

            // Refresh currently displayed spread if matching
            const cur: StorybookStage =
              this.displayedBookPage >= 1 ? (this.displayedBookPage as StorybookStage) : 1;
            if (stage === cur && this.bookAnimPhase !== 'flipping') {
              this.applyStaticSpreadTextures(cur, cur);
            }
          };

          if (img && typeof img.decode === 'function') {
            void img.decode().catch(() => undefined).finally(finishReady);
          } else {
            finishReady();
          }
        },
        undefined,
        () => {
          // Non-fatal: keep embedded GLB spread texture
        }
      );
    });
  }

  private applyStaticSpreadTextures(leftStage: StorybookStage, rightStage: StorybookStage): void {
    const leftTex = this.spreadTextures[leftStage];
    if (this.leftPagesMat && leftTex && this.appliedLeftStage !== leftStage) {
      const hadMap = Boolean(this.leftPagesMat.map);
      this.leftPagesMat.map = leftTex;
      if (!hadMap) this.leftPagesMat.needsUpdate = true;
      this.appliedLeftStage = leftStage;
    }
    const rightTex = this.spreadTextures[rightStage];
    if (this.rightPagesMat && rightTex && this.appliedRightStage !== rightStage) {
      const hadMap = Boolean(this.rightPagesMat.map);
      this.rightPagesMat.map = rightTex;
      if (!hadMap) this.rightPagesMat.needsUpdate = true;
      this.appliedRightStage = rightStage;
    }
  }

  /**
   * Synthesizes a true double-sided flip-page texture matching Flip_Page_Sheet UV layout:
   * - Top face samples right half [0.5 .. 1.0]
   * - Bottom face samples left half [0.0 .. 0.5]
   */
  private prepareDoubleSidedFlipTexture(
    fromStage: StorybookStage,
    toStage: StorybookStage,
    dir: 1 | -1
  ): void {
    if (!this.bookFlipPageMat) return;
    const fromImg = this.spreadImages[fromStage];
    const toImg = this.spreadImages[toStage];
    if (!fromImg || !toImg) return;

    if (!this.flipCanvas) {
      this.flipCanvas = document.createElement('canvas');
      this.flipCanvas.width = 1024;
      this.flipCanvas.height = 512;
      this.flipCtx = this.flipCanvas.getContext('2d');
      this.flipCanvasTex = new THREE.CanvasTexture(this.flipCanvas);
      this.flipCanvasTex.flipY = false;
      this.flipCanvasTex.colorSpace = THREE.SRGBColorSpace;
      this.flipCanvasTex.anisotropy = 4;
      this.enqueueWarmTexture(this.flipCanvasTex, 0);
    }
    const ctx = this.flipCtx;
    if (!ctx || !this.flipCanvasTex) return;

    const fw = fromImg.naturalWidth || fromImg.width || 1024;
    const fh = fromImg.naturalHeight || fromImg.height || 512;
    const tw = toImg.naturalWidth || toImg.width || 1024;
    const th = toImg.naturalHeight || toImg.height || 512;

    // dir === +1 (right -> left): top face shows old right half, underside shows new left half
    // dir === -1 (left -> right): underside shows old left half, top face shows new right half
    const leftHalfImg = dir === 1 ? toImg : fromImg;
    const leftW = dir === 1 ? tw : fw;
    const leftH = dir === 1 ? th : fh;

    const rightHalfImg = dir === 1 ? fromImg : toImg;
    const rightW = dir === 1 ? fw : tw;
    const rightH = dir === 1 ? fh : th;

    ctx.clearRect(0, 0, 1024, 512);
    ctx.drawImage(leftHalfImg, 0, 0, leftW * 0.5, leftH, 0, 0, 512, 512);
    ctx.drawImage(rightHalfImg, rightW * 0.5, 0, rightW * 0.5, rightH, 512, 0, 512, 512);
    this.flipCanvasTex.needsUpdate = true;

    if (this.bookFlipPageMat.map !== this.flipCanvasTex) {
      const hadMap = Boolean(this.bookFlipPageMat.map);
      this.bookFlipPageMat.map = this.flipCanvasTex;
      if (!hadMap) this.bookFlipPageMat.needsUpdate = true;
    }
  }

  getPage(): StorybookPage {
    return this.bookPage;
  }

  getDisplayedPage(): StorybookPage {
    return this.displayedBookPage;
  }

  getActiveStage(): StorybookStage {
    if (this.bookPage >= 1) return this.bookPage as StorybookStage;
    if (this.displayedBookPage >= 1) return this.displayedBookPage as StorybookStage;
    return 1;
  }

  isAnimating(): boolean {
    return this.bookAnimPhase !== 'idle';
  }

  setInspecting(active: boolean): void {
    this.inspecting = active;
  }

  getDiscoveredProps(): ReadonlySet<StorybookPropId> {
    return this.discoveredProps;
  }

  getStageProgress(stage: StorybookStage): { found: number; total: number } {
    const list = STORYBOOK_STAGE_META[stage].props;
    let found = 0;
    for (const id of list) {
      if (this.discoveredProps.has(id)) found += 1;
    }
    return { found, total: list.length };
  }

  /** Jump directly to a specific page (0 = close, 1..3 = stage) with directional flip support. */
  setPage(
    targetPage: StorybookPage,
    opts?: { silentToast?: boolean; direction?: 1 | -1 }
  ): StorybookPage {
    const prevTarget = this.bookPage;
    this.bookPage = targetPage;
    this.callbacks.onDiscoverEgg?.('storybook');

    if (targetPage >= 1) {
      this.prioritizeStageWarmup(targetPage as StorybookStage);
    }

    if (targetPage === prevTarget) {
      return this.bookPage;
    }

    if (prevTarget === 0 && targetPage > 0) {
      this.audio.playBookFlip('open');
      this.ribbonFlutter = 1.0;
      this.tmpVecA.set(0, 0.14, 0);
      this.group.localToWorld(this.tmpVecA);
      this.callbacks.spawnSparkleBurst(this.tmpVecA, 14);
    } else if (targetPage === 0) {
      this.audio.playBookFlip('close');
      this.ribbonFlutter = 0.7;
    } else {
      const inferredDir: 1 | -1 =
        opts?.direction ??
        (targetPage > prevTarget || (prevTarget === 3 && targetPage === 1) ? 1 : -1);
      this.flipDirection = inferredDir;
      this.audio.playBookFlip(inferredDir === 1 ? 'next' : 'prev');
      this.ribbonFlutter = 0.85;
      this.tmpVecA.set(0, 0.14, 0);
      this.group.localToWorld(this.tmpVecA);
      this.callbacks.spawnSparkleBurst(this.tmpVecA, 12);
    }

    if (!opts?.silentToast) {
      const toasts: Record<StorybookPage, string> = {
        0: '轻轻合上《1956 平安夜童话》，烫金皮革封面上雪花静静闪耀',
        1: '第 1 幕《雪夜小教堂》：钟楼暖窗透出橘红烛火，提灯唱诗班与星月拱门立体弹出！（1/3）',
        2: '第 2 幕《飞越极光雪峰》：丝绸北极光在雪峰上流转，驯鹿雪橇凌空飞跃！（2/3）',
        3: '第 3 幕《璀璨圣诞广场》：彩灯大树、蓝冰溜冰场与热可可市集在书页间绽放！（3/3）',
      };
      this.callbacks.onToast(toasts[targetPage]);
    }

    this.callbacks.onPageChange?.(this.bookPage);
    return this.bookPage;
  }

  /** Step to next or previous stage while open (wraps 1 <-> 2 <-> 3). */
  stepStage(delta: 1 | -1): StorybookStage {
    const base = this.bookPage >= 1 ? (this.bookPage as StorybookStage) : 1;
    const next = ((((base - 1 + delta) % 3) + 3) % 3 + 1) as StorybookStage;
    this.setPage(next, { silentToast: true, direction: delta });
    return next;
  }

  /** Legacy cycle trigger preserved for QA hooks and quick clicks. */
  cyclePage(): StorybookPage {
    const next = (((this.bookPage + 1) % 4) as StorybookPage);
    return this.setPage(next, { direction: 1 });
  }

  /** Raycast star interactive props on the currently visible stage (takes priority over page turning). */
  pickInteractiveProp(
    ndc: THREE.Vector2,
    camera: THREE.Camera
  ): { propId: StorybookPropId; subKey?: 'L' | 'R' | 'couple' | 'child'; worldPoint: THREE.Vector3 } | null {
    if (this.bookAnimPhase !== 'idle' || this.displayedBookPage === 0) return null;
    const activeStage = this.displayedBookPage as StorybookStage;
    const candidates = this.hitBindings.filter((b) => b.stage === activeStage && b.root.visible);
    if (candidates.length === 0) return null;

    this.tmpRaycaster.setFromCamera(ndc, camera);
    const ray = this.tmpRaycaster.ray;
    const hits = this.tmpHits;
    let bestHit: {
      dist: number;
      propId: StorybookPropId;
      subKey?: 'L' | 'R' | 'couple' | 'child';
      point: THREE.Vector3;
    } | null = null;

    // Broad-phase world bounding-sphere culling avoids testing tens of thousands of triangles per hover
    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      const meshes = item.meshes;
      for (let mi = 0; mi < meshes.length; mi++) {
        const mesh = meshes[mi];
        if (!mesh.visible) continue;
        const bs = mesh.geometry?.boundingSphere;
        if (bs) {
          this.tmpSphere.copy(bs).applyMatrix4(mesh.matrixWorld);
          if (!ray.intersectsSphere(this.tmpSphere)) continue;
        }
        hits.length = 0;
        mesh.raycast(this.tmpRaycaster, hits);
        for (let hi = 0; hi < hits.length; hi++) {
          const h = hits[hi];
          if (!bestHit || h.distance < bestHit.dist) {
            bestHit = {
              dist: h.distance,
              propId: item.propId,
              subKey: item.subKey,
              point: h.point.clone(),
            };
          }
        }
      }
    }
    hits.length = 0;

    if (bestHit) {
      return { propId: bestHit.propId, subKey: bestHit.subKey, worldPoint: bestHit.point };
    }

    // Forgiving proximity fallback for tiny miniature details (bell, weathervane, snowman hat)
    let nearBest: {
      rayDist: number;
      propId: StorybookPropId;
      subKey?: 'L' | 'R' | 'couple' | 'child';
      point: THREE.Vector3;
    } | null = null;

    for (const item of candidates) {
      const center = item.root.getWorldPosition(this.tmpVecA);
      // Elevate slightly for ground-pivoted props so center matches visual body
      if (item.propId === 's1_choir' || item.propId === 's3_snowman' || item.propId === 's3_skaters') {
        center.y += 0.018;
      } else if (item.propId === 's1_puppy' || item.propId === 's2_rowboat' || item.propId === 's3_gift_sled') {
        center.y += 0.010;
      } else if (item.propId === 's3_tree') {
        center.y += 0.048;
      } else if (item.propId === 's3_cocoa' || item.propId === 's2_cabins') {
        center.y += 0.022;
      }
      const distToRay = ray.distanceToPoint(center);
      const radius =
        item.propId === 's3_tree'
          ? 0.036
          : item.propId === 's2_sleigh'
            ? 0.034
            : item.propId === 's1_bell' ||
                item.propId === 's2_vane' ||
                item.propId === 's1_puppy' ||
                item.propId === 's2_rowboat' ||
                item.propId === 's3_gift_sled'
              ? 0.022
              : 0.026;
      if (distToRay <= radius) {
        const along = ray.origin.distanceTo(center);
        if (!nearBest || along < nearBest.rayDist) {
          nearBest = {
            rayDist: along,
            propId: item.propId,
            subKey: item.subKey,
            point: center.clone(),
          };
        }
      }
    }

    if (!nearBest) return null;
    return { propId: nearBest.propId, subKey: nearBest.subKey, worldPoint: nearBest.point };
  }

  /** Test if a pointer ray intersects the left or right outer margin of the open spread for page flipping. */
  pickSpreadMargin(ndc: THREE.Vector2, camera: THREE.Camera): 'prev' | 'next' | null {
    if (this.displayedBookPage === 0) return null;
    this.tmpRaycaster.setFromCamera(ndc, camera);
    // Intersect book local plane y = 0.028 (top of open pages) without per-hover allocations
    this.tmpMat4.copy(this.group.matrixWorld).invert();
    this.tmpRay.copy(this.tmpRaycaster.ray).applyMatrix4(this.tmpMat4);
    if (Math.abs(this.tmpRay.direction.y) < 1e-4) return null;
    const t = (0.028 - this.tmpRay.origin.y) / this.tmpRay.direction.y;
    if (t <= 0) return null;
    const hit = this.tmpVecA.copy(this.tmpRay.origin).addScaledVector(this.tmpRay.direction, t);
    if (Math.abs(hit.z) > 0.158) return null;
    if (hit.x <= -0.105 && hit.x >= -0.215) return 'prev';
    if (hit.x >= 0.105 && hit.x <= 0.215) return 'next';
    return null;
  }

  /** Trigger a miniature prop's signature motion, micro-particles and dedicated Web Audio sound! */
  triggerProp(
    propId: StorybookPropId,
    subKey?: 'L' | 'R' | 'couple' | 'child'
  ): StorybookPropTriggerResult {
    const desc = STORYBOOK_PROP_CATALOG[propId];
    let message = '';

    switch (propId) {
      case 's1_bell': {
        this.bellStrikeTimer = 3.2;
        this.audio.playStorybookChurchBell();
        const origin = this.getLocalNodePos(this.s1Bell?.node ?? null, 0, 0.145, -0.02);
        this.spawnBurst(origin, 18, 0, 0.085, [0.96, 0.98, 1.0]);
        this.spawnBurst(origin, 10, 1, 0.065, [1.0, 0.86, 0.48]);
        message = '当——钟楼黄铜大钟悠扬鸣响，屋檐细雪纷纷扬扬飘落';
        break;
      }
      case 's1_choir': {
        this.choirSingTimer = 3.6;
        this.audio.playStorybookChoirHum();
        const origin = this.getLocalNodePos(this.s1Choir[1]?.node ?? null, 0, 0.075, 0.068);
        origin.y += 0.022;
        this.spawnBurst(origin, 16, 1, 0.055, [1.0, 0.84, 0.45], 0.07);
        message = '提灯唱诗班齐声哼起 1956 平安夜圣歌，暖金音符在雪夜飘荡';
        break;
      }
      case 's1_puppy': {
        this.puppyHopTimer = 2.4;
        this.audio.playStorybookPuppyYip();
        const origin = this.getLocalNodePos(this.s1Puppy?.node ?? null, 0.033, 0.048, 0.062);
        origin.y += 0.014;
        this.spawnBurst(origin, 14, 0, 0.065, [0.96, 0.98, 1.0]);
        this.spawnBurst(origin, 8, 1, 0.055, [1.0, 0.82, 0.48], 0.05);
        message = '雪地红围巾小犬欢快蹦起摇尾轻汪，脖间小黄铜铃叮当清响！';
        break;
      }
      case 's2_sleigh': {
        this.sleighLeapTimer = 2.8;
        this.audio.playStorybookSleighBells();
        const origin = this.getLocalNodePos(this.s2Sleigh?.node ?? null, 0.0, 0.125, 0.0);
        this.spawnBurst(origin, 22, 1, 0.095, [1.0, 0.85, 0.42]);
        this.spawnBurst(origin, 10, 3, 0.075, [0.55, 0.96, 0.82]);
        message = '驯鹿雪橇迎着翡翠极光腾空跃起，洒下漫天金尘与清脆银铃！';
        break;
      }
      case 's2_cabins': {
        const isRight = subKey === 'R';
        if (isRight) this.cabinRBounce = 1.0;
        else this.cabinLBounce = 1.0;
        this.audio.playStorybookChimneyPuff();
        const chimney = isRight ? this.s2ChimneyR : this.s2ChimneyL;
        const origin = this.getLocalNodePos(chimney, isRight ? 0.095 : -0.095, 0.068, 0.03);
        // Cute rising smoke puffs + roof snow shake
        for (let k = 0; k < 8; k++) {
          this.spawnParticle({
            kind: 2,
            x: origin.x + (Math.random() - 0.5) * 0.006,
            y: origin.y + k * 0.004,
            z: origin.z + (Math.random() - 0.5) * 0.006,
            vx: (Math.random() - 0.5) * 0.012,
            vy: 0.036 + k * 0.0045,
            vz: (Math.random() - 0.5) * 0.01,
            size: 13 + k * 1.4,
            maxAge: 1.5 + Math.random() * 0.5,
            r: 0.96,
            g: 0.93,
            b: 0.88,
          });
        }
        this.spawnBurst(
          new THREE.Vector3(origin.x, origin.y - 0.012, origin.z),
          14,
          0,
          0.07,
          [0.95, 0.98, 1.0]
        );
        message = '北欧圆木雪屋抖落松软积雪，小烟囱“噗嗤”蹦出一串圆滚暖烟圈';
        break;
      }
      case 's2_vane': {
        this.vaneSpinVel = Math.min(28, this.vaneSpinVel + 18.5);
        this.audio.playStorybookWeathervane();
        const origin = this.getLocalNodePos(this.s2Weathervane?.node ?? null, 0.03, 0.075, 0.055);
        this.spawnBurst(origin, 12, 3, 0.065, [0.76, 0.96, 1.0]);
        message = '湖畔黄铜星徽风向标乘着北风疾速旋起，折射出点点星芒';
        break;
      }
      case 's2_rowboat': {
        this.rowboatRockTimer = 2.8;
        this.audio.playStorybookBoatSplash();
        const origin = this.getLocalNodePos(this.s2Rowboat?.node ?? null, 0.014, 0.040, 0.045);
        origin.y += 0.008;
        this.spawnBurst(origin, 16, 3, 0.068, [0.68, 0.94, 1.0]);
        this.spawnBurst(origin, 6, 1, 0.050, [1.0, 0.86, 0.52]);
        message = '覆雪胡桃木划船在清透冰湖上轻轻摇曳，船尾小灯映起晶莹水波！';
        break;
      }
      case 's3_tree': {
        this.treeWaveTimer = 3.8;
        this.treeBounceTimer = 1.0;
        this.audio.playStorybookTreeChime();
        const origin = this.getLocalNodePos(this.s3Tree?.node ?? null, 0, 0.11, 0);
        origin.y += 0.055;
        this.spawnBurst(origin, 16, 1, 0.09, [1.0, 0.84, 0.44]);
        this.spawnBurst(origin, 8, 1, 0.08, [1.0, 0.36, 0.36]);
        this.spawnBurst(origin, 8, 3, 0.08, [0.42, 0.96, 0.68]);
        message = '大圣诞树三色彩灯奏响八音盒光波浪潮，八芒顶星璀璨旋转！';
        break;
      }
      case 's3_skaters': {
        const isChild = subKey === 'child';
        if (isChild) this.skater2Boost = 3.0;
        else this.skater1Boost = 3.0;
        this.audio.playStorybookSkateShimmer();
        const node = isChild ? this.s3Child?.node ?? null : this.s3Couple?.node ?? null;
        const origin = this.getLocalNodePos(node, 0, 0.048, 0.045);
        this.spawnBurst(origin, 18, 3, 0.075, [0.80, 0.95, 1.0]);
        message = isChild
          ? '滑冰小伙伴欢呼加速，冰刀在晶莹蓝冰上划出闪亮冰花！'
          : '牵手滑冰情侣优雅提速，绕着圣诞树翩然转出冬日华尔兹！';
        break;
      }
      case 's3_snowman': {
        this.snowmanBowTimer = 2.4;
        this.audio.playStorybookSnowmanPop();
        const origin = this.getLocalNodePos(this.s3SnowmanHat?.node ?? this.s3Snowman?.node ?? null, 0.092, 0.085, 0.03);
        this.spawnBurst(origin, 16, 0, 0.07, [0.97, 0.99, 1.0]);
        message = '复古雪人礼貌鞠躬致意，黑色礼帽俏皮歪弹起落抖下一阵雪粉！';
        break;
      }
      case 's3_cocoa': {
        this.cocoaBounceTimer = 1.0;
        this.audio.playStorybookCocoaSteam();
        const origin = this.getLocalNodePos(this.s3CocoaSteam ?? this.s3CocoaStall?.node ?? null, -0.091, 0.06, 0.046);
        for (let k = 0; k < 10; k++) {
          this.spawnParticle({
            kind: 2,
            x: origin.x + (Math.random() - 0.5) * 0.008,
            y: origin.y + k * 0.003,
            z: origin.z + (Math.random() - 0.5) * 0.008,
            vx: (Math.random() - 0.5) * 0.01,
            vy: 0.032 + k * 0.004,
            vz: (Math.random() - 0.5) * 0.01,
            size: 12 + k * 1.2,
            maxAge: 1.55 + Math.random() * 0.45,
            r: 1.0,
            g: 0.94,
            b: 0.85,
          });
        }
        this.spawnBurst(origin, 10, 1, 0.055, [1.0, 0.86, 0.56], 0.05);
        message = '紫铜热可可煮壶腾起浓郁香甜白气，棉花糖在暖杯中轻轻晃动';
        break;
      }
      case 's3_gift_sled': {
        this.giftSledJingleTimer = 2.4;
        this.audio.playStorybookGiftSledJingle();
        const origin = this.getLocalNodePos(this.s3GiftSled?.node ?? null, 0.036, 0.044, 0.070);
        origin.y += 0.012;
        this.spawnBurst(origin, 14, 1, 0.072, [1.0, 0.84, 0.44]);
        this.spawnBurst(origin, 8, 3, 0.062, [0.96, 0.45, 0.48]);
        message = '复古满载礼盒小雪橇欢快晃动，车头黄铜小铃响起清脆圣诞叮当！';
        break;
      }
    }

    const newlyDiscovered = !this.discoveredProps.has(propId);
    this.discoveredProps.add(propId);

    const totalCount = Object.keys(STORYBOOK_PROP_CATALOG).length;
    const discoveredCount = this.discoveredProps.size;
    let allCollectedNow = false;
    if (!this.allPropsCelebrated && discoveredCount >= totalCount) {
      this.allPropsCelebrated = true;
      allCollectedNow = true;
      this.callbacks.onAllPropsCollected?.();
    }

    return {
      propId,
      label: desc.label,
      message,
      newlyDiscovered,
      allCollectedNow,
      discoveredCount,
      totalCount,
    };
  }

  private getLocalNodePos(
    node: THREE.Object3D | null,
    fallbackX: number,
    fallbackY: number,
    fallbackZ: number
  ): THREE.Vector3 {
    if (!node) return new THREE.Vector3(fallbackX, fallbackY, fallbackZ);
    node.getWorldPosition(this.tmpVecB);
    this.group.worldToLocal(this.tmpVecB);
    return this.tmpVecB.clone();
  }

  private spawnParticle(cfg: {
    kind: ParticleKind;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    size: number;
    maxAge: number;
    r: number;
    g: number;
    b: number;
  }): void {
    // Pick first dead slot, else recycle oldest
    let slot = -1;
    let oldestIdx = 0;
    let oldestFrac = -1;
    for (let i = 0; i < MAX_MICRO_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.alive) {
        slot = i;
        break;
      }
      const frac = p.age / p.maxAge;
      if (frac > oldestFrac) {
        oldestFrac = frac;
        oldestIdx = i;
      }
    }
    const p = this.particles[slot >= 0 ? slot : oldestIdx];
    p.alive = true;
    p.age = 0;
    p.maxAge = cfg.maxAge;
    p.kind = cfg.kind;
    p.x = cfg.x;
    p.y = cfg.y;
    p.z = cfg.z;
    p.vx = cfg.vx;
    p.vy = cfg.vy;
    p.vz = cfg.vz;
    p.size = cfg.size;
    p.phase = Math.random() * Math.PI * 2;
    p.r = cfg.r;
    p.g = cfg.g;
    p.b = cfg.b;
  }

  private spawnBurst(
    origin: THREE.Vector3,
    count: number,
    kind: ParticleKind,
    speed: number,
    rgb: [number, number, number],
    extraUp = 0.035
  ): void {
    for (let i = 0; i < count; i++) {
      const az = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.15) * Math.PI * 0.72;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.spawnParticle({
        kind,
        x: origin.x + (Math.random() - 0.5) * 0.012,
        y: origin.y + (Math.random() - 0.5) * 0.01,
        z: origin.z + (Math.random() - 0.5) * 0.012,
        vx: Math.cos(az) * Math.cos(el) * spd,
        vy: Math.sin(el) * spd + extraUp,
        vz: Math.sin(az) * Math.cos(el) * spd,
        size: kind === 3 ? 8 + Math.random() * 6 : 6.5 + Math.random() * 5.5,
        maxAge: 0.75 + Math.random() * 0.65,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
      });
    }
  }

  private applyFoldLayer(
    obj: THREE.Object3D | null,
    springP: number,
    dir: 1 | -1,
    maxFoldRad: number
  ): void {
    if (!obj) return;
    const vis = springP > 0.012;
    obj.visible = vis;
    if (!vis) {
      obj.rotation.set(dir * maxFoldRad, 0, 0);
      obj.scale.set(0.9, 0.04, 0.55);
      return;
    }
    // Natural FlapSpring overshoot past p=1 creates authentic crisp paper quiver
    obj.rotation.set(dir * (1 - springP) * maxFoldRad, 0, 0);
    const flatMask = smoother(THREE.MathUtils.clamp(springP / 0.42, 0, 1));
    const sx = THREE.MathUtils.lerp(0.9, 1.0, flatMask);
    const sy = THREE.MathUtils.lerp(0.05, 1.0, flatMask);
    const sz = THREE.MathUtils.lerp(0.58, 1.0, flatMask);
    obj.scale.set(sx, sy, sz);
  }

  private applyBaseLayer(obj: THREE.Object3D | null, springP: number): void {
    if (!obj) return;
    const vis = springP > 0.015;
    obj.visible = vis;
    if (!vis) {
      obj.scale.set(0.92, 0.002, 0.92);
      return;
    }
    const clamped = THREE.MathUtils.clamp(springP, 0, 1.04);
    const sxz = THREE.MathUtils.lerp(0.92, 1.0, Math.min(1, clamped));
    obj.scale.set(sxz, Math.max(0.002, clamped), sxz);
  }

  private resetStageHidden(rig: StorybookStageRig): void {
    if (rig.root) rig.root.visible = false;
    rig.springs.base.reset(0);
    rig.springs.back.reset(0);
    rig.springs.mid.reset(0);
    rig.springs.front.reset(0);
    rig.flapSoundFired = false;
    this.applyBaseLayer(rig.base, 0);
    this.applyFoldLayer(rig.back, 0, 1, 1.48);
    this.applyFoldLayer(rig.mid, 0, 1, 1.44);
    this.applyFoldLayer(rig.front, 0, -1, 1.42);
  }

  update(dt: number, elapsed: number, candleBlend = 0): void {
    const safeDt = Math.min(dt, 0.05);
    this.inspectBlend = THREE.MathUtils.lerp(
      this.inspectBlend,
      this.inspecting ? 1 : 0,
      Math.min(1, safeDt * 5.2)
    );

    // 1. State machine transitions
    if (this.bookAnimPhase === 'idle' && this.displayedBookPage !== this.bookPage) {
      if (this.displayedBookPage === 0 && this.bookPage > 0) {
        this.displayedBookPage = this.bookPage;
        this.bookAnimPhase = 'opening';
        const st = this.bookPage as StorybookStage;
        this.applyStaticSpreadTextures(st, st);
      } else if (this.displayedBookPage > 0 && this.bookPage === 0) {
        this.bookAnimPhase = 'closing';
      } else if (this.displayedBookPage > 0 && this.bookPage > 0) {
        this.flipFromPage = this.displayedBookPage as StorybookStage;
        this.flipToPage = this.bookPage as StorybookStage;
        this.bookFlipProgress = 0;
        this.bookFlipSparkleFired = false;
        this.bookAnimPhase = 'flipping';
        this.prepareDoubleSidedFlipTexture(this.flipFromPage, this.flipToPage, this.flipDirection);
        // Immediately reveal destination half underneath the rising sheet!
        if (this.flipDirection === 1) {
          this.applyStaticSpreadTextures(this.flipFromPage, this.flipToPage);
        } else {
          this.applyStaticSpreadTextures(this.flipToPage, this.flipFromPage);
        }
      }
    } else if (this.bookAnimPhase === 'opening' && this.bookPage === 0) {
      this.bookAnimPhase = 'closing';
    } else if (this.bookAnimPhase === 'closing' && this.bookPage > 0) {
      this.displayedBookPage = this.bookPage;
      this.bookAnimPhase = 'opening';
      const st = this.bookPage as StorybookStage;
      this.applyStaticSpreadTextures(st, st);
    } else if (
      this.bookAnimPhase === 'flipping' &&
      this.bookPage > 0 &&
      this.bookPage !== this.flipToPage &&
      this.bookFlipProgress < 0.45
    ) {
      this.flipToPage = this.bookPage as StorybookStage;
      this.prepareDoubleSidedFlipTexture(this.flipFromPage, this.flipToPage, this.flipDirection);
      if (this.flipDirection === 1) {
        this.applyStaticSpreadTextures(this.flipFromPage, this.flipToPage);
      } else {
        this.applyStaticSpreadTextures(this.flipToPage, this.flipFromPage);
      }
    }

    if (this.bookAnimPhase === 'opening') {
      this.bookOpenProgress = Math.min(1, this.bookOpenProgress + safeDt / 0.82);
      if (this.bookOpenProgress >= 1) {
        this.bookAnimPhase = 'idle';
      }
    } else if (this.bookAnimPhase === 'closing') {
      this.bookOpenProgress = Math.max(0, this.bookOpenProgress - safeDt / 0.78);
      if (this.bookOpenProgress <= 0) {
        this.displayedBookPage = 0;
        this.bookAnimPhase = 'idle';
      }
    } else if (this.bookAnimPhase === 'flipping') {
      this.bookOpenProgress = 1;
      const flipDur = this.bookPage !== this.flipToPage ? 0.56 : 0.94;
      this.bookFlipProgress = Math.min(1, this.bookFlipProgress + safeDt / flipDur);
      if (this.bookFlipProgress >= 0.37 && !this.bookFlipSparkleFired) {
        this.bookFlipSparkleFired = true;
        this.tmpVecA.set(0, 0.14, 0);
        this.group.localToWorld(this.tmpVecA);
        this.callbacks.spawnSparkleBurst(this.tmpVecA, 12);
      }
      if (this.bookFlipProgress >= 0.60) {
        // Flipping page has settled on the destination side -> both static halves show new spread
        this.applyStaticSpreadTextures(this.flipToPage, this.flipToPage);
      }
      if (this.bookFlipProgress >= 1) {
        this.bookFlipProgress = 0;
        this.displayedBookPage = this.flipToPage;
        this.bookAnimPhase = 'idle';
      }
    }

    // 2. Cover & ribbon bookmark motion
    const coverEase = smoother(this.bookOpenProgress);
    const coverTheta = (1 - coverEase) * Math.PI * 0.96;
    if (this.bookCoverRight) {
      this.bookCoverRight.rotation.z = coverTheta;
    }

    if (this.ribbonRest) {
      this.ribbonFlutter = Math.max(0, this.ribbonFlutter - safeDt * 1.45);
      const swayAmp = 0.032 + this.ribbonFlutter * 0.085;
      const sway =
        Math.sin(elapsed * 2.1) * swayAmp +
        Math.sin(elapsed * 4.7) * (0.01 + this.ribbonFlutter * 0.035);
      this.ribbonRest.node.rotation.set(
        this.ribbonRest.rot.x + Math.sin(elapsed * 1.8) * (0.015 + this.ribbonFlutter * 0.04),
        this.ribbonRest.rot.y + sway,
        this.ribbonRest.rot.z + sway * 0.35
      );
    }

    // 3. Double-sided flexible flipping sheet (supports forward & reverse flips!)
    const isFlipping = this.bookAnimPhase === 'flipping';
    const rawFp = isFlipping ? remap(this.bookFlipProgress, 0.14, 0.60) : 0;
    const fp = this.flipDirection === 1 ? rawFp : 1 - rawFp;
    const showFlipPage = isFlipping && this.bookFlipProgress >= 0.14 && this.bookFlipProgress <= 0.62;
    if (this.bookFlipPage) {
      this.bookFlipPage.visible = showFlipPage;
      if (showFlipPage) {
        this.bookFlipPage.rotation.set(0, 0, 0);
        this.bookFlipPage.position.y = 0.0258;
        if (this.bookFlipPageGeo && this.bookFlipPageBasePos) {
          const posAttr = this.bookFlipPageGeo.getAttribute('position') as THREE.BufferAttribute;
          const outArr = posAttr.array as Float32Array;
          const fe = smoother(fp);
          const spineAngle = fe * Math.PI;
          const bell = Math.sin(fe * Math.PI);
          const xIn = 0.002;
          const xSpan = 0.191;
          const lagSign = this.flipDirection;
          for (let vi = 0; vi < outArr.length; vi += 3) {
            const bx = this.bookFlipPageBasePos[vi];
            const by = this.bookFlipPageBasePos[vi + 1];
            const bz = this.bookFlipPageBasePos[vi + 2];
            const u = THREE.MathUtils.clamp((bx - xIn) / xSpan, 0, 1);
            const v = THREE.MathUtils.clamp((bz + 0.129) / 0.258, 0, 1);
            const baseArch = Math.sin(Math.min(1.0, u * 1.12) * Math.PI) * 0.0038 + 0.0022;
            const tOff = by - baseArch;
            const lag = lagSign * bell * 0.44 * Math.pow(u, 1.38);
            const cornerLead = lagSign * bell * 0.11 * u * (v - 0.5);
            const theta = THREE.MathUtils.clamp(spineAngle - lag + cornerLead, 0, Math.PI);
            const c = Math.cos(theta);
            const s = Math.sin(theta);
            const archLift = bell * Math.sin(u * Math.PI) * 0.016 + bell * 0.0022;
            outArr[vi] = bx * c - tOff * s;
            outArr[vi + 1] = bx * s + tOff * c + baseArch + archLift;
            outArr[vi + 2] = bz;
          }
          posAttr.needsUpdate = true;
          this.bookFlipPageGeo.computeVertexNormals();
        }
      }
    }

    // 4. Papercraft FlapSpring layered pop-up & fold-down across all 3 stages
    for (let i = 0; i < 3; i++) {
      const stageNum = (i + 1) as StorybookStage;
      const rig = this.stageRigs[i];
      if (!rig.root) continue;

      if (isFlipping) {
        if (stageNum === this.flipFromPage && this.bookFlipProgress < 0.36) {
          // Fold down swiftly before flip sheet crosses the spine
          rig.root.visible = true;
          const uFront = 1 - remap(this.bookFlipProgress, 0.0, 0.2);
          const uMid = 1 - remap(this.bookFlipProgress, 0.03, 0.25);
          const uBack = 1 - remap(this.bookFlipProgress, 0.06, 0.30);
          const uBase = 1 - remap(this.bookFlipProgress, 0.11, 0.34);
          rig.springs.base.reset(uBase);
          rig.springs.back.reset(uBack);
          rig.springs.mid.reset(uMid);
          rig.springs.front.reset(uFront);
          this.applyBaseLayer(rig.base, smoother(uBase));
          this.applyFoldLayer(rig.back, smoother(uBack), 1, 1.48);
          this.applyFoldLayer(rig.mid, smoother(uMid), 1, 1.44);
          this.applyFoldLayer(rig.front, smoother(uFront), -1, 1.42);
        } else if (stageNum === this.flipToPage && this.bookFlipProgress >= 0.52) {
          // Staggered FlapSpring pop-up once the sheet settles
          rig.root.visible = true;
          if (!rig.flapSoundFired) {
            rig.flapSoundFired = true;
            this.audio.playStorybookPopFlap(0.62, true);
          }
          rig.springs.base.set(1);
          if (this.bookFlipProgress >= 0.55) rig.springs.back.set(1);
          if (this.bookFlipProgress >= 0.60) rig.springs.mid.set(1);
          if (this.bookFlipProgress >= 0.65) rig.springs.front.set(1);
          this.applyBaseLayer(rig.base, rig.springs.base.step(safeDt));
          this.applyFoldLayer(rig.back, rig.springs.back.step(safeDt), 1, 1.48);
          this.applyFoldLayer(rig.mid, rig.springs.mid.step(safeDt), 1, 1.44);
          this.applyFoldLayer(rig.front, rig.springs.front.step(safeDt), -1, 1.42);
        } else {
          this.resetStageHidden(rig);
        }
      } else if (stageNum === this.displayedBookPage && coverEase > 0.40) {
        rig.root.visible = true;
        if (this.bookAnimPhase === 'closing') {
          // Close deterministically synced with cover theta so zero clipping occurs
          const uBase = remap(coverEase, 0.42, 0.72);
          const uBack = remap(coverEase, 0.48, 0.84);
          const uMid = remap(coverEase, 0.54, 0.90);
          const uFront = remap(coverEase, 0.60, 0.96);
          rig.springs.base.reset(uBase);
          rig.springs.back.reset(uBack);
          rig.springs.mid.reset(uMid);
          rig.springs.front.reset(uFront);
          this.applyBaseLayer(rig.base, smoother(uBase));
          this.applyFoldLayer(rig.back, smoother(uBack), 1, 1.48);
          this.applyFoldLayer(rig.mid, smoother(uMid), 1, 1.44);
          this.applyFoldLayer(rig.front, smoother(uFront), -1, 1.42);
        } else {
          // Opening or settled: crisp papercraft FlapSpring stagger!
          if (!rig.flapSoundFired && coverEase >= 0.50) {
            rig.flapSoundFired = true;
            this.audio.playStorybookPopFlap(0.58, true);
          }
          if (coverEase >= 0.42) rig.springs.base.set(1);
          if (coverEase >= 0.50) rig.springs.back.set(1);
          if (coverEase >= 0.57) rig.springs.mid.set(1);
          if (coverEase >= 0.64) rig.springs.front.set(1);
          this.applyBaseLayer(rig.base, rig.springs.base.step(safeDt));
          this.applyFoldLayer(rig.back, rig.springs.back.step(safeDt), 1, 1.48);
          this.applyFoldLayer(rig.mid, rig.springs.mid.step(safeDt), 1, 1.44);
          this.applyFoldLayer(rig.front, rig.springs.front.step(safeDt), -1, 1.42);
        }
      } else {
        this.resetStageHidden(rig);
      }
    }

    // 5. Continuous music-box micro-animations + prop impulse reactions (active stage only)
    const activeStage = this.displayedBookPage;
    if (activeStage === 1 && this.stageRigs[0].root?.visible) {
      this.updateStage1Motion(safeDt, elapsed);
    } else if (activeStage === 2 && this.stageRigs[1].root?.visible) {
      this.updateStage2Motion(safeDt, elapsed);
    } else if (activeStage === 3 && this.stageRigs[2].root?.visible) {
      this.updateStage3Motion(safeDt, elapsed);
    }

    // 6. Restrained micro lighting, dual-mood emissive control & Stage 3 tri-color tree wave
    const bookGlowMat = this.bookGlow.material as THREE.SpriteMaterial;
    const targetGlowHex = this.bookPage === 2 ? 0x78e8c6 : this.bookPage === 3 ? 0xffe48c : 0xffd084;
    this.bookGlowTargetColor.setHex(targetGlowHex);
    bookGlowMat.color.lerp(this.bookGlowTargetColor, Math.min(1, safeDt * 5.0));

    const darkMoodWeight = THREE.MathUtils.smoothstep(candleBlend, 0.15, 0.95);
    // Keep glow sprite subtle so close-up never hazes out papercraft details
    const inspectHazeDamp = THREE.MathUtils.lerp(1.0, 0.45, this.inspectBlend);
    bookGlowMat.opacity =
      this.bookOpenProgress > 0.3
        ? (this.bookOpenProgress - 0.3) *
          0.042 *
          darkMoodWeight *
          inspectHazeDamp *
          (0.9 + Math.sin(elapsed * 2.8) * 0.1)
        : 0;

    // Restrained macro focus key light: warm crisp sculpting without Bloom blowout or table flood
    const roomRimTarget = THREE.MathUtils.lerp(
      0.02,
      THREE.MathUtils.lerp(0.42, 0.78, this.bookOpenProgress),
      darkMoodWeight
    );
    const inspectRimTarget = THREE.MathUtils.lerp(0.24, 0.86, darkMoodWeight);
    const rimTarget = THREE.MathUtils.lerp(roomRimTarget, inspectRimTarget, this.inspectBlend);
    this.bookCoverRimLight.intensity = THREE.MathUtils.lerp(
      this.bookCoverRimLight.intensity,
      rimTarget,
      Math.min(1, safeDt * 5.5)
    );
    this.bookCoverRimLight.position.set(
      THREE.MathUtils.lerp(-0.14, 0.06, Math.max(this.bookOpenProgress, this.inspectBlend)),
      THREE.MathUtils.lerp(0.22, 0.28, Math.max(this.bookOpenProgress, this.inspectBlend)),
      THREE.MathUtils.lerp(0.16, 0.15, Math.max(this.bookOpenProgress, this.inspectBlend))
    );
    this.bookRimTargetColor.setHex(
      this.bookPage === 2 && this.bookOpenProgress > 0.35 ? 0xd6f4e8 : 0xffd388
    );
    this.bookCoverRimLight.color.lerp(this.bookRimTargetColor, Math.min(1, safeDt * 5.0));

    // Dynamic emissives: calm in bright room, jewel-like in candlelight, capped cleanly in close-up
    const baseEmissiveMul =
      THREE.MathUtils.lerp(0.92, THREE.MathUtils.lerp(1.92, 1.52, this.inspectBlend), darkMoodWeight) *
      (0.96 + Math.sin(elapsed * 2.6) * 0.04);

    // Live flowing GLSL aurora shader uniforms (Stage 2)
    if (this.s2AuroraShaderMat) {
      const stage2Vis =
        activeStage === 2 && this.stageRigs[1].root?.visible
          ? THREE.MathUtils.smoothstep(this.stageRigs[1].springs.back.p, 0.12, 0.88)
          : 0;
      const leapGlow = this.sleighLeapTimer > 0 ? Math.sin((this.sleighLeapTimer / 2.8) * Math.PI) * 0.16 : 0;
      this.s2AuroraShaderMat.uniforms.uTime.value = elapsed;
      this.s2AuroraShaderMat.uniforms.uIntensity.value =
        THREE.MathUtils.lerp(0.76, THREE.MathUtils.lerp(1.02, 0.94, this.inspectBlend), darkMoodWeight) + leapGlow;
      this.s2AuroraShaderMat.uniforms.uOpenAlpha.value = stage2Vis * this.bookOpenProgress;
    }

    const treeWaveEnv = this.treeWaveTimer > 0 ? Math.min(1, this.treeWaveTimer / 0.8) : 0;
    for (let i = 0; i < this.emissiveMats.length; i++) {
      const entry = this.emissiveMats[i];
      let mul = baseEmissiveMul;
      if (entry.group === 'aurora') {
        mul *= 0.92 + Math.sin(elapsed * 1.9) * 0.16;
      } else if (entry.group === 'stardust') {
        const leapBoost = this.sleighLeapTimer > 0 ? 0.35 * Math.sin((this.sleighLeapTimer / 2.8) * Math.PI) : 0;
        mul *= 0.86 + Math.sin(elapsed * 4.4) * 0.18 + leapBoost;
      } else if (entry.group === 'star') {
        mul *= 0.94 + Math.sin(elapsed * 3.4) * 0.12 + treeWaveEnv * 0.32;
      } else if (entry.group === 'rudolph') {
        mul *= 0.95 + Math.sin(elapsed * 5.2) * 0.16;
      } else if (treeWaveEnv > 0.01 && activeStage === 3) {
        if (entry.group === 'warm') {
          mul *= 1 + treeWaveEnv * (0.28 + 0.26 * Math.sin(elapsed * 9.5));
        } else if (entry.group === 'ruby') {
          mul *= 1 + treeWaveEnv * (0.34 + 0.32 * Math.sin(elapsed * 9.5 - 2.1));
        } else if (entry.group === 'emerald') {
          mul *= 1 + treeWaveEnv * (0.34 + 0.32 * Math.sin(elapsed * 9.5 - 4.2));
        }
      }
      // Strictly cap emissiveIntensity to prevent Bloom blowouts
      entry.mat.emissiveIntensity = Math.min(2.15, entry.baseIntensity * mul);
    }

    // 7. Update local micro-particle spawners & simulation
    this.updateMicroParticles(safeDt, elapsed);
  }

  private updateStage1Motion(dt: number, elapsed: number): void {
    if (this.bellStrikeTimer > 0) {
      this.bellStrikeTimer = Math.max(0, this.bellStrikeTimer - dt);
    }
    if (this.choirSingTimer > 0) {
      this.choirSingTimer = Math.max(0, this.choirSingTimer - dt);
    }
    if (this.puppyHopTimer > 0) {
      this.puppyHopTimer = Math.max(0, this.puppyHopTimer - dt);
    }

    // Star & crescent moon floating gently on the arch
    if (this.s1MoonStars) {
      this.s1MoonStars.node.position.y = this.s1MoonStars.pos.y + Math.sin(elapsed * 1.9) * 0.0016;
    }

    // Brass bell gentle sway + rich strike swing
    if (this.s1Bell) {
      const idleSwing = Math.sin(elapsed * 2.2) * 0.05;
      const strikeEnv = this.bellStrikeTimer > 0 ? Math.pow(this.bellStrikeTimer / 3.2, 1.35) : 0;
      const strikeSwing = strikeEnv * Math.sin(elapsed * 11.8) * 0.44;
      this.s1Bell.node.rotation.set(
        this.s1Bell.rot.x,
        this.s1Bell.rot.y,
        this.s1Bell.rot.z + idleSwing + strikeSwing
      );
    }

    // Porch lanterns gentle night breeze
    if (this.s1LanternL) {
      this.s1LanternL.node.rotation.set(
        this.s1LanternL.rot.x + Math.sin(elapsed * 1.7 + 0.4) * 0.032,
        this.s1LanternL.rot.y,
        this.s1LanternL.rot.z + Math.sin(elapsed * 2.15) * 0.058
      );
    }
    if (this.s1LanternR) {
      this.s1LanternR.node.rotation.set(
        this.s1LanternR.rot.x + Math.sin(elapsed * 1.85 + 1.9) * 0.032,
        this.s1LanternR.rot.y,
        this.s1LanternR.rot.z + Math.sin(elapsed * 2.35 + 1.3) * 0.058
      );
    }

    // 3 lantern-holding choir carolers swaying out of phase
    const singEnv = this.choirSingTimer > 0 ? Math.sin(Math.min(1, this.choirSingTimer / 0.5) * Math.PI * 0.5) : 0;
    for (let i = 0; i < 3; i++) {
      const rest = this.s1Choir[i];
      if (!rest) continue;
      const ph = i * 1.15;
      const rate = 2.6 + singEnv * 3.1;
      const amp = 0.055 + singEnv * 0.11;
      const sway = Math.sin(elapsed * rate + ph) * amp;
      const hop = singEnv * Math.abs(Math.sin(elapsed * 5.6 + ph)) * 0.0028;
      rest.node.position.y = rest.pos.y + hop;
      rest.node.rotation.set(
        rest.rot.x + singEnv * Math.sin(elapsed * 5.2 + ph) * 0.06,
        rest.rot.y,
        rest.rot.z + sway
      );
    }

    // Playful snow puppy gentle head-cock idle + joyful double hop & wag on click
    if (this.s1Puppy) {
      const idleTilt = Math.sin(elapsed * 2.1 + 0.8) * 0.055;
      let hopY = 0;
      let wagY = 0;
      let joyRoll = 0;
      if (this.puppyHopTimer > 0) {
        const u = 1 - this.puppyHopTimer / 2.4;
        const env = Math.sin(u * Math.PI);
        hopY = Math.abs(Math.sin(u * Math.PI * 3.0)) * 0.0085 * env;
        wagY = Math.sin(elapsed * 18.0) * 0.18 * env;
        joyRoll = Math.sin(elapsed * 13.0) * 0.12 * env;
      }
      this.s1Puppy.node.position.set(this.s1Puppy.pos.x, this.s1Puppy.pos.y + hopY, this.s1Puppy.pos.z);
      this.s1Puppy.node.rotation.set(
        this.s1Puppy.rot.x,
        this.s1Puppy.rot.y + wagY,
        this.s1Puppy.rot.z + idleTilt + joyRoll
      );
    }
  }

  private updateStage2Motion(dt: number, elapsed: number): void {
    if (this.sleighLeapTimer > 0) {
      this.sleighLeapTimer = Math.max(0, this.sleighLeapTimer - dt);
    }
    if (this.cabinLBounce > 0) this.cabinLBounce = Math.max(0, this.cabinLBounce - dt * 2.2);
    if (this.cabinRBounce > 0) this.cabinRBounce = Math.max(0, this.cabinRBounce - dt * 2.2);
    if (this.rowboatRockTimer > 0) this.rowboatRockTimer = Math.max(0, this.rowboatRockTimer - dt);

    // Aurora curtain silk breath
    if (this.s2Aurora) {
      this.s2Aurora.node.position.y = this.s2Aurora.pos.y + Math.sin(elapsed * 1.35) * 0.0028;
      this.s2Aurora.node.scale.set(
        this.s2Aurora.scale.x * (1 + Math.sin(elapsed * 1.1) * 0.018),
        this.s2Aurora.scale.y * (1 + Math.cos(elapsed * 1.45) * 0.032),
        this.s2Aurora.scale.z
      );
    }

    // Periodic shooting meteor gliding diagonally over the peaks
    if (this.s2Meteor) {
      this.meteorCycleTime = (this.meteorCycleTime + dt) % 5.4;
      const t = this.meteorCycleTime / 2.2;
      if (t <= 1.0) {
        const ease = t * (2 - t);
        const env = Math.sin(t * Math.PI);
        this.s2Meteor.node.visible = true;
        this.s2Meteor.node.position.set(
          this.s2Meteor.pos.x + THREE.MathUtils.lerp(0.032, -0.048, ease),
          this.s2Meteor.pos.y + THREE.MathUtils.lerp(0.016, -0.018, ease),
          this.s2Meteor.pos.z + Math.sin(t * Math.PI) * 0.005
        );
        const s = 0.25 + 0.85 * env;
        this.s2Meteor.node.scale.set(
          this.s2Meteor.scale.x * s,
          this.s2Meteor.scale.y * s,
          this.s2Meteor.scale.z * s
        );
      } else {
        this.s2Meteor.node.visible = false;
      }
    }

    // Hovering Santa sleigh + 3 reindeer gentle wave flight + thrilling click leap arc!
    if (this.s2Sleigh) {
      const waveY = Math.sin(elapsed * 2.1) * 0.0048;
      const wavePitch = Math.cos(elapsed * 2.1) * 0.065;
      const waveRoll = Math.sin(elapsed * 1.45) * 0.042;
      let leapY = 0;
      let leapX = 0;
      let leapPitch = 0;
      let leapRoll = 0;
      if (this.sleighLeapTimer > 0) {
        const u = 1 - this.sleighLeapTimer / 2.8;
        const arc = Math.sin(u * Math.PI);
        leapY = arc * 0.024 + Math.sin(u * Math.PI * 2) * 0.004;
        leapX = Math.sin(u * Math.PI * 2) * 0.012;
        leapPitch = Math.cos(u * Math.PI) * 0.19;
        leapRoll = Math.sin(u * Math.PI * 2) * 0.16;
      }
      this.s2Sleigh.node.position.set(
        this.s2Sleigh.pos.x + leapX,
        this.s2Sleigh.pos.y + waveY + leapY,
        this.s2Sleigh.pos.z
      );
      this.s2Sleigh.node.rotation.set(
        this.s2Sleigh.rot.x + waveRoll + leapRoll,
        this.s2Sleigh.rot.y,
        this.s2Sleigh.rot.z + wavePitch + leapPitch
      );
    }

    // Cabins soft spring bounce on click
    if (this.s2CabinL) {
      const b = this.cabinLBounce;
      const squash = b > 0 ? Math.sin(b * Math.PI * 3) * b * 0.08 : 0;
      this.s2CabinL.node.scale.set(
        this.s2CabinL.scale.x * (1 - squash * 0.45),
        this.s2CabinL.scale.y * (1 + squash),
        this.s2CabinL.scale.z * (1 - squash * 0.45)
      );
    }
    if (this.s2CabinR) {
      const b = this.cabinRBounce;
      const squash = b > 0 ? Math.sin(b * Math.PI * 3) * b * 0.08 : 0;
      this.s2CabinR.node.scale.set(
        this.s2CabinR.scale.x * (1 - squash * 0.45),
        this.s2CabinR.scale.y * (1 + squash),
        this.s2CabinR.scale.z * (1 - squash * 0.45)
      );
    }

    // Lakeside star weathervane gentle breeze + click spin burst
    if (this.s2Weathervane) {
      const breeze = 0.55 + Math.sin(elapsed * 0.9) * 0.35;
      this.vaneSpinVel *= Math.exp(-dt * 1.75);
      this.vaneAngle += (breeze + this.vaneSpinVel) * dt;
      this.s2Weathervane.node.rotation.set(
        this.s2Weathervane.rot.x,
        this.s2Weathervane.rot.y + this.vaneAngle,
        this.s2Weathervane.rot.z
      );
    }

    // Frozen-lake snow-dusted walnut rowboat serene bobbing + click ripple rock
    if (this.s2Rowboat) {
      const idleRoll = Math.sin(elapsed * 1.45) * 0.024;
      const idlePitch = Math.cos(elapsed * 1.15) * 0.016;
      const idleBob = Math.sin(elapsed * 1.65) * 0.0005;
      let rockRoll = 0;
      let rockPitch = 0;
      let rockBob = 0;
      if (this.rowboatRockTimer > 0) {
        const env = Math.pow(this.rowboatRockTimer / 2.8, 1.25);
        rockRoll = Math.sin(elapsed * 7.8) * 0.16 * env;
        rockPitch = Math.cos(elapsed * 5.6) * 0.08 * env;
        rockBob = Math.abs(Math.sin(elapsed * 7.8)) * 0.0016 * env;
      }
      this.s2Rowboat.node.position.set(
        this.s2Rowboat.pos.x,
        this.s2Rowboat.pos.y + idleBob + rockBob,
        this.s2Rowboat.pos.z
      );
      this.s2Rowboat.node.rotation.set(
        this.s2Rowboat.rot.x + idleRoll + rockRoll,
        this.s2Rowboat.rot.y,
        this.s2Rowboat.rot.z + idlePitch + rockPitch
      );
    }
  }

  private updateStage3Motion(dt: number, elapsed: number): void {
    if (this.treeWaveTimer > 0) this.treeWaveTimer = Math.max(0, this.treeWaveTimer - dt);
    if (this.treeBounceTimer > 0) this.treeBounceTimer = Math.max(0, this.treeBounceTimer - dt * 1.9);
    if (this.skater1Boost > 0) this.skater1Boost = Math.max(0, this.skater1Boost - dt);
    if (this.skater2Boost > 0) this.skater2Boost = Math.max(0, this.skater2Boost - dt);
    if (this.snowmanBowTimer > 0) this.snowmanBowTimer = Math.max(0, this.snowmanBowTimer - dt);
    if (this.cocoaBounceTimer > 0) this.cocoaBounceTimer = Math.max(0, this.cocoaBounceTimer - dt * 2.1);
    if (this.giftSledJingleTimer > 0) this.giftSledJingleTimer = Math.max(0, this.giftSledJingleTimer - dt);

    // Christmas tree joyful spring bounce
    if (this.s3Tree) {
      const b = this.treeBounceTimer;
      const stretch = b > 0 ? Math.sin(b * Math.PI * 3.5) * b * 0.065 : 0;
      this.s3Tree.node.scale.set(
        this.s3Tree.scale.x * (1 - stretch * 0.38),
        this.s3Tree.scale.y * (1 + stretch),
        this.s3Tree.scale.z * (1 - stretch * 0.38)
      );
    }

    // 8-point Bethlehem topper star 360° spin + pulse
    if (this.s3TreeStar) {
      const starSpeed = 0.72 + (this.treeWaveTimer > 0 ? 2.4 : 0);
      this.s3TreeStar.node.rotation.y += starSpeed * dt;
      const pulse = 1 + Math.sin(elapsed * 3.2) * 0.05 + (this.treeWaveTimer > 0 ? 0.09 : 0);
      this.s3TreeStar.node.scale.set(
        this.s3TreeStar.scale.x * pulse,
        this.s3TreeStar.scale.y * pulse,
        this.s3TreeStar.scale.z * pulse
      );
    }

    // Dual-track collision-free ice skaters orbiting the tree
    if (this.s3Orbit1) {
      const boost1 = this.skater1Boost > 0 ? Math.min(1, this.skater1Boost / 0.8) : 0;
      this.skater1OrbitAngle += (0.42 + boost1 * 1.55) * dt;
      this.s3Orbit1.node.rotation.y = this.s3Orbit1.rot.y + this.skater1OrbitAngle;
      if (this.s3Couple) {
        const u1 = this.skater1Boost > 0 ? 1 - this.skater1Boost / 3.0 : 1;
        const spinTurns = this.skater1Boost > 0 ? (1 - Math.pow(1 - u1, 2.2)) * Math.PI * 4 : 0;
        const idleWaltz = Math.sin(elapsed * 2.1) * 0.14;
        const lean = 0.04 + boost1 * 0.08 + Math.sin(elapsed * 2.8) * 0.03;
        this.s3Couple.node.rotation.set(
          this.s3Couple.rot.x,
          this.s3Couple.rot.y + idleWaltz + spinTurns,
          this.s3Couple.rot.z + lean
        );
      }
    }

    if (this.s3Orbit2) {
      const boost2 = this.skater2Boost > 0 ? Math.min(1, this.skater2Boost / 0.8) : 0;
      this.skater2OrbitAngle += (0.64 + boost2 * 1.85) * dt;
      this.s3Orbit2.node.rotation.y = this.s3Orbit2.rot.y + this.skater2OrbitAngle;
      if (this.s3Child) {
        const u2 = this.skater2Boost > 0 ? 1 - this.skater2Boost / 3.0 : 1;
        const spinTurns = this.skater2Boost > 0 ? (1 - Math.pow(1 - u2, 2.2)) * Math.PI * 4 : 0;
        const idleSway = Math.sin(elapsed * 3.2) * 0.16;
        const lean = Math.sin(elapsed * 3.6) * (0.065 + boost2 * 0.06);
        this.s3Child.node.rotation.set(
          this.s3Child.rot.x,
          this.s3Child.rot.y + idleSway + spinTurns,
          this.s3Child.rot.z + lean
        );
      }
    }

    // Friendly waving snowman + playful tipping top hat on click
    if (this.s3Snowman) {
      const idleWave = Math.sin(elapsed * 2.4) * 0.048;
      let bowX = 0;
      let bowZ = 0;
      if (this.snowmanBowTimer > 0) {
        const u = 1 - this.snowmanBowTimer / 2.4;
        const bowEnv = Math.sin(u * Math.PI);
        bowX = bowEnv * 0.28;
        bowZ = Math.sin(u * Math.PI * 3) * 0.07 * bowEnv;
      }
      this.s3Snowman.node.rotation.set(
        this.s3Snowman.rot.x + bowX,
        this.s3Snowman.rot.y,
        this.s3Snowman.rot.z + idleWave + bowZ
      );
    }
    if (this.s3SnowmanHat) {
      if (this.snowmanBowTimer > 0) {
        const u = 1 - this.snowmanBowTimer / 2.4;
        const hop = Math.sin(Math.min(1, u * 1.35) * Math.PI);
        const hopEnv = u < 0.74 ? Math.max(0, hop) : 0;
        this.s3SnowmanHat.node.position.y = this.s3SnowmanHat.pos.y + hopEnv * 0.014;
        this.s3SnowmanHat.node.rotation.set(
          this.s3SnowmanHat.rot.x - hopEnv * 0.22,
          this.s3SnowmanHat.rot.y,
          this.s3SnowmanHat.rot.z + hopEnv * 0.34
        );
      } else {
        this.s3SnowmanHat.node.position.copy(this.s3SnowmanHat.pos);
        this.s3SnowmanHat.node.rotation.copy(this.s3SnowmanHat.rot);
      }
    }

    // Hot cocoa market stall playful squash-and-stretch on click
    if (this.s3CocoaStall) {
      const b = this.cocoaBounceTimer;
      const squash = b > 0 ? Math.sin(b * Math.PI * 3) * b * 0.07 : 0;
      this.s3CocoaStall.node.scale.set(
        this.s3CocoaStall.scale.x * (1 - squash * 0.4),
        this.s3CocoaStall.scale.y * (1 + squash),
        this.s3CocoaStall.scale.z * (1 - squash * 0.4)
      );
    }

    // Gift-laden vintage wooden sled cheerful jingle rock & bounce on click
    if (this.s3GiftSled) {
      let hopY = 0;
      let rockZ = 0;
      let rockX = 0;
      let stretch = 0;
      if (this.giftSledJingleTimer > 0) {
        const env = Math.pow(this.giftSledJingleTimer / 2.4, 1.2);
        hopY = Math.abs(Math.sin(elapsed * 11.5)) * 0.0042 * env;
        rockZ = Math.sin(elapsed * 14.0) * 0.13 * env;
        rockX = Math.cos(elapsed * 10.5) * 0.08 * env;
        stretch = Math.sin(elapsed * 14.0) * 0.055 * env;
      }
      this.s3GiftSled.node.position.set(
        this.s3GiftSled.pos.x,
        this.s3GiftSled.pos.y + hopY,
        this.s3GiftSled.pos.z
      );
      this.s3GiftSled.node.rotation.set(
        this.s3GiftSled.rot.x + rockX,
        this.s3GiftSled.rot.y,
        this.s3GiftSled.rot.z + rockZ
      );
      this.s3GiftSled.node.scale.set(
        this.s3GiftSled.scale.x * (1 - stretch * 0.35),
        this.s3GiftSled.scale.y * (1 + stretch),
        this.s3GiftSled.scale.z * (1 - stretch * 0.35)
      );
    }
  }

  private updateMicroParticles(dt: number, elapsed: number): void {
    const activeStage = this.displayedBookPage;
    const stageReady =
      activeStage >= 1 &&
      this.bookAnimPhase !== 'flipping' &&
      this.stageRigs[activeStage - 1].springs.front.p > 0.78;

    // A. Ambient snow & golden micro-dust above the open spread during close-up inspection
    if (this.inspectBlend > 0.15 && activeStage >= 1) {
      this.snowSpawnAcc += dt * (22 * this.inspectBlend);
      while (this.snowSpawnAcc >= 1) {
        this.snowSpawnAcc -= 1;
        const isDust = Math.random() < 0.32;
        if (isDust) {
          const isAurora = activeStage === 2 && Math.random() < 0.5;
          this.spawnParticle({
            kind: 1,
            x: (Math.random() - 0.5) * 0.34,
            y: 0.045 + Math.random() * 0.06,
            z: (Math.random() - 0.5) * 0.22,
            vx: (Math.random() - 0.5) * 0.008,
            vy: 0.012 + Math.random() * 0.012,
            vz: (Math.random() - 0.5) * 0.008,
            size: 5.5 + Math.random() * 3.5,
            maxAge: 2.2 + Math.random() * 1.4,
            r: isAurora ? 0.58 : 1.0,
            g: isAurora ? 0.96 : 0.86,
            b: isAurora ? 0.82 : 0.52,
          });
        } else {
          this.spawnParticle({
            kind: 0,
            x: (Math.random() - 0.5) * 0.38,
            y: 0.21 + Math.random() * 0.04,
            z: (Math.random() - 0.5) * 0.25,
            vx: (Math.random() - 0.5) * 0.008,
            vy: -(0.024 + Math.random() * 0.016),
            vz: (Math.random() - 0.5) * 0.006,
            size: 4.2 + Math.random() * 2.8,
            maxAge: 3.4 + Math.random() * 1.4,
            r: 0.96,
            g: 0.98,
            b: 1.0,
          });
        }
      }
    }

    // B. Stage 2 twin cabin chimneys continuous gentle woodsmoke
    if (stageReady && activeStage === 2) {
      this.chimneySpawnAcc += dt * (this.inspecting ? 5.8 : 2.8);
      while (this.chimneySpawnAcc >= 1) {
        this.chimneySpawnAcc -= 1;
        const useLeft = Math.random() < 0.5;
        const node = useLeft ? this.s2ChimneyL : this.s2ChimneyR;
        const pos = this.getLocalNodePos(node, useLeft ? -0.095 : 0.095, 0.068, 0.03);
        this.spawnParticle({
          kind: 2,
          x: pos.x + (Math.random() - 0.5) * 0.003,
          y: pos.y + 0.002,
          z: pos.z + (Math.random() - 0.5) * 0.003,
          vx: 0.004 + (Math.random() - 0.5) * 0.005,
          vy: 0.024 + Math.random() * 0.01,
          vz: (Math.random() - 0.5) * 0.004,
          size: 8.5 + Math.random() * 4.5,
          maxAge: 1.85 + Math.random() * 0.65,
          r: 0.95,
          g: 0.92,
          b: 0.87,
        });
      }
    }

    // C. Stage 3 hot cocoa copper pot continuous cozy steam
    if (stageReady && activeStage === 3) {
      this.cocoaSpawnAcc += dt * (this.inspecting ? 6.2 : 3.0);
      while (this.cocoaSpawnAcc >= 1) {
        this.cocoaSpawnAcc -= 1;
        const pos = this.getLocalNodePos(this.s3CocoaSteam, -0.091, 0.059, 0.046);
        this.spawnParticle({
          kind: 2,
          x: pos.x + (Math.random() - 0.5) * 0.003,
          y: pos.y + 0.001,
          z: pos.z + (Math.random() - 0.5) * 0.003,
          vx: (Math.random() - 0.5) * 0.004,
          vy: 0.022 + Math.random() * 0.009,
          vz: (Math.random() - 0.5) * 0.004,
          size: 7.5 + Math.random() * 4.0,
          maxAge: 1.65 + Math.random() * 0.55,
          r: 1.0,
          g: 0.95,
          b: 0.88,
        });
      }
    }

    // D. Integrate particle kinematics & upload buffers
    let anyActive = false;
    for (let i = 0; i < MAX_MICRO_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.alive) {
        this.pAlphaArr[i] = 0;
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge || p.y < 0.025) {
        p.alive = false;
        this.pAlphaArr[i] = 0;
        this.pPosArr[i * 3 + 1] = -10;
        continue;
      }
      anyActive = true;
      const u = p.age / p.maxAge;
      const fadeIn = Math.min(1, u * 5.0);
      const fadeOut = Math.pow(1 - u, 1.35);

      if (p.kind === 0) {
        // Gentle drifting snow
        p.x += (p.vx + Math.sin(elapsed * 2.1 + p.phase) * 0.009) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(elapsed * 1.7 + p.phase) * 0.007) * dt;
        // Gravity pull for burst snow
        if (p.vy > -0.025) p.vy -= dt * 0.085;
      } else if (p.kind === 2) {
        // Rising curling smoke / cocoa steam
        p.x += (p.vx + Math.sin(elapsed * 2.6 + p.phase) * 0.006) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(elapsed * 2.2 + p.phase) * 0.005) * dt;
        p.size += dt * 3.8;
      } else {
        // Sparkle dust / ice flakes
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-dt * 1.6);
        p.vz *= Math.exp(-dt * 1.6);
        if (p.kind === 3) p.vy -= dt * 0.09;
      }

      const i3 = i * 3;
      this.pPosArr[i3] = p.x;
      this.pPosArr[i3 + 1] = p.y;
      this.pPosArr[i3 + 2] = p.z;
      this.pColArr[i3] = p.r;
      this.pColArr[i3 + 1] = p.g;
      this.pColArr[i3 + 2] = p.b;
      this.pSizeArr[i] = p.size;
      const baseAlpha = p.kind === 2 ? 0.34 : p.kind === 0 ? 0.72 : 0.88;
      const twinkle = p.kind === 1 || p.kind === 3 ? 0.78 + 0.22 * Math.sin(elapsed * 11 + p.phase) : 1;
      this.pAlphaArr[i] = baseAlpha * fadeIn * fadeOut * twinkle;
      this.pKindArr[i] = p.kind;
    }

    this.particlePoints.visible = anyActive;
    if (anyActive) {
      (this.particleGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aKind') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pendingWarmTextures.length = 0;
    this.pendingWarmVbos.length = 0;
    this.pendingWarmShaders.length = 0;
    this.allShaderEntries.length = 0;
    this.disposeVboWarmResources();
    this.compileProxyMesh = null;
    this.bookFlipPageGeo?.dispose();
    this.leftPagesMat?.dispose();
    this.rightPagesMat?.dispose();
    this.bookFlipPageMat?.dispose();
    this.s2AuroraShaderMat?.dispose();
    this.flipCanvasTex?.dispose();
    ([1, 2, 3] as StorybookStage[]).forEach((s) => {
      this.spreadTextures[s]?.dispose();
    });
    this.particleGeo.dispose();
    this.particleMat.dispose();
  }
}
