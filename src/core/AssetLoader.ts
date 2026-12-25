import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { resolvePublicUrl } from '../utils/assetUrl';
import { isMobileDevice } from './QualityPresets';

export type PBRMaterialKey = 'brick' | 'stone' | 'snow' | 'snow_road' | 'wood_floor';

export type ModelSlotKey =
  // Exterior Architecture & Environment
  | 'hero_house'
  | 'yard_flora_pack'
  | 'yard_fence_pack'
  | 'distant_spruce_pack'
  | 'distant_vintage_car'
  | 'neighbor_house'
  | 'winter_tree'
  | 'santa_sleigh'
  | 'airdrop_gifts_pack'
  | 'porch_lantern'
  // Exterior Props
  | 'vintage_car'
  | 'christmas_tree_outdoor'
  | 'snowman'
  | 'wooden_sled'
  | 'mailbox'
  | 'streetlamp'
  // Exterior Community Props
  | 'street_sign'
  | 'fire_hydrant'
  | 'park_bench'
  | 'wood_shed'
  // Interior Architecture & Furniture
  | 'living_room_shell'
  | 'fireplace'
  | 'fireplace_garland'
  | 'coffee_table'
  | 'armchair'
  | 'armchair_plaid_throw'
  | 'pleated_floor_lamp'
  | 'vintage_bookshelf'
  | 'vintage_gallery_frames'
  | 'mantel_clock'
  | 'mantel_candlestick'
  | 'wreath_merry_sign'
  | 'mantel_bottlebrush_trees'
  | 'mantel_brass_bell'
  | 'wicker_firewood_basket'
  | 'vintage_upright_piano'
  | 'baroque_wall_mirror'
  | 'brass_wall_sconce'
  | 'vintage_rocking_horse'
  | 'vinyl_credenza_corner'
  | 'right_wall_gallery'
  | 'right_zone_festive_accents'
  | 'right_wall_pendulum_clock'
  | 'ceiling_festive_garlands'
  | 'interior_return_door'
  | 'living_room_center_rug'
  | 'left_reading_accents'
  | 'windowsill_festive_accent'
  | 'arch_window_curtains'
  // Interior Hero & Festive Props
  | 'christmas_tree_indoor'
  | 'christmas_stocking'
  | 'tree_ornaments_r5'
  | 'tree_base_props'
  | 'gift_box'
  | 'gift_surprise_props'
  | 'festive_gift_pack'
  | 'photo_frame'
  | 'vintage_camera'
  | 'snow_globe'
  | 'hot_cocoa'
  | 'music_box'
  // Interior Interactive Toys & Easter Eggs
  | 'mini_train'
  | 'sleeping_cat'
  | 'nutcracker'
  | 'popup_storybook'
  | 'gingerbread_plate'
  | 'vintage_radio';

export interface ModelNormalizeOptions {
  /** Skip bounding-box centering & scaling (for 1:1 pre-positioned architectural overlays like fireplace_garland). */
  skipNormalize?: boolean;
  /** Desired height in meters (uniform scale). */
  targetHeight?: number;
  /** Desired max bounding-box extent in meters (caps or scales uniform extent). */
  maxExtent?: number;
  /** Desired width/depth caps or targets in meters. */
  targetWidth?: number;
  targetDepth?: number;
  /** Optional non-uniform exact box fit (useful for coffee table top height + width alignment). */
  exactBox?: [number, number, number];
  /** How to align Y after scaling. Default: 'ground' (bottom rests flush at local y = 0). */
  alignY?: 'ground' | 'center' | 'top';
  /** Local Y/X/Z rotation calibration in radians (applied before final bounds grounding). */
  rotationY?: number;
  rotationX?: number;
  rotationZ?: number;
  /** Optional positional nudge after grounding. */
  offset?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  envMapIntensity?: number;
}

export interface ModelSlotSpec {
  key: ModelSlotKey;
  url: string;
  space: 'exterior' | 'interior';
  description: string;
  recommendedFacing: string;
  namedNodes?: string[];
  normalize: ModelNormalizeOptions;
}

export interface PBRUpgradeOptions {
  repeatX: number;
  repeatY: number;
  normalScale?: number;
  roughness?: number;
  metalness?: number;
  colorTint?: string;
  envMapIntensity?: number;
  anisotropy?: number;
}

export interface LoadedPBRTextures {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

export interface AssetStatusReport {
  hdri: Record<'exterior' | 'interior', 'loaded' | 'fallback'>;
  pbrTextures: Record<PBRMaterialKey, 'loaded' | 'fallback'>;
  models: Record<string, 'loaded' | 'fallback'>;
}

export interface AssetLoadBatch {
  track<T>(promise: Promise<T>): Promise<T>;
  getProgress(): { done: number; total: number };
  waitAll(options?: {
    timeoutMs?: number;
    onProgress?: (done: number, total: number) => void;
  }): Promise<{ done: number; total: number; timedOut: boolean }>;
}

/**
 * Full 23-slot drop-in catalog for public/assets/models/*.glb.
 * Placing any matching .glb (uncompressed or Draco + WebP compressed) into public/assets/models/
 * automatically replaces its procedural high-detail counterpart with bounding-box normalization,
 * ground alignment, and optional Blender named-node animation binding.
 */
export const MODEL_SLOT_SPECS: Record<ModelSlotKey, ModelSlotSpec> = {
  // === Exterior Architecture & Environment ===
  hero_house: {
    key: 'hero_house',
    url: '/assets/models/hero_house.glb',
    space: 'exterior',
    description: '1950s 红砖奶油木护板主屋（保留推门入室、门廊暖灯、C9 彩灯与烟囱冒烟挂点）',
    recommendedFacing: '+Z 为正门与门廊朝向',
    namedNodes: ['Door_Pivot', 'Knocker_Pivot', 'Chimney_Top'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.62,
    },
  },
  yard_flora_pack: {
    key: 'yard_flora_pack',
    url: '/assets/models/yard_flora_pack.glb',
    space: 'exterior',
    description: '1956 丰满门廊松枝花环 + 3 款形态各异覆雪常青灌木资产包',
    recommendedFacing: '+Z 朝前',
    namedNodes: ['Porch_Garlands_Set', 'Yard_Shrub_A', 'Yard_Shrub_B', 'Yard_Shrub_C'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.56,
    },
  },
  yard_fence_pack: {
    key: 'yard_fence_pack',
    url: '/assets/models/yard_fence_pack.glb',
    space: 'exterior',
    description: '1956 做旧白木栅栏段 + 覆雪红砖大门柱 + 转角木柱模块化资产包',
    recommendedFacing: '栅栏沿 +Z 延伸，大门红砖柱正面朝 +Z',
    namedNodes: ['Fence_Section_2m', 'Fence_Brick_Pillar', 'Fence_Corner_Post'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.58,
    },
  },
  distant_spruce_pack: {
    key: 'distant_spruce_pack',
    url: '/assets/models/distant_spruce_pack.glb',
    space: 'exterior',
    description: '1956 远景写实多层覆雪冷杉/松树 3 变体资产包',
    recommendedFacing: '360° 自然朝向（底面归零）',
    namedNodes: ['Distant_Spruce_A', 'Distant_Spruce_B', 'Distant_Spruce_C'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.52,
    },
  },
  distant_vintage_car: {
    key: 'distant_vintage_car',
    url: '/assets/models/distant_vintage_car.glb',
    space: 'exterior',
    description: '1956 榆树街停靠双色覆雪经典轿车（+Z 车头，贴地归零）',
    recommendedFacing: '+Z 为车头方向',
    namedNodes: ['Distant_Vintage_Car_1956'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.95,
    },
  },
  neighbor_house: {
    key: 'neighbor_house',
    url: '/assets/models/neighbor_house.glb',
    space: 'exterior',
    description: '邻居家 1950s 双坡雪顶木屋（自动克隆复用至全部 4 处邻宅）',
    recommendedFacing: '+Z 为前门廊朝向',
    normalize: {
      targetWidth: 7.4,
      maxExtent: 8.2,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.7,
    },
  },
  winter_tree: {
    key: 'winter_tree',
    url: '/assets/models/winter_tree.glb',
    space: 'exterior',
    description: '高细节冬日枯枝大树（自动克隆复用至街区 6 处树位）',
    recommendedFacing: '+Z 朝前（360° 自然朝向）',
    normalize: {
      targetHeight: 7.4,
      maxExtent: 8.2,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.65,
    },
  },
  santa_sleigh: {
    key: 'santa_sleigh',
    url: '/assets/models/santa_sleigh.glb',
    space: 'exterior',
    description: '1956 复古绘本电影级圣诞老人与 6 只驯鹿巴洛克雪橇（含招手与四肢奔跑动画节点）',
    recommendedFacing: '+Z 为驯鹿领头飞行方向',
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: false,
      envMapIntensity: 1.15,
    },
  },
  airdrop_gifts_pack: {
    key: 'airdrop_gifts_pack',
    url: '/assets/models/airdrop_gifts_pack.glb',
    space: 'exterior',
    description: '1956 星夜雪橇空投高精礼盒与复古降落伞资产包（4款复古礼盒、皇室鎏金星冠珍藏盒、调皮围巾圣诞帽雪球及3款12瓣鼓包立体伞绳降落伞）',
    recommendedFacing: '+Z 朝前（每个顶层节点原点精确位于底面中心 minY = 0）',
    namedNodes: [
      'Airdrop_Gift_Burgundy',
      'Airdrop_Gift_Tartan',
      'Airdrop_Gift_Hatbox',
      'Airdrop_Gift_Artisan',
      'Airdrop_Gift_Golden',
      'Golden_Star_Crown',
      'Airdrop_Snowball',
      'Airdrop_Chute_Gift',
      'Airdrop_Chute_Golden',
      'Airdrop_Chute_Snowball',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.26,
    },
  },
  porch_lantern: {
    key: 'porch_lantern',
    url: '/assets/models/porch_lantern.glb',
    space: 'exterior',
    description: '门廊台阶复古黄铜玻璃马灯（已内置 1K WebP + Draco 扫描精模）',
    recommendedFacing: '+Z 朝前',
    normalize: {
      targetHeight: 0.44,
      maxExtent: 0.48,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.25,
    },
  },

