/* =====================================================================
   rbx_edit.js — what the Map Studio's Command Bar runs on (their ask,
   2026-12-22: "and also add a command bar like roblox studio"; the bar
   itself: studiocmd.js): a copy of the open map as its scripts see it
   (rbx.js, side 'edit'), kept in step with the map. What you or anyone else
   changes goes in the copy (pull); what a command changes goes back in the
   map (push), all of one command's as one Undo. It's there from the first
   command on, so what a command leaves behind (_G, a connection, a loop that
   waits) goes on while you edit, as in Roblox Studio.
     Only what's been changed is written back, the rest of a thing just as it
   was: so what a map keeps and scripts don't see stays. What a map can't keep
   (a Humanoid by itself, a part in a part, CanTouch...) is said in Output,
   not lost without a word.
   ===================================================================== */
'use strict';

/** a part's properties that a map keeps (rbx_map.js toBox), those that are the same ones by another name, and what every thing has */
const RE_PART = ['CFrame', 'Size', 'Shape', 'Color', 'Material', 'Transparency', 'Reflectance', 'CastShadow', 'Anchored', 'CanCollide', 'Locked'];
const RE_KEPT = new Set(['Name', 'Parent', 'Source', 'PrimaryPart', 'WorldPivot', 'Position', 'Orientation', 'Rotation', 'BrickColor']);
const RE_HUM = ['Health', 'MaxHealth', 'DisplayName', 'RigType'];          // (a Rig's Humanoid's, besides what its Properties have: the Rig has those)
const RE_LIMB = RE_PART.filter(k => k !== 'Size' && k !== 'Shape');         // (one of a Rig's body: its CFrame, all of the Rig's)
const RE_MOST = 10000;          // things in a map (server.js SD_MAX)
const RE_SRC = 200000;          // letters in a script (instances.js src)
const RE_WAIT = 100;            // ms: how often what a command that goes on has changed is put in the map
const RE_NONE = new Set();

