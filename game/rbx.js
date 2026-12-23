/* =====================================================================
   rbx.js — what Roblox Studio's scripts reach, for the Map Studio's
   (their ask, 2026-12-22: "add LocalScript and Script and ModuleScript and
   other Services like ServerScriptService ReplicatedStorage ServerStorage
   ... script use Lua the same as roblox studio"): the objects themselves
   (Instance: its properties, children, events, attributes, tags), game and
   its services, the scripts, and the scheduler that runs them (task, wait).
     A VM is one side's whole world: the server's, or one player's game's
   (or the Studio's while editing: the Command Bar's). Each has its own
   game; what the server's changes the players' are told of (rbx_net.js).
   What the classes do (a part's Touched, TweenService...) is rbx_lib.js's;
   how a map becomes these objects, rbx_map.js's; the page's side (what's
   drawn, the keys), rbx_game.js's. Which classes there are, with their
   members, types and defaults: Roblox's own list (rbx_data.js).
     Events are Deferred, as in Roblox's new places: what's connected runs
   once the script that set it off has waited or ended.
     No page in here: the server runs it too. Names and texts are Lua's
   bytes in here (luau.js enc, dec).
   ===================================================================== */
'use strict';

const Rbx = ((L, T, D) => {
  const { LuaTable, LFn, Thread, V, nat, natY, fail, argErr, aN, aS, mkT, one, dec, typeOf, num2str } = L;

  // ---------------------------------------------------------------- the classes
  /* a member: k its kind ('p' a property, 'm' a method, 'e' an event, 'f' a callback), n its name; a property's t its type
     (rbx_data.js), ro read only, d its default, get / set its own way (rbx_lib.js); a method's f */
  const CLS = new Map(), OTHER = new Set(D.RBX_CLASSES.split(' ')), SERVICES = new Set(D.RBX_SERVICES.split(' '));
  class Cls { constructor(name, sup, make, svc) { this.name = name; this.sup = sup; this.make = make; this.svc = svc; this.m = Object.create(sup ? sup.m : null); this.is = new Set(sup ? sup.is : []); this.is.add(name); } }
  const ZERO = { b: false, i: 0, n: 0, d: 0, s: '', C3: T.c3(0, 0, 0), V3: T.O3, V2: T.v2(0, 0), CF: T.CF0, U2: T.u2(0, 0, 0, 0), UD: new T.UD(0, 0), BC: T.bc(194), NS: T.ns(0), CS: T.cs(T.c3(1, 1, 1)), NR: new T.NR(0, 0), RC: new T.RC(0, 0, 0, 0), FT: T.font(T.FAM + 'LegacyArial.json') };
  function defOf(t, s) {
    if (t[0] === 'E') { const e = T.ENUMS.get(t.slice(1)); return e ? (s && e.by.get(s)) || e.items[0] : undefined; }
    if (s === undefined) return ZERO[t];
    const n = () => s.split(' ').map(Number);
    switch (t) { case 'b': return s === '1'; case 'i': case 'n': case 'd': return s === 'inf' ? Infinity : t === 'n' ? Math.fround(+s) : +s; case 's': return s; case 'C3': return T.c3(...n()); case 'V3': return T.v3(...n()); case 'V2': return T.v2(...n()); case 'U2': return T.u2(...n()); case 'UD': return new T.UD(...n()); }
    return ZERO[t];
  }
  for (const l of D.RBX_API.split('\n')) {
    const [head, P, M, E] = l.split('|'), [, name, fl, sup] = /^(\w+)([-$]*)<(\w*)$/.exec(head), c = new Cls(name, CLS.get(sup) || null, !fl.includes('-'), fl.includes('$'));
    for (const s of P ? P.split(',') : []) { const [, n, t, ro, , d] = /^(\w+):(\w+)(!?)(=(.*))?$/.exec(s); c.m[n] = t === 'f' ? { k: 'f', n } : { k: 'p', n, t, ro: !!ro, d: defOf(t, d) }; }
    for (const s of M ? M.split(',') : []) { const n = s.replace(/[~-]/g, ''); c.m[n] = { k: 'm', n, f: nat(n, () => fail(`${n} isn't in the Map Studio's scripts (yet)`)), no: true, none: s.endsWith('-') }; }
    for (const n of E ? E.split(',') : []) c.m[n] = { k: 'e', n };
    CLS.set(name, c);
  }
  // (classes Instance.new doesn't make have no defaults in Roblox's list: what a new Part, Frame... has of theirs)
  const E = T.en, BASE = {
    Instance: { Archivable: true },
    BasePart: { CanCollide: true, CanTouch: true, CanQuery: true, CastShadow: true, Color: T.rgb(163, 162, 165), Material: E('Material', 'Plastic'), Size: T.v3(4, 1.2, 2), CollisionGroup: 'Default', EnableFluidForces: true, TopSurface: E('SurfaceType', 'Smooth'), BottomSurface: E('SurfaceType', 'Smooth') },
    GuiBase2d: { AutoLocalize: true }, GuiObject: { BackgroundColor3: T.rgb(163, 162, 165), BorderColor3: T.rgb(27, 42, 53), BorderSizePixel: 1, Visible: true, Interactable: true, ZIndex: 1 }, GuiButton: { AutoButtonColor: true, Active: true, Selectable: true },
    LayerCollector: { Enabled: true, ResetOnSpawn: true }, SurfaceGuiBase: { Active: true, Face: E('NormalId', 'Front') }, SurfaceGui: { ClipsDescendants: true }, Light: { Enabled: true, Brightness: 1, Color: T.c3(1, 1, 1) }, PostEffect: { Enabled: true }, BaseScript: { Enabled: true },
    UIGridStyleLayout: { SortOrder: E('SortOrder', 'Name'), HorizontalAlignment: E('HorizontalAlignment', 'Left'), VerticalAlignment: E('VerticalAlignment', 'Top') }, UIListLayout: { FillDirection: E('FillDirection', 'Vertical') }, UITableLayout: { FillDirection: E('FillDirection', 'Vertical') },
    JointInstance: { Enabled: true }, FaceInstance: { Face: E('NormalId', 'Front') }, PointLight: { Range: 8 }, SpotLight: { Range: 16, Angle: 90, Face: E('NormalId', 'Front') }, SurfaceLight: { Range: 16, Angle: 90, Face: E('NormalId', 'Front') }, Players: { CharacterAutoLoads: true, RespawnTime: 5, MaxPlayers: 12 }, StarterGui: { ResetPlayerGuiOnSpawn: true, ShowDevelopmentGui: true }, Workspace: { Gravity: Math.fround(196.2), FilteringEnabled: true, FallenPartsDestroyHeight: -500 },
    Player: { CameraMaxZoomDistance: 400, CameraMinZoomDistance: 0.5, CanLoadCharacterAppearance: true, HealthDisplayDistance: 100, NameDisplayDistance: 100, Neutral: true, DevEnableMouseLock: true }, Sound: {}, UserInputService: { MouseIconEnabled: true, MouseDeltaSensitivity: 1 }, Debris: { MaxItems: 1000 },
    Lighting: { GlobalShadows: true }, HttpService: {}
  };
  for (const n of Object.keys(BASE)) for (const k of Object.keys(BASE[n])) { const c = CLS.get(n), m = c.m[k]; c.m[k] = Object.assign({}, m, { d: BASE[n][k] }); }
  /** a property's own way of being read and written (rbx_lib.js): of class c and all that are its kind */
  function prop(c, n, o) { const C = CLS.get(c), m = C.m[n] || { k: 'p', n, t: 'any', ro: !o.set, d: undefined }; C.m[n] = Object.assign({}, m, o); }
  const notDot = n => fail(`Expected ':' not '.' calling member function ${n}`);
  /** a class's method; methY: one that may wait (a generator). What Roblox's list says gives something gives nil when it has nothing
      (print(x:FindFirstChild("y")): nil), the others (none: Destroy) no value at all */
  const N1 = [undefined], none = (c, n) => { const m = CLS.get(c).m[n]; return !!m && !!m.none; };
  function meth(c, n, f) { const no = none(c, n); CLS.get(c).m[n] = { k: 'm', n, none: no, f: nat(n, (s, ...a) => { if (!(s instanceof Inst && s.cls.is.has(c))) notDot(n); const r = f(s, ...a); return r === undefined && !no ? N1 : r; }) }; }
  function methY(c, n, g) { const no = none(c, n); CLS.get(c).m[n] = { k: 'm', n, none: no, f: natY(n, function* (s, ...a) { if (!(s instanceof Inst && s.cls.is.has(c))) notDot(n); const r = yield* g(s, ...a); return r === undefined && !no ? N1 : r; }) }; }

  /** a value given for a property (or an argument): as its type keeps it; not that type: an error */
  function conv(t, v, bad) {
    switch (t) {
      case 'b': return typeof v === 'boolean' ? v : bad('boolean');
      case 'n': return typeof v === 'number' ? Math.fround(v) : bad('number');
      case 'd': return typeof v === 'number' ? v : bad('number');
      case 'i': return typeof v === 'number' ? (Number.isFinite(v) ? Math.trunc(v) : 0) : bad('number');
      case 's': return typeof v === 'string' ? v : typeof v === 'number' ? num2str(v) : bad('string');
      case 'C3': return v instanceof T.C3 ? v : v instanceof T.BC ? v.b.c : bad('Color3');
      case 'V3': return v instanceof T.V3 ? v : bad('Vector3');
      case 'V2': return v instanceof T.V2 ? v : bad('Vector2');
      case 'CF': return v instanceof T.CF ? v : bad('CFrame');
      case 'U2': return v instanceof T.U2 ? v : bad('UDim2');
      case 'UD': return v instanceof T.UD ? v : bad('UDim');
      case 'BC': return v instanceof T.BC ? v : bad('BrickColor');
      case 'NS': return v instanceof T.NS ? v : bad('NumberSequence');
      case 'CS': return v instanceof T.CS ? v : bad('ColorSequence');
      case 'NR': return v instanceof T.NR ? v : bad('NumberRange');
      case 'RC': return v instanceof T.RC ? v : bad('Rect');
      case 'FT': return v instanceof T.FT ? v : bad('Font');
      case 'PP': return v === undefined || v instanceof T.PP ? v : bad('PhysicalProperties');
      case 'RY': return v instanceof T.RY ? v : bad('Ray');
      case 'any': return v;
    }
    if (t[0] === 'E') return T.toEnum(t.slice(1), v) || bad(typeof v === 'object' ? `EnumItem of type ${t.slice(1)}` : t.slice(1));
    if (v === undefined) return v;
    if (!(v instanceof Inst)) return bad('Instance');
    return t.length === 1 || !CLS.has(t.slice(1)) || v.cls.is.has(t.slice(1)) ? v : bad(t.slice(1));
  }
  const same = (a, b) => a === b || (typeof a === 'object' && a !== null && typeof a.leq === 'function' && a.leq(b)) || (a !== a && b !== b);

  // ---------------------------------------------------------------- events
  class Conn {
    constructor(sig, f, C, once) { this.sig = sig; this.f = f; this.C = C; this.once = !!once; this.on = true; this.th = null; }
    get rtype() { return 'RBXScriptConnection'; }
    leq(b) { return this === b; }
    lstr() { return 'Connection'; }
    lget(k) { return k === 'Connected' ? this.on : CONNM[k] || fail(`${k} is not a valid member of RBXScriptConnection`); }
    lset(k) { fail(`${k} cannot be assigned to`); }
    lmeth(k) { return CONNM[k] || fail(`${k} is not a valid member of RBXScriptConnection`); }
    off() { if (!this.on) return; this.on = false; const l = this.sig.list, i = l.indexOf(this); if (i >= 0) l.splice(i, 1); if (this.sig.heard) this.sig.heard(l.length); }
  }
  const CONNM = Object.assign(Object.create(null), { Disconnect: nat('Disconnect', c => { c.off(); return undefined; }) });
  CONNM.disconnect = CONNM.Disconnect;
  class Signal {
    constructor(vm, name) { this.vm = vm; this.name = name; this.list = []; this.heard = null; }
    get rtype() { return 'RBXScriptSignal'; }
    leq(b) { return this === b; }
    lstr() { return 'Signal ' + this.name; }
    lget(k) { return SIGM[k] || fail(`${k} is not a valid member of RBXScriptSignal`); }
    lset(k) { fail(`${k} cannot be assigned to`); }
    lmeth(k) { return SIGM[k] || fail(`${k} is not a valid member of RBXScriptSignal`); }
    connect(f, once) {
      const c = new Conn(this, f, V.th && V.th.C, once);
      this.list.push(c);
      if (this.heard) this.heard(this.list.length);
      return c;
    }
    /** what's connected, run (deferred), with these */
    fire(...a) {
      for (const c of this.list.slice()) {
        if (!c.on) continue;
        if (c.once) c.off();
        if (c.th) this.vm.wake(c.th, a);
        else if (typeof c.f === 'function') this.vm.defer(() => { if (c.on || c.once) c.f(...a); });          // (the game's own)
        else this.vm.defer(() => { if ((c.on || c.once) && !(c.C && c.C.dead)) this.vm.run(new Thread(c.f, c.C), a); });
      }
    }
  }
  const aFn = (v, f) => (v instanceof LFn ? v : v instanceof LuaTable && v.mt && v.mt.get('__call') !== undefined ? L.fn(v) : fail(`Attempt to connect failed: Passed value is not a function`));
  const SIGM = Object.assign(Object.create(null), {
    Connect: nat('Connect', (s, f) => (s instanceof Signal ? s.connect(aFn(f, 'Connect')) : notDot('Connect'))), Once: nat('Once', (s, f) => (s instanceof Signal ? s.connect(aFn(f, 'Once'), true) : notDot('Once'))),
    ConnectParallel: nat('ConnectParallel', (s, f) => (s instanceof Signal ? s.connect(aFn(f, 'ConnectParallel')) : notDot('ConnectParallel'))),
    Wait: natY('Wait', function* (s) { if (!(s instanceof Signal)) notDot('Wait'); const c = new Conn(s, null, V.th.C, true); c.th = V.th; s.list.push(c); if (s.heard) s.heard(s.list.length); return yield []; })
  });
  SIGM.connect = SIGM.Connect; SIGM.wait = SIGM.Wait;

  // ---------------------------------------------------------------- an object
  class Inst {
    constructor(vm, cls) {
      this.vm = vm; this.cls = cls; this.name = cls.name; this.id = null; this.parent = null; this.kids = []; this.p = Object.create(null); this.sig = null; this.at = null; this.tags = null;
      this.top = null; this.dead = false; this.cb = null; this.waits = null; this.src = ''; this.o = null;
      this.own = null; this.from = null;          // (made from a map's object: that, as the map has it, and where it is in the Map Studio: rbx_map.js)
    }
    get rtype() { return 'Instance'; }
    leq(b) { return this === b; }
    lstr() { return this.name; }
    is(c) { return this.cls.is.has(c); }
    lget(k) {
      const m = typeof k === 'string' ? this.cls.m[k] : undefined;
      if (m !== undefined) {
        if (m.k === 'p') return m.get !== undefined ? m.get(this) : this.get(m);
        if (m.k === 'm') return m.f;
        if (m.k === 'e') return this.signal(k);
        fail(`${k} is a callback member of ${this.cls.name}; you can only set the callback value, get is not available`);
      }
      // (a service nobody's asked for yet: game.Debris, game.TweenService, game.Selection: there, as in Roblox)
      const c = typeof k === 'string' ? this.find(k) || (this === this.vm.game && this.vm.service(k)) || undefined : undefined;
      return c !== undefined ? c : fail(`${typeof k === 'string' ? k : L.tostr(k)} is not a valid member of ${this.cls.name} "${this.full()}"`);
    }
    lmeth(k) {
      const m = this.cls.m[k];
      return m !== undefined && m.k === 'm' ? m.f : fail(`${k} is not a valid member of ${this.cls.name} "${this.full()}"`);
    }
    lset(k, v) {
      const m = typeof k === 'string' ? this.cls.m[k] : undefined;
      if (m === undefined) fail(`${typeof k === 'string' ? k : L.tostr(k)} is not a valid member of ${this.cls.name} "${this.full()}"`);
      if (m.k === 'f') { if (v !== undefined && !(v instanceof LFn)) fail(`Unable to assign callback ${k}. function expected, got ${typeOf(v)}`); (this.cb || (this.cb = Object.create(null)))[k] = v === undefined ? undefined : { f: v, C: V.th && V.th.C }; if (this.vm.onCb) this.vm.onCb(this, k); return; }
      if (m.k !== 'p') fail(`${k} cannot be assigned to`);
      if (m.ro) fail(`Unable to assign property ${k}. Property is read only`);
      this.put(m, conv(m.t, v, w => fail(`Unable to assign property ${k}. ${w} expected, got ${typeOf(v)}`)));
    }
    /** a property's value as kept (m: its member); put: set, from a script or the game, as its type already */
    get(m) { const v = this.p[m.n]; return v === undefined ? m.d : v === null ? undefined : v; }
    put(m, v) {
      if (m.set !== undefined) { m.set(this, v); return; }
      if (same(this.get(m), v)) return;
      this.p[m.n] = v === undefined ? null : v;
      this.changed(m.n);
    }
    /** by name: from the game's own code (rbx_lib.js, rbx_game.js) */
    val(k) { const m = this.cls.m[k]; return m.get !== undefined ? m.get(this) : this.get(m); }
    set(k, v) { this.put(this.cls.m[k], v); }
    /** kept without anyone being told (what the game itself moves, every frame) */
    quiet(k, v) { this.p[k] = v === undefined ? null : v; }
    /** property k changed: who asked is told, and what follows the objects (hooks: the drawing, the players' games) */
    changed(k) {
      for (const h of this.vm.hooks) if (h.set) h.set(this, k);
      const s = this.sig;
      if (s === null) return;
      if (s['p:' + k]) s['p:' + k].fire();
      if (s.Changed) s.Changed.fire(this.is('ValueBase') ? this.val('Value') : k);
    }
    signal(k) { const s = this.sig || (this.sig = Object.create(null)); return s[k] || (s[k] = this.vm.newSignal(this, k)); }
    fire(k, ...a) { if (this.sig !== null && this.sig[k] !== undefined) this.sig[k].fire(...a); }
    heard(k) { return this.sig !== null && this.sig[k] !== undefined && this.sig[k].list.length > 0; }
    find(n) { const l = this.kids; for (let i = 0; i < l.length; i++) if (l[i].name === n) return l[i]; return undefined; }
    /** its name with what it's in: Workspace.Model.Part */
    full() { let s = this.name; for (let q = this.parent; q && q.cls.name !== 'DataModel'; q = q.parent) s = q.name + '.' + s; return s; }
    /** it and all in it, it first */
    each(f) { f(this); for (const c of this.kids.slice()) c.each(f); }
    /** all in it, outermost first (Roblox's GetDescendants) */
    all(out) { out = out || []; for (const c of this.kids) { out.push(c); c.all(out); } return out; }
    within(p) { for (let q = this.parent; q; q = q.parent) if (q === p) return true; return false; }
    up(c) { for (let q = this.parent; q; q = q.parent) if (q.cls.is.has(c)) return q; return undefined; }
    kid(c) { return this.kids.find(q => q.cls.is.has(c)); }

    /** its Parent changed to p (null: none) */
    move(p) {
      if (p === this.parent) return;
      const vm = this.vm, was = this.parent;
      if (this.dead) fail(`The Parent property of ${this.name} is locked, current parent: ${was ? was.name : 'NULL'}, new parent ${p ? p.name : 'NULL'}`);
      if (p) {
        if (p.dead) fail(`The Parent property of ${this.name} can't be set to ${p.name}: it has been destroyed`);
        if (p === this) fail(`Attempt to set ${this.full()} as its own parent`);
        if (p.within(this)) fail(`Attempt to set parent of ${this.full()} to ${p.full()} would result in circular reference`);
      }
      if (was) {
        for (let q = was; q; q = q.parent) if (q.heard('DescendantRemoving')) this.each(c => q.fire('DescendantRemoving', c));
        was.kids.splice(was.kids.indexOf(this), 1);
        this.parent = null;
        was.fire('ChildRemoved', this);
      }
      if (p) { p.kids.push(this); this.parent = p; }
      // (into the game, out of it, or from one service to another)
      const top = p ? p.top || (p === vm.game ? this : null) : null;
      if (top !== this.top) this.each(c => { const t0 = c.top; c.top = top; vm.moved(c, t0, top); });
      for (const h of vm.hooks) if (h.par) h.par(this, was);
      if (p) {
        p.fire('ChildAdded', this);
        for (let q = p; q; q = q.parent) if (q.heard('DescendantAdded')) this.each(c => q.fire('DescendantAdded', c));
        if (p.waits) vm.found(p, this);
      }
      this.each(c => c.fire('AncestryChanged', this, p || undefined));
      const s = this.sig;
      if (s !== null) { if (s['p:Parent']) s['p:Parent'].fire(); if (s.Changed && !this.is('ValueBase')) s.Changed.fire('Parent'); }
    }
    destroy() {
      if (this.dead) return;
      this.fire('Destroying');
      this.move(null);
      this.each(c => { if (c !== this) c.fire('Destroying'); });
      this.end();
    }
    end() {
      this.dead = true;
      this.vm.gone(this);
      if (this.sig) for (const k of Object.keys(this.sig)) if (k !== 'Destroying') { const l = this.sig[k].list; this.vm.defer(() => { for (const c of l.slice()) c.off(); }); }
      for (const c of this.kids.slice()) { c.parent = null; c.end(); }
      this.kids = [];
    }
    /** a copy of it and all in it (null: it's not Archivable). What it goes by (a weld's Part0, a Model's PrimaryPart) that was
        copied with it: the copy's */
    clone(all) {
      const of = new Map(), dup = o => {
        if (!all && o.get(o.cls.m.Archivable) === false) return null;
        const c = new Inst(this.vm, o.cls);
        c.name = o.name; c.src = o.src; c.own = o.own; c.from = o.from; Object.assign(c.p, o.p);
        if (o.at) c.at = new Map(o.at);
        if (o.tags) c.tags = new Set(o.tags);
        // (what's kept beside its properties: a Model's scale, that it's a character, a Sound that plays as the game starts)
        if (o.scale) c.scale = o.scale;
        if (o.body) c.body = true;
        if (o.std) c.std = o.std;          // (which of a body's own things: rbx_map.js character)
        if (o.turned) c.turned = o.turned;
        if (o.touched) c.touched = new Set(o.touched);
        if (o.cols) c.cols = o.cols;
        if (o.auto) c.auto = true;
        if (o.onClone) o.onClone(c);
        of.set(o, c);
        for (const k of o.kids) { const q = dup(k); if (q) { q.parent = c; c.kids.push(q); } }
        return c;
      };
      const out = dup(this);
      for (const [o, c] of of) { if (o.char && of.has(o.char)) c.char = of.get(o.char); for (const k of Object.keys(o.p)) if (o.p[k] instanceof Inst && of.has(o.p[k])) c.p[k] = of.get(o.p[k]); }
      return out;
    }
    setAttr(k, v) {
      const a = this.at || (this.at = new Map());
      if (same(a.get(k), v)) return;
      if (v === undefined) a.delete(k); else a.set(k, v);
      for (const h of this.vm.hooks) if (h.attr) h.attr(this, k);
      this.fire('AttributeChanged', k);
      if (this.sig && this.sig['a:' + k]) this.sig['a:' + k].fire();
    }
    tag(t, on) {
      const s = this.tags || (this.tags = new Set());
      if (s.has(t) === on) return;
      if (on) s.add(t); else s.delete(t);
      if (this.top) this.vm.tagged(this, t, on);
      for (const h of this.vm.hooks) if (h.tag) h.tag(this, t, on);
    }
  }
  const aInst = (v, i, f, c) => (v instanceof Inst && (!c || v.cls.is.has(c)) ? v : argErr(i, f, c || 'Instance', v));

  // ---------------------------------------------------------------- the world
  const STACK = 80;          // (an event set off by what it set off: that deep at most, as Roblox's)
  class VM {
    /** side: 'server', 'client' (a player's game) or 'edit' (the Studio, the Command Bar's). out(kind, text, script, line): what
        Output is told: 'print', 'warn', 'error', 'info'. host: what the game does for it (rbx_lib.js says what) */
    constructor({ side, out, host, limit, studio }) {
      this.side = side; this.out = out; this.host = host || {}; this.limit = limit || 5000; this.studio = !!studio;
      this.q = []; this.depth = 0; this.sleep = []; this.seq = 0; this.time = 0; this.t0 = L.clock(); this.busy = 0; this.over = false;
      this.hooks = []; this.tagIdx = new Map(); this.tagSig = new Map(); this.mods = new Map(); this.scripts = new Set(); this.steps = [];
      this.G = L.std((kind, text, C, line) => this.say(kind, text, C, line));
      for (const [k, v] of T.G) this.G.set(k, v);
      this.G.set('_G', new LuaTable()); this.G.set('shared', new LuaTable());
      this.game = new Inst(this, CLS.get('DataModel')); this.game.name = 'Game'; this.game.id = 'game';
      for (const s of ['Workspace', 'Players', 'Lighting', 'ReplicatedFirst', 'ReplicatedStorage', 'ServerScriptService', 'ServerStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'Teams', 'SoundService']) this.service(s);
      this.workspace = this.service('Workspace');
      this.G.set('game', this.game); this.G.set('Game', this.game); this.G.set('workspace', this.workspace); this.G.set('Workspace', this.workspace);
      for (const f of VM.setup) f(this);
    }
    say(kind, text, C, line) { if (!this.over) this.out(kind, text, (C && C.sc) || null, line || 0, C ? C.name : ''); }
    make(c) { return new Inst(this, CLS.get(c)); }
    newSignal(o, k) { const s = new Signal(this, k); if (this.onListen) this.onListen(o, k, s); return s; }
    /** game:GetService: made the first time it's asked for */
    service(n) {
      const c = CLS.get(n);
      if (!c || !c.svc) return null;
      let s = this.game.kids.find(k => k.cls === c);
      if (!s) { s = this.make(n); s.id = n; s.move(this.game); if (n === 'StarterPlayer') for (const k of ['StarterPlayerScripts', 'StarterCharacterScripts']) { const q = this.make(k); q.id = k; q.move(s); } }
      return s;
    }

    // -------------------------------------------------------------- running
    /** f run once what's running now has waited or ended */
    defer(f) { this.q.push({ f, d: this.depth }); }
    wake(th, args) { this.defer(() => this.run(th, args)); }
    /** what's been put off, run (called at the end of whatever the game sets off: a frame, a click) */
    drain() {
      if (this.draining || this.over) return;
      this.draining = true;
      try {
        for (let i = 0; i < this.q.length; i++) {
          const j = this.q[i];
          this.depth = j.d + 1;
          if (this.depth > STACK) { this.say('error', 'Maximum event re-entrancy depth exceeded', null, 0); continue; }
          j.f();
          if (i > 5000) { this.q.splice(0, i + 1); i = -1; }
        }
      } finally { this.q = []; this.depth = 0; this.draining = false; }
    }
    /** a thread run on till it waits or ends. Its error's told, not thrown */
    run(th, args) {
      if (this.over || th.st !== 'suspended' || (th.C && th.C.dead)) return;
      const outer = V.th === null, was = [V.t0, V.max], t = L.clock();
      if (outer) { V.t0 = t; V.max = this.limit; V.n = 20000; }
      let r, how = 'finished';
      try { r = L.resume(th, args || []); } catch (e) { this.oops(e, th.C); how = 'error'; r = [L.errOf(e).value]; }
      if (outer) { this.busy += L.clock() - t; [V.t0, V.max] = was; }
      if (th.fin !== null && th.st === 'dead') this.run(new Thread(L.fins(th, how, r), th.C), []);          // (coroutine.finally's: a thread of their own)
    }
    /** an error, as Output shows it: what, then where it went through */
    oops(e, C) {
      const x = L.errOf(e), tb = x.tb || [], w = tb.find(q => q[0]) || null, v = x.value;
      const text = typeof v === 'string' ? dec(v) : v === undefined ? 'nil' : dec(L.show(v));
      this.say('error', text, w ? w[0] : C, w ? w[1] : 0);
      if (tb.length) { this.say('info', 'Stack Begin'); for (const [c, l, n] of tb) this.say('info', `Script '${c.name}', Line ${l}${n ? ' - function ' + n : ''}`, c, l); this.say('info', 'Stack End'); }
    }
    /** f (a thread, or the game's own) in t seconds, at the first frame after */
    after(t, f) { const e = { at: this.time + t, n: this.seq++, f, on: true }, s = this.sleep; let i = s.length; s.push(e); while (i > 0) { const p = (i - 1) >> 1; if (s[p].at < e.at || (s[p].at === e.at && s[p].n < e.n)) break; s[i] = s[p]; i = p; } s[i] = e; return e; }
    due() {
      const s = this.sleep;
      if (!s.length || s[0].at > this.time) return null;
      const top = s[0], x = s.pop();
      if (s.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= s.length) break; if (c + 1 < s.length && (s[c + 1].at < s[c].at || (s[c + 1].at === s[c].at && s[c + 1].n < s[c].n))) c++; if (x.at < s[c].at || (x.at === s[c].at && x.n < s[c].n)) break; s[i] = s[c]; i = c; } s[i] = x; }
      return top;
    }
    /** a frame gone by (dt seconds): what waited runs, then Heartbeat. The page calls render before it draws */
    step(dt) {
      if (this.over) return;
      this.time += dt;
      const rs = this.run_, w = [];
      for (const f of this.steps) f(dt);
      if (rs) { rs.fire('Stepped', this.time, dt); rs.fire('PreSimulation', dt); }
      this.drain();
      for (let e; (e = this.due());) w.push(e);          // (what they put to sleep again waits for the next frame)
      for (const e of w) if (e.on) this.defer(e.f);
      if (rs) { rs.fire('Heartbeat', dt); rs.fire('PostSimulation', dt); }
      this.drain();
    }
    render(dt) { if (this.over) return; const rs = this.run_; if (this.onRender) this.onRender(dt); if (rs) { rs.fire('PreRender', dt); rs.fire('RenderStepped', dt); } this.drain(); }
    /** stopped for good: nothing in it runs again */
    stop() {
      if (this.over) return;
      const f = this.game.cb && this.game.cb.OnClose;
      if (f) this.defer(() => this.run(new Thread(f.f, f.C), []));
      for (const c of this.closers || []) this.defer(() => this.run(new Thread(c.f, c.C), []));
      this.drain();
      this.over = true; this.q = []; this.sleep = [];
      for (const s of this.scripts) if (s.C) s.C.dead = true;
      this.scripts.clear();
    }

    // -------------------------------------------------------------- the scripts
    /** should this one run where it is now? As Roblox's: a Script in the Workspace or ServerScriptService on the server, a LocalScript
        in a player's own things in that player's game; RunContext Server or Client: there, wherever the players' games have it */
    runs(o) {
      if (this.side === 'edit' || this.still || !o.top || !o.is('BaseScript') || !o.val('Enabled')) return false;          // (still: somebody only watching: rbx_game.js)
      const top = o.top.cls.name, rc = o.val('RunContext').name, local = o.cls.name === 'LocalScript';
      if (this.side === 'server') return !local && (rc === 'Server' ? top !== 'ServerStorage' && !/^Starter/.test(top) : rc === 'Legacy' && (top === 'Workspace' || top === 'ServerScriptService' || (top === 'Players' && !!o.up('Backpack'))));
      if (!local && rc !== 'Client') return false;
      if (top === 'ReplicatedFirst') return true;
      const me = this.me;
      if (top === 'Players') return !!me && o.within(me);
      if (top === 'Workspace') return !local || (!!me && !!me.val('Character') && o.within(me.val('Character')));
      return !local && top === 'ReplicatedStorage';
    }
    check(o) {
      const on = this.runs(o);
      if (on && !o.C) this.start(o);
      else if (!on && o.C) this.halt(o);
    }
    /** the source of a script or a module, read: its thread (null: it can't be read, told in Output) */
    load(o) {
      const name = dec(o.full()), C0 = { name, sc: o };
      let c;
      try { c = L.compile(o.src, name); } catch (e) {          // (as text: the engine turns what's in quotes into bytes itself)
        if (!(e instanceof L.SyntaxErr)) throw e;
        this.say('error', `${name}:${e.line}: ${e.message}`, C0, e.line);
        return null;
      }
      c.C.sc = o; c.C.dead = false;
      // (commands share theirs: x = 5 in one is there in the next, as in Roblox Studio)
      const own = o.bar ? this.barOwn || (this.barOwn = new Map()) : new Map([['script', o]]), G = this.G;
      c.C.own = own;
      return new Thread(c.make(k => { const v = own.get(k); return v !== undefined ? v : G.get(k); }, (k, v) => { if (v === undefined) own.delete(k); else own.set(k, v); }), c.C);
    }
    start(o) {
      const th = this.load(o);
      if (!th) { o.C = { dead: true }; return; }
      o.C = th.C; this.scripts.add(o);
      this.defer(() => this.run(th, []));
    }
    halt(o) { if (o.C) o.C.dead = true; o.C = null; this.scripts.delete(o); }
    /** what's typed in the Command Bar: run as a script by itself, with no `script`, as Roblox's. Its thread (null: it can't be read) */
    command(src, name) {
      const o = this.make('Script'); o.name = name || 'cmd'; o.src = src; o.bar = true;
      const th = this.load(o);
      if (th) { this.run(th, []); this.drain(); }
      return th;
    }

    // -------------------------------------------------------------- what the tree tells it
    /** an object's service changed: into the game (from nothing), out of it, or from one to another */
    moved(o, was, now) {
      if (o.tags) for (const t of o.tags) { if (!was && now) this.tagged(o, t, true); else if (was && !now) this.tagged(o, t, false); }
      for (const h of this.hooks) if (h.top) h.top(o, was, now);
      if (o.is('BaseScript')) this.defer(() => { if (!o.dead) this.check(o); });
    }
    gone(o) { if (o.C) this.halt(o); }
    tagged(o, t, on) {
      let s = this.tagIdx.get(t);
      if (!s) this.tagIdx.set(t, s = new Set());
      if (on) s.add(o); else s.delete(o);
      const g = this.tagSig.get((on ? '+' : '-') + t);
      if (g) g.fire(o);
    }
    /** a child someone waits for (WaitForChild) */
    found(p, o) { for (const w of p.waits.slice()) if (w.name === o.name) { p.waits.splice(p.waits.indexOf(w), 1); w.done(o); } if (!p.waits.length) p.waits = null; }
  }
  VM.setup = [];          // (rbx_lib.js's: what each new one needs)

  // ---------------------------------------------------------------- Instance's own members
  const nm = o => o.name;
  prop('Object', 'ClassName', { get: o => o.cls.name });
  prop('Instance', 'Name', { get: nm, set: (o, v) => { v = v.slice(0, 100); if (v === o.name) return; o.name = v; o.changed('Name'); if (o.parent && o.parent.waits) o.vm.found(o.parent, o); } });
  prop('Instance', 'Parent', { get: o => o.parent || undefined, set: (o, p) => { if (o.cls.svc || o.cls.name === 'DataModel') fail(`The Parent property of ${o.name} is locked, current parent: ${o.parent ? o.parent.name : 'NULL'}, new parent ${p ? p.name : 'NULL'}`); o.move(p || null); } });
  prop('BaseScript', 'Enabled', { set: (o, v) => { if (o.val('Enabled') === v) return; o.p.Enabled = v; o.changed('Enabled'); o.vm.check(o); } });
  prop('BaseScript', 'Disabled', { get: o => !o.val('Enabled'), set: (o, v) => o.set('Enabled', !v) });
  const noSrc = o => (o.vm.side === 'edit' ? true : fail(`The current thread cannot access 'Source' (lacking capability Plugin)`));
  for (const c of ['Script', 'ModuleScript']) prop(c, 'Source', { t: 's', ro: false, get: o => noSrc(o) && L.enc(o.src), set: (o, v) => { noSrc(o); o.src = dec(v); o.changed('Source'); } });
  meth('Object', 'IsA', (o, c) => o.cls.is.has(aS(c, 1, 'IsA')) || c === 'Instance');
  const sigProp = (o, k) => { const m = o.cls.m[aS(k, 1, 'GetPropertyChangedSignal')]; if (!m || m.k !== 'p') fail(`${k} is not a valid property name.`); return o.signal('p:' + k); };
  meth('Object', 'GetPropertyChangedSignal', sigProp);
  const I = (n, f) => meth('Instance', n, f);
  I('FindFirstChild', (o, n, deep) => { n = aS(n, 1, 'FindFirstChild'); const c = o.find(n); if (c || !L.truthy(deep)) return c; return o.all().find(q => q.name === n); });
  I('FindFirstDescendant', (o, n) => o.all().find(q => q.name === aS(n, 1, 'FindFirstDescendant')));
  I('FindFirstChildOfClass', (o, c) => o.kids.find(q => q.cls.name === aS(c, 1, 'FindFirstChildOfClass')));
  I('FindFirstChildWhichIsA', (o, c, deep) => { aS(c, 1, 'FindFirstChildWhichIsA'); return (L.truthy(deep) ? o.all() : o.kids).find(q => q.cls.is.has(c)); });
  I('FindFirstAncestor', (o, n) => { aS(n, 1, 'FindFirstAncestor'); for (let q = o.parent; q; q = q.parent) if (q.name === n) return q; return undefined; });
  I('FindFirstAncestorOfClass', (o, c) => { aS(c, 1, 'FindFirstAncestorOfClass'); for (let q = o.parent; q; q = q.parent) if (q.cls.name === c) return q; return undefined; });
  I('FindFirstAncestorWhichIsA', (o, c) => o.up(aS(c, 1, 'FindFirstAncestorWhichIsA')));
  I('GetChildren', o => mkT(o.kids.slice())); I('GetDescendants', o => mkT(o.all())); I('GetFullName', o => (o.cls.name === 'DataModel' ? 'Game' : o.full()));
  I('IsAncestorOf', (o, q) => aInst(q, 1, 'IsAncestorOf').within(o)); I('IsDescendantOf', (o, q) => (q === undefined ? !o.parent : o.within(aInst(q, 1, 'IsDescendantOf'))));
  I('ClearAllChildren', o => { for (const c of o.kids.slice()) c.destroy(); });
  I('Destroy', o => { if (o.cls.svc || o.cls.name === 'DataModel') fail(`The Parent property of ${o.name} is locked, current parent: Game, new parent NULL`); o.destroy(); });
  I('Remove', o => o.move(null)); I('Clone', o => o.clone() || undefined);
  const attrOk = v => v === undefined || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || [T.V3, T.V2, T.C3, T.BC, T.CF, T.UD, T.U2, T.NS, T.CS, T.NR, T.RC, T.FT, T.EI].some(C => v instanceof C);
  const aName = k => { if (!/^[A-Za-z0-9_./-]{1,100}$/.test(k)) fail(`The attribute name "${k}" can only contain letters, digits, '_', '-', '.' and '/' (100 at most)`); if (/^RBX/i.test(k)) fail('Attribute name can\'t start with RBX'); return k; };
  I('SetAttribute', (o, k, v) => { aName(aS(k, 1, 'SetAttribute')); if (!attrOk(v)) fail(`${typeOf(v)} is not a supported attribute type`); o.setAttr(k, v); });
  I('GetAttribute', (o, k) => (o.at ? o.at.get(aS(k, 1, 'GetAttribute')) : undefined));
  I('GetAttributes', o => { const t = new LuaTable(); if (o.at) for (const [k, v] of o.at) t.set(k, v); return t; });
  I('GetAttributeChangedSignal', (o, k) => o.signal('a:' + aS(k, 1, 'GetAttributeChangedSignal')));
  I('AddTag', (o, t) => o.tag(aS(t, 1, 'AddTag'), true)); I('RemoveTag', (o, t) => o.tag(aS(t, 1, 'RemoveTag'), false)); I('HasTag', (o, t) => !!o.tags && o.tags.has(aS(t, 1, 'HasTag'))); I('GetTags', o => mkT(o.tags ? [...o.tags] : []));
  I('IsPropertyModified', (o, k) => { const m = o.cls.m[k]; if (!m || m.k !== 'p') fail(`${k} is not a valid property name.`); return !same(o.val(k), m.d); }); I('ResetPropertyToDefault', (o, k) => { const m = o.cls.m[k]; if (!m || m.k !== 'p' || m.ro) fail(`${k} is not a valid property name.`); o.put(m, m.d); });
  I('GetActor', () => undefined);
  methY('Instance', 'WaitForChild', function* (o, n, t) {
    aS(n, 1, 'WaitForChild');
    if (t !== undefined) aN(t, 2, 'WaitForChild');
    const c = o.find(n);
    if (c !== undefined) return c;
    const vm = o.vm, th = V.th, [C, l] = [V.C, V.p];
    let on = true;
    const w = { name: n, done: q => { on = false; vm.wake(th, [q]); } };
    (o.waits || (o.waits = [])).push(w);
    if (t === undefined) vm.after(5, () => { if (on && !o.dead) { vm.say('warn', dec(`Infinite yield possible on '${o.full()}:WaitForChild("${n}")'`), C, l); vm.say('info', 'Stack Begin'); if (C) vm.say('info', `Script '${C.name}', Line ${l}`, C, l); vm.say('info', 'Stack End'); } });
    else vm.after(t, () => { if (!on) return; on = false; if (o.waits) o.waits = o.waits.filter(q => q !== w); vm.run(th, []); });
    return one(yield []);
  });

  // ---------------------------------------------------------------- game
  meth('DataModel', 'IsLoaded', () => true); meth('DataModel', 'BindToClose', (o, f) => { (o.vm.closers || (o.vm.closers = [])).push({ f: aFn(f, 'BindToClose'), C: V.th && V.th.C }); });
  prop('DataModel', 'Workspace', { get: o => o.vm.workspace }); prop('DataModel', 'RunService', { get: o => o.vm.service('RunService') });
  const getSvc = (o, n) => {
    n = aS(n, 1, 'GetService');
    const s = o.vm.service(n);
    if (s) return s;
    return fail(SERVICES.has(n) ? `${n} isn't in the Map Studio's scripts (yet)` : `'${n}' is not a valid Service name`);
  };
  CLS.get('ServiceProvider').m.GetService = { k: 'm', n: 'GetService', f: nat('GetService', (o, n) => (o instanceof Inst && o.cls.name === 'DataModel' ? getSvc(o, n) : notDot('GetService'))) };
  CLS.get('ServiceProvider').m.FindService = { k: 'm', n: 'FindService', f: nat('FindService', (o, n) => o.vm.game.kids.find(k => k.cls.name === n) || N1) };
  CLS.get('ServiceProvider').m.service = CLS.get('ServiceProvider').m.GetService;

  // ---------------------------------------------------------------- Instance.new, task, require
  const lib = o => { const t = new LuaTable(); for (const k of Object.keys(o)) t.set(k, o[k] instanceof LFn ? o[k] : nat(k, o[k])); t.fz = true; return t; };
  VM.setup.push(vm => {
    const G = vm.G, newInst = (c, p) => {
      c = aS(c, 1, 'new');
      const C = CLS.get(c);
      if (!C || !C.make) fail(!C && OTHER.has(c) ? `${c} isn't in the Map Studio (yet)` : `Unable to create an Instance of type "${c}"`);
      const o = new Inst(vm, C);
      if (p !== undefined) o.set('Parent', aInst(p, 2, 'new'));
      return o;
    };
    G.set('Instance', lib({ new: newInst, fromExisting: o => aInst(o, 1, 'fromExisting').clone(true) }));
    const thOf = (f, n) => (f instanceof Thread ? f : new Thread(f instanceof LFn ? f : argErr(1, n, 'function or thread', f), V.th && V.th.C));
    const nap = t => Math.max(0, t === undefined ? 0 : aN(t, 1, 'wait'));
    const wait = natY('wait', function* (t) { const th = V.th, t0 = vm.time; vm.after(nap(t), () => vm.run(th, [])); yield []; return vm.time - t0; });
    const spawn = (f, ...a) => { const th = thOf(f, 'spawn'); vm.run(th, a); return th; };
    const delay = (t, f, ...a) => { const th = thOf(f, 'delay'); vm.after(Math.max(0, aN(t, 1, 'delay')), () => vm.run(th, a)); return th; };
    G.set('task', lib({
      wait, spawn, delay, defer: (f, ...a) => { const th = thOf(f, 'defer'); vm.defer(() => vm.run(th, a)); return th; },
      cancel: th => { if (!(th instanceof Thread)) argErr(1, 'cancel', 'thread', th); if (th.st === 'running' || th.st === 'normal') fail('cannot cancel thread'); const f = L.fins(th, 'cancelled', []); L.close(th); if (f) vm.defer(() => vm.run(new Thread(f, th.C), [])); },
      synchronize: () => undefined, desynchronize: () => undefined
    }));
    G.set('wait', natY('wait', function* (t) { const th = V.th, t0 = vm.time; vm.after(Math.max(1 / 30, nap(t)), () => vm.run(th, [])); yield []; return [vm.time - t0, vm.time]; }));
    G.set('spawn', nat('spawn', f => { const th = thOf(f, 'spawn'); vm.after(1 / 30, () => vm.run(th, [])); }));
    G.set('delay', nat('delay', (t, f) => { delay(Math.max(1 / 30, aN(t, 1, 'delay')), f); }));
    G.set('time', nat('time', () => vm.time)); G.set('elapsedTime', nat('elapsedTime', () => (L.clock() - vm.t0) / 1000)); G.set('ElapsedTime', G.get('elapsedTime'));
    G.set('tick', nat('tick', () => Date.now() / 1000)); G.set('version', nat('version', () => '0.700.0')); G.set('settings', nat('settings', () => fail('settings() isn\'t in the Map Studio\'s scripts')));
    G.set('require', natY('require', function* (o) {
      if (!(o instanceof Inst) || o.cls.name !== 'ModuleScript') fail('Attempted to call require with invalid argument(s).');
      let m = vm.mods.get(o);
      if (m && m.st === 'busy' && m.by && m.by.has(V.th)) fail('Requested module was required recursively');
      if (!m) {
        vm.mods.set(o, m = { st: 'busy', v: undefined, w: [], by: new Set() });
        const th = vm.load(o), end = (st, v) => { m.st = st; m.v = v; for (const w of m.w) vm.wake(w, []); m.w = []; };
        if (!th) end('bad');
        else {
          m.by.add(th);
          // (run as its own thread, its results kept: it may wait, whoever asked waits with it)
          const f = th.f, C = th.C, go = new Thread(natY('', function* () {
            const r = L.all(f.n !== null ? f.n() : yield* f.g());
            if (r.length !== 1 || r[0] === undefined) { vm.say('error', `${C.name}: Module code did not return exactly one value`, C, 0); end('bad'); } else end('ok', r[0]);
            return undefined;
          }), C);
          m.by.add(go);
          if (V.th) for (const [, q] of vm.mods) if (q.st === 'busy' && q.by.has(V.th)) for (const x of q.by) m.by.add(x);
          try { L.resume(go, []); } catch (e) { vm.oops(e, C); end('bad'); }
        }
      }
      if (m.st === 'busy') { m.w.push(V.th); yield []; }
      return m.st === 'ok' ? m.v : fail('Requested module experienced an error while loading');
    }));
    for (const k of ['setfenv', 'loadstring']) G.set(k, nat(k, () => fail(`${k}() is not available`)));
    // a script's globals as a table (old scripts': getfenv().script), a function's or a level's
    const ENV = lib({}), env = C => { if (!C.env) { const t = C.env = new LuaTable(), m = new LuaTable(); t.h = C.own; m.set('__index', nat('', (_, k) => { const v = G.get(k); return v === undefined ? N1 : v; })); m.set('__metatable', 'The metatable is locked'); t.mt = m; } return C.env; };
    G.set('getfenv', nat('getfenv', w => { const q = w instanceof LFn ? w : L.frames().filter(x => x.C)[w === undefined || w === 0 ? 0 : Math.max(0, aN(w, 1, 'getfenv') - 1)]; return q && q.C && q.C.own ? env(q.C) : ENV; }));
    vm.hooks.push({ set: (o, k) => { if (k === 'RunContext') vm.check(o); } });
  });

  return { CLS, SERVICES, OTHER, Cls, Inst, Signal, Conn, VM, prop, meth, methY, conv, same, defOf, aInst, aFn, attrOk, notDot, lib };
})(typeof Luau !== 'undefined' ? Luau : require('./luau.js'), typeof RbxT !== 'undefined' ? RbxT : require('./rbx_types.js'), typeof RBX_API !== 'undefined' ? { RBX_API, RBX_CLASSES, RBX_SERVICES } : require('./rbx_data.js'));
if (typeof module !== 'undefined') module.exports = Rbx;
