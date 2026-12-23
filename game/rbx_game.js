/* =====================================================================
   rbx_game.js — a map's scripts, running (their ask, 2026-12-22: "add
   LocalScript and Script and ModuleScript ... script use Lua the same as
   roblox studio"): what's between them and the game. A map with scripts
   (def.tree) has two worlds of Instances while it's played: the server's,
   where its Scripts run, and this player's game's, where the LocalScripts
   do (rbx.js VM, one each; rbx_map.js makes both from the map, rbx_net.js
   tells the player's what the server's changes). Here:
     in    who's where and how healthy (the game's Agents, each a Model
           with a Humanoid in both), the camera, the pointer, the keys,
           what a GUI, a ClickDetector or a ProximityPrompt is done to
     out   the parts as they are now (liveparts.js), the GUIs, lights and
           Decals drawn (instances.js), a body's Health, speed and place,
           sounds, explosions, Lighting, the camera, Output
   Alone, and in a test in the Map Studio, both worlds are in the page.
     Online (far), in a lobby or a match, the server's is on the game's server, one for everyone in it (rbx_worker.js):
   here only this player's own, told what changes (Net 'rx'). The bodies in it are the server's Characters, each put
   where the game has that player. Somebody watching a match (see) has what changes, and no scripts of their own.
     An object that's drawn has a raw: as instances.js has a map's object
   (every property by its short key, k: what's in it), the same one as long
   as it lives; what a script changes is changed in it (RbxMap.touch).
     Lengths: a script's in studs, the game's in units, 2 studs each.
   ===================================================================== */
'use strict';

/** the language and Roblox's classes: fetched the first time they're wanted (a map with scripts, the script editor) */
const RBX_FILES = ['luau.js', 'rbx_data.js', 'rbx_types.js', 'rbx.js', 'rbx_lib.js', 'rbx_map.js', 'rbx_net.js', 'liveparts.js'];

/** the browser's keys, as Roblox's KeyCodes (the rest go by the same name) */
const RBX_KEYS = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'LeftShift', ShiftRight: 'RightShift', ControlLeft: 'LeftControl', ControlRight: 'RightControl',
  AltLeft: 'LeftAlt', AltRight: 'RightAlt', MetaLeft: 'LeftSuper', MetaRight: 'RightSuper', Enter: 'Return', Equal: 'Equals', BracketLeft: 'LeftBracket', BracketRight: 'RightBracket', Backslash: 'BackSlash',
  NumpadEnter: 'KeypadEnter', NumpadAdd: 'KeypadPlus', NumpadSubtract: 'KeypadMinus', NumpadMultiply: 'KeypadMultiply', NumpadDivide: 'KeypadDivide', NumpadDecimal: 'KeypadPeriod', ContextMenu: 'Menu', PrintScreen: 'Print'
};
const RBX_NUMS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const RBX_PADS = ['ButtonA', 'ButtonB', 'ButtonX', 'ButtonY', 'ButtonL1', 'ButtonR1', 'ButtonL2', 'ButtonR2', 'ButtonSelect', 'ButtonStart', 'ButtonL3', 'ButtonR3', 'DPadUp', 'DPadDown', 'DPadLeft', 'DPadRight'];
function rbxKey(code) {
  const m = /^(Key|Digit|Numpad)([A-Z]|\d)$/.exec(code);
  return m ? (m[1] === 'Key' ? m[2] : (m[1] === 'Numpad' ? 'Keypad' : '') + RBX_NUMS[m[2]]) : RBX_KEYS[code] || code;
}
/** and back: the browser's key a KeyCode is (a prompt's KeyboardKeyCode) */
function rbxCode(name) {
  if (/^[A-Z]$/.test(name)) return 'Key' + name;
  const n = RBX_NUMS.indexOf(name.replace(/^Keypad/, ''));
  if (n >= 0) return (/^Keypad/.test(name) ? 'Numpad' : 'Digit') + n;
  return Object.keys(RBX_KEYS).find(k => RBX_KEYS[k] === name) || name;
}
const RG_LATE = 110;          // ms: what the server's scripts move is drawn that far behind it, between two of its news (20 a second)
/** what a GUI object's place and size on the screen are heard of by (GetPropertyChangedSignal) */
const RG_ABS = new Set(['AbsolutePosition', 'AbsoluteSize', 'AbsoluteContentSize', 'TextBounds', 'AbsoluteCanvasSize', 'AbsoluteWindowSize'].map(k => 'p:' + k));
/** what happens to a ProximityPrompt (instances.js), as its events */
const RG_SAID = { Shown: 'PromptShown', Hidden: 'PromptHidden', HoldBegan: 'PromptButtonHoldBegan', HoldEnded: 'PromptButtonHoldEnded', Triggered: 'Triggered', Ended: 'TriggerEnded' };
/** the sounds a Sound can play: the game's own, by the names its SoundId has in the Map Studio */
const SOUND_IDS = new Set(INST_SCHEMA.Sound.p.find(x => x[0] === 'sid')[2].filter(x => x !== 'none'));
const _rbxV = new THREE.Vector3(), _rbxQ = new THREE.Quaternion();

