/**
 * scene.js — 纯 Canvas 2D 的伪 3D 圣诞树 + 星光漂浮
 *  - 圣诞树模式：锥形针叶 + 螺旋灯串 + 糖果丝带 + 彩球 + 礼盒 + 顶星 + 飘雪 + 星尘
 *  - 星光漂浮模式：3D 粒子星海，随视角旋转与呼吸
 *  - 自带透视投影、拖拽旋转、惯性、缩放、双模式淡入淡出
 *  - 通过加法混合（lighter）模拟辉光
 */

import { rgba, mixColor, lighten, darken } from './themes.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 圆角矩形路径（不依赖 ctx.roundRect，兼容性更稳） */
function rrPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export const TREE = {
  baseY: -285,
  height: 560,
  radius: 200,
  topY: -285 + 560,
};

export const DEFAULTS = {
  mode: 'tree',
  particles: 3000,
  gifts: 40,
  ornaments: 64,
};

export const COUNT_RANGE = {
  particles: { min: 400, max: 6000 },
  gifts: { min: 0, max: 120 },
  ornaments: { min: 0, max: 220 },
};

/* 礼盒顶点（单位立方体的 8 个角，bit0 = x+, bit1 = y+, bit2 = z+） */
const GIFT_VERTS = [
  [-1, -1, -1],
  [1, -1, -1],
  [-1, 1, -1],
  [1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [-1, 1, 1],
  [1, 1, 1],
];

const GIFT_FACES = [
  { idx: [4, 5, 7, 6], n: [0, 0, 1] },
  { idx: [1, 0, 2, 3], n: [0, 0, -1] },
  { idx: [5, 1, 3, 7], n: [1, 0, 0] },
  { idx: [0, 4, 6, 2], n: [-1, 0, 0] },
  { idx: [6, 7, 3, 2], n: [0, 1, 0] },
  { idx: [0, 1, 5, 4], n: [0, -1, 0] },
];

const LIGHT_DIR = (() => {
  const v = [-0.35, 0.8, 0.5];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cam = { yaw: 0.62, pitch: 0.07, zoom: 1, zoomTarget: 1, fov: 1050 };
    this.vyaw = 0;
    this.vpitch = 0;
    this.fit = 1;
    this.t = 0;
    this.reveal = 1;
    this.revealTarget = 1;
    this.bright = 0.4;
    this.brightTarget = 0.4;
    this.autoSpin = true;
    this.snowOn = true;
    this.sparkleOn = true;
    this.dragging = false;
    this.lastInteract = -10;
    this.bursts = [];
    this.rings = [];
    this.stars = [];
    this.shooting = null;
    this.nextShooting = 6;
    this.spriteCache = new Map();
    this.palette = null;
    this.w = 1;
    this.h = 1;
    this.cx = 0;
    this.cy = 0;
    this.quality = 1;

    /* 展示模式：tree / float */
    this.mode = DEFAULTS.mode;
    this.floatT = 0; // 0 = 圣诞树，1 = 星光漂浮
    this.treeAlpha = 1;
    this.floatAlpha = 0;
    /* 模式切换形变：树散成星光 / 星光聚成树 */
    this.morph = null;
    this.morphActive = false;
    this.morphParticles = null;
    this.scatter = 0;
    this.counts = {
      particles: DEFAULTS.particles,
      gifts: DEFAULTS.gifts,
      ornaments: DEFAULTS.ornaments,
    };
    this.particles = [];

    /* 回忆相册：环绕圣诞树漂浮的照片画框 */
    this.photoItems = [];
    this.photoCards = [];
    this.photoCache = new Map();
    this.photoHits = [];
    this.photoSpin = 0;
    this.memoriesOn = true;

    this.resize();
    this.build();
    this.buildParticles();
    this.buildPhotoCards();
  }

  /* ------------------------------------------------------------ 尺寸 */

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(rect.width || window.innerWidth));
    this.h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.cx = this.w / 2;
    this.cy = this.h * (this.h > this.w ? 0.52 : 0.535);
    const portrait = this.h > this.w;
    const base = portrait
      ? Math.min(this.w / 452, this.h / 1010)
      : Math.min(this.w / 1080, this.h / 900);
    this.fit = clamp(base, 0.55, 1.3);
    this.buildStars();
    if (this.photoCards) this.buildPhotoCards();
  }

  buildStars() {
    const count = Math.round(clamp((this.w * this.h) / 9000, 70, 220));
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.92,
        r: rnd(0.35, 1.5),
        ph: rnd(0, TAU),
        sp: rnd(0.4, 1.6),
        warm: Math.random() < 0.5,
      });
    }
  }

  /* ------------------------------------------------------------ 几何 */

  build() {
    const q = this.w * this.h > 1_500_000 ? 0.72 : 1;
    const narrow = Math.min(this.w, this.h) < 700;
    this.quality = narrow ? 0.62 : q;

    /* --- 针叶 --- */
    this.needleGroups = Array.from({ length: 12 }, () => []);
    const needleCount = Math.round(2600 * this.quality);
    for (let i = 0; i < needleCount; i++) {
      const t = Math.pow(Math.random(), 0.78);
      const y = TREE.baseY + t * TREE.height;
      const R = TREE.radius * Math.pow(1 - t, 1.06);
      const a = Math.random() * TAU;
      const rad = R * (0.5 + 0.5 * Math.sqrt(Math.random()));
      const droop = (1 - t) * 10;
      const b = Math.min(3, Math.floor((0.2 + 0.8 * Math.random()) * 4));
      const al = Math.min(2, Math.floor(Math.random() * 3));
      this.needleGroups[b * 3 + al].push({
        x: Math.cos(a) * rad,
        y: y - Math.abs(Math.sin(a)) * 4 + droop * 0.2,
        z: Math.sin(a) * rad,
        r: rnd(1.0, 2.5),
        t,
      });
    }

    /* --- 螺旋灯串 --- */
    this.strands = [];
    this.beads = [];
    const strandCount = 3;
    const perStrand = Math.round(430 * this.quality);
    for (let s = 0; s < strandCount; s++) {
      const turns = 7.2 + s * 1.15;
      const pts = [];
      for (let i = 0; i < perStrand; i++) {
        const t = i / (perStrand - 1);
        const y = TREE.baseY + 6 + t * (TREE.height - 42);
        const R = TREE.radius * Math.pow(1 - t, 1.0) * (0.9 + 0.14 * s);
        const a = t * TAU * turns + (s * TAU) / 3;
        const bead = {
          x: Math.cos(a) * R,
          y,
          z: Math.sin(a) * R,
          t,
          ci: (i + s * 5) % 4,
          r: rnd(1.7, 3.0),
          ph: rnd(0, TAU),
          core: Math.random() < 0.32,
        };
        pts.push(bead);
        this.beads.push(bead);
      }
      this.strands.push(pts);
    }

    /* --- 散落的小彩灯（增加随机层次，避免灯串排列过于规整） --- */
    this.fairy = [];
    const fairyCount = Math.round(620 * this.quality);
    for (let i = 0; i < fairyCount; i++) {
      const t = Math.pow(Math.random(), 0.88) * 0.985;
      const a = Math.random() * TAU;
      const R = TREE.radius * Math.pow(1 - t, 1.02) * rnd(0.66, 1.0);
      this.fairy.push({
        x: Math.cos(a) * R,
        y: TREE.baseY + t * TREE.height,
        z: Math.sin(a) * R,
        t,
        ci: Math.floor(Math.random() * 4),
        r: rnd(1.0, 2.1),
        ph: rnd(0, TAU),
        sp: rnd(0.8, 2.4),
      });
    }

    /* --- 糖果丝带（螺旋缠绕，红白相间） --- */
    this.ribbon = [];
    const ribN = Math.round(430 * (0.75 + 0.25 * this.quality));
    const turns = 3.05;
    for (let i = 0; i <= ribN; i++) {
      const t = i / ribN;
      const y = TREE.baseY + 14 + t * (TREE.height - 74);
      const R = TREE.radius * Math.pow(1 - t, 1.02) * 0.98;
      const a = t * TAU * turns + 0.4;
      this.ribbon.push({
        x: Math.cos(a) * R,
        y,
        z: Math.sin(a) * R,
        t,
        stripe: Math.floor(i / 8) % 2,
        width: 6.4 + 4.2 * (1 - t),
      });
    }

    /* --- 地面的光点 --- */
    this.floorDust = [];
    const dustN = Math.round(110 * (0.5 + this.quality * 0.5));
    for (let i = 0; i < dustN; i++) {
      const a = Math.random() * TAU;
      const dist = rnd(120, 380);
      this.floorDust.push({
        x: Math.cos(a) * dist,
        z: Math.sin(a) * dist,
        size: rnd(0.7, 1.9),
        ci: i % 3,
        ph: rnd(0, TAU),
        sp: rnd(0.5, 1.8),
      });
    }

    /* --- 雪 --- */
    this.snow = [];
    const snowCount = Math.round(300 * this.quality);
    for (let i = 0; i < snowCount; i++) {
      this.snow.push(this.makeFlake(true));
    }

    /* --- 星尘（大颗柔光） --- */
    this.bokeh = [];
    const bokehCount = Math.round(42 * this.quality);
    for (let i = 0; i < bokehCount; i++) {
      this.bokeh.push({
        x: rnd(-620, 620),
        y: rnd(-420, 520),
        z: rnd(-520, 380),
        r: rnd(18, 76),
        ph: rnd(0, TAU),
        sp: rnd(0.1, 0.45),
        ci: i % 4,
      });
    }

    this.rebuildDecor();
  }

  /** 根据面板里的数量重新生成彩球与礼盒 */
  rebuildDecor() {
    const ornCount = Math.max(0, Math.round(this.counts.ornaments));
    const giftCount = Math.max(0, Math.round(this.counts.gifts));
    const ornScale = clamp(Math.sqrt(64 / Math.max(16, ornCount)), 0.5, 1.25);
    const giftScale = clamp(Math.sqrt(40 / Math.max(8, giftCount)), 0.52, 1.25);

    /* --- 彩球 --- */
    this.ornaments = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < ornCount; i++) {
      const t = clamp(0.04 + (i / ornCount) * 0.9 + rnd(-0.018, 0.018), 0.02, 0.95);
      const a = i * golden + rnd(-0.22, 0.22);
      const R = TREE.radius * Math.pow(1 - t, 1.03) * 1.02;
      this.ornaments.push({
        x: Math.cos(a) * R,
        y: TREE.baseY + t * TREE.height,
        z: Math.sin(a) * R,
        t,
        ci: i % 4,
        size: rnd(6.5, 11.5) * (1 - t * 0.25) * ornScale,
        ph: rnd(0, TAU),
      });
    }

    /* --- 礼盒 --- */
    this.gifts = [];
    const rings = giftCount > 46 ? 3 : 2;
    for (let i = 0; i < giftCount; i++) {
      const layer = i % rings;
      const a = (i / Math.max(1, giftCount)) * TAU * (rings > 1 ? 1.7 : 1) + layer * 1.35 + rnd(-0.16, 0.16);
      const dist = (176 + layer * 58 + rnd(-18, 18)) * (0.92 + giftScale * 0.08);
      const w = rnd(26, 44) * giftScale;
      const hgt = rnd(22, 38) * giftScale;
      const d = rnd(24, 38) * giftScale;
      this.gifts.push({
        x: Math.cos(a) * dist,
        y: TREE.baseY + hgt / 2 - 12,
        z: Math.sin(a) * dist,
        w,
        h: hgt,
        d,
        rot: rnd(0, TAU),
        ci: i % 3,
        t: 0,
      });
    }
    this.gifts.sort((a, b) => a.y - b.y);
  }

  /** 星光粒子（漂浮模式主场景 / 树模式的空气星尘） */
  buildParticles() {
    const requested = Math.max(0, Math.round(this.counts.particles));
    const cap = this.w < 760 ? 3600 : 6000;
    const n = Math.min(requested, cap);
    this.particles = [];
    for (let i = 0; i < n; i++) {
      const warm = Math.random();
      this.particles.push({
        a: Math.random() * TAU,
        rad: 140 + Math.pow(Math.random(), 0.62) * 580,
        y: rnd(-560, 330),
        ci: warm < 0.5 ? 0 : warm < 0.74 ? 1 : warm < 0.9 ? 2 : 3,
        size: Math.random() < 0.12 ? rnd(2.6, 4.6) : rnd(0.9, 2.4),
        drift: rnd(4, 26),
        swirl: rnd(-0.045, 0.045),
        sp: rnd(0.5, 2.2),
        ph: rnd(0, TAU),
      });
    }
  }

  /* ------------------------------------------------------------ 回忆相册漂浮 */

  /** 把相册里的照片交给场景，围绕圣诞树漂浮展示 */
  setPhotos(items) {
    this.photoItems = (items || []).filter((it) => it && it.url).slice(0, 8);
    const urls = new Set(this.photoItems.map((it) => it.url));
    for (const key of [...this.photoCache.keys()]) {
      if (!urls.has(key)) this.photoCache.delete(key);
    }
    for (const it of this.photoItems) {
      if (this.photoCache.has(it.url)) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = it.url;
      this.photoCache.set(it.url, img);
    }
    this.buildPhotoCards();
  }

  /** 布局：照片像挂饰一样分布在树身四周，空相册时显示引导用的空画框 */
  buildPhotoCards() {
    const items = this.photoItems;
    const usePlaceholder = items.length === 0;
    const count = usePlaceholder ? 4 : items.length;
    const twoRings = count > 4;
    const narrow = this.w < 760;
    const dense = count > 4;
    const cards = [];
    for (let i = 0; i < count; i++) {
      const it = usePlaceholder ? null : items[i];
      const ring = twoRings ? i % 2 : 0;
      const perRing = twoRings ? Math.ceil(count / 2) : count;
      const idx = twoRings ? Math.floor(i / 2) : i;
      const baseA = (idx / Math.max(1, perRing)) * TAU + 0.46 + ring * 0.62;
      const aspect = it ? clamp((it.w || 1) / (it.h || 1), 0.72, 1.5) : 1;
      const baseRad = narrow ? 184 : dense ? 258 : 284;
      const ringGap = narrow ? 30 : dense ? 104 : 88;
      cards.push({
        url: it ? it.url : '',
        at: it ? it.at : 0,
        aspect,
        baseA,
        rad: baseRad + ring * ringGap + (i % 3) * (narrow ? 5 : 9),
        y: (dense ? 198 : 176) - ((i + 0.5) / count) * (dense ? 396 : 366),
        w: (usePlaceholder ? 50 : 64) * (narrow ? 0.72 : 1) * (dense ? 0.88 : 1) * (0.94 + ((i * 37) % 9) / 45),
        ph: i * 2.399,
        bob: 0.5 + (i % 4) * 0.11,
        tilt: ((i % 5) - 2) * 0.03,
        placeholder: usePlaceholder,
        index: usePlaceholder ? -1 : i,
      });
    }
    this.photoCards = cards;
  }

  /** 屏幕上是否点中了某张漂浮照片 */
  pickPhoto(x, y) {
    const hits = this.photoHits;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (h.alpha < 0.22) continue;
      if (x >= h.x - h.w / 2 && x <= h.x + h.w / 2 && y >= h.y - h.h / 2 && y <= h.y + h.h / 2) {
        return h;
      }
    }
    return null;
  }

  drawPhotos(pal, bright, mode) {
    const cards = this.photoCards;
    if (!cards || !cards.length) return;
    const list = [];
    for (const c of cards) {
      const a = c.baseA + this.photoSpin;
      const z = Math.sin(a) * c.rad;
      const x = Math.cos(a) * c.rad;
      const y = c.y + Math.sin(this.t * c.bob + c.ph) * 9;
      const p = this.project(x, y, z);
      const front = p.z >= 0;
      if (mode === 'back' && front) continue;
      if (mode === 'front' && !front) continue;
      list.push({ c, p, front });
    }
    list.sort((m, n) => n.p.z - m.p.z);
    const glow = this.glow(pal.garland[0]);
    const alpha = mode === 'float' ? this.floatAlpha : this.treeAlpha;
    if (alpha <= 0.01) return;
    for (const { c, p, front } of list) {
      this.drawPhotoCard(c, p, pal, bright, alpha, glow, front);
    }
  }

  drawPhotoCard(c, p, pal, bright, alphaMul, glowSprite, front) {
    const ctx = this.ctx;
    const s = p.s;
    const cw = c.w * s;
    if (cw < 11) return;
    const pad = cw * 0.075;
    const photoW = cw - pad * 2;
    const photoH = photoW / c.aspect;
    const capH = cw * 0.2;
    const ch = pad + photoH + capH + pad * 0.5;
    const alpha = alphaMul * (front ? 1 : 0.58) * (c.placeholder ? 0.82 : 1);
    if (alpha <= 0.02 || photoW < 6) return;

    this.photoHits.push({ index: c.index, x: p.x, y: p.y, w: cw, h: ch, alpha });

    const rot = c.tilt + Math.sin(this.t * 0.7 + c.ph) * 0.018;
    const left = -cw / 2;
    const top = -ch / 2;

    ctx.save();
    ctx.translate(p.x, p.y);

    /* 背后柔光，让画框从夜色里浮出来 */
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.1 * alpha * (0.65 + 0.35 * Math.abs(Math.sin(this.t * 0.9 + c.ph)));
    const gs = Math.max(cw, ch) * 2.1;
    ctx.drawImage(glowSprite, -gs / 2, -gs / 2, gs, gs);

    ctx.globalCompositeOperation = 'source-over';
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;

    if (c.placeholder) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = Math.max(4, cw * 0.34);
      ctx.shadowOffsetY = Math.max(2, cw * 0.1);
      ctx.setLineDash([cw * 0.1, cw * 0.068]);
      ctx.lineWidth = Math.max(1, cw * 0.026);
      ctx.strokeStyle = rgba(pal.garland[0], 0.9);
      ctx.fillStyle = 'rgba(9, 13, 26, 0.62)';
      rrPath(ctx, left, top, cw, ch, cw * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      ctx.globalAlpha = alpha * 0.96;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 246, 220, 0.96)';
      ctx.font = `italic ${Math.max(8, cw * 0.2)}px "Cormorant Garamond", Georgia, serif`;
      ctx.fillText('MEMORIES', 0, -ch * 0.1);
      ctx.font = `${Math.max(7, cw * 0.15)}px "Noto Serif SC", serif`;
      ctx.fillStyle = rgba(pal.garland[0], 0.9);
      ctx.fillText('点击上传', 0, ch * 0.14);
      ctx.restore();
      return;
    }

    /* 奶油卡纸 */
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(4, cw * 0.38);
    ctx.shadowOffsetY = Math.max(2, cw * 0.1);
    const bgGrad = ctx.createLinearGradient(0, top, 0, top + ch);
    bgGrad.addColorStop(0, '#fdf8ec');
    bgGrad.addColorStop(0.52, '#f6ecd8');
    bgGrad.addColorStop(1, '#e7d4b0');
    rrPath(ctx, left, top, cw, ch, cw * 0.055);
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    /* 照片 */
    const px = left + pad;
    const py = top + pad;
    const img = this.photoCache.get(c.url);
    if (img && img.complete && img.naturalWidth) {
      ctx.save();
      rrPath(ctx, px, py, photoW, photoH, cw * 0.03);
      ctx.clip();
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const sc = Math.max(photoW / iw, photoH / ih);
      const sw = photoW / sc;
      const sh = photoH / sc;
      ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, px, py, photoW, photoH);
      ctx.restore();
    } else {
      const fg = ctx.createLinearGradient(px, py, px, py + photoH);
      fg.addColorStop(0, rgba(pal.nebula[1], 0.92));
      fg.addColorStop(1, rgba(pal.bgBottom, 0.96));
      rrPath(ctx, px, py, photoW, photoH, cw * 0.03);
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = rgba(pal.garland[0], 0.72);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.max(7, cw * 0.13)}px "Noto Serif SC", serif`;
      ctx.fillText('回忆', px + photoW / 2, py + photoH / 2);
      ctx.globalAlpha = alpha;
    }

    /* 相纸高光：只留一道斜向反光，避免整张照片发灰 */
    ctx.globalCompositeOperation = 'lighter';
    const sheen = ctx.createLinearGradient(px, py, px + photoW, py + photoH);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.4, 'rgba(255, 255, 255, 0.02)');
    sheen.addColorStop(0.49, 'rgba(255, 255, 255, 0.11)');
    sheen.addColorStop(0.56, 'rgba(255, 255, 255, 0.03)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    rrPath(ctx, px, py, photoW, photoH, cw * 0.03);
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    /* 烫金细边 */
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = Math.max(0.6, cw * 0.011);
    ctx.strokeStyle = 'rgba(176, 138, 68, 0.6)';
    rrPath(ctx, left + pad * 0.36, top + pad * 0.36, cw - pad * 0.72, ch - pad * 0.72, cw * 0.05);
    ctx.stroke();

    /* 底部烫金小字 */
    if (cw > 46) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(122, 90, 44, 0.92)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `italic ${Math.max(6, cw * 0.1)}px "Cormorant Garamond", Georgia, serif`;
      const label = c.index >= 0 ? `CHRISTMAS ${String(c.index + 1).padStart(2, '0')}` : 'MEMORY';
      ctx.fillText(label, 0, top + pad + photoH + capH * 0.55);
    }

    /* 顶部胶带 */
    ctx.globalAlpha = alpha * 0.72;
    ctx.fillStyle = 'rgba(255, 243, 208, 0.5)';
    const tw = cw * 0.36;
    const th = cw * 0.075;
    rrPath(ctx, -tw / 2, top - th * 0.45, tw, th, th * 0.24);
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  makeFlake(initial) {
    return {
      x: rnd(-560, 560),
      y: initial ? rnd(-380, 470) : rnd(420, 520),
      z: rnd(-460, 430),
      r: rnd(0.7, 2.6),
      spd: rnd(16, 52),
      ph: rnd(0, TAU),
      sway: rnd(6, 22),
    };
  }

  /* ------------------------------------------------------------ 投影 */

  project(x, y, z) {
    const { yaw, pitch, zoom, fov } = this.cam;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const rx = x * cy - z * sy;
    const rz0 = x * sy + z * cy;
    const ry = y * cp - rz0 * sp;
    const rz = y * sp + rz0 * cp;
    const s = (fov / (fov + rz)) * zoom * this.fit;
    return {
      x: this.cx + rx * s,
      y: this.cy - ry * s,
      s,
      z: rz,
    };
  }

  /* ------------------------------------------------------------ 交互 */

  drag(dx, dy) {
    this.cam.yaw += dx * 0.0062;
    this.cam.pitch = clamp(this.cam.pitch + dy * 0.0032, -0.32, 0.42);
    this.vyaw = dx * 0.0009;
    this.vpitch = dy * 0.0005;
    this.lastInteract = this.t;
    this.dragging = true;
  }

  endDrag() {
    this.dragging = false;
    this.lastInteract = this.t;
  }

  zoomBy(f) {
    this.cam.zoomTarget = clamp(this.cam.zoomTarget * f, 0.62, 1.9);
    this.lastInteract = this.t;
  }

  burst(x, y, n = 30) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU);
      const sp = rnd(40, 300);
      this.bursts.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 1,
        decay: rnd(0.6, 1.5),
        size: rnd(1.2, 4.2),
        ci: Math.floor(Math.random() * 4),
        white: Math.random() < 0.3,
      });
    }
    if (this.bursts.length > 420) this.bursts.splice(0, this.bursts.length - 420);
    if (n > 8) {
      this.rings.push({ x, y, r: 4, life: 1 });
      if (this.rings.length > 8) this.rings.shift();
    }
  }

  setPalette(pal) {
    this.palette = pal;
  }

  setCounts(partial) {
    const before = this.counts;
    this.counts = { ...before, ...partial };
    if (partial.gifts !== undefined || partial.ornaments !== undefined) this.rebuildDecor();
    if (partial.particles !== undefined) this.buildParticles();
  }

  /* ------------------------------------------------------------ 模式形变 */

  /** 开始一次模式切换：树散成星光，或星光聚成树 */
  startMorph({ reduced = false } = {}) {
    const to = this.mode === 'float' ? 1 : 0;
    const from = this.floatT;
    if (Math.abs(to - from) < 0.002) {
      this.floatT = to;
      this.scatter = 0;
      this.morphActive = false;
      this.morph = null;
      this.morphParticles = null;
      this.updateModeAlphas();
      return;
    }
    this.morph = {
      from,
      to,
      dir: to > from ? 1 : -1,
      t: 0,
      /* 系统开启「减少动态效果」时仍保留动画，只是时长更短 */
      dur: reduced ? 1 : to > from ? 1.35 : 1.45,
    };
    this.morphActive = true;
    this.buildMorphParticles();
    this.updateModeAlphas();
  }

  /** 直接落到目标模式（首屏 / URL 参数用），不播放过渡 */
  snapMode() {
    this.floatT = this.mode === 'float' ? 1 : 0;
    this.morph = null;
    this.morphActive = false;
    this.morphParticles = null;
    this.scatter = 0;
    this.updateModeAlphas();
  }

  /** 树 / 星海各自的透明度曲线：散开时星海晚一点亮，聚拢时树晚一点亮 */
  updateModeAlphas() {
    const t = clamp(this.floatT, 0, 1);
    if (this.mode === 'float') {
      /* 散开：灯点先飞出去，树身随后快速淡去，星海逐渐亮起 */
      this.treeAlpha = 1 - smoothstep(0.06, 0.5, t);
      this.floatAlpha = smoothstep(0.12, 0.8, t);
    } else {
      /* 聚拢：星海先淡出，树随着光点落位逐渐显形 */
      this.treeAlpha = 1 - smoothstep(0.05, 0.56, t);
      this.floatAlpha = smoothstep(0.3, 0.93, t);
    }
  }

  /** 收集树上的光点，给每个光点安排一个向外飞散的目的地 */
  buildMorphParticles() {
    const list = [];
    const add = (x, y, z, r, ci, delay) => {
      const a = Math.atan2(z, x) + rnd(-0.55, 0.55);
      const dist = rnd(430, 880);
      list.push({
        ax: x,
        ay: y,
        az: z,
        bx: Math.cos(a) * dist,
        by: y * 0.42 + rnd(-190, 260),
        bz: Math.sin(a) * dist,
        r,
        ci,
        delay,
      });
    };

    const beadStride = Math.max(1, Math.floor(this.beads.length / 150));
    for (let i = 0; i < this.beads.length; i += beadStride) {
      const b = this.beads[i];
      add(b.x, b.y, b.z, b.r, b.ci, rnd(0, 0.16));
    }
    for (const o of this.ornaments) {
      add(o.x, o.y, o.z, o.size * 0.5, 4 + (o.ci % 2), rnd(0, 0.2));
    }
    const fairyStride = Math.max(1, Math.floor(this.fairy.length / 56));
    for (let i = 0; i < this.fairy.length; i += fairyStride) {
      const f = this.fairy[i];
      add(f.x, f.y, f.z, f.r, f.ci, rnd(0, 0.22));
    }
    /* 少量针叶碎屑，散开时带出一点树的体积 */
    const needles = this.needleGroups[3] || [];
    const nStride = Math.max(1, Math.floor(needles.length / 42));
    for (let i = 0; i < needles.length; i += nStride) {
      const n = needles[i];
      add(n.x, n.y, n.z, n.r * 0.85, 6, rnd(0.04, 0.26));
    }
    if (list.length > 340) list.length = 340;
    this.morphParticles = list;
  }

  /** 绘制形变中的光点、中心闪光与冲击环 */
  drawMorph(pal, bright) {
    if (!this.morphActive || !this.morph || !this.morphParticles) return;
    const ctx = this.ctx;
    const m = this.morph;
    const p = clamp(m.t / m.dur, 0, 1);
    const dir = m.dir;
    const sprites = [
      this.glow(pal.garland[0]),
      this.glow(pal.garland[1]),
      this.glow(pal.garland[2]),
      this.glow(pal.garland[3]),
      this.glow(pal.orn[0]),
      this.glow(pal.orn[1] || pal.garland[1]),
      this.glow(pal.foliage[2]),
    ];

    const core = this.project(0, TREE.baseY + TREE.height * 0.46, 0);
    const flash = Math.sin(Math.PI * p);
    ctx.globalCompositeOperation = 'lighter';

    /* 中心闪光 */
    ctx.globalAlpha = 0.16 * flash;
    const flashSize = Math.max(this.w, this.h) * 0.7;
    ctx.drawImage(
      this.glow(pal.garland[0]),
      core.x - flashSize / 2,
      core.y - flashSize / 2,
      flashSize,
      flashSize
    );

    /* 冲击环：散开时向外推，聚拢时向内收 */
    const maxR = Math.max(this.w, this.h) * 0.62;
    const ringR = dir > 0 ? 40 + p * maxR : 40 + (1 - p) * maxR;
    ctx.globalAlpha = 0.34 * flash;
    ctx.strokeStyle = rgba(pal.star, 0.6);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(core.x, core.y, ringR, 0, TAU);
    ctx.stroke();

    const swirl = Math.sin(Math.PI * p) * 0.6 * dir;
    const cs = Math.cos(swirl);
    const sn = Math.sin(swirl);

    for (const pt of this.morphParticles) {
      const q = clamp((p - pt.delay) / Math.max(0.001, 1 - pt.delay), 0, 1);
      if (q <= 0.002 || q >= 0.999) continue;
      const e = easeOutCubic(q);
      let x;
      let y;
      let z;
      if (dir > 0) {
        x = pt.ax + (pt.bx - pt.ax) * e;
        y = pt.ay + (pt.by - pt.ay) * e;
        z = pt.az + (pt.bz - pt.az) * e;
      } else {
        x = pt.bx + (pt.ax - pt.bx) * e;
        y = pt.by + (pt.ay - pt.by) * e;
        z = pt.bz + (pt.az - pt.bz) * e;
      }
      const proj = this.project(x * cs - z * sn, y, x * sn + z * cs);
      if (proj.x < -60 || proj.x > this.w + 60 || proj.y < -60 || proj.y > this.h + 60) continue;

      const a = smoothstep(0, 0.06, q) * (1 - smoothstep(0.72, 1, q));
      if (a <= 0.01) continue;
      const sprite = sprites[pt.ci % sprites.length];
      const size = Math.max(2, pt.r * proj.s * 8 * (1 - 0.35 * e));
      ctx.globalAlpha = Math.min(0.95, a * bright);
      ctx.drawImage(sprite, proj.x - size / 2, proj.y - size / 2, size, size);

      /* 拖尾 */
      if (q > 0.1) {
        const e2 = easeOutCubic(Math.max(0, q - 0.11));
        let x2;
        let y2;
        let z2;
        if (dir > 0) {
          x2 = pt.ax + (pt.bx - pt.ax) * e2;
          y2 = pt.ay + (pt.by - pt.ay) * e2;
          z2 = pt.az + (pt.bz - pt.az) * e2;
        } else {
          x2 = pt.bx + (pt.ax - pt.bx) * e2;
          y2 = pt.by + (pt.ay - pt.by) * e2;
          z2 = pt.bz + (pt.az - pt.bz) * e2;
        }
        const p2 = this.project(x2 * cs - z2 * sn, y2, x2 * sn + z2 * cs);
        const s2 = size * 0.62;
        ctx.globalAlpha = Math.min(0.5, a * 0.4 * bright);
        ctx.drawImage(sprite, p2.x - s2 / 2, p2.y - s2 / 2, s2, s2);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------ 更新 */

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt;

    /* 模式切换：树向四周散开 / 星光向中心聚拢 */
    const target = this.mode === 'float' ? 1 : 0;
    if (this.morphActive && this.morph) {
      const m = this.morph;
      m.t += dt;
      const p = clamp(m.t / m.dur, 0, 1);
      this.floatT = m.from + (m.to - m.from) * easeInOutCubic(p);
      this.scatter =
        m.dir > 0 ? smoothstep(0.02, 0.72, p) : 1 - smoothstep(0.28, 0.97, p);
      if (p >= 1) {
        this.floatT = m.to;
        this.scatter = 0;
        this.morphActive = false;
        this.morph = null;
        this.morphParticles = null;
      }
    } else if (this.floatT !== target) {
      this.floatT = target;
      this.scatter = 0;
    }
    this.updateModeAlphas();

    /* 回忆画框缓慢环绕树身 */
    if (this.memoriesOn && this.photoCards.length) {
      this.photoSpin += dt * (this.autoSpin ? 0.055 : 0.03);
    }

    const idle = this.t - this.lastInteract > 2.2 && !this.dragging;
    if (this.autoSpin && idle) this.cam.yaw += dt * (this.mode === 'float' ? 0.05 : 0.12);

    if (!this.dragging) {
      this.cam.yaw += this.vyaw * dt * 60;
      this.cam.pitch = clamp(this.cam.pitch + this.vpitch * dt * 60, -0.32, 0.42);
      this.vyaw *= Math.pow(0.02, dt);
      this.vpitch *= Math.pow(0.02, dt);
      if (Math.abs(this.vyaw) < 1e-5) this.vyaw = 0;
      if (Math.abs(this.vpitch) < 1e-5) this.vpitch = 0;
    }

    this.cam.zoom += (this.cam.zoomTarget - this.cam.zoom) * Math.min(1, dt * 7);
    this.reveal += (this.revealTarget - this.reveal) * Math.min(1, dt * 1.6);
    this.bright += (this.brightTarget - this.bright) * Math.min(1, dt * 1.8);

    /* 粒子漂浮 */
    for (const p of this.particles) {
      p.y += p.drift * dt;
      p.a += p.swirl * dt;
      if (p.y > 350) {
        p.y = -580;
        p.a = Math.random() * TAU;
        p.rad = 140 + Math.pow(Math.random(), 0.62) * 580;
      }
    }

    if (this.snowOn) {
      for (const f of this.snow) {
        f.y -= f.spd * dt;
        f.x += Math.sin(this.t * 0.6 + f.ph) * f.sway * dt;
        if (f.y < -400) {
          f.y = 500;
          f.x = rnd(-560, 560);
          f.z = rnd(-460, 430);
          f.r = rnd(0.7, 2.6);
        }
      }
    }

    for (const p of this.bursts) {
      p.life -= dt * p.decay * 0.55;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 42 * dt;
      p.vx *= Math.pow(0.35, dt);
      p.vy *= Math.pow(0.5, dt);
    }
    if (this.bursts.length) this.bursts = this.bursts.filter((p) => p.life > 0);

    for (const r of this.rings) {
      r.life -= dt * 1.1;
      r.r += dt * 240;
    }
    this.rings = this.rings.filter((r) => r.life > 0);

    if (this.sparkleOn) {
      this.nextShooting -= dt;
      if (this.nextShooting <= 0 && !this.shooting) {
        this.nextShooting = rnd(7, 16);
        const fromLeft = Math.random() < 0.5;
        this.shooting = {
          x: fromLeft ? rnd(0.05, 0.4) : rnd(0.6, 0.95),
          y: rnd(0.05, 0.35),
          vx: (fromLeft ? 1 : -1) * rnd(0.25, 0.45),
          vy: rnd(0.12, 0.22),
          life: 1,
        };
      }
      if (this.shooting) {
        const s = this.shooting;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt * 1.4;
        if (s.life <= 0) this.shooting = null;
      }
    }
  }

  /* ------------------------------------------------------------ 精灵缓存 */

  glow(color) {
    const key = `${color[0] >> 5},${color[1] >> 5},${color[2] >> 5}`;
    let c = this.spriteCache.get(key);
    if (c) return c;
    if (this.spriteCache.size > 500) this.spriteCache.clear();
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, rgba(lighten(color, 0.3), 1));
    grad.addColorStop(0.13, rgba(color, 0.95));
    grad.addColorStop(0.36, rgba(color, 0.34));
    grad.addColorStop(0.7, rgba(color, 0.07));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.spriteCache.set(key, c);
    return c;
  }

  /* ------------------------------------------------------------ 绘制 */

  draw() {
    const ctx = this.ctx;
    const pal = this.palette;
    if (!pal) return;
    const w = this.w;
    const h = this.h;
    const t = this.t;
    const treeA = this.treeAlpha;
    const bright = this.bright * treeA;
    const reveal = this.reveal;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    this.photoHits.length = 0;

    /* 背景 */
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, rgba(pal.bgTop));
    bg.addColorStop(0.55, rgba(mixColor(pal.bgTop, pal.bgBottom, 0.55)));
    bg.addColorStop(1, rgba(pal.bgBottom));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 星云 */
    ctx.globalCompositeOperation = 'lighter';
    this.radial(w * 0.16, h * 0.14, Math.max(w, h) * 0.62, pal.nebula[0], 0.17);
    this.radial(w * 0.88, h * 0.72, Math.max(w, h) * 0.68, pal.nebula[1], 0.15);
    this.radial(w * 0.5, h * 0.18, Math.max(w, h) * 0.45, pal.ground, 0.045);

    /* 极光光幕 */
    this.drawAurora(pal, this.bright);

    /* 星空 */
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.stars) {
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + s.ph));
      ctx.globalAlpha = tw * 0.75;
      ctx.fillStyle = s.warm ? rgba(lighten(pal.garland[0], 0.4)) : 'rgba(214, 230, 255, 1)';
      const x = s.x * w;
      const y = s.y * h;
      const r = s.r * (0.8 + tw * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }

    /* 流星 */
    if (this.shooting) {
      const s = this.shooting;
      const x = s.x * w;
      const y = s.y * h;
      const len = 190;
      const gx = x - s.vx * len;
      const gy = y - s.vy * len;
      const g = ctx.createLinearGradient(x, y, gx, gy);
      g.addColorStop(0, rgba(lighten(pal.star, 0.5), 0.85 * s.life));
      g.addColorStop(0.35, rgba(pal.star, 0.28 * s.life));
      g.addColorStop(1, rgba(pal.star, 0));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(gx, gy);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;

    /* 地面光晕 */
    if (treeA > 0.01) {
      this.drawReflection(pal, bright);
      this.drawGround(pal, bright);
      this.drawFloorDust(pal, bright, reveal);
    }

    /* 星尘（背景柔光） */
    this.drawBokeh(pal, this.bright * (0.78 + 0.22 * treeA));

    /* 雪（树后） */
    if (this.snowOn) this.drawSnow(pal, false, this.bright);

    if (treeA > 0.01) {
      /* 空气里漂浮的星尘 */
      this.drawDust(pal, this.bright * treeA);

      /* 绕到树后的回忆画框 */
      if (this.memoriesOn) this.drawPhotos(pal, this.bright, 'back');

      /* 树体体积（锥形暗部） */
      this.drawTreeBody(pal, bright);

      /* 树后的彩球 / 礼盒 / 丝带 */
      ctx.globalCompositeOperation = 'source-over';
      const oK = 1 + this.scatter * 2.9;
      const oVy = 1 + this.scatter * 0.95;
      const back = [];
      for (const o of this.ornaments) {
        const p = this.project(
          o.x * oK,
          TREE.baseY + (o.y - TREE.baseY) * oVy,
          o.z * oK
        );
        if (p.z < 0 && o.t <= reveal + 0.05) back.push({ p, kind: 0, o });
      }
      for (const g of this.gifts) {
        const p = this.project(g.x, g.y, g.z);
        if (p.z < 0) back.push({ p, kind: 1, o: g });
      }
      back.sort((a, b) => b.p.z - a.p.z);
      this.drawRibbon(pal, bright, reveal, false);
      for (const it of back) this.drawItem(ctx, it, pal, bright);

      /* 针叶 */
      this.drawNeedles(ctx, pal, reveal, bright);

      /* 树前的丝带 / 彩球 / 礼盒 */
      this.drawRibbon(pal, bright, reveal, true);
      ctx.globalCompositeOperation = 'source-over';
      const front = [];
      for (const o of this.ornaments) {
        const p = this.project(
          o.x * oK,
          TREE.baseY + (o.y - TREE.baseY) * oVy,
          o.z * oK
        );
        if (p.z >= 0 && o.t <= reveal + 0.05) front.push({ p, kind: 0, o });
      }
      for (const g of this.gifts) {
        const p = this.project(g.x, g.y, g.z);
        if (p.z >= 0) front.push({ p, kind: 1, o: g });
      }
      front.sort((a, b) => b.p.z - a.p.z);
      for (const it of front) this.drawItem(ctx, it, pal, bright);

      /* 灯串 + 顶星 */
      this.drawLights(ctx, pal, reveal, bright);
    }

    /* 星光漂浮 */
    if (this.floatAlpha > 0.01) this.drawFloat(pal, this.floatAlpha);

    /* 树前的回忆画框 / 漂浮模式下的回忆星环 */
    if (this.memoriesOn) {
      if (this.treeAlpha > 0.01) this.drawPhotos(pal, this.bright, 'front');
      if (this.floatAlpha > 0.01) this.drawPhotos(pal, this.bright, 'float');
    }

    /* 树散成星光 / 星光聚成树 的形变粒子 */
    this.drawMorph(pal, this.bright);

    /* 雪（树前） */
    if (this.snowOn) this.drawSnow(pal, true, this.bright);

    /* 点击星光 / 涟漪 */
    this.drawBursts(ctx, pal);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** 极光光幕：几条缓慢呼吸的垂直光带，给夜空更多层次 */
  drawAurora(pal, bright) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const t = this.t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + 0.3 * i) + Math.sin(t * 0.07 + i * 1.7) * w * 0.07;
      const bw = w * 0.34;
      const col = pal.nebula[i % pal.nebula.length];
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.92);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.26, rgba(col, 0.09 * bright));
      g.addColorStop(0.6, rgba(mixColor(col, pal.garland[0], 0.45), 0.06 * bright));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.5, 0);
      ctx.quadraticCurveTo(x - bw * 0.12, h * 0.5, x - bw * 0.58, h * 0.92);
      ctx.lineTo(x + bw * 0.58, h * 0.92);
      ctx.quadraticCurveTo(x + bw * 0.12, h * 0.5, x + bw * 0.5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** 地面倒影：树底一层被压扁、虚化的辉光，让树有落地感 */
  drawReflection(pal, bright) {
    const ctx = this.ctx;
    const base = this.project(0, TREE.baseY, 0);
    const tip = this.project(0, TREE.baseY - 190, 0);
    const r = TREE.radius * base.s * 0.9;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(12px)';
    const g = ctx.createLinearGradient(0, base.y, 0, tip.y);
    g.addColorStop(0, rgba(pal.foliage[1], 0.24 * bright));
    g.addColorStop(0.5, rgba(pal.foliage[1], 0.1 * bright));
    g.addColorStop(1, rgba(pal.foliage[1], 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(base.x - r, base.y);
    ctx.lineTo(base.x + r, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  radial(x, y, r, color, alpha) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.55, rgba(color, alpha * 0.35));
    g.addColorStop(1, rgba(color, 0));
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /* 锥形暗部：让树看起来有体积，而不是一团光点 */
  drawTreeBody(pal, bright) {
    const ctx = this.ctx;
    const base = this.project(0, TREE.baseY + 4, 0);
    const tip = this.project(0, TREE.topY - 4, 0);
    const r = TREE.radius * base.s;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'blur(6px)';
    ctx.beginPath();
    ctx.moveTo(base.x - r, base.y);
    ctx.quadraticCurveTo(base.x, base.y + r * 0.18, base.x + r, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, base.y, 0, tip.y);
    g.addColorStop(0, rgba(pal.foliage[0], 0.72 * bright));
    g.addColorStop(0.4, rgba(mixColor(pal.foliage[0], pal.foliage[1], 0.35), 0.5 * bright));
    g.addColorStop(0.78, rgba(pal.foliage[1], 0.24 * bright));
    g.addColorStop(1, rgba(pal.foliage[1], 0.04 * bright));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  drawGround(pal, bright) {
    const ctx = this.ctx;
    const p = this.project(0, TREE.baseY - 2, 0);
    const rx = 300 * p.s;
    const ry = rx * 0.27;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(p.x, p.y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, rgba(pal.ground, 0.36 * bright));
    g.addColorStop(0.4, rgba(pal.ground, 0.13 * bright));
    g.addColorStop(1, rgba(pal.ground, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawFloorDust(pal, bright, reveal) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    const sprites = [this.glow(pal.garland[0]), this.glow(pal.garland[2]), this.glow(pal.orn[1])];
    for (const d of this.floorDust) {
      const p = this.project(d.x, TREE.baseY + 3, d.z);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.t * d.sp + d.ph));
      const size = Math.max(2, d.size * p.s * 9);
      ctx.globalAlpha = 0.3 * tw * bright * reveal;
      ctx.drawImage(sprites[d.ci], p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  drawNeedles(ctx, pal, reveal, bright) {
    const f0 = pal.foliage[0];
    const f1 = pal.foliage[1];
    const f2 = pal.foliage[2];
    ctx.globalCompositeOperation = 'source-over';
    for (let b = 0; b < 4; b++) {
      const col = mixColor(mixColor(f0, f1, 0.5), f2, b / 3);
      for (let a = 0; a < 3; a++) {
        const group = this.needleGroups[b * 3 + a];
        if (!group.length) continue;
        ctx.fillStyle = rgba(col);
        ctx.globalAlpha = (0.36 + a * 0.16) * bright;
        ctx.beginPath();
        for (let i = 0; i < group.length; i++) {
          const n = group[i];
          if (n.t > reveal) continue;
          const p = this.project(n.x, n.y, n.z);
          const r = n.r * p.s;
          if (r < 0.35) continue;
          ctx.moveTo(p.x + r, p.y);
          ctx.arc(p.x, p.y, r, 0, TAU);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** 糖果丝带：红白相间的四边形带，背/前分两次绘制 */
  drawRibbon(pal, bright, reveal, front) {
    const ctx = this.ctx;
    const rib = this.ribbon;
    if (!rib || rib.length < 2) return;
    const pts = new Array(rib.length);
    for (let i = 0; i < rib.length; i++) {
      const r = rib[i];
      pts[i] = this.project(r.x, r.y, r.z);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let stripe = 0; stripe < 2; stripe++) {
      ctx.beginPath();
      let any = false;
      for (let i = 0; i < rib.length - 1; i++) {
        if (rib[i].stripe !== stripe) continue;
        if (rib[i].t > reveal) continue;
        const a = pts[i];
        const b = pts[i + 1];
        const inFront = (a.z + b.z) * 0.5 >= 0;
        if (front !== inFront) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.25) continue;
        const nx = -dy / len;
        const ny = dx / len;
        const hw = Math.max(0.8, rib[i].width * ((a.s + b.s) * 0.5) * 0.5);
        ctx.moveTo(a.x + nx * hw, a.y + ny * hw);
        ctx.lineTo(b.x + nx * hw, b.y + ny * hw);
        ctx.lineTo(b.x - nx * hw, b.y - ny * hw);
        ctx.lineTo(a.x - nx * hw, a.y - ny * hw);
        ctx.closePath();
        any = true;
      }
      if (!any) continue;
      ctx.globalAlpha = (front ? 0.92 : 0.66) * bright;
      ctx.fillStyle = stripe ? rgba(mixColor(pal.ribbon, pal.gift[0], 0.12)) : rgba(pal.gift[0]);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawLights(ctx, pal, reveal, bright) {
    ctx.globalCompositeOperation = 'lighter';
    const sc = this.scatter;
    const spread = 1 - sc * 0.92;

    /* 灯线（散开时逐渐淡出，避免拉出奇怪的网格） */
    ctx.lineCap = 'round';
    for (const pts of this.strands) {
      ctx.globalAlpha = 0.07 * bright * spread;
      ctx.strokeStyle = rgba(pal.garland[0]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < pts.length; i += 3) {
        const b = pts[i];
        if (b.t > reveal) continue;
        const p = this.project(b.x, b.y, b.z);
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
    }

    /* 灯珠：scatter 会把它们沿树身向外推开 */
    const sprites = pal.garland.map((c) => this.glow(c));
    const whiteSprite = this.glow([255, 248, 232]);
    const k = 1 + sc * 2.9;
    const vy = 1 + sc * 0.95;
    for (const b of this.beads) {
      if (b.t > reveal) continue;
      const p = this.project(b.x * k, TREE.baseY + (b.y - TREE.baseY) * vy, b.z * k);
      const tw = 0.55 + 0.45 * Math.sin(this.t * 2.1 + b.ph);
      const wave = 0.5 + 0.5 * Math.sin(this.t * 2.2 - b.t * 11 + b.ph * 0.15);
      const size = Math.max(3, b.r * p.s * 7.8);
      const alpha = (0.24 + 0.46 * tw) * bright * (0.76 + 0.34 * wave) * spread;
      ctx.globalAlpha = alpha;
      const sprite = sprites[b.ci];
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
      if (b.core) {
        const cs = size * 0.26;
        ctx.globalAlpha = alpha * 0.85;
        ctx.drawImage(whiteSprite, p.x - cs / 2, p.y - cs / 2, cs, cs);
      }
    }

    /* 散落的小彩灯 */
    for (const b of this.fairy) {
      if (b.t > reveal) continue;
      const p = this.project(b.x * k, TREE.baseY + (b.y - TREE.baseY) * vy, b.z * k);
      const tw = 0.5 + 0.5 * Math.sin(this.t * b.sp + b.ph);
      const size = Math.max(2.4, b.r * p.s * 6.4);
      ctx.globalAlpha = (0.2 + 0.4 * tw) * bright * spread;
      ctx.drawImage(sprites[b.ci], p.x - size / 2, p.y - size / 2, size, size);
    }

    /* 顶星 */
    const pop = clamp((reveal - 0.3) / 0.42, 0, 1);
    if (pop > 0) this.drawStar(ctx, pal, bright * (0.35 + 0.65 * pop), pop);

    ctx.globalAlpha = 1;
  }

  drawStar(ctx, pal, bright, pop) {
    const sc = this.scatter;
    const fade = 1 - sc * 0.9;
    if (fade <= 0.01) return;
    const p = this.project(0, TREE.topY + 34 + sc * 300, 0);
    const s = p.s;
    const R = 30 * s * (0.9 + 0.1 * Math.sin(this.t * 1.7)) * (0.6 + 0.4 * pop);
    const col = pal.star;

    /* 光晕 */
    const glowSize = R * 6.4;
    ctx.globalAlpha = 0.62 * bright * fade;
    ctx.drawImage(this.glow(col), p.x - glowSize / 2, p.y - glowSize / 2, glowSize, glowSize);
    ctx.globalAlpha = 0.3 * bright * fade;
    const inner = R * 2.6;
    ctx.drawImage(this.glow(lighten(col, 0.5)), p.x - inner / 2, p.y - inner / 2, inner, inner);

    /* 星芒 */
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(this.t * 0.12);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const len = R * (i % 2 === 0 ? 3.4 : 2.1);
      const g = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, rgba(col, 0.5 * bright * fade));
      g.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();

    /* 五角星 */
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(this.t * 0.08);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const rr = i % 2 === 0 ? R : R * 0.42;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    grad.addColorStop(0, rgba([255, 255, 255], 1));
    grad.addColorStop(0.45, rgba(lighten(col, 0.35), 1));
    grad.addColorStop(1, rgba(col, 0.95));
    ctx.globalAlpha = bright * fade;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  drawItem(ctx, it, pal, bright) {
    if (it.kind === 0) this.drawOrnament(ctx, it.p, it.o, pal, bright);
    else this.drawGift(ctx, it.o, pal, bright);
  }

  drawOrnament(ctx, p, o, pal, bright) {
    const r = o.size * p.s;
    if (r < 0.4) return;
    const col = pal.orn[o.ci];
    const fade = this.treeAlpha;

    ctx.globalCompositeOperation = 'lighter';
    const halo = r * 3.1;
    ctx.globalAlpha = 0.24 * bright;
    ctx.drawImage(this.glow(col), p.x - halo / 2, p.y - halo / 2, halo, halo);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(
      p.x - r * 0.36,
      p.y - r * 0.4,
      r * 0.06,
      p.x,
      p.y,
      r * 1.05
    );
    g.addColorStop(0, rgba(lighten(col, 0.92), fade));
    g.addColorStop(0.22, rgba(lighten(col, 0.38), fade));
    g.addColorStop(0.62, rgba(col, fade));
    g.addColorStop(1, rgba(darken(col, 0.55), fade));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.34, p.y - r * 0.42, Math.max(0.6, r * 0.16), 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawGift(ctx, gift, pal, bright) {
    const fade = this.treeAlpha;
    const cos = Math.cos(gift.rot);
    const sin = Math.sin(gift.rot);
    const hx = gift.w / 2;
    const hy = gift.h / 2;
    const hz = gift.d / 2;

    /* 地面投影 */
    const shadow = this.project(gift.x, TREE.baseY + 2, gift.z);
    const sr = gift.w * 0.95 * shadow.s;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.32 * fade;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, sr, sr * 0.26, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    const verts = GIFT_VERTS.map(([sx, sy, sz]) => {
      const lx = sx * hx;
      const lz = sz * hz;
      return this.project(gift.x + lx * cos - lz * sin, gift.y + sy * hy, gift.z + lx * sin + lz * cos);
    });

    const faces = [];
    for (const f of GIFT_FACES) {
      const nx = f.n[0] * cos - f.n[2] * sin;
      const nz = f.n[0] * sin + f.n[2] * cos;
      const ny = f.n[1];
      const shade = clamp(0.34 + 0.7 * Math.max(0, nx * LIGHT_DIR[0] + ny * LIGHT_DIR[1] + nz * LIGHT_DIR[2]), 0.18, 1);
      const pts = f.idx.map((i) => verts[i]);
      const z = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
      faces.push({ pts, shade, z, n: [nx, ny, nz] });
    }
    faces.sort((a, b) => b.z - a.z);

    const base = pal.gift[gift.ci];
    const ribbon = pal.ribbon;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    for (const f of faces) {
      ctx.beginPath();
      ctx.moveTo(f.pts[0].x, f.pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
      ctx.closePath();
      ctx.fillStyle = rgba(mixColor(darken(base, 0.5), lighten(base, 0.45), f.shade));
      ctx.fill();
    }

    /* 丝带 */
    ctx.globalAlpha = 0.62 * bright;
    ctx.strokeStyle = rgba(mixColor(ribbon, base, 0.3));
    ctx.lineCap = 'butt';
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    for (const f of faces) {
      const [a, b, c, d] = f.pts;
      const bands = [[mid(a, b), mid(d, c)]];
      if (f.n[1] > 0.5) bands.push([mid(b, c), mid(a, d)]);
      for (const [m1, m2] of bands) {
        const len = Math.hypot(m2.x - m1.x, m2.y - m1.y);
        if (len < 1) continue;
        ctx.lineWidth = Math.max(1.2, len * 0.07);
        ctx.beginPath();
        ctx.moveTo(m1.x, m1.y);
        ctx.lineTo(m2.x, m2.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawSnow(pal, front, bright) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'source-over';
    const col = pal.snow;
    for (const f of this.snow) {
      const p = this.project(f.x, f.y, f.z);
      if (front !== p.z >= 0) continue; // 前 / 后景分层绘制
      const r = clamp(f.r * p.s * 1.15, 0.4, 2.8);
      const near = clamp(1.15 - p.s * 0.22, 0.45, 1);
      const a = clamp(0.2 + r * 0.16, 0.16, 0.66) * near * bright;
      ctx.globalAlpha = a;
      ctx.fillStyle = rgba(col);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawBokeh(pal, bright) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bokeh) {
      const x = b.x + Math.sin(this.t * b.sp + b.ph) * 26;
      const y = b.y + Math.cos(this.t * b.sp * 0.8 + b.ph) * 18;
      const p = this.project(x, y, b.z);
      const r = Math.max(10, b.r * p.s);
      const tw = 0.35 + 0.35 * Math.sin(this.t * b.sp * 2 + b.ph);
      ctx.globalAlpha = tw * 0.06 * bright;
      const sprite = this.glow(pal.garland[b.ci % pal.garland.length]);
      ctx.drawImage(sprite, p.x - r / 2, p.y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }

  /** 树模式下空气中的星尘 */
  drawDust(pal, bright) {
    const ctx = this.ctx;
    if (!this.particles.length) return;
    ctx.globalCompositeOperation = 'lighter';
    const sprites = this.particleSprites(pal);
    const stride = this.particles.length > 2400 ? 3 : 2;
    for (let i = 0; i < this.particles.length; i += stride) {
      const pt = this.particles[i];
      const x = Math.cos(pt.a) * pt.rad;
      const z = Math.sin(pt.a) * pt.rad;
      const p = this.project(x, pt.y, z);
      if (p.x < -40 || p.x > this.w + 40 || p.y < -40 || p.y > this.h + 40) continue;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.t * pt.sp + pt.ph));
      const size = Math.max(2, pt.size * p.s * 8);
      ctx.globalAlpha = 0.22 * tw * bright;
      ctx.drawImage(sprites[pt.ci % sprites.length], p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  particleSprites(pal) {
    return [
      this.glow(pal.garland[0]),
      this.glow(pal.garland[2]),
      this.glow([255, 252, 245]),
      this.glow(pal.orn[1] || pal.garland[3]),
    ];
  }

  /** 星光漂浮模式：3D 星海 */
  drawFloat(pal, alpha) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    ctx.globalCompositeOperation = 'lighter';

    const sprites = this.particleSprites(pal);

    /* 中央光核 */
    const core = this.project(0, 0, 0);
    const coreSize = Math.max(w, h) * 0.92;
    ctx.globalAlpha = 0.09 * alpha;
    ctx.drawImage(
      this.glow(lighten(pal.garland[2], 0.3)),
      core.x - coreSize / 2,
      core.y - coreSize / 2,
      coreSize,
      coreSize
    );
    ctx.globalAlpha = 0.06 * alpha;
    ctx.drawImage(
      this.glow(lighten(pal.garland[0], 0.2)),
      core.x - coreSize * 0.64,
      core.y - coreSize * 0.64,
      coreSize * 1.28,
      coreSize * 1.28
    );

    /* 三道缓慢反向旋转的星环，托起星海中心 */
    for (let i = 0; i < 3; i++) {
      const rr = (0.2 + i * 0.15) * Math.min(w, h) * (0.92 + 0.08 * Math.sin(this.t * 0.4 + i));
      ctx.globalAlpha = 0.055 * alpha;
      ctx.strokeStyle = rgba(pal.garland[i % pal.garland.length]);
      ctx.lineWidth = 1.1;
      ctx.save();
      ctx.translate(core.x, core.y);
      ctx.rotate(this.t * (i % 2 ? 0.06 : -0.045) + i);
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * 0.52, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* 星座连线：相邻亮星之间以细线相连 */
    const nodes = [];
    const stride = Math.max(1, Math.floor(this.particles.length / 44));
    for (let i = 0; i < this.particles.length; i += stride) {
      const pt = this.particles[i];
      const x = Math.cos(pt.a) * pt.rad;
      const z = Math.sin(pt.a) * pt.rad;
      const y = pt.y + Math.sin(this.t * 0.55 + pt.ph) * 7;
      const p = this.project(x, y, z);
      if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;
      nodes.push(p);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(pal.garland[1], 0.085 * alpha);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy > 10500) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();

    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      const x = Math.cos(pt.a) * pt.rad;
      const z = Math.sin(pt.a) * pt.rad;
      const y = pt.y + Math.sin(this.t * 0.55 + pt.ph) * 7;
      const p = this.project(x, y, z);
      if (p.x < -50 || p.x > w + 50 || p.y < -50 || p.y > h + 50) continue;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(this.t * pt.sp + pt.ph));
      const close = clamp(p.s / this.fit, 0.4, 1.5);
      const size = Math.max(1.6, pt.size * p.s * 4.4);
      ctx.globalAlpha = Math.min(1, tw * 0.72 * alpha * close);
      ctx.drawImage(sprites[pt.ci % sprites.length], p.x - size / 2, p.y - size / 2, size, size);
    }

    ctx.globalAlpha = 1;
  }

  drawBursts(ctx, pal) {
    ctx.globalCompositeOperation = 'lighter';
    const sprites = pal.garland.map((c) => this.glow(c));
    const white = this.glow([255, 255, 255]);
    for (const p of this.bursts) {
      const size = Math.max(2, p.size * 9 * (0.4 + p.life));
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.drawImage(p.white ? white : sprites[p.ci], p.x - size / 2, p.y - size / 2, size, size);
    }
    for (const r of this.rings) {
      ctx.globalAlpha = clamp(r.life, 0, 1) * 0.35;
      ctx.strokeStyle = rgba(pal.star);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
