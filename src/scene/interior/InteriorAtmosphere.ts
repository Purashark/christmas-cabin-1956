export type TreeLightPaletteId =
  | 'classic-gold'
  | 'retro-c9'
  | 'nordic-frost'
  | 'hearth-ruby'
  | 'velvet-pine-gold'
  | 'amber-candle';

export type TreeLightPatternId =
  | 'breathe'
  | 'steady'
  | 'twinkle'
  | 'candle-flicker'
  | 'warm-swell';

export type IndoorDustMode = 'off' | 'gold-dust' | 'indoor-snow';

export type AuroraPaletteId = 'emerald' | 'rose' | 'gold' | 'sapphire';

export interface InteriorAtmosphereConfig {
  treePalette: TreeLightPaletteId;
  treePattern: TreeLightPatternId;
  treeBrightness: number; // 0.35 ~ 1.65 (default 1.0)
  starGlow: number; // 0.20 ~ 1.80 (default 1.0)
  indoorDustMode: IndoorDustMode;
  auroraPalette: AuroraPaletteId;
  /** null 表示跟随窗景阶段自动显隐；0..1.25 表示手动覆写窗外极光强度 */
  auroraOverride: number | null;
}

export const DEFAULT_INTERIOR_ATMOSPHERE: InteriorAtmosphereConfig = {
  treePalette: 'classic-gold',
  treePattern: 'breathe',
  treeBrightness: 1.0,
  starGlow: 1.0,
  indoorDustMode: 'off',
  auroraPalette: 'emerald',
  auroraOverride: null,
};

export interface TreePaletteMeta {
  id: TreeLightPaletteId;
  name: string;
  subtitle: string;
  colors: string[];
  fillTint: string;
  swatches: [string, string, string];
}

export const TREE_LIGHT_PALETTES: TreePaletteMeta[] = [
  {
    id: 'classic-gold',
    name: '经典暖金',
    subtitle: '1956 暖钨丝原色',
    colors: ['#ffe8b4', '#ffd685', '#fff3d4', '#ffc766', '#ffe09c'],
    fillTint: '#ffbd69',
    swatches: ['#fff3d4', '#ffd685', '#ffc766'],
  },
  {
    id: 'retro-c9',
    name: '复古彩灯',
    subtitle: '50年代玻璃 C9 彩泡',
    colors: ['#ff5e4d', '#ffc154', '#46cf85', '#4da3ff', '#ffe8b8'],
    fillTint: '#ffbe7a',
    swatches: ['#ff5e4d', '#ffc154', '#46cf85'],
  },
  {
    id: 'nordic-frost',
    name: '冰霜星银',
    subtitle: '月白冰蓝香槟金',
    colors: ['#eef6ff', '#9dd4ff', '#ffe9c2', '#cbbaff', '#d8ecff'],
    fillTint: '#b8d7f5',
    swatches: ['#eef6ff', '#9dd4ff', '#ffe9c2'],
  },
  {
    id: 'hearth-ruby',
    name: '壁炉红金',
    subtitle: '酒红宝石 × 琥珀金',
    colors: ['#ff4b5c', '#ffc15e', '#ffe6b3', '#ff8766', '#ffd27a'],
    fillTint: '#ff9d66',
    swatches: ['#ff4b5c', '#ff8766', '#ffe6b3'],
  },
  {
    id: 'velvet-pine-gold',
    name: '丝绒松金',
    subtitle: '复古冷杉绿 × 暖香槟金',
    colors: ['#4e8c68', '#e8c47a', '#f5e6c8', '#6da17e', '#dcc089'],
    fillTint: '#c9b784',
    swatches: ['#4e8c68', '#e8c47a', '#f5e6c8'],
  },
  {
    id: 'amber-candle',
    name: '琥珀烛影',
    subtitle: '深蜜琥珀 × 暖橘烛光',
    colors: ['#d97a2b', '#f2a84b', '#f7e2b8', '#e5923c', '#f0c47a'],
    fillTint: '#e09a52',
    swatches: ['#d97a2b', '#f2a84b', '#f7e2b8'],
  },
];

export interface TreePatternMeta {
  id: TreeLightPatternId;
  index: number;
  name: string;
}

