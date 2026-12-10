/**
 * app.js — 交互、展示模式、主题与自定义配色、回忆相册、音乐、倒计时与渲染循环
 */

import { Scene, DEFAULTS, COUNT_RANGE } from './scene.js?v=20261210b';
import { Music } from './audio.js?v=20261210b';
import { Album } from './album.js?v=20261210b';
import { THEMES, buildPalette, lerpPalette, applyOverrides, themeColors } from './themes.js';

const $ = (id) => document.getElementById(id);

const canvas = $('scene');
const cover = $('cover');
const enterBtn = $('enterBtn');
const brand = $('brand');
const masthead = $('masthead');
const panel = $('panel');
const panelBtn = $('panelBtn');
const panelClose = $('panelClose');
const shotBtn = $('shotBtn');
const swatchBox = $('swatches');
const musicBtn = $('musicBtn');
const countdownEl = $('countdown');
const toastEl = $('toast');
const hintEl = $('hint');
const ambienceChips = [...document.querySelectorAll('.chip[data-toggle]')];
const chipByKey = Object.fromEntries(ambienceChips.map((chip) => [chip.dataset.toggle, chip]));
const modePill = $('modePill');
const modeName = $('modeName');
const modeSwitch = $('modeSwitch');

const scene = new Scene(canvas);
const music = new Music();
const album = new Album({ notify: (msg) => toast(msg) });

/* 相册内容变化时，把照片交给 3D 场景，漂浮在圣诞树四周 */
album.onChange = (items) => scene.setPhotos(items);

const params = new URLSearchParams(location.search);
const nofx = params.get('nofx') === '1';
if (nofx) document.documentElement.classList.add('nofx');

const STORE_KEY = 'xmas-settings-v1';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let entered = false;
let currentTheme = 0;
let palFrom = buildPalette(THEMES[0]);
let palTo = palFrom;
let palette = palFrom;
let paletteT = 1;

/** 用户自定义颜色（空对象 = 完全跟随主题） */
let colors = {};
let settings = {
  theme: THEMES[0].id,
  mode: DEFAULTS.mode,
  particles: DEFAULTS.particles,
  gifts: DEFAULTS.gifts,
  ornaments: DEFAULTS.ornaments,
  colors: {},
  snow: true,
  spin: true,
  spark: true,
  memories: true,
};

/* ------------------------------------------------------------ 设置持久化 */

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.theme === 'string' && THEMES.some((t) => t.id === saved.theme)) {
      settings.theme = saved.theme;
    }
    if (saved.mode === 'tree' || saved.mode === 'float') settings.mode = saved.mode;
    settings.particles = clampInt(
      saved.particles,
      COUNT_RANGE.particles.min,
      COUNT_RANGE.particles.max,
      settings.particles
    );
    settings.gifts = clampInt(saved.gifts, COUNT_RANGE.gifts.min, COUNT_RANGE.gifts.max, settings.gifts);
    settings.ornaments = clampInt(
      saved.ornaments,
      COUNT_RANGE.ornaments.min,
      COUNT_RANGE.ornaments.max,
      settings.ornaments
    );
    if (saved.colors && typeof saved.colors === 'object') {
      const next = {};
      for (const key of ['primary', 'accent', 'giftA', 'giftB', 'ornament']) {
        const v = saved.colors[key];
        if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) next[key] = v;
      }
      settings.colors = next;
    }
    if (typeof saved.snow === 'boolean') settings.snow = saved.snow;
    if (typeof saved.spin === 'boolean') settings.spin = saved.spin;
    if (typeof saved.spark === 'boolean') settings.spark = saved.spark;
    if (typeof saved.memories === 'boolean') settings.memories = saved.memories;
  } catch (err) {
    console.warn('[settings] 读取失败', err);
  }
}

let saveTimer = 0;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(settings));
    } catch (err) {
      /* 隐私模式等场景忽略 */
    }
  }, 220);
}

/* ------------------------------------------------------------ 配色 */