  // === Exterior Hero Props ===
  vintage_car: {
    key: 'vintage_car',
    url: '/assets/models/vintage_car.glb',
    space: 'exterior',
    description: '1956 双色复古轿车（车头朝 +Z，保留雪雾大灯、尾灯红晕、尾气与喇叭）',
    recommendedFacing: '+Z 为车头方向',
    namedNodes: ['Headlight_L', 'Headlight_R', 'Taillight_L', 'Taillight_R', 'Exhaust_Tip'],
    normalize: {
      targetDepth: 4.88,
      maxExtent: 5.05,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.3,
    },
  },
  christmas_tree_outdoor: {
    key: 'christmas_tree_outdoor',
    url: '/assets/models/christmas_tree_outdoor.glb',
    space: 'exterior',
    description: '屋外庭院大圣诞树（保留 144 颗 4 节奏彩灯与金色顶星交互）',
    recommendedFacing: '+Z 朝前（360° 对称）',
    normalize: {
      targetHeight: 6.0,
      maxExtent: 6.2,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.78,
    },
  },
  snowman: {
    key: 'snowman',
    url: '/assets/models/snowman.glb',
    space: 'exterior',
    description: '庭院雪人（保留胡萝卜鼻子召唤圣诞老人驯鹿雪橇彩蛋）',
    recommendedFacing: '+Z 为雪人面部朝向',
    namedNodes: ['Head_Pivot', 'Carrot_Nose'],
    normalize: {
      targetHeight: 2.15,
      maxExtent: 2.25,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  wooden_sled: {
    key: 'wooden_sled',
    url: '/assets/models/wooden_sled.glb',
    space: 'exterior',
    description: '庭院木制雪橇（保留点击滑行扬雪动画）',
    recommendedFacing: '-X 为雪橇前进滑行方向',
    normalize: {
      maxExtent: 1.82,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.88,
    },
  },
  mailbox: {
    key: 'mailbox',
    url: '/assets/models/mailbox.glb',
    space: 'exterior',
    description: '1956 复古墨绿烤漆拱顶路边邮筒（含做旧白木柱斜撑、弧顶雪帽、松枝红蝴蝶结、内藏信封与翻盖/升旗枢轴）',
    recommendedFacing: '+X 为邮筒开口朝向，+Z 为右侧红旗侧',
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  streetlamp: {
    key: 'streetlamp',
    url: '/assets/models/streetlamp.glb',
    space: 'exterior',
    description: '1950s 复古铸铁雕花六角灯笼街灯（已内置 Blender Draco 精模，自动复用至沿街全部路灯）',
    recommendedFacing: '+Z 朝前（对称）',
    normalize: {
      targetHeight: 4.75,
      maxExtent: 4.9,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.05,
    },
  },

  // === Exterior Community Life Props ===
  street_sign: {
    key: 'street_sign',
    url: '/assets/models/street_sign.glb',
    space: 'exterior',
    description: '1950s 街角复古铁艺 ELM ST / PINE AVE 路牌（已内置 Blender Draco 精模）',
    recommendedFacing: '+Z 朝前',
    normalize: {
      targetHeight: 2.75,
      maxExtent: 2.85,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.95,
    },
  },
  fire_hydrant: {
    key: 'fire_hydrant',
    url: '/assets/models/fire_hydrant.glb',
    space: 'exterior',
    description: '经典美式红漆铸铁覆雪消防栓（已内置 Blender Draco 精模）',
    recommendedFacing: '+Z 为主出水口朝向',
    normalize: {
      targetHeight: 0.84,
      maxExtent: 0.9,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.05,
    },
  },
  park_bench: {
    key: 'park_bench',
    url: '/assets/models/park_bench.glb',
    space: 'exterior',
    description: '人行道覆雪清漆木条铸铁公园长椅（已内置 Blender Draco 精模）',
    recommendedFacing: '+Z 为座椅正面朝向',
    normalize: {
      targetWidth: 1.72,
      maxExtent: 1.85,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.9,
    },
  },
  wood_shed: {
    key: 'wood_shed',
    url: '/assets/models/wood_shed.glb',
    space: 'exterior',
    description: '院侧覆雪木构劈柴棚、木柴垛与劈柴斧木墩（已内置 Blender Draco 精模）',
    recommendedFacing: '+Z 为柴棚开口朝向',
    normalize: {
      targetWidth: 2.65,
      maxExtent: 2.85,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.85,
    },
  },

  // === Interior Architecture & Furniture ===
  living_room_shell: {
    key: 'living_room_shell',
    url: '/assets/models/living_room_shell.glb',
    space: 'interior',
    description: '7.0m×6.0m×3.8m 整屋硬装建筑壳子（Blender 5.3 倒角深墨绿护墙板、雕花壁炉套、拱形格子大窗、宽板实木地板 + Cycles 2K AO/GI 烘焙 Draco+WebP）',
    recommendedFacing: '世界坐标 1:1 装配（主视墙位于 z = -3.8m）',
    namedNodes: ['fireplace_origin_anchor', 'mantel_top_anchor', 'window_mount_anchor', 'window_sill_anchor'],
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: true,
      envMapIntensity: 0.38,
    },
  },
  fireplace: {
    key: 'fireplace',
    url: '/assets/models/fireplace.glb',
    space: 'interior',
    description: '1956 收藏级雕花胡桃木石砌壁炉（真凹槽壁柱、巴洛克卷草浮雕、26块凿面切石、3D鱼骨耐火砖炉膛、铸铁浮雕背板、黄铜火炉支座与四件套炉具）',
    recommendedFacing: '1:1 对齐 fpGroup 局部坐标（+Z 朝客厅）',
    namedNodes: ['Fire_Origin', 'Mantel_Top'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.56,
    },
  },
  fireplace_garland: {
    key: 'fireplace_garland',
    url: '/assets/models/fireplace_garland.glb',
    space: 'interior',
    description: '高密立体冬青松枝壁炉主花环 + 垂挂台面花藤 + 丝绒蝴蝶结（按壁炉局部坐标系 1:1 装配）',
    recommendedFacing: '+Z 朝客厅',
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.65,
    },
  },
  coffee_table: {
    key: 'coffee_table',
    url: '/assets/models/coffee_table.glb',
    space: 'interior',
    description: '1950s 暖实木复古茶几（已内置 2K WebP + Draco 扫描精模，顶面精准贴合 y = 0.56m）',
    recommendedFacing: '+Z 为长边正面朝向',
    normalize: {
      exactBox: [1.98, 0.56, 1.02],
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.08,
    },
  },
  armchair: {
    key: 'armchair',
    url: '/assets/models/armchair.glb',
    space: 'interior',
    description: '1950s 古典维多利亚雕花胡桃木酒红丝绒高背扶手椅 + 苏格兰格纹羊绒毯 + 绿金刺绣抱枕',
    recommendedFacing: '+Z 为座椅正面朝向',
    normalize: {
      targetHeight: 1.08,
      maxExtent: 1.24,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.85,
    },
  },
  vintage_bookshelf: {
    key: 'vintage_bookshelf',
    url: '/assets/models/vintage_bookshelf.glb',
    space: 'interior',
    description: '1956 维多利亚深胡桃木雕花顶冠书架（凹槽立柱、烫金皮面错落书堆与地球仪/沙漏/陶瓷小鹿/黄铜书立/花瓶摆件，1:1 贴地归零且顶面锁定 y = 1.59m）',
    recommendedFacing: '+Z 为书架正面朝向',
    namedNodes: ['Bookshelf_Cabinet', 'Bookshelf_Books', 'Bookshelf_Props', 'Bookshelf_Globe_Sphere'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  mantel_clock: {
    key: 'mantel_clock',
    url: '/assets/models/mantel_clock.glb',
    space: 'interior',
    description: '壁炉架复古木座钟（已内置 2K WebP + Draco 扫描精模）',
    recommendedFacing: '+Z 为表盘正面朝向',
    normalize: {
      targetHeight: 0.36,
      maxExtent: 0.5,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.18,
    },
  },
  mantel_candlestick: {
    key: 'mantel_candlestick',
    url: '/assets/models/mantel_candlestick.glb',
    space: 'interior',
    description: 'Poly Haven 真扫描雕花古典黄铜烛台 + 滴泪象牙蜡烛（支持点击吹灭青烟 / 重新点燃）',
    recommendedFacing: '+Z 朝前（360° 轴对称）',
    normalize: {
      targetHeight: 0.44,
      maxExtent: 0.48,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.22,
    },
  },
  wreath_merry_sign: {
    key: 'wreath_merry_sign',
    url: '/assets/models/wreath_merry_sign.glb',
    space: 'interior',
    description: '花圈中心暖金手写立体 Merry Christmas 字牌（带暗铜细挂线，1:1 原点居中装配）',
    recommendedFacing: '+Z 朝客厅',
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: false,
      envMapIntensity: 1.05,
    },
  },
  mantel_bottlebrush_trees: {
    key: 'mantel_bottlebrush_trees',
    url: '/assets/models/mantel_bottlebrush_trees.glb',
    space: 'interior',
    description: '壁炉台 3 棵高低错落覆霜雪松瓶刷小树组 + 做旧木圆盘底座 + 散落松果',
    recommendedFacing: '+Z 朝前',
    normalize: {
      targetHeight: 0.36,
      maxExtent: 0.42,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.55,
    },
  },
  mantel_brass_bell: {
    key: 'mantel_brass_bell',
    url: '/assets/models/mantel_brass_bell.glb',
    space: 'interior',
    description: '壁炉台复古做旧黄铜手摇小铃铛 + 2 支高低单头黄铜滴泪蜡烛台组',
    recommendedFacing: '+Z 朝前',
    namedNodes: ['SmallCandle_Wick_1', 'SmallCandle_Wick_2'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.15,
    },
  },
  wicker_firewood_basket: {
    key: 'wicker_firewood_basket',
    url: '/assets/models/wicker_firewood_basket.glb',
    space: 'interior',
    description: '炉边深棕复古藤编劈柴筐（含 14 根带树皮与浅色劈裂断面干木柴）',
    recommendedFacing: '+Z 朝前',
    normalize: {
      targetWidth: 0.50,
      maxExtent: 0.54,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.52,
    },
  },
  vintage_upright_piano: {
    key: 'vintage_upright_piano',
    url: '/assets/models/vintage_upright_piano.glb',
    space: 'interior',
    description: '1956 深胡桃木立式钢琴 + 斜角丝绒琴凳 + 黄铜钢琴灯与《Silent Night》乐谱',
    recommendedFacing: '+Z 朝客厅',
    namedNodes: ['Piano_Keys', 'Piano_Lamp_Emit', 'Piano_Candle_Flame', 'Piano_Bench'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.96,
    },
  },
  baroque_wall_mirror: {
    key: 'baroque_wall_mirror',
    url: '/assets/models/baroque_wall_mirror.glb',
    space: 'interior',
    description: '做旧巴洛克雕花金框复古挂镜（Mirror_Surface 供 Three.js 接入实时水银反射）',
    recommendedFacing: '+Z 朝客厅',
    namedNodes: ['Mirror_Surface'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.05,
    },
  },
  brass_wall_sconce: {
    key: 'brass_wall_sconce',
    url: '/assets/models/brass_wall_sconce.glb',
    space: 'interior',
    description: '复古黄铜双头壁灯（带暖米色羊皮纸灯罩与微发光灯芯）',
    recommendedFacing: '+Z 朝客厅',
    namedNodes: ['Sconce_Shade', 'Sconce_Bulb'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.02,
    },
  },
  vintage_rocking_horse: {
    key: 'vintage_rocking_horse',
    url: '/assets/models/vintage_rocking_horse.glb',
    space: 'interior',
    description: '1956 复古奶油斑点彩绘木质摇摇马（Rocking_Horse_Pivot 轴心物理摇晃）',
    recommendedFacing: '+Z 为马头朝向',
    namedNodes: ['Rocking_Horse_Pivot'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.90,
    },
  },

  // === Interior Hero & Festive Props ===
  christmas_tree_indoor: {
    key: 'christmas_tree_indoor',
    url: '/assets/models/christmas_tree_indoor.glb',
    space: 'interior',
    description: '客厅室内高密写实冷杉主圣诞树（Blender 5.3 羽状 Alpha 剪裁松针 Draco 精模，饱满 3.12m 高 / r=0.78m 底径，叠加 520 颗柔晕微灯、稳坐顶星、圣诞袜与弹盖礼盒）',
    recommendedFacing: '+Z 朝前（对称）',
    normalize: {
      exactBox: [1.55, 3.12, 1.55],
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  christmas_stocking: {
    key: 'christmas_stocking',
    url: '/assets/models/christmas_stocking.glb',
    space: 'interior',
    description: 'Blender 5.3 精雕 3 款 1956 复古手工圣诞袜套装（经典费尔岛雪花羊羔绒袜 / 松林墨绿阿兰绞花冬青袜 / 复古奶油冷杉丝绒蝴蝶结袜，1024 真针脚三通道 PBR 贴图，顶部挂环精准归零 Y=0，中空内腔兼容拐杖糖弹出）',
    recommendedFacing: '+Z 为袜身正面（顶部挂环精准对齐原点 Y=0）',
    namedNodes: [
      'Stocking_Nordic_Red',
      'Stocking_Forest_Cable',
      'Stocking_Heirloom_Stripe',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  tree_ornaments_r5: {
    key: 'tree_ornaments_r5',
    url: '/assets/models/tree_ornaments_r5.glb',
    space: 'interior',
    description: '1956 圣诞树 4 款精细互动挂件合集（复古合页珐琅盲盒+发条金熊、玻璃微缩雪花球、敲鼓胡桃夹子挂偶、冬青双响古铜铃铛）',
    recommendedFacing: '+Z 为正面朝向（每个根节点原点位于顶部黄铜挂环正中）',
    namedNodes: [
      'Ornament_EnamelBox',
      'Ornament_EnamelBox_Lid',
      'Ornament_EnamelBox_Surprise',
      'Ornament_SnowBauble',
      'Ornament_SnowBauble_Glass',
      'Ornament_Nutcracker',
      'Ornament_Nutcracker_Jaw',
      'Ornament_Nutcracker_ArmL',
      'Ornament_Nutcracker_ArmR',
      'Ornament_BrassBell',
      'Ornament_BrassBell_ClapperL',
      'Ornament_BrassBell_ClapperR',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: false,
      envMapIntensity: 1.05,
    },
  },
  tree_base_props: {
    key: 'tree_base_props',
    url: '/assets/models/tree_base_props.glb',
    space: 'interior',
    description: '1956 树桩内圈微缩摆件群（圆帽盒/长条盒/叠放盒/黄铜油灯/陶瓷小屋/玻璃糖果罐/泰迪熊/松果簇）与 4 款树下礼盒 3D 盒内机关',
    recommendedFacing: '+Z 为正面朝向（每个顶层节点原点位于各自底部中心）',
    namedNodes: [
      'Prop_Hatbox_Burgundy',
      'Prop_LongBox_CreamGold',
      'Prop_StackedBoxes_Plaid',
      'Prop_SmallBox_Crimson',
      'Prop_Brass_Lantern',
      'Lantern_Flame',
      'Prop_Ceramic_Cottage',
      'Cottage_Windows',
      'Prop_Candy_Jar',
      'Prop_Teddy_Bear',
      'Prop_Pinecone_Cluster',
      'Mech_Carousel_MusicBox',
      'Carousel_Rotor',
      'Mech_Snow_Village',
      'Mech_Golden_Sleigh_Stars',
      'Sleigh_StarCluster',
      'Mech_Clockwork_Drummer',
      'Drummer_LeftArm',
      'Drummer_RightArm',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.92,
    },
  },
  gift_box: {
    key: 'gift_box',
    url: '/assets/models/gift_box.glb',
    space: 'interior',
    description: '高细节丝带蝴蝶结礼物盒（自动复用至树下 4 处，支持 Gift_Lid 命名节点开盖）',
    recommendedFacing: '+Z 朝前',
    namedNodes: ['Gift_Lid'],
    normalize: {
      targetHeight: 0.36,
      maxExtent: 0.48,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.95,
    },
  },
  festive_gift_pack: {
    key: 'festive_gift_pack',
    url: '/assets/models/festive_gift_pack.glb',
    space: 'interior',
    description: '1956 复古多形态圣诞礼盒与礼篮合集（圆筒帽盒、苏格兰格纹扁盒、牛皮纸麻绳冬青盒、午夜蓝高礼盒、八角马口铁盒、斜纹铜铃小盒、藤编礼篮、松果冬青地面点缀）',
    recommendedFacing: '+Z 朝前（每个顶层节点原点位于各自底部中心）',
    namedNodes: [
      'Gift_HatBox_Burgundy',
      'Gift_FlatBox_Tartan',
      'Gift_Kraft_Artisan',
      'Gift_TallBox_NavyGold',
      'Gift_Octagon_Tin',
      'Gift_Pillow_Stripe',
      'Gift_Ribbon_Basket',
      'Gift_Floor_Accents',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.92,
    },
  },
  vinyl_credenza_corner: {
    key: 'vinyl_credenza_corner',
    url: '/assets/models/vinyl_credenza_corner.glb',
    space: 'interior',
    description: '1956 复古胡桃木边柜与黑胶角高互动道具包（可开门与抽屉、银行家绿玻璃台灯、留声机黑胶唱臂与松枝双头烛台）',
    recommendedFacing: '+Z 朝前（1:1 实尺，底面归零）',
    namedNodes: [
      'Credenza_Body',
      'Credenza_Door_Left',
      'Credenza_Door_Right',
      'Credenza_Drawer',
      'Bankers_Lamp_Shade',
      'Bankers_Lamp_Bulb',
      'Bankers_Lamp_Chain',
      'Vinyl_Platter',
      'Phonograph_Tonearm',
      'Credenza_Flame_0',
      'Credenza_Flame_1',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.78,
    },
  },
  right_wall_gallery: {
    key: 'right_wall_gallery',
    url: '/assets/models/right_wall_gallery.glb',
    space: 'interior',
    description: '右墙黑胶角上方 1956 复古厚涂油画三联画廊框组（背面严齐 Z=0）',
    recommendedFacing: '+Z 朝前（贴右墙挂装）',
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  right_zone_festive_accents: {
    key: 'right_zone_festive_accents',
    url: '/assets/models/right_zone_festive_accents.glb',
    space: 'interior',
    description: '客厅右半边圣诞氛围补全资产包（镜顶松枝花饰、钢琴顶板小树与黄铜浅盘冬青藤、三联画角饰、右前波斯暖毯与藤编打包篮）',
    recommendedFacing: '+Z 朝前（1:1 实尺，各顶层节点底面/背面归零）',
    namedNodes: [
      'Mirror_Top_Swag',
      'Piano_Top_Festive_Set',
      'RightGallery_Holly_Corner',
      'RightFloor_Rug',
      'Wrapping_Supply_Basket',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.68,
    },
  },
  right_wall_pendulum_clock: {
    key: 'right_wall_pendulum_clock',
    url: '/assets/models/right_wall_pendulum_clock.glb',
    space: 'interior',
    description: '右墙中段 1956 复古深胡桃木雕花拱顶摆锤挂钟（含罗马数字表盘、透视玻璃窗、独立黄铜摆锤与顶冠冷杉红果）',
    recommendedFacing: '+Z 朝前（背面严齐 Z=0，贴右墙挂装）',
    namedNodes: ['Clock_Body', 'Clock_Pendulum'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.72,
    },
  },
  photo_frame: {
    key: 'photo_frame',
    url: '/assets/models/photo_frame.glb',
    space: 'interior',
    description: '立式雕花复古木相框（已内置 2K WebP + Draco 扫描精模，动态注入本地 IndexedDB 照片）',
    recommendedFacing: '+Z 为照片正面朝向',
    namedNodes: ['Photo_Plane'],
    normalize: {
      targetHeight: 0.43,
      maxExtent: 0.46,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.92,
    },
  },
  vintage_camera: {
    key: 'vintage_camera',
    url: '/assets/models/vintage_camera.glb',
    space: 'interior',
    description: '桌面 1950s 复古胶片照相机（已内置 2K WebP + Draco 扫描精模，点击进入手势照片空间）',
    recommendedFacing: '+Z 为镜头朝向',
    normalize: {
      maxExtent: 0.48,
      alignY: 'ground',
      rotationY: -0.18,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.35,
    },
  },
  snow_globe: {
    key: 'snow_globe',
    url: '/assets/models/snow_globe.glb',
    space: 'interior',
    description: '桌面童话暗光雪花水晶球（Blender 5.3 精模：顶覆结晶霜雪冠 + 球壁雪花雕花 + 二层钟楼暖光小屋/满饰花环圣诞树/红橙篝火双萌熊 + 360° 暖金 LED 灯槽底座）',
    recommendedFacing: '+Z 为铭牌与童话村正面朝向',
    namedNodes: ['Globe_Tree', 'Glass_Dome', 'Glass_Snowflakes', 'Snow_Cap'],
    normalize: {
      targetHeight: 0.46,
      maxExtent: 0.48,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.25,
    },
  },
  hot_cocoa: {
    key: 'hot_cocoa',
    url: '/assets/models/hot_cocoa.glb',
    space: 'interior',
    description: '茶几金边白瓷热可可杯（已内置 1K WebP + Draco 扫描精模，保留棉花糖与上升热雾）',
    recommendedFacing: '+X 为杯柄朝向',
    normalize: {
      targetHeight: 0.14,
      maxExtent: 0.24,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.15,
    },
  },
  music_box: {
    key: 'music_box',
    url: '/assets/models/music_box.glb',
    space: 'interior',
    description: '桌面维多利亚胡桃木描金旋转木马发条八音盒（已内置 Blender 5.3 Draco+WebP 精模，支持六马三色马鞍错落起伏、华盖旋转与发条切歌）',
    recommendedFacing: '+Z 朝前',
    namedNodes: [
      'MusicBox_Base',
      'Carousel_Spin',
      'Wind_Key',
      'Carousel_Horse_0',
      'Carousel_Horse_1',
      'Carousel_Horse_2',
      'Carousel_Horse_3',
      'Carousel_Horse_4',
      'Carousel_Horse_5',
    ],
    normalize: {
      targetHeight: 0.34,
      maxExtent: 0.36,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.2,
    },
  },

  // === Interior Interactive Toys & Easter Eggs ===
  mini_train: {
    key: 'mini_train',
    url: '/assets/models/mini_train.glb',
    space: 'interior',
    description: '树下 1950s 迷你三节蒸汽圣诞小火车（已内置 Blender 5.3 Draco 精模，点击鸣笛冒白烟绕树行驶）',
    recommendedFacing: '+Z 为车头行驶方向',
    namedNodes: ['Train_Loco', 'Train_Tender', 'Train_GiftCar', 'Smokestack_Tip', 'Headlight_Tip'],
    normalize: {
      maxExtent: 0.96,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.15,
    },
  },
  sleeping_cat: {
    key: 'sleeping_cat',
    url: '/assets/models/sleeping_cat.glb',
    space: 'interior',
    description: '壁炉前真扫描橘白虎斑猫 + 圣诞金铃铛项圈 + 粗针麻花圆垫（支持 3 阶连续抚摸好感互动）',
    recommendedFacing: '+Z 为猫脸朝向',
    namedNodes: ['Cat_Body', 'Cat_CollarBell', 'Cat_Cushion'],
    normalize: {
      targetWidth: 0.56,
      maxExtent: 0.58,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.68,
    },
  },
  nutcracker: {
    key: 'nutcracker',
    url: '/assets/models/nutcracker.glb',
    space: 'interior',
    description: '壁炉卫士德式红金胡桃夹子士兵（已内置 PBR 贴图 Blender 5.3 Draco 精模，点击咔嗒咬合敬礼）',
    recommendedFacing: '+Z 为正面朝向',
    namedNodes: ['Nutcracker_Body', 'Nutcracker_Jaw', 'Nutcracker_Arm_R'],
    normalize: {
      targetHeight: 0.54,
      maxExtent: 0.56,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.12,
    },
  },
  popup_storybook: {
    key: 'popup_storybook',
    url: '/assets/models/popup_storybook.glb',
    space: 'interior',
    description: '桌面多页立体弹出圣诞故事书（含 3 幕独立立体纸艺场景：雪夜教堂 / 极光驯鹿雪橇 / 圣诞树广场）',
    recommendedFacing: '+Z 为阅读正面朝向',
    namedNodes: ['Book_Base', 'Cover_Right', 'Popup_Stage_1', 'Popup_Stage_2', 'Popup_Stage_3'],
    normalize: {
      targetWidth: 0.42,
      maxExtent: 0.46,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.85,
    },
  },
  gingerbread_plate: {
    key: 'gingerbread_plate',
    url: '/assets/models/gingerbread_plate.glb',
    space: 'interior',
    description: '茶几彩绘陶瓷圣诞姜饼人牛奶点心盘（已内置 PBR 贴图 Draco 精模，连点逐口吃完解锁感谢信）',
    recommendedFacing: '+Z 朝前',
    namedNodes: ['Cookie_1', 'Cookie_2', 'Cookie_3', 'Cookie_4', 'Milk_Liquid', 'Glass_MilkCup', 'Santa_Note_Folded'],
    normalize: {
      targetWidth: 0.36,
      maxExtent: 0.38,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.08,
    },
  },
  vintage_radio: {
    key: 'vintage_radio',
    url: '/assets/models/vintage_radio.glb',
    space: 'interior',
    description: '1950s 胡桃木圆角真空管收音机（金丝网布 + 暖橙荧光表盘 + 可旋调频旋钮切换 3 个电台频道）',
    recommendedFacing: '+Z 为喇叭网布与荧光刻度盘朝向',
    namedNodes: ['Radio_Body', 'Radio_Knob'],
    normalize: {
      targetWidth: 0.42,
      maxExtent: 0.44,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.12,
    },
  },
  vintage_gallery_frames: {
    key: 'vintage_gallery_frames',
    url: '/assets/models/vintage_gallery_frames.glb',
    space: 'interior',
    description: '三联复古做旧暗金雕花框冬夜油画组（1:1 居中，背面贴齐 Z=0，画面朝 +Z）',
    recommendedFacing: '+Z 为画面正面朝向',
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.85,
    },
  },
  ceiling_festive_garlands: {
    key: 'ceiling_festive_garlands',
    url: '/assets/models/ceiling_festive_garlands.glb',
    space: 'interior',
    description: '客厅上半空间 1:1 常青松枝花藤包（房梁悬链线花藤与复古圣诞球 + 拱形窗帘杆花藤与丝绒蝴蝶结 + 左墙袜绳松枝缠绕）',
    recommendedFacing: '世界坐标 1:1 装配',
    namedNodes: ['Ceiling_Beam_Garland', 'Window_Rod_Garland', 'LeftWall_Stocking_Garland'],
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: true,
      envMapIntensity: 0.58,
    },
  },
  interior_return_door: {
    key: 'interior_return_door',
    url: '/assets/models/interior_return_door.glb',
    space: 'interior',
    description: '左墙 1956 复古深胡桃木六格立体凹凸线脚入户门（立体门套线脚 + 做旧黄铜护锁板/执手/3合页 + 门面蓬松冷杉花环与酒红丝绒双环蝴蝶结，1:1 底面归零贴墙）',
    recommendedFacing: '+Z 朝向客厅室内，背面贴合左墙护墙板',
    namedNodes: ['Door_Frame', 'Door_Slab', 'Door_Hardware', 'Door_Wreath'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.62,
    },
  },
  living_room_center_rug: {
    key: 'living_room_center_rug',
    url: '/assets/models/living_room_center_rug.glb',
    space: 'interior',
    description: '客厅中央 1956 复古低饱和波斯羊毛大地毯（3.22m×2.32m×6.5mm，自然滚边 + 左右两短端细密贴地羊毛短流苏，1024×768 离线 Color/Roughness 打包贴图）',
    recommendedFacing: '1:1 贴地平铺，短流苏位于左右 ±X 短端',
    namedNodes: ['LivingRoom_Center_Rug'],
    normalize: {
      skipNormalize: true,
      castShadow: false,
      receiveShadow: true,
      envMapIntensity: 0.36,
    },
  },
  left_reading_accents: {
    key: 'left_reading_accents',
    url: '/assets/models/left_reading_accents.glb',
    space: 'interior',
    description: '左侧阅读角地面围合与左墙书架上方补空 1:1 资产包（暖白长毛羊皮毯 + 雕花深胡桃木酒红丝绒小脚凳 + 复古暗铜椭圆冬青植物挂画，离线 PBR 打包贴图）',
    recommendedFacing: '1:1 独立命名节点挂载，挂画正面朝 +Z（挂载 rotY=+PI/2 后朝向客厅 +X）',
    namedNodes: ['Reading_Sheepskin_Rug', 'Reading_Footstool', 'LeftWall_Botanical_Oval'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.65,
    },
  },
  windowsill_festive_accent: {
    key: 'windowsill_festive_accent',
    url: '/assets/models/windowsill_festive_accent.glb',
    space: 'interior',
    description: '拱形大窗窗台中央常青冷杉松枝（松果与冬青红果点缀）与左右 X=±0.56m 矮脚做旧黄铜提环小烛台及滴泪象牙短蜡烛（1:1 贴合窗台面，底面归零）',
    recommendedFacing: '+Z 朝向客厅室内，左右烛台中心严格对齐 X=±0.56m 暖烛光晕',
    namedNodes: ['Windowsill_Pine_Sprig', 'Windowsill_Brass_Candlesticks'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.56,
    },
  },
  arch_window_curtains: {
    key: 'arch_window_curtains',
    url: '/assets/models/arch_window_curtains.glb',
    space: 'interior',
    description: '拱形大窗左右两侧 Blender 布料模拟厚重勃艮第酒红丝绒落地窗帘 + 16 枚实体做旧黄铜窗帘环 + 贴合束腰双股螺旋编织古铜金绳束带与垂坠流苏',
    recommendedFacing: '+Z 朝向客厅室内，1:1 对齐 winGroup 局部原点与既有黄铜窗帘杆',
    namedNodes: ['Arch_Curtain_Left', 'Arch_Curtain_Right', 'Arch_Curtain_Brass_Rings', 'Arch_Curtain_Tiebacks'],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.42,
    },
  },
  armchair_plaid_throw: {
    key: 'armchair_plaid_throw',
    url: '/assets/models/armchair_plaid_throw.glb',
    space: 'interior',
    description: '贴合单人沙发靠背与坐垫的红绿苏格兰格纹流苏毛毯（1:1 匹配 armchair 归一化尺寸）',
    recommendedFacing: '+Z 与 armchair 同向对齐',
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 0.48,
    },
  },
  pleated_floor_lamp: {
    key: 'pleated_floor_lamp',
    url: '/assets/models/pleated_floor_lamp.glb',
    space: 'interior',
    description: '1956 车削胡桃木与古铜细杆 36 褶百褶真丝落地灯（精瘦 r=0.23m 灯罩与珠链拉绳，支持炉火模式平滑调暗）',
    recommendedFacing: '+Z 为拉绳正面朝向',
    namedNodes: ['FloorLamp_Body', 'FloorLamp_Shade'],
    normalize: {
      targetHeight: 1.98,
      maxExtent: 2.02,
      alignY: 'ground',
      castShadow: true,
      receiveShadow: true,
      envMapIntensity: 1.05,
    },
  },
  gift_surprise_props: {
    key: 'gift_surprise_props',
    url: '/assets/models/gift_surprise_props.glb',
    space: 'interior',
    description: '礼盒盲盒 6 款 3D 小惊喜道具合集（小熊 / 胡萝卜 / 甜筒冰淇淋 / 发光星 / 拐杖糖 / 小雪人）',
    recommendedFacing: '+Z 为正面朝向（各自底面中心位于原点）',
    namedNodes: [
      'Surprise_TeddyBear',
      'Surprise_Carrot',
      'Surprise_IceCream',
      'Surprise_GlowStar',
      'Surprise_CandyCane',
      'Surprise_MiniSnowman',
    ],
    normalize: {
      skipNormalize: true,
      castShadow: true,
      receiveShadow: false,
      envMapIntensity: 0.9,
    },
  },
};

const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian

/**
 * Find an optional named child node inside a loaded .glb (case-insensitive substring match)
 * so custom Blender assets with named pivots (e.g. Door_Pivot, Gift_Lid, Chimney_Top) animate natively.
 */
export function findNamedNode(root: THREE.Object3D, candidates: string[]): THREE.Object3D | null {
  const lowered = candidates.map((c) => c.toLowerCase());
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (found || !obj.name) return;
    const n = obj.name.toLowerCase();
    for (const key of lowered) {
      if (n === key || n.includes(key)) {
        found = obj;
        return;
      }
    }
  });
  return found;
}

/**
 * Unified hybrid-photorealistic asset loader supporting:
 * - Local Draco + WebP compressed .glb models across 23 full-scene slots
 * - Automatic bounding-box normalization, ground/top/center alignment & optional exact box fitting
 * - Real 1K CC0 PBR texture sets (diffuse, normal_gl, roughness) shared cleanly across materials
 * - 1K .hdr equirectangular environment maps via PMREMGenerator
 * - Silent, zero-error graceful fallback to high-detail procedural geometry/materials/IBL when absent
 */
export class AssetLoader {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private rgbeLoader: RGBELoader;
  private maxAnisotropy: number;

