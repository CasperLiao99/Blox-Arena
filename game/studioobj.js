/* =====================================================================
   studioobj.js — what's in a part, and what's on the screen, worked in the
   Map Studio's 3D view as parts are (their ask, 2026-12-22: "the inner
   instances in the part like Guis or like Texture Decal ... should also
   have the same things as the parts like select copy or select multiple
   and copy or drag to move"). The Explorer's side of it (rows selected,
   copied, dragged into another part) is studio.js's and studioui.js's.
     A GUI object on the screen (a ScreenGui's) is selected by a click, as
   in Roblox Studio; one on a part (a SurfaceGui's, a BillboardGui's), or
   the Decal or Texture on the face, by a double-click on it (by touch a
   double-tap): a single click there still selects the part. Selected, a GUI object is dragged
   where you want it and sized by its eight handles; it lines up with what's
   round it (Shift: it doesn't). Its Position and Size stay in the units
   they're in: one that's all Scale stays Scale, else it's the Offset.
     A Decal, a Texture, a SurfaceGui or a light with a Face, selected, is
   dragged from its face to another, of its part or of any other part.
===================================================================== */
'use strict';

const SO_NEAR = 9;                // how near a handle the pointer takes hold of it (page pixels)
const SO_MID = 0.2;               // how far from its middle (of its width and height) a press always moves one, however near a handle
const SO_SNAP = 6;                // how near another's edge or middle one lines up with it (page pixels)
const SO_FACED = ['Decal', 'Texture', 'SurfaceGui', 'SurfaceLight', 'SpotLight'];      // what's on a Face of its part
const SO_HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const SO_KEYS = ['F', 'B', 'R', 'L', 'T', 'U'];
const SO_FACE_NAMES = { F: 'Front', B: 'Back', R: 'Right', L: 'Left', T: 'Top', U: 'Bottom' };