const RbxGame = {
  on: false, ready: false, want: null, due: null,
  far: false, see: false, there: false,                    // online: the server's scripts aren't in this page; you only watch; it's told us all there is
  n: 0, asks: 0, puts: 0,                                  // which of the server's worlds (rx n); how often we've asked for one; how often a script there has moved you
  sv: null, cv: null, sn: null, cn: null, me: null,        // the server's world and this player's, their ends of rbx_net.js; the Player (the server's)
  bs: new Map(),                                           // an Agent -> its body: { a, s, c (its Models, the server's and ours), hs, hc (their Humanoids), life, hp, mhp ... }
  ownCam: false, fov: null,                                // a script has the camera (Scriptable); a FieldOfView of a script's

  load() {
    if (this.got) return this.got;
    const one = f => new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'game/' + f; e.async = false; e.onload = ok; e.onerror = () => no(new Error(f)); document.head.appendChild(e); });
    this.got = Promise.all(RBX_FILES.map(one)).then(() => { this.ready = true; });
    this.got.catch(() => { this.got = null; });          // (tried again next time)
    return this.got;
  },

  // ================================================================ begun and stopped
  /** a map's come on (world.js load, swapBoxes): its scripts begin with the next frame, once whoever's in it is there. (Not while the
      Map Studio edits it: a test there starts them itself) */
  loaded(def) { this.due = def && def.tree && !(typeof Studio !== 'undefined' && Studio.on) ? def : null; },
  start(def) {
    this.stop();
    if (!def || !def.tree) return;
    this.want = def;
    const go = () => {
      if (this.want !== def || this.on) return;
      try { this.begin(def); } catch (e) { console.error('scripts:', e); this.out('Server', 'error', 'The map\'s scripts couldn\'t be started: ' + e.message, null, 0); this.stop(); }
    };
    if (this.ready) go();
    else this.load().then(go, e => this.out('Server', 'error', `The scripts couldn't be loaded (${e.message}): they need the connection to the game's server once.`, null, 0));
  },
  /** the map as rbx_map.js reads it: a test's Cameras (still among its parts) told apart as a published map's are; the light its theme gives
      it, if it has none of its own; no Rigs where there are none (a match) */
  defOf(d) {
    const t = d.tree, cams = (d.cams || []).slice(), c = t.c.slice();
    d.boxes.forEach((b, i) => { if (!isCam(b)) return; const p = b[12] || {}; cams.push([d.ids[i], b[0], b[1], b[2], b[11] || 0, p.fov || 70]); c.push([d.ids[i], t.n[i] || b[10] || 0, t.p[i] || 0, p.k, p]); });
    const rigs = G.state !== 'match' && G.state !== 'spec';
    return Object.assign({}, d, { cams, light: d.light || Lighting.ofTheme(d.theme), rigs: rigs ? d.rigs : [], tree: Object.assign({}, t, { c, r: rigs ? t.r : [] }) });
  },
  /** the map's scripts run on the game's server: a lobby or a match with others in it, or one being watched (the Shooting Range, a match against
      bots and a test in the Map Studio are this page's own) */
  isFar() { return G.state === 'lobby' ? Net.online : G.state === 'match' ? !!Match.net : G.state === 'spec'; },
  begin(def) {
    const far = this.far = this.isFar(), see = this.see = far && (G.state === 'spec' || (G.state === 'match' && !!Match.watching));
    const D = this.defOf(def), studio = typeof Studio !== 'undefined' && Studio.on, say = side => (kind, text, o, line) => this.out(side, kind, text, o, line);
    this.def = def; this.on = true; this.bs = new Map(); this.byRaw = new WeakMap(); this.rids = 0; this.nth = 0;
    this.comes = []; this.goes = []; this.clicks = new Set(); this.vfs = new Set(); this.adorned = new Map(); this.carried = new Map(); this.carryDue = new Set(); this.voices = new Map(); this.sizeL = new Map(); this.noSound = new Set();
    this.heard = new Set(); this.aim = null; this.fov = null; this.ownCam = false; this.guiDue = true; this.litDue = false; this.litAt = 0; this.broken = 0; this.pg = null; this.ptr = null; this.vps = ''; this.insetT = 0;
    this.bends = new Set(); this.dyes = new Set(); this.twists = new Set();          // (bodies whose joints, whose looks have been changed; Motor6Ds with a Transform of a script's)
    this.mail = []; this.mailT = 0; this.zT = 0; this.zOff = null; this.slides = new Map(); this.loose = new Set(); this.looseT = 0; this.owner = false; this.clock = 0; this.there = !far; this.rigTo = new Map();
    const sv = this.sv = far ? null : new Rbx.VM({ side: 'server', studio, out: say('Server'), host: this.host(false) });
    const cv = this.cv = new Rbx.VM({ side: 'client', studio, out: say('Client'), host: this.host(true) });
    cv.still = see;
    const mine = RbxMap.build(cv, D).rigs;
    this.rigM = far ? mine : RbxMap.build(sv, D).rigs;
    Live.start(cv, q => this.raws(q));
    Live.limb = q => this.limb(q);
    // (what's on somebody: gone with their body while that's a ragdoll; what they wear, with their body in their own eyes)
    Live.unseen = (q, on) => { const m = on.char, a = m && m.ag && m.ag.a; return !!a && !a.rig.root.visible && (!a.alive || q.within(m)); };
    this.follow(cv); if (sv) this.bodies(sv); this.bodies(cv);
    // (what the map has of those already. Its Attachments in no part: theirs to draw from here on)
    Inst.dropLoose();
    cv.game.each(q => {
      if (q.cls.name === 'ClickDetector') { if (q.top === cv.workspace) this.clicks.add(q); }
      else if (q.is('LayerCollector') && q.p.Adornee) this.adorn(q);
      else if (q.char ? q.top === cv.workspace && q.kids.some(k => this.drawn(k) && !this.bare(k)) : this.floats(q)) this.carryDue.add(q);
    });
    const sn = this.sn = far ? null : new RbxNet.Server(sv, (p, l) => this.cn.got(l), true);
    const cn = this.cn = new RbxNet.Client(cv, far ? m => { this.mail.push(m); } : m => sn.got(this.me, m), !far, { me: o => this.mine(o), char: (p, m) => { if (p === cv.me) cv.myChar = m; if (!far) this.link(); },
      go: t => this.went(t), do: l => this.bid(l), body: (m, l) => this.rigAt(m, l), own: on => { this.owner = on; this.loose.clear(); if (on) for (const A of Physics.asms) A.told = false; }, slide: far ? (o, c) => this.slide(o, c) : null,
      health: far ? (h, v) => { const b = h.parent && h.parent.ag; if (b && b.a.mapRig) this.rigHp(b, v); } : null, time: t => this.told(t) });
    // this player's own things
    cv.mouse = cv.make('PlayerMouse');
    this.camera(); this.devices(cv); this.eye();
    Inst.hear = (what, pr) => { if (this.on) this.said(what, pr); };
    Guis.emit = (o, ev, ...a) => { if (this.on) this.gui(o, ev, a); };
    if (far) {
      // (does anything in the map listen for those? Only its server's scripts know, and they're there: their text is here)
      const text = JSON.stringify([def.tree, def.boxes, def.ui]);
      this.rmb = text.includes('RightMouseClick'); this.chats = text.includes('Chatted');
      this.ask();
      return;
    }
    // the server's scripts first (the Rigs are there already), then the player comes in, as on Roblox
    this.people();
    // (a match's sides are Teams)
    const side = G.state === 'match' && !Combat.ffa && TEAM_SIDES.includes(G.player.team) ? G.player.team : '';
    if (side) for (const k of sidesOf(Match.mode)) RbxNet.team(sv, k);
    sv.drain();
    const U = Account.user;
    this.me = RbxNet.addPlayer(sv, { name: (U && U.name) || G.player.name || 'Player1', id: (U && U.id) || -1, dn: (U && U.dn) || G.player.name || '', team: side });
    sn.join(this.me);
    cv.drain(); sv.drain();
    this.people();
    sn.flush(); this.link(); cv.drain();
    this.signs();
    for (const q of sv.game.all()) if (q.auto && (q.top === sv.workspace || q.top.cls.name === 'SoundService')) q.set('Playing', true);
  },
  /** a sign or a prompt of a script's reach: drawn from its own objects from here on, so what's done to it is told */
  signs() { for (const q of this.cv.parts) if (!q.char && q.all().some(k => k.is('LayerCollector') || k.cls.name === 'ProximityPrompt')) Live.flag(q, LV_OBJS); },

  // ---------------------------------------------------------------- online: the game's server has the map's Scripts (server.js "a map's scripts")
  /** we have the map up: let in, please */
  ask() { this.there = false; this.n = 0; this.puts = 0; this.mail = []; Net.send({ t: 'rx', up: this.def.id, rev: this.def.rev | 0, u: ++this.asks }); },
  /** its word (net.js): { on: our asking, n: the world we're in now, 0: none }, { n, l: [what's changed] }, { n, out: a line of Output's (the Owner's and
      admins': the browser's console) }, { n, end: why } it's stopped */
  net(m) {
    if (!this.on || !this.far) return;
    if (m.on !== undefined) { if (m.on === this.asks) { this.n = m.n | 0; if (!this.n) this.plain(); } return; }
    if (!this.n || m.n !== this.n) return;
    if (Array.isArray(m.l)) { try { this.cn.got(m.l); } catch (e) { this.broke(e); } }
    else if (Array.isArray(m.out)) console[m.out[0] === 'error' ? 'error' : m.out[0] === 'warn' ? 'warn' : 'log'](`[${m.out[2]}] ${m.out[1]}`);
    else if (m.end) { if (Account.isAdmin()) Chat.system(`This map's scripts have stopped: ${m.end}.`); this.plain(); }
  },
  /** everything the server's scripts have made of the map is here, and we're in it. t: its clock */
  went(t) {
    const cv = this.cv;
    this.there = true; this.clock = +t - Date.now() || 0;
    this.crowd(); this.signs();
    // (somebody who watched and has joined: their scripts, which waited for that)
    if (!this.see) for (const q of cv.game.all()) if (q.is('BaseScript')) cv.check(q);
  },
  /** in it now, not watching any more (an FFA server's match: match.js joined) */
  joined() { if (this.on && this.far && this.see) { this.see = this.cv.still = false; this.ask(); } },
  /** no scripts on it after all, or they've stopped: the map as it was made */
  plain() {
    const d = Object.assign({}, World.def, { tree: null });
    this.stop();
    World.swapBoxes(d); Inst.setScreen(d.ui);
    if (G.state !== 'match' && G.state !== 'spec') Rigs.spawn(d);
  },
  /** connected, moved to another server, or cut off, in a lobby with scripts: that server's now, or this page's own. From the start (net.js) */
  rehome() {
    const m = MAPS.lobby;
    if (G.state !== 'lobby' || !m.tree || this.due) return;
    World.swapBoxes(m); Rigs.spawn(m); Inst.setScreen(m.ui);
  },
  /** what a script on the server does with your body: this game has it, so it does it */
  bid(l) {
    const p = G.player, b = this.bs.get(p), V = v => RbxT.v3(+v[0] || 0, +v[1] || 0, +v[2] || 0);
    if (l[0] === 'move') { this.puts++; if (p.alive) this.put(p, { x: l[1], y: l[2], z: l[3], yaw: l[4] }); }
    else if (l[0] === 'walk') { const d = l[3] && V(l[3]); if (b && b.hc) p.goal = l[1] ? { h: b.hc, p: V(l[1]), part: l[2] ? this.cn.get(l[2]) : null, t: 0 } : d && d.len() > 0.01 ? { h: b.hc, dir: d } : null; }
    else if (l[0] === 'spawn' && G.state === 'lobby') p.spawn(MAPS.lobby.spawn);
  },
  /** a Rig has got to [x, y, z, which way it faces, its speed (studs a second), on the ground] */
  rigAt(m, l) { const w = this.rigTo.get(m) || []; w.push({ t: this.zT, v: l }); if (w.length > 40) w.shift(); this.rigTo.set(m, w); },
  /** what's told next was so at t (ms, the clock of the server's world). Its clock to ours: the quickest news there's been; it may creep up a little */
  told(t) { const off = performance.now() - t; this.zT = t; this.zOff = this.zOff === null || off > this.zOff + 1000 ? off : Math.min(off, this.zOff + 0.1); },
  /** of w ([{ t, v }], in order): the two the moment drawn now is between, and how far: [a, b, k] */
  between(w, now) {
    const at = now - (this.zOff || 0) - RG_LATE;
    while (w.length > 1 && w[1].t <= at) w.shift();
    return w.length > 1 && w[0].t < at ? [w[0].v, w[1].v, (at - w[0].t) / (w[1].t - w[0].t)] : [w[0].v, w[0].v, 0];
  },
  /** those Rigs, there smoothly (the news of them comes 20 times a second) */
  lead() {
    const now = performance.now();
    for (const [m, w] of this.rigTo) {
      const b = m.ag, a = b && b.a;
      if (m.dead) { this.rigTo.delete(m); continue; }
      if (a) a.lead = true;          // (its own weight and feet are the server's: rigs.js update)
      if (!a || !a.alive) continue;
      const [p, q, s] = this.between(w, now), k = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) > 5 ? 1 : s;          // (further: put there)
      a.pos.set(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
      a.vel.set(q[4] / 2, q[5] / 2, q[6] / 2); a.grounded = !!q[7];
      a.bodyYaw = a.yaw = lerpAngle(p[3], q[3], k);
    }
  },
  /** a part the server has moved. One it keeps moving (a tween, a door): smoothly. false: it's there at once */
  slide(o, c) {
    const w = this.slides.get(o), v = c || RbxT.CF0, last = w && w[w.length - 1];
    if (!last || this.zT - last.t > 250 || (o.lv && o.lv.b.asm) || last.v.pos().sub(v.pos()).len() > 12) { this.slides.set(o, [{ t: this.zT, v }]); return false; }
    if (this.zT > last.t) w.push({ t: this.zT, v }); else last.v = v;
    return true;
  },
  glide() {
    const now = performance.now();
    for (const [o, w] of this.slides) {
      const [p, q, k] = this.between(w, now), c = k ? p.lerp(q, k) : p;
      if (o.dead) { this.slides.delete(o); continue; }
      if (c !== w.at) { w.at = c; RbxLib.place(o, c); }
      if (w.length === 1 && now - (this.zOff || 0) - w[0].t > 1000) this.slides.delete(o);
    }
  },
  /** what this player's scripts have to say to the server's: 30 times a second at most, and no more than it takes (server.js RB_MSG, RB_RATE);
      and where the parts that fall have got to, if this game's the one that says so */
  post() {
    const now = performance.now(), n = this.n;
    if (!n) return;
    if (this.mail.length && now >= this.mailT) {
      const l = [];
      let size = 0;
      while (this.mail.length) {
        const k = new Blob([JSON.stringify(this.mail[0])]).size;
        if (k > 30000) { this.mail.shift(); this.out('Client', 'error', 'What a RemoteEvent or RemoteFunction was sent is too big (30 KB at most)', null, 0); continue; }
        if (l.length && size + k > 6000) break;
        l.push(this.mail.shift()); size += k;
      }
      this.mailT = now + Math.max(33, size / 170);
      if (l.length) Net.send({ t: 'rx', n, l });
    }
    // (this game says where the loose parts are, when the server has picked it: all of them once, those that had come to rest before that too)
    if (!this.owner || !this.loose.size || now < this.looseT) return;
    this.looseT = now + 100;
    const o = [], r = v => Math.round(v * 1000) / 1000;
    for (const q of this.loose) {
      this.loose.delete(q);
      if (q.id === null || q.dead) continue;
      const c = q.p.CFrame, t = c.quat();
      o.push([q.id, r(c.x), r(c.y), r(c.z), r(t[0]), r(t[1]), r(t[2]), r(t[3])]);
      if (o.length >= 60) break;
    }
    if (o.length) Net.send({ t: 'rx', n, o });
  },
  stop() {
    this.want = null; this.due = null;
    if (!this.on) return;
    try { if (this.sv) this.sv.stop(); this.cv.stop(); } catch (e) { console.error('scripts:', e); }
    this.on = false; this.n = 0; this.owner = false; this.rigTo = new Map();
    for (const v of this.voices.values()) if (v.h) v.h.stop();
    for (const [a, b] of this.bs) {
      a.ws = a.jp = undefined; a.belt = a.goal = null; a.held = a.led = a.lead = a.noTurn = a.headless = false;
      if (b.made) this.rigGone(a); else this.undress(b);
    }
    for (const c of this.carried.values()) { Inst.drop(c.q); if (c.grp.parent) c.grp.parent.remove(c.grp); }
    Inst.hear = null; Guis.emit = null; Guis.hand = false;
    Live.clear();
    if (this.acts) this.acts.innerHTML = '';
    // (a FieldOfView of a script's: gone with it. In the Studio nobody else would put it back)
    if (this.fov !== null) { World.camera.fov = Settings.data.fov; World.camera.updateProjectionMatrix(); }
    this.ownCam = false; this.fov = null; this.bs = new Map();
    this.sv = this.cv = this.sn = this.cn = this.me = this.pg = this.rigM = null; this.voices = new Map(); this.carried = new Map();
  },

  /** a line of Output's (the Map Studio's; anywhere else the browser's console has it): text, from which script, which line */
  out(side, kind, text, o, line) {
    const from = o && o.from, src = side + (o ? ` - ${Luau.dec(o.name)}${line ? ':' + line : ''}` : '');
    if (typeof Studio !== 'undefined' && Studio.on) StudioUI.out(text, { print: '', warn: 'warn', error: 'err', info: 'info' }[kind], { id: from ? from.id : null, path: from ? from.path : [], line, src });
    else console[kind === 'error' ? 'error' : kind === 'warn' ? 'warn' : 'log'](`[${src}] ${text}`);
  },
  /** a mistake of this file's own, not of a script's: told once, the game goes on */
  broke(e) { console.error('scripts:', e); if (!this.broken++) this.out('Client', 'error', 'The game had a problem running this map\'s scripts: ' + e.message, null, 0); },

  // ================================================================ a frame (main.js, once everybody's moved and the parts have fallen)
  frame(dt) {
    if (this.due && !this.wait()) { const d = this.due; this.due = null; this.start(d); }
    if (!this.on || !this.there) return;
    try {
      const { sv, cv, sn, far } = this;
      this.G0 = G.frame;
      this.untwist();
      if (far) { this.lead(); this.crowd(); } else this.people();
      Live.sync(far ? (q, on) => { if (this.owner && !on) this.loose.add(q); return null; } : q => (q.id !== null ? sn.get(q.id) : null));
      for (const c of this.carried.values()) this.ride(c);
      this.eye(); this.hover(); this.moves(); this.sizes();
      if (far) this.glide(); else { sv.step(dt); sn.flush(); this.link(); }
      cv.step(dt); cv.render(dt);
      // what they've made of it
      this.dress();
      Live.settle();
      this.carry();
      this.screens();
      Rules.grav = clamp(cv.workspace.val('Gravity') / 196.2, 0, 50);
      for (const b of this.bs.values()) this.walk(b);
      this.light(); this.look(); this.hum(dt);
      if (far) this.post();
    } catch (e) { this.broke(e); }
  },
  /** not yet: still finding out whether there's a server (the page has just opened); watching the made-up FFA server's match, till you Join */
  wait() {
    if (G.state === 'match') return Match.watching && !Match.net;
    return G.state === 'lobby' && Net.enabled && Net.wanted && !Net.online && !!Net.ws && G.t < 6;
  },

  // ================================================================ what a script asks of the game (rbx_lib.js: vm.host)
  host(mine) {
    const bodyOf = m => (m && m.ag) || null, twin = o => (mine ? o : this.cn && o.id !== null ? this.cn.get(o.id) : null);
    return {
      health: (h, v) => {
        const b = bodyOf(h.parent);
        if (!b) return undefined;
        const a = b.a;
        if (this.far) {
          // (your own, all of it, taken by a LocalScript: the server's told; anything else is only a number here)
          if (a === G.player && v <= 0 && a.alive) Net.send({ t: 'rx', n: this.n, die: 1 });
          return undefined;
        }
        // (in a player's own game: only their own body, and only to go down; anything else is only a number there, as Roblox's)
        if (mine && b.s && (a !== G.player || v > 0)) return undefined;
        if (!a.alive) return v > 0 ? false : undefined;
        if (G.state === 'match' && Match.phase !== 'fight') return false;
        if (a === G.player && v < a.hp && AdminTools.get('god')) return false;
        if (v <= 0) { a.hp = b.hp = 0; a.lastHitBy = null; Combat.kill(a, null, null, false, null, null); return undefined; }
        if (a === G.player && v < a.hp) { UI.hurt(a.hp - v, null); Sfx.play('hurt', 0.5); }
        a.hp = b.hp = v;
        return undefined;
      },
      kick: (p, why) => this.kick(p, why), spawn: () => this.respawn(),
      move: (m, part, c) => (!this.far || (m.ag && m.ag.a === G.player) ? this.move(m, part, c) : false),
      joints: m => { const b = m.ag; if (!b) return; b.key = ''; if (m === (b.c || b.s)) { this.bends.add(b); this.dyes.add(b); } },
      // (a body's part that nothing holds any more: a part by itself from here on, so it falls; or it's been put back on)
      loosed: q => { if (!mine) return; if (!q.char) Live.flag(q, LV_FORM); else if (q.lv) { const l = new Set(); Live.take(q, l); for (const p of l) Live.flag(p, LV_FORM); } this.carryDue.add(q); },
      pose: w => { const q = w.parent, b = q && q.char && q.char.ag; return b ? this.pose(b, q.std) : null; },
      walk: (h, p, part, dir) => { const b = bodyOf(h.parent); if (b && (!this.far || b.a === G.player)) b.a.goal = p ? { h, p, part, t: 0 } : dir.len() > 0.01 ? { h, dir } : null; },
      speed: (o, k) => {
        const lin = k === 'AssemblyLinearVelocity', b = o.char && bodyOf(o.char);
        if (b) return lin ? RbxT.v3(b.a.vel.x * 2, b.a.vel.y * 2, b.a.vel.z * 2) : RbxT.O3;
        const q = twin(o), A = q && q.lv && q.lv.b.asm;
        if (!A) return undefined;
        if (!A.cb) return lin ? RbxT.v3(A.sb.vel.x * 2, A.sb.vel.y * 2, A.sb.vel.z * 2) : RbxT.O3;
        const v = lin ? A.cb.velocity : A.cb.angularVelocity, f = lin ? 2 : 1;
        return RbxT.v3(v.x * f, v.y * f, v.z * f);
      },
      push: (o, k, v) => {
        const lin = k === 'AssemblyLinearVelocity', b = o.char && bodyOf(o.char);
        if (!Number.isFinite(v.x + v.y + v.z)) return;
        if (b) { if (lin && (!this.far || b.a === G.player)) this.throwOne(b.a, v.x / 2, v.y / 2, v.z / 2); return; }          // (online each player's own game throws them)
        const q = twin(o);
        if (q && q.lv && q.lv.b.asm) Physics.speed(q.lv.b, lin ? _rbxV.set(v.x / 2, v.y / 2, v.z / 2) : null, lin ? null : _rbxV.set(v.x, v.y, v.z));
      },
      act: (o, name, args) => { if (!mine) return; if (name === 'Boom') this.boom(...args); else if (o.is('Sound')) this.sound(o, name); },
      binds: l => { if (mine) this.buttons(l); },
      abs: (o, k) => (mine ? this.abs(o, k) : undefined),
      focus: (o, on, sent) => this.focus(o, on, sent),
      hold: (o, on) => { if (o.raw) Inst.ask(o.raw, on); },
      core: (n, v) => this.core(n, v),
      now: () => Date.now() + this.clock
    };
  },
  /** thrown: it goes that fast now (units a second), and the keys and the ground let it for a moment */
  throwOne(a, x, y, z) {
    if (!a.alive) return;
    a.vel.set(x, y, z);
    if (a.sliding) { a.sliding = false; a.height = STAND_HEIGHT; }
    if (y > 0.5) { a.grounded = false; a.airTime = Math.max(a.airTime, 0.12); }
    a.blastT = 0.3;
  },
  kick(p, why) {
    if (this.far) { if (p === this.cv.me) setTimeout(() => Net.onKick({ kind: 'kick', code: 267, title: 'Disconnected', why: Luau.dec(why || '') }), 0); return; }
    const text = 'You were kicked from this experience' + (why ? ': ' + Luau.dec(why) : '.');
    UI.toast(text); Chat.system(text);
    this.out('Server', 'info', `${Luau.dec(p.name)} was kicked${why ? ': ' + Luau.dec(why) : ''}`, null, 0);
    // (out of a match; from the lobby and a test there's nowhere to go)
    if (G.state === 'match') setTimeout(() => { if (G.state === 'match') Match.leave(); }, 0);
  },
  /** Player:LoadCharacter: a new body, where you start here */
  respawn() {
    const p = G.player;
    if (G.state === 'studio') { const s = Studio.camSaved; p.spawn({ x: s.x, y: 0, z: s.z, yaw: s.yaw }); } else if (G.state === 'lobby' || G.state === 'range') p.spawn(MAPS[G.state].spawn); else if (G.state === 'match' && (Match.phase === 'fight' || Match.phase === 'countdown')) Match.respawn(p);
  },
  /** what StarterGui:SetCore does here: a line in the chat, a notice */
  core(n, v) {
    if (!(v instanceof Luau.LuaTable)) return;
    const s = k => { const x = v.get(k); return typeof x === 'string' ? Luau.dec(x) : ''; }, c = v.get('Color');
    if (n === 'ChatMakeSystemMessage') Chat.line(`<span class="sys"${c instanceof RbxT.C3 ? ` style="color:${RbxT.toHex(c)}"` : ''}>${escapeHtml(s('Text'))}</span>`);
    else if (n === 'SendNotification') UI.toast([s('Title'), s('Text')].filter(Boolean).join(': '));
  },

  // ================================================================ people: each of the game's Agents a Model with a Humanoid, in both worlds
  /** what a world's scripts do with bodies: one put in the Workspace (a Rig copied), one taken out, Jump */
  bodies(vm) {
    vm.hooks.push({
      set: (o, k) => { if (k === 'Transform' && o.std) this.twists.add(o); if (k === 'Jump' && o.is('Humanoid') && o.p.Jump) { o.p.Jump = false; const b = o.parent && o.parent.ag; if (b && b.a.alive && (!this.far || b.a === G.player)) { b.a.frozen = false; b.a.jump(true); } } },
      top: (o, was, now) => { if (!o.body) return; if (now === vm.workspace) { if (!o.ag && (vm === this.sv || this.far || o.id === null)) this.comes.push(o); } else if (was === vm.workspace && o.ag) this.goes.push(o); }
    });
  },
  people() {
    for (const m of this.goes.splice(0)) {
      const b = m.ag;
      if (!b || (!m.dead && m.top === m.vm.workspace) || (b.s && b.s !== m)) continue;
      // (a Rig's Model taken away: it with it)
      if (b.a.mapRig) { this.bs.delete(b.a); this.rigGone(b.a); }
      m.ag = null;
    }
    for (const m of this.comes.splice(0)) if (!m.dead && !m.ag && m.top === m.vm.workspace) this.rigOf(m);
    const here = new Set(G.agents);
    for (const [a, b] of this.bs) if (!here.has(a)) { this.bs.delete(a); if (b.s && !b.s.dead) b.s.destroy(); }
    for (const a of here) {
      if (a.netHidden || (a === G.player && !this.me)) continue;
      let b = this.bs.get(a);
      if (!b || b.life !== a.lives) b = this.born(a, b);
      if (b) this.tell(b);
    }
  },
  /** online: the server's Characters, each to whose body it is here; the Rigs */
  crowd() {
    const cv = this.cv, chars = new Map();
    for (const p of cv.service('Players').kids) if (p.cls.name === 'Player' && p.p.Character && !p.p.Character.dead) chars.set(p.p.Character, p.nid);
    for (const m of this.goes.splice(0)) {
      const b = m.ag;
      if (!b || (!m.dead && m.top === cv.workspace)) continue;
      if (this.bs.get(b.a) === b) this.bs.delete(b.a);
      if (b.a.mapRig) this.rigGone(b.a);
      m.ag = null;
    }
    for (const m of this.comes.splice(0)) if (!m.dead && !m.ag && m.top === cv.workspace && !chars.has(m)) this.rigOf(m);
    for (const [a, b] of this.bs) if (!G.agents.includes(a) || b.c.dead || (!a.mapRig && !chars.has(b.c))) { this.bs.delete(a); b.c.ag = null; }
    for (const [m, id] of chars) {
      const np = id === Net.id ? null : Net.players.get(id), a = id === Net.id ? (this.see ? null : G.player) : np && np.agent;
      if (!a || a.netHidden || !G.agents.includes(a)) continue;
      const was = this.bs.get(a);
      if (!was || was.c !== m) { if (was) { was.c.ag = null; this.undress(was); } this.join(a, m); }
      this.tell(this.bs.get(a));
    }
    for (const a of Rigs.list) {
      const m = a.rigI === undefined ? null : this.rigM[a.rigI];
      if (!this.bs.has(a) && m && !m.dead && m.top === cv.workspace) this.join(a, m);
      if (this.bs.has(a)) this.tell(this.bs.get(a));
    }
  },
  /** m (the server's) is a's body here */
  join(a, m) {
    const h = m.kid('Humanoid'), b = { a, s: null, c: m, hs: null, hc: h, life: a.lives, hp: h ? h.val('Health') : 0, mhp: h ? h.val('MaxHealth') : 0, st: 'Running', stT: 0, spd: 0, key: '' };
    m.ag = b;
    this.bs.set(a, b);
    this.bends.add(b); this.dyes.add(b);
    if (a === G.player) { this.cv.myChar = m; a.goal = null; a.held = false; }
    // (a Rig is as healthy as the server says)
    if (a.mapRig && h) { a.led = true; a.maxHp = a.rigMax = b.mhp; this.rigHp(b, b.hp); }
    return b;
  },
  /** a Rig's Health, by the server: down, or up again where it's stood */
  rigHp(b, v) {
    const a = b.a;
    b.hp = v;
    if (v <= 0) { if (a.alive) { a.hp = 0; a.lastHitBy = null; Combat.kill(a, null, null, false, null, null); } return; }
    if (!a.alive) { Rigs.up(a); b.key = ''; }
    a.hp = v;
  },
  /** a body's Model in this player's own game, once it's come there */
  link() {
    for (const b of this.bs.values()) {
      if (b.c || !b.s || b.s.id === null) continue;
      const c = this.cn.get(b.s.id);
      if (!c) continue;
      b.c = c; b.hc = c.kid('Humanoid'); c.ag = b; b.key = '';
      this.bends.add(b); this.dyes.add(b);
      if (b.a === G.player) this.cv.myChar = c;
      this.stand(b);
    }
  },
  rigGone(a) { const i = Rigs.list.indexOf(a); if (i >= 0) Rigs.list.splice(i, 1); if (G.agents.includes(a)) a.destroy(); },
  /** its speed and its jump as the StarterPlayer has them */
  starts(h) {
    const S = h.vm.service('StarterPlayer');
    for (const [k, f] of [['WalkSpeed', 'CharacterWalkSpeed'], ['JumpHeight', 'CharacterJumpHeight'], ['JumpPower', 'CharacterJumpPower'], ['UseJumpPower', 'CharacterUseJumpPower']]) h.set(k, S.val(f));
  },
  /** someone's here, or back up: their Model. A Rig keeps its own (the map's, or one a script copied); anybody else has a new one */
  born(a, was) {
    const sv = this.sv, hp = a.alive ? a.hp : 0;
    if (was && a.mapRig) { was.life = a.lives; return was; }
    if (was) this.undress(was);
    let m = a.rigI !== undefined && this.rigM[a.rigI];
    if (a.rigI !== undefined && (!m || m.dead || m.top !== sv.workspace)) return null;
    const at = RbxMap.feet(a.pos.x, a.pos.y, a.pos.z, a.bodyYaw), b = { a, s: null, c: null, hs: null, hc: null, life: a.lives, hp, mhp: a.maxHp, st: 'Running', stT: 0, spd: 0, key: '' };
    if (!m) {
      const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : typeof v === 'number' ? '#' + v.toString(16).padStart(6, '0') : d), C = a.colors || {};
      m = RbxMap.character(sv, a === G.player ? this.me.name : Luau.enc(String(a.name || 'Bot')), { id: '~c' + (++this.nth), hp, mhp: a.maxHp, dn: a.name || '', col: { skin: hex(C.skin, '#f5cd30'), shirt: hex(C.shirt, '#2f6fdb'), pants: hex(C.pants, '#2b3445') } }, at);
      this.starts(m.kid('Humanoid'));
    }
    b.s = m; b.hs = m.kid('Humanoid'); m.ag = b;
    this.bs.set(a, b);
    a.goal = null; a.held = false;
    if (a === G.player) RbxNet.newChar(sv, this.me, m);
    else if (!m.top) { if (was && was.s && !was.s.dead) was.s.destroy(); m.move(sv.workspace); }
    return b;
  },
  /** a Rig's Model a script has copied into the Workspace: somebody standing there, who walks where it's told and stays down once it's down */
  rigOf(m) {
    const h = m.kid('Humanoid'), r = m.kids.find(q => q.std === RbxMap.ROOT && q.char === m);
    // (none in a match: its sides and its count are its own)
    if (!h || !r || G.state === 'match' || G.state === 'spec') return;
    const f = RbxMap.feetOf(r, RbxLib.cfOf(r)), dn = Luau.dec(h.val('DisplayName')) || Luau.dec(m.name), L = RbxMap.lookOf(m);
    const a = new Agent({ name: dn.slice(0, 32), team: 'dummy', kind: 'dummy', unarmed: true, colors: { skin: L.skin, shirt: L.shirt, pants: L.pants, limbs: L.limbs, tr: L.tr, faceT: L.face } });
    a.rigKind = 'n'; a.mapRig = true; a.home = { x: f.x, y: f.y, z: f.z, yaw: f.yaw }; a.rigMax = h.val('MaxHealth'); a.rigHp = h.val('Health'); a.rigRs = 0;
    Rigs.up(a); Rigs.list.push(a); G.agents.push(a);
    if (this.far && m.id !== null) a.led = true;          // (the server's: up again when it says)
    const s = !this.far && m.vm === this.sv, b = { a, s: s ? m : null, c: s ? null : m, hs: s ? h : null, hc: s ? null : h, life: a.lives, hp: a.hp, mhp: a.maxHp, st: 'Running', stT: 0, spd: 0, key: '', made: true };
    m.ag = b;
    this.bs.set(a, b);
    this.bends.add(b);
  },
  /** the game's word on b, told to both worlds: how healthy, where, what it's doing */
  tell(b) {
    const { a, hs } = b;
    const H = hs || b.hc;
    if (H && !H.dead) {
      if (a.maxHp !== b.mhp) { b.mhp = a.maxHp; if (H.val('MaxHealth') !== a.maxHp) { H.p.MaxHealth = a.maxHp; H.changed('MaxHealth'); } }
      else if (H.val('MaxHealth') !== b.mhp && (!this.far || a.mapRig)) { b.mhp = a.maxHp = H.val('MaxHealth'); if (a.mapRig) a.rigMax = a.maxHp; }
      const hp = a.alive ? a.hp : 0;
      // (a Rig hit by a weapon here: the server's scripts hear of it, and everybody else's games)
      if (hp !== b.hp) { b.hp = hp; RbxLib.hurt(H, hp); if (this.far && a.mapRig && b.c.id !== null && Number.isFinite(hp)) this.mail.push(['g', b.c.id, hp]); }
    }
    this.stand(b);
    // what it's doing: Humanoid.StateChanged, Jumping, FreeFalling, Running, MoveDirection (someone else's online: the way they're going)
    const w = a.alive ? (a.kind === 'remote' || (this.far && a.mapRig) ? a.vel : a.wish) : null, l = w ? Math.hypot(w.x, w.z) : 0;
    RbxLib.told(b, [b.hs, b.hc], { up: a.alive, on: a.grounded, x: a.vel.x * 2, y: a.vel.y * 2, z: a.vel.z * 2, go: l > 0.01 ? RbxT.v3(w.x / Math.max(1, l), 0, w.z / Math.max(1, l)) : RbxT.O3 }, G.t);
  },
  /** its Models' parts where it stands */
  stand(b) {
    const p = b.a.pos, key = p.x + ',' + p.y + ',' + p.z + ',' + b.a.bodyYaw + (b.c ? 'c' : '');
    if (key === b.key) return;
    b.key = key;
    const f = RbxMap.feet(p.x, p.y, p.z, b.a.bodyYaw);
    for (const m of [b.s, b.c]) if (m && !m.dead) RbxMap.stand(m, f);
  },
  /** a script puts a body somewhere (its HumanoidRootPart's CFrame, PivotTo, MoveTo...): it's there at once, standing */
  move(m, part, c) {
    const b = m.ag;
    if (!b || !b.a.alive) return false;
    this.put(b.a, RbxMap.feetOf(part, c));
    b.key = '';
    this.stand(b);
    return true;
  },
  /** a's feet there (units), facing that way (yaw null: as it was) */
  put(a, f) {
    a.pos.set(f.x, f.y, f.z);
    if (typeof f.yaw === 'number') { a.bodyYaw = f.yaw; if (a !== G.player) a.yaw = f.yaw; }
    a.snapDY = 0;
    if (a === G.player) PlayerCtl.stepOff = 0;
    if (a.mapRig) a.home = { x: f.x, y: f.y, z: f.z, yaw: a.bodyYaw };
    a.rig.root.position.copy(a.pos);
  },
  /** what its Humanoid says of how it walks. Your own body's: your own game's (a LocalScript's sprint works), anybody else's: the server's */
  walk(b) {
    const a = b.a, h = (a === G.player ? b.hc || b.hs : b.hs || b.hc);
    if (!h || h.dead) return;
    const n = v => (Number.isFinite(v) ? v : 0), g = Math.max(0, Rules.grav), r = h.parent && h.parent.find('HumanoidRootPart'), other = h === b.hc ? b.s : b.c, r2 = other && !other.dead && other.find('HumanoidRootPart');
    a.ws = clamp(n(h.val('WalkSpeed')) / 16, 0, 20);
    a.jp = clamp(h.val('UseJumpPower') ? n(h.val('JumpPower')) / 50 : Math.sqrt(Math.max(0, n(h.val('JumpHeight'))) / 7.2 * g), 0, 20);
    a.held = !!((r && r.val('Anchored')) || (r2 && r2.val('Anchored')));
    a.belt = Live.belts.size && a.grounded ? Live.belt(a.pos.x, a.pos.y, a.pos.z) : null;
    // (a Rig: it turns the way it walks, unless it's told not to; what's shown over it)
    if (a.mapRig) { a.noTurn = !h.val('AutoRotate'); a.tagOff = h.val('DisplayDistanceType').name === 'None'; a.tagBar = { AlwaysOn: 'on', AlwaysOff: 'off' }[h.val('HealthDisplayType').name] || 'd'; }
  },

  // ---------------------------------------------------------------- a body's parts and joints (their ask, 2026-12-23: Motor6Ds, as Roblox's characters)
  /** what a script last turned a player's joint by (Motor6D.Transform) was for a frame, as on Roblox: what they're playing goes over it. (A Rig
      plays nothing a script knows of: there it stays) */
  untwist() {
    for (const w of this.twists) { const m = RbxLib.bodyOf(w), b = m && m.ag; if (b && !b.a.mapRig && w.p.Transform) { w.p.Transform = null; RbxLib.jolt(m); } }
    this.twists.clear();
  },
  /** what's been done to bodies since the last frame, on them */
  dress() {
    for (const vm of [this.sv, this.cv]) if (vm && vm.jolted.size) RbxLib.settleAll(vm);
    for (const b of this.bends) this.bend(b);
    for (const b of this.dyes) this.relook(b);
    this.bends.clear(); this.dyes.clear();
  },
  /** b's body drawn as its joints hold it (assets.js bendRig) */
  bend(b) {
    const m = b.c || b.s, v = c => [[c.x / 2, c.y / 2, c.z / 2], c.quat()], l = [];
    if (!m || m.dead) return;
    for (const [n, j] of RbxMap.bones(m).turned) l.push([n, v(j.w ? j.c0.mul(RbxT.ofXYZ(0, 0, j.w)) : j.c0), v(j.c1), j.t ? v(j.t) : null]);
    b.a.bend = l.length ? Assets.bends(l) : null;
    b.a.headless = !RbxLib.headOn(b.s && !b.s.dead ? b.s : m);
  },
  /** and in its parts' colours, less those that aren't seen or aren't there. What no script has changed stays as the game has it: their own look */
  relook(b) {
    const m = b.c || b.s, a = b.a;
    if (!m || m.dead) return;
    const L = RbxMap.lookOf(m), C = m.cols || [], was = a.colors, own = b.dye && was === b.dye ? b.base : was;
    let n = own;
    if (!RbxMap.plain(m, L)) { n = Object.assign({}, own, { limbs: L.limbs, tr: L.tr, faceT: L.face }); ['skin', 'shirt', 'pants'].forEach((k, i) => { if (L[k] !== C[i]) n[k] = L[k]; }); }
    else if (own.limbs || own.tr || own.faceT) n = Object.assign({}, own, { limbs: null, tr: null, faceT: 0 });
    b.base = own; b.dye = n === own ? null : n;
    b.ghost = !!L.tr && RbxMap.LIMBS.every(k => k === RbxMap.ROOT || L.tr[k] >= 1);          // (all of it: what's in its hands too)
    if (n === was) return;
    a.colors = n;
    this.recolour(a);
  },
  recolour(a) { Assets.colorRig(a.rig, a.colors); if (a === G.player) VM.setColors(a.colors); else if (VM.rig && VM.of(a)) Assets.colorRig(VM.rig, a.colors); },
  /** its body is another one, or the scripts have stopped: theirs again, as the game has it */
  undress(b) {
    const a = b.a;
    this.bends.delete(b); this.dyes.delete(b);
    if (!a.mapRig) a.bend = null;
    b.ghost = false;
    if (b.dye && a.colors === b.dye) { a.colors = b.base; this.recolour(a); }
    b.dye = b.base = null;
  },
  /** where part q of a body is drawn now, in what it's doing (to scripts it stands: its CFrame); null: as it stands */
  limb(q) {
    const b = q.char && q.char.ag, J = b && b.a.alive ? b.a.rig.joints[q.std] : null;
    if (!J) return null;
    if (b.limbT !== G.frame) { b.limbT = G.frame; b.a.rig.root.updateMatrixWorld(true); }
    const M = RbxMap.MID[q.std], p = _rbxV.set(M[0], M[1], M[2]).applyMatrix4(J.matrixWorld), r = _rbxQ.setFromRotationMatrix(J.matrixWorld);
    return RbxT.ofQuat(p.x * 2, p.y * 2, p.z * 2, r.x, r.y, r.z, r.w);
  },
  /** what b's playing turns its part n by: the Transform of its Motor6D */
  pose(b, n) {
    const rig = b.a.rig, J = rig.joints[n], i = rig.jointIndex[n] * 3, R = rig.rest;
    if (!J) return null;
    const w = b.a.bend && b.a.bend.some(x => x.n === n) && rig.posed && rig.posed[n], p = w ? w.p : _rbxV.set(J.position.x - R[i], J.position.y - R[i + 1], J.position.z - R[i + 2]), r = w ? w.q : J.quaternion;
    return RbxT.ofQuat(p.x * 2, p.y * 2, p.z * 2, r.x, r.y, r.z, r.w);
  },
  /** an Agent told to go somewhere (Humanoid:MoveTo, Move): the way it wants to go now (character.js update, rigs.js). true: it's going */
  steer(a, dt) {
    const g = a.goal;
    if (!g || !a.alive || !this.on) return false;
    if (a.isPlayer && a.wish.lengthSq() > 0.01) { a.goal = null; return false; }          // (your own keys: never mind it)
    const w = RbxLib.way(g, a.pos.x * 2, a.pos.z * 2, dt, 0.7);
    if (!w) { a.goal = null; a.wish.set(0, 0, 0); return false; }
    if (Math.hypot(w.x, w.z) < 0.01) return false;
    a.wish.set(w.x, 0, w.z);
    if (!a.isPlayer && !a.noTurn) a.yaw = a.bodyYaw = lerpAngle(a.bodyYaw, Math.atan2(-w.x, -w.z), Math.min(1, dt * 10));
    return true;
  },

  // ================================================================ what's drawn of a player's world
  /** an object that's drawn on a part or on the screen */
  drawn(q) {
    const c = q.cls;
    if (c.drawn === undefined) c.drawn = ['GuiBase2d', 'UIBase', 'Decal', 'Light', 'ProximityPrompt', 'Attachment'].some(n => c.is.has(n)) && !!RbxMap.kindOf(q);
    return c.drawn;
  },
  /** its raw, made the first time */
  rawOf(q) {
    if (q.raw) return q.raw;
    if (!q.rid) q.rid = 'r' + (++this.rids).toString(36);
    const r = q.raw = RbxMap.toRaw(q, false);
    if (!r) return null;
    this.byRaw.set(r, q);
    if (q.live) r.live = true;
    if (r.c === 'ProximityPrompt') this.promptKey(q, r); else if (r.c === 'ViewportFrame') this.vfs.add(q);
    r.k = this.kidsRaw(q);
    return r;
  },
  /** what's in it that's drawn: in a GUI everything but scripts and values, its ViewportFrames' parts, Models and Folders too */
  kidsRaw(q) { const at = q.is('Attachment'); return q.kids.filter(k => (this.drawn(k) && !(at && this.adorned.has(k))) || (!at && ((k.is('PVInstance') || k.cls.name === 'Folder') && RbxMap.kindOf(k)))).map(k => this.rawOf(k)).filter(Boolean); },
  /** what's drawn on p (hostPart's): what's in it (in its scripts and Folders, the Attachments: they go by it too), and the GUIs whose
      Adornee is it or an Attachment on it: those are there */
  raws(p) {
    const l = [], part = p.is('BasePart'), at = g => (g.p.Adornee && g.p.Adornee.is('Attachment') ? g.p.Adornee : null);
    const own = (q, deep) => { for (const k of q.kids) { if (this.drawn(k)) { if ((!deep || k.is('Attachment')) && !this.bare(k) && !(k.is('LayerCollector') && this.adorned.has(k) && (this.adorned.get(k) !== p || at(k)))) l.push(this.rawOf(k)); } else if (k.kids.length && !k.is('PVInstance')) own(k, true); } };
    if (part) own(p); else l.push(this.rawOf(p));
    for (const [g, q] of this.adorned) {
      if (q !== p || g.dead || (g.parent === p && !at(g))) continue;
      const a = at(g), f = a && (part ? RbxLib.cfOf(p) : RbxLib.attBase(p)).inv().mul(RbxLib.attW(a));
      l.push(a ? { i: 'at', c: 'Attachment', pos: RbxMap.posOf(f), ori: RbxMap.degOf(f), vis: false, k: [this.rawOf(g)] } : this.rawOf(g));
    }
    return l;
  },
  /** an Attachment with nothing to show (a body has fifty): not Visible, nothing drawn in it; a body's own face (that's the game's, till it has a picture) */
  bare(q) { return q.is('Attachment') ? !q.val('Visible') && !q.kids.some(k => this.drawn(k) && !this.bare(k)) : q.std === 'face' && !q.val('Texture'); },
  /** the Model q is in, the nearest (not the Workspace); null: none */
  modelOf(q) { const p = q.parent && (q.parent.is('PVInstance') ? q.parent : q.parent.up('PVInstance')); return p && p.is('Model') && !p.is('WorldRoot') ? p : null; },
  /** is q something in the Workspace that's drawn on no part (hostPart gives itself): their ask, 2026-12-23, an Attachment anywhere */
  floats(q) { return (q.is('Attachment') || q.cls.name === 'ProximityPrompt') && q.top === this.cv.workspace && !this.bare(q) && this.hostPart(q) === q; },
  /** the key it's used by: E by itself is the one things are used with here (Settings, Hotkeys: Interact) */
  promptKey(q, r) { const n = q.val('KeyboardKeyCode').name, g = RBX_PADS.indexOf(q.val('GamepadKeyCode').name); r.pad = g >= 0 && g !== 2 ? 'Pad' + g : null;          // (ButtonX, what they all begin with: the game's Interact)
    r.kc = n; r.code = rbxCode(n); },
  /** what something's drawn on: a part of the map; in none, the outermost Attachment it's in (that goes by its Model, or by the world), or
      itself, a ProximityPrompt straight in a Model */
  hostPart(q) {
    let a = null;
    for (let x = q; x; x = x.parent) {
      if (this.adorned.has(x)) return this.adorned.get(x);
      if (x.is('Attachment')) a = x;
      else if (x.is('LayerCollector')) a = null;
      else if (x.is('BasePart')) return x.up('LayerCollector') ? null : x;
      else if (x.is('PVInstance')) { if (!a && q.parent === x && q.cls.name === 'ProximityPrompt' && !x.is('WorldRoot')) a = q; break; }
    }
    return a && !a.up('LayerCollector') ? a : null;
  },
  /** what's on q's part, built again; what's on p itself */
  again(q) { this.fresh(this.hostPart(q)); },
  fresh(p) { if (!p || p.dead) return; if (p.char || !p.is('BasePart')) this.carryDue.add(p); else if (p.top === this.cv.workspace) Live.flag(p, LV_OBJS); },
  /** the GUI q is in (or q itself), drawn again */
  redraw(q) {
    const g = q.is('LayerCollector') ? q : q.up('LayerCollector');
    if (!g) { this.again(q); return; }
    if (g.cls.name === 'ScreenGui') { Inst.screenDirty = true; return; }
    const e = g.raw && Inst.guis.find(x => x.gui === g.raw);
    if (e) { e.e.dirty = true; return; }
    g.live = true; if (g.raw) g.raw.live = true;          // (one with nothing to press, so far: a picture of its own from now on)
    this.again(g);
  },
  /** the part a SurfaceGui or a BillboardGui is shown on instead of the one it's in */
  adorn(g) {
    const was = this.adorned.get(g), a = g.dead || !g.top || g.cls.name === 'ScreenGui' ? null : g.p.Adornee, p = !a ? null : a.is('BasePart') ? a : a.is('Attachment') ? this.hostPart(a) : a.is('Model') ? a.val('PrimaryPart') || a.kid('BasePart') : null;
    if (was === (p || undefined)) return;
    if (was) { this.again(g); this.adorned.delete(g); }
    if (p) this.adorned.set(g, p);
    this.again(g);
    this.fresh(was);
  },
  /** property k of q, which has a raw, changed */
  changed(q, k) {
    const r = q.raw;
    if (k === 'Name') r.n = Luau.dec(q.name);
    else if (!RbxMap.touch(q, k, r)) return;
    if (r.c === 'ProximityPrompt') { this.promptKey(q, r); if (k === 'Enabled') this.again(q); return; }
    if (q.is('LayerCollector') && q.cls.name !== 'ScreenGui') { this.again(q); return; }          // (its size, its face: built again)
    if ((r.c === 'Decal' || r.c === 'Texture') && !q.up('LayerCollector')) { if (!((k === 'Color3' || k === 'Transparency') && Inst.retint(r))) this.again(q); return; }
    if (q.is('Light')) { if (!Inst.relight(r)) this.again(q); return; }
    this.redraw(q);
  },
  /** a body's part of another colour, or seen through; its face; a Rig's name over it */
  bodyLook(q, k) {
    const m = RbxLib.bodyOf(q), b = m && m.ag;
    if (!b) return;
    if (k !== 'DisplayName') this.dyes.add(b); else if (b.a.mapRig) b.a.name = Luau.dec(q.val('DisplayName')).slice(0, 32) || Luau.dec(m.name);
  },
  /** everything a script does to this player's world, followed: what has to be drawn again */
  follow(cv) {
    const ws = cv.workspace, L = cv.service('Lighting'), gone = q => { const v = this.voices.get(q); if (v) { if (v.h) v.h.stop(); this.voices.delete(q); q.on = false; } };
    cv.hooks.push({
      set: (q, k) => {
        if (k === 'Adornee') this.adorn(q);
        if (q.char ? k === 'Color' || k === 'Transparency' : q.std === 'face' ? k === 'Transparency' || k === 'Texture' : k === 'DisplayName' && q.is('Humanoid')) this.bodyLook(q, k);
        if (q.raw) this.changed(q, k);
        else if (q.top === ws && this.drawn(q)) { const g = q.is('LayerCollector') ? q : q.up('LayerCollector'); if (g) g.live = true; this.again(q); }
        if (q === L || q.parent === L) this.litDue = true;
        if (q.cls.name === 'Camera') { if (k === 'FieldOfView' && q === ws.p.CurrentCamera) this.fov = q.val(k); for (const v of this.vfs) if (v.p.CurrentCamera === q) this.redraw(v); }
      },
      par: (q, was) => {
        const to = q.parent;
        for (const p of [was, to]) {
          if (!p || p.dead) continue;
          if (p.raw) { p.raw.k = this.kidsRaw(p); this.redraw(p); }
          else if (this.drawn(q) && (p.is('BasePart') || p.is('Attachment'))) this.again(p);
          if (p === this.pg) this.guiDue = true;
          if (p === L) this.litDue = true;
        }
        if (q.is('LayerCollector') && q.p.Adornee) this.adorn(q);
        // (Attachments go by what they're in, however far in: into a part, out of one)
        if (q.is('BasePart') || q.is('GuiBase2d')) return;
        const on = this.drawn(q);
        for (const x of on ? [q] : q.all()) if (x.is('Attachment') || x.cls.name === 'ProximityPrompt') {
          if (this.carried.has(x) || this.floats(x)) this.carryDue.add(x);
          if (!on) for (const p of [was, to]) if (p && !p.dead) this.fresh(p.is('BasePart') ? p : p.up('BasePart'));
        }
      },
      top: (q, was, now) => {
        if (q.cls.name === 'ClickDetector') { if (now === ws) this.clicks.add(q); else this.clicks.delete(q); }
        else if (q.cls.name === 'Sound' && !now) { if (q.val('PlayOnRemove')) { const o = q.clone(); this.sound(o, 'Play'); const v = this.voices.get(o); if (v) v.free = true; } gone(q); }
        else if (q.char && now === ws && q.kids.some(k => this.drawn(k) && !this.bare(k))) this.carryDue.add(q);
        else if (q.char && was === ws && now !== ws) { const c = this.carried.get(q); if (c) { Inst.drop(q); if (c.grp.parent) c.grp.parent.remove(c.grp); this.carried.delete(q); } }
        else if (q.cls.name === 'ViewportFrame' && !now) this.vfs.delete(q);
        else if (this.adorned.has(q) && !now) this.adorn(q);
        else if (this.carried.has(q) || (now === ws && this.floats(q))) this.carryDue.add(q);
      }
    });
    // (who asks to be told of a GUI object's size: looked at each time the screen's been drawn)
    const was = cv.onListen;
    cv.onListen = (o, k, s) => { was(o, k, s); if (RG_ABS.has(k)) { const m = this.sizeL.get(o) || {}; m[k.slice(2)] = o.val(k.slice(2)); this.sizeL.set(o, m); } };
  },
  /** what's on a body's part (a name over its Head, a light, a prompt), and what's on no part (an Attachment in a Model, a Folder, the
      Workspace; a prompt straight in a Model): on a group of its own that goes with it */
  carry() {
    for (const q of this.carryDue) {
      let c = this.carried.get(q);
      Inst.drop(q);
      const l = q.dead || q.top !== this.cv.workspace || !(q.is('BasePart') ? q.char : this.hostPart(q) === q) ? [] : this.raws(q).filter(r => r && (r.c !== 'Attachment' || instShows(r)));
      if (!l.length) { if (c) { if (c.grp.parent) c.grp.parent.remove(c.grp); this.carried.delete(q); } continue; }
      if (!c) this.carried.set(q, c = { q, grp: new THREE.Group() });
      if (c.grp.parent !== World.mapGroup) World.mapGroup.add(c.grp);
      const m = q.char ? null : this.modelOf(q), p = q.char ? q : q.is('Attachment') ? null : m && m.val('PrimaryPart'), s = p ? RbxLib.szOf(p) : RbxT.O3;
      Inst.buildPart([0, 0, 0, s.x / 2, s.y / 2, s.z / 2, '#ffffff', 'smooth', false, null, '', 0, {}], World.mapGroup, c, l, q, m ? () => this.around(c) : null);
      this.ride(c);
    }
    this.carryDue.clear();
  },
  ride(c) {
    const q = c.q, m = q.char || this.modelOf(q), b = m && m.ag;
    let f = null;
    if (q.char) f = this.limb(q) || RbxLib.cfOf(q);
    else if (!q.is('Attachment')) { const p = m && m.val('PrimaryPart'); if (p) f = RbxLib.cfOf(p); }
    // (a Model with no PrimaryPart: where its middle is has to be worked out from all its parts, so not every frame)
    else if (m && !m.p.PrimaryPart && !m.p.WorldPivot && c.at && this.G0 - c.atT < 12) f = c.at;
    else { f = c.at = RbxLib.attBase(q); c.atT = this.G0; }
    if (!(c.grp.visible = !!f && (!b || b.a.alive))) return;
    const r = f.quat();
    c.grp.position.set(f.x / 2, f.y / 2, f.z / 2); c.grp.quaternion.set(r[0], r[1], r[2], r[3]);
  },
  /** the parts of the Model c's in: they don't hide its prompt */
  around(c) {
    if (c.own && this.G0 - c.ownT < 15) return c.own;
    const m = this.modelOf(c.q);
    c.ownT = this.G0;
    return (c.own = m ? RbxLib.partsIn(m).slice(0, 2000).map(p => RbxMap.toBox(p)) : []);
  },
  /** this player's own Player, in their game: what's in the StarterPlayerScripts begins, their PlayerGui's what's on the screen */
  mine(me) {
    const cv = this.cv, ps = cv.make('PlayerScripts');
    this.pg = me.kids.find(k => k.cls.name === 'PlayerGui') || null;
    ps.parent = me; me.kids.push(ps); ps.top = me.top;
    for (const k of cv.service('StarterPlayer').kid('StarterPlayerScripts').kids) { const q = k.clone(); if (q) q.move(ps); }
  },

  // ---------------------------------------------------------------- GUIs: where they are, what's done to them
  /** the PlayerGui's ScreenGuis, on the screen */
  screens() { if (!this.guiDue) return; this.guiDue = false; Inst.setLive(this.pg ? this.pg.kids.filter(g => g.cls.name === 'ScreenGui').map(g => this.rawOf(g)) : []); },
  /** where a GUI object is and how big, in the pixels GUIs are laid out in: from the topbar down, as Roblox's */
  abs(q, k) {
    const T = RbxT, g = q.is('LayerCollector') ? q : q.up('LayerCollector'), inset = this.cv.inset || 0, flat = !!g && g.cls.name === 'ScreenGui';
    if (!g || !g.top) return undefined;
    // (just made, or just changed: the screen's list, or what's on that part, as it is now)
    if (flat) this.screens();
    else if (!g.raw || !Inst.guis.some(x => x.gui === g.raw)) { g.live = true; if (g.raw) g.raw.live = true; this.again(g); Live.settle(); this.carry(); }
    const r = q.raw;
    if (!g.raw) return undefined;
    let hits, x0 = 0, y0 = 0;
    if (flat) {
      if (Inst.screenDirty) Inst.drawScreen(true);
      const E = Inst.screens.find(s => s.gui === g.raw);
      if (!E) return q === g ? (k === 'AbsoluteSize' ? T.v2(View.w / View.scale, View.h / View.scale - (g.val('IgnoreGuiInset') ? 0 : inset)) : T.v2(0, g.val('IgnoreGuiInset') ? -inset : 0)) : undefined;
      if (q === g) return k === 'AbsoluteSize' ? T.v2(E.w, E.h) : T.v2(E.x0, E.y0 - inset);
      hits = E.hits; x0 = E.x0; y0 = E.y0 - inset;
    } else {
      const E = Inst.guis.find(x => x.gui === g.raw);
      if (!E) return undefined;
      if (E.e.dirty) E.e.draw(true);
      if (q === g) return k === 'AbsoluteSize' ? T.v2(E.e.gw, E.e.gh) : T.v2(0, 0);
      hits = E.e.hits;
    }
    if (!hits) return undefined;
    if (k === 'AbsoluteContentSize') {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const o of q.parent ? q.parent.kids : []) { const h = o.raw && o.is('GuiObject') && hits.find(x => x.o === o.raw); if (h) { a = Math.min(a, h.r.x); b = Math.min(b, h.r.y); c = Math.max(c, h.r.x + h.r.w); d = Math.max(d, h.r.y + h.r.h); } }
      return a < c || b < d ? T.v2(c - a, d - b) : undefined;
    }
    const h = hits.find(x => x.o === r);
    if (!h) return undefined;
    if (k === 'AbsolutePosition') return T.v2(x0 + h.r.x, y0 + h.r.y);
    if (k === 'TextBounds') { const m = instTextMeasure((this.pen || (this.pen = document.createElement('canvas').getContext('2d'))), r, h.S); return T.v2(m.w, m.h); }
    if (k === 'AbsoluteCanvasSize') return h.bars ? T.v2(h.r.w + h.bars.mx * h.S, h.r.h + h.bars.my * h.S) : T.v2(h.r.w, h.r.h);
    return T.v2(h.r.w, h.r.h);
  },
  /** those someone's asked to be told of, looked at once the screen's been drawn again */
  sizes() {
    if (!this.sizeL.size || this.drew === Inst.drew) return;
    this.drew = Inst.drew;
    for (const [o, m] of this.sizeL) {
      if (o.dead) { this.sizeL.delete(o); continue; }
      for (const k of Object.keys(m)) { const v = o.val(k); if (!v.leq(m[k])) { m[k] = v; o.changed(k); } }
    }
  },
  /** something done to a GUI object (guis.js) */
  gui(raw, ev, a) {
    const q = this.byRaw.get(raw), cv = this.cv, T = RbxT;
    if (!q || q.dead) return;
    const io = (type, st, x, y) => RbxLib.inputObj(cv, type, st, null, T.v3(x || 0, (y || 0) - (cv.inset || 0), 0));
    switch (ev) {
      case 'Changed':
        if (a[0] === 'cvp') { q.p.CanvasPosition = T.v2(raw.cvp[0], raw.cvp[1]); q.changed('CanvasPosition'); } else { q.p.Text = Luau.enc(raw.t); q.changed('Text'); }
        break;
      case 'Focused': cv.typing = q; q.fire('Focused'); cv.service('UserInputService').fire('TextBoxFocused', q); break;
      case 'FocusLost': cv.typing = null; q.fire('FocusLost', !!a[0], a[0] ? RbxLib.inputObj(cv, 'Keyboard', 'Begin', 'Return') : undefined); cv.service('UserInputService').fire('TextBoxFocusReleased', q); break;
      case 'InputBegan': q.fire(ev, io(a[0], 'Begin', a[1], a[2])); break;
      case 'InputEnded': q.fire(ev, io(a[0], 'End')); break;
      case 'Activated': q.fire(ev, io(a[0], 'End', a[1], a[2]), 1); break;
      case 'TouchTap': { const l = new Luau.LuaTable(); l.set(1, T.v2(a[0], a[1] - (cv.inset || 0))); q.fire(ev, l, false); break; }
      default: q.fire(ev, ...a);
    }
  },
  /** a TextBox typed in, or done with, by a script */
  focus(q, on, sent) {
    if (!on) { Guis.blur(!!sent); return; }
    this.screens();
    if (Inst.screenDirty) Inst.drawScreen(true);
    const r = q.raw, g = r && (Inst.screens.find(s => s.hits.some(h => h.o === r)) || Inst.guis.find(e => e.e.hits && e.e.hits.some(h => h.o === r)));
    if (g) setTimeout(() => Guis.focus(g, r), 0);
  },
  /** the Camera a ViewportFrame looks through (view3d.js): { pos, ori, fov }; null: none. undefined: that one isn't a script's */
  camAt(raw) {
    const q = this.byRaw && this.byRaw.get(raw), c = q && q.p.CurrentCamera;
    if (!q) return undefined;
    if (!c || c.dead) return null;
    const f = c.val('CFrame');
    return { pos: RbxMap.posOf(f), ori: RbxMap.degOf(f), fov: c.val('FieldOfView') };
  },

  // ---------------------------------------------------------------- ProximityPrompts, ClickDetectors
  said(what, pr) {
    const q = this.byRaw.get(pr.k), ev = RG_SAID[what];
    if (!q || q.dead) return;
    const s = this.cv.service('ProximityPromptService');
    if (what === 'Shown') { const t = RbxT.en('ProximityPromptInputType', Input.scheme === 'touch' ? 'Touch' : Input.scheme === 'pad' ? 'Gamepad' : 'Keyboard'); q.fire(ev, t); s.fire(ev, q, t); }
    else if (what === 'Hidden') { q.fire(ev); s.fire(ev, q); }
    else this.hand(q, ev);
  },
  /** this player's hand on something, in their game and on the server */
  hand(q, ev) { RbxNet.hand(this.cv, q, ev, this.cv.me); if (q.id !== null) this.cn.send(['h', q.id, ev]); },
  /** where on the 3D view the pointer is, or a tap was: what ClickDetector's there, near enough and nothing before it */
  clickAt(x, y) {
    if (!this.clicks.size) return null;
    const cv = this.cv, C = World.camera, T = RbxT, me = cv.myChar && cv.myChar.find('HumanoidRootPart');
    if (!me) return null;
    const rc = this.rc || (this.rc = new THREE.Raycaster());
    rc.setFromCamera({ x: x / View.w * 2 - 1, y: 1 - y / View.h * 2 }, C);
    const o = T.v3(rc.ray.origin.x * 2, rc.ray.origin.y * 2, rc.ray.origin.z * 2), d = T.v3(rc.ray.direction.x, rc.ray.direction.y, rc.ray.direction.z), at = RbxLib.cfOf(me).pos();
    let best = null, t = 2000;
    const done = new Set();
    for (const c of this.clicks) {
      const p = c.parent;
      if (!p) continue;
      for (const q of p.is('BasePart') ? [p] : p.all()) {
        if (!q.is('BasePart') || done.has(q)) continue;
        const S = RbxLib.solid(q), h = RbxLib.ray(S, o, d, t);
        if (!h) continue;
        // (the one nearest to the part it's in, of those it's in)
        let D = null;
        for (let x2 = q; x2 && !D; x2 = x2.parent) D = x2.kids.find(k => k.cls.name === 'ClickDetector') || null;
        done.add(q);
        t = h.t; best = D && RbxLib.gap(S, at) <= D.val('MaxActivationDistance') ? D : null;
      }
    }
    if (!best) return null;
    const wall = Math.min(World.raycast(rc.ray.origin, rc.ray.direction, t / 2 + 1), Guis.someone(rc.ray.origin, rc.ray.direction));
    return wall < t / 2 - 0.06 ? null : best;
  },
  hover() {
    let q = null;
    if (this.clicks.size && Guis.on() && !Guis.over && !Guis.out && Input.scheme !== 'touch') { const [x, y] = Guis.at(); q = this.clickAt(x, y); }
    if (q !== this.aim) { if (this.aim && !this.aim.dead) this.hand(this.aim, 'MouseHoverLeave'); this.aim = q; if (q) this.hand(q, 'MouseHoverEnter'); }
    Guis.hand = !!q;
  },

  // ================================================================ the keys, the mouse, a controller, fingers
  /** a key or a mouse button (the browser's name for it) down or up. used: a GUI's had it. true: a script keeps it (the game doesn't get it) */
  ears(code, down, used) {
    if (!this.on || !this.cv || this.loosed()) return false;
    if (down) { if (this.heard.has(code)) return false; this.heard.add(code); } else if (!this.heard.delete(code)) return false;
    try {
      const cv = this.cv, m = /^Mouse(\d)$/.exec(code), st = down ? 'Begin' : 'End';
      used = !!used || !!G.uiOpen || Chat.isTyping();
      const P = /^Pad(\d+)$/.exec(code);
      if (P) {
        if (down) this.padHere();
        if (!RBX_PADS[P[1]]) return false;
        if (RbxLib.input(cv, 'Gamepad1', st, RBX_PADS[P[1]], RbxT.v3(0, 0, down ? 1 : 0), null, used)) return down;
        if (down && !used && this.aim && !this.aim.dead && Binds.of(code).includes('lmb')) { this.hand(this.aim, 'MouseClick'); return true; }          // (a ClickDetector at the crosshair)
        return false;
      }
      if (!m) return RbxLib.input(cv, 'Keyboard', st, rbxKey(code), null, null, used) && down;
      const type = ['MouseButton1', 'MouseButton3', 'MouseButton2'][m[1]];
      if (!type) return false;
      const [x, y] = this.at();
      if (RbxLib.input(cv, type, st, null, this.io(x, y), null, used)) return down;
      // (a ClickDetector under it: the click's its own, not a shot)
      if (down && !used && this.aim && !this.aim.dead && type !== 'MouseButton3') { const r = type === 'MouseButton2'; if (r && !this.aim.heard('RightMouseClick') && !this.heardS(this.aim, 'RightMouseClick')) return false; this.hand(this.aim, r ? 'RightMouseClick' : 'MouseClick'); return true; }
    } catch (e) { this.broke(e); }
    return false;
  },
  heardS(q, ev) { if (this.far) return q.id !== null && this.rmb; const s = q.id !== null && this.sn && this.sn.get(q.id); return !!s && s.heard(ev); },
  wheel(dy, used) {
    if (!this.on) return;
    try { const [x, y] = this.at(); RbxLib.input(this.cv, 'MouseWheel', 'Change', null, this.io(x, y, dy < 0 ? 1 : -1), null, !!used || !!G.uiOpen); } catch (e) { this.broke(e); }
  },
  /** (x, y) as an InputObject's Position has it: from under the topbar, as Roblox's (GetMouseLocation's is from the top) */
  io(x, y, z) { return RbxT.v3(x, y - (this.cv.inset || 0), z || 0); },
  /** the pointer, in the pixels GUIs are laid out in */
  at() { const [x, y] = Guis.at(), z = View.scale; return [x / z, y / z]; },
  /** a controller there, or gone: told once */
  padHere() { const cv = this.cv, on = Pad.here; if (on !== !!cv.pad) { cv.pad = on; this.devices(cv); cv.service('UserInputService').fire(on ? 'GamepadConnected' : 'GamepadDisconnected', RbxT.en('UserInputType', 'Gamepad1')); } return on; },
  /** the mouse's moves (once a frame, if anybody's listening), a controller's sticks and triggers, and its buttons while a menu's
      open (else as they're pressed: pad.js) */
  moves() {
    const cv = this.cv, [x, y] = this.at(), T = RbxT, M = Input.mouse, dx = Input.locked ? M.dx : this.ptr ? x - this.ptr[0] : 0, dy = Input.locked ? M.dy : this.ptr ? y - this.ptr[1] : 0;
    cv.pointer = T.v2(x, y); cv.pointerD = T.v2(dx, dy);
    this.ptr = [x, y];
    if ((dx || dy) && Input.scheme === 'mkb' && (cv.service('UserInputService').heard('InputChanged') || cv.service('UserInputService').heard('LastInputTypeChanged') || cv.mouse.heard('Move') || cv.binds.length)) RbxLib.input(cv, 'MouseMovement', 'Change', null, this.io(x, y), T.v3(dx, dy, 0), !!Guis.over);
    for (let i = 0; i < 16; i++) { const on = Pad.here && !!Pad.was[i], c = 'Pad' + i; if (on !== this.heard.has(c)) this.ears(c, on); }
    // (a stick's x and y (up: more), how far a trigger's pressed: told each frame they change, as Roblox's (its docs' UserInputState))
    if (!this.padHere()) { cv.padAt = null; return; }
    const at = cv.padAt || (cv.padAt = {});
    for (const [k, X, Y, Z] of [['Thumbstick1', Pad.ax[0], -Pad.ax[1], 0], ['Thumbstick2', Pad.ax[2], -Pad.ax[3], 0], ['ButtonL2', 0, 0, Pad.val[6] || 0], ['ButtonR2', 0, 0, Pad.val[7] || 0]]) {
      const w = at[k] || T.v3(0, 0, 0), d = T.v3(X - w.x, Y - w.y, Z - w.z);
      if (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) < 0.01) continue;
      at[k] = T.v3(X || 0, Y || 0, Z);
      RbxLib.input(cv, 'Gamepad1', 'Change', k, at[k], d, !!G.uiOpen);
    }
  },
  /** what this one plays with (UserInputService): as it begins, and each time it's something else */
  devices(cv) {
    const o = cv.service('UserInputService'), is = (k, v) => { if (o.p[k] !== v) { o.p[k] = v; o.changed(k); } }, q = s => typeof matchMedia === 'function' && matchMedia(s).matches, touch = navigator.maxTouchPoints > 0, mouse = q('(any-pointer: fine)') || !touch;
    is('TouchEnabled', touch); is('MouseEnabled', mouse); is('KeyboardEnabled', mouse); is('GamepadEnabled', Pad.here);
    if (o.cls.m.PreferredInput) is('PreferredInput', RbxT.en('PreferredInput', Input.scheme === 'touch' ? 'Touch' : Input.scheme === 'pad' ? 'Gamepad' : 'KeyboardAndMouse'));
  },
  fingers: new Map(),
  /** once, as the page starts (main.js): fingers, and everything let go when the page is left */
  init() {
    Input.ears = (c, d, u) => this.ears(c, d, u); Input.onWheel = (dy, u) => this.wheel(dy, u);
    Input.onScheme.push(() => { if (this.on && this.cv) try { this.devices(this.cv); this.cv.drain(); } catch (e) { this.broke(e); } });
    addEventListener('blur', () => { if (this.on) for (const c of [...this.heard]) if (!/^Pad/.test(c)) this.ears(c, false); });
    const say = (e, st, kept) => {
      if (!this.on) return;
      const z = View.scale, x = (e.clientX - View.x) / z, y = (e.clientY - View.y) / z, T = RbxT, cv = this.cv;
      let f = this.fingers.get(e.pointerId);
      if (st === 'Begin') { this.fingers.set(e.pointerId, f = { x, y, t: performance.now(), far: 0, used: kept || (e.target !== Input.canvas && e.target.id !== 't-pad') }); const m = Mobile.fingers && Mobile.fingers.get(e.pointerId); if (m && (m.gui || m.b)) f.used = true; }
      if (!f) return;
      f.far = Math.max(f.far, Math.hypot(x - f.x, y - f.y));
      cv.pointer = T.v2(x, y);
      const U = cv.service('UserInputService'), o = RbxLib.inputObj(cv, 'Touch', st, null, this.io(x, y));
      U.fire({ Begin: 'TouchStarted', Change: 'TouchMoved', End: 'TouchEnded' }[st], o, f.used);
      RbxLib.input(cv, 'Touch', st, null, this.io(x, y), null, f.used);
      if (st !== 'End') return;
      this.fingers.delete(e.pointerId);
      if (f.used || f.far > 12 || performance.now() - f.t > 450) return;
      const p = T.v2(x, y);
      U.fire('TouchTap', L_table([p]), false); U.fire('TouchTapInWorld', p, false);
      const q = this.clickAt(e.clientX - View.x, e.clientY - View.y);
      if (q) this.hand(q, 'MouseClick');
    }, L_table = l => { const t = new Luau.LuaTable(); l.forEach((v, i) => t.set(i + 1, v)); return t; };
    // (right after mobile.js has had it, so it's known whose the finger is, however slow the frame. What a button of the page's keeps to
    // itself never gets that far: a moment later, as taken)
    const due = new Map(), tell = (e, st, kept) => { const c = due.get(e); if (!c) return; due.delete(e); try { say(c, st, kept); } catch (x) { this.broke(x); } };
    for (const [ev, st] of [['pointerdown', 'Begin'], ['pointermove', 'Change'], ['pointerup', 'End'], ['pointercancel', 'End']]) {
      addEventListener(ev, e => { if (!this.on || e.pointerType !== 'touch') return; due.set(e, { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, target: e.target }); setTimeout(() => tell(e, st, true), 0); }, true);
      addEventListener(ev, e => tell(e, st, false));
    }
  },
  /** ContextActionService's touch buttons */
  buttons(l) {
    let el = this.acts;
    if (!el) { el = this.acts = document.createElement('div'); el.id = 'rbx-acts'; (document.getElementById('hud') || document.body).appendChild(el); }
    el.innerHTML = '';
    l.filter(b => b.btn).forEach((b, i) => {
      const d = document.createElement('div'), p = b.SetPosition;
      d.className = 'rbx-act'; d.textContent = typeof b.SetTitle === 'string' ? Luau.dec(b.SetTitle) : '';
      if (p instanceof RbxT.U2) { d.style.left = `calc(${p.xs * 100}% + ${p.xo}px)`; d.style.top = `calc(${p.ys * 100}% + ${p.yo}px)`; } else { d.style.right = `${20 + (i % 3) * 62}px`; d.style.bottom = `${210 + Math.floor(i / 3) * 62}px`; }
      const go = (e, st) => { e.preventDefault(); e.stopPropagation(); if (!this.on || (st === 'End') !== !!d.on) return; d.on = st === 'Begin'; d.classList.toggle('on', d.on); RbxLib.press(this.cv, b, RbxLib.inputObj(this.cv, 'Touch', st, null, RbxT.v3(0, 0, 0))); this.cv.drain(); };
      d.addEventListener('pointerdown', e => go(e, 'Begin'));
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) d.addEventListener(t, e => go(e, 'End'));
      el.appendChild(d);
    });
  },
  /** online, what somebody else has said (net.js onChat): their Player's Chatted, in this player's world */
  chatOf(id, text) {
    if (!this.on || !this.far || !this.there) return;
    const p = this.cv.service('Players').kids.find(q => q.nid === id);
    if (p && p !== this.cv.me) p.fire('Chatted', Luau.enc(text));
  },
  /** what this player says in the chat: Player.Chatted, both sides'. true: a script listens for it (chat.js: an unknown /command isn't one then) */
  chatted(text) {
    if (this.on && this.far) {
      const me = this.cv.me;
      if (!me || !this.there) return false;
      // (what begins with a / goes to nobody else, so the server isn't sent it as chat: its scripts are)
      if (text[0] === '/') Net.send({ t: 'rx', n: this.n, say: text.slice(0, 150) });
      me.fire('Chatted', Luau.enc(text));
      return this.chats;
    }
    if (!this.on || !this.me) return false;
    const t = Luau.enc(text), l = [this.me, this.cv.me].filter(Boolean), h = l.some(p => p.heard('Chatted'));
    for (const p of l) p.fire('Chatted', t);
    return h;
  },

  // ================================================================ the camera, Lighting
  /** Workspace.CurrentCamera, always there */
  camera() {
    const ws = this.cv.workspace;
    let c = ws.p.CurrentCamera;
    if (!c || c.dead) { c = this.cv.make('Camera'); c.name = 'Camera'; c.p.CameraType = RbxT.en('CameraType', 'Custom'); c.move(ws); ws.p.CurrentCamera = c; this.vps = ''; }          // (Custom: the player's own, as Roblox's is in a game)
    return c;
  },
  /** the camera as the game has put it, told to this player's scripts */
  eye() {
    const cv = this.cv, C = World.camera, cam = this.camera(), z = View.scale, T = RbxT, w = View.w / z, h = View.h / z, vp = w + 'x' + h;
    if (vp !== this.vps) { this.vps = vp; cam.p.ViewportSize = T.v2(w, h); cam.changed('ViewportSize'); this.insetT = 0; }
    if (performance.now() > this.insetT) { this.insetT = performance.now() + 1000; const t = document.getElementById('topbar'); cv.inset = t ? t.getBoundingClientRect().bottom / z : 0; }
    if (cam.val('CameraType').name !== 'Scriptable' && !this.loosed()) {
      const f = T.ofQuat(C.position.x * 2, C.position.y * 2, C.position.z * 2, C.quaternion.x, C.quaternion.y, C.quaternion.z, C.quaternion.w), told = cam.heard('p:CFrame') && !(cam.p.CFrame && cam.p.CFrame.leq(f));
      this.eyeAt = cam.p.CFrame = f;
      if (told) cam.signal('p:CFrame').fire();
    }
    if (this.fov === null) cam.p.FieldOfView = Math.fround(C.fov);
  },
  /** a test in the Map Studio with its panels on the server's game: the 3D view's is the editor's camera, not the player's (studiolive.js) */
  loosed() { return typeof SdLive !== 'undefined' && SdLive.free; },
  /** and what they've made of it */
  look() {
    if (this.loosed()) { this.ownCam = false; for (const b of this.bs.values()) if (b.ghost) b.a.rig.root.visible = false; return; }
    const C = World.camera, cam = this.camera(), own = this.ownCam = cam.val('CameraType').name === 'Scriptable';
    // (Custom: the game's own camera; what a script has made of it this frame (a shake) is seen too)
    if (own || cam.p.CFrame !== this.eyeAt) { const f = cam.val('CFrame'), r = f.quat(); if (Number.isFinite(f.x + f.y + f.z + r[0] + r[1] + r[2] + r[3])) { C.position.set(f.x / 2, f.y / 2, f.z / 2); C.quaternion.set(r[0], r[1], r[2], r[3]); } }
    // (aiming down a sight still zooms: as much closer as it does with the FOV of your Settings)
    if (this.fov !== null) { const v = clamp(own ? this.fov : this.fov * C.fov / Settings.data.fov, 1, 120); if (Math.abs(C.fov - v) > 0.001) { C.fov = v; C.updateProjectionMatrix(); } }
    C.updateMatrixWorld();
    for (const b of this.bs.values()) if (b.ghost) b.a.rig.root.visible = false;
  },
  light() {
    if (!this.litDue || performance.now() < this.litAt) return;
    this.litDue = false; this.litAt = performance.now() + 45;          // (a clock that a script turns every frame: twenty times a second is smooth)
    Lighting.set({ theme: (World.def || {}).theme, light: RbxMap.toRaw(this.cv.service('Lighting'), true) });
  },

  // ================================================================ Sounds, explosions
  sound(o, name) {
    const v = this.voices.get(o);
    if (v) { if (v.h) v.h.stop(); this.voices.delete(o); }
    if (name === 'Stop' || name === 'Pause') return;
    const id = Luau.dec(o.val('SoundId')).replace(/^rbxassetid:\/\/|^rbxasset:\/\/sounds\//, '');
    if (!id) return;
    if (!SOUND_IDS.has(id)) { if (!this.noSound.has(id)) { this.noSound.add(id); this.out('Client', 'warn', `Failed to load sound ${id}: only the game's own sounds are here (SoundId in Properties has their names)`, o, 0); } return; }
    const n = { id, at: name === 'Resume' ? o.at || 0 : 0, len: 1, h: null };
    this.voices.set(o, n);
    this.voice(o, n);
    o.len = n.len;
    const s = o.id !== null && this.sn && this.sn.get(o.id);
    if (s) s.len = n.len;
  },
  voice(o, n) { const [v, pan, rate, loop] = this.mix(o); n.h = Sfx.voice(n.id, v, pan, rate, loop, n.at); if (n.h) n.len = n.h.len; },
  /** how loud it is from here (Volume 0.5, a new Sound's: as loud as the game plays it itself), how far to a side, how fast, over and over */
  mix(o) {
    const p = o.parent, E = World.camera;
    let v = clamp(o.val('Volume'), 0, 10) * 2, pan = 0;
    if (p && (p.is('BasePart') || p.is('Attachment'))) {
      const c = p.is('BasePart') ? RbxLib.cfOf(p) : RbxLib.attW(p), far = clamp(o.val('RollOffMaxDistance') / 2, 1, 70);
      _rbxV.set(c.x / 2, c.y / 2, c.z / 2).sub(E.position);
      const d = _rbxV.length();
      v *= clamp(1 - d / far, 0, 1) ** 1.6;
      if (d > 0.5) { const m = E.matrixWorld.elements; pan = clamp((_rbxV.x * m[0] + _rbxV.y * m[1] + _rbxV.z * m[2]) / d, -1, 1) * 0.7; }
    }
    return [Math.min(v, 6), pan, clamp(o.val('PlaybackSpeed'), 0.01, 20), o.val('Looped')];
  },
  /** each frame: those playing, from where they are now; one that's over is told */
  hum(dt) {
    for (const [o, n] of this.voices) {
      const m = this.mix(o);
      n.at += dt * m[2];
      if (n.h) n.h.set(...m);
      if (n.at < n.len) continue;
      const both = [o, o.id !== null && this.sn && this.sn.get(o.id)].filter(q => q && !q.dead);          // (the server's of it too)
      if (m[3]) { n.at %= n.len; for (const q of both) q.fire('DidLoop', q.val('SoundId'), 1); if (!n.h || !n.h.loops) this.voice(o, n); continue; }
      this.voices.delete(o);
      for (const q of both) { q.on = false; q.at = 0; q.fire('Ended', q.val('SoundId')); }
    }
  },
  /** an Explosion: p and R in studs. Its Health's the server's doing (rbx_lib.js explode); here what's seen, heard, and thrown */
  boom(p, R, pr, seen) {
    const at = new THREE.Vector3(p.x / 2, p.y / 2, p.z / 2), r = Math.max(0.1, R / 2);
    if (seen) FX.explosion(at, clamp(r * 0.9, 0.6, 14), false);
    Sfx.play('boom', 1, at);
    if (G.player) { const near = clamp(1 - G.player.pos.distanceTo(at) / 28, 0, 1); PlayerCtl.shake(near * 0.7); }
    if (!(pr > 0)) return;
    Physics.blast(at, r);
    for (const a of G.agents) {
      if (!a.alive || (this.far && a !== G.player)) continue;          // (online each player's own game throws them)
      const to = _rbxV.set(a.pos.x, a.pos.y + a.height * 0.5, a.pos.z).sub(at), d = to.length();
      if (d > r) continue;
      to.y = Math.max(to.y, 0.35); to.normalize();
      const k = (1 - d / r) * clamp(pr / 500000, 0, 3);
      a.vel.x += to.x * 22 * k; a.vel.z += to.z * 22 * k; a.vel.y = Math.max(a.vel.y, 0) + 8 + 24 * k;
      a.grounded = false; a.airTime = 0.2; a.blastT = 0.3;
      if (a.sliding) { a.sliding = false; a.height = STAND_HEIGHT; }
      a.blastImpulse = (a.blastImpulse || new THREE.Vector3()).set(to.x * 16, 10 + 8 * k, to.z * 16);
    }
  }
};