  private pbrSourceCache = new Map<PBRMaterialKey, Promise<LoadedPBRTextures | null>>();
  private modelTemplateCache = new Map<string, Promise<THREE.Group | null>>();
  private hdriCache = new Map<string, Promise<THREE.Texture | null>>();
  private ownedTextures: THREE.Texture[] = [];
  private activeLoadBatch: AssetLoadBatch | null = null;
  private suppressAutoBatchTrack = 0;
  private readonly isMobile = isMobileDevice();
  private mobileGlbActive = 0;
  private mobileGlbWaiters: Array<() => void> = [];

  private report: AssetStatusReport = {
    hdri: { exterior: 'fallback', interior: 'fallback' },
    pbrTextures: {
      brick: 'fallback',
      stone: 'fallback',
      snow: 'fallback',
      snow_road: 'fallback',
      wood_floor: 'fallback',
    },
    models: {},
  };

  constructor(renderer?: THREE.WebGLRenderer) {
    const anisoCap = isMobileDevice() ? 2 : 8;
    this.maxAnisotropy = renderer ? Math.min(anisoCap, renderer.capabilities.getMaxAnisotropy()) : 4;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(resolvePublicUrl('/draco/'));
    if (this.isMobile) {
      // Limit Draco WASM worker pool to 1 on mobile (saves ~60-90MB RAM vs default 4 workers)
      this.dracoLoader.setWorkerLimit(1);
    }
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.rgbeLoader = new RGBELoader();
  }

