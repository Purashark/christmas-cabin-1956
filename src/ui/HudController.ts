import type {
  AtmosphereMood,
  C9LightMode,
  GestureKind,
  PerfStats,
  PhotoFormation,
  PhotoItem,
  QualityLevel,
  SnowGlobeMode,
  SnowGlobeThemeId,
  SpaceId,
} from '../types';
import type { HoverPayload } from '../interaction/SceneInteractor';
import { EXTERIOR_CAMERA_PRESETS } from '../scene/exterior/ExteriorSpace';
import { INTERIOR_CAMERA_PRESETS, INTERIOR_EGG_CATALOG } from '../scene/interior/InteriorSpace';
import { SNOW_GLOBE_THEMES, SNOW_GLOBE_THEME_ORDER } from '../spaces/snowglobe/SnowGlobeThemes';
import { UI_ICONS } from './icons';
import { uiMotion } from './UiMotionEngine';

const ICONS = UI_ICONS;

const SPACE_LABELS: Record<SpaceId, string> = {
  exterior: '屋外雪街',
  interior: '圣诞客厅',
  cameraSpace: '胶片空间',
  snowGlobeSpace: '水晶球星河',
};

const INTERIOR_SHORT_LABELS: Record<string, string> = {
  livingOverview: '全景',
  tableTreasures: '茶几',
  hearthCat: '壁炉',
  readingCorner: '阅读角',
  treeTrain: '圣诞树',
  auroraWindow: '极光窗',
  pianoCorner: '钢琴角',
};

const POSTCARD_MESSAGES = [
  {
    heading: 'Merry Christmas · 1956',
    body: '榆树街今晚落下了今年最温柔的一场雪。红砖屋的壁炉烧得正旺，56 年的双色老爷车刚停稳在雪车道上。愿窗内的暖光、热可可的香气与圣诞钟声，伴你度过每一个平安喜乐的冬夜。',
    sign: '— 寄自 Elm Street 1956 平安夜',
  },
  {
    heading: 'Warm Wishes From Snowy Elm Street',
    body: '如果你在庭院里遇见了戴礼帽的小雪人，别忘了轻轻点一点他的胡萝卜鼻子——午夜钟声敲响前，圣诞老人会驾着红鼻驯鹿雪橇飞过屋顶，为你洒下满天金色星尘。',
    sign: '— 圣诞老人的冬夜秘密信笺',
  },
  {
    heading: 'Memories Inside The Snow Globe',
    body: '推开温暖的木门走进客厅吧！茶几上的复古胶片相机与雪花水晶球，能够珍藏你的每一张照片，把珍贵瞬间化作漫天星河与璀璨圣诞树。圣诞快乐！',
    sign: '— 1956 · 致最珍贵的冬日回忆',
  },
];

export interface HudActions {
  onNavigateSpace: (id: SpaceId) => void;
  onSelectExteriorPreset: (presetId: string) => void;
  onSelectInteriorPreset: (presetId: string) => void;
  onToggleCandleMode: () => boolean;
  onToggleTrainRide: () => boolean;
  onReplayMiracle: () => void;
  onResetCookies: () => void;
  onToggleCinemaDrift: () => boolean;
  onToggleWalkMode: () => boolean;
  onSetMood: (mood: AtmosphereMood) => void;
  onSetSnowIntensity: (val: number) => void;
  onSetC9Mode: (mode: C9LightMode) => void;
  onToggleCarHeadlights: () => boolean;
  onTriggerSanta: () => void;
  onToggleSound: () => boolean;
  onCycleQuality: () => QualityLevel;
  onUploadPhotos: (files: FileList | File[]) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
  onResetPhotos: () => Promise<void>;
  // Layer 3A Camera Space actions
  onCameraScatter: (scatter: boolean) => void;
  onCameraCycleFormation: () => PhotoFormation;
  onCameraToggleFocus: () => void;
  // Layer 3B Snow Globe actions
  onGlobeSetMode: (mode: SnowGlobeMode) => void;
  onGlobeSetTheme: (theme: SnowGlobeThemeId) => void;
  onGlobeReplayEntrance: () => void;
  onGlobeApplyText: (text: string) => void;
  onGlobeToggleAurora: () => boolean;
  onGlobeToggleFocusPhoto: () => void;
  // MediaPipe Webcam
  onToggleWebcamGesture: () => Promise<void>;
  onStopWebcamGesture: () => void;
  // Round 9: 1956 Postcard Studio & UI visibility sync
  onOpenPostcardStudio?: () => void;
  onUiHiddenChange?: (hidden: boolean) => void;
  // Round 10A: Tree Lights & Interior Atmosphere DIY Studio
  onToggleAtmosphereStudio?: () => void;
  // Round 10B: Vintage Steam Train Deep Control Studio
  onToggleTrainStudio?: () => void;
  // S2: Surprise Hub (Blind-Box Voucher Wallet & Hidden Boyfriend Studio)
  onOpenVoucherWallet?: () => void;
  onOpenSecretStudio?: () => void;
  onEscapeTopModals?: () => boolean;
  // S3: Exterior Starlight Sleigh Airdrop Mini-Game
  onStartSleighAirdrop?: () => void;
  // S4: Exterior Snowy Eve Snowball Fight Playground
  onToggleSnowballFight?: () => boolean;
  // S6: Interior Orange Cat Laser/Yarn Playground
  onToggleCatPlay?: () => boolean;
  // S7: Interior DIY Christmas Tree Ornaments & Photo Crystal Globe
  onToggleTreeDiy?: () => boolean;
  // S8: Interior 1956 Rangefinder Polaroid Camera & Shake-to-Develop Studio
  onTogglePolaroidStudio?: () => boolean;
  // S9: Interior Magic One-Key Piano Party & Blow-Out Mantel Candle Wish Ritual
  onTogglePianoStudio?: () => boolean;
  onToggleCandleWish?: () => boolean;
  // S10: 1956 Christmas Eve 4-Act Cinematic Finale
  onStartFinale?: () => void;
  /** Return true when any overlay studio/modal is open so single-letter scene shortcuts are safely suppressed */
  isShortcutBlocked?: () => boolean;
}

export class HudController {
  private root: HTMLElement;
  private actions: HudActions;

  private activeSpace: SpaceId = 'exterior';
  private quality: QualityLevel = 'cinematic';
  private soundOn = false;
  private uiHidden = false;
  private drawerOpen = false;
  private drawerTab: 'control' | 'compendium' = 'control';
  private dockStructureKey = '';
  private perfVisible = false;
  private cinemaDriftOn = false;
  private walkModeOn = false;
  private airdropActive = false;
  private snowfightActive = false;
  private catPlayActive = false;
  private treeDiyActive = false;
  private polaroidActive = false;
  private pianoActive = false;
  private candleWishActive = false;
  private candleModeOn = false;
  private trainRideOn = false;
  private discoveredEggs = new Set<string>();
  private miracleUnlocked = false;
  private webcamRunning = false;
  private webcamLoading = false;
  private currentGesture: GestureKind = 'none';
  private mood: AtmosphereMood = 'blueHour';
  private c9Mode: C9LightMode = 'classic';
  private extPreset = 'establishing';
  private intPreset = 'livingOverview';
  private cameraScattered = false;
  private cameraFormation: PhotoFormation = 'helix';
  private globeMode: SnowGlobeMode = 'tree';
  private globeTheme: SnowGlobeThemeId = 'warmGold';
  private globeAurora = true;
  private globeCustomText = 'NOEL 1956';
  private globeGestureGuideOpen = false;

  // Core UI Refs
  private badgeBtn!: HTMLButtonElement;
  private badgeSubEl!: HTMLElement;
  private badgePillEl!: HTMLElement;
  private wishWalletBtn!: HTMLButtonElement;
  private wishRingEl!: HTMLElement;
  private wishPctTextEl!: HTMLElement;
  private wishBoxBadgeEl!: HTMLElement;
  private finaleLaunchBtn!: HTMLButtonElement;
  private finaleInviteEl!: HTMLElement;
  private finaleInviteTimer: number | null = null;
  private finaleLocked = false;
  private snowGlobeCinemaRequested = false;
  private snowGlobeCinemaApplied = false;
  private crestClickTimes: number[] = [];
  private drawerEl!: HTMLElement;
  private drawerSpaceNavEl!: HTMLElement;
  private drawerExtSection!: HTMLElement;
  private drawerIntSection!: HTMLElement;
  private drawerCompendiumSection!: HTMLElement;
  private soundBtn!: HTMLButtonElement;
  private qualityBtn!: HTMLButtonElement;
  private drawerTrainBtn!: HTMLButtonElement;
  private drawerWalkBtn!: HTMLButtonElement;
  private drawerDriftBtn!: HTMLButtonElement;
  private dockContainer!: HTMLElement;

  // Overlay & Modals
  private toastEl!: HTMLElement;
  private toastTimer: number | null = null;
  private tooltipEl!: HTMLElement;
  private tooltipTitleEl!: HTMLElement;
  private tooltipHintEl!: HTMLElement;
  private tooltipVisible = false;
  private tooltipLastLabel = '';
  private tooltipLastHint = '';
  private tooltipLastX = -9999;
  private tooltipLastY = -9999;
  private perfEl!: HTMLElement;
  private pipEl!: HTMLElement;
  private pipCanvas!: HTMLCanvasElement;
  private pipStatusEl!: HTMLElement;
  private photoModalEl!: HTMLElement;
  private photoGridEl!: HTMLElement;
  private photoCountEl!: HTMLElement;
  private postcardModalEl!: HTMLElement;
  private postcardIdx = 0;
  private surpriseModalEl!: HTMLElement;
  private surpriseImgEl!: HTMLImageElement;
  private surpriseSourceEl!: HTMLElement;
  private surpriseTitleEl!: HTMLElement;
  private surpriseCaptionEl!: HTMLElement;
  private santaNoteModalEl!: HTMLElement;