function applyUI() {
  const theme = THEMES[currentTheme];
  const ui = colors.primary || theme.ui;
  document.documentElement.style.setProperty('--ui', ui);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.bgTop || '#060913');
}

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
  if (index === currentTheme && paletteT >= 1) return;
  currentTheme = index;
  const theme = THEMES[index];
  settings.theme = theme.id;

  // 切换主题 = 回到该主题的官方配色
  colors = {};
  settings.colors = {};
  syncColorInputs();
  applyUI();

  if (instant) {
    palette = buildPalette(theme);
    palFrom = palette;
    palTo = palette;
    paletteT = 1;
    scene.spriteCache.clear();
  } else {
    palFrom = palette;
    palTo = buildPalette(theme);
    paletteT = 0;
  }

  swatchButtons.forEach((b, i) => b.setAttribute('aria-checked', i === index ? 'true' : 'false'));
  saveSettings();
  if (!instant) {
    toast(`配色主题 · ${theme.name}`);
    if (entered) scene.burst(scene.cx, scene.cy + 40, 18);
  }
}

/* ------------------------------------------------------------ 自定义颜色 */

const colorInputs = {
  primary: $('colorPrimary'),
  accent: $('colorAccent'),
  giftA: $('colorGiftA'),
  giftB: $('colorGiftB'),
  ornament: $('colorOrnament'),
};

const colorBoxes = {
  primary: $('boxPrimary'),
  accent: $('boxAccent'),
  giftA: $('boxGiftA'),
  giftB: $('boxGiftB'),
  ornament: $('boxOrnament'),
};

function themeDefaults() {
  return themeColors(THEMES[currentTheme]);
}

function syncColorInputs() {
  const base = themeDefaults();
  for (const key of Object.keys(colorInputs)) {
    const value = colors[key] || base[key];
    colorInputs[key].value = value;
    if (colorBoxes[key]) colorBoxes[key].style.setProperty('--c', value);
  }
  applyUI();
}

for (const key of Object.keys(colorInputs)) {
  colorInputs[key].addEventListener('input', () => {
    colors[key] = colorInputs[key].value;
    settings.colors = { ...colors };
    if (colorBoxes[key]) colorBoxes[key].style.setProperty('--c', colors[key]);
    scene.spriteCache.clear();
    applyUI();
    saveSettings();
  });
  colorInputs[key].addEventListener('change', () => {
    const names = {
      primary: '主色',
      accent: '点缀色',
      giftA: '礼盒 A',
      giftB: '礼盒 B',
      ornament: '彩球',
    };
    toast(`${names[key]} 已更新`);
  });
}

/* ------------------------------------------------------------ 数量滑杆 */

const particleInput = $('particleCount');
const giftInput = $('giftCount');
const ornamentInput = $('ornamentCount');
const particleVal = $('particleVal');
const giftVal = $('giftVal');
const ornamentVal = $('ornamentVal');

function countLabel(n) {
  return String(Math.round(n));
}

function paintRange(input) {
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const value = Number(input.value);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--fill', `${pct.toFixed(2)}%`);
}

function applyCounts(next, persist = true) {
  const changes = {};
  for (const key of ['particles', 'gifts', 'ornaments']) {
    if (next[key] === undefined) continue;
    const value = clampInt(next[key], COUNT_RANGE[key].min, COUNT_RANGE[key].max, scene.counts[key]);
    changes[key] = value;
  }
  if (Object.keys(changes).length) scene.setCounts(changes);

  particleInput.value = String(scene.counts.particles);
  particleVal.textContent = countLabel(scene.counts.particles);
  giftInput.value = String(scene.counts.gifts);
  giftVal.textContent = countLabel(scene.counts.gifts);
  ornamentInput.value = String(scene.counts.ornaments);
  ornamentVal.textContent = countLabel(scene.counts.ornaments);
  paintRange(particleInput);
  paintRange(giftInput);
  paintRange(ornamentInput);

  if (persist) {
    settings.particles = scene.counts.particles;
    settings.gifts = scene.counts.gifts;
    settings.ornaments = scene.counts.ornaments;
    saveSettings();
  }
}

particleInput.addEventListener('input', () => applyCounts({ particles: Number(particleInput.value) }));
giftInput.addEventListener('input', () => applyCounts({ gifts: Number(giftInput.value) }));
ornamentInput.addEventListener('input', () => applyCounts({ ornaments: Number(ornamentInput.value) }));

/* ------------------------------------------------------------ 展示模式 */

function updateModeUI() {
  const float = scene.mode === 'float';
  modeName.textContent = float ? '星光漂浮' : '圣诞树';
  modePill.setAttribute('aria-label', `当前为${float ? '星光漂浮' : '圣诞树'}模式，点击切换`);
  modeSwitch.querySelectorAll('button').forEach((btn) => {
    btn.setAttribute('aria-checked', btn.dataset.mode === scene.mode ? 'true' : 'false');
  });
  document.body.classList.toggle('mode-float', float);
}

