import * as THREE from 'three';
import type { ChristmasAudioEngine } from '../../audio/ChristmasAudio';
import { getSurpriseConfig } from '../../config/surpriseConfig';
import { UI_ICONS } from '../../ui/icons';
import { uiMotion } from '../../ui/UiMotionEngine';
import type { ExteriorSurfaceCollider, SegmentHit } from './ExteriorSurfaceCollider';
import type { HeroHouseHandles } from './buildHeroHouse';
import type { VintageCarHandles } from './buildVintageCar';
import type { OutdoorPropsHandles } from './buildOutdoorProps';
import type { SmokeSystem } from '../../effects/SmokeSystem';

export type SnowfightTargetKind = 'car' | 'lamp' | 'chimney' | 'tree' | 'snowman';

export interface SnowfightCallbacks {
  onStateChange?: (active: boolean) => void;
  onTargetHit?: (
    target: SnowfightTargetKind,
    isFirstTime: boolean,
    discoveredCount: number,
    grandSlamJustReached: boolean
  ) => void;
  onSnowmanRevengeSplat?: () => void;
  onChimneyBurst?: () => void;
  onOpenWallet?: () => void;
  onToast?: (msg: string) => void;
}

interface ActiveSnowball {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  spinAxis: THREE.Vector3;
  age: number;
  maxAge: number;
  trailAccum: number;
}

interface SnowmanCounterBall {
  active: boolean;
  phase: 'windup' | 'flying';
  timer: number;
  windupDur: number;
  flightDur: number;
  startPos: THREE.Vector3;
  ctrlPos: THREE.Vector3;
  mesh: THREE.Mesh;
  trailAccum: number;
}

interface SnowPatchDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  size: number;
  age: number;
  maxAge: number;
  gravity: number;
  drag: number;
}

interface TargetMeta {
  kind: SnowfightTargetKind;
  icon: string;
  label: string;
  shortLabel: string;
}

const TARGET_LIST: TargetMeta[] = [
  { kind: 'car', icon: UI_ICONS.carLight, label: '1956 复古轿车', shortLabel: '轿车' },
  { kind: 'lamp', icon: UI_ICONS.streetLamp, label: '复古铸铁路灯', shortLabel: '路灯' },
  { kind: 'chimney', icon: UI_ICONS.chimney, label: '毛石大烟囱', shortLabel: '烟囱' },
  { kind: 'tree', icon: UI_ICONS.pineTree, label: '庭院大圣诞树', shortLabel: '大树' },
  { kind: 'snowman', icon: UI_ICONS.snowman, label: '庭院礼帽雪人', shortLabel: '雪人' },
];

const TARGET_MAP: Record<SnowfightTargetKind, TargetMeta> = {
  car: TARGET_LIST[0],
  lamp: TARGET_LIST[1],
  chimney: TARGET_LIST[2],
  tree: TARGET_LIST[3],
  snowman: TARGET_LIST[4],
};

const GRAVITY = 14.5;
const ARC_DOT_COUNT = 22;
const PARTICLE_POOL_SIZE = 440;
const MAX_PATCH_DECALS = 16;

