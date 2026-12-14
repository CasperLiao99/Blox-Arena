/* =====================================================================
   anim.js — clip sampler + layered animator for the Blender-made clips.
   Clips come from assets_data.js (sampled out of the .blend actions).
   Each clip only carries the joints it animates, so a clip doubles as a
   mask: an upper-body hold clip leaves the legs to the locomotion layer.
   ===================================================================== */
'use strict';

class AnimClip {
  constructor(name, d) {
    this.name = name;
    this.rig = d.rig;
    this.fps = d.fps;
    this.n = d.n;
    this.dur = Math.max(d.dur, 1e-4);
    this.loop = !!d.loop;
    this.tracks = [];
    for (const j in d.tracks) {
      const t = d.tracks[j];
      this.tracks.push({ joint: j, ji: -1, q: new Float32Array(t.q), p: t.p ? new Float32Array(t.p) : null });
    }
    this.vis = d.vis || {};
    this.visJoints = Object.keys(this.vis);
    this.events = (d.events || []).map(e => ({ t: e[0], name: e[1] }));
    this.resolved = null;
  }
  resolve(index) {
    if (this.resolved === index) return;
    for (const tr of this.tracks) tr.ji = index[tr.joint] !== undefined ? index[tr.joint] : -1;
    this.resolved = index;
  }
  visAt(joint, t) {
    const steps = this.vis[joint];
    if (!steps) return -1;
    let v = steps[0][1];
    for (let i = 0; i < steps.length; i++) {
      if (t + 1e-6 >= steps[i][0]) v = steps[i][1]; else break;
    }
    return v;
  }
}

const AnimLib = {
  clips: {},
  load(data) {
    for (const name in data.clips) this.clips[name] = new AnimClip(name, data.clips[name]);
  },
  get(name) { return this.clips[name] || null; }
};

const _sq = new Float32Array(4);
const _sp = new Float32Array(3);

