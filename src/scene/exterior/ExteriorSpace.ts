import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  AtmosphereMood,
  C9LightMode,
  CameraPreset,
  InteractiveMeta,
  QualityConfig,
  SpaceController,
} from '../../types';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import type { AssetLoader } from '../../core/AssetLoader';
import { buildHeroHouse, type HeroHouseHandles } from './buildHeroHouse';
import { buildVintageCar, type VintageCarHandles } from './buildVintageCar';
import { buildOutdoorProps, type OutdoorPropsHandles } from './buildOutdoorProps';
import { buildNeighborhood, type NeighborhoodHandles } from './buildNeighborhood';
import { SnowSystem } from '../../effects/SnowSystem';
import { SmokeSystem } from '../../effects/SmokeSystem';
import { SantaSleighEffect } from '../../effects/SantaSleighEffect';
import { ShootingStarEffect } from '../../effects/ShootingStarEffect';
import {
  SleighAirdropGame,
  type AirdropItemKind,
  type AirdropRewardReport,
  type AirdropRoundSummary,
} from './SleighAirdropGame';
import { ExteriorSurfaceCollider } from './ExteriorSurfaceCollider';
import { SnowballFightController, type SnowfightTargetKind } from './SnowballFightController';

export const EXTERIOR_CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'establishing',
    label: '街角全景',
    position: [8.0, 3.65, 21.4],
    target: [-0.1, 3.05, 0.4],
    fov: 40,
  },
  {
    id: 'communityStreet',
    label: '社区街景',
    position: [-10.8, 2.35, 16.2],
    target: [0.8, 2.35, 3.8],
    fov: 44,
  },
  {
    id: 'bayWindow',
    label: '温暖橱窗',
    position: [0.65, 2.08, 9.5],
    target: [1.05, 1.85, 3.4],
    fov: 38,
  },
  {
    id: 'vintageCar',
    label: '56复古轿车',
    position: [9.5, 2.1, 13.1],
    target: [6.4, 1.18, 6.1],
    fov: 38,
  },
  {
    id: 'snowmanTree',
    label: '雪人与树',
    position: [-1.4, 2.35, 12.6],
    target: [-5.1, 2.1, 4.7],
    fov: 38,
  },
  {
    id: 'aerial',
    label: '雪夜俯瞰',
    position: [15.2, 13.8, 23.6],
    target: [-0.8, 2.0, 0.6],
    fov: 42,
  },
];

interface MoodPalette {
  zenith: string;
  midSky: string;
  horizon: string;
  fog: string;
  fogDensity: number;
  moonColor: string;
  moonIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  starStrength: number;
}

const MOOD_PALETTES: Record<AtmosphereMood, MoodPalette> = {
  blueHour: {
    zenith: '#030a1a',
    midSky: '#0b1b38',
    horizon: '#1b3154',
    fog: '#0c182e',
    fogDensity: 0.0145,
    moonColor: '#8eb8f0',
    moonIntensity: 1.02,
    hemiSky: '#3b5f94',
    hemiGround: '#162238',
    hemiIntensity: 0.44,
    starStrength: 1.18,
  },
  midnight: {
    zenith: '#010510',
    midSky: '#060e20',
    horizon: '#101f3a',
    fog: '#071022',
    fogDensity: 0.0165,
    moonColor: '#6f9ce0',
    moonIntensity: 0.76,
    hemiSky: '#264270',
    hemiGround: '#0f1829',
    hemiIntensity: 0.28,
    starStrength: 1.65,
  },
  goldenDusk: {
    zenith: '#0c142c',
    midSky: '#2a2b4a',
    horizon: '#8a553e',
    fog: '#242740',
    fogDensity: 0.0138,
    moonColor: '#ffca94',
    moonIntensity: 1.18,
    hemiSky: '#75627c',
    hemiGround: '#2b2430',
    hemiIntensity: 0.56,
    starStrength: 0.58,
  },
};

// Simple 2D AABB colliders for Walk Mode so the explorer never clips inside houses or the 1956 sedan
interface WalkObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const WALK_OBSTACLES: WalkObstacle[] = [
  // Hero brick house + porch + sunroom
  { minX: -5.2, maxX: 7.2, minZ: -4.6, maxZ: 6.1 },
  // 1956 Vintage Sedan parked on driveway
  { minX: 5.1, maxX: 8.7, minZ: 3.9, maxZ: 9.1 },
  // Outdoor Christmas tree trunk zone
  { minX: -8.3, maxX: -5.5, minZ: 1.4, maxZ: 4.1 },
  // Side-yard firewood shed
  { minX: 7.4, maxX: 10.6, minZ: -3.2, maxZ: -1.0 },
  // 5 Neighbor houses
  { minX: -26.2, maxX: -18.5, minZ: -4.8, maxZ: 3.5 },
  { minX: -22.0, maxX: -14.2, minZ: -19.5, maxZ: -11.5 },
  { minX: -10.5, maxX: -2.8, minZ: -27.5, maxZ: -19.5 },
  { minX: 14.5, maxX: 22.5, minZ: -10.2, maxZ: -2.2 },
  { minX: 19.2, maxX: 27.2, minZ: 1.8, maxZ: 9.8 },
];

export interface ExteriorCallbacks {
  onRequestEnterInterior: () => void;
  onOpenPostcard: () => void;
  onToast: (message: string) => void;
  onWalkModeChange?: (walking: boolean) => void;
  onAirdropStateChange?: (active: boolean) => void;
  onAirdropFinished?: (summary: AirdropRoundSummary) => void;
  onAirdropCatchFeedback?: (kind: AirdropItemKind, combo: number) => void;
  onSnowfightStateChange?: (active: boolean) => void;
  onSnowfightTargetHit?: (
    target: SnowfightTargetKind,
    isFirstTime: boolean,
    discoveredCount: number,
    grandSlamJustReached: boolean
  ) => void;
  onSnowfightSnowmanRevenge?: () => void;
  onOpenVoucherWallet?: () => void;
}

