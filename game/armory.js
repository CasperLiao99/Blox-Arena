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
  shop: 'M5.5 8h13l1.2 13H4.3zM9 8V6.5a3 3 0 0 1 6 0V8h-2V6.5a1 1 0 0 0-2 0V8z'
};
const armI = (k, cls) => `<svg class="${cls || 'i'}" viewBox="0 0 24 24"><path d="${ARM_ICONS[k] || MB_ICONS[k]}"/></svg>`;
const ARM_EASE_SINE = t => -(Math.cos(Math.PI * t) - 1) / 2;
const ARM_RISE_S = 0.65;        // a newly picked weapon's rise into the middle
const ARM_HOLD_S = 2.5;         // turned by you: stays like that this long...
const ARM_BACK_S = 1.2;         // ...then takes this long to turn back
const armAngle = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));      // (the short way round)

const Armory = {
  on: false, mode: 'main', panel: null, sel: null, filter: 'all', pv: undefined, search: '', confirmFn: null,
  // the 3D view
  r: null, scene: null, cam: null, holder: null, inner: null, fists: null, camK: 0, camFrom: 0, camTo: 0, camT: 1,
  rise: 1, drag: null, spin: { x: 0, y: 0 }, holdT: 0, back: null, rollQ: [], t: 0,

  init() {
    const el = this.el = $('armory');
    el.innerHTML = '<div class="ar-bg"></div><canvas class="ar-cv"></canvas>'
      + `<div class="ar-cubes">${CUBE_ICON}<span></span></div>`
      + '<div class="ar-left"><div class="ar-box ar-me"></div><div class="ar-box ar-list"></div></div>'
      + '<div class="ar-right"></div>'
      + `<div class="ar-bar"><button class="arb leave" data-act="close">${svgI('close')}<span>Leave</span></button>`
      + `<button class="arb wrap" data-act="wraps"><img alt="">${svgI('wrap')}<span>Wrap</span></button>`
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
    // drag the weapon round; it eases back when you let go
    const cv = el.querySelector('.ar-cv');
    cv.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, y: e.clientY }; this.back = null; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); });
    cv.addEventListener('pointermove', e => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      this.spin.y += dx * 0.012; this.spin.x = clamp(this.spin.x + dy * 0.008, -0.8, 0.8);
    });
    const up = () => { if (this.drag) this.holdT = ARM_HOLD_S; this.drag = null; cv.classList.remove('drag'); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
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
    if (this.on || G.state !== 'lobby' || G.uiOpen) return;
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
    this._t = setTimeout(() => {
      if (!this.on) return;
      this.ensureGL();
      this.resize();
      this.camK = this.camFrom = this.camTo = 0; this.camT = 1;
      this.spin.x = this.spin.y = 0;
      this.show(this.sel, true);
      this.render(true);
      fade.classList.remove('on');
    }, 130);
  },
  close(quick) {
    if (!this.on) return;
    this.on = false;
    this.confirmClose(true);
    if (G.uiOpen === 'armory') G.uiOpen = null;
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
    s.add(new THREE.HemisphereLight(0xffffff, 0x7a8294, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(2, 3, 4); s.add(key);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.85); rim.position.set(-3, 2.5, -3); s.add(rim);
    const low = new THREE.DirectionalLight(0xffffff, 0.3); low.position.set(0, -2, 3); s.add(low);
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
    const pivot = new THREE.Group(), inner = new THREE.Group(), nade = def.cls === 'grenade';
    let fit = null;
    if (def.model) {
      const parts = Assets.weaponParts(def.model);
      for (const k in parts) inner.add(parts[k]);
      // like the hotbar's picture (left side to you, muzzle up to the left), a little flatter
      const tilt = def.cls === 'knife' ? 0.62 : def.slot === 0 ? 0.42 : 0.24;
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
    this.dress();
    this.rise = quick ? 1 : 0;
    this.spin.x = this.spin.y = 0; this.back = null; this.holdT = 0;
  },
  /** the wrap on the weapon on show: the one you're looking at in the picker, else yours */
  dress() {
    if (!this.inner) return;
    let spec = Progress.owns(this.sel) ? Progress.wearOf(this.sel) : null;
    if (this.pv !== undefined) spec = this.pv === '' ? null : this.pv === '*' ? Progress.wearOf(this.sel) : Wraps.spec(WRAP_BY_ID[this.pv].look, Progress.isInv(this.sel));
    Wraps.apply(WEAPON_DEFS[this.sel].model ? { id: this.sel, objects: this.inner.children[0].children } : { id: this.sel, objects: [], rig: this.fists }, spec);
  },
  /** every frame while it's open: the weapon's moves and the camera */
  update(dt) {
    if (!this.on || !this.r || !this.inner) return;
    this.t += dt;
    // (the camera: further back with the panels, closer for the wrap picker)
    if (this.camT < 1) { this.camT = Math.min(1, this.camT + dt / 0.32); this.camK = this.camFrom + (this.camTo - this.camFrom) * ARM_EASE_SINE(this.camT); }
    // (the weapon a little above the middle: the bar, then the wrap row, takes the bottom)
    const k = this.camK, dist = 2.2 - 0.62 * k, tx = 0, ty = -0.065;
    this.cam.position.set(tx, ty, dist);
    this.cam.lookAt(tx, ty, 0);
    // a newly picked weapon rises from below the screen into the middle, slowing as it arrives
    if (this.rise < 1) this.rise = Math.min(1, this.rise + dt / ARM_RISE_S);
    const f = Math.pow(1 - this.rise, 3);
    // turned by you and let go: it stays like that a moment, then slowly turns back the short way
    if (!this.drag && (this.spin.x || this.spin.y) && (this.holdT -= dt) <= 0) {
      if (!this.back) this.back = { x: this.spin.x, y: armAngle(this.spin.y), t: 0 };
      this.back.t = Math.min(1, this.back.t + dt / ARM_BACK_S);
      const k = 1 - ARM_EASE_SINE(this.back.t);
      this.spin.x = this.back.x * k; this.spin.y = this.back.y * k;
      if (this.back.t >= 1) { this.spin.x = this.spin.y = 0; this.back = null; }
    }
    const h = this.holder;
    h.position.set(0, -1.05 * f + Math.sin(this.t * 0.9) * 0.012, 0);
    h.rotation.set(this.spin.x, this.spin.y + Math.sin(this.t * 0.5) * 0.05, 0);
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

  // ------------------------------------------------------------ the panels
  render(fresh) {
    if (!this.on) return;
    const d = Settings.data, sel = this.sel, def = WEAPON_DEFS[sel], own = Progress.owns(sel), eq = d.loadout[def.slot] === sel;
    this.el.classList.toggle('fresh', !!fresh);
    this.el.querySelector('.ar-cubes span').textContent = Progress.cubes().toLocaleString();
    // left: you, the slot filter, the list
    const name = Account.user ? Account.user.name : G.player.name;
    this.el.querySelector('.ar-me').innerHTML = `<div class="am-who"><span class="am-n">${Progress.badgeHtml(Progress.level().lv, d.streak | 0, `<b>${escapeHtml(name)}</b>`)}</span>`
      + `<span class="am-c">${d.owned.length} / ${Object.keys(WEAPON_DEFS).length} weapons</span></div>`
      + `<div class="am-f">${ARM_FILTERS.map(([k, n, p]) => `<button class="amf${String(k) === String(this.filter) ? ' on' : ''}" data-act="filter" data-k="${k}" title="${n}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`).join('')}</div>`;
    const slots = this.filter === 'all' ? [0, 1, 2, 3] : [+this.filter];
    let i = 0;
    this.el.querySelector('.ar-list').innerHTML = slots.map(s => `<div class="al-h">${SLOT_NAMES[s]}</div>` + WEAPONS_BY_SLOT[s].map(w => {
      const o = Progress.owns(w.id), on = w.id === sel;
      const claim = Progress.conState(w.id, 'e').ready || Progress.conState(w.id, 't').ready;
      return `<button class="alw pop${on ? ' on' : ''}${o ? '' : ' locked'}" data-act="pick" data-id="${w.id}" style="--i:${i++}"><img src="${Progress.wrapIcon(w.id, o ? Progress.wearOf(w.id) : null)}" alt=""><span class="aln">${w.name}</span>${claim ? '<i class="ald"></i>' : ''}`
        + (o ? (d.loadout[s] === w.id ? '<span class="ale">Equipped</span>' : '') : `<span class="alp">${svgI('lock', 'lk')}${Progress.price(w.id)}</span>`) + '</button>';
    }).join('')).join('');
    // right: its card, what it does, what you've done with it, contracts, wraps; unlock / equip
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
      + `<div class="arr">${svgI('wrap')}<div><b>Wrap: ${escapeHtml(wrapNow)}</b><span>${mine} of ${all} yours</span></div><button class="arg" data-act="wraps">${armI('arrow')}</button></div></div>`
      + `<div class="ar-act pop" style="--i:4">${!own ? `<button class="btn big" data-act="unlock">Unlock ${CUBE_ICON}<b>${Progress.price(sel)}</b></button>`
        : eq ? '<span class="own big">Equipped</span>' : '<button class="btn big" data-act="equip">Equip</button>'}</div>`;
    // the bar: the Wrap button shows the wrap on it
    const wb = this.el.querySelector('.arb.wrap'), img = wb.querySelector('img'), p = Wraps.parse(Progress.wearOf(sel));
    wb.classList.toggle('has', !!p && own);
    if (p && own) img.src = Wraps.roll(p.w, p.inv);
    if (this.mode === 'wraps') this.renderWraps();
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
    const d = Settings.data, list = Wraps.forWeapon(this.sel), q = this.search;
    const mine = list.filter(w => d.wraps.includes(w.id)).sort((a, b) => (Progress.isFav(b.id) - Progress.isFav(a.id)) || b.r - a.r || a.name.localeCompare(b.name));
    const rest = list.filter(w => !d.wraps.includes(w.id)).sort((a, b) => a.r - b.r || a.name.localeCompare(b.name));
    const hit = w => !q || w.name.toLowerCase().includes(q) || RARITIES[w.r].name.toLowerCase().includes(q);
    return [{ id: '' }, { id: '*' }].filter(t => !q || (t.id ? 'random' : 'none').includes(q)).concat(mine.filter(hit), rest.filter(hit));
  },
  renderWraps(fresh) {
    this.renderRow(fresh);
    this.renderTitle();
  },
  /** what's being looked at: a click shows it on the weapon; yours go on at once */
  current() { return this.pv !== undefined ? this.pv : (Settings.data.wrapOn[this.sel] || ''); },
  renderRow(fresh) {
    const d = Settings.data, cur = this.current(), on = d.wrapOn[this.sel] || '', own = Progress.owns(this.sel), inv = Progress.isInv(this.sel);
    const row = this.el.querySelector('.aw-row');
    this.rollQ.length = 0;
    row.classList.toggle('fresh', !!fresh);
    row.innerHTML = this.tiles().map((t, i) => {
      const sel = t.id === cur ? ' sel' : '', wearing = own && t.id === on ? `<span class="awc">${svgI('check')}</span>` : '';
      if (t.id === '') return `<button class="awt plain${sel}" data-act="tile" data-id="" style="--i:${i}">${armI('none', 'ic')}<span class="awn">None</span>${wearing}</button>`;
      if (t.id === '*') return `<button class="awt plain${sel}" data-act="tile" data-id="*" style="--i:${i}">${armI('random', 'ic')}<span class="awn">Random</span>${wearing}</button>`;
      const have = d.wraps.includes(t.id);
      return `<button class="awt${sel}${have ? '' : ' locked'}" data-act="tile" data-id="${t.id}" style="--i:${i};--rc:${RARITIES[t.r].color}" title="${escapeHtml(t.name)} · ${RARITIES[t.r].name}">`
        + `<img src="${this.rollSrc(t, inv)}" alt=""><span class="awn">${escapeHtml(t.name)}</span>${wearing}`
        + (have ? (Progress.isFav(t.id) ? `<span class="awf">${armI('star')}</span>` : '') : `<span class="awl">${svgI('lock', 'lk')}</span>`) + '</button>';
    }).join('') || '<div class="aw-none">No wraps match that.</div>';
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
    if (cur === '') { icon = armI('none', 'ic'); name = 'None'; src = `The ${def.name}'s own colours`; }
    else if (cur === '*') { icon = armI('random', 'ic'); name = 'Random'; src = 'One of your wraps each round, either way round'; }
    else {
      const w = WRAP_BY_ID[cur], have = d.wraps.includes(cur);
      icon = `<img src="${Wraps.roll(w, Progress.isInv(this.sel))}" alt="">`; name = escapeHtml(w.name); rc = RARITIES[w.r].color;
      const pr = PASS_REWARDS.findIndex(r => r[0].w === cur || r[1].w === cur);
      src = have ? `Yours · ${RARITIES[w.r].name}` : w.shop ? `Sold in the Shop · ${RARITIES[w.r].name}` : pr >= 0 ? `A Pass reward (tier ${pr + 1})` : `${RARITIES[w.r].name} · from the Pass`;
      if (!have && w.shop) buy = `<button class="btn aw-buy" data-act="buy" data-id="${cur}">Buy ${CUBE_ICON}<b>${w.price}</b></button>`;
    }
    box.innerHTML = `<div class="aw-pill pop" style="--rc:${rc}">${icon}<b>${name}</b></div><div class="aw-src pop">${src}${!own && cur ? ' · unlock the weapon to wear it' : ''}</div>${buy}`;
  },
  /** a tile: yours go on at once (Random needs one of yours); the rest are shown on the weapon */
  tile(id) {
    const d = Settings.data, own = Progress.owns(this.sel);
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
      case 'filter': { const k = d.k === 'all' ? 'all' : +d.k; if (k !== this.filter) { this.filter = k; Sfx.play('click', 0.5); this.render(); } return; }
      case 'pick': if (d.id !== this.sel) { this.sel = d.id; this.pv = undefined; Sfx.play('click', 0.6); this.show(d.id); this.render(); } return;
      case 'wraps': this.setMode('wraps'); return;
      case 'back': this.setMode('main'); return;
      case 'shop': { const id = this.sel; this.close(true); Menus.wrapFilter = WRAP_WEAPONS.includes(id) ? id : null; Menus.open('shop', 'wraps'); return; }
      case 'contracts': this.panel = 'contracts'; Sfx.play('click', 0.6); this.popRight(); return;
      case 'con-back': this.panel = null; Sfx.play('click', 0.5); this.popRight(); return;
      case 'claim-con': if (Progress.conClaim(this.sel, d.tr)) this.render(); return;
      case 'equip': Progress.equip(this.sel); Sfx.play('equip', 0.7); this.render(); return;
      case 'unlock': { const def = WEAPON_DEFS[this.sel]; this.confirm(`Unlock the ${def.name}?`, 'It\'s yours to use in matches, for good.', Progress.price(this.sel), () => { Progress.buyWeapon(this.sel); this.dress(); }); return; }
      case 'buy': { const w = WRAP_BY_ID[d.id]; this.confirm(`Buy the ${w.name} wrap?`, `It's for the ${WEAPON_DEFS[w.w].name}.`, w.price, () => { if (Progress.buyWrap(w.id) && Progress.owns(w.w)) { Progress.setWrap(w.w, w.id); this.pv = undefined; } }); return; }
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
