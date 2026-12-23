/* =====================================================================
   core.js — shared state, settings, input, small helpers.
   ===================================================================== */
'use strict';

const GAME_TITLE = 'BLOX ARENA';

// --- world scale: 1 stud = 0.5 units ---------------------------------------
const GRAVITY = -34.0;
const JUMP_VEL = 13.4;
const AIR_JUMP_VEL = 13.6;
// Movement follows Rivals' proportions (a RIVALS movement guide's estimates: slide ~130-140% of
// a run, slide jump ~150-160%; landing without a new slide drops you back to a run). The base
// was 24 studs/s, read as "pure fast"; their video put Rivals' run at about 20-22. The slide is
// faster and longer than that since their ask (2026-12-16: "make the player's slide more faster
// and longer"), and it's the body's own: once started it goes on, keys held or not, till the floor
// has slowed it, and a ramp speeds it up going down and slows it going up (Agent.update)
const RUN_SPEED = 11.0;          // 22 studs/s base (weapons scale it: sniper x0.8, fists x1.05, knife x1.1)
const CROUCH_SPEED = 4.2;        // 2026-12-07: 6.0 was asked to be slower
/** what a map changes of these (the Map Studio's StarterPlayer and Workspace: CharacterWalkSpeed, CharacterJumpHeight, Gravity;
    their scripts, one body at a time: Agent.walkK, jumpK), as so many times the game's own: Roblox's 16, 7.2 and 196.2 are the
    game's own run, jump and pull. A jump goes as high as its JumpHeight says whatever the pull, as Roblox's */
const Rules = {
  walk: 1, jump: 1, grav: 1,
  set(s) {
    const n = (v, d) => (typeof v === 'number' && v >= 0 ? v / d : 1);
    this.walk = n(s && s.ws, 16); this.grav = n(s && s.gv, 196.2); this.jump = Math.sqrt(n(s && s.jh, 7.2) * this.grav);
  }
};
const SLIDE_BOOST = 1.6;         // a slide starts at this x your run speed (was 1.38)
const SLIDE_JUMP_MAX = 1.8;      // fastest a slide jump's push takes you, x your run speed (was 1.6)
const SLIDE_TOP = 2.3;           // fastest a slide goes at all (down a ramp), x your run speed
const SLIDE_FRICTION = 7.5;      // what the floor takes off a slide's speed a second, on the flat (was 11)
const SLIDE_END_RUN = 0.9;       // keys held, a slide is over once it's down to this x your run speed: you run on from it
const SLIDE_MIN_SPEED = 4.0;     // keys let go, it glides on till it's this slow
const SLIDE_RUN_THRESHOLD = 6.0;
const AIR_BRAKE = 70;            // in the air with no keys held you slow by this much a second (from a run: stopped in 0.16 s)
const SLIDE_COOLDOWN = 0.45;
const PLAYER_RADIUS = 0.45;
const STEP_LEN = 3.4;            // distance between footstep sounds (a run: ~3 a second)
const STAND_HEIGHT = 2.6;
const CROUCH_HEIGHT = 2.05;
const SLIDE_HEIGHT = 1.45;
const STAND_EYE = 2.32;
const CROUCH_EYE = 1.45;         // 2026-12-07: 1.78 was asked to go "more down"
const SLIDE_EYE = 1.18;
const ROUNDS_TO_WIN = 5;
/* Free For All is Rivals' (their ask, 2026-12-09: "a fixed timer and comparing with the most point"):
   no rounds, one fight of FFA_TIME seconds; an elimination is worth FFA_KILL points, an assist
   FFA_ASSIST, and the most points when the time is up wins (Rivals': 8 minutes, 2 and 1). It's a
   server of its own (their ask, 2026-12-14; ffa.js): one match after another, FFA_WAIT s apart.
   Down, you're back up when you press Respawn or FFA_RESPAWN s later, behind a shield for
   FFA_SHIELD s (moving ends it); whoever goes down drops a Heal pack (DROP_HEAL of your health)
   and an Ammo pack, there for DROP_LIFE s (drops.js). server.js has the same numbers */
