/* =====================================================================
   physics.js — parts that aren't Anchored fall (their ask, 2026-12-21:
   "add Anchored which means you also have to add parts physics"). As in
   Roblox Studio, a part is Anchored unless that's ticked off (its
   properties' a: 0, studio.js). Wherever a map is played (the lobby, the
   range, a match, a Map Studio test: not while it's being edited) such a
   part falls, lands on what's under it (the map, the ground, another one
   that fell), slides to a stop, and is pushed along by whoever walks into
   it; everyone stands on it and is stopped by it as by any part (its
   collider is in World.query's). What's in it (a SurfaceGui, a prompt, a
   light) goes with it.
   Kept simple: it doesn't tip or spin (it keeps the turn it was given, its
   box round it for its collisions), and each game works it out for itself
   (online, not the server: two players can see one where it's been pushed
   in their own game). PHYS_MAX of them at most; the rest stay put.
   ===================================================================== */
'use strict';

const PHYS_MAX = 300;          // unanchored parts that move (the rest stay where they are)
const PHYS_SUB = 2;            // steps a frame
const PHYS_FRICTION = 5;       // how fast a sliding part stops on what it's on (a second's e-folds)
const PHYS_SLEEP = 0.6;        // seconds still before it stops being worked out (till something moves it)
const PHYS_PUSH = 7.5;         // how fast a player walking into a light part pushes it along

const _phq = [], _pv = new THREE.Vector3();

