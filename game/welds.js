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

const WELD_CLASSES = { Weld: 1, WeldConstraint: 1 };
const WELD_MANY = 300;          // the Weld button on many parts: a weld for each two that touch, up to this many; more: just enough to hold them all

const Welds = {
  /** the welds straight in a part (its objects), each with all its properties */
  of(v) { return Inst.kids(v).filter(k => WELD_CLASSES[k.c]).map(instFull); },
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
  /** every weld in the map: { id (the part it's in), k (it, all its properties) }; c: only that class */
  all(view, c) {
    const out = [];
    for (const [id, v] of view) if (Array.isArray(v) && v[12] && v[12].k) for (const k of this.of(v)) if (!c || k.c === c) out.push({ id, k });
    return out;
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
    const has = id => Array.isArray(now(id));
    for (const id of new Set([...view.keys(), ...ch.keys()])) {
      const v = now(id);
      if (!Array.isArray(v) || !v[12] || !v[12].k) continue;
      for (const k of this.of(v)) if (k.c === 'Weld' && this.active(k, has)) J.push({ id, k });
    }
    if (!J.length) return changes;
    const by = new Map(), add = (p, j) => { if (!by.has(p)) by.set(p, []); by.get(p).push(j); };
    for (const j of J) { add(j.k.p0, j); add(j.k.p1, j); }
    const at = v => JSON.stringify([v[0], v[1], v[2], sdOri(v) || 0]), set = new Set(), todo = [], old = id => (was0 && was0.get(id)) || view.get(id);
    for (const [id, v] of changes) if (Array.isArray(v) && by.has(id) && Array.isArray(old(id)) && at(v) !== at(old(id))) { set.add(id); todo.push(id); }
    // (from each part that's moved, out along the Welds)
    const spread = () => {
      while (todo.length) {
        const p = todo.shift();
        for (const { k } of by.get(p) || []) {
          const o = k.p0 === p ? k.p1 : k.p0;
          if (set.has(o)) continue;
          set.add(o);
          const n = this.put(now(o), now(p), k, k.p0 === p);
          if (n !== now(o)) ch.set(o, n);
          todo.push(o);
        }
      }
    };
    spread();
    const same = (a, b) => ['p0', 'p1', 'c0', 'r0', 'c1', 'r1', 'on'].every(x => JSON.stringify(a[x]) === JSON.stringify(b[x]));
    for (const { id, k } of J) {
      if (!ch.has(id)) continue;
      const was = Array.isArray(view.get(id)) ? this.of(view.get(id)).find(x => x.i === k.i) : null;
      if (was && was.c === 'Weld' && same(was, k)) continue;
      const loose = id2 => sdProps(now(id2)).a === 0, first = !(set.has(k.p1) && !set.has(k.p0)) && !(!loose(k.p1) && loose(k.p0)), from = first ? k.p0 : k.p1, to = first ? k.p1 : k.p0;
      const n = this.put(now(to), now(from), k, first);
      set.add(from); set.add(to);
      if (n !== now(to)) { ch.set(to, n); todo.push(to); spread(); }
    }
    return [...ch];
  },
  /** these parts and those joined to them by Welds, one to the next (a drag takes them all) */
  mates(ids, view) {
    const J = this.all(view, 'Weld').filter(({ k }) => this.active(k, id => Array.isArray(view.get(id))));
    if (!J.length) return ids;
    const out = new Set(ids);
    for (let more = true; more;) { more = false; for (const { k } of J) if (out.has(k.p0) !== out.has(k.p1)) { out.add(k.p0); out.add(k.p1); more = true; } }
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
    const P = ids.map(id => ({ id, v: view.get(id) })).map(p => Object.assign(p, { r: Math.hypot(p.v[3], p.v[4], p.v[5]) / 2 })).sort((a, b) => (a.v[0] - a.r) - (b.v[0] - b.r));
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
