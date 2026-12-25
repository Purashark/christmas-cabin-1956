import * as THREE from 'three';
import type { InteractiveMeta } from '../../types';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import { PopupStorybookRig } from './PopupStorybookRig';

export type TrainThrottle = -2 | -1 | 0 | 1 | 2 | 3;
export type TrainSmokeStyle = 'classic' | 'gold-sparkle' | 'aurora-mist';
export type TrainCameraView = 'chase' | 'cab' | 'orbit';

export interface TrainControlState {
  throttle: TrainThrottle;
  speed: number;
  headlightOn: boolean;
  smokeStyle: TrainSmokeStyle;
  cameraView: TrainCameraView;
  laps: number;
}

export interface InteriorToysCallbacks {
  bindInteractive: (obj: THREE.Object3D, meta: InteractiveMeta) => void;
  spawnSparkleBurst: (origin: THREE.Vector3, count: number) => void;
  onToast: (message: string) => void;
  onShowSantaNote: () => void;
  onDiscoverEgg?: (eggId: string) => void;
  onTrainStateChange?: (state: TrainControlState) => void;
  onOpenStorybookInspector?: () => void;
}

export interface InteriorToysHandles {
  group: THREE.Group;
  triggerTrain: () => void;
  ensureTrainRunning: () => void;
  getTrainState: () => TrainControlState;
  setTrainThrottle: (throttle: TrainThrottle, silent?: boolean) => TrainControlState;
  setTrainHeadlight: (on: boolean) => TrainControlState;
  setTrainSmokeStyle: (style: TrainSmokeStyle) => TrainControlState;
  setTrainCameraView: (view: TrainCameraView) => TrainControlState;
  blowTrainWhistle: () => void;
  ringTrainBell: () => void;
  releaseTrainSteam: () => void;
  emergencyStopTrain: () => TrainControlState;
  setTrainChugActive: (active: boolean) => void;
  getTrainCameraPose: (view?: TrainCameraView) => {
    position: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
  };
  triggerCat: () => void;
  triggerNutcracker: () => void;
  triggerStorybook: () => number;
  getStorybookRig: () => PopupStorybookRig;
  triggerCookies: () => number;
  resetCookies: (silent?: boolean) => void;
  triggerRadio: () => void;
  triggerRockingHorse: () => void;
  /** S9: Gentle musical beat pulse for steam train & rocking horse during Piano Party */
  pulseTrainPartyBoost: (isAccent: boolean) => void;
  pulseRockingHorseParty: (isAccent: boolean) => void;
  /** S6: Cat Play Controller hooks (non-destructive to idle armchair cat & original interactions) */
  setCatPlayControlled: (controlled: boolean) => void;
  getCatRig: () => {
    group: THREE.Group;
    bodyNode: THREE.Object3D | null;
    bodyBasePos: THREE.Vector3;
    bodyBaseRot: THREE.Euler;
    homePosition: THREE.Vector3;
    homeRotationY: number;
  };
  spawnCatHeartsAtWorld: (worldPos: THREE.Vector3, count: number) => void;
  triggerNutcrackerCatchThief: (targetWorldPos: THREE.Vector3) => void;
  spawnCatCookieNibble: () => void;
  getTrainLocoWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  update: (dt: number, elapsed: number, candleBlend?: number) => void;
  dispose: () => void;
}

