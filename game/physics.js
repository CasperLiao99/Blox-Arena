/* =====================================================================
   physics.js — parts that aren't Anchored fall (their ask, 2026-12-21:
   "add Anchored which means you also have to add parts physics"). As in
   Roblox Studio, a part is Anchored unless that's ticked off (its
   properties' a: 0, studio.js). Wherever a map is played (the lobby, the
   range, a match, a Map Studio test: not while it's being edited) such a
   part falls, lands on what's under it, and is pushed by whoever walks
   into it; everyone stands on it and is stopped by it as by any part (its
   collider is in World.query's, turned as it's turned). What's in it (a
   SurfaceGui, a prompt, a light) goes with it.
   Since 2026-12-21's second round (their ask: "the parts physics is not
   realistic as roblox studio the ball should roll and the Block should
   fall at this position [half over a ledge] and should rotate and not
   just stiff orientation"): a rigid-body solver, as Roblox's is. A part
   turns, tips off an edge, rolls (a Ball), slides on Ice, topples when
   it's pushed high, stacks; someone standing on one is a weight on it.
   The solver is cannon-es (MIT), loaded from jsDelivr (as the GLTF
   loader is, index.html) the first time a map has such a part; till it
   has loaded (or if it can't be), the old simple one: straight down, no
   turning. Each game works it out for itself (online, not the server).
   The map's parts it can hit are made solids for it only as a falling
   part comes near them. PHYS_MAX of them at most; the rest stay put.
   ===================================================================== */
'use strict';

const PHYS_MAX = 300;          // unanchored parts that move (the rest stay where they are)
const PHYS_SUB = 2;            // (the simple one's) steps a frame
const PHYS_FRICTION = 5;       // (the simple one's) how fast a sliding part stops on what it's on (a second's e-folds)
const PHYS_SLEEP = 0.6;        // seconds still before it stops being worked out (till something moves it)
const PHYS_PUSH = 7.5;         // how fast a player walking into a light part pushes it along
const PHYS_LIB = 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js';
const PHYS_STEP = 1 / 120;     // the solver's step (a thin part falling fast doesn't go through a floor)
const PHYS_STEPS = 8;          // at most that many a frame
const PHYS_RIDER = 1.6;        // someone standing on one weighs as much as this many Roblox Blocks (4 x 1 x 2 studs: 1)
const PHYS_FRIC = { ice: 0.2, glacier: 0.25 };          // a part's own grip by its Material (the rest: PHYS_FRIC_DEF; two parts' multiply)
const PHYS_FRIC_DEF = 0.62;
const PHYS_BOUNCE = 0.35;      // each one's (two parts' multiply: a little bounce, as Roblox's Plastic)
const PHYS_PUSH_F = 160;       // the most a player pushes with (a force: friction holds back what's too heavy for it)
const PHYS_PUSH_T = 0.12;      // how soon a push brings what's pushed up to its speed (seconds)
const PHYS_PUSH_LEAN = 0.6;    // a push at most this much of what's pushed's weight (as someone leaning on a box: a block or a
                               // cube slides, it would tip only if pushed harder than its weight; one taller than it is deep,
                               // pushed high, still tips: a plank goes over with a sixth of its weight)

const _phq = [], _pv = new THREE.Vector3(), _phv = new THREE.Vector3(), _phw = new THREE.Vector3(), _phu = new THREE.Vector3();
const _phQ = new THREE.Quaternion(), _phQ2 = new THREE.Quaternion(), _phM = new THREE.Matrix4();

