import type { SnowGlobeMode } from '../../types';

/**
 * 粒子分型枚举（写入 GPU BufferAttribute `aKind`）：
 * 0 = 细密丝绒微尘（构筑松枝影调与体量）
 * 1 = 主光流金星点（枝梢、旋臂亮脊、雪花主晶脉）
 * 2 = 丝绸螺旋光带（3 条缠树螺旋光带 / 星河亮带 / 双行星环）
 * 3 = 锐利四角星芒（低频闪烁，轻吻 Bloom 阈值而不糊白）
 * 4 = 柔焦电影 Bokeh / 树底轻盈上升星火
 */
export const PARTICLE_KIND_DUST = 0;
export const PARTICLE_KIND_CORE = 1;
export const PARTICLE_KIND_RIBBON = 2;
export const PARTICLE_KIND_SPARKLE = 3;
export const PARTICLE_KIND_BOKEH = 4;

export interface SnowGlobeParticleAttributes {
  readonly count: number;
  /** 每颗粒子的分型 (0..4) */
  readonly kinds: Float32Array;
  /** 主题色阶映射权重 (0=深暗影尘, 0.35=基调星尘, 0.72=主光流金, 1.0=极光/星芒高光) */
  readonly colorRoles: Float32Array;
  /** 克制标定的基准点径 */
  readonly sizes: Float32Array;
  /** 独立闪烁/漂移随机相位 (0..2π) */
  readonly phases: Float32Array;
  /** 3.2s 破镜升腾出场动画的错峰起飞延迟 (0..0.85) */
  readonly delays: Float32Array;
  /** 出场动画暗镜星池起飞原点 (count * 3) */
  readonly birthPositions: Float32Array;
  /** 各形态下的目标 3D 坐标 */
  readonly layouts: Record<SnowGlobeMode, Float32Array>;
}

/** 确定性伪随机（保证同档位每次刷新树形轮廓优雅稳定，同时分布自然） */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 一次性生成全部 5 种形态的高精度 3D 布局与分型属性。
 * 分配顺序按分型分区段连续排布，既便于树形螺旋光带与星河主脊精准联动，也减少分支发散。
 */