const Physics = {
  bodies: [],
  bySrc: new Map(),            // the part as the map has it -> its body (instances.js: what's in it goes with it)
  wakeT: 0,

  clear() {
    for (const b of this.bodies) if (b.grp.parent) { b.grp.parent.remove(b.grp); b.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    this.bodies = []; this.bySrc.clear();
    World.dyn = [];
  },
  /** World.setBoxes's: t (a part as prepParts makes it) made a body, its meshes in group */
  add(t, group) {
    const src = t.src || t;
    let ex = t[3] / 2, ey = t[4] / 2, ez = t[5] / 2;
    // (turned: the box round it)
    if (t.rm) {
      const m = t.rm;
      ex = Math.abs(m[0]) * t[3] / 2 + Math.abs(m[1]) * t[4] / 2 + Math.abs(m[2]) * t[5] / 2;
      ey = Math.abs(m[3]) * t[3] / 2 + Math.abs(m[4]) * t[4] / 2 + Math.abs(m[5]) * t[5] / 2;
      ez = Math.abs(m[6]) * t[3] / 2 + Math.abs(m[7]) * t[4] / 2 + Math.abs(m[8]) * t[5] / 2;
    }
    const grp = new THREE.Group();
    for (const m of World.meshesFor([t], false, true)) grp.add(m);
    group.add(grp);
    const solid = partSolid(t, t.pr || null);
    const b = { t, grp, start: new THREE.Vector3(t[0], t[1], t[2]), pos: new THREE.Vector3(t[0], t[1], t[2]), vel: new THREE.Vector3(), half: new THREE.Vector3(ex, ey, ez),
      mass: Math.max(0.05, 8 * ex * ey * ez), grounded: false, still: 0, sleep: false, col: null };
    if (solid) {
      b.col = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, s: 0, tag: 'dyn', thin: ex < 0.45 && ez < 0.45, ramp: null, body: b };
      World.dyn.push(b.col);
    }
    this.place(b);
    this.bodies.push(b);
    this.bySrc.set(src, b);
    return b;
  },
  bodyOf(src) { return this.bySrc.get(src) || null; },
  /** its meshes and collider where it is now */
  place(b) {
    b.grp.position.copy(b.pos).sub(b.start);
    const c = b.col;
    if (!c) return;
    c.minX = b.pos.x - b.half.x; c.maxX = b.pos.x + b.half.x;
    c.minY = b.pos.y - b.half.y; c.maxY = b.pos.y + b.half.y;
    c.minZ = b.pos.z - b.half.z; c.maxZ = b.pos.z + b.half.z;
  },
  /** what's solid round a body (its own collider left out) */
  near(b, pad) {
    const list = World.query(b.pos.x - b.half.x - pad, b.pos.z - b.half.z - pad, b.pos.x + b.half.x + pad, b.pos.z + b.half.z + pad, _phq);
    return list.filter(c => c !== b.col);
  },
  /** a collider's top over (x, z): its slope on a ramp, its box's top otherwise */
  top(c, x, z) { return c.ramp ? World.rampTop(c, x, z) : c.maxY; },
  update(dt) {
    if (!this.bodies.length || !(dt > 0)) return;
    dt = Math.min(dt, 1 / 20);
    // (a sleeping one with nothing under it any more wakes: what it stood on fell, or was taken away)
    this.wakeT -= dt;
    if (this.wakeT <= 0) { this.wakeT = 0.25; for (const b of this.bodies) if (b.sleep && !this.supported(b)) this.wake(b); }
    this.pushes();
    const h = dt / PHYS_SUB;
    for (let i = 0; i < PHYS_SUB; i++) for (const b of this.bodies) if (!b.sleep) this.step(b, h);
    for (const b of this.bodies) if (!b.sleep || b.moved) { b.moved = false; this.place(b); }
  },
  wake(b) { b.sleep = false; b.still = 0; },
  supported(b) {
    const bot = b.pos.y - b.half.y;
    if (bot <= 0.002) return true;
    for (const c of this.near(b, 0)) {
      if (c.maxX <= b.pos.x - b.half.x + 0.01 || c.minX >= b.pos.x + b.half.x - 0.01 || c.maxZ <= b.pos.z - b.half.z + 0.01 || c.minZ >= b.pos.z + b.half.z - 0.01) continue;
      if (Math.abs(this.top(c, b.pos.x, b.pos.z) - bot) < 0.06) return true;
    }
    return false;
  },
  step(b, h) {
    const p = b.pos, v = b.vel, H = b.half;
    v.y = Math.max(v.y + GRAVITY * h, -60);
    // Y: down onto what's under it (or the ground), up into what's over it
    const bot0 = p.y - H.y;
    p.y += v.y * h;
    b.grounded = false;
    if (p.y - H.y <= 0) { p.y = H.y; if (v.y < 0) v.y = 0; b.grounded = true; }
    const list = this.near(b, 0.05);
    for (const c of list) {
      if (c.maxX <= p.x - H.x + 0.01 || c.minX >= p.x + H.x - 0.01 || c.maxZ <= p.z - H.z + 0.01 || c.minZ >= p.z + H.z - 0.01) continue;
      const top = this.top(c, p.x, p.z);
      if (p.y + H.y <= c.minY || p.y - H.y >= top) continue;
      if (v.y <= 0 && bot0 >= top - 0.25) { p.y = top + H.y; v.y = 0; b.grounded = true; if (c.body && c.body.sleep === false) { /* (riding on a moving one) */ } }
      else if (v.y > 0 && p.y + H.y - v.y * h <= c.minY + 0.05) { p.y = c.minY - H.y; v.y = 0; }
    }
    // X, then Z: stopped by what's beside it (not what it stands on, not what's over it)
    for (const ax of ['x', 'z']) {
      if (Math.abs(v[ax]) < 1e-6) continue;
      p[ax] += v[ax] * h;
      for (const c of list) {
        if (c.maxX <= p.x - H.x || c.minX >= p.x + H.x || c.maxZ <= p.z - H.z || c.minZ >= p.z + H.z) continue;
        const top = this.top(c, p.x, p.z);
        if (top <= p.y - H.y + 0.06 || c.minY >= p.y + H.y - 0.02) continue;
        const lo = ax === 'x' ? c.minX : c.minZ, hi = ax === 'x' ? c.maxX : c.maxZ, hh = ax === 'x' ? H.x : H.z;
        if (v[ax] > 0) p[ax] = lo - hh - 0.0005; else p[ax] = hi + hh + 0.0005;
        // (another that fell: pushed on a little, as it was pushed)
        if (c.body) { c.body.vel[ax] += v[ax] * 0.5 / Math.max(1, c.body.mass / b.mass); this.wake(c.body); }
        v[ax] = 0;
      }
    }
    if (b.grounded) { const k = Math.exp(-PHYS_FRICTION * h); v.x *= k; v.z *= k; }
    b.moved = true;
    if (b.grounded && Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) < 0.05) { b.still += h; if (b.still > PHYS_SLEEP) { b.sleep = true; v.set(0, 0, 0); } }
    else b.still = 0;
  },
  /** whoever walks into one pushes it the way they're going (a light one nearly as fast as they walk, a big one hardly) */
  pushes() {
    for (const a of G.agents) {
      if (!a.alive || !a.wish) continue;
      const wl = Math.hypot(a.wish.x, a.wish.z);
      if (wl < 0.1) continue;
      for (const b of this.bodies) {
        if (!b.col) continue;
        const r = PLAYER_RADIUS + 0.08, H = b.half;
        if (a.pos.x + r < b.pos.x - H.x || a.pos.x - r > b.pos.x + H.x || a.pos.z + r < b.pos.z - H.z || a.pos.z - r > b.pos.z + H.z) continue;
        if (a.pos.y >= b.pos.y + H.y - 0.06 || a.pos.y + a.height <= b.pos.y - H.y) continue;      // (standing on it, under it)
        _pv.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z);
        if (_pv.lengthSq() < 1e-8) continue;
        _pv.normalize();
        const into = (a.wish.x * _pv.x + a.wish.z * _pv.z) / Math.max(1, wl);
        if (into <= 0.2) continue;
        const k = clamp(1.4 / (b.mass + 0.4), 0.05, 1), want = PHYS_PUSH * into * k;
        const along = b.vel.x * _pv.x + b.vel.z * _pv.z;
        if (along < want) { b.vel.x += _pv.x * (want - along); b.vel.z += _pv.z * (want - along); this.wake(b); }
      }
    }
  }
};