const FFA_TIME = 480, FFA_KILL = 2, FFA_ASSIST = 1;     // (8 minutes: their call, 2026-12-14, back from 5)
const FFA_RESPAWN = 25, FFA_SHIELD = 3, FFA_WAIT = 10, FFA_END = 14, DROP_LIFE = 30, DROP_HEAL = 0.33;
const FFA_HP = 100;               // the FFA's full health (their ask, 2026-12-15: "in FFA every player's max health is set to 100"); 150 elsewhere
/** a full health bar where you are: the FFA's (in a match of it, or watching one), else 150. Agent.spawn sets it */
const fullHp = () => (typeof Combat !== 'undefined' && Combat.ffa && (G.state === 'match' || G.state === 'spec') ? FFA_HP : 150);

const FPS_CAPS = [0, 60, 120, 144, 165, 240];   // 0 = VSync (match the monitor)

const TEAMS = {
  blue:   { id: 'blue',   name: 'BLUE',   shirt: '#2f6fdb', ui: '#3d8bff', dark: '#1d4ed8' },
  red:    { id: 'red',    name: 'RED',    shirt: '#d8413b', ui: '#ff5a52', dark: '#b91c1c' },
  green:  { id: 'green',  name: 'GREEN',  shirt: '#2fae5b', ui: '#41d67a', dark: '#15803d' },
  yellow: { id: 'yellow', name: 'YELLOW', shirt: '#e8b52f', ui: '#ffd24a', dark: '#a16207' },
  ffa:    { id: 'ffa',    name: 'FFA',    shirt: '#8b5cf6', ui: '#a78bfa', dark: '#6d28d9' }
};

/** a match's sides, in pad order: two, or three in 1v1v1 / 2v2v2 (server.js SIDES) */
const TEAM_SIDES = ['blue', 'red', 'green'];
const sidesOf = st => TEAM_SIDES.slice(0, st && st.teams ? st.teams.length : 2);

const G = {
  t: 0, dt: 0, frame: 0,
  state: 'boot',          // boot | lobby | range | match
  player: null,           // local Agent
  agents: [],             // every live Agent in the current place
  cam: { yaw: 0, pitch: -0.15, dist: 6.25, targetDist: 6.25, colDist: 6.25, mode: 'tp' },
  uiOpen: null            // name of a modal that owns the mouse (picker, avatar, vote, menu, auth, results)
};

// --- the game's room on the page --------------------------------------------
/* Where the 3D view and the HUD are, in the page's own pixels: the whole window. In the Map Studio's Play Test the room between
   its panels (their ask, 2026-12-23: "make my studio's play test the same as roblox studio like dont close all the UI while play
   testing"). What the game draws, and where it takes the pointer to be (Input.mouse), goes by this, never by innerWidth */
const UI_REF_W = 1366, UI_REF_H = 768;          // the screen the UI is laid out for (it scales to yours)
/** the UI's scale in a room w x h pixels big: laid out for 1366 x 768, it fits it to yours, keeping its shape (ui.js) */
const uiFit = (w, h) => Math.max(0.5, Math.min(3, w / UI_REF_W, h / UI_REF_H));
const View = {
  r: null,          // { x, y, w, h }; null: the window
  get x() { return this.r ? this.r.x : 0; }, get y() { return this.r ? this.r.y : 0; },
  get w() { return this.r ? this.r.w : innerWidth; }, get h() { return this.r ? this.r.h : innerHeight; },
  /** how big the HUD is drawn in it (UI.scale, the page's, when it's the window) */
  get scale() { return uiFit(this.w, this.h); },
  /** the game's room from now on (null: the window again). index.html's body.in-view puts what's the game's in it */
  set(r) {
    if (r) r = { x: Math.round(r.x), y: Math.round(r.y), w: Math.max(1, Math.round(r.w)), h: Math.max(1, Math.round(r.h)), s: UI.scale || 1 };
    const o = this.r;
    if (o === r || (o && r && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h && o.s === r.s)) return false;
    this.r = r;
    const b = document.body, v = (k, x) => b.style.setProperty(k, x);
    b.classList.toggle('in-view', !!r);
    if (r) { v('--vx', r.x + 'px'); v('--vy', r.y + 'px'); v('--vw', r.w + 'px'); v('--vh', r.h + 'px'); v('--vs', this.scale.toFixed(4)); v('--vz', (this.scale / r.s).toFixed(4)); v('--pui', r.s.toFixed(4)); }
    World.resize(); Mobile.place(); Inst.screenDirty = true;
    return true;
  }
};

