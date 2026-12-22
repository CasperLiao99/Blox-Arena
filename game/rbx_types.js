/* =====================================================================
   rbx_types.js — Roblox's own kinds of value, for the Map Studio's scripts
   (their ask, 2026-12-22: "script use Lua the same as roblox studio"):
   Vector3, Vector2, CFrame, Color3, BrickColor, UDim, UDim2, Rect, Ray,
   Region3, NumberRange, NumberSequence, ColorSequence, TweenInfo, Font,
   Random, DateTime, RaycastParams, OverlapParams and Enum. Each knows its
   members, its methods, what + - * / do with it, and how tostring() says it
   (luau.js: lget, lmeth, lop, leq, lstr). Their numbers are kept as Roblox
   keeps them (32 bits: Vector3.new(0.1, 0, 0).X prints 0.10000000149011612).
   No page in here: the server runs it too. The objects (Instance) are
   rbx.js's. Lengths are in studs in here, always.
   ===================================================================== */
'use strict';

const RbxT = ((L, D) => {
  const { LuaTable, nat, fail, argErr, aN, aI, aS, mkT, typeOf } = L;
  /** a number in these as Roblox writes it: C's %.9g, a float's nine digits (0.800000012, where a plain number's 0.800000011920929);
      a Color3's: six */
  const num2str = (n, p = 9) => {
    if (!Number.isFinite(n)) return L.num2str(n);
    if (n === 0) return Object.is(n, -0) ? '-0' : '0';
    const bare = s => (s.includes('.') ? s.replace(/\.?0+$/, '') : s), [m, x] = n.toExponential(p - 1).split('e'), e = +x;
    return e < -4 || e >= p ? `${bare(m)}e${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')}` : bare(n.toFixed(p - 1 - e));
  };
  const fr = Math.fround, PI = Math.PI, EPS = 1e-6;

  /** a kind of value: G its members (each worked out from it), M its methods */
  class DT {
    lget(k) {
      const c = this.constructor, g = c.G[k];
      if (g !== undefined) return g(this);
      const m = c.M[k];
      return m !== undefined ? m : fail(`${typeof k === 'string' ? k : L.tostr(k)} is not a valid member of ${this.rtype}`);
    }
    lset(k) { fail(this.constructor.G[k] ? `${k} cannot be assigned to` : `${typeof k === 'string' ? k : L.tostr(k)} is not a valid member of ${this.rtype}`); }
    lmeth(k) { const m = this.constructor.M[k]; return m !== undefined ? m : fail(`${k} is not a valid member of ${this.rtype}`); }
  }
  /** a class's members and methods (null-prototype: no name is there by accident) */
  function kind(C, name, G, M) {
    C.prototype.rtype = name;
    C.G = Object.assign(Object.create(null), G);
    C.M = Object.create(null);
    for (const k of Object.keys(M || {})) C.M[k] = nat(k, (s, ...a) => (s instanceof C ? M[k](s, ...a) : fail(`Expected ':' not '.' calling member function ${k}`)));
  }
  const libOf = (o, extra) => { const t = new LuaTable(); for (const k of Object.keys(o)) t.set(k, nat(k, o[k])); for (const k of Object.keys(extra || {})) t.set(k, extra[k]); t.fz = true; return t; };
  /** an argument that must be a C */
  const is = (C, name) => (v, i, f) => (v instanceof C ? v : argErr(i, f, name, v));
  const nD = (v, i, f, d) => (v === undefined ? d : aN(v, i, f));

  // ---------------------------------------------------------------- Vector3
  class V3 extends DT {
    constructor(x, y, z) { super(); this.x = fr(x); this.y = fr(y); this.z = fr(z); }
    vkey() { return this.x + ',' + this.y + ',' + this.z; }
    leq(b) { return b instanceof V3 && this.x === b.x && this.y === b.y && this.z === b.z; }
    lstr() { return `${num2str(this.x)}, ${num2str(this.y)}, ${num2str(this.z)}`; }
    lop(op, a, b) {
      if (op === 'unm') return new V3(-this.x, -this.y, -this.z);
      const A = a instanceof V3, B = b instanceof V3;
      if (A && B) {
        switch (op) {
          case 'add': return new V3(a.x + b.x, a.y + b.y, a.z + b.z);
          case 'sub': return new V3(a.x - b.x, a.y - b.y, a.z - b.z);
          case 'mul': return new V3(a.x * b.x, a.y * b.y, a.z * b.z);
          case 'div': return new V3(a.x / b.x, a.y / b.y, a.z / b.z);
          case 'idiv': return new V3(Math.floor(a.x / b.x), Math.floor(a.y / b.y), Math.floor(a.z / b.z));
        }
        return undefined;
      }
      if (A && typeof b === 'number') {
        if (op === 'mul') return new V3(a.x * b, a.y * b, a.z * b);
        if (op === 'div') return new V3(a.x / b, a.y / b, a.z / b);
        if (op === 'idiv') return new V3(Math.floor(a.x / b), Math.floor(a.y / b), Math.floor(a.z / b));
      }
      if (B && typeof a === 'number') {
        if (op === 'mul') return new V3(a * b.x, a * b.y, a * b.z);
        if (op === 'div') return new V3(a / b.x, a / b.y, a / b.z);
        if (op === 'idiv') return new V3(Math.floor(a / b.x), Math.floor(a / b.y), Math.floor(a / b.z));
      }
      return undefined;
    }
    len() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
    dot(b) { return this.x * b.x + this.y * b.y + this.z * b.z; }
    cross(b) { return new V3(this.y * b.z - this.z * b.y, this.z * b.x - this.x * b.z, this.x * b.y - this.y * b.x); }
    unit() { const l = this.len(); return new V3(this.x / l, this.y / l, this.z / l); }
    add(b) { return new V3(this.x + b.x, this.y + b.y, this.z + b.z); }
    sub(b) { return new V3(this.x - b.x, this.y - b.y, this.z - b.z); }
    mul(n) { return new V3(this.x * n, this.y * n, this.z * n); }
  }
  const aV3 = is(V3, 'Vector3');
  const each3 = f => (a, ...r) => { let { x, y, z } = a; for (let i = 0; i < Math.max(1, r.length); i++) { const b = r.length ? aV3(r[i], i + 1, '') : a; x = f(x, b.x); y = f(y, b.y); z = f(z, b.z); } return new V3(x, y, z); };
  const sign = n => (n > 0 ? 1 : n < 0 ? -1 : 0);
  const V3G = { X: v => v.x, Y: v => v.y, Z: v => v.z, Magnitude: v => fr(v.len()), Unit: v => v.unit() };
  kind(V3, 'Vector3', Object.assign({ x: V3G.X, y: V3G.Y, z: V3G.Z, magnitude: V3G.Magnitude, unit: V3G.Unit }, V3G), {
    Dot: (a, b) => fr(a.dot(aV3(b, 1, 'Dot'))), Cross: (a, b) => a.cross(aV3(b, 1, 'Cross')),
    Lerp: (a, b, t) => { aV3(b, 1, 'Lerp'); t = aN(t, 2, 'Lerp'); return new V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); },
    FuzzyEq: (a, b, e) => { aV3(b, 1, 'FuzzyEq'); e = nD(e, 2, 'FuzzyEq', 1e-5); const d = a.sub(b); return d.dot(d) <= e * e * (1 + Math.max(a.dot(a), b.dot(b))); },
    Angle: (a, b, ax) => { aV3(b, 1, 'Angle'); const c = a.cross(b), t = Math.atan2(c.len(), a.dot(b)); return fr(ax !== undefined && c.dot(aV3(ax, 2, 'Angle')) < 0 ? -t : t); },
    Max: each3(Math.max), Min: each3(Math.min), Abs: a => new V3(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)), Ceil: a => new V3(Math.ceil(a.x), Math.ceil(a.y), Math.ceil(a.z)),
    Floor: a => new V3(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z)), Sign: a => new V3(sign(a.x), sign(a.y), sign(a.z))
  });
  const v3 = (x, y, z) => new V3(x, y, z), O3 = v3(0, 0, 0), UP = v3(0, 1, 0);

  // ---------------------------------------------------------------- Vector2
  class V2 extends DT {
    constructor(x, y) { super(); this.x = fr(x); this.y = fr(y); }
    leq(b) { return b instanceof V2 && this.x === b.x && this.y === b.y; }
    lstr() { return `${num2str(this.x)}, ${num2str(this.y)}`; }
    lop(op, a, b) {
      if (op === 'unm') return new V2(-this.x, -this.y);
      const A = a instanceof V2, B = b instanceof V2, f = { add: (p, q) => p + q, sub: (p, q) => p - q, mul: (p, q) => p * q, div: (p, q) => p / q, idiv: (p, q) => Math.floor(p / q) }[op];
      if (!f) return undefined;
      if (A && B) return new V2(f(a.x, b.x), f(a.y, b.y));
      if (op === 'add' || op === 'sub') return undefined;
      if (A && typeof b === 'number') return new V2(f(a.x, b), f(a.y, b));
      if (B && typeof a === 'number' && op !== 'idiv') return new V2(f(a, b.x), f(a, b.y));
      return undefined;
    }
    len() { return Math.sqrt(this.x * this.x + this.y * this.y); }
  }
  const aV2 = is(V2, 'Vector2');
  const each2 = f => (a, ...r) => { let { x, y } = a; r.forEach((b, i) => { aV2(b, i + 1, ''); x = f(x, b.x); y = f(y, b.y); }); return new V2(x, y); };
  const V2G = { X: v => v.x, Y: v => v.y, Magnitude: v => fr(v.len()), Unit: v => { const l = v.len(); return new V2(v.x / l, v.y / l); } };
  kind(V2, 'Vector2', Object.assign({ x: V2G.X, y: V2G.Y, magnitude: V2G.Magnitude, unit: V2G.Unit }, V2G), {
    Dot: (a, b) => { aV2(b, 1, 'Dot'); return fr(a.x * b.x + a.y * b.y); }, Cross: (a, b) => { aV2(b, 1, 'Cross'); return fr(a.x * b.y - a.y * b.x); },
    Lerp: (a, b, t) => { aV2(b, 1, 'Lerp'); t = aN(t, 2, 'Lerp'); return new V2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); },
    FuzzyEq: (a, b, e) => { aV2(b, 1, 'FuzzyEq'); e = nD(e, 2, 'FuzzyEq', 1e-5); return Math.hypot(a.x - b.x, a.y - b.y) <= e * (1 + a.len()); },
    Angle: (a, b, sg) => { aV2(b, 1, 'Angle'); const t = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y); return fr(sg === true ? t : Math.abs(t)); },
    Max: each2(Math.max), Min: each2(Math.min), Abs: a => new V2(Math.abs(a.x), Math.abs(a.y)), Ceil: a => new V2(Math.ceil(a.x), Math.ceil(a.y)), Floor: a => new V2(Math.floor(a.x), Math.floor(a.y)),
    Sign: a => new V2(sign(a.x), sign(a.y))
  });
  const v2 = (x, y) => new V2(x, y);

  // ---------------------------------------------------------------- CFrame: a place (x, y, z) and a turn (m: the rows of a 3 x 3)
  const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  class CF extends DT {
    constructor(x, y, z, m) { super(); this.x = fr(x); this.y = fr(y); this.z = fr(z); this.m = m === undefined || m === ID ? ID : m.map(fr); }
    leq(b) { return b instanceof CF && this.x === b.x && this.y === b.y && this.z === b.z && this.m.every((n, i) => n === b.m[i]); }
    lstr() { return [this.x, this.y, this.z, ...this.m].map(n => num2str(n)).join(', '); }
    lop(op, a, b) {
      if (!(a instanceof CF)) return undefined;
      if (op === 'mul') { if (b instanceof CF) return a.mul(b); if (b instanceof V3) return a.pt(b); }
      if ((op === 'add' || op === 'sub') && b instanceof V3) { const s = op === 'add' ? 1 : -1; return new CF(a.x + s * b.x, a.y + s * b.y, a.z + s * b.z, a.m); }
      return undefined;
    }
    mul(b) {
      const m = this.m, n = b.m;
      if (n === ID) return new CF(this.x + m[0] * b.x + m[1] * b.y + m[2] * b.z, this.y + m[3] * b.x + m[4] * b.y + m[5] * b.z, this.z + m[6] * b.x + m[7] * b.y + m[8] * b.z, m);
      return new CF(this.x + m[0] * b.x + m[1] * b.y + m[2] * b.z, this.y + m[3] * b.x + m[4] * b.y + m[5] * b.z, this.z + m[6] * b.x + m[7] * b.y + m[8] * b.z,
        [m[0] * n[0] + m[1] * n[3] + m[2] * n[6], m[0] * n[1] + m[1] * n[4] + m[2] * n[7], m[0] * n[2] + m[1] * n[5] + m[2] * n[8],
          m[3] * n[0] + m[4] * n[3] + m[5] * n[6], m[3] * n[1] + m[4] * n[4] + m[5] * n[7], m[3] * n[2] + m[4] * n[5] + m[5] * n[8],
          m[6] * n[0] + m[7] * n[3] + m[8] * n[6], m[6] * n[1] + m[7] * n[4] + m[8] * n[7], m[6] * n[2] + m[7] * n[5] + m[8] * n[8]]);
    }
    /** a vector turned as it is; a point of its own frame in the world */
    vec(v) { const m = this.m; return new V3(m[0] * v.x + m[1] * v.y + m[2] * v.z, m[3] * v.x + m[4] * v.y + m[5] * v.z, m[6] * v.x + m[7] * v.y + m[8] * v.z); }
    pt(v) { const m = this.m; return new V3(this.x + m[0] * v.x + m[1] * v.y + m[2] * v.z, this.y + m[3] * v.x + m[4] * v.y + m[5] * v.z, this.z + m[6] * v.x + m[7] * v.y + m[8] * v.z); }
    ivec(v) { const m = this.m; return new V3(m[0] * v.x + m[3] * v.y + m[6] * v.z, m[1] * v.x + m[4] * v.y + m[7] * v.z, m[2] * v.x + m[5] * v.y + m[8] * v.z); }
    ipt(v) { return this.ivec({ x: v.x - this.x, y: v.y - this.y, z: v.z - this.z }); }
    inv() { const m = this.m, p = this.ivec({ x: -this.x, y: -this.y, z: -this.z }); return new CF(p.x, p.y, p.z, m === ID ? ID : [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); }
    pos() { return new V3(this.x, this.y, this.z); }
    rot() { return new CF(0, 0, 0, this.m); }
    at(p) { return new CF(p.x, p.y, p.z, this.m); }
    look() { return new V3(-this.m[2], -this.m[5], -this.m[8]); }
    right() { return new V3(this.m[0], this.m[3], this.m[6]); }
    up() { return new V3(this.m[1], this.m[4], this.m[7]); }
    /** its turn as angles (radians): Y, then X, then Z (Orientation's), or X, then Y, then Z */
    yxz() { const m = this.m, s = Math.max(-1, Math.min(1, -m[5])); return Math.abs(s) > 0.9999999 ? [Math.asin(s), Math.atan2(-m[6], m[0]), 0] : [Math.asin(s), Math.atan2(m[2], m[8]), Math.atan2(m[3], m[4])]; }
    xyz() { const m = this.m, s = Math.max(-1, Math.min(1, m[2])); return Math.abs(s) > 0.9999999 ? [Math.atan2(m[7], m[4]), Math.asin(s), 0] : [Math.atan2(-m[5], m[8]), Math.asin(s), Math.atan2(-m[1], m[0])]; }
    /** its turn as a quaternion [x, y, z, w] */
    quat() {
      const m = this.m, t = m[0] + m[4] + m[8];
      let s, q;
      if (t > 0) { s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
      else if (m[0] > m[4] && m[0] > m[8]) { s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
      else if (m[4] > m[8]) { s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
      else { s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; }
      return q;
    }
    axisAngle() { const q = this.quat(), l = Math.hypot(q[0], q[1], q[2]); return l < 1e-7 ? [v3(1, 0, 0), 0] : [v3(q[0] / l, q[1] / l, q[2] / l), 2 * Math.atan2(l, q[3])]; }
    lerp(b, t) {
      const p = [this.x + (b.x - this.x) * t, this.y + (b.y - this.y) * t, this.z + (b.z - this.z) * t];
      if (this.m === b.m) return new CF(p[0], p[1], p[2], this.m);
      if (t === 0) return this;
      if (t === 1) return b;
      const c = this.rot().inv().mul(b.rot()), [ax, an] = c.axisAngle(), r = this.rot().mul(ofAxis(ax, (an > PI ? an - 2 * PI : an) * t));
      return new CF(p[0], p[1], p[2], r.m);
    }
  }
  const aCF = is(CF, 'CFrame');
  const ofYXZ = (x, y, z) => { const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z); return new CF(0, 0, 0, [c * e + d * b * f, -c * f + d * b * e, d * a, a * f, a * e, -b, -d * e + c * b * f, d * f + c * b * e, c * a]); };
  const ofXYZ = (x, y, z) => { const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z); return new CF(0, 0, 0, [c * e, -c * f, d, a * f + b * d * e, a * e - b * d * f, -b * c, b * f - a * d * e, b * e + a * d * f, a * c]); };
  function ofAxis(v, a) {
    const l = v.len();
    if (!(l > 0)) return new CF(0, 0, 0, ID);
    const x = v.x / l, y = v.y / l, z = v.z / l, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    return new CF(0, 0, 0, [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]);
  }
  function ofQuat(x, y, z, q0, q1, q2, q3) {
    const l = Math.hypot(q0, q1, q2, q3);
    if (!(l > 0)) return new CF(x, y, z, ID);
    q0 /= l; q1 /= l; q2 /= l; q3 /= l;
    return new CF(x, y, z, [1 - 2 * (q1 * q1 + q2 * q2), 2 * (q0 * q1 - q2 * q3), 2 * (q0 * q2 + q1 * q3), 2 * (q0 * q1 + q2 * q3), 1 - 2 * (q0 * q0 + q2 * q2), 2 * (q1 * q2 - q0 * q3), 2 * (q0 * q2 - q1 * q3), 2 * (q1 * q2 + q0 * q3), 1 - 2 * (q0 * q0 + q1 * q1)]);
  }
  /** at p, its front (-Z) along d, up as near to u as it can be */
  function facing(p, d, u) {
    let l = d.len();
    if (!(l > 0)) return new CF(p.x, p.y, p.z, ID);
    const k = v3(-d.x / l, -d.y / l, -d.z / l);
    let r = (u || UP).cross(k);
    l = r.len();
    if (l < 1e-6) { r = Math.abs(k.y) > 0.9 ? v3(0, 0, k.y > 0 ? -1 : 1).cross(k) : v3(1, 0, 0).cross(k); l = r.len(); }
    r = v3(r.x / l, r.y / l, r.z / l);
    const w = k.cross(r);
    return new CF(p.x, p.y, p.z, [r.x, w.x, k.x, r.y, w.y, k.y, r.z, w.z, k.z]);
  }
  /** straightened: its three axes at right angles and one long */
  function ortho(c) {
    const b = c.m, k = v3(b[2], b[5], b[8]), y = v3(b[1], b[4], b[7]);
    let r = y.cross(k), l = r.len();
    if (!(l > 0)) return new CF(c.x, c.y, c.z, ID);
    r = v3(r.x / l, r.y / l, r.z / l); l = k.len();
    const z = v3(k.x / l, k.y / l, k.z / l), w = z.cross(r);
    return new CF(c.x, c.y, c.z, [r.x, w.x, z.x, r.y, w.y, z.y, r.z, w.z, z.z]);
  }
  const deg = 180 / PI;
  const CFG = { Position: c => c.pos(), X: c => c.x, Y: c => c.y, Z: c => c.z, Rotation: c => c.rot(), LookVector: c => c.look(), RightVector: c => c.right(), UpVector: c => c.up(),
    XVector: c => c.right(), YVector: c => c.up(), ZVector: c => v3(c.m[2], c.m[5], c.m[8]) };
  const parts12 = c => [c.x, c.y, c.z, ...c.m];
  const rest = (f, C, n) => (c, ...a) => { const r = a.map((v, i) => f(c, C(v, i + 1, n))); return r.length === 1 ? r[0] : r.length ? r : argErr(1, n, C === aV3 ? 'Vector3' : 'CFrame', undefined); };
  kind(CF, 'CFrame', Object.assign({ p: CFG.Position, x: CFG.X, y: CFG.Y, z: CFG.Z, lookVector: CFG.LookVector, rightVector: CFG.RightVector, upVector: CFG.UpVector }, CFG), {
    Inverse: c => c.inv(), Lerp: (c, b, t) => c.lerp(aCF(b, 1, 'Lerp'), aN(t, 2, 'Lerp')), Orthonormalize: c => ortho(c),
    ToWorldSpace: rest((c, b) => c.mul(b), aCF, 'ToWorldSpace'), ToObjectSpace: rest((c, b) => c.inv().mul(b), aCF, 'ToObjectSpace'),
    PointToWorldSpace: rest((c, v) => c.pt(v), aV3, 'PointToWorldSpace'), PointToObjectSpace: rest((c, v) => c.ipt(v), aV3, 'PointToObjectSpace'),
    VectorToWorldSpace: rest((c, v) => c.vec(v), aV3, 'VectorToWorldSpace'), VectorToObjectSpace: rest((c, v) => c.ivec(v), aV3, 'VectorToObjectSpace'),
    GetComponents: parts12, components: parts12, ToEulerAnglesXYZ: c => c.xyz().map(fr), ToEulerAnglesYXZ: c => c.yxz().map(fr), ToOrientation: c => c.yxz().map(fr),
    ToEulerAngles: (c, o) => (o !== undefined && o.name === 'YXZ' ? c.yxz() : c.xyz()).map(fr), ToAxisAngle: c => { const [a, n] = c.axisAngle(); return [a, fr(n)]; },
    FuzzyEq: (a, b, e) => { aCF(b, 1, 'FuzzyEq'); e = nD(e, 2, 'FuzzyEq', 1e-5); const p = parts12(a), q = parts12(b); return p.every((n, i) => Math.abs(n - q[i]) <= e * (1 + Math.abs(n))); },
    AngleBetween: (a, b) => { const n = a.rot().inv().mul(aCF(b, 1, 'AngleBetween').rot()).axisAngle()[1]; return fr(n > PI ? 2 * PI - n : n); }
  });
  const cf = (x, y, z, m) => new CF(x, y, z, m), CF0 = cf(0, 0, 0);

  // ---------------------------------------------------------------- Color3, BrickColor
  const byte = n => Math.max(0, Math.min(255, Math.round(n * 255)));
  class C3 extends DT {
    constructor(r, g, b) { super(); this.r = fr(r); this.g = fr(g); this.b = fr(b); }
    leq(b) { return b instanceof C3 && this.r === b.r && this.g === b.g && this.b === b.b; }
    lstr() { return `${num2str(this.r, 6)}, ${num2str(this.g, 6)}, ${num2str(this.b, 6)}`; }
    hex() { return [this.r, this.g, this.b].map(n => byte(n).toString(16).padStart(2, '0')).join(''); }
    hsv() {
      const { r, g, b } = this, M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
      let h = 0;
      if (d > 0) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return [fr(h / 6), fr(M > 0 ? d / M : 0), fr(M)];
    }
  }
  const aC3 = is(C3, 'Color3');
  const C3M = { Lerp: (a, b, t) => { aC3(b, 1, 'Lerp'); t = aN(t, 2, 'Lerp'); return new C3(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t); }, ToHSV: c => c.hsv(), ToHex: c => c.hex() };
  kind(C3, 'Color3', { R: c => c.r, G: c => c.g, B: c => c.b, r: c => c.r, g: c => c.g, b: c => c.b }, C3M);
  const c3 = (r, g, b) => new C3(r, g, b), rgb = (r, g, b) => new C3(r / 255, g / 255, b / 255);
  /** '#rrggbb' as a Color3, and back */
  const hex3 = s => rgb(parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)), toHex = c => '#' + c.hex();
  function ofHsv(h, s, v) {
    h = ((h % 1) + 1) % 1 * 6;
    const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
    return new C3(...[[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6]);
  }
  const BRICK = D.RBX_BRICK.split('|').map(s => { const m = /^(\d+) (.*?) ([0-9a-f]{6})(?: (\d+))?$/.exec(s); return { n: +m[1], name: m[2], c: hex3('#' + m[3]), at: m[4] === undefined ? -1 : +m[4] }; });
  const BRICK_P = BRICK.filter(b => b.at >= 0).sort((a, b) => a.at - b.at);          // (the palette: 128 of them)
  const BRICK_N = new Map(BRICK.map(b => [b.n, b])), BRICK_S = new Map();
  for (const b of BRICK) if (!BRICK_S.has(b.name)) BRICK_S.set(b.name, b);
  class BC extends DT {
    constructor(b) { super(); this.b = b; }
    leq(b) { return b instanceof BC && this.b === b.b; }
    lstr() { return this.b.name; }
  }
  kind(BC, 'BrickColor', { Name: b => b.b.name, Number: b => b.b.n, Color: b => b.b.c, r: b => b.b.c.r, g: b => b.b.c.g, b: b => b.b.c.b, name: b => b.b.name, number: b => b.b.n });
  const near = (r, g, b) => { let q = BRICK[0], d = 1e9; for (const x of BRICK) { const e = Math.abs(x.c.r - r) + Math.abs(x.c.g - g) + Math.abs(x.c.b - b); if (e < d) { d = e; q = x; } } return new BC(q); };          // (the nearest as its docs measure it)
  const bc = v => (typeof v === 'number' ? new BC(BRICK_N.get(v) || BRICK_N.get(194)) : v instanceof C3 ? near(v.r, v.g, v.b) : new BC(BRICK_S.get(v) || BRICK_N.get(194)));

  // ---------------------------------------------------------------- UDim, UDim2, Rect
  class UD extends DT {
    constructor(s, o) { super(); this.s = fr(s); this.o = Math.trunc(o); }
    leq(b) { return b instanceof UD && this.s === b.s && this.o === b.o; }
    lstr() { return `${num2str(this.s)}, ${num2str(this.o)}`; }
    lop(op, a, b) { if (op === 'unm') return new UD(-this.s, -this.o); if (!(a instanceof UD && b instanceof UD)) return undefined; return op === 'add' ? new UD(a.s + b.s, a.o + b.o) : op === 'sub' ? new UD(a.s - b.s, a.o - b.o) : undefined; }
  }
  const aUD = is(UD, 'UDim');
  kind(UD, 'UDim', { Scale: u => u.s, Offset: u => u.o });
  class U2 extends DT {
    constructor(xs, xo, ys, yo) { super(); this.xs = fr(xs); this.xo = Math.trunc(xo); this.ys = fr(ys); this.yo = Math.trunc(yo); }
    leq(b) { return b instanceof U2 && this.xs === b.xs && this.xo === b.xo && this.ys === b.ys && this.yo === b.yo; }
    lstr() { return `{${num2str(this.xs)}, ${num2str(this.xo)}}, {${num2str(this.ys)}, ${num2str(this.yo)}}`; }
    lop(op, a, b) {
      if (op === 'unm') return new U2(-this.xs, -this.xo, -this.ys, -this.yo);
      if (!(a instanceof U2 && b instanceof U2)) return undefined;
      return op === 'add' ? new U2(a.xs + b.xs, a.xo + b.xo, a.ys + b.ys, a.yo + b.yo) : op === 'sub' ? new U2(a.xs - b.xs, a.xo - b.xo, a.ys - b.ys, a.yo - b.yo) : undefined;
    }
  }
  const aU2 = is(U2, 'UDim2');
  kind(U2, 'UDim2', { X: u => new UD(u.xs, u.xo), Y: u => new UD(u.ys, u.yo), Width: u => new UD(u.xs, u.xo), Height: u => new UD(u.ys, u.yo) }, {
    Lerp: (a, b, t) => { aU2(b, 1, 'Lerp'); t = aN(t, 2, 'Lerp'); return new U2(a.xs + (b.xs - a.xs) * t, Math.round(a.xo + (b.xo - a.xo) * t), a.ys + (b.ys - a.ys) * t, Math.round(a.yo + (b.yo - a.yo) * t)); }
  });
  const u2 = (a, b, c, d) => new U2(a, b, c, d);
  class RC extends DT {
    constructor(a, b, c, d) { super(); this.a = new V2(Math.min(a, c), Math.min(b, d)); this.b = new V2(Math.max(a, c), Math.max(b, d)); }
    leq(b) { return b instanceof RC && this.a.leq(b.a) && this.b.leq(b.b); }
    lstr() { return `${this.a.lstr()}, ${this.b.lstr()}`; }
  }
  kind(RC, 'Rect', { Min: r => r.a, Max: r => r.b, Width: r => r.b.x - r.a.x, Height: r => r.b.y - r.a.y });

  // ---------------------------------------------------------------- ranges and sequences
  class NR extends DT {
    constructor(a, b) { super(); this.a = fr(a); this.b = fr(b); }
    leq(b) { return b instanceof NR && this.a === b.a && this.b === b.b; }
    lstr() { return `${num2str(this.a)} ${num2str(this.b)} `; }
  }
  kind(NR, 'NumberRange', { Min: r => r.a, Max: r => r.b });
  class NK extends DT { constructor(t, v, e) { super(); this.t = fr(t); this.v = fr(v); this.e = fr(e || 0); } leq(b) { return b instanceof NK && b.t === this.t && b.v === this.v && b.e === this.e; } lstr() { return `${num2str(this.t)} ${num2str(this.v)} ${num2str(this.e)} `; } }
  kind(NK, 'NumberSequenceKeypoint', { Time: k => k.t, Value: k => k.v, Envelope: k => k.e });
  class CK extends DT { constructor(t, c) { super(); this.t = fr(t); this.v = c; } leq(b) { return b instanceof CK && b.t === this.t && b.v.leq(this.v); } lstr() { return `${num2str(this.t)} ${num2str(this.v.r)} ${num2str(this.v.g)} ${num2str(this.v.b)} 0 `; } }
  kind(CK, 'ColorSequenceKeypoint', { Time: k => k.t, Value: k => k.v });
  class SQ extends DT {
    constructor(k) { super(); this.k = k; }
    leq(b) { return b instanceof SQ && b.rtype === this.rtype && b.k.length === this.k.length && this.k.every((x, i) => x.leq(b.k[i])); }
    lstr() { return this.k.map(x => x.lstr()).join(''); }
  }
  class NS extends SQ {} class CS extends SQ {}
  kind(NS, 'NumberSequence', { Keypoints: s => mkT(s.k.slice()) });
  kind(CS, 'ColorSequence', { Keypoints: s => mkT(s.k.slice()) });
  function seqOf(t, K, C, name) {
    const k = t.a.map(x => (x instanceof K ? x : fail(`${name}.new(): table of ${name}Keypoints expected`)));
    if (k.length < 2) fail(`${name}: requires at least 2 keypoints`);
    if (k[0].t !== 0) fail(`${name} must start at time=0.0`);
    if (k[k.length - 1].t !== 1) fail(`${name} must end at time=1.0`);
    for (let i = 1; i < k.length; i++) if (k[i].t < k[i - 1].t) fail(`${name}: all keypoints must be ordered by time`);
    return new C(k);
  }
  const ns = (a, b) => new NS([new NK(0, a), new NK(1, b === undefined ? a : b)]), cs = (a, b) => new CS([new CK(0, a), new CK(1, b || a)]);

  // ---------------------------------------------------------------- Enum
  const ENUMS = new Map();
  class EI extends DT { constructor(e, name, v) { super(); this.e = e; this.name = name; this.v = v; } lstr() { return `Enum.${this.e.name}.${this.name}`; } leq(b) { return this === b; } }
  kind(EI, 'EnumItem', { Name: i => i.name, Value: i => i.v, EnumType: i => i.e }, { IsA: (i, n) => i.e.name === n });
  class EN {
    constructor(name, items) { this.name = name; this.by = new Map(); this.nums = new Map(); this.items = items.map(([n, v]) => { const i = new EI(this, n, v); this.by.set(n, i); if (!this.nums.has(v)) this.nums.set(v, i); return i; }); }
    get rtype() { return 'Enum'; }
    lstr() { return this.name; }
    lget(k) { const i = this.by.get(k); return i !== undefined ? i : ENM[k] || fail(`${k} is not a valid member of "Enum.${this.name}"`); }
    lset(k) { fail(`${k} cannot be assigned to`); }
    lmeth(k) { return ENM[k] || fail(`${k} is not a valid member of "Enum.${this.name}"`); }
  }
  const ENM = Object.assign(Object.create(null), { GetEnumItems: nat('GetEnumItems', e => mkT(e.items.slice())), FromName: nat('FromName', (e, n) => e.by.get(n) || [undefined]), FromValue: nat('FromValue', (e, v) => e.nums.get(v) || [undefined]) });
  for (const l of D.RBX_ENUMS.split('\n')) {
    const i = l.indexOf(':');
    let n = -1;
    ENUMS.set(l.slice(0, i), new EN(l.slice(0, i), l.slice(i + 1).split(',').map(s => { const [a, v] = s.split('='); n = v === undefined ? n + 1 : +v; return [a, n]; })));
  }
  const Enums = { rtype: 'Enums', lstr: () => 'Enums', lget: k => ENUMS.get(k) || (k === 'GetEnums' ? GETE : fail(`${k} is not a valid member of "Enum"`)), lset: k => fail(`${k} cannot be assigned to`), lmeth: k => (k === 'GetEnums' ? GETE : fail(`${k} is not a valid member of "Enum"`)) };
  const GETE = nat('GetEnums', () => mkT([...ENUMS.values()]));
  /** an item of an Enum by its name (null: there's none) */
  const en = (e, n) => { const q = ENUMS.get(e); return (q && q.by.get(n)) || null; };
  /** what a script may give for an Enum: its item, its name, or its number */
  const toEnum = (e, v) => { const q = ENUMS.get(e); if (!q) return undefined; if (v instanceof EI) return v.e === q ? v : undefined; return typeof v === 'string' ? q.by.get(v) : typeof v === 'number' ? q.nums.get(v) : undefined; };

  // ---------------------------------------------------------------- the rest
  class RY extends DT { constructor(o, d) { super(); this.o = o; this.d = d; } leq(b) { return b instanceof RY && b.o.leq(this.o) && b.d.leq(this.d); } lstr() { return `{${this.o.lstr()}}, {${this.d.lstr()}}`; } }
  const closest = (r, p) => { const u = r.d.unit(), t = Math.max(0, aV3(p, 1, 'ClosestPoint').sub(r.o).dot(u)); return r.o.add(u.mul(t)); };
  kind(RY, 'Ray', { Origin: r => r.o, Direction: r => r.d, Unit: r => new RY(r.o, r.d.unit()) }, { ClosestPoint: closest, Distance: (r, p) => fr(closest(r, p).sub(p).len()) });
  class R3 extends DT { constructor(a, b) { super(); this.a = a; this.b = b; } leq(b) { return b instanceof R3 && b.a.leq(this.a) && b.b.leq(this.b); } lstr() { return `${cf((this.a.x + this.b.x) / 2, (this.a.y + this.b.y) / 2, (this.a.z + this.b.z) / 2).lstr()}; ${this.b.sub(this.a).lstr()}`; } }
  kind(R3, 'Region3', { CFrame: r => cf((r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2, (r.a.z + r.b.z) / 2), Size: r => r.b.sub(r.a) }, { ExpandToGrid: r => r });
  class TI extends DT {
    constructor(t, st, di, n, rv, dl) { super(); this.t = t; this.st = st; this.di = di; this.n = n; this.rv = rv; this.dl = dl; }
    leq(b) { return b instanceof TI && ['t', 'st', 'di', 'n', 'rv', 'dl'].every(k => this[k] === b[k]); }
    lstr() { return `Time:${num2str(this.t)} DelayTime:${num2str(this.dl)} RepeatCount:${this.n} Reverses:${this.rv ? 'True' : 'False'} EasingDirection:${this.di.name} EasingStyle:${this.st.name}`; }
  }
  kind(TI, 'TweenInfo', { Time: t => t.t, EasingStyle: t => t.st, EasingDirection: t => t.di, RepeatCount: t => t.n, Reverses: t => t.rv, DelayTime: t => t.dl });
  class FT extends DT {
    constructor(f, w, s) { super(); this.f = f; this.w = w; this.s = s; }
    leq(b) { return b instanceof FT && b.f === this.f && b.w === this.w && b.s === this.s; }
    lstr() { return `Font { Family = ${this.f}, Weight = ${this.w.name}, Style = ${this.s.name} }`; }
  }
  kind(FT, 'Font', { Family: f => f.f, Weight: f => f.w, Style: f => f.s, Bold: f => f.w.v >= 600 });
  const font = (f, w, s) => new FT(f, w || en('FontWeight', 'Regular'), s || en('FontStyle', 'Normal')), FAM = 'rbxasset://fonts/families/';
  /** an Enum.Font as a Font: its family, and how heavy its name says */
  function fontOfEnum(e) {
    const m = /^(.*?)(ExtraLight|Light|Medium|Semibold|SemiBold|Bold|Black|Heavy)?(Italic)?$/.exec(e.name) || [e.name, e.name];
    const n = { Legacy: 'LegacyArial', Arial: 'Arial', Gotham: 'GothamSSm', Code: 'Inconsolata', Cartoon: 'ComicNeueAngular', Fantasy: 'Balthazar', Garamond: 'Guru', SciFi: 'Zekton', Arcade: 'PressStart2P', Antique: 'RomanAntique', RobotoMono: 'RobotoMono' }[m[1]] || m[1];
    return font(FAM + n + '.json', en('FontWeight', { ExtraLight: 'ExtraLight', Light: 'Light', Medium: 'Medium', Semibold: 'SemiBold', SemiBold: 'SemiBold', Bold: 'Bold', Black: 'Heavy', Heavy: 'Heavy' }[m[2]] || 'Regular'), en('FontStyle', m[3] ? 'Italic' : 'Normal'));
  }
  class PP extends DT { constructor(a) { super(); this.a = a.map(fr); } leq(b) { return b instanceof PP && this.a.every((n, i) => n === b.a[i]); } lstr() { return this.a.map(n => num2str(n)).join(', '); } }
  const MADE = new Map(D.RBX_MATS.split('|').map(s => { const l = s.split(' '); return [l[0], new PP(l.slice(1).map(Number))]; }));
  /** a Material's own: density, friction, elasticity (Roblox's table); m: its Enum item */
  const madeOf = m => MADE.get(m ? m.name : 'Plastic') || MADE.get('Plastic');
  kind(PP, 'PhysicalProperties', { Density: p => p.a[0], Friction: p => p.a[1], Elasticity: p => p.a[2], FrictionWeight: p => p.a[3], ElasticityWeight: p => p.a[4] });
  class RN extends DT { constructor(r) { super(); this.r = r; } leq(b) { return this === b; } lstr() { return 'Random'; } }
  kind(RN, 'Random', {}, {
    NextNumber: (s, a, b) => (a === undefined ? s.r.next() : aN(a, 1, 'NextNumber') + (aN(b, 2, 'NextNumber') - a) * s.r.next()),
    NextInteger: (s, a, b) => { a = aI(a, 1, 'NextInteger'); b = aI(b, 2, 'NextInteger'); if (a > b) fail('invalid argument #2 to \'NextInteger\' (max must be greater than or equal to min)'); return a + Math.floor(s.r.next() * (b - a + 1)); },
    NextUnitVector: s => { const z = s.r.next() * 2 - 1, t = s.r.next() * 2 * PI, q = Math.sqrt(1 - z * z); return v3(q * Math.cos(t), q * Math.sin(t), z); },
    Shuffle: (s, t) => { const a = L.aT(t, 1, 'Shuffle').a; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(s.r.next() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return undefined; },
    Clone: s => { const r = L.rng(0); r.a = s.r.a; return new RN(r); }
  });
  // (what they're cast by: RaycastParams and OverlapParams, whose members can be set)
  class PR extends DT {
    constructor(over) { super(); this.over = over; this.v = Object.assign(Object.create(null), { FilterDescendantsInstances: mkT([]), FilterType: en('RaycastFilterType', 'Exclude'), CollisionGroup: 'Default', RespectCanCollide: false, BruteForceAllSlow: false }, over ? { MaxParts: 0, Tolerance: 0 } : { IgnoreWater: false }); }
    get rtype() { return this.over ? 'OverlapParams' : 'RaycastParams'; }
    leq(b) { return this === b; }
    lstr() { return this.rtype; }
    lget(k) { return this.v[k] !== undefined ? this.v[k] : k === 'AddToFilter' ? ADDF : fail(`${k} is not a valid member of ${this.rtype}`); }
    lmeth(k) { return k === 'AddToFilter' ? ADDF : fail(`${k} is not a valid member of ${this.rtype}`); }
    lset(k, v) {
      if (this.v[k] === undefined) fail(`${k} is not a valid member of ${this.rtype}`);
      if (k === 'FilterType') { const e = toEnum('RaycastFilterType', v); this.v[k] = e || fail(`invalid argument #3 (RaycastFilterType expected, got ${typeOf(v)})`); return; }
      const want = typeOf(this.v[k]);
      this.v[k] = typeOf(v) === want ? (want === 'table' ? mkT(v.a.slice()) : v) : fail(`invalid argument #3 (${want} expected, got ${typeOf(v)})`);
    }
  }
  const ADDF = nat('AddToFilter', (p, v) => { const a = p.v.FilterDescendantsInstances.a; if (v instanceof LuaTable) a.push(...v.a); else a.push(v); return undefined; });
  class RR extends DT { constructor(d, i, p, n, m) { super(); this.d = d; this.i = i; this.p = p; this.n = n; this.mt0 = m; } leq(b) { return this === b; } lstr() { return `RaycastResult{${this.i.name} @ ${this.p.lstr()}; normal = ${this.n.lstr()}; material = ${this.mt0.name}}`; } }
  kind(RR, 'RaycastResult', { Distance: r => fr(r.d), Instance: r => r.i, Position: r => r.p, Normal: r => r.n, Material: r => r.mt0 });
  class DA extends DT { constructor(ms) { super(); this.ms = Math.trunc(ms); } leq(b) { return b instanceof DA && b.ms === this.ms; } lstr() { return String(this.ms); } }
  const p2 = (n, l) => String(n).padStart(l || 2, '0');
  const timeT = (d, u) => mkT(null, ['Year', u ? d.getUTCFullYear() : d.getFullYear(), 'Month', (u ? d.getUTCMonth() : d.getMonth()) + 1, 'Day', u ? d.getUTCDate() : d.getDate(), 'Hour', u ? d.getUTCHours() : d.getHours(), 'Minute', u ? d.getUTCMinutes() : d.getMinutes(), 'Second', u ? d.getUTCSeconds() : d.getSeconds(), 'Millisecond', u ? d.getUTCMilliseconds() : d.getMilliseconds()]);
  /** a time as its format says (Roblox's: YYYY MM DD HH mm ss, LL, LT...) */
  function fmtTime(d, u, f) {
    const t = timeT(d, u), g = k => t.get(k), wd = u ? d.getUTCDay() : d.getDay(), h = g('Hour'), h12 = h % 12 || 12;
    const MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const S = { LLLL: 'dddd, MMMM D, YYYY h:mm A', LLL: 'MMMM D, YYYY h:mm A', LL: 'MMMM D, YYYY', L: 'MM/DD/YYYY', LTS: 'h:mm:ss A', LT: 'h:mm A' };
    f = f.replace(/LLLL|LLL|LL|LTS|LT|L/g, x => S[x]);
    return f.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|SSS|A|a/g, (x, lit) => (lit !== undefined ? lit : ({ YYYY: g('Year'), YY: p2(g('Year') % 100), MMMM: MO[g('Month') - 1], MMM: MO[g('Month') - 1].slice(0, 3), MM: p2(g('Month')), M: g('Month'), DD: p2(g('Day')), D: g('Day'), dddd: DY[wd], ddd: DY[wd].slice(0, 3),
      HH: p2(h), H: h, hh: p2(h12), h: h12, mm: p2(g('Minute')), m: g('Minute'), ss: p2(g('Second')), s: g('Second'), SSS: p2(g('Millisecond'), 3), A: h < 12 ? 'AM' : 'PM', a: h < 12 ? 'am' : 'pm' })[x]));
  }
  kind(DA, 'DateTime', { UnixTimestamp: d => Math.floor(d.ms / 1000), UnixTimestampMillis: d => d.ms }, {
    ToIsoDate: d => new Date(d.ms).toISOString().replace(/\.\d+Z$/, 'Z'), ToUniversalTime: d => timeT(new Date(d.ms), true), ToLocalTime: d => timeT(new Date(d.ms), false),
    FormatUniversalTime: (d, f) => fmtTime(new Date(d.ms), true, aS(f, 1, 'FormatUniversalTime')), FormatLocalTime: (d, f) => fmtTime(new Date(d.ms), false, aS(f, 1, 'FormatLocalTime'))
  });

  // ---------------------------------------------------------------- what the scripts call them by
  const n0 = (f, a) => a.map((v, i) => nD(v, i + 1, f, 0)), pick = (n, a) => Array.from({ length: n }, (_, i) => a[i]);
  const G = new Map();
  G.set('Vector3', libOf({
    new: (...a) => v3(...n0('new', pick(3, a))),
    FromNormalId: e => { e = toEnum('NormalId', e); return e ? NORMAL[e.name] : fail('Argument 1 missing or nil'); }, FromAxis: e => { e = toEnum('Axis', e); return e ? AXIS[e.name] : fail('Argument 1 missing or nil'); }
  }, { zero: O3, one: v3(1, 1, 1), xAxis: v3(1, 0, 0), yAxis: UP, zAxis: v3(0, 0, 1) }));
  const NORMAL = { Right: v3(1, 0, 0), Top: UP, Back: v3(0, 0, 1), Left: v3(-1, 0, 0), Bottom: v3(0, -1, 0), Front: v3(0, 0, -1) }, AXIS = { X: v3(1, 0, 0), Y: UP, Z: v3(0, 0, 1) };
  G.set('Vector2', libOf({ new: (...a) => v2(...n0('new', pick(2, a))) }, { zero: v2(0, 0), one: v2(1, 1), xAxis: v2(1, 0), yAxis: v2(0, 1) }));
  // (vector's own functions call a wrong value "vector", as Luau does)
  const aVc = is(V3, 'vector'), v3n = (n, f, k) => (...a) => { const v = []; for (let i = 0; i < k; i++) v.push(aVc(a[i], i + 1, n)); return f(...v); };
  const v3p = (n, f) => (a, ...r) => { let { x, y, z } = aVc(a, 1, n); r.forEach((b, i) => { aVc(b, i + 2, n); if (f(b.x, x)) x = b.x; if (f(b.y, y)) y = b.y; if (f(b.z, z)) z = b.z; }); return v3(x, y, z); };
  G.set('vector', libOf({
    create: (x, y, z) => v3(aN(x, 1, 'create'), aN(y, 2, 'create'), nD(z, 3, 'create', 0)), magnitude: v3n('magnitude', a => fr(a.len()), 1), normalize: v3n('normalize', a => a.unit(), 1), cross: v3n('cross', (a, b) => a.cross(b), 2), dot: v3n('dot', (a, b) => fr(a.dot(b)), 2),
    angle: (a, b, x) => L.one(V3.M.Angle.n(aVc(a, 1, 'angle'), aVc(b, 2, 'angle'), x === undefined ? x : aVc(x, 3, 'angle'))), floor: v3n('floor', a => L.one(V3.M.Floor.n(a)), 1), ceil: v3n('ceil', a => L.one(V3.M.Ceil.n(a)), 1), abs: v3n('abs', a => L.one(V3.M.Abs.n(a)), 1), sign: v3n('sign', a => L.one(V3.M.Sign.n(a)), 1),
    min: v3p('min', (p, q) => p < q), max: v3p('max', (p, q) => p > q), lerp: (a, b, t) => { aVc(a, 1, 'lerp'); aVc(b, 2, 'lerp'); t = aN(t, 3, 'lerp'); return L.one(V3.M.Lerp.n(a, b, t)); },
    clamp: (a, b, c) => { aVc(a, 1, 'clamp'); aVc(b, 2, 'clamp'); aVc(c, 3, 'clamp'); for (const q of 'xyz') if (!(b[q] <= c[q])) fail(`invalid argument #3 to 'clamp' (max.${q} must be greater than or equal to min.${q})`); const k = (x, y, z) => Math.max(y, Math.min(z, x)); return v3(k(a.x, b.x, c.x), k(a.y, b.y, c.y), k(a.z, b.z, c.z)); }
  }, { zero: O3, one: v3(1, 1, 1) }));
  // a buffer's vectors: x and y, or all three, 4 bytes each (the last looked at first: out of its bounds, nothing's read or written)
  for (const n of [2, 3]) {
    const B = L.BUF, end = (b, o) => B.readf32(b, aN(o, 2, 'readvectorf32x' + n) + (n - 1) * 4);
    B['readvectorf32x' + n] = (b, o) => { const e = end(b, o); return v3(B.readf32(b, o), n === 3 ? B.readf32(b, o + 4) : e, n === 3 ? e : 0); };
    B['writevectorf32x' + n] = (b, o, v) => { end(b, o); aV3(v, 3, 'writevectorf32x' + n); B.writef32(b, o, v.x); B.writef32(b, o + 4, v.y); if (n === 3) B.writef32(b, o + 8, v.z); return undefined; };
  }
  const lookAt = (n, a, b, u) => facing(aV3(a, 1, n), aV3(b, 2, n).sub(a), u === undefined ? null : aV3(u, 3, n)), eul = (n, f) => (...a) => f(...n0(n, pick(3, a)));
  G.set('CFrame', libOf({
    new: (...a) => {
      if (!a.length) return CF0;
      if (a[0] instanceof V3) return a[1] === undefined ? cf(a[0].x, a[0].y, a[0].z) : lookAt('new', a[0], a[1]);
      if (a.length !== 3 && a.length !== 7 && a.length !== 12) return a[0] === undefined || typeof a[0] === 'object' ? argErr(1, 'new', 'Vector3', a[0]) : fail(`Invalid number of arguments: ${a.length}`);
      const n = n0('new', a);
      return n.length === 3 ? cf(n[0], n[1], n[2]) : n.length === 7 ? ofQuat(...n) : cf(n[0], n[1], n[2], n.slice(3));
    },
    lookAt: (a, b, u) => lookAt('lookAt', a, b, u), lookAlong: (a, d, u) => facing(aV3(a, 1, 'lookAlong'), aV3(d, 2, 'lookAlong'), u === undefined ? null : aV3(u, 3, 'lookAlong')),
    Angles: eul('Angles', ofXYZ), fromEulerAnglesXYZ: eul('fromEulerAnglesXYZ', ofXYZ), fromEulerAnglesYXZ: eul('fromEulerAnglesYXZ', ofYXZ), fromOrientation: eul('fromOrientation', ofYXZ),
    fromEulerAngles: (x, y, z, o) => (o !== undefined && o.name === 'YXZ' ? ofYXZ : ofXYZ)(...n0('fromEulerAngles', [x, y, z])),
    fromAxisAngle: (v, a) => ofAxis(aV3(v, 1, 'fromAxisAngle'), aN(a, 2, 'fromAxisAngle')),
    fromMatrix: (p, x, y, z) => { aV3(p, 1, 'fromMatrix'); aV3(x, 2, 'fromMatrix'); aV3(y, 3, 'fromMatrix'); if (z === undefined) z = x.cross(y).unit(); aV3(z, 4, 'fromMatrix'); return cf(p.x, p.y, p.z, [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z]); },
    fromRotationBetweenVectors: (a, b) => { const c = aV3(a, 1, 'fromRotationBetweenVectors').cross(aV3(b, 2, 'fromRotationBetweenVectors')); return c.len() < EPS ? (a.dot(b) < 0 ? ofAxis(Math.abs(a.x) < 0.9 * a.len() ? v3(1, 0, 0).cross(a) : UP.cross(a), PI) : CF0) : ofAxis(c, Math.atan2(c.len(), a.dot(b))); }
  }, { identity: CF0 }));
  G.set('Color3', libOf({
    new: (...a) => c3(...n0('new', pick(3, a))), fromRGB: (...a) => rgb(...n0('fromRGB', pick(3, a))), fromHSV: (h, s, v) => ofHsv(aN(h, 1, 'fromHSV'), aN(s, 2, 'fromHSV'), aN(v, 3, 'fromHSV')),
    fromHex: s => { let h = aS(s, 1, 'fromHex').replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(h)) h = h.replace(/./g, '$&$&'); return /^[0-9a-f]{6}$/i.test(h) ? hex3('#' + h) : fail('Unable to convert characters to hex value'); }, toHSV: c => aC3(c, 1, 'toHSV').hsv()
  }));
  G.set('BrickColor', libOf(Object.assign({
    new: (a, b, c) => { if (typeof a === 'number' && b !== undefined) return near(a, aN(b, 2, 'new'), aN(c, 3, 'new')); return a === undefined ? fail('Argument 1 missing or nil') : bc(a); },
    random: () => new BC(BRICK_P[Math.floor(Math.random() * BRICK_P.length)]), palette: n => new BC(BRICK_P[aI(n, 1, 'palette')] || fail('palette index out of bounds (0 to 127)'))
  }, Object.fromEntries([['White', 1], ['Gray', 194], ['DarkGray', 199], ['Black', 26], ['Red', 21], ['Yellow', 24], ['Green', 28], ['Blue', 23]].map(([k, n]) => [k, () => bc(n)])))));
  G.set('UDim', libOf({ new: (a, b) => new UD(nD(a, 1, 'new', 0), nD(b, 2, 'new', 0)) }));
  G.set('UDim2', libOf({
    new: (...a) => (a[0] instanceof UD ? u2(a[0].s, a[0].o, aUD(a[1], 2, 'new').s, a[1].o) : u2(...n0('new', pick(4, a)))),
    fromScale: (a, b) => u2(nD(a, 1, 'fromScale', 0), 0, nD(b, 2, 'fromScale', 0), 0), fromOffset: (a, b) => u2(0, nD(a, 1, 'fromOffset', 0), 0, nD(b, 2, 'fromOffset', 0))
  }));
  G.set('Rect', libOf({ new: (...a) => (a[0] instanceof V2 ? new RC(a[0].x, a[0].y, aV2(a[1], 2, 'new').x, a[1].y) : new RC(...n0('new', pick(4, a)))) }));
  G.set('NumberRange', libOf({ new: (a, b) => { a = aN(a, 1, 'new'); b = nD(b, 2, 'new', a); if (a > b) fail('NumberRange: invalid range'); return new NR(a, b); } }));
  G.set('NumberSequence', libOf({ new: (a, b) => (a instanceof LuaTable ? seqOf(a, NK, NS, 'NumberSequence') : ns(aN(a, 1, 'new'), b === undefined ? undefined : aN(b, 2, 'new'))) }));
  G.set('NumberSequenceKeypoint', libOf({ new: (t, v, e) => new NK(aN(t, 1, 'new'), aN(v, 2, 'new'), nD(e, 3, 'new', 0)) }));
  G.set('ColorSequence', libOf({ new: (a, b) => (a instanceof LuaTable ? seqOf(a, CK, CS, 'ColorSequence') : cs(aC3(a, 1, 'new'), b === undefined ? undefined : aC3(b, 2, 'new'))) }));
  G.set('ColorSequenceKeypoint', libOf({ new: (t, c) => new CK(aN(t, 1, 'new'), aC3(c, 2, 'new')) }));
  G.set('Ray', libOf({ new: (o, d) => new RY(o === undefined ? O3 : aV3(o, 1, 'new'), d === undefined ? O3 : aV3(d, 2, 'new')) }));
  G.set('Region3', libOf({ new: (a, b) => new R3(aV3(a, 1, 'new'), aV3(b, 2, 'new')) }));
  const eArg = (e, v, i, d) => (v === undefined ? en(e, d) : toEnum(e, v) || argErr(i, 'new', e, v));
  G.set('TweenInfo', libOf({ new: (t, st, di, n, rv, dl) => new TI(nD(t, 1, 'new', 1), eArg('EasingStyle', st, 2, 'Quad'), eArg('EasingDirection', di, 3, 'Out'), n === undefined ? 0 : aI(n, 4, 'new'), rv === true, nD(dl, 6, 'new', 0)) }));
  G.set('Font', libOf({ new: (f, w, s) => font(aS(f, 1, 'new'), eArg('FontWeight', w, 2, 'Regular'), eArg('FontStyle', s, 3, 'Normal')), fromEnum: e => fontOfEnum(toEnum('Font', e) || argErr(1, 'fromEnum', 'Font', e)),
    fromName: (n, w, s) => font(FAM + aS(n, 1, 'fromName') + '.json', eArg('FontWeight', w, 2, 'Regular'), eArg('FontStyle', s, 3, 'Normal')), fromId: (n, w, s) => font('rbxassetid://' + aN(n, 1, 'fromId'), eArg('FontWeight', w, 2, 'Regular'), eArg('FontStyle', s, 3, 'Normal')) }));
  G.set('PhysicalProperties', libOf({ new: (...a) => (typeof a[0] === 'number' ? new PP([a[0], nD(a[1], 2, 'new', 0.3), nD(a[2], 3, 'new', 0.5), nD(a[3], 4, 'new', 1), nD(a[4], 5, 'new', 1)]) : madeOf(toEnum('Material', a[0]))) }));
  G.set('Random', libOf({ new: s => new RN(L.rng(s === undefined ? Math.floor(Math.random() * 2 ** 31) : aN(s, 1, 'new'))) }));
  G.set('RaycastParams', libOf({ new: () => new PR(false) }));
  G.set('OverlapParams', libOf({ new: () => new PR(true) }));
  const ofUtc = (y, m, d, h, n, s, ms) => Date.UTC(nD(y, 1, '', 1970), nD(m, 2, '', 1) - 1, nD(d, 3, '', 1), nD(h, 4, '', 0), nD(n, 5, '', 0), nD(s, 6, '', 0), nD(ms, 7, '', 0));
  G.set('DateTime', libOf({ now: () => new DA(Date.now()), fromUnixTimestamp: t => new DA(aN(t, 1, 'fromUnixTimestamp') * 1000), fromUnixTimestampMillis: t => new DA(aN(t, 1, 'fromUnixTimestampMillis')), fromIsoDate: s => { const t = Date.parse(aS(s, 1, 'fromIsoDate')); return Number.isFinite(t) ? new DA(t) : undefined; },
    fromUniversalTime: (...a) => new DA(ofUtc(...a)), fromLocalTime: (y, m, d, h, n, s, ms) => new DA(new Date(nD(y, 1, '', 1970), nD(m, 2, '', 1) - 1, nD(d, 3, '', 1), nD(h, 4, '', 0), nD(n, 5, '', 0), nD(s, 6, '', 0), nD(ms, 7, '', 0)).getTime()) }));
  G.set('Enum', Enums);

  // ---------------------------------------------------------------- TweenService's curves, and what's between two values
  const PW = { Quad: 2, Cubic: 3, Quart: 4, Quint: 5 };
  const bounce = t => (t < 1 / 2.75 ? 7.5625 * t * t : t < 2 / 2.75 ? 7.5625 * (t -= 1.5 / 2.75) * t + 0.75 : t < 2.5 / 2.75 ? 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375 : 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375);
  const easeIn = {
    Linear: t => t, Sine: t => 1 - Math.cos(t * PI / 2), Back: t => t * t * (2.70158 * t - 1.70158), Bounce: t => 1 - bounce(1 - t),
    Elastic: t => (t === 0 || t === 1 ? t : -Math.pow(2, 10 * (t - 1)) * Math.sin((t - 1.075) * 2 * PI / 0.3)), Exponential: t => (t === 0 ? 0 : Math.pow(2, 10 * (t - 1))), Circular: t => 1 - Math.sqrt(Math.max(0, 1 - t * t))
  };
  for (const k of Object.keys(PW)) easeIn[k] = t => Math.pow(t, PW[k]);
  /** how far along (0-1) a tween is, t (0-1) of its time gone */
  function ease(t, style, dir) {
    const f = easeIn[style] || easeIn.Linear;
    if (dir === 'In') return f(t);
    if (dir === 'Out') return 1 - f(1 - t);
    return t < 0.5 ? f(t * 2) / 2 : 1 - f(2 - t * 2) / 2;
  }
  /** the value t of the way from a to b (undefined: that kind can't be tweened) */
  function mix(a, b, t) {
    if (typeof a === 'number') return a + (b - a) * t;
    if (typeof a === 'boolean') return t < 1 ? a : b;
    if (a instanceof V3) return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    if (a instanceof CF) return a.lerp(b, t);
    if (a instanceof C3) return c3(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
    if (a instanceof U2) return u2(a.xs + (b.xs - a.xs) * t, Math.round(a.xo + (b.xo - a.xo) * t), a.ys + (b.ys - a.ys) * t, Math.round(a.yo + (b.yo - a.yo) * t));
    if (a instanceof UD) return new UD(a.s + (b.s - a.s) * t, Math.round(a.o + (b.o - a.o) * t));
    if (a instanceof V2) return v2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    if (a instanceof NR) return new NR(a.a + (b.a - a.a) * t, a.b + (b.b - a.b) * t);
    if (a instanceof RC) return new RC(a.a.x + (b.a.x - a.a.x) * t, a.a.y + (b.a.y - a.a.y) * t, a.b.x + (b.b.x - a.b.x) * t, a.b.y + (b.b.y - a.b.y) * t);
    return undefined;
  }

  return { DT, V3, V2, CF, C3, BC, UD, U2, RC, NR, NS, NK, CS, CK, EI, EN, RY, R3, TI, FT, PP, PR, RR, G, ENUMS, madeOf, v3, v2, cf, c3, u2, rgb, hex3, toHex, bc, near, ns, cs, en, toEnum, font, fontOfEnum, FAM, ofYXZ, ofXYZ, ofQuat, ofAxis, facing, ortho, ease, mix, aV3, aV2, aCF, aC3, is, O3, UP, CF0, ID, deg };
})(typeof Luau !== 'undefined' ? Luau : require('./luau.js'), typeof RBX_ENUMS !== 'undefined' ? { RBX_ENUMS, RBX_BRICK, RBX_MATS } : require('./rbx_data.js'));
if (typeof module !== 'undefined') module.exports = RbxT;