/** world.js's rotation (rows of a 3 x 3: partRot) as a quaternion */
function physQuat(m, out) {
  _phM.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  return out.setFromRotationMatrix(_phM);
}
/** a quaternion as world.js's rotation rows */
function physRm(q) {
  const e = _phM.makeRotationFromQuaternion(q).elements;
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
}
/** a convex solid's faces from its corners: each face's corners in order round its outward normal (as cannon-es wants) */
function physHull(V) {
  const faces = [], seen = new Set(), n = V.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const a = V[i], b = V[j], c = V[k];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-9) continue;
    nx /= L; ny /= L; nz /= L;
    let d = nx * a[0] + ny * a[1] + nz * a[2], pos = 0, neg = 0;
    const on = [];
    for (let m = 0; m < n; m++) { const s = nx * V[m][0] + ny * V[m][1] + nz * V[m][2] - d; if (s > 1e-7) pos++; else if (s < -1e-7) neg++; else on.push(m); }
    if (pos && neg) continue;
    if (pos) { nx = -nx; ny = -ny; nz = -nz; d = -d; }        // (outward: all the rest behind it)
    const key = on.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    let cx = 0, cy = 0, cz = 0;
    for (const m of on) { cx += V[m][0] / on.length; cy += V[m][1] / on.length; cz += V[m][2] / on.length; }
    const p0 = V[on[0]], ex = p0[0] - cx, ey = p0[1] - cy, ez = p0[2] - cz, eL = Math.hypot(ex, ey, ez) || 1;
    const u = [ex / eL, ey / eL, ez / eL], w = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]];
    const ang = m => { const p = V[m], qx = p[0] - cx, qy = p[1] - cy, qz = p[2] - cz; return Math.atan2(qx * w[0] + qy * w[1] + qz * w[2], qx * u[0] + qy * u[1] + qz * u[2]); };
    on.sort((x, y) => ang(x) - ang(y));
    faces.push(on);
  }
  return faces;
}

