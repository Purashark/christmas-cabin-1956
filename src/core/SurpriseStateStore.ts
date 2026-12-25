import {
  getSurpriseConfig,
  type FortuneEmblem,
  type VoucherRarity,
  type VoucherTemplate,
} from '../config/surpriseConfig';

export type BlindBoxTier = 'standard' | 'golden' | 'ssr';
export type CrackerTier = BlindBoxTier;

export interface PendingBlindBox {
  id: string;
  source: string;
  flavorNote: string;
  tier: BlindBoxTier;
  obtainedAt: number;
}
export type PendingCracker = PendingBlindBox;

export interface OwnedVoucher {
  instanceId: string;
  templateId: string;
  title: string;
  subtitle: string;
  detail: string;
  rarity: VoucherRarity;
  serialCode: string;
  stampText: string;
  validRule: string;
  emblem?: FortuneEmblem;
  triviaNote?: string;
  source: string;
  obtainedAt: number;
  redeemedAt?: number;
}
export type OwnedFortuneCard = OwnedVoucher;

export interface SurpriseStateSnapshot {
  starWish: number;
  pendingBoxes: PendingBlindBox[];
  unlockedVouchers: OwnedVoucher[];
  milestones: Record<string, number>;
  openedCount: number;
  finaleUnlocked: boolean;
  finaleWatched: boolean;
  stockingShakeUsed: boolean;
}

export interface StarWishAwardResult {
  added: number;
  total: number;
  crossedFinale: boolean;
  bonusBox: PendingBlindBox | null;
}

export interface BlindBoxOpenResult {
  box: PendingBlindBox;
  voucher: OwnedVoucher;
  isNew: boolean;
  isSSR: boolean;
  justUnlockedFinale: boolean;
}

type StateListener = (snapshot: SurpriseStateSnapshot) => void;

const STORAGE_KEY = 'xmas1956_surprise_state_v2';
const LEGACY_STORAGE_KEY = 'xmas1956_surprise_state_v1';
const WISH_MILESTONE_THRESHOLDS = [25, 50, 75, 100] as const;

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createWelcomeBox(): PendingBlindBox {
  return {
    id: uid('cracker_welcome'),
    source: '1956 平安夜迎新圣诞拉炮',
    flavorNote: '刚踏入榆树街雪夜，一支系着松绿丝绒带的复古圣诞拉炮正静静等你拉响第一份冬夜好运。',
    tier: 'standard',
    obtainedAt: Date.now(),
  };
}

function sanitizeLegacyBoxText(text: string, fallback: string): string {
  const cleaned = text
    .replace(/甜宠盲盒/g, '圣诞拉炮')
    .replace(/甜宠空投礼盒/g, '星夜空投拉炮')
    .replace(/甜宠礼盒/g, '圣诞拉炮')
    .replace(/鎏金盲盒/g, '鎏金圣诞拉炮')
    .replace(/盲盒/g, '圣诞拉炮')
    .replace(/拉下丝带看看里面藏着哪份偏爱吧/g, '轻轻拉响它，拆出一份 1956 冬夜幸运签吧')
    .replace(/等你拆开第一份偏爱/g, '等你拉响第一份冬夜好运')
    .replace(/兑现券/g, '幸运签')
    .trim();
  return cleaned || fallback;
}

function createInitialState(): SurpriseStateSnapshot {
  return {
    starWish: 0,
    pendingBoxes: [createWelcomeBox()],
    unlockedVouchers: [],
    milestones: {},
    openedCount: 0,
    finaleUnlocked: false,
    finaleWatched: false,
    stockingShakeUsed: false,
  };
}

function cloneSnapshot(s: SurpriseStateSnapshot): SurpriseStateSnapshot {
  return {
    starWish: s.starWish,
    pendingBoxes: s.pendingBoxes.map((b) => ({ ...b })),
    unlockedVouchers: s.unlockedVouchers.map((v) => ({ ...v })),
    milestones: { ...s.milestones },
    openedCount: s.openedCount,
    finaleUnlocked: s.finaleUnlocked,
    finaleWatched: s.finaleWatched,
    stockingShakeUsed: s.stockingShakeUsed,
  };
}

