/* =====================================================================
   binds.js — Hotkeys (their ask, 2026-12-10: "make the keybind settings the same as Rivals'"): each
   action on a key or mouse button of yours and on a controller button of yours, set in Settings,
   Hotkeys: click its box, then press the key or button (Esc: leave it as it was; Backspace or Delete:
   none). Each set of settings (1, 2, 3) has its own.
   The game itself still reads the keys it always did (player.js: 'KeyW', 'Space'...): Input turns what
   you press into those, each action's "game code" (g). Your key for Jump reads as Space, and Space,
   once it's no one's, does nothing
   ===================================================================== */
'use strict';

/* each action: g its game code (a key's code, 'lmb' / 'rmb' the mouse buttons, 'Act:...' one of its
   own); k its key (a keyboard code, or 'Mouse0' left, 'Mouse1' middle, 'Mouse2' right, 'Mouse3' back,
   'Mouse4' forward; '' none); alt more keys that do it too, unless they're yours for something else;
   p its controller button ('Pad0'... in the standard layout; '' none); fixed: a controller part that
   isn't a button and can't change (the sticks) */
const BIND_ACTS = [
  ['Movement', [
    { id: 'fwd', n: 'Move Forward', i: 'up', g: 'KeyW', k: 'KeyW', alt: ['ArrowUp'], fixed: 'LS', d: 'Walk forward (you run by yourself). The arrow keys work too, unless they\'re yours for something else. A controller: the left stick.' },
    { id: 'back', n: 'Move Back', i: 'down', g: 'KeyS', k: 'KeyS', alt: ['ArrowDown'], fixed: 'LS', d: 'Walk backward.' },
    { id: 'left', n: 'Move Left', i: 'lt', g: 'KeyA', k: 'KeyA', alt: ['ArrowLeft'], fixed: 'LS', d: 'Walk to the left.' },
    { id: 'right', n: 'Move Right', i: 'rt', g: 'KeyD', k: 'KeyD', alt: ['ArrowRight'], fixed: 'LS', d: 'Walk to the right.' },
    { id: 'jump', n: 'Jump', i: 'jump', g: 'Space', k: 'Space', p: 'Pad0', d: 'Jump. Hold it to keep hopping.' },
    { id: 'crouch', n: 'Crouch', i: 'crouch', g: 'KeyC', k: 'KeyC', alt: ['ControlLeft'], p: 'Pad1', d: 'Crouch (Toggle Crouch, in Game: press it instead of holding it). A controller: running, it slides.' },
    { id: 'slide', n: 'Slide', i: 'slide', g: 'ShiftLeft', k: 'ShiftLeft', alt: ['ShiftRight'], p: 'Pad10', d: 'Slide along the floor while you run.' }]],
  ['Combat', [
    { id: 'shoot', n: 'Shoot', i: 'fire', g: 'lmb', k: 'Mouse0', p: 'Pad7', d: 'Shoot, swing, or throw. A grenade: hold to pull the pin and cook it, let go to throw.' },
    { id: 'aim', n: 'Aim', i: 'aim', g: 'rmb', k: 'Mouse2', p: 'Pad6', d: 'Aim down sights. The Knife: a stab that eliminates from behind. (In the lobby the right mouse button still turns the camera.)' },
    { id: 'reload', n: 'Reload', i: 'reload', g: 'KeyR', k: 'KeyR', p: 'Pad2', d: 'Reload the gun you hold.' },
    { id: 'melee', n: 'Quick Melee', i: 'melee', g: 'KeyF', k: 'KeyF', p: 'Pad11', d: 'A quick swing of your melee weapon (the Knife: a stab), then back to your gun.' },
    { id: 'util', n: 'Quick Utility', i: 'util', g: 'KeyG', k: 'KeyG', p: 'Pad13', d: 'Your utility out quickly: hold it, let go to throw.' },
    { id: 'inspect', n: 'Inspect', i: 'eye', g: 'KeyV', k: 'KeyV', p: 'Pad12', d: 'Look your weapon over.' },
    { id: 'emote', n: 'Emote', i: 'emote', g: 'KeyY', k: 'KeyY', p: 'Pad15', d: 'Dance.' }]],
  ['Weapons', [
    { id: 'slot1', n: 'Equip Primary', i: 'n1', g: 'Digit1', k: 'Digit1', p: '', d: 'Take out your primary.' },
    { id: 'slot2', n: 'Equip Secondary', i: 'n2', g: 'Digit2', k: 'Digit2', p: '', d: 'Take out your secondary.' },
    { id: 'slot3', n: 'Equip Melee', i: 'n3', g: 'Digit3', k: 'Digit3', p: '', d: 'Take out your melee weapon.' },
    { id: 'slot4', n: 'Equip Utility', i: 'n4', g: 'Digit4', k: 'Digit4', p: '', d: 'Take out your utility.' },
    { id: 'next', n: 'Equip Next Weapon', i: 'rt', g: 'Act:next', k: '', p: 'Pad5', d: 'The next weapon round (as the mouse wheel down, which always does it too).' },
    { id: 'prev', n: 'Equip Previous Weapon', i: 'lt', g: 'Act:prev', k: '', p: 'Pad4', d: 'The weapon before (as the mouse wheel up).' },
    { id: 'last', n: 'Last Weapon', i: 'swap', g: 'KeyQ', k: 'KeyQ', p: 'Pad3', d: 'Back to the weapon you held before.' },
    { id: 'weapons', n: 'Change Weapons', i: 'pick', g: 'Act:weapons', k: 'KeyB', p: 'Pad8', d: 'In the shooting range: pick your weapons again.' },
    { id: 'swap', n: 'Switch Weapons', i: 'pick', g: 'Act:swap', k: 'KeyM', p: 'Pad8', d: 'In a match, between rounds: pick your weapons for the next round.' }]],
  ['Other', [
    { id: 'scores', n: 'Scoreboard', i: 'sets', g: 'Tab', k: 'Tab', p: 'Pad14', d: 'Everyone\'s score while you hold it.' },
    { id: 'use', n: 'Interact', i: 'key', g: 'Act:use', k: 'KeyE', p: 'Pad2', d: 'Use what you stand at in the lobby (the avatar booth).' },
    { id: 'leave', n: 'Leave Shooting Range', i: 'door', g: 'Act:leave', k: 'KeyM', p: '', d: 'Back to the lobby from the shooting range.' },
    { id: 'specNext', n: 'Spectate: Next Player', i: 'rt', g: 'Act:specNext', k: 'KeyE', p: 'Pad5', d: 'Watching (out of the round, or a match from the lobby): the next player. A left click does it too.' },
    { id: 'specPrev', n: 'Spectate: Previous Player', i: 'lt', g: 'Act:specPrev', k: 'KeyQ', p: 'Pad4', d: 'Watching: the player before.' }]]
];
const BIND_LIST = [].concat(...BIND_ACTS.map(s => s[1]));
const BIND_BY = Object.fromEntries(BIND_LIST.map(a => [a.id, a]));
const BIND_NAMES = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt',
  Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backspace: 'Bksp', Insert: 'Ins', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/',
  Mouse0: 'Left Click', Mouse1: 'Middle Click', Mouse2: 'Right Click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  Pad0: 'A', Pad1: 'B', Pad2: 'X', Pad3: 'Y', Pad4: 'LB', Pad5: 'RB', Pad6: 'LT', Pad7: 'RT', Pad8: 'View', Pad9: 'Menu',
  Pad10: 'LS Click', Pad11: 'RS Click', Pad12: 'D-Pad ↑', Pad13: 'D-Pad ↓', Pad14: 'D-Pad ←', Pad15: 'D-Pad →', LS: 'Left Stick', RS: 'Right Stick'
};
// keys that are the game's own: never an action's (Esc: settings, / and Enter: chat; Menu: settings)
const BIND_KEEP = new Set(['Escape', 'Slash', 'Enter', 'NumpadEnter', 'Pad9', 'MetaLeft', 'MetaRight', 'ContextMenu']);
const BIND_NONE = [];

