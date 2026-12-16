/* =====================================================================
   progress.js — what you own and how far along you are (their ask,
   2026-12-08, from their Rivals video, in our own words and look):
   weapons to unlock with cubes, wraps (a weapon's colours) and name
   colours, XP and your level, your win streak, the Pass, the login
   rewards and contracts. All of it is saved with your account
   (Settings.data). Cubes are shown and handed out by tasks.js
   (Tasks.give); they're spent here. The screens are menus.js's.
   ===================================================================== */
'use strict';

// ---- settings --------------------------------------------------------------------------------
// everyone has these from the start (their list: assault rifle, handgun, fists, grenade); the rest
// are unlocked with cubes in the Weapons menu, at Rivals' own prices in keys, one cube a key (their
// ask, 2026-12-09; bloxodes.com/wiki/rivals/weapons: Shotgun 20, Uzi 20, Flashbang 15, Knife 20,
// Revolver 25, Sniper 75; and for the ones added 2026-12-14: RPG 25, Bow 15, Daggers 30)
const FREE_WEAPONS = ['ak', 'g17', 'fists', 'grenade'];
const WEAPON_PRICES = { shotgun: 20, mp: 20, flash: 15, knife: 20, revolver: 25, sniper: 75, rpg: 25, bow: 15, dagger: 30 };

// (their colours: green, the cube's cyan, pink; gold on top)
const RARITIES = [
  { name: 'Common', color: '#55ff7f' },
  { name: 'Rare', color: '#4fe6ff' },
  { name: 'Epic', color: '#ff557f' },
  { name: 'Legendary', color: '#ffc23d' },
  { name: 'Mythic', color: '#b45cff' }
];
/* name colours: your name in the lobby (over your head, in the player list) and in the chat */
const NAME_PAINTS = [
  { id: 'mint', name: 'Mint', r: 0, price: 15, color: '#7dffc1' },
  { id: 'sky', name: 'Sky', r: 0, price: 15, color: '#7cc8ff' },
  { id: 'peach', name: 'Peach', r: 0, price: 15, color: '#ffb48a' },
  { id: 'lilac', name: 'Lilac', r: 1, price: 25, color: '#c9a6ff' },
  { id: 'sun', name: 'Sunshine', r: 1, price: 25, color: '#ffe066' },
  { id: 'cubecyan', name: 'Cube Cyan', r: 2, price: 40, color: '#4fe6ff' },
  { id: 'ruby', name: 'Ruby', r: 2, color: '#ff4f6d', shop: false },
  { id: 'golden', name: 'Golden', r: 3, color: '#ffc23d', shop: false }
];
const PAINT_BY_ID = Object.fromEntries(NAME_PAINTS.map(n => [n.id, n]));

// XP: what a match gives, and what each level needs (level n -> n + 1)
const XP_GAIN = { play: 40, win: 60, elim: 12, assist: 6, round: 8 };
const xpNeed = lv => 100 + 25 * (lv - 1);
const LEVEL_CUBES = 2;                 // cubes for each level up

/* the Pass: 30 tiers, each 250 XP (the XP from matches fills it too). Every tier has a free reward
   and a Premium one (the Premium Pass, bought with real money: server.js). Rivals' way (their ask,
   2026-12-08): mostly something for a random weapon you own, and near the end something for every
   weapon, the locked ones too. c = cubes; n = a name colour; b = a box (charms.js BOXES); rw / rc /
   rf = that wrap / charm / finisher (by its look) for a random weapon you own that hasn't got it; aw /
   ac / af = for every weapon. (A random one you have on every weapon of yours: its worth in cubes) */
const PASS_XP = 250;
const PASS_REWARDS = [
  [{ c: 3 }, { rw: 'starlight' }], [{ b: 'capsule' }, { c: 6 }], [{ rw: 'mustard' }, { rc: 'star' }], [{ c: 3 }, { n: 'ruby' }], [{ rf: 'confetti' }, { b: 'box2' }],
  [{ n: 'mint' }, { c: 8 }], [{ c: 3 }, { rw: 'circuit' }], [{ b: 'box1' }, { rc: 'rocket' }], [{ c: 4 }, { c: 10 }], [{ rw: 'desert' }, { rf: 'coins' }],
  [{ c: 3 }, { b: 'capsule' }], [{ rc: 'acorn' }, { c: 10 }], [{ n: 'sky' }, { rw: 'starlight' }], [{ c: 3 }, { b: 'fpack' }], [{ b: 'capsule' }, { c: 12 }],
  [{ c: 3 }, { rc: 'ghost' }], [{ rw: 'checker' }, { n: 'sun' }], [{ c: 3 }, { b: 'box3' }], [{ c: 4 }, { rf: 'freeze' }], [{ b: 'box2' }, { rc: 'cube' }],
  [{ c: 3 }, { c: 14 }], [{ n: 'peach' }, { rw: 'galaxy' }], [{ c: 4 }, { b: 'fpack2' }], [{ rf: 'balloon' }, { c: 14 }], [{ c: 5 }, { n: 'golden' }],
  // (near the end: for every weapon)
  [{ c: 5 }, { aw: 'circuit' }], [{ aw: 'starlight' }, { c: 18 }], [{ c: 6 }, { af: 'void' }], [{ b: 'box3' }, { ac: 'trophy' }], [{ c: 10 }, { aw: 'galaxy' }]
];
const PASS_TIERS = PASS_REWARDS.length;

// login rewards: cubes on day 1 to 7 (7: the grand prize), one a day you play, then it starts over
// (a missed day doesn't reset it)
const LOGIN_REWARDS = [3, 4, 5, 6, 8, 10, 20];

/* weapon contracts (their ask, 2026-12-08, after Rivals': every weapon has its own): two ladders a
   weapon, in matches: eliminations with it (the Flashbang: enemies it blinds) and minutes with it in
   your loadout. A step reached is claimed for its reward. A weapon you don't own counts up too, but
   pays only once it's yours (Rivals' rule). c = cubes; box = a wrap for it you don't have yet (1: up
   to Rare, 2: up to Epic: given at once, not a box); look = that contract-only wrap (wraps.js, con)
   for it; b = a box for your Backpack (charms.js BOXES: Rivals' contracts give Charm Capsules and a
   Wrap Box) */
