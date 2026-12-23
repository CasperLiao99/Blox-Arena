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

/** X: the schema and its names (INST_SCHEMA, instLabel, INST_LEN: instances.js), its bodies (RIG_PARTS, RIG_JOINTS, RIG_BODY, RIG_KINDS, rigList), the
    materials (MAT_LIST: matlib.js) */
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
    Camera: [frame('CFrame', 'pos', 'ori')], Attachment: [frame('CFrame', 'pos', 'ori')], Weld: [frame('C0', 'c0', 'r0'), frame('C1', 'c1', 'r1')], Motor6D: [frame('C0', 'c0', 'r0'), frame('C1', 'c1', 'r1')],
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
  /** object o (as it's kept: only what isn't its default) and all in it. at: the id of what it's in; from: where it is in the Map Studio (null: it
      isn't there: a player's body) */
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
    q.own = f; q.id = at + '/' + o.i; q.from = from && { id: from.id, path: from.path.concat(o.i) };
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

  /* a character, as Roblox's own R15 ones (instances.js RIG_BODY: their ask, 2026-12-23): a Model whose PrimaryPart is its HumanoidRootPart, its body's parts,
     each hung on another by the Motor6D in it, a Humanoid with its Animator, Body Colors. Its own things know which of them they are (std: 'Head', 'Neck',
     'NeckRigAttachment'), whatever a script calls them */
  const REST = new Map(X.RIG_PARTS.map(([n, , p]) => [n, cf(...p)])), JOINT = new Map(X.RIG_JOINTS.map(([n, a, b, p]) => [b, { n, a, c0: REST.get(a).inv().mul(cf(...p)), c1: REST.get(b).inv().mul(cf(...p)) }])), LIMBS = [...REST.keys()], ROOT = 'HumanoidRootPart';
  const STD = new Map();          // (which of its own things each path is: 'Head/Neck')
  { const all = (l, p) => { for (const s of l) { STD.set(p + s.i, s); if (s.k) all(s.k, p + s.i + '/'); } }; all(X.RIG_BODY, ''); }
  /** which of a body's own things q is: its path in it, '' none (or it's been taken out of where it was) */
  function stdPath(q) { let s = ''; for (let x = q; x && x.std; x = x.parent) { s = x.std + (s ? '/' + s : ''); if (x.parent && x.parent.body) return STD.has(s) ? s : ''; } return ''; }
  /** o: { id, hp, mhp, dn (DisplayName), col {skin, shirt, pants}, r (a Rig of the map's, with what's in it: what it's changed of the body, and put in it),
      from (whose it is in the Map Studio: its id) }. at: its feet and how it's turned */
  function character(vm, name, o, at) {
    const m = vm.make('Model'), c = Object.assign({ skin: '#f5cd30', shirt: '#2f6fdb', pants: '#2b3445' }, o.col), from = o.from ? { id: o.from, path: [] } : null, by = new Map();
    m.name = name; m.id = o.id; m.body = true; m.cols = o.r ? X.rigCols(o.r) : [c.skin, c.shirt, c.pants];
    // (q is the body's own s: as the table has it, or with something changed in the Map Studio: touched)
    const eq = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b), as = (q, s, z) => {
      q.std = s.i;
      for (const k of new Set([...Object.keys(q.own), ...Object.keys(s)])) if (k !== 'k' && k !== 'n' && k !== 'pos' && k !== 'ori' && !(k === 'col' ? eq(q.own.col, z) : eq(q.own[k], s[k]) || (s[k] === undefined && !(q.own[k] && q.own[k].some && q.own[k].some(Boolean))))) { q.touched = new Set(Object.keys(q.p).filter(p => p !== 'CFrame' || q.is('Attachment'))); break; }
    };
    const own = (q, l) => { for (const k of q.kids) { const s = l.find(x => q.id + '/' + x.i === k.id); if (s) { as(k, s); if (s.k) own(k, s.k); } } };
    for (const s of X.rigList(o.r || { c: [c.skin, c.shirt, c.pants] }, true)) {
      const q = toInst(vm, s, o.id, from), b = X.RIG_BODY.find(x => x.i === s.i);
      if (!q) continue;
      q.parent = m; m.kids.push(q);
      if (!b) continue;
      if (s.i === 'BodyColors') q.std = s.i; else as(q, b, s.c === 'Part' ? (X.RIG_ROLE[s.i] < 0 ? '#a3a2a5' : m.cols[X.RIG_ROLE[s.i]]) : undefined);
      if (b.k) own(q, b.k);
      if (REST.has(s.i)) { q.char = m; q.p.CFrame = at.mul(q.p.CFrame); by.set(s.i, q); }
    }
    m.p.PrimaryPart = by.get(ROOT);
    for (const q of by.values()) for (const k of q.kids) if (k.std && k.cls.name === 'Motor6D') { const j = k.own; if (by.has(j.p0)) k.p.Part0 = by.get(j.p0); if (by.has(j.p1)) k.p.Part1 = by.get(j.p1); }
    const h = m.kid('Humanoid');
    put(h, 'MaxHealth', o.mhp); put(h, 'Health', o.hp); put(h, 'DisplayName', enc(o.dn || '')); put(h, 'UseJumpPower', h.own.ujp); h.p.RigType = en('HumanoidRigType', 'R15');
    return m;
  }
  /** how m's body is put together now: { at: [[a part of it, its CFrame from the feet]...], root, turned: which Motor6Ds hold their part other than the body has
      it by itself: Map(the part's name -> { c0, c1, t (its Transform), }), off: its parts that nothing holds to the HumanoidRootPart any more }. Kept till one of its
      joints or its parts is changed (rbx_lib.js: m.bones) */
  function bones(m) {
    if (m.bones) return m.bones;
    const by = new Map(), J = [], at = new Map(), turned = new Map();
    for (const q of m.kids) if (REST.has(q.std) && q.is('BasePart')) by.set(q, q.std);
    for (const q of m.all()) if ((q.is('JointInstance') || q.is('WeldConstraint')) && q.val('Enabled')) { const a = q.val('Part0'), b = q.val('Part1'); if (a !== b && by.has(a) && by.has(b)) J.push([q, a, b]); }
    const root = m.kids.find(q => q.std === ROOT) || null;
    if (root) at.set(root, REST.get(ROOT));
    for (let more = true; more;) {
      more = false;
      for (const [q, a, b] of J) {
        if (at.has(a) === at.has(b)) continue;
        // (a WeldConstraint: as they are to each other by themselves)
        const r = q.is('WeldConstraint') ? REST.get(by.get(a)).inv().mul(REST.get(by.get(b))) : B.joint(q);
        if (at.has(a)) at.set(b, at.get(a).mul(r)); else at.set(a, at.get(b).mul(r.inv()));
        more = true;
        const n = by.get(b), s = JOINT.get(n), t = q.p.Transform || null, w = q.is('Motor') && q.turned ? q.turned : 0;
        if (s && by.get(a) === s.a && q.is('JointInstance')) { const c0 = q.val('C0'), c1 = q.val('C1'); if ((t && !t.leq(T.CF0)) || w || !close(c0, s.c0) || !close(c1, s.c1)) turned.set(n, { c0: s.c0.inv().mul(c0), c1: c1.inv().mul(s.c1), t: t && !t.leq(T.CF0) ? t : null, w }); }
      }
    }
    const B0 = { at: [...at].map(([q, c]) => [q, c]), root, turned, off: [...by.keys()].filter(q => !at.has(q)) };
    B0.of = new Map(B0.at);
    return (m.bones = B0);
  }
  const close = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-4 && a.m.every((x, i) => Math.abs(x - b.m[i]) < 1e-5);
  /** a Rig of the map's, r as the map keeps it, k what's in it (its tree's row has that): its Name, Health ("inf": as much as you like; a DPS Rig's, unless it's
      set: studio.js SD_RIGS, sdHp) */
  const RIGS = { d: ['DPS Rig', Infinity], n: ['Rig', 100] };
  function rig(vm, r, id, name, k) {
    const K = RIGS[r.rg || r.t] || RIGS.n, hpOf = (x, d) => (x === 'inf' ? Infinity : typeof x === 'number' && Number.isFinite(x) ? x : d), mhp = hpOf(r.mhp, K[1]);
    return marks(character(vm, enc(name || r.n || K[0]), { id, from: id, hp: Math.min(hpOf(r.hp, mhp), mhp), mhp, dn: r.dn || '', r: { rg: r.rg || r.t, c: r.c, rm: r.rm, k: k || r.k } }, feet(r.x, r.y, r.z, r.yaw)), r);
  }
  /** the body put with its feet at c (upright), standing, as its Motor6Ds hold it; what's welded to it with it */
  function stand(m, c) {
    const vm = m.vm, B0 = bones(m), on = [];
    if (vm.welds.size && B0.root && m.top === vm.workspace) for (const q of B.asm(B0.root)) if (!q.char) { const l = B.asm(q).find(p => p.char === m); if (l) on.push([q, l, l.p.CFrame.inv().mul(B.cfOf(q))]); }
    for (const [q, p] of B0.at) if (q.char === m) q.p.CFrame = c.mul(p);
    for (const [q, l, r] of on) q.p.CFrame = l.p.CFrame.mul(r);
  }
  /** body m put together as its joints have it now: each part where they hold it; one that nothing holds to its HumanoidRootPart is a part by itself
      from then on (char null), till something does. c: with its feet there, it alone: what's on it has its own place (the Map Studio's Command Bar: rbx_edit.js) */
  function rebody(m, c) {
    const vm = m.vm, B0 = bones(m), root = B0.root;
    for (const q of m.kids) {
      if (!REST.has(q.std) || !q.is('BasePart')) continue;
      const to = B0.of.has(q) ? m : null;
      if ((q.char || null) === to) continue;
      q.char = to; vm.weldAt = null;
      if (vm.host.loosed) vm.host.loosed(q);
    }
    for (const w of m.all()) if (B.isJoint(w) && w.top === vm.workspace) { if (!B.inBody(w)) { if (!vm.welds.has(w)) { vm.welds.add(w); vm.weldAt = null; } } else if (vm.welds.delete(w)) vm.weldAt = null; }
    if (c) {
      const to = (q, p) => { const w = c.mul(p), was = q.p.CFrame; q.p.CFrame = w; if (was && !was.leq(w)) q.changed('CFrame'); };
      for (const [q, p] of B0.at) to(q, p);
      for (const q of B0.off) to(q, REST.get(q.std));
    } else if (root && root.p.CFrame) stand(m, root.p.CFrame.mul(REST.get(ROOT).inv()));
  }
  /* a body as rbx_net.js sends it: its own things are as every body's, so only whose colours, where, and how its Humanoid is; the rest (what a script has
     changed of it, taken out, put in) after it */
  const BODIES = {
    /** its own things, each by its path ('Head/Neck'); null: they've other ids than theirs, so it's told in full */
    own(m) {
      const out = new Map(), look = (q, l, p) => { for (const s of l) { const k = q.kids.find(x => x.std === s.i && (x.id === null || x.id === m.id + '/' + p + s.i)); if (!k) continue; out.set(p + s.i, k); if (s.k) look(k, s.k, p + s.i + '/'); } };
      if (!m.cols || m.kids.some(q => q.std && q.id !== null && q.id !== m.id + '/' + q.std && STD.has(q.std))) return null;
      look(m, X.RIG_BODY, '');
      return out;
    },
    paths: [...STD.keys()],
    word(m, pack) { const r = m.kids.find(q => q.std === ROOT), h = m.kids.find(q => q.std === 'Humanoid'), p = {}; if (h) for (const k of Object.keys(h.p)) p[k] = pack(h.p[k]); return { c: m.cols, f: r && r.p.CFrame ? pack(r.p.CFrame) : null, h: p }; },
    make(vm, id, name, s, open) {
      const f = s.f ? open(s.f) : null, m = character(vm, name, { id, col: { skin: s.c[0], shirt: s.c[1], pants: s.c[2] }, hp: 100, mhp: 100 }, f ? f.mul(REST.get(ROOT).inv()) : T.CF0), h = m.kid('Humanoid');
      h.p = Object.create(null);
      for (const k of Object.keys(s.h)) { const v = open(s.h[k]); h.p[k] = v === undefined ? null : v; }
      return m;
    }
  };
  /** from a joint of the game's own body (assets.js) to the middle of its part, units: { 'Head': [x, y, z] ... } */
  const MID = {};
  for (const [n, j] of JOINT) { const c = j.c1.inv(); MID[n] = [c.x / STUD, c.y / STUD, c.z / STUD]; }
  /** m's look is its own still: nothing of it dyed, hidden or taken off */
  const plain = (m, L) => !!m.cols && !L.limbs && !L.tr && !L.face && [L.skin, L.shirt, L.pants].every((c, i) => c === m.cols[i]);
  const feet = (x, y, z, yaw) => T.ofYXZ(0, yaw || 0, 0).at({ x: x * STUD, y: y * STUD, z: z * STUD });
  /** and back: where the feet are (units) of the body whose part q is at c, and which way it faces (yaw null: straight up or down) */
  function feetOf(q, c) {
    const o = (q.char && bones(q.char).of.get(q)) || REST.get(q.std), f = o ? c.mul(o.inv()) : c, d = f.vec(v3(0, 0, -1));
    return { x: f.x / STUD, y: Math.max(0, f.y / STUD), z: f.z / STUD, yaw: Math.hypot(d.x, d.z) > 0.01 ? Math.atan2(-d.x, -d.z) : null };
  }
  /** a body's colours as the game draws it (character.js): { skin, shirt, pants, limbs (a part whose colour isn't its kind's: its name -> #rrggbb), tr (one that's
      see-through, or gone: 0 to 1), face (its face's Transparency) } */
  function lookOf(m) {
    const by = new Map(m.kids.filter(q => q.char === m && q.std).map(q => [q.std, q])), hex = n => { const q = by.get(n); return q && toHex(q.val('Color')); }, of = l => l.map(hex).find(Boolean) || '#a3a2a5';
    const C = [of(['Head', 'LeftHand', 'RightHand']), of(['UpperTorso', 'LowerTorso', 'LeftUpperArm', 'RightUpperArm']), of(['LeftUpperLeg', 'RightUpperLeg', 'LeftLowerLeg', 'RightLowerLeg'])], out = { skin: C[0], shirt: C[1], pants: C[2], limbs: null, tr: null, face: 0 };
    for (const [n, , , z] of X.RIG_PARTS) {
      if (z < 0) continue;
      const q = by.get(n), h = hex(n), t = q ? q.val('Transparency') : 1;
      if (q && h !== C[z]) (out.limbs = out.limbs || {})[n] = h;
      if (t > 0) (out.tr = out.tr || {})[n] = Math.min(1, t);
    }
    const f = by.get('Head') && by.get('Head').kids.find(k => k.std === 'face');
    out.face = !f || f.val('Texture') ? 1 : Math.max(0, Math.min(1, f.val('Transparency')));
    return out;
  }

  /** the whole map in a VM: what's in its Workspace, its services. What it gives: { items: what each id became, rigs: its Rigs' Models,
      in their order } */
  function build(vm, def) {
    const t = def.tree || { n: [], p: [], g: [], c: [], r: [], s: [] }, ws = vm.workspace, items = new Map(), rigs = [], here = [];
    ws.id = 'Workspace'; vm.building = true; vm.rebody = rebody; vm.bodies = BODIES;          // (building: its joints hold what they hold already: rbx_lib.js joined)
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
      const row = t.r[i] || ['rig' + i, r.n, 0], m = rig(vm, r, row[0], row[1], row[3]);
      add(m, row[0], dec(m.name), row[2]);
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
    vm.items = items; vm.building = false;
    return { items, rigs };
  }
  /** what each thing goes by (a Weld's Part0, a Model's PrimaryPart, an ObjectValue's Value): the object with that id nearest to it */
  const nearest = (q, i, items) => {
    // (a part of a Rig's body, said from outside it: 'k3f0a1/RightHand')
    if (i.includes('/')) { const [a, ...l] = i.split('/'); let m = items.get(a); for (const n of l) m = m && m.kids.find(k => k.from && k.from.path[k.from.path.length - 1] === n); return m; }
    for (let p = q.parent; p; p = p.parent) { for (const k of p.kids) if (k.from && k.from.path[k.from.path.length - 1] === i) return k; const d = p.kids.length < 400 && p.all().find(k => k.from && k.from.path[k.from.path.length - 1] === i); if (d) return d; } return items.get(i); };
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

  return { STUD, REST, LIMBS, STD, MID, ROOT, S, tab, defs, toInst, fill, build, refs, nearest, pivotIn, ofBox, character, rig, stand, bones, rebody, stdPath, lookOf, plain, feet, feetOf, toRaw, touch, toBox, ridOf, kindOf, matTo, matOf, turnOf, degOf, posOf, famOf, attrTo, attrOf, marks, close };
}
const RbxMap = typeof INST_SCHEMA !== 'undefined' ? rbxMapOf({ INST_SCHEMA, instLabel, INST_LEN, INST_IMG_BUILTIN, MAT_LIST, RIG_PARTS, RIG_JOINTS, RIG_BODY, RIG_ROLE, rigCols, rigList, svcs: INST_K.svcs }, Luau, RbxT, Rbx, RbxLib) : null;
if (typeof module !== 'undefined') module.exports = rbxMapOf;