function createOrganicSnowballGeo(radius: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 27.3 + v.y * 19.1) * 0.055 +
      Math.cos(v.z * 23.7 - v.x * 16.4) * 0.045;
    v.multiplyScalar(1 + n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSnowPatchTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.44);
  grad.addColorStop(0, 'rgba(246, 250, 255, 0.96)');
  grad.addColorStop(0.52, 'rgba(232, 242, 255, 0.85)');
  grad.addColorStop(0.82, 'rgba(216, 232, 252, 0.32)');
  grad.addColorStop(1, 'rgba(210, 228, 250, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Organic scattered snowball crumbs around impact center
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.22;
    const dist = 24 + ((i * 19) % 24);
    const r = 3.2 + (i % 4) * 2.1;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    const g2 = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    g2.addColorStop(0, 'rgba(245, 250, 255, 0.85)');
    g2.addColorStop(1, 'rgba(225, 238, 255, 0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * S4: Exterior Gameplay #2 — "Snowy Eve Snowball Fight Playground"
 * - Hold LMB to pack & charge a snowball with live 3D dotted parabola prediction; release to throw!
 * - Right-drag / scroll keeps camera 100% free while aiming.
 * - 5 signature interactive targets: Vintage Car (hazard flash + double-honk), Cast-Iron Streetlamps
 *   (sway + snow shake), Fieldstone Chimney (warm festive sparks + huge smoke rings), Yard Christmas Tree
 *   (shimmering snow shower + fairy-light celebration), & Yard Snowman (protest taunts -> 3rd hit triggers
 *   giant counter-snowball flying right into your lens with interactive wipeable frost crystals!).
 */
export class SnowballFightController {
  readonly group = new THREE.Group();

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private collider: ExteriorSurfaceCollider;
  private house: HeroHouseHandles;
  private car: VintageCarHandles;
  private props: OutdoorPropsHandles;
  private smoke: SmokeSystem;
  private audio: ChristmasAudioEngine;
  private callbacks: SnowfightCallbacks;

  private active = false;
  private charging = false;
  private charge = 0;
  private chargeStartMs = 0;
  private pointerInside = false;
  private pointerNdc = new THREE.Vector2(0, 0);
  private pointerScreen = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };

  // Progress & snowman rage state
  private totalThrows = 0;
  private totalHits = 0;
  private discoveredTargets = new Set<SnowfightTargetKind>();
  private grandSlamReached = false;
  private snowmanAnger = 0; // 0 -> 1 -> 2 -> 3 (triggers rage counter-throw!)
  private tauntCursor = 0;
  private lastTargetHitCheck = new THREE.Raycaster();
  private targetHitBuf: THREE.Intersection[] = [];

  // Shared 3D geometry & materials
  private snowballGeo: THREE.BufferGeometry;
  private snowballMat: THREE.MeshStandardMaterial;
  private counterBallMat: THREE.MeshStandardMaterial;
  private patchGeo: THREE.PlaneGeometry;
  private patchTex: THREE.CanvasTexture;

  // Live 3D dotted parabola preview + landing ring
  private arcGroup = new THREE.Group();
  private arcDots: THREE.Mesh[] = [];
  private arcDotMatNormal: THREE.MeshBasicMaterial;
  private arcDotMatLocked: THREE.MeshBasicMaterial;
  private landingRing: THREE.Mesh;
  private landingRingMat: THREE.MeshBasicMaterial;

  // Active projectiles & decals
  private balls: ActiveSnowball[] = [];
  private decals: SnowPatchDecal[] = [];
  private counterBall: SnowmanCounterBall;

  // GPU Particle Pool (snow bursts, trails, tree/lamp snowfalls, chimney embers)
  private particles: ParticleSlot[] = [];
  private particlePoints: THREE.Points;
  private particlePositions: Float32Array;
  private particleColors: Float32Array;
  private particleSizes: Float32Array;
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.ShaderMaterial;

  // Reusable scratch math objects
  private tmpSpawn = new THREE.Vector3();
  private tmpVel = new THREE.Vector3();
  private tmpAim = new THREE.Vector3();
  private tmpPrev = new THREE.Vector3();
  private tmpCurr = new THREE.Vector3();
  private tmpFwd = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpVec = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private segHitBuf: SegmentHit = {
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    distance: 0,
    tag: 'ground',
    mesh: null,
  };

  // Screen shake & interactive wipeable lens frost canvas
  private lensShakeTimer = 0;
  private frostActive = false;
  private frostAge = 0;
  private frostMaxAge = 3.8;
  private frostClearedEnergy = 0;
  private lastRubSoundMs = 0;
  private frostCanvas: HTMLCanvasElement;
  private frostCtx: CanvasRenderingContext2D;
  private frostPromptEl: HTMLDivElement;

  // HUD & Diegetic UI overlays
  private uiLayer: HTMLDivElement;
  private hudBarEl: HTMLDivElement;
  private hudBadgesEl!: HTMLDivElement;
  private hudHitsEl!: HTMLElement;
  private hudAngerEl!: HTMLElement;
  private hudGrandSlamEl!: HTMLDivElement;
  private crosshairEl: HTMLDivElement;
  private crosshairRingEl!: SVGCircleElement;
  private crosshairTagEl!: HTMLDivElement;
  private lastCrosshairTagKey = '';
  private tauntBubbleEl: HTMLDivElement;
  private tauntTimer = 0;
  private floatLayerEl: HTMLDivElement;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    glowSpriteTex: THREE.Texture,
    collider: ExteriorSurfaceCollider,
    house: HeroHouseHandles,
    car: VintageCarHandles,
    props: OutdoorPropsHandles,
    smoke: SmokeSystem,
    audio: ChristmasAudioEngine,
    callbacks: SnowfightCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.collider = collider;
    this.house = house;
    this.car = car;
    this.props = props;
    this.smoke = smoke;
    this.audio = audio;
    this.callbacks = callbacks;

    this.group.name = 'snowball_fight_1956';

    // 1. Shared snowball & decal assets
    this.snowballGeo = createOrganicSnowballGeo(0.115);
    this.snowballMat = new THREE.MeshStandardMaterial({
      color: '#edf5ff',
      roughness: 0.78,
      metalness: 0.02,
      emissive: new THREE.Color('#4a6f9c'),
      emissiveIntensity: 0.16,
    });
    this.counterBallMat = new THREE.MeshStandardMaterial({
      color: '#f2f8ff',
      roughness: 0.68,
      metalness: 0.04,
      emissive: new THREE.Color('#70a8df'),
      emissiveIntensity: 0.34,
    });
    this.patchGeo = new THREE.PlaneGeometry(0.46, 0.46);
    this.patchTex = createSnowPatchTexture();

    // 2. Dotted 3D parabola arc preview
    this.arcDotMatNormal = new THREE.MeshBasicMaterial({
      color: '#d8ebff',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.arcDotMatLocked = new THREE.MeshBasicMaterial({
      color: '#ffd98a',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const dotGeo = new THREE.SphereGeometry(0.048, 8, 8);
    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      const m = new THREE.Mesh(dotGeo, this.arcDotMatNormal);
      m.visible = false;
      this.arcGroup.add(m);
      this.arcDots.push(m);
    }

    this.landingRingMat = new THREE.MeshBasicMaterial({
      color: '#d8ecff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.landingRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.24, 24), this.landingRingMat);
    this.landingRing.visible = false;
    this.arcGroup.add(this.landingRing);
    this.arcGroup.visible = false;
    this.group.add(this.arcGroup);

    // 3. Snowman giant counter-throw snowball
    const counterMesh = new THREE.Mesh(createOrganicSnowballGeo(0.24), this.counterBallMat);
    counterMesh.visible = false;
    counterMesh.castShadow = true;
    this.group.add(counterMesh);
    this.counterBall = {
      active: false,
      phase: 'windup',
      timer: 0,
      windupDur: 0.38,
      flightDur: 0.56,
      startPos: new THREE.Vector3(),
      ctrlPos: new THREE.Vector3(),
      mesh: counterMesh,
      trailAccum: 0,
    };

    // 4. GPU particle pool (zero GC snow sprays, trails, tree snowfall, warm chimney sparks)
    this.particlePositions = new Float32Array(PARTICLE_POOL_SIZE * 3);
    this.particleColors = new Float32Array(PARTICLE_POOL_SIZE * 3);
    this.particleSizes = new Float32Array(PARTICLE_POOL_SIZE);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        color: new THREE.Color('#ffffff'),
        size: 0,
        age: 0,
        maxAge: 1,
        gravity: 4,
        drag: 0.96,
      });
      this.particlePositions[i * 3 + 1] = -100;
    }

    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleGeo.setAttribute('aColor', new THREE.BufferAttribute(this.particleColors, 3));
    this.particleGeo.setAttribute('aSize', new THREE.BufferAttribute(this.particleSizes, 1));

    this.particleMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: glowSpriteTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = step(0.01, aSize);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((aSize * 210.0 * uPixelRatio) / max(1.2, -mv.z), 0.0, 44.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.01) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * 0.88;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.group.add(this.particlePoints);

    // 5. Build DOM overlays (HUD bar, brass reticle, frost splat canvas, comic taunt bubble)
    this.uiLayer = document.createElement('div');
    this.uiLayer.className = 'snowfight-layer';

    this.frostCanvas = document.createElement('canvas');
    this.frostCanvas.className = 'sf-frost-canvas';
    this.frostCtx = this.frostCanvas.getContext('2d')!;
    this.resizeFrostCanvas();

    this.frostPromptEl = document.createElement('div');
    this.frostPromptEl.className = 'sf-frost-prompt lg-surface';
    this.frostPromptEl.innerHTML = `${UI_ICONS.snowball}<span>雪人反击糊屏啦！快<strong>晃动鼠标擦融冰霜</strong>～</span>`;

    this.hudBarEl = document.createElement('div');
    this.hudBarEl.className = 'snowfight-hud lg-surface';
    this.hudBarEl.innerHTML = `
      <div class="sf-hud-main">
        <div class="sf-hud-title">
          <span class="sf-badge-dot"></span>
          <span class="sf-title-ico">${UI_ICONS.snowball}</span>
          <span>1956 雪夜打雪仗</span>
        </div>
        <div class="sf-target-badges"></div>
        <div class="sf-hud-stats">
          <span class="sf-stat-pill" title="累计雪球命中次数">${UI_ICONS.target}<strong class="sf-hits-num">0</strong></span>
          <span class="sf-stat-pill sf-anger-pill" title="雪人怒气值（满 3 格触发雪球反击）">${UI_ICONS.snowman}<span>怒气</span><strong class="sf-anger-num">0/3</strong></span>
        </div>
        <button type="button" class="sf-exit-btn" title="退出打雪仗（快捷键 X / Esc）" aria-label="退出打雪仗">
          ${UI_ICONS.close}<span>退出</span>
        </button>
      </div>
      <div class="sf-hud-hint">左键按住蓄力松手掷球（轻点快扔）· 右键拖拽转镜头 · 砸满 5 大目标赢鎏金拉炮</div>
      <div class="sf-grandslam-banner">
        <span class="sf-grandslam-text">${UI_ICONS.sparkle}<span>街区雪仗大满贯达成！已解锁「雪夜打雪仗 · 街区大赢家拉炮」</span></span>
        <button type="button" class="sf-open-wallet-btn" data-lg-spark="gold" data-lg-icon-anim="pop">${UI_ICONS.gift}<span>去拉圣诞拉炮</span></button>
      </div>
    `;
    this.hudBadgesEl = this.hudBarEl.querySelector('.sf-target-badges') as HTMLDivElement;
    this.hudHitsEl = this.hudBarEl.querySelector('.sf-hits-num') as HTMLElement;
    this.hudAngerEl = this.hudBarEl.querySelector('.sf-anger-num') as HTMLElement;
    this.hudGrandSlamEl = this.hudBarEl.querySelector('.sf-grandslam-banner') as HTMLDivElement;
    this.hudBarEl.querySelector('.sf-exit-btn')!.addEventListener('click', () => this.stop(true));
    this.hudBarEl.querySelector('.sf-open-wallet-btn')!.addEventListener('click', () => {
      this.callbacks.onOpenWallet?.();
    });
    this.renderTargetBadges();

    this.crosshairEl = document.createElement('div');
    this.crosshairEl.className = 'sf-crosshair';
    this.crosshairEl.innerHTML = `
      <svg class="sf-crosshair-svg" width="58" height="58" viewBox="0 0 58 58">
        <circle class="sf-ch-track" cx="29" cy="29" r="22" fill="none" stroke-width="2" />
        <circle class="sf-ch-charge" cx="29" cy="29" r="22" fill="none" stroke-width="3"
          stroke-dasharray="138.23" stroke-dashoffset="138.23" transform="rotate(-90 29 29)" />
        <line x1="29" y1="3" x2="29" y2="11" stroke-width="1.6" />
        <line x1="29" y1="47" x2="29" y2="55" stroke-width="1.6" />
        <line x1="3" y1="29" x2="11" y2="29" stroke-width="1.6" />
        <line x1="47" y1="29" x2="55" y2="29" stroke-width="1.6" />
        <circle class="sf-ch-center" cx="29" cy="29" r="2.6" />
      </svg>
      <div class="sf-crosshair-tag"></div>
    `;
    this.crosshairRingEl = this.crosshairEl.querySelector('.sf-ch-charge') as SVGCircleElement;
    this.crosshairTagEl = this.crosshairEl.querySelector('.sf-crosshair-tag') as HTMLDivElement;

    this.tauntBubbleEl = document.createElement('div');
    this.tauntBubbleEl.className = 'sf-taunt-bubble';

    this.floatLayerEl = document.createElement('div');
    this.floatLayerEl.className = 'sf-float-layer';

    this.uiLayer.append(
      this.frostCanvas,
      this.frostPromptEl,
      this.hudBarEl,
      this.tauntBubbleEl,
      this.floatLayerEl,
      this.crosshairEl
    );
    document.body.appendChild(this.uiLayer);

    // Bind events (registered before SceneInteractor so LMB stops propagation cleanly in snowball mode)
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('resize', this.handleResize);
  }

  isActive(): boolean {
    return this.active;
  }

  start(): boolean {
    if (this.active) return true;
    this.active = true;
    this.charging = false;
    this.charge = 0;
    this.collider.refresh();

    this.uiLayer.classList.add('active');
    this.hudBarEl.classList.add('visible');
    this.domElement.classList.add('snowfight-cursor-hide');
    this.renderTargetBadges();
    this.syncHudCounters();

    this.callbacks.onStateChange?.(true);
    return true;
  }

  stop(showToast = false): boolean {
    if (!this.active) return false;
    this.active = false;
    this.charging = false;
    this.charge = 0;
    this.pointerInside = false;

    this.arcGroup.visible = false;
    this.crosshairEl.classList.remove('visible', 'charging', 'locked');
    this.hudBarEl.classList.remove('visible');
    this.uiLayer.classList.remove('active');
    this.domElement.classList.remove('snowfight-cursor-hide');
    this.clearTauntBubble();
    this.clearFrostImmediate();
    this.clearAllProjectilesAndDecals();
    this.resetParticles();

    this.callbacks.onStateChange?.(false);
    if (showToast) {
      this.callbacks.onToast?.('已退出雪夜打雪仗模式，恢复自由观赏与全部建筑点击交互。');
    }
    return true;
  }

  private clearAllProjectilesAndDecals(): void {
    for (const b of this.balls) {
      this.group.remove(b.mesh);
    }
    this.balls = [];

    for (const d of this.decals) {
      this.group.remove(d.mesh);
      d.mat.dispose();
    }
    this.decals = [];

    this.counterBall.active = false;
    this.counterBall.mesh.visible = false;
    this.lensShakeTimer = 0;
  }

  private resetParticles(): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles[i].active = false;
      this.particleSizes[i] = 0;
      this.particlePositions[i * 3 + 1] = -100;
    }
    (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.particleGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }

  private handleResize = (): void => {
    this.resizeFrostCanvas();
    this.particleMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  };

  private resizeFrostCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.frostCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    this.frostCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.frostCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private updatePointerCoords(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.pointerScreen.x = clientX;
    this.pointerScreen.y = clientY;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    // Left mouse button (or touch primary) charges & throws snowballs; right button orbits camera freely!
    if (e.button !== 0) return;
    e.stopImmediatePropagation();

    this.pointerInside = true;
    this.updatePointerCoords(e.clientX, e.clientY);
    this.charging = true;
    this.charge = 0.22;
    this.chargeStartMs = performance.now();
    this.crosshairEl.classList.add('visible', 'charging');
    this.audio.playSnowballPack();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.active) return;

    // Interactive rub-to-melt lens frost whenever mouse sweeps across the viewport!
    if (this.frostActive) {
      this.rubFrostAt(e.clientX, e.clientY);
    }

    const target = e.target as HTMLElement | null;
    const overCanvas = target === this.domElement;
    if (overCanvas || this.charging) {
      this.pointerInside = true;
      this.updatePointerCoords(e.clientX, e.clientY);
      this.crosshairEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      this.crosshairEl.classList.add('visible');
    } else if (!this.charging) {
      this.pointerInside = false;
      this.crosshairEl.classList.remove('visible');
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.active || !this.charging) return;
    if (e.button !== 0 && e.type !== 'pointercancel') return;

    this.updatePointerCoords(e.clientX, e.clientY);
    const heldSec = (performance.now() - this.chargeStartMs) / 1000;
    // Quick click gives a snappy medium-power toss; holding scales smoothly up to 1.0 long-range lob
    const finalCharge = heldSec < 0.14 ? 0.56 : THREE.MathUtils.clamp(this.charge, 0.28, 1.0);

    this.charging = false;
    this.charge = 0;
    this.crosshairEl.classList.remove('charging');
    this.setCrosshairChargeVisual(0);
    this.arcGroup.visible = false;

    this.launchSnowball(finalCharge);
  };

  private handlePointerLeave = (): void => {
    if (!this.charging) {
      this.pointerInside = false;
      this.crosshairEl.classList.remove('visible');
    }
  };

  private setCrosshairChargeVisual(pct: number): void {
    const circ = 138.23;
    this.crosshairRingEl.style.strokeDashoffset = String(circ * (1 - THREE.MathUtils.clamp(pct, 0, 1)));
  }

  /** Computes hand-launch spawn position & ballistic initial velocity aimed cleanly at the pointer's 3D target */
  private computeLaunchKinematics(
    chargeVal: number,
    outSpawn: THREE.Vector3,
    outVel: THREE.Vector3
  ): SnowfightTargetKind | null {
    this.camera.updateMatrixWorld();
    this.tmpFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();
    this.tmpUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion).normalize();

    // Natural right-hand throwing offset below-right of the viewport lens
    outSpawn
      .copy(this.camera.position)
      .addScaledVector(this.tmpFwd, 0.82)
      .addScaledVector(this.tmpRight, 0.36)
      .addScaledVector(this.tmpUp, -0.26);

    this.lastTargetHitCheck.setFromCamera(this.pointerNdc, this.camera);
    const ray = this.lastTargetHitCheck.ray;

    // 1. Prioritize checking our 5 hero interactive target envelopes for effortless satisfying aim-assist
    let lockedKind: SnowfightTargetKind | null = null;
    let bestDist = Infinity;

    const specialCandidates: Array<{ obj: THREE.Object3D; kind: SnowfightTargetKind }> = [
      { obj: this.props.snowmanBodyHitMesh, kind: 'snowman' },
      { obj: this.props.snowmanNoseHitMesh, kind: 'snowman' },
      { obj: this.car.hitMesh, kind: 'car' },
      { obj: this.house.chimneyHitMesh, kind: 'chimney' },
      { obj: this.props.treeHitMesh, kind: 'tree' },
    ];
    for (const lampHit of this.props.lampHitMeshes) {
      specialCandidates.push({ obj: lampHit, kind: 'lamp' });
    }

    for (let i = 0; i < specialCandidates.length; i++) {
      this.targetHitBuf.length = 0;
      this.lastTargetHitCheck.intersectObject(specialCandidates[i].obj, false, this.targetHitBuf);
      if (this.targetHitBuf.length > 0 && this.targetHitBuf[0].distance < bestDist) {
        bestDist = this.targetHitBuf[0].distance;
        this.tmpAim.copy(this.targetHitBuf[0].point);
        lockedKind = specialCandidates[i].kind;
      }
    }

    // 2. Also sweep real exterior solid geometry (roofs, walls, snow ground) so aiming anywhere lands accurately
    const farPoint = this.tmpVec.copy(ray.origin).addScaledVector(ray.direction, 42);
    const solidHit = this.collider.sweepSegment(ray.origin, farPoint, 0.05, this.segHitBuf);
    if (solidHit && solidHit.distance < bestDist - 0.35) {
      // If a solid object stands clearly in front of a special hitbox, respect the closer solid surface
      bestDist = solidHit.distance;
      this.tmpAim.copy(solidHit.point);
      const inferred = this.classifyWorldPoint(solidHit.point, solidHit.tag);
      lockedKind = inferred ? inferred.kind : null;
    }

    if (!Number.isFinite(bestDist)) {
      this.tmpAim.copy(ray.origin).addScaledVector(ray.direction, 18 + chargeVal * 14);
    }

    // Solve exact parabolic initial velocity from spawn -> aim point based on charge speed
    const dist = outSpawn.distanceTo(this.tmpAim);
    const speedRef = THREE.MathUtils.lerp(13.2, 26.5, chargeVal);
    const flightTime = THREE.MathUtils.clamp(dist / speedRef, 0.22, 1.32);

    outVel.subVectors(this.tmpAim, outSpawn).divideScalar(flightTime);
    outVel.y += 0.5 * GRAVITY * flightTime;

    return lockedKind;
  }

  /** Identifies whether an impact point belongs to one of the 5 special snowfight targets */
  private classifyWorldPoint(point: THREE.Vector3, tag: string): { kind: SnowfightTargetKind; lampIdx: number } | null {
    // 1. Snowman (generous vertical cylinder around (-4.05, 0..2.3, 6.75))
    const smCenter = this.props.getSnowmanWorldCenter(this.tmpVec);
    if (
      Math.hypot(point.x - smCenter.x, point.z - smCenter.z) < 1.05 &&
      point.y >= -0.1 &&
      point.y <= 2.55
    ) {
      return { kind: 'snowman', lampIdx: -1 };
    }

    // 2. Vintage 1956 Sedan
    if (tag === 'car') {
      return { kind: 'car', lampIdx: -1 };
    }
    const carPos = this.car.group.position;
    if (Math.hypot(point.x - carPos.x, point.z - carPos.z) < 2.85 && point.y < 2.25) {
      return { kind: 'car', lampIdx: -1 };
    }

    // 3. Fieldstone Chimney (hero house right flank & top crown around x=4.92, z=-0.15, y=2.0..10.2)
    const chTop = this.house.chimneyTopWorld;
    if (
      Math.hypot(point.x - chTop.x, point.z - chTop.z) < 1.55 &&
      point.y >= 2.2 &&
      point.y <= chTop.y + 1.15
    ) {
      return { kind: 'chimney', lampIdx: -1 };
    }

    // 4. Cast-iron Streetlamps
    const lampPositions = this.props.getLampWorldPositions();
    for (let i = 0; i < lampPositions.length; i++) {
      const lp = lampPositions[i];
      if (Math.hypot(point.x - lp.x, point.z - lp.z) < 0.85 && point.y >= 0.4 && point.y <= 5.3) {
        return { kind: 'lamp', lampIdx: i };
      }
    }

    // 5. Yard Douglas Fir Christmas Tree (around (-6.9, 0..6.6, 2.75))
    const treeCenter = this.props.getTreeWorldCenter(this.tmpVec);
    const treeRad = THREE.MathUtils.lerp(2.35, 0.55, THREE.MathUtils.clamp(point.y / 6.3, 0, 1));
    if (
      Math.hypot(point.x - treeCenter.x, point.z - treeCenter.z) < treeRad &&
      point.y >= 0.35 &&
      point.y <= 6.7
    ) {
      return { kind: 'tree', lampIdx: -1 };
    }

    return null;
  }

  private launchSnowball(chargeVal: number): void {
    this.computeLaunchKinematics(chargeVal, this.tmpSpawn, this.tmpVel);

    const mesh = new THREE.Mesh(this.snowballGeo, this.snowballMat);
    mesh.position.copy(this.tmpSpawn);
    mesh.castShadow = true;
    const sc = THREE.MathUtils.lerp(0.92, 1.18, chargeVal);
    mesh.scale.setScalar(sc);
    this.group.add(mesh);

    this.balls.push({
      mesh,
      pos: this.tmpSpawn.clone(),
      prevPos: this.tmpSpawn.clone(),
      vel: this.tmpVel.clone(),
      spinAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      age: 0,
      maxAge: 2.8,
      trailAccum: 0,
    });

    this.totalThrows++;
    this.audio.playSnowballThrow(chargeVal);
    // Small puff of snow crystals off the throwing glove
    this.spawnSnowSpray(this.tmpSpawn, this.tmpFwd, 6, '#e2f0ff', 0.9);
  }

  private setCrosshairTag(key: string, html: string): void {
    if (this.lastCrosshairTagKey === key) return;
    this.lastCrosshairTagKey = key;
    this.crosshairTagEl.innerHTML = html;
  }

  private updateParabolaPreview(): void {
    if (!this.active || !this.pointerInside) {
      this.arcGroup.visible = false;
      this.crosshairEl.classList.remove('locked');
      this.setCrosshairTag('', '');
      return;
    }

    const previewCharge = this.charging ? this.charge : 0.56;
    const locked = this.computeLaunchKinematics(previewCharge, this.tmpSpawn, this.tmpVel);

    // Update brass crosshair target lock badge
    if (locked) {
      const meta = TARGET_MAP[locked];
      this.crosshairEl.classList.add('locked');
      const extra = locked === 'snowman' ? ` · 怒气 ${this.snowmanAnger}/3` : '';
      const key = `${locked}:${extra}`;
      this.setCrosshairTag(key, `${meta.icon}<span>${meta.label}${extra}</span>`);
    } else {
      this.crosshairEl.classList.remove('locked');
      if (this.charging) {
        this.setCrosshairTag('charging', `<span>蓄力投掷中…</span>`);
      } else {
        this.setCrosshairTag('', '');
      }
    }

    // Show full dotted 3D parabola while charging (or subtle preview dots when hovering a hero target)
    const showArc = this.charging || locked !== null;
    this.arcGroup.visible = showArc;
    if (!showArc) return;

    const dotMat = locked ? this.arcDotMatLocked : this.arcDotMatNormal;
    this.landingRingMat.color.set(locked ? '#ffda88' : '#cfe8ff');

    let hitFound = false;
    const stepDt = 0.052;
    this.tmpPrev.copy(this.tmpSpawn);

    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      const dot = this.arcDots[i];
      if (hitFound) {
        dot.visible = false;
        continue;
      }

      const t = (i + 1) * stepDt;
      this.tmpCurr.set(
        this.tmpSpawn.x + this.tmpVel.x * t,
        this.tmpSpawn.y + this.tmpVel.y * t - 0.5 * GRAVITY * t * t,
        this.tmpSpawn.z + this.tmpVel.z * t
      );

      const hit = this.collider.sweepSegment(this.tmpPrev, this.tmpCurr, 0.09, this.segHitBuf);
      if (hit) {
        hitFound = true;
        dot.visible = false;
        this.landingRing.visible = true;
        this.landingRing.position.copy(hit.point).addScaledVector(hit.normal, 0.035);
        this.tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.normal);
        this.landingRing.quaternion.copy(this.tmpQuat);
        const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.12;
        this.landingRing.scale.setScalar(pulse * (locked ? 1.25 : 0.9));
      } else {
        dot.material = dotMat;
        dot.position.copy(this.tmpCurr);
        const u = i / ARC_DOT_COUNT;
        const sc = (this.charging ? 1.0 : 0.65) * THREE.MathUtils.lerp(0.65, 1.22, Math.sin(u * Math.PI));
        dot.scale.setScalar(sc);
        dot.visible = true;
        this.tmpPrev.copy(this.tmpCurr);
      }
    }

    if (!hitFound) {
      this.landingRing.visible = false;
    }
  }

  /** Tests fast projectile step against special hit envelopes first, then solid exterior geometry */
  private resolveSnowballImpact(from: THREE.Vector3, to: THREE.Vector3): {
    point: THREE.Vector3;
    normal: THREE.Vector3;
    special: { kind: SnowfightTargetKind; lampIdx: number } | null;
    tag: string;
  } | null {
    // 1. Check solid exterior collider
    const solidHit = this.collider.sweepSegment(from, to, 0.11, this.segHitBuf);
    let bestDist = solidHit ? solidHit.distance : Infinity;
    let hitPoint = solidHit ? solidHit.point.clone() : null;
    let hitNormal = solidHit ? solidHit.normal.clone() : null;
    let hitTag: string = solidHit ? solidHit.tag : 'ground';
    let special = solidHit ? this.classifyWorldPoint(solidHit.point, solidHit.tag) : null;

    // 2. Also test forgiving special hitboxes (chimney crown, snowman head, streetlamp lantern, tree boughs)
    this.tmpVec.subVectors(to, from);
    const segLen = this.tmpVec.length();
    if (segLen > 1e-4) {
      this.tmpVec.multiplyScalar(1 / segLen);
      this.lastTargetHitCheck.set(from, this.tmpVec);
      this.lastTargetHitCheck.near = 0;
      this.lastTargetHitCheck.far = segLen + 0.14;

      const checks: Array<{ obj: THREE.Object3D; kind: SnowfightTargetKind; lampIdx: number }> = [
        { obj: this.props.snowmanBodyHitMesh, kind: 'snowman', lampIdx: -1 },
        { obj: this.props.snowmanNoseHitMesh, kind: 'snowman', lampIdx: -1 },
        { obj: this.house.chimneyHitMesh, kind: 'chimney', lampIdx: -1 },
        { obj: this.car.hitMesh, kind: 'car', lampIdx: -1 },
        { obj: this.props.treeHitMesh, kind: 'tree', lampIdx: -1 },
      ];
      this.props.lampHitMeshes.forEach((m, idx) => checks.push({ obj: m, kind: 'lamp', lampIdx: idx }));

      for (let i = 0; i < checks.length; i++) {
        this.targetHitBuf.length = 0;
        this.lastTargetHitCheck.intersectObject(checks[i].obj, false, this.targetHitBuf);
        if (this.targetHitBuf.length > 0) {
          const h = this.targetHitBuf[0];
          if (h.distance < bestDist + 0.25) {
            bestDist = h.distance;
            hitPoint = h.point.clone();
            hitNormal = this.tmpVec.clone().negate();
            hitTag = checks[i].kind;
            special = { kind: checks[i].kind, lampIdx: checks[i].lampIdx };
          }
        }
      }
    }

    if (!hitPoint || !hitNormal) return null;
    return { point: hitPoint, normal: hitNormal, special, tag: hitTag };
  }

  private handleSnowballImpact(
    point: THREE.Vector3,
    normal: THREE.Vector3,
    special: { kind: SnowfightTargetKind; lampIdx: number } | null
  ): void {
    // Default crisp snow burst + melt-away snow splat decal on surface
    this.spawnSnowSpray(point, normal, special ? 26 : 18, '#eef6ff', special ? 1.25 : 1.0);
    this.spawnSnowDecal(point, normal, special?.kind === 'car' ? 0.42 : 0.36);

    if (!special) {
      this.audio.playSnowballImpact('snow');
      return;
    }

    this.totalHits++;
    const kind = special.kind;
    const isFirst = !this.discoveredTargets.has(kind);
    if (isFirst) {
      this.discoveredTargets.add(kind);
    }
    const justGrandSlam = !this.grandSlamReached && this.discoveredTargets.size === TARGET_LIST.length;
    if (justGrandSlam) {
      this.grandSlamReached = true;
    }

    switch (kind) {
      case 'car': {
        this.car.triggerSnowballHit();
        this.smoke.triggerExhaustBurst();
        this.audio.playSnowballImpact('metal');
        this.audio.playCarAlarmBeep();
        this.spawnFloatingCallout(point, '🚗 哔哔！双闪防盗报警响啦！', 'gold');
        break;
      }
      case 'lamp': {
        this.props.triggerLampHit(special.lampIdx >= 0 ? special.lampIdx : 0);
        this.audio.playSnowballImpact('iron');
        const lamps = this.props.getLampWorldPositions();
        const lanternTop = lamps[special.lampIdx >= 0 ? special.lampIdx : 0] ?? point;
        this.spawnFallingSnowShower(lanternTop, 28, 0.55, '#ffe8b8');
        this.spawnFloatingCallout(point, '🏮 叮咚！震落了一顶暖黄路灯雪帽！', 'gold');
        break;
      }
      case 'chimney': {
        this.smoke.spawnSmokeRings(4, 1.38);
        this.callbacks.onChimneyBurst?.();
        this.audio.playSnowballImpact('stone');
        this.audio.playChimneySparkBurst();
        this.spawnChimneyEmbers(this.house.chimneyTopWorld, 56);
        this.spawnFloatingCallout(this.house.chimneyTopWorld, '🧱 呼呼！烟囱反喷圣诞暖火星！', 'warm');
        break;
      }
      case 'tree': {
        const nextPattern = this.props.triggerTreeSnowShake();
        this.audio.playSnowballImpact('pine');
        const treeCenter = this.props.getTreeWorldCenter(new THREE.Vector3());
        this.spawnFallingSnowShower(treeCenter.clone().add(new THREE.Vector3(0, 0.8, 0)), 62, 1.85, '#e6f5ff');
        this.spawnFloatingCallout(point, `🎄 簌簌落雪！彩灯切换为「${nextPattern}」`, 'gold');
        break;
      }
      case 'snowman': {
        this.handleSnowmanHit(point);
        break;
      }
    }

    this.renderTargetBadges();
    this.syncHudCounters();
    this.callbacks.onTargetHit?.(kind, isFirst, this.discoveredTargets.size, justGrandSlam);

    if (isFirst) {
      const chip = this.hudBadgesEl.querySelector<HTMLElement>(`[data-sf-target="${kind}"]`);
      if (chip) {
        const rect = chip.getBoundingClientRect();
        if (rect.width > 0) {
          uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5, 'gold', 7);
        }
      }
    }

    if (justGrandSlam) {
      this.audio.playAirdropFanfare('S');
      this.hudGrandSlamEl.classList.add('visible');
      requestAnimationFrame(() => {
        const rect = this.hudGrandSlamEl.getBoundingClientRect();
        if (rect.width > 0) {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          uiMotion.spawnSparkBurst(cx - rect.width * 0.22, cy, 'gold', 9);
          uiMotion.spawnSparkBurst(cx + rect.width * 0.22, cy, 'ice', 9);
        }
      });
    }
  }

  private handleSnowmanHit(hitPoint: THREE.Vector3): void {
    this.audio.playSnowballImpact('snow');
    if (this.counterBall.active) {
      // Already launching a giant revenge snowball!
      this.props.triggerSnowmanHit(3);
      this.showSnowmanTaunt(this.pickSnowmanTaunt('rage'));
      return;
    }

    this.snowmanAnger = Math.min(3, this.snowmanAnger + 1);
    const level = this.snowmanAnger as 1 | 2 | 3;
    this.props.triggerSnowmanHit(level);
    this.audio.playSnowmanGasp(level);

    if (level === 1) {
      this.showSnowmanTaunt(this.pickSnowmanTaunt('hit1'));
      this.spawnFloatingCallout(hitPoint, '⛄ 哎哟！砸歪了我的礼帽！', 'ice');
    } else if (level === 2) {
      this.showSnowmanTaunt(this.pickSnowmanTaunt('hit2'));
      this.spawnFloatingCallout(hitPoint, '⛄ 警告！再砸一球我可要反击啦！', 'warm');
    } else {
      // 3rd hit: SNOWMAN RAGE COUNTER-THROW right into your lens!
      this.showSnowmanTaunt(this.pickSnowmanTaunt('rage'));
      this.spawnFloatingCallout(hitPoint, '🔥 雪人暴走反击！接招——', 'rage');
      this.triggerSnowmanCounterThrow();
    }
  }

  private pickSnowmanTaunt(stage: 'hit1' | 'hit2' | 'rage' | 'splat'): string {
    const cfg = getSurpriseConfig();
    const list = cfg.snowmanTaunts.filter((s) => s.trim().length > 0);
    if (list.length === 0) {
      return stage === 'rage'
        ? '别跑！接我一记北极特供超大号贴脸雪球！'
        : '哎哟！居然拿雪球偷袭本大爷！';
    }
    if (stage === 'rage' && list.length >= 3) return list[2];
    if (stage === 'splat' && list.length >= 6) return list[5];
    if (stage === 'hit2' && list.length >= 5) return list[4];
    const line = list[this.tauntCursor % list.length];
    this.tauntCursor++;
    return line;
  }

  private triggerSnowmanCounterThrow(): void {
    const origin = this.props.getSnowmanThrowOrigin(new THREE.Vector3());
    this.counterBall.active = true;
    this.counterBall.phase = 'windup';
    this.counterBall.timer = 0;
    this.counterBall.startPos.copy(origin);
    this.counterBall.mesh.position.copy(origin);
    this.counterBall.mesh.scale.setScalar(0.18);
    this.counterBall.mesh.visible = true;
    this.counterBall.trailAccum = 0;
  }

  /** Renders intricate crystalline frost splatters onto the full-screen canvas for interactive wiping */
  private triggerLensFrostSplat(): void {
    this.frostActive = true;
    this.frostAge = 0;
    this.frostClearedEnergy = 0;
    this.lensShakeTimer = 0.42;

    this.audio.playSnowballScreenSplat();
    this.showSnowmanTaunt(this.pickSnowmanTaunt('splat'));

    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = this.frostCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    // 1. Subtle translucent frosty vignette around viewport edges
    const edgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.24, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    edgeGrad.addColorStop(0, 'rgba(218, 236, 255, 0.08)');
    edgeGrad.addColorStop(0.62, 'rgba(210, 232, 255, 0.28)');
    edgeGrad.addColorStop(1, 'rgba(198, 224, 252, 0.62)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Central giant impact snow splat + 4 radial satellite bursts
    const splats = [
      { x: w * 0.5 + (Math.random() - 0.5) * 90, y: h * 0.48 + (Math.random() - 0.5) * 60, r: Math.min(w, h) * 0.25 },
      { x: w * 0.34, y: h * 0.36, r: Math.min(w, h) * 0.14 },
      { x: w * 0.66, y: h * 0.58, r: Math.min(w, h) * 0.16 },
      { x: w * 0.42, y: h * 0.66, r: Math.min(w, h) * 0.11 },
      { x: w * 0.64, y: h * 0.32, r: Math.min(w, h) * 0.11 },
    ];

    for (const s of splats) {
      const sg = ctx.createRadialGradient(s.x, s.y, s.r * 0.06, s.x, s.y, s.r);
      sg.addColorStop(0, 'rgba(248, 252, 255, 0.90)');
      sg.addColorStop(0.42, 'rgba(234, 245, 255, 0.76)');
      sg.addColorStop(0.78, 'rgba(208, 230, 252, 0.36)');
      sg.addColorStop(1, 'rgba(195, 222, 250, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();

      // Delicate crystalline fern / snowflake dendrites radiating from each splat
      this.drawFrostDendrites(ctx, s.x, s.y, s.r * 0.92, 7 + Math.floor(Math.random() * 4));
    }

    // 3. Scattered ice droplets & powdery flakes
    for (let i = 0; i < 65; i++) {
      const rx = w * (0.14 + Math.random() * 0.72);
      const ry = h * (0.12 + Math.random() * 0.76);
      const rr = 2 + Math.random() * 11;
      const g = ctx.createRadialGradient(rx, ry, 0.4, rx, ry, rr);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.84)');
      g.addColorStop(1, 'rgba(214, 236, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }

    this.frostCanvas.style.opacity = '1';
    this.frostCanvas.classList.add('visible');
    this.frostPromptEl.classList.add('visible');

    // Reset anger after delivering the sweet revenge
    this.snowmanAnger = 0;
    this.syncHudCounters();
    this.callbacks.onSnowmanRevengeSplat?.();
  }

  private drawFrostDendrites(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    maxR: number,
    branches: number
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 250, 255, 0.62)';
    ctx.lineCap = 'round';
    for (let i = 0; i < branches; i++) {
      const ang = (i / branches) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const len = maxR * (0.65 + Math.random() * 0.55);
      const x1 = cx + Math.cos(ang) * len;
      const y1 = cy + Math.sin(ang) * len;
      ctx.lineWidth = 1.6 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // 3 pairs of delicate crystalline side needles per branch
      for (let k = 1; k <= 3; k++) {
        const frac = k * 0.27;
        const bx = cx + Math.cos(ang) * len * frac;
        const by = cy + Math.sin(ang) * len * frac;
        const subLen = len * 0.22 * (1.2 - frac * 0.55);
        ctx.lineWidth = 1.1;
        for (const side of [-1, 1]) {
          const sa = ang + side * 0.62;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(sa) * subLen, by + Math.sin(sa) * subLen);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private rubFrostAt(x: number, y: number): void {
    const ctx = this.frostCtx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const r = 64;
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    g.addColorStop(0.65, 'rgba(0, 0, 0, 0.55)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.frostClearedEnergy += 0.045;
    const now = performance.now();
    if (now - this.lastRubSoundMs > 110) {
      this.lastRubSoundMs = now;
      this.audio.playFrostRub();
    }
  }

  private clearFrostImmediate(): void {
    this.frostActive = false;
    this.frostAge = 0;
    this.frostClearedEnergy = 0;
    this.frostCanvas.classList.remove('visible');
    this.frostCanvas.style.opacity = '0';
    this.frostPromptEl.classList.remove('visible');
    this.frostCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  // ---- Particle & Decal Spawners ----

  private allocParticle(): ParticleSlot | null {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  private spawnSnowSpray(
    origin: THREE.Vector3,
    normal: THREE.Vector3,
    count: number,
    hexColor: string,
    speedScale = 1.0
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.allocParticle();
      if (!p) break;
      p.active = true;
      p.pos.copy(origin);
      p.vel
        .set(Math.random() - 0.5, Math.random() * 0.7 + 0.15, Math.random() - 0.5)
        .normalize()
        .addScaledVector(normal, 0.85)
        .normalize()
        .multiplyScalar((1.6 + Math.random() * 3.4) * speedScale);
      p.color.set(hexColor);
      p.size = 0.24 + Math.random() * 0.34;
      p.age = 0;
      p.maxAge = 0.45 + Math.random() * 0.5;
      p.gravity = 5.4;
      p.drag = 0.94;
    }
  }

  private spawnFallingSnowShower(origin: THREE.Vector3, count: number, spread: number, hexColor: string): void {
    for (let i = 0; i < count; i++) {
      const p = this.allocParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      p.active = true;
      p.pos.set(
        origin.x + Math.cos(ang) * r,
        origin.y + (Math.random() - 0.4) * spread * 0.85,
        origin.z + Math.sin(ang) * r
      );
      p.vel.set(
        Math.cos(ang) * (0.4 + Math.random() * 1.0),
        0.5 + Math.random() * 1.1,
        Math.sin(ang) * (0.4 + Math.random() * 1.0)
      );
      p.color.set(hexColor);
      p.size = 0.22 + Math.random() * 0.32;
      p.age = 0;
      p.maxAge = 1.15 + Math.random() * 0.95;
      p.gravity = 1.9;
      p.drag = 0.975;
    }
  }

  private spawnChimneyEmbers(origin: THREE.Vector3, count: number): void {
    const palette = ['#ffcb6b', '#ff8c42', '#ff5e4d', '#ffe5a8'];
    for (let i = 0; i < count; i++) {
      const p = this.allocParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.65 + Math.random() * 2.1;
      p.active = true;
      p.pos.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        origin.y + 0.12,
        origin.z + (Math.random() - 0.5) * 0.45
      );
      p.vel.set(Math.cos(ang) * spd, 3.2 + Math.random() * 4.4, Math.sin(ang) * spd);
      p.color.set(palette[i % palette.length]);
      p.size = 0.26 + Math.random() * 0.32;
      p.age = 0;
      p.maxAge = 0.9 + Math.random() * 0.85;
      p.gravity = 2.6;
      p.drag = 0.965;
    }
  }

  private spawnTrailSpark(origin: THREE.Vector3, hexColor: string, size = 0.22): void {
    const p = this.allocParticle();
    if (!p) return;
    p.active = true;
    p.pos.copy(origin);
    p.vel.set((Math.random() - 0.5) * 0.55, (Math.random() - 0.3) * 0.45, (Math.random() - 0.5) * 0.55);
    p.color.set(hexColor);
    p.size = size;
    p.age = 0;
    p.maxAge = 0.36 + Math.random() * 0.22;
    p.gravity = 1.4;
    p.drag = 0.95;
  }

  private spawnSnowDecal(point: THREE.Vector3, normal: THREE.Vector3, scale: number): void {
    while (this.decals.length >= MAX_PATCH_DECALS) {
      const old = this.decals.shift()!;
      this.group.remove(old.mesh);
      old.mat.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.patchTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(this.patchGeo, mat);
    mesh.position.copy(point).addScaledVector(normal, 0.025);
    this.tmpQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    mesh.quaternion.copy(this.tmpQuat);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(scale);
    this.group.add(mesh);
    this.decals.push({ mesh, mat, age: 0, maxAge: 3.4, baseScale: scale });
  }

  // ---- HUD & Comic Bubble Helpers ----

  private renderTargetBadges(): void {
    this.hudBadgesEl.innerHTML = TARGET_LIST.map((t) => {
      const done = this.discoveredTargets.has(t.kind);
      return `
        <span class="sf-target-chip ${done ? 'done' : ''}" data-sf-target="${t.kind}" title="${t.label}${done ? '（已命中）' : '（待击中）'}">
          <span class="sf-t-icon">${t.icon}</span>
          <span class="sf-t-name">${t.shortLabel}</span>
          ${done ? `<span class="sf-t-check">${UI_ICONS.check}</span>` : ''}
        </span>
      `;
    }).join('');
  }

  private syncHudCounters(): void {
    this.hudHitsEl.textContent = String(this.totalHits);
    this.hudAngerEl.textContent = `${this.snowmanAnger}/3`;
    const pill = this.hudBarEl.querySelector('.sf-anger-pill');
    pill?.classList.toggle('hot', this.snowmanAnger >= 2);
  }

  private showSnowmanTaunt(text: string): void {
    const safeText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    this.tauntBubbleEl.innerHTML = `<span class="sf-taunt-who">${UI_ICONS.snowman}<span>庭院雪人</span></span><p>${safeText}</p>`;
    this.tauntBubbleEl.style.opacity = '';
    this.tauntBubbleEl.classList.remove('behind');
    this.tauntBubbleEl.classList.add('visible');
    this.tauntTimer = 3.2;
    this.positionSnowmanTaunt();
  }

  private clearTauntBubble(): void {
    this.tauntTimer = 0;
    this.tauntBubbleEl.classList.remove('visible', 'behind');
    this.tauntBubbleEl.style.opacity = '';
  }

  private positionSnowmanTaunt(): void {
    if (this.tauntTimer <= 0) return;
    const headPos = this.props.getSnowmanWorldCenter(this.tmpVec);
    headPos.y += 1.28;
    headPos.project(this.camera);
    if (headPos.z > 1) {
      this.tauntBubbleEl.classList.add('behind');
      return;
    }
    this.tauntBubbleEl.classList.remove('behind');
    const sx = THREE.MathUtils.clamp((headPos.x * 0.5 + 0.5) * window.innerWidth, 130, window.innerWidth - 130);
    const sy = THREE.MathUtils.clamp((-headPos.y * 0.5 + 0.5) * window.innerHeight, 92, window.innerHeight - 160);
    this.tauntBubbleEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
  }

  private spawnFloatingCallout(worldPos: THREE.Vector3, text: string, tone: 'gold' | 'warm' | 'ice' | 'rage'): void {
    const p = worldPos.clone().project(this.camera);
    const sx = THREE.MathUtils.clamp((p.x * 0.5 + 0.5) * window.innerWidth, 110, window.innerWidth - 110);
    const sy = THREE.MathUtils.clamp((-p.y * 0.5 + 0.5) * window.innerHeight, 96, window.innerHeight - 130);
    const el = document.createElement('div');
    el.className = `sf-float-callout tone-${tone}`;
    el.textContent = text;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    this.floatLayerEl.appendChild(el);
    window.setTimeout(() => el.remove(), 1450);
  }

  // ---- Per-Frame Update ----

  update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Charge progression & live 3D parabola prediction
    if (this.active) {
      if (this.charging) {
        this.charge = Math.min(1.0, this.charge + safeDt * 1.15);
        this.setCrosshairChargeVisual(this.charge);
      }
      this.updateParabolaPreview();
    }

    // 2. Player thrown snowballs physics + collision
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.age += safeDt;
      b.prevPos.copy(b.pos);
      b.vel.y -= GRAVITY * safeDt;
      b.pos.addScaledVector(b.vel, safeDt);
      b.mesh.position.copy(b.pos);
      b.mesh.rotateOnAxis(b.spinAxis, safeDt * 11);

      b.trailAccum += safeDt;
      if (b.trailAccum >= 0.022) {
        b.trailAccum = 0;
        this.spawnTrailSpark(b.pos, '#e8f4ff', 0.2);
      }

      const impact = this.resolveSnowballImpact(b.prevPos, b.pos);
      if (impact || b.age >= b.maxAge || b.pos.y < -3) {
        if (impact) {
          this.handleSnowballImpact(impact.point, impact.normal, impact.special);
        }
        this.group.remove(b.mesh);
        this.balls.splice(i, 1);
      }
    }

    // 3. Snowman giant counter-throw snowball flight into camera lens!
    if (this.counterBall.active) {
      const cb = this.counterBall;
      cb.timer += safeDt;

      if (cb.phase === 'windup') {
        const u = Math.min(1, cb.timer / cb.windupDur);
        const origin = this.props.getSnowmanThrowOrigin(this.tmpVec);
        cb.startPos.copy(origin);
        cb.mesh.position.copy(origin).add(new THREE.Vector3(0, Math.sin(u * Math.PI) * 0.25, 0));
        cb.mesh.scale.setScalar(THREE.MathUtils.lerp(0.2, 1.05, u));
        cb.mesh.rotation.x += safeDt * 9;
        if (cb.timer >= cb.windupDur) {
          cb.phase = 'flying';
          cb.timer = 0;
          cb.ctrlPos
            .copy(cb.startPos)
            .lerp(this.camera.position, 0.5)
            .add(new THREE.Vector3(0, 1.85, 0));
        }
      } else {
        const u = Math.min(1, cb.timer / cb.flightDur);
        // Accelerate menacingly toward the player's current camera lens!
        const ease = u * u * (1.25 - 0.25 * u);
        this.tmpFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const lensTarget = this.tmpAim.copy(this.camera.position).addScaledVector(this.tmpFwd, 0.36);

        const inv = 1 - ease;
        cb.mesh.position.set(
          inv * inv * cb.startPos.x + 2 * inv * ease * cb.ctrlPos.x + ease * ease * lensTarget.x,
          inv * inv * cb.startPos.y + 2 * inv * ease * cb.ctrlPos.y + ease * ease * lensTarget.y,
          inv * inv * cb.startPos.z + 2 * inv * ease * cb.ctrlPos.z + ease * ease * lensTarget.z
        );
        cb.mesh.scale.setScalar(THREE.MathUtils.lerp(1.05, 1.85, ease));
        cb.mesh.rotation.x += safeDt * 18;
        cb.mesh.rotation.y += safeDt * 13;

        cb.trailAccum += safeDt;
        if (cb.trailAccum >= 0.018) {
          cb.trailAccum = 0;
          this.spawnTrailSpark(cb.mesh.position, '#a8dcff', 0.34);
        }

        if (u >= 1) {
          cb.active = false;
          cb.mesh.visible = false;
          this.triggerLensFrostSplat();
        }
      }
    }

    // 4. Subtle camera splat impact recoil
    if (this.lensShakeTimer > 0) {
      this.lensShakeTimer = Math.max(0, this.lensShakeTimer - safeDt);
      const env = this.lensShakeTimer / 0.42;
      this.camera.rotation.z += Math.sin(elapsed * 44) * 0.016 * env * env;
    }

    // 5. Lens frost natural melt & wipe-accelerated vanish
    if (this.frostActive) {
      this.frostAge += safeDt * (1 + this.frostClearedEnergy * 0.85);
      const lifeRatio = this.frostAge / this.frostMaxAge;
      if (lifeRatio >= 1) {
        this.clearFrostImmediate();
      } else {
        const fadeStart = 0.58;
        const opacity =
          lifeRatio < fadeStart
            ? Math.max(0.15, 1 - this.frostClearedEnergy * 0.25)
            : (1 - (lifeRatio - fadeStart) / (1 - fadeStart)) * Math.max(0.25, 1 - this.frostClearedEnergy * 0.25);
        this.frostCanvas.style.opacity = String(THREE.MathUtils.clamp(opacity, 0, 1));
      }
    }

    // 6. Snowman floating comic taunt bubble tracking
    if (this.tauntTimer > 0) {
      this.tauntTimer -= safeDt;
      if (this.tauntTimer <= 0) {
        this.clearTauntBubble();
      } else {
        this.positionSnowmanTaunt();
      }
    }

    // 7. Surface snow splat decals gently melting away
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.age += safeDt;
      if (d.age >= d.maxAge) {
        this.group.remove(d.mesh);
        d.mat.dispose();
        this.decals.splice(i, 1);
      } else if (d.age > d.maxAge * 0.62) {
        const fade = 1 - (d.age - d.maxAge * 0.62) / (d.maxAge * 0.38);
        d.mat.opacity = 0.9 * fade;
        d.mesh.scale.setScalar(d.baseScale * (0.55 + 0.45 * fade));
      }
    }

    // 8. GPU particle pool update
    let anyDirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.particleSizes[i] = 0;
        this.particlePositions[i * 3 + 1] = -100;
        continue;
      }
      p.vel.y -= p.gravity * safeDt;
      p.vel.multiplyScalar(Math.pow(p.drag, safeDt * 60));
      p.pos.addScaledVector(p.vel, safeDt);

      const u = p.age / p.maxAge;
      const env = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
      this.particlePositions[i * 3] = p.pos.x;
      this.particlePositions[i * 3 + 1] = p.pos.y;
      this.particlePositions[i * 3 + 2] = p.pos.z;
      this.particleColors[i * 3] = p.color.r * env;
      this.particleColors[i * 3 + 1] = p.color.g * env;
      this.particleColors[i * 3 + 2] = p.color.b * env;
      this.particleSizes[i] = p.size * (0.45 + 0.7 * env);
    }

    if (anyDirty) {
      (this.particleGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** 一键重置打雪仗命中目标与大满贯记录 */
  resetProgressForGifting(): void {
    this.totalThrows = 0;
    this.totalHits = 0;
    this.discoveredTargets.clear();
    this.grandSlamReached = false;
    this.snowmanAnger = 0;
    this.renderTargetBadges();
    this.syncHudCounters();
  }

  getStats(): { throws: number; hits: number; discovered: number; grandSlam: boolean } {
    return {
      throws: this.totalThrows,
      hits: this.totalHits,
      discovered: this.discoveredTargets.size,
      grandSlam: this.grandSlamReached,
    };
  }

  dispose(): void {
    this.stop(false);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('resize', this.handleResize);

    this.uiLayer.remove();
    this.snowballGeo.dispose();
    this.snowballMat.dispose();
    this.counterBallMat.dispose();
    this.patchGeo.dispose();
    this.patchTex.dispose();
    this.arcDotMatNormal.dispose();
    this.arcDotMatLocked.dispose();
    this.landingRingMat.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
  }
}
