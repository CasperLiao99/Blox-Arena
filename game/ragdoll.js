/* ===== ragdoll.js — a body falling limp (their ask, 2026-12-14: "the default finisher should be ragdoll instead of
   transparent red floating up bodypart and other finisher should be base on ragdoll like balloon"). effects.js FX.gib
   makes one for every death; each finisher (effects.js FIN_FX) starts from it and does its own thing to it: a balloon
   carries it off by the hand, lightning chars it, a meteor throws it, it freezes and shatters...
   It's points joined by sticks (Verlet): a rigid torso of seven, then the head, elbows, wrists, knees and ankles hung
   off it; knees bend forward only, arms and legs fold only so far. Each of the 15 R15 parts is drawn in its bone's
   frame as it is now, where it sat in that frame when they died. It lands on the map's boxes and the ground and slides
   to a stop on them, lies there a moment, then fades ===== */

// its points: [the rig joint it starts at, radius, up, back (where in that joint's frame; none: the joint)]
const RAG_PTS = [
  ['LowerTorso', 0.25], ['LeftUpperLeg', 0.2], ['RightUpperLeg', 0.2], ['LeftUpperArm', 0.2], ['RightUpperArm', 0.2],
  ['Head', 0.18], ['UpperTorso', 0.12, 0.42, 0.16],                         // 0-6: the torso (6: in its back, so it's rigid in 3D)
  ['Head', 0.3, 0.3, 0],                                                    // 7: the head
  ['LeftLowerArm', 0.17], ['LeftHand', 0.15], ['RightLowerArm', 0.17], ['RightHand', 0.15],    // 8-11: elbows, wrists
  ['LeftLowerLeg', 0.19], ['LeftFoot', 0.14], ['RightLowerLeg', 0.19], ['RightFoot', 0.14]     // 12-15: knees, ankles
];
const RAG_TORSO = 7;                  // the first 7 are one rigid piece
const RAG_HAND = 11;                  // their right hand (the balloon's)
const RAG_BONES = [[5, 7], [3, 8], [8, 9], [4, 10], [10, 11], [1, 12], [12, 13], [2, 14], [14, 15]];
// how far apart two points may be, times how far apart they are standing: [a, b, min, max, min while it's still
// stiff (its first moments, RAG_STIFF: it topples whole, keeping the pose it died in, then goes limp)]
const RAG_LIMITS = [
  [7, 3, 0.8, 1.15, 0.95], [7, 4, 0.8, 1.15, 0.95], [7, 0, 0.8, 1.02, 0.98],                   // the head nods and rolls, not into the chest
  [3, 9, 0.3, 1, 0.9], [4, 11, 0.3, 1, 0.9], [1, 13, 0.5, 1, 0.97], [2, 15, 0.5, 1, 0.97],     // arms and legs fold only so far
  [3, 13, 0.3, 1.05, 0.97], [4, 15, 0.3, 1.05, 0.97], [3, 12, 0.45, 50], [4, 14, 0.45, 50],    // and at the hips, not into the chest
  [12, 14, 0.7, 50], [13, 15, 0.6, 50], [9, 11, 0.3, 50]                                       // knees, ankles, hands keep apart
];
const RAG_STIFF = [0.3, 0.75];        // s: stiff till the first (it topples like a plank, the feet where they were), limp by the second
const RAG_KNEES = [[1, 12, 13], [2, 14, 15]];         // hip, knee, ankle
// the frames its parts are drawn in: [origin, from, to] (y: from -> to, up the bone as they stand); 0: the torso's
const RAG_FRAMES = [null, [5, 5, 7], [3, 8, 3], [8, 9, 8], [4, 10, 4], [10, 11, 10], [1, 12, 1], [12, 13, 12], [2, 14, 2], [14, 15, 14]];
const RAG_FRAME_OF = { LowerTorso: 0, UpperTorso: 0, Head: 1, LeftUpperArm: 2, LeftLowerArm: 3, LeftHand: 3, RightUpperArm: 4,
  RightLowerArm: 5, RightHand: 5, LeftUpperLeg: 6, LeftLowerLeg: 7, LeftFoot: 7, RightUpperLeg: 8, RightLowerLeg: 9, RightFoot: 9 };
const RAG_LIFE = 3.4;                 // s it's there (the last RAG_FADE of it fading out)
const RAG_FADE = 0.6;
const RAG_GRAV = 0.8;                 // its gravity, x GRAVITY (the old flying parts' too)
const RAG_ITERS = 8;                  // the sticks' passes a step
const _rgX = new THREE.Vector3(), _rgY = new THREE.Vector3(), _rgZ = new THREE.Vector3(), _rgV = new THREE.Vector3(), _rgC = new THREE.Vector3();
const _rgM = new THREE.Matrix4(), _rgQ = new THREE.Quaternion();

