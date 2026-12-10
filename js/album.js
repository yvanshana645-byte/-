/**
 * album.js — 回忆相册
 * 照片压缩后存进 IndexedDB（只保存在本机浏览器），
 * 支持上传、网格展示、悬停删除、大图查看与前後切换。
 * 若浏览器禁用 IndexedDB，则退化为「本次会话内存相册」，功能不中断。
 */

const DB_NAME = 'xmas-album';
const DB_VERSION = 1;
const STORE = 'photos';
const MAX_PHOTOS = 8;
const MAX_SIDE = 720;
const ACCEPT = /^image\/(jpeg|png|webp)$/i;

const pad2 = (n) => String(n).padStart(2, '0');

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('indexedDB unavailable'));
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
    req.onblocked = () => reject(new Error('indexedDB blocked'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
  });
}

/** 读取图片为 ImageBitmap / HTMLImageElement */
async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file);
    } catch (_) {
      /* 退化到 <img> 解码 */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

/** 压缩到最长边 MAX_SIDE 的 JPEG，节省本地存储空间 */
async function shrink(file) {
  const source = await decode(file);
  const sw = source.width || source.naturalWidth;
  const sh = source.height || source.naturalHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080b14';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  if (source.close) source.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error('encode failed');
  return { blob, w, h };
}

const fmtDate = (ts) => {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
};

export class Album {
  constructor({ notify } = {}) {
    this.notify = typeof notify === 'function' ? notify : () => {};
    this.onChange = null;
    this.items = [];
    this.db = null;
    this.memory = [];
    this.memoryId = 0;
    this.open = false;
    this.lightboxIndex = -1;

    this.grid = document.getElementById('albumGrid');
    this.totalEl = document.getElementById('albumTotal');
    this.countEl = document.getElementById('albumCount');
    this.modal = document.getElementById('albumModal');
    this.input = document.getElementById('albumInput');
    this.closeBtn = document.getElementById('albumClose');
    this.lightbox = document.getElementById('lightbox');
    this.lightImg = document.getElementById('lightboxImg');
    this.lightCap = document.getElementById('lightboxCap');
    this.lightPrev = document.getElementById('lightboxPrev');
    this.lightNext = document.getElementById('lightboxNext');

    this.bind();
  }

  /* ------------------------------------------------------------ 事件 */

  bind() {
    document.getElementById('albumBtn').addEventListener('click', () => this.show());

    this.closeBtn.addEventListener('click', () => this.hide());
    this.modal.querySelectorAll('[data-close="album"]').forEach((el) => {
      el.addEventListener('click', () => this.hide());
    });

    this.input.addEventListener('change', () => {
      const files = this.input.files ? [...this.input.files] : [];
      this.input.value = '';
      if (files.length) this.addFiles(files);
    });

    this.grid.addEventListener('click', (event) => {
      const add = event.target.closest('[data-role="add"]');
      if (add) {
        this.input.click();
        return;
      }
      const del = event.target.closest('[data-role="delete"]');
      if (del) {
        event.stopPropagation();
        const id = Number(del.closest('.album-item').dataset.id);
        this.remove(id);
        return;
      }
      const tile = event.target.closest('.album-item');
      if (tile) this.openLightbox(Number(tile.dataset.id));
    });

    this.grid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tile = e.target.closest('.album-item');
      if (!tile) return;
      e.preventDefault();
      this.openLightbox(Number(tile.dataset.id));
    });

    this.grid.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.grid.classList.add('is-drag');
    });
    this.grid.addEventListener('dragleave', () => this.grid.classList.remove('is-drag'));
    this.grid.addEventListener('drop', (e) => {
      e.preventDefault();
      this.grid.classList.remove('is-drag');
      const files = e.dataTransfer ? [...e.dataTransfer.files] : [];
      if (files.length) this.addFiles(files);
    });

    this.lightbox.addEventListener('click', (e) => {
      if (e.target.closest('[data-close="lightbox"]')) this.closeLightbox();
    });
    this.lightPrev.addEventListener('click', () => this.stepLightbox(-1));
    this.lightNext.addEventListener('click', () => this.stepLightbox(1));

    document.addEventListener('keydown', (e) => {
      if (this.lightboxIndex >= 0) {
        if (e.key === 'Escape') this.closeLightbox();
        else if (e.key === 'ArrowLeft') this.stepLightbox(-1);
        else if (e.key === 'ArrowRight') this.stepLightbox(1);
        return;
      }
      if (this.open && e.key === 'Escape') this.hide();
    });
  }

  /* ------------------------------------------------------------ 存储 */

  async init() {
    try {
      this.db = await openDB();
      const records = await new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      this.items = records
        .map((r) => ({ ...r, url: URL.createObjectURL(r.blob) }))
        .sort((a, b) => a.id - b.id)
        .slice(0, MAX_PHOTOS);
    } catch (err) {
      console.warn('[album] 本地数据库不可用，使用临时相册', err);
      this.db = null;
    }
    this.render();
  }

  async put(blob, w, h) {
    const record = { blob, w, h, at: Date.now() };
    if (this.db) {
      try {
        const id = await new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE, 'readwrite');
          const req = tx.objectStore(STORE).add(record);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
          tx.onabort = () => reject(tx.error || new Error('aborted'));
        });
        return { ...record, id, url: URL.createObjectURL(blob) };
      } catch (err) {
        console.warn('[album] 写入失败，改为临时相册', err);
        this.db = null;
      }
    }
    const id = ++this.memoryId;
    const item = { ...record, id, url: URL.createObjectURL(blob) };
    this.memory.push(item);
    return item;
  }

  async remove(id) {
    const item = this.items.find((it) => it.id === id);
    if (!item) return;
    this.items = this.items.filter((it) => it.id !== id);
    URL.revokeObjectURL(item.url);
    if (this.lightboxIndex >= 0) this.closeLightbox();
    this.render();

    if (this.db) {
      try {
        const tx = this.db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(id);
        await txDone(tx);
      } catch (err) {
        console.warn('[album] 删除失败', err);
      }
    } else {
      this.memory = this.memory.filter((it) => it.id !== id);
    }
    this.notify('已删除这张回忆');
  }

  /* ------------------------------------------------------------ 上传 */

  async addFiles(files) {
    const images = [...files].filter((f) => ACCEPT.test(f.type));
    if (!images.length) {
      this.notify('仅支持 JPG / PNG / WEBP 图片');
      return;
    }
    const room = MAX_PHOTOS - this.items.length;
    if (room <= 0) {
      this.notify(`相册已满（${MAX_PHOTOS} 张），先删除一张吧`);
      return;
    }
    const list = images.slice(0, room);
    if (images.length > room) this.notify(`最多 ${MAX_PHOTOS} 张，多的先不放了`);
    else this.notify(`正在保存 ${list.length} 张回忆…`);

    let saved = 0;
    for (const file of list) {
      try {
        const { blob, w, h } = await shrink(file);
        const item = await this.put(blob, w, h);
        this.items.push(item);
        saved += 1;
        this.render();
      } catch (err) {
        console.warn('[album] 保存失败', file && file.name, err);
      }
    }
    this.render();
    if (saved) this.notify(saved === 1 ? '已收藏这张回忆' : `已收藏 ${saved} 张回忆`);
    else this.notify('图片读取失败，换一张试试');
  }

  /* ------------------------------------------------------------ 渲染 */

  /** 通知外部（3D 场景）相册内容有变化 */
  emit() {
    if (typeof this.onChange !== 'function') return;
    this.onChange(
      this.items.map((it) => ({ id: it.id, url: it.url, w: it.w, h: it.h, at: it.at }))
    );
  }

  addTile() {
    const full = this.items.length >= MAX_PHOTOS;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'album-add' + (full ? ' is-full' : '');
    el.dataset.role = 'add';
    el.disabled = full;
    el.innerHTML = `
      <span class="album-add-plus" aria-hidden="true"></span>
      <span class="album-add-text">${full ? '相册已满 8 张' : '添加照片'}</span>
      <span class="album-add-sub">${full ? '' : 'JPG · PNG · WEBP'}</span>
    `;
    el.setAttribute('aria-label', full ? '相册已满' : '添加照片');
    return el;
  }

  emptyState() {
    const el = document.createElement('div');
    el.className = 'album-empty';
    el.innerHTML = `
      <span class="album-empty-glow" aria-hidden="true"></span>
      <span class="album-empty-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
          <circle cx="12" cy="12" r="1.6" />
        </svg>
      </span>
      <h3>把这一刻，挂在树上</h3>
      <p>上传照片后，它们会变成小小的画框<br />漂浮在圣诞树的四周，陪你一起发光</p>
      <button class="album-empty-btn" type="button" data-role="add">
        <span class="album-add-plus" aria-hidden="true"></span>选择照片
      </button>
    `;
    return el;
  }

  render() {
    if (!this.grid) return;
    this.grid.innerHTML = '';
    const count = this.items.length;
    this.grid.classList.toggle('is-empty', count === 0);

    if (count === 0) {
      this.grid.appendChild(this.emptyState());
    }

    this.items.forEach((item, i) => {
      const tile = document.createElement('figure');
      tile.className = 'album-item';
      tile.dataset.id = String(item.id);
      tile.tabIndex = 0;
      tile.style.setProperty('--tilt', `${((i % 5) - 2) * 0.9}deg`);
      tile.setAttribute('role', 'button');
      tile.setAttribute('aria-label', `查看第 ${i + 1} 张回忆`);
      tile.innerHTML = `
        <span class="album-photo">
          <img src="${item.url}" alt="回忆照片 ${i + 1}" loading="lazy" decoding="async" />
          <span class="album-tag">CHRISTMAS ${pad2(i + 1)}</span>
        </span>
        <span class="album-cap">${fmtDate(item.at)}</span>
        <span class="album-tape" aria-hidden="true"></span>
        <button class="album-del" type="button" data-role="delete" aria-label="删除第 ${i + 1} 张回忆">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      `;
      this.grid.appendChild(tile);
    });

    if (count > 0) this.grid.appendChild(this.addTile());

    if (this.totalEl) this.totalEl.textContent = `${count} 张`;
    if (this.countEl) {
      this.countEl.textContent = String(count);
      this.countEl.classList.toggle('is-empty', count === 0);
    }
    this.emit();
  }

  /* ------------------------------------------------------------ 弹层 */

  show() {
    this.open = true;
    this.modal.classList.add('open');
    this.modal.setAttribute('aria-hidden', 'false');
    this.closeBtn.focus({ preventScroll: true });
  }

  hide() {
    this.open = false;
    this.modal.classList.remove('open');
    this.modal.setAttribute('aria-hidden', 'true');
    document.getElementById('albumBtn').focus({ preventScroll: true });
    this.closeLightbox();
  }

  openLightbox(id) {
    const index = this.items.findIndex((it) => it.id === id);
    if (index < 0) return;
    this.lightboxIndex = index;
    this.lightbox.classList.add('open');
    this.lightbox.setAttribute('aria-hidden', 'false');
    this.paintLightbox();
  }

  paintLightbox() {
    const item = this.items[this.lightboxIndex];
    if (!item) return;
    this.lightImg.src = item.url;
    this.lightImg.alt = `回忆照片 ${this.lightboxIndex + 1}`;
    this.lightCap.textContent = `CHRISTMAS ${pad2(this.lightboxIndex + 1)} · ${fmtDate(item.at)}`;
    const many = this.items.length > 1;
    this.lightPrev.classList.toggle('is-hidden', !many);
    this.lightNext.classList.toggle('is-hidden', !many);
  }

  stepLightbox(dir) {
    if (this.lightboxIndex < 0) return;
    const n = this.items.length;
    this.lightboxIndex = (this.lightboxIndex + dir + n) % n;
    this.paintLightbox();
  }

  closeLightbox() {
    if (this.lightboxIndex < 0) return;
    this.lightboxIndex = -1;
    this.lightbox.classList.remove('open');
    this.lightbox.setAttribute('aria-hidden', 'true');
    this.lightImg.removeAttribute('src');
  }
}
