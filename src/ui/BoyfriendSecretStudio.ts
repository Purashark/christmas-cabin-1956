import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import {
  exportSurpriseConfigJson,
  FORTUNE_EMBLEM_META,
  getSurpriseConfig,
  importSurpriseConfigJson,
  RARITY_META,
  resetSurpriseConfig,
  updateSurpriseConfig,
  type FortuneEmblem,
  type SurpriseConfig,
  type VoucherRarity,
  type VoucherTemplate,
} from '../config/surpriseConfig';
import type { BlindBoxTier, SurpriseStateStore } from '../core/SurpriseStateStore';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

export interface SecretStudioCallbacks {
  onToast: (msg: string) => void;
  onOpenWallet: (tab?: 'unbox' | 'wallet') => void;
  onPreviewFinale?: () => void;
  onResetPlayProgress?: () => void;
}

type StudioTab = 'profile' | 'vouchers' | 'letter' | 'gifting';

function esc(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export class BoyfriendSecretStudio {
  private container: HTMLElement;
  private backdropEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private navEl!: HTMLElement;

  private store: SurpriseStateStore;
  private audio: ChristmasAudioEngine;
  private callbacks: SecretStudioCallbacks;

  private isOpenState = false;
  private activeTab: StudioTab = 'profile';
  private draft: SurpriseConfig = getSurpriseConfig();

  constructor(
    container: HTMLElement,
    store: SurpriseStateStore,
    audio: ChristmasAudioEngine,
    callbacks: SecretStudioCallbacks
  ) {
    this.container = container;
    this.store = store;
    this.audio = audio;
    this.callbacks = callbacks;
    this.mountDom();
  }

  private mountDom(): void {
    const backdrop = document.createElement('div');
    backdrop.id = 'modal-secret-studio';
    backdrop.className = 'modal-backdrop bss-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '1956 平安夜惊喜定制台');

    backdrop.innerHTML = `
      <div class="bss-panel lg-surface">
        <header class="bss-header">
          <div class="bss-title-block">
            <p class="bss-eyebrow">
              <span class="bss-eyebrow-icon">${UI_ICONS.sparkle}</span>
              <span>SECRET BACKSTAGE · 连点 1956 徽章 5 次或 Ctrl+Shift+L 可见</span>
            </p>
            <h2 class="bss-heading">1956 平安夜惊喜定制台</h2>
          </div>
          <div class="bss-header-actions">
            <button type="button" class="vwm-gold-btn small bss-btn bss-save-btn" id="bss-save-all" data-lg-spark="gold" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.check}<span>保存并立即生效</span>
            </button>
            <button type="button" class="modal-close-btn bss-close-btn" id="bss-close-btn" aria-label="关闭定制台">
              ${UI_ICONS.close}
            </button>
          </div>
        </header>

        <div class="bss-tabs-wrap">
          <nav class="bss-tabs" id="bss-tabs" role="tablist" aria-label="惊喜定制分类" data-lg-group="bss-tabs" data-lg-pill="gold">
            <button type="button" class="bss-tab active" role="tab" aria-selected="true" data-tab="profile" data-lg-sound="none">
              ${UI_ICONS.sparkle}<span>称呼与星河词</span>
            </button>
            <button type="button" class="bss-tab" role="tab" aria-selected="false" data-tab="vouchers" data-lg-sound="none">
              ${UI_ICONS.ticket}<span>幸运签池编辑器</span>
            </button>
            <button type="button" class="bss-tab" role="tab" aria-selected="false" data-tab="letter" data-lg-sound="none">
              ${UI_ICONS.book}<span>平安夜终章长信</span>
            </button>
            <button type="button" class="bss-tab" role="tab" aria-selected="false" data-tab="gifting" data-lg-sound="none">
              ${UI_ICONS.gift}<span>体验准备与试拉</span>
            </button>
          </nav>
        </div>

        <div class="bss-body" id="bss-body"></div>
      </div>
    `;

    this.container.appendChild(backdrop);
    this.backdropEl = backdrop;
    this.bodyEl = backdrop.querySelector('#bss-body')!;
    this.navEl = backdrop.querySelector('#bss-tabs')!;

    backdrop.querySelector('#bss-close-btn')!.addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    backdrop.querySelector('#bss-save-all')!.addEventListener('click', () => {
      this.collectCurrentTabIntoDraft();
      updateSurpriseConfig(this.draft);
      this.audio.playSparkleChime();
      this.callbacks.onToast('✦ 1956 平安夜惊喜定制已保存，全场景拉炮签册与终章来信已实时更新！');
    });

    this.navEl.querySelectorAll<HTMLButtonElement>('.bss-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.collectCurrentTabIntoDraft();
        this.audio.playSwitchClick();
        this.switchTab(btn.dataset.tab as StudioTab);
      });
    });
  }

  isOpen(): boolean {
    return this.isOpenState;
  }

  open(): void {
    this.draft = getSurpriseConfig();
    this.isOpenState = true;
    this.backdropEl.classList.add('open');
    this.switchTab(this.activeTab, true);
    requestAnimationFrame(() => {
      uiMotion.syncScope(this.backdropEl, true);
    });
    this.audio.playSparkleChime();
  }

  close(): void {
    if (!this.isOpenState) return;
    this.isOpenState = false;
    this.backdropEl.classList.remove('open');
  }

  toggle(): void {
    if (this.isOpenState) this.close();
    else this.open();
  }

  private switchTab(tab: StudioTab, instant = false): void {
    this.activeTab = tab;
    this.navEl.querySelectorAll<HTMLButtonElement>('.bss-tab').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    uiMotion.syncScope(this.navEl, instant);
    this.renderCurrentTab();
    this.bodyEl.scrollTop = 0;
  }

  private collectCurrentTabIntoDraft(): void {
    if (!this.isOpenState) return;
    if (this.activeTab === 'profile') {
      const recipientName = this.val('#bss-recipient-name');
      const recipientPetName = this.val('#bss-recipient-pet');
      const senderName = this.val('#bss-sender-name');
      const anniversaryTag = this.val('#bss-anniversary-tag');
      const galaxyRaw = this.val('#bss-galaxy-words');
      if (recipientName) this.draft.recipientName = recipientName;
      if (recipientPetName) this.draft.recipientPetName = recipientPetName;
      if (senderName) this.draft.senderName = senderName;
      if (anniversaryTag) this.draft.anniversaryTag = anniversaryTag;
      const words = galaxyRaw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (words.length > 0) this.draft.galaxyWords = words.slice(0, 5);
    } else if (this.activeTab === 'vouchers') {
      const rows = this.bodyEl.querySelectorAll<HTMLElement>('.bss-voucher-row');
      if (rows.length > 0) {
        const nextList: VoucherTemplate[] = [];
        rows.forEach((row, idx) => {
          const id = row.dataset.vid || `v_custom_${idx + 1}`;
          const title = (row.querySelector<HTMLInputElement>('.bss-v-title')?.value ?? '').trim();
          const subtitle = (row.querySelector<HTMLInputElement>('.bss-v-sub')?.value ?? '').trim();
          const rarity = (row.querySelector<HTMLSelectElement>('.bss-v-rarity')?.value ?? 'N') as VoucherRarity;
          const emblemRaw = (row.querySelector<HTMLSelectElement>('.bss-v-emblem')?.value ?? 'star') as FortuneEmblem;
          const emblem: FortuneEmblem = emblemRaw in FORTUNE_EMBLEM_META ? emblemRaw : 'star';
          const detail = (row.querySelector<HTMLTextAreaElement>('.bss-v-detail')?.value ?? '').trim();
          const triviaNote = (row.querySelector<HTMLInputElement>('.bss-v-trivia')?.value ?? '').trim();
          const stampText = (row.querySelector<HTMLInputElement>('.bss-v-stamp')?.value ?? '').trim();
          const validRule = (row.querySelector<HTMLInputElement>('.bss-v-rule')?.value ?? '').trim();
          const serialPrefix = (row.querySelector<HTMLInputElement>('.bss-v-prefix')?.value ?? 'XMAS').trim();
          if (title) {
            nextList.push({
              id,
              title,
              subtitle: subtitle || `Winter Fortune · No.${String(idx + 1).padStart(2, '0')}`,
              detail: detail || '愿 1956 平安夜的壁炉暖火与好运常伴左右。',
              rarity,
              emblem,
              triviaNote: triviaNote || undefined,
              serialPrefix: serialPrefix.toUpperCase().slice(0, 8) || 'XMAS',
              stampText: stampText || '冬夜安暖',
              validRule: validRule || '幸运小物 · 暖灯与雪花',
            });
          }
        });
        if (nextList.length > 0) {
          this.draft.vouchers = nextList;
        }
      }
    } else if (this.activeTab === 'letter') {
      const heading = this.val('#bss-letter-heading');
      const greeting = this.val('#bss-letter-greeting');
      const bodyRaw = this.val('#bss-letter-body');
      const ps = this.val('#bss-letter-ps');
      const signature = this.val('#bss-letter-sign');
      const dateLabel = this.val('#bss-letter-date');
      const tauntsRaw = this.val('#bss-snowman-taunts');

      if (heading) this.draft.letter.heading = heading;
      if (greeting) this.draft.letter.greeting = greeting;
      const paras = bodyRaw
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paras.length > 0) this.draft.letter.paragraphs = paras;
      this.draft.letter.ps = ps;
      if (signature) this.draft.letter.signature = signature;
      if (dateLabel) this.draft.letter.dateLabel = dateLabel;

      const taunts = tauntsRaw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (taunts.length > 0) this.draft.snowmanTaunts = taunts;
    }
  }

  private val(selector: string): string {
    const el = this.bodyEl.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
    return el ? el.value.trim() : '';
  }

  private renderCurrentTab(): void {
    if (this.activeTab === 'profile') {
      this.renderProfileTab();
    } else if (this.activeTab === 'vouchers') {
      this.renderVouchersTab();
    } else if (this.activeTab === 'letter') {
      this.renderLetterTab();
    } else {
      this.renderGiftingTab();
    }
  }

  private renderProfileTab(): void {
    const d = this.draft;
    this.bodyEl.innerHTML = `
      <div class="bss-tab-stage">
        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.sparkle}<span>身份称呼与纪念眉标</span></h4>
            <span class="bss-card-badge">全场景同步</span>
          </div>
          <div class="bss-form-grid">
            <div class="bss-field">
              <label for="bss-recipient-name">收签人称呼（显示在冬夜幸运签与终章来信抬头）</label>
              <input id="bss-recipient-name" type="text" value="${esc(d.recipientName)}" maxlength="24" placeholder="例如：冬夜里的你 / 阿星 / 远道而来的旅人" />
            </div>
            <div class="bss-field">
              <label for="bss-recipient-pet">亲切昵称（用于星河字幕与玩法互动提示）</label>
              <input id="bss-recipient-pet" type="text" value="${esc(d.recipientPetName)}" maxlength="24" placeholder="例如：榆树街来客 / 赏雪人" />
            </div>
            <div class="bss-field">
              <label for="bss-sender-name">签发署名（幸运签落款与平安夜来信署名）</label>
              <input id="bss-sender-name" type="text" value="${esc(d.senderName)}" maxlength="28" placeholder="例如：1956 榆树街小屋守灯人" />
            </div>
            <div class="bss-field">
              <label for="bss-anniversary-tag">纪念眉标（显示在签册顶眉与导出手账长图）</label>
              <input id="bss-anniversary-tag" type="text" value="${esc(d.anniversaryTag)}" maxlength="48" />
            </div>
          </div>
        </section>

        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.aurora}<span>终章星河 3D 粒子短句</span></h4>
            <span class="bss-card-badge">最多 5 句</span>
          </div>
          <div class="bss-field full">
            <label for="bss-galaxy-words">每行 1 句，建议英文或简短中文（将在第 3 幕水晶球粒子星河依次聚散呈现）</label>
            <textarea id="bss-galaxy-words" rows="4" placeholder="MERRY XMAS&#10;WINTER MAGIC&#10;STAY WARM">${esc(d.galaxyWords.join('\n'))}</textarea>
          </div>
        </section>
      </div>
    `;
  }

  private renderVouchersTab(): void {
    const emblemEntries = Object.entries(FORTUNE_EMBLEM_META) as Array<[FortuneEmblem, { label: string; shortTag: string }]>;
    const listHtml = this.draft.vouchers
      .map((v, idx) => {
        const curEmblem: FortuneEmblem = v.emblem && v.emblem in FORTUNE_EMBLEM_META ? v.emblem : 'star';
        const emblemOptions = emblemEntries
          .map(
            ([key, meta]) =>
              `<option value="${key}" ${curEmblem === key ? 'selected' : ''}>${esc(meta.label)} (${meta.shortTag})</option>`
          )
          .join('');
        return `
        <div class="bss-voucher-row lg-surface" data-vid="${esc(v.id)}" data-rarity="${esc(v.rarity)}">
          <div class="bss-v-row-top">
            <span class="bss-v-index">#${String(idx + 1).padStart(2, '0')}</span>
            <select class="bss-v-rarity bss-select" aria-label="签运品级">
              <option value="N" ${v.rarity === 'N' ? 'selected' : ''}>${esc(RARITY_META.N.label)}</option>
              <option value="R" ${v.rarity === 'R' ? 'selected' : ''}>${esc(RARITY_META.R.label)}</option>
              <option value="SR" ${v.rarity === 'SR' ? 'selected' : ''}>${esc(RARITY_META.SR.label)}</option>
              <option value="SSR" ${v.rarity === 'SSR' ? 'selected' : ''}>${esc(RARITY_META.SSR.label)}</option>
            </select>
            <select class="bss-v-emblem bss-select" aria-label="专属铜版纹章">
              ${emblemOptions}
            </select>
            <input class="bss-v-title" type="text" value="${esc(v.title)}" placeholder="幸运签标题" />
            <button type="button" class="bss-del-btn" data-del-idx="${idx}" title="移除这枚幸运签" aria-label="移除这枚幸运签">
              ${UI_ICONS.close}<span>移除</span>
            </button>
          </div>
          <textarea class="bss-v-detail" rows="2" placeholder="温暖冬夜签文内容">${esc(v.detail)}</textarea>
          <input class="bss-v-trivia" type="text" value="${esc(v.triviaNote ?? '')}" placeholder="1956 冬夜手记 · 圣诞冷知识或今夜小仪式建议（选填）" />
          <div class="bss-v-row-sub">
            <input class="bss-v-sub" type="text" value="${esc(v.subtitle)}" placeholder="英文副标" />
            <input class="bss-v-stamp" type="text" value="${esc(v.stampText)}" placeholder="火漆印词（2~4字）" />
            <input class="bss-v-rule" type="text" value="${esc(v.validRule)}" placeholder="幸运小物或吉时注脚" />
            <input class="bss-v-prefix" type="text" value="${esc(v.serialPrefix)}" maxlength="8" placeholder="编号前缀" />
          </div>
        </div>
      `;
      })
      .join('');

    this.bodyEl.innerHTML = `
      <div class="bss-tab-stage">
        <div class="bss-vouchers-toolbar lg-surface">
          <div class="bss-toolbar-meta">
            <span class="bss-count-pill">共 ${this.draft.vouchers.length} 枚幸运签</span>
            <span class="bss-hint">编辑完成后，记得点击右上角「保存并立即生效」。</span>
          </div>
          <div class="bss-btn-row">
            <button type="button" class="vwm-ghost-btn small bss-btn" id="bss-add-voucher" data-lg-spark="gold" data-lg-icon-anim="pop">
              ${UI_ICONS.sparkle}<span>新增自定义签</span>
            </button>
            <button type="button" class="vwm-ghost-btn small bss-btn" id="bss-restore-default-cfg" data-lg-icon-anim="spin">
              ${UI_ICONS.reset}<span>恢复默认 12 款</span>
            </button>
          </div>
        </div>
        <div class="bss-voucher-list">${listHtml}</div>
      </div>
    `;

    this.bodyEl.querySelectorAll<HTMLSelectElement>('.bss-v-rarity').forEach((sel) => {
      sel.addEventListener('change', () => {
        const row = sel.closest<HTMLElement>('.bss-voucher-row');
        if (row) row.dataset.rarity = sel.value;
      });
    });

    this.bodyEl.querySelector('#bss-add-voucher')?.addEventListener('click', () => {
      this.collectCurrentTabIntoDraft();
      this.draft.vouchers.push({
        id: `v_custom_${Date.now().toString(36)}`,
        title: '自定义冬夜幸运签',
        subtitle: 'Custom 1956 Cracker Fortune',
        detail: '愿这一夜的暖灯、细雪与炉火噼啪声，把整整一季的好运与安稳都留给你。',
        rarity: 'R',
        emblem: 'holly',
        triviaNote: '小仪式：今晚为自己倒一杯热饮，听一首老唱片，写下一句想送给明年的祝福。',
        serialPrefix: 'XMAS',
        stampText: '冬夜安暖',
        validRule: '幸运小物 · 冬青红果与暖茶',
      });
      this.renderVouchersTab();
      this.bodyEl.scrollTo({ top: this.bodyEl.scrollHeight, behavior: 'smooth' });
    });

    this.bodyEl.querySelector('#bss-restore-default-cfg')?.addEventListener('click', () => {
      if (!window.confirm('确认将称呼、12 款圣诞拉炮幸运签池与平安夜终章长信全部恢复为 1956 默认模板吗？')) return;
      this.draft = resetSurpriseConfig();
      this.renderVouchersTab();
      this.callbacks.onToast('已恢复默认 12 款 1956 圣诞拉炮幸运签模板');
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-del-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.draft.vouchers.length <= 1) {
          this.callbacks.onToast('签池中至少需要保留 1 枚幸运签哦');
          return;
        }
        this.collectCurrentTabIntoDraft();
        const idx = Number(btn.dataset.delIdx);
        this.draft.vouchers.splice(idx, 1);
        this.renderVouchersTab();
      });
    });
  }

  private renderLetterTab(): void {
    const l = this.draft.letter;
    this.bodyEl.innerHTML = `
      <div class="bss-tab-stage">
        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.book}<span>S10 第 4 幕 · 平安夜火漆长信</span></h4>
            <span class="bss-card-badge">实体羊皮信笺</span>
          </div>
          <div class="bss-form-grid">
            <div class="bss-field full">
              <label for="bss-letter-heading">平安夜终章长信标题（点破火漆后展开）</label>
              <input id="bss-letter-heading" type="text" value="${esc(l.heading)}" />
            </div>
            <div class="bss-field">
              <label for="bss-letter-greeting">信笺抬头称呼</label>
              <input id="bss-letter-greeting" type="text" value="${esc(l.greeting)}" />
            </div>
            <div class="bss-field">
              <label for="bss-letter-sign">来信落款署名</label>
              <input id="bss-letter-sign" type="text" value="${esc(l.signature)}" />
            </div>
            <div class="bss-field full">
              <label for="bss-letter-body">来信正文（空一行即可分段）</label>
              <textarea id="bss-letter-body" rows="7">${esc(l.paragraphs.join('\n\n'))}</textarea>
            </div>
            <div class="bss-field">
              <label for="bss-letter-ps">暖心 P.S. 附言</label>
              <input id="bss-letter-ps" type="text" value="${esc(l.ps)}" />
            </div>
            <div class="bss-field">
              <label for="bss-letter-date">落款日期 / 地点标注</label>
              <input id="bss-letter-date" type="text" value="${esc(l.dateLabel)}" />
            </div>
          </div>
        </section>

        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.snowball}<span>雪人打雪仗趣味弹幕池</span></h4>
            <span class="bss-card-badge">每行 1 句</span>
          </div>
          <div class="bss-field full">
            <label for="bss-snowman-taunts">庭院雪人被雪球命中时随机冒出的俏皮回复</label>
            <textarea id="bss-snowman-taunts" rows="4">${esc(this.draft.snowmanTaunts.join('\n'))}</textarea>
          </div>
        </section>
      </div>
    `;
  }

  private renderGiftingTab(pulseStats = false): void {
    const snap = this.store.getSnapshot();
    const totalPool = Math.max(1, this.draft.vouchers.length);
    const uniqueOwnedCount = new Set(snap.unlockedVouchers.map((v) => v.templateId)).size;
    const wishPct = Math.max(0, Math.min(100, snap.starWish));
    const pulseCls = pulseStats ? ' bss-stat-pulse' : '';
    this.bodyEl.innerHTML = `
      <div class="bss-tab-stage bss-gifting-stack">
        <div class="bss-stat-strip${pulseCls}">
          <div class="bss-stat-tile lg-surface">
            <span class="bss-stat-label">${UI_ICONS.star}<span>星愿充能进度</span></span>
            <strong class="bss-stat-value">${snap.starWish}<small>%</small></strong>
            <div class="bss-stat-meter"><span style="width:${wishPct}%"></span></div>
          </div>
          <div class="bss-stat-tile lg-surface">
            <span class="bss-stat-label">${UI_ICONS.gift}<span>待拉圣诞拉炮</span></span>
            <strong class="bss-stat-value">${snap.pendingBoxes.length}<small>支</small></strong>
            <span class="bss-stat-sub">可随时前往拉响体验</span>
          </div>
          <div class="bss-stat-tile lg-surface">
            <span class="bss-stat-label">${UI_ICONS.ticket}<span>已收藏幸运签</span></span>
            <strong class="bss-stat-value">${uniqueOwnedCount}<small>/${totalPool}</small></strong>
            <span class="bss-stat-sub">支持压火漆与高清导出</span>
          </div>
        </div>

        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.gift}<span>拉炮试拉与终章预演</span></h4>
            <span class="bss-card-badge">即时发放</span>
          </div>
          <p class="bss-hint">
            快速发放 3 档圣诞拉炮或补充星愿值，即时检验拉响爆裂、铜版纹章签面、朱砂火漆印与终章四幕演出效果。
          </p>
          <div class="bss-btn-row wrap">
            <button type="button" class="vwm-ghost-btn small bss-btn" data-grant="standard" data-lg-spark="ice" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.gift}<span>+1 松绿丝绒拉炮</span>
            </button>
            <button type="button" class="vwm-ghost-btn small bss-btn" data-grant="golden" data-lg-spark="gold" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.sparkle}<span>+1 鎏金星愿拉炮</span>
            </button>
            <button type="button" class="vwm-ghost-btn small bss-btn bss-btn-ssr" data-grant="ssr" data-lg-spark="crimson" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.star}<span>+1 SSR 传说拉炮</span>
            </button>
            <button type="button" class="vwm-ghost-btn small bss-btn" id="bss-add-wish" data-lg-spark="aurora" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.aurora}<span>+25 星愿值</span>
            </button>
            <button type="button" class="vwm-gold-btn small bss-btn" id="bss-open-wallet-now" data-lg-spark="gold">
              ${UI_ICONS.ticket}<span>去拉炮与签册试拉</span>
            </button>
            <button type="button" class="vwm-gold-btn small bss-btn" id="bss-preview-finale" data-lg-spark="aurora">
              ${UI_ICONS.play}<span>预览 S10 终章四幕演出</span>
            </button>
          </div>
        </section>

        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.reset}<span>分享前的「初见进度一键重置」</span></h4>
            <span class="bss-card-badge bss-badge-crimson">保留定制内容</span>
          </div>
          <p class="bss-hint">
            将星愿充能清零至 <strong>0%</strong>，并同步清空拉炮记录、平安夜 5 步仪式、图鉴与互动进度；<strong>100% 完整保留定制好的称呼、幸运签池与平安夜长信</strong>，且放好 1 支崭新的「1956 平安夜迎新拉炮」等待首次拉开！（注：上方「预览 S10 终章」为纯试看，不会写入进度）
          </p>
          <div class="bss-btn-row wrap">
            <button type="button" class="vwm-crimson-btn small bss-btn" id="bss-reset-play-progress" data-lg-icon-anim="spin" data-lg-sound="none">
              ${UI_ICONS.reset}<span>一键重置为「初见体验状态」（保留定制内容）</span>
            </button>
          </div>
        </section>

        <section class="bss-card lg-surface">
          <div class="bss-card-head">
            <h4>${UI_ICONS.download}<span>备份 / 迁移 / 写入代码永久部署</span></h4>
            <span class="bss-card-badge">JSON &amp; TypeScript</span>
          </div>
          <p class="bss-hint">
            当前修改自动保存在本机浏览器。如果你想把这套定制文案迁到另一台设备，或者永久打包上线分享给朋友，可以导出 JSON 或一键复制 <code>DEFAULT_SURPRISE_CONFIG</code> 代码覆盖到 <code>src/config/surpriseConfig.ts</code>。
          </p>
          <div class="bss-btn-row wrap">
            <button type="button" class="vwm-ghost-btn small bss-btn" id="bss-export-json" data-lg-icon-anim="pop">
              ${UI_ICONS.download}<span>导出配置 JSON</span>
            </button>
            <button type="button" class="vwm-ghost-btn small bss-btn" id="bss-import-json-btn" data-lg-icon-anim="pop">
              ${UI_ICONS.upload}<span>导入配置 JSON</span>
            </button>
            <input type="file" id="bss-import-file" accept=".json,application/json" style="display:none" />
            <button type="button" class="vwm-gold-btn small bss-btn" id="bss-copy-ts" data-lg-spark="gold" data-lg-icon-anim="pop" data-lg-sound="none">
              ${UI_ICONS.check}<span>复制永久部署配置代码</span>
            </button>
          </div>
        </section>
      </div>
    `;

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-grant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = (btn.dataset.grant ?? 'standard') as BlindBoxTier;
        const label =
          tier === 'ssr'
            ? '定制台试拉 · 皇家 SSR 传说拉炮'
            : tier === 'golden'
              ? '定制台试拉 · 鎏金星愿拉炮'
              : '定制台试拉 · 松绿丝绒拉炮';
        this.store.grantBlindBox(
          label,
          '来自 1956 惊喜定制台的试拉测试拉炮，快去体验撕裂爆响、压火漆与高清手账导出效果吧！',
          tier
        );
        this.audio.playGiftPop();
        this.renderGiftingTab(true);
        this.callbacks.onToast(`已放入 1 支「${label}」至待拉拉炮栏！`);
      });
    });

    this.bodyEl.querySelector('#bss-add-wish')?.addEventListener('click', () => {
      const res = this.store.awardStarWish(25, '定制台星愿充能');
      this.audio.playSparkleChime();
      this.renderGiftingTab(true);
      this.callbacks.onToast(
        res.bonusBox
          ? `星愿值升至 ${res.total}%，并触发里程碑加赠 1 支「${res.bonusBox.source}」！`
          : `星愿值已升至 ${res.total}%`
      );
    });

    this.bodyEl.querySelector('#bss-open-wallet-now')?.addEventListener('click', () => {
      this.collectCurrentTabIntoDraft();
      updateSurpriseConfig(this.draft);
      this.close();
      this.callbacks.onOpenWallet('unbox');
    });

    this.bodyEl.querySelector('#bss-preview-finale')?.addEventListener('click', () => {
      this.collectCurrentTabIntoDraft();
      updateSurpriseConfig(this.draft);
      this.close();
      this.callbacks.onPreviewFinale?.();
    });

    this.bodyEl.querySelector('#bss-reset-play-progress')?.addEventListener('click', () => {
      if (!window.confirm('确认清空当前测试游玩进度（星愿归 0%、拉炮记录、平安夜仪式与互动图鉴），保留所有定制文案并恢复「初见体验状态」吗？')) return;
      this.store.resetPlayProgressForGifting();
      this.callbacks.onResetPlayProgress?.();
      this.audio.playSparkleChime();
      this.renderGiftingTab(true);
      this.callbacks.onToast('✦ 已重置为完美初见体验状态（星愿 0% · 全场景进度已清空）！定制的称呼、签池与长信均完好保留。');
    });

    this.bodyEl.querySelector('#bss-export-json')?.addEventListener('click', () => {
      const json = exportSurpriseConfigJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `1956_surprise_config_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.callbacks.onToast('已导出定制配置 JSON 文件');
    });

    const fileInput = this.bodyEl.querySelector<HTMLInputElement>('#bss-import-file');
    this.bodyEl.querySelector('#bss-import-json-btn')?.addEventListener('click', () => {
      fileInput?.click();
    });
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = importSurpriseConfigJson(text);
      fileInput.value = '';
      if (res.ok && res.config) {
        this.draft = res.config;
        this.audio.playSparkleChime();
        const rect = this.backdropEl.querySelector('.bss-panel')?.getBoundingClientRect();
        if (rect) {
          uiMotion.spawnSparkBurst(rect.left + rect.width * 0.5, rect.top + 68, 'gold', 10);
        }
        this.callbacks.onToast('✦ 配置 JSON 导入成功并已立即生效！');
        this.renderGiftingTab(true);
      } else {
        this.callbacks.onToast(res.error ?? '导入失败');
      }
    });

    this.bodyEl.querySelector('#bss-copy-ts')?.addEventListener('click', async () => {
      const code = `export const DEFAULT_SURPRISE_CONFIG: SurpriseConfig = ${exportSurpriseConfigJson()};`;
      try {
        await navigator.clipboard.writeText(code);
        this.audio.playSparkleChime();
        this.callbacks.onToast('已复制 DEFAULT_SURPRISE_CONFIG 代码！粘贴替换 surpriseConfig.ts 即可永久部署生效。');
      } catch {
        this.callbacks.onToast('剪贴板受限，请改用「导出配置 JSON」保存。');
      }
    });
  }

  dispose(): void {
    this.close();
    this.backdropEl.remove();
  }
}
