import type { ChristmasAudioEngine } from '../audio/ChristmasAudio';
import {
  FORTUNE_EMBLEM_META,
  getSurpriseConfig,
  RARITY_META,
  subscribeSurpriseConfig,
  type FortuneEmblem,
  type SurpriseConfig,
  type VoucherRarity,
} from '../config/surpriseConfig';
import type {
  BlindBoxOpenResult,
  BlindBoxTier,
  OwnedVoucher,
  SurpriseStateSnapshot,
  SurpriseStateStore,
} from '../core/SurpriseStateStore';
import { UI_ICONS } from './icons';
import { uiMotion, type SparkPalette } from './UiMotionEngine';

type WalletFilterKey = 'all' | VoucherRarity | 'sealed';

export interface VoucherWalletCallbacks {
  onToast: (msg: string) => void;
  onTriggerFinalePreview?: () => void;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  color: string;
  shape: 'rect' | 'star' | 'circle';
  alpha: number;
  life: number;
  maxLife: number;
}

const MODAL_ICONS = {
  close: UI_ICONS.close,
  gift: UI_ICONS.gift,
  ticket: UI_ICONS.ticket,
  download: UI_ICONS.download,
  sparkle: UI_ICONS.sparkle,
  stamp: UI_ICONS.stamp,
  reset: UI_ICONS.reset,
};

interface CrackerSvgPalette {
  bodyTop: string;
  bodyMid: string;
  bodyBot: string;
  tailTop: string;
  tailMid: string;
  tailBot: string;
  ribbonLight: string;
  ribbonMid: string;
  ribbonDark: string;
  ribbonTrim: string;
  bandLight: string;
  bandMid: string;
  bandDark: string;
  sealBgTop: string;
  sealBgBot: string;
  sealRing: string;
  sealText: string;
  strokeGold: string;
  patternStroke: string;
  glowCore: string;
  tearPaper: string;
}

const CRACKER_SVG_PALETTES: Record<BlindBoxTier, CrackerSvgPalette> = {
  standard: {
    bodyTop: '#2e714f',
    bodyMid: '#18442f',
    bodyBot: '#0b2217',
    tailTop: '#255e41',
    tailMid: '#153a28',
    tailBot: '#091b12',
    ribbonLight: '#df4a56',
    ribbonMid: '#9f1d29',
    ribbonDark: '#5b0c14',
    ribbonTrim: 'rgba(248, 224, 162, 0.82)',
    bandLight: '#fff0c8',
    bandMid: '#d9b162',
    bandDark: '#8b6322',
    sealBgTop: '#a2212d',
    sealBgBot: '#550c14',
    sealRing: '#f4d692',
    sealText: '#fff6de',
    strokeGold: 'rgba(242, 214, 148, 0.58)',
    patternStroke: 'rgba(248, 224, 168, 0.11)',
    glowCore: '#f6dc9b',
    tearPaper: '#f3e5c7',
  },
  golden: {
    bodyTop: '#ddb564',
    bodyMid: '#9f7328',
    bodyBot: '#573a0f',
    tailTop: '#cca150',
    tailMid: '#8a601e',
    tailBot: '#4c320c',
    ribbonLight: '#337955',
    ribbonMid: '#1b4a33',
    ribbonDark: '#0c2619',
    ribbonTrim: 'rgba(255, 240, 194, 0.88)',
    bandLight: '#fff8e2',
    bandMid: '#e6c070',
    bandDark: '#9e7024',
    sealBgTop: '#9c1e2a',
    sealBgBot: '#540c13',
    sealRing: '#fff0c2',
    sealText: '#fff9ea',
    strokeGold: 'rgba(255, 240, 192, 0.72)',
    patternStroke: 'rgba(255, 248, 220, 0.14)',
    glowCore: '#ffe69f',
    tearPaper: '#fbf1d8',
  },
  ssr: {
    bodyTop: '#aa2847',
    bodyMid: '#6b1229',
    bodyBot: '#350612',
    tailTop: '#d7ae5c',
    tailMid: '#956920',
    tailBot: '#54380d',
    ribbonLight: '#fff9e6',
    ribbonMid: '#e8c272',
    ribbonDark: '#9e7128',
    ribbonTrim: 'rgba(255, 250, 232, 0.92)',
    bandLight: '#fff8e0',
    bandMid: '#ecc776',
    bandDark: '#a37524',
    sealBgTop: '#b92646',
    sealBgBot: '#5e0a20',
    sealRing: '#fff2c6',
    sealText: '#fffaf0',
    strokeGold: 'rgba(255, 238, 184, 0.80)',
    patternStroke: 'rgba(255, 232, 166, 0.16)',
    glowCore: '#ffecae',
    tearPaper: '#fff4d6',
  },
};

const CRACKER_SEAM_PATH =
  'L165 68 L173 79 L166 91 L174 102 L166 113 L173 124 L165 135 L170 146';

function buildVintageCrackerSvg(tier: BlindBoxTier): string {
  const p = CRACKER_SVG_PALETTES[tier];
  const uid = `vwmC_${tier}`;
  const leftBodyPath = `M86 64 Q89 58 96 58 L170 58 ${CRACKER_SEAM_PATH} L96 146 Q89 146 86 140 Q82 124 82 102 Q82 80 86 64 Z`;
  const rightBodyPath = `M170 58 L244 58 Q251 58 254 64 Q258 80 258 102 Q258 124 254 140 Q251 146 244 146 L170 146 L165 135 L173 124 L166 113 L174 102 L166 91 L173 79 L165 68 Z`;
  const leftTailPath =
    'M82 82 L26 52 L19 62 L27 72 L18 82 L26 92 L18 102 L26 112 L18 122 L27 132 L19 142 L26 152 L82 122 Z';
  const rightTailPath =
    'M258 82 L314 52 L321 62 L313 72 L322 82 L314 92 L322 102 L314 112 L322 122 L313 132 L321 142 L314 152 L258 122 Z';

  return `
    <svg class="vwm-cracker-svg" viewBox="0 0 340 198" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}_cyl" x1="0" y1="58" x2="0" y2="146" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${p.bodyTop}"/>
          <stop offset="28%" stop-color="${p.bodyTop}"/>
          <stop offset="62%" stop-color="${p.bodyMid}"/>
          <stop offset="100%" stop-color="${p.bodyBot}"/>
        </linearGradient>
        <linearGradient id="${uid}_tail" x1="0" y1="52" x2="0" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${p.tailTop}"/>
          <stop offset="56%" stop-color="${p.tailMid}"/>
          <stop offset="100%" stop-color="${p.tailBot}"/>
        </linearGradient>
        <linearGradient id="${uid}_gloss" x1="0" y1="58" x2="0" y2="146" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="rgba(255,250,236,0.22)"/>
          <stop offset="18%" stop-color="rgba(255,248,228,0.34)"/>
          <stop offset="32%" stop-color="rgba(255,248,228,0.04)"/>
          <stop offset="72%" stop-color="rgba(0,0,0,0.03)"/>
          <stop offset="100%" stop-color="rgba(0,0,0,0.42)"/>
        </linearGradient>
        <linearGradient id="${uid}_rib" x1="0" y1="74" x2="0" y2="130" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${p.ribbonLight}"/>
          <stop offset="50%" stop-color="${p.ribbonMid}"/>
          <stop offset="100%" stop-color="${p.ribbonDark}"/>
        </linearGradient>
        <linearGradient id="${uid}_band" x1="0" y1="58" x2="0" y2="146" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${p.bandLight}"/>
          <stop offset="48%" stop-color="${p.bandMid}"/>
          <stop offset="100%" stop-color="${p.bandDark}"/>
        </linearGradient>
        <radialGradient id="${uid}_seal" cx="42%" cy="34%" r="68%">
          <stop offset="0%" stop-color="${p.sealBgTop}"/>
          <stop offset="100%" stop-color="${p.sealBgBot}"/>
        </radialGradient>
        <radialGradient id="${uid}_flash" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="30%" stop-color="#fff4c9" stop-opacity="0.92"/>
          <stop offset="65%" stop-color="${p.glowCore}" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="${p.glowCore}" stop-opacity="0"/>
        </radialGradient>
        <pattern id="${uid}_pat" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="14" stroke="${p.patternStroke}" stroke-width="1"/>
          <line x1="0" y1="0" x2="14" y2="0" stroke="${p.patternStroke}" stroke-width="0.9"/>
          ${tier === 'ssr' ? `<circle cx="7" cy="7" r="1.15" fill="${p.patternStroke}"/>` : ''}
        </pattern>
        <clipPath id="${uid}_clipL">
          <path d="${leftBodyPath}"/>
        </clipPath>
        <clipPath id="${uid}_clipR">
          <path d="${rightBodyPath}"/>
        </clipPath>
        <filter id="${uid}_drop" x="-14%" y="-18%" width="128%" height="148%">
          <feDropShadow dx="0" dy="12" stdDeviation="10" flood-color="#030705" flood-opacity="0.62"/>
        </filter>
      </defs>

      <!-- 展台柔和接地阴影 -->
      <ellipse class="vwm-cracker-shadow" cx="170" cy="172" rx="122" ry="12" fill="rgba(2, 6, 4, 0.58)"/>
      <ellipse cx="170" cy="170" rx="82" ry="6" fill="${p.glowCore}" opacity="0.11"/>

      <!-- 拉响瞬间中央爆裂金白星辉 -->
      <g class="vwm-cracker-flash">
        <circle cx="170" cy="102" r="76" fill="url(#${uid}_flash)"/>
        <g class="vwm-cracker-sparks" stroke="#fff6d6" stroke-linecap="round">
          <line x1="170" y1="42" x2="170" y2="16" stroke-width="2.4"/>
          <line x1="170" y1="162" x2="170" y2="186" stroke-width="2.4"/>
          <line x1="138" y1="68" x2="116" y2="44" stroke-width="2"/>
          <line x1="202" y1="68" x2="224" y2="44" stroke-width="2"/>
          <line x1="138" y1="136" x2="116" y2="160" stroke-width="2"/>
          <line x1="202" y1="136" x2="224" y2="160" stroke-width="2"/>
          <line x1="154" y1="54" x2="144" y2="30" stroke-width="1.4" opacity="0.82"/>
          <line x1="186" y1="54" x2="196" y2="30" stroke-width="1.4" opacity="0.82"/>
          <line x1="154" y1="150" x2="144" y2="174" stroke-width="1.4" opacity="0.82"/>
          <line x1="186" y1="150" x2="196" y2="174" stroke-width="1.4" opacity="0.82"/>
        </g>
        <path d="M170 68 L175 94 L201 102 L175 110 L170 136 L165 110 L139 102 L165 94 Z" fill="#fffdf2" opacity="0.96"/>
      </g>

      <!-- 左半截圣诞拉炮（可向左扯开弹飞） -->
      <g class="vwm-cracker-half left" filter="url(#${uid}_drop)">
        <!-- 左侧折褶锯齿扇尾 -->
        <path d="${leftTailPath}" fill="url(#${uid}_tail)" stroke="${p.strokeGold}" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="${leftTailPath}" fill="url(#${uid}_pat)" opacity="0.72"/>
        <path d="${leftTailPath}" fill="url(#${uid}_gloss)" opacity="0.75"/>
        <!-- 扇尾折褶立体线条 -->
        <line x1="78" y1="88" x2="26" y2="66" stroke="rgba(0,0,0,0.28)" stroke-width="1.3"/>
        <line x1="78" y1="95" x2="22" y2="85" stroke="rgba(255,244,214,0.20)" stroke-width="1.1"/>
        <line x1="78" y1="102" x2="21" y2="102" stroke="rgba(0,0,0,0.26)" stroke-width="1.2"/>
        <line x1="78" y1="109" x2="22" y2="119" stroke="rgba(255,244,214,0.16)" stroke-width="1"/>
        <line x1="78" y1="116" x2="26" y2="138" stroke="rgba(0,0,0,0.32)" stroke-width="1.3"/>
        <!-- 扇尾滚金装饰边 -->
        <line x1="36" y1="59" x2="36" y2="145" stroke="${p.bandLight}" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.48"/>

        <!-- 左半段卷筒主体（含锯齿撕裂边） -->
        <path d="${leftBodyPath}" fill="url(#${uid}_cyl)"/>
        <path d="${leftBodyPath}" fill="url(#${uid}_pat)"/>
        <g clip-path="url(#${uid}_clipL)">
          <!-- 左侧烫金饰边带 -->
          <rect x="92" y="58" width="5" height="88" fill="url(#${uid}_band)" opacity="0.92"/>
          <rect x="100" y="58" width="2" height="88" fill="${p.bandLight}" opacity="0.7"/>
          <!-- 中央宽幅复古腰封（左半） -->
          <rect x="134" y="58" width="38" height="88" fill="url(#${uid}_band)" opacity="${tier === 'ssr' ? '0.94' : '0.24'}"/>
          <line x1="134" y1="58" x2="134" y2="146" stroke="${p.bandLight}" stroke-width="1.2" opacity="0.82"/>
          <!-- 复古椭圆压纹金盾（左半） -->
          <ellipse cx="170" cy="102" rx="30" ry="26" fill="url(#${uid}_seal)" stroke="${p.sealRing}" stroke-width="1.6"/>
          <ellipse cx="170" cy="102" rx="25" ry="21" stroke="${p.sealRing}" stroke-width="0.75" stroke-dasharray="2 2" opacity="0.75"/>
          <text x="170" y="107.5" text-anchor="middle" fill="${p.sealText}" font-family="'Cormorant Garamond', 'Baskerville Old Face', Georgia, serif" font-size="16" font-weight="700" letter-spacing="1.6">1956</text>
          <path d="M170 83 L171.6 86.8 L175.4 88.4 L171.6 90 L170 93.8 L168.4 90 L164.6 88.4 L168.4 86.8 Z" fill="${p.sealRing}" opacity="0.88"/>
          <!-- 筒体高光与阴影覆层 -->
          <rect x="82" y="58" width="94" height="88" fill="url(#${uid}_gloss)"/>
          <!-- 锯齿断面微白棉纸边（拉响后清晰可见） -->
          <path d="M170 58 ${CRACKER_SEAM_PATH}" stroke="${p.tearPaper}" stroke-width="1.5" opacity="0.34"/>
        </g>
        <path d="M86 64 Q89 58 96 58 L170 58 M170 146 L96 146 Q89 146 86 140" stroke="${p.strokeGold}" stroke-width="1.25" stroke-linecap="round"/>

        <!-- 左侧束腰真丝丝带与立体蝴蝶结 -->
        <g class="vwm-cracker-knot">
          <rect x="78" y="79" width="9.5" height="46" rx="4.2" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.9"/>
          <!-- 顶部小蝴蝶结 -->
          <path d="M82.5 80 C76 72 65 65 63 72 C61 78 72 82 81.5 82 Z" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.8"/>
          <path d="M83 80 C89 71 99 65 101 72 C103 78 93 82 84 82 Z" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.8"/>
          <!-- 下垂燕尾丝带 -->
          <path d="M81 124 C77 134 70 143 66 148 L72 146 L74 152 C79 144 83 134 84 125 Z" fill="url(#${uid}_rib)" opacity="0.92"/>
          <path d="M84.5 124 C88 133 93 141 97 146 L92 145 L90 150 C86 142 84 134 83 125 Z" fill="url(#${uid}_rib)" opacity="0.86"/>
        </g>
      </g>

      <!-- 右半截圣诞拉炮（可向右扯开弹飞） -->
      <g class="vwm-cracker-half right" filter="url(#${uid}_drop)">
        <!-- 右侧折褶锯齿扇尾 -->
        <path d="${rightTailPath}" fill="url(#${uid}_tail)" stroke="${p.strokeGold}" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="${rightTailPath}" fill="url(#${uid}_pat)" opacity="0.72"/>
        <path d="${rightTailPath}" fill="url(#${uid}_gloss)" opacity="0.75"/>
        <line x1="262" y1="88" x2="314" y2="66" stroke="rgba(0,0,0,0.28)" stroke-width="1.3"/>
        <line x1="262" y1="95" x2="318" y2="85" stroke="rgba(255,244,214,0.20)" stroke-width="1.1"/>
        <line x1="262" y1="102" x2="319" y2="102" stroke="rgba(0,0,0,0.26)" stroke-width="1.2"/>
        <line x1="262" y1="109" x2="318" y2="119" stroke="rgba(255,244,214,0.16)" stroke-width="1"/>
        <line x1="262" y1="116" x2="314" y2="138" stroke="rgba(0,0,0,0.32)" stroke-width="1.3"/>
        <line x1="304" y1="59" x2="304" y2="145" stroke="${p.bandLight}" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.48"/>

        <!-- 右半段卷筒主体（与左侧完美咬合） -->
        <path d="${rightBodyPath}" fill="url(#${uid}_cyl)"/>
        <path d="${rightBodyPath}" fill="url(#${uid}_pat)"/>
        <g clip-path="url(#${uid}_clipR)">
          <!-- 右侧烫金饰边带 -->
          <rect x="243" y="58" width="5" height="88" fill="url(#${uid}_band)" opacity="0.92"/>
          <rect x="238" y="58" width="2" height="88" fill="${p.bandLight}" opacity="0.7"/>
          <!-- 中央宽幅复古腰封（右半） -->
          <rect x="168" y="58" width="38" height="88" fill="url(#${uid}_band)" opacity="${tier === 'ssr' ? '0.94' : '0.24'}"/>
          <line x1="206" y1="58" x2="206" y2="146" stroke="${p.bandLight}" stroke-width="1.2" opacity="0.82"/>
          <!-- 复古椭圆压纹金盾（右半） -->
          <ellipse cx="170" cy="102" rx="30" ry="26" fill="url(#${uid}_seal)" stroke="${p.sealRing}" stroke-width="1.6"/>
          <ellipse cx="170" cy="102" rx="25" ry="21" stroke="${p.sealRing}" stroke-width="0.75" stroke-dasharray="2 2" opacity="0.75"/>
          <text x="170" y="107.5" text-anchor="middle" fill="${p.sealText}" font-family="'Cormorant Garamond', 'Baskerville Old Face', Georgia, serif" font-size="16" font-weight="700" letter-spacing="1.6">1956</text>
          <path d="M170 83 L171.6 86.8 L175.4 88.4 L171.6 90 L170 93.8 L168.4 90 L164.6 88.4 L168.4 86.8 Z" fill="${p.sealRing}" opacity="0.88"/>
          <!-- 筒体高光与阴影覆层 -->
          <rect x="164" y="58" width="94" height="88" fill="url(#${uid}_gloss)"/>
          <!-- 锯齿断面微白棉纸边 -->
          <path d="M170 58 ${CRACKER_SEAM_PATH}" stroke="${p.tearPaper}" stroke-width="1.5" opacity="0.34"/>
        </g>
        <path d="M170 58 L244 58 Q251 58 254 64 M254 140 Q251 146 244 146 L170 146" stroke="${p.strokeGold}" stroke-width="1.25" stroke-linecap="round"/>

        <!-- 右侧束腰真丝丝带与立体蝴蝶结 -->
        <g class="vwm-cracker-knot">
          <rect x="252.5" y="79" width="9.5" height="46" rx="4.2" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.9"/>
          <path d="M257.5 80 C264 72 275 65 277 72 C279 78 268 82 258.5 82 Z" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.8"/>
          <path d="M257 80 C251 71 241 65 239 72 C237 78 247 82 256 82 Z" fill="url(#${uid}_rib)" stroke="${p.ribbonTrim}" stroke-width="0.8"/>
          <path d="M259 124 C263 134 270 143 274 148 L268 146 L266 152 C261 144 257 134 256 125 Z" fill="url(#${uid}_rib)" opacity="0.92"/>
          <path d="M255.5 124 C252 133 247 141 243 146 L248 145 L250 150 C254 142 256 134 257 125 Z" fill="url(#${uid}_rib)" opacity="0.86"/>
        </g>
      </g>

      <!-- 中缝微光撕拉提示线 -->
      <path class="vwm-cracker-seam" d="M170 59 ${CRACKER_SEAM_PATH}" stroke="#fff4cf" stroke-width="1.15" stroke-dasharray="2.5 3.5" opacity="0.48"/>

      <!-- SSR 专属顶部奇迹八芒星冠 -->
      ${
        tier === 'ssr'
          ? `<g class="vwm-svg-crown">
               <path d="M170 16 L173 26.5 L183.5 29.5 L173 32.5 L170 43 L167 32.5 L156.5 29.5 L167 26.5 Z" fill="#fff5d2"/>
               <circle cx="151" cy="36" r="1.8" fill="#ffe6a2" opacity="0.85"/>
               <circle cx="189" cy="36" r="1.8" fill="#ffe6a2" opacity="0.85"/>
             </g>`
          : ''
      }

      <!-- 轻盈悬浮星芒点缀 -->
      <g class="vwm-svg-twinkles" fill="#f9e6b3">
        <path class="vwm-twinkle t1" d="M44 36 L45.6 40.8 L50.4 42.4 L45.6 44 L44 48.8 L42.4 44 L37.6 42.4 L42.4 40.8 Z"/>
        <path class="vwm-twinkle t2" d="M296 34 L297.4 38.2 L301.6 39.6 L297.4 41 L296 45.2 L294.6 41 L290.4 39.6 L294.6 38.2 Z"/>
        <circle class="vwm-twinkle t3" cx="288" cy="158" r="1.7"/>
        <circle class="vwm-twinkle t4" cx="54" cy="154" r="1.5"/>
      </g>
    </svg>
  `;
}