  /**
   * Begins recording all model loads/mounts initiated synchronously during a space build
   * (zero throttling/queuing — pure read-only progress & readiness tracking).
   */
  beginLoadBatch(): AssetLoadBatch {
    const promises: Promise<unknown>[] = [];
    const listeners = new Set<(done: number, total: number) => void>();
    let done = 0;
    let total = 0;

    const batch: AssetLoadBatch = {
      track<T>(promise: Promise<T>): Promise<T> {
        total++;
        const wrapped = promise.finally(() => {
          done++;
          for (const cb of listeners) {
            cb(done, total);
          }
        });
        promises.push(wrapped);
        return promise;
      },
      getProgress: () => ({ done, total }),
      waitAll: async (options) => {
        const onProgress = options?.onProgress;
        if (onProgress) {
          listeners.add(onProgress);
          onProgress(done, total);
        }
        if (promises.length === 0) {
          if (onProgress) listeners.delete(onProgress);
          return { done, total, timedOut: false };
        }
        const timeoutMs = options?.timeoutMs ?? 7000;
        let timerId: number | undefined;
        let timedOut = false;
        try {
          const allSettled = Promise.allSettled(promises).then(() => false);
          if (timeoutMs > 0) {
            const timeoutPromise = new Promise<boolean>((resolve) => {
              timerId = window.setTimeout(() => {
                timedOut = true;
                resolve(true);
              }, timeoutMs);
            });
            timedOut = await Promise.race([allSettled, timeoutPromise]);
          } else {
            await allSettled;
          }
        } finally {
          if (timerId !== undefined) window.clearTimeout(timerId);
          if (onProgress) listeners.delete(onProgress);
        }
        return { done, total, timedOut };
      },
    };

    this.activeLoadBatch = batch;
    return batch;
  }

