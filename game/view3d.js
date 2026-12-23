/* =====================================================================
   view3d.js — Cameras, and the 3D a ViewportFrame draws (their ask,
   2026-12-22: "also add new instance "Camera" class which can work with
   ViewportFrame or Thumbnail camera like roblox studio").
     A Camera in the Workspace is a part whose ClassName is that (studio.js
   SD_CLASSES), never drawn in the game; one named ThumbnailCamera is where
   the map's picture is taken from (ui.js makeMapThumb), as Roblox names a
   Model's.
     Parts, Models, Folders and Cameras in a ViewportFrame (or in a
   WorldModel, a Model or a Folder in one) are objects of it (instances.js's
   schema, t: 3d), as Roblox Studio keeps them: out of the Workspace, drawn
   only there, by its CurrentCamera, lit by its own Ambient and LightColor,
   no shadows. In ReplicatedStorage or ServerStorage (2026-12-22) they are the
   same objects, drawn nowhere till a script puts a copy in the Workspace. toObj and toItems turn one into the other when the Explorer's
   rows are dragged in or out (studio.js into3d, out3d).
   ===================================================================== */
'use strict';

const V3_KINDS = ['Part', 'Camera', 'Model', 'Folder', 'WorldModel'];      // what can be in one
const V3_HOLD = ['ViewportFrame', 'WorldModel', 'Model', 'Folder'];        // what they can be in
const V3_CAM = [0.5, 0.36, 0.6, '#2b2f38', 'smooth', false, 0];            // a Workspace Camera's part: its size, colour, material...
const V3_IN = { Part: 'block', Camera: 'cam', Model: 'model', Folder: 'folder' };      // Insert Object's, in the Workspace: studio.js insert's names
const V3_NO = 'Only parts, Models, Folders and Cameras go there (no rigs, starts, QueuePads, QueueScreens or RangeDoors).';