const Physics = {
  bodies: [],
  bySrc: new Map(),            // the part as the map has it -> its body (instances.js: what's in it goes with it)
  wakeT: 0,
  lib: null,                   // cannon-es, once it's loaded
  loading: false,
  failed: false,               // (it couldn't be: the simple one)
  world: null,
  made: new Map(),             // a map collider -> its solid in the solver (made as a falling part comes near it)
  mats: new Map(),

  clear() {
    for (const b of this.bodies) if (b.grp.parent) { b.grp.parent.remove(b.grp); b.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    this.bodies = []; this.bySrc.clear();
    this.world = null; this.made = new Map();
    World.dyn = [];
  },
  /** World.setBoxes's: t (a part as prepParts makes it) made a body, its meshes in group */
  add(t, group) {
    const src = t.src || t, m = t.rm || null;
    let ex = t[3] / 2, ey = t[4] / 2, ez = t[5] / 2;
    // (the box round it, as it's turned: the simple one's)
    if (m) {
      ex = Math.abs(m[0]) * t[3] / 2 + Math.abs(m[1]) * t[4] / 2 + Math.abs(m[2]) * t[5] / 2;
      ey = Math.abs(m[3]) * t[3] / 2 + Math.abs(m[4]) * t[4] / 2 + Math.abs(m[5]) * t[5] / 2;
      ez = Math.abs(m[6]) * t[3] / 2 + Math.abs(m[7]) * t[4] / 2 + Math.abs(m[8]) * t[5] / 2;
    }
    const grp = new THREE.Group();
    for (const ms of World.meshesFor([t], false, true)) grp.add(ms);
    group.add(grp);
    const solid = partSolid(t, t.pr || null);
    const q0 = m ? physQuat(m, new THREE.Quaternion()) : new THREE.Quaternion();
    const b = { t, grp, start: new THREE.Vector3(t[0], t[1], t[2]), pos: new THREE.Vector3(t[0], t[1], t[2]), vel: new THREE.Vector3(), half: new THREE.Vector3(ex, ey, ez),
      q0, quat: q0.clone(), mass: Math.max(0.05, this.volume(t)), grounded: false, still: 0, sleep: false, col: null, cb: null, qAt: null };
    if (solid) {
      b.col = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, s: 0, tag: 'dyn', thin: false, ramp: null, o: null, body: b };
      World.dyn.push(b.col);
    }
    this.place(b);
    this.bodies.push(b);
    this.bySrc.set(src, b);
    if (this.lib) this.makeBody(b);
    else this.load();
    return b;
  },
  bodyOf(src) { return this.bySrc.get(src) || null; },
  /** how much of a part there is (cubic units; a Roblox Block 4 x 1 x 2 studs is 1): its mass */
  volume(t) {
    const sx = t[3], sy = t[4], sz = t[5], sh = t.sh;
    if (sh === 'ball') { const R = Math.min(sx, sy, sz) / 2; return 4 / 3 * Math.PI * R * R * R; }
    if (sh === 'cyl') { const R = Math.min(sy, sz) / 2; return Math.PI * R * R * sx; }
    if (sh === 'cw') return sx * sy * sz / 3;
    return t[9] ? sx * sy * sz / 2 : sx * sy * sz;
  },
  /** the solver, loaded the first time it's wanted */
  load() {
    if (this.loading || this.failed) return;
    this.loading = true;
    import(PHYS_LIB).then(C => {
      this.lib = C;
      for (const b of this.bodies) if (!b.cb) this.makeBody(b);
    }).catch(e => { this.failed = true; console.warn('Physics: the solver did not load (the simple one instead)', e); });
  },
  makeWorld() {
    const C = this.lib, w = new C.World({ gravity: new C.Vec3(0, GRAVITY, 0) });
    w.broadphase = new C.SAPBroadphase(w);
    w.allowSleep = true;
    w.solver.iterations = 12;
    // (the pushes and the people standing on parts, as forces every step of the solver's: friction and the ground answer them
    // as they would a real push, so a box slides, a tall plank tips, a ball rolls. Forces are cleared after each step)
    w.addEventListener('postStep', () => this.applyPushes());
    // (friction as Roblox's and the real world's: what a part resting on others grips with is its weight times the two's
    // friction (Coulomb's), however many points it touches on. cannon-es gave every point that much, and as a step's push
    // (an impulse) where it's a force: some 60 times too much for a box on four corners, so a box never slid (a light push
    // didn't move it, a slide stopped dead, a harder one only tipped it; their report 2026-12-22, "the block shouldnt just
    // rotate"). Measured against the textbook (a box at 5 a second on Plastic stops in 0.91, Coulomb's 0.96; pushed with 20.4
    // it's at 7.30 after a second, Coulomb's 7.3). Shared among the points, each still where it is, so a box pushed off its
    // middle turns as a real one does. A part on others that don't move: its weight shared over all of them; on one that
    // moves: that pair's)
    const np = w.narrowphase, gc = np.getContacts.bind(np), ST = C.Body.STATIC;
    np.getContacts = (p1, p2, world, res, old, fr, pool) => {
      gc(p1, p2, world, res, old, fr, pool);
      if (!fr.length) return;
      const n = new Map(), key = f => (f.bj.type === ST ? f.bi.id : f.bi.type === ST ? f.bj.id : f.bi.id + ':' + f.bj.id);
      for (const f of fr) { const k = key(f); n.set(k, (n.get(k) || 0) + 1); }
      for (const f of fr) {
        const s = world.dt / Math.max(1, n.get(key(f)) / 2);          // (two friction directions a point)
        f.maxForce *= s; f.minForce *= s;
      }
    };
    w.defaultContactMaterial.friction = PHYS_FRIC_DEF * PHYS_FRIC_DEF;
    w.defaultContactMaterial.restitution = PHYS_BOUNCE * PHYS_BOUNCE;
    // (the ground under everything, as the simple one and the players have it: y 0)
    const g = new C.Body({ type: C.Body.STATIC, material: this.mat(PHYS_FRIC_DEF) });
    g.addShape(new C.Plane());
    g.collisionFilterGroup = 4;          // (the ground: group 4, which a part that doesn't collide still lands on)
    g.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    w.addBody(g);
    this.world = w;
  },
  mat(f) {
    let m = this.mats.get(f);
    if (!m) { m = new this.lib.Material({ friction: f, restitution: PHYS_BOUNCE }); this.mats.set(f, m); }
    return m;
  },
  /** a solid's shape for the solver, in its own frame (hx, hy, hz: half its sizes; sh: 'ball', 'cyl', 'cw'; rise: a
      wedge's, '+z' and so on): { s, q (turned in its body: a cylinder, which lies along its X, cannon-es's along its Y) } */
  shapeOf(hx, hy, hz, sh, rise) {
    const C = this.lib, V3 = p => new C.Vec3(p[0], p[1], p[2]), poly = P => new C.ConvexPolyhedron({ vertices: P.map(V3), faces: physHull(P) });
    if (sh === 'ball') return { s: new C.Sphere(Math.max(0.01, Math.min(hx, hy, hz))), q: null };
    if (sh === 'cyl') { const R = Math.max(0.01, Math.min(hy, hz)); return { s: new C.Cylinder(R, R, 2 * hx, clamp(Math.round(R * 24), 12, 24)), q: new C.Quaternion().setFromEuler(0, 0, -Math.PI / 2) }; }
    if (sh === 'cw') return { s: poly([[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], [hx, hy, -hz]]), q: null };
    if (rise) {
      // (a wedge: low at its back edge, up to its full height at the side it rises toward, as world.js finishSolid's)
      const zr = rise[1] === 'z', s = rise[0] === '-' ? -1 : 1, hl = zr ? hz : hx, hw = zr ? hx : hz, at = (c, y, w) => (zr ? [w, y, c] : [c, y, w]), P = [];
      for (const w of [-hw, hw]) P.push(at(-s * hl, -hy, w), at(s * hl, -hy, w), at(s * hl, hy, w));
      return { s: poly(P), q: null };
    }
    return { s: new C.Box(new C.Vec3(hx, hy, hz)), q: null };
  },
  makeBody(b) {
    const C = this.lib, t = b.t;
    if (!this.world) this.makeWorld();
    const { s, q } = this.shapeOf(t[3] / 2, t[4] / 2, t[5] / 2, t.sh, t[9] || null);
    const cb = new C.Body({ mass: b.mass, material: this.mat(PHYS_FRIC[t[7]] || PHYS_FRIC_DEF), position: new C.Vec3(b.pos.x, b.pos.y, b.pos.z),
      quaternion: new C.Quaternion(b.quat.x, b.quat.y, b.quat.z, b.quat.w), allowSleep: true, sleepSpeedLimit: 0.08, sleepTimeLimit: PHYS_SLEEP,
      linearDamping: t.sh === 'ball' || t.sh === 'cyl' ? 0.1 : 0.02, angularDamping: t.sh === 'ball' || t.sh === 'cyl' ? 0.3 : 0.04 });
    cb.addShape(s, null, q);
    // (one that can't be stood on or bumped (Can Collide off): it falls through everything but the ground)
    if (!b.col) { cb.collisionFilterGroup = 2; cb.collisionFilterMask = 4; }
    this.world.addBody(cb);
    b.cb = cb;
    b.reach = Math.hypot(t[3], t[4], t[5]) / 2;
  },
  /** a map collider as a solid the solver's parts hit (world.js's colliders: a box, a ramp, one at an angle (its o)) */
  staticOf(c) {
    const C = this.lib, body = new C.Body({ type: C.Body.STATIC, material: this.mat(PHYS_FRIC_DEF) });
    if (c.o) {
      const o = c.o, k = o.k, sh = k === 'ball' || k === 'cyl' || k === 'cw' ? k : null, rise = k === 'ramp' && o.w ? (o.w.s < 0 ? '-' : '+') + (o.w.z ? 'z' : 'x') : null;
      const { s, q } = this.shapeOf(o.hx, o.hy, o.hz, sh, rise);
      body.addShape(s, null, q);
      body.position.set(o.x, o.y, o.z);
      physQuat(o.m, _phQ);
      body.quaternion.set(_phQ.x, _phQ.y, _phQ.z, _phQ.w);
    } else {
      const hx = (c.maxX - c.minX) / 2, hy = (c.maxY - c.minY) / 2, hz = (c.maxZ - c.minZ) / 2;
      if (!(hx > 0 && hy > 0 && hz > 0)) return null;
      const r = c.ramp, { s, q } = this.shapeOf(hx, hy, hz, null, r ? (r.s < 0 ? '-' : '+') + (r.z ? 'z' : 'x') : null);
      body.addShape(s, null, q);
      body.position.set((c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2);
    }
    this.world.addBody(body);
    return body;
  },
  /** the map round a part that's moving, made solid for it (once each) */
  around(b) {
    const p = b.cb.position;
    if (b.qAt && Math.abs(p.x - b.qAt.x) < 0.6 && Math.abs(p.y - b.qAt.y) < 0.6 && Math.abs(p.z - b.qAt.z) < 0.6) return;
    b.qAt = { x: p.x, y: p.y, z: p.z };
    const R = b.reach + 1.6, list = World.query(p.x - R, p.z - R, p.x + R, p.z + R, _phq);
    for (const c of list) {
      if (c.tag === 'dyn' || this.made.has(c)) continue;
      if (c.maxY < p.y - R || c.minY > p.y + R) continue;          // (far over or under it: when it gets there)
      this.made.set(c, this.staticOf(c));
    }
  },
  /** its meshes and collider where it is now: turned from how they were made (q0) to how it is (quat), round its middle */
  place(b) {
    const qd = _phQ.copy(b.quat).multiply(_phQ2.copy(b.q0).invert());
    b.grp.quaternion.copy(qd);
    b.grp.position.copy(b.start).applyQuaternion(qd).negate().add(b.pos);
    const c = b.col;
    if (!c) return;
    const t = b.t, o = World.solidOf(b.pos.x, b.pos.y, b.pos.z, t[3], t[4], t[5], physRm(b.quat), t[9] || 0, t.sh);
    c.o = o;
    c.minX = o.lo[0]; c.minY = o.lo[1]; c.minZ = o.lo[2]; c.maxX = o.hi[0]; c.maxY = o.hi[1]; c.maxZ = o.hi[2];
    c.thin = (c.maxX - c.minX) < 0.9 && (c.maxZ - c.minZ) < 0.9;
  },
  update(dt) {
    if (!this.bodies.length || !(dt > 0)) return;
    dt = Math.min(dt, 1 / 20);
    if (this.world) { this.solve(dt); return; }
    if (!this.failed) return;            // (the solver still loading: they wait where they are a moment)
    // the simple one: a sleeping one with nothing under it any more wakes (what it stood on fell, or was taken away)
    this.wakeT -= dt;
    if (this.wakeT <= 0) { this.wakeT = 0.25; for (const b of this.bodies) if (b.sleep && !this.supported(b)) this.wake(b); }
    this.pushesSimple();
    const h = dt / PHYS_SUB;
    for (let i = 0; i < PHYS_SUB; i++) for (const b of this.bodies) if (!b.sleep) this.step(b, h);
    for (const b of this.bodies) if (!b.sleep || b.moved) { b.moved = false; this.place(b); }
  },
  /** a frame of the solver's */
  solve(dt) {
    const C = this.lib, SL = C.Body.SLEEPING;
    for (const b of this.bodies) if (b.cb && b.col && b.cb.sleepState !== SL) this.around(b);
    this.pushes(dt);
    for (const b of this.bodies) if (b.cb) { b.cb.force.set(0, 0, 0); b.cb.torque.set(0, 0, 0); }
    this.applyPushes();
    this.world.step(PHYS_STEP, dt, PHYS_STEPS);
    for (const b of this.bodies) {
      const cb = b.cb;
      if (!cb) continue;
      if (cb.sleepState === SL && b.slept) continue;
      b.slept = cb.sleepState === SL;
      const v = cb.velocity;
      if (v.lengthSquared() > 3600) v.scale(60 / v.length(), v);          // (never faster than 60 a second)
      const p = cb.interpolatedPosition, q = cb.interpolatedQuaternion;
      b.pos.set(p.x, p.y, p.z); b.quat.set(q.x, q.y, q.z, q.w).normalize();
      b.vel.set(v.x, v.y, v.z);
      this.place(b);
    }
  },
  /** this frame's pushes and weights as forces (pushes'), each from how fast the point pushed is going now */
  applyPushes() {
    const L = this.pushL;
    if (!L || !L.length) return;
    const C = this.lib, f = this._pf || (this._pf = new C.Vec3()), at = this._pa || (this._pa = new C.Vec3());
    for (const P of L) {
      const cb = P.b.cb, r = P.r;
      if (!cb) continue;
      at.set(r.x, r.y, r.z);
      if (P.w) { f.set(0, -P.w, 0); cb.applyForce(f, at); continue; }          // (someone standing on it)
      const v = cb.velocity, w = cb.angularVelocity;
      const along = (v.x + w.y * r.z - w.z * r.y) * P.dx + (v.z + w.x * r.y - w.y * r.x) * P.dz;
      if (along >= P.want) continue;
      const F = Math.min(PHYS_PUSH_F, PHYS_PUSH_LEAN * -GRAVITY * P.b.mass, (P.want - along) * P.b.mass / PHYS_PUSH_T);
      f.set(P.dx * F, 0, P.dz * F);
      cb.applyForce(f, at);
    }
  },
  /** whoever walks into one pushes it, as their body does (their ask, 2026-12-22: "the block shouldnt just rotate its not
      like a real physic"): where they touch it, at the middle of the height they and it share (a block lower than they are
      is pushed level with its middle, so it slides; a plank taller than them is pushed under its middle, so it tips if it's
      thin; a Ball slides, then rolls as it grips), as a force friction answers (a heavy one hardly moves, too heavy not at
      all). Whoever stands on one is a weight on it there (a plank on a log tips). Kept for the frame's steps: applyPushes */
  pushes(dt) {
    const r = PLAYER_RADIUS + 0.1, g = -GRAVITY, L = this.pushL || (this.pushL = []);
    L.length = 0;
    for (const a of G.agents) {
      if (!a.alive) continue;
      const wl = a.wish ? Math.hypot(a.wish.x, a.wish.z) : 0;
      for (const b of this.bodies) {
        const c = b.col, cb = b.cb;
        if (!c || !cb) continue;
        if (a.pos.x + r < c.minX || a.pos.x - r > c.maxX || a.pos.z + r < c.minZ || a.pos.z - r > c.maxZ) continue;
        if (a.pos.y + a.height <= c.minY || a.pos.y > c.maxY + 0.12) continue;
        const qi = _phQ.copy(b.quat).invert(), t = b.t, hx = t[3] / 2, hy = t[4] / 2, hz = t[5] / 2;
        // standing on it: their feet just in its top
        const feet = _phv.set(a.pos.x, a.pos.y - 0.06, a.pos.z), lf = _phw.copy(feet).sub(b.pos);
        const R0 = Math.min(hx, hy, hz), onIt = t.sh === 'ball' ? lf.length() < R0 + 0.04
          : (lf.applyQuaternion(qi), Math.abs(lf.x) < hx + 0.03 && Math.abs(lf.y) < hy + 0.03 && Math.abs(lf.z) < hz + 0.03);
        if (onIt) {
          _phw.copy(feet).sub(b.pos);
          L.push({ b, r: { x: _phw.x, y: _phw.y, z: _phw.z }, w: PHYS_RIDER * g });
          continue;
        }
        if (wl < 0.1) continue;
        // the point of it nearest them, at the middle of the height they share
        const y0 = Math.max(c.minY, a.pos.y), y1 = Math.min(c.maxY, a.pos.y + a.height);
        if (y1 <= y0) continue;
        const P = _phv.set(a.pos.x, (y0 + y1) / 2, a.pos.z), Q = _phu;
        if (t.sh === 'ball') Q.copy(P).sub(b.pos).setLength(R0).add(b.pos);
        else {
          Q.copy(P).sub(b.pos).applyQuaternion(qi);
          Q.set(clamp(Q.x, -hx, hx), clamp(Q.y, -hy, hy), clamp(Q.z, -hz, hz)).applyQuaternion(b.quat).add(b.pos);
        }
        _pv.set(Q.x - a.pos.x, 0, Q.z - a.pos.z);
        const d = _pv.length();
        if (d > r + 0.06) continue;
        if (d < 1e-4) _pv.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z);
        if (_pv.lengthSq() < 1e-8) continue;
        _pv.normalize();
        const into = (a.wish.x * _pv.x + a.wish.z * _pv.z) / Math.max(1, wl);
        if (into <= 0.2) continue;
        // (how fast it's going there now, its spin with it)
        const rx = Q.x - b.pos.x, ry = Q.y - b.pos.y, rz = Q.z - b.pos.z, w = cb.angularVelocity, v = cb.velocity;
        const along = (v.x + w.y * rz - w.z * ry) * _pv.x + (v.z + w.x * ry - w.y * rx) * _pv.z;
        const k = clamp(1.4 / (b.mass + 0.4), 0.05, 1), want = PHYS_PUSH * into * k;
        if (along >= want) continue;
        cb.wakeUp();
        L.push({ b, r: { x: rx, y: ry, z: rz }, dx: _pv.x, dz: _pv.z, want });
      }
    }
  },

  // ---------------------------------------------------------------- the simple one (the solver not loaded)
  wake(b) { b.sleep = false; b.still = 0; },
  /** what's solid round a body (its own collider left out) */
  near(b, pad) {
    const list = World.query(b.pos.x - b.half.x - pad, b.pos.z - b.half.z - pad, b.pos.x + b.half.x + pad, b.pos.z + b.half.z + pad, _phq);
    return list.filter(c => c !== b.col);
  },
  /** a collider's top over (x, z): its slope on a ramp, its box's top otherwise */
  top(c, x, z) { return c.ramp ? World.rampTop(c, x, z) : c.maxY; },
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
      if (v.y <= 0 && bot0 >= top - 0.25) { p.y = top + H.y; v.y = 0; b.grounded = true; }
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
  pushesSimple() {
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
