import * as THREE from 'three';
import type { SceneFilmConfig } from '../../core/PostProcessing';
import type { SnowGlobeThemeId } from '../../types';

export const SNOW_GLOBE_THEME_ORDER: readonly SnowGlobeThemeId[] = [
  'warmGold',
  'iceAurora',
  'noirGold',
  'amethystNebula',
] as const;

export interface SnowGlobeThemeSpec {
  readonly id: SnowGlobeThemeId;
  readonly label: string;
  readonly englishLabel: string;
  readonly subtitle: string;
  /** UI 宝石胶囊三段渐层色 [亮金/主光, 中调宝石色, 深邃底色] */
  readonly swatch: readonly [string, string, string];
  /** 深空背景穹顶 3 段色 */
  readonly skyZenith: string;
  readonly skyMid: string;
  readonly skyHorizon: string;
  /** 天穹斜贯银河星云双色（亮银心高光 + 深邃星云云气） */
  readonly nebulaCore: string;
  readonly nebulaAccent: string;
  /** FBM 丝绸极光帷幕双色与可见度 */
  readonly auroraPrimary: string;
  readonly auroraSecondary: string;
  readonly auroraOpacity: number;
  /** 圣树内部体积能量光芯与微缩树干深色基底 */
  readonly treeCoreGlow: string;
  readonly treeTrunk: string;
  /** 40K 分型粒子色阶 */
  readonly particleShadow: string;
  readonly particleBase: string;
  readonly particlePrimary: string;
  readonly particleRibbon: string;
  readonly particleSpark: string;
  /** 3D 立体流光星瀑螺旋丝带双色 */
  readonly ribbonGlow: string;
  readonly ribbonAccent: string;
  /** 4 色复古吹制玻璃球、棱面星钻微晶、镂空金丝顶星、超纤细相框 */
  readonly ornamentGold: string;
  readonly ornamentGem: string;
  readonly ornamentAccentA: string;
  readonly ornamentAccentB: string;
  readonly crystalPrimary: string;
  readonly crystalSecondary: string;
  readonly crystalEmissive: string;
  readonly starCore: string;
  readonly starHalo: string;
  readonly frameGold: string;
  /** 树底无边界暗镜星海地面 */
  readonly floorDeep: string;
  readonly floorPool: string;
  readonly floorRipple: string;
  /** 空间灯光与大气雾 */
  readonly fogColor: string;
  readonly ambientColor: string;
  readonly keyLightColor: string;
  readonly rimLightColor: string;
  /** 匹配本主题的电影级后处理胶片调色与 Bloom 参数 */
  readonly film: {
    readonly vignette: number;
    readonly warmth: number;
    readonly shadowTint: readonly [number, number, number];
    readonly contrast: number;
  };
  readonly bloom: {
    readonly threshold: number;
    readonly strength: number;
    readonly radius: number;
  };
}

/**
 * 4 套严守高对比深邃夜空与珠宝级清透通透感的电影级色板。
 * 所有色彩均按 UnrealBloomPass (threshold 0.72~0.75, strength 0.50~0.55) 与 ACES Filmic 色调映射标定，
 * 完整支持实时帧插值（lerpThemeColors）、换色扩散脉冲波与 S10 终章护眼柔化。
 */
