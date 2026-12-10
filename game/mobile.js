/* =====================================================================
   mobile.js — the touch buttons (their ask, 2026-12-10: "mobile control the same as Rivals'", and
   "the mobile UI button layout setting the same as Rivals'"). Laid out as Rivals' do it, in our own
   look: the left thumb moves (a joystick wherever it lands on the left of the screen), the right thumb
   turns (drag anywhere that isn't a button); round buttons on the right for shooting, aiming, jumping,
   crouching (running: a slide), reloading, quick melee and utility, and a second shoot button on the
   left; tap the hotbar for a weapon, the key hints along the bottom do what they say. Settings (Game):
   Touch Sensitivity, Double Tap to Shoot (tap twice, keep the finger down: it shoots while it turns),
   Turn While Holding Buttons (Rivals' "camera sinking"), Left Handed, Joystick Deadzone; Button Layout:
   the editor (drag each button where you like, its size, how see-through, hide it), one layout to each
   of the three sets of settings (settings_ui.js). Shown with the touch control scheme (Input.scheme)
   ===================================================================== */
'use strict';

const MOB_ICONS = {
  fire: '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  aim: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
  jump: '<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/>',
  crouch: '<path d="M12 4v15M5.5 12.5L12 19l6.5-6.5"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 4.5v5h-5"/>',
  melee: '<path d="M14.5 3.5l6 6-9.5 9.5-3.5.5.5-3.5z"/><path d="M4 20l3-3"/>',
  util: '<circle cx="11" cy="14" r="6.5"/><path d="M13 7.5V5h4v3M17 5l2.5-2"/>',
  emote: '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a4.5 4.5 0 0 0 8 0M9 9.5h.01M15 9.5h.01"/>',
  inspect: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  pick: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'
};
/* each button: where its middle is (a share of the screen's width and height), its size (pixels of
   the 1366 x 768 layout), what it does: 'lmb' / 'rmb' the mouse buttons, 'crouch', 'pick', or a key.
   when: 'fight' in the range or a match, alive with a weapon; 'move' those and the lobby */
const MOB_BTNS = [
  { id: 'fire', n: 'Shoot', i: 'fire', x: 0.865, y: 0.54, s: 104, act: 'lmb', when: 'fight' },
  { id: 'fire2', n: 'Shoot (Left)', i: 'fire', x: 0.075, y: 0.56, s: 74, act: 'lmb', when: 'fight' },
  { id: 'aim', n: 'Aim', i: 'aim', x: 0.955, y: 0.41, s: 70, act: 'rmb', when: 'aim' },
  { id: 'jump', n: 'Jump', i: 'jump', x: 0.955, y: 0.66, s: 80, act: 'Space', when: 'move' },
  { id: 'crouch', n: 'Crouch / Slide', i: 'crouch', x: 0.865, y: 0.73, s: 64, act: 'crouch', when: 'move' },
  { id: 'reload', n: 'Reload', i: 'reload', x: 0.775, y: 0.41, s: 56, act: 'KeyR', when: 'gun' },
  { id: 'melee', n: 'Quick Melee', i: 'melee', x: 0.765, y: 0.58, s: 56, act: 'KeyF', when: 'fight' },
  { id: 'util', n: 'Quick Utility', i: 'util', x: 0.775, y: 0.74, s: 56, act: 'KeyG', when: 'fight' },
  { id: 'inspect', n: 'Inspect', i: 'inspect', x: 0.955, y: 0.24, s: 46, act: 'KeyV', when: 'fight' },
  { id: 'emote', n: 'Emote', i: 'emote', x: 0.895, y: 0.24, s: 46, act: 'KeyY', when: 'move', lobby: [0.79, 0.66] },     // (the lobby's player list covers the top right)
  { id: 'pick', n: 'Change Weapons', i: 'pick', x: 0.835, y: 0.24, s: 46, act: 'pick', when: 'pick' }
];
const MOB_BY_ID = Object.fromEntries(MOB_BTNS.map(b => [b.id, b]));
const MOB_STICK_R = 56;          // how far the joystick's knob goes (layout pixels)
const MOB_STICK_AREA = 0.42;     // the joystick's side: this much of the screen's width
const MOB_LOOK = 360;            // a swipe across the whole screen: mouse pixels (sensitivity 1, about 180°)

