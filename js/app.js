/**
 * app.js — 交互、主题切换、音乐、倒计时与渲染循环
 */

import { Scene } from './scene.js';
import { Music } from './audio.js';
import { THEMES, buildPalette, lerpPalette } from './themes.js';

const $ = (id) => document.getElementById(id);

const canvas = $('scene');
const cover = $('cover');
const enterBtn = $('enterBtn');
const brand = $('brand');
const panel = $('panel');
const panelBtn = $('panelBtn');
const panelClose = $('panelClose');
const swatchBox = $('swatches');
const musicBtn = $('musicBtn');
const countdownEl = $('countdown');
const toastEl = $('toast');
const hintEl = $('hint');
const optSnow = $('optSnow');
const optSpin = $('optSpin');
const optSpark = $('optSpark');

const scene = new Scene(canvas);
const music = new Music();

const params = new URLSearchParams(location.search);
const nofx = params.get('nofx') === '1';
if (nofx) document.documentElement.classList.add('nofx');

let entered = false;
let currentTheme = 0;
let palette = buildPalette(THEMES[0]);
let fromPalette = palette;
let toPalette = palette;
let paletteT = 1;

/* ------------------------------------------------------------ 初始配色 */

function applyUI(theme) {
  document.documentElement.style.setProperty('--ui', theme.ui);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.bgTop || '#060913');
}

/* ------------------------------------------------------------ 色板按钮 */

const swatchButtons = THEMES.map((theme, index) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch';
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-checked', index === 0 ? 'true' : 'false');
  btn.dataset.index = String(index);
  btn.title = theme.name;
  btn.innerHTML = `
    <span class="swatch-dot" style="background:${theme.swatch}"></span>
    <span class="swatch-name">${theme.name}</span>
  `;
  btn.addEventListener('click', () => selectTheme(index));
  swatchBox.appendChild(btn);
  return btn;
});

function selectTheme(index, instant = false) {
  if (index === currentTheme) return;
  currentTheme = index;
  const theme = THEMES[index];
  if (instant) {
    palette = buildPalette(theme);
    fromPalette = palette;
    toPalette = palette;
    paletteT = 1;
    scene.setPalette(palette);
    scene.spriteCache.clear();
  } else {
    fromPalette = palette;
    toPalette = buildPalette(theme);
    paletteT = 0;
  }
  applyUI(theme);
  swatchButtons.forEach((b, i) => b.setAttribute('aria-checked', i === index ? 'true' : 'false'));
  if (!instant) toast(`灯光配色 · ${theme.name}`);
  if (entered && !instant) scene.burst(scene.cx, scene.cy + 40, 18);
}

/* ------------------------------------------------------------ 面板 */

function setPanel(open) {
  panel.classList.toggle('open', open);
  panel.setAttribute('aria-hidden', open ? 'false' : 'true');
  panelBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

panelBtn.addEventListener('click', () => setPanel(!panel.classList.contains('open')));
panelClose.addEventListener('click', () => {
  setPanel(false);
  panelBtn.focus();
});

document.addEventListener('pointerdown', (e) => {
  if (!panel.classList.contains('open')) return;
  if (panel.contains(e.target) || panelBtn.contains(e.target)) return;
  setPanel(false);
});

/* ------------------------------------------------------------ 开关 */

optSnow.addEventListener('change', () => {
  scene.snowOn = optSnow.checked;
});
optSpin.addEventListener('change', () => {
  scene.autoSpin = optSpin.checked;
});
optSpark.addEventListener('change', () => {
  scene.sparkleOn = optSpark.checked;
});

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduceMotion) {
  optSpin.checked = false;
  scene.autoSpin = false;
  scene.snowOn = optSnow.checked;
}

/* ------------------------------------------------------------ 进入 */

function enter(withMusic = true) {
  if (entered) return;
  entered = true;
  scene.revealTarget = 1;
  scene.brightTarget = 1;
  scene.lastInteract = scene.t;
  document.body.classList.add('entered');
  cover.classList.add('hidden');
  brand.classList.add('visible');
  setTimeout(() => hintEl.setAttribute('aria-hidden', 'false'), 1200);

  if (scene.sparkleOn && !nofx) {
    scene.burst(scene.cx, scene.cy, 46);
  }

  if (nofx) {
    scene.reveal = 1;
    scene.bright = 1;
    scene.update(0.016);
  }

  if (withMusic && !music.playing) {
    music.start().then((ok) => {
      if (ok) {
        musicBtn.setAttribute('aria-pressed', 'true');
        toast('♫ 圣诞音乐已开启');
      }
    });
  }
}