const SdObj = {
  press: null,              // the button down on one, not moved yet: { x, y, t (what's under it), on (it was selected), add } or { x, y, st }
  drag: null,               // moved or sized: { S: [...], hd, F, p0, lines }, or a sticker's { st, to }
  over: null,               // the one the pointer's on
  laid: new Map(),          // a part's GUIs as they're laid out: 'id|its path' -> { v, gui, hits, gw, gh, tris }
  showUi: true,             // the ScreenGuis drawn over the 3D view (View, Screen UI)
  svgWas: '',

  init() {
    const cv = $('game-canvas');
    cv.addEventListener('dblclick', e => { if (Studio.on && !Studio.testing && !Input.locked && e.button === 0) this.dbl(e.clientX, e.clientY); });
  },
  reset() { this.press = this.drag = this.over = null; this.laid.clear(); this.svgWas = ''; },

  // ---------------------------------------------------------------- where a GUI is
  /** a face of part v as triangles in its own frame, each corner [where, normal, along, up]: { tris, w, h, s0, t1 }; null: none that way */
  face(v, key) {
    const fc = instFaceOf(v, key);
    if (fc === 'none') return null;
    if (fc) return { tris: fc.tris, w: fc.s1 - fc.s0, h: fc.t1 - fc.t0, s0: fc.s0, t1: fc.t1 };
    const F = INST_FACES[key] || INST_FACES.F, w = v[F.w], h = v[F.h], H = [v[3] / 2, v[4] / 2, v[5] / 2];
    const at = (s, t) => [[0, 1, 2].map(i => F.n[i] * H[i] + F.r[i] * s + F.u[i] * t), F.n, s, t];
    const A = at(-w / 2, -h / 2), B = at(w / 2, -h / 2), C = at(w / 2, h / 2), D = at(-w / 2, h / 2);
    return { tris: [[A, B, C], [A, C, D]], w, h, s0: -w / 2, t1: h / 2 };
  },
  /** a ray (o, d: in the part's own frame) on a face's triangles, from in front: { t (how far), s, u (how far along and up) }, or null */
  hitFace(fc, o, d) {
    let best = null;
    for (const [A, B, C] of fc.tris) {
      const e1 = [0, 1, 2].map(i => B[0][i] - A[0][i]), e2 = [0, 1, 2].map(i => C[0][i] - A[0][i]);
      const p = [d.y * e2[2] - d.z * e2[1], d.z * e2[0] - d.x * e2[2], d.x * e2[1] - d.y * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-12 || d.x * A[1][0] + d.y * A[1][1] + d.z * A[1][2] >= 0) continue;
      const k = [o.x - A[0][0], o.y - A[0][1], o.z - A[0][2]], a = (k[0] * p[0] + k[1] * p[1] + k[2] * p[2]) / det;
      const q = [k[1] * e1[2] - k[2] * e1[1], k[2] * e1[0] - k[0] * e1[2], k[0] * e1[1] - k[1] * e1[0]], b = (d.x * q[0] + d.y * q[1] + d.z * q[2]) / det;
      const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      if (a < -1e-4 || b < -1e-4 || a + b > 1 + 1e-4 || t <= 0 || (best && best.t <= t)) continue;
      best = { t, s: A[2] + a * (B[2] - A[2]) + b * (C[2] - A[2]), u: A[3] + a * (B[3] - A[3]) + b * (C[3] - A[3]) };
    }
    return best;
  },
  /** where a point of a face (along, up) is, in the part's own frame: in the triangle it's in, or the nearest one's plane */
  onFace(fc, s, u) {
    let best = null, bd = Infinity;
    for (const [A, B, C] of fc.tris) {
      const x1 = B[2] - A[2], y1 = B[3] - A[3], x2 = C[2] - A[2], y2 = C[3] - A[3], det = x1 * y2 - x2 * y1;
      if (Math.abs(det) < 1e-12) continue;
      const a = ((s - A[2]) * y2 - (u - A[3]) * x2) / det, b = ((u - A[3]) * x1 - (s - A[2]) * y1) / det, off = Math.max(-a, -b, a + b - 1);
      if (off >= bd) continue;
      bd = off;
      best = [0, 1, 2].map(i => A[0][i] + a * (B[0][i] - A[0][i]) + b * (C[0][i] - A[0][i]));
      if (off <= 1e-6) break;
    }
    return best;
  },
  /** a point in the world on the page: [x, y], or null (behind you) */
  page(p) {
    const q = this._p || (this._p = new THREE.Vector3());
    q.copy(p).project(World.camera);
    return q.z < 1 ? [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight] : null;
  },
  /** the path of the GUI that the object at path (in v) is in: a SurfaceGui, a BillboardGui, a ScreenGui; null: it's in none */
  guiPath(v, path) {
    const f = Inst.find(v, path);
    if (!f) return null;
    const d = f.chain.findIndex(k => INST_GUIS.includes(k.c));
    return d < 0 ? null : path.slice(0, d + 1);
  },
  /** what the GUI at gp in item id (v) is on: { b (a part, or one of a Rig's body: its faces; null: an Attachment), c, q (where that is, its turn) }. null: on
      nothing that's in the world (in storage, straight in a Model) */
  on(id, v, gp) {
    const up = gp.length > 1 ? Inst.find(v, gp.slice(0, -1)) : null;
    if (gp.length > 1 ? !up || (up.kid.c !== 'Attachment' && up.kid.c !== 'Part') : !sdIsPart(v)) return null;
    const b = Studio.attBase(v, id, gp);
    return b && { b: !up ? v : up.kid.c === 'Part' && sdIsRig(v) ? Studio.limbOf(v, gp[0]) : null, c: b.p, q: b.q };
  },
  /** the GUI at gp in item id, as it's drawn now: { gui (every property), hits (instDraw's), gw, gh (its size, its own pixels), to
      (its pixels -> the page's, or null), from (the page's -> [x, y, how far off], or null), back (its face is turned away from
      you) }; null: it isn't shown */
  frame(id, gp) {
    const v = Studio.view.get(id), z = UI.scale || 1;
    if (sdIsSvc(v) && v.u !== 'ws') {
      const s = this.showUi && Inst.screens.find(x => x.gui.i === gp[0]);
      return s ? { gui: s.gui, hits: s.hits, gw: s.w, gh: s.h, screen: true, to: (x, y) => [(x + s.x0) * z, (y + s.y0) * z], from: (X, Y) => [X / z - s.x0, Y / z - s.y0, 0] } : null;
    }
    const at = v && Inst.find(v, gp) ? this.on(id, v, gp) : null;
    if (!at) return null;
    const key = id + '|' + gp.join('/');
    let L = this.laid.get(key);
    if (!L || L.v !== v) { L = this.lay(v, gp, at.b); if (this.laid.size > 60) this.laid.clear(); this.laid.set(key, L || { v, no: true }); }
    if (!L || L.no) return null;
    if (L.stale) this.hits(L);
    const q = at.q, c = at.c.clone();
    if (L.fc) {
      const qi = q.clone().invert(), fc = L.fc;
      return { gui: L.gui, hits: L.hits, gw: L.gw, gh: L.gh, L, back: this.behind(fc, at.b),
        to: (x, y) => { const p = this.onFace(fc, fc.s0 + x / L.gw * fc.w, fc.t1 - y / L.gh * fc.h); return p && this.page(new THREE.Vector3(...p).applyQuaternion(q).add(c)); },
        from: (X, Y) => { const R = Studio.rayAt(X, Y), h = this.hitFace(fc, R.origin.clone().sub(c).applyQuaternion(qi), R.direction.clone().applyQuaternion(qi)); return h && [(h.s - fc.s0) / fc.w * L.gw, (fc.t1 - h.u) / fc.h * L.gh, h.t]; } };
    }
    // (a BillboardGui: flat to the screen, over its part or its Attachment)
    c.x += L.gui.off[0]; c.y += L.gui.off[1]; c.z += L.gui.off[2];
    const r = new THREE.Vector3(), u = new THREE.Vector3(), n = new THREE.Vector3(), [w, h] = L.gui.sz;
    World.camera.matrixWorld.extractBasis(r, u, n);
    return { gui: L.gui, hits: L.hits, gw: L.gw, gh: L.gh, L,
      to: (x, y) => this.page(c.clone().addScaledVector(r, (x / L.gw - 0.5) * w).addScaledVector(u, (0.5 - y / L.gh) * h)),
      from: (X, Y) => { const R = Studio.rayAt(X, Y), p = R.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), new THREE.Vector3()); if (!p) return null; const t = p.distanceTo(R.origin); p.sub(c); return [(p.dot(r) / w + 0.5) * L.gw, (0.5 - p.dot(u) / h) * L.gh, t]; } };
  },
  /** is all of a face (of part v) turned away from the camera */
  behind(fc, v) {
    const e = World.camera.position.clone().sub(new THREE.Vector3(v[0], v[1], v[2])).applyQuaternion(sdQuat(v, new THREE.Quaternion()).invert());
    return !fc.tris.some(([A]) => (e.x - A[0][0]) * A[1][0] + (e.y - A[0][1]) * A[1][1] + (e.z - A[0][2]) * A[1][2] > 0);
  },
  /** the GUI at gp in item v laid out: { v, gui, gw, gh, hits, fc (a SurfaceGui: its face of b, the part it's on) } */
  lay(v, gp, b) {
    const f = Inst.find(v, gp), inside = f && f.gui ? f.gui.c : 'part', gui = f && instCleanList([f.kid], inside)[0];
    if (!gui || gui.on === false) return null;
    const L = { v, gui, hits: [], fc: null };
    let w, h;
    if (gui.c === 'SurfaceGui') { L.fc = b && this.face(b, gui.face); if (!L.fc) return null; w = L.fc.w; h = L.fc.h; } else [w, h] = gui.sz;
    [L.gw, L.gh] = Inst.guiPx(gui, w, h);
    this.hits(L);
    return L;
  },
  hits(L) {
    const cv = this._cv || (this._cv = document.createElement('canvas')), k = Math.min(1, 512 / Math.max(L.gw, L.gh));
    cv.width = Math.max(1, Math.round(L.gw * k)); cv.height = Math.max(1, Math.round(L.gh * k));
    L.hits = []; L.stale = false;
    instDraw(cv.getContext('2d'), cv.width, cv.height, L.gui, cv.width / L.gw, cv.height / L.gh, null, L.hits);
  },

  // ---------------------------------------------------------------- what's under the pointer, what's selected
  /** can you see it (a Frame that's only there to hold others isn't in the way of what's behind it) */
  seen(o) { return o.bt < 1 || (INST_TEXTS.includes(o.c) && !!(o.t || o.ph)) || (INST_IMGS.includes(o.c) && o.img !== 'none') || o.c === 'ViewportFrame' || o.c === 'VideoFrame' || !!instMod(o, 'UIStroke'); },
  /** an object of a GUI (its hit) as the Studio knows it: its path from the item */
  pathOf(gp, h) { const p = []; for (let x = h; x; x = x.up) p.unshift(x.o.i); return gp.concat(p); },
  /** the GUI objects at (x, y) on the page, the front one first: the screen's, else those in the part's GUI that what's selected is
      in: [{ id, path, gp, F, h }] */
  at(x, y) {
    const out = [], S = this.showUi ? Studio.svc('sgui') : null;
    const add = (id, gp, F) => { const p = F && F.from(x, y); if (p) for (const h of Guis.under(F.hits, p[0], p[1])) if (this.seen(h.o)) out.push({ id, path: this.pathOf(gp, h), gp, F, h }); };
    if (S) for (let i = Inst.screens.length - 1; i >= 0; i--) { const gp = [Inst.screens[i].gui.i]; add(S[0], gp, this.frame(S[0], gp)); }
    if (out.length) return out;
    const ob = Studio.objNow(), id = ob && Studio.obj.id, gp = ob && !(sdIsSvc(ob.v) && ob.v.u !== 'ws') ? this.guiPath(ob.v, Studio.obj.path) : null, F = gp && this.frame(id, gp), p = F && F.from(x, y);
    if (!p) return out;
    // (not through a part in front of it)
    const f = F.gui.top ? null : this.faceAt(x, y);
    if (!(f && f.id !== id && f.t < p[2] - 0.05)) add(id, gp, F);
    return out;
  },
  /** the GUI objects selected that are drawn, the one Properties shows first; not those in another that's selected (tops) */
  sel(tops) {
    const out = [], P = Studio.obj ? Studio.obj.id + '|' + Studio.obj.path.join('/') : '';
    for (const o of tops ? Studio.objTops() : Studio.objList()) {
      const v = Studio.view.get(o.id), gp = this.guiPath(v, o.path);
      if (!gp || gp.length === o.path.length) continue;
      const F = this.frame(o.id, gp), h = F && !F.back && this.hitOf(F, gp, o.path);
      if (h) out.push({ id: o.id, path: o.path, gp, F, h, first: o.id + '|' + o.path.join('/') === P });
    }
    return out.sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0));
  },
  hitOf(F, gp, path) { const i = path[path.length - 1], k = path.join('/'); return F.hits.find(x => x.o.i === i && this.pathOf(gp, x).join('/') === k) || null; },
  same(a, b) { return a.id === b.id && a.path.join('/') === b.path.join('/'); },
  /** a point of an object's box (0 to 1 across and down) on the page */
  spot(a, fx, fy) { const { r, m } = a.h, x = r.x + r.w * fx, y = r.y + r.h * fy; return a.F.to(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]); },
  /** the layout that places it (a UIListLayout...), or null: then it's where its Position says */
  laidBy(a) { const par = a.h.up ? a.h.up.o : a.F.gui; return (par.k || []).find(k => INST_LAYOUTS.includes(k.c)) || null; },
  handleAt(a, x, y) {
    if (!a) return null;
    // (its middle always moves it: on a small one the handles reach right across)
    const g = a.F.from(x, y), r = a.h.r, q = g && instBack(a.h.m, g[0], g[1]);
    if (q && Math.abs(q[0] - r.x - r.w / 2) < r.w * SO_MID && Math.abs(q[1] - r.y - r.h / 2) < r.h * SO_MID) return null;
    let best = null, bd = SO_NEAR * (Studio.touchUi() ? 2 : 1);          // (a finger's wider)
    for (const [hx, hy] of SO_HANDLES) { const p = this.spot(a, (hx + 1) / 2, (hy + 1) / 2), d = p ? Math.hypot(p[0] - x, p[1] - y) : 99; if (d < bd) { bd = d; best = [hx, hy]; } }
    return best;
  },
  /** the face of a part under the pointer: { id, v, key }, or null */
  faceAt(x, y) {
    const id = Studio.pick(x, y), v = id && Studio.view.get(id);
    if (!sdIsPart(v)) return null;
    const R = Studio.rayAt(x, y), qi = sdQuat(v, new THREE.Quaternion()).invert(), o = R.origin.clone().sub(new THREE.Vector3(v[0], v[1], v[2])).applyQuaternion(qi), d = R.direction.clone().applyQuaternion(qi);
    let best = null;
    for (const key of SO_KEYS) { const fc = this.face(v, key), h = fc && this.hitFace(fc, o, d); if (h && (!best || h.t < best.t)) best = { id, v, key, fc, t: h.t }; }
    return best;
  },
  /** what's selected that's on a Face of its part (a Decal, a SurfaceGui...): it, its part, its face; null: something else is */
  sticker() {
    const ob = Studio.objNow();
    return ob && sdIsPart(ob.v) && Studio.obj.path.length === 1 && SO_FACED.includes(ob.kid.c) ? { id: Studio.obj.id, path: Studio.obj.path.slice(), face: instFull(ob.kid).face, c: ob.kid.c } : null;
  },

  // ---------------------------------------------------------------- the pointer (studio.js's, asked first)
  /** the button down there: true, it's on one of these (a handle, a GUI object, a sticker's face), not the parts' to take */
  down(e) {
    const x = e.clientX, y = e.clientY, S = this.sel(), hd = this.handleAt(S[0], x, y), add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (hd) { this.begin(S.slice(0, 1), hd, x, y); return true; }          // (Shift on one: no lining up)
    const L = this.at(x, y);
    if (L.length) {
      // (Alt held: the one behind the one that's selected, Roblox Studio's; round again after the last)
      const i = L.findIndex(a => S.some(b => this.same(a, b)));
      this.press = { x, y, t: L[e.altKey && i >= 0 ? (i + 1) % L.length : 0], on: i >= 0, add };
      if (e.altKey) e.preventDefault();
      return true;
    }
    const st = add ? null : this.sticker(), f = st && this.faceAt(x, y);
    if (f && f.id === st.id && f.key === st.face) { this.press = { x, y, st }; return true; }
    return false;
  },
  /** the pointer moved: true, it has hold of one of these */
  move(e) {
    const x = e.clientX, y = e.clientY, P = this.press;
    if (this.drag) { this.dragTo(x, y, e.shiftKey); return true; }
    if (!P) return false;
    if (Math.hypot(x - P.x, y - P.y) < 4) return true;
    this.press = null;
    if (P.st) { this.drag = { st: P.st, to: null }; this.dragTo(x, y); return true; }
    if (!P.on) Studio.selectObj(P.t.id, P.t.path);
    this.begin(this.sel(true), null, P.x, P.y);
    if (this.drag) this.dragTo(x, y, e.shiftKey);
    return true;
  },
  up(e) {
    if (this.drag) { this.end(); return true; }
    const P = this.press;
    if (!P) return false;
    this.press = null;
    if (e.type === 'pointercancel') return true;
    // (a click: the front one there; on a sticker's face: its part, as any click on a part)
    if (P.st) Studio.select([Studio.topOf(P.st.id)]); else if (P.add) Studio.toggle(P.t.id, P.t.path); else Studio.selectObj(P.t.id, P.t.path);
    return true;
  },
  /** nothing held: what the pointer's on lit, and the cursor it gets; true: a GUI object (no part behind it lit) */
  hover(x, y) {
    const S = this.sel(), hd = this.handleAt(S[0], x, y), L = hd ? [] : this.at(x, y), a = L[0] || null;
    this.over = a;
    let cur = '';
    if (hd) { const p = this.spot(S[0], (hd[0] + 1) / 2, (hd[1] + 1) / 2), c = this.spot(S[0], 0.5, 0.5), t = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI; cur = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round(((t % 180) + 180) % 180 / 45) % 4]; }
    else if (a) { if (L.some(b => S.some(s => this.same(s, b)))) cur = 'move'; }
    else { const st = this.sticker(), f = st && this.faceAt(x, y); if (f && f.id === st.id && f.key === st.face) cur = 'grab'; }
    if (this.curWas !== cur) { this.curWas = cur; $('game-canvas').style.cursor = cur; }
    return !!(hd || a);
  },
  /** the pointer's off the 3D view (on a panel) */
  off() { this.over = null; if (this.curWas) { this.curWas = ''; $('game-canvas').style.cursor = ''; } },
  // (touch: a tap selects one on the screen, as a click; a finger down on the one that's selected, or its handle, drags it)
  tap(x, y, multi) {
    const a = this.at(x, y)[0];
    if (!a) return false;
    if (multi) Studio.toggle(a.id, a.path); else Studio.selectObj(a.id, a.path);
    return true;
  },
  tDown(x, y) {
    const S = this.sel(), hd = this.handleAt(S[0], x, y);
    if (!hd && !this.at(x, y).some(a => S.some(b => this.same(a, b)))) {
      // (on the face the selected Decal, Texture... is on: it's dragged to another)
      const st = this.sticker(), f = st && this.faceAt(x, y);
      if (!f || f.id !== st.id || f.key !== st.face) return false;
      this.drag = { st, to: null };
      return true;
    }
    this.begin(hd ? S.slice(0, 1) : this.sel(true), hd, x, y);
    return !!this.drag;
  },
  /** a double-click (by touch a double-tap): what's on the part there: the GUI object, else the SurfaceGui, else the Decal or the
      Texture on that face; a BillboardGui's object in front of it all. true: there was one */
  dbl(x, y) {
    if (this.showUi && this.at(x, y).some(a => a.F.screen)) return false;
    const near = [];
    for (const [id, v] of Studio.view) {
      if (sdIsSvc(v) && v.u !== 'ws') continue;
      const walk = (list, path) => { for (const k of list || []) { if (k.c === 'BillboardGui') { const gp = path.concat(k.i), F = this.frame(id, gp), p = F && F.from(x, y), h = p && Guis.under(F.hits, p[0], p[1]).find(q => this.seen(q.o)); if (h) near.push({ t: p[2], id, path: this.pathOf(gp, h) }); } else if (k.k && (k.c === 'Attachment' || (k.c === 'Part' && sdIsRig(v)))) walk(k.k, path.concat(k.i)); } };
      walk(Inst.kids(v), []);
    }
    const f = this.faceAt(x, y);
    near.sort((a, b) => a.t - b.t);
    if (near.length && !(f && f.t < near[0].t - 0.05)) { Studio.selectObj(near[0].id, near[0].path); return true; }
    if (!f) return false;
    const kids = Inst.kids(f.v), on = kids.filter(k => SO_FACED.slice(0, 3).includes(k.c) && instFull(k).face === f.key), guis = on.filter(k => k.c === 'SurfaceGui').reverse();
    for (const g of guis) {
      const F = this.frame(f.id, [g.i]), p = F && F.from(x, y), h = p && Guis.under(F.hits, p[0], p[1]).find(q => this.seen(q.o));
      if (h) { Studio.selectObj(f.id, this.pathOf([g.i], h)); return true; }
    }
    const one = guis[0] || on.sort((a, b) => (b.z || 0) - (a.z || 0))[0];
    if (one) Studio.selectObj(f.id, [one.i]);
    return !!one;
  },

  // ---------------------------------------------------------------- moved, sized
  /** the room an object's Position and Size are measured in (its parent's, less its UIPadding; a ScrollingFrame's canvas): [w, h] */
  room(a) {
    const up = a.h.up, par = up ? up.o : a.F.gui, gs = up ? null : instMod(par, 'UIScale'), S = up ? up.S : gs ? gs.s : 1;
    let w = up ? up.r.w : a.F.gw, h = up ? up.r.h : a.F.gh;
    if (up && up.bars) { w += up.bars.mx * S; h += up.bars.my * S; }
    const pad = instMod(par, 'UIPadding');
    return pad ? [Math.max(1, w - instUd(pad.pl, w, S) - instUd(pad.pr, w, S)), Math.max(1, h - instUd(pad.pt, h, S) - instUd(pad.pb, h, S))] : [Math.max(1, w), Math.max(1, h)];
  },
  /** hold of these (S: sel's), by handle hd or (null) to move them, from (x, y) */
  begin(S, hd, x, y) {
    const by = S[0] && this.laidBy(S[0]);
    S = hd ? S : S.filter(a => !this.laidBy(a));
    if (!S.length) { if (by) UI.toast(`Its ${by.c} places it: change its LayoutOrder, or the layout.`); return; }
    const F = S[0].F, p0 = F.from(x, y);
    if (!p0) return;
    const gs = instMod(F.gui, 'UIScale');
    this.drag = { hd, F, p0, lines: [], moved: false, S: S.filter(a => a.F.gui === F.gui).map(a => {
      const o = a.h.o, up = a.h.up;
      return Object.assign(a, { o, pos: o.pos.slice(), size: o.size.slice(), r: Object.assign({}, a.h.r), pm: up ? up.m : INST_M0, m: a.h.m, k: up ? up.S : gs ? gs.s : 1, own: a.h.r.own || 1, C: this.room(a) });
    }) };
    const A = this.drag.S[0], sib = F.hits.filter(h => h.up === A.h.up && !this.drag.S.some(b => b.h === h));
    // (what it can line up with: its parent's edges and middle, the others' in it)
    const box = A.h.up ? A.h.up.r : { x: 0, y: 0, w: F.gw, h: F.gh }, L = [[], []];
    for (const r of [box].concat(sib.filter(h => !h.o.rot).map(h => h.r))) { L[0].push(r.x, r.x + r.w / 2, r.x + r.w); L[1].push(r.y, r.y + r.h / 2, r.y + r.h); }
    this.drag.snaps = A.o.rot || (A.h.up && A.h.up.o.rot) ? null : L;
  },
  dragTo(x, y, free) {
    const D = this.drag;
    if (D.st) { const f = this.faceAt(x, y); D.to = f && (f.id !== D.st.id || f.key !== D.st.face) ? f : null; D.at = [x, y]; D.moved = true; return; }
    const p = D.F.from(x, y);
    if (!p) return;
    let d = [p[0] - D.p0[0], p[1] - D.p0[1]];
    const A = D.S[0], turn = (m, v) => [m[0] * v[0] + m[1] * v[1], m[2] * v[0] + m[3] * v[1]], put = (v, i, px, room, k) => { if (v[i * 2] !== 0 && v[i * 2 + 1] === 0) v[i * 2] = Math.round((v[i * 2] + px / room) * 1000) / 1000; else v[i * 2 + 1] = Math.round(v[i * 2 + 1] + px / k); };
    D.lines = [];
    // (page pixels a GUI pixel is there: how near "near" is)
    const e0 = D.F.to(p[0], p[1]), e1 = D.F.to(p[0] + 10, p[1]), z = e0 && e1 ? Math.max(0.02, Math.hypot(e1[0] - e0[0], e1[1] - e0[1]) / 10) : 1, near = SO_SNAP / z;
    const snap = (i, own) => {
      if (free || !D.snaps) return 0;
      let best = 0, bd = near;
      for (const l of D.snaps[i]) for (const q of own) if (Math.abs(l - q) < Math.abs(bd)) { bd = Math.abs(l - q); best = l - q; D.lines[i] = l; }
      return best;
    };
    if (!D.hd) {
      const l = turn(A.pm, d), r = A.r;
      const sx = snap(0, [r.x + l[0], r.x + l[0] + r.w / 2, r.x + l[0] + r.w]), sy = snap(1, [r.y + l[1], r.y + l[1] + r.h / 2, r.y + l[1] + r.h]);
      d = [d[0] + A.pm[0] * sx + A.pm[2] * sy, d[1] + A.pm[1] * sx + A.pm[3] * sy];
      for (const a of D.S) { const q = turn(a.pm, d), pos = a.pos.slice(); put(pos, 0, q[0], a.C[0], a.k); put(pos, 1, q[1], a.C[1], a.k); a.o.pos = pos; }
    } else {
      const [hx, hy] = D.hd, l = turn(A.m, d), r = A.r;
      if (hx) l[0] += snap(0, [hx > 0 ? r.x + r.w + l[0] : r.x + l[0]]);
      if (hy) l[1] += snap(1, [hy > 0 ? r.y + r.h + l[1] : r.y + l[1]]);
      let w = Math.max(1, r.w + hx * l[0]), h = Math.max(1, r.h + hy * l[1]);
      if (free && hx && hy && r.w > 0 && r.h > 0) { const k = Math.max(w / r.w, h / r.h); w = r.w * k; h = r.h * k; }          // (Shift on a corner: the same shape)
      // (the side away from the handle stays put, however it's turned and wherever its AnchorPoint is)
      const t = (A.o.rot || 0) * Math.PI / 180, sx = hx * (w - r.w) / 2, sy = hy * (h - r.h) / 2, cx = Math.cos(t) * sx - Math.sin(t) * sy, cy = Math.sin(t) * sx + Math.cos(t) * sy;
      const mx = cx + (A.o.ap[0] - 0.5) * (w - r.w), my = cy + (A.o.ap[1] - 0.5) * (h - r.h), pos = A.pos.slice(), size = A.size.slice();
      if (!this.laidBy(A)) { put(pos, 0, mx, A.C[0], A.k); put(pos, 1, my, A.C[1], A.k); }
      if (hx) put(size, 0, (w - r.w) / A.own, A.o.sct === 'yy' ? A.C[1] : A.C[0], A.k);
      if (hy) put(size, 1, (h - r.h) / A.own, A.o.sct === 'xx' ? A.C[0] : A.C[1], A.k);
      A.o.pos = pos; A.o.size = size;
      D.tip = `${Math.round(w / A.k)} × ${Math.round(h / A.k)}`; D.at = [x, y];
    }
    D.moved = true;
    this.show();
  },
  /** what's being dragged drawn where it is now (yours only, till it's let go) */
  show() {
    const D = this.drag;
    if (D.F.screen) { Inst.screenDirty = true; return; }
    D.F.L.stale = true;
    const ids = new Map(D.S.map(a => [a.o.i, a.o]));
    D.tex = D.tex || new Map();
    for (const e of Inst.tex.values()) {
      let any = false;
      const was = D.tex.get(e) || [], first = !D.tex.has(e);
      const walk = l => { for (const k of l || []) { const o = ids.get(k.i); if (o) { if (first) was.push([k, k.pos, k.size]); k.pos = o.pos; k.size = o.size; any = true; } walk(k.k); } };
      walk(e.gui && e.gui.k);
      if (any) { D.tex.set(e, was); e.draw(); e.tex.needsUpdate = true; }
    }
  },
  /** the pictures it was drawn on, as they were (another sign just the same has the same one: instances.js texFor) */
  unshow(D) {
    const live = new Set(Inst.tex.values());
    for (const [e, was] of D.tex || []) { for (const [k, pos, size] of was) { k.pos = pos; k.size = size; } if (live.has(e)) { e.draw(); e.tex.needsUpdate = true; } }
  },
  /** let go: one edit, one Undo */
  end() {
    const D = this.drag, vals = new Map(), cur = id => vals.get(id) || Studio.view.get(id);
    this.drag = null;
    if (D.st) {
      if (!D.to) return;
      const { id, key } = D.to, got = [];
      for (const o of Studio.objTops()) {
        const f = Inst.find(cur(o.id), o.path);
        if (!f || o.path.length > 1 || !SO_FACED.includes(f.kid.c) || !sdIsPart(cur(o.id))) continue;
        if (o.id === id) { vals.set(id, Inst.withKid(cur(id), o.path, k => Object.assign(k, { face: key }))); got.push({ id, path: o.path }); continue; }
        const kid = Object.assign(Inst.kids(cur(id)).some(x => x.i === f.kid.i) ? instFresh(f.kid) : JSON.parse(JSON.stringify(f.kid)), { face: key }), n = Inst.withAdded(cur(id), [], kid);
        if (!n) { UI.toast(`That's full: ${INST_MAX} objects in one thing at most.`); continue; }
        vals.set(o.id, Inst.withKid(cur(o.id), o.path, () => null)); vals.set(id, n);
        got.push({ id, path: [kid.i] });
      }
      if (!got.length) return;
      Studio.put([...vals]);
      Studio.selectObjs(got);
      StudioUI.out(`Moved ${got.length === 1 ? 'the ' + D.st.c : got.length + ' objects'} to ${sduNameOf(Studio.view.get(id))}'s ${SO_FACE_NAMES[key]}.`);
      Sfx.play('click', 0.4);
      return;
    }
    if (!D.moved) return;
    for (const a of D.S) vals.set(a.id, Inst.withKid(cur(a.id), a.path, k => Object.assign(k, { pos: a.o.pos.slice(), size: a.o.size.slice() })));
    const ch = [...vals].filter(([id, n]) => JSON.stringify(n) !== JSON.stringify(Studio.view.get(id)));
    if (ch.length) { Studio.put(ch); Studio.rebuild(); StudioUI.renderProps(true); Sfx.play('click', 0.35); }          // (drawn at once: no frame of where it was)
    this.unshow(D);
  },
  /** Esc as one's dragged: as it was */
  cancel() {
    const D = this.drag;
    if (!D && !this.press) return false;
    this.press = null;
    if (D && D.S) { for (const a of D.S) { a.o.pos = a.pos; a.o.size = a.size; } if (D.moved) { this.show(); this.unshow(D); } }
    this.drag = null;
    return true;
  },
  /** the arrows with GUI objects selected (the 3D view pressed last): a pixel that way, ten with Shift; true: done */
  nudge(code, shift) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code], S = d ? this.sel(true).filter(a => !this.laidBy(a)) : [];
    if (!S.length) return false;
    const n = shift ? 10 : 1, vals = new Map();
    for (const a of S) vals.set(a.id, Inst.withKid(vals.get(a.id) || Studio.view.get(a.id), a.path, k => { const p = (k.pos || a.h.o.pos).slice(); p[1] += d[0] * n; p[3] += d[1] * n; k.pos = p; return k; }));
    Studio.put([...vals]);
    StudioUI.renderProps(true);
    return true;
  },

  // ---------------------------------------------------------------- drawn: lines round what's selected, its handles (each frame)
  /** a face of part v, round its edges, on the page: a box's four corners, a triangle's three, or a point every so often round a
      curved one */
  outline(fc, v) {
    const q = sdQuat(v, new THREE.Quaternion()), c = new THREE.Vector3(v[0], v[1], v[2]), out = [];
    // (the edges only one of its triangles has, one after another)
    const key = p => p[0].map(n => Math.round(n * 1e4)).join(), E = new Set(), at = new Map();
    for (const t of fc.tris) for (let i = 0; i < 3; i++) { const a = key(t[i]), b = key(t[(i + 1) % 3]); at.set(a, t[i][0]); if (!E.delete(b + '|' + a)) E.add(a + '|' + b); }
    const next = new Map([...E].map(e => e.split('|')));
    let k = next.keys().next().value;
    for (let n = 0; k !== undefined && n < 400; n++) { const p = this.page(new THREE.Vector3(...at.get(k)).applyQuaternion(q).add(c)); if (p) out.push(p); const j = next.get(k); next.delete(k); k = j; }
    return out;
  },
  draw() {
    const el = StudioUI.el && StudioUI.el.querySelector('.sd-gsv');
    if (!el) return;
    const z = UI.scale || 1, D = this.drag, n = v => (v / z).toFixed(1), ring = a => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => this.spot(a, x, y));
    const poly = (P, cls) => (P.every(Boolean) ? `<polygon class="${cls}" points="${P.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}"/>` : '');
    let h = '';
    if (Studio.obj || (Studio.objs || []).length || this.over) {
      const S = this.sel(), o = this.over;
      if (o && !D) {
        // (drawn again since the pointer moved, or gone: where it is now)
        const F = Studio.view.has(o.id) && this.frame(o.id, o.gp), at = F && this.hitOf(F, o.gp, o.path);
        if (!at) this.over = null; else if (!S.some(a => this.same(a, o))) h += poly(ring(Object.assign(o, { F, h: at })), 'ov');
      }
      for (const a of S) h += poly(ring(a), 'on');
      // (what's on a face, a Decal, a SurfaceGui: that face)
      for (const s of Studio.objList()) {
        const v = Studio.view.get(s.id), f = s.path.length === 1 && sdIsPart(v) && Inst.find(v, s.path), fc = f && SO_FACED.includes(f.kid.c) && !(D && D.to) && this.face(v, instFull(f.kid).face);
        if (fc && !this.behind(fc, v)) h += poly(this.outline(fc, v), 'on');
      }
      if (S.length && !D) for (const [hx, hy] of SO_HANDLES) { const p = this.spot(S[0], (hx + 1) / 2, (hy + 1) / 2); if (p) h += `<rect class="hd" x="${n(p[0] - 3.5 * z)}" y="${n(p[1] - 3.5 * z)}" width="7" height="7"/>`; }
    }
    if (D && D.S) {
      const a = D.S[0], r = a.h.up ? a.h.up.r : { x: 0, y: 0, w: D.F.gw, h: D.F.gh }, m = a.pm, to = (x, y) => D.F.to(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
      const seg = (p, q) => { if (p && q) h += `<line class="sn" x1="${n(p[0])}" y1="${n(p[1])}" x2="${n(q[0])}" y2="${n(q[1])}"/>`; };
      if (D.lines[0] !== undefined) seg(to(D.lines[0], r.y), to(D.lines[0], r.y + r.h));
      if (D.lines[1] !== undefined) seg(to(r.x, D.lines[1]), to(r.x + r.w, D.lines[1]));
    }
    // (a sticker on the move: the face it'd go on)
    if (D && D.st && D.to) {
      h += poly(this.outline(D.to.fc, D.to.v), 'fc');
    }
    if (h !== this.svgWas) { this.svgWas = h; el.innerHTML = h; }
    const tip = D && (D.tip || (D.st && (D.to ? SO_FACE_NAMES[D.to.key] : 'Drop it on a face'))) || null;
    if (tip || this.tipOn) { this.tipOn = !!tip; StudioUI.tipAt(tip, D && D.at ? D.at[0] : 0, D && D.at ? D.at[1] : 0); }
  }
};
