import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import type { InteriorToysHandles } from './buildInteriorToys';
import { getSurpriseConfig } from '../../config/surpriseConfig';
import { UI_ICONS } from '../../ui/icons';
import { uiMotion } from '../../ui/UiMotionEngine';

export type CatToyMode = 'laser' | 'yarn';
export type CatChainId = 'cookie' | 'train' | 'hearth';

export interface CatPlayCallbacks {
  onStateChange?: (active: boolean) => void;
  onChainReaction?: (chain: CatChainId, unlockedCount: number, newlyCompletedAll: boolean) => void;
  onOpenVoucherWallet?: () => void;
  onDiscoverEgg?: (eggId: string) => void;
  onToast?: (msg: string) => void;
  spawnSparkleBurst: (origin: THREE.Vector3, count: number) => void;
}

type CatAnimState =
  | 'sleeping'
  | 'leap_down'
  | 'idle_watch'
  | 'stalk_wiggle'
  | 'pounce'
  | 'trot_chase'
  | 'playful_roll'
  | 'chain_cookie'
  | 'chain_train'
  | 'chain_hearth'
  | 'leap_home';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface LaserTrailDot {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

type CatEmoteKind = 'none' | 'alert' | 'music' | 'alarm' | 'sweat' | 'shock';

interface CatPawPrint {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

/**
 * S6: 1956 Living Room Orange Cat Laser/Yarn Playground & 3 Comedic Chain Reactions
 * - Toggle between a warm ruby 3D laser pointer (with soft localized floor/table light)
 *   and a physically bouncing 1956 burgundy-and-gold woven yarn ball.
 * - Full obstacle-avoiding living room navigation (zero clipping into coffee table, tree/train,
 *   armchair, hearth, or piano) with squash-and-stretch pounce/butt-wiggle animation.
 * - 3 cross-object comedic chain reactions:
 *   1. Cookie Heist -> Nutcracker Guardian turns, blows vintage silver pea-whistle & salutes!
 *   2. Train Spook -> Passing steam locomotive makes cat puff up like a startled sea urchin!
 *   3. Hearth Melt -> Cozy fireplace rug melts the cat into a rumbling purr-pancake with floating hearts!
 */
export class CatPlayController {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly toys: InteriorToysHandles;
  private readonly audio: ChristmasAudioEngine;
  private readonly callbacks: CatPlayCallbacks;

  private active = false;
  private toyMode: CatToyMode = 'laser';
  private catState: CatAnimState = 'sleeping';
  private stateTimer = 0;
  private stridePhase = 0;

  // Cat world kinematics (managed exclusively while active or returning home)
  private readonly catPos = new THREE.Vector3(-2.45, 0.5, -0.59);
  private catYaw = 1.02;
  private readonly leapStart = new THREE.Vector3();
  private readonly leapEnd = new THREE.Vector3();
  private leapDuration = 0.55;
  private leapPeakHeight = 0.34;
  private leapTargetYaw = 0;

  // Laser target & tabletop awareness
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.016);
  private readonly tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.56);
  private readonly laserWorldPos = new THREE.Vector3(-0.3, 0.016, -1.65);
  private readonly laserSmoothPos = new THREE.Vector3(-0.3, 0.016, -1.65);
  private laserOnTable = false;
  private laserVisible = false;
  private laserPulseTimer = 0;
  private laserTrailAccum = 0;
  private readonly lastTrailPos = new THREE.Vector3();

  // Yarn ball physics
  private readonly yarnPos = new THREE.Vector3(-0.55, 0.084, -1.55);
  private readonly yarnVel = new THREE.Vector3();
  private readonly yarnSpinAxis = new THREE.Vector3(1, 0, 0);
  private yarnActive = false;

  // Chain reaction tracking & cooldowns
  private readonly unlockedChains = new Set<CatChainId>();
  private allChainsRewarded = false;
  private cookieCooldown = 0;
  private trainCooldown = 0;
  private hearthCooldown = 0;
  private hearthDwellTimer = 0;
  private trainWaitTimer = 0;
  private cookieStageFlags = { nibbled: false, whistleFired: false, backhopped: false };
  private hearthHeartAccum = 0;
  private hearthMinStay = 0;
  private pounceCount = 0;
  private randomSubtitleCooldown = 8.5;
  private lastSubtitleIndex = -1;
  private pawStepAccum = 0;
  private pawSideSign = 1;
  private readonly lastPawCatPos = new THREE.Vector3();

  // 3D visual roots
  private readonly fxRoot = new THREE.Group();
  private readonly laserGroup = new THREE.Group();
  private laserCoreMesh!: THREE.Mesh;
  private laserRingMesh!: THREE.Mesh;
  private laserPulseRing!: THREE.Mesh;
  private laserGlowSprite!: THREE.Sprite;
  private laserPointLight!: THREE.PointLight;
  private readonly laserTrail: LaserTrailDot[] = [];
  private readonly trailGeo = new THREE.CircleGeometry(0.012, 12);

  private readonly yarnGroup = new THREE.Group();
  private readonly yarnSpinGroup = new THREE.Group();

  private readonly hintRingGroup = new THREE.Group();
  private hintRingMat!: THREE.MeshBasicMaterial;
  private hintOuterMat!: THREE.MeshBasicMaterial;
  private hintRingTimer = 0;

  // 3D diegetic cat mood icons (pure 3D brass/ruby/crystal symbols above cat, zero white comic boxes!)
  private readonly emoteRoot = new THREE.Group();
  private emoteKind: CatEmoteKind = 'none';
  private emoteAge = 0;
  private emoteMeshes!: Record<Exclude<CatEmoteKind, 'none'>, THREE.Group>;
  private sweatDropGroup!: THREE.Group;
  private sweatDropMat!: THREE.MeshStandardMaterial;

  // 3D warm floor purr-ripple rings for hearth pancake state
  private readonly purrRippleGroup = new THREE.Group();
  private purrRingA!: THREE.Mesh;
  private purrRingB!: THREE.Mesh;
  private purrRingMatA!: THREE.MeshBasicMaterial;
  private purrRingMatB!: THREE.MeshBasicMaterial;
  private purrPhase = 0;

  // 3D delicate warm-gold floor paw prints following cat steps
  private readonly pawPrints: CatPawPrint[] = [];
  private readonly pawPadGeo = new THREE.CircleGeometry(0.015, 12);
  private readonly pawToeGeo = new THREE.CircleGeometry(0.0068, 10);

  private readonly burstParticles: BurstParticle[] = [];
  private readonly burstStarGeo = new THREE.OctahedronGeometry(0.018, 0);

  // DOM overlay (STRICTLY mounted on document.body so HudController never wipes it!)
  private overlayRoot!: HTMLElement;
  private hudEl!: HTMLElement;
  private statusPillEl!: HTMLElement;
  private statusTextEl!: HTMLElement;
  private progressChipEl!: HTMLElement;
  private laserBtnEl!: HTMLButtonElement;
  private yarnBtnEl!: HTMLButtonElement;
  private chainBtns!: Record<CatChainId, HTMLButtonElement>;
  private rewardBannerEl!: HTMLElement;
  private subtitleEl!: HTMLElement;
  private subtitleTextEl!: HTMLElement;
  private subtitleTimer = 0;
  private subtitleVisible = false;
  private currentStatusText = '';

  // Reusable scratch math
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();

  // Room landmarks (exact living room world coordinates)
  private readonly TREE_CENTER = new THREE.Vector3(-2.42, 0, -2.76);
  private readonly PLATE_POS = new THREE.Vector3(0.54, 0.56, -0.34);
  private readonly COOKIE_STAND_POS = new THREE.Vector3(1.07, 0.016, -0.31);
  private readonly COOKIE_RETREAT_POS = new THREE.Vector3(1.42, 0.016, -0.05);
  private readonly HEARTH_SPOT = new THREE.Vector3(-0.08, 0.016, -2.08);
  private readonly TRAIN_WATCH_SPOT = new THREE.Vector3(-1.54, 0.016, -1.96);

  // Camera overview pose tailored for effortless full-room cat play
  static readonly PLAY_CAMERA_POSE = {
    position: [0.16, 1.88, 1.88] as [number, number, number],
    target: [-0.42, 0.42, -1.56] as [number, number, number],
    fov: 53,
  };

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    textures: ProceduralTextureLibrary,
    toys: InteriorToysHandles,
    audio: ChristmasAudioEngine,
    callbacks: CatPlayCallbacks
  ) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.toys = toys;
    this.audio = audio;
    this.callbacks = callbacks;

    this.fxRoot.name = 'cat_play_fx_root';
    this.fxRoot.visible = false;
    this.scene.add(this.fxRoot);

    this.buildLaserVisual(textures);
    this.buildYarnVisual();
    this.buildHintRingVisual();
    this.buildCatEmoteVisuals();
    this.buildOverlayDom();
    this.bindEvents();
  }

  private buildLaserVisual(textures: ProceduralTextureLibrary): void {
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ff3428',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.laserCoreMesh = new THREE.Mesh(new THREE.CircleGeometry(0.022, 24), coreMat);
    this.laserCoreMesh.rotation.x = -Math.PI / 2;
    this.laserCoreMesh.position.y = 0.005;

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff664c',
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.048, 28), ringMat);
    this.laserRingMesh.rotation.x = -Math.PI / 2;
    this.laserRingMesh.position.y = 0.006;

    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#ff906e',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserPulseRing = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.058, 32), pulseMat);
    this.laserPulseRing.rotation.x = -Math.PI / 2;
    this.laserPulseRing.position.y = 0.007;

    this.laserGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.getSoftGlowSprite(),
        color: '#ff4838',
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.laserGlowSprite.position.y = 0.04;
    this.laserGlowSprite.scale.set(0.22, 0.22, 1);

    // Subtle localized ruby light illuminating rug fibers & wood grain without blowing bloom!
    // Mounted directly on the always-visible scene (intensity=0 when idle) so toggling laser never recompiles room shaders.
    this.laserPointLight = new THREE.PointLight('#ff4236', 0.0, 0.82, 2.0);
    this.laserPointLight.position.set(0, 0.11, 0);
    this.scene.add(this.laserPointLight);

    this.laserGroup.add(
      this.laserCoreMesh,
      this.laserRingMesh,
      this.laserPulseRing,
      this.laserGlowSprite
    );
    this.laserGroup.visible = false;
    this.fxRoot.add(this.laserGroup);
  }

  private buildYarnVisual(): void {
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#9b2028',
      roughness: 0.92,
      metalness: 0.02,
    });
    const crimsonStrandMat = new THREE.MeshStandardMaterial({
      color: '#b82e35',
      roughness: 0.9,
      metalness: 0.02,
    });
    const goldStrandMat = new THREE.MeshStandardMaterial({
      color: '#e2be76',
      roughness: 0.84,
      metalness: 0.06,
    });

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.066, 22, 16), coreMat);
    core.castShadow = true;
    core.receiveShadow = true;
    this.yarnSpinGroup.add(core);

    const strandGeo = new THREE.TorusGeometry(0.065, 0.0115, 8, 24);
    const tilts: Array<[number, number, number, boolean]> = [
      [0.18, 0.0, 0.0, false],
      [1.12, 0.42, 0.25, true],
      [0.64, 1.18, -0.32, false],
      [-0.48, 0.85, 0.92, false],
      [1.46, -0.68, 0.44, true],
      [-0.92, -0.25, 1.32, false],
    ];
    for (const [rx, ry, rz, isGold] of tilts) {
      const band = new THREE.Mesh(strandGeo, isGold ? goldStrandMat : crimsonStrandMat);
      band.rotation.set(rx, ry, rz);
      band.castShadow = true;
      this.yarnSpinGroup.add(band);
    }

    // Soft contact ground shadow disc under yarn ball
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.072, 20),
      new THREE.MeshBasicMaterial({
        color: '#120806',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -0.064;

    this.yarnGroup.add(this.yarnSpinGroup, shadowDisc);
    this.yarnGroup.visible = false;
    this.fxRoot.add(this.yarnGroup);
  }

  private buildHintRingVisual(): void {
    this.hintRingMat = new THREE.MeshBasicMaterial({
      color: '#ffd984',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.hintOuterMat = new THREE.MeshBasicMaterial({
      color: '#ffb45c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.22, 36), this.hintRingMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.012;
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.31, 36), this.hintOuterMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.012;

    this.hintRingGroup.add(inner, outer);
    this.hintRingGroup.visible = false;
    this.fxRoot.add(this.hintRingGroup);
  }

  private buildCatEmoteVisuals(): void {
    // Low-saturation 1956 brushed antique brass & burgundy materials (strictly below Bloom 1.08!)
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#f2c97d',
      roughness: 0.28,
      metalness: 0.68,
      emissive: '#df9d3a',
      emissiveIntensity: 0.64,
    });
    const alarmMat = new THREE.MeshStandardMaterial({
      color: '#e56852',
      roughness: 0.3,
      metalness: 0.45,
      emissive: '#d64532',
      emissiveIntensity: 0.72,
    });
    this.sweatDropMat = new THREE.MeshStandardMaterial({
      color: '#cfe9ff',
      roughness: 0.14,
      metalness: 0.08,
      emissive: '#7db8e8',
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.86,
    });

    // 1. Alert '!' (Stalk wiggle / locked on target)
    const alertGrp = new THREE.Group();
    const exclBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.0085, 0.095, 10), brassMat);
    exclBar.position.y = 0.068;
    const exclDot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), brassMat);
    exclDot.position.y = 0.006;
    alertGrp.add(exclBar, exclDot);

    // 2. Music '♪ ♪' (Joyful sneaky cookie nibbling)
    const musicGrp = new THREE.Group();
    const makeNote = (x: number, y: number, sc: number, rotZ: number) => {
      const g = new THREE.Group();
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), brassMat);
      head.scale.set(1.25, 0.92, 0.72);
      head.rotation.z = 0.36;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.082, 8), brassMat);
      stem.position.set(0.015, 0.042, 0);
      const flag = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 7, 14, Math.PI * 0.75), brassMat);
      flag.position.set(0.032, 0.066, 0);
      flag.rotation.z = -Math.PI * 0.35;
      g.add(head, stem, flag);
      g.position.set(x, y, 0);
      g.scale.setScalar(sc);
      g.rotation.z = rotZ;
      return g;
    };
    musicGrp.add(makeNote(-0.042, 0.015, 0.96, 0.08), makeNote(0.042, 0.048, 0.82, -0.14));

    // 3. Alarm '!!' (Nutcracker caught red-handed!)
    const alarmGrp = new THREE.Group();
    const makeBang = (x: number, rotZ: number, mat: THREE.Material) => {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.0085, 0.1, 10), mat);
      bar.position.y = 0.07;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), mat);
      dot.position.y = 0.006;
      g.add(bar, dot);
      g.position.x = x;
      g.rotation.z = rotZ;
      return g;
    };
    alarmGrp.add(makeBang(-0.034, 0.14, alarmMat), makeBang(0.034, -0.14, brassMat));

    // 4. Guilty crystal sweat drop (Pretending to lick paw innocently)
    const sweatGrp = new THREE.Group();
    const dropBody = new THREE.Group();
    const dropBase = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), this.sweatDropMat);
    dropBase.scale.set(0.92, 1.0, 0.78);
    const dropTip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.048, 12), this.sweatDropMat);
    dropTip.position.y = 0.032;
    dropTip.scale.set(0.92, 1.0, 0.78);
    dropBody.add(dropBase, dropTip);
    dropBody.position.set(0.075, 0.06, 0);
    sweatGrp.add(dropBody);
    this.sweatDropGroup = dropBody;

    // 5. Shock lightning bolt '⚡' (Steam train sea-urchin puff!)
    const shockGrp = new THREE.Group();
    const makeBolt = (x: number, rotZ: number, sc: number) => {
      const g = new THREE.Group();
      const segGeo = new THREE.CylinderGeometry(0.0075, 0.0062, 0.062, 8);
      const s1 = new THREE.Mesh(segGeo, brassMat);
      s1.position.set(0.008, 0.092, 0);
      s1.rotation.z = -0.42;
      const s2 = new THREE.Mesh(segGeo, brassMat);
      s2.scale.y = 0.78;
      s2.position.set(0.002, 0.056, 0);
      s2.rotation.z = 0.78;
      const s3 = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.058, 8), brassMat);
      s3.position.set(-0.004, 0.018, 0);
      s3.rotation.z = Math.PI - 0.34;
      g.add(s1, s2, s3);
      g.position.x = x;
      g.rotation.z = rotZ;
      g.scale.setScalar(sc);
      return g;
    };
    shockGrp.add(makeBolt(-0.052, 0.24, 0.92), makeBolt(0.052, -0.24, 0.92));

    this.emoteMeshes = {
      alert: alertGrp,
      music: musicGrp,
      alarm: alarmGrp,
      sweat: sweatGrp,
      shock: shockGrp,
    };
    (Object.values(this.emoteMeshes) as THREE.Group[]).forEach((g) => {
      g.visible = false;
      this.emoteRoot.add(g);
    });
    this.emoteRoot.visible = false;
    this.fxRoot.add(this.emoteRoot);

    // 6. Cozy floor purr-vibration ripples around fireplace pancake cat
    this.purrRingMatA = new THREE.MeshBasicMaterial({
      color: '#ffcf86',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.purrRingMatB = new THREE.MeshBasicMaterial({
      color: '#ffbe6e',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const purrGeo = new THREE.RingGeometry(0.18, 0.205, 36);
    this.purrRingA = new THREE.Mesh(purrGeo, this.purrRingMatA);
    this.purrRingA.rotation.x = -Math.PI / 2;
    this.purrRingA.position.y = 0.012;
    this.purrRingB = new THREE.Mesh(purrGeo, this.purrRingMatB);
    this.purrRingB.rotation.x = -Math.PI / 2;
    this.purrRingB.position.y = 0.013;
    this.purrRippleGroup.add(this.purrRingA, this.purrRingB);
    this.purrRippleGroup.visible = false;
    this.fxRoot.add(this.purrRippleGroup);
  }

  private setCatEmote(kind: CatEmoteKind): void {
    if (this.emoteKind === kind) return;
    this.emoteKind = kind;
    this.emoteAge = 0;
    (Object.keys(this.emoteMeshes) as Array<Exclude<CatEmoteKind, 'none'>>).forEach((k) => {
      this.emoteMeshes[k].visible = k === kind;
    });
    this.emoteRoot.visible = kind !== 'none';
  }

  private spawnPawPrint(x: number, y: number, z: number, yaw: number, sideOffset: number): void {
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const px = x + rightX * sideOffset;
    const pz = z + rightZ * sideOffset;

    const mat = new THREE.MeshBasicMaterial({
      color: '#f5cfa0',
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const grp = new THREE.Group();
    const pad = new THREE.Mesh(this.pawPadGeo, mat);
    pad.rotation.x = -Math.PI / 2;
    pad.scale.set(1.05, 0.88, 1);
    grp.add(pad);

    const toeOffsets: Array<[number, number]> = [
      [-0.017, 0.014],
      [-0.006, 0.022],
      [0.006, 0.022],
      [0.017, 0.014],
    ];
    for (const [tx, tz] of toeOffsets) {
      const toe = new THREE.Mesh(this.pawToeGeo, mat);
      toe.rotation.x = -Math.PI / 2;
      toe.position.set(tx, 0, tz);
      grp.add(toe);
    }

    grp.position.set(px, y + 0.01, pz);
    grp.rotation.y = yaw;
    this.fxRoot.add(grp);
    this.pawPrints.push({ group: grp, mat, age: 0, maxAge: 1.35 });

    if (this.pawPrints.length > 22) {
      const old = this.pawPrints.shift()!;
      this.fxRoot.remove(old.group);
      old.mat.dispose();
    }
  }

  private clearPawPrints(): void {
    for (let i = this.pawPrints.length - 1; i >= 0; i--) {
      const p = this.pawPrints[i];
      this.fxRoot.remove(p.group);
      p.mat.dispose();
    }
    this.pawPrints.length = 0;
  }

  private buildOverlayDom(): void {
    this.overlayRoot = document.createElement('div');
    this.overlayRoot.className = 'cp-overlay-root';
    this.overlayRoot.innerHTML = `
      <div class="cp-hud-stack">
        <div class="cp-hud lg-surface" role="toolbar" aria-label="客厅小橘猫逗猫控制台">
          <div class="cp-status" id="cp-status-pill" data-mood="calm" title="左键诱扑或抛球 · 右键轻旋视角">
            <span class="cp-status-dot"></span>
            <span class="cp-status-ico">${UI_ICONS.paw}</span>
            <span class="cp-status-text" id="cp-status-text">竖耳盯梢</span>
          </div>
          <span class="cp-sep"></span>
          <div class="cp-tool-group" role="group" aria-label="逗猫玩具" data-lg-group="cp-toy" data-lg-pill="crimson">
            <button type="button" class="cp-seg-btn active" id="cp-tool-laser" data-lg-sound="none" data-lg-icon-anim="pop" title="移动投影红点，左键闪点诱扑">
              ${UI_ICONS.laserDot}
              <span>红点</span>
            </button>
            <button type="button" class="cp-seg-btn" id="cp-tool-yarn" data-lg-sound="none" data-lg-icon-anim="pop" title="左键抛出毛线球">
              ${UI_ICONS.yarnBall}
              <span>毛线球</span>
            </button>
          </div>
          <span class="cp-sep"></span>
          <div class="cp-chain-group" aria-label="客厅小彩蛋">
            <button type="button" class="cp-chain-item" data-chain="cookie" data-lg-sound="none" title="引小猫到茶几姜饼盘旁（点击亮起地面指引）">
              <span class="cp-chain-mark">◇</span><span>姜饼</span>
            </button>
            <button type="button" class="cp-chain-item" data-chain="train" data-lg-sound="none" title="引小猫到圣诞树小火车轨道边（点击亮起地面指引）">
              <span class="cp-chain-mark">◇</span><span>火车</span>
            </button>
            <button type="button" class="cp-chain-item" data-chain="hearth" data-lg-sound="none" title="引小猫到壁炉暖火前地毯（点击亮起地面指引）">
              <span class="cp-chain-mark">◇</span><span>炉火</span>
            </button>
            <span class="cp-progress-count" id="cp-progress-chip">0/3</span>
          </div>
          <span class="cp-sep"></span>
          <button type="button" class="cp-exit-btn" id="cp-btn-exit" title="退出逗猫 (Esc)" aria-label="退出逗猫">
            ${UI_ICONS.close}
          </button>
        </div>

        <div class="cp-reward-chip lg-surface" id="cp-reward-banner">
          <span class="cp-reward-star">${UI_ICONS.sparkle}</span>
          <span class="cp-reward-label">已解锁客厅小橘猫鎏金拉炮</span>
          <button type="button" class="cp-reward-open-btn" id="cp-open-wallet-btn" data-lg-spark="gold" data-lg-icon-anim="pop">${UI_ICONS.gift}<span>去拉拉炮</span></button>
          <button type="button" class="cp-reward-close" id="cp-reward-close" aria-label="收起提示">${UI_ICONS.close}</button>
        </div>
      </div>

      <div class="cp-subtitle" id="cp-subtitle" aria-live="polite">
        <span class="cp-subtitle-ornament">${UI_ICONS.sparkle}</span>
        <span class="cp-subtitle-text" id="cp-subtitle-text"></span>
      </div>
    `;
    // CRITICAL: append to document.body so HudController's #hud-root rebuild never removes this UI!
    document.body.appendChild(this.overlayRoot);

    this.hudEl = this.overlayRoot.querySelector('.cp-hud-stack')!;
    this.statusPillEl = this.overlayRoot.querySelector('#cp-status-pill')!;
    this.statusTextEl = this.overlayRoot.querySelector('#cp-status-text')!;
    this.progressChipEl = this.overlayRoot.querySelector('#cp-progress-chip')!;
    this.laserBtnEl = this.overlayRoot.querySelector('#cp-tool-laser')!;
    this.yarnBtnEl = this.overlayRoot.querySelector('#cp-tool-yarn')!;
    this.rewardBannerEl = this.overlayRoot.querySelector('#cp-reward-banner')!;
    this.subtitleEl = this.overlayRoot.querySelector('#cp-subtitle')!;
    this.subtitleTextEl = this.overlayRoot.querySelector('#cp-subtitle-text')!;

    this.chainBtns = {
      cookie: this.overlayRoot.querySelector<HTMLButtonElement>('[data-chain="cookie"]')!,
      train: this.overlayRoot.querySelector<HTMLButtonElement>('[data-chain="train"]')!,
      hearth: this.overlayRoot.querySelector<HTMLButtonElement>('[data-chain="hearth"]')!,
    };

    this.laserBtnEl.addEventListener('click', () => this.setToyMode('laser'));
    this.yarnBtnEl.addEventListener('click', () => this.setToyMode('yarn'));
    this.overlayRoot.querySelector('#cp-btn-exit')!.addEventListener('click', () => {
      this.stop(false);
    });
    this.overlayRoot.querySelector('#cp-open-wallet-btn')!.addEventListener('click', () => {
      this.callbacks.onOpenVoucherWallet?.();
    });
    this.overlayRoot.querySelector('#cp-reward-close')!.addEventListener('click', () => {
      this.rewardBannerEl.classList.remove('visible');
    });

    (Object.keys(this.chainBtns) as CatChainId[]).forEach((chainId) => {
      this.chainBtns[chainId].addEventListener('click', () => this.showChainLocationHint(chainId));
    });
  }

  private bindEvents(): void {
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown, true);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.active) return;
    this.updatePointerTarget(e.clientX, e.clientY);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    if (e.button !== 0) return;
    // Intercept left clicks on the 3D canvas so underlying room raycast interactions don't steal focus
    e.stopImmediatePropagation();

    const hit = this.updatePointerTarget(e.clientX, e.clientY);
    if (!hit) return;

    if (this.toyMode === 'laser') {
      this.laserPulseTimer = 0.45;
      this.audio.playLaserClick();

      // If cat is currently watching or trotting near the pulsed dot, trigger adorable butt-wiggle pounce!
      if (this.catState === 'idle_watch' || this.catState === 'trot_chase') {
        const groundTarget = this.getEffectiveGroundTarget(this.tmpVecA);
        const dist = Math.hypot(groundTarget.x - this.catPos.x, groundTarget.z - this.catPos.z);
        if (dist > 0.25 && dist < 2.2) {
          this.enterState('stalk_wiggle');
        }
      } else if (this.catState === 'chain_hearth' && this.hearthMinStay <= 0) {
        // Clicking laser gently wakes the melted cat pancake back up to play
        this.enterState('idle_watch');
      }
    } else {
      // Throw the 1956 burgundy-gold yarn ball toward clicked floor spot!
      const dest = this.clampToWalkable(this.laserWorldPos.x, this.laserWorldPos.z, this.tmpVecA);
      this.tossYarnBallToward(dest);
    }
  };

  private updatePointerTarget(clientX: number, clientY: number): boolean {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Check coffee table surface first (-1.11..0.87, -1.17..-0.15, y=0.56) so laser dot lands authentically on tabletop & cookies!
    const tableHit = this.raycaster.ray.intersectPlane(this.tablePlane, this.tmpVecB);
    if (
      tableHit &&
      tableHit.x >= -1.10 &&
      tableHit.x <= 0.86 &&
      tableHit.z >= -1.16 &&
      tableHit.z <= -0.16 &&
      this.toyMode === 'laser'
    ) {
      this.laserWorldPos.copy(tableHit);
      this.laserOnTable = true;
      this.laserVisible = true;
      return true;
    }

    // Otherwise intersect living room floor/rug plane
    const floorHit = this.raycaster.ray.intersectPlane(this.floorPlane, this.tmpVecB);
    if (!floorHit) return false;

    const clampedX = THREE.MathUtils.clamp(floorHit.x, -2.25, 2.05);
    const clampedZ = THREE.MathUtils.clamp(floorHit.z, -2.72, 1.08);
    this.laserWorldPos.set(clampedX, this.getFloorY(clampedX, clampedZ), clampedZ);
    this.laserOnTable = false;
    this.laserVisible = true;
    return true;
  }

  private getFloorY(x: number, z: number): number {
    // Center Persian rug sits cleanly around (-0.08, 0.008, -1.24)
    if (x >= -1.96 && x <= 1.82 && z >= -2.56 && z <= 0.08) {
      return 0.016;
    }
    return 0.004;
  }

  /** Keep cat & yarn strictly inside open living room lanes with zero furniture clipping */
  private clampToWalkable(rawX: number, rawZ: number, out: THREE.Vector3): THREE.Vector3 {
    let x = THREE.MathUtils.clamp(rawX, -2.02, 1.82);
    let z = THREE.MathUtils.clamp(rawZ, -2.54, 0.92);

    // 1. Fireplace stone hearth lip keepout (z < -2.52 across hearth width)
    if (x > -1.68 && x < 1.50 && z < -2.50) {
      z = -2.50;
    }

    // 2. Right arch window gift mountain corner
    if (x > 1.32 && z < -2.14) {
      const dx = x - 1.32;
      const dz = -2.14 - z;
      if (dx < dz) x = 1.32;
      else z = -2.14;
    }

    // 3. Coffee table AABB keepout (-1.18..0.94, -1.24..-0.08)
    const tMinX = -1.18;
    const tMaxX = 0.94;
    const tMinZ = -1.24;
    const tMaxZ = -0.08;
    if (x > tMinX && x < tMaxX && z > tMinZ && z < tMaxZ) {
      const dLeft = x - tMinX;
      const dRight = tMaxX - x;
      const dBack = z - tMinZ;
      const dFront = tMaxZ - z;
      const minD = Math.min(dLeft, dRight, dBack, dFront);
      if (minD === dLeft) x = tMinX;
      else if (minD === dRight) x = tMaxX;
      else if (minD === dBack) z = tMinZ;
      else z = tMaxZ;
    }

    // 4. Circular furniture keepouts: Christmas tree + train track, armchair, side table, rocking horse, firewood basket
    const circles: Array<[number, number, number]> = [
      [-2.42, -2.76, 1.07], // Tree + steam train track outer safety ring
      [-2.44, -0.66, 0.72], // Armchair
      [-2.22, 0.24, 0.44], // Round walnut side table
      [2.16, -0.58, 0.54], // Vintage rocking horse
      [1.46, -3.18, 0.52], // Firewood log basket
    ];
    for (const [cx, cz, r] of circles) {
      const dx = x - cx;
      const dz = z - cz;
      const d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-4) {
          x = cx + (dx / d) * r;
          z = cz + (dz / d) * r;
        } else {
          x = cx + r;
        }
      }
    }

    x = THREE.MathUtils.clamp(x, -2.02, 1.82);
    z = THREE.MathUtils.clamp(z, -2.54, 0.92);
    return out.set(x, this.getFloorY(x, z), z);
  }

  /** Smart waypoint steering so the orange cat smoothly detours around the coffee table instead of rubbing its edge */
  private computeSteerTarget(cat: THREE.Vector3, goal: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    // Check if straight segment between cat and goal crosses the coffee table interior
    const tMinX = -1.14;
    const tMaxX = 0.90;
    const tMinZ = -1.20;
    const tMaxZ = -0.12;

    let crossesTable = false;
    for (let i = 1; i <= 5; i++) {
      const u = i / 6;
      const sx = THREE.MathUtils.lerp(cat.x, goal.x, u);
      const sz = THREE.MathUtils.lerp(cat.z, goal.z, u);
      if (sx > tMinX && sx < tMaxX && sz > tMinZ && sz < tMaxZ) {
        crossesTable = true;
        break;
      }
    }

    if (!crossesTable) {
      return out.copy(goal);
    }

    // Pick shorter detour corner (left aisle x=-1.34 vs right aisle x=1.12)
    const leftCost =
      Math.hypot(-1.34 - cat.x, -0.66 - cat.z) + Math.hypot(goal.x - -1.34, goal.z - -0.66);
    const rightCost =
      Math.hypot(1.12 - cat.x, -0.66 - cat.z) + Math.hypot(goal.x - 1.12, goal.z - -0.66);

    const sideX = leftCost < rightCost ? -1.34 : 1.12;
    const sideZ = cat.z < -0.66 ? -1.32 : -0.02;
    // If already past corner Z, aim through the mid-aisle flank
    const detourZ = Math.abs(cat.x - sideX) < 0.34 ? -0.66 : sideZ;
    return this.clampToWalkable(sideX, detourZ, out);
  }

  private getEffectiveGroundTarget(out: THREE.Vector3): THREE.Vector3 {
    if (this.toyMode === 'yarn' && this.yarnActive) {
      return this.clampToWalkable(this.yarnPos.x, this.yarnPos.z, out);
    }
    if (this.laserOnTable) {
      // If laser is near the gingerbread plate on the right side of table, draw cat to the cookie-stealing spot!
      const distPlate = Math.hypot(
        this.laserWorldPos.x - this.PLATE_POS.x,
        this.laserWorldPos.z - this.PLATE_POS.z
      );
      if (distPlate < 0.56) {
        return out.copy(this.COOKIE_STAND_POS);
      }
    }
    return this.clampToWalkable(this.laserSmoothPos.x, this.laserSmoothPos.z, out);
  }

  private tossYarnBallToward(dest: THREE.Vector3): void {
    // Launch from foreground slightly below camera so the throw feels natural & joyful
    const startX = THREE.MathUtils.clamp(this.camera.position.x * 0.45, -0.9, 0.9);
    const startZ = 0.85;
    this.yarnPos.set(startX, 0.46, startZ);

    const dx = dest.x - startX;
    const dz = dest.z - startZ;
    const flightTime = THREE.MathUtils.clamp(Math.hypot(dx, dz) * 0.28 + 0.36, 0.42, 0.78);
    this.yarnVel.set(dx / flightTime, 2.25, dz / flightTime);
    this.yarnActive = true;
    this.yarnGroup.visible = true;
    this.audio.playYarnBounce(0.75);

    if (this.catState === 'chain_hearth' && this.hearthMinStay <= 0) {
      this.enterState('trot_chase');
    }
  }

  setToyMode(mode: CatToyMode): void {
    if (this.toyMode === mode) return;
    this.toyMode = mode;
    this.audio.playLaserClick();
    this.laserBtnEl.classList.toggle('active', mode === 'laser');
    this.yarnBtnEl.classList.toggle('active', mode === 'yarn');
    requestAnimationFrame(() => uiMotion.syncScope(this.hudEl, false));

    if (mode === 'yarn') {
      this.laserGroup.visible = false;
      this.laserPointLight.intensity = 0;
      this.yarnGroup.visible = true;
      if (!this.yarnActive) {
        this.yarnPos.set(-0.36, 0.38, -1.55);
        this.yarnVel.set(0.35, 1.4, -0.25);
        this.yarnActive = true;
      }
      this.showSubtitle('复古圣诞毛线球滚出地毯，小橘猫瞬间亮起眼睛', 2.8);
    } else {
      this.yarnGroup.visible = false;
      this.yarnActive = false;
      this.laserGroup.visible = this.active && this.laserVisible;
      this.showSubtitle('暖红光点再度亮起，左键闪点可引诱飞扑', 2.6);
    }
  }

  private showChainLocationHint(chainId: CatChainId): void {
    this.audio.playSparkleChime();
    let pos: THREE.Vector3;
    let tip: string;
    if (chainId === 'cookie') {
      pos = this.COOKIE_STAND_POS;
      tip = '🍪 指引：把红点或毛线球引到【茶几右侧姜饼盘】附近，看看橘座偷吃会被谁抓包！';
    } else if (chainId === 'train') {
      pos = this.TRAIN_WATCH_SPOT;
      tip = '🚂 指引：把红点引到【左后方圣诞树小火车轨道】边沿，等小火车掠过会有爆笑惊喜！';
    } else {
      pos = this.HEARTH_SPOT;
      tip = '🔥 指引：把红点停在【壁炉暖火正前方的波斯地毯】上烤一会儿火试试！';
    }
    this.hintRingGroup.position.set(pos.x, pos.y + 0.008, pos.z);
    this.hintRingGroup.visible = true;
    this.hintRingTimer = 5.0;
    this.callbacks.onToast?.(tip);
  }

  private setCatStatus(label: string, mood: 'calm' | 'alert' | 'warm' | 'shock' = 'calm'): void {
    if (this.currentStatusText !== label) {
      this.currentStatusText = label;
      this.statusTextEl.textContent = label;
    }
    if (this.statusPillEl.dataset.mood !== mood) {
      this.statusPillEl.dataset.mood = mood;
    }
  }

  private showSubtitle(text: string, duration = 3.2): void {
    this.subtitleTextEl.textContent = text;
    this.subtitleTimer = duration;
    this.subtitleVisible = true;
    this.subtitleEl.classList.add('visible');
  }

  private hideSubtitle(): void {
    this.subtitleTimer = 0;
    this.subtitleVisible = false;
    this.subtitleEl.classList.remove('visible');
  }

  private showOccasionalPlaySubtitle(): void {
    const quips = getSurpriseConfig().catQuips;
    const extras = [
      '小橘猫压低身子猛扑出去，红点却又悄无声息溜走了',
      '毛茸茸的爪垫轻点波斯地毯，偏不信按不住这枚小红点',
    ];
    const pool = quips.length > 0 && quips[0] ? [quips[0], ...extras] : extras;
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this.lastSubtitleIndex && pool.length > 1) {
      idx = (idx + 1) % pool.length;
    }
    this.lastSubtitleIndex = idx;
    this.showSubtitle(pool[idx], 2.9);
  }

  private spawnCatBurst(origin: THREE.Vector3, count: number, colorHex: string, speed = 1.2): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.burstStarGeo, mat);
      mesh.position.copy(origin);
      const baseScale = 0.65 + Math.random() * 0.9;
      mesh.scale.setScalar(baseScale);
      this.fxRoot.add(mesh);

      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.55 + Math.random() * 0.85);
      this.burstParticles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 0.75 + Math.random() * 1.15, Math.sin(ang) * spd),
        age: 0,
        maxAge: 0.58 + Math.random() * 0.36,
        baseScale,
      });
    }
  }

  private enterState(next: CatAnimState): void {
    this.catState = next;
    this.stateTimer = 0;

    if (next === 'leap_down') {
      const rig = this.toys.getCatRig();
      this.catPos.copy(rig.homePosition);
      this.catYaw = rig.homeRotationY;
      this.leapStart.copy(rig.homePosition);
      this.leapEnd.set(-1.58, 0.016, -0.34);
      this.leapDuration = 0.6;
      this.leapPeakHeight = 0.36;
      this.leapTargetYaw = Math.atan2(
        this.leapEnd.x - this.leapStart.x,
        this.leapEnd.z - this.leapStart.z
      );
      this.audio.playCatPounce(true);
      this.setCatEmote('none');
      this.setCatStatus('跃下沙发', 'alert');
    } else if (next === 'leap_home') {
      const rig = this.toys.getCatRig();
      this.leapStart.copy(this.catPos);
      this.leapEnd.copy(rig.homePosition);
      this.leapDuration = 0.65;
      this.leapPeakHeight = Math.max(0.46, Math.hypot(this.leapEnd.x - this.leapStart.x, this.leapEnd.z - this.leapStart.z) * 0.22);
      this.leapTargetYaw = rig.homeRotationY;
      this.audio.playCatPounce(true);
      this.setCatEmote('none');
      this.setCatStatus('跳回毛毯', 'calm');
    } else if (next === 'idle_watch') {
      this.setCatEmote('none');
      this.setCatStatus(this.toyMode === 'yarn' ? '盯紧毛线球' : '竖耳盯梢', 'calm');
    } else if (next === 'trot_chase') {
      this.setCatEmote('none');
      this.setCatStatus(this.toyMode === 'yarn' ? '追逐毛线球' : '碎步追逐', 'calm');
    } else if (next === 'stalk_wiggle') {
      // Adorable low crouch butt-wiggle before pouncing!
      this.audio.playCatPounce(false);
      this.setCatEmote('alert');
      this.setCatStatus('摇臀蓄力中', 'alert');
    } else if (next === 'pounce') {
      const groundTarget = this.getEffectiveGroundTarget(this.tmpVecA);
      const dx = groundTarget.x - this.catPos.x;
      const dz = groundTarget.z - this.catPos.z;
      const rawDist = Math.hypot(dx, dz);
      const jumpDist = Math.min(rawDist, 1.15);
      const dirX = rawDist > 1e-4 ? dx / rawDist : Math.sin(this.catYaw);
      const dirZ = rawDist > 1e-4 ? dz / rawDist : Math.cos(this.catYaw);

      this.leapStart.copy(this.catPos);
      this.clampToWalkable(
        this.catPos.x + dirX * jumpDist,
        this.catPos.z + dirZ * jumpDist,
        this.leapEnd
      );
      this.leapDuration = 0.46;
      this.leapPeakHeight = 0.24 + Math.min(0.18, jumpDist * 0.14);
      this.leapTargetYaw = Math.atan2(dirX, dirZ);
      this.pounceCount++;
      this.audio.playCatPounce(true);
      this.setCatEmote('none');
      this.setCatStatus('凌空飞扑', 'alert');
    } else if (next === 'playful_roll') {
      this.audio.playCatPurr();
      this.setCatEmote('none');
      this.setCatStatus('翻肚撒娇', 'warm');
      const wp = this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.25, this.catPos.z);
      this.toys.spawnCatHeartsAtWorld(wp, 6);
    } else if (next === 'chain_cookie') {
      this.cookieStageFlags = { nibbled: false, whistleFired: false, backhopped: false };
      this.cookieCooldown = 9.0;
      this.leapStart.copy(this.catPos);
      this.leapEnd.copy(this.COOKIE_STAND_POS);
      this.setCatEmote('none');
      this.setCatStatus('凑近姜饼盘', 'alert');
    } else if (next === 'chain_train') {
      this.trainCooldown = 9.0;
      this.audio.playCatStartledMeow();
      this.setCatEmote('shock');
      this.setCatStatus('炸毛变海胆', 'shock');
      const burstOrigin = this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.28, this.catPos.z);
      this.spawnCatBurst(burstOrigin, 18, '#ffd46a', 1.45);
      this.callbacks.spawnSparkleBurst(burstOrigin, 18);
      const cfg = getSurpriseConfig();
      this.showSubtitle(
        cfg.catQuips[2] || '小火车鸣笛掠过，小橘猫瞬间炸成了一颗毛绒海胆',
        3.6
      );
      this.recordChainUnlock('train');
    } else if (next === 'chain_hearth') {
      this.hearthCooldown = 8.5;
      this.hearthHeartAccum = 0;
      this.hearthMinStay = 2.6;
      this.audio.playCatDeepPurr();
      this.setCatEmote('none');
      this.setCatStatus('炉火烤成猫饼', 'warm');
      const wp = this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.24, this.catPos.z);
      this.toys.spawnCatHeartsAtWorld(wp, 10);
      const cfg = getSurpriseConfig();
      this.showSubtitle(
        cfg.catQuips[3] || '守着壁炉暖火，小橘猫幸福地融化成了一张呼噜猫饼',
        3.8
      );
      this.recordChainUnlock('hearth');
    }
  }

  private recordChainUnlock(chain: CatChainId): void {
    const isNew = !this.unlockedChains.has(chain);
    if (isNew) {
      this.unlockedChains.add(chain);
    }
    this.syncChainHud();

    if (isNew) {
      const btn = this.chainBtns[chain];
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0) {
        uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 7);
      }
    }

    const newlyCompletedAll =
      this.unlockedChains.size >= 3 && !this.allChainsRewarded;
    if (newlyCompletedAll) {
      this.allChainsRewarded = true;
      this.rewardBannerEl.classList.add('visible');
      requestAnimationFrame(() => {
        const rect = this.rewardBannerEl.getBoundingClientRect();
        if (rect.width > 0) {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          uiMotion.spawnSparkBurst(cx - rect.width * 0.25, cy, 'gold', 8);
          uiMotion.spawnSparkBurst(cx + rect.width * 0.25, cy, 'crimson', 8);
        }
      });
    }

    if (isNew || newlyCompletedAll) {
      this.callbacks.onChainReaction?.(chain, this.unlockedChains.size, newlyCompletedAll);
    }
  }

  /** 一键重置游玩进度：清空逗猫三连彩蛋解锁状态与领奖横幅 */
  resetProgressForGifting(): void {
    this.unlockedChains.clear();
    this.allChainsRewarded = false;
    this.rewardBannerEl.classList.remove('visible');
    this.syncChainHud();
  }

  private syncChainHud(): void {
    const count = this.unlockedChains.size;
    this.progressChipEl.textContent = `${count}/3`;
    this.progressChipEl.classList.toggle('complete', count >= 3);
    (Object.keys(this.chainBtns) as CatChainId[]).forEach((id) => {
      const done = this.unlockedChains.has(id);
      const btn = this.chainBtns[id];
      btn.classList.toggle('done', done);
      const mark = btn.querySelector('.cp-chain-mark');
      if (mark) mark.textContent = done ? '✦' : '◇';
    });
  }

  start(): boolean {
    if (this.active) return true;
    this.active = true;
    this.fxRoot.visible = true;
    this.toys.setCatPlayControlled(true);
    this.callbacks.onDiscoverEgg?.('cat');

    this.laserVisible = true;
    this.laserOnTable = false;
    this.laserWorldPos.set(-0.35, 0.016, -1.65);
    this.laserSmoothPos.copy(this.laserWorldPos);
    this.lastTrailPos.copy(this.laserSmoothPos);
    this.laserGroup.visible = this.toyMode === 'laser';
    this.yarnGroup.visible = this.toyMode === 'yarn' && this.yarnActive;

    this.domElement.classList.add('cp-laser-cursor');
    this.hudEl.classList.add('visible');
    this.syncChainHud();
    requestAnimationFrame(() => uiMotion.syncScope(this.hudEl, true));
    if (this.allChainsRewarded) {
      this.rewardBannerEl.classList.add('visible');
    }

    this.pawStepAccum = 0;
    this.lastPawCatPos.copy(this.catPos);
    this.enterState('leap_down');
    this.showSubtitle('小橘猫从格纹毛毯一跃而下，竖起耳朵盯紧了你的红光点', 3.0);
    this.callbacks.onStateChange?.(true);
    return true;
  }

  stop(immediate = false): boolean {
    if (!this.active && this.catState === 'sleeping') return false;
    const wasActive = this.active;
    this.active = false;
    this.laserVisible = false;
    this.laserGroup.visible = false;
    this.laserPointLight.intensity = 0;
    this.yarnGroup.visible = false;
    this.yarnActive = false;
    this.hintRingGroup.visible = false;
    this.hintRingTimer = 0;
    this.setCatEmote('none');
    this.purrRippleGroup.visible = false;

    this.domElement.classList.remove('cp-laser-cursor');
    this.hudEl.classList.remove('visible');
    this.hideSubtitle();
    this.clearLaserTrail();
    this.clearPawPrints();

    if (immediate) {
      this.catState = 'sleeping';
      this.fxRoot.visible = false;
      this.toys.setCatPlayControlled(false);
    } else if (this.catState !== 'sleeping') {
      this.enterState('leap_home');
    }

    if (wasActive) {
      this.callbacks.onStateChange?.(false);
    }
    return wasActive;
  }

  toggle(): boolean {
    if (this.active) {
      this.stop(false);
      return false;
    }
    return this.start();
  }

  isActive(): boolean {
    return this.active;
  }

  private clearLaserTrail(): void {
    for (let i = this.laserTrail.length - 1; i >= 0; i--) {
      const dot = this.laserTrail[i];
      this.fxRoot.remove(dot.mesh);
      (dot.mesh.material as THREE.Material).dispose();
    }
    this.laserTrail.length = 0;
  }

  update(dt: number, elapsed: number): void {
    if (!this.active && this.catState === 'sleeping' && this.burstParticles.length === 0) {
      return;
    }

    const safeDt = Math.min(dt, 0.05);
    this.stateTimer += safeDt;
    if (this.cookieCooldown > 0) this.cookieCooldown = Math.max(0, this.cookieCooldown - safeDt);
    if (this.trainCooldown > 0) this.trainCooldown = Math.max(0, this.trainCooldown - safeDt);
    if (this.hearthCooldown > 0) this.hearthCooldown = Math.max(0, this.hearthCooldown - safeDt);
    if (this.randomSubtitleCooldown > 0) {
      this.randomSubtitleCooldown = Math.max(0, this.randomSubtitleCooldown - safeDt);
    }

    // 1. Update laser dot, soft light, pulse ring & subtle trail
    if (this.active && this.toyMode === 'laser' && this.laserVisible) {
      this.laserGroup.visible = true;
      this.laserSmoothPos.lerp(this.laserWorldPos, 1 - Math.exp(-safeDt * 24));
      this.laserGroup.position.copy(this.laserSmoothPos);

      const jitter = 1 + Math.sin(elapsed * 26) * 0.08;
      this.laserCoreMesh.scale.setScalar(jitter);
      const ringScale = 0.92 + Math.sin(elapsed * 8.5) * 0.14;
      this.laserRingMesh.scale.setScalar(ringScale);
      this.laserPointLight.position.set(
        this.laserSmoothPos.x,
        this.laserSmoothPos.y + 0.11,
        this.laserSmoothPos.z
      );
      this.laserPointLight.intensity = 0.52 + Math.sin(elapsed * 14) * 0.08;

      if (this.laserPulseTimer > 0) {
        this.laserPulseTimer = Math.max(0, this.laserPulseTimer - safeDt);
        const u = 1 - this.laserPulseTimer / 0.45;
        this.laserPulseRing.scale.setScalar(1 + u * 3.8);
        (this.laserPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.78;
      } else {
        (this.laserPulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // Drop delicate ruby dust trail dots while moving
      const moved = this.laserSmoothPos.distanceTo(this.lastTrailPos);
      this.laserTrailAccum += moved;
      if (this.laserTrailAccum > 0.095) {
        this.laserTrailAccum = 0;
        this.lastTrailPos.copy(this.laserSmoothPos);
        const tMat = new THREE.MeshBasicMaterial({
          color: '#ff5240',
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const dot = new THREE.Mesh(this.trailGeo, tMat);
        dot.rotation.x = -Math.PI / 2;
        dot.position.set(this.laserSmoothPos.x, this.laserSmoothPos.y + 0.005, this.laserSmoothPos.z);
        this.fxRoot.add(dot);
        this.laserTrail.push({ mesh: dot, age: 0, maxAge: 0.34 });
        if (this.laserTrail.length > 16) {
          const old = this.laserTrail.shift()!;
          this.fxRoot.remove(old.mesh);
          (old.mesh.material as THREE.Material).dispose();
        }
      }
    } else {
      this.laserGroup.visible = false;
      this.laserPointLight.intensity = 0;
    }

    for (let i = this.laserTrail.length - 1; i >= 0; i--) {
      const d = this.laserTrail[i];
      d.age += safeDt;
      if (d.age >= d.maxAge) {
        this.fxRoot.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.laserTrail.splice(i, 1);
        continue;
      }
      const u = d.age / d.maxAge;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.45;
      d.mesh.scale.setScalar(1 - u * 0.55);
    }

    // 2. Update 1956 woven yarn ball physics
    if (this.active && this.toyMode === 'yarn' && this.yarnActive) {
      this.updateYarnPhysics(safeDt);
    }

    // 3. Update optional location hint ring
    if (this.hintRingTimer > 0) {
      this.hintRingTimer = Math.max(0, this.hintRingTimer - safeDt);
      const env = Math.min(1, this.hintRingTimer / 0.65);
      const pulse = 0.62 + 0.38 * Math.sin(elapsed * 5.2);
      this.hintRingMat.opacity = 0.65 * env * pulse;
      this.hintOuterMat.opacity = 0.35 * env * (1 - pulse * 0.35);
      this.hintRingGroup.rotation.y = elapsed * 0.65;
      const sc = 1 + Math.sin(elapsed * 3.4) * 0.08;
      this.hintRingGroup.scale.setScalar(sc);
      if (this.hintRingTimer <= 0) {
        this.hintRingGroup.visible = false;
      }
    }

    // 4. Update orange cat state machine + Squash & Stretch rig animation
    this.updateCatStateMachine(safeDt, elapsed);

    // 5. Update burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        this.fxRoot.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.burstParticles.splice(i, 1);
        continue;
      }
      const u = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.vel, safeDt);
      p.vel.y -= safeDt * 3.4;
      p.mesh.rotation.x += safeDt * 7;
      p.mesh.rotation.y += safeDt * 6;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * (1 - u)));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.95;
    }

    // 6. Update 3D diegetic cat mood symbols, floor purr ripples & delicate paw prints
    this.updateCatEmoteAndPawPrints(safeDt, elapsed);

    // 7. Update subtle borderless 1956 cinema subtitle (STRICT CSS class control — NEVER inline opacity!)
    if (this.subtitleVisible) {
      this.subtitleTimer -= safeDt;
      if (this.subtitleTimer <= 0) {
        this.hideSubtitle();
      }
    }
  }

  private updateCatEmoteAndPawPrints(dt: number, elapsed: number): void {
    // Update 3D mood icon floating smoothly above cat head & gently facing camera
    if (this.emoteKind !== 'none') {
      this.emoteAge += dt;
      const pop =
        this.emoteAge < 0.22
          ? THREE.MathUtils.lerp(0.25, 1.12, this.emoteAge / 0.22)
          : this.emoteAge < 0.34
            ? THREE.MathUtils.lerp(1.12, 1.0, (this.emoteAge - 0.22) / 0.12)
            : 1.0;

      const bob = Math.sin(elapsed * 5.2) * 0.018;
      const headOffsetY =
        this.catState === 'chain_train' && this.stateTimer < 1.08
          ? 0.42 + Math.pow(Math.sin((this.stateTimer / 1.08) * Math.PI), 0.72) * 0.56
          : this.catState === 'chain_cookie' && this.stateTimer >= 0.42 && this.stateTimer < 1.35
            ? 0.54
            : 0.43;

      this.emoteRoot.position.set(this.catPos.x, this.catPos.y + headOffsetY + bob, this.catPos.z);
      this.emoteRoot.quaternion.copy(this.camera.quaternion);
      this.emoteRoot.scale.setScalar(pop);

      if (this.emoteKind === 'alert') {
        this.emoteMeshes.alert.rotation.z = Math.sin(elapsed * 26) * 0.14;
      } else if (this.emoteKind === 'music') {
        this.emoteMeshes.music.rotation.z = Math.sin(elapsed * 7.5) * 0.12;
        this.emoteMeshes.music.position.y = Math.sin(elapsed * 10) * 0.015;
      } else if (this.emoteKind === 'alarm') {
        const pulse = 1 + Math.sin(elapsed * 28) * 0.12;
        this.emoteMeshes.alarm.scale.setScalar(pulse);
      } else if (this.emoteKind === 'sweat') {
        const dropCycle = (this.emoteAge % 1.35) / 1.35;
        this.sweatDropGroup.position.set(0.08, 0.07 - dropCycle * 0.11, 0);
        this.sweatDropMat.opacity =
          dropCycle < 0.18
            ? (dropCycle / 0.18) * 0.85
            : (1 - (dropCycle - 0.18) / 0.82) * 0.85;
      } else if (this.emoteKind === 'shock') {
        this.emoteMeshes.shock.rotation.z = Math.sin(elapsed * 42) * 0.2;
        this.emoteMeshes.shock.scale.setScalar(1 + Math.sin(elapsed * 30) * 0.14);
      }
    }

    // Update cozy warm-gold floor purr ripples while melted by the fireplace
    if (this.catState === 'chain_hearth') {
      this.purrRippleGroup.visible = true;
      this.purrRippleGroup.position.set(this.catPos.x, this.catPos.y + 0.004, this.catPos.z);
      this.purrPhase = (this.purrPhase + dt * 0.62) % 1;
      const pA = this.purrPhase;
      const pB = (this.purrPhase + 0.5) % 1;
      const scA = 0.72 + pA * 2.15;
      const scB = 0.72 + pB * 2.15;
      this.purrRingA.scale.setScalar(scA);
      this.purrRingB.scale.setScalar(scB);
      this.purrRingMatA.opacity = Math.sin(pA * Math.PI) * 0.34;
      this.purrRingMatB.opacity = Math.sin(pB * Math.PI) * 0.34;
    } else {
      this.purrRippleGroup.visible = false;
    }

    // Fade existing delicate floor paw prints
    for (let i = this.pawPrints.length - 1; i >= 0; i--) {
      const p = this.pawPrints[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.fxRoot.remove(p.group);
        p.mat.dispose();
        this.pawPrints.splice(i, 1);
        continue;
      }
      const u = p.age / p.maxAge;
      p.mat.opacity = Math.pow(1 - u, 1.5) * 0.32;
    }
  }

  private updateYarnPhysics(dt: number): void {
    const r = 0.068;
    const prevX = this.yarnPos.x;
    const prevZ = this.yarnPos.z;

    this.yarnVel.y -= 8.4 * dt;
    this.yarnPos.addScaledVector(this.yarnVel, dt);

    const floorY = this.getFloorY(this.yarnPos.x, this.yarnPos.z) + r;
    if (this.yarnPos.y < floorY) {
      this.yarnPos.y = floorY;
      if (this.yarnVel.y < -0.55) {
        this.audio.playYarnBounce(Math.min(1, Math.abs(this.yarnVel.y) / 3.4));
        this.yarnVel.y = -this.yarnVel.y * 0.54;
      } else {
        this.yarnVel.y = 0;
      }
      // Carpet/wood rolling friction
      const drag = Math.exp(-dt * 2.45);
      this.yarnVel.x *= drag;
      this.yarnVel.z *= drag;
    }

    // Bounce cleanly off room boundaries & furniture keepouts
    const clamped = this.clampToWalkable(this.yarnPos.x, this.yarnPos.z, this.tmpVecC);
    const pushX = clamped.x - this.yarnPos.x;
    const pushZ = clamped.z - this.yarnPos.z;
    const pushLen = Math.hypot(pushX, pushZ);
    if (pushLen > 0.002) {
      const nx = pushX / pushLen;
      const nz = pushZ / pushLen;
      this.yarnPos.x = clamped.x;
      this.yarnPos.z = clamped.z;
      const vn = this.yarnVel.x * nx + this.yarnVel.z * nz;
      if (vn < 0) {
        this.yarnVel.x -= 1.65 * vn * nx;
        this.yarnVel.z -= 1.65 * vn * nz;
        if (Math.abs(vn) > 0.35) {
          this.audio.playYarnBounce(Math.min(0.85, Math.abs(vn) * 0.4));
        }
      }
    }

    // True rolling rotation proportional to floor displacement
    const dx = this.yarnPos.x - prevX;
    const dz = this.yarnPos.z - prevZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) {
      this.yarnSpinAxis.set(dz / dist, 0, -dx / dist).normalize();
      this.yarnSpinGroup.rotateOnWorldAxis(this.yarnSpinAxis, dist / r);
    }

    this.yarnGroup.position.copy(this.yarnPos);
  }

  private updateCatStateMachine(dt: number, elapsed: number): void {
    const rig = this.toys.getCatRig();
    const catGroup = rig.group;
    const bodyNode = rig.bodyNode;

    // Default squash/stretch & expressive offsets computed per-state
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let pitchX = 0;
    let rollZ = 0;
    let yawOffset = 0;
    let extraY = 0;

    if (this.catState === 'leap_down') {
      const u = THREE.MathUtils.clamp(this.stateTimer / this.leapDuration, 0, 1);
      const ease = u * u * (3 - 2 * u);
      this.catPos.lerpVectors(this.leapStart, this.leapEnd, ease);
      const arc = Math.sin(u * Math.PI);
      this.catPos.y += arc * this.leapPeakHeight;
      this.catYaw = this.lerpAngle(this.catYaw, this.leapTargetYaw, Math.min(1, dt * 12));
      scaleY = 1 + arc * 0.16 - (u > 0.85 ? (1 - u) * 0.5 : 0);
      scaleZ = 1 + arc * 0.18;
      pitchX = (0.5 - u) * 0.55;

      if (u >= 1) {
        this.catPos.copy(this.leapEnd);
        this.lastPawCatPos.copy(this.catPos);
        this.spawnPawPrint(this.catPos.x, this.catPos.y, this.catPos.z, this.catYaw, -0.055);
        this.spawnPawPrint(this.catPos.x, this.catPos.y, this.catPos.z, this.catYaw, 0.055);
        this.spawnCatBurst(
          this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.08, this.catPos.z),
          8,
          '#ffe09c',
          0.75
        );
        this.enterState('idle_watch');
      }
    } else if (this.catState === 'leap_home') {
      const u = THREE.MathUtils.clamp(this.stateTimer / this.leapDuration, 0, 1);
      const ease = u * u * (3 - 2 * u);
      this.catPos.lerpVectors(this.leapStart, this.leapEnd, ease);
      const arc = Math.sin(u * Math.PI);
      this.catPos.y += arc * this.leapPeakHeight;
      this.catYaw = this.lerpAngle(this.catYaw, this.leapTargetYaw, Math.min(1, dt * 10));
      scaleY = 1 + arc * 0.15;
      scaleZ = 1 + arc * 0.16;
      pitchX = (0.5 - u) * 0.45;

      if (u >= 1) {
        this.catPos.copy(this.leapEnd);
        this.catYaw = this.leapTargetYaw;
        this.catState = 'sleeping';
        this.fxRoot.visible = false;
        this.toys.setCatPlayControlled(false);
        return;
      }
    } else if (this.catState === 'idle_watch') {
      const goal = this.getEffectiveGroundTarget(this.tmpVecA);
      const lookPos = this.toyMode === 'laser' ? this.laserSmoothPos : this.yarnPos;
      const dxLook = lookPos.x - this.catPos.x;
      const dzLook = lookPos.z - this.catPos.z;
      const desiredYaw = Math.atan2(dxLook, dzLook);
      this.catYaw = this.lerpAngle(this.catYaw, desiredYaw, Math.min(1, dt * 10));

      const distGoal = Math.hypot(goal.x - this.catPos.x, goal.z - this.catPos.z);
      const breath = Math.sin(elapsed * 3.1) * 0.03;
      scaleY = 1 + breath;
      scaleX = 1 - breath * 0.4;
      // Tilt head/body slightly up if watching laser dot on coffee table
      pitchX = this.laserOnTable && this.toyMode === 'laser' ? -0.22 : Math.sin(elapsed * 2.2) * 0.04;
      rollZ = Math.sin(elapsed * 1.9) * 0.05;

      this.checkChainTriggers(dt);

      if (this.catState === 'idle_watch') {
        if (distGoal > 0.42) {
          this.enterState('trot_chase');
        } else if (this.stateTimer > 1.35 && distGoal > 0.18) {
          this.enterState('stalk_wiggle');
        } else if (this.stateTimer > 3.2 && this.pounceCount >= 2 && Math.random() < 0.025) {
          this.enterState('playful_roll');
        }
      }
    } else if (this.catState === 'trot_chase') {
      const goal = this.getEffectiveGroundTarget(this.tmpVecA);
      const steer = this.computeSteerTarget(this.catPos, goal, this.tmpVecB);
      const dx = steer.x - this.catPos.x;
      const dz = steer.z - this.catPos.z;
      const dist = Math.hypot(dx, dz);
      const goalDist = Math.hypot(goal.x - this.catPos.x, goal.z - this.catPos.z);

      if (dist > 0.03) {
        const desiredYaw = Math.atan2(dx, dz);
        this.catYaw = this.lerpAngle(this.catYaw, desiredYaw, Math.min(1, dt * 12));
        const speed = THREE.MathUtils.clamp(1.25 + goalDist * 0.72, 1.35, 2.55);
        const step = Math.min(dist, speed * dt);
        const nx = this.catPos.x + (dx / dist) * step;
        const nz = this.catPos.z + (dz / dist) * step;
        this.clampToWalkable(nx, nz, this.catPos);

        const movedDist = Math.hypot(
          this.catPos.x - this.lastPawCatPos.x,
          this.catPos.z - this.lastPawCatPos.z
        );
        this.pawStepAccum += movedDist;
        this.lastPawCatPos.copy(this.catPos);
        if (this.pawStepAccum >= 0.25) {
          this.pawStepAccum = 0;
          this.pawSideSign *= -1;
          this.spawnPawPrint(
            this.catPos.x,
            this.catPos.y,
            this.catPos.z,
            this.catYaw,
            this.pawSideSign * 0.052
          );
        }

        this.stridePhase += dt * (11.5 + speed * 3.2);
        const hop = Math.abs(Math.sin(this.stridePhase));
        extraY = hop * 0.055;
        scaleY = 0.94 + hop * 0.14;
        scaleZ = 1.04 + hop * 0.08;
        scaleX = 1.03 - hop * 0.06;
        rollZ = Math.sin(this.stridePhase) * 0.12;
        pitchX = Math.cos(this.stridePhase) * 0.09;
      }

      this.checkChainTriggers(dt);

      if (this.catState === 'trot_chase') {
        if (goalDist < 0.32) {
          // Close enough: either bat yarn ball immediately or settle to watch!
          if (this.toyMode === 'yarn' && this.yarnActive) {
            this.batYarnBall();
            this.enterState('idle_watch');
          } else {
            this.enterState('idle_watch');
          }
        } else if (goalDist > 0.55 && goalDist < 1.08 && this.stateTimer > 0.85) {
          this.enterState('stalk_wiggle');
        }
      }
    } else if (this.catState === 'stalk_wiggle') {
      const dur = 0.44;
      const goal = this.getEffectiveGroundTarget(this.tmpVecA);
      const desiredYaw = Math.atan2(goal.x - this.catPos.x, goal.z - this.catPos.z);
      this.catYaw = this.lerpAngle(this.catYaw, desiredYaw, Math.min(1, dt * 14));

      const w = Math.sin(this.stateTimer * 34);
      scaleX = 1.12;
      scaleY = 0.78;
      scaleZ = 1.16;
      yawOffset = w * 0.15;
      rollZ = w * 0.14;
      pitchX = 0.12;

      if (this.stateTimer >= dur) {
        this.enterState('pounce');
      }
    } else if (this.catState === 'pounce') {
      const u = THREE.MathUtils.clamp(this.stateTimer / this.leapDuration, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.1);
      this.catPos.lerpVectors(this.leapStart, this.leapEnd, ease);
      const arc = Math.sin(u * Math.PI);
      extraY = arc * this.leapPeakHeight;
      this.catYaw = this.lerpAngle(this.catYaw, this.leapTargetYaw, Math.min(1, dt * 14));

      if (u < 0.82) {
        scaleY = 1 + arc * 0.18;
        scaleZ = 1 + arc * 0.24;
        scaleX = 1 - arc * 0.1;
        pitchX = (0.42 - u) * 0.65;
      } else {
        // Juicy landing squash
        const sq = Math.sin(((u - 0.82) / 0.18) * Math.PI);
        scaleY = 1 - sq * 0.22;
        scaleX = 1 + sq * 0.18;
        scaleZ = 1 + sq * 0.14;
      }

      if (u >= 1) {
        this.catPos.copy(this.leapEnd);
        this.lastPawCatPos.copy(this.catPos);
        this.spawnPawPrint(this.catPos.x, this.catPos.y, this.catPos.z, this.catYaw, -0.055);
        this.spawnPawPrint(this.catPos.x, this.catPos.y, this.catPos.z, this.catYaw, 0.055);
        const burstOrigin = this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.08, this.catPos.z);
        this.spawnCatBurst(burstOrigin, 7, '#ffcf86', 0.82);

        if (this.toyMode === 'yarn' && this.yarnActive) {
          const dYarn = Math.hypot(this.yarnPos.x - this.catPos.x, this.yarnPos.z - this.catPos.z);
          if (dYarn < 0.48) {
            this.batYarnBall();
          }
        } else if (this.randomSubtitleCooldown <= 0 && !this.subtitleVisible) {
          this.showOccasionalPlaySubtitle();
          this.randomSubtitleCooldown = 11.0;
        }
        this.enterState('idle_watch');
      }
    } else if (this.catState === 'playful_roll') {
      const dur = 0.96;
      const u = THREE.MathUtils.clamp(this.stateTimer / dur, 0, 1);
      const env = Math.sin(u * Math.PI);
      rollZ = Math.sin(u * Math.PI * 2) * 1.15 * env;
      scaleY = 1 - env * 0.18;
      scaleX = 1 + env * 0.15;
      extraY = env * 0.04;
      if (u >= 1) {
        this.enterState('idle_watch');
      }
    } else if (this.catState === 'chain_cookie') {
      // Phase A (0..0.42s): dart smoothly to cookie-edge stand spot (1.07, 0.016, -0.31)
      // Phase B (0.42..1.35s): stand up tall & stretch eagerly toward gingerbread plate + nibble crumbs!
      // Phase C (1.35..1.95s): Nutcracker turns + blows silver pea-whistle -> cat leaps backward guilty!
      // Phase D (1.95..3.9s): sit innocently looking around & licking paw ("I saw nothing!")
      const t = this.stateTimer;
      const facePlateYaw = Math.atan2(
        this.PLATE_POS.x - this.COOKIE_STAND_POS.x,
        this.PLATE_POS.z - this.COOKIE_STAND_POS.z
      );

      if (t < 0.42) {
        const u = t / 0.42;
        this.catPos.lerpVectors(this.leapStart, this.COOKIE_STAND_POS, u * u * (3 - 2 * u));
        this.catYaw = this.lerpAngle(this.catYaw, facePlateYaw, Math.min(1, dt * 15));
        extraY = Math.sin(u * Math.PI) * 0.07;
      } else if (t < 1.35) {
        this.catPos.copy(this.COOKIE_STAND_POS);
        this.catYaw = this.lerpAngle(this.catYaw, facePlateYaw, Math.min(1, dt * 14));
        const stretch = THREE.MathUtils.smoothstep(t, 0.42, 0.72);
        const nibbleBob = Math.sin((t - 0.55) * 20) * 0.04;
        extraY = stretch * 0.19 + Math.max(0, nibbleBob);
        scaleY = 1 + stretch * 0.24;
        scaleZ = 1 + stretch * 0.2;
        scaleX = 1 - stretch * 0.08;
        pitchX = -stretch * 0.34 + nibbleBob * 1.4;

        if (!this.cookieStageFlags.nibbled && t >= 0.68) {
          this.cookieStageFlags.nibbled = true;
          this.toys.spawnCatCookieNibble();
          this.setCatEmote('music');
          this.setCatStatus('偷啃姜饼中', 'warm');
          const cfg = getSurpriseConfig();
          this.showSubtitle(
            cfg.catQuips[1] || '趁你不注意，小橘猫垫起脚尖偷舔了一口姜饼糖霜',
            2.3
          );
        }
        if (!this.cookieStageFlags.whistleFired && t >= 1.12) {
          this.cookieStageFlags.whistleFired = true;
          this.setCatEmote('alarm');
          this.toys.triggerNutcrackerCatchThief(this.catPos);
        }
      } else if (t < 1.98) {
        const u = THREE.MathUtils.clamp((t - 1.35) / 0.63, 0, 1);
        if (!this.cookieStageFlags.backhopped) {
          this.cookieStageFlags.backhopped = true;
          this.audio.playCatPounce(true);
          this.setCatEmote('alarm');
          this.setCatStatus('被哨声抓包！', 'shock');
          const cfg = getSurpriseConfig();
          this.showSubtitle(
            cfg.catQuips[4] || '胡桃夹子吹响捉贼警哨，小橘猫心虚后跳假装舔爪',
            3.5
          );
          this.recordChainUnlock('cookie');
        }
        const ease = 1 - Math.pow(1 - u, 2);
        this.catPos.lerpVectors(this.COOKIE_STAND_POS, this.COOKIE_RETREAT_POS, ease);
        extraY = Math.sin(u * Math.PI) * 0.34;
        scaleY = 1 + Math.sin(u * Math.PI) * 0.18;
        scaleX = 1.08;
        pitchX = -Math.sin(u * Math.PI) * 0.32;
        this.catYaw = this.lerpAngle(this.catYaw, facePlateYaw, Math.min(1, dt * 8));
      } else if (t < 3.85) {
        this.catPos.copy(this.COOKIE_RETREAT_POS);
        this.setCatEmote('sweat');
        this.setCatStatus('装无辜舔爪', 'calm');
        // Guilty innocent sitting + gentle paw-lick head nods!
        const lick = Math.sin((t - 1.98) * 9.5);
        pitchX = 0.1 + Math.max(0, lick) * 0.18;
        yawOffset = Math.sin((t - 1.98) * 2.8) * 0.24;
        scaleY = 0.96 + Math.sin(elapsed * 4) * 0.03;
      } else {
        this.enterState('idle_watch');
      }
    } else if (this.catState === 'chain_train') {
      // Phase A (0..1.08s): Dramatic cartoon sea-urchin puff jump straight into mid-air with tremble!
      // Phase B (1.08..1.52s): Landing squash + fur settling
      // Phase C (1.52..3.15s): Pretending to be dignified & grooming paw as if nothing happened
      const t = this.stateTimer;
      if (t < 1.08) {
        const u = t / 1.08;
        const arc = Math.sin(u * Math.PI);
        extraY = Math.pow(arc, 0.72) * 0.56;
        // Inflated spiky puff silhouette!
        scaleX = 1 + arc * 0.32;
        scaleY = 1 + arc * 0.26;
        scaleZ = 1 - arc * 0.12;
        rollZ = Math.sin(t * 48) * 0.18 * arc;
        yawOffset = Math.sin(t * 42) * 0.12 * arc;
        pitchX = -0.18 * arc;
      } else if (t < 1.52) {
        const u = (t - 1.08) / 0.44;
        const bounce = Math.sin(u * Math.PI);
        scaleY = 1 - bounce * 0.24;
        scaleX = 1 + bounce * 0.22;
        scaleZ = 1 + bounce * 0.14;
      } else if (t < 3.15) {
        // Dignified back-turned paw-lick recovery
        this.setCatEmote('sweat');
        this.setCatStatus('强装镇定舔爪', 'calm');
        const awayFromTree = Math.atan2(
          this.catPos.x - this.TREE_CENTER.x,
          this.catPos.z - this.TREE_CENTER.z
        );
        this.catYaw = this.lerpAngle(this.catYaw, awayFromTree, Math.min(1, dt * 8));
        const lick = Math.max(0, Math.sin((t - 1.52) * 8.5));
        pitchX = 0.12 + lick * 0.16;
        scaleY = 0.97 + Math.sin(elapsed * 3.5) * 0.025;
      } else {
        this.enterState('idle_watch');
      }
    } else if (this.catState === 'chain_hearth') {
      const t = this.stateTimer;
      if (this.hearthMinStay > 0) {
        this.hearthMinStay = Math.max(0, this.hearthMinStay - dt);
      }

      // Gently curl sideways facing the glowing fireplace
      const cozyYaw = 0.52;
      this.catYaw = this.lerpAngle(this.catYaw, cozyYaw, Math.min(1, dt * 4.5));

      // Smoothly melt into a warm flat purring pancake!
      const melt = THREE.MathUtils.smoothstep(t, 0.25, 1.55);
      const purrVib = Math.sin(elapsed * 26) * 0.014 * melt;
      const slowBreath = Math.sin(elapsed * 2.4) * 0.032 * melt;
      scaleY = THREE.MathUtils.lerp(1.0, 0.56, melt) + slowBreath;
      scaleX = THREE.MathUtils.lerp(1.0, 1.28, melt) + purrVib;
      scaleZ = THREE.MathUtils.lerp(1.0, 1.24, melt) - purrVib * 0.5;
      rollZ = melt * 0.24;

      // Continuously float cozy warm golden hearts upward!
      this.hearthHeartAccum += dt;
      if (this.hearthHeartAccum >= 0.72) {
        this.hearthHeartAccum = 0;
        const wp = this.tmpVecA.set(this.catPos.x, this.catPos.y + 0.18, this.catPos.z);
        this.toys.spawnCatHeartsAtWorld(wp, 3);
      }

      // Leave hearth pancake lazily only after minStay and user lures target noticeably away
      if (this.hearthMinStay <= 0) {
        const goal = this.getEffectiveGroundTarget(this.tmpVecA);
        const dist = Math.hypot(goal.x - this.catPos.x, goal.z - this.catPos.z);
        if (dist > 1.25 || t > 7.5) {
          this.enterState('idle_watch');
        }
      }
    }

    // Apply unified world transform to catGroup & squash-stretch to Cat_Body (keeps collar bell flush!)
    catGroup.position.set(this.catPos.x, this.catPos.y + extraY, this.catPos.z);
    catGroup.rotation.set(pitchX, this.catYaw + yawOffset, rollZ);
    if (bodyNode) {
      bodyNode.position.copy(rig.bodyBasePos);
      bodyNode.rotation.copy(rig.bodyBaseRot);
      bodyNode.scale.set(scaleX, scaleY, scaleZ);
    } else {
      catGroup.scale.set(scaleX, scaleY, scaleZ);
    }
  }

  private batYarnBall(): void {
    // Playfully swat the yarn ball across the Persian rug!
    const awayX = this.yarnPos.x - this.catPos.x;
    const awayZ = this.yarnPos.z - this.catPos.z;
    const len = Math.max(0.01, Math.hypot(awayX, awayZ));
    // Add slight playful curve
    const angle = Math.atan2(awayZ / len, awayX / len) + (Math.random() - 0.5) * 0.85;
    const spd = 2.0 + Math.random() * 1.1;
    this.yarnVel.set(Math.cos(angle) * spd, 1.55 + Math.random() * 0.5, Math.sin(angle) * spd);
    this.audio.playCatPounce(true);
    this.audio.playYarnBounce(0.9);
    const hitPos = this.tmpVecA.set(this.yarnPos.x, this.yarnPos.y + 0.04, this.yarnPos.z);
    this.spawnCatBurst(hitPos, 8, '#f5c77e', 1.1);
  }

  private checkChainTriggers(dt: number): void {
    if (!this.active) return;

    const targetPos =
      this.toyMode === 'yarn' && this.yarnActive ? this.yarnPos : this.laserSmoothPos;

    // 1. Cookie Heist + Nutcracker Whistle Chain
    if (this.cookieCooldown <= 0) {
      const targetNearPlate =
        Math.hypot(targetPos.x - this.PLATE_POS.x, targetPos.z - this.PLATE_POS.z) < 0.72 ||
        Math.hypot(targetPos.x - this.COOKIE_STAND_POS.x, targetPos.z - this.COOKIE_STAND_POS.z) < 0.56;
      const catNearPlateSide =
        Math.hypot(this.catPos.x - this.COOKIE_STAND_POS.x, this.catPos.z - this.COOKIE_STAND_POS.z) < 0.64;

      if (targetNearPlate && catNearPlateSide) {
        this.enterState('chain_cookie');
        return;
      }
    }

    // 2. Steam Train Passing Spook Chain
    if (this.trainCooldown <= 0) {
      const catDistTree = Math.hypot(
        this.catPos.x - this.TREE_CENTER.x,
        this.catPos.z - this.TREE_CENTER.z
      );
      if (catDistTree < 1.66) {
        // Make sure the miniature train is rolling when cat lingers near the track!
        this.toys.ensureTrainRunning();
        const locoPos = this.toys.getTrainLocoWorldPosition(this.tmpVecC);
        const distToLoco = Math.hypot(locoPos.x - this.catPos.x, locoPos.z - this.catPos.z);
        this.trainWaitTimer += dt;
        if (distToLoco < 1.12 || (distToLoco < 1.55 && this.trainWaitTimer > 1.25)) {
          this.trainWaitTimer = 0;
          this.toys.blowTrainWhistle();
          this.toys.releaseTrainSteam();
          this.enterState('chain_train');
          return;
        }
      } else {
        this.trainWaitTimer = Math.max(0, this.trainWaitTimer - dt * 2);
      }
    }

    // 3. Cozy Fireplace Rug Melt-into-Pancake Chain (never touches FireplaceEffect.ts!)
    if (this.hearthCooldown <= 0) {
      const catInHearthZone =
        this.catPos.x >= -0.98 &&
        this.catPos.x <= 0.98 &&
        this.catPos.z >= -2.56 &&
        this.catPos.z <= -1.56;
      const targetInHearthZone =
        targetPos.x >= -1.08 &&
        targetPos.x <= 1.08 &&
        targetPos.z >= -2.62 &&
        targetPos.z <= -1.48;

      if (catInHearthZone && targetInHearthZone) {
        this.hearthDwellTimer += dt;
        if (this.hearthDwellTimer >= 0.72) {
          this.hearthDwellTimer = 0;
          this.enterState('chain_hearth');
          return;
        }
      } else {
        this.hearthDwellTimer = Math.max(0, this.hearthDwellTimer - dt * 1.5);
      }
    }
  }

  private lerpAngle(cur: number, target: number, alpha: number): number {
    const diff = Math.atan2(Math.sin(target - cur), Math.cos(target - cur));
    return cur + diff * alpha;
  }

  dispose(): void {
    this.stop(true);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown, true);
    this.clearLaserTrail();
    this.clearPawPrints();
    for (const p of this.burstParticles) {
      this.fxRoot.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.burstParticles.length = 0;
    this.trailGeo.dispose();
    this.pawPadGeo.dispose();
    this.pawToeGeo.dispose();
    this.burstStarGeo.dispose();
    this.scene.remove(this.laserPointLight);
    this.laserPointLight.dispose();
    this.scene.remove(this.fxRoot);
    this.overlayRoot.remove();
  }
}