cover.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.topbar, .panel')) return;
  enter();
});
enterBtn.addEventListener('click', () => enter());

cover.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    enter();
  }
});

/* ------------------------------------------------------------ 音乐按钮 */

musicBtn.addEventListener('click', async () => {
  if (!entered) {
    enter();
    return;
  }
  const playing = await music.toggle();
  musicBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  toast(playing ? '♫ 圣诞音乐已开启' : '音乐已暂停');
});

/* ------------------------------------------------------------ Toast */

let toastTimer = 0;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

/* ------------------------------------------------------------ 倒计时 */

function pad(n) {
  return String(n).padStart(2, '0');
}

function tickCountdown() {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0);
  if (now >= target) target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0, 0);
  const diff = target - now;
  if (diff <= 0) {
    countdownEl.textContent = '圣诞快乐 · 今夜星光为你而亮';
    return;
  }
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  countdownEl.textContent = `距离圣诞还有 ${days} 天 ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

tickCountdown();
setInterval(tickCountdown, 1000);

/* ------------------------------------------------------------ 交互：旋转 / 缩放 / 星光 */

const pointers = new Map();
let dragging = false;
let lastX = 0;
let lastY = 0;
let moved = 0;
let pinchDist = 0;
let held = false;
let heldAt = 0;
let lastPointer = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    dragging = false;
    held = false;
    return;
  }
  if (!entered) return;
  dragging = true;
  held = true;
  heldAt = 0;
  moved = 0;
  lastX = e.clientX;
  lastY = e.clientY;
  lastPointer = { x: e.clientX, y: e.clientY };
  canvas.classList.add('dragging');
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
});

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) scene.zoomBy(d / pinchDist);
    pinchDist = d;
    return;
  }

  if (dragging) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    lastPointer = { x: e.clientX, y: e.clientY };
    scene.drag(dx, dy);
  }
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (!dragging) return;
  dragging = false;
  held = false;
  canvas.classList.remove('dragging');
  scene.endDrag();
  if (moved < 9 && entered && scene.sparkleOn) {
    scene.burst(e.clientX, e.clientY, 34);
  }
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', (e) => {
  if (pointers.size === 1) endPointer(e);
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    scene.zoomBy(e.deltaY > 0 ? 0.92 : 1.08);
  },
  { passive: false }
);

canvas.addEventListener('dblclick', (e) => {
  if (scene.sparkleOn) scene.burst(e.clientX, e.clientY, 60);
});

/* ------------------------------------------------------------ 键盘 */

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    setPanel(false);
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    musicBtn.click();
  }
});

/* ------------------------------------------------------------ 尺寸 */

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => scene.resize(), 120);
});

/* ------------------------------------------------------------ 分享链接 */

const themeParam = params.get('theme');
if (themeParam) {
  const idx = THEMES.findIndex((t) => t.id === themeParam || t.name === themeParam);
  if (idx >= 0) selectTheme(idx, true);
}
if (params.get('auto') === '1') {
  setTimeout(() => enter(false), 400);
}
if (params.get('panel') === '1') {
  setPanel(true);
}

/* ------------------------------------------------------------ 主循环 */

applyUI(THEMES[currentTheme]);
scene.setPalette(palette);

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let last = performance.now();
let raf = 0;
let running = true;

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.06);
  last = now;

  if (paletteT < 1) {
    paletteT = Math.min(1, paletteT + dt / 0.9);
    palette = lerpPalette(fromPalette, toPalette, easeInOut(paletteT));
    if (paletteT >= 1) {
      palette = toPalette;
      scene.spriteCache.clear();
    }
  }

  scene.setPalette(palette);
  scene.update(dt);

  if (held && entered && scene.sparkleOn && scene.t - heldAt > 0.055) {
    heldAt = scene.t;
    scene.burst(lastPointer.x, lastPointer.y, 2);
  }

  scene.draw();
}

function startLoop() {
  if (running) return;
  running = true;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function stopLoop() {
  running = false;
  cancelAnimationFrame(raf);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

raf = requestAnimationFrame(frame);