export function buildSnowGlobeLayouts(count: number, initialText: string): SnowGlobeParticleAttributes {
  const rng = createRng(19561224);

  const kinds = new Float32Array(count);
  const colorRoles = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const delays = new Float32Array(count);
  const birthPositions = new Float32Array(count * 3);

  const treePos = new Float32Array(count * 3);
  const galaxyPos = new Float32Array(count * 3);
  const snowflakePos = new Float32Array(count * 3);
  const spherePos = new Float32Array(count * 3);

  // 分区边界（高定深松绿×暖金流沙星瀑体系：28% 高密 4.5 圈主星瀑与树顶金砂过渡 + 7% 锐利星芒灯点 + 3% 克制微缩柔光 + 2.5% 稳重微缩树干 + 33.5% 饱满 16 层冷杉外廓枝簇 + 26% 深松绿厚重内芯）
  const ribbonEnd = Math.floor(count * 0.28);       // 28% 高密流沙星瀑（74% 聚焦 4.5 圈主螺旋 + 树顶汇聚金砂过渡 + 外缘逸散细金砂）
  const sparkleEnd = Math.floor(count * 0.35);      // 7%  极细锐利刀锋星芒与枝梢暖金灯点
  const bokehEnd = Math.floor(count * 0.38);        // 3%  克制微缩树底星火与轻柔微光（绝无大块方斑）
  const trunkEnd = Math.floor(count * 0.405);       // 2.5% 树底中央深暗金棕微缩树干（y ≈ -5.65..-4.75，避免树身悬空）
  const coreEnd = Math.floor(count * 0.74);         // 33.5% 饱满 16 层阶梯冷杉松枝与外廓金梢枝簇
  // 剩余 26% 为浓郁深冷杉松绿树心微尘（构筑真实厚重的墨绿树体底蕴）

  const TREE_BOTTOM_Y = -5.45;
  const TREE_HEIGHT = 11.20; // 顶部约 +5.75，借树顶汇聚金砂自然承托 y=+6.08 的镂空金丝伯利恒顶星
  const TIER_COUNT = 16;
  const GOLDEN_ANGLE = 2.399963229728653;
  const RIBBON_TURNS = 4.50;

  // =========================================================================
  // 1. 圣诞树（深松绿 16 层冷杉 + 璀璨 4.5 圈暖金流沙星瀑 + 微缩树干 + 树顶金砂过渡）& 通用属性
  // =========================================================================
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    phases[i] = rng() * Math.PI * 2;
    let normHForBirth = 0;

    if (i < ribbonEnd) {
      // --- 高密度暖金流沙星瀑粒子流（4% 树顶汇聚金砂过渡 + 74% 紧致 4.5 圈主星瀑 + 15% 柔纱副带 + 7% 纤细反向游丝） ---
      kinds[i] = PARTICLE_KIND_RIBBON;
      const bandRoll = i % 100;

      if (bandRoll < 4) {
        // 树顶与顶星之间的自然汇聚金砂过渡（y ≈ 5.32..6.12），消除顶星“硬插树顶”的割裂感
        const uTop = rng();
        const y = 5.32 + Math.pow(uTop, 0.92) * 0.80;
        const neckR = (1.0 - uTop * 0.76) * 0.34 + 0.035;
        const angle = uTop * Math.PI * 2 * 2.2 + rng() * Math.PI * 2;
        const r = neckR * (0.28 + Math.pow(rng(), 0.75) * 0.82);
        treePos[i3] = Math.cos(angle) * r;
        treePos[i3 + 1] = y + (rng() - 0.5) * 0.06;
        treePos[i3 + 2] = Math.sin(angle) * r;
        colorRoles[i] = 0.78 + rng() * 0.22;
        sizes[i] = 0.56 + Math.pow(rng(), 1.55) * 0.58;
        normHForBirth = Math.min(1, (y - TREE_BOTTOM_Y) / TREE_HEIGHT);
        delays[i] = Math.min(0.96, 0.88 + uTop * 0.08);
      } else {
        const isPrimaryBand = bandRoll < 78;
        const isCounterBand = bandRoll >= 93;
        const phaseOffset = isPrimaryBand ? 0.0 : isCounterBand ? Math.PI * 0.55 : Math.PI;
        const dirSign = isCounterBand ? -1.0 : 1.0;
        const turns = isCounterBand ? 3.2 : RIBBON_TURNS;
        // 高度采样指数 0.73：树冠自下而上丰盈连贯，星瀑盘旋直达树尖
        const t = 1 - Math.pow(rng(), 0.73);
        const angle = dirSign * t * Math.PI * 2 * turns + phaseOffset;
        const baseR = isPrimaryBand ? 5.04 : isCounterBand ? 4.78 : 4.92;
        const topR = isPrimaryBand ? 0.20 : 0.16;
        const coneR = Math.pow(1 - t, 1.02) * (baseR - topR) + topR;

        // 三均匀叠加近似高斯核：核心极度紧密璀璨，外缘 28% 自然向松枝外飞溅逸散细碎金砂
        const gaussV = (rng() + rng() + rng() - 1.5) / 1.5;
        const gaussR = (rng() + rng() - 1.0);
        const isDriftDust = rng() < 0.28;
        const halfW = (isPrimaryBand ? 0.25 : isCounterBand ? 0.11 : 0.19) * (1 - t * 0.72) + 0.028;
        const vSpread = isDriftDust ? gaussV * halfW * 2.55 : gaussV * halfW * 0.92;
        const radialDust = isDriftDust
          ? (0.08 + Math.pow(rng(), 0.88) * 0.52) * (1 - t * 0.48) + gaussR * 0.10
          : gaussR * (0.14 * (1 - t * 0.58) + 0.026);
        const yWave = Math.sin(angle * 2.0 + phaseOffset) * 0.048 * (1 - t * 0.60);

        const finalR = Math.max(0.11, coneR + radialDust);
        treePos[i3] = Math.cos(angle) * finalR;
        treePos[i3 + 1] = TREE_BOTTOM_Y + t * TREE_HEIGHT + vSpread + yWave;
        treePos[i3 + 2] = Math.sin(angle) * finalR;

        colorRoles[i] = isPrimaryBand
          ? (isDriftDust ? 0.54 + rng() * 0.34 : 0.76 + rng() * 0.24)
          : isCounterBand
            ? 0.60 + rng() * 0.32
            : 0.48 + rng() * 0.36;
        const baseSilkSize = isPrimaryBand ? 0.72 : isCounterBand ? 0.60 : 0.64;
        sizes[i] = (baseSilkSize + Math.pow(rng(), 1.55) * 0.70) * (isDriftDust ? 0.78 : 1.0);
        normHForBirth = t;
        delays[i] = Math.min(0.94, t * 0.90 + (rng() - 0.5) * 0.03);
      }
    } else if (i < sparkleEnd) {
      // --- 7% 极细锐利星芒与暖金灯点（紧贴 4.5 圈星瀑与 16 层松枝梢头，严格控尺绝无方形大光斑） ---
      kinds[i] = PARTICLE_KIND_SPARKLE;
      const onSpiralEdge = rng() < 0.46;
      if (onSpiralEdge) {
        const isMain = rng() < 0.76;
        const phaseOffset = isMain ? 0.0 : Math.PI;
        const t = 1 - Math.pow(rng(), 0.73);
        const angle = t * Math.PI * 2 * RIBBON_TURNS + phaseOffset + (rng() - 0.5) * 0.20;
        const coneR = Math.pow(1 - t, 1.02) * 5.06 + 0.20;
        const r = coneR + (rng() - 0.32) * 0.34;
        treePos[i3] = Math.cos(angle) * r;
        treePos[i3 + 1] = TREE_BOTTOM_Y + t * TREE_HEIGHT + (rng() - 0.5) * 0.40 * (1 - t * 0.62);
        treePos[i3 + 2] = Math.sin(angle) * r;
        colorRoles[i] = isMain ? 0.78 + rng() * 0.22 : 0.52 + rng() * 0.34;
        sizes[i] = 1.15 + Math.pow(rng(), 1.65) * 1.12;
        normHForBirth = t;
        delays[i] = Math.min(0.95, t * 0.90 + 0.02 + rng() * 0.03);
      } else {
        // 16 层松枝梢头璀璨暖金小灯点（高度采样指数 0.73）
        const areaTier = 1 - Math.pow(rng(), 0.73);
        const tierIdx = Math.min(TIER_COUNT - 1, Math.floor(areaTier * TIER_COUNT));
        const tierFrac = tierIdx / (TIER_COUNT - 1);
        const t = Math.min(0.985, Math.max(0.015, tierFrac + (rng() - 0.5) * 0.042));
        const branches = Math.max(6, Math.round(16 - tierFrac * 9.5));
        const bIdx = Math.floor(rng() * branches);
        const angle = (bIdx / branches) * Math.PI * 2 + tierIdx * GOLDEN_ANGLE + (rng() - 0.5) * 0.22;
        const maxR = Math.pow(1 - t, 1.04) * 4.90 + 0.16;
        const r = maxR * (0.78 + rng() * 0.25);
        const droop = -Math.pow(r / Math.max(0.4, maxR), 1.68) * (0.64 * (1 - tierFrac * 0.50));
        const tipLift = Math.pow(Math.max(0, r / Math.max(0.4, maxR) - 0.80), 2.0) * 0.92;

        treePos[i3] = Math.cos(angle) * r;
        treePos[i3 + 1] = TREE_BOTTOM_Y + t * TREE_HEIGHT + droop + tipLift + (rng() - 0.5) * 0.14;
        treePos[i3 + 2] = Math.sin(angle) * r;

        colorRoles[i] = rng() < 0.25 ? 0.52 + rng() * 0.26 : 0.78 + rng() * 0.22;
        sizes[i] = 1.12 + Math.pow(rng(), 1.65) * 1.08;
        normHForBirth = t;
        delays[i] = Math.min(0.95, t * 0.90 + 0.03 + rng() * 0.03);
      }
    } else if (i < bokehEnd) {
      // --- 克制微缩柔光 & 树基星尘池升腾暖金星火（缩小树内尺寸，彻底杜绝发大发方光斑） ---
      kinds[i] = PARTICLE_KIND_BOKEH;
      const roll = rng();
      if (roll < 0.54) {
        const r = 0.65 + Math.pow(rng(), 0.74) * 4.8;
        const angle = rng() * Math.PI * 2;
        treePos[i3] = Math.cos(angle) * r;
        treePos[i3 + 1] = TREE_BOTTOM_Y - 0.22 + Math.pow(rng(), 1.75) * 1.65;
        treePos[i3 + 2] = Math.sin(angle) * r;
        colorRoles[i] = 0.54 + rng() * 0.42;
        sizes[i] = 0.78 + rng() * 0.56;
        normHForBirth = 0.04 + rng() * 0.10;
        delays[i] = rng() * 0.16;
      } else {
        const t = 1 - Math.pow(rng(), 0.73);
        const coneR = Math.pow(1 - t, 1.03) * 4.45 + 0.22;
        const r = coneR * (0.28 + rng() * 0.68);
        const angle = rng() * Math.PI * 2;
        treePos[i3] = Math.cos(angle) * r;
        treePos[i3 + 1] = TREE_BOTTOM_Y + t * (TREE_HEIGHT - 0.35) + (rng() - 0.5) * 0.30;
        treePos[i3 + 2] = Math.sin(angle) * r;
        colorRoles[i] = 0.36 + rng() * 0.52;
        sizes[i] = 0.70 + rng() * 0.48;
        normHForBirth = t;
        delays[i] = Math.min(0.94, t * 0.88 + rng() * 0.05);
      }
    } else if (i < trunkEnd) {
      // --- 树底中央微缩树干轮廓（y ≈ -5.65..-4.75，深暗金棕粒子稳重扎根星尘池，避免树身悬空） ---
      kinds[i] = PARTICLE_KIND_DUST;
      const uH = rng();
      const y = -5.65 + uH * 0.92;
      // 底部微微喇叭根部展开（0.62 -> 0.38），叠加微妙树皮纵向起伏
      const baseTrunkR = 0.62 - uH * 0.24;
      const angle = rng() * Math.PI * 2;
      const barkRib = 1.0 + 0.08 * Math.sin(angle * 7.0 + uH * 4.0);
      const radialFill = rng() < 0.76 ? (0.72 + rng() * 0.30) : Math.sqrt(rng()) * 0.72;
      const r = baseTrunkR * barkRib * radialFill;

      treePos[i3] = Math.cos(angle) * r;
      treePos[i3 + 1] = y;
      treePos[i3 + 2] = Math.sin(angle) * r;
      // 负值 colorRole 仅在 tree 形态下触发主题动态树干色（uColTrunk），其余 4 形态无缝还原为 abs(role)
      colorRoles[i] = -(0.32 + radialFill * 0.50 + rng() * 0.18);
      sizes[i] = 0.74 + Math.pow(rng(), 1.35) * 0.56;
      normHForBirth = 0.02 + uH * 0.05;
      delays[i] = uH * 0.08 + rng() * 0.03;
    } else {
      // --- 16 层饱满阶梯冷杉松冠（高度采样指数 0.73~0.74，浓郁深冷杉松绿底色 × 外廓枝梢暖金高光） ---
      const isCore = i < coreEnd;
      kinds[i] = isCore ? PARTICLE_KIND_CORE : PARTICLE_KIND_DUST;

      const rawTier = 1 - Math.pow(rng(), isCore ? 0.73 : 0.74);
      const tierIdx = Math.min(TIER_COUNT - 1, Math.floor(rawTier * TIER_COUNT));
      const tierFrac = tierIdx / (TIER_COUNT - 1);
      const tierCenterY = TREE_BOTTOM_Y + tierFrac * TREE_HEIGHT;

      const branches = Math.max(6, Math.round(17 - tierFrac * 10.0));
      const bIdx = Math.floor(rng() * branches);
      const branchAngle = (bIdx / branches) * Math.PI * 2 + tierIdx * GOLDEN_ANGLE;

      // 增强外廓枝簇密度，内芯丰盈填充厚重墨绿体量
      const u = isCore
        ? 0.42 + Math.pow(rng(), 0.62) * 0.58
        : Math.pow(rng(), 0.56) * 0.90;

      // 阶梯冷杉层叠下垂与自然枝裙起伏
      const tierRuffle = 1.0 + 0.062 * Math.sin(branchAngle * 3.0 + tierIdx * 1.3);
      const tierMaxR = (Math.pow(1 - tierFrac, 1.04) * 4.92 + 0.16) * tierRuffle;
      const r = u * tierMaxR;

      // 主枝两侧鱼骨状分叉小枝展宽，构筑浓密冷杉针簇
      const subTwig = (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 0.82);
      const lateralSpread = (0.18 + u * 0.58) * (1 - tierFrac * 0.40);
      const sideOffset = subTwig * lateralSpread;
      const droop = -Math.pow(u, 1.65) * (0.78 * (1 - tierFrac * 0.46));
      const tipLift = Math.pow(Math.max(0, u - 0.78), 2.0) * 1.22;
      const verticalFluff = (rng() - 0.5) * (0.30 + (1 - tierFrac) * 0.28) * (1 - u * 0.26);

      const cosA = Math.cos(branchAngle);
      const sinA = Math.sin(branchAngle);
      const px = cosA * r - sinA * sideOffset;
      const py = tierCenterY + droop + tipLift + verticalFluff;
      const pz = sinA * r + cosA * sideOffset;

      treePos[i3] = px;
      treePos[i3 + 1] = py;
      treePos[i3 + 2] = pz;

      const normH = Math.max(0, Math.min(1, (py - TREE_BOTTOM_Y) / TREE_HEIGHT));
      normHForBirth = normH;
      const ptAng = Math.atan2(pz, px);
      const spiralPhase = normH * Math.PI * 2 * RIBBON_TURNS;
      const nearRibbon = 0.5 + 0.5 * Math.cos(ptAng - spiralPhase);

      if (isCore) {
        // 中内段松枝守住厚重深冷杉松绿（0.16..0.48），外缘枝梢与近星瀑处跃升香槟暖金（0.56..0.95）
        const isGoldTip = u > 0.76 || (u > 0.60 && nearRibbon > 0.74 && rng() < 0.58);
        colorRoles[i] = isGoldTip
          ? Math.min(0.96, 0.60 + (u - 0.60) * 0.78 + nearRibbon * 0.14 + rng() * 0.08)
          : Math.min(0.49, 0.15 + u * 0.36 + nearRibbon * 0.06 + rng() * 0.05);
        sizes[i] = isGoldTip
          ? 0.74 + Math.pow(rng(), 1.45) * 0.78
          : 0.70 + Math.pow(rng(), 1.50) * 0.70;
      } else {
        // 浓郁深冷杉松绿内芯微尘（0.02..0.38）：撑起真实厚重墨绿底蕴与深邃明暗反差
        colorRoles[i] = Math.min(0.38, 0.02 + u * 0.26 + nearRibbon * 0.06 + rng() * 0.05);
        sizes[i] = 0.68 + Math.pow(rng(), 1.40) * 0.62;
      }

      delays[i] = Math.min(0.94, normH * 0.88 + (1 - u) * 0.04 + rng() * 0.03);
    }

    // 出场蓄能原点：贴合中心星光能量柱与星湖奇点，随彗星掠过该高度时由内向外烟花式炸裂绽放！
    const birthTheta = normHForBirth * Math.PI * 2 * RIBBON_TURNS + phases[i] * 0.45;
    const birthR = 0.18 + Math.pow(rng(), 0.9) * (1.25 + (1 - normHForBirth) * 2.4);
    birthPositions[i3] = Math.cos(birthTheta) * birthR;
    birthPositions[i3 + 1] = TREE_BOTTOM_Y - 0.35 + normHForBirth * TREE_HEIGHT * 0.22;
    birthPositions[i3 + 2] = Math.sin(birthTheta) * birthR;
  }

  // =========================================================================
  // 2. 三旋臂纵深倾斜星河（Galaxy）
  // =========================================================================
  const tiltRad = 0.32; // 约 18.3° 电影级星河俯仰角
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const kind = kinds[i];

    let gx = 0;
    let gy = 0;
    let gz = 0;

    if (kind === PARTICLE_KIND_RIBBON) {
      // 3 条旋臂最璀璨的高密对数主脊
      const arm = i % 3;
      const dist = 0.45 + Math.pow(rng(), 0.78) * 11.4;
      const spin = dist * 0.54 + (arm * Math.PI * 2) / 3;
      const spread = (rng() - 0.5) * (0.28 + dist * 0.055);
      gx = Math.cos(spin) * dist + Math.cos(spin + Math.PI * 0.5) * spread;
      gz = Math.sin(spin) * dist + Math.sin(spin + Math.PI * 0.5) * spread;
      gy = (rng() - 0.5) * (0.35 + Math.exp(-dist * 0.35) * 1.15);
    } else if (kind === PARTICLE_KIND_BOKEH) {
      // 深空外围柔焦星云光斑
      const dist = 3.2 + Math.pow(rng(), 0.65) * 12.2;
      const angle = rng() * Math.PI * 2;
      gx = Math.cos(angle) * dist;
      gz = Math.sin(angle) * dist;
      gy = (rng() - 0.5) * 4.8;
    } else {
      // 银心亮核 + 3 主旋臂星尘盘
      const isBulge = rng() < 0.16;
      if (isBulge) {
        const r = Math.pow(rng(), 1.45) * 2.55;
        const theta = rng() * Math.PI * 2;
        const phi = Math.acos(2 * rng() - 1);
        gx = r * Math.sin(phi) * Math.cos(theta);
        gy = r * Math.cos(phi) * 0.56;
        gz = r * Math.sin(phi) * Math.sin(theta);
      } else {
        const arm = Math.floor(rng() * 3);
        const dist = 0.8 + Math.pow(rng(), 0.72) * 12.6;
        const spin = dist * 0.54 + (arm * Math.PI * 2) / 3;
        const angleScatter = (rng() - 0.5) * (0.42 + dist * 0.048);
        const radialScatter = (rng() - 0.5) * (0.55 + dist * 0.08);
        const rFinal = Math.max(0.3, dist + radialScatter);
        const aFinal = spin + angleScatter;
        gx = Math.cos(aFinal) * rFinal;
        gz = Math.sin(aFinal) * rFinal;
        const diskThick = Math.exp(-dist * 0.24) * 1.65 + 0.34;
        gy = (rng() - 0.5) * diskThick;
      }
    }

    // 绕 X 轴微倾，展现震撼的 3D 纵深星河透视
    galaxyPos[i3] = gx;
    galaxyPos[i3 + 1] = gy * cosTilt - gz * sinTilt + 0.25;
    galaxyPos[i3 + 2] = gy * sinTilt + gz * cosTilt;
  }

  // =========================================================================
  // 3. 高精 6 重分形树枝冰晶雪花（Snowflake · 带双面立体晶棱厚度）
  // =========================================================================
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const kind = kinds[i];
    const armIdx = i % 6;
    const armAngle = (armIdx / 6) * Math.PI * 2 + Math.PI / 6;
    const cosArm = Math.cos(armAngle);
    const sinArm = Math.sin(armAngle);

    let sx = 0;
    let sy = 0;
    let sz = 0;

    if (kind === PARTICLE_KIND_RIBBON) {
      // 内外双层精致六边形星环晶脉
      const isInnerHex = rng() < 0.45;
      const hexR = isInnerHex ? 2.15 : 4.35;
      const edgeT = rng();
      const a0 = armAngle;
      const a1 = a0 + Math.PI / 3;
      const x0 = Math.cos(a0) * hexR;
      const y0 = Math.sin(a0) * hexR;
      const x1 = Math.cos(a1) * hexR;
      const y1 = Math.sin(a1) * hexR;
      sx = x0 + (x1 - x0) * edgeT + (rng() - 0.5) * 0.09;
      sy = y0 + (y1 - y0) * edgeT + (rng() - 0.5) * 0.09;
      // 六边顶点微凸起，体现宝石晶棱起伏
      sz = (1.0 - Math.abs(edgeT - 0.5) * 1.6) * (isInnerHex ? 0.34 : 0.2) * (rng() < 0.5 ? 1 : -1) + (rng() - 0.5) * 0.1;
    } else if (kind === PARTICLE_KIND_BOKEH) {
      // 雪花四周轻盈漂浮的冰雾星尘
      const r = 1.2 + Math.pow(rng(), 0.72) * 7.8;
      const a = rng() * Math.PI * 2;
      sx = Math.cos(a) * r;
      sy = Math.sin(a) * r;
      sz = (rng() - 0.5) * 2.8;
    } else {
      // 主轴 + 3 级 ±60° 树枝分形副枝 + 中心六芒冰晶心
      const branchRoll = rng();
      if (branchRoll < 0.34) {
        // 主晶轴（中间粗、尖端锐利收细，带立体菱脊）
        const d = Math.pow(rng(), 0.85) * 6.55;
        const width = (1 - d / 7.2) * 0.24 + 0.04;
        const off = (rng() - 0.5) * width;
        sx = cosArm * d - sinArm * off;
        sy = sinArm * d + cosArm * off;
        const ridge = Math.max(0, 1 - Math.abs(off) / width) * (1 - d / 7.5) * 0.42;
        sz = (rng() < 0.5 ? 1 : -1) * ridge + (rng() - 0.5) * 0.08;
      } else if (branchRoll < 0.88) {
        // 3 级对称树枝分叉（位于主轴 2.0 / 3.7 / 5.15 处）
        const level = branchRoll < 0.52 ? 0 : branchRoll < 0.74 ? 1 : 2;
        const baseD = level === 0 ? 2.05 : level === 1 ? 3.72 : 5.12;
        const maxSubLen = level === 0 ? 2.35 : level === 1 ? 1.95 : 1.05;
        const side = rng() < 0.5 ? 1 : -1;
        const subAngle = armAngle + (side * Math.PI) / 3;
        const subD = Math.pow(rng(), 0.88) * maxSubLen;

        // 2 级小分叉（在第一、二级副枝上再生出微型侧晶）
        if (level < 2 && subD > 0.65 && rng() < 0.28) {
          const microSide = rng() < 0.5 ? 1 : -1;
          const microAngle = subAngle + (microSide * Math.PI) / 3;
          const microD = rng() * 0.58;
          sx = cosArm * baseD + Math.cos(subAngle) * subD + Math.cos(microAngle) * microD;
          sy = sinArm * baseD + Math.sin(subAngle) * subD + Math.sin(microAngle) * microD;
        } else {
          const w = (1 - subD / (maxSubLen + 0.3)) * 0.14;
          const off = (rng() - 0.5) * w;
          sx = cosArm * baseD + Math.cos(subAngle) * subD - Math.sin(subAngle) * off;
          sy = sinArm * baseD + Math.sin(subAngle) * subD + Math.cos(subAngle) * off;
        }
        sz = (rng() - 0.5) * (0.28 - level * 0.06);
      } else {
        // 中心精雕六芒晶核
        const r = Math.pow(rng(), 0.72) * 1.48;
        const a = rng() * Math.PI * 2;
        sx = Math.cos(a) * r;
        sy = Math.sin(a) * r;
        sz = (1 - r / 1.55) * 0.58 * (rng() < 0.5 ? 1 : -1) + (rng() - 0.5) * 0.1;
      }
    }

    snowflakePos[i3] = sx;
    snowflakePos[i3 + 1] = sy + 0.15;
    snowflakePos[i3 + 2] = sz;
  }

  // =========================================================================
  // 4. 双交叉倾斜环呼吸星云球（Sphere）
  // =========================================================================
  const ringTilt1 = 0.42;  // +24°
  const ringTilt2 = -0.54; // -31°
  const c1 = Math.cos(ringTilt1);
  const s1 = Math.sin(ringTilt1);
  const c2 = Math.cos(ringTilt2);
  const s2 = Math.sin(ringTilt2);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const kind = kinds[i];

    if (kind === PARTICLE_KIND_RIBBON || (kind === PARTICLE_KIND_SPARKLE && i % 2 === 0)) {
      // 双交错流光行星环
      const isRingA = i % 2 === 0;
      const r = isRingA ? 5.65 + (rng() - 0.5) * 1.35 : 6.85 + (rng() - 0.5) * 1.15;
      const a = rng() * Math.PI * 2;
      const rx = Math.cos(a) * r;
      const ry = (rng() - 0.5) * 0.24;
      const rz = Math.sin(a) * r;

      if (isRingA) {
        spherePos[i3] = rx;
        spherePos[i3 + 1] = ry * c1 - rz * s1;
        spherePos[i3 + 2] = ry * s1 + rz * c1;
      } else {
        // 第二环绕 Z+X 双轴交错，极具电影感
        const y1 = ry * c2 - rz * s2;
        const z1 = ry * s2 + rz * c2;
        spherePos[i3] = rx * 0.92 - y1 * 0.39;
        spherePos[i3 + 1] = rx * 0.39 + y1 * 0.92;
        spherePos[i3 + 2] = z1;
      }
    } else if (kind === PARTICLE_KIND_BOKEH) {
      // 星球外围柔和光晕星云
      const r = 4.6 + rng() * 4.2;
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      spherePos[i3] = r * Math.sin(phi) * Math.cos(theta);
      spherePos[i3 + 1] = r * Math.cos(phi);
      spherePos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    } else {
      // 多壳层斐波那契星云球（内壳温润致密、外壳清透丝纹）
      const shellRoll = rng();
      const baseR = shellRoll < 0.26 ? 2.25 + rng() * 0.75 : 3.95 + (rng() - 0.5) * 0.42;
      const yNorm = 1 - ((i + 0.5) / count) * 2;
      const radAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = i * GOLDEN_ANGLE + Math.sin(yNorm * 6.0) * 0.14;

      spherePos[i3] = Math.cos(theta) * radAtY * baseR;
      spherePos[i3 + 1] = yNorm * baseR;
      spherePos[i3 + 2] = Math.sin(theta) * radAtY * baseR;
    }
  }

  // =========================================================================
  // 4b. 确定性 Fisher-Yates 全属性同步洗牌：
  // 防止中/低画质 setDrawRange(0, 24000 / 12000) 截断排在数组后段的 CORE/DUST 树冠主体，
  // 确保任意画质档位下星瀑、星芒、树干、松枝主冠与内芯严格保持完整比例。
  // =========================================================================
  const shuffleRng = createRng(19560815);
  const swapVec3 = (arr: Float32Array, a3: number, b3: number): void => {
    let t = arr[a3]; arr[a3] = arr[b3]; arr[b3] = t;
    t = arr[a3 + 1]; arr[a3 + 1] = arr[b3 + 1]; arr[b3 + 1] = t;
    t = arr[a3 + 2]; arr[a3 + 2] = arr[b3 + 2]; arr[b3 + 2] = t;
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(shuffleRng() * (i + 1));
    if (i === j) continue;
    const i3 = i * 3;
    const j3 = j * 3;
    swapVec3(treePos, i3, j3);
    swapVec3(galaxyPos, i3, j3);
    swapVec3(snowflakePos, i3, j3);
    swapVec3(spherePos, i3, j3);
    swapVec3(birthPositions, i3, j3);

    let tmp = kinds[i]; kinds[i] = kinds[j]; kinds[j] = tmp;
    tmp = colorRoles[i]; colorRoles[i] = colorRoles[j]; colorRoles[j] = tmp;
    tmp = sizes[i]; sizes[i] = sizes[j]; sizes[j] = tmp;
    tmp = phases[i]; phases[i] = phases[j]; phases[j] = tmp;
    tmp = delays[i]; delays[i] = delays[j]; delays[j] = tmp;
  }

  // =========================================================================
  // 5. 1024px 高清衬线双层立体粒子字（Text）
  // =========================================================================
  const textPos = new Float32Array(count * 3);
  populateTextLayout(textPos, kinds, count, initialText);

  return {
    count,
    kinds,
    colorRoles,
    sizes,
    phases,
    delays,
    birthPositions,
    layouts: {
      tree: treePos,
      galaxy: galaxyPos,
      snowflake: snowflakePos,
      sphere: spherePos,
      text: textPos,
    },
  };
}

