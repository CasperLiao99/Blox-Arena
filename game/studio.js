/* =====================================================================
   studio.js — the Map Studio (their ask, 2026-12-16: "edit or make the map
   and the texture of the map like in Roblox Studio for me or admin, and
   show like teamwork in Roblox Studio when someone joins to make edits").
   The Owner and admins build arenas inside the game, online, together:
   Roblox Studio's way of working (its Home tab's tools and keys, Explorer,
   Properties, Team Create) in our look (studioui.js draws the panels).

   A map here is parts (maps.js's boxes: [x, y, z, sizeX, sizeY, sizeZ,
   colour, material, collides, ramp, name]) and starts ({ sp: a blue | b
   red | c green | f FFA, x, y, z, yaw }), each under an id. The server
   keeps the draft (server.js, Map Studio) and puts everyone's changes in,
   in the order they come, sending each to all who have the map open, its
   maker too: what you see is the server's map with your own changes that
   haven't come back yet laid on top again (view = doc + pend), so two
   people moving the same part end up seeing the same thing.

   Camera (as Studio's): hold the right button and move the mouse to look,
   W A S D to fly, Q / E down and up, Shift slower, the wheel in and out,
   F to look at what's selected. Click a part to select it (Shift or Ctrl:
   add or take off), drag on nothing for a box around several. Tools
   (Ctrl+1..4 or 1..4): Select, Move (six arrows), Scale (a handle on each
   face) and Rotate (a ring per axis: turns a quarter at a time; parts
   here are boxes along the axes, so quarter turns are what they can do).
   Ctrl+Z / Ctrl+Y undo and redo your own changes, Ctrl+C / V / D copy,
   paste and duplicate, Delete takes them out, Ctrl+R turns them round,
   Ctrl+T tips them over. Test walks the map as a player; Publish puts it
   in the game (mapstore.js), for the modes the admins pick for it.
   ===================================================================== */
'use strict';

/** the materials, as the picker lists them: [kind (World), name] */
const SD_MATS = [['tile', 'Panels'], ['stud', 'Plastic'], ['smooth', 'Smooth'], ['wood', 'Wood'], ['brick', 'Brick'], ['metal', 'Metal'],
  ['concrete', 'Concrete'], ['grass', 'Grass'], ['sand', 'Sand'], ['glass', 'Glass'], ['neon', 'Neon'], ['ceil', 'Roof'], ['ceilLight', 'Ceiling light']];
const SD_SWATCH = ['#ffffff', '#eef0f3', '#c4cad2', '#7b8592', '#2f3540', '#111418', '#ff5a52', '#c0563f', '#e8481a', '#f2b134', '#ffd24a', '#fff4c2',
  '#41d67a', '#3f9b4b', '#4a9a6a', '#3d8bff', '#3f7fc0', '#22d3ee', '#bfe3ff', '#c084fc', '#fb7185', '#7a5230', '#d9a23a', '#e3ddd2'];
const SD_SNAPS = [0, 0.1, 0.25, 0.5, 1, 2, 4];
const SD_SIDES = { a: { n: 'Blue start', c: '#3d8bff' }, b: { n: 'Red start', c: '#ff5a52' }, c: { n: 'Green start', c: '#41d67a' }, f: { n: 'FFA spot', c: '#c084fc' } };
/** Insert's parts: their size, colour, material, whether they collide, ramp */
const SD_INSERT = {
  block: { n: 'Block', v: [4, 1, 4, '#c4cad2', 'stud', true, 0] },
  wall: { n: 'Wall', v: [8, 3.2, 0.8, '#eef0f3', 'tile', true, 0] },
  floor: { n: 'Floor', v: [8, 0.2, 8, '#c4cad2', 'tile', true, 0] },
  ramp: { n: 'Ramp', v: [4, 2, 6, '#d5dae1', 'tile', true, '+z'] },
  light: { n: 'Light strip', v: [4, 0.12, 0.4, '#fff4c2', 'neon', false, 0] },
  glass: { n: 'Glass', v: [4, 3, 0.2, '#bfe3ff', 'glass', true, 0] }
};
const SD_AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const SD_AXC = ['#ff4d5e', '#46d36a', '#3d8bff'];
/** a quarter turn round +y: where a ramp's rise goes */
const SD_TURN_Y = { '+x': '-z', '-z': '-x', '-x': '+z', '+z': '+x' };
const sdIsPart = v => Array.isArray(v);
const sdNewId = () => Math.random().toString(36).slice(2, 8) + (Studio.idN++).toString(36);
const sdR = v => Math.round(v * 1000) / 1000;

