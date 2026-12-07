/* =====================================================================
   audio.js — tiny Web Audio synth (no sound files needed).
   ===================================================================== */
'use strict';

const Sfx = {
  ctx: null, master: null, noiseBuf: null, last: {},
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const sr = this.ctx.sampleRate, len = Math.floor(sr * 0.6);
      this.noiseBuf = this.ctx.createBuffer(1, len, sr);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.master.gain.value = Settings.data.volume;
  },
  _noise(now, dur, vol, type, f0, f1, q) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(f0, now);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    if (q) f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(now, Math.random() * 0.3);
    src.stop(now + dur + 0.02);
  },
  _tone(now, dur, vol, type, f0, f1, delay) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    const t = now + (delay || 0);
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(now);
    o.stop(t + dur + 0.02);
  },
  /** play(type, volume, worldPos?) — worldPos fades with distance from the camera */
  play(type, vol, pos) {
    if (!this.ctx || Settings.data.volume <= 0) return;
    let v = vol === undefined ? 1 : vol;
    if (pos && World.camera) {
      const d = pos.distanceTo(World.camera.position);
      v *= clamp(1 - d / 70, 0, 1) ** 1.6;
      if (v < 0.02) return;
    }
    const nowMs = performance.now();
    if (this.last[type] && nowMs - this.last[type] < 18) return; // de-dupe bursts
    this.last[type] = nowMs;
    const now = this.ctx.currentTime;
    try {
      switch (type) {
        case 'ak': this._noise(now, 0.11, 0.32 * v, 'bandpass', 1500, 500, 0.8); this._tone(now, 0.08, 0.25 * v, 'triangle', 180, 50); break;
        case 'mp': this._noise(now, 0.07, 0.22 * v, 'bandpass', 2200, 900, 0.9); this._tone(now, 0.05, 0.14 * v, 'square', 260, 90); break;
        case 'pistol': this._noise(now, 0.12, 0.3 * v, 'bandpass', 1900, 600, 0.8); this._tone(now, 0.09, 0.2 * v, 'triangle', 240, 60); break;
        case 'shotgun': this._noise(now, 0.3, 0.45 * v, 'lowpass', 2600, 300); this._tone(now, 0.18, 0.32 * v, 'sawtooth', 120, 35); break;
        case 'sniper': this._noise(now, 0.42, 0.42 * v, 'lowpass', 3200, 250); this._tone(now, 0.25, 0.3 * v, 'sawtooth', 160, 30); this._noise(now + 0.05, 0.5, 0.08 * v, 'bandpass', 600, 200, 2); break;
        case 'fist': this._noise(now, 0.12, 0.2 * v, 'bandpass', 900, 280, 1.2); break;
        case 'knife': this._noise(now, 0.16, 0.22 * v, 'highpass', 2400, 900); break;
        case 'punchHit': this._tone(now, 0.1, 0.35 * v, 'sine', 160, 45); this._noise(now, 0.05, 0.15 * v, 'lowpass', 1200); break;
        case 'slashHit': this._noise(now, 0.1, 0.25 * v, 'bandpass', 1800, 600, 2); this._tone(now, 0.08, 0.2 * v, 'sine', 300, 120); break;
        case 'hit': this._tone(now, 0.06, 0.22 * v, 'triangle', 980, 620); break;
        case 'headshot': this._tone(now, 0.07, 0.24 * v, 'triangle', 1480, 2100); this._tone(now, 0.05, 0.12 * v, 'sine', 2600, 2600, 0.03); break;
        case 'kill': this._tone(now, 0.12, 0.2 * v, 'square', 660, 660); this._tone(now, 0.18, 0.2 * v, 'square', 990, 990, 0.08); break;
        case 'magout': this._tone(now, 0.05, 0.1 * v, 'square', 420, 300); this._noise(now, 0.06, 0.08 * v, 'highpass', 3000); break;
        case 'magin': this._tone(now, 0.05, 0.12 * v, 'square', 620, 520); this._noise(now, 0.05, 0.1 * v, 'highpass', 3500); break;
        case 'rack': this._noise(now, 0.08, 0.14 * v, 'bandpass', 2500, 1200, 3); this._tone(now, 0.04, 0.1 * v, 'square', 820, 600, 0.05); break;
        case 'equip': this._noise(now, 0.1, 0.09 * v, 'bandpass', 1400, 700, 2); break;
        case 'empty': this._tone(now, 0.04, 0.12 * v, 'square', 1200, 900); break;
        case 'throw': this._noise(now, 0.2, 0.16 * v, 'bandpass', 600, 1500, 1.4); break;
        case 'pin': this._tone(now, 0.06, 0.1 * v, 'square', 1400, 1800); this._noise(now, 0.05, 0.08 * v, 'highpass', 4000); break;
        case 'tick': this._tone(now, 0.03, 0.09 * v, 'square', 1900, 1900); break;
        case 'bounce': this._tone(now, 0.05, 0.12 * v, 'triangle', 420, 300); break;
        case 'boom': this._noise(now, 0.9, 0.6 * v, 'lowpass', 1400, 80); this._tone(now, 0.6, 0.45 * v, 'sine', 90, 30); break;
        case 'flash': this._noise(now, 0.5, 0.5 * v, 'highpass', 1500); this._tone(now, 1.6, 0.12 * v, 'sine', 3400, 3300); break;
        case 'jump': this._noise(now, 0.12, 0.08 * v, 'bandpass', 500, 900, 1.2); break;
        case 'airjump': this._noise(now, 0.22, 0.24 * v, 'bandpass', 420, 1850, 1.6); this._tone(now, 0.15, 0.12 * v, 'sine', 260, 640); break;
        case 'slide': this._noise(now, 0.34, 0.15 * v, 'bandpass', 1100, 320, 1); break;
        case 'land': this._noise(now, 0.08, 0.1 * v, 'lowpass', 600); break;
        case 'hurt': this._tone(now, 0.12, 0.16 * v, 'sawtooth', 220, 120); break;
        case 'die': this._tone(now, 0.3, 0.22 * v, 'sawtooth', 340, 90); break;
        case 'click': this._tone(now, 0.03, 0.1 * v, 'square', 900, 900); break;
        case 'hover': this._tone(now, 0.02, 0.05 * v, 'sine', 1400, 1400); break;
        case 'chat': this._tone(now, 0.05, 0.06 * v, 'sine', 900, 1200); break;
        case 'pad': this._tone(now, 0.07, 0.1 * v, 'triangle', 600, 900); break;
        case 'count': this._tone(now, 0.09, 0.14 * v, 'square', 520, 520); break;
        case 'go': this._tone(now, 0.25, 0.16 * v, 'square', 880, 880); this._tone(now, 0.25, 0.1 * v, 'square', 1320, 1320, 0.05); break;
        case 'roundWin': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(now, 0.25, 0.14 * v, 'triangle', f, f, i * 0.09)); break;
        case 'roundLose': [392, 349.23, 311.13].forEach((f, i) => this._tone(now, 0.28, 0.14 * v, 'triangle', f, f, i * 0.11)); break;
        case 'step': this._noise(now, 0.05, 0.05 * v, 'lowpass', 500); break;
      }
    } catch (e) { /* audio context hiccup */ }
  }
};
