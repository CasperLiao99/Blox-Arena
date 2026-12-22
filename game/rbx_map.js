/* =====================================================================
   rbx_map.js — a map of the Map Studio's as what its scripts see (their
   ask, 2026-12-22): its parts, Models, Folders, GUIs, services, each one
   an Instance with Roblox's own properties, and back again (what a
   script changed, as the game draws it, as the Map Studio keeps it).
     Which of a thing's properties is which of Roblox's: its name in the
   Properties panel (instances.js instLabel), so one added there is here
   too; only those kept in another way are told below (MORE).
     Lengths: a map's are in the game's units, 2 studs each; a script's
   in studs.
     No page in here: the server makes the same objects (rbx_worker.js),
   under the same ids, so both know which one is meant (rbx_net.js).
   ===================================================================== */
'use strict';

/** X: the schema and its names (INST_SCHEMA, instLabel, INST_LEN: instances.js), the materials (MAT_LIST: matlib.js) */
function rbxMapOf(X, L, T, R, B) {
  const { enc, dec, LuaTable } = L, { en, cf, v3, v2, u2, hex3, toHex } = T, { CLS, same } = R, { cfOf, szOf, shapeOf } = B;
  const S = X.INST_SCHEMA, STUD = 2, fr = Math.fround, D2R = Math.PI / 180, { bounds } = B;
  const lim = (v, op) => (op ? Math.max(op[0], Math.min(op[1], v)) : v);

  // ---------------------------------------------------------------- materials, fonts
  // (the game's own have no Roblox name: the nearest one's; a part whose Material nobody changed keeps its own: own)
  const MAT_TO = { arena: 'SmoothPlastic', tile: 'SmoothPlastic', ceil: 'SmoothPlastic', ceilLight: 'Neon' }, MAT_OF = new Map();
  for (const m of X.MAT_LIST) if (!MAT_TO[m.k]) { MAT_TO[m.k] = m.n.replace(/ /g, ''); MAT_OF.set(MAT_TO[m.k], m.k); }
  const PLASTIC = en('Material', 'Plastic'), matTo = k => en('Material', MAT_TO[k] || 'Plastic') || PLASTIC, matOf = e => MAT_OF.get(e.name) || 'smooth';
  // (seven fonts here, Roblox's many: each as the nearest of the seven)
  const FAMS = { fredoka: 'FredokaOne', montserrat: 'Montserrat', inter: 'Inter', arial: 'Arial', garamond: 'Guru', code: 'Inconsolata', cartoon: 'ComicNeueAngular' }, NEAR = {
    fredoka: /Fredoka|Luckiest|Bangers|Creepster|DenkOne|Sarpanch|Michroma|Zekton|Highway/, garamond: /Guru|Garamond|Merriweather|Bodoni|Accanthis|Antique|Balthazar|Fondamento|Grenze|Times/, code: /Inconsolata|Mono|Code|PressStart|SpecialElite/,
    cartoon: /Comic|Indie|Patrick|Kalam|Amatic|PermanentMarker/, arial: /Arial|Arimo/, montserrat: /Montserrat|Gotham|Builder|Josefin|Oswald|Titillium|Jura|Ubuntu/
  };
  const famOf = f => { const n = String(f).replace(/^.*\/|\.json$/g, ''); for (const k of Object.keys(FAMS)) if (FAMS[k] === n) return k; for (const k of Object.keys(NEAR)) if (NEAR[k].test(n)) return k; return 'inter'; };

  // ---------------------------------------------------------------- each class's properties, ours and Roblox's
  /* an entry: n Roblox's name for it, ks our keys it's kept in, to(o) ours (o: every key) as Roblox's, of(v, r) Roblox's v put
     in ours, r; ref: another object (found once they're all made); near: some of Roblox's values are only nearly one of ours */
  const one = (k, n, to, of, more) => Object.assign({ n, ks: [k], to: o => to(o[k]), of: (v, r) => { r[k] = of(v); } }, more);
  const id = v => v;
  function way(c, k, ty, op, m, lab, u) {
    const t = m.t, n = m.n;
    switch (ty) {
      case 'num': return t === 'n' || t === 'i' || t === 'd' ? one(k, n, t === 'n' ? v => fr(v * u) : v => v * u, op[2] === 0 ? v => Math.round(lim(v / u, op)) : v => lim(v / u, op)) : null;
      case 'bool': return t === 'b' ? one(k, n, id, id) : null;
      case 'text': return t === 's' ? one(k, n, enc, dec) : null;
      case 'col': return t === 'C3' ? one(k, n, hex3, toHex) : null;
      case 'v2': return t === 'V2' ? one(k, n, v => v2(v[0] * u, v[1] * u), v => [lim(v.x / u, op), lim(v.y / u, op)]) : null;
      case 'v3': return t === 'V3' ? one(k, n, v => v3(v[0] * u, v[1] * u, v[2] * u), v => [lim(v.x / u, op), lim(v.y / u, op), lim(v.z / u, op)]) : null;
      case 'u2': return t === 'U2' ? one(k, n, v => u2(v[0], v[1], v[2], v[3]), v => [v.xs, v.xo, v.ys, v.yo]) : null;
      case 'ud': return t === 'UD' ? one(k, n, v => new T.UD(v[0], v[1]), v => [v.s, v.o]) : null;
      case 'cseq': return t === 'CS' ? one(k, n, v => new T.CS(v.map(p => new T.CK(p[0], hex3(p[1])))), v => v.k.map(p => [p.t, toHex(p.v)])) : null;
      case 'nseq': return t === 'NS' ? one(k, n, v => new T.NS(v.map(p => new T.NK(p[0], p[1]))), v => v.k.map(p => [p.t, p.v])) : null;
      case 'img': return t === 's' ? one(k, n, v => (v === 'none' ? '' : enc(v)), v => { const s = dec(v).replace(/^rbxassetid:\/\//, ''); return s && (X.INST_IMG_BUILTIN.includes(s) || /^[a-f0-9]{16}$/.test(s)) ? s : 'none'; }) : null;
      case 'mat': return one(k, n, matTo, matOf, { near: true });
      case 'ref': return { n, ks: [k], ref: k, to: () => undefined, of: (v, r) => { r[k] = v ? ridOf(v) : ''; } };
      case 'enum': {
        // (a Sound: the game's own sounds go by their names here)
        if (t === 's') return one(k, n, v => (v === 'none' ? '' : enc(v)), v => { const s = dec(v).replace(/^rbxassetid:\/\/|^rbxasset:\/\/sounds\//, ''); return op.includes(s) ? s : 'none'; });
        if (t[0] !== 'E') return null;
        const e = t.slice(1), to = new Map(), of = new Map();
        for (const v of op) { const o = (lab[3] || []).find(q => q[0] === v), i = en(e, o ? String(o[1]).replace(/ /g, '') : v[0].toUpperCase() + v.slice(1)); if (i) { to.set(v, i); of.set(i, v); } }
        return Object.assign(one(k, n, v => to.get(v), id), { near: true, of: (v, r) => { if (of.has(v)) r[k] = of.get(v); } });
      }
    }
    return null;
  }
  const turnOf = o => (o && (o[0] || o[1] || o[2]) ? T.ofYXZ(o[0] * D2R, o[1] * D2R, o[2] * D2R) : T.CF0);
  const degOf = c => { const a = c.yxz().map(x => x / D2R), r = x => { const y = Math.round(x * 1e4) / 1e4; return y === 0 ? 0 : y; }; return a.map(r); };
  const posOf = c => [c.x / STUD, c.y / STUD, c.z / STUD];
  /** a CFrame that's kept as where and how it's turned: Camera, Attachment, a Weld's C0 and C1 */
  const frame = (n, p, r) => ({ n, ks: [p, r], to: o => turnOf(o[r]).at({ x: o[p][0] * STUD, y: o[p][1] * STUD, z: o[p][2] * STUD }), of: (v, o) => { o[p] = posOf(v); o[r] = degOf(v); } });
  const text = [{ n: 'FontFace', ks: ['f', 'b', 'it'], near: true, to: o => T.font(T.FAM + FAMS[o.f] + '.json', en('FontWeight', o.b ? 'Bold' : 'Regular'), en('FontStyle', o.it ? 'Italic' : 'Normal')), of: (v, r) => { r.f = famOf(v.f); r.b = v.w.v >= 600; r.it = v.s.name === 'Italic'; } }];
  const MORE = {
    TextLabel: text, TextButton: text, TextBox: text,
    Camera: [frame('CFrame', 'pos', 'ori')], Attachment: [frame('CFrame', 'pos', 'ori')], Weld: [frame('C0', 'c0', 'r0'), frame('C1', 'c1', 'r1')],
    // (a BillboardGui's Size here is in studs, a UDim2's Scale; its Offset (pixels, however far it is) only a script gives it: px)
    BillboardGui: [{ n: 'Size', ks: ['sz'], to: o => (o.px ? u2(o.sz[0] * STUD, o.px[0], o.sz[1] * STUD, o.px[1]) : u2(o.sz[0] * STUD, 0, o.sz[1] * STUD, 0)), of: (v, r) => { r.sz = [Math.max(0, v.xs / STUD), Math.max(0, v.ys / STUD)]; if (v.xo || v.yo) r.px = [v.xo, v.yo]; else delete r.px; } }],
    ProximityPrompt: [{ n: 'KeyboardKeyCode', ks: ['kc'], near: true, to: o => en('KeyCode', o.kc === 'use' ? 'E' : o.kc), of: (v, r) => { r.kc = v.name; } }]
  };
  const TAB = new Map(), DEF = new Map();
  /** class c's entries (c: the schema's name) */
  function tab(c) {
    let t = TAB.get(c);
    if (t) return t;
    TAB.set(c, t = []);
    const C = CLS.get(c), len = X.INST_LEN[c] || [], more = MORE[c] || [], had = new Set([].concat(...more.map(e => e.ks), 'tags', 'attrs', 'src'));
    for (const [k, ty, op] of S[c].p) {
      if (had.has(k)) continue;
      const lab = X.instLabel(c, k), m = lab && C.m[lab[0]];
      if (!m || m.k !== 'p' || m.ro) continue;
      const e = way(c, k, ty, op, m, lab, len.includes(k) ? STUD : 1);
      if (e) t.push(e);
    }
    t.push(...more);
    t.by = new Map(t.map(e => [e.n, e]));
    return t;
  }
  /** every one of its keys, as it's by itself */
  function defs(c) { let d = DEF.get(c); if (!d) { DEF.set(c, d = {}); for (const [k, , , v] of S[c].p) d[k] = v; } return d; }

  // ---------------------------------------------------------------- a map's objects made
  const attrTo = v => (typeof v === 'string' ? enc(v) : v && typeof v === 'object' ? (v.c ? hex3(v.c) : v3(...v.v)) : v);
  /** an attribute's value as the map keeps it (undefined: it can't: a UDim2, a CFrame...) */
  const attrOf = v => (typeof v === 'string' ? dec(v) : typeof v === 'number' ? (Number.isFinite(v) ? v : undefined) : typeof v === 'boolean' ? v : v instanceof T.C3 ? { c: toHex(v) } : v instanceof T.BC ? { c: toHex(v.b.c) } : v instanceof T.V3 ? { v: [v.x, v.y, v.z] } : undefined);
  /** Tags and Attributes: o's (as the map has them) put on q */
  function marks(q, o) {
    if (o.tags && o.tags.length) { if (q.top) for (const t of o.tags) q.tag(enc(t), true); else q.tags = new Set(o.tags.map(enc)); }
    if (o.attrs) for (const k of Object.keys(o.attrs)) (q.at || (q.at = new Map())).set(k, attrTo(o.attrs[k]));
    return q;
  }
  /** a part: where (units), turned m (9 numbers, or null), its sizes, its shape ('block', 'ball', 'cyl', 'cw', a wedge's side) */
  function partAt(vm, x, y, z, m, sx, sy, sz, shp) {
    const ramp = shp && /^[+-]/.test(shp), q = vm.make(ramp ? 'WedgePart' : shp === 'cw' ? 'CornerWedgePart' : 'Part');
    let c = cf(x * STUD, y * STUD, z * STUD, m || undefined), s = v3(sx * STUD, sy * STUD, sz * STUD);
    // (Roblox's WedgePart always rises to its own back; one of ours rises to any of four sides: that one turned)
    if (ramp && shp !== '+z') { c = c.mul(T.ofYXZ(0, { '+x': 90, '-x': -90, '-z': 180 }[shp] * D2R, 0)); if (shp[1] === 'x') s = v3(sz * STUD, sy * STUD, sx * STUD); }
    q.p.CFrame = c; q.p.Size = s;
    if (shp === 'ball') q.p.Shape = en('PartType', 'Ball'); else if (shp === 'cyl') q.p.Shape = en('PartType', 'Cylinder');
    return q;
  }
  const put = (q, k, v) => { if (!same(q.cls.m[k].d, v)) q.p[k] = v; };
  function look(q, col, mat, tr, rf, cs, anc, cc, lk) { put(q, 'Color', hex3(col)); put(q, 'Material', matTo(mat)); put(q, 'Transparency', fr(tr)); put(q, 'Reflectance', fr(rf)); put(q, 'CastShadow', cs); put(q, 'Anchored', anc); put(q, 'CanCollide', cc); put(q, 'Locked', lk); }
  /** one of the map's parts (an entry of its boxes) */
  function ofBox(vm, b) {
    const pr = b[12] && typeof b[12] === 'object' ? b[12] : null, q = partAt(vm, b[0], b[1], b[2], b[11] ? turnOf(b[11]).m : null, b[3], b[4], b[5], (pr && pr.s) || b[9] || 'block');
    look(q, b[6], b[7], pr && typeof pr.t === 'number' ? Math.max(0, Math.min(1, pr.t)) : b[7] === 'glass' ? 0.62 : 0, (pr && pr.r) || 0, !(pr && pr.cs === 0), !(pr && pr.a === 0), b[8] !== false && !((b[7] === 'neon' || b[7] === 'ceilLight') && !pr), !!(pr && pr.l));
    q.own = b;
    return q;
  }
  /** object o (as it's kept: only what isn't its default) and all in it. at: the id of what it's in; from: where it is in the Map Studio */
  function toInst(vm, o, at, from) {
    if (!S[o.c] || !CLS.get(o.c)) return null;
    const f = Object.assign({}, defs(o.c), o), c = o.c;
    let q;
    if (c === 'Part') {
      q = partAt(vm, ...f.pos, f.ori[0] || f.ori[1] || f.ori[2] ? turnOf(f.ori).m : null, ...f.sz, f.shp);
      look(q, f.col, f.mat, f.tr, f.rf, f.cs, f.anc, f.cc, f.lk);
    } else {
      q = vm.make(c);
      for (const e of tab(c)) { if (e.ref) continue; const v = e.to(f), m = q.cls.m[e.n]; if (v !== undefined && !same(v, m.d)) q.p[e.n] = v; }
      if (c === 'Model' && f.sc !== 1) q.scale = f.sc;
      if (f.src !== undefined) q.src = f.src;
      if (c === 'Sound' && f.pl) { q.p.Playing = null; q.auto = true; }          // (it plays once the game's on: start)
    }
    q.own = f; q.id = at + '/' + o.i; q.from = { id: from.id, path: from.path.concat(o.i) };
    q.name = enc(o.n || c);
    marks(q, o);
    for (const k of o.k || []) { const i = toInst(vm, k, q.id, q.from); if (i) { i.parent = q; q.kids.push(i); } }
    if (c === 'Model') pivotIn(q, f.ori);
    return q;
  }
  /** a Model's own Orientation, o (degrees; what it goes by while it has no PrimaryPart): its WorldPivot, turned so, in the middle of the box
      round what's in it, as the Map Studio has it (studio.js pivotOf) */
  function pivotIn(q, o) { if (o && (o[0] || o[1] || o[2])) q.p.WorldPivot = bounds(q, turnOf(o)).cf; else delete q.p.WorldPivot; }
  /** a list of objects put in q */
  function fill(vm, q, list, id) { for (const o of list || []) { const i = toInst(vm, o, q.id, { id, path: [] }); if (i) i.move(q); } }

  /* a body as Roblox's older ones (R6): what a script looks for in a character, where the game's own is standing: each part's
     size and its middle from the feet, studs */
  const BODY = [['HumanoidRootPart', [2, 2, 1], [0, 3, 0]], ['Torso', [2, 2, 1], [0, 3, 0]], ['Head', [1.2, 1.2, 1.2], [0, 4.62, 0]], ['Left Arm', [1, 2, 1], [-1.5, 3, 0]], ['Right Arm', [1, 2, 1], [1.5, 3, 0]], ['Left Leg', [1, 2, 1], [-0.5, 1, 0]], ['Right Leg', [1, 2, 1], [0.5, 1, 0]]].map(([n, s, p]) => [n, v3(...s), cf(...p)]);
  /** a character: a Model with a Humanoid and a body. o: { hp, mhp, dn (DisplayName), col {skin, shirt, pants}, id }. at: its feet and how it's turned */
  function character(vm, name, o, at) {
    const m = vm.make('Model'), h = vm.make('Humanoid'), c = Object.assign({ skin: '#f5cd30', shirt: '#2f6fdb', pants: '#2b3445' }, o.col);
    m.name = name; m.id = o.id; m.body = true;
    for (const [n, s, p] of BODY) {
      const q = vm.make('Part');
      q.name = n; q.id = `${o.id}/${n}`; q.char = m; q.p.Size = s; q.p.CFrame = at.mul(p);
      put(q, 'Color', hex3(n === 'Torso' ? c.shirt : / Leg$/.test(n) ? c.pants : c.skin));
      if (n === 'HumanoidRootPart') q.p.Transparency = 1;
      if (n === 'HumanoidRootPart' || / (Arm|Leg)$/.test(n)) q.p.CanCollide = false;
      q.parent = m; m.kids.push(q);
      if (n === 'HumanoidRootPart') m.p.PrimaryPart = q;
    }
    h.id = o.id + '/Humanoid';
    put(h, 'MaxHealth', o.mhp); put(h, 'Health', o.hp); put(h, 'DisplayName', enc(o.dn || '')); put(h, 'UseJumpPower', false);
    h.parent = m; m.kids.push(h);
    return m;
  }
  /** a Rig of the map's, r as the map keeps it: its Name, Health ("inf": as much as you like; a DPS Rig's, unless it's set: studio.js SD_RIGS,
      sdHp), its three colours (its kind's own where it says none) */
  const RIGS = { d: ['DPS Rig', '#8f45d6', Infinity], n: ['Rig', '#a3a2a5', 100] };
  function rig(vm, r, id, name) {
    const K = RIGS[r.rg || r.t] || RIGS.n, hpOf = (x, d) => (x === 'inf' ? Infinity : typeof x === 'number' && Number.isFinite(x) ? x : d), mhp = hpOf(r.mhp, K[2]), c = Array.isArray(r.c) && r.c.length === 3 ? r.c : [K[1], K[1], K[1]];
    return marks(character(vm, enc(name || r.n || K[0]), { id, hp: Math.min(hpOf(r.hp, mhp), mhp), mhp, dn: r.dn || '', col: { skin: c[0], shirt: c[1], pants: c[2] } }, feet(r.x, r.y, r.z, r.yaw)), r);
  }
  /** the body put with its feet at c (upright), standing */
  function stand(m, c) { for (const [n, , p] of BODY) { const q = m.find(n); if (q) q.p.CFrame = c.mul(p); } }
  const feet = (x, y, z, yaw) => T.ofYXZ(0, yaw || 0, 0).at({ x: x * STUD, y: y * STUD, z: z * STUD });
  /** and back: where the feet are (units) of a body whose part of that name is at c, and which way it faces (yaw null: straight up or down) */
  function feetOf(part, c) {
    const o = BODY.find(x => x[0] === part), f = o ? c.mul(o[2].inv()) : c, d = f.vec(v3(0, 0, -1));
    return { x: f.x / STUD, y: Math.max(0, f.y / STUD), z: f.z / STUD, yaw: Math.hypot(d.x, d.z) > 0.01 ? Math.atan2(-d.x, -d.z) : null };
  }

  /** the whole map in a VM: what's in its Workspace, its services. What it gives: { items: what each id became, rigs: its Rigs' Models,
      in their order } */
  function build(vm, def) {
    const t = def.tree || { n: [], p: [], g: [], c: [], r: [], s: [] }, ws = vm.workspace, items = new Map(), rigs = [], here = [];
    ws.id = 'Workspace';
    const add = (q, id, name, up, kids) => { q.id = id; q.name = enc(name); q.from = { id, path: [] }; items.set(id, q); here.push([q, up]); for (const o of kids || []) { const i = toInst(vm, o, id, q.from); if (i) { i.parent = q; q.kids.push(i); } } return q; };
    for (const [gid, g] of t.g) { const q = add(vm.make(g.g === 'f' ? 'Folder' : 'Model'), gid, g.n || (g.g === 'f' ? 'Folder' : 'Model'), g.p, g.k); q.own = g; if (g.sc && g.sc !== 1) q.scale = g.sc; marks(q, g); }
    def.boxes.forEach((b, i) => {
      const pr = b[12];
      if (pr && (pr.cn === 'Camera' || pr.cn === 'ThumbnailCamera')) return;
      const q = add(ofBox(vm, b), def.ids ? def.ids[i] : 'b' + i, t.n[i] || b[10] || (pr && pr.cn) || 'Part', t.p[i], pr && pr.k);
      q.box = i;
      if (pr) marks(q, pr);
    });
    t.c.forEach(([cid, n, up, k, mk]) => {
      const c = (def.cams || []).find(x => x[0] === cid);
      if (!c) return;
      const q = add(vm.make('Camera'), cid, n || 'Camera', up, k);
      q.p.CFrame = turnOf(c[4]).at({ x: c[1] * STUD, y: c[2] * STUD, z: c[3] * STUD }); put(q, 'FieldOfView', fr(c[5] || 70));
      if (mk) marks(q, mk);
    });
    (def.rigs || []).forEach((r, i) => {
      const row = t.r[i] || ['rig' + i, r.n, 0], m = rig(vm, r, row[0], row[1]);
      add(m, row[0], dec(m.name), row[2], row[3]);
      m.rig = i; rigs.push(m);
    });
    // (into what they're in, outermost first: each into the Workspace whole, once)
    for (const [q, up] of here) { const p = up && items.get(up); if (p && p !== q && !q.parent && !p.within(q)) { q.parent = p; p.kids.push(q); } }
    for (const [q] of here) if (!q.parent) q.move(ws);
    for (const [gid, g] of t.g) if (g.o) pivotIn(items.get(gid), g.o);
    // the services
    const svc = (name, o, id) => {
      const q = vm.service(name) || vm.service('StarterPlayer').kid(name);
      if (!q || !o) return;
      const f = Object.assign({}, S[name] ? defs(name) : {}, o);
      if (S[name]) for (const e of tab(name)) { const v = e.to(f); if (v !== undefined && !same(v, q.cls.m[e.n].d)) q.p[e.n] = v; }
      q.own = f; marks(q, o);
      fill(vm, q, o.k, id);
    };
    svc('Lighting', def.light, 'svclight'); svc('StarterGui', { k: def.ui || [] }, 'svcsgui');
    // (a player's game has nothing in ServerScriptService and ServerStorage, as Roblox's hasn't)
    for (const o of t.s) if (X.svcs[o.u] && !(vm.side === 'client' && (o.u === 'sss' || o.u === 'sstore'))) svc(X.svcs[o.u], o, 'svc' + o.u);
    refs(vm.game, items);
    vm.items = items;
    return { items, rigs };
  }
  /** what each thing goes by (a Weld's Part0, a Model's PrimaryPart, an ObjectValue's Value): the object with that id nearest to it */
  const nearest = (q, i, items) => { for (let p = q.parent; p; p = p.parent) { for (const k of p.kids) if (k.from && k.from.path[k.from.path.length - 1] === i) return k; const d = p.kids.length < 400 && p.all().find(k => k.from && k.from.path[k.from.path.length - 1] === i); if (d) return d; } return items.get(i); };
  function refs(root, items) {
    const near = (q, i) => nearest(q, i, items);
    root.each(q => {
      const o = q.own;
      if (!o || Array.isArray(o)) return;
      if (q.cls.name === 'Model') { if (o.pp) { const p = items.get(o.pp) || near(q, o.pp); if (p && p.is('BasePart') && p.within(q)) q.p.PrimaryPart = p; } return; }
      if (!S[q.cls.name]) return;
      for (const e of tab(q.cls.name)) if (e.ref && o[e.ref]) { const v = items.get(o[e.ref]) || near(q, o[e.ref]), m = q.cls.m[e.n]; if (v && (m.t === 'I' || v.is(m.t.slice(1)))) q.p[e.n] = v; }
    });
  }

  // ---------------------------------------------------------------- and back: as the game draws it
  let rids = 0;
  /** an object's own id as the game's objects have one (1-16 letters and digits) */
  function ridOf(q) { return q.rid || (q.rid = q.from && q.from.path.length ? q.from.path[q.from.path.length - 1] : q.from && !q.from.path.length ? q.from.id : 'q' + (++rids).toString(36)); }
  /** what class of the schema's it is ('' none: it isn't drawn) */
  const kindOf = q => (q.is('BasePart') ? 'Part' : S[q.cls.name] ? q.cls.name : '');
  /** entry e's property of q into r, as ours */
  function back(e, q, r) {
    const v = q.val(e.n), o = q.own;
    // (one nobody changed: just as it's in the map, not only nearly)
    if (e.near && o && !Array.isArray(o) && o[e.ks[0]] !== undefined && same(v, e.to(o))) { for (const k of e.ks) r[k] = o[k]; return; }
    e.of(v, r);
  }
  const SHP = { box: 'block', ball: 'ball', cyl: 'cyl', wedge: '+z', corner: 'cw' };
  function partBack(q, r) {
    const c = cfOf(q), s = szOf(q);
    r.pos = posOf(c); r.ori = degOf(c); r.sz = [s.x / STUD, s.y / STUD, s.z / STUD]; r.shp = SHP[shapeOf(q)];
    r.col = toHex(q.val('Color')); r.mat = matBack(q); r.tr = q.val('Transparency'); r.rf = q.val('Reflectance'); r.cs = q.val('CastShadow'); r.anc = q.val('Anchored'); r.cc = q.val('CanCollide'); r.lk = q.val('Locked');
  }
  function matBack(q) { const m = q.val('Material'), o = q.own, k = o && (Array.isArray(o) ? o[7] : o.mat); return k && matTo(k) === m ? k : matOf(m); }
  /** object q as the game draws it, every property (deep: what's in it too) */
  function toRaw(q, deep) {
    const c = kindOf(q);
    if (!c) return null;
    const o = q.own && !Array.isArray(q.own) ? q.own : null, r = Object.assign({}, defs(c), o, { i: ridOf(q), c });
    delete r.k; r.n = dec(q.name);
    if (c === 'Part') partBack(q, r); else for (const e of tab(c)) back(e, q, r);
    if (deep) { const k = q.kids.map(x => toRaw(x, true)).filter(Boolean); if (k.length) r.k = k; }
    return r;
  }
  /** property n of q changed: put in r, its drawing (toRaw's). Whether it's one that's drawn */
  function touch(q, n, r) { if (q.is('BasePart')) { partBack(q, r); return true; } const e = tab(r.c).by.get(n); if (!e) return false; back(e, q, r); return true; }
  /** a part as the map keeps one: an entry of its boxes. full: as the Map Studio does, with its Name and what it holds */
  function toBox(q) {
    const c = cfOf(q), s = szOf(q), o = Array.isArray(q.own) ? q.own : null, k = shapeOf(q), pr = {}, t = q.val('Transparency'), r = q.val('Reflectance');
    if (o && o[12]) for (const n of ['cn', 'qm', 'qt', 'qs', 'qi', 'qf', 'qb', 'qc', 'qa', 'qg']) if (o[12][n] !== undefined) pr[n] = o[12][n];
    if (k === 'ball' || k === 'cyl') pr.s = k; else if (k === 'corner') pr.s = 'cw';
    pr.t = t; if (r > 0) pr.r = r;
    if (!q.val('CastShadow')) pr.cs = 0;
    if (q.val('Locked')) pr.l = 1;
    if (!q.val('Anchored')) pr.a = 0;
    const d = degOf(c), turned = d[0] || d[1] || d[2];
    return [c.x / STUD, c.y / STUD, c.z / STUD, s.x / STUD, s.y / STUD, s.z / STUD, toHex(q.val('Color')), matBack(q), q.val('CanCollide'), k === 'wedge' ? '+z' : null, dec(q.name), turned ? d : 0, pr];
  }

  return { STUD, BODY, S, tab, defs, toInst, fill, build, refs, nearest, pivotIn, ofBox, character, rig, stand, feet, feetOf, toRaw, touch, toBox, ridOf, kindOf, matTo, matOf, turnOf, degOf, posOf, famOf, attrTo, attrOf, marks };
}
const RbxMap = typeof INST_SCHEMA !== 'undefined' ? rbxMapOf({ INST_SCHEMA, instLabel, INST_LEN, INST_IMG_BUILTIN, MAT_LIST, svcs: INST_K.svcs }, Luau, RbxT, Rbx, RbxLib) : null;
if (typeof module !== 'undefined') module.exports = rbxMapOf;
