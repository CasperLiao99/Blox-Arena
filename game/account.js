/* =====================================================================
   account.js — Blox Arena's own accounts (sign up / log in).

   Played from the game server (Play Online.bat, or the online game on
   Render) accounts are the server's (server.js): the same account and
   save on any computer or browser, and "Keep me logged in" keeps a login
   token in this browser (never the password), so the game opens logged
   in. The save is kept in this browser too and sent to the server a few
   seconds after it changes; if the server can't be reached you play on,
   and it goes up later (the newer copy wins).
   Opened as a file, or from a server that keeps no accounts (Render with
   no database set up: UPSTASH_REDIS_REST_URL / _TOKEN), accounts live in
   this browser only: the same account works in this browser on this
   computer. One made that way moves up to the server the first time it
   logs in there (logIn), its save with it.
   Like Roblox's, an account has a User ID (a number, the server gives it),
   a Username (how you log in; never changes) and a Display Name (what
   everyone sees; changed in Settings, once every 7 days). An account kept
   in this browser only has no User ID until it moves up to the server.
   Passwords are never stored: only a salted PBKDF2-SHA256 hash.
   ===================================================================== */
'use strict';

const API_TIMEOUT = 9000;           // ms before a request to the server counts as unanswered
const SYNC_DELAY = 4000;            // a changed save goes up this long after the last change...
const SYNC_MIN = 20000;             // ...and at most this often (a purchase or a claim: at once)
// this game's own id, new every time the page opens: one account plays in one game at a time, and
// the server tells its games apart by it (server.js takeOver: the newest one keeps the account)
const GAME_ID = (() => {
  try { const b = new Uint8Array(12); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return ''; }
})();
// this browser's own id, kept: a ban is on the devices its account played on too, and a guest's on its
// device only (server.js, the Owner, admins, kicks and bans). '' when the browser keeps nothing
const DEVICE_ID = (() => {
  try {
    let d = localStorage.getItem('bloxarena.did');
    if (!/^[0-9a-f]{24}$/.test(d || '')) {
      const b = new Uint8Array(12); crypto.getRandomValues(b);
      d = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('bloxarena.did', d);
    }
    return d;
  } catch (e) { return ''; }
})();

