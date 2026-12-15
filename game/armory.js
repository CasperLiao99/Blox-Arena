/* =====================================================================
   armory.js — the Weapons menu (their ask, 2026-12-08: Rivals' layout
   and the animations in their video, in their own UI style). Your weapon
   big and in 3D in the middle over the blurred lobby (drag to turn it),
   the list on the left (filter by slot), its card on the right, a bar at
   the bottom. Wrap opens the wrap picker: the row of wraps (None, Random,
   then yours, then the rest to look at), Inverted, Favorited, a search.
   The animations: it opens and closes through black, and the wrap picker
   moves the camera in while the side panels leave and the row rises (their
   video); a newly picked weapon rises slowly from below into the middle,
   and one you've turned stays so a moment, then slowly turns back (their
   asks, 2026-12-08).
   The same picker does charms and finishers (charms.js): a charm hangs on the weapon on show, and
   the charm picker takes the camera right up to it; the finisher picker swaps the weapon for a stage
   where a dummy goes the finisher's way, again and again (their asks, 2026-12-10).
   Owning and wearing wraps: progress.js; the looks: wraps.js.
   ===================================================================== */
'use strict';

const ARM_FILTERS = [['all', 'All', 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z'], [0, 'Primary', 'M2 8h15l1-1h3v4h-4l-1 1.6h-3.3l-1 1.4H9l-1.7 6H3l1.7-6H2z'],
  [1, 'Secondary', 'M3 7h16v4.2h-6.3l-1.1 2H10l-1.6 6H4.6l1.6-6H3z'], [2, 'Melee', 'M3.5 19.2 14.8 7.9l-.9-2.1 2.5-2.4 4.2 4.2-2.4 2.5-2.1-.9L4.8 20.5z'],
  [3, 'Utility', 'M12 8.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM10.5 3h4v3.6h-4zm4.5 1h3.5v2H15z']];
const ARM_ICONS = {
  back: 'M10 5 3 12l7 7v-4.5h6a3.5 3.5 0 0 1 0 7h-1V24h1a6 6 0 0 0 0-12h-6z',
  none: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.3 5.1A8 8 0 0 1 7.1 18.3zM5.7 16.9A8 8 0 0 1 16.9 5.7z',
  random: 'M3 6h4.5l9 12H21v2h-5.5l-9-12H3zm0 12h4.5l2.4-3.2 1.3 1.7L8.5 20H3zm13.5-12H21v2h-4.5l-2.4 3.2-1.3-1.7z',
  arrow: 'M4 10.5h10.5L10 6l2.1-2.1L20.2 12l-8.1 8.1L10 18l4.5-4.5H4z',
  contracts: 'M6 2h9l5 5v15H6zm8 1.5V8h4.5zM8.5 11v2h9v-2zm0 4v2h9v-2z',
  star: 'M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6-4.9-4.6 6.6-.8z',
  shop: 'M5.5 8h13l1.2 13H4.3zM9 8V6.5a3 3 0 0 1 6 0V8h-2V6.5a1 1 0 0 0-2 0V8z',
  // a charm on its ring and chain; a finisher's burst
  charm: 'M12 1a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 12 1zm0 1.8a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM11.1 7.2h1.8v1.6h-1.8zM12 8.5l1.7 4.65 4.96.19-3.9 3.06 1.35 4.76L12 18.4l-4.11 2.76 1.35-4.76-3.9-3.06 4.96-.19z',
  fin: 'M12 2 13.72 7.84 19.07 4.93 16.16 10.28 22 12 16.16 13.72 19.07 19.07 13.72 16.16 12 22 10.28 16.16 4.93 19.07 7.84 13.72 2 12 7.84 10.28 4.93 4.93 10.28 7.84z'
};
/* the picker's three kinds (their ask, 2026-12-10, Rivals' way: charms on every weapon, finishers on
   every one but the Flashbang): what it's called and what it's for */
const ARM_KINDS = { wrap: { one: 'wrap', many: 'wraps' }, charm: { one: 'charm', many: 'charms' }, fin: { one: 'finisher', many: 'finishers' } };
const armI = (k, cls) => `<svg class="${cls || 'i'}" viewBox="0 0 24 24"><path d="${ARM_ICONS[k] || MB_ICONS[k]}"/></svg>`;
const ARM_EASE_SINE = t => -(Math.cos(Math.PI * t) - 1) / 2;
const ARM_RISE_S = 0.65;        // a newly picked weapon's rise into the middle
const ARM_HOLD_S = 2.5;         // turned by you: stays like that this long...
const ARM_BACK_S = 1.2;         // ...then takes this long to turn back
const armAngle = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));      // (the short way round)
// (the weapon's turn is a quaternion: about the screen's upright and its across, each as far as you like)
const ARM_AX = new THREE.Vector3(1, 0, 0), ARM_AY = new THREE.Vector3(0, 1, 0), ARM_DQ = new THREE.Quaternion(), ARM_QI = new THREE.Quaternion();
/* Turning it (their ask, 2026-12-09: "like when ur in touch screen ... scroll ur finger, finger
   leave screen, scrollbar slowly stop", and the mouse wheel zooms, Rivals' way): it follows the drag,
   and let go while it's moving it keeps turning at that speed and slows to a stop, as a flicked list
   does on a phone (its speed falls by e every ARM_FLING_TAU s). A finger that stopped before letting
   go: it stops there. A press catches it. The wheel (or two fingers) zooms between ARM_ZOOM_MIN and
   ARM_ZOOM_MAX of the usual distance */
const ARM_TURN = 0.012, ARM_TILT = 0.008;          // radians a pixel dragged: round, up and down
const ARM_FLING_TAU = 0.45, ARM_FLING_MAX = 26;    // s; rad/s at most
const ARM_SMOOTH = 0.035;                          // s: what's shown follows the pointer this closely (no stepping)
const ARM_ZOOM_MIN = 0.55, ARM_ZOOM_MAX = 1.35, ARM_ZOOM_EASE = 0.09;
/* the charm picker (their ask, 2026-12-10: "zoom in to the charm instead of whole weapon"): the
   camera goes up to the charm, ARM_CHARM_DIST of its height away (s: how fast) */
const ARM_CHARM_DIST = 6.5, ARM_CHARM_EASE = 0.16;
/* the finisher picker (their ask, 2026-12-10, from their Rivals video; our own floor and dummy): the
   dummy stands ARM_STAGE_STAND s, then goes; it's back when that's all over (at most ARM_STAGE_MAX s).
   The camera ARM_STAGE_DIST away, looking at ARM_STAGE_Y up (the dummy a little above the middle) */
const ARM_STAGE_STAND = 0.9, ARM_STAGE_MAX = 5, ARM_STAGE_DIST = 10.5, ARM_STAGE_Y = 1.35;