const Studio = {
  on: false,              // in the studio (G.state 'studio')
  id: null, base: null, live: false, opening: null,
  meta: null, metaDoc: null,          // the map's settings: yours (view) and the server's
  doc: new Map(),         // the parts and starts as the server has them, in its order: id -> value
  pend: [],               // your changes not back from the server yet: [{ seq, ops }]
  view: new Map(),        // what you see: doc, yours on top
  seq: 0, idN: 1, rev: 0, saved: true,
  sel: [],                // your selection (ids)
  tool: 'select', snap: 0.5, speed: 1,
  cam: { x: 0, y: 20, z: 40, yaw: 0, pitch: -0.5 },
  keys: new Set(),
  who: new Map(),         // the others editing: their id -> { name, c, colors, cam: [x, y, z, yaw, pitch], sel, at, mesh, tag, box }
  me: '#3d8bff',          // your colour (the server's pick)
  hist: [], fut: [], clip: null,
  drag: null,             // a handle or a box being dragged
  testing: false,
  dirty: false, buildT: 0, camT: 0, camSent: '',

  canUse() { return Net.online && Account.isAdmin(); },

  init() {
    const v = new THREE.Vector3();
    this._v = v; this._ray = new THREE.Raycaster();
    addEventListener('keydown', e => this.key(e, true), true);
    addEventListener('keyup', e => this.key(e, false), true);
    addEventListener('blur', () => this.keys.clear());
    const cv = $('game-canvas');
    cv.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.moveP(e));
    addEventListener('pointerup', e => this.up(e));
    StudioUI.init();
  },

  // ---------------------------------------------------------------- the server
  onNet(m) {
    switch (m.t) {
      case 'sd_list': StudioUI.onList(m); break;
      case 'sd_open': this.onOpen(m); break;
      case 'sd_op': this.onOp(m); break;
      case 'sd_cam': { const w = this.who.get(m.by); if (w) w.cam = m.c; break; }
      case 'sd_sel': { const w = this.who.get(m.by); if (w) { w.sel = m.s || []; this.dirty = true; } break; }
      case 'sd_who': this.onWho(m); break;
      case 'sd_saved': this.saved = true; StudioUI.status(); break;
      case 'sd_err': UI.toast(String(m.text || 'Something went wrong.')); Sfx.play('empty', 0.6); break;
      case 'sd_gone': if (this.on && m.id === this.id) { this.leave(true); UI.toast(`${m.by} deleted this map.`); } else StudioUI.refreshHub(); break;
    }
  },
  /** open a map: a draft there already, or one to start (init: { meta, items, base }) */
  open(id, init) {
    if (!this.canUse()) { UI.toast('The Map Studio is for the Owner and admins, online.'); return; }
    if (G.state !== 'lobby' || Match.vote || Net.match) { UI.toast('Go back to the lobby first.'); return; }
    this.opening = id;
    Net.send(init ? { t: 'sd_open', id, init } : { t: 'sd_open', id });
  },
  /** a built-in map as a draft's start: its parts and starts under new ids */
  initFrom(map) {
    const items = [];
    // (each colour as #rrggbb, each size at least 0.01: what the server takes)
    for (const b of map.boxes) items.push([sdNewId(), [b[0], b[1], b[2], Math.max(0.01, b[3]), Math.max(0.01, b[4]), Math.max(0.01, b[5]), '#' + new THREE.Color(b[6]).getHexString(),
      b[7] || 'stud', b[8] !== false, b[9] || 0]]);
    const sp = map.spawns || {};
    for (const [k, list] of [['a', sp.a], ['b', sp.b], ['c', sp.c], ['f', sp.ffa]]) for (const s of list || []) items.push([sdNewId(), { sp: k, x: s.x, y: s.y || 0, z: s.z, yaw: s.yaw || 0 }]);
    return { base: MapStore.built[map.id] ? map.id : null, meta: { name: map.name, size: map.size.slice(), theme: { skyTop: map.theme.skyTop || '#4a86d8', skyHorizon: map.theme.skyHorizon || '#dbe8f5', ground: map.theme.ground || '#bfc2c0' } }, items };
  },
  /** a new map's start: a floor, walls round it, five starts a side */
  initNew(name, size) {
    const s = size, h = s / 2, items = [], P = '#c4cad2', Wc = '#eef0f3';
    const add = v => items.push([sdNewId(), v]);
    add([0, 0.015, 0, s, 0.03, s, P, 'tile', false, 0, 'Floor']);
    for (const [x, z, sx, sz] of [[0, -h - 1, s + 4, 2], [0, h + 1, s + 4, 2], [-h - 1, 0, 2, s], [h + 1, 0, 2, s]]) add([x, 4, z, sx, 8, sz, Wc, 'tile', true, 0, 'Wall']);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 3.4;
      add({ sp: 'a', x, y: 0, z: -h + 5, yaw: Math.PI });
      add({ sp: 'b', x, y: 0, z: h - 5, yaw: 0 });
    }
    return { base: null, meta: { name, size: [s, s], theme: { skyTop: '#4a86d8', skyHorizon: '#dbe8f5', ground: '#bfc2c0' } }, items };
  },
  onOpen(m) {
    if (!this.canUse()) return;
    this.opening = null;
    this.id = m.id; this.base = m.base || null; this.live = !!m.live; this.rev = m.rev | 0;
    this.doc = new Map(Array.isArray(m.items) ? m.items : []);
    this.metaDoc = m.meta; this.meta = m.meta;
    this.pend = []; this.view = new Map(this.doc); this.sel = []; this.hist = []; this.fut = []; this.saved = true;
    this.me = m.me || '#3d8bff';
    for (const w of this.who.values()) this.dropWho(w);
    this.who.clear();
    if (!this.on) this.enter(); else { this.loadWorld(); StudioUI.renderRibbon(); }
    for (const w of m.who || []) if (w.id !== Net.id) this.addWho(w);
    StudioUI.closeHub(true);
    StudioUI.render(); StudioUI.renderWho();
    if (this.who.size) Chat.system(`Editing with ${[...this.who.values()].map(w => w.name).join(', ')}.`);
  },
  /** someone's changes came back from the server (yours too: then they're off your pending list) */
  onOp(m) {
    if (!this.on) return;
    let meta = null;
    for (const op of m.ops || []) {
      if (op[0] === 'a') this.doc.set(op[1], op[2]);
      else if (op[0] === 's') { if (this.doc.has(op[1])) this.doc.set(op[1], op[2]); }
      else if (op[0] === 'd') this.doc.delete(op[1]);
      else if (op[0] === 'm') meta = op[1];
    }
    if (meta) this.metaDoc = meta;
    this.rev = m.rev | 0;
    if (m.by === Net.id) this.pend = this.pend.filter(p => p.seq !== m.seq);
    if (m.ops && m.ops.length) this.saved = false;
    this.refreshView(!!meta);
  },
  /** the view again: the server's map, your changes still on their way laid on top */
  refreshView(metaChanged) {
    const v = new Map(this.doc);
    let meta = this.metaDoc;
    for (const p of this.pend) meta = this.applyOps(v, p.ops) || meta;
    const oldSize = this.meta && this.meta.size, oldTheme = this.meta && JSON.stringify(this.meta.theme);
    this.view = v; this.meta = meta;
    this.sel = this.sel.filter(id => v.has(id));
    if (metaChanged && (JSON.stringify(meta.theme) !== oldTheme || !oldSize || oldSize[0] !== meta.size[0] || oldSize[1] !== meta.size[1])) this.loadWorld();
    else this.dirty = true;
    StudioUI.render();
  },
  applyOps(map, ops) {
    let meta = null;
    for (const op of ops) {
      if (op[0] === 'a') map.set(op[1], op[2]);
      else if (op[0] === 's') { if (map.has(op[1])) map.set(op[1], op[2]); }
      else if (op[0] === 'd') map.delete(op[1]);
      else if (op[0] === 'm') meta = Object.assign({}, this.meta, op[1], { theme: Object.assign({}, this.meta.theme, op[1].theme || {}) });
    }
    return meta;
  },
  /** your changes: in your view at once, off to the server */
  commit(ops) {
    if (!ops.length) return;
    const seq = ++this.seq;
    this.pend.push({ seq, ops });
    const meta = this.applyOps(this.view, ops);
    this.saved = false;
    Net.send({ t: 'sd_op', seq, ops });
    if (meta) { const th = JSON.stringify(this.meta.theme) !== JSON.stringify(meta.theme), sz = meta.size[0] !== this.meta.size[0] || meta.size[1] !== this.meta.size[1]; this.meta = meta; if (th || sz) this.loadWorld(); }
    this.sel = this.sel.filter(id => this.view.has(id));
    this.dirty = true;
    StudioUI.render();
  },
  /** changes ([[id, value or null: gone]]): yours, on the undo list (before: what to go back to, if not what's there now) */
  put(changes, opts) {
    const o = opts || {}, ops = [], before = [];
    for (const [id, v] of changes) {
      const was = this.view.has(id) ? this.view.get(id) : null;
      before.push([id, o.before && o.before.has(id) ? o.before.get(id) : was]);
      if (v === null) { if (was !== null) ops.push(['d', id]); }
      else ops.push([was !== null ? 's' : 'a', id, v]);
    }
    if (!o.noHist) { this.hist.push({ before, after: changes.slice() }); if (this.hist.length > 120) this.hist.shift(); this.fut = []; }
    this.commit(ops);
  },
  putMeta(patch) {
    const before = { name: this.meta.name, size: this.meta.size.slice(), theme: Object.assign({}, this.meta.theme) };
    this.hist.push({ mb: before, ma: patch }); this.fut = [];
    this.commit([['m', patch]]);
  },
  undo() {
    const e = this.hist.pop();
    if (!e) { UI.toast('Nothing to undo.'); return; }
    if (e.mb) this.commit([['m', e.mb]]); else this.put(e.before.filter(([id, v]) => v !== null || this.view.has(id)), { noHist: true });
    this.fut.push(e);
    Sfx.play('click', 0.4);
  },
  redo() {
    const e = this.fut.pop();
    if (!e) { UI.toast('Nothing to redo.'); return; }
    if (e.ma) this.commit([['m', e.ma]]); else this.put(e.after, { noHist: true });
    this.hist.push(e);
    Sfx.play('click', 0.4);
  },

  // ---------------------------------------------------------------- in and out
  enter() {
    UI.cover();
    Menus.clearUi();
    Lobby.exit();
    G.state = 'studio'; this.on = true; this.testing = false;
    Combat.ffa = false;
    FX.clearAll();
    const p = G.player;
    p.alive = false; p.rig.root.visible = false;
    G.agents = [p];
    G.cam.mode = 'tp';
    Input.unlock();
    UI.setHud('lobby'); UI.clearMatchHud();
    document.body.classList.add('in-studio');
    this.loadWorld();
    const sz = this.meta.size, R = Math.max(sz[0], sz[1]);
    Object.assign(this.cam, { x: 0, y: R * 0.42, z: R * 0.62, yaw: 0, pitch: -0.62 });
    this.giz = this.makeGizmo();
    World.scene.add(this.giz);
    StudioUI.enter();
  },
  /** out: back to the lobby (quiet: the server's already let you go) */
  leave(quiet) {
    if (!this.on) return;
    if (this.testing) this.stopTest(true);
    if (!quiet) Net.send({ t: 'sd_close' });
    this.on = false; this.id = null; this.drag = null;
    for (const w of this.who.values()) this.dropWho(w);
    this.who.clear();
    if (this.giz) { World.scene.remove(this.giz); this.giz = null; }
    this.clearOverlays();
    document.body.classList.remove('in-studio');
    StudioUI.leave();
    UI.cover();
    Lobby.enter();
    Lobby.refreshStats();
  },
  /** the map as the game plays it (World.load, a test, Publish): the parts in order, the starts by side */
  def() {
    const boxes = [], sp = { a: [], b: [], c: [], ffa: [] };
    for (const v of this.view.values()) {
      if (sdIsPart(v)) boxes.push(v);
      else sp[v.sp === 'f' ? 'ffa' : v.sp].push({ x: v.x, y: v.y, z: v.z, yaw: v.yaw });
    }
    const m = this.meta;
    return { id: this.id, name: m.name, size: m.size, theme: m.theme, boxes, spawns: { a: sp.a, b: sp.b, c: sp.c, ffa: sp.ffa.length ? sp.ffa : sp.a.concat(sp.b) }, exits: [], waypoints: [[0, 0]] };
  },
  loadWorld() {
    const d = this.def();
    World.load(d);
    this.lastBoxes = d.boxes;
    this.overlay = new THREE.Group();
    World.mapGroup.add(this.overlay);
    this.dirty = true; this.buildT = 0;
  },
  /** the map drawn again (at most every 0.1 s: someone dragging sends a stream of changes) */
  rebuild() {
    this.dirty = false;
    const lifted = this.drag && this.drag.lift ? this.drag.lift : null;
    const boxes = [];
    for (const [id, v] of this.view) if (sdIsPart(v) && !(lifted && lifted.has(id))) boxes.push(v);
    World.setBoxes(boxes, false);
    this.drawOverlays();
  },
  clearOverlays() {
    if (!this.overlay) return;
    for (const c of this.overlay.children.slice()) { this.overlay.remove(c); if (c.geometry) c.geometry.dispose(); }
  },
  /** the starts, selection boxes (yours, the others' in their colours), what's lifted for a drag */
  drawOverlays() {
    this.clearOverlays();
    const g = this.overlay;
    if (!g) return;
    const drag = this.drag, lifted = drag && drag.lift;
    // starts: a disc in the side's colour, an arrow where it faces, a post
    for (const [id, v] of this.view) {
      if (sdIsPart(v)) continue;
      const s = lifted && lifted.has(id) ? lifted.get(id) : v;
      g.add(this.startMesh(s));
    }
    // a drag: the parts lifted out of the map, drawn on their own as they go
    if (lifted) {
      const boxes = [...lifted.values()].filter(sdIsPart);
      if (boxes.length) for (const m of World.meshesFor(boxes, false)) g.add(m);
    }
    // selection boxes
    const val = id => (lifted && lifted.has(id) ? lifted.get(id) : this.view.get(id));
    const boxLines = (ids, col) => {
      const pos = [];
      for (const id of ids) {
        const v = val(id);
        if (!v) continue;
        const [lo, hi] = this.bounds(v, 0.04);
        const c = [[lo.x, lo.y, lo.z], [hi.x, lo.y, lo.z], [hi.x, lo.y, hi.z], [lo.x, lo.y, hi.z], [lo.x, hi.y, lo.z], [hi.x, hi.y, lo.z], [hi.x, hi.y, hi.z], [lo.x, hi.y, hi.z]];
        for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) pos.push(...c[a], ...c[b]);
      }
      if (!pos.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 }));
      l.renderOrder = 998;
      g.add(l);
    };
    for (const w of this.who.values()) boxLines(w.sel || [], w.c);
    boxLines(this.sel, '#2fb6ff');
  },
  startMesh(s) {
    const col = (SD_SIDES[s.sp] || SD_SIDES.f).c, grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 20), mat); disc.position.y = 0.05; grp.add(disc);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 })); post.position.y = 1.3; grp.add(post);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 12), mat);
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.25, -0.85); grp.add(arrow);
    grp.position.set(s.x, s.y, s.z); grp.rotation.y = s.yaw;
    return grp;
  },
  /** a part's or a start's box: [lo, hi] (pad: a little bigger) */
  bounds(v, pad) {
    const p = pad || 0;
    if (sdIsPart(v)) return [new THREE.Vector3(v[0] - v[3] / 2 - p, v[1] - v[4] / 2 - p, v[2] - v[5] / 2 - p), new THREE.Vector3(v[0] + v[3] / 2 + p, v[1] + v[4] / 2 + p, v[2] + v[5] / 2 + p)];
    return [new THREE.Vector3(v.x - 0.9 - p, v.y - p, v.z - 0.9 - p), new THREE.Vector3(v.x + 0.9 + p, v.y + 2.6 + p, v.z + 0.9 + p)];
  },
  /** the box round a set of ids: { lo, hi, c (its middle) } */
  boxOf(ids, vals) {
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const id of ids) {
      const v = vals ? vals.get(id) : this.view.get(id);
      if (!v) continue;
      const [a, b] = this.bounds(v);
      lo.min(a); hi.max(b);
    }
    if (lo.x === Infinity) return null;
    return { lo, hi, c: lo.clone().add(hi).multiplyScalar(0.5) };
  },

  // ---------------------------------------------------------------- the others (Team Create)
  addWho(w) {
    const o = { id: w.id, name: String(w.name || 'Someone'), c: w.c || '#ffffff', colors: w.colors, cam: w.cam || null, sel: w.sel || [], at: null };
    // their camera: a small body in their colour with a lens, their name over it (the tag layer: studioui.js)
    const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: o.c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.62, 1.0), mat); grp.add(body);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.42, 14), new THREE.MeshBasicMaterial({ color: '#1b1f27' }));
    lens.rotation.x = Math.PI / 2; lens.position.z = -0.68; grp.add(lens);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), mat); top.position.y = 0.4; grp.add(top);
    grp.visible = false;
    World.scene.add(grp);
    o.mesh = grp;
    o.tag = StudioUI.makeTag(o);
    this.who.set(o.id, o);
    return o;
  },
  dropWho(w) {
    if (w.mesh) { World.scene.remove(w.mesh); w.mesh.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
    if (w.tag) w.tag.remove();
  },
  onWho(m) {
    if (!this.on) return;
    if (m.add && m.add.id !== Net.id) {
      const old = this.who.get(m.add.id);
      if (old) this.dropWho(old);
      const w = this.addWho(m.add);
      Chat.system(`${w.name} joined the edit.`);
      StudioUI.toastWho(w, 'joined');
      Sfx.play('go', 0.4);
    }
    if (m.del) {
      const w = this.who.get(m.del);
      if (w) { this.dropWho(w); this.who.delete(m.del); Chat.system(`${w.name} left the edit.`); }
      this.dirty = true;
    }
    StudioUI.renderWho();
  },
  /** go to where someone's camera is (a click on them in the Team list) */
  goTo(id) {
    const w = this.who.get(id);
    if (!w || !w.cam) return;
    const [x, y, z, yaw, pitch] = w.cam;
    Object.assign(this.cam, { x: x + Math.sin(yaw) * 3, y: y + 1, z: z + Math.cos(yaw) * 3, yaw, pitch });
  },

  // ---------------------------------------------------------------- each frame
  update(dt) {
    if (this.testing) { this.updateTest(dt); return; }
    const c = this.cam, typing = Chat.isTyping() || StudioUI.typing();
    // the camera: look with the right button held (Input locks the pointer for it, as the lobby's), fly with the keys
    if (Input.locked) {
      const k = Settings.data.sens * ROBLOX_MOUSE_DELTA * ROBLOX_RAD_PER_PX;
      c.yaw -= Input.mouse.dx * k;
      c.pitch = clamp(c.pitch - Input.mouse.dy * k * 0.77, -1.55, 1.55);
    }
    const f = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    const r = new THREE.Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    if (!typing) {
      const K = this.keys, sp = 26 * this.speed * (K.has('ShiftLeft') || K.has('ShiftRight') ? 0.3 : 1) * dt, ctl = K.has('ControlLeft') || K.has('ControlRight');
      if (!ctl) {
        const mv = new THREE.Vector3();
        if (K.has('KeyW')) mv.add(f); if (K.has('KeyS')) mv.sub(f);
        if (K.has('KeyD')) mv.add(r); if (K.has('KeyA')) mv.sub(r);
        if (K.has('KeyE')) mv.y += 1; if (K.has('KeyQ')) mv.y -= 1;
        c.x += mv.x * sp; c.y += mv.y * sp; c.z += mv.z * sp;
      }
    }
    if (Input.mouse.wheel) { const d = -Input.mouse.wheel * 3.2 * this.speed; c.x += f.x * d; c.y += f.y * d; c.z += f.z * d; }
    const cam = World.camera;
    cam.position.set(c.x, c.y, c.z);
    cam.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    // where your camera is, for the others (a few times a second, when it moved)
    this.camT -= dt;
    if (this.camT <= 0) {
      const msg = [sdR(c.x), sdR(c.y), sdR(c.z), sdR(c.yaw), sdR(c.pitch)], s = msg.join();
      if (s !== this.camSent) { this.camSent = s; Net.send({ t: 'sd_cam', c: msg }); }
      this.camT = 0.1;
    }
    // the others' cameras, eased toward where they were last
    for (const w of this.who.values()) {
      if (!w.cam) { w.mesh.visible = false; continue; }
      const [x, y, z, yaw, pitch] = w.cam;
      if (!w.at) w.at = { x, y, z, yaw, pitch };
      const a = w.at, k = 1 - Math.exp(-12 * dt);
      a.x += (x - a.x) * k; a.y += (y - a.y) * k; a.z += (z - a.z) * k;
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * k; a.pitch += (pitch - a.pitch) * k;
      // (right where yours is, as when you both open a map: not drawn, or its lens fills your screen. The name tag goes with it)
      w.mesh.visible = Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) > 2.5;
      w.mesh.position.set(a.x, a.y, a.z);
      w.mesh.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    }
    StudioUI.placeTags();
    // the map again when it changed (not more than ten times a second)
    this.buildT -= dt;
    if (this.dirty && this.buildT <= 0) { this.rebuild(); this.buildT = 0.1; }
    this.placeGizmo();
  },

  // ---------------------------------------------------------------- picking
  /** the pointer's ray (client x, y) */
  rayAt(x, y) {
    const ndc = new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    this._ray.setFromCamera(ndc, World.camera);
    return this._ray.ray;
  },
  /** the nearest part or start under the pointer: its id, or null */
  pick(x, y) {
    const ray = this.rayAt(x, y), box = new THREE.Box3(), hit = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const [id, v] of this.view) {
      const [lo, hi] = this.bounds(v);
      box.set(lo, hi);
      if (!ray.intersectBox(box, hit)) continue;
      const d = hit.distanceTo(ray.origin);
      // (inside a big part, a floor you stand over: what's in it still comes first)
      const inside = box.containsPoint(ray.origin);
      const score = inside ? d + 1e4 : d;
      if (score < bd) { bd = score; best = id; }
    }
    return best;
  },
  select(ids, add) {
    const list = ids.filter(id => this.view.has(id));
    if (add) { const s = new Set(this.sel); for (const id of list) { if (s.has(id)) s.delete(id); else s.add(id); } this.sel = [...s]; }
    else this.sel = list;
    Net.send({ t: 'sd_sel', s: this.sel.slice(0, 500) });
    this.dirty = true;
    StudioUI.render();
  },
  setTool(t) { this.tool = t; StudioUI.renderTools(); },

  // ---------------------------------------------------------------- the handles (Move, Scale, Rotate)
  makeGizmo() {
    const g = new THREE.Group();
    const mat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
    g.userData.move = new THREE.Group(); g.userData.scale = new THREE.Group(); g.userData.rotate = new THREE.Group();
    for (let a = 0; a < 3; a++) {
      for (const s of [1, -1]) {
        // Move: an arrow each way along each axis
        const arrow = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), mat(SD_AXC[a])); shaft.position.y = 0.95;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 14), mat(SD_AXC[a])); tip.position.y = 1.8;
        const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.9, 8), new THREE.MeshBasicMaterial({ visible: false })); grab.position.y = 1.2;
        arrow.add(shaft, tip, grab);
        this.aim(arrow, a, s);
        for (const m of [shaft, tip, grab]) m.userData = { h: 'move', a, s };
        g.userData.move.add(arrow);
        // Scale: a ball on each face
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), mat(SD_AXC[a]));
        ball.userData = { h: 'scale', a, s };
        g.userData.scale.add(ball);
      }
      // Rotate: a ring round each axis
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 6, 48), mat(SD_AXC[a]));
      const grabR = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 6, 48), new THREE.MeshBasicMaterial({ visible: false }));
      for (const m of [ring, grabR]) { if (a === 0) m.rotation.y = Math.PI / 2; else if (a === 1) m.rotation.x = Math.PI / 2; m.userData = { h: 'rotate', a }; }
      g.userData.rotate.add(ring, grabR);
    }
    g.add(g.userData.move, g.userData.scale, g.userData.rotate);
    g.traverse(o => { o.renderOrder = 999; });
    g.visible = false;
    return g;
  },
  /** an arrow (built up +y) along axis a, way s */
  aim(o, a, s) {
    if (a === 0) o.rotation.z = -s * Math.PI / 2;
    else if (a === 2) o.rotation.x = s * Math.PI / 2;
    else if (s < 0) o.rotation.x = Math.PI;
  },
  placeGizmo() {
    const g = this.giz;
    if (!g) return;
    const vals = this.drag && this.drag.lift ? new Map([...this.view, ...this.drag.lift]) : null;
    const bx = this.sel.length && this.tool !== 'select' ? this.boxOf(this.sel, vals) : null;
    g.visible = !!bx;
    if (!bx) return;
    const k = Math.max(0.35, World.camera.position.distanceTo(bx.c) * 0.075);
    g.position.copy(bx.c);
    g.userData.move.visible = this.tool === 'move';
    g.userData.rotate.visible = this.tool === 'rotate';
    g.userData.scale.visible = this.tool === 'scale';
    g.userData.move.scale.setScalar(k);
    g.userData.rotate.scale.setScalar(k);
    // (the balls sit just off each face of the selection's box, kept their size on screen)
    const half = bx.hi.clone().sub(bx.lo).multiplyScalar(0.5);
    g.userData.scale.children.forEach(ball => {
      const { a, s } = ball.userData;
      ball.position.set(0, 0, 0);
      ball.position.setComponent(a, s * (half.getComponent(a) + 0.5 * k));
      ball.scale.setScalar(k);
    });
  },
  /** the handle under the pointer: its userData, or null */
  pickHandle(x, y) {
    if (!this.giz || !this.giz.visible) return null;
    this.rayAt(x, y);
    const grp = this.giz.userData[this.tool];
    if (!grp || !grp.visible) return null;
    const hits = this._ray.intersectObject(grp, true);
    return hits.length ? hits[0].object.userData : null;
  },

  // ---------------------------------------------------------------- the pointer
  down(e) {
    if (!this.on || this.testing || e.button !== 0 || Input.locked) return;
    const h = this.pickHandle(e.clientX, e.clientY);
    if (h && h.h) { this.startDrag(h, e); e.preventDefault(); return; }
    this.press = { x: e.clientX, y: e.clientY, add: e.shiftKey || e.ctrlKey || e.metaKey, box: false };
  },
  moveP(e) {
    if (!this.on) return;
    if (this.drag) { this.dragTo(e.clientX, e.clientY, e); return; }
    const p = this.press;
    if (!p) return;
    if (!p.box && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) p.box = true;
    if (p.box) StudioUI.marquee(p.x, p.y, e.clientX, e.clientY);
  },
  up(e) {
    if (!this.on) return;
    if (this.drag) { this.endDrag(); return; }
    const p = this.press;
    this.press = null;
    if (!p || e.button !== 0) return;
    if (p.box) {
      StudioUI.marquee(null);
      // (what's wholly inside the box: a box round a few parts doesn't take the floor they stand on, or the walls round them)
      const x0 = Math.min(p.x, e.clientX), x1 = Math.max(p.x, e.clientX), y0 = Math.min(p.y, e.clientY), y1 = Math.max(p.y, e.clientY), v = this._v, out = [];
      for (const [id, val] of this.view) {
        const [lo, hi] = this.bounds(val);
        let inside = true;
        for (let i = 0; i < 8 && inside; i++) {
          v.set(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z).project(World.camera);
          const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
          inside = v.z < 1 && sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
        }
        if (inside) out.push(id);
      }
      this.select(out, p.add);
      return;
    }
    const id = this.pick(e.clientX, e.clientY);
    if (id) this.select([id], p.add);
    else if (!p.add) this.select([]);
  },
  /** a handle grabbed: what's selected comes out of the map, to be drawn on its own while it moves */
  startDrag(h, e) {
    const start = new Map();
    for (const id of this.sel) start.set(id, this.view.get(id));
    const bx = this.boxOf(this.sel);
    if (!bx) return;
    this.drag = { h, start, lift: new Map(start), c: bx.c.clone(), x0: e.clientX, y0: e.clientY, sentT: 0, steps: 0, ang: 0 };
    if (h.h !== 'rotate') {
      const A = SD_AX[h.a].clone(), camDir = new THREE.Vector3();
      World.camera.getWorldDirection(camDir);
      const n = camDir.clone().sub(A.clone().multiplyScalar(camDir.dot(A)));
      if (n.lengthSq() < 1e-6) n.set(A.y, A.z, A.x);
      this.drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), bx.c);
      this.drag.p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(this.drag.plane, new THREE.Vector3());
    } else {
      const A = SD_AX[h.a];
      this.drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A.clone(), bx.c);
      const p0 = this.rayAt(e.clientX, e.clientY).intersectPlane(this.drag.plane, new THREE.Vector3());
      this.drag.a0 = p0 ? this.angleOn(p0, h.a, bx.c) : 0;
    }
    this.rebuild();
  },
  angleOn(p, a, c) {
    const d = p.clone().sub(c);
    return a === 0 ? Math.atan2(d.z, d.y) : a === 1 ? Math.atan2(d.x, d.z) : Math.atan2(d.y, d.x);
  },
  snapTo(d) { const s = this.snap; return s > 0 ? Math.round(d / s) * s : d; },
  dragTo(x, y) {
    const D = this.drag, h = D.h;
    const p = this.rayAt(x, y).intersectPlane(D.plane, new THREE.Vector3());
    if (!p) return;
    const lift = new Map();
    if (h.h === 'move' || h.h === 'scale') {
      if (!D.p0) return;
      const A = SD_AX[h.a], d = this.snapTo(p.clone().sub(D.p0).dot(A));
      for (const [id, v] of D.start) {
        if (h.h === 'move') {
          if (sdIsPart(v)) { const n = v.slice(); n[h.a] = sdR(v[h.a] + d); lift.set(id, n); }
          else { const n = Object.assign({}, v); n['xyz'[h.a]] = sdR(v['xyz'[h.a]] + d); lift.set(id, n); }
        } else {
          if (!sdIsPart(v)) { lift.set(id, v); continue; }
          const n = v.slice(), min = Math.max(0.05, this.snap || 0.05), was = v[3 + h.a];
          const size = Math.max(min, sdR(was + d * h.s));
          n[3 + h.a] = size; n[h.a] = sdR(v[h.a] + h.s * (size - was) / 2);
          lift.set(id, n);
        }
      }
    } else {
      // Rotate: a quarter turn each time the pointer goes another 45 degrees round the ring
      const ang = this.angleOn(p, h.a, D.c), dA = Math.atan2(Math.sin(ang - D.a0), Math.cos(ang - D.a0));
      const steps = Math.round(dA / (Math.PI / 2));
      if (steps === D.steps) return;
      D.steps = steps;
      const r = this.turned(D.start, h.a, steps, D.c);
      if (!r) return;
      for (const [id, v] of r) lift.set(id, v);
    }
    D.lift = lift;
    // (the others see it move: a few times a second, as plain changes; the end of it is the one that's undone)
    const now = performance.now();
    if (now - D.sentT > 120) { D.sentT = now; this.commit([...lift].map(([id, v]) => ['s', id, v])); D.sent = true; }
    else this.drawOverlays();
  },
  endDrag() {
    const D = this.drag;
    this.drag = null;
    if (!D) return;
    const changed = [...D.lift].filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(D.start.get(id)));
    if (changed.length) { this.put(changed, { before: D.start }); Sfx.play('click', 0.35); }
    else if (D.sent) this.put([...D.start], { noHist: true });
    this.rebuild();
  },
  /** values turned a quarter turn `steps` times round axis a (through c): null if it can't be (a ramp tipped over) */
  turned(vals, a, steps, c) {
    const q = ((steps % 4) + 4) % 4, out = new Map();
    if (!q) { for (const [id, v] of vals) out.set(id, v); return out; }
    for (const [id, v] of vals) if (a !== 1 && sdIsPart(v) && v[9]) { UI.toast('Ramps only turn round (the green ring, or Ctrl+R).'); return null; }
    const rot = (x, y, z) => {        // one quarter turn round +a
      if (a === 1) return [z, y, -x];
      if (a === 0) return [x, -z, y];
      return [-y, x, z];
    };
    for (const [id, v] of vals) {
      let x, y, z;
      if (sdIsPart(v)) { x = v[0] - c.x; y = v[1] - c.y; z = v[2] - c.z; } else { x = v.x - c.x; y = v.y - c.y; z = v.z - c.z; }
      let s = sdIsPart(v) ? [v[3], v[4], v[5]] : null, ramp = sdIsPart(v) ? v[9] : 0, yaw = sdIsPart(v) ? 0 : v.yaw;
      for (let i = 0; i < q; i++) {
        [x, y, z] = rot(x, y, z);
        if (s) s = a === 1 ? [s[2], s[1], s[0]] : a === 0 ? [s[0], s[2], s[1]] : [s[1], s[0], s[2]];
        if (ramp) ramp = SD_TURN_Y[ramp];
        if (a === 1) yaw += Math.PI / 2;
      }
      // (turned about the middle of the box, a part can land half way between the snap's steps: kept as it is)
      if (sdIsPart(v)) { const n = v.slice(); n[0] = sdR(c.x + x); n[1] = sdR(c.y + y); n[2] = sdR(c.z + z); n[3] = s[0]; n[4] = s[1]; n[5] = s[2]; n[9] = ramp || 0; out.set(id, n); }
      else out.set(id, Object.assign({}, v, { x: sdR(c.x + x), y: sdR(c.y + y), z: sdR(c.z + z), yaw: sdR(Math.atan2(Math.sin(yaw), Math.cos(yaw))) }));
    }
    return out;
  },
  /** Ctrl+R / Ctrl+T: what's selected, turned round (y) or tipped over (x) a quarter */
  turnSel(a) {
    if (!this.sel.length) return;
    const vals = new Map(this.sel.map(id => [id, this.view.get(id)])), bx = this.boxOf(this.sel);
    const r = bx && this.turned(vals, a, 1, bx.c);
    if (r) { this.put([...r]); Sfx.play('click', 0.4); }
  },

  // ---------------------------------------------------------------- Insert, clipboard, delete
  /** where a new part goes: on what the middle of the screen looks at, else in front of you on the ground */
  aimPoint() {
    const cam = World.camera, d = new THREE.Vector3();
    cam.getWorldDirection(d);
    const o = cam.position.clone(), n = new THREE.Vector3();
    const t = World.surface(o, d, 300, n);
    if (t > 0) return { p: o.add(d.multiplyScalar(t)), n };
    const p = cam.position.clone().add(d.setY(0).normalize().multiplyScalar(14));
    p.y = 0;
    return { p, n: new THREE.Vector3(0, 1, 0) };
  },
  insert(kind) {
    const { p, n } = this.aimPoint(), id = sdNewId(), s = this.snap || 0.5, sn = v => Math.round(v / s) * s;
    let v;
    if (SD_SIDES[kind]) v = { sp: kind, x: sdR(sn(p.x)), y: sdR(Math.max(0, p.y)), z: sdR(sn(p.z)), yaw: sdR(this.cam.yaw + Math.PI) };
    else {
      const t = SD_INSERT[kind];
      if (!t) return;
      v = [0, 0, 0, ...t.v.slice(0, 7)];
      // (resting on what was hit: the middle that far out of the face, along its normal)
      v[0] = sdR(sn(p.x + n.x * v[3] / 2)); v[2] = sdR(sn(p.z + n.z * v[5] / 2));
      v[1] = sdR(Math.max(v[4] / 2, p.y + (n.y > 0.5 ? v[4] / 2 : n.y * v[4] / 2)));
      v[10] = t.n;
    }
    this.put([[id, v]]);
    this.select([id]);
    if (this.tool === 'select') this.setTool('move');
    Sfx.play('equip', 0.5);
  },
  copy() {
    if (!this.sel.length) return false;
    this.clip = this.sel.map(id => this.view.get(id)).filter(Boolean).map(v => (sdIsPart(v) ? v.slice() : Object.assign({}, v)));
    UI.toast(`Copied ${this.clip.length} ${this.clip.length === 1 ? 'thing' : 'things'}.`);
    return true;
  },
  /** paste: the copies where they were (dup) or moved over to what the screen's middle looks at */
  paste(dup) {
    const list = dup ? this.sel.map(id => this.view.get(id)).filter(Boolean) : this.clip;
    if (!list || !list.length) return;
    let off = new THREE.Vector3();
    if (!dup) {
      const vals = new Map(list.map((v, i) => [String(i), v])), bx = this.boxOf([...vals.keys()], vals), { p } = this.aimPoint();
      if (bx) { off = p.clone().sub(bx.c); off.y = p.y - bx.lo.y; const s = this.snap || 0.5; off.x = Math.round(off.x / s) * s; off.z = Math.round(off.z / s) * s; }
    }
    const ch = list.map(v => {
      const id = sdNewId();
      if (sdIsPart(v)) { const n = v.slice(); n[0] = sdR(n[0] + off.x); n[1] = sdR(n[1] + off.y); n[2] = sdR(n[2] + off.z); return [id, n]; }
      return [id, Object.assign({}, v, { x: sdR(v.x + off.x), y: sdR(v.y + off.y), z: sdR(v.z + off.z) })];
    });
    this.put(ch);
    this.select(ch.map(c => c[0]));
    if (this.tool === 'select') this.setTool('move');
    Sfx.play('equip', 0.45);
  },
  del() {
    if (!this.sel.length) return;
    const n = this.sel.length;
    this.put(this.sel.map(id => [id, null]));
    this.sel = [];
    Net.send({ t: 'sd_sel', s: [] });
    Sfx.play('click', 0.5);
    StudioUI.render();
    StudioUI.flash(`Deleted ${n}.`);
  },
  /** F: the camera to what's selected */
  focus() {
    const bx = this.boxOf(this.sel);
    if (!bx) return;
    const R = Math.max(3, bx.hi.distanceTo(bx.lo)) * 0.9 + 4, c = this.cam;
    const f = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    c.x = bx.c.x - f.x * R; c.y = bx.c.y - f.y * R; c.z = bx.c.z - f.z * R;
  },
  /** a change from the Properties panel to everything selected: fn(value) -> its new value (or the same) */
  edit(fn) {
    const ch = [];
    for (const id of this.sel) {
      const v = this.view.get(id);
      if (!v) continue;
      const n = fn(sdIsPart(v) ? v.slice() : Object.assign({}, v));
      if (n && JSON.stringify(n) !== JSON.stringify(v)) ch.push([id, n]);
    }
    if (ch.length) this.put(ch);
  },

  // ---------------------------------------------------------------- keys
  key(e, down) {
    if (!this.on) return;
    const typing = Chat.isTyping() || StudioUI.typing() || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName));
    if (!down) { this.keys.delete(e.code); return; }
    if (this.testing) {
      // (Esc: the browser lets the mouse go; with it free, the test stops. Never the game's own Esc menu)
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!Input.locked) this.stopTest(); }
      return;
    }
    if (typing) return;
    this.keys.add(e.code);
    const ctl = e.ctrlKey || e.metaKey;
    const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === 'Escape') { done(); if (StudioUI.closeMenus()) return; if (this.sel.length) this.select([]); return; }
    if (ctl && e.code === 'KeyZ') { done(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (ctl && e.code === 'KeyY') { done(); this.redo(); return; }
    if (ctl && e.code === 'KeyC') { done(); this.copy(); return; }
    if (ctl && e.code === 'KeyX') { done(); if (this.copy()) this.del(); return; }
    if (ctl && e.code === 'KeyV') { done(); this.paste(false); return; }
    if (ctl && e.code === 'KeyD') { done(); this.paste(true); return; }
    if (ctl && e.code === 'KeyR') { done(); this.turnSel(1); return; }
    if (ctl && e.code === 'KeyT') { done(); this.turnSel(0); return; }
    if (ctl && e.code === 'KeyA') { done(); this.select([...this.view.keys()]); return; }
    const tools = { Digit1: 'select', Digit2: 'move', Digit3: 'scale', Digit4: 'rotate' };
    if (tools[e.code]) { done(); this.setTool(tools[e.code]); return; }
    if (e.code === 'Delete' || e.code === 'Backspace') { done(); this.del(); return; }
    if (e.code === 'KeyF' && !ctl) { done(); this.focus(); return; }
    // (the game's own keys do nothing in here: Tab's list, the Esc menu, weapons...)
    if (!ctl && !/^(Key[WASDQE]|Shift|Control|Alt|Meta)/.test(e.code) && e.code !== 'Slash' && e.code !== 'Enter') e.stopImmediatePropagation();
  },

  // ---------------------------------------------------------------- Test: walk it as a player
  test() {
    if (this.testing) return;
    const { p } = this.aimPoint(), pl = G.player;
    this.testing = true;
    this.camSaved = Object.assign({}, this.cam);
    this.select([]);
    this.giz.visible = false;
    World.setBoxes(this.def().boxes, false);
    this.dirty = false;
    pl.team = 'range';
    pl.setUnarmed(false);
    pl.setLoadout(Settings.data.loadout.slice());
    pl.spawn({ x: p.x, y: p.y + 0.1, z: p.z, yaw: this.cam.yaw });
    G.cam.mode = 'fp'; G.cam.yaw = this.cam.yaw; G.cam.pitch = 0;
    UI.setHud('combat');
    UI.renderHotbar(); UI.onWeaponChanged();
    if (this.overlay) this.overlay.visible = false;
    StudioUI.testing(true);
    Input.lock();
    Chat.system('Testing the map: click to look round, Esc then Stop (or Esc again) to go back to editing.');
  },
  updateTest(dt) {
    const p = G.player;
    PlayerCtl.update(dt);
    p.update(dt, false);
    if (!p.alive && p.deadT > 1.2) { const s = this.camSaved; p.spawn({ x: s.x, y: 0, z: s.z, yaw: s.yaw }); }
    p.animate(dt, PlayerCtl.showBody());
    PlayerCtl.placeCamera(dt);
  },
  stopTest(quiet) {
    if (!this.testing) return;
    this.testing = false;
    const p = G.player;
    p.alive = false; p.rig.root.visible = false;
    p.setUnarmed(true);
    VM.hide && VM.hide();
    G.cam.mode = 'tp';
    Input.unlock();
    UI.setHud('lobby');
    Object.assign(this.cam, this.camSaved || {});
    if (this.overlay) this.overlay.visible = true;
    StudioUI.testing(false);
    this.dirty = true;
    if (!quiet) Sfx.play('click', 0.5);
  },

  // ---------------------------------------------------------------- Publish
  /** where bots wander on it: open floor, spread out (World's colliders: the map as it is now) */
  waypoints() {
    const [sx, sz] = this.meta.size, out = [], step = Math.max(6, Math.round(Math.max(sx, sz) / 12));
    for (let x = -sx / 2 + step / 2; x < sx / 2; x += step) for (let z = -sz / 2 + step / 2; z < sz / 2; z += step) {
      if (World.boxFree(x, 0.06, z, 0.75, 2.6)) out.push([sdR(x), sdR(z)]);
    }
    return out.slice(0, 80);
  },
  publish() {
    const v = [...this.view.values()];
    const a = v.filter(s => !sdIsPart(s) && s.sp === 'a').length, b = v.filter(s => !sdIsPart(s) && s.sp === 'b').length;
    if (!a || !b) { UI.toast('Place at least one blue start and one red start first (Insert, Starts).'); Sfx.play('empty', 0.6); return; }
    World.setBoxes(this.def().boxes, false);
    Net.send({ t: 'sd_pub', wp: this.waypoints() });
    this.dirty = true;
    StudioUI.flash('Publishing…');
  }
};