export function buildFortuneEmblemSvg(emblem: FortuneEmblem = 'star'): string {
  const inner: Record<FortuneEmblem, string> = {
    cocoa: `
      <path d="M13 21 H31 V31 C31 35.5 27.5 38.5 22 38.5 C16.5 38.5 13 35.5 13 31 Z" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.08"/>
      <path d="M31 23.5 H34.5 C37 23.5 38.5 25.2 38.5 27.5 C38.5 29.8 37 31.5 34.5 31.5 H31" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <rect x="16.5" y="18.5" width="4.4" height="3.2" rx="1.2" fill="#d9a44b"/>
      <rect x="22.8" y="18.2" width="4.4" height="3.2" rx="1.2" fill="#d9a44b"/>
      <path d="M17.5 14.5 C16.5 12.2 19 11 18 8.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M22.5 13.8 C21.5 11.2 24.2 10 23.2 7.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M27.2 14.8 C26.2 12.6 28.4 11.4 27.5 9.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <line x1="11" y1="38.5" x2="34" y2="38.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    `,
    fireplace: `
      <rect x="9.5" y="12" width="29" height="4.2" rx="1.4" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.10"/>
      <path d="M12 16.2 V37.5 H36 V16.2" stroke="currentColor" stroke-width="1.7"/>
      <path d="M16.5 37.5 V26.5 C16.5 22 19.8 19.2 24 19.2 C28.2 19.2 31.5 22 31.5 26.5 V37.5" stroke="currentColor" stroke-width="1.6"/>
      <path d="M24 22.8 C26.8 25.8 28 28.4 27.2 31.4 C26.6 33.4 25.3 34.4 24 34.4 C22.5 34.4 21 33.2 20.8 31 C20.5 28.2 22.4 25.8 24 22.8 Z" fill="#d88332" fill-opacity="0.72" stroke="currentColor" stroke-width="1.2"/>
      <line x1="18.5" y1="35.6" x2="29.5" y2="33.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="18.5" y1="33.2" x2="29.5" y2="35.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="8" y1="37.5" x2="40" y2="37.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    `,
    gingerbread: `
      <path d="M9.5 23 L24 11 L38.5 23" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M13 21 V37.5 H35 V21" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.07"/>
      <path d="M20.5 37.5 V29.5 C20.5 27.5 22 26 24 26 C26 26 27.5 27.5 27.5 29.5 V37.5" stroke="currentColor" stroke-width="1.6"/>
      <circle cx="24" cy="18.5" r="2.5" fill="#d9a44b" stroke="currentColor" stroke-width="1.2"/>
      <path d="M13 22.5 Q15.7 25 18.5 22.5 Q21.2 25 24 22.5 Q26.7 25 29.5 22.5 Q32.2 25 35 22.5" stroke="#d9a44b" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M31 16.5 V12 H34.5 V19" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    `,
    holly: `
      <path d="M24 25 C19 18 11 16 9 20 C12 22 10 26 12 29 C16 28 19 30 23 27 Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.14" stroke-linejoin="round"/>
      <path d="M24 25 C29 18 37 16 39 20 C36 22 38 26 36 29 C32 28 29 30 25 27 Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.14" stroke-linejoin="round"/>
      <path d="M24 25 C21 17 20 11 24 9 C28 11 27 17 24 25 Z" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.10"/>
      <circle cx="24" cy="25.5" r="2.7" fill="#b72936" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="20.6" cy="29.4" r="2.4" fill="#b72936" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="27.4" cy="29.4" r="2.4" fill="#b72936" stroke="currentColor" stroke-width="1.1"/>
      <path d="M21 32 L17.5 38 M27 32 L30.5 38" stroke="#d9a44b" stroke-width="1.5" stroke-linecap="round"/>
    `,
    vinyl: `
      <circle cx="22.5" cy="24.5" r="13.5" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.09"/>
      <circle cx="22.5" cy="24.5" r="9.8" stroke="currentColor" stroke-width="0.9" stroke-dasharray="6 3"/>
      <circle cx="22.5" cy="24.5" r="5.2" fill="#d9a44b" fill-opacity="0.55" stroke="currentColor" stroke-width="1.3"/>
      <circle cx="22.5" cy="24.5" r="1.5" fill="currentColor"/>
      <path d="M36.5 13 V25 L32 30.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="36.5" cy="12.5" r="2.2" fill="#d9a44b" stroke="currentColor" stroke-width="1.2"/>
    `,
    snowflake: `
      <g stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
        <line x1="24" y1="8.5" x2="24" y2="39.5"/>
        <line x1="10.6" y1="16.2" x2="37.4" y2="31.8"/>
        <line x1="37.4" y1="16.2" x2="10.6" y2="31.8"/>
        <path d="M21 12.2 L24 15.2 L27 12.2"/>
        <path d="M21 35.8 L24 32.8 L27 35.8"/>
        <path d="M12.6 20.6 L16.2 19.6 L15.4 16"/>
        <path d="M35.4 27.4 L31.8 28.4 L32.6 32"/>
        <path d="M32.6 16 L31.8 19.6 L35.4 20.6"/>
        <path d="M15.4 32 L16.2 28.4 L12.6 27.4"/>
      </g>
      <circle cx="24" cy="24" r="3" fill="#d9a44b" stroke="currentColor" stroke-width="1.2"/>
    `,
    train: `
      <rect x="11" y="21" width="18" height="11" rx="2" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.08"/>
      <path d="M25 21 V14 H35 V32 H29" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M15 21 V15 H19.5 V21" stroke="currentColor" stroke-width="1.6"/>
      <path d="M11 32 L7.5 34.5 H12" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="15.5" cy="34.5" r="2.8" fill="#d9a44b" fill-opacity="0.45" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="23.5" cy="34.5" r="2.8" fill="#d9a44b" fill-opacity="0.45" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="31.5" cy="34" r="3.4" fill="#d9a44b" fill-opacity="0.45" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="16.5" cy="11.5" r="2" stroke="currentColor" stroke-width="1.2"/>
      <circle cx="21.5" cy="9.5" r="2.4" stroke="currentColor" stroke-width="1.2"/>
    `,
    clock: `
      <path d="M13 37 V22 C13 15.2 17.8 10.5 24 10.5 C30.2 10.5 35 15.2 35 22 V37 Z" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.08"/>
      <circle cx="24" cy="22.5" r="7.4" fill="#fffaf0" fill-opacity="0.55" stroke="currentColor" stroke-width="1.5"/>
      <path d="M24 17.4 V22.5 L27.6 24.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="24" cy="22.5" r="1.2" fill="#b72936"/>
      <line x1="10" y1="37" x2="38" y2="37" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="24" cy="33" r="1.4" fill="#d9a44b"/>
    `,
    reindeer: `
      <path d="M19 19 C15 16 12 12 12 8.5 M15 15 L17.5 11.5 M13.5 12 L9.5 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M29 19 C33 16 36 12 36 8.5 M33 15 L30.5 11.5 M34.5 12 L38.5 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M18 20 C18 17.5 20.8 16.5 24 16.5 C27.2 16.5 30 17.5 30 20 L28.5 30.5 C28 34 26.2 36 24 36 C21.8 36 20 34 19.5 30.5 Z" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.09"/>
      <circle cx="21.4" cy="24" r="1.15" fill="currentColor"/>
      <circle cx="26.6" cy="24" r="1.15" fill="currentColor"/>
      <circle cx="24" cy="30.5" r="2.2" fill="#c22f3c"/>
      <path d="M17.5 21 C15 20.2 13.5 21.5 14 23 C14.5 24.2 16.8 24 18.2 23.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M30.5 21 C33 20.2 34.5 21.5 34 23 C33.5 24.2 31.2 24 29.8 23.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
    `,
    nutcracker: `
      <rect x="16" y="8.5" width="16" height="9.5" rx="2" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.14"/>
      <line x1="13" y1="18" x2="35" y2="18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
      <path d="M16.5 18 V29.5 C16.5 33.5 19.8 36.5 24 36.5 C28.2 36.5 31.5 33.5 31.5 29.5 V18" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.07"/>
      <circle cx="21" cy="23.2" r="1.2" fill="currentColor"/>
      <circle cx="27" cy="23.2" r="1.2" fill="currentColor"/>
      <path d="M16.5 27.2 Q20.5 25.5 24 27.6 Q27.5 25.5 31.5 27.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      <rect x="21.4" y="30" width="5.2" height="3.2" rx="0.8" fill="#d9a44b" stroke="currentColor" stroke-width="1.1"/>
      <circle cx="24" cy="13.2" r="1.8" fill="#d9a44b"/>
    `,
    aurora: `
      <path d="M9.5 22 C14 14 21 13 25 18.5 C29 24 34 21 38.5 13.5" stroke="#53a48e" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M11 26 C16 19.5 22 18.5 26.5 22.5 C31 26.5 35.5 24 39 18.5" stroke="#d9a44b" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M8.5 36.5 L18 25 L24.5 31.5 L30.5 26.5 L39.5 36.5 Z" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.10" stroke-linejoin="round"/>
      <circle cx="15" cy="12" r="1.2" fill="#d9a44b"/>
      <circle cx="31.5" cy="10.5" r="1.4" fill="currentColor"/>
      <circle cx="24.5" cy="10" r="1" fill="currentColor"/>
    `,
    star: `
      <path d="M24 7.5 L27.3 18.4 L38.5 21.5 L27.3 24.6 L24 35.5 L20.7 24.6 L9.5 21.5 L20.7 18.4 Z" fill="#d9a44b" fill-opacity="0.34" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M24 12.5 L25.8 19.2 L32.5 21.5 L25.8 23.8 L24 30.5 L22.2 23.8 L15.5 21.5 L22.2 19.2 Z" fill="#d9a44b" fill-opacity="0.72"/>
      <circle cx="13.5" cy="12.5" r="1.4" fill="currentColor"/>
      <circle cx="34.5" cy="12.5" r="1.4" fill="currentColor"/>
      <circle cx="14.5" cy="34" r="1.2" fill="#d9a44b"/>
      <circle cx="33.5" cy="34" r="1.2" fill="#d9a44b"/>
    `,
  };

  return `<svg class="vwm-emblem-svg" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner[emblem] ?? inner.star}</svg>`;
}