const Armory = {
  on: false, mode: 'main', kind: 'wrap', panel: null, sel: null, filter: 'all', pv: undefined, search: '', confirmFn: null, att: null, parts: null,
  // the 3D view
  r: null, scene: null, cam: null, holder: null, inner: null, fists: null, camK: 0, camFrom: 0, camTo: 0, camT: 1,
  rise: 1, drag: null, spin: { x: 0, y: 0 }, q: new THREE.Quaternion(), qv: new THREE.Quaternion(), holdT: 0, back: null, rollQ: [], t: 0,
  view: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, zoom: 1, zoomTo: 1, ptrs: new Map(), pinch: null,
  foc: 0, focAt: null,                     // the charm close-up (0-1) and where
  stage: null, stageOn: false, stageSwap: 0, stageT: 0, stageWait: null, dummy: null, dummyAn: null, dummyK: 1, sfx: null,

  init() {
    const el = this.el = $('armory');
    el.innerHTML = '<canvas class="ar-snap"></canvas><div class="ar-bg"></div><canvas class="ar-cv"></canvas>'
      + `<div class="ar-cubes">${CUBE_ICON}<span></span></div>`
      + '<div class="ar-left"><div class="ar-box ar-me"></div><div class="ar-box ar-list"></div></div>'
      + '<div class="ar-right"></div>'
      + `<div class="ar-bar"><button class="arb leave" data-act="close">${svgI('close')}<span>Leave</span></button>`
      + `<button class="arb wrap" data-act="wraps"><img alt="">${svgI('wrap')}<span>Wrap</span><i class="arn hidden"></i></button>`
      + `<button class="arb charm" data-act="charms"><img alt="">${armI('charm')}<span>Charm</span><i class="arn hidden"></i></button>`
      + `<button class="arb fin" data-act="fins"><img alt="">${armI('fin')}<span>Finisher</span><i class="arn hidden"></i></button>`
      + `<button class="arb shop" data-act="shop">${armI('shop')}<span>Shop</span></button></div>`
      + '<div class="aw-title"></div>'
      + `<div class="aw-low"><div class="aw-opts"><button class="aw-opt" data-act="inv"><span>Inverted</span><i></i></button><button class="aw-opt" data-act="fav"><span>Favorited</span><i></i></button></div>`
      + `<div class="aw-bar"><button class="aw-back" data-act="back">${armI('back')}Back</button><input class="aw-search" maxlength="30" placeholder="Search by name or rarity" autocomplete="off"></div>`
      + '<div class="aw-row"></div></div>'
      + '<div class="mc hidden"><div class="mc-box"><div class="mc-t"></div><div class="mc-s"></div><div class="mc-b"></div></div></div><div class="ar-fade"></div>';
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (b && el.contains(b) && !b.disabled) this.act(b.dataset.act, b.dataset, b);
    });
    const row = el.querySelector('.aw-row');
    row.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    const q = el.querySelector('.aw-search');
    q.addEventListener('input', () => { this.search = q.value.trim().toLowerCase(); this.renderRow(); });
    // (typing here is only for the search: not the chat's keys, not Escape's close)
    q.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') q.blur(); });
    q.addEventListener('keyup', e => e.stopPropagation());
    // drag the weapon round (flicked, it carries on and slows down); the wheel or two fingers zoom
    const cv = el.querySelector('.ar-cv');
    const pinchD = () => { const [a, b] = [...this.ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    cv.addEventListener('pointerdown', e => {
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* (already gone) */ }
      if (this.ptrs.size === 2) { this.pinch = { d: pinchD(), z: this.zoomTo }; this.drag = null; cv.classList.remove('drag'); return; }
      if (this.ptrs.size > 2 || this.pinch) return;
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, s: [{ t: performance.now(), x: e.clientX, y: e.clientY }] };
      this.vel.x = this.vel.y = 0;                 // (still turning: it stops under your finger)
      this.back = null;
      cv.classList.add('drag');
    });
    cv.addEventListener('pointermove', e => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (this.pinch) { if (this.ptrs.size >= 2) this.zoomTo = clamp(this.pinch.z * this.pinch.d / pinchD(), ARM_ZOOM_MIN, ARM_ZOOM_MAX); return; }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y, now = performance.now();
      d.x = e.clientX; d.y = e.clientY;
      this.turn(dx, dy);
      // (where it was over the last tenth of a second: how fast it's going when you let go)
      d.s.push({ t: now, x: e.clientX, y: e.clientY });
      while (d.s.length > 2 && now - d.s[0].t > 100) d.s.shift();
    });
    const up = e => {
      this.ptrs.delete(e.pointerId);
      if (this.pinch) { if (this.ptrs.size < 2) this.pinch = null; return; }      // (no turning till every finger is up)
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      // the fling: its speed over the last 0.1 s (it had stopped before you let go: none)
      const now = performance.now(), s = d.s.filter(q => now - q.t <= 100), a = s[0], b = s[s.length - 1];
      if (e.type === 'pointerup' && s.length >= 2 && now - b.t < 60) {
        const sec = Math.max(0.016, (b.t - a.t) / 1000);
        const most = ARM_FLING_MAX / ARM_TURN;                     // (pixels a second)
        this.vel.y = clamp((b.x - a.x) / sec, -most, most);
        this.vel.x = clamp((b.y - a.y) / sec, -most, most);
      }
      this.drag = null; this.holdT = ARM_HOLD_S;
      cv.classList.remove('drag');
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;      // (lines, pages: in pixels)
      this.zoomTo = clamp(this.zoomTo * Math.exp(clamp(dy, -300, 300) * 0.0012), ARM_ZOOM_MIN, ARM_ZOOM_MAX);
    }, { passive: false });
    addEventListener('keydown', e => {
      if (!this.on || e.code !== 'Escape' || Chat.isTyping()) return;
      if (!this.el.querySelector('.mc').classList.contains('hidden')) this.confirmClose();
      else if (this.mode === 'wraps') this.setMode('main');
      else this.close();
    });
    addEventListener('resize', () => { if (this.on) this.resize(); });
  },

  // ------------------------------------------------------------ open / close (through black)
  open(id) {
    if (this.on || G.state !== 'lobby' || G.uiOpen || Menus.onPad()) return;
    if (!this.el) this.init();
    this.on = true;
    G.uiOpen = 'armory';
    Input.unlock();
    this.sel = WEAPON_DEFS[id] ? id : WEAPON_DEFS[this.sel] ? this.sel : Settings.data.loadout[0];
    this.mode = 'main'; this.pv = undefined; this.search = ''; this.el.querySelector('.aw-search').value = '';
    Sfx.play('click', 0.7);
    const el = this.el, fade = el.querySelector('.ar-fade');
    clearTimeout(this._t);
    el.classList.remove('hidden', 'wraps');
    fade.classList.add('on');
    this.snapped = false;
    this._t = setTimeout(() => {
      if (!this.on) return;
      this.snap();
      this.ensureGL();
      this.resize();
      this.camK = this.camFrom = this.camTo = 0; this.camT = 1;
      this.zoom = this.zoomTo = 1; this.ptrs.clear(); this.pinch = null; this.drag = null; this.foc = 0;
      this.show(this.sel, true);
      this.render(true);
      fade.classList.remove('on');
    }, 130);
  },
  /** the lobby behind it, blurred, as a still picture (their bug, 2026-12-14, "fix the flickering": the
      live blur of the world behind it, CSS backdrop-filter over the world's canvas, blinked black or to
      another blur for a frame as a weapon was picked, on their GPU). Taken as it opens; the world isn't
      drawn again till it closes (hidesWorld: nothing of it shows) */
  snap() {
    const src = World.renderer.domElement, cv = this.el.querySelector('.ar-snap');
    World.render(!!World.lastVM);                 // (drawn now: a WebGL canvas can only be copied as it's drawn)
    const w = Math.max(16, Math.round(src.width / 4)), h = Math.max(16, Math.round(src.height / 4));
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), b = 10 * UI.scale * w / Math.max(1, innerWidth), m = Math.ceil(b * 2);
    g.filter = 'blur(' + b.toFixed(2) + 'px)';     // (the 10 layout px the old live blur had)
    g.drawImage(src, -m, -m, w + 2 * m, h + 2 * m);  // (a little past the edges, so they don't blur into nothing)
    g.filter = 'none';
    this.snapped = true;
  },
  /** open, with its still picture of the lobby over the world (main.js skips drawing it) */
  hidesWorld() { return this.on && this.snapped; },
  close(quick) {
    if (!this.on) return;
    this.on = false;
    this.confirmClose(true);
    if (G.uiOpen === 'armory') G.uiOpen = null;
    if (this.stageOn) this.setStage(false);
    this.stageSwap = 0;
    const el = this.el, fade = el.querySelector('.ar-fade');
    clearTimeout(this._t);
    if (quick) { el.classList.add('hidden'); fade.classList.remove('on'); return; }
    Sfx.play('click', 0.5);
    fade.classList.add('on');
    this._t = setTimeout(() => { el.classList.add('hidden'); fade.classList.remove('on'); }, 130);
  },

  // ------------------------------------------------------------ the 3D weapon
  ensureGL() {
    if (this.r) return;
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.el.querySelector('.ar-cv'), alpha: true, antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.setClearColor(0x000000, 0);
    const s = this.scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0x7a8294, 1.05); s.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(2, 3, 4); s.add(key);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.85); rim.position.set(-3, 2.5, -3); s.add(rim);
    const low = new THREE.DirectionalLight(0xffffff, 0.3); low.position.set(0, -2, 3); s.add(low);
    this.lights = { hemi, key, rim, low };
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    this.holder = new THREE.Group();
    s.add(this.holder);
  },
  resize() {
    if (!this.r) return;
    const w = innerWidth, h = innerHeight;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  },
  /** put a weapon on show (not quick: it rises into the middle from below) */
  show(id, quick) {
    const def = WEAPON_DEFS[id];
    if (this.inner) { this.holder.remove(this.inner); this.inner = null; }
    if (this.bowAtt) { Bow.release(this.bowAtt); this.bowAtt = null; }
    const pivot = new THREE.Group(), inner = new THREE.Group(), nade = def.cls === 'grenade';
    let fit = null;
    this.parts = null; this.fists = null;
    if (def.model) {
      const parts = this.parts = Assets.weaponParts(def.model);
      crossPair(def, parts);                         // (the Daggers: the pair, crossed)
      // (the Bow drawn, the arrow on the string: their picture, 2026-12-14: "the bow's pose should already be draw")
      if (def.cls === 'bow') this.bowAtt = Bow.drawn(parts);
      for (const k in parts) inner.add(parts[k]);
      // like the hotbar's picture (left side to you, muzzle up to the left), a little flatter
      const tilt = def.cls === 'knife' ? 0.62 : def.cls === 'daggers' ? Math.PI / 2 : def.slot === 0 ? 0.42 : 0.24;     // (the Daggers' pair: points up)
      inner.rotation.set(nade ? 0.25 : 0.12, nade ? 0.55 : Math.PI / 2 - 0.42, nade ? -0.12 : -tilt, 'XZY');
    } else { fit = UI.addFists(inner); this.fists = fit.rig; }
    pivot.add(inner);
    pivot.updateMatrixWorld(true);
    const box = fit ? fit() : new THREE.Box3().setFromObject(inner), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    inner.position.sub(ctr);
    if (fit) inner.position.y -= size.y * 0.26;          // (the Fists: the hands in the middle, the arms going down)
    pivot.scale.setScalar((nade ? 0.62 : def.model ? 1 : 0.42) / Math.max(size.x, size.y, 1e-3));
    this.inner = pivot;
    this.holder.add(pivot);
    this.att = { id, parts: this.parts || {}, rig: this.fists };       // (for its charm: Charms.put)
    this.dress();
    this.rise = quick ? 1 : 0;
    this.spin.x = this.spin.y = this.view.x = this.view.y = this.vel.x = this.vel.y = 0; this.q.identity(); this.qv.identity(); this.back = null; this.holdT = 0;
  },
  /** the wrap on the weapon on show: the one you're looking at in the picker, else yours */
  dress() {
    if (!this.inner) return;
    const own = Progress.owns(this.sel), pv = k => this.mode === 'wraps' && this.kind === k ? this.pv : undefined;
    let spec = own ? Progress.wearOf(this.sel) : null;
    const pw = pv('wrap');
    if (pw !== undefined) spec = pw === '' ? null : pw === '*' ? Progress.wearOf(this.sel) : Wraps.spec(WRAP_BY_ID[pw].look, Progress.isInv(this.sel));
    Wraps.apply(WEAPON_DEFS[this.sel].model ? { id: this.sel, objects: this.inner.children[0].children } : { id: this.sel, objects: [], rig: this.fists }, spec);
    // its charm: yours, or the one you're looking at in the picker
    let look = own ? Progress.charmFor(G.player, this.sel) : null;
    const pc = pv('charm');
    if (pc !== undefined) look = pc ? CHARM_BY_ID[pc].look : null;
    if (this.att) Charms.put(this.att, look);
    if (this.stageOn && this.kind === 'fin') this.stageReset(0.45);       // (another finisher picked: the dummy's back to show it)
  },
  /** every frame while it's open: the weapon's moves and the camera */
  update(dt) {
    if (!this.on || !this.r || !this.inner) return;
    this.t += dt;
    // (the camera: further back with the panels, closer for the wrap picker)
    if (this.camT < 1) { this.camT = Math.min(1, this.camT + dt / 0.32); this.camK = this.camFrom + (this.camTo - this.camFrom) * ARM_EASE_SINE(this.camT); }
    // (the wheel's zoom, eased)
    this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt / ARM_ZOOM_EASE));
    // the finisher picker's stage: on and off through black
    const stage = this.mode === 'wraps' && this.kind === 'fin';
    if (stage !== this.stageOn && !this.stageSwap) { this.stageSwap = 0.13; this.el.querySelector('.ar-fade').classList.add('on'); }
    if (this.stageSwap && (this.stageSwap -= dt) <= 0) { this.stageSwap = 0; this.setStage(stage); this.el.querySelector('.ar-fade').classList.remove('on'); }
    // a newly picked weapon rises from below the screen into the middle, slowing as it arrives
    if (this.rise < 1) this.rise = Math.min(1, this.rise + dt / ARM_RISE_S);
    const f = Math.pow(1 - this.rise, 3);
    // flicked: it carries on at the speed you let go at and slows to a stop (the distance it goes in
    // this frame is exactly what that slowing speed covers, so a slow frame doesn't change it)
    const vel = this.vel;
    if (!this.drag && (vel.x || vel.y)) {
      const kk = Math.exp(-dt / ARM_FLING_TAU), go = ARM_FLING_TAU * (1 - kk);
      this.turn(vel.y * go, vel.x * go);
      vel.x *= kk; vel.y *= kk;
      if (Math.abs(vel.x) < 0.06 / ARM_TURN && Math.abs(vel.y) < 0.06 / ARM_TURN) vel.x = vel.y = 0;
      this.holdT = ARM_HOLD_S;                                   // (the moment to look at it starts when it's still)
    }
    // turned by you and let go: it stays like that a moment, then slowly turns back the short way
    if (!this.drag && !vel.x && !vel.y && (this.spin.x || this.spin.y || Math.abs(this.q.w) < 1 - 1e-9) && (this.holdT -= dt) <= 0) {
      if (!this.back) {
        const y = armAngle(this.spin.y);
        this.view.y += y - this.spin.y;                          // (whole turns off both: nothing moves)
        this.back = { x: this.spin.x, y, q: this.q.clone(), t: 0 };
      }
      this.back.t = Math.min(1, this.back.t + dt / ARM_BACK_S);
      const e = ARM_EASE_SINE(this.back.t), k = 1 - e;
      this.spin.x = this.back.x * k; this.spin.y = this.back.y * k;
      this.q.copy(this.back.q).slerp(ARM_QI, e);                 // (a slerp goes the short way round by itself)
      if (this.back.t >= 1) { this.spin.x = this.spin.y = 0; this.q.identity(); this.back = null; }
    }
    // what's shown follows a hair behind (the pointer's steps don't show)
    const sm = 1 - Math.exp(-dt / ARM_SMOOTH);
    this.view.x += (this.spin.x - this.view.x) * sm; this.view.y += (this.spin.y - this.view.y) * sm;
    this.qv.slerp(this.q, sm);
    const h = this.holder;
    h.position.set(0, -1.05 * f + Math.sin(this.t * 0.9) * 0.012, 0);
    h.quaternion.setFromAxisAngle(ARM_AY, Math.sin(this.t * 0.5) * 0.05).multiply(this.qv);     // (a slow sway, round the upright)
    if (this.stageOn) this.stageStep(dt);
    this.aim(dt);
    this.r.render(this.scene, this.cam);
    // (Inverted's tile pictures not made yet: two a frame)
    if (this.rollQ.length) {
      const inv = Progress.isInv(this.sel);
      for (let i = 0; i < 2 && this.rollQ.length; i++) {
        const id = this.rollQ.shift(), img = this.el.querySelector(`.awt[data-id="${id}"] img`);
        if (img && inv) img.src = Wraps.roll(WRAP_BY_ID[id], true);
      }
    }
  },
  /** the camera: the weapon a little above the middle (the bar, then the picker's row, take the
      bottom); in the charm picker right up to the charm; on the finisher stage, round the dummy as
      you drag (the stage itself never turns: the effects are where the dummy's joints are) */
  aim(dt) {
    const cam = this.cam;
    if (this.stageOn) {
      const yaw = -this.view.y, pitch = clamp(0.12 + this.view.x * 0.8, -0.1, 0.9), D = ARM_STAGE_DIST * this.zoom;
      cam.position.set(D * Math.sin(yaw) * Math.cos(pitch), ARM_STAGE_Y + D * Math.sin(pitch), D * Math.cos(yaw) * Math.cos(pitch));
      cam.lookAt(0, ARM_STAGE_Y, 0);
      return;
    }
    let dist = (2.2 - 0.62 * this.camK) * this.zoom, x = 0, y = -0.065, z = 0;
    const cv = this.mode === 'wraps' && this.kind === 'charm' ? this.charmView() : null;
    if (cv) { if (!this.focAt) this.focAt = { p: new THREE.Vector3(), h: 0 }; this.focAt.p.copy(cv.p); this.focAt.h = cv.h; }
    this.foc += ((cv ? 1 : 0) - this.foc) * (1 - Math.exp(-dt / ARM_CHARM_EASE));
    if (this.foc > 0.001 && this.focAt) {
      // (the charm a little above the middle too: the row's below)
      const e = ARM_EASE_SINE(Math.min(1, this.foc)), at = this.focAt, near = at.h * ARM_CHARM_DIST * this.zoom;
      x += (at.p.x - x) * e; y += (at.p.y - near * 0.04 - y) * e; z += (at.p.z - z) * e;
      dist += (near - dist) * e;
    }
    cam.position.set(x, y, z + dist);
    cam.lookAt(x, y, z);
  },
  /** where the charm is (or would hang) on the weapon on show: { p: its middle, h: its height } */
  /** dragged (or flicked) dx, dy pixels: the weapon turns about the screen's upright and its across, as far
      as you like either way (their ask, 2026-12-10: over and over, no top or bottom to it); the finisher
      stage's camera goes round, and tips only so far */
  turn(dx, dy) {
    this.spin.y += dx * ARM_TURN;
    this.spin.x = clamp(this.spin.x + dy * ARM_TILT, -0.8, 0.8);
    ARM_DQ.setFromAxisAngle(ARM_AY, dx * ARM_TURN); this.q.premultiply(ARM_DQ);
    ARM_DQ.setFromAxisAngle(ARM_AX, dy * ARM_TURN); this.q.premultiply(ARM_DQ);
    this.q.normalize();
  },
  charmView() {
    const v = this._cv || (this._cv = new THREE.Vector3()), s = this._cs || (this._cs = new THREE.Vector3()), c = this.att && this.att.charm;
    let h;
    if (c) { c.root.getWorldPosition(v); h = c.hang.getWorldScale(s).x; }
    else {
      const sp = Charms.spot(this.att);
      if (!sp) return null;
      sp.host.updateWorldMatrix(true, false);
      sp.host.localToWorld(v.copy(sp.p)); h = sp.s * sp.host.getWorldScale(s).x;
    }
    v.y -= h * 0.5;               // (it hangs from there)
    return { p: v, h };
  },

  // ------------------------------------------------------------ the finisher stage
  /** the stage on (the weapon off), or off */
  setStage(on) {
    this.stageOn = on;
    this.spin.x = this.spin.y = this.view.x = this.view.y = this.vel.x = this.vel.y = 0; this.q.identity(); this.qv.identity(); this.back = null; this.zoom = this.zoomTo = 1;
    // (the stage in the world's light (world.js), so the dummy and the finishers look as they do in a match)
    const L = this.lights, w = on ? [0.5, 2.2, 0.12, 0, 0.68] : [1.05, 1.15, 0.85, 0.3, 1.0];
    L.hemi.intensity = w[0]; L.key.intensity = w[1]; L.rim.intensity = w[2]; L.low.intensity = w[3]; this.r.toneMappingExposure = w[4];
    L.hemi.color.set(on ? 0xd6e6ff : 0xffffff); L.hemi.groundColor.set(on ? 0x8a8478 : 0x7a8294); L.key.color.set(on ? 0xfff0d8 : 0xffffff);
    if (on) {
      this.ensureStage();
      this.stage.visible = true; this.holder.visible = false;
      this.sfx.cam = this.cam; Sfx.ear = this.cam;           // (its sounds, and what faces you, from this camera)
      this.stageReset(0.5);
    } else {
      if (this.stage) { this.sfx.clearAll(); this.stage.visible = false; }
      this.holder.visible = true;
      if (Sfx.ear === this.cam) Sfx.ear = null;
    }
  },
  ensureStage() {
    if (this.stage) return;
    const st = this.stage = new THREE.Group();
    // the floor (ours: a dark round fading out at its edge, rings of our cyan, a soft shadow in the middle)
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const x = cv.getContext('2d'), fill = g => { x.fillStyle = g; x.fillRect(0, 0, 512, 512); };
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, 'rgba(52,58,74,0.96)'); g.addColorStop(0.7, 'rgba(38,43,56,0.9)'); g.addColorStop(1, 'rgba(38,43,56,0)');
    fill(g);
    x.lineWidth = 5;
    for (const [r, a] of [[78, 0.6], [150, 0.34], [218, 0.16]]) { x.strokeStyle = `rgba(79,230,255,${a})`; x.beginPath(); x.arc(256, 256, r, 0, Math.PI * 2); x.stroke(); }
    const sh = x.createRadialGradient(256, 256, 0, 256, 256, 58);
    sh.addColorStop(0, 'rgba(0,0,0,0.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    fill(sh);
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(5.5, 72), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.renderOrder = -1;
    st.add(floor);
    // the dummy (the shooting range's targets' colours, range.js), standing as everyone does, turned a
    // little toward you
    const rig = this.dummy = Assets.makeRig('r15', { skin: '#e8e2d6', shirt: '#d65a4a', pants: '#5b6270' });
    rig.root.rotation.y = Math.PI - 0.35;
    this.dummyAn = new Animator(rig);
    this.dummyAn.play('base', 'idle', { fade: 0 });
    st.add(rig.root);
    // its own effects (effects.js FX's, in this scene; the world's carry on in the world)
    const fx = this.sfx = Object.create(FX);
    Object.assign(fx, { tracers: [], rings: [], booms: [], gibs: [], nades: [], rags: [], props: [], laters: [], glints: new Map(), blinds: new Map(), cam: this.cam, solid: false, updateGlints() {}, updateBlinds() {} });
    fx.init();
    st.add(fx.group);
    st.visible = false;
    this.scene.add(st);
  },
  /** every frame on the stage: the dummy stands there a moment (popping in), then goes the
      finisher's way; it's back once that's all over */
  stageStep(dt) {
    const fx = this.sfx, rig = this.dummy;
    fx.update(dt);
    if (rig.root.visible) { this.dummyAn.update(dt); this.dummyAn.apply(); }
    if (this.stageWait === null) {
      this.dummyK = Math.min(1, this.dummyK + dt / 0.22);
      rig.root.scale.setScalar(0.6 + 0.4 * (1 - Math.pow(1 - this.dummyK, 3)));
      if ((this.stageT -= dt) <= 0) this.stageGo();
    } else {
      this.stageWait += dt;
      const busy = fx.gibs.length || fx.rags.length || fx.props.length || fx.laters.length || fx.P.list.length;
      if ((!busy && this.stageWait > 0.8) || this.stageWait > ARM_STAGE_MAX) this.stageReset(ARM_STAGE_STAND);
    }
  },
  /** the dummy goes: the finisher you're looking at (None: the usual red), pushed away from you */
  stageGo() {
    const it = FIN_BY_ID[this.current()], rig = this.dummy, a = this.view.y;
    rig.root.scale.setScalar(1);
    rig.root.updateMatrixWorld(true);
    this.sfx.gib({ rig, pos: new THREE.Vector3(), height: STAND_HEIGHT }, new THREE.Vector3(Math.sin(a) * 6, 0, -Math.cos(a) * 6), 0.6, it ? it.look : null);
    rig.root.visible = false;
    this.stageWait = 0;
  },
  /** the dummy back, popping in; it goes again t s later */
  stageReset(t) {
    if (!this.dummy) return;
    const fx = this.sfx;
    fx.clearAll();
    for (const o of fx.rings.concat(fx.booms)) { o.life = 0; o.mesh.visible = false; }      // (the last one's rings and blasts too)
    const rig = this.dummy;
    rig.root.visible = true; rig.root.scale.setScalar(0.6);
    this.dummyK = 0; this.stageT = t; this.stageWait = null;
  },

  // ------------------------------------------------------------ the panels
  render(fresh) {
    if (!this.on) return;
    const d = Settings.data, sel = this.sel, def = WEAPON_DEFS[sel], own = Progress.owns(sel);
    this.el.classList.toggle('fresh', !!fresh);
    this.el.querySelector('.ar-cubes span').textContent = Progress.cubes().toLocaleString();
    // left: you, the slot filter, the list
    const name = Account.user ? Account.shownName() : G.player.name;
    this.el.querySelector('.ar-me').innerHTML = `<div class="am-who"><span class="am-n">${Progress.badgeHtml(Progress.level().lv, d.streak | 0, `<b>${escapeHtml(name)}</b>`)}</span>`
      + `<span class="am-c">${d.owned.length} / ${Object.keys(WEAPON_DEFS).length} weapons</span></div>`
      // (new wraps, charms, finishers: all of them seen at once, as Rivals' Dismiss)
      + ((nn => nn ? `<button class="am-dis" data-act="dismiss">Dismiss <b>${nn}</b> Notification${nn === 1 ? '' : 's'}</button>` : '')(Progress.newCount()))
      + `<div class="am-f">${ARM_FILTERS.map(([k, n, p]) => `<button class="amf${String(k) === String(this.filter) ? ' on' : ''}" data-act="filter" data-k="${k}" title="${n}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`).join('')}</div>`;
    const slots = this.filter === 'all' ? [0, 1, 2, 3] : [+this.filter];
    let i = 0;
    this.el.querySelector('.ar-list').innerHTML = slots.map(s => `<div class="al-h">${SLOT_NAMES[s]}</div>` + WEAPONS_BY_SLOT[s].map(w => {
      const o = Progress.owns(w.id), on = w.id === sel;
      const claim = Progress.conState(w.id, 'e').ready || Progress.conState(w.id, 't').ready;
      return `<button class="alw pop${on ? ' on' : ''}${o ? '' : ' locked'}" data-act="pick" data-id="${w.id}" style="--i:${i++}"><img src="${Progress.wrapIcon(w.id, o ? Progress.wearOf(w.id) : null)}" alt=""><span class="aln">${w.name}</span>${(n => n ? `<i class="alb">${n > 9 ? '9+' : n}</i>` : '')(Progress.newCount(w.id))}${claim ? '<i class="ald"></i>' : ''}`
        + (o ? '' : `<span class="alp">${svgI('lock', 'lk')}${Progress.price(w.id)}</span>`) + '</button>';
    }).join('')).join('');
    // right: its card, what it does, what you've done with it, contracts, wraps; unlock. (No Equip:
    // every match starts with picking your four, so a weapon is never 'equipped' here)
    const ws = (d.wstats || {})[sel] || {}, dmg = def.damage * (def.pellets || 1), rate = def.cooldown ? 1 / def.cooldown : 0;
    const stat = (n, v, max, txt) => `<div class="st"><span>${n}</span><span class="st-b"><i style="width:${clamp(v / max, 0.04, 1) * 100}%"></i></span><b>${txt}</b></div>`;
    const mine = Wraps.forWeapon(sel).filter(w => d.wraps.includes(w.id)).length, all = Wraps.forWeapon(sel).length;
    const wrapNow = d.wrapOn[sel] === '*' ? 'Random' : d.wrapOn[sel] ? WRAP_BY_ID[d.wrapOn[sel]].name : 'None';
    const right = this.el.querySelector('.ar-right');
    right.classList.toggle('con', this.panel === 'contracts');
    if (this.panel === 'contracts') this.renderContracts(right, fresh);
    else right.innerHTML =
      `<div class="ar-box ai pop" style="--i:0"><div class="ai-n">${def.name}</div><div class="ai-s">• ${SLOT_NAMES[def.slot]}${own ? '' : ' · locked'}<br>• ${escapeHtml(def.blurb || '')}</div></div>`
      + `<div class="ar-box ac pop" style="--i:1"><div class="ac-h">Overview</div>${def.throwable ? stat('Damage', def.damage || 0, 150, def.damage ? String(def.damage) : '—') + stat('Radius', def.radius, 30, def.radius + ' m')
        : stat('Damage', dmg, 150, def.pellets ? def.pellets + ' × ' + def.damage : String(dmg)) + stat('Fire rate', rate, 15, rate.toFixed(1) + '/s')
          + (def.mag ? stat('Magazine', def.mag, 30, String(def.mag)) : stat('Reach', def.range, 4, def.range + ' m'))}${stat('Move speed', def.speedMul, 1.15, Math.round(def.speedMul * 100) + '%')}</div>`
      + `<div class="ar-box ac pop" style="--i:2"><div class="ac-h">Statistics</div><div class="am-st"><span>${Progress.conName(sel, 'e')}<b>${(ws.k || 0).toLocaleString()}</b></span><span>Playtime<b>${Progress.conFmt('t', Math.floor((ws.lt || 0) / 60))}</b></span></div></div>`
      + `<div class="ar-box ar-rows pop" style="--i:3"><div class="arr">${armI('contracts')}<div><b>Contracts</b><span>${Progress.conState(sel, 'e').ready || Progress.conState(sel, 't').ready ? '<em>A reward to claim!</em>' : 'Earn free rewards'}</span></div><button class="arg" data-act="contracts">${armI('arrow')}</button></div>`
      + `<div class="arr">${svgI('wrap')}<div><b>Wrap: ${escapeHtml(wrapNow)}</b><span>${mine} of ${all} yours</span></div><button class="arg" data-act="wraps">${armI('arrow')}</button></div>`
      + this.kindRow('charm') + (FIN_WEAPONS.includes(sel) ? this.kindRow('fin') : '') + '</div>'
      + (own ? '' : `<div class="ar-act pop" style="--i:4"><button class="btn big" data-act="unlock">Unlock ${CUBE_ICON}<b>${Progress.price(sel)}</b></button></div>`);
    // the bar: the Wrap button shows the wrap on it, Charm and Finisher theirs (none for the Flashbang)
    const wb = this.el.querySelector('.arb.wrap'), img = wb.querySelector('img'), p = Wraps.parse(Progress.wearOf(sel));
    wb.classList.toggle('has', !!p && own);
    if (p && own) img.src = Wraps.roll(p.w, p.inv);
    const cb = this.el.querySelector('.arb.charm'), ch = own && CHARM_BY_ID[d.charmOn[sel]];
    cb.classList.toggle('has', !!ch);
    if (ch) cb.querySelector('img').src = Charms.icon(ch.look);
    const fb = this.el.querySelector('.arb.fin'), fn = own && FIN_BY_ID[d.finOn[sel]], noFin = !FIN_WEAPONS.includes(sel);
    fb.classList.toggle('hidden', noFin);              // (their ask, 2026-12-10: none for the Flashbang: no button, not a grey one)
    fb.classList.toggle('has', !!fn && !noFin);
    if (fn) fb.querySelector('img').src = Charms.finSrc(fn.look);
    // (their red counts: what's new of each kind for this weapon)
    for (const [cls, cat] of [['wrap', 'wrap'], ['charm', 'charm'], ['fin', 'fin']]) {
      const b = this.el.querySelector('.arb.' + cls + ' .arn'), n = Progress.newCount(sel, cat);
      b.classList.toggle('hidden', !n); b.textContent = n > 9 ? '9+' : String(n);
    }
    if (this.mode === 'wraps') this.renderWraps();
  },

  /** the right panel's Charm or Finisher row: what's on it, how many are yours */
  kindRow(kind) {
    const d = Settings.data, sel = this.sel, BY = kind === 'charm' ? CHARM_BY_ID : FIN_BY_ID, on = (kind === 'charm' ? d.charmOn : d.finOn)[sel];
    const list = (kind === 'charm' ? CHARMS : FINS).filter(x => x.w === sel), mine = list.filter(x => Progress.hasItem(kind, x.id)).length;
    const name = on && BY[on] ? BY[on].name : 'None', K = ARM_KINDS[kind];
    return `<div class="arr">${armI(kind)}<div><b>${K.one[0].toUpperCase() + K.one.slice(1)}: ${escapeHtml(name)}</b><span>${mine} of ${list.length} yours</span></div><button class="arg" data-act="${K.many === 'charms' ? 'charms' : 'fins'}">${armI('arrow')}</button></div>`;
  },
  /** open the picker for wraps, charms or finishers */
  openPicker(kind) {
    if (kind === 'fin' && !FIN_WEAPONS.includes(this.sel)) return;
    this.kind = kind;
    // (the new ones: NEW on their tiles while this picker is open, and seen now: their counts go)
    this.newSet = new Set(Progress.newItems(this.sel, kind).map(x => x.id));
    Progress.seenNew(this.sel, kind);
    for (const k in ARM_KINDS) this.el.classList.toggle('k-' + k, k === kind);
    this.search = ''; this.el.querySelector('.aw-search').value = '';
    if (this.mode === 'wraps') { this.pv = undefined; this.dress(); this.renderWraps(true); Sfx.play('click', 0.6); }
    else this.setMode('wraps');
  },
  /** the right panel again, its cards popping in (the rest stays put) */
  popRight() {
    const right = this.el.querySelector('.ar-right');
    clearTimeout(this.popT);
    right.classList.add('fresh');
    this.render();
    this.popT = setTimeout(() => right.classList.remove('fresh'), 450);
  },
  /** the weapon's contracts (their ask: each weapon its own, as Rivals'): its two ladders, each
      step's goal and reward; the next one claimable once reached (and the weapon's yours) */
  renderContracts(right, fresh) {
    const id = this.sel, def = WEAPON_DEFS[id], own = Progress.owns(id);
    const ladder = (tr, k) => {
      const st = Progress.conState(id, tr);
      const rows = CON_TRACKS[tr].steps.map((x, i) => {
        const got = i < st.i, here = i === st.i, r = x[1];
        const end = got ? `<span class="acs-ok">${svgI('check')}</span>` : here && st.ready ? `<button class="btn sm" data-act="claim-con" data-tr="${tr}">Claim</button>`
          : here && st.reached ? `<span class="acs-lk" title="Unlock the weapon to claim it">${svgI('lock', 'lk')}</span>` : '';
        return `<div class="acs${got ? ' got' : here ? ' now' : ''}"><span class="acs-g">${Progress.conFmt(tr, Progress.conGoal(id, tr, i))}</span><span class="acs-r">${Progress.conIcon(id, r)}<span>${Progress.conRewardText(id, r)}</span></span>${end}</div>`;
      }).join('');
      return `<div class="ar-box acon pop" style="--i:${k}"><div class="ac-h">${Progress.conName(id, tr)}<span>${st.done ? 'All done!' : Progress.conFmt(tr, Math.min(st.n, st.goal)) + ' / ' + Progress.conFmt(tr, st.goal)}</span></div>`
        + (st.done ? '' : `<div class="cr-bar"><i style="width:${Math.min(100, st.n / st.goal * 100)}%"></i></div>`) + `<div class="acs-l">${rows}</div></div>`;
    };
    right.innerHTML = `<div class="ar-box ai pop" style="--i:0"><div class="ai-top"><button class="arg back" data-act="con-back" title="Back">${armI('back')}</button>`
      + `<div><div class="ai-n">Contracts</div><div class="ai-s">${def.name}${own ? '' : ' · unlock it to claim the rewards'}</div></div></div></div>` + ladder('e', 1) + ladder('t', 2);
    // (each list starts at its next step)
    for (const l of right.querySelectorAll('.acs-l')) { const now = l.querySelector('.acs.now'); if (now) l.scrollTop = Math.max(0, now.offsetTop - l.offsetTop - 34); }
  },

  // ------------------------------------------------------------ the wrap picker
  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    this.el.classList.toggle('wraps', m === 'wraps');
    this.camFrom = this.camK; this.camTo = m === 'wraps' ? 1 : 0; this.camT = 0;
    if (m === 'wraps') { this.pv = undefined; this.renderWraps(true); const row = this.el.querySelector('.aw-row'); row.scrollLeft = 0; }
    else { this.pv = undefined; this.dress(); this.render(); }
    Sfx.play('click', 0.6);
  },
  /** the tiles, in order: None, Random, yours (favourites first), then the rest by rarity */
  tiles() {
    const kind = this.kind, q = this.search, wrap = kind === 'wrap';
    const list = wrap ? Wraps.forWeapon(this.sel) : (kind === 'charm' ? CHARMS : FINS).filter(x => x.w === this.sel), has = x => Progress.hasItem(kind, x.id);
    const nw = this.newSet || new Set();
    const mine = list.filter(has).sort((a, b) => (nw.has(b.id) - nw.has(a.id)) || (wrap ? Progress.isFav(b.id) - Progress.isFav(a.id) : 0) || b.r - a.r || a.name.localeCompare(b.name));
    const rest = list.filter(x => !has(x)).sort((a, b) => a.r - b.r || a.name.localeCompare(b.name));
    const hit = w => !q || w.name.toLowerCase().includes(q) || RARITIES[w.r].name.toLowerCase().includes(q);
    return (wrap ? [{ id: '' }, { id: '*' }] : [{ id: '' }]).filter(t => !q || (t.id ? 'random' : 'none').includes(q)).concat(mine.filter(hit), rest.filter(hit));
  },
  /** what's on the weapon now, of the picker's kind ('' none) */
  onNow() { const d = Settings.data; return ((this.kind === 'wrap' ? d.wrapOn : this.kind === 'charm' ? d.charmOn : d.finOn)[this.sel]) || ''; },
  renderWraps(fresh) {
    this.renderRow(fresh);
    this.renderTitle();
  },
  /** what's being looked at: a click shows it on the weapon; yours go on at once */
  current() { return this.pv !== undefined ? this.pv : this.onNow(); },
  renderRow(fresh) {
    const d = Settings.data, cur = this.current(), on = this.onNow(), own = Progress.owns(this.sel), inv = Progress.isInv(this.sel), kind = this.kind;
    const row = this.el.querySelector('.aw-row');
    this.rollQ.length = 0;
    row.classList.toggle('fresh', !!fresh);
    row.innerHTML = this.tiles().map((t, i) => {
      const sel = t.id === cur ? ' sel' : '', wearing = own && t.id === on ? `<span class="awc">${svgI('check')}</span>` : '';
      if (t.id === '') return `<button class="awt plain${sel}" data-act="tile" data-id="" style="--i:${i}">${armI('none', 'ic')}<span class="awn">None</span>${wearing}</button>`;
      if (t.id === '*') return `<button class="awt plain${sel}" data-act="tile" data-id="*" style="--i:${i}">${armI('random', 'ic')}<span class="awn">Random</span>${wearing}</button>`;
      const have = Progress.hasItem(kind, t.id);
      const src = kind === 'wrap' ? this.rollSrc(t, inv) : kind === 'charm' ? Charms.icon(t.look) : Charms.finSrc(t.look);
      return `<button class="awt${sel}${have ? '' : ' locked'}${kind === 'fin' ? ' fin' : ''}" data-act="tile" data-id="${t.id}" style="--i:${i};--rc:${RARITIES[t.r].color}" title="${escapeHtml(t.name)} · ${RARITIES[t.r].name}">`
        + `<img src="${src}" alt=""><span class="awn">${escapeHtml(t.name)}</span>${wearing}${this.newSet && this.newSet.has(t.id) ? '<span class="awnew">NEW</span>' : ''}`
        + (have ? (kind === 'wrap' && Progress.isFav(t.id) ? `<span class="awf">${armI('star')}</span>` : '') : `<span class="awl">${svgI('lock', 'lk')}</span>`) + '</button>';
    }).join('') || `<div class="aw-none">No ${ARM_KINDS[kind].many} match that.</div>`;
    // the switches: Inverted (this weapon's wrap; not None, not Random: that picks its own way
    // round), Favorited (the wrap you're on, if it's yours)
    const ib = this.el.querySelector('[data-act="inv"]'), fav = this.el.querySelector('[data-act="fav"]');
    ib.classList.toggle('on', inv);
    ib.classList.toggle('off', !cur || cur === '*');
    fav.classList.toggle('on', !!cur && cur !== '*' && Progress.isFav(cur));
    fav.classList.toggle('off', !cur || cur === '*' || !d.wraps.includes(cur));
  },
  /** a tile's picture, Inverted when that's on (pictures not made yet come two a frame, the plain
      one standing in, so ticking Inverted doesn't stall) */
  rollSrc(w, inv) {
    if (!inv || Wraps.rolls[w.look + '_i']) return Wraps.roll(w, inv);
    this.rollQ.push(w.id);
    return Wraps.roll(w, false);
  },
  renderTitle() {
    const d = Settings.data, cur = this.current(), def = WEAPON_DEFS[this.sel], own = Progress.owns(this.sel), box = this.el.querySelector('.aw-title');
    let icon = '', name, src, rc = 'rgb(195,195,195)', buy = '';
    if (this.kind !== 'wrap') {
      const kind = this.kind, it = cur && Charms.info(kind, cur);
      if (!it) { icon = armI('none', 'ic'); name = 'None'; src = kind === 'charm' ? `Nothing hanging on the ${def.name}` : 'The usual way: they go up in red'; }
      else {
        const have = Progress.hasItem(kind, cur), daily = !it.pass && Progress.inDaily(kind, cur), pr = Progress.passTierOf(kind, it.look);
        icon = `<img src="${Charms.pic(kind, cur)}" alt="">`; name = escapeHtml(it.name); rc = RARITIES[it.r].color;
        src = have ? `Yours · ${RARITIES[it.r].name}` : daily ? `In today's Daily Shop · ${RARITIES[it.r].name}`
          : it.pass ? (pr >= 0 ? `A Pass reward (tier ${pr + 1})` : `${RARITIES[it.r].name} · not sold`) : `${RARITIES[it.r].name} · from the ${(BOXES[Charms.boxOf(kind, it.look)] || { name: 'boxes' }).name}, or the Daily Shop some days`;
        if (!have && daily) buy = `<button class="btn aw-buy" data-act="buy" data-id="${cur}">Buy ${CUBE_ICON}<b>${it.price}</b></button>`;
      }
      box.innerHTML = `<div class="aw-pill pop${kind === 'fin' ? ' fin' : ''}" style="--rc:${rc}">${icon}<b>${name}</b></div><div class="aw-src pop">${src}${!own && cur ? ' · unlock the weapon to use it' : ''}</div>${buy}`;
      return;
    }
    if (cur === '') { icon = armI('none', 'ic'); name = 'None'; src = `The ${def.name}'s own colours`; }
    else if (cur === '*') { icon = armI('random', 'ic'); name = 'Random'; src = 'One of your wraps each round, either way round'; }
    else {
      // (wraps are sold only in the Daily Shop; else they come out of their Wrap Box: their ask, 2026-12-10)
      const w = WRAP_BY_ID[cur], have = d.wraps.includes(cur), daily = w.shop && Progress.inDaily('wrap', cur), R = RARITIES[w.r].name;
      icon = `<img src="${Wraps.roll(w, Progress.isInv(this.sel))}" alt="">`; name = escapeHtml(w.name); rc = RARITIES[w.r].color;
      const pr = Progress.passTierOf('wrap', w.look, cur), bx = w.shop && Charms.boxOf('wrap', w.look);
      src = have ? `Yours · ${R}` : daily ? `In today's Daily Shop · ${R}` : bx ? `${R} · from the ${BOXES[bx].name}, or the Daily Shop some days`
        : pr >= 0 ? `A Pass reward (tier ${pr + 1})` : `${R} · from the Pass`;
      if (!have && daily) buy = `<button class="btn aw-buy" data-act="buy" data-id="${cur}">Buy ${CUBE_ICON}<b>${w.price}</b></button>`;
    }
    box.innerHTML = `<div class="aw-pill pop" style="--rc:${rc}">${icon}<b>${name}</b></div><div class="aw-src pop">${src}${!own && cur ? ' · unlock the weapon to wear it' : ''}</div>${buy}`;
  },
  /** a tile: yours go on at once (Random needs one of yours); the rest are shown on the weapon */
  tile(id) {
    const d = Settings.data, own = Progress.owns(this.sel);
    if (this.kind !== 'wrap') {
      if (id === '' || Progress.hasItem(this.kind, id)) {
        if (own) { if (this.kind === 'charm') Progress.setCharm(this.sel, id || null); else Progress.setFin(this.sel, id || null); this.pv = undefined; Sfx.play('equip', 0.6); }
        else { this.pv = id; Sfx.play('click', 0.5); }
      } else { this.pv = id; Sfx.play('click', 0.5); }
      this.dress(); this.renderWraps(); this.render();
      return;
    }
    if (id === '' || (id === '*' && d.wraps.some(x => WRAP_BY_ID[x].w === this.sel)) || d.wraps.includes(id)) {
      if (own) { Progress.setWrap(this.sel, id || null); this.pv = undefined; Sfx.play('equip', 0.6); }
      else { this.pv = id; Sfx.play('click', 0.5); }
    } else if (id === '*') { Tasks.toast('No wraps yet', `Get a wrap for the ${WEAPON_DEFS[this.sel].name} first: Random picks from yours.`, svgI('wrap', 'i ti')); return; }
    else { this.pv = id; Sfx.play('click', 0.5); }
    this.dress();
    this.renderWraps();
    this.render();
  },

  // ------------------------------------------------------------ clicks
  act(a, d, el) {
    switch (a) {
      case 'close': this.close(); return;
      case 'dismiss': Progress.seenNew(null, null); Sfx.play('click', 0.6); this.render(); return;
      case 'filter': { const k = d.k === 'all' ? 'all' : +d.k; if (k !== this.filter) { this.filter = k; Sfx.play('click', 0.5); this.render(); } return; }
      case 'pick': if (d.id !== this.sel) {
        this.sel = d.id; this.pv = undefined; Sfx.play('click', 0.6);
        if (this.mode === 'wraps') { this.newSet = new Set(Progress.newItems(d.id, this.kind).map(x => x.id)); Progress.seenNew(d.id, this.kind); }
        this.show(d.id); this.render();
      } return;
      case 'wraps': this.openPicker('wrap'); return;
      case 'charms': this.openPicker('charm'); return;
      case 'fins': this.openPicker('fin'); return;
      case 'back': this.setMode('main'); return;
      case 'shop': {             // (from the picker: the Daily Shop, where wraps, charms and finishers are sold; else the Shop's Home: the boxes)
        const tab = this.mode === 'wraps' ? 'daily' : 'home';
        this.close(true); Menus.open('shop', tab);
        return;
      }
      case 'contracts': this.panel = 'contracts'; Sfx.play('click', 0.6); this.popRight(); return;
      case 'con-back': this.panel = null; Sfx.play('click', 0.5); this.popRight(); return;
      case 'claim-con': if (Progress.conClaim(this.sel, d.tr)) this.render(); return;
      case 'unlock': { const def = WEAPON_DEFS[this.sel]; this.confirm(`Unlock the ${def.name}?`, 'It\'s yours to use in matches, for good.', Progress.price(this.sel), () => { Progress.buyWeapon(this.sel); this.dress(); }); return; }
      case 'buy': {
        if (this.kind !== 'wrap') {
          const kind = this.kind, it = Charms.info(kind, d.id), K = ARM_KINDS[kind];
          if (!it) return;
          this.confirm(`Buy the ${it.name} ${K.one}?`, `It's for the ${WEAPON_DEFS[it.w].name}.`, it.price, () => {
            if (Progress.buyItem(kind, it.id) && Progress.owns(it.w)) { if (kind === 'charm') Progress.setCharm(it.w, it.id); else Progress.setFin(it.w, it.id); this.pv = undefined; this.dress(); }
          });
          return;
        }
        const w = WRAP_BY_ID[d.id]; this.confirm(`Buy the ${w.name} wrap?`, `It's for the ${WEAPON_DEFS[w.w].name}.`, w.price, () => { if (Progress.buyWrap(w.id) && Progress.owns(w.w)) { Progress.setWrap(w.w, w.id); this.pv = undefined; } }); return; }
      case 'tile': this.tile(d.id); return;
      case 'inv': { const cur = this.current(); if (!cur || cur === '*') return; Progress.setInv(this.sel, !Progress.isInv(this.sel)); Sfx.play('click', 0.6); this.dress(); this.renderWraps(); this.render(); return; }
      case 'fav': { const cur = this.current(); if (cur && cur !== '*' && Settings.data.wraps.includes(cur)) { Progress.toggleFav(cur); Sfx.play('click', 0.6); this.renderRow(); } return; }
      case 'yes': { const fn = this.confirmFn; this.confirmClose(); if (fn) fn(); this.render(); if (this.mode === 'wraps') this.renderWraps(); return; }
      case 'no': this.confirmClose(); return;
      case 'goto': this.close(true); Menus.open(d.m, d.tab); return;
    }
  },
  /** the buy check (the Menus one's look) */
  confirm(title, sub, price, fn) {
    const mc = this.el.querySelector('.mc'), short = price - Progress.cubes();
    mc.querySelector('.mc-t').textContent = title;
    mc.querySelector('.mc-s').innerHTML = short > 0 ? `You need <b>${short}</b> more ${short === 1 ? 'cube' : 'cubes'}.` : escapeHtml(sub);
    mc.querySelector('.mc-b').innerHTML = short > 0
      ? '<button class="btn dark" data-act="no">Not now</button><button class="btn cy" data-act="goto" data-m="shop" data-tab="cubes">Get cubes</button>'
      : `<button class="btn dark" data-act="no">Cancel</button><button class="btn" data-act="yes">${CUBE_ICON}<b>${price}</b></button>`;
    this.confirmFn = short > 0 ? null : fn;
    mc.classList.remove('hidden', 'out'); void mc.offsetWidth;
    Sfx.play('click', 0.6);
  },
  confirmClose(quiet) {
    const mc = this.el && this.el.querySelector('.mc');
    this.confirmFn = null;
    if (!mc || mc.classList.contains('hidden')) return;
    if (quiet) { mc.classList.add('hidden'); return; }
    mc.classList.add('out');
    setTimeout(() => mc.classList.add('hidden'), 150);
  }
};