  endLoadBatch(batch?: AssetLoadBatch): void {
    if (!batch || this.activeLoadBatch === batch) {
      this.activeLoadBatch = null;
    }
  }

  trackBatchPromise<T>(promise: Promise<T>): Promise<T> {
    if (this.activeLoadBatch) {
      return this.activeLoadBatch.track(promise);
    }
    return promise;
  }

  /**
   * Tracks a custom loadModel(...).then(...) assembly pipeline as a single load-batch task
   * so the loading screen waits until final meshes/InstancedMeshes are mounted into the scene.
   */
  runTracked<T>(factory: () => Promise<T>): Promise<T> {
    this.suppressAutoBatchTrack++;
    let promise: Promise<T>;
    try {
      promise = factory();
    } finally {
      this.suppressAutoBatchTrack--;
    }
    return this.trackBatchPromise(promise);
  }

  /**
   * Safely detaches a replaced pure-visual fallback subtree and disposes only geometries
   * strictly unreferenced anywhere else in the active scene graph.
   * Never disposes materials or textures (protects shared PBR/photo/scene materials).
   */
  safelyPruneVisualFallback(fallback: THREE.Object3D | null | undefined, rootHint?: THREE.Object3D): void {
    if (!fallback) return;
    fallback.visible = false;

    let containsLight = false;
    const candidateGeos = new Set<THREE.BufferGeometry>();
    const instancedMeshes: THREE.InstancedMesh[] = [];
    fallback.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        containsLight = true;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) candidateGeos.add(mesh.geometry);
        if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
          instancedMeshes.push(mesh as THREE.InstancedMesh);
        }
      }
    });
    if (containsLight) return;

    let root: THREE.Object3D | null = rootHint ?? fallback.parent;
    while (root?.parent) {
      root = root.parent;
    }

    fallback.removeFromParent();

    for (const im of instancedMeshes) {
      im.dispose();
    }

    if (candidateGeos.size === 0 || !root) return;
    root.traverse((obj) => {
      if (candidateGeos.size === 0) return;
      if ((obj as THREE.Mesh).isMesh) {
        const geo = (obj as THREE.Mesh).geometry;
        if (geo) candidateGeos.delete(geo);
      }
    });
    for (const geo of candidateGeos) {
      geo.dispose();
    }
  }

  private async fetchValidBinary(url: string, expectedMimePrefix?: string): Promise<ArrayBuffer | null> {
    try {
      const resolvedUrl = resolvePublicUrl(url);
      const res = await fetch(resolvedUrl, { cache: 'default' });
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) return null;
      if (expectedMimePrefix && contentType && !contentType.startsWith(expectedMimePrefix)) {
        if (!contentType.includes('octet-stream')) return null;
      }
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 16) return null;
      return buffer;
    } catch {
      return null;
    }
  }

  private async acquireMobileGlbSlot(): Promise<void> {
    if (!this.isMobile) return;
    const MAX_CONCURRENT = 2;
    if (this.mobileGlbActive < MAX_CONCURRENT) {
      this.mobileGlbActive++;
      return;
    }
    await new Promise<void>((resolve) => {
      this.mobileGlbWaiters.push(resolve);
    });
    this.mobileGlbActive++;
  }

  private releaseMobileGlbSlot(): void {
    if (!this.isMobile) return;
    this.mobileGlbActive = Math.max(0, this.mobileGlbActive - 1);
    const next = this.mobileGlbWaiters.shift();
    if (next) next();
  }

  /**
   * Downscale oversized textures on mobile devices to fit GPU memory budgets without visible quality loss
   * on 6-inch screens (e.g. 2048x2048 RGBA+Mipmap 21.3MB -> 512x512 1.0MB, saving ~95% VRAM).
   */
  private downscaleTextureForMobile(tex: THREE.Texture, maxDim: number): void {
    if (!this.isMobile) return;
    const img = tex.image as
      | (HTMLImageElement & { close?: () => void })
      | (ImageBitmap & { close?: () => void })
      | HTMLCanvasElement
      | undefined;
    if (!img) return;
    const srcW = (img as HTMLImageElement).naturalWidth || img.width || 0;
    const srcH = (img as HTMLImageElement).naturalHeight || img.height || 0;
    if (srcW <= 0 || srcH <= 0) return;

    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(tex.anisotropy || 1, 2);

    const longest = Math.max(srcW, srcH);
    if (longest <= maxDim) {
      tex.needsUpdate = true;
      return;
    }

    const scale = maxDim / longest;
    const tw = Math.max(32, Math.round(srcW * scale));
    const th = Math.max(32, Math.round(srcH * scale));
    try {
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img as CanvasImageSource, 0, 0, tw, th);
      if (typeof (img as ImageBitmap).close === 'function') {
        try {
          (img as ImageBitmap).close();
        } catch {
          // Ignore already-closed ImageBitmap
        }
      }
      tex.image = canvas;
      tex.needsUpdate = true;
    } catch {
      // Keep original image if canvas draw fails
    }
  }

  private optimizeGlbTexturesForMobile(root: THREE.Object3D, url: string): void {
    if (!this.isMobile) return;
    // Preserve 768px on large hero architectural/focal assets; use 384px on small multi-texture props
    const isHeroSurface = /(hero_house|living_room_shell|fireplace|photo_frame|popup_storybook|vintage_camera|living_room_center_rug)/i.test(
      url
    );
    const maxDim = isHeroSurface ? 768 : 384;
    const visited = new Set<THREE.Texture>();
    const texKeys = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'aoMap',
      'bumpMap',
      'alphaMap',
    ] as const;

    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mats = Array.isArray((obj as THREE.Mesh).material)
        ? ((obj as THREE.Mesh).material as THREE.Material[])
        : [(obj as THREE.Mesh).material as THREE.Material];
      for (const m of mats) {
        if (!m) continue;
        const rec = m as unknown as Record<string, unknown>;
        for (const k of texKeys) {
          const t = rec[k];
          if (t && (t as THREE.Texture).isTexture && !visited.has(t as THREE.Texture)) {
            visited.add(t as THREE.Texture);
            this.downscaleTextureForMobile(t as THREE.Texture, maxDim);
          }
        }
      }
    });
  }

  private async loadImageTexture(url: string, srgb: boolean): Promise<THREE.Texture | null> {
    try {
      const resolvedUrl = resolvePublicUrl(url);
      const res = await fetch(resolvedUrl, { cache: 'default' });
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) return null;

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.decoding = 'async';
        el.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(el);
        };
        el.onerror = (err) => {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        };
        el.src = objectUrl;
      });

      const tex = new THREE.Texture(img);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = this.maxAnisotropy;
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (this.isMobile) {
        this.downscaleTextureForMobile(tex, 512);
      } else {
        tex.needsUpdate = true;
      }
      this.ownedTextures.push(tex);
      return tex;
    } catch {
      return null;
    }
  }

  async loadHDRI(
    kind: 'exterior' | 'interior',
    pmrem: THREE.PMREMGenerator,
    customUrl?: string
  ): Promise<THREE.Texture | null> {
    const url = customUrl ?? `/assets/hdri/${kind}.hdr`;
    const cached = this.hdriCache.get(url);
    if (cached) return cached;

    const promise = (async () => {
      const buf = await this.fetchValidBinary(url);
      if (!buf) {
        this.report.hdri[kind] = 'fallback';
        return null;
      }

      const head = new TextDecoder('ascii').decode(new Uint8Array(buf, 0, Math.min(32, buf.byteLength)));
      if (!head.startsWith('#?')) {
        this.report.hdri[kind] = 'fallback';
        return null;
      }

      try {
        const texData = this.rgbeLoader.parse(buf);
        const eqTex = new THREE.DataTexture(
          texData.data,
          texData.width,
          texData.height,
          THREE.RGBAFormat,
          texData.type
        );
        eqTex.mapping = THREE.EquirectangularReflectionMapping;
        eqTex.minFilter = THREE.LinearFilter;
        eqTex.magFilter = THREE.LinearFilter;
        eqTex.generateMipmaps = false;
        eqTex.flipY = true;
        eqTex.needsUpdate = true;

        const rt = pmrem.fromEquirectangular(eqTex);
        eqTex.dispose();

        this.ownedTextures.push(rt.texture);
        this.report.hdri[kind] = 'loaded';
        return rt.texture;
      } catch {
        this.report.hdri[kind] = 'fallback';
        return null;
      }
    })();

    this.hdriCache.set(url, promise);
    return promise;
  }

  async loadPBRSet(key: PBRMaterialKey): Promise<LoadedPBRTextures | null> {
    const existing = this.pbrSourceCache.get(key);
    if (existing) return existing;

    const base = `/assets/textures/${key}`;
    const promise = (async () => {
      const [map, normalMap, roughnessMap] = await Promise.all([
        this.loadImageTexture(`${base}/diffuse.jpg`, true),
        this.loadImageTexture(`${base}/normal.jpg`, false),
        this.loadImageTexture(`${base}/roughness.jpg`, false),
      ]);

      if (!map && !normalMap && !roughnessMap) {
        this.report.pbrTextures[key] = 'fallback';
        return null;
      }

      this.report.pbrTextures[key] = 'loaded';
      return { map, normalMap, roughnessMap };
    })();

    this.pbrSourceCache.set(key, promise);
    return promise;
  }

  async preloadCorePBR(): Promise<void> {
    const keys: PBRMaterialKey[] = ['brick', 'stone', 'snow', 'snow_road', 'wood_floor'];
    await Promise.all(keys.map((k) => this.loadPBRSet(k)));
  }

  private cloneWithRepeat(src: THREE.Texture, rx: number, ry: number, anisotropy?: number): THREE.Texture {
    const tex = src.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = anisotropy ?? this.maxAnisotropy;
    tex.colorSpace = src.colorSpace;
    tex.needsUpdate = true;
    this.ownedTextures.push(tex);
    return tex;
  }

  upgradeMaterialWithPBR(
    material: THREE.MeshStandardMaterial,
    key: PBRMaterialKey,
    options: PBRUpgradeOptions
  ): Promise<boolean> {
    return this.loadPBRSet(key).then((set) => {
      if (!set) return false;

      if (set.map) {
        material.map = this.cloneWithRepeat(set.map, options.repeatX, options.repeatY, options.anisotropy);
      }
      if (set.normalMap) {
        material.normalMap = this.cloneWithRepeat(set.normalMap, options.repeatX, options.repeatY, options.anisotropy);
        material.normalMapType = THREE.TangentSpaceNormalMap;
        const ns = options.normalScale ?? 0.85;
        material.normalScale.set(ns, ns);
        material.bumpMap = null;
      }
      if (set.roughnessMap) {
        material.roughnessMap = this.cloneWithRepeat(
          set.roughnessMap,
          options.repeatX,
          options.repeatY,
          options.anisotropy
        );
      }
      if (options.colorTint) {
        material.color.set(options.colorTint);
      }
      if (options.roughness !== undefined) {
        material.roughness = options.roughness;
      }
      if (options.metalness !== undefined) {
        material.metalness = options.metalness;
      }
      if (options.envMapIntensity !== undefined) {
        material.envMapIntensity = options.envMapIntensity;
      }
      material.needsUpdate = true;
      return true;
    });
  }

  loadModel(url: string, normalize?: ModelNormalizeOptions): Promise<THREE.Group | null> {
    const task = (async (): Promise<THREE.Group | null> => {
      let templatePromise = this.modelTemplateCache.get(url);
      if (!templatePromise) {
        templatePromise = (async () => {
          const buf = await this.fetchValidBinary(url);
          if (!buf) return null;

          const magic = new DataView(buf).getUint32(0, true);
          if (magic !== GLB_MAGIC) return null;

          await this.acquireMobileGlbSlot();
          try {
            const resolvedUrl = resolvePublicUrl(url);
            const basePath = resolvedUrl.slice(0, resolvedUrl.lastIndexOf('/') + 1);
            const gltf = await this.gltfLoader.parseAsync(buf, basePath);
            this.optimizeGlbTexturesForMobile(gltf.scene, url);
            return gltf.scene;
          } catch {
            return null;
          } finally {
            this.releaseMobileGlbSlot();
          }
        })();
        this.modelTemplateCache.set(url, templatePromise);
      }

      const template = await templatePromise;
      if (!template) return null;

      const instance = template.clone(true);
      if (!normalize) return instance;
      if (normalize.skipNormalize) {
        const castShadow = normalize.castShadow ?? true;
        const receiveShadow = normalize.receiveShadow ?? true;
        const envIntensity = normalize.envMapIntensity;
        instance.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = castShadow;
            mesh.receiveShadow = receiveShadow;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m && 'envMapIntensity' in m && envIntensity !== undefined) {
                (m as THREE.MeshStandardMaterial).envMapIntensity = envIntensity;
              }
            }
          }
        });
        return instance;
      }
      return this.normalizeModel(instance, normalize);
    })();

    if (this.activeLoadBatch && this.suppressAutoBatchTrack === 0) {
      return this.activeLoadBatch.track(task);
    }
    return task;
  }

  normalizeModel(rawModel: THREE.Object3D, opts: ModelNormalizeOptions): THREE.Group {
    const wrapper = new THREE.Group();
    wrapper.name = rawModel.name ? `${rawModel.name}_normalized` : 'normalized_glb';

    const inner = new THREE.Group();
    inner.add(rawModel);
    if (opts.rotationX) inner.rotation.x = opts.rotationX;
    if (opts.rotationY) inner.rotation.y = opts.rotationY;
    if (opts.rotationZ) inner.rotation.z = opts.rotationZ;

    inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner);
    const size = new THREE.Vector3();
    box.getSize(size);

    const safeX = Math.max(1e-5, size.x);
    const safeY = Math.max(1e-5, size.y);
    const safeZ = Math.max(1e-5, size.z);
    const maxDim = Math.max(safeX, safeY, safeZ);

    if (opts.exactBox) {
      inner.scale.set(opts.exactBox[0] / safeX, opts.exactBox[1] / safeY, opts.exactBox[2] / safeZ);
    } else {
      let scale = 1.0;
      if (opts.targetHeight !== undefined) {
        scale = opts.targetHeight / safeY;
      } else if (opts.targetDepth !== undefined) {
        scale = opts.targetDepth / safeZ;
      } else if (opts.targetWidth !== undefined) {
        scale = opts.targetWidth / safeX;
      } else if (opts.maxExtent !== undefined) {
        scale = opts.maxExtent / maxDim;
      }

      if (opts.maxExtent !== undefined && maxDim * scale > opts.maxExtent) {
        scale = opts.maxExtent / maxDim;
      }
      if (opts.targetWidth !== undefined && safeX * scale > opts.targetWidth * 1.18) {
        scale = Math.min(scale, (opts.targetWidth * 1.18) / safeX);
      }
      inner.scale.setScalar(scale);
    }

    inner.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(inner);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);

    const alignY = opts.alignY ?? 'ground';
    let shiftY = -scaledBox.min.y;
    if (alignY === 'center') shiftY = -center.y;
    else if (alignY === 'top') shiftY = -scaledBox.max.y;

    inner.position.set(-center.x, shiftY, -center.z);
    if (opts.offset) {
      inner.position.x += opts.offset[0];
      inner.position.y += opts.offset[1];
      inner.position.z += opts.offset[2];
    }

    const castShadow = opts.castShadow ?? true;
    const receiveShadow = opts.receiveShadow ?? true;
    const envIntensity = opts.envMapIntensity;

    inner.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && 'envMapIntensity' in m && envIntensity !== undefined) {
            (m as THREE.MeshStandardMaterial).envMapIntensity = envIntensity;
          }
        }
      }
    });

    wrapper.add(inner);
    return wrapper;
  }

  mountModelSlot(
    slotKey: ModelSlotKey,
    parentGroup: THREE.Group,
    fallbackVisual: THREE.Object3D | null,
    overrideNormalize?: Partial<ModelNormalizeOptions>,
    onMounted?: (model: THREE.Group) => void
  ): Promise<THREE.Group | null> {
    return this.runTracked(async () => {
      const spec = MODEL_SLOT_SPECS[slotKey];
      const normOpts: ModelNormalizeOptions = { ...spec.normalize, ...overrideNormalize };

      const model = await this.loadModel(spec.url, normOpts);
      if (!model) {
        if (!this.report.models[slotKey]) {
          this.report.models[slotKey] = 'fallback';
        }
        return null;
      }

      model.name = `glb_slot_${slotKey}`;
      parentGroup.add(model);
      if (fallbackVisual) {
        fallbackVisual.visible = false;
      }
      this.report.models[slotKey] = 'loaded';
      onMounted?.(model);
      if (fallbackVisual) {
        this.safelyPruneVisualFallback(fallbackVisual, parentGroup);
      }
      return model;
    });
  }

  getStatusReport(): AssetStatusReport {
    return {
      hdri: { ...this.report.hdri },
      pbrTextures: { ...this.report.pbrTextures },
      models: { ...this.report.models },
    };
  }

  dispose(): void {
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures = [];
    this.pbrSourceCache.clear();
    this.modelTemplateCache.clear();
    this.hdriCache.clear();
    this.dracoLoader.dispose();
  }
}
