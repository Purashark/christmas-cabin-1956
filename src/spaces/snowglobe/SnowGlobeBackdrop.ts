import * as THREE from 'three';
import type { SnowGlobeThemeEngine } from './SnowGlobeThemes';

export interface BackdropUpdateParams {
  dt: number;
  elapsed: number;
  theme: SnowGlobeThemeEngine;
  auroraEnabled: boolean;
  /** 0..1 暗镜中心倒影光池活跃度（入场渐亮、待机常亮） */
  poolEnergy: number;
  /** 倒影光池半径倍率（树形 1.0，星河 1.35，粒子字 0.9） */
  poolSpread: number;
  /** 0..1 出场破镜升腾冲击波进度（0 表示未触发或已收束） */
  entranceRippleProgress: number;
  /** 0..1 出场破镜冲击波强度 */
  entranceRippleStrength: number;
  /** 0..1 树底 3D 旋转星海粒子盘显示权重（树形 1.0，星河/文字柔和收暗让位） */
  treeFloorWeight?: number;
  /** 世界空间下的鼠标/指尖坐标，用于拨动脚下星海粒子微漪 */
  pointerWorld?: THREE.Vector3;
  /** 0..1 指针星尘拨动强度 */
  pointerStrength?: number;
  /** 是否抑制流星（例如 S10 情书静谧阅读期） */
  suppressMeteors?: boolean;
  /** 0..1 天穹银河与极光苏醒盛放进度（出场顶星加冕后轰然盛放） */
  skyAwaken?: number;
  /** 0..1 顶星加冕瞬间照亮整个天穹的脉冲能量 */
  skyFlash?: number;
  /** 0..1 树底星海大盘自中心向外唤醒的径向展开半径（0..1） */
  floorAwaken?: number;
  /** 0..1 银河沿左下→右上斜轴渐进掀幕苏醒（稳态 1.0） */
  galaxyReveal?: number;
  /** 0..1 3 层丝绸极光由中心与下沿向外卷帘掀开（稳态 1.0） */
  auroraCurtain?: number;
  /** 0..1 3200 远景繁星自地平线向天穹径向苏醒波（稳态 1.0） */
  starAwakenWave?: number;
  /** 漫天星雪垂直流速倍率（稳态 1.0；开局凝滞 ~0.14；破镜逆流上升可为负值） */
  snowFlowSpeed?: number;
  /** 0..1 星雪绕树逆流螺旋风场强度（稳态 0） */
  snowSwirl?: number;
  /** 0..1 漫天星雪整体明度系数（稳态 1.0） */
  snowOpacity?: number;
  /** 0..1 破镜与加冕瞬间映亮地平线冷雾与远山脊微光（稳态 0） */
  horizonMistGlow?: number;
  /** 0..1 远山微影与冷雾可见权重（树/球/雪花常驻 1.0，星河/文字自动柔隐 0.0） */
  terrainWeight?: number;
  /** 0..1 前景擦镜微距光尘活跃度（开场 1.0 强视差，稳态 ~0.16 极稀疏微尘） */
  foregroundDustBoost?: number;
  /** 0..1 前景光尘随双龙气旋轻盈上扬速度增益（稳态 0） */
  foregroundDustUpdraft?: number;
}

const MAX_GALAXY_FLOOR_PARTICLES = 36000;
const MAX_SNOWFALL_PARTICLES = 3400;
const MAX_FOREGROUND_DUST_PARTICLES = 420;

interface ShootingStarSlot {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  active: boolean;
  age: number;
  duration: number;
  cooldown: number;
  startPos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  length: number;
}

/**
 * 构建弯曲环幕几何（用于多层远景 FBM 丝绸极光垂帘，环绕视角避免平板硬边）。
 */