const Account = {
  user: null,     // { name: Username, dn: Display Name, id: User ID (null: none yet), dnNext: when dn can change again, role: 'owner', 'admin' or null }
  server: false,  // accounts are the game server's (else this browser's)
  token: null,    // your login there
  store: null,    // the real-money shop as the server has it: { on, items } (menus.js)
  paid: null,     // what you bought with real money, as the server has it: { cubes, prem }
  kicked: false,  // the account was opened in another game (net.js kick): nothing more is saved from this one

  async init() {
    if (/^https?:$/.test(location.protocol)) {
      const h = await api('GET', 'hello');
      // (no answer: as it was last time)
      this.server = h ? !!h.accounts : lsGet('bloxarena.srv') === '1';
      if (h) { this.store = h.store || null; lsSet('bloxarena.srv', this.server ? '1' : '0'); }
    }
    if (!this.server) { this.initLocal(); return; }
    this.token = readToken();
    if (!this.token) return;
    const r = await api('POST', 'session', { token: this.token });
    if (r && r.ok) { this.begin(r); return; }
    if (r && r.code === 'out') { dropToken(); this.token = null; return; }      // logged out (elsewhere, or it ran out)
    // the server didn't answer (or was busy): still you, on this browser's copy of your save (it goes up later)
    const last = lsGet('bloxarena.last');
    if (last) this.user = this.lastWho(last);
  },
  /** who you were the last time the server said it (begin), for when it can't be asked */
  lastWho(name) {
    let w = null;
    try { w = JSON.parse(lsGet('bloxarena.who') || 'null'); } catch (e) { w = null; }
    return w && typeof w === 'object' && String(w.name).toLowerCase() === name.toLowerCase()
      ? { name: w.name, dn: String(w.dn || w.name), id: +w.id || null, dnNext: +w.dnNext || 0, role: roleName(w.role) } : { name, dn: name, id: null, dnNext: 0, role: null };
  },
  initLocal() {
    try {
      const s = JSON.parse(localStorage.getItem('bloxarena.session') || 'null');
      const list = this.list();
      const acc = s && s.name && list[s.name.toLowerCase()];
      if (acc) this.user = this.localWho(acc);
    } catch (e) { this.user = null; }
  },
  list() {
    try { return JSON.parse(localStorage.getItem('bloxarena.accounts') || '{}') || {}; } catch (e) { return {}; }
  },
  saveList(l) { localStorage.setItem('bloxarena.accounts', JSON.stringify(l)); },
  localWho(acc) { return { name: acc.name, dn: acc.dn || acc.name, id: null, dnNext: acc.dnAt ? acc.dnAt + 7 * 86400000 : 0, role: null }; },
  /** the name everyone sees (Roblox's DisplayName): yours logged in, else null */
  shownName() { return this.user ? this.user.dn || this.user.name : null; },
  /** the Owner or an admin (server.js roleOf): kick and ban (the player card), the Bans list */
  isAdmin() { return !!(this.server && this.token && this.user && this.user.role); },
  isOwner() { return this.isAdmin() && this.user.role === 'owner'; },
  storageKey() { return this.user ? 'bloxarena.settings.u.' + this.user.name.toLowerCase() : 'bloxarena.settings'; },
  /** has anyone logged in here before? (the form opens on Log In, not Sign Up) */
  knownHere() { return !!lsGet('bloxarena.last') || Object.keys(this.list()).length > 0; },
  lastName() { return lsGet('bloxarena.last') || ''; },

  /** Roblox-style username rules: 3-20 letters/digits/underscore, at most one
      underscore, not at the start or end. Returns an error string or null. */
  checkName(n) {
    if (!n || n.length < 3 || n.length > 20) return 'Usernames must be 3 to 20 characters.';
    if (!/^[A-Za-z0-9_]+$/.test(n)) return 'Only letters, numbers and _ are allowed.';
    if (n[0] === '_' || n[n.length - 1] === '_') return 'Usernames can\'t start or end with _.';
    if ((n.match(/_/g) || []).length > 1) return 'Usernames can have at most one _.';
    return null;
  },
  /** Display Names (server.js badDisplayName): 3-20 letters, digits, _ or spaces (one at a time,
      not at the ends), with a letter or digit. Not unique: everyone also has their @username */
  checkDisplayName(n) {
    if (!n || n.length < 3 || n.length > 20) return 'Display names must be 3 to 20 characters.';
    if (!/^[A-Za-z0-9_ ]+$/.test(n)) return 'Display names can only have letters, numbers, _ and spaces.';
    if (/^ | $| {2}/.test(n)) return 'No spaces at the start or end of a display name, or two in a row.';
    if (!/[A-Za-z0-9]/.test(n)) return 'A display name needs a letter or a number.';
    return null;
  },
  checkPassword(p, name) {
    if (!p || p.length < 8) return 'Passwords must be at least 8 characters.';
    if (name && p.toLowerCase() === name.toLowerCase()) return 'Your password can\'t be your username.';
    if (/^(.)\1+$/.test(p)) return 'That password is too easy to guess.';
    return null;
  },

  /** dn: the Display Name (empty: the username) */
  async signUp(name, dn, pass, pass2, remember) {
    name = (name || '').trim();
    dn = String(dn || '').trim().replace(/\s+/g, ' ') || name;
    const e1 = this.checkName(name) || this.checkDisplayName(dn);
    if (e1) return e1;
    if (!this.server && this.list()[name.toLowerCase()]) return 'That username is already taken on this computer.';
    const e2 = this.checkPassword(pass, name);
    if (e2) return e2;
    if (pass !== pass2) return 'The passwords don\'t match.';
    if (this.server) {
      const r = await api('POST', 'signup', { name, dn, pass });
      if (!r) return 'Couldn\'t reach the game server: try again in a moment.';
      if (!r.ok) return r.error || 'Couldn\'t make the account.';
      this.begin(r, remember);
      return null;
    }
    const list = this.list();
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await derive(pass, salt);
    list[name.toLowerCase()] = { name, dn, salt, hash, created: Date.now() };
    try { this.saveList(list); } catch (e) { return 'Could not save the account (browser storage is blocked).'; }
    this.start(list[name.toLowerCase()], remember);
    return null;
  },

  async logIn(name, pass, remember) {
    name = (name || '').trim();
    if (this.server) {
      const r = await api('POST', 'login', { name, pass: pass || '' });
      if (!r) return 'Couldn\'t reach the game server: try again in a moment.';
      if (r.ok) { this.begin(r, remember); return null; }
      // an account made in this browser before accounts were kept on the server: moved up now
      // (its save comes along: begin keeps this browser's copy when the server has none)
      const acc = r.code === 'nouser' && this.list()[name.toLowerCase()];
      if (acc && await derive(pass || '', acc.salt, acc.hash.split(':')[0]) === acc.hash) {
        const s = await api('POST', 'signup', { name: acc.name, dn: acc.dn || acc.name, pass });
        if (!s) return 'Couldn\'t reach the game server: try again in a moment.';
        if (s.ok) { this.begin(s, remember); return null; }
        if (s.error) return s.error;
      }
      return r.error || 'Incorrect username or password.';
    }
    const acc = this.list()[name.toLowerCase()];
    if (!acc) return 'Incorrect username or password.';
    const hash = await derive(pass || '', acc.salt, acc.hash.split(':')[0]);
    if (!hash || hash !== acc.hash) return 'Incorrect username or password.';
    this.start(acc, remember);
    return null;
  },

  /** this browser's own accounts: you're in (acc: its entry in list()) */
  start(acc, remember) {
    const name = acc.name;
    this.user = this.localWho(acc);
    lsSet('bloxarena.last', name);
    try {
      if (remember) localStorage.setItem('bloxarena.session', JSON.stringify({ name }));
      else localStorage.removeItem('bloxarena.session');
    } catch (e) { /* ignore */ }
  },
  /** the server's accounts: you're in. r = { name, id, dn, dnNext, token?, data, paid }. The newer of
      the server's save and this browser's copy is the one used (an older server one: this one goes up) */
  begin(r, remember) {
    this.setWho(r);
    if (r.token) { this.token = r.token; writeToken(r.token, remember !== false); }
    lsSet('bloxarena.last', r.name);
    this.paid = r.paid || null;
    this.look = r.look && typeof r.look === 'object' ? r.look : null;     // (your look, from the website's Avatar Editor: Settings.load wears it)
    const key = this.storageKey();
    let local = null;
    try { local = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { local = null; }
    const remote = r.data && typeof r.data === 'object' ? r.data : null;
    if (remote && (!local || (+remote.savedAt || 0) >= (+local.savedAt || 0))) lsSet(key, JSON.stringify(remote));
    else if (local) this.push = true;
  },
  /** in the lobby with your save loaded (main.js welcome): what you paid for that isn't in it yet,
      and a save that's newer here than on the server goes up */
  ready() {
    if (!this.server || !this.token) return;
    this.applyPaid(this.paid);
    if (this.push) { this.push = false; this.sync(); }
    if (/[?&]paid=/.test(location.search)) this.waitPaid();      // (back from paying in this tab)
  },

  /** who you are, as the server says it (kept for when it can't be asked: lastWho) */
  setWho(r) {
    this.user = { name: String(r.name), dn: String(r.dn || r.name), id: +r.id || null, dnNext: +r.dnNext || 0, role: roleName(r.role) };
    lsSet('bloxarena.who', JSON.stringify(this.user));
  },
  /** a new Display Name (Settings, Account). null: done, else why not */
  async setDisplayName(dn) {
    dn = String(dn || '').trim().replace(/\s+/g, ' ');
    const e = this.checkDisplayName(dn);
    if (e) return e;
    if (!this.user) return 'Log in first.';
    if (dn === this.shownName()) return null;
    if (this.user.dnNext > Date.now()) return 'You can change your display name once every 7 days: next on ' + new Date(this.user.dnNext).toLocaleDateString() + '.';
    if (this.server) {
      if (!this.token) return 'Log in again first.';
      const r = await api('POST', 'dname', { token: this.token, dn });
      if (!r) return 'Couldn\'t reach the game server: try again in a moment.';
      if (!r.ok) {
        if (r.dnNext) { this.user.dnNext = +r.dnNext; lsSet('bloxarena.who', JSON.stringify(this.user)); }
        return (r.error || 'That didn\'t work.') + (r.dnNext ? ' Next: ' + new Date(+r.dnNext).toLocaleDateString() + '.' : '');
      }
      this.setWho(r);
    } else {
      const list = this.list(), acc = list[this.user.name.toLowerCase()];
      if (!acc) return 'That account isn\'t on this computer any more.';
      acc.dn = dn; acc.dnAt = Date.now();
      try { this.saveList(list); } catch (err) { return 'Could not save it (browser storage is blocked).'; }
      this.user = this.localWho(acc);
    }
    Settings.data.name = this.shownName(); Settings.save();
    G.player.name = this.shownName();
    Net.sendMe();                     // (online the server has it already: everyone in your server sees it)
    return null;
  },

  logOut() {
    if (this.server && this.token) {
      this.flush();
      api('POST', 'logout', { token: this.token });
      dropToken();
    }
    this.user = null; this.look = null;
    try { localStorage.removeItem('bloxarena.session'); } catch (e) { /* ignore */ }
    setTimeout(() => location.reload(), this.server ? 300 : 0);
  },

  // ------------------------------------------------------------ the save, to the server
  /** the account was opened in another game, which has it now (net.js kick): this one saves nothing
      more, here or on the server (its save is older than that game's, and would write over it) */
  kick() {
    this.kicked = true;
    clearTimeout(this.syncT); this.syncT = null;
    clearInterval(this.paidI);
  },
  /** the save changed (Settings.save) */
  saved() {
    if (!this.server || !this.token || this.kicked) return;
    clearTimeout(this.syncT);
    this.syncT = setTimeout(() => this.sync(), Math.max(SYNC_DELAY, SYNC_MIN - (Date.now() - (this.syncAt || 0))));
  },
  /** now (a purchase, a claim) */
  saveNow() { if (this.server && this.token && !this.kicked) { clearTimeout(this.syncT); this.sync(); } },
  async sync() {
    clearTimeout(this.syncT); this.syncT = null;
    if (!this.server || !this.token || !Settings.data || this.kicked) return;
    this.syncAt = Date.now();
    const r = await api('POST', 'save', { token: this.token, data: Settings.data, gid: GAME_ID });
    if (!r) { if (!this.kicked) this.syncT = setTimeout(() => this.sync(), 30000); }     // no answer: again later
    else if (r.ok) this.applyPaid(r.paid);
    else if (r.code === 'kicked') Net.onKick(r.kick || {});        // (another game has the account: its link was down when that one joined)
  },
  /** leaving the page: a save still waiting goes now */
  flush() {
    if (!this.syncT || !this.server || !this.token || !Settings.data || this.kicked) return;
    clearTimeout(this.syncT); this.syncT = null;
    try { navigator.sendBeacon('/api/save', new Blob([JSON.stringify({ token: this.token, data: Settings.data, gid: GAME_ID })], { type: 'application/json' })); } catch (e) { /* ignore */ }
  },

  // ------------------------------------------------------------ real money (server.js: Stripe, and Credit)
  async fetchStore() {
    if (!/^https?:$/.test(location.protocol) || Date.now() - (this.storeAt || 0) < 30000) return;
    this.storeAt = Date.now();
    // (your Credit too: it may have been added on the website meanwhile)
    if (this.server && this.token) api('POST', 'paid', { token: this.token }).then(x => { if (x && x.ok) this.applyPaid(x.paid); });
    const r = await api('GET', 'store');
    if (r && r.ok) { this.store = r.store || null; if (Menus.screen === 'shop' || Menus.screen === 'pass') Menus.render(); }
  },
  /** your Credit, in cents (server.js: dollars kept on the account, Roblox's Credit) */
  credit() { return (this.paid && this.paid.cr) | 0; },
  /** the Owner's Credit has no end (server.js paidOf: their ask, 2026-12-14) */
  creditInf() { return !!(this.paid && this.paid.inf); },
  /** your Credit, as it's shown: the Owner's ∞ */
  creditText() { return this.creditInf() ? '∞' : cents(this.credit()); },
  /** Credit works here: logged in on this server, it has Credit switched on, and it can be added (or you have some) */
  creditOk() { const s = this.store; return !!(s && s.credit && this.server && this.user && this.token && (s.on || this.credit() > 0 || this.creditInf())); },
  /** one of the shop's real-money items: with Credit, Roblox's way (a box, then it's yours at once:
      Menus.creditBuy); else Stripe's payment page */
  buy(id) {
    if (this.creditOk()) { Menus.creditBuy(id); return; }
    this.card(id);
  },
  /** bought with your Credit: no payment page. true: done (what you bought is in: applyPaid) */
  async spend(id) {
    const it = Menus.storeItem(id);
    if (!it || this.spending || !this.token) return false;
    this.spending = true;
    const r = await api('POST', 'spend', { token: this.token, item: id, usd: it.usd });
    this.spending = false;
    if (!r) { UI.toast('Couldn\'t reach the game server: nothing was bought. Try again in a moment.'); return false; }
    if (r.store) this.store = r.store;              // (its price changed: the new one)
    if (r.paid) this.applyPaid(r.paid);
    if (!r.ok) { UI.toast(r.error || 'That didn\'t work.'); return false; }
    Sfx.play('roundWin', 0.5);
    return true;
  },
  /** Credit, paid for on Stripe's page (a new tab): it arrives here by itself */
  async addCredit(n) {
    if (!this.store || !this.store.on) { UI.toast('Adding Credit isn\'t switched on for this server yet.'); return; }
    if (!this.server || !this.user || !this.token) { UI.toast('Log in to your account to add Credit.'); return; }
    const win = window.open('', '_blank');        // (opened by the click itself, so it isn't blocked)
    if (win) try { win.document.write('<p style="font:600 18px system-ui;padding:24px">Opening the checkout…</p>'); } catch (e) { /* ignore */ }
    const r = await api('POST', 'addcredit', { token: this.token, n });
    if (r && r.ok && r.url) {
      if (win) win.location.href = r.url; else location.href = r.url;
      UI.toast('Finish paying in the new tab: your Credit arrives here by itself.');
      this.waitPaid();
    } else {
      if (win) win.close();
      UI.toast((r && r.error) || 'The payment page couldn\'t be opened: try again in a moment.');
    }
  },
  /** one of the shop's real-money items on Stripe's payment page, in a new tab; what you buy arrives
      here by itself once it's paid */
  async card(id) {
    const s = this.store;
    if (!s || !s.on) {
      UI.toast(/^https?:$/.test(location.protocol) ? 'Buying with real money isn\'t switched on for this server yet.' : 'Buying with real money only works in the online game.');
      return;
    }
    if (!this.server || !this.user || !this.token) { UI.toast('Log in to your account to buy: guests can\'t.'); return; }
    const win = window.open('', '_blank');        // (opened by the click itself, so it isn't blocked)
    if (win) try { win.document.write('<p style="font:600 18px system-ui;padding:24px">Opening the checkout…</p>'); } catch (e) { /* ignore */ }
    const r = await api('POST', 'buy', { token: this.token, item: id });
    if (r && r.ok && r.url) {
      if (win) win.location.href = r.url; else location.href = r.url;
      UI.toast('Finish paying in the new tab: what you bought arrives here by itself.');
      this.waitPaid();
    } else {
      if (win) win.close();
      UI.toast((r && r.error) || 'The payment page couldn\'t be opened: try again in a moment.');
    }
  },
  /** asks the server every few seconds whether the payment came in (20 minutes at most) */
  waitPaid() {
    clearInterval(this.paidI);
    const until = Date.now() + 20 * 60000;
    this.paidI = setInterval(async () => {
      if (Date.now() > until || !this.token) { clearInterval(this.paidI); return; }
      const r = await api('POST', 'paid', { token: this.token });
      if (r && r.ok && this.applyPaid(r.paid)) clearInterval(this.paidI);
    }, 4000);
  },
  /** what you bought that this save doesn't have yet goes in (once: the save keeps how much of it
      it has, so another computer or a reload never adds it twice) */
  applyPaid(paid) {
    const d = Settings.data;
    if (!paid || !d) return false;
    const was = this.paid && typeof this.paid.cr === 'number' ? this.paid.cr : null;
    this.paid = paid;
    if (!d.paidSeen || typeof d.paidSeen !== 'object') d.paidSeen = { cubes: 0 };
    let got = false;
    // Credit came in (a top-up, here or on the website)
    if (was !== null && (paid.cr | 0) > was) { Tasks.toast('Credit added', `+${cents((paid.cr | 0) - was)}: you have ${cents(paid.cr | 0)}.`); got = true; }
    else if (was !== null && (paid.cr | 0) !== was && Menus.screen) Menus.render();
    const add = (paid.cubes | 0) - (d.paidSeen.cubes | 0);
    if (add > 0) { d.paidSeen.cubes = paid.cubes | 0; Tasks.give(add, 'Purchase complete!'); got = true; }
    if (paid.prem && !d.pass.prem) {
      d.pass.prem = true; Settings.save();
      Tasks.toast('Premium Pass', 'Unlocked: your Premium rewards are waiting in the Pass!');
      got = true;
    }
    if (got) { this.saveNow(); if (Menus.screen) Menus.render(); }
    return got;
  }
};
addEventListener('pagehide', () => Account.flush());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Account.flush(); });

