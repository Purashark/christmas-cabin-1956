import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { ProceduralTextureLibrary } from '../../materials/ProceduralTextures';
import { findNamedNode, type AssetLoader } from '../../core/AssetLoader';
import { createPineFrondClusterGeometry } from '../geometry/HighDetailBuilders';
import { getAuroraPaletteMeta, type AuroraPaletteId } from './InteriorAtmosphere';

export type WindowStage = 0 | 1 | 2 | 3;

/**
 * 幕二窗外 2.5D 绿幕视频贴片集中微调配置
 * 素材实测：1920×1080 (16:9), 24fps, 4.0s；四角实测绿幕均值 RGB ≈ (32, 240, 26)
 * 礼袋内深绿礼盒实测 RGB ≈ (44, 79, 18)，通过亮度 + 绿通道优势双门限保护避免误抠
 */
export const FINALE_SLEIGH_CHROMA_CONFIG = {
  /** 绿幕视频路径（置于 public/assets/video/） */
  videoUrl: '/assets/video/santa_sleigh_window.mp4',
  /** 校准后的亮绿幕背景基准色（sRGB 0..1，对应 RGB 32, 240, 26） */
  uKeyColor: [0.125, 0.941, 0.102] as readonly [number, number, number],
  /** YCbCr 色度距离抠像阈值（越小越保守，越大抠除越彻底） */
  uSimilarity: 0.285,
  /** 抠像边缘平滑羽化带宽 */
  uSmoothness: 0.145,
  /** 边缘去绿溢（Despill）强度（0..1） */
  uSpill: 0.96,
  /** 深绿礼盒保护：像素 G 通道亮度低于此值时不触发绿幕抠除 */
  uMinGreenLuma: 0.26,
  /** 深绿礼盒保护：像素 G - max(R, B) 低于此值时不触发绿幕抠除 */
  uMinGreenExcess: 0.11,
  /** 贴片左右边缘柔和淡入淡出宽度（UV 占比） */
  uEdgeFadeX: 0.065,
  /** 贴片上下边缘柔和淡入淡出宽度（UV 占比） */
  uEdgeFadeY: 0.055,
  /** 1956 暗调整体压暗系数（收敛偏亮素材，马灯与鲁道夫红鼻自动豁免） */
  uBrightness: 0.78,
  /** 混入窗外冷蓝夜色比例（建议 0.12~0.16） */
  uNightTintStrength: 0.14,
  /** 窗外深冷蓝夜色融合基色（Linear 空间） */
  uNightTintColor: [0.055, 0.125, 0.275] as readonly [number, number, number],
  /** 车头暖黄马灯与鲁道夫红鼻明亮度保护强度（0..1） */
  uWarmGlowProtect: 0.92,
  /** 贴片宽（m），高度按 16:9 原比例计算，配合窗外 3.8~4.5m 纵深完整落入通透窗格 */
  planeWidth: 3.38,
  /** 视频原始宽高比（1920 / 1080） */
  videoAspect: 1920 / 1080,
} as const;

function resolveFinaleSleighVideoUrl(rawUrl: string): string {
  if (/^(?:https?:|data:|blob:)/i.test(rawUrl)) return rawUrl;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanPath = rawUrl.replace(/^\/+/, '');
  return base ? `${base}/${cleanPath}` : `/${cleanPath}`;
}

export interface LivingRoomHandles {
  group: THREE.Group;
  fireplaceOrigin: THREE.Vector3;
  fireplaceHitMesh: THREE.Object3D;
  windowHitMesh: THREE.Object3D;
  returnDoorHitMesh: THREE.Object3D;
  floorLampHitMesh: THREE.Object3D;
  clockHitMesh: THREE.Object3D;
  pianoHitMesh: THREE.Object3D;
  candleHitMeshes: THREE.Object3D[];
  candleLights: THREE.PointLight[];
  toggleCandle: (index: number) => boolean;
  setCandleWind: (strength: number) => void;
  extinguishAllMantelCandles: () => void;
  relightAllMantelCandles: () => void;
  areMantelCandlesLit: () => boolean;
  getMantelCenterWorldPos: () => THREE.Vector3;
  getCandleWorldPos: (index: number) => THREE.Vector3;
  triggerWindowStage: () => WindowStage;
  resetWindowStage: () => void;
  getWindowStage: () => WindowStage;
  getWindowAuroraLevel: () => number;
  setAuroraStyle: (palette: AuroraPaletteId, overrideIntensity: number | null) => void;
  setFinaleWindowCinema: (active: boolean, auroraBoost?: number) => void;
  triggerFinaleHeroSleighPass: (durationSec?: number) => void;
  stopFinaleHeroSleighPass: () => void;
  setFinaleSleighVideoPaused: (paused: boolean) => void;
  getFinaleHeroSleighState: () => {
    active: boolean;
    progress: number;
    worldPos: THREE.Vector3;
    windowCenterWorld: THREE.Vector3;
  };
  triggerMidnightClock: () => void;
  triggerPianoPlay: () => void;
  pulsePianoKeyNote: (normalizedX?: number) => void;
  getPianoKeysWorldPos: () => THREE.Vector3;
  setCandleModeVisual: (blend: number) => void;
  update: (dt: number, elapsed: number) => void;
  disposeExtra?: () => void;
}