export const TREE_LIGHT_PATTERNS: TreePatternMeta[] = [
  { id: 'breathe', index: 0, name: '温柔呼吸' },
  { id: 'steady', index: 1, name: '静谧常亮' },
  { id: 'twinkle', index: 2, name: '繁星闪烁' },
  { id: 'candle-flicker', index: 3, name: '烛火摇曳' },
  { id: 'warm-swell', index: 4, name: '暖澜轻拂' },
];

export interface AuroraPaletteMeta {
  id: AuroraPaletteId;
  name: string;
  col1: [number, number, number];
  col2: [number, number, number];
  col3: [number, number, number];
  moonTint: string;
  swatch: string;
}

export const AURORA_PALETTES: AuroraPaletteMeta[] = [
  {
    id: 'emerald',
    name: '翡翠极光',
    col1: [0.14, 0.88, 0.66],
    col2: [0.20, 0.62, 0.96],
    col3: [0.56, 0.34, 0.94],
    moonTint: '#2ce0c8',
    swatch: 'linear-gradient(135deg, #24e0a8, #339ef5, #8f57f0)',
  },
  {
    id: 'rose',
    name: '玫瑰极光',
    col1: [0.95, 0.36, 0.58],
    col2: [0.98, 0.64, 0.38],
    col3: [0.64, 0.32, 0.90],
    moonTint: '#e8789a',
    swatch: 'linear-gradient(135deg, #f25c94, #faa361, #a352e6)',
  },
  {
    id: 'gold',
    name: '圣夜金晖',
    col1: [0.98, 0.78, 0.38],
    col2: [0.94, 0.56, 0.28],
    col3: [0.96, 0.90, 0.68],
    moonTint: '#f2c26b',
    swatch: 'linear-gradient(135deg, #fac761, #f08f47, #f5e6ad)',
  },
  {
    id: 'sapphire',
    name: '深蓝极夜',
    col1: [0.22, 0.56, 0.98],
    col2: [0.34, 0.84, 0.98],
    col3: [0.48, 0.36, 0.96],
    moonTint: '#59a6ff',
    swatch: 'linear-gradient(135deg, #388ffa, #57d6fa, #7a5cf5)',
  },
];

export interface AtmosphereScenePreset {
  id: string;
  name: string;
  desc: string;
  candleMode: boolean;
  config: InteriorAtmosphereConfig;
}

export const ATMOSPHERE_SCENE_PRESETS: AtmosphereScenePreset[] = [
  {
    id: 'classic-1956',
    name: '1956 暖金原味',
    desc: '经典暖钨丝树灯 · 柔和壁炉暖光',
    candleMode: false,
    config: { ...DEFAULT_INTERIOR_ATMOSPHERE },
  },
  {
    id: 'retro-eve',
    name: '怀旧彩灯之夜',
    desc: '复古 C9 彩泡烛影摇曳 · 暖金微尘轻扬',
    candleMode: false,
    config: {
      treePalette: 'retro-c9',
      treePattern: 'candle-flicker',
      treeBrightness: 1.05,
      starGlow: 1.1,
      indoorDustMode: 'gold-dust',
      auroraPalette: 'gold',
      auroraOverride: null,
    },
  },
  {
    id: 'velvet-pine-eve',
    name: '松金烛影雪夜',
    desc: '丝绒松金暖澜轻拂 · 室内飘雪 · 翡翠极光',
    candleMode: true,
    config: {
      treePalette: 'velvet-pine-gold',
      treePattern: 'warm-swell',
      treeBrightness: 1.02,
      starGlow: 1.1,
      indoorDustMode: 'indoor-snow',
      auroraPalette: 'emerald',
      auroraOverride: 1.0,
    },
  },
  {
    id: 'quiet-study',
    name: '静谧雪夜书房',
    desc: '冰霜星银常亮 · 玫瑰极光 · 暗调炉火',
    candleMode: true,
    config: {
      treePalette: 'nordic-frost',
      treePattern: 'steady',
      treeBrightness: 0.95,
      starGlow: 0.9,
      indoorDustMode: 'gold-dust',
      auroraPalette: 'rose',
      auroraOverride: 0.85,
    },
  },
];