class Ragdoll {
  /** fx: the effects it's drawn in (fx.solid false: nothing but the floor to land on, the armory's stage); agent: who
      died (their rig as it stands now); vel: how they were moving (or null); push: what hit them, a velocity (across:
      more the higher up, so it topples them); opt: effects.js FIN_FX's rag (life: s it's there; float: drifting up) */
  constructor(fx, agent, vel, push, opt) {
    opt = opt || {};
    this.fx = fx; this.age = 0; this.life = opt.life || RAG_LIFE; this.float = !!opt.float; this.dead = false;
    this.pin = null;      // {i: a point, at: a Vector3 it's tied to}
    this.pull = null;     // {c: a Vector3, k: how hard}: everything drawn toward c
    this.shock = 0;       // s left twitching
    this.worn = null;     // a finisher's material on every part (wear)
    this.dt0 = 1 / 60;
    const rig = agent.rig, J = rig.joints, def = Assets.rigDefs.r15, foot = agent.pos.y, h = agent.height || STAND_HEIGHT;
    rig.root.updateMatrixWorld(true);
    this.p = RAG_PTS.map(([j, r, up, back]) => {
      const v = J[j].localToWorld(_rgV.set(0, up || 0, back || 0)), k = 0.3 + 1.6 * clamp((v.y - foot) / h, 0, 1);
      const vx = (vel ? vel.x * 0.8 : 0) + push.x * k, vy = (vel ? vel.y * 0.8 : 0) + push.y, vz = (vel ? vel.z * 0.8 : 0) + push.z * k;
      return { x: v.x, y: v.y, z: v.z, px: v.x - vx * this.dt0, py: v.y - vy * this.dt0, pz: v.z - vz * this.dt0, r, hit: false };
    });
    // the sticks: [a, b, min, max]. The torso and the bones as they are; the limits by how they'd stand
    const P = this.p, d = (A, B) => Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
    const rest = RAG_PTS.map(([j, , up, back]) => def.worldPivot[j].clone().add(_rgV.set(0, up || 0, back || 0)));
    this.s = [];
    for (let i = 0; i < RAG_TORSO; i++) for (let k = i + 1; k < RAG_TORSO; k++) { const L = d(P[i], P[k]); this.s.push([i, k, L, L]); }
    for (const [a, b] of RAG_BONES) { const L = d(P[a], P[b]); this.s.push([a, b, L, L]); }
    // (a limit's [stick, its min limp, its min stiff: no more than the pose they died in, which it keeps till it's limp])
    this.lim = [];
    for (const [a, b, lo, hi, st] of RAG_LIMITS) {
      const L = rest[a].distanceTo(rest[b]), d0 = d(P[a], P[b]), min = L * lo, stiff = st ? Math.max(min, Math.min(L * st, d0 * 0.98)) : min;
      const s = [a, b, stiff, Math.max(L * hi, d0)];
      this.s.push(s); this.lim.push([s, min, stiff]);
    }
    // the parts, in their own colours (their own copies of them: they fade)
    this.mats = {};
    this.parts = [];
    for (const part of Assets.r15Parts) {
      if (rig.tr && rig.tr[part.joint] >= 1) continue;          // (one that isn't there, or that nobody sees)
      const t = Assets.templates[part.mesh], j = J[part.joint], own = (rig.limbs && rig.limbs[part.joint]) || '', key = part.role + own;
      let m = this.mats[key];
      if (!m) { m = this.mats[key] = Assets.material(part.role, own || (rig.colors && rig.colors[part.role]) || '#cccccc').clone(); m.transparent = true; }
      const mesh = new THREE.Mesh(t.geometry, m);
      mesh.castShadow = true;
      mesh.position.copy(t.position).sub(def.worldPivot[part.joint]).applyMatrix4(j.matrixWorld);
      j.getWorldQuaternion(mesh.quaternion);
      fx.group.add(mesh);
      this.parts.push({ mesh, f: RAG_FRAME_OF[part.joint] || 0, op: new THREE.Vector3(), oq: new THREE.Quaternion() });
    }
    // their face (assets.js: its own mesh on the head), on the head; it keeps its look whatever they turn to
    if (rig.face && rig.face.visible) {
      const fm = this.mats.face = rig.face.material.clone(), mesh = new THREE.Mesh(rig.face.geometry, fm);
      rig.face.matrixWorld.decompose(mesh.position, mesh.quaternion, _rgV);
      mesh.renderOrder = 1;               // (after the head: the parts are see-through too, so they can fade)
      fx.group.add(mesh);
      this.parts.push({ mesh, f: 1, op: new THREE.Vector3(), oq: new THREE.Quaternion(), face: true });
    }
    // what they wear on their head (avatar.js: a hat, glasses), with the head; it goes as the face does
    for (const acc of rig.acc || []) {
      if (!acc.visible) continue;
      const am = this.mats['acc' + this.parts.length] = acc.material.clone(), mesh = new THREE.Mesh(acc.geometry, am);
      am.transparent = true;
      acc.matrixWorld.decompose(mesh.position, mesh.quaternion, _rgV);
      mesh.castShadow = true;
      fx.group.add(mesh);
      this.parts.push({ mesh, f: 1, op: new THREE.Vector3(), oq: new THREE.Quaternion(), face: true });
    }
    // where each part sits in its frame
    this.fq = RAG_FRAMES.map(() => new THREE.Quaternion());
    this.fxs = RAG_FRAMES.map(() => new THREE.Vector3());          // each bone frame's x, carried over from the last
    this.tx = new THREE.Vector3(); this.tz = new THREE.Vector3();
    this.frames(true);
    for (const pt of this.parts) {
      const o = this.origin(pt.f);
      _rgQ.copy(this.fq[pt.f]).invert();
      pt.oq.copy(_rgQ).multiply(pt.mesh.quaternion);
      pt.op.set(pt.mesh.position.x - o.x, pt.mesh.position.y - o.y, pt.mesh.position.z - o.z).applyQuaternion(_rgQ);
    }
  }

