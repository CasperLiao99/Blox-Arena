/* =====================================================================
   mobile.js — the touch buttons (their ask, 2026-12-10: "mobile control the same as Rivals'", and
   "the mobile UI button layout setting the same as Rivals'"). Laid out as Rivals' do it, in our own
   look: the left thumb moves (a joystick wherever it lands on the left of the screen), the right thumb
   turns (drag anywhere that isn't a button); round buttons on the right for shooting, aiming, jumping,
   crouching (running: a slide), reloading, quick melee and utility, and a second shoot button on the
   left; tap the hotbar for a weapon, the key hints along the bottom do what they say. Settings (Game):
   Touch Sensitivity, Double Tap to Shoot (tap twice, keep the finger down: it shoots while it turns),
   Buttons Camera Sinking (turn while holding a button), Left Handed Mode, Opaque Buttons, Buttons
   Transparency, Show Weapon Ammo, Joystick Deadzone. Their second ask (2026-12-10, with a video of
   Rivals on a phone: "the mobile buttons are too small ... the top UI too ... edit their button layout
   like in the video"): the buttons as big as the video's, a share of the screen's height; the top of
   the HUD bigger and the hotbar a row of round slots under the top right buttons (index.html, body.touch);
   the gear's pill (close, Settings, edit the layout) and the video's editor: the screen striped, drag
   a button to move it, its corner to size it, tap it to hide it (red) or show it, the hotbar's slots
   each on their own; its bar: close, settings, reset (a double tap), share / import a code, and three
   layouts of your own (1, 2, 3). Shown with the touch control scheme (Input.scheme). Their third ask
   (2026-12-11): the joystick as Roblox's own (a dark disc under the thumb, a line of dots back to where
   it began; only in Roblox's part of the screen, the bottom left), the crouch button a slide while you
   run and a jump while you slide (as Rivals'), a bullet on the shoot button, the eye for first or third
   person (touch only, player.js), inspect a magnifier, the leaderboard opened by a tap and shut by the
   next one anywhere, and no size limit in the editor (but the screen's height, and grabbable)
   ===================================================================== */
'use strict';

const MOB_ICONS = {
  fire: '<g transform="rotate(-40 12 12)"><path fill="currentColor" stroke="none" d="M6.6 7.8h6.2v8.4H6.6a.9.9 0 0 1-.9-.9V8.7a.9.9 0 0 1 .9-.9z"/><path fill="currentColor" stroke="none" d="M13.9 7.8c4.9 0 8 2 9 4.2-1 2.2-4.1 4.2-9 4.2z"/><path stroke-width="2" d="M.9 9h2.4M.1 12h3.2M.9 15h2.4"/></g>',
  aim: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
  jump: '<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/>',
  crouch: '<path d="M12 4v15M5.5 12.5L12 19l6.5-6.5"/>', slide: '<path d="M5 3.5v7a5.5 5.5 0 0 0 5.5 5.5H20"/><path d="M15.8 11.8 20 16l-4.2 4.2"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 4.5v5h-5"/>',
  melee: '<path d="M14.5 3.5l6 6-9.5 9.5-3.5.5.5-3.5z"/><path d="M4 20l3-3"/>',
  util: '<circle cx="11" cy="14" r="6.5"/><path d="M13 7.5V5h4v3M17 5l2.5-2"/>',
  emote: '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/>',
  view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', inspect: '<circle cx="10" cy="13" r="5.6"/><path d="M14.1 17.1 19.6 22.6"/><path fill="currentColor" stroke="none" d="M18.6 1.4c.4 2.2 1.1 2.9 3.3 3.3-2.2.4-2.9 1.1-3.3 3.3-.4-2.2-1.1-2.9-3.3-3.3 2.2-.4 2.9-1.1 3.3-3.3z"/><path fill="currentColor" stroke="none" d="M4.6 2.4c.25 1.35.7 1.8 2.05 2.05-1.35.25-1.8.7-2.05 2.05-.25-1.35-.7-1.8-2.05-2.05 1.35-.25 1.8-.7 2.05-2.05z"/>',
  board: '<path d="M4 20v-7.5h4.5V20M9.75 20V5h4.5v15M15.5 20v-5H20v5"/>',
  pick: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'
};
/* each button: where its middle goes and its size (pixels of the 1366 x 768 layout). Where: x, y a share
   of the screen's width and height (the thumbs' cluster, as their Rivals video has it: sizes a share of
   its height, shoot, aim and crouch 17%, jump 19%, reload 12%), or lx / rx and ty: layout pixels from
   the left / right edge and from the top (the ones by the top buttons, and under the hotbar's slots 3
   and 4 as the video's). What it does: 'lmb' / 'rmb' the mouse buttons, 'crouch' (its key changes: crouchKey),
   'pick', 'view' (first / third person), 'board' (the leaderboard, open till the next tap), or a key.
   when: 'fight' in the range or a match, alive with a weapon; 'move' those and the lobby. off: hidden
   until you show it in Button Layout (the video has no left shoot button out) */
