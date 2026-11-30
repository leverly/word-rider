// 音频：AAA 级多层自适应 WebAudio 音乐 + 天气环境音 + 拟音音效 + Edge TTS 语音（自动闪避）
import { clamp } from '../core/utils.js';

/* ── 音效与总线引擎 ── */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this.duckGain = null;
    this.ambientBus = null;
    this.enabled = true;
    this.volume = 0.78;
    this.sfxVolume = 0.85;
    this.bgmVolume = 0.55;
    this._wheelGain = null;
    this._wheelFilter = null;
    this._weatherAmb = null;
    this._weatherId = 'day';
  }

  /** 必须在用户手势里调用 */
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // 轻柔主限幅器：防止多音层叠削波
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 14;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;
    comp.connect(this.ctx.destination);

    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(comp);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);

    // BGM 经由 duckGain，语音朗读时自动压低 -9dB
    this.duckGain = this.ctx.createGain();
    this.duckGain.gain.value = 1;
    this.duckGain.connect(this.master);

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmVolume;
    this.bgmBus.connect(this.duckGain);

    this.ambientBus = this.ctx.createGain();
    this.ambientBus.gain.value = 0.55;
    this.ambientBus.connect(this.duckGain);

    this._startWind();
    this._startEngine();
    this._startWeatherAmbient();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master && this.ctx && this.enabled) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setSfxVolume(v) {
    this.sfxVolume = clamp(v, 0, 1);
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.04);
    }
  }

  setBgmVolume(v) {
    this.bgmVolume = clamp(v, 0, 1);
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.05);
    }
  }

  /** 语音朗读时自动压低 BGM 与环境音 */
  setDuck(ducking) {
    if (!this.duckGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.duckGain.gain.setTargetAtTime(ducking ? 0.34 : 1.0, t, ducking ? 0.05 : 0.18);
  }

  /* ── 持续风声（随速度变） ── */
  _startWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.92 + white * 0.08;
      data[i] = last * 1.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 560;
    filter.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter).connect(gain).connect(this.ambientBus);
    src.start();

    this._wheelGain = gain;
    this._wheelFilter = filter;
  }

  setWind(level) {
    if (!this._wheelGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    const lv = this.enabled ? clamp(level, 0, 1) : 0;
    this._wheelGain.gain.setTargetAtTime(lv * 0.065, t, 0.14);
    this._wheelFilter.frequency.setTargetAtTime(440 + lv * 820, t, 0.2);
  }

  /* ── 天气环境音底（雨声细沙 / 雪风 / 夜风） ── */
  _startWeatherAmbient() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2 + w * 0.12) * 0.8;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1800;
    filt.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filt).connect(gain).connect(this.ambientBus);
    src.start();
    this._weatherAmb = { filt, gain };
    this.setWeatherAmbient(this._weatherId, false);
  }

  setWeatherAmbient(weatherId, active = true) {
    this._weatherId = weatherId || 'day';
    const w = this._weatherAmb;
    if (!w || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (!active || !this.enabled) {
      w.gain.gain.setTargetAtTime(0, t, 0.2);
      return;
    }
    if (weatherId === 'rain') {
      w.filt.type = 'bandpass';
      w.filt.frequency.setTargetAtTime(2400, t, 0.3);
      w.filt.Q.setTargetAtTime(0.45, t, 0.3);
      w.gain.gain.setTargetAtTime(0.055, t, 0.3);
    } else if (weatherId === 'snow') {
      w.filt.type = 'bandpass';
      w.filt.frequency.setTargetAtTime(780, t, 0.3);
      w.filt.Q.setTargetAtTime(1.2, t, 0.3);
      w.gain.gain.setTargetAtTime(0.032, t, 0.3);
    } else if (weatherId === 'night') {
      w.filt.type = 'lowpass';
      w.filt.frequency.setTargetAtTime(520, t, 0.3);
      w.gain.gain.setTargetAtTime(0.020, t, 0.3);
    } else {
      w.gain.gain.setTargetAtTime(0.008, t, 0.3);
    }
  }

  /* ── 柔和链条/胎噪引擎声（更轻快，不喧宾夺主） ── */
  _startEngine() {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.ambientBus);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    lp.Q.value = 0.9;
    lp.connect(out);

    const oscs = [];
    const specs = [
      { type: 'triangle', mul: 1, gain: 0.45 },
      { type: 'sine', mul: 0.5, gain: 0.35 },
      { type: 'sawtooth', mul: 2.01, gain: 0.08 },
    ];
    for (const sp of specs) {
      const o = ctx.createOscillator();
      o.type = sp.type;
      o.frequency.value = 46 * sp.mul;
      const g = ctx.createGain();
      g.gain.value = sp.gain;
      o.connect(g).connect(lp);
      o.start();
      oscs.push({ osc: o, mul: sp.mul });
    }
    this._engine = { out, lp, oscs };
  }

  setEngine(level, gear = 2, boosting = false) {
    const e = this._engine;
    if (!e || !this.ctx) return;
    const t = this.ctx.currentTime;
    const lv = this.enabled ? clamp(level, 0, 1) : 0;
    const base = 44 + gear * 7 + lv * 30 + (boosting ? 14 : 0);
    for (const { osc, mul } of e.oscs) {
      osc.frequency.setTargetAtTime(base * mul, t, 0.08);
    }
    e.lp.frequency.setTargetAtTime(420 + lv * 780 + (boosting ? 460 : 0), t, 0.1);
    e.out.gain.setTargetAtTime(this.enabled ? (0.032 + lv * 0.036 + (boosting ? 0.025 : 0)) : 0, t, 0.15);
  }

  silenceEngine() {
    const e = this._engine;
    if (!e || !this.ctx) return;
    e.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
  }

  /* ── 基础合成器 ── */
  tone({
    freq = 440, dur = 0.2, type = 'sine', gain = 0.22,
    attack = 0.005, decay = null, slideTo = null, delay = 0,
    bus = null,
  } = {}) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (decay || dur));

    osc.connect(g).connect(bus || this.sfxBus || this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.06);
  }

  noise({ dur = 0.2, gain = 0.18, freq = 1200, q = 1, type = 'bandpass', delay = 0, slideTo = null } = {}) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, slideTo), t0 + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfxBus || this.master);
    src.start(t0);
  }

  /* ── 商业级拟音 SFX ── */
  nitro() {
    this.tone({ freq: 190, dur: 0.48, type: 'sawtooth', gain: 0.13, slideTo: 920 });
    this.noise({ dur: 0.55, gain: 0.13, freq: 1200, slideTo: 3600, q: 0.75 });
    this.tone({ freq: 95, dur: 0.42, type: 'sine', gain: 0.17, slideTo: 180 });
  }

  correct(combo = 0) {
    // 五声音阶随连击升高，悦耳不刺耳
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51];
    const base = pentatonic[Math.min(combo, pentatonic.length - 1)];
    this.tone({ freq: base, dur: 0.11, type: 'triangle', gain: 0.20 });
    this.tone({ freq: base * 1.25, dur: 0.15, type: 'triangle', gain: 0.16, delay: 0.055 });
    this.tone({ freq: base * 1.5, dur: 0.24, type: 'sine', gain: 0.13, delay: 0.11 });
    if (combo >= 5) {
      this.tone({ freq: base * 2, dur: 0.28, type: 'sine', gain: 0.09, delay: 0.15 });
    }
  }

  wrong() {
    this.tone({ freq: 210, dur: 0.26, type: 'sawtooth', gain: 0.15, slideTo: 86 });
    this.tone({ freq: 155, dur: 0.24, type: 'triangle', gain: 0.14, slideTo: 74, delay: 0.05 });
    this.noise({ dur: 0.18, gain: 0.10, freq: 420, q: 0.8 });
  }

  laneChange() {
    this.noise({ dur: 0.11, gain: 0.065, freq: 1400, slideTo: 3200, q: 1.5 });
    this.tone({ freq: 480, dur: 0.055, type: 'sine', gain: 0.05, slideTo: 680 });
  }

  gearShift(up) {
    this.tone({ freq: up ? 440 : 340, dur: 0.08, type: 'triangle', gain: 0.10 });
    this.tone({ freq: up ? 660 : 240, dur: 0.10, type: 'triangle', gain: 0.09, delay: 0.045 });
  }

  powerup(kind = 'gain') {
    if (kind === 'shield') {
      this.tone({ freq: 330, dur: 0.36, type: 'sine', gain: 0.17, slideTo: 660 });
      this.tone({ freq: 495, dur: 0.32, type: 'triangle', gain: 0.11, delay: 0.06 });
    } else {
      [523.3, 659.3, 784.0, 1046.5].forEach((f, i) =>
        this.tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.15, delay: i * 0.055 }),
      );
    }
  }

  shieldBreak() {
    this.tone({ freq: 760, dur: 0.24, type: 'sine', gain: 0.16, slideTo: 220 });
    this.noise({ dur: 0.24, gain: 0.10, freq: 2200, slideTo: 600, q: 1.2 });
  }

  countdown(step) {
    if (step === 0) {
      // 清脆单车铃 + 发车和弦
      this.tone({ freq: 1568, dur: 0.38, type: 'sine', gain: 0.14 });
      this.tone({ freq: 2093, dur: 0.34, type: 'sine', gain: 0.09, delay: 0.02 });
      this.tone({ freq: 523.3, dur: 0.28, type: 'triangle', gain: 0.14 });
      this.tone({ freq: 784.0, dur: 0.32, type: 'triangle', gain: 0.12, delay: 0.05 });
    } else {
      this.tone({ freq: 523.3, dur: 0.13, type: 'triangle', gain: 0.15 });
    }
  }

  finish() {
    [523.3, 659.3, 784.0, 1046.5, 1318.5].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.45, type: 'triangle', gain: 0.15, delay: i * 0.11 }),
    );
  }

  starChime() {
    [1046.5, 1318.5, 1568.0, 2093.0].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.42, type: 'sine', gain: 0.11, delay: i * 0.06 }),
    );
  }

  coin() {
    this.tone({ freq: 987.8, dur: 0.08, type: 'sine', gain: 0.13 });
    this.tone({ freq: 1318.5, dur: 0.18, type: 'sine', gain: 0.13, delay: 0.065 });
  }

  unlock() {
    [523.3, 659.3, 784.0, 1046.5].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.32, type: 'triangle', gain: 0.15, delay: i * 0.07 }),
    );
  }

  levelUp() {
    [523.3, 659.3, 784.0, 987.8, 1046.5, 1318.5].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.38, type: 'triangle', gain: 0.15, delay: i * 0.08 }),
    );
  }

  click() {
    this.tone({ freq: 720, dur: 0.045, type: 'triangle', gain: 0.08 });
  }
}

