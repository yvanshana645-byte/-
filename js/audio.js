/**
 * audio.js — 背景音乐（Ikson《Christmas》）
 * 与参考站点使用同一首曲子，文件已放进 assets/audio，循环播放并带淡入淡出。
 * 不依赖 WebAudio 合成，进入页面（用户手势）后自动播放，可随时开关。
 */

const TRACK_URL = new URL('../assets/audio/christmas-by-ikson.mp3', import.meta.url).href;
const TARGET_VOLUME = 0.55;
const FADE_IN = 1500;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Music {
  constructor() {
    this.audio = null;
    this.playing = false;
    this.fadeTimer = 0;
    this.failed = false;
  }

  ensure() {
    if (this.audio) return this.audio;
    const audio = new Audio();
    audio.src = TRACK_URL;
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0;
    audio.setAttribute('playsinline', '');
    audio.addEventListener('error', () => {
      this.failed = true;
      console.warn('[music] 音频加载失败', audio.error);
    });
    this.audio = audio;
    return audio;
  }

  fadeTo(target, duration) {
    const audio = this.audio;
    if (!audio) return;
    clearInterval(this.fadeTimer);
    const from = audio.volume;
    const start = performance.now();
    this.fadeTimer = setInterval(() => {
      const t = duration > 0 ? Math.min(1, (performance.now() - start) / duration) : 1;
      audio.volume = clamp01(from + (target - from) * t);
      if (t >= 1) clearInterval(this.fadeTimer);
    }, 40);
  }

  async start() {
    const audio = this.ensure();
    if (this.playing && !audio.paused) return true;

    // 先置位，避免上一轮的渐隐计时器在缓冲期间把音乐暂停
    this.playing = true;
    try {
      audio.volume = 0;
      await audio.play();
      this.fadeTo(TARGET_VOLUME, FADE_IN);
      return true;
    } catch (err) {
      this.playing = false;
      this.fadeTo(0, 200);
      console.warn('[music] 播放被浏览器拦截或失败', err);
      return false;
    }
  }

  stop() {
    if (!this.audio) return;
    this.playing = false;
    this.fadeTo(0, 500);
    const audio = this.audio;
    setTimeout(() => {
      if (!this.playing) audio.pause();
    }, 540);
  }

  async toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }
}