/** Procedural warm golden heart sprite for petting the sleeping orange cat */
function createWarmHeartTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft warm golden glow behind heart
  const glow = ctx.createRadialGradient(64, 66, 6, 64, 66, 56);
  glow.addColorStop(0, 'rgba(255, 224, 130, 0.92)');
  glow.addColorStop(0.55, 'rgba(255, 168, 86, 0.35)');
  glow.addColorStop(1, 'rgba(255, 160, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp glowing warm gold heart shape
  ctx.save();
  ctx.translate(64, 70);
  ctx.scale(1.05, 1.05);
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.bezierCurveTo(-40, -4, -36, -34, -15, -34);
  ctx.bezierCurveTo(-4, -34, 0, -24, 0, -18);
  ctx.bezierCurveTo(0, -24, 4, -34, 15, -34);
  ctx.bezierCurveTo(36, -34, 40, -4, 0, 26);
  ctx.closePath();
  const fg = ctx.createLinearGradient(0, -34, 0, 26);
  fg.addColorStop(0, '#fff4bf');
  fg.addColorStop(0.5, '#ffd068');
  fg.addColorStop(1, '#ff9c4a');
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildInteriorToys(
  treeCenter: THREE.Vector3,
  textures: ProceduralTextureLibrary,
  audio: ChristmasAudioEngine,
  callbacks: InteriorToysCallbacks,
  assetLoader?: AssetLoader
): InteriorToysHandles {
  const group = new THREE.Group();
  group.name = 'interior_interactive_toys';

  const glowSprite = textures.getSoftGlowSprite();
  const smokeTex = textures.getSmokePuffTexture();
  const heartTex = createWarmHeartTexture();

  // Shared transient particle pools (train white smoke, cat warm gold hearts, cookie crumbs)
  const smokePuffs: Array<{ sprite: THREE.Sprite; vel: THREE.Vector3; age: number; maxAge: number }> = [];
  const heartSprites: Array<{
    sprite: THREE.Sprite;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
  }> = [];
  const crumbMeshes: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; age: number; maxAge: number }> = [];

  const crumbGeo = new THREE.DodecahedronGeometry(0.0085, 0);
  const crumbMat = new THREE.MeshStandardMaterial({ color: '#8f4d20', roughness: 0.85 });

  // =========================================================================
  // 1. MINIATURE STEAM CHRISTMAS TRAIN + CIRCULAR TRACK AROUND TREE
  //    Center = treeCenter (-2.42, 0, -2.76), Radius = 0.84m (8.9~13.6cm clearance from walls, hearth & bookshelf!)
  // =========================================================================
  const trackRadius = 0.84;
  const trackGroup = new THREE.Group();
  trackGroup.position.set(treeCenter.x, 0.004, treeCenter.z);

  const tieMat = new THREE.MeshStandardMaterial({ color: '#3b2113', roughness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#c4cad2', metalness: 0.9, roughness: 0.24 });

  // 48 oak crossties packed into 1 InstancedMesh!
  const tieCount = 48;
  const tieInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.012, 0.034), tieMat, tieCount);
  const tDummy = new THREE.Object3D();
  for (let i = 0; i < tieCount; i++) {
    const ang = (i / tieCount) * Math.PI * 2;
    tDummy.position.set(Math.cos(ang) * trackRadius, 0.006, Math.sin(ang) * trackRadius);
    tDummy.rotation.set(0, -ang, 0);
    tDummy.updateMatrix();
    tieInst.setMatrixAt(i, tDummy.matrix);
  }
  tieInst.instanceMatrix.needsUpdate = true;
  tieInst.receiveShadow = true;
  trackGroup.add(tieInst);

  // Twin steel circular rails matching 0.120m gauge of mini_train.glb (maxExtent = 0.96m)
  for (const rOff of [-0.060, 0.060]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(trackRadius + rOff, 0.007, 8, 72), railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.017;
    trackGroup.add(rail);
  }

  // Three articulated car carriers riding seamlessly on rail top (y = 0.020)
  const locoCarrier = new THREE.Group();
  const tenderCarrier = new THREE.Group();
  const giftCarCarrier = new THREE.Group();
  trackGroup.add(locoCarrier, tenderCarrier, giftCarCarrier);

  // Lightweight fallback locomotive if mini_train.glb is absent
  const trainFallback = new THREE.Group();
  const fbBoiler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.26, 12),
    new THREE.MeshStandardMaterial({ color: '#1b1d22', metalness: 0.7, roughness: 0.35 })
  );
  fbBoiler.rotation.x = Math.PI / 2;
  fbBoiler.position.set(0, 0.12, 0.05);
  const fbCab = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.16, 0.14),
    new THREE.MeshStandardMaterial({ color: '#8f1b22', roughness: 0.35 })
  );
  fbCab.position.set(0, 0.14, -0.1);
  trainFallback.add(fbBoiler, fbCab);
  locoCarrier.add(trainFallback);

  // Train headlamp warm glow & soft moving point light attached to locoCarrier!
  const trainLampGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffd47a',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  trainLampGlow.position.set(0, 0.172, 0.205);
  trainLampGlow.scale.set(0.16, 0.16, 1);
  const trainHeadLight = new THREE.PointLight('#ffc260', 0.64, 1.35, 2.2);
  trainHeadLight.position.set(0, 0.18, 0.28);
  locoCarrier.add(trainLampGlow, trainHeadLight);

  let smokestackNode: THREE.Object3D | null = null;
  let trainThrottle: TrainThrottle = 1; // -2..-1 reverse, 0 parked, 1 cruise, 2 express, 3 full steam
  let trainHeadlightOn = true;
  let trainSmokeStyle: TrainSmokeStyle = 'classic';
  let trainCameraView: TrainCameraView = 'chase';
  let trainAngle = 0.85; // starts visible in front-left arc of Christmas tree!
  let trainSpeed = 0.34;
  let trainPartyBoost = 0;
  let trainPartyWhistleCooldown = 0;
  let partyRockEnergy = 0;
  let partyRockPhase = 0;
  let trainLaps = 0;
  let trainLapAccum = 0;
  let trainChugActive = false;
  let trainChugAccum = 0;
  let trainClock = 0;
  let smokeSpawnAccum = 0;

  const THROTTLE_SPEED_MAP: Record<TrainThrottle, number> = {
    [-2]: -0.72,
    [-1]: -0.3,
    [0]: 0.0,
    [1]: 0.34,
    [2]: 0.78,
    [3]: 1.22,
  };

  const getTrainState = (): TrainControlState => ({
    throttle: trainThrottle,
    speed: trainSpeed,
    headlightOn: trainHeadlightOn,
    smokeStyle: trainSmokeStyle,
    cameraView: trainCameraView,
    laps: trainLaps,
  });

  const emitTrainState = () => {
    callbacks.onTrainStateChange?.(getTrainState());
  };

  // Interactive hit volume riding with the locomotive + one over the front track arc for effortless clicking!
  const trainLocoHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.36, 0.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  trainLocoHit.position.set(0, 0.18, 0);
  locoCarrier.add(trainLocoHit);

  const trainTrackHit = new THREE.Mesh(
    new THREE.TorusGeometry(trackRadius, 0.16, 8, 28),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  trainTrackHit.rotation.x = Math.PI / 2;
  trainTrackHit.position.y = 0.12;
  trackGroup.add(trainTrackHit);

  const trainStaging = new THREE.Group();
  trainStaging.visible = false;
  trackGroup.add(trainStaging);

  if (assetLoader) {
    void assetLoader.mountModelSlot('mini_train', trainStaging, trainFallback, undefined, (glb) => {
      glb.updateMatrixWorld(true);
      const loco = findNamedNode(glb, ['train_loco']);
      const tender = findNamedNode(glb, ['train_tender']);
      const giftCar = findNamedNode(glb, ['train_giftcar']);
      const scaleVec = new THREE.Vector3(1, 1, 1);
      if (loco) {
        loco.getWorldScale(scaleVec);
        const s = scaleVec.x || 1;
        loco.removeFromParent();
        loco.position.set(0, 0, 0);
        loco.rotation.set(0, 0, 0);
        loco.scale.setScalar(s);
        locoCarrier.add(loco);
        smokestackNode = findNamedNode(loco, ['smokestack_tip']);
        const hlNode = findNamedNode(loco, ['headlight_tip']);
        if (hlNode) {
          trainLampGlow.position.copy(hlNode.position).multiplyScalar(s);
          trainHeadLight.position.copy(hlNode.position).multiplyScalar(s).add(new THREE.Vector3(0, 0, 0.08));
        }
      }
      if (tender) {
        const s = scaleVec.x || 1;
        tender.removeFromParent();
        tender.position.set(0, 0, 0);
        tender.rotation.set(0, 0, 0);
        tender.scale.setScalar(s);
        tenderCarrier.add(tender);
      }
      if (giftCar) {
        const s = scaleVec.x || 1;
        giftCar.removeFromParent();
        giftCar.position.set(0, 0, 0);
        giftCar.rotation.set(0, 0, 0);
        giftCar.scale.setScalar(s);
        giftCarCarrier.add(giftCar);
      }
      trainStaging.removeFromParent();
    });
  }

  const getSmokeTint = (style: TrainSmokeStyle, t: number): string => {
    if (style === 'gold-sparkle') {
      return Math.random() < 0.45 ? '#ffe39a' : '#fff4d6';
    }
    if (style === 'aurora-mist') {
      const palette = ['#96f2d0', '#b8e8ff', '#f3b2dc', '#ffe5a8'];
      const idx = Math.floor((t * 1.4 + Math.random() * 0.6) % palette.length);
      return palette[idx] ?? '#96f2d0';
    }
    return '#f8f2e8';
  };

  const spawnTrainSmoke = (burst = false, customOrigin?: THREE.Vector3, customVel?: THREE.Vector3) => {
    const worldPos = customOrigin ? customOrigin.clone() : new THREE.Vector3();
    if (!customOrigin) {
      if (smokestackNode) {
        smokestackNode.getWorldPosition(worldPos);
      } else {
        worldPos.set(0, 0.295, 0.125);
        locoCarrier.localToWorld(worldPos);
      }
    }
    const isFancy = trainSmokeStyle !== 'classic';
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: smokeTex,
        color: getSmokeTint(trainSmokeStyle, trainClock),
        transparent: true,
        opacity: burst ? (isFancy ? 0.66 : 0.55) : isFancy ? 0.46 : 0.36,
        blending: trainSmokeStyle === 'classic' ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.position.copy(worldPos);
    const sc = burst ? 0.115 : 0.088;
    sp.scale.set(sc, sc, 1);
    group.add(sp);
    smokePuffs.push({
      sprite: sp,
      vel:
        customVel ??
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.08,
          (burst ? 0.42 : 0.26) + Math.random() * 0.12,
          (Math.random() - 0.5) * 0.08
        ),
      age: 0,
      maxAge: burst ? 1.55 : 1.25,
    });
  };

  const blowTrainWhistle = () => {
    audio.playTrainWhistle();
    for (let i = 0; i < 8; i++) spawnTrainSmoke(true);
    const stackPos = new THREE.Vector3();
    if (smokestackNode) {
      smokestackNode.getWorldPosition(stackPos);
    } else {
      stackPos.set(0, 0.295, 0.125);
      locoCarrier.localToWorld(stackPos);
    }
    callbacks.spawnSparkleBurst(stackPos, trainSmokeStyle === 'gold-sparkle' ? 18 : 10);
    callbacks.onDiscoverEgg?.('train');
  };

  const ringTrainBell = () => {
    audio.playTrainBell();
    const bellPos = new THREE.Vector3(0, 0.24, 0.06);
    locoCarrier.localToWorld(bellPos);
    callbacks.spawnSparkleBurst(bellPos, 8);
    callbacks.onDiscoverEgg?.('train');
  };

  const releaseTrainSteam = () => {
    audio.playTrainSteamHiss(0.75);
    const leftOrigin = new THREE.Vector3(-0.085, 0.055, 0.13);
    const rightOrigin = new THREE.Vector3(0.085, 0.055, 0.13);
    const leftDir = new THREE.Vector3(-1, 0.26, 0.1).normalize();
    const rightDir = new THREE.Vector3(1, 0.26, 0.1).normalize();
    locoCarrier.localToWorld(leftOrigin);
    locoCarrier.localToWorld(rightOrigin);
    const worldQuat = new THREE.Quaternion();
    locoCarrier.getWorldQuaternion(worldQuat);
    leftDir.applyQuaternion(worldQuat);
    rightDir.applyQuaternion(worldQuat);
    for (let i = 0; i < 5; i++) {
      const spd = 0.24 + Math.random() * 0.18;
      spawnTrainSmoke(
        true,
        leftOrigin,
        leftDir.clone().multiplyScalar(spd).add(new THREE.Vector3(0, 0.08 + Math.random() * 0.08, 0))
      );
      spawnTrainSmoke(
        true,
        rightOrigin,
        rightDir.clone().multiplyScalar(spd).add(new THREE.Vector3(0, 0.08 + Math.random() * 0.08, 0))
      );
    }
    callbacks.onDiscoverEgg?.('train');
  };

  const setTrainThrottle = (throttle: TrainThrottle, silent = false): TrainControlState => {
    const prev = trainThrottle;
    trainThrottle = throttle;
    if (prev !== throttle) {
      if (throttle === 0) {
        audio.playTrainSteamHiss(0.45);
      } else if (prev === 0) {
        audio.playTrainWhistle();
        for (let i = 0; i < 6; i++) spawnTrainSmoke(true);
      } else if (Math.abs(throttle) >= 2 && Math.abs(throttle) > Math.abs(prev)) {
        audio.playSwitchClick();
        for (let i = 0; i < 4; i++) spawnTrainSmoke(true);
      } else {
        audio.playSwitchClick();
      }
      if (!silent) {
        const labels: Record<TrainThrottle, string> = {
          [-2]: '蒸汽小火车已切入「倒车快速」',
          [-1]: '蒸汽小火车缓缓倒车滑行中',
          [0]: '蒸汽小火车缓缓停靠在圣诞树畔休息片刻',
          [1]: '呜——蒸汽小火车进入「慢速巡游」绕树启程',
          [2]: '呜呜——「圣诞特快」欢快奔跑，蒸汽白烟环绕圣诞树！',
          [3]: '🚂 锅炉全开！「极速蒸汽」满载圣诞礼盒疾驰绕树！',
        };
        callbacks.onToast(labels[throttle]);
      }
    }
    callbacks.onDiscoverEgg?.('train');
    emitTrainState();
    return getTrainState();
  };

  const emergencyStopTrain = (): TrainControlState => {
    trainThrottle = 0;
    trainSpeed *= 0.22;
    releaseTrainSteam();
    callbacks.onToast('汽缸泄压急停！蒸汽小火车稳稳停靠在树畔铁轨上');
    emitTrainState();
    return getTrainState();
  };

  const setTrainHeadlight = (on: boolean): TrainControlState => {
    trainHeadlightOn = on;
    audio.playSwitchClick();
    emitTrainState();
    return getTrainState();
  };

  const setTrainSmokeStyle = (style: TrainSmokeStyle): TrainControlState => {
    trainSmokeStyle = style;
    audio.playSwitchClick();
    for (let i = 0; i < 5; i++) spawnTrainSmoke(true);
    emitTrainState();
    return getTrainState();
  };

  const setTrainCameraView = (view: TrainCameraView): TrainControlState => {
    trainCameraView = view;
    audio.playSwitchClick();
    emitTrainState();
    return getTrainState();
  };

  const triggerTrain = () => {
    // Classic 3D click cycle: Cruise (1) -> Express (2) -> Parked (0) -> Cruise (1)
    const next: TrainThrottle = trainThrottle <= 0 ? 1 : trainThrottle === 1 ? 2 : 0;
    setTrainThrottle(next, false);
  };

  const ensureTrainRunning = () => {
    if (trainThrottle === 0) {
      setTrainThrottle(1, true);
    } else {
      callbacks.onDiscoverEgg?.('train');
      emitTrainState();
    }
  };

  const getTrainCameraPose = (
    viewOverride?: TrainCameraView
  ): { position: THREE.Vector3; target: THREE.Vector3; fov: number } => {
    const view = viewOverride ?? trainCameraView;
    const dirSign = trainSpeed < -0.05 ? -1 : 1;

    if (view === 'cab') {
      // First-person engineer view riding right behind the brass smokestack along the circular rail!
      const camAng = trainAngle + 0.04 * dirSign;
      const lookAng = trainAngle + 0.68 * dirSign;
      const camR = trackRadius + 0.03;
      const lookR = trackRadius;
      const position = new THREE.Vector3(
        THREE.MathUtils.clamp(treeCenter.x + Math.cos(camAng) * camR, -3.22, 3.22),
        0.34,
        THREE.MathUtils.clamp(treeCenter.z + Math.sin(camAng) * camR, -3.52, 2.02)
      );
      const target = new THREE.Vector3(
        treeCenter.x + Math.cos(lookAng) * lookR,
        0.24,
        treeCenter.z + Math.sin(lookAng) * lookR
      );
      return { position, target, fov: 60 };
    }

    if (view === 'orbit') {
      // Elevated miniature diorama overview framing the full glowing ring & tree skirt
      const camAng = trainAngle - 0.82 * dirSign;
      const camR = trackRadius + 1.12;
      const position = new THREE.Vector3(
        THREE.MathUtils.clamp(treeCenter.x + Math.cos(camAng) * camR, -3.12, 3.12),
        1.48,
        THREE.MathUtils.clamp(treeCenter.z + Math.sin(camAng) * camR, -3.38, 1.88)
      );
      const target = new THREE.Vector3(treeCenter.x, 0.36, treeCenter.z);
      return { position, target, fov: 48 };
    }

    // Default 'chase': Cinematic low railway chase camera framing all 3 train cars, gift boxes & tree lights
    const camAng = trainAngle - 0.62 * dirSign;
    const lookAng = trainAngle + 0.26 * dirSign;
    const camR = trackRadius + 0.56;
    const lookR = trackRadius * 0.78;
    const position = new THREE.Vector3(
      THREE.MathUtils.clamp(treeCenter.x + Math.cos(camAng) * camR, -3.15, 3.15),
      0.66,
      THREE.MathUtils.clamp(treeCenter.z + Math.sin(camAng) * camR, -3.45, 1.95)
    );
    const target = new THREE.Vector3(
      treeCenter.x + Math.cos(lookAng) * lookR,
      0.32,
      treeCenter.z + Math.sin(lookAng) * lookR
    );
    return { position, target, fov: 54 };
  };

  const trainMeta: InteractiveMeta = {
    id: 'int-mini-train',
    label: '圣诞迷你蒸汽小火车',
    hint: '点击鸣笛冒白烟 · 切换绕树巡航 / 特快 / 停靠',
    onClick: () => triggerTrain(),
  };
  callbacks.bindInteractive(trainLocoHit, trainMeta);
  callbacks.bindInteractive(trainTrackHit, trainMeta);
  group.add(trackGroup);

  // =========================================================================
  // 2. SLEEPING ORANGE TABBY CAT ON THE ARMCHAIR CUSHION (Pet -> Stretch + Purr + Hearts!)
  // =========================================================================
  // Armchair is at (-2.44, 0, -0.66), rotY = 0.96 rad; seat top surface measured at Y = 0.50m
  const catHomePos = new THREE.Vector3(-2.45, 0.50, -0.59);
  const catHomeRotY = 1.02;
  const catGroup = new THREE.Group();
  catGroup.position.copy(catHomePos);
  catGroup.rotation.y = catHomeRotY;

  const catFallback = new THREE.Group();
  const fbCat = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#d87228', roughness: 0.85 })
  );
  fbCat.scale.set(1.2, 0.72, 1.0);
  fbCat.position.y = 0.08;
  catFallback.add(fbCat);

  const catHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  catHit.position.y = 0.12;
  catGroup.add(catFallback, catHit);
  group.add(catGroup);

  let catBodyNode: THREE.Object3D | null = null;
  let catHeadNode: THREE.Object3D | null = null;
  let catTailNode: THREE.Object3D | null = null;
  let catBellNode: THREE.Object3D | null = null;
  let catBodyBasePos = new THREE.Vector3();
  let catBodyBaseRot = new THREE.Euler();
  let catHeadBaseRot = new THREE.Euler();
  let catTailBaseRot = new THREE.Euler();
  let catBellBaseRot = new THREE.Euler();
  let catStretchTimer = 0;
  let catAffectionStage: 0 | 1 | 2 | 3 = 0;
  let catPlayControlled = false;

  if (assetLoader) {
    void assetLoader.mountModelSlot('sleeping_cat', catGroup, catFallback, undefined, (glb) => {
      // Hide separate floor cushion so cat curls directly on armchair velvet & plaid throw
      const cushionNode = findNamedNode(glb, ['cat_cushion']);
      if (cushionNode) cushionNode.visible = false;

      catBodyNode = findNamedNode(glb, ['cat_body']);
      catHeadNode = findNamedNode(glb, ['cat_head']);
      catTailNode = findNamedNode(glb, ['cat_tail']);
      catBellNode = findNamedNode(glb, ['cat_collarbell']);

      if (catBodyNode) {
        catGroup.updateMatrixWorld(true);
        const bodyBox = new THREE.Box3().setFromObject(catBodyNode);
        const targetSeatY = new THREE.Vector3();
        catGroup.getWorldPosition(targetSeatY);
        const liftY = bodyBox.min.y - targetSeatY.y;
        if (Number.isFinite(liftY) && Math.abs(liftY) < 0.25) {
          glb.position.y -= liftY + 0.004;
        }
        catBodyBasePos.copy(catBodyNode.position);
        catBodyBaseRot.copy(catBodyNode.rotation);
      }
      if (catHeadNode) catHeadBaseRot.copy(catHeadNode.rotation);
      if (catTailNode) catTailBaseRot.copy(catTailNode.rotation);
      if (catBellNode) catBellBaseRot.copy(catBellNode.rotation);
    });
  }

  const spawnCatHeartsAtWorld = (baseWorld: THREE.Vector3, count: number) => {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: heartTex,
          color: '#ffffff',
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        })
      );
      sp.position.set(
        baseWorld.x + (Math.random() - 0.5) * 0.34,
        baseWorld.y + Math.random() * 0.14,
        baseWorld.z + (Math.random() - 0.5) * 0.26
      );
      const sc = 0.095 + Math.random() * 0.075;
      sp.scale.set(sc, sc, 1);
      group.add(sp);
      heartSprites.push({
        sprite: sp,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.34 + Math.random() * 0.24, (Math.random() - 0.5) * 0.16),
        age: -i * 0.075,
        maxAge: 1.55 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }
  };

  const spawnCatHearts = (count: number) => {
    const baseWorld = new THREE.Vector3(0.04, 0.24, 0.04);
    catGroup.localToWorld(baseWorld);
    spawnCatHeartsAtWorld(baseWorld, count);
  };

  const triggerCat = () => {
    catAffectionStage = ((catAffectionStage % 3) + 1) as 1 | 2 | 3;
    catStretchTimer = catAffectionStage === 3 ? 3.2 : 2.5;
    audio.playCatPurr();
    callbacks.onDiscoverEgg?.('cat');

    const baseWorld = new THREE.Vector3(0.02, 0.22, 0.04);
    catGroup.localToWorld(baseWorld);

    if (catAffectionStage === 1) {
      spawnCatHearts(8);
      callbacks.onToast('沙发小橘猫舒服地微仰起下巴，发出暖呼呼的呼噜声（好感 1/3 ♥）');
    } else if (catAffectionStage === 2) {
      spawnCatHearts(15);
      callbacks.spawnSparkleBurst(baseWorld, 12);
      callbacks.onToast('小橘猫在格纹毛毯旁开心地轻轻摇晃身子撒娇，冒出双倍暖金爱心！（好感 2/3 ♥♥）');
    } else {
      spawnCatHearts(22);
      audio.playCatBellGift();
      callbacks.spawnSparkleBurst(baseWorld, 34);
      callbacks.onToast('叮铃铃！沙发小橘猫开心摇响了项圈上的圣诞金铃铛，送你满屋银铃星尘！（满阶彩蛋 ♥♥♥）');
    }
  };

  callbacks.bindInteractive(catHit, {
    id: 'int-sleeping-cat',
    label: '沙发小橘猫',
    hint: '轻抚单人沙发上的小橘猫（3 阶互动）：暖呼噜 → 双倍爱心撒娇 → 摇响圣诞金铃铛',
    onClick: () => triggerCat(),
  });

  // =========================================================================
  // 3. GERMAN NUTCRACKER GUARDIAN ON COFFEE TABLE REAR-CENTER (Jaw Clack + Scepter Salute!)
  // =========================================================================
  const nutBaseY = 0.56;
  const nutGroup = new THREE.Group();
  nutGroup.position.set(-0.38, nutBaseY, -0.95);
  nutGroup.rotation.y = 0.18;
  nutGroup.scale.setScalar(0.86);

  const nutFallback = new THREE.Group();
  const fbNut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.48, 12),
    new THREE.MeshStandardMaterial({ color: '#b41b22', roughness: 0.35 })
  );
  fbNut.position.y = 0.24;
  nutFallback.add(fbNut);

  const nutHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.6, 0.26),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  nutHit.position.y = 0.28;
  nutGroup.add(nutFallback, nutHit);
  group.add(nutGroup);

  const nutBaseRotY = 0.18;
  let nutJawNode: THREE.Object3D | null = null;
  let nutArmNode: THREE.Object3D | null = null;
  let nutJawBasePos = new THREE.Vector3();
  let nutArmBaseRot = new THREE.Euler();
  let nutAnimTimer = 0;
  let nutAnimDur = 1.65;
  let nutAlertTimer = 0;
  let nutAlertTargetRotY = nutBaseRotY;

  if (assetLoader) {
    void assetLoader.mountModelSlot('nutcracker', nutGroup, nutFallback, undefined, (glb) => {
      nutJawNode = findNamedNode(glb, ['nutcracker_jaw']);
      nutArmNode = findNamedNode(glb, ['nutcracker_arm_r']);
      if (nutJawNode) nutJawBasePos.copy(nutJawNode.position);
      if (nutArmNode) nutArmBaseRot.copy(nutArmNode.rotation);
    });
  }

  const triggerNutcracker = () => {
    nutAnimDur = 1.65;
    nutAnimTimer = 1.65;
    audio.playNutcrackerClack();
    callbacks.onDiscoverEgg?.('nutcracker');
    const wp = new THREE.Vector3(0, 0.42, 0.08);
    nutGroup.localToWorld(wp);
    callbacks.spawnSparkleBurst(wp, 10);
    callbacks.onToast('咔嗒、咔嗒！胡桃夹子士兵挺直胸膛，举起黄金权杖向你致敬！');
  };

  const triggerNutcrackerCatchThief = (targetWorldPos: THREE.Vector3) => {
    const dx = targetWorldPos.x - nutGroup.position.x;
    const dz = targetWorldPos.z - nutGroup.position.z;
    nutAlertTargetRotY = Math.atan2(dx, dz);
    nutAlertTimer = 2.65;
    nutAnimDur = 2.25;
    nutAnimTimer = 2.25;
    audio.playNutcrackerWhistle();
    audio.playNutcrackerClack();
    callbacks.onDiscoverEgg?.('nutcracker');
    const wp = new THREE.Vector3(0, 0.44, 0.08);
    nutGroup.localToWorld(wp);
    callbacks.spawnSparkleBurst(wp, 16);
  };

  callbacks.bindInteractive(nutHit, {
    id: 'int-nutcracker',
    label: '胡桃夹子卫士',
    hint: '点击咔嗒咬合下巴 · 举起黄金权杖军礼敬礼',
    onClick: () => triggerNutcracker(),
  });

  // =========================================================================
  // 4. TABLETOP POP-UP CHRISTMAS STORYBOOK (Center-Front Hero of Coffee Table)
  // =========================================================================
  const storybookRig = new PopupStorybookRig(
    glowSprite,
    audio,
    {
      spawnSparkleBurst: (origin, count) => callbacks.spawnSparkleBurst(origin, count),
      onToast: (msg) => callbacks.onToast(msg),
      onDiscoverEgg: (eggId) => callbacks.onDiscoverEgg?.(eggId),
    },
    assetLoader
  );
  group.add(storybookRig.group);

  const triggerStorybook = (): number => storybookRig.cyclePage();

  callbacks.bindInteractive(storybookRig.hitBox, {
    id: 'int-popup-storybook',
    label: '多页立体弹出故事书',
    hint: '点击拉近沉浸翻阅 3 幕立体纸艺场景，轻戳微缩八音盒小物件触发惊喜',
    onClick: () => {
      if (callbacks.onOpenStorybookInspector) {
        callbacks.onOpenStorybookInspector();
      } else {
        triggerStorybook();
      }
    },
  });

  // =========================================================================
  // 5. TABLETOP GINGERBREAD COOKIES & MILK PLATE (Front-Right Layered Beside Storybook)
  // =========================================================================
  const plateGroup = new THREE.Group();
  plateGroup.position.set(0.54, 0.56, -0.34);
  plateGroup.rotation.y = -0.26;

  const plateFallback = new THREE.Group();
  const fbPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.1, 0.02, 18),
    new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.2 })
  );
  fbPlate.position.y = 0.01;
  plateFallback.add(fbPlate);

  const noteHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffe296',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  noteHalo.position.set(-0.035, 0.06, 0);
  noteHalo.scale.set(0.26, 0.26, 1);

  const plateHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.22, 0.32),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  plateHit.position.set(0.02, 0.09, 0);
  plateGroup.add(plateFallback, noteHalo, plateHit);
  group.add(plateGroup);

  const cookieNodes: Array<THREE.Object3D | null> = [null, null, null, null];
  let milkLiquidNode: THREE.Object3D | null = null;
  let santaNoteNode: THREE.Object3D | null = null;
  let eatenCount = 0; // 0..4
  let milkScaleCurrent = 1.0;

  if (assetLoader) {
    void assetLoader.mountModelSlot('gingerbread_plate', plateGroup, plateFallback, undefined, (glb) => {
      cookieNodes[0] = findNamedNode(glb, ['cookie_1']);
      cookieNodes[1] = findNamedNode(glb, ['cookie_2']);
      cookieNodes[2] = findNamedNode(glb, ['cookie_3']);
      cookieNodes[3] = findNamedNode(glb, ['cookie_4']);
      milkLiquidNode = findNamedNode(glb, ['milk_liquid']);
      santaNoteNode = findNamedNode(glb, ['santa_note_folded']);

      const glassCup = findNamedNode(glb, ['glass_milkcup']);
      if (glassCup && (glassCup as THREE.Mesh).isMesh) {
        const mesh = glassCup as THREE.Mesh;
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: '#eaf5ff',
          roughness: 0.06,
          metalness: 0.04,
          transparent: true,
          opacity: 0.3,
          clearcoat: 1.0,
          depthWrite: false,
        });
        mesh.castShadow = false;
      }
    });
  }

  const spawnCookieCrumbs = (origin: THREE.Vector3) => {
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(crumbGeo, crumbMat);
      m.position.copy(origin);
      m.scale.setScalar(0.6 + Math.random() * 0.7);
      group.add(m);
      crumbMeshes.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.55, 0.45 + Math.random() * 0.45, (Math.random() - 0.5) * 0.55),
        age: 0,
        maxAge: 0.75 + Math.random() * 0.35,
      });
    }
  };

  const spawnCatCookieNibble = () => {
    const burstPos = new THREE.Vector3(0.02, 0.045, 0.01);
    plateGroup.localToWorld(burstPos);
    audio.playCookieBite();
    spawnCookieCrumbs(burstPos);
  };

  const resetCookies = (silent = false) => {
    eatenCount = 0;
    cookieNodes.forEach((c) => {
      if (c) {
        c.visible = true;
        c.scale.setScalar(1);
      }
    });
    if (santaNoteNode) santaNoteNode.position.y = 0.0112;
    if (!silent) {
      audio.playSparkleChime();
      callbacks.onToast('叮！厨房刚端出热腾腾的新一盘糖霜姜饼人与温热牛奶！');
    }
  };

  const triggerCookies = (): number => {
    if (eatenCount >= 4) {
      // Already finished -> re-open Santa's handwritten Thank You note!
      audio.playSparkleChime();
      callbacks.onShowSantaNote();
      return eatenCount;
    }
    const targetCookie = cookieNodes[eatenCount];
    const burstPos = new THREE.Vector3(-0.03, 0.04, 0);
    if (targetCookie) {
      targetCookie.getWorldPosition(burstPos);
      targetCookie.visible = false;
    } else {
      plateGroup.localToWorld(burstPos);
    }

    eatenCount++;
    audio.playCookieBite();
    spawnCookieCrumbs(burstPos);

    if (eatenCount === 1) {
      callbacks.onToast('咔嚓！吃掉了领结姜饼人，再啜一口温热香浓的平安夜牛奶（1/4）');
    } else if (eatenCount === 2) {
      callbacks.onToast('咔嚓！圣诞小红帽姜饼人甜滋滋的，肉桂与姜糖香气满口（2/4）');
    } else if (eatenCount === 3) {
      callbacks.onToast('咔嚓！抹茶糖霜圣诞树曲奇也吃光啦，盘底似乎藏着一封信？（3/4）');
    } else {
      callbacks.spawnSparkleBurst(burstPos, 22);
      audio.playSparkleChime();
      callbacks.onDiscoverEgg?.('cookies');
      callbacks.onToast('饼干和牛奶全都光盘啦！盘底露出了圣诞老人亲笔 Thank You 纸条！');
      window.setTimeout(() => callbacks.onShowSantaNote(), 320);
    }
    return eatenCount;
  };

  callbacks.bindInteractive(plateHit, {
    id: 'int-gingerbread-plate',
    label: '姜饼人与牛奶盘',
    hint: '连点逐口吃掉姜饼与牛奶 · 吃完解锁圣诞老人 Thank You 手写纸条',
    onClick: () => {
      triggerCookies();
    },
  });

  // =========================================================================
  // 6. 1950s VINTAGE VACUUM-TUBE RADIO ON WALNUT SIDE TABLE (-2.18, 0.56, -0.18)
  //    Click to turn tuning knob with FM static & cycle 3 retro audio channels!
  // =========================================================================
  const radioGroup = new THREE.Group();
  radioGroup.position.set(-2.22, 0.56, 0.24);
  radioGroup.rotation.y = 0.82;

  const radioFallback = new THREE.Group();
  const fbRadio = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.24, 0.2),
    new THREE.MeshStandardMaterial({ color: '#4d2614', roughness: 0.4 })
  );
  fbRadio.position.y = 0.12;
  radioFallback.add(fbRadio);

  const radioDialGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffae48',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  radioDialGlow.position.set(0.0, 0.125, 0.115);
  radioDialGlow.scale.set(0.36, 0.14, 1);

  const radioHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.34, 0.3),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  radioHit.position.set(0, 0.15, 0.02);
  radioGroup.add(radioFallback, radioDialGlow, radioHit);
  group.add(radioGroup);

  let radioKnobNode: THREE.Object3D | null = null;
  let radioKnobTargetRot = 0;
  let radioKnobCurRot = 0;
  let radioPulse = 0;

  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_radio', radioGroup, radioFallback, undefined, (glb) => {
      radioKnobNode = findNamedNode(glb, ['radio_knob']);
    });
  }

  const triggerRadio = () => {
    const ch = audio.cycleRadioChannel();
    radioKnobTargetRot += Math.PI * 0.55;
    radioPulse = 1.0;
    callbacks.onDiscoverEgg?.('radio');
    const wp = new THREE.Vector3(0.06, 0.18, 0.08);
    radioGroup.localToWorld(wp);
    callbacks.spawnSparkleBurst(wp, 10);
    callbacks.onToast(`沙沙调频中… 已切至 ${ch.freq} · ${ch.label}`);
  };

  callbacks.bindInteractive(radioHit, {
    id: 'int-vintage-radio',
    label: '1956 复古真空管收音机',
    hint: '转动调频旋钮 · 切换暖冬圣诞爵士 / 八音盒 / 纯壁炉柴火电台',
    onClick: () => triggerRadio(),
  });

  // =========================================================================
  // 7. 1956 VINTAGE PAINTED WOODEN ROCKING HORSE (Right Floor Transition)
  // =========================================================================
  const rockingHorseGroup = new THREE.Group();
  rockingHorseGroup.name = 'vintage_rocking_horse_corner';
  rockingHorseGroup.position.set(2.16, 0.0, -0.58);
  rockingHorseGroup.rotation.y = -2.35;
  group.add(rockingHorseGroup);

  let rockPivot: THREE.Object3D | null = null;
  let rockActive = false;
  let rockTime = 0;

  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_rocking_horse', rockingHorseGroup, null, {
      skipNormalize: true,
    }).then((glb) => {
      if (!glb) return;
      rockPivot = findNamedNode(glb, ['Rocking_Horse_Pivot']) ?? glb;
    });
  }

  const rockingHorseHit = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.78, 0.96),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  rockingHorseHit.position.set(0, 0.39, 0);
  rockingHorseGroup.add(rockingHorseHit);

  const triggerRockingHorse = (hitPoint?: THREE.Vector3) => {
    rockActive = true;
    rockTime = 0;
    audio.playWoodRockCreak();
    const burstOrigin = hitPoint ? hitPoint.clone() : new THREE.Vector3(2.16, 0.45, -0.58);
    callbacks.spawnSparkleBurst(burstOrigin, 10);
    callbacks.onToast('木质摇摇马发出轻柔的咔哒声，在暖光地板上悠然摇晃起来！');
  };

  callbacks.bindInteractive(rockingHorseHit, {
    id: 'int-rocking-horse',
    label: '复古木质摇摇马',
    hint: '点击轻轻推一下',
    onClick: (pt) => triggerRockingHorse(pt),
  });

  // =========================================================================
  // FRAME UPDATE
  // =========================================================================
  return {
    group,
    triggerTrain,
    ensureTrainRunning,
    getTrainState,
    setTrainThrottle,
    setTrainHeadlight,
    setTrainSmokeStyle,
    setTrainCameraView,
    blowTrainWhistle,
    ringTrainBell,
    releaseTrainSteam,
    emergencyStopTrain,
    setTrainChugActive: (active: boolean) => {
      trainChugActive = active;
    },
    getTrainCameraPose,
    triggerCat,
    triggerNutcracker,
    triggerStorybook,
    getStorybookRig: () => storybookRig,
    triggerCookies,
    resetCookies,
    triggerRadio,
    triggerRockingHorse: () => triggerRockingHorse(),
    pulseTrainPartyBoost: (isAccent: boolean) => {
      if (trainThrottle === 0) {
        setTrainThrottle(1, true);
      }
      trainPartyBoost = Math.min(0.68, trainPartyBoost + (isAccent ? 0.32 : 0.14));
      if (isAccent) {
        if (trainSmokeStyle === 'classic') {
          trainSmokeStyle = 'gold-sparkle';
        }
        if (trainPartyWhistleCooldown <= 0) {
          trainPartyWhistleCooldown = 4.5;
          audio.playTrainBell();
        }
      }
    },
    pulseRockingHorseParty: (isAccent: boolean) => {
      partyRockEnergy = Math.min(1, partyRockEnergy + (isAccent ? 0.62 : 0.32));
    },
    setCatPlayControlled: (controlled: boolean) => {
      catPlayControlled = controlled;
      if (!controlled) {
        catGroup.position.copy(catHomePos);
        catGroup.rotation.set(0, catHomeRotY, 0);
        catGroup.scale.set(1, 1, 1);
        if (catBodyNode) {
          catBodyNode.position.copy(catBodyBasePos);
          catBodyNode.rotation.copy(catBodyBaseRot);
          catBodyNode.scale.set(1, 1, 1);
        }
      }
    },
    getCatRig: () => ({
      group: catGroup,
      bodyNode: catBodyNode,
      bodyBasePos: catBodyBasePos.clone(),
      bodyBaseRot: catBodyBaseRot.clone(),
      homePosition: catHomePos.clone(),
      homeRotationY: catHomeRotY,
    }),
    spawnCatHeartsAtWorld,
    triggerNutcrackerCatchThief,
    spawnCatCookieNibble,
    getTrainLocoWorldPosition: (out: THREE.Vector3) => {
      locoCarrier.updateWorldMatrix(true, false);
      return locoCarrier.getWorldPosition(out);
    },
    update(dt: number, elapsed: number, candleBlend = 0) {
      trainClock = elapsed;
      // 1. Articulated Mini Steam Train riding smoothly along circular track (supports reverse & 6-step throttle!)
      trainPartyBoost = Math.max(0, trainPartyBoost - dt * 0.42);
      if (trainPartyWhistleCooldown > 0) {
        trainPartyWhistleCooldown = Math.max(0, trainPartyWhistleCooldown - dt);
      }
      const baseTargetSpd = THROTTLE_SPEED_MAP[trainThrottle];
      const partySign = baseTargetSpd < -0.02 ? -1 : 1;
      const targetSpd = baseTargetSpd + partySign * trainPartyBoost;
      const accelRate = trainThrottle === 0 ? 2.6 : 3.6;
      trainSpeed = THREE.MathUtils.lerp(trainSpeed, targetSpd, Math.min(1, dt * accelRate));
      const dAng = dt * trainSpeed;
      trainAngle += dAng;

      // Lap counter
      trainLapAccum += Math.abs(dAng);
      if (trainLapAccum >= Math.PI * 2) {
        trainLapAccum -= Math.PI * 2;
        trainLaps += 1;
        emitTrainState();
        if (trainLaps === 1 && trainChugActive) {
          callbacks.onToast('🚂 恭喜完成圣诞树首圈巡游！锅炉蒸汽正旺～');
        }
      }

      const placeCar = (carrier: THREE.Group, angle: number) => {
        const x = Math.cos(angle) * trackRadius;
        const z = Math.sin(angle) * trackRadius;
        carrier.position.set(x, 0.02, z);
        // Tangent vector for increasing angle: (-sin(a), 0, cos(a))
        // Local +Z faces heading -> atan2(tx, tz) = atan2(-sin(a), cos(a)) = -angle!
        carrier.rotation.y = -angle;
      };
      placeCar(locoCarrier, trainAngle);
      placeCar(tenderCarrier, trainAngle - 0.304 / trackRadius);
      placeCar(giftCarCarrier, trainAngle - 0.595 / trackRadius);

      const absSpd = Math.abs(trainSpeed);
      const speedNorm = THREE.MathUtils.clamp(absSpd / 1.22, 0, 1);

      if (!trainHeadlightOn) {
        (trainLampGlow.material as THREE.SpriteMaterial).opacity = 0.04;
        trainHeadLight.intensity = 0.04;
      } else {
        const flicker = Math.sin(elapsed * (7.5 + speedNorm * 6)) * 0.07;
        const lampBright = absSpd < 0.04 ? 0.26 : 0.42 + speedNorm * 0.12 + flicker * 0.6;
        (trainLampGlow.material as THREE.SpriteMaterial).opacity = lampBright;
        trainHeadLight.intensity = absSpd < 0.04 ? 0.32 : 0.64 + speedNorm * 0.22;
      }

      if (absSpd > 0.05) {
        const smokeRate = 2.8 + speedNorm * 8.2;
        smokeSpawnAccum += dt * smokeRate;
        while (smokeSpawnAccum >= 1) {
          smokeSpawnAccum -= 1;
          spawnTrainSmoke(false);
        }
        if (trainChugActive) {
          const chugRate = 2.1 + speedNorm * 5.2;
          trainChugAccum += dt * chugRate;
          if (trainChugAccum >= 1) {
            trainChugAccum -= 1;
            audio.playTrainChug(speedNorm);
          }
        }
      }

      // Update train white smoke puffs
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          group.remove(p.sprite);
          (p.sprite.material as THREE.Material).dispose();
          smokePuffs.splice(i, 1);
          continue;
        }
        const t = p.age / p.maxAge;
        p.sprite.position.addScaledVector(p.vel, dt);
        const s = 0.08 + t * 0.22;
        p.sprite.scale.set(s, s, 1);
        (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.42;
      }

      // 2. Sleeping Orange Cat idle breathing & 3-stage affection reaction (purr -> wiggle -> jingle bell)!
      if (catStretchTimer > 0) {
        catStretchTimer = Math.max(0, catStretchTimer - dt);
      }
      if (!catPlayControlled) {
        const stretchDur = catAffectionStage === 3 ? 3.2 : 2.5;
        const stretchEnv = catStretchTimer > 0 ? Math.sin((catStretchTimer / stretchDur) * Math.PI) : 0;
        const breath = Math.sin(elapsed * 2.1) * 0.025;

        if (catBodyNode) {
          const amp = catAffectionStage === 3 ? 1.35 : catAffectionStage === 2 ? 1.15 : 0.9;
          catBodyNode.scale.set(
            1 + stretchEnv * 0.055 * amp,
            1 + breath + stretchEnv * 0.095 * amp,
            1 + breath * 0.5 + stretchEnv * 0.06 * amp
          );
          catBodyNode.position.y = catBodyBasePos.y + stretchEnv * 0.012 * amp;
          const wiggle = catAffectionStage >= 2 ? Math.sin(elapsed * 7.8) * 0.09 * stretchEnv : 0;
          catBodyNode.rotation.set(
            catBodyBaseRot.x - stretchEnv * 0.075 * amp,
            catBodyBaseRot.y + wiggle,
            catBodyBaseRot.z + Math.sin(elapsed * 5.2) * 0.055 * stretchEnv
          );
        }
        if (catBellNode) {
          // Keep collar & bell strictly flush around the cat's neck (inherits Cat_Body joyful wiggle with zero pivot drift!)
          catBellNode.rotation.copy(catBellBaseRot);
        }
        if (catHeadNode) {
          catHeadNode.rotation.set(
            catHeadBaseRot.x - stretchEnv * 0.26,
            catHeadBaseRot.y + Math.sin(elapsed * 3.8) * 0.14 * stretchEnv,
            catHeadBaseRot.z + Math.sin(elapsed * 2.6) * 0.12 * stretchEnv
          );
        }
        if (catTailNode) {
          const idleFlick = Math.pow(Math.max(0, Math.sin(elapsed * 0.9)), 8) * 0.14;
          catTailNode.rotation.set(
            catTailBaseRot.x + stretchEnv * 0.42,
            catTailBaseRot.y + Math.sin(elapsed * 6.5) * 0.24 * stretchEnv + idleFlick,
            catTailBaseRot.z + stretchEnv * 0.25
          );
        }
      }

      // Update floating golden cat hearts
      for (let i = heartSprites.length - 1; i >= 0; i--) {
        const h = heartSprites[i];
        h.age += dt;
        if (h.age < 0) {
          h.sprite.visible = false;
          continue;
        }
        h.sprite.visible = true;
        if (h.age >= h.maxAge) {
          group.remove(h.sprite);
          (h.sprite.material as THREE.Material).dispose();
          heartSprites.splice(i, 1);
          continue;
        }
        const t = h.age / h.maxAge;
        h.sprite.position.addScaledVector(h.vel, dt);
        h.sprite.position.x += Math.sin(elapsed * 4.5 + h.phase) * dt * 0.1;
        (h.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.95;
      }

      // 3. Nutcracker chomping jaw x3 + crisp right-arm scepter salute (+ alert turn when catching cookie-stealing cat!)
      if (nutAlertTimer > 0) {
        nutAlertTimer = Math.max(0, nutAlertTimer - dt);
        const turnTarget = nutAlertTimer > 0.55 ? nutAlertTargetRotY : nutBaseRotY;
        const diff = Math.atan2(Math.sin(turnTarget - nutGroup.rotation.y), Math.cos(turnTarget - nutGroup.rotation.y));
        nutGroup.rotation.y += diff * Math.min(1, dt * 10.5);
      } else if (Math.abs(nutGroup.rotation.y - nutBaseRotY) > 0.002) {
        const diff = Math.atan2(Math.sin(nutBaseRotY - nutGroup.rotation.y), Math.cos(nutBaseRotY - nutGroup.rotation.y));
        nutGroup.rotation.y += diff * Math.min(1, dt * 6.5);
      }
      if (nutAnimTimer > 0) {
        nutAnimTimer = Math.max(0, nutAnimTimer - dt);
        const p = 1 - nutAnimTimer / Math.max(0.1, nutAnimDur); // 0 -> 1
        // 3 rhythmic chomps during first 0.65 of animation
        const chomp = p < 0.65 ? Math.max(0, Math.sin((p / 0.65) * Math.PI * 3)) : 0;
        if (nutJawNode) {
          nutJawNode.position.y = nutJawBasePos.y - chomp * 0.014;
          nutJawNode.rotation.x = chomp * 0.22;
        }
        // Crisp salute lift of right arm + golden scepter!
        const saluteEnv = Math.sin(Math.min(1, p * 1.15) * Math.PI);
        if (nutArmNode) {
          nutArmNode.rotation.x = nutArmBaseRot.x - saluteEnv * 1.05;
        }
        // Subtle proud heel bounce
        nutGroup.position.y = nutBaseY + Math.sin(Math.min(1, p * 2.0) * Math.PI) * 0.016;
      } else {
        if (nutJawNode) {
          nutJawNode.position.copy(nutJawBasePos);
          nutJawNode.rotation.x = 0;
        }
        if (nutArmNode) {
          nutArmNode.rotation.copy(nutArmBaseRot);
        }
        nutGroup.position.y = nutBaseY;
      }

      // 4. Multi-Page Pop-Up Christmas Storybook (Papercraft FlapSpring + Micro-Animations + Micro-Particles)
      storybookRig.update(dt, elapsed, candleBlend);

      // 6. 1950s Vintage Radio tuning knob rotation & warm fluorescent dial glow
      radioKnobCurRot = THREE.MathUtils.lerp(radioKnobCurRot, radioKnobTargetRot, Math.min(1, dt * 8.5));
      if (radioKnobNode) {
        radioKnobNode.rotation.z = -radioKnobCurRot;
      }
      if (radioPulse > 0) {
        radioPulse = Math.max(0, radioPulse - dt * 1.6);
      }
      (radioDialGlow.material as THREE.SpriteMaterial).opacity =
        0.18 + Math.sin(elapsed * 3.1) * 0.04 + radioPulse * 0.28;

      // 5. Gingerbread Milk Plate liquid level & Santa Note shimmer!
      const targetMilk = Math.max(0.05, 1.0 - eatenCount * 0.24);
      milkScaleCurrent = THREE.MathUtils.lerp(milkScaleCurrent, targetMilk, Math.min(1, dt * 6.0));
      if (milkLiquidNode) {
        milkLiquidNode.scale.y = milkScaleCurrent;
      }
      if (eatenCount >= 4) {
        (noteHalo.material as THREE.SpriteMaterial).opacity = 0.42 + Math.sin(elapsed * 4.0) * 0.18;
      } else {
        (noteHalo.material as THREE.SpriteMaterial).opacity = 0;
      }

      // Update flying cookie crumbs
      for (let i = crumbMeshes.length - 1; i >= 0; i--) {
        const cm = crumbMeshes[i];
        cm.age += dt;
        if (cm.age >= cm.maxAge) {
          group.remove(cm.mesh);
          crumbMeshes.splice(i, 1);
          continue;
        }
        cm.mesh.position.addScaledVector(cm.vel, dt);
        cm.vel.y -= dt * 2.4;
        cm.mesh.rotation.x += dt * 6;
        cm.mesh.rotation.y += dt * 5;
        cm.mesh.scale.setScalar(Math.max(0.01, (1 - cm.age / cm.maxAge) * 0.9));
      }

      // 7. Rocking horse damped physical oscillation on X axis (+ S9 gentle Piano Party rhythm rock!)
      if (rockActive && rockPivot) {
        rockTime += dt;
        const angle = Math.sin(rockTime * 4.2) * Math.exp(-rockTime * 0.9) * 0.22;
        rockPivot.rotation.x = angle;
        if (rockTime > 5.2) {
          rockActive = false;
          rockPivot.rotation.x = 0;
        }
      } else if (partyRockEnergy > 0.005 && rockPivot) {
        partyRockEnergy = Math.max(0, partyRockEnergy - dt * 0.55);
        partyRockPhase += dt * 4.6;
        rockPivot.rotation.x = Math.sin(partyRockPhase) * partyRockEnergy * 0.16;
      } else if (rockPivot && Math.abs(rockPivot.rotation.x) > 0.001) {
        rockPivot.rotation.x = THREE.MathUtils.lerp(rockPivot.rotation.x, 0, Math.min(1, dt * 6));
      }
    },
    dispose() {
      heartTex.dispose();
      crumbGeo.dispose();
      crumbMat.dispose();
      storybookRig.dispose();
    },
  };
}