const CON_TRACKS = {
  e: { steps: [[3, { c: 5 }], [10, { b: 'capsule' }], [25, { box: 1 }], [60, { c: 15 }], [125, { box: 2 }], [250, { look: 'gilded' }], [500, { c: 30 }], [1000, { look: 'frostcut' }], [2500, { look: 'void' }]] },
  t: { steps: [[5, { c: 5 }], [20, { box: 1 }], [60, { b: 'capsule' }], [180, { box: 2 }], [480, { b: 'box1' }], [1440, { look: 'aurora' }]] }
};
const CON_HALF = ['knife', 'fists', 'grenade', 'flash'];     // (eliminations come slower: half the goals, as Rivals' knife)
const CON_BOX_PATH = 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zm9-2.3L5.6 8.4 12 11.6l6.4-3.2zM5 10v5.3l6 3v-5.3zm14 0-6 3v5.3l6-3z';

const Progress = {
  icons: {}, bots: new Map(), rolled: {},

  init() {
    this.fix();
  },

  /** the save's fields (new or old saves: whatever is missing gets its start value) */
  fix() {
    const d = Settings.data;
    if (!Array.isArray(d.owned)) d.owned = [];
    for (const id of FREE_WEAPONS) if (!d.owned.includes(id)) d.owned.push(id);
    d.owned = d.owned.filter(id => WEAPON_DEFS[id]);
    if (!Array.isArray(d.wraps)) d.wraps = [];
    d.wraps = d.wraps.filter(id => WRAP_BY_ID[id]);
    if (!d.wrapOn || typeof d.wrapOn !== 'object') d.wrapOn = {};
    // (a wrap only goes on the weapon it's yours for; '*' = Random: one of yours each round)
    for (const k in d.wrapOn) { const v = d.wrapOn[k]; if (!WEAPON_DEFS[k] || !(v === '*' || (d.wraps.includes(v) && WRAP_BY_ID[v].w === k))) delete d.wrapOn[k]; }
    if (!d.wrapInv || typeof d.wrapInv !== 'object') d.wrapInv = {};          // weapon -> true: Inverted
    for (const k in d.wrapInv) if (!WEAPON_DEFS[k] || d.wrapInv[k] !== true) delete d.wrapInv[k];
    if (!Array.isArray(d.wrapFav)) d.wrapFav = [];                            // your favourite wraps (Random picks from them)
    d.wrapFav = d.wrapFav.filter(id => d.wraps.includes(id));
    // charms and finishers (charms.js): yours, each for one weapon; the one on each weapon
    for (const [own, on, BY] of [['charms', 'charmOn', CHARM_BY_ID], ['fins', 'finOn', FIN_BY_ID]]) {
      if (!Array.isArray(d[own])) d[own] = [];
      d[own] = d[own].filter(id => BY[id]);
      if (!d[on] || typeof d[on] !== 'object') d[on] = {};
      for (const k in d[on]) { const v = d[on][k]; if (!WEAPON_DEFS[k] || !d[own].includes(v) || BY[v].w !== k) delete d[on][k]; }
    }
    // new ones you haven't seen yet ('wrap:ak_x', 'charm:..', 'fin:..'): only ones you still have (newItem)
    if (!Array.isArray(d.fresh)) d.fresh = [];
    d.fresh = d.fresh.filter(k => { if (typeof k !== 'string') return false; const i = k.indexOf(':'), c = k.slice(0, i); return (c === 'wrap' || c === 'charm' || c === 'fin') && this.listOf(c).includes(k.slice(i + 1)); }).slice(-300);
    if (!d.boxes || typeof d.boxes !== 'object') d.boxes = {};          // box -> how many you have (charms.js BOXES)
    for (const k in d.boxes) { const n = Math.floor(+d.boxes[k]); if (!BOXES[k] || !(n > 0)) delete d.boxes[k]; else d.boxes[k] = Math.min(999, n); }
    if (!Array.isArray(d.paints)) d.paints = [];
    d.paints = d.paints.filter(id => PAINT_BY_ID[id]);
    if (d.paint && !d.paints.includes(d.paint)) d.paint = null;
    if (!(d.xp >= 0)) d.xp = 0;
    if (!(d.streak >= 0)) d.streak = 0;
    if (!(d.bestStreak >= 0)) d.bestStreak = 0;
    if (!d.pass || typeof d.pass !== 'object') d.pass = {};
    d.pass = { xp: +d.pass.xp >= 0 ? +d.pass.xp : 0, prem: !!d.pass.prem, got: Array.isArray(d.pass.got) ? d.pass.got.filter(s => typeof s === 'string') : [] };
    if (!d.login || typeof d.login !== 'object') d.login = { last: '', n: 0 };
  if (!d.dailyRoll || typeof d.dailyRoll !== 'object') d.dailyRoll = { day: '', n: 0 };      // (the Daily Shop refreshed today: how often)
    // (the old three-at-a-time contracts: any done and not claimed are paid, then they're gone)
    if (Array.isArray(d.contracts)) { d.cubes = (d.cubes || 0) + d.contracts.filter(c => c && c.p >= c.goal).reduce((a, c) => a + (c.pay | 0), 0); delete d.contracts; }
    if (!d.wcon || typeof d.wcon !== 'object') d.wcon = {};              // weapon -> { e, t }: steps claimed
    // a loadout can only hold weapons you own
    for (let s = 0; s < 4; s++) if (!d.owned.includes(d.loadout[s])) d.loadout[s] = DEFAULT_LOADOUT[s];
  },

  // ------------------------------------------------------------ cubes
  cubes() { return Settings.data.cubes || 0; },
  /** pay n cubes; false (nothing happens) if you haven't got them */
  spend(n) {
    const d = Settings.data;
    if (!(n > 0) || (d.cubes || 0) < n) return false;
    d.cubes -= n;
    Settings.save();
    Tasks.countTo(d.cubes);
    return true;
  },
  /** a reward: { c } cubes, { w } a wrap, { n } a name colour, { ch } a charm, { f } a finisher, { b }
      a box; rw / rc / rf, aw / ac / af: the Pass's (see PASS_REWARDS). Owned already: its worth in cubes */
  grant(r, title) {
    if (r.c) { Tasks.give(r.c, title || 'Reward'); return; }
    const d = Settings.data;
    if (r.ch || r.f) {
      const cat = r.ch ? 'charm' : 'fin', id = r.ch || r.f, it = Charms.info(cat, id);
      if (!it) return;
      if (this.hasItem(cat, id)) { Tasks.give(Math.max(3, it.price >> 1), title || 'Reward'); return; }
      this.addItem(cat, id);
      Unbox.notice({ cat, id }, title);
      return;
    }
    if (r.b) {
      if (!BOXES[r.b]) return;
      d.boxes[r.b] = Math.min(999, (d.boxes[r.b] || 0) + (r.k || 1)); Settings.save();
      Tasks.toast(title || 'New Box', `<b>${escapeHtml(BOXES[r.b].name)}</b> is in your Backpack: open it there!`, this.boxIcon(r.b));
      return;
    }
    if (r.rw || r.rc || r.rf) {          // that look for a random weapon of yours that hasn't got it
      const cat = r.rw ? 'wrap' : r.rc ? 'charm' : 'fin', look = r.rw || r.rc || r.rf;
      const left = d.owned.filter(w => this.canHave(cat, w) && Charms.info(cat, w + '_' + look) && !this.hasItem(cat, w + '_' + look));
      if (!left.length) { Tasks.give(Math.max(3, (this.lookInfo(cat, look).price || 10) >> 1), title || 'Reward'); return; }
      const id = pick(left) + '_' + look;
      if (cat === 'wrap') this.grant({ w: id }, title); else this.grant(cat === 'charm' ? { ch: id } : { f: id }, title);
      return;
    }
    if (r.aw || r.ac || r.af) {          // that look for every weapon, the locked ones too
      const cat = r.aw ? 'wrap' : r.ac ? 'charm' : 'fin', look = r.aw || r.ac || r.af;
      let n = 0;
      for (const w of Object.keys(WEAPON_DEFS)) { const id = w + '_' + look; if (this.canHave(cat, w) && Charms.info(cat, id) && !this.hasItem(cat, id)) { this.addItem(cat, id, true); n++; } }
      Settings.save();
      const L = this.lookInfo(cat, look), what = cat === 'wrap' ? 'wrap' : cat === 'charm' ? 'charm' : 'finisher';
      const pic = Charms.pic(cat, Object.keys(WEAPON_DEFS).filter(w => this.canHave(cat, w))[0] + '_' + look);
      if (n) Tasks.toast(title || 'Reward', `The <b>${escapeHtml(L.name)}</b> ${what} for <b>every weapon</b> is yours: put it on in Weapons!`, `<img class="ti sq" src="${pic}" alt="">`);
      else Tasks.give(20, title || 'Reward');
      return;
    }
    if (r.w) {
      if (d.wraps.includes(r.w)) { Tasks.give(Math.max(5, (WRAP_BY_ID[r.w].price || 30) >> 1), title || 'Reward'); return; }
      this.addItem('wrap', r.w);
      Tasks.toast(title || 'New Wrap', `<b>${escapeHtml(WRAP_BY_ID[r.w].name)}</b> wrap for the ${escapeHtml(WEAPON_DEFS[WRAP_BY_ID[r.w].w].name)} is yours: put it on in Weapons!`, this.wrapSwatch(r.w));
    } else if (r.n) {
      if (d.paints.includes(r.n)) { Tasks.give(10, title || 'Reward'); return; }
      d.paints.push(r.n); Settings.save();
      Tasks.toast(title || 'New Name Color', `<b>${escapeHtml(PAINT_BY_ID[r.n].name)}</b> is yours: use it in the Shop's Name Colors!`, this.paintSwatch(r.n));
    }
  },

  // ------------------------------------------------------------ weapons
  owns(id) { return Settings.data.owned.includes(id); },
  price(id) { return WEAPON_PRICES[id] || 0; },
  buyWeapon(id) {
    if (this.owns(id) || !WEAPON_DEFS[id] || !this.spend(this.price(id))) return false;
    Settings.data.owned.push(id); Settings.save();
    Tasks.toast('Weapon Unlocked', `<b>${escapeHtml(WEAPON_DEFS[id].name)}</b> is yours!`, `<img class="ti" src="${UI.icons[id]}" alt="">`);
    return true;
  },

  // ------------------------------------------------------------ wraps + name colours
  hasWrap(id) { return Settings.data.wraps.includes(id); },
  /** buy a wrap: only today's Daily Shop's (their ask, 2026-12-10: the others come out of Wrap Boxes) */
  buyWrap(id) {
    const w = WRAP_BY_ID[id];
    if (!w || w.shop === false || this.hasWrap(id) || !this.inDaily('wrap', id) || !this.spend(w.price)) return false;
    this.addItem('wrap', id);
    Tasks.toast('Wrap Bought', `<b>${escapeHtml(w.name)}</b> for the ${escapeHtml(WEAPON_DEFS[w.w].name)} is yours: put it on in Weapons!`, this.wrapSwatch(id));
    return true;
  },
  wrapOf(weaponId) { return Settings.data.wrapOn[weaponId] || null; },
  /** your wrap on a weapon: a wrap you own for it, '*' (Random) or null (its own colours); what
      you're holding changes at once */
  setWrap(weaponId, wrapId) {
    const d = Settings.data;
    if (wrapId === '*') { if (!d.wraps.some(id => WRAP_BY_ID[id].w === weaponId)) return; this.rollWrap(weaponId); }
    else if (wrapId && (!this.hasWrap(wrapId) || WRAP_BY_ID[wrapId].w !== weaponId)) return;
    if (wrapId) d.wrapOn[weaponId] = wrapId; else delete d.wrapOn[weaponId];
    Settings.save();
    this.rewrap(weaponId);
  },
  /** Inverted (their ask): the wrap's two colours the other way round on that weapon */
  setInv(weaponId, on) {
    const d = Settings.data;
    if (on) d.wrapInv[weaponId] = true; else delete d.wrapInv[weaponId];
    Settings.save();
    this.rewrap(weaponId);
  },
  isInv(weaponId) { return !!Settings.data.wrapInv[weaponId]; },
  isFav(id) { return Settings.data.wrapFav.includes(id); },
  toggleFav(id) {
    const f = Settings.data.wrapFav, i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else if (this.hasWrap(id)) f.push(id);
    Settings.save();
  },
  /** Random: one of your wraps for it (your favourites, if any of them are), either way round */
  rollWrap(weaponId) {
    const d = Settings.data, mine = d.wraps.filter(id => WRAP_BY_ID[id].w === weaponId), fav = mine.filter(id => d.wrapFav.includes(id)), list = fav.length ? fav : mine;
    this.rolled[weaponId] = list.length ? Wraps.spec(WRAP_BY_ID[pick(list)].look, Math.random() < 0.5) : null;
  },
  /** a new round: the Random ones pick again */
  rollWraps() {
    for (const k in Settings.data.wrapOn) if (Settings.data.wrapOn[k] === '*') { this.rollWrap(k); this.rewrap(k, true); }
    Net.sendMe();
  },
  /** what you wear on a weapon, as the game says it (Wraps.parse): 'glitch', 'glitch_i', or null */
  wearOf(weaponId) {
    const d = Settings.data, on = d.wrapOn[weaponId];
    if (!on) return null;
    if (on === '*') { if (this.rolled[weaponId] === undefined) this.rollWrap(weaponId); return this.rolled[weaponId]; }
    const w = WRAP_BY_ID[on];
    return w ? Wraps.spec(w.look, !!d.wrapInv[weaponId]) : null;
  },
  /** all of them (what the others are told) */
  wearAll() { const o = {}; for (const k in Settings.data.wrapOn) { const s = this.wearOf(k); if (s) o[k] = s; } return o; },
  /** your weapon looks as it should now: in your hand, in first person, on the hotbar, to the others */
  rewrap(weaponId, quiet) {
    const p = G.player, spec = this.wearOf(weaponId);
    if (p && p.weaponAtt && p.weaponAtt.id === weaponId) this.applyWrap(p.weaponAtt, spec);
    if (VM.att && VM.att.id === weaponId) this.applyWrap(VM.att, spec);
    if (UI.renderHotbar && p) UI.renderHotbar();
    if (!quiet) Net.sendMe();
  },
  hasPaint(id) { return Settings.data.paints.includes(id); },
  buyPaint(id) {
    const n = PAINT_BY_ID[id];
    if (!n || n.shop === false || this.hasPaint(id) || !this.spend(n.price)) return false;
    Settings.data.paints.push(id); Settings.save();
    Tasks.toast('Name Color Bought', `<b>${escapeHtml(n.name)}</b> is yours: press Use on it to wear it!`, this.paintSwatch(id));
    return true;
  },
  setPaint(id) {
    if (id && !this.hasPaint(id)) return;
    Settings.data.paint = id || null; Settings.save();
    if (G.player.tagEl) { G.player.tagEl.remove(); G.player.tagEl = null; }
    Net.sendMe();
  },
  /** the colour of a name in the lobby: its owner's name colour, else the usual one */
  nameColorOf(a) {
    const id = a.isPlayer ? Settings.data.paint : a.paint;
    return (id && PAINT_BY_ID[id] && PAINT_BY_ID[id].color) || nameColor(a.name);
  },
  wrapSwatch(id) { const p = Wraps.parse(id); return p ? `<img class="ti sq" src="${Wraps.roll(p.w)}" alt="">` : ''; },
  paintSwatch(id) { return `<span class="sw nm" style="--c:${PAINT_BY_ID[id].color}">Aa</span>`; },

  /** dress an attached weapon in a wrap, or back in its own colours (wraps.js) */
  applyWrap(att, wrapId) { Wraps.apply(att, wrapId); },
  /** whose wrap goes on an agent's weapon */
  wrapFor(a, weaponId) {
    if (a.isPlayer) return this.wearOf(weaponId);
    return (a.wraps && a.wraps[weaponId]) || null;
  },
  /** the moving wraps (rainbow, breathing glow) */
  update() { Wraps.update(); },
  /** a picture of a weapon in a wrap (cached): 'side' (side on, 256 x 128), 'big' (side on, 512 x
      256, wrapped or not), 'hot' (the hotbar's angle, 256 x 256) or 'feat' (that angle, 384 x 384:
      the Daily Shop's featured wraps). The Fists have no model to wrap: their usual picture */
  wrapIcon(weaponId, spec, kind) {
    const def = WEAPON_DEFS[weaponId], p = Wraps.parse(spec), wear = p ? Wraps.spec(p.w.look, p.inv) : null;
    if (!def || (!p && (kind !== 'big' || !def.model))) return (kind === 'hot' ? UI.hotIcons : UI.icons)[weaponId];
    const key = weaponId + ':' + (wear || '-') + ':' + (kind || 'side');
    if (this.icons[key]) return this.icons[key];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1.0); dl.position.set(2, 3, 4); scene.add(dl);
    if (!def.model) {             // the Fists: the arms' picture (ui.js addFists), arms and fists in the wrap
      const grp = new THREE.Group(), fit = UI.addFists(grp);
      Wraps.apply({ id: weaponId, objects: [], rig: fit.rig }, wear);
      scene.add(grp);
      if (kind === 'hot') { const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9); rim.position.set(-3, 2.5, -3); scene.add(rim); }
      return (this.icons[key] = UI.shoot(scene, grp, kind === 'big' ? 512 : 256, kind === 'hot' ? 256 : kind === 'big' ? 256 : 128, 0, fit));
    }
    const grp = new THREE.Group(), nade = def.cls === 'grenade', parts = Assets.weaponParts(def.model);
    crossPair(def, parts);                           // (the Daggers: the pair, crossed)
    const bowAtt = def.cls === 'bow' ? Bow.drawn(parts) : null;      // (the Bow at full draw: bow.js)
    for (const k in parts) grp.add(parts[k]);
    if (p) Wraps.apply({ id: weaponId, objects: grp.children }, wear);
    scene.add(grp);
    let src;
    if (kind === 'hot' || kind === 'feat') {
      const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9); rim.position.set(-3, 2.5, -3); scene.add(rim);
      const tilt = def.cls === 'knife' ? 0.75 : def.cls === 'daggers' ? Math.PI / 2 : def.slot === 0 ? 0.62 : 0.2, sz = kind === 'feat' ? 384 : 256;
      grp.rotation.set(nade ? 0.2 : 0.15, nade ? 0.5 : Math.PI / 2 - 0.35, nade ? -0.1 : -tilt, 'XZY');
      src = UI.shoot(scene, grp, sz, sz, nade ? 1.2 : 1.04);
    } else {
      grp.rotation.set(0, nade ? 0.4 : -Math.PI / 2, def.cls === 'knife' ? 0.5 : 0);
      if (def.cls === 'bow') grp.rotation.set(0, -Math.PI / 2, 1.13, 'ZYX');      // (tipped back, as ui.js's)
      src = kind === 'big' ? UI.shoot(scene, grp, 512, 256, 0) : UI.shoot(scene, grp, 256, 128, 0);
    }
    if (bowAtt) Bow.release(bowAtt);
    return (this.icons[key] = src);
  },

  // ------------------------------------------------------------ charms, finishers, boxes (charms.js)
  /** can that weapon have one of these? (wraps and charms: all of them; finishers: not the Flashbang) */
  canHave(cat, w) { return cat === 'fin' ? FIN_WEAPONS.includes(w) : !!WEAPON_DEFS[w]; },
  /** a look's name, rarity and price: { name, r, price } */
  lookInfo(cat, look) {
    const L = cat === 'wrap' ? WRAP_LOOKS[look] : cat === 'charm' ? CHARM_LOOKS[look] : FIN_LOOKS[look];
    if (!L) return { name: look, r: 0, price: 10 };
    return { name: L.name, r: L.r, price: (cat === 'wrap' ? WRAP_PRICES : cat === 'charm' ? CHARM_PRICES : FIN_PRICES)[L.r] };
  },
  listOf(cat) { const d = Settings.data; return cat === 'wrap' ? d.wraps : cat === 'charm' ? d.charms : d.fins; },
  hasItem(cat, id) { return this.listOf(cat).includes(id); },
  hasCharm(id) { return Settings.data.charms.includes(id); },
  hasFin(id) { return Settings.data.fins.includes(id); },
  /** yours now (quiet: no save yet, the caller saves). Every wrap, charm and finisher you get comes
      through here: it's new (a red count on Weapons, its weapon, its button; NEW on its tile) until
      you open its weapon's picker for that kind (their ask, 2026-12-14, Rivals') */
  addItem(cat, id, quiet) {
    const l = this.listOf(cat), d = Settings.data;
    if (!l.includes(id)) {
      l.push(id);
      if (!Array.isArray(d.fresh)) d.fresh = [];
      const k = cat + ':' + id;
      if (!d.fresh.includes(k)) d.fresh.push(k);
    }
    if (!quiet) Settings.save();
  },
  /** the weapon a wrap, charm or finisher is for */
  itemWeapon(cat, id) { const it = cat === 'wrap' ? WRAP_BY_ID[id] : cat === 'charm' ? CHARM_BY_ID[id] : FIN_BY_ID[id]; return it ? it.w : null; },
  /** the new ones (not seen yet): all of them, a weapon's, a weapon's of one kind -> [{ cat, id }] */
  newItems(w, cat) {
    const out = [];
    for (const k of Settings.data.fresh || []) {
      const i = k.indexOf(':'), c = k.slice(0, i), id = k.slice(i + 1);
      if ((!cat || c === cat) && (!w || this.itemWeapon(c, id) === w)) out.push({ cat: c, id });
    }
    return out;
  },
  newCount(w, cat) { return this.newItems(w, cat).length; },
  /** seen: a weapon's of one kind (its picker opened), a weapon's, or all of them (Dismiss) */
  seenNew(w, cat) {
    const d = Settings.data, gone = new Set(this.newItems(w, cat).map(x => x.cat + ':' + x.id));
    if (!gone.size) return;
    d.fresh = d.fresh.filter(k => !gone.has(k));
    Settings.save();
  },
  /** buy a charm or a finisher (from the Daily Shop: today's only) */
  buyItem(cat, id) {
    const it = Charms.info(cat, id);
    if (!it || it.pass || this.hasItem(cat, id) || !this.inDaily(cat, id) || !this.spend(it.price)) return false;
    this.addItem(cat, id);
    Tasks.toast(cat === 'charm' ? 'Charm Bought' : 'Finisher Bought', `<b>${escapeHtml(it.name)}</b> for the ${escapeHtml(WEAPON_DEFS[it.w].name)} is yours: put it on in Weapons!`, `<img class="ti sq" src="${Charms.pic(cat, id)}" alt="">`);
    return true;
  },
  /** today's Daily Shop (each player's own): { fins, wraps, charms } */
  daily() {
    const day = Tasks.today(), who = (Account.user && Account.user.name) || Settings.data.name || '', n = this.dailyRolls();
    if (!this._daily || this._daily.day !== day || this._daily.who !== who || this._daily.n !== n) this._daily = { day, who, n, list: Charms.daily(n ? day + '#' + n : day, who) };
    return this._daily.list;
  },
  inDaily(cat, id) { const D = this.daily(), l = cat === 'wrap' ? D.wraps.concat(D.feat) : cat === 'charm' ? D.charms : D.fins; return l.some(x => x.id === id); },
  /** how often you've refreshed today's Daily Shop */
  dailyRolls() { const r = Settings.data.dailyRoll; return r && r.day === Tasks.today() ? r.n || 0 : 0; },
  /** "refresh shop now" (Rivals'): every row of the Daily Shop new at once, for DAILY_REFRESH cubes */
  refreshDaily() {
    const n = this.dailyRolls();
    if (!this.spend(DAILY_REFRESH)) return false;
    Settings.data.dailyRoll = { day: Tasks.today(), n: n + 1 };
    Settings.save();
    return true;
  },
  /** the charm (an id) on a weapon, or null */
  charmOf(w) { return Settings.data.charmOn[w] || null; },
  finOf(w) { return Settings.data.finOn[w] || null; },
  /** put a charm (one of yours for it) on a weapon, or take it off (null) */
  setCharm(w, id) {
    const d = Settings.data;
    if (id && (!this.hasCharm(id) || CHARM_BY_ID[id].w !== w)) return;
    if (id) d.charmOn[w] = id; else delete d.charmOn[w];
    Settings.save();
    this.recharm(w);
  },
  setFin(w, id) {
    const d = Settings.data;
    if (id && (!this.hasFin(id) || FIN_BY_ID[id].w !== w)) return;
    if (id) d.finOn[w] = id; else delete d.finOn[w];
    Settings.save();
    Net.sendMe();
  },
  /** the charm (its look) hanging on an agent's weapon: yours, a bot's, another player's */
  charmFor(a, w) {
    if (!a) return null;
    if (a.isPlayer) { const c = CHARM_BY_ID[Settings.data.charmOn[w]]; return c ? c.look : null; }
    const l = a.charms && a.charms[w];
    return l && CHARM_LOOKS[l] ? l : null;
  },
  /** the finisher (its look) of whoever eliminated someone with that weapon */
  finFor(a, w) {
    if (!a || !FIN_WEAPONS.includes(w)) return null;
    if (a.isPlayer) { const f = FIN_BY_ID[Settings.data.finOn[w]]; return f ? f.look : null; }
    const l = a.fins && a.fins[w];
    return l && FIN_LOOKS[l] ? l : null;
  },
  /** what the others are told: weapon -> look */
  charmAll() { const o = {}, on = Settings.data.charmOn; for (const k in on) { const c = CHARM_BY_ID[on[k]]; if (c) o[k] = c.look; } return o; },
  finAll() { const o = {}, on = Settings.data.finOn; for (const k in on) { const f = FIN_BY_ID[on[k]]; if (f) o[k] = f.look; } return o; },
  /** your charm as it should be now: in your hand and in first person */
  recharm(w) {
    const p = G.player, look = this.charmFor(p, w);
    if (p && p.weaponAtt && p.weaponAtt.id === w) Charms.put(p.weaponAtt, look);
    if (VM.att && VM.att.id === w && VM.attFor === p) Charms.put(VM.att, look, true);
    Net.sendMe();
  },
  boxCount(id) { return Settings.data.boxes[id] || 0; },
  buyBox(id) {
    const b = BOXES[id];
    if (!b || !this.spend(b.price)) return false;
    Settings.data.boxes[id] = Math.min(999, this.boxCount(id) + 1); Settings.save();
    Tasks.toast('Box Bought', `<b>${escapeHtml(b.name)}</b> is in your Backpack: open it there!`, `<img class="ti sq" src="${Unbox.icon(id)}" alt="">`);
    return true;
  },
  /** open n of them at once (their ask, 2026-12-10: many at a time, as Rivals). What's in them is
      yours at once; the lobby shows it (unbox.js). Each one: for a weapon you own first, then the
      others (Charms.roll); one with nothing left in it for you: its cubes back. false: none to open */
  openBoxes(id, n) {
    const d = Settings.data, b = BOXES[id];
    n = Math.min(Math.floor(n) || 1, this.boxCount(id));
    if (!b || !(n > 0)) return false;
    d.boxes[id] -= n; if (!d.boxes[id]) delete d.boxes[id];
    const got = [];
    let back = 0;
    for (let i = 0; i < n; i++) {
      const res = Charms.roll(id, x => this.hasItem(x.cat, x.id), w => this.owns(w));
      if (!res) { back += b.price; continue; }
      this.addItem(res.cat, res.id, true);
      got.push(res);
    }
    Settings.save();
    if (back) Tasks.give(back, b.name + ': you have everything in it!');
    if (got.length) Unbox.play(id, got);
    return true;
  },

  // ------------------------------------------------------------ XP, level, streak
  /** your level from all your XP: { lv, into (XP into this level), need (XP this level takes) } */
  level(xp) {
    let lv = 1, left = xp === undefined ? Settings.data.xp : xp;
    while (left >= xpNeed(lv) && lv < 9999) { left -= xpNeed(lv); lv++; }
    return { lv, into: left, need: xpNeed(lv) };
  },
  /** XP in: levels up (cubes for each) and the Pass fills too */
  addXP(n) {
    const d = Settings.data, before = this.level().lv;
    d.xp += n;
    d.pass.xp += n;
    const after = this.level().lv;
    Settings.save();
    if (after > before) setTimeout(() => {
      Tasks.give(LEVEL_CUBES * (after - before), 'Level Up! Level ' + after);
      Net.sendMe();
    }, 900);
    return { before, after };
  },
  /** a match you played to the end: XP, your streak. What it gave, for the end screen */
  onMatch(m, won) {
    const p = G.player, d = Settings.data;
    const rounds = Combat.ffa ? 0 : (m.scores && m.scores[p.team]) || 0;     // (FFA's score is points, not rounds)
    const parts = [['Match played', XP_GAIN.play]];
    if (won) parts.push(['Victory', XP_GAIN.win]);
    if (p.kills) parts.push([p.kills + ' elimination' + (p.kills === 1 ? '' : 's'), p.kills * XP_GAIN.elim]);
    if (p.assists) parts.push([p.assists + ' assist' + (p.assists === 1 ? '' : 's'), p.assists * XP_GAIN.assist]);
    if (rounds) parts.push([rounds + ' round' + (rounds === 1 ? '' : 's') + ' won', rounds * XP_GAIN.round]);
    const total = parts.reduce((s, x) => s + x[1], 0);
    const from = this.level();
    d.streak = won ? d.streak + 1 : 0;
    d.bestStreak = Math.max(d.bestStreak, d.streak);
    // the new streak shown at once (their bug, 2026-12-14: a lost one stayed till the page was loaded again): your
    // name at the top and over you, and the server's word to everyone else (their player list, your tag in theirs)
    if (typeof UI !== 'undefined' && UI.renderAccount) UI.renderAccount();
    if (p.tagEl) { p.tagEl.remove(); p.tagEl = null; }
    Net.sendMe();
    this.addXP(total);
    return { xp: total, parts, from, to: this.level(), streak: d.streak };
  },

  // ------------------------------------------------------------ the Pass
  passTier() { return Math.min(PASS_TIERS, Math.floor(Settings.data.pass.xp / PASS_XP)); },
  /** XP into the next tier (0-1) */
  passFrac() { return this.passTier() >= PASS_TIERS ? 1 : (Settings.data.pass.xp % PASS_XP) / PASS_XP; },
  /** tier i (0-based), track 0 free / 1 premium: 'got', 'ready', 'locked' (not there yet) or 'prem' (no Premium) */
  passState(i, track) {
    const ps = Settings.data.pass;
    if (ps.got.includes(i + ':' + track)) return 'got';
    if (i >= this.passTier()) return 'locked';
    if (track === 1 && !ps.prem) return 'prem';
    return 'ready';
  },
  claimPass(i, track) {
    if (this.passState(i, track) !== 'ready') return false;
    Settings.data.pass.got.push(i + ':' + track);
    Settings.save();
    this.grant(PASS_REWARDS[i][track], 'Pass Tier ' + (i + 1));
    return true;
  },
  /** the Pass tier (0-based) that gives this look (or this very wrap: id), or -1 */
  passTierOf(cat, look, id) {
    const keys = cat === 'wrap' ? ['w', 'rw', 'aw'] : cat === 'charm' ? ['ch', 'rc', 'ac'] : ['f', 'rf', 'af'];
    return PASS_REWARDS.findIndex(r => r.some(x => (id && x[keys[0]] === id) || x[keys[1]] === look || x[keys[2]] === look));
  },
  /** every reward you can take now, at once */
  claimAllPass() {
    let n = 0;
    for (let i = 0; i < PASS_TIERS; i++) for (const t of [0, 1]) if (this.passState(i, t) === 'ready') { this.claimPass(i, t); n++; }
    return n;
  },

  // ------------------------------------------------------------ login rewards
  loginReady() { return Settings.data.login.last !== Tasks.today(); },
  /** which day (0-6) is next to claim */
  loginDay() { return (Settings.data.login.n || 0) % LOGIN_REWARDS.length; },
  claimLogin() {
    if (!this.loginReady()) return false;
    const L = Settings.data.login, day = this.loginDay();
    L.last = Tasks.today(); L.n = day + 1 >= LOGIN_REWARDS.length ? 0 : day + 1;
    Settings.save();
    Tasks.give(LOGIN_REWARDS[day], day === LOGIN_REWARDS.length - 1 ? 'Grand Prize!' : 'Login Reward: Day ' + (day + 1));
    return true;
  },

  // ------------------------------------------------------------ weapon contracts
  /** a weapon's count on a ladder: eliminations (the Flashbang: enemies blinded) or minutes in your loadout */
  conCount(id, tr) { const w = Settings.data.wstats[id] || {}; return tr === 'e' ? w.k || 0 : Math.floor((w.lt || 0) / 60); },
  conGoal(id, tr, i) { const st = CON_TRACKS[tr].steps[i]; return !st ? 0 : tr === 'e' && CON_HALF.includes(id) ? Math.ceil(st[0] / 2) : st[0]; },
  conName(id, tr) { return tr === 't' ? 'Playtime' : id === 'flash' ? 'Enemies blinded' : 'Eliminations'; },
  /** "12 / 25", in minutes as "1h 20m" for the playtime */
  conFmt(tr, n) { if (tr !== 't') return n.toLocaleString(); const h = Math.floor(n / 60); return h ? h + 'h' + (n % 60 ? ' ' + (n % 60) + 'm' : '') : n + 'm'; },
  /** where a weapon is on a ladder: { i: the step to claim next, n, goal, r: its reward, reached, ready (reached and the weapon's yours), done } */
  conState(id, tr) {
    const got = (Settings.data.wcon[id] || {})[tr] | 0, steps = CON_TRACKS[tr].steps, n = this.conCount(id, tr);
    if (got >= steps.length) return { i: got, n, done: true };
    const goal = this.conGoal(id, tr, got);
    return { i: got, n, goal, r: steps[got][1], reached: n >= goal, ready: n >= goal && this.owns(id) };
  },
  /** steps waiting to be claimed (the menu bar's dots) */
  conReady() { let n = 0; for (const id of WRAP_WEAPONS) for (const tr in CON_TRACKS) if (this.conState(id, tr).ready) n++; return n; },
  /** a count just went up: the step it reached says so */
  conTick(id, tr) {
    const s = this.conState(id, tr);
    if (s.done || s.n !== s.goal) return;
    Tasks.toast('Contract Complete', `${escapeHtml(WEAPON_DEFS[id].name)}: ${this.conFmt(tr, s.goal)} ${this.conName(id, tr).toLowerCase()}. ${this.owns(id) ? 'Claim it in Weapons!' : 'Unlock the weapon to claim it!'}`, this.conIcon(id, s.r));
  },
  conClaim(id, tr) {
    const s = this.conState(id, tr), d = Settings.data;
    if (!s.ready) return false;
    (d.wcon[id] || (d.wcon[id] = {}))[tr] = s.i + 1;
    Settings.save();
    const title = WEAPON_DEFS[id].name + ' Contract', r = s.r;
    if (r.c) Tasks.give(r.c, title);
    else if (r.b) this.grant({ b: this.conBox(id, r.b) }, title);
    else if (r.look) this.grant({ w: id + '_' + r.look }, title);
    else {           // a wrap box: one of its wraps you don't have yet (all of them yours: cubes)
      const list = WRAPS.filter(w => w.w === id && w.shop && w.r <= r.box && !d.wraps.includes(w.id));
      if (list.length) this.grant({ w: pick(list).id }, title); else Tasks.give(r.box * 10, title);
    }
    return true;
  },
  /** the box a contract's step gives: its Charm Capsule is that weapon's own (charms.js) */
  conBox(id, b) { return b === 'capsule' && BOXES['capsule_' + id] ? 'capsule_' + id : b; },
  /** a box's picture as a small icon; a weapon's own capsule with the weapon on its top right */
  boxIcon(b) {
    const w = BOXES[b] && BOXES[b].w;
    return w ? `<span class="ti-bx"><img class="ti sq" src="${Unbox.icon(b)}" alt=""><span class="wc-wpn"><img src="${UI.icons[w]}" alt=""></span></span>` : `<img class="ti sq" src="${Unbox.icon(b)}" alt="">`;
  },
  /** a reward's picture: cubes, a wrap box, or the wrap */
  conIcon(id, r) {
    if (r.c) return CUBE_ICON;
    if (r.b) return this.boxIcon(this.conBox(id, r.b));
    if (r.look) return `<img class="ti sq" src="${Wraps.roll(WRAP_BY_ID[id + '_' + r.look])}" alt="">`;
    return `<svg class="ti box" viewBox="0 0 24 24"><path d="${CON_BOX_PATH}"/></svg>`;
  },
  conRewardText(id, r) { return r.c ? '×' + r.c : r.b ? BOXES[this.conBox(id, r.b)].name : r.look ? WRAP_LOOKS[r.look].name + ' wrap' : r.box > 1 ? 'A wrap, up to Epic' : 'A wrap, up to Rare'; },

  // ------------------------------------------------------------ the others
  /** a bot's look at the game (kept for the session, by name): its level, streak, wraps, ping */
  botProfile(name) {
    let b = this.bots.get(name);
    if (!b) {
      const wraps = {};
      for (const id of WRAP_WEAPONS) if (Math.random() < 0.3) wraps[id] = Wraps.spec(pick(Object.keys(WRAP_LOOKS)), Math.random() < 0.3);
      const charms = {}, fins = {};
      for (const id of CHARM_WEAPONS) if (Math.random() < 0.3) charms[id] = pick(Object.keys(CHARM_LOOKS));
      for (const id of FIN_WEAPONS) if (Math.random() < 0.25) fins[id] = pick(Object.keys(FIN_LOOKS));
      // (and what it plays on, as a player's: mostly a computer)
      const r = Math.random(), dev = r < 0.7 ? 'pc' : r < 0.9 ? 'phone' : 'pad';
      b = { level: Math.max(1, Math.round(Math.pow(Math.random(), 1.6) * 90)), streak: Math.random() < 0.25 ? randInt(2, 6) : 0,
        wraps, charms, fins, paint: Math.random() < 0.2 ? pick(NAME_PAINTS).id : null, ping: randInt(18, 110), dev, user: botUser(name) };
      this.bots.set(name, b);
    }
    return b;
  },
  /** what the HUD shows of anyone: { lv, sk } */
  badgeOf(a) {
    if (a.isPlayer) return { lv: this.level().lv, sk: Settings.data.streak };
    return { lv: a.level || 1, sk: a.streak || 0 };
  },
  /** a name with its badges, as HTML: the level in front (on a blue five-pointed star, the same at every level: their
      ask, 2026-12-16), the win streak (2 or more in a row) behind */
  badgeHtml(lv, sk, nameHtml) {
    const n = String(lv);
    return `<span class="lvb d${Math.min(4, n.length)}"><svg viewBox="0 0 24 24"><path d="${LV_STAR}"/></svg><span class="lvn">${n}</span></span>` + (nameHtml || '')
      + (sk >= 2 ? `<span class="skb"><svg viewBox="0 0 24 24"><path d="${FLAME_PATH}"/></svg>${sk}</span>` : '');
  }
};
/** the level's star (their picture, 2026-12-16): five plump points, rounded off, and the corners between them too, in
    a 24 x 24 box (its blue: the page's #lv-g gradient, index.html) */