export const SNOW_GLOBE_THEMES: Record<SnowGlobeThemeId, SnowGlobeThemeSpec> = {
  warmGold: {
    id: 'warmGold',
    label: '暖金暗夜',
    englishLabel: 'NOEL 1956 · WARM GOLD',
    subtitle: '午夜蓝黑星穹、青紫竖纹极光与深松绿香槟暖金星瀑树',
    swatch: ['#ffe8a8', '#245c38', '#050d1a'],
    skyZenith: '#02040a',
    skyMid: '#050d1a',
    skyHorizon: '#0a1728',
    nebulaCore: '#d8c2a8',
    nebulaAccent: '#2d3b75',
    auroraPrimary: '#1eb88e',
    auroraSecondary: '#6b3fa0',
    auroraOpacity: 0.56,
    treeCoreGlow: '#21613d',
    treeTrunk: '#5c3a1a',
    particleShadow: '#174f32',
    particleBase: '#348552',
    particlePrimary: '#f7cf72',
    particleRibbon: '#ffeaa8',
    particleSpark: '#fffaf0',
    ribbonGlow: '#f7db92',
    ribbonAccent: '#d99e3c',
    ornamentGold: '#d99b38',
    ornamentGem: '#a8222e',
    ornamentAccentA: '#17754d',
    ornamentAccentB: '#1d4b8c',
    crystalPrimary: '#f5cf74',
    crystalSecondary: '#fff1cc',
    crystalEmissive: '#9c6c24',
    starCore: '#fff9eb',
    starHalo: '#e8b654',
    frameGold: '#d8b26e',
    floorDeep: '#02050c',
    floorPool: '#c99038',
    floorRipple: '#ffe3a3',
    fogColor: '#030712',
    ambientColor: '#8d9cb5',
    keyLightColor: '#ffebc7',
    rimLightColor: '#98b4c9',
    film: {
      vignette: 0.34,
      warmth: 0.015,
      shadowTint: [-0.005, -0.002, 0.008],
      contrast: 1.04,
    },
    bloom: {
      threshold: 0.72,
      strength: 0.56,
      radius: 0.48,
    },
  },
  iceAurora: {
    id: 'iceAurora',
    label: '冰蓝极光',
    englishLabel: 'NORDIC · ICE AURORA',
    subtitle: '深邃极夜蓝黑幕、北极翡翠冰蓝极光与霜银星瀑冷杉树',
    swatch: ['#e2f4ff', '#3596bd', '#040e1f'],
    skyZenith: '#01040b',
    skyMid: '#040e1f',
    skyHorizon: '#091d36',
    nebulaCore: '#c2dcf0',
    nebulaAccent: '#1f3b70',
    auroraPrimary: '#20deb0',
    auroraSecondary: '#3c8cff',
    auroraOpacity: 0.60,
    treeCoreGlow: '#1d668f',
    treeTrunk: '#2a4c66',
    particleShadow: '#175375',
    particleBase: '#3596bd',
    particlePrimary: '#a8e2ff',
    particleRibbon: '#e6f6ff',
    particleSpark: '#f7fcff',
    ribbonGlow: '#bfe8ff',
    ribbonAccent: '#56b8dc',
    ornamentGold: '#b8d7eb',
    ornamentGem: '#19947b',
    ornamentAccentA: '#2052a8',
    ornamentAccentB: '#e3effa',
    crystalPrimary: '#bde4fa',
    crystalSecondary: '#73dbd0',
    crystalEmissive: '#2a72a6',
    starCore: '#f4fbff',
    starHalo: '#68b9eb',
    frameGold: '#b8d5e8',
    floorDeep: '#01050d',
    floorPool: '#2c82b8',
    floorRipple: '#cbeaff',
    fogColor: '#020814',
    ambientColor: '#82a7c4',
    keyLightColor: '#e3f4ff',
    rimLightColor: '#4bb2c9',
    film: {
      vignette: 0.34,
      warmth: -0.008,
      shadowTint: [-0.006, -0.001, 0.010],
      contrast: 1.03,
    },
    bloom: {
      threshold: 0.72,
      strength: 0.56,
      radius: 0.48,
    },
  },
  noirGold: {
    id: 'noirGold',
    label: '高定黑金',
    englishLabel: 'ATELIER · NOIR GOLD',
    subtitle: '纯黑曜丝绒星穹、暗古铜黑金树底与 24K 液态鎏金星瀑',
    swatch: ['#ffe8ad', '#9e742b', '#05060b'],
    skyZenith: '#010205',
    skyMid: '#05060b',
    skyHorizon: '#0d0f16',
    nebulaCore: '#d9c396',
    nebulaAccent: '#252d42',
    auroraPrimary: '#3f6e70',
    auroraSecondary: '#9c7f4e',
    auroraOpacity: 0.50,
    treeCoreGlow: '#5e4116',
    treeTrunk: '#4d3316',
    particleShadow: '#523814',
    particleBase: '#9e742b',
    particlePrimary: '#f2c86b',
    particleRibbon: '#ffeab0',
    particleSpark: '#fffcf5',
    ribbonGlow: '#f2d388',
    ribbonAccent: '#c49235',
    ornamentGold: '#dbb460',
    ornamentGem: '#a8644d',
    ornamentAccentA: '#8c5319',
    ornamentAccentB: '#ede8df',
    crystalPrimary: '#ebd086',
    crystalSecondary: '#f2f5fa',
    crystalEmissive: '#8f6620',
    starCore: '#fffdf7',
    starHalo: '#dba846',
    frameGold: '#d6b66f',
    floorDeep: '#010204',
    floorPool: '#ad7d2e',
    floorRipple: '#f5dc9d',
    fogColor: '#020206',
    ambientColor: '#918e8c',
    keyLightColor: '#fff1d6',
    rimLightColor: '#a3895d',
    film: {
      vignette: 0.35,
      warmth: 0.012,
      shadowTint: [-0.002, -0.002, 0.004],
      contrast: 1.04,
    },
    bloom: {
      threshold: 0.73,
      strength: 0.54,
      radius: 0.46,
    },
  },
  amethystNebula: {
    id: 'amethystNebula',
    label: '紫金星云',
    englishLabel: 'CELESTIAL · AMETHYST',
    subtitle: '深曜靛紫黑夜空、暗夜蓝紫树底与玫瑰香槟碎钻星瀑',
    swatch: ['#fae6e0', '#695eb0', '#070718'],
    skyZenith: '#020208',
    skyMid: '#070718',
    skyHorizon: '#121029',
    nebulaCore: '#d9c6d6',
    nebulaAccent: '#2f2966',
    auroraPrimary: '#5757c4',
    auroraSecondary: '#b87699',
    auroraOpacity: 0.55,
    treeCoreGlow: '#40357d',
    treeTrunk: '#4d3557',
    particleShadow: '#342c6e',
    particleBase: '#695eb0',
    particlePrimary: '#f2c4b0',
    particleRibbon: '#fceae4',
    particleSpark: '#fff9fc',
    ribbonGlow: '#f2d3cc',
    ribbonAccent: '#ad89bf',
    ornamentGold: '#8c72b8',
    ornamentGem: '#dba592',
    ornamentAccentA: '#2d428f',
    ornamentAccentB: '#f2edf5',
    crystalPrimary: '#edc8b8',
    crystalSecondary: '#c4b0de',
    crystalEmissive: '#6e5694',
    starCore: '#fff6fa',
    starHalo: '#cfa8d6',
    frameGold: '#d9bab0',
    floorDeep: '#020209',
    floorPool: '#74599c',
    floorRipple: '#edd6de',
    fogColor: '#03030c',
    ambientColor: '#9187ad',
    keyLightColor: '#fae8e2',
    rimLightColor: '#8271ab',
    film: {
      vignette: 0.34,
      warmth: 0.006,
      shadowTint: [0.001, -0.003, 0.008],
      contrast: 1.03,
    },
    bloom: {
      threshold: 0.72,
      strength: 0.56,
      radius: 0.48,
    },
  },
};