  origin(f) { const F = RAG_FRAMES[f]; return this.p[F ? F[0] : 0]; }
  /** the frames from the points: the torso's (x across the shoulders and hips, y up it), then each bone's (y along
      it, x its last x turned onto it: no twisting about) */
  frames(init) {
    const P = this.p, a = P[1], b = P[2], l = P[3], r = P[4];
    _rgX.set(r.x - l.x + b.x - a.x, r.y - l.y + b.y - a.y, r.z - l.z + b.z - a.z).normalize();
    _rgY.set(l.x + r.x - a.x - b.x, l.y + r.y - a.y - b.y, l.z + r.z - a.z - b.z);
    _rgY.addScaledVector(_rgX, -_rgY.dot(_rgX)).normalize();
    _rgZ.crossVectors(_rgX, _rgY);
    this.tx.copy(_rgX); this.tz.copy(_rgZ);
    this.fq[0].setFromRotationMatrix(_rgM.makeBasis(_rgX, _rgY, _rgZ));
    for (let f = 1; f < RAG_FRAMES.length; f++) {
      const A = P[RAG_FRAMES[f][1]], B = P[RAG_FRAMES[f][2]], X = this.fxs[f];
      _rgY.set(B.x - A.x, B.y - A.y, B.z - A.z).normalize();
      if (init) X.copy(this.tx);
      X.addScaledVector(_rgY, -X.dot(_rgY));
      if (X.lengthSq() < 1e-4) X.copy(this.tz).addScaledVector(_rgY, -this.tz.dot(_rgY));
      X.normalize();
      _rgZ.crossVectors(X, _rgY);
      this.fq[f].setFromRotationMatrix(_rgM.makeBasis(X, _rgY, _rgZ));
    }
  }
  /** which way the torso faces (the rig faces -z: y x x) */
  forward(out) {
    const P = this.p, a = P[1], b = P[2], l = P[3], r = P[4];
    _rgX.set(r.x - l.x + b.x - a.x, r.y - l.y + b.y - a.y, r.z - l.z + b.z - a.z);
    _rgY.set(l.x + r.x - a.x - b.x, l.y + r.y - a.y - b.y, l.z + r.z - a.z - b.z);
    return out.crossVectors(_rgY, _rgX).normalize();
  }
  centre(out) {
    out.set(0, 0, 0);
    for (const q of this.p) { out.x += q.x; out.y += q.y; out.z += q.z; }
    return out.multiplyScalar(1 / this.p.length);
  }
  /** the lowest any of it reaches (what it lies on) */
  ground() { let g = Infinity; for (const q of this.p) g = Math.min(g, q.y - q.r); return g; }