const View3D = {
  // ---------------------------------------------------------------- a Workspace's item as an object, and back
  /** can this item be in a ViewportFrame: a part (not one of the game's own kinds: a QueuePad...), a Camera, a Model, a Folder */
  can(v) { return sdIsGroup(v) || (sdIsPart(v) && (!sdProps(v).cn || isCam(v))); },
  /** the item id (of items, a map; cm: what's in each Model and Folder) as an object, all that's in it with it; null: it can't be one */
  toObj(id, items, cm) {
    const v = items.get(id);
    if (!this.can(v)) return null;
    if (sdIsGroup(v)) {
      const k = (cm.get(id) || []).map(c => this.toObj(c, items, cm)).concat(JSON.parse(JSON.stringify(v.k || []))), o = { i: id, c: v.g === 'm' ? 'Model' : 'Folder', n: v.n };
      if (k.includes(null)) return null;
      if (v.pp) o.pp = v.pp;
      if (v.sc) o.sc = v.sc;
      if (v.o) o.ori = v.o.slice();
      if (k.length) o.k = k;
      return o;
    }
    const p = sdProps(v), o = { i: id, c: 'Part', pos: v.slice(0, 3), ori: (sdOri(v) || [0, 0, 0]).slice() };
    if (v[10]) o.n = v[10];
    if (isCam(v)) { o.c = 'Camera'; if (p.fov) o.fov = p.fov; return o; }
    Object.assign(o, { sz: v.slice(3, 6), col: v[6], mat: v[7], cc: v[8], shp: p.s || v[9] || 'block', tr: partTr(v, p), rf: p.r || 0, cs: p.cs !== 0, anc: p.a !== 0, lk: !!p.l });
    if (Array.isArray(p.k)) o.k = JSON.parse(JSON.stringify(p.k));
    return o;
  },
  /** an object as the part it is (world.js's), or a Camera's */
  part(o) {
    const f = instFull(o), ori = f.ori.some(x => x !== 0) ? f.ori.slice() : 0;
    if (o.c === 'Camera') return [...f.pos, ...V3_CAM, f.n || 'Camera', ori, Object.assign({ cn: 'Camera', cs: 0 }, f.fov !== 70 ? { fov: f.fov } : {})];
    const p = { t: f.tr }, ramp = /^[+-][xz]$/.test(f.shp) ? f.shp : 0;
    if (!ramp && f.shp !== 'block') p.s = f.shp;
    if (f.rf > 0) p.r = f.rf;
    if (!f.cs) p.cs = 0;
    if (!f.anc) p.a = 0;
    if (f.lk) p.l = 1;
    if (Array.isArray(f.k) && f.k.length) p.k = f.k;
    return [...f.pos, ...f.sz, f.col, f.mat, f.cc, ramp, f.n || '', ori, p];
  },
  /** objects as the Workspace's items, in pid (a Model or a Folder; null: the Workspace): { list: [[id, item]], roots }. used(id): is
      it taken (then it gets a new one, and what went by it goes by that); so does a part of a Rig's body (its id is its name) */
  toItems(objs, pid, used) {
    const list = [], ids = new Map(), mine = new Set();
    const walk = (x, p) => {
      const id = used(x.i) || mine.has(x.i) || RIG_ROLE[x.i] !== undefined ? sdNewId() : x.i;
      ids.set(x.i, id); mine.add(id);
      if (x.c === 'Part' || x.c === 'Camera') { list.push([id, sdWithParent(sdWithProps(this.part(x), {}), p)]); return id; }
      const f = instFull(x), g = { g: x.c === 'Folder' ? 'f' : 'm', n: x.n || x.c };
      if (p) g.p = p;
      if (g.g === 'm') { if (f.pp) g.pp = f.pp; if (f.sc && f.sc !== 1) g.sc = f.sc; if (f.ori && f.ori.some(a => a !== 0)) g.o = f.ori.slice(); }
      const own = (x.k || []).filter(k => !V3_KINDS.includes(k.c));          // (a Script in a Model: with it)
      if (own.length) g.k = instPackList(own, 'grp');
      list.push([id, g]);
      for (const k of x.k || []) if (V3_KINDS.includes(k.c)) walk(k, id);
      return id;
    };
    const roots = objs.map(o => walk(o, pid || null));
    for (const e of list) {
      if (sdIsGroup(e[1])) { if (e[1].pp) { if (ids.has(e[1].pp)) e[1].pp = ids.get(e[1].pp); else delete e[1].pp; } }
      else if (Welds.of(e[1]).length) e[1] = sdWithProps(e[1], { k: instRefs(JSON.parse(JSON.stringify(sdProps(e[1]).k)), ids, true) });
    }
    return { list, roots };
  },

  // ---------------------------------------------------------------- its picture
  shots: new Map(),         // a ViewportFrame's id -> { key, cv }: its picture as last drawn
  sets: new Map(),          // its parts (their JSON) -> { grp, objs }: built, the last few kept (a Camera moved: the same parts)
  /** the parts in a list of objects, its Models', Folders' and WorldModels' too */
  parts(list, out) {
    for (const k of list || []) { if (k.c === 'Part') out.push(this.part(k)); else if (k.c !== 'Camera' && k.k) this.parts(k.k, out); }
    return out;
  },
  /** the Cameras in it, however deep */
  cams(list, out) { for (const k of list || []) { if (k.c === 'Camera') out.push(k); else if (k.k && V3_KINDS.includes(k.c)) this.cams(k.k, out); } return out; },
  /** a ViewportFrame's CurrentCamera: { pos, ori, fov }: one in it, or one in the Workspace; null: none (Roblox's then: at 0, 0, 0,
      looking along -Z, 70 degrees) */
  camOf(o) {
    if (RbxGame.on) { const c = RbxGame.camAt(o); if (c !== undefined) return c; }          // (a script's own Camera, wherever it is)
    if (!o.cam) return null;
    const c = this.cams(o.k, []).find(k => k.i === o.cam);
    if (c) return instFull(c);
    const v = typeof Studio !== 'undefined' && Studio.on ? Studio.view.get(o.cam) : null;
    if (v) return isCam(v) ? { pos: v.slice(0, 3), ori: sdOri(v) || [0, 0, 0], fov: sdProps(v).fov || 70 } : null;
    const w = World.def && Array.isArray(World.def.cams) && World.def.cams.find(x => x[0] === o.cam);
    return w ? { pos: w.slice(1, 4), ori: Array.isArray(w[4]) ? w[4] : [0, 0, 0], fov: w[5] || 70 } : null;
  },
  /** a Camera that has all of these parts in its picture (asp: how wide it is to its height), from in front, to the right and a little above */
  fit(list, asp) {
    const P = this.parts(list, []);
    if (!P.length) return null;
    const pts = [], q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (const b of P) { instQuat(b[11], q); for (const [x, y, z] of [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]]) pts.push(v.set(x * b[3] / 2, y * b[4] / 2, z * b[5] / 2).applyQuaternion(q).add(new THREE.Vector3(b[0], b[1], b[2])).clone()); }
    const bx = new THREE.Box3().setFromPoints(pts), c = bx.getCenter(new THREE.Vector3()), ori = [-20, 150, 0], fov = 50, qc = instQuat(ori), qi = qc.clone().invert();
    const ty = Math.tan(fov * Math.PI / 360), tx = ty * (asp || 1);
    let d = 0;
    for (const p of pts) { v.copy(p).sub(c).applyQuaternion(qi); d = Math.max(d, Math.abs(v.y) / ty + v.z, Math.abs(v.x) / tx + v.z); }
    const at = new THREE.Vector3(0, 0, d * 1.1).applyQuaternion(qc).add(c), r = x => Math.round(x * 1000) / 1000;
    return { pos: [r(at.x), r(at.y), r(at.z)], ori, fov };
  },
  mats: new WeakMap(),      // a map's material -> it as a ViewportFrame draws it
  /** material m drawn as a ViewportFrame's (Roblox's old light: a colour times the light on it, as it is), not with the game's own
      exposure and screen: that made a red part pink in one */
  raw(m) {
    const was = m._vcEm && m.onBeforeCompile;
    m.toneMapped = false;
    m.onBeforeCompile = sh => {
      if (was) was(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n\tdiffuseColor *= texture2D( map, vUv );\n#endif')
        .replace('#include <envmap_fragment>', THREE.ShaderChunk.envmap_fragment.replace('envMapTexelToLinear( envColor )', 'envColor'));
    };
    m.customProgramCacheKey = () => (was ? 'v3dEm' : 'v3d');
    return m;
  },
  matOf(m) {
    let n = this.mats.get(m);
    if (!n) { n = m.clone(); n._vcEm = m._vcEm; n.onBeforeCompile = m.onBeforeCompile; this.mats.set(m, this.raw(n)); }
    return n;
  },
  /** its parts, built: their meshes, with the Decals and Textures on them (Roblox draws no SurfaceGui in one) */
  build(P, key) {
    let s = this.sets.get(key);
    if (s) { this.sets.delete(key); this.sets.set(key, s); return s; }          // (the last used last: the first goes)
    s = { grp: new THREE.Group(), objs: [] };
    for (const m of World.meshesFor(P, false)) { m.material = this.matOf(m.material); s.grp.add(m); s.objs.push(m); }
    const was = Inst.objs, pos = new THREE.Vector3();
    Inst.objs = [];
    try { for (const b of P) for (const k of instCleanList(b[12].k)) if (k.c === 'Decal' || k.c === 'Texture') Inst.addDecal(b, k, pos.set(b[0], b[1], b[2]).clone(), instQuat(b[11]), s.grp); }
    finally { s.pics = Inst.objs; Inst.objs = was; for (const m of s.pics) this.raw(m.material); }
    this.sets.set(key, s);
    if (this.sets.size > 8) { const [k0, old] = this.sets.entries().next().value; this.sets.delete(k0); this.drop(old); }
    return s;
  },
  drop(s) {
    for (const m of s.objs) m.geometry.dispose();
    for (const m of s.pics || []) { m.geometry.dispose(); if (m.material.map) { for (const e of Inst.imgs.values()) e.users.delete(m.material.map); m.material.map.dispose(); } m.material.dispose(); }
  },
  /** pictures (Decals, uploaded) came in, or a Workspace Camera moved: every ViewportFrame drawn anew the next time */
  stale() { this.shots.clear(); for (const s of this.sets.values()) this.drop(s); this.sets.clear(); },
  /** the picture of ViewportFrame o (every property), w x h pixels: a canvas, or null (nothing in it) */
  shot(o, w, h) {
    const P = this.parts(o.k, []), r = World.renderer;
    if (!P.length || !r || !(w >= 1 && h >= 1)) return null;
    // (drawn twice as big and shrunk, for smooth edges; one that changes all the time (a script turning it): as it is)
    let e = this.shots.get(o.i);
    const now = performance.now(), fast = !!e && e.n > 6, k = Math.min(fast ? 1 : 2, 1024 / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    const cam = this.camOf(o), pk = JSON.stringify(P), key = JSON.stringify([w, h, cam && [cam.pos, cam.ori, cam.fov], o.amb, o.lc, o.ld]) + pk;
    if (e && e.key === key) return e.cv;
    if (!e) { e = { cv: document.createElement('canvas'), n: 0, at: 0 }; this.shots.set(o.i, e); if (this.shots.size > 60) this.shots.delete(this.shots.keys().next().value); }
    e.n = now - e.at < 250 ? e.n + 1 : 0; e.at = now; e.key = key;
    const R = this.rig || (this.rig = (() => { const s = new THREE.Scene(), a = new THREE.AmbientLight(), d = new THREE.DirectionalLight(); s.add(a, d); return { s, a, d, cam: new THREE.PerspectiveCamera(70, 1, 0.05, 4000) }; })());
    R.a.color.set(o.amb); R.d.color.set(o.lc);
    // (LightDirection: the way the light goes, Roblox's -1, -1, -1 down onto them)
    R.d.position.set(-o.ld[0], -o.ld[1], -o.ld[2]); if (R.d.position.lengthSq() < 1e-6) R.d.position.set(0, 1, 0);
    R.cam.fov = clamp(cam ? cam.fov : 70, 1, 120); R.cam.aspect = w / h;
    if (cam) { R.cam.position.set(cam.pos[0], cam.pos[1], cam.pos[2]); instQuat(cam.ori, R.cam.quaternion); } else { R.cam.position.set(0, 0, 0); R.cam.quaternion.identity(); }
    R.cam.updateProjectionMatrix();
    const set = this.build(P, pk);
    if (!R.rt || R.rt.width !== W || R.rt.height !== H) { if (R.rt) R.rt.dispose(); R.rt = new THREE.WebGLRenderTarget(W, H); R.buf = new Uint8Array(W * H * 4); }
    const old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    R.s.add(set.grp);
    try {
      r.setRenderTarget(R.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(R.s, R.cam);
      r.readRenderTargetPixels(R.rt, 0, 0, W, H, R.buf);
    } finally { R.s.remove(set.grp); r.setRenderTarget(old); r.setClearColor(cc, ca); }
    if (e.cv.width !== W || e.cv.height !== H) { e.cv.width = W; e.cv.height = H; }
    const x = e.cv.getContext('2d'), im = x.createImageData(W, H), B = R.buf, D = im.data;
    for (let y = 0; y < H; y++) D.set(B.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);          // (upside down in the GPU's rows)
    for (let i = 3; i < D.length; i += 4) { const a = D[i]; if (a > 0 && a < 255) { const f = 255 / a; D[i - 3] *= f; D[i - 2] *= f; D[i - 1] *= f; } }          // (what's see-through: its colour by its alpha already)
    x.putImageData(im, 0, 0);
    return e.cv;
  },
  /** ViewportFrame o drawn in r on a GUI's canvas (instances.js instSelf): tinted by ImageColor3, as see-through as ImageTransparency,
      its UICorner's corners (rad). An empty one while you edit: a faint cube, so you see it's there */
  draw(g, o, r, rad) {
    if (o.itr >= 1 || !(r.w > 0 && r.h > 0)) return;
    const m = g.getTransform(), cv = this.shot(o, Math.round(r.w * Math.hypot(m.a, m.b)), Math.round(r.h * Math.hypot(m.c, m.d)));
    if (!cv) { if (typeof Studio !== 'undefined' && Studio.on && !Studio.testing) instImage(g, 'cube', { ic: o.ic, itr: Math.max(o.itr, 0.75), stp: 'fit', tls: [1, 0, 1, 0] }, r, 1); return; }
    let src = cv;
    if (o.ic !== '#ffffff') {
      const t = this.tint || (this.tint = document.createElement('canvas'));
      t.width = cv.width; t.height = cv.height;
      const x = t.getContext('2d');
      x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = o.ic; x.fillRect(0, 0, t.width, t.height);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(cv, 0, 0);
      src = t;
    }
    g.save();
    g.globalAlpha *= 1 - o.itr; g.imageSmoothingQuality = 'high';
    if (rad > 0) { instPath(g, r.x, r.y, r.w, r.h, rad); g.clip(); }
    g.drawImage(src, r.x, r.y, r.w, r.h);
    g.restore();
  }
};