const MOB_BTNS = [
  { id: 'fire', n: 'Shoot', i: 'fire', x: 0.82, y: 0.634, s: 130, act: 'lmb', when: 'fight' },
  { id: 'aim', n: 'Aim', i: 'aim', x: 0.898, y: 0.55, s: 130, act: 'rmb', when: 'aim' },
  { id: 'jump', n: 'Jump', i: 'jump', x: 0.898, y: 0.779, s: 146, act: 'Space', when: 'move' },
  { id: 'crouch', n: 'Crouch / Slide', i: 'crouch', x: 0.792, y: 0.816, s: 130, act: 'crouch', when: 'move' },
  { id: 'reload', n: 'Reload', i: 'reload', x: 0.742, y: 0.683, s: 92, act: 'KeyR', when: 'gun' },
  { id: 'fire2', n: 'Shoot (Left)', i: 'fire', x: 0.085, y: 0.6, s: 100, act: 'lmb', when: 'fight', off: true },
  { id: 'melee', n: 'Quick Melee', i: 'melee', rx: 138, ty: 216, s: 60, act: 'KeyF', when: 'qmelee' },
  { id: 'util', n: 'Quick Utility', i: 'util', rx: 52, ty: 216, s: 60, act: 'KeyG', when: 'qutil' },
  { id: 'view', n: 'First / Third Person', i: 'view', lx: 72, ty: 150, s: 74, act: 'view', when: 'view' },
  { id: 'inspect', n: 'Inspect', i: 'inspect', lx: 162, ty: 150, s: 74, act: 'KeyV', when: 'fight' },
  { id: 'board', n: 'Leaderboard', i: 'board', lx: 252, ty: 150, s: 74, act: 'board', when: 'board' },
  { id: 'emote', n: 'Emote', i: 'emote', lx: 342, ty: 150, s: 74, act: 'KeyY', when: 'move' },
  { id: 'pick', n: 'Change Weapons', i: 'pick', lx: 432, ty: 150, s: 74, act: 'pick', when: 'pick' }
];
/* the hotbar's four weapons: on touch a row of round slots under the top right buttons (index.html),
   each movable on its own in Button Layout as the video's are; s: a slot's size */
const MOB_SLOTS = [0, 1, 2, 3].map(i => ({ id: 'slot' + i, n: 'Weapon ' + (i + 1), slot: i, rx: 52 + (3 - i) * 86, ty: 136, s: 76 }));
const MOB_EDIT = MOB_BTNS.concat(MOB_SLOTS);
const MOB_BY_ID = Object.fromEntries(MOB_EDIT.map(b => [b.id, b]));
/* the joystick, Roblox's own (their ask, 2026-12-11: "like default roblox instead of two circle"): it starts
   where the thumb lands in Roblox's part of the screen (the left 40%, under the top third), a dark disc
   stays under the thumb wherever it goes, a line of white dots runs back to where it began, each fainter.
   Sizes measured on their video, in layout pixels: the disc 66, the dots 14 and 26 apart. Full speed 40
   out (Roblox's 20 points) */
const MOB_STICK_R = 40;
const MOB_STICK_AREA = 0.4;
const MOB_STICK_TOP = 1 / 3;
const MOB_DISC = 66, MOB_DOT = 14, MOB_DOT_GAP = 26;
const MOB_DOT_A = [0.62, 0.52, 0.45, 0.38, 0.32, 0.27, 0.22];
const MOB_MIN_PX = 24;           // the smallest a button can be made (still grabbable to make it bigger)
const MOB_LOOK = 360;            // a swipe across the whole screen: mouse pixels (sensitivity 1, about 180°)

const MOB_UI = {
  close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  gear: 'M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  reset: 'M12 5V1.5L7.5 6l4.5 4.5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  share: 'M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3zM5 19h14v2H5z',
  layout: 'M3 4h18v8.5h-2V6H5v8h8v2H3zm5 15h6v2H8zm11.6-6.2 1.6 1.6-5.4 5.4H14.2v-1.6z',
  size: 'M3 3h7v2.2H6.8l4.4 4.4-1.6 1.6-4.4-4.4V10H3zm18 18h-7v-2.2h3.2l-4.4-4.4 1.6-1.6 4.4 4.4V14H21z'
};
const mobI = (k, cls) => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24"><path d="${MOB_UI[k]}"/></svg>`;