export interface SnowGlobeThemeColors {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  nebulaCore: THREE.Color;
  nebulaAccent: THREE.Color;
  auroraPrimary: THREE.Color;
  auroraSecondary: THREE.Color;
  treeCoreGlow: THREE.Color;
  treeTrunk: THREE.Color;
  particleShadow: THREE.Color;
  particleBase: THREE.Color;
  particlePrimary: THREE.Color;
  particleRibbon: THREE.Color;
  particleSpark: THREE.Color;
  ribbonGlow: THREE.Color;
  ribbonAccent: THREE.Color;
  ornamentGold: THREE.Color;
  ornamentGem: THREE.Color;
  ornamentAccentA: THREE.Color;
  ornamentAccentB: THREE.Color;
  crystalPrimary: THREE.Color;
  crystalSecondary: THREE.Color;
  crystalEmissive: THREE.Color;
  starCore: THREE.Color;
  starHalo: THREE.Color;
  frameGold: THREE.Color;
  floorDeep: THREE.Color;
  floorPool: THREE.Color;
  floorRipple: THREE.Color;
  fogColor: THREE.Color;
  ambientColor: THREE.Color;
  keyLightColor: THREE.Color;
  rimLightColor: THREE.Color;
}

export interface SnowGlobeThemePulse {
  readonly active: boolean;
  /** 0..1 脉冲波由树心向外传播进度 */
  readonly progress: number;
  /** 0..1 当前脉冲能量包络 */
  readonly intensity: number;
  /** 脉冲前沿的流光主色 */
  readonly color: THREE.Color;
}

