import * as THREE from 'three';
import { InteriorCameraRig } from './InteriorCameraRig';
import type {
  CameraPreset,
  InteractiveMeta,
  PhotoItem,
  QualityConfig,
  SpaceController,
  SpaceId,
} from '../../types';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { PhotoStore } from '../../storage/PhotoStore';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import { resolvePublicUrl } from '../../utils/assetUrl';
import { createPineFrondClusterGeometry } from '../geometry/HighDetailBuilders';
import { buildLivingRoom, type LivingRoomHandles } from './buildLivingRoom';
import { buildVinylCorner, type VinylCornerHandles } from './VinylCornerController';
import {
  buildInteriorToys,
  type InteriorToysHandles,
  type TrainCameraView,
  type TrainControlState,
  type TrainSmokeStyle,
  type TrainThrottle,
} from './buildInteriorToys';
import { TreeOrnamentsController, createStockingCandyCanePair } from './TreeOrnamentsController';
import { TreeBaseController } from './TreeBaseController';
import { CatPlayController, type CatChainId } from './CatPlayController';
import { TreeDiyDecorator, type TreeOrnamentKind } from './TreeDiyDecorator';
import { StorybookInspector } from './StorybookInspector';
import type { StorybookStage } from './PopupStorybookRig';
import { FireplaceEffect } from '../../effects/FireplaceEffect';
import {
  DEFAULT_INTERIOR_ATMOSPHERE,
  getAuroraPaletteMeta,
  getTreePaletteMeta,
  getTreePatternMeta,
  loadSavedInteriorAtmosphere,
  saveInteriorAtmosphere,
  type InteriorAtmosphereConfig,
} from './InteriorAtmosphere';

export const INTERIOR_CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'livingOverview',
    label: '客厅全景',
    position: [0.06, 1.46, 2.00],
    target: [-0.04, 1.38, -1.85],
    fov: 50,
  },
  {
    id: 'tableTreasures',
    label: '桌面宝藏',
    position: [-0.14, 1.12, 0.72],
    target: [-0.10, 0.68, -0.66],
    fov: 45,
  },
  {
    id: 'hearthCat',
    label: '暖炉壁画',
    position: [-0.26, 1.24, -0.25],
    target: [-0.10, 1.02, -3.28],
    fov: 46,
  },
  {
    id: 'readingCorner',
    label: '暖光阅读角',
    position: [0.06, 1.38, 0.88],
    target: [-2.46, 1.06, -0.52],
    fov: 46,
  },
  {
    id: 'treeTrain',
    label: '圣诞树与火车',
    position: [0.10, 1.38, 0.35],
    target: [-2.42, 1.42, -2.76],
    fov: 48,
  },
  {
    id: 'auroraWindow',
    label: '窗畔极光',
    position: [1.15, 1.56, 0.35],
    target: [2.24, 1.78, -3.75],
    fov: 45,
  },
  {
    id: 'pianoCorner',
    label: '复古钢琴角',
    position: [0.22, 1.44, 0.48],
    target: [2.95, 1.38, -1.78],
    fov: 47,
  },
  {
    id: 'vinylCorner',
    label: '复古黑胶角',
    position: [0.46, 1.38, 0.88],
    target: [3.16, 1.15, 0.58],
    fov: 46,
  },
];

/** 茶几实体相框固定展示的 1956 古典油画纹理路径（3:4 竖版，按画芯几何比例居中 cover 裁切适配） */
const COFFEE_TABLE_FRAME_ARTWORK_URL = resolvePublicUrl('/assets/textures/coffee_table_frame_1956.jpg');
/** 茶几实体相框固定展示锁定开关（默认开启；设为 false 可随时恢复 PhotoStore / IndexedDB 动态相册与点击管理） */
const COFFEE_TABLE_FRAME_DEFAULT_LOCKED = true;
const COFFEE_TABLE_FRAME_LOCKED_HINT = '1956 圣诞油画纪念照';

export interface InteriorEggEntry {
  id: string;
  label: string;
  hint: string;
}

export const INTERIOR_EGG_CATALOG: InteriorEggEntry[] = [
  { id: 'fireplace', label: '壁炉添柴旺火', hint: '点击雕花石砌壁炉拨旺炉火' },
  { id: 'candle', label: '吹灭与点燃烛台', hint: '点击壁炉架两侧黄铜蜡烛' },
  { id: 'clock', label: '敲响平安夜零点', hint: '点击壁炉架正中复古座钟' },
  { id: 'lamp', label: '暗调炉火/烛光模式', hint: '轻拉左侧百褶落地灯或底栏开关' },
  { id: 'cat', label: '抚摸沙发小橘猫', hint: '在左侧单人沙发毛毯上轻抚小橘猫（支持 3 阶互动）' },
  { id: 'nutcracker', label: '胡桃夹子军礼', hint: '点击茶几后排的胡桃夹子士兵' },
  { id: 'train', label: '迷你蒸汽小火车', hint: '点击树下小火车鸣笛绕树启程' },
  { id: 'storybook', label: '3 幕立体故事书', hint: '翻阅茶几上的立体圣诞童话书' },
  { id: 'cookies', label: '姜饼牛奶与感谢信', hint: '连点吃完姜饼人解锁圣诞老人纸条' },
  { id: 'radio', label: '1956 真空管收音机', hint: '转动扶手椅边几上的复古收音机调频' },
];

export interface InteriorCallbacks {
  onReturnExterior: () => void;
  onEnterCameraSpace: () => void;
  onEnterSnowGlobeSpace: () => void;
  onOpenPhotoManager: () => void;
  onShowPhotoPreview: (photo: PhotoItem, sourceLabel: string) => void;
  onShowSantaNote: () => void;
  onOpenPianoStudio?: () => void;
  onOpenCandleWish?: () => void;
  onCandleModeChange?: (candleMode: boolean) => void;
  onTrainRideChange?: (riding: boolean) => void;
  onTrainStateChange?: (state: TrainControlState) => void;
  onCatPlayChange?: (active: boolean) => void;
  onCatChainReaction?: (chain: CatChainId, unlockedCount: number, newlyCompletedAll: boolean) => void;
  onTreeDiyChange?: (active: boolean) => void;
  onTreeDiyPlaced?: (kind: TreeOrnamentKind, totalCount: number) => void;
  onTreeDiyLitUp?: (totalCount: number, isFirstLightUp: boolean) => void;
  onStorybookInspectChange?: (active: boolean) => void;
  onOpenVoucherWallet?: () => void;
  onEggProgressChange?: (discoveredIds: string[], miracleUnlocked: boolean) => void;
  onToast: (message: string) => void;
}

type TreeGiftMechKind = 'carousel' | 'snowVillage' | 'goldenSleigh' | 'clockworkDrummer';

interface GiftBoxAnim {
  group: THREE.Group;
  lidPivot: THREE.Object3D;
  lidBasePos: THREE.Vector3;
  hasGlbLid: boolean;
  innerGlow: THREE.Sprite;
  mechPivot: THREE.Group;
  mechKind: TreeGiftMechKind;
  mechSubNode: THREE.Object3D | null;
  mechSubNodeB: THREE.Object3D | null;
  mechSubNodeC?: THREE.Object3D | null;
  mechSubNodeD?: THREE.Object3D | null;
  boxHeight: number;
  openProgress: number;
  popTimer: number;
  squashTimer: number;
  targetOpen: boolean;
  wishCursor: number;
  photoIndex: number;
}

interface StockingAnim {
  pivot: THREE.Group;
  baseY: number;
  baseRotZ: number;
  swingEnergy: number;
  candyPopGroup: THREE.Group;
  candyTimer: number;
  photoIndex: number;
}

interface BlindBoxGiftAnim {
  group: THREE.Group;
  lidPivot: THREE.Object3D | null;
  lidBasePos: THREE.Vector3;
  hasGlbLid: boolean;
  innerGlow: THREE.Sprite;
  surprisePivot: THREE.Group;
  boxHeight: number;
  propScale: number;
  openProgress: number;
  popTimer: number;
  squashTimer: number;
  targetOpen: boolean;
  phase: number;
  hoverMats: Array<{ mat: THREE.MeshStandardMaterial; baseEmissive: THREE.Color; baseIntensity: number }>;
}

export class InteriorSpace implements SpaceController {
  readonly id = 'interior' as const;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly bloomConfig = { threshold: 1.08, strength: 0.28, radius: 0.36 };
  // Baked living_room_shell.glb already carries 2K Cycles AO; disabling half-res GTAO removes dark-area blotches & keeps shadows crisp
  readonly aoConfig = {
    enabled: false,
    radius: 0.42,
    distanceExponent: 1.75,
    thickness: 1.05,
    blendIntensity: 0.0,
  };

  private controls: InteriorCameraRig;
  private room: LivingRoomHandles;
  private toys: InteriorToysHandles;
  private catPlay!: CatPlayController;
  private treeDiy!: TreeDiyDecorator;
  private storybookInspector!: StorybookInspector;
  private fireplace: FireplaceEffect;
  private photoStore: PhotoStore;
  private audio: ChristmasAudioEngine;
  private callbacks: InteriorCallbacks;
  private assetLoader?: AssetLoader;

  private interactiveMeshes: THREE.Object3D[] = [];
  private photoFrameMats: THREE.MeshStandardMaterial[] = [];
  private photoFrameAspects: number[] = [];
  private photoFrameInteractiveMetas: Array<{
    meta: InteractiveMeta;
    defaultLabel: string;
    defaultHint: string;
  }> = [];
  private photoFrameLocked = COFFEE_TABLE_FRAME_DEFAULT_LOCKED;
  private lockedFrameArtworkTex: THREE.Texture | null = null;
  private lockedFrameArtworkLoading = false;
  private emptyFramePlaceholderTex: THREE.CanvasTexture | null = null;
  private currentPhotoOffset = 0;
  private disposed = false;

  // Cozy 1956 home warm ambient lighting (default) + intimate Hearth/Candlelight Mode (ref_1956_livingroom + crisp WebGL benchmark)
  readonly exposure = 1.08;
  private isRealHDRI = false;
  private hemiLight: THREE.HemisphereLight;
  private floorLampLight: THREE.PointLight;
  private floorLampSpot: THREE.SpotLight;
  private hearthShadowSpot: THREE.SpotLight;
  private treeFillLight: THREE.PointLight;
  private windowMoonLight: THREE.SpotLight;
  private tableKeySpot: THREE.SpotLight;
  private pianoLampSpot: THREE.SpotLight;
  private pianoKeyFill: THREE.PointLight;
  private rightSconceLightL: THREE.PointLight;
  private rightSconceLightR: THREE.PointLight;
  private pianoTreesAccentLight: THREE.PointLight;
  private basketCornerAccentLight: THREE.PointLight;
  private rightWallPendulum: THREE.Object3D | null = null;
  private exposureActive = false;
  private boundRenderer: THREE.WebGLRenderer | null = null;
  private assetsSettled = false;
  private prevExposure: number | null = null;
  private exposureHookMesh!: THREE.Mesh;
  private candleMode = false;
  private candleBlend = 0;

  // Midnight clock / Christmas Eve Miracle full-room celebration state
  private midnightCelebrateTimer = 0;
  private miracleMode = false;
  // S9: Magic Piano Party whole-room beat sync & Candle Wish serene afterglow
  private pianoPartyEnergy = 0;
  private pianoPartyPulse = 0;
  private pianoPartyWaveY = 0;
  private pianoPartyFinaleTimer = 0;
  private candleWishAfterglow = 0;
  // S10: 1956 Christmas Eve Finale Cinematic Camera & Lighting Override Engine
  private finaleCinema: {
    active: boolean;
    act: 0 | 1 | 2;
    elapsed: number;
    duration: number;
    posCurve: THREE.CatmullRomCurve3 | null;
    targetCurve: THREE.CatmullRomCurve3 | null;
    camPosCurve: THREE.CatmullRomCurve3 | null;
    lookAtCurve: THREE.CatmullRomCurve3 | null;
    camArcKnots: Array<{ u: number; s: number; v: number }>;
    lookArcKnots: Array<{ u: number; s: number; v: number }>;
    fovKnots: Array<{ u: number; s: number; v: number }>;
    globeBoost: number;
    globeAwaken: number;
    smoothedLook: THREE.Vector3;
    candleTarget: number;
    dustBoost: number;
    savedCandleMode: boolean;
    savedPresetId: string;
    savedCamPos: THREE.Vector3;
    savedCamTarget: THREE.Vector3;
    savedCamFov: number;
    tmpPos: THREE.Vector3;
    tmpLook: THREE.Vector3;
  } = {
    active: false,
    act: 0,
    elapsed: 0,
    duration: 10,
    posCurve: null,
    targetCurve: null,
    camPosCurve: null,
    lookAtCurve: null,
    camArcKnots: [],
    lookArcKnots: [],
    fovKnots: [],
    globeBoost: 0,
    globeAwaken: 0,
    smoothedLook: new THREE.Vector3(-0.1, 1.35, -3.2),
    candleTarget: 0,
    dustBoost: 0,
    savedCandleMode: false,
    savedPresetId: 'livingOverview',
    savedCamPos: new THREE.Vector3(0.06, 1.46, 2.0),
    savedCamTarget: new THREE.Vector3(-0.04, 1.38, -1.85),
    savedCamFov: 50,
    tmpPos: new THREE.Vector3(),
    tmpLook: new THREE.Vector3(),
  };
  private midnightDustGeo!: THREE.BufferGeometry;
  private midnightDustMat!: THREE.ShaderMaterial;

  // Christmas Eve Compendium (0/10 -> 10/10 Miracle Show) & Train Ride Camera
  private discoveredEggs = new Set<string>();
  private miracleUnlocked = false;
  private trainRideActive = false;
  private trainConsoleOpen = false;
  private preRideCamPos = new THREE.Vector3();
  private preRideTarget = new THREE.Vector3();
  private preRideFov = 50;

  // Indoor hero tree on left side of main focal wall (520 layered bokeh fairy bulbs + 3D faceted star + gifts + stockings)
  private readonly treeCenter = new THREE.Vector3(-2.42, 0, -2.76);
  private treeGroup!: THREE.Group;
  private treeBulbInst!: THREE.InstancedMesh;
  private treeBulbColors: THREE.Color[] = [];
  private treeBulbHaloGeo!: THREE.BufferGeometry;
  private treeBulbHaloMat!: THREE.ShaderMaterial;
  private treeStarMesh!: THREE.Mesh;
  private treeStarHalo!: THREE.Sprite;
  private treeStarOuterHalo!: THREE.Sprite;
  private gifts: GiftBoxAnim[] = [];
  private blindBoxGifts: BlindBoxGiftAnim[] = [];
  private stockings: StockingAnim[] = [];
  private treeOrnaments?: TreeOrnamentsController;
  private treeBase?: TreeBaseController;
  private vinylCorner!: VinylCornerHandles;

  // Balanced 3-zone layered tabletop layout atop coffee table (-0.12, 0.56, -0.66)
  private cameraPropPos = new THREE.Vector3(-0.64, 0.68, -0.40);
  private snowGlobePos = new THREE.Vector3(0.52, 0.76, -0.88);
  private snowGlobeGroup!: THREE.Group;
  private photoFrameGroup: THREE.Group | null = null;
  private miniGlobeSnowGeo!: THREE.BufferGeometry;
  private miniGlobeSnowMat!: THREE.ShaderMaterial;
  private miniGlobeSnowPhases!: Float32Array;
  private miniGlobeGlintGeo!: THREE.BufferGeometry;
  private miniGlobeGlintMat!: THREE.ShaderMaterial;
  private miniGlobeGlintPhases!: Float32Array;
  private globeInnerLight!: THREE.PointLight;
  private globeLedRingLight!: THREE.PointLight;
  private globeCottageLight!: THREE.PointLight;
  private globeCampfireLight!: THREE.PointLight;
  private globeDioramaLightRig!: THREE.Group;
  private globeBaseLight!: THREE.PointLight;
  private globeGlassMat: THREE.MeshPhysicalMaterial | null = null;
  private readonly globeGlassBaseColor = new THREE.Color('#eef6ff');
  private readonly globeGlassFinaleColor = new THREE.Color('#d2e4f6');
  private globeRimGeo!: THREE.SphereGeometry;
  private globeRimMat!: THREE.ShaderMaterial;
  private globeLedHaloGeo!: THREE.BufferGeometry;
  private globeLedHaloMat!: THREE.ShaderMaterial;
  private globeHaloMat!: THREE.SpriteMaterial;
  private globeEmissiveMats: Array<{
    mat: THREE.MeshStandardMaterial;
    base: number;
    hearth: number;
    finale: number;
    flickerKind?: 'none' | 'campfire' | 'led';
  }> = [];
  private miniGlobeTree!: THREE.Object3D;
  private cocoaGroup!: THREE.Group;
  private cocoaSteamMats: THREE.ShaderMaterial[] = [];
  private cocoaSteamGeos: THREE.BufferGeometry[] = [];
  private cocoaSteamPhase = 0;
  private cocoaMarshmallowNodes: Array<{
    mesh: THREE.Mesh;
    baseY: number;
    baseRotX: number;
    baseRotZ: number;
    phase: number;
  }> = [];
  private cocoaMarshmallowGeo: THREE.BufferGeometry | null = null;
  private cocoaMarshmallowMats: THREE.Material[] = [];
  private cocoaBoost = 0;
  private musicBoxSpinner!: THREE.Object3D;
  private musicBoxWindKey: THREE.Object3D | null = null;
  private musicBoxHorses: Array<{ node: THREE.Object3D; baseY: number }> = [];
  private musicBoxPhase = 0;
  private musicBoxSpeed = 1.05;

  // Floating 3D surprise burst particles
  private burstSprites: Array<{ sprite: THREE.Sprite; vel: THREE.Vector3; age: number; maxAge: number }> = [];
  private glowSprite: THREE.Texture;

  // Camera smooth lerp
  private activePresetId = 'livingOverview';
  private camLerp: {
    active: boolean;
    t: number;
    dur: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    fromFov: number;
    toFov: number;
    onDone?: () => void;
  } = {
    active: false,
    t: 0,
    dur: 0.9,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 50,
    toFov: 50,
  };

  private unsubscribePhotos: () => void;
  private tmpCol = new THREE.Color();
  private scenePrecompileInFlight: Promise<void> | null = null;
  private scenePrecompiledSettled = false;
  private scenePrecompiledInitial = false;
  private awaitingDoorStepIn = false;
  private coolMoonCol = new THREE.Color('#5b9cff');
  private auroraCoolCol = new THREE.Color('#2ce0c8');
  private atmosphere: InteriorAtmosphereConfig = loadSavedInteriorAtmosphere();