function createCurvedAuroraCurtainGeometry(
  radius: number,
  height: number,
  arcAngleRad: number,
  segX = 84,
  segY = 24
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertCount = (segX + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uIdx = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * height;
    // 顶部略微向内收拢，形成优雅的极穹天幕弧感
    const rAtY = radius * (1.0 - Math.max(0, v - 0.35) * 0.14);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const theta = (u - 0.5) * arcAngleRad;
      // 轻微柔和的波浪纵深褶皱，让极光真正具有立体层次
      const waveOffset = Math.sin(u * Math.PI * 5.0) * 1.85 + Math.cos(u * Math.PI * 2.5) * 1.1;
      const r = rAtY + waveOffset;
      positions[pIdx++] = Math.sin(theta) * r;
      positions[pIdx++] = y;
      positions[pIdx++] = -Math.cos(theta) * r;
      uvs[uIdx++] = u;
      uvs[uIdx++] = v;
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * 水晶球粒子星河 · 电影级深空背景与树底无边界暗镜星海系统：
 * 1. 径向深空穹顶（三段电影色阶 + 极淡星河微雾 + 抗 8-bit 色带微抖动）
 * 2. 3 层错深弧形 FBM 竖向丝绸极光 / 星云薄雾幕（四边软羽化、绝无荧光塑料色块）
 * 3. 远景多景深微星（1600 颗异步呼吸细星）+ 偶发同色系纤细流星尾迹
 * 4. 树底无边界暗镜星海涟漪地面（中心倒影光池 + 持续星尘微漪 + 破镜/换色涟漪冲击波 + 极细镜面反射微星）
 */
export class SnowGlobeBackdrop {
  readonly group = new THREE.Group();

  private readonly skyMesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly horizonMountainsMesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly auroraGroup = new THREE.Group();
  private readonly auroraMaterials: THREE.ShaderMaterial[] = [];
  private readonly auroraMeshes: THREE.Mesh[] = [];
  private readonly deepStarsPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bokehOrbsPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly snowfallPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly foregroundDustPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly galaxyFloorPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly floorMesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly meteors: ShootingStarSlot[] = [];

  private auroraBlend = 1;
  private galaxyFloorBlend = 1;
  private terrainBlend = 1;
  private foregroundBoostBlend = 0.16;
  private snowFlowPos = 0;
  private foregroundFlowPos = 0;
  private pulseRippleProgress = 0;
  private pulseRippleStrength = 0;
  private lastPulseActive = false;

  // 临时复用的零 GC 辅助向量与矩阵
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTail = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpBasis = new THREE.Matrix4();

  constructor(theme: SnowGlobeThemeEngine) {
    this.group.name = 'SnowGlobeBackdrop';

    this.skyMesh = this.buildSkyDome(theme);
    this.skyMesh.userData.ignoreAO = true;
    this.group.add(this.skyMesh);

    this.horizonMountainsMesh = this.buildHorizonMountains(theme);
    this.horizonMountainsMesh.userData.ignoreAO = true;
    this.group.add(this.horizonMountainsMesh);

    this.buildAuroraLayers(theme);
    this.auroraGroup.userData.ignoreAO = true;
    this.group.add(this.auroraGroup);

    this.deepStarsPoints = this.buildDeepStars(theme);
    this.deepStarsPoints.userData.ignoreAO = true;
    this.group.add(this.deepStarsPoints);

    this.bokehOrbsPoints = this.buildDeepBokehOrbs(theme);
    this.bokehOrbsPoints.userData.ignoreAO = true;
    this.group.add(this.bokehOrbsPoints);

    this.snowfallPoints = this.buildStarrySnowfall(theme);
    this.snowfallPoints.userData.ignoreAO = true;
    this.group.add(this.snowfallPoints);

    this.foregroundDustPoints = this.buildForegroundDust(theme);
    this.foregroundDustPoints.userData.ignoreAO = true;
    this.group.add(this.foregroundDustPoints);

    this.buildShootingStars(theme);

    this.floorMesh = this.buildStarSeaFloor(theme);
    this.floorMesh.userData.ignoreAO = true;
    this.group.add(this.floorMesh);

    this.galaxyFloorPoints = this.buildGalaxyFloorParticles(theme);
    this.galaxyFloorPoints.userData.ignoreAO = true;
    this.group.add(this.galaxyFloorPoints);
  }

  private buildSkyDome(theme: SnowGlobeThemeEngine): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const geom = new THREE.SphereGeometry(118, 56, 36);
    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uZenith: { value: c.skyZenith.clone() },
        uMid: { value: c.skyMid.clone() },
        uHorizon: { value: c.skyHorizon.clone() },
        uNebulaCore: { value: c.nebulaCore.clone() },
        uNebulaAccent: { value: c.nebulaAccent.clone() },
        uAuroraA: { value: c.auroraPrimary.clone() },
        uAuroraB: { value: c.auroraSecondary.clone() },
        uAwaken: { value: 1.0 },
        uGalaxyReveal: { value: 1.0 },
        uHorizonGlow: { value: 0.0 },
        uSkyFlash: { value: 0.0 },
        uSoften: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uNebulaCore;
        uniform vec3 uNebulaAccent;
        uniform vec3 uAuroraA;
        uniform vec3 uAuroraB;
        uniform float uAwaken;
        uniform float uGalaxyReveal;
        uniform float uHorizonGlow;
        uniform float uSkyFlash;
        uniform float uSoften;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += amp * noise2(p);
            p = rot * p * 2.04 + vec2(1.7, 9.2);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float y = dir.y;
          float azim = atan(dir.x, -dir.z); // 0 为主视野正前方

          // 1. 宏大深邃三段星穹过渡 + 梦幻地平线极光漫反射辉光（开局保留极微弱暗蓝微光，绝不死黑）
          float upGrad = smoothstep(-0.14, 0.68, y);
          float horizonBand = exp(-pow((y + 0.04) * 3.2, 2.0));
          vec3 col = mix(uMid, uZenith, pow(upGrad, 0.78));
          col = mix(col, uHorizon, horizonBand * (0.82 + 0.18 * uAwaken));
          // 地平线幽暗可读托底微光（破镜与加冕时随 uHorizonGlow 轻柔托亮远山背后的天际线）
          float lowHorizonMist = exp(-pow((y + 0.015) * 6.2, 2.0));
          col += uHorizon * lowHorizonMist * (0.18 + 0.34 * uHorizonGlow) * (1.0 - uSoften * 0.45);

          // 树体正后方中心区域（azim 接近 0 且中低仰角）做约 30% 的柔和暗场避让，衬托树冠清晰轮廓
          float behindTreeX = exp(-pow(azim / 0.34, 2.0));
          float behindTreeY = exp(-pow((y - 0.04) / 0.32, 2.0));
          float treeBackdropCalm = 1.0 - 0.30 * behindTreeX * behindTreeY;

          // 地平线后方极克制极光漫反射微晕（保持午夜蓝黑清透深邃，不发灰褐）
          float frontAura = exp(-azim * azim * 0.42) * exp(-pow((y - 0.03) * 4.4, 2.0));
          col += mix(uAuroraA, uAuroraB, 0.45 + 0.25 * sin(azim * 1.4)) * frontAura * (0.016 + 0.038 * uAwaken + 0.028 * uHorizonGlow) * treeBackdropCalm * (1.0 - uSoften * 0.5);

          // 下半球平滑沉入深渊，托衬树底星湖
          float belowMask = smoothstep(-0.06, -0.48, y);
          col = mix(col, uZenith * 0.55, belowMask * 0.92);

          // 2. 右上斜贯天穹的清晰深空银河星云带（高对比暖银银心 × 犀利深色星际暗尘裂谷）
          vec2 skyUv = vec2(azim * 0.96, y * 1.85);
          // 银河主轴从左下斜贯至右上方大片净空，与左侧极光构成电影对角构图
          float bandAxis = dir.y * 0.74 - dir.x * 0.48 - 0.05 + sin(azim * 1.4) * 0.05;
          float galacticWide = exp(-bandAxis * bandAxis * 5.6) * smoothstep(-0.14, 0.16, y);
          float galacticCore = exp(-bandAxis * bandAxis * 24.0) * smoothstep(-0.10, 0.18, y);
          // 右上象限银河清晰度增强（与树冠左上方极光遥相呼应）
          float rightUpperFocus = 1.0 + 0.30 * smoothstep(-0.08, 0.54, dir.x) * smoothstep(-0.04, 0.44, y);
          // 银河沿左下→右上斜轴渐进掀幕苏醒（稳态 uGalaxyReveal=1.0 时完全等于 1.0）
          float diagCoord = clamp(dir.x * 0.48 + y * 0.62 + 0.46, 0.0, 1.0);
          float galaxyRevealMask = smoothstep(diagCoord - 0.32, diagCoord + 0.06, uGalaxyReveal * 1.38 - 0.02);

          // Domain-warped 深空星云肌理（顺滑自然的星云云气与柔和暗尘带，彻底移除制造空心圆圈的等高线描边）
          float warp = fbm(skyUv * 1.32 + vec2(uTime * 0.008, -uTime * 0.005));
          float neb1 = fbm(skyUv * 2.15 + vec2(warp * 1.45 + uTime * 0.006, -uTime * 0.004));
          float neb2 = fbm(skyUv * 3.85 - vec2(warp * 1.25, uTime * 0.008));
          float dustRift = smoothstep(0.24, 0.78, fbm(skyUv * 3.15 + vec2(4.2, -2.1) + warp * 0.72));
          float dustCarve = 1.0 - dustRift * 0.46 * (galacticCore * 0.78 + galacticWide * 0.26);

          float nebCloud = smoothstep(0.30, 0.84, neb1 * 0.60 + neb2 * 0.40) * galacticWide;
          vec3 nebTint = mix(uNebulaAccent, uNebulaCore, smoothstep(0.34, 0.80, neb2 * 0.68 + galacticCore * 0.48));
          float awakenEnergy = (0.10 + 0.90 * uAwaken) * (1.0 - uSoften * 0.50);
          float galaxyVis = awakenEnergy * galaxyRevealMask;

          // 清晰立体深空星云肌理，严格压在 Bloom 阈值之下，清透不糊白、无生硬等高线环
          vec3 galaxyLight = nebTint * nebCloud * dustCarve * (0.205 * galaxyVis * rightUpperFocus * treeBackdropCalm);
          galaxyLight += mix(uNebulaCore, uNebulaAccent, 0.24) * (galacticCore * smoothstep(0.30, 0.84, neb1) * dustCarve * 0.165)
                       * (galaxyVis * rightUpperFocus * treeBackdropCalm);
          col += min(galaxyLight, vec3(0.42));

          // 3. 银河极细针尖星砂微尘（精确球面等距坐标 azim*cos(elev)，保证所有仰角 100% 锐利正圆不拉扁）
          float elev = asin(clamp(dir.y, -1.0, 1.0));
          vec2 dustScaled = vec2(azim * cos(elev), elev) * 62.0;
          vec2 dustGrid = floor(dustScaled);
          vec2 dustLocal = fract(dustScaled) - 0.5;
          float dustRnd = hash21(dustGrid);
          if (dustRnd > 0.81) {
            vec2 jit = vec2(hash21(dustGrid + 13.7) - 0.5, hash21(dustGrid + 29.1) - 0.5) * 0.54;
            float dd = length(dustLocal - jit);
            float dotShape = exp(-dd * dd * 130.0);
            float tw = 0.48 + 0.52 * sin(uTime * (1.2 + dustRnd * 2.5) + dustRnd * 40.0);
            float microStar = pow(max(0.0, (dustRnd - 0.81) / 0.19), 1.75) * dotShape * galacticWide * tw;
            col += mix(uNebulaCore, uAuroraB, 0.18) * microStar * (0.42 * galaxyVis * rightUpperFocus * mix(1.0, treeBackdropCalm, 0.65));
          }

          // 4. 外围极幽微暗调星云丝绒暗纹（微不可察地丰富纯黑边缘）
          float ambientNeb = smoothstep(0.44, 0.86, fbm(skyUv * 1.25 - vec2(2.7, -1.4) + warp * 0.6)) * smoothstep(-0.08, 0.34, y);
          col += mix(uNebulaAccent, uAuroraA, 0.42) * ambientNeb * (0.042 * awakenEnergy * treeBackdropCalm);

          // 5. 顶星加冕瞬间照亮天穹的星辉闪光波（克制闪耀不漂白）
          if (uSkyFlash > 0.002) {
            float zenithAura = exp(-pow((y - 0.22) * 2.1, 2.0)) * (0.35 + 0.65 * exp(-azim * azim * 0.48));
            col += mix(uNebulaCore, uAuroraB, 0.42) * zenithAura * uSkyFlash * 0.24;
          }

          // 抗 8-bit 色带微抖动
          float dither = (hash21(gl_FragCoord.xy + fract(uTime)) - 0.5) * (1.5 / 255.0);
          col = max(vec3(0.0), col + vec3(dither));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.renderOrder = -10;
    return mesh;
  }

  /**
   * 360° 极克制地平线暗色远山微影 + 贴地冷雾环（Single Draw Call · 零贴图）：
   * 紧压于星湖远岸低矮地平线上，赋予镜头 200° 环绕时的宏大空间尺度与冷峻剪影层次；
   * 严格随 4 套主题变色，并在星河/粒子字模式下自动柔隐退场。
   */
  private buildHorizonMountains(theme: SnowGlobeThemeEngine): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
    const geom = new THREE.CylinderGeometry(64, 66, 22, 160, 1, true);
    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSkyZenith: { value: c.skyZenith.clone() },
        uHorizon: { value: c.skyHorizon.clone() },
        uFloorDeep: { value: c.floorDeep.clone() },
        uFloorPool: { value: c.floorPool.clone() },
        uAuroraA: { value: c.auroraPrimary.clone() },
        uAuroraB: { value: c.auroraSecondary.clone() },
        uMistGlow: { value: 0.0 },
        uAwaken: { value: 1.0 },
        uTerrainWeight: { value: 1.0 },
        uSoften: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vWorldY;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSkyZenith;
        uniform vec3 uHorizon;
        uniform vec3 uFloorDeep;
        uniform vec3 uFloorPool;
        uniform vec3 uAuroraA;
        uniform vec3 uAuroraB;
        uniform float uMistGlow;
        uniform float uAwaken;
        uniform float uTerrainWeight;
        uniform float uSoften;
        varying vec2 vUv;
        varying float vWorldY;

        // 严守 2π 周期连续的远山柔和剪影函数（绝无 360° 接缝）
        float ridgeLayer(float az, float phase, float f1, float f2, float f3, float amp) {
          float w1 = 0.5 + 0.5 * sin(az * f1 + phase);
          float w2 = 1.0 - abs(sin(az * f2 - phase * 0.73));
          float w3 = 0.5 + 0.5 * cos(az * f3 + phase * 1.41);
          float peak = pow(w2, 1.35) * 0.52 + w1 * 0.34 + w3 * 0.14;
          return peak * amp;
        }

        void main() {
          float visWeight = uTerrainWeight * (1.0 - uSoften * 0.74);
          if (visWeight < 0.004) discard;

          float az = vUv.x * 6.28318530718;
          // 基准湖岸地平线在 y = -5.65，远山峰顶压低在 -1.8 .. +2.1 间，极克制不遮挡树冠与极光
          float hBase = -5.68;
          float farPeak = hBase + 2.35 + ridgeLayer(az, 0.7, 3.0, 5.0, 9.0, 4.95);
          float midPeak = hBase + 1.45 + ridgeLayer(az, 2.4, 4.0, 7.0, 13.0, 3.65);
          float nearPeak = hBase + 0.65 + ridgeLayer(az, 4.6, 2.0, 6.0, 11.0, 2.25);

          // 三层柔和羽化抗锯齿剪影遮罩（越远越柔雾化）
          float farMask = 1.0 - smoothstep(farPeak - 0.55, farPeak + 0.45, vWorldY);
          float midMask = 1.0 - smoothstep(midPeak - 0.32, midPeak + 0.24, vWorldY);
          float nearMask = 1.0 - smoothstep(nearPeak - 0.22, nearPeak + 0.16, vWorldY);

          // 湖面以下平滑融入星湖边缘，避免倒扣硬边
          float belowFade = smoothstep(-7.6, -5.55, vWorldY);

          // 山脊极细冷光勾边（仅受地平线极光/破镜/加冕微光轻轻吻过）
          float farRim = exp(-pow((vWorldY - farPeak) * 1.85, 2.0));
          float midRim = exp(-pow((vWorldY - midPeak) * 2.40, 2.0));
          vec3 rimTint = mix(uHorizon, mix(uAuroraA, uAuroraB, 0.45 + 0.35 * sin(az * 2.0)), 0.36);
          float rimStrength = (0.14 + 0.18 * uAwaken + 0.48 * uMistGlow);

          // 三层深邃暗调山体（从远到近逐渐沉暗，自然拉开大气透视）
          vec3 darkSil = mix(uFloorDeep, uSkyZenith, 0.46);
          vec3 farCol = mix(darkSil, uHorizon, 0.34 + 0.12 * uMistGlow) + rimTint * farRim * (0.11 * rimStrength);
          vec3 midCol = mix(darkSil, uHorizon, 0.20 + 0.08 * uMistGlow) + rimTint * midRim * (0.09 * rimStrength);
          vec3 nearCol = darkSil * 0.92 + uHorizon * (0.08 + 0.06 * uMistGlow);

          vec3 col = vec3(0.0);
          float alpha = 0.0;

          if (farMask > 0.003) {
            float a = farMask * 0.54;
            col = farCol;
            alpha = a;
          }
          if (midMask > 0.003) {
            float a = midMask * 0.72;
            col = mix(col, midCol, a);
            alpha = max(alpha, a);
          }
          if (nearMask > 0.003) {
            float a = nearMask * 0.86;
            col = mix(col, nearCol, a);
            alpha = max(alpha, a);
          }

          // 贴近星湖岸线的极克制寒夜冷雾带（随时间极缓慢漂移，开局保持幽暗可读，破镜/加冕微亮）
          float mistWave = 0.5 + 0.5 * sin(az * 3.0 + uTime * 0.06) * cos(az * 5.0 - uTime * 0.04);
          float mistBand = exp(-pow((vWorldY - (-4.55)) / (2.15 + mistWave * 0.55), 2.0)) * belowFade;
          vec3 mistTint = mix(uHorizon, mix(uAuroraA, uFloorPool, 0.34), 0.24 + 0.22 * uMistGlow);
          float mistAlpha = mistBand * (0.11 + 0.05 * uAwaken + 0.16 * uMistGlow) * (0.78 + 0.22 * mistWave);

          col = mix(col, mistTint * (0.48 + 0.36 * uMistGlow), clamp(mistAlpha * 1.45, 0.0, 0.72));
          alpha = clamp((alpha * belowFade + mistAlpha * 0.82) * visWeight, 0.0, 0.88);
          if (alpha < 0.003) discard;

          // 绝不触碰 Bloom 阈值
          gl_FragColor = vec4(min(col, vec3(0.28)), alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = 2.6;
    mesh.renderOrder = -9;
    return mesh;
  }

  private buildAuroraLayers(theme: SnowGlobeThemeEngine): void {
    const c = theme.colors;
    // 3 层电影构图丝绸极光帷幕：主幕落在树冠左上方（rotY > 0 偏 -X 左侧），第 3 层落在右侧远空轻柔呼应
    const layerSpecs = [
      { radius: 42, height: 20, arc: Math.PI * 0.92, y: 7.4, rotY: 0.46, speed: 0.13, seed: 1.3, weight: 0.84 },
      { radius: 52, height: 23, arc: Math.PI * 1.08, y: 9.4, rotY: 0.20, speed: -0.095, seed: 4.7, weight: 0.62 },
      { radius: 62, height: 21, arc: Math.PI * 0.88, y: 10.6, rotY: -0.58, speed: 0.075, seed: 8.9, weight: 0.44 },
    ];

    for (const spec of layerSpecs) {
      const geom = createCurvedAuroraCurtainGeometry(spec.radius, spec.height, spec.arc, 92, 28);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uPrimary: { value: c.auroraPrimary.clone() },
          uSecondary: { value: c.auroraSecondary.clone() },
          uHighlight: { value: c.nebulaCore.clone() },
          uOpacity: { value: theme.auroraOpacity * spec.weight },
          uLayerWeight: { value: spec.weight },
          uSpeed: { value: spec.speed },
          uSeed: { value: spec.seed },
          uPulseGlow: { value: 0 },
          uAwaken: { value: 1.0 },
          uCurtainReveal: { value: 1.0 },
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uSpeed;
          uniform float uSeed;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          void main() {
            vUv = uv;
            vec3 pos = position;
            // 丝绸帷幕宏伟摇曳波动
            float sway = sin(uv.x * 8.5 + uTime * uSpeed * 3.6 + uSeed) * 1.85
                       + cos(uv.x * 4.2 - uTime * uSpeed * 2.2 + uSeed * 0.7) * 1.35;
            pos.z += sway * (0.35 + uv.y * 0.65);
            pos.y += sin(uv.x * 5.8 + uTime * 0.22 + uSeed) * 0.75;
            vec4 wp = modelMatrix * vec4(pos, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uPrimary;
          uniform vec3 uSecondary;
          uniform vec3 uHighlight;
          uniform float uOpacity;
          uniform float uSpeed;
          uniform float uSeed;
          uniform float uPulseGlow;
          uniform float uAwaken;
          uniform float uCurtainReveal;
          varying vec2 vUv;
          varying vec3 vWorldPos;

          float hash21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }

          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }

          float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise(p);
              p = p * 2.03 + vec2(3.1, 1.7);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
            float bottomFade = smoothstep(0.0, 0.22, vUv.y);
            float topFade = pow(max(0.0, 1.0 - smoothstep(0.36, 1.0, vUv.y)), 1.25);
            float envelope = edgeX * bottomFade * topFade;
            if (envelope < 0.002) discard;

            float t = uTime * uSpeed;
            // 清晰飘逸的北极竖向丝绸光柱褶皱（适度柔化横向 warp，彻底告别闭合烟圈噪点）
            float warp = fbm(vec2(vUv.x * 3.2 + t * 0.46 + uSeed, vUv.y * 0.55 - t * 0.10));
            float pillars = fbm(vec2(vUv.x * 16.0 + warp * 1.35 + t * 0.72, vUv.y * 0.32 - t * 0.08));
            float fineRibs = fbm(vec2(vUv.x * 32.0 + warp * 1.65 - t * 0.52, vUv.y * 0.26 + uSeed));
            float silkFold = fbm(vec2(vUv.x * 5.6 - warp * 1.05 - t * 0.36, vUv.y * 0.85 + uSeed));

            // 垂坠感竖纹光柱 + 柔亮下沿极光光脊：丝滑清透、不糊平也不成环
            float curtainBand = smoothstep(0.30, 0.82, pillars * 0.58 + silkFold * 0.42);
            float sharpRays = (pow(smoothstep(0.36, 0.84, pillars), 1.85) * 0.58
                             + pow(smoothstep(0.42, 0.86, fineRibs), 2.10) * 0.42);
            float lowerRidge = exp(-pow((vUv.y - 0.20) * 4.2, 2.0));
            float silkDensity = (curtainBand * 0.50 + sharpRays * 0.82) * (0.42 + lowerRidge * 1.02);

            // 树身正后方暗场避让：确保极光优雅落于树冠左上方与右侧远空，不糊在树体正后
            float worldAzim = atan(vWorldPos.x, -vWorldPos.z);
            float centerTreeFade = 1.0 - 0.46 * exp(-pow(worldAzim / 0.28, 2.0)) * (1.0 - smoothstep(0.28, 0.76, vUv.y));

            // 卷帘掀开动态：从极光幕布下沿与中轴向两侧高空渐进展开，掀开前沿自带极柔和流光脊
            float xFromCenter = abs(vUv.x - 0.5) * 2.0;
            float revealCoord = xFromCenter * 0.68 + vUv.y * 0.32;
            float curtainMask = smoothstep(revealCoord - 0.28, revealCoord + 0.06, uCurtainReveal * 1.32 - 0.02);
            float curtainLead = exp(-pow((uCurtainReveal * 1.15 - revealCoord) * 5.2, 2.0))
                              * smoothstep(0.02, 0.14, uCurtainReveal)
                              * (1.0 - smoothstep(0.84, 1.0, uCurtainReveal));

            // 下沿清透主极光色（翡翠青）-> 中上段梦幻次极光色（星云紫/极光蓝）-> 竖纹脊线微染星云高光
            float colorMix = clamp(vUv.y * 0.88 + warp * 0.36 - 0.14, 0.0, 1.0);
            vec3 col = mix(uPrimary, uSecondary, colorMix);
            col = mix(col, uHighlight, clamp(lowerRidge * sharpRays * 0.28 + uPulseGlow * 0.18 + curtainLead * 0.24, 0.0, 0.42));
            col *= (0.76 + lowerRidge * 0.36 + uPulseGlow * 0.22 + curtainLead * 0.26);

            float awakenMul = mix(0.02, 1.0, uAwaken) * curtainMask;
            float density = clamp(envelope * silkDensity * centerTreeFade * uOpacity * awakenMul * 0.76, 0.0, 0.46);
            if (density < 0.003) discard;
            // AdditiveBlending (SRC_ALPHA, ONE)：采用精确单次线性输出（alpha=1.0），
            // 修复既往双乘 alpha² 导致的灰淡残影，同时单层严格钳位在 0.30 以下绝不泛白发雾
            vec3 outCol = min(col * density * 0.92, vec3(0.30));
            gl_FragColor = vec4(outCol, 1.0);
          }
        `,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.y = spec.y;
      mesh.rotation.y = spec.rotY;
      mesh.renderOrder = -6;
      mesh.userData.ignoreAO = true;
      this.auroraMaterials.push(mat);
      this.auroraMeshes.push(mesh);
      this.auroraGroup.add(mesh);
    }
  }

  private buildDeepStars(theme: SnowGlobeThemeEngine): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const count = 3200;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const tintMix = new Float32Array(count);

    let seed = 19560808;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const r = 38 + Math.pow(rand(), 0.72) * 62;
      let x = 0;
      let y = 0;
      let z = 0;

      if (i < count * 0.46) {
        // 46% 沿着右上斜贯天穹的银河带密集分布，形成璀璨清晰星海脊梁
        const azim = (rand() - 0.5) * Math.PI * 2.0;
        const spread = (rand() - 0.5) * 0.32;
        const dx = Math.sin(azim);
        const dz = -Math.cos(azim);
        const dy = Math.max(-0.22, Math.min(0.92, (dx * 0.48 + 0.05 + spread) / 0.74));
        const len = Math.hypot(dx, dy, dz) || 1;
        x = (dx / len) * r;
        y = (dy / len) * r - 1.5;
        z = (dz / len) * r;
      } else {
        // 其余 54% 遍布满天深空
        const theta = rand() * Math.PI * 2;
        const u = rand();
        const phi = u < 0.85
          ? Math.acos(rand() * 0.97)
          : Math.acos(-rand() * 0.28);
        x = r * Math.sin(phi) * Math.cos(theta);
        y = r * Math.cos(phi) - 1.5;
        z = r * Math.sin(phi) * Math.sin(theta);
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const isHero = rand() < 0.09;
      scales[i] = isHero ? 2.25 + rand() * 1.65 : 0.72 + Math.pow(rand(), 1.3) * 1.18;
      phases[i] = rand() * Math.PI * 2;
      tintMix[i] = rand();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aTint', new THREE.BufferAttribute(tintMix, 1));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorBase: { value: c.nebulaAccent.clone() },
        uColorAccent: { value: c.nebulaCore.clone() },
        uColorSpark: { value: c.particleSpark.clone() },
        uStarWave: { value: 1.0 },
        uSkyFlash: { value: 0.0 },
        uSoften: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aScale;
        attribute float aPhase;
        attribute float aTint;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uStarWave;
        uniform float uSkyFlash;
        varying float vTwinkle;
        varying float vTint;
        varying float vScale;
        varying float vWake;

        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float tw = 0.52 + 0.48 * sin(uTime * (0.85 + fract(aPhase) * 1.85) + aPhase * 6.2831);
          // 破镜后由地平线向天穹逐层推进的繁星径向苏醒波（开局保留幽暗微闪绝不黑屏，稳态 uStarWave=1.0 时恒为 1.0）
          float elevNorm = clamp((normalize(position).y + 0.18) / 1.12, 0.0, 1.0);
          float wavePass = smoothstep(elevNorm - 0.24, elevNorm + 0.05, uStarWave * 1.28 - 0.02);
          float waveCrest = exp(-pow((uStarWave * 1.14 - elevNorm) * 6.2, 2.0))
                          * smoothstep(0.03, 0.14, uStarWave)
                          * (1.0 - smoothstep(0.86, 1.0, uStarWave));
          vWake = clamp(mix(0.20, 1.0, wavePass) + waveCrest * 0.52 + uSkyFlash * 0.26, 0.18, 1.42);
          vTwinkle = tw;
          vTint = aTint;
          vScale = aScale;
          float ptSize = aScale * (0.86 + 0.14 * min(1.3, vWake)) * uPixelRatio * (102.0 / max(18.0, -mv.z));
          gl_PointSize = clamp(ptSize, 0.80, 5.8);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorBase;
        uniform vec3 uColorAccent;
        uniform vec3 uColorSpark;
        uniform float uSoften;
        varying float vTwinkle;
        varying float vTint;
        varying float vScale;
        varying float vWake;

        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.22, d);

          float core = exp(-d * d * 42.0);
          float halo = exp(-d * d * 13.0) * 0.16 * radialZero;
          float crossRay = 0.0;
          if (vScale > 2.2) {
            float rx = exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 6.0);
            float ry = exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 6.0);
            crossRay = (rx + ry) * 0.32 * radialZero;
          }

          float alpha = clamp((core * 0.84 + halo + crossRay) * vTwinkle * vWake * (0.72 - uSoften * 0.28), 0.0, 0.92);
          vec3 col = mix(uColorBase, uColorAccent, smoothstep(0.12, 0.62, vTint));
          col = mix(col, uColorSpark, smoothstep(0.58, 0.94, vTint) * 0.72 + core * 0.28);
          gl_FragColor = vec4(col * alpha * 0.92, alpha);
        }
      `,
    });

    const pts = new THREE.Points(geom, mat);
    pts.renderOrder = -8;
    return pts;
  }

  /**
   * 96 颗大光圈电影景深星云散景光斑（Floating Deep Bokeh Orbs）：
   * 错落漂浮于中远景空间，立刻拉开宏大摄影镜头纵深，消除平板背景感。
   */
  private buildDeepBokehOrbs(theme: SnowGlobeThemeEngine): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const count = 48;
    const positions = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4); // x: size, y: tintRole, z: phase, w: driftSpeed

    let seed = 19560919;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      // 严守半径 r > 13 的外圈中远景空域，烘托电影纵深且避开正中央树身走廊
      const r = 13.5 + rand() * 21.5;
      const theta = rand() * Math.PI * 2;
      let bx = Math.cos(theta) * r;
      const by = -4.0 + rand() * 19.0;
      const bz = Math.sin(theta) * r - 3.5;
      if (Math.abs(bx) < 6.4 && bz > -16.0 && by < 8.5) {
        bx = (bx >= 0 ? 1 : -1) * (6.8 + rand() * 7.5);
      }
      positions[i3] = bx;
      positions[i3 + 1] = by;
      positions[i3 + 2] = bz;

      meta[i4] = 10.0 + rand() * 18.0;
      meta[i4 + 1] = rand();
      meta[i4 + 2] = rand() * Math.PI * 2;
      meta[i4 + 3] = 0.25 + rand() * 0.45;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorA: { value: c.auroraPrimary.clone() },
        uColorB: { value: c.auroraSecondary.clone() },
        uColorCore: { value: c.nebulaCore.clone() },
        uAwaken: { value: 1.0 },
        uSoften: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTint;
        varying float vPulse;

        void main() {
          vec3 pos = position;
          float phase = aMeta.z;
          float spd = aMeta.w;
          pos.x += sin(uTime * spd * 0.55 + phase) * 0.9;
          pos.y += cos(uTime * spd * 0.42 + phase * 1.4) * 0.75;
          pos.z += sin(uTime * spd * 0.38 + phase * 0.7) * 0.9;

          vTint = aMeta.y;
          vPulse = 0.58 + 0.42 * sin(uTime * (0.55 + spd * 0.7) + phase * 3.0);

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float ptSize = aMeta.x * uPixelRatio * (46.0 / max(10.0, -mv.z));
          gl_PointSize = clamp(ptSize, 5.0, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorCore;
        uniform float uAwaken;
        uniform float uSoften;
        varying float vTint;
        varying float vPulse;

        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.14, d);

          // 电影大光圈柔焦光斑：在 d = 0.48 平滑归零，彻底消除任何硬边或方斑
          float disk = smoothstep(0.48, 0.08, d);
          float rim = exp(-pow((d - 0.32) * 15.0, 2.0)) * 0.28;
          float glow = exp(-d * d * 9.0) * 0.52;
          float shape = (disk * 0.38 + rim + glow) * radialZero;

          vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.85, vTint));
          col = mix(col, uColorCore, smoothstep(0.65, 1.0, vTint) * 0.6);

          float baseAlpha = mix(0.022, 0.042, vPulse) * (0.35 + 0.65 * uAwaken);
          float alpha = clamp(shape * baseAlpha * (1.0 - uSoften * 0.55), 0.0, 0.044);
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    const pts = new THREE.Points(geom, mat);
    pts.frustumCulled = false;
    pts.renderOrder = -7;
    return pts;
  }

  private buildShootingStars(theme: SnowGlobeThemeEngine): void {
    const slotCount = 9;
    const c = theme.colors;

    for (let i = 0; i < slotCount; i++) {
      const geom = new THREE.PlaneGeometry(1.0, 0.28, 1, 1);
      geom.translate(-0.5, 0, 0);

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uHeadColor: { value: c.particleSpark.clone() },
          uTailColor: { value: c.particleRibbon.clone() },
          uOpacity: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uHeadColor;
          uniform vec3 uTailColor;
          uniform float uOpacity;
          varying vec2 vUv;

          void main() {
            float along = smoothstep(0.0, 1.0, vUv.x);
            float tailDecay = pow(along, 2.45);
            float halfWidth = mix(0.08, 0.46, pow(along, 1.35));
            float across = exp(-pow((vUv.y - 0.5) / max(0.03, halfWidth * 0.44), 2.0));
            float headPin = exp(-pow((vUv.x - 0.96) * 20.0, 2.0)) * exp(-pow((vUv.y - 0.5) * 8.5, 2.0));

            float alpha = (tailDecay * across * 0.88 + headPin * 1.05) * uOpacity;
            if (alpha < 0.003) discard;

            vec3 col = mix(uTailColor, uHeadColor, smoothstep(0.60, 0.98, vUv.x));
            gl_FragColor = vec4(col * alpha * 0.92, 1.0);
          }
        `,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.visible = false;
      mesh.renderOrder = -5;
      mesh.userData.ignoreAO = true;
      this.group.add(mesh);

      this.meteors.push({
        mesh,
        active: false,
        age: 0,
        duration: 1.15,
        cooldown: 1.4 + i * 1.6 + Math.random() * 1.8,
        startPos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 26,
        length: 7.8,
      });
    }
  }

  private spawnMeteor(slot: ShootingStarSlot, heroArc = false): void {
    const azim = heroArc
      ? (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.52)
      : (Math.random() - 0.5) * Math.PI * 1.05;
    const dist = 36 + Math.random() * 24;
    const startY = heroArc ? 8.5 + Math.random() * 9.5 : 6.0 + Math.random() * 13.0;
    slot.startPos.set(Math.sin(azim) * dist, startY, -Math.cos(azim) * dist);

    const sweepSign = heroArc ? (azim > 0 ? -1 : 1) : Math.random() < 0.5 ? 1 : -1;
    slot.dir
      .set(
        Math.cos(azim) * sweepSign * (0.82 + Math.random() * 0.30),
        -0.30 - Math.random() * 0.24,
        Math.sin(azim) * sweepSign * 0.42
      )
      .normalize();

    slot.duration = heroArc ? 0.95 + Math.random() * 0.38 : 0.85 + Math.random() * 0.55;
    slot.speed = heroArc ? 32 + Math.random() * 10 : 25 + Math.random() * 14;
    slot.length = heroArc ? 8.5 + Math.random() * 4.5 : 6.2 + Math.random() * 4.8;
    slot.age = 0;
    slot.active = true;
    slot.mesh.visible = true;
  }

  /**
   * 主动齐射一场璀璨许愿流星雨（用于顶星加冕高潮或惊喜互动）。
   */
  triggerMeteorShower(count = 6): void {
    let launched = 0;
    for (let i = 0; i < this.meteors.length && launched < count; i++) {
      const m = this.meteors[i];
      if (!m.active) {
        this.spawnMeteor(m, true);
        // 微小错拍让齐射更有层次感
        m.age = -launched * 0.13;
        launched++;
      }
    }
  }

  /**
   * 开场攀升期专属「引路流星」：沿指定高空方位划出优雅长尾，呼应 200° 螺旋仰升视野。
   */
  triggerGuideMeteor(azimCenter = 0.0, sweepSign = 1): void {
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (!m.active) {
        const azim = azimCenter + (Math.random() - 0.5) * 0.42;
        const dist = 34 + Math.random() * 14;
        const startY = 8.2 + Math.random() * 6.5;
        m.startPos.set(Math.sin(azim) * dist, startY, -Math.cos(azim) * dist);
        m.dir
          .set(
            Math.cos(azim) * sweepSign * 0.88,
            -0.22 - Math.random() * 0.16,
            Math.sin(azim) * sweepSign * 0.88
          )
          .normalize();
        m.duration = 0.92 + Math.random() * 0.28;
        m.speed = 34 + Math.random() * 8;
        m.length = 9.5 + Math.random() * 3.5;
        m.age = 0;
        m.active = true;
        m.mesh.visible = true;
        return;
      }
    }
  }

  private buildStarSeaFloor(theme: SnowGlobeThemeEngine): THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> {
    const geom = new THREE.CircleGeometry(60, 96);
    geom.rotateX(-Math.PI / 2);
    const c = theme.colors;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: c.floorDeep.clone() },
        uPoolColor: { value: c.floorPool.clone() },
        uRippleColor: { value: c.floorRipple.clone() },
        uPoolEnergy: { value: 1.0 },
        uPoolSpread: { value: 1.0 },
        uFloorWeight: { value: 1.0 },
        uEntranceProg: { value: 0.0 },
        uEntranceAmp: { value: 0.0 },
        uPulseProg: { value: 0.0 },
        uPulseAmp: { value: 0.0 },
        uPulseColor: { value: c.particleRibbon.clone() },
        uSoften: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalPos;
        varying vec3 vWorldPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uDeepColor;
        uniform vec3 uPoolColor;
        uniform vec3 uRippleColor;
        uniform float uPoolEnergy;
        uniform float uPoolSpread;
        uniform float uFloorWeight;
        uniform float uEntranceProg;
        uniform float uEntranceAmp;
        uniform float uPulseProg;
        uniform float uPulseAmp;
        uniform vec3 uPulseColor;
        uniform float uSoften;
        varying vec3 vLocalPos;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          vec2 xz = vLocalPos.xz;
          float r = length(xz);

          // 极简无界暗夜羽化：推远至 24..56 才柔融夜空，彻底消除近景与四角硬边/裁黑
          float outerFade = 1.0 - smoothstep(24.0, 56.0, r);
          if (outerFade <= 0.002) discard;

          // 视向掠射 Fresnel，营造冷冽广域暗夜反光冰原底韵
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - clamp(abs(viewDir.y), 0.0, 1.0), 2.15);

          // 1. 广域无界暗夜反光底光（摒弃硬亮圆盘与规则同心波纹，改用极柔广域起伏微辉）
          float flowA = noise2(xz * 0.22 + vec2(uTime * 0.055, -uTime * 0.042));
          float flowB = noise2(xz * 0.48 - vec2(uTime * 0.062, uTime * 0.048));
          float organicMod = 0.76 + 0.48 * (flowA * 0.62 + flowB * 0.38);

          float sr = r / max(0.55, uPoolSpread);
          // 树脚极其克制的一小圈轻暗影凹窝（让树坐实而不把整片地面压黑）
          float trunkShadow = 1.0 - 0.34 * exp(-pow((r - 1.35) / 1.15, 2.0));
          // 树心克制微聚倒影暖晕 + 铺满整个下半屏的极广极柔星辉底光
          float centerGlow = exp(-sr * sr * 0.15) * 0.48 * uPoolEnergy;
          float wideGlow = exp(-sr * sr * 0.0022) * organicMod * uPoolEnergy;

          // 2. 出场奇点坠湖破镜冲击波（覆盖全盘广域星原）
          float entranceWave = 0.0;
          if (uEntranceAmp > 0.001) {
            float waveR = mix(0.3, 44.0, uEntranceProg);
            float band = exp(-pow((r - waveR) * 0.50, 2.0)) * 1.20;
            float trailing = exp(-pow((r - waveR * 0.72) * 0.72, 2.0)) * 0.62;
            float innerBurst = exp(-r * r * 0.20) * pow(max(0.0, 1.0 - uEntranceProg), 1.8) * 1.10;
            entranceWave = ((band + trailing) * (1.0 - smoothstep(28.0, 54.0, r)) + innerBurst) * uEntranceAmp;
          }

          // 3. 换主题/切换形态时的中心扩散流光色浪
          float pulseWave = 0.0;
          if (uPulseAmp > 0.001) {
            float pR = mix(0.5, 46.0, uPulseProg);
            pulseWave = exp(-pow((r - pR) * 0.44, 2.0)) * uPulseAmp * (1.0 - smoothstep(28.0, 54.0, r));
          }

          // 4. 广域细碎星辉反光底纹（径向衰减放宽至 exp(-r * 0.022)，铺满前景与左右暗夜雪原）
          float radialSparkFade = exp(-r * 0.022);
          float starDot = 0.0;

          vec2 cell1 = floor(xz * 1.48);
          vec2 local1 = fract(xz * 1.48) - 0.5;
          float rnd1 = hash21(cell1);
          if (rnd1 > 0.75) {
            vec2 jitter = vec2(hash21(cell1 + 17.3) - 0.5, hash21(cell1 + 41.7) - 0.5) * 0.64;
            float d = length(local1 - jitter);
            float tw = 0.42 + 0.58 * sin(uTime * (0.95 + rnd1 * 2.05) + rnd1 * 29.0);
            starDot += exp(-d * d * 88.0) * tw * radialSparkFade * (0.50 + fresnel * 0.50);
          }

          vec2 cell2 = floor(xz * 2.92 + vec2(13.7, 7.1));
          vec2 local2 = fract(xz * 2.92 + vec2(13.7, 7.1)) - 0.5;
          float rnd2 = hash21(cell2);
          if (rnd2 > 0.79) {
            vec2 jitter = vec2(hash21(cell2 + 23.1) - 0.5, hash21(cell2 + 59.4) - 0.5) * 0.62;
            float d = length(local2 - jitter);
            float tw = 0.48 + 0.52 * sin(uTime * (1.25 + rnd2 * 2.35) + rnd2 * 41.0);
            starDot += exp(-d * d * 106.0) * tw * radialSparkFade * 0.68 * (0.48 + fresnel * 0.52);
          }
          starDot *= trunkShadow * uPoolEnergy;

          float softenMul = 1.0 - uSoften * 0.54;
          // 切至星河/雪花/粒子字形态时同步柔和退让，不抢主角戏份
          float modeWeight = mix(0.28, 1.0, uFloorWeight);

          vec3 baseMirror = uDeepColor * (0.82 + fresnel * 0.16);
          vec3 poolLight = uPoolColor * (centerGlow * 0.14 + wideGlow * 0.062) * trunkShadow
                         + uRippleColor * (centerGlow * 0.070 + wideGlow * 0.018) * trunkShadow;
          vec3 shimmerLight = uRippleColor * (starDot * 0.36);
          vec3 fxLight = uRippleColor * (entranceWave * 0.68) + uPulseColor * (pulseWave * 0.68);

          vec3 col = baseMirror + (poolLight + shimmerLight) * modeWeight * softenMul + fxLight * softenMul;

          float alpha = outerFade * clamp(
            (0.54 * exp(-r * 0.018) + (centerGlow * 0.14 + wideGlow * 0.082 + starDot * 0.22) * softenMul) * modeWeight
            + (entranceWave * 0.46 + pulseWave * 0.40) * softenMul,
            0.0,
            0.84
          );

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = -6.08;
    mesh.renderOrder = -2;
    return mesh;
  }

  /**
   * 满地碎钻星霜地毯（36,000 粒广域有机星霜场 + 3D 垂直蒸腾微尘 + 碎钻星芒点缀）：
   * 彻底摒弃规则圆环与螺旋硬沟纹，自树脚（r≈0.35）高密承接枝裙并有机铺满视野左下/右下/近景边缘（r 延展至 48），
   * 70% 极锐晶沙 + 22% 呼吸星光点 + 8% 十字微芒钻石点（混入当前主题宝石/挂饰辅色），100% 随 4 套主题实时变色。
   */
  private buildGalaxyFloorParticles(
    theme: SnowGlobeThemeEngine
  ): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const count = MAX_GALAXY_FLOOR_PARTICLES;
    const polar = new Float32Array(count * 3); // x: radius, y: baseAngle, z: yOffset
    const meta = new Float32Array(count * 4);  // x: size, y: colorMix, z: phase, w: spinSpeed
    const style = new Float32Array(count * 4); // x: tier (0/1/2), y: gemType, z: loftFactor, w: twinkleFreq

    // 确定性伪随机，保证每次加载构图稳定高定
    let seed = 19560125;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // 非对称多频有机雪原团簇场（无同心圆环/螺旋沟纹，营造风拂雪原般的自然疏密起伏）
    const sampleClusterDensity = (x: number, z: number): number => {
      const w1 = Math.sin(x * 0.18 + z * 0.13 + 0.7) * Math.cos(x * 0.11 - z * 0.21 + 1.4);
      const w2 = Math.sin(x * 0.34 - z * 0.27 + 2.3) * Math.cos(x * 0.22 + z * 0.31 - 0.6);
      const w3 = Math.sin(x * 0.085 + z * 0.095 - 1.1);
      return 0.5 + 0.28 * w1 + 0.15 * w2 + 0.07 * w3;
    };

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const zoneU = rand();

      let r = 0;
      let angle = 0;
      let clusterVal = 0.5;

      if (zoneU < 0.24) {
        // 1. 内圈高密树脚承接带（24%，r ≈ 0.35 ~ 7.8）：自然托住树底并与最下层枝裙相融
        r = 0.35 + Math.pow(rand(), 0.70) * 7.45;
        angle = rand() * Math.PI * 2;
        clusterVal = sampleClusterDensity(Math.cos(angle) * r, Math.sin(angle) * r);
      } else if (zoneU < 0.82) {
        // 2. 中圈与广域前景星霜主毯（58%，r ≈ 5.8 ~ 38.0）：重兵覆盖主视角前景、左下角、右下角与中远景
        const isForegroundCore = rand() < 0.60;
        for (let attempt = 0; attempt < 2; attempt++) {
          r = isForegroundCore
            ? 5.8 + Math.pow(rand(), 0.56) * 21.2
            : 11.5 + Math.pow(rand(), 0.55) * 26.5;
          angle = rand() * Math.PI * 2;
          clusterVal = sampleClusterDensity(Math.cos(angle) * r, Math.sin(angle) * r);
          if (clusterVal >= 0.30 + rand() * 0.24) break;
        }
      } else {
        // 3. 远景地平线渐隐星原（18%，r ≈ 31.0 ~ 48.0）：无缝延展至无界暗夜地平线
        for (let attempt = 0; attempt < 2; attempt++) {
          r = 31.0 + Math.pow(rand(), 0.58) * 17.0;
          angle = rand() * Math.PI * 2;
          clusterVal = sampleClusterDensity(Math.cos(angle) * r, Math.sin(angle) * r);
          if (clusterVal >= 0.28 + rand() * 0.22) break;
        }
      }

      // 3D 垂直厚度与空气蒸腾层次：80% 立体主层（±0.22m 呼吸起伏）+ 20% 向上自然飘散的浮光微尘（+0.3m ~ +1.45m）
      const isLoftDust = rand() < 0.20;
      let yOffset: number;
      let loftFactor: number;
      if (isLoftDust) {
        const loftU = Math.pow(rand(), 1.62); // 贴地较密、高处渐轻盈稀疏
        yOffset = 0.28 + loftU * 1.16;
        loftFactor = 0.22 + loftU * 0.78;
      } else {
        const organicLift = (clusterVal - 0.5) * 0.14;
        yOffset = (rand() - 0.5) * 0.44 + organicLift;
        loftFactor = 0.0;
      }

      // 三阶清脆碎钻粒子质感（70% 细碎晶沙 / 22% 呼吸星光点 / 8% 钻石星芒点）
      const tierRoll = rand();
      let tier: number;
      let size: number;
      let colorMix: number;
      let gemType = 0.0;
      let twinkleFreq: number;

      if (tierRoll < 0.70) {
        // 70% 极密极锐细碎晶沙（点径清脆，提亮外圈映射，绝不掉入黑底消失）
        tier = 0.0;
        size = 0.54 + Math.pow(rand(), 1.48) * 0.70;
        colorMix = 0.14 + rand() * 0.74;
        twinkleFreq = 0.75 + rand() * 1.45;
      } else if (tierRoll < 0.92) {
        // 22% 清晰发光星光点（独立慢速呼吸闪烁，偶带极淡主题宝石色泽）
        tier = 1.0;
        size = 1.04 + Math.pow(rand(), 1.35) * 0.72;
        colorMix = 0.48 + rand() * 0.52;
        if (rand() < 0.12) {
          const gPick = rand();
          gemType = gPick < 0.36 ? 0.33 : gPick < 0.68 ? 0.66 : 1.0;
        }
        twinkleFreq = 0.55 + rand() * 1.30;
      } else {
        // 8% 醒目钻石星芒点（带纤细锐利十字微芒，约 38% 混入当前主题宝石/挂饰辅色微光）
        tier = 2.0;
        size = 1.48 + Math.pow(rand(), 1.22) * 1.02;
        colorMix = 0.78 + rand() * 0.22;
        if (rand() < 0.38) {
          const gPick = rand();
          gemType = gPick < 0.36 ? 0.33 : gPick < 0.68 ? 0.66 : 1.0;
        }
        twinkleFreq = 0.45 + rand() * 1.15;
      }

      // 沉静悠缓的星原微移（近处轻拂、远处几近静谧雪原）
      const spinSpeed = 0.008 + 0.024 / (1.0 + r * 0.22);

      polar[i3] = r;
      polar[i3 + 1] = angle;
      polar[i3 + 2] = yOffset;

      meta[i4] = size;
      meta[i4 + 1] = colorMix;
      meta[i4 + 2] = rand() * Math.PI * 2;
      meta[i4 + 3] = spinSpeed;

      style[i4] = tier;
      style[i4 + 1] = gemType;
      style[i4 + 2] = loftFactor;
      style[i4 + 3] = twinkleFreq;
    }

    // 确定性 Fisher-Yates 全属性同步洗牌：确保低画质 setDrawRange 截断时各圈层、浮尘与三阶碎钻仍等比铺满视野
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      if (i === j) continue;
      const i3 = i * 3;
      const j3 = j * 3;
      for (let k = 0; k < 3; k++) {
        const tmp = polar[i3 + k];
        polar[i3 + k] = polar[j3 + k];
        polar[j3 + k] = tmp;
      }
      const i4 = i * 4;
      const j4 = j * 4;
      for (let k = 0; k < 4; k++) {
        const tmpM = meta[i4 + k];
        meta[i4 + k] = meta[j4 + k];
        meta[j4 + k] = tmpM;

        const tmpS = style[i4 + k];
        style[i4 + k] = style[j4 + k];
        style[j4 + k] = tmpS;
      }
    }

    const geom = new THREE.BufferGeometry();
    // position 存极坐标与立体偏移初态，实际世界坐标由 Vertex Shader 实时计算
    geom.setAttribute('position', new THREE.BufferAttribute(polar, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    geom.setAttribute('aStyle', new THREE.BufferAttribute(style, 4));
    geom.setDrawRange(0, count);

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColFoliage: { value: c.particleBase.clone() },
        uColBase: { value: c.floorPool.clone() },
        uColPrimary: { value: c.particlePrimary.clone() },
        uColRibbon: { value: c.particleRibbon.clone() },
        uColSpark: { value: c.particleSpark.clone() },
        uColOrnGold: { value: c.ornamentGold.clone() },
        uColOrnGem: { value: c.ornamentGem.clone() },
        uColOrnAccentA: { value: c.ornamentAccentA.clone() },
        uFloorOpacity: { value: 1.0 },
        uFloorAwaken: { value: 1.0 },
        uEntranceProg: { value: 0.0 },
        uEntranceAmp: { value: 0.0 },
        uPulseProg: { value: 0.0 },
        uPulseAmp: { value: 0.0 },
        uPulseColor: { value: c.ribbonGlow.clone() },
        uPointerWorld: { value: new THREE.Vector3(0, 999, 0) },
        uPointerStrength: { value: 0.0 },
        uSoften: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta;  // x: size, y: colorMix, z: phase, w: spinSpeed
        attribute vec4 aStyle; // x: tier (0/1/2), y: gemType, z: loftFactor, w: twinkleFreq
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uFloorOpacity;
        uniform float uFloorAwaken;
        uniform float uEntranceProg;
        uniform float uEntranceAmp;
        uniform float uPulseProg;
        uniform float uPulseAmp;
        uniform vec3 uPointerWorld;
        uniform float uPointerStrength;

        varying vec4 vStyle; // x: colorMix, y: tier, z: gemType, w: loftFactor
        varying vec4 vLight; // x: twinkle, y: radialFade, z: nearLift, w: ptSize
        varying vec2 vFx;    // x: waveBoost, y: pulseBoost

        void main() {
          float r = position.x;
          float baseAngle = position.y;
          float yOff = position.z;

          float size = aMeta.x;
          float colorMix = aMeta.y;
          float phase = aMeta.z;
          float spinSpeed = aMeta.w;

          float tier = aStyle.x;
          float gemType = aStyle.y;
          float loftFactor = aStyle.z;
          float twinkleFreq = aStyle.w;

          // 沉静悠缓的星原漂移 + 非同心有机呼吸微浮（浮光微尘拥有更舒展的空气飘移感）
          float curAngle = baseAngle - uTime * spinSpeed;
          float baseX = cos(curAngle) * r;
          float baseZ = sin(curAngle) * r;

          float breathe = sin(uTime * (0.42 + twinkleFreq * 0.20) + phase + baseX * 0.08 - baseZ * 0.06);
          float driftX = cos(uTime * 0.34 + phase * 1.37) * loftFactor * 0.18;
          float driftZ = sin(uTime * 0.31 + phase * 0.91) * loftFactor * 0.18;
          float driftY = breathe * (0.042 + loftFactor * 0.145);

          vec3 localPos = vec3(
            baseX + driftX,
            yOff + driftY,
            baseZ + driftZ
          );

          // 出场破镜升腾冲击波：由树脚向广域星原掀起璀璨星浪
          float waveBoost = 0.0;
          if (uEntranceAmp > 0.002) {
            float waveR = mix(0.6, 46.0, uEntranceProg);
            float shell = exp(-pow((r - waveR) * 0.42, 2.0));
            waveBoost = shell * uEntranceAmp;
            localPos.y += waveBoost * 0.56;
          }

          // 换主题流光色浪
          float pulseBoost = 0.0;
          if (uPulseAmp > 0.002) {
            float pR = mix(0.6, 48.0, uPulseProg);
            float shell = exp(-pow((r - pR) * 0.40, 2.0));
            pulseBoost = shell * uPulseAmp;
            localPos.y += pulseBoost * 0.36;
          }

          // 鼠标/指尖靠近脚下星霜时产生细腻碎钻微扬
          vec4 wp = modelMatrix * vec4(localPos, 1.0);
          if (uPointerStrength > 0.01) {
            vec2 dXZ = wp.xz - uPointerWorld.xz;
            float dist2 = dot(dXZ, dXZ) + (wp.y - uPointerWorld.y) * (wp.y - uPointerWorld.y) * 0.35;
            if (dist2 < 14.44) {
              float dist = sqrt(dist2) + 0.001;
              float push = pow(1.0 - dist / 3.8, 2.0) * uPointerStrength;
              wp.y += push * 0.48;
              waveBoost += push * 0.65;
            }
          }

          // 广域铺屏衰减：r <= 26 满载璀璨覆盖前景与左右边角，26..48 自然渐隐融进无界暗夜地平线
          float outerRaw = 1.0 - smoothstep(26.0, 48.0, r);
          float outerFade = outerRaw * (0.72 + 0.28 * outerRaw);

          // 树正下方极其克制的一小圈深暗树影凹窝（让树坐实而不压黑整片地面，浮光微尘免压暗）
          float trunkShadow = 1.0 - 0.36 * exp(-pow((r - 1.35) / 1.15, 2.0)) * (1.0 - loftFactor * 0.72);
          // 树底承接带与近景低空微抬亮度，自然衔接最下层松枝裙
          float nearLift = 1.0 + 0.16 * exp(-pow((r - 4.2) / 3.6, 2.0));

          float awakenFront = mix(0.4, 54.0, uFloorAwaken);
          float awakenMask = 1.0 - smoothstep(awakenFront - 3.6, awakenFront + 1.0, r);
          float radialFade = outerFade * trunkShadow * awakenMask * uFloorOpacity;

          // 独立呼吸闪烁（细碎晶沙轻快闪烁，星光点与钻石点呈现更大反差的慢速呼吸）
          float rawOsc = 0.5 + 0.5 * sin(uTime * twinkleFreq + phase * 6.2831);
          float twinkle = tier < 0.5
            ? (0.52 + 0.48 * rawOsc)
            : (0.28 + 0.72 * pow(rawOsc, 1.55));

          vec4 mv = viewMatrix * wp;
          float dist = max(3.6, -mv.z);
          float ptScale = size * (1.0 + waveBoost * 0.40 + pulseBoost * 0.32);
          float basePx = ptScale * uPixelRatio * pow(21.5 / dist, 0.64) * 1.92;

          float ptSize;
          if (tier >= 1.5) {
            // 钻石星芒点：上限放宽至 ~9.0 * dpr，展现纤细锐利十字微芒
            ptSize = clamp(basePx * 1.34, 2.35 * uPixelRatio, 9.0 * uPixelRatio);
          } else if (tier >= 0.5) {
            // 清晰发光星光点
            ptSize = clamp(basePx * 1.10, 1.75 * uPixelRatio, 5.6 * uPixelRatio);
          } else {
            // 极密极锐细碎晶沙（清脆无糊点）
            ptSize = clamp(basePx * 0.94, 1.35 * uPixelRatio, 3.6 * uPixelRatio);
          }

          gl_PointSize = ptSize;
          vStyle = vec4(colorMix, tier, gemType, loftFactor);
          vLight = vec4(twinkle, radialFade, nearLift, ptSize);
          vFx = vec2(waveBoost, pulseBoost);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uPixelRatio;
        uniform vec3 uColFoliage;
        uniform vec3 uColBase;
        uniform vec3 uColPrimary;
        uniform vec3 uColRibbon;
        uniform vec3 uColSpark;
        uniform vec3 uColOrnGold;
        uniform vec3 uColOrnGem;
        uniform vec3 uColOrnAccentA;
        uniform vec3 uPulseColor;
        uniform float uSoften;

        varying vec4 vStyle; // x: colorMix, y: tier, z: gemType, w: loftFactor
        varying vec4 vLight; // x: twinkle, y: radialFade, z: nearLift, w: ptSize
        varying vec2 vFx;    // x: waveBoost, y: pulseBoost

        void main() {
          float radialFade = vLight.y;
          if (radialFade < 0.004) discard;

          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float edgeZero = smoothstep(0.48, 0.22, d);

          float colorMix = vStyle.x;
          float tier = vStyle.y;
          float gemType = vStyle.z;
          float loftFactor = vStyle.w;

          float twinkle = vLight.x;
          float nearLift = vLight.z;
          float ptSize = vLight.w;

          float waveBoost = vFx.x;
          float pulseBoost = vFx.y;

          // 抗亚像素自适应核宽：近中景保持刀锋清脆碎钻感，远景微点柔保能量不蒸发
          float smallPt = 1.0 - smoothstep(1.8 * uPixelRatio, 4.4 * uPixelRatio, ptSize);
          float core;
          float shape;

          if (tier >= 1.5) {
            // 8% 醒目钻石星芒点：晶莹核心 + 纤细锐利十字微芒（平滑归零杜绝方边）
            float coreExp = mix(42.0, 20.0, smallPt);
            core = exp(-d * d * coreExp);
            float halo = exp(-d * d * 13.5) * 0.20 * edgeZero;
            float rayH = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 5.2);
            float rayV = exp(-abs(p.x) * 42.0) * exp(-abs(p.y) * 5.2);
            float diagRay = (exp(-abs(p.x + p.y) * 38.0) + exp(-abs(p.x - p.y) * 38.0)) * exp(-d * 9.5) * 0.14;
            shape = core * 1.02 + halo + (rayH + rayV + diagRay) * 0.46 * edgeZero;
          } else if (tier >= 0.5) {
            // 22% 清晰发光星光点
            float coreExp = mix(48.0, 22.0, smallPt);
            core = exp(-d * d * coreExp);
            float halo = exp(-d * d * 14.5) * 0.18 * edgeZero;
            shape = core * 0.98 + halo;
          } else {
            // 70% 极密极锐细碎晶沙（收紧外晕，彻底消除灰糊感）
            float coreExp = mix(64.0, 26.0, smallPt);
            core = exp(-d * d * coreExp);
            float halo = exp(-d * d * 21.0) * 0.12 * edgeZero;
            shape = core * 0.96 + halo;
          }

          // 100% 实时读取四主题色板（严禁硬编码颜色）：提亮外圈基础映射，告别掉入死黑
          vec3 frostBase = mix(uColFoliage * 1.15, uColBase * 1.10, smoothstep(0.06, 0.42, colorMix));
          vec3 col = mix(frostBase, uColPrimary, smoothstep(0.32, 0.72, colorMix));
          col = mix(col, uColRibbon, smoothstep(0.60, 0.92, colorMix) * 0.68);
          col = mix(col, uColSpark, smoothstep(0.84, 1.0, colorMix) * 0.72 + core * 0.28);

          // 少量星光/钻石点混入当前主题宝石辅色/挂饰微光（如暖金暗夜下的碎琥珀/绯红/祖母绿微光）
          if (gemType > 0.1) {
            vec3 gemCol = gemType < 0.5
              ? uColOrnGold
              : (gemType < 0.82 ? uColOrnGem : uColOrnAccentA);
            vec3 luminousGem = max(gemCol * 1.42, mix(gemCol, uColPrimary, 0.24));
            col = mix(luminousGem, uColSpark, core * 0.54);
          }

          if (pulseBoost > 0.01) {
            col = mix(col, uPulseColor * 1.22, clamp(pulseBoost * 0.85, 0.0, 0.90));
          }
          col = mix(col, uColSpark, clamp(waveBoost * 0.58, 0.0, 0.88));

          // 分档通透亮度与防 Bloom 整片泛白精细限幅
          float tierGain = tier >= 1.5 ? 0.94 : (tier >= 0.5 ? 0.78 : 0.62);
          float tierCap = tier >= 1.5 ? 1.08 : (tier >= 0.5 ? 0.86 : 0.66);
          // 向上蒸腾的浮光微尘随高度更轻盈通透，与漫天星雪无缝衔接
          float loftSoft = 1.0 - loftFactor * 0.34;
          float energy = (0.48 + twinkle * 0.64 + waveBoost * 0.65 + pulseBoost * 0.52) * nearLift * loftSoft;
          float intensity = clamp(shape * energy * radialFade * (1.0 - uSoften * 0.58) * tierGain, 0.0, tierCap);
          if (intensity < 0.003) discard;

          // 单次线性辐射度输出（alpha=1.0），确保清脆碎钻高对比且不糊白
          gl_FragColor = vec4(col * intensity, 1.0);
        }
      `,
    });

    const pts = new THREE.Points(geom, mat);
    pts.position.y = -5.66;
    pts.frustumCulled = false;
    pts.renderOrder = -1;
    return pts;
  }

  /**
   * 漫天立体多景深星雪（2,600 颗锐利钻尘飞雪）：
   * 在纯黑夜空中缓慢飘落、自带轻柔风摆与景深闪烁，彻底告别单调死黑背景。
   */
  private buildStarrySnowfall(
    theme: SnowGlobeThemeEngine
  ): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const count = MAX_SNOWFALL_PARTICLES;
    const positions = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4); // x: size, y: fallSpeed, z: phase, w: swayAmp

    let seed = 19561225;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;

      // 宽阔 3D 体积分布，适度避开圣诞树正中心窄核防遮挡丝带
      let x = (rand() - 0.5) * 58.0;
      let z = -26.0 + rand() * 44.0;
      const centerDist = Math.hypot(x, z);
      if (centerDist < 4.6) {
        const pushAng = rand() * Math.PI * 2;
        const pushR = 4.8 + rand() * 5.5;
        x = Math.cos(pushAng) * pushR;
        z = Math.sin(pushAng) * pushR;
      }
      const y = -8.0 + rand() * 30.0;

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;

      // 绝大多数为极细锐星雪粉尘，10% 为稍大微闪雪晶
      const isHero = rand() < 0.10;
      meta[i4] = isHero ? 1.55 + rand() * 1.05 : 0.52 + Math.pow(rand(), 1.5) * 0.92;
      meta[i4 + 1] = 0.38 + rand() * 0.68; // 轻缓舒展的飘落速度
      meta[i4 + 2] = rand() * Math.PI * 2;
      meta[i4 + 3] = 0.32 + rand() * 0.65;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    geom.setDrawRange(0, count);

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSnowFlow: { value: 0 },
        uSwirlBoost: { value: 0 },
        uSnowOpacity: { value: 1.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorSpark: { value: c.particleSpark.clone() },
        uColorAccent: { value: c.ribbonGlow.clone() },
        uSoften: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta; // x: size, y: fallSpeed, z: phase, w: swayAmp
        uniform float uTime;
        uniform float uSnowFlow;
        uniform float uSwirlBoost;
        uniform float uPixelRatio;

        varying float vTwinkle;
        varying float vSize;
        varying float vEdgeFade;

        void main() {
          float size = aMeta.x;
          float speed = aMeta.y;
          float phase = aMeta.z;
          float sway = aMeta.w;

          vec3 pos = position;
          // 高度 [-8 .. +22] 区间无缝循环：通过连续积分的 uSnowFlow 平滑支持静悬 → 破镜逆流飞升 → 加冕飘落
          float span = 30.0;
          float wrappedY = mod(pos.y - uSnowFlow * speed + 8.0, span) - 8.0;
          pos.y = wrappedY;

          // 开场破镜与双龙冲天期间，星雪受中心上升气旋微幅螺旋卷绕
          if (uSwirlBoost > 0.002) {
            float spinAng = uSwirlBoost * (0.38 + 0.34 * fract(phase)) * (1.0 + (wrappedY + 8.0) * 0.022) + uTime * uSwirlBoost * 0.24;
            float cs = cos(spinAng);
            float sn = sin(spinAng);
            pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
          }

          pos.x += sin(uTime * 0.42 + phase + wrappedY * 0.14) * sway;
          pos.z += cos(uTime * 0.36 + phase * 1.3 + wrappedY * 0.11) * sway * 0.72;

          // 上下边缘柔和淡入淡出，避免突兀凭空闪现
          float topFade = 1.0 - smoothstep(18.5, 22.0, wrappedY);
          float botFade = smoothstep(-8.0, -5.2, wrappedY);
          vEdgeFade = topFade * botFade;

          vTwinkle = 0.56 + 0.44 * sin(uTime * (1.2 + fract(phase) * 2.1) + phase * 5.0);
          vSize = size;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float ptSize = size * uPixelRatio * (42.0 / max(5.5, -mv.z));
          gl_PointSize = clamp(ptSize, 0.75, 4.4);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorSpark;
        uniform vec3 uColorAccent;
        uniform float uSnowOpacity;
        uniform float uSoften;

        varying float vTwinkle;
        varying float vSize;
        varying float vEdgeFade;

        void main() {
          if (vEdgeFade < 0.005 || uSnowOpacity < 0.005) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.22, d);

          float core = exp(-d * d * 32.0);
          float halo = exp(-d * d * 11.5) * 0.22 * radialZero;
          float shape = core * 0.85 + halo;
          if (vSize > 1.55) {
            float rx = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 6.0);
            float ry = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 6.0);
            shape += (rx + ry) * 0.26 * radialZero;
          }

          vec3 snowTint = mix(uColorSpark, uColorAccent, 0.26);
          float alpha = clamp(shape * vTwinkle * vEdgeFade * uSnowOpacity * (0.48 - uSoften * 0.24), 0.0, 0.68);
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(snowTint * alpha * 0.84, alpha);
        }
      `,
    });

    const pts = new THREE.Points(geom, mat);
    pts.frustumCulled = false;
    pts.renderOrder = -3;
    return pts;
  }

  /**
   * 前景擦镜微距光尘层（420 粒大光圈浅景深微尘 · Single Draw Call）：
   * 分布于相机 200° 绕行走廊近中距（r ∈ 6.8..21.2，避开树心），开场强视差飞掠；
   * 开场结束后自动按确定性分级隐去 ~78% 粒子并大幅降速压暗，仅留极稀疏景深呼吸微尘。
   */
  private buildForegroundDust(
    theme: SnowGlobeThemeEngine
  ): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const count = MAX_FOREGROUND_DUST_PARTICLES;
    const positions = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4); // x: size, y: tintRole, z: phase, w: keepTier(0..1)

    let seed = 19561229;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const theta = rand() * Math.PI * 2;
      // 紧贴相机 200° 螺旋走廊（半径 6.8..21.2，严格避开中央圣诞树体）
      const r = 6.8 + Math.pow(rand(), 0.78) * 14.4;
      const y = -4.6 + rand() * 15.2;

      positions[i3] = Math.sin(theta) * r;
      positions[i3 + 1] = y;
      positions[i3 + 2] = Math.cos(theta) * r;

      const isBokehNear = rand() < 0.24;
      meta[i4] = isBokehNear ? 3.2 + rand() * 2.8 : 1.15 + rand() * 1.95;
      meta[i4 + 1] = rand();
      meta[i4 + 2] = rand() * Math.PI * 2;
      meta[i4 + 3] = i / count; // 均匀分层，便于稳态平滑稀疏至 22%
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
    geom.setDrawRange(0, count);

    const c = theme.colors;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uFlow: { value: 0 },
        uBoost: { value: 0.16 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uColorGold: { value: c.particleRibbon.clone() },
        uColorAurora: { value: c.auroraPrimary.clone() },
        uColorSpark: { value: c.particleSpark.clone() },
        uSoften: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta; // x: size, y: tint, z: phase, w: keepTier
        uniform float uTime;
        uniform float uFlow;
        uniform float uBoost;
        uniform float uPixelRatio;

        varying float vTint;
        varying float vVis;
        varying float vNearBokeh;

        void main() {
          float size = aMeta.x;
          float phase = aMeta.z;
          float keepTier = aMeta.w;

          // 开场 uBoost=1.0 时全量显现；稳态 uBoost=0.16 时仅保留 ~22% 极稀疏景深呼吸微尘
          float densityCutoff = mix(0.22, 1.06, clamp(uBoost, 0.0, 1.0));
          float keepMask = smoothstep(keepTier - 0.08, keepTier + 0.04, densityCutoff);

          vec3 pos = position;
          float spanY = 15.6;
          float yFlow = mod(pos.y + uFlow * (0.45 + 0.55 * fract(phase * 1.7)) + 4.8, spanY) - 4.8;
          pos.y = yFlow;
          float driftAmp = mix(0.24, 0.62, uBoost);
          pos.x += sin(uTime * 0.38 + phase + yFlow * 0.16) * driftAmp;
          pos.z += cos(uTime * 0.34 + phase * 1.27 - yFlow * 0.14) * driftAmp;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float camDist = -mv.z;
          // 防止极贴镜头爆闪，同时在 2.2..9.5 区间呈现电影浅景深擦镜大光圈柔和光尘
          float nearClip = smoothstep(1.35, 3.0, camDist);
          float farFade = 1.0 - smoothstep(20.0, 32.0, camDist);
          float yFade = smoothstep(-4.8, -3.2, yFlow) * (1.0 - smoothstep(8.6, 10.8, yFlow));
          float pulse = 0.56 + 0.44 * sin(uTime * (0.9 + fract(phase) * 1.4) + phase * 5.0);

          vTint = aMeta.y;
          vNearBokeh = 1.0 - smoothstep(2.4, 9.2, camDist);
          vVis = keepMask * nearClip * farFade * yFade * pulse * mix(0.32, 0.92, uBoost);

          float depthScale = (18.5 / max(2.2, camDist)) * (1.0 + vNearBokeh * 0.55);
          gl_PointSize = clamp(size * uPixelRatio * depthScale, 0.0, 26.0) * step(0.01, vVis);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorGold;
        uniform vec3 uColorAurora;
        uniform vec3 uColorSpark;
        uniform float uSoften;
        varying float vTint;
        varying float vVis;
        varying float vNearBokeh;

        void main() {
          if (vVis < 0.008) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d >= 0.48) discard;
          float radialZero = smoothstep(0.48, 0.14, d);

          // 远距偏微锐钻尘，擦镜近距自动柔化为大光圈散景柔圆（绝无硬边或方斑）
          float sharpCore = exp(-d * d * 24.0);
          float softBokeh = smoothstep(0.48, 0.06, d) * 0.48 + exp(-d * d * 8.5) * 0.42;
          float shape = mix(sharpCore * 0.76 + softBokeh * 0.24, softBokeh * 0.85, vNearBokeh) * radialZero;

          vec3 col = mix(uColorGold, uColorAurora, smoothstep(0.55, 0.96, vTint) * 0.52);
          col = mix(col, uColorSpark, sharpCore * 0.34);

          // 极柔和低亮度输出（单粒绝不抢主树、不触发刺眼泛白）
          float intensity = clamp(shape * vVis * mix(0.24, 0.11, vNearBokeh) * (1.0 - uSoften * 0.65), 0.0, 0.28);
          if (intensity < 0.002) discard;
          gl_FragColor = vec4(col * intensity, 1.0);
        }
      `,
    });

    const pts = new THREE.Points(geom, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    return pts;
  }

  /**
   * 随画质预设平滑调节星海盘、漫天星雪与前景微距光尘绘制预算（零内存重分配）。
   */
  setQualityScale(scale: number): void {
    const clamped = Math.max(0.32, Math.min(1.0, scale));
    this.galaxyFloorPoints.geometry.setDrawRange(
      0,
      Math.max(9000, Math.floor(MAX_GALAXY_FLOOR_PARTICLES * clamped))
    );
    this.snowfallPoints.geometry.setDrawRange(
      0,
      Math.max(900, Math.floor(MAX_SNOWFALL_PARTICLES * clamped))
    );
    this.foregroundDustPoints.geometry.setDrawRange(
      0,
      Math.max(140, Math.floor(MAX_FOREGROUND_DUST_PARTICLES * clamped))
    );
  }

  /**
   * 外部也可主动点亮一道地面星尘涟漪（例如切换形态、双手星河爆发时）。
   */
  triggerSurfaceRipple(color?: THREE.Color): void {
    this.pulseRippleProgress = 0;
    this.pulseRippleStrength = 0.92;
    if (color) {
      (this.floorMesh.material.uniforms.uPulseColor.value as THREE.Color).copy(color);
      (this.galaxyFloorPoints.material.uniforms.uPulseColor.value as THREE.Color).copy(color);
    }
  }

  update(params: BackdropUpdateParams): void {
    const {
      dt,
      elapsed,
      theme,
      auroraEnabled,
      poolEnergy,
      poolSpread,
      entranceRippleProgress,
      entranceRippleStrength,
      treeFloorWeight = 1.0,
      pointerWorld,
      pointerStrength = 0,
      suppressMeteors,
      skyAwaken = 1.0,
      skyFlash = 0.0,
      floorAwaken = 1.0,
      galaxyReveal = 1.0,
      auroraCurtain = 1.0,
      starAwakenWave = 1.0,
      snowFlowSpeed = 1.0,
      snowSwirl = 0.0,
      snowOpacity = 1.0,
      horizonMistGlow = 0.0,
      terrainWeight = 1.0,
      foregroundDustBoost = 0.16,
      foregroundDustUpdraft = 0.0,
    } = params;
    const safeDt = Math.min(Math.max(dt, 0), 0.08);
    const c = theme.colors;
    const pulse = theme.getPulse();

    // 若主题换色脉冲刚启动，顺带同步一道暗镜涟漪
    if (pulse.active && !this.lastPulseActive) {
      this.triggerSurfaceRipple(pulse.color);
    }
    this.lastPulseActive = pulse.active;

    if (this.pulseRippleStrength > 0.001) {
      this.pulseRippleProgress = Math.min(1, this.pulseRippleProgress + safeDt * 0.78);
      this.pulseRippleStrength = Math.max(0, Math.sin(this.pulseRippleProgress * Math.PI) * 0.92);
      if (this.pulseRippleProgress >= 1) {
        this.pulseRippleStrength = 0;
      }
    }

    // 1. 深空银河星云穹顶更新
    const skyU = this.skyMesh.material.uniforms;
    skyU.uTime.value = elapsed;
    (skyU.uZenith.value as THREE.Color).copy(c.skyZenith);
    (skyU.uMid.value as THREE.Color).copy(c.skyMid);
    (skyU.uHorizon.value as THREE.Color).copy(c.skyHorizon);
    (skyU.uNebulaCore.value as THREE.Color).copy(c.nebulaCore);
    (skyU.uNebulaAccent.value as THREE.Color).copy(c.nebulaAccent);
    (skyU.uAuroraA.value as THREE.Color).copy(c.auroraPrimary);
    (skyU.uAuroraB.value as THREE.Color).copy(c.auroraSecondary);
    skyU.uAwaken.value = skyAwaken;
    skyU.uGalaxyReveal.value = galaxyReveal;
    skyU.uHorizonGlow.value = horizonMistGlow;
    skyU.uSkyFlash.value = skyFlash;
    skyU.uSoften.value = theme.letterSoften;

    // 1b. 360° 极克制暗色远山微影 + 地平线冷雾环更新（随 4 套主题自动变色，星河/文字自动柔隐）
    this.terrainBlend = THREE.MathUtils.lerp(
      this.terrainBlend,
      terrainWeight,
      1 - Math.exp(-safeDt * 3.2)
    );
    this.horizonMountainsMesh.visible = this.terrainBlend > 0.008;
    if (this.horizonMountainsMesh.visible) {
      const mU = this.horizonMountainsMesh.material.uniforms;
      mU.uTime.value = elapsed;
      (mU.uSkyZenith.value as THREE.Color).copy(c.skyZenith);
      (mU.uHorizon.value as THREE.Color).copy(c.skyHorizon);
      (mU.uFloorDeep.value as THREE.Color).copy(c.floorDeep);
      (mU.uFloorPool.value as THREE.Color).copy(c.floorPool);
      (mU.uAuroraA.value as THREE.Color).copy(c.auroraPrimary);
      (mU.uAuroraB.value as THREE.Color).copy(c.auroraSecondary);
      mU.uMistGlow.value = Math.max(horizonMistGlow, skyFlash * 0.85, pulse.intensity * 0.45);
      mU.uAwaken.value = skyAwaken;
      mU.uTerrainWeight.value = this.terrainBlend;
      mU.uSoften.value = theme.letterSoften;
    }

    // 2. 3 层主视野宏伟 FBM 丝绸极光帷幕平滑更新（含卷帘掀开进度）
    const targetAurora = auroraEnabled ? 1 : 0;
    this.auroraBlend = THREE.MathUtils.lerp(this.auroraBlend, targetAurora, 1 - Math.exp(-safeDt * 3.8));
    this.auroraGroup.visible = this.auroraBlend > 0.008;
    if (this.auroraGroup.visible) {
      for (let i = 0; i < this.auroraMaterials.length; i++) {
        const mat = this.auroraMaterials[i];
        const weight = mat.uniforms.uLayerWeight.value as number;
        mat.uniforms.uTime.value = elapsed;
        (mat.uniforms.uPrimary.value as THREE.Color).copy(c.auroraPrimary);
        (mat.uniforms.uSecondary.value as THREE.Color).copy(c.auroraSecondary);
        (mat.uniforms.uHighlight.value as THREE.Color).copy(c.nebulaCore);
        mat.uniforms.uOpacity.value = theme.auroraOpacity * weight * this.auroraBlend;
        mat.uniforms.uPulseGlow.value = Math.max(pulse.intensity, skyFlash);
        mat.uniforms.uAwaken.value = skyAwaken;
        // 3 层极光错峰卷帘掀开，营造纵深层次感
        const layerReveal = THREE.MathUtils.clamp((auroraCurtain - i * 0.06) / (1 - i * 0.06), 0, 1);
        mat.uniforms.uCurtainReveal.value = layerReveal;
      }
    }

    // 3. 3200 远景繁星与大光圈星云散景更新
    const starU = this.deepStarsPoints.material.uniforms;
    starU.uTime.value = elapsed;
    (starU.uColorBase.value as THREE.Color).copy(c.nebulaAccent);
    (starU.uColorAccent.value as THREE.Color).copy(c.nebulaCore);
    (starU.uColorSpark.value as THREE.Color).copy(c.particleSpark);
    starU.uStarWave.value = starAwakenWave;
    starU.uSkyFlash.value = skyFlash;
    starU.uSoften.value = theme.letterSoften;
    this.deepStarsPoints.rotation.y = elapsed * 0.0075;

    const bokehU = this.bokehOrbsPoints.material.uniforms;
    bokehU.uTime.value = elapsed;
    (bokehU.uColorA.value as THREE.Color).copy(c.auroraPrimary);
    (bokehU.uColorB.value as THREE.Color).copy(c.auroraSecondary);
    (bokehU.uColorCore.value as THREE.Color).copy(c.nebulaCore);
    bokehU.uAwaken.value = skyAwaken;
    bokehU.uSoften.value = theme.letterSoften;

    // 3b. 漫天立体星雪更新（连续速度积分，无缝过渡 静悬 → 破镜逆流上升 → 加冕温柔飘落）
    this.snowFlowPos += safeDt * snowFlowSpeed;
    const snowU = this.snowfallPoints.material.uniforms;
    snowU.uTime.value = elapsed;
    snowU.uSnowFlow.value = this.snowFlowPos;
    snowU.uSwirlBoost.value = snowSwirl;
    snowU.uSnowOpacity.value = snowOpacity;
    (snowU.uColorSpark.value as THREE.Color).copy(c.particleSpark);
    (snowU.uColorAccent.value as THREE.Color).copy(c.ribbonGlow);
    snowU.uSoften.value = theme.letterSoften;

    // 3c. 前景擦镜微距光尘更新（开场全密强视差，稳态平滑稀疏减缓为极淡景深微尘）
    this.foregroundBoostBlend = THREE.MathUtils.lerp(
      this.foregroundBoostBlend,
      foregroundDustBoost,
      1 - Math.exp(-safeDt * 2.6)
    );
    const fgSpeed = THREE.MathUtils.lerp(0.14, 0.58, this.foregroundBoostBlend) + foregroundDustUpdraft * 1.45;
    this.foregroundFlowPos += safeDt * fgSpeed;
    const fgU = this.foregroundDustPoints.material.uniforms;
    fgU.uTime.value = elapsed;
    fgU.uFlow.value = this.foregroundFlowPos;
    fgU.uBoost.value = this.foregroundBoostBlend;
    (fgU.uColorGold.value as THREE.Color).copy(c.particleRibbon);
    (fgU.uColorAurora.value as THREE.Color).copy(c.auroraPrimary);
    (fgU.uColorSpark.value as THREE.Color).copy(c.particleSpark);
    fgU.uSoften.value = theme.letterSoften;

    // 4. 偶发纤细流星更新（严格采用当前主题色阶）
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (!m.active) {
        if (suppressMeteors || theme.letterSoften > 0.45) continue;
        m.cooldown -= safeDt;
        if (m.cooldown <= 0) {
          this.spawnMeteor(m);
        }
        continue;
      }

      m.age += safeDt;
      if (m.age < 0) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      const u = m.age / m.duration;
      if (u >= 1) {
        m.active = false;
        m.mesh.visible = false;
        m.cooldown = 2.4 + Math.random() * 4.2;
        continue;
      }

      const travel = m.age * m.speed;
      this.tmpPos.copy(m.startPos).addScaledVector(m.dir, travel);
      m.mesh.position.copy(this.tmpPos);
      // 长度随流星速度自然舒展再渐缩
      const env = Math.sin(u * Math.PI);
      const curLen = m.length * (0.45 + 0.55 * env);
      m.mesh.scale.set(curLen, 0.72 + env * 0.45, 1);

      // 使流星 X 正轴严格对齐飞行方向，法线尽量朝向原点相机区域
      this.tmpTail.copy(this.tmpPos).add(m.dir);
      // 构造正交基：X 沿飞行方向 dir，Z 尽量朝向视角，Y 叉乘得到
      const toCam = this.tmpLook.copy(this.tmpPos).negate().normalize();
      const xAxis = m.dir;
      const yAxis = this.tmpTail.crossVectors(toCam, xAxis);
      if (yAxis.lengthSq() < 1e-4) {
        yAxis.set(0, 1, 0);
      } else {
        yAxis.normalize();
      }
      const zAxis = toCam.crossVectors(xAxis, yAxis).normalize();
      this.tmpBasis.makeBasis(xAxis, yAxis, zAxis);
      m.mesh.quaternion.setFromRotationMatrix(this.tmpBasis);

      const mU = m.mesh.material.uniforms;
      (mU.uHeadColor.value as THREE.Color).copy(c.particleSpark);
      (mU.uTailColor.value as THREE.Color).copy(c.particleRibbon);
      mU.uOpacity.value = Math.pow(env, 0.8) * 0.78 * (1 - theme.letterSoften * 0.85);
    }

    // 5. 广域无界暗夜反光地基底色更新（同步响应 treeFloorWeight 形态退让）
    this.galaxyFloorBlend = THREE.MathUtils.lerp(
      this.galaxyFloorBlend,
      treeFloorWeight,
      1 - Math.exp(-safeDt * 3.4)
    );

    const fU = this.floorMesh.material.uniforms;
    fU.uTime.value = elapsed;
    (fU.uDeepColor.value as THREE.Color).copy(c.floorDeep);
    (fU.uPoolColor.value as THREE.Color).copy(c.floorPool);
    (fU.uRippleColor.value as THREE.Color).copy(c.floorRipple);
    fU.uPoolEnergy.value = poolEnergy;
    fU.uPoolSpread.value = poolSpread;
    fU.uFloorWeight.value = this.galaxyFloorBlend;
    fU.uEntranceProg.value = entranceRippleProgress;
    fU.uEntranceAmp.value = entranceRippleStrength;
    fU.uPulseProg.value = pulse.active ? pulse.progress : this.pulseRippleProgress;
    fU.uPulseAmp.value = Math.max(pulse.intensity * 0.9, this.pulseRippleStrength);
    if (pulse.active) {
      (fU.uPulseColor.value as THREE.Color).copy(pulse.color);
    }
    fU.uSoften.value = theme.letterSoften;

    // 6. 36,000 粒广域满地碎钻星霜地毯同步更新（100% 跟随四主题实时变色）
    const gfU = this.galaxyFloorPoints.material.uniforms;
    gfU.uTime.value = elapsed;
    (gfU.uColFoliage.value as THREE.Color).copy(c.particleBase);
    (gfU.uColBase.value as THREE.Color).copy(c.floorPool);
    (gfU.uColPrimary.value as THREE.Color).copy(c.particlePrimary);
    (gfU.uColRibbon.value as THREE.Color).copy(c.particleRibbon);
    (gfU.uColSpark.value as THREE.Color).copy(c.particleSpark);
    (gfU.uColOrnGold.value as THREE.Color).copy(c.ornamentGold);
    (gfU.uColOrnGem.value as THREE.Color).copy(c.ornamentGem);
    (gfU.uColOrnAccentA.value as THREE.Color).copy(c.ornamentAccentA);
    gfU.uFloorOpacity.value = this.galaxyFloorBlend * (0.58 + 0.42 * poolEnergy);
    gfU.uFloorAwaken.value = floorAwaken;
    gfU.uEntranceProg.value = entranceRippleProgress;
    gfU.uEntranceAmp.value = entranceRippleStrength;
    gfU.uPulseProg.value = pulse.active ? pulse.progress : this.pulseRippleProgress;
    gfU.uPulseAmp.value = Math.max(pulse.intensity * 0.92, this.pulseRippleStrength);
    if (pulse.active) {
      (gfU.uPulseColor.value as THREE.Color).copy(pulse.color);
    }
    if (pointerWorld) {
      (gfU.uPointerWorld.value as THREE.Vector3).copy(pointerWorld);
    }
    gfU.uPointerStrength.value = pointerStrength;
    gfU.uSoften.value = theme.letterSoften;
  }

  resize(pixelRatio: number): void {
    const dpr = Math.min(pixelRatio, 2);
    this.deepStarsPoints.material.uniforms.uPixelRatio.value = dpr;
    this.bokehOrbsPoints.material.uniforms.uPixelRatio.value = dpr;
    this.snowfallPoints.material.uniforms.uPixelRatio.value = dpr;
    this.foregroundDustPoints.material.uniforms.uPixelRatio.value = dpr;
    this.galaxyFloorPoints.material.uniforms.uPixelRatio.value = dpr;
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMesh.material.dispose();
    this.horizonMountainsMesh.geometry.dispose();
    this.horizonMountainsMesh.material.dispose();
    for (let i = 0; i < this.auroraMeshes.length; i++) {
      this.auroraMeshes[i].geometry.dispose();
      this.auroraMaterials[i].dispose();
    }
    this.deepStarsPoints.geometry.dispose();
    this.deepStarsPoints.material.dispose();
    this.bokehOrbsPoints.geometry.dispose();
    this.bokehOrbsPoints.material.dispose();
    this.snowfallPoints.geometry.dispose();
    this.snowfallPoints.material.dispose();
    this.foregroundDustPoints.geometry.dispose();
    this.foregroundDustPoints.material.dispose();
    this.galaxyFloorPoints.geometry.dispose();
    this.galaxyFloorPoints.material.dispose();
    for (let i = 0; i < this.meteors.length; i++) {
      this.meteors[i].mesh.geometry.dispose();
      this.meteors[i].mesh.material.dispose();
    }
    this.floorMesh.geometry.dispose();
    this.floorMesh.material.dispose();
  }
}