function createThemeColorsFromSpec(spec: SnowGlobeThemeSpec): SnowGlobeThemeColors {
  return {
    skyZenith: new THREE.Color(spec.skyZenith),
    skyMid: new THREE.Color(spec.skyMid),
    skyHorizon: new THREE.Color(spec.skyHorizon),
    nebulaCore: new THREE.Color(spec.nebulaCore),
    nebulaAccent: new THREE.Color(spec.nebulaAccent),
    auroraPrimary: new THREE.Color(spec.auroraPrimary),
    auroraSecondary: new THREE.Color(spec.auroraSecondary),
    treeCoreGlow: new THREE.Color(spec.treeCoreGlow),
    treeTrunk: new THREE.Color(spec.treeTrunk),
    particleShadow: new THREE.Color(spec.particleShadow),
    particleBase: new THREE.Color(spec.particleBase),
    particlePrimary: new THREE.Color(spec.particlePrimary),
    particleRibbon: new THREE.Color(spec.particleRibbon),
    particleSpark: new THREE.Color(spec.particleSpark),
    ribbonGlow: new THREE.Color(spec.ribbonGlow),
    ribbonAccent: new THREE.Color(spec.ribbonAccent),
    ornamentGold: new THREE.Color(spec.ornamentGold),
    ornamentGem: new THREE.Color(spec.ornamentGem),
    ornamentAccentA: new THREE.Color(spec.ornamentAccentA),
    ornamentAccentB: new THREE.Color(spec.ornamentAccentB),
    crystalPrimary: new THREE.Color(spec.crystalPrimary),
    crystalSecondary: new THREE.Color(spec.crystalSecondary),
    crystalEmissive: new THREE.Color(spec.crystalEmissive),
    starCore: new THREE.Color(spec.starCore),
    starHalo: new THREE.Color(spec.starHalo),
    frameGold: new THREE.Color(spec.frameGold),
    floorDeep: new THREE.Color(spec.floorDeep),
    floorPool: new THREE.Color(spec.floorPool),
    floorRipple: new THREE.Color(spec.floorRipple),
    fogColor: new THREE.Color(spec.fogColor),
    ambientColor: new THREE.Color(spec.ambientColor),
    keyLightColor: new THREE.Color(spec.keyLightColor),
    rimLightColor: new THREE.Color(spec.rimLightColor),
  };
}