  constructor(root: HTMLElement, initialQuality: QualityLevel, actions: HudActions) {
    this.root = root;
    this.quality = initialQuality;
    this.actions = actions;
    this.renderShell();
    this.bindKeyboard();
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <div class="hud-chrome">
        <!-- Top-Left 1956 Vintage Foil Crest Badge + Compact Wish & Blind-Box Pill -->
        <div class="crest-anchor">
          <div class="crest-top-row">
            <button type="button" id="btn-vintage-badge" class="vintage-crest-btn" aria-expanded="false" aria-controls="vintage-drawer">
              <span class="crest-star" aria-hidden="true">${ICONS.star}</span>
              <span class="crest-text">
                <span class="crest-title">1956 · 圣诞小屋</span>
                <span id="crest-sub" class="crest-sub">屋外雪街</span>
              </span>
              <span id="crest-pill" class="crest-pill" style="display:none;">0/${INTERIOR_EGG_CATALOG.length}</span>
              <span class="crest-caret" aria-hidden="true">${ICONS.menuChevron}</span>
            </button>

            <button type="button" id="btn-wish-wallet" class="wish-wallet-pill" data-lg-spark="gold" data-lg-icon-anim="pop" title="打开圣诞拉炮与冬夜幸运签 (B)">
              <span id="wish-ring" class="wish-ring" style="--wish-pct: 12%">
                <span class="wish-ring-inner">${ICONS.gift}</span>
              </span>
              <span class="wish-pill-text">
                <span class="wish-pill-title">圣诞拉炮</span>
                <span id="wish-pct-text" class="wish-pill-sub">星愿 12%</span>
              </span>
              <span id="wish-box-badge" class="wish-box-badge" style="display:none;">1</span>
            </button>

            <button
              type="button"
              id="btn-finale-launch"
              class="finale-launch-pill"
              data-lg-spark="gold"
              data-lg-icon-anim="pulse"
              style="display:none;"
              title="开启 / 重温 1956 平安夜终极四幕演出"
            >
              <span class="finale-pill-star" aria-hidden="true">${ICONS.sparkle}</span>
              <span class="finale-pill-label">终极夜章</span>
            </button>
          </div>

          <div id="finale-invite-banner" class="finale-invite-banner" role="status" aria-live="polite">
            <span class="finale-invite-dot" aria-hidden="true"></span>
            <span class="finale-invite-text">星愿已满 · 1956 平安夜终极专场已为你准备就绪</span>
            <button type="button" id="btn-finale-invite-go" class="finale-invite-go" data-lg-spark="gold">立即启幕 →</button>
            <button type="button" id="btn-finale-invite-close" class="finale-invite-close" aria-label="稍后开启">${ICONS.close}</button>
          </div>

          <!-- Collapsible 1956 Liquid Glass Floating Side Drawer with Sliding Tabs -->
          <aside id="vintage-drawer" class="vintage-drawer collapsed" aria-label="1956 圣诞小屋复古总菜单">
            <div class="drawer-header">
              <div>
                <p class="drawer-eyebrow">ELM STREET · DEC 24, 1956</p>
                <h2 class="drawer-heading">平安夜手账总览</h2>
              </div>
              <button type="button" id="btn-drawer-close" class="drawer-close-btn" aria-label="收起菜单">${ICONS.close}</button>
            </div>

            <div id="drawer-tab-bar" class="drawer-tab-bar" role="tablist" aria-label="手账分区" data-lg-group data-lg-pill="glass">
              <button type="button" class="drawer-tab-btn active" role="tab" aria-selected="true" data-drawer-tab="control">
                ${ICONS.compass}<span>漫游操控</span>
              </button>
              <button type="button" class="drawer-tab-btn" role="tab" aria-selected="false" data-drawer-tab="compendium">
                ${ICONS.book}<span>互动图鉴</span>
                <span id="drawer-tab-egg-badge" class="drawer-tab-badge">0/${INTERIOR_EGG_CATALOG.length}</span>
              </button>
            </div>

            <div class="drawer-scroll">
              <div class="drawer-pane" data-drawer-pane="control">
                <!-- Section 1: Space Navigation -->
                <section class="drawer-section">
                  <p class="drawer-section-title"><span>空间漫游</span></p>
                  <nav id="drawer-space-nav" class="space-stamp-grid" aria-label="空间切换" data-lg-group data-lg-pill="crimson">
                    <button type="button" class="stamp-card active" data-space="exterior" data-lg-spark="gold" data-lg-icon-anim="pop">
                      <span class="stamp-icon">${ICONS.home}</span>
                      <span class="stamp-label">屋外雪街</span>
                    </button>
                    <button type="button" class="stamp-card" data-space="interior" data-lg-spark="gold" data-lg-icon-anim="pop">
                      <span class="stamp-icon">${ICONS.door}</span>
                      <span class="stamp-label">圣诞客厅</span>
                    </button>
                    <button type="button" class="stamp-card" data-space="cameraSpace" data-lg-spark="gold" data-lg-icon-anim="pop">
                      <span class="stamp-icon">${ICONS.camera}</span>
                      <span class="stamp-label">动态照片</span>
                    </button>
                    <button type="button" class="stamp-card" data-space="snowGlobeSpace" data-lg-spark="aurora" data-lg-icon-anim="pop">
                      <span class="stamp-icon">${ICONS.globe}</span>
                      <span class="stamp-label">水晶球星河</span>
                    </button>
                  </nav>
                </section>

                <!-- Section 2: Global Tools -->
                <section class="drawer-section">
                  <p class="drawer-section-title"><span>珍藏与画质</span></p>
                  <div class="tool-trio-grid">
                    <button type="button" id="btn-photos" class="foil-tool-btn" data-lg-icon-anim="pop">
                      ${ICONS.photo}<span>我的相册</span>
                    </button>
                    <button type="button" id="btn-sound" class="foil-tool-btn" data-lg-sound="toggle" data-lg-icon-anim="wave">
                      ${ICONS.soundOff}<span>声景静音</span>
                    </button>
                    <button type="button" id="btn-quality" class="foil-tool-btn" data-lg-icon-anim="pulse">
                      ${ICONS.sparkle}<span>电影画质</span>
                    </button>
                  </div>
                  <button type="button" id="btn-drawer-postcard" class="foil-wide-btn" data-lg-spark="gold" data-lg-icon-anim="pop" style="margin-top:8px;">
                    ${ICONS.camera}<span>拍一张 1956 复古明信片 (C)</span>
                  </button>
                  <button type="button" id="btn-drawer-wallet" class="foil-wide-btn" data-lg-spark="gold" data-lg-icon-anim="pop" style="margin-top:8px;">
                    ${ICONS.gift}<span>圣诞拉炮与冬夜幸运签 (B)</span>
                  </button>
                </section>

                <!-- Section 3A: Interior Quick Experience -->
                <section id="drawer-int-section" class="drawer-section" style="display:none;">
                  <p class="drawer-section-title"><span>客厅漫游体验</span></p>
                  <button type="button" id="btn-drawer-atmosphere" class="foil-wide-btn" data-lg-spark="gold" data-lg-icon-anim="pulse">
                    ${ICONS.sliders}<span>树灯与客厅氛围 DIY 调光台 (L)</span>
                  </button>
                  <button type="button" id="btn-drawer-train-studio" class="foil-wide-btn" data-lg-spark="gold" data-lg-icon-anim="pop" style="margin-top:8px;">
                    ${ICONS.train}<span>蒸汽小火车深度控制台 (T)</span>
                  </button>
                  <button type="button" id="btn-drawer-train" class="foil-wide-btn" data-lg-icon-anim="pop" style="margin-top:8px;">
                    ${ICONS.train}<span>乘迷你蒸汽小火车绕树环游</span>
                  </button>
                </section>

                <!-- Section 3B: Exterior Atmosphere & Controls -->
                <section id="drawer-ext-section" class="drawer-section">
                  <p class="drawer-section-title"><span>雪夜屋外氛围</span></p>
                  <div class="drawer-sub-block">
                    <span class="sub-label">雪夜时刻光影</span>
                    <div class="chip-grid" data-lg-group data-lg-pill="gold">
                      <button type="button" class="chip-btn active" data-mood="blueHour">蓝调黄昏</button>
                      <button type="button" class="chip-btn" data-mood="midnight">平安午夜</button>
                      <button type="button" class="chip-btn" data-mood="goldenDusk">暖金余晖</button>
                    </div>
                  </div>
                  <div class="drawer-sub-block">
                    <div class="range-row">
                      <span>飘雪强度</span>
                      <span id="snow-val-label">经典飘雪</span>
                    </div>
                    <input id="snow-range" class="lg-range gold-range" data-lg-format="snow" type="range" min="0.35" max="1.85" step="0.05" value="1.0" aria-label="飘雪强度" />
                  </div>
                  <div class="drawer-sub-block">
                    <span class="sub-label">屋檐 C9 复古彩灯</span>
                    <div class="chip-grid two-col" data-lg-group data-lg-pill="gold">
                      <button type="button" class="chip-btn active" data-c9="classic">经典常亮</button>
                      <button type="button" class="chip-btn" data-c9="wave">复古波浪</button>
                      <button type="button" class="chip-btn" data-c9="twinkle">星火闪烁</button>
                      <button type="button" class="chip-btn" data-c9="breathe">暖金呼吸</button>
                    </div>
                  </div>
                  <div class="drawer-sub-block">
                    <span class="sub-label">街景漫步与彩蛋</span>
                    <div class="chip-grid two-col">
                      <button type="button" id="btn-drawer-walk" class="chip-btn">${ICONS.walk}<span>雪街漫步</span></button>
                      <button type="button" id="btn-drawer-drift" class="chip-btn">${ICONS.play}<span>电影巡游</span></button>
                      <button type="button" id="btn-atmo-car" class="chip-btn active" data-lg-sound="toggle">${ICONS.carLight}<span>复古车灯雾</span></button>
                      <button type="button" id="btn-atmo-santa" class="chip-btn" data-lg-spark="gold">${ICONS.gift}<span>星夜雪橇空投</span></button>
                    </div>
                  </div>
                </section>
              </div>

              <!-- Pane 2: 1956 Liquid Glass Compendium Folio -->
              <div class="drawer-pane pane-hidden" data-drawer-pane="compendium">
                <section id="drawer-compendium-section" class="drawer-section">
                  <div class="parchment-folio">
                    <div class="folio-head">
                      <div>
                        <p class="folio-title">1956 平安夜互动图鉴</p>
                        <p id="compendium-sub" class="folio-sub">集齐 10 个神奇机关，点亮金色飘雪奇迹</p>
                      </div>
                      <span id="compendium-count-pill" class="wax-count-seal">0/${INTERIOR_EGG_CATALOG.length}</span>
                    </div>
                    <div id="compendium-list" class="compendium-list"></div>
                    <button type="button" id="btn-replay-miracle" class="folio-miracle-btn" data-lg-spark="gold" data-lg-icon-anim="pulse" style="display:none;">
                      ${ICONS.sparkle}<span>重映「1956 平安夜奇迹」大秀</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>

            <div class="drawer-footer-hints">
              <span><strong>H</strong> 纯享</span>
              <span>·</span>
              <span><strong>M</strong> 声景</span>
              <span>·</span>
              <span><strong>L</strong> 调光</span>
              <span>·</span>
              <span><strong>C</strong> 明信片</span>
              <span>·</span>
              <span><strong>Esc</strong> 返回</span>
            </div>
          </aside>
        </div>

        <!-- Bottom Minimalist Vintage Control Bar (Camera Wheel + Hearth Toggle + Pure Mode) -->
        <footer id="hud-bottom" class="hud-bottom"></footer>
      </div>

      <!-- Subtle Restore Button when in Pure Cinema Mode -->
      <button type="button" id="btn-restore-ui" class="restore-ui-btn" aria-label="恢复控制界面">
        ${ICONS.eyeOn}<span>恢复界面</span>
      </button>

      <div id="hover-tooltip" class="hover-tooltip" role="tooltip">
        <div id="hover-tooltip-title" class="hover-tooltip-title"></div>
        <div id="hover-tooltip-hint" class="hover-tooltip-hint"></div>
      </div>

      <div id="hud-toast" class="hud-toast" role="status" aria-live="polite"></div>

      <div id="gesture-pip" class="gesture-pip lg-surface">
        <div class="gesture-pip-stage">
          <canvas id="gesture-pip-canvas" width="196" height="144"></canvas>
          <span class="gesture-pip-live-dot" aria-hidden="true"></span>
        </div>
        <div class="gesture-pip-footer">
          <span class="gesture-pip-status-wrap">${ICONS.hand}<span id="gesture-pip-status">等待手势识别…</span></span>
          <button type="button" id="gesture-pip-close" class="gesture-pip-close" aria-label="关闭手势识别画中画">${ICONS.close}</button>
        </div>
      </div>

      <div id="perf-badge" class="perf-badge"></div>

      <!-- Modal 1: Local Photo Album (IndexedDB) -->
      <div id="photo-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="本地圣诞照片管理">
        <div class="modal-card lg-surface photo-modal-card">
          <div class="modal-header">
            <div>
              <p class="modal-eyebrow">ELM STREET · PHOTO ARCHIVE</p>
              <h2 class="modal-title">我的圣诞本地相册</h2>
            </div>
            <button type="button" class="modal-close-btn" data-close="photo-modal" aria-label="关闭">${ICONS.close}</button>
          </div>
          <p class="modal-intro-copy">
            上传的照片会自动压缩至显存友好规格并持久化保存在本地 <strong>IndexedDB</strong> 中，实时同步到<strong>客厅相框、圣诞袜/礼盒惊喜、照相机 3D 空间与水晶球圣诞树</strong>。
          </p>
          <label id="upload-zone" class="upload-zone lg-surface" for="photo-file-input">
            <div class="upload-zone-icon" aria-hidden="true">${ICONS.upload}</div>
            <div class="upload-zone-title">点击选择或拖入本地照片（支持多选）</div>
            <div class="upload-zone-sub">JPG / PNG / WebP · 仅保存于本机浏览器，不上传服务器</div>
            <input id="photo-file-input" type="file" accept="image/*" multiple hidden />
          </label>
          <div class="photo-toolbar-row">
            <span id="photo-count-label" class="photo-count-label"></span>
            <button type="button" id="btn-reset-photos" class="chip-btn photo-reset-btn">清空全部照片</button>
          </div>
          <div id="photo-grid" class="photo-grid"></div>
        </div>
      </div>

      <!-- Modal 2: 1956 Vintage Christmas Postcard (实体信物纸面 + 液态玻璃托盘) -->
      <div id="postcard-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="1956 圣诞明信片">
        <div class="modal-card modal-card--keepsake lg-surface">
          <div class="postcard-sheet">
            <div class="postcard-stamp">AIR MAIL<br/>DEC 24<br/>1956</div>
            <h3 id="postcard-heading" class="postcard-heading"></h3>
            <p id="postcard-body" class="postcard-body"></p>
            <div class="postcard-footer">
              <span id="postcard-sign"></span>
              <div class="keepsake-actions">
                <button type="button" id="btn-next-postcard" class="chip-btn parchment-action-btn" data-lg-spark="gold">换一张祝福</button>
                <button type="button" class="chip-btn parchment-action-btn" data-close="postcard-modal">收好明信片</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal 3: Stocking / Gift Photo Surprise Showcase -->
      <div id="surprise-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="圣诞惊喜照片">
        <div class="modal-card lg-surface surprise-modal-card">
          <div class="modal-header">
            <span class="surprise-source-wrap">${ICONS.sparkle}<span id="surprise-source" class="surprise-source-label"></span></span>
            <button type="button" class="modal-close-btn" data-close="surprise-modal" aria-label="关闭">${ICONS.close}</button>
          </div>
          <div class="surprise-photo-wrap">
            <div class="surprise-photo-frame">
              <img id="surprise-img" class="surprise-photo-img" alt="圣诞珍藏照片" />
            </div>
            <div class="surprise-photo-copy">
              <div id="surprise-title" class="surprise-photo-title"></div>
              <div id="surprise-caption" class="surprise-photo-caption"></div>
            </div>
            <div class="surprise-photo-actions">
              <button type="button" id="btn-surprise-upload" class="dock-btn active" data-lg-spark="gold">${ICONS.photo}<span>替换我的照片</span></button>
              <button type="button" id="btn-surprise-camera" class="dock-btn" data-lg-spark="gold">${ICONS.camera}<span>在照相机空间赏析</span></button>
            </div>
          </div>
        </div>
      </div>

      <!-- Modal 4: Santa's Handwritten Thank You Note (实体信物纸面 + 液态玻璃托盘) -->
      <div id="santa-note-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-label="圣诞老人手写感谢纸条">
        <div class="modal-card modal-card--keepsake lg-surface">
          <div class="santa-note-sheet">
            <div class="santa-wax-seal">NORTH<br/>POLE<br/>1956</div>
            <h3 class="santa-note-title">Thank You!</h3>
            <p class="santa-note-sub">DEC 25 · 00:01 AM · BY THE FIREPLACE</p>
            <p class="santa-note-body">
              亲爱的朋友：<br/>
              我偷偷溜进客厅啦，给你留了酥脆香甜的糖霜姜饼人和一杯温热牛奶，刚好可以驱散冬夜的寒意！连鲁道夫都在旁边忍不住馋了两口饼干屑。我还把满满的好运和为你准备的冬夜惊喜，一起放进了客厅的圣诞树与礼盒里——愿你在新的一年里天天开心，每个夜晚都像窝在壁炉旁一样暖暖的，一直闪闪发光！
            </p>
            <div class="postcard-footer">
              <span class="santa-note-sign">— Santa Claus · North Pole</span>
              <div class="keepsake-actions">
                <button type="button" id="btn-rebake-cookies" class="chip-btn parchment-action-btn" data-lg-spark="gold">再烤一盘姜饼人</button>
                <button type="button" class="chip-btn parchment-action-btn" data-close="santa-note-modal">珍藏纸条</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Cache DOM refs
    this.badgeBtn = this.root.querySelector('#btn-vintage-badge')!;
    this.badgeSubEl = this.root.querySelector('#crest-sub')!;
    this.badgePillEl = this.root.querySelector('#crest-pill')!;
    this.wishWalletBtn = this.root.querySelector('#btn-wish-wallet')!;
    this.wishRingEl = this.root.querySelector('#wish-ring')!;
    this.wishPctTextEl = this.root.querySelector('#wish-pct-text')!;
    this.wishBoxBadgeEl = this.root.querySelector('#wish-box-badge')!;
    this.finaleLaunchBtn = this.root.querySelector('#btn-finale-launch')!;
    this.finaleInviteEl = this.root.querySelector('#finale-invite-banner')!;
    this.drawerEl = this.root.querySelector('#vintage-drawer')!;
    this.drawerSpaceNavEl = this.root.querySelector('#drawer-space-nav')!;
    this.drawerExtSection = this.root.querySelector('#drawer-ext-section')!;
    this.drawerIntSection = this.root.querySelector('#drawer-int-section')!;
    this.drawerCompendiumSection = this.root.querySelector('#drawer-compendium-section')!;
    this.soundBtn = this.root.querySelector('#btn-sound')!;
    this.qualityBtn = this.root.querySelector('#btn-quality')!;
    this.drawerTrainBtn = this.root.querySelector('#btn-drawer-train')!;
    this.drawerWalkBtn = this.root.querySelector('#btn-drawer-walk')!;
    this.drawerDriftBtn = this.root.querySelector('#btn-drawer-drift')!;
    this.dockContainer = this.root.querySelector('#hud-bottom')!;

    this.toastEl = this.root.querySelector('#hud-toast')!;
    this.tooltipEl = this.root.querySelector('#hover-tooltip')!;
    this.tooltipTitleEl = this.root.querySelector('#hover-tooltip-title')!;
    this.tooltipHintEl = this.root.querySelector('#hover-tooltip-hint')!;
    this.perfEl = this.root.querySelector('#perf-badge')!;
    this.pipEl = this.root.querySelector('#gesture-pip')!;
    this.pipCanvas = this.root.querySelector('#gesture-pip-canvas')!;
    this.pipStatusEl = this.root.querySelector('#gesture-pip-status')!;

    this.photoModalEl = this.root.querySelector('#photo-modal')!;
    this.photoGridEl = this.root.querySelector('#photo-grid')!;
    this.photoCountEl = this.root.querySelector('#photo-count-label')!;
    this.postcardModalEl = this.root.querySelector('#postcard-modal')!;
    this.surpriseModalEl = this.root.querySelector('#surprise-modal')!;
    this.surpriseImgEl = this.root.querySelector('#surprise-img')!;
    this.surpriseSourceEl = this.root.querySelector('#surprise-source')!;
    this.surpriseTitleEl = this.root.querySelector('#surprise-title')!;
    this.surpriseCaptionEl = this.root.querySelector('#surprise-caption')!;
    this.santaNoteModalEl = this.root.querySelector('#santa-note-modal')!;

    this.bindStaticEvents();
    this.updateQualityButton();
    this.renderPostcard();
    this.renderCompendiumList();
    this.renderContextualDock();
  }

