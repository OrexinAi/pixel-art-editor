export const $ = (sel) => document.querySelector(sel);

export const esc = (str) =>
  String(str ?? '').replace(/[&<>"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  }[c]));

export const BLEND_OPS = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  add: 'lighter',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
};

export const BLEND_NAMES = {
  normal: '通常',
  multiply: '乗算',
  screen: 'スクリーン',
  add: '加算',
  overlay: 'オーバーレイ',
  darken: '比較(暗)',
  lighten: '比較(明)',
};

export const SHAPES = ['line', 'rect', 'ell'];
export const SIZE_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 16];
export const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

export const DEFAULT_PALETTE = [
  '#000000', '#1d2b53', '#7e2553', '#008751',
  '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
  '#ff004d', '#ffa300', '#ffec27', '#00e436',
  '#29adff', '#83769c', '#ff77a8', '#ffccaa',
];

export const PALETTE_PRESETS = {
  waModern: {
    name: '和モダン',
    colors: [
      '#1c1b19', '#433d38', '#f6f2e8', '#e5dccb',
      '#c94236', '#d86c52', '#d99b26', '#ecc979',
      '#6b9e78', '#2f6d61', '#264653', '#355c8a',
      '#6c587c', '#b46277', '#dfa1a1', '#b79f8a',
    ],
  },
  ukiyoe: {
    name: '浮世絵',
    colors: [
      '#1a1817', '#4a433d', '#f2ead8', '#d9ccb0',
      '#b8382e', '#d96b43', '#d69f3a', '#e8ca74',
      '#24486b', '#386f99', '#6ca0b8', '#4f7c6a',
      '#7a9a6e', '#7b4f67', '#a66b52', '#8f8474',
    ],
  },
  pico8: {
    name: 'PICO-8',
    colors: [...DEFAULT_PALETTE],
  },
  pastel: {
    name: 'パステル',
    colors: [
      '#2d2a3e', '#5c5470', '#ffffff', '#fff5e4',
      '#ffb3c6', '#ff8fab', '#ffc8a2', '#ffe599',
      '#b8f2e6', '#8ecae6', '#a8dadc', '#cdb4db',
      '#9bf6ff', '#caffbf', '#ffd6a5', '#ffadad',
    ],
  },
  retroGb: {
    name: 'レトロGB',
    colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f', '#071821', '#306850', '#86c06c', '#e0f8cf'],
  },
  mono: {
    name: '墨・モノクロ',
    colors: ['#000000', '#1c1c1c', '#383838', '#555555', '#717171', '#8e8e8e', '#aaaaaa', '#c6c6c6', '#e3e3e3', '#ffffff'],
  },
};

export const CANVAS_PRESETS = [16, 24, 32, 48, 64, 128];

export const PREVIEW_BGS = [
  ['repeating-conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%) 0 0/12px 12px', '市松'],
  ['#ffffff', '白'],
  ['#000000', '黒'],
  ['#7f7f7f', '灰'],
];

const lerp3 = (a, b, t) => a.map((v, i) => Math.round(v + ((b[i] - v) * t) / 255));

export const TONE_PRESETS = {
  gray: (Y) => [Math.round(Y), Math.round(Y), Math.round(Y)],
  sepia: (Y) => lerp3([44, 26, 10], [250, 232, 196], Y),
  blue: (Y) => lerp3([8, 16, 64], [190, 215, 255], Y),
  green: (Y) => lerp3([6, 40, 12], [190, 255, 190], Y),
};

export const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const h2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

let savedMo = 84;
try {
  const v = parseInt(localStorage.getItem('dotmo'), 10);
  if (v >= 30 && v <= 100) savedMo = v;
} catch {
  // ignore storage errors
}

let savedTheme = 'auto';
try {
  const t = localStorage.getItem('dottheme');
  if (t === 'dark' || t === 'light' || t === 'auto') savedTheme = t;
} catch {
  // ignore
}