function copyThemeColors(dst: SnowGlobeThemeColors, src: SnowGlobeThemeColors): void {
  dst.skyZenith.copy(src.skyZenith);
  dst.skyMid.copy(src.skyMid);
  dst.skyHorizon.copy(src.skyHorizon);
  dst.nebulaCore.copy(src.nebulaCore);
  dst.nebulaAccent.copy(src.nebulaAccent);
  dst.auroraPrimary.copy(src.auroraPrimary);
  dst.auroraSecondary.copy(src.auroraSecondary);
  dst.treeCoreGlow.copy(src.treeCoreGlow);
  dst.treeTrunk.copy(src.treeTrunk);
  dst.particleShadow.copy(src.particleShadow);
  dst.particleBase.copy(src.particleBase);
  dst.particlePrimary.copy(src.particlePrimary);
  dst.particleRibbon.copy(src.particleRibbon);
  dst.particleSpark.copy(src.particleSpark);
  dst.ribbonGlow.copy(src.ribbonGlow);
  dst.ribbonAccent.copy(src.ribbonAccent);
  dst.ornamentGold.copy(src.ornamentGold);
  dst.ornamentGem.copy(src.ornamentGem);
  dst.ornamentAccentA.copy(src.ornamentAccentA);
  dst.ornamentAccentB.copy(src.ornamentAccentB);
  dst.crystalPrimary.copy(src.crystalPrimary);
  dst.crystalSecondary.copy(src.crystalSecondary);
  dst.crystalEmissive.copy(src.crystalEmissive);
  dst.starCore.copy(src.starCore);
  dst.starHalo.copy(src.starHalo);
  dst.frameGold.copy(src.frameGold);
  dst.floorDeep.copy(src.floorDeep);
  dst.floorPool.copy(src.floorPool);
  dst.floorRipple.copy(src.floorRipple);
  dst.fogColor.copy(src.fogColor);
  dst.ambientColor.copy(src.ambientColor);
  dst.keyLightColor.copy(src.keyLightColor);
  dst.rimLightColor.copy(src.rimLightColor);
}

function lerpThemeColors(dst: SnowGlobeThemeColors, target: SnowGlobeThemeColors, alpha: number): void {
  dst.skyZenith.lerp(target.skyZenith, alpha);
  dst.skyMid.lerp(target.skyMid, alpha);
  dst.skyHorizon.lerp(target.skyHorizon, alpha);
  dst.nebulaCore.lerp(target.nebulaCore, alpha);
  dst.nebulaAccent.lerp(target.nebulaAccent, alpha);
  dst.auroraPrimary.lerp(target.auroraPrimary, alpha);
  dst.auroraSecondary.lerp(target.auroraSecondary, alpha);
  dst.treeCoreGlow.lerp(target.treeCoreGlow, alpha);
  dst.treeTrunk.lerp(target.treeTrunk, alpha);
  dst.particleShadow.lerp(target.particleShadow, alpha);
  dst.particleBase.lerp(target.particleBase, alpha);
  dst.particlePrimary.lerp(target.particlePrimary, alpha);
  dst.particleRibbon.lerp(target.particleRibbon, alpha);
  dst.particleSpark.lerp(target.particleSpark, alpha);
  dst.ribbonGlow.lerp(target.ribbonGlow, alpha);
  dst.ribbonAccent.lerp(target.ribbonAccent, alpha);
  dst.ornamentGold.lerp(target.ornamentGold, alpha);
  dst.ornamentGem.lerp(target.ornamentGem, alpha);
  dst.ornamentAccentA.lerp(target.ornamentAccentA, alpha);
  dst.ornamentAccentB.lerp(target.ornamentAccentB, alpha);
  dst.crystalPrimary.lerp(target.crystalPrimary, alpha);
  dst.crystalSecondary.lerp(target.crystalSecondary, alpha);
  dst.crystalEmissive.lerp(target.crystalEmissive, alpha);
  dst.starCore.lerp(target.starCore, alpha);
  dst.starHalo.lerp(target.starHalo, alpha);
  dst.frameGold.lerp(target.frameGold, alpha);
  dst.floorDeep.lerp(target.floorDeep, alpha);
  dst.floorPool.lerp(target.floorPool, alpha);
  dst.floorRipple.lerp(target.floorRipple, alpha);
  dst.fogColor.lerp(target.fogColor, alpha);
  dst.ambientColor.lerp(target.ambientColor, alpha);
  dst.keyLightColor.lerp(target.keyLightColor, alpha);
  dst.rimLightColor.lerp(target.rimLightColor, alpha);
}

/**
 * 水晶球空间电影主题状态机（零 GC 帧插值 + 中心扩散换色脉冲波 + S10 情书幕柔化通道）。
 */
export class SnowGlobeThemeEngine {
  private readonly targetPresets: Record<SnowGlobeThemeId, SnowGlobeThemeColors>;
  private targetId: SnowGlobeThemeId;

