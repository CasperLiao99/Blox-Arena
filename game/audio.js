/* =====================================================================
   audio.js — sound. The files in the Sounds folder (packed into
   game/sounds_data.js by tools/build_sounds.js) play where SOUND_TABLE
   says; everything else keeps its small Web Audio synth sound.
   ===================================================================== */
'use strict';

/* What plays for a sound name: a game event ('jump', 'equip', 'aimIn'), a weapon's shot (its
   def.sound) or a reload step ('<weapon id>:<marker>'; the markers come from the weapon's clips:
   magout, magin, rack, bolt, boltin, pump, shell). A value is:
     'Folder/File'       that file: its path in Sounds/ without the extension. A name also finds
                         a file that only starts with it (the sniper's "... (need to split ...)").
     {pick: [...]}       one of them at random, never the same one twice in a row
     {seq: [[x, s]...]}  each x, s seconds after the first
     null                nothing (that weapon makes no sound there)
   A '<weapon>:<marker>:reload' name plays instead during that weapon's reload, if listed.
   A name that isn't listed, or whose file isn't packed, plays its synth sound. */
const SOUND_TABLE = {
  ak: 'Assault Rifle/Assault Rifle Shoot',
  'ak:magout': 'Assault Rifle/Assault Rifle Mag Out',
  'ak:magin': 'Assault Rifle/Assault Rifle Mag In',
  'ak:rack': { seq: [['Assault Rifle/Assault Rifle Bolt Pull', 0], ['Assault Rifle/Assault Rifle Bolt Release', 0.16]] },
  g17: 'Handgun/Handgun Shoot',
  'g17:magout': 'Handgun/Handgun Mag Out',
  'g17:magin': 'Handgun/Handgun Mag In',
  // the slide: their Pull and Release (2026-12-10, in place of the one "Handgun Cock" file), each started so
  // its own click lands where the reload clip moves the slide: fully back 0.142 s after the "rack" marker,
  // snapping forward at 0.255 s (anim_build.py; the old file's clicks, sound_marks.json). Measured in
  // the files: the Pull's click 0.094 s in, the Release's 0.072 s in
  'g17:rack': { seq: [['Handgun/Handgun Slide Pull', 0.048], ['Handgun/Handgun Slide Release', 0.183]] },
  mp: 'Uzi/Uzi Shoot',
  'mp:magout': 'Uzi/Uzi Mag Out',
  'mp:magin': 'Uzi/Uzi Mag In',
  'mp:rack': null,
  // the sniper's bolt: their own Pull, Release and Down (2026-12-09) overlap as they laid them out in
  // their editor (measured off their screenshot at 60 fps): the Release 0.084 s after the Pull, the
  // Down 0.283 s, their "Bullet Drop" (top of Sounds/) 0.35 s. They all start from one marker at the
  // Pull, 0.549 s after the shot (anim_build.py SNIPER_PULL). A reload works the bolt too, but no
  // case comes out.
  sniper: 'Sniper/Sniper Shoot',
  'sniper:bolt': { seq: [['Sniper/Sniper Bolt Pull', 0], ['Sniper/Sniper Bolt Release', 0.084], ['Sniper/Sniper Bolt Down', 0.283], ['Bullet Drop', 0.35]] },
  'sniper:bolt:reload': { seq: [['Sniper/Sniper Bolt Pull', 0], ['Sniper/Sniper Bolt Release', 0.084], ['Sniper/Sniper Bolt Down', 0.283]] },
  'sniper:magout': 'Sniper/Sniper Mag Out',
  'sniper:magin': 'Sniper/Sniper Mag In',
  // shotgun: the pump after every shot and at the end of a reload, a shell for each one loaded
  shotgun: 'Shotgun/Shotgun Shoot',
  'shotgun:pump': 'Shotgun/Shotgun Pump',
  'shotgun:rack': 'Shotgun/Shotgun Pump',
  'shotgun:shell': 'Shotgun/Shotgun Single Reload',
  // revolver reload: the cylinder swings out, the rounds go in, it flicks shut
  revolver: 'Revolver/Revolver Shoot',
  'revolver:magout': 'Revolver/Revolver Cylinder Out',
  'revolver:magin': 'Revolver/Revolver Bullets In Cylinder',
  'revolver:rack': 'Revolver/Revolver Cylinder In',
  fist: { pick: ['Fists/Fists Punch 1', 'Fists/Fists Punch 2'] },
  knife: { pick: ['Knife/Knife Swing 1', 'Knife/Knife Swing 2'] },
  // the stab's swing (their file, renamed 2026-12-08: it is the swing, not the hit); a backstab
  // that lands plays the synth 'backstab' hit
  backstabSwing: 'Knife/Knife Backstab Swing',
  pin: 'Grenade/Grenade Pin Pull',
  boom: 'Grenade/Grenade Explode',
  flash: 'Flashbang/Flashbang Pop',
  ring: 'Flashbang/Flashbang Ring',
  throw: 'Throw',
  equip: 'Equip',
  aimIn: 'Enter Aim',
  aimOut: 'Exit Aim',
  stepL: 'Footstep Left',
  stepR: 'Footstep Right',
  jump: 'Jump',
  airjump: { pick: ['Double Jump', 'Double Jump(1)', 'Double Jump(2)'] },
  land: 'Land',
  slide: 'Slide',
  // your hit on someone: their "Hit", and "Critical Hit" for a headshot or a backstab
  hit: 'Hit',
  headshot: 'Critical Hit'
};