const Mobile = {
  el: null, btnEl: {}, fingers: new Map(), holds: {}, pulses: [], shown: null, editing: false, tapT: -1, tapAt: null,

  init() {
    const root = this.el = document.createElement('div');
    root.id = 'touch';
    root.className = 'hidden';
    root.innerHTML = '<div id="t-pad"></div><div id="t-stick">' + MOB_DOT_A.map(() => '<b></b>').join('') + '<i></i></div><div id="t-btns">'
      + MOB_BTNS.map(b => `<button class="t-b" data-b="${b.id}" aria-label="${b.n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${MOB_ICONS[b.i]}</svg></button>`).join('')
      + '</div><div id="t-edit" class="hidden"></div>';
    document.body.appendChild(root);
    for (const b of root.querySelectorAll('.t-b')) this.btnEl[b.dataset.b] = b;
    this.stickEl = root.querySelector('#t-stick'); this.knob = this.stickEl.querySelector('i'); this.dots = [...this.stickEl.querySelectorAll('b')];
    const pad = root.querySelector('#t-pad'), btns = root.querySelector('#t-btns');
    pad.addEventListener('pointerdown', e => this.down(e, null));
    // (iOS Safari zooms the whole page on a two-finger pinch, whatever the viewport tag says: here a pinch is the
    // game's, the camera's or the Weapons menu's)
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
    btns.addEventListener('pointerdown', e => { const b = e.target.closest('.t-b'); if (b) this.down(e, b.dataset.b); });
    for (const el of [pad, btns]) {
      el.addEventListener('pointermove', e => this.move(e));
      el.addEventListener('pointerup', e => this.up(e));
      el.addEventListener('pointercancel', e => this.up(e));
    }
    // the hotbar's weapons and the key hints, tapped
    $('hotbar').addEventListener('pointerdown', e => {
      const s = e.target.closest('.slot'), p = G.player;
      if (!s || Input.scheme !== 'touch' || !p || !p.alive || p.unarmed || G.uiOpen) return;
      p.choose(+s.dataset.s);
    });
    $('keystrip').addEventListener('pointerdown', e => {
      const s = e.target.closest('[data-hk]'), a = s && BIND_BY[s.dataset.hk];
      if (a && Input.scheme === 'touch') this.pulse(a.g);
    });
    // the gear's pill: a tap anywhere else shuts it. The leaderboard (its button opened it): a tap anywhere
    // shuts it and does nothing else, its click included (their ask, 2026-12-11)
    addEventListener('pointerdown', e => {
      if (this.gearOn && !e.target.closest('#t-gear, #btn-gear')) this.gear(false);
      if (this.boardOpen) { this.boardOpen = false; this.eatClick = performance.now(); e.preventDefault(); e.stopPropagation(); Sfx.play('click', 0.4); }
    }, true);
    addEventListener('click', e => { if (performance.now() - (this.eatClick || -1e9) < 700) { this.eatClick = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    Input.onScheme.push(() => this.apply());
    addEventListener('resize', () => this.place());
    this.apply();
  },

  // ------------------------------------------------------------ the layout
  /** where a button goes (x, y shares of the screen), its size and hidden: yours (Button Layout),
      else its own */
  spot(b) {
    const L = Settings.data.touchLayout, o = L && L[b.id] || this.home(b), m = this.mirrored(b);
    return { x: m ? 1 - o.x : o.x, y: o.y, s: o.s || 1, h: L && L[b.id] ? !!o.h : !!b.off };
  },
  /** Left Handed: the thumbs' buttons across the screen (a layout keeps them as right handed). Not the
      ones by the top buttons or the hotbar's slots: those stay by them */
  mirrored(b) { return !!Settings.data.touchLeft && b.x != null; },
  /** its own spot: a share of the screen, or layout pixels from an edge, as shares */
  home(b) {
    const k = UI.scale || 1, W = innerWidth / k, H = innerHeight / k;
    if (b.x != null) return { x: b.x, y: b.y };
    return { x: b.lx != null ? b.lx / W : 1 - b.rx / W, y: b.ty / H };
  },
  /** a layout from a save or a code, checked (null: none) */
  cleanLayout(v) {
    if (!v || typeof v !== 'object') return null;
    const o = {};
    let n = 0;
    for (const b of MOB_EDIT) {
      const e = v[b.id];
      if (!e || typeof e !== 'object') continue;
      const x = +e.x, y = +e.y, s = +e.s;
      if (![x, y, s].every(isFinite)) continue;
      o[b.id] = { x: clamp(x, 0, 1), y: clamp(y, 0, 1), s: clamp(s, 0.05, 20), h: !!e.h };       // (no limit to the size, their ask 2026-12-11: place() keeps it on the screen)
      n++;
    }
    return n ? o : null;
  },
  /** a layout as a code to share (Rivals' "share layout"), and back (null: not one) */
  code(L) {
    const o = {};
    for (const k in L || {}) { const e = L[k]; o[k] = [Math.round(e.x * 1000), Math.round(e.y * 1000), Math.round(e.s * 100), e.h ? 1 : 0]; }
    return 'WRL1-' + btoa(JSON.stringify(o)).replace(/=+$/, '');
  },
  uncode(str) {
    const m = String(str || '').trim().match(/^WRL1-([A-Za-z0-9+/]+)$/);
    if (!m) return null;
    try {
      const o = JSON.parse(atob(m[1])), L = {};
      for (const k in o) { const e = o[k]; if (Array.isArray(e) && e.length >= 3) L[k] = { x: e[0] / 1000, y: e[1] / 1000, s: e[2] / 100, h: !!e[3] }; }
      return this.cleanLayout(L) || {};
    } catch (err) { return null; }
  },
  /** every button where it goes, and the hotbar's slots */
  place() {
    const d = Settings.data, alpha = d.touchOpaque ? 1 : clamp(1 - (d.touchAlpha == null ? 0.15 : d.touchAlpha), 0.1, 1);
    for (const b of MOB_EDIT) {
      const el = this.btnEl[b.id];
      if (!el) continue;                  // (the slots: buttons only while you edit)
      const p = this.spot(b), px = Math.round(clamp(b.s * p.s, MOB_MIN_PX, innerHeight / (UI.scale || 1)));
      el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%';
      el.style.width = el.style.height = px + 'px';
      el.style.setProperty('--a', alpha);
      el.classList.toggle('gone', p.h && !this.editing);
      el.classList.toggle('hid', p.h && this.editing);
    }
    this.placeSlots();
    this.stickRest();
  },
  /** the hotbar's slots, on touch: each on its own spot (yours, else its place in the row), so moving
      one leaves the rest where they are. Also when the hotbar's drawn again (ui.js) */
  placeSlots() {
    const touch = Input.scheme === 'touch';
    const all = $('hotbar').querySelectorAll('.slot'), n = all.length, L = Settings.data.touchLayout;
    all.forEach((el, i) => {
      // (an admin's weapons past the four, admin.js: the row runs on left to right, the last by the edge. A slot
      // you've moved stays where you put it)
      const b = n > 4 && !(L && MOB_SLOTS[i] && L[MOB_SLOTS[i].id]) ? { id: 'slot' + i, slot: i, rx: 52 + (n - 1 - i) * 86, ty: 136, s: 76 } : MOB_SLOTS[i];
      if (!touch || !b) { el.style.left = el.style.top = el.style.scale = ''; el.classList.remove('t-own', 'gone'); return; }
      const p = this.spot(b);
      el.classList.add('t-own'); el.classList.toggle('gone', p.h);
      const sc = clamp(p.s, MOB_MIN_PX / b.s, innerHeight / (UI.scale || 1) / b.s);
      el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%'; el.style.scale = sc === 1 ? '' : sc;
    });
  },
  /** a setting changed (UI.applySetting), or the control scheme. Your three layouts: the one in use is
      touchLayout. The first time, the layout each set of settings had (each kept one before) goes in
      the layout of its number */
  apply() {
    const d = Settings.data;
    if (!Array.isArray(d.touchLayouts) || d.touchLayouts.length !== 3) {
      const P = Array.isArray(d.setProfiles) ? d.setProfiles : [], cur = clamp(d.setProfile | 0, 0, 2);
      d.touchLayouts = [0, 1, 2].map(i => i === cur ? d.touchLayout : P[i] && P[i].touchLayout);
      d.touchSlot = cur;
    }
    d.touchLayouts = d.touchLayouts.map(l => this.cleanLayout(l));
    d.touchSlot = clamp(d.touchSlot | 0, 0, 2);
    d.touchLayout = d.touchLayouts[d.touchSlot];
    if (Input.scheme !== 'touch' && !this.editing) { this.letGo(); this.gear(false); }
    // (a phone's screen is small: the chat starts closed behind its button, as the video's)
    if (Input.scheme === 'touch' && !this.chatSet && typeof Chat !== 'undefined' && Chat.wrap) { this.chatSet = true; if (!Chat.typing) Chat.wrap.classList.add('hidden'); }
    this.place();
    this.shown = null;
  },

  // ------------------------------------------------------------ each frame (main.js, first)
  update(dt) {
    for (let i = this.pulses.length - 1; i >= 0; i--) if (G.frame > this.pulses[i].f) { Input.src(this.pulses[i].code, 'pulse', false); this.pulses.splice(i, 1); }
    if (this.editing) return;
    const p = G.player, st = G.state, def = p && p.weapon;
    // (the Map Studio's Test too: walking the map as a player, studio.js)
    const play = Input.scheme === 'touch' && !!p && (st === 'lobby' || st === 'range' || st === 'match' || (st === 'studio' && Studio.testing)) && !G.uiOpen && !Chat.isTyping();
    const fight = play && p.alive && !p.unarmed;          // (the lobby too: an admin's given themselves weapons there, admin.js)
    if (!play) { this.boardOpen = false; if (this.shown !== false) { this.shown = false; this.el.classList.add('hidden'); this.letGo(); } return; }
    if (this.shown !== true || this.placedIn !== st) { this.shown = true; this.placedIn = st; this.el.classList.remove('hidden'); this.place(); }
    const when = {
      fight, move: play && p.alive, gun: fight && !!def.mag,
      qmelee: fight && p.slotOf(2) >= 0, qutil: fight && p.slotOf(3) >= 0,     // (none on an admin's hotbar: no button. admin.js)
      aim: fight && (!def.melee && !def.throwable && !def.noAds || def.cls === 'knife'),     // (the Bow's: it draws it; the Daggers have none)
      pick: play && (st === 'range' || (st === 'match' && typeof Match.canRepick === 'function' && Match.canRepick())),
      board: play && st !== 'lobby' && st !== 'studio', view: play && st !== 'lobby' && p.alive
    };
    for (const b of MOB_BTNS) {
      const on = !!when[b.when], el = this.btnEl[b.id];
      if (el._on !== on) { el._on = on; el.classList.toggle('off', !on); if (!on) this.dropButton(b.id); }
    }
    if (this.boardOpen && !when.board) this.boardOpen = false;
    // the crouch button shows what a press does now, as Rivals' (their ask, 2026-12-11): running, a slide;
    // sliding, a jump out of it
    const ck = this.crouchKey(), ci = ck === 'Space' ? 'jump' : ck === 'ShiftLeft' ? 'slide' : 'crouch';
    this.crouchIcon(ci);
    // the joystick into the move
    const f = this.stickF;
    if (f) {
      const r = MOB_STICK_R * (UI.scale || 1), dx = (f.x - f.x0) / r, dy = (f.y - f.y0) / r, m = Math.hypot(dx, dy), dz = clamp(Settings.data.touchDead, 0, 0.6);
      const k = m <= dz ? 0 : Math.min(1, (m - dz) / (1 - dz)) / m;
      Input.stick.x = dx * k; Input.stick.y = -dy * k;
      this.drawStick(f);
    } else if (Input.scheme === 'touch') Input.stick.x = Input.stick.y = 0;
  },

  // ------------------------------------------------------------ fingers
  down(e, id) {
    if (e.pointerType === 'mouse' && !this.editing) return;
    e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* (gone) */ }
    const f = { id: e.pointerId, b: id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), moved: false };
    if (this.editing) { this.editDown(f, e); this.fingers.set(e.pointerId, f); return; }
    // (on a map's button, text box or ScrollingFrame: its. guis.js)
    if (!id && Guis.down(e.clientX, e.clientY, e.pointerId, true)) { f.gui = true; this.fingers.set(e.pointerId, f); return; }
    if (id) {
      // a button: what it does, held while the finger's down
      const b = MOB_BY_ID[id];
      f.act = b.act === 'crouch' ? this.crouchKey() : b.act;
      if (b.act === 'pick') { this.pulse(G.state === 'range' ? 'Act:weapons' : 'Act:swap'); f.act = null; }
      if (b.act === 'board') { this.boardOpen = true; f.act = null; Sfx.play('click', 0.4); }
      if (b.act === 'view') { this.toggleView(); f.act = null; }
      if (f.act) this.hold(f.act, true);
      this.btnEl[id].classList.add('on');
      Sfx.init && Sfx.init();
    } else {
      if (!this.stickF && this.inStickZone(e.clientX / innerWidth, e.clientY / innerHeight)) {
        // the joystick, where the thumb landed (kept a reach in from the edge)
        const r = MOB_STICK_R * (UI.scale || 1);
        f.stick = true;
        f.x0 = clamp(e.clientX, r + 8, innerWidth - r - 8); f.y0 = clamp(e.clientY, r + 8, innerHeight - r - 8);
        this.stickF = f; this.stickUsed = true;
        this.stickEl.classList.remove('hint'); this.stickEl.classList.add('on');
        this.drawStick(f);
      } else {
        // the camera: and a second tap soon after a first, held, shoots (Double Tap to Shoot)
        const now = performance.now();
        if (Settings.data.touchShoot2 && now - this.tapT < 300 && this.tapAt && Math.hypot(e.clientX - this.tapAt.x, e.clientY - this.tapAt.y) < innerWidth * 0.12) { f.act = 'lmb'; this.hold('lmb', true); }
        f.look = true;
      }
    }
    this.fingers.set(e.pointerId, f);
  },
  move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX; f.y = e.clientY;
    if (Math.hypot(f.x - f.x0, f.y - f.y0) > 8) f.moved = true;
    if (this.editing) { this.editMove(f); return; }
    if (f.gui) { Guis.move(f.x, f.y, e.pointerId); return; }
    // two fingers on the empty screen: pinching them together or apart zooms the camera out or in, and doesn't turn
    // it (their ask, 2026-12-16; the Weapons menu's own pinch: armory.js)
    if (f.look && G.cam.mode !== 'fp' && !PlayerCtl.tpFight) {           // (where the wheel zooms: third person, not a fight's)
      const two = [...this.fingers.values()].filter(g => g.look);
      if (two.length === 2) {
        const d = Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y);
        if (this.pinchD > 0 && d > 0) Input.zoom *= this.pinchD / d;
        this.pinchD = d; f.lx = f.x; f.ly = f.y;
        return;
      }
      this.pinchD = 0;
    }
    // turning: a finger on the empty screen; one on a button too, if it's moved off its spot (Turn While
    // Holding Buttons)
    if (f.look || (f.b && f.moved && Settings.data.touchSink)) {
      const k = MOB_LOOK * Settings.data.touchSens / innerWidth;
      Input.look.x += (f.x - f.lx) * k; Input.look.y += (f.y - f.ly) * k;
    }
    f.lx = f.x; f.ly = f.y;
  },
  up(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    this.pinchD = 0;
    if (this.editing) { this.editUp(f); return; }
    if (f.gui) { Guis.up(e.clientX, e.clientY, e.pointerId, e.type === 'pointercancel'); return; }
    this.endFinger(f);
    // a quick tap on the empty screen: the first of a double tap
    if (f.look && !f.moved && performance.now() - f.t0 < 250) { this.tapT = performance.now(); this.tapAt = { x: f.x, y: f.y }; Profile.tap(f.x, f.y); }      // (on someone in the lobby: their profile, profile.js)
  },
  endFinger(f) {
    if (f.act) this.hold(f.act, false);
    if (f.b) this.btnEl[f.b].classList.remove('on');
    if (f === this.stickF) { this.stickF = null; this.stickEl.classList.remove('on'); Input.stick.x = Input.stick.y = 0; this.stickRest(); }
  },
  /** a button that went away under a finger: let go of it */
  dropButton(id) { for (const f of this.fingers.values()) if (f.b === id) { this.endFinger(f); f.b = null; f.act = null; } },
  letGo() { for (const f of this.fingers.values()) this.endFinger(f); this.fingers.clear(); for (const k in this.holds) if (this.holds[k] > 0) { this.holds[k] = 1; this.hold(k, false); } },
  /** held by any finger: the key or mouse button down */
  hold(act, on) {
    const n = Math.max(0, (this.holds[act] || 0) + (on ? 1 : -1));
    this.holds[act] = n;
    if (on ? n === 1 : n === 0) Input.src(act, 'touch', on);
  },
  /** a key pressed for one frame */
  pulse(code) { Input.src(code, 'pulse', true); this.pulses.push({ code, f: G.frame }); },
  /** what the crouch button does now, Rivals' one button: crouch; moving (as fast as the game counts a
      running slide), a slide; sliding, a jump out of it (a slide jump) */
  crouchKey() {
    const p = G.player;
    if (!p || !p.alive) return 'KeyC';
    if (p.sliding) return 'Space';
    return p.grounded && !(p.slideCooldown > 0) && !p.frozen && Math.hypot(p.vel.x, p.vel.z) >= SLIDE_RUN_THRESHOLD ? 'ShiftLeft' : 'KeyC';
  },
  crouchIcon(ci) {
    const el = this.btnEl.crouch;
    if (el._i !== ci) { el._i = ci; el.querySelector('svg').innerHTML = MOB_ICONS[ci]; }
  },
  /** the eye: first or third person (touch only, their ask 2026-12-11: player.js) */
  toggleView() {
    const d = Settings.data;
    d.touchView = d.touchView === 'third' ? 'first' : 'third';
    Settings.save(); Sfx.play('click', 0.5);
  },
  /** the joystick's part of the screen, Roblox's: the left 40% under the top third (Left Handed: the right);
      held upright, the bottom 40% all the way across */
  inStickZone(sx, sy) {
    if (innerHeight > innerWidth) return sy > 0.6;
    return (Settings.data.touchLeft ? sx > 1 - MOB_STICK_AREA : sx < MOB_STICK_AREA) && sy > MOB_STICK_TOP;
  },
  /** the joystick drawn, Roblox's way: the disc under the thumb, the dots from it back to where the touch
      began (a long pull spreads them out to reach) */
  drawStick(f) {
    const s = UI.scale || 1, ex = f.x / s, ey = f.y / s, L = Math.hypot(f.x0 / s - ex, f.y0 / s - ey);
    const ux = L ? (f.x0 / s - ex) / L : 0, uy = L ? (f.y0 / s - ey) / L : 0;
    this.knob.style.left = ex + 'px'; this.knob.style.top = ey + 'px';
    const n = this.dots.length, first = MOB_DISC / 2 + MOB_DOT_GAP, avail = L - MOB_DOT * 1.5;
    const gap = Math.max(MOB_DOT_GAP, (avail - first) / (n - 1));
    for (let i = 0; i < n; i++) {
      const d = this.dots[i], at = first + gap * i, k = clamp(1 - (at - avail) / gap, 0, 1);
      if (k <= 0) { if (d._a !== 0) { d._a = 0; d.style.opacity = 0; } continue; }
      d._a = 1; d.style.opacity = MOB_DOT_A[i];
      d.style.left = (ex + ux * at) + 'px'; d.style.top = (ey + uy * at) + 'px'; d.style.scale = k;
    }
  },
  /** no thumb on it: nothing shows. Until your first touch of it, though, its disc waits faintly a little in
      from the bottom corner, where Roblox's does, so you can find it */
  stickRest() {
    if (this.stickF) return;
    for (const d of this.dots) { d._a = 0; d.style.opacity = 0; }
    const k = UI.scale || 1, W = innerWidth / k, H = innerHeight / k, left = Settings.data.touchLeft;
    this.knob.style.left = (left ? W - 130 : 130) + 'px'; this.knob.style.top = (H - 110) + 'px';
    this.stickEl.classList.toggle('hint', !this.stickUsed);
  },

  // ------------------------------------------------------------ the gear's pill (touch)
  gear(on) {
    let P = $('t-gear');
    this.gearOn = !!on;
    document.body.classList.toggle('gear-on', this.gearOn);
    if (!on) { if (P) P.classList.add('hidden'); return; }
    if (!P) {
      P = document.createElement('div'); P.id = 't-gear';
      $('btn-gear').after(P);
      P.addEventListener('click', ev => {
        const t = ev.target.closest('[data-g]');
        if (!t) return;
        const a = t.dataset.g;
        this.gear(false);
        if (a === 'set') UI.toggleMenu(true);
        else if (a === 'edit') this.edit('gear');
        Sfx.play('click', 0.5);
      });
    }
    P.innerHTML = `<button data-g="x" aria-label="Close">${mobI('close')}</button><button data-g="set" aria-label="Settings">${mobI('gear')}</button>`
      + `<button data-g="edit" aria-label="Edit your button layout">${mobI('layout')}</button>`;
    P.classList.remove('hidden');
    Sfx.play('click', 0.5);
  },

  // ------------------------------------------------------------ the editor (the gear's pill, or Settings' Button Layout)
  edit(from) {
    this.letGo(); this.gear(false);
    this.editing = true; this.editFrom = from || 'settings';
    G.uiOpen = 'touchedit';
    Input.unlock();
    const d = Settings.data;
    this.slotN = clamp(d.touchSlot | 0, 0, 2);
    this.draft = JSON.parse(JSON.stringify(d.touchLayout || {}));
    // the hotbar's slots, as buttons while you edit (the real ones hide)
    const imgs = $('hotbar').querySelectorAll('.slot img');
    for (const b of MOB_SLOTS) {
      const el = document.createElement('button'), src = imgs[b.slot] ? imgs[b.slot].src : '';
      el.className = 't-b t-slot'; el.dataset.b = b.id; el.setAttribute('aria-label', b.n);
      el.innerHTML = (src ? `<img src="${src}" alt="">` : '') + `<b>${b.slot + 1}</b>`;
      this.el.querySelector('#t-btns').appendChild(el);
      this.btnEl[b.id] = el;
    }
    for (const b of MOB_EDIT) { const el = this.btnEl[b.id]; el.classList.remove('off'); el.insertAdjacentHTML('beforeend', `<i class="t-rs">${mobI('size')}</i>`); }
    this.crouchIcon('crouch');
    this.el.classList.remove('hidden'); this.el.classList.add('editing');
    document.body.classList.add('tedit');
    const E = $('t-edit'), tb = (a, i, n) => `<button data-te="${a}" aria-label="${n}" title="${n}">${mobI(i)}</button>`;
    E.classList.remove('hidden');
    const zc = (d.touchLeft ? ' flip' : '') + (innerHeight > innerWidth ? ' port' : '');
    E.innerHTML = `<div class="te-zone l${zc}"><span>Joystick</span></div>` + (d.touchShoot2 ? `<div class="te-zone r${zc}"><span>Double Tap To Attack</span></div>` : '')
      + `<div class="te-pill">${tb('done', 'close', 'Close')}${tb('set', 'gear', 'Edit your settings')}${tb('reset', 'reset', 'Double tap to reset this layout')}${tb('share', 'share', 'Share & import this layout')}`
      + [0, 1, 2].map(i => `<button class="te-n${i === this.slotN ? ' on' : ''}" data-te="slot" data-i="${i}" aria-label="Layout ${i + 1}">${i + 1}</button>`).join('') + '</div>'
      + '<div class="te-tip hidden"></div><div class="te-share hidden"></div>';
    E.onclick = ev => { const t = ev.target.closest('[data-te]'); if (t) this.editAct(t.dataset.te, t); };
    this.place();
    Sfx.play('click', 0.5);
  },
  /** the stored spot of a button (its own, if your layout hasn't one) */
  editSpot(b) {
    const o = this.draft[b.id];
    if (o) return o;
    const d = this.home(b);
    return { x: d.x, y: d.y, s: 1, h: !!b.off };
  },
  editDown(f, e) {
    if (!f.b) return;
    const b = MOB_BY_ID[f.b], o = this.draft[b.id] = Object.assign({}, this.editSpot(b)), el = this.btnEl[b.id];
    f.ox = o.x; f.oy = o.y; f.s0 = o.s;
    f.rs = !!(e && e.target && e.target.closest && e.target.closest('.t-rs'));
    if (f.rs) { const r = el.getBoundingClientRect(); f.cx = r.left + r.width / 2; f.cy = r.top + r.height / 2; f.d0 = Math.max(8, Math.hypot(f.x0 - f.cx, f.y0 - f.cy)); }
    el.classList.add('drag');
  },
  editMove(f) {
    if (!f.b) return;
    const o = this.draft[f.b];
    if (f.rs) { const b = MOB_BY_ID[f.b]; o.s = clamp(f.s0 * Math.hypot(f.x - f.cx, f.y - f.cy) / f.d0, MOB_MIN_PX / b.s, innerHeight / (UI.scale || 1) / b.s); }
    else {
      const dx = (f.x - f.x0) / innerWidth, dy = (f.y - f.y0) / innerHeight;
      o.x = clamp(f.ox + (this.mirrored(MOB_BY_ID[f.b]) ? -dx : dx), 0.02, 0.98); o.y = clamp(f.oy + dy, 0.03, 0.97);
    }
    this.showDraft();
  },
  editUp(f) {
    if (!f.b) return;
    const el = this.btnEl[f.b];
    if (el) el.classList.remove('drag');
    // a tap: hide it (red), or show it again
    if (!f.moved && !f.rs) { const o = this.draft[f.b]; o.h = !o.h; Sfx.play('click', 0.5); this.showDraft(); }
  },
  /** a word over the bar for a moment */
  tip(t) {
    const T = $('t-edit').querySelector('.te-tip');
    if (!T) return;
    T.textContent = t; T.classList.remove('hidden');
    clearTimeout(this.tipT); this.tipT = setTimeout(() => T.classList.add('hidden'), 1600);
  },
  editAct(a, t) {
    if (a === 'done') { this.editClose(true); return; }
    if (a === 'set') { this.editClose(true, true); return; }
    if (a === 'reset') {
      const now = performance.now();
      if (now - (this.resetT || 0) < 1500) { this.resetT = 0; this.draft = {}; this.showDraft(); Sfx.play('click', 0.6); this.tip('Layout ' + (this.slotN + 1) + ' reset'); }
      else { this.resetT = now; this.tip('Double tap to reset this layout'); }
      return;
    }
    if (a === 'share') { this.sharePanel(); return; }
    if (a === 'slot') { this.useSlot(+t.dataset.i); return; }
    const P = $('t-edit').querySelector('.te-share');
    if (a === 'import') {
      const L = this.uncode(P.querySelector('.ts-in input').value);
      if (!L) { this.tip('That isn\'t a layout code'); return; }
      this.draft = JSON.parse(JSON.stringify(L)); this.showDraft();
      P.classList.add('hidden'); this.tip('Layout imported into ' + (this.slotN + 1)); Sfx.play('pad', 0.5);
      return;
    }
    if (a === 'copy') {
      const inp = P.querySelector('.ts-out input');
      inp.focus(); inp.select();
      const done = () => this.tip('Copied!'), old = () => { try { document.execCommand('copy'); done(); } catch (e) { this.tip('Select it and copy it'); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(inp.value).then(done, old);
      else old();
    }
  },
  /** the share / import panel (the bar's download button), as the video's */
  sharePanel(keep) {
    const P = $('t-edit').querySelector('.te-share');
    if (!keep && !P.classList.contains('hidden')) { P.classList.add('hidden'); return; }
    P.innerHTML = '<div class="ts-in"><input type="text" placeholder="Paste someone else\'s layout here" spellcheck="false" autocomplete="off"><button class="btn" data-te="import">Import</button></div>'
      + `<div class="ts-out"><span>Share layout #${this.slotN + 1} by copying this:</span><input type="text" readonly value="${this.code(this.cleanLayout(this.draft))}"><button class="btn dark" data-te="copy">Copy</button></div>`;
    P.classList.remove('hidden');
  },
  /** one of your three layouts (the bar's 1, 2, 3): the one you were on keeps what you did to it */
  useSlot(i) {
    if (!(i >= 0 && i <= 2) || i === this.slotN) return;
    const d = Settings.data;
    d.touchLayouts[this.slotN] = this.cleanLayout(this.draft);
    this.slotN = i;
    this.draft = JSON.parse(JSON.stringify(d.touchLayouts[i] || {}));
    $('t-edit').querySelectorAll('.te-n').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
    if (!$('t-edit').querySelector('.te-share').classList.contains('hidden')) this.sharePanel(true);
    this.showDraft();
    Sfx.play('click', 0.5);
  },
  /** the layout being made, on the buttons */
  showDraft() {
    const keep = Settings.data.touchLayout;
    Settings.data.touchLayout = this.draft;
    this.place();
    Settings.data.touchLayout = keep;
  },
  editClose(save, toSettings) {
    const d = Settings.data;
    if (save) {
      d.touchLayouts[this.slotN] = this.cleanLayout(this.draft);
      d.touchSlot = this.slotN; d.touchLayout = d.touchLayouts[this.slotN];
      Settings.save(); Sfx.play('pad', 0.5);
    }
    this.editing = false;
    clearTimeout(this.tipT);
    for (const b of MOB_SLOTS) { const el = this.btnEl[b.id]; if (el) el.remove(); delete this.btnEl[b.id]; }
    for (const b of MOB_BTNS) { const el = this.btnEl[b.id]; el.classList.remove('drag'); el._on = undefined; const rs = el.querySelector('.t-rs'); if (rs) rs.remove(); }
    this.el.classList.remove('editing'); document.body.classList.remove('tedit');
    $('t-edit').classList.add('hidden'); $('t-edit').innerHTML = '';
    this.fingers.clear();
    G.uiOpen = null;
    this.shown = null;
    this.place();
    if (toSettings || this.editFrom === 'settings') UI.toggleMenu(true);       // (back to the settings, if that's where you came from)
  }
};