export class ExteriorSpace implements SpaceController {
  readonly id = 'exterior' as const;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly bloomConfig = { threshold: 1.08, strength: 0.24, radius: 0.42 };
  // Refined softer GTAO blendIntensity (0.42) keeps roof & ground snow crisp white while preserving contact depth!
  readonly aoConfig = {
    enabled: true,
    radius: 0.56,
    distanceExponent: 1.9,
    thickness: 0.9,
    blendIntensity: 0.42,
  };

  private domElement: HTMLElement;
  private controls: OrbitControls;
  private house: HeroHouseHandles;
  private car: VintageCarHandles;
  private props: OutdoorPropsHandles;
  private neighborhood: NeighborhoodHandles;
  private snow: SnowSystem;
  private smoke: SmokeSystem;
  private santaSleigh: SantaSleighEffect;
  private shootingStars: ShootingStarEffect;
  private surfaceCollider: ExteriorSurfaceCollider;
  private airdropGame: SleighAirdropGame;
  private snowballFight: SnowballFightController;
  private audio: ChristmasAudioEngine;
  private callbacks: ExteriorCallbacks;

  // Lighting handles (lean <= 6 real-time lights!)
  private fog: THREE.FogExp2;
  private moonLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private porchLight: THREE.PointLight;
  private bayWindowLight: THREE.PointLight;
  private heroLampLight: THREE.PointLight;

  // Mood transition state
  private currentMood: AtmosphereMood = 'blueHour';
  private targetZenith = new THREE.Color(MOOD_PALETTES.blueHour.zenith);
  private targetMidSky = new THREE.Color(MOOD_PALETTES.blueHour.midSky);
  private targetHorizon = new THREE.Color(MOOD_PALETTES.blueHour.horizon);
  private targetFog = new THREE.Color(MOOD_PALETTES.blueHour.fog);
  private targetMoonColor = new THREE.Color(MOOD_PALETTES.blueHour.moonColor);
  private targetHemiSky = new THREE.Color(MOOD_PALETTES.blueHour.hemiSky);
  private targetHemiGround = new THREE.Color(MOOD_PALETTES.blueHour.hemiGround);