  /** 每帧实时平滑插值后的色彩集，供背景/粒子/微晶/地面 Uniform 直接读取 */
  readonly colors: SnowGlobeThemeColors;
  auroraOpacity: number;
  letterSoften = 0;
  private letterSoftenTarget = 0;

  private readonly filmState: {
    vignette: number;
    warmth: number;
    shadowTint: [number, number, number];
    contrast: number;
  };

  readonly bloomState: {
    threshold: number;
    strength: number;
    radius: number;
  };

  private pulseActive = false;
  private pulseAge = 0;
  private readonly pulseDuration = 1.35;
  private pulseProgress = 0;
  private pulseIntensity = 0;
  private readonly pulseColor = new THREE.Color();

  constructor(initialTheme: SnowGlobeThemeId = 'warmGold') {
    this.targetPresets = {
      warmGold: createThemeColorsFromSpec(SNOW_GLOBE_THEMES.warmGold),
      iceAurora: createThemeColorsFromSpec(SNOW_GLOBE_THEMES.iceAurora),
      noirGold: createThemeColorsFromSpec(SNOW_GLOBE_THEMES.noirGold),
      amethystNebula: createThemeColorsFromSpec(SNOW_GLOBE_THEMES.amethystNebula),
    };
    this.targetId = initialTheme;
    const spec = SNOW_GLOBE_THEMES[initialTheme];
    this.colors = createThemeColorsFromSpec(spec);
    this.auroraOpacity = spec.auroraOpacity;
    this.filmState = {
      vignette: spec.film.vignette,
      warmth: spec.film.warmth,
      shadowTint: [spec.film.shadowTint[0], spec.film.shadowTint[1], spec.film.shadowTint[2]],
      contrast: spec.film.contrast,
    };
    this.bloomState = {
      threshold: spec.bloom.threshold,
      strength: spec.bloom.strength,
      radius: spec.bloom.radius,
    };
    this.pulseColor.set(spec.particleRibbon);
  }

  getThemeId(): SnowGlobeThemeId {
    return this.targetId;
  }

  getSpec(id: SnowGlobeThemeId = this.targetId): SnowGlobeThemeSpec {
    return SNOW_GLOBE_THEMES[id];
  }

  setTheme(id: SnowGlobeThemeId, options?: { immediate?: boolean; pulse?: boolean }): boolean {
    const changed = id !== this.targetId;
    this.targetId = id;
    const spec = SNOW_GLOBE_THEMES[id];

    if (options?.immediate) {
      copyThemeColors(this.colors, this.targetPresets[id]);
      this.auroraOpacity = spec.auroraOpacity;
      this.filmState.vignette = spec.film.vignette;
      this.filmState.warmth = spec.film.warmth;
      this.filmState.shadowTint[0] = spec.film.shadowTint[0];
      this.filmState.shadowTint[1] = spec.film.shadowTint[1];
      this.filmState.shadowTint[2] = spec.film.shadowTint[2];
      this.filmState.contrast = spec.film.contrast;
      this.bloomState.threshold = spec.bloom.threshold;
      this.bloomState.strength = spec.bloom.strength;
      this.bloomState.radius = spec.bloom.radius;
      this.pulseActive = false;
      this.pulseAge = 0;
      this.pulseProgress = 0;
      this.pulseIntensity = 0;
      return changed;
    }

    if (options?.pulse !== false) {
      this.triggerPulse(spec.particleRibbon);
    }
    return changed;
  }

  cycleNext(pulse = true): SnowGlobeThemeId {
    const idx = SNOW_GLOBE_THEME_ORDER.indexOf(this.targetId);
    const nextId = SNOW_GLOBE_THEME_ORDER[(idx + 1) % SNOW_GLOBE_THEME_ORDER.length];
    this.setTheme(nextId, { pulse });
    return nextId;
  }

  triggerPulse(colorHex?: string): void {
    this.pulseActive = true;
    this.pulseAge = 0;
    this.pulseProgress = 0;
    this.pulseIntensity = 1;
    if (colorHex) {
      this.pulseColor.set(colorHex);
    } else {
      this.pulseColor.copy(this.targetPresets[this.targetId].particleRibbon);
    }
  }