const Mobile = {
  el: null, btnEl: {}, fingers: new Map(), holds: {}, pulses: [], shown: null, editing: false, sel: null, tapT: -1, tapAt: null,

  init() {
    const root = this.el = document.createElement('div');
    root.id = 'touch';
    root.className = 'hidden';
    root.innerHTML = '<div id="t-pad"></div><div id="t-stick"><i></i></div><div id="t-btns">'
      + MOB_BTNS.map(b => `<button class="t-b" data-b="${b.id}" aria-label="${b.n}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${MOB_ICONS[b.i]}</svg></button>`).join('')
      + '</div><div id="t-edit" class="hidden"></div>';
    document.body.appendChild(root);
    for (const b of root.querySelectorAll('.t-b')) this.btnEl[b.dataset.b] = b;
    this.stickEl = root.querySelector('#t-stick'); this.knob = this.stickEl.querySelector('i');
    const pad = root.querySelector('#t-pad'), btns = root.querySelector('#t-btns');
    pad.addEventListener('pointerdown', e => this.down(e, null));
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
      p.equip(+s.dataset.s);
    });
    $('keystrip').addEventListener('pointerdown', e => {
      const s = e.target.closest('[data-hk]'), a = s && BIND_BY[s.dataset.hk];
      if (a && Input.scheme === 'touch') this.pulse(a.g);
    });
    Input.onScheme.push(() => this.apply());
    addEventListener('resize', () => this.place());
    this.apply();
  },

  // ------------------------------------------------------------ the layout
  /** a button's place, size, see-through and hidden: yours (Button Layout), else its own */
  spot(b) {
    const L = Settings.data.touchLayout, o = L && L[b.id], lb = !o && b.lobby && G.state === 'lobby' && !this.editing ? b.lobby : null;
    const x = o ? o.x : lb ? lb[0] : b.x;
    return { x: Settings.data.touchLeft ? 1 - x : x, y: o ? o.y : lb ? lb[1] : b.y, s: o ? o.s : 1, a: o ? o.a : 0.85, h: !!(o && o.h) };
  },
  /** a layout from a save, a set of settings or a code, checked (null: none) */
  cleanLayout(v) {
    if (!v || typeof v !== 'object') return null;
    const o = {};
    let n = 0;
    for (const b of MOB_BTNS) {
      const e = v[b.id];
      if (!e || typeof e !== 'object') continue;
      const x = +e.x, y = +e.y, s = +e.s, a = +e.a;
      if (![x, y, s, a].every(isFinite)) continue;
      o[b.id] = { x: clamp(x, 0, 1), y: clamp(y, 0, 1), s: clamp(s, 0.5, 1.8), a: clamp(a, 0.1, 1), h: !!e.h };
      n++;
    }
    return n ? o : null;
  },
  /** every button where it goes */
  place() {
    for (const b of MOB_BTNS) {
      const el = this.btnEl[b.id], p = this.spot(b), px = Math.round(b.s * p.s);
      el.style.left = (p.x * 100) + '%'; el.style.top = (p.y * 100) + '%';
      el.style.width = el.style.height = px + 'px';
      el.style.setProperty('--a', p.a);
      el.classList.toggle('gone', p.h && !this.editing);
      el.classList.toggle('hid', p.h && this.editing);
    }
    this.stickRest();
  },
  /** a setting changed (UI.applySetting), or the control scheme */
  apply() {
    Settings.data.touchLayout = this.cleanLayout(Settings.data.touchLayout);
    if (Input.scheme !== 'touch' && !this.editing) this.letGo();
    this.place();
    this.shown = null;
  },

  // ------------------------------------------------------------ each frame (main.js, first)
  update(dt) {
    for (let i = this.pulses.length - 1; i >= 0; i--) if (G.frame > this.pulses[i].f) { Input.src(this.pulses[i].code, 'pulse', false); this.pulses.splice(i, 1); }
    if (this.editing) return;
    const p = G.player, st = G.state, def = p && p.weapon;
    const play = Input.scheme === 'touch' && !!p && (st === 'lobby' || st === 'range' || st === 'match') && !G.uiOpen && !Chat.isTyping();
    const fight = play && st !== 'lobby' && p.alive && !p.unarmed;
    if (!play) { if (this.shown !== false) { this.shown = false; this.el.classList.add('hidden'); this.letGo(); } return; }
    if (this.shown !== true || this.placedIn !== st) { this.shown = true; this.placedIn = st; this.el.classList.remove('hidden'); this.place(); }
    const when = {
      fight, move: play && p.alive, gun: fight && !!def.mag,
      aim: fight && (!def.melee && !def.throwable || def.cls === 'knife'),
      pick: play && (st === 'range' || (st === 'match' && typeof Match.canRepick === 'function' && Match.canRepick()))
    };
    for (const b of MOB_BTNS) {
      const on = !!when[b.when], el = this.btnEl[b.id];
      if (el._on !== on) { el._on = on; el.classList.toggle('off', !on); if (!on) this.dropButton(b.id); }
    }
    // the joystick into the move
    const f = this.stickF;
    if (f) {
      const r = MOB_STICK_R * (UI.scale || 1), dx = (f.x - f.x0) / r, dy = (f.y - f.y0) / r, m = Math.hypot(dx, dy), dz = clamp(Settings.data.touchDead, 0, 0.6);
      const k = m <= dz ? 0 : Math.min(1, (m - dz) / (1 - dz)) / m;
      Input.stick.x = dx * k; Input.stick.y = -dy * k;
      const c = Math.min(1, m);
      this.knob.style.translate = `${(m ? dx / m : 0) * c * MOB_STICK_R}px ${(m ? dy / m : 0) * c * MOB_STICK_R}px`;
    } else if (Input.scheme === 'touch') Input.stick.x = Input.stick.y = 0;
  },

  // ------------------------------------------------------------ fingers
  down(e, id) {
    if (e.pointerType === 'mouse' && !this.editing) return;
    e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* (gone) */ }
    const f = { id: e.pointerId, b: id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), moved: false };
    if (this.editing) { this.editDown(f); this.fingers.set(e.pointerId, f); return; }
    if (id) {
      // a button: what it does, held while the finger's down
      const b = MOB_BY_ID[id];
      f.act = b.act === 'crouch' ? this.crouchKey() : b.act;
      if (b.act === 'pick') { this.pulse(G.state === 'range' ? 'Act:weapons' : 'Act:swap'); f.act = null; }
      if (f.act) this.hold(f.act, true);
      this.btnEl[id].classList.add('on');
      Sfx.init && Sfx.init();
    } else {
      const sx = e.clientX / innerWidth, left = Settings.data.touchLeft;
      if (!this.stickF && (left ? sx > 1 - MOB_STICK_AREA : sx < MOB_STICK_AREA)) {
        // the joystick, where the thumb landed (kept a reach in from the edge)
        const r = MOB_STICK_R * (UI.scale || 1);
        f.stick = true;
        f.x0 = clamp(e.clientX, r + 8, innerWidth - r - 8); f.y0 = clamp(e.clientY, r + 8, innerHeight - r - 8);
        this.stickF = f;
        const s = UI.scale || 1;
        this.stickEl.classList.add('on');
        this.stickEl.style.left = (f.x0 / s) + 'px'; this.stickEl.style.top = (f.y0 / s) + 'px';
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
    if (this.editing) { this.editUp(f); return; }
    this.endFinger(f);
    // a quick tap on the empty screen: the first of a double tap
    if (f.look && !f.moved && performance.now() - f.t0 < 250) { this.tapT = performance.now(); this.tapAt = { x: f.x, y: f.y }; }
  },
  endFinger(f) {
    if (f.act) this.hold(f.act, false);
    if (f.b) this.btnEl[f.b].classList.remove('on');
    if (f === this.stickF) { this.stickF = null; this.stickEl.classList.remove('on'); this.knob.style.translate = '0 0'; Input.stick.x = Input.stick.y = 0; this.stickRest(); }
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
  /** crouch, or (running) a slide: Rivals' one button for both */
  crouchKey() { const p = G.player; return p && p.grounded && Math.hypot(p.vel.x, p.vel.z) > RUN_SPEED * 0.7 ? 'ShiftLeft' : 'KeyC'; },
  /** the joystick's spot shown faintly where it usually goes, while no thumb's on it */
  stickRest() {
    if (this.stickF) return;
    const left = Settings.data.touchLeft;
    this.stickEl.style.left = ((left ? 0.87 : 0.13) * 100) + '%'; this.stickEl.style.top = '75%';
  },

  // ------------------------------------------------------------ the editor (Settings, Game, Button Layout)
  edit() {
    this.letGo();
    this.editing = true; this.sel = null;
    this.prevUi = G.uiOpen; G.uiOpen = 'touchedit';
    Input.unlock();
    this.draft = JSON.parse(JSON.stringify(Settings.data.touchLayout || {}));
    this.el.classList.remove('hidden'); this.el.classList.add('editing');
    for (const b of MOB_BTNS) this.btnEl[b.id].classList.remove('off');
    const E = $('t-edit');
    E.classList.remove('hidden');
    E.innerHTML = '<div class="te-bar"><b>Button Layout</b><span>Drag a button to move it. Tap one to change its size, how see-through it is, or hide it.</span>'
      + '<button class="btn sm dark" data-te="reset">RESET</button><button class="btn sm" data-te="done">DONE</button></div><div class="te-panel hidden" id="te-panel"></div>';
    E.onclick = ev => { const t = ev.target.closest('[data-te]'); if (t) this.editAct(t.dataset.te); };
    E.oninput = ev => this.editInput(ev);
    this.place();
  },
  editLayout() { return this.draft; },
  editSpot(b) { const o = this.draft[b.id]; return o || { x: b.x, y: b.y, s: 1, a: 0.85, h: false }; },
  editDown(f) {
    if (!f.b) { this.select(null); return; }
    const b = MOB_BY_ID[f.b], o = this.editSpot(b);
    this.draft[b.id] = Object.assign({}, o);
    f.ox = o.x; f.oy = o.y;
    this.select(b.id);
  },
  editMove(f) {
    if (!f.b) return;
    const o = this.draft[f.b], left = Settings.data.touchLeft;
    const dx = (f.x - f.x0) / innerWidth, dy = (f.y - f.y0) / innerHeight;
    o.x = clamp(f.ox + (left ? -dx : dx), 0.03, 0.97); o.y = clamp(f.oy + dy, 0.05, 0.95);
    this.showDraft();
  },
  editUp() { /* (it stays where it was let go) */ },
  select(id) {
    this.sel = id;
    for (const b of MOB_BTNS) this.btnEl[b.id].classList.toggle('sel', b.id === id);
    const P = $('te-panel');
    if (!id) { P.classList.add('hidden'); return; }
    const b = MOB_BY_ID[id], o = this.editSpot(b);
    P.innerHTML = `<b>${b.n}</b><label>Size <input type="range" class="st-sl" min="50" max="180" step="5" value="${Math.round(o.s * 100)}" data-ti="s"><em>${Math.round(o.s * 100)}%</em></label>`
      + `<label>See-Through <input type="range" class="st-sl" min="0" max="90" step="5" value="${Math.round((1 - o.a) * 100)}" data-ti="a"><em>${Math.round((1 - o.a) * 100)}%</em></label>`
      + `<button class="btn sm ${o.h ? '' : 'dark'}" data-te="hide">${o.h ? 'SHOW IT' : 'HIDE IT'}</button>`;
    P.classList.remove('hidden');
  },
  editInput(ev) {
    const t = ev.target, k = t.dataset.ti;
    if (!k || !this.sel) return;
    const o = this.draft[this.sel] || (this.draft[this.sel] = Object.assign({}, this.editSpot(MOB_BY_ID[this.sel])));
    if (k === 's') o.s = +t.value / 100; else o.a = 1 - +t.value / 100;
    t.nextElementSibling.textContent = t.value + '%';
    this.showDraft();
  },
  editAct(a) {
    if (a === 'done') { this.editClose(true); return; }
    if (a === 'reset') { this.draft = {}; this.select(null); this.showDraft(); Sfx.play('click', 0.5); return; }
    if (a === 'hide' && this.sel) {
      const o = this.draft[this.sel] || (this.draft[this.sel] = Object.assign({}, this.editSpot(MOB_BY_ID[this.sel])));
      o.h = !o.h; this.select(this.sel); this.showDraft();
    }
  },
  /** the layout being made, on the buttons */
  showDraft() {
    const keep = Settings.data.touchLayout;
    Settings.data.touchLayout = this.draft;
    this.place();
    Settings.data.touchLayout = keep;
  },
  editClose(save) {
    if (save) { Settings.data.touchLayout = this.cleanLayout(this.draft); Settings.save(); Sfx.play('pad', 0.5); }
    this.editing = false; this.sel = null;
    for (const b of MOB_BTNS) { this.btnEl[b.id].classList.remove('sel'); this.btnEl[b.id]._on = undefined; }
    this.el.classList.remove('editing');
    $('t-edit').classList.add('hidden'); $('t-edit').innerHTML = '';
    this.fingers.clear();
    G.uiOpen = null;
    this.shown = null;
    this.place();
    UI.toggleMenu(true);                  // (back to the settings it was opened from)
  }
};