// --- helpers ---------------------------------------------------------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
/** a critically damped spring toward b: starts soft, stops soft, no overshoot, steady at any frame
    rate; s holds its speed ({ v }). Settles in about 2.5 x time seconds */
function spring(a, b, s, time, dt) {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = a - b, tmp = (s.v + w * ch) * dt;
  s.v = (s.v - w * tmp) * e;
  return b + (ch + tmp) * e;
}
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function angleDiff(a, b) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function lookDir(yaw, pitch, out) {
  out = out || new THREE.Vector3();
  return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const NAME_COLORS = ['#fd2943', '#01a2ff', '#02b857', '#a75eb8', '#f58225', '#f5cd30', '#e8bac8', '#d7c59a'];
function nameColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return NAME_COLORS[h % NAME_COLORS.length];
}
const $ = id => document.getElementById(id);
/** a list drawn again (their ask, 2026-12-18: a click made the whole screen "refresh"): box's children from html, but
    each one with a data-key that's the same as before is the one already there (not drawn again: its picture, its
    hover, no coming in again); one that changed is swapped for its new self without its entrance animation (CSS
    .was); only one that's new comes in as new. Nothing already there is moved or taken out and put back (that would
    start its animation again) */
function redraw(box, html) {
  if (!box) return;
  const old = new Map();
  for (const c of box.children) if (c.dataset.key) old.set(c.dataset.key, c);
  const t = document.createElement('template');
  t.innerHTML = html;
  const next = [...t.content.childNodes].map(n => {
    if (n.nodeType !== 1 || !n.dataset.key) return n;
    const k = n.dataset.key, h = n.outerHTML, o = old.get(k);
    if (o && o._h === h) { old.delete(k); return o; }
    if (o) n.classList.add('was');
    n._h = h;
    return n;
  });
  const keep = new Set(next);
  for (const c of [...box.childNodes]) if (!keep.has(c)) c.remove();
  let at = box.firstChild;
  for (const n of next) {
    if (n === at) { at = at.nextSibling; continue; }
    if (n.parentNode === box) n.classList.add('was');        // (moved: its place changed, it doesn't come in again)
    box.insertBefore(n, at);
  }
}

