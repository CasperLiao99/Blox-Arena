/* =====================================================================
   welds.js — Weld and WeldConstraint (their ask, 2026-12-22: "and also add
   weld and wel constraint you can search how roblox studio's welds works").
   Each is an object in a part (instances.js' schema) holding two parts
   together, its Part0 and its Part1, wherever they are. As Roblox's docs
   have them:
   - WeldConstraint: they stay as they are to each other. In the Map Studio
     either can still be moved by itself (it holds them from there on), as
     moving a part by its Position does.
   - Weld: says where they are to each other, Part1.CFrame * C1 ==
     Part0.CFrame * C0. Setting one puts Part1 there; moving either part in
     the Studio takes the other along (follow).
   In the game (a match, the lobby, a Studio test) the parts welded to each
   other, and what's welded to those, are one thing, an assembly: it falls,
   turns and is pushed as one (physics.js join); one Anchored part in it
   keeps all of it where it is (sets).
   ===================================================================== */
'use strict';

const WELD_CLASSES = { Weld: 1, WeldConstraint: 1, Motor6D: 1 };          // (a Motor6D: a Weld whose part turns, or is animated)
const WELD_MANY = 300;          // the Weld button on many parts: a weld for each two that touch, up to this many; more: just enough to hold them all

const Welds = {
  /** the welds straight in item v (a part; a Rig: in the parts of its body, not that one's own Motor6Ds): [[its path in it, it (all its properties)]...]. id: v's:
      a part of that same body they hold is said in full then ('k3f0a1/RightHand'), not by its name alone */
  list(v, id) {
    if (!v || !v.rg) return Inst.kids(v).filter(k => WELD_CLASSES[k.c]).map(k => [[k.i], instFull(k)]);
    const out = [], full = r => (id && r && RIG_ROLE[r] !== undefined ? id + '/' + r : r);
    for (const o of v.k || []) {
      const s = RIG_OWN.get(o.i);
      if (s && s.c === 'Part') for (const k of o.k || []) if (WELD_CLASSES[k.c] && !s.k.some(x => x.i === k.i)) { const f = instFull(k); f.p0 = full(f.p0); f.p1 = full(f.p1); out.push([[o.i, k.i], f]); }
    }
    return out;
  },
  /** ... they alone */
  of(v) { return this.list(v).map(([, k]) => k); },
  /** the item a weld's Part0 or Part1, p, is, or is in: a part's id; a Rig's, for a part of its body ('k3f0a1/RightHand') */
  item(p) { const i = p.indexOf('/'); return i < 0 ? p : p.slice(0, i); },
  /** ... and it as a part of the map's is kept (one of a body: where its Rig has it). now(id): an item's value. null: it isn't there */
  at(p, now) {
    if (!p) return null;
    const i = p.indexOf('/'), v = now(i < 0 ? p : p.slice(0, i));
    return i < 0 ? (Array.isArray(v) ? v : null) : v && v.rg ? Studio.limbOf(v, p.slice(i + 1)) : null;
  },
  /** is it holding anything (its Active): Enabled, its two parts there (has(id)), not one part twice */
  active(k, has) { return !!k.on && !!k.p0 && !!k.p1 && k.p0 !== k.p1 && has(k.p0) && has(k.p1); },

  // ---------------------------------------------------------------- in the game
  /** which of the map's parts are welded together: boxes as the map has them, idOf each one's id (Map). A Map, each of those
      parts to its set { boxes, anchored (one of them is) }; null: no weld holds anything */
  sets(boxes, idOf) {
    if (!idOf) return null;
    const at = new Map(), up = boxes.map((_, i) => i), J = [];
    boxes.forEach((b, i) => { at.set(idOf.get(b), i); if (b[12] && b[12].k) for (const k of this.of(b)) J.push(k); });
    const root = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    let any = false;
    for (const k of J) if (this.active(k, id => at.has(id))) { const a = root(at.get(k.p0)), c = root(at.get(k.p1)); if (a !== c) up[a] = c; any = true; }
    if (!any) return null;
    const by = new Map(), out = new Map();
    boxes.forEach((b, i) => {
      const r = root(i);
      if (!by.has(r)) by.set(r, { boxes: [], anchored: false, dyn: null });
      const S = by.get(r);
      S.boxes.push(b);
      if (!(b[12] && b[12].a === 0)) S.anchored = true;
    });
    for (const S of by.values()) if (S.boxes.length > 1) for (const b of S.boxes) out.set(b, S);
    return out;
  },

  // ---------------------------------------------------------------- in the Map Studio
  /** has it anything a weld could be in (a quick look) */
  may(v) { return Array.isArray(v) ? !!v[12] && !!v[12].k : !!v && !!v.rg && !!v.k; },
  /** every weld in the map: { id (the part it's in, or the Rig), path (in that), k (it, all its properties) } */
  all(view) {
    const out = [];
    for (const [id, v] of view) if (this.may(v)) for (const [path, k] of this.list(v, id)) out.push({ id, path, k });
    return out;
  },
  /** Rig v (a copy) moved, and turned round, to have its part n where `to` is (that part, as at gives it): it stays upright. The same v if it's there */
  stand(v, n, to) {
    const is = Studio.limbOf(v, n), q0 = sdQuat(is, new THREE.Quaternion()), q1 = sdQuat(to, new THREE.Quaternion());
    const f = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)).applyQuaternion(q1.multiply(q0.invert())), yaw = Math.hypot(f.x, f.z) > 0.01 ? Math.atan2(-f.x, -f.z) : v.yaw, turn = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw));
    const p = new THREE.Vector3(v.x - is[0], v.y - is[1], v.z - is[2]).applyAxisAngle(SD_AX[1], turn).add(new THREE.Vector3(to[0], to[1], to[2]));
    if (Math.abs(p.x - v.x) + Math.abs(p.y - v.y) + Math.abs(p.z - v.z) < 0.004 && Math.abs(turn) < 1e-3) return v;
    return Object.assign({}, v, { x: sdR(p.x), y: sdR(p.y), z: sdR(p.z), yaw: sdR(v.yaw + turn) });
  },
  /** a part (a copy) where a Weld k has it, by the other one where that is (first: it's Part0 that's known, so this is Part1).
      The same v if it's there already (to a hair: what's kept is rounded) */
  put(v, other, k, first) {
    const a = first ? [k.c0, k.r0] : [k.c1, k.r1], b = first ? [k.c1, k.r1] : [k.c0, k.r0];
    // (Part1.CFrame = Part0.CFrame * C0 * C1:Inverse(), and the other way round)
    const q0 = sdQuat(other, new THREE.Quaternion()), qa = instQuat(a[1]), qb = instQuat(b[1]).invert();
    const q = q0.clone().multiply(qa).multiply(qb), p = new THREE.Vector3(...b[0]).applyQuaternion(qa.clone().multiply(qb)).negate().add(new THREE.Vector3(...a[0])).applyQuaternion(q0);
    p.x += other[0]; p.y += other[1]; p.z += other[2];
    const was = sdQuat(v, new THREE.Quaternion());
    if (Math.abs(p.x - v[0]) < 0.003 && Math.abs(p.y - v[1]) < 0.003 && Math.abs(p.z - v[2]) < 0.003 && Math.abs(q.dot(was)) > 1 - 4e-7) return v;
    const n = sdWithQuat(v, q);
    n[0] = sdR(p.x); n[1] = sdR(p.y); n[2] = sdR(p.z);
    return n;
  },
  /** an edit's changes ([[id, value]]) with what the map's Welds make of them: a part moved takes those joined to it by one along;
      a Weld that's new or was changed puts its Part1 where it says (its Part0, if only Part1 is Anchored). was0: how parts were
      before it, if view has moved on since (a drag's) */
  follow(changes, view, was0) {
    const ch = new Map(changes), now = id => (ch.has(id) ? ch.get(id) : view.get(id)), J = [];
    const has = p => !!this.at(p, now);
    for (const id of new Set([...view.keys(), ...ch.keys()])) {
      const v = now(id);
      if (!this.may(v)) continue;
      for (const [, k] of this.list(v, id)) if (k.c !== 'WeldConstraint' && this.active(k, has)) { const a = this.item(k.p0), b = this.item(k.p1); if (a !== b) J.push({ id, k, a, b }); }
    }
    if (!J.length) return changes;
    const by = new Map(), add = (p, j) => { if (!by.has(p)) by.set(p, []); by.get(p).push(j); };
    for (const j of J) { add(j.a, j); add(j.b, j); }
    // (a Rig: where it stands, and how its Motor6Ds have its parts)
    const at = v => JSON.stringify(Array.isArray(v) ? [v[0], v[1], v[2], sdOri(v) || 0] : [v.x, v.y, v.z, v.yaw, (rigLook(v) || {}).j]), set = new Set(), todo = [], old = id => (was0 && was0.get(id)) || view.get(id);
    for (const [id, v] of changes) if (v && by.has(id) && old(id) && Array.isArray(v) === Array.isArray(old(id)) && at(v) !== at(old(id))) { set.add(id); todo.push(id); }
    /** j's other side put where the side known, first (its Part0) or not, has it */
    const move = (j, first) => {
      const p = first ? j.k.p1 : j.k.p0, o = first ? j.b : j.a, is = this.at(p, now), n = this.put(is, this.at(first ? j.k.p0 : j.k.p1, now), j.k, first);
      if (n === is) return;
      ch.set(o, p.includes('/') ? this.stand(now(o), p.slice(p.indexOf('/') + 1), n) : n);
    };
    // (from each part that's moved, out along the Welds)
    const spread = () => {
      while (todo.length) {
        const p = todo.shift();
        for (const j of by.get(p) || []) {
          const o = j.a === p ? j.b : j.a;
          if (set.has(o)) continue;
          set.add(o); move(j, j.a === p); todo.push(o);
        }
      }
    };
    spread();
    const same = (a, b) => ['p0', 'p1', 'c0', 'r0', 'c1', 'r1', 'on'].every(x => JSON.stringify(a[x]) === JSON.stringify(b[x]));
    for (const j of J) {
      const { id, k, a, b } = j;
      if (!ch.has(id)) continue;
      const was = (this.list(view.get(id), id).find(([, x]) => x.i === k.i) || [])[1];
      if (was && was.c === k.c && same(was, k)) continue;
      // (a part of a body: the other one comes to it)
      const body = k.p0.includes('/') || k.p1.includes('/'), loose = i => sdProps(now(i)).a === 0, first = body ? k.p0.includes('/') : !(set.has(b) && !set.has(a)) && !(!loose(b) && loose(a)), o = first ? b : a, had = now(o);
      set.add(a); set.add(b);
      move(j, first);
      if (now(o) !== had) { todo.push(o); spread(); }
    }
    // (a Rig stays upright, whatever took it along or tipped it over: what's on it is where its body has it)
    for (const j of J) { const first = j.k.p0.includes('/'); if (first !== j.k.p1.includes('/') && set.has(first ? j.a : j.b)) move(j, first); }
    return [...ch];
  },
  /** these parts and those joined to them by Welds, one to the next (a drag takes them all): a sword in a Rig's hand, the Rig */
  mates(ids, view) {
    const J = this.all(view).filter(({ k }) => k.c !== 'WeldConstraint' && this.active(k, p => !!this.at(p, id => view.get(id)))).map(({ k }) => [this.item(k.p0), this.item(k.p1)]);
    if (!J.length) return ids;
    const out = new Set(ids);
    for (let more = true; more;) { more = false; for (const [a, b] of J) if (out.has(a) !== out.has(b)) { out.add(a); out.add(b); more = true; } }
    return [...out];
  },
  /** do two parts touch or overlap? (their boxes, turned as they are; a hair's gap counts) */
  touch(a, b) {
    const axes = v => { const m = sdOri(v) ? partRot(sdOri(v)) : [1, 0, 0, 0, 1, 0, 0, 0, 1]; return [0, 1, 2].map(i => [m[i], m[3 + i], m[6 + i]]); };
    const A = axes(a), B = axes(b), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const apart = L => {
      const l = Math.hypot(L[0], L[1], L[2]);
      if (l < 1e-6) return false;
      let r = 0.005 * l;
      for (let i = 0; i < 3; i++) r += Math.abs(dot(A[i], L)) * a[3 + i] / 2 + Math.abs(dot(B[i], L)) * b[3 + i] / 2;
      return Math.abs(dot(d, L)) > r;
    };
    for (let i = 0; i < 3; i++) if (apart(A[i]) || apart(B[i])) return false;
    for (const p of A) for (const q of B) if (apart([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]])) return false;
    return true;
  },
  /** the Weld button on several parts (Roblox Studio's): a WeldConstraint for each two of them that touch or overlap, and aren't
      welded to each other already: [[Part0, Part1]] */
  pairs(ids, view) {
    const P = ids.map(id => ({ id, v: this.at(id, i => view.get(i)) })).map(p => Object.assign(p, { r: Math.hypot(p.v[3], p.v[4], p.v[5]) / 2 })).sort((a, b) => (a.v[0] - a.r) - (b.v[0] - b.r));
    const have = new Set(), key = (a, b) => (a < b ? a + ' ' + b : b + ' ' + a), out = [];
    for (const { k } of this.all(view)) if (k.p0 && k.p1) have.add(key(k.p0, k.p1));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length && P[j].v[0] - P[j].r <= P[i].v[0] + P[i].r + 0.01; j++) {
      if (!have.has(key(P[i].id, P[j].id)) && this.touch(P[i].v, P[j].v)) out.push([P[i].id, P[j].id]);
    }
    if (out.length <= WELD_MANY) return out;
    const up = new Map(), root = x => { while (up.has(x)) x = up.get(x); return x; };
    return out.filter(([a, b]) => { const x = root(a), y = root(b); if (x === y) return false; up.set(x, y); return true; });
  }
};