/**
 * 1024 × 320 高清衬线立体粒子字采样：
 * - 优先识别边缘像素（轮廓丝带层，分配给 Ribbon / Sparkle，让字形极度锐利优雅）
 * - 内部实心像素分配给 Core / Dust，赋予微妙立体浮雕厚度与轻微曲面弧度
 * - 柔焦 Bokeh 粒子在文字外围织成星尘光晕背景，避免文字死板孤立
 */
export function populateTextLayout(
  out: Float32Array,
  kinds: Float32Array,
  count: number,
  rawText: string
): void {
  const clean = (rawText || 'NOEL 1956').trim().slice(0, 22) || 'NOEL 1956';
  const rng = createRng(
    clean.split('').reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 17), 1956)
  );

  const W = 1024;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const interiorPts: Array<[number, number]> = [];
  const edgePts: Array<[number, number]> = [];

  if (ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 自适应字号：确保 1~22 字符都能稳妥撑满黄金画幅且绝不裁切
    const hasCjk = /[\u4e00-\u9fff]/.test(clean);
    let fontSize = hasCjk ? 156 : 168;
    const fontFamily = hasCjk
      ? '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif'
      : '"Cormorant Garamond", "Playfair Display", Georgia, serif';

    while (fontSize > 52) {
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
      const metrics = ctx.measureText(clean);
      if (metrics.width <= W * 0.88) break;
      fontSize -= 6;
    }

    ctx.fillText(clean, W / 2, H / 2 + 4);
    const img = ctx.getImageData(0, 0, W, H).data;

    // 高精步长 2px 采样，区分描边边缘与内部填充
    const step = 2;
    const alphaAt = (x: number, y: number): number => {
      if (x < 0 || x >= W || y < 0 || y >= H) return 0;
      return img[(y * W + x) * 4 + 3];
    };

    for (let y = 2; y < H - 2; y += step) {
      for (let x = 2; x < W - 2; x += step) {
        const a = alphaAt(x, y);
        if (a < 105) continue;

        const isEdge =
          alphaAt(x - step, y) < 85 ||
          alphaAt(x + step, y) < 85 ||
          alphaAt(x, y - step) < 85 ||
          alphaAt(x, y + step) < 85;

        const wx = ((x / W) - 0.5) * 16.4;
        const wy = (0.5 - (y / H)) * 5.2 + 0.35;
        if (isEdge) {
          edgePts.push([wx, wy]);
        } else {
          interiorPts.push([wx, wy]);
        }
      }
    }
  }

  const allPts = interiorPts.length > 0 ? interiorPts : edgePts;
  const hasPts = allPts.length > 0;
  const hasEdge = edgePts.length > 0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const kind = kinds[i];

    if (!hasPts || kind === PARTICLE_KIND_BOKEH) {
      // 柔和的椭圆形文字背景星尘光环
      const a = rng() * Math.PI * 2;
      const rx = 5.5 + rng() * 5.6;
      const ry = 2.0 + rng() * 2.8;
      out[i3] = Math.cos(a) * rx;
      out[i3 + 1] = Math.sin(a) * ry + 0.35;
      out[i3 + 2] = -1.6 + (rng() - 0.5) * 3.4;
      continue;
    }

    // 丝绸光带与星芒粒子精准勾勒衬线字边缘，主体粒子充盈笔画内部
    const useEdge = (kind === PARTICLE_KIND_RIBBON || kind === PARTICLE_KIND_SPARKLE) && hasEdge;
    const pool = useEdge ? edgePts : allPts;
    const p = pool[Math.floor(rng() * pool.length)];

    // 轻微向观众怀抱弯折的电影银幕弧度，让长文字两端更具立体呼吸感
    const curveZ = -Math.pow(p[0] * 0.085, 2.0) * 1.15;
    const jitterXY = useEdge ? 0.025 : 0.055;
    const thicknessZ = useEdge ? 0.12 : 0.38;

    out[i3] = p[0] + (rng() - 0.5) * jitterXY;
    out[i3 + 1] = p[1] + (rng() - 0.5) * jitterXY;
    out[i3 + 2] = curveZ + (rng() - 0.5) * thicknessZ + (useEdge ? 0.14 : 0);
  }
}