  // ------------------------------------------------------------ what a finisher does to it
  /** every part to mat (a finisher's: gold, charred...); it fades with it, and goes with it */
  wear(mat) {
    if (this.dead) return;
    if (this.worn && this.worn !== mat) this.worn.dispose();
    this.worn = mat;
    if (!mat.transparent) { mat.transparent = true; mat.needsUpdate = true; }
    for (const pt of this.parts) if (!pt.face) pt.mesh.material = mat;
  }
  /** a velocity added to all of it */
  push(vx, vy, vz) { const t = this.dt0; for (const q of this.p) { q.px -= vx * t; q.py -= vy * t; q.pz -= vz * t; } }
  /** set tumbling, w rad/s about a level line through its middle */
  spin(w) {
    const c = this.centre(_rgC), a = Math.random() * Math.PI * 2, ax = Math.cos(a), az = Math.sin(a), t = this.dt0;
    for (const q of this.p) {
      const rx = q.x - c.x, ry = q.y - c.y, rz = q.z - c.z;
      q.px -= -az * ry * w * t; q.py -= (az * rx - ax * rz) * w * t; q.pz -= ax * ry * w * t;
    }
  }
  /** thrown from at (a blast), s: how fast, more close by; up too */
  blast(at, s) {
    const t = this.dt0;
    for (const q of this.p) {
      const dx = q.x - at.x, dy = q.y - at.y, dz = q.z - at.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const k = s * clamp(1.4 - d / 3, 0.4, 1.2) / d;
      q.px -= dx * k * t; q.py -= (dy * k + s * 0.6) * t; q.pz -= dz * k * t;
    }
  }
  /** its parts let go of each other and carry on as effects.js's gibs (red: their mode and material), moving as
      they were; spin: how much they tumble (x the usual) */
  release(red, life, spin) {
    if (this.dead) return;
    const fx = this.fx, t = this.dt0;
    for (const pt of this.parts) {
      if (pt.face) { fx.group.remove(pt.mesh); continue; }        // (the face goes: it's no part to throw)
      const o = this.origin(pt.f);
      if (red.mat) pt.mesh.material = red.mat;
      fx.addGib(pt.mesh, new THREE.Vector3((o.x - o.px) / t, (o.y - o.py) / t, (o.z - o.pz) / t), life, red);
      fx.gibs[fx.gibs.length - 1].w.multiplyScalar(spin);
    }
    if (red.mat && this.worn === red.mat) this.worn = null;       // (the gibs' now: effects.js dropGib)
    if (!red.mat) this.keepMats = true;                           // (still on the parts)
    else if (this.mats.face) { this.mats.face.dispose(); delete this.mats.face; }
    this.parts.length = 0;
    this.end();
  }
  /** gone: its parts out of the scene, its materials freed */
  end() {
    if (this.dead) return;
    this.dead = true;
    for (const pt of this.parts) this.fx.group.remove(pt.mesh);
    this.parts.length = 0;
    if (!this.keepMats) for (const k in this.mats) this.mats[k].dispose();
    if (this.worn) this.worn.dispose();
    this.worn = null;
  }