const RbxEdit = {
  vm: null,
  at: new Map(),            // an item's id (studio.js view: a part, a Model, a service...) -> what it is for scripts
  ids: new Map(),           // and back
  seen: new Map(),          // an item's id -> its value, as the copy has it
  raw: new WeakMap(),       // an object in an item (a Script, a TextLabel...) -> it as the map keeps it
  refs: new Set(),          // what goes by another thing (a Weld, an ObjectValue, a Model): found again when things come and go
  ch: new Map(),            // what commands have changed since the last push: it -> its properties' names ('@tags', '@attrs')
  homes: new Set(),         // ... what something's been taken out of
  struct: false,            // ... something's been made, moved or taken out
  sigs: new Set(),          // the events something's listened to (rbx.js Signal)
  mute: 0, edits: -1, view: null, cam: null, want: null, step: null, recId: null, stops: [], sent: 0, selKey: '', nos: [], told: new WeakSet(), toldP: new Set(),

  // ================================================================ begun, over
  /** the copy, made: with the first command in a map */
  open() {
    this.close();
    const vm = this.vm = new Rbx.VM({
      side: 'edit', studio: true, limit: 5000, out: (k, text, sc, line) => this.say(k, text, sc, line),
      host: {
        sel: () => this.sel(), pick: l => { this.want = l; }, mark: () => this.push(true), undo: d => this.undo(d), can: d => { this.push(); return (d > 0 ? Studio.hist : Studio.fut).length > 0; },
        forget: () => { this.push(true); Studio.hist = []; Studio.fut = []; }, rec: () => this.rec(), recOn: id => !!this.recId && (id === undefined || id === this.recId), recEnd: (id, op) => this.recEnd(id, op)
      }
    });
    vm.hooks.push({ set: (o, k) => this.mark(o, k), par: (o, was) => this.moved(o, was), attr: o => this.mark(o, '@attrs'), tag: o => this.mark(o, '@tags') });
    vm.rebody = RbxMap.rebody;          // (a Rig's body, one of its joints changed: rbx_lib.js settle)
    this.stds = new Set([...RbxMap.STD.values()].map(s => s.i));
    const l = vm.onListen;
    vm.onListen = (o, k, s) => { if (l) l(o, k, s); this.sigs.add(s); };
    this.pull();
    this.eye();
  },
  /** out of the map: nothing of it goes on */
  close() {
    const vm = this.vm;
    this.vm = null;
    if (vm) { this.mute++; try { vm.stop(); } finally { this.mute--; } }
    this.at = new Map(); this.ids = new Map(); this.seen = new Map(); this.raw = new WeakMap(); this.refs = new Set(); this.ch = new Map(); this.homes = new Set(); this.struct = false;
    this.edits = -1; this.view = this.cam = this.want = this.step = this.recId = null; this.stops = []; this.sigs = new Set(); this.nos = []; this.told = new WeakSet(); this.toldP = new Set(); this.selKey = '';
  },
  /** f, with nothing it does to the copy taken for a command's */
  quietly(f) { this.mute++; try { return f(); } finally { this.mute--; } },

  // ================================================================ a command
  /** src run, what it's changed put in the map. false: it can't be read (Output says why) */
  async run(src) {
    await RbxGame.load();
    if (!Studio.on || Studio.testing) return true;
    SdCode.saveAll();          // (what's being typed in a script: the map's first)
    if (!this.vm) this.open(); else { this.push(); this.pull(); this.eye(); }
    this.step = this.want = null;
    const th = this.vm.command(src);
    if (th) this.stops.push(th.C);
    this.push();
    this.picked();
    this.choose();
    this.sent = performance.now();
    return !!th;
  },
  /** each frame of the Studio's: what waits goes on (studiocmd.js tick) */
  tick(dt) {
    const vm = this.vm;
    if (!vm || (!vm.q.length && !this.going())) return;
    if (this.edits !== Studio.edits || this.view !== Studio.view) { this.push(); this.pull(); }
    this.eye();
    this.picked();
    vm.step(Math.min(dt, 0.1));
    vm.run_.fire('PreRender', dt); vm.run_.fire('RenderStepped', dt); vm.drain();
    const now = performance.now();
    if (now - this.sent > RE_WAIT || !this.waiting()) { this.sent = now; this.push(); }
    this.look();
    this.choose();
  },
  /** is a command still going: waiting (task.wait), or something it's tweening? */
  waiting() { const vm = this.vm; return !!vm && (vm.sleep.length > 0 || vm.tweens.size > 0); },
  /** ... or something of a command's still connected to an event */
  going() { if (this.waiting()) return true; for (const s of this.sigs) for (const c of s.list) if (this.mine(c)) return true; return false; },
  mine(c) { return (!!c.th || typeof c.f !== 'function') && !(c.C && c.C.dead); },          // (not the engine's own)
  /** everything commands have left going, stopped: what waits, what's connected, what's tweened. What a module holds stays (it's still
      there for the next command) */
  stop() {
    const vm = this.vm;
    if (!vm) return;
    for (const s of this.sigs) for (const c of s.list.slice()) if (this.mine(c)) c.off();
    for (const C of this.stops) C.dead = true;
    this.stops = []; vm.sleep = []; vm.tweens.clear();
    this.push();
  },
  say(kind, text, sc, line) {
    const w = sc && !sc.bar ? this.where(sc) : null;
    StudioUI.out(text, { print: '', warn: 'warn', error: 'err', info: 'info' }[kind], { id: w && w.path.length ? w.id : null, path: w ? w.path : [], line, src: 'Edit' + (w ? ` - ${Luau.dec(sc.name)}${line ? ':' + line : ''}` : '') });
  },
  /** what a map can't keep, said (a thing: once) */
  no(q, text) { if (q) { if (this.told.has(q)) return; this.told.add(q); } this.nos.push(text); },
  tell() {
    const l = this.nos, at = { id: null, path: [], line: 0, src: 'Studio' };
    this.nos = [];
    for (const t of l.slice(0, 6)) StudioUI.out(t, 'warn', at);
    if (l.length > 6) StudioUI.out(`... and ${l.length - 6} more things that a map can't keep.`, 'warn', at);
  },

  // ================================================================ the map's changes in the copy
  /** what's different in the map since the last time (its values are replaced, never changed: studio.js), put in the copy: a thing that's still
      there stays the same one, so whoever has it (_G, a loop) still does */
  pull() {
    const V = Studio.view, vm = this.vm, ws = vm.workspace;
    if (this.view === V && this.edits === Studio.edits) return;
    this.view = V; this.edits = Studio.edits;
    // (building: everything's in its place in the map already, what's joined too: nothing goes anywhere for that)
    vm.building = true;
    try { this.quietly(() => {
      const all = [];
      let come = false;
      for (const [id, v] of V) {
        const old = this.seen.get(id);
        if (old === v) continue;
        this.seen.set(id, v);
        if (sdIsStart(v) || (old !== undefined && JSON.stringify(old) === JSON.stringify(v))) continue;
        let q = this.at.get(id);
        if (sdIsSvc(v)) {
          const c = INST_K.svcs[v.u], full = Object.assign({}, RbxMap.defs(c), v);
          q = q || vm.service(c) || vm.service('StarterPlayer').kid(c);
          if (!q) continue;
          this.here(id, q); q.own = full;
          for (const e of RbxMap.tab(c)) if (!e.ref) this.one(q, e.n, e.to(full));
          this.marks(q, RbxMap.marks({}, v));
          this.kidsIn(q, v.k, id, []);
          all.push([q, null]);
          continue;
        }
        const f = this.born(v), list = Inst.kids(v);
        if (q && !q.dead && q.cls === f.cls && !!q.body === !!f.body) { this.like(q, f); this.kidsIn(q, list, id, []); if (q.body) this.hum(q, f); }
        else {
          if (q) { this.ids.delete(q); q.destroy(); }
          q = f; this.here(id, q); come = true;
          // (a Rig's made with all that's in it)
          if (q.body) for (const o of list) { const c = q.kids.find(k => k.from && k.from.path[0] === o.i); if (c) this.index(c, o, id, []); } else this.kidsIn(q, list, id, []);
        }
        all.push([q, sdParent(v)]);
      }
      // (what's new first in what it's in that's new, then the outermost in the game, whole: it's told of once)
      for (const [q, p] of all) { const P = p && this.at.get(p); if (!q.parent && P && !P.top && P !== q && !P.within(q)) { q.parent = P; P.kids.push(q); } }
      for (const [q, p] of all) { const P = (p && this.at.get(p)) || ws; if (!q.cls.svc && !this.starter(q) && q.parent !== P && P !== q && !P.within(q)) q.move(P); }
      let gone = false;
      for (const [id, q] of [...this.at]) {
        if (V.has(id)) continue;
        gone = true;
        this.at.delete(id); this.ids.delete(q); this.seen.delete(id);
        if (q.cls.svc || this.starter(q)) continue;
        if (this.holds(q)) for (const d of q.all()) if (this.ids.has(d) && V.has(this.ids.get(d)) && !this.ids.has(d.parent)) d.move(ws);
        q.destroy();
      }
      for (const [q] of all) this.each(q, x => this.link(x));
      if (come || gone) for (const q of [...this.refs]) { if (q.dead) this.refs.delete(q); else this.link(q); }
      // (a Rig's body: there, as its Motor6Ds hold it)
      for (const [q] of all) if (q.body) { const v = q.own; vm.jolted.delete(q); q.bones = undefined; RbxMap.rebody(q, RbxMap.feet(v.x, v.y, v.z, v.yaw)); }
      if (all.length || gone) for (const q of this.at.values()) if (q.cls.name === 'Model' && !q.body) { RbxMap.pivotIn(q, q.own.o); q.wp = q.p.WorldPivot; }
    }); } finally { vm.building = false; }
  },
  here(id, q) { this.at.set(id, q); this.ids.set(q, id); if (!q.cls.svc && !this.starter(q)) { q.rid = q.id = id; q.from = { id, path: [] }; } },
  /** f on q and on the objects in it (not on the map's other items in it) */
  each(q, f) { f(q); for (const c of q.kids.slice()) if (!this.ids.has(c)) this.each(c, f); },
  starter(q) { const n = q.cls.name; return n === 'StarterPlayerScripts' || n === 'StarterCharacterScripts'; },

  /** an item, by itself, as scripts see it: without what's in it */
  born(v) {
    const vm = this.vm;
    let q;
    if (sdIsRig(v)) q = RbxMap.rig(vm, v, 'rig', sduNameOf(v));
    else {
      if (sdIsGroup(v)) { q = vm.make(v.g === 'f' ? 'Folder' : 'Model'); if (v.sc && v.sc !== 1) q.scale = v.sc; } else if (isCam(v)) { q = vm.make('Camera'); q.p.CFrame = RbxMap.turnOf(sdOri(v)).at({ x: v[0] * SD_STUD, y: v[1] * SD_STUD, z: v[2] * SD_STUD }); q.p.FieldOfView = Math.fround(sdProps(v).fov || 70); } else q = RbxMap.ofBox(vm, v);
      q.name = Luau.enc(sduNameOf(v));
      RbxMap.marks(q, sdIsPart(v) ? sdProps(v) : v);
    }
    q.own = v;
    return q;
  },
  /** the properties of q that the map keeps (no other things: link). One of a Rig's body: not where it is (rbx_map.js rebody) */
  names(q) { return q.is('BasePart') ? (this.std(q) ? RE_LIMB.slice(1) : RE_PART.filter(k => q.cls.m[k])) : RbxMap.S[q.cls.name] ? RbxMap.tab(q.cls.name).filter(e => !e.ref).map(e => e.n) : []; },
  /** one of them given its value: whoever's asked is told */
  one(q, k, b) {
    if (b === undefined || Rbx.same(q.get(q.cls.m[k]), b)) return;
    if (k === 'CFrame' && q.is('BasePart')) { RbxLib.place(q, b); return; }
    q.p[k] = b; q.changed(k);
  },
  /** q made as f is (the same class): what the map keeps of it */
  like(q, f) {
    if (!q.body) for (const k of this.names(q)) this.one(q, k, f.get(f.cls.m[k]));
    if (q.name !== f.name) { q.name = f.name; q.changed('Name'); }
    if (q.src !== f.src) { q.src = f.src; this.stale(q); q.changed('Source'); }
    q.scale = f.scale; q.auto = f.auto; q.own = f.own;
    this.marks(q, f);
  },
  /** a Rig's Humanoid, as f's: what the Rig itself has of it; its PrimaryPart */
  hum(q, f) {
    const a = q.kid('Humanoid'), b = f.kid('Humanoid'), r = q.kids.find(k => k.std === 'HumanoidRootPart') || null;
    if (a && b) for (const k of ['MaxHealth', 'Health', 'DisplayName', 'RigType']) this.one(a, k, b.val(k));
    if (q.p.PrimaryPart !== r) { q.p.PrimaryPart = r; q.changed('PrimaryPart'); }
  },
  /** Tags and Attributes, as f has them ({ tags, at }) */
  marks(q, f) {
    for (const t of [...(q.tags || [])]) if (!f.tags || !f.tags.has(t)) q.tag(t, false);
    for (const t of f.tags || []) q.tag(t, true);
    for (const k of [...(q.at ? q.at.keys() : [])]) if (!f.at || !f.at.has(k)) q.setAttr(k, undefined);
    for (const [k, v] of f.at || []) q.setAttr(k, v);
  },
  /** the objects in q, as the map's list has them. id, path: where q is */
  kidsIn(q, list, id, path) {
    const had = new Map();
    for (const c of q.kids) if (this.raw.has(c) && !this.ids.has(c)) had.set(c.rid, c);
    for (const o of list || []) {
      let c = had.get(o.i);
      if (c) {
        had.delete(o.i);
        const r = this.raw.get(c);
        if (r === o || JSON.stringify(r) === JSON.stringify(o)) { this.raw.set(c, o); continue; }
        const f = RbxMap.toInst(this.vm, Object.assign({}, o, { k: null }), id, { id, path });
        if (f && f.cls === c.cls) { this.like(c, f); this.raw.set(c, o); this.kidsIn(c, o.k, id, path.concat(o.i)); continue; }
        c.destroy();
      }
      c = RbxMap.toInst(this.vm, o, id, { id, path });
      if (!c) continue;
      this.index(c, o, id, path);
      if (q.body || q.std) this.back(c, path);
      if (q.top) c.move(q); else { c.parent = q; q.kids.push(c); }
    }
    for (const c of had.values()) c.destroy();
  },
  /** one of a Rig's own things that's there again (Undo): it's that, with its own in it */
  back(c, path) { const p = path.concat(c.rid); if (RbxMap.STD.has(p.join('/'))) { c.std = c.rid; for (const k of c.kids) this.back(k, p); } },
  /** object q is o in the map, at path in item id; so with what's in it */
  index(q, o, id, path) {
    q.rid = o.i; q.from = { id, path: path.concat(o.i) }; q.own = Object.assign({}, RbxMap.defs(o.c), o); this.raw.set(q, o);
    if (INST_SCHEMA[o.c].p.some(p => p[1] === 'ref')) this.refs.add(q);
    if (!o.k) return;
    const by = new Map(q.kids.map(c => [c.rid || (c.from && c.from.path[c.from.path.length - 1]), c]));
    for (const k of o.k) { const c = by.get(k.i); if (c) this.index(c, k, id, q.from.path); }
  },
  /** what q goes by (a Weld's Part0, a Model's PrimaryPart): the thing with that id, as the map has it */
  link(q) {
    const o = q.own;
    if (!o || Array.isArray(o) || q.body || q.dead) return;
    const to = (n, i) => {
      const m = q.cls.m[n];
      let v = i ? this.at.get(i) || RbxMap.nearest(q, i, this.at) : undefined;
      if (v && ((m.t !== 'I' && !v.is(m.t.slice(1))) || (n === 'PrimaryPart' && !v.within(q)))) v = undefined;
      if ((q.p[n] || undefined) !== v) { q.p[n] = v || null; q.changed(n); }
    };
    if (q.cls.name === 'Model') { if (o.pp) this.refs.add(q); to('PrimaryPart', o.pp); } else if (RbxMap.S[q.cls.name]) for (const e of RbxMap.tab(q.cls.name)) if (e.ref) to(e.n, o[e.ref]);
  },

  // ================================================================ what commands change
  /** a module's text has changed: the next command that requires one reads it as it's now (Roblox Studio's Command Bar has the old one till
      the place is opened again, which people there call stuck) */
  stale(q) { if (q.cls.name === 'ModuleScript') this.vm.mods.clear(); },
  mark(o, k) {
    if (this.mute || o.eye) return;
    if (k === 'Source') this.stale(o);
    let s = this.ch.get(o);
    if (!s) this.ch.set(o, s = new Set());
    s.add(k);
  },
  moved(o, was) {
    if (this.mute || o.eye) return;
    this.mark(o, 'Parent'); this.struct = true;
    const h = was && this.home(was);
    if (h) this.homes.add(h);
  },
  /** a thing that's an item of the map's where it's in the Workspace, a Model (a Rig's one) or a Folder there; one that such things can be in */
  item(q) { const n = q.cls.name; return (q.is('BasePart') && !this.std(q)) || (n === 'Camera' && !q.eye) || n === 'Model' || n === 'Folder'; },
  holds(q) { return q.cls.name === 'Folder' || q.cls.name === 'Model'; },
  /** which of its Rig's own things q is, where it belongs in it: 'Head', 'Head/Neck' (instances.js RIG_BODY). '': none of them (a second Head isn't one) */
  std(q) {
    if (!q.std) return '';
    for (let x = q; ; x = x.parent) { if (!x.std || !x.parent || x.parent.kids.find(k => k.std === x.std) !== x) return ''; if (x.parent.body) return RbxMap.stdPath(q); }
  },
  /** what v is called where q is kept: an item, its id; one of a Rig's body, its name (from outside that Rig 'k3f0a1/Head'); else its own id in what it's in */
  refOf(q, v) {
    const id = this.ids.get(v), s = id ? '' : this.std(v);
    if (id || !s) return id || v.rid || '';
    const m = RbxLib.bodyOf(v), r = this.ids.get(m);
    return !s.includes('/') && this.home(q) === m ? s : r ? r + '/' + s : '';
  },
  /** the item (or the service) that q is kept with: itself, or what it's in. null: it isn't in the game */
  home(q) {
    const up = [];
    for (let x = q; x && x.cls.name !== 'DataModel'; x = x.parent) up.unshift(x);
    const top = up[0], ws = this.vm.workspace;
    if (!top || top.parent !== this.vm.game) return null;
    if (top !== ws) return up[1] && this.starter(up[1]) ? up[1] : top;
    let h = ws;
    for (let i = 1; i < up.length && (h === ws || this.holds(h)) && this.item(up[i]); i++) h = up[i];
    return h;
  },
  /** where q is in the map: { id, path } (path []: the item itself); null: it isn't in it */
  where(q) {
    const path = [];
    let x = q;
    for (; x && !this.ids.has(x); x = x.parent) path.unshift(x.rid);
    const id = x && this.ids.get(x);
    return id && Studio.view.has(id) && (!path.length || Inst.find(Studio.view.get(id), path)) ? { id, path } : null;
  },
  /** every item there is in the copy now, outermost first. One where no map can have it (a part in a part): put beside that */
  tree() {
    const out = [], odd = [], ws = this.vm.workspace;
    const walk = q => { for (const c of q.kids) { const it = this.item(c); if (it) out.push(c); if (it && this.holds(c)) walk(c); else if (it || c.std) for (const d of c.kids) if (this.item(d)) odd.push([d, c]); } };
    walk(ws);
    if (!odd.length) return out;
    for (const [d, c] of odd) { this.no(d, `${this.full(d)}: a ${d.cls.name} can't be in a ${c.cls.name} in a map. It's beside it now.`); this.quietly(() => d.move(c.parent)); }
    return this.tree();
  },
  full(q) { return Luau.dec(q.full()); },

  /** what commands have changed, put in the map: one Undo for a command, however much it was, and for what it goes on to do (apart: what comes
      after is another: ChangeHistoryService's SetWaypoint) */
  push(apart) {
    if (!this.vm) return;
    this.look();
    this.quietly(() => RbxLib.settleAll(this.vm));
    // (a Model's Scale and its pivot: nobody's told when they change)
    for (const q of this.at.values()) if (q.cls.name === 'Model' && !q.body && !q.dead && (sdR(q.scale || 1) !== (q.own.sc || 1) || q.p.WorldPivot !== q.wp)) this.mark(q, 'WorldPivot');
    if (this.ch.size || this.homes.size) this.write();
    if (apart) this.step = null;
    this.tell();
  },
  write() {
    const V = Studio.view, ws = this.vm.workspace, ch = this.was = this.ch, homes = this.homes, out = [], set = new Set(), fresh = new Set();
    this.ch = new Map(); this.homes = new Set();
    if (this.struct) {
      this.struct = false;
      for (const q of this.at.values()) if (q.body && !q.dead && q.top && q.top !== ws) { this.told.delete(q); this.no(q, `${this.full(q)}: a Rig can only be in the Workspace in a map. It's back there.`); this.quietly(() => q.move(ws)); }
      const T = this.tree(), is = new Set(T);
      for (const [id, q] of [...this.at]) if (!is.has(q) && !q.cls.svc && !this.starter(q)) { out.push([id, null]); this.at.delete(id); this.ids.delete(q); this.seen.delete(id); }
      let room = RE_MOST - (V.size - Studio.bare.size) + out.length;
      const over = [];
      for (const q of T) {
        const id = this.ids.get(q);
        if (id === undefined) {
          if (room-- <= 0) { over.push(q); continue; }
          this.here(q.rid && !V.has(q.rid) && !this.at.has(q.rid) && !this.stds.has(q.rid) ? q.rid : sdNewId(), q);
          fresh.add(q); set.add(q);
        } else if (this.pid(q) !== sdParent(V.get(id))) set.add(q);
      }
      if (over.length) { this.no(null, `A map holds ${RE_MOST} things at most: ${over.length} of the new ones aren't in it.`); this.quietly(() => { for (const q of over) q.destroy(); }); }
    }
    for (const [o, ks] of ch) {
      if (o.dead || !o.top) continue;
      if (this.ids.has(o)) { set.add(o); if (!fresh.has(o)) this.odd(o, ks); continue; }
      const h = this.home(o);
      if (!h) continue;
      if (!this.ids.has(h)) { if (o.parent === h) this.no(o, `${this.full(o)}: nothing can be kept in ${h.cls.name} in a map.`); continue; }
      homes.add(h);
      if (this.raw.has(o)) this.odd(o, ks);
    }
    for (const h of homes) if (this.ids.has(h)) set.add(h);
    // (every new thing its id first: then what goes by another knows it)
    for (const q of set) this.mint(q);
    const val = [];
    for (const q of set) {
      const id = this.ids.get(q), old = V.get(id), v = this.value(q, fresh.has(q) ? null : old, ch.get(q) || RE_NONE, homes.has(q) || fresh.has(q));
      if (fresh.has(q)) this.odd(q);
      if (q.body) { this.seen.delete(id); this.view = null; }          // (it stays upright, and keeps its HumanoidRootPart, whatever a command did: looked at again, pull)
      if (v && JSON.stringify(v) !== JSON.stringify(old)) val.push([id, v, q]);
    }
    this.was = null;
    let list = out.concat(val.map(([id, v]) => [id, v]));
    if (!list.length) return;
    const H = Studio.hist, S = this.step;
    if (S && H[H.length - 1] === S) {
      list = Welds.follow(list, V);
      const b = new Map(S.before), a = new Map(S.after);
      for (const [id, v] of list) { if (!b.has(id)) b.set(id, V.has(id) ? V.get(id) : null); a.set(id, v); }
      Studio.put(list, { noHist: true, quiet: true });
      S.before = [...b]; S.after = [...a];
    } else { Studio.put(list); this.step = Studio.hist[Studio.hist.length - 1]; }
    for (const [id, v, q] of val) {
      if (Studio.view.get(id) !== v) continue;          // (a Weld put it elsewhere: welds.js follow. pull has it)
      this.seen.set(id, v);
      q.own = sdIsSvc(v) ? Object.assign({}, RbxMap.defs(q.cls.name), v) : v; q.wp = q.p.WorldPivot;
      const by = new Map();
      for (const c of q.kids) if (!this.ids.has(c)) by.set(c.rid, c);
      for (const o of Inst.kids(v)) { const c = by.get(o.i); if (c) this.index(c, o, id, []); }
      if (q.body) this.seen.delete(id);
    }
  },
  /** the id of the Model or the Folder item q is in (null: the Workspace) */
  pid(q) { return q.parent && q.parent !== this.vm.workspace ? this.ids.get(q.parent) || null : null; },
  /** what's in q that's new: an id each, none twice in one thing (a Rig's own: their names, and nobody else those) */
  mint(q) {
    const had = new Set();
    for (const c of q.kids) { if (this.ids.has(c) || c.eye) continue; if (this.std(c)) c.rid = c.std; else if (!c.rid || had.has(c.rid) || this.stds.has(c.rid)) c.rid = sdNewId(); had.add(c.rid); this.mint(c); }
  },

  // ---------------------------------------------------------------- a thing as the map keeps it
  /** item (or service) q's value; v: what it was (null: new), of which only what's in ks is written anew, and with kids what's in it */
  value(q, v, ks, kids) {
    const has = (...l) => !v || l.some(k => ks.has(k));
    if (q.cls.svc || this.starter(q)) {
      const c = q.cls.name, r = RbxMap.tab(c).some(e => ks.has(e.n)) ? RbxMap.toRaw(q, false) : null, n = Object.assign({}, v);
      if (r) for (const [k] of INST_SCHEMA[c].p) if (k !== 'tags' && k !== 'attrs') n[k] = r[k];
      if (kids) n.k = this.list(q, v.u);
      if (has('@tags', '@attrs')) this.own(q, n);
      return INST_K.svc(n, true);
    }
    const p = this.pid(q);
    return q.body ? this.rig(q, v, kids, p) : this.holds(q) ? this.group(q, v, has, kids, p) : this.part(q, v, has, kids, p);
  },
  part(q, v, has, kids, p) {
    const cam = q.cls.name === 'Camera', n = v ? v.slice() : [], pr = v ? Object.assign({}, sdProps(v)) : cam ? { cn: 'Camera', cs: 0 } : {}, r = x => Math.round(x * 1e4) / 1e4;
    const far = x => { if (Math.abs(x) <= 5000) return r(x); this.no(q, `${this.full(q)} is too far out: a map goes 10000 studs each way. It's at its edge.`); return Math.sign(x) * 5000; };
    if (cam) {
      if (!v) V3_CAM.forEach((x, i) => { n[3 + i] = x; });
      if (has('CFrame')) { const c = q.val('CFrame'), d = RbxMap.degOf(c).map(sdDeg); RbxMap.posOf(c).forEach((x, i) => { n[i] = far(x); }); n[11] = d.some(x => x) ? d : 0; }
      if (has('FieldOfView')) { const f = Math.round(q.val('FieldOfView') * 10) / 10; if (f === 70) delete pr.fov; else pr.fov = f; }
    } else {
      const b = RbxMap.toBox(q), bp = b[12], put = (k, x) => { if (x === undefined) delete pr[k]; else pr[k] = x; }, r3 = x => (x === undefined ? x : Math.round(x * 1000) / 1000);
      if (!v) for (const k of ['cn'].concat(SD_CLASS_KEYS)) if (bp[k] !== undefined) pr[k] = bp[k];
      if (has('CFrame', 'Size', 'Shape')) { for (let i = 0; i < 6; i++) n[i] = i < 3 ? far(b[i]) : r(b[i]); n[9] = b[9] || 0; n[11] = b[11] ? b[11].map(sdDeg) : 0; put('s', bp.s); }
      if (has('Color')) n[6] = b[6];
      if (has('Material')) n[7] = b[7];
      if (has('CanCollide')) n[8] = b[8];
      if (has('Transparency')) put('t', r3(bp.t));
      if (has('Reflectance')) put('r', r3(bp.r));
      if (has('CastShadow')) put('cs', bp.cs);
      if (has('Locked')) put('l', bp.l);
      if (has('Anchored')) put('a', bp.a);
    }
    if (has('Name')) n[10] = this.name(q, '');
    if (p) pr.p = p; else delete pr.p;
    if (kids) { const l = instPackList(this.list(q, 'part'), 'part'); if (l.length) pr.k = l; else delete pr.k; }
    if (has('@tags', '@attrs')) this.own(q, pr);
    // (one of neon with no properties of its own isn't solid (world.js): it is what it was)
    if (v && !v[12] && Object.keys(pr).length && !cam) n[8] = q.val('CanCollide');
    if (!Array.isArray(n[11])) n[11] = 0;
    n[12] = pr;
    return sdPack(n);
  },
  group(q, v, has, kids, p) {
    const f = q.cls.name === 'Folder', n = { g: f ? 'f' : 'm', n: has('Name') ? this.name(q, q.cls.name) : v.n };
    if (p) n.p = p;
    if (!f) {
      const sc = sdR(q.scale || 1), pp = q.val('PrimaryPart'), w = q.p.WorldPivot, o = v && (pp || w === q.wp) ? v.o : w ? RbxMap.degOf(w).map(x => Math.round(sdDeg(x) * 100) / 100) : null;
      if (sc !== 1) n.sc = sc;
      if (pp && this.ids.has(pp)) n.pp = this.ids.get(pp);
      if (o && o.some(x => x)) n.o = o;
    }
    const k = kids ? instPackList(this.list(q, 'grp'), 'grp') : v.k;
    if (k && k.length) n.k = k;
    return has('@tags', '@attrs') ? this.own(q, n) : instMarks(v, n);
  },
  /** a Rig: where its HumanoidRootPart is, its Humanoid's Health and DisplayName, and what of its body isn't as it's made, or was put in it (instances.js
      INST_K.rig). Its own keep their names, and their size; its HumanoidRootPart and its Humanoid stay */
  rig(q, v, kids, p) {
    const o = v || q.own, n = Object.assign({}, o), root = q.kids.find(k => this.std(k) === 'HumanoidRootPart'), h = q.kids.find(k => this.std(k) === 'Humanoid'), r = x => Math.round(x * 1e4) / 1e4, D = SD_RIGS[o.rg];
    if (root) { const f = RbxMap.feetOf(root, root.val('CFrame')), k = (a, b) => (Math.abs(a - b) < 1e-3 ? b : r(a)); n.x = k(f.x, o.x); n.y = k(f.y, o.y); n.z = k(f.z, o.z); if (f.yaw !== null) n.yaw = Math.abs(Math.sin((f.yaw - o.yaw) / 2)) < 1e-3 ? o.yaw : r(f.yaw); }
    n.n = this.name(q, D.n);
    if (h) {
      const hp = x => (x === Infinity ? 'inf' : Math.round(x * 100) / 100), m = hp(h.val('MaxHealth')), a = hp(h.val('Health')), dn = Luau.dec(h.val('DisplayName')).slice(0, 32);
      if (dn) n.dn = dn; else delete n.dn;
      if (m !== D.mhp || o.mhp !== undefined) n.mhp = m;
      if (a !== m || o.hp !== undefined) n.hp = a;
    }
    if (p) n.p = p; else delete n.p;
    this.own(q, n);
    if (q.scale && q.scale !== 1) { this.no(null, `${this.full(q)}: a Rig is as big as it is in a map.`); q.scale = 1; }
    if (root && q.p.PrimaryPart !== root) { this.no(null, `${this.full(q)}: a Rig's PrimaryPart is its HumanoidRootPart in a map.`); this.quietly(() => { q.p.PrimaryPart = root; q.changed('PrimaryPart'); }); }
    if (!kids) return n;
    if (!root || !h) this.no(null, `${this.full(q)}: a Rig needs its HumanoidRootPart and its Humanoid: it has them still in the map.`);
    for (const c of q.all()) {
      const s = c.std && RbxMap.STD.get(this.std(c));
      if (s && c.name !== Luau.enc(s.n)) { this.no(null, `${this.full(q)}: what a Rig's made of keeps its names in a map: "${Luau.dec(c.name)}" is "${s.n}" again.`); this.quietly(() => { c.name = Luau.enc(s.n); c.changed('Name'); }); }
    }
    return INST_K.rig(n, this.list(q, 'grp'));
  },
  /** an item's Name as a map keeps it: 32 letters at most, no spaces at its ends */
  name(q, d) {
    const a = Luau.dec(q.name), n = a.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ').slice(0, 32).trim();
    if (n !== a) { if (a.length > 32) this.no(null, `A Name in a map is 32 letters at most: "${n}" is what's left of "${a}".`); if (n) q.name = Luau.enc(n); }
    return n || d;
  },
  /** its Tags and Attributes put in n, as the map keeps them */
  own(q, n) {
    const m = { tags: q.tags ? [...q.tags].map(t => Luau.dec(t)) : [], attrs: {} };
    for (const [k, v] of q.at || []) { const x = RbxMap.attrOf(v), a = Luau.dec(k); if (x === undefined) this.no(null, `${this.full(q)}: the Attribute "${a}" can't be kept in a map: only text, numbers, true and false, a Color3 or a Vector3.`); else m.attrs[a] = x; }
    instMarks(m, n);
    const short = (m.tags.length > (n.tags || []).length && 'Tags') || (Object.keys(m.attrs).length > Object.keys(n.attrs || {}).length && 'Attributes');
    if (short) this.no(null, `${this.full(q)}: not all of its ${short} can be kept in a map (20 Tags, 32 Attributes, their names of letters, digits and _).`);
    return n;
  },
  /** the objects in q (not the map's items), as they're kept in `inside` (instances.js's in) */
  list(q, inside) {
    const l = [];
    for (const c of q.kids) { if (this.ids.has(c) || c.eye) continue; const o = this.obj(c, inside); if (o) l.push(o); }
    if (l.length > INST_MAX) { this.no(null, `${this.full(q)} is full: ${INST_MAX} objects in one thing at most. ${l.length - INST_MAX} aren't kept in the map.`); l.length = INST_MAX; }
    return l;
  },
  obj(q, inside) {
    const c = RbxMap.kindOf(q), S = INST_SCHEMA[c], what = q.body ? 'Rig' : q.cls.name, s = this.std(q);
    if (!S || q.body || !(s || S.in.includes(inside))) {
      this.no(q, `${this.full(q)}: a ${what} ${!S || (q.body && inside !== 'grp') ? 'can\'t be kept in a map' + (q.body ? ' but in the Workspace' : '') : `can't be kept in ${q.parent.is('BasePart') ? 'a part' : /^Starter|^Server|^Replicated|Service$|^Workspace$|^Lighting$/.test(q.parent.cls.name) ? q.parent.cls.name : 'a ' + q.parent.cls.name} in a map`}.`);
      return null;
    }
    const was = this.raw.get(q), ks = this.was.get(q) || RE_NONE;
    let r;
    if (was && !this.was.has(q) && c !== 'Model') { r = Object.assign({}, was); if (this.refs.has(q)) for (const e of RbxMap.tab(c)) { const v = e.ref && q.p[e.n]; if (v && !v.dead && v.top) r[e.ref] = this.refOf(q, v); } }
    else {
      r = RbxMap.toRaw(q, false);
      if (r.n === c) delete r.n;
      delete r.tags; delete r.attrs;
      this.own(q, r);
      if (INST_SCRIPTS.includes(c)) { r.src = q.src || ''; if (r.src.length > RE_SRC) { r.src = r.src.slice(0, RE_SRC); this.no(null, `${this.full(q)}: a script in a map is ${RE_SRC} letters at most. The rest of it isn't kept.`); } }
      // (what it goes by isn't there now, and nobody's changed that: it's still what it goes by)
      for (const e of RbxMap.tab(c)) if (e.ref) { const v = q.p[e.n]; r[e.ref] = v && !v.dead && v.top ? this.refOf(q, v) : (was && !ks.has(e.n) && was[e.ref]) || ''; }
      if (c === 'Model') { const w = q.p.WorldPivot; r.sc = q.scale || 1; r.ori = w && !r.pp ? RbxMap.degOf(w) : [0, 0, 0]; }
      if (r.px) this.no(q, `${this.full(q)}: a BillboardGui's Size is in studs in a map (its Scale); its Offset, ${r.px.join(', ')}, isn't kept.`);
      if (!was) this.odd(q);
    }
    r.i = q.rid; delete r.k;
    // (one of a Rig's body: where it is, the Rig is; and what its Body Colors say, its parts are)
    if (s && c === 'Part') for (const k of ['pos', 'ori', 'sz', 'shp']) delete r[k];
    if (s && c === 'BodyColors') for (const k of Object.keys(RIG_SKINS)) delete r[k];
    const k = this.list(q, c);
    if (k.length) r.k = k;
    return r;
  },
  /** what's been set on q that a map doesn't keep, said once each (ks: which; none: all that's not as a new one's) */
  odd(q, ks) {
    const s = this.std(q), limb = !!s && q.is('BasePart'), mine = q.is('BasePart') ? RE_PART : (RbxMap.S[q.cls.name] ? RbxMap.tab(q.cls.name).map(e => e.n) : []).concat(s === 'Humanoid' ? RE_HUM : []);
    for (const k of ks || Object.keys(q.p)) {
      const m = q.cls.m[k];
      if (limb && ks && (k === 'Size' || k === 'Shape')) { this.no(q, `${this.full(q)}: what a Rig's made of is as big as it is in a map.`); continue; }
      if (k[0] === '@' || RE_KEPT.has(k) || mine.includes(k) || !m || m.k !== 'p' || (!ks && Rbx.same(q.get(m), m.d))) continue;
      const n = `${q.cls.name}.${k}`;
      if (!this.toldP.has(n)) { this.toldP.add(n); this.no(null, `${n} isn't kept in a map: a Script can set it as the game starts.`); }
    }
  },

  // ================================================================ workspace.CurrentCamera: the Studio's own
  /** where you're looking from, as scripts see it */
  eye() {
    const ws = this.vm.workspace, c = Studio.cam, V = Studio.viewRect(), T = RbxT;
    this.quietly(() => {
      let e = this.cam;
      if (!e || e.dead || e.top !== ws) { e = this.cam = this.vm.make('Camera'); e.eye = true; e.move(ws); }
      ws.p.CurrentCamera = e;
      this.eyeAt = T.ofYXZ(c.pitch, c.yaw, 0).at({ x: c.x * SD_STUD, y: c.y * SD_STUD, z: c.z * SD_STUD }); this.eyeF = Math.fround(World.camera.fov);
      this.one(e, 'CFrame', this.eyeAt); this.one(e, 'FieldOfView', this.eyeF); this.one(e, 'ViewportSize', T.v2(Math.round(V.w), Math.round(V.h)));
      e.p.CameraType = T.en('CameraType', 'Fixed');
    });
  },
  /** a command's moved it (or made another Camera the CurrentCamera): you look from there */
  look() {
    const ws = this.vm.workspace, c = ws.p.CurrentCamera;
    if (!this.eyeAt || !c || c.dead) return;
    const f = c.val('CFrame'), v = c.val('FieldOfView');
    if (!f.leq(this.eyeAt) && Number.isFinite(f.x + f.y + f.z)) { const [x, y] = f.yxz(); Object.assign(Studio.cam, { x: f.x / SD_STUD, y: f.y / SD_STUD, z: f.z / SD_STUD, yaw: y, pitch: clamp(x, -1.55, 1.55) }); this.eyeAt = f; }
    if (v !== this.eyeF && v >= 1) { this.eyeF = v; Studio.fovWas = 0; World.camera.fov = clamp(v, 1, 120); World.camera.updateProjectionMatrix(); }
  },

  // ================================================================ Selection, ChangeHistoryService (rbx_lib.js calls these)
  sel() {
    if (this.want) return this.want.filter(q => !q.dead);
    const out = [];
    if (!Studio.objNow()) for (const id of Studio.sel) { const q = this.at.get(id); if (q) out.push(q); }
    for (const o of Studio.objList()) { let q = this.at.get(o.id); for (const i of o.path) q = q && q.kids.find(c => c.rid === i && !this.ids.has(c)); if (q) out.push(q); }
    return out;
  },
  /** what a command's selected, selected (once what it's made is in the map) */
  choose() {
    const l = this.want;
    if (!l) return;
    this.want = null;
    const at = l.filter(q => !q.dead).map(q => this.where(q)).filter(Boolean);
    Studio.selectObjs(at.filter(a => a.path.length), at.filter(a => !a.path.length).map(a => a.id));
  },
  keyOf() { return JSON.stringify([Studio.sel, Studio.objList()]); },
  /** the selection's changed: SelectionChanged */
  picked() {
    const s = this.vm.game.kids.find(k => k.cls.name === 'Selection');
    if (!s || !s.heard('SelectionChanged')) { this.selKey = ''; return; }
    const k = this.keyOf();
    if (this.selKey && k !== this.selKey) s.fire('SelectionChanged');
    this.selKey = k;
  },
  undo(d) { this.push(true); if (d > 0) Studio.undo(); else Studio.redo(); this.pull(); },
  /** TryBeginRecording: what's changed from here to its end is one Undo by itself */
  rec() { if (this.recId) return undefined; this.push(true); return (this.recId = 'rec' + sdNewId()); },
  recEnd(id, op) {
    if (!this.recId || id !== this.recId) return;
    this.recId = null;
    this.push();
    const S = this.step, H = Studio.hist;
    this.step = null;
    if (!S || H[H.length - 1] !== S) return;
    if (op === 'Cancel') { Studio.undo(); Studio.fut.pop(); this.pull(); } else if (op === 'Append' && H.length > 1 && H[H.length - 2].before) {
      const E = H[H.length - 2], b = new Map(E.before), a = new Map(E.after);
      for (const [i, v] of S.before) if (!b.has(i)) b.set(i, v);
      for (const [i, v] of S.after) a.set(i, v);
      E.before = [...b]; E.after = [...a]; H.pop();
    }
  }
};
