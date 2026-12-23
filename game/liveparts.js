/* =====================================================================
   liveparts.js — a map's parts as its scripts change them while it's
   played (their ask, 2026-12-22: the Map Studio's scripts). A map is
   drawn merged, a mesh for each material (world.js), which is fast but
   can't move: the first time a script changes a part it's taken out of
   there, and from then on it has meshes, a collider and a place of its
   own, as one that falls has (physics.js). Only those a script touches,
   so a big map stays as fast as it was. What it hid of the parts round
   it (world.js zCuts) is drawn again once it's away.
     A part here is an Instance of the player's own game (rbx.js; its lv:
   { q, b: physics.js's part, k: its own turn on that }); what's wrong
   with one is flagged as a script changes it, and put right once a
   frame (settle), however often it was changed.
     Loaded with the scripts (rbx_game.js RBX_FILES).
   ===================================================================== */
'use strict';

const LV_LOOK = 1, LV_PLACE = 2, LV_FORM = 4, LV_OBJS = 8;
const _lvQ = new THREE.Quaternion(), _lvP = new THREE.Vector3();

const Live = {
  vm: null, dirty: new Map(), char: null, raws: null, limb: null, unseen: null,          // (limb(q): where a body's part is drawn; unseen(q, on): what's on it isn't: rbx_game.js)
  idx: null, at: null, cols: null,          // the map's parts by their entry in its boxes; where each one's faces are in the merged meshes; its collider
  out: new Set(), gone: new Set(), patch: new Set(), mesh: [], redo: false, riders: new Set(), belts: new Set(),

  /** follows a player's game (vm): its Workspace's parts. raws(q): what's in a part, as it's drawn (rbx_game.js) */
  start(vm, raws) {
    this.clear();
    this.vm = vm; this.raws = raws;
    this.idx = new Map(World.boxList.map((b, i) => [b.src || b, i]));
    // (those that fall already: theirs)
    for (const q of vm.parts) if (q.box !== undefined) { const b = Physics.bodyOf(q.own); if (b) this.hold(q, b, q.own); }
    vm.hooks.push({
      set: (q, k) => { const f = LV_SET[k]; if (f && q.top === vm.workspace) { if (q.is('BasePart')) { if (!q.char) this.flag(q, f); } else if (f === LV_FORM && (q.is('JointInstance') || q.is('WeldConstraint'))) this.welded(q); } if (k === 'AssemblyLinearVelocity' && q.is('BasePart')) this.belts.add(q); },
      top: (q, was, now) => {
        const ws = vm.workspace;
        if (was !== ws && now !== ws) return;
        if (q.is('BasePart')) { if (!q.char) this.flag(q, LV_FORM); if (now === ws && q.p.AssemblyLinearVelocity) this.belts.add(q); }
        else if (q.is('JointInstance') || q.is('WeldConstraint')) this.welded(q);
      }
    });
    // (what the map has on somebody's body from the start, a sword in a Rig's hand: it goes with that, it doesn't fall)
    for (const w of vm.welds) if (['Part0', 'Part1'].some(k => { const p = w.val(k); return p && p.char; })) this.welded(w);
  },
  /** the map's built anew, or gone (world.js) */
  clear() {
    // (those that stay where they're put: a group each in the map's; the ones that fall, physics.js's own)
    if (this.vm) for (const q of this.vm.parts) if (q.lv) { if (q.lv.still) Physics.unpart(q.lv.b); q.lv = null; }
    for (const m of this.mesh) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
    this.vm = null; this.raws = this.limb = this.unseen = null; this.dirty = new Map(); this.idx = this.at = this.cols = null; this.mesh = []; this.redo = false; this.voxT = 0;
    for (const s of [this.out, this.gone, this.patch, this.riders, this.belts]) s.clear();
  },
  flag(q, f) { this.dirty.set(q, (this.dirty.get(q) || 0) | f); },
  /** a weld made, broken or changed: what it holds, or held */
  welded(w) { for (const k of ['Part0', 'Part1']) { const p = w.val(k); if (p && p.top === this.vm.workspace && !p.char) this.flag(p, LV_FORM); } const o = w.held; if (o) for (const p of o) if (p.top === this.vm.workspace && !p.char) this.flag(p, LV_FORM); w.held = [w.val('Part0'), w.val('Part1')].filter(Boolean); },

  // ---------------------------------------------------------------- the merged map, less some parts
  index() {
    if (this.at) return;
    this.at = World.boxList.map(() => null);
    for (const m of World.boxMeshes) { const s = m.userData.sp, n = m.geometry.index.count / 6; for (let k = 0; k < s.length; k += 2) (this.at[s[k]] || (this.at[s[k]] = [])).push([m, s[k + 1], k + 3 < s.length ? s[k + 3] : n]); }
    this.cols = new Map();
    for (const l of [World.colliders, World.skins]) for (const c of l) if (c.src) this.cols.set(c.src, c);
  },
  /** its faces there made nothing */
  blank(i) { for (const [m, a, b] of this.at[i] || []) { const x = m.geometry.index; x.array.fill(0, a * 6, b * 6); x.needsUpdate = true; } this.at[i] = null; },
  /** is it still drawn with the map: its place in World.boxList, or -1 */
  base(q) { const i = q.box === undefined ? undefined : this.idx.get(q.own); return i === undefined || this.out.has(i) ? -1 : i; },
  lift(q) {
    const i = this.base(q);
    if (i < 0) return;
    this.index();
    this.out.add(i); this.blank(i);
    if (this.patch.delete(i)) this.redo = true;
    const c = this.cols.get(q.own);
    if (c) { World.dropCollider(c); Physics.forget(c); }
    Inst.drop(q.own);
  },
  /** it isn't where it was, or can be seen through: what it hid of the parts round it shows again (zCuts' own rules) */
  free(q) {
    const i = q.box === undefined ? undefined : this.idx.get(q.own), L = World.boxList;
    if (i === undefined || this.gone.has(i)) return;
    this.gone.add(i);
    const B = L[i], TOL = 0.002, NEAR = 0.1;
    if (B[9] || B.rm || partTr(B, B.pr !== undefined ? B.pr : partProps(B)) !== 0) return;          // (it hid nothing)
    this.index();
    for (let n = 0; n < L.length; n++) {
      const A = L[n];
      if (n === i || A[9] || A.rm || this.patch.has(n) || this.out.has(n)) continue;
      const d = [0, 1, 2].map(a => Math.min(A[a] + A[a + 3] / 2, B[a] + B[a + 3] / 2) - Math.max(A[a] - A[a + 3] / 2, B[a] - B[a + 3] / 2));
      if (d[0] < -NEAR || d[1] < -NEAR || d[2] < -NEAR) continue;
      let cut = false;
      for (let f = 0; f < 6 && !cut; f++) {
        const a = f >> 1, s = f & 1 ? -1 : 1, u = (a + 1) % 3, v = (a + 2) % 3;
        if (d[u] <= TOL || d[v] <= TOL) continue;
        const p = s * A[a] + A[a + 3] / 2, b1 = s * B[a] + B[a + 3] / 2, b0 = s * B[a] - B[a + 3] / 2;
        cut = (b0 <= p + TOL && b1 > p + TOL && b1 <= p + NEAR) || (Math.abs(b1 - p) <= TOL && i > n);
      }
      if (cut) { this.patch.add(n); this.blank(n); this.redo = true; }
    }
  },
  /** those parts drawn again, whole where nothing covers them now */
  mend() {
    if (!this.redo) return;
    this.redo = false;
    for (const m of this.mesh) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
    const L = World.boxList, l = [...this.patch];
    this.mesh = [];
    if (!l.length) return;
    const cuts = World.zCuts(L, this.patch, this.gone);
    this.mesh = World.meshesFor(l.map(i => L[i]), !!((World.def && World.def.theme) || {}).roofShadow, true, l.map(i => cuts[i]));
    for (const m of this.mesh) { World.mapGroup.add(m); World.softTag(m); }
  },

  // ---------------------------------------------------------------- one by itself
  /** b (physics.js's) is part q from now on. box: it as an entry of the map's boxes, where it was made */
  hold(q, b, box) {
    const r = RbxLib.cfOf(q).quat(), k = b.q0.clone().invert().multiply(_lvQ.set(r[0], r[1], r[2], r[3]));
    q.lv = { q, b, box, k, ki: k.clone().invert(), still: !b.asm };
    b.q = q;
    return q.lv;
  },
  prep(q) { const b = RbxMap.toBox(q); return World.prepParts([b])[0]; },
  /** whatever it is now, gone (a loose one: with those it's joined to, told in again) */
  take(q, again) {
    const lv = q.lv;
    if (!lv) { this.lift(q); return; }
    Inst.drop(q);
    if (lv.b.asm) { for (const b of lv.b.asm.bs) if (b.q) { b.q.lv = null; if (b.q !== q) { Inst.drop(b.q); if (again) again.add(b.q); } } Physics.drop(lv.b.asm); } else Physics.unpart(lv.b);
    q.lv = null; this.riders.delete(q);
  },
  /** one that stays where it's put. on: a body it's welded to (it goes with it: rides), which it doesn't bump into */
  still(q, on) {
    const i = q.box === undefined ? undefined : this.idx.get(q.own), t = this.prep(q);
    // (only its look changed: what covers it still does)
    if (i !== undefined && !this.gone.has(i)) {
      if (this.inPlace(q) && !(q.val('Transparency') > 0)) t.cuts = World.zCuts(World.boxList, new Set([i]), this.gone)[i];
      else this.free(q);
    }
    if (on) { t[8] = false; }
    const b = Physics.part(t, World.mapGroup, true);
    World.softTag(b.grp);
    this.hold(q, b, t.src);
    if (b.col) Physics.stir(b.col);
    if (on) { q.lv.on = on; this.riders.add(q); }
    this.objs(q);
  },
  inPlace(q) { const o = q.own, c = RbxLib.cfOf(q), s = RbxLib.szOf(q); return Math.abs(o[0] * 2 - c.x) + Math.abs(o[1] * 2 - c.y) + Math.abs(o[2] * 2 - c.z) < 0.001 && Math.abs(o[3] * o[4] * o[5] * 8 - s.x * s.y * s.z) < 0.001 && !o[11]; },
  /** those that fall together */
  join(g, v, w) {
    const ts = g.map(q => { this.free(q); return this.prep(q); }), bs = Physics.join(ts, World.mapGroup);
    bs.forEach((b, i) => { World.softTag(b.grp); this.hold(g[i], b, ts[i].src); this.objs(g[i]); });
    if (v || w) Physics.speed(bs[0], v, w);
  },
  /** its colour, material, how see-through it is */
  look(q) {
    const lv = q.lv;
    if (!lv) { this.take(q); this.still(q); return; }
    const b = lv.b, n = RbxMap.toBox(q), t = b.t;
    for (const m of b.grp.children.slice()) if (m.userData.own) { b.grp.remove(m); m.geometry.dispose(); }
    t[6] = n[6]; t[7] = n[7]; t.pr = partProps(n);
    if (q.box !== undefined && t.cuts && n[12].t > 0) { t.cuts = null; this.free(q); }
    for (const m of World.meshesFor([t], false, true, t.cuts ? [t.cuts] : null)) { m.userData.own = 1; b.grp.add(m); }
    World.softTag(b.grp);
  },
  /** its place, a script's doing */
  place(q) {
    const lv = q.lv;
    if (!lv) { this.take(q); this.still(q); return; }
    const c = RbxLib.cfOf(q), b = lv.b;
    if (lv.still) {
      const r = c.quat();
      b.pos.set(c.x / 2, c.y / 2, c.z / 2); b.quat.set(r[0], r[1], r[2], r[3]).multiply(lv.ki);
      if (b.t.cuts) { b.t.cuts = null; this.look(q); }
      this.free(q);
      Physics.moved(b);
      return;
    }
    // (those joined to it: as they are to it now, all moved as one; else they're put together anew)
    if (lv.done === this.n) return;
    const r = c.quat(), quat = new THREE.Quaternion(r[0], r[1], r[2], r[3]).multiply(lv.ki);
    for (const x of b.asm.bs) {
      if (!x.q) continue;
      x.q.lv.done = this.n;
      if (x === b) continue;
      const A = quat.clone().multiply(b.oq.clone().invert()), p = x.off.clone().sub(b.off).applyQuaternion(A), h = RbxLib.cfOf(x.q);
      if (Math.abs(p.x * 2 + c.x - h.x) + Math.abs(p.y * 2 + c.y - h.y) + Math.abs(p.z * 2 + c.z - h.z) > 0.02) { this.form(new Set([q])); return; }
    }
    Physics.put(b, _lvP.set(c.x / 2, c.y / 2, c.z / 2), quat);
  },
  /** what's in it, drawn */
  objs(q) {
    const lv = q.lv;
    if (!lv && this.base(q) >= 0) Inst.drop(q.own);
    Inst.drop(q);
    const l = this.raws(q);
    if (lv) Inst.buildPart(lv.box, World.mapGroup, lv.b, l, q); else if (q.own && q.box !== undefined) Inst.buildPart(q.own, World.mapGroup, null, l, q);
    // (a QueuePad or a QueueScreen: the lobby's told it's a new one, and the screen's drawn: instances.js build)
    const cn = q.own && Array.isArray(q.own) && q.own[12] && q.own[12].cn;
    if (cn === 'QueuePad' || cn === 'QueueScreen') { for (const s of Inst.qscreens) if (s.of === q) Inst.drawQueue(s); if (G.state === 'lobby' && Lobby.pads) Lobby.mapChanged(); }
  },

  // ---------------------------------------------------------------- once a frame
  settle() {
    this.n = (this.n || 0) + 1;
    if (this.dirty.size) {
      const D = this.dirty, ws = this.vm.workspace, again = new Set();
      this.dirty = new Map();
      for (const [q, f] of D) {
        if (q.char) continue;
        if (q.dead || q.top !== ws) { if (q.lv || q.box !== undefined) { this.take(q, again); this.free(q); this.stirred(q); } this.belts.delete(q); continue; }
        if (f & LV_FORM || (!q.lv && this.base(q) < 0)) { again.add(q); continue; }
        if (f & LV_PLACE) this.place(q);
        if (f & LV_LOOK) this.look(q);
        if (f & LV_OBJS) this.objs(q);
        this.stirred(q);
      }
      for (const q of again) if (q.dead || q.top !== ws) again.delete(q);
      if (again.size) this.form(again);
      this.mend();
    }
    this.voxels();
  },
  /** these parts, and all they're joined to: which stay, which fall together */
  form(set) {
    const ws = this.vm.workspace, all = new Set(), done = new Set(), speeds = new Map();
    const add = q => { if (all.has(q) || q.dead || q.top !== ws) return; for (const m of RbxLib.asm(q)) all.add(m); const lv = q.lv; if (lv && lv.b.asm) for (const b of lv.b.asm.bs) if (b.q) add(b.q); };
    for (const q of set) add(q);
    for (const q of all) if (q.lv && q.lv.b.asm) { const cb = q.lv.b.asm.cb; if (cb) speeds.set(q, [new THREE.Vector3(cb.velocity.x, cb.velocity.y, cb.velocity.z), new THREE.Vector3(cb.angularVelocity.x, cb.angularVelocity.y, cb.angularVelocity.z)]); }
    for (const q of all) {
      if (done.has(q)) continue;
      const as = RbxLib.asm(q), body = as.find(m => m.char), g = as.filter(m => !m.char);
      for (const m of as) done.add(m);
      if (!g.length) continue;
      const held = !!body || g.some(m => m.val('Anchored')) || Physics.bodies.length + g.length > PHYS_MAX + g.filter(m => m.lv && m.lv.b.asm).length;
      if (held) {
        for (const m of g) {
          const was = m.lv ? (m.lv.still ? 1 : 0) : this.base(m) >= 0 ? 1 : 0;
          if (was && !set.has(m) && !body && !(m.lv && m.lv.on)) continue;
          this.take(m); this.still(m, body ? { p: body, rel: RbxLib.cfOf(body).inv().mul(RbxLib.cfOf(m)) } : null); this.stirred(m);
        }
        continue;
      }
      // (loose, as they were and none of them changed: as they are)
      const A = g[0].lv && g[0].lv.b.asm;
      if (A && A.bs.length === g.length && g.every(m => m.lv && m.lv.b.asm === A && !set.has(m))) continue;
      const s = speeds.get(g.find(m => speeds.has(m))), v = g.map(m => m.p.AssemblyLinearVelocity).find(Boolean), w = g.map(m => m.p.AssemblyAngularVelocity).find(Boolean);
      for (const m of g) this.take(m);
      this.join(g, s ? s[0] : v ? new THREE.Vector3(v.x / 2, v.y / 2, v.z / 2) : null, s ? s[1] : w ? new THREE.Vector3(w.x, w.y, w.z) : null);
    }
    this.mend();
  },
  /** where the loose ones have got to, told to both sides' scripts (two(q, on): it on the server's; on: it's on somebody's body, which the
      server puts it on itself): nobody's told it changed, as Roblox's physics tells nobody */
  sync(two) {
    for (const A of Physics.asms) {
      const still = A.cb ? A.slept : A.sb.sleep;
      if (still && A.told) continue;
      A.told = still;
      for (const b of A.bs) {
        const q = b.q;
        if (!q || q.dead) continue;
        const r = _lvQ.copy(b.quat).multiply(q.lv.k), c = q.p.CFrame = RbxT.ofQuat(b.pos.x * 2, b.pos.y * 2, b.pos.z * 2, r.x, r.y, r.z, r.w), s = two(q);
        if (s) s.p.CFrame = c;
      }
    }
    for (const q of this.riders) {
      const on = q.lv && q.lv.on;
      if (!on || on.p.dead || !on.p.char) { this.riders.delete(q); if (q.lv && !q.dead) this.flag(q, LV_FORM); continue; }
      // (to scripts it's on the body as that stands, as the body's own parts are; it's drawn on it as it moves: a sword swings with the hand)
      const c = q.p.CFrame = RbxLib.cfOf(on.p).mul(on.rel), d = this.limb ? this.limb(on.p) : null, e = d ? d.mul(on.rel) : c, r = e.quat(), b = q.lv.b, s = two(q, true);
      if (s) s.p.CFrame = c;
      b.pos.set(e.x / 2, e.y / 2, e.z / 2); b.quat.set(r[0], r[1], r[2], r[3]).multiply(q.lv.ki);
      Physics.place(b);
      if (b.grp) b.grp.visible = !(this.unseen && this.unseen(q, on.p));
    }
  },
  /** what carries whoever stands at (x, y, z), feet, units: an Anchored part a script gave a speed (Roblox's conveyor); null: nothing */
  belt(x, y, z) {
    for (const q of this.belts) {
      const v = q.p.AssemblyLinearVelocity;
      if (!v || (!v.x && !v.z) || q.top !== this.vm.workspace || !q.val('CanCollide') || !(q.val('Anchored') || (q.lv && q.lv.still))) continue;
      if (RbxLib.gap(RbxLib.solid(q), { x: x * 2, y: y * 2 - 0.1, z: z * 2 }) < 0.12) return { x: v.x / 2, z: v.z / 2 };
    }
    return null;
  },
  /** a big one's come, gone or moved: how much of the sky each spot sees (lighting.js), worked out again a little later */
  stirred(q) { const s = RbxLib.szOf(q); if (!this.voxT && s.x * s.y * s.z > 30 && q.val('CastShadow')) this.voxT = performance.now() + 700; },
  voxels() {
    if (!this.voxT || performance.now() < this.voxT || Lighting.voxJob) return;
    this.voxT = 0;
    const l = World.boxList.filter((b, i) => !this.out.has(i));
    for (const q of this.vm.parts) if (q.lv && q.lv.still && !q.lv.on) { const t = this.prep(q); l.push(t); }
    Lighting.list = l; Lighting.voxAt = performance.now(); Lighting.tilesDue = true;
  }
};
const LV_SET = { Color: LV_LOOK, Material: LV_LOOK, Transparency: LV_LOOK, Reflectance: LV_LOOK, CastShadow: LV_LOOK, CFrame: LV_PLACE, Size: LV_FORM, Shape: LV_FORM, CanCollide: LV_FORM, Anchored: LV_FORM, Part0: LV_FORM, Part1: LV_FORM, Enabled: LV_FORM };