/* ── 多层自适应程序化 BGM（阳光公路流行电音风格） ── */
const CHORDS = [
  { root: 174.61, notes: [261.63, 329.63, 392.00, 440.00] }, // Fmaj7
  { root: 196.00, notes: [293.66, 329.63, 392.00, 493.88] }, // G6
  { root: 164.81, notes: [246.94, 293.66, 329.63, 392.00] }, // Em7
  { root: 220.00, notes: [261.63, 329.63, 392.00, 440.00] }, // Am7
];
const ARP_PATTERN = [0, 2, 1, 3, 2, 3, 1, 2];

export class Bgm {
  constructor(sfx) {
    this.sfx = sfx;
    this.playing = false;
    this.step = 0;
    this.intensity = 0;    // 0..1 随档位
    this.combo = 0;        // 随连击叠层
    this.rush = false;     // 最后 10 秒
    this._next = 0;
    this._raf = 0;
    this.enabled = true;
  }

  start() {
    if (!this.sfx.ctx || this.playing) return;
    this.playing = true;
    this.step = 0;
    this._next = this.sfx.ctx.currentTime + 0.08;
    this._loop();
  }

  stop() {
    this.playing = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  setIntensity(v) { this.intensity = clamp(v, 0, 1); }
  setCombo(c) { this.combo = Math.max(0, c || 0); }
  setRush(v) { this.rush = !!v; }

  _loop() {
    if (!this.playing) return;
    const ctx = this.sfx.ctx;
    const ahead = 0.28;

    while (this._next < ctx.currentTime + ahead) {
      this._schedule(this._next, this.step);
      const bpm = 112 + this.intensity * 24 + (this.combo >= 10 ? 8 : 0) + (this.rush ? 14 : 0);
      const stepDur = (60 / bpm) / 2; // 8 分音符步进
      this._next += stepDur;
      this.step++;
    }
    this._raf = requestAnimationFrame(() => this._loop());
  }

  _schedule(t, step) {
    if (!this.enabled || !this.sfx.enabled) return;
    const ctx = this.sfx.ctx;
    const out = this.sfx.bgmBus || this.sfx.master;
    const bar = Math.floor(step / 8) % CHORDS.length;
    const inBar = step % 8;
    const chord = CHORDS[bar];

    // 1. 温暖电钢和弦垫（每小节第一拍 + 轻切分）
    if (inBar === 0 || (inBar === 5 && (this.intensity > 0.35 || this.combo >= 3))) {
      const dur = inBar === 0 ? 1.05 : 0.45;
      const amp = inBar === 0 ? 0.036 : 0.022;
      for (const f of chord.notes) {
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1100 + this.intensity * 700, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(filt).connect(g).connect(out);
        osc.start(t); osc.stop(t + dur + 0.05);
      }
    }

    // 2. 律动贝斯（低八度暖低音）
    if (inBar === 0 || inBar === 3 || inBar === 6 || (this.rush && inBar % 2 === 0)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const f = (inBar === 6 ? chord.root * 1.122 : chord.root) * 0.5;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g).connect(out);
      osc.start(t); osc.stop(t + 0.32);
    }

    // 3. 底鼓与轻军鼓（档位 >= 1 或连击 >= 2 渐入）
    const drumLevel = clamp(this.intensity * 1.1 + (this.combo >= 2 ? 0.35 : 0), 0, 1);
    if (drumLevel > 0.1) {
      if (inBar === 0 || inBar === 4 || (this.rush && inBar === 6)) {
        // Kick
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(132, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        g.gain.setValueAtTime(0.16 * drumLevel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(g).connect(out);
        osc.start(t); osc.stop(t + 0.16);
      }
      if (inBar === 2 || inBar === 6) {
        // 轻脆拍手/军鼓
        this._hat(ctx, out, t, 0.055, 1800, 0.032 * drumLevel);
      }
      if (inBar % 2 === 1) {
        // Hi-hat
        this._hat(ctx, out, t, 0.032, 7600, (0.014 + this.intensity * 0.016) * drumLevel);
      }
    }

    // 4. 明亮马林巴琶音层（连击 >= 3 或 高档位）
    if (this.combo >= 3 || this.intensity >= 0.5 || this.rush) {
      const idx = ARP_PATTERN[inBar];
      const f = chord.notes[idx % chord.notes.length] * 2;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = this.combo >= 10 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      const amp = this.combo >= 10 ? 0.055 : 0.036;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);
      osc.connect(g).connect(out);
      osc.start(t); osc.stop(t + 0.24);
    }
  }

  _hat(ctx, out, t, dur, freq, gainVal) {
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gainVal;
    src.connect(f).connect(g).connect(out);
    src.start(t);
  }
}

/* ── 语音播放（优先预生成 Edge TTS 文件，播放时自动压低 BGM） ── */
export class Voice {
  constructor(sfx = null) {
    this.sfx = sfx;
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.volume = 1;
    this.enabled = true;
    this._token = 0;
    this._playing = false;
    this._fallbackVoice = null;
    if ('speechSynthesis' in window) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        this._fallbackVoice =
          vs.find(v => /Aria|Google US English/i.test(v.name)) ||
          vs.find(v => v.lang === 'en-US') ||
          vs[0] || null;
      };
      pick();
      speechSynthesis.onvoiceschanged = pick;
    }
  }

  setVolume(v) {
    this.audio.volume = clamp(v, 0, 1);
  }

  stop() {
    this._token++;
    try { this.audio.pause(); } catch { /* ignore */ }
    this._playing = false;
    this.sfx?.setDuck(false);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  speak(url, text, { rate = 1.0 } = {}) {
    if (!this.enabled) return Promise.resolve();
    this.stop();
    const token = this._token;

    if (url) {
      return new Promise(resolve => {
        const a = this.audio;
        a.src = url;
        a.playbackRate = rate;
        this.sfx?.setDuck(true);
        const done = () => {
          a.onended = a.onerror = null;
          if (token === this._token) {
            this._playing = false;
            this.sfx?.setDuck(false);
          }
          resolve();
        };
        a.onended = done;
        a.onerror = () => { done(); this._speakFallback(text, rate, token).then(resolve); };
        const p = a.play();
        if (p && p.catch) p.catch(() => { done(); this._speakFallback(text, rate, token).then(resolve); });
        else this._playing = true;
      });
    }
    return this._speakFallback(text, rate, token);
  }

  _speakFallback(text, rate, token) {
    if (!text || !('speechSynthesis' in window)) return Promise.resolve();
    return new Promise(resolve => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = rate;
      if (this._fallbackVoice) u.voice = this._fallbackVoice;
      this.sfx?.setDuck(true);
      const finish = () => {
        if (token === this._token) this.sfx?.setDuck(false);
        resolve();
      };
      const guard = setTimeout(finish, Math.max(2500, text.length * 110));
      u.onend = () => { clearTimeout(guard); finish(); };
      u.onerror = () => { clearTimeout(guard); finish(); };
      speechSynthesis.speak(u);
    });
  }

  get playing() { return this._playing; }
}
