/* =====================================================================
   rbx_net.js — between the server's scripts and the players' (their ask,
   2026-12-22, as Roblox's: what a Script changes every player sees, what
   a LocalScript changes only its own player does). Both sides make the
   map by themselves (rbx_map.js), the same objects under the same ids;
   from then on the server's tells the players' what changes: what's new,
   what's gone, properties, attributes, tags; and the RemoteEvents and
   RemoteFunctions go both ways.
     Offline (a test in the Map Studio too) both sides are in the one
   page, and what's sent is handed over as it is (local); online the
   server's is server.js's (rbx_worker.js) and it goes as JSON.
     Never sent: ServerStorage and ServerScriptService, a Script's text,
   another player's PlayerGui, where the players' own bodies are (the
   game itself tells that).
   ===================================================================== */
'use strict';

const RbxNet = ((L, T, R, B) => {
  const { LuaTable, Thread, V, natY, fail, dec } = L, { Inst, CLS, conv, same } = R;
  /** where the players' games have it too */
  const SHARED = new Set(['Workspace', 'Players', 'Lighting', 'ReplicatedFirst', 'ReplicatedStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'Teams', 'SoundService']);
  const shared = o => !!o.top && SHARED.has(o.top.cls.name);
  /** whose it is alone (a player's PlayerGui's), null: everyone's */
  const whose = o => { if (!o.top || o.top.cls.name !== 'Players') return null; for (let q = o; q; q = q.parent) if (q.cls.name === 'PlayerGui') return q.parent; return null; };

  // ---------------------------------------------------------------- values, as they're sent
  /** the shortest way of writing a number that's the same 32-bit one */
  const num = n => { if (Number.isInteger(n)) return n; if (Math.fround(n) !== n) return n; for (let k = 6; k < 9; k++) { const s = +n.toPrecision(k); if (Math.fround(s) === n) return s; } return n; };
  const nums = l => l.map(num), odd = n => (n !== n ? 'nan' : n > 0 ? 'inf' : '-inf');
  class Ref { constructor(id) { this.id = id; } }
  /** v to JSON: a list with what it is first; ref(o) an object's id (null: the other side hasn't it) */
  function pack(v, ref) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? num(v) : ['n', odd(v)];
    if (typeof v !== 'object') return typeof v === 'function' ? null : v;
    if (v instanceof Inst) { const i = ref(v); return i === null ? null : ['I', i]; }
    if (v instanceof LuaTable) { const a = v.a.map(x => pack(x, ref)), h = []; if (v.h) for (const [k, x] of v.h) { const y = pack(x, ref); if (y !== null) h.push([pack(k, ref), y]); } return h.length ? ['T', a, h] : ['T', a]; }
    if (v instanceof T.V3) return ['v', num(v.x), num(v.y), num(v.z)];
    if (v instanceof T.V2) return ['w', num(v.x), num(v.y)];
    if (v instanceof T.CF) return v.m === T.ID || v.m.every((n, i) => n === T.ID[i]) ? ['c', num(v.x), num(v.y), num(v.z)] : ['c', num(v.x), num(v.y), num(v.z), ...nums([...v.m])];
    if (v instanceof T.C3) return ['h', num(v.r), num(v.g), num(v.b)];
    if (v instanceof T.U2) return ['u', num(v.xs), v.xo, num(v.ys), v.yo];
    if (v instanceof T.UD) return ['d', num(v.s), v.o];
    if (v instanceof T.EI) return ['e', v.e.name, v.name];
    if (v instanceof T.BC) return ['b', v.b.n];
    if (v instanceof T.FT) return ['f', v.f, v.w.name, v.s.name];
    if (v instanceof T.NS) return ['ns', v.k.map(k => nums([k.t, k.v, k.e]))];
    if (v instanceof T.CS) return ['cs', v.k.map(k => nums([k.t, k.v.r, k.v.g, k.v.b]))];
    if (v instanceof T.NR) return ['nr', num(v.a), num(v.b)];
    if (v instanceof T.RC) return ['rc', num(v.a.x), num(v.a.y), num(v.b.x), num(v.b.y)];
    if (v instanceof T.PP) return ['pp', nums(v.a)];
    if (v instanceof T.RY) return ['ry', ...nums([v.o.x, v.o.y, v.o.z, v.d.x, v.d.y, v.d.z])];
    return null;
  }
  const isN = l => l.every(n => typeof n === 'number' && Number.isFinite(n));
  /** and back. get(id): the object (undefined: not here). What's sent by a player isn't trusted: anything wrong is nil */
  function open(w, get, deep) {
    if (w === null || w === undefined) return undefined;
    if (!Array.isArray(w)) return typeof w === 'object' ? undefined : w;
    if ((deep || 0) > 40) return undefined;
    const a = w.slice(1);
    switch (w[0]) {
      case 'n': return w[1] === 'nan' ? NaN : w[1] === 'inf' ? Infinity : -Infinity;
      case 'I': return typeof w[1] === 'string' ? get(w[1]) : undefined;
      case 'T': { const t = new LuaTable(); if (Array.isArray(w[1])) for (const x of w[1]) { const v = open(x, get, (deep || 0) + 1); if (v === undefined && !w[2]) break; t.set(t.a.length + 1, v); } if (Array.isArray(w[2])) for (const e of w[2]) { if (!Array.isArray(e)) continue; const k = open(e[0], get, 40), v = open(e[1], get, (deep || 0) + 1); if (k !== undefined && k === k) t.set(k, v); } return t; }
      case 'v': return a.length === 3 && isN(a) ? T.v3(...a) : undefined;
      case 'w': return a.length === 2 && isN(a) ? T.v2(...a) : undefined;
      case 'c': return isN(a) && (a.length === 3 || a.length === 12) ? T.cf(a[0], a[1], a[2], a.length === 12 ? a.slice(3) : undefined) : undefined;
      case 'h': return a.length === 3 && isN(a) ? T.c3(...a) : undefined;
      case 'u': return a.length === 4 && isN(a) ? T.u2(...a) : undefined;
      case 'd': return a.length === 2 && isN(a) ? new T.UD(...a) : undefined;
      case 'e': return T.ENUMS.has(a[0]) ? T.en(a[0], a[1]) : undefined;
      case 'b': return typeof a[0] === 'number' ? T.bc(a[0]) : undefined;
      case 'f': return typeof a[0] === 'string' ? T.font(a[0], T.en('FontWeight', a[1]) || undefined, T.en('FontStyle', a[2]) || undefined) : undefined;
      case 'ns': return Array.isArray(a[0]) && a[0].length > 1 && a[0].every(k => Array.isArray(k) && isN(k)) ? new T.NS(a[0].map(k => new T.NK(k[0], k[1], k[2]))) : undefined;
      case 'cs': return Array.isArray(a[0]) && a[0].length > 1 && a[0].every(k => Array.isArray(k) && k.length === 4 && isN(k)) ? new T.CS(a[0].map(k => new T.CK(k[0], T.c3(k[1], k[2], k[3])))) : undefined;
      case 'nr': return isN(a) ? new T.NR(a[0], a[1]) : undefined;
      case 'rc': return a.length === 4 && isN(a) ? new T.RC(...a) : undefined;
      case 'pp': return Array.isArray(a[0]) && a[0].length === 5 && isN(a[0]) ? new T.PP(a[0]) : undefined;
      case 'ry': return a.length === 6 && isN(a) ? new T.RY(T.v3(a[0], a[1], a[2]), T.v3(a[3], a[4], a[5])) : undefined;
    }
    return undefined;
  }
  /** in the one page: as it is (nothing of it is ever changed), but another VM's objects by their ids, a table a copy */
  function pass(v, ref) {
    if (v instanceof Inst) { const i = ref(v); return i === null ? undefined : new Ref(i); }
    if (v instanceof LuaTable) { const t = new LuaTable(); t.a = v.a.map(x => pass(x, ref)); if (v.h) for (const [k, x] of v.h) t.set(pass(k, ref), pass(x, ref)); return t; }
    return v instanceof L.LFn || v instanceof Thread || v === null ? undefined : v;
  }
  function take(v, get) {
    if (v instanceof Ref) return get(v.id);
    if (v instanceof LuaTable) { const t = new LuaTable(); t.a = v.a.map(x => take(x, get)); if (v.h) for (const [k, x] of v.h) { const y = take(k, get); if (y !== undefined) t.set(y, take(x, get)); } return t; }
    return v === null ? undefined : v;
  }
  const LOCAL = { pack: pass, open: take }, WIRE = { pack, open };

  /** what the game itself needs of a thing made from a map's, that no property says (its own material, what a prompt does) */
  function ownOf(o) {
    const w = o.own;
    if (!w) return 0;
    if (Array.isArray(w)) return { mat: w[7] };
    if (o.is('BasePart')) return w.mat ? { mat: w.mat } : 0;
    if (o.cls.name === 'ProximityPrompt') return { act: w.act, arg: w.arg, trig: w.trig, kc: w.kc };
    return 0;
  }
  // (kept by what they do, not as they are; a Motor6D's Transform is each side's own, as Roblox's)
  const NOT = new Set(['Playing', 'Parent', 'Source', 'Transform']);

  // ================================================================ asking the other side (a RemoteFunction)
  /** f waits till the answer's here. sends: how it's asked, n its number */
  function* wait(side, sends) {
    const n = ++side.asked, w = { th: V.th, done: false, r: null, on: false };
    side.pend.set(n, w);
    sends(n);
    if (!w.done) { w.on = true; yield []; }
    side.pend.delete(n);
    if (w.r.err !== undefined) fail(w.r.err, 0);
    return w.r.v;
  }
  function answered(side, n, ok, v) { const w = side.pend.get(n); if (!w || w.done) return; w.done = true; w.r = ok ? { v } : { err: typeof v[0] === 'string' ? v[0] : 'error' }; if (w.on) side.vm.wake(w.th, []); }
  /** the other side asked: o's callback run, what it gives back sent by back(ok, values) */
  function reply(vm, o, cbName, args, back) {
    const th = new Thread(natY('', function* () {
      // (nobody to answer yet: as Roblox, it waits till there is)
      while (!(o.cb && o.cb[cbName])) { const me = V.th; vm.after(0.03, () => vm.run(me, [])); yield []; if (o.dead) return undefined; }
      let v;
      try { v = yield* B.ask(vm, o.cb[cbName], args, cbName); } catch (e) { const x = L.errOf(e); if (x.fatal) throw e; vm.oops(e, o.cb[cbName].C); back(false, [typeof x.value === 'string' ? x.value : 'error']); return undefined; }
      back(true, v);
      return undefined;
    }), null);
    vm.defer(() => vm.run(th, []));
  }
  /** a RemoteEvent fired by the other side: whoever listens is told; nobody yet: kept till someone does (as Roblox) */
  function heard(o, k, args) { if (o.heard(k)) o.fire(k, ...args); else if (o.cls.name === 'RemoteEvent') { const l = o.late || (o.late = []); if (l.length < 256) l.push([k, args]); } }

  // ================================================================ a player's hand on a thing of the map's
  const HAND_PP = { Triggered: 'PromptTriggered', TriggerEnded: 'PromptTriggerEnded', PromptButtonHoldBegan: 'PromptButtonHoldBegan', PromptButtonHoldEnded: 'PromptButtonHoldEnded' };
  const HAND_CD = new Set(['MouseClick', 'RightMouseClick', 'MouseHoverEnter', 'MouseHoverLeave']), HAND_END = new Set(['TriggerEnded', 'PromptButtonHoldEnded', 'MouseHoverLeave']);
  /** player p did ev to o, a ProximityPrompt or a ClickDetector: its event, and the ProximityPromptService's */
  function hand(vm, o, ev, p) {
    if (o.cls.name === 'ClickDetector') { if (HAND_CD.has(ev)) o.fire(ev, p); return; }
    if (o.cls.name !== 'ProximityPrompt' || !HAND_PP[ev]) return;
    o.fire(ev, p); vm.service('ProximityPromptService').fire(HAND_PP[ev], o, p);
  }
  /** is p near enough to o to have (a player's game says so: never taken at its word; ten studs more, they may have been running) */
  function near(p, o) {
    const c = p.val('Character'), r = c && c.find('HumanoidRootPart'), P = o.parent;
    if (!r || !P || !(o.cls.name === 'ClickDetector' || (o.cls.name === 'ProximityPrompt' && o.val('Enabled')))) return false;
    const at = B.cfOf(r).pos(), far = o.val('MaxActivationDistance') + 10;
    if (P.is('Attachment')) return B.attW(P).pos().sub(at).len() <= far;
    return (P.is('BasePart') ? [P] : P.all().filter(q => q.is('BasePart'))).some(q => B.gap(B.solid(q), at) <= far);
  }

  // ================================================================ the server's side
  /* what's sent, a list of these: ['+', what it's in, object] ['-', id] ['p', id, what it's in now] ['s', id, {property: value}]
     ['a', id, attribute, value] ['t', id, tag, on] ['x', id, what's done, values] ['c', copied from, what it's in, first number, how many]
     ['e', id, values] ['f', id, number, values] ['r', number, ok, values] ['me', the player's own id] ['go', the time] (the whole map's there)
     and online, what the page's game does itself (rbx_worker.js sends them): ['do', what, ...] to this player's own body, ['b', id, ...] where a
     Rig is, ['own', on] whether this game says where the parts that aren't Anchored have got to, ['z', ms] when what follows was so, by that world's clock
     an object: [id, class, Name, {properties}, [attributes], [tags], [what's in it], { src, own, b (a character), c (a part of its), t (which of its
     own things), s (a character told shortly: rbx_map.js BODIES), sc, n (which of the game's players a Player is) }] */
  class Server {
    /** send(player, list); local: both in one page */
    constructor(vm, send, local) {
      this.vm = vm; this.send = send; this.X = local ? LOCAL : WIRE; this.local = !!local; this.hurry = false;          // (hurry: something in it shouldn't wait)
      this.ids = new Map(); this.n = 0; this.ops = []; this.chg = new Map(); this.players = []; this.asked = 0; this.pend = new Map();
      this.gone = new Set(); this.was = new Map(); this.moved = new Set();          // (what a player who comes later has to be told: join)
      this.ref = o => (o.id !== null ? (shared(o) || o === vm.game ? o.id : null) : shared(o) ? this.idOf(o) : null);
      this.get = i => this.ids.get(i);
      vm.net = this;
      vm.game.each(o => { if (o.id !== null) this.ids.set(o.id, o); if (o === vm.game || shared(o)) o.net = 1; });
      vm.hooks.push({
        // (where a body is and how healthy a player's: the game itself tells them that)
        set: (o, k) => { if (o.net === 1 && !NOT.has(k) && !(o.char && k === 'CFrame') && !(o.games && (k === 'Health' || k === 'MaxHealth'))) this.prop(o, k); },
        par: (o, was) => this.par(o),
        attr: (o, k) => { if (o.net === 1) { this.kept(o).a.add(k); this.push({ k: 'a', o, n: k }); } },
        tag: (o, t, on) => { if (o.net === 1) { this.kept(o).t.set(t, on); this.push({ k: 't', o, n: t, on }); } }
      });
    }
    idOf(o) { if (o.id === null) { o.id = '~' + (++this.n).toString(36); } if (!this.ids.has(o.id)) this.ids.set(o.id, o); return o.id; }
    push(e) { this.ops.push(e); }
    kept(o) { let w = this.was.get(o); if (!w) this.was.set(o, w = { s: new Set(), a: new Set(), t: new Map() }); return w; }
    prop(o, k) {
      this.kept(o).s.add(k);
      let e = this.chg.get(o);
      if (!e) { this.chg.set(o, e = { k: 's', o, n: new Set() }); this.push(e); }
      e.n.add(k);
    }
    par(o) {
      if (shared(o)) {
        if (o.net === 1) { this.moved.add(o); this.push({ k: 'p', o }); }
        else { o.each(q => { if (q.net !== 1) q.net = 2; }); this.push({ k: '+', o }); }
      } else if (o.net) {
        const known = o.net === 1, to = o.wh || null;
        o.each(q => { if (q.net === 1) { this.was.delete(q); this.moved.delete(q); if (q.id[0] === '~') this.ids.delete(q.id); else this.gone.add(q.id); } q.net = 0; });
        if (known) this.push({ k: '-', id: o.id, to });
      }
    }
    /** object o as it's sent; what's in it that the players have already stays out (its own 'p' says it's here now). A character's own things their
        games make themselves (seventy objects each time somebody stands up again): told are only those that aren't as every body's are, in more, after it */
    whole(o, all, more) {
      const p = {}, P = v => this.X.pack(v, this.ref), x = {}, id = this.idOf(o), S = o.body ? this.vm.bodies : null, own = S ? S.own(o) : null, mine = new Set(own ? own.values() : []);
      if (own) for (const [i, q] of own) { q.id = id + '/' + i; this.ids.set(q.id, q); if (!all) q.net = 1; q.wh = whose(o); }
      for (const k of Object.keys(o.p)) if (!NOT.has(k)) p[k] = P(o.p[k]);
      const kids = [], fresh = c => (all ? c.id === null || c.id[0] === '~' : c.net === 2);
      for (const c of o.kids) if (!mine.has(c) && fresh(c)) { if (c.cls.name === 'PlayerGui' && all && all !== o) continue; kids.push(this.whole(c, all, more)); }
      if (own) {
        x.s = S.word(o, P);
        for (const i of S.paths) if (!own.has(i) && (!i.includes('/') || own.has(i.slice(0, i.lastIndexOf('/'))))) more.push(['-', id + '/' + i]);
        const put = [];          // (what's been put in them last: a sword goes by the hand as that's held)
        for (const q of mine) {
          const v = {};
          for (const k of q.touched || []) if (k === 'Name') v.Name = q.name; else if (!NOT.has(k) && q.p[k] !== undefined && !q.is('Humanoid')) v[k] = P(q.p[k]);
          if (q.is('BasePart') && !q.char && q.p.CFrame) v.CFrame = P(q.p.CFrame);          // (come off: it's wherever it is)
          if (Object.keys(v).length) more.push(['s', q.id, v]);
          for (const [k, w] of q.at || []) more.push(['a', q.id, k, P(w)]);
          for (const t of q.tags || []) more.push(['t', q.id, t, true]);
          for (const c of q.kids) if (!mine.has(c) && fresh(c)) { const l = [], w = this.whole(c, all, l); put.push(['+', q.id, w], ...l); }
        }
        more.push(...put);
      }
      if (o.is('LuaSourceContainer') && !(o.cls.name === 'Script' && o.val('RunContext').name !== 'Client')) x.src = o.src;
      const w = this.local ? o.own : ownOf(o);
      if (w) x.own = w;
      if (this.local && o.from) x.from = o.from;
      if (o.body) x.b = 1;
      if (o.char) x.c = 1;
      if (o.std) x.t = o.std;
      if (o.scale) x.sc = o.scale;
      if (o.on) x.on = 1;
      if (o.nid !== undefined) x.n = o.nid;
      if (!all) o.net = 1;
      o.wh = whose(o);
      return [id, o.cls.name, o.name, p, o.at && o.at.size ? [...o.at].map(([k, v]) => [k, P(v)]) : 0, o.tags && o.tags.size ? [...o.tags] : 0, kids, x];
    }
    /** what's happened since the last time, sent */
    flush() {
      const ops = this.ops;
      if (!ops.length) return;
      this.ops = []; this.chg = new Map();
      const P = v => this.X.pack(v, this.ref), out = [];
      for (const e of ops) {
        const o = e.o, more = [];
        let m = null;
        switch (e.k) {
          case '+': if (o.net === 2 && o.parent) m = ['+', o.parent.id, this.whole(o, false, more)]; break;
          case '-': m = ['-', e.id]; break;
          case 'p': if (o.net === 1 && o.parent) m = ['p', o.id, this.idOf(o.parent)]; break;
          case 's': if (o.net === 1) { const v = {}; let any = false; for (const k of e.n) if (k === 'Name' || o.p[k] !== undefined) { v[k] = k === 'Name' ? o.name : P(o.p[k]); any = true; } if (any) m = ['s', o.id, v]; } break;
          case 'a': if (o.net === 1) m = ['a', o.id, e.n, P(o.at ? o.at.get(e.n) : undefined)]; break;
          case 't': if (o.net === 1) m = ['t', o.id, e.n, e.on]; break;
          case 'x': if (o.net === 1) m = ['x', o.id, e.n, e.v]; break;
          case 'c': if (o.net === 1 && e.src.net === 1) m = ['c', e.src.id, o.parent.id, e.n0, e.c]; break;
          default: m = e.m;          // (an event, a question, an answer: made when they were sent)
        }
        if (m) for (const w of [m, ...more]) out.push([e.to !== undefined ? e.to : o ? whose(o) : null, w]);
      }
      if (!out.length) return;
      const all = out.every(x => !x[0]) ? out.map(x => x[1]) : null;
      for (const p of this.players) { const l = all || out.filter(x => !x[0] || x[0] === p).map(x => x[1]); if (l.length) this.send(p, l); }
    }
    /** player p's game is here, with the map as it was made: told all that's changed since. seer: someone who only watches (it's sent to them; no
        Player, nothing of anybody's own) */
    join(p, seer) {
      this.flush();
      const l = [], P = v => this.X.pack(v, this.ref), isNew = o => o.id !== null && o.id[0] === '~', mine = o => { const w = whose(o); return !w || w === p; };
      for (const i of this.gone) l.push(['-', i]);
      this.vm.game.each(o => { if (o.net && isNew(o) && o.parent && !isNew(o.parent) && mine(o)) { const more = []; l.push(['+', o.parent.id, this.whole(o, p || true, more)], ...more); } });
      for (const o of this.moved) if (o.net === 1 && o.parent && !isNew(o) && mine(o)) l.push(['p', o.id, o.parent.id]);
      for (const [o, w] of this.was) {
        if (o.net !== 1 || isNew(o) || !mine(o)) continue;
        if (w.s.size) { const v = {}; for (const k of w.s) if (k === 'Name' || o.p[k] !== undefined) v[k] = k === 'Name' ? o.name : P(o.p[k]); l.push(['s', o.id, v]); }
        for (const k of w.a) l.push(['a', o.id, k, P(o.at ? o.at.get(k) : undefined)]);
        for (const [t, on] of w.t) l.push(['t', o.id, t, on]);
      }
      this.vm.game.each(o => { if (o.net === 1 && o.on && !isNew(o)) l.push(['x', o.id, 'Play', []]); });
      if (p) l.push(['me', p.id]);
      l.push(['go', this.vm.host.now ? this.vm.host.now() : Date.now()]);
      this.players.push(p || seer);
      this.send(p || seer, l);
    }
    leave(p) { const i = this.players.indexOf(p); if (i >= 0) this.players.splice(i, 1); }
    /** a copy of src put in into, told by its number only: the player's game copies its own */
    copy(src, into) {
      const c = src.clone();
      if (!c) return null;
      const n0 = this.n + 1;
      let n = 0;
      c.each(q => { q.id = '~' + (++this.n).toString(36); this.ids.set(q.id, q); n++; });
      c.each(q => { q.net = 1; q.wh = null; });
      c.move(into);
      // (its own move's 'p' isn't needed)
      if (this.ops.length && this.ops[this.ops.length - 1].o === c) this.ops.pop();
      this.moved.delete(c);
      c.wh = whose(c);
      this.push({ k: 'c', o: c, src, n0, c: n });
      return c;
    }

    // ---- what the scripts' own methods use (rbx_lib.js): vm.net
    event(e) { this.chg = new Map(); this.push(e); this.hurry = true; }          // (what was changed before it is sent before it)
    args(a) { return a.map(v => this.X.pack(v, this.ref)); }
    down(p, o, a) { if (shared(o)) this.event({ k: 'e', to: p, m: ['e', this.idOf(o), this.args(a)] }); }
    act(o, name, a) { if (name !== 'Boom' && o.net === 1) this.push({ k: 'x', o, n: name, v: a }); }
    *ask(p, o, a) { return yield* wait(this, n => this.event({ k: 'f', to: p, m: ['f', this.idOf(o), n, this.args(a)] })); }
    /** a message of player p's: ['e', id, values], ['f', id, number, values], ['r', number, ok, values] */
    got(p, m) {
      if (!Array.isArray(m)) return;
      const A = l => (Array.isArray(l) ? l.slice(0, 64).map(v => this.X.open(v, i => { const o = this.get(i); return o && shared(o) ? o : undefined; })) : []);
      if (m[0] === 'r') { answered(this, m[1], m[2] === true, A(m[3])); return; }
      const o = this.get(m[1]);
      if (!o || !shared(o) || (m[0] === 'f' && !Number.isInteger(m[2]))) return;
      if (m[0] === 'h') { if (HAND_END.has(m[2]) || near(p, o)) hand(this.vm, o, m[2], p); return; }
      if (m[0] === 'e' && o.is('BaseRemoteEvent')) heard(o, 'OnServerEvent', [p, ...A(m[2])]);
      else if (m[0] === 'f' && o.cls.name === 'RemoteFunction') reply(this.vm, o, 'OnServerInvoke', [p, ...A(m[3])], (ok, v) => this.event({ k: 'r', to: p, m: ['r', m[2], ok, this.args(v)] }));
    }
  }

  // ================================================================ a player's side
  class Client {
    /** send(message); local as the server's. on: { me(player), go(time), char(player, model), slide(part, its CFrame), health(humanoid, v), do(list),
        body(model, list), own(on), time(ms) }
        the page's (rbx_game.js) */
    constructor(vm, send, local, on) {
      this.vm = vm; this.send = send; this.X = local ? LOCAL : WIRE; this.on = on || {}; this.ids = new Map(); this.asked = 0; this.pend = new Map(); this.late = [];
      this.get = i => this.ids.get(i); this.ref = o => o.id;
      vm.net = this;
      vm.game.each(o => { if (o.id !== null) this.ids.set(o.id, o); });
      const gone = vm.gone;
      vm.gone = o => { if (o.id !== null && this.ids.get(o.id) === o) this.ids.delete(o.id); gone.call(vm, o); };
      this.there = false;          // (the whole map's here: from then on, who comes and goes is told)
    }
    /** a value: an object not here yet is looked for again once the whole list's been read */
    val(o, k, w) {
      const v = this.X.open(w, i => { const q = this.get(i); if (!q) this.late.push([o, k, i]); return q; });
      return v;
    }
    make(d) {
      const [id, c, name, p, at, tags, kids, x] = d, C = CLS.get(c), o = x.s ? this.vm.bodies.make(this.vm, id, name, x.s, v => this.X.open(v, this.get)) : new Inst(this.vm, C);
      o.id = id; o.name = name; this.ids.set(id, o);
      if (x.s) o.each(q => this.ids.set(q.id, q));
      for (const k of Object.keys(p)) { const v = this.val(o, k, p[k]); o.p[k] = v === undefined ? null : v; }
      if (at) o.at = new Map(at.map(([k, v]) => [k, this.X.open(v, this.get)]));
      if (tags) o.tags = new Set(tags);
      if (x.src !== undefined) o.src = x.src;
      if (x.own) o.own = x.own;
      if (x.from) o.from = x.from;
      if (x.sc) o.scale = x.sc;
      if (x.b) o.body = true;
      if (x.t) o.std = x.t;
      if (x.n !== undefined) o.nid = x.n;
      for (const k of kids) { const q = this.make(k); q.parent = o; o.kids.push(q); if (k[7].c) q.char = o; }
      if (x.on) this.vm.defer(() => { if (!o.dead) this.doing(o, 'Play', []); });
      return o;
    }
    /** property k of o is v now, the server says: kept as it is, no more made of it here than telling whoever asked */
    set(o, k, v) {
      if (k === 'Name') { o.set('Name', v); return; }
      const m = o.cls.m[k];
      if (!m) return;
      if (k === 'CFrame' && o.is('BasePart')) { if (this.on.slide && this.on.slide(o, v)) return; B.place(o, v === undefined ? T.CF0 : v); return; }
      if (k === 'Health') { if (this.on.health) this.on.health(o, v); B.hurt(o, v); return; }
      if (k === 'Character' && o.cls.name === 'Player') {
        const was = o.val(k);
        if (was === v) return;
        if (was) o.fire('CharacterRemoving', was);
        o.p[k] = v || null; o.changed(k);
        if (v) { if (this.on.char) this.on.char(o, v); o.fire('CharacterAdded', v); o.fire('CharacterAppearanceLoaded', v); }
        return;
      }
      if ((k === 'Enabled' && o.is('BaseScript')) || k === 'AssemblyLinearVelocity' || k === 'AssemblyAngularVelocity') { o.set(k, v); return; }          // (a push: the parts fall in the player's own game)
      const w = v === undefined ? null : v;
      if (same(o.p[k] === undefined ? m.d : o.p[k], w)) return;
      o.p[k] = w;
      o.changed(k);
    }
    doing(o, name, a) { const m = o.cls.m[name]; if (o.is('Sound') && m && m.k === 'm') L.one(m.f.n(o)); else if (this.vm.host.act) this.vm.host.act(o, name, a); }
    got(l) {
      const vm = this.vm, A = v => (Array.isArray(v) ? v.map(x => this.X.open(x, this.get)) : []);
      for (const m of l) {
        try {
          const o = m[0] === 'r' || m[0] === 'go' || m[0] === 'do' || m[0] === 'own' || m[0] === 'z' ? null : this.get(m[1]);
          switch (m[0]) {
            case '+': { if (!o) break; const old = this.get(m[2][0]); if (old && !old.dead) old.destroy(); const q = this.make(m[2]); q.move(o); if (this.there && q.cls.name === 'Player') vm.service('Players').fire('PlayerAdded', q); break; }
            case '-': if (o && !o.dead) { if (o.cls.name === 'Player') vm.service('Players').fire('PlayerRemoving', o); o.each(q => { if (q.id !== null) this.ids.delete(q.id); }); o.destroy(); } break;
            case 'p': { const p = this.get(m[2]); if (o && p && !o.dead && !p.dead) o.move(p); break; }
            case 's': if (o) for (const k of Object.keys(m[2])) this.set(o, k, k === 'Name' ? m[2][k] : this.val(o, k, m[2][k])); break;
            case 'a': if (o) o.setAttr(m[2], this.X.open(m[3], this.get)); break;
            case 't': if (o) o.tag(m[2], m[3]); break;
            case 'x': if (o) this.doing(o, m[2], m[3]); break;
            case 'c': { const p = this.get(m[2]), q = o && p && o.clone(); if (!q) break; let n = m[3]; q.each(i => { i.id = '~' + (n++).toString(36); this.ids.set(i.id, i); }); q.move(p); break; }
            case 'e': if (o) heard(o, 'OnClientEvent', A(m[2])); break;
            case 'f': if (o) reply(vm, o, 'OnClientInvoke', A(m[3]), (ok, v) => this.send(['r', m[2], ok, this.args(v)])); break;
            case 'r': answered(this, m[1], m[2] === true, A(m[3])); break;
            case 'me': vm.me = o; if (this.on.me) this.on.me(o); break;
            case 'go': this.there = true; if (this.on.go) this.on.go(m[1]); break;
            case 'do': if (this.on.do) this.on.do(m.slice(1)); break;
            case 'b': if (o && !o.dead && this.on.body) this.on.body(o, m.slice(2)); break;
            case 'own': if (this.on.own) this.on.own(!!m[1]); break;
            case 'z': if (this.on.time) this.on.time(+m[1] || 0); break;
          }
        } catch (e) { if (typeof console !== 'undefined') console.warn('scripts: a change the server sent:', m[0], e); }
      }
      if (this.late.length) { const l2 = this.late; this.late = []; for (const [o, k, i] of l2) { const v = this.get(i); if (v && !o.dead) this.set(o, k, v); } }
    }
    args(a) { return a.map(v => this.X.pack(v, this.ref)); }
    up(o, a) { if (o.id !== null) this.send(['e', o.id, this.args(a)]); }
    *ask(p, o, a) { return yield* wait(this, n => this.send(['f', o.id, n, this.args(a)])); }
  }

  // ================================================================ the players, as the server's scripts have them
  /** a player's here: { name, id (UserId), dn (DisplayName) } */
  function addPlayer(vm, o) {
    const p = vm.make('Player');
    p.name = L.enc(o.name); p.p.UserId = o.id; p.p.DisplayName = L.enc(o.dn || o.name);
    for (const c of ['PlayerGui', 'Backpack']) { const k = vm.make(c); k.parent = p; p.kids.push(k); }
    p.move(vm.service('Players'));
    if (o.team) p.set('Team', team(vm, o.team));
    vm.service('Players').fire('PlayerAdded', p);
    return p;
  }
  /** a match's side ('blue', 'red', 'green': core.js TEAM_SIDES) as a Team in the Teams, made the first time */
  function team(vm, k) {
    const n = k[0].toUpperCase() + k.slice(1), S = vm.service('Teams');
    let t = S.kids.find(x => x.cls.name === 'Team' && x.name === n);
    if (!t) { t = vm.make('Team'); t.name = n; t.p.TeamColor = T.bc('Bright ' + k); t.p.AutoAssignable = false; t.move(S); }
    return t;
  }
  function dropPlayer(vm, p) { vm.service('Players').fire('PlayerRemoving', p); dropChar(vm, p); if (vm.net) vm.net.leave(p); vm.defer(() => { if (!p.dead) p.destroy(); }); }
  function dropChar(vm, p) { const c = p.val('Character'); if (!c) return; p.fire('CharacterRemoving', c); p.p.Character = null; p.changed('Character'); vm.defer(() => { if (!c.dead) c.destroy(); }); }
  /** player p has a new body, m (rbx_map.js character): what's in StarterCharacterScripts goes in it, the StarterGui's and the StarterPack's
      things are the player's again */
  function newChar(vm, p, m) {
    dropChar(vm, p);
    const sp = vm.service('StarterPlayer'), set = sp.kids.find(k => k.cls.name === 'StarterCharacterScripts'), gui = p.kids.find(k => k.cls.name === 'PlayerGui'), bag = p.kids.find(k => k.cls.name === 'Backpack'), net = vm.net;
    const copy = (o, into) => { if (net && net.copy) net.copy(o, into); else { const c = o.clone(); if (c) c.move(into); } };
    for (const k of set ? set.kids : []) { const c = k.clone(); if (c) { c.parent = m; m.kids.push(c); } }
    // (a GUI that isn't ResetOnSpawn: given once)
    if (gui) {
      const first = !p.had; p.had = true;
      const keep = o => o.is('LayerCollector') && !o.val('ResetOnSpawn');
      for (const g of gui.kids.slice()) if (g.starter && !keep(g)) g.destroy();
      for (const o of vm.service('StarterGui').kids) if (first || !keep(o)) { const n = gui.kids.length; copy(o, gui); if (gui.kids.length > n) gui.kids[n].starter = true; }
    }
    if (bag) { for (const k of bag.kids.slice()) k.destroy(); for (const o of vm.service('StarterPack').kids) copy(o, bag); }
    p.p.Character = m;
    m.move(vm.workspace);
    p.changed('Character');
    p.fire('CharacterAdded', m); p.fire('CharacterAppearanceLoaded', m);
  }

  return { Server, Client, pack, open, pass, take, shared, whose, team, addPlayer, dropPlayer, newChar, dropChar, heard, hand };
})(typeof Luau !== 'undefined' ? Luau : require('./luau.js'), typeof RbxT !== 'undefined' ? RbxT : require('./rbx_types.js'), typeof Rbx !== 'undefined' ? Rbx : require('./rbx.js'), typeof RbxLib !== 'undefined' ? RbxLib : require('./rbx_lib.js'));
if (typeof module !== 'undefined') module.exports = RbxNet;
