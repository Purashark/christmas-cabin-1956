import * as THREE from 'three';
import type { PhotoItem } from '../../types';
import type { PhotoStore } from '../../storage/PhotoStore';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { getSurpriseConfig } from '../../config/surpriseConfig';
import { UI_ICONS } from '../../ui/icons';
import { uiMotion } from '../../ui/UiMotionEngine';

export type TreeOrnamentKind =
  | 'crimsonGold'
  | 'frostSilver'
  | 'candyCane'
  | 'wishPlaque'
  | 'photoGlobe';

export interface SavedTreeOrnament {
  id: string;
  kind: TreeOrnamentKind;
  y: number;
  angle: number;
  wishText?: string;
  photoId?: string;
}

export interface TreeLightUpWaveState {
  active: boolean;
  /** Local tree Y (0.45..3.35) of the ascending golden light wave */
  waveY: number;
  /** 0..1 envelope for bulb/star shimmer boost */
  intensity: number;
  /** 0..1 burst peak when wave crowns the treetop star */
  starPeak: number;
}

export interface TreeDiyCallbacks {
  onStateChange: (active: boolean) => void;
  onOrnamentPlaced: (kind: TreeOrnamentKind, totalCount: number) => void;
  onTreeLitUp: (totalCount: number, isFirstLightUp: boolean) => void;
  onOpenVoucherWallet: () => void;
  onToast: (message: string) => void;
  spawnSparkleBurst: (origin: THREE.Vector3, count: number) => void;
}

interface PlacedOrnamentRuntime {
  data: SavedTreeOrnament;
  anchor: THREE.Group;
  pivot: THREE.Group;
  hitMesh: THREE.Mesh;
  /** Dynamic textures owned by this ornament instance (disposed on remove) */
  ownedTextures: THREE.Texture[];
  /** Optional photo texture ref for photoGlobe so PhotoStore updates refresh cleanly */
  photoFaceMats?: THREE.MeshStandardMaterial[];
  localPos: THREE.Vector3;
  popAge: number;
  swingEnergy: number;
  swingFreq: number;
  phase: number;
  waveTriggered: boolean;
}

const STORAGE_KEY = 'xmas1956_tree_diy_ornaments_v1';
const LIT_FLAG_KEY = 'xmas1956_tree_diy_lit_v1';
const MAX_ORNAMENTS = 24;
const TARGET_LIGHTUP_COUNT = 3;

// Exact BVH-measured outer needle tip profile of christmas_tree_indoor.glb (local Y -> outer radius)
const CANOPY_PROFILE: ReadonlyArray<[number, number]> = [
  [0.48, 0.745],
  [0.85, 0.668],
  [1.25, 0.542],
  [1.65, 0.422],
  [2.05, 0.316],
  [2.45, 0.192],
  [2.75, 0.122],
  [2.98, 0.062],
];

// Existing Round 5 ornaments + 2 tree stockings (treeGroup local coordinates) to prevent clipping
const RESERVED_LOCAL_ANCHORS: ReadonlyArray<[number, number, number]> = [
  [-0.27, 1.44, 0.42],
  [0.23, 1.66, 0.39],
  [0.11, 1.12, 0.60],
  [0.34, 1.88, 0.18],
  [-0.10, 1.98, 0.35],
  [0.46, 1.28, 0.32],
  [0.46, 1.54, 0.13],
  [0.10, 2.36, 0.23],
];

const DEFAULT_WISH_PRESETS = [
  '岁岁平安',
  '永远偏爱',
  '圣诞快乐',
  '满眼是你',
  '冬夜常暖',
  '朝夕相伴',
  '星河常明',
  '平安喜乐',
];

const ORNAMENT_META: ReadonlyArray<{
  kind: TreeOrnamentKind;
  label: string;
  title: string;
  svg: string;
}> = [
  {
    kind: 'crimsonGold',
    label: '酒红球',
    title: '1956 酒红金纹复古玻璃球',
    svg: `<svg class="td-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M6.4 3.4V2.2h3.2v1.2"/><circle cx="8" cy="9.2" r="5"/><path d="M3.4 9.2h9.2"/></svg>`,
  },
  {
    kind: 'frostSilver',
    label: '星银球',
    title: '冰霜星银多切面水晶球',
    svg: `<svg class="td-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3V2h3v1"/><polygon points="8,3.6 12.6,6.4 12.6,11.6 8,14.4 3.4,11.6 3.4,6.4"/><path d="M8 3.6v10.8M3.4 6.4l9.2 5.2M12.6 6.4l-9.2 5.2"/></svg>`,
  },
  {
    kind: 'candyCane',
    label: '拐杖糖',
    title: '红白金丝烤漆拐杖糖',
    svg: `<svg class="td-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M10.8 5.2a2.7 2.7 0 0 0-5.4 0v8.4"/><path d="M5.4 8.2l1.6-.9M5.4 11l1.6-.9"/></svg>`,
  },
  {
    kind: 'wishPlaque',
    label: '心愿牌',
    title: '胡桃木烫金手写心愿牌（支持自定义 2~8 字）',
    svg: `<svg class="td-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2v1.6"/><rect x="2.2" y="4.2" width="11.6" height="8.4" rx="1.6"/><path d="M5 7.4h6M6 10h4"/></svg>`,
  },
  {
    kind: 'photoGlobe',
    label: '合照球',
    title: '封入本地相册照片的透明水晶玻璃球',
    svg: `<svg class="td-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M6.4 3V2h3.2v1"/><circle cx="8" cy="9" r="5.1"/><circle cx="6.7" cy="7.9" r="1"/><path d="M4.4 11.8l2.2-2.2 1.7 1.6 1.6-1.5 1.7 2"/></svg>`,
  },
];