  setLetterSoftenTarget(target: number): void {
    this.letterSoftenTarget = THREE.MathUtils.clamp(target, 0, 1);
  }

  update(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.08);
    const colorAlpha = 1 - Math.exp(-safeDt * 3.1);
    const spec = SNOW_GLOBE_THEMES[this.targetId];
    lerpThemeColors(this.colors, this.targetPresets[this.targetId], colorAlpha);

    const softAlpha = 1 - Math.exp(-safeDt * 2.4);
    this.letterSoften = THREE.MathUtils.lerp(this.letterSoften, this.letterSoftenTarget, softAlpha);

    // 情书幕柔化自动压低极光存在感，防干扰文字阅读
    const targetAuroraOpacity = spec.auroraOpacity * (1 - this.letterSoften * 0.56);
    this.auroraOpacity = THREE.MathUtils.lerp(this.auroraOpacity, targetAuroraOpacity, colorAlpha);

    this.filmState.vignette = THREE.MathUtils.lerp(
      this.filmState.vignette,
      spec.film.vignette + this.letterSoften * 0.08,
      colorAlpha
    );
    this.filmState.warmth = THREE.MathUtils.lerp(this.filmState.warmth, spec.film.warmth, colorAlpha);
    this.filmState.shadowTint[0] = THREE.MathUtils.lerp(
      this.filmState.shadowTint[0],
      spec.film.shadowTint[0],
      colorAlpha
    );
    this.filmState.shadowTint[1] = THREE.MathUtils.lerp(
      this.filmState.shadowTint[1],
      spec.film.shadowTint[1],
      colorAlpha
    );
    this.filmState.shadowTint[2] = THREE.MathUtils.lerp(
      this.filmState.shadowTint[2],
      spec.film.shadowTint[2],
      colorAlpha
    );
    this.filmState.contrast = THREE.MathUtils.lerp(this.filmState.contrast, spec.film.contrast, colorAlpha);

    this.bloomState.threshold = THREE.MathUtils.lerp(
      this.bloomState.threshold,
      spec.bloom.threshold + this.letterSoften * 0.08,
      colorAlpha
    );
    this.bloomState.strength = THREE.MathUtils.lerp(
      this.bloomState.strength,
      spec.bloom.strength * (1 - this.letterSoften * 0.32),
      colorAlpha
    );
    this.bloomState.radius = THREE.MathUtils.lerp(this.bloomState.radius, spec.bloom.radius, colorAlpha);

    if (this.pulseActive) {
      this.pulseAge += safeDt;
      const u = Math.min(1, this.pulseAge / this.pulseDuration);
      // 先快后缓的冲击扩散曲线
      this.pulseProgress = 1 - Math.pow(1 - u, 2.4);
      // 前端柔起、后半自然消散
      this.pulseIntensity = Math.sin(u * Math.PI) * (1 - u * 0.35);
      if (u >= 1) {
        this.pulseActive = false;
        this.pulseProgress = 1;
        this.pulseIntensity = 0;
      }
    }
  }

  writeFilmConfig(target: SceneFilmConfig): void {
    target.vignette = this.filmState.vignette;
    target.warmth = this.filmState.warmth;
    if (!target.shadowTint) {
      target.shadowTint = [
        this.filmState.shadowTint[0],
        this.filmState.shadowTint[1],
        this.filmState.shadowTint[2],
      ];
    } else {
      target.shadowTint[0] = this.filmState.shadowTint[0];
      target.shadowTint[1] = this.filmState.shadowTint[1];
      target.shadowTint[2] = this.filmState.shadowTint[2];
    }
    target.contrast = this.filmState.contrast;
  }

  getPulse(): SnowGlobeThemePulse {
    return {
      active: this.pulseActive,
      progress: this.pulseProgress,
      intensity: this.pulseIntensity,
      color: this.pulseColor,
    };
  }
}
