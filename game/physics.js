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
   Shots, hits and blasts knock them about too (their asks, 2026-12-22:
   hit, blast), and a bullet hole or an arrow in one goes with it
   (effects.js, projectiles.js).
   Parts welded together (their ask, 2026-12-22: welds.js) are one thing
   here, Roblox's assembly: each part has its own meshes, collider and
   turn (a body below), all of them on one body of the solver's (asms).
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
const PHYS_HIT = 1.1;          // how hard a shot knocks one: this times the square root of its damage (an AK-47's sends a Roblox
                               // Block off at 7 or 8 studs a second, a Sniper's at 22), a shotgun's shared by its pellets
const PHYS_SWING = 1.6;        // (a punch or a slash: as much harder: it shoves)
const PHYS_HIT_MAX = 14;       // (units a second at most from one, however small it is)
const PHYS_SPIN_MAX = 12;      // (and it's never set turning faster than this by one: radians a second)

const _phq = [], _pv = new THREE.Vector3(), _phv = new THREE.Vector3(), _phw = new THREE.Vector3(), _phu = new THREE.Vector3();
const _phD = new THREE.Vector3(), _phN = new THREE.Vector3(), _phn = new THREE.Vector3();
const _phQ = new THREE.Quaternion(), _phQ2 = new THREE.Quaternion(), _phQ3 = new THREE.Quaternion(), _phM = new THREE.Matrix4();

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
  bodies: [],                  // each part that moves
  asms: [],                    // what moves as one: one part, or those welded together (join)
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
    this.bodies = []; this.asms = []; this.bySrc.clear();
    this.world = null; this.made = new Map();
    World.dyn = [];
  },
  /** World.setBoxes's: parts that move as one, a part by itself or those welded together (welds.js: Roblox's assembly): ts, each
      as prepParts makes it, their meshes in group. Each is a body here, at its place (off, oq) on the solver's one (makeBody),
      whose middle is theirs by weight */
  join(ts, group) {
    const A = { bs: ts.map(t => this.part(t, group)), mass: 0, pos: new THREE.Vector3(), cb: null, slept: false, sb: null }, one = A.bs.length === 1;
    for (const b of A.bs) { b.asm = A; A.mass += b.mass; A.pos.addScaledVector(b.pos, b.mass); }
    if (one) A.pos.copy(A.bs[0].pos); else A.pos.multiplyScalar(1 / A.mass);
    for (const b of A.bs) { b.off = b.pos.clone().sub(A.pos); b.oq = one ? new THREE.Quaternion() : b.quat.clone(); }
    // (the simple one's: the part, or the box round them all)
    if (one) A.sb = A.bs[0];
    else {
      const bx = new THREE.Box3();
      for (const b of A.bs) { bx.expandByPoint(_phv.copy(b.pos).sub(b.half)); bx.expandByPoint(_phv.copy(b.pos).add(b.half)); }
      A.sb = { asm: A, pos: bx.getCenter(new THREE.Vector3()), half: bx.getSize(new THREE.Vector3()).multiplyScalar(0.5), vel: new THREE.Vector3(), mass: A.mass, grounded: false, still: 0, sleep: false, col: null };
      for (const b of A.bs) b.sOff = b.pos.clone().sub(A.sb.pos);
    }
    this.asms.push(A);
    if (this.lib) this.makeBody(A);
    else this.load();
    return A.bs;
  },
  /** a part (join's) as a body: its meshes, its collider. still: one that's Anchored but a script moves or changes (liveparts.js):
      it stays where it's put, and what's loose lands on it */
  part(t, group, still) {
    const src = t.src || t, m = t.rm || null;
    let ex = t[3] / 2, ey = t[4] / 2, ez = t[5] / 2;
    // (the box round it, as it's turned: the simple one's)
    if (m) {
      ex = Math.abs(m[0]) * t[3] / 2 + Math.abs(m[1]) * t[4] / 2 + Math.abs(m[2]) * t[5] / 2;
      ey = Math.abs(m[3]) * t[3] / 2 + Math.abs(m[4]) * t[4] / 2 + Math.abs(m[5]) * t[5] / 2;
      ez = Math.abs(m[6]) * t[3] / 2 + Math.abs(m[7]) * t[4] / 2 + Math.abs(m[8]) * t[5] / 2;
    }
    const grp = new THREE.Group();
    for (const ms of World.meshesFor([t], false, true, t.cuts ? [t.cuts] : null)) { ms.userData.own = 1; grp.add(ms); }
    group.add(grp);
    const solid = partSolid(t, t.pr || null);
    const q0 = m ? physQuat(m, new THREE.Quaternion()) : new THREE.Quaternion();
    const b = { t, grp, start: new THREE.Vector3(t[0], t[1], t[2]), pos: new THREE.Vector3(t[0], t[1], t[2]), vel: new THREE.Vector3(), half: new THREE.Vector3(ex, ey, ez),
      q0, quat: q0.clone(), mass: Math.max(0.05, this.volume(t)), grounded: false, still: 0, sleep: false, col: null, cb: null, qAt: null };
    if (solid) {
      b.col = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, s: 0, tag: still ? 'live' : 'dyn', thin: false, ramp: null, o: null, body: b };
      World.dyn.push(b.col);
    }
    this.place(b);
    if (still) return b;
    this.bodies.push(b);
    this.bySrc.set(src, b);
    return b;
  },
  // ---------------------------------------------------------------- changed while the map's played (a script's: liveparts.js)
  /** one that moves as one, gone: its parts' meshes, colliders and its solid */
  drop(A) {
    const i = this.asms.indexOf(A);
    if (i >= 0) this.asms.splice(i, 1);
    if (A.cb) this.world.removeBody(A.cb);
    for (const b of A.bs) this.unpart(b);
  },
  unpart(b) {
    b.gone = true;          // (what's on it goes too: effects.js)
    if (b.grp.parent) b.grp.parent.remove(b.grp);
    b.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    const i = this.bodies.indexOf(b), j = b.col ? World.dyn.indexOf(b.col) : -1;
    if (i >= 0) this.bodies.splice(i, 1);
    if (j >= 0) World.dyn.splice(j, 1);
    if (b.col) this.forget(b.col);
    if (this.bySrc.get(b.t.src || b.t) === b) this.bySrc.delete(b.t.src || b.t);
  },
  /** a collider that's gone: its solid out of the solver, and what lay on it falls */
  forget(c) {
    const s = this.made.get(c);
    if (s) this.world.removeBody(s);
    this.made.delete(c);
    this.stir(c);
  },
  /** the loose parts by a collider that's come, gone or moved: awake, and what's round them looked at again */
  stir(c) {
    for (const A of this.asms) for (const b of A.bs) {
      const r = (b.reach || Math.max(b.half.x, b.half.y, b.half.z)) + 0.2, p = b.pos;
      if (p.x + r < c.minX || p.x - r > c.maxX || p.y + r < c.minY || p.y - r > c.maxY || p.z + r < c.minZ || p.z - r > c.maxZ) continue;
      b.qAt = null;
      if (A.cb) A.cb.wakeUp(); else this.wake(A.sb);
    }
  },
  /** a still one put somewhere else (its pos and quat set): there too for the loose ones */
  moved(b) {
    this.place(b);
    if (!b.col) return;
    const s = this.made.get(b.col);
    if (s) { s.position.set(b.pos.x, b.pos.y, b.pos.z); s.quaternion.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w); s.aabbNeedsUpdate = true; }
    this.stir(b.col);
  },
  /** a loose one put somewhere (its middle, its turn), and all it's joined to with it */
  put(b, pos, quat) {
    const A = b.asm, q = quat.clone().multiply(b.oq.clone().invert()), cb = A.cb;
    A.pos.copy(b.off).applyQuaternion(q).negate().add(pos);
    for (const x of A.bs) { x.pos.copy(x.off).applyQuaternion(q).add(A.pos); x.quat.copy(q).multiply(x.oq); x.qAt = null; this.place(x); }
    if (cb) {
      for (const k of ['position', 'previousPosition', 'interpolatedPosition']) cb[k].set(A.pos.x, A.pos.y, A.pos.z);
      for (const k of ['quaternion', 'previousQuaternion', 'interpolatedQuaternion']) cb[k].set(q.x, q.y, q.z, q.w);
      cb.aabbNeedsUpdate = true; cb.wakeUp();
    } else if (A.sb !== A.bs[0]) A.sb.pos.copy(A.bs[0].pos).sub(A.bs[0].sOff);
    if (!cb) this.wake(A.sb);
  },
  /** how fast it goes, and turns, from now on (either: null, as it is) */
  speed(b, v, w) {
    const A = b.asm, cb = A.cb;
    if (!cb) { if (v) A.sb.vel.copy(v); this.wake(A.sb); return; }
    cb.wakeUp();
    if (v) { cb.velocity.set(v.x, v.y, v.z); for (const x of A.bs) x.vel.copy(v); }
    if (w) cb.angularVelocity.set(w.x, w.y, w.z);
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
      for (const A of this.asms) if (!A.cb) this.makeBody(A);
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
  makeBody(A) {
    const C = this.lib, one = A.bs.length === 1, q0 = one ? A.bs[0].quat : _phQ3.identity(), rolls = one && (A.bs[0].t.sh === 'ball' || A.bs[0].t.sh === 'cyl');
    if (!this.world) this.makeWorld();
    const cb = new C.Body({ mass: A.mass, material: this.mat(PHYS_FRIC[A.bs[0].t[7]] || PHYS_FRIC_DEF), position: new C.Vec3(A.pos.x, A.pos.y, A.pos.z),
      quaternion: new C.Quaternion(q0.x, q0.y, q0.z, q0.w), allowSleep: true, sleepSpeedLimit: 0.08, sleepTimeLimit: PHYS_SLEEP,
      linearDamping: rolls ? 0.1 : 0.02, angularDamping: rolls ? 0.3 : 0.04 });
    // (of parts welded together, those that can be stood on or bumped are its shape; each with its own Material's grip)
    const solid = A.bs.filter(b => b.col);
    for (const b of A.bs) {
      const t = b.t;
      b.cb = cb;
      b.reach = Math.hypot(t[3], t[4], t[5]) / 2;
      if (!b.col && solid.length) continue;
      const { s, q } = this.shapeOf(t[3] / 2, t[4] / 2, t[5] / 2, t.sh, t[9] || null), o = new C.Quaternion(b.oq.x, b.oq.y, b.oq.z, b.oq.w);
      s.material = this.mat(PHYS_FRIC[t[7]] || PHYS_FRIC_DEF);
      cb.addShape(s, new C.Vec3(b.off.x, b.off.y, b.off.z), q ? o.mult(q) : o);
    }
    // (none of it can be (Can Collide off): it falls through everything but the ground)
    if (!solid.length) { cb.collisionFilterGroup = 2; cb.collisionFilterMask = 4; }
    this.world.addBody(cb);
    A.cb = cb;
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
    const p = b.pos;
    if (b.qAt && Math.abs(p.x - b.qAt.x) < 0.6 && Math.abs(p.y - b.qAt.y) < 0.6 && Math.abs(p.z - b.qAt.z) < 0.6) return;
    b.qAt = { x: p.x, y: p.y, z: p.z };
    const R = b.reach + 1.6 + b.cb.velocity.length() / 20, list = World.query(p.x - R, p.z - R, p.x + R, p.z + R, _phq);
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
    if (this.wakeT <= 0) { this.wakeT = 0.25; for (const { sb } of this.asms) if (sb.sleep && !this.supported(sb)) this.wake(sb); }
    this.pushesSimple();
    const h = dt / PHYS_SUB;
    for (let i = 0; i < PHYS_SUB; i++) for (const { sb } of this.asms) if (!sb.sleep) this.step(sb, h);
    for (const { sb, bs } of this.asms) if (!sb.sleep || sb.moved) { sb.moved = false; for (const b of bs) { if (b !== sb) b.pos.copy(sb.pos).add(b.sOff); this.place(b); } }
  },
  /** a frame of the solver's */
  solve(dt) {
    const C = this.lib, SL = C.Body.SLEEPING, gy = GRAVITY * Rules.grav;
    if (this.world.gravity.y !== gy) { this.world.gravity.set(0, gy, 0); for (const { cb } of this.asms) if (cb) cb.wakeUp(); }          // (the map's own, or a script's: Workspace.Gravity)
    for (const b of this.bodies) if (b.cb && b.col && b.cb.sleepState !== SL) this.around(b);
    this.pushes(dt);
    for (const { cb } of this.asms) if (cb) { cb.force.set(0, 0, 0); cb.torque.set(0, 0, 0); }
    this.applyPushes();
    this.world.step(PHYS_STEP, dt, PHYS_STEPS);
    for (const A of this.asms) {
      const cb = A.cb;
      if (!cb) continue;
      if (cb.sleepState === SL && A.slept) continue;
      A.slept = cb.sleepState === SL;
      const v = cb.velocity, w = cb.angularVelocity;
      if (v.lengthSquared() > 3600) v.scale(60 / v.length(), v);          // (never faster than 60 a second)
      const p = cb.interpolatedPosition, q = _phQ3.copy(cb.interpolatedQuaternion).normalize();
      A.pos.set(p.x, p.y, p.z);
      for (const b of A.bs) {
        // (its place on it; how fast it goes there, the spin with it)
        const r = _phv.copy(b.off).applyQuaternion(q);
        b.pos.copy(A.pos).add(r); b.quat.copy(q).multiply(b.oq);
        b.vel.set(v.x + w.y * r.z - w.z * r.y, v.y + w.z * r.x - w.x * r.z, v.z + w.x * r.y - w.y * r.x);
        this.place(b);
      }
    }
  },
  /** this frame's pushes and weights as forces (pushes'), each from how fast the point pushed is going now */
  applyPushes() {
    const L = this.pushL;
    if (!L || !L.length) return;
    const C = this.lib, f = this._pf || (this._pf = new C.Vec3()), at = this._pa || (this._pa = new C.Vec3());
    for (const P of L) {
      const cb = P.A.cb, r = P.r;
      if (!cb) continue;
      at.set(r.x, r.y, r.z);
      if (P.w) { f.set(0, -P.w, 0); cb.applyForce(f, at); continue; }          // (someone standing on it)
      const v = cb.velocity, w = cb.angularVelocity;
      const along = (v.x + w.y * r.z - w.z * r.y) * P.dx + (v.z + w.x * r.y - w.y * r.x) * P.dz;
      if (along >= P.want) continue;
      const F = Math.min(PHYS_PUSH_F, PHYS_PUSH_LEAN * -GRAVITY * P.A.mass, (P.want - along) * P.A.mass / PHYS_PUSH_T);
      f.set(P.dx * F, 0, P.dz * F);
      cb.applyForce(f, at);
    }
  },
  /** whoever walks into one pushes it, as their body does (their ask, 2026-12-22: "the block shouldnt just rotate its not
      like a real physic"): where they touch it, at the middle of the height they and it share (a block lower than they are
      is pushed level with its middle, so it slides; a plank taller than them is pushed under its middle, so it tips if it's
      thin; a Ball slides, then rolls as it grips), as a force friction answers (a heavy one hardly moves, too heavy not at
      all). Whoever stands on one is a weight on it there (a plank on a log tips). Of parts welded together, the one they touch
      nearest, once (and not while they stand on another of them). Kept for the frame's steps: applyPushes */
  pushes(dt) {
    const r = PLAYER_RADIUS + 0.1, g = -GRAVITY, L = this.pushL || (this.pushL = []), on = this._on || (this._on = new Set()), best = this._best || (this._best = new Map());
    L.length = 0;
    for (const a of G.agents) {
      if (!a.alive) continue;
      const wl = a.wish ? Math.hypot(a.wish.x, a.wish.z) : 0;
      on.clear(); best.clear();
      for (const b of this.bodies) {
        const c = b.col, A = b.asm, cb = A.cb;
        if (!c || !cb) continue;
        if (a.pos.x + r < c.minX || a.pos.x - r > c.maxX || a.pos.z + r < c.minZ || a.pos.z - r > c.maxZ) continue;
        if (a.pos.y + a.height <= c.minY || a.pos.y > c.maxY + 0.12) continue;
        const qi = _phQ.copy(b.quat).invert(), t = b.t, hx = t[3] / 2, hy = t[4] / 2, hz = t[5] / 2;
        // standing on it: their feet just in its top
        const feet = _phv.set(a.pos.x, a.pos.y - 0.06, a.pos.z), lf = _phw.copy(feet).sub(b.pos);
        const R0 = Math.min(hx, hy, hz), onIt = t.sh === 'ball' ? lf.length() < R0 + 0.04
          : (lf.applyQuaternion(qi), Math.abs(lf.x) < hx + 0.03 && Math.abs(lf.y) < hy + 0.03 && Math.abs(lf.z) < hz + 0.03);
        if (onIt) {
          if (on.has(A)) continue;
          on.add(A);
          _phw.copy(feet).sub(A.pos);
          L.push({ A, r: { x: _phw.x, y: _phw.y, z: _phw.z }, w: PHYS_RIDER * g });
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
        if (d > r + 0.06 || (best.has(A) && best.get(A).d <= d)) continue;
        if (d < 1e-4) _pv.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z);
        if (_pv.lengthSq() < 1e-8) continue;
        _pv.normalize();
        const into = (a.wish.x * _pv.x + a.wish.z * _pv.z) / Math.max(1, wl);
        if (into <= 0.2) continue;
        // (how fast it's going there now, its spin with it)
        const rx = Q.x - A.pos.x, ry = Q.y - A.pos.y, rz = Q.z - A.pos.z, w = cb.angularVelocity, v = cb.velocity;
        const along = (v.x + w.y * rz - w.z * ry) * _pv.x + (v.z + w.x * ry - w.y * rx) * _pv.z;
        const k = clamp(1.4 / (A.mass + 0.4), 0.05, 1), want = PHYS_PUSH * into * k;
        best.set(A, { d, A, r: { x: rx, y: ry, z: rz }, dx: _pv.x, dz: _pv.z, want, go: along < want });
      }
      for (const P of best.values()) if (P.go && !on.has(P.A)) { P.A.cb.wakeUp(); L.push(P); }
    }
  },

  // ---------------------------------------------------------------- shots, hits and blasts
  /* (their asks, 2026-12-22: "the unanchored parts should also get effect by explosion", "unanchored parts should also get
     effected by hit or like gunshots") */
  /** how hard a weapon knocks a part: one shot (a shotgun's: one of its pellets), an arrow (mult: its charge) or a swing */
  force(def, mult) { const n = def.pellets || 1; return PHYS_HIT * Math.sqrt(Math.max(0, def.damage) * (mult || 1) * n) / n; },
  /** a part knocked at a point of it (world), along dir (normalised). J: how fast that sends a Roblox Block off; a bigger one
      goes slower, a smaller one faster, and it turns if it's caught off its middle */
  hit(b, at, dir, J) {
    if (!b.asm) return;
    const v = Math.min(PHYS_HIT_MAX, J / Math.pow(b.asm.mass, 0.45));
    if (!(v > 0)) return;
    this.knock(b, at, _phD.copy(dir).multiplyScalar(v), 1);
  },
  /** its speed changed by dv, as by a push at a point of it (world); spin: how much of the turn that would give it, it gets */
  knock(b, at, dv, spin) {
    const cb = b.cb;
    if (!b.asm) return;          // (one that's Anchored: liveparts.js)
    if (!cb) { if (this.failed) { b.asm.sb.vel.add(dv); this.wake(b.asm.sb); } return; }
    const C = this.lib, w = cb.angularVelocity, r = this._kr || (this._kr = new C.Vec3()), t = this._kt || (this._kt = new C.Vec3());
    cb.wakeUp();
    cb.velocity.x += dv.x; cb.velocity.y += dv.y; cb.velocity.z += dv.z;
    r.set(at.x - cb.position.x, at.y - cb.position.y, at.z - cb.position.z);
    const k = cb.mass * spin;
    t.set((r.y * dv.z - r.z * dv.y) * k, (r.z * dv.x - r.x * dv.z) * k, (r.x * dv.y - r.y * dv.x) * k);
    cb.invInertiaWorld.vmult(t, t);
    const was = w.length();
    w.vadd(t, w);
    const l = w.length(), top = Math.max(PHYS_SPIN_MAX, was);
    if (l > top) w.scale(top / l, w);
  },
  /** the point of a part nearest to p (p itself, if it's in it) */
  nearest(b, p, out) {
    const t = b.t;
    out.copy(p).sub(b.pos);
    if (t.sh === 'ball') { const R = Math.min(t[3], t[4], t[5]) / 2; if (out.length() > R) out.setLength(R); return out.add(b.pos); }
    out.applyQuaternion(_phQ.copy(b.quat).invert());
    out.set(clamp(out.x, -t[3] / 2, t[3] / 2), clamp(out.y, -t[4] / 2, t[4] / 2), clamp(out.z, -t[5] / 2, t[5] / 2));
    return out.applyQuaternion(b.quat).add(b.pos);
  },
  /** a blast at p, reaching R: each part in it is thrown as people are (Combat.detonate: the same speeds), a big one less,
      tumbling from where it caught it. A wall between them keeps it off; another loose part doesn't */
  blast(p, R) {
    const dyn = World.dyn;
    for (const A of this.asms) {
      // (of parts welded together, the one nearest to it is what it catches)
      const n = _phN;
      let b = null, d = R;
      for (const x of A.bs) { const e = this.nearest(x, p, _phn).distanceTo(p); if (e < d) { d = e; b = x; n.copy(_phn); } }
      if (!b) continue;
      if (d > 0.4) {
        World.dyn = [];
        const w = World.raycast(p, _phv.copy(n).sub(p).multiplyScalar(1 / d), d);
        World.dyn = dyn;
        if (w < d - 0.3) continue;
      }
      const k = 1 - d / R, f = Math.min(1, Math.pow(4 / A.mass, 0.4)), to = _phw.copy(A.pos).sub(p);
      if (to.lengthSq() < 1e-6) to.set(0, 1, 0);
      to.normalize();
      // (one under it is pushed down as much as up: it hops, no more)
      const up = (8 + 24 * k) * Math.max(0.35, clamp(1 + 1.2 * to.y, 0, 1));
      this.knock(b, n, _phD.set(to.x * 22 * k * f, up * f, to.z * 22 * k * f), 0.5);
    }
  },
  /** what a swing from eye along dir meets, if it's one of these parts before any wall: it's knocked there. The point, or null */
  swing(eye, dir, reach, J) {
    if (!this.bodies.length) return null;
    const t = World.surface(eye, dir, reach, _phN), b = t >= 0 && World.hitCol && World.hitCol.body;
    if (!b || !b.asm) return null;
    const at = new THREE.Vector3().copy(eye).addScaledVector(dir, t);
    this.hit(b, at, dir, J);
    return at;
  },

  // ---------------------------------------------------------------- the simple one (the solver not loaded)
  wake(b) { b.sleep = false; b.still = 0; },
  /** what's solid round a body (its own collider left out, and those of what it's welded to) */
  near(b, pad) {
    const list = World.query(b.pos.x - b.half.x - pad, b.pos.z - b.half.z - pad, b.pos.x + b.half.x + pad, b.pos.z + b.half.z + pad, _phq);
    return list.filter(c => !c.body || !c.body.asm || c.body.asm !== b.asm);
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
    v.y = Math.max(v.y + GRAVITY * Rules.grav * h, -60);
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
        if (c.body && c.body.asm) { const s = c.body.asm.sb; s.vel[ax] += v[ax] * 0.5 / Math.max(1, s.mass / b.mass); this.wake(s); }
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
        const s = b.asm.sb, k = clamp(1.4 / (s.mass + 0.4), 0.05, 1), want = PHYS_PUSH * into * k;
        const along = s.vel.x * _pv.x + s.vel.z * _pv.z;
        if (along < want) { s.vel.x += _pv.x * (want - along); s.vel.z += _pv.z * (want - along); this.wake(s); }
      }
    }
  }
};