export function buildFortuneCornerFrameSvg(): string {
  return `
    <svg class="vwm-fortune-ornaments" viewBox="0 0 540 340" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="9" y="9" width="522" height="322" rx="10" stroke="currentColor" stroke-width="1.1" opacity="0.45"/>
      <rect x="14.5" y="14.5" width="511" height="311" rx="7" stroke="currentColor" stroke-width="0.75" stroke-dasharray="3 3" opacity="0.34"/>
      <path d="M16 34 C16 21 21 16 34 16 M20 26 C22 21 26 20 30 20" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
      <path d="M524 34 C524 21 519 16 506 16 M520 26 C518 21 514 20 510 20" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
      <path d="M16 306 C16 319 21 324 34 324 M20 314 C22 319 26 320 30 320" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
      <path d="M524 306 C524 319 519 324 506 324 M520 314 C518 319 514 320 510 320" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
      <circle cx="24" cy="24" r="2.2" fill="currentColor" opacity="0.72"/>
      <circle cx="516" cy="24" r="2.2" fill="currentColor" opacity="0.72"/>
      <circle cx="24" cy="316" r="2.2" fill="currentColor" opacity="0.72"/>
      <circle cx="516" cy="316" r="2.2" fill="currentColor" opacity="0.72"/>
    </svg>
  `;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateShort(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export class VoucherWalletModal {
  private container: HTMLElement;
  private backdropEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private tabUnboxBtn!: HTMLButtonElement;
  private tabWalletBtn!: HTMLButtonElement;
  private tabUnboxBadgeEl!: HTMLElement;
  private tabWalletCountEl!: HTMLElement;
  private wishBarFillEl!: HTMLElement;
  private wishTrackEl!: HTMLElement;
  private wishPctEl!: HTMLElement;
  private recipientLineEl!: HTMLElement;
  private burstCanvas!: HTMLCanvasElement;

  private store: SurpriseStateStore;
  private audio: ChristmasAudioEngine;
  private callbacks: VoucherWalletCallbacks;

  private config: SurpriseConfig = getSurpriseConfig();
  private snapshot: SurpriseStateSnapshot;
  private activeTab: 'unbox' | 'wallet' = 'unbox';
  private walletFilter: WalletFilterKey = 'all';
  private isOpenState = false;
  private unboxingPhase: 'idle' | 'untying' | 'revealed' = 'idle';
  private lastReveal: BlindBoxOpenResult | null = null;
  private popTimer: number | null = null;
  private phaseTimer: number | null = null;
  private autoPullTimer: number | null = null;
  private sparkFollowTimer: number | null = null;

  private burstParticles: BurstParticle[] = [];
  private burstRafId = 0;

  private unsubStore: () => void;
  private unsubConfig: () => void;

  constructor(
    container: HTMLElement,
    store: SurpriseStateStore,
    audio: ChristmasAudioEngine,
    callbacks: VoucherWalletCallbacks
  ) {
    this.container = container;
    this.store = store;
    this.audio = audio;
    this.callbacks = callbacks;
    this.snapshot = store.getSnapshot();

    this.mountDom();

    this.unsubStore = store.subscribe((snap) => {
      this.snapshot = snap;
      this.syncHeaderMetrics();
      if (this.isOpenState && this.unboxingPhase !== 'untying') {
        this.renderActiveView();
      }
    });

    this.unsubConfig = subscribeSurpriseConfig((cfg) => {
      this.config = cfg;
      this.syncHeaderMetrics();
      if (this.isOpenState) {
        this.renderActiveView();
      }
    });
  }

  private mountDom(): void {
    const backdrop = document.createElement('div');
    backdrop.id = 'modal-voucher-wallet';
    backdrop.className = 'modal-backdrop vwm-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '1956 圣诞拉炮与冬夜幸运签');

    backdrop.innerHTML = `
      <div class="vwm-panel lg-surface">
        <canvas class="vwm-burst-canvas" aria-hidden="true"></canvas>

        <header class="vwm-header">
          <div class="vwm-title-block">
            <p class="vwm-eyebrow" id="vwm-recipient-line">
              <span class="vwm-eyebrow-icon" aria-hidden="true">${MODAL_ICONS.sparkle}</span>
              <span id="vwm-recipient-text">ELM STREET · 1956 平安夜冬夜来信</span>
            </p>
            <h2 class="vwm-heading">圣诞拉炮 <em class="vwm-amp">&amp;</em> 冬夜幸运签</h2>
          </div>
          <button type="button" class="modal-close-btn vwm-close-btn" id="vwm-close-btn" aria-label="关闭圣诞拉炮与幸运签">
            ${MODAL_ICONS.close}
          </button>
        </header>

        <div class="vwm-wish-strip">
          <div class="vwm-wish-meta">
            <span class="vwm-wish-label">${MODAL_ICONS.sparkle} 平安夜星愿进度</span>
            <span class="vwm-wish-pct" id="vwm-wish-pct">0%</span>
          </div>
          <div class="vwm-wish-track" id="vwm-wish-track">
            <div class="vwm-wish-fill" id="vwm-wish-fill" style="width:0%"></div>
            <span class="vwm-milestone-dot" data-milestone="25" style="left:25%" title="25% 里程碑圣诞拉炮"></span>
            <span class="vwm-milestone-dot" data-milestone="50" style="left:50%" title="50% 里程碑圣诞拉炮"></span>
            <span class="vwm-milestone-dot" data-milestone="75" style="left:75%" title="75% 里程碑圣诞拉炮"></span>
            <span class="vwm-milestone-dot finale" data-milestone="100" style="left:100%" title="100% 解锁平安夜终极专场">✦</span>
          </div>
        </div>

        <div class="vwm-tabs-shell">
          <nav class="vwm-tabs" role="tablist" data-lg-group="vwm-tabs" data-lg-pill="gold">
            <button type="button" class="vwm-tab-btn active" id="vwm-tab-unbox" role="tab" aria-selected="true" data-lg-icon-anim="pop" data-lg-sound="none">
              ${MODAL_ICONS.gift}
              <span>拉圣诞拉炮</span>
              <span class="vwm-tab-badge" id="vwm-tab-unbox-badge" style="display:none">0</span>
            </button>
            <button type="button" class="vwm-tab-btn" id="vwm-tab-wallet" role="tab" aria-selected="false" data-lg-icon-anim="pop" data-lg-sound="none">
              ${MODAL_ICONS.ticket}
              <span>冬夜幸运签册</span>
              <span class="vwm-tab-count" id="vwm-tab-wallet-count">0/12</span>
            </button>
          </nav>
        </div>

        <div class="vwm-body" id="vwm-body"></div>
      </div>
    `;

    this.container.appendChild(backdrop);
    this.backdropEl = backdrop;
    this.bodyEl = backdrop.querySelector('#vwm-body')!;
    this.tabUnboxBtn = backdrop.querySelector('#vwm-tab-unbox')!;
    this.tabWalletBtn = backdrop.querySelector('#vwm-tab-wallet')!;
    this.tabUnboxBadgeEl = backdrop.querySelector('#vwm-tab-unbox-badge')!;
    this.tabWalletCountEl = backdrop.querySelector('#vwm-tab-wallet-count')!;
    this.wishBarFillEl = backdrop.querySelector('#vwm-wish-fill')!;
    this.wishTrackEl = backdrop.querySelector('#vwm-wish-track')!;
    this.wishPctEl = backdrop.querySelector('#vwm-wish-pct')!;
    this.recipientLineEl = backdrop.querySelector('#vwm-recipient-text')!;
    this.burstCanvas = backdrop.querySelector('.vwm-burst-canvas')!;

    backdrop.querySelector('#vwm-close-btn')!.addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    this.tabUnboxBtn.addEventListener('click', () => {
      if (this.unboxingPhase === 'untying') return;
      this.audio.playSwitchClick();
      this.switchTab('unbox');
    });
    this.tabWalletBtn.addEventListener('click', () => {
      if (this.unboxingPhase === 'untying') return;
      this.audio.playSwitchClick();
      this.unboxingPhase = 'idle';
      this.lastReveal = null;
      this.switchTab('wallet');
    });

    this.syncHeaderMetrics();
  }

  isOpen(): boolean {
    return this.isOpenState;
  }

  open(preferTab?: 'unbox' | 'wallet'): void {
    this.isOpenState = true;
    this.backdropEl.classList.add('open');
    const targetTab =
      preferTab ?? (this.snapshot.pendingBoxes.length > 0 ? 'unbox' : 'wallet');
    this.unboxingPhase = 'idle';
    this.lastReveal = null;
    this.switchTab(targetTab);
    this.resizeBurstCanvas();
    requestAnimationFrame(() => {
      uiMotion.syncScope(this.backdropEl, true);
    });
  }

  private clearActionTimers(): void {
    if (this.popTimer !== null) {
      window.clearTimeout(this.popTimer);
      this.popTimer = null;
    }
    if (this.phaseTimer !== null) {
      window.clearTimeout(this.phaseTimer);
      this.phaseTimer = null;
    }
    if (this.autoPullTimer !== null) {
      window.clearTimeout(this.autoPullTimer);
      this.autoPullTimer = null;
    }
    if (this.sparkFollowTimer !== null) {
      window.clearTimeout(this.sparkFollowTimer);
      this.sparkFollowTimer = null;
    }
  }

  private fireUiSparkAtElement(
    el: Element | null,
    palette: SparkPalette,
    count: number,
    offsetX = 0,
    offsetY = 0
  ): void {
    const target = el ?? this.backdropEl.querySelector('.vwm-panel');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    uiMotion.spawnSparkBurst(
      rect.left + rect.width * 0.5 + offsetX,
      rect.top + rect.height * 0.5 + offsetY,
      palette,
      count
    );
  }

  close(): void {
    if (!this.isOpenState) return;
    this.isOpenState = false;
    this.backdropEl.classList.remove('open');
    this.unboxingPhase = 'idle';
    this.lastReveal = null;
    this.clearActionTimers();
    this.stopBurstLoop();
  }

  /** Reset filter & temporary reveal state during one-click gifting reset */
  resetUiState(): void {
    this.walletFilter = 'all';
    this.unboxingPhase = 'idle';
    this.lastReveal = null;
    this.clearActionTimers();
    this.stopBurstLoop();
    if (this.isOpenState) {
      this.renderActiveView();
    }
  }

  private switchTab(tab: 'unbox' | 'wallet'): void {
    if (this.autoPullTimer !== null) {
      window.clearTimeout(this.autoPullTimer);
      this.autoPullTimer = null;
    }
    this.activeTab = tab;
    this.tabUnboxBtn.classList.toggle('active', tab === 'unbox');
    this.tabWalletBtn.classList.toggle('active', tab === 'wallet');
    this.tabUnboxBtn.setAttribute('aria-selected', String(tab === 'unbox'));
    this.tabWalletBtn.setAttribute('aria-selected', String(tab === 'wallet'));
    this.renderActiveView();
  }

  private syncHeaderMetrics(): void {
    const { starWish, pendingBoxes, unlockedVouchers, finaleUnlocked } = this.snapshot;
    const totalPool = Math.max(1, this.config.vouchers.length);
    const uniqueOwned = new Set(unlockedVouchers.map((v) => v.templateId)).size;
    const isComplete = starWish >= 100 || finaleUnlocked;

    this.recipientLineEl.textContent = `致 ${this.config.recipientName} · ${this.config.anniversaryTag}`;
    this.wishBarFillEl.style.width = `${starWish}%`;
    this.wishBarFillEl.classList.toggle('full', isComplete);
    this.wishTrackEl.classList.toggle('complete', isComplete);
    this.wishPctEl.textContent = isComplete
      ? `100% · 平安夜终极专场已点亮`
      : `${starWish}% · 集满 100% 解锁平安夜终极专场`;
    this.wishPctEl.classList.toggle('complete', isComplete);

    this.backdropEl.querySelectorAll<HTMLElement>('.vwm-milestone-dot').forEach((dot) => {
      const m = Number(dot.dataset.milestone || '0');
      const reached = starWish >= m || (m === 100 && finaleUnlocked);
      dot.classList.toggle('reached', reached);
    });

    this.tabUnboxBadgeEl.textContent = String(pendingBoxes.length);
    this.tabUnboxBadgeEl.style.display = pendingBoxes.length > 0 ? 'inline-flex' : 'none';
    this.tabWalletCountEl.textContent = `${uniqueOwned}/${totalPool}`;
  }

  private renderActiveView(): void {
    if (this.activeTab === 'unbox') {
      this.renderUnboxStage();
    } else {
      this.renderWalletGrid();
    }
  }

  private renderUnboxStage(): void {
    if (this.unboxingPhase === 'revealed' && this.lastReveal) {
      this.renderRevealedVoucher(this.lastReveal);
      return;
    }

    const nextBox = this.snapshot.pendingBoxes[0];
    if (!nextBox) {
      const canShake = !this.snapshot.stockingShakeUsed;
      this.bodyEl.innerHTML = `
        <div class="vwm-empty-stage lg-surface">
          <div class="vwm-empty-emblem">${MODAL_ICONS.sparkle}</div>
          <h3 class="vwm-empty-title">手头的圣诞拉炮都拉响啦</h3>
          <p class="vwm-empty-desc">
            去 1956 雪夜小屋里尽情探索吧！在院子里接住圣诞老人的星夜空投、跟雪人打雪仗、逗壁炉旁的小橘猫、挂圣诞树彩球、拍复古拍立得、弹魔法钢琴或吹灭壁炉蜡烛许愿，都会收获闪闪发光的圣诞拉炮与星愿值。
          </p>
          <div class="vwm-empty-actions">
            ${
              canShake
                ? `<button type="button" class="vwm-gold-btn" id="vwm-shake-stocking" data-lg-spark="gold" data-lg-icon-anim="bell" data-lg-sound="none">
                    ${MODAL_ICONS.gift} 偷偷摇一摇壁炉圣诞袜（领 1 支鎏金拉炮）
                  </button>`
                : ''
            }
            <button type="button" class="vwm-ghost-btn" id="vwm-go-wallet" data-lg-icon-anim="pop" data-lg-sound="none">
              ${MODAL_ICONS.ticket} 翻阅已收藏的 ${this.snapshot.unlockedVouchers.length} 张冬夜幸运签
            </button>
          </div>
        </div>
      `;

      this.bodyEl.querySelector('#vwm-shake-stocking')?.addEventListener('click', () => {
        const box = this.store.claimStockingLuckyBox();
        if (box) {
          this.audio.playGiftPop();
          this.callbacks.onToast('叮当！从壁炉红圣诞袜里晃出一支鎏金星愿圣诞拉炮，快拉响看看！');
        }
      });
      this.bodyEl.querySelector('#vwm-go-wallet')?.addEventListener('click', () => {
        this.audio.playSwitchClick();
        this.switchTab('wallet');
      });
      return;
    }

    const tierLabel =
      nextBox.tier === 'ssr'
        ? 'SSR · 平安夜传说金箔拉炮'
        : nextBox.tier === 'golden'
        ? '鎏金星愿圣诞拉炮'
        : '1956 经典松绿圣诞拉炮';

    const queuePreviewHtml =
      this.snapshot.pendingBoxes.length > 1
        ? `<div class="vwm-queue-dots" aria-label="待拉圣诞拉炮队列预览">
            ${this.snapshot.pendingBoxes
              .slice(0, 6)
              .map(
                (b, idx) =>
                  `<span class="vwm-queue-dot tier-${b.tier}${idx === 0 ? ' current' : ''}" title="${
                    b.tier === 'ssr' ? 'SSR 传说金箔拉炮' : b.tier === 'golden' ? '鎏金星愿拉炮' : '1956 松绿拉炮'
                  }"></span>`
              )
              .join('')}
            ${
              this.snapshot.pendingBoxes.length > 6
                ? `<span class="vwm-queue-more">+${this.snapshot.pendingBoxes.length - 6}</span>`
                : ''
            }
          </div>`
        : '';

    this.bodyEl.innerHTML = `
      <div class="vwm-stage">
        <div class="vwm-box-meta">
          <span class="vwm-tier-pill tier-${nextBox.tier}">
            <span class="vwm-tier-dot" aria-hidden="true"></span>
            <span>${tierLabel}</span>
          </span>
          <span class="vwm-meta-sep" aria-hidden="true"></span>
          <span class="vwm-queue-note">待拉圣诞拉炮 <strong>${this.snapshot.pendingBoxes.length}</strong> 支</span>
        </div>
        ${queuePreviewHtml}

        <button
          type="button"
          class="vwm-cracker-stage tier-${nextBox.tier}"
          id="vwm-gift-trigger"
          aria-label="点击轻拉两端拉响圣诞拉炮"
          data-lg-no-press
          data-lg-sound="none"
        >
          <span class="vwm-gift-aura" aria-hidden="true"></span>
          <span class="vwm-gift-orbit" aria-hidden="true"></span>
          <span class="vwm-cracker-hint left" aria-hidden="true">‹ 轻拉</span>
          <span class="vwm-cracker-hint right" aria-hidden="true">轻拉 ›</span>
          <span class="vwm-cracker-3d" id="vwm-cracker-3d">
            ${buildVintageCrackerSvg(nextBox.tier)}
          </span>
        </button>

        <div class="vwm-box-story">
          <p class="vwm-box-source"><span class="vwm-story-star" aria-hidden="true">✦</span> ${escapeHtml(nextBox.source)}</p>
          <p class="vwm-box-note">${escapeHtml(nextBox.flavorNote)}</p>
        </div>

        <div class="vwm-stage-actions">
          <button
            type="button"
            class="vwm-gold-btn vwm-open-cta"
            id="vwm-btn-untie"
            data-lg-spark="gold"
            data-lg-sound="none"
          >
            ${MODAL_ICONS.sparkle}
            <span>轻拉两端 · 拉响圣诞拉炮</span>
          </button>
        </div>
      </div>
    `;

    const triggerOpen = () => this.performUnboxSequence();
    this.bodyEl.querySelector('#vwm-gift-trigger')?.addEventListener('click', triggerOpen);
    this.bodyEl.querySelector('#vwm-btn-untie')?.addEventListener('click', triggerOpen);
  }

  private performUnboxSequence(): void {
    if (this.unboxingPhase !== 'idle') return;
    if (this.autoPullTimer !== null) {
      window.clearTimeout(this.autoPullTimer);
      this.autoPullTimer = null;
    }
    const activeBox = this.snapshot.pendingBoxes[0];
    if (!activeBox) return;

    this.unboxingPhase = 'untying';
    this.audio.playCrackerPop(activeBox.tier);

    const cracker3d = this.bodyEl.querySelector('#vwm-cracker-3d');
    const stageBtn = this.bodyEl.querySelector('#vwm-gift-trigger');
    const cta = this.bodyEl.querySelector<HTMLButtonElement>('#vwm-btn-untie');
    cracker3d?.classList.add('pulling');
    stageBtn?.classList.add('pulling');
    if (cta) {
      cta.disabled = true;
      cta.textContent = '轻拉拉环，即将啪声绽放…';
    }

    this.popTimer = window.setTimeout(() => {
      this.popTimer = null;
      cracker3d?.classList.add('popped');
      stageBtn?.classList.add('popped');
      this.spawnCrackerPopBurst(activeBox.tier);

      // 联动 UiMotionEngine 多层次星芒微粒子爆发（按拉炮档位分色）
      if (activeBox.tier === 'ssr') {
        this.fireUiSparkAtElement(stageBtn, 'crimson', 12, 0, -4);
        this.fireUiSparkAtElement(stageBtn, 'aurora', 6, -54, -8);
        this.fireUiSparkAtElement(stageBtn, 'aurora', 6, 54, -8);
        this.sparkFollowTimer = window.setTimeout(() => {
          this.sparkFollowTimer = null;
          this.fireUiSparkAtElement(stageBtn, 'gold', 12, 0, -10);
        }, 65);
      } else if (activeBox.tier === 'golden') {
        this.fireUiSparkAtElement(stageBtn, 'gold', 12, 0, -4);
        this.fireUiSparkAtElement(stageBtn, 'gold', 7, -48, -6);
        this.fireUiSparkAtElement(stageBtn, 'gold', 7, 48, -6);
      } else {
        this.fireUiSparkAtElement(stageBtn, 'gold', 10, 0, -4);
        this.fireUiSparkAtElement(stageBtn, 'ice', 6, -46, -6);
        this.fireUiSparkAtElement(stageBtn, 'ice', 6, 46, -6);
      }

      if (cta) {
        cta.textContent = '啪！金箔星屑迸开，幸运签正在飞出…';
      }
    }, 145);

    this.phaseTimer = window.setTimeout(() => {
      this.phaseTimer = null;
      const result = this.store.openNextBlindBox();
      if (!result) {
        this.unboxingPhase = 'idle';
        this.renderUnboxStage();
        return;
      }
      this.lastReveal = result;
      this.unboxingPhase = 'revealed';
      this.audio.playVoucherReveal(result.voucher.rarity);
      this.spawnRevealBurst(result.voucher.rarity, true);
      this.renderRevealedVoucher(result);

      requestAnimationFrame(() => {
        const flipEl = this.bodyEl.querySelector('#vwm-flip-scene');
        const r = result.voucher.rarity;
        if (r === 'SSR') {
          this.fireUiSparkAtElement(flipEl, 'gold', 12, 0, -52);
          this.sparkFollowTimer = window.setTimeout(() => {
            this.sparkFollowTimer = null;
            this.fireUiSparkAtElement(flipEl, 'crimson', 10, 0, -34);
          }, 85);
        } else if (r === 'SR') {
          this.fireUiSparkAtElement(flipEl, 'crimson', 10, 0, -44);
        } else if (r === 'R') {
          this.fireUiSparkAtElement(flipEl, 'ice', 9, 0, -44);
        } else {
          this.fireUiSparkAtElement(flipEl, 'gold', 8, 0, -44);
        }
      });

      if (result.justUnlockedFinale) {
        this.callbacks.onToast('✦ 抽中 SSR「平安夜奇迹」传说幸运签！1956 平安夜终极专场已点亮！');
      }
    }, 560);
  }

  private renderRevealedVoucher(res: BlindBoxOpenResult): void {
    const v = res.voucher;
    const meta = RARITY_META[v.rarity];
    const remain = this.snapshot.pendingBoxes.length;
    const emblem: FortuneEmblem = v.emblem ?? 'star';
    const emblemMeta = FORTUNE_EMBLEM_META[emblem] ?? FORTUNE_EMBLEM_META.star;
    const triviaText =
      v.triviaNote && v.triviaNote.trim().length > 0
        ? v.triviaNote
        : '今夜小仪式：把这支拉炮的暖意收进记忆里，倒一杯热饮，听完一首 1956 老唱片再道晚安。';

    this.bodyEl.innerHTML = `
      <div class="vwm-reveal-stage">
        <div class="vwm-reveal-banner rarity-${v.rarity}">
          <span class="vwm-reveal-stars">${meta.stars}</span>
          <span>${meta.label}</span>
          ${res.isNew ? '<span class="vwm-new-chip">NEW 首次点亮</span>' : '<span class="vwm-new-chip dup">✦ 再次邂逅</span>'}
        </div>

        <div class="vwm-flip-scene" id="vwm-flip-scene">
          <div class="vwm-flip-card rarity-${v.rarity}" id="vwm-flip-card">
            <div class="vwm-card-face vwm-card-back">
              <div class="vwm-card-back-inner">
                <span class="vwm-back-seal">1956</span>
                <span class="vwm-back-caption">ELM STREET · CHRISTMAS CRACKER FORTUNE</span>
              </div>
            </div>
            <div class="vwm-card-face vwm-card-front vwm-fortune-card">
              ${buildFortuneCornerFrameSvg()}
              <div class="vwm-holo-sheen" aria-hidden="true"></div>

              <div class="vwm-ticket-top">
                <span class="vwm-rarity-tag rarity-${v.rarity}">${meta.shortLabel}</span>
                <span class="vwm-serial">${escapeHtml(v.serialCode)}</span>
              </div>

              <div class="vwm-fortune-hero">
                <div class="vwm-emblem-medallion rarity-${v.rarity}" title="${escapeHtml(emblemMeta.label)}">
                  ${buildFortuneEmblemSvg(emblem)}
                </div>
                <div class="vwm-fortune-titles">
                  <div class="vwm-ticket-recipient">
                    致 <strong>${escapeHtml(this.config.recipientName)}</strong> · ${escapeHtml(emblemMeta.label)}
                  </div>
                  <h3 class="vwm-ticket-title">${escapeHtml(v.title)}</h3>
                  <p class="vwm-ticket-sub">${escapeHtml(v.subtitle)}</p>
                </div>
              </div>

              <p class="vwm-ticket-detail">${escapeHtml(v.detail)}</p>

              <div class="vwm-trivia-box">
                <span class="vwm-trivia-label">✦ 1956 冬夜手记 · 冷知识与小仪式</span>
                <p class="vwm-trivia-text">${escapeHtml(triviaText)}</p>
              </div>

              <div class="vwm-ticket-footer">
                <div>
                  <span class="vwm-rule-text">${escapeHtml(v.validRule)}</span>
                  <span class="vwm-signer-text">落款：${escapeHtml(this.config.senderName)}</span>
                </div>
                <span class="vwm-wax-badge">${escapeHtml(v.stampText)}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="vwm-reveal-actions">
          ${
            v.rarity === 'SSR' && this.callbacks.onTriggerFinalePreview
              ? `<button type="button" class="vwm-gold-btn" id="vwm-launch-finale" data-lg-spark="gold" data-lg-icon-anim="pulse" data-lg-sound="none">
                  ${MODAL_ICONS.sparkle} 启幕 1956 平安夜终极专场 →
                </button>`
              : ''
          }
          ${
            remain > 0
              ? `<button type="button" class="vwm-crimson-btn vwm-quick-pull-btn" id="vwm-open-more" data-lg-spark="crimson" data-lg-icon-anim="pop" data-lg-sound="none">
                  ${MODAL_ICONS.gift} 再拉下一支（还剩 ${remain} 支）
                </button>`
              : ''
          }
          <button type="button" class="vwm-gold-btn" id="vwm-dl-single" data-lg-spark="gold" data-lg-icon-anim="pop" data-lg-sound="none">
            ${MODAL_ICONS.download} 保存高清幸运签 (PNG)
          </button>
          <button type="button" class="vwm-ghost-btn" id="vwm-see-wallet" data-lg-icon-anim="pop" data-lg-sound="none">
            ${MODAL_ICONS.ticket} ${remain > 0 ? '查看签册' : '收进冬夜幸运签册'}
          </button>
        </div>
      </div>
    `;

    // Trigger 3D flip right after paint
    const cardEl = this.bodyEl.querySelector<HTMLElement>('#vwm-flip-card');
    const sceneEl = this.bodyEl.querySelector<HTMLElement>('#vwm-flip-scene');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        cardEl?.classList.add('flipped');
      });
    });

    // Subtle 3D metallic tilt following pointer on the revealed card
    if (sceneEl && cardEl) {
      sceneEl.addEventListener('pointermove', (e) => {
        if (!cardEl.classList.contains('flipped')) return;
        const rect = sceneEl.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        cardEl.style.setProperty('--tilt-x', `${(-ny * 10).toFixed(2)}deg`);
        cardEl.style.setProperty('--tilt-y', `${(180 + nx * 13).toFixed(2)}deg`);
        cardEl.style.setProperty('--sheen-x', `${(50 + nx * 70).toFixed(1)}%`);
        cardEl.style.setProperty('--sheen-y', `${(50 + ny * 70).toFixed(1)}%`);
      });
      sceneEl.addEventListener('pointerleave', () => {
        cardEl.style.setProperty('--tilt-x', '0deg');
        cardEl.style.setProperty('--tilt-y', '180deg');
        cardEl.style.setProperty('--sheen-x', '50%');
        cardEl.style.setProperty('--sheen-y', '50%');
      });
    }

    this.bodyEl.querySelector('#vwm-launch-finale')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.close();
      this.callbacks.onTriggerFinalePreview?.();
    });
    this.bodyEl.querySelector('#vwm-dl-single')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.exportSingleVoucherPng(v);
    });
    this.bodyEl.querySelector('#vwm-open-more')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.unboxingPhase = 'idle';
      this.lastReveal = null;
      this.renderUnboxStage();
      // 快捷连拉流：先让下一支拉炮闪亮亮相 170ms，随后自动拉响
      if (this.snapshot.pendingBoxes.length > 0) {
        this.autoPullTimer = window.setTimeout(() => {
          this.autoPullTimer = null;
          if (this.isOpenState && this.activeTab === 'unbox' && this.unboxingPhase === 'idle') {
            this.performUnboxSequence();
          }
        }, 170);
      }
    });
    this.bodyEl.querySelector('#vwm-see-wallet')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.unboxingPhase = 'idle';
      this.lastReveal = null;
      this.switchTab('wallet');
    });
  }

  private renderWalletGrid(): void {
    const owned = this.snapshot.unlockedVouchers;
    const ownedTemplateIds = new Set(owned.map((v) => v.templateId));
    const lockedTemplates = this.config.vouchers.filter((t) => !ownedTemplateIds.has(t.id));
    const sealedCount = owned.filter((v) => Boolean(v.redeemedAt)).length;
    const rarityCounts: Record<VoucherRarity, number> = {
      SSR: 0,
      SR: 0,
      R: 0,
      N: 0,
    };
    for (const item of owned) {
      rarityCounts[item.rarity] = (rarityCounts[item.rarity] ?? 0) + 1;
    }

    const filterOptions: Array<{ key: WalletFilterKey; label: string; count: number; accent?: string }> = [
      { key: 'all', label: '全部', count: owned.length },
      { key: 'SSR', label: 'SSR', count: rarityCounts.SSR, accent: 'ssr' },
      { key: 'SR', label: 'SR', count: rarityCounts.SR, accent: 'sr' },
      { key: 'R', label: 'R', count: rarityCounts.R, accent: 'r' },
      { key: 'N', label: 'N', count: rarityCounts.N, accent: 'n' },
      { key: 'sealed', label: '已压火漆', count: sealedCount, accent: 'sealed' },
    ];

    const filterBarHtml =
      owned.length > 0
        ? `
          <div class="vwm-filter-shell">
            <div class="vwm-filter-bar" id="vwm-filter-bar" role="tablist" aria-label="按品级或火漆状态筛选幸运签" data-lg-group="vwm-filter" data-lg-pill="gold">
              ${filterOptions
                .map(
                  (opt) => `
                    <button
                      type="button"
                      class="vwm-filter-btn${this.walletFilter === opt.key ? ' active' : ''}${opt.count === 0 && opt.key !== 'all' ? ' is-zero' : ''}${opt.accent ? ` tone-${opt.accent}` : ''}"
                      role="tab"
                      aria-selected="${this.walletFilter === opt.key ? 'true' : 'false'}"
                      data-filter="${opt.key}"
                      data-lg-sound="none"
                    >
                      <span>${opt.label}</span>
                      <span class="vwm-filter-count">${opt.count}</span>
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const lockedHtml =
      lockedTemplates.length > 0
        ? `
          <div class="vwm-locked-section">
            <p class="vwm-section-cap">尚未点亮的神秘幸运签（还有 ${lockedTemplates.length} 款藏在 1956 雪夜拉炮里）</p>
            <div class="vwm-locked-grid">
              ${lockedTemplates
                .map((t) => {
                  const meta = RARITY_META[t.rarity];
                  const emblem: FortuneEmblem = t.emblem ?? 'star';
                  return `
                    <div class="vwm-locked-card lg-surface rarity-${t.rarity}">
                      <span class="vwm-locked-emblem" aria-hidden="true">${buildFortuneEmblemSvg(emblem)}</span>
                      <span class="vwm-locked-rarity">${meta.shortLabel}</span>
                      <span class="vwm-locked-q">${t.rarity === 'SSR' ? '✦ 平安夜奇迹 · 传说金签 ✦' : '？？？神秘冬夜幸运签'}</span>
                      <span class="vwm-locked-hint">${meta.stars} · 待拉响解锁</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
        : `<p class="vwm-all-collected">✦ 恭喜！你已经集齐全部 ${this.config.vouchers.length} 款 1956 圣诞拉炮冬夜幸运签！✦</p>`;

    this.bodyEl.innerHTML = `
      <div class="vwm-wallet-wrap">
        <div class="vwm-wallet-toolbar lg-surface">
          <div class="vwm-wallet-summary">
            已收藏 <strong>${ownedTemplateIds.size}/${this.config.vouchers.length}</strong> 款冬夜幸运签 · 共 <strong>${owned.length}</strong> 张${
              sealedCount > 0 ? ` · 已压火漆 <strong>${sealedCount}</strong> 枚` : ''
            }
          </div>
          <button type="button" class="vwm-gold-btn small" id="vwm-export-all" data-lg-spark="gold" data-lg-icon-anim="pop" data-lg-sound="none" ${owned.length === 0 ? 'disabled' : ''}>
            ${MODAL_ICONS.download} 导出 1956 复古手账长图 (PNG)
          </button>
        </div>

        ${filterBarHtml}

        <div class="vwm-stub-list" id="vwm-stub-list"></div>
        ${lockedHtml}
      </div>
    `;

    this.renderFilteredStubList(owned);

    this.bodyEl.querySelector('#vwm-export-all')?.addEventListener('click', () => {
      this.audio.playSwitchClick();
      this.exportAllVouchersSheetPng(owned);
    });

    const filterBar = this.bodyEl.querySelector<HTMLElement>('#vwm-filter-bar');
    if (filterBar) {
      filterBar.querySelectorAll<HTMLButtonElement>('.vwm-filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = (btn.dataset.filter as WalletFilterKey | undefined) ?? 'all';
          if (next === this.walletFilter) return;
          this.walletFilter = next;
          this.audio.playSwitchClick();
          filterBar.querySelectorAll<HTMLButtonElement>('.vwm-filter-btn').forEach((el) => {
            const isActive = el.dataset.filter === next;
            el.classList.toggle('active', isActive);
            el.setAttribute('aria-selected', String(isActive));
          });
          this.renderFilteredStubList(this.snapshot.unlockedVouchers);
          uiMotion.syncScope(filterBar, false);
        });
      });
      requestAnimationFrame(() => {
        uiMotion.syncScope(filterBar, true);
      });
    }
  }

  private renderFilteredStubList(owned: OwnedVoucher[]): void {
    const listEl = this.bodyEl.querySelector<HTMLElement>('#vwm-stub-list');
    if (!listEl) return;

    if (owned.length === 0) {
      listEl.innerHTML = `
        <div class="vwm-wallet-empty lg-surface">
          <p>冬夜幸运签册里还是空空的～ 快切回「拉圣诞拉炮」，轻拉你的第一支 1956 平安夜拉炮吧！</p>
          <button type="button" class="vwm-ghost-btn vwm-wallet-empty-btn" id="vwm-go-cracker" data-lg-icon-anim="pop" data-lg-sound="none">
            ${MODAL_ICONS.gift} 去拉圣诞拉炮 →
          </button>
        </div>
      `;
      listEl.querySelector('#vwm-go-cracker')?.addEventListener('click', () => {
        this.audio.playSwitchClick();
        this.switchTab('unbox');
      });
      return;
    }

    const filtered =
      this.walletFilter === 'all'
        ? owned
        : this.walletFilter === 'sealed'
        ? owned.filter((v) => Boolean(v.redeemedAt))
        : owned.filter((v) => v.rarity === this.walletFilter);

    if (filtered.length === 0) {
      const labelMap: Record<WalletFilterKey, string> = {
        all: '全部',
        SSR: 'SSR 平安夜奇迹',
        SR: 'SR 极光奇遇',
        R: 'R 雪夜佳运',
        N: 'N 暖冬小吉',
        sealed: '已压火漆珍藏印',
      };
      listEl.innerHTML = `
        <div class="vwm-filter-empty lg-surface">
          <p>「${labelMap[this.walletFilter]}」分类下暂时还没有冬夜幸运签${
            this.walletFilter === 'sealed' ? '，点击任意签面右侧的圆印即可压上朱砂火漆珍藏哦～' : '，再去拉几支圣诞拉炮试试手气吧～'
          }</p>
          <button type="button" class="vwm-ghost-btn small" id="vwm-reset-filter" data-lg-icon-anim="spin" data-lg-sound="none">
            ${MODAL_ICONS.reset} 查看全部 ${owned.length} 张幸运签
          </button>
        </div>
      `;
      listEl.querySelector('#vwm-reset-filter')?.addEventListener('click', () => {
        this.walletFilter = 'all';
        this.audio.playSwitchClick();
        const filterBar = this.bodyEl.querySelector<HTMLElement>('#vwm-filter-bar');
        filterBar?.querySelectorAll<HTMLButtonElement>('.vwm-filter-btn').forEach((el) => {
          const isActive = el.dataset.filter === 'all';
          el.classList.toggle('active', isActive);
          el.setAttribute('aria-selected', String(isActive));
        });
        this.renderFilteredStubList(owned);
        if (filterBar) uiMotion.syncScope(filterBar, false);
      });
      return;
    }

    listEl.innerHTML = filtered
      .map((v) => {
        const meta = RARITY_META[v.rarity];
        const isSealed = Boolean(v.redeemedAt);
        const emblem: FortuneEmblem = v.emblem ?? 'star';
        const emblemMeta = FORTUNE_EMBLEM_META[emblem] ?? FORTUNE_EMBLEM_META.star;
        const triviaText =
          v.triviaNote && v.triviaNote.trim().length > 0
            ? v.triviaNote
            : '今夜小仪式：把这支拉炮的暖意收进记忆里，倒一杯热饮，听完一首 1956 老唱片再道晚安。';
        const sealedDate = v.redeemedAt ? formatDateShort(v.redeemedAt) : '';

        return `
          <article class="vwm-stub rarity-${v.rarity} ${isSealed ? 'sealed redeemed' : ''}" data-instance-id="${escapeHtml(v.instanceId)}">
            <div class="vwm-stub-main">
              <div class="vwm-stub-head">
                <div class="vwm-stub-badges">
                  <span class="vwm-rarity-tag rarity-${v.rarity}">${meta.shortLabel}</span>
                  <span class="vwm-stub-emblem-tag">${escapeHtml(emblemMeta.label)}</span>
                </div>
                <span class="vwm-stub-date">${formatDateShort(v.obtainedAt)} · ${escapeHtml(v.source)}</span>
              </div>

              <div class="vwm-stub-hero">
                <div class="vwm-stub-emblem rarity-${v.rarity}" title="${escapeHtml(emblemMeta.label)}">
                  ${buildFortuneEmblemSvg(emblem)}
                </div>
                <div class="vwm-stub-titles">
                  <h4 class="vwm-stub-title">${escapeHtml(v.title)}</h4>
                  <p class="vwm-stub-sub">${escapeHtml(v.subtitle)}</p>
                </div>
              </div>

              <p class="vwm-stub-desc">${escapeHtml(v.detail)}</p>

              <div class="vwm-stub-trivia">
                <span class="vwm-stub-trivia-tag">✦ 1956 冬夜手记</span>
                <span class="vwm-stub-trivia-text">${escapeHtml(triviaText)}</span>
              </div>

              <div class="vwm-stub-meta-row">
                <span>${escapeHtml(v.validRule)}</span>
                <span class="vwm-stub-serial">${escapeHtml(v.serialCode)}</span>
              </div>
            </div>
            <div class="vwm-stub-side">
              <button
                type="button"
                class="vwm-stub-stamp-circle ${isSealed ? 'sealed stamped' : 'unsealed'}"
                data-action="redeem"
                data-id="${escapeHtml(v.instanceId)}"
                data-lg-spark="crimson"
                data-lg-sound="none"
                title="${isSealed ? '已压上 1956 朱砂火漆珍藏印，点击可轻揭撤回' : '点击压上 1956 朱砂火漆珍藏印 · 签收好运'}"
              >
                ${
                  isSealed
                    ? `<span class="vwm-wax-top">好运签收</span>
                       <span class="vwm-wax-core">${escapeHtml(v.stampText.slice(0, 4))}</span>
                       <span class="vwm-wax-date">${sealedDate}</span>`
                    : `<span class="vwm-wax-wait">待压火漆</span>
                       <span class="vwm-wax-preview">${escapeHtml(v.stampText)}</span>`
                }
              </button>
              <div class="vwm-stub-btns">
                <button type="button" class="vwm-mini-btn" data-action="download" data-id="${escapeHtml(v.instanceId)}" data-lg-spark="gold" data-lg-sound="none" title="导出这张高清 1956 冬夜幸运签 PNG">
                  ${MODAL_ICONS.download} 存图
                </button>
                <button type="button" class="vwm-mini-btn ${isSealed ? 'active' : ''}" data-action="redeem" data-id="${escapeHtml(v.instanceId)}" data-lg-spark="crimson" data-lg-sound="none" title="${isSealed ? '点击轻揭火漆珍藏印' : '压上朱砂火漆珍藏印'}">
                  ${MODAL_ICONS.stamp} ${isSealed ? '已珍藏' : '压火漆'}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-action="download"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const found = owned.find((v) => v.instanceId === id);
        if (found) {
          this.audio.playSwitchClick();
          this.exportSingleVoucherPng(found);
        }
      });
    });

    listEl.querySelectorAll<HTMLButtonElement>('[data-action="redeem"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (!id) return;
        const updated = this.store.toggleVoucherRedeemed(id);
        if (updated) {
          this.audio.playWaxStamp();
          this.callbacks.onToast(
            updated.redeemedAt
              ? `咚！已为「${updated.title}」压上 1956 朱砂火漆珍藏印 · 好运已签收！`
              : `已轻揭「${updated.title}」的火漆印，随时可重新盖印珍藏`
          );
        }
      });
    });
  }

  // ============================================================================
  // Confetti & Golden Stardust Burst Canvas on Reveal
  // ============================================================================
  private resizeBurstCanvas(): void {
    const panel = this.backdropEl.querySelector<HTMLElement>('.vwm-panel');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.burstCanvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.burstCanvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = this.burstCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private spawnCrackerPopBurst(tier: BlindBoxTier): void {
    this.resizeBurstCanvas();
    const panel = this.backdropEl.querySelector<HTMLElement>('.vwm-panel');
    const w = panel?.clientWidth ?? 640;
    const h = panel?.clientHeight ?? 540;
    const cx = w * 0.5;
    const cy = h * 0.45;

    const paletteByTier: Record<BlindBoxTier, string[]> = {
      standard: ['#f8e0a2', '#5cb484', '#d84552', '#fff6dc', '#d4a654'],
      golden: ['#ffe89e', '#fff8df', '#e5b858', '#52a376', '#d84f5d'],
      ssr: ['#fff0b8', '#ffffff', '#f4be5e', '#f089a9', '#8ed2c4'],
    };
    const colors = paletteByTier[tier];
    const count = tier === 'ssr' ? 68 : tier === 'golden' ? 54 : 44;

    this.burstParticles = [];
    for (let i = 0; i < count; i++) {
      // Split burst fans from center seam toward upper-left & upper-right like a snapped cracker
      const side = i % 2 === 0 ? -1 : 1;
      const spread = (Math.random() - 0.5) * 1.45;
      const angle = (side < 0 ? Math.PI : 0) + spread - side * 0.25;
      const speed = 3.2 + Math.random() * 6.4;
      const shapeRoll = Math.random();
      this.burstParticles.push({
        x: cx + (Math.random() - 0.5) * 16,
        y: cy + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (1.8 + Math.random() * 2.2),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        size: 4 + Math.random() * 5.2,
        color: colors[i % colors.length],
        shape: shapeRoll < 0.46 ? 'rect' : shapeRoll < 0.84 ? 'star' : 'circle',
        alpha: 1,
        life: 0,
        maxLife: 48 + Math.random() * 32,
      });
    }
    this.ensureBurstLoop(w, h);
  }

  private spawnRevealBurst(rarity: VoucherRarity, append = false): void {
    this.resizeBurstCanvas();
    const panel = this.backdropEl.querySelector<HTMLElement>('.vwm-panel');
    const w = panel?.clientWidth ?? 640;
    const h = panel?.clientHeight ?? 540;
    const cx = w * 0.5;
    const cy = h * 0.44;

    const paletteMap: Record<VoucherRarity, string[]> = {
      N: ['#f7dfa4', '#98bfa6', '#f2e6cf', '#d8a657'],
      R: ['#f7dfa4', '#8cbce8', '#dbeeff', '#e6be6c'],
      SR: ['#f9d78a', '#f0a6c2', '#fff1d0', '#d45a79'],
      SSR: ['#ffe596', '#fff6d4', '#f7b955', '#f5a9c0', '#b8e0ff'],
    };
    const colors = paletteMap[rarity];
    const count = rarity === 'SSR' ? 105 : rarity === 'SR' ? 72 : 48;

    if (!append) {
      this.burstParticles = [];
    }
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = (2.8 + Math.random() * 6.8) * (rarity === 'SSR' ? 1.2 : 1.0);
      const shapeRoll = Math.random();
      this.burstParticles.push({
        x: cx + (Math.random() - 0.5) * 28,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.22,
        size: 4 + Math.random() * (rarity === 'SSR' ? 7 : 5.5),
        color: colors[i % colors.length],
        shape: shapeRoll < 0.44 ? 'star' : shapeRoll < 0.8 ? 'rect' : 'circle',
        alpha: 1,
        life: 0,
        maxLife: 58 + Math.random() * 44,
      });
    }
    this.ensureBurstLoop(w, h);
  }

  private ensureBurstLoop(w: number, h: number): void {
    if (this.burstRafId) return;
    const tick = () => {
      const ctx = this.burstCanvas.getContext('2d');
      if (!ctx || !this.isOpenState) {
        this.stopBurstLoop();
        return;
      }
      ctx.clearRect(0, 0, w, h);

      let alive = 0;
      for (const p of this.burstParticles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive++;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.14;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7);
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          VoucherWalletModal.drawFourPointStar(ctx, 0, 0, p.size * 0.78, p.size * 0.28);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0) {
        this.burstRafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
        this.burstParticles = [];
        this.burstRafId = 0;
      }
    };
    this.burstRafId = requestAnimationFrame(tick);
  }

  public static drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 4;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private stopBurstLoop(): void {
    if (this.burstRafId) {
      cancelAnimationFrame(this.burstRafId);
      this.burstRafId = 0;
    }
    const ctx = this.burstCanvas?.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, this.burstCanvas.width, this.burstCanvas.height);
    }
  }

  // ============================================================================
  // High-Res 2x Vintage 1956 Christmas Cracker Fortune Card & Journal Renderer
  // ============================================================================
  public static drawCardCornerOrnaments(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accent: string
  ): void {
    const corners: Array<[number, number, number, number]> = [
      [30, 30, 1, 1],
      [w - 30, 30, -1, 1],
      [30, h - 30, 1, -1],
      [w - 30, h - 30, -1, -1],
    ];
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineCap = 'round';
    for (const [cx, cy, sx, sy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);

      // L-shaped engraved filigree bracket
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 30);
      ctx.lineTo(0, 8);
      ctx.quadraticCurveTo(0, 0, 8, 0);
      ctx.lineTo(30, 0);
      ctx.stroke();

      // Inner botanical flourish arc
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.moveTo(6, 22);
      ctx.quadraticCurveTo(6, 6, 22, 6);
      ctx.stroke();

      // Tiny 4-point engraving star at corner jewel
      ctx.globalAlpha = 0.92;
      VoucherWalletModal.drawFourPointStar(ctx, 11, 11, 4.5, 1.5);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  public static drawFortuneEmblemOnCanvas(
    ctx: CanvasRenderingContext2D,
    emblem: FortuneEmblem,
    cx: number,
    cy: number,
    r: number,
    stroke: string,
    tintFill: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    const s = r / 24;
    ctx.scale(s, s);
    ctx.strokeStyle = stroke;
    ctx.fillStyle = tintFill;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (emblem) {
      case 'snowflake': {
        // 6-branch crystalline snow lattice
        for (let i = 0; i < 6; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 3);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -15.5);
          ctx.moveTo(0, -10.5);
          ctx.lineTo(-4.2, -14.2);
          ctx.moveTo(0, -10.5);
          ctx.lineTo(4.2, -14.2);
          ctx.moveTo(0, -6.2);
          ctx.lineTo(-2.6, -8.8);
          ctx.moveTo(0, -6.2);
          ctx.lineTo(2.6, -8.8);
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = Math.cos(a) * 3.8;
          const py = Math.sin(a) * 3.8;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'cocoa': {
        // Steam curls
        for (const sx of [-5, 0, 5]) {
          ctx.beginPath();
          ctx.moveTo(sx, -8);
          ctx.quadraticCurveTo(sx - 2.2, -12, sx, -16);
          ctx.stroke();
        }
        // Mug body
        ctx.beginPath();
        ctx.moveTo(-11, -3);
        ctx.lineTo(9, -3);
        ctx.lineTo(8, 10);
        ctx.quadraticCurveTo(8, 14, 3, 14);
        ctx.lineTo(-5, 14);
        ctx.quadraticCurveTo(-10, 14, -10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Handle
        ctx.beginPath();
        ctx.arc(10.5, 4.5, 4.8, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        // Marshmallows
        ctx.beginPath();
        ctx.arc(-4.5, -3.8, 2.6, Math.PI, 0);
        ctx.arc(2.2, -4.1, 2.8, Math.PI, 0);
        ctx.stroke();
        // Saucer
        ctx.beginPath();
        ctx.moveTo(-14, 17);
        ctx.lineTo(13, 17);
        ctx.stroke();
        break;
      }
      case 'holly': {
        // Left & right serrated holly leaves
        for (const dir of [-1, 1]) {
          ctx.save();
          ctx.scale(dir, 1);
          ctx.beginPath();
          ctx.moveTo(2, 1);
          ctx.quadraticCurveTo(8, -11, 16, -8);
          ctx.quadraticCurveTo(13, -1, 16, 4);
          ctx.quadraticCurveTo(9, 10, 2, 4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(4, 2);
          ctx.lineTo(13, -4);
          ctx.stroke();
          ctx.restore();
        }
        // Bottom holly leaf
        ctx.beginPath();
        ctx.moveTo(-4, 5);
        ctx.quadraticCurveTo(0, 16, 0, 17);
        ctx.quadraticCurveTo(4, 12, 4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Three berries
        ctx.fillStyle = stroke;
        for (const [bx, by] of [
          [0, -2.5],
          [-3.4, 2.2],
          [3.4, 2.2],
        ]) {
          ctx.beginPath();
          ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'vinyl': {
        ctx.beginPath();
        ctx.arc(-2, 1, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-2, 1, 10.2, 0.25, Math.PI * 1.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-2, 1, 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.arc(-2, 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
        // Tonearm
        ctx.beginPath();
        ctx.moveTo(14, -12);
        ctx.lineTo(12, 3);
        ctx.lineTo(6.5, 8);
        ctx.stroke();
        break;
      }
      case 'aurora': {
        // Aurora ribbons
        ctx.beginPath();
        ctx.moveTo(-15, -4);
        ctx.bezierCurveTo(-8, -15, 2, -2, 15, -12);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-13, 2);
        ctx.bezierCurveTo(-5, -8, 4, 3, 14, -5);
        ctx.stroke();
        // Snow peaks
        ctx.beginPath();
        ctx.moveTo(-16, 15);
        ctx.lineTo(-6, 3);
        ctx.lineTo(1, 11);
        ctx.lineTo(8, 2);
        ctx.lineTo(16, 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Tiny stars
        ctx.fillStyle = stroke;
        VoucherWalletModal.drawFourPointStar(ctx, -10, -13, 3.2, 1.1);
        ctx.fill();
        VoucherWalletModal.drawFourPointStar(ctx, 9, -15, 2.6, 0.9);
        ctx.fill();
        break;
      }
      case 'star': {
        // 8-point Bethlehem star
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const rad = i % 4 === 0 ? 16.5 : i % 2 === 0 ? 10.5 : 4.2;
          const a = (i * Math.PI) / 8 - Math.PI / 2;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'gingerbread': {
        // Head
        ctx.beginPath();
        ctx.arc(0, -10, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Body + arms + legs
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(-13, -1);
        ctx.quadraticCurveTo(-15, 2, -12, 4);
        ctx.lineTo(-5.5, 2.5);
        ctx.lineTo(-8, 14);
        ctx.quadraticCurveTo(-6, 17, -3.5, 14.5);
        ctx.lineTo(0, 8.5);
        ctx.lineTo(3.5, 14.5);
        ctx.quadraticCurveTo(6, 17, 8, 14);
        ctx.lineTo(5.5, 2.5);
        ctx.lineTo(12, 4);
        ctx.quadraticCurveTo(15, 2, 13, -1);
        ctx.lineTo(4, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Smile & buttons
        ctx.beginPath();
        ctx.arc(0, -9.2, 2.4, 0.2, Math.PI - 0.2);
        ctx.stroke();
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.arc(0, 0.5, 1.4, 0, Math.PI * 2);
        ctx.arc(0, 4.8, 1.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fireplace': {
        // Mantel & surround
        ctx.beginPath();
        ctx.rect(-15, -13, 30, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-13, -9, 26, 23);
        ctx.stroke();
        // Arch firebox
        ctx.beginPath();
        ctx.moveTo(-8, 14);
        ctx.lineTo(-8, 2);
        ctx.arc(0, 2, 8, Math.PI, 0);
        ctx.lineTo(8, 14);
        ctx.stroke();
        // Flame
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.bezierCurveTo(-5, 9, -4, 3, 0, -2);
        ctx.bezierCurveTo(4, 3, 5, 9, 0, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'train': {
        // Vintage miniature steam locomotive
        // Smoke puffs
        ctx.beginPath();
        ctx.arc(10.5, -13.5, 2.2, 0, Math.PI * 2);
        ctx.arc(6.5, -16.2, 1.6, 0, Math.PI * 2);
        ctx.stroke();
        // Chimney
        ctx.beginPath();
        ctx.moveTo(7.5, -4);
        ctx.lineTo(6.5, -10.5);
        ctx.lineTo(11.5, -10.5);
        ctx.lineTo(10.5, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Boiler + Cab
        ctx.beginPath();
        ctx.rect(-14, -9, 11, 16);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-3, -4, 15, 11);
        ctx.fill();
        ctx.stroke();
        // Roof lip & cowcatcher
        ctx.beginPath();
        ctx.moveTo(-16, -9);
        ctx.lineTo(-1.5, -9);
        ctx.moveTo(12, 1);
        ctx.lineTo(16, 7);
        ctx.lineTo(12, 7);
        ctx.stroke();
        // Cab window
        ctx.beginPath();
        ctx.rect(-11.2, -6.2, 5.2, 5.2);
        ctx.stroke();
        // Wheels + rail
        ctx.beginPath();
        ctx.arc(-9, 10.5, 4.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(1, 11.2, 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(9, 11.2, 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-16, 15);
        ctx.lineTo(16, 15);
        ctx.stroke();
        break;
      }
      case 'clock': {
        // 1956 Midnight Mantle Clock
        ctx.beginPath();
        ctx.moveTo(-13, 14);
        ctx.lineTo(-11, -3);
        ctx.arc(0, -3, 11, Math.PI, 0);
        ctx.lineTo(13, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Base trim
        ctx.beginPath();
        ctx.moveTo(-15.5, 14);
        ctx.lineTo(15.5, 14);
        ctx.stroke();
        // Dial circle
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
        ctx.stroke();
        // Hands pointing near midnight (11:55)
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -5.4);
        ctx.moveTo(0, 0);
        ctx.lineTo(-2.4, -3.6);
        ctx.stroke();
        // Cardinal ticks
        ctx.fillStyle = stroke;
        for (const [tx, ty] of [
          [0, -6.2],
          [6.2, 0],
          [0, 6.2],
          [-6.2, 0],
        ]) {
          ctx.beginPath();
          ctx.arc(tx, ty, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'reindeer': {
        // Majestic winter reindeer profile with antlers
        // Antlers
        for (const dir of [-1, 1]) {
          ctx.save();
          ctx.scale(dir, 1);
          ctx.beginPath();
          ctx.moveTo(3, -5);
          ctx.bezierCurveTo(6, -11, 11, -13, 14, -16);
          ctx.moveTo(7.5, -10.5);
          ctx.lineTo(7, -15.5);
          ctx.moveTo(10.5, -12.5);
          ctx.lineTo(14.5, -10.5);
          ctx.stroke();
          ctx.restore();
        }
        // Ears
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(-10, -6);
        ctx.lineTo(-6, -1);
        ctx.moveTo(4, -4);
        ctx.lineTo(10, -6);
        ctx.lineTo(6, -1);
        ctx.stroke();
        // Face & neck medallion
        ctx.beginPath();
        ctx.moveTo(-5.5, -3);
        ctx.quadraticCurveTo(0, -7, 5.5, -3);
        ctx.lineTo(4.2, 7.5);
        ctx.quadraticCurveTo(0, 11.5, -4.2, 7.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Nose & collar bell
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.arc(0, 6.5, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 14, 2.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-6, 11);
        ctx.quadraticCurveTo(0, 13.5, 6, 11);
        ctx.stroke();
        break;
      }
      case 'nutcracker':
      default: {
        // Royal Nutcracker Guard bust
        // Tall shako hat
        ctx.beginPath();
        ctx.moveTo(-8.5, -5);
        ctx.lineTo(-10, -15.5);
        ctx.lineTo(10, -15.5);
        ctx.lineTo(8.5, -5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Hat band & tiny star
        ctx.beginPath();
        ctx.moveTo(-9, -7.5);
        ctx.lineTo(9, -7.5);
        ctx.stroke();
        ctx.fillStyle = stroke;
        VoucherWalletModal.drawFourPointStar(ctx, 0, -11.5, 2.8, 1);
        ctx.fill();
        // Face & beard
        ctx.beginPath();
        ctx.rect(-7, -5, 14, 10.5);
        ctx.stroke();
        // Mustache curl
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(-5, 0.5, -9, 3.2);
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(5, 0.5, 9, 3.2);
        ctx.stroke();
        // Beard & uniform shoulders
        ctx.beginPath();
        ctx.moveTo(-5.5, 5.5);
        ctx.lineTo(-3.5, 12.5);
        ctx.lineTo(0, 15.5);
        ctx.lineTo(3.5, 12.5);
        ctx.lineTo(5.5, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, 13);
        ctx.quadraticCurveTo(-12, 8, -7, 8);
        ctx.moveTo(12, 13);
        ctx.quadraticCurveTo(12, 8, 7, 8);
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  public static drawWaxSealOnCanvas(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    stampText: string,
    redeemedAt?: number
  ): void {
    const isSealed = Boolean(redeemedAt);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);

    if (isSealed) {
      // Soft drop shadow for raised wax stamp
      ctx.save();
      ctx.shadowColor = 'rgba(72, 12, 16, 0.36)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;

      // Subtle organic scalloped wax rim
      ctx.beginPath();
      const lobes = 18;
      for (let i = 0; i <= lobes * 6; i++) {
        const a = (i / (lobes * 6)) * Math.PI * 2;
        const wobble = Math.sin(a * lobes) * 2.1 + Math.cos(a * 5) * 1.2;
        const rr = radius + wobble;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const waxGrad = ctx.createRadialGradient(-radius * 0.28, -radius * 0.3, 4, 0, 0, radius + 4);
      waxGrad.addColorStop(0, '#c8343e');
      waxGrad.addColorStop(0.55, '#9b1c26');
      waxGrad.addColorStop(1, '#5d0d14');
      ctx.fillStyle = waxGrad;
      ctx.fill();
      ctx.restore();

      // Pressed inner golden bevel rings
      ctx.beginPath();
      ctx.arc(0, 0, radius - 8, 0, Math.PI * 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(247, 218, 148, 0.82)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, radius - 14, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(247, 218, 148, 0.48)';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 240, 200, 0.88)';
      ctx.font = '600 11px "Noto Sans SC", "PingFang SC", sans-serif';
      ctx.fillText('好运已签收', 0, -20);

      ctx.fillStyle = '#fff5da';
      ctx.font = 'bold 20px "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
      ctx.fillText(stampText.slice(0, 4), 0, 2);

      ctx.fillStyle = 'rgba(247, 223, 164, 0.85)';
      ctx.font = '600 11px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(`1956 · ${redeemedAt ? formatDateShort(redeemedAt) : 'SEALED'}`, 0, 23);
    } else {
      // Unsealed subtle vintage gold postmark placeholder
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.arc(0, 0, radius - 4, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(156, 114, 58, 0.45)';
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(0, 0, radius - 12, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(156, 114, 58, 0.28)';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(126, 86, 42, 0.72)';
      ctx.font = '600 11px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('1956 · FORTUNE', 0, -18);

      ctx.fillStyle = 'rgba(116, 70, 32, 0.88)';
      ctx.font = 'bold 17px "Noto Serif SC", Georgia, serif';
      ctx.fillText(stampText.slice(0, 5), 0, 3);

      ctx.fillStyle = 'rgba(134, 96, 52, 0.64)';
      ctx.font = '11px "Noto Sans SC", "PingFang SC", sans-serif';
      ctx.fillText('冬夜幸运签印', 0, 22);
    }

    ctx.restore();
  }

  private drawVoucherCardOnCanvas(
    ctx: CanvasRenderingContext2D,
    v: OwnedVoucher,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const meta = RARITY_META[v.rarity];
    const isSSR = v.rarity === 'SSR';
    const isSR = v.rarity === 'SR';
    const isR = v.rarity === 'R';
    const emblem: FortuneEmblem = v.emblem ?? 'star';
    const emblemMeta = FORTUNE_EMBLEM_META[emblem] ?? FORTUNE_EMBLEM_META.star;
    const triviaText =
      v.triviaNote && v.triviaNote.trim().length > 0
        ? v.triviaNote
        : '今夜小仪式：把这支拉炮的暖意收进记忆里，倒一杯热饮，听完一首 1956 老唱片再道晚安。';

    ctx.save();
    ctx.translate(x, y);

    // Classic rounded vintage cardstock fortune card (no ticket-stub cutout)
    const r = 22;
    this.roundRect(ctx, 0, 0, w, h, r);

    // Rich vintage cotton paper gradient tuned to 4 rarities
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    if (isSSR) {
      bgGrad.addColorStop(0, '#fff9e4');
      bgGrad.addColorStop(0.48, '#f7e3ad');
      bgGrad.addColorStop(1, '#ebd08a');
    } else if (isSR) {
      bgGrad.addColorStop(0, '#fdf5ee');
      bgGrad.addColorStop(0.55, '#f6e4d8');
      bgGrad.addColorStop(1, '#ecd1c4');
    } else if (isR) {
      bgGrad.addColorStop(0, '#f4f8fc');
      bgGrad.addColorStop(0.55, '#e7eef6');
      bgGrad.addColorStop(1, '#d9e3ef');
    } else {
      bgGrad.addColorStop(0, '#fbf5e7');
      bgGrad.addColorStop(1, '#efe1c6');
    }
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Clip inner textures & decorations
    ctx.save();
    ctx.clip();

    // Fine cotton paper grain speckles
    for (let i = 0; i < 460; i++) {
      const px = (((i * 7919) % 1000) / 1000) * w;
      const py = (((i * 6271) % 1000) / 1000) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 74, 38, 0.04)' : 'rgba(255, 255, 255, 0.09)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Subtle festive diagonal shimmer for SSR / SR
    if (isSSR || isSR) {
      const shimmer = ctx.createLinearGradient(0, 0, w * 0.85, h);
      shimmer.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shimmer.addColorStop(0.5, isSSR ? 'rgba(255, 250, 224, 0.45)' : 'rgba(255, 236, 230, 0.3)');
      shimmer.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shimmer;
      ctx.fillRect(0, 0, w, h);
    }

    // Double vintage ornamental inner border + engraved corner filigree
    const frameAccent = isSSR ? '#b57b1b' : isSR ? '#9f475f' : isR ? '#4c759a' : '#b28644';
    ctx.strokeStyle = frameAccent;
    ctx.lineWidth = 2.6;
    this.roundRect(ctx, 16, 16, w - 32, h - 32, 14);
    ctx.stroke();

    ctx.strokeStyle = isR ? 'rgba(42, 86, 126, 0.28)' : 'rgba(143, 29, 36, 0.26)';
    ctx.lineWidth = 1.1;
    this.roundRect(ctx, 24, 24, w - 48, h - 48, 10);
    ctx.stroke();

    VoucherWalletModal.drawCardCornerOrnaments(ctx, w, h, frameAccent);

    // Top row: rarity pill + eyebrow + serial
    const badgeColor =
      v.rarity === 'SSR' ? '#9e6312' : v.rarity === 'SR' ? '#962846' : v.rarity === 'R' ? '#265075' : '#245c3f';
    ctx.fillStyle = badgeColor;
    this.roundRect(ctx, 50, 44, 198, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#fff9ec';
    ctx.font = 'bold 15px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`${meta.shortLabel}  ${meta.stars.slice(0, 4)}`, 66, 61);

    ctx.fillStyle = isR ? '#4c6782' : '#7e5a34';
    ctx.font = '600 13.5px "Cormorant Garamond", Georgia, "Noto Serif SC", serif';
    ctx.fillText('1956 ELM STREET · CHRISTMAS CRACKER FORTUNE', 266, 61);

    ctx.textAlign = 'right';
    ctx.fillStyle = isR ? '#49637e' : '#7b5832';
    ctx.font = 'bold 14.5px ui-monospace, Menlo, monospace';
    ctx.fillText(v.serialCode, w - 50, 61);
    ctx.textAlign = 'left';

    // Hero section: Engraved Emblem Medallion + Title & Subtitle
    const medalCx = 100;
    const medalCy = 152;
    const medalR = 44;

    const medalBg = ctx.createRadialGradient(medalCx - 12, medalCy - 14, 6, medalCx, medalCy, medalR);
    if (isSSR) {
      medalBg.addColorStop(0, '#fffbef');
      medalBg.addColorStop(1, '#edd086');
    } else if (isSR) {
      medalBg.addColorStop(0, '#fff7f2');
      medalBg.addColorStop(1, '#ecc8bc');
    } else if (isR) {
      medalBg.addColorStop(0, '#f7fbff');
      medalBg.addColorStop(1, '#d0dfee');
    } else {
      medalBg.addColorStop(0, '#fffaf0');
      medalBg.addColorStop(1, '#e8d4ad');
    }
    ctx.beginPath();
    ctx.arc(medalCx, medalCy, medalR, 0, Math.PI * 2);
    ctx.fillStyle = medalBg;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = frameAccent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(medalCx, medalCy, medalR - 6, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(140, 96, 44, 0.34)';
    ctx.stroke();

    const emblemStroke = isSSR ? '#8b570c' : isSR ? '#87223d' : isR ? '#234a6e' : '#5e3b1c';
    const emblemTint = isSSR
      ? 'rgba(218, 165, 58, 0.22)'
      : isSR
        ? 'rgba(176, 62, 92, 0.14)'
        : isR
          ? 'rgba(54, 102, 148, 0.14)'
          : 'rgba(168, 122, 56, 0.16)';
    VoucherWalletModal.drawFortuneEmblemOnCanvas(ctx, emblem, medalCx, medalCy, 32, emblemStroke, emblemTint);

    const textStartX = 166;
    const titleMaxW = w - textStartX - 52;

    ctx.fillStyle = isR ? '#385877' : '#7d3629';
    ctx.font = '600 17.5px "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
    ctx.fillText(`致 ${this.config.recipientName}  ·  ${emblemMeta.label}`, textStartX, 118);

    ctx.fillStyle = '#2b180c';
    ctx.font = 'bold 31px "Noto Serif SC", "Source Han Serif SC", "华文中宋", Georgia, serif';
    const titleEndY = this.drawWrappedText(ctx, v.title, textStartX, 158, titleMaxW, 38, 2);

    ctx.fillStyle = isR ? '#4f6d8a' : '#855f35';
    ctx.font = 'italic 15.5px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(v.subtitle, textStartX, titleEndY + 26);

    // Subtle divider with tiny center star
    const dividerY = Math.max(216, titleEndY + 48);
    ctx.strokeStyle = isR ? 'rgba(66, 104, 140, 0.24)' : 'rgba(160, 118, 62, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(52, dividerY);
    ctx.lineTo(w * 0.5 - 16, dividerY);
    ctx.moveTo(w * 0.5 + 16, dividerY);
    ctx.lineTo(w - 52, dividerY);
    ctx.stroke();
    ctx.fillStyle = frameAccent;
    VoucherWalletModal.drawFourPointStar(ctx, w * 0.5, dividerY, 5.5, 2);
    ctx.fill();

    // Warm winter night fortune body copy
    ctx.fillStyle = '#3f2818';
    ctx.font = '19.5px "Noto Sans SC", "PingFang SC", sans-serif';
    this.drawWrappedText(ctx, v.detail, 52, dividerY + 34, w - 104, 31, 4);

    // Bottom left: 1956 Winter Night Trivia & Ritual Box (reserved right space for wax seal)
    const triviaBoxX = 52;
    const triviaBoxW = w - 278;
    const triviaBoxH = 112;
    const triviaBoxY = h - 224;

    ctx.fillStyle = isR
      ? 'rgba(38, 79, 115, 0.08)'
      : isSR
        ? 'rgba(150, 40, 70, 0.075)'
        : 'rgba(148, 102, 42, 0.09)';
    this.roundRect(ctx, triviaBoxX, triviaBoxY, triviaBoxW, triviaBoxH, 12);
    ctx.fill();

    // Left accent bar inside trivia box
    ctx.fillStyle = frameAccent;
    this.roundRect(ctx, triviaBoxX, triviaBoxY + 12, 4.5, triviaBoxH - 24, 2.5);
    ctx.fill();

    ctx.fillStyle = isR ? '#2c557a' : isSR ? '#8a2944' : '#855720';
    ctx.font = 'bold 14px "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
    ctx.fillText('✦ 1956 冬夜手记 · 冷知识与小仪式', triviaBoxX + 18, triviaBoxY + 24);

    ctx.fillStyle = '#4c321e';
    ctx.font = '15.5px "Noto Sans SC", "PingFang SC", sans-serif';
    this.drawWrappedText(ctx, triviaText, triviaBoxX + 18, triviaBoxY + 52, triviaBoxW - 34, 24, 3);

    // Footer divider & lucky charm + signer
    const footLineY = h - 98;
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = isR ? 'rgba(66, 104, 140, 0.3)' : 'rgba(150, 108, 54, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(52, footLineY);
    ctx.lineTo(triviaBoxX + triviaBoxW, footLineY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = isR ? '#46617d' : '#73512e';
    ctx.font = '15.5px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(v.validRule, 52, h - 72);

    ctx.fillStyle = '#362113';
    ctx.font = 'bold 16.5px "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
    ctx.fillText(
      `落款：${this.config.senderName}   ·   拉响于 ${formatDateShort(v.obtainedAt)}`,
      52,
      h - 44
    );

    // Bottom right: Raised crimson wax seal (when sealed) or delicate gold stamp guide
    const sealCx = w - 126;
    const sealCy = h - 134;
    VoucherWalletModal.drawWaxSealOnCanvas(ctx, sealCx, sealCy, 62, v.stampText, v.redeemedAt);

    ctx.restore(); // end clip

    // Outer subtle gold stroke
    ctx.strokeStyle = isSSR ? '#d49d35' : isR ? 'rgba(84, 126, 164, 0.65)' : 'rgba(168, 126, 60, 0.65)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, 0, 0, w, h, r);
    ctx.stroke();

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    startY: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number
  ): number {
    const chars = Array.from(text);
    let line = '';
    let y = startY;
    let lineCount = 0;

    for (let i = 0; i < chars.length; i++) {
      const test = line + chars[i];
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lineCount++;
        if (lineCount >= maxLines) {
          ctx.fillText(`${line.slice(0, -1)}…`, x, y);
          return y;
        }
        ctx.fillText(line, x, y);
        line = chars[i];
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
    }
    return y;
  }

  private exportSingleVoucherPng(v: OwnedVoucher): void {
    const canvas = document.createElement('canvas');
    canvas.width = 1120;
    canvas.height = 740;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Deep velvet emerald desk backdrop
    const bg = ctx.createRadialGradient(560, 310, 48, 560, 370, 740);
    bg.addColorStop(0, '#1e3f2d');
    bg.addColorStop(0.58, '#102419');
    bg.addColorStop(1, '#07120c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle desk frame & golden star dust
    ctx.strokeStyle = 'rgba(232, 198, 126, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    ctx.fillStyle = 'rgba(247, 223, 164, 0.25)';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 397) % 1060) + 30;
      const sy = ((i * 223) % 680) + 30;
      if (i % 5 === 0) {
        VoucherWalletModal.drawFourPointStar(ctx, sx, sy, 4.5, 1.5);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 2) + 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft drop shadow beneath fortune card
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 18;
    this.drawVoucherCardOnCanvas(ctx, v, 60, 58, 1000, 624);
    ctx.restore();

    this.triggerPngDownload(canvas, `1956冬夜幸运签_${v.serialCode}.png`);
    this.callbacks.onToast(`高清 1956 冬夜幸运签已保存：「${v.title}」`);
  }

  private exportAllVouchersSheetPng(vouchers: OwnedVoucher[]): void {
    if (vouchers.length === 0) return;
    const cardW = 960;
    const cardH = 596;
    const gap = 36;
    const headerH = 228;
    const footerH = 126;
    const totalW = 1080;
    const totalH = headerH + vouchers.length * (cardH + gap) + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, 0, totalH);
    bg.addColorStop(0, '#163022');
    bg.addColorStop(0.5, '#0d1e15');
    bg.addColorStop(1, '#08120c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, totalW, totalH);

    // Subtle vintage journal gold double border
    ctx.strokeStyle = 'rgba(230, 190, 108, 0.44)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, totalW - 56, totalH - 56);
    ctx.strokeStyle = 'rgba(230, 190, 108, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 36, totalW - 72, totalH - 72);

    // Scatter soft golden stars along header & footer
    ctx.fillStyle = 'rgba(247, 223, 164, 0.22)';
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 193) % (totalW - 140)) + 70;
      const sy = ((i * 53) % 140) + 54;
      VoucherWalletModal.drawFourPointStar(ctx, sx, sy, 3.6, 1.2);
      ctx.fill();
    }

    const uniqueCount = new Set(vouchers.map((v) => v.templateId)).size;
    const sealedCount = vouchers.filter((v) => Boolean(v.redeemedAt)).length;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e6be6c';
    ctx.font = '600 17px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(this.config.anniversaryTag, totalW / 2, 80);

    ctx.fillStyle = '#faf0da';
    ctx.font = 'bold 39px "Noto Serif SC", "Source Han Serif SC", Georgia, serif';
    ctx.fillText(`致 ${this.config.recipientName} 的 1956 冬夜幸运签手账`, totalW / 2, 134);

    ctx.fillStyle = 'rgba(236, 224, 198, 0.8)';
    ctx.font = '17.5px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(
      `共珍藏 ${vouchers.length} 张拉炮幸运签（图鉴 ${uniqueCount}/${this.config.vouchers.length} · 已压火漆 ${sealedCount} 枚）· 落款：${this.config.senderName}`,
      totalW / 2,
      178
    );

    vouchers.forEach((v, idx) => {
      const cy = headerH + idx * (cardH + gap);
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.46)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 12;
      this.drawVoucherCardOnCanvas(ctx, v, 60, cy, cardW, cardH);
      ctx.restore();
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(247, 223, 164, 0.76)';
    ctx.font = 'italic 18px "Noto Serif SC", Georgia, serif';
    ctx.fillText(
      `✦ 愿 1956 平安夜的炉火与星光，常伴你岁岁冬安 · Merry Christmas · ${this.config.senderName} ✦`,
      totalW / 2,
      totalH - 64
    );

    this.triggerPngDownload(canvas, `1956冬夜幸运签手账_${this.config.recipientName}.png`);
    this.callbacks.onToast(`已导出包含 ${vouchers.length} 张幸运签的 1956 复古手账长图 PNG！`);
  }

  private triggerPngDownload(canvas: HTMLCanvasElement, filename: string): void {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  dispose(): void {
    this.close();
    this.unsubStore();
    this.unsubConfig();
    this.backdropEl.remove();
  }
}