function sampleCanopyOuterR(yVal: number): number {
  if (yVal <= CANOPY_PROFILE[0][0]) return CANOPY_PROFILE[0][1];
  for (let k = 0; k < CANOPY_PROFILE.length - 1; k++) {
    const [y0, r0] = CANOPY_PROFILE[k];
    const [y1, r1] = CANOPY_PROFILE[k + 1];
    if (yVal <= y1) {
      const t = (yVal - y0) / (y1 - y0);
      return THREE.MathUtils.lerp(r0, r1, t);
    }
  }
  return CANOPY_PROFILE[CANOPY_PROFILE.length - 1][1];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * S7: Interactive 1956 Christmas Tree DIY Decorator & Photo Crystal Bauble Studio.
 * - Mounts 5 tactile, physically-swinging 3D ornaments onto the indoor tree canopy.
 * - Provides silky right-drag orbit + wheel zoom around the tree within safe room walls.
 * - Persists user decorations in localStorage and drives a golden spiral light-up ceremony.
 */
export class TreeDiyDecorator {
  /** Initial work camera pose (centered squarely on the indoor pine tree at (-2.42, 0, -2.76)) */
  static readonly WORK_CAMERA_POSE = {
    position: [-0.62, 1.66, -0.92] as [number, number, number],
    target: [-2.42, 1.56, -2.76] as [number, number, number],
    fov: 45,
  };

  private treeGroup: THREE.Group;
  private treeCenter: THREE.Vector3;
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private photoStore: PhotoStore;
  private audio: ChristmasAudioEngine;
  private callbacks: TreeDiyCallbacks;

  private active = false;
  private introLerpPending = false;
  private selectedKind: TreeOrnamentKind = 'crimsonGold';
  private wishText = DEFAULT_WISH_PRESETS[0];
  private wishPresetCursor = 0;
  private selectedPhotoIndex = 0;
  private activePhotos: PhotoItem[] = [];
  private hasTriggeredFirstLightUp = false;
  private rewardChipDismissed = false;

  // Root groups mounted under treeGroup (persist visibly even when DIY mode is closed)
  private ornamentsRoot = new THREE.Group();
  private placed: PlacedOrnamentRuntime[] = [];

  // Raycast canopy proxy + floating 3D placement preview
  private canopyHitMesh!: THREE.Mesh;
  private previewAnchor = new THREE.Group();
  private previewModelHolder = new THREE.Group();
  private previewRingMat!: THREE.MeshBasicMaterial;
  private previewRingMesh!: THREE.Mesh;
  private previewOwnedTextures: THREE.Texture[] = [];
  private previewValid = false;
  private previewCrowded = false;
  private previewLocalY = 1.6;
  private previewAngle = 0.65;

  // Spiral golden light-up ceremony particles
  private lightUpTimer = 0;
  private readonly lightUpDuration = 3.6;
  private lightUpStarBursted = false;
  private spiralGeo!: THREE.BufferGeometry;
  private spiralMat!: THREE.ShaderMaterial;
  private spiralPoints!: THREE.Points;
  private spiralSeeds!: Float32Array;
  private waveState: TreeLightUpWaveState = {
    active: false,
    waveY: 0.45,
    intensity: 0,
    starPeak: 0,
  };

  // Dedicated smooth tree-orbit camera state (right-drag orbit + wheel zoom, wall-safe)
  private orbitAzimuth = 0.78;
  private desiredAzimuth = 0.78;
  private orbitDist = 2.58;
  private desiredDist = 2.58;
  private orbitCamY = 1.66;
  private desiredCamY = 1.66;
  private orbitTargetY = 1.56;
  private desiredTargetY = 1.56;
  private isOrbitDragging = false;
  private lastOrbitPointer = { x: 0, y: 0 };
  private lastClickTime = 0;
  private lastClickOrnamentId = '';

  // Shared PBR resources (created once, zero leaks)
  private sharedGeo: THREE.BufferGeometry[] = [];
  private sharedMat: THREE.Material[] = [];
  private sharedTex: THREE.Texture[] = [];
  private hookGeo!: THREE.BufferGeometry;
  private sphereBaubleGeo!: THREE.SphereGeometry;
  private frostFacetGeo!: THREE.IcosahedronGeometry;
  private caneTubeGeo!: THREE.TubeGeometry;
  private plaqueBoardGeo!: THREE.ExtrudeGeometry;
  private plaqueFaceGeo!: THREE.PlaneGeometry;
  private photoGlobeShellGeo!: THREE.SphereGeometry;
  private photoDiscGeo!: THREE.CircleGeometry;
  private photoFrameTorusGeo!: THREE.TorusGeometry;
  private hitSphereGeo!: THREE.SphereGeometry;

  private brassMat!: THREE.MeshStandardMaterial;
  private silverMat!: THREE.MeshStandardMaterial;
  private velvetRedMat!: THREE.MeshStandardMaterial;
  private crimsonBallMat!: THREE.MeshPhysicalMaterial;
  private frostBallMat!: THREE.MeshPhysicalMaterial;
  private candyCaneMat!: THREE.MeshPhysicalMaterial;
  private walnutWoodMat!: THREE.MeshStandardMaterial;
  private crystalShellMat!: THREE.MeshPhysicalMaterial;
  private snowCapMat!: THREE.MeshStandardMaterial;

  // Scratch objects (zero per-frame alloc)
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpWorld = new THREE.Vector3();

  // DOM (strictly mounted on document.body to never collide with #hud-root)
  private hudStackEl!: HTMLDivElement;
  private kindButtons = new Map<TreeOrnamentKind, HTMLButtonElement>();
  private countTextEl!: HTMLSpanElement;
  private lightUpBtnEl!: HTMLButtonElement;
  private undoBtnEl!: HTMLButtonElement;
  private clearBtnEl!: HTMLButtonElement;
  private subbarEl!: HTMLDivElement;
  private wishSubEl!: HTMLDivElement;
  private wishInputEl!: HTMLInputElement;
  private photoSubEl!: HTMLDivElement;
  private photoThumbEl!: HTMLImageElement;
  private photoNameEl!: HTMLSpanElement;
  private photoFileInputEl!: HTMLInputElement;
  private rewardChipEl!: HTMLDivElement;
  private subtitleEl!: HTMLDivElement;
  private subtitleTextEl!: HTMLSpanElement;
  private subtitleTimer = 0;

  private unsubscribePhotos: () => void;

  constructor(
    treeGroup: THREE.Group,
    treeCenter: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    photoStore: PhotoStore,
    audio: ChristmasAudioEngine,
    callbacks: TreeDiyCallbacks
  ) {
    this.treeGroup = treeGroup;
    this.treeCenter = treeCenter.clone();
    this.camera = camera;
    this.domElement = domElement;
    this.photoStore = photoStore;
    this.audio = audio;
    this.callbacks = callbacks;

    this.ornamentsRoot.name = 'tree_diy_ornaments_root';
    this.treeGroup.add(this.ornamentsRoot);

    this.hasTriggeredFirstLightUp = this.readLitFlag();

    this.initSharedAssets();
    this.buildCanopyHitProxy();
    this.buildPreviewRig();
    this.buildLightUpSpiralFx();
    this.buildHudDom();

    this.activePhotos = this.photoStore.getActivePhotos();
    this.unsubscribePhotos = this.photoStore.subscribe((photos) => {
      this.activePhotos = photos;
      if (this.selectedPhotoIndex >= photos.length) {
        this.selectedPhotoIndex = 0;
      }
      this.refreshPhotoSubbarUi();
      this.refreshAllPhotoGlobes();
      if (this.active && this.selectedKind === 'photoGlobe') {
        this.rebuildPreviewMesh();
      }
    });

    this.restoreSavedOrnaments();
    this.syncHudState();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeo.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMat.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.sharedTex.push(t);
    return t;
  }

  private initSharedAssets(): void {
    // 1. Brass branch hook curving gently back into pine bough
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.013, -0.010),
      new THREE.Vector3(0, 0.008, -0.032),
      new THREE.Vector3(0, -0.005, -0.044),
    ]);
    this.hookGeo = this.trackGeo(new THREE.TubeGeometry(hookCurve, 12, 0.0018, 6, false));
    this.sphereBaubleGeo = this.trackGeo(new THREE.SphereGeometry(0.056, 28, 22));
    this.frostFacetGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.053, 1));
    this.hitSphereGeo = this.trackGeo(new THREE.SphereGeometry(0.082, 10, 8));

    // Candy cane graceful J-hook tube
    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.024, -0.034, 0),
      new THREE.Vector3(0.024, -0.014, 0),
      new THREE.Vector3(0.014, -0.002, 0),
      new THREE.Vector3(-0.006, -0.002, 0),
      new THREE.Vector3(-0.016, -0.018, 0),
      new THREE.Vector3(-0.016, -0.072, 0),
      new THREE.Vector3(-0.016, -0.148, 0),
    ]);
    this.caneTubeGeo = this.trackGeo(new THREE.TubeGeometry(caneCurve, 32, 0.0112, 12, false));

    // 1956 Vintage notched heirloom wooden plaque geometry
    const hw = 0.059;
    const hh = 0.033;
    const cut = 0.009;
    const plaqueShape = new THREE.Shape();
    plaqueShape.moveTo(-hw + cut, hh);
    plaqueShape.lineTo(hw - cut, hh);
    plaqueShape.quadraticCurveTo(hw - cut * 0.25, hh - cut * 0.25, hw, hh - cut);
    plaqueShape.lineTo(hw, -hh + cut);
    plaqueShape.quadraticCurveTo(hw - cut * 0.25, -hh + cut * 0.25, hw - cut, -hh);
    plaqueShape.lineTo(-hw + cut, -hh);
    plaqueShape.quadraticCurveTo(-hw + cut * 0.25, -hh + cut * 0.25, -hw, -hh + cut);
    plaqueShape.lineTo(-hw, hh - cut);
    plaqueShape.quadraticCurveTo(-hw + cut * 0.25, hh - cut * 0.25, -hw + cut, hh);
    plaqueShape.closePath();

    this.plaqueBoardGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(plaqueShape, {
        depth: 0.007,
        bevelEnabled: true,
        bevelThickness: 0.0024,
        bevelSize: 0.0022,
        bevelSegments: 3,
      })
    );
    this.plaqueBoardGeo.translate(0, 0, -0.0035);
    this.plaqueFaceGeo = this.trackGeo(new THREE.PlaneGeometry(0.104, 0.054));

    this.photoGlobeShellGeo = this.trackGeo(new THREE.SphereGeometry(0.062, 30, 22));
    this.photoDiscGeo = this.trackGeo(new THREE.CircleGeometry(0.0465, 32));
    this.photoFrameTorusGeo = this.trackGeo(new THREE.TorusGeometry(0.0475, 0.0032, 10, 32));

    // Shared PBR materials (strictly below 1.08 bloom threshold)
    this.brassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d4a652',
        metalness: 0.86,
        roughness: 0.26,
      })
    );
    this.silverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dde6f0',
        metalness: 0.88,
        roughness: 0.22,
      })
    );
    this.velvetRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#88161e',
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    this.walnutWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3f2416',
        roughness: 0.64,
        metalness: 0.06,
      })
    );
    this.snowCapMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#eef5fc',
        roughness: 0.88,
        metalness: 0.02,
      })
    );

    // 1956 Crimson & Gold Filigree Ball Texture
    const crimsonTex = this.trackTex(this.createCrimsonGoldTexture());
    this.crimsonBallMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: crimsonTex,
        color: '#ffffff',
        metalness: 0.28,
        roughness: 0.20,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
        emissive: '#38090c',
        emissiveIntensity: 0.16,
      })
    );

    // Frost Starlight Silver Faceted Bauble Material
    this.frostBallMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#d8e7f6',
        metalness: 0.72,
        roughness: 0.18,
        clearcoat: 0.86,
        clearcoatRoughness: 0.10,
        flatShading: true,
        emissive: '#88b2dc',
        emissiveIntensity: 0.20,
      })
    );

    // Candy Cane Red/Cream/Gold Spiral Glaze Texture
    const caneTex = this.trackTex(this.createCandyCaneTexture());
    this.candyCaneMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: caneTex,
        color: '#ffffff',
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 0.94,
        clearcoatRoughness: 0.08,
      })
    );

    // Crystal Photo Globe Outer Glass Shell
    this.crystalShellMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f2f8ff',
        transparent: true,
        opacity: 0.24,
        roughness: 0.05,
        metalness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
      })
    );
  }

  private createCrimsonGoldTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    // Deep 1956 burgundy lacquer vertical subtle shading
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#6a0e16');
    grad.addColorStop(0.5, '#921721');
    grad.addColorStop(1, '#580b12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Delicate antique gold equatorial double bands
    ctx.strokeStyle = 'rgba(232, 194, 108, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.34);
    ctx.lineTo(w, h * 0.34);
    ctx.moveTo(0, h * 0.66);
    ctx.lineTo(w, h * 0.66);
    ctx.stroke();

    // Diamond trellis & vintage 4-point gold stars around equator
    const cols = 8;
    const step = w / cols;
    ctx.strokeStyle = 'rgba(236, 198, 114, 0.68)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < cols; i++) {
      const cx = (i + 0.5) * step;
      const cy = h * 0.5;
      // Diamond outline
      ctx.beginPath();
      ctx.moveTo(cx, cy - 34);
      ctx.lineTo(cx + step * 0.44, cy);
      ctx.lineTo(cx, cy + 34);
      ctx.lineTo(cx - step * 0.44, cy);
      ctx.closePath();
      ctx.stroke();

      // 4-point heirloom gold star inside diamond
      ctx.fillStyle = '#efd082';
      ctx.beginPath();
      for (let s = 0; s < 8; s++) {
        const ang = (s * Math.PI) / 4;
        const r = s % 2 === 0 ? 15 : 4.2;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Tiny pearl dots flanking the upper/lower bands
      ctx.fillStyle = 'rgba(248, 224, 162, 0.85)';
      ctx.beginPath();
      ctx.arc(cx, h * 0.25, 3.0, 0, Math.PI * 2);
      ctx.arc(cx, h * 0.75, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  private createCandyCaneTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f8f1e4';
    ctx.fillRect(0, 0, size, size);

    for (let i = -size; i < size * 2; i += 48) {
      // Rich crimson stripe
      ctx.fillStyle = '#a41620';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 20, 0);
      ctx.lineTo(i + 20 + size, size);
      ctx.lineTo(i + size, size);
      ctx.closePath();
      ctx.fill();

      // Thin antique gold pinstripe
      ctx.fillStyle = '#d8ae56';
      ctx.beginPath();
      ctx.moveTo(i + 24, 0);
      ctx.lineTo(i + 28, 0);
      ctx.lineTo(i + 28 + size, size);
      ctx.lineTo(i + 24 + size, size);
      ctx.closePath();
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.2, 4.4);
    return tex;
  }

  private createWishPlaqueTexture(text: string): THREE.CanvasTexture {
    const w = 512;
    const h = 266;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    // Rich dark walnut wood grain base
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#361d11');
    bg.addColorStop(0.5, '#482919');
    bg.addColorStop(1, '#2d170d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal wood fibers
    ctx.strokeStyle = 'rgba(20, 8, 3, 0.24)';
    ctx.lineWidth = 1.5;
    for (let y = 10; y < h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(y * 0.13) * 2);
      ctx.bezierCurveTo(w * 0.35, y - 3, w * 0.68, y + 4, w, y);
      ctx.stroke();
    }

    // Double hairline antique gold frame
    ctx.strokeStyle = 'rgba(232, 194, 110, 0.78)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = 'rgba(232, 194, 110, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(27, 27, w - 54, h - 54);

    // Tiny corner diamonds
    const corners: Array<[number, number]> = [
      [34, 34],
      [w - 34, 34],
      [34, h - 34],
      [w - 34, h - 34],
    ];
    ctx.fillStyle = '#e7c270';
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Header date micro-engraving
    ctx.fillStyle = 'rgba(235, 200, 126, 0.62)';
    ctx.font = '500 18px "Playfair Display", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('· 1956 ·', w * 0.5, 56);

    // Main hot-foil serif calligraphy wish text
    const safeText = (text.trim() || '岁岁平安').slice(0, 8);
    const len = Array.from(safeText).length;
    const fontSize = len <= 4 ? 76 : len <= 6 ? 60 : 48;
    ctx.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", "STSong", Georgia, serif`;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    const textGrad = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.76);
    textGrad.addColorStop(0, '#fff2c9');
    textGrad.addColorStop(0.55, '#ecc46e');
    textGrad.addColorStop(1, '#c7963c');
    ctx.fillStyle = textGrad;
    ctx.fillText(safeText, w * 0.5, h * 0.56);

    // Footer subtle hairline ornament
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(232, 194, 110, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h - 46);
    ctx.lineTo(w * 0.66, h - 46);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createCircularPhotoTexture(photo: PhotoItem | undefined): THREE.CanvasTexture {
    const size = 384;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    const drawPlaceholder = () => {
      const g = ctx.createRadialGradient(size * 0.45, size * 0.4, 24, size * 0.5, size * 0.5, size * 0.52);
      g.addColorStop(0, '#3e2920');
      g.addColorStop(1, '#1a2720');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#e7c170';
      ctx.font = '600 28px "Noto Serif SC", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1956', size * 0.5, size * 0.46);
      ctx.font = '400 20px "Noto Serif SC", Georgia, serif';
      ctx.fillStyle = 'rgba(246, 224, 176, 0.8)';
      ctx.fillText('珍藏瞬间', size * 0.5, size * 0.58);
    };

    drawPlaceholder();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    if (photo?.dataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.clearRect(0, 0, size, size);
        // Center-crop cover so portrait & landscape photos never stretch
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) * 0.5;
        const sy = (img.height - minSide) * 0.5;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        // Subtle 1956 warm heirloom vignette around circle edge
        const vig = ctx.createRadialGradient(
          size * 0.5,
          size * 0.5,
          size * 0.30,
          size * 0.5,
          size * 0.5,
          size * 0.50
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(0.84, 'rgba(30,16,8,0.12)');
        vig.addColorStop(1, 'rgba(20,10,5,0.42)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, size, size);

        // Delicate gold inner rim
        ctx.strokeStyle = 'rgba(240, 206, 130, 0.55)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(size * 0.5, size * 0.5, size * 0.48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        tex.needsUpdate = true;
      };
      img.src = photo.dataUrl;
    }

    return tex;
  }

  private createVelvetRibbonBow(scale = 1): THREE.Group {
    const bow = new THREE.Group();
    const loopGeo = new THREE.TorusGeometry(0.014 * scale, 0.0042 * scale, 8, 16);
    const leftLoop = new THREE.Mesh(loopGeo, this.velvetRedMat);
    leftLoop.position.set(-0.013 * scale, 0.002 * scale, 0.002 * scale);
    leftLoop.scale.set(1.15, 0.72, 0.62);
    leftLoop.rotation.z = 0.24;

    const rightLoop = new THREE.Mesh(loopGeo, this.velvetRedMat);
    rightLoop.position.set(0.013 * scale, 0.002 * scale, 0.002 * scale);
    rightLoop.scale.set(1.15, 0.72, 0.62);
    rightLoop.rotation.z = -0.24;

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.0068 * scale, 8, 8), this.velvetRedMat);
    knot.position.set(0, 0, 0.003 * scale);

    const tailGeo = new THREE.BoxGeometry(0.007 * scale, 0.024 * scale, 0.0025 * scale);
    const tailL = new THREE.Mesh(tailGeo, this.velvetRedMat);
    tailL.position.set(-0.008 * scale, -0.014 * scale, 0.002 * scale);
    tailL.rotation.z = -0.22;
    const tailR = new THREE.Mesh(tailGeo, this.velvetRedMat);
    tailR.position.set(0.008 * scale, -0.014 * scale, 0.002 * scale);
    tailR.rotation.z = 0.22;

    bow.add(leftLoop, rightLoop, knot, tailL, tailR);
    return bow;
  }

  private buildOrnamentVisual(
    kind: TreeOrnamentKind,
    wishText: string,
    photo: PhotoItem | undefined,
    isPreview: boolean
  ): {
    root: THREE.Group;
    ownedTextures: THREE.Texture[];
    photoFaceMats?: THREE.MeshStandardMaterial[];
  } {
    const root = new THREE.Group();
    const ownedTextures: THREE.Texture[] = [];
    let photoFaceMats: THREE.MeshStandardMaterial[] | undefined;

    // Tiny top wire eye connecting to branch hook
    const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0018, 6, 14), this.brassMat);
    eyeRing.position.set(0, -0.006, 0);
    root.add(eyeRing);

    if (kind === 'crimsonGold') {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.015, 14), this.brassMat);
      cap.position.set(0, -0.020, 0);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0025, 8, 16), this.brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, -0.027, 0);

      const ball = new THREE.Mesh(this.sphereBaubleGeo, this.crimsonBallMat);
      ball.position.set(0, -0.080, 0);
      ball.castShadow = !isPreview;

      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.022, 10), this.brassMat);
      finial.rotation.x = Math.PI;
      finial.position.set(0, -0.145, 0);

      root.add(cap, collar, ball, finial);
    } else if (kind === 'frostSilver') {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.014, 12), this.silverMat);
      cap.position.set(0, -0.020, 0);

      const facetBall = new THREE.Mesh(this.frostFacetGeo, this.frostBallMat);
      facetBall.position.set(0, -0.078, 0);
      facetBall.castShadow = !isPreview;

      // Delicate silver orbital halo ring with 6 crystal bead accents
      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.060, 0.0018, 8, 28), this.silverMat);
      orbitRing.position.set(0, -0.078, 0);
      orbitRing.rotation.set(Math.PI * 0.42, 0.25, 0.18);

      const dropBead = new THREE.Mesh(new THREE.OctahedronGeometry(0.010, 0), this.silverMat);
      dropBead.position.set(0, -0.142, 0);
      dropBead.scale.set(0.85, 1.35, 0.85);

      root.add(cap, facetBall, orbitRing, dropBead);
    } else if (kind === 'candyCane') {
      const cane = new THREE.Mesh(this.caneTubeGeo, this.candyCaneMat);
      cane.position.set(0.004, -0.012, 0);
      cane.rotation.z = 0.08;
      cane.castShadow = !isPreview;

      const bow = this.createVelvetRibbonBow(0.95);
      bow.position.set(-0.012, -0.056, 0.011);

      root.add(cane, bow);
    } else if (kind === 'wishPlaque') {
      const ribbonCord = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.032, 6), this.velvetRedMat);
      ribbonCord.position.set(0, -0.024, 0);

      const bow = this.createVelvetRibbonBow(0.82);
      bow.position.set(0, -0.038, 0.007);

      const board = new THREE.Mesh(this.plaqueBoardGeo, this.walnutWoodMat);
      board.position.set(0, -0.075, 0);
      board.castShadow = !isPreview;

      const brassPin = new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0016, 6, 12), this.brassMat);
      brassPin.position.set(0, -0.041, 0);

      const tex = this.createWishPlaqueTexture(wishText);
      ownedTextures.push(tex);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffd990'),
        emissiveIntensity: 0.22,
        roughness: 0.56,
        metalness: 0.14,
      });

      const frontFace = new THREE.Mesh(this.plaqueFaceGeo, faceMat);
      frontFace.position.set(0, -0.075, 0.0064);
      const backFace = new THREE.Mesh(this.plaqueFaceGeo, faceMat);
      backFace.position.set(0, -0.075, -0.0064);
      backFace.rotation.y = Math.PI;

      root.add(ribbonCord, brassPin, bow, board, frontFace, backFace);
    } else {
      // photoGlobe: Clear physical glass sphere housing a framed double-sided circular photo + micro snow base
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.016, 16), this.brassMat);
      cap.position.set(0, -0.021, 0);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0026, 8, 18), this.brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, -0.029, 0);

      const bow = this.createVelvetRibbonBow(0.76);
      bow.position.set(0, -0.026, 0.015);

      const centerY = -0.090;
      const photoTex = this.createCircularPhotoTexture(photo);
      ownedTextures.push(photoTex);

      const faceMat = new THREE.MeshStandardMaterial({
        map: photoTex,
        emissiveMap: photoTex,
        emissive: new THREE.Color('#fff0d8'),
        emissiveIntensity: 0.28,
        roughness: 0.36,
        metalness: 0.04,
      });
      photoFaceMats = [faceMat];

      const frontPhoto = new THREE.Mesh(this.photoDiscGeo, faceMat);
      frontPhoto.position.set(0, centerY, 0.0022);
      const backPhoto = new THREE.Mesh(this.photoDiscGeo, faceMat);
      backPhoto.position.set(0, centerY, -0.0022);
      backPhoto.rotation.y = Math.PI;

      const frameRing = new THREE.Mesh(this.photoFrameTorusGeo, this.brassMat);
      frameRing.position.set(0, centerY, 0);

      // Gentle miniature snow cushion inside bottom of glass globe
      const snowBase = new THREE.Mesh(
        new THREE.SphereGeometry(0.056, 16, 10, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28),
        this.snowCapMat
      );
      snowBase.position.set(0, centerY, 0);

      const glassShell = new THREE.Mesh(this.photoGlobeShellGeo, this.crystalShellMat);
      glassShell.position.set(0, centerY, 0);
      glassShell.renderOrder = 5;

      // Tiny brass drop under crystal globe
      const baseBead = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), this.brassMat);
      baseBead.position.set(0, centerY - 0.064, 0);

      root.add(cap, collar, bow, frontPhoto, backPhoto, frameRing, snowBase, glassShell, baseBead);
    }

    if (isPreview) {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
    }

    return { root, ownedTextures, photoFaceMats };
  }

  private buildCanopyHitProxy(): void {
    const lathePts: THREE.Vector2[] = [];
    for (const [y, r] of CANOPY_PROFILE) {
      lathePts.push(new THREE.Vector2(r + 0.016, y));
    }
    const geo = this.trackGeo(new THREE.LatheGeometry(lathePts, 32));
    const mat = this.trackMat(
      new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        transparent: true,
        opacity: 0,
        side: THREE.FrontSide,
      })
    );
    this.canopyHitMesh = new THREE.Mesh(geo, mat);
    this.canopyHitMesh.name = 'tree_diy_canopy_hit_proxy';
    this.canopyHitMesh.visible = false;
    this.treeGroup.add(this.canopyHitMesh);
  }

  private buildPreviewRig(): void {
    this.previewAnchor.name = 'tree_diy_preview_anchor';
    this.previewAnchor.visible = false;

    const hook = new THREE.Mesh(this.hookGeo, this.brassMat);
    this.previewAnchor.add(hook);

    this.previewRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#f2cc78',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.previewRingMesh = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.062, 0.072, 32)),
      this.previewRingMat
    );
    this.previewRingMesh.position.set(0, -0.078, 0.048);
    this.previewAnchor.add(this.previewRingMesh);

    this.previewAnchor.add(this.previewModelHolder);
    this.treeGroup.add(this.previewAnchor);
  }

  private rebuildPreviewMesh(): void {
    while (this.previewModelHolder.children.length > 0) {
      this.previewModelHolder.remove(this.previewModelHolder.children[0]);
    }
    for (const t of this.previewOwnedTextures) {
      t.dispose();
    }
    this.previewOwnedTextures = [];

    const photo = this.activePhotos[this.selectedPhotoIndex];
    const built = this.buildOrnamentVisual(this.selectedKind, this.wishText, photo, true);
    this.previewOwnedTextures = built.ownedTextures;
    this.previewModelHolder.add(built.root);
  }

  private buildLightUpSpiralFx(): void {
    const count = 156;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3); // x: heightFrac(0..1), y: strand(0/1), z: sizeMul
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      seeds[i * 3] = f;
      seeds[i * 3 + 1] = i % 2;
      seeds[i * 3 + 2] = 0.75 + (i % 5) * 0.14;
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0.5;
      positions[i * 3 + 2] = 0;
    }
    this.spiralSeeds = seeds;
    this.spiralGeo = this.trackGeo(new THREE.BufferGeometry());
    this.spiralGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.spiralGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
    this.spiralGeo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(count).fill(0), 1));

    const initVh = Math.max(1, window.innerHeight * Math.min(window.devicePixelRatio || 1, 2));
    this.spiralMat = this.trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uViewportHeight: { value: initVh },
          uColorInner: { value: new THREE.Color('#fff4cf') },
          uColorOuter: { value: new THREE.Color('#e8b858') },
        },
        vertexShader: /* glsl */ `
          attribute float aSize;
          attribute float aAlpha;
          uniform float uViewportHeight;
          varying float vAlpha;
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            float projH = uViewportHeight * 0.5 * projectionMatrix[1][1];
            gl_PointSize = clamp(aSize * 0.095 * projH / max(0.35, -mvPosition.z), 3.0, 56.0);
            vAlpha = aAlpha;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColorInner;
          uniform vec3 uColorOuter;
          varying float vAlpha;
          void main() {
            if (vAlpha <= 0.005) discard;
            vec2 uv = gl_PointCoord - 0.5;
            float r = length(uv) * 2.0;
            if (r > 1.0) discard;
            float core = exp(-r * r * 11.0);
            float halo = pow(max(0.0, 1.0 - r), 2.3) * 0.65;
            float star = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 5.0)
                        + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 5.0)) * 0.24 * (1.0 - r);
            float k = clamp(core + halo + star, 0.0, 1.0);
            vec3 col = mix(uColorOuter, uColorInner, core);
            gl_FragColor = vec4(col * k * vAlpha, k * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    this.spiralPoints = new THREE.Points(this.spiralGeo, this.spiralMat);
    this.spiralPoints.name = 'tree_diy_lightup_spiral';
    this.spiralPoints.frustumCulled = false;
    this.spiralPoints.renderOrder = 6;
    this.spiralPoints.visible = false;
    this.treeGroup.add(this.spiralPoints);
  }

  /** Build 1956 native deep-pine velvet & hairline antique-gold slim capsule HUD (mounted on document.body) */
  private buildHudDom(): void {
    const stack = document.createElement('div');
    stack.className = 'td-hud-stack';

    const kindBtnsHtml = ORNAMENT_META.map(
      (item) => `
        <button type="button" class="td-seg-btn" data-td-kind="${item.kind}" data-lg-sound="none" data-lg-icon-anim="pop" title="${item.title}">
          ${item.svg}<span>${item.label}</span>
        </button>
      `
    ).join('');

    stack.innerHTML = `
      <div class="td-hud lg-surface" role="toolbar" aria-label="装饰圣诞树工具栏">
        <span class="td-brand">
          <span class="td-brand-dot" aria-hidden="true"></span>
          <span class="td-brand-ico">${UI_ICONS.ornament}</span>
          <span class="td-brand-name">装饰圣诞树</span>
        </span>
        <span class="td-sep" aria-hidden="true"></span>
        <div class="td-kind-group" role="radiogroup" aria-label="选择挂饰款式" data-lg-group="td-kind" data-lg-pill="crimson">
          ${kindBtnsHtml}
        </div>
        <span class="td-sep" aria-hidden="true"></span>
        <div class="td-action-group">
          <span class="td-count" id="td-count" title="已亲手挂上的圣诞树挂饰">0/${TARGET_LIGHTUP_COUNT}</span>
          <button type="button" class="td-act-btn td-light-btn" id="td-light-btn" data-lg-sound="none" data-lg-icon-anim="pop" title="挂满 3 件点亮专属圣诞树星尘浪潮">
            ${UI_ICONS.sparkle}
            <span>点亮</span>
          </button>
          <button type="button" class="td-icon-btn" id="td-undo-btn" data-lg-sound="none" title="撤销最近挂上的 1 件" aria-label="撤销最近挂上的 1 件">
            ${UI_ICONS.undo}
          </button>
          <button type="button" class="td-icon-btn" id="td-clear-btn" data-lg-sound="none" title="清空已挂 DIY 挂饰" aria-label="清空已挂 DIY 挂饰">
            ${UI_ICONS.trash}
          </button>
        </div>
        <span class="td-sep" aria-hidden="true"></span>
        <button type="button" class="td-exit-btn" id="td-exit-btn" title="退出装饰圣诞树（Esc）" aria-label="退出装饰圣诞树">
          ${UI_ICONS.close}
        </button>
      </div>

      <div class="td-subbar lg-surface" id="td-subbar">
        <div class="td-sub-wish" id="td-sub-wish">
          <span class="td-sub-label">烫金心愿</span>
          <input type="text" id="td-wish-input" class="td-wish-input" maxlength="8" placeholder="输入 2~8 字心愿" value="${escapeHtml(this.wishText)}" />
          <button type="button" class="td-sub-btn" id="td-wish-roll" data-lg-sound="none" data-lg-icon-anim="pop" title="随机切换一句复古圣诞心愿">${UI_ICONS.shuffle}<span>换一句</span></button>
        </div>
        <div class="td-sub-photo" id="td-sub-photo">
          <img id="td-photo-thumb" class="td-photo-thumb" alt="当前水晶球照片" />
          <span id="td-photo-name" class="td-photo-name">圣诞记忆</span>
          <button type="button" class="td-sub-arrow" id="td-photo-prev" data-lg-sound="none" title="上一张相册照片" aria-label="上一张">
            ${UI_ICONS.chevronLeft}
          </button>
          <button type="button" class="td-sub-arrow" id="td-photo-next" data-lg-sound="none" title="下一张相册照片" aria-label="下一张">
            ${UI_ICONS.chevronRight}
          </button>
          <button type="button" class="td-sub-btn" id="td-photo-upload" title="上传本地合照装入透明水晶玻璃球">${UI_ICONS.upload}<span>上传照片</span></button>
          <input type="file" id="td-photo-file" accept="image/*" style="display:none" />
        </div>
      </div>

      <div class="td-reward-chip lg-surface" id="td-reward-chip">
        <span class="td-reward-star" aria-hidden="true">${UI_ICONS.sparkle}</span>
        <span class="td-reward-label">已点亮专属圣诞树 · 收获鎏金圣诞拉炮</span>
        <button type="button" class="td-reward-open-btn" id="td-reward-open" data-lg-spark="gold" data-lg-icon-anim="pop">${UI_ICONS.gift}<span>去拉拉炮</span></button>
        <button type="button" class="td-reward-close" id="td-reward-close" title="收起" aria-label="收起">${UI_ICONS.close}</button>
      </div>
    `;
    document.body.appendChild(stack);
    this.hudStackEl = stack;

    stack.querySelectorAll<HTMLButtonElement>('[data-td-kind]').forEach((btn) => {
      const kind = btn.dataset.tdKind as TreeOrnamentKind;
      this.kindButtons.set(kind, btn);
      btn.addEventListener('click', () => {
        this.selectKind(kind);
      });
    });

    this.countTextEl = stack.querySelector('#td-count')!;
    this.lightUpBtnEl = stack.querySelector('#td-light-btn')!;
    this.undoBtnEl = stack.querySelector('#td-undo-btn')!;
    this.clearBtnEl = stack.querySelector('#td-clear-btn')!;
    this.subbarEl = stack.querySelector('#td-subbar')!;
    this.wishSubEl = stack.querySelector('#td-sub-wish')!;
    this.wishInputEl = stack.querySelector('#td-wish-input')!;
    this.photoSubEl = stack.querySelector('#td-sub-photo')!;
    this.photoThumbEl = stack.querySelector('#td-photo-thumb')!;
    this.photoNameEl = stack.querySelector('#td-photo-name')!;
    this.photoFileInputEl = stack.querySelector('#td-photo-file')!;
    this.rewardChipEl = stack.querySelector('#td-reward-chip')!;

    this.lightUpBtnEl.addEventListener('click', () => {
      if (this.placed.length < TARGET_LIGHTUP_COUNT) {
        this.showSubtitle(`再亲手挂上 ${TARGET_LIGHTUP_COUNT - this.placed.length} 件挂饰，即可点亮专属圣诞树`, 3.2);
        return;
      }
      this.triggerLightUpShow();
    });

    this.undoBtnEl.addEventListener('click', () => this.undoLast());
    this.clearBtnEl.addEventListener('click', () => this.clearAll());
    stack.querySelector('#td-exit-btn')!.addEventListener('click', () => this.stop(false));

    this.wishInputEl.addEventListener('input', () => {
      const val = this.wishInputEl.value.slice(0, 8);
      this.wishText = val.trim() || '岁岁平安';
      if (this.active && this.selectedKind === 'wishPlaque') {
        this.rebuildPreviewMesh();
      }
    });
    // Prevent scene keyboard shortcuts while typing wish text
    this.wishInputEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') {
        e.stopPropagation();
      } else {
        this.wishInputEl.blur();
      }
    });

    stack.querySelector('#td-wish-roll')!.addEventListener('click', () => {
      this.wishPresetCursor = (this.wishPresetCursor + 1) % DEFAULT_WISH_PRESETS.length;
      this.wishText = DEFAULT_WISH_PRESETS[this.wishPresetCursor];
      this.wishInputEl.value = this.wishText;
      this.audio.playOrnamentTap('wood');
      if (this.active && this.selectedKind === 'wishPlaque') {
        this.rebuildPreviewMesh();
      }
    });

    stack.querySelector('#td-photo-prev')!.addEventListener('click', () => {
      if (this.activePhotos.length === 0) return;
      this.selectedPhotoIndex = (this.selectedPhotoIndex - 1 + this.activePhotos.length) % this.activePhotos.length;
      this.refreshPhotoSubbarUi();
      this.audio.playOrnamentTap('glass');
      if (this.active && this.selectedKind === 'photoGlobe') {
        this.rebuildPreviewMesh();
      }
    });

    stack.querySelector('#td-photo-next')!.addEventListener('click', () => {
      if (this.activePhotos.length === 0) return;
      this.selectedPhotoIndex = (this.selectedPhotoIndex + 1) % this.activePhotos.length;
      this.refreshPhotoSubbarUi();
      this.audio.playOrnamentTap('glass');
      if (this.active && this.selectedKind === 'photoGlobe') {
        this.rebuildPreviewMesh();
      }
    });

    stack.querySelector('#td-photo-upload')!.addEventListener('click', () => {
      this.photoFileInputEl.value = '';
      this.photoFileInputEl.click();
    });

    this.photoFileInputEl.addEventListener('change', async () => {
      const files = this.photoFileInputEl.files;
      if (!files || files.length === 0) return;
      const added = await this.photoStore.addFiles(files);
      if (added.length > 0) {
        this.selectedPhotoIndex = 0;
        this.refreshPhotoSubbarUi();
        if (this.active && this.selectedKind === 'photoGlobe') {
          this.rebuildPreviewMesh();
        }
        this.audio.playSparkleChime();
        this.showSubtitle(`已将「${added[0].title}」封入水晶玻璃球，点树冠即可挂上`, 3.6);
      }
    });

    stack.querySelector('#td-reward-open')!.addEventListener('click', () => {
      this.callbacks.onOpenVoucherWallet();
    });
    stack.querySelector('#td-reward-close')!.addEventListener('click', () => {
      this.rewardChipDismissed = true;
      this.rewardChipEl.classList.remove('visible');
    });

    // Borderless 1956 cinema subtitle at bottom (auto-fades via CSS class)
    const sub = document.createElement('div');
    sub.className = 'td-subtitle';
    sub.innerHTML = `<span class="td-subtitle-ornament" aria-hidden="true">${UI_ICONS.sparkle}</span><span class="td-subtitle-text"></span>`;
    document.body.appendChild(sub);
    this.subtitleEl = sub;
    this.subtitleTextEl = sub.querySelector('.td-subtitle-text')!;
  }

  private showSubtitle(text: string, duration = 3.4): void {
    this.subtitleTextEl.textContent = text;
    this.subtitleEl.classList.add('visible');
    this.subtitleTimer = duration;
  }

  private hideSubtitle(): void {
    this.subtitleTimer = 0;
    this.subtitleEl.classList.remove('visible');
  }

  private selectKind(kind: TreeOrnamentKind): void {
    this.selectedKind = kind;
    this.syncHudState();
    requestAnimationFrame(() => uiMotion.syncScope(this.hudStackEl, false));
    this.rebuildPreviewMesh();
    this.audio.playOrnamentTap(kind === 'wishPlaque' ? 'wood' : 'glass');
  }

  private refreshPhotoSubbarUi(): void {
    const photo = this.activePhotos[this.selectedPhotoIndex];
    if (!photo) {
      this.photoThumbEl.removeAttribute('src');
      this.photoThumbEl.style.display = 'none';
      this.photoNameEl.textContent = '暂无照片 · 点右侧上传';
      return;
    }
    this.photoThumbEl.style.display = '';
    this.photoThumbEl.src = photo.dataUrl;
    const total = this.activePhotos.length;
    const shortTitle = photo.title.length > 10 ? `${photo.title.slice(0, 10)}…` : photo.title;
    this.photoNameEl.textContent = `${shortTitle} (${this.selectedPhotoIndex + 1}/${total})`;
  }

  private syncHudState(): void {
    for (const [k, btn] of this.kindButtons.entries()) {
      btn.classList.toggle('active', k === this.selectedKind);
    }
    const count = this.placed.length;
    this.countTextEl.textContent =
      count >= TARGET_LIGHTUP_COUNT ? `${count} 件` : `${count}/${TARGET_LIGHTUP_COUNT}`;
    this.countTextEl.classList.toggle('ready', count >= TARGET_LIGHTUP_COUNT);
    this.lightUpBtnEl.classList.toggle('ready', count >= TARGET_LIGHTUP_COUNT);
    this.undoBtnEl.disabled = count === 0;
    this.clearBtnEl.disabled = count === 0;

    const needSub = this.selectedKind === 'wishPlaque' || this.selectedKind === 'photoGlobe';
    this.subbarEl.classList.toggle('visible', needSub);
    this.wishSubEl.style.display = this.selectedKind === 'wishPlaque' ? 'inline-flex' : 'none';
    this.photoSubEl.style.display = this.selectedKind === 'photoGlobe' ? 'inline-flex' : 'none';
    if (this.selectedKind === 'photoGlobe') {
      this.refreshPhotoSubbarUi();
    }

    const showReward = this.hasTriggeredFirstLightUp && !this.rewardChipDismissed;
    this.rewardChipEl.classList.toggle('visible', showReward);
  }

  isActive(): boolean {
    return this.active;
  }

  /** Called by InteriorSpace once the intro camera lerp reaches WORK_CAMERA_POSE */
  notifyIntroCameraArrived(): void {
    if (!this.active) return;
    this.introLerpPending = false;
    this.syncOrbitFromCurrentCamera();
  }

  private syncOrbitFromCurrentCamera(): void {
    const dx = this.camera.position.x - this.treeCenter.x;
    const dz = this.camera.position.z - this.treeCenter.z;
    this.orbitAzimuth = Math.atan2(dx, dz);
    this.desiredAzimuth = this.orbitAzimuth;
    this.orbitDist = THREE.MathUtils.clamp(Math.hypot(dx, dz), 1.48, 3.45);
    this.desiredDist = this.orbitDist;
    this.orbitCamY = THREE.MathUtils.clamp(this.camera.position.y, 0.92, 2.68);
    this.desiredCamY = this.orbitCamY;
    this.orbitTargetY = 1.56;
    this.desiredTargetY = 1.56;
  }

  start(): boolean {
    if (this.active) return true;
    this.active = true;
    this.introLerpPending = true;
    this.canopyHitMesh.visible = true;
    this.previewValid = false;
    this.previewAnchor.visible = false;

    this.rebuildPreviewMesh();
    this.syncHudState();
    this.hudStackEl.classList.add('visible');
    requestAnimationFrame(() => uiMotion.syncScope(this.hudStackEl, true));

    this.domElement.addEventListener('pointermove', this.onPointerMove);
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);

    const cfg = getSurpriseConfig();
    const intro =
      this.placed.length === 0
        ? `左键轻点松枝亲手挂上装饰 · 右键拖拽绕树赏景 · 挂满 3 件点亮${cfg.recipientName}的专属圣诞树`
        : `左键继续添置挂饰 · 双击已有挂饰可摘下 · 右键拖拽绕树细赏`;
    this.showSubtitle(intro, 4.4);
    this.audio.playOrnamentTap('glass');
    this.callbacks.onStateChange(true);
    return true;
  }

  stop(immediate = false): boolean {
    if (!this.active) return false;
    this.active = false;
    this.introLerpPending = false;
    this.isOrbitDragging = false;
    this.canopyHitMesh.visible = false;
    this.previewAnchor.visible = false;
    this.previewValid = false;

    this.hudStackEl.classList.remove('visible');
    this.hideSubtitle();

    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.domElement.style.cursor = '';

    if (!immediate) {
      this.audio.playOrnamentTap('wood');
    }
    this.callbacks.onStateChange(false);
    return true;
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (this.active) e.preventDefault();
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private computeCanopyLocalPoint(y: number, angle: number, extraOut = 0.036): THREE.Vector3 {
    const r = sampleCanopyOuterR(y) + extraOut;
    return new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
  }

  private isPositionCrowded(localPos: THREE.Vector3): boolean {
    for (const [rx, ry, rz] of RESERVED_LOCAL_ANCHORS) {
      const d = Math.hypot(localPos.x - rx, localPos.y - ry, localPos.z - rz);
      if (d < 0.145) return true;
    }
    for (const item of this.placed) {
      if (item.localPos.distanceTo(localPos) < 0.132) return true;
    }
    return false;
  }

  private raycastPlacedOrnament(): PlacedOrnamentRuntime | null {
    if (this.placed.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.placed.map((p) => p.hitMesh),
      false
    );
    if (hits.length === 0) return null;
    const hitObj = hits[0].object;
    return this.placed.find((p) => p.hitMesh === hitObj) ?? null;
  }

  private updatePreviewFromPointer(e: PointerEvent): void {
    this.updatePointerNdc(e);

    // If hovering an already-placed DIY ornament, hide placement preview so user can gently poke/remove it
    const hoveredExisting = this.raycastPlacedOrnament();
    if (hoveredExisting) {
      this.previewValid = false;
      this.previewAnchor.visible = false;
      this.domElement.style.cursor = 'pointer';
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.canopyHitMesh, false);
    if (hits.length === 0) {
      this.previewValid = false;
      this.previewAnchor.visible = false;
      this.domElement.style.cursor = 'default';
      return;
    }

    const localHit = this.treeGroup.worldToLocal(hits[0].point.clone());
    const clampedY = THREE.MathUtils.clamp(localHit.y, 0.68, 2.84);
    const angle = Math.atan2(localHit.x, localHit.z);
    const snapped = this.computeCanopyLocalPoint(clampedY, angle, 0.036);

    const crowded = this.isPositionCrowded(snapped);
    this.previewLocalY = clampedY;
    this.previewAngle = angle;
    this.previewCrowded = crowded;
    this.previewValid = true;

    this.previewAnchor.position.copy(snapped);
    this.previewAnchor.rotation.y = angle;
    this.previewAnchor.visible = true;
    this.previewRingMat.color.set(crowded ? '#c84b52' : '#f2cc78');
    this.domElement.style.cursor = crowded ? 'not-allowed' : 'crosshair';
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.active) return;

    if (this.isOrbitDragging) {
      const dx = e.clientX - this.lastOrbitPointer.x;
      const dy = e.clientY - this.lastOrbitPointer.y;
      this.lastOrbitPointer.x = e.clientX;
      this.lastOrbitPointer.y = e.clientY;
      this.introLerpPending = false;

      // Right-drag smoothly orbits around the pine tree inside safe room walls
      this.desiredAzimuth = THREE.MathUtils.clamp(this.desiredAzimuth - dx * 0.0056, -0.10, 1.56);
      this.desiredCamY = THREE.MathUtils.clamp(this.desiredCamY + dy * 0.0038, 0.92, 2.66);
      this.desiredTargetY = THREE.MathUtils.clamp(this.desiredTargetY + dy * 0.0032, 0.88, 2.58);
      return;
    }

    this.updatePreviewFromPointer(e);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;

    // Right-drag or Shift+Left-drag orbits around tree
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      this.isOrbitDragging = true;
      this.lastOrbitPointer.x = e.clientX;
      this.lastOrbitPointer.y = e.clientY;
      this.previewAnchor.visible = false;
      this.domElement.style.cursor = 'grabbing';
      return;
    }

    if (e.button !== 0) return;

    this.updatePointerNdc(e);

    // 1. Check click / double-click on an existing DIY ornament
    const existing = this.raycastPlacedOrnament();
    if (existing) {
      const now = performance.now();
      if (this.lastClickOrnamentId === existing.data.id && now - this.lastClickTime < 380) {
        this.lastClickOrnamentId = '';
        this.removeOrnamentById(existing.data.id);
        return;
      }
      this.lastClickOrnamentId = existing.data.id;
      this.lastClickTime = now;
      existing.swingEnergy = Math.min(1.25, existing.swingEnergy + 0.95);
      existing.anchor.getWorldPosition(this.tmpWorld);
      this.tmpWorld.y -= 0.08;
      this.callbacks.spawnSparkleBurst(this.tmpWorld, 10);
      this.audio.playOrnamentTap(existing.data.kind === 'wishPlaque' ? 'wood' : 'glass');
      this.showSubtitle('轻拨挂饰随暖风摇曳 · 双击可将其摘下', 2.6);
      return;
    }

    // 2. Place a new ornament onto the snapped canopy spot
    this.updatePreviewFromPointer(e);
    if (!this.previewValid) return;

    if (this.previewCrowded) {
      this.audio.playOrnamentTap('wood');
      this.showSubtitle('这根松枝已经有饰品啦，稍微移开一点挂上去吧', 2.4);
      return;
    }

    if (this.placed.length >= MAX_ORNAMENTS) {
      this.showSubtitle(`圣诞树已经挂满 ${MAX_ORNAMENTS} 件心爱挂饰啦，双击任意挂饰可替换`, 3.0);
      return;
    }

    const activePhoto = this.activePhotos[this.selectedPhotoIndex];
    const saved: SavedTreeOrnament = {
      id: `diy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: this.selectedKind,
      y: Number(this.previewLocalY.toFixed(3)),
      angle: Number(this.previewAngle.toFixed(3)),
      wishText: this.selectedKind === 'wishPlaque' ? this.wishText : undefined,
      photoId: this.selectedKind === 'photoGlobe' ? activePhoto?.id : undefined,
    };

    const runtime = this.mountOrnament(saved, true);
    this.persistOrnaments();
    this.syncHudState();

    runtime.anchor.getWorldPosition(this.tmpWorld);
    this.tmpWorld.y -= 0.08;
    this.callbacks.spawnSparkleBurst(this.tmpWorld, saved.kind === 'photoGlobe' ? 24 : 18);
    this.audio.playOrnamentHang(saved.kind);
    this.callbacks.onOrnamentPlaced(saved.kind, this.placed.length);

    if (this.placed.length === TARGET_LIGHTUP_COUNT && !this.hasTriggeredFirstLightUp) {
      window.setTimeout(() => {
        if (this.placed.length >= TARGET_LIGHTUP_COUNT) {
          this.triggerLightUpShow();
        }
      }, 420);
    } else if (saved.kind === 'photoGlobe') {
      this.showSubtitle(`合照水晶球已轻轻垂挂枝头 · 滚轮拉近可端详球内合影`, 3.2);
    } else if (saved.kind === 'wishPlaque') {
      this.showSubtitle(`烫金心愿木牌「${saved.wishText}」已稳稳挂上松枝`, 3.0);
    } else if (this.placed.length < TARGET_LIGHTUP_COUNT) {
      this.showSubtitle(
        `已挂上 ${this.placed.length}/${TARGET_LIGHTUP_COUNT} 件 · 挂满 3 件即可点亮专属圣诞树`,
        2.8
      );
    }
  };

  private onPointerUp = (): void => {
    if (!this.isOrbitDragging) return;
    this.isOrbitDragging = false;
    this.domElement.style.cursor = 'default';
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    this.introLerpPending = false;
    const norm = THREE.MathUtils.clamp(e.deltaY, -160, 160) / 100;
    this.desiredDist = THREE.MathUtils.clamp(this.desiredDist + norm * 0.24, 1.48, 3.45);
  };

  private mountOrnament(saved: SavedTreeOrnament, animatePop: boolean): PlacedOrnamentRuntime {
    const localPos = this.computeCanopyLocalPoint(saved.y, saved.angle, 0.036);
    const anchor = new THREE.Group();
    anchor.name = `tree_diy_${saved.id}`;
    anchor.position.copy(localPos);
    anchor.rotation.y = saved.angle;

    const hook = new THREE.Mesh(this.hookGeo, this.brassMat);
    anchor.add(hook);

    const pivot = new THREE.Group();
    if (animatePop) {
      pivot.scale.setScalar(0.01);
    }
    anchor.add(pivot);

    const photo = this.resolvePhotoById(saved.photoId);
    const built = this.buildOrnamentVisual(saved.kind, saved.wishText ?? '岁岁平安', photo, false);
    pivot.add(built.root);

    const hitMesh = new THREE.Mesh(
      this.hitSphereGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, -0.082, 0);
    pivot.add(hitMesh);

    this.ornamentsRoot.add(anchor);

    const runtime: PlacedOrnamentRuntime = {
      data: saved,
      anchor,
      pivot,
      hitMesh,
      ownedTextures: built.ownedTextures,
      photoFaceMats: built.photoFaceMats,
      localPos,
      popAge: animatePop ? 0 : 1,
      swingEnergy: animatePop ? 1.05 : 0,
      swingFreq: 6.8 + (this.placed.length % 4) * 0.55,
      phase: Math.random() * Math.PI * 2,
      waveTriggered: false,
    };
    this.placed.push(runtime);
    return runtime;
  }

  private resolvePhotoById(photoId?: string): PhotoItem | undefined {
    if (this.activePhotos.length === 0) return undefined;
    if (photoId) {
      const match = this.activePhotos.find((p) => p.id === photoId);
      if (match) return match;
    }
    return this.activePhotos[0];
  }

  private refreshAllPhotoGlobes(): void {
    for (const item of this.placed) {
      if (item.data.kind !== 'photoGlobe' || !item.photoFaceMats?.length) continue;
      const photo = this.resolvePhotoById(item.data.photoId);
      const nextTex = this.createCircularPhotoTexture(photo);
      for (const oldTex of item.ownedTextures) {
        oldTex.dispose();
      }
      item.ownedTextures = [nextTex];
      for (const mat of item.photoFaceMats) {
        mat.map = nextTex;
        mat.emissiveMap = nextTex;
        mat.needsUpdate = true;
      }
    }
  }

  private disposeOrnamentRuntime(item: PlacedOrnamentRuntime): void {
    this.ornamentsRoot.remove(item.anchor);
    for (const tex of item.ownedTextures) {
      tex.dispose();
    }
    item.anchor.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (!this.sharedGeo.includes(m.geometry)) {
          m.geometry.dispose();
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!this.sharedMat.includes(mat)) {
            mat.dispose();
          }
        }
      }
    });
  }

  private removeOrnamentById(id: string): void {
    const idx = this.placed.findIndex((p) => p.data.id === id);
    if (idx === -1) return;
    const [removed] = this.placed.splice(idx, 1);
    removed.anchor.getWorldPosition(this.tmpWorld);
    this.tmpWorld.y -= 0.08;
    this.callbacks.spawnSparkleBurst(this.tmpWorld, 8);
    this.disposeOrnamentRuntime(removed);
    this.persistOrnaments();
    this.syncHudState();
    this.audio.playOrnamentTap('wood');
    this.showSubtitle('已轻轻摘下这件挂饰', 2.0);
  }

  private undoLast(): void {
    if (this.placed.length === 0) return;
    const last = this.placed[this.placed.length - 1];
    this.removeOrnamentById(last.data.id);
  }

  /** 一键重置游玩进度：清空已挂 DIY 挂饰、首次点灯状态与本地持久键 */
  resetProgressForGifting(): void {
    while (this.placed.length > 0) {
      const item = this.placed.pop()!;
      this.disposeOrnamentRuntime(item);
    }
    this.hasTriggeredFirstLightUp = false;
    this.rewardChipDismissed = false;
    this.lightUpTimer = 0;
    this.lightUpStarBursted = false;
    this.spiralPoints.visible = false;
    this.waveState.active = false;
    this.waveState.intensity = 0;
    this.waveState.starPeak = 0;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LIT_FLAG_KEY);
    } catch {
      // Ignore storage errors
    }
    this.syncHudState();
  }

  private clearAll(): void {
    if (this.placed.length === 0) return;
    while (this.placed.length > 0) {
      const item = this.placed.pop()!;
      this.disposeOrnamentRuntime(item);
    }
    this.persistOrnaments();
    this.syncHudState();
    this.audio.playOrnamentTap('wood');
    this.showSubtitle('已清空亲手挂上的挂饰，重新装点这棵圣诞树吧', 2.6);
  }

  triggerLightUpShow(): void {
    const isFirst = !this.hasTriggeredFirstLightUp;
    if (isFirst) {
      this.hasTriggeredFirstLightUp = true;
      this.rewardChipDismissed = false;
      this.saveLitFlag();
    }

    this.lightUpTimer = this.lightUpDuration;
    this.lightUpStarBursted = false;
    this.spiralPoints.visible = true;
    for (const item of this.placed) {
      item.waveTriggered = false;
    }

    this.audio.playTreeLightUpFanfare();
    const cfg = getSurpriseConfig();
    this.showSubtitle(
      isFirst
        ? `星光沿松枝盘旋而上 · ${cfg.recipientName}的 1956 专属圣诞树已点亮`
        : '金色星尘再次沿枝叶升腾，点亮整棵专属圣诞树',
      4.2
    );

    this.syncHudState();
    this.callbacks.onTreeLitUp(this.placed.length, isFirst);

    const rect = this.lightUpBtnEl.getBoundingClientRect();
    if (rect.width > 0) {
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      uiMotion.spawnSparkBurst(cx, cy, 'gold', 11);
      window.setTimeout(() => {
        if (this.active) uiMotion.spawnSparkBurst(cx, cy, 'aurora', 8);
      }, 150);
    }
  }

  getLightUpWave(): TreeLightUpWaveState {
    return this.waveState;
  }

  getOrbitTarget(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.treeCenter.x, this.orbitTargetY, this.treeCenter.z);
  }

  getPlacedCount(): number {
    return this.placed.length;
  }

  private persistOrnaments(): void {
    try {
      const payload = this.placed.map((p) => p.data);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  private restoreSavedOrnaments(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const list = JSON.parse(raw) as SavedTreeOrnament[];
      if (!Array.isArray(list)) return;
      const validKinds = new Set<TreeOrnamentKind>([
        'crimsonGold',
        'frostSilver',
        'candyCane',
        'wishPlaque',
        'photoGlobe',
      ]);
      for (const item of list.slice(0, MAX_ORNAMENTS)) {
        if (
          !item ||
          !validKinds.has(item.kind) ||
          typeof item.y !== 'number' ||
          typeof item.angle !== 'number'
        ) {
          continue;
        }
        this.mountOrnament(
          {
            id: item.id || `diy-restored-${Math.random().toString(36).slice(2, 6)}`,
            kind: item.kind,
            y: THREE.MathUtils.clamp(item.y, 0.68, 2.84),
            angle: item.angle,
            wishText: item.wishText ? String(item.wishText).slice(0, 8) : undefined,
            photoId: item.photoId,
          },
          false
        );
      }
    } catch {
      // Ignore corrupt localStorage entries
    }
  }

  private readLitFlag(): boolean {
    try {
      return window.localStorage.getItem(LIT_FLAG_KEY) === '1';
    } catch {
      return false;
    }
  }

  private saveLitFlag(): void {
    try {
      window.localStorage.setItem(LIT_FLAG_KEY, '1');
    } catch {
      // Ignore
    }
  }

  resize(height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.spiralMat) {
      this.spiralMat.uniforms.uViewportHeight.value = Math.max(1, height * dpr);
    }
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Subtitle auto-fade timer
    if (this.subtitleTimer > 0) {
      this.subtitleTimer = Math.max(0, this.subtitleTimer - safeDt);
      if (this.subtitleTimer <= 0) {
        this.subtitleEl.classList.remove('visible');
      }
    }

    // 2. Smooth tree-orbit camera while active (after initial preset fly-in finishes)
    if (this.active && !this.introLerpPending) {
      const k = 1 - Math.exp(-safeDt * 9.5);
      this.orbitAzimuth = THREE.MathUtils.lerp(this.orbitAzimuth, this.desiredAzimuth, k);
      this.orbitDist = THREE.MathUtils.lerp(this.orbitDist, this.desiredDist, k);
      this.orbitCamY = THREE.MathUtils.lerp(this.orbitCamY, this.desiredCamY, k);
      this.orbitTargetY = THREE.MathUtils.lerp(this.orbitTargetY, this.desiredTargetY, k);

      const rawX = this.treeCenter.x + Math.sin(this.orbitAzimuth) * this.orbitDist;
      const rawZ = this.treeCenter.z + Math.cos(this.orbitAzimuth) * this.orbitDist;
      // Keep camera strictly inside the 1956 living room walls & clear of left wall / rear wall
      this.tmpVecA.set(
        THREE.MathUtils.clamp(rawX, -3.06, 0.55),
        THREE.MathUtils.clamp(this.orbitCamY, 0.88, 2.72),
        THREE.MathUtils.clamp(rawZ, -2.55, 0.96)
      );
      this.tmpVecB.set(this.treeCenter.x, this.orbitTargetY, this.treeCenter.z);

      this.camera.position.copy(this.tmpVecA);
      this.camera.lookAt(this.tmpVecB);
    }

    // 3. Gentle breathing sway on floating 3D placement preview
    if (this.active && this.previewAnchor.visible) {
      const bob = Math.sin(elapsed * 4.2) * 0.055;
      this.previewModelHolder.rotation.z = bob;
      this.previewModelHolder.rotation.x = Math.cos(elapsed * 3.1) * 0.035;
      const ringScale = 1 + Math.sin(elapsed * 5.2) * 0.06;
      this.previewRingMesh.scale.setScalar(ringScale);
      this.previewRingMat.opacity = this.previewCrowded
        ? 0.58 + 0.24 * Math.sin(elapsed * 10)
        : 0.45 + 0.22 * Math.sin(elapsed * 4.5);
    }

    // 4. Spiral golden light-up ceremony wave
    if (this.lightUpTimer > 0) {
      this.lightUpTimer = Math.max(0, this.lightUpTimer - safeDt);
      const progress = 1 - this.lightUpTimer / this.lightUpDuration; // 0 -> 1
      const ascendT = THREE.MathUtils.clamp(progress / 0.72, 0, 1);
      const smoothAscend = ascendT * ascendT * (3 - 2 * ascendT);
      const waveY = THREE.MathUtils.lerp(0.45, 3.24, smoothAscend);
      const fadeOut = THREE.MathUtils.smoothstep(this.lightUpTimer, 0, 0.85);
      const starPeak =
        progress > 0.66
          ? Math.sin(THREE.MathUtils.clamp((progress - 0.66) / 0.34, 0, 1) * Math.PI)
          : 0;

      this.waveState.active = true;
      this.waveState.waveY = waveY;
      this.waveState.intensity = fadeOut;
      this.waveState.starPeak = starPeak;

      // Update ascending dual-helix stardust around the tree canopy
      const posAttr = this.spiralGeo.attributes.position as THREE.BufferAttribute;
      const sizeAttr = this.spiralGeo.attributes.aSize as THREE.BufferAttribute;
      const alphaAttr = this.spiralGeo.attributes.aAlpha as THREE.BufferAttribute;
      const count = posAttr.count;
      for (let i = 0; i < count; i++) {
        const f = this.spiralSeeds[i * 3];
        const strand = this.spiralSeeds[i * 3 + 1];
        const sizeMul = this.spiralSeeds[i * 3 + 2];

        const py = THREE.MathUtils.lerp(0.48, 3.20, f);
        const distFromWave = py - waveY;
        // Luminous tail behind ascending wave front
        const inBand = distFromWave <= 0.16 && distFromWave >= -1.05;
        let alpha = 0;
        if (inBand) {
          const headFade = THREE.MathUtils.smoothstep(0.16 - distFromWave, 0, 0.20);
          const tailFade = THREE.MathUtils.smoothstep(distFromWave + 1.05, 0, 0.92);
          alpha = headFade * tailFade * fadeOut * 0.92;
        }
        const swirlAng = f * Math.PI * 7.5 - elapsed * 2.8 + strand * Math.PI;
        const rad = sampleCanopyOuterR(py) + 0.065 + Math.sin(elapsed * 4 + i) * 0.015;
        posAttr.setXYZ(i, Math.cos(swirlAng) * rad, py, Math.sin(swirlAng) * rad);
        sizeAttr.setX(i, sizeMul * (0.85 + alpha * 0.55));
        alphaAttr.setX(i, alpha);
      }
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;

      // Trigger joyful wave-ripple swing on each placed ornament as golden wave passes it
      for (const item of this.placed) {
        if (!item.waveTriggered && waveY >= item.localPos.y) {
          item.waveTriggered = true;
          item.swingEnergy = Math.max(item.swingEnergy, 0.92);
          item.anchor.getWorldPosition(this.tmpWorld);
          this.tmpWorld.y -= 0.08;
          this.callbacks.spawnSparkleBurst(this.tmpWorld, 8);
        }
      }

      // Crown burst at the treetop star
      if (!this.lightUpStarBursted && waveY >= 3.12) {
        this.lightUpStarBursted = true;
        this.tmpWorld.set(this.treeCenter.x, 3.20, this.treeCenter.z);
        this.callbacks.spawnSparkleBurst(this.tmpWorld, 36);
      }

      if (this.lightUpTimer <= 0) {
        this.spiralPoints.visible = false;
        this.waveState.active = false;
        this.waveState.intensity = 0;
        this.waveState.starPeak = 0;
      }
    }

    // 5. Animate all placed ornaments (elastic pop-in + damped physical pendulum + warm breeze sway)
    for (const item of this.placed) {
      if (item.popAge < 1) {
        item.popAge = Math.min(1, item.popAge + safeDt / 0.42);
        const t = item.popAge;
        const elastic =
          t === 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 9 - 0.75) * ((2 * Math.PI) / 3)) + 1;
        item.pivot.scale.setScalar(Math.max(0.01, elastic));
      }

      if (item.swingEnergy > 0.004) {
        item.swingEnergy = Math.max(0, item.swingEnergy - safeDt * 0.62);
        const damp = item.swingEnergy * item.swingEnergy;
        item.pivot.rotation.z = Math.sin(elapsed * item.swingFreq + item.phase) * 0.28 * damp;
        item.pivot.rotation.x = Math.cos(elapsed * (item.swingFreq * 0.82) + item.phase) * 0.14 * damp;
      } else {
        // Subtle cozy convection breeze from nearby hearth
        item.pivot.rotation.z = Math.sin(elapsed * 1.15 + item.phase) * 0.022;
        item.pivot.rotation.x = Math.cos(elapsed * 0.88 + item.phase * 1.3) * 0.012;
      }
    }
  }

  dispose(): void {
    this.stop(true);
    this.unsubscribePhotos();

    for (const item of this.placed) {
      this.disposeOrnamentRuntime(item);
    }
    this.placed = [];

    for (const t of this.previewOwnedTextures) {
      t.dispose();
    }
    this.previewOwnedTextures = [];

    for (const g of this.sharedGeo) g.dispose();
    for (const m of this.sharedMat) m.dispose();
    for (const t of this.sharedTex) t.dispose();

    this.treeGroup.remove(this.ornamentsRoot, this.canopyHitMesh, this.previewAnchor, this.spiralPoints);
    this.hudStackEl.remove();
    this.subtitleEl.remove();
  }
}
