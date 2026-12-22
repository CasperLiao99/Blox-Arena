/* =====================================================================
   luau.js — Lua as Roblox Studio's scripts have it (their ask, 2026-12-22:
   "add LocalScript and Script and ModuleScript ... script use Lua the same
   as roblox studio"): Luau, read (lex, parse), turned into JavaScript
   (compile) and run, with its libraries (string, table, math, coroutine,
   bit32, utf8, os, buffer). Roblox's own part of it (game, Instance.new,
   Vector3, task...) is rbx.js's. No page in here: the server runs it too.
     How a script's run: each Lua function is a generator, so any of them can
   wait (task.wait, event:Wait()) however deep it is; one that calls nothing
   is a plain function, as fast as the browser's own. A script can only reach
   what it's given: nothing of the page's.
     Values: nil is undefined; a number, a boolean, themselves; a string is
   its bytes (UTF-8), one character each, as Lua counts them (enc, dec at the
   edges); a table a LuaTable; a function an LFn. What a call gives back:
   undefined (nothing), one value, or a JavaScript array of them.
   ===================================================================== */
'use strict';

const Luau = (() => {
  // ---------------------------------------------------------------- strings: bytes inside, text outside
  const NOT_ASCII = /[^\x00-\x7f]/;
  /** text as Lua's bytes */
  function enc(s) {
    if (!NOT_ASCII.test(s)) return s;
    let o = '';
    for (const ch of s) {
      const c = ch.codePointAt(0);          // (half a character, "\u{D800}": its three bytes, as Luau has it)
      if (c < 0x80) o += ch;
      else if (c < 0x800) o += String.fromCharCode(0xc0 | c >> 6, 0x80 | c & 63);
      else if (c < 0x10000) o += String.fromCharCode(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
      else o += String.fromCharCode(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return o;
  }
  /** Lua's bytes as text (bytes that aren't UTF-8: the replacement mark) */
  function dec(b) {
    if (!NOT_ASCII.test(b)) return b;
    let o = '';
    for (let i = 0; i < b.length;) {
      const c = b.charCodeAt(i), n = c < 0x80 ? 1 : c >= 0xc2 && c < 0xe0 ? 2 : c >= 0xe0 && c < 0xf0 ? 3 : c >= 0xf0 && c < 0xf5 ? 4 : 0;
      if (n === 1) { o += b[i++]; continue; }
      let cp = n === 2 ? c & 31 : n === 3 ? c & 15 : c & 7, ok = n > 0 && i + n <= b.length;
      for (let j = 1; ok && j < n; j++) { const d = b.charCodeAt(i + j); if ((d & 0xc0) !== 0x80) ok = false; else cp = cp << 6 | d & 63; }
      if (!ok || cp > 0x10ffff || (cp >= 0xd800 && cp < 0xe000)) { o += '\ufffd'; i++; continue; }
      o += String.fromCodePoint(cp); i += n;
    }
    return o;
  }

  // ---------------------------------------------------------------- errors
  /** an error in a script. value: what it threw (a string, or anything error() was given); lv: how many Lua functions up its
      place is told from (1: where it happened); tb: the functions it went through: [chunk, line, name] */
  class LuaError extends Error {
    constructor(value, lv) { super(typeof value === 'string' ? value : 'error'); this.value = value; this.lv = lv === undefined ? 1 : lv; this.tb = []; this.fatal = false; }
  }
  const fail = (msg, lv) => { throw new LuaError(msg, lv); };
  /** what one of the browser's own errors is to a script ('': a bug in here). (No pattern: with the stack full there's no room to read one) */
  function jsErr(e) {
    const m = e && typeof e.message === 'string' ? e.message : '';
    return m.indexOf('call stack') >= 0 || m.indexOf('recursion') >= 0 ? 'stack overflow' : m.indexOf('string length') >= 0 || m.indexOf('array length') >= 0 || m.indexOf('allocation') >= 0 ? 'not enough memory' : '';
  }
  /** a Lua function's catch: the error with this function's place on it. Not a script's own (a bug in here, the stack full): told as one */
  function tr(e, p, C, name) {
    if (!(e instanceof LuaError)) {
      const why = jsErr(e);
      if (!why && Luau.debug) console.error(e);
      e = new LuaError(why || 'internal error: ' + (e && e.message));
    }
    if (e.lv > 0 && --e.lv === 0 && typeof e.value === 'string') e.value = C.name + ':' + p + ': ' + e.value;
    if (e.tb.length < 40) e.tb.push([C, p, name]);
    return e;
  }

  // ---------------------------------------------------------------- values
  let addr = 0x1a2b3c0;
  const addrs = new WeakMap();
  const addrOf = o => { let a = addrs.get(o); if (!a) { a = '0x' + (addr += 0x40).toString(16).padStart(16, '0'); addrs.set(o, a); } return a; };

  /** a function: n, a plain one (args in, result out), or g, a generator (it may wait); the other null */
  class LFn { constructor(n, g, name) { this.n = n; this.g = g; this.name = name || ''; } }
  const nat = (name, f) => new LFn(f, null, name), natY = (name, g) => new LFn(null, g, name);

  class LuaTable {
    constructor() { this.a = []; this.h = null; this.mt = null; this.fz = false; this.ks = null; this.kp = 0; this.vs = null; }
    get(k) {
      if (typeof k === 'number') { const a = this.a; if (k > 0 && k <= a.length && k % 1 === 0) return a[k - 1]; }
      const h = this.h;
      return h === null ? undefined : h.get(typeof k === 'object' && k !== null && k.vkey !== undefined ? this.vk(k, false) : k);
    }
    /** a Vector3 as a key: two of the same are one key */
    vk(k, put) { const s = k.vkey(); if (put && !k.leq(k)) fail('table index is NaN'); if (!this.vs) this.vs = new Map(); let q = this.vs.get(s); if (!q && put) this.vs.set(s, q = k); return q || k; }
    set(k, v) {
      if (this.fz) fail('attempt to modify a readonly table');
      if (typeof k === 'number') {
        const a = this.a, n = a.length;
        if (k > 0 && k <= n && k % 1 === 0) {
          a[k - 1] = v;
          if (v === undefined && k === n) { let m = n - 1; while (m > 0 && a[m - 1] === undefined) m--; a.length = m; }
          return;
        }
        if (k === n + 1) {
          if (v === undefined) { if (this.h !== null) this.h.delete(k); return; }
          a.push(v);
          const h = this.h;
          if (h !== null && h.size) { h.delete(k); for (let i = k + 1, x; (x = h.get(i)) !== undefined; i++) { a.push(x); h.delete(i); } }
          return;
        }
        if (k !== k) fail('table index is NaN');
      } else if (k === undefined) fail('table index is nil');
      else if (typeof k === 'object' && k.vkey !== undefined) k = this.vk(k, v !== undefined);
      if (v === undefined) { if (this.h !== null) this.h.delete(k); return; }
      if (this.h === null) this.h = new Map();
      this.h.set(k, v);
    }
    len() { return this.a.length; }
    /** the key after k, and its value (Lua's next): the numbered ones first, the rest in the order they were put in */
    next(k) {
      const a = this.a;
      let i = 0;
      if (k !== undefined) i = typeof k === 'number' && k > 0 && k <= a.length && k % 1 === 0 ? k : -1;
      if (i >= 0) { for (; i < a.length; i++) if (a[i] !== undefined) return [i + 1, a[i]]; this.ks = this.h === null ? null : [...this.h.keys()]; this.kp = 0; }
      else {
        if (!this.ks) this.ks = this.h === null ? [] : [...this.h.keys()];
        if (typeof k === 'object' && k.vkey !== undefined) k = this.vk(k, false);
        if (this.ks[this.kp - 1] !== k) { this.kp = this.ks.indexOf(k) + 1; if (!this.kp) { this.ks = [...(this.h || []).keys()]; this.kp = this.ks.indexOf(k) + 1; if (!this.kp) fail('invalid key to \'next\''); } }
      }
      const ks = this.ks;
      if (ks) while (this.kp < ks.length) { const q = ks[this.kp++], v = this.h.get(q); if (v !== undefined) return [q, v]; }
      this.ks = null;
      return undefined;
    }
  }
  /** a table of an array of values, and pairs [key, value, key, value...] */
  function mkT(arr, kv) {
    const t = new LuaTable();
    if (arr) { let n = arr.length; while (n > 0 && arr[n - 1] === undefined) n--; if (n !== arr.length) arr.length = n; t.a = arr; }
    if (kv) for (let i = 0; i < kv.length; i += 2) t.set(kv[i], kv[i + 1]);
    return t;
  }

  const one = r => (r instanceof Array ? r[0] : r);
  const NONE = [];
  const all = r => (r === undefined ? NONE : r instanceof Array ? r : [r]);
  const N1 = [undefined];

  /** what type() says of it; typeof() (Roblox's) says a userdata's own name */
  function type(v) {
    switch (typeof v) {
      case 'undefined': return 'nil';
      case 'number': return 'number';
      case 'string': return 'string';
      case 'boolean': return 'boolean';
    }
    if (v instanceof LuaTable) return 'table';
    if (v instanceof LFn) return 'function';
    if (v instanceof Thread) return 'thread';
    if (v instanceof LBuf) return 'buffer';
    return v.vkey !== undefined ? 'vector' : 'userdata';
  }
  const typeOf = v => { const t = type(v); return t === 'userdata' || t === 'vector' ? v.rtype || 'userdata' : t; };

  // ---------------------------------------------------------------- numbers as text
  function num2str(n) {
    if (n !== n) return 'nan';
    if (n === Infinity) return 'inf';
    if (n === -Infinity) return '-inf';
    if (n === 0) return Object.is(n, -0) ? '-0' : '0';
    const s = String(n), e = s.indexOf('e');
    if (e < 0) return s;
    let x = s.slice(e + 1), sg = '+';
    if (x[0] === '-' || x[0] === '+') { sg = x[0]; x = x.slice(1); }
    return s.slice(0, e) + 'e' + sg + (x.length < 2 ? '0' + x : x);
  }
  function str2num(s) {
    s = s.trim();
    if (!s) return undefined;
    let m;
    if ((m = /^([+-]?)0[xX]([0-9a-fA-F_]+)$/.exec(s))) { const n = parseInt(m[2].replace(/_/g, ''), 16); return m[1] === '-' ? -n : n; }
    if ((m = /^([+-]?)0[bB]([01_]+)$/.exec(s))) { const n = parseInt(m[2].replace(/_/g, ''), 2); return m[1] === '-' ? -n : n; }
    if (/^[+-]?(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?$/.test(s)) return Number(s.replace(/_/g, ''));
    if (/^[+-]?inf(inity)?$/i.test(s)) return s[0] === '-' ? -Infinity : Infinity;
    if (/^[+-]?nan$/i.test(s)) return NaN;
    return undefined;
  }

  // ---------------------------------------------------------------- what an operator does
  const V = { n: 20000, t0: 0, max: 5000, p: 0, C: null, th: null, s: 0, eb: null };          // the machine's state: steps left before the clock's looked at; when this run began and how long it may last (ms); the place of the last print; the thread running; how many calls that can't wait it's in; where the error came from that an xpcall's function is being given
  const clock = typeof performance !== 'undefined' && performance.now ? () => performance.now() : () => Date.now();
  /** called now and then by loops and functions: a script that never waits is stopped, as Roblox's is */
  function tick() {
    V.n = 20000;
    if (clock() - V.t0 > V.max) { const e = new LuaError('Script timeout: exhausted allowed execution time'); e.fatal = true; throw e; }
  }
  const mtOf = v => (v instanceof LuaTable ? v.mt : v !== null && typeof v === 'object' && v.mt instanceof LuaTable ? v.mt : null);
  const meta = (v, k) => { const m = mtOf(v); return m === null ? undefined : m.get(k); };
  /** a function's own call from in here (a metamethod, table.sort's): it can't wait */
  function callSync(f, ...args) {
    f = fn(f);
    V.s++;
    try {
      if (f.n !== null) return f.n(...args);
      const r = f.g(...args).next();
      if (!r.done) fail('attempt to yield across metamethod/C-call boundary');
      return r.value;
    } finally { V.s--; }
  }
  /** v, to be called: a function, or a table with a __call */
  function fn(v) {
    if (v instanceof LFn) return v;
    const c = meta(v, '__call');
    if (c !== undefined) { const f = fn(c); return f.n !== null ? new LFn((...a) => f.n(v, ...a), null, f.name) : new LFn(null, (...a) => f.g(v, ...a), f.name); }
    return fail(`attempt to call a ${typeOf(v)} value`);
  }
  function idx(o, k) {
    if (o instanceof LuaTable) {
      const v = o.get(k);
      if (v !== undefined || o.mt === null) return v;
      return idxM(o, k, 0);
    }
    return idxO(o, k);
  }
  function idxM(o, k, d) {
    const h = o.mt.get('__index');
    if (h === undefined) return undefined;
    if (h instanceof LFn) return one(callSync(h, o, k));
    if (d > 100) fail('\'__index\' chain too long; possible loop');
    if (h instanceof LuaTable) { const v = h.get(k); return v !== undefined || h.mt === null ? v : idxM(h, k, d + 1); }
    return idxO(h, k);
  }
  const say = k => (typeof k === 'string' ? `'${k}'` : typeof k === 'number' ? num2str(k) : typeOf(k));
  function idxO(o, k) {
    if (typeof o === 'string') { const f = Str.get(k); if (f !== undefined || typeof k !== 'string') return f; return fail(`attempt to index string with '${k}'`); }
    if (o !== undefined && o !== null && typeof o === 'object') {
      if (typeof o.lget === 'function') return o.lget(k);          // (Roblox's own: rbx.js)
      if (o.mt instanceof LuaTable) return idxM(o, k, 0);
    }
    return fail(`attempt to index ${typeOf(o)} with ${say(k)}`);
  }
  function set(o, k, v) {
    if (o instanceof LuaTable) {
      if (o.mt === null) { o.set(k, v); return; }
      const h = o.mt.get('__newindex');
      if (h === undefined || o.get(k) !== undefined) { o.set(k, v); return; }
      if (h instanceof LFn) callSync(h, o, k, v); else set(h, k, v);
      return;
    }
    if (o !== undefined && o !== null && typeof o === 'object') {
      if (typeof o.lset === 'function') { o.lset(k, v); return; }
      if (o.mt instanceof LuaTable) { const h = o.mt.get('__newindex'); if (h instanceof LFn) { callSync(h, o, k, v); return; } if (h !== undefined) { set(h, k, v); return; } }
    }
    fail(`attempt to index ${typeOf(o)} with ${say(k)}`);
  }
  /** o:name: the function to call with o */
  function meth(o, k) {
    if (o instanceof LuaTable) {
      let v = o.get(k);
      if (v === undefined && o.mt !== null) v = idxM(o, k, 0);
      if (v instanceof LFn) return v;
      if (v === undefined) fail(`attempt to call missing method '${k}' of table`);
      return fn(v);
    }
    if (typeof o === 'string') { const f = Str.get(k); return f instanceof LFn ? f : fail(`attempt to call missing method '${k}' of string`); }
    if (o !== undefined && o !== null && typeof o === 'object' && typeof o.lmeth === 'function') return o.lmeth(k);
    if (o === undefined) fail(`attempt to index nil with '${k}'`);
    const v = idxO(o, k);
    return v === undefined ? fail(`attempt to call missing method '${k}' of ${typeOf(o)}`) : fn(v);
  }

  const OPN = { add: '+', sub: '-', mul: '*', div: '/', mod: '%', pow: '^', idiv: '//' };
  const OPF = { add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, mod: (a, b) => a - Math.floor(a / b) * b, pow: (a, b) => Math.pow(a, b), idiv: (a, b) => Math.floor(a / b) };
  /** arithmetic on something that isn't two numbers: numbers written as strings, a metamethod, a Vector3's own */
  function arith(op, a, b) {
    const x = typeof a === 'string' ? str2num(a) : a, y = typeof b === 'string' ? str2num(b) : b;
    if (typeof x === 'number' && typeof y === 'number') return OPF[op](x, y);
    if (a !== undefined && a !== null && typeof a === 'object' && a.lop) { const r = a.lop(op, a, y); if (r !== undefined) return r; }
    if (b !== undefined && b !== null && typeof b === 'object' && b.lop) { const r = b.lop(op, x, b); if (r !== undefined) return r; }
    let h = meta(a, '__' + op);
    if (h === undefined) h = meta(b, '__' + op);
    if (h !== undefined) return one(callSync(h, a, b));
    const ta = typeOf(a), tb = typeOf(b);
    return fail(ta === tb ? `attempt to perform arithmetic (${op}) on ${ta}` : `attempt to perform arithmetic (${op}) on ${ta} and ${tb}`);
  }
  const add = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a + b : arith('add', a, b));
  const sub = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : arith('sub', a, b));
  const mul = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a * b : arith('mul', a, b));
  const div = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a / b : arith('div', a, b));
  const mod = (a, b) => {
    if (typeof a !== 'number' || typeof b !== 'number') return arith('mod', a, b);
    if (b === Infinity) return a >= 0 ? a : a === -Infinity ? NaN : b;
    if (b === -Infinity) return a <= 0 ? a : b;
    const r = a % b;
    return r !== 0 && (r < 0) !== (b < 0) ? r + b : r;
  };
  OPF.mod = mod;
  const pow = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.pow(a, b) : arith('pow', a, b));
  const idiv = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.floor(a / b) : arith('idiv', a, b));
  function neg(a) {
    if (typeof a === 'number') return -a;
    if (typeof a === 'string') { const n = str2num(a); if (n !== undefined) return -n; }
    if (a !== undefined && a !== null && typeof a === 'object' && a.lop) { const r = a.lop('unm', a); if (r !== undefined) return r; }
    const h = meta(a, '__unm');
    if (h !== undefined) return one(callSync(h, a));
    return fail(`attempt to perform arithmetic (unm) on ${typeOf(a)}`);
  }
  function len(a) {
    if (typeof a === 'string') return a.length;
    const h = meta(a, '__len');
    if (h !== undefined) { const r = one(callSync(h, a)); if (typeof r !== 'number') fail('\'__len\' must return a number'); return r; }
    if (a instanceof LuaTable) return a.a.length;
    return fail(`attempt to get length of a ${typeOf(a)} value`);
  }
  function eq(a, b) {
    if (a === b) { if (typeof a !== 'object' || a === null) return true; if (a.vkey !== undefined) return a.leq(b); const h = meta(a, '__eq'); return h === undefined ? true : truthy(one(callSync(h, a, b))); }          // (Luau's: a table with one is asked even about itself)
    if (a === undefined || b === undefined || typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
    if (typeof a.leq === 'function') return a.leq(b);
    if (a instanceof LuaTable !== b instanceof LuaTable) return false;
    const h = both(a, b, '__eq');
    return h === undefined ? false : truthy(one(callSync(h, a, b)));
  }
  /** the metamethod two values share: both must have the same one */
  const both = (a, b, k) => { const h = meta(a, k); return h !== undefined && h === meta(b, k) ? h : undefined; };
  function cmp(k, a, b) {
    if (typeof a === 'number' && typeof b === 'number') return k === '__lt' ? a < b : a <= b;
    if (typeof a === 'string' && typeof b === 'string') return k === '__lt' ? a < b : a <= b;
    if (type(a) === type(b)) {
      let h = both(a, b, k);
      if (h !== undefined) return truthy(one(callSync(h, a, b)));
      if (k === '__le' && (h = both(a, b, '__lt')) !== undefined) return !truthy(one(callSync(h, b, a)));          // (no __le: not b < a)
    }
    const ta = typeOf(a), tb = typeOf(b);
    return fail(ta === tb ? `attempt to compare two ${ta} values` : `attempt to compare ${ta} ${k === '__lt' ? '<' : '<='} ${tb}`);
  }
  const lt = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a < b : cmp('__lt', a, b));
  const le = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a <= b : cmp('__le', a, b));
  function concat(a, b) {
    const ta = typeof a, tb = typeof b;
    if ((ta === 'string' || ta === 'number') && (tb === 'string' || tb === 'number')) return (ta === 'number' ? num2str(a) : a) + (tb === 'number' ? num2str(b) : b);
    const h = meta(a, '__concat') || meta(b, '__concat');
    if (h !== undefined) return one(callSync(h, a, b));
    return fail(`attempt to concatenate ${typeOf(a)} with ${typeOf(b)}`);
  }
  const truthy = v => v !== undefined && v !== false;
  /** a value as tostring() says it (bytes) */
  function tostr(v) {
    switch (typeof v) {
      case 'string': return v;
      case 'number': return num2str(v);
      case 'undefined': return 'nil';
      case 'boolean': return v ? 'true' : 'false';
    }
    const h = meta(v, '__tostring');
    if (h !== undefined) { const r = one(callSync(h, v)); if (typeof r !== 'string') fail('\'__tostring\' must return a string'); return r; }
    if (typeof v.lstr === 'function') return v.lstr();
    return (v instanceof LuaTable ? 'table: ' : v instanceof LFn ? (v.g === null && !v.lua ? 'function: builtin: ' : 'function: ') : v instanceof Thread ? 'thread: ' : v instanceof LBuf ? 'buffer: ' : 'userdata: ') + addrOf(v);
  }
  /** `a {b}`: an interpolated string's pieces */
  const interp = parts => { let s = ''; for (const p of parts) s += tostr(p); return s; };
  function forNum(v, what) { if (typeof v === 'number') return v; const n = typeof v === 'string' ? str2num(v) : undefined; return n !== undefined ? n : fail(`invalid 'for' ${what} (number expected, got ${typeOf(v)})`); }

  /** a for ... in: over a table (pairs, ipairs or the table itself) stepped here, over anything else by calling its iterator */
  class Iter {
    constructor(kind, t) { this.kind = kind; this.t = t; this.i = 0; this.it = null; this.k = undefined; this.v = undefined; this.f = null; this.s = undefined; this.c = undefined; }
    step() {
      const t = this.t, a = t.a;
      if (this.kind === 2) { const v = this.i < a.length ? a[this.i] : t.get(this.i + 1); if (v === undefined) return false; this.k = ++this.i; this.v = v; return true; }
      if (this.it === null) {
        while (this.i < a.length) { const v = a[this.i++]; if (v !== undefined) { this.k = this.i; this.v = v; return true; } }
        if (t.h === null) return false;
        this.it = t.h.entries();
      }
      const n = this.it.next();
      if (n.done) return false;
      this.k = n.value[0]; this.v = n.value[1];
      return true;
    }
  }
  function iter(r) {
    let f = r[0], s = r[1], c = r[2];
    if (f === NEXT && s instanceof LuaTable && c === undefined) return new Iter(1, s);
    if (f === INEXT && s instanceof LuaTable && c === 0 && s.mt === null) return new Iter(2, s);
    if (!(f instanceof LFn)) {
      const h = meta(f, '__iter');
      if (h !== undefined) { r = all(callSync(h, f)); f = r[0]; s = r[1]; c = r[2]; if (f === NEXT && s instanceof LuaTable && c === undefined) return new Iter(1, s); }
      else if (f instanceof LuaTable && meta(f, '__call') === undefined) return new Iter(1, f);
      else if (f === undefined || meta(f, '__call') === undefined) fail(`attempt to iterate over a ${typeOf(f)} value`);
    }
    const q = new Iter(0, null);
    q.f = fn(f); q.s = s; q.c = c;
    return q;
  }

  // ---------------------------------------------------------------- threads
  class Thread {
    constructor(f, C) { this.f = f; this.gen = null; this.st = 'suspended'; this.from = null; this.C = C || null; this.dead = false; this.err = null; this.fin = null; }
  }
  /** a thread run till it waits or ends: what it yielded or gave back (an array). Its error's thrown */
  function resume(th, args) {
    if (th.st !== 'suspended') fail(th.st === 'dead' ? 'cannot resume dead coroutine' : `cannot resume ${th.st === 'running' ? 'running' : 'non-suspended'} coroutine`, 0);
    const was = V.th, s0 = V.s;
    if (was) was.st = 'normal';
    th.from = was; th.st = 'running'; V.th = th; V.s = 0;
    try {
      let r;
      if (th.gen === null) {
        const f = th.f;
        if (f.n !== null) { r = f.n(...args); th.st = 'dead'; return all(r); }
        th.gen = f.g(...args);
        r = th.gen.next();
      } else r = th.gen.next(args);
      th.st = r.done ? 'dead' : 'suspended';
      if (r.done) th.gen = null;
      return all(r.value);
    } catch (e) { th.st = 'dead'; th.gen = null; th.err = e; throw e; } finally { V.th = was; V.s = s0; if (was) was.st = 'running'; }
  }
  /** coroutine.finally's functions of a thread that's over, the last given first, as one function that calls them; how: 'finished' and its
      results, 'error' and it, 'cancelled'. null: it has none */
  function fins(th, how, vals) {
    const F = th.fin;
    if (F === null) return null;
    th.fin = null;
    return natY('', function* () { while (F.length) { const f = fn(F.pop()); if (f.n !== null) f.n(how, ...vals); else yield* f.g(how, ...vals); } return undefined; });
  }
  function close(th) { if (th.gen !== null && th.st === 'suspended') { try { th.gen.return(); } catch (e) { /* its own finally's */ } } th.gen = null; th.st = 'dead'; }

  // ---------------------------------------------------------------- where it is: debug.traceback, debug.info
  const CHUNK = new Map();          // every script read, by its number: { deref() -> C }
  let chunks = 0;
  function named(C) {
    C.id = ++chunks;
    if (chunks % 200 === 0) for (const [k, r] of CHUNK) if (!r.deref()) CHUNK.delete(k);
    CHUNK.set(C.id, typeof WeakRef === 'function' ? new WeakRef(C) : { deref: () => C });
  }
  /** the functions in a script's JavaScript, in the order they begin: [{ a, b: from, to, n: name, l: its line, ps: [place, line, place, line...] }] */
  function mapOf(C) {
    if (C.map) return C.map;
    const s = C.js, R = [], st = [];
    let d = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c === 34) { for (i++; s.charCodeAt(i) !== 34 && i < s.length; i++) if (s.charCodeAt(i) === 92) i++; }
      else if (c === 123) d++;
      else if (c === 125) { d--; const f = st[st.length - 1]; if (f && f.d === d) { f.b = i; st.pop(); } }
      else if (c === 102 && /^function\*?\(/.test(s.substr(i, 10))) { const f = { a: i, b: s.length, d, n: '', l: 0, ps: [] }; R.push(f); st.push(f); i += 7; }
      else if (!st.length) continue;
      else if (c === 112 && s[i + 1] === '=' && !/[\w$]/.test(s[i - 1])) { const l = parseInt(s.substr(i + 2, 9), 10), f = st[st.length - 1]; if (l === l) { if (!f.l) f.l = l; f.ps.push(i, l); } }
      else if (c === 116 && s.startsWith('tr(e,p,C,"', i)) { let j = i + 10; while (s.charCodeAt(j) !== 34) j += s.charCodeAt(j) === 92 ? 2 : 1; st[st.length - 1].n = JSON.parse(s.slice(i + 9, j + 1)); i = j; }
    }
    return C.map = R;
  }
  /** the functions running now in this thread, the innermost first: [{ C, l: line, n: name }]; C null: one of Luau's own (pcall, xpcall) */
  function frames() {
    const was = Error.stackTraceLimit;
    Error.stackTraceLimit = 400;
    const s = String(new Error('where').stack), o = [];
    Error.stackTraceLimit = was;
    let eb = V.eb;
    for (const x of s.split('\n')) {
      const m = /luau:(\d+):\d+:(\d+)/.exec(x);
      if (m) {
        const r = CHUNK.get(+m[1]), C = r && r.deref(), at = +m[2] - 1;
        let f = null;
        if (C) for (const q of mapOf(C)) if (q.l && q.a <= at && at <= q.b) f = q;          // (the last that has it: the innermost)
        if (!f) continue;
        let l = f.l;
        for (let i = 0; i < f.ps.length && f.ps[i] <= at; i += 2) l = f.ps[i + 1];
        o.push({ C, l, n: f.n });
      } else if (/^\s*at resume \(|^resume@/.test(x)) break;          // (whoever resumed it: another thread)
      else if (/^\s*at (\w+\.)?xpcall( \[as \w+\])? \(|^xpcall@/.test(x)) { if (eb) { for (const [C, l, n] of eb) o.push({ C, l, n }); eb = null; } o.push({ C: null, l: -1, n: 'xpcall' }); }
      else if (/^\s*at (\w+\.)?pcall( \[as \w+\])? \(|^pcall@/.test(x)) o.push({ C: null, l: -1, n: 'pcall' });
    }
    if (!o.length && V.C) o.push({ C: V.C, l: V.p, n: '' });          // (a browser that tells it another way: only where it was called)
    return o;
  }
  const DBG = {
    /** traceback([thread], [message], [level]) */
    traceback: (...a) => {
      const th = a[0] instanceof Thread ? a.shift() : V.th, own = th === V.th, m = a[0] === undefined ? null : aS(a[0], 1, 'traceback'), l = aI(a[1], 2, 'traceback', own ? 1 : 0);
      if (l < 0) fail('invalid argument #2 to \'traceback\' (level can\'t be negative)');
      const F = own ? frames().slice(Math.max(0, l - 1)) : (th.err instanceof LuaError ? th.err.tb : []).map(([C, p, n]) => ({ C, l: p, n })).slice(l);
      return (m === null ? '' : m + '\n') + F.map(q => (q.C ? `${q.C.name}:${q.l}${q.n ? ' function ' + q.n : ''}\n` : '')).join('');
    },
    /** info([thread], function or level, what): what of 's' (its script) 'l' (line) 'n' (name) 'a' (how many it takes) 'f' (the function) */
    info: (...a) => {
      const other = a[0] instanceof Thread ? a.shift() : null, k = other ? 1 : 0, w = a[0];
      let q = null;
      if (typeof w === 'number') {
        if (w < 0) fail(`invalid argument #${k + 1} to 'info' (level can't be negative)`);
        if (other && other !== V.th) { const t = other.err instanceof LuaError ? other.err.tb[Math.trunc(w)] : null; q = t ? { C: t[0], l: t[1], n: t[2] } : null; }
        else q = Math.trunc(w) === 0 ? { C: null, l: -1, n: 'info', f: DBG.self } : frames()[Math.trunc(w) - 1] || null;
      } else if (w instanceof LFn && !other) q = { C: w.lua ? w.C : null, l: w.lua ? w.l : -1, n: w.name, f: w };
      else fail(`invalid argument #${k + 1} to 'info' (function or level expected)`);
      const f = aS(a[1], k + 2, 'info'), o = [], seen = new Set();
      if (!q) return undefined;
      for (const c of f) {
        if (seen.has(c)) fail(`invalid argument #${k + 2} to 'info' (duplicate option)`);
        seen.add(c);
        if (c === 's') o.push(q.C ? q.C.name : '[C]'); else if (c === 'l') o.push(q.l); else if (c === 'n') o.push(q.n || '');
        else if (c === 'f') o.push(q.f || fail('debug.info can\'t give the function that\'s running at a level here, only its script, line and name ("s", "l", "n")'));
        else if (c === 'a') o.push(q.f && q.f.lua ? q.f.np || 0 : 0, q.f && q.f.lua ? !!q.f.va : true);
        else fail(`invalid argument #${k + 2} to 'info' (invalid option)`);
      }
      return o;
    },
    profilebegin: () => undefined, profileend: () => undefined, setmemorycategory: () => '', resetmemorycategory: () => undefined, getmemorycategory: () => '', dumpcodesize: () => undefined
  };

  // ================================================================ reading it
  const KW = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
  /** a script that can't be read: where, and why */
  class SyntaxErr extends Error { constructor(msg, l, c, e) { super(msg); this.line = l; this.col = c; this.end = e || c + 1; } }
  const OPS = ['...', '..=', '//=', '::', '->', '==', '~=', '<=', '>=', '..', '//', '+=', '-=', '*=', '/=', '%=', '^='];

  const LOOKS = Object.assign(Object.create(null), { '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u2018': "'", '\u2019': "'", '\u2032': "'", '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2010': '-', '\u2011': '-', '\u00d7': '*', '\u00f7': '/', '\u2264': '<=', '\u2265': '>=', '\u2260': '~=', '\u3000': ' ', '\u300c': '"', '\u300d': '"', '\u3010': '[', '\u3011': ']', '\u3002': '.', '\u3001': ',' });
  for (const c of ' !"#%&\'()*+,-./:;<=>?@[]^_`{|}~') LOOKS[c] = LOOKS[c] || c;
  /** the script's words: [{ t: name, num, str, istr, op, kw or eof, v, l: line, c: column, e: the column after it }] */
  function lex(src) {
    let i = 0, l = 1, ls = 0;
    const n = src.length, bad = (m, li, co) => { throw new SyntaxErr(m, li || l, co === undefined ? i - ls : co); };
    if (src.startsWith('#!')) while (i < n && src[i] !== '\n') i++;
    /** a long bracket's level at i ([[: 0, [=[: 1), or -1 */
    const level = () => { let j = i + 1; while (src[j] === '=') j++; return src[j] === '[' ? j - i - 1 : -1; };
    const long = lv => {
      const l0 = l, c0 = i - ls;
      i += lv + 2;
      if (src[i] === '\r') i++;
      if (src[i] === '\n') { i++; l++; ls = i; }
      const end = ']' + '='.repeat(lv) + ']', e = src.indexOf(end, i);
      if (e < 0) bad('Unfinished long string', l0, c0);
      const s = src.slice(i, e);
      for (let j = i; j < e; j++) if (src[j] === '\n') { l++; ls = j + 1; }
      i = e + end.length;
      return s.replace(/\r\n/g, '\n');
    };
    /** an escape in a quoted string, i on its \ : bytes */
    const esc = () => {
      const ch = src[++i];
      i++;
      switch (ch) {
        case 'n': return '\n'; case 't': return '\t'; case 'r': return '\r'; case 'a': return '\x07'; case 'b': return '\b'; case 'f': return '\f'; case 'v': return '\v';
        case '\r': if (src[i] === '\n') i++; l++; ls = i; return '\n';
        case '\n': l++; ls = i; return '\n';
        case 'x': { const h = src.slice(i, i + 2); if (!/^[0-9a-fA-F]{2}$/.test(h)) bad('Invalid escape sequence in a string'); i += 2; return String.fromCharCode(parseInt(h, 16)); }
        case 'z': while (i < n && /\s/.test(src[i])) { if (src[i] === '\n') { l++; ls = i + 1; } i++; } return '';
        case 'u': { const m = /^\{([0-9a-fA-F]+)\}/.exec(src.slice(i, i + 12)); if (!m || parseInt(m[1], 16) > 0x10ffff) bad('Invalid escape sequence in a string'); i += m[0].length; return enc(String.fromCodePoint(parseInt(m[1], 16))); }
      }
      if (ch >= '0' && ch <= '9') { let d = ch; while (d.length < 3 && src[i] >= '0' && src[i] <= '9') d += src[i++]; if (+d > 255) bad('Invalid escape sequence in a string'); return String.fromCharCode(+d); }
      return enc(ch === undefined ? '' : ch);
    };
    /** words up to the end, or (inner) to the } an interpolated string's { ends with */
    const words = inner => {
      const out = [];
      let depth = 0;
      for (;;) {
        while (i < n) {
          const ch = src[i];
          if (ch === '\n') { i++; l++; ls = i; }
          else if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\ufeff' || ch === '\u00a0') i++;
          else if (ch === '-' && src[i + 1] === '-') {
            i += 2;
            const lv = src[i] === '[' ? level() : -1;
            if (lv >= 0) long(lv); else while (i < n && src[i] !== '\n') i++;
          } else break;
        }
        const l0 = l, c0 = i - ls, put = (t, v) => { out.push({ t, v, l: l0, c: c0, e: l === l0 ? i - ls : c0 + 1, l1: l }); };
        if (i >= n) { if (inner) bad('Malformed interpolated string; did you forget to add a \'`\'?'); put('eof', '<eof>'); return out; }
        const ch = src[i];
        if (/[A-Za-z_]/.test(ch)) {
          let j = i + 1;
          while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
          const w = src.slice(i, j);
          i = j;
          put(KW.has(w) ? 'kw' : 'name', w);
        } else if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
          let j = i;
          if (ch === '0' && /[xXbB]/.test(src[i + 1] || '')) { j += 2; while (j < n && /[0-9a-fA-F_]/.test(src[j])) j++; }
          else { while (j < n && /[0-9._]/.test(src[j])) { if (src[j] === '.' && src[j + 1] === '.') break; j++; } if (/[eE]/.test(src[j] || '')) { j++; if (/[+-]/.test(src[j] || '')) j++; while (j < n && /[0-9_]/.test(src[j])) j++; } }
          while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
          const w = src.slice(i, j), v = str2num(w);
          if (v === undefined) bad('Malformed number', l0, c0);
          i = j;
          put('num', v);
        } else if (ch === '"' || ch === '\'') {
          let s = '', a = ++i;
          for (;;) {
            if (i >= n || src[i] === '\n') bad('Malformed string; did you forget to finish it?', l0, c0);
            if (src[i] === ch) { s += enc(src.slice(a, i)); i++; break; }
            if (src[i] === '\\') { s += enc(src.slice(a, i)); s += esc(); a = i; } else i++;
          }
          put('str', s);
        } else if (ch === '`') {
          const parts = [];
          let s = '', a = ++i;
          for (;;) {
            if (i >= n || src[i] === '\n') bad('Malformed interpolated string; did you forget to add a \'`\'?', l0, c0);
            if (src[i] === '`') { s += enc(src.slice(a, i)); i++; break; }
            if (src[i] === '\\') { s += enc(src.slice(a, i)); if (src[i + 1] === '{' || src[i + 1] === '`') { s += src[i + 1]; i += 2; } else s += esc(); a = i; }
            else if (src[i] === '{') {
              if (src[i + 1] === '{') bad('Double braces are not permitted within interpolated strings; did you mean \'\\{\'?');
              s += enc(src.slice(a, i)); i++;
              parts.push(s); s = '';
              parts.push(words(true));
              a = i;
            } else i++;
          }
          parts.push(s);
          put('istr', parts);
        } else if (ch === '[' && level() >= 0) { const s = long(level()); put('str', enc(s)); }
        else {
          if (inner && ch === '}' && depth === 0) { put('eof', '}'); i++; return out; }
          if (ch === '{') depth++; else if (ch === '}') depth--;
          if (ch > '\x7f') { const cp = src.codePointAt(i); i += cp > 0xffff ? 2 : 1; put('uni', `Unicode character U+${cp.toString(16)}${LOOKS[ch] || LOOKS[ch.normalize('NFKC')] ? ` (did you mean '${LOOKS[ch] || LOOKS[ch.normalize('NFKC')]}'?)` : ''}`); continue; }
          const op = OPS.find(o => src.startsWith(o, i)) || ch;
          if (op.length === 1 && !'+-*/%^#<>=(){}[];:,.&|?@'.includes(op)) bad(op === '!' ? 'Unexpected \'!\'; did you mean \'not\' (or \'~=\')?' : `Unexpected ${JSON.stringify(op).replace(/^"|"$/g, '\'')}`);
          i += op.length;
          put('op', op);
        }
      }
    };
    return words(false);
  }

  const BIN = { or: [1, 1], and: [2, 2], '<': [3, 3], '>': [3, 3], '<=': [3, 3], '>=': [3, 3], '~=': [3, 3], '==': [3, 3], '..': [9, 8], '+': [10, 10], '-': [10, 10], '*': [11, 11], '/': [11, 11], '//': [11, 11], '%': [11, 11], '^': [14, 13] };
  const UNARY = 12;
  /** the words as a tree. globals: every name it reads or sets that isn't a local's, with where (the editor's warnings) */
  function parse(src, info) {
    let T = lex(src), p = 0, t = T[0];
    const stack = [];          // (the functions round it: has one ... ?)
    const adv = () => { const o = t; if (p < T.length - 1) p++; t = T[p]; return o; };
    const peek = () => T[Math.min(p + 1, T.length - 1)];
    const show = x => (x.t === 'eof' || x.t === 'uni' ? x.v : x.t === 'str' ? `"${dec(x.v).slice(0, 20)}"` : x.t === 'istr' ? 'interpolated string' : `'${x.v}'`);
    const bad = (m, at) => { at = at || t; throw new SyntaxErr(m, at.l, at.c, at.e); };
    const is = v => (t.t === 'op' || t.t === 'kw') && t.v === v;
    const take = v => { if (is(v)) { adv(); return true; } return false; };
    const need = (v, why) => { if (!is(v)) bad(`Expected '${v}'${why ? ' ' + why : ''}, got ${show(t)}`); return adv(); };
    const name = why => { if (t.t !== 'name') bad(`Expected identifier${why ? ' when parsing ' + why : ''}, got ${show(t)}`); return adv().v; };
    /** the end of a block that began at token o */
    const shut = (v, o) => { if (!is(v)) bad(`Expected '${v}' (to close '${o.v}' at line ${o.l}), got ${show(t)}`); return adv(); };

    // ---- types: read past (they say what a value should be, and do nothing when it runs)
    const typeList = end => { while (!is(end)) { if (take('...')) { ty(); } else { if (t.t === 'name' && peek().t === 'op' && peek().v === ':') { adv(); adv(); } ty(); if (take('...')) { /* a generic pack */ } } if (!take(',')) break; } need(end, 'when parsing type'); };
    const generics = () => { if (take('<')) { while (!is('>')) { name('type'); take('...'); if (take('=')) ty(); if (!take(',')) break; } need('>', 'when parsing type'); } };
    const ty = () => { take('|'); take('&'); tyOne(); for (;;) { if (is('?')) adv(); else if (take('|') || take('&')) tyOne(); else break; } };
    const tyOne = () => {
      if (is('nil') || is('true') || is('false')) { adv(); return; }
      if (t.t === 'str') { adv(); return; }
      if (is('<')) { generics(); need('(', 'when parsing function type'); typeList(')'); need('->', 'when parsing function type'); tyRet(); return; }
      if (take('(')) { typeList(')'); if (take('->')) tyRet(); return; }
      if (is('{')) {
        const o = adv();
        while (!is('}')) {
          if (t.t === 'name' && (t.v === 'read' || t.v === 'write') && (peek().t === 'name' || (peek().t === 'op' && peek().v === '['))) adv();
          if (is('[')) { adv(); ty(); need(']', 'when parsing type'); need(':', 'when parsing table type'); ty(); }
          else if (t.t === 'name' && peek().t === 'op' && peek().v === ':') { adv(); adv(); ty(); }
          else ty();
          if (!take(',') && !take(';')) break;
        }
        shut('}', o);
        return;
      }
      if (take('...')) { ty(); return; }
      const nm = name('type');
      if (nm === 'typeof' && take('(')) { expr(); need(')', 'when parsing type'); return; }
      while (take('.')) name('type');
      if (is('<')) tyPar();
    };
    const tyPar = () => { adv(); while (!is('>')) { if (take('...')) ty(); else if (is('(')) { ty(); } else { ty(); take('...'); } if (!take(',')) break; } need('>', 'when parsing type parameters'); };
    /** f<<number>>(1): the types said for a call, read past */
    const isTyArgs = () => is('<') && peek().t === 'op' && peek().v === '<', tyArgs = () => { adv(); tyPar(); need('>', 'when parsing type parameters'); };
    const tyRet = () => { ty(); take('...'); };          // (T...: a generic pack)
    const ann = () => { if (take(':')) ty(); };

    // ---- expressions. hc: there's a call in it (it may wait, and change things)
    const node = (k, l, o) => { o.k = k; o.l = l; return o; };
    const simple = () => {
      const o = t;
      switch (t.t) {
        case 'num': adv(); return node('num', o.l, { v: o.v });
        case 'str': adv(); return node('str', o.l, { v: o.v });
        case 'istr': {
          adv();
          const P = o.v.map(q => { if (typeof q === 'string') return node('str', o.l, { v: q });
            const T0 = T, p0 = p, t0 = t;
            T = q; p = 0; t = T[0];
            if (t.t === 'eof') bad('Malformed interpolated string, expected expression inside \'{}\'');
            const e = expr();
            if (t.t !== 'eof') bad(`Malformed interpolated string, got ${show(t)}`);
            T = T0; p = p0; t = t0;
            return e; });
          return node('istr', o.l, { p: P, hc: P.some(x => x.hc) });
        }
        case 'kw':
          if (take('nil')) return node('nil', o.l, {});
          if (take('true')) return node('true', o.l, {});
          if (take('false')) return node('false', o.l, {});
          if (is('function')) { adv(); return body(o, '', false); }
          if (is('if')) {
            adv();
            const c = expr();
            need('then', 'when parsing if then else expression');
            const a = expr();
            let b;
            if (is('elseif')) { t = Object.assign({}, t, { v: 'if' }); T[p] = t; b = simple(); } else { need('else', 'when parsing if then else expression'); b = expr(); }
            return node('ife', o.l, { c, a, b, hc: c.hc || a.hc || b.hc });
          }
          break;
        case 'op':
          if (is('...')) { if (!stack[stack.length - 1].va) bad('Cannot use \'...\' outside of a vararg function'); adv(); return node('va', o.l, {}); }
          if (is('{')) return table();
          if (is('@')) { attrs(); if (is('function')) { const f = adv(); return body(f, '', false); } bad(`Expected 'function' after an attribute, got ${show(t)}`); }
      }
      return primary();
    };
    const attrs = () => { while (is('@')) { adv(); if (take('[')) { while (!is(']') && t.t !== 'eof') adv(); need(']'); } else if (t.t === 'name') adv(); } };
    const primary = () => {
      let e;
      const o = t;
      if (t.t === 'name') { adv(); e = ref(o); }
      else if (is('(')) { adv(); const x = expr(); shut(')', o); e = node('paren', o.l, { e: x, hc: x.hc }); }
      else bad(`Expected identifier when parsing expression, got ${show(t)}`);
      for (;;) {
        const q = t;
        if (take('.')) { const c = t.c, nm = name('index name'); e = node('idx', q.l, { o: e, i: node('str', q.l, { v: nm }), hc: e.hc, c }); }
        else if (take('[')) { const i = expr(); shut(']', q); e = node('idx', q.l, { o: e, i, hc: e.hc || i.hc }); }
        else if (is(':')) {
          adv();
          const nm = name('method name');
          if (isTyArgs()) tyArgs();
          if (!(is('(') || is('{') || t.t === 'str')) bad(`Expected function call arguments after '${nm}', got ${show(t)}`);
          e = node('mcall', q.l, { o: e, m: nm, a: args(), hc: true });
        } else if (is('(') || is('{') || t.t === 'str') {
          if (is('(') && t.l !== T[p - 1].l1) bad('Ambiguous syntax: this looks like an argument list for a function call, but could also be a start of new statement; use \';\' to separate statements');
          e = node('call', q.l, { f: e, a: args(), hc: true });
        } else if (isTyArgs()) tyArgs();
        else return e;
      }
    };
    const args = () => {
      const o = t;
      if (t.t === 'str') { adv(); return [node('str', o.l, { v: o.v })]; }
      if (is('{')) return [table()];
      adv();
      const a = [];
      if (!is(')')) do { if (is(')')) bad(`Expected expression after ',' but got ')' instead`); a.push(expr()); } while (take(','));
      shut(')', o);
      return a;
    };
    const table = () => {
      const o = adv(), items = [];
      let hc = false;
      while (!is('}')) {
        const q = t;
        let i = null, v;
        if (take('[')) { i = expr(); shut(']', q); need('=', 'when parsing table field'); v = expr(); }
        else if (t.t === 'name' && peek().t === 'op' && peek().v === '=') { adv(); adv(); i = node('str', q.l, { v: q.v }); v = expr(); }
        else v = expr();
        if (v.k === 'fn' && i && i.k === 'str' && !v.name) v.name = i.v;
        items.push([i, v]);
        if ((i && i.hc) || v.hc) hc = true;
        if (!take(',') && !take(';')) break;
      }
      shut('}', o);
      return node('tab', o.l, { items, hc });
    };
    const expr = lim => {
      lim = lim || 0;
      let e;
      const o = t;
      if (is('not') || is('-') || is('#')) { adv(); const x = expr(UNARY); e = x.k === 'num' && o.v === '-' ? node('num', o.l, { v: -x.v }) : node('un', o.l, { op: o.v, e: x, hc: x.hc }); }
      else {
        if (is('!')) bad('Unexpected \'!\'; did you mean \'not\'?');
        e = simple();
      }
      while (is('::')) { adv(); ty(); }
      for (;;) {
        const b = (t.t === 'op' || t.t === 'kw') && Object.prototype.hasOwnProperty.call(BIN, t.v) ? BIN[t.v] : null;
        if (!b || b[0] <= lim) return e;
        const q = adv(), r = expr(b[1]);
        e = node(q.v === 'and' || q.v === 'or' ? q.v : 'bin', q.l, { op: q.v, a: e, b: r, hc: e.hc || r.hc });
        while (is('::')) { adv(); ty(); }
      }
    };

    // ---- locals: each its own number, so one that hides another in here isn't mixed up with it
    let uid = 0, scope = null;
    const open = () => { scope = { up: scope, m: new Map() }; }, shutS = () => { scope = scope.up; };
    const local = (nm, at) => { const v = { n: nm, u: ++uid, l: at ? at.l : 0, c: at ? at.c : 0, used: 0, set: 0 }; scope.m.set(nm, v); if (info) info.locals.push(v); return v; };
    const find = nm => { for (let s = scope; s; s = s.up) { const v = s.m.get(nm); if (v) return v; } return null; };
    const ref = o => { const v = find(o.v); if (v) v.used++; else if (info) info.globals.push({ n: o.v, l: o.l, c: o.c, e: o.e }); return node('name', o.l, { n: o.v, v }); };

    /** a function from its ( on; the word function is o */
    const body = (o, nm, self) => {
      const f = node('fn', o.l, { name: nm, ps: [], va: false, y: false });
      generics();
      const po = t;
      need('(', 'when parsing function');
      open();
      stack.push(f);
      if (self) f.ps.push(local('self', po));
      if (!is(')')) do {
        if (is('...')) { adv(); f.va = true; if (take(':')) { ty(); take('...'); } break; }
        const at = t;
        f.ps.push(local(name('parameter'), at)); ann();
      } while (take(','));
      shut(')', po);
      if (take(':') || take('->')) tyRet();
      f.b = block();
      f.e = shut('end', o).l;
      stack.pop();
      shutS();
      return f;
    };
    const block = () => { open(); const b = stats(); shutS(); return b; };
    const ends = () => t.t === 'eof' || is('end') || is('else') || is('elseif') || is('until');
    let loops = 0;
    const stats = () => {
      const out = [];
      while (!ends()) {
        const s = stat();
        if (s) out.push(s);
        take(';');          // (one: ;; is a mistake in Luau)
        if (s && (s.k === 'return' || s.k === 'break' || s.k === 'continue')) { if (!ends()) bad(`Expected <eof>, got ${show(t)}`.replace('<eof>', stack.length > 1 || depth ? '\'end\'' : '<eof>')); break; }
      }
      return out;
    };
    let depth = 0;
    const inner = f => { depth++; loops += f ? 1 : 0; const b = block(); loops -= f ? 1 : 0; depth--; return b; };
    const stat = () => {
      const o = t;
      if (t.t === 'op' && is('@')) { attrs(); }
      if (t.t === 'kw') switch (t.v) {
        case 'if': {
          adv();
          const L = [[expr(), null, o.l]];
          const th = t;
          need('then', 'when parsing if statement');
          L[0][1] = inner();
          let e = null, from = o;
          for (;;) {
            if (is('elseif')) { const q = adv(), c = expr(); need('then', 'when parsing if statement'); L.push([c, inner(), q.l]); from = q; }
            else if (is('else')) { const q = adv(); if (is('if') && t.l === q.l) { /* else if: a new if in the else, with its own end */ } e = inner(); from = q; break; } else break;
          }
          shut('end', from === o ? th : from);
          return node('if', o.l, { L, e });
        }
        case 'while': { adv(); const c = expr(), d = need('do', 'when parsing while loop'); const b = inner(true); shut('end', d); return node('while', o.l, { c, b }); }
        case 'do': { adv(); const b = inner(); shut('end', o); return node('do', o.l, { b }); }
        case 'repeat': { adv(); open(); depth++; loops++; const b = stats(); loops--; depth--; shut('until', o); const cl = t.l, c = expr(); shutS(); return node('repeat', o.l, { b, c, cl }); }
        case 'for': {
          adv();
          const at = t, nm = name('variable name');
          ann();
          if (take('=')) {
            const a = expr();
            need(',', 'when parsing index range');
            const b = expr(), c = take(',') ? expr() : null, d = need('do', 'when parsing for loop');
            open(); const v = local(nm, at); const bd = inner(true); shutS();
            shut('end', d);
            return node('fornum', o.l, { v, a, b, c, bd });
          }
          const N = [[nm, at]];
          while (take(',')) { const q = t; N.push([name('variable name'), q]); ann(); }
          need('in', 'when parsing for loop');
          const L = exprs(), d = need('do', 'when parsing for loop');
          open(); const vs = N.map(([x, q]) => local(x, q)); const bd = inner(true); shutS();
          shut('end', d);
          return node('forin', o.l, { vs, L, bd });
        }
        case 'function': {
          adv();
          const at = t;
          let nm = name('function name'), e = ref(at), self = false;
          while (is('.') || is(':')) { const q = adv(), x = name('field name'); nm += q.v + x; e = node('idx', q.l, { o: e, i: node('str', q.l, { v: x }) }); if (q.v === ':') { self = true; break; } }
          if (e.v) gets(e, at);
          const f = body(o, nm, self);
          return node('assign', o.l, { t: [e], e: [f] });
        }
        case 'local': {
          adv();
          if (is('@')) attrs();
          return locals(o, false);
        }
        case 'return': { adv(); const e = ends() || is(';') ? [] : exprs(); return node('return', o.l, { e }); }
        case 'break': adv(); if (!loops) bad('break statement must be inside a loop', o); return node('break', o.l, {});
        default: bad(`Expected identifier when parsing expression, got ${show(t)}`);
      }
      if (t.t === 'name' && t.v === 'const' && (peek().t === 'name' || (peek().t === 'kw' && peek().v === 'function'))) { adv(); return locals(o, true); }
      if (t.t === 'name' && (t.v === 'continue' || t.v === 'type' || t.v === 'export')) {
        const q = peek(), nx = q.t === 'op' && ['=', '.', '[', '(', ':', ',', '{', '+=', '-=', '*=', '/=', '..=', '%=', '^=', '//='].includes(q.v);
        if (t.v === 'continue' && !nx && q.t !== 'str') { adv(); if (!loops) bad('continue statement must be inside a loop', o); return node('continue', o.l, {}); }
        if (t.v === 'export' && q.t === 'name' && q.v === 'type') { adv(); }
        if (t.v === 'type' && peek().t === 'name') { adv(); name('type name'); generics(); need('=', 'when parsing type alias'); ty(); return null; }
        if (t.v === 'type' && peek().t === 'kw' && peek().v === 'function') { adv(); const f = adv(); name('type function'); body(f, '', false); return null; }
      }
      const e = primary();
      if (is('=') || is(',')) {
        const L = [e];
        while (take(',')) L.push(primary());
        for (const x of L) { if (x.k !== 'name' && x.k !== 'idx') bad('Assigned expression must be a variable or a field', o); if (x.v) gets(x, o); }
        need('=', 'when parsing assignment');
        const R0 = exprs();
        if (L.length === 1 && R0.length === 1 && R0[0].k === 'fn' && !R0[0].name) R0[0].name = L[0].k === 'name' ? L[0].n : L[0].i.k === 'str' ? L[0].i.v : '';
        return node('assign', o.l, { t: L, e: R0 });
      }
      if (t.t === 'op' && /^(\+|-|\*|\/|\/\/|%|\^|\.\.)=$/.test(t.v)) {
        const q = adv();
        if (e.k !== 'name' && e.k !== 'idx') bad('Assigned expression must be a variable or a field', o);
        if (e.v) gets(e, o);
        return node('opset', o.l, { t: e, op: q.v.slice(0, -1), e: expr() });
      }
      if (e.k !== 'call' && e.k !== 'mcall') bad('Incomplete statement: expected assignment or a function call', o);
      return node('callst', o.l, { e });
    };
    const exprs = () => { const L = [expr()]; while (take(',')) L.push(expr()); return L; };
    /** a local is given another value */
    const gets = (e, at) => { if (e.v.fix) bad(`Variable '${e.n}' is constant and may not be reassigned`, at); e.v.set++; };
    /** what's after the word local, or (fix) const: Luau's newer word for one that keeps its value */
    const locals = (o, fix) => {
      const make = (nm, at) => { const v = local(nm, at); v.fix = fix; return v; };
      if (is('function')) { const q = adv(), at = t, nm = name('variable name'), v = make(nm, at); const f = body(q, nm, false); return node('localfn', o.l, { v, f }); }
      const N = [];
      do { const q = t; N.push([name('variable name'), q]); ann(); } while (take(','));
      const e = take('=') ? exprs() : [], z = e[e.length - 1];
      if (fix && e.length < N.length && !(z && (z.k === 'call' || z.k === 'mcall' || z.k === 'va'))) bad('Missing initializer in const declaration', o);
      const vs = N.map(([x, q]) => make(x, q));
      if (vs.length === 1 && e.length === 1 && e[0].k === 'fn' && !e[0].name) e[0].name = vs[0].n;
      return node('local', o.l, { vs, e });
    };

    const main = node('fn', 1, { name: '', ps: [], va: true });
    stack.push(main);
    open();
    main.b = stats();
    if (t.t !== 'eof') bad(`Expected <eof>, got ${show(t)}`);
    shutS();
    return main;
  }

  // ================================================================ turning it into JavaScript
  const OPJ = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'mod', '^': 'pow', '//': 'idiv', '..': 'concat' };
  const q = s => JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  class Comp {
    constructor(main) { this.main = main; this.fs = null; this.lab = 0; this.reps = []; this.hoist = new Set(); }
    v(x) { return x.n.replace(/[^A-Za-z0-9_]/g, '_') + '$' + x.u; }
    tmp() { const f = this.fs, n = ++f.t; if (n > f.max) f.max = n; return 't' + n; }
    /** is there a call that could wait in it (functions in it: theirs) */
    waits(b) {
      const E = e => !!e && e.hc === true, S = s => {
        switch (s.k) {
          case 'callst': return true;
          case 'forin': return true;
          case 'local': case 'return': return s.e.some(E);
          case 'assign': return s.e.some(E) || s.t.some(E);
          case 'opset': return E(s.e) || E(s.t);
          case 'if': return s.L.some(x => E(x[0]) || x[1].some(S)) || (s.e ? s.e.some(S) : false);
          case 'while': return E(s.c) || s.b.some(S);
          case 'repeat': return E(s.c) || s.b.some(S);
          case 'do': return s.b.some(S);
          case 'fornum': return E(s.a) || E(s.b) || E(s.c) || s.bd.some(S);
        }
        return false;
      };
      return b.some(S);
    }
    func(f) {
      const was = this.fs, reps = this.reps, y = f === this.main || this.waits(f.b);
      this.fs = { t: 0, max: 0, y }; this.reps = [];
      const b = this.block(f.b), P = f.ps.map(x => this.v(x));
      if (f.va) P.push('...va');
      let T = '';
      for (let i = 1; i <= this.fs.max; i++) T += ',t' + i;
      this.fs = was; this.reps = reps;
      return `function${y ? '*' : ''}(${P.join(',')}){let p=${f.l}${T};try{if(--V.n<0)tick();${b}}catch(e){throw tr(e,p,C,${q(f.name || '')})}}`;
    }
    block(b) { let s = ''; for (const x of b) { this.fs.t = 0; s += this.stat(x); } return s; }
    /** an expression, one value */
    ex(e) {
      switch (e.k) {
        case 'nil': return 'undefined';
        case 'true': return 'true';
        case 'false': return 'false';
        case 'num': return Object.is(e.v, -0) ? '(-0)' : e.v === Infinity ? 'Infinity' : e.v === -Infinity ? '(-Infinity)' : e.v !== e.v ? 'NaN' : e.v < 0 ? `(${e.v})` : String(e.v);
        case 'str': return q(e.v);
        case 'istr': return `interp([${e.p.map(x => this.ex(x)).join(',')}])`;
        case 'va': return 'va[0]';
        case 'fn': return `mk(${this.func(e)},${q(e.name || '')},${e === this.main || this.waits(e.b) ? 1 : 0},C,${e.l},${e.ps.length},${e.va ? 1 : 0})`;
        case 'name': return e.v ? this.v(e.v) : `G(${q(e.n)})`;
        case 'paren': return e.e.k === 'va' ? 'va[0]' : this.ex(e.e);
        case 'idx': { const o = this.ex(e.o), i = this.ex(e.i); return e.i.hc ? this.two(o, i, 'idx') : `idx(${o},${i})`; }
        case 'call': case 'mcall': return `one(${this.call(e)})`;
        case 'tab': return this.table(e);
        case 'ife': return `(${this.cond(e.c)}?${this.ex(e.a)}:${this.ex(e.b)})`;
        case 'and': { const t = this.tmp(); return `((${t}=${this.ex(e.a)})===undefined||${t}===false?${t}:${this.ex(e.b)})`; }
        case 'or': { const t = this.tmp(); return `((${t}=${this.ex(e.a)})!==undefined&&${t}!==false?${t}:${this.ex(e.b)})`; }
        case 'un': return e.op === 'not' ? `!${this.cond(e.e)}` : `${e.op === '-' ? 'neg' : 'len'}(${this.ex(e.e)})`;
        case 'bin': {
          const lit = x => x.k === 'nil' || x.k === 'true' || x.k === 'false' || x.k === 'num' || x.k === 'str';
          const a = this.ex(e.a), b = this.ex(e.b);
          switch (e.op) {
            case '==': return lit(e.a) || lit(e.b) ? `(${a}===${b})` : `eq(${a},${b})`;
            case '~=': return lit(e.a) || lit(e.b) ? `(${a}!==${b})` : `!eq(${a},${b})`;
            case '<': return `lt(${a},${b})`;
            case '<=': return `le(${a},${b})`;
            case '>': return e.hc ? this.two(a, b, 'lt', true) : `lt(${b},${a})`;
            case '>=': return e.hc ? this.two(a, b, 'le', true) : `le(${b},${a})`;
          }
          return `${OPJ[e.op]}(${a},${b})`;
        }
      }
      throw new Error('no expression ' + e.k);
    }
    /** f of a and b, worked out in that order (swap: given the other way round) */
    two(a, b, f, swap) { const x = this.tmp(), y = this.tmp(); return `(${x}=${a},${y}=${b},${f}(${swap ? `${y},${x}` : `${x},${y}`}))`; }
    /** ... as JavaScript's yes or no */
    cond(e) {
      if (e.k === 'paren') return this.cond(e.e);
      if (e.k === 'true') return 'true';
      if (e.k === 'false' || e.k === 'nil') return 'false';
      if (e.k === 'num' || e.k === 'str') return 'true';
      if (e.k === 'bin' && BIN[e.op][0] === 3) return this.ex(e);
      if (e.k === 'un' && e.op === 'not') return `!${this.cond(e.e)}`;
      if (e.k === 'and') return `(${this.cond(e.a)}&&${this.cond(e.b)})`;
      if (e.k === 'or') return `(${this.cond(e.a)}||${this.cond(e.b)})`;
      const t = this.tmp();
      return `((${t}=${this.ex(e)})!==undefined&&${t}!==false)`;
    }
    /** an expression, however many values: to put after ... in a list */
    mx(e) { return e.k === 'va' ? '...va' : e.k === 'call' || e.k === 'mcall' ? `...all(${this.call(e)})` : this.ex(e); }
    list(L) { return L.map((e, i) => (i === L.length - 1 ? this.mx(e) : this.ex(e))).join(','); }
    /** a call: whatever it gives back */
    call(e) {
      const F = this.tmp(), self = e.k === 'mcall' ? this.tmp() : '', A = e.a, hc = A.some(x => x.hc);
      let s = self ? `p=${e.l},${self}=${this.ex(e.o)},${F}=meth(${self},${q(e.m)})` : `p=${e.l},${F}=fn(${this.ex(e.f)})`;
      const U = self ? [self] : [];
      A.forEach((x, i) => {
        const multi = i === A.length - 1 && (x.k === 'call' || x.k === 'mcall');
        if (x.k === 'va' && i === A.length - 1) { U.push('...va'); return; }
        if (x.k === 'nil' || x.k === 'true' || x.k === 'false' || x.k === 'num' || (x.k === 'str' && x.v.length < 24) || (x.k === 'name' && x.v && !hc)) { U.push(this.ex(x)); return; }
        const t = this.tmp();
        s += `,${t}=${multi ? this.call(x) : this.ex(x)}`;
        U.push(multi ? `...all(${t})` : t);
      });
      // (print and the like say where they were called from)
      const f = e.f, talk = f && ((f.k === 'name' && !f.v && (f.n === 'print' || f.n === 'warn' || f.n === 'require')) || (f.k === 'idx' && f.o.k === 'name' && !f.o.v && f.o.n === 'debug'));
      if (hc) s += `,p=${e.l}`;
      if (talk) s += `,V.p=${e.l},V.C=C`;
      const a = U.join(',');
      return `(${s},${F}.n!==null?${F}.n(${a}):yield* ${F}.g(${a}))`;
    }
    table(e) {
      if (!e.items.length) return 'mkT(null,null)';
      const arr = [], kv = [];
      e.items.forEach(([i, v], n) => { if (i) { kv.push(this.ex(i), this.ex(v)); } else arr.push(n === e.items.length - 1 ? this.mx(v) : this.ex(v)); });
      return `mkT(${arr.length ? '[' + arr.join(',') + ']' : 'null'},${kv.length ? '[' + kv.join(',') + ']' : 'null'})`;
    }
    assign(t, v) {
      if (t.k === 'name') return t.v ? `${this.v(t.v)}=${v};` : `SG(${q(t.n)},${v});`;
      return `set(${this.ex(t.o)},${this.ex(t.i)},${v});`;
    }
    stat(s) {
      const P = `p=${s.l};`, let_ = this.hoist.has(s) ? '' : 'let ';
      switch (s.k) {
        case 'callst': return this.call(s.e) + ';';
        case 'local': {
          const n = s.vs.length, m = s.e.length;
          if (n === 1 && m === 1) return `${P}${let_}${this.v(s.vs[0])}=${this.ex(s.e[0])};`;
          if (!m) return `${let_}${s.vs.map(x => this.v(x)).join(',')};`;
          const last = s.e[m - 1], multi = last.k === 'call' || last.k === 'mcall' || last.k === 'va';
          if (m <= n && multi) {
            const t = this.tmp(), a = s.e.slice(0, -1).map((x, i) => `${this.v(s.vs[i])}=${this.ex(x)}`);
            return `${P}${let_}${a.concat(`${this.v(s.vs[m - 1])}`, s.vs.slice(m).map(x => this.v(x))).join(',')};${t}=${last.k === 'va' ? 'va' : `all(${this.call(last)})`};${s.vs.slice(m - 1).map((x, i) => `${this.v(x)}=${t}[${i}];`).join('')}`;
          }
          return `${P}${let_}${s.vs.map((x, i) => (s.e[i] ? `${this.v(x)}=${this.ex(s.e[i])}` : this.v(x))).join(',')};${s.e.slice(n).map(x => this.ex(x) + ';').join('')}`;
        }
        case 'localfn': return `${let_}${this.v(s.v)};${this.v(s.v)}=${this.ex(s.f)};`;
        case 'assign': {
          const n = s.t.length, m = s.e.length;
          if (n === 1 && m === 1) {
            const T = s.t[0];
            if (T.k === 'idx' && s.e[0].hc) { const a = this.tmp(), b = this.tmp(); return `${P}${a}=${this.ex(T.o)};${b}=${this.ex(T.i)};set(${a},${b},${this.ex(s.e[0])});`; }
            return P + this.assign(T, this.ex(s.e[0]));
          }
          // (all worked out first, then put: a, b = b, a)
          const pre = [], T = s.t.map(x => { if (x.k !== 'idx') return null; const a = this.tmp(), b = this.tmp(); pre.push(`${a}=${this.ex(x.o)};${b}=${this.ex(x.i)};`); return [a, b]; });
          const vals = [];
          s.e.forEach((x, i) => {
            if (i === m - 1 && m <= n && (x.k === 'call' || x.k === 'mcall' || x.k === 'va')) { const t = this.tmp(); pre.push(`${t}=${x.k === 'va' ? 'va' : `all(${this.call(x)})`};`); for (let j = m - 1; j < n; j++) vals.push(`${t}[${j - m + 1}]`); }
            else { const t = this.tmp(); pre.push(`${t}=${this.ex(x)};`); vals.push(t); }
          });
          return P + pre.join('') + s.t.map((x, i) => { const v = vals[i] || 'undefined'; return T[i] ? `set(${T[i][0]},${T[i][1]},${v});` : this.assign(x, v); }).join('');
        }
        case 'opset': {
          const f = OPJ[s.op], T = s.t;
          if (T.k === 'name') { if (!s.e.hc) return P + this.assign(T, `${f}(${this.ex(T)},${this.ex(s.e)})`); const a = this.tmp(); return `${P}${a}=${this.ex(T)};` + this.assign(T, `${f}(${a},${this.ex(s.e)})`); }
          const a = this.tmp(), b = this.tmp(), c = this.tmp();
          return `${P}${a}=${this.ex(T.o)};${b}=${this.ex(T.i)};${c}=idx(${a},${b});set(${a},${b},${f}(${c},${this.ex(s.e)}));`;
        }
        case 'if': {
          let o = '';
          s.L.forEach(([c, b, l], i) => { o += `${i ? 'else ' : P}if(${i ? `(p=${l},${this.cond(c)})` : this.cond(c)}){${this.block(b)}}`; });
          return o + (s.e ? `else{${this.block(s.e)}}` : '');
        }
        case 'while': { const c = this.cond(s.c); this.reps.push(''); const b = this.block(s.b); this.reps.pop(); return `while((p=${s.l},${c})){if(--V.n<0)tick();${b}}`; }
        case 'repeat': {
          // (its until can see the locals in it, so they're the loop's own: with a continue in it, which goes to the until, they're
          // made before what it jumps over)
          const L = 'L' + ++this.lab, body = () => { this.reps.push(L); const b = this.block(s.b); this.reps.pop(); return b; };
          let b = body(), lets = '';
          if (b.includes(`break ${L};`)) {
            const T = s.b.filter(x => x.k === 'local' || x.k === 'localfn'), V0 = T.map(x => (x.k === 'local' ? x.vs : [x.v]).map(y => this.v(y))).flat();
            if (V0.length) lets = `let ${V0.join(',')};`;
            T.forEach(x => this.hoist.add(x));
            b = `${L}:{${body()}}`;
          }
          this.fs.t = 0;
          return `for(;;){if(--V.n<0)tick();${lets}${b}p=${s.cl};if(${this.cond(s.c)})break;}`;
        }
        case 'do': return `{${this.block(s.b)}}`;
        case 'fornum': {
          const u = ++this.lab, a = this.ex(s.a), b = this.ex(s.b), c = s.c ? this.ex(s.c) : null, k = s.c && s.c.k === 'num' ? s.c.v : s.c ? null : 1;
          this.reps.push('');
          const bd = this.block(s.bd);
          this.reps.pop();
          const num = (x, e, w) => (e.k === 'num' ? x : `forNum(${x},"${w}")`), up = `i${u}<=b${u}`, dn = `b${u}<=i${u}`;          // (a step of 0 or nan: as if it went down, Luau's own rule)
          return `{${P}const a${u}=${num(a, s.a, 'initial value')},b${u}=${num(b, s.b, 'limit')}${k === null ? `,c${u}=forNum(${c},"step")` : ''};for(let i${u}=a${u};${k === null ? `c${u}>0?${up}:${dn}` : k > 0 ? up : dn};i${u}+=${k === null ? `c${u}` : `(${k})`}){if(--V.n<0)tick();let ${this.v(s.v)}=i${u};${bd}}}`;
        }
        case 'forin': {
          const u = ++this.lab, L = this.list(s.L), V0 = s.vs.map(x => this.v(x));
          this.reps.push('');
          const bd = this.block(s.bd);
          this.reps.pop();
          return `{${P}const I${u}=iter([${L}]);for(;;){if(--V.n<0)tick();p=${s.l};let ${V0.join(',')};if(I${u}.f===null){if(!I${u}.step())break;${V0[0]}=I${u}.k;${V0[1] ? `${V0[1]}=I${u}.v;` : ''}}else{const r=I${u}.f.n!==null?I${u}.f.n(I${u}.s,I${u}.c):yield* I${u}.f.g(I${u}.s,I${u}.c);if(r instanceof Array){${V0.map((x, i) => `${x}=r[${i}];`).join('')}}else ${V0[0]}=r;if(${V0[0]}===undefined)break;I${u}.c=${V0[0]};}${bd}}}`;
        }
        case 'return': {
          if (!s.e.length) return 'return;';
          if (s.e.length === 1) {
            const e = s.e[0];
            if (e.k === 'call' || e.k === 'mcall') return `return ${this.call(e)};`;
            if (e.k === 'va') return 'return va;';
            if (e.k === 'nil') return 'return N1;';
            if (['true', 'false', 'num', 'str', 'istr', 'fn', 'tab'].includes(e.k) || (e.k === 'bin' && e.op !== 'and')) return `${P}return ${this.ex(e)};`;
            const t = this.tmp();
            return `${P}return (${t}=${this.ex(e)})===undefined?N1:${t};`;
          }
          return `${P}return [${this.list(s.e)}];`;
        }
        case 'break': return 'break;';
        case 'continue': { const L = this.reps[this.reps.length - 1]; return L ? `break ${L};` : 'continue;'; }
      }
      throw new Error('no statement ' + s.k);
    }
  }
  /** a function a script made */
  function mk(f, name, gen, C, l, np, va) { const o = gen ? new LFn(null, f, name) : new LFn(f, null, name); o.lua = true; o.C = C; o.l = l; o.np = np; o.va = !!va; return o; }
  const K = { V, tick, tr, mk, one, all, N1, fn, meth, idx, set, mkT, add, sub, mul, div, mod, pow, idiv, neg, len, eq, lt, le, concat, interp, forNum, iter };
  const KS = Object.keys(K).join(',');
  /** a script read and turned into JavaScript: { C: { name }, make(G, SG): its main function, G(name) and SG(name, value) its globals }.
      Can't be read: a SyntaxErr */
  function compile(src, name) {
    const C = { name }, ast = parse(src), js = C.js = `"use strict";const {${KS}}=K;return function(G,SG){return ${new Comp(ast).ex(ast)};}`;
    named(C);
    return { C, make: new Function('K', 'C', `${js}\n//# sourceURL=luau:${C.id}`)(K, C), js };
  }

  // ================================================================ its libraries
  const argErr = (i, f, want, v) => fail(`invalid argument #${i} to '${f}' (${want} expected, got ${typeOf(v)})`);
  /** argument i of f: a number, a whole number, a string (a number: as one), a table, a function */
  const aN = (v, i, f) => { if (typeof v === 'number') return v; const n = typeof v === 'string' ? str2num(v) : undefined; return n === undefined ? argErr(i, f, 'number', v) : n; };
  const aI = (v, i, f, d) => { if (v === undefined && d !== undefined) return d; const n = Math.trunc(aN(v, i, f)); return n === n ? n : -2147483648; };          // (nan: what a PC makes of it)
  const aS = (v, i, f) => (typeof v === 'string' ? v : typeof v === 'number' ? num2str(v) : argErr(i, f, 'string', v));
  const aT = (v, i, f) => (v instanceof LuaTable ? v : argErr(i, f, 'table', v));
  const aF = (v, i, f) => (v instanceof LFn ? v : argErr(i, f, 'function', v));

  // ---------------------------------------------------------------- string: Lua's patterns
  const isC = (c, k) => {
    let r;
    switch (k | 32) {
      case 97: r = (c >= 65 && c <= 90) || (c >= 97 && c <= 122); break;           // a
      case 100: r = c >= 48 && c <= 57; break;                                      // d
      case 108: r = c >= 97 && c <= 122; break;                                     // l
      case 115: r = c === 32 || (c >= 9 && c <= 13); break;                         // s
      case 117: r = c >= 65 && c <= 90; break;                                      // u
      case 119: r = (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122); break;          // w
      case 120: r = (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102); break;          // x
      case 112: r = (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126); break;          // p
      case 99: r = c < 32 || c === 127; break;                                      // c
      case 103: r = c > 32 && c < 127; break;                                       // g
      case 122: r = c === 0; break;                                                 // z
      default: return k === c;
    }
    return (k & 32) === 0 ? !r : r;
  };
  class Match {
    constructor(s, p) { this.s = s; this.p = p; this.n = 0; this.cs = []; this.cl = []; this.d = 0; this.st = 0; }
    classEnd(p) {
      const P = this.p;
      if (p >= P.length) fail('malformed pattern (ends with \'%\')');
      const c = P[p++];
      if (c === '%') { if (p >= P.length) fail('malformed pattern (ends with \'%\')'); return p + 1; }
      if (c === '[') { if (P[p] === '^') p++; do { if (p >= P.length) fail('malformed pattern (missing \']\')'); if (P[p++] === '%') p++; } while (P[p] !== ']'); return p + 1; }
      return p;
    }
    set(c, p, e) {
      const P = this.p;
      let yes = true;
      if (P[p + 1] === '^') { yes = false; p++; }
      while (++p < e) {
        if (P[p] === '%') { p++; if (isC(c, P.charCodeAt(p))) return yes; }
        else if (P[p + 1] === '-' && p + 2 < e) { if (P.charCodeAt(p) <= c && c <= P.charCodeAt(p + 2)) return yes; p += 2; }
        else if (P.charCodeAt(p) === c) return yes;
      }
      return !yes;
    }
    one(s, p, e) {
      if (s >= this.s.length) return false;
      const c = this.s.charCodeAt(s);
      switch (this.p[p]) { case '.': return true; case '%': return isC(c, this.p.charCodeAt(p + 1)); case '[': return this.set(c, p, e - 1); }
      return this.p.charCodeAt(p) === c;
    }
    /** the pattern from p on at s: where it ends, or -1 */
    go(s, p) {
      if (++this.d > 220) { this.d--; fail('pattern too complex'); }
      if (++this.st > 5e6) fail('pattern too complex');
      try {
        const P = this.p, S = this.s;
        for (;;) {
          if (p >= P.length) return s;
          const c = P[p];
          if (c === '(') {
            if (P[p + 1] === ')') return this.cap(s, p + 2, -2);
            return this.cap(s, p + 1, -1);
          }
          if (c === ')') {
            let l = -1;
            for (let i = this.n - 1; i >= 0; i--) if (this.cl[i] === -1) { l = i; break; }
            if (l < 0) fail('invalid pattern capture');
            this.cl[l] = s - this.cs[l];
            const r = this.go(s, p + 1);
            if (r === -1) this.cl[l] = -1;
            return r;
          }
          if (c === '$' && p + 1 === P.length) return s === S.length ? s : -1;
          if (c === '%') {
            const k = P[p + 1];
            if (k === 'b') {
              if (p + 3 >= P.length) fail('malformed pattern (missing arguments to \'%b\')');
              if (S[s] !== P[p + 2]) return -1;
              const b = P[p + 2], e = P[p + 3];
              let n = 1, i = s + 1;
              for (; i < S.length; i++) { if (S[i] === e) { if (--n === 0) break; } else if (S[i] === b) n++; }
              if (i >= S.length) return -1;
              s = i + 1; p += 4; continue;
            }
            if (k === 'f') {
              p += 2;
              if (P[p] !== '[') fail('missing \'[\' after \'%f\' in pattern');
              const e = this.classEnd(p), a = s === 0 ? 0 : S.charCodeAt(s - 1), b = s < S.length ? S.charCodeAt(s) : 0;
              if (this.set(a, p, e - 1) || !this.set(b, p, e - 1)) return -1;
              p = e; continue;
            }
            if (k >= '0' && k <= '9') {
              const l = +k - 1;
              if (l < 0 || l >= this.n || this.cl[l] === -1) fail(`invalid capture index %${l + 1}`);
              const w = S.substr(this.cs[l], this.cl[l]);
              if (!S.startsWith(w, s)) return -1;
              s += w.length; p += 2; continue;
            }
          }
          const e = this.classEnd(p), q = P[e];
          if (q === '?') { if (this.one(s, p, e)) { const r = this.go(s + 1, e + 1); if (r !== -1) return r; } p = e + 1; continue; }
          if (q === '+' || q === '*') {
            let i = 0;
            while (this.one(s + i, p, e)) i++;
            for (const m = q === '+' ? 1 : 0; i >= m; i--) { const r = this.go(s + i, e + 1); if (r !== -1) return r; }
            return -1;
          }
          if (q === '-') { for (;;) { const r = this.go(s, e + 1); if (r !== -1) return r; if (this.one(s, p, e)) s++; else return -1; } }
          if (!this.one(s, p, e)) return -1;
          s++; p = e;
        }
      } finally { this.d--; }
    }
    cap(s, p, w) { if (this.n >= 32) fail('too many captures'); this.cs[this.n] = s; this.cl[this.n] = w; this.n++; const r = this.go(s, p); if (r === -1) this.n--; return r; }
    get(i, s, e) {
      if (i >= this.n) return i === 0 ? this.s.slice(s, e) : fail(`invalid capture index %${i + 1}`);
      if (this.cl[i] === -1) fail('unfinished capture');
      return this.cl[i] === -2 ? this.cs[i] + 1 : this.s.substr(this.cs[i], this.cl[i]);
    }
    caps(s, e, whole) { const n = this.n === 0 && whole ? 1 : this.n, o = []; for (let i = 0; i < n; i++) o.push(this.get(i, s, e)); return o; }
  }
  const at = (i, l) => (i >= 0 ? i : -i > l ? 0 : l + i + 1);
  function strFind(name, s, p, init, plain, find) {
    s = aS(s, 1, name); p = aS(p, 2, name);
    let i = at(aI(init, 3, name, 1), s.length);
    if (i < 1) i = 1;
    if (i > s.length + 1) return N1;
    if (find && (truthy(plain) || !/[\^$*+?.()[\]%-]/.test(p))) { const k = s.indexOf(p, i - 1); return k < 0 ? N1 : [k + 1, k + p.length]; }
    const anchor = p[0] === '^';
    let j = i - 1;
    const m = new Match(s, p);
    do { m.n = 0; const e = m.go(j, anchor ? 1 : 0); if (e !== -1) return find ? [j + 1, e].concat(m.caps(j, e, false)) : m.caps(j, e, true); } while (++j <= s.length && !anchor);
    return N1;
  }
  /** x with f digits after its point, a tie to the even one, as C prints it */
  function fixed(x, f) {
    if (Math.abs(x) >= 1e21) { const s = BigInt(x).toString(); return f ? s + '.' + '0'.repeat(f) : s; }
    const s = x.toFixed(Math.min(100, f));
    if (f <= 40) {
      const L = Math.abs(x).toFixed(Math.min(100, f + 55)), cut = L.length - (Math.min(100, f + 55) - f), rest = L.slice(cut).replace(/^\./, '');
      if (/^50*$/.test(rest)) { let h = L.slice(0, cut).replace(/\.$/, ''); const d = +h[h.length - 1]; if (d % 2 === 0) return (x < 0 || Object.is(x, -0) ? '-' : '') + h; h = s.replace('-', ''); return (x < 0 ? '-' : '') + h; }
    }
    return (x < 0 && s[0] !== '-') || Object.is(x, -0) ? '-' + s.replace('-', '') : s;
  }
  function expo(x, f) { const s = x.toExponential(Math.min(100, f)), i = s.indexOf('e'), e = s.slice(i + 2); return s.slice(0, i) + 'e' + s[i + 1] + (e.length < 2 ? '0' + e : e); }
  function format(name, f, args) {
    let o = '', n = 0;
    for (let i = 0; i < f.length; i++) {
      if (f[i] !== '%') { o += f[i]; continue; }
      if (f[++i] === '%') { o += '%'; continue; }
      const m = /^([-+ #0]*)(\d*)(?:\.(\d*))?([a-zA-Z*])/.exec(f.slice(i, i + 80));
      if (!m) fail('invalid option \'%' + (f[i] || '') + '\' to \'format\'');
      if (m[1].length > 5) fail('invalid format (repeated flags)');
      if (m[2].length > 2 || (m[3] && m[3].length > 2)) fail('invalid format (width or precision too long)');
      if (m[4] === '*' && m[0].length > 1) fail('\'%*\' does not take a form');
      i += m[0].length - 1;
      const [, fl, w, pr, c] = m, k = n + 2, v = args[n++], left = fl.includes('-');
      if (n > args.length) fail(`missing argument #${k} to 'format'`);
      let s = '', sign = '', zero = fl.includes('0') && !left;
      const P = pr === undefined ? -1 : +pr || 0;
      switch (c) {
        case 'c': s = String.fromCharCode(aI(v, k, name) & 255); break;
        case 'd': case 'i': {
          const x = aN(v, k, name);
          s = Number.isFinite(x) ? BigInt(Math.trunc(x)).toString() : '-9223372036854775808';
          if (s[0] === '-') { sign = '-'; s = s.slice(1); }
          if (P >= 0) { s = s.padStart(P, '0'); zero = false; }
          break;
        }
        case 'u': case 'x': case 'X': case 'o': {
          let x = aN(v, k, name);
          x = Number.isFinite(x) ? BigInt.asUintN(64, BigInt(Math.trunc(x))) : 0n;
          s = x.toString(c === 'o' ? 8 : c === 'u' ? 10 : 16);
          if (c === 'X') s = s.toUpperCase();
          if (P >= 0) { s = s.padStart(P, '0'); zero = false; }
          if (fl.includes('#') && x !== 0n) s = (c === 'o' ? '0' : '0' + c) + s;
          break;
        }
        case 'e': case 'E': case 'f': case 'F': case 'g': case 'G': case 'a': case 'A': {
          const x = aN(v, k, name), p = P < 0 ? 6 : P;
          if (!Number.isFinite(x)) { s = x !== x ? 'nan' : 'inf'; zero = false; if (x < 0) sign = '-'; }
          else {
            if (c === 'f' || c === 'F') s = fixed(x, p);
            else if (c === 'e' || c === 'E') s = expo(x, p);
            else if (c === 'a' || c === 'A') s = '0x' + x.toString(16);
            else {
              const q = p === 0 ? 1 : p, e = x === 0 ? 0 : +x.toExponential(q - 1).split('e')[1];
              s = e < -4 || e >= q ? expo(x, q - 1) : fixed(x, q - 1 - e);
              if (!fl.includes('#') && s.includes('.')) s = s.replace(/\.?0+(e|$)/, '$1');
            }
            if (s[0] === '-') { sign = '-'; s = s.slice(1); }
          }
          if (c === 'E' || c === 'G' || c === 'F' || c === 'A') s = s.toUpperCase();
          break;
        }
        case 'q': { s = '"' + aS(v, k, name).replace(/[\\"\n\r\0]/g, ch => (ch === '\n' ? '\\\n' : ch === '\r' ? '\\r' : ch === '\0' ? '\\000' : '\\' + ch)) + '"'; break; }
        case 's': s = tostr(v); if (P >= 0) s = s.slice(0, P); zero = false; break;
        case '*': s = tostr(v); zero = false; break;
        default: fail(`invalid option '%${c}' to 'format'`);
      }
      if ('dieEfFgGaA'.includes(c) && !sign) sign = fl.includes('+') ? '+' : fl.includes(' ') ? ' ' : '';
      const W = +w || 0;
      if (zero) s = s.padStart(W - sign.length, '0');
      s = sign + s;
      o += left ? s.padEnd(W) : s.padStart(W);
    }
    return o;
  }
  // string.pack's: [what, size, little-endian] of each piece
  function packFmt(f, each, fn0) {
    let le = true, al = 1, i = 0;
    const num = d => { let s = ''; while (f[i] >= '0' && f[i] <= '9') s += f[i++]; return !s ? d : +s <= 2147483647 ? +s : fail('size specifier is too large'); };
    /** the next piece: what and how big ('' : not one, but how the next ones are) */
    const piece = () => {
      const c = f[i++];
      let k = c, z = 0;
      switch (c) {
        case ' ': return ['', 0];
        case '<': case '=': le = true; return ['', 0];
        case '>': le = false; return ['', 0];
        case '!': al = num(8); if (al < 1 || al > 16) fail(`integral size (${al}) out of limits [1,16]`); return ['', 0];
        case 'X': break;
        case 'b': k = 'i'; z = 1; break; case 'B': k = 'u'; z = 1; break;
        case 'h': k = 'i'; z = 2; break; case 'H': k = 'u'; z = 2; break;
        case 'i': k = 'i'; z = num(4); break; case 'I': k = 'u'; z = num(4); break;
        case 'l': case 'j': k = 'i'; z = 8; break; case 'L': case 'J': k = 'u'; z = 8; break; case 'T': k = 'u'; z = 4; break;
        case 'f': z = 4; break; case 'd': case 'n': k = 'd'; z = 8; break;
        case 's': z = num(4); break; case 'z': break; case 'x': z = 1; break;
        case 'c': z = num(-1); if (z < 0) fail('missing size for format option \'c\''); break;
        default: fail(`invalid format option '${c}'`);
      }
      if ((k === 'i' || k === 'u' || k === 's') && (z < 1 || z > 16)) fail(`integral size (${z}) out of limits [1,16]`);
      return [k, z];
    };
    while (i < f.length) {
      const [k, z] = piece();
      if (!k) continue;
      let a = k === 'c' ? 1 : z;
      if (k === 'X') { const q = i < f.length ? piece() : ['', 0]; if (q[0] === 'c' || !(a = q[1])) fail(`invalid argument #1 to '${fn0}' (invalid next option for option 'X')`); }          // (nothing itself: only what the next one's place would be)
      a = a <= 1 ? 1 : Math.min(a, al);
      if (a & a - 1) fail(`invalid argument #1 to '${fn0}' (format asks for alignment not power of 2)`);
      each(k, z, le, a);
    }
  }
  const intBytes = (x, z, le) => { let b = BigInt.asUintN(z * 8, BigInt(Math.trunc(x))), s = ''; for (let i = 0; i < z; i++) { const c = String.fromCharCode(Number(b & 255n)); s = le ? s + c : c + s; b >>= 8n; } return s; };
  const bytesInt = (s, o, z, le, sg) => { let b = 0n; for (let i = 0; i < z; i++) b = b << 8n | BigInt(s.charCodeAt(le ? o + z - 1 - i : o + i)); if (z > 8) { const up = b >> 64n; if (up !== 0n && !(sg && up === (1n << BigInt(z * 8 - 64)) - 1n && b >> 63n & 1n)) fail(`${z}-byte integer does not fit into Lua Integer`); } return Number(sg ? BigInt.asIntN(z * 8, b) : b); };
  const fltBytes = (x, z, le) => { const d = new DataView(new ArrayBuffer(8)); if (z === 4) d.setFloat32(0, x, le); else d.setFloat64(0, x, le); let s = ''; for (let i = 0; i < z; i++) s += String.fromCharCode(d.getUint8(i)); return s; };
  const bytesFlt = (s, o, z, le) => { const d = new DataView(new ArrayBuffer(8)); for (let i = 0; i < z; i++) d.setUint8(i, s.charCodeAt(o + i)); return z === 4 ? d.getFloat32(0, le) : d.getFloat64(0, le); };

  const STR = {
    len: s => aS(s, 1, 'len').length,
    sub: (s, i, j) => { s = aS(s, 1, 'sub'); let a = at(aI(i, 2, 'sub', 1), s.length), b = at(aI(j, 3, 'sub', -1), s.length); if (a < 1) a = 1; if (b > s.length) b = s.length; return a > b ? '' : s.slice(a - 1, b); },
    upper: s => aS(s, 1, 'upper').replace(/[a-z]+/g, x => x.toUpperCase()),
    lower: s => aS(s, 1, 'lower').replace(/[A-Z]+/g, x => x.toLowerCase()),
    rep: (s, n) => { s = aS(s, 1, 'rep'); n = aI(n, 2, 'rep'); if (n <= 0) return ''; if (s.length * n > 5e7) fail('resulting string too large'); return s.repeat(n); },
    reverse: s => { s = aS(s, 1, 'reverse'); let o = ''; for (let i = s.length - 1; i >= 0; i--) o += s[i]; return o; },
    byte: (s, i, j) => { s = aS(s, 1, 'byte'); let a = at(aI(i, 2, 'byte', 1), s.length), b = j === undefined ? a : at(aI(j, 3, 'byte'), s.length); if (a < 1) a = 1; if (b > s.length) b = s.length; const o = []; for (let k = a; k <= b; k++) o.push(s.charCodeAt(k - 1)); return o; },
    char: (...a) => String.fromCharCode(...a.map((x, i) => { const c = aI(x, i + 1, 'char'); return c >= 0 && c <= 255 ? c : fail(`invalid argument #${i + 1} to 'char' (invalid value)`); })),
    format: (f, ...a) => format('format', aS(f, 1, 'format'), a),
    find: (s, p, i, pl) => strFind('find', s, p, i, pl, true),
    match: (s, p, i) => strFind('match', s, p, i, undefined, false),
    gmatch: (s, p) => {
      s = aS(s, 1, 'gmatch'); p = aS(p, 2, 'gmatch');
      let i = 0;
      return nat('', () => { for (; i <= s.length; i++) { const m = new Match(s, p), e = m.go(i, 0); if (e !== -1) { const from = i; i = e === i ? e + 1 : e; return m.caps(from, e, true); } } return N1; });
    },
    gsub: (s, p, r, max) => {
      s = aS(s, 1, 'gsub'); p = aS(p, 2, 'gsub');
      if (typeof r === 'number') r = num2str(r);
      if (!(typeof r === 'string' || r instanceof LuaTable || r instanceof LFn)) argErr(3, 'gsub', 'string/function/table', r);
      const anchor = p[0] === '^', lim = max === undefined ? Infinity : aI(max, 4, 'gsub');
      let i = 0, n = 0, o = '';
      while (n < lim) {
        const m = new Match(s, p), e = m.go(i, anchor ? 1 : 0);
        if (e !== -1) {
          n++;
          const w = s.slice(i, e);
          let v;
          if (typeof r === 'string') v = r.replace(/%([\s\S]?)/g, (_, d) => (d === '0' ? w : d >= '1' && d <= '9' ? tostr(m.get(+d - 1, i, e)) : d === '%' || (d && !/[A-Za-z0-9]/.test(d)) ? d : fail('invalid use of \'%\' in replacement string')));
          else if (r instanceof LuaTable) v = idx(r, m.get(0, i, e));
          else v = one(callSync(r, ...m.caps(i, e, true)));
          if (v === undefined || v === false) v = w; else if (typeof v === 'number') v = num2str(v); else if (typeof v !== 'string') fail(`invalid replacement value (a ${typeOf(v)})`);
          o += v;
        }
        if (e !== -1 && e > i) i = e; else if (i < s.length) o += s[i++]; else { i = s.length + 1; break; }
        if (anchor) break;
      }
      return [o + s.slice(i), n];
    },
    split: (s, sep) => { s = aS(s, 1, 'split'); sep = sep === undefined ? ',' : aS(sep, 2, 'split'); return mkT(s === '' && sep === '' ? [] : s.split(sep), null); },
    pack: (f, ...a) => {
      let o = '', n = 0;
      packFmt(aS(f, 1, 'pack'), (k, z, le, al) => {
        if (al > 1) while (o.length % al) o += '\0';
        if (k === 'x') { o += '\0'; return; }
        if (k === 'X') return;
        const v = a[n++], i = n + 1;
        const no = w => fail(`invalid argument #${i} to 'pack' (${w})`);
        if (k === 'i' || k === 'u') {
          const x = Math.trunc(aN(v, i, 'pack')), m = Math.pow(2, z * 8);
          if (z < 8 && k === 'i' && !(x >= -m / 2 && x < m / 2)) no('integer overflow');
          if (z < 8 && k === 'u' && !(x >= 0 && x < m)) no('unsigned overflow');
          o += intBytes(x, z, le);
        }
        else if (k === 'f' || k === 'd') o += fltBytes(aN(v, i, 'pack'), z, le);
        else { const s = aS(v, i, 'pack'); if (k === 's') { if (z < 4 && s.length >= Math.pow(2, z * 8)) no('string length does not fit in given size'); o += intBytes(s.length, z, le) + s; } else if (k === 'z') { if (s.includes('\0')) no('string contains zeros'); o += s + '\0'; } else { if (s.length > z) no('string longer than given size'); o += s.padEnd(z, '\0'); } }
      }, 'pack');
      return o;
    },
    unpack: (f, s, from) => {
      s = aS(s, 2, 'unpack');
      let i = at(aI(from, 3, 'unpack', 1), s.length) - 1;
      if (i < 0) i = 0;
      if (i > s.length) fail('invalid argument #3 to \'unpack\' (initial position out of string)');
      const o = [], need = z => { if (i + z > s.length) fail('invalid argument #2 to \'unpack\' (data string too short)'); };
      packFmt(aS(f, 1, 'unpack'), (k, z, le, al) => {
        if (al > 1) while (i % al) i++;
        if (k === 'x') { need(1); i++; return; }
        if (k === 'X') { need(0); return; }
        if (k === 'z') { const e = s.indexOf('\0', i); if (e < 0) fail('unfinished string for format \'z\''); o.push(s.slice(i, e)); i = e + 1; return; }
        need(z);
        if (k === 'i' || k === 'u') { o.push(bytesInt(s, i, z, le, k === 'i')); i += z; }
        else if (k === 'f' || k === 'd') { o.push(bytesFlt(s, i, z, le)); i += z; }
        else if (k === 's') { const n = bytesInt(s, i, z, le, false); i += z; need(n); o.push(s.substr(i, n)); i += n; }
        else { o.push(s.substr(i, z)); i += z; }
      }, 'unpack');
      o.push(i + 1);
      return o;
    },
    packsize: f => { let n = 0; packFmt(aS(f, 1, 'packsize'), (k, z, le, al) => { if (k === 's' || k === 'z') fail('variable-length format'); while (n % al) n++; n += z; if (n > 1073741824) fail('invalid argument #1 to \'packsize\' (format result too large)'); }, 'packsize'); return n; }
  };

  // ---------------------------------------------------------------- table
  const TAB = {
    insert: (t, ...r) => {
      aT(t, 1, 'insert');
      if (!r.length) fail('wrong number of arguments to \'insert\'');
      const n = t.a.length;
      if (r.length === 1) { t.set(n + 1, r[0]); return undefined; }
      const p = aI(r[0], 2, 'insert');
      if (t.fz) fail('attempt to modify a readonly table');
      if (p >= 1 && p <= n && r[1] !== undefined) t.a.splice(p - 1, 0, r[1]);
      else { if (p >= 1) for (let i = n; i >= p; i--) t.set(i + 1, t.get(i)); t.set(p, r[1]); }
      return undefined;
    },
    remove: (t, p) => {
      aT(t, 1, 'remove');
      const n = t.a.length, i = p === undefined ? n : aI(p, 2, 'remove');
      if (t.fz) fail('attempt to modify a readonly table');
      if (i >= 1 && i <= n) { const v = t.a[i - 1]; t.a.splice(i - 1, 1); let m = t.a.length; while (m > 0 && t.a[m - 1] === undefined) m--; t.a.length = m; return v === undefined ? N1 : v; }
      return undefined;          // (outside it: nothing taken out, nothing given back: Luau's tremove)
    },
    concat: (t, sep, i, j) => {
      aT(t, 1, 'concat');
      sep = sep === undefined ? '' : aS(sep, 2, 'concat');
      const a = aI(i, 3, 'concat', 1), b = aI(j, 4, 'concat', t.a.length), o = [];
      for (let k = a; k <= b; k++) { const v = t.get(k); if (typeof v === 'string') o.push(v); else if (typeof v === 'number') o.push(num2str(v)); else fail(`invalid value (${typeOf(v)}) at index ${k} in table for 'concat'`); }
      return o.join(sep);
    },
    sort: (t, f) => {
      aT(t, 1, 'sort');
      if (t.fz) fail('attempt to modify a readonly table');
      if (f !== undefined) aF(f, 2, 'sort');
      const a = t.a.slice();
      for (let i = 0; i < a.length; i++) if (a[i] === undefined) fail('attempt to compare nil with ' + typeOf(a[i + 1]));
      const L = f ? (x, y) => truthy(one(callSync(f, x, y))) : lt;
      const n = a.length;
      a.sort((x, y) => (L(x, y) ? -1 : L(y, x) ? 1 : 0));
      if (t.a.length !== n) fail('table modified during sorting');
      t.a = a;
      return undefined;
    },
    unpack: (t, i, j) => {
      aT(t, 1, 'unpack');
      const a = aI(i, 2, 'unpack', 1), b = aI(j, 3, 'unpack', t.a.length);
      if (b - a >= 1e5) fail('too many results to unpack');
      if (a === 1 && b === t.a.length) return t.a.slice();
      const o = [];
      for (let k = a; k <= b; k++) o.push(t.get(k));
      return o;
    },
    pack: (...a) => { const n = a.length, t = mkT(a, null); t.set('n', n); return t; },
    find: (t, v, i) => { aT(t, 1, 'find'); i = aI(i, 3, 'find', 1); if (i < 1) fail('invalid argument #3 to \'find\' (index out of range)'); for (let k = i; k <= 2147483647; k++) { const x = t.get(k); if (x === undefined) return N1; if (typeof x === 'object' && x !== null ? eq(v, x) : x === v) return k; } },
    clear: t => { aT(t, 1, 'clear'); if (t.fz) fail('attempt to modify a readonly table'); t.a = []; t.h = null; t.vs = null; return undefined; },
    create: (n, v) => { n = aI(n, 1, 'create'); if (n < 0 || n > 1e7) fail('size out of range'); const t = new LuaTable(); if (v !== undefined) t.a = new Array(n).fill(v); return t; },
    clone: t => { aT(t, 1, 'clone'); if (t.mt && t.mt.get('__metatable') !== undefined) fail('invalid argument #1 to \'clone\' (table has a protected metatable)'); const o = new LuaTable(); o.a = t.a.slice(); o.h = t.h ? new Map(t.h) : null; o.vs = t.vs ? new Map(t.vs) : null; o.mt = t.mt; return o; },
    freeze: t => { aT(t, 1, 'freeze'); if (t.fz) fail('invalid argument #1 to \'freeze\' (table is already frozen)'); if (t.mt && t.mt.get('__metatable') !== undefined) fail('invalid argument #1 to \'freeze\' (table has a protected metatable)'); t.fz = true; return t; },
    isfrozen: t => aT(t, 1, 'isfrozen').fz,
    move: (a, f, e, t, b) => {
      aT(a, 1, 'move'); f = aI(f, 2, 'move'); e = aI(e, 3, 'move'); t = aI(t, 4, 'move');
      const d = b === undefined ? a : aT(b, 5, 'move');
      if (e < f) return d;
      if (!(f > 0 || e < 2147483647 + f)) fail('invalid argument #3 to \'move\' (too many elements to move)');
      const n = e - f + 1;
      if (t > 2147483647 - n + 1) fail('invalid argument #4 to \'move\' (destination wrap around)');
      if (d.fz) fail('attempt to modify a readonly table');
      const most = Math.max(a.a.length + (a.h ? a.h.size : 0), d.a.length + (d.h ? d.h.size : 0));
      if (n > 32 && n / 2 > most) {
        // (a wide range with little in it: only what's there is looked at)
        const L = [], q = new Iter(1, a), out = [];
        while (q.step()) if (typeof q.k === 'number' && q.k % 1 === 0 && q.k >= f && q.k <= e) L.push([q.k - f + t, q.v]);
        const w = new Iter(1, d);
        while (w.step()) if (typeof w.k === 'number' && w.k % 1 === 0 && w.k >= t && w.k <= t + n - 1) out.push(w.k);
        for (const k of out) d.set(k, undefined);
        for (const [k, v] of L.sort((x, y) => x[0] - y[0])) d.set(k, v);
        return d;
      }
      { if (t > e || t <= f || d !== a) for (let i = 0; i <= e - f; i++) d.set(t + i, a.get(f + i)); else for (let i = e - f; i >= 0; i--) d.set(t + i, a.get(f + i)); }
      return d;
    },
    maxn: t => { aT(t, 1, 'maxn'); let m = t.a.length; if (t.h) for (const k of t.h.keys()) if (typeof k === 'number' && k > m) m = k; return m; },
    getn: t => aT(t, 1, 'getn').a.length,
    foreach: (t, f) => { aT(t, 1, 'foreach'); const q = new Iter(1, t); while (q.step()) { const r = one(callSync(f, q.k, q.v)); if (r !== undefined) return r; } return undefined; },
    foreachi: (t, f) => { aT(t, 1, 'foreachi'); for (let i = 1; i <= t.a.length; i++) { const r = one(callSync(f, i, t.a[i - 1])); if (r !== undefined) return r; } return undefined; }
  };

  // ---------------------------------------------------------------- math
  const PERM = [151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140, 36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120, 234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33, 88, 237, 149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71, 134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133, 230, 220, 105, 92, 41, 55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187, 208, 89, 18, 169, 200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3, 64, 52, 217, 226, 250, 124, 123, 5, 202, 38, 147, 118, 126, 255, 82, 85, 212, 207, 206, 59, 227, 47, 16, 58, 17, 182, 189, 28, 42, 223, 183, 170, 213, 119, 248, 152, 2, 44, 154, 163, 70, 221, 153, 101, 155, 167, 43, 172, 9, 129, 22, 39, 253, 19, 98, 108, 110, 79, 113, 224, 232, 178, 185, 112, 104, 218, 246, 97, 228, 251, 34, 242, 193, 238, 210, 144, 12, 191, 179, 162, 241, 81, 51, 145, 235, 249, 14, 239, 107, 49, 192, 214, 31, 181, 199, 106, 157, 184, 84, 204, 176, 115, 121, 50, 45, 127, 4, 150, 254, 138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243, 141, 128, 195, 78, 66, 215, 61, 156, 180, 151];
  const GRAD = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1]];
  function noise(x, y, z) {
    const F = Math.fround, far = q => { q = F(Math.abs(q) > 8388608 ? q % 256 : q); return Number.isFinite(q) ? q : 0; };
    x = far(x); y = far(y); z = far(z);
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), xi = X & 255, yi = Y & 255, zi = Z & 255, xf = F(x - X), yf = F(y - Y), zf = F(z - Z);
    const fade = t => F(F(F(t * t) * t) * F(F(t * F(F(t * 6) - 15)) + 10)), mix = (t, a, b) => F(a + F(t * F(b - a))), u = fade(xf), v = fade(yf), w = fade(zf), p = PERM;
    const g = (h, a, b, c) => { const q = GRAD[h & 15]; return F(F(q[0] * a + q[1] * b) + q[2] * c); };
    const a = p[xi] + yi & 255, aa = p[a] + zi & 255, ab = p[a + 1] + zi & 255, b = p[xi + 1] + yi & 255, ba = p[b] + zi & 255, bb = p[b + 1] + zi & 255;
    return mix(w, mix(v, mix(u, g(p[aa], xf, yf, zf), g(p[ba], xf - 1, yf, zf)), mix(u, g(p[ab], xf, yf - 1, zf), g(p[bb], xf - 1, yf - 1, zf))),
      mix(v, mix(u, g(p[aa + 1], xf, yf, zf - 1), g(p[ba + 1], xf - 1, yf, zf - 1)), mix(u, g(p[ab + 1], xf, yf - 1, zf - 1), g(p[bb + 1], xf - 1, yf - 1, zf - 1))));
  }
  /** a random number maker of its own (Random.new, math.randomseed): the same numbers for the same seed (not Roblox's own) */
  function rng(seed) {
    let a = seed >>> 0 ^ Math.floor(seed / 4294967296) * 0x9e3779b1 >>> 0;
    const u32 = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0; };
    return { next: () => (u32() * 2097152 + (u32() >>> 11)) / 9007199254740992, get a() { return a; }, set a(v) { a = v; } };
  }
  const M1 = (n, f) => x => f(aN(x, 1, n));
  let RND = rng(Math.floor(Math.random() * 4294967296));
  const MATH = {
    abs: M1('abs', Math.abs), acos: M1('acos', Math.acos), asin: M1('asin', Math.asin), atan: M1('atan', Math.atan), ceil: M1('ceil', Math.ceil), cos: M1('cos', Math.cos), cosh: M1('cosh', Math.cosh),
    deg: M1('deg', x => x * 180 / Math.PI), exp: M1('exp', Math.exp), floor: M1('floor', Math.floor), log10: M1('log10', Math.log10), rad: M1('rad', x => x * Math.PI / 180), sin: M1('sin', Math.sin), sinh: M1('sinh', Math.sinh),
    sqrt: M1('sqrt', Math.sqrt), tan: M1('tan', Math.tan), tanh: M1('tanh', Math.tanh), sign: M1('sign', x => (x > 0 ? 1 : x < 0 ? -1 : 0)), round: M1('round', x => { const r = Math.trunc(x); return Math.abs(x - r) >= 0.5 ? r + (x < 0 ? -1 : 1) : r; }),
    isnan: M1('isnan', x => x !== x), isinf: M1('isinf', x => x === Infinity || x === -Infinity), isfinite: M1('isfinite', x => Number.isFinite(x)),
    atan2: (y, x) => Math.atan2(aN(y, 1, 'atan2'), aN(x, 2, 'atan2')), pow: (a, b) => Math.pow(aN(a, 1, 'pow'), aN(b, 2, 'pow')), fmod: (a, b) => aN(a, 1, 'fmod') % aN(b, 2, 'fmod'),
    log: (x, b) => { x = aN(x, 1, 'log'); if (b === undefined) return Math.log(x); b = aN(b, 2, 'log'); return b === 2 ? Math.log2(x) : b === 10 ? Math.log10(x) : Math.log(x) / Math.log(b); },
    modf: x => { x = aN(x, 1, 'modf'); const i = Math.trunc(x); return [i, Number.isFinite(x) ? x - i : 0]; },
    frexp: x => { x = aN(x, 1, 'frexp'); if (x === 0 || !Number.isFinite(x)) return [x, 0]; let e = Math.max(-1023, Math.floor(Math.log2(Math.abs(x))) + 1), m = x * Math.pow(2, -e); while (Math.abs(m) < 0.5) { m *= 2; e--; } while (Math.abs(m) >= 1) { m /= 2; e++; } return [m, e]; },
    ldexp: (m, e) => aN(m, 1, 'ldexp') * Math.pow(2, aI(e, 2, 'ldexp')),
    max: (...a) => { let m = aN(a[0], 1, 'max'); for (let i = 1; i < a.length; i++) { const x = aN(a[i], i + 1, 'max'); if (x > m) m = x; } return m; },
    min: (...a) => { let m = aN(a[0], 1, 'min'); for (let i = 1; i < a.length; i++) { const x = aN(a[i], i + 1, 'min'); if (x < m) m = x; } return m; },
    clamp: (x, a, b) => { x = aN(x, 1, 'clamp'); a = aN(a, 2, 'clamp'); b = aN(b, 3, 'clamp'); if (!(a <= b)) fail('invalid argument #3 to \'clamp\' (max must be greater than or equal to min)'); return x < a ? a : x > b ? b : x; },
    lerp: (a, b, t) => { a = aN(a, 1, 'lerp'); b = aN(b, 2, 'lerp'); t = aN(t, 3, 'lerp'); return t === 1 ? b : a + (b - a) * t; },
    map: (x, a, b, c, d) => aN(c, 4, 'map') + (aN(x, 1, 'map') - aN(a, 2, 'map')) * (aN(d, 5, 'map') - c) / (aN(b, 3, 'map') - a),
    noise: (x, y, z) => noise(aN(x, 1, 'noise'), y === undefined ? 0 : aN(y, 2, 'noise'), z === undefined ? 0 : aN(z, 3, 'noise')),
    random: (...a) => {
      if (!a.length) return RND.next();
      let lo = 1, hi;
      if (a.length === 1) { hi = aI(a[0], 1, 'random'); if (hi < 1) fail('invalid argument #1 to \'random\' (interval is empty)'); }
      else if (a.length === 2) { lo = aI(a[0], 1, 'random'); hi = aI(a[1], 2, 'random'); if (lo > hi) fail('invalid argument #2 to \'random\' (interval is empty)'); } else fail('wrong number of arguments');
      return lo + Math.floor(RND.next() * (hi - lo + 1));
    },
    randomseed: s => { RND = rng(aN(s, 1, 'randomseed')); return undefined; }
  };

  // ---------------------------------------------------------------- bit32, utf8, os, coroutine, buffer
  const u32 = (v, i, f) => { const x = aN(v, i, f); return Number.isFinite(x) ? Number(BigInt.asUintN(32, BigInt(Math.trunc(x)))) : 0; };
  const field = (f, w, i, n) => { f = aI(f, i, n); w = aI(w, i + 1, n, 1); if (f < 0) fail(`invalid argument #${i} to '${n}' (field cannot be negative)`); if (w <= 0) fail(`invalid argument #${i + 1} to '${n}' (width must be positive)`); if (f + w > 32) fail('trying to access non-existent bits'); return [f, w === 32 ? 0xffffffff : (1 << w) - 1 >>> 0]; };
  const shl = (x, n) => (n < 0 ? shr(x, -n) : n > 31 ? 0 : x << n >>> 0), shr = (x, n) => (n < 0 ? shl(x, -n) : n > 31 ? 0 : x >>> n);
  const BIT = {
    band: (...a) => a.reduce((r, x, i) => (r & u32(x, i + 1, 'band')) >>> 0, 0xffffffff), bor: (...a) => a.reduce((r, x, i) => (r | u32(x, i + 1, 'bor')) >>> 0, 0), bxor: (...a) => a.reduce((r, x, i) => (r ^ u32(x, i + 1, 'bxor')) >>> 0, 0),
    bnot: x => ~u32(x, 1, 'bnot') >>> 0, btest: (...a) => a.reduce((r, x, i) => (r & u32(x, i + 1, 'btest')) >>> 0, 0xffffffff) !== 0,
    lshift: (x, n) => shl(u32(x, 1, 'lshift'), aI(n, 2, 'lshift')), rshift: (x, n) => shr(u32(x, 1, 'rshift'), aI(n, 2, 'rshift')),
    arshift: (x, n) => { x = u32(x, 1, 'arshift'); n = aI(n, 2, 'arshift'); return n < 0 ? shl(x, -n) : (x | 0) >> Math.min(31, n) >>> 0; },
    lrotate: (x, n) => { x = u32(x, 1, 'lrotate'); n = aI(n, 2, 'lrotate') & 31; return n ? (x << n | x >>> 32 - n) >>> 0 : x; }, rrotate: (x, n) => { x = u32(x, 1, 'rrotate'); n = aI(n, 2, 'rrotate') & 31; return n ? (x >>> n | x << 32 - n) >>> 0 : x; },
    extract: (x, f, w) => { const [a, m] = field(f, w, 2, 'extract'); return (u32(x, 1, 'extract') >>> a & m) >>> 0; },
    replace: (x, v, f, w) => { const [a, m] = field(f, w, 3, 'replace'); return (u32(x, 1, 'replace') & ~(m << a) | (u32(v, 2, 'replace') & m) << a) >>> 0; },
    countlz: x => Math.clz32(u32(x, 1, 'countlz')), countrz: x => { x = u32(x, 1, 'countrz'); return x === 0 ? 32 : 31 - Math.clz32(x & -x); },
    byteswap: x => { x = u32(x, 1, 'byteswap'); return (x << 24 | (x & 0xff00) << 8 | x >>> 8 & 0xff00 | x >>> 24) >>> 0; }
  };
  /** the character at byte i (0-based) of s: [its code, its bytes], or null */
  function u8at(s, i) {
    const c = s.charCodeAt(i), n = c < 0x80 ? 1 : c >= 0xc2 && c < 0xe0 ? 2 : c >= 0xe0 && c < 0xf0 ? 3 : c >= 0xf0 && c < 0xf5 ? 4 : 0;
    if (!n || i + n > s.length) return null;
    let v = n === 1 ? c : c & (n === 2 ? 31 : n === 3 ? 15 : 7);
    for (let j = 1; j < n; j++) { const d = s.charCodeAt(i + j); if ((d & 0xc0) !== 0x80) return null; v = v << 6 | d & 63; }
    if (v > 0x10ffff || (v >= 0xd800 && v < 0xe000) || (n > 1 && v < [0, 0, 0x80, 0x800, 0x10000][n])) return null;
    return [v, n];
  }
  const U8 = {
    char: (...a) => a.map((x, i) => { const c = aI(x, i + 1, 'char'); return c >= 0 && c <= 0x10ffff ? enc(String.fromCodePoint(c)) : fail(`invalid argument #${i + 1} to 'char' (value out of range)`); }).join(''),
    len: (s, i, j) => { s = aS(s, 1, 'len'); let a = at(aI(i, 2, 'len', 1), s.length) - 1, n = 0; const b = at(aI(j, 3, 'len', -1), s.length) - 1; if (a < 0 || a > s.length) fail('invalid argument #2 to \'len\' (initial position out of string)'); if (b >= s.length) fail('invalid argument #3 to \'len\' (final position out of string)'); while (a <= b) { const c = u8at(s, a); if (!c) return [undefined, a + 1]; a += c[1]; n++; } return n; },
    codepoint: (s, i, j) => { s = aS(s, 1, 'codepoint'); let a = at(aI(i, 2, 'codepoint', 1), s.length); const b = at(aI(j, 3, 'codepoint', a), s.length), o = []; if (a < 1) fail('invalid argument #2 to \'codepoint\' (out of range)'); if (b > s.length) fail('invalid argument #3 to \'codepoint\' (out of range)'); for (a--; a < b;) { const c = u8at(s, a); if (!c) fail('invalid UTF-8 code'); o.push(c[0]); a += c[1]; } return o; },
    codes: s => { s = aS(s, 1, 'codes'); return [nat('', (_, i) => { let a = i > 0 ? i - 1 + (u8at(s, i - 1) || [0, 1])[1] : 0; if (a >= s.length) return N1; const c = u8at(s, a); if (!c) fail('invalid UTF-8 code'); return [a + 1, c[0]]; }), s, 0]; },
    offset: (s, n, i) => {
      s = aS(s, 1, 'offset'); n = aI(n, 2, 'offset');
      const cont = k => (s.charCodeAt(k) & 0xc0) === 0x80;
      let p = at(aI(i, 3, 'offset', n >= 0 ? 1 : s.length + 1), s.length) - 1;
      if (p < 0 || p > s.length) fail('invalid argument #3 to \'offset\' (position out of range)');
      if (n === 0) { while (p > 0 && cont(p)) p--; return p + 1; }
      if (cont(p)) fail('initial position is a continuation byte');
      if (n < 0) { while (n < 0 && p > 0) { do p--; while (p > 0 && cont(p)); n++; } } else { n--; while (n > 0 && p < s.length) { do p++; while (cont(p)); n--; } }
      return n === 0 ? p + 1 : N1;
    },
    nfcnormalize: s => enc(dec(aS(s, 1, 'nfcnormalize')).normalize('NFC')), nfdnormalize: s => enc(dec(aS(s, 1, 'nfdnormalize')).normalize('NFD')),
    graphemes: (s, i, j) => {
      s = aS(s, 1, 'graphemes');
      const a = at(aI(i, 2, 'graphemes', 1), s.length), t = dec(s.slice(a - 1, at(aI(j, 3, 'graphemes', -1), s.length))), g = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter().segment(t)].map(x => x.segment) : [...t];
      let k = 0, at0 = a;
      return nat('', () => { if (k >= g.length) return N1; const n = enc(g[k++]).length, r = [at0, at0 + n - 1]; at0 += n; return r; });
    }
  };
  const p2 = n => String(n).padStart(2, '0'), DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const OS = {
    clock: () => clock() / 1000, difftime: (a, b) => aN(a, 1, 'difftime') - (b === undefined ? 0 : aN(b, 2, 'difftime')),
    time: t => {
      if (t === undefined) return Math.floor(Date.now() / 1000);
      aT(t, 1, 'time');
      const f = (k, d) => { const v = t.get(k); if (v === undefined) { if (d === undefined) fail(`field '${k}' missing in date table`); return d; } return Math.trunc(aN(v, 1, 'time')); };
      const s = Math.floor(Date.UTC(f('year'), f('month') - 1, f('day'), f('hour', 12), f('min', 0), f('sec', 0)) / 1000);
      return s >= 0 ? s : N1;
    },
    date: (f, t) => {
      f = f === undefined ? '%c' : aS(f, 1, 'date');
      if (t !== undefined && aN(t, 2, 'date') < 0 && f[0] !== '!') return N1;
      let d = new Date(t === undefined ? Date.now() : aN(t, 2, 'date') * 1000);
      if (f[0] === '!') f = f.slice(1); else d = new Date(d.getTime() - d.getTimezoneOffset() * 60000);          // (then read as UTC)
      const Y = d.getUTCFullYear(), day = Math.floor((d - Date.UTC(Y, 0, 1)) / 864e5) + 1, h = d.getUTCHours();
      if (f.startsWith('*t')) return mkT(null, ['year', Y, 'month', d.getUTCMonth() + 1, 'day', d.getUTCDate(), 'hour', h, 'min', d.getUTCMinutes(), 'sec', d.getUTCSeconds(), 'wday', d.getUTCDay() + 1, 'yday', day, 'isdst', false]);
      const one1 = c => {
        switch (c) {
          case 'a': return DAYS[d.getUTCDay()].slice(0, 3); case 'A': return DAYS[d.getUTCDay()]; case 'b': return MONTHS[d.getUTCMonth()].slice(0, 3); case 'B': return MONTHS[d.getUTCMonth()];
          case 'c': return `${one1('a')} ${one1('b')} ${String(d.getUTCDate()).padStart(2)} ${one1('X')} ${Y}`; case 'd': return p2(d.getUTCDate()); case 'H': return p2(h); case 'I': return p2(h % 12 || 12);
          case 'j': return String(day).padStart(3, '0'); case 'm': return p2(d.getUTCMonth() + 1); case 'M': return p2(d.getUTCMinutes()); case 'p': return h < 12 ? 'AM' : 'PM'; case 'S': return p2(d.getUTCSeconds());
          case 'w': return String(d.getUTCDay()); case 'x': case 'D': return `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${p2(Y % 100)}`; case 'X': case 'T': return `${p2(h)}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
          case 'y': return p2(Y % 100); case 'Y': return String(Y); case 'Z': return 'UTC'; case 'F': return `${Y}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; case '%': return '%';
        }
        return fail('invalid conversion specifier \'%' + c + '\'');
      };
      return f.replace(/%([\s\S]?)/g, (_, c) => one1(c));
    }
  };
  const rawEq = (a, b) => a === b || (type(a) === 'vector' && a.leq(b));
  const aH = (v, i, f) => (v instanceof Thread ? v : argErr(i, f, 'thread', v));
  const errOf = e => { if (e instanceof LuaError) return e; const why = jsErr(e); if (!why && Luau.debug) console.error(e); return new LuaError(why || 'internal error: ' + (e && e.message), 0); };
  const CO = {
    create: f => new Thread(aF(f, 1, 'create'), V.th && V.th.C),
    resume: natY('resume', function* (th, ...a) {
      aH(th, 1, 'resume');
      if (th.st !== 'suspended') return [false, th.st === 'dead' ? 'cannot resume dead coroutine' : `cannot resume ${th.st === 'running' ? 'running' : 'non-suspended'} coroutine`];
      let r, f = null;
      try { r = resume(th, a); if (th.st === 'dead') f = fins(th, 'finished', r); r = [true].concat(r); } catch (e) { const x = errOf(e); if (x.fatal) throw x; f = fins(th, 'error', [x.value]); r = [false, x.value]; }
      if (f) try { yield* f.g(); } catch (e) { const x = errOf(e); if (x.fatal) throw x; return [false, x.value]; }
      return r;
    }),
    status: th => aH(th, 1, 'status').st,
    wrap: f => { const th = new Thread(aF(f, 1, 'wrap'), V.th && V.th.C); return nat('', (...a) => { const no = () => { if (th.fin !== null && th.st === 'dead') { th.fin = null; fail('cannot run finalizers from a wrapped coroutine', 0); } }; let r; try { r = resume(th, a); } catch (e) { no(); throw e; } no(); return r; }); },
    running: () => V.th || undefined, isyieldable: () => V.th !== null && V.s === 0,
    close: natY('close', function* (th) {
      aH(th, 1, 'close');
      if (th.st === 'running' || th.st === 'normal') fail(`cannot close ${th.st} coroutine`);
      const e = th.err, f = e ? null : fins(th, 'cancelled', []);
      close(th); th.err = null;
      if (f) try { yield* f.g(); } catch (x) { const y = errOf(x); if (y.fatal) throw y; return [false, y.value]; }
      return e ? [false, errOf(e).value] : true;
    }),
    finally: (th, f) => { aH(th, 1, 'finally'); if (f === undefined) fail('missing argument #2'); if (th.st === 'dead') fail('cannot register a finalizer on dead coroutine', 0); (th.fin || (th.fin = [])).push(f); return undefined; }
  };
  class LBuf { constructor(n) { this.b = new Uint8Array(n); this.d = new DataView(this.b.buffer); } }
  const aB = (v, f) => (v instanceof LBuf ? v : argErr(1, f, 'buffer', v)), inB = (b, o, n, f) => { o = aI(o, 2, f); if (o < 0 || o + n > b.b.length) fail('buffer access out of bounds'); return o; };
  const BUF = {
    create: n => { n = aI(n, 1, 'create'); if (n < 0 || n > 1 << 28) fail('invalid argument #1 to \'create\' (size)'); return new LBuf(n); },
    fromstring: s => { s = aS(s, 1, 'fromstring'); const b = new LBuf(s.length); for (let i = 0; i < s.length; i++) b.b[i] = s.charCodeAt(i); return b; },
    tostring: b => { b = aB(b, 'tostring'); let s = ''; for (const c of b.b) s += String.fromCharCode(c); return s; }, len: b => aB(b, 'len').b.length,
    readstring: (b, o, n) => { b = aB(b, 'readstring'); n = aI(n, 3, 'readstring'); if (n < 0) fail('invalid argument #3 to \'readstring\' (size)'); o = inB(b, o, n, 'readstring'); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b.b[o + i]); return s; },
    writestring: (b, o, s, n) => { b = aB(b, 'writestring'); s = aS(s, 3, 'writestring'); n = aI(n, 4, 'writestring', s.length); if (n < 0) fail('invalid argument #4 to \'writestring\' (count)'); if (n > s.length) fail('string length overflow'); o = inB(b, o, n, 'writestring'); for (let i = 0; i < n; i++) b.b[o + i] = s.charCodeAt(i); return undefined; },
    copy: (t, o, s, so, n) => { t = aB(t, 'copy'); s = s instanceof LBuf ? s : argErr(3, 'copy', 'buffer', s); so = aI(so, 4, 'copy', 0); n = aI(n, 5, 'copy', s.b.length - so); if (n < 0 || so < 0 || so + n > s.b.length) fail('buffer access out of bounds'); o = inB(t, o, n, 'copy'); t.b.set(s.b.slice(so, so + n), o); return undefined; },
    fill: (b, o, v, n) => { b = aB(b, 'fill'); n = aI(n, 4, 'fill', b.b.length - aI(o, 2, 'fill')); o = inB(b, o, n, 'fill'); b.b.fill(aI(v, 3, 'fill') & 255, o, o + n); return undefined; }
  };
  // (bits o to o + n of it, the first bit of a byte its lowest: up to 32 of them)
  const bitsAt = (b, o, n, f) => { b = aB(b, f); o = aI(o, 2, f); n = aI(n, 3, f); if (o < 0) fail('buffer access out of bounds'); if (n < 0 || n > 32) fail('bit count is out of range of [0; 32]'); if (o + n > b.b.length * 8) fail('buffer access out of bounds'); return [b.b, o, n]; };
  BUF.readbits = (b, o, n) => { [b, o, n] = bitsAt(b, o, n, 'readbits'); let v = 0, k = 1; for (let i = 0; i < n; i++, k *= 2) if (b[o + i >> 3] >> (o + i & 7) & 1) v += k; return v; };
  BUF.writebits = (b, o, n, v) => { [b, o, n] = bitsAt(b, o, n, 'writebits'); v = u32(v, 4, 'writebits'); for (let i = 0; i < n; i++) { const at0 = o + i >> 3, m = 1 << (o + i & 7); if (v >>> i & 1) b[at0] |= m; else b[at0] &= ~m; } return undefined; };
  for (const [n, z, G] of [['i8', 1, 'Int8'], ['u8', 1, 'Uint8'], ['i16', 2, 'Int16'], ['u16', 2, 'Uint16'], ['i32', 4, 'Int32'], ['u32', 4, 'Uint32'], ['f32', 4, 'Float32'], ['f64', 8, 'Float64']]) {
    BUF['read' + n] = (b, o) => { b = aB(b, 'read' + n); return b.d['get' + G](inB(b, o, z, 'read' + n), true); };
    BUF['write' + n] = (b, o, v) => { b = aB(b, 'write' + n); const x = aN(v, 3, 'write' + n); b.d['set' + G](inB(b, o, z, 'write' + n), n[0] === 'f' ? x : Number(BigInt.asIntN(32, BigInt(Math.trunc(Number.isFinite(x) ? x : 0)))), true); return undefined; };
  }

  // ---------------------------------------------------------------- the rest
  const NEXT = nat('next', (t, k) => { const r = aT(t, 1, 'next').next(k); return r === undefined ? N1 : r; });
  const INEXT = nat('ipairs', (t, i) => { const v = idx(t, i + 1); return v === undefined ? N1 : [i + 1, v]; });
  /** a table as Output shows it, print({}) */
  function show(v, d, seen) {
    if (!(v instanceof LuaTable) || (v.mt !== null && v.mt.get('__tostring') !== undefined)) return d && typeof v === 'string' ? `"${v}"` : tostr(v);
    if (seen.has(v)) return '*** cycle table reference detected ***';
    const L = [], q = new Iter(1, v), pad = '   '.repeat(d + 1);
    if (d > 6) return '{...}';
    seen.add(v);
    while (q.step()) { if (L.length > 200) { L.push(pad + '...'); break; } L.push(`${pad}[${typeof q.k === 'string' ? `"${q.k}"` : show(q.k, 9, seen)}] = ${show(q.v, d + 1, seen)}`); }
    seen.delete(v);
    return L.length ? '{\n' + L.join(',\n') + '\n' + '   '.repeat(d) + '}' : '{}';
  }
  const say2 = a => a.map(v => show(v, 0, new Set())).join(' ');
  const lib = (o, f, extra) => { const t = new LuaTable(); for (const k of Object.keys(o)) t.set(k, o[k] instanceof LFn ? o[k] : f(k, o[k])); if (extra) for (const k of Object.keys(extra)) t.set(k, extra[k]); t.fz = true; return t; };
  const Str = lib(STR, nat);
  CO.yield = natY('yield', function* (...a) { return yield a; });
  /** the globals every script has, but Roblox's: a Map. out(kind, text, chunk, line): what print and warn say ('print', 'warn') */
  function std(out) {
    const G = new Map(Object.entries({
      string: Str, table: lib(TAB, nat), math: lib(MATH, nat, { pi: Math.PI, huge: Infinity, nan: NaN, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, sqrt2: Math.SQRT2, tau: Math.PI * 2 }), bit32: lib(BIT, nat), utf8: lib(U8, nat, { charpattern: '[\0-\x7f\xc2-\xf4][\x80-\xbf]*' }), os: lib(OS, nat), coroutine: lib(CO, nat), buffer: lib(BUF, nat),
      debug: lib(DBG, nat),
      _VERSION: 'Luau'
    }));
    const F = {
      print: (...a) => { out('print', dec(say2(a)), V.C, V.p); return undefined; }, warn: (...a) => { out('warn', dec(say2(a)), V.C, V.p); return undefined; },
      error: (m, l) => fail(m, l === undefined ? 1 : aI(l, 2, 'error')),
      assert: (...a) => { if (!a.length) fail('missing argument #1'); if (truthy(a[0])) return a; return fail(a.length > 1 ? a[1] : 'assertion failed!', a.length > 1 ? 0 : 1); },
      type: function (v) { return arguments.length ? type(v) : fail('missing argument #1'); }, typeof: function (v) { return arguments.length ? typeOf(v) : fail('missing argument #1'); }, tostring: function (v) { return arguments.length ? tostr(v) : fail('missing argument #1'); },
      tonumber: function (v, b) {
        if (!arguments.length) fail('missing argument #1');
        if (b === undefined || b === 10) { if (typeof v === 'number') return v; const n = typeof v === 'string' ? str2num(v) : undefined; return n === undefined ? N1 : n; }
        b = aI(b, 2, 'tonumber');
        if (b < 2 || b > 36) fail('invalid argument #2 to \'tonumber\' (base out of range)');
        const s = aS(v, 1, 'tonumber').trim().toLowerCase().replace(b === 16 ? /^([+-]?)0x/ : /^$/, '$1'), neg0 = s[0] === '-', d = s.replace(/^[+-]/, '');
        if (!d) return N1;
        let n = 0;
        for (const c of d) { const x = parseInt(c, 36); if (!(x < b)) return N1; n = n * b + x; }
        return neg0 ? -n : n;
      },
      select: (n, ...a) => { if (n === '#') return a.length; n = aI(n, 1, 'select'); if (n < 0) n = a.length + n + 1; if (n < 1) fail('invalid argument #1 to \'select\' (index out of range)'); return a.slice(n - 1); },
      rawget: (t, k) => { const v = aT(t, 1, 'rawget').get(k); return v === undefined ? N1 : v; }, rawset: (t, k, v) => { aT(t, 1, 'rawset').set(k, v); return t; }, rawequal: function (a, b) { return arguments.length > 1 ? rawEq(a, b) : fail(`missing argument #${arguments.length + 1}`); }, rawlen: t => (typeof t === 'string' ? t.length : t instanceof LuaTable ? t.a.length : fail('invalid argument #1 to \'rawlen\' (table or string expected)')),
      setmetatable: (t, m) => {
        aT(t, 1, 'setmetatable');
        if (m !== undefined) aT(m, 2, 'setmetatable');
        if (t.mt && t.mt.get('__metatable') !== undefined) fail('cannot change a protected metatable');
        if (t.fz) fail('attempt to modify a readonly table');
        t.mt = m === undefined ? null : m;
        return t;
      },
      getmetatable: function (v) { if (!arguments.length) fail('missing argument #1'); if (typeof v === 'string') return 'The metatable is locked'; const m = mtOf(v); if (m === null) return v !== undefined && v !== null && typeof v === 'object' && v.rtype ? 'The metatable is locked' : N1; const p = m.get('__metatable'); return p !== undefined ? p : m; },
      pairs: t => { const h = meta(t, '__iter'); if (h !== undefined) return callSync(h, t); return [NEXT, aT(t, 1, 'pairs'), undefined]; }, ipairs: t => { if (t === undefined) argErr(1, 'ipairs', 'table', t); return [INEXT, t, 0]; },
      newproxy: m => { const o = { mt: null, rtype: undefined }; if (m === true) o.mt = new LuaTable(); return o; }, collectgarbage: () => 0, gcinfo: () => 0
    };
    for (const k of Object.keys(F)) G.set(k, nat(k, F[k]));
    G.set('next', NEXT);
    G.set('unpack', G.get('table').get('unpack'));
    G.set('pcall', natY('pcall', function* pcall(f, ...a) { try { f = fn(f); const r = f.n !== null ? f.n(...a) : yield* f.g(...a); return [true].concat(all(r)); } catch (e) { const x = errOf(e); if (x.fatal) throw x; if (x.lv === 1 && !x.tb.length) x.lv = 0; return [false, x.value]; } }));
    G.set('xpcall', natY('xpcall', function* xpcall(f, h, ...a) {
      aF(h, 2, 'xpcall');
      try { f = fn(f); const r = f.n !== null ? f.n(...a) : yield* f.g(...a); return [true].concat(all(r)); } catch (e) {
        const x = errOf(e), q = x.tb[0], was = V.eb;
        if (x.fatal) throw x;
        if (q) { V.C = q[0]; V.p = q[1]; }
        V.eb = x.tb;
        try { return [false, one(callSync(h, x.value))]; } catch (e2) { const y = errOf(e2); if (y.fatal) throw y; return [false, 'error in error handling']; } finally { V.eb = was; }
      }
    }));
    return G;
  }

  return { BUF, fins, frames, jsErr, enc, dec, LuaError, LuaTable, LFn, LBuf, Thread, SyntaxErr, V, NONE, N1, NEXT, nat, natY, lex, parse, compile, std, lib, fn, callSync, resume, close, fail, argErr, aN, aI, aS, aT, aF, idx, set, meth, mkT, one, all, eq, truthy, type, typeOf, tostr, num2str, str2num, show: v => show(v, 0, new Set()), rng, noise, clock, errOf, KW, debug: false };
})();
if (typeof module !== 'undefined') module.exports = Luau;