  // Camera transition & cinema drift
  private activePresetId = 'establishing';
  private cinemaDrift = false;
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
  } = {
    active: false,
    t: 0,
    dur: 1.0,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromFov: 38,
    toFov: 38,
  };

  // First-person snowy street Walk Mode (WASD + Mouse-drag look + ground-hugging + collision slide!)
  private walkMode = false;
  private walkPos = new THREE.Vector3(-2.4, 1.72, 12.2);
  private walkYaw = 0.14;
  private walkPitch = 0.04;
  private walkTargetYaw = 0.14;
  private walkTargetPitch = 0.04;
  private walkKeys = new Set<string>();
  private walkDragging = false;
  private walkLastPointer = { x: 0, y: 0 };
  private walkStepPhase = 0;

  // Door-opening entry choreography
  private doorEntryAnim: {
    active: boolean;
    t: number;
    dur: number;
    startPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    midwayRatio: number;
    midwayFired: boolean;
    onMidway?: () => void;
    onComplete?: () => void;
  } = {
    active: false,
    t: 0,
    dur: 1.08,
    startPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    midwayRatio: 1,
    midwayFired: false,
  };

  private interactiveMeshes: THREE.Object3D[] = [];
  private fireplaceStokeBoost = 0;
  private usingRealHDRI = false;
  private isSpaceActive = true;
  private readonly doorEndPos = new THREE.Vector3(-1.65, 1.72, 4.78);
  private readonly doorEndTarget = new THREE.Vector3(-1.65, 1.66, 2.2);
  private readonly tmpWalkLookTarget = new THREE.Vector3();

  constructor(
    domElement: HTMLElement,
    envMap: THREE.Texture,
    textures: ProceduralTextureLibrary,
    audio: ChristmasAudioEngine,
    quality: QualityConfig,
    callbacks: ExteriorCallbacks,
    assetLoader?: AssetLoader
  ) {
    this.domElement = domElement;
    this.audio = audio;
    this.callbacks = callbacks;

    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.36;
    this.scene.userData.filmConfig = {
      vignette: 0.36,
      warmth: 0.026,
      shadowTint: [-0.014, -0.004, 0.022],
      contrast: 1.04,
    };
    this.fog = new THREE.FogExp2(MOOD_PALETTES.blueHour.fog, MOOD_PALETTES.blueHour.fogDensity);
    this.scene.fog = this.fog;

    const p0 = EXTERIOR_CAMERA_PRESETS[0];
    this.camera = new THREE.PerspectiveCamera(p0.fov ?? 40, window.innerWidth / Math.max(1, window.innerHeight), 0.18, 175);
    this.camera.position.set(...p0.position);

    // Liberated OrbitControls: free pan + 2.0m close-up inspection + 42m vista + low-angle snow shots!
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.target.set(...p0.target);
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 42.0;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.panSpeed = 0.9;
    this.controls.addEventListener('start', () => {
      this.cinemaDrift = false;
      this.camLerp.active = false;
    });

    // Core Lights (5 total + car taillight = 6 real lights!)
    this.hemiLight = new THREE.HemisphereLight(
      MOOD_PALETTES.blueHour.hemiSky,
      MOOD_PALETTES.blueHour.hemiGround,
      MOOD_PALETTES.blueHour.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(MOOD_PALETTES.blueHour.moonColor, MOOD_PALETTES.blueHour.moonIntensity);
    this.moonLight.position.set(-14, 19, 12);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 64;
    this.moonLight.shadow.camera.left = -22;
    this.moonLight.shadow.camera.right = 22;
    this.moonLight.shadow.camera.top = 18;
    this.moonLight.shadow.camera.bottom = -16;
    this.moonLight.shadow.bias = -0.0004;
    this.moonLight.shadow.normalBias = 0.035;
    this.scene.add(this.moonLight);

    // Warm Porch Pendant Light (focused amber pool without blowing out porch trim)
    this.porchLight = new THREE.PointLight('#ffb454', 5.8, 10.5, 1.85);
    this.porchLight.position.set(-1.65, 2.75, 4.85);
    this.scene.add(this.porchLight);

    // Warm Interior Spill Light through Large Living Room Bay Window (nudged slightly forward to kiss snow below)
    this.bayWindowLight = new THREE.PointLight('#ffa142', 7.6, 12.2, 1.78);
    this.bayWindowLight.position.set(1.95, 1.95, 4.48);
    this.scene.add(this.bayWindowLight);

    // Hero Right Streetlamp Light
    this.heroLampLight = new THREE.PointLight('#ffbe62', 9.2, 14.0, 1.7);
    this.heroLampLight.position.set(9.9, 4.4, 9.6);
    this.scene.add(this.heroLampLight);

    // Build modular 3D sub-scenes
    this.neighborhood = buildNeighborhood(textures, assetLoader);
    this.house = buildHeroHouse(textures, assetLoader);
    this.car = buildVintageCar(textures, assetLoader);
    this.props = buildOutdoorProps(textures, assetLoader);

    this.scene.add(this.neighborhood.group, this.house.group, this.car.group, this.props.group);

    // Atmospheric Effects
    this.snow = new SnowSystem(4500);
    this.snow.setParticleCount(quality.exteriorSnowCount);
    this.scene.add(this.snow.points);

    this.smoke = new SmokeSystem(
      textures.getSmokePuffTexture(),
      this.house.chimneyTopWorld,
      this.car.exhaustWorldPos
    );
    this.scene.add(this.smoke.group);

    this.santaSleigh = new SantaSleighEffect(textures.getSoftGlowSprite(), assetLoader);
    this.scene.add(this.santaSleigh.group);

    this.shootingStars = new ShootingStarEffect(textures.getSoftGlowSprite());
    this.scene.add(this.shootingStars.group);

    this.surfaceCollider = new ExteriorSurfaceCollider(
      [
        { root: this.house.group, tag: 'house' },
        { root: this.car.group, tag: 'car' },
        { root: this.props.group, tag: 'props' },
        { root: this.neighborhood.group, tag: 'ground' },
      ],
      (x, z) => this.neighborhood.getGroundHeightAt(x, z),
      [this.neighborhood.skyDome]
    );

    this.airdropGame = new SleighAirdropGame(
      this.camera,
      domElement,
      textures.getSoftGlowSprite(),
      this.santaSleigh,
      this.audio,
      this.surfaceCollider,
      {
        onStateChange: (active) => this.callbacks.onAirdropStateChange?.(active),
        onFinish: (summary) => this.callbacks.onAirdropFinished?.(summary),
        onCatchFeedback: (kind, combo) => this.callbacks.onAirdropCatchFeedback?.(kind, combo),
        onOpenWallet: () => this.callbacks.onOpenVoucherWallet?.(),
        onReplayRequest: () => {
          this.startSleighAirdrop();
        },
        onToast: (msg) => this.callbacks.onToast(msg),
      },
      assetLoader
    );
    this.scene.add(this.airdropGame.group);

    this.snowballFight = new SnowballFightController(
      this.camera,
      domElement,
      textures.getSoftGlowSprite(),
      this.surfaceCollider,
      this.house,
      this.car,
      this.props,
      this.smoke,
      this.audio,
      {
        onStateChange: (active) => {
          if (active) {
            this.controls.mouseButtons = {
              LEFT: null as unknown as THREE.MOUSE,
              MIDDLE: THREE.MOUSE.DOLLY,
              RIGHT: THREE.MOUSE.ROTATE,
            };
          } else {
            this.controls.mouseButtons = {
              LEFT: THREE.MOUSE.ROTATE,
              MIDDLE: THREE.MOUSE.DOLLY,
              RIGHT: THREE.MOUSE.PAN,
            };
          }
          this.callbacks.onSnowfightStateChange?.(active);
        },
        onTargetHit: (target, isFirstTime, discoveredCount, grandSlamJustReached) => {
          this.callbacks.onSnowfightTargetHit?.(target, isFirstTime, discoveredCount, grandSlamJustReached);
        },
        onSnowmanRevengeSplat: () => {
          this.callbacks.onSnowfightSnowmanRevenge?.();
        },
        onChimneyBurst: () => {
          this.fireplaceStokeBoost = Math.min(2.2, this.fireplaceStokeBoost + 1.25);
        },
        onOpenWallet: () => this.callbacks.onOpenVoucherWallet?.(),
        onToast: (msg) => this.callbacks.onToast(msg),
      }
    );
    this.scene.add(this.snowballFight.group);

    this.registerInteractions();
    this.bindWalkInputs();
  }

  private handleWalkKeyDown = (e: KeyboardEvent): void => {
    if (!this.isSpaceActive || !this.walkMode) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      this.walkKeys.add(k);
    }
  };

  private handleWalkKeyUp = (e: KeyboardEvent): void => {
    this.walkKeys.delete(e.key.toLowerCase());
  };

  private handleWalkPointerDown = (e: PointerEvent): void => {
    if (!this.isSpaceActive || !this.walkMode || e.button !== 0) return;
    this.walkDragging = true;
    this.walkLastPointer.x = e.clientX;
    this.walkLastPointer.y = e.clientY;
  };

  private handleWalkPointerMove = (e: PointerEvent): void => {
    if (!this.walkDragging || !this.walkMode) return;
    const dx = e.clientX - this.walkLastPointer.x;
    const dy = e.clientY - this.walkLastPointer.y;
    this.walkLastPointer.x = e.clientX;
    this.walkLastPointer.y = e.clientY;
    this.walkTargetYaw -= dx * 0.0042;
    this.walkTargetPitch = THREE.MathUtils.clamp(this.walkTargetPitch - dy * 0.0036, -0.82, 0.92);
  };

  private handleWalkPointerUp = (): void => {
    this.walkDragging = false;
  };

  private bindWalkInputs(): void {
    window.addEventListener('keydown', this.handleWalkKeyDown);
    window.addEventListener('keyup', this.handleWalkKeyUp);
    this.domElement.addEventListener('pointerdown', this.handleWalkPointerDown);
    window.addEventListener('pointermove', this.handleWalkPointerMove);
    window.addEventListener('pointerup', this.handleWalkPointerUp);
  }

  private isWalkBlocked(x: number, z: number): boolean {
    if (x < -26 || x > 26 || z < -22 || z > 22) return true;
    for (const ob of WALK_OBSTACLES) {
      if (x >= ob.minX && x <= ob.maxX && z >= ob.minZ && z <= ob.maxZ) {
        return true;
      }
    }
    return false;
  }

  setWalkMode(enabled: boolean): boolean {
    if (this.walkMode === enabled) return this.walkMode;
    this.walkMode = enabled;
    this.walkKeys.clear();
    this.walkDragging = false;
    this.cinemaDrift = false;
    this.camLerp.active = false;

    if (enabled) {
      if (this.snowballFight.isActive()) {
        this.snowballFight.stop(false);
      }
      this.controls.enabled = false;
      // Place explorer gracefully on the snowy foreground sidewalk facing the brick cottage!
      let sx = THREE.MathUtils.clamp(this.camera.position.x, -16, 16);
      let sz = THREE.MathUtils.clamp(this.camera.position.z, 9.5, 17.5);
      if (this.isWalkBlocked(sx, sz) || this.camera.position.y > 7.5) {
        sx = -2.4;
        sz = 12.2;
      }
      const gy = this.neighborhood.getGroundHeightAt(sx, sz);
      this.walkPos.set(sx, gy + 1.68, sz);

      // Look invitingly toward hero house / current orbit target
      const lookDir = this.controls.target.clone().sub(this.walkPos);
      if (lookDir.lengthSq() < 0.25) lookDir.set(0.2, 0.05, -1);
      lookDir.normalize();
      this.walkYaw = Math.atan2(-lookDir.x, -lookDir.z);
      this.walkPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(lookDir.y, -0.6, 0.6)), -0.35, 0.35);
      this.walkTargetYaw = this.walkYaw;
      this.walkTargetPitch = this.walkPitch;
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    } else {
      // Smoothly hand back OrbitControls with target placed 7m ahead along current gaze
      const fwd = new THREE.Vector3(
        -Math.sin(this.walkYaw) * Math.cos(this.walkPitch),
        Math.sin(this.walkPitch),
        -Math.cos(this.walkYaw) * Math.cos(this.walkPitch)
      );
      this.controls.target.copy(this.walkPos).addScaledVector(fwd, 7.5);
      this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.8, 10.0);
      this.camera.fov = 40;
      this.camera.updateProjectionMatrix();
      this.controls.enabled = this.isSpaceActive;
      this.controls.update();
    }

    this.callbacks.onWalkModeChange?.(this.walkMode);
    return this.walkMode;
  }

  isWalkMode(): boolean {
    return this.walkMode;
  }

  /** Smoothly flies camera to inspect any double-clicked point in the outdoor neighborhood! */
  focusPoint(worldPoint: THREE.Vector3): void {
    if (this.doorEntryAnim.active) return;
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    this.cinemaDrift = false;
    const clampedTarget = new THREE.Vector3(
      THREE.MathUtils.clamp(worldPoint.x, -24, 24),
      THREE.MathUtils.clamp(worldPoint.y, 0.65, 11.0),
      THREE.MathUtils.clamp(worldPoint.z, -20, 20)
    );
    const offset = this.camera.position.clone().sub(clampedTarget);
    const currentDist = offset.length();
    if (currentDist < 0.01) {
      offset.set(2.5, 1.5, 4.5);
    }
    const desiredDist = THREE.MathUtils.clamp(currentDist * 0.48, 3.8, 7.2);
    offset.normalize().multiplyScalar(desiredDist);
    const toPos = clampedTarget.clone().add(offset);
    const minGroundY = this.neighborhood.getGroundHeightAt(toPos.x, toPos.z) + 1.05;
    toPos.y = Math.max(minGroundY, toPos.y);

    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.82,
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget: clampedTarget,
      fromFov: this.camera.fov,
      toFov: 39,
    };
  }

  private bindInteractive(obj: THREE.Object3D, meta: InteractiveMeta): void {
    obj.userData.interactive = meta;
    this.interactiveMeshes.push(obj);
  }

  private registerInteractions(): void {
    // 1. Front Door -> Push Open & Enter Cozy Christmas Living Room!
    this.bindInteractive(this.house.doorHitMesh, {
      id: 'ext-front-door',
      label: '木质正门',
      hint: '点击推门进入温暖圣诞客厅',
      onClick: () => {
        this.callbacks.onRequestEnterInterior();
      },
    });

    // 2. Brass Door Knocker -> Double Tap & Antique Bell
    this.bindInteractive(this.house.knockerHitMesh, {
      id: 'ext-door-knocker',
      label: '黄铜门环',
      hint: '轻叩门环 · 响起老式门铃',
      onClick: () => {
        this.house.triggerKnockerTap();
        this.audio.playDoorbell();
        this.callbacks.onToast('叮咚——门内传来壁炉与笑声，点击木门可推门入室');
      },
    });

    // 3. Snowman Carrot Nose -> HERO ROMANTIC EASTER EGG: Santa Sleigh Starlight Airdrop!
    this.bindInteractive(this.props.snowmanNoseHitMesh, {
      id: 'ext-snowman-nose',
      label: '雪人的胡萝卜鼻子',
      hint: '轻点鼻尖 · 召唤圣诞老人空投漫天礼盒',
      onClick: () => {
        if (this.airdropGame.isActive()) {
          this.props.triggerSnowmanCheer();
          this.audio.playSparkleChime();
          this.callbacks.onToast('圣诞老人正在头顶盘旋撒礼盒呢，快挥动鼠标把降落伞全接住！');
          return;
        }
        this.startSleighAirdrop();
      },
    });

    this.bindInteractive(this.props.snowmanBodyHitMesh, {
      id: 'ext-snowman-body',
      label: '庭院小雪人',
      hint: '试试点一点他的胡萝卜鼻子吧',
      onClick: () => {
        this.props.triggerSnowmanCheer();
        this.audio.playSparkleChime();
        this.callbacks.onToast('小雪人开心地点了点头——试试轻点他的橙色胡萝卜鼻子！');
      },
    });

    // 4. 1956 Vintage Sedan -> Headlights Snow Beam / Horn / Taillight Flash / Exhaust Mist
    this.bindInteractive(this.car.hitMesh, {
      id: 'ext-vintage-car',
      label: '1956 双色复古轿车',
      hint: '开关车灯雪雾光束 · 轻按复古喇叭',
      onClick: () => {
        const on = this.car.toggleIgnition();
        this.smoke.setExhaustActive(on);
        this.smoke.triggerExhaustBurst();
        this.audio.playCarHorn();
        this.callbacks.onToast(on ? '1956 复古轿车启动：车灯点亮雪雾，尾气泛起红晕' : '复古轿车熄火：车灯轻暗，留下一缕冬夜白雾');
      },
    });

    // 5. Outdoor Spruce Christmas Tree -> Cycle Light Rhythms & Sparkle Wave
    this.bindInteractive(this.props.treeHitMesh, {
      id: 'ext-outdoor-tree',
      label: '庭院大圣诞树',
      hint: '切换圣诞树灯效节奏与星光波纹',
      onClick: () => {
        const name = this.props.cycleTreePattern();
        this.audio.playSparkleChime();
        this.callbacks.onToast(`户外圣诞树已切换为「${name}」节奏`);
      },
    });

    // 6. Porch Eave C9 Vintage Bulbs -> Cycle C9 Modes
    this.bindInteractive(this.house.c9HitMesh, {
      id: 'ext-c9-lights',
      label: '屋檐 C9 复古彩灯',
      hint: '切换 1950s C9 彩灯闪烁模式',
      onClick: () => {
        const mode = this.house.cycleC9Mode();
        this.audio.playSwitchClick();
        const names: Record<C9LightMode, string> = {
          classic: '经典常亮',
          wave: '复古波浪',
          twinkle: '星火闪烁',
          breathe: '暖金呼吸',
        };
        this.callbacks.onToast(`屋檐 C9 彩灯切换为「${names[mode]}」`);
      },
    });

    // 7. Fieldstone Chimney -> Blow Playful Rising Smoke Rings!
    this.bindInteractive(this.house.chimneyHitMesh, {
      id: 'ext-chimney',
      label: '毛石烟囱',
      hint: '点击吐出冬夜趣味烟圈',
      onClick: () => {
        this.smoke.spawnSmokeRings();
        this.fireplaceStokeBoost = 1.0;
        this.audio.playFireplaceWhoosh();
        this.callbacks.onToast('壁炉火势一旺，毛石烟囱吐出了三个俏皮大烟圈！');
      },
    });

    // 8. Vintage Streetlamps -> Snow-Gathering Warm Halo Pulse
    this.props.lampHitMeshes.forEach((lampMesh, idx) => {
      this.bindInteractive(lampMesh, {
        id: `ext-lamp-${idx}`,
        label: '复古六角街灯',
        hint: '点亮聚雪暖光光晕脉冲',
        onClick: () => {
          this.props.triggerLampPulse();
          this.audio.playSwitchClick();
          this.callbacks.onToast('复古路灯泛起温暖聚雪光晕，飞雪在灯下闪烁');
        },
      });
    });

    // 9. Wooden Runner Sled -> Slide & Kick Up Snow Spray
    this.bindInteractive(this.props.sledHitMesh, {
      id: 'ext-wooden-sled',
      label: '经典木制雪橇',
      hint: '推动雪橇滑行并扬起雪雾',
      onClick: () => {
        this.props.triggerSledSlide();
        this.audio.playSparkleChime();
        this.callbacks.onToast('木雪橇顺着雪坡轻快滑行，扬起一阵粉雪！');
      },
    });

    // 10. Curbside Mailbox -> Open 1956 Christmas Postcard
    this.bindInteractive(this.props.mailboxHitMesh, {
      id: 'ext-mailbox',
      label: '路边复古邮筒',
      hint: '查收 1956 年圣诞明信片',
      onClick: () => {
        this.props.triggerMailboxOpen();
        this.audio.playSwitchClick();
        this.callbacks.onOpenPostcard();
      },
    });

    // 11. NEW Community Easter Egg: Neighbor Homes -> Light Up All of Elm Street!
    this.neighborhood.neighborHitMeshes.forEach((nhMesh, idx) => {
      this.bindInteractive(nhMesh, {
        id: `ext-neighbor-${idx}`,
        label: '榆树街邻居家',
        hint: '点击点亮整条榆树街圣诞暖灯',
        onClick: () => {
          const lit = this.neighborhood.triggerNeighborhoodGlow();
          this.audio.playSparkleChime();
          this.callbacks.onToast(
            lit
              ? '整条 1956 榆树街的邻居家一同点亮暖光窗火与圣诞灯串！'
              : '邻居家恢复了静谧柔和的平安夜守夜灯火'
          );
        },
      });
    });

    // 12. NEW Community Easter Egg: Side-Yard Firewood Shed -> Add Firewood & Stoke Chimney!
    this.bindInteractive(this.neighborhood.woodShedHitMesh, {
      id: 'ext-wood-shed',
      label: '覆雪劈柴棚与木垛',
      hint: '点击抱一捆劈柴给壁炉添火',
      onClick: () => {
        this.neighborhood.triggerWoodShedBoost();
        this.smoke.spawnSmokeRings();
        this.fireplaceStokeBoost = 1.15;
        this.audio.playFireplaceWhoosh();
        this.callbacks.onToast('给客厅壁炉添了两根干燥橡木柴，屋内火光更旺，烟囱吐出欢快烟圈！');
      },
    });

    // 13. NEW Community Easter Egg: Corner ELM ST Sign, Snowy Park Bench & Fire Hydrant
    this.bindInteractive(this.neighborhood.streetSignHitMesh, {
      id: 'ext-street-sign',
      label: 'ELM ST 街角复古路牌',
      hint: '轻敲铁艺路牌抖落积雪',
      onClick: () => {
        this.neighborhood.triggerPropDustShake('sign');
        this.audio.playSwitchClick();
        this.callbacks.onToast('榆树街与松树大道交口（Elm St & Pine Ave · 1956）路牌簌簌抖落一阵雪粉！');
      },
    });

    this.bindInteractive(this.neighborhood.parkBenchHitMesh, {
      id: 'ext-park-bench',
      label: '街角覆雪公园长椅',
      hint: '拂去椅面新雪 · 赏雪小憩',
      onClick: () => {
        this.neighborhood.triggerPropDustShake('bench');
        this.audio.playSparkleChime();
        this.callbacks.onToast('轻轻拂去木条长椅上的软雪，街灯暖光照亮身旁雪地');
      },
    });

    this.bindInteractive(this.neighborhood.hydrantHitMesh, {
      id: 'ext-fire-hydrant',
      label: '红漆铸铁消防栓',
      hint: '轻点触发冬夜冰霜微雾彩蛋',
      onClick: () => {
        this.neighborhood.triggerPropDustShake('hydrant');
        this.audio.playSwitchClick();
        this.callbacks.onToast('老式铸铁消防栓帽顶轻轻抖落一团冰凉冬雪雾！');
      },
    });

    // 14. Night Sky Dome -> Click Open Unoccluded Sky to Launch Shooting Star!
    this.bindInteractive(this.neighborhood.skyDome, {
      id: 'ext-night-sky',
      label: '冬夜星空',
      hint: '点击夜空划过圣诞许愿流星',
      cursor: 'crosshair',
      onClick: (hitPoint) => {
        this.shootingStars.spawnNear(hitPoint);
        this.audio.playShootingStar();
      },
    });
  }

  isDoorEntryActive(): boolean {
    return this.doorEntryAnim.active;
  }

  playDoorEntryTransition(
    onComplete: () => void,
    options?: { midwayRatio?: number; onMidway?: () => void }
  ): void {
    if (this.doorEntryAnim.active) return;
    if (this.snowballFight.isActive()) {
      this.snowballFight.stop(false);
    }
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    this.cinemaDrift = false;
    this.camLerp.active = false;
    this.controls.enabled = false;
    this.audio.playDoorbell();
    this.doorEntryAnim = {
      active: true,
      t: 0,
      dur: 1.05,
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      midwayRatio: options?.onMidway ? THREE.MathUtils.clamp(options.midwayRatio ?? 0.68, 0.25, 0.95) : 1.1,
      midwayFired: false,
      onMidway: options?.onMidway,
      onComplete,
    };
  }

  setPreset(presetId: string): void {
    const preset = EXTERIOR_CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    this.activePresetId = preset.id;
    this.cinemaDrift = false;
    this.camLerp = {
      active: true,
      t: 0,
      dur: 1.05,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...preset.position),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...preset.target),
      fromFov: this.camera.fov,
      toFov: preset.fov ?? 40,
    };
  }

  getActivePresetId(): string {
    return this.activePresetId;
  }

  setCinemaDrift(enabled: boolean): void {
    if (enabled && this.walkMode) {
      this.setWalkMode(false);
    }
    this.cinemaDrift = enabled;
    if (enabled) this.camLerp.active = false;
  }

  isCinemaDrift(): boolean {
    return this.cinemaDrift;
  }

  setEnvironment(envMap: THREE.Texture, isRealHDRI: boolean): void {
    this.usingRealHDRI = isRealHDRI;
    this.scene.environment = envMap;
    this.scene.environmentIntensity = this.getTargetEnvIntensity();
  }

  private getTargetEnvIntensity(): number {
    if (!this.usingRealHDRI) return 0.36;
    if (this.currentMood === 'midnight') return 0.20;
    if (this.currentMood === 'goldenDusk') return 0.36;
    return 0.28;
  }

  setMood(mood: AtmosphereMood): void {
    this.currentMood = mood;
    const p = MOOD_PALETTES[mood];
    this.targetZenith.set(p.zenith);
    this.targetMidSky.set(p.midSky);
    this.targetHorizon.set(p.horizon);
    this.targetFog.set(p.fog);
    this.targetMoonColor.set(p.moonColor);
    this.targetHemiSky.set(p.hemiSky);
    this.targetHemiGround.set(p.hemiGround);
  }

  getMood(): AtmosphereMood {
    return this.currentMood;
  }

  setSnowIntensity(val: number): void {
    this.snow.setIntensity(val);
  }

  setC9Mode(mode: C9LightMode): void {
    this.house.setC9Mode(mode);
  }

  getC9Mode(): C9LightMode {
    return this.house.getC9Mode();
  }

  toggleCarHeadlights(): boolean {
    const on = this.car.toggleIgnition();
    this.smoke.setExhaustActive(on);
    this.smoke.triggerExhaustBurst();
    return on;
  }

  triggerSantaEasterEgg(): void {
    this.startSleighAirdrop();
  }

  /** Launches the 17.5s Starlight Sleigh Airdrop mini-game with ideal sky framing */
  startSleighAirdrop(): boolean {
    if (this.airdropGame.isActive()) {
      this.callbacks.onToast('雪橇空投正在进行中，快滑动鼠标接住空中降落伞礼盒吧！');
      return false;
    }
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    if (this.snowballFight.isActive()) {
      this.snowballFight.stop(false);
    }
    this.cinemaDrift = false;
    this.props.triggerSnowmanCheer();

    // Gently frame the cottage, starry sky & front yard drop zone while keeping OrbitControls free
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.85,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(7.6, 4.1, 21.6),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(0.0, 5.2, 0.2),
      fromFov: this.camera.fov,
      toFov: 43,
    };

    const started = this.airdropGame.start();
    if (started) {
      this.audio.playSantaSleighBells();
      this.callbacks.onToast('叮铃铃！圣诞老人盘旋空投开始——挥动鼠标或点击空中降落伞接住冬夜星愿礼盒！');
    }
    return started;
  }

  isAirdropActive(): boolean {
    return this.airdropGame.isActive();
  }

  isAirdropReportOpen(): boolean {
    return this.airdropGame.isReportOpen();
  }

  closeAirdropOrReport(): boolean {
    if (this.airdropGame.isReportOpen()) {
      this.airdropGame.closeReport();
      return true;
    }
    if (this.airdropGame.isActive()) {
      this.airdropGame.abort();
      this.callbacks.onToast('已提前收起雪橇空投，随时可再按 G 召唤圣诞老人！');
      return true;
    }
    return false;
  }

  showAirdropReport(summary: AirdropRoundSummary, reward: AirdropRewardReport): void {
    this.airdropGame.showReport(summary, reward);
  }

  /** Toggles S4 Snowy Eve Snowball Fight playground mode with clean mutual exclusion */
  toggleSnowballFight(): boolean {
    if (this.snowballFight.isActive()) {
      this.snowballFight.stop(true);
      return false;
    }
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    if (this.airdropGame.isActive() || this.airdropGame.isReportOpen()) {
      this.airdropGame.abort();
    }
    this.cinemaDrift = false;

    // Frame all 5 hero targets cleanly (tree, snowman, fieldstone chimney, vintage sedan & streetlamps)
    this.camLerp = {
      active: true,
      t: 0,
      dur: 0.85,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(1.6, 3.15, 20.4),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(0.2, 2.75, 2.2),
      fromFov: this.camera.fov,
      toFov: 44,
    };

    const started = this.snowballFight.start();
    if (started) {
      this.audio.playSnowballPack();
      this.callbacks.onToast('雪夜打雪仗开始！左键按住蓄力松手掷雪球（右键可转视角），快去逗逗雪人和烟囱吧！');
    }
    return started;
  }

  isSnowballFightActive(): boolean {
    return this.snowballFight.isActive();
  }

  stopSnowballFight(showToast = false): boolean {
    return this.snowballFight.stop(showToast);
  }

  /** 一键重置室外小游戏进度（含清空打雪仗进度与雪橇空投落地礼盒） */
  resetPlayProgressForGifting(): void {
    this.snowballFight.resetProgressForGifting();
    this.airdropGame.abort();
  }

  onEnter(): void {
    this.isSpaceActive = true;
    this.house.setDoorOpenProgress(0);
    this.doorEntryAnim.active = false;
    this.controls.enabled = !this.walkMode;
    if (this.camera.position.distanceTo(this.house.doorEntryTarget) < 3.5) {
      const p0 = EXTERIOR_CAMERA_PRESETS[0];
      this.camera.position.set(...p0.position);
      this.controls.target.set(...p0.target);
      this.camera.fov = p0.fov ?? 40;
      this.camera.updateProjectionMatrix();
    }
    this.audio.setIndoorAmbience(false);
  }

  onExit(): void {
    this.isSpaceActive = false;
    this.airdropGame.abort();
    this.snowballFight.stop(false);
    if (this.walkMode) {
      this.setWalkMode(false);
    }
    this.controls.enabled = false;
    this.cinemaDrift = false;
    this.doorEntryAnim.active = false;
    this.house.setDoorOpenProgress(0);
  }

  applyQuality(config: QualityConfig): void {
    this.snow.setParticleCount(config.exteriorSnowCount);
    this.snow.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.maxDpr));
    if (this.moonLight.shadow.mapSize.x !== config.shadowMapSize) {
      this.moonLight.shadow.mapSize.set(config.shadowMapSize, config.shadowMapSize);
      this.moonLight.shadow.map?.dispose();
      this.moonLight.shadow.map = null;
    }
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  getInteractiveObjects(): THREE.Object3D[] {
    return this.snowballFight.isActive() ? [] : this.interactiveMeshes;
  }

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Camera controller: Door transition / First-person Walk Mode / Preset Lerp / Cinema Drift / Free Orbit
    if (this.doorEntryAnim.active) {
      this.doorEntryAnim.t += safeDt / this.doorEntryAnim.dur;
      const u = Math.min(1, this.doorEntryAnim.t);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.house.setDoorOpenProgress(Math.min(1, u * 1.45));
      this.camera.position.lerpVectors(this.doorEntryAnim.startPos, this.doorEndPos, ease);
      this.controls.target.lerpVectors(this.doorEntryAnim.startTarget, this.doorEndTarget, ease);
      this.camera.lookAt(this.controls.target);

      if (!this.doorEntryAnim.midwayFired && u >= this.doorEntryAnim.midwayRatio) {
        this.doorEntryAnim.midwayFired = true;
        this.doorEntryAnim.onMidway?.();
      }

      if (u >= 1) {
        this.doorEntryAnim.active = false;
        this.doorEntryAnim.onComplete?.();
      }
    } else if (this.walkMode) {
      // Smooth human-eye-height snowy street walk controller!
      const lookSmooth = Math.min(1, safeDt * 14);
      this.walkYaw = THREE.MathUtils.lerp(this.walkYaw, this.walkTargetYaw, lookSmooth);
      this.walkPitch = THREE.MathUtils.lerp(this.walkPitch, this.walkTargetPitch, lookSmooth);

      const moveForward =
        (this.walkKeys.has('w') || this.walkKeys.has('arrowup') ? 1 : 0) -
        (this.walkKeys.has('s') || this.walkKeys.has('arrowdown') ? 1 : 0);
      const moveRight =
        (this.walkKeys.has('d') || this.walkKeys.has('arrowright') ? 1 : 0) -
        (this.walkKeys.has('a') || this.walkKeys.has('arrowleft') ? 1 : 0);

      let moving = false;
      if (moveForward !== 0 || moveRight !== 0) {
        moving = true;
        const speed = this.walkKeys.has('shift') ? 7.2 : 4.2;
        const fwdX = -Math.sin(this.walkYaw);
        const fwdZ = -Math.cos(this.walkYaw);
        const rightX = Math.cos(this.walkYaw);
        const rightZ = -Math.sin(this.walkYaw);
        let dx = fwdX * moveForward + rightX * moveRight;
        let dz = fwdZ * moveForward + rightZ * moveRight;
        const len = Math.hypot(dx, dz) || 1;
        dx = (dx / len) * speed * safeDt;
        dz = (dz / len) * speed * safeDt;

        // Axis-separated wall sliding collision check
        const nextX = this.walkPos.x + dx;
        if (!this.isWalkBlocked(nextX, this.walkPos.z)) {
          this.walkPos.x = nextX;
        }
        const nextZ = this.walkPos.z + dz;
        if (!this.isWalkBlocked(this.walkPos.x, nextZ)) {
          this.walkPos.z = nextZ;
        }
        this.walkStepPhase += safeDt * (this.walkKeys.has('shift') ? 11 : 7.5);
      }

      const groundY = this.neighborhood.getGroundHeightAt(this.walkPos.x, this.walkPos.z);
      const bob = moving ? Math.sin(this.walkStepPhase) * 0.032 : 0;
      const targetEyeY = groundY + 1.68 + bob;
      this.walkPos.y = THREE.MathUtils.lerp(this.walkPos.y, targetEyeY, Math.min(1, safeDt * 12));

      this.camera.position.copy(this.walkPos);
      this.tmpWalkLookTarget.set(
        this.walkPos.x - Math.sin(this.walkYaw) * Math.cos(this.walkPitch),
        this.walkPos.y + Math.sin(this.walkPitch),
        this.walkPos.z - Math.cos(this.walkYaw) * Math.cos(this.walkPitch)
      );
      this.camera.lookAt(this.tmpWalkLookTarget);
    } else if (this.camLerp.active) {
      this.camLerp.t += safeDt / this.camLerp.dur;
      const u = Math.min(1, this.camLerp.t);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camera.position.lerpVectors(this.camLerp.fromPos, this.camLerp.toPos, ease);
      this.controls.target.lerpVectors(this.camLerp.fromTarget, this.camLerp.toTarget, ease);
      this.camera.fov = THREE.MathUtils.lerp(this.camLerp.fromFov, this.camLerp.toFov, ease);
      this.camera.updateProjectionMatrix();
      if (u >= 1) this.camLerp.active = false;
    } else if (this.cinemaDrift) {
      const ang = elapsed * 0.14;
      this.camera.position.x = 6.4 * Math.cos(ang * 0.55) + Math.sin(ang) * 4.2;
      this.camera.position.z = 16.2 + Math.cos(ang * 0.7) * 1.8;
      this.camera.position.y = 3.1 + Math.sin(ang * 0.5) * 0.65;
    }

    if (!this.doorEntryAnim.active && !this.walkMode) {
      this.controls.update();
      // Gently clamp pan target inside neighborhood safety box & keep camera above snow surface!
      this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -26, 26);
      this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, 0.4, 14);
      this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -22, 22);
      const minCamY = this.neighborhood.getGroundHeightAt(this.camera.position.x, this.camera.position.z) + 0.42;
      if (this.camera.position.y < minCamY) {
        this.camera.position.y = minCamY;
      }
    }

    // 2. Smooth atmosphere lighting & sky dome interpolation
    const moodSpec = MOOD_PALETTES[this.currentMood];
    const lerpRate = Math.min(1, safeDt * 2.6);
    this.neighborhood.skyUniforms.uZenith.value.lerp(this.targetZenith, lerpRate);
    this.neighborhood.skyUniforms.uMidSky.value.lerp(this.targetMidSky, lerpRate);
    this.neighborhood.skyUniforms.uHorizon.value.lerp(this.targetHorizon, lerpRate);
    this.neighborhood.skyUniforms.uStarStrength.value = THREE.MathUtils.lerp(
      this.neighborhood.skyUniforms.uStarStrength.value,
      moodSpec.starStrength,
      lerpRate
    );
    this.fog.color.lerp(this.targetFog, lerpRate);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, moodSpec.fogDensity, lerpRate);
    this.neighborhood.setSkylineAtmosphere(
      this.fog.color,
      this.neighborhood.skyUniforms.uHorizon.value,
      this.currentMood
    );
    this.house.setAtmosphereMood(this.currentMood);
    this.props.setAtmosphereMood(this.currentMood);
    this.moonLight.color.lerp(this.targetMoonColor, lerpRate);
    this.moonLight.intensity = THREE.MathUtils.lerp(this.moonLight.intensity, moodSpec.moonIntensity, lerpRate);
    this.hemiLight.color.lerp(this.targetHemiSky, lerpRate);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, lerpRate);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, moodSpec.hemiIntensity, lerpRate);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.scene.environmentIntensity,
      this.getTargetEnvIntensity(),
      lerpRate
    );

    // Subtle organic hearth flicker on bay window spill light
    if (this.fireplaceStokeBoost > 0) {
      this.fireplaceStokeBoost = Math.max(0, this.fireplaceStokeBoost - safeDt * 0.35);
    }
    this.house.setInteriorGlowBoost(this.fireplaceStokeBoost);
    this.smoke.setChimneyIntensity(1.0 + this.fireplaceStokeBoost * 1.1);
    const flicker = 1 + Math.sin(elapsed * 7.8) * 0.06 + Math.sin(elapsed * 14.3) * 0.04;
    this.bayWindowLight.intensity = (7.4 + this.fireplaceStokeBoost * 3.8) * flicker;
    this.porchLight.intensity = 5.6 + Math.sin(elapsed * 3.1) * 0.22;
    this.heroLampLight.intensity = 9.2 * (1 + this.props.getLampPulseLevel() * 0.65);

    // 3. Update animated sub-systems
    this.house.update(safeDt, elapsed);
    this.car.update(safeDt, elapsed);
    this.props.update(safeDt, elapsed);
    this.neighborhood.update(safeDt, elapsed);
    this.snow.setLampBoost(this.props.getLampPulseLevel() * 1.2);
    this.snow.update(elapsed);
    this.smoke.update(safeDt, elapsed);
    this.santaSleigh.update(safeDt, elapsed);
    this.airdropGame.update(safeDt, elapsed);
    this.snowballFight.update(safeDt, elapsed);
    this.shootingStars.update(safeDt);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleWalkKeyDown);
    window.removeEventListener('keyup', this.handleWalkKeyUp);
    this.domElement.removeEventListener('pointerdown', this.handleWalkPointerDown);
    window.removeEventListener('pointermove', this.handleWalkPointerMove);
    window.removeEventListener('pointerup', this.handleWalkPointerUp);
    this.controls.dispose();
    this.snow.dispose();
    this.smoke.dispose();
    this.airdropGame.dispose();
    this.snowballFight.dispose();
    this.santaSleigh.dispose();
    this.shootingStars.dispose();
  }
}