  private setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.drawerEl.classList.toggle('collapsed', !open);
    this.badgeBtn.classList.toggle('open', open);
    this.badgeBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      requestAnimationFrame(() => uiMotion.syncScope(this.drawerEl, true));
    }
  }

  private setDrawerTab(tab: 'control' | 'compendium'): void {
    this.drawerTab = tab;
    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-drawer-tab]').forEach((btn) => {
      const isMatch = btn.dataset.drawerTab === tab;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    this.drawerEl.querySelectorAll<HTMLElement>('[data-drawer-pane]').forEach((pane) => {
      pane.classList.toggle('pane-hidden', pane.dataset.drawerPane !== tab);
    });
    requestAnimationFrame(() => uiMotion.syncScope(this.drawerEl, true));
  }

  private bindStaticEvents(): void {
    // Toggle side vintage drawer from top-left foil crest badge (+ secret 5-tap backstage trigger)
    this.badgeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = performance.now();
      this.crestClickTimes = this.crestClickTimes.filter((t) => now - t < 2200);
      this.crestClickTimes.push(now);
      if (this.crestClickTimes.length >= 5) {
        this.crestClickTimes = [];
        this.setDrawerOpen(false);
        this.actions.onOpenSecretStudio?.();
        return;
      }
      this.setDrawerOpen(!this.drawerOpen);
    });
    this.wishWalletBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setDrawerOpen(false);
      this.actions.onOpenVoucherWallet?.();
    });
    this.finaleLaunchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setDrawerOpen(false);
      this.hideFinaleReadyInvite();
      this.actions.onStartFinale?.();
    });
    this.root.querySelector('#btn-finale-invite-go')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideFinaleReadyInvite();
      this.actions.onStartFinale?.();
    });
    this.root.querySelector('#btn-finale-invite-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideFinaleReadyInvite();
    });
    this.root.querySelector('#btn-drawer-close')!.addEventListener('click', () => this.setDrawerOpen(false));

    // Floating Drawer Sliding Tabs (漫游操控 / 互动图鉴)
    this.drawerEl.querySelectorAll<HTMLButtonElement>('[data-drawer-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.drawerTab as 'control' | 'compendium';
        if (nextTab && nextTab !== this.drawerTab) {
          this.setDrawerTab(nextTab);
        }
      });
    });

    // Close side drawer softly when clicking outside on the 3D canvas
    window.addEventListener('pointerdown', (e) => {
      if (!this.drawerOpen) return;
      const target = e.target as Node | null;
      if (target && (this.drawerEl.contains(target) || this.badgeBtn.contains(target))) return;
      this.setDrawerOpen(false);
    });

    // Space navigation cards inside drawer
    this.drawerSpaceNavEl.querySelectorAll<HTMLButtonElement>('.stamp-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.space as SpaceId;
        this.setDrawerOpen(false);
        this.actions.onNavigateSpace(target);
      });
    });

    // Global tools inside drawer
    this.root.querySelector('#btn-photos')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.openPhotoModal();
    });
    this.soundBtn.addEventListener('click', () => {
      this.soundOn = this.actions.onToggleSound();
      this.updateSoundButton();
    });
    this.qualityBtn.addEventListener('click', () => {
      this.quality = this.actions.onCycleQuality();
      this.updateQualityButton();
    });
    this.root.querySelector('#btn-drawer-postcard')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onOpenPostcardStudio?.();
    });
    this.root.querySelector('#btn-drawer-wallet')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onOpenVoucherWallet?.();
    });

    // Interior quick experience inside drawer
    this.root.querySelector('#btn-drawer-atmosphere')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onToggleAtmosphereStudio?.();
    });

    this.root.querySelector('#btn-drawer-train-studio')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onToggleTrainStudio?.();
    });

    this.drawerTrainBtn.addEventListener('click', () => {
      this.trainRideOn = this.actions.onToggleTrainRide();
      this.syncDrawerToggleStates();
      this.renderContextualDock();
      if (this.trainRideOn) this.setDrawerOpen(false);
    });

    this.root.querySelector('#btn-replay-miracle')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onReplayMiracle();
    });

    this.root.querySelector('#btn-restore-ui')!.addEventListener('click', () => this.setUiHidden(false));

    // Exterior atmosphere controls inside drawer
    this.drawerExtSection.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mood = btn.dataset.mood as AtmosphereMood;
        this.actions.onSetMood(this.mood);
        this.drawerExtSection.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const snowRange = this.root.querySelector<HTMLInputElement>('#snow-range')!;
    const snowLabel = this.root.querySelector<HTMLElement>('#snow-val-label')!;
    snowRange.addEventListener('input', () => {
      const v = parseFloat(snowRange.value);
      this.actions.onSetSnowIntensity(v);
      snowLabel.textContent = v < 0.7 ? '微雪纷飞' : v < 1.35 ? '经典飘雪' : '漫天大雪';
    });

    this.drawerExtSection.querySelectorAll<HTMLButtonElement>('[data-c9]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.c9Mode = btn.dataset.c9 as C9LightMode;
        this.actions.onSetC9Mode(this.c9Mode);
        this.drawerExtSection.querySelectorAll('[data-c9]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    this.drawerWalkBtn.addEventListener('click', () => {
      this.walkModeOn = this.actions.onToggleWalkMode();
      if (this.walkModeOn) {
        this.cinemaDriftOn = false;
        this.setDrawerOpen(false);
      }
      this.syncDrawerToggleStates();
      this.renderContextualDock();
    });
    this.drawerDriftBtn.addEventListener('click', () => {
      this.cinemaDriftOn = this.actions.onToggleCinemaDrift();
      if (this.cinemaDriftOn) this.walkModeOn = false;
      this.syncDrawerToggleStates();
      this.renderContextualDock();
    });

    const carBtn = this.root.querySelector<HTMLButtonElement>('#btn-atmo-car')!;
    carBtn.addEventListener('click', () => {
      const on = this.actions.onToggleCarHeadlights();
      carBtn.classList.toggle('active', on);
    });
    this.root.querySelector('#btn-atmo-santa')!.addEventListener('click', () => {
      this.setDrawerOpen(false);
      this.actions.onTriggerSanta();
    });

    // Webcam PiP close
    this.root.querySelector('#gesture-pip-close')!.addEventListener('click', () => {
      this.actions.onStopWebcamGesture();
    });

    // Modal backdrop close handlers
    this.root.querySelectorAll<HTMLElement>('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.close!;
        this.root.querySelector(`#${id}`)?.classList.remove('open');
      });
    });
    [this.photoModalEl, this.postcardModalEl, this.surpriseModalEl, this.santaNoteModalEl].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('open');
      });
    });

    this.root.querySelector('#btn-rebake-cookies')!.addEventListener('click', () => {
      this.santaNoteModalEl.classList.remove('open');
      this.actions.onResetCookies();
    });

    // Photo file input & drag-and-drop
    const fileInput = this.root.querySelector<HTMLInputElement>('#photo-file-input')!;
    const dropZone = this.root.querySelector<HTMLElement>('#upload-zone')!;
    fileInput.addEventListener('change', async () => {
      if (fileInput.files && fileInput.files.length > 0) {
        await this.actions.onUploadPhotos(fileInput.files);
        fileInput.value = '';
      }
    });
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        await this.actions.onUploadPhotos(e.dataTransfer.files);
      }
    });
    this.root.querySelector('#btn-reset-photos')!.addEventListener('click', async () => {
      await this.actions.onResetPhotos();
    });

    // Postcard next blessing
    this.root.querySelector('#btn-next-postcard')!.addEventListener('click', () => {
      this.postcardIdx = (this.postcardIdx + 1) % POSTCARD_MESSAGES.length;
      this.renderPostcard();
    });

    // Surprise modal buttons
    this.root.querySelector('#btn-surprise-upload')!.addEventListener('click', () => {
      this.surpriseModalEl.classList.remove('open');
      this.openPhotoModal();
    });
    this.root.querySelector('#btn-surprise-camera')!.addEventListener('click', () => {
      this.surpriseModalEl.classList.remove('open');
      this.actions.onNavigateSpace('cameraSpace');
    });
  }

  private syncDrawerToggleStates(): void {
    this.drawerTrainBtn.classList.toggle('active', this.trainRideOn);
    this.drawerTrainBtn.innerHTML = `${ICONS.train}<span>${this.trainRideOn ? '离开蒸汽小火车跟车' : '乘迷你蒸汽小火车绕树环游'}</span>`;
    this.drawerWalkBtn.classList.toggle('active', this.walkModeOn);
    this.drawerDriftBtn.classList.toggle('active', this.cinemaDriftOn);
  }

  private stepPreset(delta: number): void {
    if (this.activeSpace === 'interior') {
      const idx = INTERIOR_CAMERA_PRESETS.findIndex((p) => p.id === this.intPreset);
      const next = (Math.max(0, idx) + delta + INTERIOR_CAMERA_PRESETS.length) % INTERIOR_CAMERA_PRESETS.length;
      this.intPreset = INTERIOR_CAMERA_PRESETS[next].id;
      this.trainRideOn = false;
      this.actions.onSelectInteriorPreset(this.intPreset);
      this.syncDrawerToggleStates();
      this.renderContextualDock();
    } else if (this.activeSpace === 'exterior') {
      const idx = EXTERIOR_CAMERA_PRESETS.findIndex((p) => p.id === this.extPreset);
      const next = (Math.max(0, idx) + delta + EXTERIOR_CAMERA_PRESETS.length) % EXTERIOR_CAMERA_PRESETS.length;
      this.extPreset = EXTERIOR_CAMERA_PRESETS[next].id;
      this.walkModeOn = false;
      this.cinemaDriftOn = false;
      this.actions.onSelectExteriorPreset(this.extPreset);
      this.syncDrawerToggleStates();
      this.renderContextualDock();
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      // Hidden Boyfriend Secret Studio shortcut: Ctrl+Shift+L (or Cmd+Shift+L)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        this.setDrawerOpen(false);
        this.actions.onOpenSecretStudio?.();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }

      // During 4-Act Finale cinema mode, only allow M (sound toggle) and Escape (handled by FinaleDirector)
      if (this.finaleLocked) {
        if (e.key === 'm' || e.key === 'M') {
          this.soundOn = this.actions.onToggleSound();
          this.updateSoundButton();
        }
        return;
      }

      const nativeModalOpen = [
        this.photoModalEl,
        this.postcardModalEl,
        this.surpriseModalEl,
        this.santaNoteModalEl,
      ].some((m) => m.classList.contains('open'));

      // When any modal or fullscreen studio is open, only allow Escape (never leak single-key scene shortcuts behind modals)
      if (e.key !== 'Escape' && (nativeModalOpen || this.actions.isShortcutBlocked?.())) {
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        this.setUiHidden(!this.uiHidden);
      } else if (e.key === 'b' || e.key === 'B') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          this.setDrawerOpen(false);
          this.actions.onOpenVoucherWallet?.();
        }
      } else if (e.key === 'c' || e.key === 'C') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          this.setDrawerOpen(false);
          this.actions.onOpenPostcardStudio?.();
        }
      } else if ((e.key === 'l' || e.key === 'L') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          this.setDrawerOpen(false);
          this.actions.onToggleAtmosphereStudio?.();
        }
      } else if ((e.key === 't' || e.key === 'T') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          this.setDrawerOpen(false);
          this.actions.onToggleTrainStudio?.();
        }
      } else if ((e.key === 'k' || e.key === 'K') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onToggleCatPlay?.();
        }
      } else if ((e.key === 'd' || e.key === 'D') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onToggleTreeDiy?.();
        }
      } else if ((e.key === 'f' || e.key === 'F') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onTogglePolaroidStudio?.();
        }
      } else if ((e.key === 'g' || e.key === 'G') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onTogglePianoStudio?.();
        }
      } else if ((e.key === 'w' || e.key === 'W') && this.activeSpace === 'interior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onToggleCandleWish?.();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        this.soundOn = this.actions.onToggleSound();
        this.updateSoundButton();
      } else if (e.key === 'p' || e.key === 'P') {
        this.perfVisible = !this.perfVisible;
        this.perfEl.classList.toggle('visible', this.perfVisible);
      } else if (e.key === ' ' && this.activeSpace === 'exterior') {
        e.preventDefault();
        this.cinemaDriftOn = this.actions.onToggleCinemaDrift();
        this.syncDrawerToggleStates();
        this.renderContextualDock();
      } else if ((e.key === 'g' || e.key === 'G') && this.activeSpace === 'exterior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onStartSleighAirdrop?.();
        }
      } else if ((e.key === 'x' || e.key === 'X') && this.activeSpace === 'exterior') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.setDrawerOpen(false);
          this.actions.onToggleSnowballFight?.();
        }
      } else if ((e.key === 'f' || e.key === 'F') && this.activeSpace === 'exterior') {
        e.preventDefault();
        this.walkModeOn = this.actions.onToggleWalkMode();
        if (this.walkModeOn) this.cinemaDriftOn = false;
        this.syncDrawerToggleStates();
        this.renderContextualDock();
      } else if (e.key === 'Escape') {
        if (this.actions.onEscapeTopModals?.()) {
          return;
        }
        const anyOpen = [
          this.photoModalEl,
          this.postcardModalEl,
          this.surpriseModalEl,
          this.santaNoteModalEl,
        ].some((m) => m.classList.contains('open'));
        if (anyOpen) {
          this.photoModalEl.classList.remove('open');
          this.postcardModalEl.classList.remove('open');
          this.surpriseModalEl.classList.remove('open');
          this.santaNoteModalEl.classList.remove('open');
        } else if (this.drawerOpen) {
          this.setDrawerOpen(false);
        } else if (this.activeSpace === 'exterior' && this.walkModeOn) {
          this.walkModeOn = this.actions.onToggleWalkMode();
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        } else if (this.activeSpace === 'interior' && this.trainRideOn) {
          this.trainRideOn = this.actions.onToggleTrainRide();
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        } else if (this.activeSpace === 'cameraSpace' || this.activeSpace === 'snowGlobeSpace') {
          this.actions.onNavigateSpace('interior');
        } else if (this.activeSpace === 'interior') {
          this.actions.onNavigateSpace('exterior');
        }
      } else if (this.activeSpace === 'exterior' && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const preset = EXTERIOR_CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) {
          this.extPreset = preset.id;
          this.walkModeOn = false;
          this.actions.onSelectExteriorPreset(preset.id);
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        }
      } else if (this.activeSpace === 'interior' && ['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
        const preset = INTERIOR_CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) {
          this.intPreset = preset.id;
          this.trainRideOn = false;
          this.actions.onSelectInteriorPreset(preset.id);
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        }
      }
    });
  }

  getGesturePreviewCanvas(): HTMLCanvasElement {
    return this.pipCanvas;
  }

  setActiveSpace(space: SpaceId): void {
    this.activeSpace = space;
    this.badgeSubEl.textContent = SPACE_LABELS[space];
    this.drawerSpaceNavEl.querySelectorAll<HTMLButtonElement>('.stamp-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.space === space);
    });

    const isExt = space === 'exterior';
    const isInt = space === 'interior';
    this.drawerExtSection.style.display = isExt ? 'block' : 'none';
    this.drawerIntSection.style.display = isInt ? 'block' : 'none';
    this.drawerCompendiumSection.style.display = 'block';
    this.badgePillEl.style.display = isInt ? 'inline-flex' : 'none';

    if (this.drawerTab !== 'control') {
      this.setDrawerTab('control');
    }
    if (space !== 'snowGlobeSpace') {
      this.snowGlobeCinemaRequested = false;
    }
    this.syncSnowGlobeCinemaClass();
    this.syncDrawerToggleStates();
    this.renderContextualDock();
    requestAnimationFrame(() => uiMotion.syncScope(this.drawerEl, true));
  }

  updateCameraSpaceState(scattered: boolean, formation: PhotoFormation): void {
    this.cameraScattered = scattered;
    this.cameraFormation = formation;
    if (this.activeSpace === 'cameraSpace') {
      this.renderContextualDock();
    }
  }

  updateSnowGlobeState(
    mode: SnowGlobeMode,
    aurora: boolean,
    customText: string,
    theme?: SnowGlobeThemeId
  ): void {
    const textChanged = this.globeCustomText !== customText;
    this.globeMode = mode;
    this.globeAurora = aurora;
    this.globeCustomText = customText;
    if (theme) this.globeTheme = theme;
    if (this.activeSpace === 'snowGlobeSpace') {
      if (!textChanged && this.syncDockActiveStates()) {
        return;
      }
      this.renderContextualDock();
    }
  }

  updateWebcamStatus(status: { running: boolean; loading: boolean; error?: string; gesture: GestureKind }): void {
    this.webcamRunning = status.running;
    this.webcamLoading = status.loading;
    this.currentGesture = status.gesture;

    this.pipEl.classList.toggle('visible', status.running);
    const gestureLabels: Record<GestureKind, string> = {
      none: '手掌移动 · 旋转视角',
      open: '手势：张掌化星河',
      fist: '手势：握拳聚圣诞树',
      pinch: '手势：捏合放大照片',
      point: '手势：指尖拨动星尘',
      victory: '手势：剪刀手切换主题',
    };
    this.pipStatusEl.textContent = gestureLabels[this.currentGesture];
    if (status.error) {
      this.showToast(status.error);
    }
    if (this.activeSpace === 'cameraSpace' || this.activeSpace === 'snowGlobeSpace') {
      this.renderContextualDock();
    }
  }

  setWalkModeState(walking: boolean): void {
    if (this.walkModeOn === walking) return;
    this.walkModeOn = walking;
    if (walking) this.cinemaDriftOn = false;
    this.syncDrawerToggleStates();
    if (this.activeSpace === 'exterior') {
      this.renderContextualDock();
    }
  }

  setAirdropActiveState(active: boolean): void {
    if (this.airdropActive === active) return;
    this.airdropActive = active;
    if (this.activeSpace === 'exterior') {
      this.renderContextualDock();
    }
  }

  setSnowfightActiveState(active: boolean): void {
    if (this.snowfightActive === active) return;
    this.snowfightActive = active;
    if (this.activeSpace === 'exterior') {
      this.renderContextualDock();
    }
  }

  setCatPlayActiveState(active: boolean): void {
    if (this.catPlayActive === active) return;
    this.catPlayActive = active;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setTreeDiyActiveState(active: boolean): void {
    if (this.treeDiyActive === active) return;
    this.treeDiyActive = active;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setPolaroidActiveState(active: boolean): void {
    if (this.polaroidActive === active) return;
    this.polaroidActive = active;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setPianoActiveState(active: boolean): void {
    if (this.pianoActive === active) return;
    this.pianoActive = active;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setCandleWishActiveState(active: boolean): void {
    if (this.candleWishActive === active) return;
    this.candleWishActive = active;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setStorybookInspectActiveState(active: boolean): void {
    this.root.classList.toggle('storybook-inspecting', active);
    if (active) {
      this.updateHoverTooltip({ meta: null, clientX: 0, clientY: 0 });
      this.setDrawerOpen(false);
    }
  }

  pulseWishWalletBadge(): void {
    if (!this.wishWalletBtn) return;
    this.wishWalletBtn.classList.remove('catch-pulse');
    void this.wishWalletBtn.offsetWidth;
    this.wishWalletBtn.classList.add('catch-pulse');
  }

  setCandleModeState(candleMode: boolean): void {
    if (this.candleModeOn === candleMode) return;
    this.candleModeOn = candleMode;
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  setTrainRideState(riding: boolean): void {
    if (this.trainRideOn === riding) return;
    this.trainRideOn = riding;
    this.syncDrawerToggleStates();
    if (this.activeSpace === 'interior') {
      this.renderContextualDock();
    }
  }

  updateInteriorCompendium(discoveredIds: string[], miracleUnlocked: boolean): void {
    this.discoveredEggs = new Set(discoveredIds);
    this.miracleUnlocked = miracleUnlocked;
    this.renderCompendiumList();
  }

  updateSurpriseBadge(starWish: number, pendingCount: number, finaleUnlocked: boolean): void {
    const pct = Math.max(0, Math.min(100, Math.round(starWish)));
    const ready = finaleUnlocked || pct >= 100;
    this.wishRingEl.style.setProperty('--wish-pct', `${pct}%`);
    this.wishWalletBtn.classList.toggle('has-box', pendingCount > 0);
    this.wishWalletBtn.classList.toggle('finale-ready', ready);
    this.wishPctTextEl.textContent = ready ? '✦ 星愿已满' : `星愿 ${pct}%`;
    this.finaleLaunchBtn.style.display = ready ? 'inline-flex' : 'none';
    if (pendingCount > 0) {
      this.wishBoxBadgeEl.textContent = String(pendingCount);
      this.wishBoxBadgeEl.style.display = 'inline-flex';
    } else {
      this.wishBoxBadgeEl.style.display = 'none';
    }
  }

  showFinaleReadyInvite(customText?: string): void {
    if (this.finaleLocked) return;
    const textEl = this.finaleInviteEl.querySelector<HTMLElement>('.finale-invite-text');
    if (textEl && customText) textEl.textContent = customText;
    this.finaleInviteEl.classList.add('visible');
    if (this.finaleInviteTimer !== null) window.clearTimeout(this.finaleInviteTimer);
    this.finaleInviteTimer = window.setTimeout(() => {
      this.finaleInviteEl.classList.remove('visible');
      this.finaleInviteTimer = null;
    }, 9500);
  }

  hideFinaleReadyInvite(): void {
    this.finaleInviteEl.classList.remove('visible');
    if (this.finaleInviteTimer !== null) {
      window.clearTimeout(this.finaleInviteTimer);
      this.finaleInviteTimer = null;
    }
  }

  setFinaleLocked(locked: boolean): void {
    this.finaleLocked = locked;
    if (locked) {
      this.hideFinaleReadyInvite();
      this.snowGlobeCinemaRequested = false;
    }
    this.syncSnowGlobeCinemaClass();
    this.root.classList.toggle('finale-playing', locked);
    this.setUiHidden(locked);
  }

  /**
   * 水晶球粒子树电影开场期间自动轻隐四周 HUD（区别于用户手动 H 纯享模式，不弹出恢复按钮）。
   * 独立记录请求态以兼容 SpaceManager 中 onEnter 早于 onSpaceChanged 的调用顺序；
   * 顶星加冕定格后、离开空间或用户任意交互打断时自动优雅浮现。
   */
  setSnowGlobeCinemaMode(active: boolean): void {
    this.snowGlobeCinemaRequested = active;
    this.syncSnowGlobeCinemaClass();
  }

  private syncSnowGlobeCinemaClass(): void {
    const shouldHide =
      this.snowGlobeCinemaRequested &&
      this.activeSpace === 'snowGlobeSpace' &&
      !this.finaleLocked;
    if (this.snowGlobeCinemaApplied === shouldHide) return;
    this.snowGlobeCinemaApplied = shouldHide;
    if (shouldHide && this.drawerOpen) {
      this.setDrawerOpen(false);
    }
    this.root.classList.toggle('snowglobe-cinema-hide', shouldHide);
  }

  private renderCompendiumList(): void {
    const total = INTERIOR_EGG_CATALOG.length;
    const found = this.discoveredEggs.size;
    this.badgePillEl.textContent = this.miracleUnlocked ? '✦ 奇迹' : `${found}/${total}`;
    this.badgePillEl.classList.toggle('miracle', this.miracleUnlocked);

    const tabBadge = this.root.querySelector('#drawer-tab-egg-badge');
    if (tabBadge) {
      tabBadge.textContent = this.miracleUnlocked ? '✦' : `${found}/${total}`;
      tabBadge.classList.toggle('miracle', this.miracleUnlocked);
    }

    const countPill = this.root.querySelector('#compendium-count-pill');
    if (countPill) countPill.textContent = `${found}/${total}`;
    const sub = this.root.querySelector('#compendium-sub');
    if (sub) {
      sub.textContent = this.miracleUnlocked
        ? '10 项神奇机关已全部点亮，奇迹大秀已解锁！'
        : `再发现 ${total - found} 处客厅机关，解锁金色飘雪奇迹`;
    }
    const listEl = this.root.querySelector('#compendium-list');
    if (listEl) {
      listEl.innerHTML = INTERIOR_EGG_CATALOG.map((item) => {
        const done = this.discoveredEggs.has(item.id);
        return `
          <div class="compendium-item ${done ? 'done' : ''}">
            <span class="compendium-check">${done ? ICONS.check : ''}</span>
            <div class="compendium-item-text">
              <div class="compendium-item-title">${item.label}</div>
              <div class="compendium-item-hint">${item.hint}</div>
            </div>
          </div>
        `;
      }).join('');
    }
    const replayBtn = this.root.querySelector<HTMLButtonElement>('#btn-replay-miracle');
    if (replayBtn) {
      replayBtn.style.display = this.miracleUnlocked ? 'inline-flex' : 'none';
    }
  }

  openSantaNoteModal(): void {
    this.santaNoteModalEl.classList.add('open');
  }

  private getDockStructureKey(): string {
    if (this.activeSpace === 'exterior') {
      return `ext|w:${this.walkModeOn}|a:${this.airdropActive}|s:${this.snowfightActive}`;
    }
    if (this.activeSpace === 'interior') {
      return `int|tr:${this.trainRideOn}|cat:${this.catPlayActive}|diy:${this.treeDiyActive}|pol:${this.polaroidActive}|pia:${this.pianoActive}|cw:${this.candleWishActive}`;
    }
    if (this.activeSpace === 'cameraSpace') {
      return `cam|sc:${this.cameraScattered}|f:${this.cameraFormation}|wc:${this.webcamRunning}:${this.webcamLoading}`;
    }
    return `globe|wc:${this.webcamRunning}:${this.webcamLoading}|txt:${this.globeCustomText}`;
  }

  /** 原地更新底栏选中态而不销毁重建 DOM，让纸飞机滑移高亮囊 60fps 丝滑飞渡 */
  private syncDockActiveStates(): boolean {
    const nextKey = this.getDockStructureKey();
    if (nextKey !== this.dockStructureKey) return false;

    if (this.activeSpace === 'exterior') {
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-ext-preset]').forEach((btn) => {
        btn.classList.toggle('active', !this.walkModeOn && btn.dataset.extPreset === this.extPreset);
      });
    } else if (this.activeSpace === 'interior') {
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-int-preset]').forEach((btn) => {
        btn.classList.toggle('active', !this.trainRideOn && btn.dataset.intPreset === this.intPreset);
      });
      const candleBtn = this.dockContainer.querySelector<HTMLButtonElement>('#dock-candle-mode');
      if (candleBtn) {
        candleBtn.classList.toggle('active', this.candleModeOn);
        candleBtn.setAttribute('aria-label', this.candleModeOn ? '切换为温馨暖光' : '切换为暗调炉火');
        const labelSpan = candleBtn.querySelector('span');
        if (labelSpan) labelSpan.textContent = this.candleModeOn ? '炉火' : '暖光';
      }
    } else if (this.activeSpace === 'snowGlobeSpace') {
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-globe-mode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.globeMode === this.globeMode);
      });
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-globe-theme]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.globeTheme === this.globeTheme);
      });
      this.dockContainer.querySelector('#globe-text-go')?.classList.toggle('active', this.globeMode === 'text');
      this.dockContainer.querySelector('#globe-aurora')?.classList.toggle('active', this.globeAurora);
      this.dockContainer.querySelector('#globe-gesture-guide-btn')?.classList.toggle('active', this.globeGestureGuideOpen);
      this.dockContainer.querySelector('#globe-gesture-card')?.classList.toggle('is-open', this.globeGestureGuideOpen);
      requestAnimationFrame(() => uiMotion.syncScope(this.dockContainer, false));
    } else {
      return false;
    }

    const activePreset = this.dockContainer.querySelector<HTMLElement>('.wheel-presets .dock-btn.active');
    if (activePreset) {
      requestAnimationFrame(() => {
        activePreset.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      });
    }
    return true;
  }

  private renderContextualDock(): void {
    if (this.syncDockActiveStates()) {
      return;
    }
    this.dockStructureKey = this.getDockStructureKey();

    if (this.activeSpace === 'exterior') {
      const presetBtns = EXTERIOR_CAMERA_PRESETS.map(
        (p) =>
          `<button type="button" class="dock-btn ${!this.walkModeOn && this.extPreset === p.id ? 'active' : ''}" data-ext-preset="${p.id}" title="${p.label}">${p.label}</button>`
      ).join('');
      const walkTip = this.walkModeOn
        ? `<div class="dock-floating-tip">雪街漫步 · <strong>WASD</strong> 移动 · 拖拽环顾 · <strong>F / Esc</strong> 退出</div>`
        : '';
      this.dockContainer.innerHTML = `
        <div class="dock-stack">
          ${walkTip}
          <div class="dock-bar dock-bar-wheel">
            <div class="camera-wheel">
              <button type="button" id="dock-prev-cam" class="wheel-step-btn" aria-label="上一个机位">${ICONS.chevronLeft}</button>
              <div class="wheel-presets" data-lg-group data-lg-pill="crimson">${presetBtns}</div>
              <button type="button" id="dock-next-cam" class="wheel-step-btn" aria-label="下一个机位">${ICONS.chevronRight}</button>
            </div>
            <span class="dock-divider"></span>
            <div class="dock-actions">
              <button type="button" id="dock-snowball-fight" class="dock-btn snowfight-btn ${this.snowfightActive ? 'active' : ''}" data-lg-spark="ice" data-lg-icon-anim="pop" title="开启 1956 雪夜打雪仗游乐场（快捷键 X）">
                ${ICONS.snowball}<span>${this.snowfightActive ? '退出雪仗' : '打雪仗'}</span>
              </button>
              <button type="button" id="dock-sleigh-airdrop" class="dock-btn airdrop-btn ${this.airdropActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pop" title="召唤圣诞老人盘旋空投礼盒（快捷键 G）">
                ${ICONS.gift}<span>${this.airdropActive ? '空投进行中' : '雪橇空投'}</span>
              </button>
              <button type="button" id="dock-enter-house" class="dock-btn accent" data-lg-spark="gold" data-lg-icon-anim="pop">${ICONS.door}<span>推门进客厅</span></button>
              <button type="button" id="dock-pure-mode" class="dock-btn icon-only" title="一键纯享（按 H 切换）" aria-label="一键纯享">${ICONS.eyeOff}</button>
            </div>
          </div>
        </div>
      `;
      this.dockContainer.querySelector('#dock-prev-cam')!.addEventListener('click', () => this.stepPreset(-1));
      this.dockContainer.querySelector('#dock-next-cam')!.addEventListener('click', () => this.stepPreset(1));
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-ext-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          this.extPreset = b.dataset.extPreset!;
          this.cinemaDriftOn = false;
          this.walkModeOn = false;
          this.actions.onSelectExteriorPreset(this.extPreset);
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        });
      });
      this.dockContainer.querySelector('#dock-snowball-fight')!.addEventListener('click', () => {
        this.actions.onToggleSnowballFight?.();
      });
      this.dockContainer.querySelector('#dock-sleigh-airdrop')!.addEventListener('click', () => {
        this.actions.onStartSleighAirdrop?.();
      });
      this.dockContainer.querySelector('#dock-enter-house')!.addEventListener('click', () => {
        this.actions.onNavigateSpace('interior');
      });
      this.dockContainer.querySelector('#dock-pure-mode')!.addEventListener('click', () => this.setUiHidden(true));
    } else if (this.activeSpace === 'interior') {
      const presetBtns = INTERIOR_CAMERA_PRESETS.map((p) => {
        const shortLabel = INTERIOR_SHORT_LABELS[p.id] ?? p.label;
        return `<button type="button" class="dock-btn ${!this.trainRideOn && this.intPreset === p.id ? 'active' : ''}" data-int-preset="${p.id}" title="${p.label}">${shortLabel}</button>`;
      }).join('');
      const rideTip = this.trainRideOn
        ? `<div class="dock-floating-tip">
             ${ICONS.train}<span>蒸汽小火车绕树跟车中 · 按 <strong>Esc</strong> 恢复自由视角</span>
             <button type="button" id="dock-open-train-studio" class="tip-mini-btn">控制台</button>
             <button type="button" id="dock-exit-train" class="tip-mini-btn">下车</button>
           </div>`
        : '';
      this.dockContainer.innerHTML = `
        <div class="dock-stack">
          ${rideTip}
          <div class="dock-bar dock-bar-wheel dock-bar-interior">
            <div class="camera-wheel">
              <button type="button" id="dock-prev-cam" class="wheel-step-btn" aria-label="上一个机位">${ICONS.chevronLeft}</button>
              <div class="wheel-presets" data-lg-group data-lg-pill="crimson">${presetBtns}</div>
              <button type="button" id="dock-next-cam" class="wheel-step-btn" aria-label="下一个机位">${ICONS.chevronRight}</button>
            </div>
            <span class="dock-divider"></span>
            <div class="dock-actions">
              <button type="button" id="dock-cat-play" class="dock-btn dock-action-btn catplay-btn ${this.catPlayActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pop" title="逗客厅小橘猫 · 激光红点 & 毛线球连锁彩蛋（快捷键 K）" aria-label="${this.catPlayActive ? '退出逗猫游乐场' : '开启逗猫游乐场'}">
                ${ICONS.paw}<span>${this.catPlayActive ? '退逗猫' : '逗猫'}</span>
              </button>
              <button type="button" id="dock-tree-diy" class="dock-btn dock-action-btn treediy-btn ${this.treeDiyActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pop" title="亲手装饰室内圣诞树 · 挂球、烫金心愿牌与合照水晶球（快捷键 D）" aria-label="${this.treeDiyActive ? '退出装饰圣诞树' : '亲手装饰圣诞树'}">
                ${ICONS.ornament}<span>${this.treeDiyActive ? '退挂饰' : '挂树饰'}</span>
              </button>
              <button type="button" id="dock-polaroid" class="dock-btn dock-action-btn polaroid-btn ${this.polaroidActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pop" title="1956 复古拍立得实景取景 · 甩一甩显影并同步小屋相册（快捷键 F）" aria-label="${this.polaroidActive ? '退出 1956 拍立得' : '开启 1956 拍立得'}">
                ${ICONS.polaroid}<span>${this.polaroidActive ? '退相机' : '拍立得'}</span>
              </button>
              <button type="button" id="dock-piano-party" class="dock-btn dock-action-btn piano-btn ${this.pianoActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pop" title="1956 魔法钢琴派对 · 闭眼敲任意键自动伴奏带动全屋彩灯共舞（快捷键 G）" aria-label="${this.pianoActive ? '收起魔法钢琴' : '开启魔法钢琴派对'}">
                ${ICONS.piano}<span>${this.pianoActive ? '收钢琴' : '钢琴'}</span>
              </button>
              <button type="button" id="dock-candle-wish" class="dock-btn dock-action-btn candlewish-btn ${this.candleWishActive ? 'active' : ''}" data-lg-spark="gold" data-lg-icon-anim="pulse" title="平安夜壁炉吹烛许愿 · 麦克风吹气或长按空格吹灭 3D 烛火（快捷键 W）" aria-label="${this.candleWishActive ? '退出吹烛许愿' : '开启壁炉吹烛许愿'}">
                ${ICONS.candleWish}<span>${this.candleWishActive ? '退许愿' : '吹烛'}</span>
              </button>
              <button type="button" id="dock-candle-mode" class="dock-btn dock-action-btn hearth-btn ${this.candleModeOn ? 'active' : ''}" data-lg-sound="toggle" data-lg-icon-anim="pulse" title="切换暗调炉火 / 温馨暖光" aria-label="${this.candleModeOn ? '切换为温馨暖光' : '切换为暗调炉火'}">
                ${ICONS.flame}<span>${this.candleModeOn ? '炉火' : '暖光'}</span>
              </button>
              <button type="button" id="dock-atmosphere-diy" class="dock-btn dock-action-btn" data-lg-icon-anim="pulse" title="树灯与客厅氛围 DIY 调光台（快捷键 L）" aria-label="树灯与客厅氛围 DIY 调光台">
                ${ICONS.sliders}<span>氛围</span>
              </button>
              <button type="button" id="dock-train-studio" class="dock-btn dock-action-btn ${this.trainRideOn ? 'active' : ''}" data-lg-icon-anim="pop" title="蒸汽小火车深度控制台（快捷键 T）" aria-label="蒸汽小火车深度控制台">
                ${ICONS.train}<span>火车</span>
              </button>
              <button type="button" id="dock-postcard-snap" class="dock-btn dock-action-btn" data-lg-spark="gold" data-lg-icon-anim="pop" title="咔嚓抓拍 1956 复古明信片（快捷键 C）" aria-label="抓拍 1956 复古明信片">
                ${ICONS.camera}<span>明信片</span>
              </button>
              <button type="button" id="dock-pure-mode" class="dock-btn dock-action-btn" title="隐藏全部界面纯享（按 H 恢复）" aria-label="纯享模式">
                ${ICONS.eyeOff}<span>纯享</span>
              </button>
            </div>
          </div>
        </div>
      `;
      this.dockContainer.querySelector('#dock-prev-cam')!.addEventListener('click', () => this.stepPreset(-1));
      this.dockContainer.querySelector('#dock-next-cam')!.addEventListener('click', () => this.stepPreset(1));
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-int-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          this.intPreset = b.dataset.intPreset!;
          this.trainRideOn = false;
          this.actions.onSelectInteriorPreset(this.intPreset);
          this.syncDrawerToggleStates();
          this.renderContextualDock();
        });
      });
      this.dockContainer.querySelector('#dock-open-train-studio')?.addEventListener('click', () => {
        this.actions.onToggleTrainStudio?.();
      });
      this.dockContainer.querySelector('#dock-exit-train')?.addEventListener('click', () => {
        this.trainRideOn = this.actions.onToggleTrainRide();
        this.syncDrawerToggleStates();
        this.renderContextualDock();
      });
      this.dockContainer.querySelector('#dock-cat-play')!.addEventListener('click', () => {
        this.actions.onToggleCatPlay?.();
      });
      this.dockContainer.querySelector('#dock-tree-diy')!.addEventListener('click', () => {
        this.actions.onToggleTreeDiy?.();
      });
      this.dockContainer.querySelector('#dock-polaroid')!.addEventListener('click', () => {
        this.actions.onTogglePolaroidStudio?.();
      });
      this.dockContainer.querySelector('#dock-piano-party')!.addEventListener('click', () => {
        this.actions.onTogglePianoStudio?.();
      });
      this.dockContainer.querySelector('#dock-candle-wish')!.addEventListener('click', () => {
        this.actions.onToggleCandleWish?.();
      });
      this.dockContainer.querySelector('#dock-candle-mode')!.addEventListener('click', () => {
        this.candleModeOn = this.actions.onToggleCandleMode();
        this.renderContextualDock();
      });
      this.dockContainer.querySelector('#dock-atmosphere-diy')!.addEventListener('click', () => {
        this.actions.onToggleAtmosphereStudio?.();
      });
      this.dockContainer.querySelector('#dock-train-studio')!.addEventListener('click', () => {
        this.actions.onToggleTrainStudio?.();
      });
      this.dockContainer.querySelector('#dock-postcard-snap')!.addEventListener('click', () => {
        this.actions.onOpenPostcardStudio?.();
      });
      this.dockContainer.querySelector('#dock-pure-mode')!.addEventListener('click', () => this.setUiHidden(true));
    } else if (this.activeSpace === 'cameraSpace') {
      const formLabels: Record<PhotoFormation, string> = {
        helix: '螺旋画廊',
        arc: '电影弧幕',
        sphere: '立体球阵',
        ring: '星环阵',
      };
      const camBtnLabel = this.webcamLoading ? '加载中…' : this.webcamRunning ? '关手势' : '手势控制';
      this.dockContainer.innerHTML = `
        <div class="dock-bar">
          <button type="button" id="cam-scatter" class="dock-btn ${this.cameraScattered ? 'active' : ''}">散开环绕</button>
          <button type="button" id="cam-form" class="dock-btn ${!this.cameraScattered ? 'active' : ''}">${formLabels[this.cameraFormation]}</button>
          <button type="button" id="cam-pinch" class="dock-btn">抓图放大</button>
          <span class="dock-divider"></span>
          <button type="button" id="btn-webcam" class="dock-btn ${this.webcamRunning ? 'camera-on' : ''}">${ICONS.hand}<span>${camBtnLabel}</span></button>
          <button type="button" id="cam-back" class="dock-btn accent" data-lg-spark="gold">${ICONS.door}<span>回客厅</span></button>
          <button type="button" id="dock-pure-mode" class="dock-btn icon-only" title="一键纯享（按 H 切换）" aria-label="一键纯享">${ICONS.eyeOff}</button>
        </div>
      `;
      this.dockContainer.querySelector('#cam-scatter')!.addEventListener('click', () => this.actions.onCameraScatter(true));
      this.dockContainer.querySelector('#cam-form')!.addEventListener('click', () => this.actions.onCameraCycleFormation());
      this.dockContainer.querySelector('#cam-pinch')!.addEventListener('click', () => this.actions.onCameraToggleFocus());
      this.dockContainer.querySelector('#btn-webcam')!.addEventListener('click', () => void this.actions.onToggleWebcamGesture());
      this.dockContainer.querySelector('#cam-back')!.addEventListener('click', () => this.actions.onNavigateSpace('interior'));
      this.dockContainer.querySelector('#dock-pure-mode')!.addEventListener('click', () => this.setUiHidden(true));
    } else {
      // Layer 3B: Snow Globe Particle Christmas Tree World (Liquid Glass 2.0)
      const camBtnLabel = this.webcamLoading ? '加载中…' : this.webcamRunning ? '关手势' : '手势魔法';
      const themeBtns = SNOW_GLOBE_THEME_ORDER.map((id) => {
        const spec = SNOW_GLOBE_THEMES[id];
        const activeCls = this.globeTheme === id ? 'active' : '';
        return `
          <button type="button" class="dock-btn globe-theme-btn ${activeCls}" data-globe-theme="${id}" data-lg-spark="gold" title="${spec.label} · ${spec.subtitle}">
            <span class="globe-swatch-gem" style="--gem-a:${spec.swatch[0]};--gem-b:${spec.swatch[1]};--gem-c:${spec.swatch[2]};"></span>
            <span>${spec.label}</span>
          </button>
        `;
      }).join('');

      this.dockContainer.innerHTML = `
        <div class="dock-stack globe-dock-stack">
          <div id="globe-gesture-card" class="globe-gesture-card ${this.globeGestureGuideOpen ? 'is-open' : ''}" role="region" aria-label="手势魔法图鉴">
            <div class="globe-gesture-card__head">
              <span class="globe-gesture-card__title">${ICONS.sparkle}<span>星河手势魔法图鉴 · 单手玩满 + 双手惊喜</span></span>
              <button type="button" id="globe-gesture-card-close" class="globe-gesture-card__close" aria-label="收起图鉴">✕</button>
            </div>
            <div class="globe-gesture-grid">
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">🖐️</span>
                <div class="globe-gesture-copy"><strong>张掌 · 化星河</strong><span>展开三旋臂星河，开合度实时调张力</span></div>
              </div>
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">✊</span>
                <div class="globe-gesture-copy"><strong>握拳 · 聚圣诞树</strong><span>40K 星尘丝滑重聚 13 层垂枝树</span></div>
              </div>
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">☝️</span>
                <div class="globe-gesture-copy"><strong>单指 / 鼠标 · 拨星尘</strong><span>3D 涡流斥力涟漪与星尘魔杖光丝</span></div>
              </div>
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">👌</span>
                <div class="globe-gesture-copy"><strong>捏合 · 赏悬浮相框</strong><span>准星悬停相片亮起后捏合放大</span></div>
              </div>
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">✌️</span>
                <div class="globe-gesture-copy"><strong>剪刀手 · 流光换色</strong><span>触发中心脉冲波切换 4 套电影主题</span></div>
              </div>
              <div class="globe-gesture-item">
                <span class="globe-gesture-glyph">🙌</span>
                <div class="globe-gesture-copy"><strong>双手拉开 / 合拢</strong><span>无级缩放镜头景深并唤出星河爆发</span></div>
              </div>
            </div>
          </div>

          <div class="globe-top-strip">
            <div class="globe-theme-bar" data-lg-group data-lg-pill="gold" aria-label="电影色彩主题">
              ${themeBtns}
            </div>
            <div class="text-morph-bar globe-text-bar">
              <span class="globe-text-icon" aria-hidden="true">${ICONS.sparkle}</span>
              <input id="globe-text-input" class="text-morph-input" type="text" maxlength="22" value="${this.escapeHtml(this.globeCustomText)}" placeholder="输入中英文化作 3D 衬线星字…" aria-label="自定义3D粒子文字" />
              <button type="button" id="globe-text-go" class="dock-btn globe-text-submit ${this.globeMode === 'text' ? 'active' : ''}" data-lg-spark="aurora">粒子字</button>
            </div>
          </div>

          <div class="dock-bar globe-main-dock">
            <div class="dock-mode-group" data-lg-group data-lg-pill="gold">
              <button type="button" class="dock-btn ${this.globeMode === 'tree' ? 'active' : ''}" data-globe-mode="tree">圣诞树</button>
              <button type="button" class="dock-btn ${this.globeMode === 'galaxy' ? 'active' : ''}" data-globe-mode="galaxy">星河</button>
              <button type="button" class="dock-btn ${this.globeMode === 'snowflake' ? 'active' : ''}" data-globe-mode="snowflake">雪花</button>
              <button type="button" class="dock-btn ${this.globeMode === 'sphere' ? 'active' : ''}" data-globe-mode="sphere">星云</button>
            </div>
            <span class="dock-divider"></span>
            <button type="button" id="globe-replay" class="dock-btn" data-lg-spark="gold" title="重温星尘漩涡破镜升腾出场仪式">升腾</button>
            <button type="button" id="globe-pinch" class="dock-btn" title="按一下随机切换下一张不重复的珍藏照片（点空白处收起）">看照片</button>
            <button type="button" id="globe-aurora" class="dock-btn ${this.globeAurora ? 'active' : ''}" data-lg-spark="aurora">极光</button>
            <span class="dock-divider"></span>
            <button type="button" id="btn-webcam" class="dock-btn ${this.webcamRunning ? 'camera-on' : ''}">${ICONS.hand}<span>${camBtnLabel}</span></button>
            <button type="button" id="globe-gesture-guide-btn" class="dock-btn ${this.globeGestureGuideOpen ? 'active' : ''}" title="查看单手与双手魔法手势图鉴">图鉴</button>
            <button type="button" id="globe-back" class="dock-btn accent" data-lg-spark="gold">${ICONS.door}<span>回客厅</span></button>
            <button type="button" id="dock-pure-mode" class="dock-btn icon-only" title="一键纯享（按 H 切换）" aria-label="一键纯享">${ICONS.eyeOff}</button>
          </div>
        </div>
      `;

      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-globe-mode]').forEach((b) => {
        b.addEventListener('click', () => {
          this.actions.onGlobeSetMode(b.dataset.globeMode as SnowGlobeMode);
        });
      });
      this.dockContainer.querySelectorAll<HTMLButtonElement>('[data-globe-theme]').forEach((b) => {
        b.addEventListener('click', () => {
          this.actions.onGlobeSetTheme(b.dataset.globeTheme as SnowGlobeThemeId);
        });
      });
      const textInput = this.dockContainer.querySelector<HTMLInputElement>('#globe-text-input')!;
      const applyText = () => {
        const v = textInput.value.trim();
        if (v) this.actions.onGlobeApplyText(v);
      };
      this.dockContainer.querySelector('#globe-text-go')!.addEventListener('click', applyText);
      textInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') applyText();
      });
      this.dockContainer.querySelector('#globe-replay')!.addEventListener('click', () => {
        this.actions.onGlobeReplayEntrance();
      });
      this.dockContainer.querySelector('#globe-pinch')!.addEventListener('click', () => this.actions.onGlobeToggleFocusPhoto());
      this.dockContainer.querySelector('#globe-aurora')!.addEventListener('click', () => this.actions.onGlobeToggleAurora());
      this.dockContainer.querySelector('#btn-webcam')!.addEventListener('click', () => void this.actions.onToggleWebcamGesture());
      this.dockContainer.querySelector('#globe-gesture-guide-btn')!.addEventListener('click', () => {
        this.globeGestureGuideOpen = !this.globeGestureGuideOpen;
        this.syncDockActiveStates();
      });
      this.dockContainer.querySelector('#globe-gesture-card-close')!.addEventListener('click', () => {
        this.globeGestureGuideOpen = false;
        this.syncDockActiveStates();
      });
      this.dockContainer.querySelector('#globe-back')!.addEventListener('click', () => this.actions.onNavigateSpace('interior'));
      this.dockContainer.querySelector('#dock-pure-mode')!.addEventListener('click', () => this.setUiHidden(true));
    }

    // 窄视口下将当前激活机位平滑滚入可视区域中央，避免被横向滚动裁切，并校准滑移高亮囊
    const activePreset = this.dockContainer.querySelector<HTMLElement>('.wheel-presets .dock-btn.active');
    requestAnimationFrame(() => {
      if (activePreset) {
        activePreset.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
      }
      uiMotion.syncScope(this.dockContainer, true);
    });
  }

  private escapeHtml(str: string): string {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  private updateSoundButton(): void {
    this.soundBtn.innerHTML = `${this.soundOn ? ICONS.soundOn : ICONS.soundOff}<span>${this.soundOn ? '声景开启' : '声景静音'}</span>`;
    this.soundBtn.classList.toggle('active', this.soundOn);
  }

  /** Sync sound button visual state when audio is enabled/disabled externally (e.g. first-click auto-unlock) */
  setSoundState(on: boolean): void {
    this.soundOn = on;
    this.updateSoundButton();
  }

  /** Close all 4 native HUD modals (photo album, legacy postcard, surprise preview, Santa thank-you note) */
  closeNativeModals(): void {
    this.photoModalEl.classList.remove('open');
    this.postcardModalEl.classList.remove('open');
    this.surpriseModalEl.classList.remove('open');
    this.santaNoteModalEl.classList.remove('open');
  }

  private updateQualityButton(): void {
    const labels: Record<QualityLevel, string> = {
      cinematic: '电影画质',
      balanced: '均衡默认',
      eco: '流畅节能',
    };
    this.qualityBtn.innerHTML = `${ICONS.sparkle}<span>${labels[this.quality]}</span>`;
  }

  setUiHidden(hidden: boolean): void {
    if (this.finaleLocked && !hidden) return;
    this.uiHidden = hidden;
    if (hidden) this.setDrawerOpen(false);
    this.root.classList.toggle('ui-hidden', hidden);
    this.actions.onUiHiddenChange?.(hidden);
  }

  updateHoverTooltip(payload: HoverPayload): void {
    if (!payload.meta || this.uiHidden || this.drawerOpen) {
      if (this.tooltipVisible) {
        this.tooltipVisible = false;
        this.tooltipEl.classList.remove('visible');
      }
      return;
    }
    if (payload.meta.label !== this.tooltipLastLabel) {
      this.tooltipLastLabel = payload.meta.label;
      this.tooltipTitleEl.textContent = payload.meta.label;
    }
    if (payload.meta.hint !== this.tooltipLastHint) {
      this.tooltipLastHint = payload.meta.hint;
      this.tooltipHintEl.textContent = payload.meta.hint;
    }
    const x = Math.round(Math.min(window.innerWidth - 260, Math.max(12, payload.clientX)));
    const y = Math.round(Math.min(window.innerHeight - 80, Math.max(12, payload.clientY)));
    if (x !== this.tooltipLastX || y !== this.tooltipLastY) {
      this.tooltipLastX = x;
      this.tooltipLastY = y;
      this.tooltipEl.style.transform = `translate3d(${x + 14}px, ${y - 14}px, 0)`;
    }
    if (!this.tooltipVisible) {
      this.tooltipVisible = true;
      this.tooltipEl.classList.add('visible');
    }
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, 3400);
  }

  openPhotoModal(): void {
    this.photoModalEl.classList.add('open');
  }

  renderPhotoGallery(activePhotos: PhotoItem[], userCount: number): void {
    const presetCount = activePhotos.filter((p) => p.isDefault).length;
    if (userCount > 0 && presetCount > 0) {
      this.photoCountEl.textContent = `共 ${activePhotos.length} 张照片（含 ${presetCount} 张专属预置合照 + ${userCount} 张新上传）`;
    } else if (userCount > 0) {
      this.photoCountEl.textContent = `已保存 ${userCount} 张个人照片（IndexedDB 持久化）`;
    } else if (presetCount > 0) {
      this.photoCountEl.textContent = `已内置 ${presetCount} 张专属珍藏合照 · 还可继续上传或用拍立得冲印新照片`;
    } else {
      this.photoCountEl.textContent = '相册当前为空 · 上传照片或用拍立得冲印后将同步全场景';
    }

    const resetBtn = this.root.querySelector<HTMLButtonElement>('#btn-reset-photos');
    if (resetBtn) {
      resetBtn.disabled = userCount === 0;
      resetBtn.style.opacity = userCount === 0 ? '0.45' : '';
      resetBtn.style.pointerEvents = userCount === 0 ? 'none' : '';
    }

    if (activePhotos.length === 0) {
      this.photoGridEl.innerHTML = `
        <div class="photo-grid-empty">
          <div class="photo-grid-empty-title">暂未放入任何照片</div>
          <div class="photo-grid-empty-desc">点击上方区域上传你的本地照片，或在客厅使用「1956 复古拍立得」拍照，即可点亮茶几相框、圣诞袜惊喜、照相机 3D 空间与水晶球星河。</div>
        </div>
      `;
      return;
    }

    this.photoGridEl.innerHTML = activePhotos
      .map(
        (p) => `
        <div class="photo-thumb-card">
          <img src="${p.dataUrl}" alt="${this.escapeHtml(p.title)}" />
          <button type="button" class="photo-thumb-del" data-del-photo="${p.id}" aria-label="删除照片">${ICONS.close}</button>
          <div class="photo-thumb-tag">${this.escapeHtml(p.title)}</div>
        </div>
      `
      )
      .join('');

    this.photoGridEl.querySelectorAll<HTMLButtonElement>('[data-del-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        void this.actions.onDeletePhoto(btn.dataset.delPhoto!);
      });
    });
  }

  openPostcardModal(): void {
    this.renderPostcard();
    this.postcardModalEl.classList.add('open');
  }

  private renderPostcard(): void {
    const card = POSTCARD_MESSAGES[this.postcardIdx];
    this.root.querySelector('#postcard-heading')!.textContent = card.heading;
    this.root.querySelector('#postcard-body')!.textContent = card.body;
    this.root.querySelector('#postcard-sign')!.textContent = card.sign;
  }

  openPhotoSurpriseModal(photo: PhotoItem, sourceLabel: string): void {
    this.surpriseSourceEl.textContent = sourceLabel;
    this.surpriseImgEl.src = photo.dataUrl;
    this.surpriseTitleEl.textContent = photo.title;
    this.surpriseCaptionEl.textContent = photo.caption;
    this.surpriseModalEl.classList.add('open');
  }

  updatePerfStats(stats: PerfStats): void {
    if (!this.perfVisible) return;
    this.perfEl.textContent = `${stats.fps} FPS | DC: ${stats.drawCalls} | Tris: ${(stats.triangles / 1000).toFixed(1)}k | GTAO: ${stats.aoActive ? 'ON' : 'OFF'} | ${stats.activeSpace} | ${stats.quality}`;
  }
}
