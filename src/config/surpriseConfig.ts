export type VoucherRarity = 'N' | 'R' | 'SR' | 'SSR';
export type FortuneRarity = VoucherRarity;

export type FortuneEmblem =
  | 'cocoa'
  | 'fireplace'
  | 'gingerbread'
  | 'holly'
  | 'vinyl'
  | 'snowflake'
  | 'train'
  | 'clock'
  | 'reindeer'
  | 'nutcracker'
  | 'aurora'
  | 'star';

export const FORTUNE_EMBLEM_META: Record<FortuneEmblem, { label: string; shortTag: string }> = {
  cocoa: { label: '棉花糖热可可', shortTag: 'COCOA' },
  fireplace: { label: '壁炉橡木暖火', shortTag: 'HEARTH' },
  gingerbread: { label: '肉桂姜饼屋', shortTag: 'COOKIE' },
  holly: { label: '冬青红果花环', shortTag: 'HOLLY' },
  vinyl: { label: '1956 复古黑胶', shortTag: 'VINYL' },
  snowflake: { label: '六角初雪晶格', shortTag: 'SNOW' },
  train: { label: '绕树蒸汽小火车', shortTag: 'TRAIN' },
  clock: { label: '平安夜零点座钟', shortTag: 'CLOCK' },
  reindeer: { label: '星夜踏雪驯鹿', shortTag: 'DEER' },
  nutcracker: { label: '胡桃夹子护卫', shortTag: 'GUARD' },
  aurora: { label: '北境冬夜极光', shortTag: 'AURORA' },
  star: { label: '平安夜奇迹之星', shortTag: 'STAR' },
};

const VALID_EMBLEMS = new Set<FortuneEmblem>(Object.keys(FORTUNE_EMBLEM_META) as FortuneEmblem[]);

export interface VoucherTemplate {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  rarity: VoucherRarity;
  serialPrefix: string;
  stampText: string;
  validRule: string;
  emblem?: FortuneEmblem;
  triviaNote?: string;
}

export type FortuneCardTemplate = VoucherTemplate;

export interface FinaleLetterConfig {
  heading: string;
  greeting: string;
  paragraphs: string[];
  ps: string;
  signature: string;
  dateLabel: string;
}

export interface SurpriseConfig {
  recipientName: string;
  recipientPetName: string;
  senderName: string;
  anniversaryTag: string;
  galaxyWords: string[];
  snowmanTaunts: string[];
  catQuips: string[];
  letter: FinaleLetterConfig;
  vouchers: VoucherTemplate[];
}

export const RARITY_META: Record<
  VoucherRarity,
  { label: string; shortLabel: string; stars: string; accent: string; glow: string }
> = {
  N: {
    label: '暖冬小吉 · N',
    shortLabel: 'N · 暖冬',
    stars: '★',
    accent: '#98bfa6',
    glow: 'rgba(130, 198, 155, 0.34)',
  },
  R: {
    label: '雪夜佳运 · R',
    shortLabel: 'R · 佳运',
    stars: '★★',
    accent: '#8cbce8',
    glow: 'rgba(134, 188, 240, 0.40)',
  },
  SR: {
    label: '极光奇遇 · SR',
    shortLabel: 'SR · 奇遇',
    stars: '★★★',
    accent: '#e8a4bc',
    glow: 'rgba(238, 150, 184, 0.48)',
  },
  SSR: {
    label: '平安夜奇迹 · SSR',
    shortLabel: 'SSR · 奇迹',
    stars: '✦ ★★★★ ✦',
    accent: '#f7d57c',
    glow: 'rgba(247, 213, 124, 0.68)',
  },
};

/**
 * ============================================================================
 * 🎄 1956 圣诞小屋 · 个性化定制主配置文件（复刻必改！）
 * ----------------------------------------------------------------------------
 * 想要送给对象、家人或朋友？直接修改下方 `DEFAULT_SURPRISE_CONFIG` 中的内容即可：
 *   1. recipientName / recipientPetName / senderName：收信人称呼、昵称与落款
 *   2. galaxyWords：水晶球圣诞树粒子星河里拼出的英文祝福词（建议 1~3 个短语）
 *   3. snowmanTaunts：户外扔雪球打雪人时的趣味吐槽弹幕
 *   4. catQuips：室内撸小橘猫时的可爱互动台词
 *   5. letter：最终平安夜终章长信（支持任意分段，最后可一键保存长图留念）
 *   6. vouchers：12 张圣诞拉炮幸运签池（可按喜好改成“专属兑换券 / 心愿券”）
 * ============================================================================
 */