export const state = {
  // Canvas dimensions & frames
  W: 32,
  H: 32,
  fr: [],
  fi: 0,
  layers: [],
  cur: 0,

  // Animation
  onion: false,
  onP: 0.3,
  onN: 0.2,
  fps: 8,
  timer: null,
  ipa: 1,
  ipb: 2,
  expAnimScale: 4,

  // Tools & drawing
  tool: 'pen',
  shp: 'rect',
  szP: 1,
  szE: 1,
  szS: 1,
  color: '#000000',
  subColor: '#ffffff',
  recentColors: ['#000000', '#ff004d', '#29adff', '#00e436', '#ffa300', '#fff1e8'],
  alpha: 1,
  fillShape: false,
  delMode: false,
  pal: [...DEFAULT_PALETTE],

  // Color replace
  rf: '#000000',
  rt: '#ffffff',
  rsLayer: true,

  // Viewport
  zoom: 10,
  ox: 0,
  oy: 0,
  rot: 0,
  rotTw: false,
  grid: true,
  hoverCell: null,

  // Canvas background
  bgMode: 'check',
  bgCol: '#ffffff',
  bgExp: false,

  // Export settings
  expScale: 8,
  expFormat: 'png',

  // History
  hist: [],
  hi: -1,

  // UI & Inspector
  tab: null,
  desktopTab: 'lay',
  inspectorCollapsed: false,
  mo: savedMo,
  theme: savedTheme,

  // Underlay (Reference Image)
  ul: null,
  ulEdit: false,
  follow: false,
  ucm: '0',
  ucl: '0',
  ulc: null,
  upal: [...DEFAULT_PALETTE],
  upcol: '#000000',
  upDel: false,

  // Outline
  olScope: 'layer',
  olNb: 4,
  olAuto: false,
  oc: '#000000',
  olDark: 0.5,
  oa: null,
  oPick: false,
  oS: null,

  // Line art
  lnSrc: 'all',
  lnT: 20,
  lnW: 1,
  lnMode: 'black',
  lnCol: '#000000',
  lnDark: 0.5,

  // Selection
  sr: null,
  sm: null,
  sd: null,
  selFloat: null,
  clip: null,

  // Character presets
  presetMode: 'standing',
  presetId: 'male_2',
  presetSize: 32,
  presetParts: {
    limbs: true,
    body: true,
    face: true,
    clothes: true,
    hair: true,
  },
  motionCharId: 'female_2',
  motionType: 'angle',
  motionAngleIdx: 2,
  motionParts: {
    body: true,
    face: true,
    clothes: true,
    hair: true,
  },

  // Preview window
  pvHide: false,
  pvS: 0,
  pvB: 0,
  pvWd: 0,
  pvHt: 0,
  pvCur: 1,
  pt: null,
  pf: 0,

  // Persistence flags
  ready: false,
  autosaveTimer: null,
};

export function rgba() {
  const [r, g, b] = hex2rgb(state.color);
  return `rgba(${r},${g},${b},${state.alpha})`;
}

export function sizeOf() {
  if (state.tool === 'eraser') return state.szE;
  if (SHAPES.includes(state.tool)) {
    return state.fillShape && state.tool !== 'line' ? 1 : state.szS;
  }
  return state.szP;
}

export function clampCell(c) {
  return {
    x: Math.max(0, Math.min(state.W - 1, c.x)),
    y: Math.max(0, Math.min(state.H - 1, c.y)),
  };
}

export function isDesktop() {
  return window.innerWidth >= 960;
}

export function activeTab() {
  return isDesktop() ? (state.tab || state.desktopTab || 'lay') : state.tab;
}

export function recordRecentColor(hex) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return;
  const norm = hex.toLowerCase();
  if (state.recentColors[0] === norm) return;
  state.recentColors = [norm, ...state.recentColors.filter((c) => c !== norm)].slice(0, 8);
}

export function swapColors() {
  const prev = state.color;
  state.color = state.subColor;
  state.subColor = prev;
  recordRecentColor(state.color);
}

/**
 * Cross-module UI callbacks registered during initialization
 */
export const hooks = {
  render: () => {},
  layout: () => {},
  fit: () => {},
  tools: () => {},
  tl: () => {},
  sheet: () => {},
  thumbs: () => {},
  pvRender: () => {},
  pvRef: () => {},
  drawUl: () => {},
  drawSr: () => {},
  drawOa: () => {},
  drawCursor: () => {},
  modeBanner: () => {},
  autosave: () => {},
  push: () => {},
  stop: () => {},
  updateHistoryButtons: () => {},
  toast: () => {},
  openModal: () => {},
};