export class SurpriseStateStore {
  private state: SurpriseStateSnapshot;
  private listeners = new Set<StateListener>();

  constructor() {
    this.state = this.load();
  }

  private load(): SurpriseStateSnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return this.parseV2State(JSON.parse(raw) as Partial<SurpriseStateSnapshot>);
      }

      // 平滑迁移旧版 v1 存档：保留星愿值与终章解锁进度，将已拆过的旧兑现券等额折算成待拉新圣诞拉炮
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const migrated = this.migrateLegacyV1State(JSON.parse(legacyRaw) as Partial<SurpriseStateSnapshot>);
        this.persist(migrated);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        return migrated;
      }

      const fresh = createInitialState();
      this.persist(fresh);
      return fresh;
    } catch {
      return createInitialState();
    }
  }

  private parseV2State(parsed: Partial<SurpriseStateSnapshot>): SurpriseStateSnapshot {
    const starWish = Math.max(0, Math.min(100, Number(parsed.starWish) || 0));
    const pendingBoxes = Array.isArray(parsed.pendingBoxes)
      ? parsed.pendingBoxes.filter((b): b is PendingBlindBox => Boolean(b && typeof b.id === 'string'))
      : [];
    const unlockedVouchers = Array.isArray(parsed.unlockedVouchers)
      ? parsed.unlockedVouchers.filter((v): v is OwnedVoucher => Boolean(v && typeof v.instanceId === 'string'))
      : [];
    const milestones =
      parsed.milestones && typeof parsed.milestones === 'object' ? { ...parsed.milestones } : {};
    const openedCount = Math.max(0, Number(parsed.openedCount) || unlockedVouchers.length);
    const hasSSR = unlockedVouchers.some((v) => v.rarity === 'SSR');
    return {
      starWish,
      pendingBoxes,
      unlockedVouchers,
      milestones,
      openedCount,
      finaleUnlocked: Boolean(parsed.finaleUnlocked) || starWish >= 100 || hasSSR,
      finaleWatched: Boolean(parsed.finaleWatched),
      stockingShakeUsed: Boolean(parsed.stockingShakeUsed),
    };
  }

  private migrateLegacyV1State(parsed: Partial<SurpriseStateSnapshot>): SurpriseStateSnapshot {
    const starWish = Math.max(0, Math.min(100, Number(parsed.starWish) || 0));
    const milestones =
      parsed.milestones && typeof parsed.milestones === 'object' ? { ...parsed.milestones } : {};

    const oldPending = Array.isArray(parsed.pendingBoxes)
      ? parsed.pendingBoxes.filter((b): b is PendingBlindBox => Boolean(b && typeof b.id === 'string'))
      : [];
    const oldUnlocked = Array.isArray(parsed.unlockedVouchers)
      ? parsed.unlockedVouchers.filter((v): v is OwnedVoucher => Boolean(v && typeof v.instanceId === 'string'))
      : [];

    const migratedPending: PendingBlindBox[] = oldPending.map((b) => ({
      id: uid('cracker_mig'),
      source: sanitizeLegacyBoxText(b.source || '', '1956 平安夜圣诞拉炮'),
      flavorNote: sanitizeLegacyBoxText(
        b.flavorNote || '',
        '来自 1956 圣诞小屋的复古拉炮，轻轻拉响收下属于今夜的冬夜幸运签吧！'
      ),
      tier: b.tier === 'ssr' || b.tier === 'golden' ? b.tier : 'standard',
      obtainedAt: Number(b.obtainedAt) || Date.now(),
    }));

    // 将旧档已拆出的兑现券按原品级等额折算为待拉新圣诞拉炮
    for (const oldV of oldUnlocked) {
      const convertedTier: BlindBoxTier =
        oldV.rarity === 'SSR' ? 'ssr' : oldV.rarity === 'SR' ? 'golden' : 'standard';
      migratedPending.push({
        id: uid('cracker_conv'),
        source:
          convertedTier === 'ssr'
            ? '旧藏换领 · 平安夜传说金箔拉炮'
            : convertedTier === 'golden'
            ? '旧藏换领 · 鎏金星愿圣诞拉炮'
            : '旧藏换领 · 1956 复古圣诞拉炮',
        flavorNote: '已保留你的星愿与探索进度，并将旧版藏品等额换领为全新圣诞拉炮，拉响它解锁 1956 冬夜幸运签吧！',
        tier: convertedTier,
        obtainedAt: Number(oldV.obtainedAt) || Date.now(),
      });
    }

    if (migratedPending.length === 0) {
      migratedPending.push(createWelcomeBox());
    }

    const hasOldSSR = oldUnlocked.some((v) => v.rarity === 'SSR');
    return {
      starWish,
      pendingBoxes: migratedPending,
      unlockedVouchers: [],
      milestones,
      openedCount: 0,
      finaleUnlocked: Boolean(parsed.finaleUnlocked) || starWish >= 100 || hasOldSSR,
      finaleWatched: Boolean(parsed.finaleWatched),
      stockingShakeUsed: Boolean(parsed.stockingShakeUsed),
    };
  }

  private persist(target: SurpriseStateSnapshot = this.state): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    } catch {
      // ignore storage errors
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  getSnapshot(): SurpriseStateSnapshot {
    return cloneSnapshot(this.state);
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  /**
   * 累加星愿值；若提供 milestoneKey + maxClaims，可防止单一动作无限制刷满。
   * 每跨越 25 / 50 / 75 / 100 星愿里程碑自动补发一支圣诞拉炮（100% 必送 SSR 平安夜传说金箔拉炮）。
   */
  awardStarWish(
    delta: number,
    sourceLabel: string,
    options?: { milestoneKey?: string; maxClaims?: number; silentBox?: boolean }
  ): StarWishAwardResult {
    const safeDelta = Math.max(0, Math.round(delta));
    if (safeDelta <= 0) {
      return { added: 0, total: this.state.starWish, crossedFinale: false, bonusBox: null };
    }

    if (options?.milestoneKey) {
      const prevCount = this.state.milestones[options.milestoneKey] ?? 0;
      const limit = options.maxClaims ?? 1;
      if (prevCount >= limit) {
        return { added: 0, total: this.state.starWish, crossedFinale: false, bonusBox: null };
      }
      this.state.milestones[options.milestoneKey] = prevCount + 1;
    }

    const before = this.state.starWish;
    const after = Math.min(100, before + safeDelta);
    const actualAdded = after - before;
    this.state.starWish = after;

    let bonusBox: PendingBlindBox | null = null;
    if (!options?.silentBox) {
      for (const th of WISH_MILESTONE_THRESHOLDS) {
        const key = `__wish_milestone_${th}`;
        if (after >= th && !this.state.milestones[key]) {
          this.state.milestones[key] = 1;
          const isHundred = th === 100;
          bonusBox = this.pushBoxInternal(
            isHundred ? '满星愿 · 平安夜传说金箔拉炮' : `星愿 ${th}% 里程碑圣诞拉炮`,
            isHundred
              ? '星愿值已点亮 100%！圣诞老人为你亲手封存了一支金箔传说级圣诞拉炮，拉响它收下平安夜奇迹签吧。'
              : `你在「${sourceLabel}」攒满 ${th}% 平安夜星愿，收获一支闪闪发光的 1956 圣诞拉炮！`,
            isHundred ? 'ssr' : th >= 75 ? 'golden' : 'standard'
          );
        }
      }
    }

    const wasUnlocked = this.state.finaleUnlocked;
    if (after >= 100) {
      this.state.finaleUnlocked = true;
    }
    const crossedFinale = !wasUnlocked && this.state.finaleUnlocked;

    this.persist();
    this.emit();
    return {
      added: actualAdded,
      total: after,
      crossedFinale,
      bonusBox,
    };
  }

  private pushBoxInternal(source: string, flavorNote: string, tier: BlindBoxTier): PendingBlindBox {
    const box: PendingBlindBox = {
      id: uid('box'),
      source,
      flavorNote,
      tier,
      obtainedAt: Date.now(),
    };
    this.state.pendingBoxes.push(box);
    return box;
  }

  grantBlindBox(source: string, flavorNote?: string, tier: BlindBoxTier = 'standard'): PendingBlindBox {
    const box = this.pushBoxInternal(
      source,
      flavorNote ?? `来自「${source}」的 1956 平安夜圣诞拉炮，轻轻拉响看看里面藏着哪一份冬夜好运吧！`,
      tier
    );
    this.persist();
    this.emit();
    return { ...box };
  }

  /** 幸运摇一摇圣诞袜：免费领 1 支鎏金圣诞拉炮（单轮存档限领 1 次，兜底冷场） */
  claimStockingLuckyBox(): PendingBlindBox | null {
    if (this.state.stockingShakeUsed) return null;
    this.state.stockingShakeUsed = true;
    const box = this.pushBoxInternal(
      '壁炉圣诞袜的悄悄加餐',
      '轻轻晃了晃挂在壁炉边的红毛线圣诞袜，叮当滑出一支藏在袜底的鎏金圣诞拉炮！',
      'golden'
    );
    // Delegate +8% star wish through awardStarWish so crossing 25/50/75/100% triggers milestone crackers properly
    this.awardStarWish(8, '壁炉圣诞袜的悄悄加餐');
    return { ...box };
  }

  /** 按当前幸运签配置池 + 温柔防重复保底算法拉响队首圣诞拉炮 */
  openNextBlindBox(): BlindBoxOpenResult | null {
    const box = this.state.pendingBoxes.shift();
    if (!box) return null;

    const cfg = getSurpriseConfig();
    const pool = cfg.vouchers;
    const ownedIds = new Set(this.state.unlockedVouchers.map((v) => v.templateId));
    const hasSSR = this.state.unlockedVouchers.some((v) => v.rarity === 'SSR');
    const nextOpenIndex = this.state.openedCount + 1;

    const chosen = this.pickVoucherTemplate(pool, ownedIds, box.tier, nextOpenIndex, hasSSR);
    const isNew = !ownedIds.has(chosen.id);

    const serialNum = String(1956 + this.state.openedCount * 17 + Math.floor(Math.random() * 89)).slice(-4);
    const voucher: OwnedVoucher = {
      instanceId: uid('fcard'),
      templateId: chosen.id,
      title: chosen.title,
      subtitle: chosen.subtitle,
      detail: chosen.detail,
      rarity: chosen.rarity,
      serialCode: `XMAS-${chosen.serialPrefix}-${serialNum}`,
      stampText: chosen.stampText,
      validRule: chosen.validRule,
      emblem: chosen.emblem ?? 'star',
      triviaNote:
        chosen.triviaNote ?? '1956 平安夜小仪式：在温暖灯火旁深呼吸，收下这一份专属冬夜好运。',
      source: box.source,
      obtainedAt: Date.now(),
    };

    this.state.unlockedVouchers.unshift(voucher);
    this.state.openedCount = nextOpenIndex;

    const wasFinaleUnlocked = this.state.finaleUnlocked;
    if (chosen.rarity === 'SSR') {
      this.state.finaleUnlocked = true;
    }
    const justUnlockedFinale = !wasFinaleUnlocked && this.state.finaleUnlocked;

    this.persist();
    this.emit();

    return {
      box,
      voucher: { ...voucher },
      isNew,
      isSSR: chosen.rarity === 'SSR',
      justUnlockedFinale,
    };
  }

  private pickVoucherTemplate(
    pool: VoucherTemplate[],
    ownedIds: Set<string>,
    tier: BlindBoxTier,
    openNum: number,
    alreadyHasSSR: boolean
  ): VoucherTemplate {
    const ssrList = pool.filter((v) => v.rarity === 'SSR');
    const unownedAll = pool.filter((v) => !ownedIds.has(v.id));

    // 1) 指定 SSR 传说盒或满 6 抽保底还没出过 SSR -> 直接送出传说金券
    if (
      ssrList.length > 0 &&
      (tier === 'ssr' || (!alreadyHasSSR && (openNum >= 6 || this.state.starWish >= 95)))
    ) {
      const unownedSsr = ssrList.filter((v) => !ownedIds.has(v.id));
      const src = unownedSsr.length > 0 ? unownedSsr : ssrList;
      return src[Math.floor(Math.random() * src.length)];
    }

    // 2) 首拉（迎新拉炮）温柔体验：优先给 N 或 R 里的未收藏签，既温暖讨喜又留足后续升级期待
    if (openNum === 1) {
      const starter = unownedAll.filter((v) => v.rarity === 'N' || v.rarity === 'R');
      if (starter.length > 0) {
        return starter[Math.floor(Math.random() * starter.length)];
      }
    }

    // 3) 稀有度权重表（未拥有的优先，几乎杜绝重复失望）
    const weights: Record<VoucherRarity, number> =
      tier === 'golden'
        ? { N: 0.08, R: 0.36, SR: 0.44, SSR: alreadyHasSSR ? 0.04 : 0.12 }
        : { N: 0.38, R: 0.36, SR: 0.22, SSR: alreadyHasSSR ? 0.01 : 0.04 };

    const candidates = unownedAll.length > 0 ? unownedAll : pool;
    const weighted: Array<{ item: VoucherTemplate; w: number }> = candidates.map((item) => ({
      item,
      w: Math.max(0.01, weights[item.rarity]),
    }));

    const sum = weighted.reduce((acc, cur) => acc + cur.w, 0);
    let roll = Math.random() * sum;
    for (const entry of weighted) {
      roll -= entry.w;
      if (roll <= 0) return entry.item;
    }
    return candidates[candidates.length - 1] ?? pool[0];
  }

  toggleVoucherRedeemed(instanceId: string): OwnedVoucher | null {
    const target = this.state.unlockedVouchers.find((v) => v.instanceId === instanceId);
    if (!target) return null;
    target.redeemedAt = target.redeemedAt ? undefined : Date.now();
    this.persist();
    this.emit();
    return { ...target };
  }

  unlockFinale(): boolean {
    if (this.state.finaleUnlocked) return false;
    this.state.finaleUnlocked = true;
    this.persist();
    this.emit();
    return true;
  }

  /** 构造一枚只读 SSR 预览签（用于后台试看 S10 终章，不写入真实存档也不解锁进度） */
  buildPreviewSsrVoucher(): OwnedVoucher {
    const existing = this.state.unlockedVouchers.find((v) => v.rarity === 'SSR');
    if (existing) {
      return { ...existing };
    }
    const cfg = getSurpriseConfig();
    const ssrTpl =
      cfg.vouchers.find((v) => v.rarity === 'SSR') ??
      cfg.vouchers[cfg.vouchers.length - 1];
    const now = new Date();
    const codeTail = `${String(now.getMinutes()).padStart(2, '0')}${String(
      (1956 + now.getSeconds() * 13 + Math.floor(Math.random() * 80)) % 100
    ).padStart(2, '0')}`;
    return {
      instanceId: uid('fcard_preview_ssr'),
      templateId: ssrTpl?.id ?? 'f_ssr_miracle',
      title: ssrTpl?.title ?? '1956 平安夜伯利恒奇迹星签',
      subtitle: ssrTpl?.subtitle ?? '1956 Christmas Miracle · SSR',
      detail:
        ssrTpl?.detail ??
        '这是整间圣诞小屋最稀有的鎏金传说签：愿这一束跨越冬夜的星光为你长明，愿你所有认真许下的心愿都在来年晴朗午后悄然成真。',
      rarity: 'SSR',
      serialCode: `NO.1956-1224-${codeTail}`,
      stampText: ssrTpl?.stampText ?? '奇迹常伴',
      validRule: ssrTpl?.validRule ?? '传说珍藏 · 四季顺遂',
      emblem: ssrTpl?.emblem ?? 'star',
      triviaNote:
        ssrTpl?.triviaNote ??
        '1956 平安夜传说签：树梢顶星象征冬夜里永不熄灭的盼望，把它珍藏在签册里，带走一整年的温柔好运。',
      source: '1956 平安夜终极专场 · 试看预览',
      obtainedAt: Date.now(),
    };
  }

  /** S10 Finale 幕四：确保永久颁发一枚唯一编号 SSR 平安夜奇迹传说幸运签并自动收入幸运签册 */
  ensureFinaleSsrVoucher(): { voucher: OwnedVoucher; isNewGrant: boolean } {
    const existing = this.state.unlockedVouchers.find((v) => v.rarity === 'SSR');
    if (existing) {
      if (!this.state.finaleUnlocked) {
        this.state.finaleUnlocked = true;
        this.persist();
        this.emit();
      }
      return { voucher: { ...existing }, isNewGrant: false };
    }

    const cfg = getSurpriseConfig();
    const ssrTpl =
      cfg.vouchers.find((v) => v.rarity === 'SSR') ??
      cfg.vouchers[cfg.vouchers.length - 1];
    const now = new Date();
    const codeTail = `${String(now.getMinutes()).padStart(2, '0')}${String(
      (1956 + now.getSeconds() * 13 + Math.floor(Math.random() * 80)) % 100
    ).padStart(2, '0')}`;
    const voucher: OwnedVoucher = {
      instanceId: uid('fcard_finale_ssr'),
      templateId: ssrTpl?.id ?? 'f_ssr_miracle',
      title: ssrTpl?.title ?? '1956 平安夜伯利恒奇迹星签',
      subtitle: ssrTpl?.subtitle ?? '1956 Christmas Miracle · SSR',
      detail:
        ssrTpl?.detail ??
        '这是整间圣诞小屋最稀有的鎏金传说签：愿这一束跨越冬夜的星光为你长明，愿你所有认真许下的心愿都在来年晴朗午后悄然成真。',
      rarity: 'SSR',
      serialCode: `NO.1956-1224-${codeTail}`,
      stampText: ssrTpl?.stampText ?? '奇迹常伴',
      validRule: ssrTpl?.validRule ?? '传说珍藏 · 四季顺遂',
      emblem: ssrTpl?.emblem ?? 'star',
      triviaNote:
        ssrTpl?.triviaNote ??
        '1956 平安夜传说签：树梢顶星象征冬夜里永不熄灭的盼望，把它珍藏在签册里，带走一整年的温柔好运。',
      source: '1956 平安夜终极专场 · 火漆封存',
      obtainedAt: Date.now(),
    };
    this.state.unlockedVouchers.unshift(voucher);
    this.state.finaleUnlocked = true;
    this.persist();
    this.emit();
    return { voucher: { ...voucher }, isNewGrant: true };
  }

  markFinaleWatched(): void {
    if (this.state.finaleWatched) return;
    this.state.finaleWatched = true;
    this.persist();
    this.emit();
  }

  /** 一键重置游玩与拉炮进度（100% 保留定制好的称呼、平安夜长信与幸运签池） */
  resetPlayProgressForGifting(): SurpriseStateSnapshot {
    this.state = createInitialState();
    this.persist();
    this.emit();
    return this.getSnapshot();
  }
}