const STORAGE_KEY = 'xmas1956_surprise_config_v2';
const LEGACY_STORAGE_KEY = 'xmas1956_surprise_config_v1';

const LEGACY_DEFAULT_RECIPIENTS = new Set<string>(['亲爱的朋友']);
const LEGACY_DEFAULT_SENDERS = new Set<string>(['Elm Street 1956 圣诞小屋']);

export const DEFAULT_SURPRISE_CONFIG: SurpriseConfig = {
  // 👇 1. 修改收信人称呼与寄信人落款
  recipientName: '亲爱的你',
  recipientPetName: '旅人',
  senderName: '挂念着你的人',
  anniversaryTag: 'ELM STREET · 平安夜冬夜来信',

  // 👇 2. 水晶球粒子圣诞树星河文字（建议全大写英文或数字，每条不超过 14 字符）
  galaxyWords: ['MERRY XMAS', 'WINTER MAGIC', 'STAY WARM'],

  // 👇 3. 户外打雪仗击中雪人时的随机吐槽弹幕
  snowmanTaunts: [
    '哎哟！这颗雪球准头也太好了吧！',
    '喂喂喂，胡萝卜鼻子要歪掉啦！',
    '再砸一颗我就要把帽檐压低抗议咯！',
    '哈哈，好一场畅快淋漓的冬夜雪仗！',
  ],

  // 👇 4. 室内点击小橘猫时的随机互动气泡
  catQuips: [
    '喵呜！那个亮晶晶的小红点为什么永远抓不到！',
    '嘘——它趁你不注意偷偷舔了一口姜饼人的糖霜！',
    '小火车开过来了，橘座吓得原地炸成了一颗毛绒海胆！',
    '烤着壁炉火光，这只猫已经幸福地融化成一张热乎乎的呼噜猫饼～',
    '胡桃夹子吹响了捉贼警哨，小橘猫假装什么都没干地舔了舔爪子。',
  ],

  // 👇 5. 平安夜终章长信（可自由修改标题、正文段落、附言与落款）
  letter: {
    heading: '致冬夜推门而入的你',
    greeting: '亲爱的你：',
    paragraphs: [
      '欢迎来到 1956 年的榆树街冬夜小屋。窗外正落着细碎安静的初雪，壁炉里的橡木柴火刚刚燃到最温柔的温度，桌上的肉桂热可可还冒着淡淡甜香。',
      '这一年走过春夏秋冬，或许有过忙碌赶路的疲惫，也有过独自硬扛的小小委屈。今晚什么都不用多想，把风雪和烦心事都留在门外，在壁炉火光旁慢慢暖暖手吧。',
      '这间小屋里的每一盏彩灯、每一段老唱片旋律、每一张抽出的幸运签，都藏着一份真挚的心意——愿你被稳稳接住，也被世界温柔相待。',
      '往后的日子还很长，愿我们都能不慌不忙地走向更好的明天，在每一个寒冷的冬夜里，永远有一盏为你留着的暖灯。',
      '圣诞快乐，岁岁常欢愉，年年皆胜意！',
    ],
    ps: 'P.S. 今夜拉响圣诞拉炮收下的每一张冬夜幸运签，都已盖上 1956 平安夜星光印记，随时可以导出长图珍藏留念。',
    signature: '永远祝你平安喜乐',
    dateLabel: '写于冬夜壁炉旁 · Dec 24',
  },
  vouchers: [
    {
      id: 'f_cocoa',
      title: '热可可与绵密棉花糖签',
      subtitle: 'Velvet Cocoa Warmth · No.01',
      detail: '愿这一整个冬天，你都能在刚好的时刻捧住一杯温热。急着赶路的日子不必逞强，偶尔慢下来吹散热气，本身就是一件值得被温柔对待的事。',
      rarity: 'N',
      serialPrefix: 'COCOA',
      stampText: '暖冬已签收',
      validRule: '幸运小物 · 肉桂热可可',
      emblem: 'cocoa',
      triviaNote: '今夜小仪式：泡一杯热可可、红茶或温牛奶，什么也不刷，静静暖手三分钟。',
    },
    {
      id: 'f_hearth',
      title: '壁炉橡木噼啪安眠签',
      subtitle: 'Crackling Oak Hearth · No.02',
      detail: '窗外雪落得再紧，屋里的橡木炉火始终替你留着一团暖融融的橘红。愿你今夜把一整年的疲惫放在门外，一觉睡到自然醒，梦里连风都是软的。',
      rarity: 'N',
      serialPrefix: 'HEARTH',
      stampText: '炉火常明',
      validRule: '幸运小物 · 杉木松果',
      emblem: 'fireplace',
      triviaNote: '1956 圣诞冷知识：传统英美平安夜会点燃一块“圣诞原木”，人们相信留下一小块木炭能护佑来年安稳。',
    },
    {
      id: 'f_gingerbread',
      title: '肉桂姜饼屋甜蜜签',
      subtitle: 'Spiced Gingerbread Crumb · No.03',
      detail: '生活偶尔有点微苦也没关系，像刚出炉的肉桂姜饼一样，咬下去先是温暖辛香，后调全是不动声色的甜。愿你近期遇到的小插曲，最后都变成嘴角上扬的彩蛋。',
      rarity: 'N',
      serialPrefix: 'SWEET',
      stampText: '甜意满格',
      validRule: '幸运小物 · 姜饼小人',
      emblem: 'gingerbread',
      triviaNote: '1956 圣诞冷知识：姜饼屋风潮源于格林童话《糖果屋》，50 年代美国家庭最爱用糖霜描出屋檐垂雪。',
    },
    {
      id: 'f_holly',
      title: '冬青红果门环守护签',
      subtitle: 'Holly & Pine Wreath · No.04',
      detail: '常青的冷杉枝与饱经霜雪依然透亮的红果，正安安静静守在门环上。愿所有繁琐的忧虑都被挡在风雪之外，留下来的每一天都轻盈、清朗、平安顺遂。',
      rarity: 'N',
      serialPrefix: 'HOLLY',
      stampText: '平安顺遂',
      validRule: '幸运小物 · 冬青红果',
      emblem: 'holly',
      triviaNote: '今夜小仪式：把最近一件让你拧巴的小事随手写下来折好，留给明早的阳光去融化。',
    },
    {
      id: 'f_vinyl',
      title: '黑胶唱针慢调悠扬签',
      subtitle: '1956 Vinyl Groove · No.05',
      detail: '唱针轻落时的细微沙沙声，提醒着美好的事从来不怕晚一点。你一直在认真打磨的节奏与心意，很快会迎来合拍的回响，像老唱片里最耐听的那一段副歌。',
      rarity: 'R',
      serialPrefix: 'VINYL',
      stampText: '佳音将至',
      validRule: '幸运小物 · 33转黑胶',
      emblem: 'vinyl',
      triviaNote: '1956 圣诞冷知识：1956 年正值黑胶 LP 黄金时代，Nat King Cole 的《The Christmas Song》几乎回荡在每条雪街。',
    },
    {
      id: 'f_snowflake',
      title: '六角初雪顺心如意签',
      subtitle: 'First Snowfall Charm · No.06',
      detail: '千万片雪花各自走过云端不同的轨迹，却依然轻巧地落成一场完整的冬夜童话。不必拿别人的速度丈量自己，你的步伐自带最舒服的风景与好消息。',
      rarity: 'R',
      serialPrefix: 'SNOW',
      stampText: '万事胜意',
      validRule: '幸运小物 · 绒毛手套',
      emblem: 'snowflake',
      triviaNote: '1956 圣诞冷知识：因云层温度与湿度瞬息万变，几乎每片落雪都有独一无二的六角晶格，宛如冬夜手写信。',
    },
    {
      id: 'f_train',
      title: '绕树蒸汽小火车顺风签',
      subtitle: 'Pine Express Line · No.07',
      detail: '一声清亮的铜铃与轻烟过后，树下的迷你蒸汽列车稳稳启程。愿你接下来要奔赴的每一段旅程、每一个计划与新起点，都绿灯常亮、顺风顺水。',
      rarity: 'R',
      serialPrefix: 'TRAIN',
      stampText: '一路顺风',
      validRule: '幸运小物 · 黄铜车票',
      emblem: 'train',
      triviaNote: '1956 圣诞冷知识：1950 年代客厅圣诞树下铺一圈迷你铁皮蒸汽列车，是无数家庭最难忘的节日起点。',
    },
    {
      id: 'f_clock',
      title: '零点复古座钟好时光签',
      subtitle: 'Midnight Chime Keepsake · No.08',
      detail: '当壁炉台上的黄铜座钟敲响十二下，旧岁的遗憾便温和地翻了页。愿新的一段光阴待你格外宽厚，把更多不期而遇的松弛与欢喜排进你的日程。',
      rarity: 'R',
      serialPrefix: 'CLOCK',
      stampText: '岁月温柔',
      validRule: '幸运小物 · 鎏金怀表',
      emblem: 'clock',
      triviaNote: '今夜小仪式：睡前给今年一直认真生活的自己说一声谢谢，再许一个不慌不忙的新年愿望。',
    },
    {
      id: 'f_reindeer',
      title: '踏雪驯鹿星夜好消息签',
      subtitle: 'Starlit Reindeer Post · No.09',
      detail: '清脆的银铃已经掠过松林梢头——一份你期待已久的回音、一次久别重逢或一桩让你眼前一亮的小确幸，正乘着星夜邮差一路踏雪赶来。',
      rarity: 'SR',
      serialPrefix: 'DEER',
      stampText: '喜讯在途',
      validRule: '幸运小物 · 银色雪铃',
      emblem: 'reindeer',
      triviaNote: '1956 圣诞冷知识：圣诞拉炮诞生于 1847 年的伦敦糖果店，拉响时的“啪”声象征把旧岁阴霾一并震散。',
    },
    {
      id: 'f_nutcracker',
      title: '胡桃夹子勇气护卫签',
      subtitle: 'Tin Soldier Courage · No.10',
      detail: '茶几旁的胡桃夹子士兵正为你行礼致敬：你比自己想象中更笃定、更有力量。大胆去迈出那一步吧，雪夜里的勇气总会被温柔接住。',
      rarity: 'SR',
      serialPrefix: 'GUARD',
      stampText: '无畏前行',
      validRule: '幸运小物 · 鎏金徽章',
      emblem: 'nutcracker',
      triviaNote: '1956 圣诞冷知识：欧洲传统里，胡桃夹子木偶象征守护家宅与驱散厄运，总是挺直脊梁站岗到天明。',
    },
    {
      id: 'f_aurora',
      title: '北境极光奇遇闪烁签',
      subtitle: 'Northern Lights Encounter · No.11',
      detail: '抬头看！一缕罕见的翡翠与琥珀极光正越过 1956 年的屋脊倾泻而下。它预示着一段打破平淡的闪光奇遇——保持好奇，属于你的高光时刻正在路上。',
      rarity: 'SR',
      serialPrefix: 'AURORA',
      stampText: '奇遇将临',
      validRule: '幸运小物 · 极光玻璃珠',
      emblem: 'aurora',
      triviaNote: '今夜小仪式：推开一扇窗或抬头望一眼夜空，感受几秒微凉清澈的冬夜空气，把心事交给星河保管。',
    },
    {
      id: 'f_ssr_miracle',
      title: '1956 平安夜伯利恒奇迹星签',
      subtitle: '1956 Christmas Miracle · SSR',
      detail: '这是整间圣诞小屋最稀有的鎏金传说签：愿这一束跨越冬夜的星光为你长明，愿你所有认真许下的心愿，都在来年的某个晴朗午后悄然成真，岁岁常欢愉，年年皆胜意。',
      rarity: 'SSR',
      serialPrefix: 'MIRACLE',
      stampText: '奇迹常伴',
      validRule: '传说珍藏 · 四季顺遂',
      emblem: 'star',
      triviaNote: '1956 平安夜传说签：树梢顶星象征冬夜里永不熄灭的盼望，把它珍藏在签册里，带走一整年的温柔好运。',
    },
  ],
};

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function sanitizeVoucher(raw: Partial<VoucherTemplate>, fallback: VoucherTemplate, idx: number): VoucherTemplate {
  const rarity: VoucherRarity =
    raw.rarity === 'N' || raw.rarity === 'R' || raw.rarity === 'SR' || raw.rarity === 'SSR'
      ? raw.rarity
      : fallback.rarity;
  const emblem: FortuneEmblem =
    typeof raw.emblem === 'string' && VALID_EMBLEMS.has(raw.emblem as FortuneEmblem)
      ? (raw.emblem as FortuneEmblem)
      : fallback.emblem ?? 'star';
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : fallback.id || `f_custom_${idx + 1}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallback.title,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim() : fallback.subtitle,
    detail: typeof raw.detail === 'string' && raw.detail.trim() ? raw.detail.trim() : fallback.detail,
    rarity,
    serialPrefix:
      typeof raw.serialPrefix === 'string' && raw.serialPrefix.trim()
        ? raw.serialPrefix.trim().toUpperCase().slice(0, 8)
        : fallback.serialPrefix,
    stampText: typeof raw.stampText === 'string' && raw.stampText.trim() ? raw.stampText.trim() : fallback.stampText,
    validRule: typeof raw.validRule === 'string' && raw.validRule.trim() ? raw.validRule.trim() : fallback.validRule,
    emblem,
    triviaNote:
      typeof raw.triviaNote === 'string' && raw.triviaNote.trim()
        ? raw.triviaNote.trim()
        : fallback.triviaNote ?? '1956 平安夜小仪式：在温暖灯火旁深呼吸，收下这一份专属冬夜好运。',
  };
}

function mergeSurpriseConfig(raw: unknown): SurpriseConfig {
  const base = deepClone(DEFAULT_SURPRISE_CONFIG);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<SurpriseConfig>;

  if (typeof obj.recipientName === 'string' && obj.recipientName.trim()) {
    base.recipientName = obj.recipientName.trim();
  }
  if (typeof obj.recipientPetName === 'string' && obj.recipientPetName.trim()) {
    base.recipientPetName = obj.recipientPetName.trim();
  }
  if (typeof obj.senderName === 'string' && obj.senderName.trim()) {
    base.senderName = obj.senderName.trim();
  }
  if (typeof obj.anniversaryTag === 'string' && obj.anniversaryTag.trim()) {
    base.anniversaryTag = obj.anniversaryTag.trim();
  }
  if (Array.isArray(obj.galaxyWords)) {
    const cleaned = obj.galaxyWords.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.length > 0) base.galaxyWords = cleaned.slice(0, 5);
  }
  if (Array.isArray(obj.snowmanTaunts)) {
    const cleaned = obj.snowmanTaunts.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.length > 0) base.snowmanTaunts = cleaned.slice(0, 12);
  }
  if (Array.isArray(obj.catQuips)) {
    const cleaned = obj.catQuips.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.length > 0) base.catQuips = cleaned.slice(0, 12);
  }
  if (obj.letter && typeof obj.letter === 'object') {
    const l = obj.letter;
    if (typeof l.heading === 'string' && l.heading.trim()) base.letter.heading = l.heading.trim();
    if (typeof l.greeting === 'string' && l.greeting.trim()) base.letter.greeting = l.greeting.trim();
    if (Array.isArray(l.paragraphs)) {
      const ps = l.paragraphs.map((p) => String(p).trim()).filter(Boolean);
      if (ps.length > 0) base.letter.paragraphs = ps;
    }
    if (typeof l.ps === 'string') base.letter.ps = l.ps.trim();
    if (typeof l.signature === 'string' && l.signature.trim()) base.letter.signature = l.signature.trim();
    if (typeof l.dateLabel === 'string' && l.dateLabel.trim()) base.letter.dateLabel = l.dateLabel.trim();
  }
  if (Array.isArray(obj.vouchers) && obj.vouchers.length > 0) {
    base.vouchers = obj.vouchers.map((item, idx) => {
      const fb =
        DEFAULT_SURPRISE_CONFIG.vouchers[idx % DEFAULT_SURPRISE_CONFIG.vouchers.length] ??
        DEFAULT_SURPRISE_CONFIG.vouchers[0];
      return sanitizeVoucher(item ?? {}, fb, idx);
    });
  }

  return base;
}

type ConfigListener = (config: SurpriseConfig) => void;

let cachedConfig: SurpriseConfig | null = null;
const configListeners = new Set<ConfigListener>();

function loadFromStorage(): SurpriseConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return mergeSurpriseConfig(JSON.parse(raw));
    }
    // 平滑迁移旧版 v1 配置：保留用户可能手动填写的非默认称呼与彩蛋语录，彻底刷新为新版 12 款圣诞拉炮幸运签与通用冬夜长信
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<SurpriseConfig>;
      const migrated = deepClone(DEFAULT_SURPRISE_CONFIG);
      if (
        typeof legacy?.recipientName === 'string' &&
        legacy.recipientName.trim() &&
        !LEGACY_DEFAULT_RECIPIENTS.has(legacy.recipientName.trim())
      ) {
        migrated.recipientName = legacy.recipientName.trim();
      }
      if (
        typeof legacy?.senderName === 'string' &&
        legacy.senderName.trim() &&
        !LEGACY_DEFAULT_SENDERS.has(legacy.senderName.trim())
      ) {
        migrated.senderName = legacy.senderName.trim();
      }
      if (Array.isArray(legacy?.snowmanTaunts) && legacy.snowmanTaunts.length > 0) {
        migrated.snowmanTaunts = legacy.snowmanTaunts.map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
      }
      if (Array.isArray(legacy?.catQuips) && legacy.catQuips.length > 0) {
        migrated.catQuips = legacy.catQuips.map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
      }
      persistConfig(migrated);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return migrated;
    }
    return deepClone(DEFAULT_SURPRISE_CONFIG);
  } catch {
    return deepClone(DEFAULT_SURPRISE_CONFIG);
  }
}

function persistConfig(cfg: SurpriseConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

function emitConfig(): void {
  const snap = getSurpriseConfig();
  configListeners.forEach((cb) => cb(snap));
}

export function getSurpriseConfig(): SurpriseConfig {
  if (!cachedConfig) {
    cachedConfig = loadFromStorage();
  }
  return deepClone(cachedConfig);
}

export function updateSurpriseConfig(next: Partial<SurpriseConfig>): SurpriseConfig {
  const current = getSurpriseConfig();
  const merged = mergeSurpriseConfig({
    ...current,
    ...next,
    letter: next.letter ? { ...current.letter, ...next.letter } : current.letter,
    vouchers: next.vouchers ?? current.vouchers,
  });
  cachedConfig = merged;
  persistConfig(merged);
  emitConfig();
  return deepClone(merged);
}

export function resetSurpriseConfig(): SurpriseConfig {
  cachedConfig = deepClone(DEFAULT_SURPRISE_CONFIG);
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
  emitConfig();
  return deepClone(cachedConfig);
}

export function exportSurpriseConfigJson(): string {
  return JSON.stringify(getSurpriseConfig(), null, 2);
}

export function importSurpriseConfigJson(rawJson: string): { ok: boolean; error?: string; config?: SurpriseConfig } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '配置 JSON 格式不正确，请检查是否完整粘贴。' };
    }
    const merged = mergeSurpriseConfig(parsed);
    cachedConfig = merged;
    persistConfig(merged);
    emitConfig();
    return { ok: true, config: deepClone(merged) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `JSON 解析失败：${err.message}` : 'JSON 解析失败',
    };
  }
}

export function subscribeSurpriseConfig(listener: ConfigListener): () => void {
  configListeners.add(listener);
  listener(getSurpriseConfig());
  return () => configListeners.delete(listener);
}