const Binds = {
  map: {}, games: new Set(), layout: null, cap: null,

  init() {
    Settings.data.binds = this.clean(Settings.data.binds);
    this.build();
    // (the names your own keyboard has for its keys: an AZERTY "Z" shows as Z, not W. Chrome / Edge)
    try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { this.layout = m; UI.keyHints && UI.keyHints(); }, () => {}); } catch (e) { /* none */ }
    // rebinding: the next key, mouse button (pad.js: controller button) is the action's
    addEventListener('keydown', e => {
      if (!this.cap) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') this.done(undefined);
      else if (e.code === 'Backspace' || e.code === 'Delete') this.done('');
      else if (this.cap.w === 'k' && !BIND_KEEP.has(e.code)) this.done(e.code);
    }, true);
    addEventListener('keyup', e => { if (this.cap) { e.stopImmediatePropagation(); } }, true);
    addEventListener('pointerdown', e => {
      if (!this.cap || e.pointerType !== 'mouse') return;
      // a left click elsewhere: never mind (it does what it does); on the waiting box: Left Click it is.
      // Waiting for a controller button: any click, never mind
      const onIt = !!(e.target.closest && e.target.closest('[data-kb]') === this.cap.el);
      if (this.cap.w === 'p' || (e.button === 0 && !onIt)) { if (onIt) { e.preventDefault(); e.stopImmediatePropagation(); } this.done(undefined); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      this.done('Mouse' + e.button);
    }, true);
    // (Mouse 4 and 5 mustn't take the page back and forward)
    for (const t of ['mouseup', 'auxclick']) addEventListener(t, e => { if (e.button === 3 || e.button === 4) e.preventDefault(); }, true);
  },

  /** yours, or the action's own */
  key(a) { const o = Settings.data.binds && Settings.data.binds[a.id]; return o && typeof o.k === 'string' ? o.k : (a.k || ''); },
  pad(a) { const o = Settings.data.binds && Settings.data.binds[a.id]; return o && typeof o.p === 'string' ? o.p : (a.p || ''); },
  changed(a) { return this.key(a) !== (a.k || '') || this.pad(a) !== (a.p || ''); },
  /** what each key or button stands for */
  build() {
    const map = {}, mine = new Set();
    const add = (code, g) => { if (!code) return; const l = map[code] || (map[code] = []); if (!l.includes(g)) l.push(g); };
    for (const a of BIND_LIST) { const k = this.key(a), p = this.pad(a); if (k) { add(k, a.g); mine.add(k); } if (p) add(p, a.g); }
    for (const a of BIND_LIST) for (const c of a.alt || []) if (!mine.has(c)) add(c, a.g);
    this.map = map;
    this.games = new Set(BIND_LIST.map(a => a.g));
  },
  /** the game codes a key or button stands for: an action's; a key that's no action's and no game
      code, itself (Esc, Enter...); a game code that's no one's now, nothing */
  of(code) { return this.map[code] || (this.games.has(code) ? BIND_NONE : [code]); },
  /** a key's name, as your keyboard has it */
  name(code) {
    if (!code) return '—';
    if (BIND_NAMES[code]) return BIND_NAMES[code];
    if (this.layout && /^(Key|Digit)/.test(code)) { const s = this.layout.get(code); if (s && s.trim()) return s.toUpperCase(); }
    return code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
  },
  /** an action's key for the hints on the screen: the controller's with a controller */
  label(id) {
    const a = BIND_BY[id];
    if (!a) return '';
    if (Input.scheme === 'pad') { const p = this.pad(a); if (p) return this.name(p); }
    return this.name(this.key(a));
  },
  /** w: 'k' the key, 'p' the controller button; code: a code, '' none, null its own */
  set(id, w, code) {
    const a = BIND_BY[id], d = Settings.data;
    if (!a) return;
    const b = d.binds && typeof d.binds === 'object' ? d.binds : (d.binds = {});
    const o = Object.assign({}, b[id]);
    if (code === null || code === (w === 'k' ? a.k || '' : a.p || '')) delete o[w]; else o[w] = code;
    if (Object.keys(o).length) b[id] = o; else delete b[id];
    if (!Object.keys(b).length) d.binds = null;
    Settings.save();
    UI.applySetting('binds');
  },
  reset(id) { const d = Settings.data; if (d.binds) { delete d.binds[id]; if (!Object.keys(d.binds).length) d.binds = null; } Settings.save(); UI.applySetting('binds'); },
  resetAll() { Settings.data.binds = null; Settings.save(); UI.applySetting('binds'); },
  /** binds from a save, a set of settings or a code, checked (null: none changed) */
  clean(v) {
    if (!v || typeof v !== 'object') return null;
    const ok = (c, w) => c === '' || (typeof c === 'string' && c.length < 24 && !BIND_KEEP.has(c) && (w === 'p' ? /^Pad\d{1,2}$/.test(c) : /^[A-Za-z0-9]+$/.test(c) && !/^Pad/.test(c)));
    const o = {};
    for (const a of BIND_LIST) {
      const e = v[a.id];
      if (!e || typeof e !== 'object') continue;
      const r = {};
      if (ok(e.k, 'k')) r.k = e.k;
      if (ok(e.p, 'p') && !a.fixed) r.p = e.p;
      if (Object.keys(r).length) o[a.id] = r;
    }
    return Object.keys(o).length ? o : null;
  },
  /** the other actions on the same key or button (Settings' words for a row) */
  also(a) {
    const out = [];
    for (const w of ['k', 'p']) {
      const c = w === 'k' ? this.key(a) : this.pad(a);
      if (!c) continue;
      const o = BIND_LIST.filter(b => b !== a && (w === 'k' ? this.key(b) : this.pad(b)) === c).map(b => b.n);
      if (o.length) out.push(this.name(c) + ' also: ' + o.join(', ') + '.');
    }
    return out.length ? ' ' + out.join(' ') : '';
  },
  /** rebinding (Settings): the next key (w 'k') or controller button (w 'p') pressed */
  listen(id, w, el, done) {
    if (this.cap) this.done(undefined);
    this.cap = { id, w, el, cb: done, t: performance.now() };
  },
  done(code) {
    const c = this.cap;
    if (!c) return;
    this.cap = null;
    this.doneT = performance.now(); this.doneKey = c.id + c.w;      // (the click that ended it mustn't start it again: settings_ui.js)
    if (code !== undefined) this.set(c.id, c.w, code);
    if (c.cb) c.cb(code);
  }
};