export function getTreePaletteMeta(id: TreeLightPaletteId): TreePaletteMeta {
  return TREE_LIGHT_PALETTES.find((p) => p.id === id) ?? TREE_LIGHT_PALETTES[0];
}

export function getTreePatternMeta(id: TreeLightPatternId): TreePatternMeta {
  return TREE_LIGHT_PATTERNS.find((p) => p.id === id) ?? TREE_LIGHT_PATTERNS[0];
}

export function getAuroraPaletteMeta(id: AuroraPaletteId): AuroraPaletteMeta {
  return AURORA_PALETTES.find((p) => p.id === id) ?? AURORA_PALETTES[0];
}

const STORAGE_KEY = 'xmas1956_atmosphere_v1';

const LEGACY_PALETTE_MIGRATION: Record<string, TreeLightPaletteId> = {
  'aurora-dream': 'velvet-pine-gold',
};

const LEGACY_PATTERN_MIGRATION: Record<string, TreeLightPatternId> = {
  spiral: 'warm-swell',
  chase: 'candle-flicker',
};

export function loadSavedInteriorAtmosphere(): InteriorAtmosphereConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INTERIOR_ATMOSPHERE };
    const parsed = JSON.parse(raw) as Partial<
      Omit<InteriorAtmosphereConfig, 'treePalette' | 'treePattern'>
    > & {
      treePalette?: string;
      treePattern?: string;
    };
    const rawPalette = typeof parsed.treePalette === 'string' ? parsed.treePalette : undefined;
    const migratedPalette = rawPalette ? (LEGACY_PALETTE_MIGRATION[rawPalette] ?? rawPalette) : undefined;
    const validPalette = TREE_LIGHT_PALETTES.some((p) => p.id === migratedPalette)
      ? (migratedPalette as TreeLightPaletteId)
      : DEFAULT_INTERIOR_ATMOSPHERE.treePalette;

    const rawPattern = typeof parsed.treePattern === 'string' ? parsed.treePattern : undefined;
    const migratedPattern = rawPattern ? (LEGACY_PATTERN_MIGRATION[rawPattern] ?? rawPattern) : undefined;
    const validPattern = TREE_LIGHT_PATTERNS.some((p) => p.id === migratedPattern)
      ? (migratedPattern as TreeLightPatternId)
      : DEFAULT_INTERIOR_ATMOSPHERE.treePattern;
    const validDust: IndoorDustMode =
      parsed.indoorDustMode === 'gold-dust' || parsed.indoorDustMode === 'indoor-snow' || parsed.indoorDustMode === 'off'
        ? parsed.indoorDustMode
        : DEFAULT_INTERIOR_ATMOSPHERE.indoorDustMode;
    const validAurora = AURORA_PALETTES.some((p) => p.id === parsed.auroraPalette)
      ? (parsed.auroraPalette as AuroraPaletteId)
      : DEFAULT_INTERIOR_ATMOSPHERE.auroraPalette;
    const bright =
      typeof parsed.treeBrightness === 'number' && Number.isFinite(parsed.treeBrightness)
        ? Math.min(1.65, Math.max(0.35, parsed.treeBrightness))
        : DEFAULT_INTERIOR_ATMOSPHERE.treeBrightness;
    const star =
      typeof parsed.starGlow === 'number' && Number.isFinite(parsed.starGlow)
        ? Math.min(1.8, Math.max(0.2, parsed.starGlow))
        : DEFAULT_INTERIOR_ATMOSPHERE.starGlow;
    const auroraOv =
      parsed.auroraOverride === null
        ? null
        : typeof parsed.auroraOverride === 'number' && Number.isFinite(parsed.auroraOverride)
          ? Math.min(1.25, Math.max(0, parsed.auroraOverride))
          : null;
    return {
      treePalette: validPalette,
      treePattern: validPattern,
      treeBrightness: bright,
      starGlow: star,
      indoorDustMode: validDust,
      auroraPalette: validAurora,
      auroraOverride: auroraOv,
    };
  } catch {
    return { ...DEFAULT_INTERIOR_ATMOSPHERE };
  }
}

export function saveInteriorAtmosphere(config: InteriorAtmosphereConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}