function setMode(mode, { silent = false, instant = false } = {}) {
  if (mode !== 'tree' && mode !== 'float') return;
  const changed = scene.mode !== mode;
  scene.mode = mode;
  if (instant) scene.snapMode();
  else if (changed) scene.startMorph({ reduced: reducedMotion });
  updateModeUI();
  settings.mode = mode;
  saveSettings();
  if (changed && !silent) {
    scene.lastInteract = scene.t;
    scene.burst(scene.w / 2, scene.h * 0.46, 26);
    toast(mode === 'float' ? '星光漂浮 · 让心愿慢慢升起' : '圣诞树 · 璀璨如初');
  }
}

modeSwitch.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});
modePill.addEventListener('click', () => {
  setMode(scene.mode === 'float' ? 'tree' : 'float');
});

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
  if (e.target.closest('.modal, .lightbox')) return;
  setPanel(false);
});

/* ------------------------------------------------------------ 氛围开关 */

const AMBIENCE_NAMES = { snow: '飘雪', spin: '自动旋转', spark: '星光特效', memories: '回忆漂浮' };

function applyToggles() {
  for (const [key, chip] of Object.entries(chipByKey)) {
    chip.setAttribute('aria-pressed', settings[key] ? 'true' : 'false');
  }
  scene.snowOn = settings.snow;
  scene.autoSpin = settings.spin;
  scene.sparkleOn = settings.spark;
  scene.memoriesOn = settings.memories !== false;
}

for (const chip of ambienceChips) {
  chip.addEventListener('click', () => {
    const key = chip.dataset.toggle;
    if (!(key in settings)) return;
    settings[key] = !settings[key];
    applyToggles();
    saveSettings();
    toast(`${AMBIENCE_NAMES[key]}已${settings[key] ? '开启' : '关闭'}`);
  });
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
  masthead.classList.add('visible');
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
  if (e.target.closest('.topbar, .panel, .modal')) return;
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
  const wasPlaying = music.playing;
  const playing = await music.toggle();
  musicBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  if (playing) toast('♫ 圣诞音乐已开启');
  else if (wasPlaying) toast('音乐已暂停');
  else toast('音乐加载失败，请稍后再试');
});

/* ------------------------------------------------------------ 保存此刻 */

function saveShot() {
  try {
    const now = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const name = `璀璨圣诞树-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(
      now.getHours()
    )}${p(now.getMinutes())}${p(now.getSeconds())}.png`;
    const url = scene.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('已保存此刻的画面');
  } catch (err) {
    console.warn('[shot]', err);
    toast('保存失败，长按画面截图试试');
  }
}

shotBtn.addEventListener('click', saveShot);

/* ------------------------------------------------------------ Toast */

let toastTimer = 0;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

/* ------------------------------------------------------------ 倒计时 */

function pad(n) {
  return String(n).padStart(2, '0');
}

const cdFields = {
  days: countdownEl.querySelector('[data-cd="days"]'),
  hours: countdownEl.querySelector('[data-cd="hours"]'),
  minutes: countdownEl.querySelector('[data-cd="minutes"]'),
  seconds: countdownEl.querySelector('[data-cd="seconds"]'),
};

let christmas = false;

function tickCountdown() {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0, 0);
  if (now >= target) target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0, 0);
  const diff = target - now;

  if (diff <= 0 && !christmas) {
    christmas = true;
    countdownEl.classList.add('is-christmas');
    countdownEl.innerHTML = '<span class="cd-now">圣诞快乐 · 今夜星光为你而亮</span>';
    return;
  }

  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  if (cdFields.days) {
    cdFields.days.textContent = pad(days);
    cdFields.hours.textContent = pad(hours);
    cdFields.minutes.textContent = pad(minutes);
    cdFields.seconds.textContent = pad(seconds);
  }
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

/* 按住 → 散开到星光；松开 → 收拢回原模式 */
const HOLD_MS = 190;
let holdTimer = 0;
let holdPreview = false;
let holdBaseMode = 'tree';
let holdHintShown = false;