// --- settings (saved per account, or one guest save) --------------------------
const Settings = {
  data: null,
  defaults() {
    return {
      name: 'Guest' + Math.floor(1000 + Math.random() * 8999),
      sens: 1.0, scopedSens: 1.0, fov: 70, quality: 'medium', showFps: true, volume: 0.8,
      fpsCap: 60,         // (their call, 2026-12-09: 60 to start with; Settings has VSync and 120-240)
      cameraShake: true, fovEffects: true, toggleAim: false, toggleCrouch: false, easySlide: false,
      damageNumbers: true, hideMuzzleFlash: false, staticCrosshair: false, crosshairWhileAiming: false,
      chColor: '#ffffff', chSize: 9, chGap: 5, chThick: 2, chDot: true, chOutline: true, dynRes: true,
      // (Settings' camera rows, 2026-12-10: aiming as a share of the sensitivity, each way on its own)
      aimAnim: true, aimSens: 1.0, sensX: 1.0, sensY: 1.0, invertX: false, invertY: false, lowLatency: false,
      // touch controls (touch.js): 'auto' (a touch screen), 'on', 'off'; the layout: null = the default
      ctrlScheme: 'auto', padSens: 1.0, padDead: 0.15, aimAssist: 1.0, autoShoot: 'dynamic', autoShootMs: 100,     // (controller, aim assist, auto shoot: pad.js, assist.js)
      touchSens: 1.0, touchShoot2: true, touchSink: true, touchLeft: false, touchDead: 0.15, touchLayout: null, binds: null,
      touchOpaque: false, touchAlpha: 0.15, touchAmmo: true, touchSlot: 0, touchView: 'first',     // (mobile.js: their Rivals video's Layout Editor settings; touchLayouts, its three layouts, made there)
      // (their ask, 2026-12-14: the rest of Rivals' settings, in our words: settings_ui.js)
      fovNonScoped: 1, fovScoped: 1, hideHud: false, hideTasks: false, padHud: false,
      dmgFlash: true, dmgFlashBase: '#ff2a44', dmgFlashColor: '#ffffff', darkBlinds: false,
      sfxVolume: 1, finVolume: 1, finMuteOthers: false,
      dmgColor: '#ffffff', dmgCritColor: '#ff3b3b', hideTeam: false, hpSide: 'left', ammoSide: 'right', keysShow: true,
      easyQuick: false, quickKeep: false, scrollEquip: true,
      chOff: false, chScale: 1, chRot: 0, chInspect: false, chBars: true, chAlpha: 0, chShape: 'sharp',
      chTop: true, chBottom: true, chLeft: true, chRight: true,
      chDotColor: '#ffffff', chDotSize: 3, chDotAlpha: 0, chDotShape: 'round',
      chCircle: false, chCircleColor: '#ffffff', chCircleSize: 14, chCircleThick: 2, chCircleAlpha: 0,
      hmOn: true, hmScale: 1, hmRot: 0, hmAlpha: 0, hmColor: '#ffffff', hmCritAlpha: 0, hmCritColor: '#ff3b3b',
      scBars: true, scDot: false, scColor: '#000000',
      duelReq: 'everyone', recvGifts: true,
      setProfile: 0, setProfiles: [null, null, null],     // (three sets of settings: settings_ui.js)
      skin: '#f5cd30', shirt: '#f4f5f7', pants: '#2b3445', face: 'smile', hat: '', glasses: '',      // (your look: the website's Avatar Editor, avatar.js)
      loadout: DEFAULT_LOADOUT.slice(),
      stats: { matches: 0, wins: 0, kills: 0, deaths: 0 },
      wstats: {}          // per weapon: { k: eliminations (Flashbang: enemies blinded), t: seconds held, lt: seconds in your loadout } (matches only)
    };
  },
  load() {
    this.data = this.defaults();
    try {
      const raw = localStorage.getItem(Account.storageKey());
      if (raw) {
        const d = JSON.parse(raw);
        Object.assign(this.data, d);
        this.data.stats = Object.assign({ matches: 0, wins: 0, kills: 0, deaths: 0 }, d.stats || {});
        if (!this.data.wstats || typeof this.data.wstats !== 'object') this.data.wstats = {};
        // (the dot got its own colour and size, 2026-12-14: a save from before keeps the dot it had)
        if (d.chDotColor === undefined && typeof d.chColor === 'string') this.data.chDotColor = d.chColor;
        if (d.chDotSize === undefined && d.chThick > 0) this.data.chDotSize = Math.max(2, (d.chThick | 0) + 1);
      }
    } catch (e) { /* private mode: keep defaults */ }
    if (Account.user) this.data.name = Account.shownName();      // (your Display Name)
    if (Account.user && Account.look) Object.assign(this.data, Avatar.clean(Account.look));     // (your look: the website's Avatar Editor keeps it on the account)
    if (!FPS_CAPS.includes(this.data.fpsCap)) this.data.fpsCap = 60;
    // the default went from 240 to 60 (2026-12-09): every save starts on 60 once (a 240 kept from
    // before can't be told apart from one picked), then whatever you pick stays
    if (!(this.data.fpsV >= 1)) { this.data.fpsCap = 60; this.data.fpsV = 1; }
    this.data.sens = clamp(+this.data.sens || 1, 0.01, 4);     // (as Settings' row: it was 0.1 here, so a 0.05 picked there came back 0.1)
    const lo = this.data.loadout;
    for (let s = 0; s < 4; s++) {
      if (!WEAPON_DEFS[lo[s]] || WEAPON_DEFS[lo[s]].slot !== s) lo[s] = DEFAULT_LOADOUT[s];
    }
    if (typeof Progress !== 'undefined') Progress.fix();     // what you own, your level, the Pass... (and only owned weapons in the loadout)
    // the range's own four, apart from your match loadout: any weapon (the range lends them all to try)
    const rl = this.data.rangeLoadout;
    if (!Array.isArray(rl) || rl.length !== 4 || rl.some((id, s) => !WEAPON_DEFS[id] || WEAPON_DEFS[id].slot !== s)) this.data.rangeLoadout = lo.slice();
    // and the private servers' (any weapon there: their ask, 2026-12-09), apart from both
    const pl = this.data.psLoadout;
    if (!Array.isArray(pl) || pl.length !== 4 || pl.some((id, s) => !WEAPON_DEFS[id] || WEAPON_DEFS[id].slot !== s)) this.data.psLoadout = lo.slice();
  },
  save() {
    if (Account.kicked) return;              // (the account is another game's now: this one's copy would win over its save)
    this.data.savedAt = Date.now();         // (the newer of two copies wins: account.js)
    try { localStorage.setItem(Account.storageKey(), JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    Account.saved();                         // an account on the game server: sent there a moment later
  }
};

// --- input -----------------------------------------------------------------
/* First person: the mouse is locked and always turns the camera.
   Third person: the cursor is free; holding the right button locks it in place
   (it can't move) while the drag turns the camera, like Roblox. */
const Input = {
  keys: {}, pressedKeys: {}, releasedKeys: {},
  mouse: { x: 0, y: 0, dx: 0, dy: 0, lmb: false, rmb: false, lmbPressed: false, rmbPressed: false, lmbReleased: false, rmbReleased: false, wheel: 0 },
  zoom: 1,          // this frame's pinch on a touch screen: the camera's distance times this (mobile.js)
  look: { x: 0, y: 0 },
  // (a stick's or the touch joystick's push, held: x right, y forward, -1..1. pad.js, mobile.js)
  stick: { x: 0, y: 0 },          // (not "move": that name is the mouse handler below)
  // the controls in use: 'mkb' mouse and keyboard, 'touch' the touch buttons (mobile.js), 'pad' a controller
  // (pad.js). Settings' Control Scheme; Automatic: whichever you used last
  scheme: 'mkb', last: (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? 'touch' : 'mkb', onScheme: [],          // (a touch screen's turn this frame, touch.js: as mouse pixels at sensitivity 1)
  codes: new Set(), codesHit: new Set(),          // the keys and buttons themselves, whatever they're bound to: held, and pressed this frame (a ProximityPrompt's own key)
  ears: null, onWheel: null,                      // (a map's scripts': (code, down, used) -> true: it's theirs, not the game's; (dy, used). rbx_game.js)
  held: {}, locked: false, dragLock: false, skipMoves: 0, ema: 0.75, moveT: 0, raw: false, rawMoves: false, rawT: 0,
  canvas: null,
  init(canvas) {
    this.canvas = canvas;
    this.setScheme();
    // (what you touched last: Automatic's control scheme)
    addEventListener('pointerdown', e => this.used(e.pointerType === 'touch' ? 'touch' : e.pointerType === 'mouse' ? 'mkb' : this.last), true);
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && this.last !== 'mkb') this.used('mkb'); }, true);
    addEventListener('keydown', e => {
      if (Chat.isTyping() || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat && !(this.ears && this.ears(e.code, true))) this.phys(e.code, true);
      if (this.last !== 'mkb') this.used('mkb');
    });
    addEventListener('keyup', e => { if (this.ears) this.ears(e.code, false); this.phys(e.code, false); });
    addEventListener('blur', () => {
      this.keys = {}; this.held = {}; this.codes.clear();
      this.mouse.lmb = this.mouse.rmb = false;
      if (this.dragLock) { this.dragLock = false; this.unlock(); }
    });
    canvas.addEventListener('mousedown', e => {
      // (on a button, a text box or a ScrollingFrame of the map's: it's theirs, it doesn't shoot. guis.js)
      const at = Guis.at();
      if (e.button <= 2 && Guis.down(at[0], at[1], 'm', false, e.button)) { e.preventDefault(); if (this.ears) this.ears('Mouse' + e.button, true, true); return; }
      if (!(this.ears && this.ears('Mouse' + e.button, true))) this.phys('Mouse' + e.button, true);
      if (e.button > 2) e.preventDefault();
      if (G.uiOpen || Chat.isTyping()) return;
      if (G.cam.mode === 'fp' && !this.cursorFree()) { if (!this.locked && this.scheme === 'mkb') this.lock(); }
      else if (e.button === 2) { this.dragLock = true; this.lock(); }       // (the lobby: the right button turns the camera, whatever it's bound to)
    });
    addEventListener('mouseup', e => {
      const at = Guis.at();
      Guis.up(at[0], at[1], 'm');
      if (this.ears) this.ears('Mouse' + e.button, false);
      this.phys('Mouse' + e.button, false);
      if (e.button === 2 && this.dragLock) { this.dragLock = false; if (G.cam.mode === 'tp' || this.cursorFree()) this.unlock(); }
    });
    // A locked mouse's moves come in as they happen where the browser can (pointerrawupdate:
    // Chrome / Edge, on https or localhost) instead of gathered up once per screen refresh, so with
    // frames above the screen's rate (Loop) every frame turns the camera by its own share. The same
    // moves come again as mousemove, skipped then (unless the raw ones stop coming).
    if ('onpointerrawupdate' in window) addEventListener('pointerrawupdate', e => {
      if (!this.locked || e.pointerType !== 'mouse') return;
      if (!this.rawMoves && !e.movementX && !e.movementY) return;
      this.rawMoves = true; this.rawT = e.timeStamp;
      this.move(e);
    });
    addEventListener('mousemove', e => {
      if (!this.locked) { this.mouse.x = e.clientX - View.x; this.mouse.y = e.clientY - View.y; return; }
      if (this.rawMoves && e.timeStamp - this.rawT < 250) return;
      this.rawMoves = false;
      this.move(e);
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      // (over a map's ScrollingFrame: that scrolls. guis.js. A touchpad's come in small pieces)
      const n = v => (e.deltaMode ? Math.sign(v) : clamp(v / 100, -3, 3));
      const used = Guis.wheel(e.shiftKey ? n(e.deltaY) + n(e.deltaX) : n(e.deltaX), e.shiftKey ? 0 : n(e.deltaY));
      if (this.onWheel && e.deltaY) this.onWheel(e.deltaY, used);
      if (used) return;
      this.mouse.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    // no browser menu on a right-click anywhere in the game, menus and HUD included (text boxes
    // keep theirs, for paste)
    addEventListener('contextmenu', e => { if (!(e.target.closest && e.target.closest('input, textarea'))) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.skipMoves = 1;
      this.ema = 0.75;
      if (!this.locked) this.dragLock = false;
      else if (this.scheme === 'touch') this.unlock();      // (one asked for just before a switch to touch, granted after it)
    });
  },
  /** one locked mouse move (from either event in init) */
  move(e) {
    if (this.skipMoves > 0) { this.skipMoves--; return; }
    const mx = e.movementX || 0, my = e.movementY || 0;
    const mag = Math.max(Math.abs(mx), Math.abs(my));
    // Chrome's cursor-warping input now and then reports one bogus huge jump in movementX/Y
    // (the old "camera teleporting"). Raw input (see lock) has no such jumps, so it is never
    // filtered: the old filter threw away the second event of every fast flick, and every
    // move gathered up behind a slow frame, which read as the camera lagging. Without raw
    // input a jump is judged by speed (px/ms), so a move held up by a slow frame still counts.
    const gap = clamp(e.timeStamp - this.moveT, 4, 100), rate = mag / gap;
    this.moveT = e.timeStamp;
    if (!this.raw && mag > 300 && rate > this.ema * 12) return;
    this.ema = this.ema * 0.75 + rate * 0.25;
    this.mouse.dx += mx; this.mouse.dy += my;
  },
  /** raw mouse input when the browser has it (Chrome/Edge: unadjustedMovement), the way PC
      games read the mouse: no Windows pointer acceleration and no bogus jumps */
  lock() {
    // never with the touch buttons: a browser that granted it (a phone emulator, a touch screen) took the
    // fingers' drags, so joining the range or a match left the camera and the joystick dead until the
    // layout editor let it go (their report, 2026-12-11)
    if (this.scheme === 'touch') return;
    const plain = () => { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } };
    let p;
    try { p = this.canvas.requestPointerLock({ unadjustedMovement: true }); } catch (e) { this.raw = false; plain(); return; }
    if (p && p.then) p.then(() => { this.raw = true; }, () => { this.raw = false; plain(); });
    else this.raw = false;
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  /** out of a match's round, watching someone: the cursor shows (their ask, 2026-12-14: "while spectating
      other player the spectator should be able to see their mouse"), as it does watching from the lobby
      (spectate.js). A click still goes to the next one, the bar's arrows too; the right button held turns
      the camera when there's nobody left to watch. Back in, it's locked again (match.js) */
  cursorFree() { return (G.state === 'match' && !!G.player && !G.player.alive) || !!(typeof UI !== 'undefined' && UI.boardShown) || Guis.free; },     // (and while the Tab board's up: ui.js; let out for a map's buttons: guis.js)
  /** a key, mouse button ('Mouse0'...) or controller button ('Pad0'...) of yours down or up: what it's
      bound to (Hotkeys, binds.js) goes down or up */
  phys(code, down) {
    if (!down) this.codes.delete(code); else if (!this.codes.has(code)) { this.codes.add(code); this.codesHit.add(code); }
    for (const g of Binds.of(code)) this.src(g, code, down);
  },
  /** a game code ('Space', 'lmb', 'Act:swap'...) held by a source (a key, a button, 'touch'): down while
      any of them holds it (a key and a controller button both on Jump: letting go of one keeps it) */
  src(g, from, down) {
    const s = this.held[g] || (this.held[g] = new Set()), was = s.size > 0;
    if (down) s.add(from); else s.delete(from);
    const now = s.size > 0;
    if (now !== was) { if (g === 'lmb' || g === 'rmb') this.vbtn(g, now); else this.vkey(g, now); }
  },
  /** let go of everything held (the keys changed: Hotkeys. A key held across it mustn't stay down) */
  clearHeld() {
    this.codes.clear();
    for (const g in this.held) if (this.held[g].size) { this.held[g].clear(); if (g === 'lmb' || g === 'rmb') this.vbtn(g, false); else this.vkey(g, false); }
    if (typeof Pad !== 'undefined') { Pad.on = []; Pad.cr = []; }
  },
  /** (a game code straight down or up: phys and src's own) */
  vkey(code, down) {
    if (down) { if (!this.keys[code]) this.pressedKeys[code] = true; this.keys[code] = true; }
    else if (this.keys[code]) { this.keys[code] = false; this.releasedKeys[code] = true; }
  },
  vbtn(b, down) {
    const m = this.mouse;
    if (down) { if (!m[b]) m[b + 'Pressed'] = true; m[b] = true; }
    else if (m[b]) { m[b] = false; m[b + 'Released'] = true; }
  },
  used(kind) { if (kind !== this.last) { this.last = kind; this.setScheme(); } },
  /** the control scheme: the setting's, or (Automatic) the last used */
  setScheme() {
    const s = Settings.data.ctrlScheme, v = s === 'mkb' || s === 'pad' || s === 'touch' ? s : this.last;
    if (v === this.scheme) return;
    this.scheme = v;
    if (v !== 'mkb' && this.locked) this.unlock();
    document.body.classList.toggle('touch', v === 'touch');
    for (const f of this.onScheme) f(v);
  },
  down(code) { return !!this.keys[code]; },
  pressed(code) { return !!this.pressedKeys[code]; },
  /** a press that's done its job (Space pressing Respawn: match.js) is used up: the key reads as up till it's let go and
      pressed again (held on, it doesn't jump you, nor drop the shield you came back with) */
  swallow(code) { this.keys[code] = false; delete this.pressedKeys[code]; },
  released(code) { return !!this.releasedKeys[code]; },
  endFrame() {
    this.pressedKeys = {}; this.releasedKeys = {}; this.codesHit.clear();
    this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0; this.look.x = this.look.y = 0; this.zoom = 1;
    this.mouse.lmbPressed = false; this.mouse.rmbPressed = false; this.mouse.lmbReleased = false; this.mouse.rmbReleased = false;
  }
};