  constructor(
    domElement: HTMLElement,
    envMap: THREE.Texture,
    textures: ProceduralTextureLibrary,
    photoStore: PhotoStore,
    audio: ChristmasAudioEngine,
    callbacks: InteriorCallbacks,
    assetLoader?: AssetLoader
  ) {
    this.photoStore = photoStore;
    this.audio = audio;
    this.callbacks = callbacks;
    this.assetLoader = assetLoader;
    this.glowSprite = textures.getSoftGlowSprite();

    // Warm cozy 1956 living room backdrop & crisp balanced ambient reflection (no muddy dark corners)
    this.scene.background = new THREE.Color('#090503');
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.30;
    // Crisp commercial WebGL grading: gentle vignette so left tree & right piano stay warm without looking washed out
    this.scene.userData.filmConfig = {
      vignette: 0.16,
      warmth: 0.022,
      shadowTint: [0.003, 0.001, 0.0],
      contrast: 1.02,
    };

    const p0 = INTERIOR_CAMERA_PRESETS[0];
    this.camera = new THREE.PerspectiveCamera(
      p0.fov ?? 40,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.08,
      36
    );
    this.camera.position.set(...p0.position);

    // Natural in-room look-around + gaze dolly rig (generous pitch, smooth 3-wall pan, zero empty back wall exposure!)
    this.controls = new InteriorCameraRig(this.camera, domElement, () => {
      if (this.camLerp.active) {
        this.camLerp.active = false;
        this.controls.syncFromCamera(this.camera.position, this.controls.target);
      }
      if (this.storybookInspector?.isCameraFlying()) {
        this.storybookInspector.interruptFlyForUserControl();
      }
    });
    this.controls.syncFromCamera(this.camera.position, new THREE.Vector3(...p0.target));

    // 1. Warm home ambient bounce (inviting amber ceiling glow + warm walnut floor bounce without flattening contrast)
    this.hemiLight = new THREE.HemisphereLight('#ffe4b8', '#52341f', 0.42);
    this.scene.add(this.hemiLight);

    // 2. Warm Pool #1 — Left reading corner & Christmas tree (Shadow Caster #1: Floor Lamp downward cone)
    this.floorLampLight = new THREE.PointLight('#ffc97c', 1.65, 3.4, 2.0);
    this.floorLampLight.position.set(-2.84, 1.76, -1.42);
    this.scene.add(this.floorLampLight);

    this.floorLampSpot = new THREE.SpotLight('#ffcf88', 5.0, 5.1, Math.PI / 2.65, 0.72, 2.0);
    this.floorLampSpot.position.set(-2.82, 1.68, -1.40);
    this.floorLampSpot.target.position.set(-2.38, 0.42, -0.62);
    this.floorLampSpot.castShadow = true;
    this.floorLampSpot.shadow.mapSize.set(1024, 1024);
    this.floorLampSpot.shadow.bias = -0.0004;
    this.floorLampSpot.shadow.normalBias = 0.018;
    this.floorLampSpot.shadow.camera.near = 0.28;
    this.floorLampSpot.shadow.camera.far = 5.2;
    this.scene.add(this.floorLampSpot, this.floorLampSpot.target);

    // Warm golden tree glow (positioned cleanly outside the lush outer pine canopy so it washes needles softly without hotspot glare)
    this.treeFillLight = new THREE.PointLight('#ffc260', 1.75, 4.6, 2.0);
    this.treeFillLight.position.set(-1.82, 1.72, -1.96);
    this.scene.add(this.treeFillLight);

    // 3. Warm Pool #2 — Central Hearth outward shadow-casting key (Shadow Caster #2)
    // Grounds coffee table back/legs, wooden sled, firewood basket, piano bench & rocking horse with natural firelight shadows
    this.hearthShadowSpot = new THREE.SpotLight('#ff8f3e', 7.2, 6.9, Math.PI / 2.35, 0.76, 2.0);
    this.hearthShadowSpot.position.set(-0.10, 0.72, -3.12);
    this.hearthShadowSpot.target.position.set(0.18, 0.10, -0.58);
    this.hearthShadowSpot.castShadow = true;
    this.hearthShadowSpot.shadow.mapSize.set(1024, 1024);
    this.hearthShadowSpot.shadow.bias = -0.0005;
    this.hearthShadowSpot.shadow.normalBias = 0.022;
    this.hearthShadowSpot.shadow.camera.near = 0.35;
    this.hearthShadowSpot.shadow.camera.far = 6.8;
    this.scene.add(this.hearthShadowSpot, this.hearthShadowSpot.target);

    // 4. Cool Window Pool #5 — Restrained directional cool moon/aurora light spilling strictly onto sill, curtains, gifts & window floor
    this.windowMoonLight = new THREE.SpotLight('#5b9cff', 3.2, 5.0, Math.PI / 2.85, 0.78, 2.0);
    this.windowMoonLight.position.set(2.24, 2.18, -3.52);
    this.windowMoonLight.target.position.set(1.92, 0.15, -2.18);
    this.scene.add(this.windowMoonLight, this.windowMoonLight.target);

    // 5. Warm Pool #3 — Foreground Coffee Table Hero Key (Shadow Caster #3: crisp table & treasure grounding)
    this.tableKeySpot = new THREE.SpotLight('#ffddb2', 5.6, 5.7, Math.PI / 4.35, 0.68, 2.0);
    this.tableKeySpot.position.set(-0.62, 2.52, 0.72);
    this.tableKeySpot.target.position.set(-0.08, 0.54, -0.68);
    this.tableKeySpot.castShadow = true;
    this.tableKeySpot.shadow.mapSize.set(1024, 1024);
    this.tableKeySpot.shadow.bias = -0.00035;
    this.tableKeySpot.shadow.normalBias = 0.022;
    this.tableKeySpot.shadow.camera.near = 0.7;
    this.tableKeySpot.shadow.camera.far = 5.6;
    this.scene.add(this.tableKeySpot, this.tableKeySpot.target);

    // 6. Warm Pool #4 — Right-wall piano corner (inviting warm amber cascade across sheet music, keys, walnut body, burgundy bench & rocking horse)
    this.pianoLampSpot = new THREE.SpotLight('#ffd28a', 4.0, 4.1, Math.PI / 2.45, 0.78, 2.0);
    this.pianoLampSpot.position.set(3.04, 1.44, -1.85);
    this.pianoLampSpot.target.position.set(2.96, 0.78, -1.85);
    this.scene.add(this.pianoLampSpot, this.pianoLampSpot.target);

    this.pianoKeyFill = new THREE.PointLight('#ffd696', 1.65, 4.3, 1.85);
    this.pianoKeyFill.position.set(2.35, 1.38, -1.45);
    this.scene.add(this.pianoKeyFill);

    this.rightSconceLightL = new THREE.PointLight('#ffce82', 2.25, 4.6, 1.9);
    this.rightSconceLightL.position.set(3.22, 2.46, -2.88);
    this.scene.add(this.rightSconceLightL);

    this.rightSconceLightR = new THREE.PointLight('#ffce82', 2.25, 4.6, 1.9);
    this.rightSconceLightR.position.set(3.22, 2.46, -0.82);
    this.scene.add(this.rightSconceLightR);

    // Subtle ultra-short-range warm accent fills for right-zone shadow pockets (piano top fir trees & wrapping basket)
    this.pianoTreesAccentLight = new THREE.PointLight('#ffd08a', 0.38, 1.15, 2);
    this.pianoTreesAccentLight.position.set(3.08, 1.62, -2.18);
    this.scene.add(this.pianoTreesAccentLight);

    this.basketCornerAccentLight = new THREE.PointLight('#ffd08a', 0.34, 1.05, 2);
    this.basketCornerAccentLight.position.set(2.72, 0.68, -0.46);
    this.scene.add(this.basketCornerAccentLight);

    // Zero-pixel render hook to calibrate renderer.toneMappingExposure smoothly between cozy default (1.08) and intimate candle mode (0.96)
    const hookGeo = new THREE.BufferGeometry();
    hookGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]), 3));
    const hookMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
    });
    this.exposureHookMesh = new THREE.Mesh(hookGeo, hookMat);
    this.exposureHookMesh.frustumCulled = false;
    this.exposureHookMesh.renderOrder = -999;
    this.exposureHookMesh.onBeforeRender = (renderer) => {
      if (!this.exposureActive) return;
      if (this.boundRenderer !== renderer) {
        this.boundRenderer = renderer;
        this.prevExposure = renderer.toneMappingExposure;
      }
      renderer.toneMappingExposure = THREE.MathUtils.lerp(this.exposure, 0.96, this.candleBlend);
    };
    this.scene.add(this.exposureHookMesh);

    // Build Living Room Architecture, Furnishings, Clock & 3-Stage Aurora Window
    this.room = buildLivingRoom(textures, assetLoader);
    this.scene.add(this.room.group);

    // Build Right Wall 1956 Vinyl Credenza Corner (Phonograph, Banker's Lamp, Candelabra, Doors/Drawer, Gallery Frames)
    this.vinylCorner = buildVinylCorner(assetLoader);
    this.scene.add(this.vinylCorner.group);
    this.buildRightZoneFestiveAccents();
    this.buildLeftReadingAccents();
    this.audio.setOnVinylStateChange((playing) => {
      this.vinylCorner.setVinylPlaying(playing);
    });

    this.fireplace = new FireplaceEffect(this.room.fireplaceOrigin);
    // Keep shadowless outer fireLight tightly hugging the hearth surround; hearthShadowSpot handles long-range shadow casting
    this.fireplace.fireLight.distance = 3.8;
    this.scene.add(this.fireplace.group);

    // Build Main Christmas Tree, Blind-Box Gift Clusters, Entity Photo Frames, Tabletop Treasures & 5 New Toy Contraptions!
    this.buildIndoorChristmasTree(textures);
    this.buildFestiveBlindBoxGifts(textures);
    this.buildEntityPhotoFrames();
    this.buildTabletopTreasures();
    this.buildMidnightCelebrationDust();

    this.toys = buildInteriorToys(
      this.treeCenter,
      textures,
      audio,
      {
        bindInteractive: (obj, meta) => this.bindInteractive(obj, meta),
        spawnSparkleBurst: (pt, count) => this.spawnSparkleBurst(pt, count),
        onToast: (msg) => this.callbacks.onToast(msg),
        onShowSantaNote: () => this.callbacks.onShowSantaNote(),
        onDiscoverEgg: (eggId) => this.markEggDiscovered(eggId),
        onTrainStateChange: (st) => this.callbacks.onTrainStateChange?.(st),
        onOpenStorybookInspector: () => {
          this.openStorybookInspector();
        },
      },
      assetLoader
    );
    this.scene.add(this.toys.group);

    this.storybookInspector = new StorybookInspector(
      this.toys.getStorybookRig(),
      this.camera,
      domElement,
      audio,
      {
        onStateChange: (focused) => {
          this.callbacks.onStorybookInspectChange?.(focused);
        },
        onCameraFlyStart: () => {
          this.camLerp.active = false;
        },
        onCameraControlRelease: (pos, target) => {
          if (!this.finaleCinema.active && !this.trainRideActive && !this.treeDiy.isActive()) {
            this.controls.syncFromCamera(pos, target);
            this.controls.enabled = true;
          }
        },
        onToast: (msg) => this.callbacks.onToast(msg),
      }
    );

    this.catPlay = new CatPlayController(
      this.scene,
      this.camera,
      domElement,
      textures,
      this.toys,
      audio,
      {
        onStateChange: (active) => {
          this.controls.allowLeftLook = !active;
          this.callbacks.onCatPlayChange?.(active);
        },
        onChainReaction: (chain, unlockedCount, newlyCompletedAll) => {
          this.callbacks.onCatChainReaction?.(chain, unlockedCount, newlyCompletedAll);
        },
        onOpenVoucherWallet: () => {
          this.callbacks.onOpenVoucherWallet?.();
        },
        onDiscoverEgg: (eggId) => this.markEggDiscovered(eggId),
        onToast: (msg) => this.callbacks.onToast(msg),
        spawnSparkleBurst: (pt, count) => this.spawnSparkleBurst(pt, count),
      }
    );

    this.treeDiy = new TreeDiyDecorator(
      this.treeGroup,
      this.treeCenter,
      this.camera,
      domElement,
      photoStore,
      audio,
      {
        onStateChange: (active) => {
          this.controls.enabled = !active;
          if (!active) {
            const lookTarget = this.treeDiy.getOrbitTarget(new THREE.Vector3());
            this.controls.syncFromCamera(this.camera.position, lookTarget);
          }
          this.callbacks.onTreeDiyChange?.(active);
        },
        onOrnamentPlaced: (kind, totalCount) => {
          this.callbacks.onTreeDiyPlaced?.(kind, totalCount);
        },
        onTreeLitUp: (totalCount, isFirstLightUp) => {
          this.callbacks.onTreeDiyLitUp?.(totalCount, isFirstLightUp);
        },
        onOpenVoucherWallet: () => {
          this.callbacks.onOpenVoucherWallet?.();
        },
        onToast: (msg) => this.callbacks.onToast(msg),
        spawnSparkleBurst: (pt, count) => this.spawnSparkleBurst(pt, count),
      }
    );

    this.registerCoreRoomInteractions();

    this.unsubscribePhotos = this.photoStore.subscribe((photos) => {
      this.syncFrameTextures(photos);
    });
  }

  private bindInteractive(obj: THREE.Object3D, meta: InteractiveMeta): void {
    obj.userData.interactive = meta;
    this.interactiveMeshes.push(obj);
  }

  private buildRightZoneFestiveAccents(): void {
    if (!this.assetLoader) return;
    const stagingGroup = new THREE.Group();
    stagingGroup.name = 'right_zone_festive_staging';

    const festiveRoot = new THREE.Group();
    festiveRoot.name = 'right_zone_festive_accents';
    this.scene.add(festiveRoot);

    void this.assetLoader.mountModelSlot(
      'right_zone_festive_accents',
      stagingGroup,
      null,
      { skipNormalize: true },
      (pack) => {
        const mountAccent = (
          nodeName: string,
          pos: [number, number, number],
          rotY: number,
          castShadow = true
        ) => {
          const node = findNamedNode(pack, [nodeName]);
          if (!node) return;
          node.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh) {
              const m = ch as THREE.Mesh;
              m.castShadow = castShadow;
              m.receiveShadow = true;
            }
          });
          const slot = new THREE.Group();
          slot.name = `slot_${nodeName}`;
          slot.position.set(pos[0], pos[1], pos[2]);
          slot.rotation.y = rotY;
          slot.add(node);
          festiveRoot.add(slot);
        };

        // 1. 巴洛克金镜顶部弧形松枝花饰（紧贴镜框上沿，低于镜面顶部留出 4.6cm 净空）
        mountAccent('Mirror_Top_Swag', [3.495, 2.795, -1.85], -Math.PI / 2, true);
        // 2. 钢琴顶板圣诞静物组（3 棵覆霜瓶刷小树 + 复古黄铜浅盘 + 右沿短枝垂落冬青藤，严避钢琴灯与乐谱）
        mountAccent('Piano_Top_Festive_Set', [3.435, 1.1824, -1.85], -Math.PI / 2, true);
        // 3. 右墙三联画左主幅左上角冬青红果角饰（紧贴左主幅外角 (3.495, 2.600, 0.010)）
        mountAccent('RightGallery_Holly_Corner', [3.495, 2.600, 0.010], -Math.PI / 2, false);
        // 4. 右区扩幅复古波斯羊毛暖毯（覆盖 X∈[1.72,3.08], Z∈[-1.26,+0.82]，串联摇摇马、琴凳、打包篮与黑胶边柜前脚）
        mountAccent('RightFloor_Rug', [2.40, 0.001, -0.22], 0, false);
        // 5. 平安夜深胡桃藤编打包篮（黑胶边柜左侧/摇摇马旁安全净空处）
        mountAccent('Wrapping_Supply_Basket', [2.96, 0.0005, -0.46], -1.18, true);
      }
    );

    // 6. 右墙中段复古胡桃木摆锤挂钟（填补右前壁灯 Z=-0.82 与三联画左上角冬青饰 Z=+0.01 间留白）
    const clockSlot = new THREE.Group();
    clockSlot.name = 'slot_right_wall_pendulum_clock';
    clockSlot.position.set(3.495, 2.30, -0.40);
    clockSlot.rotation.y = -Math.PI / 2;
    festiveRoot.add(clockSlot);

    void this.assetLoader.mountModelSlot(
      'right_wall_pendulum_clock',
      clockSlot,
      null,
      { skipNormalize: true },
      (clockModel) => {
        clockModel.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = ch as THREE.Mesh;
            const mat = Array.isArray(m.material) ? m.material[0] : m.material;
            m.castShadow = !(mat && mat.transparent);
            m.receiveShadow = true;
          }
        });
        this.rightWallPendulum = findNamedNode(clockModel, ['Clock_Pendulum']);
      }
    );
  }

  private buildLeftReadingAccents(): void {
    if (!this.assetLoader) return;
    const stagingGroup = new THREE.Group();
    stagingGroup.name = 'left_reading_accents_staging';

    const leftAccentsRoot = new THREE.Group();
    leftAccentsRoot.name = 'left_reading_accents';
    this.scene.add(leftAccentsRoot);

    void this.assetLoader.mountModelSlot(
      'left_reading_accents',
      stagingGroup,
      null,
      { skipNormalize: true },
      (pack) => {
        const mountAccent = (
          nodeName: string,
          pos: [number, number, number],
          rotY: number,
          castShadow = true
        ) => {
          const node = findNamedNode(pack, [nodeName]);
          if (!node) return;
          node.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh) {
              const m = ch as THREE.Mesh;
              m.castShadow = castShadow;
              m.receiveShadow = true;
            }
          });
          const slot = new THREE.Group();
          slot.name = `slot_${nodeName}`;
          slot.position.set(pos[0], pos[1], pos[2]);
          slot.rotation.y = rotY;
          slot.add(node);
          leftAccentsRoot.add(slot);
        };

        // 1. 暖白长毛羊皮毯（左侧阅读角地面围合，严避中央波斯地毯、小火车外轨与木雪橇）
        mountAccent('Reading_Sheepskin_Rug', [-2.36, 0.001, -0.32], 0.42, false);
        // 2. 雕花深胡桃木酒红丝绒小脚凳（与单人扶手椅 rotY=0.96 同向对齐，留足茶几与边几净空）
        mountAccent('Reading_Footstool', [-1.90, 0.0, -0.28], 0.96, true);
        // 3. 左墙书架上方复古暗铜椭圆冬青植物挂画（背面贴左墙 X=-3.495，呼应三联画）
        mountAccent('LeftWall_Botanical_Oval', [-3.495, 2.34, -1.42], Math.PI / 2, true);
      }
    );
  }

  private registerCoreRoomInteractions(): void {
    this.bindInteractive(this.room.fireplaceHitMesh, {
      id: 'int-fireplace',
      label: '雕花石砌壁炉',
      hint: '添柴拨旺炉火 · 迸发温暖金红火星',
      onClick: () => {
        this.fireplace.stoke();
        this.audio.playFireplaceWhoosh();
        this.markEggDiscovered('fireplace');
        this.callbacks.onToast('壁炉火焰瞬间蹿旺，金红火星在炉膛里欢快飞旋！');
      },
    });

    this.room.candleHitMeshes.forEach((hit, idx) => {
      this.bindInteractive(hit, {
        id: `int-mantel-candle-${idx}`,
        label: idx === 0 ? '壁炉左黄铜烛台' : '壁炉右黄铜烛台',
        hint: '吹灭烛火许下 1956 平安夜心愿 · 支持麦克风吹气或长按空格',
        onClick: () => {
          this.markEggDiscovered('candle');
          if (this.callbacks.onOpenCandleWish) {
            this.focusMantelCandles();
            this.callbacks.onOpenCandleWish();
          } else {
            this.toggleMantelCandle(idx);
          }
        },
      });
    });

    this.bindInteractive(this.room.clockHitMesh, {
      id: 'int-mantel-clock',
      label: '壁炉架复古座钟',
      hint: '拨向平安夜零点 · 敲响钟声点亮全屋欢庆灯火',
      onClick: () => {
        this.triggerMidnightClockCelebration();
      },
    });

    this.bindInteractive(this.room.floorLampHitMesh, {
      id: 'int-floor-lamp',
      label: '复古百褶落地灯',
      hint: '轻拉开关 · 一键切换「暗调炉火 / 烛光模式」',
      onClick: () => {
        this.toggleCandleMode();
      },
    });

    this.bindInteractive(this.room.windowHitMesh, {
      id: 'int-frosted-window',
      label: '凝霜冬夜大窗',
      hint: '三段冬夜彩蛋：擦霜 → 点亮北极光 → 驯鹿雪橇掠过窗外',
      onClick: () => {
        this.triggerWindowEasterEgg();
      },
    });

    this.bindInteractive(this.room.returnDoorHitMesh, {
      id: 'int-return-door',
      label: '客厅木门',
      hint: '推门回到屋外 1950s 冬夜街景',
      onClick: () => {
        this.audio.playDoorbell();
        this.callbacks.onReturnExterior();
      },
    });

    this.bindInteractive(this.room.pianoHitMesh, {
      id: 'int-vintage-piano',
      label: '1956 复古立式钢琴',
      hint: '点击开启魔法钢琴派对 · 闭眼敲任意键带动全屋彩灯与小火车起舞',
      onClick: () => {
        this.spawnSparkleBurst(this.room.getPianoKeysWorldPos(), 16);
        if (this.callbacks.onOpenPianoStudio) {
          this.room.pulsePianoKeyNote(0.5);
          this.callbacks.onOpenPianoStudio();
        } else {
          this.setPreset('pianoCorner');
          this.audio.playVintagePianoSilentNight();
          this.room.triggerPianoPlay();
          this.callbacks.onToast('指尖轻触温润象牙琴键，1956 复古立式钢琴奏响暖冬版《平安夜》…');
        }
      },
    });

    // Right Wall Vinyl Credenza Corner 4-Point Rich Interactions
    this.bindInteractive(this.vinylCorner.phonographHitMesh, {
      id: 'int-vinyl-phonograph',
      label: '1956 复古黑胶留声机',
      hint: '点击落针播放 / 切换 3 首 1956 经典圣诞黑胶唱片（与收音机自动互斥）',
      onClick: () => {
        const res = this.audio.cycleVinylTrack();
        this.vinylCorner.setVinylPlaying(res.playing);
        if (res.playing && res.track) {
          const wp = new THREE.Vector3();
          this.vinylCorner.phonographHitMesh.getWorldPosition(wp);
          wp.y += 0.25;
          this.spawnSparkleBurst(wp, 14);
          const radioNote = res.pausedRadio ? '（已自动暂停老收音机）' : '';
          this.callbacks.onToast(`黑胶唱针轻落：《${res.track.title}》${res.track.subtitle} ${radioNote}`);
        } else {
          this.callbacks.onToast('黄铜唱臂优雅抬起归位，黑胶唱片缓缓停转');
        }
      },
    });

    this.bindInteractive(this.vinylCorner.bankersLampHitMesh, {
      id: 'int-bankers-lamp',
      label: '银行家绿玻璃台灯',
      hint: '轻拉黄铜珠链开关翡翠绿玻璃台灯',
      onClick: () => {
        const on = this.vinylCorner.toggleBankersLamp();
        this.audio.playPullChainClick(on);
        this.callbacks.onToast(on ? '轻拉黄铜珠链：翡翠绿玻璃台灯亮起一池暖金阅读光' : '轻拉黄铜珠链：银行家绿玻璃台灯已熄灭');
      },
    });

    this.bindInteractive(this.vinylCorner.candelabraHitMesh, {
      id: 'int-credenza-candelabra',
      label: '圣诞松枝双头烛台',
      hint: '点击点燃或吹熄边柜上的双头黄铜烛台',
      onClick: () => {
        const lit = this.vinylCorner.toggleCandelabra();
        if (lit) {
          this.audio.playSparkleChime();
          const wp = new THREE.Vector3();
          this.vinylCorner.candelabraHitMesh.getWorldPosition(wp);
          wp.y += 0.16;
          this.spawnSparkleBurst(wp, 10);
          this.callbacks.onToast('松枝双头烛台重新燃起温润摇曳的橘红烛火');
        } else {
          this.audio.playCandleBlow();
          this.callbacks.onToast('轻轻吹熄松枝双头烛台，缕缕淡白余烟袅袅升起');
        }
      },
    });

    this.bindInteractive(this.vinylCorner.doorsHitMesh, {
      id: 'int-credenza-doors',
      label: '胡桃木边柜双开门',
      hint: '点击拉开边柜雕花双门，欣赏 1956 复古圣诞收藏品',
      onClick: () => {
        const open = this.vinylCorner.toggleDoors();
        this.audio.playCabinetWoodSlide(false, open);
        this.callbacks.onToast(
          open
            ? '拉开深胡桃木双门：柜内珍藏着黄铜望远镜、彩瓷胡桃夹子、圣诞饼干罐与丝带旧信笺'
            : '轻轻合上胡桃木边柜双开门'
        );
      },
    });

    this.bindInteractive(this.vinylCorner.drawerHitMesh, {
      id: 'int-credenza-drawer',
      label: '边柜珍藏抽屉',
      hint: '点击拉开胡桃木抽屉，查看复古金怀表、火漆印章与圣诞邮票册',
      onClick: () => {
        const open = this.vinylCorner.toggleDrawer();
        this.audio.playCabinetWoodSlide(true, open);
        this.callbacks.onToast(
          open
            ? '拉开墨绿绒衬抽屉：静置着 1956 金怀表、黄铜拆信刀、红蜡火漆印章与圣诞邮票册'
            : '轻推合上边柜珍藏抽屉'
        );
      },
    });

    this.applyAtmosphereToScene();
  }

  getAtmosphere(): InteriorAtmosphereConfig {
    return { ...this.atmosphere };
  }

  setAtmosphere(partial: Partial<InteriorAtmosphereConfig>, persist = true): InteriorAtmosphereConfig {
    this.atmosphere = {
      ...this.atmosphere,
      ...partial,
      treeBrightness: THREE.MathUtils.clamp(
        partial.treeBrightness ?? this.atmosphere.treeBrightness,
        0.35,
        1.65
      ),
      starGlow: THREE.MathUtils.clamp(partial.starGlow ?? this.atmosphere.starGlow, 0.2, 1.8),
      auroraOverride:
        partial.auroraOverride !== undefined
          ? partial.auroraOverride === null
            ? null
            : THREE.MathUtils.clamp(partial.auroraOverride, 0, 1.25)
          : this.atmosphere.auroraOverride,
    };
    this.applyAtmosphereToScene();
    if (persist) {
      saveInteriorAtmosphere(this.atmosphere);
    }
    return this.getAtmosphere();
  }

  resetAtmosphere(): InteriorAtmosphereConfig {
    return this.setAtmosphere({ ...DEFAULT_INTERIOR_ATMOSPHERE }, true);
  }

  private applyAtmosphereToScene(): void {
    const palMeta = getTreePaletteMeta(this.atmosphere.treePalette);
    const patMeta = getTreePatternMeta(this.atmosphere.treePattern);
    const aurMeta = getAuroraPaletteMeta(this.atmosphere.auroraPalette);

    const parsedCols = palMeta.colors.map((hex) => new THREE.Color(hex));
    const haloColorAttr = this.treeBulbHaloGeo?.attributes.aColor as THREE.BufferAttribute | undefined;

    for (let i = 0; i < this.treeBulbColors.length; i++) {
      const c = parsedCols[i % parsedCols.length];
      this.treeBulbColors[i].copy(c);
      if (haloColorAttr) {
        haloColorAttr.setXYZ(i, c.r, c.g, c.b);
      }
    }
    if (haloColorAttr) {
      haloColorAttr.needsUpdate = true;
    }

    if (this.treeBulbHaloMat) {
      this.treeBulbHaloMat.uniforms.uPattern.value = patMeta.index;
      this.treeBulbHaloMat.uniforms.uBrightness.value = this.atmosphere.treeBrightness;
      this.treeBulbHaloMat.uniforms.uWarmTint.value =
        this.atmosphere.treePalette === 'classic-gold'
          ? 1.0
          : this.atmosphere.treePalette === 'amber-candle'
            ? 0.42
            : 0.14;
    }

    if (this.treeFillLight) {
      this.treeFillLight.color.set(palMeta.fillTint);
    }

    this.auroraCoolCol.set(aurMeta.moonTint);
    this.room?.setAuroraStyle(this.atmosphere.auroraPalette, this.atmosphere.auroraOverride);

    if (this.midnightDustMat && !this.miracleMode) {
      if (this.atmosphere.indoorDustMode === 'indoor-snow') {
        this.midnightDustMat.uniforms.uColor.value.set('#eef7ff');
        this.midnightDustMat.uniforms.uBaseSize.value = 0.044;
        this.midnightDustMat.uniforms.uSnowMode.value = 1.0;
      } else {
        this.midnightDustMat.uniforms.uColor.value.set('#ffd076');
        this.midnightDustMat.uniforms.uBaseSize.value = 0.034;
        this.midnightDustMat.uniforms.uSnowMode.value = 0.0;
      }
    }
  }

  pulsePianoNote(normalizedX = 0.5, isAccent = false, isMagic = false): void {
    this.room.pulsePianoKeyNote(normalizedX);
    if (isAccent) {
      this.room.pulsePianoKeyNote(THREE.MathUtils.clamp(normalizedX + (normalizedX > 0.5 ? -0.14 : 0.14), 0.05, 0.95));
      this.spawnSparkleBurst(this.room.getPianoKeysWorldPos(), isMagic ? 10 : 6);
    }

    // Drive whole-room musical party beat pulse across tree bulbs, warm lights, steam train & rocking horse
    this.pianoPartyEnergy = Math.min(1, this.pianoPartyEnergy + (isAccent ? 0.52 : 0.28));
    this.pianoPartyPulse = isAccent ? 1.0 : Math.max(this.pianoPartyPulse, 0.62);
    this.pianoPartyWaveY = 0.58 + (((this.pianoPartyWaveY - 0.58) + (isAccent ? 0.62 : 0.34)) % 2.45);

    this.toys.pulseTrainPartyBoost(isAccent);
    this.toys.pulseRockingHorseParty(isAccent);
  }

  celebratePianoSong(): void {
    this.room.triggerPianoPlay();
    this.pianoPartyFinaleTimer = 3.8;
    this.pianoPartyEnergy = 1.0;
    this.pianoPartyPulse = 1.0;
    this.toys.pulseTrainPartyBoost(true);
    this.toys.pulseRockingHorseParty(true);
    this.spawnSparkleBurst(this.room.getPianoKeysWorldPos(), 28);
    this.spawnSparkleBurst(new THREE.Vector3(this.treeCenter.x, 3.05, this.treeCenter.z), 22);
  }

  focusPianoPartyView(partyWide: boolean): void {
    if (!partyWide) {
      this.setPreset('pianoCorner');
      return;
    }
    this.stopCatPlay(false);
    this.stopTreeDiy(false);
    this.stopStorybookInspect(true, false);
    if (this.trainRideActive) {
      this.trainRideActive = false;
      this.controls.enabled = true;
      this.callbacks.onTrainRideChange?.(false);
    }
    this.activePresetId = 'pianoCorner';
    // Wide living-room concert framing: captures left tree+train, center hearth, and right piano+rocking horse in one frame!
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.85,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(0.46, 1.56, 2.02),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(0.14, 1.24, -2.02),
      fromFov: this.camera.fov,
      toFov: 53,
    };
  }

  focusMantelCandles(): void {
    this.stopCatPlay(false);
    this.stopTreeDiy(false);
    this.stopStorybookInspect(true, false);
    if (this.trainRideActive) {
      this.trainRideActive = false;
      this.controls.enabled = true;
      this.callbacks.onTrainRideChange?.(false);
    }
    this.activePresetId = 'hearthCat';
    // Intimate mantel close-up framing both antique brass candlesticks, slim accent candles, mantel clock & spruce garland
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.82,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(-0.08, 1.88, -1.56),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(-0.02, 1.94, -3.26),
      fromFov: this.camera.fov,
      toFov: 44,
    };
  }

  setMantelCandleWind(strength: number): void {
    this.room.setCandleWind(strength);
  }

  extinguishAllMantelCandles(): void {
    this.room.extinguishAllMantelCandles();
    this.markEggDiscovered('candle');
    this.candleWishAfterglow = 4.6;
  }

  relightAllMantelCandles(): void {
    this.room.relightAllMantelCandles();
    this.markEggDiscovered('candle');
    this.candleWishAfterglow = 0;
    this.spawnSparkleBurst(this.room.getCandleWorldPos(0), 10);
    this.spawnSparkleBurst(this.room.getCandleWorldPos(1), 10);
  }

  areMantelCandlesLit(): boolean {
    return this.room.areMantelCandlesLit();
  }

  /** S10 Finale Act 1: Dim room into hushed candlelight, awaken window aurora, sweep a 3-beat continuous dolly/crane shot */
  beginFinaleAct1(durationSec = 10.5): void {
    if (this.catPlay.isActive()) this.catPlay.stop(true);
    if (this.treeDiy.isActive()) this.treeDiy.stop(true);
    if (this.storybookInspector.isActive() || this.storybookInspector.isCameraFlying()) {
      this.storybookInspector.exit(true, false);
    }
    if (this.trainRideActive) {
      this.trainRideActive = false;
      this.callbacks.onTrainRideChange?.(false);
    }

    if (!this.finaleCinema.active) {
      this.finaleCinema.savedCandleMode = this.candleMode;
      this.finaleCinema.savedPresetId = this.activePresetId;
      this.finaleCinema.savedCamPos.copy(this.camera.position);
      this.finaleCinema.savedCamTarget.copy(this.controls.target);
      this.finaleCinema.savedCamFov = this.camera.fov;
    }

    this.camLerp.active = false;
    this.controls.enabled = false;
    this.finaleCinema.active = true;
    this.finaleCinema.act = 1;
    this.finaleCinema.elapsed = 0;
    this.finaleCinema.duration = Math.max(6, durationSec);
    this.finaleCinema.candleTarget = 0.92;
    this.finaleCinema.dustBoost = 0.68;
    this.finaleCinema.globeBoost = 0;
    this.finaleCinema.globeAwaken = 0;

    // 6-point continuous cinema track inside verified room bounds (zero table/tree/wall clipping!)
    this.finaleCinema.posCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-1.42, 1.86, 1.92),
        new THREE.Vector3(-0.98, 1.30, 1.24),
        new THREE.Vector3(-0.18, 1.18, 0.72),
        new THREE.Vector3(0.58, 1.38, 0.16),
        new THREE.Vector3(1.16, 1.54, -0.38),
        new THREE.Vector3(1.62, 1.62, -0.92),
      ],
      false,
      'centripetal',
      0.5
    );
    this.finaleCinema.targetCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.55, 1.44, -2.55),
        new THREE.Vector3(-0.22, 1.04, -2.90),
        new THREE.Vector3(-0.08, 1.48, -3.35),
        new THREE.Vector3(0.96, 1.74, -3.68),
        new THREE.Vector3(1.98, 1.96, -3.95),
        new THREE.Vector3(2.24, 2.10, -4.75),
      ],
      false,
      'centripetal',
      0.5
    );
    this.finaleCinema.camPosCurve = null;
    this.finaleCinema.lookAtCurve = null;
    this.finaleCinema.camArcKnots = [];
    this.finaleCinema.lookArcKnots = [];
    this.finaleCinema.fovKnots = [];
    this.finaleCinema.globeAwaken = 0;

    // Snap cleanly to Act 1 opening frame so there is zero jump from any previous preset
    const p0 = this.finaleCinema.posCurve.getPointAt(0);
    const t0 = this.finaleCinema.targetCurve.getPointAt(0);
    this.camera.position.copy(p0);
    this.finaleCinema.smoothedLook.copy(t0);
    this.controls.target.copy(t0);
    this.camera.fov = 53;
    this.camera.rotation.z = 0;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(t0);

    // Prepare dark winter night window backdrop + preload 2.5D video sleigh + stoke hearth + gently sweep midnight clock
    this.room.setFinaleWindowCinema(true, 0.44);
    this.room.stopFinaleHeroSleighPass();
    this.fireplace.stoke();
    this.room.triggerMidnightClock();
    this.toys.setTrainThrottle(1, true);
  }

  /** Compute exact normalized arc-length ratio [0..1] for each control point of a CatmullRomCurve3 */
  private computeCurveControlPointArcs(curve: THREE.CatmullRomCurve3, subdivisions = 400): number[] {
    curve.arcLengthDivisions = subdivisions;
    const lengths = curve.getLengths(subdivisions);
    const total = Math.max(1e-6, lengths[lengths.length - 1] ?? 1);
    const n = Math.max(1, curve.points.length - 1);
    const ratios: number[] = [];
    for (let k = 0; k <= n; k++) {
      const idx = Math.min(lengths.length - 1, Math.round((k / n) * subdivisions));
      ratios.push((lengths[idx] ?? 0) / total);
    }
    return ratios;
  }

  /** Build C2-continuous quintic Hermite knots (Fritsch-Carlson harmonic slopes, guaranteed zero overshoot) */
  private buildSmoothQuinticKnots(
    uList: number[],
    sList: number[],
    vOverrides: Partial<Record<number, number>> = {}
  ): Array<{ u: number; s: number; v: number }> {
    const n = uList.length;
    const slopes: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      slopes.push((sList[i + 1] - sList[i]) / Math.max(1e-5, uList[i + 1] - uList[i]));
    }
    const knots: Array<{ u: number; s: number; v: number }> = [];
    for (let i = 0; i < n; i++) {
      let v: number;
      if (vOverrides[i] !== undefined) {
        v = vOverrides[i]!;
      } else if (i === 0) {
        v = slopes[0] * 0.65;
      } else if (i === n - 1) {
        v = slopes[n - 2] * 0.65;
      } else {
        const sL = slopes[i - 1];
        const sR = slopes[i];
        v = sL * sR <= 0 ? 0 : (2 * sL * sR) / (sL + sR);
      }
      // Clamp tangent magnitude for quintic Hermite monotonicity safety (|v * du| <= 1.5 * |ds|)
      if (i > 0) {
        const lim = 1.5 * Math.abs(slopes[i - 1]);
        v = THREE.MathUtils.clamp(v, -lim, lim);
      }
      if (i < n - 1) {
        const lim = 1.5 * Math.abs(slopes[i]);
        v = THREE.MathUtils.clamp(v, -lim, lim);
      }
      knots.push({ u: uList[i], s: sList[i], v });
    }
    return knots;
  }

  /** Evaluate C2-continuous piecewise quintic Hermite spline (zero acceleration at knots) */
  private evalQuinticKnots(knots: Array<{ u: number; s: number; v: number }>, u: number): number {
    if (knots.length === 0) return 0;
    if (u <= knots[0].u) return knots[0].s;
    const last = knots[knots.length - 1];
    if (u >= last.u) return last.s;
    for (let i = 0; i < knots.length - 1; i++) {
      const k0 = knots[i];
      const k1 = knots[i + 1];
      if (u <= k1.u) {
        const du = Math.max(1e-6, k1.u - k0.u);
        const t = THREE.MathUtils.clamp((u - k0.u) / du, 0, 1);
        const t2 = t * t;
        const t3 = t2 * t;
        const t4 = t3 * t;
        const t5 = t4 * t;
        const h00 = 1 - 10 * t3 + 15 * t4 - 6 * t5;
        const h01 = 10 * t3 - 15 * t4 + 6 * t5;
        const h10 = t - 6 * t3 + 8 * t4 - 3 * t5;
        const h11 = -4 * t3 + 7 * t4 - 3 * t5;
        return h00 * k0.s + h10 * (k0.v * du) + h01 * k1.s + h11 * (k1.v * du);
      }
    }
    return last.s;
  }

  /** Compute tight world-space bounding box of visible solid meshes under an Object3D (ignoring invisible hit proxies & particles) */
  private computeVisibleMeshBox(root: THREE.Object3D | null): THREE.Box3 | null {
    if (!root) return null;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    let found = false;
    root.traverse((obj) => {
      if (!obj.visible || obj.userData?.ignoreBounds) return;
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (mats.every((m) => !m || m.visible === false)) return;
      if (mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        if (mesh.geometry.boundingBox) {
          tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
          box.union(tmpBox);
          found = true;
        }
      }
    });
    return found && !box.isEmpty() ? box : null;
  }

  /**
   * Dynamically read the Snow Globe's true world bounding box & foreground tabletop props (hot cocoa, photo frame,
   * gingerbread plate / milk glass) to verify an unobstructed right-front oblique (25°..35°) low-angle hero frame.
   */
  private resolveAct2SnowGlobeFraming(): {
    baseY: number;
    totalH: number;
    domeCenter: THREE.Vector3;
    domeRadius: number;
    holdStartPos: THREE.Vector3;
    holdEndPos: THREE.Vector3;
    pushMidPos: THREE.Vector3;
    pushEndPos: THREE.Vector3;
    holdLookStart: THREE.Vector3;
    holdLookEnd: THREE.Vector3;
    pushEndLook: THREE.Vector3;
    obliqueAzDeg: number;
  } {
    const globeBox = this.computeVisibleMeshBox(this.snowGlobeGroup);
    const baseY = globeBox ? globeBox.min.y : 0.56;
    const topY = globeBox ? globeBox.max.y : baseY + 0.4545;
    const totalH = THREE.MathUtils.clamp(topY - baseY, 0.40, 0.54);
    const center = globeBox
      ? globeBox.getCenter(new THREE.Vector3())
      : new THREE.Vector3(this.snowGlobePos.x, baseY + totalH * 0.5, this.snowGlobePos.z);

    // Measure Glass_Dome node directly when loaded to get exact sphere center & outer radius
    let domeRadius = totalH * 0.366;
    let domeY = baseY + totalH * 0.634;
    const glassDomeNode = this.snowGlobeGroup ? findNamedNode(this.snowGlobeGroup, ['glass_dome']) : null;
    const domeBox = this.computeVisibleMeshBox(glassDomeNode);
    if (domeBox) {
      const domeSize = domeBox.getSize(new THREE.Vector3());
      const measuredR = Math.max(domeSize.x, domeSize.z) * 0.5;
      if (measuredR > 0.12 && measuredR < 0.24) {
        domeRadius = measuredR;
        domeY = domeBox.max.y - measuredR;
      }
    }
    const domeCenter = new THREE.Vector3(center.x, domeY, center.z);

    // Collect foreground tabletop obstacle world AABBs (hot cocoa, photo frame, gingerbread plate & milk cup)
    const obstacles: Array<{ box: THREE.Box3; maxYClamp?: number }> = [];
    const cocoaBox = this.computeVisibleMeshBox(this.cocoaGroup);
    obstacles.push({
      box: cocoaBox ?? new THREE.Box3(new THREE.Vector3(0.135, 0.56, -0.485), new THREE.Vector3(0.305, 0.70, -0.315)),
    });
    const frameBox = this.computeVisibleMeshBox(this.photoFrameGroup);
    obstacles.push({
      box: frameBox ?? new THREE.Box3(new THREE.Vector3(-0.14, 0.56, -1.04), new THREE.Vector3(0.22, 1.01, -0.86)),
    });
    const milkNode = findNamedNode(this.scene, ['glass_milkcup']);
    const milkBox = this.computeVisibleMeshBox(milkNode);
    obstacles.push({
      box: milkBox ?? new THREE.Box3(new THREE.Vector3(0.636, 0.56, -0.377), new THREE.Vector3(0.732, 0.686, -0.281)),
    });
    const plateNode = findNamedNode(this.scene, ['plate_base']);
    const plateBox = this.computeVisibleMeshBox(plateNode);
    if (plateBox) {
      obstacles.push({ box: plateBox, maxYClamp: baseY + 0.032 });
    } else {
      obstacles.push({
        box: new THREE.Box3(new THREE.Vector3(0.385, 0.56, -0.495), new THREE.Vector3(0.695, 0.592, -0.185)),
      });
    }

    const baseHalfR = Math.min(0.152, domeRadius * 0.90);
    const holdLookStart = new THREE.Vector3(domeCenter.x, baseY + totalH * 0.525, domeCenter.z);
    const holdLookEnd = new THREE.Vector3(domeCenter.x, baseY + totalH * 0.560, domeCenter.z);
    const pushEndLook = new THREE.Vector3(domeCenter.x, domeCenter.y, domeCenter.z);

    // Helper: project a true cylindrical silhouette (12-point ring) to 16:9 NDC so round props aren't inflated by √2 box corners
    const aspect = Math.max(1.2, this.camera.aspect || 16 / 9);
    const fProj = 1 / Math.tan(THREE.MathUtils.degToRad(35.0) * 0.5);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tmpFwd = new THREE.Vector3();
    const tmpRight = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpDelta = new THREE.Vector3();
    const tmpPt = new THREE.Vector3();

    const projectCylinder = (
      cam: THREE.Vector3,
      tgt: THREE.Vector3,
      cx: number,
      cz: number,
      y0: number,
      y1: number,
      radius: number
    ) => {
      tmpFwd.subVectors(tgt, cam).normalize();
      tmpRight.crossVectors(tmpFwd, worldUp).normalize();
      tmpUp.crossVectors(tmpRight, tmpFwd);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const px = cx + Math.cos(ang) * radius;
        const pz = cz + Math.sin(ang) * radius;
        for (const py of [y0, y1]) {
          tmpPt.set(px, py, pz);
          tmpDelta.subVectors(tmpPt, cam);
          const czv = tmpDelta.dot(tmpFwd);
          if (czv <= 0.06) continue;
          const nx = (tmpDelta.dot(tmpRight) / czv) * (fProj / aspect);
          const ny = (tmpDelta.dot(tmpUp) / czv) * fProj;
          if (nx < minX) minX = nx;
          if (nx > maxX) maxX = nx;
          if (ny < minY) minY = ny;
          if (ny > maxY) maxY = ny;
        }
      }
      return { minX, maxX, minY, maxY };
    };

    const ray = new THREE.Ray();
    const rayHit = new THREE.Vector3();
    const probeTargets = [
      new THREE.Vector3(domeCenter.x, baseY + totalH * 0.14, domeCenter.z + baseHalfR * 0.72), // brass plaque
      new THREE.Vector3(domeCenter.x - baseHalfR * 0.65, baseY + 0.04, domeCenter.z + baseHalfR * 0.55), // left base foot
      new THREE.Vector3(domeCenter.x + baseHalfR * 0.65, baseY + 0.04, domeCenter.z + baseHalfR * 0.55), // right base foot
    ];

    const isSightlineClear = (camPos: THREE.Vector3): boolean => {
      const baseRect = projectCylinder(
        camPos,
        holdLookStart,
        domeCenter.x,
        domeCenter.z,
        baseY,
        baseY + totalH * 0.34,
        baseHalfR
      );
      const globeDist = camPos.distanceTo(domeCenter);
      const obsCenter = new THREE.Vector3();
      const obsSize = new THREE.Vector3();
      for (const entry of obstacles) {
        const obs = entry.box;
        obs.getCenter(obsCenter);
        obs.getSize(obsSize);
        // Only check objects situated closer to the camera than the Snow Globe (background/rear-left frame never occludes)
        if (camPos.distanceTo(obsCenter) >= globeDist - 0.05) continue;
        const yMax = entry.maxYClamp !== undefined ? Math.min(obs.max.y, entry.maxYClamp) : obs.max.y;
        const obsR = Math.max(obsSize.x, obsSize.z) * 0.5;
        const obsRect = projectCylinder(camPos, holdLookStart, obsCenter.x, obsCenter.z, obs.min.y, yMax, obsR);
        const pad = 0.015;
        const overlapX = obsRect.maxX + pad > baseRect.minX && obsRect.minX - pad < baseRect.maxX;
        const overlapY = obsRect.maxY + pad > baseRect.minY && obsRect.minY - pad < baseRect.maxY;
        if (overlapX && overlapY) return false;
        // 3D ray clearance test to plaque & base rim
        const clampedBox =
          entry.maxYClamp !== undefined
            ? new THREE.Box3(obs.min.clone(), new THREE.Vector3(obs.max.x, yMax, obs.max.z))
            : obs;
        for (const pt of probeTargets) {
          const segLen = camPos.distanceTo(pt);
          ray.origin.copy(camPos);
          ray.direction.subVectors(pt, camPos).normalize();
          if (ray.intersectBox(clampedBox, rayHit) && camPos.distanceTo(rayHit) < segLen - 0.02) {
            return false;
          }
        }
      }
      return true;
    };

    const holdDist = 1.13;
    const candidateAzDegs = [32, 33, 31, 34, 30, 35, 29, 27, 25];
    const candidateHeights = [0.095, 0.106, 0.118];
    let chosenAzDeg = 32;
    let chosenDy = 0.095;
    let foundClear = false;
    const testCam = new THREE.Vector3();

    for (const dy of candidateHeights) {
      for (const azDeg of candidateAzDegs) {
        const azRad = THREE.MathUtils.degToRad(azDeg);
        testCam.set(
          domeCenter.x + Math.sin(azRad) * holdDist,
          domeCenter.y + dy,
          domeCenter.z + Math.cos(azRad) * holdDist
        );
        if (isSightlineClear(testCam)) {
          chosenAzDeg = azDeg;
          chosenDy = dy;
          foundClear = true;
          break;
        }
      }
      if (foundClear) break;
    }

    const azRad = THREE.MathUtils.degToRad(chosenAzDeg);
    const dirX = Math.sin(azRad);
    const dirZ = Math.cos(azRad);

    // Hero low-angle right-front oblique hold start -> slow 7.5cm breathing micro-push -> level optical push into dome
    const holdStartPos = new THREE.Vector3(
      domeCenter.x + dirX * holdDist,
      domeCenter.y + chosenDy,
      domeCenter.z + dirZ * holdDist
    );
    const holdEndPos = new THREE.Vector3(
      domeCenter.x + dirX * (holdDist - 0.075),
      domeCenter.y + chosenDy - 0.008,
      domeCenter.z + dirZ * (holdDist - 0.075)
    );
    const pushMidPos = new THREE.Vector3(
      domeCenter.x + dirX * 0.64,
      domeCenter.y + Math.min(0.046, chosenDy * 0.5),
      domeCenter.z + dirZ * 0.64
    );
    // Stop cleanly at d = max(0.305, domeRadius + 0.135) > near(0.08) so glass rim exits 16:9 left/right edges without near-plane clipping
    const pushEndDist = Math.max(0.305, domeRadius + 0.136);
    const pushEndPos = new THREE.Vector3(
      domeCenter.x + dirX * pushEndDist,
      domeCenter.y + 0.020,
      domeCenter.z + dirZ * pushEndDist
    );

    return {
      baseY,
      totalH,
      domeCenter,
      domeRadius,
      holdStartPos,
      holdEndPos,
      pushMidPos,
      pushEndPos,
      holdLookStart,
      holdLookEnd,
      pushEndLook,
      obliqueAzDeg: chosenAzDeg,
    };
  }

  /**
   * S10 Finale Act 2: Continuous dual-curve cinema track
   * Arch-window sleigh watch -> 0.57s linger release -> wide living-room depth C-arc pullback (0.30s look-ahead across hearth)
   * -> crane descent to unobstructed right-front oblique low-angle Snow Globe hold (~1.42s breathing push)
   * -> level optical push directly into the miniature cottage & fir inside the dome.
   */
  beginFinaleAct2(durationSec = 14.2): void {
    if (!this.finaleCinema.active) {
      this.finaleCinema.savedCandleMode = this.candleMode;
      this.finaleCinema.savedPresetId = this.activePresetId;
      this.finaleCinema.savedCamPos.copy(this.camera.position);
      this.finaleCinema.savedCamTarget.copy(this.controls.target);
      this.finaleCinema.savedCamFov = this.camera.fov;
      this.finaleCinema.smoothedLook.copy(this.controls.target);
      this.room.setFinaleWindowCinema(true, 0.78);
    } else {
      this.room.setFinaleWindowCinema(true, 0.78);
    }

    this.camLerp.active = false;
    this.controls.enabled = false;
    this.finaleCinema.active = true;
    this.finaleCinema.act = 2;
    this.finaleCinema.elapsed = 0;
    this.finaleCinema.duration = Math.max(10.5, durationSec);
    this.finaleCinema.candleTarget = 0.94;
    this.finaleCinema.dustBoost = 0.86;
    this.finaleCinema.globeBoost = 0;
    this.finaleCinema.globeAwaken = 0;
    this.finaleCinema.posCurve = null;
    this.finaleCinema.targetCurve = null;

    const framing = this.resolveAct2SnowGlobeFraming();
    const startPos = this.camera.position.clone();
    const startLook = this.finaleCinema.smoothedLook.clone();
    const startFov = THREE.MathUtils.clamp(this.camera.fov, 38, 54);

    // Continuous 12-point centripetal CatmullRom camera position track (zero hairpin turns, zero hard stops)
    const camPosCurve = new THREE.CatmullRomCurve3(
      [
        startPos,                                  // 0: Seamless handoff from Act 1 end (~1.62, 1.62, -0.92)
        new THREE.Vector3(1.67, 1.59, -0.78),      // 1: Steady sleigh watch track end (u = 0.36)
        new THREE.Vector3(1.60, 1.57, -0.46),      // 2: Soft 0.57s post-sleigh linger & release (u = 0.40)
        new THREE.Vector3(0.98, 1.52, 0.48),       // 3: Graceful crane pullback toward living-room center-back
        new THREE.Vector3(0.64, 1.46, 1.26),       // 4: Grand living-room depth reveal (Tree + Hearth + Window + Table)
        new THREE.Vector3(1.18, 1.32, 1.42),       // 5: Wide single-sweep circular outer arc (zero reversal kink)
        new THREE.Vector3(1.48, 1.12, 0.86),       // 6: Crane smoothly descending into right-front aisle
        new THREE.Vector3(1.32, 0.99, 0.38),       // 7: Aligning with Snow Globe right-front oblique axis
        framing.holdStartPos,                      // 8: Unobstructed right-front 25°..35° low-angle hero hold start (u = 0.74)
        framing.holdEndPos,                        // 9: End of ~1.42s slow breathing micro-push (u = 0.84)
        framing.pushMidPos,                        // 10: Level optical push midpoint along same axis
        framing.pushEndPos,                        // 11: Level optical push end directly facing miniature cottage & fir (u = 1.00)
      ],
      false,
      'centripetal',
      0.5
    );

    // Independent 9-point centripetal CatmullRom gaze curve (leads camera by ~0.30s across hearth into Snow Globe)
    const lookAtCurve = new THREE.CatmullRomCurve3(
      [
        startLook,                                 // 0: Seamless handoff from Act 1 end gaze (~2.24, 2.10, -4.75)
        new THREE.Vector3(2.20, 2.12, -4.68),      // 1: Centered arch-window sleigh gaze
        new THREE.Vector3(1.16, 1.66, -3.72),      // 2: Gaze gently releases window ahead of camera body
        new THREE.Vector3(-0.18, 1.28, -2.95),     // 3: Smoothly sweeps across warm hearth fire & garland toward tree depth
        new THREE.Vector3(0.34, 0.94, -1.52),      // 4: Descending toward coffee-table Snow Globe
        framing.holdLookStart,                     // 5: Locked onto Snow Globe hero framing (base + plaque + dome + 18% headroom)
        framing.holdLookEnd,                       // 6: Subtle 1.6cm upward breath during hold micro-push
        new THREE.Vector3(
          framing.domeCenter.x,
          THREE.MathUtils.lerp(framing.holdLookEnd.y, framing.pushEndLook.y, 0.55),
          framing.domeCenter.z
        ),                                         // 7: Transitioning cleanly to dome center during level optical push
        framing.pushEndLook,                       // 8: Directly aligned with miniature cottage & fir inside glass dome
      ],
      false,
      'centripetal',
      0.5
    );

    const camArcs = this.computeCurveControlPointArcs(camPosCurve, 400);
    const lookArcs = this.computeCurveControlPointArcs(lookAtCurve, 400);

    // Phase milestones (for 14.2s total):
    // 0.00..0.36 (0.00..5.11s): Watch sleigh pass across window panes
    // 0.36..0.40 (5.11..5.68s, ~0.57s): Post-sleigh linger & soft release
    // 0.40..0.55..0.74 (5.68..10.51s): Wide depth C-arc pullback -> crane descent to low-angle oblique hold
    // 0.74..0.84 (10.51..11.93s, ~1.42s): Slow breathing micro-push at hero hold + internal snow awakening
    // 0.84..1.00 (11.93..14.20s, ~2.27s): Smooth accelerating level optical push into dome -> Act 3 warm-gold dissolve
    const leadU = THREE.MathUtils.clamp(0.30 / this.finaleCinema.duration, 0.016, 0.028);

    const camEndSlope = (camArcs[11] - camArcs[9]) / 0.16;
    const camArcKnots = this.buildSmoothQuinticKnots(
      [0.0, 0.36, 0.40, 0.55, 0.74, 0.84, 1.0],
      [camArcs[0], camArcs[1], camArcs[2], camArcs[4], camArcs[8], camArcs[9], camArcs[11]],
      { 6: camEndSlope * 1.25 }
    );

    const lookEndSlope = (lookArcs[8] - lookArcs[6]) / 0.16;
    const lookArcKnots = this.buildSmoothQuinticKnots(
      [0.0, 0.36 - leadU, 0.40 - leadU, 0.55 - leadU, 0.74 - leadU, 0.84, 1.0],
      [lookArcs[0], lookArcs[1], lookArcs[2], lookArcs[3], lookArcs[5], lookArcs[6], lookArcs[8]],
      { 6: lookEndSlope * 1.15 }
    );

    // Smooth optical FOV breathing: Act1 handoff (~43°) -> window 41.2° -> depth reveal 45.2° -> hero hold 35.0° -> breathing 34.4° -> level push 32.8°
    const fovKnots = this.buildSmoothQuinticKnots(
      [0.0, 0.36, 0.55, 0.74, 0.84, 1.0],
      [startFov, 41.2, 45.2, 35.0, 34.4, 32.8],
      { 0: 0, 5: 0 }
    );

    this.finaleCinema.camPosCurve = camPosCurve;
    this.finaleCinema.lookAtCurve = lookAtCurve;
    this.finaleCinema.camArcKnots = camArcKnots;
    this.finaleCinema.lookArcKnots = lookArcKnots;
    this.finaleCinema.fovKnots = fovKnots;

    // Trigger 2.5D window sleigh pass so it clears the left pane right around u ≈ 0.36 (leaving ~0.57s linger before pullback)
    this.room.triggerFinaleHeroSleighPass(this.finaleCinema.duration * 0.435);
  }

  /** S10 Finale cleanup: Restore 100% of original room lights, window depth, camera pose/FOV & controls */
  endFinaleMode(restoreCamera = true): void {
    const wasActive = this.finaleCinema.active;
    this.finaleCinema.active = false;
    this.finaleCinema.act = 0;
    this.finaleCinema.candleTarget = 0;
    this.finaleCinema.dustBoost = 0;
    this.finaleCinema.globeBoost = 0;
    this.finaleCinema.globeAwaken = 0;
    this.finaleCinema.posCurve = null;
    this.finaleCinema.targetCurve = null;
    this.finaleCinema.camPosCurve = null;
    this.finaleCinema.lookAtCurve = null;
    this.finaleCinema.camArcKnots = [];
    this.finaleCinema.lookArcKnots = [];
    this.finaleCinema.fovKnots = [];

    this.room.stopFinaleHeroSleighPass();
    this.room.setFinaleWindowCinema(false);
    this.camera.rotation.z = 0;

    if (wasActive) {
      this.candleMode = this.finaleCinema.savedCandleMode;
      this.callbacks.onCandleModeChange?.(this.candleMode);
      if (restoreCamera) {
        this.camLerp.active = false;
        this.controls.enabled = true;
        this.activePresetId = this.finaleCinema.savedPresetId || 'livingOverview';
        this.camera.position.copy(this.finaleCinema.savedCamPos);
        this.controls.target.copy(this.finaleCinema.savedCamTarget);
        this.camera.fov = this.finaleCinema.savedCamFov || 50;
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.controls.target);
        this.controls.syncFromCamera(this.camera.position, this.controls.target);
      }
    }

    // Immediately restore all Snow Globe lighting, glass clarity & shader uniforms to baseline (zero residual boost)
    this.applySnowGlobeVisualState(this.candleBlend, 1.0, 0, 0);
  }

  isFinaleActive(): boolean {
    return this.finaleCinema.active;
  }

  private markEggDiscovered(eggId: string): void {
    if (!INTERIOR_EGG_CATALOG.some((e) => e.id === eggId)) return;
    if (this.discoveredEggs.has(eggId)) return;
    this.discoveredEggs.add(eggId);
    const unlockedNow = !this.miracleUnlocked && this.discoveredEggs.size >= INTERIOR_EGG_CATALOG.length;
    if (unlockedNow) {
      this.miracleUnlocked = true;
    }
    this.callbacks.onEggProgressChange?.(Array.from(this.discoveredEggs), this.miracleUnlocked);
    if (unlockedNow) {
      window.setTimeout(() => this.triggerChristmasEveMiracle(), 650);
    }
  }

  getDiscoveredEggs(): string[] {
    return Array.from(this.discoveredEggs);
  }

  isMiracleUnlocked(): boolean {
    return this.miracleUnlocked;
  }

  /** 一键重置室内游玩进度：清空 10 项图鉴进度、奇迹标志、盲盒开合、饼干、蜡烛、窗景、氛围、DIY 树饰与逗猫连锁进度 */
  resetPlayProgressForGifting(): void {
    this.discoveredEggs.clear();
    this.miracleUnlocked = false;
    this.miracleMode = false;
    this.midnightCelebrateTimer = 0;
    this.treeDiy.resetProgressForGifting();
    this.catPlay.resetProgressForGifting();
    this.toys.resetCookies(true);
    this.room.relightAllMantelCandles();
    this.room.resetWindowStage();
    for (const b of this.blindBoxGifts) {
      b.targetOpen = false;
      b.openProgress = 0;
      b.popTimer = 0;
      b.squashTimer = 0;
    }
    this.setAtmosphere({ ...DEFAULT_INTERIOR_ATMOSPHERE }, false);
    try {
      window.localStorage.removeItem('xmas1956_atmosphere_v1');
    } catch {
      // Ignore storage errors
    }
    this.callbacks.onEggProgressChange?.([], false);
  }

  /** Pause/resume Act II window sleigh video cleanly on browser tab visibility changes */
  setFinaleVideoPaused(paused: boolean): void {
    this.room.setFinaleSleighVideoPaused(paused);
  }

  toggleMantelCandle(index: number): boolean {
    const lit = this.room.toggleCandle(index);
    const wp = this.room.getCandleWorldPos(index);
    this.markEggDiscovered('candle');
    if (lit) {
      this.audio.playCandleLight();
      this.spawnSparkleBurst(wp, 10);
      this.callbacks.onToast('擦亮火柴，暖金烛火在古典黄铜烛台上重新跃动起来！');
    } else {
      this.audio.playCandleBlow();
      this.callbacks.onToast('轻轻一吹，烛火熄灭，一缕淡淡青烟在壁炉架上方袅袅升起');
    }
    return lit;
  }

  triggerChristmasEveMiracle(): void {
    this.miracleMode = true;
    this.midnightCelebrateTimer = 12.0;
    this.fireplace.stoke();
    this.room.triggerMidnightClock();
    if (this.room.getWindowStage() < 2) {
      this.room.triggerWindowStage();
      this.room.triggerWindowStage();
    }
    this.audio.playMiracleFanfare();
    this.spawnSparkleBurst(new THREE.Vector3(-1.55, 2.0, -3.25), 34);
    this.spawnSparkleBurst(new THREE.Vector3(this.treeCenter.x, 2.75, this.treeCenter.z), 42);
    this.spawnSparkleBurst(new THREE.Vector3(-0.12, 1.05, -0.66), 28);
    this.callbacks.onToast('✨ 1956 平安夜奇迹降临！全屋金色飘雪与圣诞灯光大秀为你点亮！');
  }

  toggleTrainRide(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.trainRideActive;
    if (next === this.trainRideActive) return this.trainRideActive;
    this.trainRideActive = next;
    if (this.trainRideActive) {
      if (this.catPlay.isActive()) {
        this.catPlay.stop(false);
      }
      if (this.treeDiy.isActive()) {
        this.treeDiy.stop(false);
      }
      if (this.storybookInspector.isActive() || this.storybookInspector.isCameraFlying()) {
        this.storybookInspector.exit(true, false);
      }
      this.preRideCamPos.copy(this.camera.position);
      this.preRideTarget.copy(this.controls.target);
      this.preRideFov = this.camera.fov;
      this.camLerp.active = false;
      this.controls.enabled = false;
      this.toys.ensureTrainRunning();
      this.callbacks.onToast('呜——已登上圣诞迷你蒸汽小火车！低位跟车绕树环游中（按 Esc 或再点退出）');
    } else {
      this.controls.enabled = true;
      this.camLerp = {
        active: true,
        t: 0,
        dur: 0.78,
        fromPos: this.camera.position.clone(),
        toPos: this.preRideCamPos.clone(),
        fromTarget: this.controls.target.clone(),
        toTarget: this.preRideTarget.clone(),
        fromFov: this.camera.fov,
        toFov: this.preRideFov,
      };
      this.callbacks.onToast('已下车，恢复圣诞客厅自由探索视角');
    }
    this.toys.setTrainChugActive(this.trainRideActive || this.trainConsoleOpen);
    this.callbacks.onTrainRideChange?.(this.trainRideActive);
    return this.trainRideActive;
  }

  isTrainRideActive(): boolean {
    return this.trainRideActive;
  }

  setTrainConsoleOpen(open: boolean): void {
    this.trainConsoleOpen = open;
    this.toys.setTrainChugActive(this.trainRideActive || this.trainConsoleOpen);
  }

  getTrainState(): TrainControlState {
    return this.toys.getTrainState();
  }

  setTrainThrottle(throttle: TrainThrottle, silent = false): TrainControlState {
    return this.toys.setTrainThrottle(throttle, silent);
  }

  setTrainHeadlight(on: boolean): TrainControlState {
    return this.toys.setTrainHeadlight(on);
  }

  setTrainSmokeStyle(style: TrainSmokeStyle): TrainControlState {
    return this.toys.setTrainSmokeStyle(style);
  }

  setTrainCameraView(view: TrainCameraView): TrainControlState {
    return this.toys.setTrainCameraView(view);
  }

  blowTrainWhistle(): void {
    this.toys.blowTrainWhistle();
  }

  ringTrainBell(): void {
    this.toys.ringTrainBell();
  }

  releaseTrainSteam(): void {
    this.toys.releaseTrainSteam();
  }

  emergencyStopTrain(): TrainControlState {
    return this.toys.emergencyStopTrain();
  }

  triggerMidnightClockCelebration(): void {
    this.miracleMode = false;
    this.room.triggerMidnightClock();
    this.fireplace.stoke();
    this.midnightCelebrateTimer = 6.2;
    this.audio.playMidnightChime();
    this.markEggDiscovered('clock');
    this.spawnSparkleBurst(new THREE.Vector3(-1.55, 1.95, -3.35), 24);
    this.spawnSparkleBurst(new THREE.Vector3(this.treeCenter.x, 2.8, this.treeCenter.z), 28);
    this.callbacks.onToast('当——平安夜零点钟声敲响！全屋圣诞灯火与金尘一同为你欢庆闪烁！');
  }

  triggerWindowEasterEgg(): number {
    const stage = this.room.triggerWindowStage();
    if (stage === 1) {
      this.audio.playFrostWipe();
      this.callbacks.onToast('沙沙轻拭窗玻璃，凝霜散去，窗外漫天冬雪清晰跃入眼帘（1/3）');
    } else if (stage === 2) {
      this.audio.playSparkleChime();
      this.callbacks.onToast('翡翠与紫罗兰北极光在窗外夜空流动绽放，冷蓝幽光映亮窗帘！（2/3）');
    } else if (stage === 3) {
      this.audio.playSantaSleighBells();
      this.callbacks.onToast('叮铃铃！圣诞老人正驾着红鼻驯鹿雪橇从极光窗外优雅掠过！（3/3）');
    } else {
      this.audio.playFrostWipe();
      this.callbacks.onToast('冬夜寒霜悄然重回窗角，静待下一次轻拭唤醒极光');
    }
    return stage;
  }

  toggleCandleMode(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.candleMode;
    this.candleMode = next;
    this.audio.playSwitchClick();
    this.markEggDiscovered('lamp');
    this.callbacks.onCandleModeChange?.(this.candleMode);
    this.callbacks.onToast(
      this.candleMode
        ? '已切换至「暗调炉火 / 烛光模式」：关掉顶灯，只留跃动炉火、微光烛台、细碎树灯与冷蓝极光'
        : '已恢复客厅温馨暖光照明'
    );
    return this.candleMode;
  }

  isCandleMode(): boolean {
    return this.candleMode;
  }

  resetGingerbreadCookies(): void {
    this.toys.resetCookies();
  }

  /** S6: Toggle 1956 Living Room Orange Cat Laser/Yarn Playground */
  toggleCatPlay(): boolean {
    if (this.catPlay.isActive()) {
      this.catPlay.stop(false);
      this.setPreset('livingOverview');
      return false;
    }
    if (this.trainRideActive) {
      this.toggleTrainRide(false);
    }
    if (this.treeDiy.isActive()) {
      this.treeDiy.stop(false);
    }
    if (this.storybookInspector.isActive() || this.storybookInspector.isCameraFlying()) {
      this.storybookInspector.exit(true, false);
      this.controls.enabled = true;
    }
    const pose = CatPlayController.PLAY_CAMERA_POSE;
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.72,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...pose.position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...pose.target),
      fromFov: this.camera.fov,
      toFov: pose.fov,
    };
    return this.catPlay.start();
  }

  stopCatPlay(immediate = false): boolean {
    const wasActive = this.catPlay.stop(immediate);
    if (wasActive && !immediate) {
      this.setPreset('livingOverview');
    }
    return wasActive;
  }

  isCatPlayActive(): boolean {
    return this.catPlay.isActive();
  }

  /** S7: Toggle 1956 Indoor Christmas Tree DIY Ornament & Photo Crystal Globe Studio */
  toggleTreeDiy(): boolean {
    if (this.treeDiy.isActive()) {
      this.treeDiy.stop(false);
      this.setPreset('livingOverview');
      return false;
    }
    if (this.trainRideActive) {
      this.toggleTrainRide(false);
    }
    if (this.catPlay.isActive()) {
      this.catPlay.stop(false);
    }
    if (this.storybookInspector.isActive() || this.storybookInspector.isCameraFlying()) {
      this.storybookInspector.exit(true, false);
    }
    const pose = TreeDiyDecorator.WORK_CAMERA_POSE;
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.72,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...pose.position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...pose.target),
      fromFov: this.camera.fov,
      toFov: pose.fov,
      onDone: () => {
        this.treeDiy.notifyIntroCameraArrived();
      },
    };
    return this.treeDiy.start();
  }

  stopTreeDiy(immediate = false): boolean {
    const wasActive = this.treeDiy.stop(immediate);
    if (wasActive && !immediate) {
      this.setPreset('livingOverview');
    }
    return wasActive;
  }

  isTreeDiyActive(): boolean {
    return this.treeDiy.isActive();
  }

  /** Immersive tabletop close-up inspector for the 1956 3-stage pop-up storybook */
  openStorybookInspector(stage?: StorybookStage): boolean {
    if (this.finaleCinema.active) return false;
    if (this.trainRideActive) {
      this.toggleTrainRide(false);
    }
    if (this.catPlay.isActive()) {
      this.catPlay.stop(false);
    }
    if (this.treeDiy.isActive()) {
      this.treeDiy.stop(false);
    }
    return this.storybookInspector.enter(this.controls.target, stage);
  }

  stopStorybookInspect(immediate = false, closeBook = true): boolean {
    const stopped = this.storybookInspector.exit(immediate, closeBook);
    if (stopped && immediate && !this.finaleCinema.active && !this.trainRideActive && !this.treeDiy.isActive()) {
      this.controls.syncFromCamera(this.camera.position, this.controls.target);
      this.controls.enabled = true;
    }
    return stopped;
  }

  isStorybookInspectActive(): boolean {
    return this.storybookInspector.isActive();
  }

  /** Helper hook for QA / scripted easter-egg walkthroughs */
  triggerEasterEgg(
    kind:
      | 'train'
      | 'cat'
      | 'nutcracker'
      | 'storybook'
      | 'cookie'
      | 'clock'
      | 'window'
      | 'candle'
      | 'candle_blow'
      | 'radio'
      | 'musicbox'
  ): void {
    switch (kind) {
      case 'train':
        this.toys.triggerTrain();
        break;
      case 'cat':
        this.toys.triggerCat();
        break;
      case 'nutcracker':
        this.toys.triggerNutcracker();
        break;
      case 'storybook':
        this.toys.triggerStorybook();
        break;
      case 'cookie':
        this.toys.triggerCookies();
        break;
      case 'clock':
        this.triggerMidnightClockCelebration();
        break;
      case 'window':
        this.triggerWindowEasterEgg();
        break;
      case 'candle':
        this.toggleCandleMode();
        break;
      case 'candle_blow':
        this.toggleMantelCandle(0);
        break;
      case 'radio':
        this.toys.triggerRadio();
        break;
      case 'musicbox': {
        this.musicBoxSpeed = 7.2;
        const name = this.audio.nextMelody();
        this.callbacks.onToast(`旋转木马八音盒发条轻转，正在演奏：${name}`);
        break;
      }
    }
  }

  setCustomCamera(position: [number, number, number], target: [number, number, number], fov = 45): void {
    if (this.catPlay.isActive()) {
      this.catPlay.stop(false);
    }
    if (this.treeDiy.isActive()) {
      this.treeDiy.stop(false);
    }
    if (this.storybookInspector.isActive() || this.storybookInspector.isCameraFlying()) {
      this.storybookInspector.exit(true, false);
      this.controls.enabled = true;
    }
    if (this.trainRideActive) {
      this.trainRideActive = false;
      this.controls.enabled = true;
      this.callbacks.onTrainRideChange?.(false);
    }
    this.camLerp.active = false;
    this.camera.position.set(...position);
    this.controls.target.set(...target);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.controls.target);
    this.controls.syncFromCamera(this.camera.position, this.controls.target);
  }

  private buildMidnightCelebrationDust(): void {
    const count = 240;
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3); // x: sizeMul, y: phase, z: speedMul
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 6.2;
      pos[i * 3 + 1] = 0.30 + Math.random() * 3.42;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6.8;

      seeds[i * 3] = 0.65 + Math.pow(Math.random(), 1.25) * 0.95;
      seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 3 + 2] = 0.72 + Math.random() * 0.56;
    }
    this.midnightDustGeo = new THREE.BufferGeometry();
    this.midnightDustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.midnightDustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    const initDpr = Math.min(window.devicePixelRatio || 1, 2);
    const initVh = Math.max(1, window.innerHeight * initDpr);
    this.midnightDustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uViewportHeight: { value: initVh },
        uPixelRatio: { value: initDpr },
        uColor: { value: new THREE.Color('#ffd076') },
        uBaseSize: { value: 0.034 },
        uOpacity: { value: 0 },
        uSnowMode: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uViewportHeight;
        uniform float uPixelRatio;
        uniform float uBaseSize;
        uniform float uOpacity;
        uniform float uSnowMode;
        varying float vAlpha;
        varying float vSnowMode;

        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float projH = uViewportHeight * 0.5 * projectionMatrix[1][1];
          float dist = max(0.75, -mvPosition.z);
          float minPx = mix(3.2, 4.2, uSnowMode) * uPixelRatio;
          float maxPx = mix(26.0, 34.0, uSnowMode) * uPixelRatio;
          gl_PointSize = clamp(uBaseSize * aSeed.x * projH / dist, minPx, maxPx);

          float heightFade = smoothstep(0.22, 0.58, position.y) * smoothstep(3.78, 3.46, position.y);
          float midUpperLift = mix(1.0, 0.82 + 0.34 * smoothstep(1.05, 2.25, position.y) * smoothstep(3.78, 3.10, position.y), 1.0 - uSnowMode);
          float dustTwinkle = 0.68 + 0.32 * sin(uTime * (2.1 * aSeed.z) + aSeed.y);
          float snowPulse = 0.84 + 0.16 * sin(uTime * (1.25 * aSeed.z) + aSeed.y);
          vAlpha = uOpacity * heightFade * midUpperLift * mix(dustTwinkle, snowPulse, uSnowMode);
          vSnowMode = uSnowMode;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        varying float vSnowMode;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv) * 2.0;
          if (r > 1.0) discard;

          // Warm golden dust mote: luminous core + velvety bokeh halo
          float dustCore = exp(-r * r * 5.2);
          float dustHalo = pow(max(0.0, 1.0 - r), 2.15) * 0.56;
          float dustShape = clamp(dustCore * 0.92 + dustHalo, 0.0, 1.0);

          // Indoor snowflake: plump soft circular puff with feathered perimeter
          float snowBody = smoothstep(0.96, 0.20, r);
          float snowCore = smoothstep(0.42, 0.0, r) * 0.22;
          float snowShape = clamp(snowBody + snowCore, 0.0, 1.0);

          float shape = mix(dustShape, snowShape, vSnowMode);
          vec3 col = mix(uColor, vec3(1.0, 0.88, 0.62), (1.0 - vSnowMode) * dustCore * 0.24);
          gl_FragColor = vec4(col, shape * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(this.midnightDustGeo, this.midnightDustMat);
    dust.userData.ignoreAO = true;
    dust.renderOrder = 4;
    dust.frustumCulled = false;
    this.scene.add(dust);
  }

  private buildIndoorChristmasTree(textures: ProceduralTextureLibrary): void {
    const treeGroup = new THREE.Group();
    treeGroup.position.copy(this.treeCenter);
    this.treeGroup = treeGroup;

    // Lightweight procedural fallback tree (replaced automatically by Blender christmas_tree_indoor.glb!)
    const treeProceduralFallback = new THREE.Group();
    treeProceduralFallback.name = 'indoor_tree_procedural_fallback';
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.19, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: '#452818', roughness: 0.9 })
    );
    trunk.position.y = 0.36;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.70, 0.05, 20),
      new THREE.MeshStandardMaterial({ color: '#7a141b', roughness: 0.88 })
    );
    skirt.position.y = 0.025;
    treeProceduralFallback.add(trunk, skirt);

    const pineMat = new THREE.MeshStandardMaterial({
      color: '#0e3c1f',
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const inBoughGeo = createPineFrondClusterGeometry();
    const inBoughMats: THREE.Matrix4[] = [];
    const bDummy = new THREE.Object3D();
    for (let t = 0; t < 11; t++) {
      const u = t / 10;
      const rad = THREE.MathUtils.lerp(0.72, 0.11, Math.pow(u, 0.88));
      const y = 0.72 + u * 2.40;
      const nBoughs = Math.max(6, Math.round(20 - u * 12));
      for (let b = 0; b < nBoughs; b++) {
        const ang = (b / nBoughs) * Math.PI * 2 + t * 0.65;
        const r = rad * (0.28 + ((b + t) % 3) * 0.1);
        bDummy.position.set(Math.cos(ang) * r, y - 0.1, Math.sin(ang) * r);
        bDummy.rotation.set(-0.14 - u * 0.14, -ang + Math.PI / 2, 0);
        const sc = THREE.MathUtils.lerp(0.62, 0.24, Math.pow(u, 0.85));
        bDummy.scale.set(sc * 1.05, sc, sc);
        bDummy.updateMatrix();
        inBoughMats.push(bDummy.matrix.clone());
      }
    }
    const inBoughInst = new THREE.InstancedMesh(inBoughGeo, pineMat, inBoughMats.length);
    inBoughMats.forEach((m, idx) => inBoughInst.setMatrixAt(idx, m));
    inBoughInst.instanceMatrix.needsUpdate = true;
    treeProceduralFallback.add(inBoughInst);
    treeGroup.add(treeProceduralFallback);

    if (this.assetLoader) {
      void this.assetLoader.mountModelSlot('christmas_tree_indoor', treeGroup, treeProceduralFallback);
    }

    // 580 DUAL-LAYER WARM FAIRY TREE LIGHTS: crisp warm tungsten cores + velvet GPU bokeh halo & subtle cross-flare
    // Uses BVH-measured outer tip envelope across ALL height bands (bottom, middle-upper, and spire) so ZERO dark bands occur!
    const bulbCount = 580;
    this.treeBulbInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0080, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      bulbCount
    );
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color('#ffe8b4'),
      new THREE.Color('#ffd685'),
      new THREE.Color('#fff3d4'),
      new THREE.Color('#ffc766'),
      new THREE.Color('#ffe09c'),
    ];

    const haloPositions = new Float32Array(bulbCount * 3);
    const haloColors = new Float32Array(bulbCount * 3);
    const haloSizes = new Float32Array(bulbCount);
    const haloPhases = new Float32Array(bulbCount);
    const haloSpeeds = new Float32Array(bulbCount);

    // Exact BVH-raycast outer-tip radius profile (aligned to max_r in mid-upper crown so lights shine cleanly over lush needles!)
    const canopyProfile: Array<[number, number]> = [
      [0.48, 0.745],
      [0.85, 0.668],
      [1.25, 0.542],
      [1.65, 0.422],
      [2.05, 0.316],
      [2.45, 0.192],
      [2.75, 0.122],
      [2.98, 0.062],
    ];
    const sampleCanopyOuterR = (yVal: number): number => {
      if (yVal <= canopyProfile[0][0]) return canopyProfile[0][1];
      for (let k = 0; k < canopyProfile.length - 1; k++) {
        const [y0, r0] = canopyProfile[k];
        const [y1, r1] = canopyProfile[k + 1];
        if (yVal <= y1) {
          const t = (yVal - y0) / (y1 - y0);
          return THREE.MathUtils.lerp(r0, r1, t);
        }
      }
      return canopyProfile[canopyProfile.length - 1][1];
    };

    // Single continuous monotonic height curve from y = 0.48m -> 3.00m (guarantees ZERO empty horizontal bands!)
    // Exponent 0.62 balances wider lower circumference with rich middle & upper-spire sparkle
    for (let i = 0; i < bulbCount; i++) {
      const u = i / (bulbCount - 1);
      const yFrac = 1 - Math.pow(1 - u, 0.62);
      const y = 0.48 + yFrac * 2.52;
      const baseRad = sampleCanopyOuterR(y);
      // Sit cleanly on the outer needle tips (+4mm..+20mm) — brightly visible without floating off the tree
      const depthOffset = 0.004 + ((i * 37) % 9) * 0.0020;
      const rad = Math.max(0.044, baseRad + depthOffset);
      const ang = i * 2.3999632; // Fibonacci golden spiral for lush organic wrap

      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      dummy.position.set(px, y, pz);
      const isHeroBulb = i % 5 === 0;
      dummy.scale.setScalar(isHeroBulb ? 1.12 : 0.76 + (i % 4) * 0.09);
      dummy.updateMatrix();
      this.treeBulbInst.setMatrixAt(i, dummy.matrix);

      const c = palette[i % palette.length].clone();
      this.treeBulbColors.push(c);
      this.treeBulbInst.setColorAt(i, c.clone().multiplyScalar(2.15));

      haloPositions[i * 3] = px;
      haloPositions[i * 3 + 1] = y;
      haloPositions[i * 3 + 2] = pz;
      haloColors[i * 3] = c.r;
      haloColors[i * 3 + 1] = c.g;
      haloColors[i * 3 + 2] = c.b;
      haloSizes[i] = isHeroBulb ? 0.165 + (i % 3) * 0.025 : 0.085 + (i % 4) * 0.016;
      haloPhases[i] = i * 1.37;
      haloSpeeds[i] = 1.45 + (i % 5) * 0.26;
    }
    this.treeBulbInst.instanceMatrix.needsUpdate = true;
    if (this.treeBulbInst.instanceColor) this.treeBulbInst.instanceColor.needsUpdate = true;
    treeGroup.add(this.treeBulbInst);

    this.treeBulbHaloGeo = new THREE.BufferGeometry();
    this.treeBulbHaloGeo.setAttribute('position', new THREE.BufferAttribute(haloPositions, 3));
    this.treeBulbHaloGeo.setAttribute('aColor', new THREE.BufferAttribute(haloColors, 3));
    this.treeBulbHaloGeo.setAttribute('aSize', new THREE.BufferAttribute(haloSizes, 1));
    this.treeBulbHaloGeo.setAttribute('aPhase', new THREE.BufferAttribute(haloPhases, 1));
    this.treeBulbHaloGeo.setAttribute('aSpeed', new THREE.BufferAttribute(haloSpeeds, 1));

    const initVh = Math.max(1, window.innerHeight * Math.min(window.devicePixelRatio || 1, 2));
    this.treeBulbHaloMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uViewportHeight: { value: initVh },
        uCandleBlend: { value: 0 },
        uCelebrate: { value: 0 },
        uMiracle: { value: 0 },
        uPattern: { value: 0 },
        uBrightness: { value: 1.0 },
        uWarmTint: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        uniform float uTime;
        uniform float uViewportHeight;
        uniform float uCandleBlend;
        uniform float uCelebrate;
        uniform float uMiracle;
        uniform float uPattern;
        uniform float uBrightness;
        varying vec3 vColor;
        varying float vAlpha;

        vec3 hsl2rgb(vec3 c) {
          vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
          return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
        }

        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float basePulse = 0.74 + 0.26 * sin(uTime * aSpeed + aPhase);
          if (uPattern > 0.5 && uPattern < 1.5) {
            // steady
            basePulse = 0.94 + 0.06 * sin(uTime * 0.75 + aPhase);
          } else if (uPattern >= 1.5 && uPattern < 2.5) {
            // twinkle
            float s = 0.5 + 0.5 * sin(uTime * (aSpeed * 2.35) + aPhase * 2.1);
            basePulse = 0.34 + 0.96 * pow(s, 2.4);
          } else if (uPattern >= 2.5 && uPattern < 3.5) {
            // candle-flicker: 1956 warm tungsten / candle thermal-inertia micro-shimmer (< 1.08 bloom safe)
            float yNorm = clamp((position.y - 0.48) / 2.52, 0.0, 1.0);
            basePulse = 0.75
              + 0.13 * sin(uTime * 2.1 + aPhase)
              + 0.07 * sin(uTime * 5.3 + aPhase * 1.7)
              + 0.05 * sin(uTime * 0.65 + yNorm * 3.14159 + aPhase * 0.23);
          } else if (uPattern >= 3.5) {
            // warm-swell: ultra-wide slow hearth warmth gliding up canopy (~8s cycle, min >= 0.60, max <= 1.00)
            float yNorm = clamp((position.y - 0.48) / 2.52, 0.0, 1.0);
            float swell = 0.5 + 0.5 * cos(uTime * 0.785 - yNorm * 2.8);
            float micro = 0.5 + 0.5 * sin(uTime * 1.05 + aPhase * 0.85);
            basePulse = 0.60 + 0.35 * swell + 0.05 * micro;
          }

          float wave = 0.5 + 0.5 * sin(uTime * 11.0 - aPhase * 0.16);
          float pulse = mix(basePulse, 0.85 + wave * 0.65, uCelebrate);

          vec3 col = aColor;
          if (uMiracle > 0.01) {
            float hue = fract(uTime * 0.22 + aPhase * 0.011);
            vec3 rainbow = hsl2rgb(vec3(hue, 0.82, 0.66));
            col = mix(col, mix(rainbow, aColor, 0.30), uMiracle);
          }

          float projH = uViewportHeight * 0.5 * projectionMatrix[1][1];
          float brightScale = mix(0.84, 1.14, clamp((uBrightness - 0.35) / 1.30, 0.0, 1.0));
          float sizeBoost = (1.0 + uCandleBlend * 0.22 + uCelebrate * 0.28) * (0.90 + pulse * 0.16) * brightScale;
          gl_PointSize = clamp(aSize * sizeBoost * projH / max(0.35, -mvPosition.z), 4.0, 96.0);

          vColor = col;
          vAlpha = (0.44 + uCandleBlend * 0.18 + uCelebrate * 0.24) * pulse * uBrightness;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uWarmTint;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv) * 2.0;
          if (r > 1.0) discard;

          // Velvet bokeh halo: crisp bright hot core + warm soft exponential falloff + subtle 4-ray star glint
          float core = exp(-r * r * 14.0);
          float halo = pow(max(0.0, 1.0 - r), 2.55) * 0.62;
          float crossRay = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.2)
                         + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.2);
          float intensity = core * 0.92 + halo + crossRay * 0.16 * max(0.0, 1.0 - r);
          vec3 outerCol = mix(vColor, vColor * vec3(1.0, 0.78, 0.42), uWarmTint);
          vec3 tint = mix(outerCol, vec3(1.0, 0.97, 0.88), core * 0.72);
          gl_FragColor = vec4(tint * intensity * vAlpha, intensity * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const treeBulbHaloPoints = new THREE.Points(this.treeBulbHaloGeo, this.treeBulbHaloMat);
    treeBulbHaloPoints.userData.ignoreAO = true;
    treeBulbHaloPoints.renderOrder = 4;
    treeGroup.add(treeBulbHaloPoints);

    // 3D Faceted Golden Bethlehem Treetop Star + Vintage Brass Spiral Coil Base (center Y=3.48m, bottom tips Y=3.348m > 3.30m spire -> zero branch clipping!)
    const starPositions: number[] = [];
    const rOuter = 0.162;
    const rInner = 0.062;
    const zRidge = 0.052;
    const ringPts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOuter : rInner;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      ringPts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let i = 0; i < 10; i++) {
      const [x1, y1] = ringPts[i];
      const [x2, y2] = ringPts[(i + 1) % 10];
      // Front faceted pyramid face
      starPositions.push(0, 0, zRidge, x1, y1, 0, x2, y2, 0);
      // Back faceted pyramid face (reversed winding)
      starPositions.push(0, 0, -zRidge, x2, y2, 0, x1, y1, 0);
    }
    const facetedStarGeo = new THREE.BufferGeometry();
    facetedStarGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    facetedStarGeo.computeVertexNormals();

    this.treeStarMesh = new THREE.Mesh(
      facetedStarGeo,
      new THREE.MeshStandardMaterial({
        color: '#ffe696',
        emissive: '#ffbc3e',
        emissiveIntensity: 2.25,
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    // Seated firmly atop the 3.12m lush pine spire (center Y=3.20m, bottom valley Y=3.138m socketed solidly into brass cup, fixed facing living room!)
    this.treeStarMesh.position.set(0, 3.20, 0);
    this.treeStarMesh.rotation.y = 0.46;

    // Solid vintage 1956 brass finial cup + sturdy spiral coil mount gripping deep into the 3.12m treetop needles (zero floating!)
    const starBrassMat = new THREE.MeshStandardMaterial({ color: '#d8ab4c', metalness: 0.86, roughness: 0.28 });
    const coilPts: THREE.Vector3[] = [];
    const coilSteps = 48;
    for (let i = 0; i <= coilSteps; i++) {
      const t = i / coilSteps;
      const ang = t * Math.PI * 2 * 4.5;
      const r = THREE.MathUtils.lerp(0.052, 0.015, Math.pow(t, 0.82));
      const y = THREE.MathUtils.lerp(2.92, 3.118, t);
      coilPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const starCoil = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 52, 0.0076, 8, false),
      starBrassMat
    );
    const starCup = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.015, 0.052, 14), starBrassMat);
    starCup.position.set(0, 3.124, 0);
    const starCollar = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0055, 8, 18), starBrassMat);
    starCollar.rotation.x = Math.PI / 2;
    starCollar.position.set(0, 3.144, 0);
    treeGroup.add(starCoil, starCup, starCollar, this.treeStarMesh);

    this.treeStarHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.getSoftGlowSprite(),
        color: '#ffe294',
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.treeStarHalo.position.set(0, 3.20, 0);
    this.treeStarHalo.scale.set(0.66, 0.66, 1);

    this.treeStarOuterHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.getSoftGlowSprite(),
        color: '#ffb94c',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.treeStarOuterHalo.position.set(0, 3.20, 0);
    this.treeStarOuterHalo.scale.set(1.34, 1.34, 1);
    treeGroup.add(this.treeStarHalo, this.treeStarOuterHalo);

    // 5 CLICKABLE CHRISTMAS STOCKINGS (2 nestled flush on BVH-measured conical pine surface + 3 distinct Blender 5.3 handcrafted styles on left gallery wall hemp twine)
    const stockingVariantNames = [
      'Stocking_Nordic_Red',
      'Stocking_Forest_Cable',
      'Stocking_Heirloom_Stripe',
    ] as const;
    type StockingVariantName = (typeof stockingVariantNames)[number];

    const stockingSpecs: Array<{
      pos: [number, number, number];
      rotY: number;
      rotZ?: number;
      rotX?: number;
      scale: number;
      parent: THREE.Group;
      photoIdx: number;
      variant: StockingVariantName;
      label: string;
    }> = [
      { pos: [-0.27, 1.44, 0.42], rotY: -0.52, scale: 0.78, parent: treeGroup, photoIdx: 0, variant: 'Stocking_Nordic_Red', label: '经典费尔岛圣诞袜' },
      { pos: [0.23, 1.66, 0.39], rotY: 0.48, scale: 0.78, parent: treeGroup, photoIdx: 1, variant: 'Stocking_Heirloom_Stripe', label: '复古奶油冷杉袜' },
      { pos: [-3.41, 1.652, -0.38], rotY: Math.PI / 2, rotZ: -0.044, rotX: 0.032, scale: 1.0, parent: this.scene as unknown as THREE.Group, photoIdx: 2, variant: 'Stocking_Nordic_Red', label: '经典费尔岛圣诞袜' },
      { pos: [-3.41, 1.638, -0.06], rotY: Math.PI / 2, rotZ: 0.034, rotX: -0.030, scale: 1.0, parent: this.scene as unknown as THREE.Group, photoIdx: 3, variant: 'Stocking_Forest_Cable', label: '松林绞花冬青袜' },
      { pos: [-3.41, 1.652, 0.26], rotY: Math.PI / 2, rotZ: 0.048, rotX: 0.038, scale: 1.0, parent: this.scene as unknown as THREE.Group, photoIdx: 4, variant: 'Stocking_Heirloom_Stripe', label: '复古奶油冷杉袜' },
    ];

    const sockRedMat = new THREE.MeshStandardMaterial({ color: '#9c161e', roughness: 0.9 });
    const sockGreenMat = new THREE.MeshStandardMaterial({ color: '#174e2c', roughness: 0.9 });
    const sockCuffMat = new THREE.MeshStandardMaterial({ color: '#f0e7d8', roughness: 0.95 });
    const sockLoopMat = new THREE.MeshStandardMaterial({ color: '#d8ab54', metalness: 0.72, roughness: 0.32 });

    const sockShape = new THREE.Shape();
    sockShape.moveTo(-0.075, -0.05);
    sockShape.lineTo(0.075, -0.05);
    sockShape.lineTo(0.075, -0.24);
    sockShape.quadraticCurveTo(0.19, -0.27, 0.21, -0.35);
    sockShape.quadraticCurveTo(0.21, -0.42, 0.11, -0.43);
    sockShape.lineTo(-0.04, -0.42);
    sockShape.quadraticCurveTo(-0.1, -0.4, -0.095, -0.31);
    sockShape.lineTo(-0.075, -0.05);
    sockShape.closePath();
    const sockBootGeo = new THREE.ExtrudeGeometry(sockShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.018,
      bevelSegments: 4,
    });
    sockBootGeo.translate(0, 0, -0.0225);

    stockingSpecs.forEach((sp, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(...sp.pos);
      pivot.rotation.set(sp.rotX ?? 0, sp.rotY, sp.rotZ ?? 0);
      pivot.scale.setScalar(sp.scale);

      const sockFallback = new THREE.Group();
      sockFallback.name = 'stocking_procedural_fallback';
      const hangLoop = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), sockLoopMat);
      hangLoop.position.set(-0.05, 0.01, 0);
      const cuff = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.115, 6, 12), sockCuffMat);
      cuff.rotation.z = Math.PI / 2;
      cuff.scale.set(1.0, 1.0, 0.78);
      cuff.position.set(0, -0.05, 0);
      const boot = new THREE.Mesh(sockBootGeo, idx % 2 === 1 ? sockGreenMat : sockRedMat);
      boot.castShadow = true;
      const toeAccent = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), sockCuffMat);
      toeAccent.scale.set(0.9, 0.8, 0.85);
      toeAccent.position.set(0.165, -0.355, 0);
      sockFallback.add(hangLoop, cuff, boot, toeAccent);

      // Pair of 3D red-and-white spiral candy canes tucked inside the hollow sherpa cuff
      const candyPopGroup = createStockingCandyCanePair();
      candyPopGroup.position.set(0, -0.095, 0);
      candyPopGroup.scale.setScalar(0.001);
      candyPopGroup.visible = false;

      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.25), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = -0.2;
      pivot.add(sockFallback, candyPopGroup, hit);
      sp.parent.add(pivot);

      if (this.assetLoader) {
        void this.assetLoader.mountModelSlot('christmas_stocking', pivot, sockFallback, undefined, (glb) => {
          // Retain only the designated handcrafted variant so all 3 wall stockings & 2 tree stockings show rich heirloom variety
          const selected = glb.getObjectByName(sp.variant);
          if (selected) {
            for (const otherName of stockingVariantNames) {
              if (otherName === sp.variant) continue;
              const other = glb.getObjectByName(otherName);
              if (other && other.parent) {
                other.parent.remove(other);
              }
            }
          }

          // Calibrate PBR envMap response for soft matte hand-knit wool/sherpa vs antique brass & glossy holly accents
          glb.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const tuneMat = (m: THREE.Material) => {
              if (!(m instanceof THREE.MeshStandardMaterial)) return m;
              const nm = m.name || '';
              if (nm.includes('Brass')) {
                m.envMapIntensity = 1.25;
              } else if (nm.includes('Berry') || nm.includes('Leaf')) {
                m.envMapIntensity = 0.90;
              } else if (nm.includes('Pinecone')) {
                m.envMapIntensity = 0.65;
              } else if (nm.includes('Velvet')) {
                m.envMapIntensity = 0.52;
              } else {
                m.envMapIntensity = 0.44;
              }
              return m;
            };
            mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tuneMat) : tuneMat(mesh.material);
          });
        });
      }

      const anim: StockingAnim = {
        pivot,
        baseY: sp.pos[1],
        baseRotZ: sp.rotZ ?? 0,
        swingEnergy: 0,
        candyPopGroup,
        candyTimer: 0,
        photoIndex: sp.photoIdx,
      };
      this.stockings.push(anim);

      this.bindInteractive(hit, {
        id: `int-stocking-${idx}`,
        label: sp.label,
        hint: '摇晃圣诞袜 · 蹦出拐杖糖与暖心惊喜',
        onClick: (hitPt) => {
          anim.swingEnergy = 1.0;
          anim.candyTimer = 2.85;
          this.spawnSparkleBurst(hitPt, 18);
          this.audio.playSantaSleighBells();
          this.audio.playGiftPop();
          const photos = this.photoStore.getActivePhotos();
          if (photos.length > 0) {
            const chosen = photos[anim.photoIndex % photos.length];
            this.callbacks.onShowPhotoPreview(chosen, '来自刺绣圣诞袜的暖心惊喜');
          } else {
            this.callbacks.onToast('圣诞袜摇出双支拐杖糖！上传本地照片后，摇晃圣诞袜即可随机抽出你的珍藏回忆');
          }
        },
      });
    });

    // Round 11: Mount rich 1956 tree-base props strictly inside red velvet skirt (r <= 0.65m, zero train clipping)
    this.treeBase = new TreeBaseController({
      treeGroup,
      assetLoader: this.assetLoader,
      textures,
      audio: this.audio,
      bindInteractive: (obj, meta) => this.bindInteractive(obj, meta),
      spawnSparkleBurst: (pt, count) => this.spawnSparkleBurst(pt, count),
      onToast: (msg) => this.callbacks.onToast(msg),
    });

    // 4 CLICKABLE 1956 3D-MECHANISM GIFT BOXES:
    // - 2 inner boxes angled so their back-flipping lids open TOWARD the trunk (r_max <= 0.65m even when fully open -> ZERO train collision!)
    // - 2 outer boxes in tree-hearth corner (r >= 1.15m -> clear of track & hearth)
    // - All 4 feature unique 3D pop-up holiday mechanisms + 1956 vintage handwritten wish notes (NO photo popups!)
    const giftSpecs: Array<{
      pos: [number, number, number];
      size: [number, number, number];
      color: string;
      ribbon: string;
      rotY: number;
      label: string;
      hint: string;
      mechKind: TreeGiftMechKind;
      mechNode: string;
      wishes: string[];
    }> = [
      {
        pos: [-0.30, 0.02, 0.30],
        size: [0.30, 0.24, 0.28],
        color: '#9e1b22',
        ribbon: '#f0c866',
        rotY: -0.78,
        label: '1956 发条八音盒礼盒',
        hint: '掀开盒盖 · 唤醒旋转木马八音盒与平安夜签语',
        mechKind: 'carousel',
        mechNode: 'Mech_Carousel_MusicBox',
        wishes: [
          '1956 平安夜签语：愿壁炉的暖意与八音盒的旋律，陪你走过每一个温柔冬夜。',
          '1956 平安夜签语：发条转满三圈，所有的心愿都会在圣诞晨钟前悄然落地。',
          '1956 平安夜签语：不必匆忙，今晚只管听着木马轻转，享受一杯温热可可。',
        ],
      },
      {
        pos: [0.14, 0.02, 0.35],
        size: [0.29, 0.22, 0.27],
        color: '#185932',
        ribbon: '#e8c468',
        rotY: 0.38,
        label: '微缩雪松雪景礼盒',
        hint: '掀开盒盖 · 升起发光雪松微缩雪景与冬夜签语',
        mechKind: 'snowVillage',
        mechNode: 'Mech_Snow_Village',
        wishes: [
          '1956 冬夜签语：盒里藏着一整片安静落雪的冷杉林，把好运留给推门见雪的你。',
          '1956 冬夜签语：今夜雪落无声，明天清晨的树裙下会多一份意料之外的惊喜。',
          '1956 冬夜签语：愿你永远保有在微缩雪景里发呆的童心与松弛。',
        ],
      },
      {
        pos: [1.26, 0.02, 0.24],
        size: [0.36, 0.30, 0.34],
        color: '#c49232',
        ribbon: '#961920',
        rotY: 0.32,
        label: '鎏金飞天雪橇星愿盒',
        hint: '掀开盒盖 · 释放鎏金雪橇与许愿星光演出',
        mechKind: 'goldenSleigh',
        mechNode: 'Mech_Golden_Sleigh_Stars',
        wishes: [
          '1956 圣诞星愿签：鎏金雪橇已满载星光启程，下一站直抵你最期待的远方！',
          '1956 圣诞星愿签：抬头看，今晚最亮的那颗许愿星正在替你点亮来年好光景。',
          '1956 圣诞星愿签：所有认真生活的人，平安夜都会收到来自冬夜的金色回响。',
        ],
      },
      {
        pos: [1.04, 0.02, 0.72],
        size: [0.32, 0.26, 0.30],
        color: '#21426e',
        ribbon: '#f2d98d',
        rotY: -0.30,
        label: '发条小鼓手礼花盒',
        hint: '掀开盒盖 · 弹出欢快敲鼓的迷你发条小木偶',
        mechKind: 'clockworkDrummer',
        mechNode: 'Mech_Clockwork_Drummer',
        wishes: [
          '1956 欢庆签语：咚咚哒！迷你发条鼓手为你敲响平安夜的头彩节拍！',
          '1956 欢庆签语：把一年的疲惫交给鼓点震散，今晚只留欢笑、姜饼与铃声。',
          '1956 欢庆签语：愿新的一年节奏轻快、步步生花，每一步都踏在幸运节拍上！',
        ],
      },
    ];

    giftSpecs.forEach((gs, idx) => {
      const gGroup = new THREE.Group();
      gGroup.position.set(...gs.pos);
      gGroup.rotation.y = gs.rotY;

      const giftFallback = new THREE.Group();
      giftFallback.name = 'gift_box_procedural_fallback';
      const boxMat = new THREE.MeshStandardMaterial({ color: gs.color, roughness: 0.42 });
      const ribMat = new THREE.MeshStandardMaterial({ color: gs.ribbon, metalness: 0.45, roughness: 0.26 });

      const base = new THREE.Mesh(new THREE.BoxGeometry(gs.size[0], gs.size[1] * 0.82, gs.size[2]), boxMat);
      base.position.y = gs.size[1] * 0.41;
      base.castShadow = true;
      base.receiveShadow = true;
      const ribA = new THREE.Mesh(new THREE.BoxGeometry(gs.size[0] + 0.016, gs.size[1] * 0.82, 0.048), ribMat);
      ribA.position.y = gs.size[1] * 0.41;
      const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.048, gs.size[1] * 0.82, gs.size[2] + 0.016), ribMat);
      ribB.position.y = gs.size[1] * 0.41;
      giftFallback.add(base, ribA, ribB);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, gs.size[1] * 0.82, -gs.size[2] * 0.5);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(gs.size[0] + 0.04, gs.size[1] * 0.24, gs.size[2] + 0.04), boxMat);
      lid.position.set(0, gs.size[1] * 0.1, gs.size[2] * 0.5);
      lid.castShadow = true;
      const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(gs.size[0] + 0.05, gs.size[1] * 0.25, 0.048), ribMat);
      lidRibA.position.set(0, gs.size[1] * 0.1, gs.size[2] * 0.5);
      const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.048, gs.size[1] * 0.25, gs.size[2] + 0.05), ribMat);
      lidRibB.position.set(0, gs.size[1] * 0.1, gs.size[2] * 0.5);

      const bowCenter = new THREE.Group();
      bowCenter.position.set(0, gs.size[1] * 0.23, gs.size[2] * 0.5);
      bowCenter.add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), ribMat));
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2 + Math.PI / 4;
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.014, 8, 16), ribMat);
        loop.position.set(Math.cos(ang) * 0.042, 0.014, Math.sin(ang) * 0.042);
        loop.rotation.y = -ang;
        loop.scale.set(1.25, 0.72, 0.55);
        bowCenter.add(loop);
      }
      lidPivot.add(lid, lidRibA, lidRibB, bowCenter);
      giftFallback.add(lidPivot);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(gs.size[0] + 0.12, gs.size[1] + 0.14, gs.size[2] + 0.12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = gs.size[1] * 0.55;

      // Soft magical warm golden inner-box glow sprite revealed as the hollow lid lifts open!
      const innerGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.getSoftGlowSprite(),
          color: '#ffd984',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerGlow.position.set(0, gs.size[1] * 0.72, 0);
      innerGlow.scale.set(gs.size[0] * 1.15, gs.size[0] * 1.15, 1);

      // Dedicated 3D mechanism stage rising out of the hollow velvet cavity
      const mechPivot = new THREE.Group();
      mechPivot.position.set(0, gs.size[1] * 0.24, 0);
      mechPivot.visible = false;

      gGroup.add(giftFallback, innerGlow, mechPivot, hit);
      treeGroup.add(gGroup);

      const giftAnim: GiftBoxAnim = {
        group: gGroup,
        lidPivot,
        lidBasePos: lidPivot.position.clone(),
        hasGlbLid: false,
        innerGlow,
        mechPivot,
        mechKind: gs.mechKind,
        mechSubNode: null,
        mechSubNodeB: null,
        boxHeight: gs.size[1],
        openProgress: 0,
        popTimer: 0,
        squashTimer: 0,
        targetOpen: false,
        wishCursor: idx % gs.wishes.length,
        photoIndex: idx + 2,
      };
      this.gifts.push(giftAnim);

      // Attach bespoke 3D mechanism (goldenSleigh & clockworkDrummer use standalone high-detail GLBs!)
      const isStandaloneMech = gs.mechKind === 'goldenSleigh' || gs.mechKind === 'clockworkDrummer';
      const mountMechFromTemplate = (tpl: THREE.Group | null, fallbackToShared = false) => {
        if (!tpl) {
          if (fallbackToShared) {
            void this.treeBase?.templatePromise.then((sharedTpl) => mountMechFromTemplate(sharedTpl, false));
          }
          return;
        }
        const src = tpl.getObjectByName(gs.mechNode) ?? (isStandaloneMech ? tpl : null);
        if (!src) {
          if (fallbackToShared) {
            void this.treeBase?.templatePromise.then((sharedTpl) => mountMechFromTemplate(sharedTpl, false));
          }
          return;
        }
        const clone = src.clone(true);
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, 0, 0);
        const fitScale =
          gs.mechKind === 'goldenSleigh'
            ? 1.06
            : gs.mechKind === 'clockworkDrummer'
              ? 1.04
              : Math.min(1.08, (gs.size[0] / 0.30) * 0.96);
        clone.scale.setScalar(fitScale);
        clone.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = isStandaloneMech;
          }
        });
        mechPivot.add(clone);

        if (gs.mechKind === 'carousel') {
          giftAnim.mechSubNode = clone.getObjectByName('Carousel_Rotor') ?? null;
        } else if (gs.mechKind === 'goldenSleigh') {
          giftAnim.mechSubNode = clone.getObjectByName('Sleigh_StarCluster') ?? null;
        } else if (gs.mechKind === 'clockworkDrummer') {
          giftAnim.mechSubNode = clone.getObjectByName('Drummer_LeftArm') ?? null;
          giftAnim.mechSubNodeB = clone.getObjectByName('Drummer_RightArm') ?? null;
          giftAnim.mechSubNodeC = clone.getObjectByName('Drummer_WindKey') ?? null;
          giftAnim.mechSubNodeD = clone.getObjectByName('Drummer_Jaw') ?? null;
        }
      };

      if (gs.mechKind === 'goldenSleigh') {
        void this.treeBase?.goldenSleighPromise.then((tpl) => mountMechFromTemplate(tpl, true));
      } else if (gs.mechKind === 'clockworkDrummer') {
        void this.treeBase?.clockworkDrummerPromise.then((tpl) => mountMechFromTemplate(tpl, true));
      } else {
        void this.treeBase?.templatePromise.then((tpl) => mountMechFromTemplate(tpl, false));
      }

      if (this.assetLoader) {
        const treePatterns: Array<'stripe' | 'tartan' | 'stars'> = ['tartan', 'stars', 'stripe', 'stars'];
        const treeAccentHex = idx === 1 ? '#e2c278' : idx === 3 ? '#e8cf86' : '#efe3ca';
        const treeWrapTex = this.createGiftWrapTexture(gs.color, treeAccentHex, treePatterns[idx % treePatterns.length]);
        const treeRibTex = this.createGiftWrapTexture(gs.ribbon);
        void this.assetLoader.mountModelSlot(
          'gift_box',
          gGroup,
          giftFallback,
          { targetHeight: gs.size[1], maxExtent: Math.max(...gs.size) * 1.1 },
          (glb) => {
            const customLid = findNamedNode(glb, ['gift_lid', 'lid']);
            if (customLid) {
              giftAnim.lidPivot = customLid;
              giftAnim.lidBasePos.copy(customLid.position);
              giftAnim.hasGlbLid = true;
            }
            // Apply rich per-box 1956 foil wrap & silk ribbon tint while preserving velvet lining & tissue paper!
            glb.traverse((obj) => {
              if (!(obj as THREE.Mesh).isMesh) return;
              const mesh = obj as THREE.Mesh;
              const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const clonedMats = srcMats.map((m) => {
                const cm = (m as THREE.MeshStandardMaterial).clone();
                const mName = (cm.name || '').toLowerCase();
                if (mName.includes('foilpaper') || mName.includes('foil')) {
                  cm.map = treeWrapTex;
                  cm.color.set('#ffffff');
                  cm.needsUpdate = true;
                } else if (mName.includes('ribbon')) {
                  cm.map = treeRibTex;
                  cm.color.set('#ffffff');
                  cm.needsUpdate = true;
                }
                return cm;
              });
              mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
            });
          }
        );
      }

      this.bindInteractive(hit, {
        id: `int-gift-${idx}`,
        label: gs.label,
        hint: gs.hint,
        onClick: (hitPt) => {
          giftAnim.targetOpen = !giftAnim.targetOpen;
          giftAnim.squashTimer = 1.0;
          this.spawnSparkleBurst(hitPt, giftAnim.targetOpen ? 28 : 12);
          this.audio.playGiftPop();
          if (giftAnim.targetOpen) {
            if (gs.mechKind === 'carousel') {
              this.audio.playMusicBoxCarousel();
            } else if (gs.mechKind === 'snowVillage') {
              this.audio.playSantaSleighBells();
            } else if (gs.mechKind === 'goldenSleigh') {
              this.audio.playMidnightChime();
            } else if (gs.mechKind === 'clockworkDrummer') {
              this.audio.playNutcrackerClack();
            }
            const wish = gs.wishes[giftAnim.wishCursor % gs.wishes.length];
            giftAnim.wishCursor = (giftAnim.wishCursor + 1) % gs.wishes.length;
            this.callbacks.onToast(wish);
          } else {
            this.callbacks.onToast(`轻轻合上了「${gs.label}」，等待下一次惊喜启封。`);
          }
        },
      });
    });

    // Round 5: Mount 6 distinct 1956 interactive heirloom ornaments on the conical pine canopy
    this.treeOrnaments = new TreeOrnamentsController({
      treeGroup,
      assetLoader: this.assetLoader,
      textures,
      audio: this.audio,
      bindInteractive: (obj, meta) => this.bindInteractive(obj, meta),
      spawnSparkleBurst: (pt, count) => this.spawnSparkleBurst(pt, count),
      onToast: (msg) => this.callbacks.onToast(msg),
    });

    this.scene.add(treeGroup);
  }

  private createGiftWrapTexture(
    baseHex: string,
    stripeHex?: string,
    pattern: 'stripe' | 'tartan' | 'stars' = 'stripe'
  ): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    if (stripeHex) {
      if (pattern === 'tartan') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        for (let i = 0; i < size; i += 32) {
          ctx.fillRect(i, 0, 10, size);
          ctx.fillRect(0, i, size, 10);
        }
        ctx.fillStyle = stripeHex;
        ctx.globalAlpha = 0.72;
        for (let i = 16; i < size; i += 32) {
          ctx.fillRect(i, 0, 3, size);
          ctx.fillRect(0, i, size, 3);
        }
        ctx.globalAlpha = 1.0;
      } else if (pattern === 'stars') {
        ctx.fillStyle = stripeHex;
        ctx.globalAlpha = 0.82;
        for (let gx = 16; gx < size; gx += 32) {
          for (let gy = 16; gy < size; gy += 32) {
            const ox = (gy / 32) % 2 === 0 ? 0 : 12;
            const cx = (gx + ox) % size;
            ctx.fillRect(cx - 5, gy - 1, 10, 2);
            ctx.fillRect(cx - 1, gy - 5, 2, 10);
            ctx.fillRect(cx - 2, gy - 2, 4, 4);
          }
        }
        ctx.globalAlpha = 1.0;
      } else {
        ctx.save();
        ctx.translate(size / 2, size / 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = stripeHex;
        for (let x = -size * 1.5; x < size * 1.5; x += 28) {
          ctx.fillRect(x, -size * 1.5, 11, size * 3);
        }
        ctx.restore();
      }
    }

    // Fine foil grain patina so wrap paper looks rich rather than flat plastic
    ctx.fillStyle = 'rgba(255, 244, 214, 0.055)';
    for (let i = 0; i < 160; i++) {
      ctx.fillRect((i * 37) % size, (i * 53) % size, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.needsUpdate = true;
    return tex;
  }

  private buildFestiveBlindBoxGifts(textures: ProceduralTextureLibrary): void {
    const giftRoot = new THREE.Group();
    giftRoot.name = 'festive_blindbox_gift_clusters';
    this.scene.add(giftRoot);

    type SurpriseKey =
      | 'Surprise_TeddyBear'
      | 'Surprise_GlowStar'
      | 'Surprise_SnowGlobe'
      | 'Surprise_CandyCane'
      | 'Surprise_Gingerbread'
      | 'Surprise_MiniSnowman'
      | 'Surprise_MiniSleigh'
      | 'Surprise_JingleBells'
      | 'Surprise_SantaStocking';

    interface ClusterSpec {
      pos: [number, number, number];
      height: number;
      rotY: number;
      wrapBase: string;
      wrapStripe?: string;
      wrapPattern?: 'stripe' | 'tartan' | 'stars';
      ribbonHex?: string; // omit to keep native gold silk ribbon
      surprise?: {
        node: SurpriseKey;
        title: string;
        toast: string;
      };
    }

    // 窗下全部 9 个外露礼盒均可开盖（原 7 盲盒 + 前排牛皮纸盒与红白绿带盒），9 款圣诞玩具 100% 零重复！
    const specs: ClusterSpec[] = [
      // Right Arch Window Base (Static bottom boxes, no hitboxes so top boxes open cleanly)
      { pos: [2.46, 0.0, -3.28], height: 0.30, rotY: 0.22, wrapBase: '#7d141c' },
      { pos: [2.04, 0.0, -3.32], height: 0.26, rotY: -0.28, wrapBase: '#164d2b' },
      // Right Arch Window Exposed Blind Boxes (9 unique 1956 Christmas surprises)
      {
        pos: [2.47, 0.30, -3.27],
        height: 0.20,
        rotY: -0.38,
        wrapBase: '#7c141c',
        wrapStripe: '#ccbe9f',
        surprise: {
          node: 'Surprise_TeddyBear',
          title: '红围巾毛绒泰迪熊',
          toast: '盒盖弹开！一只系着红围巾小金铃的复古毛绒泰迪熊蹦出来向你打招呼！',
        },
      },
      {
        pos: [2.03, 0.26, -3.31],
        height: 0.19,
        rotY: 0.34,
        wrapBase: '#cfb07a',
        ribbonHex: '#8a1720',
        surprise: {
          node: 'Surprise_GlowStar',
          title: '鎏金圣诞许愿星',
          toast: '哇！一颗镶嵌红宝石的立体鎏金圣诞许愿星在弹簧上跃出旋转！',
        },
      },
      {
        pos: [2.88, 0.0, -3.14],
        height: 0.25,
        rotY: -0.46,
        wrapBase: '#183354',
        surprise: {
          node: 'Surprise_SnowGlobe',
          title: '迷你圣诞水晶雪球',
          toast: '叮！一颗晶莹剔透的圣诞水晶雪球跃出盒口，里面藏着覆雪小圣诞树！',
        },
      },
      {
        pos: [1.76, 0.0, -3.02],
        height: 0.22,
        rotY: 0.42,
        wrapBase: '#174f2d',
        wrapStripe: '#d4af59',
        ribbonHex: '#941922',
        surprise: {
          node: 'Surprise_CandyCane',
          title: '冬青叶拐杖糖束',
          toast: '甜蜜惊喜！一对红白螺旋拐杖糖系着冬青叶与金色蝴蝶结欢快蹦出！',
        },
      },
      // Right Arch Window Extended Cozy Gift Cluster
      { pos: [2.66, 0.0, -2.78], height: 0.24, rotY: 0.18, wrapBase: '#7a151d' },
      {
        pos: [2.66, 0.24, -2.78],
        height: 0.19,
        rotY: -0.42,
        wrapBase: '#164b2b',
        surprise: {
          node: 'Surprise_Gingerbread',
          title: '糖霜圣诞姜饼人',
          toast: '咔嚓！一只画满奶油糖霜花边、系着红领结的笑脸姜饼人跳出来啦！',
        },
      },
      {
        pos: [1.54, 0.0, -2.64],
        height: 0.23,
        rotY: 0.34,
        wrapBase: '#7a141c',
        wrapStripe: '#cbbba0',
        surprise: {
          node: 'Surprise_MiniSnowman',
          title: '礼帽围巾小雪人',
          toast: '咔哒！戴着冬青高礼帽与流苏红围巾的迷你小雪人从盒中跳出来转圈圈！',
        },
      },
      {
        pos: [2.16, 0.0, -2.78],
        height: 0.21,
        rotY: -0.26,
        wrapBase: '#18385c',
        wrapStripe: '#d4af59',
        ribbonHex: '#8d1821',
        surprise: {
          node: 'Surprise_MiniSleigh',
          title: '复古红金圣诞雪橇',
          toast: '铃儿响叮当！一架满载迷你圣诞礼盒的复古红金小雪橇跃出盒口！',
        },
      },
      // 前排外露礼盒升级为可开盖盲盒：复古牛皮纸麻绳盒 & 红白斜纹绿丝带盒
      {
        pos: [1.84, 0.0, -2.46],
        height: 0.20,
        rotY: 0.48,
        wrapBase: '#9e754c',
        wrapPattern: 'stars',
        ribbonHex: '#dfd0b4',
        surprise: {
          node: 'Surprise_JingleBells',
          title: '冬青金色圣诞双铃',
          toast: '叮铃铃！一对系着深红丝绒大蝴蝶结与冬青浆果的金色圣诞铃铛清脆跃出！',
        },
      },
      {
        pos: [2.10, 0.0, -2.32],
        height: 0.17,
        rotY: -0.44,
        wrapBase: '#c8b89b',
        wrapStripe: '#7d151d',
        wrapPattern: 'stripe',
        ribbonHex: '#1b5e34',
        surprise: {
          node: 'Surprise_SantaStocking',
          title: '满载糖果圣诞长袜',
          toast: '好丰盛！一只塞满拐杖糖、金色小彩球与冬青枝的圣诞长筒袜蹦了出来！',
        },
      },
    ];

    const texCache = new Map<string, THREE.CanvasTexture>();
    const getWrapTex = (
      baseHex: string,
      stripeHex?: string,
      pattern: 'stripe' | 'tartan' | 'stars' = 'stripe'
    ) => {
      const key = `${baseHex}|${stripeHex ?? ''}|${pattern}`;
      let tex = texCache.get(key);
      if (!tex) {
        tex = this.createGiftWrapTexture(baseHex, stripeHex, pattern);
        texCache.set(key, tex);
      }
      return tex;
    };

    const propsPromise = this.assetLoader
      ? this.assetLoader.loadModel('/assets/models/gift_surprise_props.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: false,
          envMapIntensity: 0.9,
        })
      : Promise.resolve(null);

    specs.forEach((sp, idx) => {
      const gGroup = new THREE.Group();
      gGroup.name = sp.surprise ? `blindbox_gift_${idx}` : `static_gift_${idx}`;
      gGroup.position.set(...sp.pos);
      gGroup.rotation.y = sp.rotY;
      giftRoot.add(gGroup);

      const surprisePivot = new THREE.Group();
      surprisePivot.position.set(0, sp.height * 0.28, 0);
      surprisePivot.scale.setScalar(0.001);
      surprisePivot.visible = false;
      gGroup.add(surprisePivot);

      const innerGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.getSoftGlowSprite(),
          color: '#ffdd8c',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerGlow.position.set(0, sp.height * 0.72, 0);
      innerGlow.scale.set(sp.height * 1.35, sp.height * 1.35, 1);
      gGroup.add(innerGlow);

      const propScale = THREE.MathUtils.clamp(sp.height * 4.4, 0.85, 1.15);
      const anim: BlindBoxGiftAnim = {
        group: gGroup,
        lidPivot: null,
        lidBasePos: new THREE.Vector3(0, 0.27, 0),
        hasGlbLid: false,
        innerGlow,
        surprisePivot,
        boxHeight: sp.height,
        propScale,
        openProgress: 0,
        popTimer: 0,
        squashTimer: 0,
        targetOpen: false,
        phase: idx * 0.9,
        hoverMats: [],
      };

      if (sp.surprise) {
        this.blindBoxGifts.push(anim);
        const surpriseSpec = sp.surprise;
        void propsPromise.then((propsScene) => {
          if (!propsScene) return;
          const node = findNamedNode(propsScene, [surpriseSpec.node]);
          if (!node) return;
          const cloned = node.clone(true);
          cloned.position.set(0, 0, 0);
          cloned.rotation.set(0, 0, 0);
          cloned.scale.setScalar(1);
          surprisePivot.add(cloned);
        });
      }

      if (this.assetLoader) {
        void this.assetLoader.mountModelSlot(
          'gift_box',
          gGroup,
          null,
          { targetHeight: sp.height, maxExtent: sp.height * 1.45, alignY: 'ground' },
          (glb) => {
            const customLid = findNamedNode(glb, ['gift_lid', 'lid']);
            if (customLid) {
              anim.lidPivot = customLid;
              anim.lidBasePos.copy(customLid.position);
              anim.hasGlbLid = true;
            }

            const wrapPattern: 'stripe' | 'tartan' | 'stars' =
              sp.wrapPattern ?? (idx % 3 === 0 ? 'tartan' : idx % 3 === 1 ? 'stars' : 'stripe');
            const wrapTex = getWrapTex(sp.wrapBase, sp.wrapStripe ?? (idx % 2 === 0 && !sp.wrapPattern ? '#d8b76a' : undefined), wrapPattern);
            const ribTex = sp.ribbonHex ? getWrapTex(sp.ribbonHex) : null;

            glb.traverse((obj) => {
              if (!(obj as THREE.Mesh).isMesh) return;
              const mesh = obj as THREE.Mesh;
              const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const clonedMats = srcMats.map((m) => {
                const cm = (m as THREE.MeshStandardMaterial).clone();
                const mName = (cm.name || '').toLowerCase();
                if (mName.includes('foilpaper') || mName.includes('foil')) {
                  cm.map = wrapTex;
                  cm.color.set('#ffffff');
                  cm.needsUpdate = true;
                } else if (mName.includes('ribbon') && ribTex) {
                  cm.map = ribTex;
                  cm.color.set('#ffffff');
                  cm.needsUpdate = true;
                }
                if (sp.surprise) {
                  anim.hoverMats.push({
                    mat: cm,
                    baseEmissive: cm.emissive.clone(),
                    baseIntensity: cm.emissiveIntensity,
                  });
                }
                return cm;
              });
              mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
            });
          }
        );
      }

      if (sp.surprise) {
        const hitW = sp.height * 1.38;
        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(hitW, sp.height * 1.15, hitW),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = sp.height * 0.56;
        gGroup.add(hit);

        const surpriseInfo = sp.surprise;
        this.bindInteractive(hit, {
          id: `int-blindbox-${idx}`,
          label: `圣诞盲盒 · ${surpriseInfo.title}`,
          hint: '点击掀开盲盒 · 弹出限定 3D 圣诞小惊喜',
          onHoverChange: (hovered) => {
            for (const hm of anim.hoverMats) {
              if (hovered) {
                hm.mat.emissive.set('#6e4814');
                hm.mat.emissiveIntensity = Math.max(hm.baseIntensity, 0.34);
              } else {
                hm.mat.emissive.copy(hm.baseEmissive);
                hm.mat.emissiveIntensity = hm.baseIntensity;
              }
            }
          },
          onClick: (hitPt) => {
            anim.targetOpen = !anim.targetOpen;
            anim.squashTimer = 1.0;
            this.audio.playGiftPop();
            if (anim.targetOpen) {
              anim.popTimer = 0;
              this.spawnSparkleBurst(hitPt, 22);
              this.callbacks.onToast(surpriseInfo.toast);
            }
          },
        });
      }
    });

    // Round 2/4: Dual-Zone Abundant 1956 Vintage Gift Mountain Enrichment
    // Adds 19 bespoke multi-silhouette sculpted gifts (hatboxes, tartan flat boxes, kraft twine holly boxes,
    // tall navy star boxes, octagonal biscuit tins, ribbon baskets & floor pine/bauble accents) across BOTH:
    //  - Zone A: Right Arch Window Gift Mountain (all y_max <= 0.56m < 0.72m sill, clear of basket, piano & 7 blind boxes)
    //  - Zone B: Left Christmas Tree Outer Perimeter & Hearth Corner (all r >= 1.16m from tree center -> zero train collision!)
    if (this.assetLoader) {
      type PackNodeName =
        | 'Gift_HatBox_Burgundy'
        | 'Gift_FlatBox_Tartan'
        | 'Gift_Kraft_Artisan'
        | 'Gift_TallBox_NavyGold'
        | 'Gift_Octagon_Tin'
        | 'Gift_Pillow_Stripe'
        | 'Gift_Ribbon_Basket'
        | 'Gift_Floor_Accents';

      const packPlacements: Array<{
        node: PackNodeName;
        pos: [number, number, number];
        rotY: number;
        scale?: number;
      }> = [
        // === Zone A: Right Arch Window Gift Mountain (10 bespoke pieces) ===
        { node: 'Gift_TallBox_NavyGold', pos: [3.08, 0.0, -3.48], rotY: -0.35, scale: 0.96 },
        { node: 'Gift_HatBox_Burgundy',  pos: [2.24, 0.0, -3.52], rotY:  0.24, scale: 1.02 },
        { node: 'Gift_TallBox_NavyGold', pos: [1.78, 0.0, -3.48], rotY:  0.32, scale: 0.88 },
        { node: 'Gift_FlatBox_Tartan',   pos: [3.12, 0.0, -2.98], rotY: -0.42, scale: 0.92 },
        { node: 'Gift_Octagon_Tin',      pos: [3.12, 0.129, -2.98], rotY: 0.25, scale: 0.92 },
        { node: 'Gift_Ribbon_Basket',    pos: [2.42, 0.0, -2.42], rotY: -0.22, scale: 0.96 },
        // 原前排两只外露礼盒 (1.84, -2.46) 与 (2.10, -2.32) 已升级为上方可开盖盲盒！
        { node: 'Gift_Floor_Accents',    pos: [2.68, 0.0, -2.42], rotY:  0.35, scale: 1.00 },
        { node: 'Gift_Floor_Accents',    pos: [1.66, 0.0, -2.32], rotY: -0.85, scale: 0.92 },

        // === Zone B: Left Christmas Tree Outer Perimeter & Tree-Hearth Corner (9 bespoke pieces) ===
        { node: 'Gift_FlatBox_Tartan',   pos: [-1.44, 0.0,   -3.48], rotY:  0.28, scale: 0.96 },
        { node: 'Gift_HatBox_Burgundy',  pos: [-1.44, 0.134, -3.48], rotY: -0.32, scale: 0.94 },
        { node: 'Gift_TallBox_NavyGold', pos: [-1.14, 0.0,   -3.52], rotY: -0.18, scale: 0.92 },
        { node: 'Gift_Kraft_Artisan',    pos: [-0.92, 0.0,   -1.98], rotY: -0.45, scale: 0.90 },
        { node: 'Gift_Octagon_Tin',      pos: [-1.62, 0.0,   -1.52], rotY:  0.40, scale: 0.92 },
        { node: 'Gift_Pillow_Stripe',    pos: [-1.24, 0.0,   -1.48], rotY: -0.52, scale: 0.88 },
        { node: 'Gift_Floor_Accents',    pos: [-1.02, 0.0,   -1.66], rotY:  0.72, scale: 0.95 },
        { node: 'Gift_HatBox_Burgundy',  pos: [-3.22, 0.0,   -3.44], rotY:  0.65, scale: 0.94 },
        { node: 'Gift_Pillow_Stripe',    pos: [-2.78, 0.0,   -3.62], rotY:  0.18, scale: 0.86 },
      ];

      void this.assetLoader
        .loadModel('/assets/models/festive_gift_pack.glb', {
          skipNormalize: true,
          castShadow: true,
          receiveShadow: true,
          envMapIntensity: 0.92,
        })
        .then((packScene) => {
          if (!packScene) return;
          packPlacements.forEach((pl, pIdx) => {
            const src = packScene.getObjectByName(pl.node);
            if (!src) return;
            const clone = src.clone(true);
            clone.name = `festive_pack_${pl.node}_${pIdx}`;
            clone.position.set(...pl.pos);
            clone.rotation.set(0, pl.rotY, 0);
            clone.scale.setScalar(pl.scale ?? 1.0);
            clone.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            giftRoot.add(clone);
          });
        });
    }
  }

  private buildEntityPhotoFrames(): void {
    const brassFrameMat = new THREE.MeshStandardMaterial({ color: '#c89e4e', metalness: 0.78, roughness: 0.26 });
    const walnutFrameMat = new THREE.MeshStandardMaterial({ color: '#4d2b18', roughness: 0.48 });

    // Grounded Y coordinates: tabletop frame clustered at rear-right center (mantel photo frames removed for asymmetric decor)
    const frameSpecs: Array<{ pos: [number, number, number]; rotY: number; size: [number, number]; brass: boolean; label: string }> = [
      { pos: [0.04, 0.56, -0.94], rotY: -0.10, size: [0.32, 0.4], brass: true, label: '桌面实体相框' },
    ];

    frameSpecs.forEach((fs, idx) => {
      const fg = new THREE.Group();
      fg.position.set(...fs.pos);
      fg.rotation.y = fs.rotY;
      if (idx === 0) {
        this.photoFrameGroup = fg;
      }

      const pMat = new THREE.MeshStandardMaterial({
        color: this.photoFrameLocked ? '#4a3726' : '#ffffff',
        roughness: this.photoFrameLocked ? 0.84 : 0.42,
        metalness: this.photoFrameLocked ? 0.0 : 0.02,
        envMapIntensity: this.photoFrameLocked ? 0.2 : 0.45,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
      });
      this.photoFrameMats.push(pMat);
      this.photoFrameAspects.push(fs.size[0] / fs.size[1]);

      const frameFallback = new THREE.Group();
      frameFallback.name = 'photo_frame_procedural_fallback';
      const innerTilt = new THREE.Group();
      innerTilt.position.y = fs.size[1] * 0.5 + 0.025;
      innerTilt.rotation.x = -0.14;
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(fs.size[0] + 0.055, fs.size[1] + 0.055, 0.032),
        fs.brass ? brassFrameMat : walnutFrameMat
      );
      outer.castShadow = true;
      const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(fs.size[0], fs.size[1]), pMat);
      photoPlane.position.z = 0.018;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, fs.size[1] * 0.7, 0.02), walnutFrameMat);
      stand.position.set(0, -0.04, -0.07);
      stand.rotation.x = 0.42;
      innerTilt.add(outer, photoPlane, stand);
      frameFallback.add(innerTilt);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(fs.size[0] + 0.14, fs.size[1] + 0.14, 0.22),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = fs.size[1] * 0.52;
      fg.add(frameFallback, hit);
      this.scene.add(fg);

      const clearGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#fff8ec',
        transparent: true,
        opacity: 0.045,
        roughness: 0.14,
        metalness: 0.0,
        envMapIntensity: 0.32,
        depthWrite: false,
      });
      if (this.assetLoader) {
        void this.assetLoader.mountModelSlot(
          'photo_frame',
          fg,
          frameFallback,
          { targetHeight: fs.size[1] + 0.05 },
          (glb) => {
            glb.updateMatrixWorld(true);
            let artworkMesh: THREE.Mesh | null = null;
            glb.traverse((obj) => {
              if (!(obj as THREE.Mesh).isMesh) return;
              const mesh = obj as THREE.Mesh;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              let isGlass = false;
              let isArtwork = false;
              for (const m of mats) {
                const nm = (m?.name || '').toLowerCase();
                if (nm.includes('glass')) isGlass = true;
                if (nm.includes('artwork')) isArtwork = true;
              }
              if (isGlass) {
                mesh.material = clearGlassMat;
                mesh.castShadow = false;
              } else if (isArtwork) {
                artworkMesh = mesh;
                mesh.visible = false;
              }
            });

            if (artworkMesh) {
              const targetArtwork = artworkMesh as THREE.Mesh;
              targetArtwork.geometry.computeBoundingBox();
              const localBox = targetArtwork.geometry.boundingBox;
              const localSize = new THREE.Vector3();
              const localCenter = new THREE.Vector3();
              if (localBox && targetArtwork.parent) {
                localBox.getSize(localSize);
                localBox.getCenter(localCenter);
              }

              if (localBox && targetArtwork.parent && localSize.x > 0.01 && localSize.y > 0.01) {
                // 在 Frame_Body_Tilted 局部空间精准贴合 Photo_Plane，避免 fg.rotation.y 引起的 AABB 膨胀与比例畸变
                const planeW = localSize.x;
                const planeH = localSize.y;
                const cleanPhoto = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), pMat);
                cleanPhoto.name = 'Photo_Artwork_Surface';
                cleanPhoto.position.set(localCenter.x, localCenter.y, localBox.max.z + 0.0012);
                cleanPhoto.castShadow = false;
                cleanPhoto.receiveShadow = true;
                targetArtwork.parent.add(cleanPhoto);

                this.photoFrameAspects[idx] = planeW / planeH;
                if (this.photoFrameLocked && this.lockedFrameArtworkTex) {
                  this.applyCoverCropToTexture(this.lockedFrameArtworkTex, this.photoFrameAspects[idx]);
                }
              } else {
                const artBox = new THREE.Box3().setFromObject(targetArtwork);
                const invFg = new THREE.Matrix4().copy(fg.matrixWorld).invert();
                artBox.applyMatrix4(invFg);
                const artSize = new THREE.Vector3();
                const artCenter = new THREE.Vector3();
                artBox.getSize(artSize);
                artBox.getCenter(artCenter);
                const tiltAngle = Math.atan2(Math.max(0.001, artSize.z), Math.max(0.01, artSize.y));
                const planeH = Math.hypot(artSize.y, artSize.z) * 0.99;
                const planeW = artSize.x * 0.99;
                const cleanPhoto = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), pMat);
                cleanPhoto.name = 'Photo_Artwork_Surface';
                cleanPhoto.position.set(artCenter.x, artCenter.y, artCenter.z + 0.004);
                cleanPhoto.rotation.x = -tiltAngle;
                cleanPhoto.castShadow = false;
                cleanPhoto.receiveShadow = true;
                fg.add(cleanPhoto);

                if (planeH > 0.001) {
                  this.photoFrameAspects[idx] = planeW / planeH;
                  if (this.photoFrameLocked && this.lockedFrameArtworkTex) {
                    this.applyCoverCropToTexture(this.lockedFrameArtworkTex, this.photoFrameAspects[idx]);
                  }
                }
              }
            }
          }
        );
      }

      const defaultHint = '点击上传 / 管理我的本地圣诞照片';
      const frameMeta: InteractiveMeta = {
        id: `int-photo-frame-${idx}`,
        label: fs.label,
        hint: this.photoFrameLocked ? COFFEE_TABLE_FRAME_LOCKED_HINT : defaultHint,
        cursor: this.photoFrameLocked ? 'default' : 'pointer',
        onClick: () => {
          if (this.photoFrameLocked) {
            return;
          }
          this.audio.playSwitchClick();
          this.currentPhotoOffset = (this.currentPhotoOffset + 1) % Math.max(1, this.photoStore.getActivePhotos().length);
          this.syncFrameTextures(this.photoStore.getActivePhotos());
          this.callbacks.onOpenPhotoManager();
        },
      };
      this.photoFrameInteractiveMetas.push({
        meta: frameMeta,
        defaultLabel: fs.label,
        defaultHint,
      });
      this.bindInteractive(hit, frameMeta);
    });
  }

  private buildTabletopTreasures(): void {
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#eef2f7', metalness: 0.94, roughness: 0.12 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d8ab54', metalness: 0.88, roughness: 0.22 });
    const mahoganyMat = new THREE.MeshStandardMaterial({ color: '#4d2216', roughness: 0.36 });

    // =========================================================================
    // 1. 1950s VINTAGE FILM CAMERA (Rear-Left of coffee table) -> Layer 3A
    // =========================================================================
    const camGroup = new THREE.Group();
    camGroup.position.set(this.cameraPropPos.x, 0.56, this.cameraPropPos.z);
    camGroup.rotation.y = 0.46;

    const camProceduralFallback = new THREE.Group();
    camProceduralFallback.name = 'vintage_camera_procedural_fallback';
    const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.15), leatherMat);
    camBody.position.y = 0.11;
    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.055, 0.156), chromeMat);
    topPlate.position.y = 0.22;
    const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.11, 20), chromeMat);
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, 0.11, 0.105);
    camProceduralFallback.add(camBody, topPlate, lensBarrel);

    const camGlint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowSprite,
        color: '#ffe099',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    camGlint.position.set(0.025, 0.135, 0.185);
    camGlint.scale.set(0.2, 0.2, 1);

    const camHit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.38, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    camHit.position.set(0, 0.16, 0.06);
    camGroup.add(camProceduralFallback, camGlint, camHit);
    this.scene.add(camGroup);

    if (this.assetLoader) {
      void this.assetLoader.mountModelSlot('vintage_camera', camGroup, camProceduralFallback);
    }

    this.bindInteractive(camHit, {
      id: 'int-vintage-camera',
      label: '1950s 复古胶片照相机',
      hint: '点击进入 3D 动态照片手势展示空间',
      onClick: () => {
        this.audio.playCameraShutter();
        this.zoomAndInvoke(
          new THREE.Vector3(this.cameraPropPos.x + 0.16, 0.82, this.cameraPropPos.z + 0.62),
          this.cameraPropPos,
          () => this.callbacks.onEnterCameraSpace()
        );
      },
    });

    // =========================================================================
    // 2. EXQUISITE SNOW GLOBE (Rear-Right of coffee table, Blender snow_globe.glb!)
    //    -> Enters Layer 3B (20,000 Particle Christmas Tree World!)
    // =========================================================================
    const globeGroup = new THREE.Group();
    globeGroup.position.set(this.snowGlobePos.x, 0.56, this.snowGlobePos.z);
    globeGroup.rotation.y = -0.28;
    this.snowGlobeGroup = globeGroup;

    const globeProceduralFallback = new THREE.Group();
    globeProceduralFallback.name = 'snow_globe_procedural_fallback';
    const fbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.14, 24), mahoganyMat);
    fbBase.position.y = 0.07;
    const fbDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 20, 16),
      new THREE.MeshPhysicalMaterial({ color: '#dff2ff', roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false })
    );
    fbDome.position.y = 0.29;
    this.miniGlobeTree = new THREE.Group();
    this.miniGlobeTree.position.y = 0.16;
    const fbMiniTree = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#145c32', emissive: '#0c381c', emissiveIntensity: 0.5 })
    );
    fbMiniTree.position.y = 0.08;
    this.miniGlobeTree.add(fbMiniTree);
    globeProceduralFallback.add(fbBase, fbDome, this.miniGlobeTree);

    // Live swirling miniature snow particles INSIDE the crystal dome (matched to v2 R_outer=0.1744m, centerY=0.2756m):
    // Layer 1: 110 soft warm-kissed snow flakes descending from beneath the frosted Snow_Cap
    // Layer 2: 72 fine champagne mica glitter specks catching the internal LED ring & cottage warm glow
    const softSnowCount = 110;
    const micaGlintCount = 72;
    const globeCenterY = 0.2756;
    const globeSnowR = 0.154;
    const globeSnowMinY = 0.165;

    const sampleInsideGlobe = (out: Float32Array, idx: number) => {
      let px = 0;
      let py = globeCenterY;
      let pz = 0;
      for (let attempt = 0; attempt < 16; attempt++) {
        const u = Math.random();
        const v = Math.random();
        const th = u * Math.PI * 2;
        const cosPhi = 2 * v - 1;
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        const rad = globeSnowR * Math.cbrt(Math.random());
        const cx = rad * sinPhi * Math.cos(th);
        const cy = globeCenterY + rad * cosPhi;
        const cz = rad * sinPhi * Math.sin(th);
        if (cy >= globeSnowMinY) {
          px = cx;
          py = cy;
          pz = cz;
          break;
        }
      }
      out[idx * 3] = px;
      out[idx * 3 + 1] = py;
      out[idx * 3 + 2] = pz;
    };

    const snowPos = new Float32Array(softSnowCount * 3);
    const snowSizes = new Float32Array(softSnowCount);
    const snowPhases = new Float32Array(softSnowCount);
    const snowRates = new Float32Array(softSnowCount);
    for (let i = 0; i < softSnowCount; i++) {
      sampleInsideGlobe(snowPos, i);
      snowSizes[i] = 0.0030 + Math.pow(Math.random(), 1.45) * 0.0030;
      snowPhases[i] = Math.random() * Math.PI * 2;
      snowRates[i] = 1.2 + Math.random() * 0.8;
    }
    this.miniGlobeSnowPhases = snowPhases;
    this.miniGlobeSnowGeo = new THREE.BufferGeometry();
    this.miniGlobeSnowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.miniGlobeSnowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
    this.miniGlobeSnowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhases, 1));
    this.miniGlobeSnowGeo.setAttribute('aRate', new THREE.BufferAttribute(snowRates, 1));
    this.miniGlobeSnowMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uCandleBlend: { value: 0 },
        uHearthFlux: { value: 1.0 },
        uFinaleBoost: { value: 0 },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aRate;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uFinaleBoost;
        varying float vBreath;
        varying float vFireFacing;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.25, -mvPos.z);
          // Fireplace world dir (-0.267, -0.964) rotated into globeGroup local space (rotY = -0.28) -> (-0.522, -0.853)
          vFireFacing = clamp(0.5 + dot(position.xz, vec2(-0.522, -0.853)) / 0.146 * 0.5, 0.0, 1.0);
          vBreath = 0.72 + 0.18 * sin(uTime * aRate + aPhase);
          // Keep macro snow flakes crisp & delicate during Act II close push (zero clumping when camera enters tight range)
          float nearRefine = mix(1.0, 0.62 + 0.38 * smoothstep(0.24, 0.92, dist), uFinaleBoost);
          float minPt = mix(2.6, 2.0, uFinaleBoost);
          float maxPt = mix(11.5, 6.8, uFinaleBoost);
          gl_PointSize = clamp(aSize * 640.0 * nearRefine * uPixelRatio / dist, minPt, maxPt);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uCandleBlend;
        uniform float uHearthFlux;
        uniform float uFinaleBoost;
        varying float vBreath;
        varying float vFireFacing;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float halo = smoothstep(0.50, mix(0.08, 0.14, uFinaleBoost), d);
          float core = smoothstep(mix(0.30, 0.24, uFinaleBoost), 0.0, d);
          float fireBreath = 1.0 + (uHearthFlux - 1.0) * 0.18 * uCandleBlend;
          float warmAmt = uCandleBlend * (0.45 + 0.55 * vFireFacing);
          // Warm up falling snow in dark/candlelight mode from the internal LED ring & cottage amber light!
          vec3 dayCol = mix(vec3(0.92, 0.95, 1.00), vec3(1.02, 1.04, 1.06), core);
          vec3 hearthCol = mix(vec3(1.00, 0.86, 0.64), vec3(1.08, 0.98, 0.82), core);
          vec3 col = mix(dayCol, hearthCol, mix(0.20, 0.85, uCandleBlend) * (0.65 + 0.35 * vFireFacing))
            * mix(1.0, fireBreath, uCandleBlend) * mix(1.0, 0.95, uFinaleBoost);
          float alpha = halo * vBreath * mix(0.74, 0.88, uCandleBlend) * mix(1.0, 0.86, uFinaleBoost);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const miniSnowPts = new THREE.Points(this.miniGlobeSnowGeo, this.miniGlobeSnowMat);
    miniSnowPts.renderOrder = 1;

    // Layer 2: Subtle mica glitter specks (AdditiveBlending, mid-shot legible Gaussian round core + silk warm champagne halo)
    const glintPos = new Float32Array(micaGlintCount * 3);
    const glintSizes = new Float32Array(micaGlintCount);
    const glintPhases = new Float32Array(micaGlintCount);
    const glintRates = new Float32Array(micaGlintCount);
    for (let i = 0; i < micaGlintCount; i++) {
      sampleInsideGlobe(glintPos, i);
      glintSizes[i] = 0.0064 + Math.pow(Math.random(), 1.3) * 0.0048;
      glintPhases[i] = Math.random() * Math.PI * 2;
      glintRates[i] = (Math.PI * 2) / (2.4 + Math.random() * 2.0);
    }
    this.miniGlobeGlintPhases = glintPhases;
    this.miniGlobeGlintGeo = new THREE.BufferGeometry();
    this.miniGlobeGlintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
    this.miniGlobeGlintGeo.setAttribute('aSize', new THREE.BufferAttribute(glintSizes, 1));
    this.miniGlobeGlintGeo.setAttribute('aPhase', new THREE.BufferAttribute(glintPhases, 1));
    this.miniGlobeGlintGeo.setAttribute('aRate', new THREE.BufferAttribute(glintRates, 1));
    this.miniGlobeGlintMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uCandleBlend: { value: 0 },
        uHearthFlux: { value: 1.0 },
        uFinaleBoost: { value: 0 },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aRate;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uFinaleBoost;
        varying float vGlint;
        varying float vFireFacing;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.25, -mvPos.z);
          vFireFacing = clamp(0.5 + dot(position.xz, vec2(-0.522, -0.853)) / 0.146 * 0.5, 0.0, 1.0);
          float wave = 0.5 + 0.5 * sin(uTime * aRate + aPhase);
          float glint = pow(wave, mix(3.0, 4.2, uFinaleBoost));
          vGlint = glint;
          float sizeBoost = mix(0.84, 0.72, uFinaleBoost) + mix(0.40, 0.32, uFinaleBoost) * glint;
          float nearRefine = mix(1.0, 0.56 + 0.44 * smoothstep(0.24, 0.92, dist), uFinaleBoost);
          float minPt = mix(4.2, 2.4, uFinaleBoost);
          float maxPt = mix(13.5, 7.6, uFinaleBoost);
          gl_PointSize = clamp(aSize * 720.0 * sizeBoost * nearRefine * uPixelRatio / dist, minPt, maxPt);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uCandleBlend;
        uniform float uHearthFlux;
        uniform float uFinaleBoost;
        varying float vGlint;
        varying float vFireFacing;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float edgeFade = smoothstep(0.50, 0.32, d);
          float halo = exp(-d * d * mix(18.0, 26.0, uFinaleBoost)) * edgeFade;
          float core = exp(-d * d * mix(72.0, 96.0, uFinaleBoost));

          float fireBreath = 1.0 + (uHearthFlux - 1.0) * 0.24 * uCandleBlend;
          float warmAmt = uCandleBlend * (0.48 + 0.52 * vFireFacing);

          vec3 haloCol = mix(vec3(0.28, 0.34, 0.42), vec3(0.36, 0.25, 0.12), warmAmt);
          vec3 coreCol = mix(vec3(1.06, 1.10, 1.16), vec3(1.18, 1.04, 0.84), warmAmt);
          // Clamp Act II close-up glint luminance strictly below Bloom threshold (1.08) so specks stay jewel-fine
          coreCol = mix(coreCol, min(coreCol, vec3(1.02, 0.94, 0.80)), uFinaleBoost);

          float pulseAmp = (mix(0.20, 0.14, uFinaleBoost) + mix(0.80, 0.78, uFinaleBoost) * vGlint)
            * mix(0.84, (0.90 + 0.14 * vFireFacing) * fireBreath, uCandleBlend)
            * mix(1.0, 0.86, uFinaleBoost);
          vec3 rgb = (haloCol * halo * 0.75 + coreCol * core) * pulseAmp;
          gl_FragColor = vec4(rgb, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const miniGlintPts = new THREE.Points(this.miniGlobeGlintGeo, this.miniGlobeGlintMat);
    // Render after glass dome transparency while still honoring depthTest against tree/cottage so glints stay crisp!
    miniGlintPts.renderOrder = 3;

    // Multi-layered fairy-tale micro-stage lighting strictly confined inside the crystal dome (physically calibrated at 0.04..0.14m micro-distances, ZERO blowout & ZERO table spill!):
    // 1) Base LED Ring Up-Light: washes bears, gifts, tree skirts, snow slopes & underside of Snow_Cap in rich warm amber
    this.globeLedRingLight = new THREE.PointLight('#ffb64e', 0.12, 0.35, 1.0);
    this.globeLedRingLight.position.set(0.0, 0.185, 0.060);

    // 2) Synchronous-rotating diorama light rig (locks cottage & campfire local pools to spinning Globe_Tree at real 1:1 meters!)
    this.globeDioramaLightRig = new THREE.Group();
    this.globeCottageLight = new THREE.PointLight('#ff9f2e', 0.10, 0.30, 1.0);
    // Cottage front porch & dual-window amber wash (Blender (+0.032, -0.062, +0.236) -> Three.js (+0.032, +0.236, +0.062))
    this.globeCottageLight.position.set(0.032, 0.236, 0.062);
    this.globeCampfireLight = new THREE.PointLight('#ff4610', 0.06, 0.18, 1.0);
    // Foreground pebble campfire crimson-orange bounce illuminating both bears (Blender (-0.003, -0.064, +0.184) -> Three.js (-0.003, +0.184, +0.064))
    this.globeCampfireLight.position.set(-0.003, 0.184, 0.064);
    this.globeDioramaLightRig.add(this.globeCottageLight, this.globeCampfireLight);

    // 3) Soft upper dome front key (sculpts tree wreath, star, gold baubles & 11:55 clock face; strictly inside R_inner -> zero glass hotspot)
    this.globeInnerLight = new THREE.PointLight('#ffd89c', 0.10, 0.38, 1.0);
    this.globeInnerLight.position.set(0.0, 0.382, 0.078);

    // 4) Localized walnut base & "1956 · WINTER EVE" brass plaque graze light (subtle dark-mode rim + Act II showcase)
    // Keep always visible (intensity = 0 when idle) so NUM_POINT_LIGHTS never mutates on candle-mode toggle (0 shader recompiles).
    this.globeBaseLight = new THREE.PointLight('#ffd69c', 0.0, 0.44, 1.25);
    this.globeBaseLight.position.set(0.105, 0.098, 0.205);

    // 5) 360° Base Glass Groove Warm-Gold LED Halo Ring (Additive GLSL band aligned with the 24 physical LED beads!)
    this.globeLedHaloGeo = new THREE.CylinderGeometry(0.130, 0.114, 0.048, 72, 6, true);
    this.globeLedHaloMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCandleBlend: { value: 0 },
        uFinaleBoost: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uCandleBlend;
        uniform float uFinaleBoost;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          // Vertical profile: peaks right along the 24 LED beads (v ≈ 0.28) and softly feathers up the lower glass wall
          float yCore = exp(-pow((vUv.y - 0.26) / 0.18, 2.0));
          float yUpWash = smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          // 24 subtle shimmering LED bead hotspots around the 360° glass channel
          float ang = vUv.x * 6.2831853 * 24.0;
          float bead = pow(0.5 + 0.5 * cos(ang), 4.0);
          float shimmer = 0.94 + 0.06 * sin(uTime * 1.9 + vUv.x * 18.8495);
          // Soften grazing cylinder edges so the glow melts naturally into the thick glass lip
          float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
          float edgeSoft = smoothstep(0.06, 0.42, ndv);

          float darkAmp = mix(0.32, 0.96, uCandleBlend) * mix(1.0, 1.12, uFinaleBoost);
          vec3 amberWash = vec3(1.00, 0.62, 0.14);
          vec3 beadGold = vec3(1.00, 0.88, 0.56);
          vec3 col = amberWash * (yUpWash * 0.48 + yCore * 0.46) + beadGold * (yCore * bead * 0.62);
          col *= darkAmp * shimmer * edgeSoft;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const globeLedHaloMesh = new THREE.Mesh(this.globeLedHaloGeo, this.globeLedHaloMat);
    globeLedHaloMesh.position.y = 0.144;
    globeLedHaloMesh.renderOrder = 3;

    // 6) Ultra-clear crystalline Fresnel rim shell hugging v2 Glass_Dome (R=0.1748m, centerY=0.2756m; catches lower warm LED bounce + dual rim!)
    const domeCutTheta = Math.acos(-0.135 / 0.1748);
    this.globeRimGeo = new THREE.SphereGeometry(0.1748, 56, 30, 0, Math.PI * 2, 0, domeCutTheta);
    this.globeRimMat = new THREE.ShaderMaterial({
      uniforms: {
        uCandleBlend: { value: 0 },
        uHearthFlux: { value: 1.0 },
        uFinaleBoost: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        void main() {
          vLocalPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uCandleBlend;
        uniform float uHearthFlux;
        uniform float uFinaleBoost;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
          vec3 nLoc = normalize(vLocalPos);
          // Fade out cleanly under the frosted Snow_Cap (nLoc.y > 0.68) so snow stays crisp & unwashed
          float underSnowCap = 1.0 - smoothstep(0.60, 0.76, nLoc.y);
          // Keep central viewing window razor-clear (ndotv > 0.84 -> 0.000)
          float centerClear = smoothstep(0.14, 0.44, 1.0 - ndotv);
          float fireBreath = 1.0 + (uHearthFlux - 1.0) * 0.12 * uCandleBlend;

          float rim = pow(1.0 - ndotv, 3.8) * centerClear;
          float outerRim = pow(1.0 - ndotv, 7.6) * centerClear;

          // Lower hemisphere glass wall catches rich warm amber refraction from the 360° base LED ring!
          float lowerLedCatch = smoothstep(0.18, -0.72, nLoc.y);
          vec3 ledAmber = vec3(1.00, 0.68, 0.24);
          vec3 warmRim = vec3(0.96, 0.66, 0.30);
          vec3 coolRim = vec3(0.62, 0.80, 0.98);

          vec3 wN = normalize(vWorldNormal);
          float warmSide = smoothstep(-0.12, 0.72, dot(wN, normalize(vec3(-0.88, -0.06, 0.14))));
          float coolSide = smoothstep(-0.08, 0.74, dot(wN, normalize(vec3(0.76, 0.38, -0.52))));

          vec3 baseTint = mix(coolRim * 0.65, warmRim, mix(0.32, 0.50 + 0.45 * warmSide, uCandleBlend))
            + ledAmber * lowerLedCatch * mix(0.28, 0.92, uCandleBlend);
          float baseStrength = mix(0.22, 0.48 * fireBreath, uCandleBlend);
          vec3 baseRgb = baseTint * (rim * 0.44 + outerRim * 0.68) * baseStrength * underSnowCap;

          vec3 cinTint = vec3(0.84, 0.88, 0.94) * 0.12
            + warmRim * warmSide * 0.60
            + coolRim * coolSide * 0.48
            + ledAmber * lowerLedCatch * 0.88;
          vec3 cinRgb = cinTint * (rim * 0.42 + outerRim * 0.66) * 0.62 * underSnowCap;

          vec3 rgb = mix(baseRgb, cinRgb, uFinaleBoost);
          gl_FragColor = vec4(rgb, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const globeRimMesh = new THREE.Mesh(this.globeRimGeo, this.globeRimMat);
    globeRimMesh.position.y = 0.2756;
    globeRimMesh.renderOrder = 4;

    this.globeHaloMat = new THREE.SpriteMaterial({
      map: this.glowSprite,
      color: '#ffbe62',
      transparent: true,
      opacity: 0.026,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const globeHalo = new THREE.Sprite(this.globeHaloMat);
    globeHalo.position.y = 0.240;
    globeHalo.scale.set(0.46, 0.42, 1);

    const globeHit = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshBasicMaterial({ visible: false }));
    globeHit.position.y = 0.25;
    globeGroup.add(
      globeProceduralFallback,
      this.globeLedRingLight,
      this.globeDioramaLightRig,
      this.globeInnerLight,
      this.globeBaseLight,
      globeLedHaloMesh,
      miniSnowPts,
      miniGlintPts,
      globeRimMesh,
      globeHalo,
      globeHit
    );
    this.scene.add(globeGroup);

    if (this.assetLoader) {
      void this.assetLoader.mountModelSlot('snow_globe', globeGroup, globeProceduralFallback, undefined, (glb) => {
        const innerDiorama = findNamedNode(glb, ['globe_tree']);
        if (innerDiorama) {
          this.miniGlobeTree = innerDiorama;
        }

        // Traverse entire snow_globe GLB to register all emissive & special optical materials (Base LEDs, Cottage, Campfire, Tree, Snowflakes, Snow_Cap)
        this.globeEmissiveMats = [];
        const seenMats = new Set<THREE.Material>();
        glb.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return;
          const mesh = child as THREE.Mesh;
          const raw = mesh.material;
          const mats = Array.isArray(raw) ? raw : [raw];
          for (const m of mats) {
            if (!m || seenMats.has(m)) continue;
            seenMats.add(m);
            if (!(m instanceof THREE.MeshStandardMaterial)) continue;
            const nm = m.name.toLowerCase();

            if (nm.includes('base_led_core')) {
              m.emissive.set('#ffc44d');
              this.globeEmissiveMats.push({ mat: m, base: 1.15, hearth: 2.15, finale: 2.35, flickerKind: 'led' });
            } else if (nm.includes('base_led_ring')) {
              m.emissive.set('#ffa62b');
              this.globeEmissiveMats.push({ mat: m, base: 0.78, hearth: 1.28, finale: 1.40, flickerKind: 'led' });
            } else if (nm.includes('base_glass_lip')) {
              m.transparent = true;
              m.opacity = 0.34;
              m.depthWrite = false;
              m.roughness = 0.06;
              m.envMapIntensity = 1.35;
              m.emissive.set('#ffa228');
              mesh.castShadow = false;
              mesh.receiveShadow = false;
              this.globeEmissiveMats.push({ mat: m, base: 0.20, hearth: 0.56, finale: 0.65, flickerKind: 'led' });
            } else if (nm.includes('cottage_window')) {
              m.emissive.set('#ffb432');
              this.globeEmissiveMats.push({ mat: m, base: 1.08, hearth: 1.72, finale: 1.88 });
            } else if (nm.includes('cottage_wall')) {
              // Warm amber baked light-spill brick texture: crisp bricks by day, glowing golden castle in candlelight!
              m.emissive.set('#ffffff');
              this.globeEmissiveMats.push({ mat: m, base: 0.26, hearth: 1.08, finale: 1.18 });
            } else if (nm.includes('eave_glow')) {
              m.emissive.set('#ffa424');
              this.globeEmissiveMats.push({ mat: m, base: 0.85, hearth: 1.48, finale: 1.62 });
            } else if (nm.includes('cottage_sign')) {
              m.emissive.set('#ffffff');
              this.globeEmissiveMats.push({ mat: m, base: 0.38, hearth: 0.92, finale: 1.02 });
            } else if (nm.includes('clock_face')) {
              m.emissive.set('#ffffff');
              this.globeEmissiveMats.push({ mat: m, base: 0.48, hearth: 1.06, finale: 1.16 });
            } else if (nm.includes('campfire_core')) {
              m.emissive.set('#ff6406');
              this.globeEmissiveMats.push({ mat: m, base: 1.08, hearth: 1.65, finale: 1.78, flickerKind: 'campfire' });
            } else if (nm.includes('campfire_flame')) {
              m.emissive.set('#ff1c02');
              this.globeEmissiveMats.push({ mat: m, base: 0.84, hearth: 1.18, finale: 1.26, flickerKind: 'campfire' });
            } else if (nm.includes('lamp_glow')) {
              this.globeEmissiveMats.push({ mat: m, base: 0.85, hearth: 1.32, finale: 1.45 });
            } else if (nm.includes('tree_bulb')) {
              m.emissive.set('#ffbc42');
              this.globeEmissiveMats.push({ mat: m, base: 0.90, hearth: 1.42, finale: 1.54 });
            } else if (nm.includes('star_brass')) {
              m.emissive.set('#ffc44c');
              this.globeEmissiveMats.push({ mat: m, base: 0.86, hearth: 1.32, finale: 1.44 });
            } else if (nm.includes('snow_cap')) {
              m.emissive.set('#ffffff');
              mesh.castShadow = false;
              mesh.receiveShadow = true;
              this.globeEmissiveMats.push({ mat: m, base: 0.12, hearth: 0.58, finale: 0.66 });
            } else if (nm.includes('glass_snowflakes')) {
              m.transparent = true;
              m.depthWrite = false;
              m.alphaTest = 0.015;
              m.roughness = 0.24;
              m.metalness = 0.0;
              m.side = THREE.FrontSide;
              m.emissive.set('#fff3dc');
              mesh.castShadow = false;
              mesh.receiveShadow = false;
              mesh.renderOrder = 3;
              this.globeEmissiveMats.push({ mat: m, base: 0.22, hearth: 0.78, finale: 0.88 });
            } else if (nm.includes('orn_gold')) {
              m.metalness = 0.94;
              m.roughness = 0.14;
              m.envMapIntensity = 1.65;
            }
          }
        });

        // Crystal-clear high-gloss glass dome (zero milky haze!)
        const glassDome = findNamedNode(glb, ['glass_dome']);
        if (glassDome && (glassDome as THREE.Mesh).isMesh) {
          const mesh = glassDome as THREE.Mesh;
          this.globeGlassMat = new THREE.MeshPhysicalMaterial({
            color: this.globeGlassBaseColor.clone(),
            roughness: 0.018,
            metalness: 0.01,
            ior: 1.50,
            reflectivity: 0.92,
            transparent: true,
            opacity: 0.068,
            clearcoat: 1.0,
            clearcoatRoughness: 0.015,
            envMapIntensity: 1.15,
            side: THREE.FrontSide,
            depthWrite: false,
          });
          mesh.material = this.globeGlassMat;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          mesh.renderOrder = 2;
        }

        // Sync immediately in case dark mode or Act II is already active when snow_globe.glb finishes mounting
        const activeBoost = this.finaleCinema.active && this.finaleCinema.act === 2 ? this.finaleCinema.globeBoost : 0;
        const activeAwaken = this.finaleCinema.active && this.finaleCinema.act === 2 ? this.finaleCinema.globeAwaken : 0;
        this.applySnowGlobeVisualState(this.candleBlend, 1.0, activeBoost, activeAwaken, 0);
      });
    }

    this.bindInteractive(globeHit, {
      id: 'int-snow-globe',
      label: '精致雪花水晶球',
      hint: '点击潜入全屏粒子圣诞树与星河手势世界',
      onClick: () => {
        this.audio.playSparkleChime();
        this.zoomAndInvoke(
          new THREE.Vector3(this.snowGlobePos.x - 0.14, 0.90, this.snowGlobePos.z + 0.58),
          new THREE.Vector3(this.snowGlobePos.x, 0.82, this.snowGlobePos.z),
          () => this.callbacks.onEnterSnowGlobeSpace()
        );
      },
    });

    // =========================================================================
    // 3. HOT COCOA MUG WITH ARTISAN MARSHMALLOWS & GLSL WISP STEAM
    //    Offset forward-left beside storybook & gingerbread plate so Snow Globe
    //    dome & brass plaque remain 100% unobstructed from hero angles.
    // =========================================================================
    this.cocoaGroup = new THREE.Group();
    this.cocoaGroup.position.set(0.22, 0.56, -0.40);
    this.cocoaGroup.rotation.y = -0.18;

    const mugMat = new THREE.MeshStandardMaterial({ color: '#b5282c', roughness: 0.25 });
    const cocoaProceduralFallback = new THREE.Group();
    cocoaProceduralFallback.name = 'hot_cocoa_procedural_fallback';
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.135, 16), mugMat);
    mug.position.y = 0.068;
    cocoaProceduralFallback.add(mug);

    const marshGroup = new THREE.Group();
    const cocoaLiquidGeo = new THREE.CircleGeometry(0.056, 24);
    const cocoaLiquidMat = new THREE.MeshStandardMaterial({
      color: '#3a190d',
      roughness: 0.15,
      metalness: 0.04,
    });
    const cocoaLiquid = new THREE.Mesh(cocoaLiquidGeo, cocoaLiquidMat);
    cocoaLiquid.rotation.x = -Math.PI / 2;
    cocoaLiquid.position.y = 0.098;
    marshGroup.add(cocoaLiquid);

    // Rounded puffy 1956 artisan marshmallow silhouette (pillowed lathe profile with soft domed ends)
    const marshProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -0.0080),
      new THREE.Vector2(0.0072, -0.0079),
      new THREE.Vector2(0.0112, -0.0068),
      new THREE.Vector2(0.0130, -0.0044),
      new THREE.Vector2(0.0135, -0.0010),
      new THREE.Vector2(0.0134, 0.0024),
      new THREE.Vector2(0.0124, 0.0056),
      new THREE.Vector2(0.0096, 0.0078),
      new THREE.Vector2(0.0050, 0.0088),
      new THREE.Vector2(0.0, 0.0090),
    ];
    this.cocoaMarshmallowGeo = new THREE.LatheGeometry(marshProfile, 24);
    this.cocoaMarshmallowGeo.computeVertexNormals();
    this.cocoaMarshmallowMats = [];
    this.cocoaMarshmallowNodes = [];

    const marshSpecs: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rot: [number, number, number];
      color: string;
      phase: number;
    }> = [
      { pos: [-0.017, 0.1032, 0.010], scale: [1.02, 0.96, 1.06], rot: [0.16, 0.45, -0.18], color: '#fcf3e5', phase: 0.2 },
      { pos: [0.019, 0.1028, -0.013], scale: [0.95, 0.92, 0.98], rot: [-0.20, -0.60, 0.15], color: '#f8ebd7', phase: 2.3 },
      { pos: [0.004, 0.1036, 0.021], scale: [1.06, 0.98, 0.96], rot: [0.14, 1.25, 0.21], color: '#f5e7d2', phase: 4.1 },
    ];
    for (const ms of marshSpecs) {
      const mMat = new THREE.MeshPhysicalMaterial({
        color: ms.color,
        roughness: 0.84,
        metalness: 0.0,
        sheen: 0.35,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#fff6e8'),
      });
      this.cocoaMarshmallowMats.push(mMat);
      const m = new THREE.Mesh(this.cocoaMarshmallowGeo, mMat);
      m.position.set(ms.pos[0], ms.pos[1], ms.pos[2]);
      m.scale.set(ms.scale[0], ms.scale[1], ms.scale[2]);
      m.rotation.set(ms.rot[0], ms.rot[1], ms.rot[2]);
      m.castShadow = false;
      m.receiveShadow = true;
      marshGroup.add(m);
      this.cocoaMarshmallowNodes.push({
        mesh: m,
        baseY: ms.pos[1],
        baseRotX: ms.rot[0],
        baseRotZ: ms.rot[2],
        phase: ms.phase,
      });
    }
    this.cocoaMarshmallowMats.push(cocoaLiquidMat);
    this.cocoaSteamGeos.push(cocoaLiquidGeo);
    this.cocoaGroup.add(marshGroup);

    // Delicate 3-strand intersecting GLSL curling warm-ivory steam wisps
    // Tightly confined to mug rim (height ~10-13.5cm steady, <=18cm on click boost) with view-angle anti-card fade
    const steamVert = /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform float uSpeed;
      uniform float uBoost;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vUv = uv;
        float y = uv.y;
        vec3 pos = position;

        // Gentle boost elongation capped safely below Snow Globe dome
        pos.y *= (1.0 + uBoost * 0.34);

        // Soft organic breathing taper: snug at rim, lightly opening as it dissipates
        float flare = mix(0.78, 1.16 + uBoost * 0.08, pow(y, 0.85));
        pos.x *= flare;

        float flow = uTime * uSpeed;
        float swayAmp = pow(y, 1.25) * (0.013 + uBoost * 0.0045);
        pos.x += sin(y * 5.4 - flow * 1.85 + uPhase) * swayAmp
               + sin(y * 9.2 - flow * 2.85 + uPhase * 1.7) * swayAmp * 0.30;
        pos.z += cos(y * 4.5 - flow * 1.50 + uPhase * 1.3) * swayAmp * 0.72;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;

    const steamFrag = /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform float uSpeed;
      uniform float uBoost;
      uniform float uOpacity;
      uniform float uAmbientMul;
      uniform vec3 uColorBase;
      uniform vec3 uColorTip;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        float y = vUv.y;
        float x = vUv.x;
        float flow = uTime * uSpeed;

        // Primary curling wisp spine + softer secondary split filament
        float cx1 = 0.50
          + 0.145 * sin(y * 6.4 - flow * 1.75 + uPhase)
          + 0.055 * cos(y * 10.6 - flow * 2.55 + uPhase * 1.4);
        float halfW1 = mix(0.068, 0.145, pow(y, 0.90));
        float d1 = abs(x - cx1) / halfW1;
        float strand1 = exp(-d1 * d1 * 2.5);

        float cx2 = 0.50
          + 0.165 * sin(y * 5.2 - flow * 1.45 + uPhase + 2.35)
          + 0.045 * sin(y * 9.8 - flow * 2.20 + uPhase * 0.7);
        float halfW2 = mix(0.052, 0.118, pow(y, 0.95));
        float d2 = abs(x - cx2) / halfW2;
        float strand2 = exp(-d2 * d2 * 2.8) * 0.48;

        // Organic upward-scrolling wispy modulation so filaments breathe naturally
        vec2 nUv = vec2(x * 3.8 + uPhase * 0.37, y * 4.4 - flow * 0.92);
        float n = vnoise(nUv) * 0.65 + vnoise(nUv * 2.15 + vec2(1.7, -flow * 0.45)) * 0.35;
        float wispy = mix(0.54, 1.0, smoothstep(0.18, 0.85, n));

        // Feather bottom, top and outer edges completely (zero card border)
        float fadeIn = smoothstep(0.0, 0.22, y);
        float fadeOut = pow(1.0 - smoothstep(0.28, 1.0, y), 1.60);
        float edgeSafe = smoothstep(0.0, 0.15, x) * smoothstep(1.0, 0.85, x);

        // Smooth grazing-angle fade eliminates intersecting-plane crease artifacts from any orbit angle
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
        float viewFade = smoothstep(0.10, 0.46, ndotv);

        float core = clamp(strand1 + strand2, 0.0, 1.0) * wispy;
        float boostMul = 1.0 + uBoost * 0.46;
        float alpha = core * fadeIn * fadeOut * edgeSafe * viewFade * uOpacity * boostMul * uAmbientMul;
        if (alpha < 0.003) discard;

        vec3 col = mix(uColorBase, uColorTip, smoothstep(0.10, 0.88, y));
        col *= mix(0.86, 1.0, uAmbientMul);
        gl_FragColor = vec4(col, min(alpha, 0.42));
      }
    `;

    const wispSpecs: Array<{
      pos: [number, number, number];
      rotY: number;
      width: number;
      height: number;
      phase: number;
      speed: number;
      opacity: number;
    }> = [
      { pos: [-0.008, 0.115, 0.004], rotY: 0.18, width: 0.056, height: 0.132, phase: 0.0, speed: 0.96, opacity: 0.31 },
      { pos: [0.013, 0.115, -0.009], rotY: 1.24, width: 0.048, height: 0.116, phase: 2.15, speed: 0.84, opacity: 0.25 },
      { pos: [0.003, 0.117, 0.012], rotY: 2.30, width: 0.044, height: 0.104, phase: 4.30, speed: 1.08, opacity: 0.22 },
    ];
    for (const ws of wispSpecs) {
      const geo = new THREE.PlaneGeometry(ws.width, ws.height, 8, 28);
      geo.translate(0, ws.height * 0.5, 0);
      const mat = new THREE.ShaderMaterial({
        vertexShader: steamVert,
        fragmentShader: steamFrag,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: ws.phase },
          uSpeed: { value: ws.speed },
          uBoost: { value: 0 },
          uOpacity: { value: ws.opacity },
          uAmbientMul: { value: 1.0 },
          uColorBase: { value: new THREE.Color('#ffe7c6') },
          uColorTip: { value: new THREE.Color('#fff5e7') },
        },
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
      });
      const wispMesh = new THREE.Mesh(geo, mat);
      wispMesh.position.set(ws.pos[0], ws.pos[1], ws.pos[2]);
      wispMesh.rotation.y = ws.rotY;
      wispMesh.renderOrder = 4;
      wispMesh.frustumCulled = false;
      wispMesh.userData.ignoreBounds = true;
      this.cocoaGroup.add(wispMesh);
      this.cocoaSteamGeos.push(geo);
      this.cocoaSteamMats.push(mat);
    }

    const cocoaHit = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 8), new THREE.MeshBasicMaterial({ visible: false }));
    cocoaHit.position.y = 0.12;
    this.cocoaGroup.add(cocoaProceduralFallback, cocoaHit);
    this.scene.add(this.cocoaGroup);

    if (this.assetLoader) {
      void this.assetLoader.mountModelSlot('hot_cocoa', this.cocoaGroup, cocoaProceduralFallback);
    }

    this.bindInteractive(cocoaHit, {
      id: 'int-hot-cocoa',
      label: '棉花糖热可可',
      hint: '轻晃暖杯 · 升腾浓郁可可香气',
      onClick: () => {
        this.cocoaBoost = 1.0;
        this.audio.playCocoaClink();
        this.callbacks.onToast('热腾腾的棉花糖可可泛起肉桂甜香，暖意直抵掌心');
      },
    });

    // =========================================================================
    // 4. CAROUSEL WIND-UP MUSIC BOX (Front-Left Layered Overlap on Coffee Table)
    // =========================================================================
    const mbGroup = new THREE.Group();
    mbGroup.position.set(-0.78, 0.56, -0.90);
    mbGroup.rotation.y = 0.34;

    const mbProceduralFallback = new THREE.Group();
    mbProceduralFallback.name = 'music_box_procedural_fallback';
    const mbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 20), mahoganyMat);
    mbBase.position.y = 0.04;
    this.musicBoxSpinner = new THREE.Group();
    this.musicBoxSpinner.position.y = 0.08;
    const fbCanopy = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.09, 12), new THREE.MeshStandardMaterial({ color: '#9c1b22', roughness: 0.4 }));
    fbCanopy.position.y = 0.18;
    const fbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.15, 10), brassMat);
    fbPole.position.y = 0.075;
    this.musicBoxSpinner.add(fbPole, fbCanopy);
    mbProceduralFallback.add(mbBase, this.musicBoxSpinner);

    const mbHit = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.36, 12), new THREE.MeshBasicMaterial({ visible: false }));
    mbHit.position.y = 0.18;
    mbGroup.add(mbProceduralFallback, mbHit);
    this.scene.add(mbGroup);

    if (this.assetLoader) {
      void this.assetLoader.mountModelSlot('music_box', mbGroup, mbProceduralFallback, undefined, (glb) => {
        const spin = findNamedNode(glb, ['carousel_spin', 'figurine_spin']);
        if (spin) this.musicBoxSpinner = spin;
        const wk = findNamedNode(glb, ['wind_key']);
        if (wk) this.musicBoxWindKey = wk;
        this.musicBoxHorses = [];
        for (let i = 0; i < 6; i++) {
          const horse = findNamedNode(glb, [`carousel_horse_${i}`]);
          if (horse) {
            this.musicBoxHorses.push({ node: horse, baseY: horse.position.y });
          }
        }
      });
    }

    this.bindInteractive(mbHit, {
      id: 'int-music-box',
      label: '旋转木马发条八音盒',
      hint: '拧动发条 · 加速旋转木马并切换 3 首经典圣诞旋律',
      onClick: () => {
        this.musicBoxSpeed = 6.8;
        const name = this.audio.nextMelody();
        const wp = new THREE.Vector3(0, 0.24, 0);
        mbGroup.localToWorld(wp);
        this.spawnSparkleBurst(wp, 10);
        this.callbacks.onToast(`旋转木马发条轻转，正在演奏：${name}`);
      },
    });
  }

  private getEmptyFramePlaceholderTexture(): THREE.CanvasTexture {
    if (this.emptyFramePlaceholderTex) return this.emptyFramePlaceholderTex;
    const w = 512;
    const h = 626;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // 1956 vintage archival linen matboard (empty picture frame backing, no preset photo)
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#dfd4bf');
    bg.addColorStop(0.52, '#d5c7ae');
    bg.addColorStop(1, '#c8b698');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle woven paper grain
    ctx.fillStyle = 'rgba(84, 62, 38, 0.032)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 6) {
      ctx.fillRect(x, 0, 1, h);
    }

    // Soft vignette inside rabbet
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.18, w * 0.5, h * 0.5, h * 0.66);
    vig.addColorStop(0, 'rgba(255, 250, 240, 0.14)');
    vig.addColorStop(1, 'rgba(64, 44, 24, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Delicate double antique-gold hairline border
    ctx.strokeStyle = 'rgba(136, 102, 54, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(32, 32, w - 64, h - 64);
    ctx.strokeStyle = 'rgba(136, 102, 54, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(42, 42, w - 84, h - 84);

    // Minimalist embossed 4-point star emblem
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    ctx.fillStyle = 'rgba(138, 102, 52, 0.58)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 22 : 6;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(92, 68, 42, 0.82)';
    ctx.font = '600 26px "Cormorant Garamond", "Noto Serif SC", Georgia, serif';
    ctx.fillText('1956 · EMPTY FRAME', w * 0.5, h * 0.53);

    ctx.fillStyle = 'rgba(108, 82, 54, 0.72)';
    ctx.font = '400 20px "Noto Serif SC", Georgia, serif';
    ctx.fillText('轻点放入你的珍藏照片', w * 0.5, h * 0.60);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.emptyFramePlaceholderTex = tex;
    return tex;
  }

  /** 查询茶几实体相框是否处于固定默认油画锁定态 */
  isPhotoFrameLocked(): boolean {
    return this.photoFrameLocked;
  }

  /** 切换茶几实体相框锁定态（不影响 PhotoStore / IndexedDB 与水晶球等其他空间的相册逻辑） */
  setPhotoFrameLocked(locked: boolean): void {
    if (this.photoFrameLocked === locked) return;
    this.photoFrameLocked = locked;
    this.updatePhotoFrameInteractiveMetadata();
    this.syncFrameTextures(this.photoStore.getActivePhotos());
  }

  private updatePhotoFrameInteractiveMetadata(): void {
    for (const entry of this.photoFrameInteractiveMetas) {
      entry.meta.label = entry.defaultLabel;
      entry.meta.hint = this.photoFrameLocked ? COFFEE_TABLE_FRAME_LOCKED_HINT : entry.defaultHint;
      entry.meta.cursor = this.photoFrameLocked ? 'default' : 'pointer';
    }
  }

  /** 按画芯实际宽高比对固定油画纹理做严格居中 cover 裁切，确保零拉伸变形 */
  private applyCoverCropToTexture(tex: THREE.Texture, frameAspect: number): void {
    const img = tex.image as
      | { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }
      | undefined;
    const imgW = img?.naturalWidth || img?.width || 0;
    const imgH = img?.naturalHeight || img?.height || 0;
    if (imgW <= 0 || imgH <= 0 || frameAspect <= 0) return;

    const imgAspect = imgW / imgH;
    let repeatX = 1;
    let repeatY = 1;
    let offsetX = 0;
    let offsetY = 0;

    if (imgAspect > frameAspect) {
      repeatX = frameAspect / imgAspect;
      offsetX = (1 - repeatX) * 0.5;
    } else if (imgAspect < frameAspect) {
      repeatY = imgAspect / frameAspect;
      offsetY = (1 - repeatY) * 0.5;
    }

    tex.repeat.set(repeatX, repeatY);
    tex.offset.set(offsetX, offsetY);
    tex.matrixAutoUpdate = true;
    tex.needsUpdate = true;
  }

  /** 校准茶几相框画芯材质：锁定油画态采用低反光陈年画布调校，避免客厅高光与 Bloom 过曝发白 */
  private applyPhotoFrameMaterialStyle(
    mat: THREE.MeshStandardMaterial,
    tex: THREE.Texture | null,
    isLockedArtwork: boolean
  ): void {
    const mapChanged = mat.map !== tex;
    const nextEmissiveMap = isLockedArtwork ? tex : null;
    const emissiveMapChanged = mat.emissiveMap !== nextEmissiveMap;

    mat.map = tex;
    mat.emissiveMap = nextEmissiveMap;

    if (isLockedArtwork) {
      if (tex) {
        mat.color.set('#d4c3aa');
        mat.roughness = 0.84;
        mat.metalness = 0.0;
        mat.envMapIntensity = 0.2;
        mat.emissive.set('#ffdfb8');
        mat.emissiveIntensity = 0.075;
      } else {
        mat.color.set('#4a3726');
        mat.roughness = 0.86;
        mat.metalness = 0.0;
        mat.envMapIntensity = 0.16;
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    } else {
      mat.color.set('#e8dfd2');
      mat.roughness = 0.42;
      mat.metalness = 0.02;
      mat.envMapIntensity = 0.45;
      mat.emissive.set('#000000');
      mat.emissiveIntensity = 0;
    }

    if (mapChanged || emissiveMapChanged) {
      mat.needsUpdate = true;
    }
  }

  private ensureLockedFrameArtworkTexture(): THREE.Texture | null {
    if (this.lockedFrameArtworkTex) return this.lockedFrameArtworkTex;
    if (this.lockedFrameArtworkLoading) return null;
    this.lockedFrameArtworkLoading = true;

    const loader = new THREE.TextureLoader();
    loader.load(
      COFFEE_TABLE_FRAME_ARTWORK_URL,
      (tex) => {
        this.lockedFrameArtworkLoading = false;
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = 4;
        this.lockedFrameArtworkTex = tex;
        if (this.photoFrameLocked) {
          this.syncFrameTextures(this.photoStore.getActivePhotos());
        }
      },
      undefined,
      () => {
        this.lockedFrameArtworkLoading = false;
      }
    );
    return null;
  }

  private syncFrameTextures(photos: PhotoItem[]): void {
    if (this.photoFrameLocked) {
      const artworkTex = this.ensureLockedFrameArtworkTexture();
      this.photoFrameMats.forEach((mat, idx) => {
        if (artworkTex) {
          const aspect = this.photoFrameAspects[idx] ?? 0.258 / 0.315;
          this.applyCoverCropToTexture(artworkTex, aspect);
          this.applyPhotoFrameMaterialStyle(mat, artworkTex, true);
        } else {
          this.applyPhotoFrameMaterialStyle(mat, null, true);
        }
      });
      return;
    }
    if (photos.length === 0) {
      const emptyTex = this.getEmptyFramePlaceholderTexture();
      this.photoFrameMats.forEach((mat) => {
        this.applyPhotoFrameMaterialStyle(mat, emptyTex, false);
      });
      return;
    }
    this.photoFrameMats.forEach((mat, idx) => {
      const photo = photos[(idx + this.currentPhotoOffset) % photos.length];
      this.applyPhotoFrameMaterialStyle(mat, this.photoStore.getTexture(photo), false);
    });
  }

  private spawnSparkleBurst(origin: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowSprite,
          color: i % 2 === 0 ? '#ffe088' : '#ff9f66',
          transparent: true,
          opacity: 1,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sprite.position.copy(origin);
      const sc = 0.12 + Math.random() * 0.18;
      sprite.scale.set(sc, sc, 1);
      this.scene.add(sprite);
      this.burstSprites.push({
        sprite,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.35, 0.55 + Math.random() * 1.25, (Math.random() - 0.5) * 1.35),
        age: 0,
        maxAge: 0.85 + Math.random() * 0.55,
      });
    }
  }

  /** Smoothly fly camera to inspect any double-clicked interior object from a natural wall-aware angle */
  focusPoint(worldPoint: THREE.Vector3): void {
    if (
      this.finaleCinema.active ||
      this.trainRideActive ||
      this.catPlay.isActive() ||
      this.treeDiy.isActive() ||
      this.storybookInspector.isActive() ||
      this.storybookInspector.isCameraFlying()
    ) {
      return;
    }
    const safeTarget = new THREE.Vector3(
      THREE.MathUtils.clamp(worldPoint.x, -3.25, 3.25),
      THREE.MathUtils.clamp(worldPoint.y, 0.28, 3.25),
      THREE.MathUtils.clamp(worldPoint.z, -3.65, 1.05)
    );

    const isTabletopZone =
      safeTarget.x > -1.25 && safeTarget.x < 1.05 && safeTarget.z > -1.35 && safeTarget.z < 0.05 && safeTarget.y < 1.25;
    const isLeftWallZone = safeTarget.x < -1.75 && safeTarget.z > -2.45;
    const isRightWallZone = safeTarget.x > 1.75 && safeTarget.z > -2.75;

    let approachDir: THREE.Vector3;
    let idealDist: number;
    if (isTabletopZone) {
      approachDir = new THREE.Vector3(0.0, 0.42, 0.91).normalize();
      idealDist = 1.32;
    } else if (isLeftWallZone) {
      approachDir = new THREE.Vector3(0.84, 0.14, 0.52).normalize();
      idealDist = 1.85;
    } else if (isRightWallZone) {
      approachDir = new THREE.Vector3(-0.84, 0.14, 0.52).normalize();
      idealDist = 1.85;
    } else {
      approachDir = this.camera.position.clone().sub(safeTarget);
      if (approachDir.lengthSq() < 0.04) approachDir.set(0, 0.15, 1);
      approachDir.z = Math.max(0.45, approachDir.z);
      approachDir.y = THREE.MathUtils.clamp(approachDir.y, -0.35, 0.65);
      approachDir.normalize();
      idealDist = 1.95;
    }

    const toPos = safeTarget.clone().addScaledVector(approachDir, idealDist);
    // Keep destination strictly inside safe interior room volume (never through z = +2.2 back wall!)
    toPos.x = THREE.MathUtils.clamp(toPos.x, -2.45, 2.45);
    toPos.y = THREE.MathUtils.clamp(toPos.y, 0.78, 2.52);
    toPos.z = THREE.MathUtils.clamp(toPos.z, -2.20, 1.98);

    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.76,
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: safeTarget,
      fromFov: this.camera.fov,
      toFov: isTabletopZone ? 44 : 46,
    };
  }

  private zoomAndInvoke(toPos: THREE.Vector3, toTarget: THREE.Vector3, onDone: () => void): void {
    this.controls.enabled = false;
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.72,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      fromFov: this.camera.fov,
      toFov: 32,
      onDone,
    };
  }

  setEnvironment(envMap: THREE.Texture, isRealHDRI: boolean): void {
    this.isRealHDRI = isRealHDRI;
    this.scene.environment = envMap;
    this.scene.environmentIntensity = isRealHDRI ? 0.32 : 0.30;
  }

  setPreset(presetId: string, instant = false): void {
    const p = INTERIOR_CAMERA_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    if (this.catPlay.isActive()) {
      this.catPlay.stop(false);
    }
    if (this.treeDiy.isActive()) {
      this.treeDiy.stop(false);
    }
    this.storybookInspector.onExternalCameraChange(p.fov ?? 48);
    if (!this.trainRideActive && !this.treeDiy.isActive()) {
      this.controls.enabled = true;
    }
    if (this.trainRideActive) {
      this.trainRideActive = false;
      this.controls.enabled = true;
      this.callbacks.onTrainRideChange?.(false);
    }
    this.activePresetId = p.id;
    if (instant) {
      this.camLerp.active = false;
      this.camera.position.set(...p.position);
      this.controls.target.set(...p.target);
      this.camera.fov = p.fov ?? 48;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);
      this.controls.syncFromCamera(this.camera.position, this.controls.target);
      return;
    }
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.78,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...p.position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...p.target),
      fromFov: this.camera.fov,
      toFov: p.fov ?? 48,
    };
  }

  getActivePresetId(): string {
    return this.activePresetId;
  }

  onEnter(prev?: SpaceId): void {
    const p0 = INTERIOR_CAMERA_PRESETS[0];
    this.activePresetId = p0.id;
    this.trainRideActive = false;
    this.exposureActive = true;
    if (this.boundRenderer) {
      if (this.prevExposure === null) {
        this.prevExposure = this.boundRenderer.toneMappingExposure;
      }
      this.boundRenderer.toneMappingExposure = this.exposure;
    }
    this.callbacks.onTrainRideChange?.(false);

    if (prev === 'exterior') {
      // Gentle threshold arrival pose inside safe standing bounds (z<=2.02); glides to overview as doors part
      this.camera.position.set(p0.position[0], p0.position[1] - 0.05, Math.min(2.02, p0.position[2] + 0.02));
      this.controls.target.set(p0.target[0], p0.target[1] - 0.14, p0.target[2]);
      this.camera.fov = (p0.fov ?? 50) + 4.5;
      this.awaitingDoorStepIn = true;
    } else {
      this.camera.position.set(...p0.position);
      this.controls.target.set(...p0.target);
      this.camera.fov = p0.fov ?? 50;
      this.awaitingDoorStepIn = false;
    }

    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.controls.target);
    this.controls.syncFromCamera(this.camera.position, this.controls.target);
    this.controls.enabled = true;
    this.camLerp.active = false;
    this.storybookInspector.syncSessionOnEnter();
    this.syncFrameTextures(this.photoStore.getActivePhotos());
    this.audio.setIndoorAmbience(true);
  }

  /** Smooth doorway step-in gaze lift synchronized with doorway wings parting open (yields immediately on user drag). */
  playDoorStepInReveal(): void {
    if (!this.awaitingDoorStepIn) return;
    this.awaitingDoorStepIn = false;
    const p0 = INTERIOR_CAMERA_PRESETS[0];
    this.camLerp = {
      active: true,
      t: 0,
      dur: 1.18,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...p0.position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...p0.target),
      fromFov: this.camera.fov,
      toFov: p0.fov ?? 50,
    };
  }

  /** Non-blocking GPU shader precompilation for the interior scene (uses Three.js compileAsync when available). */
  precompileSceneAsync(): Promise<void> {
    if (!this.boundRenderer) return Promise.resolve();
    if (this.scenePrecompiledSettled || (!this.assetsSettled && this.scenePrecompiledInitial)) {
      return this.scenePrecompileInFlight ?? Promise.resolve();
    }
    if (this.scenePrecompileInFlight) {
      return this.scenePrecompileInFlight;
    }

    const rendererAny = this.boundRenderer as THREE.WebGLRenderer & {
      compileAsync?: (scene: THREE.Object3D, camera: THREE.Camera) => Promise<THREE.Object3D>;
    };
    if (typeof rendererAny.compileAsync !== 'function') {
      return Promise.resolve();
    }

    const settledSnapshot = this.assetsSettled;
    const task = rendererAny
      .compileAsync(this.scene, this.camera)
      .then(() => {
        this.scenePrecompiledInitial = true;
        if (settledSnapshot) {
          this.scenePrecompiledSettled = true;
        }
      })
      .catch(() => {
        // Ignore transient compilation errors if an async mesh mutates mid-flight; WebGL compiles lazily on render
      })
      .finally(() => {
        if (this.scenePrecompileInFlight === task) {
          this.scenePrecompileInFlight = null;
        }
      });

    this.scenePrecompileInFlight = task;
    return task;
  }

  onExit(): void {
    this.catPlay.stop(true);
    this.treeDiy.stop(true);
    this.storybookInspector.exit(true, false);
    this.room.setCandleWind(0);
    this.room.stopFinaleHeroSleighPass();
    if (this.finaleCinema.active) {
      this.finaleCinema.active = false;
      this.finaleCinema.act = 0;
      this.finaleCinema.candleTarget = 0;
      this.finaleCinema.dustBoost = 0;
      this.finaleCinema.globeBoost = 0;
      this.finaleCinema.globeAwaken = 0;
      this.finaleCinema.posCurve = null;
      this.finaleCinema.targetCurve = null;
      this.finaleCinema.camPosCurve = null;
      this.finaleCinema.lookAtCurve = null;
      this.finaleCinema.camArcKnots = [];
      this.finaleCinema.lookArcKnots = [];
      this.finaleCinema.fovKnots = [];
      this.room.setFinaleWindowCinema(false);
      this.camera.rotation.z = 0;
      this.applySnowGlobeVisualState(this.candleBlend, 1.0, 0, 0);
    }
    this.pianoPartyEnergy = 0;
    this.pianoPartyPulse = 0;
    this.pianoPartyFinaleTimer = 0;
    this.candleWishAfterglow = 0;
    this.controls.allowLeftLook = true;
    this.trainRideActive = false;
    this.exposureActive = false;
    if (this.boundRenderer && this.prevExposure !== null) {
      this.boundRenderer.toneMappingExposure = this.prevExposure;
      this.prevExposure = null;
    }
    this.callbacks.onTrainRideChange?.(false);
    this.controls.enabled = false;
    this.camLerp.active = false;
  }

  /** Pre-bind the shared WebGLRenderer so hidden pop-up storybook stages can prewarm cleanly in background. */
  bindRenderer(renderer: THREE.WebGLRenderer): void {
    if (!this.boundRenderer) {
      this.boundRenderer = renderer;
    }
  }

  /** Marks initial interior GLB batch (including async lights like lanternLight) settled for stable shader prewarm. */
  markAssetsSettled(): void {
    this.assetsSettled = true;
  }

  /** Advances time-sliced (<2.2ms) GPU prewarming of the 3-stage pop-up storybook without blocking rendering. */
  stepBackgroundGpuPrewarm(): void {
    if (!this.boundRenderer) return;
    this.toys
      .getStorybookRig()
      .stepGpuPrewarm(this.boundRenderer, this.scene, this.camera, this.assetsSettled || this.exposureActive);
  }

  applyQuality(_config: QualityConfig): void {
    // Interior is strictly isolated & GPU-friendly
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vh = Math.max(1, height * dpr);
    if (this.treeBulbHaloMat) {
      this.treeBulbHaloMat.uniforms.uViewportHeight.value = vh;
    }
    if (this.midnightDustMat) {
      this.midnightDustMat.uniforms.uViewportHeight.value = vh;
      this.midnightDustMat.uniforms.uPixelRatio.value = dpr;
    }
    this.treeDiy?.resize(height);
  }

  getInteractiveObjects(): THREE.Object3D[] {
    if (
      this.finaleCinema.active ||
      this.catPlay.isActive() ||
      this.treeDiy.isActive() ||
      this.storybookInspector.isCameraFlying()
    ) {
      return [];
    }
    if (this.storybookInspector.shouldSuppressBookHitBox()) {
      const bookHitBox = this.toys.getStorybookRig().hitBox;
      return this.interactiveMeshes.filter((m) => m !== bookHitBox);
    }
    return this.interactiveMeshes;
  }

  private applyPhysicalGiftLidPose(
    lid: THREE.Object3D,
    basePos: THREE.Vector3,
    hasGlbLid: boolean,
    p: number
  ): void {
    if (!hasGlbLid) {
      lid.rotation.x = -p * 1.58;
      return;
    }

    // Phase 1 (0.00 -> 0.34): Vertical lift off the hollow box rim (clears the 5.6cm skirt completely -> ZERO wall clipping!)
    const tLift = THREE.MathUtils.clamp(p / 0.34, 0, 1);
    const uLift = tLift * tLift * (3 - 2 * tLift);

    // Phase 2 (0.26 -> 1.00): Parabolic backward arc flip with subtle damped settle (EaseOutBack)
    const tSwing = THREE.MathUtils.clamp((p - 0.26) / 0.74, 0, 1);
    const sBack = 1.15;
    const inv = tSwing - 1;
    const uSwingBack = tSwing <= 0 ? 0 : tSwing >= 1 ? 1 : 1 + (sBack + 1) * inv * inv * inv + sBack * inv * inv;
    const uSwingSmooth = tSwing * tSwing * (3 - 2 * tSwing);

    // Local coordinates in Gift_Lid native meter space (auto-scaled with any gift box height!)
    const dy = 0.132 * uLift + 0.068 * Math.sin(tSwing * Math.PI) - 0.100 * uSwingSmooth;
    const dz = -0.255 * uSwingBack;

    lid.position.set(basePos.x, basePos.y + dy, basePos.z + dz);
    lid.rotation.set(
      -0.16 * uLift - 1.42 * uSwingBack, // -1.58 rad (-90.5°): reveals hollow underside cleanly behind box
      -0.07 * uSwingBack,
      0.05 * uLift + 0.03 * uSwingBack
    );
  }

  private applyGiftSquashBounce(group: THREE.Group, squashTimer: number, dt: number): number {
    if (squashTimer <= 0.001) {
      if (group.scale.y !== 1) group.scale.set(1, 1, 1);
      return 0;
    }
    const next = Math.max(0, squashTimer - dt / 0.28);
    const phase = 1 - next; // 0 -> 1 over 0.28s
    const bounce = Math.sin(phase * Math.PI * 2.0) * Math.exp(-phase * 3.8) * 0.065;
    group.scale.set(1 + bounce * 0.5, 1 - bounce, 1 + bounce * 0.5);
    return next;
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.finaleCinema.active) {
      this.finaleCinema.elapsed += safeDt;
      const rawU = THREE.MathUtils.clamp(this.finaleCinema.elapsed / Math.max(0.1, this.finaleCinema.duration), 0, 1);

      if (this.finaleCinema.act === 1 && this.finaleCinema.posCurve && this.finaleCinema.targetCurve) {
        // Quintic S-curve easing for buttery cinema dolly/crane motion
        const easeU = rawU * rawU * rawU * (rawU * (rawU * 6 - 15) + 10);
        const posU = THREE.MathUtils.lerp(rawU, easeU, 0.65);
        this.finaleCinema.posCurve.getPointAt(posU, this.finaleCinema.tmpPos);
        this.finaleCinema.targetCurve.getPointAt(posU, this.finaleCinema.tmpLook);

        // Subtle organic steadicam breathing (1.2cm gentle sway)
        this.finaleCinema.tmpPos.x += Math.sin(elapsed * 0.72) * 0.014;
        this.finaleCinema.tmpPos.y += Math.cos(elapsed * 0.58) * 0.010;

        this.camera.position.copy(this.finaleCinema.tmpPos);
        this.finaleCinema.smoothedLook.lerp(this.finaleCinema.tmpLook, Math.min(1, safeDt * 5.2));
        this.controls.target.copy(this.finaleCinema.smoothedLook);

        // Continuous optical FOV breathing: wide establishing 53° -> comfortable medium 43° framing the arch window
        const targetFov = THREE.MathUtils.lerp(53.0, 43.0, easeU);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, safeDt * 4.5));
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.finaleCinema.smoothedLook);
        // Subtle crane bank roll (<= 0.9 deg) for authentic 35mm cinema presence
        this.camera.rotation.z += Math.sin(rawU * Math.PI) * 0.014;
      } else if (
        this.finaleCinema.act === 2 &&
        this.finaleCinema.camPosCurve &&
        this.finaleCinema.lookAtCurve
      ) {
        // Continuous C2 quintic Hermite arc-length sampling along dual CatmullRomCurve3 tracks
        const camArcS = THREE.MathUtils.clamp(
          this.evalQuinticKnots(this.finaleCinema.camArcKnots, rawU),
          0,
          1
        );
        const lookArcS = THREE.MathUtils.clamp(
          this.evalQuinticKnots(this.finaleCinema.lookArcKnots, rawU),
          0,
          1
        );

        this.finaleCinema.camPosCurve.getPointAt(camArcS, this.finaleCinema.tmpPos);
        this.finaleCinema.lookAtCurve.getPointAt(lookArcS, this.finaleCinema.tmpLook);

        // Ultra-subtle handheld breathing that smoothly fades to zero as the camera enters tight macro range near the glass
        const breatheAtten = 1 - THREE.MathUtils.smoothstep(rawU, 0.78, 0.94);
        this.finaleCinema.tmpPos.x += Math.sin(elapsed * 0.68) * 0.0045 * breatheAtten;
        this.finaleCinema.tmpPos.y += Math.cos(elapsed * 0.54) * 0.0035 * breatheAtten;

        // Restrained sleigh gaze follow strictly during mid-window passage (smoothly tapers to 0 before window release)
        if (rawU > 0.03 && rawU < 0.32) {
          const sleighState = this.room.getFinaleHeroSleighState();
          if (sleighState.active) {
            const trackWinU = THREE.MathUtils.clamp((rawU - 0.03) / 0.29, 0, 1);
            const trackBlend = Math.sin(trackWinU * Math.PI) * 0.14;
            this.finaleCinema.tmpLook.lerp(sleighState.worldPos, trackBlend);
            this.finaleCinema.tmpLook.x = THREE.MathUtils.clamp(this.finaleCinema.tmpLook.x, 1.92, 2.52);
            this.finaleCinema.tmpLook.y = THREE.MathUtils.clamp(this.finaleCinema.tmpLook.y, 1.98, 2.30);
          }
        }

        // Act II smooth lighting & glass clarity envelope (0 -> 1 from pullback through right-front low-angle hold & level push)
        const targetGlobeBoost = THREE.MathUtils.smoothstep(rawU, 0.46, 0.72);
        this.finaleCinema.globeBoost = THREE.MathUtils.lerp(
          this.finaleCinema.globeBoost,
          targetGlobeBoost,
          Math.min(1, safeDt * 4.8)
        );

        // Gently boost existing interior snow flurry rate as camera settles into the low-angle Snow Globe hold
        const targetAwaken = THREE.MathUtils.smoothstep(rawU, 0.68, 0.80);
        this.finaleCinema.globeAwaken = THREE.MathUtils.lerp(
          this.finaleCinema.globeAwaken,
          targetAwaken,
          Math.min(1, safeDt * 3.4)
        );

        this.camera.position.copy(this.finaleCinema.tmpPos);
        // High-responsiveness gaze smoothing keeps curve lead-time crisp while absorbing micro-jitters
        this.finaleCinema.smoothedLook.lerp(this.finaleCinema.tmpLook, Math.min(1, safeDt * 7.8));
        this.controls.target.copy(this.finaleCinema.smoothedLook);

        const targetFov = this.evalQuinticKnots(this.finaleCinema.fovKnots, rawU);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, safeDt * 6.0));
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(this.finaleCinema.smoothedLook);
        this.camera.rotation.z = 0;
      }
    } else if (this.trainRideActive) {
      const pose = this.toys.getTrainCameraPose();
      this.camera.position.lerp(pose.position, Math.min(1, safeDt * 5.2));
      this.controls.target.lerp(pose.target, Math.min(1, safeDt * 6.2));
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, pose.fov, Math.min(1, safeDt * 4.5));
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);
    } else if (this.storybookInspector.isCameraFlying()) {
      this.storybookInspector.updateCameraFly(safeDt);
    } else if (this.camLerp.active) {
      this.camLerp.t += safeDt / this.camLerp.dur;
      const u = Math.min(1, this.camLerp.t);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camera.position.lerpVectors(this.camLerp.fromPos, this.camLerp.toPos, ease);
      this.controls.target.lerpVectors(this.camLerp.fromTarget, this.camLerp.toTarget, ease);
      this.camera.fov = THREE.MathUtils.lerp(this.camLerp.fromFov, this.camLerp.toFov, ease);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.controls.target);
      if (u >= 1) {
        this.camLerp.active = false;
        if (!this.treeDiy.isActive()) {
          this.controls.syncFromCamera(this.camera.position, this.controls.target);
        }
        const cb = this.camLerp.onDone;
        this.camLerp.onDone = undefined;
        cb?.();
      }
    } else if (!this.treeDiy.isActive()) {
      this.controls.update(safeDt);
    }

    const allowBookProximity =
      !this.finaleCinema.active &&
      !this.trainRideActive &&
      !this.treeDiy.isActive() &&
      !this.catPlay.isActive() &&
      !this.camLerp.active;
    this.storybookInspector.updateProximity(safeDt, allowBookProximity);

    // Distinct dual-mood interior: Cozy 1956 Home Warmth (default) <-> Intimate Late-Night Hearth/Candlelight Mode
    const targetCandle = this.finaleCinema.active
      ? this.finaleCinema.candleTarget
      : this.candleMode
        ? 1
        : 0;
    const nextCandleBlend = THREE.MathUtils.lerp(
      this.candleBlend,
      targetCandle,
      Math.min(1, safeDt * (this.finaleCinema.active ? 1.85 : 3.4))
    );
    this.candleBlend = Math.abs(targetCandle - nextCandleBlend) < 0.0004 ? targetCandle : nextCandleBlend;
    this.room.setCandleModeVisual(this.candleBlend);
    this.vinylCorner.setCandleModeVisual(this.candleBlend);

    const filmCfg = this.scene.userData.filmConfig as {
      vignette: number;
      warmth: number;
      shadowTint: [number, number, number];
      contrast: number;
    };
    filmCfg.vignette = THREE.MathUtils.lerp(0.16, 0.35, this.candleBlend);
    filmCfg.warmth = THREE.MathUtils.lerp(0.022, 0.026, this.candleBlend);
    filmCfg.contrast = THREE.MathUtils.lerp(1.02, 1.06, this.candleBlend);
    filmCfg.shadowTint[0] = THREE.MathUtils.lerp(0.003, 0.0, this.candleBlend);
    filmCfg.shadowTint[1] = THREE.MathUtils.lerp(0.001, -0.001, this.candleBlend);
    filmCfg.shadowTint[2] = THREE.MathUtils.lerp(0.0, -0.003, this.candleBlend);

    // S9: Decay Piano Party beat energy & serene Candle Wish afterglow smoothly
    if (this.pianoPartyFinaleTimer > 0) {
      this.pianoPartyFinaleTimer = Math.max(0, this.pianoPartyFinaleTimer - safeDt);
      this.pianoPartyEnergy = Math.max(
        this.pianoPartyEnergy,
        Math.min(1, this.pianoPartyFinaleTimer / 1.2) * (0.68 + 0.32 * Math.sin(elapsed * 8.2))
      );
      this.pianoPartyWaveY = 0.58 + ((elapsed * 1.45) % 2.48);
    } else {
      this.pianoPartyEnergy = Math.max(0, this.pianoPartyEnergy - safeDt * 0.72);
    }
    this.pianoPartyPulse = Math.max(0, this.pianoPartyPulse - safeDt * 2.8);
    if (this.candleWishAfterglow > 0) {
      this.candleWishAfterglow = Math.max(0, this.candleWishAfterglow - safeDt);
    }
    const partyBeat = this.pianoPartyEnergy * 0.55 + this.pianoPartyPulse * 0.45;
    const wishDim = this.candleWishAfterglow > 0 ? Math.sin(Math.min(1, this.candleWishAfterglow / 1.4) * (Math.PI * 0.5)) * 0.32 : 0;
    const effectiveCandleBlend = Math.min(1, this.candleBlend + wishDim);

    const baseEnv = this.isRealHDRI ? 0.32 : 0.30;
    const diyWave = this.treeDiy.getLightUpWave();
    const diyWaveBoost = diyWave.active ? diyWave.intensity * (0.45 + diyWave.starPeak * 0.55) : 0;
    const celebBoost = this.midnightCelebrateTimer > 0 ? 0.35 + Math.sin(elapsed * 8) * 0.18 : 0;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(baseEnv, 0.05, effectiveCandleBlend);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(0.42, 0.08, effectiveCandleBlend) + celebBoost * 0.09 + partyBeat * 0.05;
    // Keep floorLampLight & floorLampSpot always visible so Three.js light macros stay invariant (0 shader recompiles on mode switch).
    // Extinguished spot still skips its 1024² shadow depth pass via per-light shadow.autoUpdate once initialized.
    const floorLampPtInt = THREE.MathUtils.lerp(1.65, 0.0, effectiveCandleBlend);
    this.floorLampLight.intensity = floorLampPtInt > 0.001 ? floorLampPtInt : 0;
    const floorLampSpotInt = THREE.MathUtils.lerp(5.0, 0.0, effectiveCandleBlend);
    this.floorLampSpot.intensity = floorLampSpotInt > 0.001 ? floorLampSpotInt : 0;
    if (this.floorLampSpot.intensity === 0) {
      if (this.floorLampSpot.shadow.map !== null && this.floorLampSpot.shadow.autoUpdate) {
        this.floorLampSpot.shadow.autoUpdate = false;
      }
    } else if (!this.floorLampSpot.shadow.autoUpdate) {
      this.floorLampSpot.shadow.autoUpdate = true;
      this.floorLampSpot.shadow.needsUpdate = true;
    }
    this.treeFillLight.intensity =
      THREE.MathUtils.lerp(1.75, 0.85, effectiveCandleBlend) +
      celebBoost * 1.8 +
      diyWaveBoost * 1.45 +
      partyBeat * 0.82;
    this.tableKeySpot.intensity =
      THREE.MathUtils.lerp(5.6, 2.1, effectiveCandleBlend) + celebBoost * 1.1 + partyBeat * 0.42;
    this.pianoLampSpot.intensity = THREE.MathUtils.lerp(4.0, 1.15, effectiveCandleBlend) + partyBeat * 0.95;
    this.pianoKeyFill.intensity = THREE.MathUtils.lerp(1.65, 0.25, effectiveCandleBlend) + partyBeat * 0.52;
    this.rightSconceLightL.intensity = THREE.MathUtils.lerp(2.25, 0.44, effectiveCandleBlend) + partyBeat * 0.34;
    this.rightSconceLightR.intensity = THREE.MathUtils.lerp(2.25, 0.44, effectiveCandleBlend) + partyBeat * 0.34;
    this.pianoTreesAccentLight.intensity = THREE.MathUtils.lerp(0.38, 0.14, effectiveCandleBlend) + partyBeat * 0.12;
    this.basketCornerAccentLight.intensity = THREE.MathUtils.lerp(0.34, 0.12, effectiveCandleBlend);

    if (this.rightWallPendulum) {
      const dampEnv = 0.92 + 0.08 * Math.sin(elapsed * 0.23);
      this.rightWallPendulum.rotation.z = Math.sin(elapsed * 2.62) * 0.088 * dampEnv;
    }

    // Window exterior moonlight shifts richly toward cool aurora teal when Stage 2+ aurora is lit!
    const aurora = this.room.getWindowAuroraLevel();
    this.windowMoonLight.color.copy(this.coolMoonCol).lerp(this.auroraCoolCol, aurora * 0.72);
    this.windowMoonLight.intensity = (2.7 + aurora * 2.4) * (1 + this.candleBlend * 0.25);

    this.room.update(safeDt, elapsed);
    this.fireplace.update(safeDt, elapsed);

    // Sync shadow-casting hearthSpot with live fireplace flicker (including stoke boost & subtle Piano Party warm breathing!) while keeping FireplaceEffect.ts untouched
    const hearthFlux = this.fireplace.fireLight.intensity / 5.4;
    const hearthSpotBase = THREE.MathUtils.lerp(7.2, 8.4, effectiveCandleBlend) * (1 + partyBeat * 0.14);
    this.hearthShadowSpot.intensity = hearthSpotBase * hearthFlux;
    const localBounceRatio = THREE.MathUtils.lerp(0.52, 0.62, this.candleBlend);
    this.fireplace.fireLight.intensity *= localBounceRatio;
    this.toys.update(safeDt, elapsed, this.candleBlend);
    this.catPlay.update(safeDt, elapsed);
    this.treeDiy.update(safeDt, elapsed);
    this.vinylCorner.update(safeDt, elapsed);

    // Midnight Clock / Christmas Eve Miracle festive sparkle celebration!
    if (this.midnightCelebrateTimer > 0) {
      this.midnightCelebrateTimer = Math.max(0, this.midnightCelebrateTimer - safeDt);
      if (this.midnightCelebrateTimer <= 0) this.miracleMode = false;
    }
    const celebrating = this.midnightCelebrateTimer > 0;
    const celebEnv = celebrating ? Math.min(1, this.midnightCelebrateTimer / 1.4) : 0;

    // 580 dual-layer warm tungsten micro bulbs + GPU velvet bokeh halos with customizable DIY pattern & brightness
    const patIndex = getTreePatternMeta(this.atmosphere.treePattern).index;
    const brightMul = this.atmosphere.treeBrightness;
    const haloPosAttr = this.treeBulbHaloGeo?.attributes.position as THREE.BufferAttribute | undefined;
    const haloPosArr = haloPosAttr ? (haloPosAttr.array as Float32Array) : undefined;
    const bulbColorAttr = this.treeBulbInst.instanceColor;
    const bulbColorArr = bulbColorAttr ? (bulbColorAttr.array as Float32Array) : undefined;

    for (let i = 0; i < this.treeBulbColors.length; i++) {
      if (celebrating && this.miracleMode) {
        const hue = (elapsed * 0.22 + i * 0.015) % 1;
        this.tmpCol.setHSL(hue, 0.82, 0.68).lerp(this.treeBulbColors[i], 0.32);
        const wave = 0.55 + 0.45 * Math.sin(elapsed * 11.0 - i * 0.22);
        this.tmpCol.multiplyScalar(1.95 + wave * 2.4 * celebEnv);
      } else if (celebrating) {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 12.0 - i * 0.24);
        this.tmpCol.copy(this.treeBulbColors[i]).multiplyScalar(1.85 + wave * 2.25 * celebEnv);
      } else {
        const freq = 1.45 + (i % 5) * 0.26;
        const phase = i * 1.37;
        let pulse = 0.76 + 0.24 * Math.sin(elapsed * freq + phase);
        if (patIndex === 1) {
          pulse = 0.94 + 0.06 * Math.sin(elapsed * 0.75 + phase);
        } else if (patIndex === 2) {
          const s = 0.5 + 0.5 * Math.sin(elapsed * freq * 2.35 + phase * 2.1);
          pulse = 0.34 + 0.96 * Math.pow(s, 2.4);
        } else if (patIndex === 3) {
          // candle-flicker: 100% synced with GPU treeBulbHaloMat vertex shader (range [0.50, 1.00] < 1.08)
          const py = haloPosArr ? haloPosArr[i * 3 + 1] : 1.74;
          const yNorm = THREE.MathUtils.clamp((py - 0.48) / 2.52, 0, 1);
          pulse =
            0.75 +
            0.13 * Math.sin(elapsed * 2.1 + phase) +
            0.07 * Math.sin(elapsed * 5.3 + phase * 1.7) +
            0.05 * Math.sin(elapsed * 0.65 + yNorm * 3.14159 + phase * 0.23);
        } else if (patIndex === 4) {
          // warm-swell: 100% synced with GPU treeBulbHaloMat vertex shader (range [0.60, 1.00] < 1.08)
          const py = haloPosArr ? haloPosArr[i * 3 + 1] : 1.74;
          const yNorm = THREE.MathUtils.clamp((py - 0.48) / 2.52, 0, 1);
          const swell = 0.5 + 0.5 * Math.cos(elapsed * 0.785 - yNorm * 2.8);
          const micro = 0.5 + 0.5 * Math.sin(elapsed * 1.05 + phase * 0.85);
          pulse = 0.60 + 0.35 * swell + 0.05 * micro;
        }
        const m = (2.15 + this.candleBlend * 0.60) * pulse * brightMul;
        this.tmpCol.copy(this.treeBulbColors[i]).multiplyScalar(m);
        if (diyWave.active && haloPosArr) {
          const py = haloPosArr[i * 3 + 1];
          const distY = Math.abs(py - diyWave.waveY);
          if (distY < 0.56) {
            const band = Math.pow(1 - distY / 0.56, 1.8) * diyWave.intensity;
            this.tmpCol.multiplyScalar(1 + band * 1.45);
          }
        }
        if (partyBeat > 0.02 && haloPosArr) {
          const py = haloPosArr[i * 3 + 1];
          const distY = Math.abs(py - this.pianoPartyWaveY);
          const band = distY < 0.66 ? Math.pow(1 - distY / 0.66, 1.6) * partyBeat : 0;
          const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 10.5 + i * 0.65);
          this.tmpCol.multiplyScalar(1 + band * 0.92 + partyBeat * 0.24 * shimmer);
        }
      }
      if (bulbColorArr) {
        const cIdx = i * 3;
        bulbColorArr[cIdx] = this.tmpCol.r;
        bulbColorArr[cIdx + 1] = this.tmpCol.g;
        bulbColorArr[cIdx + 2] = this.tmpCol.b;
      } else {
        this.treeBulbInst.setColorAt(i, this.tmpCol);
      }
    }
    if (this.treeBulbInst.instanceColor) this.treeBulbInst.instanceColor.needsUpdate = true;

    if (this.treeBulbHaloMat) {
      this.treeBulbHaloMat.uniforms.uTime.value = elapsed;
      this.treeBulbHaloMat.uniforms.uCandleBlend.value = this.candleBlend;
      this.treeBulbHaloMat.uniforms.uCelebrate.value = Math.max(celebEnv, diyWaveBoost * 0.72, partyBeat * 0.52);
      this.treeBulbHaloMat.uniforms.uMiracle.value = celebrating && this.miracleMode ? celebEnv : 0;
      this.treeBulbHaloMat.uniforms.uPattern.value = patIndex;
      this.treeBulbHaloMat.uniforms.uBrightness.value = brightMul * (1 + diyWaveBoost * 0.24 + partyBeat * 0.16);
    }

    // Treetop star remains steadily seated facing the room (no continuous spinning!); only warm glow pulses gently
    this.treeStarMesh.rotation.y = 0.46;
    const starPulse = 0.92 + 0.08 * Math.sin(elapsed * 2.1);
    const starGlowMul = this.atmosphere.starGlow;
    const starWaveBoost = (diyWave.active ? diyWave.starPeak * 1.15 : 0) + partyBeat * 0.55;
    (this.treeStarMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
      (2.15 + this.candleBlend * 0.45 + celebEnv * 1.15 + starWaveBoost) * starPulse * starGlowMul;
    (this.treeStarHalo.material as THREE.SpriteMaterial).opacity = Math.min(
      1,
      (0.56 + this.candleBlend * 0.16 + celebEnv * 0.24 + starWaveBoost * 0.28) * starPulse * starGlowMul
    );
    (this.treeStarOuterHalo.material as THREE.SpriteMaterial).opacity = Math.min(
      1,
      (0.28 + this.candleBlend * 0.14 + celebEnv * 0.22 + starWaveBoost * 0.24) * starPulse * starGlowMul
    );
    const haloScaleMul = THREE.MathUtils.lerp(0.76, 1.28, THREE.MathUtils.clamp((starGlowMul - 0.2) / 1.6, 0, 1));
    this.treeStarHalo.scale.set(0.66 * haloScaleMul, 0.66 * haloScaleMul, 1);
    this.treeStarOuterHalo.scale.set(1.34 * haloScaleMul, 1.34 * haloScaleMul, 1);

    // Falling golden midnight dust / DIY ambient indoor dust or snow / S10 Finale golden stardust across living room
    const diyDustMode = this.atmosphere.indoorDustMode;
    const diyDustOpacity = diyDustMode === 'indoor-snow' ? 0.64 : diyDustMode === 'gold-dust' ? 0.62 : 0;
    const finaleDustOpacity = this.finaleCinema.active ? this.finaleCinema.dustBoost : 0;
    const dustOpacity = Math.max(celebEnv * 0.78, diyDustOpacity, finaleDustOpacity);
    const dustU = this.midnightDustMat.uniforms;
    dustU.uTime.value = elapsed;
    dustU.uOpacity.value = dustOpacity;
    if ((celebrating && this.miracleMode) || finaleDustOpacity > 0.1) {
      dustU.uColor.value.set('#ffe294');
      dustU.uBaseSize.value = finaleDustOpacity > 0.8 ? 0.036 : 0.032;
      dustU.uSnowMode.value = 0.0;
    } else if (diyDustMode === 'indoor-snow') {
      dustU.uColor.value.set('#eef7ff');
      dustU.uBaseSize.value = 0.044;
      dustU.uSnowMode.value = 1.0;
    } else {
      dustU.uColor.value.set('#ffd076');
      dustU.uBaseSize.value = 0.034;
      dustU.uSnowMode.value = 0.0;
    }
    if (dustOpacity > 0.01) {
      const isAmbientGoldDust = diyDustMode === 'gold-dust' && celebEnv < 0.05;
      const fallBase = diyDustMode === 'indoor-snow' && celebEnv < 0.05 ? 0.34 : isAmbientGoldDust ? 0.14 : 0.42;
      const swayAmp = diyDustMode === 'indoor-snow' && celebEnv < 0.05 ? 0.22 : isAmbientGoldDust ? 0.13 : 0.16;
      const dAttr = this.midnightDustGeo.attributes.position as THREE.BufferAttribute;
      const sAttr = this.midnightDustGeo.attributes.aSeed as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      const sArr = sAttr.array as Float32Array;
      for (let i = 0; i < dAttr.count; i++) {
        const idx = i * 3;
        const phase = sArr[idx + 1];
        const speedMul = sArr[idx + 2];
        const floatWave = isAmbientGoldDust ? Math.sin(elapsed * 0.85 * speedMul + phase) * safeDt * 0.045 : 0;
        let y = dArr[idx + 1] - safeDt * fallBase * speedMul + floatWave;
        let x = dArr[idx] + Math.sin(elapsed * 1.45 * speedMul + phase) * safeDt * swayAmp;
        if (y < 0.22) y = 3.72;
        if (y > 3.74) y = 0.24;
        if (x > 3.2) x = -3.2;
        if (x < -3.2) x = 3.2;
        dArr[idx] = x;
        dArr[idx + 1] = y;
      }
      dAttr.needsUpdate = true;
    }

    // Gift boxes: 3-stage physical lid lift-arc-settle + subtle squash bounce + magical inner warm glow + bespoke 3D mechanism show!
    for (const g of this.gifts) {
      const rate = g.targetOpen ? safeDt / 0.72 : -safeDt / 0.46;
      g.openProgress = THREE.MathUtils.clamp(g.openProgress + rate, 0, 1);
      g.squashTimer = this.applyGiftSquashBounce(g.group, g.squashTimer, safeDt);
      this.applyPhysicalGiftLidPose(g.lidPivot, g.lidBasePos, g.hasGlbLid, g.openProgress);

      const glowFade = THREE.MathUtils.smoothstep(g.openProgress, 0.20, 0.72);
      const glowPulse = 0.88 + 0.12 * Math.sin(elapsed * 3.1 + g.photoIndex);
      const glowCap = g.mechKind === 'goldenSleigh' ? 0.42 : g.mechKind === 'clockworkDrummer' ? 0.48 : 0.72;
      (g.innerGlow.material as THREE.SpriteMaterial).opacity = glowFade * glowCap * glowPulse;

      if (g.targetOpen) {
        if (g.openProgress >= 0.26) {
          g.popTimer = Math.min(1, g.popTimer + safeDt / 0.78);
          const t = g.popTimer;
          const elastic =
            t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
          const baseY = g.boxHeight * 0.22;
          const peakY = g.boxHeight * 0.86 + 0.032;
          const floatAmp = g.mechKind === 'goldenSleigh' ? 0.016 : 0.008;
          const floatY = g.popTimer > 0.65 ? Math.sin(elapsed * 2.4 + g.photoIndex) * floatAmp * Math.min(1, (g.popTimer - 0.65) * 3) : 0;
          g.mechPivot.visible = true;
          g.mechPivot.position.y = THREE.MathUtils.lerp(baseY, peakY, elastic) + floatY;
          g.mechPivot.scale.setScalar(Math.max(0.001, elastic));

          // Bespoke per-box 3D kinetic show
          if (g.mechKind === 'carousel') {
            if (g.mechSubNode) {
              g.mechSubNode.rotation.y += safeDt * 1.45;
            } else {
              g.mechPivot.rotation.y += safeDt * 1.1;
            }
          } else if (g.mechKind === 'snowVillage') {
            g.mechPivot.rotation.y += safeDt * 0.65;
          } else if (g.mechKind === 'goldenSleigh') {
            g.mechPivot.rotation.y += safeDt * 0.85;
            if (g.mechSubNode) {
              g.mechSubNode.rotation.y -= safeDt * 2.1;
              g.mechSubNode.position.y = 0.140 + Math.sin(elapsed * 3.2) * 0.009;
            }
          } else if (g.mechKind === 'clockworkDrummer') {
            g.mechPivot.rotation.y = Math.sin(elapsed * 2.0) * 0.22;
            const beat = Math.sin(elapsed * 12.0);
            if (g.mechSubNode) g.mechSubNode.rotation.x = 0.02 + beat * 0.19;
            if (g.mechSubNodeB) g.mechSubNodeB.rotation.x = 0.02 - beat * 0.19;
            if (g.mechSubNodeC) g.mechSubNodeC.rotation.z -= safeDt * 5.2;
            if (g.mechSubNodeD) g.mechSubNodeD.rotation.x = Math.max(0, Math.sin(elapsed * 6.0)) * 0.14;
          }
        }
      } else {
        g.popTimer = Math.max(0, g.popTimer - safeDt * 3.8);
        const tuck = THREE.MathUtils.smoothstep(g.openProgress, 0.14, 0.72);
        g.mechPivot.position.y = THREE.MathUtils.lerp(g.boxHeight * 0.20, g.boxHeight * 0.86 + 0.032, tuck);
        g.mechPivot.scale.setScalar(Math.max(0.001, tuck));
        if (tuck < 0.02) {
          g.mechPivot.visible = false;
        }
      }
    }

    // Blind-box gift clusters: physical hollow lid open -> warm inner glow -> delayed Elastic Out bounce of 3D surprise!
    for (const b of this.blindBoxGifts) {
      const rate = b.targetOpen ? safeDt / 0.72 : -safeDt / 0.46;
      b.openProgress = THREE.MathUtils.clamp(b.openProgress + rate, 0, 1);
      b.squashTimer = this.applyGiftSquashBounce(b.group, b.squashTimer, safeDt);
      if (b.lidPivot) {
        this.applyPhysicalGiftLidPose(b.lidPivot, b.lidBasePos, b.hasGlbLid, b.openProgress);
      }

      const glowFade = THREE.MathUtils.smoothstep(b.openProgress, 0.20, 0.74);
      const glowPulse = 0.88 + 0.12 * Math.sin(elapsed * 3.4 + b.phase);
      (b.innerGlow.material as THREE.SpriteMaterial).opacity = glowFade * 0.72 * glowPulse;

      if (b.targetOpen) {
        // Wait until the lid clears the box lip (openProgress >= 0.26) before popping the surprise out -> ZERO lid clipping!
        if (b.openProgress >= 0.26) {
          b.popTimer = Math.min(1, b.popTimer + safeDt / 0.76);
          const t = b.popTimer;
          const elastic =
            t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
          const baseY = b.boxHeight * 0.26;
          const peakY = b.boxHeight * 0.94 + 0.082;
          const floatY = b.popTimer > 0.6 ? Math.sin(elapsed * 2.6 + b.phase) * 0.014 * Math.min(1, (b.popTimer - 0.6) * 2.5) : 0;
          b.surprisePivot.visible = true;
          b.surprisePivot.position.y = THREE.MathUtils.lerp(baseY, peakY, elastic) + floatY;
          b.surprisePivot.scale.setScalar(Math.max(0.001, elastic * b.propScale));
          b.surprisePivot.rotation.y += safeDt * 1.15;
        }
      } else {
        b.popTimer = Math.max(0, b.popTimer - safeDt * 3.6);
        const tuck = THREE.MathUtils.smoothstep(b.openProgress, 0.14, 0.75);
        const s = Math.max(0.001, tuck * b.propScale);
        b.surprisePivot.position.y = THREE.MathUtils.lerp(b.boxHeight * 0.24, b.boxHeight * 0.94 + 0.082, tuck);
        b.surprisePivot.scale.setScalar(s);
        if (tuck < 0.02) {
          b.surprisePivot.visible = false;
        }
      }
    }

    // Stockings gentle swing + bouncy candy-cane surprise pop from hollow sherpa cuff
    for (const s of this.stockings) {
      if (s.swingEnergy > 0.005) {
        s.swingEnergy = Math.max(0, s.swingEnergy - safeDt * 0.52);
        s.pivot.rotation.z = s.baseRotZ + Math.sin(elapsed * 12.5) * 0.32 * s.swingEnergy;
        s.pivot.position.y = s.baseY + Math.abs(Math.sin(elapsed * 11.0)) * 0.018 * s.swingEnergy;
      } else {
        s.pivot.rotation.z = s.baseRotZ + Math.sin(elapsed * 1.2 + s.photoIndex) * 0.024;
        s.pivot.position.y = s.baseY;
      }

      if (s.candyTimer > 0) {
        s.candyTimer = Math.max(0, s.candyTimer - safeDt);
        const age = 2.85 - s.candyTimer;
        let popEnv = 0;
        if (age < 0.48) {
          const t = age / 0.48;
          popEnv = t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 9 - 0.75) * ((2 * Math.PI) / 3)) + 1;
        } else if (s.candyTimer < 0.55) {
          popEnv = THREE.MathUtils.smoothstep(s.candyTimer / 0.55, 0, 1);
        } else {
          popEnv = 1.0 + Math.sin(elapsed * 5.2 + s.photoIndex) * 0.04;
        }
        s.candyPopGroup.visible = popEnv > 0.02;
        s.candyPopGroup.scale.setScalar(Math.max(0.001, popEnv));
        s.candyPopGroup.position.y = THREE.MathUtils.lerp(-0.10, -0.026, Math.min(1.15, popEnv));
        s.candyPopGroup.rotation.y = Math.sin(elapsed * 3.8 + s.photoIndex) * 0.34;
      } else if (s.candyPopGroup.visible) {
        s.candyPopGroup.visible = false;
      }
    }

    // Round 5: Update 6 distinct interactive tree ornaments (enamel boxes, snow baubles, drumming nutcracker, twin brass bells)
    this.treeOrnaments?.update(safeDt, elapsed);
    this.treeBase?.update(safeDt, elapsed);

    // Miniature swirling snow, mica glitter & fairy-tale dark-mode multi-point lighting inside desktop snow globe!
    const finaleGlobeBoost = this.finaleCinema.active && this.finaleCinema.act === 2 ? this.finaleCinema.globeBoost : 0;
    const globeAwaken = this.finaleCinema.active && this.finaleCinema.act === 2 ? this.finaleCinema.globeAwaken : 0;
    // Keep hero diorama composition (left fir tree, right glowing clock cottage, front campfire & twin bears) facing the viewer with gentle ±20° showcase sway; spin freely only during Act II awakening
    if (globeAwaken > 0.02) {
      this.miniGlobeTree.rotation.y += safeDt * (0.14 + globeAwaken * 0.34);
    } else {
      const targetSway = Math.sin(elapsed * 0.22) * 0.34;
      this.miniGlobeTree.rotation.y = THREE.MathUtils.lerp(this.miniGlobeTree.rotation.y, targetSway, Math.min(1, safeDt * 2.2));
    }
    if (this.globeDioramaLightRig) {
      this.globeDioramaLightRig.rotation.y = this.miniGlobeTree.rotation.y;
    }
    const clampedHearthFlux = THREE.MathUtils.clamp(hearthFlux, 0.72, 1.35);
    this.miniGlobeSnowMat.uniforms.uTime.value = elapsed;
    this.miniGlobeGlintMat.uniforms.uTime.value = elapsed;
    this.applySnowGlobeVisualState(this.candleBlend, clampedHearthFlux, finaleGlobeBoost, globeAwaken, elapsed);

    const gCenterY = 0.2756;
    const gBoundR = 0.154;
    const gBoundRSq = gBoundR * gBoundR;
    const gMinY = 0.165;
    const stepGlobeParticles = (
      attr: THREE.BufferAttribute,
      phases: Float32Array,
      swirlSpeed: number,
      fallScale: number,
      liftAmp = 0
    ) => {
      const cosA = Math.cos(safeDt * swirlSpeed);
      const sinA = Math.sin(safeDt * swirlSpeed);
      for (let i = 0; i < attr.count; i++) {
        const phase = phases[i];
        const x = attr.getX(i);
        let y = attr.getY(i);
        const z = attr.getZ(i);
        let nx = x * cosA - z * sinA;
        let nz = x * sinA + z * cosA;
        const fallSpeed = (0.036 + 0.018 * (0.5 + 0.5 * Math.sin(phase))) * fallScale;
        y -= safeDt * fallSpeed;
        if (liftAmp > 0) {
          y += safeDt * Math.sin(elapsed * 1.35 + phase) * liftAmp;
        }
        const dy = y - gCenterY;
        const horizSq = nx * nx + nz * nz;
        const maxHorizSq = gBoundRSq - dy * dy;
        if (y < gMinY || maxHorizSq <= 0.0004) {
          // Respawn smoothly inside the upper dome hemisphere
          y = gCenterY + 0.035 + Math.random() * (gBoundR - 0.042);
          const rdy = y - gCenterY;
          const maxR = Math.sqrt(Math.max(0.0001, gBoundRSq - rdy * rdy)) * 0.94;
          const spawnR = Math.sqrt(Math.random()) * maxR;
          const ang = Math.random() * Math.PI * 2;
          nx = Math.cos(ang) * spawnR;
          nz = Math.sin(ang) * spawnR;
        } else if (horizSq > maxHorizSq * 0.96) {
          const shrink = Math.sqrt((maxHorizSq * 0.94) / Math.max(1e-6, horizSq));
          nx *= shrink;
          nz *= shrink;
        }
        attr.setXYZ(i, nx, y, nz);
      }
      attr.needsUpdate = true;
    };
    stepGlobeParticles(
      this.miniGlobeSnowGeo.attributes.position as THREE.BufferAttribute,
      this.miniGlobeSnowPhases,
      0.58 + finaleGlobeBoost * 0.28 + globeAwaken * 0.26,
      1.0 - finaleGlobeBoost * 0.24 + globeAwaken * 0.06,
      finaleGlobeBoost * 0.0085
    );
    stepGlobeParticles(
      this.miniGlobeGlintGeo.attributes.position as THREE.BufferAttribute,
      this.miniGlobeGlintPhases,
      0.50 + finaleGlobeBoost * 0.22 + globeAwaken * 0.22,
      0.84 - finaleGlobeBoost * 0.22 + globeAwaken * 0.04,
      finaleGlobeBoost * 0.0065
    );

    // Hot cocoa wiggle, gentle marshmallow bob & curling GLSL filament steam
    if (this.cocoaBoost > 0) {
      this.cocoaBoost = Math.max(0, this.cocoaBoost - safeDt * 0.65);
      this.cocoaGroup.rotation.z = Math.sin(elapsed * 22) * 0.08 * this.cocoaBoost;
    } else {
      this.cocoaGroup.rotation.z = 0;
    }
    this.cocoaSteamPhase += safeDt * (1.0 + this.cocoaBoost * 0.72);
    const steamAmbientMul = THREE.MathUtils.lerp(1.0, 0.82, this.candleBlend);
    for (const sm of this.cocoaSteamMats) {
      sm.uniforms.uTime.value = this.cocoaSteamPhase;
      sm.uniforms.uBoost.value = this.cocoaBoost;
      sm.uniforms.uAmbientMul.value = steamAmbientMul;
    }
    for (const mn of this.cocoaMarshmallowNodes) {
      const bobAmp = 0.0007 + this.cocoaBoost * 0.0018;
      const tiltAmp = 0.025 + this.cocoaBoost * 0.085;
      mn.mesh.position.y = mn.baseY + Math.sin(elapsed * 1.7 + mn.phase) * bobAmp;
      mn.mesh.rotation.x = mn.baseRotX + Math.sin(elapsed * 1.45 + mn.phase) * tiltAmp;
      mn.mesh.rotation.z = mn.baseRotZ + Math.cos(elapsed * 1.60 + mn.phase * 1.3) * tiltAmp;
    }

    // Carousel Music Box spin, staggered galloping horse bobbing & wind-up key rotation!
    this.musicBoxSpeed = THREE.MathUtils.lerp(this.musicBoxSpeed, 1.05, Math.min(1, safeDt * 0.55));
    this.musicBoxPhase += safeDt * this.musicBoxSpeed;
    this.musicBoxSpinner.rotation.y = this.musicBoxPhase;
    const horseCount = this.musicBoxHorses.length;
    for (let i = 0; i < horseCount; i++) {
      const h = this.musicBoxHorses[i];
      // 6 匹马双波交错起伏（相邻相位差 120°，红/墨绿/宝蓝三色马鞍高低错落）
      const phaseOffset = horseCount > 3 ? (i * Math.PI * 2) / 3 : (i * Math.PI * 2) / Math.max(1, horseCount);
      h.node.position.y = h.baseY + Math.sin(this.musicBoxPhase * 2.0 + phaseOffset) * 0.010;
    }
    if (this.musicBoxWindKey) {
      this.musicBoxWindKey.rotation.x += safeDt * this.musicBoxSpeed * 2.2;
    }

    // Surprise sparkle bursts
    for (let i = this.burstSprites.length - 1; i >= 0; i--) {
      const b = this.burstSprites[i];
      b.age += safeDt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.sprite);
        (b.sprite.material as THREE.Material).dispose();
        this.burstSprites.splice(i, 1);
        continue;
      }
      const t = b.age / b.maxAge;
      b.sprite.position.addScaledVector(b.vel, safeDt);
      b.vel.y -= safeDt * 1.4;
      (b.sprite.material as THREE.SpriteMaterial).opacity = 1 - t;
    }
  }

  /**
   * Apply Snow Globe crystal clarity, base 360° warm-gold LED ring halo, dark-mode multi-point interior lighting
   * (base LED up-light + rotating cottage amber + flickering crimson campfire + upper key), snowflake frost glow,
   * and Snow_Cap warm subsurface rim transmission.
   */
  private applySnowGlobeVisualState(
    candleBlend: number,
    clampedHearthFlux: number,
    finaleBoost: number,
    globeAwaken: number,
    elapsed = 0
  ): void {
    const boost = THREE.MathUtils.clamp(finaleBoost, 0, 1);
    const awaken = THREE.MathUtils.clamp(globeAwaken, 0, 1);
    const darkMix = THREE.MathUtils.clamp(Math.max(candleBlend, boost * 0.85), 0, 1);

    // Organic high-frequency campfire shimmer & subtle LED warmth breath
    const fireFlicker =
      0.86 +
      0.09 * Math.sin(elapsed * 7.8 + 0.4) +
      0.05 * Math.sin(elapsed * 13.7 + 1.9);
    const ledBreath = 0.96 + 0.04 * Math.sin(elapsed * 2.1);

    this.miniGlobeSnowMat.uniforms.uCandleBlend.value = darkMix;
    this.miniGlobeSnowMat.uniforms.uHearthFlux.value = clampedHearthFlux;
    this.miniGlobeSnowMat.uniforms.uFinaleBoost.value = boost;
    this.miniGlobeGlintMat.uniforms.uCandleBlend.value = darkMix;
    this.miniGlobeGlintMat.uniforms.uHearthFlux.value = clampedHearthFlux;
    this.miniGlobeGlintMat.uniforms.uFinaleBoost.value = boost;
    this.globeRimMat.uniforms.uCandleBlend.value = darkMix;
    this.globeRimMat.uniforms.uHearthFlux.value = clampedHearthFlux;
    this.globeRimMat.uniforms.uFinaleBoost.value = boost;
    if (this.globeLedHaloMat) {
      this.globeLedHaloMat.uniforms.uTime.value = elapsed;
      this.globeLedHaloMat.uniforms.uCandleBlend.value = darkMix;
      this.globeLedHaloMat.uniforms.uFinaleBoost.value = boost;
    }

    // 1. Ultra-clear crystal dome (zero hazy milkiness in both day & dark/candlelight modes!)
    if (this.globeGlassMat) {
      this.globeGlassMat.opacity = THREE.MathUtils.lerp(0.068, 0.052, darkMix);
      this.globeGlassMat.color.copy(this.globeGlassBaseColor).lerp(this.globeGlassFinaleColor, darkMix);
      this.globeGlassMat.envMapIntensity = THREE.MathUtils.lerp(1.15, 0.86, darkMix);
      this.globeGlassMat.reflectivity = THREE.MathUtils.lerp(0.92, 0.82, boost);
      this.globeGlassMat.clearcoatRoughness = THREE.MathUtils.lerp(0.018, 0.014, darkMix);
    }

    // Warm golden ambient aura hovering softly around lower dome in dark mode (crisp & restrained, zero milky veil)
    const baseHalo = THREE.MathUtils.lerp(0.018, 0.064, darkMix) * ledBreath;
    const finaleHalo = 0.048 * ledBreath;
    this.globeHaloMat.opacity = THREE.MathUtils.lerp(baseHalo, finaleHalo, boost);

    // 2. Multi-point isolated interior fairy-tale lighting (physically calibrated for 0.04..0.14m scale — luminous in dark mode, zero blowout!)
    const ledUpInt = THREE.MathUtils.lerp(0.12, 0.44, darkMix) * ledBreath;
    this.globeLedRingLight.intensity = THREE.MathUtils.lerp(ledUpInt, 0.52 + awaken * 0.04, boost);

    const cottageInt = THREE.MathUtils.lerp(0.10, 0.34, darkMix) * (0.96 + 0.05 * clampedHearthFlux);
    this.globeCottageLight.intensity = THREE.MathUtils.lerp(cottageInt, 0.40 + awaken * 0.03, boost);

    const campfireInt = THREE.MathUtils.lerp(0.06, 0.20, darkMix) * fireFlicker;
    this.globeCampfireLight.intensity = THREE.MathUtils.lerp(campfireInt, 0.24 * fireFlicker, boost);

    const upperKeyInt = THREE.MathUtils.lerp(0.10, 0.26, darkMix) * (0.96 + 0.04 * clampedHearthFlux);
    this.globeInnerLight.intensity = THREE.MathUtils.lerp(upperKeyInt, 0.38 + awaken * 0.04, boost);

    // 3. Per-material emissive hierarchy (Base LEDs -> golden bloom, Cottage bricks & windows -> glowing castle, Campfire -> crimson ruby, Snowflakes & Snow_Cap -> subtle frosted radiance)
    for (const item of this.globeEmissiveMats) {
      const mod =
        item.flickerKind === 'campfire'
          ? fireFlicker
          : item.flickerKind === 'led'
            ? ledBreath
            : 0.97 + 0.04 * clampedHearthFlux;
      const everydayEm = THREE.MathUtils.lerp(item.base, item.hearth, darkMix) * mod;
      const finaleEm = (item.finale + awaken * 0.05) * mod;
      item.mat.emissiveIntensity = THREE.MathUtils.lerp(everydayEm, finaleEm, boost);
    }

    // 4. Localized walnut base & "1956 · WINTER EVE" brass plaque graze light (whisper-soft dark-mode rim + Act II showcase)
    const grazeEnv = boost * boost * (3 - 2 * boost);
    const darkWhisper = darkMix * 0.045;
    const grazeInt = Math.max(darkWhisper, 0.115 * grazeEnv) * (0.97 + 0.04 * clampedHearthFlux);
    this.globeBaseLight.intensity = grazeInt > 0.0005 ? grazeInt : 0;
  }

  dispose(): void {
    this.disposed = true;
    this.exposureActive = false;
    if (this.boundRenderer && this.prevExposure !== null) {
      this.boundRenderer.toneMappingExposure = this.prevExposure;
      this.prevExposure = null;
    }
    this.exposureHookMesh.geometry.dispose();
    (this.exposureHookMesh.material as THREE.Material).dispose();
    this.unsubscribePhotos();
    if (this.lockedFrameArtworkTex) {
      this.lockedFrameArtworkTex.dispose();
      this.lockedFrameArtworkTex = null;
    }
    if (this.emptyFramePlaceholderTex) {
      this.emptyFramePlaceholderTex.dispose();
      this.emptyFramePlaceholderTex = null;
    }
    this.controls.dispose();
    this.fireplace.dispose();
    this.catPlay.dispose();
    this.treeDiy.dispose();
    this.storybookInspector.dispose();
    this.toys.dispose();
    this.treeBase?.dispose();
    this.treeOrnaments?.dispose();
    this.audio.setOnVinylStateChange(null);
    this.vinylCorner.dispose();
    this.room.disposeExtra?.();
    this.miniGlobeSnowGeo.dispose();
    this.miniGlobeSnowMat.dispose();
    this.miniGlobeGlintGeo.dispose();
    this.miniGlobeGlintMat.dispose();
    this.globeRimGeo.dispose();
    this.globeRimMat.dispose();
    if (this.globeLedHaloGeo) this.globeLedHaloGeo.dispose();
    if (this.globeLedHaloMat) this.globeLedHaloMat.dispose();
    this.globeHaloMat.dispose();
    this.globeInnerLight.dispose();
    this.globeLedRingLight?.dispose();
    this.globeCottageLight?.dispose();
    this.globeCampfireLight?.dispose();
    if (this.globeBaseLight) {
      this.snowGlobeGroup?.remove(this.globeBaseLight);
      this.globeBaseLight.dispose();
    }
    if (this.globeGlassMat) {
      this.globeGlassMat.dispose();
      this.globeGlassMat = null;
    }
    this.globeEmissiveMats = [];
    this.treeBulbHaloGeo.dispose();
    this.treeBulbHaloMat.dispose();
    this.midnightDustGeo.dispose();
    this.midnightDustMat.dispose();
    for (const g of this.cocoaSteamGeos) g.dispose();
    for (const m of this.cocoaSteamMats) m.dispose();
    this.cocoaSteamGeos = [];
    this.cocoaSteamMats = [];
    if (this.cocoaMarshmallowGeo) {
      this.cocoaMarshmallowGeo.dispose();
      this.cocoaMarshmallowGeo = null;
    }
    for (const m of this.cocoaMarshmallowMats) m.dispose();
    this.cocoaMarshmallowMats = [];
    this.cocoaMarshmallowNodes = [];
    this.scene.remove(this.pianoTreesAccentLight, this.basketCornerAccentLight);
    this.pianoTreesAccentLight.dispose();
    this.basketCornerAccentLight.dispose();
    this.rightWallPendulum = null;
  }
}
