/* =====================================================================
   account.js — Blox Arena's own accounts (sign up / log in).

   Accounts live in this browser (localStorage). Passwords are never
   stored: only a salted PBKDF2-SHA256 hash (120k rounds). Each account
   keeps its own loadout, avatar, settings and stats.
   This is a local account system: the same account works in this
   browser on this computer. Accounts shared between computers would
   need an online server.
   ===================================================================== */
'use strict';

const Account = {
  user: null,   // { name }

  init() {
    try {
      const s = JSON.parse(localStorage.getItem('bloxarena.session') || 'null');
      const list = this.list();
      if (s && s.name && list[s.name.toLowerCase()]) this.user = { name: list[s.name.toLowerCase()].name };
    } catch (e) { this.user = null; }
  },
  list() {
    try { return JSON.parse(localStorage.getItem('bloxarena.accounts') || '{}') || {}; } catch (e) { return {}; }
  },
  saveList(l) { localStorage.setItem('bloxarena.accounts', JSON.stringify(l)); },
  storageKey() { return this.user ? 'bloxarena.settings.u.' + this.user.name.toLowerCase() : 'bloxarena.settings'; },

  /** Roblox-style username rules: 3-20 letters/digits/underscore, at most one
      underscore, not at the start or end. Returns an error string or null. */
  checkName(n) {
    if (!n || n.length < 3 || n.length > 20) return 'Usernames must be 3 to 20 characters.';
    if (!/^[A-Za-z0-9_]+$/.test(n)) return 'Only letters, numbers and _ are allowed.';
    if (n[0] === '_' || n[n.length - 1] === '_') return 'Usernames can\'t start or end with _.';
    if ((n.match(/_/g) || []).length > 1) return 'Usernames can have at most one _.';
    return null;
  },
  checkPassword(p, name) {
    if (!p || p.length < 8) return 'Passwords must be at least 8 characters.';
    if (name && p.toLowerCase() === name.toLowerCase()) return 'Your password can\'t be your username.';
    if (/^(.)\1+$/.test(p)) return 'That password is too easy to guess.';
    return null;
  },

  async signUp(name, pass, pass2, remember) {
    name = (name || '').trim();
    const e1 = this.checkName(name);
    if (e1) return e1;
    const list = this.list();
    if (list[name.toLowerCase()]) return 'That username is already taken on this computer.';
    const e2 = this.checkPassword(pass, name);
    if (e2) return e2;
    if (pass !== pass2) return 'The passwords don\'t match.';
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await derive(pass, salt);
    list[name.toLowerCase()] = { name, salt, hash, created: Date.now() };
    try { this.saveList(list); } catch (e) { return 'Could not save the account (browser storage is blocked).'; }
    this.start(name, remember);
    return null;
  },

  async logIn(name, pass, remember) {
    name = (name || '').trim();
    const acc = this.list()[name.toLowerCase()];
    if (!acc) return 'Incorrect username or password.';
    const hash = await derive(pass || '', acc.salt, acc.hash.split(':')[0]);
    if (!hash || hash !== acc.hash) return 'Incorrect username or password.';
    this.start(acc.name, remember);
    return null;
  },

  start(name, remember) {
    this.user = { name };
    try {
      if (remember) localStorage.setItem('bloxarena.session', JSON.stringify({ name }));
      else localStorage.removeItem('bloxarena.session');
    } catch (e) { /* ignore */ }
  },

  logOut() {
    this.user = null;
    try { localStorage.removeItem('bloxarena.session'); } catch (e) { /* ignore */ }
    location.reload();
  }
};

// ---------------------------------------------------------------- hashing
function hex(bytes) { return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
function unhex(s) { const a = new Uint8Array(s.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; }

/** "p2:<hex>" = PBKDF2-SHA256 via WebCrypto; "s2:<hex>" = iterated SHA-256 fallback
    for browsers that hide crypto.subtle from file:// pages. */
async function derive(pass, saltHex, scheme) {
  const enc = new TextEncoder();
  const subtle = window.crypto && crypto.subtle;
  if (subtle && scheme !== 's2') {
    try {
      const key = await subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
      const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 120000 }, key, 256);
      return 'p2:' + hex(new Uint8Array(bits));
    } catch (e) { if (scheme === 'p2') return null; }
  }
  if (scheme === 'p2') return null;
  let h = sha256(enc.encode(saltHex + ':' + pass));
  const p = enc.encode(pass);
  for (let i = 0; i < 20000; i++) { const b = new Uint8Array(h.length + p.length); b.set(h); b.set(p, h.length); h = sha256(b); }
  return 's2:' + hex(h);
}

/** compact SHA-256 (FIPS 180-4) */
function sha256(msg) {
  const K = sha256.K || (sha256.K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]));
  const len = msg.length, bitLen = len * 8;
  const n = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(n);
  m.set(msg); m[len] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(n - 4, bitLen >>> 0); dv.setUint32(n - 8, Math.floor(bitLen / 0x100000000));
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, H[i]);
  return out;
}
