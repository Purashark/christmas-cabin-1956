import * as THREE from 'three';
import type { SantaSleighEffect } from '../../effects/SantaSleighEffect';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import type { AssetLoader } from '../../core/AssetLoader';
import { getSurpriseConfig } from '../../config/surpriseConfig';
import { UI_ICONS } from '../../ui/icons';
import { uiMotion } from '../../ui/UiMotionEngine';
import type {
  ExteriorSurfaceCollider,
  ExteriorSurfaceTag,
  LandingPoseOptions,
} from './ExteriorSurfaceCollider';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export type AirdropItemKind = 'gift' | 'golden' | 'snowball';

export interface AirdropRoundSummary {
  giftsCaught: number;
  goldenCaught: number;
  snowballsHit: number;
  totalSpawned: number;
  maxCombo: number;
  score: number;
  rank: 'S' | 'A' | 'B';
  aborted: boolean;
}

export interface AirdropRewardReport {
  starWishAdded: number;
  starWishTotal: number;
  droppedBoxLabel: string | null;
  droppedBoxTier: 'standard' | 'golden' | 'ssr' | null;
  milestoneBoxLabel: string | null;
  pendingBoxCount: number;
  capNote?: string;
}

export interface SleighAirdropCallbacks {
  onStateChange?: (active: boolean) => void;
  onFinish?: (summary: AirdropRoundSummary) => void;
  onCatchFeedback?: (kind: AirdropItemKind, combo: number) => void;
  onOpenWallet?: () => void;
  onReplayRequest?: () => void;
  onToast?: (msg: string) => void;
}

interface DropUnit {
  id: number;
  kind: AirdropItemKind;
  state: 'falling' | 'landed' | 'catching';
  root: THREE.Group;
  boxNode: THREE.Group;
  chuteNode: THREE.Group;
  chuteDetached: boolean;
  halo: THREE.Sprite;
  starCrown?: THREE.Object3D;
  starCrownBaseY: number;
  chuteBaseScale: number;
  chuteAttachY: number;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  swayPhase: number;
  swayAmp: number;
  swayFreq: number;
  swayDamp: number;
  lastSwayVelX: number;
  spinSpeed: number;
  fallSpeed: number;
  halfW: number;
  bottomOffset: number;
  landedTimer: number;
  landedTag: ExteriorSurfaceTag;
  surfaceNormal: THREE.Vector3;
  surfaceQuat: THREE.Quaternion;
  slideVel: THREE.Vector3;
  settled: boolean;
  deflectCooldown: number;
  // Snow cushion & organic settling dynamics
  landImpact: number;
  landRockDirX: number;
  landRockDirZ: number;
  settleOffset: THREE.Vector3;
  slopeSlideTime: number;
  slideTrailAccum: number;
  // Smart wind-steered landing target & natural edge tumble
  targetPos: THREE.Vector2 | null;
  targetEstY: number;
  targetLabel: string | null;
  targetPrecision: boolean;
  resolvedSpotLabel: string;
  isPostSlipFall: boolean;
  tumblePitch: number;
  tumbleRoll: number;
  tumbleVelX: number;
  tumbleVelZ: number;
  edgePauseTimer: number;
  // Catch flight Bezier
  catchT: number;
  catchDur: number;
  catchStart: THREE.Vector3;
  catchCtrl: THREE.Vector3;
  trailAccum: number;
}

interface DetachedChute {
  node: THREE.Group;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface BurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  age: number;
  maxAge: number;
  size: number;
  phase: number;
}

interface ScheduledDrop {
  time: number;
  kind: AirdropItemKind;
  spawned: boolean;
}

type LandingZoneGroup = 'roof' | 'feature' | 'ground';
type FeatureSubGroup = 'car' | 'porch' | 'street';

interface LandingSpotSpec {
  id: string;
  x: number;
  z: number;
  jitterX: number;
  jitterZ: number;
  zone: LandingZoneGroup;
  subGroup?: FeatureSubGroup;
  label: string;
  /** Tighten wind guidance & final sway damping for narrow iconic props (brick pillars, bench, car, sled, steps) */
  precision?: boolean;
  /** Optional steep/eave-edge spot so at most 1 gift per round may perform a slow snowy slip-tumble */
  edgeShowcase?: boolean;
}

interface ResolvedLandingTarget {
  id: string;
  x: number;
  z: number;
  estY: number;
  zone: LandingZoneGroup;
  label: string;
  precision: boolean;
}

// Curated 1956 exterior landing anchors across 5 hero areas (excludes outdoor spruce, chimney cap, streetlamp top & covered porch interior):
// 1) Main roof slopes, porch long eave & right sunroom roof (~35-40%)
// 2) Vintage burgundy car (roof/hood/trunk), porch lifestyle spots (front steps/sled/beside snowman) & street details (park bench/brick pillar caps/wood shed roof) (~30-35%)
// 3) Front yard snow & driveway (~25-30%)
const AIRDROP_LANDING_SPOTS: ReadonlyArray<LandingSpotSpec> = [
  // --- Roofs, porch eaves & sunroom ---
  { id: 'roof_main_mid_l', x: -0.75, z: 1.65, jitterX: 0.28, jitterZ: 0.34, zone: 'roof', label: '主屋顶' },
  { id: 'roof_main_mid', x: 1.75, z: 1.82, jitterX: 0.24, jitterZ: 0.34, zone: 'roof', label: '主屋顶' },
  { id: 'roof_main_right', x: 4.02, z: 1.72, jitterX: 0.24, jitterZ: 0.32, zone: 'roof', label: '主屋顶' },
  { id: 'roof_main_low_l', x: -0.35, z: 2.92, jitterX: 0.28, jitterZ: 0.2, zone: 'roof', label: '屋顶雪坡' },
  { id: 'roof_main_low_r', x: 1.82, z: 2.92, jitterX: 0.28, jitterZ: 0.2, zone: 'roof', label: '屋顶雪坡' },
  { id: 'eave_porch_left', x: -3.62, z: 4.45, jitterX: 0.34, jitterZ: 0.26, zone: 'roof', label: '门廊屋檐' },
  { id: 'eave_porch_mid_r', x: 0.48, z: 4.48, jitterX: 0.4, jitterZ: 0.26, zone: 'roof', label: '门廊屋檐' },
  { id: 'eave_porch_right', x: 2.65, z: 4.52, jitterX: 0.42, jitterZ: 0.26, zone: 'roof', label: '门廊屋檐' },
  { id: 'eave_porch_far_r', x: 4.02, z: 4.45, jitterX: 0.24, jitterZ: 0.24, zone: 'roof', label: '门廊屋檐' },
  { id: 'roof_sunroom_front', x: 5.55, z: -1.35, jitterX: 0.34, jitterZ: 0.28, zone: 'roof', label: '阳光房顶' },
  { id: 'roof_sunroom_mid', x: 5.65, z: -2.45, jitterX: 0.34, jitterZ: 0.34, zone: 'roof', label: '阳光房顶' },
  { id: 'roof_gable_edge', x: -3.72, z: 2.55, jitterX: 0.16, jitterZ: 0.2, zone: 'roof', label: '屋檐', edgeShowcase: true },
  { id: 'eave_porch_lip', x: 1.48, z: 5.42, jitterX: 0.28, jitterZ: 0.06, zone: 'roof', label: '屋檐', edgeShowcase: true },

  // --- Vintage burgundy car (world coords transformed from pos=(6.85,0.04,6.45), rotY=PI+0.44) ---
  { id: 'car_roof', x: 6.91, z: 6.58, jitterX: 0.1, jitterZ: 0.1, zone: 'feature', subGroup: 'car', label: '车顶', precision: true },
  { id: 'car_hood', x: 6.2, z: 5.07, jitterX: 0.11, jitterZ: 0.11, zone: 'feature', subGroup: 'car', label: '引擎盖', precision: true },
  { id: 'car_trunk', x: 7.6, z: 8.04, jitterX: 0.11, jitterZ: 0.11, zone: 'feature', subGroup: 'car', label: '后备箱', precision: true },

  // --- Porch & yard lifestyle corners (open-sky front steps, wooden sled, beside snowman) ---
  { id: 'porch_steps', x: -1.65, z: 6.32, jitterX: 0.28, jitterZ: 0.12, zone: 'feature', subGroup: 'porch', label: '门廊石阶', precision: true },
  { id: 'prop_sled', x: 0.45, z: 8.65, jitterX: 0.2, jitterZ: 0.1, zone: 'feature', subGroup: 'porch', label: '木雪橇', precision: true },
  { id: 'prop_snowman_side', x: -3.1, z: 7.12, jitterX: 0.18, jitterZ: 0.18, zone: 'feature', subGroup: 'porch', label: '雪人旁' },

  // --- Street & yard details (park bench, brick fence pillar caps, wood shed roof) ---
  { id: 'prop_bench', x: 2.35, z: 11.15, jitterX: 0.2, jitterZ: 0.08, zone: 'feature', subGroup: 'street', label: '公园长椅', precision: true },
  { id: 'prop_pillar_left', x: -3.35, z: 10.1, jitterX: 0.03, jitterZ: 0.03, zone: 'feature', subGroup: 'street', label: '红砖柱顶', precision: true },
  { id: 'prop_pillar_mid', x: -0.95, z: 10.45, jitterX: 0.03, jitterZ: 0.03, zone: 'feature', subGroup: 'street', label: '红砖柱顶', precision: true },
  { id: 'prop_pillar_right', x: 4.5, z: 10.95, jitterX: 0.03, jitterZ: 0.03, zone: 'feature', subGroup: 'street', label: '红砖柱顶', precision: true },
  { id: 'prop_woodshed', x: 8.85, z: -2.15, jitterX: 0.2, jitterZ: 0.2, zone: 'feature', subGroup: 'street', label: '木柴棚顶', precision: true },

  // --- Front yard snow & driveway ---
  { id: 'ground_left_lawn', x: -4.65, z: 8.55, jitterX: 0.5, jitterZ: 0.42, zone: 'ground', label: '前院雪地' },
  { id: 'ground_walkway_left', x: -2.55, z: 8.65, jitterX: 0.36, jitterZ: 0.42, zone: 'ground', label: '前院雪地' },
  { id: 'ground_front_center', x: -0.55, z: 7.65, jitterX: 0.42, jitterZ: 0.42, zone: 'ground', label: '前院雪地' },
  { id: 'ground_right_lawn', x: 2.65, z: 7.75, jitterX: 0.58, jitterZ: 0.5, zone: 'ground', label: '前院雪地' },
  { id: 'ground_porch_front', x: 1.95, z: 6.38, jitterX: 0.48, jitterZ: 0.26, zone: 'ground', label: '前院雪地' },
  { id: 'ground_driveway_top', x: 6.95, z: 2.35, jitterX: 0.6, jitterZ: 0.6, zone: 'ground', label: '车道雪地' },
  { id: 'ground_driveway_mid', x: 4.65, z: 8.95, jitterX: 0.5, jitterZ: 0.46, zone: 'ground', label: '前院雪地' },
  { id: 'ground_driveway_low', x: 7.85, z: 10.15, jitterX: 0.58, jitterZ: 0.42, zone: 'ground', label: '车道雪地' },
];

const BRICK_PILLAR_COORDS: ReadonlyArray<readonly [number, number]> = [
  [-3.35, 10.1],
  [-0.95, 10.45],
  [4.5, 10.95],
];