class Animator {
  /** rig: {jointList: Object3D[], jointIndex: {name: i}, rest: Float32Array(J*3)} */
  constructor(rig) {
    this.rig = rig;
    this.J = rig.jointList.length;
    this.layers = [];
    this.fq = new Float32Array(this.J * 4);
    this.fp = new Float32Array(this.J * 3);
    this.lq = new Float32Array(this.J * 4);
    this.lp = new Float32Array(this.J * 3);
    this.lw = new Float32Array(this.J);
    this.onEvent = null; // (name, entry) => {}
    this.visState = {};
  }
  layer(name) {
    let L = this.layers.find(l => l.name === name);
    if (!L) { L = { name, weight: 1, entries: [] }; this.layers.push(L); }
    return L;
  }
  current(layerName) {
    const L = this.layer(layerName);
    for (let i = L.entries.length - 1; i >= 0; i--) if (L.entries[i].target > 0) return L.entries[i];
    return null;
  }
  /** Crossfade a clip in on a layer. opts: fade, speed, loop, restart, time, onEnd, tag */
  play(layerName, clipName, opts) {
    const o = opts || {};
    const clip = AnimLib.get(clipName);
    if (!clip) return null;
    clip.resolve(this.rig.jointIndex);
    const L = this.layer(layerName);
    const fade = o.fade !== undefined ? o.fade : 0.15;
    const rate = fade > 0 ? 1 / fade : 1e9;
    const cur = this.current(layerName);
    if (cur && cur.clip === clip && !o.restart) {
      if (o.speed !== undefined) cur.speed = o.speed;
      return cur;
    }
    for (const e of L.entries) { e.target = 0; e.fadeRate = rate; }
    const e = {
      clip, t: o.time || 0, w: fade > 0 ? 0 : 1, target: 1, fadeRate: rate,
      speed: o.speed !== undefined ? o.speed : 1, loop: o.loop !== undefined ? o.loop : clip.loop,
      onEnd: o.onEnd || null, ended: false, tag: o.tag || clipName
    };
    L.entries.push(e);
    if (L.entries.length > 6) L.entries.splice(0, L.entries.length - 6);
    return e;
  }
  stop(layerName, fade) {
    const L = this.layer(layerName);
    const rate = fade === 0 ? 1e9 : 1 / (fade || 0.15);
    for (const e of L.entries) { e.target = 0; e.fadeRate = rate; }
  }
  isPlaying(layerName, clipName) {
    const c = this.current(layerName);
    return !!c && c.clip.name === clipName && (!c.ended);
  }
  update(dt) {
    for (const L of this.layers) {
      for (let i = L.entries.length - 1; i >= 0; i--) {
        const e = L.entries[i];
        const c = e.clip;
        const t0 = e.t;
        e.t += dt * e.speed;
        if (c.events.length && e.target > 0 && this.onEvent) {
          if (e.loop) {
            const a = t0 % c.dur, b = a + (e.t - t0);
            for (const ev of c.events) {
              if ((ev.t > a && ev.t <= b) || (b > c.dur && ev.t <= b - c.dur)) this.onEvent(ev.name, e);
            }
          } else {
            for (const ev of c.events) if (ev.t > t0 && ev.t <= e.t) this.onEvent(ev.name, e);
            if (t0 === 0 && e.t > 0) for (const ev of c.events) if (ev.t === 0) this.onEvent(ev.name, e);
          }
        }
        if (!e.loop && e.t >= c.dur) {
          e.t = c.dur;
          // only the clip still playing gets its onEnd: a fire clip that is fading out under
          // a new reload must not run its "stop the layer" end and kill the reload
          if (!e.ended) { e.ended = true; if (e.onEnd && e.target > 0) e.onEnd(e); }
        }
        if (e.w < e.target) e.w = Math.min(e.target, e.w + dt * e.fadeRate);
        else if (e.w > e.target) e.w = Math.max(e.target, e.w - dt * e.fadeRate);
        if (e.w <= 0 && e.target <= 0) L.entries.splice(i, 1);
      }
    }
  }
  apply() {
    const J = this.J, fq = this.fq, fp = this.fp, lq = this.lq, lp = this.lp, lw = this.lw, rest = this.rig.rest;
    for (let j = 0; j < J; j++) {
      fq[j * 4] = 0; fq[j * 4 + 1] = 0; fq[j * 4 + 2] = 0; fq[j * 4 + 3] = 1;
      fp[j * 3] = rest[j * 3]; fp[j * 3 + 1] = rest[j * 3 + 1]; fp[j * 3 + 2] = rest[j * 3 + 2];
    }
    const vis = this.visState;
    const vdef = this.visDefault || {};
    for (const k in vis) vis[k] = vdef[k] !== undefined ? vdef[k] : 1;
    for (const L of this.layers) {
      if (!L.entries.length || L.weight <= 0) continue;
      lw.fill(0);
      let any = false, best = null, tot = 0;
      for (const e of L.entries) {
        if (e.w <= 0.0001) continue;
        any = true;
        tot += e.w;
        if (!best || e.w > best.w) best = e;
        const c = e.clip;
        let f = e.t * c.fps;
        const last = c.n - 1;
        if (e.loop) { f = f % last; if (f < 0) f += last; } else f = f < 0 ? 0 : (f > last ? last : f);
        const i0 = Math.floor(f), i1 = i0 + 1 > last ? last : i0 + 1, a = f - i0;
        for (let k = 0; k < c.tracks.length; k++) {
          const tr = c.tracks[k];
          const j = tr.ji;
          if (j < 0) continue;
          THREE.Quaternion.slerpFlat(_sq, 0, tr.q, i0 * 4, tr.q, i1 * 4, a);
          if (tr.p) {
            const p = tr.p;
            _sp[0] = p[i0 * 3] + (p[i1 * 3] - p[i0 * 3]) * a;
            _sp[1] = p[i0 * 3 + 1] + (p[i1 * 3 + 1] - p[i0 * 3 + 1]) * a;
            _sp[2] = p[i0 * 3 + 2] + (p[i1 * 3 + 2] - p[i0 * 3 + 2]) * a;
          } else {
            _sp[0] = rest[j * 3]; _sp[1] = rest[j * 3 + 1]; _sp[2] = rest[j * 3 + 2];
          }
          const w0 = lw[j], w1 = w0 + e.w;
          if (w0 === 0) {
            lq[j * 4] = _sq[0]; lq[j * 4 + 1] = _sq[1]; lq[j * 4 + 2] = _sq[2]; lq[j * 4 + 3] = _sq[3];
            lp[j * 3] = _sp[0]; lp[j * 3 + 1] = _sp[1]; lp[j * 3 + 2] = _sp[2];
          } else {
            const s = e.w / w1;
            THREE.Quaternion.slerpFlat(lq, j * 4, lq, j * 4, _sq, 0, s);
            lp[j * 3] += (_sp[0] - lp[j * 3]) * s;
            lp[j * 3 + 1] += (_sp[1] - lp[j * 3 + 1]) * s;
            lp[j * 3 + 2] += (_sp[2] - lp[j * 3 + 2]) * s;
          }
          lw[j] = w1;
        }
      }
      if (!any) continue;
      // what it shows and hides: the clip that's most of the layer, once the layer's mostly on. Mid-crossfade
      // (one clip fading out as the next fades in) neither is over half, and the layer under it showed through
      // for a frame or two (the Daggers' pair flashed in hand as the throw's clip gave way to the reload's: their
      // bug, 2026-12-14). Fading out to nothing, it gives way at half, as before
      if (best && (best.w > 0.5 || tot > 0.5)) {
        const c = best.clip;
        for (const vj of c.visJoints) {
          const v = c.visAt(vj, best.t);
          if (v >= 0) vis[vj] = v;
        }
      }
      for (let j = 0; j < J; j++) {
        let w = lw[j];
        if (w <= 0) continue;
        w = (w > 1 ? 1 : w) * L.weight;
        if (w >= 0.999) {
          fq[j * 4] = lq[j * 4]; fq[j * 4 + 1] = lq[j * 4 + 1]; fq[j * 4 + 2] = lq[j * 4 + 2]; fq[j * 4 + 3] = lq[j * 4 + 3];
          fp[j * 3] = lp[j * 3]; fp[j * 3 + 1] = lp[j * 3 + 1]; fp[j * 3 + 2] = lp[j * 3 + 2];
        } else {
          THREE.Quaternion.slerpFlat(fq, j * 4, fq, j * 4, lq, j * 4, w);
          fp[j * 3] += (lp[j * 3] - fp[j * 3]) * w;
          fp[j * 3 + 1] += (lp[j * 3 + 1] - fp[j * 3 + 1]) * w;
          fp[j * 3 + 2] += (lp[j * 3 + 2] - fp[j * 3 + 2]) * w;
        }
      }
    }
    const list = this.rig.jointList;
    for (let j = 0; j < J; j++) {
      const o = list[j];
      o.quaternion.set(fq[j * 4], fq[j * 4 + 1], fq[j * 4 + 2], fq[j * 4 + 3]);
      o.position.set(fp[j * 3], fp[j * 3 + 1], fp[j * 3 + 2]);
    }
    for (const k in vis) {
      const o = this.rig.joints[k];
      if (o) o.visible = vis[k] > 0;
    }
  }
  /** joints that clips may show/hide, with the state they fall back to: {VM_L_Item: 0, VM_Mag: 1} */
  trackVisibility(defaults) {
    this.visDefault = Object.assign(this.visDefault || {}, defaults);
    for (const n in defaults) this.visState[n] = defaults[n];
  }
}