const LV_STAR = (() => {
  const R = 12.6, r = R * 0.56, cx = 12, cy = 13.1, round = [2.9, 1.1], V = [], f = n => n.toFixed(2);
  for (let i = 0; i < 10; i++) { const a = (i / 10 - 0.25) * Math.PI * 2, k = i % 2 ? r : R; V.push([cx + k * Math.cos(a), cy + k * Math.sin(a)]); }
  let d = '';
  for (let i = 0; i < 10; i++) {
    const p = V[i], t = round[i % 2];
    const by = q => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); return [p[0] + dx / L * t, p[1] + dy / L * t]; };
    const a = by(V[(i + 9) % 10]), b = by(V[(i + 1) % 10]);
    d += (i ? 'L' : 'M') + f(a[0]) + ' ' + f(a[1]) + 'Q' + f(p[0]) + ' ' + f(p[1]) + ' ' + f(b[0]) + ' ' + f(b[1]);
  }
  return d + 'Z';
})();
/** a bot's @username, made from its name (the same every time): as players' are, some with numbers on */
function botUser(name) {
  let h = 7;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = String(name).replace(/\W/g, '') || 'Player', k = h % 5;
  return (k < 2 ? base : k < 4 ? base + (h % 997 + 3) : base + '_' + (h % 89 + 10)).slice(0, 20);
}
const FLAME_PATH = 'M12.5 2c.6 3-1.2 4.6-2.6 6.2C8.4 9.9 7 11.6 7 14.2A5 5 0 0 0 12 19.5a5 5 0 0 0 5-5.1c0-1.9-.8-3.3-1.7-4.4-.2 1.3-.9 2.3-2 2.8.6-3.3-.2-7.2-.8-10.8zM12 22a7.4 7.4 0 0 1-7.5-7.5c0-3.4 1.8-5.6 3.4-7.4C9.6 5.2 11 3.6 10.8.6c3.3 1.7 5.9 5.1 6.5 8.1 1.4 1.4 2.2 3.4 2.2 5.6A7.4 7.4 0 0 1 12 22z';