function shuffleArray<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function createCanopyStripeTexture(
  primary: string,
  secondary: string,
  accent: string,
  withStars: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 12;
  const sw = canvas.width / stripes;

  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
  }

  // Soft vertical warm shading for silk canopy fullness
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, 'rgba(255, 250, 232, 0.28)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(1, 'rgba(24, 14, 10, 0.26)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Scalloped trim border at bottom hem
  ctx.fillStyle = accent;
  ctx.fillRect(0, canvas.height - 14, canvas.width, 14);
  ctx.fillStyle = 'rgba(255, 244, 210, 0.65)';
  ctx.fillRect(0, canvas.height - 16, canvas.width, 2);

  if (withStars) {
    ctx.fillStyle = '#fff5cf';
    for (let i = 0; i < stripes; i += 2) {
      const cx = (i + 0.5) * sw;
      const cy = canvas.height * 0.54;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5 - Math.PI / 2;
        const r = k % 2 === 0 ? 7.5 : 3.2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class SleighAirdropGame {
  private static readonly AIRDROP_LANDING_OPTS: LandingPoseOptions = {
    minNormalY: 0.59,
    footprintScale: 0.78,
    overhangThreshold: 5,
    overhangDrop: -0.38,
    allowNarrowSupport: true,
  };

  readonly group = new THREE.Group();

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private glowSprite: THREE.Texture;
  private santaSleigh: SantaSleighEffect;
  private audio: ChristmasAudioEngine;
  private surfaceCollider: ExteriorSurfaceCollider;
  private callbacks: SleighAirdropCallbacks;

  private phase: 'idle' | 'playing' | 'draining' = 'idle';
  private roundDuration = 17.5;
  private roundElapsed = 0;
  private drainElapsed = 0;
  private nextDropId = 1;
  private schedule: ScheduledDrop[] = [];
  private roundTargetPool: ResolvedLandingTarget[] = [];
  private activeDrops: DropUnit[] = [];
  private detachedChutes: DetachedChute[] = [];

  // Score & combo stats
  private giftsCaught = 0;
  private goldenCaught = 0;
  private snowballsHit = 0;
  private totalSpawned = 0;
  private combo = 0;
  private maxCombo = 0;
  private score = 0;
  private comboDecayTimer = 0;

  // Shared 3D assets (disposed cleanly on teardown)
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private sharedTextures: THREE.Texture[] = [];
  private giftBoxGeo!: THREE.BoxGeometry;
  private giftLidGeo!: THREE.BoxGeometry;
  private ribbonHGeo!: THREE.BoxGeometry;
  private ribbonVGeo!: THREE.BoxGeometry;
  private bowLoopGeo!: THREE.TorusGeometry;
  private canopyGeo!: THREE.SphereGeometry;
  private canopyRimGeo!: THREE.TorusGeometry;
  private canopyKnobGeo!: THREE.SphereGeometry;
  private cordLinesGeo!: THREE.BufferGeometry;
  private starCrownGeo!: THREE.OctahedronGeometry;
  private snowBallGeo!: THREE.SphereGeometry;
  private coalEyeGeo!: THREE.SphereGeometry;
  private carrotGeo!: THREE.ConeGeometry;
  private miniHatConeGeo!: THREE.ConeGeometry;
  private miniHatRimGeo!: THREE.TorusGeometry;
  private miniHatPomGeo!: THREE.SphereGeometry;

  private giftPalettes: Array<{ box: THREE.MeshStandardMaterial; ribbon: THREE.MeshStandardMaterial }> = [];
  private goldenBoxMat!: THREE.MeshStandardMaterial;
  private goldenRibbonMat!: THREE.MeshStandardMaterial;
  private goldenStarMat!: THREE.MeshStandardMaterial;
  private snowBodyMat!: THREE.MeshStandardMaterial;
  private coalMat!: THREE.MeshStandardMaterial;
  private carrotMat!: THREE.MeshStandardMaterial;
  private hatRedMat!: THREE.MeshStandardMaterial;
  private hatFurMat!: THREE.MeshStandardMaterial;
  private canopyGiftMat!: THREE.MeshStandardMaterial;
  private canopyGoldMat!: THREE.MeshStandardMaterial;
  private canopySnowMat!: THREE.MeshStandardMaterial;
  private goldMetalMat!: THREE.MeshStandardMaterial;
  private cordMat!: THREE.LineBasicMaterial;
  private snowCordMat!: THREE.LineBasicMaterial;

  // High-detail Blender 5.3 GLB templates (airdrop_gifts_pack.glb, hot-swapped when loaded)
  private glbPackReady = false;
  private glbGiftVariants: Array<{
    node: THREE.Object3D;
    halfW: number;
    bottomOffset: number;
    chuteAttachY: number;
  }> = [];
  private glbGoldenTemplate: THREE.Object3D | null = null;
  private glbSnowballTemplate: THREE.Object3D | null = null;
  private glbChutes: Record<AirdropItemKind, THREE.Object3D | null> = {
    gift: null,
    golden: null,
    snowball: null,
  };
  private giftVariantCursor = 0;

  // Shared burst & stardust trail GPU particle pool
  private readonly maxParticles = 340;
  private particles: BurstParticle[] = [];
  private pPositions: Float32Array;
  private pColors: Float32Array;
  private pMeta: Float32Array; // x: size, y: alpha, z: phase
  private pGeo: THREE.BufferGeometry;
  private pMat: THREE.ShaderMaterial;

  // Scratch vectors to avoid per-frame allocations
  private projVec = new THREE.Vector3();
  private originCache = new THREE.Vector3();
  private walletTargetWorld = new THREE.Vector3();
  private scratchQuat = new THREE.Quaternion();
  private scratchQuat2 = new THREE.Quaternion();
  private scratchEuler = new THREE.Euler();
  private scratchVec = new THREE.Vector3();
  private scratchAxis = new THREE.Vector3();
  private pointerDownPos = { x: 0, y: 0 };

  // Lightweight HUD overlays (floating popups + 1956 report card; top banner bar removed per user request)
  private fxLayerEl: HTMLDivElement;
  private reportBackdropEl: HTMLDivElement;
  private reportOpen = false;
  private lastScreenBurstStamp = 0;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    glowSprite: THREE.Texture,
    santaSleigh: SantaSleighEffect,
    audio: ChristmasAudioEngine,
    surfaceCollider: ExteriorSurfaceCollider,
    callbacks: SleighAirdropCallbacks,
    assetLoader?: AssetLoader
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.glowSprite = glowSprite;
    this.santaSleigh = santaSleigh;
    this.audio = audio;
    this.surfaceCollider = surfaceCollider;
    this.callbacks = callbacks;

    this.group.name = 'sleigh_airdrop_game_group';
    this.initSharedAssets();
    if (assetLoader) {
      void this.preloadHighDetailPack(assetLoader);
    }

    // Burst & trail particle pool
    this.pPositions = new Float32Array(this.maxParticles * 3);
    this.pColors = new Float32Array(this.maxParticles * 3);
    this.pMeta = new Float32Array(this.maxParticles * 3);
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPositions, 3));
    this.pGeo.setAttribute('aColor', new THREE.BufferAttribute(this.pColors, 3));
    this.pGeo.setAttribute('aMeta', new THREE.BufferAttribute(this.pMeta, 3));

    this.pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec3 aMeta;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vColor = aColor;
          vAlpha = aMeta.y;
          vPhase = aMeta.z;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.8, -mv.z);
          gl_PointSize = clamp(aMeta.x * 210.0 * uPixelRatio / dist, 1.5, 48.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = (gl_PointCoord - 0.5) * 2.0;
          float d = length(p);
          if (d > 1.0) discard;
          float core = smoothstep(0.65, 0.0, d);
          float crossStar = exp(-abs(p.x) * 6.8) * exp(-abs(p.y) * 2.0)
                          + exp(-abs(p.y) * 6.8) * exp(-abs(p.x) * 2.0);
          float glow = clamp(core * 0.92 + crossStar * 0.65, 0.0, 1.35);
          vec3 col = mix(vColor, vec3(1.0, 0.98, 0.9), core * 0.42 + vPhase * 0.12);
          gl_FragColor = vec4(col * 1.25, glow * vAlpha);
        }
      `,
    });

    const pts = new THREE.Points(this.pGeo, this.pMat);
    pts.frustumCulled = false;
    pts.renderOrder = 8;
    this.group.add(pts);

    // Build DOM overlays (keep floating catch popups & 1956 report card; no top status banner)
    this.fxLayerEl = document.createElement('div');
    this.fxLayerEl.className = 'airdrop-fx-layer';
    document.body.appendChild(this.fxLayerEl);

    this.reportBackdropEl = document.createElement('div');
    this.reportBackdropEl.className = 'airdrop-report-backdrop';
    this.reportBackdropEl.addEventListener('click', (e) => {
      if (e.target === this.reportBackdropEl) {
        this.closeReport();
      }
    });
    document.body.appendChild(this.reportBackdropEl);

    // Input listeners (non-blocking, coexists peacefully with OrbitControls)
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  private initSharedAssets(): void {
    // Box & ribbon geometries
    this.giftBoxGeo = this.trackGeo(new THREE.BoxGeometry(0.54, 0.44, 0.54));
    this.giftLidGeo = this.trackGeo(new THREE.BoxGeometry(0.58, 0.11, 0.58));
    this.ribbonHGeo = this.trackGeo(new THREE.BoxGeometry(0.60, 0.50, 0.10));
    this.ribbonVGeo = this.trackGeo(new THREE.BoxGeometry(0.10, 0.50, 0.60));
    this.bowLoopGeo = this.trackGeo(new THREE.TorusGeometry(0.105, 0.026, 7, 14));

    // Parachute canopy & cords
    this.canopyGeo = this.trackGeo(new THREE.SphereGeometry(0.64, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
    this.canopyRimGeo = this.trackGeo(new THREE.TorusGeometry(0.625, 0.022, 6, 22));
    this.canopyKnobGeo = this.trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
    this.starCrownGeo = this.trackGeo(new THREE.OctahedronGeometry(0.145, 0));

    // 4 parachute cords connecting box top corners (y = 0.24) up to canopy rim (y = 1.08)
    const cordVerts = new Float32Array([
      -0.21, 0.24, -0.21, -0.43, 1.08, -0.43,
      0.21, 0.24, -0.21, 0.43, 1.08, -0.43,
      0.21, 0.24, 0.21, 0.43, 1.08, 0.43,
      -0.21, 0.24, 0.21, -0.43, 1.08, 0.43,
    ]);
    this.cordLinesGeo = this.trackGeo(new THREE.BufferGeometry());
    this.cordLinesGeo.setAttribute('position', new THREE.BufferAttribute(cordVerts, 3));

    // Playful snowball geometries
    this.snowBallGeo = this.trackGeo(new THREE.SphereGeometry(0.31, 16, 14));
    this.coalEyeGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
    this.carrotGeo = this.trackGeo(new THREE.ConeGeometry(0.036, 0.16, 8));
    this.miniHatConeGeo = this.trackGeo(new THREE.ConeGeometry(0.19, 0.34, 12));
    this.miniHatRimGeo = this.trackGeo(new THREE.TorusGeometry(0.185, 0.042, 7, 14));
    this.miniHatPomGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 8, 8));

    // Materials (1956 warm vintage velvet/brass palette, strictly below exterior bloom threshold 1.08)
    this.goldMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f2ca70',
        emissive: '#a87620',
        emissiveIntensity: 0.55,
        metalness: 0.82,
        roughness: 0.24,
      })
    );

    const crimsonRibbon = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#a81e28',
        emissive: '#580b12',
        emissiveIntensity: 0.42,
        roughness: 0.38,
        metalness: 0.12,
      })
    );
    const champagneRibbon = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#efd18a',
        emissive: '#946c26',
        emissiveIntensity: 0.48,
        roughness: 0.3,
        metalness: 0.56,
      })
    );

    this.giftPalettes = [
      {
        box: this.trackMat(
          new THREE.MeshStandardMaterial({
            color: '#9e1f2a',
            emissive: '#4d0d14',
            emissiveIntensity: 0.55,
            roughness: 0.46,
            metalness: 0.08,
          })
        ),
        ribbon: champagneRibbon,
      },
      {
        box: this.trackMat(
          new THREE.MeshStandardMaterial({
            color: '#205b3c',
            emissive: '#0e2f1e',
            emissiveIntensity: 0.52,
            roughness: 0.5,
            metalness: 0.08,
          })
        ),
        ribbon: champagneRibbon,
      },
      {
        box: this.trackMat(
          new THREE.MeshStandardMaterial({
            color: '#e8d8ba',
            emissive: '#6e5c3e',
            emissiveIntensity: 0.48,
            roughness: 0.56,
            metalness: 0.05,
          })
        ),
        ribbon: crimsonRibbon,
      },
    ];

    this.goldenBoxMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f5cb68',
        emissive: '#d6972b',
        emissiveIntensity: 0.88,
        metalness: 0.78,
        roughness: 0.2,
      })
    );
    this.goldenRibbonMat = crimsonRibbon;
    this.goldenStarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff1b8',
        emissive: '#ffcf66',
        emissiveIntensity: 0.96,
        metalness: 0.65,
        roughness: 0.16,
      })
    );

    this.snowBodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#eaf4ff',
        emissive: '#54739a',
        emissiveIntensity: 0.46,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    this.coalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.75 })
    );
    this.carrotMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#eb6e24',
        emissive: '#7a2d08',
        emissiveIntensity: 0.42,
        roughness: 0.65,
      })
    );
    this.hatRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b4222c',
        emissive: '#590c12',
        emissiveIntensity: 0.45,
        roughness: 0.68,
      })
    );
    this.hatFurMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f7f3ea',
        emissive: '#706858',
        emissiveIntensity: 0.35,
        roughness: 0.88,
      })
    );

    const giftCanopyTex = createCanopyStripeTexture('#a42430', '#f3e3c2', '#dfb458', false);
    const goldCanopyTex = createCanopyStripeTexture('#e5b44e', '#fff2cb', '#9f222c', true);
    const snowCanopyTex = createCanopyStripeTexture('#78a6d8', '#eef6ff', '#c8e2ff', false);
    this.sharedTextures.push(giftCanopyTex, goldCanopyTex, snowCanopyTex);

    this.canopyGiftMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: giftCanopyTex,
        emissive: '#ffcf86',
        emissiveMap: giftCanopyTex,
        emissiveIntensity: 0.56,
        roughness: 0.58,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
      })
    );
    this.canopyGoldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: goldCanopyTex,
        emissive: '#ffda7a',
        emissiveMap: goldCanopyTex,
        emissiveIntensity: 0.76,
        roughness: 0.42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
      })
    );
    this.canopySnowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: snowCanopyTex,
        emissive: '#9ecbff',
        emissiveMap: snowCanopyTex,
        emissiveIntensity: 0.52,
        roughness: 0.65,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );

    this.cordMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#f2d38a', transparent: true, opacity: 0.82 })
    );
    this.snowCordMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: '#c4e0ff', transparent: true, opacity: 0.78 })
    );
  }

  /** Asynchronously loads the Blender 5.3 high-detail airdrop GLB pack and caches named templates */
  private async preloadHighDetailPack(assetLoader: AssetLoader): Promise<void> {
    const root = await assetLoader.loadModel('/assets/models/airdrop_gifts_pack.glb', {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.28,
    });
    if (!root) return;

    const extractNode = (name: string, castShadow: boolean, doubleSide = false): THREE.Object3D | null => {
      const found = root.getObjectByName(name);
      if (!found) return null;
      found.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = castShadow;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (!m) continue;
            if (doubleSide) {
              m.side = THREE.DoubleSide;
            }
            if ('envMapIntensity' in m) {
              (m as THREE.MeshStandardMaterial).envMapIntensity = 1.28;
            }
          }
        }
      });
      return found;
    };

    // Exact measured extents from Blender [GATE 1/2] roundtrip (all origins at minY = 0.000m)
    const giftSpecs: Array<{ name: string; halfW: number; bottomOffset: number; chuteAttachY: number }> = [
      { name: 'Airdrop_Gift_Burgundy', halfW: 0.285, bottomOffset: 0.245, chuteAttachY: 0.220 },
      { name: 'Airdrop_Gift_Tartan',   halfW: 0.305, bottomOffset: 0.205, chuteAttachY: 0.170 },
      { name: 'Airdrop_Gift_Hatbox',   halfW: 0.275, bottomOffset: 0.235, chuteAttachY: 0.215 },
      { name: 'Airdrop_Gift_Artisan',  halfW: 0.275, bottomOffset: 0.230, chuteAttachY: 0.210 },
    ];
    this.glbGiftVariants = [];
    for (const sp of giftSpecs) {
      const node = extractNode(sp.name, true, false);
      if (node) {
        this.glbGiftVariants.push({
          node,
          halfW: sp.halfW,
          bottomOffset: sp.bottomOffset,
          chuteAttachY: sp.chuteAttachY,
        });
      }
    }

    this.glbGoldenTemplate = extractNode('Airdrop_Gift_Golden', true, false);
    this.glbSnowballTemplate = extractNode('Airdrop_Snowball', true, false);
    this.glbChutes.gift = extractNode('Airdrop_Chute_Gift', false, true);
    this.glbChutes.golden = extractNode('Airdrop_Chute_Golden', false, true);
    this.glbChutes.snowball = extractNode('Airdrop_Chute_Snowball', false, true);

    if (this.glbGiftVariants.length > 0 && this.glbGoldenTemplate && this.glbSnowballTemplate) {
      this.glbPackReady = true;
    }
  }

  private buildSchedule(): ScheduledDrop[] {
    // 18 lively drops over 17.5s (12 gifts + 4 golden double-star boxes + 2 cheeky snowballs):
    // Denser festive snowfall while keeping generous breathing room to catch or watch gifts nestle onto eaves & yard!
    const timeline: Array<[number, AirdropItemKind]> = [
      [0.85, 'gift'],
      [1.75, 'gift'],
      [2.65, 'gift'],
      [3.55, 'golden'],
      [4.45, 'gift'],
      [5.3, 'gift'],
      [6.2, 'snowball'],
      [7.1, 'gift'],
      [8.0, 'golden'],
      [8.9, 'gift'],
      [9.8, 'gift'],
      [10.65, 'snowball'],
      [11.55, 'gift'],
      [12.4, 'golden'],
      [13.25, 'gift'],
      [14.05, 'gift'],
      [14.85, 'gift'],
      [15.65, 'golden'],
    ];
    return timeline.map(([time, kind]) => ({ time, kind, spawned: false }));
  }

  private resolveLandingSpotCandidate(spec: LandingSpotSpec): ResolvedLandingTarget {
    let tx = spec.x + (Math.random() * 2 - 1) * spec.jitterX;
    let tz = spec.z + (Math.random() * 2 - 1) * spec.jitterZ;
    let hit = this.surfaceCollider.sampleDownward(tx, 12.0, tz, 15.0);

    // For normal stable anchors, fall back to exact anchor center if jitter grazed a steep dormer cheek or edge
    if (!spec.edgeShowcase && (!hit || hit.normal.y < 0.61)) {
      tx = spec.x;
      tz = spec.z;
      hit = this.surfaceCollider.sampleDownward(tx, 12.0, tz, 15.0);
    }

    return {
      id: spec.id,
      x: tx,
      z: tz,
      estY: hit ? hit.point.y : 0.06,
      zone: spec.zone,
      label: spec.label,
      precision: Boolean(spec.precision),
    };
  }

  private buildRoundTargetPool(): ResolvedLandingTarget[] {
    // Balanced 16-gift composition across all 5 hero zones:
    // - 6 roof/eave/sunroom spots (~37.5%, with at most 1 steep/eave-lip slip showcase)
    // - 6 feature spots (~37.5%: vintage car + porch steps/sled/snowman + bench/brick pillars/wood shed)
    // - 4 front yard & driveway snow spots (25%; plus 2 snowballs drift to yard snow)
    const chosenSpecs: LandingSpotSpec[] = [];

    const mainRoofs = shuffleArray(
      AIRDROP_LANDING_SPOTS.filter((s) => s.zone === 'roof' && !s.edgeShowcase && s.id.startsWith('roof_main_'))
    );
    const porchEaves = shuffleArray(
      AIRDROP_LANDING_SPOTS.filter((s) => s.zone === 'roof' && !s.edgeShowcase && s.id.startsWith('eave_porch_'))
    );
    const sunRoofs = shuffleArray(
      AIRDROP_LANDING_SPOTS.filter((s) => s.zone === 'roof' && !s.edgeShowcase && s.id.startsWith('roof_sunroom_'))
    );
    const edgeShowcases = shuffleArray(AIRDROP_LANDING_SPOTS.filter((s) => s.edgeShowcase));

    // Guarantee rich variety across main roof, porch eaves & sunroom each round
    chosenSpecs.push(...mainRoofs.slice(0, 2));
    chosenSpecs.push(...porchEaves.slice(0, 2));
    if (sunRoofs.length > 0) chosenSpecs.push(sunRoofs[0]);
    if (edgeShowcases.length > 0 && Math.random() < 0.65) {
      chosenSpecs.push(edgeShowcases[0]);
    } else {
      const restRoofs = shuffleArray([...mainRoofs.slice(2), ...porchEaves.slice(2), ...sunRoofs.slice(1)]);
      if (restRoofs.length > 0) chosenSpecs.push(restRoofs[0]);
    }

    // Feature spots: ensure vintage car, porch lifestyle corner & street details all shine each round
    const carSpots = shuffleArray(AIRDROP_LANDING_SPOTS.filter((s) => s.subGroup === 'car'));
    const porchSpots = shuffleArray(AIRDROP_LANDING_SPOTS.filter((s) => s.subGroup === 'porch'));
    const streetSpots = shuffleArray(AIRDROP_LANDING_SPOTS.filter((s) => s.subGroup === 'street'));
    chosenSpecs.push(...carSpots.slice(0, 2));
    chosenSpecs.push(...porchSpots.slice(0, 2));
    chosenSpecs.push(...streetSpots.slice(0, 2));

    // Classic front yard & driveway snow spots
    const groundSpots = shuffleArray(AIRDROP_LANDING_SPOTS.filter((s) => s.zone === 'ground'));
    chosenSpecs.push(...groundSpots.slice(0, 4));

    return chosenSpecs.map((spec) => this.resolveLandingSpotCandidate(spec));
  }

  private pickTargetForDrop(kind: AirdropItemKind, origin: THREE.Vector3): ResolvedLandingTarget {
    if (kind === 'snowball' || this.roundTargetPool.length === 0) {
      const grounds = AIRDROP_LANDING_SPOTS.filter((s) => s.zone === 'ground');
      let best = grounds[0];
      let bestScore = Infinity;
      for (const sp of grounds) {
        const score = Math.hypot(sp.x - origin.x, sp.z - origin.z) + Math.random() * 2.8;
        if (score < bestScore) {
          bestScore = score;
          best = sp;
        }
      }
      return this.resolveLandingSpotCandidate(best);
    }

    // Choose among the nearest available targets to the sleigh's current position so wind drift feels organic & breezy
    const scored = this.roundTargetPool.map((target, index) => {
      const dist = Math.hypot(target.x - origin.x, target.z - origin.z);
      const goldBonus = kind === 'golden' && target.zone !== 'ground' ? -2.2 : 0;
      return { index, score: dist + goldBonus + Math.random() * 1.4 };
    });
    scored.sort((a, b) => a.score - b.score);
    const pickRank = Math.min(scored.length - 1, Math.floor(Math.random() * Math.min(2, scored.length)));
    const pickedIdx = scored[pickRank].index;
    const [picked] = this.roundTargetPool.splice(pickedIdx, 1);
    return picked;
  }

  private resolveSpotLabel(unit: DropUnit): string {
    if (
      unit.targetPos &&
      unit.targetLabel &&
      Math.hypot(unit.pos.x - unit.targetPos.x, unit.pos.z - unit.targetPos.y) <= 1.25 &&
      Math.abs(unit.pos.y - unit.targetEstY) < 1.35
    ) {
      return unit.targetLabel;
    }

    const { x, y, z } = unit.pos;
    if (unit.landedTag === 'car') {
      if (z < 5.7) return '引擎盖';
      if (z > 7.3) return '后备箱';
      return '车顶';
    }
    if (unit.landedTag === 'house') {
      if (x > 4.4 && z < -0.3 && y < 4.5) return '阳光房顶';
      if (y < 1.2 && z > 5.3) return '门廊石阶';
      if (y < 4.8 && z > 3.0) return '门廊屋檐';
      return '主屋顶';
    }
    if (unit.landedTag === 'props') {
      if (Math.hypot(x - 0.45, z - 8.65) < 1.45) return '木雪橇';
      if (Math.hypot(x + 4.05, z - 6.75) < 1.9) return '雪人旁';
      return '庭院';
    }
    // Props mounted inside neighborhood.group carry tag === 'ground'
    if (y > 0.75 && Math.hypot(x - 8.85, z + 2.15) < 1.85) return '木柴棚顶';
    if (y > 0.75) {
      for (const [px, pz] of BRICK_PILLAR_COORDS) {
        if (Math.hypot(x - px, z - pz) < 0.7) return '红砖柱顶';
      }
    }
    if (y > 0.22 && Math.hypot(x - 2.35, z - 11.15) < 1.5) return '公园长椅';
    if (x > 4.6 && z > 0.5) return '车道雪地';
    return '前院雪地';
  }

  private createDropMesh(kind: AirdropItemKind): {
    root: THREE.Group;
    boxNode: THREE.Group;
    chuteNode: THREE.Group;
    halo: THREE.Sprite;
    starCrown?: THREE.Object3D;
    starCrownBaseY: number;
    chuteBaseScale: number;
    chuteAttachY: number;
    halfW: number;
    bottomOffset: number;
  } {
    const root = new THREE.Group();
    const boxNode = new THREE.Group();
    const chuteNode = new THREE.Group();
    let starCrown: THREE.Object3D | undefined;
    let starCrownBaseY = 0.49;
    let chuteBaseScale = 1.0;
    let resolvedChuteAttachY = 0;
    let halfW = kind === 'golden' ? 0.35 : kind === 'snowball' ? 0.28 : 0.3;
    let bottomOffset = kind === 'golden' ? 0.295 : kind === 'snowball' ? 0.31 : 0.255;
    let usedGlb = false;

    if (this.glbPackReady) {
      let bodyClone: THREE.Object3D | null = null;
      let chuteAttachY = 0.22;

      if (kind === 'golden' && this.glbGoldenTemplate) {
        bodyClone = this.glbGoldenTemplate.clone(true);
        halfW = 0.315;
        bottomOffset = 0.27;
        chuteAttachY = 0.245;
        const crown = bodyClone.getObjectByName('Golden_Star_Crown');
        if (crown) {
          starCrown = crown;
          starCrownBaseY = crown.position.y;
        }
      } else if (kind === 'snowball' && this.glbSnowballTemplate) {
        bodyClone = this.glbSnowballTemplate.clone(true);
        halfW = 0.295;
        bottomOffset = 0.285;
        chuteAttachY = 0.265;
      } else if (kind === 'gift' && this.glbGiftVariants.length > 0) {
        const spec = this.glbGiftVariants[this.giftVariantCursor % this.glbGiftVariants.length];
        this.giftVariantCursor++;
        bodyClone = spec.node.clone(true);
        halfW = spec.halfW;
        bottomOffset = spec.bottomOffset;
        chuteAttachY = spec.chuteAttachY;
      }

      if (bodyClone) {
        // Every GLB template has its origin precisely at bottom-center (minY = 0);
        // shift down by -bottomOffset so boxNode local Y = -bottomOffset rests flush on any roof/snow surface!
        bodyClone.position.set(0, -bottomOffset, 0);
        bodyClone.rotation.set(0, 0, 0);
        bodyClone.scale.set(1, 1, 1);
        boxNode.add(bodyClone);
        usedGlb = true;

        const chuteTpl = this.glbChutes[kind];
        if (chuteTpl) {
          const chuteClone = chuteTpl.clone(true);
          chuteClone.position.set(0, 0, 0);
          chuteClone.rotation.set(0, 0, 0);
          chuteClone.scale.set(1, 1, 1);
          chuteNode.position.set(0, chuteAttachY, 0);
          chuteNode.add(chuteClone);
          chuteBaseScale = 1.0;
          resolvedChuteAttachY = chuteAttachY;
        }
      }
    }

    if (!usedGlb) {
      if (kind === 'snowball') {
        const body = new THREE.Mesh(this.snowBallGeo, this.snowBodyMat);
        boxNode.add(body);

        // Cute coal eyes + carrot nose
        for (const sx of [-0.1, 0.1]) {
          const eye = new THREE.Mesh(this.coalEyeGeo, this.coalMat);
          eye.position.set(sx, 0.06, 0.27);
          boxNode.add(eye);
        }
        const nose = new THREE.Mesh(this.carrotGeo, this.carrotMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, -0.01, 0.34);
        boxNode.add(nose);

        // Cheeky tilted Santa hat
        const hatGroup = new THREE.Group();
        hatGroup.position.set(0.05, 0.25, 0);
        hatGroup.rotation.z = -0.26;
        const rim = new THREE.Mesh(this.miniHatRimGeo, this.hatFurMat);
        rim.rotation.x = Math.PI / 2;
        const cone = new THREE.Mesh(this.miniHatConeGeo, this.hatRedMat);
        cone.position.y = 0.17;
        const pom = new THREE.Mesh(this.miniHatPomGeo, this.hatFurMat);
        pom.position.set(0.04, 0.35, 0);
        hatGroup.add(rim, cone, pom);
        boxNode.add(hatGroup);
      } else {
        const isGold = kind === 'golden';
        const pal = isGold
          ? { box: this.goldenBoxMat, ribbon: this.goldenRibbonMat }
          : this.giftPalettes[this.nextDropId % this.giftPalettes.length];

        const box = new THREE.Mesh(this.giftBoxGeo, pal.box);
        const lid = new THREE.Mesh(this.giftLidGeo, pal.box);
        lid.position.y = 0.21;
        const rH = new THREE.Mesh(this.ribbonHGeo, pal.ribbon);
        const rV = new THREE.Mesh(this.ribbonVGeo, pal.ribbon);
        boxNode.add(box, lid, rH, rV);

        for (const ang of [-0.45, 0.45]) {
          const loop = new THREE.Mesh(this.bowLoopGeo, pal.ribbon);
          loop.position.set(ang * 0.22, 0.31, 0);
          loop.rotation.set(0.32, ang * 0.7, ang);
          boxNode.add(loop);
        }

        if (isGold) {
          boxNode.scale.setScalar(1.16);
          const star = new THREE.Mesh(this.starCrownGeo, this.goldenStarMat);
          star.position.y = 0.49;
          star.scale.set(1.0, 1.28, 0.55);
          boxNode.add(star);
          starCrown = star;
          starCrownBaseY = 0.49;
        }
      }

      // Procedural parachute fallback
      const canopyMat =
        kind === 'golden'
          ? this.canopyGoldMat
          : kind === 'snowball'
          ? this.canopySnowMat
          : this.canopyGiftMat;
      const canopy = new THREE.Mesh(this.canopyGeo, canopyMat);
      canopy.position.y = 1.04;
      const rim = new THREE.Mesh(this.canopyRimGeo, this.goldMetalMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.08;
      const knob = new THREE.Mesh(this.canopyKnobGeo, this.goldMetalMat);
      knob.position.y = 1.69;
      const cords = new THREE.LineSegments(
        this.cordLinesGeo,
        kind === 'snowball' ? this.snowCordMat : this.cordMat
      );
      chuteNode.add(canopy, rim, knob, cords);
      if (kind === 'snowball') {
        chuteNode.scale.setScalar(0.86);
        chuteBaseScale = 0.86;
      }
    }

    // Warm/icy soft halo sprite so every airborne package reads crisply against the night sky
    const haloColor = kind === 'golden' ? '#ffd966' : kind === 'snowball' ? '#8ed0ff' : '#ffb868';
    const haloMat = new THREE.SpriteMaterial({
      map: this.glowSprite,
      color: haloColor,
      transparent: true,
      opacity: kind === 'golden' ? 0.54 : 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.userData.ignoreAO = true;
    const haloScale = kind === 'golden' ? 2.25 : kind === 'snowball' ? 1.55 : 1.75;
    halo.scale.set(haloScale, haloScale, 1);
    halo.position.y = 0.32;

    root.add(boxNode, chuteNode, halo);
    return {
      root,
      boxNode,
      chuteNode,
      halo,
      starCrown,
      starCrownBaseY,
      chuteBaseScale,
      chuteAttachY: resolvedChuteAttachY,
      halfW,
      bottomOffset,
    };
  }

  private spawnDrop(kind: AirdropItemKind): void {
    // Re-index on the very first drop (or if late async GLBs hadn't populated yet)
    if (this.totalSpawned === 0 || this.surfaceCollider.getEntryCount() === 0) {
      this.surfaceCollider.refresh();
    }
    const origin = this.santaSleigh.getDropOriginWorldPosition(this.originCache);
    const {
      root,
      boxNode,
      chuteNode,
      halo,
      starCrown,
      starCrownBaseY,
      chuteBaseScale,
      chuteAttachY,
      halfW,
      bottomOffset,
    } = this.createDropMesh(kind);

    // Assign a curated non-overlapping exterior anchor and launch with a gentle breezy arc toward it
    const target = this.pickTargetForDrop(kind, origin);
    const startPos = origin
      .clone()
      .add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.15, (Math.random() - 0.5) * 0.32));

    const toTx = target.x - startPos.x;
    const toTz = target.z - startPos.z;
    const toDist = Math.hypot(toTx, toTz);
    const initHorizSpd = Math.min(1.25, toDist * 0.22);
    const initVx = toDist > 0.05 ? (toTx / toDist) * initHorizSpd : (Math.random() - 0.5) * 0.45;
    const initVz = toDist > 0.05 ? (toTz / toDist) * initHorizSpd : (Math.random() - 0.5) * 0.45;

    const unit: DropUnit = {
      id: this.nextDropId++,
      kind,
      state: 'falling',
      root,
      boxNode,
      chuteNode,
      chuteDetached: false,
      halo,
      starCrown,
      starCrownBaseY,
      chuteBaseScale,
      chuteAttachY,
      pos: startPos,
      prevPos: startPos.clone(),
      vel: new THREE.Vector3(initVx, 1.15 + Math.random() * 0.4, initVz),
      age: 0,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: kind === 'golden' ? 0.72 : 0.56 + Math.random() * 0.34,
      swayFreq: 1.65 + Math.random() * 0.6,
      swayDamp: 1.0,
      lastSwayVelX: 0,
      spinSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.1 + Math.random() * 0.95),
      fallSpeed: kind === 'golden' ? 1.24 : kind === 'snowball' ? 1.62 : 1.36 + Math.random() * 0.22,
      halfW,
      bottomOffset,
      landedTimer: 0,
      landedTag: 'ground',
      surfaceNormal: new THREE.Vector3(0, 1, 0),
      surfaceQuat: new THREE.Quaternion(),
      slideVel: new THREE.Vector3(),
      settled: false,
      deflectCooldown: 0,
      landImpact: 0.35,
      landRockDirX: 0,
      landRockDirZ: 1,
      settleOffset: new THREE.Vector3(),
      slopeSlideTime: 0,
      slideTrailAccum: 0,
      targetPos: new THREE.Vector2(target.x, target.z),
      targetEstY: target.estY,
      targetLabel: target.label,
      targetPrecision: target.precision,
      resolvedSpotLabel: target.label,
      isPostSlipFall: false,
      tumblePitch: 0,
      tumbleRoll: 0,
      tumbleVelX: 0,
      tumbleVelZ: 0,
      edgePauseTimer: 0,
      catchT: 0,
      catchDur: 0.62,
      catchStart: new THREE.Vector3(),
      catchCtrl: new THREE.Vector3(),
      trailAccum: 0,
    };

    chuteNode.scale.setScalar(0.08);
    root.position.copy(unit.pos);
    this.group.add(root);
    this.activeDrops.push(unit);
    this.totalSpawned++;

    // Little sparkle puff at Santa's gift sack!
    this.spawnBurst(unit.pos, kind === 'golden' ? '#ffe07a' : kind === 'snowball' ? '#b8e2ff' : '#ffc978', 8, 1.8);
    this.audio.playParachutePop();
  }

  private spawnBurst(origin: THREE.Vector3, hexColor: string, count: number, speedScale = 3.2): void {
    const col = new THREE.Color(hexColor);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (0.45 + Math.random() * 0.95) * speedScale;
      this.particles.push({
        pos: origin.clone(),
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd * 0.85 + 0.7,
          Math.sin(phi) * Math.sin(theta) * spd
        ),
        color: col.clone().offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.12),
        age: 0,
        maxAge: 0.55 + Math.random() * 0.45,
        size: 0.85 + Math.random() * 1.25,
        phase: Math.random(),
      });
    }
  }

  private spawnTrailSpark(origin: THREE.Vector3, isGolden: boolean): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push({
      pos: origin.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.2,
          (Math.random() - 0.5) * 0.2,
          (Math.random() - 0.5) * 0.2
        )
      ),
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 0.6
      ),
      color: new THREE.Color(isGolden ? '#ffe680' : '#ffcf76'),
      age: 0,
      maxAge: 0.36 + Math.random() * 0.2,
      size: isGolden ? 1.45 : 1.05,
      phase: Math.random(),
    });
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean; depth: number } {
    this.projVec.copy(worldPos).project(this.camera);
    const rect = this.domElement.getBoundingClientRect();
    const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
    const x = rect.left + (this.projVec.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-this.projVec.y * 0.5 + 0.5) * rect.height;
    return { x, y, visible, depth: worldPos.distanceTo(this.camera.position) };
  }

  private computeWalletTargetWorld(out: THREE.Vector3): THREE.Vector3 {
    // Unproject screen top-left (near #btn-wish-wallet pill) into 3D space 4.2m in front of camera
    const ndc = new THREE.Vector3(-0.62, 0.78, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    return out.copy(this.camera.position).addScaledVector(dir, 4.4);
  }

  private spawnFloatingPopup(screenX: number, screenY: number, text: string, variant: 'gift' | 'golden' | 'combo' | 'snow'): void {
    const el = document.createElement('div');
    el.className = `airdrop-float-pop ${variant}`;
    el.textContent = text;
    el.style.left = `${Math.round(screenX)}px`;
    el.style.top = `${Math.round(screenY)}px`;
    this.fxLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 980);
  }

  private spawnSnowSplashMark(screenX: number, screenY: number): void {
    const el = document.createElement('div');
    el.className = 'airdrop-snow-splat';
    el.style.left = `${Math.round(screenX)}px`;
    el.style.top = `${Math.round(screenY)}px`;
    this.fxLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1050);
  }

  private detachChute(
    unit: DropUnit,
    driftSpeed = 1.25,
    outwardDir?: THREE.Vector3,
    minWorldY?: number
  ): void {
    if (unit.chuteDetached) return;
    unit.chuteDetached = true;
    unit.root.updateMatrixWorld(true);
    unit.chuteNode.getWorldPosition(this.scratchVec);
    unit.chuteNode.getWorldQuaternion(this.scratchQuat);
    unit.root.remove(unit.chuteNode);
    unit.chuteNode.position.copy(this.scratchVec);
    unit.chuteNode.quaternion.copy(this.scratchQuat);
    this.group.add(unit.chuteNode);
    const outX = outwardDir ? outwardDir.x * 1.1 : (Math.random() - 0.5) * 0.85;
    const outZ = outwardDir ? outwardDir.z * 1.1 : (Math.random() - 0.5) * 0.65;
    // Nudge slightly up & outward on release so the detached canopy clears roof eaves immediately
    unit.chuteNode.position.x += outwardDir ? outwardDir.x * 0.12 : 0;
    unit.chuteNode.position.y += 0.09;
    if (minWorldY !== undefined && unit.chuteNode.position.y < minWorldY) {
      unit.chuteNode.position.y = minWorldY;
    }
    unit.chuteNode.position.z += outwardDir ? outwardDir.z * 0.12 : 0;
    this.detachedChutes.push({
      node: unit.chuteNode,
      vel: new THREE.Vector3(outX, driftSpeed, outZ),
      age: 0,
      maxAge: 0.58,
    });
  }

  private separateFromLandedDrops(unit: DropUnit): void {
    for (let pass = 0; pass < 2; pass++) {
      let pushed = false;
      for (const other of this.activeDrops) {
        if (other === unit || other.state !== 'landed') continue;
        const dy = Math.abs(unit.pos.y - other.pos.y);
        if (dy > 0.6) continue;
        const dx = unit.pos.x - other.pos.x;
        const dz = unit.pos.z - other.pos.z;
        const minDist = unit.halfW + other.halfW + 0.09;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist) {
          const ang = dist > 1e-4 ? Math.atan2(dz, dx) : Math.random() * Math.PI * 2;
          const nudge = minDist - dist + 0.03;
          const candX = unit.pos.x + Math.cos(ang) * nudge;
          const candZ = unit.pos.z + Math.sin(ang) * nudge;
          const sol = this.surfaceCollider.resolveLandingPose(
            candX,
            unit.pos.y + 0.75,
            candZ,
            unit.halfW,
            unit.bottomOffset,
            unit.boxNode.rotation.y,
            SleighAirdropGame.AIRDROP_LANDING_OPTS
          );
          if (sol && sol.kind === 'stable' && Math.abs(sol.position.y - unit.pos.y) < 0.65) {
            unit.pos.copy(sol.position);
            unit.surfaceNormal.copy(sol.normal);
            unit.surfaceQuat.setFromUnitVectors(WORLD_UP, unit.surfaceNormal);
            unit.landedTag = sol.tag;
            unit.resolvedSpotLabel = this.resolveSpotLabel(unit);
            pushed = true;
          }
        }
      }
      if (!pushed) break;
    }
  }

  private catchDrop(unit: DropUnit, screenX: number, screenY: number): void {
    if (unit.state === 'catching') return;

    const isActiveRound = this.phase !== 'idle';
    const wasLanded = unit.state === 'landed';

    if (unit.kind === 'snowball') {
      // Cheeky snowball hit: zero penalty to collected gifts, playful comic reset of combo + frosty puff
      if (isActiveRound) {
        this.snowballsHit++;
        this.combo = 0;
        this.comboDecayTimer = 0;
      }

      this.audio.playSnowballPuff();
      this.spawnBurst(unit.pos, '#cbe8ff', 26, 3.8);
      this.spawnFloatingPopup(screenX, screenY - 10, '❄ 噗叽！调皮小雪球', 'snow');
      this.spawnSnowSplashMark(screenX, screenY);
      this.callbacks.onCatchFeedback?.('snowball', 0);

      const now = performance.now();
      if (isActiveRound && now - this.lastScreenBurstStamp > 1800) {
        this.lastScreenBurstStamp = now;
        this.callbacks.onToast?.('哎呀戳中雪人偷偷塞进来的调皮雪球！冰冰凉但礼盒完好无损~');
      }

      this.removeDropUnit(unit);
      return;
    }

    // Sweet gift or golden double-star box caught!
    const isGold = unit.kind === 'golden';
    let pts = 0;
    if (isActiveRound) {
      this.giftsCaught++;
      if (isGold) this.goldenCaught++;
      this.combo += isGold ? 2 : 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboDecayTimer = 4.2;

      const mult = 1 + Math.min(2.5, (this.combo - 1) * 0.25);
      pts = Math.round((isGold ? 240 : 100) * mult);
      this.score += pts;
    }

    // Detach parachute to drift softly up & fade away (if still attached)
    this.detachChute(unit, 1.35);

    // Launch magnetized Bezier flight toward top-left blind-box badge
    unit.state = 'catching';
    unit.catchT = 0;
    unit.catchStart.copy(unit.pos);
    const targetW = this.computeWalletTargetWorld(this.walletTargetWorld);
    unit.catchCtrl
      .copy(unit.pos)
      .lerp(targetW, 0.48)
      .add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.1, 1.2));

    // Tactile Trio: 3D confetti burst + pitch-ascending sleigh bells + floating screen combo popup
    this.spawnBurst(unit.pos, isGold ? '#ffe278' : '#ffb868', isGold ? 34 : 22, isGold ? 4.4 : 3.4);
    if (!isGold) {
      this.spawnBurst(unit.pos, '#d93848', 8, 2.8);
    }
    this.audio.playAirdropCatch(isActiveRound ? this.combo : 2, isGold);

    if (isActiveRound) {
      const spotLabel = unit.resolvedSpotLabel || this.resolveSpotLabel(unit);
      const labelText = wasLanded
        ? isGold
          ? `✦ 拾起${spotLabel}鎏金盒 +${pts}`
          : `🎁 拾起${spotLabel}礼盒 +${pts}`
        : isGold
        ? `✦ 鎏金双倍星盒 +${pts}`
        : `+${pts} 冬夜礼盒`;
      this.spawnFloatingPopup(screenX, screenY - 12, labelText, isGold ? 'golden' : 'gift');
      if (this.combo >= 2) {
        this.spawnFloatingPopup(screenX + 18, screenY - 46, `COMBO ×${this.combo}!`, 'combo');
      }
    } else {
      const spotLabel = unit.resolvedSpotLabel || this.resolveSpotLabel(unit);
      this.spawnFloatingPopup(
        screenX,
        screenY - 12,
        isGold ? `✦ 拾起${spotLabel}鎏金礼盒` : `🎁 拾起${spotLabel}圣诞礼盒`,
        isGold ? 'golden' : 'gift'
      );
    }

    this.callbacks.onCatchFeedback?.(unit.kind, isActiveRound ? this.combo : 1);
  }

  private removeDropUnit(unit: DropUnit): void {
    const idx = this.activeDrops.indexOf(unit);
    if (idx !== -1) this.activeDrops.splice(idx, 1);
    this.group.remove(unit.root);
    (unit.halo.material as THREE.SpriteMaterial).dispose();
  }

  private tryCatchAtClientPos(clientX: number, clientY: number, isClick: boolean): boolean {
    // After a round ends, settled rooftop/yard gifts only respond to explicit clicks (never accidental hover sweeps)
    if (this.phase === 'idle') {
      if (!isClick || this.activeDrops.length === 0) return false;
    }

    let best: { unit: DropUnit; sx: number; sy: number; dist: number } | null = null;
    for (const unit of this.activeDrops) {
      if (unit.state === 'catching') continue;
      // Hover sweep only catches still-airborne packages; once settled on eaves/car/yard, explicit click is required!
      if (!isClick && unit.state !== 'falling') continue;
      if (this.phase === 'idle' && unit.state !== 'landed') continue;
      // Check both box center and slightly above (toward canopy while airborne) so catching feels effortless
      const centerPos = unit.pos.clone();
      if (unit.kind !== 'snowball' && unit.state === 'falling' && !unit.chuteDetached) {
        centerPos.y += 0.35;
      }
      const proj = this.projectToScreen(centerPos);
      if (!proj.visible) continue;

      const basePx = THREE.MathUtils.clamp(900 / Math.max(6, proj.depth), 34, 60);
      const radiusPx =
        this.phase === 'idle'
          ? Math.min(44, basePx * 0.72)
          : unit.kind === 'snowball'
          ? isClick
            ? Math.min(36, basePx * 0.68)
            : Math.min(28, basePx * 0.54)
          : unit.kind === 'golden'
          ? basePx + 14
          : basePx + 6;

      const dist = Math.hypot(clientX - proj.x, clientY - proj.y);
      if (dist <= radiusPx) {
        // Prioritize gifts/golden over snowball if overlapping
        if (
          !best ||
          (best.unit.kind === 'snowball' && unit.kind !== 'snowball') ||
          dist < best.dist
        ) {
          best = { unit, sx: proj.x, sy: proj.y, dist };
        }
      }
    }

    if (best) {
      this.catchDrop(best.unit, best.sx, best.sy);
      return true;
    }
    return false;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    if (this.phase === 'idle' && this.activeDrops.length === 0) return;
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    if (this.tryCatchAtClientPos(e.clientX, e.clientY, true)) {
      // Prevent SceneInteractor (registered later on canvas) from mis-triggering door/mailbox/car behind the gift!
      e.stopImmediatePropagation();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.phase === 'idle') return;
    // Do not auto-sweep while dragging OrbitControls (left mouse held) unless touch pointer
    if (e.pointerType === 'mouse' && e.buttons !== 0) return;
    this.tryCatchAtClientPos(e.clientX, e.clientY, false);
  };

  start(): boolean {
    if (this.phase !== 'idle') return false;
    this.closeReport();
    this.clearAllEntities();
    // Index latest visible solid meshes (including asynchronously loaded hero_house/car/snowman GLBs)
    this.surfaceCollider.refresh();

    this.phase = 'playing';
    this.roundElapsed = 0;
    this.drainElapsed = 0;
    this.giftsCaught = 0;
    this.goldenCaught = 0;
    this.snowballsHit = 0;
    this.totalSpawned = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.comboDecayTimer = 0;
    this.schedule = this.buildSchedule();
    this.roundTargetPool = this.buildRoundTargetPool();

    this.santaSleigh.triggerAirdrop(this.roundDuration);
    this.callbacks.onStateChange?.(true);
    return true;
  }

  isActive(): boolean {
    return this.phase !== 'idle';
  }

  isReportOpen(): boolean {
    return this.reportOpen;
  }

  closeReport(): void {
    if (!this.reportOpen) return;
    this.reportOpen = false;
    this.reportBackdropEl.classList.remove('open');
  }

  abort(): void {
    const wasActive = this.phase !== 'idle';
    this.closeReport();
    this.clearAllEntities();
    this.phase = 'idle';
    if (wasActive) {
      this.santaSleigh.cancel();
      this.callbacks.onStateChange?.(false);
    }
  }

  private finishRound(aborted: boolean): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';

    const rank: 'S' | 'A' | 'B' =
      this.giftsCaught >= 11 || (this.goldenCaught >= 2 && this.giftsCaught >= 8)
        ? 'S'
        : this.giftsCaught >= 6 || this.goldenCaught >= 1
        ? 'A'
        : 'B';

    const summary: AirdropRoundSummary = {
      giftsCaught: this.giftsCaught,
      goldenCaught: this.goldenCaught,
      snowballsHit: this.snowballsHit,
      totalSpawned: this.totalSpawned,
      maxCombo: this.maxCombo,
      score: this.score,
      rank,
      aborted,
    };

    if (aborted) {
      this.clearAllEntities();
    } else {
      // Keep gifts that have landed cleanly on rooftops/yard as festive decorations!
      // Only remove still-airborne leftovers or snowballs.
      for (let i = this.activeDrops.length - 1; i >= 0; i--) {
        const u = this.activeDrops[i];
        if (u.state !== 'landed' || u.kind === 'snowball') {
          this.removeDropUnit(u);
        }
      }
      while (this.activeDrops.length > 24) {
        this.removeDropUnit(this.activeDrops[0]);
      }
      this.audio.playAirdropFanfare(rank);
    }
    this.callbacks.onStateChange?.(false);
    this.callbacks.onFinish?.(summary);
  }

  showReport(summary: AirdropRoundSummary, reward: AirdropRewardReport): void {
    const cfg = getSurpriseConfig();
    const name = escapeHtml(cfg.recipientName || '冬夜里的你');
    const rankInfo = {
      S: {
        title: 'S · 星空捕手',
        line: `哇！${name}今晚把圣诞老人的大半袋冬夜礼盒都稳稳接住啦，连鲁道夫都为你闪红鼻子！`,
      },
      A: {
        title: 'A · 暖冬幸运星',
        line: `干得漂亮，${name}！满天发光降落伞都被你接得满满当当，快去拉响圣诞拉炮看看藏着哪枚冬夜幸运签~`,
      },
      B: {
        title: 'B · 雪夜拾光者',
        line:
          summary.giftsCaught === 0
            ? `${name}静静仰望 1956 平安夜的星空，圣诞老人把满袋礼盒都稳稳放到了屋顶与雪地等你随时点击签收！`
            : `${name}漫步在 1956 平安夜的漫天星尘里，也替圣诞老人签收了专属冬日心意！`,
      },
    }[summary.rank];

    const rewardItems: string[] = [];
    if (reward.starWishAdded > 0) {
      rewardItems.push(
        `<span class="ad-reward-chip wish">${UI_ICONS.sparkle}<span>星愿 +${reward.starWishAdded}%（当前 ${reward.starWishTotal}%）</span></span>`
      );
    }
    if (reward.droppedBoxLabel) {
      const tierCls = reward.droppedBoxTier === 'golden' ? 'gold' : 'std';
      rewardItems.push(
        `<span class="ad-reward-chip ${tierCls}">${UI_ICONS.gift}<span>收获「${escapeHtml(reward.droppedBoxLabel)}」</span></span>`
      );
    }
    if (reward.milestoneBoxLabel) {
      rewardItems.push(
        `<span class="ad-reward-chip gold">${UI_ICONS.star}<span>里程碑加赠「${escapeHtml(reward.milestoneBoxLabel)}」</span></span>`
      );
    }
    if (rewardItems.length === 0) {
      rewardItems.push(
        `<span class="ad-reward-chip muted">${escapeHtml(
          reward.capNote || '本轮空投欢乐达成！快去推门进屋探索更多彩蛋攒圣诞拉炮吧~'
        )}</span>`
      );
    }

    const walletBtnText =
      reward.pendingBoxCount > 0
        ? `立刻拉响圣诞拉炮（${reward.pendingBoxCount} 支待拉）`
        : '打开我的幸运签册';

    this.reportBackdropEl.innerHTML = `
      <div class="airdrop-report-card lg-surface" role="dialog" aria-modal="true" aria-label="星夜雪橇空投战报">
        <button type="button" id="ad-btn-x" class="ad-close-btn modal-close-btn" aria-label="关闭战报" title="关闭战报">${UI_ICONS.close}</button>
        <div class="ad-report-ribbon">${UI_ICONS.sparkle}<span>NORTH POLE AIRDROP · DEC 24, 1956</span></div>
        <div class="ad-rank-seal rank-${summary.rank.toLowerCase()}">
          <span class="ad-rank-letter">${summary.rank}</span>
          <span class="ad-rank-name">${rankInfo.title.split(' · ')[1]}</span>
        </div>
        <h3 class="ad-report-title">星夜雪橇空投战报</h3>
        <p class="ad-report-desc">${rankInfo.line}</p>

        <div class="ad-report-grid">
          <div class="ad-metric lg-surface">
            <span class="ad-metric-val">${summary.giftsCaught}</span>
            <span class="ad-metric-label">接住礼盒</span>
          </div>
          <div class="ad-metric gold lg-surface">
            <span class="ad-metric-val">${summary.goldenCaught}</span>
            <span class="ad-metric-label">金星双倍</span>
          </div>
          <div class="ad-metric lg-surface">
            <span class="ad-metric-val">×${summary.maxCombo}</span>
            <span class="ad-metric-label">最高连击</span>
          </div>
          <div class="ad-metric lg-surface">
            <span class="ad-metric-val">${summary.score}</span>
            <span class="ad-metric-label">星夜得分</span>
          </div>
        </div>

        <div class="ad-reward-box lg-surface">
          <p class="ad-reward-head">战利品已同步至圣诞拉炮签册</p>
          <div class="ad-reward-chips">${rewardItems.join('')}</div>
        </div>

        <div class="ad-report-actions">
          <button type="button" id="ad-btn-wallet" class="ad-btn primary" data-lg-spark="gold" data-lg-icon-anim="pop">${UI_ICONS.gift}<span>${walletBtnText}</span></button>
          <button type="button" id="ad-btn-replay" class="ad-btn secondary" data-lg-spark="ice" data-lg-icon-anim="spin">${UI_ICONS.reset}<span>再飞一轮空投</span></button>
          <button type="button" id="ad-btn-close" class="ad-btn ghost">回到雪夜街景</button>
        </div>
      </div>
    `;

    this.reportBackdropEl.querySelector('#ad-btn-x')!.addEventListener('click', () => {
      this.closeReport();
    });
    this.reportBackdropEl.querySelector('#ad-btn-wallet')!.addEventListener('click', () => {
      this.closeReport();
      this.callbacks.onOpenWallet?.();
    });
    this.reportBackdropEl.querySelector('#ad-btn-replay')!.addEventListener('click', () => {
      this.closeReport();
      this.callbacks.onReplayRequest?.();
    });
    this.reportBackdropEl.querySelector('#ad-btn-close')!.addEventListener('click', () => {
      this.closeReport();
    });

    this.reportOpen = true;
    this.reportBackdropEl.classList.add('open');

    requestAnimationFrame(() => {
      uiMotion.syncScope(this.reportBackdropEl, true);
      const seal = this.reportBackdropEl.querySelector('.ad-rank-seal');
      if (!seal) return;
      const rect = seal.getBoundingClientRect();
      if (rect.width <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      if (summary.rank === 'S') {
        uiMotion.spawnSparkBurst(cx, cy, 'gold', 12);
        window.setTimeout(() => {
          if (this.reportOpen) uiMotion.spawnSparkBurst(cx, cy, 'crimson', 8);
        }, 140);
      } else if (summary.rank === 'A') {
        uiMotion.spawnSparkBurst(cx, cy, 'gold', 9);
      } else {
        uiMotion.spawnSparkBurst(cx, cy, 'ice', 7);
      }
    });
  }

  private clearAllEntities(): void {
    for (const unit of this.activeDrops) {
      this.group.remove(unit.root);
      (unit.halo.material as THREE.SpriteMaterial).dispose();
    }
    this.activeDrops = [];
    for (const ch of this.detachedChutes) {
      this.group.remove(ch.node);
    }
    this.detachedChutes = [];
    this.fxLayerEl.innerHTML = '';
  }

  update(dt: number, elapsed: number): void {
    // 1. Update round timeline & scheduled spawns
    if (this.phase === 'playing') {
      this.roundElapsed += dt;

      for (const item of this.schedule) {
        if (!item.spawned && this.roundElapsed >= item.time) {
          item.spawned = true;
          this.spawnDrop(item.kind);
        }
      }

      if (this.roundElapsed >= this.roundDuration) {
        this.phase = 'draining';
        this.drainElapsed = 0;
      }
    } else if (this.phase === 'draining') {
      this.drainElapsed += dt;
      // Wait patiently until all still-airborne or flying-to-wallet packages finish landing/catching!
      const hasInFlight = this.activeDrops.some(
        (u) => u.state === 'falling' || u.state === 'catching'
      );
      if (!hasInFlight || this.drainElapsed >= 11.5) {
        this.finishRound(false);
      }
    }

    // Combo decay timer (generous 4.2s window so chaining feels effortless)
    if (this.combo > 0 && this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) {
        this.combo = 0;
      }
    }

    // 2. Update airborne, landed, and magnetized-catching packages
    for (let i = this.activeDrops.length - 1; i >= 0; i--) {
      const u = this.activeDrops[i];
      u.age += dt;
      if (u.deflectCooldown > 0) {
        u.deflectCooldown = Math.max(0, u.deflectCooldown - dt);
      }

      if (u.state === 'falling') {
        u.prevPos.copy(u.pos);
        let bankZ = 0;
        let pitchX = 0;

        let nearPrecisionTouchdown = false;

        if (!u.chuteDetached) {
          // Elastic parachute canopy bloom during first 0.42s
          const popT = Math.min(1, u.age / 0.42);
          const popScale =
            popT < 0.72
              ? THREE.MathUtils.lerp(0.08, 1.12, popT / 0.72)
              : THREE.MathUtils.lerp(1.12, 1.0, (popT - 0.72) / 0.28);
          u.chuteNode.scale.setScalar(u.chuteBaseScale * popScale);

          // Smart wind-steering breeze: gently guides airborne packages toward their curated non-overlapping roof/prop/yard spot
          if (u.targetPos && u.age > 0.2) {
            const dx = u.targetPos.x - u.pos.x;
            const dz = u.targetPos.y - u.pos.z;
            const dist = Math.hypot(dx, dz);
            const remainY = Math.max(0.35, u.pos.y - u.targetEstY);
            const remainT = THREE.MathUtils.clamp(remainY / Math.max(0.75, u.fallSpeed), 0.55, 5.2);
            const maxWind = u.targetPrecision ? 2.55 : 2.2;
            const arriveEase = dist < 0.32 ? dist / 0.32 : 1.0;
            const desiredVx = THREE.MathUtils.clamp((dx / remainT) * arriveEase, -maxWind, maxWind);
            const desiredVz = THREE.MathUtils.clamp((dz / remainT) * arriveEase, -maxWind, maxWind);
            const steerBlend = 1 - Math.exp(-dt * (u.targetPrecision ? 2.8 : 2.0));
            u.vel.x = THREE.MathUtils.lerp(u.vel.x, desiredVx, steerBlend);
            u.vel.z = THREE.MathUtils.lerp(u.vel.z, desiredVz, steerBlend);
            if (u.targetPrecision && remainY < 2.3) {
              nearPrecisionTouchdown = true;
            }
          } else {
            u.vel.x *= Math.max(0, 1 - dt * 1.45);
            u.vel.z *= Math.max(0, 1 - dt * 1.35);
          }

          u.vel.y = THREE.MathUtils.lerp(u.vel.y, -u.fallSpeed, Math.min(1, dt * 3.1));

          // Smooth pendulum sway (gracefully quiets right before landing on narrow brick pillars/benches/car)
          const swayVelX = Math.cos(u.age * u.swayFreq + u.swayPhase) * u.swayAmp * u.swayDamp;
          u.lastSwayVelX = swayVelX;
          u.pos.x += (u.vel.x + swayVelX) * dt;
          u.pos.y += u.vel.y * dt;
          u.pos.z += u.vel.z * dt;

          // Authentic pendulum swing banking scaled smoothly by swayDamp
          bankZ = THREE.MathUtils.clamp(-swayVelX * 0.24, -0.3, 0.3);
          pitchX = Math.sin(u.age * 1.5 + u.swayPhase) * 0.08 * u.swayDamp;
        } else {
          // Post-slip secondary descent after rolling off a steep gable or eave lip:
          // soft fairytale buoyancy + gentle tumbling instead of heavy brick freefall!
          u.swayDamp = 0;
          u.lastSwayVelX = 0;
          const airDrag = Math.exp(-dt * 1.65);
          u.vel.x *= airDrag;
          u.vel.z *= airDrag;
          u.vel.y = Math.max(-2.25, u.vel.y - dt * 2.45);
          u.pos.addScaledVector(u.vel, dt);

          // Gentle mid-air tumble while fluttering down to lower eave or yard snow
          u.tumblePitch += u.tumbleVelX * dt;
          u.tumbleRoll += u.tumbleVelZ * dt;
          const tumbleDamp = Math.exp(-dt * 0.85);
          u.tumbleVelX *= tumbleDamp;
          u.tumbleVelZ *= tumbleDamp;
          u.boxNode.rotation.x = u.tumblePitch;
          u.boxNode.rotation.z = u.tumbleRoll;
        }

        let nearObstacle = false;
        let slidingOnSlope = false;

        // O(1) spatial-grid upper-bound check: skip all building/canopy obstacle probes
        // when gliding over open snow or high above local rooftops!
        const localMaxObstacleY = this.surfaceCollider.getMaxSurfaceYInDisk(u.pos.x, u.pos.z, 0.95);
        const nearAnyStructure =
          localMaxObstacleY > -100 && Math.min(u.prevPos.y, u.pos.y) - u.bottomOffset <= localMaxObstacleY + 0.45;

        // 1) Continuous anti-tunneling + vertical wall clearance + graceful parachute release
        //    ZERO teleport bounces, ZERO swayPhase snaps, and ZERO horizontal fighting against sloped roofs!
        if (nearAnyStructure) {
          // 1a. Tight anti-tunneling sweep strictly along actual frame travel (prevPos -> pos + 0.05m)
          //     Prevents fast post-detach falls from punching through thin porch eaves without prematurely levitating gifts!
          const segHit = this.surfaceCollider.sweepSegment(u.prevPos, u.pos, 0.05);
          if (segHit && segHit.tag !== 'ground') {
            if (segHit.normal.y < 0.45) {
              // Hit a vertical wall, porch fascia beam, chimney face, or roof underside -> slide smoothly outside
              nearObstacle = true;
              const nHorizLen = Math.hypot(segHit.normal.x, segHit.normal.z);
              if (nHorizLen > 0.12) {
                const hx = segHit.normal.x / nHorizLen;
                const hz = segHit.normal.z / nHorizLen;
                u.pos.x = segHit.point.x + hx * (u.halfW + 0.04);
                u.pos.z = segHit.point.z + hz * (u.halfW + 0.04);
                const vn = u.vel.x * hx + u.vel.z * hz;
                if (vn < 0) {
                  u.vel.x -= vn * hx;
                  u.vel.z -= vn * hz;
                }
                u.vel.x += hx * 0.32;
                u.vel.z += hz * 0.32;
              }
            } else {
              // Crossed a roof/porch top slab in a single fast step -> clamp gently on top for Step 3 to land/slide
              const minCenterY = segHit.point.y + (u.bottomOffset + 0.015) / Math.max(0.55, segHit.normal.y);
              if (u.pos.y < minCenterY) {
                u.pos.y = minCenterY;
              }
              if (u.vel.y < -1.8) {
                u.vel.y = -1.8;
              }
            }
          }

          // 1b. Vertical wall / column / chimney / fascia clearance ONLY (maxSlopeNormalY = 0.50: > 60° walls & roof undersides)
          //     Sloped roofs (20.6° porch, 35° pediment, 42° main roof, 54.5° steep gable) are handled cleanly by Step 3!
          const wallHit = this.surfaceCollider.resolveHorizontalClearance(
            u.pos.x,
            u.pos.y,
            u.pos.z,
            u.halfW + 0.04,
            undefined,
            0.5
          );
          if (wallHit && wallHit.penetration > 0) {
            nearObstacle = true;
            u.pos.x += wallHit.pushX;
            u.pos.z += wallHit.pushZ;
            const pLen = Math.hypot(wallHit.pushX, wallHit.pushZ) || 1;
            const px = wallHit.pushX / pLen;
            const pz = wallHit.pushZ / pLen;
            const vn = u.vel.x * px + u.vel.z * pz;
            if (vn < 0.35) {
              u.vel.x += px * (0.35 - vn);
              u.vel.z += pz * (0.35 - vn);
            }
          }

          // 2) Gentle canopy breeze deflection ONLY (NEVER detaches chute in midair — canopy stays attached until snow touchdown!)
          if (!u.chuteDetached && u.pos.y + u.chuteAttachY <= localMaxObstacleY + 0.45) {
            const cs = Math.max(0.2, u.chuteNode.scale.x);
            const attachH = u.chuteAttachY;

            this.scratchEuler.set(pitchX, 0, bankZ, 'YXZ');
            this.scratchQuat.setFromEuler(this.scratchEuler);
            this.scratchAxis.set(0, 1, 0).applyQuaternion(this.scratchQuat);

            const chuteRings: ReadonlyArray<readonly [number, number]> = [
              [attachH + 0.55 * cs, 0.44 * cs],
              [attachH + 0.96 * cs, 0.64 * cs],
            ];
            let maxChutePen = 0;
            let chutePushX = 0;
            let chutePushZ = 0;
            for (let ri = 0; ri < chuteRings.length; ri++) {
              const [hOff, rRing] = chuteRings[ri];
              const cy = u.pos.y + this.scratchAxis.y * hOff;
              if (cy > localMaxObstacleY + 0.08) continue;
              const cx = u.pos.x + this.scratchAxis.x * hOff;
              const cz = u.pos.z + this.scratchAxis.z * hOff;
              // Strictly nudge away from near-vertical walls/chimneys (maxSlopeNormalY = 0.55) without ever popping the canopy
              const chHit = this.surfaceCollider.resolveHorizontalClearance(cx, cy, cz, rRing, undefined, 0.55);
              if (chHit && chHit.penetration > maxChutePen) {
                maxChutePen = chHit.penetration;
                chutePushX = chHit.pushX;
                chutePushZ = chHit.pushZ;
              }
            }

            if (maxChutePen > 0) {
              nearObstacle = true;
              const pLen = Math.hypot(chutePushX, chutePushZ) || 1;
              const px = chutePushX / pLen;
              const pz = chutePushZ / pLen;
              u.vel.x += px * dt * 2.6;
              u.vel.z += pz * dt * 2.6;
            }
          }
        }

        // Smoothly damp or restore pendulum sway (eliminates abrupt angle snaps & helps narrow-prop landings)
        if (!u.chuteDetached) {
          const targetDamp = nearObstacle ? 0.16 : nearPrecisionTouchdown ? 0.18 : 1.0;
          u.swayDamp = THREE.MathUtils.lerp(
            u.swayDamp,
            targetDamp,
            Math.min(1, dt * (nearObstacle || nearPrecisionTouchdown ? 6.5 : 3))
          );
        }

        u.boxNode.rotation.y += u.spinSpeed * dt;
        if (u.starCrown) {
          u.starCrown.rotation.y += dt * 3.0;
          u.starCrown.position.y = u.starCrownBaseY + Math.sin(elapsed * 4.8 + u.id) * 0.032;
        }

        // Gentle halo shimmer
        const pulse = 0.88 + Math.sin(elapsed * 6.0 + u.id) * 0.14;
        const baseHalo = u.kind === 'golden' ? 2.25 : u.kind === 'snowball' ? 1.55 : 1.75;
        u.halo.scale.set(baseHalo * pulse, baseHalo * pulse, 1);

        // 3) Unified, continuous vertical surface contact:
        //    - Landable roof/eave/porch/car/ground (ny >= 0.65) -> crisp clip-free landing!
        //    - Steep roof (54.5° gable) or eave overhang -> continuous gravity-driven snow-slide (ZERO teleporting!)
        const probeTopY = Math.max(u.prevPos.y, u.pos.y) + 0.42;
        const downHit = this.surfaceCollider.sampleDownward(u.pos.x, probeTopY, u.pos.z, 2.4);

        if (downHit && u.vel.y <= 0.5 && downHit.point.y <= u.prevPos.y + 0.36) {
          // Exact slope-compensated vertical center height so box corners never dip into pitched roofs before touch
          const slopeClearY = (u.bottomOffset + 0.025) / Math.max(0.5, downHit.normal.y);
          const touchY = downHit.point.y + slopeClearY + 0.015;

          if (u.pos.y <= touchY) {
            const sol = this.surfaceCollider.resolveLandingPose(
              u.pos.x,
              probeTopY,
              u.pos.z,
              u.halfW,
              u.bottomOffset,
              u.boxNode.rotation.y,
              SleighAirdropGame.AIRDROP_LANDING_OPTS
            );

            if (sol && sol.kind === 'stable') {
              // Capture pre-touch position & incoming momentum for soft fluffy-snow nestle
              const preX = u.pos.x;
              const preY = u.pos.y;
              const preZ = u.pos.z;
              const inVx = u.vel.x + u.lastSwayVelX;
              const inVy = u.vel.y;
              const inVz = u.vel.z;

              u.pos.copy(sol.position);
              u.surfaceNormal.copy(sol.normal);
              u.surfaceQuat.setFromUnitVectors(WORLD_UP, u.surfaceNormal);
              u.landedTag = sol.tag;
              this.separateFromLandedDrops(u);
              u.resolvedSpotLabel = this.resolveSpotLabel(u);

              // Normalize any post-slip tumble angle into [-PI, PI] so boxNode eases flush onto snow without spinning back
              u.tumblePitch = Math.atan2(Math.sin(u.tumblePitch), Math.cos(u.tumblePitch));
              u.tumbleRoll = Math.atan2(Math.sin(u.tumbleRoll), Math.cos(u.tumbleRoll));
              u.tumbleVelX = 0;
              u.tumbleVelZ = 0;
              u.edgePauseTimer = 0;
              u.isPostSlipFall = false;

              // Smoothly absorb any horizontal/upward clearance correction over ~0.15s (never dips below surface)
              u.settleOffset.set(
                THREE.MathUtils.clamp(preX - u.pos.x, -0.2, 0.2),
                THREE.MathUtils.clamp(preY - u.pos.y, 0, 0.14),
                THREE.MathUtils.clamp(preZ - u.pos.z, -0.2, 0.2)
              );

              // Compute normal impact intensity for soft snow compression & gentle rocking settle
              const impactVn = Math.max(
                0,
                -(inVx * u.surfaceNormal.x + inVy * u.surfaceNormal.y + inVz * u.surfaceNormal.z)
              );
              u.landImpact = THREE.MathUtils.clamp(impactVn / 3.2, 0.26, 0.92);
              u.slopeSlideTime = 0;
              u.slideTrailAccum = 0;

              u.state = 'landed';
              u.landedTimer = 0;
              u.settled = false;
              u.root.position.copy(u.pos).add(u.settleOffset);

              // Gracefully release parachute upward along surface normal on touchdown
              this.detachChute(u, 1.32, u.surfaceNormal);

              // Thick fluffy snow absorbs almost all tangential velocity immediately so roofs/eaves/pillars nestle cleanly!
              const isNarrowProp =
                u.targetPrecision || (u.landedTag !== 'house' && u.pos.y > 0.18);
              const vDotN = inVx * u.surfaceNormal.x + inVy * u.surfaceNormal.y + inVz * u.surfaceNormal.z;
              const dampFactor = isNarrowProp ? 0.05 : 0.14;
              let tx = (inVx - vDotN * u.surfaceNormal.x) * dampFactor;
              let tz = (inVz - vDotN * u.surfaceNormal.z) * dampFactor;

              if (!isNarrowProp && sol.slopeSin > 0.25) {
                const downX = u.surfaceNormal.x;
                const downZ = u.surfaceNormal.z;
                const dLen = Math.hypot(downX, downZ) || 1;
                const microSettle = 0.04 * sol.slopeSin;
                tx += (downX / dLen) * microSettle;
                tz += (downZ / dLen) * microSettle;
              }
              const maxInitSpd = isNarrowProp ? 0.06 : 0.24;
              const initSpd = Math.hypot(tx, tz);
              if (initSpd > maxInitSpd) {
                const cap = maxInitSpd / initSpd;
                tx *= cap;
                tz *= cap;
              }
              u.slideVel.set(tx, 0, tz);

              // Determine organic rocking direction aligned with landing settle or incoming drift
              if (initSpd > 0.04) {
                u.landRockDirX = tx / initSpd;
                u.landRockDirZ = tz / initSpd;
              } else {
                const inH = Math.hypot(inVx, inVz);
                if (inH > 0.08) {
                  u.landRockDirX = inVx / inH;
                  u.landRockDirZ = inVz / inH;
                } else {
                  const ang = u.swayPhase;
                  u.landRockDirX = Math.cos(ang);
                  u.landRockDirZ = Math.sin(ang);
                }
              }

              // Soften landing halo so close-up inspection of fine gift modeling stays crystal clear
              const hMat = u.halo.material as THREE.SpriteMaterial;
              hMat.opacity = u.kind === 'golden' ? 0.22 : u.kind === 'snowball' ? 0.14 : 0.14;

              // Fluffy snow puff right beneath the package base scaled by landing impact!
              this.scratchVec.copy(u.pos).addScaledVector(u.surfaceNormal, -u.bottomOffset);
              this.spawnBurst(
                this.scratchVec,
                '#e8f4ff',
                Math.round(9 + u.landImpact * 7),
                1.05 + u.landImpact * 0.65
              );
            } else if (sol && (sol.kind === 'steep_deflect' || sol.kind === 'overhang_slip')) {
              // Rare steep-gable or eave-lip slip: brief hesitation on snowy lip -> slow fluffy drag with gentle tumble!
              slidingOnSlope = true;
              const firstTouch = u.slopeSlideTime === 0;
              u.slopeSlideTime += dt;
              u.isPostSlipFall = true;
              if (!u.chuteDetached) {
                this.detachChute(u, 1.38, sol.normal);
              }

              // Keep base riding flush on top of the snow slope without dipping inside
              const rideY = downHit.point.y + (u.bottomOffset + 0.025) / Math.max(0.48, sol.normal.y);
              if (u.pos.y < rideY) {
                u.pos.y = rideY;
              }

              // Gently tilt package parallel to the snowy roof while sliding down it
              u.surfaceNormal.lerp(sol.normal, 1 - Math.exp(-dt * 7.5)).normalize();
              u.surfaceQuat.setFromUnitVectors(WORLD_UP, u.surfaceNormal);
              u.root.quaternion.slerp(u.surfaceQuat, 1 - Math.exp(-dt * 7.5));
              u.spinSpeed *= Math.exp(-dt * 2.8);

              // Project velocity onto slope tangent (absorb downward energy into deep snow)
              const vn =
                u.vel.x * sol.normal.x + u.vel.y * sol.normal.y + u.vel.z * sol.normal.z;
              if (vn < 0) {
                u.vel.x -= vn * sol.normal.x;
                u.vel.y -= vn * sol.normal.y;
                u.vel.z -= vn * sol.normal.z;
              }

              const px = sol.pushDir.x;
              const pz = sol.pushDir.z;

              if (firstTouch) {
                // Soft muffled catch + brief hesitation on the snowy eave edge before gently tipping over
                u.vel.multiplyScalar(0.22);
                u.edgePauseTimer = 0.18;
                u.tumbleVelX = pz * (1.35 + Math.random() * 0.45);
                u.tumbleVelZ = -px * (1.35 + Math.random() * 0.45);
                this.scratchVec.copy(u.pos).addScaledVector(sol.normal, -u.bottomOffset);
                this.spawnBurst(this.scratchVec, '#eaf5ff', 7, 0.95);
              }

              if (u.edgePauseTimer > 0) {
                u.edgePauseTimer = Math.max(0, u.edgePauseTimer - dt);
                const pauseBlend = 1 - Math.exp(-dt * 8.0);
                u.vel.x = THREE.MathUtils.lerp(u.vel.x, px * 0.14, pauseBlend);
                u.vel.z = THREE.MathUtils.lerp(u.vel.z, pz * 0.14, pauseBlend);
                u.vel.y = Math.max(-0.12, u.vel.y * 0.7);
                // Subtle tipping nod at the eave lip
                u.tumblePitch += pz * dt * 0.7;
                u.tumbleRoll -= px * dt * 0.7;
              } else if (sol.kind === 'steep_deflect' && sol.normal.y > 0.2) {
                // Unhurried thick-snow plowing slide (~0.26 - 0.62 m/s, never slick icy sliding!)
                const slopeTanY = -(sol.normal.x * px + sol.normal.z * pz) / sol.normal.y;
                const tLen = Math.hypot(px, slopeTanY, pz) || 1;
                const tx = px / tLen;
                const ty = slopeTanY / tLen;
                const tz = pz / tLen;

                const curSlide = Math.max(0, u.vel.x * tx + u.vel.y * ty + u.vel.z * tz);
                const netAccel = Math.max(0.24, 2.2 * (sol.slopeSin - 0.68 * sol.normal.y));
                const nextSlide = THREE.MathUtils.clamp(
                  curSlide + (netAccel - 2.4 * curSlide) * dt,
                  0.18,
                  0.62
                );
                const blend = 1 - Math.exp(-dt * 6.0);
                u.vel.x = THREE.MathUtils.lerp(u.vel.x, tx * nextSlide, blend);
                u.vel.y = THREE.MathUtils.lerp(u.vel.y, ty * nextSlide, blend);
                u.vel.z = THREE.MathUtils.lerp(u.vel.z, tz * nextSlide, blend);

                // Gentle rolling wobble as box plows slowly through roof snow
                u.tumbleVelX = THREE.MathUtils.lerp(u.tumbleVelX, pz * 1.45, Math.min(1, dt * 4));
                u.tumbleVelZ = THREE.MathUtils.lerp(u.tumbleVelZ, -px * 1.45, Math.min(1, dt * 4));
                u.tumblePitch += u.tumbleVelX * dt * 0.55;
                u.tumbleRoll += u.tumbleVelZ * dt * 0.55;

                // Subtle snow-plowing trail particles beneath box base
                u.slideTrailAccum += dt * Math.max(0.35, nextSlide);
                if (u.slideTrailAccum >= 0.11) {
                  u.slideTrailAccum = 0;
                  this.scratchVec.copy(u.pos).addScaledVector(sol.normal, -u.bottomOffset);
                  this.spawnBurst(this.scratchVec, '#eef7ff', 2, 0.62);
                }
              } else {
                // Eave overhang slip: unhurried gentle roll over the snow lip (~0.34 m/s)
                const blend = 1 - Math.exp(-dt * 4.5);
                u.vel.x = THREE.MathUtils.lerp(u.vel.x, px * 0.36, blend);
                u.vel.z = THREE.MathUtils.lerp(u.vel.z, pz * 0.36, blend);
                u.vel.y = Math.max(-0.32, Math.min(u.vel.y, -0.16));
                u.tumbleVelX = THREE.MathUtils.lerp(u.tumbleVelX, pz * 1.85, Math.min(1, dt * 5));
                u.tumbleVelZ = THREE.MathUtils.lerp(u.tumbleVelZ, -px * 1.85, Math.min(1, dt * 5));
                u.tumblePitch += u.tumbleVelX * dt * 0.65;
                u.tumbleRoll += u.tumbleVelZ * dt * 0.65;
              }
              u.boxNode.rotation.x = u.tumblePitch;
              u.boxNode.rotation.z = u.tumbleRoll;
            }
          }
        }

        if (!slidingOnSlope) {
          u.slopeSlideTime = 0;
        }

        if (!u.chuteDetached && !slidingOnSlope) {
          this.scratchEuler.set(pitchX, 0, bankZ, 'YXZ');
          this.scratchQuat.setFromEuler(this.scratchEuler);
          u.root.quaternion.slerp(this.scratchQuat, 1 - Math.exp(-dt * 9));
        }

        u.root.position.copy(u.pos);
      } else if (u.state === 'landed') {
        u.landedTimer += dt;

        // Smoothly melt away any micro landing clearance offset (zero visual snap)
        u.settleOffset.multiplyScalar(Math.exp(-dt * 16));

        // Gradually ease leftover spin & any post-slip tumble cleanly back to flush-seated rest
        u.spinSpeed *= Math.exp(-dt * 3.8);
        u.boxNode.rotation.y += u.spinSpeed * dt;
        if (Math.abs(u.tumblePitch) > 1e-4 || Math.abs(u.tumbleRoll) > 1e-4) {
          const resetEase = Math.exp(-dt * 10);
          u.tumblePitch *= resetEase;
          u.tumbleRoll *= resetEase;
          if (Math.abs(u.tumblePitch) <= 1e-4) u.tumblePitch = 0;
          if (Math.abs(u.tumbleRoll) <= 1e-4) u.tumbleRoll = 0;
          u.boxNode.rotation.x = u.tumblePitch;
          u.boxNode.rotation.z = u.tumbleRoll;
        }

        // Thick fluffy snow nestling arrest: immediately holds 20.6°-42° roofs & narrow prop tops with zero slick sliding!
        if (!u.settled) {
          const isNarrowProp = u.targetPrecision || (u.landedTag !== 'house' && u.pos.y > 0.18);
          const slopeSin = Math.hypot(u.surfaceNormal.x, u.surfaceNormal.z);
          // High static snow grip right from touchdown: muEff * ny >= 0.98 > sin(42°)=0.669
          const muEff = (isNarrowProp ? 1.85 : 1.32) + Math.min(0.48, u.landedTimer * 0.65);

          if (!isNarrowProp && slopeSin > 0.08) {
            const downX = u.surfaceNormal.x / slopeSin;
            const downZ = u.surfaceNormal.z / slopeSin;
            u.slideVel.x += downX * (4.2 * slopeSin * dt);
            u.slideVel.z += downZ * (4.2 * slopeSin * dt);
          }

          const spd = Math.hypot(u.slideVel.x, u.slideVel.z);
          const fricDecel = muEff * 4.2 * u.surfaceNormal.y;
          const totalDecel = (fricDecel + (isNarrowProp ? 6.5 : 3.8) * spd) * dt;
          const staticHolds = isNarrowProp || muEff * u.surfaceNormal.y >= slopeSin;

          if ((spd <= Math.max(0.02, totalDecel) && staticHolds) || u.landedTimer >= (isNarrowProp ? 0.35 : 0.95)) {
            u.slideVel.set(0, 0, 0);
            u.settled = true;
          } else if (spd > 1e-4) {
            const nextSpd = Math.max(0, spd - totalDecel);
            const ratio = nextSpd / spd;
            u.slideVel.x *= ratio;
            u.slideVel.z *= ratio;

            if (nextSpd > 0.015) {
              u.prevPos.copy(u.pos);
              const nextX = u.pos.x + u.slideVel.x * dt;
              const nextZ = u.pos.z + u.slideVel.z * dt;

              const hCol = this.surfaceCollider.sweepHorizontal(
                u.prevPos,
                this.scratchVec.set(nextX, u.pos.y, nextZ),
                u.halfW + 0.02
              );
              if (hCol) {
                // Soft cushioned bump against a dormer cheek / chimney / snow drift
                u.slideVel.set(0, 0, 0);
                u.settled = true;
                this.scratchVec.copy(u.pos).addScaledVector(u.surfaceNormal, -u.bottomOffset);
                this.spawnBurst(this.scratchVec, '#e8f4ff', 4, 0.8);
              } else {
                const slideSol = this.surfaceCollider.resolveLandingPose(
                  nextX,
                  u.pos.y + 0.65,
                  nextZ,
                  u.halfW,
                  u.bottomOffset,
                  u.boxNode.rotation.y,
                  SleighAirdropGame.AIRDROP_LANDING_OPTS
                );
                if (slideSol && slideSol.kind === 'stable' && Math.abs(slideSol.position.y - u.pos.y) < 0.55) {
                  u.pos.copy(slideSol.position);
                  u.surfaceNormal.lerp(slideSol.normal, 1 - Math.exp(-dt * 12)).normalize();
                  u.surfaceQuat.setFromUnitVectors(WORLD_UP, u.surfaceNormal);
                  u.landedTag = slideSol.tag;
                  u.resolvedSpotLabel = this.resolveSpotLabel(u);

                  // Delicate snow-plowing puffs while nestling into roof/yard snow
                  if (nextSpd > 0.12) {
                    u.slideTrailAccum += dt * nextSpd;
                    if (u.slideTrailAccum >= 0.14) {
                      u.slideTrailAccum = 0;
                      this.scratchVec.copy(u.pos).addScaledVector(u.surfaceNormal, -u.bottomOffset);
                      this.spawnBurst(this.scratchVec, '#eef7ff', 2, 0.55);
                    }
                  }
                } else if (
                  !isNarrowProp &&
                  slideSol &&
                  (slideSol.kind === 'overhang_slip' || slideSol.kind === 'steep_deflect')
                ) {
                  // Gently rolled past an eave edge -> unhurried soft secondary flutter downward
                  const carrySpd = Math.min(0.36, Math.max(nextSpd, 0.24));
                  const outX = u.slideVel.x * 0.45 + slideSol.pushDir.x * carrySpd * 0.65;
                  const outZ = u.slideVel.z * 0.45 + slideSol.pushDir.z * carrySpd * 0.65;
                  u.state = 'falling';
                  u.settled = false;
                  u.isPostSlipFall = true;
                  u.slopeSlideTime = 0;
                  u.edgePauseTimer = 0.14;
                  u.tumbleVelX = slideSol.pushDir.z * 1.45;
                  u.tumbleVelZ = -slideSol.pushDir.x * 1.45;
                  u.settleOffset.set(0, 0, 0);
                  u.root.scale.set(1, 1, 1);
                  u.vel.set(outX, -0.14, outZ);
                  u.root.position.copy(u.pos);
                  continue;
                } else {
                  // Softly settle in place rather than slipping off narrow props or tiny probe gaps
                  u.slideVel.set(0, 0, 0);
                  u.settled = true;
                }
              }
            }
          }
        }

        // Organic snow-cushion posture: smooth tilt toward roof slope + gentle damped rocking before rest
        const tLand = u.landedTimer;
        if (tLand < 1.35) {
          const rockAng = Math.sin(tLand * 8.2) * Math.exp(-tLand * 3.8) * 0.13 * u.landImpact;
          // Horizontal axis perpendicular to slide/landing direction for natural forward-back nodding rock
          this.scratchAxis.set(-u.landRockDirZ, 0, u.landRockDirX);
          if (this.scratchAxis.lengthSq() > 1e-4) {
            this.scratchAxis.normalize();
            this.scratchQuat.setFromAxisAngle(this.scratchAxis, rockAng);
            this.scratchQuat2.copy(this.scratchQuat).multiply(u.surfaceQuat);
            u.root.quaternion.slerp(this.scratchQuat2, 1 - Math.exp(-dt * 8.5));
          } else {
            u.root.quaternion.slerp(u.surfaceQuat, 1 - Math.exp(-dt * 8.5));
          }
        } else {
          u.root.quaternion.slerp(u.surfaceQuat, 1 - Math.exp(-dt * 10));
        }

        // Soft snow-nestle vertical sink & subtle squash/rebound (replaces stiff rubber-ball abs(sin) bounce!)
        // Max downward sink (-0.022m) stays safely inside resolveLandingPose's +0.034m snow-surface cushion -> 0 clipping!
        const cushionY =
          tLand < 0.85
            ? (-Math.sin(Math.min(1, tLand / 0.22) * Math.PI) * 0.022 +
                Math.sin(tLand * 9.5) * Math.exp(-tLand * 5.2) * 0.026) *
              u.landImpact
            : 0;
        u.root.position.copy(u.pos).add(u.settleOffset).addScaledVector(u.surfaceNormal, cushionY);

        if (u.kind !== 'snowball' || tLand < 2.8) {
          if (tLand < 0.72) {
            const squash = Math.sin(tLand * 11.0) * Math.exp(-tLand * 5.8) * 0.065 * u.landImpact;
            const sy = 1 - squash;
            const sxz = 1 + squash * 0.45;
            u.root.scale.set(sxz, sy, sxz);
          } else {
            u.root.scale.set(1, 1, 1);
          }
        }

        if (u.starCrown) {
          u.starCrown.rotation.y += dt * 2.1;
          u.starCrown.position.y = u.starCrownBaseY + Math.sin(elapsed * 3.8 + u.id) * 0.028;
        }

        // Gentle resting aura pulse (delicate so fine ribbons & foliage stay razor sharp up close)
        const restPulse = 0.88 + Math.sin(elapsed * 3.2 + u.id) * 0.1;
        const restHalo = u.kind === 'golden' ? 1.42 : u.kind === 'snowball' ? 0.96 : 1.05;
        u.halo.scale.set(restHalo * restPulse, restHalo * restPulse, 1);

        // Snowballs melt gently into the snow after resting briefly; real gifts stay on rooftops/yard!
        if (u.kind === 'snowball' && u.landedTimer >= 2.8) {
          const meltT = (u.landedTimer - 2.8) / 0.65;
          u.root.scale.setScalar(Math.max(0.01, 1 - meltT));
          if (meltT >= 1) {
            this.spawnBurst(u.pos, '#d9eeff', 10, 1.4);
            this.removeDropUnit(u);
          }
        }
      } else if (u.state === 'catching') {
        // Quadratic Bezier magnetized swoosh into top-left blind-box badge
        u.catchT += dt / u.catchDur;
        const t = Math.min(1, u.catchT);
        const ease = t * t * (3 - 2 * t);
        const targetW = this.computeWalletTargetWorld(this.walletTargetWorld);

        const omt = 1 - ease;
        u.pos.set(
          omt * omt * u.catchStart.x + 2 * omt * ease * u.catchCtrl.x + ease * ease * targetW.x,
          omt * omt * u.catchStart.y + 2 * omt * ease * u.catchCtrl.y + ease * ease * targetW.y,
          omt * omt * u.catchStart.z + 2 * omt * ease * u.catchCtrl.z + ease * ease * targetW.z
        );
        u.root.position.copy(u.pos);
        u.boxNode.rotation.y += dt * 11.5;
        u.boxNode.rotation.x += dt * 5.2;
        const sc = THREE.MathUtils.lerp(1.18, 0.22, ease);
        u.root.scale.setScalar(sc);

        u.trailAccum += dt;
        while (u.trailAccum >= 0.024) {
          u.trailAccum -= 0.024;
          this.spawnTrailSpark(u.pos, u.kind === 'golden');
        }

        if (t >= 1) {
          this.removeDropUnit(u);
        }
      }
    }

    // 3. Update detached parachutes drifting upward & vanishing
    for (let i = this.detachedChutes.length - 1; i >= 0; i--) {
      const ch = this.detachedChutes[i];
      ch.age += dt;
      ch.node.position.addScaledVector(ch.vel, dt);
      ch.node.rotation.y += dt * 2.2;
      const s = Math.max(0.01, 1 - ch.age / ch.maxAge);
      ch.node.scale.setScalar(s);
      if (ch.age >= ch.maxAge) {
        this.group.remove(ch.node);
        this.detachedChutes.splice(i, 1);
      }
    }

    // 4. Update burst & trail particle pool
    let writeIdx = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= dt * 2.6;
      p.pos.addScaledVector(p.vel, dt);
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const norm = p.age / p.maxAge;
      const alpha = (1 - norm) * Math.min(1, norm * 10);
      this.pPositions[writeIdx * 3] = p.pos.x;
      this.pPositions[writeIdx * 3 + 1] = p.pos.y;
      this.pPositions[writeIdx * 3 + 2] = p.pos.z;
      this.pColors[writeIdx * 3] = p.color.r;
      this.pColors[writeIdx * 3 + 1] = p.color.g;
      this.pColors[writeIdx * 3 + 2] = p.color.b;
      this.pMeta[writeIdx * 3] = p.size * (1 - norm * 0.45);
      this.pMeta[writeIdx * 3 + 1] = alpha;
      this.pMeta[writeIdx * 3 + 2] = Math.sin(elapsed * 14 + p.phase * 6.28) * 0.5 + 0.5;
      writeIdx++;
    }

    for (let i = writeIdx; i < this.maxParticles; i++) {
      this.pMeta[i * 3 + 1] = 0;
    }

    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.aColor.needsUpdate = true;
    this.pGeo.attributes.aMeta.needsUpdate = true;
  }

  dispose(): void {
    this.abort();
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.fxLayerEl.remove();
    this.reportBackdropEl.remove();
    this.pGeo.dispose();
    this.pMat.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    for (const t of this.sharedTextures) t.dispose();
    this.sharedGeos = [];
    this.sharedMats = [];
    this.sharedTextures = [];
  }
}
