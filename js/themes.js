/**
 * themes.js — 圣诞树的配色方案
 * 每个主题描述整棵树、灯光、礼盒、星空以及 UI 强调色。
 * 颜色在运行时以 [r, g, b] 数组保存，便于平滑过渡。
 * 面板里的「主色 / 点缀色 / 礼盒 / 彩球」可以在主题之上再做一层自定义。
 */

const rgb = (hex) => {
  let h = String(hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 主题定义（按面板顺序展示） */
export const THEMES = [
  {
    id: 'classic',
    name: '经典金',
    ui: '#ffd98a',
    swatch: 'radial-gradient(circle at 32% 28%, #fff6d8, #ffd98a 38%, #ff9f43 72%, #2fd39a 100%)',
    bgTop: '#04060e',
    bgBottom: '#0b1730',
    nebula: ['#123f3c', '#2a1446'],
    ground: '#ffb347',
    foliage: ['#06251c', '#0f6a49', '#35d6a0'],
    garland: ['#ffd98a', '#fff4cf', '#ff6b5b', '#ffe9a8'],
    orn: ['#ff4d5e', '#ffd98a', '#f4efe4', '#ff9f43'],
    star: '#fff2c9',
    gift: ['#b02035', '#14523d', '#d9a441'],
    ribbon: '#ffe9b8',
    snow: '#e3f0ff',
  },
  {
    id: 'rose',
    name: '玫瑰粉',
    ui: '#ff9ecb',
    swatch: 'radial-gradient(circle at 32% 28%, #fff0f7, #ffb3d9 34%, #ff5fa2 70%, #8f2450 100%)',
    bgTop: '#0a0208',
    bgBottom: '#25081c',
    nebula: ['#5c0f37', '#3a0a4a'],
    ground: '#ff7ab8',
    foliage: ['#2a0716', '#7a1b45', '#e87bb0'],
    garland: ['#ff8fc8', '#ffb3d9', '#ffffff', '#ff4f97'],
    orn: ['#ffb3d9', '#fff0f6', '#ff5fa2', '#ffd1a1'],
    star: '#fff0f6',
    gift: ['#c2185b', '#5c0f37', '#8a2b4f'],
    ribbon: '#ffe3ef',
    snow: '#ffe6f2',
  },
  {
    id: 'ice',
    name: '冰晶蓝',
    ui: '#8fd8ff',
    swatch: 'radial-gradient(circle at 32% 28%, #f2fdff, #8fd8ff 36%, #4aa8ff 72%, #1a3a6b 100%)',
    bgTop: '#020610',
    bgBottom: '#04182f',
    nebula: ['#0a3a6b', '#08324f'],
    ground: '#6fd0ff',
    foliage: ['#051a2b', '#14608f', '#6fd2f5'],
    garland: ['#7fd0ff', '#d6f4ff', '#2f8fd6', '#ffffff'],
    orn: ['#8fdcff', '#ffffff', '#2f8fd6', '#c3d0ff'],
    star: '#e8fbff',
    gift: ['#1a6b9c', '#0b3550', '#2f7fb0'],
    ribbon: '#cdefff',
    snow: '#e6f6ff',
  },
  {
    id: 'violet',
    name: '梦幻紫',
    ui: '#c39bff',
    swatch: 'radial-gradient(circle at 32% 28%, #f6efff, #c39bff 38%, #8a5cff 72%, #5a0f4a 100%)',
    bgTop: '#060310',
    bgBottom: '#180a2c',
    nebula: ['#3d1060', '#5a0f4a'],
    ground: '#b07bff',
    foliage: ['#1c0c33', '#5e3a95', '#c39bff'],
    garland: ['#c39bff', '#ecd9ff', '#8a5cff', '#ff9ee8'],
    orn: ['#d9b8ff', '#ffffff', '#a06bff', '#ffb3f2'],
    star: '#f0e2ff',
    gift: ['#5e3a95', '#180a2c', '#7a4fb5'],
    ribbon: '#e9d9ff',
    snow: '#efe6ff',
  },
  {
    id: 'aurora',
    name: '极光青',
    ui: '#7bffe0',
    swatch: 'radial-gradient(circle at 32% 28%, #eafffa, #7bffe0 38%, #12a088 72%, #0a4a3a 100%)',
    bgTop: '#010a0b',
    bgBottom: '#041c1e',
    nebula: ['#0b5c5c', '#0a4a3a'],
    ground: '#5fffd0',
    foliage: ['#032420', '#12a088', '#7bffe0'],
    garland: ['#7bffe0', '#d8fff6', '#39d6b0', '#b6ffe8'],
    orn: ['#a8ffe8', '#ffffff', '#39d6b0', '#ffd98a'],
    star: '#d8fff6',
    gift: ['#12a088', '#032420', '#128a6e'],
    ribbon: '#cffff4',
    snow: '#dffffa',
  },
  {
    id: 'galaxy',
    name: '星河',
    ui: '#ffd166',
    swatch: 'conic-gradient(from 210deg, #ff6b9d, #ffd166, #6bf0ff, #b98bff, #ff6b9d)',
    bgTop: '#03030c',
    bgBottom: '#0a0a24',
    nebula: ['#2a1070', '#0a4a6b'],
    ground: '#9d7bff',
    foliage: ['#12122e', '#3a3a7a', '#8f8fff'],
    garland: ['#ff6b9d', '#ffd166', '#6bf0ff', '#b98bff'],
    orn: ['#ff6b9d', '#ffd166', '#6bf0ff', '#b98bff'],
    star: '#ffffff',
    gift: ['#3a3a7a', '#12122e', '#ffd166'],
    ribbon: '#ffe9b8',
    snow: '#e8f0ff',
  },
];

/** 主题在「自定义颜色」里的默认取值（十六进制字符串） */
export function themeColors(theme) {
  return {
    primary: theme.garland[0],
    accent: theme.garland[2],
    giftA: theme.gift[0],
    giftB: theme.gift[1],
    ornament: theme.orn[0],
  };
}

/** 把主题定义编译成数值调色板 */
export function buildPalette(theme) {
  return {
    id: theme.id,
    name: theme.name,
    ui: theme.ui,
    swatch: theme.swatch,
    bgTop: rgb(theme.bgTop),
    bgBottom: rgb(theme.bgBottom),
    nebula: theme.nebula.map(rgb),
    ground: rgb(theme.ground),
    foliage: theme.foliage.map(rgb),
    garland: theme.garland.map(rgb),
    orn: theme.orn.map(rgb),
    star: rgb(theme.star),
    gift: theme.gift.map(rgb),
    ribbon: rgb(theme.ribbon),
    snow: rgb(theme.snow),
  };
}

/**
 * 在主题调色板之上叠加自定义颜色。
 * overrides: { primary, accent, giftA, giftB, ornament } —— 允许缺省。
 * 返回新的调色板，不修改入参。
 */
export function applyOverrides(pal, overrides) {
  if (!overrides) return pal;
  const { primary: ovPrimary, accent: ovAccent, giftA, giftB, ornament } = overrides;
  if (!ovPrimary && !ovAccent && !giftA && !giftB && !ornament) return pal;

  const out = {
    ...pal,
    garland: pal.garland.slice(),
    orn: pal.orn.slice(),
    gift: pal.gift.slice(),
  };

  const primary = ovPrimary ? rgb(ovPrimary) : out.garland[0];
  const accent = ovAccent ? rgb(ovAccent) : out.garland[2];

  out.garland[0] = primary;
  out.garland[1] = lighten(primary, 0.62);
  out.garland[2] = accent;
  out.garland[3] = mixColor(primary, accent, 0.42);

  if (ornament) {
    const o = rgb(ornament);
    out.orn[0] = o;
    out.orn[1] = lighten(o, 0.72);
    out.orn[2] = mixColor(o, accent, 0.36);
    out.orn[3] = mixColor(o, primary, 0.4);
  }

  if (giftA) out.gift[0] = rgb(giftA);
  if (giftB) out.gift[1] = rgb(giftB);
  out.gift[2] = mixColor(out.gift[0], out.gift[1], 0.55);
  out.ribbon = lighten(out.gift[0], 0.68);

  if (ovPrimary) out.ui = ovPrimary;

  return out;
}

/** 数值插值 */
export const lerp = (a, b, t) => a + (b - a) * t;

/** 调色板平滑插值（数组递归） */
export function lerpPalette(from, to, t) {
  return {
    id: t < 0.5 ? from.id : to.id,
    name: t < 0.5 ? from.name : to.name,
    ui: t < 0.5 ? from.ui : to.ui,
    swatch: t < 0.5 ? from.swatch : to.swatch,
    bgTop: lerpRGB(from.bgTop, to.bgTop, t),
    bgBottom: lerpRGB(from.bgBottom, to.bgBottom, t),
    nebula: from.nebula.map((c, i) => lerpRGB(c, to.nebula[i], t)),
    ground: lerpRGB(from.ground, to.ground, t),
    foliage: from.foliage.map((c, i) => lerpRGB(c, to.foliage[i], t)),
    garland: from.garland.map((c, i) => lerpRGB(c, to.garland[i], t)),
    orn: from.orn.map((c, i) => lerpRGB(c, to.orn[i], t)),
    star: lerpRGB(from.star, to.star, t),
    gift: from.gift.map((c, i) => lerpRGB(c, to.gift[i], t)),
    ribbon: lerpRGB(from.ribbon, to.ribbon, t),
    snow: lerpRGB(from.snow, to.snow, t),
  };
}

function lerpRGB(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** rgba 字符串 */
export function rgba(c, a = 1) {
  return `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${a})`;
}

/** 与白色混合（提亮） */
export function lighten(c, amount) {
  return [
    c[0] + (255 - c[0]) * amount,
    c[1] + (255 - c[1]) * amount,
    c[2] + (255 - c[2]) * amount,
  ];
}

/** 与黑色混合（压暗） */
export function darken(c, amount) {
  return [c[0] * (1 - amount), c[1] * (1 - amount), c[2] * (1 - amount)];
}

export function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