function armHold() {
  clearTimeout(holdTimer);
  holdTimer = window.setTimeout(() => {
    holdTimer = 0;
    if (!entered || holdPreview || pointers.size !== 1 || moved > 14) return;
    holdPreview = true;
    holdBaseMode = scene.mode;
    scene.mode = scene.mode === 'float' ? 'tree' : 'float';
    scene.startMorph({ reduced: reducedMotion });
    updateModeUI();
    if (scene.sparkleOn) scene.burst(scene.w / 2, scene.h * 0.46, 22);
    if (!holdHintShown) {
      holdHintShown = true;
      toast(holdBaseMode === 'float' ? '按住聚拢 · 松开回到星光' : '星光绽放 · 松开收拢回圣诞树');
    }
  }, HOLD_MS);
}

function releaseHold() {
  if (holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = 0;
  }
  if (!holdPreview) return;
  holdPreview = false;
  scene.mode = holdBaseMode;
  scene.startMorph({ reduced: reducedMotion });
  updateModeUI();
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    dragging = false;
    releaseHold();
    return;
  }
  if (!entered) return;
  releaseHold();
  dragging = true;
  moved = 0;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.classList.add('dragging');
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
  armHold();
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
    if (holdTimer && moved > 14) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    scene.drag(dx, dy);
  }
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  const wasHold = holdPreview;
  releaseHold();
  if (!dragging) return;
  dragging = false;
  canvas.classList.remove('dragging');
  scene.endDrag();
  if (!wasHold && moved < 9 && entered) {
    /* 先判定是否点中了围绕圣诞树漂浮的照片画框 */
    const hit = scene.pickPhoto(e.clientX, e.clientY);
    if (hit) {
      if (hit.index >= 0 && album.items[hit.index]) {
        album.openLightbox(album.items[hit.index].id);
      } else {
        album.show();
      }
      return;
    }
    if (scene.sparkleOn) scene.burst(e.clientX, e.clientY, 34);
  }
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', (e) => {
  if (pointers.size === 1) endPointer(e);
});

/* 指针在画布外松开 / 窗口失焦时兜底收回 */
window.addEventListener('pointerup', releaseHold);
window.addEventListener('pointercancel', releaseHold);
window.addEventListener('blur', releaseHold);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseHold();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());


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
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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

/* ------------------------------------------------------------ 初始化 */

loadSettings();

const themeParam = params.get('theme');
let startTheme = THEMES.findIndex((t) => t.id === settings.theme);
if (startTheme < 0) startTheme = 0;
if (themeParam) {
  const idx = THEMES.findIndex((t) => t.id === themeParam || t.name === themeParam);
  if (idx >= 0) startTheme = idx;
}
currentTheme = startTheme;
settings.theme = THEMES[currentTheme].id;
colors = { ...settings.colors };

palette = buildPalette(THEMES[currentTheme]);
palFrom = palette;
palTo = palette;
paletteT = 1;
swatchButtons.forEach((b, i) => b.setAttribute('aria-checked', i === currentTheme ? 'true' : 'false'));

applyUI();
applyToggles();
syncColorInputs();

applyCounts(
  { particles: settings.particles, gifts: settings.gifts, ornaments: settings.ornaments },
  false
);

const modeParam = params.get('mode');
if (modeParam === 'tree' || modeParam === 'float') settings.mode = modeParam;
setMode(settings.mode, { instant: true, silent: true });

if (reducedMotion) {
  settings.spin = false;
  applyToggles();
}

album.init();

/* ------------------------------------------------------------ 主循环 */

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let last = performance.now();
let raf = 0;
let running = true;
let nofxFrames = 0;

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.06);
  last = now;

  if (paletteT < 1) {
    paletteT = Math.min(1, paletteT + dt / 0.9);
    palette = lerpPalette(palFrom, palTo, easeInOut(paletteT));
    if (paletteT >= 1) {
      palette = palTo;
      scene.spriteCache.clear();
    }
  }

  scene.setPalette(applyOverrides(palette, colors));
  scene.update(dt);
  scene.draw();

  /* 静态预览（?nofx=1）：画几帧后停下，方便截图与省电 */
  if (nofx) {
    nofxFrames += 1;
    if (nofxFrames >= 4) stopLoop();
  }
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

/* ------------------------------------------------------------ URL 参数 */

if (params.get('auto') === '1') {
  if (nofx) enter(false);
  else setTimeout(() => enter(false), 420);
}
if (params.get('panel') === '1') {
  setPanel(true);
}
if (params.get('album') === '1') {
  if (nofx) album.show();
  else setTimeout(() => album.show(), 260);
}