// ---------------------------------------------------------------- the server, and this browser's storage
/** a request to server.js's /api: its answer, or null if it didn't answer (a failure on its side,
    such as its database not answering, counts as no answer: a save is tried again, a login kept) */
async function api(method, name, body) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl && setTimeout(() => ctl.abort(), API_TIMEOUT);
  try {
    const r = await fetch('/api/' + name, { method, cache: 'no-store', signal: ctl ? ctl.signal : undefined,
      headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    if (r.status >= 500) return null;
    const j = await r.json().catch(() => null);
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; } finally { if (t) clearTimeout(t); }
}
const roleName = r => (r === 'owner' || r === 'admin' ? r : null);
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
/** the login token: kept (Keep me logged in) or for this tab only */
function readToken() { try { return localStorage.getItem('bloxarena.token') || sessionStorage.getItem('bloxarena.token'); } catch (e) { return null; } }
function writeToken(t, keep) {
  try { localStorage.removeItem('bloxarena.token'); sessionStorage.removeItem('bloxarena.token'); (keep ? localStorage : sessionStorage).setItem('bloxarena.token', t); } catch (e) { /* ignore */ }
}
function dropToken() { try { localStorage.removeItem('bloxarena.token'); sessionStorage.removeItem('bloxarena.token'); } catch (e) { /* ignore */ } }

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
