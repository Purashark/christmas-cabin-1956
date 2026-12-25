/**
 * 1956 圣诞小屋 · 全站统一极简细线矢量图标库 (Liquid Glass UI System)
 * 统一规范：24×24 viewBox，等线宽 stroke-width="1.65"，圆头圆角，纯单色 currentColor
 */

const svg = (body: string, size = 15, extraClass = ''): string =>
  `<svg class="lg-svg${extraClass ? ` ${extraClass}` : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.68" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const UI_ICONS = {
  // 品牌与通用
  star: svg(`<path d="M12 2.4l2.45 6.35 6.75.78-5.15 4.46 1.58 6.66L12 17.15 6.37 20.65l1.58-6.66L2.8 9.53l6.75-.78L12 2.4z"/>`, 16),
  sparkle: svg(`<path d="M12 3l2.1 6.4L20.5 11.5l-6.4 2.1L12 20l-2.1-6.4-6.4-2.1 6.4-2.1L12 3z"/><path d="M19 4v3M17.5 5.5h3"/>`, 15),
  close: svg(`<path d="M17.5 6.5L6.5 17.5M6.5 6.5l11 11"/>`, 15),
  reset: svg(`<path d="M3.5 12a8.5 8.5 0 1 0 2.4-5.9L3.5 8.5"/><path d="M3.5 3.8v4.7h4.7"/>`, 14),
  check: svg(`<path d="M5.5 12.6l4.2 4.2 8.8-9.2"/>`, 13),
  chevronLeft: svg(`<path d="M14.8 18l-6-6 6-6"/>`, 14),
  chevronRight: svg(`<path d="M9.2 18l6-6-6-6"/>`, 14),
  menuChevron: svg(`<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>`, 13),
  target: svg(`<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5"/>`, 14),

  // 空间与导航
  home: svg(`<path d="M3 10.6L12 3.2l9 7.4"/><path d="M5.2 9.4V20h13.6V9.4"/><path d="M9.8 20v-5.6h4.4V20"/>`, 15),
  door: svg(`<path d="M4.5 20h15"/><path d="M7 20V4.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1V20"/><circle cx="14.2" cy="12" r="1" fill="currentColor" stroke="none"/>`, 15),
  camera: svg(`<path d="M4 8.2h3l1.8-2.7h6.4L17 8.2h3a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.8a2 2 0 0 1 2-2z"/><circle cx="12" cy="13.8" r="3.4"/>`, 15),
  globe: svg(`<circle cx="12" cy="10.2" r="7.2"/><path d="M7.2 20h9.6l-1.4-2.5H8.6L7.2 20z"/><path d="M12 6.6l-2.2 4.5h4.4L12 6.6z"/>`, 15),
  compass: svg(`<circle cx="12" cy="12" r="8.8"/><polygon points="15.6 8.4 13.7 13.7 8.4 15.6 10.3 10.3 15.6 8.4"/>`, 14),
  book: svg(`<path d="M4.5 5.2A2.2 2.2 0 0 1 6.7 3H19.5v16.5H6.7a2.2 2.2 0 0 0-2.2 2.2V5.2z"/><path d="M4.5 19.5A2.2 2.2 0 0 1 6.7 17.3H19.5"/><path d="M9 7.8h6.5M9 11.4h4.5"/>`, 14),

  // 媒体、画质与盲盒
  photo: svg(`<rect x="3" y="4.2" width="18" height="15.6" rx="2.4"/><circle cx="8.6" cy="9.4" r="1.4"/><path d="M20.8 15.4l-4.8-4.8-9.6 9.2"/>`, 15),
  soundOn: svg(`<path d="M10.8 5.2L6.2 9H3.2v6h3l4.6 3.8V5.2z"/><path d="M15.2 8.8a4.6 4.6 0 0 1 0 6.4"/><path d="M18.2 6a8.6 8.6 0 0 1 0 12"/>`, 15),
  soundOff: svg(`<path d="M10.8 5.2L6.2 9H3.2v6h3l4.6 3.8V5.2z"/><path d="M21 9.2l-5.6 5.6M15.4 9.2l5.6 5.6"/>`, 15),
  eyeOff: svg(`<path d="M17.8 17.8A10.7 10.7 0 0 1 12 19.8C7.2 19.8 3 16 1.2 12c.7-1.6 1.8-3.1 3.2-4.4"/><path d="M9.9 4.4A10.6 10.6 0 0 1 12 4.2c4.8 0 9 3.8 10.8 7.8a11.3 11.3 0 0 1-2.1 3.1"/><path d="M2 2l20 20"/>`, 15),
  eyeOn: svg(`<path d="M1.4 12S5.2 4.5 12 4.5 22.6 12 22.6 12 18.8 19.5 12 19.5 1.4 12 1.4 12z"/><circle cx="12" cy="12" r="3"/>`, 15),
  hand: svg(`<path d="M17.8 11V6.2a1.8 1.8 0 0 0-3.6 0v3.8"/><path d="M14.2 10V4.4a1.8 1.8 0 0 0-3.6 0v5.8"/><path d="M10.6 10.4V6.2a1.8 1.8 0 0 0-3.6 0v7.6"/><path d="M17.8 8.4a1.8 1.8 0 1 1 3.6 0v5.8a7.6 7.6 0 0 1-7.6 7.6h-1.8c-2.6 0-4.3-1.3-5.8-3.3l-2.6-3.9a1.7 1.7 0 0 1 2.6-2.1l1.8 1.9"/>`, 15),
  upload: svg(`<path d="M20.5 15.2v3.6a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-3.6"/><path d="M16.8 8.4L12 3.6 7.2 8.4"/><path d="M12 3.6v11.6"/>`, 18),
  gift: svg(`<rect x="3.2" y="8.2" width="17.6" height="4" rx="1.2"/><path d="M12 8.2v12.6"/><path d="M18.8 12.2v6.6a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2v-6.6"/><path d="M7.6 8.2a2.4 2.4 0 0 1 0-4.8C10.9 3.4 12 8.2 12 8.2s1.1-4.8 4.4-4.8a2.4 2.4 0 0 1 0 4.8"/>`, 15),
  ticket: svg(`<path d="M3.2 7.2a2 2 0 0 1 2-2h13.6a2 2 0 0 1 2 2v2.4a2.4 2.4 0 0 0 0 4.8v2.4a2 2 0 0 1-2 2H5.2a2 2 0 0 1-2-2v-2.4a2.4 2.4 0 0 0 0-4.8V7.2z"/><path d="M14.8 5.4v13.2" stroke-dasharray="2.2 2.4"/>`, 15),
  download: svg(`<path d="M20.5 15.2v3.6a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-3.6"/><path d="M7.6 10.6L12 15l4.4-4.4"/><path d="M12 3.8v11"/>`, 14),
  stamp: svg(`<path d="M5 20h14"/><path d="M6.2 16.8h11.6v-1.8a2.8 2.8 0 0 0-2.8-2.8H9a2.8 2.8 0 0 0-2.8 2.8v1.8z"/><path d="M12 12.2V7.6a2.3 2.3 0 1 0-2.8-2.2"/>`, 14),
  sliders: svg(`<path d="M4 7h4M12 7h8M4 17h10M18 17h2M4 12h12M20 12h0"/><circle cx="10" cy="7" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="16" cy="17" r="2"/>`, 15),

  // 玩法与体验
  play: svg(`<polygon points="6.5 4.4 19.5 12 6.5 19.6 6.5 4.4"/>`, 14),
  walk: svg(`<circle cx="13" cy="4.6" r="1.9"/><path d="M10.5 20.6l2-6.2 2.4 2.4v3.8"/><path d="M8.2 13.8l2.4-4.8 3.4 1.4 2.4-2"/>`, 14),
  flame: svg(`<path d="M12 3.2c.6 3.4 4.2 5.4 4.2 9.4a4.2 4.2 0 1 1-8.4 0c0-2.5 1.5-4.4 2.6-5.9.2 1.2 1 2 1.6 2 .2-1.8-.3-3.5 0-5.5z"/>`, 15),
  train: svg(`<rect x="4.2" y="5.6" width="15.6" height="11.4" rx="2.4"/><path d="M4.2 11.8h15.6M8.2 17l-2.2 3.2M15.8 17l2.2 3.2"/><circle cx="8.6" cy="9" r="0.9" fill="currentColor" stroke="none"/><circle cx="15.4" cy="9" r="0.9" fill="currentColor" stroke="none"/>`, 15),
  snowball: svg(`<path d="M12 2.5v19M5.2 6.8l13.6 10.4M18.8 6.8L5.2 17.2"/><circle cx="12" cy="12" r="2.8"/>`, 15),
  paw: svg(`<circle cx="6.5" cy="9.6" r="1.9"/><circle cx="10.4" cy="6.2" r="1.9"/><circle cx="14.6" cy="6.4" r="1.9"/><circle cx="18" cy="10" r="1.9"/><path d="M8.5 14.8c0-2 1.6-3.2 3.5-3.2s3.5 1.2 3.5 3.2c0 2.1-1.3 4-3.5 4s-3.5-1.9-3.5-4z"/>`, 15),
  ornament: svg(`<path d="M9.6 6V3.6h4.8V6"/><circle cx="12" cy="13.6" r="7.2"/><path d="M5.4 13.6h13.2"/><path d="M12 6.4c1.9 2.3 1.9 12.1 0 14.4"/>`, 15),
  polaroid: svg(`<rect x="3.2" y="4" width="17.6" height="16" rx="2.2"/><circle cx="12" cy="11.4" r="3.2"/><circle cx="17.2" cy="7.5" r="0.7" fill="currentColor" stroke="none"/><path d="M7.2 20v-2.2h9.6V20"/>`, 15),
  piano: svg(`<rect x="3.2" y="4.2" width="17.6" height="15.6" rx="2.2"/><line x1="9" y1="4.2" x2="9" y2="19.8"/><line x1="15" y1="4.2" x2="15" y2="19.8"/><rect x="7.1" y="4.2" width="3.8" height="8.2" rx="0.6" fill="currentColor" stroke="none"/><rect x="13.1" y="4.2" width="3.8" height="8.2" rx="0.6" fill="currentColor" stroke="none"/>`, 15),
  candleWish: svg(`<path d="M12 3.2c.5 2.4-1.8 3.8-1.8 5.7a2.3 2.3 0 0 0 4.6 0C14.8 7 13.4 5.2 12 3.2Z"/><rect x="9.6" y="12.6" width="4.8" height="7.8" rx="1"/><path d="M7.5 20.4h9"/>`, 15),

  // 小火车专属物理机关图标（彻底取代 📯 🔔 💨 系统 Emoji）
  whistle: svg(`<path d="M4 13.8l7.5-3.2 4.8-4.4a1.6 1.6 0 0 1 2.6.8l1.2 4.4a1.6 1.6 0 0 1-1.3 2l-6.6 1.3-5.2 2.4a2.2 2.2 0 1 1-3-3.3z"/><path d="M18.6 4.2c1.2.6 2 1.6 2.4 2.8M15.4 3.4c.8.3 1.4.8 1.9 1.5"/>`, 16),
  bell: svg(`<path d="M18 15.2H6c1.2-1.4 1.8-3 1.8-5.2a4.2 4.2 0 0 1 8.4 0c0 2.2.6 3.8 1.8 5.2z"/><path d="M10.2 18.6a2 2 0 0 0 3.6 0"/><path d="M12 4.2V2.8"/>`, 16),
  steam: svg(`<path d="M3.5 14.5h9.5a2.6 2.6 0 1 0-2.4-3.6"/><path d="M3.5 18.5h13a2.4 2.4 0 1 1-2.1 3.5" transform="translate(0 -1.5)"/><path d="M6.5 9.2h7.2a2.2 2.2 0 1 0-2-3.1"/>`, 16),
  headlight: svg(`<path d="M6.5 8h4.5a4 4 0 0 1 0 8H6.5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 6.5 8z"/><path d="M17.2 8.2l3.3-1.4M17.8 12h3.7M17.2 15.8l3.3 1.4"/>`, 15),
  estop: svg(`<circle cx="12" cy="12" r="8.4"/><rect x="9" y="9" width="6" height="6" rx="1"/>`, 14),
  aurora: svg(`<path d="M3.5 16.5c2.2-6 4.8-10 8.5-10s6.3 4 8.5 10"/><path d="M7 17.5c1.5-4.2 3.2-6.8 5-6.8s3.5 2.6 5 6.8"/><path d="M12 4v2.5"/>`, 15),
  carLight: svg(`<path d="M4.5 14.5h15l-1.4-4.2a2 2 0 0 0-1.9-1.3H7.8a2 2 0 0 0-1.9 1.3l-1.4 4.2z"/><path d="M4.5 14.5v3a1 1 0 0 0 1 1h1.5v-1.5h10V18.5h1.5a1 1 0 0 0 1-1v-3"/><circle cx="7.6" cy="13" r="0.9" fill="currentColor" stroke="none"/><circle cx="16.4" cy="13" r="0.9" fill="currentColor" stroke="none"/>`, 14),

  // 轻交互玩法专属细线图标（打雪仗 / 逗猫 / 圣诞树 DIY）
  snowman: svg(`<path d="M9.2 6h5.6M10.2 6V4h3.6v2"/><circle cx="12" cy="9.2" r="2.7"/><circle cx="12" cy="16.2" r="4.3"/><circle cx="12" cy="14.9" r="0.7" fill="currentColor" stroke="none"/><circle cx="12" cy="17.5" r="0.7" fill="currentColor" stroke="none"/>`, 14),
  streetLamp: svg(`<path d="M12 20.5V9.5"/><path d="M9 20.5h6"/><path d="M9.4 9.5h5.2l1-4H8.4l1 4z"/><path d="M8 5.5l4-2.5 4 2.5"/>`, 14),
  chimney: svg(`<rect x="6.5" y="10" width="11" height="10.5" rx="1"/><path d="M5.5 10h13M6.5 14.2h11M12 10v4.2M10 14.2v6.3"/><path d="M10.5 7.4c0-1.4 1.6-1.4 1.6-3M14.2 7.2c0-1.1 1.4-1.2 1.4-2.5"/>`, 14),
  pineTree: svg(`<path d="M12 3l-4.6 5.6h2.4l-4 5h2.8L4.8 18h14.4l-3.8-4.4h2.8l-4-5h2.4L12 3z"/><path d="M12 18v3"/>`, 14),
  laserDot: svg(`<circle cx="12" cy="12" r="7.5" opacity="0.62"/><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2"/>`, 14),
  yarnBall: svg(`<circle cx="12" cy="12" r="7.6"/><path d="M6.4 8.2c3.5 1.8 7.7 1.8 11.2 0"/><path d="M6.8 15.8c3.2-2 6.8-2 10.4 0"/><path d="M17.8 17c1.4.6 2.4 1.5 2.8 2.8"/>`, 14),
  undo: svg(`<path d="M5.8 9.2h8.4a4.6 4.6 0 1 1 0 9.2H10"/><path d="M9 6L5.6 9.2 9 12.4"/>`, 14),
  trash: svg(`<path d="M4.5 6.8h15M9.2 6.8V4.8a1 1 0 0 1 1-1h3.6a1 1 0 0 1 1 1v2M7.2 6.8l.9 12.4a1.2 1.2 0 0 0 1.2 1.1h5.4a1.2 1.2 0 0 0 1.2-1.1l.9-12.4"/>`, 14),
  shuffle: svg(`<path d="M16.5 4.5h3.5v3.5M4 18L19.5 5M16.5 19.5h3.5V16M14.2 14.2l5.3 5.3M4 6l5.5 5.2"/>`, 13),

  // 创意演奏 / 吹烛许愿 / 拍立得 / S10 终章专属细线图标
  stop: svg(`<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>`, 13),
  mic: svg(`<rect x="9" y="3.2" width="6" height="10.8" rx="3"/><path d="M5.4 11a6.6 6.6 0 0 0 13.2 0"/><path d="M12 17.6v3.2M8.6 20.8h6.8"/>`, 14),
  wind: svg(`<path d="M9.6 5.2A2.1 2.1 0 1 1 11.2 8.8H2.8"/><path d="M12.6 18.8A2.1 2.1 0 1 0 14.2 15.2H2.8"/><path d="M17.5 8.2A2.5 2.5 0 1 1 19.4 12.2H2.8"/>`, 14),
  match: svg(`<path d="M12 3.2c.6 2.5-1.8 3.9-1.8 6a2.7 2.7 0 0 0 5.4 0c0-2-1.4-3.8-3.6-6z"/><path d="M12 12v8.8"/>`, 14),
  shakeWave: svg(`<path d="M3 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M6.2 7.2c1.4-1.8 2.9-1.8 4.3 0"/><path d="M13.5 16.8c1.4 1.8 2.9 1.8 4.3 0"/>`, 14),
  refresh: svg(`<path d="M20.2 12a8.2 8.2 0 0 1-14 5.8L3.8 15.4"/><path d="M3.8 12a8.2 8.2 0 0 1 14-5.8l2.4 2.4"/><path d="M20.2 4.2v4.4h-4.4"/><path d="M3.8 19.8v-4.4h4.4"/>`, 13),
  arrowRight: svg(`<path d="M5 12h13.5"/><path d="M13.5 6.8L18.8 12l-5.3 5.2"/>`, 14),
} as const;