/** Smooth radial-gradient moon & halo texture with zero hard polygon edges */
function createSoftMoonTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer atmospheric blue-silver moon halo (100% smooth radial falloff to 0)
  const halo = ctx.createRadialGradient(half, half, 4, half, half, half);
  halo.addColorStop(0.0, 'rgba(246, 251, 255, 0.95)');
  halo.addColorStop(0.13, 'rgba(222, 238, 255, 0.78)');
  halo.addColorStop(0.24, 'rgba(176, 212, 255, 0.34)');
  halo.addColorStop(0.48, 'rgba(128, 178, 248, 0.12)');
  halo.addColorStop(0.76, 'rgba(92, 144, 224, 0.03)');
  halo.addColorStop(1.0, 'rgba(70, 120, 210, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Deep blue-black distant evergreen pine treeline silhouette for exterior window depth */
function createDistantPineSilhouetteTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawOrganicPine = (cx: number, baseY: number, height: number, width: number, fill: string, tiers: number) => {
    ctx.fillStyle = fill;
    // Trunk
    ctx.fillRect(cx - width * 0.055, baseY - height * 0.16, width * 0.11, height * 0.18);
    for (let t = 0; t < tiers; t++) {
      const frac = t / tiers;
      const topY = baseY - height * (0.34 + frac * 0.66);
      const botY = baseY - height * (0.08 + frac * 0.56);
      const halfW = width * (0.54 - frac * 0.36);
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.quadraticCurveTo(cx - halfW * 0.42, (topY + botY) * 0.55, cx - halfW, botY);
      ctx.quadraticCurveTo(cx - halfW * 0.35, botY - height * 0.035, cx, botY + height * 0.02);
      ctx.quadraticCurveTo(cx + halfW * 0.35, botY - height * 0.035, cx + halfW, botY);
      ctx.quadraticCurveTo(cx + halfW * 0.42, (topY + botY) * 0.55, cx, topY);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Far misty snow hill ridge
  ctx.fillStyle = '#091529';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.24, h * 0.60, w * 0.52, h * 0.70);
  ctx.quadraticCurveTo(w * 0.78, h * 0.58, w, h * 0.68);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Farther muted blue-black pine ridge
  const farTrees: Array<[number, number, number]> = [
    [65, 225, 118],
    [155, 195, 104],
    [248, 168, 92],
    [352, 132, 78],
    [465, 118, 72],
    [575, 128, 76],
    [690, 162, 90],
    [795, 205, 108],
    [898, 232, 120],
    [975, 248, 124],
  ];
  for (const [tx, th, tw] of farTrees) {
    drawOrganicPine(tx, h + 10, th, tw, '#091426', 6);
  }

  // Foreground deep blue-black framing pines (taller on flanks, dipping gently in center for aurora/sleigh vista)
  const nearTrees: Array<[number, number, number]> = [
    [28, 315, 165],
    [118, 280, 148],
    [205, 230, 124],
    [300, 178, 102],
    [418, 142, 86],
    [618, 148, 88],
    [735, 195, 110],
    [842, 255, 138],
    [935, 298, 158],
    [1005, 326, 170],
  ];
  for (const [tx, th, tw] of nearTrees) {
    drawOrganicPine(tx, h + 14, th, tw, '#040a16', 7);
  }

  // Solid deep dark snow-ground skirt along bottom edge
  const groundGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
  groundGrad.addColorStop(0, 'rgba(4, 10, 22, 0)');
  groundGrad.addColorStop(1, 'rgba(3, 8, 18, 0.98)');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Offscreen-canvas smooth vector Santa & reindeer sleigh silhouette (dark core + delicate golden rim light) */
function createWindowSantaTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const traceReindeer = (ox: number, oy: number, sc: number, phase: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);

    // Sleek leaping body & neck (facing -X, flying right-to-left)
    ctx.beginPath();
    ctx.moveTo(42, 2);
    ctx.bezierCurveTo(22, -16, -12, -16, -34, -8);
    ctx.bezierCurveTo(-48, -18, -56, -34, -64, -42);
    // Head & snout
    ctx.bezierCurveTo(-76, -46, -88, -40, -90, -33);
    ctx.bezierCurveTo(-84, -27, -72, -26, -64, -24);
    // Chest
    ctx.bezierCurveTo(-56, -10, -48, 4, -36, 12);
    // Forelegs stretched forward
    ctx.lineTo(-60, 28);
    ctx.lineTo(-55, 34);
    ctx.lineTo(-26, 16);
    ctx.lineTo(-42, 34);
    ctx.lineTo(-36, 38);
    ctx.lineTo(-14, 15);
    // Belly
    ctx.bezierCurveTo(2, 16, 18, 14, 30, 12);
    // Hind legs kicked back gracefully
    ctx.lineTo(54, 34);
    ctx.lineTo(60, 29);
    ctx.lineTo(40, 10);
    ctx.lineTo(66, 22);
    ctx.lineTo(70, 16);
    ctx.lineTo(44, 4);
    // Short tail
    ctx.quadraticCurveTo(52, -4, 42, 2);
    ctx.closePath();

    ctx.fill();
    ctx.stroke();

    // Branching antlers
    ctx.beginPath();
    ctx.moveTo(-64, -40);
    ctx.quadraticCurveTo(-56, -60, -44, -68);
    ctx.moveTo(-58, -52);
    ctx.lineTo(-65, -66);
    ctx.moveTo(-52, -60);
    ctx.lineTo(-52, -73);
    ctx.moveTo(-68, -42);
    ctx.quadraticCurveTo(-74, -58, -68, -70);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Subtle lift offset visual cue unused var guard
    void phase;
    ctx.restore();
  };

  const traceSleighAndSanta = (ox: number, oy: number) => {
    ctx.save();
    ctx.translate(ox, oy);

    // Ornate curved runner
    ctx.beginPath();
    ctx.moveTo(-108, 22);
    ctx.bezierCurveTo(-124, 10, -118, -8, -100, -4);
    ctx.moveTo(-108, 22);
    ctx.quadraticCurveTo(-18, 30, 96, 24);
    ctx.quadraticCurveTo(116, 22, 120, 8);
    // Struts
    ctx.moveTo(-62, 24);
    ctx.lineTo(-54, 6);
    ctx.moveTo(46, 25);
    ctx.lineTo(42, 6);
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Sleigh hull silhouette
    ctx.beginPath();
    ctx.moveTo(-88, 6);
    ctx.bezierCurveTo(-96, -16, -78, -28, -56, -24);
    ctx.bezierCurveTo(-24, -14, 16, -16, 56, -34);
    ctx.bezierCurveTo(84, -46, 104, -40, 102, -20);
    ctx.bezierCurveTo(96, 4, 72, 12, 46, 12);
    ctx.lineTo(-68, 12);
    ctx.quadraticCurveTo(-84, 12, -88, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Toy sack bulging behind Santa
    ctx.beginPath();
    ctx.moveTo(16, -24);
    ctx.bezierCurveTo(18, -64, 68, -72, 78, -36);
    ctx.quadraticCurveTo(50, -24, 16, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Santa silhouette with coat, hat & raised hand holding reins
    ctx.beginPath();
    ctx.moveTo(-36, -18);
    ctx.bezierCurveTo(-40, -46, -24, -64, -6, -64);
    ctx.bezierCurveTo(12, -64, 22, -46, 18, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Santa head & flowing cap
    ctx.beginPath();
    ctx.arc(-10, -72, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-22, -76);
    ctx.quadraticCurveTo(-4, -96, 18, -86);
    ctx.quadraticCurveTo(4, -76, -2, -74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  };

  // Golden rim glow + dark indigo silhouette style
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#070d1b';
  ctx.strokeStyle = 'rgba(255, 222, 142, 0.88)';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = 'rgba(255, 206, 112, 0.72)';
  ctx.shadowBlur = 8;

  // Delicate golden reins connecting Santa's sleigh to all 4 reindeer
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 148, 0.56)';
  ctx.lineWidth = 1.6;
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(775, 166);
  ctx.quadraticCurveTo(540, 188, 128, 134);
  ctx.moveTo(775, 170);
  ctx.quadraticCurveTo(560, 198, 265, 148);
  ctx.stroke();
  ctx.restore();

  // 4 gracefully leaping reindeer (lead reindeer at left)
  const deerSpecs: Array<[number, number, number, number]> = [
    [168, 152, 0.94, 0],
    [304, 164, 0.92, 1],
    [442, 156, 0.93, 2],
    [580, 170, 0.95, 3],
  ];
  for (const [dx, dy, sc, ph] of deerSpecs) {
    traceReindeer(dx, dy, sc, ph);
  }

  // Santa & sleigh at right
  traceSleighAndSanta(812, 192);

  // Subtle Rudolph crimson nose glint on lead reindeer
  ctx.save();
  const noseG = ctx.createRadialGradient(84, 121, 1, 84, 121, 12);
  noseG.addColorStop(0, 'rgba(255, 118, 102, 0.96)');
  noseG.addColorStop(0.4, 'rgba(255, 68, 56, 0.45)');
  noseG.addColorStop(1, 'rgba(255, 50, 40, 0)');
  ctx.fillStyle = noseG;
  ctx.beginPath();
  ctx.arc(84, 121, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Dark vector Santa & reindeer silhouette with golden rim light + soft golden stardust particle trail */
function createWindowSantaSilhouette(): { group: THREE.Group; trailUniforms: { uTime: { value: number } } } {
  const g = new THREE.Group();

  // Smooth transparent vector silhouette card
  const santaTex = createWindowSantaTexture();
  const santaMat = new THREE.MeshBasicMaterial({
    map: santaTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
  });
  const santaCard = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.54), santaMat);
  g.add(santaCard);

  // Soft golden stardust micro-particle trail streaming behind the sleigh (+X)
  const trailCount = 54;
  const positions = new Float32Array(trailCount * 3);
  const sizes = new Float32Array(trailCount);
  const alphas = new Float32Array(trailCount);
  const phases = new Float32Array(trailCount);

  for (let i = 0; i < trailCount; i++) {
    const t = i / (trailCount - 1);
    const spread = 0.03 + t * 0.17;
    positions[i * 3] = 0.72 + t * 1.18 + (Math.random() - 0.5) * 0.08;
    positions[i * 3 + 1] = -0.02 + Math.sin(t * 5.2) * 0.045 + (Math.random() - 0.5) * spread;
    positions[i * 3 + 2] = -0.005;
    sizes[i] = THREE.MathUtils.lerp(13.5, 4.2, t) * (0.75 + Math.random() * 0.5);
    alphas[i] = Math.pow(1 - t, 1.35) * (0.45 + Math.random() * 0.45);
    phases[i] = Math.random() * Math.PI * 2;
  }

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  trailGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  trailGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const trailUniforms = {
    uTime: { value: 0 },
  };
  const trailMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: trailUniforms,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 3.2 + aPhase + p.x * 4.5) * 0.018;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float twinkle = 0.68 + 0.32 * sin(uTime * 5.8 + aPhase * 2.1);
        vAlpha = aAlpha * twinkle;
        gl_PointSize = aSize * (2.6 / max(0.8, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.04, r);
        float core = pow(soft, 1.8);
        vec3 gold = mix(vec3(1.0, 0.78, 0.34), vec3(1.0, 0.96, 0.80), core);
        gl_FragColor = vec4(gold, soft * vAlpha * 0.82);
      }
    `,
  });
  const trailPoints = new THREE.Points(trailGeo, trailMat);
  g.add(trailPoints);

  return { group: g, trailUniforms };
}

export function buildLivingRoom(
  textures: ProceduralTextureLibrary,
  assetLoader?: AssetLoader
): LivingRoomHandles {
  const group = new THREE.Group();
  group.name = 'living_room_1956';

  const floorPBR = textures.getWoodFloorPBR(4, 4);
  const wallPBR = textures.getWallpaperPBR(5, 2);
  const brickPBR = textures.getBrickPBR(2.2, 2.2);
  const rugTex = textures.getRugTexture();
  const frostTex = textures.getFrostMaskTexture();
  const glowSprite = textures.getSoftGlowSprite();

  // Calibrated deep cinematic moody interior materials (no washed-out pale walls!)
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    bumpMap: floorPBR.bumpMap,
    bumpScale: 0.032,
    roughnessMap: floorPBR.roughnessMap,
    color: '#c9b49c',
    roughness: 0.42,
    envMapIntensity: 0.65,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    bumpMap: wallPBR.bumpMap,
    bumpScale: 0.018,
    color: '#1b2e26',
    roughness: 0.93,
    envMapIntensity: 0.12,
  });

  const wainscotMat = new THREE.MeshStandardMaterial({
    color: '#4a2e1e',
    roughness: 0.62,
    metalness: 0.04,
    envMapIntensity: 0.24,
  });

  const darkOakMat = new THREE.MeshStandardMaterial({
    color: '#341c11',
    roughness: 0.46,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickPBR.map,
    bumpMap: brickPBR.bumpMap,
    bumpScale: 0.055,
    roughnessMap: brickPBR.roughnessMap,
    color: '#d4beb0',
    roughness: 0.9,
    envMapIntensity: 0.25,
  });

  // Soot-darkened refractory red firebrick for the recessed hearth cavity (never pure black so inner firelight reveals mortar joints)
  const fireboxBrickMat = new THREE.MeshStandardMaterial({
    map: brickPBR.map,
    bumpMap: brickPBR.bumpMap,
    bumpScale: 0.068,
    roughnessMap: brickPBR.roughnessMap,
    color: '#6b3a2b',
    roughness: 0.93,
    envMapIntensity: 0.16,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d8ab54',
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.1,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1b1d21',
    metalness: 0.78,
    roughness: 0.44,
  });

  if (assetLoader) {
    void assetLoader.upgradeMaterialWithPBR(floorMat, 'wood_floor', {
      repeatX: 3.6,
      repeatY: 3.6,
      normalScale: 0.85,
      roughness: 0.4,
      colorTint: '#ccb89e',
      envMapIntensity: 0.75,
    });
    void assetLoader.upgradeMaterialWithPBR(brickMat, 'brick', {
      repeatX: 1.75,
      repeatY: 1.9,
      normalScale: 1.08,
      roughness: 0.92,
      colorTint: '#d8c0b2',
      envMapIntensity: 0.34,
    });
    void assetLoader.upgradeMaterialWithPBR(fireboxBrickMat, 'brick', {
      repeatX: 1.6,
      repeatY: 1.4,
      normalScale: 1.18,
      roughness: 0.94,
      colorTint: '#6e3c2c',
      envMapIntensity: 0.16,
    });
  }

  const W = 7.0;
  const H = 3.8;
  const D = 6.0;

  // =========================================================================
  // 1. ARCHITECTURAL SHELL SLOT (Blender 5.3 + Cycles 2K AO/GI Baked GLB)
  //    Procedural flat walls/floor remain only as fallback until GLB mounts!
  // =========================================================================
  const shellSlot = new THREE.Group();
  shellSlot.name = 'living_room_shell_slot';
  const shellProceduralFallback = new THREE.Group();
  shellProceduralFallback.name = 'living_room_shell_procedural_fallback';

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -0.8;
  floor.receiveShadow = true;
  shellProceduralFallback.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: '#332d28', roughness: 0.94, envMapIntensity: 0.1 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, -0.8);
  shellProceduralFallback.add(ceiling);

  for (const bz of [-3.32, -1.95, -0.35, 1.25]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.20, 0.22), darkOakMat);
    beam.position.set(0, H - 0.10, bz);
    shellProceduralFallback.add(beam);
  }

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 2.35),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94, color: '#c4b1a0', envMapIntensity: 0.16 })
  );
  rug.name = 'living_room_center_rug_fallback';
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-0.08, 0.008, -1.24);
  rug.receiveShadow = true;
  group.add(rug);

  const centerRugSlot = new THREE.Group();
  centerRugSlot.name = 'living_room_center_rug_slot';
  centerRugSlot.position.set(-0.08, 0.001, -1.24);
  group.add(centerRugSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('living_room_center_rug', centerRugSlot, rug);
  }

  // =========================================================================
  // 2. PROCEDURAL WALLS FALLBACK (automatically hidden once living_room_shell.glb loads!)
  // =========================================================================
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  backWall.position.set(0, H / 2, -3.8);
  backWall.receiveShadow = true;
  shellProceduralFallback.add(backWall);

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  frontWall.rotation.y = Math.PI;
  frontWall.position.set(0, H / 2, 2.2);
  shellProceduralFallback.add(frontWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-W / 2, H / 2, -0.8);
  leftWall.receiveShadow = true;
  shellProceduralFallback.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(W / 2, H / 2, -0.8);
  rightWall.receiveShadow = true;
  shellProceduralFallback.add(rightWall);

  shellSlot.add(shellProceduralFallback);
  group.add(shellSlot);

  // =========================================================================
  // 3. GRAND CLASSICAL CENTRAL FIREPLACE (Main Focal Wall Center: x = -0.10, z = -3.80)
  // =========================================================================
  const fpGroup = new THREE.Group();
  fpGroup.position.set(-0.10, 0, -3.80);
  const fpProceduralFallback = new THREE.Group();
  fpProceduralFallback.name = 'fireplace_procedural_fallback';

  const hearthPad = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.14, 1.24), brickMat);
  hearthPad.position.set(0, 0.07, 0.38);
  hearthPad.receiveShadow = true;
  const hearthEdge = new THREE.Mesh(
    new THREE.BoxGeometry(3.04, 0.055, 1.3),
    new THREE.MeshStandardMaterial({ color: '#584c44', roughness: 0.8 })
  );
  hearthEdge.position.set(0, 0.155, 0.38);
  hearthEdge.receiveShadow = true;

  const chimneyUpperH = H - 1.14;
  const chimneyBreastUpper = new THREE.Mesh(new THREE.BoxGeometry(2.44, chimneyUpperH, 0.86), brickMat);
  chimneyBreastUpper.position.set(0, 1.14 + chimneyUpperH / 2, -0.05);
  chimneyBreastUpper.castShadow = true;
  chimneyBreastUpper.receiveShadow = true;
  const chimneyBackCore = new THREE.Mesh(new THREE.BoxGeometry(2.44, 1.16, 0.52), brickMat);
  chimneyBackCore.position.set(0, 0.58, -0.22);
  chimneyBackCore.receiveShadow = true;
  for (const sx of [-0.94, 0.94]) {
    const lowerCheek = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.16, 0.42), brickMat);
    lowerCheek.position.set(sx, 0.58, 0.22);
    lowerCheek.receiveShadow = true;
    fpProceduralFallback.add(lowerCheek);
  }

  // Brick pilasters + carved fluted dark oak outer surround columns!
  const archStoneMat = new THREE.MeshStandardMaterial({ color: '#78685c', roughness: 0.86 });
  for (const sx of [-0.94, 0.94]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.46, 0.16), brickMat);
    pilaster.position.set(sx, 0.84, 0.42);
    pilaster.castShadow = true;
    fpProceduralFallback.add(pilaster);
  }
  // Ornate carved dark oak fireplace surround pilasters flanking brick breast
  for (const sx of [-1.24, 1.24]) {
    const oakCol = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.36, 0.24), darkOakMat);
    oakCol.position.set(sx, 0.86, 0.46);
    oakCol.castShadow = true;
    const oakBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.28), darkOakMat);
    oakBase.position.set(sx, 0.24, 0.47);
    const oakCap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.28), darkOakMat);
    oakCap.position.set(sx, 1.46, 0.47);
    fpProceduralFallback.add(oakCol, oakBase, oakCap);
  }

  const voussoirCount = 11;
  for (let i = 0; i < voussoirCount; i++) {
    const t = i / (voussoirCount - 1);
    const ang = THREE.MathUtils.lerp(Math.PI * 0.86, Math.PI * 0.14, t);
    const isKeystone = i === 5;
    const vx = Math.cos(ang) * 0.76;
    const vy = 0.78 + Math.sin(ang) * 0.48;
    const vBlock = new THREE.Mesh(
      new THREE.BoxGeometry(isKeystone ? 0.18 : 0.13, isKeystone ? 0.24 : 0.17, isKeystone ? 0.14 : 0.1),
      isKeystone ? archStoneMat : brickMat
    );
    vBlock.position.set(vx, vy, 0.42);
    vBlock.rotation.z = ang - Math.PI / 2;
    fpProceduralFallback.add(vBlock);
  }

  // Open recessed refractory red-brick firebox cavity (back wall, left/right side walls, hearth floor & smoke throat)
  // Mounted directly on fpGroup so inner brick mortar joints catch close-range firelight even when fireplace.glb loads!
  const fireboxCavity = new THREE.Group();
  fireboxCavity.name = 'firebox_refractory_brick_cavity';
  const fbW = 1.24;
  const fbH = 0.96;
  const fbD = 0.46;
  const fbCenterY = 0.18 + fbH / 2;
  const fbCenterZ = 0.29;

  const fbBackWall = new THREE.Mesh(new THREE.BoxGeometry(fbW, fbH, 0.06), fireboxBrickMat);
  fbBackWall.position.set(0, fbCenterY, fbCenterZ - fbD / 2);
  fbBackWall.receiveShadow = true;

  const fbLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, fbH, fbD), fireboxBrickMat);
  fbLeftWall.position.set(-fbW / 2, fbCenterY, fbCenterZ);
  fbLeftWall.receiveShadow = true;

  const fbRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, fbH, fbD), fireboxBrickMat);
  fbRightWall.position.set(fbW / 2, fbCenterY, fbCenterZ);
  fbRightWall.receiveShadow = true;

  const fbFloor = new THREE.Mesh(new THREE.BoxGeometry(fbW, 0.04, fbD + 0.04), fireboxBrickMat);
  fbFloor.position.set(0, 0.172, fbCenterZ + 0.01);
  fbFloor.receiveShadow = true;

  const fbTopWall = new THREE.Mesh(new THREE.BoxGeometry(fbW, 0.05, fbD), fireboxBrickMat);
  fbTopWall.position.set(0, 0.18 + fbH, fbCenterZ);
  fireboxCavity.add(fbBackWall, fbLeftWall, fbRightWall, fbFloor, fbTopWall);
  fpGroup.add(fireboxCavity);

  const fenderBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.04), ironMat);
  fenderBar.position.set(0, 0.28, 0.58);
  fpProceduralFallback.add(fenderBar);
  for (const ax of [-0.54, 0.54]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.34, 8), ironMat);
    post.position.set(ax, 0.34, 0.54);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), brassMat);
    finial.position.set(ax, 0.52, 0.54);
    fpProceduralFallback.add(post, finial);
  }
  for (let i = -3; i <= 3; i++) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 5), ironMat);
    rail.position.set(i * 0.2, 0.22, 0.58);
    fpProceduralFallback.add(rail);
  }

  // Carved tiered oak mantel shelf + dentil molding + scroll corbels!
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.12, 0.64), darkOakMat);
  mantel.position.set(0, 1.58, 0.35);
  mantel.castShadow = true;
  mantel.receiveShadow = true;
  const mantelUnderMold = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.09, 0.54), darkOakMat);
  mantelUnderMold.position.set(0, 1.48, 0.33);
  fpProceduralFallback.add(mantelUnderMold);

  // Carved dentil blocks under mantel lip (1 InstancedMesh!)
  const dentilCount = 24;
  const dentilInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.048, 0.055), darkOakMat, dentilCount);
  const dDummy = new THREE.Object3D();
  for (let i = 0; i < dentilCount; i++) {
    const u = i / (dentilCount - 1);
    dDummy.position.set(THREE.MathUtils.lerp(-1.26, 1.26, u), 1.495, 0.61);
    dDummy.rotation.set(0, 0, 0);
    dDummy.scale.setScalar(1);
    dDummy.updateMatrix();
    dentilInst.setMatrixAt(i, dDummy.matrix);
  }
  dentilInst.instanceMatrix.needsUpdate = true;
  fpProceduralFallback.add(dentilInst);

  for (const bx of [-0.98, 0.98]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.38), darkOakMat);
    bracket.position.set(bx, 1.32, 0.36);
    const corbelScroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 10), darkOakMat);
    corbelScroll.rotation.z = Math.PI / 2;
    corbelScroll.position.set(bx, 1.18, 0.48);
    fpProceduralFallback.add(bracket, corbelScroll);
  }

  // Wrought-iron Fireplace Tool Stand (poker/shovel/tongs) on left hearth corner + Firewood Log Basket!
  const toolStand = new THREE.Group();
  toolStand.position.set(-1.02, 0.18, 0.72);
  const tsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.028, 14), ironMat);
  tsBase.position.y = 0.014;
  const tsPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.66, 8), ironMat);
  tsPole.position.y = 0.34;
  const tsTop = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 6, 12), brassMat);
  tsTop.position.y = 0.68;
  toolStand.add(tsBase, tsPole, tsTop);
  for (const [tx, tz] of [
    [-0.045, 0.025],
    [0.045, 0.025],
    [0, -0.045],
  ]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.56, 6), ironMat);
    rod.position.set(tx, 0.34, tz);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.09, 8), brassMat);
    grip.position.set(tx, 0.60, tz);
    toolStand.add(rod, grip);
  }
  fpGroup.add(toolStand);

  // Vintage dark wicker firewood basket nestled cleanly right-front of hearth (world: 1.46, 0, -3.18)
  const wickerBasketSlot = new THREE.Group();
  wickerBasketSlot.name = 'wicker_firewood_basket_slot';
  wickerBasketSlot.position.set(1.56, 0, 0.62);
  wickerBasketSlot.rotation.y = -0.35;
  fpGroup.add(wickerBasketSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('wicker_firewood_basket', wickerBasketSlot, null);
  }

  // Lush spruce garland + wreath above mantel (fallback automatically replaced by Blender fireplace_garland.glb!)
  const garlandFallback = new THREE.Group();
  garlandFallback.name = 'fireplace_garland_procedural_fallback';
  const garlandMat = new THREE.MeshStandardMaterial({
    color: '#133d21',
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const frondGeo = createPineFrondClusterGeometry();
  const mantelFrondCount = 34;
  const mantelGarlandInst = new THREE.InstancedMesh(frondGeo, garlandMat, mantelFrondCount);
  const fpDummy = new THREE.Object3D();
  for (let i = 0; i < mantelFrondCount; i++) {
    const u = i / (mantelFrondCount - 1);
    fpDummy.position.set(THREE.MathUtils.lerp(-1.32, 1.32, u), 1.53 + Math.sin(u * Math.PI * 3) * 0.02, 0.64);
    fpDummy.rotation.set(0.32 + (i % 3) * 0.25, (i * 1.4) % (Math.PI * 2), Math.sin(i) * 0.35);
    fpDummy.scale.setScalar(0.17 + (i % 3) * 0.025);
    fpDummy.updateMatrix();
    mantelGarlandInst.setMatrixAt(i, fpDummy.matrix);
  }
  mantelGarlandInst.instanceMatrix.needsUpdate = true;
  garlandFallback.add(mantelGarlandInst);

  const wreathFrondCount = 28;
  const wreathInst = new THREE.InstancedMesh(frondGeo, garlandMat, wreathFrondCount);
  for (let i = 0; i < wreathFrondCount; i++) {
    const ang = (i / wreathFrondCount) * Math.PI * 2;
    fpDummy.position.set(Math.cos(ang) * 0.44, 2.74 + Math.sin(ang) * 0.44, 0.44);
    fpDummy.rotation.set(0.25, ang + 0.5, ang);
    fpDummy.scale.setScalar(0.22 + (i % 2) * 0.04);
    fpDummy.updateMatrix();
    wreathInst.setMatrixAt(i, fpDummy.matrix);
  }
  wreathInst.instanceMatrix.needsUpdate = true;
  const wreathBowMat = new THREE.MeshStandardMaterial({ color: '#9e151d', roughness: 0.72 });
  const wreathBow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), wreathBowMat);
  wreathBow.position.set(0, 2.3, 0.52);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.032, 8, 14), wreathBowMat);
    loop.position.set(s * 0.1, 2.31, 0.51);
    loop.scale.set(1.2, 0.78, 0.5);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.016), wreathBowMat);
    tail.position.set(s * 0.06, 2.16, 0.51);
    tail.rotation.z = s * 0.25;
    garlandFallback.add(loop, tail);
  }
  garlandFallback.add(wreathInst, wreathBow);
  const garlandAnchor = new THREE.Group();
  garlandAnchor.name = 'fireplace_garland_anchor';
  // Stage 3: 1:1 aligned to fpGroup local coordinates & living_room_shell mantel/columns (zero non-uniform scale distortion)
  garlandAnchor.position.set(0, 0, 0);
  garlandAnchor.scale.set(1, 1, 1);
  garlandAnchor.add(garlandFallback);
  fpGroup.add(garlandAnchor);

  fpProceduralFallback.add(hearthPad, hearthEdge, chimneyBreastUpper, chimneyBackCore, mantel);
  fpGroup.add(fpProceduralFallback);

  const fireplaceHeroSlot = new THREE.Group();
  fireplaceHeroSlot.name = 'fireplace_hero_slot';
  fpGroup.add(fireplaceHeroSlot);

  if (assetLoader) {
    // Runtime-only surgical trim of the legacy fireplace sub-region inside LivingRoom_Fireplace_Window
    // (World X <= 1.195 && World Y <= 1.640) once the dedicated sculpted fireplace.glb is mounted.
    // Preserves living_room_shell.glb on disk untouched (0 bytes modified), keeps the upper green chimney
    // breast (Y >= 1.63..3.80) and right arched aurora window (World X >= 1.20) 100% intact.
    let shellFpWinMesh: THREE.Mesh | null = null;
    let fireplaceHeroLoaded = false;
    let shellOldFireplaceTrimmed = false;

    const trimLegacyShellFireplaceIfReady = (): void => {
      if (!fireplaceHeroLoaded || !shellFpWinMesh || shellOldFireplaceTrimmed) return;
      shellOldFireplaceTrimmed = true;
      assetLoader.safelyPruneVisualFallback(toolStand, fpGroup);

      // Compute exact mesh -> shellSlot local matrix (shellSlot sits at world origin with identity transform)
      const meshToShell = new THREE.Matrix4();
      const chain: THREE.Object3D[] = [];
      let cur: THREE.Object3D | null = shellFpWinMesh;
      while (cur && cur !== shellSlot) {
        cur.updateMatrix();
        chain.push(cur);
        cur = cur.parent;
      }
      for (let i = chain.length - 1; i >= 0; i--) {
        meshToShell.multiply(chain[i].matrix);
      }

      const srcGeo = shellFpWinMesh.geometry;
      const posAttr = srcGeo.getAttribute('position');
      if (!posAttr) return;

      const geo = srcGeo.clone();
      const v0 = new THREE.Vector3();
      const v1 = new THREE.Vector3();
      const v2 = new THREE.Vector3();
      const srcIdx = geo.getIndex();

      if (srcIdx) {
        const arr = srcIdx.array;
        const kept: number[] = [];
        kept.length = 0;
        for (let i = 0; i + 2 < arr.length; i += 3) {
          const a = arr[i];
          const b = arr[i + 1];
          const c = arr[i + 2];
          v0.fromBufferAttribute(posAttr, a).applyMatrix4(meshToShell);
          v1.fromBufferAttribute(posAttr, b).applyMatrix4(meshToShell);
          v2.fromBufferAttribute(posAttr, c).applyMatrix4(meshToShell);
          const maxX = Math.max(v0.x, v1.x, v2.x);
          const maxY = Math.max(v0.y, v1.y, v2.y);
          if (maxX <= 1.195 && maxY <= 1.640) {
            continue;
          }
          kept.push(a, b, c);
        }
        const IndexCtor = posAttr.count > 65535 ? Uint32Array : Uint16Array;
        geo.setIndex(new THREE.BufferAttribute(new IndexCtor(kept), 1));
      } else {
        const kept: number[] = [];
        for (let i = 0; i + 2 < posAttr.count; i += 3) {
          v0.fromBufferAttribute(posAttr, i).applyMatrix4(meshToShell);
          v1.fromBufferAttribute(posAttr, i + 1).applyMatrix4(meshToShell);
          v2.fromBufferAttribute(posAttr, i + 2).applyMatrix4(meshToShell);
          const maxX = Math.max(v0.x, v1.x, v2.x);
          const maxY = Math.max(v0.y, v1.y, v2.y);
          if (maxX <= 1.195 && maxY <= 1.640) {
            continue;
          }
          kept.push(i, i + 1, i + 2);
        }
        const IndexCtor = posAttr.count > 65535 ? Uint32Array : Uint16Array;
        geo.setIndex(new THREE.BufferAttribute(new IndexCtor(kept), 1));
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      shellFpWinMesh.geometry = geo;
    };

    // Mount 1:1 Cycles-baked architectural shell (replaces flat walls, floor, ceiling & procedural fireplace surround!)
    void assetLoader.mountModelSlot(
      'living_room_shell',
      shellSlot,
      shellProceduralFallback,
      undefined,
      (glb) => {
        assetLoader.safelyPruneVisualFallback(fpProceduralFallback, fpGroup);
        assetLoader.safelyPruneVisualFallback(fireboxCavity, fpGroup);
        glb.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (child.name.includes('Fireplace_Window')) {
              shellFpWinMesh = child;
            }
            child.receiveShadow = true;
            child.castShadow = false;
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            const isFloorMesh = child.name.toLowerCase().includes('floor');
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.aoMap) {
                  m.aoMapIntensity = 0.72;
                }
                const isFloorMat = isFloorMesh || m.name.toLowerCase().includes('floor');
                if (isFloorMat) {
                  // Runtime-only floor contrast softening (zero edits to living_room_shell.glb)
                  m.roughness = Math.min(0.96, m.roughness + 0.06);
                  m.envMapIntensity = 0.36;
                } else {
                  m.envMapIntensity = 0.48;
                }
                m.needsUpdate = true;
              }
            }
          }
        });
        trimLegacyShellFireplaceIfReady();
      }
    );

    // Mount sculpted Blender 5.3 hero fireplace (carved walnut mantelpiece, ashlar stone surround, 3D herringbone
    // firebrick cavity, cast-iron relief fireback, brass andirons, low fender & 4-piece tool set)
    void assetLoader.mountModelSlot('fireplace', fireplaceHeroSlot, null, undefined, (glb) => {
      assetLoader.safelyPruneVisualFallback(fpProceduralFallback, fpGroup);
      assetLoader.safelyPruneVisualFallback(fireboxCavity, fpGroup);
      assetLoader.safelyPruneVisualFallback(toolStand, fpGroup);
      glb.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const n = child.name.toLowerCase();
        const isInnerFirebox =
          n.includes('firebrick') || n.includes('mortar_shell') || n.includes('ash_bed');
        child.receiveShadow = true;
        child.castShadow = !isInnerFirebox;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          if (m.aoMap) {
            m.aoMapIntensity = 0.86;
          }
          const mn = m.name.toLowerCase();
          if (mn.includes('brass')) {
            m.envMapIntensity = 1.05;
          } else if (mn.includes('castiron')) {
            m.envMapIntensity = 0.72;
          } else if (mn.includes('walnut')) {
            m.envMapIntensity = 0.56;
          } else if (mn.includes('slate')) {
            m.envMapIntensity = 0.52;
          } else if (mn.includes('firebrick') || mn.includes('ash') || mn.includes('mortar')) {
            m.envMapIntensity = 0.24;
          } else {
            m.envMapIntensity = 0.42;
          }
          m.needsUpdate = true;
        }
      });
      fireplaceHeroLoaded = true;
      trimLegacyShellFireplaceIfReady();
    });
    void assetLoader.mountModelSlot('fireplace_garland', garlandAnchor, garlandFallback, undefined, (glb) => {
      glb.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m || !(m instanceof THREE.MeshStandardMaterial)) continue;
          const lname = m.name.toLowerCase();
          if (lname.includes('velvetbow')) {
            m.roughness = 0.80;
            m.roughnessMap = null; // Preserve woven normalMap while keeping matte velvet sheen
            m.metalness = 0.0;
            m.envMapIntensity = 0.28;
            if (m instanceof THREE.MeshPhysicalMaterial) {
              m.sheen = 0.62;
              m.sheenRoughness = 0.72;
              m.sheenColor = new THREE.Color('#6b1822');
              m.specularIntensity = 0.25;
              m.clearcoat = 0;
            }
            m.needsUpdate = true;
          } else if (lname.includes('fg_pine')) {
            m.envMapIntensity = 0.36;
            m.needsUpdate = true;
          } else if (lname.includes('warmfairy')) {
            m.emissiveIntensity = 1.25;
            m.envMapIntensity = 0.25;
            m.needsUpdate = true;
          }
        }
      });
    });

    // Centered brushed-gold Merry Christmas cursive sign mounted directly on fpGroup (avoids non-uniform garlandAnchor scale)
    const wreathSignSlot = new THREE.Group();
    wreathSignSlot.name = 'wreath_merry_sign_slot';
    wreathSignSlot.position.set(0.0, 2.57, 0.555);
    fpGroup.add(wreathSignSlot);
    void assetLoader.mountModelSlot('wreath_merry_sign', wreathSignSlot, null, undefined, (glb) => {
      glb.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          if (m.name.includes('BrushedGold')) {
            m.metalness = 0.90;
            m.roughness = 0.28;
            m.emissive = new THREE.Color('#ffdca0');
            m.emissiveIntensity = 1.02; // Subtly kisses UnrealBloomPass threshold (0.98) without blowing out
            m.envMapIntensity = 1.05;
            m.needsUpdate = true;
          }
        }
      });
    });
  }

  // --- INTERACTIVE MANTEL CLOCK (2K mantel_clock.glb + Animated Brass Midnight Hands!) ---
  // Offset slightly left (-0.07m) to break stiff symmetry while staying flush on mantel top (y = 1.63m)
  const mantelClockSlot = new THREE.Group();
  mantelClockSlot.position.set(-0.07, 1.63, 0.53);
  const clockFallback = new THREE.Group();
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.11), darkOakMat);
  cBody.position.y = 0.1;
  const cFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.068, 16),
    new THREE.MeshStandardMaterial({ color: '#f4ead2', roughness: 0.35 })
  );
  cFace.position.set(0, 0.105, 0.058);
  clockFallback.add(cBody, cFace);
  mantelClockSlot.add(clockFallback);

  // Overlay precision animated brass clock hands flush in front of mantel_clock dial!
  const clockHandsPivot = new THREE.Group();
  clockHandsPivot.position.set(0, 0.182, 0.105);
  const hourPivot = new THREE.Group();
  const minPivot = new THREE.Group();
  const handMat = new THREE.MeshStandardMaterial({
    color: '#ffe08a',
    emissive: '#d89b32',
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.22,
  });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.044, 0.005), handMat);
  hourHand.position.y = 0.018;
  hourPivot.add(hourHand);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.062, 0.005), handMat);
  minHand.position.y = 0.026;
  minPivot.add(minHand);
  const handCap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10), brassMat);
  handCap.rotation.x = Math.PI / 2;
  clockHandsPivot.add(hourPivot, minPivot, handCap);

  // Subtle celebratory golden halo around clock dial when midnight strikes
  const clockGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffe088',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  clockGlow.position.set(0, 0.18, 0.12);
  clockGlow.scale.set(0.68, 0.68, 1);
  mantelClockSlot.add(clockHandsPivot, clockGlow);

  const clockHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.42, 0.28),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  clockHitMesh.position.set(0, 0.2, 0.04);
  mantelClockSlot.add(clockHitMesh);
  fpGroup.add(mantelClockSlot);

  if (assetLoader) {
    void assetLoader.mountModelSlot('mantel_clock', mantelClockSlot, clockFallback, undefined, (glb) => {
      // Auto-align brass hands cleanly to the front dial center of mantel_clock.glb
      glb.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(glb);
      const inv = new THREE.Matrix4().copy(mantelClockSlot.matrixWorld).invert();
      b.applyMatrix4(inv);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      b.getCenter(center);
      b.getSize(size);
      clockHandsPivot.position.set(center.x, center.y + size.y * 0.02, b.max.z + 0.006);
      clockGlow.position.set(center.x, center.y, b.max.z + 0.03);
    });
  }

  // --- INTERACTIVE MANTEL BRASS CANDLESTICKS (Blow Out w/ Twisting Smoke <-> Relight!) ---
  const smokeTex = textures.getSmokePuffTexture();
  const candleStickProfile = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.068, 0.025),
    new THREE.Vector2(0.036, 0.045),
    new THREE.Vector2(0.022, 0.08),
    new THREE.Vector2(0.034, 0.115),
    new THREE.Vector2(0.018, 0.15),
    new THREE.Vector2(0.048, 0.21),
    new THREE.Vector2(0.038, 0.225),
  ];
  const candleStickGeo = new THREE.LatheGeometry(candleStickProfile, 18);
  const candleFlames: THREE.Mesh[] = [];
  const mantelCandleHalos: THREE.Sprite[] = [];
  const candleHalos: THREE.Sprite[] = [];
  const candleLights: THREE.PointLight[] = [];
  const candleHitMeshes: THREE.Object3D[] = [];
  const candleGroups: THREE.Group[] = [];
  const candleLitState: boolean[] = [true, true];
  let accentCandlesLit = true;
  let candleWindTarget = 0;
  let candleWindSmooth = 0;
  const candleSmokeTimers: number[] = [0, 0];
  const candleSmokeSpawnAccum: number[] = [0, 0];
  const tmpParticleSpawnPos = new THREE.Vector3();
  interface PooledSmokePuff {
    active: boolean;
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
  }
  const candleSmokePool: PooledSmokePuff[] = [];
  for (let i = 0; i < 32; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex,
      color: '#cfdcf0',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    candleSmokePool.push({
      active: false,
      sprite: sp,
      mat,
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1,
      phase: 0,
    });
  }
  const spawnCandleSmokePuff = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: string,
    initScale: number,
    initOpacity: number,
    maxAge: number
  ): void => {
    let slot = candleSmokePool.find((p) => !p.active);
    if (!slot) {
      slot = candleSmokePool[0];
      for (let i = 1; i < candleSmokePool.length; i++) {
        if (candleSmokePool[i].age > slot.age) slot = candleSmokePool[i];
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.phase = Math.random() * Math.PI * 2;
    slot.vel.set(vx, vy, vz);
    slot.mat.color.set(colorHex);
    slot.mat.opacity = initOpacity;
    slot.sprite.position.set(px, py, pz);
    slot.sprite.scale.set(initScale, initScale, 1);
    slot.sprite.visible = true;
  };
  const wishStardustPuffs: Array<{
    sprite: THREE.Sprite;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
    baseScale: number;
  }> = [];

  for (const cx of [-0.98, 0.98]) {
    const csGroup = new THREE.Group();
    // Seated flush on 2.44m carved mantel top (y = 1.63m, local z = 0.54 -> world z = -3.26m)
    csGroup.position.set(cx, 1.63, 0.54);
    const csFallback = new THREE.Group();
    const holder = new THREE.Mesh(candleStickGeo, brassMat);
    holder.castShadow = true;
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: '#f7efe0', roughness: 0.55 })
    );
    candle.position.y = 0.32;
    csFallback.add(holder, candle);
    csGroup.add(csFallback);
    if (assetLoader) {
      void assetLoader.mountModelSlot('mantel_candlestick', csGroup, csFallback);
    }

    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffdf88' })
    );
    flame.scale.set(0.64, 1.52, 0.64);
    flame.position.y = 0.452;
    const flameHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffbf58',
        transparent: true,
        opacity: 0.30,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flameHalo.position.y = 0.458;
    flameHalo.scale.set(0.25, 0.25, 1);

    const cLight = new THREE.PointLight('#ffaa42', 0.52, 2.5, 2.0);
    cLight.position.set(0, 0.50, 0.14);

    const cHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.54, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    cHit.position.y = 0.26;

    csGroup.add(flame, flameHalo, cLight, cHit);
    candleFlames.push(flame);
    mantelCandleHalos.push(flameHalo);
    candleLights.push(cLight);
    candleHitMeshes.push(cHit);
    candleGroups.push(csGroup);
    fpGroup.add(csGroup);
  }

  // --- ASYMMETRIC MANTEL CURATION (Left: Frosted Bottlebrush Trees | Right: Mini Nutcracker + Brass Bell & Slim Candles) ---
  const accentCandleFlames: THREE.Mesh[] = [];
  const accentCandleHalos: THREE.Sprite[] = [];
  const accentCandleBasePos: THREE.Vector3[] = [];

  // Left cluster: 3 staggered frosted cedar bottlebrush trees + scattered pinecones (world: -0.72, 1.63, -3.27)
  const mantelTreesSlot = new THREE.Group();
  mantelTreesSlot.name = 'mantel_bottlebrush_trees_slot';
  mantelTreesSlot.position.set(-0.62, 1.63, 0.53);
  fpGroup.add(mantelTreesSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('mantel_bottlebrush_trees', mantelTreesSlot, null);
  }

  // Right-inner accent: miniature ~0.22m nutcracker soldier (world: 0.22, 1.63, -3.24)
  const mantelNutcrackerSlot = new THREE.Group();
  mantelNutcrackerSlot.name = 'mantel_mini_nutcracker_slot';
  mantelNutcrackerSlot.position.set(0.32, 1.63, 0.56);
  mantelNutcrackerSlot.rotation.y = -0.18;
  fpGroup.add(mantelNutcrackerSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('nutcracker', mantelNutcrackerSlot, null, {
      targetHeight: 0.22,
      maxExtent: 0.24,
    });
  }

  // Right cluster: antique brass handbell + 2 slim single-stem candlesticks with subtle warm wicks (world: 0.54, 1.63, -3.27)
  const mantelBellSlot = new THREE.Group();
  mantelBellSlot.name = 'mantel_brass_bell_slot';
  mantelBellSlot.position.set(0.64, 1.63, 0.53);
  fpGroup.add(mantelBellSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('mantel_brass_bell', mantelBellSlot, null, undefined, (glb) => {
      mantelBellSlot.updateMatrixWorld(true);
      glb.updateMatrixWorld(true);
      const fallbackLocals = [
        new THREE.Vector3(-0.005, 0.182, -0.025),
        new THREE.Vector3(0.095, 0.262, 0.008),
      ];
      ['SmallCandle_Wick_1', 'SmallCandle_Wick_2'].forEach((nodeName, idx) => {
        const anchor = glb.getObjectByName(nodeName);
        const localPos = fallbackLocals[idx].clone();
        if (anchor) {
          const wp = new THREE.Vector3();
          anchor.getWorldPosition(wp);
          mantelBellSlot.worldToLocal(wp);
          localPos.copy(wp);
        }
        const sFlame = new THREE.Mesh(
          new THREE.SphereGeometry(0.011, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#ffdf88' })
        );
        sFlame.scale.set(0.6, 1.5, 0.6);
        sFlame.position.copy(localPos).add(new THREE.Vector3(0, 0.008, 0));

        const sHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite,
            color: '#ffbf58',
            transparent: true,
            opacity: 0.22,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sHalo.position.copy(sFlame.position).add(new THREE.Vector3(0, 0.004, 0));
        sHalo.scale.set(0.14, 0.14, 1);

        mantelBellSlot.add(sFlame, sHalo);
        sFlame.visible = accentCandlesLit;
        sHalo.visible = accentCandlesLit;
        accentCandleFlames.push(sFlame);
        accentCandleHalos.push(sHalo);
        accentCandleBasePos.push(sFlame.position.clone());
      });
    });
  }

  const fireplaceHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.35, 0.95),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  fireplaceHitMesh.position.set(0, 0.72, 0.35);
  fpGroup.add(fireplaceHitMesh);
  group.add(fpGroup);

  // =========================================================================
  // 3B. 1956 VICTORIAN WALNUT BOOKSHELF (Blender-MCP Hero GLB + Procedural Fallback)
  //     Preserves top festive ornaments & 26-bulb warm fairy string lights 1:1!
  // =========================================================================
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(-3.30, 0, -1.42);
  shelfGroup.rotation.y = Math.PI / 2;

  const shelfFallback = new THREE.Group();
  const shelfW = 1.16;
  const shelfH = 1.54;
  const shelfD = 0.34;
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.06, shelfH - 0.06, 0.03), wainscotMat);
  backPanel.position.set(0, shelfH / 2, -shelfD / 2 + 0.02);
  shelfFallback.add(backPanel);

  for (const sx of [-shelfW / 2 + 0.03, shelfW / 2 - 0.03]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, shelfH, shelfD), darkOakMat);
    side.position.set(sx, shelfH / 2, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    shelfFallback.add(side);
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.08, 0.06, shelfD + 0.06), darkOakMat);
  topCap.position.set(0, shelfH + 0.02, 0.01);
  topCap.castShadow = true;
  shelfFallback.add(topCap);

  const shelfYs = [0.06, 0.42, 0.78, 1.14];
  for (const sy of shelfYs) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfW - 0.08, 0.04, shelfD - 0.02), darkOakMat);
    plank.position.set(0, sy, 0);
    plank.receiveShadow = true;
    shelfFallback.add(plank);
  }

  // 56 Vintage Hardcover Books packed into a single InstancedMesh (1 Draw Call!)
  const bookColors = [
    new THREE.Color('#7a1c20'),
    new THREE.Color('#19422a'),
    new THREE.Color('#1a2d4c'),
    new THREE.Color('#6b3b1e'),
    new THREE.Color('#9c7234'),
    new THREE.Color('#422138'),
    new THREE.Color('#8c4c24'),
  ];
  const bookCount = 56;
  const bookInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, envMapIntensity: 0.35 }),
    bookCount
  );
  const bDummy = new THREE.Object3D();
  let bIdx = 0;
  for (let row = 0; row < 4 && bIdx < bookCount; row++) {
    let cursorX = -0.48;
    const baseY = shelfYs[row] + 0.02;
    for (let k = 0; k < 14 && bIdx < bookCount; k++) {
      const bw = 0.042 + ((bIdx * 17) % 5) * 0.009;
      const bh = 0.21 + ((bIdx * 23) % 7) * 0.016;
      const bd = 0.19 + ((bIdx * 13) % 4) * 0.015;
      if (cursorX + bw > 0.48) break;
      const lean = k === 13 ? -0.18 : (((bIdx * 7) % 5) - 2) * 0.015;
      bDummy.position.set(cursorX + bw * 0.5, baseY + bh * 0.5, -0.02 + ((bIdx % 3) - 1) * 0.012);
      bDummy.rotation.set(0, 0, lean);
      bDummy.scale.set(bw * 0.92, bh, bd);
      bDummy.updateMatrix();
      bookInst.setMatrixAt(bIdx, bDummy.matrix);
      bookInst.setColorAt(bIdx, bookColors[bIdx % bookColors.length]);
      cursorX += bw + 0.008;
      if (k === 5) cursorX += 0.05; // organic breathing gap
      bIdx++;
    }
  }
  bookInst.count = bIdx;
  bookInst.instanceMatrix.needsUpdate = true;
  if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
  shelfFallback.add(bookInst);

  const shelfModelSlot = new THREE.Group();
  shelfGroup.add(shelfFallback, shelfModelSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_bookshelf', shelfModelSlot, shelfFallback);
  }

  // Decorative brass globe + mini frosted holly snow-jar + holly candle jar atop bookshelf
  const brassOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), brassMat);
  brassOrb.position.set(-0.34, shelfH + 0.17, 0.02);
  const brassOrbFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.09, 12), darkOakMat);
  brassOrbFoot.position.set(-0.34, shelfH + 0.09, 0.02);

  // 3rd compact festive bookshelf ornament: mini walnut-base glass snow-dome with gilded pinecone & holly berries
  const miniOrnaGroup = new THREE.Group();
  miniOrnaGroup.position.set(-0.02, shelfH + 0.05, 0.02);
  const miniOrnaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.062, 0.036, 16), darkOakMat);
  miniOrnaBase.position.y = 0.018;
  const miniOrnaDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 16, 12),
    new THREE.MeshPhysicalMaterial({
      color: '#e8f1f8',
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.72,
      transparent: true,
      opacity: 0.55,
      ior: 1.45,
    })
  );
  miniOrnaDome.position.y = 0.072;
  const miniOrnaPine = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.058, 10),
    new THREE.MeshStandardMaterial({ color: '#1b4a2b', roughness: 0.78 })
  );
  miniOrnaPine.position.y = 0.066;
  const miniOrnaStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.012, 0),
    new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffcf6a', emissiveIntensity: 0.9, roughness: 0.28 })
  );
  miniOrnaStar.position.y = 0.102;
  miniOrnaGroup.add(miniOrnaBase, miniOrnaDome, miniOrnaPine, miniOrnaStar);

  const shelfCandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.048, 0.11, 12),
    new THREE.MeshStandardMaterial({ color: '#9c1c24', roughness: 0.45 })
  );
  shelfCandle.position.set(0.34, shelfH + 0.105, 0.02);
  const shelfFlame = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#ffcb6b',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shelfFlame.position.set(0.34, shelfH + 0.2, 0.02);
  shelfFlame.scale.set(0.28, 0.28, 1);
  candleHalos.push(shelfFlame);

  // Warm-white micro fairy string lights draped cleanly in 2 gentle swags along bookshelf top front cornice!
  const shelfStringGroup = new THREE.Group();
  shelfStringGroup.name = 'bookshelf_fairy_lights';
  const swagPts: THREE.Vector3[] = [];
  const swagSteps = 28;
  for (let i = 0; i <= swagSteps; i++) {
    const t = i / swagSteps;
    const lx = THREE.MathUtils.lerp(-0.56, 0.56, t);
    // Two soft catenary dips anchored at left (-0.56), center (0.0), right (+0.56)
    const segT = (t * 2) % 1;
    const sag = Math.sin(segT * Math.PI) * 0.115;
    const ly = shelfH + 0.032 - sag;
    const lz = shelfD / 2 + 0.042 + Math.sin(segT * Math.PI) * 0.014;
    swagPts.push(new THREE.Vector3(lx, ly, lz));
  }
  const swagCurve = new THREE.CatmullRomCurve3(swagPts);
  const wireGeo = new THREE.TubeGeometry(swagCurve, 44, 0.0028, 5, false);
  const wireMat = new THREE.MeshStandardMaterial({ color: '#1b2b1e', roughness: 0.82 });
  shelfStringGroup.add(new THREE.Mesh(wireGeo, wireMat));

  const shelfBulbCount = 26;
  const shelfBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff4da',
    emissive: '#ffdfa0',
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const shelfBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 8, 6), shelfBulbMat, shelfBulbCount);
  const shelfBulbDummy = new THREE.Object3D();
  const shelfBulbBaseColor = new THREE.Color('#fff4da');
  const shelfBulbWorkColor = new THREE.Color();
  for (let i = 0; i < shelfBulbCount; i++) {
    const u = (i + 0.5) / shelfBulbCount;
    const pt = swagCurve.getPointAt(u);
    shelfBulbDummy.position.set(pt.x, pt.y - 0.007, pt.z);
    shelfBulbDummy.scale.setScalar(1.0);
    shelfBulbDummy.updateMatrix();
    shelfBulbInst.setMatrixAt(i, shelfBulbDummy.matrix);
    shelfBulbInst.setColorAt(i, shelfBulbBaseColor);
  }
  shelfBulbInst.instanceMatrix.needsUpdate = true;
  if (shelfBulbInst.instanceColor) shelfBulbInst.instanceColor.needsUpdate = true;
  shelfStringGroup.add(shelfBulbInst);

  shelfGroup.add(brassOrb, brassOrbFoot, miniOrnaGroup, shelfCandle, shelfFlame, shelfStringGroup);
  group.add(shelfGroup);

  // Vintage Trio Antiqued-Gold Gallery Frames (mounted cleanly on blank left wall next to bookshelf: Z ≈ -0.06)
  const galleryFramesSlot = new THREE.Group();
  galleryFramesSlot.name = 'vintage_gallery_frames_slot';
  galleryFramesSlot.position.set(-3.45, 2.30, -0.06);
  galleryFramesSlot.rotation.y = Math.PI / 2;
  group.add(galleryFramesSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_gallery_frames', galleryFramesSlot, null);
  }

  // Fine rustic hemp twine & brass pins below triptych frames (Z in [-0.52, +0.40]) for the 3 relocated stockings
  const stockingTwineGroup = new THREE.Group();
  stockingTwineGroup.name = 'gallery_stocking_twine';
  const pinGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.028, 10);
  pinGeo.rotateZ(Math.PI / 2);
  for (const pz of [-0.52, 0.40]) {
    const pin = new THREE.Mesh(pinGeo, brassMat);
    pin.position.set(-3.44, 1.678, pz);
    stockingTwineGroup.add(pin);
  }
  const twinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const tz = THREE.MathUtils.lerp(-0.52, 0.40, t);
    const sag = Math.sin(t * Math.PI) * 0.040;
    twinePts.push(new THREE.Vector3(-3.428, 1.678 - sag, tz));
  }
  const twineCurve = new THREE.CatmullRomCurve3(twinePts);
  const twineMesh = new THREE.Mesh(
    new THREE.TubeGeometry(twineCurve, 28, 0.0045, 6, false),
    new THREE.MeshStandardMaterial({ color: '#7a5c3e', roughness: 0.92 })
  );
  stockingTwineGroup.add(twineMesh);
  group.add(stockingTwineGroup);

  // =========================================================================
  // 3C. UPPER-ROOM EVERGREEN GARLANDS (Ceiling Beams + Arch Window Rod + Left Twine)
  //     1:1 world-aligned independent GLB + InstancedMesh anti-bloom micro bulbs (#ffd98a)
  // =========================================================================
  const upperGarlandsSlot = new THREE.Group();
  upperGarlandsSlot.name = 'ceiling_festive_garlands_slot';
  group.add(upperGarlandsSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('ceiling_festive_garlands', upperGarlandsSlot, null);
  }

  // Exact Blender-calibrated micro fairy bulb points [x, y, z, radius in 0.008..0.011m] (Stage 2: bow-clearance verified)
  const garlandBulbSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    // Ceiling_Beam_Garland (66)
    [-3.3519, 3.5726, -3.1453, 0.0106], [-3.0737, 3.4964, -3.1255, 0.0107], [-2.8144, 3.3895, -3.1158, 0.0104],
    [-2.5554, 3.345, -3.1066, 0.0093], [-2.2794, 3.3532, -3.0994, 0.0091], [-1.9838, 3.3302, -3.113, 0.0093],
    [-1.7108, 3.4006, -3.1139, 0.0091], [-1.4561, 3.4919, -3.1244, 0.0089], [-0.8808, 3.4852, -3.1268, 0.0092],
    [-0.6067, 3.395, -3.1232, 0.0092], [-0.3304, 3.3699, -3.1084, 0.0092], [-0.0324, 3.3945, -3.0992, 0.0101],
    [0.2736, 3.3779, -3.1156, 0.0093], [0.5582, 3.4509, -3.1187, 0.0106], [1.2855, 3.4987, -3.1287, 0.0094],
    [1.5679, 3.4537, -3.1126, 0.0099], [1.859, 3.4277, -3.1034, 0.0094], [2.1707, 3.3888, -3.1059, 0.0103],
    [2.4832, 3.4352, -3.1035, 0.0089], [2.7714, 3.4773, -3.1116, 0.0101], [3.0525, 3.5014, -3.1281, 0.0091],
    [3.3455, 3.5869, -3.1424, 0.0106], [-3.3735, 3.5737, -1.8657, 0.0093], [-3.0974, 3.4132, -1.8469, 0.0091],
    [-2.8353, 3.3058, -1.8347, 0.0107], [-2.5919, 3.2816, -1.8205, 0.0095], [-2.3529, 3.2902, -1.8253, 0.0098],
    [-2.0948, 3.3453, -1.8438, 0.01], [-1.4279, 3.3882, -1.8492, 0.0109], [-1.1625, 3.2748, -1.8337, 0.0089],
    [-0.9176, 3.2271, -1.8235, 0.0105], [-0.6668, 3.2321, -1.8322, 0.0094], [-0.3978, 3.3123, -1.846, 0.0089],
    [0.2751, 3.3822, -1.8598, 0.0104], [0.5341, 3.3031, -1.8296, 0.0109], [0.7787, 3.2438, -1.8247, 0.0104],
    [1.0294, 3.271, -1.8258, 0.0106], [1.3066, 3.3573, -1.8342, 0.0091], [1.9672, 3.393, -1.8633, 0.0107],
    [2.2176, 3.3029, -1.8398, 0.0108], [2.4572, 3.2563, -1.8337, 0.009], [2.7074, 3.2675, -1.84, 0.0097],
    [2.981, 3.342, -1.8495, 0.0103], [3.2448, 3.4746, -1.8624, 0.0096], [-3.3681, 3.5659, -0.2681, 0.0109],
    [-3.1063, 3.407, -0.2524, 0.0106], [-2.8253, 3.2915, -0.2502, 0.0092], [-2.5483, 3.3039, -0.2213, 0.0099],
    [-2.2952, 3.2855, -0.2391, 0.0102], [-2.0428, 3.3745, -0.2498, 0.0102], [-1.4403, 3.4201, -0.2415, 0.0091],
    [-1.1455, 3.302, -0.2267, 0.0092], [-0.8695, 3.2462, -0.2221, 0.0107], [-0.6126, 3.2851, -0.2235, 0.0098],
    [-0.354, 3.3807, -0.2377, 0.0091], [0.265, 3.3762, -0.263, 0.0109], [0.5563, 3.2938, -0.2325, 0.0091],
    [0.8249, 3.2379, -0.2316, 0.0104], [1.0829, 3.2886, -0.2255, 0.0096], [1.3435, 3.3861, -0.2391, 0.009],
    [1.9621, 3.4267, -0.2433, 0.0105], [2.2445, 3.3153, -0.2345, 0.0101], [2.5036, 3.2614, -0.2356, 0.009],
    [2.7546, 3.3317, -0.2239, 0.0097], [3.0134, 3.4052, -0.2386, 0.0095], [3.2965, 3.5288, -0.2589, 0.0103],
    // Window_Rod_Garland (13)
    [1.323, 3.3261, -3.5068, 0.0092], [1.4781, 3.2745, -3.4999, 0.0088], [1.6229, 3.2678, -3.4987, 0.0085],
    [1.7684, 3.3339, -3.5054, 0.0103], [1.9186, 3.2795, -3.5096, 0.0092], [2.0718, 3.298, -3.5177, 0.0086],
    [2.2297, 3.3582, -3.5188, 0.0083], [2.2436, 3.3275, -3.5236, 0.0093], [2.3815, 3.3432, -3.511, 0.0098],
    [2.514, 3.281, -3.5095, 0.0099], [2.6428, 3.3036, -3.4973, 0.0102], [2.7681, 3.3016, -3.4952, 0.0084],
    [2.8882, 3.3165, -3.4997, 0.0102],
    // LeftWall_Stocking_Garland (7)
    [-3.3883, 1.6558, -0.3423, 0.0081], [-3.3885, 1.6576, -0.2502, 0.008], [-3.3865, 1.64, -0.1542, 0.0086],
    [-3.3895, 1.6571, -0.0578, 0.0083], [-3.3883, 1.6541, 0.0379, 0.0083], [-3.3917, 1.6327, 0.1307, 0.008],
    [-3.3884, 1.6539, 0.2223, 0.0092],
  ];
  const garlandBulbGeo = new THREE.SphereGeometry(1, 8, 6);
  const garlandBulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const garlandBulbInst = new THREE.InstancedMesh(garlandBulbGeo, garlandBulbMat, garlandBulbSpecs.length);
  garlandBulbInst.name = 'upper_garland_micro_bulbs';
  garlandBulbInst.userData.ignoreAO = true;
  const garlandBulbBaseColor = new THREE.Color('#ffd98a');
  const garlandBulbWorkColor = new THREE.Color();
  const garlandBulbDummy = new THREE.Object3D();
  for (let i = 0; i < garlandBulbSpecs.length; i++) {
    const [bx, by, bz, br] = garlandBulbSpecs[i];
    garlandBulbDummy.position.set(bx, by, bz);
    garlandBulbDummy.scale.setScalar(br);
    garlandBulbDummy.updateMatrix();
    garlandBulbInst.setMatrixAt(i, garlandBulbDummy.matrix);
    garlandBulbInst.setColorAt(i, garlandBulbBaseColor.clone().multiplyScalar(0.92));
  }
  garlandBulbInst.instanceMatrix.needsUpdate = true;
  if (garlandBulbInst.instanceColor) garlandBulbInst.instanceColor.needsUpdate = true;
  group.add(garlandBulbInst);

  // =========================================================================
  // 4. ARCH-TOP MULLIONED AURORA WINDOW (Main Focal Wall Right: x = 2.24, z = -3.80)
  //    Stage 0: Frosted Night Snow -> Stage 1: Wipe Frost ->
  //    Stage 2: Shimmering GLSL Northern Aurora -> Stage 3: Santa Sleigh Flyby!
  //    Architectural arch frame & sunburst mullions live inside living_room_shell.glb!
  // =========================================================================
  const winGroup = new THREE.Group();
  winGroup.name = 'arch_aurora_window_group';
  winGroup.position.set(2.24, 1.94, -3.80);
  winGroup.rotation.y = 0;

  const winW = 1.80;
  const winH = 2.44; // local y from -1.22 (sill y=0.72) to +1.22 (arch crown y=3.16)
  const archSpringY = 0.32; // world y = 2.26
  const archR = 0.895;

  const nightSkyBgMat = new THREE.MeshBasicMaterial({ color: '#08142b', fog: false });
  const nightSkyBg = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 2.95),
    nightSkyBgMat
  );
  nightSkyBg.position.z = -0.62;
  nightSkyBg.renderOrder = 0;
  winGroup.add(nightSkyBg);

  // Custom GLSL flowing Northern Lights Aurora Curtain visible outside arch window!
  const auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.0 },
    uNightDim: { value: 1.0 },
    uCol1: { value: new THREE.Vector3(0.14, 0.88, 0.66) },
    uCol2: { value: new THREE.Vector3(0.20, 0.62, 0.96) },
    uCol3: { value: new THREE.Vector3(0.56, 0.34, 0.94) },
  };
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: auroraUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uNightDim;
      uniform vec3 uCol1;
      uniform vec3 uCol2;
      uniform vec3 uCol3;
      void main() {
        if (uOpacity <= 0.005) discard;
        vec2 uv = vUv;
        float w1 = sin(uv.x * 5.2 + uTime * 0.65) * 0.12 + sin(uv.x * 11.0 - uTime * 0.42) * 0.05;
        float band1 = exp(-pow((uv.y - (0.68 + w1)) * 5.6, 2.0));
        float w2 = cos(uv.x * 4.4 - uTime * 0.52) * 0.10 + sin(uv.x * 8.5 + uTime * 0.78) * 0.04;
        float band2 = exp(-pow((uv.y - (0.56 + w2)) * 7.2, 2.0));
        float rays = 0.65 + 0.35 * sin(uv.x * 36.0 + uTime * 1.4 + uv.y * 8.0);
        float lowerNightMask = smoothstep(0.28, 0.64, uv.y);
        float verticalFade = lowerNightMask * smoothstep(1.0, 0.80, uv.y);
        float edgeFade = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x);

        vec3 rawCol = uCol1 * band1 * 0.88 + mix(uCol2, uCol3, smoothstep(0.35, 0.9, uv.y)) * band2 * 0.56;
        vec3 deepNightTint = vec3(0.025, 0.06, 0.16);
        vec3 col = mix(deepNightTint, rawCol, smoothstep(0.24, 0.64, uv.y));
        float alpha = clamp((band1 + band2 * 0.58) * rays * verticalFade * edgeFade, 0.0, 0.82) * uOpacity;
        gl_FragColor = vec4(col * 0.60 * uNightDim, alpha * 0.72 * uNightDim);
      }
    `,
  });
  const auroraPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.72), auroraMat);
  auroraPlane.position.z = -0.54;
  auroraPlane.renderOrder = 1;
  winGroup.add(auroraPlane);

  // Smooth radial-gradient moon & halo (zero hard polygon edges)
  const softMoonTex = createSoftMoonTexture();
  const outMoonMat = new THREE.SpriteMaterial({
    map: softMoonTex,
    color: '#d4e6ff',
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const outMoon = new THREE.Sprite(outMoonMat);
  outMoon.position.set(-0.28, 0.64, -0.50);
  outMoon.scale.set(1.02, 1.02, 1);
  outMoon.renderOrder = 2;
  winGroup.add(outMoon);

  // Stage 3: Dark vector Santa & Reindeer Sleigh silhouette + golden stardust trail in front of aurora
  const { group: windowSanta, trailUniforms: santaTrailUniforms } = createWindowSantaSilhouette();
  windowSanta.position.set(1.6, 0.24, -0.46);
  windowSanta.scale.setScalar(0.68);
  windowSanta.visible = false;
  winGroup.add(windowSanta);

  // S10 Finale Act 2: 2.5D Chroma-Key Video Sleigh Plane outside the arched window (3.8~4.5m exterior depth!)
  const finaleSleighPivot = new THREE.Group();
  finaleSleighPivot.name = 'finale_window_hero_sleigh';
  finaleSleighPivot.visible = false;
  winGroup.add(finaleSleighPivot);

  // 1x1 bright-green placeholder texture so ShaderMaterial stays cleanly transparent before video frames arrive
  const finalePlaceholderData = new Uint8Array([32, 240, 26, 255]);
  const finalePlaceholderTex = new THREE.DataTexture(finalePlaceholderData, 1, 1, THREE.RGBAFormat);
  finalePlaceholderTex.needsUpdate = true;

  const cfgChroma = FINALE_SLEIGH_CHROMA_CONFIG;
  const finaleSleighVideoUniforms = {
    uMap: { value: finalePlaceholderTex as THREE.Texture },
    uKeyColor: { value: new THREE.Vector3(cfgChroma.uKeyColor[0], cfgChroma.uKeyColor[1], cfgChroma.uKeyColor[2]) },
    uSimilarity: { value: cfgChroma.uSimilarity },
    uSmoothness: { value: cfgChroma.uSmoothness },
    uSpill: { value: cfgChroma.uSpill },
    uMinGreenLuma: { value: cfgChroma.uMinGreenLuma },
    uMinGreenExcess: { value: cfgChroma.uMinGreenExcess },
    uEdgeFadeX: { value: cfgChroma.uEdgeFadeX },
    uEdgeFadeY: { value: cfgChroma.uEdgeFadeY },
    uBrightness: { value: cfgChroma.uBrightness },
    uNightTintStrength: { value: cfgChroma.uNightTintStrength },
    uNightTintColor: {
      value: new THREE.Vector3(
        cfgChroma.uNightTintColor[0],
        cfgChroma.uNightTintColor[1],
        cfgChroma.uNightTintColor[2]
      ),
    },
    uWarmGlowProtect: { value: cfgChroma.uWarmGlowProtect },
    uOpacity: { value: 0.0 },
  };

  const finaleSleighVideoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    side: THREE.FrontSide,
    uniforms: finaleSleighVideoUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uMap;
      uniform vec3 uKeyColor;
      uniform float uSimilarity;
      uniform float uSmoothness;
      uniform float uSpill;
      uniform float uMinGreenLuma;
      uniform float uMinGreenExcess;
      uniform float uEdgeFadeX;
      uniform float uEdgeFadeY;
      uniform float uBrightness;
      uniform float uNightTintStrength;
      uniform vec3 uNightTintColor;
      uniform float uWarmGlowProtect;
      uniform float uOpacity;

      vec2 rgbToCbCr(vec3 c) {
        float cb = -0.168736 * c.r - 0.331264 * c.g + 0.500000 * c.b;
        float cr =  0.500000 * c.r - 0.418688 * c.g - 0.081312 * c.b;
        return vec2(cb, cr);
      }

      void main() {
        if (uOpacity <= 0.002) discard;

        vec4 texSample = texture2D(uMap, vUv);
        vec3 srgb = texSample.rgb;

        // 1. Chroma distance in YCbCr plane (matches measured sRGB key green RGB 32,240,26)
        vec2 pxCbCr = rgbToCbCr(srgb);
        vec2 keyCbCr = rgbToCbCr(uKeyColor);
        float chromaDist = distance(pxCbCr, keyCbCr);
        float chromaAlpha = smoothstep(uSimilarity, uSimilarity + max(0.001, uSmoothness), chromaDist);

        // 2. High-saturation bright-green gate: protects the dark-green gift box inside Santa's sack!
        float maxRB = max(srgb.r, srgb.b);
        float gExcess = srgb.g - maxRB;
        float brightGreenGate =
          smoothstep(uMinGreenLuma, uMinGreenLuma + 0.18, srgb.g) *
          smoothstep(uMinGreenExcess, uMinGreenExcess + 0.14, gExcess);

        float keyAlpha = mix(1.0, chromaAlpha, brightGreenGate);

        // 3. Strong edge & fringe Despill (eliminates green halo on antlers, legs, and reins)
        float edgeSpillWeight = clamp(
          (1.0 - keyAlpha) * 1.65 +
          smoothstep(0.02, 0.22, gExcess) * 0.92,
          0.0,
          1.0
        ) * uSpill;

        vec3 despilled = srgb;
        if (gExcess > 0.0 && edgeSpillWeight > 0.001) {
          float neutralG = mix(maxRB * 0.92, 0.5 * (srgb.r + srgb.b), 0.35);
          despilled.g = mix(srgb.g, min(srgb.g, neutralG), edgeSpillWeight);
          float removedG = max(0.0, srgb.g - despilled.g);
          despilled.r = clamp(despilled.r + removedG * 0.04 * (1.0 - keyAlpha), 0.0, 1.0);
          despilled.b = clamp(despilled.b + removedG * 0.06 * (1.0 - keyAlpha), 0.0, 1.0);
        }
        // Suppress residual bright fringe on semi-transparent keyed edges
        despilled *= mix(0.72, 1.0, smoothstep(0.05, 0.85, keyAlpha));

        // 4. Soft horizontal & vertical edge feathering + flight envelope fade
        float edgeMaskX = smoothstep(0.0, max(0.001, uEdgeFadeX), vUv.x)
                        * smoothstep(1.0, 1.0 - max(0.001, uEdgeFadeX), vUv.x);
        float edgeMaskY = smoothstep(0.0, max(0.001, uEdgeFadeY), vUv.y)
                        * smoothstep(1.0, 1.0 - max(0.001, uEdgeFadeY), vUv.y);
        float finalAlpha = keyAlpha * edgeMaskX * edgeMaskY * uOpacity;
        if (finalAlpha <= 0.008) discard;

        // 5. Detect glowing warm highlights (brass sleigh lanterns & Rudolph's glowing red nose) to preserve brightness
        float lanternMask = smoothstep(0.64, 0.88, despilled.r)
                          * smoothstep(0.52, 0.78, despilled.g)
                          * smoothstep(0.62, 0.28, despilled.b)
                          * smoothstep(0.18, 0.42, despilled.r - despilled.b);
        float noseMask = smoothstep(0.68, 0.90, despilled.r)
                       * smoothstep(0.16, 0.38, despilled.r - despilled.g)
                       * smoothstep(0.28, 0.54, despilled.r - despilled.b);
        float warmProtect = clamp(max(lanternMask, noseMask) * uWarmGlowProtect, 0.0, 1.0);

        // 6. Convert despilled sRGB -> Linear for Three.js HDR OutputPass, then apply 1956 dark night grading
        vec3 linCol = pow(max(despilled, vec3(0.0)), vec3(2.2));
        float shadeMul = mix(uBrightness, 1.06, warmProtect);
        vec3 graded = linCol * shadeMul;
        graded = mix(graded, pow(max(graded, vec3(0.0)), vec3(1.06)), (1.0 - warmProtect) * 0.45);

        // Blend ~15%~20% cool exterior winter-night blue while shielding lanterns & Rudolph's nose
        float lumaLin = dot(graded, vec3(0.2126, 0.7152, 0.0722));
        float nightMix = uNightTintStrength * (1.0 - warmProtect * 0.88);
        vec3 nightBlended = mix(graded, uNightTintColor * (0.42 + lumaLin * 1.18), nightMix);
        nightBlended += linCol * warmProtect * vec3(0.18, 0.11, 0.03);

        gl_FragColor = vec4(nightBlended, finalAlpha);
      }
    `,
  });

  const finaleSleighPlaneGeo = new THREE.PlaneGeometry(
    cfgChroma.planeWidth,
    cfgChroma.planeWidth / cfgChroma.videoAspect
  );
  const finaleSleighPlaneMesh = new THREE.Mesh(finaleSleighPlaneGeo, finaleSleighVideoMat);
  finaleSleighPlaneMesh.name = 'finale_window_sleigh_video_plane';
  finaleSleighPlaneMesh.renderOrder = 4;
  finaleSleighPivot.add(finaleSleighPlaneMesh);

  let finaleSleighVideo: HTMLVideoElement | null = null;
  let finaleSleighVideoTex: THREE.VideoTexture | null = null;
  let finaleSleighVideoReady = false;
  let finaleSleighVideoFailed = false;
  let finaleSleighVideoPendingPlay = false;

  // Gentle right-to-left exterior arc at 3.8~4.55m outside the arched window;
  // full 6-reindeer + waving Santa silhouette fits cleanly inside the open pane below the heavy transom beam!
  const finaleSleighCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.15, 0.24, -4.45),
    new THREE.Vector3(2.18, 0.38, -4.02),
    new THREE.Vector3(0.06, 0.47, -3.82),
    new THREE.Vector3(-2.12, 0.56, -4.05),
    new THREE.Vector3(-5.25, 0.84, -4.55),
  ]);

  interface FinaleStardust {
    active: boolean;
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
    baseScale: number;
  }
  const finaleStardustPool: FinaleStardust[] = [];
  for (let i = 0; i < 24; i++) {
    const mat = new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#f4efe4',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
      fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 6;
    sp.visible = false;
    winGroup.add(sp);
    finaleStardustPool.push({
      active: false,
      sprite: sp,
      mat,
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1,
      phase: 0,
      baseScale: 0.01,
    });
  }
  let finaleStardustActiveCount = 0;
  let finaleStardustSpawnAccum = 0;
  let finaleWindowCinemaActive = false;
  let finaleAuroraBoost: number | null = null;
  let finaleSleighActive = false;
  let finaleSleighElapsed = 0;
  let finaleSleighDuration = 7.8;
  const finaleSleighWorldPos = new THREE.Vector3(2.24, 2.40, -7.62);
  const finaleWindowCenterWorld = new THREE.Vector3(2.24, 2.04, -3.80);
  const finaleTmpPt = new THREE.Vector3();

  const safeResetSleighVideo = (pauseIt: boolean): void => {
    if (!finaleSleighVideo) return;
    if (pauseIt) {
      try {
        finaleSleighVideo.pause();
      } catch {
        // Ignore browser media pause exceptions
      }
    }
    try {
      if (finaleSleighVideo.readyState >= 1) {
        finaleSleighVideo.currentTime = 0;
      }
    } catch {
      // Ignore seek errors before metadata is loaded
    }
  };

  const fallbackFinaleSleighToVector = (reason?: unknown): void => {
    if (reason) {
      console.warn('[FinaleSleighVideo] 自动播放或解码受阻，本场回退至窗外矢量剪影:', reason);
    }
    finaleSleighVideoFailed = true;
    finaleSleighVideoReady = false;
    finaleSleighVideoPendingPlay = false;
    finaleSleighPivot.visible = false;
    finaleSleighVideoUniforms.uOpacity.value = 0;
    if (finaleSleighActive) {
      santaFlyProgress = 0;
      windowSanta.visible = true;
    }
  };

  const safePlaySleighVideoFromStart = (): void => {
    if (!finaleSleighVideo || finaleSleighVideoFailed) return;
    const videoRef = finaleSleighVideo;
    safeResetSleighVideo(false);
    try {
      const p = videoRef.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (finaleSleighVideo !== videoRef || !finaleSleighActive) return;
          // Autoplay rejection / decoder error: fall back cleanly to vector silhouette instead of freezing on frame 0
          fallbackFinaleSleighToVector(err);
        });
      }
    } catch (err) {
      fallbackFinaleSleighToVector(err);
    }
  };

  const disposeFinaleSleighVideoElement = (): void => {
    const oldVideo = finaleSleighVideo;
    finaleSleighVideo = null;
    finaleSleighVideoReady = false;
    finaleSleighVideoPendingPlay = false;
    if (oldVideo) {
      try {
        oldVideo.pause();
        oldVideo.removeAttribute('src');
        oldVideo.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (finaleSleighVideoTex) {
      finaleSleighVideoUniforms.uMap.value = finalePlaceholderTex;
      finaleSleighVideoTex.dispose();
      finaleSleighVideoTex = null;
    }
  };

  const ensureFinaleSleighVideo = (allowRetry = false): void => {
    if (finaleSleighVideo && !finaleSleighVideoFailed) return;
    if (finaleSleighVideoFailed) {
      if (!allowRetry) return;
      disposeFinaleSleighVideoElement();
      finaleSleighVideoFailed = false;
    }
    try {
      const resolvedSrc = resolveFinaleSleighVideoUrl(cfgChroma.videoUrl);
      const video = document.createElement('video');
      try {
        const parsed = new URL(resolvedSrc, window.location.href);
        if (parsed.origin !== window.location.origin) {
          video.crossOrigin = 'anonymous';
        }
      } catch {
        // Same-origin relative URL does not need crossOrigin
      }
      video.src = resolvedSrc;
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.loop = true;
      video.preload = 'auto';

      const onCanPlay = () => {
        if (finaleSleighVideo !== video) return;
        finaleSleighVideoFailed = false;
        finaleSleighVideoReady = true;
        if (!finaleSleighVideoTex) {
          const vTex = new THREE.VideoTexture(video);
          vTex.minFilter = THREE.LinearFilter;
          vTex.magFilter = THREE.LinearFilter;
          vTex.generateMipmaps = false;
          // Keep raw sRGB bytes in shader so chroma key matches measured RGB 1:1, then shader converts to Linear
          vTex.colorSpace = THREE.NoColorSpace;
          finaleSleighVideoTex = vTex;
          finaleSleighVideoUniforms.uMap.value = vTex;
        }
        if (finaleSleighVideoPendingPlay && finaleSleighActive && video.paused) {
          finaleSleighVideoPendingPlay = false;
          safePlaySleighVideoFromStart();
        }
      };

      const onError = () => {
        if (finaleSleighVideo !== video) return;
        const err = video.error;
        console.warn(
          '[FinaleSleighVideo] 视频加载失败，本场回退至窗外矢量剪影（下次播放将自动重试）:',
          resolvedSrc,
          err ? `code=${err.code} ${err.message || ''}` : ''
        );
        fallbackFinaleSleighToVector();
      };

      video.addEventListener('loadeddata', onCanPlay);
      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('error', onError);
      finaleSleighVideo = video;
      video.load();
    } catch {
      finaleSleighVideoFailed = true;
    }
  };

  // Deep blue-black distant pine treeline silhouette between window glass and aurora plane for exterior depth
  const distantPineTex = createDistantPineSilhouetteTexture();
  const distantPineMat = new THREE.MeshBasicMaterial({
    map: distantPineTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.96,
    fog: false,
  });
  const distantPinePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.48, 1.36),
    distantPineMat
  );
  distantPinePlane.position.set(0, -0.56, -0.42);
  distantPinePlane.renderOrder = 3;
  winGroup.add(distantPinePlane);

  // Soft circular feathered outdoor snowflakes via custom ShaderMaterial
  const winSnowCount = 140;
  const winSnowPos = new Float32Array(winSnowCount * 3);
  const winSnowSizes = new Float32Array(winSnowCount);
  const winSnowAlphas = new Float32Array(winSnowCount);
  for (let i = 0; i < winSnowCount; i++) {
    winSnowPos[i * 3] = (Math.random() - 0.5) * 1.92;
    winSnowPos[i * 3 + 1] = (Math.random() - 0.5) * 2.42;
    winSnowPos[i * 3 + 2] = -0.32 - Math.random() * 0.14;
    winSnowSizes[i] = 3.4 + Math.pow(Math.random(), 1.6) * 8.2;
    winSnowAlphas[i] = 0.36 + Math.random() * 0.56;
  }
  const winSnowGeo = new THREE.BufferGeometry();
  winSnowGeo.setAttribute('position', new THREE.BufferAttribute(winSnowPos, 3));
  winSnowGeo.setAttribute('aSize', new THREE.BufferAttribute(winSnowSizes, 1));
  winSnowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(winSnowAlphas, 1));
  const winSnowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (2.6 / max(0.8, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, r);
        float alpha = pow(soft, 1.25) * vAlpha;
        gl_FragColor = vec4(0.92, 0.96, 1.0, alpha);
      }
    `,
  });
  const winSnowPoints = new THREE.Points(winSnowGeo, winSnowMat);
  winSnowPoints.renderOrder = 6;
  winGroup.add(winSnowPoints);

  // Windowsill festive evergreen pine sprig + twin antique brass chambersticks (y_local = -1.22 -> y_world = 0.72)
  const windowsillAccentSlot = new THREE.Group();
  windowsillAccentSlot.name = 'windowsill_festive_accent_slot';
  windowsillAccentSlot.position.set(0, -1.22, 0.08);
  winGroup.add(windowsillAccentSlot);

  const votiveFallback = new THREE.Group();
  votiveFallback.name = 'windowsill_votive_procedural_fallback';
  for (const sx of [-0.56, 0.56]) {
    const votive = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.030, 0.082, 10),
      new THREE.MeshStandardMaterial({ color: '#f5e8d0', roughness: 0.5 })
    );
    votive.position.set(sx, 0.041, 0);
    votiveFallback.add(votive);

    // Keep existing animated warm candle halos & candleBlend linkage
    const vHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSprite,
        color: '#ffca6b',
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    vHalo.position.set(sx, -1.22 + 0.12, 0.08);
    vHalo.scale.set(0.24, 0.24, 1);
    candleHalos.push(vHalo);
    winGroup.add(vHalo);
  }
  windowsillAccentSlot.add(votiveFallback);

  if (assetLoader) {
    void assetLoader.mountModelSlot(
      'windowsill_festive_accent',
      windowsillAccentSlot,
      votiveFallback,
      { skipNormalize: true },
      (glb) => {
        glb.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (!(m instanceof THREE.MeshStandardMaterial)) continue;
            const lname = m.name.toLowerCase();
            if (lname.includes('ws_pine')) {
              m.envMapIntensity = 0.36;
              m.needsUpdate = true;
            } else if (lname.includes('ws_flametip')) {
              m.emissiveIntensity = 1.15;
              m.needsUpdate = true;
            }
          }
        });
      }
    );
  }

  // Heavy Pleated Crimson Velvet Drapery Curtains + Brass Rod Finials + Gold Tie-Backs flanking the arch window!
  const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, winW + 0.96, 12), brassMat);
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set(0, 1.38, 0.15);
  winGroup.add(curtainRod);
  for (const s of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), brassMat);
    finial.position.set(s * (winW / 2 + 0.48), 1.38, 0.15);
    winGroup.add(finial);
  }

  const curtainSlot = new THREE.Group();
  curtainSlot.name = 'arch_window_curtains_slot';
  winGroup.add(curtainSlot);

  const curtainFallback = new THREE.Group();
  curtainFallback.name = 'arch_window_curtains_procedural_fallback';
  const curtainMat = new THREE.MeshStandardMaterial({
    color: '#5a0e16',
    roughness: 0.88,
    side: THREE.DoubleSide,
    envMapIntensity: 0.20,
  });
  for (const s of [-1, 1]) {
    const pleatGeo = new THREE.PlaneGeometry(0.48, 2.92, 16, 12);
    const pPos = pleatGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const wave = Math.sin(px * 30.0) * 0.072 + Math.cos(px * 15.0) * 0.02;
      const cinch = 1 - Math.exp(-Math.pow((py + 0.34) * 2.3, 2)) * 0.36;
      const flare = py < -0.34 ? 1 + (-py - 0.34) * 0.07 : 1;
      pPos.setXYZ(i, px * cinch * flare, py, wave);
    }
    pleatGeo.computeVertexNormals();
    const curtain = new THREE.Mesh(pleatGeo, curtainMat);
    curtain.position.set(s * (winW / 2 + 0.20), -0.08, 0.14);
    curtain.castShadow = true;
    curtainFallback.add(curtain);

    // Golden braided curtain tie-back cord & tassel!
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 18), brassMat);
    tie.rotation.x = Math.PI / 2;
    tie.scale.set(0.95, 0.58, 1);
    tie.position.set(s * (winW / 2 + 0.20), -0.42, 0.14);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 8), brassMat);
    tassel.position.set(s * (winW / 2 + 0.06), -0.51, 0.19);
    curtainFallback.add(tie, tassel);
  }
  curtainSlot.add(curtainFallback);

  if (assetLoader) {
    void assetLoader.mountModelSlot(
      'arch_window_curtains',
      curtainSlot,
      curtainFallback,
      { skipNormalize: true },
      (glb) => {
        glb.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = true;
          child.receiveShadow = true;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            if (!(m instanceof THREE.MeshStandardMaterial)) continue;
            const lname = m.name.toLowerCase();
            if (lname.includes('velvet')) {
              m.envMapIntensity = 0.28;
              m.needsUpdate = true;
            }
          }
        });
      }
    );
  }

  // Arch-fitted Frosted Glass Layer (fades cleanly when wiped in Stage 1+)
  const archShape = new THREE.Shape();
  archShape.moveTo(-archR, -1.22);
  archShape.lineTo(archR, -1.22);
  archShape.lineTo(archR, archSpringY);
  archShape.absarc(0, archSpringY, archR, 0, Math.PI, false);
  archShape.closePath();
  const archGlassGeo = new THREE.ShapeGeometry(archShape, 28);
  // Normalize UVs cleanly into [0, 1] for frost texture
  const gPos = archGlassGeo.attributes.position;
  const gUv = archGlassGeo.attributes.uv;
  for (let i = 0; i < gPos.count; i++) {
    gUv.setXY(i, (gPos.getX(i) + archR) / (archR * 2), (gPos.getY(i) + 1.22) / winH);
  }
  gUv.needsUpdate = true;

  const frostMat = new THREE.MeshBasicMaterial({
    map: frostTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    fog: false,
  });
  const frostPane = new THREE.Mesh(archGlassGeo, frostMat);
  frostPane.position.z = -0.18;
  frostPane.renderOrder = 7;
  winGroup.add(frostPane);

  const windowHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(winW, winH, 0.35),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  winGroup.add(windowHitMesh);
  group.add(winGroup);

  // =========================================================================
  // 5. COZY MID-CENTURY FURNITURE (Tightly pulled toward hearth for rich depth layering!)
  // =========================================================================
  const coffeeTable = new THREE.Group();
  coffeeTable.position.set(-0.12, 0, -0.66);
  const coffeeTableFallback = new THREE.Group();
  coffeeTableFallback.name = 'coffee_table_procedural_fallback';

  const tableTopMat = new THREE.MeshStandardMaterial({
    map: floorPBR.map,
    bumpMap: floorPBR.bumpMap,
    bumpScale: 0.018,
    roughnessMap: floorPBR.roughnessMap,
    color: '#8f5d3c',
    roughness: 0.34,
    metalness: 0.06,
  });
  if (assetLoader) {
    void assetLoader.upgradeMaterialWithPBR(tableTopMat, 'wood_floor', {
      repeatX: 1.5,
      repeatY: 1.0,
      normalScale: 0.55,
      roughness: 0.34,
      colorTint: '#b07c55',
      envMapIntensity: 0.95,
    });
  }
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.08, 1.00), tableTopMat);
  tableTop.position.y = 0.52;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  coffeeTableFallback.add(tableTop);
  const tableShelf = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.04, 0.72), darkOakMat);
  tableShelf.position.y = 0.2;
  coffeeTableFallback.add(tableShelf);
  for (const [lx, lz] of [
    [-0.84, -0.38],
    [0.84, -0.38],
    [-0.84, 0.38],
    [0.84, 0.38],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.52, 8), darkOakMat);
    leg.position.set(lx, 0.26, lz);
    leg.castShadow = true;
    coffeeTableFallback.add(leg);
  }
  coffeeTable.add(coffeeTableFallback);
  group.add(coffeeTable);
  if (assetLoader) {
    void assetLoader.mountModelSlot('coffee_table', coffeeTable, coffeeTableFallback);
  }

  // 1950s Leather Armchair positioned snugly to catch warm downward floor-lamp light (18cm+ clear of lamp & generous open aisle!)
  const chair = new THREE.Group();
  chair.position.set(-2.44, 0, -0.66);
  chair.rotation.y = 0.96;
  const chairFallback = new THREE.Group();
  const chairMat = new THREE.MeshStandardMaterial({ color: '#6b1c1f', roughness: 0.84 });
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.88), chairMat);
  cSeat.position.y = 0.34;
  cSeat.castShadow = true;
  const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 0.22), chairMat);
  cBack.position.set(0, 0.82, -0.34);
  cBack.rotation.x = -0.12;
  cBack.castShadow = true;
  chairFallback.add(cSeat, cBack);
  for (const sx of [-0.46, 0.46]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.86), chairMat);
    arm.position.set(sx, 0.52, 0);
    chairFallback.add(arm);
  }
  chair.add(chairFallback);
  group.add(chair);
  if (assetLoader) {
    void assetLoader.mountModelSlot('armchair', chair, chairFallback, undefined, (glb) => {
      // Hide old pre-baked throw blanket & pillow so the new Scottish plaid throw & sleeping cat sit cleanly!
      glb.traverse((obj) => {
        if (!obj.name) return;
        const low = obj.name.toLowerCase();
        if (low.includes('christmas_tartan_blanket') || low.includes('christmas_velvet_pillow')) {
          obj.visible = false;
        }
      });
    });
    const throwSlot = new THREE.Group();
    throwSlot.name = 'armchair_plaid_throw_slot';
    chair.add(throwSlot);
    void assetLoader.mountModelSlot('armchair_plaid_throw', throwSlot, null);
  }

  // 1950s Turned-Walnut & Brass Round Side Table beside the Victorian Armchair (holds vintage_radio.glb at y = 0.56!)
  const sideTable = new THREE.Group();
  sideTable.position.set(-2.22, 0, 0.24);
  const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.255, 0.036, 28), tableTopMat);
  stTop.position.y = 0.542;
  stTop.castShadow = true;
  stTop.receiveShadow = true;
  const stRim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.008, 8, 28), brassMat);
  stRim.rotation.x = Math.PI / 2;
  stRim.position.y = 0.556;
  const stShelf = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.022, 22), darkOakMat);
  stShelf.position.y = 0.19;
  stShelf.receiveShadow = true;
  sideTable.add(stTop, stRim, stShelf);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.011, 0.535, 10), darkOakMat);
    leg.position.set(Math.cos(a) * 0.18, 0.265, Math.sin(a) * 0.18);
    leg.rotation.z = -Math.cos(a) * 0.08;
    leg.rotation.x = Math.sin(a) * 0.08;
    leg.castShadow = true;
    const footCap = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.055, 8), brassMat);
    footCap.position.set(Math.cos(a) * 0.20, 0.028, Math.sin(a) * 0.20);
    sideTable.add(leg, footCap);
  }
  group.add(sideTable);

  // --- INTERACTIVE 1950s PLEATED BRASS FLOOR LAMP (Slim sculpted GLB: r_base=0.19m, r_shade=0.23m, clear of bookshelf/train/armchair!) ---
  const floorLamp = new THREE.Group();
  floorLamp.position.set(-2.86, 0, -1.44);
  floorLamp.rotation.y = 0.72;

  const floorLampFallback = new THREE.Group();
  floorLampFallback.name = 'floor_lamp_procedural_fallback';
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.065, 20), brassMat);
  lampBase.position.y = 0.033;
  const lampCollar = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), brassMat);
  lampCollar.position.y = 0.09;
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 1.72, 10), brassMat);
  lampPole.position.y = 0.90;

  // Pleated fabric lampshade fallback
  const shadeGeo = new THREE.CylinderGeometry(0.132, 0.228, 0.36, 48, 2, true);
  const sPos = shadeGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vz = sPos.getZ(i);
    const a = Math.atan2(vz, vx);
    const r = Math.hypot(vx, vz);
    const pleat = 1 + Math.sin(a * 24) * 0.032;
    sPos.setX(i, Math.cos(a) * r * pleat);
    sPos.setZ(i, Math.sin(a) * r * pleat);
  }
  shadeGeo.computeVertexNormals();
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: '#c9a676',
    emissive: '#c97b2c',
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  const lampShade = new THREE.Mesh(shadeGeo, lampShadeMat);
  lampShade.position.y = 1.74;
  // Brass pull-chain switch hanging neatly under shade
  const pullChain = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.20, 6), brassMat);
  pullChain.position.set(0.07, 1.54, 0.055);
  const pullBead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), brassMat);
  pullBead.position.set(0.07, 1.44, 0.055);
  floorLampFallback.add(lampBase, lampCollar, lampPole, lampShade, pullChain, pullBead);

  const lampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: '#f2a952',
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lampHalo.position.y = 1.72;
  lampHalo.scale.set(0.62, 0.62, 1);
  const floorLampHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.22, 2.02, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  floorLampHitMesh.position.y = 1.01;
  floorLamp.add(floorLampFallback, lampHalo, floorLampHitMesh);
  group.add(floorLamp);

  let glbFloorLampShadeMat: THREE.MeshStandardMaterial | null = null;
  let glbFloorLampBulbMat: THREE.MeshStandardMaterial | null = null;
  if (assetLoader) {
    void assetLoader.mountModelSlot('pleated_floor_lamp', floorLamp, floorLampFallback, undefined, (glb) => {
      glb.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!(m instanceof THREE.MeshStandardMaterial)) continue;
          if (m.name.includes('PleatedParchment')) {
            glbFloorLampShadeMat = m;
            m.emissive.set('#c97b2c');
            m.emissiveIntensity = THREE.MathUtils.lerp(0.32, 0.03, candleBlend);
          } else if (m.name.includes('WarmFilament')) {
            glbFloorLampBulbMat = m;
            m.emissive.set('#ffce73');
            m.emissiveIntensity = THREE.MathUtils.lerp(2.4, 0.08, candleBlend);
          }
        }
      });
    });
  }

  // Vintage 1956 bent-ash wooden sled relocated out of the main aisle to the open left-front parlor corner (-2.78, 0, 0.72)
  const sledSlot = new THREE.Group();
  sledSlot.name = 'reading_corner_wooden_sled';
  sledSlot.position.set(-2.78, 0, 0.72);
  sledSlot.rotation.y = 0.56;
  group.add(sledSlot);
  if (assetLoader) {
    void assetLoader.mountModelSlot('wooden_sled', sledSlot, null, {
      maxExtent: 0.78,
      alignY: 'ground',
    });
  }

  // =========================================================================
  // 5B. RIGHT-WALL 1956 VINTAGE UPRIGHT PIANO CORNER, BAROQUE MIRROR & SCONCES
  //     Centered inside right-wall rear decorative moulding bay (Z = -1.85),
  //     leaving generous 0.45m+ clearance from right arch window gifts/curtain!
  // =========================================================================
  const extraDisposableTex: THREE.Texture[] = [];
  const extraDisposableMats: THREE.Material[] = [garlandBulbMat];
  const extraDisposableGeos: THREE.BufferGeometry[] = [garlandBulbGeo];
  let mirrorReflector: Reflector | null = null;

  const pianoSlot = new THREE.Group();
  pianoSlot.name = 'right_wall_vintage_piano';
  pianoSlot.position.set(3.435, 0.0, -1.85);
  pianoSlot.rotation.y = -Math.PI / 2;
  group.add(pianoSlot);

  const pianoHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.46, 1.26, 0.72),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pianoHitMesh.position.set(0, 0.64, 0.34);
  pianoSlot.add(pianoHitMesh);

  let pianoKeysNode: THREE.Object3D | null = null;
  let pianoKeysBaseRotX = 0;
  let pianoKeysBasePosY = 0.752;
  let pianoLampEmitMat: THREE.MeshStandardMaterial | null = null;
  let pianoCandleFlameNode: THREE.Object3D | null = null;
  const pianoCandleBaseScale = new THREE.Vector3(1, 1, 1);

  const sconceShadeMats: THREE.MeshStandardMaterial[] = [];
  const sconceBulbMats: THREE.MeshStandardMaterial[] = [];

  if (assetLoader) {
    void assetLoader.mountModelSlot('vintage_upright_piano', pianoSlot, null, {
      skipNormalize: true,
    }).then((glb) => {
      if (!glb) return;
      pianoKeysNode = findNamedNode(glb, ['Piano_Keys']);
      if (pianoKeysNode) {
        pianoKeysBaseRotX = pianoKeysNode.rotation.x;
        pianoKeysBasePosY = pianoKeysNode.position.y;
      }
      const lampEmit = findNamedNode(glb, ['Piano_Lamp_Emit']);
      if (lampEmit) {
        lampEmit.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (m && m.isMeshStandardMaterial) {
              m.emissive.set('#ffd894');
              m.emissiveIntensity = THREE.MathUtils.lerp(1.15, 0.48, candleBlend);
              pianoLampEmitMat = m;
            }
          }
        });
      }
      const flame = findNamedNode(glb, ['Piano_Candle_Flame']);
      if (flame) {
        pianoCandleFlameNode = flame;
        pianoCandleBaseScale.copy(flame.scale);
      }
    });
  }

  // Aged mercury vignette + mottled tarnish glass overlay texture for Baroque Mirror
  const createAgedMercuryOverlayTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    const rad = ctx.createRadialGradient(128, 128, 46, 128, 128, 178);
    rad.addColorStop(0.0, 'rgba(32, 24, 18, 0.04)');
    rad.addColorStop(0.62, 'rgba(34, 25, 17, 0.14)');
    rad.addColorStop(0.86, 'rgba(28, 19, 12, 0.42)');
    rad.addColorStop(1.0, 'rgba(18, 12, 8, 0.68)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 65; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const dist = 68 + ((i * 37) % 58);
      const px = 128 + Math.cos(ang) * dist;
      const py = 128 + Math.sin(ang) * dist;
      const r = 4 + (i % 7) * 2.2;
      const g = ctx.createRadialGradient(px, py, 0.5, px, py, r);
      g.addColorStop(0, 'rgba(42, 34, 24, 0.24)');
      g.addColorStop(1, 'rgba(42, 34, 24, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    extraDisposableTex.push(tex);
    return tex;
  };

  // Baroque Wall Mirror centered inside right-wall rear decorative moulding frame (Z = -1.85, Y = 2.35)
  const mirrorSlot = new THREE.Group();
  mirrorSlot.name = 'right_wall_baroque_mirror';
  mirrorSlot.position.set(3.495, 2.35, -1.85);
  mirrorSlot.rotation.y = -Math.PI / 2;
  group.add(mirrorSlot);

  if (assetLoader) {
    void assetLoader.mountModelSlot('baroque_wall_mirror', mirrorSlot, null, {
      skipNormalize: true,
    }).then((glb) => {
      if (!glb) return;
      const surf = findNamedNode(glb, ['Mirror_Surface']);
      let mw = 0.86;
      let mh = 0.70;
      let cx = 0;
      let cy = 0;
      let cz = 0.022;
      if (surf) {
        glb.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(surf);
        const minL = mirrorSlot.worldToLocal(box.min.clone());
        const maxL = mirrorSlot.worldToLocal(box.max.clone());
        mw = Math.max(0.4, Math.abs(maxL.x - minL.x));
        mh = Math.max(0.4, Math.abs(maxL.y - minL.y));
        cx = (minL.x + maxL.x) * 0.5;
        cy = (minL.y + maxL.y) * 0.5;
        cz = Math.max(minL.z, maxL.z);
        surf.visible = false;
      }

      const reflGeo = new THREE.PlaneGeometry(mw, mh);
      extraDisposableGeos.push(reflGeo);
      const reflector = new Reflector(reflGeo, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0xc9bca4,
      });
      // Prevent GTAO normal/depth overrideMaterial pass & off-frustum views from re-rendering the entire room into the mirror!
      // Keeps full 512x512 60fps real-time reflection quality whenever the mirror is visible in the main camera pass.
      const baseMirrorBeforeRender = reflector.onBeforeRender;
      const mirrorFrustum = new THREE.Frustum();
      const mirrorProjScreen = new THREE.Matrix4();
      const mirrorWorldSphere = new THREE.Sphere();
      reflector.onBeforeRender = function (renderer, scene, camera, geometry, material, groupObj) {
        if (scene.overrideMaterial) return;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        if (geometry.boundingSphere) {
          mirrorProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
          mirrorFrustum.setFromProjectionMatrix(mirrorProjScreen);
          mirrorWorldSphere.copy(geometry.boundingSphere).applyMatrix4(this.matrixWorld);
          if (!mirrorFrustum.intersectsSphere(mirrorWorldSphere)) return;
        }
        baseMirrorBeforeRender.call(this, renderer, scene, camera, geometry, material, groupObj);
      };
      reflector.position.set(cx, cy, cz);
      mirrorSlot.add(reflector);
      mirrorReflector = reflector;

      const patinaGeo = new THREE.PlaneGeometry(mw, mh);
      const patinaMat = new THREE.MeshStandardMaterial({
        map: createAgedMercuryOverlayTexture(),
        transparent: true,
        opacity: 0.24,
        roughness: 0.14,
        metalness: 0.18,
        depthWrite: false,
      });
      extraDisposableGeos.push(patinaGeo);
      extraDisposableMats.push(patinaMat);
      const patinaPane = new THREE.Mesh(patinaGeo, patinaMat);
      patinaPane.position.set(cx, cy, cz + 0.004);
      mirrorSlot.add(patinaPane);
    });
  }

  // Pair of Twin-Arm Brass Wall Sconces flanking the rear moulding frame (Z = -2.88 and -0.82, Y = 2.42)
  for (const sz of [-2.88, -0.82]) {
    const sconceSlot = new THREE.Group();
    sconceSlot.name = `right_wall_brass_sconce_${sz < -2 ? 'rear' : 'front'}`;
    sconceSlot.position.set(3.495, 2.42, sz);
    sconceSlot.rotation.y = -Math.PI / 2;
    group.add(sconceSlot);

    if (assetLoader) {
      void assetLoader.mountModelSlot('brass_wall_sconce', sconceSlot, null, {
        skipNormalize: true,
      }).then((glb) => {
        if (!glb) return;
        const shade = findNamedNode(glb, ['Sconce_Shade']);
        if (shade) {
          shade.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh) {
              const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (m && m.isMeshStandardMaterial) {
                m.emissive.set('#f6bc70');
                m.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.10, candleBlend);
                sconceShadeMats.push(m);
              }
            }
          });
        }
        const bulb = findNamedNode(glb, ['Sconce_Bulb']);
        if (bulb) {
          bulb.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh) {
              const m = (ch as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (m && m.isMeshStandardMaterial) {
                m.emissive.set('#ffd996');
                m.emissiveIntensity = THREE.MathUtils.lerp(0.62, 0.28, candleBlend);
                sconceBulbMats.push(m);
              }
            }
          });
        }
      });
    }
  }

  // Golden musical note / stardust particle sprite texture for upright piano interaction
  const createPianoNoteTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 246, 210, 0.96)');
    g.addColorStop(0.35, 'rgba(255, 206, 118, 0.58)');
    g.addColorStop(1.0, 'rgba(255, 180, 72, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255, 250, 226, 0.95)';
    ctx.beginPath();
    ctx.ellipse(27, 40, 7, 5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(32, 16, 3.2, 24);
    ctx.beginPath();
    ctx.moveTo(33, 16);
    ctx.quadraticCurveTo(45, 20, 42, 29);
    ctx.quadraticCurveTo(38, 24, 33, 23);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    extraDisposableTex.push(tex);
    return tex;
  };
  const pianoNoteTex = createPianoNoteTex();

  let pianoPlayTimer = 0;
  let pianoNoteSpawnAccum = 0;
  interface PooledPianoNote {
    active: boolean;
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    vel: THREE.Vector3;
    age: number;
    maxAge: number;
    phase: number;
  }
  const pianoNotePool: PooledPianoNote[] = [];
  for (let i = 0; i < 24; i++) {
    const mat = new THREE.SpriteMaterial({
      map: pianoNoteTex,
      color: '#ffe4a2',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    pianoNotePool.push({
      active: false,
      sprite: sp,
      mat,
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1,
      phase: 0,
    });
  }
  let pianoNoteActiveCount = 0;
  const spawnPianoNotePuff = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: string,
    sz: number,
    initOpacity: number,
    maxAge: number,
    allowRecycleOldest: boolean
  ): void => {
    let slot = pianoNotePool.find((p) => !p.active);
    if (!slot) {
      if (!allowRecycleOldest) return;
      slot = pianoNotePool[0];
      for (let i = 1; i < pianoNotePool.length; i++) {
        if (pianoNotePool[i].age > slot.age) slot = pianoNotePool[i];
      }
    } else {
      pianoNoteActiveCount++;
    }
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.phase = Math.random() * Math.PI * 2;
    slot.vel.set(vx, vy, vz);
    slot.mat.color.set(colorHex);
    slot.mat.opacity = initOpacity;
    slot.sprite.position.set(px, py, pz);
    slot.sprite.scale.set(sz, sz, 1);
    slot.sprite.visible = true;
  };

  // =========================================================================
  // 6. INTERIOR RETURN FRONT DOOR (Left Wall)
  // =========================================================================
  const retDoor = new THREE.Group();
  retDoor.name = 'interior_return_door_slot';
  retDoor.position.set(-W / 2 + 0.04, 0, 1.25);
  retDoor.rotation.y = Math.PI / 2;
  const retDoorFallback = new THREE.Group();
  retDoorFallback.name = 'interior_return_door_fallback';
  const rFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.55, 0.14), wainscotMat);
  rFrame.position.y = 1.275;
  const rSlab = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.4, 0.09), darkOakMat);
  rSlab.position.set(0, 1.22, 0.04);
  const rKnob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), brassMat);
  rKnob.position.set(0.45, 1.08, 0.12);
  const rWreath = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), garlandMat);
  rWreath.position.set(0, 1.62, 0.1);
  retDoorFallback.add(rFrame, rSlab, rKnob, rWreath);
  const returnDoorHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 2.5, 0.28),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  returnDoorHitMesh.position.set(0, 1.25, 0.08);
  retDoor.add(retDoorFallback, returnDoorHitMesh);
  group.add(retDoor);
  if (assetLoader) {
    void assetLoader.mountModelSlot('interior_return_door', retDoor, retDoorFallback, undefined, (glb) => {
      glb.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m || !(m instanceof THREE.MeshStandardMaterial)) continue;
          const lname = m.name.toLowerCase();
          if (lname.includes('velvetbow')) {
            m.roughness = 0.82;
            m.metalness = 0.0;
            m.envMapIntensity = 0.28;
            if (m instanceof THREE.MeshPhysicalMaterial) {
              m.sheen = 0.62;
              m.sheenRoughness = 0.72;
              m.sheenColor = new THREE.Color('#6b1822');
              m.clearcoat = 0;
            }
            m.needsUpdate = true;
          }
        }
      });
    });
  }

  // =========================================================================
  // ANIMATION STATES (3-Stage Window, Midnight Clock, Candle Mode)
  // =========================================================================
  let windowStage: WindowStage = 0;
  let auroraLevel = 0;
  let auroraOverride: number | null = null;
  let santaFlyProgress = -1; // >= 0 while flying across window

  // Clock hands: default 11:55 -> spins smoothly to 12:00 when struck!
  let clockMinute = 55;
  let clockSpinning = false;
  let clockSpinT = 0;
  let clockCelebrateGlow = 0;
  let candleBlend = 0;

  return {
    group,
    fireplaceOrigin: new THREE.Vector3(-0.10, 0.184, -3.48),
    fireplaceHitMesh,
    windowHitMesh,
    returnDoorHitMesh,
    floorLampHitMesh,
    clockHitMesh,
    pianoHitMesh,
    candleHitMeshes,
    candleLights,
    toggleCandle(index: number): boolean {
      const i = index === 1 ? 1 : 0;
      candleLitState[i] = !candleLitState[i];
      const lit = candleLitState[i];
      candleFlames[i].visible = lit;
      mantelCandleHalos[i].visible = lit;
      if (!lit) {
        candleLights[i].intensity = 0;
        candleSmokeTimers[i] = 2.8;
        candleSmokeSpawnAccum[i] = 1.0;
      } else {
        candleSmokeTimers[i] = 0;
      }
      return lit;
    },
    setCandleWind(strength: number): void {
      candleWindTarget = THREE.MathUtils.clamp(strength, 0, 1);
    },
    extinguishAllMantelCandles(): void {
      candleWindTarget = 0;
      for (let i = 0; i < 2; i++) {
        candleLitState[i] = false;
        candleFlames[i].visible = false;
        mantelCandleHalos[i].visible = false;
        candleLights[i].intensity = 0;
        candleSmokeTimers[i] = 4.2;
        candleSmokeSpawnAccum[i] = 1.0;
      }
      accentCandlesLit = false;
      accentCandleFlames.forEach((fl) => {
        fl.visible = false;
      });
      accentCandleHalos.forEach((h) => {
        h.visible = false;
      });

      // Spawn delicate ascending golden wish stardust rising gracefully from every extinguished wick
      const origins: THREE.Vector3[] = [];
      for (let i = 0; i < 2; i++) {
        const wp = new THREE.Vector3(0, 0.46, 0);
        candleGroups[i].localToWorld(wp);
        origins.push(wp);
      }
      accentCandleFlames.forEach((fl) => {
        const wp = new THREE.Vector3();
        fl.getWorldPosition(wp);
        origins.push(wp);
      });
      if (origins.length === 0) {
        const center = new THREE.Vector3(0, 2.05, 0.54);
        fpGroup.localToWorld(center);
        origins.push(center);
      }

      // Also emit immediate curling smoke puffs from accent candles
      for (let oi = 2; oi < origins.length; oi++) {
        for (let k = 0; k < 4; k++) {
          spawnCandleSmokePuff(
            origins[oi].x + (Math.random() - 0.5) * 0.02,
            origins[oi].y + k * 0.03,
            origins[oi].z,
            (Math.random() - 0.5) * 0.035,
            0.22 + Math.random() * 0.08,
            -0.025 + Math.random() * 0.03,
            '#d4e0f2',
            0.042,
            0.34,
            1.7 + Math.random() * 0.6
          );
        }
      }

      const dustCount = 38;
      for (let i = 0; i < dustCount; i++) {
        const srcPos = origins[i % origins.length];
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowSprite,
            color: i % 3 === 0 ? '#fff1c8' : '#ffd57e',
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.position.copy(srcPos).add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.14,
            Math.random() * 0.08,
            (Math.random() - 0.5) * 0.10
          )
        );
        const baseScale = 0.034 + Math.random() * 0.042;
        sp.scale.set(baseScale, baseScale, 1);
        group.add(sp);
        wishStardustPuffs.push({
          sprite: sp,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 0.11,
            0.24 + Math.random() * 0.24,
            -0.02 + (Math.random() - 0.5) * 0.08
          ),
          age: -Math.random() * 0.42,
          maxAge: 2.8 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2,
          baseScale,
        });
      }
    },
    relightAllMantelCandles(): void {
      candleWindTarget = 0;
      for (let i = 0; i < 2; i++) {
        candleLitState[i] = true;
        candleFlames[i].visible = true;
        mantelCandleHalos[i].visible = true;
        candleSmokeTimers[i] = 0;
      }
      accentCandlesLit = true;
      accentCandleFlames.forEach((fl) => {
        fl.visible = true;
      });
      accentCandleHalos.forEach((h) => {
        h.visible = true;
      });
    },
    areMantelCandlesLit(): boolean {
      return candleLitState[0] || candleLitState[1] || accentCandlesLit;
    },
    getMantelCenterWorldPos(): THREE.Vector3 {
      const wp = new THREE.Vector3(0, 2.02, 0.54);
      fpGroup.localToWorld(wp);
      return wp;
    },
    getCandleWorldPos(index: number): THREE.Vector3 {
      const i = index === 1 ? 1 : 0;
      const wp = new THREE.Vector3(0, 0.455, 0);
      candleGroups[i].localToWorld(wp);
      return wp;
    },
    triggerWindowStage(): WindowStage {
      windowStage = (((windowStage + 1) % 4) as WindowStage);
      if (windowStage === 3) {
        santaFlyProgress = 0;
        windowSanta.visible = true;
      } else if (windowStage === 0) {
        santaFlyProgress = -1;
        windowSanta.visible = false;
      }
      return windowStage;
    },
    resetWindowStage(): void {
      windowStage = 0;
      santaFlyProgress = -1;
      windowSanta.visible = false;
    },
    setFinaleSleighVideoPaused(paused: boolean): void {
      if (!finaleSleighVideo || !finaleSleighActive || finaleSleighVideoFailed) return;
      try {
        if (paused) {
          finaleSleighVideo.pause();
        } else if (finaleSleighVideoReady && finaleSleighVideo.paused) {
          const p = finaleSleighVideo.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              // Ignore resume error when tab state changes rapidly
            });
          }
        }
      } catch {
        // Ignore media element pause/play errors
      }
    },
    getWindowStage(): WindowStage {
      return windowStage;
    },
    getWindowAuroraLevel(): number {
      return auroraLevel;
    },
    setAuroraStyle(palette: AuroraPaletteId, overrideIntensity: number | null): void {
      const meta = getAuroraPaletteMeta(palette);
      auroraUniforms.uCol1.value.set(meta.col1[0], meta.col1[1], meta.col1[2]);
      auroraUniforms.uCol2.value.set(meta.col2[0], meta.col2[1], meta.col2[2]);
      auroraUniforms.uCol3.value.set(meta.col3[0], meta.col3[1], meta.col3[2]);
      auroraOverride = overrideIntensity === null ? null : THREE.MathUtils.clamp(overrideIntensity, 0, 1.25);
    },
    setFinaleWindowCinema(active: boolean, auroraBoost = 0.78): void {
      finaleWindowCinemaActive = active;
      if (active) {
        finaleAuroraBoost = THREE.MathUtils.clamp(auroraBoost, 0.45, 0.95);
        // Clear any stray regular window-click silhouette before cinema acts begin
        santaFlyProgress = -1;
        windowSanta.visible = false;
        ensureFinaleSleighVideo(true);
        // Rich 1956 midnight Prussian blue backdrop behind the 2.5D video sleigh plane (z = -3.82..-4.55)
        nightSkyBgMat.color.set('#0c1e3e');
        nightSkyBg.position.set(0, 0.28, -8.2);
        nightSkyBg.scale.set(5.2, 5.2, 1);
        auroraUniforms.uNightDim.value = 1.0;
        auroraPlane.position.set(0, 0.95, -7.6);
        auroraPlane.scale.set(4.5, 3.85, 1);
        outMoon.position.set(-1.35, 2.38, -7.2);
        outMoon.scale.set(2.65, 2.65, 1);
        outMoonMat.opacity = 0.72;
        distantPinePlane.position.set(0, -1.96, -5.45);
        distantPinePlane.scale.set(3.45, 2.35, 1);
        distantPineMat.color.set('#8aa8d6');
      } else {
        finaleAuroraBoost = null;
        finaleSleighActive = false;
        finaleSleighVideoPendingPlay = false;
        finaleSleighPivot.visible = false;
        finaleSleighVideoUniforms.uOpacity.value = 0;
        safeResetSleighVideo(true);
        // Restore original window depth layout & colors 100% identically
        nightSkyBgMat.color.set('#08142b');
        nightSkyBg.position.set(0, 0, -0.62);
        nightSkyBg.scale.set(1, 1, 1);
        auroraUniforms.uNightDim.value = 1.0;
        auroraPlane.position.set(0, 0, -0.54);
        auroraPlane.scale.set(1, 1, 1);
        outMoon.position.set(-0.28, 0.64, -0.50);
        outMoon.scale.set(1.02, 1.02, 1);
        outMoonMat.opacity = 0.54;
        distantPinePlane.position.set(0, -0.56, -0.42);
        distantPinePlane.scale.set(1, 1, 1);
        distantPineMat.color.set('#ffffff');
        for (let i = 0; i < finaleStardustPool.length; i++) {
          const st = finaleStardustPool[i];
          st.active = false;
          st.sprite.visible = false;
        }
        finaleStardustActiveCount = 0;
      }
    },
    triggerFinaleHeroSleighPass(durationSec = 7.8): void {
      ensureFinaleSleighVideo(true);
      finaleSleighDuration = Math.max(4.5, durationSec);
      finaleSleighElapsed = 0;
      finaleSleighActive = true;
      finaleStardustSpawnAccum = 1;
      if (!finaleSleighVideoFailed) {
        finaleSleighPivot.visible = true;
        windowSanta.visible = false;
        if (finaleSleighVideoReady) {
          finaleSleighVideoPendingPlay = false;
          safePlaySleighVideoFromStart();
        } else {
          finaleSleighVideoPendingPlay = true;
          safePlaySleighVideoFromStart();
        }
      } else {
        // Graceful fallback if video cannot load
        santaFlyProgress = 0;
        windowSanta.visible = true;
      }
    },
    stopFinaleHeroSleighPass(): void {
      finaleSleighActive = false;
      finaleSleighVideoPendingPlay = false;
      finaleSleighPivot.visible = false;
      finaleSleighVideoUniforms.uOpacity.value = 0;
      safeResetSleighVideo(true);
    },
    getFinaleHeroSleighState() {
      winGroup.updateMatrixWorld(true);
      finaleWindowCenterWorld.set(0, 0.14, 0);
      winGroup.localToWorld(finaleWindowCenterWorld);
      if (finaleSleighActive && !finaleSleighVideoFailed) {
        finaleSleighPivot.getWorldPosition(finaleSleighWorldPos);
      } else {
        finaleSleighWorldPos.copy(finaleWindowCenterWorld).add(new THREE.Vector3(0, 0.34, -3.95));
      }
      return {
        active: finaleSleighActive,
        progress: THREE.MathUtils.clamp(finaleSleighElapsed / Math.max(0.1, finaleSleighDuration), 0, 1),
        worldPos: finaleSleighWorldPos,
        windowCenterWorld: finaleWindowCenterWorld,
      };
    },
    triggerMidnightClock(): void {
      clockSpinning = true;
      clockSpinT = 0;
      clockCelebrateGlow = 1.0;
    },
    triggerPianoPlay(): void {
      pianoPlayTimer = 10.2;
      pianoNoteSpawnAccum = 1.0;
    },
    pulsePianoKeyNote(normalizedX = 0.5): void {
      pianoPlayTimer = Math.max(pianoPlayTimer, 0.45);
      const clampedX = THREE.MathUtils.clamp(normalizedX, 0, 1);
      tmpParticleSpawnPos.set((clampedX - 0.5) * 0.96, 0.81, 0.47);
      pianoSlot.localToWorld(tmpParticleSpawnPos);
      const sz = 0.058 + Math.random() * 0.026;
      spawnPianoNotePuff(
        tmpParticleSpawnPos.x,
        tmpParticleSpawnPos.y,
        tmpParticleSpawnPos.z,
        -0.07 + (Math.random() - 0.5) * 0.05,
        0.28 + Math.random() * 0.09,
        (Math.random() - 0.5) * 0.06,
        clampedX > 0.65 ? '#fff0be' : '#ffe094',
        sz,
        0.95,
        1.65 + Math.random() * 0.45,
        true
      );
    },
    getPianoKeysWorldPos(): THREE.Vector3 {
      const wp = new THREE.Vector3(0, 0.78, 0.46);
      pianoSlot.localToWorld(wp);
      return wp;
    },
    setCandleModeVisual(blend: number): void {
      candleBlend = THREE.MathUtils.clamp(blend, 0, 1);
      lampShadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.28, 0.03, candleBlend);
      lampShadeMat.color.setHex(candleBlend > 0.5 ? 0x6e5640 : 0xc9a676);
      if (glbFloorLampShadeMat) {
        glbFloorLampShadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.32, 0.03, candleBlend);
        glbFloorLampShadeMat.color.setHex(candleBlend > 0.5 ? 0x7a6249 : 0xd6bc92);
      }
      if (glbFloorLampBulbMat) {
        glbFloorLampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(2.4, 0.08, candleBlend);
      }
      (lampHalo.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.lerp(0.12, 0.0, candleBlend);
      shelfBulbMat.emissiveIntensity = THREE.MathUtils.lerp(1.28, 0.85, candleBlend);
      if (pianoLampEmitMat) {
        pianoLampEmitMat.emissiveIntensity = THREE.MathUtils.lerp(1.15, 0.48, candleBlend);
      }
      for (const m of sconceShadeMats) {
        m.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.10, candleBlend);
      }
      for (const m of sconceBulbMats) {
        m.emissiveIntensity = THREE.MathUtils.lerp(0.62, 0.28, candleBlend);
      }
    },
    update(dt: number, elapsed: number) {
      // 1. Window 3-stage transitions (frost fade + GLSL aurora + Santa flyby + S10 Finale 2.5D Chroma-Key Sleigh!)
      const hasManualAurora = (auroraOverride !== null && auroraOverride > 0.06) || finaleWindowCinemaActive;
      const targetFrost = windowStage === 0 && !hasManualAurora ? 0.62 : finaleWindowCinemaActive ? 0.0 : 0.06;
      const frostRate = finaleWindowCinemaActive ? 6.5 : 3.8;
      frostMat.opacity = THREE.MathUtils.lerp(frostMat.opacity, targetFrost, Math.min(1, dt * frostRate));

      const targetAurora =
        finaleAuroraBoost !== null
          ? finaleAuroraBoost
          : auroraOverride !== null
            ? auroraOverride
            : windowStage >= 2
              ? 0.78
              : 0.0;
      auroraLevel = THREE.MathUtils.lerp(auroraLevel, targetAurora, Math.min(1, dt * 2.4));
      auroraUniforms.uTime.value = elapsed;
      auroraUniforms.uOpacity.value = auroraLevel;

      if (finaleSleighActive) {
        finaleSleighElapsed += dt;
        const rawU = finaleSleighElapsed / Math.max(0.1, finaleSleighDuration);
        if (rawU >= 1.0) {
          finaleSleighActive = false;
          finaleSleighVideoPendingPlay = false;
          finaleSleighPivot.visible = false;
          finaleSleighVideoUniforms.uOpacity.value = 0;
          safeResetSleighVideo(true);
        } else if (!finaleSleighVideoFailed) {
          finaleSleighPivot.visible = true;
          windowSanta.visible = false;
          // Graceful monotonic S-speed curve: slows slightly across the center window pane so Santa waving reads clearly
          const uCurve = THREE.MathUtils.clamp(
            rawU + (0.46 * Math.sin(rawU * Math.PI * 2)) / (Math.PI * 2),
            0.001,
            0.996
          );
          finaleSleighCurve.getPointAt(uCurve, finaleTmpPt);

          finaleSleighPivot.position.copy(finaleTmpPt);
          finaleSleighPivot.position.y += Math.sin(elapsed * 2.75) * 0.036;
          // Keep the 2.5D video plane facing into the living room with subtle arc yaw & graceful flight bank
          finaleSleighPivot.rotation.set(
            0.015 * Math.sin(elapsed * 1.9),
            THREE.MathUtils.lerp(-0.085, 0.085, uCurve),
            0.022 + Math.sin(uCurve * Math.PI) * 0.024 + Math.sin(elapsed * 2.2) * 0.014
          );

          // Smooth fade-in and fade-out at arc extremes so the video plane melts seamlessly into the winter night
          const fadeIn = THREE.MathUtils.smoothstep(rawU, 0.0, 0.14);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(rawU, 0.84, 1.0);
          const readyMul = finaleSleighVideoReady ? 1.0 : 0.0;
          finaleSleighVideoUniforms.uOpacity.value = fadeIn * fadeOut * readyMul;

          // Restrained, pinpoint champagne-ivory air motes lingering strictly inside the arch glass opening
          // (depthTest enabled, low-saturation ivory/champagne, 1.5~1.95s lifetime, never queued or crossing curtains)
          if (rawU > 0.18 && rawU < 0.78) {
            finaleStardustSpawnAccum += dt * 7.5;
            while (finaleStardustSpawnAccum >= 1 && finaleStardustActiveCount < finaleStardustPool.length) {
              finaleStardustSpawnAccum -= 1;
              const slot = finaleStardustPool.find((s) => !s.active);
              if (!slot) break;
              const tonePick = Math.random();
              const moteColor = tonePick < 0.45 ? '#f4efe4' : tonePick < 0.8 ? '#e8dcc6' : '#dfd0b4';
              slot.active = true;
              finaleStardustActiveCount++;
              slot.age = 0;
              slot.maxAge = 1.45 + Math.random() * 0.50;
              slot.phase = Math.random() * Math.PI * 2;
              slot.baseScale = 0.0085 + Math.random() * 0.0080;
              slot.mat.color.set(moteColor);
              slot.mat.opacity = 0;
              slot.vel.set(
                (Math.random() - 0.5) * 0.06,
                -(0.025 + Math.random() * 0.040),
                0.015 + Math.random() * 0.045
              );
              // Strictly confined within the glazed window aperture (|x| <= 0.56m, well clear of crimson curtains at ±1.10m)
              slot.sprite.position.set(
                THREE.MathUtils.clamp(finaleTmpPt.x * 0.14 + (Math.random() - 0.5) * 0.62, -0.56, 0.56),
                THREE.MathUtils.clamp(0.12 + (Math.random() - 0.5) * 0.82, -0.34, 0.62),
                -0.12 + Math.random() * 0.24
              );
              slot.sprite.scale.set(slot.baseScale, slot.baseScale, 1);
              slot.sprite.visible = true;
            }
          }
        }
      }

      if (finaleStardustActiveCount > 0) {
        for (let i = 0; i < finaleStardustPool.length; i++) {
          const st = finaleStardustPool[i];
          if (!st.active) continue;
          st.age += dt;
          if (st.age >= st.maxAge) {
            st.active = false;
            st.sprite.visible = false;
            finaleStardustActiveCount = Math.max(0, finaleStardustActiveCount - 1);
            continue;
          }
          const t = st.age / st.maxAge;
          st.sprite.position.addScaledVector(st.vel, dt);
          st.sprite.position.x = THREE.MathUtils.clamp(
            st.sprite.position.x + Math.sin(elapsed * 2.1 + st.phase) * dt * 0.032,
            -0.62,
            0.62
          );
          const sc = st.baseScale * (0.82 + Math.sin(t * Math.PI) * 0.28);
          st.sprite.scale.set(sc, sc, 1);
          const twinkle = 0.76 + 0.24 * Math.sin(elapsed * 7.2 + st.phase);
          st.mat.opacity = Math.sin(t * Math.PI) * 0.34 * twinkle;
        }
      }

      if (santaFlyProgress >= 0) {
        santaFlyProgress += dt / 5.4;
        santaTrailUniforms.uTime.value = elapsed;
        if (santaFlyProgress >= 1.0) {
          santaFlyProgress = -1;
          windowSanta.visible = false;
        } else {
          const x = THREE.MathUtils.lerp(1.55, -1.65, santaFlyProgress);
          const y = 0.24 + Math.sin(santaFlyProgress * Math.PI) * 0.30 + Math.sin(elapsed * 4.4) * 0.022;
          windowSanta.position.set(x, y, -0.46);
          windowSanta.rotation.z = Math.cos(santaFlyProgress * Math.PI) * 0.12;
        }
      }

      // Window exterior snowfall speed
      const snowSpeed = windowStage === 0 ? 0.72 : windowStage === 1 ? 1.55 : 1.15;
      const attr = winSnowGeo.attributes.position as THREE.BufferAttribute;
      const winSnowArr = attr.array as Float32Array;
      for (let i = 0; i < winSnowCount; i++) {
        const idx = i * 3;
        let y = winSnowArr[idx + 1] - dt * snowSpeed * (0.7 + (i % 4) * 0.18);
        let x = winSnowArr[idx] + Math.sin(elapsed * 1.4 + i) * dt * 0.18;
        if (y < -1.22) y = 1.22;
        if (x > 0.96) x = -0.96;
        if (x < -0.96) x = 0.96;
        winSnowArr[idx] = x;
        winSnowArr[idx + 1] = y;
      }
      attr.needsUpdate = true;

      // 2. Mantel Clock animated brass hands (11:55 -> sweeps briskly to 12:00 on click!)
      if (clockSpinning) {
        clockSpinT = Math.min(1, clockSpinT + dt / 1.15);
        const ease = 1 - Math.pow(1 - clockSpinT, 3);
        const curMin = THREE.MathUtils.lerp(55, 60, ease);
        minPivot.rotation.z = -(curMin / 60) * Math.PI * 2;
        hourPivot.rotation.z = -((11 + curMin / 60) / 12) * Math.PI * 2;
        if (clockSpinT >= 1) {
          clockSpinning = false;
          clockMinute = 60;
        }
      } else {
        // Gentle ticking near midnight
        clockMinute = 55 + ((elapsed * 0.15) % 4.6);
        if (clockCelebrateGlow > 0.05) {
          minPivot.rotation.z = 0;
          hourPivot.rotation.z = 0;
        } else {
          minPivot.rotation.z = -(clockMinute / 60) * Math.PI * 2;
          hourPivot.rotation.z = -((11 + clockMinute / 60) / 12) * Math.PI * 2;
        }
      }

      if (clockCelebrateGlow > 0) {
        clockCelebrateGlow = Math.max(0, clockCelebrateGlow - dt * 0.18);
        (clockGlow.material as THREE.SpriteMaterial).opacity =
          clockCelebrateGlow * (0.55 + Math.sin(elapsed * 10) * 0.2);
      }

      // 3. Flickering warm candlelight flames, S9 wind-lean blow physics, curling smoke & wish stardust!
      candleWindSmooth = THREE.MathUtils.lerp(candleWindSmooth, candleWindTarget, Math.min(1, dt * 12.0));
      const wind = candleWindSmooth;

      candleFlames.forEach((fl, i) => {
        if (!candleLitState[i]) return;
        const flick = 0.88 + Math.sin(elapsed * 9.5 + i * 2.1) * 0.12 + Math.cos(elapsed * 17.3 + i) * 0.06;
        const sway = Math.sin(elapsed * 26.5 + i * 2.3) * 0.34 + Math.cos(elapsed * 43.1 + i * 1.1) * 0.18;
        const gustFlick = 1 + Math.sin(elapsed * 37.0 + i * 1.9) * 0.28 * wind;
        fl.rotation.x = -wind * 0.94;
        fl.rotation.z = sway * wind * 0.62;
        fl.position.set(sway * wind * 0.012, 0.452 - wind * 0.013, -wind * 0.025);
        fl.scale.set(
          0.64 * (1 - wind * 0.24),
          1.48 * flick * (1 + wind * 0.38) * gustFlick,
          0.64 * (1 + wind * 0.46)
        );
      });
      mantelCandleHalos.forEach((h, i) => {
        if (!candleLitState[i]) return;
        const sway = Math.sin(elapsed * 26.5 + i * 2.3) * 0.34;
        h.position.set(sway * wind * 0.014, 0.458 - wind * 0.012, -wind * 0.026);
        const baseOp = 0.28 + candleBlend * 0.24;
        const windFlutter = wind > 0.02 ? (0.62 + 0.38 * Math.sin(elapsed * 34.0 + i * 2.5)) * (1 - wind * 0.38) : 1;
        (h.material as THREE.SpriteMaterial).opacity =
          Math.max(0.05, (baseOp + Math.sin(elapsed * 8.2 + i * 1.7) * 0.05) * windFlutter);
      });
      candleHalos.forEach((h, i) => {
        const baseOp = 0.36 + candleBlend * 0.28;
        (h.material as THREE.SpriteMaterial).opacity = baseOp + Math.sin(elapsed * 8.2 + (i + 3) * 1.7) * 0.06;
      });
      accentCandleFlames.forEach((fl, i) => {
        if (!accentCandlesLit) return;
        const flick = 0.90 + Math.sin(elapsed * 10.4 + i * 2.7) * 0.10 + Math.cos(elapsed * 16.1 + i) * 0.05;
        const sway = Math.sin(elapsed * 28.0 + i * 2.9) * 0.32 + Math.cos(elapsed * 41.0 + i) * 0.16;
        const baseP = accentCandleBasePos[i];
        if (baseP) {
          fl.position.set(
            baseP.x + sway * wind * 0.007,
            baseP.y - wind * 0.007,
            baseP.z - wind * 0.015
          );
        }
        fl.rotation.x = -wind * 0.88;
        fl.rotation.z = sway * wind * 0.58;
        fl.scale.set(
          0.6 * (1 - wind * 0.22),
          1.5 * flick * (1 + wind * 0.34),
          0.6 * (1 + wind * 0.4)
        );
      });
      accentCandleHalos.forEach((h, i) => {
        if (!accentCandlesLit) return;
        const baseP = accentCandleBasePos[i];
        if (baseP) {
          h.position.set(baseP.x, baseP.y + 0.004 - wind * 0.006, baseP.z - wind * 0.015);
        }
        const baseOp = 0.20 + candleBlend * 0.14;
        const windFlutter = wind > 0.02 ? (0.64 + 0.36 * Math.sin(elapsed * 32.0 + i * 3.1)) * (1 - wind * 0.35) : 1;
        (h.material as THREE.SpriteMaterial).opacity =
          Math.max(0.03, (baseOp + Math.sin(elapsed * 7.8 + i * 2.1) * 0.03) * windFlutter);
      });
      // Bookshelf top-cornice micro fairy lights gentle warm twinkle
      for (let i = 0; i < shelfBulbCount; i++) {
        const pulse = 0.78 + Math.sin(elapsed * 2.4 + i * 0.95) * 0.22;
        shelfBulbWorkColor.copy(shelfBulbBaseColor).multiplyScalar(pulse);
        shelfBulbInst.setColorAt(i, shelfBulbWorkColor);
      }
      if (shelfBulbInst.instanceColor) shelfBulbInst.instanceColor.needsUpdate = true;

      // Upper-room garland micro fairy lights: strictly capped < 1.08 bloom threshold + synced with candleBlend
      const garlandBulbDim = THREE.MathUtils.lerp(0.94, 0.64, candleBlend);
      for (let i = 0; i < garlandBulbSpecs.length; i++) {
        const pulse = 0.80 + 0.20 * Math.sin(elapsed * (1.75 + (i % 5) * 0.22) + i * 1.43);
        garlandBulbWorkColor.copy(garlandBulbBaseColor).multiplyScalar(garlandBulbDim * pulse);
        garlandBulbInst.setColorAt(i, garlandBulbWorkColor);
      }
      if (garlandBulbInst.instanceColor) garlandBulbInst.instanceColor.needsUpdate = true;
      candleLights.forEach((lt, i) => {
        if (!candleLitState[i]) {
          lt.intensity = 0;
          return;
        }
        const flick = 0.9 + Math.sin(elapsed * 11.2 + i * 2.4) * 0.12;
        const windDrop = wind > 0.02 ? (0.58 + 0.42 * Math.sin(elapsed * 33.0 + i * 2.0)) * (1 - wind * 0.42) : 1;
        lt.intensity = THREE.MathUtils.lerp(0.52, 1.68, candleBlend) * flick * Math.max(0.18, windDrop);
      });

      // Spawn delicate rising curling blue-grey smoke wisps right after blowing out a candle! (Zero-GC fixed object pool)
      for (let i = 0; i < 2; i++) {
        if (candleSmokeTimers[i] > 0) {
          candleSmokeTimers[i] = Math.max(0, candleSmokeTimers[i] - dt);
          candleSmokeSpawnAccum[i] += dt * 7.5;
          while (candleSmokeSpawnAccum[i] >= 1) {
            candleSmokeSpawnAccum[i] -= 1;
            tmpParticleSpawnPos.set(0, 0.455, 0);
            candleGroups[i].localToWorld(tmpParticleSpawnPos);
            spawnCandleSmokePuff(
              tmpParticleSpawnPos.x,
              tmpParticleSpawnPos.y,
              tmpParticleSpawnPos.z,
              (Math.random() - 0.5) * 0.04,
              0.24 + Math.random() * 0.1,
              (Math.random() - 0.5) * 0.03,
              '#cfdcf0',
              0.055,
              0.42,
              1.45 + Math.random() * 0.45
            );
          }
        }
      }
      for (let i = 0; i < candleSmokePool.length; i++) {
        const p = candleSmokePool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        const t = p.age / p.maxAge;
        p.sprite.position.addScaledVector(p.vel, dt);
        p.sprite.position.x += Math.sin(elapsed * 4.5 + p.phase + t * 5.0) * dt * 0.08;
        const sc = 0.055 + t * 0.16;
        p.sprite.scale.set(sc, sc, 1);
        p.mat.opacity = Math.sin(t * Math.PI) * 0.36;
      }

      // S9: Rising warm-gold wish stardust drifting ceiling-ward after blowing out the mantel candles
      for (let i = wishStardustPuffs.length - 1; i >= 0; i--) {
        const wp = wishStardustPuffs[i];
        wp.age += dt;
        if (wp.age < 0) continue;
        if (wp.age >= wp.maxAge) {
          group.remove(wp.sprite);
          (wp.sprite.material as THREE.Material).dispose();
          wishStardustPuffs.splice(i, 1);
          continue;
        }
        const t = wp.age / wp.maxAge;
        wp.sprite.position.addScaledVector(wp.vel, dt);
        wp.sprite.position.x += Math.sin(elapsed * 2.4 + wp.phase + t * 4.2) * dt * 0.16;
        wp.sprite.position.z += Math.cos(elapsed * 1.9 + wp.phase) * dt * 0.06;
        const sc = wp.baseScale * (0.75 + Math.sin(t * Math.PI) * 0.65);
        wp.sprite.scale.set(sc, sc, 1);
        const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 9.0 + wp.phase);
        (wp.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.64 * twinkle;
      }

      // 4. Vintage Upright Piano keys animation, hurricane candle flicker & floating golden notes
      if (pianoCandleFlameNode) {
        const pf = 0.88 + Math.sin(elapsed * 9.8 + 1.4) * 0.12 + Math.cos(elapsed * 16.5) * 0.06;
        pianoCandleFlameNode.scale.set(
          pianoCandleBaseScale.x * 0.92,
          pianoCandleBaseScale.y * pf,
          pianoCandleBaseScale.z * 0.92
        );
      }
      if (pianoPlayTimer > 0) {
        pianoPlayTimer = Math.max(0, pianoPlayTimer - dt);
        if (pianoKeysNode) {
          const strike = Math.sin(elapsed * 8.4) * 0.012 + Math.cos(elapsed * 13.7) * 0.006;
          pianoKeysNode.rotation.x = pianoKeysBaseRotX + Math.max(-0.004, strike);
          pianoKeysNode.position.y = pianoKeysBasePosY - Math.max(0, strike) * 0.18;
        }
        pianoNoteSpawnAccum += dt * 1.45;
        if (pianoNoteSpawnAccum >= 1 && pianoNoteActiveCount < 15) {
          pianoNoteSpawnAccum = 0;
          tmpParticleSpawnPos.set((Math.random() - 0.5) * 0.95, 0.80, 0.46);
          pianoSlot.localToWorld(tmpParticleSpawnPos);
          const sz = 0.052 + Math.random() * 0.032;
          spawnPianoNotePuff(
            tmpParticleSpawnPos.x,
            tmpParticleSpawnPos.y,
            tmpParticleSpawnPos.z,
            -0.06 + (Math.random() - 0.5) * 0.06,
            0.24 + Math.random() * 0.10,
            (Math.random() - 0.5) * 0.08,
            '#ffe4a2',
            sz,
            0.9,
            1.9 + Math.random() * 0.6,
            false
          );
        }
      } else if (pianoKeysNode) {
        pianoKeysNode.rotation.x = THREE.MathUtils.lerp(pianoKeysNode.rotation.x, pianoKeysBaseRotX, Math.min(1, dt * 8));
        pianoKeysNode.position.y = THREE.MathUtils.lerp(pianoKeysNode.position.y, pianoKeysBasePosY, Math.min(1, dt * 8));
      }
      if (pianoNoteActiveCount > 0) {
        for (let i = 0; i < pianoNotePool.length; i++) {
          const np = pianoNotePool[i];
          if (!np.active) continue;
          np.age += dt;
          if (np.age >= np.maxAge) {
            np.active = false;
            np.sprite.visible = false;
            pianoNoteActiveCount = Math.max(0, pianoNoteActiveCount - 1);
            continue;
          }
          const t = np.age / np.maxAge;
          np.sprite.position.addScaledVector(np.vel, dt);
          np.sprite.position.z += Math.sin(elapsed * 3.6 + np.phase) * dt * 0.09;
          np.mat.opacity = Math.sin(t * Math.PI) * 0.92;
        }
      }
    },
    disposeExtra() {
      disposeFinaleSleighVideoElement();
      finalePlaceholderTex.dispose();
      finaleSleighVideoMat.dispose();
      finaleSleighPlaneGeo.dispose();
      if (mirrorReflector) {
        mirrorReflector.getRenderTarget().dispose();
        mirrorReflector.dispose();
        mirrorReflector = null;
      }
      for (const p of candleSmokePool) p.mat.dispose();
      for (const s of finaleStardustPool) s.mat.dispose();
      for (const n of pianoNotePool) n.mat.dispose();
      for (const tex of extraDisposableTex) tex.dispose();
      for (const mat of extraDisposableMats) mat.dispose();
      for (const geo of extraDisposableGeos) geo.dispose();
    },
  };
}
