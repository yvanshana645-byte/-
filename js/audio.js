/**
 * audio.js — 用 WebAudio 实时合成的八音盒版《Jingle Bells》
 * 不依赖任何音频文件，点击进入后自动播放（用户手势已解锁音频）。
 */

const NOTES = {
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

/* 主旋律：时值单位 = 拍 */
const MELODY = [
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],

  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
  ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
];

/* 低音铺底：每 4 拍一个根音 */
const BASS = ['C4', 'C4', 'F3', 'C4', 'C4', 'F3', 'G3', 'C4'];
const BASS_FREQ = { C4: 130.81, F3: 174.61, G3: 196.0 };

export class Music {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.timer = null;
    this.loopStart = 0;
    this.score = [];
    this.bass = [];
    this.length = 0;
    this.beat = 60 / 108;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('WebAudio unavailable');
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    this.dry = ctx.createGain();
    this.dry.gain.value = 0.55;
    this.dry.connect(this.master);

    this.wet = ctx.createGain();
    this.wet.gain.value = 0.4;

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.32;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.34;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;

    this.wet.connect(delay);
    delay.connect(lp);
    lp.connect(feedback);
    feedback.connect(delay);
    lp.connect(this.master);

    this.buildScore();
  }

  buildScore() {
    let t = 0;
    for (const [name, beats] of MELODY) {
      const dur = beats * this.beat;
      if (name) this.score.push({ f: NOTES[name], t, d: dur });
      t += dur;
    }
    this.length = t;

    const bar = 4 * this.beat;
    this.bass = BASS.map((name, i) => ({
      f: BASS_FREQ[name],
      t: i * bar,
      d: bar * 0.9,
    }));
  }

  async start() {
    try {
      this.ensure();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch (err) {
      console.warn('[music]', err);
      return false;
    }
    if (this.playing) return true;
    this.playing = true;
    this.loopStart = this.ctx.currentTime + 0.25;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.master.gain.exponentialRampToValueAtTime(0.5, this.ctx.currentTime + 1.4);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 250);
    return true;
  }

  schedule() {
    if (!this.playing || !this.ctx) return;
    const horizon = this.ctx.currentTime + 0.6;
    let guard = 0;
    while (this.loopStart < horizon && guard++ < 4) {
      for (const ev of this.score) this.bell(ev.f, this.loopStart + ev.t, ev.d);
      for (const ev of this.bass) this.pad(ev.f, this.loopStart + ev.t, ev.d);
      this.loopStart += this.length + 1.2;
    }
  }

  bell(freq, when, dur) {
    const ctx = this.ctx;
    if (when < ctx.currentTime) return;
    const g = ctx.createGain();
    const end = when + Math.max(0.5, dur * 1.9);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.16, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = freq;

    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.004;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    const o3 = ctx.createOscillator();
    o3.type = 'triangle';
    o3.frequency.value = freq * 3.01;
    const g3 = ctx.createGain();
    g3.gain.value = 0.07;

    o1.connect(g);
    o2.connect(g2).connect(g);
    o3.connect(g3).connect(g);
    g.connect(this.dry);
    g.connect(this.wet);

    o1.start(when);
    o2.start(when);
    o3.start(when);
    o1.stop(end + 0.05);
    o2.stop(end + 0.05);
    o3.stop(end + 0.05);
  }

  pad(freq, when, dur) {
    const ctx = this.ctx;
    if (when < ctx.currentTime) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.055, when + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    o.connect(g);
    g.connect(this.dry);
    g.connect(this.wet);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  async stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    }
  }

  async toggle() {
    if (this.playing) {
      await this.stop();
      return false;
    }
    return this.start();
  }
}