/* Their files' own levels differ a lot (measured: Land peaks 25 dB under a shot, the aim sounds
   18 dB under); these few are lifted so they can be heard at all. */
const SOUND_GAIN = { Land: 2, 'Enter Aim': 1.5, 'Exit Aim': 1.5, Equip: 1.3 };

const _sndR = new THREE.Vector3(), _sndD = new THREE.Vector3();

const Sfx = {
  ctx: null, master: null, noiseBuf: null, last: {}, kind: null,
  bufs: {}, names: [], alias: {}, lastPick: {}, ends: [], decoding: 0, failed: [], tag: null, cut: [],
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
      this.loadFiles();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.master.gain.value = Settings.data.volume;
  },

  // ------------------------------------------------------------------ files
  /** decode every packed sound file (base64 MP3s); until one is ready its synth plays */
  loadFiles() {
    const src = window.SOUND_FILES;
    if (!src) return;
    this.names = Object.keys(src).sort();
    for (const key of this.names) {
      let bytes;
      try {
        const s = atob(src[key]);
        bytes = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
      } catch (e) { this.failed.push(key); continue; }
      this.decoding++;
      this.ctx.decodeAudioData(bytes.buffer).then(b => { this.bufs[key] = b; }, () => { this.failed.push(key); })
        .then(() => { this.decoding--; });
    }
  },
  /** the decoded file for a table name: exact, else the first file whose name starts with it */
  buf(name) {
    if (this.bufs[name]) return this.bufs[name];
    let k = this.alias[name];
    if (k === undefined) {
      const low = name.toLowerCase();
      k = this.names.find(n => n.toLowerCase().startsWith(low)) || null;
      if (this.names.length) this.alias[name] = k;
    }
    return k ? this.bufs[k] || null : null;
  },
  /** play a decoded file now (+delay) */
  playBuf(b, v, pan, delay, rate) {
    // plenty playing already: skip this one (no synth either)
    const nowMs = performance.now();
    this.ends = this.ends.filter(t => t > nowMs);
    if (this.ends.length > 48) return true;
    this.ends.push(nowMs + ((delay || 0) + b.duration / (rate || 1)) * 1000);
    const c = this.ctx, src = c.createBufferSource();
    src.buffer = b;
    if (rate) src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = v;
    src.connect(g);
    let out = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(this.master);
    src.start(c.currentTime + (delay || 0));
    if (this.tag) {
      // started by playTag: kept until it ends, so stop(tag) can cut it off
      const s = { src, g, tag: this.tag };
      this.cut.push(s);
      src.onended = () => { const i = this.cut.indexOf(s); if (i >= 0) this.cut.splice(i, 1); };
    }
    if (this.onPlay) this.onPlay(b);
    return true;
  },
  /** play() a sound that stop(tag) can cut off later: a slide's sound once the slide ends, a
      weapon's reload / pump / bolt / equip once that weapon is put away (their call, 2026-12-08) */
  playTag(tag, type, vol, pos) {
    this.tag = tag;
    try { this.play(type, vol, pos); } finally { this.tag = null; }
  },
  /** cut off what was started with this tag, with a quick fade so it doesn't click (a piece
      still waiting for its turn in a {seq} never starts) */
  stop(tag) {
    if (!this.ctx || !this.cut.length) return;
    const t = this.ctx.currentTime;
    this.cut = this.cut.filter(s => {
      if (s.tag !== tag) return true;
      try {
        s.g.gain.cancelScheduledValues(t);
        s.g.gain.setValueAtTime(s.g.gain.value, t);
        s.g.gain.linearRampToValueAtTime(0.0001, t + 0.05);
        s.src.stop(t + 0.06);
      } catch (e) { /* already stopped */ }
      return false;
    });
  },
  /** play a SOUND_TABLE value; false when its file isn't there (the synth plays instead) */
  playSpec(s, v, pan, delay) {
    if (typeof s === 'string') {
      const b = this.buf(s);
      const gain = SOUND_GAIN[s.slice(s.lastIndexOf('/') + 1)] || 1;
      return !!b && this.playBuf(b, v * gain, pan, delay, s.startsWith('Footstep') ? 1 + (Math.random() - 0.5) * 0.08 : 0);
    }
    if (s.pick) {
      const opts = s.pick.filter(n => this.buf(n));
      if (!opts.length) return false;
      let n = pick(opts);
      if (opts.length > 1 && n === this.lastPick[s.pick[0]]) n = opts[(opts.indexOf(n) + 1) % opts.length];
      this.lastPick[s.pick[0]] = n;
      return this.playSpec(n, v, pan, delay);
    }
    if (s.seq) {
      let any = false;
      for (const [x, d] of s.seq) any = this.playSpec(x, v, pan, (delay || 0) + d) || any;
      return any;
    }
    return false;
  },

  /** play(name, volume, worldPos?) — a world position fades with distance and pans left/right (as
      heard from the camera; Sfx.ear: another one's, the Weapons menu's finisher stage) */
  play(type, vol, pos) {
    const S = Settings.data;
    if (!this.ctx || S.volume <= 0) return;
    // (Settings, Audio: a finisher's sounds go by Finisher Volume, someone else's not at all with Mute
    // Other Finishers; the rest by SFX Volume. Sfx.kind: what's playing now, FX.gib sets it)
    const kv = this.kind === 'fin' ? S.finVolume : this.kind === 'finOther' ? (S.finMuteOthers ? 0 : S.finVolume) : S.sfxVolume;
    let v = (vol === undefined ? 1 : vol) * (kv >= 0 ? kv : 1), pan = 0;
    if (v <= 0) return;
    const E = this.ear || World.camera;
    if (pos && E) {
      const cam = E.position, d = pos.distanceTo(cam);
      v *= clamp(1 - d / 70, 0, 1) ** 1.6;
      if (v < 0.02) return;
      if (d > 0.5) {
        _sndR.setFromMatrixColumn(E.matrixWorld, 0);
        pan = clamp(_sndR.dot(_sndD.copy(pos).sub(cam).divideScalar(d)), -1, 1) * 0.7;
      }
    }
    const nowMs = performance.now();
    if (this.last[type] && nowMs - this.last[type] < 18) return; // de-dupe bursts
    this.last[type] = nowMs;
    const spec = SOUND_TABLE[type];
    if (spec === null && this.names.length) return;
    try {
      if (spec && this.playSpec(spec, v, pan, 0)) return;
      this.synth(type.indexOf(':') > 0 ? type.split(':')[1] : type, v);
    } catch (e) { /* audio context hiccup */ }
  },

  /** a map's Sound playing (rbx_game.js): one of its own, changed as it goes. v: how loud (Settings' SFX Volume over it), rate: how fast,
      loop: over and over, at: from how many seconds in. { len: how long it is, loops: it goes round by itself, set(v, pan, rate, loop),
      stop() }; null: there's no sound here (the page hasn't been clicked yet) */
  voice(type, v, pan, rate, loop, at) {
    const c = this.ctx, S = Settings.data, kv = S.sfxVolume >= 0 ? S.sfxVolume : 1;
    if (!c) return null;
    let spec = SOUND_TABLE[type];
    if (spec && spec.pick) { const l = spec.pick.filter(n => this.buf(n)); spec = l.length ? pick(l) : undefined; }
    const b = typeof spec === 'string' ? this.buf(spec) : null;
    if (!b) {
      // (some files one after another, or a synth sound: as the game plays it, a time at a time)
      let len = 0.4;
      if (spec && spec.seq) { len = Math.max(...spec.seq.map(([x, d]) => { const q = this.buf(x); return d + (q ? q.duration : 0.1); })); if (v * kv > 0) this.playSpec(spec, v * kv, pan, 0); }
      else if (spec !== null && v * kv > 0) this.synth(type.indexOf(':') > 0 ? type.split(':')[1] : type, v * kv);
      return { len, loops: false, set() {}, stop() {} };
    }
    const gain = (SOUND_GAIN[spec.slice(spec.lastIndexOf('/') + 1)] || 1) * kv, src = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    let last = [v, pan, rate, loop];
    src.buffer = b; src.loop = !!loop; src.playbackRate.value = rate; g.gain.value = v * gain;
    src.connect(g);
    if (p) { p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master);
    src.start(c.currentTime, (at || 0) % b.duration);
    return {
      len: b.duration, loops: true,
      set(v2, pan2, rate2, loop2) {
        const t = c.currentTime;
        if (v2 !== last[0]) g.gain.setTargetAtTime(v2 * gain, t, 0.02);
        if (p && pan2 !== last[1]) p.pan.setTargetAtTime(pan2, t, 0.02);
        if (rate2 !== last[2]) src.playbackRate.value = rate2;
        if (loop2 !== last[3]) src.loop = !!loop2;
        last = [v2, pan2, rate2, loop2];
      },
      stop() { const t = c.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.012); src.stop(t + 0.06); } catch (e) { /* it's over already */ } }
    };
  },

  // ------------------------------------------------------------------ synth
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
  /** the Bow's charge up a step (ui.js updateCharge; their note, 2026-12-14: "a little tick sound and each time the
      pitch should be higher higher"): a short bright tick, higher at each step (A5, C#6, E6: going up a chord) */
  chargeTick(step) {
    const S = Settings.data;
    if (!this.ctx || S.volume <= 0) return;
    const v = S.sfxVolume >= 0 ? S.sfxVolume : 1, f = [880, 1109, 1319, 1568][clamp((step | 0) - 1, 0, 3)];
    if (v <= 0) return;
    try {
      const now = this.ctx.currentTime;
      this._tone(now, 0.085, 0.2 * v, 'triangle', f, f * 1.015);
      this._tone(now, 0.02, 0.05 * v, 'square', f * 2, f * 2);          // (its click)
    } catch (e) { /* audio context hiccup */ }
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
  synth(type, v) {
    const now = this.ctx.currentTime;
    switch (type) {
      case 'ak': this._noise(now, 0.11, 0.32 * v, 'bandpass', 1500, 500, 0.8); this._tone(now, 0.08, 0.25 * v, 'triangle', 180, 50); break;
      case 'mp': this._noise(now, 0.07, 0.22 * v, 'bandpass', 2200, 900, 0.9); this._tone(now, 0.05, 0.14 * v, 'square', 260, 90); break;
      case 'g17':
      case 'revolver':
      case 'pistol': this._noise(now, 0.12, 0.3 * v, 'bandpass', 1900, 600, 0.8); this._tone(now, 0.09, 0.2 * v, 'triangle', 240, 60); break;
      case 'shotgun': this._noise(now, 0.3, 0.45 * v, 'lowpass', 2600, 300); this._tone(now, 0.18, 0.32 * v, 'sawtooth', 120, 35); break;
      case 'sniper': this._noise(now, 0.42, 0.42 * v, 'lowpass', 3200, 250); this._tone(now, 0.25, 0.3 * v, 'sawtooth', 160, 30); this._noise(now + 0.05, 0.5, 0.08 * v, 'bandpass', 600, 200, 2); break;
      case 'fist': this._noise(now, 0.12, 0.2 * v, 'bandpass', 900, 280, 1.2); break;
      // (the RPG, the Bow, the Daggers: no files of theirs yet, so these. The RPG: a thump and the motor's
      // rising hiss; the Bow: the string's twang, and its creak as it's drawn; a dagger's whoosh; an arrow
      // or a dagger into a wall)
      case 'rpg': this._noise(now, 0.45, 0.42 * v, 'lowpass', 2200, 180); this._tone(now, 0.28, 0.32 * v, 'sawtooth', 105, 38); this._noise(now, 0.7, 0.16 * v, 'bandpass', 800, 2600, 0.7); break;
      case 'bow': this._tone(now, 0.14, 0.2 * v, 'triangle', 230, 105); this._noise(now, 0.09, 0.16 * v, 'bandpass', 1500, 500, 1.5); break;
      case 'bowDraw': this._noise(now, 0.5, 0.07 * v, 'bandpass', 480, 950, 5); this._tone(now, 0.45, 0.04 * v, 'sawtooth', 85, 125); break;
      case 'dagger': this._noise(now, 0.15, 0.2 * v, 'bandpass', 1100, 3300, 1.4); break;
      case 'thunk': this._tone(now, 0.06, 0.16 * v, 'square', 250, 130); this._noise(now, 0.05, 0.12 * v, 'lowpass', 900); break;
      case 'backstabSwing':
      case 'knife': this._noise(now, 0.16, 0.22 * v, 'highpass', 2400, 900); break;
      case 'punchHit': this._tone(now, 0.1, 0.35 * v, 'sine', 160, 45); this._noise(now, 0.05, 0.15 * v, 'lowpass', 1200); break;
      case 'backstab':
      case 'slashHit': this._noise(now, 0.1, 0.25 * v, 'bandpass', 1800, 600, 2); this._tone(now, 0.08, 0.2 * v, 'sine', 300, 120); break;
      case 'hit': this._tone(now, 0.06, 0.22 * v, 'triangle', 980, 620); break;
      case 'headshot': this._tone(now, 0.07, 0.24 * v, 'triangle', 1480, 2100); this._tone(now, 0.05, 0.12 * v, 'sine', 2600, 2600, 0.03); break;
      case 'kill': this._tone(now, 0.12, 0.2 * v, 'square', 660, 660); this._tone(now, 0.18, 0.2 * v, 'square', 990, 990, 0.08); break;
      case 'magout': this._tone(now, 0.05, 0.1 * v, 'square', 420, 300); this._noise(now, 0.06, 0.08 * v, 'highpass', 3000); break;
      case 'shell':
      case 'magin': this._tone(now, 0.05, 0.12 * v, 'square', 620, 520); this._noise(now, 0.05, 0.1 * v, 'highpass', 3500); break;
      case 'pump':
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
      case 'heal': [587.33, 739.99, 880, 1174.66].forEach((f, i) => this._tone(now, 0.2, 0.09 * v, 'sine', f, f * 1.01, i * 0.055)); this._noise(now, 0.3, 0.035 * v, 'highpass', 5200); break;
      case 'ammo': this._tone(now, 0.05, 0.12 * v, 'square', 720, 560); this._noise(now, 0.07, 0.1 * v, 'highpass', 3400); this._tone(now, 0.05, 0.11 * v, 'square', 940, 760, 0.09); this._tone(now, 0.06, 0.1 * v, 'square', 1180, 960, 0.17); break;
      case 'shield': this._tone(now, 0.5, 0.08 * v, 'sine', 330, 700); this._tone(now, 0.42, 0.05 * v, 'triangle', 990, 1400, 0.06); this._noise(now, 0.45, 0.03 * v, 'bandpass', 2400, 5200, 2); break;
      case 'immune': this._tone(now, 0.09, 0.12 * v, 'sine', 1760, 1560); this._tone(now, 0.14, 0.06 * v, 'triangle', 2640, 2480, 0.02); break;
      case 'whoosh': this._noise(now, 0.42, 0.12 * v, 'bandpass', 380, 1700, 1.2); break;
      case 'stepL':
      case 'stepR':
      case 'step': this._noise(now, 0.05, 0.05 * v, 'lowpass', 500); break;
    }
  }
};