  // ------------------------------------------------------------ every frame
  update(dt) {
    if (this.dead) return;
    this.age += dt;
    if (dt > 0) {
      const n = Math.max(1, Math.min(3, Math.ceil(dt * 60 - 0.01))), h = Math.min(dt, 0.05) / n;
      for (let i = 0; i < n; i++) this.step(h);
      this.draw();
    }
    const left = this.life - this.age;
    if (left <= 0) { this.end(); return; }
    if (left < RAG_FADE) {
      if (!this.fading) { this.fading = true; for (const pt of this.parts) pt.mesh.castShadow = false; }
      const o = left / RAG_FADE;
      for (const k in this.mats) this.mats[k].opacity = o;
      if (this.worn) this.worn.opacity = o;
    }
  }
  step(dt) {
    const P = this.p, k = dt / this.dt0;
    this.dt0 = dt;
    const drag = Math.exp(-(this.float ? 2.2 : 0.3) * dt), g = GRAVITY * RAG_GRAV * dt * dt;
    for (let i = 0; i < P.length; i++) {
      const q = P[i], vx = (q.x - q.px) * k * drag, vy = (q.y - q.py) * k * drag, vz = (q.z - q.pz) * k * drag;
      q.px = q.x; q.py = q.y; q.pz = q.z;
      // (floating: lifted by the chest, arms and legs hanging)
      q.x += vx; q.y += vy + g * (this.float ? (i <= RAG_TORSO ? -0.45 : 0.25) : 1); q.z += vz;
      q.hit = false;
    }
    if (this.pull) { const c = this.pull.c, s = this.pull.k * dt * dt; for (const q of P) { q.x += (c.x - q.x) * s; q.y += (c.y - q.y) * s; q.z += (c.z - q.z) * s; } }
    if (this.shock > 0) {        // twitching (moved, not set moving: the sticks pull it back)
      this.shock -= dt;
      const j = 0.03 * Math.min(1, dt * 60);
      for (const q of P) { const x = rand(-j, j), y = rand(-j, j), z = rand(-j, j); q.x += x; q.px += x; q.y += y; q.py += y; q.z += z; q.pz += z; }
    }
    const tone = clamp((RAG_STIFF[1] - this.age) / (RAG_STIFF[1] - RAG_STIFF[0]), 0, 1);      // (stiff, going limp)
    for (const [s, min, stiff] of this.lim) s[2] = min + (stiff - min) * tone;
    const boxes = this.fx.solid === false ? null : this.near(), fw = this.forward(_rgC);
    for (let it = 0; it < RAG_ITERS; it++) {
      for (const s of this.s) {
        const A = P[s[0]], B = P[s[1]], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const L = d < s[2] ? s[2] : d > s[3] ? s[3] : d;
        if (L === d) continue;
        const f = (d - L) / d * 0.5;
        A.x += dx * f; A.y += dy * f; A.z += dz * f;
        B.x -= dx * f; B.y -= dy * f; B.z -= dz * f;
      }
      this.knees(fw);
      if (this.pin) { const q = P[this.pin.i], t = this.pin.at; q.x = t.x; q.y = t.y; q.z = t.z; }
      this.collide(boxes);
    }
    // what's lying on something slides to a stop
    const fr = Math.exp(-14 * dt);
    for (const q of P) if (q.hit) { q.px = q.x - (q.x - q.px) * fr; q.pz = q.z - (q.z - q.pz) * fr; }
  }
  /** knees bend forward only: one behind its hip-ankle line goes back onto it */
  knees(f) {
    const P = this.p;
    for (const [h, n, a] of RAG_KNEES) {
      const H = P[h], K = P[n], A = P[a];
      const lx = A.x - H.x, ly = A.y - H.y, lz = A.z - H.z, ll = lx * lx + ly * ly + lz * lz || 1e-6;
      const t = ((K.x - H.x) * lx + (K.y - H.y) * ly + (K.z - H.z) * lz) / ll;
      const fd = (K.x - H.x - lx * t) * f.x + (K.y - H.y - ly * t) * f.y + (K.z - H.z - lz * t) * f.z;
      if (fd < 0) { K.x -= f.x * fd; K.y -= f.y * fd; K.z -= f.z * fd; }
    }
  }
  /** the map's boxes round it (world.js) */
  near() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of this.p) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.z < z0) z0 = q.z; if (q.z > z1) z1 = q.z; }
    return World.query(x0 - 1, z0 - 1, x1 + 1, z1 + 1, this.box || (this.box = []));
  }
  /** out of the ground and the boxes, the shortest way (a point's a ball; a ramp's top is its slope) */
  collide(boxes) {
    const P = this.p;
    for (const q of P) if (q.y - q.r < 0) { q.y = q.r; q.hit = true; }
    if (!boxes) return;
    for (const b of boxes) for (const q of P) {
      const r = q.r;
      if (q.x + r <= b.minX || q.x - r >= b.maxX || q.z + r <= b.minZ || q.z - r >= b.maxZ || q.y + r <= b.minY) continue;
      // (a part at an angle, the Map Studio's: out of its own turned shape, world.js)
      if (b.o) { if (q.y - r < b.maxY && World.ballOut(b, q) === 'up') q.hit = true; continue; }
      const top = b.ramp ? World.rampTop(b, q.x, q.z) : b.maxY;
      if (q.y - r >= top) continue;
      let d = top - (q.y - r), ax = 0, e;
      if ((e = q.y + r - b.minY) < d) { d = e; ax = 1; }
      if ((e = q.x + r - b.minX) < d) { d = e; ax = 2; }
      if ((e = b.maxX - (q.x - r)) < d) { d = e; ax = 3; }
      if ((e = q.z + r - b.minZ) < d) { d = e; ax = 4; }
      if ((e = b.maxZ - (q.z - r)) < d) { d = e; ax = 5; }
      if (ax === 0) { q.y += d; q.hit = true; } else if (ax === 1) q.y -= d; else if (ax === 2) q.x -= d; else if (ax === 3) q.x += d; else if (ax === 4) q.z -= d; else q.z += d;
    }
  }
  /** each part where its frame is now */
  draw() {
    this.frames(false);
    for (const pt of this.parts) {
      const q = this.fq[pt.f], o = this.origin(pt.f);
      pt.mesh.quaternion.multiplyQuaternions(q, pt.oq);
      pt.mesh.position.copy(pt.op).applyQuaternion(q);
      pt.mesh.position.x += o.x; pt.mesh.position.y += o.y; pt.mesh.position.z += o.z;
    }
  }
}
